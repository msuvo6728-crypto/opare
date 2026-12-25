'use strict';
/*
 * Opare — realtime chat hub (WebSocket).
 * Rooms live in memory only. A room's last 50 messages are kept in RAM while the room is open
 * (and for a short grace period after a disconnect) so that a Report can attach them.
 * Nothing from a normal chat is written to disk.
 */
const crypto = require('node:crypto');
const { WebSocketServer, WebSocket } = require('ws');
const store = require('./store');
const filter = require('./filter');

const INTERESTS = [
  'music', 'movies', 'cricket', 'football', 'study', 'travel',
  'tech', 'books', 'gaming', 'food', 'art', 'fashion'
];
const REPORT_REASONS = ['spam', 'bot', 'abuse', 'unsafe', 'other'];
const MAX_ROOM_MESSAGES = 50;
const RATE_WINDOW_MS = 8000;
const RATE_MAX = 10;

class Hub {
  constructor({ hashDevice, onlineFallback = 0 } = {}) {
    this.hashDevice = hashDevice || (x => x);
    this.onlineFallback = onlineFallback;
    this.byWs = new Map();      // ws -> client
    this.byToken = new Map();   // resume token -> client
    this.rooms = new Map();     // roomId -> room
    this.queue = [];            // clients waiting to be matched (FIFO)
    this.pairBlocks = new Map(); // 'hashA:hashB' -> expiry ts
    this.lastOnlineSent = -1;
    this.wss = null;
    this.heartbeat = null;
    this.onlineTimer = null;
  }

  /* ---------------- lifecycle ---------------- */

  attach(httpServer) {
    this.wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
    httpServer.on('upgrade', (req, socket, head) => {
      let pathname = '/';
      try { pathname = new URL(req.url, 'http://x').pathname; } catch { /* ignore */ }
      if (pathname !== '/ws') {
        socket.destroy();
        return;
      }
      this.wss.handleUpgrade(req, socket, head, ws => {
        const country = String(req.headers['cf-ipcountry'] || '').toUpperCase().slice(0, 2) || null;
        this.onConnection(ws, { country });
      });
    });

    this.heartbeat = setInterval(() => {
      if (!this.wss) return;
      for (const ws of this.wss.clients) {
        const state = ws._opare;
        if (!state) continue;
        if (state.alive === false) { try { ws.terminate(); } catch { /* ignore */ } continue; }
        state.alive = false;
        try { ws.ping(); } catch { /* ignore */ }
      }
    }, 30000);
    if (this.heartbeat.unref) this.heartbeat.unref();

    this.onlineTimer = setInterval(() => this.broadcastOnline(), 8000);
    if (this.onlineTimer.unref) this.onlineTimer.unref();
  }

  close() {
    if (this.heartbeat) clearInterval(this.heartbeat);
    if (this.onlineTimer) clearInterval(this.onlineTimer);
    if (this.wss) {
      for (const ws of this.wss.clients) { try { ws.terminate(); } catch { /* ignore */ } }
      this.wss.close();
    }
  }

  /* ---------------- helpers ---------------- */

  onlineCount() {
    let n = 0;
    for (const c of this.byToken.values()) {
      if (!c.banned && !c.gone && c.ws && c.ws.readyState === WebSocket.OPEN) n++;
    }
    return n;
  }

  stats() {
    let waiting = 0, chatting = 0;
    for (const c of this.byToken.values()) {
      if (c.banned || c.gone) continue;
      if (c.status === 'queued') waiting++;
      else if (c.status === 'chatting') chatting++;
    }
    return { online: this.onlineCount(), waiting, chatting };
  }

  send(c, obj) {
    if (!c || !c.ws || c.ws.readyState !== WebSocket.OPEN) return;
    try { c.ws.send(JSON.stringify(obj)); } catch { /* ignore */ }
  }

  broadcast(obj, only = null) {
    for (const c of this.byToken.values()) {
      if (c.banned || c.gone) continue;
      if (only && !only(c)) continue;
      this.send(c, obj);
    }
  }

  broadcastOnline(force = false) {
    const n = this.onlineCount();
    if (!force && n === this.lastOnlineSent) return;
    this.lastOnlineSent = n;
    this.broadcast({ t: 'online', n });
  }

  broadcastConfig() {
    const s = store.settings;
    this.broadcast({
      t: 'config',
      notice: { bn: s.noticeBn || '', en: s.noticeEn || '' },
      maintenance: !!s.maintenance,
      ads: s.ads
    });
  }

  /** End every open room (used when maintenance mode is switched on). */
  endAll(reason = 'maintenance') {
    for (const room of [...this.rooms.values()]) this.endRoom(room, { leaver: null, reason });
    for (const c of [...this.queue]) this.dequeue(c);
    if (reason === 'maintenance') {
      // tell everyone still connected why their chat just ended
      for (const c of this.byToken.values()) {
        if (c.banned || c.gone) continue;
        this.send(c, { t: 'maintenance', message: this.maintenanceMessage() });
      }
    }
  }

  /* ---------------- pair blocks ---------------- */

  pairKey(a, b) { return a < b ? a + ':' + b : b + ':' + a; }

  addPairBlock(a, b, ms) {
    if (!a || !b) return;
    this.pairBlocks.set(this.pairKey(a, b), Date.now() + ms);
    if (this.pairBlocks.size > 5000) {
      const now = Date.now();
      for (const [k, v] of this.pairBlocks) if (v <= now) this.pairBlocks.delete(k);
    }
  }

  pairBlocked(a, b) {
    const exp = this.pairBlocks.get(this.pairKey(a, b));
    if (!exp) return false;
    if (exp <= Date.now()) { this.pairBlocks.delete(this.pairKey(a, b)); return false; }
    return true;
  }

  /* ---------------- connection ---------------- */

  onConnection(ws, meta) {
    ws._opare = { alive: true, client: null, country: (meta && meta.country) || null };
    ws.on('pong', () => { ws._opare.alive = true; });
    ws.on('message', raw => {
      ws._opare.alive = true;
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
      try { this.onMessage(ws, msg); } catch (err) { console.error('[hub] message error:', err); }
    });
    ws.on('close', () => this.onClose(ws));
    ws.on('error', () => { /* close handler cleans up */ });
  }

  onClose(ws) {
    const c = this.byWs.get(ws);
    this.byWs.delete(ws);
    const state = ws._opare;
    if (state) state.client = null;
    if (!c) return;
    if (c.ws !== ws) return; // stale socket after a resume
    c.ws = null;
    c.disconnected = true;
    if (c.banned || c.gone) { this.finalize(c); return; }

    if (c.status === 'queued') {
      this.dequeue(c);
      this.finalize(c);
      return;
    }
    if (c.status === 'chatting' && c.room && !c.room.ended) {
      const room = c.room;
      const peer = this.peerOf(room, c);
      this.send(peer, { t: 'sys', code: 'disconnected' });
      const grace = store.settings.limits.reconnectGraceMs || 90000;
      c.disconnectTimer = setTimeout(() => {
        if (c.disconnected && c.room === room && !room.ended) {
          this.endRoom(room, { leaver: c, reason: 'left' });
        }
        if (c.disconnected) this.finalize(c);
      }, grace);
      if (c.disconnectTimer.unref) c.disconnectTimer.unref();
      return;
    }
    this.finalize(c);
  }

  finalize(c) {
    if (!c || c.gone) return;
    c.gone = true;
    this.dequeue(c);
    if (c.disconnectTimer) { clearTimeout(c.disconnectTimer); c.disconnectTimer = null; }
    if (c.fallbackTimer) { clearTimeout(c.fallbackTimer); c.fallbackTimer = null; }
    if (c.room && !c.room.ended) {
      const room = c.room;
      c.room = null;
      if (room.a === c || room.b === c) this.endRoom(room, { leaver: c, reason: 'left' });
    }
    if (c.token) this.byToken.delete(c.token);
    if (c.ws) {
      this.byWs.delete(c.ws);
      c.ws = null;
    }
    c.status = 'idle';
  }

  /* ---------------- protocol ---------------- */

  onMessage(ws, msg) {
    let c = this.byWs.get(ws) || null;
    if (!c) {
      if (msg.t !== 'hello') return;
      this.handleHello(ws, msg);
      return;
    }
    if (c.ws !== ws) return;
    if (msg.t === 'ping') { this.send(c, { t: 'pong', at: Date.now() }); return; }
    if (!c.authed) return;
    if (c.banned) {
      if (msg.t === 'find' || msg.t === 'next') this.send(c, { t: 'banned', ...this.banPayload(c.ban) });
      return;
    }
    switch (msg.t) {
      case 'find': this.handleFind(c, msg); break;
      case 'next': this.handleNext(c, msg); break;
      case 'end': this.handleEnd(c); break;
      case 'msg': this.handleMsg(c, msg); break;
      case 'typing': this.handleTyping(c); break;
      case 'report': this.handleReport(c, msg); break;
      case 'block': this.handleBlock(c); break;
      case 'cancel': this.handleEnd(c); break;
      default: break;
    }
  }

  banPayload(ban) {
    return {
      banId: ban.id,
      reason: ban.reason,
      until: ban.until,
      createdAt: ban.createdAt
    };
  }

  handleHello(ws, msg) {
    const device = typeof msg.device === 'string' ? msg.device.trim() : '';
    if (device.length < 8 || device.length > 120) {
      try { ws.close(4000, 'bad device'); } catch { /* ignore */ }
      return;
    }
    const deviceHash = this.hashDevice(device);
    const lang = msg.lang === 'bn' ? 'bn' : 'en';
    const resume = typeof msg.resume === 'string' && msg.resume.length >= 8 && msg.resume.length <= 80 ? msg.resume : '';

    // --- try to resume an existing session (refresh / dropped connection) ---
    if (resume) {
      const existing = this.byToken.get(resume);
      if (existing && !existing.gone && existing.deviceHash === deviceHash) {
        if (existing.ws && existing.ws !== ws) { try { existing.ws.close(4000, 'replaced'); } catch { /* ignore */ } }
        this.byWs.set(ws, existing);
        ws._opare.client = existing;
        existing.ws = ws;
        existing.disconnected = false;
        existing.lang = lang;
        if (existing.disconnectTimer) { clearTimeout(existing.disconnectTimer); existing.disconnectTimer = null; }
        // a ban may have landed while this person was away
        const ban = store.activeBan(deviceHash);
        if (ban) { existing.banned = true; existing.ban = ban; this.send(existing, { t: 'banned', ...this.banPayload(ban) }); return; }
        this.send(existing, this.welcomePayload(existing, true));
        if (existing.room && !existing.room.ended) {
          const room = existing.room;
          const peer = this.peerOf(room, existing);
          this.send(existing, {
            t: 'resumed',
            room: room.id,
            messages: room.messages.map(m => ({ from: m.from === this.sideOf(room, existing) ? 'me' : 'stranger', text: m.text, at: m.at }))
          });
          this.send(peer, { t: 'sys', code: 'back' });
          this.broadcastOnline();
        } else if (existing.status === 'queued') {
          this.send(existing, { t: 'queued' });
        }
        return;
      }
    }

    // --- fresh client ---
    const c = {
      id: crypto.randomBytes(6).toString('hex'),
      ws,
      authed: true,
      token: crypto.randomBytes(12).toString('hex'),
      deviceHash,
      lang,
      country: (ws._opare && ws._opare.country) || null,
      status: 'idle',
      room: null,
      prefs: { region: 'any', interests: [] },
      banned: false,
      ban: null,
      gone: false,
      disconnected: false,
      createdAt: Date.now(),
      msgTimes: [],
      lastTypingAt: 0
    };
    this.byWs.set(ws, c);
    ws._opare.client = c;
    this.byToken.set(c.token, c);

    const ban = store.activeBan(deviceHash);
    if (ban) {
      c.banned = true;
      c.ban = ban;
      this.send(c, { t: 'welcome', online: this.onlineCount(), token: c.token });
      this.send(c, { t: 'banned', ...this.banPayload(ban) });
      return;
    }
    if (store.settings.maintenance) {
      this.send(c, { t: 'welcome', online: this.onlineCount(), token: c.token });
      this.send(c, { t: 'maintenance', message: this.maintenanceMessage() });
      return;
    }
    this.send(c, this.welcomePayload(c, false));
    this.broadcastOnline();
  }

  maintenanceMessage() {
    const s = store.settings;
    return { bn: s.maintenanceBn || '', en: s.maintenanceEn || '' };
  }

  welcomePayload(c, resumed) {
    const s = store.settings;
    return {
      t: 'welcome',
      online: this.onlineCount(),
      token: c.token,
      resumed: !!resumed,
      notice: { bn: s.noticeBn || '', en: s.noticeEn || '' },
      ads: s.ads,
      interests: INTERESTS,
      limits: { maxMsgLength: s.limits.maxMsgLength || 500 },
      you: { id: c.id.slice(0, 4) }
    };
  }

  /* ---------------- matching ---------------- */

  cleanPrefs(msg, prev) {
    const region = msg.region === 'bd' ? 'bd' : 'any';
    let interests = prev ? prev.interests : [];
    if (Array.isArray(msg.interests)) {
      interests = [...new Set(msg.interests.filter(x => typeof x === 'string' && INTERESTS.includes(x)))].slice(0, 5);
    }
    return { region, interests };
  }

  isBd(c) { return c.country === 'BD' || c.country == null; }

  compatible(a, b) {
    if (!a || !b || a === b) return false;
    if (a.deviceHash === b.deviceHash) return false;
    if (a.banned || b.banned || a.gone || b.gone) return false;
    if (!a.ws || a.disconnected || !b.ws || b.disconnected) return false;
    if (this.pairBlocked(a.deviceHash, b.deviceHash)) return false;
    if (a.prefs.region === 'bd' && !this.isBd(b)) return false;
    if (b.prefs.region === 'bd' && !this.isBd(a)) return false;
    return true;
  }

  sharedInterests(a, b) {
    if (!a.prefs.interests.length || !b.prefs.interests.length) return [];
    return a.prefs.interests.filter(x => b.prefs.interests.includes(x));
  }

  dequeue(c) {
    const i = this.queue.indexOf(c);
    if (i !== -1) this.queue.splice(i, 1);
    if (c.fallbackTimer) { clearTimeout(c.fallbackTimer); c.fallbackTimer = null; }
  }

  handleFind(c, msg) {
    if (store.settings.maintenance) { this.send(c, { t: 'maintenance', message: this.maintenanceMessage() }); return; }
    if (c.status === 'chatting' || c.status === 'queued') return;
    c.prefs = this.cleanPrefs(msg, null);
    this.enqueue(c);
    // 1) prefer somebody who shares an interest
    for (const cand of this.queue) {
      if (cand === c || cand.status !== 'queued') continue;
      if (!this.compatible(c, cand)) continue;
      if (this.sharedInterests(c, cand).length) { this.match(c, cand); return; }
    }
    // 2) no interests picked: take the first compatible person waiting
    if (!c.prefs.interests.length) {
      for (const cand of this.queue) {
        if (cand === c || cand.status !== 'queued') continue;
        if (this.compatible(c, cand)) { this.match(c, cand); return; }
      }
    }
    this.send(c, { t: 'queued', online: this.onlineCount() });
    const fallbackMs = store.settings.limits.queueFallbackMs || 6000;
    c.fallbackTimer = setTimeout(() => {
      c.fallbackTimer = null;
      if (c.status !== 'queued' || c.gone) return;
      for (const cand of this.queue) {
        if (cand === c || cand.status !== 'queued') continue;
        if (this.compatible(c, cand)) { this.match(c, cand); return; }
      }
    }, fallbackMs);
    if (c.fallbackTimer.unref) c.fallbackTimer.unref();
  }

  enqueue(c) {
    if (c.status === 'queued' && this.queue.includes(c)) return;
    c.status = 'queued';
    c.queuedAt = Date.now();
    this.queue.push(c);
  }

  handleNext(c, msg) {
    if (c.status === 'chatting' && c.room) {
      const room = c.room;
      this.endRoom(room, { leaver: c, reason: 'left' });
    } else if (c.status === 'queued') {
      this.dequeue(c);
    }
    c.status = 'idle';
    if (msg && (msg.region || msg.interests)) c.prefs = this.cleanPrefs(msg, c.prefs);
    this.send(c, { t: 'searching' });
    if (store.settings.maintenance) { this.send(c, { t: 'maintenance', message: this.maintenanceMessage() }); return; }
    this.handleFind(c, { region: c.prefs.region, interests: c.prefs.interests });
  }

  handleEnd(c) {
    if (c.status === 'chatting' && c.room) {
      this.endRoom(c.room, { leaver: c, reason: 'left' });
      this.send(c, { t: 'ended', reason: 'you_left' });
    } else if (c.status === 'queued') {
      this.dequeue(c);
      c.status = 'idle';
      this.send(c, { t: 'idle' });
    } else {
      this.send(c, { t: 'idle' });
    }
  }

  sideOf(room, c) { return room.a === c ? 'a' : 'b'; }
  peerOf(room, c) { return room.a === c ? room.b : room.a; }

  match(a, b) {
    if (!a || !b || a.room || b.room) return;
    this.dequeue(a); this.dequeue(b);
    const room = {
      id: crypto.randomBytes(5).toString('hex'),
      a, b,
      messages: [],
      createdAt: Date.now(),
      ended: false,
      reported: false
    };
    a.status = 'chatting'; b.status = 'chatting';
    a.room = room; b.room = room;
    this.rooms.set(room.id, room);
    store.bump('chats');
    const shared = this.sharedInterests(a, b);
    for (const [me, peer] of [[a, b], [b, a]]) {
      this.send(me, {
        t: 'matched',
        room: room.id,
        peer: { label: 'stranger', country: peer.country || null },
        shared
      });
    }
    this.broadcastOnline();
  }

  endRoom(room, { leaver, reason = 'left' } = {}) {
    if (!room || room.ended) return;
    room.ended = true;
    this.rooms.delete(room.id);
    const toFinalize = [];
    for (const side of [room.a, room.b]) {
      if (!side) continue;
      if (side !== leaver) {
        this.send(side, { t: 'ended', reason });
        if (side.disconnected) toFinalize.push(side);
      }
      if (side.room === room) {
        side.room = null;
        if (side.status === 'chatting') side.status = 'idle';
      }
    }
    for (const side of toFinalize) this.finalize(side);
    this.broadcastOnline();
  }

  /* ---------------- messages ---------------- */

  handleTyping(c) {
    if (c.status !== 'chatting' || !c.room) return;
    const now = Date.now();
    if (now - c.lastTypingAt < 1500) return;
    c.lastTypingAt = now;
    this.send(this.peerOf(c.room, c), { t: 'typing' });
  }

  /**
   * Build the transcript attached to a report.
   * Side "a" is always the reporter / other person, side "b" is always the reported browser,
   * so the admin panel never confuses who wrote what.
   */
  transcript(room, reportedClient = null) {
    return room.messages.slice(-MAX_ROOM_MESSAGES).map(m => ({
      who: reportedClient ? (m.from === this.sideOf(room, reportedClient) ? 'b' : 'a') : m.from,
      text: m.text,
      at: m.at
    }));
  }

  handleMsg(c, msg) {
    if (c.status !== 'chatting' || !c.room || c.room.ended) return;
    const room = c.room;
    const peer = this.peerOf(room, c);
    const maxLen = store.settings.limits.maxMsgLength || 500;
    const raw = typeof msg.text === 'string' ? msg.text : '';
    const text = filter.cleanText(raw, maxLen + 50);

    if (!text) { this.send(c, { t: 'blocked_msg', code: 'empty', label: filter.LABELS.empty }); return; }

    // simple flood guard
    const now = Date.now();
    c.msgTimes = c.msgTimes.filter(t => now - t < RATE_WINDOW_MS);
    if (c.msgTimes.length >= RATE_MAX) {
      this.send(c, { t: 'blocked_msg', code: 'rate', label: filter.LABELS.rate, soft: true });
      return;
    }
    c.msgTimes.push(now);

    const verdict = filter.check(text);
    if (!verdict.ok) {
      store.bump('blocked');
      this.send(c, { t: 'blocked_msg', code: verdict.code, label: verdict.label, autoReport: !!verdict.autoReport });
      if (verdict.code === 'long' || verdict.code === 'empty') return;

      // count as a strike (30-day window)
      const f = store.settings.filter;
      store.addWarning(c.deviceHash, verdict.code);
      const strikes = store.countWarnings(c.deviceHash, 30);
      this.send(c, { t: 'strike', strikes, limit: f.strikesBeforeBan });

      if (verdict.autoReport) {
        // A threat ends the chat right away and keeps the transcript for review.
        // The sender of the threat is the "reported" side (b) so an admin ban hits the right browser.
        room.reported = true;
        const messages = this.transcript(room, c);
        messages.push({ who: 'b', text, at: Date.now(), blocked: true });
        store.addReport({
          reason: 'threat',
          auto: true,
          reporterHash: null,
          reportedHash: c.deviceHash,
          messages
        });
        // the other person only sees that the chat was ended/reported; the sender is told why
        this.endRoom(room, { leaver: c, reason: 'reported' });
        this.send(c, { t: 'ended', reason: 'stopped' });
      }

      if (strikes >= (f.strikesBeforeBan || 3)) {
        this.applyBan(c, {
          reason: verdict.label.en,
          hours: f.banHours || 24,
          createdBy: 'auto-filter'
        });
      }
      return;
    }

    room.messages.push({ from: this.sideOf(room, c), text, at: Date.now() });
    if (room.messages.length > MAX_ROOM_MESSAGES) room.messages.shift();
    store.bump('messages');
    this.send(c, { t: 'msg', from: 'me', text, at: Date.now() });
    this.send(peer, { t: 'msg', from: 'stranger', text, at: Date.now() });
  }

  applyBan(c, { reason, hours, createdBy, reportId = null }) {
    if (!c) return null;
    const ban = store.addBan({ deviceHash: c.deviceHash, reason, hours, createdBy, reportId });
    c.banned = true;
    c.ban = ban;
    if (c.room && !c.room.ended) {
      const room = c.room;
      this.endRoom(room, { leaver: c, reason: 'left' });
    }
    this.dequeue(c);
    this.send(c, { t: 'banned', ...this.banPayload(ban) });
    if (c.ws) {
      const ws = c.ws;
      setTimeout(() => { try { ws.close(4001, 'banned'); } catch { /* ignore */ } }, 250);
    }
    return ban;
  }

  /* ---------------- report / block ---------------- */

  handleReport(c, msg) {
    if (c.status !== 'chatting' || !c.room || c.room.ended) return;
    const room = c.room;
    if (room.reported) {
      // already reported/auto-flagged: just leave quietly
      this.endRoom(room, { leaver: c, reason: 'left' });
      this.send(c, { t: 'reported', reportId: null });
      return;
    }
    const reason = REPORT_REASONS.includes(msg.reason) ? msg.reason : 'other';
    const peer = this.peerOf(room, c);
    room.reported = true;
    const report = store.addReport({
      reason,
      reporterHash: c.deviceHash,
      reportedHash: peer.deviceHash,
      messages: this.transcript(room, peer)
    });
    this.addPairBlock(c.deviceHash, peer.deviceHash, 365 * store.DAY_MS);
    this.endRoom(room, { leaver: c, reason: 'reported' });
    this.send(c, { t: 'reported', reportId: report.id });

    // three different people reporting the same browser in 24h => out for up to a day, until a person looks
    const rawAutoN = store.settings.filter.autoBanReports;
    const autoN = rawAutoN === undefined || rawAutoN === null ? 3 : Number(rawAutoN);
    const against = store.reportsAgainst(peer.deviceHash, 24);
    if (autoN > 0 && against >= autoN && !store.activeBan(peer.deviceHash)) {
      const ban = this.applyBan(peer, { reason: 'Reported by several people (waiting for review)', hours: 24, createdBy: 'auto-reports', reportId: report.id });
      if (ban) store.logEvent('auto-ban', `${ban.id}: reports limit reached`);
    }
  }

  handleBlock(c) {
    if (c.status !== 'chatting' || !c.room || c.room.ended) return;
    const room = c.room;
    const peer = this.peerOf(room, c);
    this.addPairBlock(c.deviceHash, peer.deviceHash, 30 * store.DAY_MS);
    this.endRoom(room, { leaver: c, reason: 'left' });
    this.send(c, { t: 'blocked_ack' });
  }

  /* ---------------- admin helpers ---------------- */

  /** Ban a device hash (used by admin report actions). */
  banHash(deviceHash, { reason, hours, reportId = null }) {
    return store.addBan({ deviceHash, reason, hours, createdBy: 'admin', reportId });
  }

  /** If the banned device is online right now, tell it and close the session (no new ban row). */
  enforceBan(deviceHash, ban = store.activeBan(deviceHash)) {
    if (!ban) return;
    for (const c of [...this.byToken.values()]) {
      if (c.deviceHash !== deviceHash || c.gone) continue;
      if (c.room && !c.room.ended) this.endRoom(c.room, { leaver: c, reason: 'banned' });
      this.dequeue(c);
      c.banned = true;
      c.ban = ban;
      this.send(c, { t: 'banned', ...this.banPayload(ban) });
      if (c.ws) {
        const ws = c.ws;
        setTimeout(() => { try { ws.close(4001, 'banned'); } catch { /* ignore */ } }, 250);
      }
    }
    this.broadcastOnline();
  }
}

module.exports = { Hub, INTERESTS, REPORT_REASONS };

'use strict';
/*
 * Opare — server entry point.
 * HTTP (static + JSON API + server rendered pages) + WebSocket chat hub on the same port.
 * One dependency: ws.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const store = require('./lib/store');
const filter = require('./lib/filter');
const pages = require('./lib/pages');
const { Hub } = require('./lib/hub');

const PUBLIC_DIR = path.join(__dirname, 'public');
const COOKIE_NAME = 'opare_admin';
const ADMIN_TTL = 12 * 60 * 60 * 1000;
const DEFAULT_PASSWORD = 'opare-admin';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2'
};

const PAGE_SLUGS = ['about', 'safety', 'privacy', 'terms', 'help', 'updates', 'transparency', 'respect'];

/*
 * Google AdSense needs its own script, frame and connection origins.
 * Kept as explicit allow-lists so the rest of the site stays 'self' only.
 */
const ADSENSE_SCRIPT_SRC = [
  'https://pagead2.googlesyndication.com',
  'https://*.googlesyndication.com',
  'https://*.google.com',
  'https://*.doubleclick.net',
  'https://*.googleadservices.com',
  'https://*.googletagservices.com',
  'https://*.googletagmanager.com',
  'https://*.2mdn.net',
  'https://*.gstatic.com',
  'https://*.googleusercontent.com',
  'https://adservice.google.com',
  'https://fundingchoicesmessages.google.com',
  'https://*.adtrafficquality.google'
].join(' ');
const ADSENSE_FRAME_SRC = [
  'https://googleads.g.doubleclick.net',
  'https://tpc.googlesyndication.com',
  'https://*.googlesyndication.com',
  'https://*.doubleclick.net',
  'https://*.google.com',
  'https://*.googleadservices.com',
  'https://*.googletagservices.com',
  'https://*.2mdn.net',
  'https://*.gstatic.com',
  'https://*.googleusercontent.com',
  'https://fundingchoicesmessages.google.com',
  'https://*.adtrafficquality.google'
].join(' ');
const ADSENSE_CONNECT_SRC = [
  'https://*.googlesyndication.com',
  'https://*.google.com',
  'https://*.doubleclick.net',
  'https://*.googleadservices.com',
  'https://*.googletagservices.com',
  'https://*.googletagmanager.com',
  'https://*.google-analytics.com',
  'https://*.adtrafficquality.google',
  'https://*.gstatic.com',
  'https://fundingchoicesmessages.google.com'
].join(' ');

function securityHeaders(res, isHttps) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; " +
    `script-src 'self' 'unsafe-inline' ${ADSENSE_SCRIPT_SRC}; ` +
    `connect-src 'self' ws: wss: ${ADSENSE_CONNECT_SRC}; ` +
    `frame-src ${ADSENSE_FRAME_SRC}; ` +
    "font-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
  );
  if (isHttps) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
}

function json(res, status, obj, extraHeaders = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
    ...extraHeaders
  });
  res.end(body);
}

function html(res, status, body) {
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-cache',
    'content-length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readJson(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > limit) { reject(Object.assign(new Error('Body too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (!text) { resolve({}); return; }
      try {
        const val = JSON.parse(text);
        resolve(val && typeof val === 'object' && !Array.isArray(val) ? val : {});
      } catch {
        reject(Object.assign(new Error('Invalid JSON'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie;
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function clientIp(req) {
  const cf = req.headers['cf-connecting-ip'];
  if (cf) return String(cf);
  const xff = req.headers['x-forwarded-for'];
  if (xff) return String(xff).split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

function clampInt(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function str(v, max) {
  return typeof v === 'string' ? v.slice(0, max) : undefined;
}

function createApp(opts = {}) {
  store.load();
  const adminPassword = String(opts.adminPassword || process.env.ADMIN_PASSWORD || DEFAULT_PASSWORD);
  const secret = String(opts.secret || process.env.APP_SECRET || 'opare-dev-secret-please-change');
  const usingDefaultPassword = adminPassword === DEFAULT_PASSWORD;

  const hashDevice = device => crypto.createHmac('sha256', secret).update('device:' + String(device)).digest('hex').slice(0, 32);

  const hub = new Hub({ hashDevice });

  /* ---------------- tiny in-memory rate limiter ---------------- */
  const buckets = new Map();
  function allow(key, max, windowMs) {
    const now = Date.now();
    let b = buckets.get(key);
    if (!b || b.resetAt <= now) { b = { count: 0, resetAt: now + windowMs }; buckets.set(key, b); }
    b.count++;
    if (buckets.size > 5000) { for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k); }
    return b.count <= max;
  }

  /* ---------------- admin session cookie ---------------- */
  function signExp(exp) {
    return crypto.createHmac('sha256', secret).update('admin-session:' + exp).digest('hex').slice(0, 40);
  }
  function makeSessionCookie(req) {
    const exp = Date.now() + ADMIN_TTL;
    const secure = String(req.headers['x-forwarded-proto'] || '').includes('https') ? '; Secure' : '';
    return `${COOKIE_NAME}=${exp}.${signExp(exp)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(ADMIN_TTL / 1000)}${secure}`;
  }
  function clearSessionCookie() {
    return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
  }
  function isAdmin(req) {
    const raw = parseCookies(req)[COOKIE_NAME];
    if (!raw || !raw.includes('.')) return false;
    const [expStr, sig] = raw.split('.');
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || exp < Date.now()) return false;
    const expected = signExp(exp);
    if (sig.length !== expected.length) return false;
    try { return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)); } catch { return false; }
  }
  function checkPassword(input) {
    const a = crypto.createHash('sha256').update(String(input == null ? '' : input)).digest();
    const b = crypto.createHash('sha256').update(adminPassword).digest();
    return crypto.timingSafeEqual(a, b);
  }

  /* ---------------- public config ---------------- */
  function publicConfig() {
    const s = store.settings;
    return {
      siteName: 'Opare',
      online: hub.onlineCount(),
      notice: { bn: s.noticeBn || '', en: s.noticeEn || '' },
      maintenance: !!s.maintenance,
      maintenanceMsg: { bn: s.maintenanceBn || '', en: s.maintenanceEn || '' },
      ads: s.ads,
      maxMsgLength: s.limits.maxMsgLength || 500
    };
  }

  /* ---------------- admin actions ---------------- */
  function sanitizeAndSaveSettings(body) {
    const s = store.settings;
    const prevMaintenance = !!s.maintenance;
    const noticeBn = str(body.noticeBn, 300); if (noticeBn !== undefined) s.noticeBn = noticeBn;
    const noticeEn = str(body.noticeEn, 300); if (noticeEn !== undefined) s.noticeEn = noticeEn;
    const mBn = str(body.maintenanceBn, 400); if (mBn !== undefined) s.maintenanceBn = mBn;
    const mEn = str(body.maintenanceEn, 400); if (mEn !== undefined) s.maintenanceEn = mEn;
    if (typeof body.maintenance === 'boolean') s.maintenance = body.maintenance;

    if (body.ads && typeof body.ads === 'object') {
      const a = body.ads;
      const ads = s.ads;
      if (typeof a.enabled === 'boolean') ads.enabled = a.enabled;
      for (const k of ['badgeBn', 'badgeEn', 'titleBn', 'titleEn', 'textBn', 'textEn', 'ctaBn', 'ctaEn']) {
        const v = str(a[k], 400); if (v !== undefined) ads[k] = v;
      }
      if (typeof a.url === 'string') {
        const u = a.url.trim().slice(0, 500);
        ads.url = u === '' || /^https?:\/\//i.test(u) ? u : ads.url;
      }
      if (typeof a.image === 'string') {
        const u = a.image.trim().slice(0, 500);
        ads.image = u === '' || /^https?:\/\//i.test(u) ? u : ads.image;
      }
      if (a.adsense && typeof a.adsense === 'object' && ads.adsense) {
        const g = a.adsense;
        const cur = ads.adsense;
        for (const k of ['enabled', 'home', 'pages']) {
          if (typeof g[k] === 'boolean') cur[k] = g[k];
        }
        if (typeof g.client === 'string' && /^ca-pub-\d{10,20}$/.test(g.client.trim())) cur.client = g.client.trim();
        for (const k of ['inArticleSlot', 'multiplexSlot']) {
          if (g[k] !== undefined) {
            const v = String(g[k]).trim();
            if (v === '' || /^\d{6,20}$/.test(v)) cur[k] = v;
          }
        }
      }
    }

    if (body.filter && typeof body.filter === 'object') {
      const f = body.filter;
      const sf = s.filter;
      for (const k of ['blockLinks', 'blockPhones', 'blockEmails', 'blockWords', 'blockThreats', 'blockSpam']) {
        if (typeof f[k] === 'boolean') sf[k] = f[k];
      }
      if (f.strikesBeforeBan !== undefined) sf.strikesBeforeBan = clampInt(f.strikesBeforeBan, 1, 10, sf.strikesBeforeBan);
      if (f.banHours !== undefined) sf.banHours = clampInt(f.banHours, 1, 24 * 365, sf.banHours);
      if (f.autoBanReports !== undefined) sf.autoBanReports = clampInt(f.autoBanReports, 0, 20, sf.autoBanReports);
      const ex = str(f.extraWords, 4000); if (ex !== undefined) sf.extraWords = ex;
      const al = str(f.allowedWords, 4000); if (al !== undefined) sf.allowedWords = al;
      filter.invalidate();
    }

    if (body.limits && typeof body.limits === 'object') {
      const l = body.limits;
      if (l.maxMsgLength !== undefined) s.limits.maxMsgLength = clampInt(l.maxMsgLength, 100, 2000, s.limits.maxMsgLength);
      if (l.queueFallbackMs !== undefined) s.limits.queueFallbackMs = clampInt(l.queueFallbackMs, 1000, 30000, s.limits.queueFallbackMs);
      if (l.reconnectGraceMs !== undefined) s.limits.reconnectGraceMs = clampInt(l.reconnectGraceMs, 10000, 300000, s.limits.reconnectGraceMs);
    }

    store.save();
    hub.broadcastConfig();
    if (!prevMaintenance && s.maintenance) hub.endAll('maintenance');
    store.logEvent('settings', 'Settings updated');
    return s;
  }

  function overview() {
    const today = store.data.stats[store.dayKey()] || { chats: 0, messages: 0, blocked: 0, reports: 0, bans: 0, appeals: 0, appealsAccepted: 0 };
    const live = hub.stats();
    const now = Date.now();
    const activeBans = store.data.bans.filter(b => !b.liftedAt && (b.until === null || b.until > now)).length;
    return {
      now,
      online: live.online,
      waiting: live.waiting,
      chatting: live.chatting,
      today,
      totals30: store.totals30(),
      days: store.lastNDays(14),
      openReports: store.data.reports.filter(r => r.status === 'open').length,
      activeBans,
      openAppeals: store.data.appeals.filter(a => a.status === 'open').length,
      events: store.data.events.slice(0, 15),
      maintenance: !!store.settings.maintenance,
      recentReports: store.data.reports.filter(r => r.status === 'open').slice(0, 6).map(r => ({
        id: r.id, reason: r.reason, auto: r.auto, createdAt: r.createdAt, messageCount: r.messages.length
      })),
      recentAppeals: store.data.appeals.filter(a => a.status === 'open').slice(0, 6)
    };
  }

  /* ---------------- HTTP handler ---------------- */
  async function handler(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const p = url.pathname;
    const method = req.method || 'GET';
    securityHeaders(res, String(req.headers['x-forwarded-proto'] || '').includes('https'));

    /* ---- public API ---- */
    if (p === '/api/config' && method === 'GET') {
      return json(res, 200, publicConfig());
    }
    if (p === '/api/numbers.json' && method === 'GET') {
      return json(res, 200, store.totals30());
    }
    if (p === '/api/appeal' && method === 'POST') {
      if (!allow('appeal:' + clientIp(req), 10, 10 * 60 * 1000)) return json(res, 429, { ok: false, error: 'Too many requests. Try again later.' });
      let body;
      try { body = await readJson(req, 8 * 1024); } catch (err) { return json(res, err.status || 400, { ok: false, error: err.message }); }
      const banId = String(body.banId || '').trim().toUpperCase();
      const text = String(body.text || '').trim();
      const device = String(body.device || '').trim();
      if (!/^B-[A-F0-9]{4,12}$/.test(banId)) return json(res, 400, { ok: false, error: 'Invalid Ban ID.' });
      if (text.length < 10 || text.length > 1000) return json(res, 400, { ok: false, error: 'Please write 10 to 1000 characters.' });
      const ban = store.findBan(banId);
      if (!ban) return json(res, 404, { ok: false, error: 'No ban found with this Ban ID.' });
      if (device && hashDevice(device) !== ban.deviceHash) return json(res, 403, { ok: false, error: 'This Ban ID belongs to a different browser.' });
      if (store.data.appeals.some(a => a.banId === banId && a.status === 'open')) return json(res, 409, { ok: false, error: 'An appeal for this Ban ID is already waiting for review.' });
      const appeal = store.addAppeal({ banId, deviceHash: ban.deviceHash, text });
      return json(res, 200, { ok: true, id: appeal.id });
    }

    /* ---- admin API ---- */
    if (p === '/api/admin/login' && method === 'POST') {
      if (!allow('login:' + clientIp(req), 10, 10 * 60 * 1000)) return json(res, 429, { ok: false, error: 'Too many attempts. Try again in a few minutes.' });
      let body;
      try { body = await readJson(req, 4 * 1024); } catch (err) { return json(res, err.status || 400, { ok: false, error: err.message }); }
      if (!checkPassword(body.password)) {
        store.logEvent('security', 'Failed admin login');
        return json(res, 401, { ok: false, error: 'Wrong password.' });
      }
      res.setHeader('Set-Cookie', makeSessionCookie(req));
      store.logEvent('admin', 'Admin signed in');
      return json(res, 200, { ok: true });
    }
    if (p === '/api/admin/logout' && method === 'POST') {
      res.setHeader('Set-Cookie', clearSessionCookie());
      return json(res, 200, { ok: true });
    }
    if (p === '/api/admin/session' && method === 'GET') {
      return json(res, 200, { authed: isAdmin(req), usingDefaultPassword });
    }

    if (p.startsWith('/api/admin/')) {
      if (!isAdmin(req)) return json(res, 401, { ok: false, error: 'unauthorized' });

      if (p === '/api/admin/overview' && method === 'GET') {
        return json(res, 200, { ok: true, ...overview(), usingDefaultPassword });
      }

      if (p === '/api/admin/reports' && method === 'GET') {
        const status = url.searchParams.get('status') || 'open';
        const list = store.data.reports
          .filter(r => status === 'all' ? true : r.status === status)
          .slice(0, 200)
          .map(r => ({ ...r, strikeCount: r.reportedHash ? store.countWarnings(r.reportedHash, 30) : 0 }));
        return json(res, 200, { ok: true, reports: list });
      }

      const reportMatch = p.match(/^\/api\/admin\/reports\/(R-[A-F0-9]+)\/action$/);
      if (reportMatch && method === 'POST') {
        const report = store.data.reports.find(r => r.id === reportMatch[1]);
        if (!report) return json(res, 404, { ok: false, error: 'Report not found' });
        if (report.status !== 'open') return json(res, 409, { ok: false, error: 'Report already handled' });
        let body;
        try { body = await readJson(req, 8 * 1024); } catch (err) { return json(res, err.status || 400, { ok: false, error: err.message }); }
        const action = String(body.action || '');
        const note = String(body.note || '').slice(0, 300);
        if (action === 'dismiss') {
          report.status = 'dismissed'; report.action = 'dismissed'; report.note = note;
          report.resolvedAt = Date.now(); report.resolvedBy = 'admin';
          store.logEvent('report', `${report.id} dismissed`);
        } else if (action === 'warn') {
          if (!report.reportedHash) return json(res, 400, { ok: false, error: 'No device on this report' });
          store.addWarning(report.reportedHash, 'Report: ' + report.reason);
          report.status = 'resolved'; report.action = 'warned'; report.note = note;
          report.resolvedAt = Date.now(); report.resolvedBy = 'admin';
          store.logEvent('warn', `${report.id}: warning sent`);
        } else if (action === 'ban') {
          if (!report.reportedHash) return json(res, 400, { ok: false, error: 'No device on this report' });
          const rawHours = Number(body.hours);
          const hours = rawHours === 0 ? 0 : clampInt(rawHours, 1, 24 * 365, 24);
          const ban = hub.banHash(report.reportedHash, { reason: note || ('Report: ' + report.reason), hours, reportId: report.id });
          report.status = 'resolved'; report.action = 'banned'; report.note = note;
          report.resolvedAt = Date.now(); report.resolvedBy = 'admin';
          store.logEvent('ban', `${report.id} => ${ban.id} (${hours === 0 ? 'permanent' : hours + 'h'})`);
          hub.enforceBan(report.reportedHash, ban);
          store.save();
          return json(res, 200, { ok: true, ban });
        } else {
          return json(res, 400, { ok: false, error: 'Unknown action' });
        }
        store.save();
        return json(res, 200, { ok: true, report });
      }

      if (p === '/api/admin/bans' && method === 'GET') {
        const filterState = url.searchParams.get('show') || 'all';
        const now = Date.now();
        const bans = store.data.bans
          .map(b => {
            const v = store.banView(b);
            return v;
          })
          .filter(b => filterState === 'all' ? true : filterState === 'active' ? b.state === 'active' : b.state !== 'active')
          .slice(0, 300);
        return json(res, 200, { ok: true, bans, now });
      }

      if (p === '/api/admin/bans' && method === 'POST') {
        let body;
        try { body = await readJson(req, 8 * 1024); } catch (err) { return json(res, err.status || 400, { ok: false, error: err.message }); }
        const hash = String(body.deviceHash || '').trim();
        const reason = String(body.reason || 'Breaking the community rules').slice(0, 300);
        if (!/^[a-f0-9]{16,64}$/i.test(hash)) return json(res, 400, { ok: false, error: 'A device hash (hex) is required.' });
        const rawHours = Number(body.hours);
        const hours = rawHours === 0 ? 0 : clampInt(rawHours, 1, 24 * 365, 24);
        const ban = hub.banHash(hash.toLowerCase(), { reason, hours });
        hub.enforceBan(hash.toLowerCase(), ban);
        store.save();
        return json(res, 200, { ok: true, ban });
      }

      const liftMatch = p.match(/^\/api\/admin\/bans\/(B-[A-F0-9]+)\/lift$/);
      if (liftMatch && method === 'POST') {
        const ban = store.liftBan(liftMatch[1], 'admin');
        if (!ban) return json(res, 404, { ok: false, error: 'Ban not found' });
        return json(res, 200, { ok: true, ban: store.banView(ban) });
      }

      if (p === '/api/admin/appeals' && method === 'GET') {
        return json(res, 200, { ok: true, appeals: store.data.appeals.slice(0, 200) });
      }

      const appealMatch = p.match(/^\/api\/admin\/appeals\/(A-[A-F0-9]+)\/decide$/);
      if (appealMatch && method === 'POST') {
        const appeal = store.data.appeals.find(a => a.id === appealMatch[1]);
        if (!appeal) return json(res, 404, { ok: false, error: 'Appeal not found' });
        if (appeal.status !== 'open') return json(res, 409, { ok: false, error: 'Appeal already decided' });
        let body;
        try { body = await readJson(req, 8 * 1024); } catch (err) { return json(res, err.status || 400, { ok: false, error: err.message }); }
        const accept = body.accept === true;
        const note = String(body.note || '').slice(0, 300);
        if (accept) {
          store.liftBan(appeal.banId, 'appeal ' + appeal.id);
          store.bump('appealsAccepted');
          appeal.status = 'accepted';
        } else {
          appeal.status = 'rejected';
        }
        appeal.decidedAt = Date.now();
        appeal.note = note;
        store.logEvent('appeal', `${appeal.id} ${accept ? 'accepted' : 'rejected'}`);
        store.save();
        return json(res, 200, { ok: true, appeal });
      }

      if (p === '/api/admin/settings' && method === 'GET') {
        return json(res, 200, { ok: true, settings: store.settings });
      }

      if (p === '/api/admin/settings' && method === 'POST') {
        let body;
        try { body = await readJson(req, 32 * 1024); } catch (err) { return json(res, err.status || 400, { ok: false, error: err.message }); }
        const settings = sanitizeAndSaveSettings(body);
        return json(res, 200, { ok: true, settings });
      }

      return json(res, 404, { ok: false, error: 'not found' });
    }

    if (p.startsWith('/api/')) return json(res, 404, { ok: false, error: 'not found' });

    /* ---- pages ---- */
    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('Method not allowed');
    }

    const clean = p.length > 1 ? p.replace(/\/+$/, '') : p;
    if (clean === '/') {
      return sendFile(res, path.join(PUBLIC_DIR, 'index.html'), '.html', 'no-cache', method === 'HEAD');
    }
    if (clean === '/admin') {
      return sendFile(res, path.join(PUBLIC_DIR, 'admin.html'), '.html', 'no-cache', method === 'HEAD');
    }
    if (clean === '/robots.txt') {
      const body = 'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: https://' + (req.headers.host || 'localhost') + '/sitemap.xml\n';
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' });
      return res.end(body);
    }
    if (clean === '/ads.txt') {
      const g = (store.settings.ads && store.settings.ads.adsense) || {};
      const publisher = String(g.client || '').replace(/^ca-/, '');
      const body = /^pub-\d{10,20}$/.test(publisher) ? `google.com, ${publisher}, DIRECT, f08c47fec0942fa0\n` : '';
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' });
      return res.end(body);
    }
    if (clean === '/sitemap.xml') {
      const host = req.headers.host || 'localhost';
      const urls = ['/', ...PAGE_SLUGS].map(s => `<url><loc>https://${host}${s}</loc><lastmod>2026-12-26</lastmod></url>`).join('');
      res.writeHead(200, { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' });
      return res.end(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`);
    }
    if (clean === '/favicon.ico') {
      return sendFile(res, path.join(PUBLIC_DIR, 'favicon.svg'), '.svg', 'public, max-age=86400', method === 'HEAD');
    }
    const slug = clean.startsWith('/') ? clean.slice(1) : clean;
    if (Object.prototype.hasOwnProperty.call(pages.PAGES, slug)) {
      return html(res, 200, pages.renderPage(slug, { adsense: store.settings.ads.adsense }));
    }

    /* ---- static files (public/) ---- */
    let rel;
    try { rel = decodeURIComponent(clean.slice(1)); } catch { rel = ''; }
    if (rel && !rel.includes('\0')) {
      const abs = path.resolve(PUBLIC_DIR, rel);
      const rootWithSep = PUBLIC_DIR.endsWith(path.sep) ? PUBLIC_DIR : PUBLIC_DIR + path.sep;
      if (abs.startsWith(rootWithSep) && fs.existsSync(abs) && fs.statSync(abs).isFile()) {
        if (clean === '/index.html' || clean === '/admin.html') {
          // canonical URLs only
          res.writeHead(302, { location: clean === '/index.html' ? '/' : '/admin' });
          return res.end();
        }
        const ext = path.extname(abs).toLowerCase();
        // HTML, JS and CSS must refresh promptly after a deploy so markup, styles and
        // AdSense wiring stay in sync; images and icons can be cached for a while.
        const cache = ['.html', '.css', '.js'].includes(ext) ? 'no-cache' : 'public, max-age=600';
        return sendFile(res, abs, ext, cache, method === 'HEAD');
      }
    }

    if ((req.headers.accept || '').includes('text/html')) {
      return html(res, 404, pages.notFoundPage());
    }
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }

  function sendFile(res, abs, ext, cache, headOnly) {
    let data;
    try { data = fs.readFileSync(abs); } catch { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }
    res.writeHead(200, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'cache-control': cache || 'no-cache',
      'content-length': data.length
    });
    res.end(headOnly ? undefined : data);
  }

  const server = http.createServer((req, res) => {
    handler(req, res).catch(err => {
      console.error('[http] handler error:', err);
      if (!res.headersSent) json(res, 500, { ok: false, error: 'server error' });
      else { try { res.end(); } catch { /* ignore */ } }
    });
  });
  // generous idle timeout; WebSockets are handled separately by ws
  server.requestTimeout = 30000;
  server.headersTimeout = 20000;
  hub.attach(server);

  async function start(port = 0, host = '0.0.0.0') {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, () => { server.off('error', reject); resolve(); });
    });
    return server.address().port;
  }

  async function stop() {
    hub.close();
    store.prune();
    store.flush();
    await new Promise(resolve => server.close(() => resolve()));
  }

  return { server, hub, start, stop, adminPassword, usingDefaultPassword };
}

module.exports = { createApp };

if (require.main === module) {
  const app = createApp();
  const port = Number(process.env.PORT) || 3000;
  app.start(port, '0.0.0.0').then(p => {
    console.log(`Opare is running on http://localhost:${p}  (admin: /admin)`);
    if (app.usingDefaultPassword) {
      console.warn('  WARNING: ADMIN_PASSWORD is not set — using the default password. Set ADMIN_PASSWORD and APP_SECRET before going live.');
    }
    if (!process.env.APP_SECRET) {
      console.warn('  WARNING: APP_SECRET is not set — using a development secret. Set it before going live.');
    }
  }).catch(err => {
    console.error('Failed to start:', err);
    process.exit(1);
  });

  const shutdown = () => {
    app.stop().then(() => process.exit(0)).catch(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

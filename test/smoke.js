'use strict';
/*
 * Opare — smoke test. Runs the real server on an ephemeral port with a throw-away data folder.
 * Usage: npm test
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { WebSocket } = require('ws');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'opare-test-'));
process.env.DATA_DIR = tmpDir;
process.env.APP_SECRET = 'test-secret-for-smoke';
process.env.ADMIN_PASSWORD = 'test-admin-pass';

const { createApp } = require('../server.js');

const sleep = ms => new Promise(r => setTimeout(r, ms));

function makeClient(port, device) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const history = [];
  const waiters = [];
  let cursor = 0;
  let closed = false;

  ws.on('message', raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    history.push(msg);
    for (let i = 0; i < waiters.length; i++) {
      if (waiters[i].pred(msg)) {
        const w = waiters.splice(i, 1)[0];
        clearTimeout(w.timer);
        cursor = history.length;
        w.resolve(msg);
        return;
      }
    }
  });
  ws.on('close', () => { closed = true; });

  const opened = new Promise((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });

  function send(obj) { ws.send(JSON.stringify(obj)); }

  function waitFor(pred, label = 'message', timeout = 6000) {
    if (typeof pred === 'string') {
      const type = pred;
      pred = m => m.t === type;
      label = type;
    }
    for (let i = cursor; i < history.length; i++) {
      if (pred(history[i])) {
        cursor = i + 1;
        return Promise.resolve(history[i]);
      }
    }
    return new Promise((resolve, reject) => {
      const w = { pred, resolve, timer: null };
      w.timer = setTimeout(() => {
        const idx = waiters.indexOf(w);
        if (idx !== -1) waiters.splice(idx, 1);
        reject(new Error(`Timed out waiting for ${label}. Got: ${JSON.stringify(history.slice(-6))}`));
      }, timeout);
      waiters.push(w);
    });
  }

  async function hello(extra = {}) {
    await opened;
    send({ t: 'hello', device, lang: 'en', ...extra });
    return waitFor('welcome', 'welcome');
  }

  function close() { try { ws.close(); } catch { /* ignore */ } }

  return { ws, opened, send, waitFor, hello, close, history, isClosed: () => closed };
}

async function run() {
  const app = createApp({ adminPassword: 'test-admin-pass', secret: 'test-secret-for-smoke' });
  const port = await app.start(0, '127.0.0.1');
  const base = `http://127.0.0.1:${port}`;
  const results = [];
  const step = async (name, fn) => {
    try { await fn(); results.push(`  ok  ${name}`); }
    catch (err) { results.push(`FAIL  ${name}\n      ${err.message}`); throw err; }
  };

  let cookie = '';
  async function admin(pathname, opts = {}) {
    const init = { method: opts.method || 'GET', headers: { ...(opts.headers || {}) } };
    if (cookie) init.headers.cookie = cookie;
    if (opts.body !== undefined) {
      init.headers['content-type'] = 'application/json';
      init.body = JSON.stringify(opts.body);
    }
    const res = await fetch(base + pathname, init);
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not json */ }
    return { status: res.status, json, text };
  }

  const DEV_A = 'device-aaaa-1111-aaaa';
  const DEV_B = 'device-bbbb-2222-bbbb';
  const DEV_C = 'device-cccc-3333-cccc';

  let a, b, c, un;

  try {
    await step('home page and static assets are served', async () => {
      const home = await fetch(base + '/');
      assert.equal(home.status, 200);
      const html = await home.text();
      assert.match(html, /Opare/);
      assert.match(html, /\/app\.js/);
      assert.match(home.headers.get('content-security-policy') || '', /default-src 'self'/);
      assert.match(home.headers.get('content-security-policy') || '', /script-src[^;]*https:\/\/pagead2\.googlesyndication\.com/);
      assert.match(home.headers.get('content-security-policy') || '', /frame-src[^;]*https:\/\/googleads\.g\.doubleclick\.net/);
      assert.equal(home.headers.get('x-frame-options'), 'DENY');
      assert.match(html, /google-adsense-account" content="ca-pub-5396101717786472"/);
      assert.match(html, /pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js\?client=ca-pub-5396101717786472/);
      assert.match(html, /data-ad-slot="3242263083"/);
      const adminHtml = await (await fetch(base + '/admin')).text();
      assert.doesNotMatch(adminHtml, /adsbygoogle\.js/);
      for (const p of ['/admin', '/about', '/safety', '/privacy', '/terms', '/help', '/updates', '/transparency', '/styles.css', '/i18n.js', '/app.js', '/admin.js', '/admin.css', '/favicon.svg', '/manifest.json', '/robots.txt', '/sitemap.xml', '/ads.txt']) {
        const r = await fetch(base + p);
        assert.equal(r.status, 200, `${p} should be 200, got ${r.status}`);
      }
      const adsTxt = await (await fetch(base + '/ads.txt')).text();
      assert.match(adsTxt, /^google\.com, pub-5396101717786472, DIRECT, f08c47fec0942fa0/);
      const aboutHtml = await (await fetch(base + '/about')).text();
      assert.match(aboutHtml, /data-ad-format="fluid"/);
      assert.match(aboutHtml, /data-ad-slot="6605273116"/);
      assert.match(aboutHtml, /data-ad-layout="in-article"/);
      const missing = await fetch(base + '/no-such-page', { headers: { accept: 'text/html' } });
      assert.equal(missing.status, 404);
      assert.match(await missing.text(), /Opare/);
    });

    await step('config API returns defaults', async () => {
      const { status, json } = await admin('/api/config');
      assert.equal(status, 200);
      assert.equal(json.ads.enabled, false); // placeholder sponsor card is off by default
      assert.equal(json.ads.adsense.enabled, true);
      assert.equal(json.ads.adsense.client, 'ca-pub-5396101717786472');
      assert.equal(json.ads.adsense.inArticleSlot, '6605273116');
      assert.equal(json.ads.adsense.multiplexSlot, '3242263083');
      assert.equal(json.maintenance, false);
      assert.ok(json.maxMsgLength >= 100);
    });

    await step('admin API requires a session', async () => {
      const r = await admin('/api/admin/overview');
      assert.equal(r.status, 401);
      const login = await admin('/api/admin/login', { method: 'POST', body: { password: 'wrong' } });
      assert.equal(login.status, 401);
    });

    await step('admin login sets a session cookie', async () => {
      const res = await fetch(base + '/api/admin/login', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: 'test-admin-pass' })
      });
      assert.equal(res.status, 200);
      const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie')];
      cookie = String(setCookie[0] || '').split(';')[0];
      assert.match(cookie, /^opare_admin=\d+\.[a-f0-9]+$/);
      const ov = await admin('/api/admin/overview');
      assert.equal(ov.status, 200);
      assert.equal(ov.json.ok, true);
    });

    await step('two visitors match and exchange messages', async () => {
      a = makeClient(port, DEV_A);
      b = makeClient(port, DEV_B);
      await a.hello();
      await b.hello();
      a.send({ t: 'find', region: 'any', interests: [] });
      await a.waitFor('queued');
      b.send({ t: 'find', region: 'any', interests: [] });
      const ma = await a.waitFor('matched');
      const mb = await b.waitFor('matched');
      assert.equal(ma.room, mb.room);
      assert.equal(ma.peer.label, 'stranger');

      a.send({ t: 'msg', text: 'hello there, how are you?' });
      const gotB = await b.waitFor(m => m.t === 'msg' && m.from === 'stranger', 'relayed message');
      assert.equal(gotB.text, 'hello there, how are you?');
      const echoA = await a.waitFor(m => m.t === 'msg' && m.from === 'me', 'own echo');
      assert.equal(echoA.text, 'hello there, how are you?');
    });

    await step('typing indicator works', async () => {
      a.send({ t: 'typing' });
      await b.waitFor('typing');
    });

    await step('filter blocks a phone number before delivery', async () => {
      const before = b.history.length;
      a.send({ t: 'msg', text: 'call me 01712345678' });
      const blocked = await a.waitFor('blocked_msg');
      assert.equal(blocked.code, 'phone');
      const strike = await a.waitFor('strike');
      assert.equal(strike.strikes, 1);
      await sleep(150);
      const leaked = b.history.slice(before).some(m => m.t === 'msg' && /01712345678/.test(m.text));
      assert.equal(leaked, false, 'blocked message must not reach the other person');
    });

    await step('filter blocks links and offensive words', async () => {
      a.send({ t: 'msg', text: 'visit https://example.com now' });
      assert.equal((await a.waitFor('blocked_msg')).code, 'link');
      a.send({ t: 'msg', text: 'tui ekta madarchod' });
      assert.equal((await a.waitFor('blocked_msg')).code, 'word');
      // third strike => automatic ban (2 from the phone/link above + the word just now = 3 strikes)
      const banned = await a.waitFor('banned');
      assert.match(banned.banId, /^B-[A-F0-9]{6}$/);
      assert.equal(banned.banId.length > 3, true);
    });

    await step('banned visitor is refused and sees the ban', async () => {
      a.close();
      const a2 = makeClient(port, DEV_A);
      await a2.hello();
      const banned = await a2.waitFor('banned');
      assert.equal(banned.reason.length > 0, true);
      a2.close();

      // b received ended because a was removed
      const ended = await b.waitFor('ended');
      assert.ok(['left', 'banned'].includes(ended.reason));
    });

    await step('a threat is stopped, auto-reported against its sender, and the other person is not blamed', async () => {
      const DEV_T1 = 'device-threat-1111-aaaa';
      const DEV_T2 = 'device-threat-2222-bbbb';
      const t1 = makeClient(port, DEV_T1);
      const t2 = makeClient(port, DEV_T2);
      await t1.hello();
      await t2.hello();
      t1.send({ t: 'find', region: 'any', interests: [] });
      await t1.waitFor('queued');
      t2.send({ t: 'find', region: 'any', interests: [] });
      await t1.waitFor('matched');
      await t2.waitFor('matched');

      t2.send({ t: 'msg', text: 'hi, this chat is fine' });
      await t1.waitFor(m => m.t === 'msg' && m.text === 'hi, this chat is fine');
      t1.send({ t: 'msg', text: 'i will kill you' });

      const blk = await t1.waitFor('blocked_msg');
      assert.equal(blk.code, 'threat');
      assert.equal(blk.autoReport, true);
      const stopped = await t1.waitFor('ended');
      assert.equal(stopped.reason, 'stopped');
      const peerEnded = await t2.waitFor('ended');
      assert.equal(peerEnded.reason, 'reported');
      await sleep(120);
      assert.equal(t2.history.some(m => m.t === 'msg' && /kill you/.test(m.text)), false, 'threat must never be delivered');

      const reports = await admin('/api/admin/reports?status=open');
      const rep = reports.json.reports.find(r => r.auto && r.reason === 'threat');
      assert.ok(rep, 'auto threat report should exist');
      assert.equal(rep.reportedHash, app.hub.hashDevice(DEV_T1), 'the sender of the threat is the reported browser');
      assert.equal(rep.reporterHash, null);
      assert.ok(rep.messages.some(m => m.who === 'b' && m.blocked && /kill you/.test(m.text)), 'blocked threat is attached as side b');
      assert.ok(rep.messages.some(m => m.who === 'a' && m.text === 'hi, this chat is fine'), 'the other person is side a');
      const dismiss = await admin(`/api/admin/reports/${rep.id}/action`, { method: 'POST', body: { action: 'dismiss', note: 'smoke test' } });
      assert.equal(dismiss.status, 200);
      t1.close(); t2.close();
    });

    await step('a refresh resumes the chat with history and tells the other person', async () => {
      const DEV_R1 = 'device-resume-1111-aaaa';
      const DEV_R2 = 'device-resume-2222-bbbb';
      const r1 = makeClient(port, DEV_R1);
      const r2 = makeClient(port, DEV_R2);
      const w1 = await r1.hello();
      const w2 = await r2.hello();
      r1.send({ t: 'find', region: 'any', interests: [] });
      await r1.waitFor('queued');
      r2.send({ t: 'find', region: 'any', interests: [] });
      await r1.waitFor('matched');
      await r2.waitFor('matched');
      r1.send({ t: 'msg', text: 'first message' });
      await r2.waitFor(m => m.t === 'msg' && m.text === 'first message');
      await r1.waitFor(m => m.t === 'msg' && m.from === 'me');

      r2.close();
      await r1.waitFor(m => m.t === 'sys' && m.code === 'disconnected');

      const r2b = makeClient(port, DEV_R2);
      const w2b = await r2b.hello({ resume: w2.token });
      assert.equal(w2b.resumed, true);
      const resumed = await r2b.waitFor('resumed');
      assert.ok(resumed.messages.some(m => m.text === 'first message' && m.from === 'stranger'));
      await r1.waitFor(m => m.t === 'sys' && m.code === 'back');

      r1.send({ t: 'msg', text: 'second message' });
      const back = await r2b.waitFor(m => m.t === 'msg' && m.text === 'second message');
      assert.equal(back.from, 'stranger');
      r1.close(); r2b.close();
      assert.ok(w1.token && w2.token);
    });

    await step('manual report with transcript and admin ban', async () => {
      b.close();
      a = makeClient(port, DEV_C);
      b = makeClient(port, DEV_B);
      await a.hello();
      await b.hello();
      a.send({ t: 'find', region: 'any', interests: [] });
      await a.waitFor('queued');
      b.send({ t: 'find', region: 'any', interests: [] });
      await a.waitFor('matched');
      await b.waitFor('matched');

      b.send({ t: 'msg', text: 'nice to meet you' });
      await a.waitFor(m => m.t === 'msg' && m.text === 'nice to meet you');
      a.send({ t: 'report', reason: 'abuse' });
      const reported = await a.waitFor('reported');
      assert.match(reported.reportId, /^R-[A-F0-9]{6}$/);

      const reports = await admin('/api/admin/reports?status=open');
      const rep = reports.json.reports.find(r => r.id === reported.reportId);
      assert.ok(rep, 'report should be listed');
      assert.equal(rep.reason, 'abuse');
      // "nice to meet you" was written by the reported browser (b), so the transcript must mark it as side b
      assert.ok(rep.messages.some(m => m.text === 'nice to meet you' && m.who === 'b'), 'reported browser should be side b');
      assert.ok(!rep.messages.some(m => m.who === 'a'), 'reporter wrote nothing, so side a should be empty');
      assert.ok(rep.reportedHash, 'reported browser hash should be stored');
      assert.notEqual(rep.reportedHash, rep.reporterHash);

      const act = await admin(`/api/admin/reports/${rep.id}/action`, { method: 'POST', body: { action: 'ban', hours: 24, note: 'test ban' } });
      assert.equal(act.status, 200);
      assert.match(act.json.ban.id, /^B-/);

      // the banned side of the report is B (not B the test client — the reported browser)
      const devOfReported = rep.reportedHash === app.hub.hashDevice(DEV_C) ? DEV_C : DEV_B;
      const victim = makeClient(port, devOfReported);
      await victim.hello();
      const banned = await victim.waitFor('banned');
      assert.equal(banned.banId, act.json.ban.id);
      victim.close();

      // double-handling is rejected
      const again = await admin(`/api/admin/reports/${rep.id}/action`, { method: 'POST', body: { action: 'dismiss' } });
      assert.equal(again.status, 409);
    });

    await step('appeal flow: submit, list, accept, unban', async () => {
      const bans = await admin('/api/admin/bans?show=active');
      const hashB = app.hub.hashDevice(DEV_B);
      const hashC = app.hub.hashDevice(DEV_C);
      const active = bans.json.bans.find(x => x.deviceHash === hashB || x.deviceHash === hashC);
      assert.ok(active, 'an active ban for the reported browser should exist');
      const bannedDevice = active.deviceHash === hashB ? DEV_B : DEV_C;

      // wrong browser cannot appeal
      const wrong = await admin('/api/appeal', { method: 'POST', body: { banId: active.id, text: 'This was a mistake, please review.', device: 'some-other-device' } });
      assert.equal(wrong.status, 403);

      const appeal = await admin('/api/appeal', { method: 'POST', body: { banId: active.id, text: 'This was a mistake, please review.', device: bannedDevice } });
      assert.equal(appeal.status, 200);
      assert.match(appeal.json.id, /^A-[A-F0-9]{6}$/);

      const list = await admin('/api/admin/appeals');
      assert.ok(list.json.appeals.some(x => x.id === appeal.json.id && x.status === 'open'));

      const decide = await admin(`/api/admin/appeals/${appeal.json.id}/decide`, { method: 'POST', body: { accept: true, note: 'ok' } });
      assert.equal(decide.status, 200);
      assert.equal(decide.json.appeal.status, 'accepted');

      const un = makeClient(port, bannedDevice);
      await un.hello();
      un.send({ t: 'find', region: 'any', interests: [] });
      const q = await un.waitFor(m => m.t === 'queued' || m.t === 'matched', 'unbanned visitor can search');
      assert.ok(q);
      un.close();

      const nums = await admin('/api/numbers.json');
      assert.ok(nums.json.appeals >= 1);
      assert.ok(nums.json.appealsAccepted >= 1);
      assert.ok(nums.json.bans >= 1);
      assert.ok(nums.json.chats >= 1);
      assert.ok(nums.json.messages >= 1);
    });

    await step('settings: sponsor card, notice and filter word list update live', async () => {
      const cur = await admin('/api/admin/settings');
      const settings = cur.json.settings;
      settings.noticeEn = 'Test notice EN';
      settings.noticeBn = 'পরীক্ষা নোটিশ';
      settings.ads.titleEn = 'Test Sponsor';
      settings.ads.titleBn = 'টেস্ট স্পনসর';
      settings.ads.enabled = true;
      const save = await admin('/api/admin/settings', { method: 'POST', body: settings });
      assert.equal(save.status, 200);

      const cfg = await admin('/api/config');
      assert.equal(cfg.json.ads.titleEn, 'Test Sponsor');
      assert.equal(cfg.json.notice.en, 'Test notice EN');

      // custom blocked word
      const f = await admin('/api/admin/settings', { method: 'POST', body: { filter: { extraWords: 'badwordxyz' } } });
      assert.equal(f.status, 200);
      c = makeClient(port, 'device-dddd-4444-dddd');
      un = makeClient(port, 'device-eeee-5555-eeee');
      await c.hello();
      await un.hello();
      c.send({ t: 'find', region: 'any', interests: [] });
      await c.waitFor('queued');
      un.send({ t: 'find', region: 'any', interests: [] });
      await c.waitFor('matched');
      await un.waitFor('matched');
      c.send({ t: 'msg', text: 'this is badwordxyz here' });
      const blk = await c.waitFor('blocked_msg');
      assert.equal(blk.code, 'word');
    });

    await step('adsense settings apply live and bad slots are ignored', async () => {
      const off = await admin('/api/admin/settings', { method: 'POST', body: { ads: { adsense: { enabled: false } } } });
      assert.equal(off.status, 200);
      assert.equal(off.json.settings.ads.adsense.enabled, false);
      const aboutOff = await (await fetch(base + '/about')).text();
      assert.doesNotMatch(aboutOff, /data-ad-slot="6605273116"/);
      assert.match(aboutOff, /google-adsense-account/); // verification meta stays for AdSense review
      const cfgOff = await admin('/api/config');
      assert.equal(cfgOff.json.ads.adsense.enabled, false);

      const bad = await admin('/api/admin/settings', { method: 'POST', body: { ads: { adsense: { enabled: true, inArticleSlot: 'abc<script>', multiplexSlot: '123' } } } });
      assert.equal(bad.status, 200);
      assert.equal(bad.json.settings.ads.adsense.inArticleSlot, '6605273116');
      assert.equal(bad.json.settings.ads.adsense.multiplexSlot, '3242263083');
      assert.equal(bad.json.settings.ads.adsense.enabled, true);
      const aboutOn = await (await fetch(base + '/about')).text();
      assert.match(aboutOn, /data-ad-slot="6605273116"/);
    });

    await step('maintenance mode ends chats and blocks new ones', async () => {
      const save = await admin('/api/admin/settings', { method: 'POST', body: { maintenance: true } });
      assert.equal(save.status, 200);
      await c.waitFor('maintenance');
      await un.waitFor('ended');
      c.close(); un.close();

      const d = makeClient(port, 'device-ffff-6666-ffff');
      await d.hello();
      await d.waitFor('maintenance');
      d.close();

      const cfg = await admin('/api/config');
      assert.equal(cfg.json.maintenance, true);

      const off = await admin('/api/admin/settings', { method: 'POST', body: { maintenance: false } });
      assert.equal(off.status, 200);
      const cfg2 = await admin('/api/config');
      assert.equal(cfg2.json.maintenance, false);
    });

    await step('admin can ban and lift by device hash directly', async () => {
      const hash = app.hub.hashDevice('device-gggg-7777-gggg');
      const ban = await admin('/api/admin/bans', { method: 'POST', body: { deviceHash: hash, hours: 1, reason: 'manual test' } });
      assert.equal(ban.status, 200);
      const g = makeClient(port, 'device-gggg-7777-gggg');
      await g.hello();
      const banned = await g.waitFor('banned');
      g.close();
      const lift = await admin(`/api/admin/bans/${banned.banId}/lift`, { method: 'POST' });
      assert.equal(lift.status, 200);
      assert.equal(lift.json.ban.state, 'lifted');
    });

    await step('path traversal and unknown APIs are refused', async () => {
      const t1 = await fetch(base + '/..%2fserver.js');
      assert.equal(t1.status, 404);
      const t2 = await admin('/api/nope');
      assert.equal(t2.status, 404);
      const t3 = await admin('/api/admin/overview');
      assert.equal(t3.status, 200, 'still signed in');
    });
  } finally {
    try { if (a) a.close(); } catch { /* ignore */ }
    try { if (b) b.close(); } catch { /* ignore */ }
    try { if (c) c.close(); } catch { /* ignore */ }
    await app.stop().catch(() => {});
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }

  console.log(results.join('\n'));
  console.log(`\nAll ${results.length} smoke checks passed.`);
}

run().catch(err => {
  console.error('\nSMOKE TEST FAILED:', err && err.stack ? err.stack : err);
  process.exit(1);
});

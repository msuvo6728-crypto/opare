'use strict';
/*
 * Opare — tiny JSON file store.
 * Chats never touch this file: only settings, counters, bans, reports and appeals do.
 * Zero native dependencies so it runs on any free Node host.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const MAX_EVENTS = 80;

function dayKey(ts = Date.now()) {
  // Bangladesh calendar day (UTC+6)
  return new Date(ts + 6 * HOUR_MS).toISOString().slice(0, 10);
}

function shortId(prefix, bytes = 3) {
  return prefix + '-' + crypto.randomBytes(bytes).toString('hex').toUpperCase();
}

function defaultData() {
  return {
    v: 1,
    settings: {
      noticeBn: '',
      noticeEn: '',
      maintenance: false,
      maintenanceBn: 'সাইটটি সাময়িকভাবে বন্ধ আছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
      maintenanceEn: 'The site is closed for a short while. Please try again soon.',
      ads: {
        enabled: false,
        badgeBn: 'স্পন্সরড',
        badgeEn: 'Sponsored',
        titleBn: 'তোমার ব্র্যান্ড এখানে',
        titleEn: 'Your brand could be here',
        textBn: 'হোম পেজের এই কার্ডটি প্রতিদিন হাজারো মানুষের চোখে পড়ে। বিজ্ঞাপনের জন্য আমাদের লিখো।',
        textEn: 'This card on the home page is seen by thousands of people every day. Write to us to advertise here.',
        ctaBn: 'বিস্তারিত',
        ctaEn: 'Learn more',
        url: 'https://example.com/',
        image: '',
        adsense: {
          enabled: true,
          client: 'ca-pub-5396101717786472',
          inArticleSlot: '6605273116',
          multiplexSlot: '3242263083',
          home: true,
          pages: true
        }
      },
      filter: {
        blockLinks: true,
        blockPhones: true,
        blockEmails: true,
        blockWords: true,
        blockThreats: true,
        blockSpam: true,
        strikesBeforeBan: 3,
        banHours: 24,
        autoBanReports: 3,
        extraWords: 'otithi, adanipathor',
        allowedWords: 'balish, balika, gandhi, dickens, cockpit, peacock, shala ghor, magi er'
      },
      limits: {
        maxMsgLength: 500,
        queueFallbackMs: 6000,
        reconnectGraceMs: 90000
      }
    },
    stats: {},
    bans: [],
    warnings: [],
    reports: [],
    appeals: [],
    events: []
  };
}

let data = defaultData();
let saveTimer = null;
let dirty = false;

function mergeDefaults(target, def) {
  // fill missing keys after upgrades without touching stored values
  for (const k of Object.keys(def)) {
    if (target[k] === undefined) {
      target[k] = def[k];
    } else if (def[k] && typeof def[k] === 'object' && !Array.isArray(def[k]) && target[k] && typeof target[k] === 'object' && !Array.isArray(target[k])) {
      mergeDefaults(target[k], def[k]);
    }
  }
  return target;
}

function load() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(DB_FILE)) {
      const raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      data = mergeDefaults(raw, defaultData());
    } else {
      data = defaultData();
      flush();
    }
  } catch (err) {
    console.error('[store] could not read db.json, starting fresh:', err.message);
    data = defaultData();
  }
  prune();
  return data;
}

function flush() {
  dirty = false;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 1));
    fs.renameSync(tmp, DB_FILE);
  } catch (err) {
    console.error('[store] save failed:', err.message);
  }
}

function save() {
  dirty = true;
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    if (dirty) flush();
  }, 150);
  if (saveTimer.unref) saveTimer.unref();
}

function statsDay(day = dayKey()) {
  if (!data.stats[day]) {
    data.stats[day] = { chats: 0, messages: 0, blocked: 0, reports: 0, bans: 0, appeals: 0, appealsAccepted: 0 };
  }
  return data.stats[day];
}

function bump(metric, by = 1) {
  const d = statsDay();
  d[metric] = (d[metric] || 0) + by;
  save();
}

function lastNDays(n) {
  const out = [];
  const now = Date.now();
  for (let i = n - 1; i >= 0; i--) {
    const key = dayKey(now - i * DAY_MS);
    const s = data.stats[key] || { chats: 0, messages: 0, blocked: 0, reports: 0, bans: 0, appeals: 0, appealsAccepted: 0 };
    out.push({ day: key, ...s });
  }
  return out;
}

function totals30() {
  const keys = ['chats', 'messages', 'blocked', 'reports', 'bans', 'appeals', 'appealsAccepted'];
  const total = { days: 30 };
  for (const k of keys) total[k] = 0;
  for (const row of lastNDays(30)) for (const k of keys) total[k] += row[k] || 0;
  return total;
}

function logEvent(type, text) {
  data.events.unshift({ at: Date.now(), type, text });
  if (data.events.length > MAX_EVENTS) data.events.length = MAX_EVENTS;
  save();
}

/* ---------- bans ---------- */

function activeBan(deviceHash) {
  if (!deviceHash) return null;
  const now = Date.now();
  return data.bans.find(b => b.deviceHash === deviceHash && !b.liftedAt && (b.until === null || b.until > now)) || null;
}

function addBan({ deviceHash, reason, hours = 24, createdBy = 'auto', reportId = null }) {
  // reuse an existing active ban for the same device instead of stacking rows
  const existing = activeBan(deviceHash);
  const now = Date.now();
  const until = hours === 0 || hours === null || hours === undefined ? null : now + hours * HOUR_MS;
  if (existing) {
    existing.reason = reason || existing.reason;
    existing.until = existing.until === null ? null : (until === null ? null : Math.max(existing.until, until));
    existing.extendedAt = now;
    existing.extendedBy = createdBy;
    save();
    return existing;
  }
  const ban = {
    id: shortId('B'),
    deviceHash,
    reason: reason || 'Breaking the community rules',
    createdAt: now,
    until,
    createdBy,
    reportId,
    liftedAt: null,
    liftedBy: null
  };
  data.bans.unshift(ban);
  if (data.bans.length > 5000) data.bans.length = 5000;
  bump('bans');
  logEvent('ban', `${ban.id}: ${ban.reason} (${hours ? hours + 'h' : 'permanent'})`);
  return ban;
}

function liftBan(id, by = 'admin') {
  const ban = data.bans.find(b => b.id === id);
  if (!ban || ban.liftedAt) return ban || null;
  ban.liftedAt = Date.now();
  ban.liftedBy = by;
  save();
  logEvent('unban', `${ban.id} lifted by ${by}`);
  return ban;
}

function findBan(id) {
  return data.bans.find(b => b.id === id) || null;
}

function banView(b) {
  const now = Date.now();
  const state = b.liftedAt ? 'lifted' : (b.until !== null && b.until <= now) ? 'expired' : 'active';
  return { ...b, state };
}

/* ---------- warnings ---------- */

function addWarning(deviceHash, reason) {
  const w = { deviceHash, reason, createdAt: Date.now() };
  data.warnings.unshift(w);
  if (data.warnings.length > 5000) data.warnings.length = 5000;
  save();
  return w;
}

function countWarnings(deviceHash, days = 30) {
  const since = Date.now() - days * DAY_MS;
  return data.warnings.filter(w => w.deviceHash === deviceHash && w.createdAt >= since).length;
}

/* ---------- reports ---------- */

function addReport({ reason, reporterHash, reportedHash, messages, auto = false }) {
  const report = {
    id: shortId('R'),
    reason,
    auto,
    createdAt: Date.now(),
    status: 'open',
    reporterHash: reporterHash || null,
    reportedHash: reportedHash || null,
    messages: Array.isArray(messages) ? messages.slice(-50) : [],
    action: null,
    resolvedAt: null,
    resolvedBy: null
  };
  data.reports.unshift(report);
  if (data.reports.length > 1000) data.reports.length = 1000;
  bump('reports');
  logEvent('report', `${report.id}: ${reason}${auto ? ' (auto)' : ''}`);
  return report;
}

function reportsAgainst(deviceHash, hours = 24) {
  const since = Date.now() - hours * HOUR_MS;
  const seen = new Set();
  for (const r of data.reports) {
    if (r.reportedHash === deviceHash && r.createdAt >= since && r.reporterHash) seen.add(r.reporterHash);
  }
  return seen.size;
}

/* ---------- appeals ---------- */

function addAppeal({ banId, deviceHash, text }) {
  const appeal = {
    id: shortId('A'),
    banId,
    deviceHash,
    text,
    createdAt: Date.now(),
    status: 'open',
    decidedAt: null,
    note: ''
  };
  data.appeals.unshift(appeal);
  if (data.appeals.length > 1000) data.appeals.length = 1000;
  bump('appeals');
  logEvent('appeal', `${appeal.id} for ${banId}`);
  return appeal;
}

/* ---------- housekeeping ---------- */

function prune() {
  const cutoff = dayKey(Date.now() - 65 * DAY_MS);
  for (const k of Object.keys(data.stats)) if (k < cutoff) delete data.stats[k];
  const warnCut = Date.now() - 45 * DAY_MS;
  data.warnings = data.warnings.filter(w => w.createdAt >= warnCut);
  // keep at most 500 closed reports (open ones are never dropped)
  let closed = 0;
  data.reports = data.reports.filter(r => {
    if (r.status === 'open') return true;
    closed += 1;
    return closed <= 500;
  });
}

/* ---------- accessors ---------- */

module.exports = {
  DAY_MS,
  HOUR_MS,
  dayKey,
  load,
  flush,
  save,
  prune,
  get data() { return data; },
  get settings() { return data.settings; },
  bump,
  lastNDays,
  totals30,
  logEvent,
  activeBan,
  addBan,
  liftBan,
  findBan,
  banView,
  addWarning,
  countWarnings,
  addReport,
  reportsAgainst,
  addAppeal
};

'use strict';
/*
 * Opare — text moderation filter.
 * Runs before a message is delivered. Bilingual: Bangla script, Banglish and English.
 * Rules come from lib/filter.js (base lists) + admin settings (toggles, extra words, allow list).
 */
const store = require('./store');

const BN_DIGITS = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' };
const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i' };

const LABELS = {
  link: { bn: 'লিংক বা সোশ্যাল আইডি পাঠানো যাবে না।', en: 'Links and social IDs are not allowed.' },
  phone: { bn: 'ফোন নম্বর পাঠানো যাবে না।', en: 'Phone numbers are not allowed.' },
  email: { bn: 'ইমেইল ঠিকানা পাঠানো যাবে না।', en: 'Email addresses are not allowed.' },
  word: { bn: 'অশোভন বা নিষিদ্ধ শব্দ পাঠানো যাবে না।', en: 'Offensive or banned words are not allowed.' },
  threat: { bn: 'হুমকি বা সহিংসতার কথা লেখা যাবে না।', en: 'Threats or violence are not allowed.' },
  spam: { bn: 'একই বার্তা বারবার পাঠানো যাবে না।', en: 'Repeated spam messages are not allowed.' },
  long: { bn: 'বার্তাটি অনেক বড়।', en: 'The message is too long.' },
  empty: { bn: 'কিছু লিখতে হবে।', en: 'Please write something.' },
  rate: { bn: 'খুব দ্রুত মেসেজ পাঠাচ্ছো, একটু থামো।', en: 'You are sending messages too fast. Slow down a little.' }
};

const BASE_WORDS = {
  en: [
    'fuck', 'fucking', 'fucker', 'fucked', 'motherfucker', 'shit', 'bullshit', 'bitch', 'bitches', 'bastard',
    'asshole', 'cunt', 'dick', 'pussy', 'whore', 'slut', 'nigga', 'nigger', 'porn', 'porno', 'nude', 'nudes',
    'horny', 'blowjob', 'handjob', 'boobs', 'tits', 'milf', 'incest', 'xxx', 'rape', 'rapist', 'sex chat',
    'sexting', 'onlyfans', 'fuckbuddy', 'dildo', 'orgasm', 'masturbate', 'masturbation', 'cumshot', 'jerk off'
  ],
  banglish: [
    'chud', 'chuda', 'chudi', 'chudbo', 'chudmu', 'chod', 'choda', 'chodi', 'chodbo', 'chudir', 'chodar',
    'madarchod', 'madar chod', 'mader chod', 'ma chod', 'maa chod', 'magi', 'khanki', 'khankir', 'khankir pola',
    'bhosda', 'bhosdi', 'bhosdike', 'gandu', 'lund', 'loda', 'lauda', 'randi', 'rand', 'putki', 'harami',
    'haramjada', 'haramzada', 'kutta', 'kuttar', 'shala', 'shalar', 'chut', 'chutmarani', 'bokachoda',
    'boka choda', 'tor ma', 'tor mar', 'tor maa', 'dhon', 'dhoner', 'bara bari', 'vodai', 'voda', 'boda',
    'bhodai', 'choda chudi', 'chuda chudi', 'gud', 'guder', 'gud marani'
  ],
  bn: [
    'চুদ', 'চুদা', 'চোদ', 'চোদা', 'চোদন', 'মাদারচোদ', 'মাগি', 'খানকি', 'খানকির', 'ভোদা', 'ভোদাই', 'বোদা',
    'গাণ্ডু', 'গান্ডু', 'লুন্দ', 'লোন্দা', 'রান্ডি', 'পুটকি', 'হারামি', 'হারামজাদা', 'হারামজাদী', 'কুত্তা',
    'কুত্তার', 'শালা', 'শালার', 'চুতমারানি', 'বোকাচোদা', 'ধর্ষণ', 'ধর্ষক'
  ]
};

const BASE_THREATS = {
  en: [
    'kill you', 'i will kill', 'i ll kill', 'ill kill you', 'murder you', 'i will murder', 'shoot you',
    'stab you', 'rape you', 'i will rape', 'hack your account', 'i will hack', 'destroy you', 'beat you up',
    'break your bones', 'kill yourself', 'go die', 'kys', 'find you and kill', 'i know where you live'
  ],
  banglish: [
    'mere felbo', 'mere felb', 'kure felbo', 'kure felb', 'khun korbo', 'khun kore', 'toke mere', 'tomake mere',
    'toke khun', 'tomake khun', 'toke rape', 'tomake rape', 'toke chure', 'tomake chure', 'toke dhoirjo',
    'toke sesh', 'tomake sesh', 'tui mor', 'tui marbi', 'tor ghar', 'tor bari jani'
  ],
  bn: [
    'মেরে ফেলব', 'মেরে ফেল', 'খুন করব', 'খুন করে', 'কুচি করে', 'ধর্ষণ করব', 'শেষ করে দেব', 'তোর ঘর',
    'তোর বাড়ি', 'তুই মর', 'মেরে ফেলবো', 'খুন করবো'
  ]
};

const BASE_ALLOW = [
  'magic', 'magical', 'image', 'imagine', 'cockpit', 'peacock', 'dickens', 'gandhi', 'balish', 'balika',
  'grape', 'drape', 'rapper', 'nigeria', 'niger', 'thorny', 'hodgson', 'cocktail', 'cocky', 'chutney',
  'shala ghor', 'magi er', 'bara', 'bari', 'barite'
];

const TLD = '(?:com|net|org|xyz|info|biz|me|io|co|us|uk|bd|tk|link|site|top|club|live|app|dev|cc|tv|online|store|shop|in|pk|asia|pro|icu|vip|fun|life|world|space|website|tech|edu|gov|mil|ai)';
const SOCIAL = '(?:fb|facebook|insta|insta id|instagram|whatsapp|whats app|telegram|tg|imo|snapchat|snap|tiktok|twitter|viber|messenger|discord|imo id|imo number)';
const CONTACT_INTENT = '(?:id|number|numb|num|account|acc|add me|add kor|add koro|knock|inbox|dm|msg me|message me|link|profile|username|user name|search|find me|follow|sub|cholo|kotha hbe|kotha hobe)';
const URL_RE = /(?:https?:\/\/|www\.)/i;
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const EMAIL_SPOKEN_RE = /\b[a-z0-9._-]+\s*(?:\(at\)|\[at\]|\s+at\s+)\s*[a-z0-9-]+\s*(?:\(dot\)|\[dot\]|\s+dot\s+)\s*[a-z]{2,}\b/i;
const DOMAIN_RE = new RegExp('(^|[^a-z0-9-])[a-z0-9-]{2,}\\.' + TLD + '(?![a-z0-9-])', 'i');
const HANDLE_RE = /(^|[\s(])@[a-z0-9_.]{2,}/i;
const TG_LINK_RE = /\b(?:t\.me|wa\.me|m\.me|tinyurl|bit\.ly|rb\.gy|cutt\.ly)\b/i;

function toAsciiDigits(s) {
  return String(s).replace(/[০-৯]/g, ch => BN_DIGITS[ch] || ch);
}

function normWords(s) {
  let out = toAsciiDigits(String(s)).toLowerCase();
  out = out.replace(/[013457@$!]/g, ch => LEET[ch] || ch);
  return out.replace(/\s+/g, ' ').trim();
}

function normPlain(s) {
  return toAsciiDigits(String(s)).toLowerCase().replace(/\s+/g, ' ').trim();
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildMatcher(words, allowSet) {
  const exact = new Set();
  const phrases = [];
  const contains = [];
  for (const w of words) {
    if (!w) continue;
    if (allowSet.has(w)) continue;
    if (/[\u0980-\u09FF]/.test(w)) {
      contains.push(w);
    } else if (w.includes(' ')) {
      phrases.push(w);
    } else {
      exact.add(w.slice(0, 1) + w.slice(1)); // latin lowercase
    }
  }
  const exactList = [...exact].filter(w => !allowSet.has(w));
  const exactRe = exactList.length
    ? new RegExp('(?<![a-z0-9])(' + exactList.map(escapeRe).join('|') + ')(?![a-z0-9])')
    : null;
  return { exactRe, exactSet: new Set(exactList), phrases, contains };
}

function matches(matcher, textWords, textRaw) {
  if (matcher.exactRe) {
    const m = matcher.exactRe.exec(textWords);
    if (m) return m[1];
  }
  for (const p of matcher.phrases) {
    if (textWords.includes(p)) return p;
  }
  for (const c of matcher.contains) {
    if (textRaw.includes(c)) return c;
  }
  return null;
}

let cacheKey = '';
let cache = null;

function compiled() {
  const f = store.settings.filter;
  const key = JSON.stringify([f.extraWords, f.allowedWords]);
  if (cache && key === cacheKey) return cache;

  const allow = new Set(BASE_ALLOW);
  for (const w of String(f.allowedWords || '').split(',')) {
    const t = w.trim().toLowerCase();
    if (t) allow.add(t);
  }
  const extraEn = [], extraBn = [];
  for (const w of String(f.extraWords || '').split(',')) {
    const t = w.trim();
    if (!t) continue;
    if (/[\u0980-\u09FF]/.test(t)) extraBn.push(t); else extraEn.push(t.toLowerCase());
  }

  const words = {
    en: buildMatcher([...BASE_WORDS.en, ...extraEn], allow),
    banglish: buildMatcher([...BASE_WORDS.banglish, ...extraEn], allow),
    bn: buildMatcher([...BASE_WORDS.bn, ...extraBn], allow)
  };
  // Threats are a fixed list: admin "extra words" are ordinary blocked words, never auto-reports.
  const threats = {
    en: buildMatcher(BASE_THREATS.en, new Set()),
    banglish: buildMatcher(BASE_THREATS.banglish, new Set()),
    bn: buildMatcher(BASE_THREATS.bn, new Set())
  };

  cacheKey = key;
  cache = { words, threats, allow };
  return cache;
}

function invalidate() {
  cache = null;
  cacheKey = '';
}

function result(code, autoReport = false) {
  return { ok: false, code, autoReport, label: LABELS[code] || LABELS.word };
}

/**
 * Clean user text: keep newlines collapsed, trim, cap length.
 */
function cleanText(text, maxLen) {
  return String(text == null ? '' : text)
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim()
    .slice(0, maxLen);
}

function hasPhone(raw) {
  const digits = toAsciiDigits(raw);
  // compact away separators people put inside numbers (spaces, dots, dashes, parens)
  const compact = digits.replace(/[\s.\-_()]/g, '');
  if (/(?:\+?88)?01[3-9]\d{8}/.test(compact)) return true;
  if (/\+?8801[3-9]\d{8}/.test(compact)) return true;
  if (/\d{10,}/.test(compact)) return true;
  // a run of digits split only by single spaces: "0171 234 5678"
  if (/(?:\d[\s.\-]?){10,}/.test(digits.replace(/[^\d\s.\-]/g, ' '))) return true;
  return false;
}

function hasLink(raw) {
  if (URL_RE.test(raw)) return true;
  if (TG_LINK_RE.test(raw)) return true;
  if (DOMAIN_RE.test(raw)) return true;
  if (HANDLE_RE.test(raw)) return true;
  const social = new RegExp('\\b' + SOCIAL + '\\b[^.?!\\n]{0,30}\\b' + CONTACT_INTENT + '\\b', 'i');
  if (social.test(raw)) return true;
  return false;
}

function hasEmail(raw) {
  if (EMAIL_RE.test(raw)) return true;
  if (EMAIL_SPOKEN_RE.test(raw)) return true;
  return false;
}

/**
 * Check one message.
 * @returns {{ok:boolean, code?:string, autoReport?:boolean, label?:{bn:string,en:string}}}
 */
function check(rawText) {
  const f = store.settings.filter;
  const maxLen = store.settings.limits.maxMsgLength || 500;
  const text = String(rawText == null ? '' : rawText).replace(/\r\n?/g, '\n').trim();
  if (!text) return result('empty');
  if (text.length > maxLen) return result('long');

  const plain = normPlain(text);
  const words = normWords(text);
  const c = compiled();

  if (f.blockThreats) {
    const t = matches(c.threats.en, words, plain) || matches(c.threats.banglish, words, plain) || matches(c.threats.bn, words, plain);
    if (t) return result('threat', true);
  }

  if (f.blockPhones && hasPhone(text)) return result('phone');

  if (f.blockEmails && hasEmail(plain)) return result('email');

  if (f.blockLinks && (hasLink(plain) || hasLink(words))) return result('link');

  if (f.blockWords) {
    const w = matches(c.words.en, words, plain) || matches(c.words.banglish, words, plain) || matches(c.words.bn, words, plain);
    if (w) return result('word');
  }

  if (f.blockSpam) {
    if (/(.)\1{14,}/.test(text)) return result('spam');
    if (text.length > 30 && text === text.toUpperCase() && /[A-Z]{20,}/.test(text)) return result('spam');
  }

  return { ok: true };
}

module.exports = { check, cleanText, invalidate, toAsciiDigits, LABELS };

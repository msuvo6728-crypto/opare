/* Opare — tiny bilingual dictionary + language/theme helpers (no dependencies). */
(function () {
  'use strict';

  var STR = {
    'hero.pill': { en: '{n} online now', bn: 'এখন {n} জন অনলাইন' },
    'mock.name': { en: 'Stranger', bn: 'অচেনা' },
    'mock.sub': { en: 'online · from Bangladesh', bn: 'অনলাইন · বাংলাদেশ থেকে' },

    'gate.title': { en: 'Before you start', bn: 'শুরুর আগে' },
    'gate.sub': { en: 'A few rules keep this place good for everyone.', bn: 'কয়েকটি নিয়ম এই জায়গাটিকে সবার জন্য ভালো রাখে।' },
    'gate.r1': { en: 'Only for adults. Never bring a minor into sexual talk.', bn: 'শুধু প্রাপ্তবয়স্কদের জন্য। কখনো ১৮-এর কম কাউকে যৌন আলাপে জড়াবে না।' },
    'gate.r2': { en: 'Be kind. No insults, hate, threats or sexual messages.', bn: 'ভদ্র থাকো। অপমান, ঘৃণা, হুমকি বা যৌন বার্তা নয়।' },
    'gate.r3': { en: 'Never share or ask for phone numbers, links, emails or social IDs.', bn: 'ফোন নম্বর, লিংক, ইমেইল বা সোশ্যাল আইডি কখনো দেবে না, চাইবে না।' },
    'gate.r4': { en: 'Never send money and never ask for it.', bn: 'কখনো টাকা পাঠাবে না, চাইবে না।' },
    'gate.r5': { en: 'People only. No bots, scripts or AI-written chats.', bn: 'শুধু মানুষ। বট, স্ক্রিপ্ট বা এআই দিয়ে লেখা চ্যাট নয়।' },
    'gate.region': { en: 'Who to meet', bn: 'কার সাথে মিলবে' },
    'gate.world': { en: 'Worldwide', bn: 'সারা বিশ্ব' },
    'gate.bd': { en: 'Bangladesh only', bn: 'শুধু বাংলাদেশ' },
    'gate.interests': { en: 'Interests', bn: 'আগ্রহ' },
    'gate.interestsHint': { en: '(pick up to 5, optional)', bn: '(সর্বোচ্চ ৫টি, ঐচ্ছিক)' },
    'gate.age': { en: 'I am 18 years or older and I agree to the rules and Privacy Policy.', bn: 'আমার বয়স ১৮ বছর বা তার বেশি, এবং আমি নিয়ম ও প্রাইভেসি নীতিতে সম্মত।' },
    'gate.cancel': { en: 'Cancel', bn: 'বাতিল' },
    'gate.go': { en: 'Start chatting', bn: 'চ্যাট শুরু করো' },
    'gate.needAge': { en: 'Please confirm that you are 18 or older.', bn: 'তুমি ১৮ বা তার বেশি — এটি নিশ্চিত করো।' },

    'chat.stranger': { en: 'Stranger', bn: 'অচেনা' },
    'chat.next': { en: 'Next', bn: 'পরবর্তী' },
    'chat.report': { en: 'Report', bn: 'রিপোর্ট' },
    'chat.end': { en: 'End', bn: 'শেষ' },
    'chat.cancel': { en: 'Cancel search', bn: 'খোঁজা বাতিল' },
    'chat.placeholder': { en: 'Type a message…', bn: 'একটি বার্তা লেখো…' },
    'chat.send': { en: 'Send', bn: 'পাঠাও' },
    'chat.searching': { en: 'Looking for someone…', bn: 'কাউকে খোঁজা হচ্ছে…' },
    'chat.searchingSub': { en: 'You will meet a stranger the moment someone is free.', bn: 'কেউ খালি হওয়ামাত্রই একজন অচেনা মানুষের সাথে মিলবে।' },
    'chat.you': { en: 'You', bn: 'তুমি' },
    'chat.nexting': { en: 'Finding someone new…', bn: 'নতুন কাউকে খোঁজা হচ্ছে…' },
    'chat.disconnected': { en: 'Stranger lost connection — waiting…', bn: 'অন্যজনের সংযোগ চলে গেছে — অপেক্ষা করা হচ্ছে…' },
    'chat.typing': { en: 'typing…', bn: 'লিখছে…' },
    'chat.youreConnected': { en: 'You are connected', bn: 'তুমি যুক্ত আছো' },
    'chat.reconnecting': { en: 'Reconnecting…', bn: 'আবার যুক্ত হচ্ছে…' },
    'chat.waiting': { en: 'Searching for a stranger…', bn: 'অচেনা কাউকে খোঁজা হচ্ছে…' },

    'sys.joined': { en: 'You are now chatting with a stranger. Say hi! 👋', bn: 'তুমি এখন একজন অচেনা মানুষের সাথে কথা বলছো। হাই বলো! 👋' },
    'sys.joinedShared': { en: 'You are now chatting. You both like: {list}', bn: 'তুমি এখন কথা বলছো। দুজনেরই পছন্দ: {list}' },
    'sys.disconnected': { en: 'The stranger lost connection. Waiting up to 90 seconds for them to come back…', bn: 'অন্যজনের সংযোগ চলে গেছে। ফিরে আসার জন্য ৯০ সেকেন্ড পর্যন্ত অপেক্ষা করা হচ্ছে…' },
    'sys.back': { en: 'The stranger is back.', bn: 'অন্যজন ফিরে এসেছে।' },
    'sys.resumed': { en: 'You are back in the chat.', bn: 'তুমি আবার চ্যাটে ফিরে এসেছ।' },
    'sys.blocked': { en: 'You blocked this stranger. You will not meet them again for 30 days.', bn: 'তুমি এই অচেনাকে ব্লক করেছ। ৩০ দিন তার সাথে আর মিলবে না।' },

    'ended.again': { en: 'Talk to someone new', bn: 'নতুন কারও সাথে কথা বলো' },
    'ended.home': { en: 'Back to home', bn: 'হোমে ফিরে যাও' },
    'ended.youLeftTitle': { en: 'You left the chat', bn: 'তুমি চ্যাট ছেড়েছ' },
    'ended.youLeftBody': { en: 'That chat is gone for good. Ready to meet someone new?', bn: 'চ্যাটটি মুছে গেছে। নতুন কারও সাথে দেখা করতে প্রস্তুত?' },
    'ended.peerLeftTitle': { en: 'The stranger left', bn: 'অচেনা মানুষটি চলে গেছে' },
    'ended.peerLeftBody': { en: 'That chat has been deleted. You can meet someone new in one tap.', bn: 'চ্যাটটি মুছে ফেলা হয়েছে। এক ট্যাপেই নতুন কারও সাথে মিলতে পারো।' },
    'ended.reportedTitle': { en: 'Thanks — your report was sent', bn: 'ধন্যবাদ — তোমার রিপোর্ট পাঠানো হয়েছে' },
    'ended.reportedBody': { en: 'An admin will review the last 50 messages. You two will not be matched again for a year.', bn: 'অ্যাডমিন শেষ ৫০টি বার্তা যাচাই করবেন। এক বছরের জন্য তোমরা আর মিলবে না।' },
    'ended.reportedPeerTitle': { en: 'The chat was reported', bn: 'চ্যাটটি রিপোর্ট করা হয়েছে' },
    'ended.reportedPeerBody': { en: 'The chat has ended. You can meet someone new.', bn: 'চ্যাট শেষ হয়েছে। নতুন কারও সাথে মিলতে পারো।' },
    'ended.stoppedTitle': { en: 'Your message was stopped', bn: 'তোমার বার্তাটি আটকে দেওয়া হয়েছে' },
    'ended.stoppedBody': { en: 'Threats of violence are not allowed. This chat was saved for review.', bn: 'সহিংসতার হুমকি লেখা যাবে না। এই চ্যাটটি যাচাইয়ের জন্য রাখা হয়েছে।' },
    'ended.blockedTitle': { en: 'You blocked this stranger', bn: 'তুমি এই অচেনাকে ব্লক করেছ' },
    'ended.blockedBody': { en: 'You will not meet them again for 30 days. Nothing was sent to us.', bn: '৩০ দিন তার সাথে আর মিলবে না। আমাদের কিছুই পাঠানো হয়নি।' },
    'ended.bannedTitle': { en: 'You have been banned', bn: 'তোমাকে ব্যান করা হয়েছে' },
    'ended.bannedBody': { en: 'See the notice for the reason and how to appeal.', bn: 'কারণ ও আপিলের উপায় নোটিশে দেখো।' },
    'ended.connLostTitle': { en: 'Connection lost', bn: 'সংযোগ চলে গেছে' },
    'ended.connLostBody': { en: 'We could not reconnect. Check your internet and try again.', bn: 'আবার যুক্ত হওয়া যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করো।' },

    'report.title': { en: 'Report and leave', bn: 'রিপোর্ট করে বেরিয়ে যাও' },
    'report.sub': { en: 'Pick a reason. The chat ends, the last 50 messages are sent to the admin for review, and you can meet someone new.', bn: 'একটি কারণ বাছো। চ্যাট শেষ হবে, শেষ ৫০টি বার্তা অ্যাডমিনের কাছে যাবে, আর তুমি নতুন কারও সাথে মিলতে পারবে।' },
    'report.spam': { en: 'Spam, ads or selling', bn: 'স্প্যাম, বিজ্ঞাপন বা বিক্রি' },
    'report.spamD': { en: 'Promoting, scams, links or asking for money.', bn: 'প্রচার, প্রতারণা, লিংক বা টাকা চাওয়া।' },
    'report.bot': { en: 'Bot or AI', bn: 'বট বা এআই' },
    'report.botD': { en: 'Not a real person — answers like a bot or AI app.', bn: 'আসল মানুষ নয় — বট বা এআই অ্যাপের মতো উত্তর দেয়।' },
    'report.abuse': { en: 'Abuse or harassment', bn: 'অপমান বা হয়রানি' },
    'report.abuseD': { en: 'Threats, insults, sexual pressure or hate.', bn: 'হুমকি, গালি, যৌন চাপ বা ঘৃণা।' },
    'report.unsafe': { en: 'Underage or unsafe', bn: 'অপ্রাপ্তবয়স্ক বা অসুরক্ষিত' },
    'report.unsafeD': { en: 'Seems under 18, or someone may be in danger.', bn: '১৮-এর কম মনে হয়, বা কেউ বিপদে থাকতে পারে।' },
    'report.other': { en: 'Something else', bn: 'অন্য কিছু' },
    'report.otherD': { en: 'Another break of the community rules.', bn: 'সম্প্রদায়ের নিয়মের অন্য কোনো ভাঙন।' },
    'report.warn': { en: 'False or revenge reports can lead to a warning or a ban.', bn: 'মিথ্যা বা প্রতিশোধমূলক রিপোর্টে সতর্কতা বা ব্যান হতে পারে।' },
    'report.cancel': { en: 'Cancel', bn: 'বাতিল' },

    'banned.title': { en: "You can't chat right now", bn: 'তুমি এখন চ্যাট করতে পারবে না' },
    'banned.reason': { en: 'Reason', bn: 'কারণ' },
    'banned.id': { en: 'Ban ID', bn: 'ব্যান আইডি' },
    'banned.until': { en: 'Until', bn: 'যতক্ষণ' },
    'banned.permanent': { en: 'Permanent', bn: 'স্থায়ী' },
    'banned.note': { en: 'If you think this is a mistake, appeal below. An admin will read it.', bn: 'ভুল মনে হলে নিচে আপিল করো। একজন অ্যাডমিন এটি পড়বেন।' },
    'banned.appealLabel': { en: 'Your message to the admin', bn: 'অ্যাডমিনের কাছে তোমার কথা' },
    'banned.appealPh': { en: 'Why do you think this ban is a mistake?', bn: 'কেন মনে করো এই ব্যানটি ভুল?' },
    'banned.close': { en: 'Close', bn: 'বন্ধ করো' },
    'banned.appealSend': { en: 'Send appeal', bn: 'আপিল পাঠাও' },
    'banned.appealSent': { en: 'Appeal sent. An admin will read it.', bn: 'আপিল পাঠানো হয়েছে। অ্যাডমিন পড়বেন।' },
    'banned.appealShort': { en: 'Please write at least 10 characters.', bn: 'অন্তত ১০ অক্ষর লেখো।' },

    'maint.title': { en: 'Taking a short break', bn: 'একটু বিরতি' },
    'maint.default': { en: 'The site is closed for a short while. Please come back soon.', bn: 'সাইটটি সাময়িকভাবে বন্ধ আছে। একটু পরে আবার এসো।' },
    'maint.close': { en: 'OK', bn: 'ঠিক আছে' },

    'blocked.strike': { en: '{label} (warning {n} of {max})', bn: '{label} (সতর্কতা {n}/{max})' },
    'blocked.rate': { en: 'You are sending messages too fast. Slow down a little.', bn: 'খুব দ্রুত মেসেজ পাঠাচ্ছো, একটু থামো।' },

    'notice.title': { en: 'Notice', bn: 'নোটিশ' },
    'err.connect': { en: 'Could not connect. Check your internet and try again.', bn: 'যুক্ত হওয়া যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করো।' }
  };

  function getLang() {
    var l = 'en';
    try { l = localStorage.getItem('opare_lang') || document.documentElement.dataset.lang || 'en'; } catch (e) { /* ignore */ }
    return l === 'bn' ? 'bn' : 'en';
  }

  function t(key, vars) {
    var entry = STR[key];
    var lang = getLang();
    var s = entry ? (entry[lang] || entry.en) : key;
    if (vars) {
      for (var k in vars) {
        if (Object.prototype.hasOwnProperty.call(vars, k)) s = s.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
      }
    }
    return s;
  }

  function apply() {
    var lang = getLang();
    document.documentElement.dataset.lang = lang;
    document.documentElement.lang = lang === 'bn' ? 'bn' : 'en';
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute('data-i18n');
      if (key) nodes[i].textContent = t(key);
    }
    var phs = document.querySelectorAll('[data-i18n-ph]');
    for (var j = 0; j < phs.length; j++) {
      var pk = phs[j].getAttribute('data-i18n-ph');
      if (pk) phs[j].setAttribute('placeholder', t(pk));
    }
    var btns = document.querySelectorAll('[data-lang-btn]');
    for (var k = 0; k < btns.length; k++) btns[k].classList.toggle('on', btns[k].getAttribute('data-lang-btn') === lang);
    try { document.dispatchEvent(new CustomEvent('opare:lang', { detail: { lang: lang } })); } catch (e) { /* ignore */ }
  }

  function setLang(lang) {
    lang = lang === 'bn' ? 'bn' : 'en';
    try { localStorage.setItem('opare_lang', lang); } catch (e) { /* ignore */ }
    apply();
  }

  function toggleTheme() {
    var dark = document.documentElement.dataset.theme === 'dark';
    if (dark) delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = 'dark';
    try { localStorage.setItem('opare_theme', dark ? 'light' : 'dark'); } catch (e) { /* ignore */ }
  }

  window.OpareI18n = { t: t, getLang: getLang, setLang: setLang, apply: apply, toggleTheme: toggleTheme, STR: STR };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
  else apply();
})();

'use strict';
/*
 * Opare — bilingual static content pages (server rendered, no template engine).
 * Every page carries both English and Bangla; CSS shows one based on <html data-lang>.
 */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const HEAD_SCRIPT = `
<script>
(function(){
  try{
    var l = localStorage.getItem('opare_lang') || 'en';
    document.documentElement.dataset.lang = l;
    document.documentElement.lang = l === 'bn' ? 'bn' : 'en';
    var t = localStorage.getItem('opare_theme');
    if (t === 'dark') document.documentElement.dataset.theme = 'dark';
  }catch(e){}
})();
function opareSetLang(l){
  document.documentElement.dataset.lang = l;
  document.documentElement.lang = l === 'bn' ? 'bn' : 'en';
  try{ localStorage.setItem('opare_lang', l); }catch(e){}
}
function opareToggleTheme(){
  var dark = document.documentElement.dataset.theme === 'dark';
  if (dark) delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = 'dark';
  try{ localStorage.setItem('opare_theme', dark ? 'light' : 'dark'); }catch(e){}
}
</script>`;

const ICON = `<svg class="brand-mark" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="og" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0f9d8f"/><stop offset="1" stop-color="#4f46e5"/></linearGradient></defs><rect x="2" y="2" width="36" height="36" rx="11" fill="url(#og)"/><path d="M9 17.5C9 14.5 11.4 12.5 14.5 12.5h2c3 0 5 2 5 5s-2 5-5 5h-2.2l-2.8 2.4v-2.6C9.8 21.6 9 19.8 9 17.5Z" fill="#fff"/><path d="M31 23.5c0-3-2.4-5-5.5-5h-2c-3 0-5 2-5 5s2 5 5 5h2.2l2.8 2.4v-2.6c1.7-.7 2.5-2.5 2.5-4.8Z" fill="#ffd166"/></svg>`;

function header() {
  return `
<header class="site-head">
  <div class="wrap head-in">
    <a class="brand" href="/" aria-label="Opare home">${ICON}<span class="brand-name">opare<span class="brand-bn only-bn"> · ওপারে</span></span></a>
    <nav class="top-nav" aria-label="Main">
      <a href="/safety"><span class="only-en">Safety</span><span class="only-bn">নিরাপত্তা</span></a>
      <a href="/help"><span class="only-en">Help</span><span class="only-bn">সাহায্য</span></a>
      <a href="/about"><span class="only-en">About</span><span class="only-bn">আমাদের কথা</span></a>
      <a href="/transparency"><span class="only-en">Numbers</span><span class="only-bn">হিসাব</span></a>
    </nav>
    <div class="head-actions">
      <div class="lang-switch" role="group" aria-label="Language">
        <button type="button" onclick="opareSetLang('en')" class="lang-btn" data-lang-btn="en">EN</button>
        <button type="button" onclick="opareSetLang('bn')" class="lang-btn" data-lang-btn="bn">বাং</button>
      </div>
      <button type="button" class="icon-btn" onclick="opareToggleTheme()" aria-label="Toggle theme">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
      </button>
      <a class="btn btn-primary btn-sm" href="/"><span class="only-en">Start chatting</span><span class="only-bn">চ্যাট শুরু করো</span></a>
    </div>
  </div>
</header>`;
}

function footer() {
  return `
<footer class="site-foot">
  <div class="wrap foot-in">
    <div class="foot-brand">
      <a class="brand" href="/">${ICON}<span class="brand-name">opare</span></a>
      <p class="only-en">Talk to a random stranger. Text only, no signup, 18+.</p>
      <p class="only-bn">অচেনা একজনের সাথে শুধু কথা। সাইনআপ নেই, ১৮+।</p>
    </div>
    <div class="foot-links">
      <a href="/about"><span class="only-en">About</span><span class="only-bn">আমাদের কথা</span></a>
      <a href="/safety"><span class="only-en">Safety</span><span class="only-bn">নিরাপত্তা</span></a>
      <a href="/privacy"><span class="only-en">Privacy</span><span class="only-bn">প্রাইভেসি</span></a>
      <a href="/terms"><span class="only-en">Terms</span><span class="only-bn">শর্তাবলী</span></a>
      <a href="/help"><span class="only-en">Help Center</span><span class="only-bn">সাহায্য কেন্দ্র</span></a>
      <a href="/updates"><span class="only-en">Updates</span><span class="only-bn">আপডেট</span></a>
      <a href="/transparency"><span class="only-en">Transparency</span><span class="only-bn">স্বচ্ছতা</span></a>
      <a href="/admin"><span class="only-en">Admin</span><span class="only-bn">অ্যাডমিন</span></a>
    </div>
  </div>
  <div class="wrap foot-base">
    <span>© <span id="y">2026</span> Opare · ওপারে</span>
    <span class="only-en">Made for Bangladesh and beyond. 18+ only.</span>
    <span class="only-bn">বাংলাদেশ ও তার বাইরের জন্য। শুধু ১৮+।</span>
  </div>
</footer>
<script>document.getElementById('y').textContent=new Date().getFullYear();
(function(){
  function mark(){
    var l=document.documentElement.dataset.lang||'en';
    document.querySelectorAll('[data-lang-btn]').forEach(function(b){b.classList.toggle('on', b.getAttribute('data-lang-btn')===l);});
  }
  mark();
  new MutationObserver(mark).observe(document.documentElement,{attributes:true,attributeFilter:['data-lang']});
})();
</script>`;
}

const ADSENSE_DEFAULT_CLIENT = 'ca-pub-5396101717786472';
const ADSENSE_CLIENT_RE = /^ca-pub-\d{10,20}$/;
const ADSENSE_SLOT_RE = /^\d{6,20}$/;

function adsenseClient(adsense) {
  return adsense && typeof adsense.client === 'string' && ADSENSE_CLIENT_RE.test(adsense.client)
    ? adsense.client
    : ADSENSE_DEFAULT_CLIENT;
}

/* AdSense loader + site-verification meta. Only public content pages get this; /admin never does. */
function adsenseHead(adsense) {
  const c = adsenseClient(adsense);
  return `<meta name="google-adsense-account" content="${c}">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${c}" crossorigin="anonymous"></script>`;
}

let currentAdsense = null;

/* One in-article unit at the end of a guide page. Never shown inside a chat. */
function adsenseUnit() {
  const g = currentAdsense;
  if (!g || !g.enabled || !g.pages) return '';
  const slot = String(g.inArticleSlot || '');
  if (!ADSENSE_SLOT_RE.test(slot)) return '';
  const c = adsenseClient(g);
  return `
<aside class="ad-slot" aria-label="Advertisement">
  <span class="ad-label"><span class="only-en">Advertisement</span><span class="only-bn">বিজ্ঞাপন</span></span>
  <ins class="adsbygoogle" style="display:block; text-align:center;" data-ad-layout="in-article" data-ad-format="fluid" data-ad-client="${c}" data-ad-slot="${slot}"></ins>
  <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
</aside>`;
}

function layout({ title, desc, body, pageClass = '', adsense = null }) {
  return `<!DOCTYPE html>
<html lang="en" data-lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#0f9d8f">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="manifest" href="/manifest.json">
<link rel="stylesheet" href="/styles.css">
${adsense ? adsenseHead(adsense) : ''}
${HEAD_SCRIPT}
</head>
<body class="${pageClass}">
${header()}
${body}
${footer()}
</body>
</html>`;
}

/* ------------------------------------------------------------------ */
/* Page content: each page = { en: html, bn: html }                    */
/* ------------------------------------------------------------------ */

function docPage({ slug, title, desc, heading, headingBn, updated, en, bn, extra = '' }) {
  const body = `
<main class="wrap doc">
  <article class="card doc-card">
    <p class="eyebrow"><a href="/">← <span class="only-en">Back to Opare</span><span class="only-bn">ওপারে ফিরে যাও</span></a></p>
    <h1><span class="only-en">${heading}</span><span class="only-bn">${headingBn}</span></h1>
    ${updated ? `<p class="muted small"><span class="only-en">Last updated ${updated}</span><span class="only-bn">সর্বশেষ হালনাগাদ ${updated}</span></p>` : ''}
    <div class="doc-en only-en">${en}</div>
    <div class="doc-bn only-bn" lang="bn">${bn}</div>
    ${adsenseUnit()}
    ${extra}
  </article>
</main>`;
  return layout({ title: `${heading} · Opare`, desc, body, pageClass: 'page-doc', adsense: currentAdsense });
}

/* ---------- About ---------- */
function aboutPage() {
  const en = `
<p><strong>Opare</strong> (ওপারে) is a free website where you talk with one random stranger at a time. Text only, no signup, no profile. Type in Bangla, Banglish or English.</p>
<p>It is built for people in Bangladesh and open to everyone. You can choose to meet only people from Bangladesh, or anyone in the world.</p>
<h2>How it works</h2>
<ol>
  <li><strong>Start chatting.</strong> Confirm that you are 18 or older and read the short rules.</li>
  <li><strong>Meet one stranger.</strong> You are matched with one person. Optionally pick a few interests to meet someone who likes the same things.</li>
  <li><strong>Talk, or move on.</strong> Press Next for someone new, End to stop, or Report if someone breaks the rules.</li>
  <li><strong>Nothing to clean up.</strong> When either of you leaves, the chat is deleted from memory. Only a reported chat is kept for review.</li>
</ol>
<h2>Safe by design</h2>
<p>Every message is checked before the other person sees it. Phone numbers, links and contact details are stopped, rude and hateful words are blocked, and spam is caught. People who break the rules get warnings and bans, and every ban can be appealed.</p>
<h2>What we believe</h2>
<ul>
  <li><strong>No history.</strong> Normal chats are never written to our database.</li>
  <li><strong>No account needed.</strong> You can chat without giving a name, email or phone number.</li>
  <li><strong>Clear rules.</strong> The rules are short, public and the same for everyone.</li>
  <li><strong>Honest about limits.</strong> Messages go through our server for checking, so chats are not end-to-end encrypted. We do not verify who anyone is.</li>
</ul>
<p>Questions or ideas? Write to us from the <a href="/help">Help Center</a>.</p>`;
  const bn = `
<p><strong>ওপারে (Opare)</strong> একটি ফ্রি ওয়েবসাইট, যেখানে আপনি একবারে একজন অচেনা মানুষের সাথে কথা বলতে পারেন। শুধু লেখা, কোনো সাইনআপ বা প্রোফাইল নেই। বাংলা, বাংলিশ বা ইংরেজিতে লিখুন।</p>
<p>এটি বাংলাদেশের মানুষের জন্য তৈরি এবং সবার জন্য খোলা। আপনি চাইলে শুধু বাংলাদেশের মানুষদের সাথে মিলতে পারেন, আবার সারা বিশ্বের কারও সাথেও।</p>
<h2>কীভাবে কাজ করে</h2>
<ol>
  <li><strong>চ্যাট শুরু করো।</strong> তুমি ১৮ বছর বা তার বেশি — নিশ্চিত করো এবং ছোট নিয়মগুলো পড়ো।</li>
  <li><strong>একজনের সাথে মিলবে।</strong> তোমাকে একজন মানুষের সাথে মেলানো হবে। চাইলে কয়েকটি আগ্রহ বেছে নিতে পারো, যাতে একই পছন্দের কেউ এলে আগে মেলে।</li>
  <li><strong>কথা বলো, বা এগিয়ে যাও।</strong> নতুন কারও জন্য Next, থামতে End, আর কেউ নিয়ম ভাঙলে Report চাপো।</li>
  <li><strong>কিছু মুছতে হবে না।</strong> যেকোনো একজন চলে গেলেই চ্যাট মেমোরি থেকে মুছে যায়। শুধু রিপোর্ট করা চ্যাট যাচাইয়ের জন্য রাখা হয়।</li>
</ol>
<h2>নিরাপত্তা আগে</h2>
<p>প্রতিটি বার্তা অন্যজনের কাছে পৌঁছানোর আগেই যাচাই করা হয়। ফোন নম্বর, লিংক ও যোগাযোগের ঠিকানা আটকে যায়, অশোভন ও ঘৃণামূলক শব্দ ব্লক হয়, স্প্যাম ধরা পড়ে। নিয়ম ভাঙলে সতর্কতা ও ব্যান হতে পারে, আর প্রতিটি ব্যানের বিরুদ্ধে আপিল করা যায়।</p>
<h2>আমরা যা বিশ্বাস করি</h2>
<ul>
  <li><strong>কোনো ইতিহাস নেই।</strong> সাধারণ চ্যাট আমাদের ডাটাবেসে লেখাই হয় না।</li>
  <li><strong>অ্যাকাউন্ট লাগে না।</strong> নাম, ইমেইল বা ফোন নম্বর না দিয়েই চ্যাট করা যায়।</li>
  <li><strong>স্পষ্ট নিয়ম।</strong> নিয়মগুলো ছোট, সবার জন্য এক।</li>
  <li><strong>সীমাবদ্ধতা নিয়ে সৎ।</strong> যাচাইয়ের জন্য বার্তা আমাদের সার্ভার দিয়ে যায়, তাই চ্যাট এন্ড-টু-এন্ড এনক্রিপ্টেড নয়। কারও পরিচয় আমরা যাচাই করি না।</li>
</ul>
<p>প্রশ্ন বা মতামত? <a href="/help">সাহায্য কেন্দ্র</a> থেকে লিখো।</p>`;
  return docPage({
    slug: 'about', title: 'About', desc: 'About Opare — free anonymous random text chat. Text only, no signup, 18+.',
    heading: 'About Opare', headingBn: 'ওপারে সম্পর্কে', en, bn
  });
}

/* ---------- Safety ---------- */
function safetyPage() {
  const en = `
<div class="callout danger">
  <strong>In danger right now?</strong> Call <a href="tel:999">999</a> (police, fire, ambulance).
  Women and children: <a href="tel:109">109</a>. Child helpline: <a href="tel:1098">1098</a>.
  Kaan Pete Roi (free, private emotional support): <a href="tel:+8809612119911">+880 9612-119911</a>.
</div>
<h2>What you can do</h2>
<ol>
  <li><strong>Keep it anonymous.</strong> No number, address, school, workplace or photo — not even to someone nice.</li>
  <li><strong>Never send money.</strong> Not for a sad story, a ticket, a gift or a "job". Offers of hacking or tracking are scams.</li>
  <li><strong>Leave when it feels wrong.</strong> Tap Next or End. You need no reason.</li>
  <li><strong>Report from inside the chat.</strong> The last 50 messages are attached automatically. A report after the chat has ended cannot attach them.</li>
</ol>
<h2>What the filter stops</h2>
<ul>
  <li><strong>Phone numbers</strong> — also in Bangla digits, with dots or spaces between them.</li>
  <li><strong>Links, emails and social media handles</strong> — and messages that ask for them.</li>
  <li><strong>Slurs, sexual words and insults</strong> in Bangla, Banglish and English, also with changed spelling (leet speak).</li>
  <li><strong>Threats of violence.</strong> The chat ends at once and the transcript is kept for review.</li>
  <li><strong>The same message again and again</strong>, or a wall of repeated characters.</li>
</ul>
<p>A filter makes mistakes in both directions. If a normal message was blocked, or something bad got through, report it and an admin will review the rules.</p>
<h2>What happens after a blocked message</h2>
<p>Every blocked message is a strike that stays for 30 days. Blocked messages count automatically:</p>
<div class="steps">
  <div><b>1</b><span>Warning</span></div>
  <div><b>2</b><span>Final warning</span></div>
  <div><b>3</b><span>Temporary ban (default 24 hours)</span></div>
</div>
<p>The exact limit and ban length are set by the site admin. Every ban has a Ban ID, a reason and an <a href="/help#appeal">appeal form</a>.</p>
<h2>What a report does</h2>
<ul>
  <li>The chat ends at once and a person reviews the last 50 messages.</li>
  <li>You two are not matched again for a year.</li>
  <li>If three different people report the same browser in 24 hours, it is kept out for up to a day until an admin looks.</li>
  <li><strong>Block</strong> keeps you apart for 30 days and sends us nothing.</li>
</ul>
<h2>Lost connection?</h2>
<p>If your page refreshes or the signal drops in the middle of a chat, the chat waits for up to 90 seconds so you can come back and continue. After that the chat ends.</p>
<h2>Fake apps and copies</h2>
<p>We have no app in any store. Nobody from Opare will ever ask you for money, a password or your number. Check the address in your browser before you chat.</p>`;
  const bn = `
<div class="callout danger">
  <strong>এখনই বিপদে?</strong> বাংলাদেশে <a href="tel:999">৯৯৯</a>-এ কল করো (পুলিশ, ফায়ার সার্ভিস, অ্যাম্বুলেন্স)।
  নারী ও শিশু: <a href="tel:109">১০৯</a>। শিশু সহায়তা: <a href="tel:1098">১০৯৮</a>।
  কান পেতে রই (ফ্রি, গোপন মানসিক সহায়তা): <a href="tel:+8809612119911">+৮৮০ ৯৬১২-১১৯১১</a>।
</div>
<h2>তুমি যা করতে পারো</h2>
<ol>
  <li><strong>পরিচয় গোপন রাখো।</strong> নম্বর, ঠিকানা, স্কুল, কর্মক্ষেত্র বা ছবি নয় — ভালো মানুষের সাথেও নয়।</li>
  <li><strong>কখনো টাকা পাঠাবে না।</strong> দুঃখজনক গল্প, টিকিট, উপহার বা "চাকরি"র জন্য নয়। হ্যাকিং বা ট্র্যাকিংয়ের প্রস্তাব প্রতারণা।</li>
  <li><strong>খারাপ লাগলে সরে যাও।</strong> Next বা End চাপো। কারণ বলতে হবে না।</li>
  <li><strong>চ্যাটের ভেতর থেকেই Report করো।</strong> শেষের ৫০টি বার্তা সাথে সাথে যুক্ত হয়। চ্যাট শেষ হয়ে গেলে পরে করা রিপোর্টে বার্তা যুক্ত করা যায় না।</li>
</ol>
<h2>ফিল্টার যা আটকায়</h2>
<ul>
  <li><strong>ফোন নম্বর</strong> — বাংলা সংখ্যায়, ফাঁকা জায়গা বা ডট দিয়েও লিখলেও।</li>
  <li><strong>লিংক, ইমেইল ও সোশ্যাল মিডিয়ার আইডি</strong> — এবং এগুলো চাওয়ার বার্তাও।</li>
  <li><strong>গালি, যৌন শব্দ ও অপমান</strong> — বাংলা, বাংলিশ ও ইংরেজিতে, বানান বদলালেও (যেমন ০/1 দিয়ে)।</li>
  <li><strong>সহিংসতার হুমকি।</strong> চ্যাট সাথে সাথে শেষ হয়, আর কথোপকথন যাচাইয়ের জন্য রাখা হয়।</li>
  <li><strong>বারবার একই বার্তা</strong> বা একই অক্ষরের প্রাচীর।</li>
</ul>
<p>ফিল্টার দুই দিকেই ভুল করতে পারে। সাধারণ বার্তা আটকে গেলে বা খারাপ কিছু পার হয়ে গেলে রিপোর্ট করো; অ্যাডমিন নিয়ম দেখে পদক্ষেপ নেবেন।</p>
<h2>আটকানো বার্তার পর কী হয়</h2>
<p>প্রতিটি আটকানো বার্তা একটি স্ট্রাইক, যা ৩০ দিন থাকে। নিয়ম অনুযায়ী পদক্ষেপ:</p>
<div class="steps">
  <div><b>১</b><span>সতর্কতা</span></div>
  <div><b>২</b><span>শেষ সতর্কতা</span></div>
  <div><b>৩</b><span>সাময়িক ব্যান (সাধারণত ২৪ ঘণ্টা)</span></div>
</div>
<p>সীমা ও ব্যানের সময়সীমা অ্যাডমিন ঠিক করেন। প্রতিটি ব্যানের একটি Ban ID, কারণ আর <a href="/help#appeal">আপিল ফর্ম</a> থাকে।</p>
<h2>রিপোর্ট করলে কী হয়</h2>
<ul>
  <li>চ্যাট সাথে সাথে শেষ হয়, একজন মানুষ শেষ ৫০টি বার্তা দেখেন।</li>
  <li>তোমরা দুজন এক বছরের জন্য আর মিলবে না।</li>
  <li>২৪ ঘণ্টায় তিনজন আলাদা মানুষ একই ব্রাউজার রিপোর্ট করলে, অ্যাডমিন দেখার আগ পর্যন্ত সেটি একটি দিনের জন্য আটকে থাকে।</li>
  <li><strong>Block</strong> করলে ৩০ দিন আলাদা থাকবে, আর আমাদের কিছুই পাঠানো হয় না।</li>
</ul>
<h2>সংযোগ চলে গেলে?</h2>
<p>চ্যাটের মাঝখানে পেজ রিফ্রেশ হলে বা সিগন্যাল চলে গেলে চ্যাটটি ৯০ সেকেন্ড পর্যন্ত অপেক্ষা করে, যাতে ফিরে এসে চালিয়ে যেতে পারো। এরপর চ্যাট শেষ হয়ে যায়।</p>
<h2>নকল অ্যাপ ও কপি সাইট</h2>
<p>কোনো অ্যাপ স্টোরে আমাদের অ্যাপ নেই। ওপারের কেউ কখনো টাকা, পাসওয়ার্ড বা নম্বর চাইবে না। চ্যাটের আগে ব্রাউজারের ঠিকানা দেখে নাও।</p>`;
  return docPage({
    slug: 'safety', title: 'Safety', desc: 'How Opare keeps chats safe: filters, reporting, blocking and real help lines in Bangladesh.',
    heading: 'How we keep chats safe', headingBn: 'চ্যাট নিরাপদ রাখি যেভাবে', en, bn
  });
}

/* ---------- Privacy ---------- */
function privacyPage() {
  const en = `
<p>We do not ask for your name, number or email to chat, and we keep no history of normal chats. This page lists everything the server keeps and for how long.</p>
<div class="table-wrap"><table>
  <thead><tr><th>What</th><th>Why</th><th>How long</th></tr></thead>
  <tbody>
    <tr><td>Messages of an open chat</td><td>To deliver them, and to continue after a lost connection</td><td>In memory only, until the chat ends or 90 seconds after a disconnect</td></tr>
    <tr><td>A reported chat, or one with a threat of violence: its last 50 messages</td><td>So an admin can check what happened</td><td>Open reports until reviewed; closed reports are kept in limited numbers for reference</td></tr>
    <tr><td>A scrambled (HMAC) copy of your random device code</td><td>For bans, warnings and keeping two people apart after a block or report</td><td>As long as a ban or warning needs it</td></tr>
    <tr><td>Warnings</td><td>So a second time counts as a second time</td><td>45 days</td></tr>
    <tr><td>Bans and appeals</td><td>To run the ban and answer the appeal</td><td>While the ban runs and up to 500 recent closed records</td></tr>
    <tr><td>Daily totals (chats, messages, blocked, reports, bans)</td><td>To run the site and fill the Transparency page</td><td>About 65 days; they say nothing about any person</td></tr>
  </tbody>
</table></div>
<h2>Your IP address and country</h2>
<p>Like every website, our server sees your IP address. We use it only in memory for flood protection and never write it to our database. If our host provides your country (through a Cloudflare header), it is used only for the "Bangladesh only" choice and is never stored. Other users never see it.</p>
<h2>What stays in your browser</h2>
<ul>
  <li><strong>A random device code.</strong> Made in your browser and kept in local storage. The server only stores a scrambled copy. Clearing site data gives you a new code.</li>
  <li><strong>Your choices:</strong> language, light or dark theme, and the interests you pick while searching. Interests are sent only while you search.</li>
  <li><strong>A resume token</strong> in session storage, so a refresh can bring your open chat back. It disappears when the tab is closed.</li>
</ul>
<p>We use no visitor analytics of our own. To keep Opare free, public pages show ads from <strong>Google AdSense</strong>. Google and its partners may use cookies or similar technologies to show ads based on your visits to this and other websites. We do not pass your chat messages, device code or interests to Google. Learn how Google uses data at <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener">policies.google.com/technologies/partner-sites</a> and manage personalized ads at <a href="https://adssettings.google.com" target="_blank" rel="noopener">adssettings.google.com</a>. Ads are never shown inside a chat. The home page may also show one clearly marked sponsor card of our own; if an image is configured for it, the browser loads that image from the address the sponsor gave.</p>
<h2>Saved chats</h2>
<p>Opare does not save chats.</p>
<h2>How can you ban me without knowing who I am?</h2>
<p>Your browser sends its random device code. We scramble it with a secret key and store only the result. A ban says "this scrambled code may not chat". It holds no name, number or address. Anyone who clears their browser data gets a new code — this is a limit of anonymous chat, not a way to track you.</p>
<h2>What happens when you report someone</h2>
<ol>
  <li>The report comes in from the Report button, or automatically when the filter sees a threat of violence.</li>
  <li>The two of you are kept apart: 30 days after a block, a year after a report.</li>
  <li>An admin reads that one chat's last 50 messages. Running chats are never visible to admins.</li>
  <li>Decision: dismiss, warn, or ban (1 hour, 1 day, 7 days or permanent). Ban length is chosen by the admin.</li>
  <li>An appeal can be sent from the ban screen; an admin reads it and lifts the ban or explains why it stays.</li>
</ol>
<h2>Your choices</h2>
<p>You can clear this site's data in your browser at any time, which removes your device code and preferences. To ask what we hold, or to have an appeal record reviewed, use the <a href="/help">Help Center</a> and mention the Ban ID or time of the event. We cannot search by real name or number, because we never store them.</p>`;
  const bn = `
<p>চ্যাট করার জন্য আমরা নাম, নম্বর বা ইমেইল চাই না, আর সাধারণ চ্যাটের কোনো ইতিহাস রাখি না। এই পেজে আছে সার্ভার কী কী রাখে এবং কত দিন।</p>
<div class="table-wrap"><table>
  <thead><tr><th>কী</th><th>কেন</th><th>কত দিন</th></tr></thead>
  <tbody>
    <tr><td>চলমান চ্যাটের বার্তা</td><td>পৌঁছে দিতে, আর সংযোগ চলে গেলে চালিয়ে যেতে</td><td>শুধু মেমোরিতে — চ্যাট শেষ হলে, বা সংযোগ চলে গেলে ৯০ সেকেন্ড পর</td></tr>
    <tr><td>রিপোর্ট করা চ্যাট, বা সহিংস হুমকিসহ চ্যাটের শেষ ৫০টি বার্তা</td><td>যাতে অ্যাডমিন কী হয়েছে দেখতে পারেন</td><td>রিপোর্ট নিষ্পত্তি না হওয়া পর্যন্ত; বন্ধ হওয়া রিপোর্ট সীমিত সংখ্যায় রাখা হয়</td></tr>
    <tr><td>তোমার র‍্যান্ডম ডিভাইস কোডের এলোমেলো (HMAC) কপি</td><td>ব্যান, সতর্কতা এবং ব্লক/রিপোর্টের পর দুজনকে আলাদা রাখতে</td><td>যত দিন কোনো ব্যান বা সতর্কতার দরকার হয়</td></tr>
    <tr><td>সতর্কতা</td><td>যাতে দ্বিতীয়বারকে দ্বিতীয়বার হিসেবেই ধরা হয়</td><td>৪৫ দিন</td></tr>
    <tr><td>ব্যান ও আপিল</td><td>ব্যান চালাতে ও আপিলের উত্তর দিতে</td><td>ব্যান চলাকালীন, আর সাম্প্রতিক বন্ধ হওয়া রেকর্ড সর্বোচ্চ ৫০০টি</td></tr>
    <tr><td>দৈনিক মোট সংখ্যা (চ্যাট, বার্তা, আটকানো, রিপোর্ট, ব্যান)</td><td>সাইট চালাতে ও স্বচ্ছতা পেজে দেখাতে</td><td>প্রায় ৬৫ দিন; এগুলো কারও সম্পর্কে কিছু বলে না</td></tr>
  </tbody>
</table></div>
<h2>তোমার IP ঠিকানা ও দেশ</h2>
<p>সব ওয়েবসাইটের মতো আমাদের সার্ভারও তোমার IP ঠিকানা দেখে। আমরা এটি শুধু মেমোরিতে ব্যবহার করি, বারবার রিকোয়েস্ট আটকাতে; ডাটাবেসে কখনো লিখি না। হোস্টিং যদি তোমার দেশ জানায় (Cloudflare হেডারের মাধ্যমে), সেটি শুধু "শুধু বাংলাদেশ" বেছে নেওয়ার জন্য ব্যবহৃত হয়, সংরক্ষণ করা হয় না। অন্য কেউ কখনো এটি দেখে না।</p>
<h2>তোমার ব্রাউজারে যা থাকে</h2>
<ul>
  <li><strong>একটি র‍্যান্ডম ডিভাইস কোড।</strong> তোমার ব্রাউজারেই তৈরি হয় ও লোকাল স্টোরেজে থাকে। সার্ভার শুধু তার এলোমেলো কপি রাখে। সাইটের ডেটা মুছলে নতুন কোড তৈরি হয়।</li>
  <li><strong>তোমার পছন্দ:</strong> ভাষা, হালকা বা গাঢ় থিম, আর খোঁজার সময় বেছে নেওয়া আগ্রহ। আগ্রহ শুধু খোঁজার সময় পাঠানো হয়।</li>
  <li><strong>একটি রিজিউম টোকেন</strong> সেশন স্টোরেজে, যাতে রিফ্রেশ করলে খোলা চ্যাট ফিরে আসে। ট্যাব বন্ধ করলেই মুছে যায়।</li>
</ul>
<p>আমাদের নিজেদের কোনো ভিজিটর অ্যানালিটিক্স নেই। ওপারে ফ্রি রাখার জন্য পাবলিক পেজে <strong>Google AdSense</strong>-এর বিজ্ঞাপন দেখানো হয়। Google ও তার পার্টনাররা কুকি বা অনুরূপ প্রযুক্তি ব্যবহার করে তোমার এই সাইট ও অন্য সাইটে ভিজিটের ভিত্তিতে বিজ্ঞাপন দেখাতে পারে। আমরা তোমার চ্যাট বার্তা, ডিভাইস কোড বা আগ্রহ Google-কে দিই না। Google ডেটা কীভাবে ব্যবহার করে জানো <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener">policies.google.com/technologies/partner-sites</a>-এ, আর ব্যক্তিগতকৃত বিজ্ঞাপন নিয়ন্ত্রণ করো <a href="https://adssettings.google.com" target="_blank" rel="noopener">adssettings.google.com</a>-এ। চ্যাটের ভেতরে কখনো বিজ্ঞাপন দেখানো হয় না। হোম পেজে স্পষ্টভাবে "স্পন্সরড" লেখা আমাদের নিজের একটি কার্ডও থাকতে পারে; কার্ডে ছবি দেওয়া থাকলে ব্রাউজার সেই ছবি স্পনসরের দেওয়া ঠিকানা থেকে আনবে।</p>
<h2>সেভ করা চ্যাট</h2>
<p>ওপারে চ্যাট সেভ করা যায় না।</p>
<h2>চেনা ছাড়া ব্যান কীভাবে?</h2>
<p>তোমার ব্রাউজার তার র‍্যান্ডম ডিভাইস কোড পাঠায়। আমরা সেটি একটি গোপন চাবি দিয়ে এলোমেলো করে শুধু ফলাফল রাখি। ব্যান মানে "এই এলোমেলো কোডটি চ্যাট করতে পারবে না"। এতে কোনো নাম, নম্বর বা ঠিকানা নেই। ব্রাউজারের ডেটা মুছলে নতুন কোড মেলে — এটি অচেনা চ্যাটের একটি সীমাবদ্ধতা, তোমাকে ট্র্যাক করার উপায় নয়।</p>
<h2>কাউকে রিপোর্ট করলে কী হয়</h2>
<ol>
  <li>রিপোর্ট আসে Report বাটন থেকে, অথবা ফিল্টার সহিংস হুমকি দেখলে নিজে থেকেই।</li>
  <li>তোমরা দুজন আলাদা থাকো: ব্লকে ৩০ দিন, রিপোর্টে এক বছর।</li>
  <li>অ্যাডমিন শুধু সেই চ্যাটের শেষ ৫০টি বার্তা পড়েন। চলমান চ্যাট অ্যাডমিন কখনো দেখতে পান না।</li>
  <li>সিদ্ধান্ত: রিপোর্ট বাতিল, সতর্কতা, বা ব্যান (১ ঘণ্টা, ১ দিন, ৭ দিন বা স্থায়ী)। সময়সীমা অ্যাডমিন বেছে নেন।</li>
  <li>ব্যান পেজ থেকে আপিল পাঠানো যায়; অ্যাডমিন সেটি পড়ে ব্যান তুলে দেন বা কারণ জানান।</li>
</ol>
<h2>তোমার অধিকার</h2>
<p>ব্রাউজারে যেকোনো সময় এই সাইটের ডেটা মুছে ফেলতে পারো — এতে ডিভাইস কোড ও পছন্দ মুছে যাবে। আমাদের কাছে কী আছে জানতে বা আপিলের রেকর্ড দেখাতে চাইলে <a href="/help">সাহায্য কেন্দ্র</a> ব্যবহার করো এবং Ban ID বা ঘটনার সময় লিখো। আসল নাম বা নম্বর দিয়ে আমরা খুঁজতে পারি না, কারণ সেগুলো আমরা রাখিই না।</p>`;
  return docPage({
    slug: 'privacy', title: 'Privacy Policy', desc: 'What Opare keeps, for how long, and why.',
    heading: 'Privacy Policy', headingBn: 'প্রাইভেসি নীতি', updated: '26 December 2026', en, bn
  });
}

/* ---------- Terms ---------- */
function termsPage() {
  const en = `
<p>These terms apply when you use Opare. By starting a chat you agree to them and to the <a href="/privacy">Privacy Policy</a>.</p>
<h2>1. Who can use the site</h2>
<p>You must be 18 or older. The site is only for adults, and we remove anyone we have good reason to believe is younger. The site is free and needs no account.</p>
<h2>2. The rules</h2>
<ul>
  <li><strong>Adults only.</strong> Never bring anyone under 18 into sexual talk. This is the most serious break of the rules.</li>
  <li><strong>No harassment.</strong> No insults, threats, blackmail, stalking or pressure. When someone says no, stop.</li>
  <li><strong>No hate.</strong> Do not attack people for their religion, community, country, gender, body, disability or work.</li>
  <li><strong>No sexual messages.</strong> Do not send them, ask for them, or offer sexual services.</li>
  <li><strong>No contact details.</strong> Do not share or ask for phone numbers, addresses, emails, links or social media accounts.</li>
  <li><strong>Never share someone else's details.</strong></li>
  <li><strong>No ads, scams or selling.</strong> Never ask a stranger for money.</li>
  <li><strong>Be yourself.</strong> Do not pretend to be another person or the Opare team.</li>
</ul>
<h2>3. Your chats are between you and the other person</h2>
<p>This is not a dating, marriage or matchmaking service. We connect two random people. We do not check who anyone is, how old they are, or whether what they say is true. What you write, share or arrange is your own choice and your own risk. Do not send money, do not share your number or address, and do not meet a stranger alone.</p>
<h2>4. Bots and AI</h2>
<p>The site is for people. Do not connect a bot, script or AI tool to it, and do not let an AI write your side of the chat. Do not collect messages from the site or load it automatically. If a stranger seems to be a bot, report them with the reason "Bot or AI".</p>
<h2>5. Checks, warnings and bans</h2>
<p>Messages are checked automatically before they are delivered. We may stop a message, end a chat, give a warning, or ban a browser from chatting. If you are banned, the ban screen shows the reason and a Ban ID, and you can appeal there.</p>
<h2>6. The service</h2>
<p>We offer the site as it is. It can change, stop for maintenance, or lose a chat when the server restarts. Messages travel through our server so they can be checked, so chats are not end-to-end encrypted. Do not attack the site or test its security without asking first.</p>
<p>Opare is free and is paid for by advertising: Google AdSense units on the home page and guide pages, and an optional sponsor card. Ads are never shown inside a chat, and an ad does not mean we endorse the advertiser. Please do not click ads just to support us — that can get the site's ad account suspended.</p>
<p>You keep all rights to what you write. We only pass it on, check it, and keep it in the cases the <a href="/privacy">Privacy Policy</a> names.</p>
<h2>7. Limits of our responsibility</h2>
<p>As far as the law allows, we are not responsible for what other users say or do, or for loss that comes from using the site. Nothing here takes away rights that the law gives you.</p>
<h2>8. Changes and questions</h2>
<p>When these terms change, the date at the top changes too. Questions? Use the <a href="/help">Help Center</a>.</p>`;
  const bn = `
<p>ওপারে ব্যবহার করলে এই শর্তগুলো প্রযোজ্য। চ্যাট শুরু করলেই তুমি এগুলো এবং <a href="/privacy">প্রাইভেসি নীতি</a> মেনে নিচ্ছো।</p>
<h2>১. কারা ব্যবহার করতে পারবে</h2>
<p>তোমার বয়স ১৮ বছর বা তার বেশি হতে হবে। সাইটটি শুধু প্রাপ্তবয়স্কদের জন্য; অপ্রাপ্তবয়স্ক বলে সন্দেহ হলে আমরা সরিয়ে দিই। সাইটটি ফ্রি, অ্যাকাউন্ট লাগে না।</p>
<h2>২. নিয়মগুলো</h2>
<ul>
  <li><strong>শুধু প্রাপ্তবয়স্ক।</strong> ১৮-এর কম কাউকে কখনো যৌন আলাপে জড়াবে না। এটিই সবচেয়ে গুরুতর নিয়ম ভাঙা।</li>
  <li><strong>হয়রানি নয়।</strong> অপমান, হুমকি, ব্ল্যাকমেইল, পিছু নেওয়া বা চাপ নয়। কেউ না বললে থামো।</li>
  <li><strong>ঘৃণা নয়।</strong> ধর্ম, সমাজ, দেশ, লিঙ্গ, শরীর, প্রতিবন্ধকতা বা পেশার কারণে কাউকে আক্রমণ করবে না।</li>
  <li><strong>যৌন বার্তা নয়।</strong> পাঠাবে না, চাইবে না, যৌন সেবা দিতে বলবে না।</li>
  <li><strong>যোগাযোগের ঠিকানা নয়।</strong> ফোন নম্বর, ঠিকানা, ইমেইল, লিংক বা সোশ্যাল অ্যাকাউন্ট দেবে না, চাইবে না।</li>
  <li><strong>অন্যের তথ্য কখনো শেয়ার করবে না।</strong></li>
  <li><strong>বিজ্ঞাপন, প্রতারণা বা বিক্রি নয়।</strong> অচেনা কারও কাছে টাকা চাইবে না।</li>
  <li><strong>নিজে থেকো।</strong> অন্য কেউ বা ওপার টিম বলে দাবি করবে না।</li>
</ul>
<h2>৩. চ্যাট তোমার আর অন্যজনের মধ্যে</h2>
<p>এটি ডেটিং, বিয়ে বা ম্যাচমেকিং সেবা নয়। আমরা দুই অচেনা মানুষকে মেলাই। কে কে, তার বয়স কত, বা সে যা বলে তা সত্য কি না — আমরা যাচাই করি না। তুমি যা লেখো, শেয়ার করো বা ঠিক করো — তা তোমার নিজের দায়িত্ব। টাকা পাঠাবে না, নম্বর বা ঠিকানা দেবে না, অচেনা কারও সাথে একা দেখা করবে না।</p>
<h2>৪. বট ও এআই</h2>
<p>সাইটটি মানুষের জন্য। এখানে বট, স্ক্রিপ্ট বা এআই টুল যুক্ত করবে না, এবং চ্যাটের তোমার দিকটি এআই দিয়ে লিখাবে না। বার্তা সংগ্রহ বা স্বয়ংক্রিয়ভাবে সাইট লোড করবে না। কেউ বট মনে হলে "Bot or AI" কারণ দিয়ে রিপোর্ট করো।</p>
<h2>৫. যাচাই, সতর্কতা ও ব্যান</h2>
<p>বার্তা পৌঁছানোর আগেই স্বয়ংক্রিয়ভাবে যাচাই হয়। আমরা বার্তা আটকাতে, চ্যাট শেষ করতে, সতর্কতা দিতে বা ব্রাউজারকে চ্যাট থেকে ব্যান করতে পারি। ব্যান হলে কারণ ও Ban ID দেখানো হয়, সেখানে আপিল করা যায়।</p>
<h2>৬. সেবাটি</h2>
<p>সাইটটি যেমন আছে তেমনই দেওয়া হয়। এটি বদলাতে, রক্ষণাবেক্ষণের জন্য বন্ধ হতে, বা সার্ভার রিস্টার্টে চ্যাট হারাতে পারে। যাচাইয়ের জন্য বার্তা আমাদের সার্ভার দিয়ে যায়, তাই চ্যাট এন্ড-টু-এন্ড এনক্রিপ্টেড নয়। অনুমতি ছাড়া সাইটে আক্রমণ বা নিরাপত্তা পরীক্ষা করবে না।</p>
<p>ওপারে ফ্রি, আর এর খরচ চলে বিজ্ঞাপন থেকে: হোম পেজ ও গাইড পেজে Google AdSense-এর ইউনিট, আর চাইলে একটি স্পনসর কার্ড। চ্যাটের ভেতরে কখনো বিজ্ঞাপন দেখানো হয় না, আর বিজ্ঞাপন মানে আমরা বিজ্ঞাপনদাতার পক্ষে কিছু বলছি না। শুধু সাইটকে সাহায্য করতে বিজ্ঞাপনে ক্লিক করবে না — এতে সাইটের বিজ্ঞাপন অ্যাকাউন্ট বন্ধ হয়ে যেতে পারে।</p>
<p>তুমি যা লেখো তার সব অধিকার তোমারই থাকে। <a href="/privacy">প্রাইভেসি নীতিতে</a> বলা ক্ষেত্রগুলো ছাড়া আমরা তা শুধু পৌঁছে দিই ও যাচাই করি।</p>
<h2>৭. দায়ের সীমা</h2>
<p>আইন যতটা অনুমতি দেয়, অন্য ব্যবহারকারীর কথা বা কাজ, কিংবা সাইট ব্যবহার থেকে হওয়া ক্ষতির জন্য আমরা দায়ী নই। আইন তোমাকে যে অধিকার দেয়, এটি তা কাড়ে না।</p>
<h2>৮. পরিবর্তন ও প্রশ্ন</h2>
<p>শর্ত বদলালে উপরের তারিখও বদলায়। প্রশ্ন থাকলে <a href="/help">সাহায্য কেন্দ্র</a> ব্যবহার করো।</p>`;
  return docPage({
    slug: 'terms', title: 'Terms of use', desc: 'Terms of use for Opare — rules, age limit, moderation and appeals.',
    heading: 'Terms of use', headingBn: 'ব্যবহারের শর্তাবলী', updated: '26 December 2026', en, bn
  });
}

/* ---------- Help ---------- */
function helpPage() {
  const faq = [
    {
      q: 'How does it work?', qBn: 'কীভাবে কাজ করে?',
      a: 'Press "Start chatting", confirm you are 18+ and read the rules. You are matched with one random stranger. Type, press Next for someone new, or End to stop.', 
      aBn: '"চ্যাট শুরু করো" চাপো, ১৮+ নিশ্চিত করো ও নিয়ম পড়ো। একজন অচেনা মানুষের সাথে মিলবে। লেখো, নতুন কারও জন্য Next, থামতে End চাপো।'
    },
    {
      q: 'Do I need an account? Is it free?', qBn: 'অ্যাকাউন্ট লাগবে? ফ্রি?',
      a: 'No account, no email, no phone number. It is completely free.',
      aBn: 'অ্যাকাউন্ট, ইমেইল বা ফোন নম্বর লাগে না। সম্পূর্ণ ফ্রি।'
    },
    {
      q: 'Can I choose who I meet?', qBn: 'কাকে মিলব বেছে নিতে পারি?',
      a: 'Before you start you can pick "Worldwide" or "Bangladesh only", and optionally a few interests. If nobody with those interests is free within a few seconds, you meet anyone available.',
      aBn: 'শুরুর আগে "সারা বিশ্ব" বা "শুধু বাংলাদেশ" বেছে নিতে পারো, চাইলে কয়েকটি আগ্রহও। সেই আগ্রহের কেউ কয়েক সেকেন্ডে না এলে যে কেউ আছে তার সাথেই মিলবে।'
    },
    {
      q: 'Are my chats saved?', qBn: 'আমার চ্যাট সেভ হয়?',
      a: 'No. A normal chat lives only in server memory while it is open and is gone when it ends. Only a chat that is reported (last 50 messages) is kept for review.',
      aBn: 'না। সাধারণ চ্যাট শুধু সার্ভারের মেমোরিতে থাকে, শেষ হলেই মুছে যায়। শুধু রিপোর্ট করা চ্যাটের শেষ ৫০টি বার্তা যাচাইয়ের জন্য রাখা হয়।'
    },
    {
      q: 'Why was my message not sent?', qBn: 'আমার বার্তা পাঠানো হলো না কেন?',
      a: 'The filter stops phone numbers, links, emails, social handles, offensive words, threats and spam. It can make mistakes. If a normal message was stopped, tell us through the form below.',
      aBn: 'ফিল্টার ফোন নম্বর, লিংক, ইমেইল, সোশ্যাল আইডি, অশোভন শব্দ, হুমকি ও স্প্যাম আটকায়। ভুলও হতে পারে। সাধারণ বার্তা আটকে গেলে নিচের ফর্মে জানাও।'
    },
    {
      q: 'How do I report or block someone?', qBn: 'কাউকে রিপোর্ট বা ব্লক করব কীভাবে?',
      a: 'Inside a chat, open the menu and press Report or Block. Report attaches the last 50 messages and an admin reviews it; Block keeps you apart for 30 days without sending anything to us.',
      aBn: 'চ্যাটের ভেতরে মেনু খুলে Report বা Block চাপো। Report শেষ ৫০টি বার্তা যুক্ত করে, অ্যাডমিন দেখেন; Block করলে ৩০ দিন আলাদা থাকবে, আমাদের কিছুই যাবে না।'
    },
    {
      q: 'Why am I banned? How do I appeal?', qBn: 'আমার ব্যান কেন? আপিল করব কীভাবে?',
      a: 'A ban comes after repeated blocked messages, reports from several people, or an admin decision. The ban screen shows the reason and your Ban ID. Use the appeal form there or the form below with your Ban ID.',
      aBn: 'বারবার আটকানো বার্তা, কয়েকজনের রিপোর্ট বা অ্যাডমিনের সিদ্ধান্তে ব্যান হয়। ব্যান স্ক্রিনে কারণ ও Ban ID থাকে। সেখান থেকেই বা নিচের ফর্মে Ban ID দিয়ে আপিল করো।'
    },
    {
      q: 'My connection dropped in the middle of a chat', qBn: 'চ্যাটের মাঝে সংযোগ চলে গেল',
      a: 'Reload the page within 90 seconds and you will be back in the same chat. After that the chat ends and the other person is told you left.',
      aBn: '৯০ সেকেন্ডের মধ্যে পেজ রিলোড করলে একই চ্যাটে ফিরে আসবে। এরপর চ্যাট শেষ হয়ে যায় আর অন্যজনকে জানানো হয় তুমি চলে গেছ।'
    },
    {
      q: 'Can I talk about something painful?', qBn: 'খুব কষ্টের কথা বলতে পারি?',
      a: 'Yes, and you can stop any time. If you feel you may hurt yourself, please call Kaan Pete Roi at +880 9612-119911 or, in an emergency, 999.',
      aBn: 'হ্যাঁ, আর যেকোনো সময় থামতে পারো। নিজের ক্ষতি করার মতো লাগলে কান পেতে রই-এ কল করো +৮৮০ ৯৬১২-১১৯১১, আর জরুরি অবস্থায় ৯৯৯।'
    }
  ];
  const faqHtml = faq.map(f => `
  <details class="faq-item">
    <summary><span class="only-en">${esc(f.q)}</span><span class="only-bn">${esc(f.qBn)}</span></summary>
    <p class="only-en">${esc(f.a)}</p>
    <p class="only-bn" lang="bn">${esc(f.aBn)}</p>
  </details>`).join('');

  const en = `
<h2>Common questions</h2>
<div class="faq">${faqHtml}</div>
<h2 id="appeal">Banned? Appeal here</h2>
<p>Enter your Ban ID, the device code is read automatically from this browser, and tell us why the ban is a mistake.</p>
<form id="appeal-form" class="form" autocomplete="off">
  <label>Ban ID <input name="banId" required placeholder="B-XXXXXX" pattern="B-[A-Fa-f0-9]{4,12}"></label>
  <label>Your message <textarea name="text" required minlength="10" maxlength="1000" rows="4" placeholder="What happened?"></textarea></label>
  <button class="btn btn-primary" type="submit">Send appeal</button>
  <p class="form-msg" id="appeal-msg" role="status"></p>
</form>
<h2>Free or urgent help in Bangladesh</h2>
<ul class="help-lines">
  <li><a href="tel:999">999</a> — Police, fire, ambulance</li>
  <li><a href="tel:109">109</a> — Violence against women and children</li>
  <li><a href="tel:1098">1098</a> — Child helpline</li>
  <li><a href="tel:+8809612119911">+880 9612-119911</a> — Kaan Pete Roi, someone to talk to</li>
</ul>`;
  const bn = `
<h2>সাধারণ প্রশ্ন</h2>
<div class="faq">${faqHtml}</div>
<h2 id="appeal-bn">ব্যান হয়েছে? এখানে আপিল করো</h2>
<p>তোমার Ban ID দাও — ডিভাইস কোড এই ব্রাউজার থেকেই নেওয়া হবে — আর লিখো ব্যানটি কেন ভুল বলে তুমি মনে করো।</p>
<p class="small muted">আপিল ফর্মটি উপরের ইংরেজি অংশে আছে; একই ফর্ম দুই ভাষাতেই চলে।</p>
<h2>বাংলাদেশে ফ্রি বা জরুরি সহায়তা</h2>
<ul class="help-lines">
  <li><a href="tel:999">৯৯৯</a> — পুলিশ, ফায়ার সার্ভিস, অ্যাম্বুলেন্স</li>
  <li><a href="tel:109">১০৯</a> — নারী ও শিশুর প্রতি সহিংসতা</li>
  <li><a href="tel:1098">১০৯৮</a> — শিশু সহায়তা</li>
  <li><a href="tel:+8809612119911">+৮৮০ ৯৬১২-১১৯১১</a> — কান পেতে রই, কথা বলার মানুষ</li>
</ul>
<p class="small muted">চ্যাটের বাইরে কোনো নিরাপত্তা বিষয় জানাতে চাইলে অ্যাডমিনের কাছে পৌঁছানোর একমাত্র উপায় এই ফর্ম ও ব্যান আপিল। জরুরি অবস্থায় সবসময় ৯৯৯-এ কল করো।</p>`;

  const extra = `
<script>
(function(){
  var form = document.getElementById('appeal-form');
  if (!form) return;
  function device(){
    try{
      var d = localStorage.getItem('opare_device');
      if (!d){ d = 'd-' + (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now()); localStorage.setItem('opare_device', d); }
      return d;
    }catch(e){ return 'd-temp-' + Math.random().toString(36).slice(2); }
  }
  form.addEventListener('submit', function(ev){
    ev.preventDefault();
    var msg = document.getElementById('appeal-msg');
    var f = new FormData(form);
    msg.className = 'form-msg';
    msg.textContent = '…';
    fetch('/api/appeal', { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ banId: String(f.get('banId')).trim().toUpperCase(), text: String(f.get('text')).trim(), device: device() }) })
      .then(function(r){ return r.json().then(function(j){ return { ok:r.ok, j:j }; }); })
      .then(function(x){
        if (x.ok && x.j.ok){ msg.className='form-msg ok'; msg.textContent = 'Appeal sent. An admin will read it. / আপিল পাঠানো হয়েছে।'; form.reset(); }
        else { msg.className='form-msg err'; msg.textContent = (x.j && x.j.error) || 'Could not send the appeal.'; }
      })
      .catch(function(){ msg.className='form-msg err'; msg.textContent = 'Network error. Please try again.'; });
  });
})();
</script>`;
  return docPage({
    slug: 'help', title: 'Help Center', desc: 'Opare Help Center — answers, safety, appeals and help lines in Bangladesh.',
    heading: 'Help Center', headingBn: 'সাহায্য কেন্দ্র', en, bn, extra
  });
}

/* ---------- Updates ---------- */
function updatesPage() {
  const en = `
<article class="update">
  <h2>26 December 2026 — Google AdSense added</h2>
  <ul>
    <li><strong>Google AdSense on guide pages and the home page.</strong> Ads are clearly separated from the service and never appear inside a chat or the admin panel.</li>
    <li><strong>Admin control:</strong> in Sponsor &amp; Ads you can switch AdSense on or off, change the ad slots, and choose whether it shows on the home page or on guide pages.</li>
    <li><strong>Privacy Policy and Terms updated</strong> to explain Google AdSense cookies, data use and how to manage personalized ads.</li>
  </ul>
</article>
<article class="update">
  <h2>25 December 2026 — Opare opens</h2>
  <ul>
    <li><strong>Random chat, no signup.</strong> Meet one stranger at a time, in Bangla, Banglish or English.</li>
    <li><strong>Bangladesh only or worldwide</strong>, plus optional interests.</li>
    <li><strong>Smart filter</strong> for phone numbers, links, emails, social handles, offensive words and threats.</li>
    <li><strong>Report and Block</strong> from inside the chat, with the last 50 messages attached to reports for review.</li>
    <li><strong>Admin panel</strong> with live stats, report review, warnings, bans, appeals, filter rules, sponsor card and site notice.</li>
    <li><strong>Light and dark theme</strong>, full Bangla interface.</li>
  </ul>
</article>`;
  const bn = `
<article class="update">
  <h2>২৬ ডিসেম্বর ২০২৬ — Google AdSense যুক্ত হলো</h2>
  <ul>
    <li><strong>গাইড পেজ ও হোম পেজে Google AdSense।</strong> বিজ্ঞাপন সেবা থেকে স্পষ্ট আলাদা; চ্যাটের ভেতরে বা অ্যাডমিন প্যানেলে কখনো দেখানো হয় না।</li>
    <li><strong>অ্যাডমিন নিয়ন্ত্রণ:</strong> Sponsor &amp; Ads থেকে AdSense অন/অফ, স্লট পরিবর্তন, আর হোম পেজে না গাইড পেজে দেখাবে তা বেছে নেওয়া যায়।</li>
    <li><strong>প্রাইভেসি নীতি ও শর্তাবলী হালনাগাদ:</strong> Google AdSense-এর কুকি, ডেটা ব্যবহার ও ব্যক্তিগতকৃত বিজ্ঞাপন নিয়ন্ত্রণের উপায় যোগ করা হয়েছে।</li>
  </ul>
</article>
<article class="update">
  <h2>২৫ ডিসেম্বর ২০২৬ — ওপারে চালু</h2>
  <ul>
    <li><strong>অচেনা কারও সাথে চ্যাট, সাইনআপ ছাড়াই।</strong> একবারে একজন, বাংলা-বাংলিশ-ইংরেজিতে।</li>
    <li><strong>শুধু বাংলাদেশ বা সারা বিশ্ব</strong>, সাথে চাইলে আগ্রহ বেছে নেওয়া।</li>
    <li><strong>স্মার্ট ফিল্টার</strong> — ফোন নম্বর, লিংক, ইমেইল, সোশ্যাল আইডি, গালি ও হুমকি আটকায়।</li>
    <li><strong>Report ও Block</strong> চ্যাটের ভেতর থেকেই; রিপোর্টের সাথে শেষ ৫০টি বার্তা অ্যাডমিনের কাছে যায়।</li>
    <li><strong>অ্যাডমিন প্যানেল</strong> — লাইভ পরিসংখ্যান, রিপোর্ট রিভিউ, সতর্কতা, ব্যান, আপিল, ফিল্টার নিয়ম, স্পনসর কার্ড ও সাইট নোটিশ।</li>
    <li><strong>হালকা ও গাঢ় থিম</strong>, সম্পূর্ণ বাংলা ইন্টারফেস।</li>
  </ul>
</article>`;
  return docPage({
    slug: 'updates', title: 'Updates', desc: 'What changed on Opare, newest first.',
    heading: 'Updates', headingBn: 'আপডেট', en, bn
  });
}

/* ---------- Transparency ---------- */
function transparencyPage() {
  const en = `
<p class="muted">Live totals from our database for the last 30 days. <span id="t-note">Loading the numbers…</span></p>
<div class="stat-grid">
  <div class="stat"><b data-n="chats">…</b><span>Chats started</span></div>
  <div class="stat"><b data-n="messages">…</b><span>Messages delivered</span></div>
  <div class="stat"><b data-n="blocked">…</b><span>Messages stopped before delivery</span></div>
  <div class="stat"><b data-n="reports">…</b><span>Chats reported</span></div>
  <div class="stat"><b data-n="bans">…</b><span>People banned (for an hour or longer)</span></div>
  <div class="stat"><b data-n="appeals">…</b><span>Appeals received</span></div>
  <div class="stat"><b data-n="appealsAccepted">…</b><span>Appeals where the ban was lifted</span></div>
</div>
<h2>How to read them</h2>
<ul>
  <li><strong>A stopped message</strong> can be a slur, a phone number, a link, or spam. Some are mistakes of the filter.</li>
  <li><strong>A report</strong> is what someone told us, not proof. Many end without a ban.</li>
  <li><strong>People banned</strong> counts browsers, not humans. We do not know who anyone is.</li>
  <li>We publish totals only. Who reported or was banned is never shown.</li>
</ul>
<h2>Who decides</h2>
<p>The filter can stop messages and give warnings or temporary bans automatically. Every appeal and every longer ban is decided by a person through the admin panel.</p>`;
  const bn = `
<p class="muted">আমাদের ডাটাবেস থেকে শেষ ৩০ দিনের লাইভ মোট সংখ্যা। <span id="t-note">সংখ্যা লোড হচ্ছে…</span></p>
<div class="stat-grid">
  <div class="stat"><b data-n="chats">…</b><span>চ্যাট শুরু হয়েছে</span></div>
  <div class="stat"><b data-n="messages">…</b><span>বার্তা পৌঁছেছে</span></div>
  <div class="stat"><b data-n="blocked">…</b><span>পৌঁছানোর আগেই আটকানো বার্তা</span></div>
  <div class="stat"><b data-n="reports">…</b><span>রিপোর্ট করা চ্যাট</span></div>
  <div class="stat"><b data-n="bans">…</b><span>ব্যান হওয়া (এক ঘণ্টা বা বেশি)</span></div>
  <div class="stat"><b data-n="appeals">…</b><span>আপিল এসেছে</span></div>
  <div class="stat"><b data-n="appealsAccepted">…</b><span>আপিল মঞ্জুর হয়েছে (ব্যান উঠেছে)</span></div>
</div>
<h2>কীভাবে বুঝবে</h2>
<ul>
  <li><strong>আটকানো বার্তা</strong> হতে পারে গালি, ফোন নম্বর, লিংক বা স্প্যাম। কিছু কিছু ফিল্টারের ভুল।</li>
  <li><strong>রিপোর্ট</strong> মানে কেউ আমাদের কিছু বলেছে — প্রমাণ নয়। অনেক রিপোর্ট ব্যান ছাড়াই শেষ হয়।</li>
  <li><strong>ব্যান হওয়া</strong> মানুষ নয়, ব্রাউজার গোনে। আমরা কে কে তা জানি না।</li>
  <li>আমরা শুধু মোট সংখ্যা প্রকাশ করি। কে রিপোর্ট করেছে বা ব্যান হয়েছে তা কখনো দেখানো হয় না।</li>
</ul>
<h2>সিদ্ধান্ত কে নেন</h2>
<p>ফিল্টার নিজে থেকে বার্তা আটকাতে, সতর্কতা দিতে ও সাময়িক ব্যান করতে পারে। প্রতিটি আপিল আর প্রতিটি দীর্ঘ ব্যানের সিদ্ধান্ত একজন মানুষ অ্যাডমিন প্যানেল থেকে নেন।</p>`;
  const extra = `
<script>
(function(){
  fetch('/api/numbers.json').then(function(r){ if(!r.ok) throw new Error(r.status); return r.json(); }).then(function(n){
    document.querySelectorAll('[data-n]').forEach(function(el){
      var v = n[el.dataset.n];
      el.textContent = (v === undefined ? '–' : Number(v).toLocaleString('en-US'));
    });
    var note = document.getElementById('t-note');
    if (note) note.textContent = document.documentElement.dataset.lang === 'bn' ? 'লাইভ মোট, প্রতি মিনিটে হালনাগাদ হয়।' : 'Live totals, updated every minute.';
    var paused = document.getElementById('paused');
  }).catch(function(){
    document.querySelectorAll('[data-n]').forEach(function(el){ el.textContent = '–'; });
    var note = document.getElementById('t-note'); if (note) note.textContent = 'The numbers did not load.';
  });
})();
</script>`;
  return docPage({
    slug: 'transparency', title: 'Transparency', desc: 'Opare transparency numbers: chats, messages, stopped messages, reports, bans and appeals in the last 30 days.',
    heading: 'The numbers behind the rules', headingBn: 'নিয়মের পেছনের সংখ্যা', en, bn, extra
  });
}

const PAGES = {
  about: aboutPage,
  safety: safetyPage,
  privacy: privacyPage,
  terms: termsPage,
  help: helpPage,
  updates: updatesPage,
  transparency: transparencyPage
};

function notFoundPage() {
  return layout({
    title: 'Page not found · Opare', desc: 'This page does not exist.',
    pageClass: 'page-404',
    body: `<main class="wrap doc"><article class="card doc-card center">
      <h1><span class="only-en">404 — this page left the chat</span><span class="only-bn">৪০৪ — পেজটি চ্যাট ছেড়ে গেছে</span></h1>
      <p><span class="only-en">The link may be old, or the address has a typo.</span><span class="only-bn">লিংক পুরোনো, বা ঠিকানায় ভুল আছে।</span></p>
      <p><a class="btn btn-primary" href="/"><span class="only-en">Go to home page</span><span class="only-bn">হোম পেজে যাও</span></a></p>
    </article></main>`
  });
}

function renderPage(slug, opts = {}) {
  const fn = PAGES[slug];
  if (!fn) return null;
  currentAdsense = opts.adsense || null;
  return fn();
}

module.exports = { renderPage, notFoundPage, PAGES };

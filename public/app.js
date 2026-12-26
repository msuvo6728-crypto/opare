/* Opare — front-end app: config, landing, gate, WebSocket chat. No frameworks, no build step. */
(function () {
  'use strict';

  var I18n = window.OpareI18n;
  var t = I18n.t;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var INTERESTS = ['music', 'movies', 'cricket', 'football', 'study', 'travel', 'tech', 'books', 'gaming', 'food', 'art', 'fashion'];
  var INTEREST_LABELS = {
    music: { en: 'Music', bn: 'গান' }, movies: { en: 'Movies', bn: 'সিনেমা' }, cricket: { en: 'Cricket', bn: 'ক্রিকেট' },
    football: { en: 'Football', bn: 'ফুটবল' }, study: { en: 'Study', bn: 'পড়াশোনা' }, travel: { en: 'Travel', bn: 'ভ্রমণ' },
    tech: { en: 'Tech', bn: 'প্রযুক্তি' }, books: { en: 'Books', bn: 'বই' }, gaming: { en: 'Gaming', bn: 'গেমিং' },
    food: { en: 'Food', bn: 'খাবার' }, art: { en: 'Art', bn: 'শিল্প' }, fashion: { en: 'Fashion', bn: 'ফ্যাশন' }
  };
  var FLAGS = { BD: '🇧🇩', IN: '🇮🇳', PK: '🇵🇰', NP: '🇳🇵', US: '🇺🇸', GB: '🇬🇧', UK: '🇬🇧', CA: '🇨🇦', AU: '🇦🇺', SA: '🇸🇦', AE: '🇦🇪', MY: '🇲🇾', SG: '🇸🇬', JP: '🇯🇵', DE: '🇩🇪', FR: '🇫🇷', IT: '🇮🇹', TR: '🇹🇷', ID: '🇮🇩', PH: '🇵🇭', EG: '🇪🇬', QA: '🇶🇦', KW: '🇰🇼', OM: '🇴🇲', BH: '🇧🇭' };

  var state = {
    config: null,
    device: getDevice(),
    ws: null,
    authed: false,
    status: 'home',        // home | queued | chatting | ended | banned
    prefs: loadPrefs(),
    online: 0,
    maxLen: 500,
    peerCountry: null,
    endedKind: null,
    lastBlockedLabel: '',
    lastTypingAt: 0,
    typingTimer: null,
    typingEl: null,
    reconnectTries: 0,
    pendingFind: false,
    banned: false
  };

  /* ---------------- storage helpers ---------------- */
  function getDevice() {
    var d = null;
    try { d = localStorage.getItem('opare_device'); } catch (e) { /* ignore */ }
    if (!d) {
      d = 'd-' + (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
      try { localStorage.setItem('opare_device', d); } catch (e) { /* ignore */ }
    }
    return d;
  }
  function getResume() { try { return sessionStorage.getItem('opare_resume') || ''; } catch (e) { return ''; } }
  function setResume(tok) { try { if (tok) sessionStorage.setItem('opare_resume', tok); } catch (e) { /* ignore */ } }
  function clearResume() { try { sessionStorage.removeItem('opare_resume'); } catch (e) { /* ignore */ } }
  function loadPrefs() {
    try {
      var raw = JSON.parse(localStorage.getItem('opare_prefs') || 'null');
      if (raw && typeof raw === 'object') {
        return {
          region: raw.region === 'bd' ? 'bd' : 'any',
          interests: Array.isArray(raw.interests) ? raw.interests.filter(function (x) { return INTERESTS.indexOf(x) !== -1; }).slice(0, 5) : []
        };
      }
    } catch (e) { /* ignore */ }
    return { region: 'any', interests: [] };
  }
  function savePrefs(prefs) {
    state.prefs = prefs;
    try { localStorage.setItem('opare_prefs', JSON.stringify(prefs)); } catch (e) { /* ignore */ }
  }

  /* ---------------- small UI helpers ---------------- */
  function renderOnline() {
    var pill = $('[data-i18n="hero.pill"]');
    if (pill) pill.textContent = t('hero.pill', { n: Number(state.online || 0).toLocaleString('en-US') });
    var chip = $('#chat-online');
    if (chip) chip.textContent = Number(state.online || 0).toLocaleString('en-US');
  }

  function renderNotice() {
    var bar = $('#notice-bar');
    var cfg = state.config;
    if (!cfg) { bar.hidden = true; return; }
    var text = cfg.notice ? (cfg.notice[I18n.getLang()] || cfg.notice.en || cfg.notice.bn || '') : '';
    if (!text) { bar.hidden = true; return; }
    bar.textContent = '📢 ' + text;
    bar.hidden = false;
  }

  function renderAd() {
    var sec = $('#sponsor');
    var ads = state.config && state.config.ads;
    if (!ads || !ads.enabled) { sec.hidden = true; return; }
    var lang = I18n.getLang();
    function pick(base) { return ads[base + (lang === 'bn' ? 'Bn' : 'En')] || ads[base + 'En'] || ads[base + 'Bn'] || ''; }
    var title = pick('title'), text = pick('text'), cta = pick('cta'), badge = pick('badge') || (lang === 'bn' ? 'স্পন্সরড' : 'Sponsored');
    if (!title && !text) { sec.hidden = true; return; }
    $('#ad-badge').textContent = badge;
    $('#ad-title').textContent = title;
    $('#ad-text').textContent = text;
    var ctaEl = $('#ad-cta');
    ctaEl.textContent = cta || (lang === 'bn' ? 'বিস্তারিত' : 'Learn more');
    if (ads.url) { ctaEl.href = ads.url; ctaEl.hidden = false; } else { ctaEl.hidden = true; }
    var img = $('#ad-img');
    if (ads.image) { img.src = ads.image; img.hidden = false; img.alt = title || 'Sponsored'; }
    else { img.hidden = true; img.removeAttribute('src'); }
    sec.hidden = false;
  }

  var adsensePushed = {};
  function pushAdsense() {
    if (adsensePushed.home) return;
    adsensePushed.home = true;
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { /* ignore */ }
  }

  /* Google AdSense: one autorelaxed (multiplex) unit at the bottom of the home page content.
     Never shown inside the chat, the gate or the admin panel. */
  function renderAdsense() {
    var sec = $('#adsense-home');
    if (!sec) return;
    var g = state.config && state.config.ads && state.config.ads.adsense;
    var clientOk = g && /^ca-pub-\d{10,20}$/.test(String(g.client || ''));
    var slotOk = g && /^\d{6,20}$/.test(String(g.multiplexSlot || ''));
    if (!g || !g.enabled || !g.home || !clientOk || !slotOk) { sec.hidden = true; return; }
    var ins = $('ins.adsbygoogle', sec);
    if (ins) {
      ins.setAttribute('data-ad-client', g.client);
      ins.setAttribute('data-ad-slot', g.multiplexSlot);
    }
    sec.hidden = false;
    pushAdsense();
  }

  function renderInterestChips() {
    var wrap = $('#interest-chips');
    if (!wrap) return;
    var selected = getGateSelection();
    var lang = I18n.getLang();
    wrap.innerHTML = '';
    INTERESTS.forEach(function (key) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip' + (selected.indexOf(key) !== -1 ? ' on' : '');
      btn.dataset.interest = key;
      btn.textContent = INTEREST_LABELS[key][lang] || INTEREST_LABELS[key].en;
      btn.setAttribute('aria-pressed', selected.indexOf(key) !== -1 ? 'true' : 'false');
      btn.addEventListener('click', function () { toggleInterest(key); });
      wrap.appendChild(btn);
    });
  }
  function getGateSelection() {
    var wrap = $('#interest-chips');
    if (!wrap) return state.prefs.interests.slice();
    return $$('.chip.on', wrap).map(function (b) { return b.dataset.interest; });
  }
  function toggleInterest(key) {
    var wrap = $('#interest-chips');
    var chip = $('.chip[data-interest="' + key + '"]', wrap);
    if (!chip) return;
    if (chip.classList.contains('on')) {
      chip.classList.remove('on'); chip.setAttribute('aria-pressed', 'false');
    } else {
      if ($$('.chip.on', wrap).length >= 5) { showGateMsg(t('gate.interestsHint'), false); return; }
      chip.classList.add('on'); chip.setAttribute('aria-pressed', 'true');
      showGateMsg('', false);
    }
  }
  function showGateMsg(text, isError) {
    var el = $('#gate-msg');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'form-msg' + (isError ? ' err' : '');
  }

  /* ---------------- modals ---------------- */
  function openModal(id) { var el = $('#' + id); if (el) el.hidden = false; }
  function closeModal(id) { var el = $('#' + id); if (el) el.hidden = true; }

  function openGate() {
    var region = state.prefs.region;
    $$('input[name="region"]').forEach(function (r) { r.checked = r.value === region; });
    $('#gate-age').checked = false;
    showGateMsg('', false);
    renderInterestChips();
    openModal('gate');
  }

  /* ---------------- chat screen state ---------------- */
  function showChat() {
    $('#chat').hidden = false;
    document.body.classList.add('in-chat');
  }
  function hideChat() {
    $('#chat').hidden = true;
    document.body.classList.remove('in-chat');
  }
  function clearMessages() {
    var box = $('#messages');
    box.innerHTML = '';
    state.typingEl = null;
    if (state.typingTimer) { clearTimeout(state.typingTimer); state.typingTimer = null; }
  }
  function scrollBottom() {
    var box = $('#messages');
    box.scrollTop = box.scrollHeight;
  }
  function setStatusLine(text) {
    var el = $('#chat-status');
    if (el) el.textContent = text || '';
  }
  function setPeerHeader() {
    var name = t('chat.stranger');
    var flag = state.peerCountry && FLAGS[state.peerCountry] ? ' ' + FLAGS[state.peerCountry] : '';
    $('#peer-name').textContent = name + flag;
  }
  function addSystem(text, variant) {
    var box = $('#messages');
    var row = document.createElement('div');
    row.className = 'sys-row' + (variant ? ' ' + variant : '');
    var span = document.createElement('span');
    span.className = 'sys-msg';
    span.textContent = text;
    row.appendChild(span);
    removeTyping();
    box.appendChild(row);
    scrollBottom();
  }
  function removeTyping() {
    if (state.typingEl && state.typingEl.parentNode) state.typingEl.parentNode.removeChild(state.typingEl);
    state.typingEl = null;
    if (state.typingTimer) { clearTimeout(state.typingTimer); state.typingTimer = null; }
  }
  function showTyping() {
    if (state.status !== 'chatting') return;
    if (!state.typingEl) {
      var box = $('#messages');
      var row = document.createElement('div');
      row.className = 'msg-row them typing-row';
      row.innerHTML = '<div class="bubble them typing-bubble" aria-label="typing"><i></i><i></i><i></i></div>';
      box.appendChild(row);
      state.typingEl = row;
      scrollBottom();
    }
    if (state.typingTimer) clearTimeout(state.typingTimer);
    state.typingTimer = setTimeout(removeTyping, 3500);
  }
  function fmtTime(ts) {
    try {
      return new Date(ts || Date.now()).toLocaleTimeString(I18n.getLang() === 'bn' ? 'bn-BD' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  }
  function appendMessage(from, text, at) {
    removeTyping();
    var box = $('#messages');
    var row = document.createElement('div');
    row.className = 'msg-row ' + (from === 'me' ? 'me' : 'them');
    var bubble = document.createElement('div');
    bubble.className = 'bubble ' + (from === 'me' ? 'me' : 'them');
    var span = document.createElement('span');
    span.className = 'bubble-text';
    span.textContent = text;
    var time = document.createElement('time');
    time.className = 'bubble-time';
    time.textContent = fmtTime(at);
    bubble.appendChild(span);
    bubble.appendChild(time);
    row.appendChild(bubble);
    box.appendChild(row);
    scrollBottom();
  }

  function setSearching(on, customText) {
    var search = $('#searching');
    search.hidden = !on;
    $('#messages').hidden = !!on;
    if (on) {
      $('#ended-panel').hidden = true;
      $('#composer').hidden = true;
      var h = $('h3', search);
      if (h) h.textContent = customText || t('chat.searching');
      setPeerHeader();
      setStatusLine(t('chat.waiting'));
    }
  }

  function setComposerEnabled(on) {
    $('#composer').hidden = !on;
    $('#msg-input').disabled = !on;
    $('#btn-send').disabled = !on;
  }

  var ENDED = {
    youLeft: { icon: '👋', title: 'ended.youLeftTitle', body: 'ended.youLeftBody' },
    peerLeft: { icon: '👋', title: 'ended.peerLeftTitle', body: 'ended.peerLeftBody' },
    reported: { icon: '✅', title: 'ended.reportedTitle', body: 'ended.reportedBody' },
    reportedPeer: { icon: 'ℹ️', title: 'ended.reportedPeerTitle', body: 'ended.reportedPeerBody' },
    stopped: { icon: '⚠️', title: 'ended.stoppedTitle', body: 'ended.stoppedBody' },
    blocked: { icon: '🚫', title: 'ended.blockedTitle', body: 'ended.blockedBody' },
    banned: { icon: '⛔', title: 'ended.bannedTitle', body: 'ended.bannedBody' },
    connLost: { icon: '📡', title: 'ended.connLostTitle', body: 'ended.connLostBody' }
  };

  function showEnded(kind) {
    state.status = 'ended';
    state.endedKind = kind;
    var cfg = ENDED[kind] || ENDED.peerLeft;
    $('#searching').hidden = true;
    $('#composer').hidden = true;
    $('#messages').hidden = false;
    removeTyping();
    $('.ended-icon', $('#ended-panel')).textContent = cfg.icon;
    $('#ended-title').textContent = t(cfg.title);
    $('#ended-body').textContent = t(cfg.body);
    $('#ended-panel').hidden = false;
    setStatusLine('');
  }

  function showBanned(data) {
    state.banned = true;
    state.status = 'banned';
    clearResume();
    hideChat();
    closeChatModals();
    $('#ban-reason').textContent = data.reason || '';
    $('#ban-id').textContent = data.banId || '';
    var untilEl = $('#ban-until');
    if (data.until === null || data.until === undefined) {
      untilEl.textContent = t('banned.permanent');
    } else {
      try {
        untilEl.textContent = new Date(data.until).toLocaleString(I18n.getLang() === 'bn' ? 'bn-BD' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
      } catch (e) { untilEl.textContent = new Date(data.until).toLocaleString(); }
    }
    $('#ban-appeal-text').value = '';
    var msg = $('#ban-appeal-msg'); msg.textContent = ''; msg.className = 'form-msg';
    openModal('banned');
  }

  function showMaint(message) {
    var lang = I18n.getLang();
    var text = message ? (message[lang] || message.en || message.bn || '') : '';
    if (!text && state.config && state.config.maintenanceMsg) text = state.config.maintenanceMsg[lang] || state.config.maintenanceMsg.en || '';
    $('#maint-msg').textContent = text || t('maint.default');
    if (!$('#chat').hidden) { leaveToHome(false); }
    openModal('maint');
  }

  function closeChatModals() {
    closeModal('gate'); closeModal('report'); closeModal('maint');
  }

  /* ---------------- WebSocket ---------------- */
  function wsSend(obj) {
    if (state.ws && state.ws.readyState === 1) {
      try { state.ws.send(JSON.stringify(obj)); return true; } catch (e) { return false; }
    }
    return false;
  }

  function connect() {
    if (state.ws && (state.ws.readyState === 0 || state.ws.readyState === 1)) return;
    var proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
    var ws;
    try { ws = new WebSocket(proto + location.host + '/ws'); }
    catch (e) { showEnded('connLost'); return; }
    state.ws = ws;
    ws.onopen = function () {
      ws.send(JSON.stringify({ t: 'hello', device: state.device, lang: I18n.getLang(), resume: getResume() }));
    };
    ws.onmessage = function (ev) {
      var msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (msg && typeof msg.t === 'string') handle(msg);
    };
    ws.onclose = function () { onWsClose(ws); };
    ws.onerror = function () { /* onclose follows */ };
  }

  function onWsClose(ws) {
    if (ws !== state.ws) return;
    state.ws = null;
    state.authed = false;
    if (state.banned || state.status === 'home' || state.status === 'banned') return;
    if (state.status === 'chatting' || state.status === 'queued' || state.status === 'connecting') {
      if (state.reconnectTries < 5) {
        state.reconnectTries++;
        setStatusLine(t('chat.reconnecting'));
        setTimeout(function () {
          if (state.status === 'chatting' || state.status === 'queued' || state.status === 'connecting') connect();
        }, 800 + state.reconnectTries * 500);
      } else {
        state.status = 'ended';
        showChat();
        showEnded('connLost');
      }
    }
  }

  function sendFind() {
    state.status = 'queued';
    state.endedKind = null;
    state.pendingFind = false;
    hideBannedModalIfOpen();
    state.banned = false;
    showChat();
    clearMessages();
    clearBlockedNote();
    setSearching(true);
    wsSend({ t: 'find', region: state.prefs.region, interests: state.prefs.interests });
  }

  function startChatFromGate() {
    closeModal('gate');
    state.reconnectTries = 0;
    if (state.ws && state.authed && state.ws.readyState === 1) sendFind();
    else { state.status = 'connecting'; state.pendingFind = true; showChat(); clearMessages(); setSearching(true); connect(); }
  }

  function leaveToHome() {
    if (state.status === 'chatting' || state.status === 'queued' || state.status === 'connecting') {
      wsSend({ t: 'end' });
    }
    state.status = 'home';
    state.pendingFind = false;
    hideChat();
    setSearching(false);
    setComposerEnabled(false);
    $('#ended-panel').hidden = true;
    clearBlockedNote();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function hideBannedModalIfOpen() { closeModal('banned'); }

  /* ---------------- server events ---------------- */
  function handle(msg) {
    switch (msg.t) {
      case 'welcome': {
        state.authed = true;
        if (msg.token) setResume(msg.token);
        if (typeof msg.online === 'number') { state.online = msg.online; renderOnline(); }
        if (msg.limits && msg.limits.maxMsgLength) { state.maxLen = msg.limits.maxMsgLength; updateComposerMax(); }
        if (msg.notice || msg.ads) { /* config is fetched over HTTP; ignore */ }
        state.reconnectTries = 0;
        if (msg.resumed) {
          state.pendingFind = false;
        } else if (state.pendingFind) {
          state.pendingFind = false;
          sendFind();
        } else if (state.status === 'connecting') {
          // a saved resume token was no longer valid — quietly go back to the landing page
          state.status = 'home';
          hideChat();
        }
        break;
      }
      case 'queued': {
        state.status = 'queued';
        showChat();
        setSearching(true);
        break;
      }
      case 'searching': {
        if (state.status !== 'home') {
          state.status = 'queued';
          showChat();
          setSearching(true, t('chat.nexting'));
        }
        break;
      }
      case 'matched': {
        state.status = 'chatting';
        state.endedKind = null;
        state.reconnectTries = 0;
        state.peerCountry = msg.peer && msg.peer.country ? String(msg.peer.country).toUpperCase() : null;
        showChat();
        clearMessages();
        $('#ended-panel').hidden = true;
        setSearching(false);
        $('#messages').hidden = false;
        setComposerEnabled(true);
        setPeerHeader();
        setStatusLine(t('chat.youreConnected'));
        clearBlockedNote();
        var shared = Array.isArray(msg.shared) ? msg.shared : [];
        if (shared.length) {
          var lang = I18n.getLang();
          var names = shared.map(function (k) { return (INTEREST_LABELS[k] && (INTEREST_LABELS[k][lang] || INTEREST_LABELS[k].en)) || k; }).join(', ');
          addSystem(t('sys.joinedShared', { list: names }));
        } else {
          addSystem(t('sys.joined'));
        }
        focusInput();
        break;
      }
      case 'resumed': {
        state.status = 'chatting';
        state.endedKind = null;
        state.reconnectTries = 0;
        state.peerCountry = null;
        showChat();
        clearMessages();
        $('#ended-panel').hidden = true;
        setSearching(false);
        $('#messages').hidden = false;
        setComposerEnabled(true);
        setPeerHeader();
        setStatusLine(t('chat.youreConnected'));
        (msg.messages || []).forEach(function (m) { appendMessage(m.from, m.text, m.at); });
        addSystem(t('sys.resumed'));
        focusInput();
        break;
      }
      case 'msg': {
        if (state.status !== 'chatting') break;
        appendMessage(msg.from === 'me' ? 'me' : 'stranger', msg.text, msg.at);
        if (msg.from !== 'me') setStatusLine(t('chat.youreConnected'));
        break;
      }
      case 'typing': {
        if (state.status === 'chatting') {
          showTyping();
          setStatusLine(t('chat.typing'));
          clearTimeout(state.typingStatusTimer);
          state.typingStatusTimer = setTimeout(function () {
            if (state.status === 'chatting') setStatusLine(t('chat.youreConnected'));
          }, 3500);
        }
        break;
      }
      case 'sys': {
        if (state.status !== 'chatting') break;
        removeTyping();
        if (msg.code === 'disconnected') { addSystem(t('sys.disconnected')); setStatusLine(t('chat.disconnected')); }
        else if (msg.code === 'back') { addSystem(t('sys.back')); setStatusLine(t('chat.youreConnected')); }
        break;
      }
      case 'blocked_msg': {
        var lang = I18n.getLang();
        var label = msg.label ? (msg.label[lang] || msg.label.en || '') : '';
        state.lastBlockedLabel = label;
        var note = $('#blocked-note');
        note.textContent = label || t('blocked.rate');
        note.classList.remove('pop'); void note.offsetWidth; note.classList.add('pop');
        var input = $('#msg-input');
        input.classList.remove('shake'); void input.offsetWidth; input.classList.add('shake');
        setTimeout(function () { input.classList.remove('shake'); }, 450);
        break;
      }
      case 'strike': {
        var note2 = $('#blocked-note');
        note2.textContent = t('blocked.strike', { label: state.lastBlockedLabel, n: msg.strikes, max: msg.limit });
        break;
      }
      case 'ended': {
        if (state.status === 'home' || state.status === 'banned') break;
        var r = msg.reason || 'left';
        if (r === 'you_left') showEnded('youLeft');
        else if (r === 'reported') showEnded('reportedPeer');
        else if (r === 'stopped') showEnded('stopped');
        else if (r === 'banned') { /* banned modal follows */ }
        else showEnded('peerLeft');
        break;
      }
      case 'reported': {
        if (state.status === 'home') break;
        showEnded('reported');
        break;
      }
      case 'blocked_ack': {
        if (state.status === 'home') break;
        showEnded('blocked');
        break;
      }
      case 'idle': {
        if (state.status === 'home') break;
        leaveToHome();
        break;
      }
      case 'banned': {
        showBanned(msg);
        break;
      }
      case 'maintenance': {
        showMaint(msg.message);
        break;
      }
      case 'online': {
        if (typeof msg.n === 'number') { state.online = msg.n; renderOnline(); }
        break;
      }
      case 'config': {
        if (state.config) {
          state.config.notice = msg.notice || state.config.notice;
          state.config.ads = msg.ads || state.config.ads;
          state.config.maintenance = !!msg.maintenance;
          renderNotice(); renderAd(); renderAdsense();
        }
        break;
      }
      default: break;
    }
  }

  /* ---------------- composer ---------------- */
  function updateComposerMax() {
    var input = $('#msg-input');
    input.maxLength = state.maxLen;
    updateCharCount();
  }
  function updateCharCount() {
    var input = $('#msg-input');
    $('#char-count').textContent = input.value.length + '/' + state.maxLen;
  }
  function autoResize() {
    var input = $('#msg-input');
    input.style.height = 'auto';
    input.style.height = Math.min(140, input.scrollHeight) + 'px';
  }
  function clearBlockedNote() {
    var note = $('#blocked-note');
    if (note) note.textContent = '';
    state.lastBlockedLabel = '';
  }
  function focusInput() {
    setTimeout(function () {
      if (state.status === 'chatting') { try { $('#msg-input').focus(); } catch (e) { /* ignore */ } }
    }, 30);
  }
  function sendMessage() {
    var input = $('#msg-input');
    var text = input.value.trim();
    if (!text || state.status !== 'chatting') return;
    if (!wsSend({ t: 'msg', text: text })) { $('#blocked-note').textContent = t('err.connect'); return; }
    input.value = '';
    autoResize();
    updateCharCount();
    input.focus();
  }

  /* ---------------- gate actions ---------------- */
  function gateGo() {
    if (!$('#gate-age').checked) { showGateMsg(t('gate.needAge'), true); return; }
    var region = 'any';
    $$('input[name="region"]').forEach(function (r) { if (r.checked) region = r.value; });
    var interests = getGateSelection();
    savePrefs({ region: region, interests: interests });
    try { localStorage.setItem('opare_gate', '1'); } catch (e) { /* ignore */ }
    startChatFromGate();
  }

  /* ---------------- HTTP helpers ---------------- */
  function loadConfig() {
    fetch('/api/config').then(function (r) { return r.json(); }).then(function (cfg) {
      state.config = cfg;
      if (typeof cfg.online === 'number') state.online = cfg.online;
      if (cfg.maxMsgLength) { state.maxLen = cfg.maxMsgLength; updateComposerMax(); }
      renderOnline(); renderNotice(); renderAd(); renderAdsense();
      if (cfg.maintenance) showMaint(cfg.maintenanceMsg);
    }).catch(function () { renderOnline(); });
  }

  /* ---------------- event wiring ---------------- */
  function wire() {
    $('#year').textContent = new Date().getFullYear();

    var langEvent = function (e) {
      var lang = (e && e.detail && e.detail.lang) || I18n.getLang();
      renderOnline(); renderNotice(); renderAd(); renderInterestChips();
      if (state.status === 'chatting') { setPeerHeader(); if (!$('#messages').hidden) setStatusLine(t('chat.youreConnected')); }
      if (state.status === 'ended' && state.endedKind) {
        var cfg = ENDED[state.endedKind];
        if (cfg) { $('#ended-title').textContent = t(cfg.title); $('#ended-body').textContent = t(cfg.body); }
      }
      if (state.status === 'queued') setSearching(true, $('#searching').hidden ? undefined : ($('h3', $('#searching')).textContent === (I18n.STR['chat.nexting'].en) || $('h3', $('#searching')).textContent === (I18n.STR['chat.nexting'].bn) ? t('chat.nexting') : t('chat.searching')));
      if (state.banned && !$('#banned').hidden) {
        var banId = $('#ban-id').textContent;
        if (!banId) { /* nothing to refresh */ }
      }
      updateCharCount();
    };
    document.addEventListener('opare:lang', langEvent);

    // language + theme
    $$('[data-lang-btn]').forEach(function (btn) {
      btn.addEventListener('click', function () { I18n.setLang(btn.getAttribute('data-lang-btn')); });
    });
    $('#theme-btn').addEventListener('click', function () { I18n.toggleTheme(); });

    // start buttons
    $('#hero-start').addEventListener('click', openGate);
    $('#head-start').addEventListener('click', openGate);
    $('#gate-x').addEventListener('click', function () { closeModal('gate'); });
    $('#gate-cancel').addEventListener('click', function () { closeModal('gate'); });
    $('#gate-go').addEventListener('click', gateGo);
    $('#gate-age').addEventListener('change', function () { if ($('#gate-age').checked) showGateMsg('', false); });

    // chat header buttons
    $('#btn-next').addEventListener('click', function () {
      if (state.status !== 'chatting' && state.status !== 'queued' && state.status !== 'ended') return;
      clearBlockedNote();
      state.status = 'queued';
      state.endedKind = null;
      showChat();
      clearMessages();
      setSearching(true, t('chat.nexting'));
      if (!wsSend({ t: 'next', region: state.prefs.region, interests: state.prefs.interests })) {
        state.pendingFind = true;
        connect();
      }
    });
    $('#btn-end').addEventListener('click', function () {
      wsSend({ t: 'end' });
    });
    $('#btn-cancel-search').addEventListener('click', function () { leaveToHome(); });
    $('#btn-home').addEventListener('click', function () { leaveToHome(); });
    $('#btn-again').addEventListener('click', function () {
      clearBlockedNote();
      state.status = 'queued';
      state.endedKind = null;
      clearMessages();
      setSearching(true, t('chat.nexting'));
      if (!wsSend({ t: 'next', region: state.prefs.region, interests: state.prefs.interests })) {
        state.pendingFind = true;
        connect();
      }
    });

    // report flow
    $('#btn-report').addEventListener('click', function () {
      if (state.status !== 'chatting') return;
      openModal('report');
    });
    $('#report-x').addEventListener('click', function () { closeModal('report'); });
    $('#report-cancel').addEventListener('click', function () { closeModal('report'); });
    $$('.reason-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var reason = btn.getAttribute('data-reason');
        closeModal('report');
        wsSend({ t: 'report', reason: reason });
      });
    });

    // composer
    var form = $('#composer');
    form.addEventListener('submit', function (ev) { ev.preventDefault(); sendMessage(); });
    var input = $('#msg-input');
    input.addEventListener('input', function () {
      autoResize();
      updateCharCount();
      if (state.status === 'chatting' && input.value.trim()) {
        var now = Date.now();
        if (now - state.lastTypingAt > 1500) { state.lastTypingAt = now; wsSend({ t: 'typing' }); }
      }
    });
    input.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); sendMessage(); }
    });

    // banned modal appeal
    $('#ban-close').addEventListener('click', function () { closeModal('banned'); });
    $('#ban-appeal-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var msgEl = $('#ban-appeal-msg');
      var text = $('#ban-appeal-text').value.trim();
      var banId = $('#ban-id').textContent.trim();
      if (text.length < 10) { msgEl.className = 'form-msg err'; msgEl.textContent = t('banned.appealShort'); return; }
      msgEl.className = 'form-msg'; msgEl.textContent = '…';
      fetch('/api/appeal', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ banId: banId, text: text, device: state.device })
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          if (x.ok && x.j && x.j.ok) {
            msgEl.className = 'form-msg ok';
            msgEl.textContent = t('banned.appealSent');
            $('#ban-appeal-text').value = '';
          } else {
            msgEl.className = 'form-msg err';
            msgEl.textContent = (x.j && x.j.error) || 'Could not send the appeal.';
          }
        }).catch(function () { msgEl.className = 'form-msg err'; msgEl.textContent = t('err.connect'); });
    });

    // maintenance modal
    $('#maint-close').addEventListener('click', function () { closeModal('maint'); });

    // Escape closes the small modals
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      if (!$('#report').hidden) closeModal('report');
      else if (!$('#gate').hidden) closeModal('gate');
      else if (!$('#maint').hidden) closeModal('maint');
    });

    // keep the connection warm and resume an open chat after a refresh
    var resume = getResume();
    if (resume) {
      state.status = 'connecting';
      connect();
      // if the token is not valid the server simply treats us as a fresh visitor
      setTimeout(function () {
        if (state.status === 'connecting') { state.status = 'home'; state.pendingFind = false; }
      }, 4000);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { wire(); loadConfig(); });
  else { wire(); loadConfig(); }
})();

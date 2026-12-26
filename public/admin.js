/* Opare — admin panel (vanilla JS, cookie session). */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var state = {
    view: 'dashboard',
    overview: null,
    reports: [],
    reportFilter: 'open',
    bans: [],
    appeals: [],
    banFilter: 'all',
    settings: null,
    timer: null,
    loading: false
  };

  var VIEW_META = {
    dashboard: ['Dashboard', 'Live overview of Opare'],
    reports: ['Reports', 'Review reported chats — the last 50 messages are attached'],
    bans: ['Bans & Appeals', 'Active bans, lifted bans and appeals from banned visitors'],
    filter: ['Filter rules', 'Words, links, phone numbers and automatic ban thresholds'],
    ads: ['Sponsor & Ads', 'Google AdSense units and the optional sponsor card'],
    settings: ['Site settings', 'Notice bar, maintenance mode and chat limits']
  };

  var REASON_LABELS = {
    spam: 'Spam / ads', bot: 'Bot or AI', abuse: 'Abuse / harassment', unsafe: 'Underage or unsafe',
    other: 'Other', threat: 'Threat of violence (auto)'
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]);
    });
  }

  function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || 'GET', headers: {}, credentials: 'same-origin', cache: 'no-store' };
    if (opts.body !== undefined) {
      init.headers['content-type'] = 'application/json';
      init.body = JSON.stringify(opts.body);
    }
    return fetch(path, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (r.status === 401) {
          showLogin();
          throw new Error('Your session ended. Please sign in again.');
        }
        if (!r.ok || data.ok === false) throw new Error(data.error || ('Request failed (' + r.status + ')'));
        return data;
      });
    });
  }

  var toastTimer = null;
  function toast(msg, isErr) {
    var el = $('#toast');
    el.textContent = msg;
    el.className = 'toast' + (isErr ? ' err' : '');
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 3200);
  }

  function fmtDate(ts) {
    if (!ts) return '—';
    try { return new Date(ts).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return new Date(ts).toISOString(); }
  }
  function timeAgo(ts) {
    if (!ts) return '—';
    var s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 60) return s + 's ago';
    var m = Math.round(s / 60);
    if (m < 60) return m + 'm ago';
    var h = Math.round(m / 60);
    if (h < 48) return h + 'h ago';
    return Math.round(h / 24) + 'd ago';
  }
  function fmtNum(n) { return Number(n || 0).toLocaleString('en-US'); }
  function shortHash(h) { return h ? String(h).slice(0, 10) + '…' : '—'; }
  function clock(ts) {
    try { return new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; }
  }

  /* ================= auth ================= */
  function showLogin() {
    stopTimer();
    $('#app-view').hidden = true;
    $('#login-view').hidden = false;
    setTimeout(function () { try { $('#login-pass').focus(); } catch (e) { /* ignore */ } }, 40);
  }

  function boot() {
    $('#login-view').hidden = true;
    $('#app-view').hidden = false;
    state.reports = [];
    refreshOverview().then(function () { activate('dashboard'); }).catch(function (err) { toast(err.message, true); });
    startTimer();
  }

  function startTimer() {
    stopTimer();
    state.timer = setInterval(function () {
      if ($('#app-view').hidden || document.hidden) return;
      refreshOverview(true);
      if (state.view === 'reports' && !isEditing()) loadReports(true);
      if (state.view === 'bans' && !isEditing()) loadBans(true);
    }, 8000);
  }
  function stopTimer() { if (state.timer) { clearInterval(state.timer); state.timer = null; } }
  function isEditing() {
    var a = document.activeElement;
    if (!a) return false;
    var tag = a.tagName;
    return (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') && a.closest && !!a.closest('.views');
  }

  /* ================= overview ================= */
  function refreshOverview(silent) {
    return api('/api/admin/overview').then(function (ov) {
      state.overview = ov;
      $('#top-online').textContent = fmtNum(ov.online);
      setBadge('#nb-reports', ov.openReports);
      setBadge('#nb-appeals', ov.openAppeals);
      $('#default-pass-warn').hidden = !ov.usingDefaultPassword;
      if (state.view === 'dashboard' && (!isEditing() || !silent)) renderDashboard(ov);
      return ov;
    }).catch(function (err) { if (!silent) toast(err.message, true); });
  }
  function setBadge(sel, n) {
    var el = $(sel);
    if (!el) return;
    el.textContent = n > 99 ? '99+' : String(n);
    el.hidden = !n;
  }

  function renderDashboard(ov) {
    var t = ov.today || {};
    var t30 = ov.totals30 || {};
    var maxChats = 1;
    (ov.days || []).forEach(function (d) { if (d.chats > maxChats) maxChats = d.chats; });
    var bars = (ov.days || []).map(function (d) {
      var h = Math.max(3, Math.round((d.chats / maxChats) * 100));
      var label = d.day.slice(8, 10) + '/' + d.day.slice(5, 7);
      return '<div class="bar-col" title="' + esc(d.day) + ': ' + fmtNum(d.chats) + ' chats, ' + fmtNum(d.messages) + ' messages">' +
        '<b>' + (d.chats ? fmtNum(d.chats) : '') + '</b>' +
        '<div class="bar" style="height:' + h + '%"></div>' +
        '<span>' + label + '</span></div>';
    }).join('');

    var events = (ov.events || []).map(function (e) {
      return '<li><span class="tag">' + esc(e.type) + '</span><span style="flex:1">' + esc(e.text) + '</span><time>' + timeAgo(e.at) + '</time></li>';
    }).join('') || '<li class="muted">No activity yet.</li>';

    var recent = (ov.recentReports || []).map(function (r) {
      return '<tr><td><b>' + esc(r.id) + '</b>' + (r.auto ? ' <span class="tag warn">auto</span>' : '') + '</td>' +
        '<td>' + esc(REASON_LABELS[r.reason] || r.reason) + '</td><td>' + r.messageCount + ' msg</td><td>' + timeAgo(r.createdAt) + '</td>' +
        '<td><button type="button" class="btn small" data-review="1">Review</button></td></tr>';
    }).join('');
    var appeals = (ov.recentAppeals || []).map(function (a) {
      return '<li><span class="tag blue">' + esc(a.id) + '</span><span style="flex:1">Appeal for ' + esc(a.banId) + '</span><time>' + timeAgo(a.createdAt) + '</time></li>';
    }).join('');

    $('#view-dashboard').innerHTML =
      '<div class="cards">' +
        card(ov.online, 'Online right now', 'accent') +
        card(ov.waiting, 'Searching') + card(ov.chatting, 'In chat') +
        card(t.chats || 0, 'Chats today') + card(t.messages || 0, 'Messages today') + card(t.blocked || 0, 'Blocked today', 'warn') +
        card(ov.openReports, 'Open reports', ov.openReports ? 'danger' : '') +
        card(ov.activeBans, 'Active bans', ov.activeBans ? 'warn' : '') +
        card(ov.openAppeals, 'Open appeals', ov.openAppeals ? 'danger' : '') +
      '</div>' +
      '<div class="two-col">' +
        '<div>' +
          '<div class="panel">' +
            '<div class="panel-head"><h2>Last 30 days</h2><span class="muted small">live totals from the database</span></div>' +
            '<div class="totals-row">' +
              '<span>Chats: <b>' + fmtNum(t30.chats) + '</b></span>' +
              '<span>Messages delivered: <b>' + fmtNum(t30.messages) + '</b></span>' +
              '<span>Blocked: <b>' + fmtNum(t30.blocked) + '</b></span>' +
              '<span>Reports: <b>' + fmtNum(t30.reports) + '</b></span>' +
              '<span>Bans: <b>' + fmtNum(t30.bans) + '</b></span>' +
              '<span>Appeals: <b>' + fmtNum(t30.appeals) + '</b> (' + fmtNum(t30.appealsAccepted) + ' accepted)</span>' +
            '</div>' +
            '<div class="bars">' + bars + '</div>' +
            '<p class="muted small" style="margin:8px 0 0">Chats per day, last 14 days</p>' +
          '</div>' +
          '<div class="panel">' +
            '<div class="panel-head"><h2>Open reports</h2>' + (ov.openReports > 5 ? '<button type="button" class="btn small" data-goto="reports">View all ' + ov.openReports + '</button>' : '') + '</div>' +
            (recent ? '<div class="table-wrap"><table><thead><tr><th>Report</th><th>Reason</th><th>Transcript</th><th>When</th><th></th></tr></thead><tbody>' + recent + '</tbody></table></div>' : '<p class="empty">No open reports. 🎉</p>') +
          '</div>' +
        '</div>' +
        '<div>' +
          '<div class="panel"><h2>Recent activity</h2><ul class="events">' + events + '</ul></div>' +
          '<div class="panel"><h2>Open appeals</h2>' + (appeals ? '<ul class="events">' + appeals + '</ul>' : '<p class="empty">No open appeals.</p>') + '</div>' +
        '</div>' +
      '</div>';

    function card(v, label, cls) {
      return '<div class="stat-card ' + (cls || '') + '"><b>' + fmtNum(v) + '</b><span>' + esc(label) + '</span></div>';
    }
  }

  /* ================= views & navigation ================= */
  function activate(view) {
    if (!VIEW_META[view]) view = 'dashboard';
    state.view = view;
    $$('#side-nav button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-view') === view); });
    $$('.views .view').forEach(function (sec) { sec.hidden = sec.id !== 'view-' + view; });
    $('#view-title').textContent = VIEW_META[view][0];
    $('#view-sub').textContent = VIEW_META[view][1];
    window.scrollTo({ top: 0 });
    loadView(view);
  }

  function loadView(view) {
    if (view === 'dashboard') { refreshOverview(); return; }
    if (view === 'reports') { loadReports(); return; }
    if (view === 'bans') { loadBans(); return; }
    if (view === 'filter' || view === 'ads' || view === 'settings') {
      if (state.settings) renderSettingsView(view);
      else loadSettings().then(function () { renderSettingsView(view); });
    }
  }

  function loadSettings() {
    return api('/api/admin/settings').then(function (d) { state.settings = d.settings; return d.settings; });
  }

  function renderSettingsView(view) {
    if (view === 'filter') renderFilter();
    else if (view === 'ads') renderAds();
    else if (view === 'settings') renderSiteSettings();
  }

  /* ================= reports ================= */
  function loadReports(silent) {
    return api('/api/admin/reports?status=' + encodeURIComponent(state.reportFilter)).then(function (d) {
      state.reports = d.reports || [];
      renderReports();
    }).catch(function (err) { if (!silent) toast(err.message, true); });
  }

  function transcriptHtml(messages) {
    if (!messages || !messages.length) return '<div class="t-empty">No messages were in this chat.</div>';
    return messages.map(function (m) {
      // A is always the reporter (or the other person in an auto report); B is always the reported browser.
      var who = m.who === 'a' ? 'A' : 'B';
      var title = m.who === 'a' ? 'Reporter / other person in this chat' : 'Reported browser';
      return '<div class="t-line ' + (m.who === 'a' ? 'a' : 'b') + '"><span class="who" title="' + title + '">' + who + '</span>' +
        '<span class="txt">' + esc(m.text) + '</span>' +
        (m.blocked ? '<span class="tag warn">blocked</span>' : '') +
        '<time>' + clock(m.at) + '</time></div>';
    }).join('');
  }

  function renderReports() {
    var list = state.reports;
    var html =
      '<div class="panel-head">' +
        '<div class="filters">' +
          '<button type="button" data-rfilter="open" class="' + (state.reportFilter === 'open' ? 'on' : '') + '">Open</button>' +
          '<button type="button" data-rfilter="all" class="' + (state.reportFilter === 'all' ? 'on' : '') + '">All</button>' +
        '</div>' +
        '<span class="muted small">Newest first · auto-refreshes every few seconds</span>' +
      '</div>';

    if (!list.length) {
      html += '<div class="panel"><p class="empty">No ' + (state.reportFilter === 'open' ? 'open ' : '') + 'reports right now.</p></div>';
    } else {
      html += '<div class="report-list">' + list.map(function (r) {
        var statusCls = r.status === 'open' ? 'open' : (r.status === 'dismissed' ? '' : 'ok');
        var head = '<div class="report-head">' +
          '<span class="id">' + esc(r.id) + '</span>' +
          '<span class="tag ' + statusCls + '">' + esc(r.status) + '</span>' +
          '<span class="tag blue">' + esc(REASON_LABELS[r.reason] || r.reason) + '</span>' +
          (r.auto ? '<span class="tag warn">auto · threat</span>' : '') +
          (r.strikeCount ? '<span class="tag warn">' + r.strikeCount + ' strike' + (r.strikeCount > 1 ? 's' : '') + ' in 30d</span>' : '') +
          '<time title="' + esc(fmtDate(r.createdAt)) + '">' + timeAgo(r.createdAt) + '</time>' +
        '</div>';
        var info = '<p class="muted small" style="margin:0 0 8px">Reported browser: <span class="hash">' + esc(shortHash(r.reportedHash)) + '</span>' +
          (r.reporterHash ? ' · Reporter: <span class="hash">' + esc(shortHash(r.reporterHash)) + '</span>' : '') + '</p>';
        var body = '<div class="transcript">' + transcriptHtml(r.messages) + '</div>' +
          '<p class="report-note" style="margin:-6px 0 10px">A = ' + (r.auto ? 'other person in the chat' : 'reporter') + ' · B = reported browser (the side a ban applies to)</p>';
        var actions = '';
        if (r.status === 'open') {
          actions = '<div class="report-actions">' +
            '<input type="text" data-role="note" maxlength="300" placeholder="Optional note (shown in activity log)" aria-label="Note">' +
            '<select data-role="hours" aria-label="Ban length">' +
              '<option value="1">Ban 1 hour</option><option value="6">Ban 6 hours</option><option value="24" selected>Ban 24 hours</option>' +
              '<option value="72">Ban 3 days</option><option value="168">Ban 7 days</option><option value="720">Ban 30 days</option><option value="0">Ban permanently</option>' +
            '</select>' +
            '<button type="button" class="btn small danger" data-act="ban">Ban browser</button>' +
            '<button type="button" class="btn small warn" data-act="warn">Send warning</button>' +
            '<button type="button" class="btn small" data-act="dismiss">Dismiss</button>' +
          '</div>';
        } else {
          actions = '<p class="report-note">Handled: <b>' + esc(r.action || '—') + '</b> · ' + esc(fmtDate(r.resolvedAt)) + (r.note ? ' · Note: ' + esc(r.note) : '') + '</p>';
        }
        return '<article class="report-card" data-id="' + esc(r.id) + '">' + head + info + body + actions + '</article>';
      }).join('') + '</div>';
    }
    $('#view-reports').innerHTML = html;
  }

  function onReportClick(ev) {
    var rfilter = ev.target.closest('[data-rfilter]');
    if (rfilter) {
      state.reportFilter = rfilter.getAttribute('data-rfilter');
      loadReports();
      return;
    }
    var btn = ev.target.closest('[data-act]');
    if (!btn) return;
    var card = btn.closest('.report-card');
    if (!card) return;
    var id = card.getAttribute('data-id');
    var action = btn.getAttribute('data-act');
    var noteEl = card.querySelector('[data-role="note"]');
    var hoursEl = card.querySelector('[data-role="hours"]');
    var body = { action: action, note: noteEl ? noteEl.value.trim() : '' };
    if (action === 'ban') {
      body.hours = Number(hoursEl ? hoursEl.value : 24);
      var label = hoursEl ? hoursEl.options[hoursEl.selectedIndex].text : 'ban';
      if (!window.confirm('Confirm: ' + label.toLowerCase() + ' for the reported browser?')) return;
    }
    if (action === 'dismiss' && !window.confirm('Dismiss this report without any action?')) return;
    var allBtns = card.querySelectorAll('button');
    allBtns.forEach(function (b) { b.disabled = true; });
    api('/api/admin/reports/' + encodeURIComponent(id) + '/action', { method: 'POST', body: body }).then(function () {
      toast(action === 'ban' ? 'Ban applied. The browser was removed from chat.' : action === 'warn' ? 'Warning added.' : 'Report dismissed.');
      loadReports(true); refreshOverview(true);
    }).catch(function (err) {
      toast(err.message, true);
      allBtns.forEach(function (b) { b.disabled = false; });
    });
  }

  /* ================= bans & appeals ================= */
  function loadBans(silent) {
    return Promise.all([
      api('/api/admin/bans?show=' + encodeURIComponent(state.banFilter)),
      api('/api/admin/appeals')
    ]).then(function (res) {
      state.bans = res[0].bans || [];
      state.appeals = res[1].appeals || [];
      renderBans();
    }).catch(function (err) { if (!silent) toast(err.message, true); });
  }

  function renderBans() {
    var bans = state.bans;
    var banRows = bans.map(function (b) {
      var until = b.until === null ? 'Permanent' : (b.until <= Date.now() ? 'Expired ' + fmtDate(b.until) : fmtDate(b.until));
      var cls = b.state === 'active' ? 'open' : (b.state === 'expired' ? '' : 'ok');
      return '<tr>' +
        '<td><b>' + esc(b.id) + '</b></td>' +
        '<td><span class="tag ' + cls + '">' + esc(b.state) + '</span></td>' +
        '<td>' + esc(b.reason) + '</td>' +
        '<td>' + esc(b.createdBy) + '<br><span class="muted small">' + fmtDate(b.createdAt) + '</span></td>' +
        '<td>' + esc(until) + '</td>' +
        '<td><span class="hash" title="' + esc(b.deviceHash) + '">' + esc(shortHash(b.deviceHash)) + '</span></td>' +
        '<td>' + (b.state === 'active' ? '<button type="button" class="btn small ok" data-lift="' + esc(b.id) + '">Lift ban</button>' : (b.liftedAt ? '<span class="muted small">by ' + esc(b.liftedBy || '') + '</span>' : '')) + '</td>' +
      '</tr>';
    }).join('');

    var appeals = state.appeals.map(function (a) {
      var cls = a.status === 'open' ? 'open' : (a.status === 'accepted' ? 'ok' : '');
      var actions = a.status === 'open'
        ? '<div class="report-actions">' +
            '<button type="button" class="btn small ok" data-appeal="' + esc(a.id) + '" data-accept="1">Accept &amp; lift the ban</button>' +
            '<button type="button" class="btn small danger" data-appeal="' + esc(a.id) + '" data-accept="0">Reject</button>' +
          '</div>'
        : '<p class="report-note">Decided: <b>' + esc(a.status) + '</b> · ' + esc(fmtDate(a.decidedAt)) + '</p>';
      return '<div class="appeal-card" data-appeal-card="' + esc(a.id) + '">' +
        '<div class="report-head"><span class="id">' + esc(a.id) + '</span><span class="tag ' + cls + '">' + esc(a.status) + '</span>' +
        '<span class="tag blue">Ban ' + esc(a.banId) + '</span><time title="' + esc(fmtDate(a.createdAt)) + '">' + timeAgo(a.createdAt) + '</time></div>' +
        '<p>' + esc(a.text) + '</p>' + actions + '</div>';
    }).join('');

    $('#view-bans').innerHTML =
      '<div class="panel">' +
        '<div class="panel-head"><h2>Appeals</h2><span class="muted small">Accepting lifts the ban immediately</span></div>' +
        (appeals || '<p class="empty">No appeals yet.</p>') +
      '</div>' +
      '<div class="panel">' +
        '<div class="panel-head"><h2>Bans</h2>' +
          '<div class="filters">' +
            '<button type="button" data-bfilter="all" class="' + (state.banFilter === 'all' ? 'on' : '') + '">All</button>' +
            '<button type="button" data-bfilter="active" class="' + (state.banFilter === 'active' ? 'on' : '') + '">Active</button>' +
          '</div>' +
        '</div>' +
        (banRows
          ? '<div class="table-wrap"><table><thead><tr><th>Ban ID</th><th>State</th><th>Reason</th><th>Created</th><th>Ends</th><th>Browser</th><th></th></tr></thead><tbody>' + banRows + '</tbody></table></div>'
          : '<p class="empty">No bans to show.</p>') +
      '</div>';
  }

  function onBansClick(ev) {
    var bfilter = ev.target.closest('[data-bfilter]');
    if (bfilter) { state.banFilter = bfilter.getAttribute('data-bfilter'); loadBans(); return; }
    var lift = ev.target.closest('[data-lift]');
    if (lift) {
      var id = lift.getAttribute('data-lift');
      if (!window.confirm('Lift ban ' + id + '?')) return;
      lift.disabled = true;
      api('/api/admin/bans/' + encodeURIComponent(id) + '/lift', { method: 'POST' }).then(function () {
        toast('Ban ' + id + ' lifted.');
        loadBans(true); refreshOverview(true);
      }).catch(function (err) { toast(err.message, true); lift.disabled = false; });
      return;
    }
    var ap = ev.target.closest('[data-appeal]');
    if (ap) {
      var aid = ap.getAttribute('data-appeal');
      var accept = ap.getAttribute('data-accept') === '1';
      if (!window.confirm(accept ? 'Accept this appeal and lift the ban?' : 'Reject this appeal?')) return;
      $$('[data-appeal="' + aid + '"]').forEach(function (b) { b.disabled = true; });
      api('/api/admin/appeals/' + encodeURIComponent(aid) + '/decide', { method: 'POST', body: { accept: accept } }).then(function () {
        toast(accept ? 'Appeal accepted — ban lifted.' : 'Appeal rejected.');
        loadBans(true); refreshOverview(true);
      }).catch(function (err) { toast(err.message, true); loadBans(true); });
    }
  }

  /* ================= forms: filter / ads / settings ================= */
  function saveSettings(patch, okMsg, after) {
    return api('/api/admin/settings', { method: 'POST', body: patch }).then(function (d) {
      state.settings = d.settings;
      toast(okMsg || 'Saved.');
      if (after) after(d.settings);
    }).catch(function (err) { toast(err.message, true); });
  }

  function renderFilter() {
    var f = state.settings.filter;
    var switches = [
      ['blockLinks', 'Links & social IDs', 'Blocks URLs, domains, @handles and social-platform + contact-intent messages.'],
      ['blockPhones', 'Phone numbers', 'Blocks BD mobile numbers in Bangla digits and with spaces or dots, plus any 10+ digit run.'],
      ['blockEmails', 'Email addresses', 'Blocks plain emails and "name at gmail dot com" style attempts.'],
      ['blockWords', 'Offensive words', 'Slurs, sexual words and insults in Bangla, Banglish and English, including leet speak.'],
      ['blockThreats', 'Threats of violence', 'Ends the chat immediately and saves the transcript for review.'],
      ['blockSpam', 'Spam patterns', 'Repeated characters and walls of ALL-CAPS text.']
    ].map(function (x) {
      return '<label class="switch"><input type="checkbox" data-f="' + x[0] + '"' + (f[x[0]] ? ' checked' : '') + '><span><b>' + x[1] + '</b><small>' + x[2] + '</small></span></label>';
    }).join('');

    $('#view-filter').innerHTML =
      '<form id="filter-form" class="panel" autocomplete="off">' +
        '<h2>What the filter stops</h2>' +
        '<p class="hint">Every blocked message is checked before delivery. A blocked message also counts as a strike for 30 days.</p>' +
        '<div class="switch-row">' + switches + '</div>' +
        '<h2 style="margin-top:18px">Automatic action</h2>' +
        '<div class="f-grid">' +
          '<label class="field"><span>Strikes before an automatic ban</span><input type="number" min="1" max="10" data-f="strikesBeforeBan" value="' + esc(f.strikesBeforeBan) + '"><small>Warnings 1..N−1, ban at N within 30 days (default 3).</small></label>' +
          '<label class="field"><span>Automatic ban length (hours)</span><input type="number" min="1" max="8760" data-f="banHours" value="' + esc(f.banHours) + '"><small>Default 24 hours. Admins can ban longer from Reports.</small></label>' +
          '<label class="field"><span>Auto-suspend after N different reporters in 24h</span><input type="number" min="0" max="20" data-f="autoBanReports" value="' + esc(f.autoBanReports) + '"><small>0 turns this off. Suspension lasts 24 hours until an admin reviews.</small></label>' +
        '</div>' +
        '<h2 style="margin-top:18px">Custom word lists</h2>' +
        '<div class="f-grid">' +
          '<label class="field full"><span>Extra blocked words <small>(comma separated — Bangla or Banglish/English)</small></span><textarea data-f="extraWords" rows="3">' + esc(f.extraWords) + '</textarea></label>' +
          '<label class="field full"><span>Allow list <small>(words never blocked: comma separated)</small></span><textarea data-f="allowedWords" rows="3">' + esc(f.allowedWords) + '</textarea></label>' +
        '</div>' +
        '<div class="form-actions"><button type="submit" class="btn primary">Save filter rules</button><span class="saved-note" id="filter-saved"></span></div>' +
      '</form>';

    $('#filter-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var form = ev.currentTarget;
      var patch = { filter: {} };
      ['blockLinks', 'blockPhones', 'blockEmails', 'blockWords', 'blockThreats', 'blockSpam'].forEach(function (k) {
        var el = form.querySelector('[data-f="' + k + '"]');
        patch.filter[k] = !!(el && el.checked);
      });
      ['strikesBeforeBan', 'banHours', 'autoBanReports'].forEach(function (k) {
        var el = form.querySelector('[data-f="' + k + '"]');
        patch.filter[k] = Number(el.value);
      });
      patch.filter.extraWords = form.querySelector('[data-f="extraWords"]').value;
      patch.filter.allowedWords = form.querySelector('[data-f="allowedWords"]').value;
      var btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      saveSettings(patch, 'Filter rules saved.').then(function () { btn.disabled = false; });
    });
  }

  function renderAds() {
    var a = state.settings.ads;
    var g = a.adsense || {};
    function field(label, key, hint, kind) {
      var val = esc(a[key] == null ? '' : a[key]);
      return '<label class="field"><span>' + label + (hint ? ' <small>' + hint + '</small>' : '') + '</span>' +
        '<input type="' + (kind || 'text') + '" data-ad="' + key + '" value="' + val + '"></label>';
    }
    $('#view-ads').innerHTML =
      '<form id="adsense-form" class="panel" autocomplete="off">' +
        '<h2>Google AdSense</h2>' +
        '<p class="hint">Google AdSense shows on the <b>home page</b> (one autorelaxed unit at the bottom of the content) and on the <b>guide pages</b> (one in-article unit at the end of each guide). Ads never appear inside a chat, the 18+ gate or this admin panel. Publisher ID: <code>' + esc(g.client || '') + '</code> · <code>ads.txt</code> is served at <code>/ads.txt</code>.</p>' +
        '<label class="switch" style="margin-bottom:10px"><input type="checkbox" data-as="enabled"' + (g.enabled ? ' checked' : '') + '><span><b>Turn Google AdSense on</b><small>Ads only fill after Google approves the site; while a unit is new or unfilled the space may stay empty.</small></span></label>' +
        '<div class="switch-row" style="margin-bottom:12px">' +
          '<label class="switch"><input type="checkbox" data-as="home"' + (g.home ? ' checked' : '') + '><span><b>Home page ad</b><small>Autorelaxed / multiplex unit below the home page content.</small></span></label>' +
          '<label class="switch"><input type="checkbox" data-as="pages"' + (g.pages ? ' checked' : '') + '><span><b>Guide page ads</b><small>In-article unit on About, Safety, Privacy, Terms, Help, Updates and Transparency.</small></span></label>' +
        '</div>' +
        '<div class="f-grid">' +
          '<label class="field"><span>In-article slot ID <small>(guide pages)</small></span><input type="text" inputmode="numeric" data-as="inArticleSlot" value="' + esc(g.inArticleSlot || '') + '"></label>' +
          '<label class="field"><span>Multiplex / autorelaxed slot ID <small>(home page)</small></span><input type="text" inputmode="numeric" data-as="multiplexSlot" value="' + esc(g.multiplexSlot || '') + '"></label>' +
        '</div>' +
        '<div class="form-actions"><button type="submit" class="btn primary">Save AdSense settings</button><span class="saved-note" id="adsense-saved"></span></div>' +
      '</form>' +
      '<form id="ads-form" class="panel" autocomplete="off">' +
        '<h2>Home page sponsor card (optional)</h2>' +
        '<p class="hint">Your own sponsor card. It is shown on the home page only, clearly marked as sponsored, and never inside a chat. Leave title and text empty to hide the card, or switch it off if you only want AdSense.</p>' +
        '<label class="switch" style="margin-bottom:14px"><input type="checkbox" data-ad="enabled"' + (a.enabled ? ' checked' : '') + '><span><b>Show the sponsor card on the home page</b><small>Visitors see it in their own language (Bangla or English).</small></span></label>' +
        '<div class="f-grid">' +
          field('Badge (EN)', 'badgeEn', 'e.g. Sponsored') +
          field('Badge (BN)', 'badgeBn', 'যেমন স্পন্সরড') +
          field('Title (EN)', 'titleEn') +
          field('Title (BN)', 'titleBn') +
          '<label class="field full"><span>Text (EN)</span><textarea data-ad="textEn" rows="2">' + esc(a.textEn) + '</textarea></label>' +
          '<label class="field full"><span>Text (BN)</span><textarea data-ad="textBn" rows="2">' + esc(a.textBn) + '</textarea></label>' +
          field('Button label (EN)', 'ctaEn', 'e.g. Learn more') +
          field('Button label (BN)', 'ctaBn', 'যেমন বিস্তারিত') +
          field('Link URL', 'url', 'https://… (must start with http:// or https://)', 'url') +
          field('Image URL (optional)', 'image', 'https://… — loaded from the sponsor\'s address', 'url') +
        '</div>' +
        '<div class="form-actions"><button type="submit" class="btn primary">Save sponsor card</button><span class="saved-note" id="ads-saved"></span></div>' +
      '</form>';

    $('#adsense-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var form = ev.currentTarget;
      var adsense = {
        enabled: !!form.querySelector('[data-as="enabled"]').checked,
        home: !!form.querySelector('[data-as="home"]').checked,
        pages: !!form.querySelector('[data-as="pages"]').checked,
        inArticleSlot: form.querySelector('[data-as="inArticleSlot"]').value.trim(),
        multiplexSlot: form.querySelector('[data-as="multiplexSlot"]').value.trim()
      };
      if (!/^\d{6,20}$/.test(adsense.inArticleSlot)) { toast('In-article slot must be a number (6 to 20 digits).', true); return; }
      if (!/^\d{6,20}$/.test(adsense.multiplexSlot)) { toast('Multiplex slot must be a number (6 to 20 digits).', true); return; }
      var btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      saveSettings({ ads: { adsense: adsense } }, 'AdSense settings saved.').then(function () { btn.disabled = false; });
    });

    $('#ads-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var form = ev.currentTarget;
      var ads = { enabled: !!form.querySelector('[data-ad="enabled"]').checked };
      ['badgeEn', 'badgeBn', 'titleEn', 'titleBn', 'textEn', 'textBn', 'ctaEn', 'ctaBn', 'url', 'image'].forEach(function (k) {
        ads[k] = form.querySelector('[data-ad="' + k + '"]').value.trim();
      });
      var btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      saveSettings({ ads: ads }, 'Sponsor card saved.').then(function () { btn.disabled = false; });
    });
  }

  function renderSiteSettings() {
    var s = state.settings;
    $('#view-settings').innerHTML =
      '<form id="site-form" class="panel" autocomplete="off">' +
        '<h2>Notice bar</h2>' +
        '<p class="hint">Shown at the very top of the site in the visitor\'s language. Leave both empty to hide it.</p>' +
        '<div class="f-grid">' +
          '<label class="field"><span>Notice (EN)</span><input type="text" maxlength="300" data-s="noticeEn" value="' + esc(s.noticeEn) + '"></label>' +
          '<label class="field"><span>Notice (BN)</span><input type="text" maxlength="300" data-s="noticeBn" value="' + esc(s.noticeBn) + '"></label>' +
        '</div>' +
        '<h2 style="margin-top:18px">Maintenance mode</h2>' +
        '<label class="switch" style="margin-bottom:12px"><input type="checkbox" data-s="maintenance"' + (s.maintenance ? ' checked' : '') + '><span><b>Close the site for maintenance</b><small>Ends all open chats, stops new ones, and shows the message below to visitors.</small></span></label>' +
        '<div class="f-grid">' +
          '<label class="field"><span>Message (EN)</span><textarea data-s="maintenanceEn" rows="2">' + esc(s.maintenanceEn) + '</textarea></label>' +
          '<label class="field"><span>Message (BN)</span><textarea data-s="maintenanceBn" rows="2">' + esc(s.maintenanceBn) + '</textarea></label>' +
        '</div>' +
        '<h2 style="margin-top:18px">Chat limits</h2>' +
        '<div class="f-grid">' +
          '<label class="field"><span>Maximum message length (characters)</span><input type="number" min="100" max="2000" data-s="maxMsgLength" value="' + esc(s.limits.maxMsgLength) + '"></label>' +
          '<label class="field"><span>Interest fallback wait (seconds)</span><input type="number" min="1" max="30" data-s="queueFallbackSec" value="' + esc(Math.round(s.limits.queueFallbackMs / 1000)) + '"><small>If nobody shares the picked interests by then, match anyone.</small></label>' +
          '<label class="field"><span>Reconnect grace time (seconds)</span><input type="number" min="10" max="300" data-s="reconnectGraceSec" value="' + esc(Math.round(s.limits.reconnectGraceMs / 1000)) + '"><small>How long a chat waits after a refresh or dropped signal.</small></label>' +
        '</div>' +
        '<div class="form-actions"><button type="submit" class="btn primary">Save site settings</button><span class="saved-note" id="site-saved"></span></div>' +
      '</form>' +
      '<div class="panel"><h2>How to change the admin password</h2>' +
        '<p class="hint" style="margin:0">The admin password is not stored in this panel. Set the environment variables <code>ADMIN_PASSWORD</code> and <code>APP_SECRET</code> on your host and restart the server. Sessions expire after 12 hours.</p>' +
      '</div>';

    $('#site-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var form = ev.currentTarget;
      var patch = {
        noticeEn: form.querySelector('[data-s="noticeEn"]').value,
        noticeBn: form.querySelector('[data-s="noticeBn"]').value,
        maintenance: !!form.querySelector('[data-s="maintenance"]').checked,
        maintenanceEn: form.querySelector('[data-s="maintenanceEn"]').value,
        maintenanceBn: form.querySelector('[data-s="maintenanceBn"]').value,
        limits: {
          maxMsgLength: Number(form.querySelector('[data-s="maxMsgLength"]').value),
          queueFallbackMs: Number(form.querySelector('[data-s="queueFallbackSec"]').value) * 1000,
          reconnectGraceMs: Number(form.querySelector('[data-s="reconnectGraceSec"]').value) * 1000
        }
      };
      var btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      saveSettings(patch, 'Site settings saved.').then(function () { btn.disabled = false; });
    });
  }

  /* ================= wiring ================= */
  function wire() {
    $('#login-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var msg = $('#login-msg');
      var btn = ev.currentTarget.querySelector('button[type="submit"]');
      msg.textContent = '';
      btn.disabled = true;
      fetch('/api/admin/login', {
        method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: $('#login-pass').value })
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          btn.disabled = false;
          if (x.ok && x.j.ok) { $('#login-pass').value = ''; boot(); }
          else { msg.textContent = (x.j && x.j.error) || 'Sign in failed.'; }
        }).catch(function () { btn.disabled = false; msg.textContent = 'Network error. Try again.'; });
    });

    $('#side-nav').addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-view]');
      if (b) activate(b.getAttribute('data-view'));
    });

    $('#btn-logout').addEventListener('click', function () {
      api('/api/admin/logout', { method: 'POST' }).catch(function () { /* ignore */ }).then(showLogin);
    });

    $('#btn-refresh').addEventListener('click', function () {
      refreshOverview();
      loadView(state.view);
      toast('Refreshed.');
    });

    $('#view-dashboard').addEventListener('click', function (ev) {
      if (ev.target.closest('[data-review]') || ev.target.closest('[data-goto="reports"]')) {
        state.reportFilter = 'open';
        activate('reports');
      }
    });
    $('#view-reports').addEventListener('click', onReportClick);
    $('#view-bans').addEventListener('click', onBansClick);
  }

  function init() {
    wire();
    api('/api/admin/session').then(function (s) {
      if (s.authed) boot(); else showLogin();
    }).catch(showLogin);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

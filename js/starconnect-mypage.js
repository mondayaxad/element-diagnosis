// js/starconnect-mypage.js — 星縁スターコネクト：マイページ（/mypage）を、スターコネクトの「私の記録」として表示する。
//   ・旗（/api/public-config の starconnectEnabled）が true の時だけ動く。false なら今のマイページのまま（mypage.html は何も変えない）。
//   ・中身（記録・購入・納品・ゲスト引き継ぎ・ログイン方法）は、今のマイページが作った HTML をそのまま置く。決済と記録の処理は変えない。
//   ・上の見出し（星縁）と下のメニュー（私のページ／私の記録／つながり／ショップ）は、承認済みの画面（seien.html・assets/seien/seien.css）と同じ形。
//     私のページ・つながり・ショップ・設定は /seien（js/seien-app.js を本人のデータで動かす）。
//   ・届いた・購入した相性解析レポートの一覧も、ここに出す（/api/starconnect?op=pair-list）。
//   ・GA4 などへ名前・本文・相手の ID を送らない（ページの種類だけ）。
(function () {
  'use strict';
  var CFG = window.__ED_PUBLIC_CONFIG__ || null;
  var SEIEN = '/seien';

  function enabled() { return !!(CFG && CFG.starconnectEnabled === true); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function track(name) { try { if (typeof window.trackEvent === 'function') window.trackEvent(name, {}); } catch (e) { /* 計測できなくても続ける */ } }

  var CTX = { token: null, root: null };
  async function api(op, body) {
    var tok = CTX.token ? await CTX.token() : null;
    if (!tok) return { status: 401, j: { error: 'login_required' } };
    try {
      var res = await fetch('/api/starconnect?op=' + op, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify(body || {}) });
      var j = null; try { j = await res.json(); } catch (e) { j = null; }
      return { status: res.status, j: j || {} };
    } catch (e) { return { status: 0, j: { error: 'network' } }; }
  }

  // ---------- アイコン（seien-app と同じ線画） ----------
  function svg(d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }
  var I = {
    user: svg('<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>'),
    book: svg('<path d="M4 5.5A2 2 0 0 1 6 3.5h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 20.5V5.5"/>'),
    users: svg('<circle cx="9" cy="8.5" r="3.3"/><path d="M3 19.5a6 6 0 0 1 12 0"/><circle cx="16.5" cy="9" r="2.6"/><path d="M16.5 14a5 5 0 0 1 4.5 5"/>'),
    bag: svg('<path d="M5 8h14l-1.2 11.5a1.5 1.5 0 0 1-1.5 1.5H7.7a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>'),
    bell: svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
    gear: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/>'),
  };

  // 見た目：assets/seien/seien.css の .appbar・.tabbar と同じ寸法と色（マイページ本体の見た目には触れないよう、sc- の名前の中だけ）
  var STYLE = '.sc-appbar{position:sticky;top:0;z-index:40;display:flex;align-items:center;gap:6px;margin:0 0 14px;padding:10px 12px 10px 18px;background:rgba(11,20,28,.86);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-bottom:1px solid rgba(255,255,255,.08)}' +
    '.sc-brand{font-family:"Shippori Mincho","Noto Serif JP",serif;font-size:23px;font-weight:600;letter-spacing:.22em;text-decoration:none;color:#dfe6ec}.sc-sp{flex:1}' +
    '.sc-ib{position:relative;width:40px;height:40px;display:inline-grid;place-items:center;border-radius:50%;color:#aab7c2;text-decoration:none}.sc-ib svg{width:22px;height:22px}' +
    '.sc-title{margin:0 0 12px;font-family:"Shippori Mincho","Noto Serif JP",serif;font-size:20px;font-weight:600;letter-spacing:.08em}' +
    '.sc-tabbar{position:fixed;left:0;right:0;bottom:0;z-index:40;background:rgba(11,20,28,.94);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-top:1px solid rgba(255,255,255,.08);padding-bottom:env(safe-area-inset-bottom)}' +
    '.sc-tabbar .in{max-width:560px;margin:0 auto;display:flex}.sc-tabbar a{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;padding:9px 0 8px;color:#8b98a4;text-decoration:none;font-size:11px;letter-spacing:.04em}' +
    '.sc-tabbar a svg{width:22px;height:22px}.sc-tabbar a.on{color:#dfe6ec}.sc-tabbar a.on span{font-weight:600}' +
    '.sc-pad{height:calc(72px + env(safe-area-inset-bottom))}' +
    '.sc-person{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:10px 0;border-top:1px solid rgba(255,255,255,.08)}.sc-person:first-child{border-top:0}' +
    '.sc-person b{overflow-wrap:anywhere}.sc-muted{opacity:.75;font-size:13px}.sc-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.sc-btn-s{padding:6px 10px;font-size:13px}';

  function appbarHtml() {
    return '<header class="sc-appbar"><a class="sc-brand" href="' + SEIEN + '#/me">星縁</a><span class="sc-sp"></span>' +
      '<a class="sc-ib" href="' + SEIEN + '#/connect/friends" aria-label="お知らせ">' + I.bell + '</a>' +
      '<a class="sc-ib" href="' + SEIEN + '#/shop" aria-label="ショップ">' + I.bag + '</a>' +
      '<a class="sc-ib" href="' + SEIEN + '#/settings" aria-label="設定">' + I.gear + '</a></header>';
  }
  function tabbarHtml() {
    var tabs = [[SEIEN + '#/me', '私のページ', I.user, ''], ['/mypage', '私の記録', I.book, 'on'], [SEIEN + '#/connect', 'つながり', I.users, ''], [SEIEN + '#/shop', 'ショップ', I.bag, '']];
    return '<nav class="sc-tabbar" aria-label="メニュー"><div class="in">' + tabs.map(function (t) {
      return '<a href="' + t[0] + '"' + (t[3] ? ' class="on" aria-current="page"' : '') + '>' + t[2] + '<span>' + t[1] + '</span></a>';
    }).join('') + '</div></nav><div class="sc-pad" aria-hidden="true"></div>';
  }
  // parts：mypage.html が今と同じ関数で作った HTML（並びも今のまま）
  function shell(parts) {
    var P = parts || {};
    // 記録がある時は、今のマイページの見出し（MY ARCHIVE・あなたの記録）がそのまま題になる
    return '<style>' + STYLE + '</style>' + appbarHtml() + (P.top || '') + (P.archive ? '' : '<h1 class="sc-title">私の記録</h1>') +
      (P.notes || '') + (P.archive || '') + (P.latest || '') + (P.collection || '') + (P.records || '') +
      '<div id="sc-pair-records"></div>' + (P.traveler || '') + (P.rediag || '') + (P.account || '') + (P.sheet || '') + tabbarHtml();
  }

  function setHtml(id, h) { var el = document.getElementById(id); if (el) el.innerHTML = h; }
  async function loadPairList() {
    var r = await api('pair-list');
    var reps = (r.status === 200 && r.j.reports) || [];
    setHtml('sc-pair-records', '<section class="mp-sec"><div class="mp-sec-head"><span class="mp-sec-en">PAIR REPORTS</span><span class="mp-sec-ja">相性解析レポート</span></div>' +
      (reps.length ? reps.map(function (x) {
        return '<div class="sc-person"><div><b>' + esc(x.otherName) + 'さんとの相性解析</b><br><span class="sc-muted">' + esc(x.paidOn || '') + (x.perspective === 'subject' ? '・届いたレポート（無料）' : '・購入したレポート') + '</span></div><div class="sc-row"><a class="mp-btn sc-btn-s" href="/seien.html#/realpair/' + esc(x.orderId) + '">読む</a>' +
          (x.perspective === 'subject' ? '<button type="button" class="mp-btn sc-btn-s" data-sc-refuse="' + esc(x.orderId) + '">受け取らない</button>' : '') + '</div></div>';
      }).join('') : '<p class="mp-rediag-note">まだありません。相手のページ（つながり）から購入できます。</p>') + '</section>');
  }

  function wire(root) {
    root.addEventListener('click', async function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-sc-refuse]') : null;
      if (!t) return;
      e.preventDefault();
      if (!window.confirm('このレポートを受け取らないようにしますか？ 相手には知らせません。')) return;
      t.disabled = true;
      var r = await api('pair-refuse', { orderId: t.getAttribute('data-sc-refuse') }); if (r.status === 200) loadPairList(); else t.disabled = false;
    });
  }

  // スターコネクトの画面からログインに来た人：登録の手続き（同意など）が済んで、ここが描かれた後に元の画面へ戻す
  function returnToSeien() {
    var flag = '', h = '';
    try { flag = sessionStorage.getItem('seien_return') || ''; h = sessionStorage.getItem('seien_return_hash') || ''; } catch (e) { return false; }
    if (flag !== '1') return false;
    try { sessionStorage.removeItem('seien_return'); sessionStorage.removeItem('seien_return_hash'); } catch (e) { /* 続ける */ }
    location.replace(SEIEN + (/^#\/[\w\/%\-.:]*$/.test(h) ? h : '#/me'));
    return true;
  }

  // mypage.html から：描画した後に呼ぶ
  function start(root, ctx) {
    CTX.root = root; CTX.token = ctx && ctx.token;
    if (returnToSeien()) return;
    var tl = document.querySelector('.wrap > .top-link'); if (tl) tl.style.display = 'none';   // 上の見出し（星縁）があるので、TOPへの小さなリンクは出さない
    if (!root.__scWired) { root.__scWired = true; wire(root); }
    track('starconnect_page_records');
    loadPairList();
  }

  window.StarConnect = { enabled: enabled, shell: shell, start: start };
})();

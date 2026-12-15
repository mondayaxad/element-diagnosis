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

  var CTX = { token: null, root: null, showAll: false, accOpen: false };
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
  var STYLE = '.sc-appbar{position:sticky;top:0;z-index:40;display:flex;align-items:center;gap:6px;margin:0 -20px 14px;padding:10px 12px 10px 18px;background:rgba(10,15,21,.86);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-bottom:1px solid rgba(214,224,232,.13)}' +
    '.sc-brand{font-family:"Cormorant Garamond","Noto Serif JP",serif;font-size:23px;font-weight:600;letter-spacing:.22em;text-decoration:none;color:#d9e1e7}.sc-sp{flex:1}' +
    '.sc-ib{position:relative;width:40px;height:40px;display:inline-grid;place-items:center;border-radius:50%;color:#a9b5be;text-decoration:none}.sc-ib svg{width:22px;height:22px}' +
    '.sc-title{margin:0 0 12px;font-family:"Cormorant Garamond","Noto Serif JP",serif;font-size:22px;font-weight:600;letter-spacing:.08em}' +
    '.sc-tabbar{position:fixed;left:0;right:0;bottom:0;z-index:40;background:rgba(10,15,21,.94);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-top:1px solid rgba(214,224,232,.13);padding-bottom:env(safe-area-inset-bottom)}' +
    '.sc-tabbar .in{max-width:560px;margin:0 auto;display:flex}.sc-tabbar a{position:relative;flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;padding:9px 0 8px;color:#72818d;text-decoration:none;font-size:11px;letter-spacing:.04em}' +
    '.sc-tabbar a svg{width:22px;height:22px}.sc-tabbar a.on{color:#e8edf1}.sc-tabbar a.on span{font-weight:600}.sc-tabbar a.on::before{content:"";position:absolute;top:-1px;left:50%;width:28px;height:2px;margin-left:-14px;background:#d9e1e7;border-radius:2px}' +
    '.sc-pad{height:calc(72px + env(safe-area-inset-bottom))}' +
    '.sc-person{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:10px 0;border-top:1px solid rgba(214,224,232,.13)}.sc-person:first-child{border-top:0}' +
    '.sc-person b{overflow-wrap:anywhere}.sc-muted{opacity:.75;font-size:13px}.sc-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.sc-btn-s{padding:6px 10px;font-size:13px;min-height:36px}' +
    // 過去の記録：新しい3件だけ。残りは「すべて見る」で開く（記録そのもの・購入の導線は消さない）
    '.sc-collapsed > details.sc-rest{display:none}.sc-more{margin-top:4px}' +
    // アカウント・ログイン方法：畳む
    '.sc-fold{margin-top:34px;border:1px solid var(--card-border);border-radius:12px;background:var(--card-bg)}.sc-fold > summary{list-style:none;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:14px 16px;font-size:13.5px;color:var(--fg)}' +
    '.sc-fold > summary::-webkit-details-marker{display:none}.sc-fold > summary::after{content:"›";color:var(--fg-dim);transition:transform .2s}.sc-fold[open] > summary::after{transform:rotate(90deg)}.sc-fold > .mp-sec{margin:0;padding:0 16px 14px}.sc-fold .mp-sec-head{display:none}' +
    // プロフィールカード
    '.sc-cardbox{display:block;position:relative;border:1px solid var(--card-border);border-radius:12px;overflow:hidden;background:linear-gradient(160deg,#142029,#0d141b);aspect-ratio:16/9;text-decoration:none;color:var(--fg-dim)}' +
    '.sc-cardbox img{display:block;width:100%;height:100%;object-fit:cover}.sc-cardbox .ph{position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:16px;font-size:13px;line-height:1.8}' +
    '.sc-cardbox .ph b{display:block;font-family:"Cormorant Garamond","Noto Serif JP",serif;font-size:20px;letter-spacing:.1em;color:#d9e1e7;font-weight:600}' +
    '.sc-two{display:flex;gap:8px;margin-top:10px}.sc-two > .mp-btn{flex:1 1 0;min-width:0}' +
    // 色と文字：星縁（seien.css）の夜紺・白銀・Cormorant Garamond／Noto Sans JP に合わせる（旗がある時だけ）
    'html.sc-theme{--bg:#0a0f15;--fg:#e8edf1;--fg-dim:#a9b5be;--accent:#c9d4dc;--accent-dim:rgba(214,224,232,.38);--card-bg:#101921;--card-border:rgba(214,224,232,.15)}' +
    'html.sc-theme body{font-family:"Noto Sans JP",system-ui,-apple-system,"Hiragino Sans",sans-serif;background:radial-gradient(90% 50% at 85% -8%,rgba(159,180,194,.11) 0%,transparent 62%),radial-gradient(70% 40% at 0% 100%,rgba(120,140,170,.06) 0%,transparent 60%),#0a0f15;background-attachment:fixed}' +
    'html.sc-theme .wrap{max-width:560px;padding-top:0}' +
    'html.sc-theme .mp-sec-en,html.sc-theme .mp-archive-eyebrow,html.sc-theme .mp-stat-en,html.sc-theme .mp-stat-num,html.sc-theme .ca-eyebrow{font-family:"Cormorant Garamond","Noto Serif JP",serif;font-weight:600}' +
    'html.sc-theme .mp-sec-en{font-size:14px;letter-spacing:.24em;color:#d9e1e7}html.sc-theme .mp-stat-num{font-size:30px}' +
    'html.sc-theme .mp-archive-title{font-family:"Noto Serif JP",serif;font-weight:600;color:#e8edf1}html.sc-theme .mp-sec-ja{font-size:12px;color:#a9b5be}' +
    'html.sc-theme .mp-stats,html.sc-theme .mp-latest,html.sc-theme .mp-rec{border-radius:12px}' +
    'html.sc-theme .mp-btn{border-radius:10px;border-color:rgba(214,224,232,.38);color:#e8edf1}' +
    'html.sc-theme .mp-btn.primary,html.sc-theme .mp-lockbox > a.mp-btn.primary,html.sc-theme .mp-lockbox .mp-rec-actions > a.mp-btn.primary{background:#d9e1e7;border-color:#d9e1e7;color:#0c141b}' +
    'html.sc-theme .mp-btn.ghost{color:#a9b5be}';

  // 文字（seien.html と同じ Google Fonts）。一度だけ読む
  function theme() {
    var de = document.documentElement;
    if (de.classList.contains('sc-theme')) return;
    de.classList.add('sc-theme');
    var l = document.createElement('link'); l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;600&family=Noto+Serif+JP:wght@400;500;600;700&family=Cormorant+Garamond:wght@500;600&display=swap';
    document.head.appendChild(l);
  }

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
  // プロフィールカード：作成画面（/traveler）で作ったカードの画像を出す。無ければ作る案内
  function cardHtml() {
    return '<section class="mp-sec sc-card" aria-labelledby="sc-card-h"><div class="mp-sec-head" id="sc-card-h"><span class="mp-sec-en">PROFILE CARD</span><span class="mp-sec-ja">プロフィールカード</span></div>' +
      '<a class="sc-cardbox" href="' + SEIEN + '#/card" id="sc-cardbox"><span class="ph" id="sc-card-ph"><span><b>TRAVELER CARD</b>あなたの旅人プロフィールを、1枚のカードに。</span></span></a>' +
      '<div class="sc-two"><a class="mp-btn" href="/traveler?from=seien" onclick="trackEvent(\'traveler_mypage_click\',{})">カードを作る・編集する</a><a class="mp-btn" href="' + SEIEN + '#/me">私のページを見る</a></div></section>';
  }
  // parts：mypage.html が今と同じ関数で作った HTML（並びも今のまま。旅人の記録の欄は、プロフィールカードの欄に置き換える）
  function shell(parts) {
    var P = parts || {};
    theme();
    // 記録がある時は、今のマイページの見出し（MY ARCHIVE・あなたの記録）がそのまま題になる
    return '<style>' + STYLE + '</style>' + appbarHtml() + (P.top || '') + (P.archive ? '' : '<h1 class="sc-title">私の記録</h1>') +
      (P.notes || '') + (P.archive || '') + (P.latest || '') + (P.collection || '') + (P.records || '') +
      '<div id="sc-pair-records"></div>' + cardHtml() + (P.rediag || '') +
      (P.account ? '<details class="sc-fold" id="sc-acc-fold"' + (CTX.accOpen ? ' open' : '') + '><summary>アカウント・ログイン方法</summary>' + P.account + '</details>' : '') +
      (P.sheet || '') + tabbarHtml();
  }

  // 過去の記録：新しい3件を出し、残りは「すべて見る」で開く。
  //   購入・納品・ログインの往復から戻った時（URL に手がかりがある時）や、記録が開かれた時（記録章・復元）は全部出す
  var SHOW = 3;
  function showAllRecords(root) {
    CTX.showAll = true;
    var sec = root.querySelector('.sc-collapsed'); if (sec) sec.classList.remove('sc-collapsed');
    var b = root.querySelector('.sc-more'); if (b) b.remove();
  }
  function collapseRecords(root) {
    var sec = document.getElementById('mp-rec-h'); sec = sec && sec.closest('section');
    if (!sec) return;
    var recs = sec.querySelectorAll(':scope > details.mp-rec');
    for (var i = SHOW; i < recs.length; i++) recs[i].classList.add('sc-rest');
    var force = location.search.length > 1 || /reg=|recover/.test(location.hash || '');
    if (recs.length <= SHOW || CTX.showAll || force) return;
    sec.classList.add('sc-collapsed');
    sec.insertAdjacentHTML('beforeend', '<button type="button" class="mp-btn full sc-more">これまでの記録をすべて見る（全' + recs.length + '件）</button>');
  }

  async function loadCard() {
    var r = await api('me');
    var p = r.status === 200 && r.j && r.j.profile;
    var box = document.getElementById('sc-cardbox');
    if (!box) return;
    if (!p || !p.cardImageUrl) {
      // この端末で作ったカード（カード作成画面の縮小画像）があれば見せ、私のページで使えることを案内する
      var pv = null; try { pv = JSON.parse(localStorage.getItem('ed_traveler_card_preview_v1') || 'null'); } catch (e) { pv = null; }
      if (pv && /^data:image\/jpeg;base64,/.test(pv.src || '')) {
        box.innerHTML = '<img src="' + esc(pv.src) + '" alt="この端末で作ったカード">';
        box.href = SEIEN + '#/me';
        box.insertAdjacentHTML('afterend', '<p class="mp-rediag-note">この端末で作ったカードがあります。「私のページ」で「このカードを使う」を押すと、公開ページと X のプレビューに使われます。</p>');
      }
      return;
    }
    if (p.cardImageUrl) box.innerHTML = '<img src="' + esc(p.cardImageUrl) + '" alt="' + esc((p.name || '') + 'さんのプロフィールカード') + '" loading="lazy">';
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
      var more = e.target && e.target.closest ? e.target.closest('.sc-more') : null;
      if (more) { e.preventDefault(); showAllRecords(root); track('starconnect_records_all'); return; }
      var t = e.target && e.target.closest ? e.target.closest('[data-sc-refuse]') : null;
      if (!t) return;
      e.preventDefault();
      if (!window.confirm('このレポートを受け取らないようにしますか？ 相手には知らせません。')) return;
      t.disabled = true;
      var r = await api('pair-refuse', { orderId: t.getAttribute('data-sc-refuse') }); if (r.status === 200) loadPairList(); else t.disabled = false;
    });
    // 隠れている記録が開かれた（記録章から・再描画の復元）→ 全部出す。アカウント欄の開閉は描き直しでも保つ
    root.addEventListener('toggle', function (e) {
      var d = e.target;
      if (!d || !d.classList) return;
      if (d.classList.contains('sc-rest') && d.open) showAllRecords(root);
      if (d.id === 'sc-acc-fold') CTX.accOpen = d.open;
    }, true);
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
    collapseRecords(root);
    // ログイン方法の連携・解除の知らせがある時は、畳んだ欄を開いて見せる
    var msg = document.getElementById('mpLoginMsg'), fold = document.getElementById('sc-acc-fold');
    if (fold && msg && msg.textContent.trim()) fold.open = true;
    track('starconnect_page_records');
    loadPairList();
    loadCard();
  }

  window.StarConnect = { enabled: enabled, shell: shell, start: start };
})();

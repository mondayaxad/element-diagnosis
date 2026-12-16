// js/starconnect-mypage.js — 星縁スターコネクト：マイページ（/mypage）を、スターコネクトの「私の記録」として表示する。
//   ・旧マイページの画面は廃止。/mypage はいつもこの「私の記録」（入口・診断履歴 #records・マイレポート #reports・アカウント #account）。
//   ・旗（/api/public-config の starconnectEnabled）は、私のページ・つながり・ショップ・設定・相性解析・プロフィールカード（/seien 側）の表示だけを切り替える。
//     旗が無い時も、記録・購入・納品・閲覧・ログイン方法はこの画面で使える（旧画面には戻らない）。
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

  var CTX = { token: null, root: null, showAll: false, accOpen: false, view: '', redraw: false };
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
    if (!enabled()) return '<header class="sc-appbar"><a class="sc-brand" href="/">星縁</a><span class="sc-sp"></span><a class="sc-ib" href="#account" aria-label="アカウント">' + I.gear + '</a></header>';
    return '<header class="sc-appbar"><a class="sc-brand" href="' + SEIEN + '#/me">星縁</a><span class="sc-sp"></span>' +
      '<a class="sc-ib" href="' + SEIEN + '#/connect/friends" aria-label="お知らせ">' + I.bell + '</a>' +
      '<a class="sc-ib" href="' + SEIEN + '#/shop" aria-label="ショップ">' + I.bag + '</a>' +
      '<a class="sc-ib" href="' + SEIEN + '#/settings" aria-label="設定">' + I.gear + '</a></header>';
  }
  function tabbarHtml() {
    if (!enabled()) return '';
    var tabs = [[SEIEN + '#/me', '私のページ', I.user, ''], ['/mypage', '私の記録', I.book, 'on'], [SEIEN + '#/connect', 'つながり', I.users, ''], [SEIEN + '#/shop', 'ショップ', I.bag, '']];
    return '<nav class="sc-tabbar" aria-label="メニュー"><div class="in">' + tabs.map(function (t) {
      return '<a href="' + t[0] + '"' + (t[3] ? ' class="on" aria-current="page"' : '') + '>' + t[2] + '<span>' + t[1] + '</span></a>';
    }).join('') + '</div></nav><div class="sc-pad" aria-hidden="true"></div>';
  }
  // プロフィールカード：作成画面（/traveler）で作ったカードの画像を出す。無ければ作る案内
  function cardHtml() {
    if (!enabled()) return '';
    return '<section class="mp-sec sc-card" aria-labelledby="sc-card-h"><div class="mp-sec-head" id="sc-card-h"><span class="mp-sec-en">PROFILE CARD</span><span class="mp-sec-ja">プロフィールカード</span></div>' +
      '<a class="sc-cardbox" href="' + SEIEN + '#/card" id="sc-cardbox"><span class="ph" id="sc-card-ph"><span><b>TRAVELER CARD</b>あなたの旅人プロフィールを、1枚のカードに。</span></span></a>' +
      '<div class="sc-two"><a class="mp-btn" href="/traveler?from=seien" onclick="trackEvent(\'traveler_mypage_click\',{})">カードを作る・編集する</a><a class="mp-btn" href="' + SEIEN + '#/me">私のページを見る</a></div></section>';
  }
  // ---------- 私の記録：証のカード・証のコレクションと詳細・購入済みレポートの本棚 ----------
  //   材料（段階・購入の行・価格・権利）は mypage.html の mpHubData が今のマイページの関数で作る。ここでは並べるだけ。
  //   証の描画は proofHtml 1つ（上段・詳細・コレクション・本棚）。解析＝細い円弧、完全解析＝専用の円（素材 PNG を紋章の背面に重ねる）。
  var HUB_CSS =
    'html.sc-theme{--line:rgba(214,224,232,.13);--line2:rgba(214,224,232,.24);--surface:#101921;--surface3:#1a2833;--silver:#d9e1e7;--text:#e8edf1;--sub:#a9b5be;--faint:#72818d;--ac:#9fb4c2;--sc-bg:#0a0f15;--serif:"Cormorant Garamond","Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif}' +
    '.sc-v[hidden]{display:none!important}' +
    '.sc-kicker{font-size:11px;letter-spacing:.24em;color:var(--faint);margin:16px 0 2px}.sc-ttl{font-family:var(--serif);font-size:26px;font-weight:600;letter-spacing:.06em;margin:4px 0 6px;line-height:1.35;color:var(--text)}.sc-lead{margin:0 0 6px;font-size:13.5px;color:var(--sub)}' +
    '.sc-back{display:inline-flex;align-items:center;gap:4px;margin:2px 0 6px;color:var(--sub);text-decoration:none;font-size:13px}' +
    // 証：正方形の枠。枠の素材（輪）は背面、紋章は中央。邪眼の素材は輪が画像幅の約92%（元素は約86%）なので、枠の層だけ縮めて輪の径を揃える
    '.sc-proof{position:relative;display:inline-grid;place-items:center;width:52px;height:52px;flex:none;isolation:isolate}' +
    '.sc-proof .pr-frame{position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none}.sc-proof.k-jagan .pr-frame{transform:scale(.935)}' +
    '.sc-proof .pr-emb{position:relative;z-index:1;width:64%;height:64%;object-fit:contain;display:block}.sc-proof.k-jagan .pr-emb{width:74%;height:74%}' +
    '.sc-proof.t-diagnosed .pr-emb{filter:saturate(.85) brightness(.92)}' +
    '.sc-proof .pr-glow{position:absolute;inset:14%;border-radius:50%;z-index:0;pointer-events:none;background:radial-gradient(closest-side,color-mix(in srgb,var(--c) 26%,transparent),transparent 72%)}' +
    '.sc-proof.k-jagan .pr-glow{inset:20%;background:radial-gradient(closest-side,color-mix(in srgb,var(--c) 30%,transparent),transparent 78%)}' +
    '.sc-proof.sm{width:46px;height:46px}.sc-proof.lg{width:96px;height:96px}.sc-proof.xl{width:132px;height:132px}' +
    // 初回の完全解析だけ：約1秒（0–250ms 光を集める／250–650ms 外周へ／650–1000ms 完成で落ち着く）
    '@keyframes scRevFrame{0%{opacity:0;transform:scale(.8)}25%{opacity:.15;transform:scale(.86)}65%{opacity:1;transform:scale(1.04)}100%{opacity:1;transform:scale(1)}}' +
    '@keyframes scRevFrameJ{0%{opacity:0;transform:scale(.75)}25%{opacity:.15;transform:scale(.8)}65%{opacity:1;transform:scale(.97)}100%{opacity:1;transform:scale(.935)}}' +
    '@keyframes scRevEmb{0%{filter:brightness(1)}25%{filter:brightness(1.45)}65%{filter:brightness(1.15)}100%{filter:brightness(1)}}' +
    '.sc-proof.sc-reveal .pr-frame{animation:scRevFrame 1s cubic-bezier(.2,.7,.2,1) both}.sc-proof.k-jagan.sc-reveal .pr-frame{animation-name:scRevFrameJ}.sc-proof.sc-reveal .pr-emb{animation:scRevEmb 1s ease both}' +
    '@media (prefers-reduced-motion:reduce){.sc-proof.sc-reveal .pr-frame,.sc-proof.sc-reveal .pr-emb{animation:none}}' +
    // 上段のカード
    '.sc-ak{display:grid;grid-template-columns:96px 1fr;gap:6px 14px;align-items:center;margin:14px 0;padding:16px;border:1px solid var(--line2);border-radius:18px;background:linear-gradient(150deg,color-mix(in srgb,var(--c,var(--ac)) 10%,var(--surface)),var(--surface) 70%)}' +
    '.sc-ak-emb{width:96px;height:96px;display:grid;place-items:center;border:0;background:transparent;padding:0;cursor:pointer}.sc-lockimg{width:64px;height:64px;filter:grayscale(1) brightness(.45);opacity:.7}' +
    '.sc-ak .t{display:grid;gap:3px;min-width:0}.sc-ak .en{font-family:var(--serif);font-size:11px;letter-spacing:.24em;color:var(--faint)}.sc-ak .dg{font-size:12.5px;color:var(--sub);font-weight:400}' +
    '.sc-nm{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 10px;min-width:0}.sc-nm .type{font-family:"Noto Serif JP",var(--serif);font-size:22px;font-weight:600;letter-spacing:.04em;color:var(--text);overflow-wrap:anywhere;line-height:1.3}' +
    '.sc-nm .code{font-family:var(--serif);font-size:14px;font-weight:500;letter-spacing:.14em;color:var(--sub);overflow-wrap:anywhere}' +
    '.sc-tier{display:inline-flex;align-items:center;gap:6px;width:max-content;font-size:11.5px;letter-spacing:.06em;color:var(--silver);border:1px solid var(--line2);border-radius:999px;padding:2px 9px}' +
    '.sc-tier i{width:6px;height:6px;border-radius:50%;background:var(--faint)}.sc-tier.t-analyzed i{background:color-mix(in srgb,var(--c) 70%,white)}.sc-tier.t-complete{border-color:color-mix(in srgb,var(--c) 55%,var(--line2))}.sc-tier.t-complete i{background:#fff;box-shadow:0 0 0 2px color-mix(in srgb,var(--c) 60%,transparent)}' +
    '.sc-ak .dt{font-size:11.5px;color:var(--faint)}' +
    '.sc-ak-read{grid-column:1/-1;display:grid;gap:8px;margin-top:6px}.sc-ak-read .mp-btn,.sc-read{width:100%}.sc-ak-read .mp-rec-mentor{margin:0}' +
    '.sc-sublink{justify-self:center;border:0;background:transparent;color:var(--sub);font-size:13px;text-decoration:underline;text-underline-offset:3px;padding:4px;cursor:pointer;font-family:inherit}' +
    '.sc-ak-acts{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding-top:10px;border-top:1px solid var(--line);margin-top:4px}.sc-ak.locked .sc-ak-acts{border-top:0;padding-top:0}' +
    '.sc-ak-acts .sc-more-link{display:inline-flex;align-items:center;border:0;background:transparent;color:var(--text);font-size:13.5px;padding:0;cursor:pointer;font-family:inherit}' +
    '.sc-ak-buy{flex-basis:100%;display:grid;gap:6px}.sc-ak-buy .mp-btn{width:100%}.sc-ak-buy .mp-rec-sample{font-size:12px;color:var(--sub);text-align:center}' +
    '.sc-unknown{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;font-size:13px;color:var(--sub);margin:4px 0 0}' +
    '.sc-label{display:flex;align-items:baseline;gap:10px;margin:30px 0 12px}.sc-label .en{font-family:var(--serif);font-size:14px;letter-spacing:.22em;color:var(--silver)}.sc-label .ja{font-size:12px;color:var(--faint);padding-left:10px;border-left:1px solid var(--line2)}' +
    // 証のコレクション（絞り込み・1つの証＝1枚）
    '.sc-filter{display:flex;gap:6px;margin:-2px 0 10px;flex-wrap:wrap}.sc-filter button{border:1px solid var(--line2);background:transparent;color:var(--sub);border-radius:999px;padding:5px 12px;font-size:12.5px;cursor:pointer;font-family:inherit}.sc-filter button[aria-pressed="true"]{background:var(--silver);border-color:var(--silver);color:#0c141b}' +
    '.sc-pcoll{display:grid;grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:10px;margin:0 0 18px}.sc-pcoll > button,.sc-pcoll .pc-lock{display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px 2px 8px;border:1px solid var(--line);border-radius:12px;background:transparent;color:var(--sub);font-size:10.5px;cursor:pointer;font-family:inherit;line-height:1.35;text-align:center}' +
    '.sc-pcoll > button[hidden]{display:none}.sc-pcoll .cnt{color:var(--faint);font-size:10px}.sc-pcoll .pc-lock{border-style:dashed;justify-content:center;color:var(--faint);cursor:default}.sc-pcoll .pc-lock svg{width:18px;height:18px}' +
    '.sc-flist{border-top:1px solid var(--line);margin:4px 0 10px}.sc-frow{display:flex;align-items:center;gap:14px;border-bottom:1px solid var(--line)}' +
    '.sc-frow > a{flex:1;min-width:0;display:flex;align-items:center;gap:14px;padding:14px 0;text-decoration:none;color:var(--text)}.sc-frow > a > svg{width:22px;height:22px;color:var(--sub);flex:none}.sc-frow > a > svg:last-child{margin-left:auto;width:18px;height:18px;color:var(--faint)}' +
    '.sc-frow .t{flex:1;min-width:0}.sc-frow .t b{display:block;font-size:16px;font-weight:500}.sc-frow .t > span{display:block;font-size:13px;color:var(--sub);margin-top:2px}' +
    // 証の詳細シート
    '.sc-sheet{position:fixed;inset:0;z-index:60;display:flex;align-items:flex-end;justify-content:center;background:rgba(3,6,9,.62)}.sc-sheet[hidden]{display:none}' +
    '.sc-sheet .in{width:100%;max-width:560px;max-height:88vh;overflow:auto;background:#0d141b;border:1px solid var(--line2);border-bottom:0;border-radius:18px 18px 0 0;padding:16px 16px calc(20px + env(safe-area-inset-bottom))}' +
    '.sc-sheet .hd{display:grid;justify-items:center;gap:6px;text-align:center;padding:6px 0 14px;border-bottom:1px solid var(--line)}.sc-sheet .hd .sc-nm{justify-content:center}' +
    '.sc-sheet .x{position:sticky;top:0;float:right;width:40px;height:40px;border:0;border-radius:50%;background:rgba(255,255,255,.06);color:var(--text);font-size:20px;cursor:pointer}' +
    '.sc-srec{padding:14px 0;border-bottom:1px solid var(--line);display:grid;gap:8px}.sc-srec .m{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;font-size:13px;color:var(--sub)}.sc-srec .m b{color:var(--text);font-weight:500;font-size:14px}' +
    '.sc-srec.sc-hl{box-shadow:inset 3px 0 0 var(--gold,#c9a96e);padding-left:12px;background:rgba(201,169,110,.06)}.sc-srec .reads{display:grid;gap:6px}.sc-srec .reads .mp-btn{width:100%}.sc-srec details.mp-rec{margin:4px 0 0}' +
    // 購入済みレポートの本棚（スマホ1列・PC 2列）
    '.sc-shelf{display:grid;grid-template-columns:1fr;gap:12px}@media (min-width:720px){.sc-shelf{grid-template-columns:1fr 1fr}html.sc-theme .wrap{max-width:760px}}' +
    '.sc-book{display:grid;grid-template-columns:76px 1fr;gap:10px 14px;align-items:center;padding:14px;border:1px solid var(--line2);border-radius:14px;background:var(--surface)}' +
    '.sc-book.is-full{border-color:rgba(201,169,110,.42);background:linear-gradient(150deg,color-mix(in srgb,var(--c) 9%,var(--surface)),var(--surface) 70%)}' +
    // 表紙：解析＝銀の細い縁と INSIGHT。完全解析＝金の二重の縁・枠つきの証・COMPLETE と頁数（ひと目で格上と分かる）
    '.sc-book .cover,.sc-up .cover{position:relative;width:76px;height:100px;border-radius:6px;display:grid;grid-template-rows:auto 1fr auto;justify-items:center;align-items:center;padding:7px 4px 6px;box-sizing:border-box;background:#0b1117;border:1px solid var(--line2)}' +
    '.cover .cv-en{font-family:var(--serif);font-size:9px;letter-spacing:.2em;color:var(--sub)}.cover .cv-pg{font-size:9px;letter-spacing:.06em;color:var(--faint)}' +
    '.cover.cv-full{background:linear-gradient(170deg,color-mix(in srgb,var(--c) 26%,#0b1117),#0b1117 82%);border-color:rgba(201,169,110,.7);box-shadow:inset 0 0 0 3px #0b1117,inset 0 0 0 4px rgba(201,169,110,.38)}' +
    '.cover.cv-full .cv-en{color:#d9c08c}.cover.cv-full .cv-pg{color:#cbb27e}.cover.cv-full .sc-proof.sm{width:52px;height:52px}' +
    '.cover.cv-lock svg{width:22px;height:22px;color:#d9c08c;opacity:.85}' +
    '.sc-book .t{min-width:0;display:grid;gap:4px}.sc-book .t b{font-size:15.5px;font-weight:600;color:var(--text)}.sc-book .t span{font-size:12.5px;color:var(--sub);overflow-wrap:anywhere}' +
    '.sc-book .acts{grid-column:1/-1;display:grid;gap:6px}.sc-book .acts .mp-btn{width:100%}.sc-empty-note{font-size:13px;color:var(--sub);margin:4px 0 0}' +
    // 未購入の案内：完全解析は金の縁で強く、解析レポートは控えめに。ボタンは白銀の塗り（邪眼の赤の塗りも揃える）
    '.sc-up{grid-column:1/-1;display:grid;grid-template-columns:76px 1fr;gap:10px 14px;align-items:center;padding:12px;border:1px solid rgba(201,169,110,.55);border-radius:12px;background:linear-gradient(150deg,rgba(201,169,110,.10),transparent 70%)}' +
    '.sc-up .t{min-width:0;display:grid;gap:3px}.sc-up .t b{font-size:14.5px;font-weight:600;color:var(--text)}.sc-up .t span{font-size:12px;color:var(--sub)}.sc-up .acts{grid-column:1/-1;display:grid;gap:6px}' +
    '.sc-up .acts .mp-btn,.sc-up .acts a.mp-btn{width:100%;background:var(--silver)!important;border-color:var(--silver)!important;color:#0c141b!important;box-shadow:none!important;text-shadow:none!important;font-weight:700}' +
    '.sc-up.sc-up-s{grid-template-columns:1fr;border-color:var(--line2);background:transparent}.sc-up.sc-up-s .acts .mp-btn{background:transparent!important;border-color:rgba(214,224,232,.38)!important;color:var(--text)!important}' +
    '.sc-buyx{gap:8px}.sc-buyx .k{color:#d9c08c}' +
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
    if (!enabled()) return '<header class="sc-appbar"><a class="sc-brand" href="/">星縁</a><span class="sc-sp"></span><a class="sc-ib" href="#account" aria-label="アカウント">' + I.gear + '</a></header>';
    return '<header class="sc-appbar"><a class="sc-brand" href="' + SEIEN + '#/me">星縁</a><span class="sc-sp"></span>' +
      '<a class="sc-ib" href="' + SEIEN + '#/connect/friends" aria-label="お知らせ">' + I.bell + '</a>' +
      '<a class="sc-ib" href="' + SEIEN + '#/shop" aria-label="ショップ">' + I.bag + '</a>' +
      '<a class="sc-ib" href="' + SEIEN + '#/settings" aria-label="設定">' + I.gear + '</a></header>';
  }
  function tabbarHtml() {
    if (!enabled()) return '';
    var tabs = [[SEIEN + '#/me', '私のページ', I.user, ''], ['/mypage', '私の記録', I.book, 'on'], [SEIEN + '#/connect', 'つながり', I.users, ''], [SEIEN + '#/shop', 'ショップ', I.bag, '']];
    return '<nav class="sc-tabbar" aria-label="メニュー"><div class="in">' + tabs.map(function (t) {
      return '<a href="' + t[0] + '"' + (t[3] ? ' class="on" aria-current="page"' : '') + '>' + t[2] + '<span>' + t[1] + '</span></a>';
    }).join('') + '</div></nav><div class="sc-pad" aria-hidden="true"></div>';
  }
  // プロフィールカード：作成画面（/traveler）で作ったカードの画像を出す。無ければ作る案内
  function cardHtml() {
    if (!enabled()) return '';
    return '<section class="mp-sec sc-card" aria-labelledby="sc-card-h"><div class="mp-sec-head" id="sc-card-h"><span class="mp-sec-en">PROFILE CARD</span><span class="mp-sec-ja">プロフィールカード</span></div>' +
      '<a class="sc-cardbox" href="' + SEIEN + '#/card" id="sc-cardbox"><span class="ph" id="sc-card-ph"><span><b>TRAVELER CARD</b>あなたの旅人プロフィールを、1枚のカードに。</span></span></a>' +
      '<div class="sc-two"><a class="mp-btn" href="/traveler?from=seien" onclick="trackEvent(\'traveler_mypage_click\',{})">カードを作る・編集する</a><a class="mp-btn" href="' + SEIEN + '#/me">私のページを見る</a></div></section>';
  }
  // ---------- 私の記録：証のカード・証のコレクションと詳細・購入済みレポートの本棚 ----------
  //   材料（段階・購入の行・価格・権利）は mypage.html の mpHubData が今のマイページの関数で作る。ここでは並べるだけ。
  //   証の描画は proofHtml 1つ（上段・詳細・コレクション・本棚）。解析＝細い円弧、完全解析＝専用の円（素材 PNG を紋章の背面に重ねる）。
  var HUB_CSS =
    'html.sc-theme{--line:rgba(214,224,232,.13);--line2:rgba(214,224,232,.24);--surface:#101921;--surface3:#1a2833;--silver:#d9e1e7;--text:#e8edf1;--sub:#a9b5be;--faint:#72818d;--ac:#9fb4c2;--sc-bg:#0a0f15;--serif:"Cormorant Garamond","Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif}' +
    '.sc-v[hidden]{display:none!important}' +
    '.sc-kicker{font-size:11px;letter-spacing:.24em;color:var(--faint);margin:16px 0 2px}.sc-ttl{font-family:var(--serif);font-size:26px;font-weight:600;letter-spacing:.06em;margin:4px 0 6px;line-height:1.35;color:var(--text)}.sc-lead{margin:0 0 6px;font-size:13.5px;color:var(--sub)}' +
    '.sc-back{display:inline-flex;align-items:center;gap:4px;margin:2px 0 6px;color:var(--sub);text-decoration:none;font-size:13px}' +
    // 証：正方形の枠。枠の素材（輪）は背面、紋章は中央。邪眼の素材は輪が画像幅の約92%（元素は約86%）なので、枠の層だけ縮めて輪の径を揃える
    '.sc-proof{position:relative;display:inline-grid;place-items:center;width:52px;height:52px;flex:none;isolation:isolate}' +
    '.sc-proof .pr-frame{position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none}.sc-proof.k-jagan .pr-frame{transform:scale(.935)}' +
    '.sc-proof .pr-emb{position:relative;z-index:1;width:64%;height:64%;object-fit:contain;display:block}.sc-proof.k-jagan .pr-emb{width:74%;height:74%}' +
    '.sc-proof.t-diagnosed .pr-emb{filter:saturate(.85) brightness(.92)}' +
    '.sc-proof .pr-glow{position:absolute;inset:14%;border-radius:50%;z-index:0;pointer-events:none;background:radial-gradient(closest-side,color-mix(in srgb,var(--c) 26%,transparent),transparent 72%)}' +
    '.sc-proof.k-jagan .pr-glow{inset:20%;background:radial-gradient(closest-side,color-mix(in srgb,var(--c) 30%,transparent),transparent 78%)}' +
    '.sc-proof.sm{width:46px;height:46px}.sc-proof.lg{width:96px;height:96px}.sc-proof.xl{width:132px;height:132px}' +
    // 初回の完全解析だけ：約1秒（0–250ms 光を集める／250–650ms 外周へ／650–1000ms 完成で落ち着く）
    '@keyframes scRevFrame{0%{opacity:0;transform:scale(.8)}25%{opacity:.15;transform:scale(.86)}65%{opacity:1;transform:scale(1.04)}100%{opacity:1;transform:scale(1)}}' +
    '@keyframes scRevFrameJ{0%{opacity:0;transform:scale(.75)}25%{opacity:.15;transform:scale(.8)}65%{opacity:1;transform:scale(.97)}100%{opacity:1;transform:scale(.935)}}' +
    '@keyframes scRevEmb{0%{filter:brightness(1)}25%{filter:brightness(1.45)}65%{filter:brightness(1.15)}100%{filter:brightness(1)}}' +
    '.sc-proof.sc-reveal .pr-frame{animation:scRevFrame 1s cubic-bezier(.2,.7,.2,1) both}.sc-proof.k-jagan.sc-reveal .pr-frame{animation-name:scRevFrameJ}.sc-proof.sc-reveal .pr-emb{animation:scRevEmb 1s ease both}' +
    '@media (prefers-reduced-motion:reduce){.sc-proof.sc-reveal .pr-frame,.sc-proof.sc-reveal .pr-emb{animation:none}}' +
    // 上段のカード
    '.sc-ak{display:grid;grid-template-columns:96px 1fr;gap:6px 14px;align-items:center;margin:14px 0;padding:16px;border:1px solid var(--line2);border-radius:18px;background:linear-gradient(150deg,color-mix(in srgb,var(--c,var(--ac)) 10%,var(--surface)),var(--surface) 70%)}' +
    '.sc-ak-emb{width:96px;height:96px;display:grid;place-items:center;border:0;background:transparent;padding:0;cursor:pointer}.sc-lockimg{width:64px;height:64px;filter:grayscale(1) brightness(.45);opacity:.7}' +
    '.sc-ak .t{display:grid;gap:3px;min-width:0}.sc-ak .en{font-family:var(--serif);font-size:11px;letter-spacing:.24em;color:var(--faint)}.sc-ak .dg{font-size:12.5px;color:var(--sub);font-weight:400}' +
    '.sc-nm{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 10px;min-width:0}.sc-nm .type{font-family:"Noto Serif JP",var(--serif);font-size:22px;font-weight:600;letter-spacing:.04em;color:var(--text);overflow-wrap:anywhere;line-height:1.3}' +
    '.sc-nm .code{font-family:var(--serif);font-size:14px;font-weight:500;letter-spacing:.14em;color:var(--sub);overflow-wrap:anywhere}' +
    '.sc-tier{display:inline-flex;align-items:center;gap:6px;width:max-content;font-size:11.5px;letter-spacing:.06em;color:var(--silver);border:1px solid var(--line2);border-radius:999px;padding:2px 9px}' +
    '.sc-tier i{width:6px;height:6px;border-radius:50%;background:var(--faint)}.sc-tier.t-analyzed i{background:color-mix(in srgb,var(--c) 70%,white)}.sc-tier.t-complete{border-color:color-mix(in srgb,var(--c) 55%,var(--line2))}.sc-tier.t-complete i{background:#fff;box-shadow:0 0 0 2px color-mix(in srgb,var(--c) 60%,transparent)}' +
    '.sc-ak .dt{font-size:11.5px;color:var(--faint)}' +
    '.sc-ak-read{grid-column:1/-1;display:grid;gap:8px;margin-top:6px}.sc-ak-read .mp-btn,.sc-read{width:100%}.sc-ak-read .mp-rec-mentor{margin:0}' +
    '.sc-sublink{justify-self:center;border:0;background:transparent;color:var(--sub);font-size:13px;text-decoration:underline;text-underline-offset:3px;padding:4px;cursor:pointer;font-family:inherit}' +
    '.sc-ak-acts{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding-top:10px;border-top:1px solid var(--line);margin-top:4px}.sc-ak.locked .sc-ak-acts{border-top:0;padding-top:0}' +
    '.sc-ak-acts .sc-more-link{display:inline-flex;align-items:center;border:0;background:transparent;color:var(--text);font-size:13.5px;padding:0;cursor:pointer;font-family:inherit}' +
    '.sc-ak-buy{flex-basis:100%;display:grid;gap:6px}.sc-ak-buy .mp-btn{width:100%}.sc-ak-buy .mp-rec-sample{font-size:12px;color:var(--sub);text-align:center}' +
    '.sc-unknown{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;font-size:13px;color:var(--sub);margin:4px 0 0}' +
    '.sc-label{display:flex;align-items:baseline;gap:10px;margin:30px 0 12px}.sc-label .en{font-family:var(--serif);font-size:14px;letter-spacing:.22em;color:var(--silver)}.sc-label .ja{font-size:12px;color:var(--faint);padding-left:10px;border-left:1px solid var(--line2)}' +
    // 証のコレクション（絞り込み・1つの証＝1枚）
    '.sc-filter{display:flex;gap:6px;margin:-2px 0 10px;flex-wrap:wrap}.sc-filter button{border:1px solid var(--line2);background:transparent;color:var(--sub);border-radius:999px;padding:5px 12px;font-size:12.5px;cursor:pointer;font-family:inherit}.sc-filter button[aria-pressed="true"]{background:var(--silver);border-color:var(--silver);color:#0c141b}' +
    '.sc-pcoll{display:grid;grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:10px;margin:0 0 18px}.sc-pcoll > button,.sc-pcoll .pc-lock{display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px 2px 8px;border:1px solid var(--line);border-radius:12px;background:transparent;color:var(--sub);font-size:10.5px;cursor:pointer;font-family:inherit;line-height:1.35;text-align:center}' +
    '.sc-pcoll > button[hidden]{display:none}.sc-pcoll .cnt{color:var(--faint);font-size:10px}.sc-pcoll .pc-lock{border-style:dashed;justify-content:center;color:var(--faint);cursor:default}.sc-pcoll .pc-lock svg{width:18px;height:18px}' +
    '.sc-flist{border-top:1px solid var(--line);margin:4px 0 10px}.sc-frow{display:flex;align-items:center;gap:14px;border-bottom:1px solid var(--line)}' +
    '.sc-frow > a{flex:1;min-width:0;display:flex;align-items:center;gap:14px;padding:14px 0;text-decoration:none;color:var(--text)}.sc-frow > a > svg{width:22px;height:22px;color:var(--sub);flex:none}.sc-frow > a > svg:last-child{margin-left:auto;width:18px;height:18px;color:var(--faint)}' +
    '.sc-frow .t{flex:1;min-width:0}.sc-frow .t b{display:block;font-size:16px;font-weight:500}.sc-frow .t > span{display:block;font-size:13px;color:var(--sub);margin-top:2px}' +
    // 証の詳細シート
    '.sc-sheet{position:fixed;inset:0;z-index:60;display:flex;align-items:flex-end;justify-content:center;background:rgba(3,6,9,.62)}.sc-sheet[hidden]{display:none}' +
    '.sc-sheet .in{width:100%;max-width:560px;max-height:88vh;overflow:auto;background:#0d141b;border:1px solid var(--line2);border-bottom:0;border-radius:18px 18px 0 0;padding:16px 16px calc(20px + env(safe-area-inset-bottom))}' +
    '.sc-sheet .hd{display:grid;justify-items:center;gap:6px;text-align:center;padding:6px 0 14px;border-bottom:1px solid var(--line)}.sc-sheet .hd .sc-nm{justify-content:center}' +
    '.sc-sheet .x{position:sticky;top:0;float:right;width:40px;height:40px;border:0;border-radius:50%;background:rgba(255,255,255,.06);color:var(--text);font-size:20px;cursor:pointer}' +
    '.sc-srec{padding:14px 0;border-bottom:1px solid var(--line);display:grid;gap:8px}.sc-srec .m{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;font-size:13px;color:var(--sub)}.sc-srec .m b{color:var(--text);font-weight:500;font-size:14px}' +
    '.sc-srec.sc-hl{box-shadow:inset 3px 0 0 var(--gold,#c9a96e);padding-left:12px;background:rgba(201,169,110,.06)}.sc-srec .reads{display:grid;gap:6px}.sc-srec .reads .mp-btn{width:100%}.sc-srec details.mp-rec{margin:4px 0 0}' +
    // 購入済みレポートの本棚（スマホ1列・PC 2列）
    '.sc-shelf{display:grid;grid-template-columns:1fr;gap:12px}@media (min-width:720px){.sc-shelf{grid-template-columns:1fr 1fr}html.sc-theme .wrap{max-width:760px}}' +
    '.sc-book{display:grid;grid-template-columns:76px 1fr;gap:10px 14px;align-items:center;padding:14px;border:1px solid var(--line2);border-radius:14px;background:var(--surface)}' +
    '.sc-book .cover{width:76px;height:96px;border-radius:8px;display:grid;place-items:center;background:linear-gradient(160deg,color-mix(in srgb,var(--c) 34%,#0b1117),#0b1117 78%);border:1px solid color-mix(in srgb,var(--c) 30%,var(--line))}' +
    '.sc-book .t{min-width:0;display:grid;gap:4px}.sc-book .t b{font-size:15.5px;font-weight:600;color:var(--text)}.sc-book .t span{font-size:12.5px;color:var(--sub);overflow-wrap:anywhere}' +
    '.sc-book .acts{grid-column:1/-1;display:grid;gap:6px}.sc-book .acts .mp-btn{width:100%}.sc-empty-note{font-size:13px;color:var(--sub);margin:4px 0 0}' +
    '.sc-person{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:10px 0;border-top:1px solid rgba(214,224,232,.13)}' +
    // 診断履歴の先頭（最新の結果）と各回の見出し
    'html.sc-theme details.mp-rec > summary{flex-wrap:wrap}details.mp-rec > summary .sc-rmeta{order:9;flex-basis:100%;font-size:13px;color:var(--sub);line-height:1.6;overflow-wrap:anywhere}.sc-badge{font-weight:600;color:var(--text);border:1px solid var(--line2);border-radius:999px;padding:0 7px;font-size:12px}' +
    '.sc-frow-btn{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:12px;width:100%;min-height:56px;padding:12px 4px;cursor:pointer;color:var(--text)}.sc-frow-btn:focus-visible{outline:2px solid var(--ac);outline-offset:2px}' +
    '.sc-frow-btn svg{width:22px;height:22px;flex:none;color:var(--sub)}.sc-frow-btn .t{flex:1;min-width:0;display:grid;gap:2px}.sc-frow-btn .t b{font-weight:500;font-size:15px}.sc-frow-btn .t span{font-size:13px;color:var(--sub)}.sc-state{font-size:12.5px;color:var(--sub)}' +
    '.sc-sublink,.sc-more-link,.sc-back{display:inline-flex;align-items:center;min-height:44px}html.sc-theme .mp-rec-sample,html.sc-theme .mp-detail-link{display:inline-flex;align-items:center;min-height:44px;min-width:44px}' +
    '@media (max-width:340px){.sc-ak .sc-nm .code{flex-basis:100%}}.sc-kv{display:grid;gap:6px;margin:8px 0}.sc-kv .k{font-size:12px;letter-spacing:.08em;color:var(--faint)}.sc-kv .v{font-size:13.5px;color:var(--sub)}.sc-shown{background:transparent;border:1px solid var(--line2)}' +
    '.sc-acc-link{margin-top:22px}.sc-htop{display:flex;align-items:center;justify-content:space-between;gap:10px}.sc-htop .sc-ttl{margin:0}' +
    // 診断履歴・証の詳細の記録：上段のカードと同じ平らな面。購入済みの装飾フレーム・図形のにじみと光・文字のグラデーションは使わない
    'html.sc-theme .mp-orn{display:none!important}' +
    'html.sc-theme .mp-latest,html.sc-theme .mp-rec{border:1px solid var(--line2)!important;background:linear-gradient(150deg,color-mix(in srgb,var(--lc,var(--ac)) 8%,var(--surface)),var(--surface) 70%)!important;box-shadow:none!important}' +
    'html.sc-theme .mp-latest{border-radius:18px;padding:16px}html.sc-theme .mp-rec{border-radius:14px}html.sc-theme .mp-rec[open]{background:var(--surface)!important}html.sc-theme .mp-rec-body{border-top-color:var(--line)}' +
    'html.sc-theme .state-insight .mp-gt{background:none!important;-webkit-text-fill-color:currentColor!important;color:var(--gc)!important}' +
    'html.sc-theme .mp-emblem img{filter:none!important}html.sc-theme .state-record .mp-emblem img{filter:saturate(.85) brightness(.92)!important}' +
    'html.sc-theme .state-insight .mp-ring svg{filter:none}html.sc-theme .state-insight .mp-eltop-fill.r1::after{display:none}html.sc-theme .mp-eltop-track{height:4px;border-radius:2px;background:rgba(214,224,232,.08)!important}html.sc-theme .mp-eltop-fill{border-radius:2px}' +
    'html.sc-theme .mp-chip{border-radius:999px;padding:1px 9px;background:transparent!important;border-color:var(--line2);color:var(--sub);letter-spacing:.06em}html.sc-theme .mp-chip.new{color:var(--text);border-color:rgba(214,224,232,.5)}' +
    'html.sc-theme .mp-chip.complete{color:#d9c08c;border-color:rgba(201,169,110,.55)}html.sc-theme .mp-chip.insight{color:#c9b8f5;border-color:rgba(165,142,230,.45)}html.sc-theme .mp-chip.jagan{color:#f0b9c6;border-color:rgba(200,64,92,.45)}' +
    'html.sc-theme .mp-rec > summary .mp-chip{padding:1px 5px;letter-spacing:.04em}' +
    'html.sc-theme [data-sc-view="records"] #mp-rec-h{display:none}' +
    // 購入・閲覧する診断回を選ぶ：同じ平らな面に証を添え、まだのものに「購入できます」
    'html.sc-theme .ca-pick{grid-template-columns:44px 1fr;column-gap:12px;border-radius:14px;border:1px solid var(--line2);background:linear-gradient(150deg,color-mix(in srgb,var(--lc,var(--ac)) 8%,var(--surface)),var(--surface) 70%)}html.sc-theme .ca-pick > :not(.ca-pick-em){grid-column:2}' +
    '.ca-pick-em{grid-column:1;grid-row:1/span 3;align-self:center;width:44px;height:44px;display:grid;place-items:center}.ca-pick-em img{width:44px;height:44px;object-fit:contain}' +
    'html.sc-theme .ca-pick-line{flex-wrap:wrap}.ca-pick-cta{margin-left:auto;font-size:11px;letter-spacing:.04em;color:#d9c08c;border:1px solid rgba(201,169,110,.55);border-radius:999px;padding:0 8px;white-space:nowrap}';

  var HUB_LOCK = { element: '/assets/emblems/2026-autumn/record/anemo.png', jagan: '/assets/emblems/jagan/record/anemo.png' };
  var KIND = { element: { en: 'ELEMENT', ja: '元素診断', start: '/?start=1' }, jagan: { en: 'JAGAN', ja: '邪眼診断', start: '/jagan/' } };
  var TIER = { diagnosed: '診断済み', analyzed: '解析', complete: '完全解析' };
  var CHEV = svg('<path d="m9 6 6 6-6 6"/>');
  var LOCK = svg('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>');
  var LAYERS = svg('<path d="m12 4 8.5 4.5L12 13 3.5 8.5z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5M3.5 16.5 12 21l8.5-4.5"/>');

  // 1つの証の描画。枠の素材が読めなくても、紋章・タイプ名・段階・操作はそのまま使える（枠だけ消す）
  function proofHtml(x, size, reveal) {
    var frame = x.tier !== 'diagnosed' && x.ek ? '<img class="pr-frame" src="/assets/emblems/frames/' + x.kind + '/' + (x.tier === 'complete' ? 'complete' : 'analysis') + '/' + esc(x.ek) + '.png" alt="" aria-hidden="true" onerror="this.remove()">' : '';
    return '<span class="sc-proof k-' + x.kind + ' t-' + x.tier + (size ? ' ' + size : '') + (reveal ? ' sc-reveal' : '') + '" style="--c:' + esc(x.color) + '">' +
      (x.tier === 'complete' ? '<i class="pr-glow" aria-hidden="true"></i>' : '') + frame +
      '<img class="pr-emb" src="' + esc(x.emblem) + '" alt="' + esc((x.el ? x.el + 'の' : '') + KIND[x.kind].ja + 'の証・' + TIER[x.tier]) + '"></span>';
  }
  function tierHtml(x) { return '<span class="sc-tier t-' + x.tier + '" style="--c:' + esc(x.color) + '"><i aria-hidden="true"></i>' + TIER[x.tier] + '</span>'; }
  function nameHtml(x) { return '<span class="sc-nm">' + (x.label ? '<span class="type">' + x.label + '</span>' : '') + (x.code ? '<span class="code">' + esc(x.code) + '</span>' : '') + '</span>'; }
  function unknownHtml() { return '<p class="sc-unknown" role="status">購入状況を確認できません。<button type="button" class="mp-btn sc-btn-s" data-mp-refresh>再読み込み</button></p>'; }

  // 初回の完全解析解放：この端末で前に見た段階を覚えておき、完全解析に上がった記録だけ1回演出する。
  //   覚えた段階が無い（初めて開いた・保存できない）時は、今ある購入を静止のまま覚えるだけ。
  var SEEN_KEY = 'sc_proof_tiers_v1';
  function revealSet(H) {
    var prev = null, next = {}, out = {};
    try { prev = JSON.parse(localStorage.getItem(SEEN_KEY) || 'null'); } catch (e) { prev = null; }
    H.recs.forEach(function (x) {
      if (!x.id || !x.known) return;
      next[x.id] = x.tier;
      if (prev && x.tier === 'complete' && prev[x.id] !== 'complete') out[x.i] = true;
    });
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(Object.assign({}, prev || {}, next))); } catch (e) { /* 演出なしで続ける */ }
    return out;
  }

  function akHtml(kind, H, rev) {
    var K = KIND[kind], i = H.top[kind], x = i == null ? null : H.recs[i];
    if (!x) return '<div class="sc-ak locked"><span class="sc-ak-emb"><img class="sc-lockimg" src="' + HUB_LOCK[kind] + '" alt="未解放の' + K.ja + 'の証"></span>' +
      '<div class="t"><span class="en">' + K.en + '</span><b class="dg">' + K.ja + '</b><span class="dt">未診断・診断すると証が届きます</span></div>' +
      '<div class="sc-ak-acts"><a class="mp-btn sc-btn-s" href="' + K.start + '">' + K.ja + 'を受ける（無料）</a></div></div>';
    return '<div class="sc-ak t-' + x.tier + '" style="--c:' + esc(x.color) + '"><button type="button" class="sc-ak-emb" data-sc-group="' + esc(x.group) + '" aria-label="' + K.ja + 'の証の詳細を開く">' + proofHtml(x, 'lg', rev[x.i]) + '</button>' +
      '<div class="t"><span class="en">' + K.en + '</span><b class="dg">' + K.ja + '</b>' + nameHtml(x) + tierHtml(x) + '<span class="dt">' + (kind === 'element' && PUB.shown !== undefined ? '代表の証・' : '') + esc(x.date) + '</span></div>' +
      (!x.known ? unknownHtml() : x.main ? '<div class="sc-ak-read">' + x.main + x.sub + '</div>' : '') +
      '<div class="sc-ak-acts"><button type="button" class="sc-more-link" data-sc-group="' + esc(x.group) + '">記録を見る ›</button>' +
      (kind === 'element' ? '<button type="button" class="sc-more-link" data-sc-pub hidden>公開する診断を確認 ›</button>' : '') +
      (x.buy ? '<div class="sc-ak-buy">' + x.buy + '</div>' : '') + '</div></div>';
  }
  function collectionHtml(H) {
    var kinds = {}; H.groups.forEach(function (g) { kinds[g.kind] = 1; });
    var tiles = H.groups.map(function (g) {
      var x = H.recs[g.rep];
      return '<button type="button" data-sc-group="' + esc(g.key) + '" data-kind="' + g.kind + '" aria-label="' + esc((x.el || '') + 'の' + KIND[g.kind].ja + 'の証・' + TIER[x.tier] + '・記録' + g.recs.length + '件') + '">' +
        proofHtml(x, 'sm') + '<span>' + esc(x.el || '—') + '・' + TIER[x.tier] + '</span><span class="cnt">記録' + g.recs.length + '件</span></button>';
    }).join('');
    return '<div class="sc-label"><span class="en">COLLECTION</span><span class="ja">証のコレクション ' + H.groups.length + '</span></div>' +
      (kinds.element && kinds.jagan ? '<div class="sc-filter" role="group" aria-label="証の絞り込み"><button type="button" data-sc-filter="all" aria-pressed="true">すべて</button><button type="button" data-sc-filter="element" aria-pressed="false">元素診断</button><button type="button" data-sc-filter="jagan" aria-pressed="false">邪眼診断</button></div>' : '') +
      (tiles ? '<div class="sc-pcoll" id="sc-pcoll">' + tiles + '</div>' : '<p class="sc-empty-note">診断を受けると、ここに証が並びます。</p>');
  }
  function hubHtml(H, P, rev) {
    var h = '<p class="sc-kicker">MY ARCHIVE</p><h1 class="sc-ttl">私の記録</h1><p class="sc-lead">これまでに見つめてきた、あなた自身。</p>' + (P.notes || '');
    h += akHtml('element', H, rev) + akHtml('jagan', H, rev);
    // 診断回を選んで買う：今と同じ購入シート（#latest-upgrade-dialog）を直接開く（caOpenSheet）
    var buyRow = P.trigger ? '<div class="sc-frow"><button type="button" class="sc-frow-btn" data-sc-buy-open aria-haspopup="dialog" aria-controls="latest-upgrade-dialog">' + I.bag +
      '<span class="t"><b>過去の診断から購入</b><span>日付・タイプを選んで解析・完全解析へ</span></span>' + CHEV + '</button></div>' : '';
    h += '<div class="sc-flist">' +
      '<div class="sc-frow"><a href="#records">' + I.book + '<span class="t"><b>診断履歴</b><span>' + H.count + ' 件' + (H.latest ? '・最新 ' + esc(H.latest) : '') + '</span></span>' + CHEV + '</a></div>' +
      '<div class="sc-frow"><a href="#reports">' + LAYERS + '<span class="t"><b>マイレポート</b><span>自己解析 ' + H.shelf.length + ' 件' + (enabled() ? '・相性 <span id="sc-pair-count">…</span> 件' : '') + '</span></span>' + CHEV + '</a></div>' +
      buyRow + '</div>';
    h += collectionHtml(H);
    return h;
  }
  function metaText(x) { return KIND[x.kind].ja + ' ／ ' + [x.label, x.code ? esc(x.code) : ''].filter(Boolean).join(' ') + ' ／ ' + esc(x.date); }
  // マイレポートの本：表紙は段階で変える（完全解析＝金の縁・枠つきの証・COMPLETE と頁数、解析＝銀の細い縁・INSIGHT）。
  //   完全解析がまだの記録は、その下に完全解析の購入を強く出す（解析レポートが無い時は控えめに併記）
  var PAGES = { element: '全46ページ', jagan: '全23ページ' };
  var B_NAME = { element: '完全解析', jagan: '完全解析「DIPPER」' };
  function coverHtml(x) {
    var full = x.hasB;
    return '<span class="cover ' + (full ? 'cv-full' : 'cv-ins') + '" aria-hidden="true"><span class="cv-en">' + (full ? 'COMPLETE' : 'INSIGHT') + '</span>' +
      proofHtml(x, 'sm') + '<span class="cv-pg">' + (full ? PAGES[x.kind] : KIND[x.kind].ja) + '</span></span>';
  }
  function upsellHtml(x) {
    var h = '';
    if (x.buyB) h += '<div class="sc-up" style="--c:' + esc(x.color) + '"><span class="cover cv-full cv-lock" aria-hidden="true"><span class="cv-en">COMPLETE</span>' + LOCK + '<span class="cv-pg">' + PAGES[x.kind] + '</span></span>' +
      '<div class="t"><b>' + B_NAME[x.kind] + 'で、この記録を最後まで</b><span>' + PAGES[x.kind] + '・この記録の診断結果から作ります</span></div><div class="acts">' + x.buyB + '</div></div>';
    if (x.buyA) h += '<div class="sc-up sc-up-s"><span class="t"><b>' + (x.kind === 'jagan' ? '邪眼解析レポート' : '解析レポート') + 'はまだです</b></span><div class="acts">' + x.buyA + '</div></div>';
    return h;
  }
  function reportsHtml(H) {
    return '<a class="sc-back" href="#">‹ 私の記録</a><p class="sc-kicker">INSIGHTS</p><h1 class="sc-ttl">マイレポート</h1>' +
      '<div class="sc-label"><span class="en">SELF</span><span class="ja">自己解析</span></div>' +
      (H.shelf.length ? '<div class="sc-shelf">' + H.shelf.map(function (i) {
        var x = H.recs[i];
        return '<div class="sc-book' + (x.hasB ? ' is-full' : '') + '" style="--c:' + esc(x.color) + '">' + coverHtml(x) + '<div class="t"><b>' + esc(x.product) + '</b><span>' + metaText(x) + '</span></div><div class="acts">' + x.main + x.sub + '</div>' +
          (x.known ? upsellHtml(x) : '') + '</div>';
      }).join('') + '</div>' : '<p class="sc-empty-note">購入済みレポートはまだありません。</p>') +
      (H.unknown ? unknownHtml() : '') +
      (enabled() ? '<div id="sc-pair-records"></div>' : '');
  }

  // 証の詳細：同じ証を得た全診断回。各回の詳しい内容（スコア・異相など）は、診断履歴の記録そのもの（details#mp-rec-N）をここへ移して見せ、閉じたら元へ戻す
  var SHEET = { open: false, moved: [], scroll: 0, focus: null };
  function openGroup(root, key) {
    var H = CTX.H, g = null;
    if (!H) return;
    H.groups.forEach(function (x) { if (x.key === key) g = x; });
    if (!g) return;
    var sh = document.getElementById('sc-proof-sheet'); if (!sh) return;
    var x = H.recs[g.rep];
    SHEET.scroll = window.scrollY; SHEET.focus = document.activeElement;
    var h = '<div class="in" role="document"><button type="button" class="x" data-sc-close aria-label="閉じる">×</button><div class="hd">' + proofHtml(x, 'xl') +
      '<b style="font-size:12.5px;color:var(--sub);font-weight:400">' + KIND[x.kind].ja + '・記録' + g.recs.length + '件</b>' + nameHtml(x) + tierHtml(x) + '</div>';
    h += g.recs.map(function (i) {
      var y = H.recs[i];
      return '<div class="sc-srec" data-sc-rid="' + esc(y.id) + '" style="--c:' + esc(y.color) + '"><div class="m"><b>' + esc(y.date) + '</b>' + (i === 0 ? '<b class="sc-badge">最新</b>' : '') + (y.kind === 'element' && PUB.shown && y.id === PUB.shown ? SHOWN_BADGE : '') + '<span>' + y.summary + '</span></div>' +
        '<div class="sc-kv"><span class="k">証の段階</span>' + tierHtml(y) + '</div>' +
        '<div class="sc-kv"><span class="k">読めるレポート</span>' + (!y.known ? unknownHtml() : (y.main ? '<div class="reads">' + y.main + y.sub + '</div>' : '<span class="v">まだありません</span>')) + '</div>' +
        (y.known && (y.buyA || y.buyB) ? '<div class="sc-kv sc-buyx"><span class="k">まだ読んでいないレポート</span>' + upsellHtml(y) + '</div>' : '') +
        '<div class="sc-slot" data-sc-slot="' + i + '"></div></div>';
    }).join('');
    sh.innerHTML = h + '</div>';
    g.recs.forEach(function (i) {
      var d = document.getElementById('mp-rec-' + i), slot = sh.querySelector('[data-sc-slot="' + i + '"]');
      if (!d || !slot) return;
      var mark = document.createComment('sc-rec-' + i);
      d.parentNode.insertBefore(mark, d); slot.appendChild(d); d.classList.remove('sc-rest');
      SHEET.moved.push([d, mark]);
    });
    sh.hidden = false; SHEET.open = true; document.documentElement.style.overflow = 'hidden';
    var c = sh.querySelector('[data-sc-close]'); if (c) c.focus();
    track('starconnect_proof_open');
  }
  function closeGroup() {
    var sh = document.getElementById('sc-proof-sheet');
    if (!SHEET.open || !sh) return;
    SHEET.moved.forEach(function (p) { if (p[1].parentNode) { p[1].parentNode.insertBefore(p[0], p[1]); p[1].remove(); } });
    SHEET.moved = []; sh.hidden = true; sh.innerHTML = ''; SHEET.open = false; document.documentElement.style.overflow = '';
    if (CTX.root) collapseAgain(CTX.root);
    window.scrollTo(0, SHEET.scroll);
    if (SHEET.focus && SHEET.focus.focus) try { SHEET.focus.focus({ preventScroll: true }); } catch (e) { /* 続ける */ }
  }
  function filterColl(root, kind) {
    var bs = root.querySelectorAll('[data-sc-filter]');
    for (var i = 0; i < bs.length; i++) bs[i].setAttribute('aria-pressed', bs[i].getAttribute('data-sc-filter') === kind ? 'true' : 'false');
    var ts = root.querySelectorAll('#sc-pcoll > button[data-kind]');
    for (var j = 0; j < ts.length; j++) ts[j].hidden = kind !== 'all' && ts[j].getAttribute('data-kind') !== kind;
  }

  // parts：mypage.html が今と同じ関数で作った HTML。
  //   入口（私の記録）・診断履歴（#records：今のマイページの記録と購入の導線すべて）・購入済みレポート（#reports）の3画面
  function shell(parts) {
    var P = parts || {};
    var H = P.hub || { recs: [], groups: [], top: { element: null, jagan: null }, shelf: [], count: 0, latest: '', unknown: false };
    CTX.H = H;
    SHEET.open = false; SHEET.moved = [];
    document.documentElement.style.overflow = '';
    var rev = revealSet(H);
    theme();
    return '<style>' + STYLE + HUB_CSS + '</style>' + appbarHtml() +
      '<div class="sc-v" data-sc-view="hub">' + hubHtml(H, P, rev) + (enabled() ? cardHtml() : (P.traveler || '')) + (P.rediag || '') +
      '<div class="sc-flist sc-acc-link"><div class="sc-frow"><a href="#account">' + I.gear + '<span class="t"><b>アカウント・ログイン方法</b><span>ログイン方法の連携・解除、ログアウト</span></span>' + CHEV + '</a></div></div></div>' +
      '<div class="sc-v" data-sc-view="records" hidden><a class="sc-back" href="#">‹ 私の記録</a><p class="sc-kicker">HISTORY</p><div class="sc-htop"><h1 class="sc-ttl">診断履歴</h1>' + (P.trigger || '') + '</div>' + (P.latest || '') + historyHtml(H) + (P.records || '') + '</div>' +
      '<div class="sc-v" data-sc-view="reports" hidden>' + reportsHtml(H) + '</div>' +
      '<div class="sc-v" data-sc-view="account" hidden><a class="sc-back" href="#">‹ 私の記録</a><p class="sc-kicker">ACCOUNT</p><h1 class="sc-ttl">アカウント・ログイン方法</h1>' + (P.account || '') + '</div>' +
      '<div class="sc-sheet" id="sc-proof-sheet" role="dialog" aria-modal="true" aria-label="証の詳細" hidden></div>' +
      '<div class="sc-sheet" id="sc-pub-sheet" role="dialog" aria-modal="true" aria-label="公開する診断を確認" hidden></div>' +
      (P.sheet || '') + tabbarHtml();
  }
  // 診断履歴：最新の結果（今の LATEST の部品）の下に、日付の新しい順の全記録
  function historyHtml(H) {
    if (!H.recs.length) return '';
    return '<div class="sc-label"><span class="en">ALL RECORDS</span><span class="ja">日付の新しい順 ' + H.recs.length + ' 件</span></div>';
  }
  // 画面の切り替え（URL の # で。購入・ログインの往復から戻った時は診断履歴を出す）
  function viewOf() {
    var h = location.hash || '';
    if (h === '#records') return 'records';
    if (h === '#reports') return 'reports';
    if (h === '#account') return 'account';
    if (location.search.length > 1 || /reg=|recover|buy/.test(h)) return 'records';
    return 'hub';
  }
  function showView(root, v, keepScroll) {
    var vs = root.querySelectorAll('.sc-v');
    for (var i = 0; i < vs.length; i++) vs[i].hidden = vs[i].getAttribute('data-sc-view') !== v;
    if (!keepScroll) window.scrollTo(0, 0);
    CTX.view = v;
  }

  // 過去の記録：新しい3件を出し、残りは「すべて見る」で開く。
  //   購入・納品・ログインの往復から戻った時（URL に手がかりがある時）や、記録が開かれた時（記録章・復元）は全部出す
  var SHOW = 3;
  function showAllRecords(root) {
    CTX.showAll = true;
    var sec = root.querySelector('.sc-collapsed'); if (sec) sec.classList.remove('sc-collapsed');
    var b = root.querySelector('.sc-more'); if (b) b.remove();
  }
  function collapseAgain(root) {
    var sec = document.getElementById('mp-rec-h'); sec = sec && sec.closest('section');
    if (!sec) return;
    var recs = sec.querySelectorAll(':scope > details.mp-rec');
    for (var i = SHOW; i < recs.length; i++) recs[i].classList.add('sc-rest');
  }
  function collapseRecords(root) {
    var sec = document.getElementById('mp-rec-h'); sec = sec && sec.closest('section');
    if (!sec) return;
    var recs = sec.querySelectorAll(':scope > details.mp-rec');
    for (var i = SHOW; i < recs.length; i++) recs[i].classList.add('sc-rest');
    var force = location.search.length > 1 || /reg=|recover/.test(location.hash || '');
    if (recs.length <= SHOW || CTX.showAll || force) return;
    sec.classList.add('sc-collapsed');
    sec.insertAdjacentHTML('beforeend', '<button type="button" class="mp-btn full sc-more">残り' + (recs.length - SHOW) + '件を見る</button>');
  }

  // 「公開する診断を確認」：私のページがある人だけ。保存の前に、公開される記録（日付・タイプ）と実際に出る文を見せる。
  //   公開するのはタイプ名だけ（同意の範囲）。サーバーは確かめた記録と違えば保存しない（save の diagnosisRecordId）
  var PUB = { shown: null, p: null, pv: null };
  function setPub(p, pv, shown) {
    PUB.p = p; PUB.pv = pv || null; PUB.shown = shown || null;
    markShown();
    var b = CTX.root && CTX.root.querySelector('[data-sc-pub]');
    if (!b) return;
    b.hidden = !p;
  }
  // 私のページに出している記録（本人にだけ「展示中」と出す）
  var SHOWN_BADGE = '<b class="sc-badge sc-shown">私のページに展示中</b>';
  function markShown() {
    var root = CTX.root, H = CTX.H; if (!root || !H) return;
    var old = root.querySelectorAll('.sc-shown'); for (var k = 0; k < old.length; k++) old[k].remove();
    if (!PUB.shown) return;
    H.recs.forEach(function (x) {
      if (x.kind !== 'element' || x.id !== PUB.shown) return;
      var m = root.querySelector('#mp-rec-' + x.i + ' > summary .sc-rmeta'); if (m) m.insertAdjacentHTML('beforeend', ' ' + SHOWN_BADGE);
    });
  }
  function pubSheet() {
    var sh = document.getElementById('sc-pub-sheet'); if (!sh) return;
    var d = PUB.p && PUB.p.profile && PUB.p.profile.diagnosis, on = !!(d && d.consented && d.label), pv = PUB.pv;
    var h = '<div class="in" role="document"><button type="button" class="x" data-sc-pub-close aria-label="閉じる">×</button><div class="hd"><b style="font-size:16px">公開する診断を確認</b>' +
      '<span class="sc-tier"><i aria-hidden="true"></i>' + (on ? '私のページで公開中：' + esc(d.label) : '今は公開していません') + '</span></div>';
    if (pv) {
      h += '<div class="sc-srec"><div class="m"><b>公開される記録（最新の元素診断）</b><span>元素診断 ／ ' + esc(pv.date) + ' ／ ' + esc(pv.type) + '</span></div>' +
        '<div class="m"><b>私のページに出る文</b></div><p style="margin:0;padding:10px 12px;border:1px solid var(--line2);border-radius:10px">診断から分かる私：' + esc(pv.text) + '</p>' +
        '<p class="sc-empty-note">上の「代表の証」は、いちばん進んだ段階の記録です。私のページに出すのは、最新の元素診断です。そのため名前が違うことがあります。</p>' +
        '<p class="sc-empty-note">出るのはタイプ名・元素・武器・国と5つの傾向です。診断コード・点数・購入した段階・邪眼診断の結果は出ません。</p></div>';
    } else h += '<p class="sc-empty-note">私のページに出せる元素診断の記録が見つかりませんでした。</p>';
    h += '<div class="reads" style="display:grid;gap:8px;margin-top:14px">' + (pv ? '<button type="button" class="mp-btn" data-sc-pub-save="1">' + (on ? 'この内容で公開し直す' : 'この内容で公開する') + '</button>' : '') +
      (on ? '<button type="button" class="mp-btn sc-btn-s" data-sc-pub-save="0">公開をやめる</button>' : '') + '<p class="sc-pub-msg sc-empty-note" role="status"></p></div></div>';
    sh.innerHTML = h; sh.hidden = false; document.documentElement.style.overflow = 'hidden';
    var c = sh.querySelector('[data-sc-pub-close]'); if (c) c.focus();
  }
  function closePub() { var sh = document.getElementById('sc-pub-sheet'); if (!sh || sh.hidden) return; sh.hidden = true; sh.innerHTML = ''; document.documentElement.style.overflow = ''; }
  async function savePub(b) {
    var on = b.getAttribute('data-sc-pub-save') === '1';
    var msg = document.querySelector('#sc-pub-sheet .sc-pub-msg');
    b.disabled = true;
    var r = await api('save', on ? { showDiagnosis: true, diagnosisRecordId: PUB.pv && PUB.pv.recordId } : { showDiagnosis: false });
    b.disabled = false;
    if (r.status === 200) {
      track(on ? 'starconnect_proof_show' : 'starconnect_proof_hide');
      if (PUB.p && r.j && r.j.profile) PUB.p = r.j.profile;
      PUB.shown = on && PUB.pv ? PUB.pv.recordId : null; markShown();
      if (msg) msg.textContent = on ? '保存しました。私のページに「' + (PUB.pv ? PUB.pv.text : '') + '」が出ます。' : '保存しました。私のページに診断は出ません。';
      return;
    }
    if (r.j && r.j.error === 'record_changed') { var m = await api('me'); if (m.status === 200 && m.j) { setPub(m.j.profile || null, m.j.diagnosisPreview, m.j.shownRecordId); pubSheet(); } msg = document.querySelector('#sc-pub-sheet .sc-pub-msg'); if (msg) msg.textContent = '最新の診断が変わりました。内容を確かめてから、もう一度保存してください。'; return; }
    if (msg) msg.textContent = r.j && r.j.error === 'no_diagnosis' ? '私のページに出せる元素診断の記録が見つかりませんでした。' : '保存できませんでした。時間をおいてもう一度お試しください。';
  }
  async function loadCard() {
    var r = await api('me');
    var p = r.status === 200 && r.j && r.j.profile;
    setPub(p || null, r.status === 200 && r.j ? r.j.diagnosisPreview : null, r.status === 200 && r.j ? r.j.shownRecordId : null);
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
  // 二人の相性解析：成功した時は毎回数え直す（拒否のあとも件数が残らない）。通信の失敗は「読み込めませんでした」と分ける
  async function loadPairList() {
    setHtml('sc-pair-records', '<section><div class="sc-label"><span class="en">PAIR</span><span class="ja">二人の相性解析</span></div><p class="sc-empty-note" role="status">確認中…</p></section>');
    var r = await api('pair-list');
    var cnt = document.getElementById('sc-pair-count');
    if (r.status !== 200 || !r.j || !Array.isArray(r.j.reports)) {
      if (cnt) cnt.textContent = '—';
      setHtml('sc-pair-records', '<section><div class="sc-label"><span class="en">PAIR</span><span class="ja">二人の相性解析</span></div><p class="sc-unknown" role="status">読み込めませんでした。<button type="button" class="mp-btn sc-btn-s" data-sc-pair-retry>再試行</button></p></section>');
      return;
    }
    var reps = r.j.reports;
    if (cnt) cnt.textContent = String(reps.length);
    var bought = reps.filter(function (x) { return x.perspective === 'buyer'; }).length;
    setHtml('sc-pair-records', '<section><div class="sc-label"><span class="en">PAIR</span><span class="ja">二人の相性解析</span></div>' +
      (reps.length ? '<p class="sc-empty-note">購入 ' + bought + ' 件・届いた ' + (reps.length - bought) + ' 件</p>' + reps.map(function (x) {
        var who = x.otherMissing ? '相手情報を取得できません' : esc(x.otherName) + 'さんとの相性解析';
        return '<div class="sc-person"><div><b>' + who + '</b><br><span class="sc-muted">' + (x.perspective === 'subject' ? '届いたレポート（無料）' : '購入したレポート') + '・購入日 ' + esc(x.paidOn || '') + '</span></div><div class="sc-row"><a class="mp-btn sc-btn-s" href="/seien.html#/realpair/' + esc(x.orderId) + '">読む</a>' +
          (x.perspective === 'subject' ? '<button type="button" class="mp-btn sc-btn-s" data-sc-refuse="' + esc(x.orderId) + '">受け取らない</button>' : '') + '</div></div>';
      }).join('') : '<p class="sc-empty-note">まだありません。相手のページ（つながり）の「二人の共通点を見る」から。</p>') + '</section>');
  }

  function wire(root) {
    root.addEventListener('click', async function (e) {
      var tg = e.target && e.target.closest ? e.target : null;
      if (!tg) return;
      if (tg.closest('[data-sc-close]') || tg.id === 'sc-proof-sheet') { e.preventDefault(); closeGroup(); return; }
      var grp = tg.closest('[data-sc-group]');
      if (grp) { e.preventDefault(); openGroup(root, grp.getAttribute('data-sc-group')); return; }
      var flt = tg.closest('[data-sc-filter]');
      if (flt) { e.preventDefault(); filterColl(root, flt.getAttribute('data-sc-filter')); return; }
      var pub = tg.closest('[data-sc-pub]');
      if (pub) { e.preventDefault(); pubSheet(); return; }
      if (tg.closest('[data-sc-pub-close]') || tg.id === 'sc-pub-sheet') { e.preventDefault(); closePub(); return; }
      var ps = tg.closest('[data-sc-pub-save]');
      if (ps) { e.preventDefault(); savePub(ps); return; }
      if (tg.closest('[data-sc-pair-retry]')) { e.preventDefault(); loadPairList(); return; }
      var bo = tg.closest('[data-sc-buy-open]');
      if (bo) { e.preventDefault(); if (typeof window.caOpenSheet === 'function') window.caOpenSheet({ returnFocus: bo }); return; }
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
    }, true);
  }

  // 入口から診断履歴へ（戻るボタンで入口に戻れるよう、履歴に積む）
  function go(root, v) {
    if (CTX.view === v) return;
    try { history.pushState(null, '', v === 'hub' ? location.pathname + location.search : '#' + v); } catch (e) { /* 続ける */ }
    showView(root, v);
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

  // ショップ・カード（/seien）へ渡す、本人の記録の要約（私の記録と同じ計算の結果）。
  //   診断回・段階・購入済みの商品だけ。回答・点数・メールは入れない。同じ端末の同じ本人だけが読む（uid で照合）
  var SNAP_KEY = 'sc_records_v1';
  function uidOf(tok) {
    try { var p = String(tok || '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); return String(JSON.parse(decodeURIComponent(escape(atob(p)))).sub || ''); } catch (e) { return ''; }
  }
  function writeSnap(ctx) {
    var H = CTX.H, tk = ctx && ctx.token;
    if (!H || typeof tk !== 'function') return Promise.resolve(false);
    return Promise.resolve(tk()).then(function (tok) {
      var uid = uidOf(tok); if (!uid) return false;
      var recs = H.recs.map(function (x) {
        return { id: x.id, kind: x.kind, date: x.date, t: x.t, label: x.label, code: x.code, el: x.el, ek: x.ek, color: x.color, tier: x.tier, known: x.known, hasA: x.hasA, hasB: x.hasB, emblem: x.emblem };
      });
      try { localStorage.setItem(SNAP_KEY, JSON.stringify({ v: 1, uid: uid, at: Date.now(), recs: recs })); } catch (e) { return false; }
      return true;
    }).catch(function () { return false; });
  }
  // ショップから記録を確かめに来た時：要約を書いたら、元のショップの画面へ戻す
  function snapBack() {
    var h = ''; try { h = sessionStorage.getItem('sc_snap_back') || ''; sessionStorage.removeItem('sc_snap_back'); } catch (e) { return false; }
    if (!/^#\/[\w\/%\-.:]*$/.test(h)) return false;
    location.replace(SEIEN + h);
    return true;
  }
  // ショップの「購入へ」「読む」から：その診断回の証の詳細を開き、該当の行を見せる（購入・閲覧は今のボタンのまま）
  function openFromHash(root) {
    var m = /^#sc-rec=([A-Za-z0-9_-]{1,80})(?:&p=(a|b))?$/.exec(location.hash || '');
    if (!m || !CTX.H) return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* 続ける */ }
    var x = null; CTX.H.recs.forEach(function (y) { if (y.id === m[1]) x = y; });
    if (!x) return;
    showView(root, 'hub');
    openGroup(root, x.group);
    var sh = document.getElementById('sc-proof-sheet'), row = sh && sh.querySelector('[data-sc-rid="' + m[1].replace(/"/g, '') + '"]');
    if (!row) return;
    row.classList.add('sc-hl');
    try { row.scrollIntoView({ block: 'center' }); } catch (e) { /* 続ける */ }
  }

  // mypage.html から：描画した後に呼ぶ
  function start(root, ctx) {
    CTX.root = root; CTX.token = ctx && ctx.token;
    if (ctx && ctx.empty) CTX.H = { recs: [], groups: [], top: { element: null, jagan: null }, shelf: [], count: 0, latest: '', unknown: false };
    if (returnToSeien()) return;
    var snapP = writeSnap(ctx);
    if ((function () { try { return !!sessionStorage.getItem('sc_snap_back'); } catch (e) { return false; } })()) { snapP.then(function () { snapBack(); }); return; }
    var tl = document.querySelector('.wrap > .top-link'); if (tl) tl.style.display = 'none';   // 上の見出し（星縁）があるので、TOPへの小さなリンクは出さない
    if (!root.__scWired) {
      root.__scWired = true; wire(root);
      window.addEventListener('hashchange', function () { closeGroup(); showView(root, viewOf()); });
      document.addEventListener('keydown', function (e) { if (e.key !== 'Escape') return; if (SHEET.open) closeGroup(); closePub(); });
    }
    // 描き直し（購入状態の確認など）の時は、今の画面のまま・位置もそのまま
    showView(root, CTX.view && CTX.redraw ? CTX.view : viewOf(), !!CTX.redraw);
    CTX.redraw = true;
    decorateRecords(root);
    collapseRecords(root);
    // ログイン方法の連携・解除の知らせがある時（連携から戻った時）は、アカウントの画面を開いて見せる
    var msg = document.getElementById('mpLoginMsg');
    if (msg && msg.textContent.trim() && CTX.view === 'hub') showView(root, 'account');
    track('starconnect_page_records');
    if (enabled()) { loadPairList(); loadCard(); }
    openFromHash(root);
  }
  // 診断履歴の各回：日付・診断名・タイプ（コード）・読める商品を見出しに添える（記録そのもの・購入の導線は今のまま）
  function decorateRecords(root) {
    var H = CTX.H; if (!H) return;
    H.recs.forEach(function (x) {
      var d = root.querySelector('#mp-rec-' + x.i + ' > summary');
      if (!d || d.querySelector('.sc-rmeta')) return;
      var reads = !x.known ? '購入状況を確認できません' : [x.hasB ? (x.kind === 'jagan' ? 'DIPPER' : '完全解析') : '', x.hasA ? (x.kind === 'jagan' ? '邪眼解析レポート' : '解析レポート') : ''].filter(Boolean).join('・');
      d.insertAdjacentHTML('beforeend', '<span class="sc-rmeta">' + KIND[x.kind].ja + (x.label ? ' ／ ' + x.label + (x.code ? ' ' + esc(x.code) : '') : '') +
        (reads ? ' ／ 読める：' + esc(reads) : '') + (x.i === 0 ? ' <b class="sc-badge">最新</b>' : '') + '</span>');
    });
    markShown();
  }

  window.StarConnect = { enabled: enabled, shell: shell, start: start, proofHtml: proofHtml, css: function () { return HUB_CSS; } };
})();

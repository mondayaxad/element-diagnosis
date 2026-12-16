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
  // ---------- 私の記録（v52b）：証のカード・コレクション・入口 ----------
  //   材料（段階・購入の行・価格）は mypage.html の mpHubData が今のマイページの関数で作る。ここでは並べるだけ。
  var HUB_CSS =
    'html.sc-theme{--line:rgba(214,224,232,.13);--line2:rgba(214,224,232,.24);--surface:#101921;--surface3:#1a2833;--silver:#d9e1e7;--text:#e8edf1;--sub:#a9b5be;--faint:#72818d;--ac:#9fb4c2;--sc-bg:#0a0f15;--serif:"Cormorant Garamond","Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif}' +
    '.sc-v[hidden]{display:none!important}' +
    '.sc-kicker{font-size:11px;letter-spacing:.24em;color:var(--faint);margin:16px 0 2px}.sc-ttl{font-family:var(--serif);font-size:26px;font-weight:600;letter-spacing:.06em;margin:4px 0 6px;line-height:1.35;color:var(--text)}.sc-lead{margin:0 0 6px;font-size:13.5px;color:var(--sub)}' +
    '.sc-back{display:inline-flex;align-items:center;gap:4px;margin:2px 0 6px;color:var(--sub);text-decoration:none;font-size:13px}' +
    '.sc-proof{position:relative;display:inline-grid;place-items:center;width:52px;height:52px;flex:none;isolation:isolate}.sc-proof img{position:relative;z-index:1;width:100%;height:100%;object-fit:contain;display:block}' +
    '.sc-proof .pr-glow{position:absolute;inset:-6%;border-radius:50%;z-index:0;pointer-events:none}.sc-proof.t-diagnosed img{filter:saturate(.85) brightness(.92)}' +
    '.sc-proof.t-analyzed .pr-glow{background:radial-gradient(closest-side,color-mix(in srgb,var(--c) 34%,transparent),transparent 72%);box-shadow:0 0 0 1px rgba(217,225,231,.34)}.sc-proof.t-analyzed img{filter:drop-shadow(0 0 5px color-mix(in srgb,var(--c) 45%,transparent))}' +
    '.sc-proof.t-complete .pr-glow{background:radial-gradient(closest-side,color-mix(in srgb,var(--c) 22%,transparent),transparent 70%);box-shadow:0 0 0 1px rgba(236,241,245,.7),0 0 0 4px var(--sc-bg),0 0 0 5px rgba(222,230,236,.34)}.sc-proof.t-complete img{filter:drop-shadow(0 0 3px color-mix(in srgb,var(--c) 55%,transparent))}' +
    '.sc-proof .pr-orn{position:absolute;inset:-12%;z-index:2;pointer-events:none}.sc-proof .pr-orn b{position:absolute;width:5px;height:5px;background:#e6edf2;transform:rotate(45deg)}' +
    '.sc-proof .pr-orn b:nth-child(1){top:0;left:calc(50% - 2.5px)}.sc-proof .pr-orn b:nth-child(2){bottom:0;left:calc(50% - 2.5px)}.sc-proof .pr-orn b:nth-child(3){left:0;top:calc(50% - 2.5px)}.sc-proof .pr-orn b:nth-child(4){right:0;top:calc(50% - 2.5px)}' +
    '.sc-proof.sm{width:44px;height:44px}.sc-proof.sm .pr-orn b{width:3.5px;height:3.5px}' +
    '.sc-ak{display:grid;grid-template-columns:96px 1fr;gap:6px 14px;align-items:center;margin:14px 0;padding:16px;border:1px solid var(--line2);border-radius:18px;background:linear-gradient(150deg,color-mix(in srgb,var(--c,var(--ac)) 10%,var(--surface)),var(--surface) 70%)}' +
    '.sc-ak-emb{width:96px;height:96px;display:grid;place-items:center;border:0;background:transparent;padding:0;cursor:pointer}.sc-ak-emb .sc-proof{width:92px;height:92px}.sc-lockimg{width:78px;height:78px;filter:grayscale(1) brightness(.45);opacity:.7}' +
    '.sc-ak .t{display:grid;gap:2px;min-width:0}.sc-ak .en{font-family:var(--serif);font-size:11px;letter-spacing:.24em;color:var(--faint)}.sc-ak .t b{font-size:13px;color:var(--sub);font-weight:400}' +
    '.sc-ak .type{font-family:var(--serif);font-size:21px;letter-spacing:.06em;color:var(--text);overflow-wrap:anywhere}.sc-ak .st{font-size:12.5px;color:var(--silver)}.sc-ak.t-analyzed .st,.sc-ak.t-complete .st{color:color-mix(in srgb,var(--c) 60%,white)}.sc-ak .nx{font-size:11.5px;color:var(--faint)}' +
    '.sc-ak-acts{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding-top:10px;border-top:1px solid var(--line);margin-top:6px}.sc-ak.locked .sc-ak-acts{border-top:0;padding-top:0}' +
    '.sc-ak-acts .sc-more-link{display:inline-flex;align-items:center;border:0;background:transparent;color:var(--text);font-size:13.5px;padding:0;cursor:pointer}' +
    '.sc-ak-buy{flex-basis:100%;display:grid;gap:6px}.sc-ak-buy .mp-btn{width:100%}.sc-ak-buy .mp-rec-sample{font-size:12px;color:var(--sub);text-align:center}' +
    '.sc-pub{margin-left:auto;display:inline-flex;align-items:center;gap:8px;border:0;background:transparent;color:var(--sub);font-size:12.5px;padding:4px 0;cursor:pointer}' +
    '.sc-pub i{position:relative;width:34px;height:20px;border-radius:999px;background:var(--surface3);border:1px solid var(--line2);transition:background .2s}.sc-pub i::after{content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:var(--sub);transition:transform .2s}' +
    '.sc-pub[aria-pressed="true"]{color:var(--text)}.sc-pub[aria-pressed="true"] i{background:color-mix(in srgb,var(--c,var(--ac)) 45%,var(--surface3))}.sc-pub[aria-pressed="true"] i::after{transform:translateX(14px);background:#fff}' +
    '.sc-label{display:flex;align-items:baseline;gap:10px;margin:30px 0 12px}.sc-label .en{font-family:var(--serif);font-size:14px;letter-spacing:.22em;color:var(--silver)}.sc-label .ja{font-size:12px;color:var(--faint);padding-left:10px;border-left:1px solid var(--line2)}' +
    '.sc-pcoll{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:10px 0 18px}.sc-pcoll > button,.sc-pcoll .pc-lock{display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 2px;border:1px solid var(--line);border-radius:12px;background:transparent;color:var(--sub);font-size:10.5px;cursor:pointer;font-family:inherit}' +
    '.sc-pcoll .pc-lock{border-style:dashed;justify-content:center;color:var(--faint);cursor:default}.sc-pcoll .pc-lock svg{width:18px;height:18px}' +
    '.sc-flist{border-top:1px solid var(--line);margin:4px 0 10px}.sc-frow{display:flex;align-items:center;gap:14px;border-bottom:1px solid var(--line)}' +
    '.sc-frow > a{flex:1;min-width:0;display:flex;align-items:center;gap:14px;padding:14px 0;text-decoration:none;color:var(--text)}.sc-frow > a > svg{width:22px;height:22px;color:var(--sub);flex:none}.sc-frow > a > svg:last-child{margin-left:auto;width:18px;height:18px;color:var(--faint)}' +
    '.sc-frow .t{flex:1;min-width:0}.sc-frow .t b{display:block;font-size:16px;font-weight:500}.sc-frow .t > span{display:block;font-size:13px;color:var(--sub);margin-top:2px}' +
    '.sc-rep{display:grid;grid-template-columns:48px 1fr;gap:4px 14px;align-items:center;padding:14px 0;border-bottom:1px solid var(--line)}.sc-rep .t b{display:block;font-size:15.5px;font-weight:500;color:var(--text)}.sc-rep .t span{font-size:13px;color:var(--sub)}' +
    '.sc-rep .acts{grid-column:1/-1;display:grid;gap:6px}.sc-rep .acts .mp-btn{width:100%}.sc-empty-note{font-size:13px;color:var(--sub);margin:4px 0 0}';

  var HUB_LOCK = { element: '/assets/emblems/2026-autumn/record/anemo.png', jagan: '/assets/emblems/jagan/record/anemo.png' };
  var KIND = { element: { en: 'ELEMENT', ja: '元素診断', start: '/?start=1' }, jagan: { en: 'JAGAN', ja: '邪眼診断', start: '/jagan/' } };
  var TIER_STATUS = { diagnosed: '診断済み', analyzed: '解析解放済み', complete: '完全解析解放済み' };
  var TIER_NEXT = { diagnosed: '解析すると、証が覚醒します', analyzed: '完全解析で、証が完成します', complete: 'この証は完成しています' };
  var TIER_SHORT = { diagnosed: '診断済み', analyzed: '解析', complete: '完全解析' };
  var CHEV = svg('<path d="m9 6 6 6-6 6"/>');
  var LOCK = svg('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>');
  var LAYERS = svg('<path d="m12 4 8.5 4.5L12 13 3.5 8.5z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5M3.5 16.5 12 21l8.5-4.5"/>');
  var EYE = svg('<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>');

  function proofHtml(x, size) {
    return '<span class="sc-proof t-' + x.tier + (size ? ' ' + size : '') + '" style="--c:' + esc(x.color) + '"><i class="pr-glow"></i><img src="' + esc(x.emblem) + '" alt="' + esc(x.el + 'の証・' + TIER_SHORT[x.tier]) + '">' +
      (x.tier === 'complete' ? '<i class="pr-orn"><b></b><b></b><b></b><b></b></i>' : '') + '</span>';
  }
  function akHtml(kind, x) {
    var K = KIND[kind];
    if (!x) return '<div class="sc-ak locked"><span class="sc-ak-emb"><img class="sc-lockimg" src="' + HUB_LOCK[kind] + '" alt="未解放の' + K.ja + 'の証"></span>' +
      '<div class="t"><span class="en">' + K.en + '</span><b>' + K.ja + '</b><span class="st">未診断・診断すると証が届きます</span></div>' +
      '<div class="sc-ak-acts"><a class="mp-btn sc-btn-s" href="' + K.start + '">' + K.ja + 'を受ける（無料）</a></div></div>';
    return '<div class="sc-ak t-' + x.tier + '" style="--c:' + esc(x.color) + '"><button type="button" class="sc-ak-emb" data-sc-rec="' + x.i + '" aria-label="' + K.ja + 'の記録を開く">' + proofHtml(x) + '</button>' +
      '<div class="t"><span class="en">' + K.en + '</span><b>' + K.ja + '</b><span class="type">' + x.label + '</span><span class="st">' + TIER_STATUS[x.tier] + '</span><span class="nx">' + TIER_NEXT[x.tier] + '</span></div>' +
      '<div class="sc-ak-acts"><button type="button" class="sc-more-link" data-sc-rec="' + x.i + '">' + (x.tier === 'diagnosed' ? '記録を見る' : 'レポートを読む') + ' ›</button>' +
      (kind === 'element' ? '<button type="button" class="sc-pub" data-sc-pub aria-pressed="false" hidden><i></i>ページに飾る</button>' : '') +
      (x.acts ? '<div class="sc-ak-buy">' + x.acts + '</div>' : '') + '</div></div>';
  }
  function hubHtml(H, P) {
    var h = '<p class="sc-kicker">MY ARCHIVE</p><h1 class="sc-ttl">私の記録</h1><p class="sc-lead">これまでに見つめてきた、あなた自身。</p>' + (P.notes || '');
    h += akHtml('element', H.element) + akHtml('jagan', H.jagan);
    h += '<div class="sc-label"><span class="en">COLLECTION</span><span class="ja">証のコレクション ' + H.all.length + '</span></div><div class="sc-pcoll">' +
      H.all.map(function (x) { return '<button type="button" data-sc-rec="' + x.i + '">' + proofHtml(x, 'sm') + '<span>' + esc(x.el) + '・' + TIER_SHORT[x.tier] + '</span></button>'; }).join('') +
      '<span class="pc-lock">' + LOCK + '<span>次の証</span></span></div>';
    h += '<div class="sc-flist">' +
      '<div class="sc-frow"><a href="#records">' + I.book + '<span class="t"><b>診断履歴</b><span>' + H.count + ' 件' + (H.latest ? '・最新 ' + esc(H.latest) : '') + '</span></span>' + CHEV + '</a></div>' +
      (H.count ? '<div class="sc-frow"><a href="#records" data-sc-upgrade>' + I.bag + '<span class="t"><b>過去の診断から購入</b><span>日付・タイプを選んで解析・完全解析へ</span></span>' + CHEV + '</a></div>' : '') +
      '<div class="sc-frow"><a href="#reports">' + LAYERS + '<span class="t"><b>購入済みレポート</b><span>解析・完全解析・相性 <span id="sc-rep-count">' + H.reports.length + '</span> 件</span></span>' + CHEV + '</a></div>' +
      '<div class="sc-frow"><a href="' + SEIEN + '#/settings">' + EYE + '<span class="t"><b>ページに出す傾向</b><span>私のページに出す診断の内容を選ぶ</span></span>' + CHEV + '</a></div></div>';
    return h;
  }
  function reportsHtml(H) {
    return '<a class="sc-back" href="#">‹ 私の記録</a><p class="sc-kicker">INSIGHTS</p><h1 class="sc-ttl">購入済みレポート</h1>' +
      '<div class="sc-label"><span class="en">SELF</span><span class="ja">自己解析</span></div>' +
      (H.reports.length ? H.reports.map(function (x) {
        return '<div class="sc-rep">' + proofHtml(x, 'sm') + '<div class="t"><b>' + esc(x.title) + '</b><span>' + (x.label ? x.label + '・' : '') + esc(x.date) + '</span></div><div class="acts">' + x.read + '</div></div>';
      }).join('') : '<p class="sc-empty-note">まだありません。診断履歴の各記録から購入できます。</p>') +
      '<div id="sc-pair-records"></div>';
  }
  // parts：mypage.html が今と同じ関数で作った HTML。
  //   入口（私の記録）・診断履歴（#records：今のマイページの記録と購入の導線すべて）・購入済みレポート（#reports）の3画面
  function shell(parts) {
    var P = parts || {};
    var H = P.hub || { element: null, jagan: null, all: [], reports: [], count: 0, latest: '' };
    theme();
    return '<style>' + STYLE + HUB_CSS + '</style>' + appbarHtml() +
      '<div class="sc-v" data-sc-view="hub">' + hubHtml(H, P) + cardHtml() + (P.rediag || '') +
      (P.account ? '<details class="sc-fold" id="sc-acc-fold"' + (CTX.accOpen ? ' open' : '') + '><summary>アカウント・ログイン方法</summary>' + P.account + '</details>' : '') + '</div>' +
      '<div class="sc-v" data-sc-view="records" hidden><a class="sc-back" href="#">‹ 私の記録</a>' + (P.top || '') + (P.archive ? '' : '<h1 class="sc-title">診断履歴</h1>') +
      (P.archive || '') + (P.latest || '') + (P.collection || '') + (P.records || '') + '</div>' +
      '<div class="sc-v" data-sc-view="reports" hidden>' + reportsHtml(H) + '</div>' +
      (P.sheet || '') + tabbarHtml();
  }

  // 画面の切り替え（URL の # で。購入・ログインの往復から戻った時は診断履歴を出す）
  function viewOf() {
    var h = location.hash || '';
    if (h === '#records') return 'records';
    if (h === '#reports') return 'reports';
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

  // 「ページに飾る」：私のページがある人だけ。私のページに元素診断の結果（最新の記録）を出すかどうか（save の showDiagnosis）
  function setPub(p) {
    var b = CTX.root && CTX.root.querySelector('[data-sc-pub]');
    if (!b) return;
    if (!p) { b.hidden = true; return; }
    var d = p.profile && p.profile.diagnosis;
    b.hidden = false;
    b.setAttribute('aria-pressed', d && d.consented ? 'true' : 'false');
  }
  async function togglePub(b) {
    var on = b.getAttribute('aria-pressed') !== 'true';
    b.disabled = true;
    var r = await api('save', { showDiagnosis: on });
    b.disabled = false;
    if (r.status === 200) { b.setAttribute('aria-pressed', on ? 'true' : 'false'); track(on ? 'starconnect_proof_show' : 'starconnect_proof_hide'); }
    else window.alert(r.j && r.j.error === 'no_diagnosis' ? '私のページに出せる元素診断の記録が見つかりませんでした。' : '保存できませんでした。時間をおいてもう一度お試しください。');
  }
  async function loadCard() {
    var r = await api('me');
    var p = r.status === 200 && r.j && r.j.profile;
    setPub(p || null);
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
    var cnt = document.getElementById('sc-rep-count');
    if (cnt && reps.length && !cnt.getAttribute('data-sc-added')) { cnt.textContent = String(Number(cnt.textContent || 0) + reps.length); cnt.setAttribute('data-sc-added', '1'); }
    setHtml('sc-pair-records', '<section><div class="sc-label"><span class="en">PAIR</span><span class="ja">二人の相性解析</span></div>' +
      (reps.length ? reps.map(function (x) {
        return '<div class="sc-person"><div><b>' + esc(x.otherName) + 'さんとの相性解析</b><br><span class="sc-muted">' + esc(x.paidOn || '') + (x.perspective === 'subject' ? '・届いたレポート（無料）' : '・購入したレポート') + '</span></div><div class="sc-row"><a class="mp-btn sc-btn-s" href="/seien.html#/realpair/' + esc(x.orderId) + '">読む</a>' +
          (x.perspective === 'subject' ? '<button type="button" class="mp-btn sc-btn-s" data-sc-refuse="' + esc(x.orderId) + '">受け取らない</button>' : '') + '</div></div>';
      }).join('') : '<p class="sc-empty-note">まだありません。相手のページ（つながり）の「二人の共通点を見る」から。</p>') + '</section>');
  }

  function wire(root) {
    root.addEventListener('click', async function (e) {
      var tg = e.target && e.target.closest ? e.target : null;
      if (!tg) return;
      var rec = tg.closest('[data-sc-rec]');
      if (rec) { e.preventDefault(); openRecord(root, Number(rec.getAttribute('data-sc-rec'))); return; }
      var up = tg.closest('[data-sc-upgrade]');
      if (up) {
        e.preventDefault(); go(root, 'records');
        var trg = document.getElementById('mpUpgradeTrigger'); if (trg) trg.click();
        return;
      }
      var pub = tg.closest('[data-sc-pub]');
      if (pub) { e.preventDefault(); togglePub(pub); return; }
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

  // 入口から診断履歴へ（戻るボタンで入口に戻れるよう、履歴に積む）
  function go(root, v) {
    if (CTX.view === v) return;
    try { history.pushState(null, '', v === 'hub' ? location.pathname + location.search : '#' + v); } catch (e) { /* 続ける */ }
    showView(root, v);
  }
  function openRecord(root, i) {
    go(root, 'records');
    if (i >= SHOW) showAllRecords(root);
    if (typeof window.mpOpenRecord === 'function') window.mpOpenRecord(i);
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
    if (!root.__scWired) {
      root.__scWired = true; wire(root);
      window.addEventListener('hashchange', function () { showView(root, viewOf()); });
    }
    // 描き直し（購入状態の確認など）の時は、今の画面のまま・位置もそのまま
    showView(root, CTX.view && CTX.redraw ? CTX.view : viewOf(), !!CTX.redraw);
    CTX.redraw = true;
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

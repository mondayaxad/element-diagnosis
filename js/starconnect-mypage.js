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
  var STYLE = '.sc-appbar{position:sticky;top:0;z-index:40;display:flex;align-items:center;gap:6px;margin:0 -20px 14px;padding:10px 12px 10px 18px;background:var(--bg);border-bottom:1px solid var(--line2)}' +
    '.sc-brand{font-family:"Cormorant Garamond","Noto Serif JP",serif;font-size:23px;font-weight:600;letter-spacing:.22em;text-decoration:none;color:var(--silver)}.sc-sp{flex:1}' +
    '.sc-ib{position:relative;width:40px;height:40px;display:inline-grid;place-items:center;border-radius:50%;color:var(--icon);text-decoration:none}.sc-ib svg{width:22px;height:22px}' +
    '.sc-title{margin:0 0 12px;font-family:"Cormorant Garamond","Noto Serif JP",serif;font-size:22px;font-weight:600;letter-spacing:.08em}' +
    '.sc-tabbar{position:fixed;left:0;right:0;bottom:0;z-index:40;background:var(--surface);border-top:1px solid var(--line2);padding-bottom:env(safe-area-inset-bottom)}' +
    '.sc-tabbar .in{max-width:560px;margin:0 auto;display:grid;grid-template-columns:repeat(4,1fr);height:76px}.sc-tabbar a{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:var(--sub);text-decoration:none;font-size:13px}' +
    '.sc-tabbar a svg{width:24px;height:24px}.sc-tabbar a.on{color:var(--silver);font-weight:700}.sc-tabbar a.on::before{content:"";position:absolute;top:-2px;left:50%;width:40px;height:3px;margin-left:-20px;background:var(--silver);border-radius:2px}' +
    '.sc-pad{height:calc(92px + env(safe-area-inset-bottom))}' +
    '.sc-person{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:10px 0;border-top:1px solid var(--line)}.sc-person:first-child{border-top:0}' +
    '.sc-person b{overflow-wrap:anywhere}.sc-muted{opacity:.75;font-size:13px}.sc-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.sc-btn-s{padding:6px 10px;font-size:13px;min-height:36px}' +
    // 過去の記録：新しい3件だけ。残りは「すべて見る」で開く（記録そのもの・購入の導線は消さない）
    '.sc-collapsed > details.sc-rest{display:none}.sc-more{margin-top:4px}' +
    // アカウント・ログイン方法：畳む
    '.sc-fold{margin-top:34px;border:1px solid var(--card-border);border-radius:12px;background:var(--card-bg)}.sc-fold > summary{list-style:none;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:14px 16px;font-size:13.5px;color:var(--fg)}' +
    '.sc-fold > summary::-webkit-details-marker{display:none}.sc-fold > summary::after{content:"›";color:var(--fg-dim);transition:transform .2s}.sc-fold[open] > summary::after{transform:rotate(90deg)}.sc-fold > .mp-sec{margin:0;padding:0 16px 14px}.sc-fold .mp-sec-head{display:none}' +
    // プロフィールカード
    '.sc-cardbox{display:block;position:relative;border:1px solid var(--card-border);border-radius:12px;overflow:hidden;background:linear-gradient(160deg,var(--surface2),var(--bg2));aspect-ratio:16/9;text-decoration:none;color:var(--fg-dim)}' +
    '.sc-cardbox img{display:block;width:100%;height:100%;object-fit:cover}.sc-cardbox .ph{position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:16px;font-size:13px;line-height:1.8}' +
    '.sc-cardbox .ph b{display:block;font-family:"Cormorant Garamond","Noto Serif JP",serif;font-size:20px;letter-spacing:.1em;color:var(--silver);font-weight:600}' +
    '.sc-two{display:flex;gap:8px;margin-top:10px}.sc-two > .mp-btn{flex:1 1 0;min-width:0}' +
    // 色と文字：星縁（seien.css）の夜紺・白銀・Cormorant Garamond／Noto Sans JP に合わせる（旗がある時だけ）
    //   値は seien-core の C.PALETTES.night と同じ（既定）。白銀・元素カラーの時は、同じ名前の変数を <html> に上書きする（applyTheme）
    'html.sc-theme{--bg:#0a1018;--bg2:#0e161f;--surface:#15212d;--surface2:#202c37;--surface3:#2b3642;--line:#3a4550;--line2:#4c5660;--line3:#7a838c;--silver:#d9e5f0;--text:#f0f5fa;--sub:#bdcbd6;--faint:#97a6b1;--gold:#efd098;--on:#101821;--icon:#bdcbd6;--heart:#ffaec3;' +
      '--fg:var(--text);--fg-dim:var(--sub);--accent:var(--silver);--accent-dim:var(--line3);--card-bg:var(--surface);--card-border:var(--line2);--ac:var(--icon)}' +
    'html.sc-theme body{font-family:"Noto Sans JP",system-ui,-apple-system,"Hiragino Sans",sans-serif;background:var(--bg)}' +
    'html.sc-theme .wrap{max-width:560px;padding-top:0}' +
    'html.sc-theme .mp-sec-en,html.sc-theme .mp-archive-eyebrow,html.sc-theme .mp-stat-en,html.sc-theme .mp-stat-num,html.sc-theme .ca-eyebrow{font-family:"Cormorant Garamond","Noto Serif JP",serif;font-weight:600}' +
    'html.sc-theme .mp-sec-en{font-size:14px;letter-spacing:.24em;color:var(--silver)}html.sc-theme .mp-stat-num{font-size:30px}' +
    'html.sc-theme .mp-archive-title{font-family:"Noto Serif JP",serif;font-weight:600;color:var(--text)}html.sc-theme .mp-sec-ja{font-size:13px;color:var(--sub)}' +
    'html.sc-theme .mp-stats,html.sc-theme .mp-latest,html.sc-theme .mp-rec{border-radius:12px}' +
    'html.sc-theme .mp-btn{border-radius:10px;border-color:var(--line3);color:var(--text)}' +
    'html.sc-theme .mp-btn.primary,html.sc-theme .mp-lockbox > a.mp-btn.primary,html.sc-theme .mp-lockbox .mp-rec-actions > a.mp-btn.primary{background:var(--silver);border-color:var(--silver);color:var(--on)}' +
    'html.sc-theme .mp-btn.ghost{color:var(--sub)}';

  // ページのテーマ（夜紺・白銀・元素カラー7色）：私のページと同じ配色にする。色の表はサーバー（seien-core の themeVars）が返す。
  //   前に見た時の色をこの端末に覚え、最初からその色で描く（開いた後に色が入れ替わらない）
  var THEME_KEY = 'sc_theme_v1', THEME_VARS = ['bg', 'bg2', 'surface', 'surface2', 'surface3', 'line', 'line2', 'line3', 'silver', 'text', 'sub', 'faint', 'gold', 'on', 'icon', 'heart'];
  var COLOR_RE = /^(#[0-9a-f]{6}|rgba?\([0-9., ]{5,40}\))$/i;
  function applyTheme(t) {
    var de = document.documentElement, ok = !!(t && t.v && /^(night|silver|element-[a-z]+)$/.test(t.key || '') && THEME_VARS.every(function (k) { return COLOR_RE.test(t.v[k] || ''); }));
    THEME_VARS.forEach(function (k) { if (ok) de.style.setProperty('--' + k, t.v[k]); else de.style.removeProperty('--' + k); });
    de.classList.toggle('sc-light', ok && t.light === true); de.setAttribute('data-theme', ok ? t.key : 'night'); de.style.colorScheme = ok && t.light ? 'light' : 'dark';
    var mt = document.querySelector('meta[name="theme-color"]'); if (mt) mt.setAttribute('content', ok ? t.v.bg : '#0a1018');
    return ok;
  }
  function keepTheme(t) { var ok = applyTheme(t); try { if (ok) localStorage.setItem(THEME_KEY, JSON.stringify(t)); else localStorage.removeItem(THEME_KEY); } catch (e) { /* 次も確かめるだけ */ } }

  // 文字（seien.html と同じ Google Fonts）。一度だけ読む
  function theme() {
    var de = document.documentElement;
    if (!de.classList.contains('sc-theme')) { var kept = null; try { kept = enabled() ? JSON.parse(localStorage.getItem(THEME_KEY) || 'null') : null; } catch (e) { kept = null; } applyTheme(kept); }
    if (de.classList.contains('sc-theme')) return;
    de.classList.add('sc-theme');
    if (theme.font) return; theme.font = true;
    var l = document.createElement('link'); l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;600&family=Noto+Serif+JP:wght@400;500;600;700&family=Cormorant+Garamond:wght@500;600&display=swap';
    document.head.appendChild(l);
  }

  // 最初の表示：記録を読み終わるまで、旧ページの枠（黒い地・「TOPへ戻る」）を見せず、私の記録と同じ見た目の枠を出す
  function boot(root) {
    if (!enabled() || !root) return;
    theme();
    var tl = document.querySelector('.wrap > .top-link'); if (tl) tl.style.display = 'none';
    root.innerHTML = '<style>' + STYLE + HUB_CSS + BOOT_CSS + '</style>' + appbarHtml() + '<div class="sc-boot" role="status"><span class="vh">私の記録を読み込んでいます</span><i class="k"></i><i class="t"></i><i class="c"></i><i class="r"></i><i class="r"></i></div>' + tabbarHtml();
  }
  // ログイン画面など、私の記録ではない画面に変わった時は、色と TOP へのリンクを元に戻す
  function leave() { applyTheme(null); document.documentElement.classList.remove('sc-theme'); document.documentElement.style.colorScheme = ''; var tl = document.querySelector('.wrap > .top-link'); if (tl) tl.style.display = ''; }
  var BOOT_CSS = '.sc-boot{display:grid;gap:14px;align-content:start;min-height:calc(100vh - 60px);padding-top:26px}.sc-boot .vh{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}' +
    '.sc-boot i{display:block;border-radius:14px;background:var(--surface);animation:scBoot 1.4s ease-in-out infinite alternate}.sc-boot .k{width:96px;height:12px}.sc-boot .t{width:180px;height:28px}.sc-boot .c{height:260px}.sc-boot .r{height:76px}' +
    '@keyframes scBoot{from{opacity:.55}to{opacity:1}}@media (prefers-reduced-motion:reduce){.sc-boot i{animation:none}}';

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
  // ---------- 私の記録：証のカード・証のコレクションと詳細・購入済みレポートの本棚 ----------
  //   材料（段階・購入の行・価格・権利）は mypage.html の mpHubData が今のマイページの関数で作る。ここでは並べるだけ。
  //   証の描画は proofHtml 1つ（上段・詳細・コレクション・本棚）。解析＝細い円弧、完全解析＝専用の円（素材 PNG を紋章の背面に重ねる）。
  //   プロフィールカードは「私のページ」で作るので、私の記録には出さない（運営者の指示 2026-12-16）
  var HUB_CSS =
    /* 代表の証（v52b の見せ方）・コレクションの数の印・証の段階 */
    '.sc-ak{gap:8px 16px;padding:18px 18px 12px}' +
    '.sc-ak > .t{display:grid;gap:3px;border:0;background:transparent;color:inherit;font:inherit;text-align:left;padding:0;cursor:pointer;min-width:0}' +
    '.sc-ak .st{font-size:13.5px;color:var(--text);font-weight:600;letter-spacing:.04em;margin-top:2px}.sc-ak .nt{font-size:13px;color:var(--faint)}' +
    '.sc-ak .sc-nm .type{font-size:26px}' +
    '.sc-ak .sc-ak-acts{gap:10px 14px;justify-content:flex-start}.sc-ak-read{display:inline-flex;grid-column:auto;margin:0}' +
    '.sc-ak-read .mp-btn,.sc-ak-read .sc-read{width:auto!important;min-height:44px;padding:0!important;border:0!important;background:transparent!important;box-shadow:none!important;color:var(--text)!important;font-size:14px;font-weight:500;text-decoration:none}' +
    '.sc-ak-read .mp-btn::after,.sc-ak-read .sc-read::after{content:"›";margin-left:6px;color:var(--faint)}' +
    '.sc-finish{min-height:40px;padding:8px 16px!important;border-radius:10px!important;background:var(--silver)!important;border-color:var(--silver)!important;color:var(--on)!important;font-weight:600;font-size:13.5px;width:auto!important}' +
    '.sc-sw{margin-left:auto;display:inline-flex;align-items:center;gap:8px;font-size:13px;color:var(--text);cursor:pointer;min-height:44px}.sc-sw[hidden]{display:none}.sc-sw input{position:absolute;opacity:0;width:1px;height:1px}' +
    '.sc-sw .tr{position:relative;width:40px;height:22px;border-radius:999px;background:var(--line2);transition:background .2s}.sc-sw .tr::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:var(--silver);transition:transform .2s}' +
    '.sc-sw input:checked + .tr{background:color-mix(in srgb,var(--c,var(--ac)) 60%,var(--line2))}.sc-sw input:checked + .tr::after{transform:translateX(18px);background:#fff}.sc-sw input:focus-visible + .tr{outline:2px solid var(--silver);outline-offset:2px}' +
    '.sc-sw-msg{grid-column:1/-1;margin:0;font-size:13px;color:var(--sub)}.sc-real-run{flex-basis:100%}.sc-real-run > :not(.mp-checkout-msg){display:none!important}.sc-real-run .mp-checkout-msg{margin:0;font-size:13px;color:var(--sub)}' +
    '@media (max-width:380px){.sc-ak .sc-nm .type{font-size:22px}}' +
    '.sc-pcoll > button{position:relative}.sc-pcoll .cnt{position:absolute;top:6px;right:6px;min-width:18px;height:18px;padding:0 4px;border:1px solid var(--line2);border-radius:999px;display:grid;place-items:center;font-style:normal;font-size:12px;line-height:1;color:var(--sub)}' +
    '.sc-ladder{list-style:none;display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin:14px 0 4px;padding:0;width:100%;position:relative}.sc-ladder::before{content:"";position:absolute;top:22px;left:16%;right:16%;height:1px;background:var(--line2)}' +
    '.sc-ladder li{position:relative;display:grid;justify-items:center;gap:3px;font-size:13px;color:var(--faint)}.sc-ladder .dot{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:var(--bg);border:1px solid var(--line2)}' +
    '.sc-ladder .dot img{width:36px;height:36px;object-fit:contain}.sc-ladder .dot svg{width:16px;height:16px}.sc-ladder li.on b{color:var(--text)}.sc-ladder li b{font-size:13px;font-weight:600}' +
    '.sc-ladder li.now .dot{border-color:color-mix(in srgb,var(--c) 70%,var(--line2))}.sc-ladder li.now b{border-bottom:1px solid var(--silver)}.sc-ladder li.off .dot{border-style:dashed}' +
    '.sc-ladder em{font-style:normal;font-size:12px;border:1px solid var(--line2);border-radius:999px;padding:0 7px}.sc-ladder .pr{font-size:13px}.sc-ladder-n{margin:6px 0 0;font-size:13px;color:var(--faint)}' +
    'html.sc-theme{--sc-bg:var(--bg);--serif:"Cormorant Garamond","Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif}' +
    '.sc-v[hidden]{display:none!important}' +
    '.sc-kicker{font-size:13px;letter-spacing:.24em;color:var(--faint);margin:16px 0 2px}.sc-ttl{font-family:var(--serif);font-size:26px;font-weight:600;letter-spacing:.06em;margin:4px 0 6px;line-height:1.35;color:var(--text)}.sc-lead{margin:0 0 6px;font-size:13.5px;color:var(--sub)}' +
    '.sc-back{display:inline-flex;align-items:center;gap:4px;margin:2px 0 6px;color:var(--sub);text-decoration:none;font-size:13px}' +
    // 証：正方形の枠。枠の素材（輪）は背面、紋章は中央。邪眼の素材は輪が画像幅の約92%（元素は約86%）なので、枠の層だけ縮めて輪の径を揃える
    '.sc-proof{position:relative;display:inline-grid;place-items:center;width:52px;height:52px;flex:none;isolation:isolate}' +
    '.sc-proof .pr-frame{position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none}.sc-proof.k-jagan .pr-frame{transform:scale(.935)}' +
    '.sc-proof .pr-emb{position:relative;z-index:1;width:64%;height:64%;object-fit:contain;display:block}.sc-proof.k-jagan .pr-emb{width:74%;height:74%}' +
    '.sc-proof.t-diagnosed .pr-emb{filter:saturate(.85) brightness(.92)}' +
    '.sc-proof .pr-glow{position:absolute;inset:14%;border-radius:50%;z-index:0;pointer-events:none;background:radial-gradient(closest-side,color-mix(in srgb,var(--c) 26%,transparent),transparent 72%)}' +
    '.sc-proof.k-jagan .pr-glow{inset:20%;background:radial-gradient(closest-side,color-mix(in srgb,var(--c) 30%,transparent),transparent 78%)}' +
    '.sc-proof.sm{width:46px;height:46px}.sc-proof.lg{width:96px;height:96px}.sc-proof.xl{width:132px;height:132px}' +
    '.sc-ak .sc-live{font-size:13px;color:var(--text);letter-spacing:.04em;order:-1}' +
    '.sc-ak .sc-proof.lg{box-sizing:border-box;width:var(--proof-size);height:var(--proof-size);max-width:100%;padding:0}.sc-ak .t{min-width:0;overflow-wrap:anywhere}.sc-ak .sc-nm{display:flex;flex-wrap:wrap;gap:4px 8px}' +
    // 初回の完全解析だけ：約1秒（0–250ms 光を集める／250–650ms 外周へ／650–1000ms 完成で落ち着く）
    '@keyframes scRevFrame{0%{opacity:0;transform:scale(.8)}25%{opacity:.15;transform:scale(.86)}65%{opacity:1;transform:scale(1.04)}100%{opacity:1;transform:scale(1)}}' +
    '@keyframes scRevFrameJ{0%{opacity:0;transform:scale(.75)}25%{opacity:.15;transform:scale(.8)}65%{opacity:1;transform:scale(.97)}100%{opacity:1;transform:scale(.935)}}' +
    '@keyframes scRevEmb{0%{filter:brightness(1)}25%{filter:brightness(1.45)}65%{filter:brightness(1.15)}100%{filter:brightness(1)}}' +
    '.sc-proof.sc-reveal .pr-frame{animation:scRevFrame 1s cubic-bezier(.2,.7,.2,1) both}.sc-proof.k-jagan.sc-reveal .pr-frame{animation-name:scRevFrameJ}.sc-proof.sc-reveal .pr-emb{animation:scRevEmb 1s ease both}' +
    '@media (prefers-reduced-motion:reduce){.sc-proof.sc-reveal .pr-frame,.sc-proof.sc-reveal .pr-emb{animation:none}}' +
    // 上段のカード
    '.sc-ak{--proof-size:clamp(80px,24vw,116px);display:grid;grid-template-columns:var(--proof-size) minmax(0,1fr);gap:6px 14px;align-items:center;margin:14px 0;padding:16px;border:1px solid var(--line2);border-radius:18px;background:linear-gradient(150deg,color-mix(in srgb,var(--c,var(--ac)) 10%,var(--surface)),var(--surface) 70%)}' +
    '.sc-ak-emb{box-sizing:border-box;width:var(--proof-size);height:var(--proof-size);max-width:100%;display:grid;place-items:center;border:0;background:transparent;padding:0;cursor:pointer}.sc-lockimg{width:64px;height:64px;filter:grayscale(1) brightness(.45);opacity:.7}' +
    '.sc-ak .t{display:grid;gap:3px;min-width:0}.sc-ak .en{font-family:var(--serif);font-size:13px;letter-spacing:.24em;color:var(--faint)}.sc-ak .dg{font-size:13px;color:var(--sub);font-weight:400}' +
    '.sc-nm{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 10px;min-width:0}.sc-nm .type{font-family:"Noto Serif JP",var(--serif);font-size:22px;font-weight:600;letter-spacing:.04em;color:var(--text);overflow-wrap:anywhere;line-height:1.3}' +
    '.sc-nm .code{font-family:var(--serif);font-size:14px;font-weight:500;letter-spacing:.14em;color:var(--sub);overflow-wrap:anywhere}' +
    '.sc-tier{display:inline-flex;align-items:center;gap:6px;width:max-content;font-size:13px;letter-spacing:.06em;color:var(--silver);border:1px solid var(--line2);border-radius:999px;padding:2px 9px}' +
    '.sc-tier i{width:6px;height:6px;border-radius:50%;background:var(--faint)}.sc-tier.t-analyzed i{background:color-mix(in srgb,var(--c) 70%,white)}.sc-tier.t-complete{border-color:color-mix(in srgb,var(--c) 55%,var(--line2))}.sc-tier.t-complete i{background:#fff;box-shadow:0 0 0 2px color-mix(in srgb,var(--c) 60%,transparent)}' +
    '.sc-ak .dt{font-size:13px;color:var(--faint)}' +
    '.sc-ak-read{grid-column:1/-1;display:grid;gap:8px;margin-top:6px}.sc-ak-read .mp-btn,.sc-read{width:100%}.sc-ak-read .mp-rec-mentor{margin:0}' +
    '.sc-sublink{justify-self:center;border:0;background:transparent;color:var(--sub);font-size:13px;text-decoration:underline;text-underline-offset:3px;padding:4px;cursor:pointer;font-family:inherit}' +
    '.sc-ak-acts{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding-top:10px;border-top:1px solid var(--line);margin-top:4px}.sc-ak.locked .sc-ak-acts{border-top:0;padding-top:0}' +
    '.sc-ak-acts .sc-more-link{display:inline-flex;align-items:center;border:0;background:transparent;color:var(--text);font-size:13.5px;padding:0;cursor:pointer;font-family:inherit}' +
    '.sc-ak-buy{flex-basis:100%;display:grid;gap:6px}.sc-ak-buy .mp-btn{width:100%}.sc-ak-buy .mp-rec-sample{font-size:13px;color:var(--sub);text-align:center}' +
    '.sc-unknown{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;font-size:13px;color:var(--sub);margin:4px 0 0}' +
    '.sc-label{display:flex;flex-wrap:wrap;align-items:baseline;gap:10px;margin:30px 0 12px}.sc-label .en{font-family:var(--serif);font-size:14px;letter-spacing:.22em;color:var(--silver)}.sc-label .ja{font-size:13px;color:var(--faint);padding-left:10px;border-left:1px solid var(--line2)}' +
    // 証のコレクション（絞り込み・1つの証＝1枚）
    '.sc-filter{display:flex;gap:6px;margin:-2px 0 10px;flex-wrap:wrap}.sc-filter button{border:1px solid var(--line2);background:transparent;color:var(--sub);border-radius:999px;padding:5px 12px;font-size:13px;cursor:pointer;font-family:inherit}.sc-filter button[aria-pressed="true"]{background:var(--silver);border-color:var(--silver);color:var(--on)}' +
    '.sc-pcoll{display:grid;grid-template-columns:repeat(auto-fill,minmax(max(78px,calc((100% - 24px) / 4)),1fr));gap:8px;margin:0 0 18px}.sc-pcoll .sc-proof.sm{width:min(100%,72px);height:auto;aspect-ratio:1}.sc-pcoll > button,.sc-pcoll .pc-lock{display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px 2px 8px;border:1px solid var(--line);border-radius:12px;background:transparent;color:var(--sub);font-size:12px;cursor:pointer;font-family:inherit;line-height:1.35;text-align:center}' +
    '.sc-pcoll > button[hidden]{display:none}.sc-pcoll .cnt{color:var(--faint);font-size:12px}.sc-pcoll .pc-lock{border-style:dashed;justify-content:center;color:var(--faint);cursor:default}.sc-pcoll .pc-lock svg{width:18px;height:18px}' +
    '.sc-flist{border-top:1px solid var(--line);margin:4px 0 10px}.sc-frow{display:flex;align-items:center;gap:14px;border-bottom:1px solid var(--line)}' +
    '.sc-frow > a{flex:1;min-width:0;display:flex;align-items:center;gap:14px;padding:14px 0;text-decoration:none;color:var(--text)}.sc-frow > a > svg{width:22px;height:22px;color:var(--sub);flex:none}.sc-frow > a > svg:last-child{margin-left:auto;width:18px;height:18px;color:var(--faint)}' +
    '.sc-frow .t{flex:1;min-width:0}.sc-frow .t b{display:block;font-size:16px;font-weight:500}.sc-frow .t > span{display:block;font-size:13px;color:var(--sub);margin-top:2px}' +
    // 証の詳細シート
    '.sc-sheet{position:fixed;inset:0;z-index:60;display:flex;align-items:flex-end;justify-content:center;background:rgba(3,6,9,.62)}.sc-sheet[hidden]{display:none}' +
    '.sc-sheet .in{width:100%;max-width:560px;max-height:88vh;overflow:auto;background:var(--bg2);border:1px solid var(--line2);border-bottom:0;border-radius:18px 18px 0 0;padding:16px 16px calc(20px + env(safe-area-inset-bottom))}' +
    '.sc-sheet .hd{display:grid;justify-items:center;gap:6px;text-align:center;padding:6px 0 14px;border-bottom:1px solid var(--line)}.sc-sheet .hd .sc-nm{justify-content:center}' +
    '.sc-sheet .x{position:sticky;top:0;float:right;width:40px;height:40px;border:0;border-radius:50%;background:color-mix(in srgb,var(--text) 8%,transparent);color:var(--text);font-size:20px;cursor:pointer}' +
    '.sc-srec{padding:14px 0;border-bottom:1px solid var(--line);display:grid;gap:8px}.sc-srec .m{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;font-size:13px;color:var(--sub)}.sc-srec .m b{color:var(--text);font-weight:500;font-size:14px}' +
    '.sc-srec.sc-hl{box-shadow:inset 3px 0 0 var(--gold);padding-left:12px;background:color-mix(in srgb,var(--gold) 8%,transparent)}.sc-srec .reads{display:grid;gap:6px}.sc-srec .reads .mp-btn{width:100%}.sc-srec details.mp-rec{margin:4px 0 0}' +
    // 購入済みレポートの本棚（スマホ1列・PC 2列）
    '.sc-covers{display:flex;gap:4px;flex:none}.sc-covers .sc-pcover{display:block;width:68px;height:102px;object-fit:contain;border-radius:4px;background:#0b1117}.sc-covers.two .sc-pcover{width:52px;height:78px}' +
    '.ca-pcover{float:right;width:64px;height:96px;object-fit:contain;margin:0 0 8px 12px;border-radius:4px;background:#0b1117}' +
    '.sc-rtabs{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;margin:14px 0 4px;border:1px solid var(--ctl-line,var(--line));border-radius:12px}.sc-rtabs button{min-height:44px;border:0;border-radius:9px;background:none;color:var(--sub);font:inherit;font-size:15px;cursor:pointer}.sc-rtabs button[aria-pressed=true]{background:var(--text);color:var(--bg);font-weight:700}' +
    '.sc-newest{display:grid;gap:12px;margin-top:26px}.sc-newest>*{margin-top:0;margin-bottom:0}.sc-newest .mp-btn{min-height:44px}.sc-newest-a{display:flex;align-items:center;min-height:44px;color:var(--sub);font-size:14px;text-underline-offset:4px}.sc-try{margin:14px 0;padding:16px;border:1px solid var(--line);border-radius:14px}.sc-try b{font-size:16px}.sc-try p{margin:6px 0 12px;font-size:14px;color:var(--sub)}.sc-try .mp-btn{display:flex;justify-content:center;width:100%}' +
    '.sc-shelf{display:grid;grid-template-columns:1fr;gap:12px}@media (min-width:720px){.sc-shelf{grid-template-columns:1fr 1fr}html.sc-theme .wrap{max-width:760px}}' +
    '.sc-book{display:grid;grid-template-columns:auto 1fr;gap:10px 14px;align-items:center;padding:14px;border:1px solid var(--line2);border-radius:14px;background:var(--surface)}' +
    '.sc-book.is-full{border-color:color-mix(in srgb,var(--gold) 45%,transparent);background:linear-gradient(150deg,color-mix(in srgb,var(--c) 9%,var(--surface)),var(--surface) 70%)}' +
    // 表紙：解析＝銀の細い縁と INSIGHT。完全解析＝金の二重の縁・枠つきの証・COMPLETE と頁数（ひと目で格上と分かる）
    '.sc-book .cover,.sc-up .cover{position:relative;width:76px;height:100px;border-radius:6px;display:grid;grid-template-rows:auto 1fr auto;justify-items:center;align-items:center;padding:7px 4px 6px;box-sizing:border-box;background:#0b1117;border:1px solid var(--line2)}' +
    '.cover .cv-en{font-family:var(--serif);font-size:12px;letter-spacing:.2em;color:var(--sub)}.cover .cv-pg{font-size:12px;letter-spacing:.06em;color:var(--faint)}' +
    '.cover.cv-full{background:linear-gradient(170deg,color-mix(in srgb,var(--c) 26%,#0b1117),#0b1117 82%);border-color:rgba(201,169,110,.7);box-shadow:inset 0 0 0 3px #0b1117,inset 0 0 0 4px rgba(201,169,110,.38)}' +
    '.cover.cv-full .cv-en{color:var(--gold)}.cover.cv-full .cv-pg{color:#cbb27e}.cover.cv-full .sc-proof.sm{width:52px;height:52px}' +
    '.cover.cv-lock svg{width:22px;height:22px;color:var(--gold);opacity:.85}' +
    '.sc-book .t{min-width:0;display:grid;gap:4px}.sc-book .t b{font-size:15.5px;font-weight:600;color:var(--text)}.sc-book .t span{font-size:13px;color:var(--sub);overflow-wrap:anywhere}' +
    '.sc-book .acts{grid-column:1/-1;display:grid;gap:6px}.sc-book .acts .mp-btn{width:100%}.sc-empty-note{font-size:13px;color:var(--sub);margin:4px 0 0}' +
    // 未購入の案内：完全解析は金の縁で強く、解析レポートは控えめに。ボタンは白銀の塗り（邪眼の赤の塗りも揃える）
    '.sc-up{grid-column:1/-1;display:grid;grid-template-columns:auto 1fr;gap:10px 14px;align-items:center;padding:12px;border:1px solid color-mix(in srgb,var(--gold) 60%,transparent);border-radius:12px;background:linear-gradient(150deg,color-mix(in srgb,var(--gold) 12%,transparent),transparent 70%)}' +
    '.sc-up .t{min-width:0;display:grid;gap:3px}.sc-up .t b{font-size:14.5px;font-weight:600;color:var(--text)}.sc-up .t span{font-size:13px;color:var(--sub)}.sc-up .acts{grid-column:1/-1;display:grid;gap:6px}' +
    '.sc-up .acts .mp-btn,.sc-up .acts a.mp-btn{width:100%;background:var(--silver)!important;border-color:var(--silver)!important;color:var(--on)!important;box-shadow:none!important;text-shadow:none!important;font-weight:700}' +
    '.sc-up.sc-up-s{grid-template-columns:1fr;border-color:var(--line2);background:transparent}.sc-up.sc-up-s .acts .mp-btn{background:transparent!important;border-color:var(--line3)!important;color:var(--text)!important}' +
    '.sc-buyx{gap:8px}.sc-buyx .k{color:var(--gold)}' +
    '.sc-person{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:10px 0;border-top:1px solid var(--line)}' +
    // 診断履歴の先頭（最新の結果）と各回の見出し
    'html.sc-theme details.mp-rec > summary{flex-wrap:wrap}html.sc-theme details.mp-rec > summary .c{min-width:min-content}html.sc-theme details.mp-rec > summary .mp-chip-row{margin-left:auto}details.mp-rec > summary .sc-rmeta{order:9;flex-basis:100%;font-size:13px;color:var(--sub);line-height:1.6;overflow-wrap:anywhere}.sc-badge{font-weight:600;color:var(--text);border:1px solid var(--line2);border-radius:999px;padding:0 7px;font-size:13px}' +
    '.sc-frow-btn{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:12px;width:100%;min-height:56px;padding:12px 4px;cursor:pointer;color:var(--text)}.sc-frow-btn:focus-visible{outline:2px solid var(--ac);outline-offset:2px}' +
    '.sc-frow-btn svg{width:22px;height:22px;flex:none;color:var(--sub)}.sc-frow-btn .t{flex:1;min-width:0;display:grid;gap:2px}.sc-frow-btn .t b{font-weight:500;font-size:15px}.sc-frow-btn .t span{font-size:13px;color:var(--sub)}.sc-state{font-size:13px;color:var(--sub)}' +
    '.sc-sublink,.sc-more-link,.sc-back{display:inline-flex;align-items:center;min-height:44px}html.sc-theme .mp-rec-sample,html.sc-theme .mp-detail-link{display:inline-flex;align-items:center;min-height:44px;min-width:44px}' +
    '@media (max-width:340px){.sc-ak .sc-nm .code{flex-basis:100%}}.sc-kv{display:grid;gap:6px;margin:8px 0}.sc-kv .k{font-size:13px;letter-spacing:.08em;color:var(--faint)}.sc-kv .v{font-size:13.5px;color:var(--sub)}.sc-shown{background:transparent;border:1px solid var(--line2)}' +
    '.sc-acc-link{margin-top:22px}.sc-htop{display:flex;align-items:center;justify-content:space-between;gap:10px}.sc-htop .sc-ttl{margin:0}' +
    // 診断履歴・証の詳細の記録：上段のカードと同じ平らな面。購入済みの装飾フレーム・図形のにじみと光・文字のグラデーションは使わない
    'html.sc-theme .mp-orn{display:none!important}' +
    'html.sc-theme .mp-latest,html.sc-theme .mp-rec{border:1px solid var(--line2)!important;background:linear-gradient(150deg,color-mix(in srgb,var(--lc,var(--ac)) 8%,var(--surface)),var(--surface) 70%)!important;box-shadow:none!important}' +
    'html.sc-theme .mp-latest{border-radius:18px;padding:16px}html.sc-theme .mp-rec{border-radius:14px}html.sc-theme .mp-rec[open]{background:var(--surface)!important}html.sc-theme .mp-rec-body{border-top-color:var(--line)}' +
    'html.sc-theme .state-insight .mp-gt{background:none!important;-webkit-text-fill-color:currentColor!important;color:var(--gc)!important}html.sc-theme .mp-gt,html.sc-theme .state-insight .mp-gt{color:color-mix(in srgb,var(--gc) 80%,var(--text))!important}html.sc-theme .mp-lockbox .mp-locked-row .t{color:color-mix(in srgb,var(--dc1) 80%,var(--text))}' +
    'html.sc-theme .mp-emblem img{filter:none!important}html.sc-theme .state-record .mp-emblem img{filter:saturate(.85) brightness(.92)!important}' +
    'html.sc-theme .state-insight .mp-ring svg{filter:none}html.sc-theme .state-insight .mp-eltop-fill.r1::after{display:none}html.sc-theme .mp-eltop-track{height:4px;border-radius:2px;background:var(--line)!important}html.sc-theme .mp-eltop-fill{border-radius:2px}' +
    'html.sc-theme .mp-chip{border-radius:999px;padding:1px 9px;background:transparent!important;border-color:var(--line2);color:var(--sub);letter-spacing:.06em}html.sc-theme .mp-chip.new{color:var(--text);border-color:var(--line3)}' +
    'html.sc-theme .mp-chip.complete{color:var(--gold);border-color:color-mix(in srgb,var(--gold) 60%,transparent)}html.sc-theme .mp-chip.insight{color:#c9b8f5;border-color:rgba(165,142,230,.45)}html.sc-theme .mp-chip.jagan{color:#f0b9c6;border-color:rgba(200,64,92,.45)}' +
    'html.sc-theme .mp-rec > summary .mp-chip{padding:1px 5px;letter-spacing:.04em}' +
    'html.sc-theme [data-sc-view="records"] #mp-rec-h{display:none}' +
    // 購入・閲覧する診断回を選ぶ：同じ平らな面に証を添え、まだのものに「購入できます」
    'html.sc-theme .ca-pick{grid-template-columns:44px 1fr;column-gap:12px;border-radius:14px;border:1px solid var(--line2);background:linear-gradient(150deg,color-mix(in srgb,var(--lc,var(--ac)) 8%,var(--surface)),var(--surface) 70%)}html.sc-theme .ca-pick > :not(.ca-pick-em){grid-column:2}' +
    '.ca-pick-em{grid-column:1;grid-row:1/span 3;align-self:center;width:44px;height:44px;display:grid;place-items:center}.ca-pick-em img{width:44px;height:44px;object-fit:contain}' +
    'html.sc-theme .ca-pick-line{flex-wrap:wrap}.ca-pick-cta{margin-left:auto;font-size:13px;letter-spacing:.04em;color:var(--gold);border:1px solid color-mix(in srgb,var(--gold) 60%,transparent);border-radius:999px;padding:0 8px;white-space:nowrap}' +
    // 記録の部品（mypage.html）の、濃い地を前提にした固定色を、テーマの配色に置き換える
    'html.sc-theme .mp-eltop-track,html.sc-theme .state-insight .mp-eltop-track,html.sc-theme .mp-gauge .track{background:var(--line)!important}html.sc-theme .mp-ring .base,html.sc-theme .state-insight .mp-ring .base{stroke:var(--line)}' +
    'html.sc-theme .mp-latest.state-insight,html.sc-theme .mp-rec.state-insight{--fg-dim:var(--sub)}html.sc-theme .mp-x{color:var(--faint)}html.sc-theme .mp-lockbox .mp-locked-title,html.sc-theme .mp-lockbox .mp-rec-cta-note{color:var(--sub)}html.sc-theme .mp-lockbox .mp-locked-row .cap{color:var(--sub)}' +
    'html.sc-theme .mp-beyond,html.sc-theme .ca-rec-complete{background:color-mix(in srgb,var(--gold) 6%,var(--surface2));border-color:color-mix(in srgb,var(--gold) 45%,transparent)}html.sc-theme .mp-beyond-title,html.sc-theme .mp-beyond-body b,html.sc-theme .mp-beyond-body b.g{color:var(--text)}html.sc-theme .mp-beyond-body{color:var(--sub)}html.sc-theme .mp-beyond-eyebrow{color:var(--gold)}' +
    'html.sc-theme .mp-reveal-toggle,html.sc-theme .mp-reveal-toggle:hover{color:color-mix(in srgb,var(--text) 82%,var(--sub));border-top-color:var(--line)}html.sc-theme .mp-claim input{background:var(--bg2);color:var(--text)}' +
    'html.sc-theme{--ca-title:color-mix(in srgb,var(--text) 82%,var(--sub));--ca-body:var(--sub);--ca-muted:color-mix(in srgb,var(--faint) 70%,var(--sub));--ca-line:var(--line2)}html.sc-theme .ca-slip-typecode{color:color-mix(in srgb,var(--ca-el,var(--ac)) 60%,var(--text))}html.sc-light .ca-slip-typecode,html.sc-light .ca-observation-item dt{color:color-mix(in srgb,var(--ca-el,var(--ac)) 35%,var(--text))}html.sc-theme .ca-pages-ja{color:var(--gold)}html.sc-light{--ca-gold:var(--gold);--ca-mirror:#2c6484;--ca-hidden:#6b4397;--ca-mentor:#7a5a1c;--ca-view:#2c5f86}html.sc-theme .ca-sheet{background:var(--bg2);border-color:var(--line2)}html.sc-theme .ca-close::before{background:var(--surface3)}html.sc-theme .ca-observation-grid{background:var(--surface)}html.sc-theme .ca-card--primary{background:var(--surface2)}html.sc-theme .ca-slip-combo .mp-x,html.sc-theme .ca-slip-sep{color:var(--faint)}' +
    'html.sc-theme .archive-upgrade-trigger{background:var(--surface);color:var(--text);border-color:var(--line3);box-shadow:none}' +
    // 白銀：明るい地では、元素の淡い色・白い文字が読めなくなるので、墨色を混ぜて濃くする（証の画像・濃い塗りのボタンはそのまま）
    'html.sc-light .mp-chip.insight{color:#5b45a0;border-color:rgba(91,69,160,.45)}html.sc-light .mp-chip.jagan{color:#9c2f4a;border-color:rgba(156,47,74,.45)}' +
    'html.sc-light .mp-checkout-msg,html.sc-light .mp-login-msg,html.sc-light .mp-jg-buy-error,html.sc-light .err,html.sc-light .report-open-error{color:#9c2f4a}html.sc-light .mp-jg-note{background:color-mix(in srgb,#c8405c 8%,var(--surface));color:var(--text)}' +
    'html.sc-light .sc-lockimg{filter:grayscale(1) brightness(.8);opacity:.5}html.sc-light .sc-sheet,html.sc-light .ca-overlay{background:rgba(27,35,42,.45)}' +
    'html.sc-light .mp-gt,html.sc-light .state-insight .mp-gt{background:none!important;-webkit-text-fill-color:currentColor!important;color:color-mix(in srgb,var(--gc) 42%,var(--text))!important}' +
    'html.sc-theme .mp-eltop-label .el,html.sc-theme .state-insight .mp-eltop-label .el{color:color-mix(in srgb,var(--elc) 45%,var(--text))}html.sc-theme .mp-ring text{fill:var(--text)!important}html.sc-light .mp-ring .who{color:var(--text)!important;filter:none!important}' +
    'html.sc-light .mp-eltop-label .el,html.sc-light .state-insight .mp-eltop-label .el{color:color-mix(in srgb,var(--elc) 38%,var(--text))}html.sc-light .mp-lockbox .mp-locked-row .t,html.sc-light .mp-latest .who,html.sc-light .mp-rec .who{color:var(--text)}';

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

  // 代表の証（v52b の見せ方）：大きな証・タイプ名・段階の一言。下の行に「レポートを読む」・証を完成させる・ページに飾る
  var NOTE = { complete: 'この証は完成しています', analyzed: '完全解析で、証が完成します', diagnosed: 'レポートを読むと、証が育ちます' };
  function SW(kind) { return '<label class="sc-sw" data-sc-pubsw="' + kind + '" hidden><input type="checkbox" role="switch" data-sc-pubsw-in="' + kind + '" aria-label="この' + KIND[kind].ja + 'を私のページに飾る"><span class="tr" aria-hidden="true"></span><span class="lb">ページに飾る</span></label>'; }
  function akHtml(kind, H, rev) {
    var K = KIND[kind], i = H.top[kind], x = i == null ? null : H.recs[i];
    if (!x) return '<div class="sc-ak locked"><span class="sc-ak-emb"><img class="sc-lockimg" src="' + HUB_LOCK[kind] + '" alt="未解放の' + K.ja + 'の証"></span>' +
      '<div class="t"><span class="en">' + K.en + '</span><b class="dg">' + K.ja + '</b><span class="dt">未診断・診断すると証が届きます</span></div>' +
      '<div class="sc-ak-acts"><a class="mp-btn sc-btn-s" href="' + K.start + '">' + K.ja + 'を受ける（無料）</a></div></div>';
    // 出す記録がまだ決まっていない時（私のページの確認中）は、別の証を仮に出さず枠だけにする（風→氷のように入れ替わらない）
    if (CTX.pend && CTX.pend[kind]) return '<div class="sc-ak sc-ak-wait" data-sc-ak="' + kind + '" aria-busy="true"><span class="sc-ak-emb"></span><div class="t"><span class="en">' + K.en + '</span><b class="dg">' + K.ja + '</b><span class="st" role="status">証を確認しています…</span></div></div>';
    // 片方だけ持っている時だけ「証を完成させる」。押すと、今と同じ購入のボタン（隠して置く）をそのまま押す
    //   販売前（準備中）・押せないボタンの時は、今のボタンをそのまま出す
    var part = x.known && x.hasA !== x.hasB, real = part ? (x.hasB ? x.buyA : x.buyB) : '';
    var fin = !real ? '' : /disabled|準備中/.test(real) ? '<span class="sc-ak-buy">' + real + '</span>' :
      '<template class="sc-real">' + real + '</template><button type="button" class="mp-btn sc-finish" data-sc-finish>証を完成させる（' + (x.hasB ? '1,000' : '3,000') + '円）</button>';
    var onlyB = x.known && x.hasB && !x.hasA;   // 完全解析だけ：段階は 2/3（両方で 3/3）
    var st = x.known ? TIER[onlyB ? 'complete' : x.tier] + (x.tier === 'diagnosed' ? '' : '解放済み') : '診断済み';
    return '<div class="sc-ak t-' + x.tier + '" data-sc-ak="' + kind + '" style="--c:' + esc(x.color) + '"><button type="button" class="sc-ak-emb" data-sc-group="' + esc(x.group) + '" aria-label="' + K.ja + 'の証の詳細を開く">' + proofHtml(x, 'lg', rev[x.i]) + '</button>' +
      '<button type="button" class="t" data-sc-group="' + esc(x.group) + '" aria-label="' + K.ja + 'の証の詳細を開く"><span class="en">' + K.en + '</span><b class="dg">' + K.ja + '</b>' + nameHtml(x) +
      '<span class="st">' + st + '</span><span class="nt">' + (x.known ? (onlyB ? '解析レポートで、証が完成します' : NOTE[x.tier]) : '') + '</span></button>' +
      (!x.known ? '<div class="sc-ak-acts">' + unknownHtml() + '</div>' :
        '<div class="sc-ak-acts">' + (x.main ? '<span class="sc-ak-read">' + x.main + '</span>' : '') + fin + SW(kind) +
        (!x.main && x.buy ? '<div class="sc-ak-buy">' + x.buy + '</div>' : '') + '</div>') + '</div>';
  }
  // コレクション：文字は「元素・段階」だけ。記録の数は丸で囲んだ数字の印。絞り込みは すべて／元素診断／邪眼診断／その他
  function collectionHtml(H) {
    var tiles = H.groups.map(function (g) {
      var x = H.recs[g.rep], n = g.recs.length;
      return '<button type="button" data-sc-group="' + esc(g.key) + '" data-kind="' + g.kind + '" aria-label="' + esc((x.el || '') + 'の' + KIND[g.kind].ja + 'の証・' + TIER[x.tier] + '・記録' + n + '件') + '">' +
        proofHtml(x, 'sm') + '<span>' + esc(x.el || '—') + '・' + TIER[x.tier] + '</span><i class="cnt" aria-hidden="true">' + n + '</i></button>';
    }).join('');
    return '<div class="sc-label"><span class="en">COLLECTION</span><span class="ja">証のコレクション ' + H.groups.length + '</span></div>' +
      '<div class="sc-filter" role="group" aria-label="証の絞り込み"><button type="button" data-sc-filter="all" aria-pressed="true">すべて</button><button type="button" data-sc-filter="element" aria-pressed="false">元素診断</button><button type="button" data-sc-filter="jagan" aria-pressed="false">邪眼診断</button><button type="button" data-sc-filter="other" aria-pressed="false">その他</button></div>' +
      (tiles ? '<div class="sc-pcoll" id="sc-pcoll">' + tiles + '</div>' : '<p class="sc-empty-note">診断を受けると、ここに証が並びます。</p>') +
      '<p class="sc-empty-note" data-sc-none hidden>この絞り込みの証は、まだありません。</p>';
  }
  function hubHtml(H, P, rev) {
    var h = '<p class="sc-kicker">MY ARCHIVE</p><h1 class="sc-ttl">私の記録</h1><p class="sc-lead">これまでに見つめてきた、あなた自身。</p>' + (P.notes || '');
    h += akHtml('element', H, rev) + akHtml('jagan', H, rev);
    h += collectionHtml(H);
    // 診断回を選んで買う：今と同じ購入シート（#latest-upgrade-dialog）を直接開く（caOpenSheet）
    var buyRow = P.trigger ? '<div class="sc-frow"><button type="button" class="sc-frow-btn" data-sc-buy-open aria-haspopup="dialog" aria-controls="latest-upgrade-dialog">' + I.bag +
      '<span class="t"><b>過去の診断から購入</b><span>日付・タイプを選んで解析・完全解析へ</span></span>' + CHEV + '</button></div>' : '';
    h += '<div class="sc-flist">' +
      '<div class="sc-frow"><a href="#records">' + I.book + '<span class="t"><b>診断履歴</b><span>' + H.count + ' 件' + (H.latest ? '・最新 ' + esc(H.latest) : '') + '</span></span>' + CHEV + '</a></div>' +
      '<div class="sc-frow"><a href="#reports">' + LAYERS + '<span class="t"><b>マイレポート</b><span>自己解析 ' + H.shelf.length + ' 件' + (enabled() ? '・相性 <span id="sc-pair-count">…</span> 件' : '') + '</span></span>' + CHEV + '</a></div>' +
      buyRow + '</div>';
    return h;
  }
  function metaText(x) { return KIND[x.kind].ja + ' ／ ' + [x.label, x.code ? esc(x.code) : ''].filter(Boolean).join(' ') + ' ／ ' + esc(x.date); }
  // マイレポートの本：表紙は段階で変える（完全解析＝金の縁・枠つきの証・COMPLETE と頁数、解析＝銀の細い縁・INSIGHT）。
  //   完全解析がまだの記録は、その下に完全解析の購入を強く出す（解析レポートが無い時は控えめに併記）
  var PAGES = { element: '全46ページ', jagan: '全23ページ' };
  var B_NAME = { element: '完全解析', jagan: '完全解析「DIPPER」' };
  // 追補v2 §1：本棚の表紙は、購入済みの商品ごとに商品ID（product key）で引く（ショップ・購入確認と同じ画像）。画像の上に文字や装飾を重ねない
  function pcover(key, cls) {
    var CV = window.SC_COVERS && window.SC_COVERS.coverOf(key);
    return CV ? '<img class="sc-pcover' + (cls ? ' ' + cls : '') + '" src="' + CV.src + '" alt="' + esc(CV.alt) + '" width="640" height="960" loading="lazy">' : '';
  }
  function coverHtml(x) {
    var K = window.SC_COVERS, keys = [];
    if (!K) return '';
    if (x.hasB) keys.push(K.keyOf(x.kind, 'b'));
    if (x.hasA || !x.hasB) keys.push(K.keyOf(x.kind, 'a'));
    return '<span class="sc-covers' + (keys.length > 1 ? ' two' : '') + '">' + keys.map(function (k) { return pcover(k); }).join('') + '</span>';
  }
  function upsellHtml(x) {
    var h = '', K = window.SC_COVERS;
    if (x.buyB) h += '<div class="sc-up" style="--c:' + esc(x.color) + '">' + (K ? '<span class="sc-covers">' + pcover(K.keyOf(x.kind, 'b')) + '</span>' : '') +
      '<div class="t"><b>' + B_NAME[x.kind] + '（未購入）</b><span>' + PAGES[x.kind] + '・この診断回の結果から作ります</span></div><div class="acts">' + x.buyB + '</div></div>';
    if (x.buyA) h += '<div class="sc-up sc-up-s"><span class="t"><b>' + (x.kind === 'jagan' ? '邪眼解析レポート' : '解析レポート') + 'はまだです</b></span><div class="acts">' + x.buyA + '</div></div>';
    return h;
  }
  function reportsHtml(H) {
    return '<a class="sc-back" href="#">‹ 私の記録</a><p class="sc-kicker">INSIGHTS</p><h1 class="sc-ttl">マイレポート</h1>' +
      (enabled() ? '<div class="sc-rtabs" role="group" aria-label="レポートの種類"><button type="button" data-sc-rtab="self" aria-pressed="true">自分のレポート</button><button type="button" data-sc-rtab="pair" aria-pressed="false">相性レポート</button></div>' : '') +
      '<div data-sc-rpane="self"><div class="sc-label"><span class="en">SELF</span><span class="ja">自己解析</span></div>' +
      (H.shelf.length ? '<div class="sc-shelf">' + H.shelf.map(function (i) {
        var x = H.recs[i];
        return '<div class="sc-book' + (x.hasB ? ' is-full' : '') + '" style="--c:' + esc(x.color) + '">' + coverHtml(x) + '<div class="t"><b>' + esc(x.product) + '</b><span>' + metaText(x) + '</span></div><div class="acts">' + x.main + x.sub + '</div>' +
          (x.known ? upsellHtml(x) : '') + '</div>';
      }).join('') + '</div>' : '<p class="sc-empty-note">購入済みレポートはまだありません。</p>') +
      (H.unknown ? unknownHtml() : '') + newestHtml(H) + '</div>' +
      (enabled() ? '<div data-sc-rpane="pair" hidden><div id="sc-pair-records"></div></div>' : '');
  }
  // 最新の診断（元素・邪眼それぞれ）：まだ読んでいない商品と、当時の結果・カードで試す・同じ診断をもう一度（図14）
  function newestHtml(H) {
    return ['element', 'jagan'].map(function (kind) {
      var id = newestId(H, kind), i = indexOfRec(H, kind, id), x = i === null ? null : H.recs[i];
      if (!x) return '';
      var code = String(x.code || '').slice(0, 4), card = kind === 'element' && !x.legacy && /^[A-Z]{4}$/.test(code) && window.EtiFlags && window.EtiFlags.card;
      return '<section class="sc-newest" data-sc-newest="' + kind + '"><div class="sc-label"><span class="en">LATEST</span><span class="ja">最新の' + KIND[kind].ja + '</span></div>' +
        (x.known && H.shelf.indexOf(i) < 0 ? '<p class="sc-empty-note">' + metaText(x) + '</p>' + upsellHtml(x) : '') +
        (x.view ? '<a class="sc-newest-a" href="' + esc(x.view) + '">当時の診断結果を見る</a>' : '') +
        (card ? '<div class="sc-try"><b>この結果を、私のページに。</b><p>今のカードと見比べてから更新できます。</p><a class="mp-btn primary" href="/traveler?eti=1" data-sc-try="' + code + '" data-back="/mypage#reports">カードで試す</a></div>' : '') +
        '<a class="sc-newest-a" href="' + (kind === 'jagan' ? '/jagan/' : '/?start=1') + '">' + KIND[kind].ja + 'をもう一度受ける</a></section>';
    }).join('');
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
      '<b style="font-size:13px;color:var(--sub);font-weight:400">' + KIND[x.kind].en + (x.el ? '・' + esc(x.el) : '') + '・記録' + g.recs.length + '件</b>' + nameHtml(x) + ladderHtml(x) + '</div>';
    h += g.recs.map(function (i) {
      var y = H.recs[i];
      return '<div class="sc-srec" data-sc-rid="' + esc(y.id) + '" style="--c:' + esc(y.color) + '"><div class="m"><b>' + esc(y.date) + '</b>' + (i === 0 ? '<b class="sc-badge">最新</b>' : '') + (y.kind === 'element' && PUB.shown && y.id === PUB.shown ? SHOWN_BADGE : '') + tierHtml(y) + '<span>' + y.summary + '</span></div>' +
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
  // 証の段階：診断済み → 解析 → 完全解析。届いた段階は証、まだの段階は鍵と「未解放」
  var STEP = { element: ['元素診断', '解析レポート', '完全解析'], jagan: ['邪眼診断', '邪眼解析レポート', '完全解析「DIPPER」'] };
  function ladderHtml(x) {
    var at = x.known ? ['diagnosed', 'analyzed', 'complete'].indexOf(x.tier) : 0;
    var sp = STEP[x.kind]; if (x.known && x.hasB && !x.hasA) sp = [sp[0], sp[2], sp[1]];   // 完全解析だけ：2段目が完全解析、残りが解析レポート
    return '<ol class="sc-ladder" style="--c:' + esc(x.color) + '" aria-label="証の段階（今は' + TIER[x.known ? x.tier : 'diagnosed'] + '）">' + ['diagnosed', 'analyzed', 'complete'].map(function (t, k) {
      var on = k <= at;
      return '<li class="' + (on ? 'on' : 'off') + (k === at ? ' now' : '') + '"><span class="dot">' + (on ? '<img src="' + esc(x.emblem) + '" alt="">' : LOCK) + '</span><b>' + TIER[t] + '</b>' +
        (on ? '' : '<em>未解放</em>') + '<span class="pr">' + sp[k] + '</span></li>';
    }).join('') + '</ol><p class="sc-ladder-n">' + (x.known ? TIER[x.tier] + 'の段階。段階は購入済みのレポートから自動で決まります。' : '購入状況を確認できないため、診断済みとして表示しています。') + '</p>';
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
    var ts = root.querySelectorAll('#sc-pcoll > button[data-kind]'), shown = 0;
    for (var j = 0; j < ts.length; j++) { ts[j].hidden = kind !== 'all' && ts[j].getAttribute('data-kind') !== kind; if (!ts[j].hidden) shown++; }
    var none = root.querySelector('[data-sc-none]'); if (none) none.hidden = !ts.length || shown > 0;
  }

  // parts：mypage.html が今と同じ関数で作った HTML。
  //   入口（私の記録）・診断履歴（#records：今のマイページの記録と購入の導線すべて）・購入済みレポート（#reports）の3画面
  function shell(parts) {
    var P = parts || {};
    var H = P.hub || { recs: [], groups: [], top: { element: null, jagan: null }, shelf: [], count: 0, latest: '', unknown: false };
    CTX.H = H;
    prepareTop(H);
    SHEET.open = false; SHEET.moved = [];
    document.documentElement.style.overflow = '';
    var rev = revealSet(H);
    theme();
    return '<style>' + STYLE + HUB_CSS + '</style>' + appbarHtml() +
      '<div class="sc-v" data-sc-view="hub">' + hubHtml(H, P, rev) + (P.rediag || '') +
      '<div class="sc-flist sc-acc-link"><div class="sc-frow"><a href="#account">' + I.gear + '<span class="t"><b>アカウント・ログイン方法</b><span>ログイン方法の連携・解除、ログアウト</span></span>' + CHEV + '</a></div></div></div>' +
      '<div class="sc-v" data-sc-view="records" hidden><a class="sc-back" href="#">‹ 私の記録</a><p class="sc-kicker">HISTORY</p><div class="sc-htop"><h1 class="sc-ttl">診断履歴</h1>' + (P.trigger || '') + '</div>' + (P.latest || '') + historyHtml(H) + (P.records || '') + '</div>' +
      '<div class="sc-v" data-sc-view="reports" hidden>' + reportsHtml(H) + '</div>' +
      '<div class="sc-v" data-sc-view="account" hidden><a class="sc-back" href="#">‹ 私の記録</a><p class="sc-kicker">ACCOUNT</p><h1 class="sc-ttl">アカウント・ログイン方法</h1>' + (P.account || '') + '</div>' +
      '<div class="sc-sheet" id="sc-proof-sheet" role="dialog" aria-modal="true" aria-label="証の詳細" hidden></div>' +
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

  // 上段に出す記録：私のページに出している記録（サーバーの me）で決まる。me が届く前に代表の証を仮に出すと、届いた時に別の元素へ入れ替わる。
  //   前に見た時の答え（この端末に記録 ID だけ）があり、その後に新しい診断が無ければ、最初からそれを出す。無ければ枠だけ出して待つ
  var TOP_KEY = 'sc_top_rec_v1', TOP_WAIT = 6000;
  function newestId(H, kind) { var b = null; H.recs.forEach(function (x) { if (x.kind === kind && x.id && (!b || x.t > b.t)) b = x; }); return b ? b.id : ''; }
  function indexOfRec(H, kind, id) { var j = null; if (id) H.recs.forEach(function (x) { if (x.kind === kind && x.id === id) j = x.i; }); return j; }
  function prepareTop(H) {
    H.top0 = { element: H.top.element, jagan: H.top.jagan }; CTX.pend = {};
    if (!enabled()) return;
    var mem = {}; try { mem = JSON.parse(localStorage.getItem(TOP_KEY) || '{}') || {}; } catch (e) { mem = {}; }
    ['element', 'jagan'].forEach(function (kind) {
      if (H.top[kind] == null) return;
      var id = null, n = newestId(H, kind), m = mem[kind];
      if (PUB.ready) id = kind === 'jagan' ? PUB.jagan.shown || '' : PUB.shown || '';
      else if (m && m.n === n && typeof m.s === 'string') id = m.s;
      if (id === null) { CTX.pend[kind] = true; return; }
      var j = indexOfRec(H, kind, id); if (j != null) H.top[kind] = j;
    });
  }
  function rememberTop(H) {
    try { localStorage.setItem(TOP_KEY, JSON.stringify({ element: { n: newestId(H, 'element'), s: PUB.shown || '' }, jagan: { n: newestId(H, 'jagan'), s: PUB.jagan.shown || '' } })); } catch (e) { /* 次も枠から出すだけ */ }
  }
  // 確認できない・遅い時は代表の証を出して待つのをやめる。その後に答えが届いても、この表示の間は入れ替えない
  function settleTop() {
    var root = CTX.root, H = CTX.H; if (!root || !H || !CTX.pend) return;
    ['element', 'jagan'].forEach(function (kind) {
      if (!CTX.pend[kind]) return;
      CTX.pend[kind] = false; CTX.topFixed = true;
      var box = root.querySelector('[data-sc-ak="' + kind + '"]'); if (box) box.outerHTML = akHtml(kind, H, {});
    });
  }
  // 「公開する診断を確認」：私のページがある人だけ。保存の前に、公開される記録（日付・タイプ）と実際に出る文を見せる。
  //   公開するのはタイプ名だけ（同意の範囲）。サーバーは確かめた記録と違えば保存しない（save の diagnosisRecordId）
  //   邪眼診断も任意で飾れる（初期値は出さない。出すのは名前・元素・異相の名前だけ）
  var PUB = { shown: null, p: null, pv: null, jagan: { pv: null, shown: null } };
  function setPub(p, pv, shown, jv, jshown) {
    PUB.p = p; PUB.pv = pv || null; PUB.shown = shown || null;
    if (jv !== undefined) PUB.jagan = { pv: jv || null, shown: jshown || null };
    markShown();
  }
  function setPubMe(j) { PUB.ready = true; setPub(j.profile || null, j.diagnosisPreview, j.shownRecordId, j.jaganPreview, j.shownJaganId); }
  // 私のページに出している記録（本人にだけ「展示中」と出す）
  var SHOWN_BADGE = '<b class="sc-badge sc-shown">私のページに展示中</b>';
  // v6.1 S7：展示中の証は記録IDで一つに決める。展示がオンなら上段にその記録を出し「展示中・最新の結果と連動」と書く。
  //   オフなら元の代表の証に戻す。展示中の記録をこの画面で確認できない時は、スイッチを確定表示しない
  function markShown() {
    var root = CTX.root, H = CTX.H; if (!root || !H) return;
    if (!PUB.ready) return;   // me が届くまでは触らない（代表の証へ戻して入れ替わるのを防ぐ）
    rememberTop(H);
    var old = root.querySelectorAll('.sc-shown'); for (var k = 0; k < old.length; k++) old[k].remove();
    [['element', PUB.pv, PUB.shown], ['jagan', PUB.jagan.pv, PUB.jagan.shown]].forEach(function (k) {
      var kind = k[0], id = k[2], j = null;
      if (id) H.recs.forEach(function (x) { if (x.kind === kind && x.id === id) j = x.i; });
      var want = j != null ? j : H.top0[kind], wait = !!(CTX.pend && CTX.pend[kind]);
      if (!wait && CTX.topFixed && want !== H.top[kind]) { want = H.top[kind]; if (j !== want) j = null; }
      if (want !== H.top[kind] || wait) {
        H.top[kind] = want; if (wait) CTX.pend[kind] = false;
        var box = root.querySelector('[data-sc-ak="' + kind + '"]');
        if (box) box.outerHTML = akHtml(kind, H, {});
      }
      var ak = root.querySelector('[data-sc-ak="' + kind + '"]');
      if (ak) {
        var cap = ak.querySelector('.sc-live'); if (cap) cap.remove();
        if (j != null) { var t = ak.querySelector('.t'); if (t) t.insertAdjacentHTML('afterbegin', '<span class="sc-live">展示中・最新の結果と連動</span>'); }
      }
      if (j != null) { var m = root.querySelector('#mp-rec-' + j + ' > summary .sc-rmeta'); if (m) m.insertAdjacentHTML('beforeend', ' ' + SHOWN_BADGE); }
      var sw = root.querySelector('[data-sc-pubsw="' + kind + '"]');
      if (!sw) return;
      // 追補v2 §3：私の記録は本人専用の履歴。公開プロフィールに飾る切り替えを独立させない（私らしさの ON/OFF は設定に集約）
      sw.hidden = true;
      var inp = sw.querySelector('input'); if (inp) inp.checked = !!id;
    });
  }
  // 「ページに飾る」：オンで最新の元素診断を私のページに出す（出すのはタイプ名・元素・武器・国と5つの傾向だけ）。オフで出さない
  async function savePubSwitch(inp) {
    // 元素診断（ETI）はいつも出す（12/22）。外せるのは任意の邪眼だけ
    if (!inp.checked && inp.getAttribute('data-sc-pubsw-in') !== 'jagan') { inp.checked = true; return; }
    var on = !!inp.checked, sw = inp.closest('[data-sc-pubsw]'), jg = inp.getAttribute('data-sc-pubsw-in') === 'jagan';
    var cur = function () { return jg ? PUB.jagan.pv : PUB.pv; };
    var body = function () { return jg ? (on ? { showJagan: true, jaganRecordId: cur() && cur().recordId } : { showJagan: false }) : { showDiagnosis: true, diagnosisRecordId: cur() && cur().recordId }; };
    inp.disabled = true;
    var r = await api('save', body());
    if (r.status !== 200 && r.j && r.j.error === 'record_changed' && on) {
      var m = await api('me'); if (m.status === 200 && m.j) setPubMe(m.j);
      r = await api('save', body());
    }
    inp.disabled = false;
    if (r.status === 200) {
      track(on ? 'starconnect_proof_show' : 'starconnect_proof_hide');
      if (r.j && r.j.profile) PUB.p = r.j.profile;
      var pv = cur();
      if (jg) PUB.jagan.shown = on && pv ? pv.recordId : null; else PUB.shown = on && pv ? pv.recordId : null;
      markShown();
      flash(sw, on ? '私のページに飾りました' + (pv ? '（' + pv.type + '）' : '') : '私のページから外しました');
      return;
    }
    inp.checked = !on;
    var none = r.j && (r.j.error === 'no_diagnosis' || r.j.error === 'no_jagan');
    flash(sw, none ? '私のページに出せる' + (jg ? '邪眼診断' : '元素診断') + 'の記録が見つかりませんでした' : '保存できませんでした。時間をおいてもう一度お試しください');
  }
  function flash(near, text) {
    var box = near && near.closest('.sc-ak'); if (!box) return;
    var m = box.querySelector('.sc-sw-msg'); if (!m) { m = document.createElement('p'); m.className = 'sc-sw-msg'; m.setAttribute('role', 'status'); box.appendChild(m); }
    m.textContent = text;
  }
  async function loadCard() {
    var timer = setTimeout(settleTop, TOP_WAIT), r = await api('me');
    clearTimeout(timer);
    if (r.status === 200 && r.j) { keepTheme(r.j.pageTheme || null); setPubMe(r.j); } else settleTop();   // 読めない時は、今の表示のまま（前の答え・代表の証）
    // カードの欄は私の記録から外した（私のページで作る）。ここでは「ページに飾る」の状態だけ読む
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
      var rt = tg.closest('[data-sc-rtab]');
      if (rt) {
        var rk = rt.getAttribute('data-sc-rtab');
        root.querySelectorAll('[data-sc-rtab]').forEach(function (b) { b.setAttribute('aria-pressed', String(b === rt)); });
        root.querySelectorAll('[data-sc-rpane]').forEach(function (p) { p.hidden = p.getAttribute('data-sc-rpane') !== rk; });
        return;
      }
      var tr = tg.closest('[data-sc-try]');   // カードで試す：4文字のタイプと戻り先だけをこのタブに置いて、リンクの通りに進む
      if (tr) { try { sessionStorage.setItem('ed_traveler_eti_v1', JSON.stringify({ code: tr.getAttribute('data-sc-try'), back: tr.getAttribute('data-back') })); } catch (x) { /* 選び直せる */ } track('mypage_card_try'); return; }
      var flt = tg.closest('[data-sc-filter]');
      if (flt) { e.preventDefault(); filterColl(root, flt.getAttribute('data-sc-filter')); return; }
      var fin = tg.closest('[data-sc-finish]');
      // 証を完成させる：今と同じ購入のボタン（template）を、見えない枠に置いて押す。購入の処理・価格・確認はそのまま（失敗の文だけ見える）
      if (fin) {
        e.preventDefault();
        var tp = fin.parentNode.querySelector('template.sc-real'); if (!tp) return;
        var run = fin.parentNode.querySelector('.sc-real-run'); if (!run) { run = document.createElement('div'); run.className = 'sc-real-run'; fin.parentNode.appendChild(run); }
        run.innerHTML = ''; run.appendChild(tp.content.cloneNode(true));
        var rl = run.querySelector('a, button'); if (rl) { track('starconnect_finish_click'); rl.click(); }
        return;
      }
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
    root.addEventListener('change', function (e) { var t = e.target; if (t && t.matches && t.matches('[data-sc-pubsw-in]')) savePubSwitch(t); });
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
  function takeJaganRec() {
    try {
      var v = JSON.parse(sessionStorage.getItem('jagan_rec_v1') || 'null'); if (!v) return null;
      var hit = CTX.H.recs.some(function (y) { return y.id === v.id && y.kind === 'jagan'; }), old = !(Date.now() - Number(v.at) < 600000);
      if (hit || old) sessionStorage.removeItem('jagan_rec_v1');
      return hit && !old ? v.id : null;
    } catch (e) { return null; }
  }
  // ショップの「購入へ」「読む」から：その診断回の証の詳細を開き、該当の行を見せる（購入・閲覧は今のボタンのまま）
  function openFromHash(root) {
    var m = /^#sc-rec=([A-Za-z0-9_-]{1,80})(?:&p=(a|b))?(&go=1)?(?:&src=(sc_[a-z_]{1,29}))?$/.exec(location.hash || '');
    // 邪眼診断の結果から：今回残した記録を開く（このタブだけの印。URL には出さない。10分で無効・1回だけ）
    if (!m && CTX.H) { var jr = takeJaganRec(); if (jr) m = [0, jr]; }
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
    // スターコネクトのプロフィールの「解析レポートを購入／読む」から（&go=1）：この記録の今のボタン（購入済みなら読む・未購入なら申込）をそのまま押す。
    //   どちらを押すかはこの画面が確かめた購入状態で決まる（二重に申し込まない）。見つからなければ行を見せるだけ
    if (m[3] && m[2]) {
      var want = m[2] === 'b' ? '完全解析' : '解析レポート', pick = null;
      row.querySelectorAll(m[2] === 'b' ? '[data-complete-checkout]' : '[data-analysis-checkout]').forEach(function (b) { if (!pick && !b.disabled) pick = b; });
      if (!pick) row.querySelectorAll('.reads a, .reads button').forEach(function (b) {
        var t = b.textContent || '';
        if (!pick && t.indexOf(want) >= 0 && (m[2] === 'b' || t.indexOf('完全') < 0) && t.indexOf('邪眼') < 0) pick = b;
      });
      // 計測：どの入口から申し込んだか（GA4 の source。申込の処理には使わない）
      if (pick && m[4] && pick.hasAttribute('data-source')) pick.setAttribute('data-source', m[4]);
      if (pick) setTimeout(function () { pick.click(); }, 60);
    }
  }

  // mypage.html から：描画した後に呼ぶ
  function start(root, ctx) {
    CTX.root = root; CTX.token = ctx && ctx.token;
    if (ctx && ctx.empty) CTX.H = { recs: [], groups: [], top: { element: null, jagan: null }, shelf: [], count: 0, latest: '', unknown: false };
    if (CTX.H && !CTX.H.top0) prepareTop(CTX.H);
    if (returnToSeien()) return;
    var snapP = writeSnap(ctx);
    if ((function () { try { return !!sessionStorage.getItem('sc_snap_back'); } catch (e) { return false; } })()) { snapP.then(function () { snapBack(); }); return; }
    var tl = document.querySelector('.wrap > .top-link'); if (tl) tl.style.display = 'none';   // 上の見出し（星縁）があるので、TOPへの小さなリンクは出さない
    if (!root.__scWired) {
      root.__scWired = true; wire(root);
      window.addEventListener('hashchange', function () { closeGroup(); showView(root, viewOf()); });
      document.addEventListener('keydown', function (e) { if (e.key !== 'Escape') return; if (SHEET.open) closeGroup(); });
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

  window.StarConnect = { enabled: enabled, boot: boot, leave: leave, shell: shell, start: start, proofHtml: proofHtml, css: function () { return HUB_CSS; } };
})();

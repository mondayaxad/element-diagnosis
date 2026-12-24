// js/traveler-studio.js
// 旅人の記録（仮称）β1：カードメーカーの画面の操作。
//   ・登録・ログイン・診断は不要（ログイン基盤・決済・サーバーの API へは一切接続しない）。
//   ・入力は localStorage（ed_traveler_card_v1）にだけ保存。画像は保存しない（メモリ内だけ。再読み込みで選び直し）。
//   ・本番ドメインでは「準備中」だけを出し、作成画面を動かさない（承認前の公開を防ぐ）。
//   ・段階の比較見本（3/5/6）は Preview だけ。比較中は保存・共有を止める（権限の偽装を防ぐ）。
(function () {
  'use strict';
  var D = window.TravelerData, C = window.TravelerCard;
  var PRODUCTION_HOST = 'element-diagnosis-five.vercel.app';
  var STORE_KEY = 'ed_traveler_card_v1';
  var L = D.LIMITS;
  var $ = function (id) { return document.getElementById(id); };

  if (location.hostname === PRODUCTION_HOST) {
    $('closed').hidden = false;
    return;
  }
  $('studio').hidden = false;

  // GA4（本番でだけ gtag がある。β1 は本番で閉じているため実質送らない。値は列挙値だけ）
  function track(name, params) { try { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); } catch (e) { /* 計測だけ */ } }

  // ---------- 状態 ----------
  function load() {
    // v6.1 S2：見本は「見せるだけ」。本人の入力は空から始め、見本の値（AR・時間・端末・VC など）を本人のカードへ持ち込まない
    try { var raw = localStorage.getItem(STORE_KEY); if (raw) { var sv = JSON.parse(raw); if (!(sv && sv.sample === true)) return C.normalizeState(sv, D); } } catch (e) { /* 読めなければ空から */ }
    var fresh = C.normalizeState(C.defaultState(), D); fresh.sample = true; return fresh;
  }
  var state = load();
  var step = 0, tier = 0;
  // 12/22（運営者の指示）：模擬の「テスト購入」は廃止（本当に解放した見た目と区別できないため）。以前の端末の印も消す
  try { localStorage.removeItem('ed_traveler_test_unlock_v1'); } catch (e) { /* 続ける */ }
  // Preview の比較見本：診断の元素（'' はカードと同じ）
  var diagEl = '';
  function typeOf(elKey) { for (var c in D.TYPES) if (D.TYPES[c].element === elKey) return c; return ''; }
  // 第36回：星縁 Preview の購入特典（同じ端末の localStorage だけ）。形と名前は本人の診断、点灯は本人の段階、背景は元素ごとの上限まで
  //   試着（?try=氷:3）は画面の表示だけ。保存・PNG には使わない
  var UNLOCK_KEY = 'ed_traveler_unlock_v1', unlock = null, tryOn = null;
  try { var u0 = JSON.parse(localStorage.getItem(UNLOCK_KEY) || 'null'); if (u0 && u0.src === 'seien-preview' && u0.bg && typeof u0.bg === 'object') unlock = u0; } catch (e) { unlock = null; }
  try { var tq = String(new URLSearchParams(location.search).get('try') || '').split(':'); if (C.MARK_ELEMENTS.indexOf(tq[0]) >= 0) tryOn = { el: tq[0], tier: tq[1] === '4' ? 6 : 5 }; } catch (e) { tryOn = null; }
  // 第45回：有償カードテーマ。所有は星縁 Preview の判定結果（同じ端末の unlock.themes）だけから。
  //   state.cardTheme＝適用中（所有しているものだけ）。tryTheme＝試着（編集用の下書き。保存・共有・星縁への画像には使わない）
  var TRY_THEME_KEY = 'ed_traveler_try_theme_v1';
  var ownedThemes = unlock && Array.isArray(unlock.themes) ? unlock.themes.filter(function (k) { return !!C.PAID_THEMES[k]; }) : [];
  function themeOwned(k) { return !!k && ownedThemes.indexOf(k) >= 0; }
  var tryTheme = '';
  try { var tt0 = localStorage.getItem(TRY_THEME_KEY) || ''; if (C.PAID_THEMES[tt0] && C.themeSalePhase() === 'during') tryTheme = tt0; } catch (e) { tryTheme = ''; }
  function setTry(k) { tryTheme = k || ''; try { if (tryTheme) localStorage.setItem(TRY_THEME_KEY, tryTheme); else localStorage.removeItem(TRY_THEME_KEY); } catch (e) { /* 続ける */ } }
  // 保存済みのテーマが使えなくなった（未所有・返金）時は無料のデザインへ戻す。プロフィールの情報は消さない
  if (state.cardTheme && !themeOwned(state.cardTheme)) { state.cardTheme = ''; try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* 続ける */ } }
  var justBought = '';
  try { var qth = new URLSearchParams(location.search).get('theme') || ''; if (C.PAID_THEMES[qth]) { if (themeOwned(qth) && state.cardTheme !== qth) { justBought = qth; setTry(qth); } else if (!themeOwned(qth) && C.themeSalePhase() === 'during') setTry(qth); } } catch (e) { /* 続ける */ }
  if (tryTheme && tryTheme === state.cardTheme) setTry('');
  function shownTheme() { return tryTheme || state.cardTheme || ''; }
  function baseState() { if (fromEti && fromEti.trial && fromEti.showNew) return fromEti.trial; return state.sample ? C.normalizeState(Object.assign(C.sampleState(), { theme: state.theme, accent: state.accent, cardTheme: state.cardTheme }), D) : state; }
  function viewState() { var state = baseState(); var v = tryOn ? Object.assign({}, state, { accent: tryOn.el }) : state; return shownTheme() !== (v.cardTheme || '') ? Object.assign({}, v, { cardTheme: shownTheme() }) : v; }
  function exportState() { return themeOwned(state.cardTheme) ? state : Object.assign({}, state, { cardTheme: '' }); }
  function cardKey() { var e = C.accentElement(viewState(), D); return e ? e.key : 'anemo'; }
  // 診断の結果から来た人（?eti=1）。結果ページがこのタブに置いた4文字のタイプだけを受け取る（回答・復元の値は受け取らない）
  var ETI_KEY = 'ed_traveler_eti_v1', fromEti = null;
  try {
    var e0 = new URLSearchParams(location.search).get('eti') === '1' ? JSON.parse(sessionStorage.getItem(ETI_KEY) || 'null') : null;
    if (e0 && Object.prototype.hasOwnProperty.call(D.TYPES, e0.code)) fromEti = { code: e0.code, trial: null, showNew: true, back: /^\/mypage(#(records|reports))?$/.test(e0.back || '') ? e0.back : '' };
  } catch (e) { fromEti = null; }
  function signedIn() { try { for (var i = 0; i < localStorage.length; i++) if (/^sb-.*-auth-token$/.test(localStorage.key(i) || '')) return true; } catch (e) { /* 未ログインとして扱う */ } return false; }
  function withEti(st) {
    return C.normalizeState(Object.assign({}, st, { accent: D.TYPES[fromEti.code].element, sample: false, eti: { show: true, code: fromEti.code, keywords: st.eti.keywords, src: 'result', was: (unlock && unlock.code) || '' } }), D);
  }
  if (fromEti) {
    if (!state.sample && state.name) fromEti.trial = withEti(state);   // 既にカードがある：決めるまで今のカードは変えない
    else {
      state = withEti(state.sample ? C.normalizeState(C.defaultState(), D) : state);
      // ログイン中の本人は、登録名を候補にする（この端末の控えから。ここでは通信しない）
      if (!state.name && unlock && unlock.name && signedIn()) state = withEti(Object.assign({}, state, { name: unlock.name }));
    }   // 見本の値（Aster など）は持ち込まない
  }
  // 本人が結果から載せた印：無料の診断の段階（2/4）まで。レポートの段階は、アカウント側（unlock）で確かめたものだけ
  function resultDiag() {
    var e = (fromEti && fromEti.trial && fromEti.showNew ? fromEti.trial : state).eti;
    if (e.src !== 'result' || !e.code) return null;
    if (unlock && unlock.code && (unlock.code === e.code || unlock.code !== e.was)) return null;
    var bg = {}; bg[D.TYPES[e.code].element] = 3;
    return { code: e.code, tier: 3, bg: bg };
  }
  function unlockDiag(extra) {
    var bg = Object.assign({}, unlock ? unlock.bg : {}), base = unlock || { code: '', ownTier: 0, want: {} };
    if (extra) bg[extra.el] = Math.max(bg[extra.el] | 0, extra.tier);
    return { code: base.code || '', tier: base.ownTier | 0, bg: bg, want: extra ? undefined : (base.want || {})[cardKey()] };
  }
  // 表示に使う診断（模擬）。本番では比較見本もテスト購入も無いので、常に未診断（null）
  function shownDiag() {
    if (tier > 0) return { code: typeOf(diagEl || cardKey()), tier: tier };
    if (tryOn) return unlockDiag(tryOn);
    var rd = resultDiag(); if (rd) return rd;
    if (unlock) return unlockDiag(null);
    return null;
  }
  var photo = null; // 端末内で縮小し直した canvas（EXIF を含まない）
  var assets = { photo: null, emblems: {}, emblemsGray: {} };
  var motifImgs = {};   // 推しのモチーフ（名前→画像）
  var saveTimer = null;
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* 保存できなくても作成は続けられる */ } }, 250);
  }
  function persistNow() { if (fromEti && fromEti.trial) return; clearTimeout(saveTimer); try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* 続ける */ } }   // 画面を離れる直前
  // 入力で状態を変える。最初の編集で「見本」の印を外す
  function update(fn, keepSample) {
    // 見本を表示中に最初の入力：本人の空の入力（デザインと色だけ引き継ぐ）に、その入力だけを入れる
    if (state.sample && !keepSample) state = C.normalizeState(Object.assign(C.defaultState(), { theme: state.theme, accent: state.accent, cardTheme: state.cardTheme }), D);
    fn(state);
    if (!keepSample) state.sample = false;
    state = C.normalizeState(state, D);
    persist();
    sync();
    schedule();
  }

  // ---------- 記章（既存の正式素材） ----------
  var pendingImgs = D.ELEMENTS.length;
  D.ELEMENTS.forEach(function (e) {
    var img = new Image();
    img.decoding = 'async';
    img.onload = function () {
      assets.emblems[e.key] = img;
      assets.emblemsGray[e.key] = C.grayEmblem(img, true);
      assets.emblemsGrayLight = assets.emblemsGrayLight || {};
      assets.emblemsGrayLight[e.key] = C.grayEmblem(img, false);
      if (--pendingImgs <= 0) schedule(); else schedule();
    };
    img.onerror = function () { pendingImgs--; };
    img.src = '/assets/emblems/2026-autumn/record/' + e.key + '.png';
  });

  // ---------- 夜テーマの背景（画像が無い時に人物の位置へ敷く。既存のトップページの夜景） ----------
  // 夜テーマの背景（斜線入りの紙の質感）と、段階3以上で下辺に重ねる元素の帯（透過。元素ごと7枚）。docs/traveler/ASSETS.md
  var NIGHT_BACKGROUND = '/assets/traveler/night/bg-free.jpg';
  var NIGHT_EDGE_KEYS = ['pyro', 'hydro', 'anemo', 'electro', 'dendro', 'cryo', 'geo'];
  function loadImage(src, done) {
    return new Promise(function (resolve) {
      var im = new Image();
      im.decoding = 'async';
      im.onload = function () { done(im); schedule(); resolve(); };
      im.onerror = function () { resolve(); };
      im.src = src;
    });
  }
  // 元素ごとの夜の背景（依頼者提供。紙の質感と斜線は共通、色だけ元素ごと）。風は共通の背景をそのまま使うので無い
  var NIGHT_BASE_KEYS = ['pyro', 'hydro', 'electro', 'dendro', 'cryo', 'geo'];
  var nightBg = null, nightEdges = {}, nightBases = {};
  // 夜テーマの7元素の行とバッジに使う元素アイコン（点灯＝元の色、未点灯＝淡い灰色に塗り替えた物）
  var nightIcons = {}, nightIconsGray = {}, silverIconsGray = {};
  var iconsReady = Promise.all(NIGHT_EDGE_KEYS.map(function (k) {
    // 白銀 v2 の未選択は、明るい背景で読める銀灰色
    return loadImage('/assets/traveler/icons/' + k + '.webp', function (im) { nightIcons[k] = im; nightIconsGray[k] = C.tintIcon(im, '#c3cbd2'); silverIconsGray[k] = C.tintIcon(im, '#9ea7af'); });
  }));
  // 紋章（形＝診断の元素×色＝カードの元素の 49 種＋未明の星）。使う一枚だけを読む
  var marks = {}, markWaits = {};
  function needMark(key) {
    if (!markWaits[key]) markWaits[key] = loadImage(C.markSrc(key), function (im) { marks[key] = im; });
    return markWaits[key];
  }
  // 第35回：戦闘スタイルの紋章（カードのチップに使う。星縁と同じ素材）
  var battleImgs = {};
  var battleReady = Promise.all(C.BATTLE_IDS.map(function (b) { return loadImage('/assets/seien/battle/' + b + '.png', function (im) { battleImgs[b] = im; }); }));
  function currentMarkKey() { return C.crestState(shownTheme() || cardKey(), shownDiag(), D).markKey; }
  var nightBgReady = Promise.all([loadImage(NIGHT_BACKGROUND, function (im) { nightBg = im; })].concat(
    NIGHT_EDGE_KEYS.map(function (k) { return loadImage('/assets/traveler/night/edge-' + k + '.webp', function (im) { nightEdges[k] = im; }); }),
    NIGHT_BASE_KEYS.map(function (k) { return loadImage('/assets/traveler/night/bg-' + k + '.jpg', function (im) { nightBases[k] = im; }); })));

  // フリー版 v2：元素ごとの背景と段階ごとの重ね素材（C.NIGHT_FREE_V2 の設定から読む）
  var nightV2 = {};
  var v2Ready = Promise.all(Object.keys(C.NIGHT_FREE_V2).map(function (k) {
    var cfg = C.NIGHT_FREE_V2[k];
    if (!cfg.dir) return Promise.resolve();
    var set = nightV2[k] = { background: null, layers: {} };
    var base = '/assets/traveler/night/' + cfg.dir + '/';
    return Promise.all([loadImage(base + 'bg.webp', function (im) { set.background = im; })].concat(
      cfg.layers.map(function (ly) { return loadImage(base + ly.src + '.webp', function (im) { set.layers[ly.src] = im; }); })));
  }));

  // 白銀 v2：段階ごとの背景（C.SILVER_FREE_V2 の設定から読む）
  var silverV2Sets = {};
  var silverReady = Promise.all(Object.keys(C.SILVER_FREE_V2).map(function (k) {
    var cfg = C.SILVER_FREE_V2[k], set = silverV2Sets[k] = {};
    var names = Object.keys(cfg.stages).map(function (t) { return cfg.stages[t]; });
    return Promise.all(names.map(function (n) { return loadImage('/assets/traveler/silver/' + cfg.dir + '/' + n + '.webp', function (im) { set[n] = im; }); }));
  }));

  // 第45回：有償テーマの完成画像（7枚・各 20〜70KB）
  var paidImgs = {};
  var paidReady = Promise.all(C.PAID_ORDER.map(function (k) { return loadImage(C.paidSrc(k), function (im) { paidImgs[k] = im; }); }));

  // ---------- 見本の人物画像 ----------
  // 正式な人物原画（利用条件を確認した物）を受け取ったら { src: 'assets/traveler/sample/…webp' } を入れ、公開リストにも加える。
  // 無いあいだは null：見本は人物なしの風景ポスター（湖面を大きく、名前は空に）。承認モックの人物・図形の仮素材は使わない。
  // 本人が画像を選ぶと、こちらは使わない。素材の一覧・差し替え手順：docs/traveler/ASSETS.md
  var SAMPLE_PORTRAIT = null;
  var samplePhoto = null;
  var samplePhotoReady = Promise.resolve();
  if (SAMPLE_PORTRAIT && SAMPLE_PORTRAIT.src) {
    samplePhotoReady = new Promise(function (resolve) {
      var sp = new Image();
      sp.decoding = 'async';
      sp.onload = function () { samplePhoto = sp; schedule(); resolve(); };
      // 読めなくても作成は続ける（画像なしの面で描く）
      sp.onerror = function () { resolve(); };
      sp.src = SAMPLE_PORTRAIT.src;
    });
  }

  // ---------- 描画 ----------
  var canvas = $('card'), ctx = canvas.getContext('2d');
  var rafId = 0;
  function schedule() { if (!rafId) rafId = requestAnimationFrame(function () { rafId = 0; render(); }); }
  function assetsFor(theme) {
    var dark = theme === 'night', silver = theme === 'silver';
    return { motifs: motifImgs, oshiEl: oshiElOf, paid: paidImgs, photo: photo || (state.sample ? samplePhoto : null), background: dark ? nightBg : null, bases: dark ? nightBases : null, edges: dark ? nightEdges : null, icons: dark || silver ? nightIcons : null, v2: dark ? nightV2 : null, silver: silver ? silverV2Sets : null, iconsGray: dark ? nightIconsGray : silver ? silverIconsGray : null, emblems: assets.emblems, emblemsGray: dark ? assets.emblemsGray : (assets.emblemsGrayLight || assets.emblemsGray), marks: marks, battle: battleImgs };
  }
  var lastReport = null;
  function render() {
    needMark(currentMarkKey()); needMark('plain'); (state.oshi || []).forEach(needMotif);
    var dg = shownDiag();
    var verified = !!dg && !tryOn && tier === 0 && (!!unlock || !!resultDiag());   // 星縁 Preview の特典（判定関数の結果）。比較見本の印は付けない
    var wm = !!tryOn || (!!tryTheme && !themeOwned(tryTheme)) || (tier > 0 && !unlock);   // 第55回：試着中は透かし。第56回：未ログインで見る 2/4〜4/4 も透かし（ログイン中は本人の段階で描く）
    lastReport = C.draw(ctx, viewState(), assetsFor(state.theme), verified ? { data: D, diag: dg, verified: true, paidTheme: true, watermark: wm } : { data: D, diag: dg, compare: !!dg, paidTheme: true, watermark: wm });   // 画面上は試着も描く
    placeCrestTap();
    if (fitOn) { syncFit(); drawFit(); }
    canvas.dataset.truncated = lastReport.truncated.join(',');
    canvas.dataset.overflow = String(lastReport.overflowY);
    renderThumbs();
    ensureFonts();
    schedulePreview();
    copyMini();
  }
  // スマホで下へ進んだ時に上に重ねる小さな写し（見えている時だけ描き写す）
  function copyMini() {
    var m = $('miniPv'); if (!m || !m.classList.contains('on')) return;
    var mc = $('miniCanvas'), g = mc.getContext('2d');
    g.clearRect(0, 0, mc.width, mc.height); g.drawImage(canvas, 0, 0, mc.width, mc.height);
  }
  // 星縁のマイページへ渡す縮小画像（カードの内容が変わったら描き直したものを置く）。
  // 画像（写真）を選んでいる時は保存しない：画像はメモリ内だけという約束を守る（その時は星縁側に何も出さない）
  var PREVIEW_KEY = 'ed_traveler_card_preview_v1', previewTimer = 0;
  // 第31回：星縁へ進む時だけ、本人が選べばカードの画像を小さな正方形にして渡す（端末内の受け渡し。星縁が受け取ったらすぐ消す）
  var AVATAR_HANDOFF_KEY = 'ed_traveler_card_avatar_v1';
  function handoffAvatar() {
    try {
      localStorage.removeItem(AVATAR_HANDOFF_KEY);
      if (!photo || !$('seienAva').checked) return;
      var w = photo.width, h = photo.height, z = Math.max(1, state.image.zoom || 1), side = Math.min(w, h) / z;
      var x = Math.min(Math.max(0, (state.image.cx || 0.5) * w - side / 2), w - side), y = Math.min(Math.max(0, (state.image.cy || 0.5) * h - side / 2), h - side);
      var c = document.createElement('canvas'); c.width = c.height = 320; var g = c.getContext('2d');
      if (state.image.flip) { g.translate(320, 0); g.scale(-1, 1); }
      g.drawImage(photo, x, y, side, side, 0, 0, 320, 320);
      localStorage.setItem(AVATAR_HANDOFF_KEY, JSON.stringify({ at: Date.now(), src: c.toDataURL('image/jpeg', 0.82) }));
    } catch (e) { /* 渡せなくても登録は続けられる */ }
  }
  function writePreview() {
    try {
      if (tier > 0 || state.sample || !state.name || tryOn || tryTheme) return;   // 試着中の画面は星縁へ渡さない
      if (fromEti && fromEti.trial) return;   // 結果の印を見比べている間も渡さない
      if (photo) { localStorage.removeItem(PREVIEW_KEY); return; }
      var sm = document.createElement('canvas'); sm.width = 800; sm.height = 450;
      sm.getContext('2d').drawImage(canvas, 0, 0, 800, 450);
      localStorage.setItem(PREVIEW_KEY, JSON.stringify({ sig: JSON.stringify(state), st: resultDiag() ? resultDiag().code + ':3' : unlock && unlock.code ? unlock.code + ':' + ownStage() : '', src: sm.toDataURL('image/jpeg', 0.82) }));
      return true;
    } catch (e) { /* 置けなくても作成は続けられる */ }
  }
  function schedulePreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(writePreview, 700);
  }
  // 「私のページの URL で X に共有」：この画面は通信しない。縮小画像を端末に置いて私のページへ進み、私のページがカードを保存してから
  //   その URL（/t/:slug）で共有する → X のプレビュー（OGP）に、このカードがそのまま出る。写真を使ったカードは端末の外に出さない約束なので使えない
  var SHARE_X_KEY = 'ed_traveler_share_x_v1';
  var thumbs = {};
  var thumbTimer = null;
  function renderThumbs() {
    clearTimeout(thumbTimer);
    thumbTimer = setTimeout(function () {
      C.THEMES.forEach(function (t) {
        var c = thumbs[t];
        if (!c) return;
        var x = c.getContext('2d');
        x.save();
        x.setTransform(c.width / C.W, 0, 0, c.height / C.H, 0, 0);
        var s = Object.assign({}, state, { theme: t, sample: false });
        C.draw(x, Object.assign(s, { cardTheme: '' }), assetsFor(t), { data: D, tier: 0 });
        x.restore();
      });
      renderPaidThumbs();
    }, 120);
  }
  // フォント（Google Fonts は字の範囲ごとに読む）。使う字を読み終えたら描き直す
  var fontKeys = {};
  function ensureFonts() {
    if (!document.fonts || !document.fonts.load) return;
    var texts = [state.name || '旅人', '旅人の記録', state.oshi.join(''), state.bio, state.tags.join(''), '性別推し可時々聞き専不可翌自己選択診断連携解析完全見本比較×／：0123456789AR VC'];
    if (state.eti.code) { var t = D.TYPES[state.eti.code]; texts.push(t.name + t.keywords); }
    D.ELEMENTS.forEach(function (e) { texts.push(e.ja); });
    D.WEAPONS.forEach(function (w) { texts.push(w.ja); });
    var all = texts.join('');
    var key = all;
    if (fontKeys[key]) return fontKeys[key];
    fontKeys[key] = Promise.all([
      document.fonts.load('400 32px "Noto Serif JP"', all),
      document.fonts.load('400 30px "Noto Sans JP"', all),
      document.fonts.load('500 46px "Noto Serif JP"', all),
      document.fonts.load('600 34px "Noto Serif JP"', all),
      document.fonts.load('700 108px "Noto Serif JP"', all),
      document.fonts.load('italic 500 150px "Cormorant Garamond"', 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789/' + (state.name || '')),
      document.fonts.load('italic 600 20px "Cormorant Garamond"', 'ETI0123456789/'),
      document.fonts.load('500 16px "Cormorant Garamond"', 'MONDAY'),
    ]).then(function (res) {
      var loadedAny = res.some(function (r) { return r && r.length; });
      if (loadedAny) schedule();
    }).catch(function () { /* 代わりの字体で描く */ });
    return fontKeys[key];
  }
  // 保存の前に、字体と見本の人物画像の読み込みを待つ（プレビューと同じ見た目で保存するため）
  function whenReady() {
    var waits = [paidReady, samplePhotoReady, nightBgReady, iconsReady, v2Ready, silverReady, battleReady, needMark('plain'), needMark(currentMarkKey()), ensureFonts() || Promise.resolve()];
    if (document.fonts && document.fonts.ready) waits.push(document.fonts.ready);
    return Promise.all(waits).catch(function () { /* 読めない物があっても保存は続ける */ });
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule);
  // 字体の一部（数字・かなの分割ファイル）が後から届いた時も描き直す（プレビューと保存 PNG を一致させる）
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', schedule);

  // ---------- 第33回：紋章を押すと、解放の状況（この作成画面だけ。保存した PNG では押せない） ----------
  //   本人の画面なので、本人の診断・段階・購入の状況を出す（星縁で他の人のカードを見る時は、購入の状況を出さない）
  function placeCrestTap() {
    var b = $('crestTap'), box = C.crestBox(viewState(), D);
    if (!box) { b.hidden = true; return; }
    b.hidden = false;
    b.style.left = (box.x / C.W * 100) + '%'; b.style.top = (box.y / C.H * 100) + '%';
    b.style.width = (box.r * 2 / C.W * 100) + '%'; b.style.height = 'auto'; b.style.aspectRatio = '1';
  }
  var STAGE_ROWS = [[0, '1/4', '未診断', '未明の星・タイプ名なし'], [3, '2/4', '元素診断済み', '診断の紋章と正式なタイプ名'], [5, '3/4', '解析済み', '解析か完全解析のどちらか1つ・上位の背景'], [6, '4/4', '完全解析済み', '解析と完全解析の両方・特別な背景']];
  function elJa(k) { var e = D.ELEMENTS.filter(function (x) { return x.key === k; })[0]; return e ? e.ja : ''; }
  function openCrest() {
    var cs = C.crestState(cardKey(), shownDiag(), D), t = cs.type, h = '';
    $('crestImg').src = C.markSrc(cs.markKey);
    $('crestKicker').textContent = t ? '元素診断（ETI）' : 'まだ元素診断をしていない紋章';
    $('crestTitle').textContent = t ? t.name : '未明の星';
    $('crestCode').textContent = t ? t.code + ' · ' + elJa(t.element) + '元素' : '';
    var stageList = function (cur, own) {
      return '<ul class="cs-stages">' + STAGE_ROWS.map(function (r) {
        return '<li class="' + (r[0] === cur ? 'on' : '') + (own && r[0] <= own ? ' own' : '') + '"><b>' + r[1] + '</b><span>' + r[2] + '<br><small>' + r[3] + '</small>' + (r[0] === cur ? '<span class="tag">このカード</span>' : '') + (own && r[0] === own && r[0] !== cur ? '<span class="tag">あなた</span>' : '') + '</span></li>';
      }).join('') + '</ul>';
    };
    if (!t) {
      h += '<p class="cs-note">元素診断を受けると、この紋章があなたの元素の形に変わり、正式なタイプ名がカードに刻まれます（2/4）。診断は無料です。</p>' + stageList(0, 0) +
        '<div class="cs-actions"><a class="btn primary block" href="/" data-crest="diagnose">無料で元素診断を受ける</a></div>';
    } else if (!cs.matched) {
      h += '<p class="cs-note">このカードは<b>' + elJa(cs.color) + 'カラー</b>なので、紋章の色は' + elJa(cs.color) + '、背景と点灯は 1/4 で表示しています。あなたの解放段階は <b>' + STAGE_ROWS.filter(function (r) { return r[0] === cs.owned; })[0][1] + '（' + STAGE_ROWS.filter(function (r) { return r[0] === cs.owned; })[0][2] + '）</b>のまま変わりません。</p>' +
        stageList(0, cs.owned) +
        '<p class="cs-note">' + elJa(t.element) + 'カラーのカードにすると、解放した背景と点灯で表示されます。</p>' +
        '<div class="cs-actions"><button type="button" class="btn primary block" data-crest="match" data-el="' + t.element + '">' + elJa(t.element) + 'カラーにする</button></div>';
    } else {
      h += stageList(cs.tier, cs.owned);
      if (cs.owned >= 5) h += '<div class="cs-actions"><a class="btn primary block" href="/mypage.html" data-crest="read">購入済みのレポートを読む</a>' + (cs.owned < 6 ? '<a class="btn ghost block" href="/complete-sample.html?from=mypage" data-crest="complete">完全解析（4/4）について見る</a>' : '') + '</div>';
      else h += '<p class="cs-note">解析レポートか完全解析レポートのどちらか1つで 3/4、両方そろうと 4/4 が解放されます。購入は元素診断の結果の画面からできます。</p>' +
        '<div class="cs-actions"><a class="btn primary block" href="/report_sample.html" target="_blank" rel="noopener" data-crest="report">解析レポートの見本を読む</a><a class="btn ghost block" href="/complete-sample.html?from=result" target="_blank" rel="noopener" data-crest="complete">完全解析について見る</a></div>';
    }
    if (tier > 0) h += '<p class="cs-note" style="font-size:12px;color:#8193a0">Preview の見本の状態です。実際の診断・購入とはまだ連携していません。</p>';
    $('crestBody').innerHTML = h;
    track('traveler_crest_open', { state: !t ? 'none' : !cs.matched ? 'other' : cs.owned >= 5 ? 'owned' : 'diag' });
    var d = $('crestSheet'); if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  }
  $('crestTap').addEventListener('click', openCrest);
  $('crestSheet').addEventListener('click', function (e) {
    var a = e.target.closest('[data-crest]'); if (!a) { if (e.target === $('crestSheet')) $('crestSheet').close(); return; }
    track('traveler_crest_action', { action: a.getAttribute('data-crest') });
    if (a.getAttribute('data-crest') === 'match') { var k = a.getAttribute('data-el'); $('crestSheet').close(); update(function (st) { st.accent = k; }, true); }
  });

  // ---------- 画面の部品 ----------
  function chipButtons(box, items, isOn, onClick, isDisabled) {
    box.replaceChildren();
    items.forEach(function (it) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = it.label;
      b.setAttribute('aria-pressed', String(!!isOn(it)));
      if (isDisabled && isDisabled(it)) b.disabled = true;
      b.addEventListener('click', function () { onClick(it); });
      box.append(b);
    });
  }

  // テーマ（縮小プレビュー付き）
  var themeDesc = { night: '濃紺の斜め分割（標準）', silver: '明るい曲線と余白', edge: '白黒と大胆な直線' };
  (function buildThemes() {
    var box = $('themes');
    C.THEMES.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button'; b.dataset.theme = t;
      var c = document.createElement('canvas'); c.width = 320; c.height = 180;
      thumbs[t] = c;
      var s = document.createElement('span');
      s.textContent = C.THEME_LABEL[t];
      var sm = document.createElement('small'); sm.textContent = themeDesc[t]; s.append(sm);
      b.append(c, s);
      b.addEventListener('click', function () { setTry(''); justBought = ''; update(function (st) { st.theme = t; st.cardTheme = ''; }, true); });   // 無料のデザインへ戻す（覚醒の背景と選択状態はそのまま）
      box.append(b);
    });
  })();

  // 第45回：有償カードテーマ（7種）。押すとその場で試着（購入済みはそのまま適用）
  var paidThumbs = {};
  (function buildPaid() {
    var box = $('paidThemes');
    C.PAID_ORDER.forEach(function (k) {
      var t = C.PAID_THEMES[k], el = D.ELEMENTS.filter(function (e) { return e.key === k; })[0];
      var b = document.createElement('button');
      b.type = 'button'; b.dataset.paid = k;
      var c = document.createElement('canvas'); c.width = 320; c.height = 180; paidThumbs[k] = c;
      var s0 = document.createElement('span'); s0.className = 'pt';
      s0.innerHTML = '<b>' + t.ja + '<small>' + (el ? el.ja : '') + 'のテーマ</small></b><em></em>';
      b.append(c, s0);
      b.addEventListener('click', function () { pickPaid(k); });
      box.append(b);
    });
  })();
  function pickPaid(k) {
    if (themeOwned(k)) { setTry(''); justBought = ''; update(function (st) { st.cardTheme = k; }, true); return; }
    // v6.2：販売期間の外は試着もしない（購入済みのテーマは期間に関係なく使える）
    if (C.themeSalePhase() !== 'during') { setTry(''); sync(); return; }
    setTry(tryTheme === k ? '' : k);
    track('card_theme_try', { theme: k });
    sync(); schedule();
  }
  function paidLabel(k) { var t = C.PAID_THEMES[k], el = D.ELEMENTS.filter(function (e) { return e.key === k; })[0]; return '「' + t.ja + '」（' + (el ? el.ja : '') + '）'; }
  function etiElJa() { var dg = shownDiag(), ty = dg && D.TYPES[dg.code]; var el = ty ? D.ELEMENTS.filter(function (e) { return e.key === ty.element; })[0] : null; return el ? el.ja : ''; }
  function buyThemeHref(k) { return '/seien.html#/buy/card_theme/' + k + '/-/card'; }
  function syncPaid() {
    var cur = shownTheme();
    document.querySelectorAll('#paidThemes button').forEach(function (b) {
      var k = b.dataset.paid, own = themeOwned(k);
      b.setAttribute('aria-pressed', String(state.cardTheme === k && !tryTheme));
      b.dataset.try = tryTheme === k ? '1' : '';
      var em = b.querySelector('em'); var ph = C.themeSalePhase(); b.disabled = !own && ph !== 'during';
      em.textContent = own ? (state.cardTheme === k ? '使用中' : '購入済み') : ph !== 'during' ? C.THEME_SALE_LABEL[ph] : tryTheme === k ? '試着中' : '税込500円・' + C.THEME_SALE_LABEL[ph]; em.className = own ? 'own' : '';
    });
    // 第53回：有償テーマは左寄せ（紋章は右上）に固定。夜／白銀の選択で配置を変えないため、位置の選択は出さない
    var et = etiElJa(), elT = cur ? D.ELEMENTS.filter(function (e) { return e.key === cur; })[0] : null;
    $('paidNote').textContent = cur ? (et ? 'あなたのETIは' + et + '・テーマは' + (elT ? elT.ja : '') + '。' : '未診断のため、紋章は未明の星（テーマの色）です。') + '紋章の形と名前はあなたのETI、色はテーマ、菱形はあなたのETI段階で点灯します。' : '購入後すぐに完成デザインを使えます。紋章の色はテーマに合わせ、菱形はあなたのETI段階に合わせて点灯します。押すと、その場で試着できます。';
    var bar = $('tryBar');
    if (tryTheme && justBought === tryTheme && themeOwned(tryTheme)) {
      bar.hidden = false; bar.className = 'try-bar own';
      bar.innerHTML = '<p>' + paidLabel(tryTheme) + 'を購入しました。<small>使うまで、公開中のカードの見た目は変わりません。</small></p><div class="row"><button type="button" class="btn primary" data-try="use">このテーマを使う</button><button type="button" class="btn ghost" data-try="stop">今は使わない</button></div>';
    } else if (tryTheme) {
      bar.hidden = false; bar.className = 'try-bar';
      bar.innerHTML = '<p>試着中：' + paidLabel(tryTheme) + '<small>試着は画面の表示だけです。保存・共有・星縁のカードには使いません。</small></p><div class="row"><a class="btn primary" data-try="buy" href="' + buyThemeHref(tryTheme) + '">税込500円で購入へ</a><button type="button" class="btn ghost" data-try="stop">試着をやめる</button></div>' +
        (state.name ? '<button type="button" class="btn ghost" data-try="free">試着をやめて、いまのデザインで保存</button>' : '');
    } else { bar.hidden = true; bar.innerHTML = ''; }
  }
  $('tryBar').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-try]'); if (!b) return;
    var a = b.dataset.try;
    if (a === 'buy') { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* 続ける */ } track('card_theme_buy_press', { theme: tryTheme }); return; }   // 下書きを保ったまま購入画面へ
    if (a === 'use') { var k = tryTheme; setTry(''); justBought = ''; update(function (st) { st.cardTheme = k; }, true); toast(paidLabel(k) + 'を使います'); return; }
    if (a === 'stop') { setTry(''); justBought = ''; sync(); schedule(); return; }
    if (a === 'free') { setTry(''); justBought = ''; sync(); schedule(); setTimeout(function () { $('savePng').click(); }, 60); }
  });
  function nudgeTry() {
    var bar = $('tryBar'); if (bar.hidden) return;
    bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash');
    bar.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    toast('試着中のテーマは、購入後に保存・共有できます');
  }
  function renderPaidThumbs() {
    C.PAID_ORDER.forEach(function (k) {
      var c = paidThumbs[k]; if (!c) return;
      var x = c.getContext('2d'); x.save(); x.setTransform(c.width / C.W, 0, 0, c.height / C.H, 0, 0);
      var dg = shownDiag(), vf = !!dg && !tryOn && tier === 0 && !!unlock;
      needMark(C.crestState(k, dg, D).markKey);
      var wk = !themeOwned(k);   // 第55回：未購入のテーマの見本は透かし
      C.draw(x, Object.assign({}, state, { cardTheme: k, sample: false }), assetsFor(state.theme), vf ? { data: D, diag: dg, verified: true, paidTheme: true, watermark: wk } : { data: D, diag: dg, compare: !!dg, paidTheme: true, watermark: wk });
      x.restore();
    });
  }
  function syncThemes() {
    syncPaid();
    document.querySelectorAll('#themes button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.theme === state.theme && !shownTheme()));
      if (b.dataset.theme === 'edge') b.hidden = state.theme !== 'edge';   // 2026-12-11：選べるのは夜・白銀の2つ（EDGE を使っている人だけ表示を残す）
    });
  }
  // カードの元素カラー：7元素の色の丸（暗い画面で見分けやすい淡い色）。「自動」は好きな元素の一つ目
  var EL_SWATCH = { anemo: '#8ec9b8', geo: '#d4b46e', pyro: '#d68b7c', hydro: '#7f9fd6', electro: '#ad98cd', dendro: '#a8c47e', cryo: '#a6d3e3' };
  function syncAccents() {
    var box = $('accents');
    if (!box.children.length) {
      [{ key: 'auto', ja: '自動' }].concat(D.ELEMENTS).forEach(function (e) {
        var b = document.createElement('button');
        b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.accent = e.key;
        b.className = 'elc' + (e.key === 'auto' ? ' auto' : '');
        b.innerHTML = '<i style="background:' + (EL_SWATCH[e.key] || 'conic-gradient(#8ec9b8,#d4b46e,#d68b7c,#7f9fd6,#ad98cd,#a8c47e,#a6d3e3,#8ec9b8)') + '"></i><span>' + e.ja + '</span>';
        b.addEventListener('click', function () { update(function (st) { st.accent = e.key; }, true); });
        box.append(b);
      });
    }
    box.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.accent === state.accent)); });
  }
  function syncTiers() {
    var items = [{ t: 0, label: '未診断' }, { t: 3, label: '元素診断済み' }, { t: 5, label: '解析済み' }, { t: 6, label: '完全解析済み' }];
    chipButtons($('tiers'), items, function (it) { return tier === it.t; }, function (it) {
      tier = it.t;
      if (tier > 0) track('traveler_tier_preview', { tier: tier, theme: state.theme });
      sync(); schedule();
    });
    var els = [{ k: '', label: 'カードと同じ' }].concat(D.ELEMENTS.map(function (e) { return { k: e.key, label: e.ja }; }));
    chipButtons($('diagEls'), els, function (it) { return diagEl === it.k; }, function (it) { diagEl = it.k; sync(); schedule(); });
    $('diagElRow').hidden = tier === 0;
  }
  // 第56回：ログイン中（星縁から本人の状態を受け取った時）は段階の見本を出さず、本人の段階で描く
  if (unlock) tier = 0;
  $('compareBox').hidden = !!unlock; // 本番では上で return 済み（ここへ来るのは Preview・ローカルだけ）

  // 戦闘スタイル（任意・カードの画像には出さない。星縁のプロフィールへ引き継ぐ）。紋章は星縁と同じ素材
  var BATTLE = [['burst', '一撃必殺', '#D9947C'], ['combo', '連撃・手数', '#8CB9DC'], ['reaction', '元素反応', '#B29ADD'], ['balance', 'チームバランス', '#8FC5AD'], ['support', '支援・サポート', '#CDC69A'],
    ['oshi', '推しで戦う', '#D5A0BC'], ['skill', '技術を極めたい', '#8ACAD2'], ['abyss', '高難度攻略', '#8D9CD6'], ['roman', 'ロマン火力', '#E6B36D'], ['steady', '安定重視', '#AABBC7']];
  function syncBattle() {
    var box = $('battle'), max = C.BATTLE_MAX || 3;
    if (!box.children.length) {
      BATTLE.forEach(function (x) {
        var b = document.createElement('button'); b.type = 'button'; b.dataset.battle = x[0]; b.className = 'btp'; b.style.setProperty('--bc', x[2]);
        b.innerHTML = '<i style="-webkit-mask-image:url(/assets/seien/battle/' + x[0] + '.png);mask-image:url(/assets/seien/battle/' + x[0] + '.png)"></i><span>' + x[1] + '</span>';
        b.addEventListener('click', function () {
          var on = state.battle.indexOf(x[0]) >= 0;
          if (!on && state.battle.length >= max) { toast('戦闘スタイルは' + max + 'つまでです（選んだものはそのままです）'); return; }
          update(function (st) { st.battle = on ? st.battle.filter(function (v) { return v !== x[0]; }) : st.battle.concat([x[0]]); }, true);
        });
        box.append(b);
      });
    }
    box.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(state.battle.indexOf(b.dataset.battle) >= 0)); });
    $('battleCount').textContent = state.battle.length + '/' + max;
    // 前に4つ選んだ人：消さずに残し、3つまで減らしてもらう（カードには先頭3つ）
    $('battleOver').hidden = state.battle.length <= max;
  }

  // 推し
  function syncOshi() {
    var box = $('oshiList');
    var list = state.oshi.length ? state.oshi.slice() : [''];
    var active = document.activeElement;
    var focusIdx = active && active.dataset && active.dataset.oshi != null ? +active.dataset.oshi : -1;
    if (box.children.length === list.length && focusIdx >= 0) {
      $('oshiCount').textContent = state.oshi.length + '/' + L.oshi;
      $('addOshi').disabled = state.oshi.length >= L.oshi || !state.oshi.length;
      return; // 入力中は作り直さない（変換中の文字を失わない）
    }
    box.replaceChildren();
    list.forEach(function (v, i) {
      var row = document.createElement('div'); row.className = 'row';
      // 追補v2 §6：推しの名前の前にモチーフ（入力中に差し替え。登録にない名前は無地の星印）
      var mi = document.createElement('span'); mi.className = 'oshi-mi'; mi.setAttribute('aria-hidden', 'true');
      var mim = document.createElement('img'); mim.alt = ''; mim.width = 30; mim.height = 30; mim.src = oshiMotifSrc(v); mi.append(mim); row.append(mi);
      var inp = document.createElement('input');
      inp.type = 'text'; inp.value = v; inp.maxLength = L.oshiItem * 2; inp.placeholder = i === 0 ? '例：旅の仲間' : '推し ' + (i + 1);
      inp.dataset.oshi = String(i);
      if ($('charList')) inp.setAttribute('list', 'charList');
      inp.setAttribute('aria-label', '推し ' + (i + 1));
      inp.addEventListener('input', function () { mim.src = oshiMotifSrc(inp.value.trim()); onOshiInput(); });
      row.append(inp);
      if (list.length > 1) {
        var del = document.createElement('button'); del.type = 'button'; del.className = 'btn ghost'; del.style.width = '44px'; del.style.padding = '0';
        del.innerHTML = '<svg class="ico" aria-hidden="true"><use href="#i-x"/></svg>';
        del.setAttribute('aria-label', '推し ' + (i + 1) + ' を削除');
        del.addEventListener('click', function () {
          update(function (st) { var a = currentOshiInputs(); a.splice(i, 1); st.oshi = a; });
          $('oshiList').replaceChildren(); syncOshi();
        });
        row.append(del);
      }
      box.append(row);
    });
    $('oshiCount').textContent = state.oshi.length + '/' + L.oshi;
    $('addOshi').disabled = state.oshi.length >= L.oshi || !state.oshi.length;
  }
  // 推しの元素（登録名だけ。モチーフの対応表の元素を使う）。文字色に使う
  function oshiElOf(name) { var M = window.SC_MOTIFS, k = M && name ? M.keyOf(name) : null; return k ? k.split('-')[0] : ''; }
  function oshiMotifSrc(name) { var M = window.SC_MOTIFS, s = M && name ? M.srcOf(name) : null; return s || '/assets/traveler/marks/plain.webp'; }
  // カードに描くモチーフ（読み込めたものだけ描く。読めなくても名前はそのまま）
  function needMotif(name) { if (!name || motifImgs.hasOwnProperty(name)) return; var s = oshiMotifSrc(name); motifImgs[name] = null; loadImage(s, function (im) { motifImgs[name] = im; }); }
  function currentOshiInputs() { return Array.prototype.map.call(document.querySelectorAll('#oshiList input'), function (x) { return x.value; }); }
  function onOshiInput() { update(function (st) { st.oshi = currentOshiInputs(); }); }
  $('addOshi').addEventListener('click', function () {
    if (state.oshi.length >= L.oshi) return;
    var row = document.createElement('div'); row.className = 'row';
    var vals = currentOshiInputs().filter(Boolean);
    vals.push('');
    $('oshiList').replaceChildren();
    // 空欄を一つ足して描き直す（空欄は状態には入らない）
    var box = $('oshiList');
    vals.forEach(function (v, i) {
      var r = document.createElement('div'); r.className = 'row';
      var inp = document.createElement('input');
      inp.type = 'text'; inp.value = v; inp.maxLength = L.oshiItem * 2; inp.placeholder = '推し ' + (i + 1); inp.dataset.oshi = String(i);
      inp.setAttribute('aria-label', '推し ' + (i + 1));
      if ($('charList')) inp.setAttribute('list', 'charList');
      var mi = document.createElement('span'); mi.className = 'oshi-mi'; mi.setAttribute('aria-hidden', 'true');
      var mim = document.createElement('img'); mim.alt = ''; mim.width = 30; mim.height = 30; mim.src = oshiMotifSrc(v); mi.append(mim);
      inp.addEventListener('input', function () { mim.src = oshiMotifSrc(inp.value.trim()); onOshiInput(); });
      r.append(mi, inp); box.append(r);
    });
    box.lastChild.querySelector('input').focus();
  });

  // 一つだけ選ぶ部品（radiogroup）。矢印キーで移動・選択できる
  function radioChips(box, items, current, onPick) {
    box.replaceChildren();
    items.forEach(function (it, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.textContent = it.label;
      var on = it.key === current;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
      b.addEventListener('click', function () { onPick(it.key); });
      b.addEventListener('keydown', function (e) {
        var d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        var next = items[(i + d + items.length) % items.length];
        onPick(next.key);
        var btns = box.querySelectorAll('button');
        btns[(i + d + items.length) % items.length].focus();
      });
      box.append(b);
    });
  }
  var mbtiOpen = false, lastMbti = '';
  function syncRadios() {
    radioChips($('gender'), [{ key: 'hidden', label: '表示しない' }, { key: 'female', label: '女性' }, { key: 'male', label: '男性' }, { key: 'other', label: 'その他' }], state.gender,
      function (k) { update(function (st) { st.gender = k; }); });
    var age = state.age;
    radioChips($('ageMode'), [{ key: 'hidden', label: '表示しない' }, { key: 'adult', label: '20歳以上' }, { key: 'decade', label: '年代' }, { key: 'half', label: '前半・後半' }, { key: 'exact', label: '年齢を入力' }], age.mode,
      function (k) { update(function (st) { st.age.mode = k; }); });
    radioChips($('ageDecade'), C.AGE_DECADES.map(function (d) { return { key: d, label: d + '代' }; }), age.decade,
      function (k) { update(function (st) { st.age.decade = k; }); });
    radioChips($('ageHalf'), [{ key: 'early', label: '前半' }, { key: 'late', label: '後半' }], age.half,
      function (k) { update(function (st) { st.age.half = k; }); });
    $('ageDecade').hidden = age.mode !== 'decade' && age.mode !== 'half';
    $('ageHalf').hidden = age.mode !== 'half';
    $('ageValue').hidden = age.mode !== 'exact';
    // MBTI：表示する時だけ 16 タイプの選択肢を出す（最後に選んだタイプを覚えておく）
    radioChips($('mbtiShow'), [{ key: 'hidden', label: '表示しない' }, { key: 'show', label: 'カードに表示する' }], state.mbti || mbtiOpen ? 'show' : 'hidden',
      function (k) { mbtiOpen = k === 'show'; update(function (st) { st.mbti = k === 'show' ? (st.mbti || lastMbti) : ''; }); });
    radioChips($('mbti'), C.MBTI_TYPES.map(function (t) { return { key: t, label: t }; }), state.mbti,
      function (k) { lastMbti = k; update(function (st) { st.mbti = k; }); });
    $('mbti').hidden = !(state.mbti || mbtiOpen);
    radioChips($('vc'), [{ key: 'hidden', label: '表示しない' }, { key: 'ok', label: '可' }, { key: 'sometimes', label: '時々' }, { key: 'listen', label: '聞き専' }, { key: 'ng', label: '不可' }], state.vc,
      function (k) { update(function (st) { st.vc = k; }); });
  }

  function syncDevices() {
    chipButtons($('devices'), C.DEVICES.map(function (d) { return { key: d, label: d }; }), function (it) { return state.devices.indexOf(it.key) >= 0; }, function (it) {
      update(function (st) { var i = st.devices.indexOf(it.key); if (i >= 0) st.devices.splice(i, 1); else st.devices.push(it.key); });
    });
  }

  // ETI（自己選択）
  var pickEl = null, pickWp = null;
  function syncEti() {
    var t = state.eti.code ? D.TYPES[state.eti.code] : null;
    if (t) { pickEl = t.element; pickWp = t.weapon; }
    chipButtons($('etiEl'), D.ELEMENTS.map(function (e) { return { key: e.key, label: e.ja }; }), function (it) { return pickEl === it.key; }, function (it) { pickEl = it.key; applyPick(); });
    chipButtons($('etiWp'), D.WEAPONS.map(function (w) { return { key: w.key, label: w.ja }; }), function (it) { return pickWp === it.key; }, function (it) { pickWp = it.key; applyPick(); });
    $('etiShow').checked = state.eti.show;
    $('etiKw').checked = state.eti.keywords;
    var out = $('typeOut');
    if (t) {
      out.hidden = false;
      out.replaceChildren();
      var nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = t.name;
      var cd = document.createElement('span'); cd.className = 'cd'; cd.textContent = t.code;
      var kw = document.createElement('div'); kw.className = 'kw'; kw.textContent = t.keywords;
      var lb = document.createElement('span'); lb.className = 'lbl'; lb.textContent = '自己選択';
      var link = document.createElement('a'); link.href = '/type/' + t.code.toLowerCase(); link.textContent = 'このタイプの解説を見る'; link.target = '_blank'; link.rel = 'noopener';
      var meta = document.createElement('div'); meta.className = 'meta'; meta.append(lb, link);
      out.append(nm, cd, kw, meta);
    } else out.hidden = true;
  }
  function applyPick() {
    var e = D.ELEMENTS.filter(function (x) { return x.key === pickEl; })[0];
    var w = D.WEAPONS.filter(function (x) { return x.key === pickWp; })[0];
    if (e && w) update(function (st) { st.eti.code = e.code + w.code; st.eti.show = true; });
    else syncEti();
  }

  function syncFavorites() {
    var box = $('favorites');
    if (!box.children.length) {
      D.ELEMENTS.forEach(function (e) {
        var b = document.createElement('button'); b.type = 'button'; b.dataset.el = e.key;
        var img = document.createElement('img'); img.src = '/assets/traveler/icons/' + e.key + '.webp'; img.alt = ''; img.width = 40; img.height = 40; // カードと同じ新しい元素アイコン
        var s = document.createElement('span'); s.textContent = e.ja;
        b.append(img, s);
        b.setAttribute('aria-label', '好きな元素：' + e.ja);
        b.addEventListener('click', function () { update(function (st) { var i = st.favorites.indexOf(e.key); if (i >= 0) st.favorites.splice(i, 1); else st.favorites.push(e.key); }); });
        box.append(b);
      });
    }
    box.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(state.favorites.indexOf(b.dataset.el) >= 0)); });
  }

  // 第35回：原神で好きなこと（推しキャラの下・任意・3つまで）。4つ目は選択を保ったまま案内
  function syncPlay() {
    var max = L.play || 3, game = D.TAG_GROUPS.filter(function (g) { return g.key === 'game'; })[0].tags;
    chipButtons($('play'), game.map(function (t) { return { key: t, label: t }; }), function (it) { return state.play.indexOf(it.key) >= 0; }, function (it) {
      var on = state.play.indexOf(it.key) >= 0;
      if (!on && state.play.length >= max) { toast('原神で好きなことは' + max + 'つまでです（選んだものはそのままです）'); return; }
      update(function (st) {
        st.play = on ? st.play.filter(function (v) { return v !== it.key; }) : st.play.concat([it.key]);
        // v6.1：遊び方はカードの専用行にだけ。プロフィールタグへ自動で足したり外したりしない
      });
    });
    $('playCount').textContent = state.play.length + '/' + max;
  }
  function syncChecklist() {
    var ul = $('checklist');
    ul.replaceChildren();
    C.visibleItems(state, D).forEach(function (p) {
      var li = document.createElement('li');
      var a = document.createElement('span'); a.textContent = p[0];
      var b = document.createElement('span'); b.textContent = p[1];
      li.append(a, b); ul.append(li);
    });
    var li2 = document.createElement('li');
    var a2 = document.createElement('span'); a2.textContent = '画像';
    var b2 = document.createElement('span'); b2.textContent = photo ? 'あり（端末内で処理）' : 'なし';
    li2.append(a2, b2); ul.append(li2);
    var blocked = tier > 0;
    var noName = !state.name;
    $('savePng').disabled = blocked || noName;
    $('xShare').disabled = blocked || noName;
    $('shareBtn').disabled = blocked || noName;
    $('copyText').disabled = blocked;
    $('saveNote').textContent = blocked ? '段階の比較見本を表示中は保存・共有できません（デザイン → 比較見本で「無料 1/4」に戻してください）。'
      : noName ? 'ニックネームを入力すると保存できます（基本情報）。'
      : state.sample ? '見本の内容のままです。保存すると「見本」の印が入ります。'
      : '保存した画像はこの端末に残ります。サーバーには何も送信されません。';
  }

  function setCount(id, len, max) { var el = $(id); el.textContent = len + '/' + max; el.classList.toggle('over', len > max); }

  // ---------- 入力欄 ⇄ 状態 ----------
  function syncInputs() {
    var setVal = function (id, v) { var el = $(id); if (document.activeElement !== el && el.value !== v) el.value = v; };
    setVal('name', state.name);
    setVal('ar', state.ar);
    setVal('ageValue', state.age.value);
    $('timeShow').checked = state.timeShow;
    setVal('timeStart', state.timeStart);
    setVal('timeEnd', state.timeEnd);
    setVal('bio', state.bio);
    setCount('nameCount', C.textLength($('name').value), L.name);
    setCount('bioCount', C.textLength($('bio').value), L.bio);
    var tp = C.formatActiveTime(state.timeStart, state.timeEnd);
    $('timePreview').textContent = tp ? 'カードの表示：' + tp + (state.timeShow ? '' : '（非表示）') : '';
    $('zoom').value = state.image.zoom; $('zoomOut').textContent = (+state.image.zoom).toFixed(2);
    $('posX').value = state.image.cx; $('posXOut').textContent = Math.round(state.image.cx * 100);
    $('posY').value = state.image.cy; $('posYOut').textContent = Math.round(state.image.cy * 100);
    $('imageControls').hidden = !photo; // 画像を選ぶまでは調整の道具を出さない（最初の画面を軽く）
    ['zoom', 'posX', 'posY', 'flip', 'resetImage', 'removeImage'].forEach(function (id) { $(id).disabled = !photo; });
  }
  function sync() {
    if ((tryOn || state.cardTheme || (typeof tryTheme !== 'undefined' && tryTheme)) && $('paidField') && !$('paidField').__opened) { $('paidField').__opened = true; $('paidField').open = true; }   // 試着中・テーマ使用中は着せ替えを開いておく
    syncThemes(); syncAccents(); syncTiers(); syncInputs(); syncRadios(); syncOshi(); syncDevices(); syncEti(); syncFavorites(); syncPlay(); syncBattle(); $('seienAvaRow').hidden = !photo;
    syncChecklist();
    $('sampleNote').hidden = !state.sample;
    var cs = C.crestState(cardKey(), shownDiag(), D), stg = ['1/4', '', '', '2/4', '', '3/4', '4/4'];
    if (tryOn && tier === 0) { $('statusText').textContent = '試着中：' + elJa(tryOn.el) + 'の背景 ' + (tryOn.tier === 6 ? '4/4' : '3/4') + '・自分のETI ' + stg[cs.owned] + '（保存されません）'; return; }
    if (unlock && tier === 0) { $('statusText').textContent = elJa(cardKey()) + 'の背景 ' + stg[cs.tier] + '・自分のETI ' + (cs.type ? stg[cs.owned] : '1/4（未診断）') + (cs.type ? ' · ' + cs.type.name : '') + ' · ' + C.THEME_LABEL[state.theme]; return; }
    var tt = (tier > 0 ? 'Preview 比較見本' : '未診断') + (cs.type ? ' · ' + cs.type.name + ' · 表示 ' + stg[cs.tier] + (cs.matched ? '' : '（本人は ' + stg[cs.owned] + '）') : ' · 1/4');
    $('statusText').textContent = tt + ' · ' + C.THEME_LABEL[state.theme];
  }

  $('name').addEventListener('input', function (e) { setCount('nameCount', C.textLength(e.target.value), L.name); update(function (st) { st.name = e.target.value; }); });
  $('ar').addEventListener('input', function (e) { update(function (st) { st.ar = e.target.value; }); });
  $('ageValue').addEventListener('input', function (e) { update(function (st) { st.age.value = e.target.value; }); });
  $('ageValue').addEventListener('blur', function () { $('ageValue').value = state.age.value; });
  $('ar').addEventListener('blur', function () { $('ar').value = state.ar; });
  $('timeShow').addEventListener('change', function (e) { update(function (st) { st.timeShow = e.target.checked; }); });
  $('timeStart').addEventListener('change', function (e) { update(function (st) { st.timeStart = e.target.value; st.timeShow = true; }); });
  $('timeEnd').addEventListener('change', function (e) { update(function (st) { st.timeEnd = e.target.value; st.timeShow = true; }); });
  $('bio').addEventListener('input', function (e) { setCount('bioCount', C.textLength(e.target.value), L.bio); update(function (st) { st.bio = e.target.value; }); });
  $('etiShow').addEventListener('change', function (e) {
    if (e.target.checked && !state.eti.code) { e.target.checked = false; toast('元素と武器を選ぶと表示できます'); return; }
    update(function (st) { st.eti.show = e.target.checked; });
  });
  $('etiKw').addEventListener('change', function (e) { update(function (st) { st.eti.keywords = e.target.checked; }); });
  $('clearSample').addEventListener('click', function () {
    state = C.normalizeState(Object.assign(C.defaultState(), { theme: state.theme, accent: state.accent }), D);
    pickEl = pickWp = null;
    $('oshiList').replaceChildren();
    persist(); sync(); schedule();
    goStep(1);
    setTimeout(function () { $('name').focus(); }, 50);
  });
  $('resetAll').addEventListener('click', function () {
    if (!window.confirm('入力した内容と画像をすべて消します。よろしいですか？')) return;
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* なし */ }
    state = C.normalizeState(C.defaultState(), D);
    photo = null; pickEl = pickWp = null; tier = 0;
    $('oshiList').replaceChildren();
    sync(); schedule(); goStep(0);
  });

  // ---------- 画像（端末内だけ） ----------
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('on'); }, 2600);
  }
  function loadFile(file) {
    if (!file) return;
    if (file.size > L.imageMB * 1024 * 1024) { toast('画像が大きすぎます（' + L.imageMB + 'MB まで）'); return; }
    if (file.type && !/^image\//.test(file.type)) { toast('画像ファイルを選んでください'); return; }
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      // 長辺 2400px に縮めて描き直す（向きは画像の情報どおり。EXIF などは引き継がない）
      var iw = img.naturalWidth, ih = img.naturalHeight;
      var sc = Math.min(1, 2400 / Math.max(iw, ih));
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(iw * sc)); c.height = Math.max(1, Math.round(ih * sc));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      photo = c;
      update(function (st) { st.image = { zoom: 1, cx: 0.5, cy: 0.42, flip: false }; }, true);
      $('dragHint').classList.add('on'); setTimeout(function () { $('dragHint').classList.remove('on'); }, 2500);
    };
    img.onerror = function () { URL.revokeObjectURL(url); toast('この画像は読み込めませんでした（HEIC は JPEG に変換してお試しください）'); };
    img.src = url;
  }
  $('file').addEventListener('change', function (e) { loadFile(e.target.files && e.target.files[0]); e.target.value = ''; });
  var drop = $('drop');
  ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
  drop.addEventListener('drop', function (e) { loadFile(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); });
  $('zoom').addEventListener('input', function (e) { update(function (st) { st.image.zoom = +e.target.value; }, true); });
  $('posX').addEventListener('input', function (e) { update(function (st) { st.image.cx = +e.target.value; }, true); });
  $('posY').addEventListener('input', function (e) { update(function (st) { st.image.cy = +e.target.value; }, true); });
  $('flip').addEventListener('click', function () { update(function (st) { st.image.flip = !st.image.flip; }, true); });
  $('resetImage').addEventListener('click', function () { update(function (st) { st.image = { zoom: 1, cx: 0.5, cy: 0.5, flip: false }; }, true); });
  $('removeImage').addEventListener('click', function () { photo = null; update(function () {}, true); });

  // プレビューのドラッグ（1本指：移動、2本指：拡大）
  var pointers = {}, dragStart = null;
  function canvasScale() { var r = canvas.getBoundingClientRect(); return C.W / r.width; }
  canvas.addEventListener('pointerdown', function (e) {
    if (!photo) return;
    canvas.setPointerCapture(e.pointerId);
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    canvas.classList.add('dragging');
    dragStart = { image: Object.assign({}, state.image), pts: JSON.parse(JSON.stringify(pointers)) };
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!photo || !pointers[e.pointerId] || !dragStart) return;
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(pointers);
    var lay = C.layoutFor(state.theme);
    var r = C.imageRect(photo, lay.photo, dragStart.image);
    if (!r) return;
    var s = canvasScale();
    if (ids.length >= 2 && dragStart.pts[ids[0]] && dragStart.pts[ids[1]]) {
      var d0 = Math.hypot(dragStart.pts[ids[0]].x - dragStart.pts[ids[1]].x, dragStart.pts[ids[0]].y - dragStart.pts[ids[1]].y);
      var d1 = Math.hypot(pointers[ids[0]].x - pointers[ids[1]].x, pointers[ids[0]].y - pointers[ids[1]].y);
      if (d0 > 10) update(function (st) { st.image.zoom = dragStart.image.zoom * d1 / d0; }, true);
      return;
    }
    var p0 = dragStart.pts[e.pointerId];
    if (!p0) return;
    var dx = (e.clientX - p0.x) * s, dy = (e.clientY - p0.y) * s;
    update(function (st) {
      st.image.cx = dragStart.image.cx + (dragStart.image.flip ? dx : -dx) / r.w;
      st.image.cy = dragStart.image.cy - dy / r.h;
    }, true);
  });
  function endPointer(e) {
    delete pointers[e.pointerId];
    if (!Object.keys(pointers).length) { canvas.classList.remove('dragging'); dragStart = null; }
    else dragStart = { image: Object.assign({}, state.image), pts: JSON.parse(JSON.stringify(pointers)) };
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  // ---------- 1ページの4セクション（2026-12-11：手順に分けず、上から順に選ぶだけで完成する） ----------
  //   01 カードのデザイン → 02 名前と画像 → 03 基本プロフィール → 04 もっと自分らしく（任意・閉じておく）→ 完成・共有
  //   goStep(n) は該当のセクションへ移動するだけ（すべてのセクションは常に表示）
  var STEP_NAMES = ['design', 'name', 'basic', 'more', 'done'];
  var DONE = 4;
  function goStep(n, fromHistory) {
    n = Math.max(0, Math.min(DONE, n));
    var first = step < 0;
    step = n;
    var sec = document.querySelector('.sec[data-panel="' + n + '"]');
    if (n === 3 && sec && sec.hidden) { n = DONE; step = n; sec = document.querySelector('.sec[data-panel="' + n + '"]'); }
    if (n === 3 && sec) sec.open = true;
    if (n === DONE) { syncChecklist(); $('shareBtn').hidden = !canShareFiles(); }
    if (!first && sec && !fromHistory) {
      var off = window.matchMedia('(max-width: 979px)').matches ? document.querySelector('.preview').offsetHeight + 8 : 16;
      window.scrollTo({ top: Math.max(0, sec.getBoundingClientRect().top + window.scrollY - off), behavior: 'instant' in window ? 'instant' : 'auto' });
    }
  }
  var doneSeen = false;
  $('seienLink').addEventListener('click', handoffAvatar);
  $('dockBtn').addEventListener('click', function () {
    goStep(DONE);
    if (!doneSeen) { doneSeen = true; track('traveler_card_complete', { theme: state.theme }); }
  });
  // スマホ：下へ進んだらプレビューを小さく（入力の場所を広く）。完成・共有の欄が見えたら下の固定ボタンを隠す
  (function () {
    var pv = document.querySelector('.preview'), mini = $('miniPv'), dock = $('dock'), done = $('secDone'), ticking = false;
    mini.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
    function onScroll() {
      ticking = false;
      var mobile = window.matchMedia('(max-width: 979px)').matches;
      var pr = pv.querySelector('.stage').getBoundingClientRect();
      var fr = $('upgBox').getBoundingClientRect(), fitSeen = fr.height > 0 && fr.top < window.innerHeight * 0.6 && fr.bottom > 40;   // 試着の間は重ねない
      var miniOn = mobile && pr.bottom < 40 && !fitSeen;
      if (miniOn !== mini.classList.contains('on')) { mini.classList.toggle('on', miniOn); if (miniOn) copyMini(); }
      var r = done.getBoundingClientRect();
      var seen = r.top < window.innerHeight - 40;
      dock.classList.toggle('off', seen);
      if (seen && !doneSeen) { doneSeen = true; syncChecklist(); track('traveler_card_complete', { theme: state.theme }); }
    }
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
    window.addEventListener('resize', onScroll);
    setTimeout(onScroll, 0);
  })();

  // ---------- 保存・共有 ----------
  function canShareFiles() {
    try {
      if (!navigator.canShare || !window.File) return false;
      return navigator.canShare({ files: [new File([new Blob([''], { type: 'image/png' })], 'a.png', { type: 'image/png' })] });
    } catch (e) { return false; }
  }
  function cardBlob() {
    return whenReady().then(function () { return new Promise(function (resolve, reject) {
      // 保存用は描き直してから（プレビューと同じ描画・比較見本は描かない）
      var out = document.createElement('canvas'); out.width = C.W; out.height = C.H;
      out.setAttribute('lang', 'ja'); // ctx.lang の無いブラウザでも、プレビューと同じ言語で文字を組む
      // 第36回：星縁 Preview の特典があれば、その権利で描く（試着・比較見本・テスト購入は使わない）
      // 第45回：有償テーマは所有しているものだけ（試着は使わない）
      var es = exportState(), pt = themeOwned(es.cardTheme);
      var rd = resultDiag();
      if (rd || unlock) C.draw(out.getContext('2d'), es, assetsFor(state.theme), { data: D, diag: rd || unlockDiag(null), verified: true, paidTheme: pt });
      else C.draw(out.getContext('2d'), es, assetsFor(state.theme), { data: D, tier: 0, paidTheme: pt });   // 保存・共有は常に段階0（テスト購入は画面の表示だけ。実際の購入と連携するまで解析版の画像は配らない）
      if (out.toBlob) out.toBlob(function (b) { if (b) resolve(b); else reject(new Error('toBlob')); }, 'image/png');
      else reject(new Error('toBlob'));
    }); });
  }
  // 投稿文：本人が書き換えた文をそのまま使う（空なら初期の一文）。URL は付けない（画像だけの共有）
  function postText() { var el = $('postText'); var v = el ? String(el.value || '').trim() : ''; return v || C.shareText(state, D); }
  if ($('postText')) $('postText').value = C.shareText(state, D);
  function fileName() { return 'traveler-record-' + state.theme + '.png'; }
  $('savePng').addEventListener('click', function () {
    if (tier > 0 || !state.name) return;
    if (tryTheme) { nudgeTry(); return; }   // 試着中のテーマは購入後に保存・共有できる
    cardBlob().then(function (blob) {
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a'); a.href = url; a.download = fileName();
      document.body.append(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      track('traveler_png_save', { theme: state.theme });
      toast('PNG を保存しました');
    }).catch(function () { toast('保存できませんでした。もう一度お試しください'); });
  });
  $('shareBtn').addEventListener('click', function () {
    if (tier > 0 || !state.name) return;
    if (tryTheme) { nudgeTry(); return; }   // 試着中のテーマは購入後に保存・共有できる
    cardBlob().then(function (blob) {
      var file = new File([blob], fileName(), { type: 'image/png' });
      track('traveler_share_action', { theme: state.theme, method: 'web_share' });
      return navigator.share({ files: [file], text: postText() });
    }).catch(function (e) { if (!e || e.name !== 'AbortError') toast('共有できませんでした。PNG 保存をお使いください'); });
  });
  $('copyText').addEventListener('click', function () {
    var text = postText();
    var done = function () { toast('投稿文をコピーしました'); track('traveler_share_action', { theme: state.theme, method: 'copy' }); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.append(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('コピーできませんでした'); }
      ta.remove();
    }
  });
  // X で共有：画像つきで共有できる端末は共有シートへ（X を選ぶのは本人）。できない端末は PNG を保存して X の投稿画面を開く
  $('xSharePage').addEventListener('click', function () {
    if (tier > 0 || !state.name) return;
    if (tryTheme) { nudgeTry(); return; }
    if (photo) { toast('写真を使ったカードは、この端末の外に出しません。「X で共有」で画像を添えてください'); return; }
    if (state.sample) { toast('見本のカードです。名前などを入れて、自分のカードにしてから共有してください'); return; }
    if (!writePreview()) { toast('カードを準備できませんでした。もう一度お試しください'); return; }
    try { localStorage.setItem(SHARE_X_KEY, '1'); } catch (e) { /* 共有の画面が開くだけ */ }
    track('traveler_x_share', { theme: state.theme, method: 'page_url', unlocked: ownStage() >= 5 ? 1 : 0 });
    location.href = '/seien#/me';
  });
  $('xShare').addEventListener('click', function () {
    if (tier > 0 || !state.name) return;
    if (tryTheme) { nudgeTry(); return; }   // 試着中のテーマは購入後に保存・共有できる
    var text = postText();
    if (canShareFiles()) {
      cardBlob().then(function (blob) {
        track('traveler_x_share', { theme: state.theme, method: 'web_share', unlocked: ownStage() >= 5 ? 1 : 0 });
        return navigator.share({ files: [new File([blob], fileName(), { type: 'image/png' })], text: text });
      }).catch(function (e) { if (!e || e.name !== 'AbortError') toast('共有できませんでした。PNG 保存をお使いください'); });
      return;
    }
    var sim = window.EdShare && !window.EdShare.isProd();   // テスト環境：X へ送らず、投稿文を画面に出す
    var win = sim ? null : window.open('about:blank', '_blank');   // ポップアップを止められないよう、押した直後に開く
    cardBlob().then(function (blob) {
      var url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = fileName();
      document.body.append(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      var intent = 'https://x.com/intent/post?text=' + encodeURIComponent(text);
      if (sim) window.EdShare.open(text); else if (win) win.location.href = intent; else location.href = intent;
      track('traveler_x_share', { theme: state.theme, method: 'intent', unlocked: ownStage() >= 5 ? 1 : 0 });
      toast('画像を保存しました。X の投稿画面で画像を添えてください');
    }).catch(function () { if (win) win.close(); toast('保存できませんでした。もう一度お試しください'); });
  });

  // ---------- 4段階の試着（12/22）：4枚を並べ、選んだ段階を大きく見せて、その段階に必要なレポートを案内する ----------
  //   保存・共有するカードは変わらない（いつも本人の段階）。持っていない段階は透かし入り。この画面は通信しない（購入は私の記録の今の手続き）
  var STAGES4 = [[0, '1/4', '無料カード'], [3, '2/4', '元素診断'], [5, '3/4', 'レポート1つ'], [6, '4/4', 'レポート2つ']];
  function ownStage() { return unlock && unlock.code ? unlock.ownTier | 0 : 0; }
  function nextStage() { for (var i = 0; i < STAGES4.length; i++) if (STAGES4[i][0] > ownStage()) return STAGES4[i][0]; return 6; }
  // 試着の元素：診断済みの人は本人の診断の元素（ほかの元素のカードでは背景が変わらないため）。未診断の人はカードの元素
  function fitElement() { var t = unlock && unlock.code && D.TYPES[unlock.code]; return t ? t.element : cardKey(); }
  var fitSel = nextStage(), fitSeq = 0, fitOn = false;
  function drawFit() {
    var my = ++fitSeq;
    whenReady().then(function () {
      if (my !== fitSeq) return;   // 続けて入力した時は、最後の1回だけ描く
      var el = fitElement(), own = ownStage(), code = (unlock && unlock.code) || typeOf(el);
      var st = Object.assign({}, state, { cardTheme: '', accent: el });
      STAGES4.forEach(function (x) {
        var c = $('fit' + x[0]), g = c.getContext('2d'), k = c.width / C.W, have = x[0] <= own, dg = x[0] ? { code: code, tier: x[0] } : null;
        g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, C.W, C.H);
        C.draw(g, st, assetsFor(state.theme), { data: D, diag: dg, verified: !!dg && have, compare: !!dg && !have, watermark: !!dg && !have });
        g.setTransform(1, 0, 0, 1, 0, 0);
        if (x[0] === fitSel) { var b = $('fitBig'), bg = b.getContext('2d'); bg.clearRect(0, 0, b.width, b.height); bg.drawImage(c, 0, 0, b.width, b.height); }
      });
    });
  }
  function fitHref(p) { var rid = unlock && /^[A-Za-z0-9_-]{1,80}$/.test(unlock.rid || '') ? unlock.rid : ''; return rid ? '/mypage#sc-rec=' + rid + '&p=' + p + '&go=1&src=sc_card_' + (p === 'a' ? 'analysis' : 'complete') : '/mypage'; }
  var FIT_PROD = { a: ['解析レポート', '1,000円（税込）', '/report_sample.html'], b: ['完全解析レポート', '3,000円（税込）', '/complete-sample.html?from=mypage'] };
  function fitRow(p, own) {
    var x = FIT_PROD[p];
    if (own && own[p]) return '<div class="fit-p have"><div class="upg-price"><b>' + x[0] + '</b><span>購入済み</span></div></div>';
    return '<div class="fit-p"><div class="upg-price"><b>' + x[0] + '</b><span>' + x[1] + '</span></div><a class="btn primary block" data-fit-buy="' + p + '" href="' + fitHref(p) + '">' + x[0] + 'を購入する</a>' +
      '<a class="fit-s" href="' + x[2] + '" target="_blank" rel="noopener">本文の見本を読む</a></div>';
  }
  function syncFit() {
    var own = ownStage(), has = unlock && unlock.own && typeof unlock.own === 'object' ? unlock.own : null, el = fitElement(), h = '';
    var cur = STAGES4.filter(function (x) { return x[0] === fitSel; })[0];
    $('fitCap').textContent = cur[1] + '　' + cur[2] + (fitSel === own ? '（いまのあなた）' : fitSel < own ? '（解放済み）' : '（試着中）');
    document.querySelectorAll('#fitGrid button').forEach(function (b) {
      var t = +b.dataset.fit; b.setAttribute('aria-pressed', String(t === fitSel)); b.querySelector('em').textContent = t === own ? 'いま' : t < own ? '解放済み' : '';
    });
    $('fitNote').textContent = !own ? 'タイプ名は、同じ元素の一例です。診断後は、あなたの結果が入ります。'
      : el !== cardKey() ? 'あなたの診断は' + elJa(el) + '元素なので、' + elJa(el) + 'のカードで試着しています。ほかの元素のカードでは、背景は 1/4 のままです。' : '';
    if (fitSel <= own) h = fitSel === own && own < 6 ? '<p class="upg-note">次の段階の見た目は、上の4枚から選べます。</p>' : '<p class="upg-note">この見た目は解放済みです。</p>';
    else if (!own) h = (fitSel > 3 ? '<p class="fit-lead">まずは無料の元素診断から。そのあと、' + (fitSel === 5 ? '解析レポート（1,000円・税込）か完全解析レポート（3,000円・税込）のどちらか1つで 3/4 になります。' : '解析レポート（1,000円・税込）と完全解析レポート（3,000円・税込）の両方で 4/4 になります。') + '</p>' : '<p class="fit-lead">無料の元素診断で、あなたの称号と紋章がカードに入ります。</p>') +
      '<a class="btn primary block" data-fit-diag href="/">無料で元素診断を受ける（100問）</a>';
    else if (fitSel === 5) h = '<p class="fit-lead">どちらか1つで 3/4 になります。</p>' + fitRow('a', has) + fitRow('b', has);
    else h = '<p class="fit-lead">' + (own === 5 ? 'もう1つのレポートもそろうと 4/4 になります。' : '2つのレポートがそろうと 4/4 になります。') + '</p>' + (own === 5 && !has ? '<a class="btn primary block" href="/mypage">私の記録で購入状況を見る</a>' : fitRow('a', has) + fitRow('b', has));
    $('fitBuy').innerHTML = h;
  }
  (function () {
    STAGES4.forEach(function (x) {
      var b = document.createElement('button'); b.type = 'button'; b.dataset.fit = x[0];
      b.innerHTML = '<canvas id="fit' + x[0] + '" width="800" height="450" aria-hidden="true"></canvas><span><b>' + x[1] + '</b>' + x[2] + '<em></em></span>';
      b.addEventListener('click', function () { fitSel = x[0]; syncFit(); drawFit(); track('traveler_upgrade_view', { theme: state.theme, tier: x[0] }); });
      $('fitGrid').append(b);
    });
    $('fitBuy').addEventListener('click', function (e) {
      if (e.target.closest('[data-fit-buy]')) track('traveler_buy_click', { from: 'card_done' });
      else if (e.target.closest('[data-fit-diag]')) track('traveler_diagnosis_click', { from: 'card_fit' });
      else if (e.target.closest('.fit-s')) track('traveler_sample_open', { from: 'card_done' });
    });
    // 完成の画面が見えた時だけ描く（入力中の描画を重くしない）
    var on = function () { fitOn = true; syncFit(); drawFit(); };
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) on(); else fitOn = false; }); }).observe($('upgBox')); else on();
    syncFit();
  })();
  // ログイン中の人には「ページを作る」ではなくマイページへ。ログインの印（この端末の鍵の名前）があるかだけを見て、中身は読まない
  (function () {
    var on = false; try { for (var i = 0; i < localStorage.length; i++) if (/^sb-[a-z0-9]+-auth-token$/.test(localStorage.key(i) || '')) on = true; } catch (e) { on = false; }
    if (!on) return;
    $('seienLabel').textContent = 'マイページのカードに使う'; $('seienNote').textContent = 'マイページのカードの欄で「差し替える」を押すと、公開ページと X のプレビューがこのカードに変わります。ページの元素カラーも、カードの元素に合わせます。';
    $('seienLink').setAttribute('href', '/seien#/me'); $('seienLinkText').textContent = 'マイページへ移動する';
  })();

  // 元素診断の案内：作ったカードを編集する時（星縁の「編集」から edit=1、またはこの端末に作ったカードがある時）だけ。
  //   新しく作る時・診断済み（dg=1）の時は出さない
  (function () {
    var q; try { q = new URLSearchParams(location.search); } catch (e) { return; }
    var made = false; try { made = !state.sample && !!localStorage.getItem(PREVIEW_KEY); } catch (e) { made = false; }
    $('ctaDiag').hidden = !(q.get('dg') !== '1' && !(unlock && unlock.code) && (q.get('edit') === '1' || made));
  })();
  $('diagLink').addEventListener('click', function () { track('traveler_diagnosis_click', { from: 'studio' }); });

  // ---------- 診断の結果から来た人（図11）----------
  //   名前だけで保存できる短い画面。描画・保存・ページ作成は、この画面の今の処理をそのまま使う。通信はしない
  (function () {
    if (!fromEti) return;
    var ty = D.TYPES[fromEti.code], box = $('etiStart'), trial = !!fromEti.trial;
    document.body.classList.add('is-eti');
    box.hidden = false;
    $('etiTitle').hidden = false;
    $('etiTitle').textContent = trial ? 'この結果を、カードで試す' : ty.name + 'の印を、あなたの名刺に。';
    document.querySelector('.brand h1').textContent = '旅人カード';
    $('etiName').value = state.name; setCount('etiCount', C.textLength(state.name), L.name);
    function paint() {
      var deciding = !!fromEti.trial;
      $('etiTrial').hidden = !deciding; $('etiMake').hidden = deciding;
      $('etiNow').setAttribute('aria-pressed', String(!fromEti.showNew)); $('etiNew').setAttribute('aria-pressed', String(fromEti.showNew));
      $('etiSave').disabled = !state.name; $('etiPage').classList.toggle('is-off', !state.name); $('etiPage').setAttribute('aria-disabled', String(!state.name));
      $('etiHint').hidden = !!state.name;
    }
    $('etiName').addEventListener('input', function (e) { setCount('etiCount', C.textLength(e.target.value), L.name); update(function (st) { st.name = e.target.value; }); paint(); });
    $('etiName').addEventListener('blur', function () { $('etiName').value = state.name; });
    [['etiNow', false], ['etiNew', true]].forEach(function (x) { $(x[0]).addEventListener('click', function () { fromEti.showNew = x[1]; paint(); sync(); schedule(); }); });
    $('etiApply').addEventListener('click', function () { state = fromEti.trial; fromEti.trial = null; persistNow(); paint(); sync(); schedule(); $('etiTitle').textContent = ty.name + 'の印を、カードに載せました。'; toast('カードを更新しました'); track('traveler_eti_card', { action: 'update' }); });
    $('etiCancel').addEventListener('click', back);
    $('etiSave').addEventListener('click', function () { $('savePng').click(); });
    $('etiMore').addEventListener('click', function () { document.body.classList.remove('is-eti'); box.hidden = true; $('etiTitle').hidden = true; sync(); schedule(); goStep(1); });
    $('etiPage').addEventListener('click', function (e) { if (!state.name) { e.preventDefault(); $('etiName').focus(); return; } persistNow(); writePreview(); track('traveler_eti_card', { action: 'page' }); });
    if (/^\/seien#\/me$/.test($('seienLink').getAttribute('href'))) { $('etiPage').textContent = '私のページを開く'; $('etiPage').setAttribute('href', '/seien#/me'); $('etiPageNote').textContent = '公開ページのカードは、私のページで「差し替える」を押した時だけ変わります。'; }
    // 結果へ戻る：同じタブの結果ページ（固有リンク）へ。無ければブラウザの「戻る」
    function back(e) {
      if (e) e.preventDefault();
      if (state.name) persistNow();
      if (fromEti.back) { location.assign(fromEti.back); return; }
      var u = ''; try { u = sessionStorage.getItem('ed_buy_return_v1') || ''; } catch (x) { u = ''; }
      if (/^\/result#r=[A-Za-z0-9_-]{43}$/.test(u)) location.assign(u); else if (history.length > 1) history.back(); else location.assign('/');
    }
    $('backLink').addEventListener('click', back);
    fromEti.start = function () { $('backText').textContent = fromEti.back ? '私の記録に戻る' : '結果に戻る'; };
    paint();
    track('traveler_eti_card', { action: trial ? 'open_existing' : 'open_new' });
  })();

  // ---------- 開始 ----------
  // マイページから来た時は、戻る先をマイページに（入口の種類だけを見る。値は送らない）
  try {
    if (new URLSearchParams(location.search).get('from') === 'seien') {   // 星縁のマイページから：戻る先を星縁に
      $('backLink').href = '/seien#/me';
      $('backText').textContent = '星縁へ';
    }
    var qs36 = new URLSearchParams(location.search), back36 = qs36.get('back') || '';
    if (/^\/seien(\.html)?#\/[a-z]+(\/[A-Za-z0-9_-]*){0,2}$/.test(back36)) { $('backLink').href = back36; $('backText').textContent = tryOn ? '試着をやめて戻る' : '星縁へ'; }
    var bg36 = qs36.get('bg');   // 星縁で「この背景を使う」を選んだ時だけ、カードの色をその元素にする（購入だけでは付け替えない）
    if (bg36 && C.MARK_ELEMENTS.indexOf(bg36) >= 0 && !tryOn) { setTry(''); update(function (st) { st.accent = bg36; st.cardTheme = ''; }, true); }   // 第45回：特典の背景へ戻すと有償テーマは外す
    if (new URLSearchParams(location.search).get('from') === 'mypage') {
      $('backLink').href = '/mypage';
      $('backText').textContent = 'マイページへ';
    }
  } catch (e) { /* 戻る先はトップのまま */ }
  if (fromEti && fromEti.start) fromEti.start();
  // キャラクター名の候補（推しの入力。自由入力もできる）
  if (window.SeienCharacters && !$('charList')) {
    var dl = document.createElement('datalist'); dl.id = 'charList';
    window.SeienCharacters.forEach(function (r) { var o = document.createElement('option'); o.value = r[0]; dl.append(o); });
    document.body.append(dl);
    document.querySelectorAll('#oshiList input').forEach(function (i) { i.setAttribute('list', 'charList'); });
  }
  // 星縁から来た時はページの編集へ戻す（カードの内容は星縁が端末から読み取って引き継ぐ）
  var initial = STEP_NAMES.indexOf(location.hash.slice(1));
  step = -1;
  goStep(initial < 0 ? 0 : initial, true);
  if (initial > 0) setTimeout(function () { step = 0; goStep(initial); }, 60);
  sync();
  render();
  track('traveler_studio_start', { theme: state.theme });

  // テスト用（Preview・ローカルだけ。値は描画の報告だけで個人情報は含めない）
  window.__travelerStudio = {
    state: function () { return JSON.parse(JSON.stringify(state)); },
    report: function () { return lastReport; },
    setTier: function (t) { tier = C.TIERS.indexOf(t) >= 0 ? t : 0; sync(); render(); },
    setDiag: function (t, el) { tier = C.TIERS.indexOf(t) >= 0 ? t : 0; diagEl = C.MARK_ELEMENTS.indexOf(el) >= 0 ? el : ''; sync(); render(); return whenReady().then(function () { render(); return lastReport; }); },
    openCrest: openCrest,
    set: function (patch, keepSample) { update(function (st) { Object.keys(patch).forEach(function (k) { st[k] = patch[k]; }); }, keepSample === true); render(); return lastReport; },
    goStep: goStep,
  };
})();

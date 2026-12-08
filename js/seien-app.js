// js/seien-app.js — 星縁（仮）の画面（Preview 限定）。処理の判断はすべて js/seien-core.js（SeienCore）。
//   構成：①旅人カード（入口・自己表現）→ ②マイページ（自分のプロフィール＝ポートフォリオ。眺めながら直接編集）
//         → ③旅人を探す（好み・元素・性格タイプ・時間）／④つながり（旅の仲間・スター・ハート・招待）。
//   ・未登録の訪問者（デモの「はじめての人」）には、旅人カードの作成を主役に見せる。
//   ・状態はこの端末の localStorage。役割の切替（はじめての人／デモの3人）と初期化は、設定の「デモの操作」から。
//   ・ログインは実アカウント（既存の Supabase・Preview の接続先）かデモの模擬。模擬はこの画面の印だけで、サーバーの権限は発行しない。
//   ・決済はテスト決済の模擬、招待・スター・リンクは実際の連絡や外部への移動につながらない。画面に「模擬」「デモ」と出す。
//   ・単体版（scripts/build-seien-standalone.mjs）は window.__SEIEN_* を先に置く。画像・データ・公開 URL はそれを使う。
(function () {
  'use strict';
  var C = window.SeienCore;
  var TD = window.TravelerData || null;
  var PRODUCTION_HOST = 'element-diagnosis-five.vercel.app';
  var STANDALONE = !!window.__SEIEN_STANDALONE__;
  var root = document.getElementById('app');
  if (!root) return;
  if (location.hostname === PRODUCTION_HOST) { root.innerHTML = '<div class="closed">ただいま準備中です。</div>'; return; }

  var STORE_KEY = 'seien_demo_v3';
  var NEXT_KEY = 'seien_next';
  var CARD_MAKER = '/traveler';
  var DEMO = null, PROF = null, S = null;
  var REAL = { client: null, user: null, ready: false, error: '' };
  var UI = { sheet: null, edit: false, previewAs: '', conn: 'friends', hearts: 'received', draft: null, s: { mode: 'like', cat: 'ゲーム', elKind: 'fav', el: '', typeEl: 'anemo', type: '', filters: [] } };
  var EL = [
    { key: 'anemo', ja: '風', color: '#8fd0bd' }, { key: 'geo', ja: '岩', color: '#d9b878' }, { key: 'electro', ja: '雷', color: '#b99be0' },
    { key: 'dendro', ja: '草', color: '#9cc77a' }, { key: 'hydro', ja: '水', color: '#7fb2e6' }, { key: 'pyro', ja: '炎', color: '#e3937a' }, { key: 'cryo', ja: '氷', color: '#acd5e6' },
  ];
  var EL_BY = {}; EL.forEach(function (e) { EL_BY[e.key] = e; });
  var FIELD_LABEL = { server: 'サーバー', ar: '冒険ランク', worldLevel: '世界ランク', since: 'プレイ歴', weekday: '平日の時間', holiday: '休日の時間', diagnosis: '診断', links: 'リンク', gallery: '画像' };

  // ---------- アイコン（細い線画。外部の画像・公式のアイコンは使わない） ----------
  function svg(d, sw) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 1.5) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }
  var I = {
    card: svg('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18M14 15h4"/>'),
    user: svg('<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>'),
    compass: svg('<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8z"/>'),
    users: svg('<circle cx="9" cy="8.5" r="3.3"/><path d="M3 19.5a6 6 0 0 1 12 0"/><circle cx="16.5" cy="9" r="2.6"/><path d="M16.5 14a5 5 0 0 1 4.5 5"/>'),
    bell: svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
    gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    heart: svg('<path d="M12 19.5s-6.8-4.2-8.6-8.4A4.6 4.6 0 0 1 12 6.6a4.6 4.6 0 0 1 8.6 4.5c-1.8 4.2-8.6 8.4-8.6 8.4z"/>'),
    heartF: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 19.5s-6.8-4.2-8.6-8.4A4.6 4.6 0 0 1 12 6.6a4.6 4.6 0 0 1 8.6 4.5c-1.8 4.2-8.6 8.4-8.6 8.4z"/></svg>',
    star: svg('<path d="m12 3.5 2.5 5.3 5.8.7-4.3 4 1.1 5.7L12 16.4l-5.1 2.8 1.1-5.7-4.3-4 5.8-.7z"/>'),
    starF: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 3.5 2.5 5.3 5.8.7-4.3 4 1.1 5.7L12 16.4l-5.1 2.8 1.1-5.7-4.3-4 5.8-.7z"/></svg>',
    share: svg('<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="m8.2 10.8 7.6-4M8.2 13.2l7.6 4"/>'),
    back: svg('<path d="m15 18-6-6 6-6"/>'),
    chev: svg('<path d="m9.5 6 6 6-6 6"/>'),
    lock: svg('<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8.5 11V7.5a3.5 3.5 0 0 1 7 0V11"/>'),
    clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    chat: svg('<path d="M20.5 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 20.5 12z"/>'),
    spark: svg('<path d="M12 3.5 13.6 10l6.4 2-6.4 2L12 20.5 10.4 14 4 12l6.4-2z"/>'),
    edit: svg('<path d="M4.5 19.5h3.8L18.8 9l-3.8-3.8L4.5 15.7z"/><path d="m13.5 6.7 3.8 3.8"/>'),
    eye: svg('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'),
    eyeOff: svg('<path d="M3.5 3.5l17 17"/><path d="M10.6 5.6A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.7M6.3 6.8A16 16 0 0 0 2.5 12s3.5 6.5 9.5 6.5a9 9 0 0 0 4-1"/>'),
    up: svg('<path d="m6.5 14.5 5.5-5.5 5.5 5.5"/>'),
    down: svg('<path d="m6.5 9.5 5.5 5.5 5.5-5.5"/>'),
    plus: svg('<path d="M12 5.5v13M5.5 12h13"/>'),
    x: svg('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
    info: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>'),
    gamepad: svg('<rect x="2.5" y="7" width="19" height="10" rx="5"/><path d="M7.5 10v4M5.5 12h4M15 11h.01M17.5 13h.01"/>'),
    mail: svg('<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/>'),
    image: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m20.5 16-4.5-4.5L6 19.5"/>'),
    download: svg('<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>'),
    globe: svg('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.6 3.5 5.4 3.5 8.5S14.4 17.9 12 20.5C9.6 17.9 8.5 15.1 8.5 12S9.6 6.1 12 3.5z"/>'),
    play: svg('<rect x="3" y="5.5" width="18" height="13" rx="3.5"/><path d="m10.5 9.5 4 2.5-4 2.5z"/>'),
    camera: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="3.8"/><path d="M17 7h.01"/>'),
    broadcast: svg('<path d="M4 4.5h16v11h-5l-3 3-3-3H4z"/><path d="M10 8.5v3M14 8.5v3"/>'),
    xMark: svg('<path d="M5 5l14 14M19 5 5 19"/>', 1.6),
    book: svg('<path d="M4 5.5A2 2 0 0 1 6 3.5h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 20.5V5.5"/>'),
    layers: svg('<path d="m12 4 8.5 4.5L12 13 3.5 8.5z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5"/>'),
  };
  // 元素の線画（自作）
  var ELI = {
    anemo: svg('<path d="M3.5 9h9.5a2.8 2.8 0 1 0-2.8-2.8"/><path d="M3.5 13h13a3 3 0 1 1-3 3"/><path d="M3.5 17h5"/>'),
    cryo: svg('<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="m9.6 4.6 2.4 2 2.4-2M9.6 19.4l2.4-2 2.4 2"/>'),
    electro: svg('<path d="M13.5 3 5.5 13.2h6L10.5 21l8-10.2h-6z"/>'),
    pyro: svg('<path d="M12 21c-3.9 0-6.4-2.6-6.4-6.1 0-3.5 2.9-5.5 3.4-9.2 2 1.2 3.2 3 3.4 5 .8-.8 1.3-2 1.4-3.2 2.5 2 4.6 4.8 4.6 7.5 0 3.4-2.5 6-6.4 6z"/>'),
    hydro: svg('<path d="M12 3.2s6 6.3 6 10.8a6 6 0 0 1-12 0c0-4.5 6-10.8 6-10.8z"/><path d="M9.3 14.5A2.7 2.7 0 0 0 12 17.2"/>'),
    dendro: svg('<path d="M5 19c0-8 5-13 14-14 0 9-5 14-13.5 14z"/><path d="m5 19 8.5-8.5"/>'),
    geo: svg('<path d="m12 3 7.5 6L12 21 4.5 9z"/><path d="M4.5 9h15M9 9l3 12 3-12"/>'),
  };

  // ---------- 小物 ----------
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function opId() { return 'op_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function sid() { try { var v = localStorage.getItem('seien_demo_sid'); if (!v) { v = 'd' + Math.random().toString(36).slice(2, 10); localStorage.setItem('seien_demo_sid', v); } return v; } catch (e) { return 'd0'; } }
  var toastTimer = 0;
  function toast(msg) {
    var old = document.querySelector('.toast'); if (old) old.remove();
    var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    document.body.appendChild(t); clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.remove(); }, 2600);
  }
  function asset(path) { var A = window.__SEIEN_ASSETS__; return A && !/^data:/.test(path) ? (A[path] || '') : path; }
  function person(id) { return S.people[id]; }
  function me() { return S.people[S.me]; }
  function guest() { return !!S.guest && !REAL.user; }
  function keyOf(p) { return p.elementKey || C.ELEMENT_KEYS[p.element] || 'anemo'; }
  function accentOf(p) { return p.accent || (EL_BY[keyOf(p)] || {}).color || '#9fb4c2'; }
  function pac(p) { return ' style="--pac:' + esc(accentOf(p)) + '"'; }
  function av(p, cls) { return '<span class="av' + (cls ? ' ' + cls : '') + '"' + pac(p) + '>' + (ELI[keyOf(p)] || '') + '</span>'; }
  function cardSrc(p) { var b = '/assets/seien/card-' + p.slug + '.jpg'; return window.__SEIEN_ASSETS__ ? asset(b) : b + '?v=' + p.publicVersion; }
  function publicUrl(p) { return STANDALONE ? location.href.split('#')[0] + '#/p/' + p.slug : location.origin + '/t/' + p.slug; }
  function publicHost(p) { return STANDALONE ? 'このファイル内 #/p/' + p.slug : location.host + '/t/' + p.slug; }
  function go(hash) { closeSheet(true); if (location.hash === hash) render(); else location.hash = hash; }
  function typeName(code) { return TD && TD.TYPES && TD.TYPES[code] ? TD.TYPES[code].name : ''; }
  function weaponOf(code) { var w = TD && TD.WEAPONS ? TD.WEAPONS.filter(function (x) { return x.code === String(code).slice(2); })[0] : null; return w ? w.ja : ''; }
  function typesOf(elKey) { if (!TD || !TD.TYPES) return []; return Object.keys(TD.TYPES).map(function (k) { return TD.TYPES[k]; }).filter(function (t) { return t.element === elKey; }); }
  // 一覧の小見出し：診断のタイプ（本人が公開している時だけ）か、好きな元素
  function subLabel(p) { return p.diagnosis && p.diagnosis.label ? p.diagnosis.label : (p.element + '元素'); }
  var ERR = {
    no_stars: 'スターの残高がありません。届いたスターへの返信は無料です。', limit: '今日のハートは使い切りました（1日10回）。', not_mutual: '旅の仲間になってから使えます。',
    consent: '相性の利用に同意していない人がいるため、相性は作りません。', forbidden: 'この操作はできません。', unpublished: '公開が停止されています。',
    pending: '支払いの確定を待っています。', withdrawn: '相手が公開を停止したか、相性の利用への同意を取り消したため、本文を表示できません。',
    canceled: 'この購入はキャンセルされました。', input: '目的と時間帯を入れてください。', not_found: '見つかりません。', amount_mismatch: '金額が一致しません。',
    featured: '代表の好きなことは外せません。先に代表を変えてください。',
    image: '画像を保存できませんでした（JPEG/WebP・1枚150KBまで）。', image_count: '画像は3枚までです。',
  };
  function errText(e) { return ERR[e] || '操作できませんでした。'; }
  function heartSent(to) { return S.hearts.some(function (x) { return x.from === S.me && x.to === to && x.day === C.today(); }); }
  function starSent(from, to) { return S.starTransfers.some(function (x) { return x.from === from && x.to === to; }); }
  function heartsLeft() { return S.heartDailyLimit - S.hearts.filter(function (x) { return x.from === S.me && x.day === C.today(); }).length; }
  // 活動時間の言い方（開始時刻から）
  function rhythm(hours) {
    var m = /^(\d{1,2})/.exec(String(hours || '')); if (!m) return '';
    var h = +m[1]; return h >= 5 && h < 11 ? '朝型' : h < 17 ? '昼型' : h < 21 ? '夕方' : '夜型';
  }
  function firstPlatform(p) { return String(p.platform || '').split(/\s*\/\s*/)[0] || ''; }

  // ---------- 保存（この端末だけ） ----------
  function fresh() { var s = C.initialState(DEMO, { sessionId: sid(), me: 'B', profiles: PROF }); s.guest = true; return s; }
  function load() {
    try { var raw = localStorage.getItem(STORE_KEY); if (raw) { var s = JSON.parse(raw); if (s && s.v === 1 && s.people && s.visits) return s; } } catch (e) { /* 読めなければ初期化 */ }
    return fresh();
  }
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* 保存できなくても画面は続ける */ } }
  // 複数タブで同時に操作しても重ならないよう、最新の状態を読み直してから1つの操作を当てる
  function commit(fn) { S = load(); var r = fn(S); if (r && r.state) { S = r.state; save(); } return r || {}; }
  window.addEventListener('storage', function (e) { if (e.key === STORE_KEY) { S = load(); render(); } });

  // ---------- ログイン ----------
  function authed() { return !!(REAL.user || (!S.guest && S.auth && S.auth[S.me] === 'demo')); }
  function authLabel() {
    if (REAL.user) return '実アカウントでログイン中 <span class="tag real">実接続</span>';
    if (authed()) return 'デモのログイン中 <span class="tag mock">模擬</span>';
    return '未登録';
  }
  function needAuth(nextHash) {
    if (authed()) return false;
    try { sessionStorage.setItem(NEXT_KEY, nextHash); } catch (e) { /* 戻り先を残せなくても続ける */ }
    go('#/login');
    return true;
  }
  function afterAuth() {
    var n = ''; try { n = sessionStorage.getItem(NEXT_KEY) || ''; sessionStorage.removeItem(NEXT_KEY); } catch (e) { n = ''; }
    go(/^#\/[\w\/%\-.]*$/.test(n) ? n : '#/me');
  }
  function initReal() {
    var cfg = window.__ED_PUBLIC_CONFIG__;
    if (!cfg || !window.supabase || typeof window.supabase.createClient !== 'function') { REAL.ready = true; REAL.error = 'config'; return; }
    try {
      REAL.client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
      REAL.client.auth.getSession().then(function (r) {
        REAL.user = r && r.data && r.data.session ? r.data.session.user : null; REAL.ready = true;
        // 実アカウントでログインした訪問者は、デモでは「澪」のデータで続ける（サーバー保存は未接続）
        if (REAL.user && S.guest) commit(function (s) { s.guest = false; s.me = 'B'; return { state: s }; });
        var n = ''; try { n = sessionStorage.getItem(NEXT_KEY) || ''; } catch (e) { n = ''; }
        if (REAL.user && n) afterAuth(); else render();
      });
    } catch (e) { REAL.ready = true; REAL.error = 'client'; }
  }
  function realLogin() {
    if (!REAL.client) { toast('この環境では実アカウントのログインを使えません。'); return; }
    try { sessionStorage.setItem('seien_return', '1'); } catch (e) { /* 続ける */ }
    // 既存の認証の戻り先（マイページ）へ戻り、js/seien-return.js がこの画面の元の場所へ戻す
    REAL.client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + '/mypage.html' } });
  }

  // ---------- 部品 ----------
  function chipList(arr, cls) { return '<div class="chips">' + arr.map(function (t) { return '<span class="chip' + (cls ? ' ' + cls : '') + '">' + esc(t) + '</span>'; }).join('') + '</div>'; }
  function elBadge(p) { return '<span class="el-badge"' + pac(p) + '>' + (ELI[keyOf(p)] || '') + esc(p.element) + 'の元素</span>'; }
  // 24時間の帯。日をまたぐ範囲は 0 時側に折り返す
  function segs(h) {
    var m = /^(\d{1,2}):(\d{2})\s*[–\-~〜]\s*(\d{1,2}):(\d{2})$/.exec(String(h || '').trim());
    if (!m) return [];
    var a = (+m[1]) * 60 + (+m[2]), b = (+m[3]) * 60 + (+m[4]);
    if (b <= a) b += 1440;
    var out = [[a, Math.min(b, 1440)]];
    if (b > 1440) out.push([0, b - 1440]);
    return out;
  }
  function lane(ranges, cls) { return '<div class="lane">' + ranges.map(function (r) { return '<span class="seg' + (cls ? ' ' + cls : '') + '" style="left:' + (r[0] / 14.4) + '%;width:' + ((r[1] - r[0]) / 14.4) + '%"></span>'; }).join('') + '</div>'; }
  function inter(A, B) {
    var out = [];
    A.forEach(function (a) { B.forEach(function (b) { var s = Math.max(a[0], b[0]), e = Math.min(a[1], b[1]); if (e > s) out.push([s, e]); }); });
    return out;
  }
  function timeline(a, b) {
    var sa = segs(a.hours), sb = b ? segs(b.hours) : [];
    var h = '<div class="timeline">';
    h += '<div class="who"' + pac(a) + '><span class="dot"></span>' + esc(a.name) + '　' + esc(a.hours) + '</div><div' + pac(a) + '>' + lane(sa) + '</div>';
    if (b) {
      h += '<div class="who"' + pac(b) + '><span class="dot"></span>' + esc(b.name) + '　' + esc(b.hours) + '</div><div' + pac(b) + '>' + lane(sb) + '</div>';
      var both = inter(sa, sb);
      if (both.length) h += '<div class="who"><span class="dot both"></span>重なる時間</div>' + lane(both, 'both');
    }
    return h + '<div class="lab"><span>0</span><span>6</span><span>12</span><span>18</span><span>24時</span></div></div>';
  }
  function emptyState(icon, text) { return '<div class="empty">' + icon + '<p>' + esc(text) + '</p></div>'; }
  function toggle(name, on, extra) { return '<span class="toggle"><input type="checkbox" name="' + esc(name) + '"' + (on ? ' checked' : '') + (extra || '') + '><i></i></span>'; }
  function trow(r) {
    var p = r.profile;
    return '<a class="trow" href="#/p/' + esc(p.slug) + '"' + pac(p) + '><span class="thumb" style="background-image:url(\'' + esc(cardSrc(p)) + '\')"></span>' +
      '<span class="t"><b>' + esc(p.name) + '<small>' + esc(subLabel(p)) + '</small>' + (p.sample ? '<span class="tag">見本</span>' : '') + '</b><span class="hl">' + esc(p.headline || p.featured) + '</span>' +
      (r.points && r.points.length ? '<span class="pts">' + I.spark + '共通点 ' + r.points.length + '：' + esc(r.points.slice(0, 2).map(function (x) { return x.text; }).join('・')) + '</span>' : '<span class="pts plain">' + esc(p.likes.slice(0, 3).join('・')) + '</span>') +
      '</span>' + I.chev + '</a>';
  }
  function friendRow(id, sub, end) {
    var p = person(id), pp = C.publicProfile(S, id, S.me) || p;
    return '<div class="frow"' + pac(p) + '><a href="#/p/' + esc(p.slug) + '">' + av(p) + '<span class="t"><b>' + esc(p.name) + '<small>' + esc(subLabel(pp)) + '</small></b><span>' + (sub || esc(p.likes.slice(0, 2).join('・'))) + '</span></span>' + (end ? '' : I.chev) + '</a>' + (end ? '<span class="end">' + end + '</span>' : '') + '</div>';
  }

  // ---------- 画像（端末で縮めてから保存する） ----------
  function storageMeter(m) {
    var L = C.LIMITS, used = m.gallery.reduce(function (n, g) { var b = C.dataUriBytes(g.src); return n + (b > 0 ? b : 0); }, 0);
    var budget = L.galleryImageKB * L.galleryMax * 1024, pct = Math.min(100, Math.round(used / budget * 100));
    return '<div class="panel"><div class="meter"><i style="width:' + pct + '%"></i></div><p class="faint">ギャラリー ' + Math.round(used / 1024) + 'KB ／ ' + (L.galleryImageKB * L.galleryMax) + 'KB（' + m.gallery.length + '／' + L.galleryMax + '枚）。' +
      '1人あたりの上限の目安は ' + L.perUserKB + 'KB（プロフィール画像 ' + L.profileImageKB + 'KB・表紙 ' + L.coverImageKB + 'KB・公開用カード ' + L.publicCardKB + 'KB・ギャラリー ' + L.galleryImageKB + 'KB×' + L.galleryMax + '）。高画質のカード PNG は端末に保存し、サーバーには置きません。</p></div>';
  }
  function compressImage(file, maxKB, done) {
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      URL.revokeObjectURL(url);
      var w = img.naturalWidth, h = img.naturalHeight, base = Math.min(1, 1280 / Math.max(w, h));
      var steps = [[1, .82], [1, .7], [.8, .7], [.65, .66], [.5, .62], [.4, .58], [.3, .55]];
      for (var i = 0; i < steps.length; i++) {
        var r = base * steps[i][0], c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w * r)); c.height = Math.max(1, Math.round(h * r));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        var d = c.toDataURL('image/webp', steps[i][1]);
        if (!/^data:image\/webp/.test(d)) d = c.toDataURL('image/jpeg', steps[i][1]);
        if (C.dataUriBytes(d) > 0 && C.dataUriBytes(d) <= maxKB * 1024) { done(null, d); return; }
      }
      done('too_big');
    };
    img.onerror = function () { URL.revokeObjectURL(url); done('decode'); };
    img.src = url;
  }

  // ---------- シート ----------
  function openSheet(html) { UI.sheet = html; paintSheet(); }
  function closeSheet(silent) { UI.sheet = null; UI.draft = null; if (!silent) paintSheet(); else { var o = document.getElementById('sheet'); if (o) o.innerHTML = ''; } }
  function paintSheet() {
    var host = document.getElementById('sheet');
    if (!host) { host = document.createElement('div'); host.id = 'sheet'; document.body.appendChild(host); }
    host.innerHTML = UI.sheet ? '<div class="sheet-back" data-act="close-sheet"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>' + UI.sheet + '</div>' : '';
  }
  function demoRoles() {
    var rows = '<button class="frow as-btn" data-role="G"><span class="av guest">' + I.user + '</span><span class="t"><b>はじめて訪れた人' + (S.guest ? ' <span class="tag">操作中</span>' : '') + '</b><span>未登録。旅人カードの作成から始まります</span></span></button>';
    rows += ['A', 'B', 'C'].map(function (k) {
      var p = person(k);
      return '<button class="frow as-btn" data-role="' + k + '"' + pac(p) + '>' + av(p) + '<span class="t"><b>' + esc(p.name) + (!S.guest && k === S.me ? ' <span class="tag">操作中</span>' : '') + '</b><span>' + esc(p.headline) + '</span></span></button>';
    }).join('');
    return '<div class="list">' + rows + '</div>';
  }
  function demoMenu() {
    openSheet('<h2 class="sheet-t">デモの操作</h2><p class="faint">役割を切り替えると、送った側と受け取った側の両方を確かめられます。操作はこの端末の中だけで、実際の連絡・請求は起きません。</p>' + demoRoles() +
      '<button class="btn line block" data-act="reset">この端末のデモを初期化</button><p class="faint">初期化しても、他の人の画面には影響しません。</p>');
  }

  // ---------- 画面 ----------
  var V = {};

  // ① 旅人カード（入口）
  function cardShelf(exclude) {
    var list = C.searchTravelers(S, guest() ? null : S.me, {}).filter(function (r) { return r.profile.id !== exclude; });
    return '<div class="shelf">' + list.map(function (r) {
      var p = r.profile;
      return '<a class="shelf-item" href="#/p/' + esc(p.slug) + '"' + pac(p) + '><img src="' + esc(cardSrc(p)) + '" alt="' + esc(p.name) + 'の旅人カード" loading="lazy"><span class="cap"><b>' + esc(p.name) + '</b>' + esc(subLabel(p)) + (p.sample ? '・見本' : '') + '</span></a>';
    }).join('') + '</div>';
  }
  function makerLink(label, cls) { return STANDALONE ? '<button class="' + cls + '" data-act="maker">' + label + '</button>' : '<a class="' + cls + '" href="' + CARD_MAKER + '">' + label + '</a>'; }
  V.card = function () {
    if (guest()) {
      var sample = person('A');
      var h = '<div class="page hero">' +
        '<p class="kicker">星 縁</p><h1 class="hero-t">自分らしさが、<br>旅の縁になる。</h1><p class="hero-l">自分を表現し、相手を知り、気の合う人と旅をする。</p>' +
        '<figure class="hero-card"' + pac(sample) + '><img src="' + esc(cardSrc(sample)) + '" alt="旅人カードの見本"><figcaption>旅人カードの見本</figcaption></figure>' +
        makerLink(I.card + '無料で旅人カードを作る', 'btn block') +
        '<p class="faint center">ログインなしで作れます。画像を保存して、X で共有できます。</p>' +
        '<div class="steps">' +
        '<div class="step"><span class="n">STEP 01　自己表現</span><b>旅人カード</b><span>自分だけのカードを無料で作成・X で共有</span></div>' +
        '<div class="step-arrow">↓</div>' +
        '<div class="step"><span class="n">STEP 02　自分の居場所</span><b>旅人のプロフィール</b><span>自己紹介・好きなこと・価値観・活動・SNS リンク。いつでも育てられる、自分のポートフォリオ</span></div>' +
        '<div class="step-arrow">↓</div>' +
        '<div class="step-pair"><a class="step small" href="#/search">' + I.compass + '<b>旅人を探す</b><span>好み・性格・価値観・相性</span></a><a class="step small" href="#/connect">' + I.users + '<b>旅人とつながる</b><span>ハート・スター・交流</span></a></div>' +
        '</div>' +
        '<h2 class="sec-title">みんなの旅人カード</h2><p class="faint">カードから、その人のページへ。</p>' + cardShelf('') +
        '<hr class="rule"><p class="center muted">すでにカードを作った方は</p><a class="btn line block" href="#/login">ログインして自分のページへ</a></div>';
      return { title: '', body: h };
    }
    var m = me();
    var h2 = '<div class="page"><p class="kicker">STEP 01　自己表現</p><h1 class="ttl">旅人カード</h1>' +
      '<figure class="hero-card mine"' + pac(m) + '><img src="' + esc(cardSrc(m)) + '" alt="' + esc(m.name) + 'の旅人カード"></figure>' +
      '<div class="row">' + makerLink(I.edit + 'デザインを編集', 'btn line') + '<button class="btn line" data-act="png">' + I.download + '画像を保存</button></div>' +
      '<a class="btn block" href="#/published">' + I.share + 'X で共有する</a>' +
      '<h2 class="sec-title">カードに載っている内容</h2><dl class="facts">' +
      '<dt>名前</dt><dd>' + esc(m.name) + '</dd><dt>元素</dt><dd>' + esc(m.element) + '</dd><dt>活動時間</dt><dd>' + esc(m.hours) + '</dd><dt>プレイ環境</dt><dd>' + esc(m.platform) + '</dd><dt>好きなこと</dt><dd>' + esc(m.likes.slice(0, 3).map(function (l) { return '#' + l; }).join('　')) + '</dd></dl>' +
      '<p class="faint">年齢・性別・UID はカードに入りません。カードはマイページの表紙にもなります。</p>' +
      '<a class="next" href="#/profile"' + pac(m) + '><span class="n">STEP 02</span><span class="t"><b>自分のページを育てる</b><span>自己紹介・好きなこと・価値観・作品を並べる</span></span>' + I.chev + '</a>' +
      '<h2 class="sec-title">みんなの旅人カード</h2>' + cardShelf(m.id) + '</div>';
    return { title: '', body: h2 };
  };

  // 共有（X・URL・画像）
  V.published = function () {
    if (needAuth('#/published')) return null;
    var m = me();
    if (!m.published) return { title: '共有', back: '#/card', body: '<div class="page">' + emptyState(I.lock, '公開していません。設定の「URL で公開する」をオンにしてください。') + '<a class="btn line block" href="#/settings">設定へ</a></div>' };
    var url = publicUrl(m);
    var text = '旅人カードを作りました。' + m.featured + 'が好きな人、一緒に旅しませんか？';
    var h = '<div class="page"><p class="kicker">SHARE</p><h1 class="ttl">カードとページを共有</h1>' +
      '<figure class="hero-card mine"' + pac(m) + '><img src="' + esc(cardSrc(m)) + '" alt=""></figure>' +
      '<div class="urlbox">' + I.globe + '<span id="pubUrl">' + esc(url) + '</span><button class="btn line small" data-act="copy">コピー</button></div>' +
      '<label class="field"><span>投稿文 <em>編集できます</em></span><textarea id="postText" rows="3" maxlength="120">' + esc(text) + '</textarea></label>' +
      '<button class="btn block" data-act="x">' + I.xMark + 'X の投稿画面を開く</button>' +
      '<div class="row"><button class="btn line" data-act="png">' + I.download + '画像を保存</button><a class="btn line" href="' + esc(STANDALONE ? '#/p/' + m.slug : '/t/' + m.slug) + '"' + (STANDALONE ? '' : ' target="_blank" rel="noopener"') + '>' + I.eye + 'ページを確認</a></div>' +
      '<p class="faint">画像を添えたい時は「画像を保存」→ X の投稿画面で添付してください。URL だけでもカード画像付きで表示されます。公開ページと画像には、年齢・性別など公開を許可していない情報は入りません。</p></div>';
    return { title: '共有', back: '#/card', body: h };
  };


  // ② マイページ（自分に関する情報の総合入口）。診断の記録・解析レポート・公開ページ・つながりへ
  function recordsOf(id) { return ((PROF.records || {})[id] || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }); }
  function reportsOf(id) { return (PROF.reportsOwned || {})[id] || []; }
  function emblem(r, cls) { var k = C.ELEMENT_KEYS[r.element] || 'anemo'; return '<img class="emblem' + (cls ? ' ' + cls : '') + '" src="' + esc(asset('/assets/emblems/2026-autumn/' + (r.insight ? 'awakened' : 'record') + '/' + k + '.png')) + '" alt="' + esc(r.element) + 'の記録章">'; }
  function kindLabel(r) { return r.kind === 'jagan' ? '邪眼診断' : '元素診断'; }
  function dateJa(d) { return String(d).replace(/-/g, '.'); }
  function partsHtml(r) {
    var ec = (EL_BY[C.ELEMENT_KEYS[r.element]] || {}).color || '#a9b5be';
    var cols = [ec, r.aspects ? r.aspects[r.aspects.length - 1].color : '#c9b6e6', r.faction ? '#8fb6e8' : ec];
    if (r.kind === 'jagan') cols[1] = '#f0b8c8';
    return r.parts.map(function (t, i) { return '<span style="color:' + cols[i] + '">' + esc(t) + '</span>'; }).join('<i>×</i>');
  }
  V.me = function () {
    if (guest()) {
      return { title: '', body: '<div class="page"><p class="kicker">MY PAGE</p><h1 class="ttl">自分のページを持つ</h1><p class="muted">診断の記録、旅人カード、公開ページ、つながり。あなたに関するものを、ひとつのアカウントにまとめます。</p>' +
        '<div class="ghost-page"><div class="gp-card"></div><div class="gp-l w60"></div><div class="gp-l w40"></div><div class="gp-l"></div><div class="gp-l w80"></div></div>' +
        makerLink(I.card + 'まず旅人カードを作る', 'btn block') + '<a class="btn line block" href="#/login">ログインして自分のページへ</a><a class="btn quiet block" href="#/p/aster">見本のページを見る</a></div>' };
    }
    var m = me(), recs = recordsOf(m.id), latest = recs[0], ib = C.inbox(S, S.me);
    var tn = m.diagnosis && m.diagnosis.label;
    var h = '<div class="page mypage"' + pac(m) + '><p class="kicker">MY PAGE</p>' +
      '<div class="mp-id">' + av(m, 'md') + '<div><h1 class="mp-name">' + esc(m.name) + '</h1><span class="mp-type">' + esc(tn || (m.element + 'の元素')) + '</span></div></div>' +
      '<div class="mp-actions"><a class="act" href="#/profile/edit">' + I.edit + 'プロフィールを編集</a><a class="act" href="#/card">' + I.card + 'カード編集</a><a class="act" href="#/published">' + I.share + '共有する</a></div>' +
      '<div class="hub">' +
      '<a class="hub-i" href="#/records">' + I.book + '<b>診断の記録</b><span>' + recs.length + ' 件の記録</span></a>' +
      '<a class="hub-i" href="#/reports">' + I.spark + '<b>解析レポート</b><span>' + (reportsOf(m.id).length + ib.purchases.filter(function (p) { return p.status === 'paid'; }).length) + ' 件</span></a>' +
      '<a class="hub-i" href="#/profile">' + I.globe + '<b>公開ページ</b><span>' + (m.published ? '公開中' : '非公開') + '</span></a>' +
      '<a class="hub-i" href="#/connect/friends">' + I.users + '<b>つながり</b><span>旅の仲間 ' + ib.connections.length + ' 人</span></a></div>';
    if (latest) {
      h += '<div class="sec-label"><span class="en">LATEST RECORD</span><span class="ja">最新のあなた</span></div>' +
        '<a class="latest" href="#/records">' + emblem(latest) + '<span class="t"><span class="meta">' + kindLabel(latest) + '　' + dateJa(latest.date) + '</span><b>' + esc(latest.label) + '</b><span class="parts">' + partsHtml(latest) + '</span></span></a>' +
        '<a class="more-link" href="#/records">これまでの記録を見る' + I.chev + '</a>';
    } else {
      h += '<div class="sec-label"><span class="en">LATEST RECORD</span><span class="ja">最新のあなた</span></div><div class="latest empty-latest"><span class="t"><b>まだ記録がありません</b><span class="meta">元素診断を受けると、ここに記録章が並びます。</span></span></div>';
    }
    h += '<div class="sec-label"><span class="en">YOUR CARD</span><span class="ja">旅人カード</span></div><a class="mini-card" href="#/card"><img src="' + esc(cardSrc(m)) + '" alt="' + esc(m.name) + 'の旅人カード"></a>' +
      '<p class="faint center">診断の記録・購入済みのレポート・ログイン方法は、既存のマイページと同じアカウントで共有する想定です（デモは見本データ）。</p></div>';
    return { title: '', body: h, accent: accentOf(m) };
  };
  // 診断の記録（既存マイページの「あなたの記録」をそのまま置く場所。デモは見本データ）
  V.records = function () {
    if (needAuth('#/records')) return null;
    var m = me(), recs = recordsOf(m.id), latest = recs[0];
    var ins = recs.filter(function (r) { return r.insight; }).length;
    var h = '<div class="page archive"><p class="kicker">MY ARCHIVE</p><h1 class="ttl">あなたの記録</h1><p class="muted">これまでに見つめてきた、いくつもの「自分」がここに記録されています。</p>' +
      '<div class="ar-stats"><div><span class="en">RECORDS</span><b>' + ('0' + recs.length).slice(-2) + '</b><span>残してきた自分</span></div><div><span class="en">INSIGHTS</span><b>' + ('0' + ins).slice(-2) + '</b><span>深く読み解いた自分</span></div></div>';
    if (latest) {
      h += '<div class="sec-label"><span class="en">LATEST RESULT</span><span class="ja">最新のあなた</span></div><div class="frame">' +
        '<div class="lr-top">' + emblem(latest, 'lg') + '<div><div class="tags"><span class="tg">' + dateJa(latest.date) + '</span><span class="tg new">NEW</span><span class="tg ' + latest.kind + '">' + kindLabel(latest) + '</span>' + (latest.insight ? '<span class="tg ins">INSIGHT</span>' : '') + '</div>' +
        '<p class="code">' + esc(latest.code) + '　' + esc(latest.label) + '</p><p class="parts big">' + partsHtml(latest) + '</p></div></div>';
      if (latest.aspects) {
        h += '<div class="aspects"><div class="bars"><p class="mini">あなたの異相</p>' + latest.aspects.map(function (a, i) { return '<div class="bar"><span style="color:' + a.color + '">' + (i ? '③②'.charAt(2 - i) + ' ' : '◆ ') + esc(a.name) + '</span><i style="--w:' + (100 - i * 4) + '%;--c:' + a.color + '"></i></div>'; }).join('') + '</div>' +
          (latest.faction ? '<div class="ring2" style="--p:' + latest.faction.pct + '"><span>' + latest.faction.pct + '%</span><em>' + esc(latest.faction.en) + '</em><b>' + esc(latest.faction.name) + '</b></div>' : '') + '</div>';
      }
      h += '<a class="frame-foot" href="#/reports">深く読み解いた内容を見る' + I.chev + '</a></div>';
      h += '<div class="sec-label"><span class="en">YOUR COLLECTION</span><span class="ja">集めてきた記録章</span></div><div class="collection">' + recs.map(function (r) { return '<div class="coll' + (r.insight ? ' on' : '') + '" style="--c:' + ((EL_BY[C.ELEMENT_KEYS[r.element]] || {}).color || '#9fb4c2') + '">' + emblem(r) + '<b>' + esc(r.element) + '</b><span>' + dateJa(r.date) + '</span></div>'; }).join('') + '</div>';
      h += '<div class="sec-label"><span class="en">THE RECORDS</span><span class="ja">これまでのあなた</span></div>' + recs.map(function (r, i) {
        return '<details class="rec" style="--c:' + ((EL_BY[C.ELEMENT_KEYS[r.element]] || {}).color || '#9fb4c2') + '"><summary><span class="d">' + dateJa(r.date) + '</span><span class="parts">' + partsHtml(r) + '</span><span class="tags">' + (i === 0 ? '<span class="tg new">NEW</span>' : '') + '<span class="tg ' + r.kind + '">' + (r.kind === 'jagan' ? '邪眼' : '元素') + '</span>' + (r.insight ? '<span class="tg ins">INSIGHT</span>' : '') + '</span></summary>' +
          '<div class="rec-body">' + emblem(r) + '<p><b>' + esc(r.code) + '　' + esc(r.label) + '</b><br>' + kindLabel(r) + 'の記録。' + (r.insight ? '解析レポートを購入済みです。' : '解析レポートは未購入です。') + '</p></div></details>';
      }).join('');
    } else h += emptyState(I.book, 'まだ記録がありません。');
    h += '<div class="rediag"><p class="en">RE-DIAGNOSIS</p><p>今のあなたは、あの日と同じだろうか。</p>' + (STANDALONE ? '<button class="btn line block" data-act="rediag">もう一度、診断する</button>' : '<a class="btn line block" href="/">もう一度、診断する</a>') +
      '<p class="faint">新しい診断は、今のあなたの新しい記録として別に保存されます。これまでの記録と、購入済みの解析レポートはそのまま残ります。</p></div>' +
      '<p class="faint center">この画面は既存マイページの「あなたの記録」を統合後の配置で見せる見本です。実装時は既存の記録・記録章・購入状態をそのまま読みます。</p></div>';
    return { title: '診断の記録', back: '#/me', body: h };
  };
  // 解析レポート（元素・邪眼・相性の購入済み）
  V.reports = function () {
    if (needAuth('#/reports')) return null;
    var m = me(), recs = recordsOf(m.id), owned = reportsOf(m.id), ib = C.inbox(S, S.me);
    var h = '<div class="page"><p class="kicker">INSIGHTS</p><h1 class="ttl">解析レポート</h1><p class="muted">購入した解析レポートは、いつでも読み返せます。</p><h2 class="sec-title">診断の解析</h2>';
    h += owned.length ? '<div class="flist">' + owned.map(function (o) { var r = recs.filter(function (x) { return x.id === o.record; })[0] || {}; return '<div class="frow"><a href="#/reports" data-act="open-insight">' + (r.element ? emblem(r, 'sm') : '') + '<span class="t"><b>' + esc(o.title) + '</b><span>' + esc(r.label || '') + '・' + dateJa(r.date || '') + '</span></span>' + I.chev + '</a></div>'; }).join('') + '</div>' : '<p class="faint">まだありません。</p>';
    h += '<h2 class="sec-title">旅人との相性</h2>' + (ib.purchases.length ? '<div class="flist">' + ib.purchases.map(function (p) {
      var o = person(p.subject);
      return '<div class="frow"' + pac(o) + '>' + av(o) + '<span class="t"><b>' + esc(o.name) + 'さんとの相性</b><span>' + p.amountJPY + '円・' + ({ paid: '購入済み', pending: '確定待ち', canceled: 'キャンセル' })[p.status] + '</span></span><span class="end">' +
        (p.status === 'paid' ? '<a class="btn line small" href="#/report/' + esc(p.id) + '">読む</a>' : p.status === 'pending' ? '<a class="btn line small" href="#/checkout/' + esc(p.id) + '">手続きへ</a>' : '') + '</span></div>';
    }).join('') + '</div>' : '<p class="faint">まだありません。旅人のページの「相性を見る」から購入できます。</p>');
    return { title: '解析レポート', back: '#/me', body: h + '</div>' };
  };

  // 公開ページ（自分のプロフィール。眺めながら直接編集）
  V.profile = function (arg) {
    if (arg === 'edit') { UI.edit = true; UI.previewAs = ''; history.replaceState(null, '', '#/profile'); }
    if (guest()) {
      return { title: '', body: '<div class="page"><p class="kicker">MY PROFILE</p><h1 class="ttl">自分のページを持つ</h1><p class="muted">旅人カードを表紙に、自己紹介・好きなこと・価値観・作品・SNS をまとめた、あなたのページができます。</p>' +
        '<div class="ghost-page"><div class="gp-card"></div><div class="gp-l w60"></div><div class="gp-l w40"></div><div class="gp-l"></div><div class="gp-l w80"></div></div>' +
        makerLink(I.card + 'まず旅人カードを作る', 'btn block') + '<a class="btn line block" href="#/login">ログインして自分のページへ</a><a class="btn quiet block" href="#/p/aster">見本のページを見る</a></div>' };
    }
    var m = me();
    var p = C.publicProfile(S, m.id, m.id, UI.previewAs || undefined) || C.publicProfile(Object.assign({}, S, { people: Object.assign({}, S.people, (function () { var o = {}; o[m.id] = Object.assign({}, m, { published: true }); return o; })()) }), m.id, m.id);
    return { title: '公開ページ', back: '#/me', body: renderProfile(p, { own: true, edit: UI.edit && !UI.previewAs }), accent: accentOf(m) };
  };

  // 他の人のページ（公開プロフィール）
  V.p = function (slug) {
    var who = C.personBySlug(S, slug);
    if (who && who.id === S.me && !guest()) { setTimeout(function () { go('#/profile'); }, 0); return null; }
    var viewer = guest() ? undefined : S.me;
    var p = who ? C.publicProfile(S, who.id, viewer) : null;
    if (!p) return { title: '', back: '#/search', body: '<div class="page">' + emptyState(I.lock, 'このページは公開されていないか、存在しません。') + '<a class="btn line block" href="#/search">旅人を探す</a></div>' };
    if (viewer) { var vr = C.recordVisit(S, S.me, p.id); if (vr.state !== S && vr.ok && !vr.duplicate) { S = vr.state; save(); } }
    return { title: '', back: '#/search', body: renderProfile(p, { own: false }), accent: accentOf(p) };
  };

  function renderProfile(p, o) {
    var m = o.own ? me() : null;
    var h = '<div class="pf"' + pac(p) + '>';
    if (o.own) {
      h += '<div class="pf-bar"><span class="label">PUBLIC PAGE</span>' + (UI.previewAs ? '<span class="tag">' + (UI.previewAs === 'public' ? '他の人からの見え方' : '仲間からの見え方') + '</span>' : '') +
        '<span class="sp"></span><button class="mode" data-act="preview-cycle" aria-label="見え方を切り替える">' + I.eye + '</button>' +
        '<button class="mode' + (o.edit ? ' on' : '') + '" data-act="edit-mode" aria-pressed="' + !!o.edit + '">編集モード</button><button class="icon-btn" data-act="share" data-slug="' + esc(p.slug) + '" aria-label="共有">' + I.share + '</button></div>';
    } else {
      h += '<div class="pf-bar"><span class="label">TRAVELER</span><span class="sp"></span><button class="icon-btn" data-act="share" data-slug="' + esc(p.slug) + '" aria-label="ページの URL をコピー">' + I.share + '</button></div>';
    }
    h += '<figure class="cover-card"><img src="' + esc(cardSrc(p)) + '" alt="' + esc(p.name) + 'の旅人カード"></figure>';
    if (o.own) h += '<a class="card-change" href="#/card">' + I.image + 'カードを変更' + I.edit + '</a>';
    h += '<header class="pf-head"><h1 class="pf-name">' + esc(p.name) + '</h1><div class="pf-handle">@' + esc(p.handle) + '</div>' +
      (p.headline ? '<p class="pf-hl">' + esc(p.headline) + '</p>' : '') +
      '<div class="pf-meta">' + elBadge(p) + (p.diagnosis ? '<span class="type-badge">' + esc(p.diagnosis.label) + '</span>' : '') + (p.sample ? '<span class="tag">見本</span>' : '') + (!o.own && !guest() && C.isMutual(S, S.me, p.id) ? '<span class="tag">旅の仲間</span>' : '') + '</div>' +
      (p.links.length ? '<div class="sns">' + p.links.slice(0, 5).map(function (l) { return '<button data-act="demo-link" aria-label="' + esc(l.label) + '">' + linkIcon(l.kind) + '</button>'; }).join('') + '</div>' : '') +
      (o.edit ? '<button class="pen head-pen" data-act="sec-edit" data-sec="basic" aria-label="ひとことを編集">' + I.edit + '</button>' : '') + '</header>';
    if (!o.own) h += relationPanel(p);
    var blocks = o.edit ? m.blocks.map(function (b) { return { id: b.id, show: b.show }; }) : p.blocks.map(function (id) { return { id: id, show: true }; });
    var shown = 0;
    blocks.forEach(function (b, i) {
      if (o.edit && !b.show) return;
      var body = SEC[b.id] ? SEC[b.id](p, o) : '';
      if (!body && !o.edit) return;
      shown++;
      h += '<section class="sec" data-sec-id="' + b.id + '"><div class="sec-h"><h2>' + esc(PROF.options.blocks[b.id] || b.id) + '</h2>' +
        (o.edit ? '<span class="sec-tools"><button class="pen" data-act="block-up" data-i="' + i + '" aria-label="上へ"' + (i ? '' : ' disabled') + '>' + I.up + '</button><button class="pen" data-act="block-down" data-i="' + i + '" aria-label="下へ"' + (i < blocks.length - 1 ? '' : ' disabled') + '>' + I.down + '</button><button class="pen" data-act="block-hide" data-i="' + i + '" aria-label="このセクションを隠す">' + I.eyeOff + '</button><button class="pen" data-act="sec-edit" data-sec="' + b.id + '" aria-label="編集">' + I.edit + '</button></span>' : '') +
        '</div>' + (body || '<p class="faint">まだ書かれていません。右の鉛筆から追加できます。</p>') + '</section>';
    });
    if (o.edit) {
      var hidden = m.blocks.filter(function (b) { return !b.show; });
      h += '<button class="add-sec" data-act="add-sec">' + I.plus + 'セクションを追加' + (hidden.length ? '<small>' + hidden.length + ' 件</small>' : '') + '</button>';
      var c = C.completeness(S, m.id);
      if (c.missing.length) h += '<p class="faint center">まだ書いていない項目：' + esc(c.missing.slice(0, 3).join('・')) + '</p>';
    } else if (!shown) h += '<p class="faint">まだセクションがありません。</p>';
    if (!o.own && p.hidden.length) h += '<div class="locked-note">' + I.lock + '<span>旅の仲間になると見られる項目：' + p.hidden.map(function (k) { return esc(FIELD_LABEL[k] || k); }).join('・') + '</span></div>';
    if (o.own && !o.edit && !UI.previewAs) h += '<div class="pf-foot-actions"><a class="btn line" href="#/settings">' + I.gear + '公開の設定</a><a class="btn line" href="#/published">' + I.share + '共有</a></div>';
    h += '<footer class="pf-foot"><span class="brand">星 縁</span><span>自分らしさが、旅の縁になる。</span>' + (!o.own ? makerLink('あなたも旅人カードを作る（無料）', 'btn line block') : '') + '</footer></div>';
    return h;
  }
  function linkIcon(kind) { return ({ x: I.xMark, youtube: I.play, twitch: I.broadcast, instagram: I.camera, hoyolab: I.layers, blog: I.book })[kind] || I.globe; }
  // 他の人のページ：あなたとの共通点と、控えめな交流の操作（常時固定はしない）
  function relationPanel(p) {
    var h = '';
    if (!guest()) {
      var pts = C.commonPoints(S, S.me, p.id);
      if (pts.length) h += '<div class="common"><span class="lbl">' + I.spark + 'あなたとの共通点</span>' + chipList(pts.map(function (x) { return x.text; })) + '</div>';
      var disc = C.disclosedTo(S, S.me, p.id);
      if (Object.keys(disc).length) h += '<div class="disclosed"><span class="lbl">' + I.lock + esc(p.name) + 'さんがあなたにだけ見せている情報</span><dl class="facts">' + Object.keys(disc).map(function (k) { return '<dt>' + esc(C.DISCLOSE_FIELDS[k]) + '</dt><dd>' + esc(disc[k]) + '</dd>'; }).join('') + '</dl></div>';
    }
    var hs = !guest() && heartSent(p.id), ss = !guest() && starSent(S.me, p.id), rs = !guest() && starSent(p.id, S.me);
    var mutual = !guest() && C.isMutual(S, S.me, p.id);
    h += '<div class="pf-actions"><button class="act' + (hs ? ' on' : '') + '" data-act="heart" data-to="' + esc(p.id) + '">' + (hs ? I.heartF : I.heart) + 'ハート</button>' +
      '<button class="act' + (ss ? ' on' : '') + '" data-act="star" data-to="' + esc(p.id) + '">' + (ss ? I.starF : I.star) + (rs && !ss ? 'スターを返す' : 'スター') + '</button>' +
      '<a class="act" href="#/compat/' + esc(p.slug) + '" data-auth>' + I.spark + '相性を見る</a></div>';
    if (mutual) h += '<div class="pf-actions two"><a class="act" href="#/invite/' + esc(p.slug) + '">' + I.gamepad + '初めてのマルチに招待</a><a class="act" href="#/grants/' + esc(p.slug) + '">' + I.lock + '見せる情報</a></div>';
    else h += '<p class="faint center">ハートは気軽な関心、スターは「つながりたい」の合図。スターを送り合うと旅の仲間になります。</p>';
    return h;
  }
  var SEC = {
    about: function (p) {
      if (!p.about && !p.personality.length) return '';
      return (p.about ? '<p class="prose">' + esc(p.about) + '</p>' : '') + (p.personality.length ? chipList(p.personality) : '');
    },
    diagnosis: function (p, o) {
      if (!p.diagnosis) return o.own ? '<p class="faint">診断の結果は、公開に同意した時だけここに並びます。</p>' : '';
      var d = p.diagnosis;
      return '<div class="diag"><div class="diag-ic"' + pac(p) + '>' + (ELI[p.diagElementKey] || '') + '</div><div><p class="eyebrow-s">元素診断（ETI）</p><b class="diag-t">' + esc(d.label) + '</b><span class="diag-s">' + esc((EL_BY[p.diagElementKey] || {}).ja || '') + '元素・' + esc(weaponOf(d.typeCode)) + '</span></div></div>' +
        (d.summary ? '<p class="prose">' + esc(d.summary) + '</p>' : '') + (o.own ? '<p class="faint">邪眼診断を受けると、その結果もここに並べられます（デモでは未接続）。</p>' : '') + '<p class="faint">本人が公開に同意した診断の結果です。</p>';
    },
    journey: function (p) {
      var st = function (val, lab, key) {
        if (val) return '<div class="stat"><b>' + esc(val) + '</b><span>' + lab + '</span></div>';
        if (key && p.hidden.indexOf(key) >= 0) return '<div class="stat locked"><b>' + I.lock + '</b><span>' + lab + '</span></div>';
        return '';
      };
      var h = '<div class="stats">' + st(p.ar, '冒険ランク', 'ar') + st(rhythm(p.hours), '活動時間') + st(firstPlatform(p), 'プレイ環境') + '</div>';
      h += timeline(p);
      h += '<dl class="facts">' + (p.server ? '<dt>サーバー</dt><dd>' + esc(p.server) + '</dd>' : '') + (p.worldLevel ? '<dt>世界ランク</dt><dd>' + esc(p.worldLevel) + '</dd>' : '') + (p.since ? '<dt>プレイ歴</dt><dd>' + esc(p.since) + '</dd>' : '') +
        (p.weekday ? '<dt>平日</dt><dd>' + esc(p.weekday) + '</dd>' : '') + (p.holiday ? '<dt>休日</dt><dd>' + esc(p.holiday) + '</dd>' : '') + '<dt>端末</dt><dd>' + esc(p.platform) + '</dd></dl>';
      return h;
    },
    playstyle: function (p) {
      if (!p.playstyle.length && !p.lookingFor.length && !p.firstContact) return '';
      var mine = guest() || p.id === S.me ? [] : me().lookingFor;
      return (p.playstyle.length ? '<p class="mini">遊び方</p>' + chipList(p.playstyle) : '') +
        (p.lookingFor.length ? '<p class="mini">探している関係</p><div class="chips">' + p.lookingFor.map(function (t) { return '<span class="chip' + (mine.indexOf(t) >= 0 ? ' common' : '') + '">' + esc(t) + '</span>'; }).join('') + '</div>' : '') +
        '<dl class="facts">' + (p.firstContact ? '<dt>最初の連絡</dt><dd>' + esc(p.firstContact) + '</dd>' : '') + '<dt>VC</dt><dd>' + esc(p.vc) + '</dd></dl>';
    },
    likes: function (p) {
      var mine = guest() || p.id === S.me ? [] : me().likes;
      return '<div class="featured"><p class="eyebrow-s">いちばん好きなこと</p><b>' + esc(p.featured) + '</b><p>' + esc(p.reason) + '</p></div>' +
        '<div class="chips">' + p.likes.map(function (l) { return '<a class="chip' + (mine.indexOf(l) >= 0 ? ' common' : '') + '" href="#/like/' + encodeURIComponent(l) + '">' + esc(l) + '</a>'; }).join('') + '</div>' +
        (p.oshi.length ? '<p class="mini">推し・好きなもの</p>' + chipList(p.oshi) : '');
    },
    values: function (p) {
      var vs = p.values.filter(function (v) { return v.a; });
      if (!vs.length) return '';
      return vs.map(function (v) { return '<div class="qa"><span class="q">' + esc(v.q) + '</span><p>' + esc(v.a) + '</p></div>'; }).join('');
    },
    gallery: function (p) {
      if (!p.gallery.length) return '';
      return '<div class="gallery">' + p.gallery.map(function (g) { return '<figure><img src="' + esc(asset(g.src)) + '" alt="' + esc(g.caption) + '" loading="lazy"><figcaption>' + esc(g.caption) + '</figcaption></figure>'; }).join('') + '</div><p class="faint">見本の画像です。</p>';
    },
    works: function (p) {
      if (!p.works.length) return '';
      return '<div class="works">' + p.works.map(function (w) { return '<div class="work"><span class="k">' + esc(PROF.options.workKinds[w.kind] || 'その他') + '</span><b>' + esc(w.title) + '</b>' + (w.note ? '<p>' + esc(w.note) + '</p>' : '') + '</div>'; }).join('') + '</div>';
    },
    links: function (p) {
      if (!p.links.length) return '';
      return p.links.map(function (l) { return '<button class="linkrow" data-act="demo-link">' + linkIcon(l.kind) + '<span class="t"><b>' + esc(l.label) + '</b><span>' + esc(PROF.options.linkKinds[l.kind] || 'リンク') + '・' + esc(l.handle) + '</span></span>' + I.chev + '</button>'; }).join('') + '<p class="faint">デモのリンクです（外部には移動しません）。</p>';
    },
  };

  // セクションの編集（シート）
  function visSel(k) { var m = me(); return '<select class="vis" name="vis_' + k + '" aria-label="' + esc(FIELD_LABEL[k] || k) + 'の公開範囲">' + C.VIS_LEVELS.map(function (v) { return '<option value="' + v + '"' + (m.visibility[k] === v ? ' selected' : '') + '>' + esc(PROF.fieldVisibility[v]) + '</option>'; }).join('') + '</select>'; }
  function multi(name, all, cur) { return '<div class="chips">' + all.map(function (x) { return '<button type="button" class="chip" data-multi="' + name + '" data-v="' + esc(x) + '" aria-pressed="' + (cur.indexOf(x) >= 0) + '">' + esc(x) + '</button>'; }).join('') + '</div>'; }
  function sel(name, all, cur) { return '<select name="' + name + '">' + all.map(function (x) { return '<option' + (cur === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>'; }
  function secEditor(sec) {
    var m = me(), o = PROF.options, f = '';
    var title = sec === 'basic' ? 'ひとこと' : o.blocks[sec];
    if (sec === 'basic') f = '<label class="field"><span>ひとこと <em>40字まで・名前の下</em></span><input name="headline" maxlength="40" value="' + esc(m.headline) + '"></label><p class="faint">名前・元素・活動時間などカードに載る内容は、旅人カードで変えられます。</p>';
    else if (sec === 'about') f = '<label class="field"><span>自己紹介 <em>400字まで</em></span><textarea name="about" rows="6" maxlength="400">' + esc(m.about) + '</textarea></label><p class="mini">性格タグ（6つまで）</p>' + multi('personality', o.personality, m.personality);
    else if (sec === 'diagnosis') f = '<p class="muted">元素診断のタイプ：<b>' + esc(m.diagnosis.label || '未受検') + '</b></p><label class="field"><span>公開範囲 ' + visSel('diagnosis') + '</span></label><p class="faint">診断結果をページに出すかどうかは、診断の同意設定に従います（デモでは変更不可）。</p>';
    else if (sec === 'journey') f = ['server', 'ar', 'worldLevel', 'since', 'weekday', 'holiday'].map(function (k) {
      return '<label class="field"><span>' + esc(FIELD_LABEL[k]) + ' ' + visSel(k) + '</span>' + (k === 'server' ? sel('server', o.server, m.server) : '<input name="' + k + '" maxlength="30" value="' + esc(m[k] || '') + '">') + '</label>';
    }).join('');
    else if (sec === 'playstyle') f = '<p class="mini">遊び方</p>' + multi('playstyle', o.playstyle, m.playstyle) + '<p class="mini">探している関係</p>' + multi('lookingFor', o.lookingFor, m.lookingFor) + '<label class="field"><span>最初の連絡</span>' + sel('firstContact', o.firstContact, m.firstContact) + '</label>';
    else if (sec === 'likes') f = '<label class="field"><span>いちばん好きなこと</span>' + sel('featured', m.likes, m.featured) + '</label><label class="field"><span>その理由 <em>80字まで</em></span><textarea name="reason" rows="2" maxlength="80">' + esc(m.reason) + '</textarea></label>' +
      '<label class="field"><span>推し・好きなもの <em>読点で区切る</em></span><input name="oshi" maxlength="120" value="' + esc(m.oshi.join('、')) + '"></label><a class="btn line small" href="#/search">好みカードを追加・外す</a>';
    else if (sec === 'values') f = o.valueQuestions.map(function (q, i) { var cur = m.values.filter(function (v) { return v.q === q; })[0]; return '<label class="field"><span>' + esc(q) + ' <em>空欄なら出さない</em></span><textarea name="val_' + i + '" rows="2" maxlength="140">' + esc(cur ? cur.a : '') + '</textarea></label>'; }).join('');
    else if (sec === 'gallery') {
      if (!UI.draft) UI.draft = m.gallery.map(function (g) { return Object.assign({}, g); });
      var L = C.LIMITS, left = L.galleryMax - UI.draft.length;
      f = '<label class="field"><span>公開範囲 ' + visSel('gallery') + '</span></label>' + UI.draft.map(function (g, i) {
        var kb = C.dataUriBytes(g.src);
        return '<div class="galrow" data-row="' + i + '"><img src="' + esc(asset(g.src)) + '" alt=""><div><input name="gc_' + i + '" maxlength="30" placeholder="説明" value="' + esc(g.caption) + '"><span class="faint">' + (kb > 0 ? Math.round(kb / 1024) + 'KB（この端末で縮小済み）' : '見本の画像（共有素材・容量を使わない）') + '</span></div><button type="button" class="pen" data-act="gal-del" data-i="' + i + '" aria-label="削除">' + I.x + '</button></div>';
      }).join('') +
        (left > 0 ? '<label class="btn line small upl">' + I.plus + '画像を追加（あと ' + left + ' 枚）<input type="file" accept="image/*" data-upload="gallery" hidden></label>' : '<p class="faint">上限の ' + L.galleryMax + ' 枚に達しています。</p>') +
        '<p class="faint">選んだ画像はこの端末で長辺1280px・' + L.galleryImageKB + 'KB 以下に縮めてから保存します（JPEG/WebP）。高画質の元画像はサーバーに置きません。</p>';
    }
    else if (sec === 'works') { if (!UI.draft) UI.draft = m.works.map(function (w) { return Object.assign({}, w); }); f = UI.draft.map(function (w, i) { return '<div class="editrow" data-row="' + i + '"><select name="wk_' + i + '">' + Object.keys(o.workKinds).map(function (k) { return '<option value="' + k + '"' + (w.kind === k ? ' selected' : '') + '>' + esc(o.workKinds[k]) + '</option>'; }).join('') + '</select><input name="wt_' + i + '" placeholder="題名" maxlength="40" value="' + esc(w.title) + '"><button type="button" class="pen" data-act="row-del" data-i="' + i + '" aria-label="削除">' + I.x + '</button><textarea name="wn_' + i + '" rows="2" maxlength="120" placeholder="ひとこと説明">' + esc(w.note) + '</textarea></div>'; }).join('') + '<button type="button" class="btn line small" data-act="row-add">' + I.plus + '作品を追加</button>'; }
    else if (sec === 'links') { if (!UI.draft) UI.draft = m.links.map(function (l) { return Object.assign({}, l); }); f = '<label class="field"><span>公開範囲 ' + visSel('links') + '</span></label>' + UI.draft.map(function (l, i) { return '<div class="editrow" data-row="' + i + '"><select name="lk_' + i + '">' + Object.keys(o.linkKinds).map(function (k) { return '<option value="' + k + '"' + (l.kind === k ? ' selected' : '') + '>' + esc(o.linkKinds[k]) + '</option>'; }).join('') + '</select><input name="ll_' + i + '" placeholder="表示名" maxlength="30" value="' + esc(l.label) + '"><button type="button" class="pen" data-act="row-del" data-i="' + i + '" aria-label="削除">' + I.x + '</button><input class="wide" name="lh_' + i + '" placeholder="ID・URL など" maxlength="40" value="' + esc(l.handle) + '"></div>'; }).join('') + '<button type="button" class="btn line small" data-act="row-add">' + I.plus + 'リンクを追加</button>'; }
    openSheet('<form id="secForm" data-sec="' + sec + '"><h2 class="sheet-t">' + esc(title) + '</h2>' + f + '<div class="row sheet-actions"><button type="button" class="btn line" data-act="close-sheet">やめる</button><button class="btn" type="submit">保存する</button></div></form>');
  }
  function readSec(f) {
    var sec = f.getAttribute('data-sec'), o = PROF.options, fd = {}, x = {};
    Array.prototype.forEach.call(f.elements, function (el) { if (el.name) fd[el.name] = el.value; });
    var picked = function (name) { return Array.prototype.map.call(f.querySelectorAll('[data-multi="' + name + '"][aria-pressed="true"]'), function (b) { return b.getAttribute('data-v'); }); };
    var vis = {}; C.VIS_KEYS.forEach(function (k) { if (fd['vis_' + k]) vis[k] = fd['vis_' + k]; });
    if (Object.keys(vis).length) x.visibility = vis;
    if (sec === 'basic') x.headline = fd.headline;
    if (sec === 'about') { x.about = fd.about; x.personality = picked('personality'); }
    if (sec === 'journey') ['server', 'ar', 'worldLevel', 'since', 'weekday', 'holiday'].forEach(function (k) { x[k] = fd[k]; });
    if (sec === 'playstyle') { x.playstyle = picked('playstyle'); x.lookingFor = picked('lookingFor'); x.firstContact = fd.firstContact; }
    if (sec === 'likes') { x.oshi = String(fd.oshi || '').split(/[、,]/); x._featured = fd.featured; x._reason = fd.reason; }
    if (sec === 'values') x.values = o.valueQuestions.map(function (q, i) { return { q: q, a: fd['val_' + i] || '' }; }).filter(function (v) { return v.a.trim(); });
    if (sec === 'gallery') x.gallery = Array.prototype.map.call(f.querySelectorAll('[data-row]'), function (r) { var i = +r.getAttribute('data-row'); return { src: UI.draft[i].src, caption: fd['gc_' + i] || '' }; });
    if (sec === 'works' || sec === 'links') {
      var rows = [];
      Array.prototype.forEach.call(f.querySelectorAll('[data-row]'), function (r) {
        var i = r.getAttribute('data-row');
        rows.push(sec === 'works' ? { kind: fd['wk_' + i], title: fd['wt_' + i], note: fd['wn_' + i] } : { kind: fd['lk_' + i], label: fd['ll_' + i], handle: fd['lh_' + i] });
      });
      x[sec] = rows;
    }
    return x;
  }
  function addSecSheet() {
    var m = me(), hidden = m.blocks.map(function (b, i) { return { b: b, i: i }; }).filter(function (x) { return !x.b.show; });
    openSheet('<h2 class="sheet-t">セクションを追加</h2><p class="faint">ページに並べたいものを選んでください。並びは、各セクションの矢印で変えられます。</p>' +
      (hidden.length ? '<div class="list">' + hidden.map(function (x) { return '<button class="frow as-btn" data-act="block-show" data-i="' + x.i + '"><span class="sq">' + I.plus + '</span><span class="t"><b>' + esc(PROF.options.blocks[x.b.id]) + '</b><span>' + esc(SEC_HINT[x.b.id] || '') + '</span></span></button>'; }).join('') + '</div>' : emptyState(I.layers, 'すべてのセクションを表示しています。')) +
      '<button class="btn line block" data-act="close-sheet">閉じる</button>');
  }
  var SEC_HINT = { about: '自分の紹介文と性格タグ', diagnosis: '元素診断・邪眼診断から分かる性格', journey: '冒険ランク・活動時間・プレイ環境', playstyle: '遊び方・探している関係', likes: '好きなこと・趣味・推し', values: '大切にしている価値観', gallery: 'スクリーンショット・イラスト', works: '活動実績・作品', links: 'SNS・外部サイト' };

  // ③ 旅人を探す
  V.search = function () {
    var q = UI.s, viewer = guest() ? null : S.me;
    var modes = [['like', '好み'], ['element', '元素'], ['type', '性格タイプ'], ['time', '時間・環境']];
    var h = '<div class="page"><p class="kicker">DISCOVER</p><h1 class="ttl">旅人を探す</h1>' +
      '<div class="tabs" role="tablist">' + modes.map(function (x) { return '<button role="tab" data-smode="' + x[0] + '" aria-selected="' + (q.mode === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>';
    var query = {};
    if (q.mode === 'like') {
      h += '<div class="subtabs">' + C.CATEGORIES.map(function (c) { return '<button data-cat="' + esc(c) + '" aria-pressed="' + (c === q.cat) + '">' + esc(c) + '</button>'; }).join('') + '</div>';
      h += '<div class="likegrid">' + (S.catalog[q.cat] || []).map(function (l) {
        var joined = !guest() && me().likes.indexOf(l) >= 0;
        return '<a class="likecard" href="#/like/' + encodeURIComponent(l) + '"><b>' + esc(l) + '</b><span>' + C.likeCount(S, l) + '人' + (joined ? '・参加中' : '') + '</span></a>';
      }).join('') + '</div>';
    } else if (q.mode === 'element') {
      h += '<div class="seg2"><button data-elkind="fav" aria-pressed="' + (q.elKind === 'fav') + '">好きな元素</button><button data-elkind="diag" aria-pressed="' + (q.elKind === 'diag') + '">診断の元素</button></div>' +
        '<div class="elgrid">' + EL.map(function (e) { return '<button class="elbtn" style="--pac:' + e.color + '" data-el="' + e.key + '" aria-pressed="' + (q.el === e.key) + '">' + ELI[e.key] + '<span>' + e.ja + '</span></button>'; }).join('') + '</div>' +
        '<p class="faint">' + (q.elKind === 'fav' ? '好きな元素：本人がカードに選んだ元素です。' : '診断の元素：元素診断の結果を公開している旅人だけが対象です。') + '</p>';
      if (q.el) query[q.elKind === 'fav' ? 'favElement' : 'diagElement'] = q.el;
    } else if (q.mode === 'type') {
      h += '<div class="elrow">' + EL.map(function (e) { return '<button class="elmini" style="--pac:' + e.color + '" data-typeel="' + e.key + '" aria-pressed="' + (q.typeEl === e.key) + '" aria-label="' + e.ja + '">' + ELI[e.key] + '</button>'; }).join('') + '</div>' +
        '<div class="typegrid">' + typesOf(q.typeEl).map(function (t) { return '<button class="typebtn" style="--pac:' + EL_BY[q.typeEl].color + '" data-type="' + t.code + '" aria-pressed="' + (q.type === t.code) + '"><b>' + esc(t.name) + '</b><span>' + esc(weaponOf(t.code)) + '</span></button>'; }).join('') + '</div>' +
        '<p class="faint">元素診断（ETI）の35タイプから探せます。診断結果の公開に同意した旅人だけが対象です。</p>';
      if (q.type) query.type = q.type;
    } else {
      h += '<div class="chips">' + Object.keys(C.FILTERS).filter(function (k) { return k !== 'element'; }).map(function (k) { return '<button class="chip" data-filter="' + k + '" aria-pressed="' + (q.filters.indexOf(k) >= 0) + '">' + esc(C.FILTERS[k].label) + '</button>'; }).join('') + '</div>';
      if (guest()) h += '<p class="faint">時間帯や端末は「あなたとの重なり」で探します。ログインすると使えます。</p>';
      else query.filters = q.filters;
    }
    var list = C.searchTravelers(S, viewer, query);
    var label = q.mode === 'like' ? (viewer ? 'あなたと共通点の多い旅人' : '旅人') : '見つかった旅人';
    h += '<div class="sec-title-row"><h2 class="sec-title">' + label + '</h2><span class="faint">' + list.length + '人</span></div>';
    h += list.length ? '<div class="tlist">' + list.map(trow).join('') + '</div>' : emptyState(I.compass, '条件に合う旅人がいません。条件を変えてみてください。');
    h += '<h2 class="sec-title">もっと深く探す</h2><div class="premium-list">' +
      [['価値観が近い旅人', '大切にしていることが近い人を探す'], ['性格の相性が良い旅人', '診断どうしの相性から探す'], ['苦手を補い合える旅人', '自分の苦手な部分を補ってくれる人を探す']].map(function (x) {
        return '<div class="prem-row">' + I.lock + '<span class="t"><b>' + x[0] + '</b><span>' + x[1] + '</span></span><span class="tag">準備中</span></div>';
      }).join('') + '<a class="prem-row" href="#/search" data-act="compat-hint">' + I.spark + '<span class="t"><b>特定の相手との詳細な相性</b><span>相手のページの「相性を見る」から（1回 ' + C.REPORT_PRICE_JPY + '円・テスト決済）</span></span></a></div>' +
      '<p class="faint">似ている人と、相性が良い人は別の探し方です。高度な検索を有料にするかは、利用状況を見て決めます（仮）。「見本」は一覧の見え方を示すための架空の旅人です。</p></div>';
    return { title: '', body: h };
  };
  V.like = function (like) {
    var joined = !guest() && me().likes.indexOf(like) >= 0, cat = C.categoryOf(S.catalog, like);
    var list = C.searchTravelers(S, guest() ? null : S.me, { like: like });
    var h = '<div class="page"><p class="kicker">' + esc(cat) + '</p><h1 class="ttl">' + esc(like) + '</h1><p class="muted">' + C.likeCount(S, like) + '人の旅人がこの好みをページに並べています。</p>' +
      (guest() ? '' : '<button class="btn ' + (joined ? 'line' : '') + ' block" data-act="toggle-like" data-like="' + esc(like) + '">' + (joined ? '自分のページから外す' : I.plus + '自分のページに加える') + '</button>') +
      '<h2 class="sec-title">この好みの旅人</h2>' + (list.length ? '<div class="tlist">' + list.map(trow).join('') + '</div>' : emptyState(I.compass, 'まだ一覧に載っている旅人はいません。')) + '</div>';
    return { title: '好み', back: '#/search', body: h };
  };

  // ログイン
  V.login = function () {
    var h = '<div class="page"><p class="kicker">SIGN IN</p><h1 class="ttl">自分のページへ</h1><p class="muted">ログインすると、カードの公開・ページの編集・ハートやスター・相性を使えます。ログイン後は元の画面に戻ります。</p>' +
      '<button class="btn block" data-act="real-login">Google でログイン <span class="tag real">実接続</span></button>' +
      '<p class="faint">既存のアカウント（Preview の接続先）を使います。' + (REAL.error ? 'この環境ではログインの設定を読めませんでした（' + esc(REAL.error) + '）。' : '') + 'デモでは、ログイン後も「澪」のデータで表示します（サーバー保存は未接続）。</p><hr class="rule">' +
      '<button class="btn line block" data-act="demo-login">デモとしてログイン（澪） <span class="tag mock">模擬</span></button><p class="faint">Preview 専用。この端末の画面の印だけで、サーバーの権限は発行しません。</p></div>';
    return { title: 'ログイン', back: '#/card', body: h };
  };

  // 相性（無料）＋詳細（有料）の入口
  V.compat = function (slug) {
    var who = C.personBySlug(S, slug);
    if (!who) return V.p(slug);
    if (needAuth('#/compat/' + slug)) return null;
    var c = C.freeCompat(S, S.me, who.id);
    if (!c.ok) return { title: '相性', back: '#/p/' + slug, body: '<div class="page">' + emptyState(I.info, errText(c.error)) + '</div>' };
    var m = me();
    var h = '<div class="page"><div class="pair">' + av(m, 'md') + '<span class="pair-line"></span>' + av(who, 'md') + '</div><h1 class="ttl center">' + esc(m.name) + 'さんと' + esc(who.name) + 'さん</h1>';
    if (!c.consent) {
      h += '<div class="notice">' + I.info + '<span>' + (c.missing === 'self' ? 'あなたが' : esc(who.name) + 'さんが') + '相性の利用に同意していないため、診断から相性は作りません。好みの共通点から話題だけをお出しします。</span></div>' +
        '<div class="panel"><div class="point"><span class="ic">' + I.chat + '</span><div><div class="lbl">話しかけるきっかけ</div><p>' + esc(c.starter.text) + '</p><div class="basis">根拠：' + esc(c.starter.basis) + '</div></div></div></div>';
      return { title: '相性', back: '#/p/' + slug, body: h + '</div>' };
    }
    h += '<p class="muted center">一致率のような数値は出しません。根拠と一緒に、話しかけるきっかけを。</p>';
    if (c.likes.length) h += '<div class="chips center-chips">' + c.likes.map(function (l) { return '<span class="chip common">' + esc(l) + '</span>'; }).join('') + '</div>';
    var ic = { '共通点': I.layers, '理由': I.clock, '誘い方': I.chat };
    h += '<div class="panel">' + c.items.map(function (it) {
      return '<div class="point"><span class="ic">' + ic[it.label] + '</span><div><div class="lbl">' + esc(it.label) + (it.kind === 'like' ? '<span class="tag">好みの共通点</span>' : it.kind === 'diagnosis' ? '<span class="tag">公開情報から</span>' : '') + '</div><p>' + esc(it.text) + '</p><div class="basis">根拠：' + esc(it.basis) + '</div></div></div>';
    }).join('') + '</div>';
    h += '<h2 class="sec-title">遊べる時間</h2><div class="panel">' + timeline(m, who) + '</div>';
    var paid = S.purchases.filter(function (x) { return x.buyer === S.me && x.subject === who.id && x.status === 'paid'; })[0];
    var q = C.quote(S, S.me, who.id);
    h += '<div class="premium"><p class="eyebrow-s gold">PREMIUM</p><h3>ふたりの相性をもっと詳しく</h3><p class="faint">購入すると、次の4つが読めます。</p><ul><li>合いやすい場面</li><li>違いが出る場面</li><li>調整のしかた</li><li>そのまま使える誘い文</li></ul>';
    if (paid) h += '<a class="btn block" href="#/report/' + esc(paid.id) + '">購入済み・詳細を開く</a>';
    else h += '<div class="price">' + C.REPORT_PRICE_JPY + '円<small>税込・1回の購入</small></div><p class="faint">' + esc(q.excludes) + '</p><button class="btn block" data-act="buy" data-to="' + esc(who.id) + '">内容と金額を確認する</button>';
    h += '</div><p class="faint">' + esc(C.SUBSCRIPTION.note) + '</p></div>';
    return { title: '相性', back: '#/p/' + slug, body: h };
  };

  // 購入前の確認と、テスト決済（模擬）
  V.checkout = function (pid) {
    var p = S.purchases.filter(function (x) { return x.id === pid && x.buyer === S.me; })[0];
    if (!p) return { title: '購入', back: '#/settings', body: '<div class="page">' + emptyState(I.lock, errText('forbidden')) + '</div>' };
    if (p.status === 'paid') { setTimeout(function () { go('#/report/' + pid); }, 0); return null; }
    var q = C.quote(S, p.buyer, p.subject), sub = person(p.subject);
    var h = '<div class="page"><p class="kicker">CHECKOUT</p><h1 class="ttl">購入内容の確認</h1><div class="panel"><div class="pair">' + av(me(), 'md') + '<span class="pair-line"></span>' + av(sub, 'md') + '</div>' +
      '<dl class="facts"><dt>購入する人</dt><dd>' + esc(q.buyer) + '（あなた）</dd><dt>相手</dt><dd>' + esc(q.subject) + '</dd><dt>内容</dt><dd>' + esc(q.item) + '</dd><dt>お支払い</dt><dd>1回のみ（自動の更新はありません）</dd></dl><hr class="rule">' +
      '<div class="total"><span class="muted">税込総額</span><span class="price">' + q.totalJPY + '円</span></div><p class="faint">' + esc(q.excludes) + '</p></div>';
    if (p.status === 'canceled') return { title: '購入', back: '#/compat/' + sub.slug, body: h + '<div class="notice">' + I.info + '<span>この購入はキャンセルしました。</span></div><a class="btn line block" href="#/compat/' + esc(sub.slug) + '">相性に戻る</a></div>' };
    if (p.paying) return { title: '購入', body: h + '<div class="notice">' + I.clock + '<span>支払いを受け付けました。確定の通知を待っています…</span></div>' + qaPanel(p) + '</div>' };
    return { title: '購入', back: '#/compat/' + sub.slug, body: h + '<div class="notice">' + I.info + '<span>テスト決済の模擬です（Preview 専用）。実際の請求は起きません。<span class="tag mock">模擬</span></span></div>' +
      '<button class="btn block" data-act="pay" data-id="' + esc(p.id) + '">テスト決済で支払う（' + q.totalJPY + '円）</button>' +
      '<button class="btn line block" data-act="cancel" data-id="' + esc(p.id) + '">キャンセルする</button>' + qaPanel(p) + '</div>' };
  };
  function qaPanel(p) {
    return '<details class="qa-panel"><summary>確認用（支払通知の遅延・重複）</summary><div class="row">' +
      '<button class="btn line small" data-act="webhook" data-id="' + esc(p.id) + '" data-evt="evt_' + esc(p.id) + '">通知を届ける</button>' +
      '<button class="btn line small" data-act="webhook" data-id="' + esc(p.id) + '" data-evt="evt_' + esc(p.id) + '">同じ通知をもう一度</button></div>' +
      '<p class="faint">支払いボタンは通知を2秒遅らせて届けます。同じ通知は1回だけ処理します。</p></details>';
  }
  V.report = function (pid) {
    var r = C.readReport(S, S.me, pid);
    if (!r.ok) return { title: '相性の詳細', back: '#/settings', body: '<div class="page"><div class="notice">' + I.lock + '<span>' + esc(errText(r.error)) + '</span></div><a class="btn line block" href="#/settings">設定へ</a></div>' };
    var R = r.report, sub = person(r.purchase.subject);
    var h = '<div class="page"><div class="pair">' + av(me(), 'md') + '<span class="pair-line"></span>' + av(sub, 'md') + '</div><p class="eyebrow-s gold center">PREMIUM</p><h1 class="ttl center">' + esc(R.title) + '</h1><p class="muted center">根拠：' + esc(R.basis) + '</p><div class="panel">' +
      '<div class="report-sec"><p class="eyebrow-s">合いやすい場面</p><p>' + esc(R.good) + '</p></div>' +
      '<div class="report-sec"><p class="eyebrow-s">違いが出る場面</p><p>' + esc(R.differ) + '</p></div>' +
      '<div class="report-sec"><p class="eyebrow-s">調整のしかた</p><p>' + esc(R.adjust) + '</p></div>' +
      '<div class="report-sec"><p class="eyebrow-s">誘い文</p><div class="qa"><p>' + esc(R.invite) + '</p></div><button class="btn line small" data-act="copy-text" data-text="' + esc(R.invite) + '">文をコピー</button></div></div>' +
      '<p class="faint">購入した人だけが読めます。設定の「購入した相性」からいつでも開き直せます。</p><a class="btn line block" href="#/settings">閉じる</a></div>';
    return { title: '相性の詳細', back: '#/settings', body: h };
  };

  // 初めてのマルチへの招待
  V.invite = function (slug) {
    var who = C.personBySlug(S, slug);
    if (guest() || !who || !C.isMutual(S, S.me, who.id)) return { title: '招待', back: '#/p/' + slug, body: '<div class="page">' + emptyState(I.lock, errText('not_mutual')) + '</div>' };
    var games = (S.catalog['ゲーム'] || []).concat(['デイリー', '秘境・素材集め', 'イベント']);
    var ov = C.hoursOverlap(me().hours, who.hours);
    var h = '<div class="page"><div class="pair">' + av(me(), 'md') + '<span class="pair-line"></span>' + av(who, 'md') + '</div><h1 class="ttl center">' + esc(who.name) + 'さんを初めてのマルチに</h1>' +
      '<form class="panel" id="inviteForm"><label class="field"><span>目的</span><select name="purpose">' + games.map(function (g) { return '<option' + (who.likes.indexOf(g) >= 0 && me().likes.indexOf(g) >= 0 ? ' selected' : '') + '>' + esc(g) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>時間帯 <em>' + (ov ? '二人が遊べる：' + esc(ov) : '') + '</em></span><input name="slot" maxlength="30" value="' + esc(ov ? '週末 ' + ov.split('〜')[0] : '週末 21:00') + '"></label>' +
      '<label class="field"><span>VC <em>' + esc(who.name) + 'さん：' + esc(who.vc) + '</em></span><select name="vc"><option' + (/なし/.test(who.vc) ? ' selected' : '') + '>VCなし</option><option>VCあり</option><option>どちらでも</option></select></label>' +
      '<button class="btn block" type="submit">' + I.mail + '招待を送る</button><p class="faint">デモの操作です。実際のメッセージや通知は送られません。</p></form></div>';
    return { title: '招待', back: '#/p/' + slug, body: h };
  };

  // ④ つながり（旅の仲間・届いたスター・ハート・招待）
  V.connect = function (tab) {
    if (tab) UI.conn = tab;
    if (guest()) return { title: '', body: '<div class="page"><p class="kicker">CONNECTIONS</p><h1 class="ttl">つながり</h1><p class="muted">スターを送り合った旅人が「旅の仲間」として並びます。ハート・スター・招待もここで確かめられます。</p>' + emptyState(I.users, 'まだ旅の仲間はいません。') + '<a class="btn line block" href="#/login">ログインする</a></div>' };
    var ib = C.inbox(S, S.me);
    var newStars = ib.starsReceived.filter(function (x) { return !starSent(S.me, x.from); }).length;
    var newInv = ib.invitesReceived.filter(function (i) { return !i.reply; }).length;
    var tabs = [['friends', '旅の仲間', ''], ['stars', '届いたスター', newStars], ['hearts', 'ハート', ''], ['invites', '招待', newInv]];
    var h = '<div class="page"><h1 class="ttl">つながり</h1><div class="tabs line" role="tablist">' + tabs.map(function (t) { return '<button role="tab" data-conn="' + t[0] + '" aria-selected="' + (UI.conn === t[0]) + '">' + t[1] + (t[2] ? '<span class="n">' + t[2] + '</span>' : '') + '</button>'; }).join('') + '</div>';
    if (UI.conn === 'friends') {
      h += ib.connections.length ? '<div class="flist">' + ib.connections.map(function (id) { return friendRow(id); }).join('') + '</div><p class="faint">仲間のページから、初めてのマルチへの招待や、見せる情報を選べます。</p>' : emptyState(I.users, 'スターを送り合うと、旅の仲間としてここに並びます。');
    } else if (UI.conn === 'stars') {
      h += ib.starsReceived.length ? '<div class="flist">' + ib.starsReceived.map(function (x) {
        var replied = starSent(S.me, x.from);
        return friendRow(x.from, 'スターが届きました', replied ? '<span class="tag">仲間</span>' : '<button class="btn line small" data-act="star" data-to="' + esc(x.from) + '">' + I.star + '返す（無料）</button>');
      }).join('') + '</div><p class="faint">届いたスターへの返信は無料です。送り合うと旅の仲間になります。</p>' : emptyState(I.star, 'まだスターは届いていません。');
    } else if (UI.conn === 'hearts') {
      var got = ib.hearts, sent = S.hearts.filter(function (x) { return x.from === S.me; });
      h += '<div class="seg2"><button data-hearts="received" aria-pressed="' + (UI.hearts === 'received') + '">届いた</button><button data-hearts="sent" aria-pressed="' + (UI.hearts === 'sent') + '">送った</button></div>';
      if (UI.hearts === 'received') h += got.length ? '<div class="flist">' + got.map(function (x) { return friendRow(x.from, 'ハートが届きました', heartSent(x.from) ? '<span class="tag">返しました</span>' : '<button class="btn line small" data-act="heart" data-to="' + esc(x.from) + '">' + I.heart + '返す</button>'); }).join('') + '</div>' : emptyState(I.heart, 'まだハートは届いていません。');
      else h += sent.length ? '<div class="flist">' + sent.map(function (x) { return friendRow(x.to, 'ハートを送りました', ''); }).join('') + '</div>' : emptyState(I.heart, 'まだ送っていません。');
      h += '<p class="faint">ハートは気軽な関心です。1日' + S.heartDailyLimit + '回まで（今日はあと ' + heartsLeft() + ' 回）。</p>';
    } else {
      var inv = ib.invitesReceived.map(function (i) { return { i: i, inbound: true }; }).concat(ib.invitesSent.map(function (i) { return { i: i, inbound: false }; }));
      h += inv.length ? '<div class="flist">' + inv.map(function (x) {
        var i = x.i, other = person(x.inbound ? i.from : i.to);
        var status = i.reply ? '<span class="tag">' + esc(C.INVITE_REPLIES[i.reply]) + '</span>' : '<span class="tag">返答待ち</span>';
        var acts = x.inbound && !i.reply ? '<div class="row wrap">' + Object.keys(C.INVITE_REPLIES).map(function (k) { return '<button class="btn ' + (k === 'join' ? '' : 'line') + ' small" data-act="reply" data-id="' + esc(i.id) + '" data-reply="' + k + '">' + esc(C.INVITE_REPLIES[k]) + '</button>'; }).join('') + '</div>' : '';
        return '<div class="frow tall"' + pac(other) + '>' + av(other) + '<span class="t"><b>' + esc(other.name) + (x.inbound ? 'さんから' : 'さんへ') + ' ' + status + '</b><span class="msg">' + esc(i.message) + '</span>' + acts + '</span></div>';
      }).join('') + '</div><p class="faint">招待はデモの操作で、実際の連絡にはつながりません。</p>' : emptyState(I.mail, '旅の仲間を、初めてのマルチに招待できます。');
    }
    return { title: '', body: h + '<p class="faint">スター残高 ' + (S.stars[S.me] | 0) + '（新しく送る時に1つ。返信は無料）</p></div>' };
  };
  // 相互開示（相手ごと・項目ごと）
  V.grants = function (slug) {
    var who = C.personBySlug(S, slug);
    if (guest() || !who || !C.isMutual(S, S.me, who.id)) return { title: '見せる情報', back: '#/connect/friends', body: '<div class="page">' + emptyState(I.lock, errText('not_mutual')) + '</div>' };
    var given = S.grants.filter(function (g) { return g.owner === S.me && g.viewer === who.id; }).map(function (g) { return g.field; });
    var h = '<div class="page"><div class="pair">' + av(me(), 'md') + '<span class="pair-line"></span>' + av(who, 'md') + '</div><h1 class="ttl center">' + esc(who.name) + 'さんにだけ見せる情報</h1><p class="muted center">項目ごとに選べます。いつでも取り消せます。</p><div class="panel">' +
      Object.keys(C.DISCLOSE_FIELDS).map(function (f) {
        var v = me()[f];
        return '<div class="setting"><span class="t"><b>' + esc(C.DISCLOSE_FIELDS[f]) + '</b><span>' + (v ? esc(v) : '未入力') + '</span></span>' + toggle('g_' + f, given.indexOf(f) >= 0, ' data-grant="' + esc(f) + '" data-to="' + esc(who.id) + '"' + (v ? '' : ' disabled')) + '</div>';
      }).join('') + '</div><p class="faint">購入やつながりだけでは表示されません。ここで許可した相手にだけ表示されます。</p></div>';
    return { title: '見せる情報', back: '#/p/' + slug, body: h };
  };

  // 設定（歯車）
  V.settings = function () {
    var h = '<div class="page"><h1 class="ttl">設定</h1>';
    if (guest()) {
      h += '<div class="panel"><div class="setting"><span class="t"><b>アカウント</b><span>未登録</span></span><a class="btn line small" href="#/login">ログイン</a></div></div>';
    } else {
      var m = me(), ib = C.inbox(S, S.me);
      h += '<h2 class="sec-title">アカウント</h2><div class="panel"><div class="setting"><span class="t"><b>' + esc(m.name) + '（@' + esc(m.handle) + '）</b><span>' + authLabel() + '</span></span></div>' +
        '<div class="setting"><span class="t"><b>ログイン方法</b><span>ほかの方法も連携しておくと、次からどの方法でログインしても、この記録を見られます。</span></span></div>' +
        '<div class="setting"><span class="t"><b>Google</b></span><span class="ok-mark">✓ 連携済み</span></div>' +
        '<div class="setting"><span class="t"><b>X</b></span><button class="btn line small" data-act="link-x">X を連携する</button></div>' +
        '<div class="setting"><span class="t"><b>ログアウト</b><span>デモでは「はじめて訪れた人」に戻ります</span></span><button class="btn line small" data-act="logout">ログアウト</button></div></div>';
      h += '<h2 class="sec-title">保存している画像</h2>' + storageMeter(m);
      h += '<h2 class="sec-title">公開の設定</h2><form class="panel" id="flagsForm">' +
        [['published', 'URL で公開する', publicHost(m) + ' を誰でも見られます'], ['listed', '「旅人を探す」に載せる', 'URL の公開とは別に選べます'], ['compatibilityConsent', '相性の利用に同意する', '同意した人どうしだけ、診断から相性を作ります'], ['agePublic', '年齢をページに出す', '初期設定は出さない。旅の仲間ごとに見せることもできます'], ['genderPublic', '性別をページに出す', '初期設定は出さない']]
          .map(function (r) { return '<div class="setting"><span class="t"><b>' + r[1] + '</b><span>' + esc(r[2]) + '</span></span>' + toggle(r[0], m[r[0]]) + '</div>'; }).join('') + '</form>';
      h += '<h2 class="sec-title">購入した相性</h2>' + (ib.purchases.length ? '<div class="flist">' + ib.purchases.map(function (p) {
        var o = person(p.subject);
        return '<div class="frow"' + pac(o) + '>' + av(o) + '<span class="t"><b>' + esc(o.name) + 'さんとの相性</b><span>' + p.amountJPY + '円・' + ({ paid: '購入済み', pending: '確定待ち', canceled: 'キャンセル' })[p.status] + '</span></span><span class="end">' +
          (p.status === 'paid' ? '<a class="btn line small" href="#/report/' + esc(p.id) + '">もう一度読む</a>' : p.status === 'pending' ? '<a class="btn line small" href="#/checkout/' + esc(p.id) + '">手続きへ</a>' : '') + '</span></div>';
      }).join('') + '</div>' : '<p class="faint">まだありません。相手のページの「相性を見る」から購入できます。</p>');
      h += '<h2 class="sec-title">スター・ハート</h2><dl class="facts"><dt>スター残高</dt><dd>' + (S.stars[S.me] | 0) + '（新しく送る時に1つ。返信は無料）</dd><dt>今日のハート</dt><dd>あと ' + heartsLeft() + ' 回（1日' + S.heartDailyLimit + '回）</dd><dt>月額案</dt><dd>' + esc(C.SUBSCRIPTION.note) + '</dd></dl>';
    }
    h += '<h2 class="sec-title">デモの操作</h2><p class="faint">役割の切替と初期化（この端末だけ）。</p>' + demoRoles() + '<button class="btn line block" data-act="reset">この端末のデモを初期化</button></div>';
    return { title: '設定', back: '#/me', body: h };
  };

  // ---------- 描画・ルーティング ----------
  function route() {
    var m = /^#\/([a-z]+)(?:\/(.*))?$/.exec(location.hash || '');
    var dflt = guest() ? 'card' : 'me';
    var name = m ? m[1] : dflt, arg = m && m[2] ? decodeURIComponent(m[2]) : '';
    return { name: V[name] ? name : dflt, arg: arg };
  }
  var TAB_OF = { card: 'card', published: 'card', me: 'me', settings: 'me', profile: 'me', records: 'me', reports: 'me', report: 'me', checkout: 'me', p: 'search', search: 'search', like: 'search', compat: 'search', connect: 'connect', invite: 'connect', grants: 'connect', login: '' };
  function render() {
    if (!S) return;
    var r = route();
    if (r.name !== 'profile') { UI.previewAs = ''; UI.edit = false; }
    var out = V[r.name](r.arg);
    if (!out) return;
    var unread = 0;
    if (!guest()) { var ib = C.inbox(S, S.me); unread = ib.starsReceived.filter(function (x) { return !starSent(S.me, x.from); }).length + ib.invitesReceived.filter(function (i) { return !i.reply; }).length; }
    document.documentElement.style.setProperty('--ac', out.accent || (guest() ? '#9fb4c2' : accentOf(me())));
    var tab = TAB_OF[r.name];
    var bar = '<header class="appbar">' + (out.back ? '<a class="icon-btn" href="' + esc(out.back) + '" aria-label="戻る">' + I.back + '</a><span class="title">' + esc(out.title) + '</span>' :
      '<a class="brand" href="#/' + (guest() ? 'card' : 'me') + '">星縁</a><button class="demo-tag" data-act="demo-menu" aria-label="デモの操作">DEMO・' + esc(guest() ? 'はじめての人' : me().name) + '</button><span class="sp"></span>') +
      '<a class="icon-btn" href="#/connect/' + (unread ? 'stars' : 'friends') + '" aria-label="お知らせ' + (unread ? '（' + unread + '件）' : '') + '">' + I.bell + (unread ? '<span class="pip"></span>' : '') + '</a>' +
      '<a class="icon-btn" href="#/settings" aria-label="設定">' + I.gear + '</a></header>';
    var nav = '<nav class="tabbar" aria-label="メニュー"><div class="in">' +
      [['me', 'マイページ', I.user], ['card', '旅人カード', I.card], ['search', '旅人を探す', I.compass], ['connect', 'つながり', I.users]].map(function (t) {
        return '<a href="#/' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '"' + (tab === t[0] ? ' aria-current="page"' : '') + '>' + t[2] + '<span>' + t[1] + '</span></a>';
      }).join('') + '</div></nav>';
    root.innerHTML = '<div class="shell">' + bar + out.body + '</div>' + nav;
    if (!render.keep) window.scrollTo(0, 0);
    render.keep = false;
    paintSheet();
  }
  function rerenderKeep() { var y = window.scrollY; render.keep = true; render(); window.scrollTo(0, y); }
  window.addEventListener('scroll', function () { var a = document.querySelector('.appbar'); if (a) a.classList.toggle('scrolled', window.scrollY > 4); }, { passive: true });

  // ---------- 操作 ----------
  function becameFriends(id) {
    var o = person(id);
    openSheet('<div class="calm"><div class="pair">' + av(me(), 'md') + '<span class="pair-line lit"></span>' + av(o, 'md') + '</div><p class="kicker">TRAVEL COMPANION</p><h2 class="sheet-t center">旅の仲間になりました</h2><p class="muted center">' + esc(o.name) + 'さんとスターを送り合いました。都合が合えば、初めてのマルチに招待してみましょう。</p></div>' +
      '<a class="btn block" href="#/invite/' + esc(o.slug) + '">' + I.gamepad + '初めてのマルチに招待</a><button class="btn line block" data-act="close-sheet">あとで</button>');
  }
  function act(el) {
    var a = el.getAttribute('data-act'), to = el.getAttribute('data-to'), id = el.getAttribute('data-id');
    var r;
    if (a === 'close-sheet') { closeSheet(); return; }
    if (a === 'demo-menu') { demoMenu(); return; }
    if (a === 'maker') { toast('カードの作成画面は Preview 版（/traveler）で開けます。'); return; }
    if (a === 'reset') {
      if (!confirm('この端末のデモを初期状態に戻します（他の人には影響しません）。')) return;
      try { localStorage.removeItem(STORE_KEY); } catch (e) { /* 続ける */ }
      S = fresh(); save(); UI.edit = false; toast('初期化しました'); go('#/card'); return;
    }
    if (a === 'heart') {
      if (needAuth(location.hash)) return;
      r = commit(function (s) { return C.sendHeart(s, s.me, to); });
      toast(r.ok ? (r.duplicate ? '今日は送り済みです' : 'ハートを送りました') : errText(r.error));
    } else if (a === 'star') {
      if (needAuth(location.hash)) return;
      var op = opId(); r = commit(function (s) { return C.sendStar(s, s.me, to, op); });
      if (r.ok && r.mutual && !r.duplicate) { rerenderKeep(); becameFriends(to); return; }
      toast(r.ok ? (r.duplicate ? '送り済みです' : r.reply ? 'スターを返しました（無料）' : 'スターを送りました') : errText(r.error));
    } else if (a === 'toggle-like') {
      if (needAuth(location.hash)) return;
      r = commit(function (s) { return C.toggleLike(s, s.me, el.getAttribute('data-like')); });
      toast(r.ok ? (r.joined ? '自分のページに加えました' : '自分のページから外しました') : errText(r.error));
    } else if (a === 'buy') {
      var op2 = opId(); r = commit(function (s) { return C.startPurchase(s, s.me, to, op2); });
      if (!r.ok) toast(errText(r.error));
      else if (r.already) { toast('購入済みです'); go('#/report/' + r.purchase.id); return; }
      else if (r.purchase) { go('#/checkout/' + r.purchase.id); return; }
    } else if (a === 'pay') {
      el.disabled = true;
      commit(function (s) { var p = s.purchases.filter(function (x) { return x.id === id; })[0]; if (p) p.paying = true; return { state: s }; });
      render();
      setTimeout(function () { deliver(id, 'evt_' + id); }, 2000); // 支払通知（模擬）：少し遅れて届く
      return;
    } else if (a === 'webhook') { deliver(id, el.getAttribute('data-evt')); return; }
    else if (a === 'cancel') { r = commit(function (s) { return C.cancelPurchase(s, id, s.me); }); toast(r.ok ? 'キャンセルしました' : errText(r.error)); }
    else if (a === 'reply') { r = commit(function (s) { return C.replyInvite(s, s.me, id, el.getAttribute('data-reply')); }); toast(r.ok ? '返答しました' : errText(r.error)); }
    else if (a === 'real-login') { realLogin(); return; }
    else if (a === 'demo-login') { commit(function (s) { s.guest = false; s.me = 'B'; s.auth = s.auth || {}; s.auth.B = 'demo'; return { state: s }; }); toast('澪さんとしてログインしました（模擬）'); afterAuth(); return; }
    else if (a === 'rediag') { toast('診断は Preview 版のトップから受けられます。'); return; }
    else if (a === 'open-insight') { toast('既存の解析レポート画面で開きます（デモでは見本）'); return; }
    else if (a === 'link-x') { toast('X の連携は既存のログイン設定を使います（デモでは操作のみ）'); return; }
    else if (a === 'logout') { commit(function (s) { s.guest = true; return { state: s }; }); if (REAL.client && REAL.user) { REAL.client.auth.signOut(); REAL.user = null; } toast('ログアウトしました'); go('#/card'); return; }
    else if (a === 'gal-del') { var gf = document.getElementById('secForm'); UI.draft = readSec(gf).gallery; UI.draft.splice(+el.getAttribute('data-i'), 1); secEditor('gallery'); return; }
    else if (a === 'demo-link') { toast('デモのリンクです（外部には移動しません）'); return; }
    else if (a === 'compat-hint') { toast('相手のページの「相性を見る」から開けます'); return; }
    else if (a === 'edit-mode') { UI.edit = !UI.edit; UI.previewAs = ''; rerenderKeep(); return; }
    else if (a === 'preview-cycle') { UI.edit = false; UI.previewAs = !UI.previewAs ? 'public' : UI.previewAs === 'public' ? 'connected' : ''; toast(UI.previewAs === 'public' ? '他の人からの見え方' : UI.previewAs === 'connected' ? '旅の仲間からの見え方' : '自分の表示に戻しました'); rerenderKeep(); return; }
    else if (a === 'sec-edit') { UI.draft = null; secEditor(el.getAttribute('data-sec')); return; }
    else if (a === 'add-sec') { addSecSheet(); return; }
    else if (a === 'row-add' || a === 'row-del') {
      var f = document.getElementById('secForm'), sec = f.getAttribute('data-sec'), cur = readSec(f)[sec];
      if (a === 'row-add') cur.push(sec === 'works' ? { kind: 'other', title: '', note: '' } : { kind: 'x', label: '', handle: '' });
      else cur.splice(+el.getAttribute('data-i'), 1);
      UI.draft = cur; secEditor(sec); return;
    }
    else if (/^block-/.test(a)) { moveBlock(a, +el.getAttribute('data-i')); return; }
    else if (a === 'share') {
      var sp = C.personBySlug(S, el.getAttribute('data-slug'));
      if (sp && sp.id === S.me && !guest()) { go('#/published'); return; }
      copyText(publicUrl(sp), 'ページの URL をコピーしました'); return;
    }
    else if (a === 'x') { window.open('https://x.com/intent/post?text=' + encodeURIComponent(document.getElementById('postText').value) + '&url=' + encodeURIComponent(publicUrl(me())), '_blank', 'noopener'); return; }
    else if (a === 'copy') { copyText(publicUrl(me()), 'URL をコピーしました'); return; }
    else if (a === 'copy-text') { copyText(el.getAttribute('data-text'), 'コピーしました'); return; }
    else if (a === 'png') { savePng(me()); return; }
    rerenderKeep();
  }
  function moveBlock(a, i) {
    var blocks = me().blocks.map(function (b) { return { id: b.id, show: b.show }; });
    var j = a === 'block-up' ? i - 1 : a === 'block-down' ? i + 1 : i;
    if (a === 'block-up' || a === 'block-down') {
      // 隠しているセクションは飛ばして、見えている隣と入れ替える
      while (j >= 0 && j < blocks.length && !blocks[j].show) j += a === 'block-up' ? -1 : 1;
      if (j < 0 || j >= blocks.length) return;
      var t = blocks[j]; blocks[j] = blocks[i]; blocks[i] = t;
    }
    if (a === 'block-hide') blocks[i].show = false;
    if (a === 'block-show') blocks[i].show = true;
    var r = commit(function (s) { return C.setProfile(s, s.me, s.me, { blocks: blocks }, PROF.options); });
    if (a === 'block-show') { closeSheet(true); toast(PROF.options.blocks[blocks[i].id] + 'を加えました'); }
    else if (a === 'block-hide') toast(PROF.options.blocks[blocks[i].id] + 'を隠しました（セクションを追加から戻せます）');
    if (r.ok) rerenderKeep();
  }
  function copyText(t, msg) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast(msg); }, function () { prompt('コピーしてください', t); }); }
  function deliver(pid, evt) {
    var p = S.purchases.filter(function (x) { return x.id === pid; })[0];
    var r = commit(function (s) { return C.confirmPayment(s, pid, evt, p ? p.amountJPY : 0); });
    if (r.ok && !r.duplicate && location.hash === '#/checkout/' + pid) { toast('支払いが確定しました'); go('#/report/' + pid); return; }
    toast(r.duplicate ? '同じ通知は処理済みです' : r.ok ? '確定しました' : errText(r.error));
    render();
  }
  function savePng(m) {
    var img = new Image();
    img.onload = function () {
      var c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      c.getContext('2d').drawImage(img, 0, 0);
      c.toBlob(function (b) { var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'tabibito-' + m.slug + '-v' + m.publicVersion + '.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000); }, 'image/png');
    };
    img.src = cardSrc(m);
  }
  document.addEventListener('click', function (e) {
    var t = e.target;
    var role = t.closest('[data-role]');
    if (role) {
      var k = role.getAttribute('data-role');
      commit(function (s) { if (k === 'G') { s.guest = true; } else { s.guest = false; s.me = k; s.auth = s.auth || {}; s.auth[k] = 'demo'; } return { state: s }; });
      UI.edit = false; closeSheet(true); toast(k === 'G' ? 'はじめて訪れた人として見ます' : me().name + 'さんとして操作します'); go(k === 'G' ? '#/card' : location.hash || '#/me'); return;
    }
    var sm = t.closest('[data-smode]'); if (sm) { UI.s.mode = sm.getAttribute('data-smode'); rerenderKeep(); return; }
    var cat = t.closest('[data-cat]'); if (cat) { UI.s.cat = cat.getAttribute('data-cat'); rerenderKeep(); return; }
    var ek = t.closest('[data-elkind]'); if (ek) { UI.s.elKind = ek.getAttribute('data-elkind'); rerenderKeep(); return; }
    var el = t.closest('[data-el]'); if (el) { var v = el.getAttribute('data-el'); UI.s.el = UI.s.el === v ? '' : v; rerenderKeep(); return; }
    var te = t.closest('[data-typeel]'); if (te) { UI.s.typeEl = te.getAttribute('data-typeel'); UI.s.type = ''; rerenderKeep(); return; }
    var ty = t.closest('[data-type]'); if (ty) { var tv = ty.getAttribute('data-type'); UI.s.type = UI.s.type === tv ? '' : tv; rerenderKeep(); return; }
    var fl = t.closest('[data-filter]');
    if (fl) { var fk = fl.getAttribute('data-filter'), fi = UI.s.filters.indexOf(fk); if (fi >= 0) UI.s.filters.splice(fi, 1); else UI.s.filters.push(fk); rerenderKeep(); return; }
    var cn = t.closest('[data-conn]'); if (cn) { go('#/connect/' + cn.getAttribute('data-conn')); return; }
    var hs = t.closest('[data-hearts]'); if (hs) { UI.hearts = hs.getAttribute('data-hearts'); rerenderKeep(); return; }
    var mu = t.closest('[data-multi]'); if (mu) { mu.setAttribute('aria-pressed', mu.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); return; }
    var a = t.closest('[data-act]');
    if (a) { e.preventDefault(); act(a); return; }
    var au = t.closest('a[data-auth]');
    if (au && !authed()) { e.preventDefault(); needAuth(au.getAttribute('href')); }
  });
  document.addEventListener('change', function (e) {
    var up = e.target.closest('[data-upload]');
    if (up && up.files && up.files[0]) {
      var gf = document.getElementById('secForm'); var cur = readSec(gf).gallery;
      toast('画像を縮めています…');
      compressImage(up.files[0], C.LIMITS.galleryImageKB, function (err, d) {
        if (err) { toast(err === 'decode' ? '画像を読めませんでした。' : '150KB 以下に縮められませんでした。'); return; }
        cur.push({ src: d, caption: '' }); UI.draft = cur; secEditor('gallery'); toast(Math.round(C.dataUriBytes(d) / 1024) + 'KB に縮めました。保存すると反映されます。');
      });
      return;
    }
    var g = e.target.closest('[data-grant]');
    if (g) {
      var f = g.getAttribute('data-grant'), to = g.getAttribute('data-to');
      var r = commit(function (s) { return g.checked ? C.grant(s, s.me, to, f) : C.revoke(s, s.me, to, f); });
      toast(r.ok ? (g.checked ? person(to).name + 'さんにだけ表示します' : '表示を取り消しました') : errText(r.error));
      return;
    }
    var ff = e.target.closest('#flagsForm');
    if (ff) {
      var flags = {}; flags[e.target.name] = e.target.checked;
      var was = me().published;
      var r2 = commit(function (s) { return C.setOwnerFlags(s, s.me, s.me, flags); });
      toast(r2.ok ? '保存しました' : errText(r2.error));
      if (r2.ok && flags.published && !was) { go('#/published'); return; }
      rerenderKeep();
    }
  });
  document.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target;
    if (f.id === 'inviteForm') {
      var fd = {}; Array.prototype.forEach.call(f.elements, function (el) { if (el.name) fd[el.name] = el.value; });
      var who = C.personBySlug(S, route().arg), op = opId();
      var r = commit(function (s) { return C.sendInvite(s, s.me, who.id, fd, op); });
      toast(r.ok ? '招待を送りました' : errText(r.error));
      if (r.ok) { UI.conn = 'invites'; go('#/connect/invites'); }
    } else if (f.id === 'secForm') {
      var p = readSec(f);
      var r2 = commit(function (s) {
        var x = C.setProfile(s, s.me, s.me, p, PROF.options);
        return x.ok && p._featured ? C.setOwnerFlags(x.state, s.me, s.me, { featured: p._featured, reason: p._reason }) : x;
      });
      toast(r2.ok ? '保存しました' : errText(r2.error));
      if (r2.ok) { closeSheet(true); rerenderKeep(); }
    }
  });
  window.addEventListener('hashchange', function () { closeSheet(true); render(); });

  // ---------- 起動 ----------
  root.innerHTML = '<div class="skeleton"></div><div class="skeleton" style="height:120px"></div>';
  var data = window.__SEIEN_DEMO__ ? Promise.resolve([window.__SEIEN_DEMO__, window.__SEIEN_PROFILES__]) :
    Promise.all([fetch('/assets/seien/demo.json').then(function (r) { return r.json(); }), fetch('/assets/seien/profiles.json').then(function (r) { return r.json(); })]);
  data.then(function (d) {
    DEMO = d[0]; PROF = d[1]; S = load(); save();
    if (!location.hash) { var start = root.getAttribute('data-start'); if (start) history.replaceState(null, '', '#/p/' + start); }
    render(); initReal();
  }).catch(function () { root.innerHTML = '<div class="closed">読み込めませんでした。通信を確かめて、もう一度開いてください。</div>'; });
})();

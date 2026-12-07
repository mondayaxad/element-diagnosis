// js/seien-app.js — 星縁（仮）の画面（Preview 限定）。処理の判断はすべて js/seien-core.js（SeienCore）。
//   ・公開プロフィールは「自分のリンク集＋人柄のページ」（lit.link 型のブロック構成）、さがす・好みカード・いいかも・足あと・つながりは
//     出会いの道具（with 型）。どちらも同じプロフィール項目（assets/seien/profiles.json の仮項目）から作る。
//   ・状態はこの端末の localStorage。役割の切替（デモの3人）と初期化は「デモ」メニューから。初期化は他の人に影響しない。
//   ・ログインは実アカウント（既存の Supabase・Preview の接続先）かデモの模擬。模擬はこの画面の印だけで、サーバーの権限は発行しない。
//   ・決済はテスト決済の模擬、誘い・スター・リンクは実際の連絡や外部への移動につながらない。画面に「模擬」「デモ」と出す。
(function () {
  'use strict';
  var C = window.SeienCore;
  var PRODUCTION_HOST = 'element-diagnosis-five.vercel.app';
  var root = document.getElementById('app');
  if (!root) return;
  if (location.hostname === PRODUCTION_HOST) { root.innerHTML = '<div class="closed">ただいま準備中です。</div>'; return; }

  var STORE_KEY = 'seien_demo_v2';
  var NEXT_KEY = 'seien_next';
  var DEMO = null, PROF = null, S = null;
  var REAL = { client: null, user: null, ready: false, error: '' };
  var UI = { disc: [], likeCat: 'ゲーム', conn: 'received', sheet: null };
  var EL_KEY = { '風': 'anemo', '氷': 'cryo', '雷': 'electro', '炎': 'pyro', '水': 'hydro', '草': 'dendro', '岩': 'geo' };
  var CAT_COLOR = { '心理': '#b48ae0', 'グルメ': '#e8846a', '価値観': '#d8b06a', 'お酒': '#e48aa0', '生活': '#8fc46a', 'ゲーム': '#7fc4b0' };
  var LINK_ABBR = { x: 'X', youtube: 'YT', twitch: 'TV', hoyolab: 'HL', instagram: 'IG', blog: 'Blog', other: 'Link' };
  var FIELD_LABEL = { server: 'サーバー', ar: '冒険ランク', worldLevel: '世界ランク', since: 'プレイ歴', weekday: '平日の時間', holiday: '休日の時間', diagnosis: '診断の紹介', links: 'リンク', gallery: 'ギャラリー' };

  // ---------- アイコン（線画。外部の画像に頼らない） ----------
  function svg(d, extra) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || '') + '>' + d + '</svg>'; }
  var I = {
    search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
    cards: svg('<rect x="3" y="4" width="8" height="7" rx="2"/><rect x="13" y="4" width="8" height="7" rx="2"/><rect x="3" y="13" width="8" height="7" rx="2"/><rect x="13" y="13" width="8" height="7" rx="2"/>'),
    heart: svg('<path d="M12 20s-7-4.4-9.2-9A5 5 0 0 1 12 6a5 5 0 0 1 9.2 5c-2.2 4.6-9.2 9-9.2 9z"/>'),
    heartF: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 20s-7-4.4-9.2-9A5 5 0 0 1 12 6a5 5 0 0 1 9.2 5c-2.2 4.6-9.2 9-9.2 9z"/></svg>',
    star: svg('<path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>'),
    starF: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/></svg>',
    user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
    link: svg('<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>'),
    share: svg('<path d="M12 3v13"/><path d="m7 8 5-5 5 5"/><path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>'),
    back: svg('<path d="m15 18-6-6 6-6"/>'),
    chev: svg('<path d="m9 6 6 6-6 6"/>'),
    lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
    clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    chat: svg('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'),
    spark: svg('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>'),
    foot: svg('<path d="M8 14c-2 0-3-2-3-5s1-5 3-5 3 2 3 5-1 5-3 5zM16 20c-2 0-3-2-3-5s1-5 3-5 3 2 3 5-1 5-3 5z"/>'),
    edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m14 6 4 4"/>'),
    eye: svg('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    eyeOff: svg('<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.1 6.1A17 17 0 0 0 2 12s3.6 7 10 7a9.8 9.8 0 0 0 4.3-1"/>'),
    up: svg('<path d="m6 15 6-6 6 6"/>'),
    down: svg('<path d="m6 9 6 6 6-6"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
    info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'),
    gamepad: svg('<rect x="2" y="7" width="20" height="10" rx="5"/><path d="M7 10v4M5 12h4M15 11h.01M18 13h.01"/>'),
    mail: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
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
  function person(id) { return S.people[id]; }
  function me() { return S.people[S.me]; }
  function keyOf(p) { return p.elementKey || EL_KEY[p.element] || 'anemo'; }
  function accentOf(p) { return p.accent || '#7fc4b0'; }
  function pac(p) { return ' style="--pac:' + esc(accentOf(p)) + '"'; }
  function av(p, cls) { return '<span class="av' + (cls ? ' ' + cls : '') + '"' + pac(p) + '><img src="/assets/traveler/icons/' + esc(keyOf(p)) + '.webp" alt=""></span>'; }
  function cardSrc(p) { return '/assets/seien/card-' + p.slug + '.jpg?v=' + p.publicVersion; }
  function publicUrl(p) { return location.origin + '/t/' + p.slug; }
  function go(hash) { closeSheet(true); if (location.hash === hash) render(); else location.hash = hash; }
  function profileOf(id) { return C.publicProfile(S, id, S.me); }
  var ERR = {
    no_stars: 'スターの残高がありません。届いたスターへの返信は無料です。', limit: '今日のいいかもは使い切りました（1日10回）。', not_mutual: 'つながってから使えます。',
    consent: '相性の利用に同意していない人がいるため、相性は作りません。', forbidden: 'この操作はできません。', unpublished: '公開が停止されています。',
    pending: '支払いの確定を待っています。', withdrawn: '相手が公開を停止したか、相性の利用への同意を取り消したため、本文を表示できません。',
    canceled: 'この購入はキャンセルされました。', input: '目的と時間帯を入れてください。', not_found: '見つかりません。', amount_mismatch: '金額が一致しません。',
    featured: '代表の好みは外せません。先に代表を変えてください。',
  };
  function errText(e) { return ERR[e] || '操作できませんでした。'; }
  function heartSent(to) { return S.hearts.some(function (x) { return x.from === S.me && x.to === to && x.day === C.today(); }); }
  function starSent(from, to) { return S.starTransfers.some(function (x) { return x.from === from && x.to === to; }); }
  function heartsLeft() { return S.heartDailyLimit - S.hearts.filter(function (x) { return x.from === S.me && x.day === C.today(); }).length; }

  // ---------- 保存（この端末だけ） ----------
  function fresh() { return C.initialState(DEMO, { sessionId: sid(), me: 'B', profiles: PROF }); }
  function load() {
    try { var raw = localStorage.getItem(STORE_KEY); if (raw) { var s = JSON.parse(raw); if (s && s.v === 1 && s.people && s.visits) return s; } } catch (e) { /* 読めなければ初期化 */ }
    return fresh();
  }
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* 保存できなくても画面は続ける */ } }
  // 複数タブで同時に操作しても重ならないよう、最新の状態を読み直してから1つの操作を当てる
  function commit(fn) { S = load(); var r = fn(S); if (r && r.state) { S = r.state; save(); } return r || {}; }
  window.addEventListener('storage', function (e) { if (e.key === STORE_KEY) { S = load(); render(); } });

  // ---------- ログイン ----------
  function authed() { return !!(REAL.user || (S.auth && S.auth[S.me] === 'demo')); }
  function authLabel() {
    if (REAL.user) return '実アカウントでログイン中 <span class="tag real">実接続</span>';
    if (S.auth && S.auth[S.me] === 'demo') return 'デモのログイン中 <span class="tag mock">模擬</span>';
    return '未ログイン';
  }
  function needAuth(nextHash) {
    if (authed()) return false;
    try { sessionStorage.setItem(NEXT_KEY, nextHash); } catch (e) { /* 戻り先を残せなくても続ける */ }
    go('#/login');
    return true;
  }
  function afterAuth() {
    var n = ''; try { n = sessionStorage.getItem(NEXT_KEY) || ''; sessionStorage.removeItem(NEXT_KEY); } catch (e) { n = ''; }
    go(/^#\/[\w\/%\-.]*$/.test(n) ? n : '#/discover');
  }
  function initReal() {
    var cfg = window.__ED_PUBLIC_CONFIG__;
    if (!cfg || !window.supabase || typeof window.supabase.createClient !== 'function') { REAL.ready = true; REAL.error = 'config'; return; }
    try {
      REAL.client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
      REAL.client.auth.getSession().then(function (r) {
        REAL.user = r && r.data && r.data.session ? r.data.session.user : null; REAL.ready = true;
        var n = ''; try { n = sessionStorage.getItem(NEXT_KEY) || ''; } catch (e) { n = ''; }
        if (REAL.user && n) afterAuth(); else render();
      });
    } catch (e) { REAL.ready = true; REAL.error = 'client'; }
  }
  function realLogin() {
    if (!REAL.client) { toast('この環境では実アカウントのログインを使えません。'); return; }
    try { sessionStorage.setItem('seien_return', '1'); } catch (e) { /* 続ける */ }
    // 既存の認証の戻り先（マイページ）へ戻り、js/seien-return.js がこの画面の元の相手へ戻す
    REAL.client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + '/mypage.html' } });
  }

  // ---------- 部品 ----------
  function pointChips(points, max) {
    var lab = { like: '', time: '', looking: '', style: '', platform: '' };
    return points.slice(0, max || 99).map(function (pt) { return '<span class="chip">' + esc(lab[pt.kind] + pt.text) + '</span>'; }).join('');
  }
  function commonBadge(n) { return n ? '<span class="badge-common">' + I.spark + '共通点 ' + n + '</span>' : ''; }
  function tile(r) {
    var p = r.profile;
    return '<div class="tile"' + pac(p) + '><a href="#/p/' + esc(p.slug) + '" style="text-decoration:none;display:block"><div class="img" style="background-image:url(\'' + esc(cardSrc(p)) + '\')">' +
      (p.sample ? '<span class="tag sample">見本</span>' : '') + '<div class="nm"><span class="dot"></span>' + esc(p.name) + '</div></div>' +
      '<div class="meta">' + esc(p.headline || p.featured) + '<br>' + commonBadge(r.points.length) + '</div></a>' +
      '<button class="quick' + (heartSent(p.id) ? ' on' : '') + '" data-act="heart" data-to="' + esc(p.id) + '" aria-label="' + esc(p.name) + 'さんにいいかも">' + (heartSent(p.id) ? I.heartF : I.heart) + '</button></div>';
  }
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
    h += '<div class="who"' + pac(a) + '><span class="dot"></span>' + esc(a.name) + '　' + esc(a.hours) + '</div>' + '<div' + pac(a) + '>' + lane(sa) + '</div>';
    if (b) {
      h += '<div class="who"' + pac(b) + '><span class="dot"></span>' + esc(b.name) + '　' + esc(b.hours) + '</div>' + '<div' + pac(b) + '>' + lane(sb) + '</div>';
      var both = inter(sa, sb);
      if (both.length) h += '<div class="who"><span class="dot" style="--pac:var(--star)"></span>重なる時間</div>' + lane(both, 'both');
    }
    return h + '<div class="lab"><span>0</span><span>6</span><span>12</span><span>18</span><span>24時</span></div></div>';
  }
  function emptyState(icon, text) { return '<div class="empty">' + icon + esc(text) + '</div>'; }
  function toggle(name, on, extra) { return '<span class="toggle"><input type="checkbox" name="' + esc(name) + '"' + (on ? ' checked' : '') + (extra || '') + '><i></i></span>'; }

  // ---------- シート ----------
  function openSheet(html) { UI.sheet = html; paintSheet(); }
  function closeSheet(silent) { UI.sheet = null; if (!silent) paintSheet(); else { var o = document.getElementById('sheet'); if (o) o.innerHTML = ''; } }
  function paintSheet() {
    var host = document.getElementById('sheet');
    if (!host) { host = document.createElement('div'); host.id = 'sheet'; document.body.appendChild(host); }
    host.innerHTML = UI.sheet ? '<div class="sheet-back" data-act="close-sheet"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>' + UI.sheet + '</div>' : '';
  }
  function demoMenu() {
    openSheet('<h2>デモの操作</h2><p class="faint">役割を切り替えると、送った側と受け取った側の両方を確かめられます。操作はこの端末の中だけで、実際の連絡・請求は起きません。</p>' +
      '<div class="list">' + ['A', 'B', 'C'].map(function (k) {
        var p = person(k);
        return '<button class="li" style="width:100%;border-left:0;border-right:0;border-bottom:0;background:transparent;text-align:left" data-role="' + k + '">' + av(p) + '<span class="t"><b>' + esc(p.name) + (k === S.me ? ' <span class="tag ac"' + pac(p) + '>操作中</span>' : '') + '</b><span>' + esc(p.headline) + '</span></span></button>';
      }).join('') + '</div>' +
      '<button class="btn ghost block" data-act="reset">この端末のデモを初期化</button><p class="faint">初期化しても、他の人の画面には影響しません。</p>');
  }

  // ---------- 画面 ----------
  var V = {};

  // さがす（ホーム）
  V.discover = function () {
    var m = me();
    var all = C.recommend(S, S.me, UI.disc);
    var pick = C.recommend(S, S.me).filter(function (r) { return r.points.length >= 2; }).slice(0, 4);
    var h = '<div class="page"><p class="eyebrow">Today</p><h1>' + esc(m.name) + 'さんと気が合いそうな旅人</h1><p class="lead">共通点の多い順に並べています。数値の相性は出しません。</p>';
    if (pick.length) {
      h += '<div class="pick">' + pick.map(function (r) {
        var p = r.profile;
        return '<a class="pcard" href="#/p/' + esc(p.slug) + '"' + pac(p) + '><div class="img" style="background-image:url(\'' + esc(cardSrc(p)) + '\')"><div class="over">' + av(p) + '<div><div class="name">' + esc(p.name) + (p.sample ? ' <span class="tag">見本</span>' : '') + '</div><div class="hl">' + esc(p.headline) + '</div></div></div></div>' +
          '<div class="body">' + commonBadge(r.points.length) + '<div class="chips" style="margin:8px 0">' + pointChips(r.points, 4) + '</div><div class="why">「' + esc(p.reason) + '」</div></div></a>';
      }).join('') + '</div>';
    }
    h += '<a class="banner" href="#/likes">' + I.cards + '<span class="t"><b>好みカードから探す</b><span>心理・グルメ・価値観・お酒・生活・ゲーム</span></span>' + I.chev + '</a>';
    h += '<h2>すべての旅人</h2><div class="chips scroll" role="group" aria-label="絞り込み">' + Object.keys(C.FILTERS).map(function (k) {
      return '<button class="chip" data-filter="' + k + '" aria-pressed="' + (UI.disc.indexOf(k) >= 0) + '">' + esc(C.FILTERS[k].label) + '</button>';
    }).join('') + '</div>';
    h += all.length ? '<div class="grid2" style="margin-top:10px">' + all.map(tile).join('') + '</div>' : emptyState(I.search, '条件に合う旅人がいません。絞り込みを外してみてください。');
    h += '<p class="faint" style="margin-top:14px">今日のいいかも：あと ' + heartsLeft() + ' 回。「見本」は一覧の見え方を示すための架空の旅人です。</p></div>';
    return { title: '', body: h };
  };

  // 好みカード
  V.likes = function () {
    var m = me();
    var tabs = C.CATEGORIES.map(function (c) { return '<button role="tab" aria-selected="' + (c === UI.likeCat) + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>'; }).join('');
    var cards = (S.catalog[UI.likeCat] || []).map(function (l) {
      var members = Object.keys(S.people).map(person).filter(function (p) { return p.published && p.listed && p.likes.indexOf(l) >= 0; });
      return '<a class="likecard" href="#/like/' + encodeURIComponent(l) + '" style="--cat:' + CAT_COLOR[UI.likeCat] + '">' + (m.likes.indexOf(l) >= 0 ? '<span class="joined">参加中</span>' : '') +
        '<span class="t">' + esc(l) + '</span><span class="c"><span class="facepile">' + members.slice(0, 4).map(function (p) { return av(p); }).join('') + '</span>' + members.length + '人</span></a>';
    }).join('');
    var h = '<div class="page"><h1>好みカード</h1><p class="lead">好きなものをカードにして、同じカードの旅人とつながる。参加したカードはプロフィールに並びます。</p>' +
      '<div class="cattabs" role="tablist">' + tabs + '</div><div class="likegrid">' + cards + '</div>' +
      '<h2>あなたのカード <span class="tag">' + m.likes.length + '</span></h2><div class="chips">' + m.likes.map(function (l) { return '<a class="chip' + (l === m.featured ? ' on' : '') + '" href="#/like/' + encodeURIComponent(l) + '">' + esc(l) + (l === m.featured ? ' <span class="n">代表</span>' : '') + '</a>'; }).join('') + '</div></div>';
    return { title: '好みカード', body: h };
  };
  V.like = function (like) {
    var m = me(), joined = m.likes.indexOf(like) >= 0, cat = C.categoryOf(S.catalog, like);
    var list = C.recommend(S, S.me).filter(function (r) { return r.profile.likes.indexOf(like) >= 0; });
    var h = '<div class="page"><div class="likecard" style="--cat:' + (CAT_COLOR[cat] || '#7fc4b0') + ';min-height:140px;margin-top:8px"><span class="c">' + esc(cat) + '</span><span class="t" style="font-size:24px">' + esc(like) + '</span><span class="c">' + C.likeCount(S, like) + '人が参加</span></div>' +
      '<button class="btn block ' + (joined ? 'sub' : '') + '" style="margin-top:12px" data-act="toggle-like" data-like="' + esc(like) + '">' + (joined ? '✓ 参加中（外す）' : I.plus + 'このカードに参加する') + '</button>' +
      '<h2>このカードの旅人</h2>' + (list.length ? '<div class="grid2">' + list.map(tile).join('') + '</div>' : emptyState(I.cards, 'まだ一覧に載っている旅人はいません。')) + '</div>';
    return { title: like, back: '#/likes', body: h };
  };

  // 公開プロフィール（自分のリンク集＋人柄のページ）
  V.p = function (slug) {
    var who = C.personBySlug(S, slug);
    var own = who && who.id === S.me;
    var p = who ? C.publicProfile(S, who.id, S.me, own && UI.previewAs ? UI.previewAs : undefined) : null;
    if (!p) return { title: '', back: '#/discover', body: '<div class="page">' + emptyState(I.lock, 'このページは公開されていないか、存在しません。') + '<a class="btn block" href="#/discover">旅人をさがす</a></div>' };
    if (!own) { var vr = C.recordVisit(S, S.me, p.id); if (vr.state !== S && vr.ok && !vr.duplicate) { S = vr.state; save(); } }
    var mutual = C.isMutual(S, S.me, p.id);
    var disc = own ? {} : C.disclosedTo(S, S.me, p.id);
    var points = own ? [] : C.commonPoints(S, S.me, p.id);
    var h = '<div class="profile"' + pac(p) + '><div class="cover" style="background-image:url(\'' + esc(cardSrc(p)) + '\')"><div class="top">' +
      '<button class="icon-btn" data-act="share" data-slug="' + esc(p.slug) + '" aria-label="共有">' + I.share + '</button></div></div>' +
      '<div class="phead">' + av(p, 'lg') + '<div class="nm">' + esc(p.name) + '</div><div class="handle">@' + esc(p.handle) + '</div>' + (p.headline ? '<p class="hl">' + esc(p.headline) + '</p>' : '') +
      '<div class="badges"><span class="tag ac"' + pac(p) + '>' + esc(p.element) + 'の元素</span>' + (p.sample ? '<span class="tag">見本</span>' : '') + (mutual ? '<span class="tag real">つながっています</span>' : '') + (own ? '<span class="tag">' + (UI.previewAs === 'public' ? '他の人からの見え方' : UI.previewAs === 'connected' ? 'つながった人からの見え方' : 'あなたのページ') + '</span>' : '') + '</div>';
    if (p.links.length) h += '<div class="sns">' + p.links.slice(0, 5).map(function (l) { return '<button class="k-' + esc(l.kind) + '" data-act="demo-link" aria-label="' + esc(l.label) + '">' + esc(LINK_ABBR[l.kind] || 'Link') + '</button>'; }).join('') + '</div>';
    h += '</div><div class="pbody">';
    if (points.length) h += '<div class="common-strip"><div class="ttl">' + I.spark + 'あなたとの共通点 ' + points.length + 'つ</div><div class="chips">' + pointChips(points) + '</div></div>';
    if (Object.keys(disc).length) h += '<div class="card disclosed"><h3>' + esc(p.name) + 'さんがあなたにだけ見せている情報</h3><dl class="facts">' + Object.keys(disc).map(function (k) { return '<dt>' + esc(C.DISCLOSE_FIELDS[k]) + '</dt><dd>' + esc(disc[k]) + '</dd>'; }).join('') + '</dl></div>';
    if (own) h += '<div class="row" style="margin-top:14px"><a class="btn sub" href="#/edit">' + I.edit + '編集</a><button class="btn sub" data-act="preview-cycle">' + I.eye + '見え方を切替</button></div>';
    p.blocks.forEach(function (b) { h += (BLOCK[b] || function () { return ''; })(p, own); });
    if (p.hidden.length && !own) h += '<div class="locked-note">' + I.lock + '<span>つながると見られる項目：' + p.hidden.map(function (k) { return esc(FIELD_LABEL[k] || k); }).join('・') + '</span></div>';
    if (mutual && !own) h += '<a class="banner" href="#/invite/' + esc(p.slug) + '">' + I.gamepad + '<span class="t"><b>初めてのマルチに誘う</b><span>目的・時間帯・VC を選ぶだけ</span></span>' + I.chev + '</a>';
    h += '<div class="footer-mark"><span class="brand">星縁</span><br>旅人カードから、はじまる縁。</div></div></div>';
    var bar = '';
    if (!own) {
      var hs = heartSent(p.id), ss = starSent(S.me, p.id), rs = starSent(p.id, S.me);
      bar = '<div class="actionbar"><div class="in">' +
        '<button class="round heart' + (hs ? ' on' : '') + '" data-act="heart" data-to="' + esc(p.id) + '" aria-label="いいかも（気軽な関心）">' + (hs ? I.heartF : I.heart) + '</button>' +
        '<button class="round star' + (ss ? ' on' : '') + '" data-act="star" data-to="' + esc(p.id) + '" aria-label="' + (rs && !ss ? 'スターを返す（無料）' : 'スター（つながりたい）') + '">' + (ss ? I.starF : I.star) + '</button>' +
        '<a class="btn" href="#/compat/' + esc(p.slug) + '" data-auth>' + I.spark + '相性を見る</a></div></div>';
    }
    return { title: '', back: '#/discover', body: h, bar: bar, accent: accentOf(p) };
  };
  var BLOCK = {
    about: function (p) {
      var h = '<h2>自己紹介</h2><div class="card flat">' + (p.about ? '<p>' + esc(p.about) + '</p>' : '<p class="faint">まだ書かれていません。</p>');
      if (p.personality.length) h += '<div class="chips" style="margin-top:10px">' + p.personality.map(function (t) { return '<span class="chip">' + esc(t) + '</span>'; }).join('') + '</div>';
      h += '</div>';
      if (p.diagnosis) h += '<div class="card flat"><p class="eyebrow">診断から（本人の同意済み）</p><h3 style="margin-top:4px">' + esc(p.diagnosis.label) + '</h3><p class="muted" style="font-size:14px">' + esc(p.diagnosis.summary) + '</p></div>';
      return h;
    },
    journey: function (p) {
      var st = function (k, lab) { return p[k] ? '<div class="stat"><b>' + esc(p[k]) + '</b><span>' + lab + '</span></div>' : p.hidden.indexOf(k) >= 0 ? '<div class="stat locked"><b>' + I.lock.replace('<svg', '<svg style="width:14px;height:14px"') + '</b><span>' + lab + '</span></div>' : ''; };
      var h = '<h2>私の旅</h2><div class="card flat"><div class="stats">' + st('ar', '冒険ランク') + st('worldLevel', '世界ランク') + st('server', 'サーバー') + '</div>';
      h += timeline(p);
      h += '<dl class="facts">' + (p.since ? '<dt>プレイ歴</dt><dd>' + esc(p.since) + '</dd>' : '') + (p.weekday ? '<dt>平日</dt><dd>' + esc(p.weekday) + '</dd>' : '') + (p.holiday ? '<dt>休日</dt><dd>' + esc(p.holiday) + '</dd>' : '') +
        '<dt>端末</dt><dd>' + esc(p.platform) + '</dd><dt>VC</dt><dd>' + esc(p.vc) + '</dd>' + (p.firstContact ? '<dt>最初の連絡</dt><dd>' + esc(p.firstContact) + '</dd>' : '') + '</dl>';
      if (p.playstyle.length) h += '<p class="faint" style="margin-top:12px">遊び方</p><div class="chips">' + p.playstyle.map(function (t) { return '<span class="chip">' + esc(t) + '</span>'; }).join('') + '</div>';
      if (p.lookingFor.length) h += '<p class="faint" style="margin-top:12px">探している関係</p><div class="chips">' + p.lookingFor.map(function (t) { var c = me().lookingFor.indexOf(t) >= 0 && p.id !== S.me; return '<span class="chip' + (c ? ' common' : '') + '">' + esc(t) + '</span>'; }).join('') + '</div>';
      if (p.oshi.length) h += '<p class="faint" style="margin-top:12px">推し・好きなもの</p><div class="chips">' + p.oshi.map(function (t) { return '<span class="chip">' + esc(t) + '</span>'; }).join('') + '</div>';
      return h + '</div>';
    },
    likes: function (p) {
      var mine = p.id === S.me ? [] : me().likes;
      return '<h2>好みカード <a class="more" href="#/likes">カード一覧</a></h2><div class="featured"' + pac(p) + '><p class="eyebrow">代表の好み</p><div class="t">' + esc(p.featured) + '</div><p style="margin:0">「' + esc(p.reason) + '」</p></div>' +
        '<div class="chips" style="margin-top:10px">' + p.likes.map(function (l) { return '<a class="chip' + (mine.indexOf(l) >= 0 ? ' common' : '') + '" href="#/like/' + encodeURIComponent(l) + '">' + esc(l) + '</a>'; }).join('') + '</div>';
    },
    values: function (p) {
      var vs = p.values.filter(function (v) { return v.a; });
      if (!vs.length) return '';
      return '<h2>価値観</h2>' + vs.map(function (v) { return '<div class="qa-card"><div class="q">Q. ' + esc(v.q) + '</div><p class="a">' + esc(v.a) + '</p></div>'; }).join('');
    },
    gallery: function (p) {
      if (!p.gallery.length) return '';
      return '<h2>ギャラリー</h2><div class="gallery">' + p.gallery.map(function (g) { return '<figure><img src="' + esc(g.src) + '" alt="' + esc(g.caption) + '" loading="lazy"><figcaption>' + esc(g.caption) + '</figcaption></figure>'; }).join('') + '</div><p class="faint">見本の画像です。</p>';
    },
    links: function (p) {
      if (!p.links.length) return '';
      return '<h2>リンク</h2>' + p.links.map(function (l) { return '<button class="linkbtn" data-act="demo-link"><span class="k k-' + esc(l.kind) + '">' + esc(LINK_ABBR[l.kind] || 'Link') + '</span><span class="t"><b>' + esc(l.label) + '</b><span>' + esc(l.handle) + '</span></span><span class="go">' + I.chev + '</span></button>'; }).join('') + '<p class="faint">デモのリンクです（外部には移動しません）。</p>';
    },
  };

  // ログイン
  V.login = function () {
    var h = '<div class="page"><div class="celebrate"><span class="brand" style="font-size:34px">星縁</span><p class="lead">ログインすると、相性を見る・いいかもやスターを送る・カードを公開することができます。ログイン後は元の画面に戻ります。</p></div>' +
      '<button class="btn block" data-act="real-login">Google でログイン <span class="tag real">実接続</span></button>' +
      '<p class="faint">既存のアカウント（Preview の接続先）を使います。マイページを経由して、この画面の元の相手へ戻ります。' + (REAL.error ? 'この環境ではログインの設定を読めませんでした（' + esc(REAL.error) + '）。' : '') + '</p><hr class="divider">' +
      '<button class="btn ghost block" data-act="demo-login">デモとしてログインした状態にする <span class="tag mock">模擬</span></button><p class="faint">Preview 専用。この端末の画面の印だけで、サーバーの権限は発行しません。</p></div>';
    return { title: 'ログイン', back: '#/discover', body: h };
  };

  // 相性（無料）＋詳細（有料）の入口
  V.compat = function (slug) {
    var who = C.personBySlug(S, slug);
    if (!who) return V.p(slug);
    if (needAuth('#/compat/' + slug)) return null;
    var c = C.freeCompat(S, S.me, who.id);
    if (!c.ok) return { title: '相性', back: '#/p/' + slug, body: '<div class="page">' + emptyState(I.info, errText(c.error)) + '</div>' };
    var m = me();
    var h = '<div class="page"><div class="pair">' + av(m) + '<span class="link-ico">' + I.spark + '</span>' + av(who) + '</div><h1 style="text-align:center">' + esc(m.name) + 'さんと' + esc(who.name) + 'さん</h1>';
    if (!c.consent) {
      h += '<div class="notice warn">' + I.info + '<span>' + (c.missing === 'self' ? 'あなたが' : esc(who.name) + 'さんが') + '相性の利用に同意していないため、診断から相性は作りません。好みの共通点から話題だけをお出しします。</span></div>' +
        '<div class="card"><div class="point"><span class="ic">' + I.chat + '</span><div><div class="lbl">話しかけるきっかけ</div><p>' + esc(c.starter.text) + '</p><div class="basis">根拠：' + esc(c.starter.basis) + '</div></div></div></div>';
      return { title: '相性', back: '#/p/' + slug, body: h + '</div>' };
    }
    h += '<p class="lead" style="text-align:center">一致率のような数値は出しません。根拠と一緒に、話しかけるきっかけを。</p>';
    if (c.likes.length) h += '<div class="chips" style="justify-content:center;margin:10px 0">' + c.likes.map(function (l) { return '<span class="chip common">' + esc(l) + '</span>'; }).join('') + '</div>';
    var ic = { '共通点': I.cards, '理由': I.clock, '誘い方': I.chat };
    h += '<div class="card">' + c.items.map(function (it) {
      return '<div class="point"><span class="ic">' + ic[it.label] + '</span><div><div class="lbl">' + esc(it.label) + ' ' + (it.kind === 'like' ? '<span class="tag">好みの共通点</span>' : it.kind === 'diagnosis' ? '<span class="tag">公開情報から</span>' : '') + '</div><p>' + esc(it.text) + '</p><div class="basis">根拠：' + esc(it.basis) + '</div></div></div>';
    }).join('') + '</div>';
    h += '<h2>遊べる時間</h2><div class="card flat">' + timeline(m, who) + '</div>';
    var paid = S.purchases.filter(function (x) { return x.buyer === S.me && x.subject === who.id && x.status === 'paid'; })[0];
    var q = C.quote(S, S.me, who.id);
    h += '<div class="premium"><p class="eyebrow" style="color:var(--star)">Premium</p><h3 style="font-size:18px">ふたりの相性をもっと詳しく</h3><ul><li>合いやすい場面</li><li>違いが出る場面</li><li>調整のしかた</li><li>そのまま使える誘い文</li></ul>';
    if (paid) h += '<a class="btn block" href="#/report/' + esc(paid.id) + '">購入済み・詳細を開く</a>';
    else h += '<div class="price">' + C.REPORT_PRICE_JPY + '円<small>税込・1回の購入</small></div><p class="faint">' + esc(q.excludes) + '</p><button class="btn block" data-act="buy" data-to="' + esc(who.id) + '">内容と金額を確認する</button>';
    h += '</div><p class="faint">' + esc(C.SUBSCRIPTION.note) + '</p></div>';
    return { title: '相性', back: '#/p/' + slug, body: h };
  };

  // 購入前の確認と、テスト決済（模擬）
  V.checkout = function (pid) {
    var p = S.purchases.filter(function (x) { return x.id === pid && x.buyer === S.me; })[0];
    if (!p) return { title: '購入', back: '#/me', body: '<div class="page">' + emptyState(I.lock, errText('forbidden')) + '</div>' };
    if (p.status === 'paid') { setTimeout(function () { go('#/report/' + pid); }, 0); return null; }
    var q = C.quote(S, p.buyer, p.subject), sub = person(p.subject);
    var h = '<div class="page"><h1>購入内容の確認</h1><div class="card"><div class="pair" style="margin-top:4px">' + av(me()) + '<span class="link-ico">' + I.spark + '</span>' + av(sub) + '</div>' +
      '<dl class="facts"><dt>購入する人</dt><dd>' + esc(q.buyer) + '（あなた）</dd><dt>相手</dt><dd>' + esc(q.subject) + '</dd><dt>内容</dt><dd>' + esc(q.item) + '</dd><dt>お支払い</dt><dd>1回のみ（自動の更新はありません）</dd></dl><hr class="divider">' +
      '<div style="display:flex;justify-content:space-between;align-items:baseline"><span class="muted">税込総額</span><span class="price">' + q.totalJPY + '円</span></div><p class="faint">' + esc(q.excludes) + '</p></div>';
    if (p.status === 'canceled') return { title: '購入', back: '#/compat/' + sub.slug, body: h + '<div class="notice warn">' + I.info + '<span>この購入はキャンセルしました。</span></div><a class="btn block sub" href="#/compat/' + esc(sub.slug) + '">相性に戻る</a></div>' };
    if (p.paying) return { title: '購入', body: h + '<div class="notice">' + I.clock + '<span>支払いを受け付けました。確定の通知を待っています…</span></div>' + qaPanel(p) + '</div>' };
    return { title: '購入', back: '#/compat/' + sub.slug, body: h + '<div class="notice warn">' + I.info + '<span>テスト決済の模擬です（Preview 専用）。実際の請求は起きません。<span class="tag mock">模擬</span></span></div>' +
      '<button class="btn block" data-act="pay" data-id="' + esc(p.id) + '">テスト決済で支払う（' + q.totalJPY + '円）</button>' +
      '<button class="btn ghost block" style="margin-top:8px" data-act="cancel" data-id="' + esc(p.id) + '">キャンセルする</button>' + qaPanel(p) + '</div>' };
  };
  function qaPanel(p) {
    return '<details class="card flat" style="margin-top:20px"><summary class="faint">確認用（支払通知の遅延・重複）</summary><div class="row" style="margin-top:10px">' +
      '<button class="btn ghost small" data-act="webhook" data-id="' + esc(p.id) + '" data-evt="evt_' + esc(p.id) + '">通知を届ける</button>' +
      '<button class="btn ghost small" data-act="webhook" data-id="' + esc(p.id) + '" data-evt="evt_' + esc(p.id) + '">同じ通知をもう一度</button></div>' +
      '<p class="faint">「テスト決済で支払う」は通知を2秒遅らせて届けます。同じ通知は1回だけ処理します。</p></details>';
  }
  V.report = function (pid) {
    var r = C.readReport(S, S.me, pid);
    if (!r.ok) return { title: '相性の詳細', back: '#/me', body: '<div class="page"><div class="notice warn">' + I.lock + '<span>' + esc(errText(r.error)) + '</span></div><a class="btn block sub" href="#/me">マイページへ</a></div>' };
    var R = r.report, sub = person(r.purchase.subject);
    var h = '<div class="page"><div class="pair">' + av(me()) + '<span class="link-ico">' + I.spark + '</span>' + av(sub) + '</div><p class="eyebrow" style="text-align:center;color:var(--star)">Premium</p><h1 style="text-align:center">' + esc(R.title) + '</h1><p class="lead" style="text-align:center">根拠：' + esc(R.basis) + '</p><div class="card">' +
      '<div class="report-sec"><div class="lbl eyebrow">合いやすい場面</div><p>' + esc(R.good) + '</p></div>' +
      '<div class="report-sec"><div class="lbl eyebrow">違いが出る場面</div><p>' + esc(R.differ) + '</p></div>' +
      '<div class="report-sec"><div class="lbl eyebrow">調整のしかた</div><p>' + esc(R.adjust) + '</p></div>' +
      '<div class="report-sec"><div class="lbl eyebrow">誘い文</div><div class="qa-card"><p class="a" style="margin:0">' + esc(R.invite) + '</p></div><button class="btn sub small" data-act="copy-text" data-text="' + esc(R.invite) + '">文をコピー</button></div></div>' +
      '<p class="faint">購入した人だけが読めます。マイページからいつでも開き直せます。</p><a class="btn sub block" href="#/me">閉じる</a></div>';
    return { title: '相性の詳細', back: '#/me', body: h };
  };

  // 初マルチの誘い
  V.invite = function (slug) {
    var who = C.personBySlug(S, slug);
    if (!who || !C.isMutual(S, S.me, who.id)) return { title: '誘う', back: '#/p/' + slug, body: '<div class="page">' + emptyState(I.lock, errText('not_mutual')) + '</div>' };
    var games = (S.catalog['ゲーム'] || []).concat(['デイリー', '秘境・素材集め', 'イベント']);
    var ov = C.hoursOverlap(me().hours, who.hours);
    var h = '<div class="page"><div class="pair">' + av(me()) + '<span class="link-ico">' + I.gamepad + '</span>' + av(who) + '</div><h1 style="text-align:center">' + esc(who.name) + 'さんを初めてのマルチに</h1>' +
      '<form class="card" id="inviteForm"><label class="field"><span>目的</span><select name="purpose">' + games.map(function (g) { return '<option' + (who.likes.indexOf(g) >= 0 && me().likes.indexOf(g) >= 0 ? ' selected' : '') + '>' + esc(g) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>時間帯 <em>' + (ov ? '二人が遊べる：' + esc(ov) : '') + '</em></span><input name="slot" maxlength="30" value="' + esc(ov ? '週末 ' + ov.split('〜')[0] : '週末 21:00') + '"></label>' +
      '<label class="field"><span>VC <em>' + esc(who.name) + 'さん：' + esc(who.vc) + '</em></span><select name="vc"><option' + (/なし/.test(who.vc) ? ' selected' : '') + '>VCなし</option><option>VCあり</option><option>どちらでも</option></select></label>' +
      '<button class="btn block" type="submit">' + I.mail + '誘いを送る</button><p class="faint">デモの操作です。実際のメッセージや通知は送られません。</p></form></div>';
    return { title: '誘う', back: '#/p/' + slug, body: h };
  };

  // つながり（届いた・送った・つながり・足あと・誘い）
  V.connect = function (tab) {
    if (tab) UI.conn = tab;
    var ib = C.inbox(S, S.me);
    var newStars = ib.starsReceived.filter(function (x) { return !starSent(S.me, x.from); }).length;
    var newInv = ib.invitesReceived.filter(function (i) { return !i.reply; }).length;
    var foot = C.footprints(S, S.me);
    var tabs = [['received', '届いた', newStars + ib.hearts.length ? (newStars || '') : ''], ['matches', 'つながり', ''], ['invites', '誘い', newInv || ''], ['footprints', '足あと', ''], ['sent', '送った', '']];
    var h = '<div class="page"><h1>つながり</h1><div class="seg-ctl" role="tablist">' + tabs.map(function (t) { return '<button role="tab" data-conn="' + t[0] + '" aria-selected="' + (UI.conn === t[0]) + '">' + t[1] + (t[2] ? '<span class="n">' + t[2] + '</span>' : '') + '</button>'; }).join('') + '</div>';
    var row = function (id, sub, end) { var p = person(id); return '<div class="li">' + '<a href="#/p/' + esc(p.slug) + '" style="display:contents;text-decoration:none">' + av(p) + '<span class="t"><b>' + esc(p.name) + '</b><span>' + sub + '</span></span></a>' + (end ? '<span class="end">' + end + '</span>' : '') + '</div>'; };
    if (UI.conn === 'received') {
      var got = ib.starsReceived.map(function (x) { return { from: x.from, k: 'star' }; }).concat(ib.hearts.map(function (x) { return { from: x.from, k: 'heart' }; }));
      h += got.length ? '<div class="list">' + got.map(function (g) {
        var replied = g.k === 'star' && starSent(S.me, g.from);
        return row(g.from, g.k === 'star' ? '☆ スターが届きました（つながりたい）' : '♡ いいかも（気軽な関心）', g.k === 'star' ? (replied ? '<span class="tag real">つながり済み</span>' : '<button class="btn star small" data-act="star" data-to="' + esc(g.from) + '">無料で返す</button>') : (heartSent(g.from) ? '' : '<button class="btn heart small" data-act="heart" data-to="' + esc(g.from) + '">♡</button>'));
      }).join('') + '</div>' : emptyState(I.heart, 'まだ届いていません。プロフィールを充実させると見つけてもらいやすくなります。');
    } else if (UI.conn === 'matches') {
      h += ib.connections.length ? '<div class="list">' + ib.connections.map(function (id) { return row(id, '<a class="link" href="#/invite/' + esc(person(id).slug) + '">初マルチに誘う</a>・<a class="link" href="#/grants/' + esc(person(id).slug) + '">見せる情報</a>', ''); }).join('') + '</div>' : emptyState(I.star, 'スターを送り合うとつながります。');
    } else if (UI.conn === 'invites') {
      var inv = ib.invitesReceived.map(function (i) { return { i: i, inbound: true }; }).concat(ib.invitesSent.map(function (i) { return { i: i, inbound: false }; }));
      h += inv.length ? '<div class="list">' + inv.map(function (x) {
        var i = x.i, other = x.inbound ? i.from : i.to;
        var status = i.reply ? '<span class="tag ' + (i.reply === 'join' ? 'real' : '') + '">' + esc(C.INVITE_REPLIES[i.reply]) + '</span>' : '<span class="tag">返答待ち</span>';
        var body = '<span class="msg">' + esc(i.message) + '</span>';
        var acts = x.inbound && !i.reply ? '<div class="row" style="margin-top:8px;flex-wrap:wrap">' + Object.keys(C.INVITE_REPLIES).map(function (k) { return '<button class="btn ' + (k === 'join' ? '' : 'ghost') + ' small" data-act="reply" data-id="' + esc(i.id) + '" data-reply="' + k + '">' + esc(C.INVITE_REPLIES[k]) + '</button>'; }).join('') + '</div>' : '';
        return '<div class="li" style="align-items:flex-start">' + av(person(other)) + '<span class="t"><b>' + (x.inbound ? esc(person(other).name) + 'さんから' : esc(person(other).name) + 'さんへ') + ' ' + status + '</b>' + body + acts + '</span></div>';
      }).join('') + '</div><p class="faint">誘いはデモの操作で、実際の連絡にはつながりません。困った時はマンデーへの相談をご案内します（デモでは案内のみ）。</p>' : emptyState(I.mail, 'つながった相手を初めてのマルチに誘えます。');
    } else if (UI.conn === 'footprints') {
      h += foot.length ? '<div class="list">' + foot.map(function (v) { return row(v.from, 'あなたのページを見ました', ''); }).join('') + '</div>' : emptyState(I.foot, 'まだ足あとはありません。');
    } else {
      var sent = ib.starsSent.map(function (x) { return { to: x.to, k: 'star' }; }).concat(S.hearts.filter(function (x) { return x.from === S.me; }).map(function (x) { return { to: x.to, k: 'heart' }; }));
      h += sent.length ? '<div class="list">' + sent.map(function (x) { return row(x.to, x.k === 'star' ? '☆ スターを送りました' : '♡ いいかもを送りました', C.isMutual(S, S.me, x.to) ? '<span class="tag real">つながり</span>' : ''); }).join('') + '</div>' : emptyState(I.heart, 'まだ送っていません。');
    }
    return { title: '', body: h + '<p class="faint" style="margin-top:12px">スター残高 ' + (S.stars[S.me] | 0) + '・今日のいいかも あと ' + heartsLeft() + ' 回</p></div>' };
  };
  // 相互開示（相手ごと・項目ごと）
  V.grants = function (slug) {
    var who = C.personBySlug(S, slug);
    if (!who || !C.isMutual(S, S.me, who.id)) return { title: '見せる情報', back: '#/connect/matches', body: '<div class="page">' + emptyState(I.lock, errText('not_mutual')) + '</div>' };
    var given = S.grants.filter(function (g) { return g.owner === S.me && g.viewer === who.id; }).map(function (g) { return g.field; });
    var h = '<div class="page"><div class="pair">' + av(me()) + '<span class="link-ico">' + I.lock + '</span>' + av(who) + '</div><h1 style="text-align:center">' + esc(who.name) + 'さんにだけ見せる情報</h1><p class="lead" style="text-align:center">項目ごとに選べます。いつでも取り消せます。</p><div class="card">' +
      Object.keys(C.DISCLOSE_FIELDS).map(function (f) {
        var v = me()[f];
        return '<div class="setting"><span class="t"><b>' + esc(C.DISCLOSE_FIELDS[f]) + '</b><span>' + (v ? esc(v) : '未入力') + '</span></span>' + toggle('g_' + f, given.indexOf(f) >= 0, ' data-grant="' + esc(f) + '" data-to="' + esc(who.id) + '"' + (v ? '' : ' disabled')) + '</div>';
      }).join('') + '</div><p class="faint">購入やつながりだけでは表示されません。ここで許可した相手にだけ表示されます。</p></div>';
    return { title: '見せる情報', back: '#/connect/matches', body: h };
  };

  // マイページ
  V.me = function () {
    var m = me(), c = C.completeness(S, S.me), pct = Math.round(c.done / c.total * 100);
    var ib = C.inbox(S, S.me);
    var h = '<div class="page"><div class="card"><div class="me-card"><div class="ring" style="--p:' + pct + '"><span>' + pct + '%</span></div><div style="flex:1;min-width:0"><b style="font-size:18px">' + esc(m.name) + '</b><div class="faint">@' + esc(m.handle) + '・' + authLabel() + '</div>' +
      '<div class="faint">プロフィールの充実度' + (c.missing.length ? '：あと「' + esc(c.missing[0]) + '」など' : '：すべて埋まっています') + '</div></div></div>' +
      '<div class="row" style="margin-top:14px"><a class="btn sub" href="#/edit">' + I.edit + '編集</a><a class="btn sub" href="#/p/' + esc(m.slug) + '">' + I.eye + '公開ページ</a></div>' +
      '<div class="kpis"><div class="kpi"><b>' + ib.hearts.length + '</b><span>いいかも</span></div><div class="kpi"><b>' + ib.connections.length + '</b><span>つながり</span></div><div class="kpi"><b>' + C.footprints(S, S.me).length + '</b><span>足あと</span></div></div></div>';
    h += '<h2>公開の設定</h2><form class="card" id="flagsForm">' +
      [['published', 'URL で公開する', '自分のページ（' + esc(location.host) + '/t/' + esc(m.slug) + '）を誰でも見られます'], ['listed', '好みの一覧に載せる', 'さがす・好みカードに出ます（URL の公開とは別）'], ['compatibilityConsent', '相性の利用に同意する', '同意した人どうしだけ、診断から相性を作ります'], ['agePublic', '年齢を公開ページに出す', '初期設定は出さない。つながった相手ごとに見せることもできます'], ['genderPublic', '性別を公開ページに出す', '初期設定は出さない']]
        .map(function (r) { return '<div class="setting"><span class="t"><b>' + r[1] + '</b><span>' + r[2] + '</span></span>' + toggle(r[0], m[r[0]]) + '</div>'; }).join('') + '</form>';
    if (m.published) h += '<a class="btn block" href="#/published">' + I.share + '公開ページを共有する</a>';
    h += '<h2>購入した相性の詳細</h2>' + (ib.purchases.length ? '<div class="list">' + ib.purchases.map(function (p) {
      var o = person(p.subject);
      return '<div class="li">' + av(o) + '<span class="t"><b>' + esc(o.name) + 'さんとの相性</b><span>' + p.amountJPY + '円・' + ({ paid: '購入済み', pending: '確定待ち', canceled: 'キャンセル' })[p.status] + '</span></span>' +
        (p.status === 'paid' ? '<a class="btn sub small" href="#/report/' + esc(p.id) + '">もう一度読む</a>' : p.status === 'pending' ? '<a class="btn ghost small" href="#/checkout/' + esc(p.id) + '">手続きへ</a>' : '') + '</div>';
    }).join('') + '</div>' : emptyState(I.spark, 'まだありません。相性の画面から購入できます。'));
    h += '<h2>スター・いいかも</h2><div class="card flat"><dl class="facts"><dt>スター残高</dt><dd>' + (S.stars[S.me] | 0) + '（新しく送る時に1つ。返信は無料）</dd><dt>今日のいいかも</dt><dd>あと ' + heartsLeft() + ' 回（1日10回）</dd><dt>月額案</dt><dd>' + esc(C.SUBSCRIPTION.note) + '</dd></dl></div>';
    h += '<p class="faint" style="margin-top:16px">カードの見た目は<a class="link" href="/traveler">カードメーカー</a>で作れます（ログインなし・PNG 保存可）。</p></div>';
    return { title: 'マイページ', body: h };
  };

  // プロフィールの編集（ブロックの並び・表示、項目ごとの公開範囲）
  V.edit = function () {
    var m = me(), o = PROF.options;
    var visSel = function (k) { return '<select class="vis" name="vis_' + k + '" aria-label="' + esc(FIELD_LABEL[k]) + 'の公開範囲">' + C.VIS_LEVELS.map(function (v) { return '<option value="' + v + '"' + (m.visibility[k] === v ? ' selected' : '') + '>' + esc(PROF.fieldVisibility[v]) + '</option>'; }).join('') + '</select>'; };
    var multi = function (name, all, cur) { return '<div class="chips">' + all.map(function (x) { return '<button type="button" class="chip" data-multi="' + name + '" data-v="' + esc(x) + '" aria-pressed="' + (cur.indexOf(x) >= 0) + '">' + esc(x) + '</button>'; }).join('') + '</div>'; };
    var h = '<div class="page"><form id="editForm">' +
      '<h2>基本</h2><div class="card"><label class="field"><span>ひとこと <em>40字まで・ページの先頭</em></span><input name="headline" maxlength="40" value="' + esc(m.headline) + '"></label>' +
      '<label class="field"><span>自己紹介 <em>400字まで</em></span><textarea name="about" rows="5" maxlength="400">' + esc(m.about) + '</textarea></label>' +
      '<label class="field"><span>性格タグ</span></label>' + multi('personality', o.personality, m.personality) + '</div>' +
      '<h2>私の旅</h2><div class="card">' + ['server', 'ar', 'worldLevel', 'since', 'weekday', 'holiday'].map(function (k) {
        var input = k === 'server' ? '<select name="server">' + o.server.map(function (x) { return '<option' + (m.server === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>' : '<input name="' + k + '" maxlength="30" value="' + esc(m[k] || '') + '">';
        return '<label class="field"><span>' + esc(FIELD_LABEL[k]) + ' ' + visSel(k) + '</span>' + input + '</label>';
      }).join('') +
      '<label class="field"><span>遊び方</span></label>' + multi('playstyle', o.playstyle, m.playstyle) +
      '<label class="field"><span>探している関係</span></label>' + multi('lookingFor', o.lookingFor, m.lookingFor) +
      '<label class="field"><span>最初の連絡</span><select name="firstContact">' + o.firstContact.map(function (x) { return '<option' + (m.firstContact === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select></label></div>' +
      '<h2>好みカード</h2><div class="card"><label class="field"><span>代表の好み</span><select name="featured">' + m.likes.map(function (l) { return '<option' + (l === m.featured ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>選んだ理由 <em>80字まで</em></span><textarea name="reason" rows="2" maxlength="80">' + esc(m.reason) + '</textarea></label><a class="btn sub small" href="#/likes">カードを追加・外す</a></div>' +
      '<h2>価値観</h2><div class="card">' + o.valueQuestions.map(function (q, i) {
        var cur = m.values.filter(function (v) { return v.q === q; })[0];
        return '<label class="field"><span>' + esc(q) + ' <em>空欄なら表示しない</em></span><textarea name="val_' + i + '" rows="2" maxlength="140">' + esc(cur ? cur.a : '') + '</textarea></label>';
      }).join('') + '</div>' +
      '<h2>リンク <span class="tag">公開範囲 ' + visSel('links') + '</span></h2><div class="card" id="linksBox">' + m.links.map(function (l, i) { return linkRow(l, i); }).join('') +
      '<button type="button" class="btn ghost small" data-act="add-link">' + I.plus + 'リンクを追加</button></div>' +
      '<h2>ページの並び</h2><div class="card">' + m.blocks.map(function (b, i) {
        return '<div class="blockrow"><span class="t' + (b.show ? '' : ' off') + '">' + esc(o.blocks[b.id]) + '</span>' +
          '<button type="button" class="icon-btn" data-act="block-up" data-i="' + i + '" aria-label="上へ"' + (i ? '' : ' disabled') + '>' + I.up + '</button>' +
          '<button type="button" class="icon-btn" data-act="block-down" data-i="' + i + '" aria-label="下へ"' + (i < m.blocks.length - 1 ? '' : ' disabled') + '>' + I.down + '</button>' +
          '<button type="button" class="icon-btn" data-act="block-show" data-i="' + i + '" aria-label="' + (b.show ? '隠す' : '表示する') + '">' + (b.show ? I.eye : I.eyeOff) + '</button></div>';
      }).join('') + '<p class="faint">ギャラリー・診断の紹介の公開範囲：' + visSel('gallery') + ' ' + visSel('diagnosis') + '</p></div>' +
      '<div class="sticky-save"><button class="btn block" type="submit">保存する</button></div></form></div>';
    return { title: 'プロフィールを編集', back: '#/me', body: h };
  };
  function linkRow(l, i) {
    return '<div class="editrow" data-link="' + i + '"><select name="lk_' + i + '">' + Object.keys(PROF.options.linkKinds).map(function (k) { return '<option value="' + k + '"' + (l.kind === k ? ' selected' : '') + '>' + esc(PROF.options.linkKinds[k]) + '</option>'; }).join('') + '</select>' +
      '<input name="ll_' + i + '" placeholder="表示名" maxlength="30" value="' + esc(l.label) + '"><button type="button" class="icon-btn" data-act="del-link" data-i="' + i + '" aria-label="削除">' + I.x + '</button>' +
      '<span></span><input name="lh_' + i + '" placeholder="ID・URL など" maxlength="40" value="' + esc(l.handle) + '"><span></span></div>';
  }

  // 公開完了・共有
  V.published = function () {
    var m = me();
    if (!m.published) return { title: '共有', back: '#/me', body: '<div class="page">' + emptyState(I.lock, '公開していません。マイページで「URL で公開する」をオンにしてください。') + '</div>' };
    var url = publicUrl(m);
    var text = '旅人カードを公開しました。' + m.featured + 'が好きな人、一緒に旅しませんか？';
    var h = '<div class="page"><div class="celebrate"><p class="t">公開しました</p><p class="lead">あなたのページの URL です。プロフィール・リンク・好みカードがまとまっています。</p></div>' +
      '<img src="' + esc(cardSrc(m)) + '" alt="" style="width:100%;border-radius:14px;border:1px solid var(--line)">' +
      '<div class="card"><div class="li" style="padding:0;min-height:0;border:0">' + I.link + '<span class="t"><b id="pubUrl" style="font-size:13px;word-break:break-all">' + esc(url) + '</b></span><button class="btn sub small" data-act="copy">コピー</button></div></div>' +
      '<label class="field"><span>投稿文 <em>編集できます</em></span><textarea id="postText" rows="3" maxlength="120">' + esc(text) + '</textarea></label>' +
      '<button class="btn block" data-act="x" style="background:#000;color:#fff;border-color:#333">X で共有する</button>' +
      '<div class="row" style="margin-top:8px"><button class="btn sub" data-act="png">画像を保存</button><a class="btn sub" href="/t/' + esc(m.slug) + '" target="_blank" rel="noopener">ページを確認</a></div>' +
      '<div class="notice">' + I.info + '<span>画像を添えたい時は「画像を保存」→ X の投稿画面で添付してください。URL だけでもカード画像付きで表示されます。公開ページ・画像には、年齢・性別など公開を許可していない情報は入りません。</span></div></div>';
    return { title: '共有', back: '#/me', body: h };
  };

  // ---------- 描画・ルーティング ----------
  function route() {
    var m = /^#\/([a-z]+)(?:\/(.*))?$/.exec(location.hash || '');
    var name = m ? m[1] : 'discover', arg = m && m[2] ? decodeURIComponent(m[2]) : '';
    return { name: V[name] ? name : 'discover', arg: arg };
  }
  var TAB_OF = { discover: 'discover', likes: 'likes', like: 'likes', p: 'discover', compat: 'discover', checkout: 'me', report: 'me', invite: 'connect', connect: 'connect', grants: 'connect', me: 'me', edit: 'me', published: 'me', login: '' };
  function render() {
    if (!S) return;
    var r = route();
    if (r.name !== 'p') UI.previewAs = '';
    var out = V[r.name](r.arg);
    if (!out) return;
    var ib = C.inbox(S, S.me);
    var unread = ib.starsReceived.filter(function (x) { return !starSent(S.me, x.from); }).length + ib.invitesReceived.filter(function (i) { return !i.reply; }).length;
    document.documentElement.style.setProperty('--ac', out.accent || accentOf(me()));
    var tab = TAB_OF[r.name];
    var bar = '<header class="appbar">' + (out.back ? '<a class="icon-btn" href="' + esc(out.back) + '" aria-label="戻る">' + I.back + '</a>' : '') +
      (out.title ? '<span class="title">' + esc(out.title) + '</span>' : '<a class="brand" href="#/discover" style="flex:1">星縁<small>DEMO</small></a>') +
      '<button class="demo-pill" data-act="demo-menu" aria-label="デモの操作（役割の切替・初期化）">' + av(me(), 'sm') + esc(me().name) + '</button></header>';
    var nav = '<nav class="tabbar" aria-label="メニュー"><div class="in">' +
      [['discover', 'さがす', I.search], ['likes', '好みカード', I.cards], ['connect', 'つながり', I.heart], ['me', 'マイページ', I.user]].map(function (t) {
        return '<a href="#/' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '"' + (tab === t[0] ? ' aria-current="page"' : '') + '>' + t[2] + t[1] + (t[0] === 'connect' && unread ? '<span class="badge">' + unread + '</span>' : '') + '</a>';
      }).join('') + '</div></nav>';
    root.innerHTML = '<div class="shell' + (out.bar ? ' has-bar' : '') + '">' + bar + out.body + '</div>' + (out.bar || '') + nav;
    window.scrollTo(0, 0);
    paintSheet();
  }
  window.addEventListener('scroll', function () { var a = document.querySelector('.appbar'); if (a) a.classList.toggle('scrolled', window.scrollY > 4); }, { passive: true });

  // ---------- 操作 ----------
  function celebrate(id) {
    var o = person(id);
    openSheet('<div class="celebrate"><div class="pair">' + av(me()) + '<span class="link-ico">' + I.starF + '</span>' + av(o) + '</div><p class="t">つながりました</p><p class="lead">' + esc(o.name) + 'さんとスターを送り合いました。初めてのマルチに誘ってみましょう。</p></div>' +
      '<a class="btn block" href="#/invite/' + esc(o.slug) + '">' + I.gamepad + 'マルチに誘う</a><button class="btn ghost block" style="margin-top:8px" data-act="close-sheet">あとで</button>');
  }
  function act(el) {
    var a = el.getAttribute('data-act'), to = el.getAttribute('data-to'), id = el.getAttribute('data-id');
    var r;
    if (a === 'close-sheet') { closeSheet(); return; }
    if (a === 'demo-menu') { demoMenu(); return; }
    if (a === 'reset') {
      if (!confirm('この端末のデモを初期状態に戻します（他の人には影響しません）。')) return;
      try { localStorage.removeItem(STORE_KEY); } catch (e) { /* 続ける */ }
      S = fresh(); save(); toast('初期化しました'); go('#/discover'); return;
    }
    if (a === 'heart') {
      if (needAuth(location.hash)) return;
      r = commit(function (s) { return C.sendHeart(s, s.me, to); });
      toast(r.ok ? (r.duplicate ? '今日は送り済みです' : 'いいかもを送りました（あと ' + r.left + ' 回）') : errText(r.error));
    } else if (a === 'star') {
      if (needAuth(location.hash)) return;
      var op = opId(); r = commit(function (s) { return C.sendStar(s, s.me, to, op); });
      if (r.ok && r.mutual && !r.duplicate) { render(); celebrate(to); return; }
      toast(r.ok ? (r.duplicate ? '送り済みです' : r.reply ? 'スターを返しました（無料）' : 'スターを送りました') : errText(r.error));
    } else if (a === 'toggle-like') {
      r = commit(function (s) { return C.toggleLike(s, s.me, el.getAttribute('data-like')); });
      toast(r.ok ? (r.joined ? 'カードに参加しました' : 'カードを外しました') : errText(r.error));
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
    else if (a === 'demo-login') { commit(function (s) { s.auth = s.auth || {}; s.auth[s.me] = 'demo'; return { state: s }; }); afterAuth(); return; }
    else if (a === 'demo-link') { toast('デモのリンクです（外部には移動しません）'); return; }
    else if (a === 'preview-cycle') { UI.previewAs = UI.previewAs === '' || !UI.previewAs ? 'public' : UI.previewAs === 'public' ? 'connected' : ''; render(); return; }
    else if (a === 'share') {
      var sp = C.personBySlug(S, el.getAttribute('data-slug'));
      if (sp && sp.id === S.me) { go('#/published'); return; }
      copyText(publicUrl(sp), 'ページの URL をコピーしました'); return;
    }
    else if (a === 'x') { window.open('https://x.com/intent/post?text=' + encodeURIComponent(document.getElementById('postText').value) + '&url=' + encodeURIComponent(publicUrl(me())), '_blank', 'noopener'); return; }
    else if (a === 'copy') { copyText(publicUrl(me()), 'URL をコピーしました'); return; }
    else if (a === 'copy-text') { copyText(el.getAttribute('data-text'), 'コピーしました'); return; }
    else if (a === 'png') { savePng(me()); return; }
    else if (a === 'add-link' || a === 'del-link' || /^block-/.test(a)) { editLocal(a, +el.getAttribute('data-i')); return; }
    render();
  }
  // 編集中の並び替え・リンクの増減は、いったん入力を拾ってから保存する
  function editLocal(a, i) {
    var f = document.getElementById('editForm');
    var patch = readEdit(f);
    var m = me();
    var blocks = m.blocks.map(function (b) { return { id: b.id, show: b.show }; });
    if (a === 'block-up' && i > 0) { var t = blocks[i - 1]; blocks[i - 1] = blocks[i]; blocks[i] = t; }
    if (a === 'block-down' && i < blocks.length - 1) { var u = blocks[i + 1]; blocks[i + 1] = blocks[i]; blocks[i] = u; }
    if (a === 'block-show') blocks[i].show = !blocks[i].show;
    if (a === 'add-link') patch.links.push({ kind: 'x', label: '新しいリンク', handle: '' });
    if (a === 'del-link') patch.links.splice(i, 1);
    patch.blocks = blocks;
    commit(function (s) { return C.setProfile(s, s.me, s.me, patch, PROF.options); });
    var y = window.scrollY; render(); window.scrollTo(0, y);
  }
  function readEdit(f) {
    var o = PROF.options, fd = {};
    Array.prototype.forEach.call(f.elements, function (el) { if (el.name) fd[el.name] = el.value; });
    var picked = function (name) { return Array.prototype.map.call(f.querySelectorAll('[data-multi="' + name + '"][aria-pressed="true"]'), function (b) { return b.getAttribute('data-v'); }); };
    var vis = {}; C.VIS_KEYS.forEach(function (k) { if (fd['vis_' + k]) vis[k] = fd['vis_' + k]; });
    var links = [];
    Array.prototype.forEach.call(f.querySelectorAll('[data-link]'), function (row) { var i = row.getAttribute('data-link'); links.push({ kind: fd['lk_' + i], label: fd['ll_' + i], handle: fd['lh_' + i] }); });
    return {
      headline: fd.headline, about: fd.about, server: fd.server, ar: fd.ar, worldLevel: fd.worldLevel, since: fd.since, weekday: fd.weekday, holiday: fd.holiday, firstContact: fd.firstContact,
      personality: picked('personality'), playstyle: picked('playstyle'), lookingFor: picked('lookingFor'),
      values: o.valueQuestions.map(function (q, i) { return { q: q, a: fd['val_' + i] || '' }; }).filter(function (v) { return v.a.trim(); }),
      links: links, visibility: vis, _featured: fd.featured, _reason: fd.reason,
    };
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
    var role = e.target.closest('[data-role]');
    if (role) { commit(function (s) { s.me = role.getAttribute('data-role'); return { state: s }; }); closeSheet(true); toast(me().name + 'さんとして操作します'); render(); return; }
    var cat = e.target.closest('[data-cat]'); if (cat) { UI.likeCat = cat.getAttribute('data-cat'); render(); return; }
    var fl = e.target.closest('[data-filter]');
    if (fl) { var k = fl.getAttribute('data-filter'), i = UI.disc.indexOf(k); if (i >= 0) UI.disc.splice(i, 1); else UI.disc.push(k); var y = window.scrollY; render(); window.scrollTo(0, y); return; }
    var cn = e.target.closest('[data-conn]'); if (cn) { go('#/connect/' + cn.getAttribute('data-conn')); return; }
    var mu = e.target.closest('[data-multi]'); if (mu) { mu.setAttribute('aria-pressed', mu.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); return; }
    var a = e.target.closest('[data-act]');
    if (a) { e.preventDefault(); act(a); return; }
    var au = e.target.closest('a[data-auth]');
    if (au && !authed()) { e.preventDefault(); needAuth(au.getAttribute('href')); }
  });
  document.addEventListener('change', function (e) {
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
      if (flags.published && !me().published && needAuth('#/me')) return;
      var was = me().published;
      var r2 = commit(function (s) { return C.setOwnerFlags(s, s.me, s.me, flags); });
      toast(r2.ok ? '保存しました' : errText(r2.error));
      if (r2.ok && flags.published && !was) { go('#/published'); return; }
      var y = window.scrollY; render(); window.scrollTo(0, y);
    }
  });
  document.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target;
    if (f.id === 'inviteForm') {
      var fd = {}; Array.prototype.forEach.call(f.elements, function (el) { if (el.name) fd[el.name] = el.value; });
      var who = C.personBySlug(S, route().arg), op = opId();
      var r = commit(function (s) { return C.sendInvite(s, s.me, who.id, fd, op); });
      toast(r.ok ? '誘いを送りました' : errText(r.error));
      if (r.ok) { UI.conn = 'invites'; go('#/connect/invites'); }
    } else if (f.id === 'editForm') {
      var p = readEdit(f);
      var r2 = commit(function (s) { var x = C.setProfile(s, s.me, s.me, p, PROF.options); return x.ok ? C.setOwnerFlags(x.state, s.me, s.me, { featured: p._featured, reason: p._reason }) : x; });
      toast(r2.ok ? '保存しました' : errText(r2.error));
      if (r2.ok) go('#/p/' + me().slug);
    }
  });
  window.addEventListener('hashchange', function () { closeSheet(true); render(); });

  // ---------- 起動 ----------
  root.innerHTML = '<div class="skeleton"></div><div class="skeleton" style="height:120px"></div>';
  Promise.all([fetch('/assets/seien/demo.json').then(function (r) { return r.json(); }), fetch('/assets/seien/profiles.json').then(function (r) { return r.json(); })]).then(function (d) {
    DEMO = d[0]; PROF = d[1]; S = load(); save();
    if (!location.hash) { var start = root.getAttribute('data-start'); if (start) history.replaceState(null, '', '#/p/' + start); }
    render(); initReal();
  }).catch(function () { root.innerHTML = '<div class="closed">読み込めませんでした。通信を確かめて、もう一度開いてください。</div>'; });
})();

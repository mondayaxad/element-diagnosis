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
  // スターコネクト（実データ）：購入した・届いた相性解析レポートを読む（#/realpair/<注文ID>）。旗 starconnectEnabled の時だけ。
  //   デモの状態（localStorage）は使わない。閲覧の権限はサーバー（/api/starconnect?op=pair-view）が決める
  var SC_CFG = window.__ED_PUBLIC_CONFIG__ || null, SC_ON = !!(SC_CFG && SC_CFG.starconnectEnabled === true);
  var REAL_PAIR = /^#\/realpair\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.exec(location.hash || '');
  if (location.hostname === PRODUCTION_HOST && !SC_ON) { root.innerHTML = '<div class="closed">ただいま準備中です。</div>'; return; }
  // スターコネクト（実データ）：旗が立っている時、この画面はデモではなく、ログイン中の本人のデータで動く（LIVE）。
  //   状態はサーバー（/api/starconnect?op=state）から読み、操作は同じ seien-core の関数名と引数をサーバー（op=apply）へ送る。
  //   サーバーは本人に置き換えて同じ関数を当てる。他の人は、本人に見せてよい形（publicProfile）だけが届く
  var LIVE = { on: SC_ON && !STANDALONE, token: '', account: null, pairSalesOpen: false, busy: 0 };

  var STORE_KEY = 'seien_demo_v4';
  var NEXT_KEY = 'seien_next';
  var CARD_MAKER = '/traveler?from=seien';   // 戻る先を星縁にする
  var DEMO = null, PROF = null, ETI = null, PAIR = null, S = null;
  var REAL = { client: null, user: null, ready: false, error: '' };
  var UI = { sheet: null, edit: false, previewAs: '', conn: 'friends', hearts: 'received', draft: null, s: { mode: 'like', cat: 'ゲーム', elKind: 'fav', el: '', typeEl: 'anemo', type: '', filters: [], dmode: 'similar', dtime: false, dpage: 0 } };
  var EL = [
    { key: 'anemo', ja: '風', color: '#8fd0bd' }, { key: 'geo', ja: '岩', color: '#d9b878' }, { key: 'electro', ja: '雷', color: '#b99be0' },
    { key: 'dendro', ja: '草', color: '#9cc77a' }, { key: 'hydro', ja: '水', color: '#7fb2e6' }, { key: 'pyro', ja: '炎', color: '#e3937a' }, { key: 'cryo', ja: '氷', color: '#acd5e6' },
  ];
  var EL_BY = {}; EL.forEach(function (e) { EL_BY[e.key] = e; });
  var FIELD_LABEL = { server: 'サーバー', ar: '冒険ランク', worldLevel: '世界ランク', since: 'プレイ歴', weekday: '平日の時間', holiday: '休日の時間', diagnosis: '診断', links: 'リンク', gallery: '画像' };

  // ---------- アイコン（細い線画。外部の画像・公式のアイコンは使わない） ----------
  function svg(d, sw) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 1.5) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }
  var I = {
    check: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 1.8),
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
    bag: svg('<path d="M5 8h14l-1.2 11.5a1.5 1.5 0 0 1-1.5 1.5H7.7a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>'),
    layers: svg('<path d="m12 4 8.5 4.5L12 13 3.5 8.5z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5"/>'),
  };
  // 元素のマーク：運営者の支給画像（js/sc-elements.js）。公開ページ（/t/）と同じ形
  var ELI = {}; window.SCElements.keys.forEach(function (k) { ELI[k] = window.SCElements.svg(k); });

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
  function keyOf(p) { return p.elementKey || C.ELEMENT_KEYS[p.element] || p.diagElementKey || 'anemo'; }
  function accentOf(p) { return p.accent || (EL_BY[keyOf(p)] || {}).color || '#9fb4c2'; }
  function litAccent(p) { return C.accentFor(accentOf(p), p.accent ? '' : keyOf(p), !!UI.pageLight); }
  function pac(p) { return ' style="--pac:' + esc(litAccent(p)) + '"'; }
  function av(p, cls) { return '<span class="av' + (cls ? ' ' + cls : '') + '"' + pac(p) + '>' + (ELI[keyOf(p)] || '') + '</span>'; }
  // LIVE：カードの画像はまだ作らない（無地の札にする。壊れた画像を出さない）
  var LIVE_CARD = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b2a36"/><stop offset="1" stop-color="#0d151c"/></linearGradient></defs><rect width="1600" height="900" fill="url(#g)"/></svg>');
  function cardSrc(p) { if (LIVE.on) return p.cardImage || LIVE_CARD; var b = '/assets/seien/card-' + p.slug + '.jpg'; return window.__SEIEN_ASSETS__ ? asset(b) : b + '?v=' + p.publicVersion; }
  // 公開 URL の後ろ：短い ID（6文字・変わらない）。まだ無い間だけ、今までの ID
  function urlId(p) { return p.pid || p.slug; }
  function publicUrl(p) { return STANDALONE ? location.href.split('#')[0] + '#/p/' + p.slug : location.origin + '/t/' + urlId(p); }
  function publicHost(p) { return STANDALONE ? 'このファイル内 #/p/' + p.slug : location.host + '/t/' + urlId(p); }
  function go(hash) { closeSheet(true); if (location.hash === hash) render(); else location.hash = hash; }
  function typeName(code) { return TD && TD.TYPES && TD.TYPES[code] ? TD.TYPES[code].name : ''; }
  function weaponOf(code) { var w = TD && TD.WEAPONS ? TD.WEAPONS.filter(function (x) { return x.code === String(code).slice(2); })[0] : null; return w ? w.ja : ''; }
  function typesOf(elKey) { if (!TD || !TD.TYPES) return []; return Object.keys(TD.TYPES).map(function (k) { return TD.TYPES[k]; }).filter(function (t) { return t.element === elKey; }); }
  // 一覧の小見出し：診断のタイプ（本人が公開している時だけ）か、好きな元素
  function subLabel(p) { return p.diagnosis && p.diagnosis.label ? p.diagnosis.label : p.element ? p.element + '元素' : 'ページは非公開'; }
  var ERR = {
    x_url: 'X は、@ユーザー名かプロフィールのURLで入れてください。', x_form: '@ユーザー名（英数字と _ で15文字まで）か、https://x.com/ から始まるプロフィールのURLを入れてください。', x_post: '投稿のURLではなく、ご自身のプロフィールURLを入力してください。',
    x_host: 'X（https://x.com/…）のプロフィールURLを入力してください。', x_reserved: 'Xの機能のページです。ご自身のプロフィールURLを入力してください。', x_closed: 'いまは新しいXのリンクを登録できません。時間をおいてお試しください。',
    rate_limited: '短い時間に多く送られたため、受け付けられませんでした。時間をおいてお試しください。', too_long: '文字数が多すぎます。', self: '自分のページは通報できません。', not_held: 'このリンクは、いま停止されていません。',
    self_no_diag: '元素診断（ETI v2）を受けると、二人の相性解析を使えます。', subject_no_diag: '相手が元素診断（ETI v2）と連携していないため、詳しい比較はできません。',
    self_old: 'あなたの診断は以前の版のため、詳しい比較に使えません。もう一度診断すると使えます。', subject_old: '相手の診断が以前の版のため、詳しい比較に使えません。',
    self_incomplete: 'あなたの診断に、比べるのに必要な20の項目がそろっていません。もう一度診断すると使えます。', subject_incomplete: '相手の診断に、比べるのに必要な20の項目がそろっていません。', version_mismatch: '二人の診断の採点の版が違うため、同じ意味で比べられません。',
    self_allow: 'この相手との詳細比較を、まだ許可していません。', subject_allow: '相手が詳細比較を許可していません。', not_companion: '旅の仲間になると利用できます。', pair_off: '二人の相性解析は、現在は販売していません（無料の共通点は見られます）。', self_opt_out: '設定で「旅の仲間との相性解析」を止めています。', subject_opt_out: 'この人は相性解析を受け付けていません。', not_eligible: '旅の仲間でなくなったか、販売が止まったため、購入は完了していません（請求はありません。返金は運営が確認します）。', withdrawn: '相手が許可を取り消したか、ページを非公開にしたため、読めなくなりました。',
    theme_locked: 'このテーマは購入すると使えます。試着はできます。', record_changed: '診断の記録が新しくなったため、購入時のレポートは読めません（扱いは運営の確認後に決めます）。', token: '招待リンクを作れませんでした。', expired: 'この招待リンクは期限が切れています。',
    uid: 'UID は9〜10桁の数字で入れてください。', uid_public: '一般公開は、年齢確認が済んだ成人の方だけ選べます。', uid_understood: '一般公開にする時は、確認の項目にチェックを入れてください。', battle: '選べない項目です。', battle_limit: '4つまで選べます。', party: 'キャラクターの選び方を確かめてください（同じキャラは1回まで）。', party_limit: '編成は3つまでです。', care: '選べない項目です。',
    star_limit: '「仲良くしたい」は1日3人までです。また明日どうぞ（届いたものへの返信はできます）。', minor: 'この相手とはリアクションをやり取りできません。', welcome: '選べない値です。', name: '名前を入れてください。', suspended: '現在このページは止められています。',
    no_stars: 'スターの残高がありません。届いたスターへの返信は無料です。', limit: '今日のハートは使い切りました（1日10回）。', not_mutual: '旅の仲間になってから使えます。',
    consent: '相性の利用に同意していない人がいるため、相性は作りません。', forbidden: 'この操作はできません。', unpublished: '公開が停止されています。',
    pending: '支払いの確定を待っています。', withdrawn: '相手が公開を停止したか、相性の利用への同意を取り消したため、本文を表示できません。',
    canceled: 'この購入はキャンセルされました。', input: '目的と時間帯を入れてください。', not_found: '見つかりません。', amount_mismatch: '金額が一致しません。',
    featured: '代表の好きなことは外せません。先に代表を変えてください。',
    image: '画像を保存できませんでした（JPEG/WebP・1枚150KBまで）。', image_count: '画像はページ全体で11枚まで（ギャラリーは3枚まで）です。使っていない画像を外すと追加できます。', illust_count: 'イラスト・画像（ギャラリーと画像のブロック）は、ページ全体で3枚までです。どれかを外すと追加できます。', image_works: '写真付きで大きく紹介できるのは3件までです。',
    self_selected: '自分で選んだタイプからは、ETI情報を作りません。', old_version: '旧版の診断からは、ETI情報を作りません。', missing: 'ETI情報を作れる診断の記録がありません。',
    no_diagnosis: '元素診断（100問）を受けると作れます。', age: '成年の確認ができていないため、この機能は使えません。', consent_version: '提供の確認が古い版のため、いまは購入できません。',
    owned: '購入済みです。', storage: '画像の合計が上限を超えます。使っていない画像を消してください。', block_count: 'ブロックはこれ以上追加できません。', design: '選べない見た目です。', kind: '選べない種類です。', hidden: 'タイプは公開されていません。', no_type: 'タイプがありません。', auth: 'ログインが必要です。', blocked: 'この相手とは操作できません。', member: '会員（ETI DISCOVERY）の機能です。', daily_limit: '今日の詳細相性は使いました（日本時間の0時に戻ります）。',
    used: '今回の祈りは済んでいます。', shards: '星の欠片が足りません。', not_owned: 'まだ持っていません。', not_for_sale: '購入できない装飾です。', invites_off: '相手は招待を受け付けていません。',
    reason: '理由を選んでください。', version: '確認した文言の版が古くなっています。もう一度確認してください。', needs_show: '先に「診断タイプを表示」をオンにしてください。', not_linked: '相互リンクではありません。',
    not_sellable: 'いまは購入できません。', preparing: 'この機能は準備中です。', not_supported: 'この機能は準備中です。', profile_required: '先にページを作ってください。', too_large: '内容が多すぎて保存できません。', refund_due: '購入は成立しませんでした（返金の対象）。',
  };
  function errText(e) { return e === 'sample' ? '見本のため、支払いの画面には進みません。' : ERR[e] || '操作できませんでした。'; }
  function heartSent(to) { return S.hearts.some(function (x) { return x.from === S.me && x.to === to && x.day === sendDay(); }); }
  function starSent(from, to) { return S.starTransfers.some(function (x) { return x.from === from && x.to === to; }); }
  function heartsLeft() { return S.heartDailyLimit - S.hearts.filter(function (x) { return x.from === S.me && x.day === sendDay(); }).length; }
  // 活動時間の言い方（開始時刻から）
  function rhythm(hours) {
    var m = /^(\d{1,2})/.exec(String(hours || '')); if (!m) return '';
    var h = +m[1]; return h >= 5 && h < 11 ? '朝型' : h < 17 ? '昼型' : h < 21 ? '夕方' : '夜型';
  }
  function firstPlatform(p) { return String(p.platform || '').split(/\s*\/\s*/)[0] || ''; }

  // ---------- 保存（この端末だけ） ----------
  function fresh() { var s = C.initialState(DEMO, { sessionId: sid(), me: 'B', profiles: PROF, store: ETI }); s.guest = true; return seedR38(seedR36(C.ensureCommerce(s))); }
  function load() {
    if (LIVE.on) return S;
    try { var raw = localStorage.getItem(STORE_KEY); if (raw) { var s = JSON.parse(raw); if (s && s.v === 1 && s.people && s.visits && s.etiPurchases) return seedR38(seedR36(C.ensureCommerce(s))); } } catch (e) { /* 読めなければ初期化 */ }
    return fresh();
  }
  // 第36回より前に保存した端末にも、見本の協力者（透）の共有確認を一度だけ入れる（架空）
  // 第38回：透は最新の記録で通常・完全を共有、過去の記録は s6p の通常だけ共有（s6q は共有しない）
  function seedR38(s) {
    if (s.r38 || !s.people.S6) return s;
    var o = { confirmed: true, terms: C.SHARE_TERMS_VERSION, day: 'seed' }, x = s;
    [['shared_full', ''], ['shared_basic', 's6p']].forEach(function (a) { if (!C.shareConsentOf(x, 'S6', a[0], a[1])) { var r = C.setShareConsent(x, ETI, 'S6', 'S6', a[0], true, Object.assign({ record: a[1] }, o)); if (r.ok) x = r.state; } });
    x.r38 = 1; return x;
  }
  function seedR36(s) { if (s.r36) return s; s.r36 = 1; if (s.people.S6 && !C.shareConsentOf(s, 'S6', 'shared_basic')) { var r0 = C.setShareConsent(s, ETI, 'S6', 'S6', 'shared_basic', true, { confirmed: true, terms: C.SHARE_TERMS_VERSION, day: 'seed' }); if (r0.ok) { r0.state.r36 = 1; return r0.state; } } return s; }
  function save() { if (LIVE.on) return; try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* 保存できなくても画面は続ける */ } }
  // 複数タブで同時に操作しても重ならないよう、最新の状態を読み直してから1つの操作を当てる
  function commit(fn) {
    if (LIVE.on) return liveCommit(fn);
    S = load(); var r = fn(S); if (r && r.state) { S = r.state; save(); } return r || {};
  }
  // ---------- LIVE：操作を記録してサーバーへ ----------
  //   画面の中で seien-core の関数を呼んだ時、状態を変えたもの（結果に state があり ok）を名前と引数で記録する。
  //   サーバーで受け付ける操作だけ送る。受け付けない操作（画像・招待・装飾の購入など）は「準備中」にして、状態を変えない
  var LIVE_FNS = { setReactVis: 1, setProfileTags: 1, setGames: 1, setShared: 1, setProfile: 1, setOwnerFlags: 1, setMood: 1, setWelcome: 1, setHighlights: 1, setDesign: 1, setBattle: 1, setParties: 1, setSpot: 1, setTogether: 1, setInteraction: 1, updateBlock: 1, addBlock: 1, removeBlock: 1, completeSetup: 1, applyStarter: 1, toggleLike: 1, setAvatar: 1, setAgeGender: 1, setX: 1,
    sendHeart: 2, sendStar: 2, withdrawReaction: 2, block: 2, unblock: 2, reportAbuse: 2 };
  var LOCAL_FNS = { markRowsSeen: 1, markBenefitSeen: 1, recordView: 1, saveSearch: 1, setPhase2Preview: 1, mute: 1 };
  function liveCommit(fn) {
    var C0 = C, calls = [], media = [], depth = 0, rec = Object.create(C0);
    Object.keys(C0).forEach(function (k) {
      if (typeof C0[k] !== 'function') return;
      rec[k] = function () {
        var args = Array.prototype.slice.call(arguments);
        if (depth) return C0[k].apply(C0, args);
        depth++; var r; try { r = C0[k].apply(C0, args); } finally { depth--; }
        if (r && typeof r === 'object' && r.state && r.ok && args[0] && args[0].people) {
          // プロフィール画像・表紙：画像は別に送る（サーバーが Storage に置く）。ギャラリーなどの画像はまだ受け付けない
          if (k === 'addMedia') { if (args[4] === 'avatar' || args[4] === 'banner') { media.push({ kind: args[4], data: args[3] }); return r; } return { state: args[0], ok: false, error: 'preparing' }; }
          if (LIVE_FNS[k]) calls.push({ fn: k, args: JSON.parse(JSON.stringify(k === 'setProfile' ? args.slice(1, 4) : args.slice(1))) });
          else if (!LOCAL_FNS[k]) return { state: args[0], ok: false, error: 'preparing' };
        }
        return r;
      };
    });
    var out;
    C = rec;
    try { out = fn(S); } finally { C = C0; }
    var prev = S; LIVE.job = null;
    if (out && out.state) { S = out.state; if (out.ok && calls.length) liveSend(calls, prev); if (out.ok && media.length) media.forEach(liveMediaSend); }
    return out || {};
  }
  function liveToken() {
    if (!REAL.client) return Promise.resolve('');
    return REAL.client.auth.getSession().then(function (r) { return r && r.data && r.data.session ? r.data.session.access_token : ''; });
  }
  function liveApi(op, body) {
    return liveToken().then(function (tok) {
      if (!tok) { location.replace('/mypage.html'); return { status: 401, j: { error: 'login_required' } }; }
      LIVE.uid = jwtSub(tok);
      return fetch('/api/starconnect?op=' + op, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify(body || {}) })
        .then(function (res) { return res.json().catch(function () { return {}; }).then(function (j) { return { status: res.status, j: j }; }); });
    });
  }
  // 1つずつ順に送る（同じ本人の行を続けて書くため）
  var liveQueue = Promise.resolve();
  //   サーバーは1回に4件まで（交流の操作は1件ずつ）。それより多い時は順に分けて送る（5件目以降を落とさない）
  function liveBatches(calls) {
    var out = [], cur = [];
    calls.forEach(function (c) {
      if (LIVE_FNS[c.fn] === 2) { if (cur.length) out.push(cur); cur = []; out.push([c]); return; }
      cur.push(c); if (cur.length === 4) { out.push(cur); cur = []; }
    });
    if (cur.length) out.push(cur);
    return out;
  }
  // 送った操作が確定した後にすること（「伝えました」・旅の仲間の案内・計測）。LIVE 以外はその場で
  function whenSent(fn) { if (LIVE.on && LIVE.job) LIVE.job.done = fn; else fn(); }
  function pendKey(c) { return c.fn === 'sendStar' ? 'star:' + c.args[1] : c.fn === 'sendHeart' ? 'heart:' + c.args[1] : c.fn === 'withdrawReaction' ? c.args[1] + ':' + c.args[2] : ''; }
  function liveSend(calls, prev) {
    var social = calls.some(function (c) { return LIVE_FNS[c.fn] === 2; });
    var parts = liveBatches(calls), job = LIVE.job = { done: null }, after = S;
    var keys = calls.map(pendKey).filter(Boolean);
    LIVE.pend = LIVE.pend || {}; keys.forEach(function (k) { LIVE.pend[k] = 1; });
    var end = function () { if (job.over) return; job.over = true; LIVE.busy--; keys.forEach(function (k) { delete LIVE.pend[k]; }); };
    LIVE.busy++;
    liveQueue = liveQueue.then(function () {
      var i = 0;
      function next(prev) {
        if (prev && (!prev.j || !prev.j.ok)) return prev;
        if (i >= parts.length) return prev;
        return liveApi('apply', { calls: parts[i++] }).then(next);
      }
      return next(null);
    }).then(function (x) {
      if (!x || !x.j || !x.j.ok) {
        end(); toast(errText(x && x.j && x.j.error) + '（保存されていません）');
        if (social && S === after) S = prev;   // 送れなかった反応は、押す前の状態へ戻す（もう一度押せる）
        return liveLoad().then(social ? rerenderKeep : render, function () { rerenderKeep(); });
      }
      if (social || parts.length > 1) return liveLoad().then(null, function () { LIVE.stale = true; }).then(function () { end(); rerenderKeep(); if (job.done) job.done(); });
      if (x.j.pid && S && S.people[S.me]) { S.people[S.me].pid = x.j.pid; rerenderKeep(); }   // はじめて公開した時の短い URL
      end(); if (job.done) job.done();
    }).catch(function () {
      end(); if (social && S === after) S = prev;
      toast(social ? '通信できませんでした。もう一度お試しください。' : '通信できませんでした。保存されていない可能性があります。');
      if (social) rerenderKeep();
    });
  }
  // 画像を送る（media-put）。送れたら、署名付きの URL で描き直す
  function liveMediaSend(m) {
    LIVE.busy++;
    liveQueue = liveQueue.then(function () { return liveApi('media-put', m); }).then(function (x) {
      LIVE.busy--;
      if (!x.j || !x.j.ok) toast(errText(x.j && x.j.error) + '（画像は保存されていません）');
      return liveLoad().then(function () { rerenderKeep(); });
    }).catch(function () { LIVE.busy--; toast('通信できませんでした。画像は保存されていない可能性があります。'); });
  }
  function liveState(d) {
    var st = C.ensureCommerce(C.initialState({ people: d.people, catalog: (DEMO && DEMO.catalog) || {}, initialState: (DEMO && DEMO.initialState) || {} }, { me: d.me }));
    st.hearts = d.rel.hearts || []; st.starTransfers = d.rel.starTransfers || []; st.withdrawn = d.rel.withdrawn || []; st.blocks = d.rel.blocks || [];
    st.seq = [0].concat(st.hearts.map(function (h) { return h.at | 0; }), st.starTransfers.map(function (t) { return t.at | 0; })).reduce(function (a, b) { return Math.max(a, b); }) + 1;
    var pv = st.people[d.me]; if (pv) pv.publicVersion = d.account.publicVersion | 0;
    // 診断タイプの表示の許可は、サーバーが本人の選択（showDiagnosis・原則公開）で決めて渡す。画面の ETI の同意（デモ用）で隠さない
    if (st.eti && st.eti.people) Object.keys(st.people).forEach(function (id) { var e = st.eti.people[id], dg = st.people[id].diagnosis; if (e && e.consent) e.consent.show = !!(dg && dg.consented && dg.label); });
    st.guest = false; st.auth = {}; st.auth[d.me] = 'real';
    return st;
  }
  // 共有 URL などから他の人のページ（#/p・#/pair・#/compat）を開いた時は、その人の slug も渡す（紹介に載っていない・つながりのない公開ページも開けるように）
  function liveSlug() { var m = /^#\/(?:p|pair|compat|theirreport)\/([a-z0-9][a-z0-9-]{0,62})$/i.exec(location.hash || ''); return m ? m[1] : ''; }
  function liveLoad() {
    var sl = liveSlug();
    return liveApi('state', sl ? { slug: sl } : {}).then(function (x) {
      if (!x.j || !x.j.ok) throw new Error(x.j && x.j.error || 'state');
      LIVE.account = x.j.account; LIVE.pairSalesOpen = !!x.j.pairSalesOpen; LIVE.fresh = x.j.fresh || []; LIVE.loadedAt = Date.now(); LIVE.stale = false;
      LIVE.reportSalesOpen = !!x.j.reportSalesOpen; LIVE.repAccept = {}; LIVE.accept = {}; x.j.people.forEach(function (p) { if (p.pairAccept) LIVE.accept[p.id] = p.pairAccept; if (p.reportAccept) LIVE.repAccept[p.id] = true; });   // 相性解析を受け付けている人
      S = liveState(x.j);
      try { S.mutes = JSON.parse(localStorage.getItem('sc_hide_v1:' + S.me) || '[]').filter(function (id) { return typeof id === 'string'; }).map(function (id) { return { by: S.me, target: id }; }); } catch (e) { S.mutes = []; }   // 非表示にした人（この端末に残す）
    });
  }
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
    // 第38回：購入の途中なら、同じ端末の戻り先が消えていても（別タブ・再ログイン）期限内の購入意図から同じ購入へ戻す
    var it = loadIntent();
    if (it && (!n || n.indexOf('#/buy/') === 0)) { n = intentHash(it); mlog('auth_return', { entry: it.from || 'direct', product: it.key }); }
    if (n.indexOf('#/buy/') === 0) clearIntent();
    go(/^#\/[\w\/%\-.:]*$/.test(n) ? n : '#/me');
  }
  function initReal() {
    var cfg = window.__ED_PUBLIC_CONFIG__;
    if (!cfg || !window.supabase || typeof window.supabase.createClient !== 'function') { REAL.ready = true; REAL.error = 'config'; return; }
    try {
      REAL.client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
      REAL.client.auth.getSession().then(function (r) {
        REAL.user = r && r.data && r.data.session ? r.data.session.user : null; REAL.ready = true;
        // 第38回：実アカウントでログインした人を、デモの人物（澪）として続けない。デモの役と実ユーザーを分け、実ユーザーの購入はサーバー接続まで止める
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
    var budget = C.MEDIA_LIMITS.totalKB * 1024, pct = Math.min(100, Math.round(used / budget * 100));
    return '<div class="panel"><div class="meter"><i style="width:' + pct + '%"></i></div><p class="faint">画像 ' + Math.round(used / 1024) + 'KB ／ ' + C.MEDIA_LIMITS.totalKB + 'KB（ギャラリー ' + m.gallery.length + '／' + L.galleryMax + '枚）。' +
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
  function openSheet(html) {
    // つながりでは、閉じた時に戻す先（押したボタン）を覚える
    var ae = document.activeElement; if (S && cxOn() && ae && root.contains(ae) && ae.getAttribute('data-act')) UI.focusKey = { act: ae.getAttribute('data-act'), to: ae.getAttribute('data-to') || '' };
    UI.sheet = html; paintSheet();
  }
  function closeSheet(silent) { UI.sheet = null; UI.draft = null; if (UI.themeDraft) { UI.themeDraft = ''; if (!silent) { rerenderKeep(); return; } } if (!silent) paintSheet(); else { var o = document.getElementById('sheet'); if (o) o.innerHTML = ''; } syncInert(); }
  function paintSheet() {
    var host = document.getElementById('sheet');
    if (!host) { host = document.createElement('div'); host.id = 'sheet'; document.body.appendChild(host); }
    host.innerHTML = UI.sheet ? '<div class="sheet-back" data-act="close-sheet"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>' + UI.sheet + '</div>' : '';
    if (S) syncInert();
    if (CS && csAlive()) { document.getElementById('csPost').value = (UI.csText || {}).text || ''; csFit(); csPaint(); }   // 読み直しで描き直しても、書き換えた文と進み具合を残す
    if (UI.sheet && S && cxOn()) { var sb = host.querySelector('.sheet'), st = sb.querySelector('.sheet-t'); if (st) { st.id = 'sheetT'; sb.setAttribute('aria-labelledby', 'sheetT'); } sb.tabIndex = -1; sb.focus({ preventScroll: true }); }
  }
  function demoRoles() {
    var rows = '<button class="frow as-btn" data-role="G"><span class="av guest">' + I.user + '</span><span class="t"><b>はじめて訪れた人' + (S.guest ? ' <span class="tag">操作中</span>' : '') + '</b><span>未登録。旅人カードの作成から始まります</span></span></button>';
    rows += ['A', 'B', 'C', 'N', 'S6'].filter(function (k) { return person(k); }).map(function (k) {
      var p = person(k);
      return '<button class="frow as-btn" data-role="' + k + '"' + pac(p) + '>' + av(p) + '<span class="t"><b>' + esc(p.name || 'カードを作ったばかりの人') + (!S.guest && k === S.me ? ' <span class="tag">操作中</span>' : '') + '</b><span>' + esc(k === 'N' && !p.setupDone ? '旅人カードはある。プロフィールはこれから（初回作成を試す）' : p.headline) + '</span></span></button>';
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
  // カードの編集画面へ。すでにカードがある・未診断の時だけ edit=1（作成画面が元素診断の案内を出す。新しく作る時は出さない）
  function cardEditHref(m) { return CARD_MAKER + (LIVE.on && m && (hasCard(m) || localCardPreview()) ? '&edit=1' + (LIVE.account && LIVE.account.hasDiagnosis ? '&dg=1' : '') : ''); }
  function makerLink(label, cls) { return STANDALONE ? '<button class="' + cls + '" data-act="maker">' + label + '</button>' : '<a class="' + cls + '" href="' + esc(cardEditHref(guest() ? null : me())) + '">' + label + '</a>'; }
  function realm(k, ja, en, sub, href) { return '<a class="realm" href="' + href + '"><span class="realm-emb">' + EMB[k] + '</span><span class="en">' + en + '</span><b>' + ja + '</b><span class="sub">' + sub + '</span></a>'; }
  V.card = function () {
    if (guest()) {
      var sample = person('A');
      var h = '<div class="page hero">' +
        '<p class="kicker">星 縁</p><h1 class="hero-t">自分らしさが、<br>旅の縁になる。</h1><p class="hero-l">好きなもの、推し、価値観、作品。<br>あなたの世界を、ひとつのページに。</p>' +
        '<figure class="hero-card"' + pac(sample) + '><img src="' + esc(cardSrc(sample)) + '" alt="旅人カードの見本"><figcaption>旅人カードの見本</figcaption></figure>' +
        makerLink(I.card + '自分のカードを作る', 'btn block') +
        '<p class="faint center">無料・ログインなしで、1分ほどで作れます。</p><a class="btn line block" href="#/login">作った方はログイン</a>' +
        '<h2 class="sec-title">見本のページ</h2><p class="faint">カードを作ると、こんなページも一緒にできあがります。</p>' + showcase() +
        '</div>';
      return { title: '', body: h };
    }
    if (!F('search')) { history.replaceState(null, '', '#/me'); return V.me(); }   // 第1段階：カードはマイページで見る・直す
    var m = me();
    var h2 = '<div class="page"><p class="kicker">STEP 01　自己表現</p><h1 class="ttl">旅人カード</h1>' +
      '<figure class="hero-card mine"' + pac(m) + '><img src="' + esc(cardSrc(m)) + '" alt="' + esc(m.name) + 'の旅人カード"></figure>' +
      '<div class="row">' + makerLink(I.edit + 'デザインを編集', 'btn line') + '<button class="btn line" data-act="png">' + I.download + '画像を保存</button></div>' +
      '<a class="btn block" href="#/published">' + I.share + 'X で共有する</a>' +
      '<h2 class="sec-title">カードに載っている内容</h2><dl class="facts">' +
      '<dt>名前</dt><dd>' + esc(m.name) + '</dd><dt>元素</dt><dd>' + esc(m.element) + '</dd><dt>活動時間</dt><dd>' + esc(m.hours) + '</dd><dt>プレイ環境</dt><dd>' + esc(m.platform) + '</dd><dt>好きなこと</dt><dd>' + esc(m.likes.slice(0, 3).map(function (l) { return '#' + l; }).join('　')) + '</dd></dl>' +
      '<p class="faint">年齢・性別・UID はカードに入りません。名前・ひとこと・好きなキャラ・好きなこと・活動時間は、公開ページと共通です（同じことを二度入力しません）。</p>' +
      '<button class="btn line block" data-act="shared-edit">' + I.edit + '共通の情報を直す（カードとページの両方に反映）</button>' +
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
    var h = '<div class="page"><p class="kicker">SHARE</p><h1 class="ttl">カードとページを共有</h1>' +
      '<figure class="hero-card mine"' + pac(m) + '><img src="' + esc(cardSrc(m)) + '" alt=""></figure>' +
      '<div class="urlbox">' + I.globe + '<span id="pubUrl">' + esc(url) + '</span><button class="btn line small" data-act="copy">コピー</button></div>' +
      '<button class="btn block" data-act="share-x">' + IX + 'でカードをシェア</button>' +
      '<div class="row"><button class="btn line" data-act="png">' + I.download + '画像を保存</button><a class="btn line" href="' + esc(STANDALONE ? '#/p/' + m.slug : '/t/' + urlId(m)) + '"' + (STANDALONE ? '' : ' target="_blank" rel="noopener"') + '>' + I.eye + (STANDALONE ? 'ページを確認' : '共有ページを開く') + '</a></div>' +
      '<p class="faint">' + (hasCard(m) ? 'URL だけでもカード画像付きで表示されます。' : 'カードを保存すると、URL にカードの画像が付きます。') + '公開ページと画像には、年齢・性別など公開を許可していない情報は入りません。</p></div>';
    return { title: '共有', back: '#/card', body: h };
  };


  // ② マイページ（自分に関する情報の総合入口）。診断の記録・解析レポート・公開ページ・つながりへ
  function recordsOf(id) { var r = ((PROF.records || {})[id] || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }); return S ? C.applySelfGrants(S, id, r) : r; }   // 第38回：Preview のテスト購入（自分の解析）を記録に反映
  function reportsOf(id) { return (PROF.reportsOwned || {})[id] || []; }
  function emblem(r, cls) { return '<img class="emblem' + (cls ? ' ' + cls : '') + '" src="' + esc(emblemSrc(r.kind, r.element, C.proofTier(r))) + '" alt="' + esc(r.element) + 'の記録章">'; }
  function kindLabel(r) { return r.kind === 'jagan' ? '邪眼診断' : '元素診断'; }
  function dateJa(d) { return String(d).replace(/-/g, '.'); }
  function partsHtml(r) {
    var ec = (EL_BY[C.ELEMENT_KEYS[r.element]] || {}).color || '#a9b5be';
    var cols = [ec, r.aspects ? r.aspects[r.aspects.length - 1].color : '#c9b6e6', r.faction ? '#8fb6e8' : ec];
    if (r.kind === 'jagan') cols[1] = '#f0b8c8';
    return r.parts.map(function (t, i) { return '<span style="color:' + cols[i] + '">' + esc(t) + '</span>'; }).join('<i>×</i>');
  }
  V.me = function () {
    if (guest() && !F('search')) return V.card();
    if (guest()) {
      return { title: '', body: '<div class="page"><p class="kicker">MY PAGE</p><h1 class="ttl">自分のページを持つ</h1><p class="muted">診断の記録、旅人カード、公開ページ、つながり。あなたに関するものを、ひとつのアカウントにまとめます。</p>' +
        '<div class="ghost-page"><div class="gp-card"></div><div class="gp-l w60"></div><div class="gp-l w40"></div><div class="gp-l"></div><div class="gp-l w80"></div></div>' +
        makerLink(I.card + 'まず旅人カードを作る', 'btn block') + '<a class="btn line block" href="#/login">ログインして自分のページへ</a><a class="btn quiet block" href="#/p/aster">見本のページを見る</a></div>' };
    }
    if (!F('interaction')) return meProfile();   // 第1段階：マイページ＝自分のプロフィール（meHome は前回の形として残す）
    var m = me(), recs = recordsOf(m.id), latest = recs[0], ib = C.inbox(S, S.me);
    var tn = m.diagnosis && m.diagnosis.label;
    var h = '<div class="page mypage"' + pac(m) + '><p class="kicker">MY PAGE</p>' +
      '<div class="mp-id">' + av(m, 'md') + '<div><h1 class="mp-name">' + esc(m.name) + '</h1><span class="mp-type">' + esc(tn || (m.element + 'の元素')) + '</span></div></div>' +
      (F('badges') ? '<a class="mp-badges" href="#/collection">' + C.badgesOf(S, m.id).slice(0, 4).map(function (b) { return badgeIcon(b, true); }).join('') + '<span>' + (C.titleOf(S, m.id) ? esc(C.titleOf(S, m.id)) + '・' : '') + '証 ' + C.badgesOf(S, m.id).length + '</span>' + I.chev + '</a>' : '') +
      proofsStrip(m, true) +
      '<div class="mp-actions"><a class="act" href="#/profile/edit">' + I.edit + 'プロフィールを編集</a><a class="act" href="#/card">' + I.card + 'カード編集</a><a class="act" href="#/published">' + I.share + '共有する</a></div>' +
      '<div class="hub">' +
      '<a class="hub-i" href="#/records"><span class="hub-emb">' + EMB.self + '</span><b>診断の記録</b><span>' + recs.length + ' 件</span></a>' +
      '<a class="hub-i" href="#/reports"><span class="hub-emb">' + EMB.eti + '</span><b>解析レポート</b><span>' + (reportsOf(m.id).length + C.typeReportsOf(S, S.me).length + (F('interaction') ? ib.purchases.filter(function (p) { return p.status === 'paid'; }).length : 0) + (F('eti_individual') ? S.etiPurchases.filter(function (p) { return p.buyer === S.me && p.status === 'paid'; }).length : 0)) + ' 件</span></a>' +
      '<a class="hub-i" href="#/profile"><span class="hub-emb">' + EMB.express + '</span><b>公開ページ</b><span>' + (m.published ? '公開中' : '非公開') + '</span></a>' +
      (F('interaction') ? '<a class="hub-i" href="#/connect/friends"><span class="hub-emb">' + EMB.meet + '</span><b>つながり</b><span>仲間 ' + ib.connections.length + ' 人</span></a>' : '<a class="hub-i" href="#/proofinfo"><span class="hub-emb">' + EMB.eti + '</span><b>診断の証</b><span>公開 ' + C.proofsFor(S, m.id, m.id, recs).filter(function (x) { return x.public; }).length + '</span></a>') + '</div>';
    if (latest) {
      h += '<div class="sec-label"><span class="en">LATEST RECORD</span><span class="ja">最新のあなた</span></div>' +
        '<a class="latest" href="#/records">' + emblem(latest) + '<span class="t"><span class="meta">' + kindLabel(latest) + '　' + dateJa(latest.date) + '</span><b>' + esc(latest.label) + '</b><span class="parts">' + partsHtml(latest) + '</span></span></a>' +
        '<a class="more-link" href="#/records">これまでの記録を見る' + I.chev + '</a>';
    } else {
      h += '<div class="sec-label"><span class="en">LATEST RECORD</span><span class="ja">最新のあなた</span></div><div class="latest empty-latest"><span class="t"><b>まだ記録がありません</b><span class="meta">元素診断を受けると、ここに記録章が並びます。</span></span></div>';
    }
    h += '<div class="sec-label"><span class="en">YOUR CARD</span><span class="ja">旅人カード</span></div><a class="mini-card" href="#/card"><img src="' + esc(cardSrc(m)) + '" alt="' + esc(m.name) + 'の旅人カード"></a>' +
      (F('eti_individual') ? '<div class="mp-links"><a href="#/eticonsent">' + EMB.eti + 'ETI情報の提供</a><a href="#/plans">' + I.spark + '商品と購入</a><a href="#/collection">' + I.star + '証と装飾</a></div>' : '<div class="mp-links"><a href="#/eticonsent">' + EMB.eti + 'タイプの表示</a><a href="#/reports">' + I.book + 'ETI特性レポート</a></div>') +
      '<p class="faint center">記録・購入状態は見本データです（既存マイページは未変更）。</p></div>';
    return { title: '', body: h, accent: litAccent(m) };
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
          '<div class="rec-body">' + emblem(r) + '<p><b>' + esc(r.code) + '　' + esc(r.label) + '</b><br>' + kindLabel(r) + 'の記録。' + (r.insight ? '解析レポートを購入済みです。' : '解析レポートは未購入です。') + '</p></div>' + (r.noText || C.proofTier(r) === 'complete' ? '' : buyBtn(r.insight ? 'self_complete' : 'self_insight', { record: r.id }, 'records', { cls: 'btn line block' })) + '</details>';
      }).join('');
    } else h += emptyState(I.book, 'まだ記録がありません。');
    h += '<div class="rediag"><p class="en">RE-DIAGNOSIS</p><p>今のあなたは、あの日と同じだろうか。</p>' + (STANDALONE ? '<button class="btn line block" data-act="rediag">もう一度、診断する</button>' : '<a class="btn line block" href="/">もう一度、診断する</a>') +
      '<p class="faint">新しい診断は、今のあなたの新しい記録として別に保存されます。これまでの記録と、購入済みの解析レポートはそのまま残ります。</p></div>' +
      '<p class="faint center">この画面は既存マイページの「あなたの記録」を統合後の配置で見せる見本です。実装時は既存の記録・記録章・購入状態をそのまま読みます。</p></div>';
    return { title: '診断履歴', back: F('interaction') ? '#/me' : '#/archive', body: h };
  };
  // 解析レポート（元素・邪眼・相性の購入済み）
  V.reports = function () {
    if (needAuth('#/reports')) return null;
    var m = me(), recs = recordsOf(m.id), owned = reportsOf(m.id), ib = C.inbox(S, S.me);
    var eti = S.etiPurchases.filter(function (x) { return x.buyer === S.me && x.status === 'paid'; });
    var seen = {}; eti = eti.filter(function (x) { var k = x.subject; var deep = C.etiOwned(S, S.me, k); if (seen[k]) return false; seen[k] = deep; return true; });
    var unl = S.memberUnlocks.filter(function (u) { return u.who === S.me; });
    var h = '<div class="page"><p class="kicker">INSIGHTS</p><h1 class="ttl">解析レポート</h1>';
    h += '<div class="sec-label"><span class="en">SELF</span><span class="ja">自己解析</span></div>' + (owned.length ? '<div class="flist">' + owned.map(function (o) { var r = recs.filter(function (x) { return x.id === o.record; })[0] || {}; return '<div class="frow"><a href="#/reports" data-act="open-insight">' + (r.element ? emblem(r, 'sm') : '') + '<span class="t"><b>' + esc(o.title) + '</b><span>' + esc(r.label || '') + '・' + dateJa(r.date || '') + '</span></span>' + I.chev + '</a></div>'; }).join('') + '</div>' : '<p class="faint">まだありません。</p>');
    var trs = C.typeReportsOf(S, S.me);
    h += '<div class="sec-label"><span class="en">ETI TYPE</span><span class="ja">ETI特性レポート</span></div>' + (trs.length ? '<div class="flist">' + trs.map(function (code) { return '<div class="frow"><a href="#/tr/' + esc(code) + '"><span class="tr-emb sm">' + EMB.eti + '</span><span class="t"><b>' + esc(typeName(code)) + 'の特性レポート</b><span>35タイプ共通・5章</span></span>' + I.chev + '</a></div>'; }).join('') + '</div>' : '<p class="faint">まだありません。旅人のページの「この人への理解を深める」から。</p>');
    if (F('eti_individual')) h += '<div class="sec-label"><span class="en">ETI</span><span class="ja">ETI情報</span></div>' + (eti.length ? '<div class="flist">' + eti.map(function (x) { var o = person(x.subject); return friendRow(x.subject, (C.etiOwned(S, S.me, x.subject) === 'eti_deep' ? '完全なETI情報' : '詳細なETI情報'), '<a class="btn line small" href="#/eti/' + esc(o.slug) + '">読む</a>'); }).join('') + '</div>' : '<p class="faint">まだありません。旅人のページの「ETI情報」から。</p>');
    if (F('interaction') || F('compat')) h += '<div class="sec-label"><span class="en">RESONANCE</span><span class="ja">詳細相性レポート</span></div>' + (ib.purchases.length || unl.length ? '<div class="flist">' + ib.purchases.map(function (p) {
      return friendRow(p.subject, yen(p.amountJPY) + '・' + ({ paid: '購入済み', pending: '確定待ち', canceled: 'キャンセル' })[p.status], p.status === 'paid' ? '<a class="btn line small" href="#/report/' + esc(p.id) + '">読む</a>' : p.status === 'pending' ? '<a class="btn line small" href="#/checkout/' + esc(p.id) + '">手続きへ</a>' : '');
    }).join('') + unl.map(function (u) { return friendRow(u.subject, '会員の詳細相性・' + esc(u.day), '<a class="btn line small" href="#/resonance/' + esc(person(u.subject).slug) + '">読む</a>'); }).join('') + '</div>' : '<p class="faint">まだありません。</p>');
    var prs = C.pairReportsOf(S, S.me);
    h += '<div class="sec-label"><span class="en">PAIR</span><span class="ja">二人の相性解析</span></div>' + (prs.length ? '<div class="flist">' + prs.map(function (p) { var o = p.buyer === S.me ? p.subject : p.buyer; return friendRow(o, yen(p.amountJPY) + '・購入済み' + (p.buyer === S.me ? '' : '（相手が購入）'), '<a class="btn line small" href="#/pairreport/' + esc(p.id) + '">読む</a>'); }).join('') + '</div>' : '<p class="faint">まだありません。旅人のページの「二人の共通点を見る」から。</p>');
    return { title: '購入済みレポート', back: F('interaction') ? '#/me' : '#/archive', body: h + '</div>' };
  };

  // 公開ページ（自分のプロフィール。眺めながら直接編集）
  V.profile = function (arg) {
    if (!F('interaction') && !guest()) { if (arg === 'edit') { UI.edit = true; UI.previewAs = ''; } history.replaceState(null, '', '#/me'); return V.me(); }
    if (arg === 'edit') { UI.edit = true; UI.previewAs = ''; history.replaceState(null, '', '#/profile'); }
    if (guest()) {
      return { title: '', body: '<div class="page"><p class="kicker">MY PROFILE</p><h1 class="ttl">自分のページを持つ</h1><p class="muted">旅人カードを表紙に、自己紹介・好きなこと・価値観・作品・SNS をまとめた、あなたのページができます。</p>' +
        '<div class="ghost-page"><div class="gp-card"></div><div class="gp-l w60"></div><div class="gp-l w40"></div><div class="gp-l"></div><div class="gp-l w80"></div></div>' +
        makerLink(I.card + 'まず旅人カードを作る', 'btn block') + '<a class="btn line block" href="#/login">ログインして自分のページへ</a><a class="btn quiet block" href="#/p/aster">見本のページを見る</a></div>' };
    }
    var m = me();
    var p = C.publicProfile(S, m.id, m.id, UI.previewAs || undefined) || C.publicProfile(Object.assign({}, S, { people: Object.assign({}, S.people, (function () { var o = {}; o[m.id] = Object.assign({}, m, { published: true }); return o; })()) }), m.id, m.id);
    return { title: '公開ページ', back: '#/me', body: renderProfile(p, { own: true, edit: UI.edit && !UI.previewAs }), accent: litAccent(m) };
  };

  // 他の人のページ（公開プロフィール）
  // LIVE：画面にまだない人のページは、一度だけサーバーから読み直してから描く（見つからなければ「見つかりません」）
  var LIVE_TRIED = {};
  function liveFetchPerson(slug) {
    if (!LIVE.on || guest() || C.personBySlug(S, slug) || LIVE_TRIED[slug] || !/^[a-z0-9][a-z0-9-]{0,62}$/i.test(String(slug || ''))) return false;
    LIVE_TRIED[slug] = 1;
    liveLoad().then(function () { render(); }, function () { render(); });
    return true;
  }
  function liveLoading(title) { return { title: title, back: '#/me', body: '<div class="page"><div class="skeleton" style="height:120px"></div></div>' }; }
  V.p = function (slug) {
    // 公開ページ（/t/:slug）の「ログインしてハート・スターを送る」から：ログイン後にこの相手のページへ戻す（許可した形の slug だけ覚える）
    if (LIVE.on && guest() && /^[a-z0-9][a-z0-9-]{0,62}$/i.test(String(slug || '')) && needAuth('#/p/' + slug)) return null;
    if (liveFetchPerson(slug)) return liveLoading('');
    var who = C.personBySlug(S, slug);
    if (who && who.id === S.me && !guest()) { setTimeout(function () { go(F('interaction') ? '#/profile' : '#/me'); }, 0); return null; }
    if (who) pushRecent(who.id);
    var viewer = guest() ? undefined : S.me;
    var p = who ? C.publicProfile(S, who.id, viewer) : null;
    if (!p) return { title: '', back: '#/search', body: '<div class="page">' + emptyState(I.lock, 'このページは公開されていないか、存在しません。') + '<a class="btn line block" href="#/search">旅人を探す</a></div>' };
    track('profile_view', { source: viewer ? 'member' : 'guest' });
    if (viewer) { var vr = C.recordVisit(S, S.me, p.id); if (vr.state !== S && vr.ok && !vr.duplicate) { S = vr.state; save(); } }
    if (UI.viewed !== p.id) { UI.viewed = p.id; var pv2 = C.recordView(S, viewer, p.id); if (pv2.ok) { S = pv2.state; save(); } }   // 第12回：閲覧数（本人だけが見る集計。足あとは残さない）
    return { title: '', back: '#/search', body: renderProfile(p, { own: false }), accent: litAccent(p) };
  };

  // 第6回：人物から始まるページ。上部は「本人の画像・名前・ひとこと・自己紹介・好きなもの」だけ。
  //   旅人カード・証・傾向は下の領域へ。普段は眺める画面で、編集の道具は「編集」を押した時だけ出す。
  // 第7回：写真がない人は、名前と本人の一文が主役（大きな元素の印は出さない）。編集中は丸を押して写真・背景を変える
  function avaImg(p) { var pos = p.avatarPos || { x: 50, y: 50 }; return '<img src="' + esc(asset(p.avatar)) + '" alt="' + esc(p.name) + 'のプロフィール画像" style="object-position:' + (pos.x | 0) + '% ' + (pos.y | 0) + '%">'; }
  function heroAvatar(p, edit) {
    if (edit) return '<button class="hero-ava' + (p.avatar ? '' : ' glyph') + ' ava-edit" data-act="ava-menu" aria-label="写真と背景を変える"' + pac(p) + '>' + (p.avatar ? avaImg(p) : (ELI[keyOf(p)] || '')) + '<i class="ava-cam">' + I.image + '</i></button>';
    return p.avatar ? '<span class="hero-ava">' + avaImg(p) + '</span>' : '<span class="hero-ava glyph quiet"' + pac(p) + ' aria-hidden="true">' + (ELI[keyOf(p)] || '') + '</span>';
  }
  // SNS・リンク：入力（@ユーザー名か URL）から、飛び先の URL を作る。決まった形だけ受け付ける（javascript: などは作らない）
  var SNS_FIELDS = [['x', 'X', '@ユーザー名 か https://x.com/…'], ['instagram', 'Instagram', '@ユーザー名 か URL'], ['youtube', 'YouTube', '@チャンネル か URL'], ['twitch', 'Twitch', 'ユーザー名 か URL'], ['hoyolab', 'HoYoLAB', 'https://www.hoyolab.com/… の URL'], ['blog', 'Web', 'https:// から始まる URL']];
  var SNS_HOSTS = { x: ['x.com', 'twitter.com'], instagram: ['instagram.com'], youtube: ['youtube.com', 'youtu.be'], twitch: ['twitch.tv'], hoyolab: ['hoyolab.com'] };
  var SNS_BASE = { x: 'https://x.com/', instagram: 'https://www.instagram.com/', youtube: 'https://www.youtube.com/@', twitch: 'https://www.twitch.tv/' };
  function snsUrl(kind, v) {
    v = String(v || '').trim(); if (!v) return '';
    if (/^https:\/\//i.test(v)) {
      var host = ''; try { host = new URL(v).hostname.replace(/^(www|m)\./, '').toLowerCase(); } catch (e) { return ''; }
      var ok = SNS_HOSTS[kind] ? SNS_HOSTS[kind].some(function (h) { return host === h || host.slice(-h.length - 1) === '.' + h; }) : true;
      return ok ? v.slice(0, 200) : '';
    }
    var id = v.replace(/^@/, '');
    if (!SNS_BASE[kind] || !/^[A-Za-z0-9_.-]{1,30}$/.test(id)) return '';
    return SNS_BASE[kind] + id;
  }
  function snsOf(p, kind) { var l = (p.links || []).filter(function (x) { return x && x.kind === kind; })[0]; return l ? l.handle || '' : ''; }
  function P1x() { return !F('interaction'); }
  function heroLinks(p, on) {
    var ls = on ? (p.links || []).filter(function (l) { return l && l.kind; }).slice(0, 5) : [];
    if (!ls.length) return '';
    if (LIVE.on) return '<div class="hero-links">' + ls.map(function (l) { var u = snsUrl(l.kind, l.handle); return u ? '<a class="hl-ic" href="' + esc(u) + '" target="_blank" rel="noopener nofollow ugc" aria-label="' + esc((PROF.options.linkKinds[l.kind] || 'リンク') + 'を開く') + '">' + linkIcon(l.kind) + '</a>' : ''; }).join('') + '</div>';
    return '<div class="hero-links">' + ls.map(function (l) { return '<button class="hl-ic" data-act="demo-link" aria-label="' + esc((PROF.options.linkKinds[l.kind] || 'リンク') + '：' + (l.handle || l.label || '')) + '">' + linkIcon(l.kind) + '</button>'; }).join('') + '</div>';
  }
  // 第8回：横並びの人物欄（写真｜名前・@・年代／元素とタイプ名）。上は背景か本人が選んだ一枚。
  //   その下に、ひとこと・自己紹介・今の気分・伝えたいこと3つ・交流の要約・ハート/スター/X
  var HL_PATH = {
    moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
    music: '<path d="M9 17.5V6l10-2v11.5"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/>',
    sword: '<path d="M14.5 4.5H19.5V9.5L10 19l-5-5z"/><path d="m4 20 3-3M8 13l3 3"/>',
    game: '<rect x="2.5" y="7" width="19" height="10" rx="5"/><path d="M7.5 10v4M5.5 12h4M15 11h.01M17.5 13h.01"/>',
    brush: '<path d="M14 4.5 19.5 10 11 18.5H5.5V13z"/><path d="m12 6.5 5.5 5.5"/>'
  };
  function hlIcon(k, p) {
    if (k === 'element') return '<span class="hl-ic el"' + pac(p) + '>' + (ELI[keyOf(p)] || '') + '</span>';
    var d = HL_PATH[k] || (LG && LG[k]) || LG.star;
    return '<span class="hl-ic">' + svg(d, 1.6) + '</span>';
  }
  function heroHighlights(p, o) {
    var list = p.highlights || [], edit = o.edit && o.home && o.own && !UI.previewAs;
    if (!list.length) return edit ? '<button class="hl-box empty" data-act="hl-edit">' + I.plus + '<span>伝えたいことを3つまで選ぶ</span></button>' : '';
    return '<' + (edit ? 'button class="hl-box" data-act="hl-edit"' : 'div class="hl-box"') + '>' + list.map(function (x) { return '<span class="hl">' + hlIcon(x.icon, p) + '<b>' + esc(x.text) + '</b></span>'; }).join('') + '</' + (edit ? 'button' : 'div') + '>';
  }
  function heroMood(p, o) {
    var md = p.mood, own = o.own && !UI.previewAs;
    if (md && md.key && !own && !C.moodActive(p, C.tokyoDay())) md = null;   // 第36回：今週の遊び方は7日で表示を終える（本人には残す）
    if (!md || !md.key) return own && o.home ? '<button class="mood-line empty" data-act="mood-edit"><i></i><span>いまの遊び方を選ぶ</span></button>' : '';
    var body = '<i class="' + (md.key === 'rest' ? 'off' : '') + '"></i><b>' + esc(C.MOODS[md.key]) + '</b>' + (md.note ? '<span class="n">' + esc(md.note) + '</span>' : '');
    return own && o.home ? '<button class="mood-line" data-act="mood-edit" aria-label="いまの遊び方を変える">' + body + '</button>' : '<p class="mood-line">' + body + '</p>';
  }
  // 好きなキャラ：キャラクターの元素の色で出す（一覧にない名前は色なし）。旅人の記録と同じく3人まで
  var FAV_CHAR_MAX = 3;
  function charColor(name) { var c = C.charOf(name); return c && EL_BY[c.el] ? EL_BY[c.el].color : ''; }
  function favChip(name, tag) {
    var col = charColor(name);
    return '<' + (tag || 'span') + ' class="chip oshi fc' + (col ? ' has-el' : '') + '"' + (col ? ' style="--c:' + col + '"' : '') + '>' + (col ? '<i class="fc-dot" aria-hidden="true"></i>' : '') + esc(name) + '</' + (tag || 'span') + '>';
  }
  function favPickRow(name) {
    var col = charColor(name);
    return '<span class="fc-item' + (col ? ' has-el' : '') + '"' + (col ? ' style="--c:' + col + '"' : '') + '><input type="hidden" name="fav" value="' + esc(name) + '">' + (col ? '<i class="fc-dot" aria-hidden="true"></i>' : '') + '<b>' + esc(name) + '</b><button type="button" class="fc-x" data-act="fc-del" aria-label="' + esc(name) + 'を外す">' + I.x + '</button></span>';
  }
  function favPicker(list) {
    var cur = (list || []).slice(0, FAV_CHAR_MAX);
    return '<div class="field fc-pick"><span>好きなキャラ <em>' + FAV_CHAR_MAX + '人まで・名前で選ぶ</em></span><div class="fc-list" id="fcList">' + cur.map(favPickRow).join('') + '</div>' +
      '<div class="fc-add"><input id="fcIn" list="fcChars" maxlength="20" autocomplete="off" placeholder="キャラの名前（例：タルタリヤ）" aria-label="好きなキャラの名前"><button type="button" class="btn line small" data-act="fc-add">' + I.plus + '追加</button></div>' +
      '<datalist id="fcChars">' + C.CHARACTERS.map(function (c) { return '<option value="' + esc(c.name) + '">'; }).join('') + '</datalist>' +
      '<p class="faint">選んだキャラの元素の色で表示します。</p></div>';
  }
  function favRead(f) { return Array.prototype.map.call(f.querySelectorAll('input[name="fav"]'), function (x) { return x.value; }).filter(Boolean).slice(0, FAV_CHAR_MAX); }
  function favAdd() {
    var inp = document.getElementById('fcIn'), list = document.getElementById('fcList'); if (!inp || !list) return;
    var v = String(inp.value || '').replace(/[、,，]/g, ' ').trim().slice(0, 20);
    if (!v) { inp.focus(); return; }
    var cur = Array.prototype.map.call(list.querySelectorAll('input[name="fav"]'), function (x) { return x.value; });
    if (cur.indexOf(v) >= 0) { toast('もう入っています'); inp.value = ''; return; }
    if (cur.length >= FAV_CHAR_MAX) { toast('好きなキャラは' + FAV_CHAR_MAX + '人までです'); return; }
    list.insertAdjacentHTML('beforeend', favPickRow(v)); inp.value = ''; inp.focus();
  }
  // 好きな元素（複数選べる・元素の色）
  function elementPicker(cur) {
    return '<div class="field"><span>好きな元素 <em>複数選べます</em></span><div class="chips el-pick">' + EL.map(function (e) { return '<button type="button" class="chip elc" data-multi="elements" data-v="' + e.ja + '" style="--c:' + e.color + '" aria-pressed="' + ((cur || []).indexOf(e.ja) >= 0) + '">' + (ELI[e.key] || '') + e.ja + '</button>'; }).join('') + '</div></div>';
  }
  function elementsOf(p) { return Array.isArray(p.elements) && p.elements.length ? p.elements : p.element ? [p.element] : []; }
  // 第35回：「旅人のプロフィール」は「原神での私」の先頭にまとめる。推しキャラ → 原神で好きなこと → 基本情報（一行ずつ小さく）。
  //   VC は「私との付き合い方」で決めてある時はそちらだけに出す（二重に出さない）。空の項目は出さない
  function journeyHead(p, o) {
    var vc = String(p.vc || '').replace(/^VC\s*/, ''), wel = (p.welcome || {}).vc;
    var tt = (p.likes || []).filter(function (l) { return l === '朝型' || l === '夜型'; });   // 第35回：朝型・夜型は活動時間の欄に
    var basics = [['冒険ランク', p.ar ? 'AR ' + p.ar : ''], ['活動時間', [p.hours || ''].concat(tt).filter(Boolean).join('・')], ['プレイ環境', String(p.platform || '').replace(/・/g, ' / ')], ['VC', wel ? '' : vc], ['好きな元素', elementsOf(p).join('・')], ['交流の希望', C.GENDER_PREFS[p.genderPref] || '']].filter(function (r) { return r[1]; });
    var oshi = (p.oshi || []).slice(0, 8), play = C.playOf(p).length ? C.playOf(p) : (p.playstyle || []), ed = o.own && o.edit && o.home;   // v6.2：好きなことが未設定なら旧の遊び方を1回だけ
    if (!basics.length && !oshi.length && !play.length) return ed ? '<button class="pill-edit" data-act="shared-edit">' + I.edit + '好きなキャラ・原神で好きなことを入れる</button>' : '';
    var h = '';
    if (oshi.length) h += '<div class="jh-row"><p class="jh-k">好きなキャラ</p><div class="chips jh-oshi">' + oshi.map(function (x) { return favChip(x); }).join('') + '</div></div>';
    if (play.length) h += '<div class="jh-row"><p class="jh-k">原神で好きなこと</p><div class="chips">' + play.map(function (l) { return likeChip(l, guest() || p.id === S.me ? [] : me().likes); }).join('') + '</div></div>';
    if (basics.length) h += '<dl class="jh-basic">' + basics.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('') + '</dl>';
    return ed ? '<button class="journey-head as-btn" data-act="shared-edit" aria-label="好きなキャラ・原神で好きなこと・基本情報を直す">' + h + '</button>' : '<div class="journey-head">' + h + '</div>';
  }
  // 名前の欄から「作品・リンク」へ（ある時だけ）。プロフィールカードは下の欄にあり、項目ごとに直せるので飛ぶ印は出さない
  function heroJumps(p, o) {
    var j = [];
    if ((p.works || []).length || (p.links || []).length) j.push('<a class="jump" href="#pf-works" data-act="jump" data-to="pf-works">' + I.layers + '作品・リンク</a>');
    // 第38回：販売中の解析・相性は、名前の欄から1操作で購入画面へ（見本は下の枠で任意）
    if (p.id === S.me && !guest() && !UI.previewAs) {   // 本人：名前の近くに本人の商品を1件（未診断は診断、通常保有は完全、完全保有は読む）
      var mr = recordsOf(S.me).filter(function (r) { return r.kind !== 'jagan'; })[0];
      // 実データ：記録は「私の記録」側にある。診断済みなら、タイプを出す設定へ（未診断の時だけ診断へ）
      if (!mr && LIVE.on) { if (!LIVE.account || !LIVE.account.hasDiagnosis) j.push('<a class="jump" href="/">' + EMB.eti + '診断して結果を見る</a>'); }
      else if (!mr) j.push(STANDALONE ? '<button class="jump" data-act="rediag">' + EMB.eti + '診断して結果を見る</button>' : '<a class="jump" href="/">' + EMB.eti + '診断して結果を見る</a>');
      else { var mt = C.proofTier(mr), mk = mt === 'diagnosed' ? 'self_insight' : 'self_complete', mo = offerOf(mk, { record: mr.id });
        if (mt === 'complete') j.push('<a class="jump" href="#/archive">' + I.book + 'レポートを読む</a>');
        else if (mo.status === 'buyable' || mo.status === 'pending') j.push('<a class="jump buy-cta" data-buy="' + mk + '" data-from="me_head" href="' + esc(buyHash(mk, { record: mr.id }, 'me_head')) + '">' + EMB.eti + (mk === 'self_insight' ? '解析レポート' : '完全解析') + ' 税込' + yen(mo.priceJPY) + '</a>'); }
    }
    if (p.id !== S.me) {
      var lr = C.sharedRecords(ETI, p.id)[0];
      if (lr) { var tq = { subject: p.id, record: lr.id }, oq = offerOf('shared_basic', tq);
        if (oq.status === 'buyable' || oq.status === 'login' || oq.status === 'pending') j.push('<a class="jump buy-cta" data-buy="shared_basic" data-from="profile_head" href="' + esc(buyHash('shared_basic', tq, 'profile_head')) + '">' + EMB.eti + '解析 税込' + yen(oq.priceJPY) + '</a>');
        else if (oq.status === 'owned') j.push('<a class="jump" href="' + readHref(oq) + '">' + I.book + '解析を読む</a>'); }
      if (!guest() && C.isMutual(S, S.me, p.id)) { var op2 = offerOf('pair_report', { subject: p.id });
        if (op2.status === 'buyable' || op2.status === 'pending') j.push('<a class="jump buy-cta" data-buy="pair_report" data-from="profile_head" href="' + esc(buyHash('pair_report', { subject: p.id }, 'profile_head')) + '">' + I.starF + '二人の相性 税込' + yen(op2.priceJPY) + '</a>');
        else if (op2.status === 'owned') j.push('<a class="jump" href="' + readHref(op2) + '">' + I.starF + '相性を読む</a>'); }
    }
    return j.length ? '<div class="hero-jumps">' + j.join('') + '</div>' : '';
  }
  // 第31回：表紙の画像がない間は、旅人カードの背景（カードのデザイン×テーマ元素×解放段階）を表紙に使う
  function cardCover(p) {
    var el = p.cardElement || keyOf(p); if (!EL_BY[el]) el = 'anemo';
    var list = C.proofsFor(S, p.id === S.me ? S.me : viewerId(), p.id, recordsOf(p.id)).filter(function (x) { return x.kind === 'element' && (p.id !== S.me || x.public); });
    var rank = { diagnosed: 2, analyzed: 3, complete: 4 }, stage = 1;
    // 第33回：カードの元素と同じ元素の診断だけが段階を上げる（違う元素のカードは 1/4。本人の段階は失われない）
    list.forEach(function (x) { if ((EL_BY[el] || {}).ja === x.element || x.element === el) stage = Math.max(stage, rank[x.tier] || 1); });
    var silver = (p.design && p.design.theme) === 'silver';
    return asset(silver ? '/assets/traveler/silver/' + el + '/s' + stage + '.webp' : '/assets/traveler/night/' + el + '/bg.webp');
  }
  // 第31回：本人だけに見える「あなたの星縁を育てる」。完成率で急かさず、次にできることを並べるだけ（公開ページには出さない）
  function growGuide(m) {
    var recs = recordsOf(m.id) || [], hasK = function (k) { return recs.some(function (r) { return (r.kind === 'jagan' ? 'jagan' : 'element') === k; }); };
    var steps = [
      // 登録済みの人に「登録する」は出さない。カードは実際に保存（またはこの端末で作成）した時だけ済み
      ['プロフィールカードを作成', LIVE.on ? hasCard(m) || !!localCardPreview() : true, LIVE.on ? 'link:/traveler?from=seien' : ''],
      ['私との付き合い方を設定する', C.welcomeIsSet(m), 'welcome-edit'],
      ['プロフィールタグを選ぶ', !!((m.ptags && m.ptags.length) || (m.likes && m.likes.length)), 'ptag-edit'],
      ['自己紹介を書く', !!(m.about || m.headline), 'intro-edit'],
      ['元素診断と連携する', hasK('element'), 'link:/'],
      ['邪眼診断と連携する', hasK('jagan'), 'link:#/archive'],
    ];
    // 実データ：診断の記録は「私の記録」側。邪眼は私の記録で見る（ここでは数えない）
    if (LIVE.on) {
      var dgy = m.diagnosis && m.diagnosis.consented && m.diagnosis.label, hasD = !!(LIVE.account && LIVE.account.hasDiagnosis);
      steps = steps.filter(function (x) { return x[0] !== '元素診断と連携する' && x[0] !== '邪眼診断と連携する'; });
      if (!hasD) steps.push(['元素診断を受ける', false, 'link:/']); void dgy;
    }
    var left = steps.filter(function (s) { return !s[1]; }).length;
    var h = '<div class="grow"><b class="grow-h">' + I.spark + (left ? 'あなたの星縁を育てる' : 'もっと自分らしいプロフィールに') + '</b><p class="faint">' + (left ? 'あなたのことを、少しずつ伝えていきましょう。' : 'あなたの好きなものや、人との付き合い方を追加してみませんか？') + '</p>';
    if (left) h += '<ul class="grow-list">' + steps.map(function (s) {
      var lab = (s[1] ? '<i class="ok" aria-label="済み">' + I.check + '</i>' : '<i></i>') + '<span>' + esc(s[0]) + '</span>';
      if (s[1] || !s[2]) return '<li class="' + (s[1] ? 'done' : '') + '">' + lab + '</li>';
      if (s[2].indexOf('link:') === 0) return '<li><a href="' + esc(s[2].slice(5)) + '">' + lab + I.chev + '</a></li>';
      return '<li><button data-act="' + s[2] + '">' + lab + I.chev + '</button></li>';
    }).join('') + '</ul>';
    return h + '<button class="btn line block" data-act="add-start">プロフィールを充実させる' + I.plus + '</button><p class="faint mini-note">この案内はあなたにだけ表示されています。</p></div>';
  }
  // v6.1：プロフィールタグ（私について）。最初の3件、残りは「ほかN件」。他人には本人が表示を選んだ時だけ
  function ptagLabel(id) { var L = C.PTAG_LEGACY_ALIAS || {}; for (var i = 0; i < C.PTAG_GROUPS.length; i++) { var g = C.PTAG_GROUPS[i]; for (var j = 0; j < g.i.length; j++) if (g.i[j][0] === id || g.i[j][1] === id) return g.i[j][1]; } return L[id] || id; }
  function ptagsHtml(p, o) {
    var tags = (p.ptags || []).slice(0, C.PTAG_MAX), owner = o.own && !UI.previewAs;
    if (!tags.length) return owner ? '<div class="ptags"><button class="pill-edit" data-act="ptag-edit">' + I.plus + 'タグを追加</button></div>' : '';
    if (!owner && o.own && !p.ptagsShow) return '';
    var n = C.PTAG_COLLAPSED, open = UI.ptOpen === p.id;
    var chip = function (t) { return '<li class="chip">#' + esc(ptagLabel(t)) + '</li>'; };
    var h = '<div class="ptags"><ul class="chips">' + tags.slice(0, open ? tags.length : n).map(chip).join('') + '</ul>';
    if (tags.length > n) h += '<button class="link-btn" data-act="ptag-more" data-id="' + esc(p.id) + '">' + (open ? '閉じる' : 'ほか' + (tags.length - n) + '件') + '</button>';
    if (owner) h += '<button class="pill-edit" data-act="ptag-edit">' + I.edit + 'プロフィールタグを編集</button>' + (p.ptagsShow ? '' : '<p class="faint mini-note">今は自分にだけ見えています。</p>');
    return h + '</div>';
  }
  function ptagSheet() {
    var d = UI.ptDraft, sel = d.tags, max = C.PTAG_MAX;
    var h = '<h2 class="sheet-t">プロフィールタグ</h2><p class="faint">好きなもの・人柄を ' + max + ' 件まで。分類を押して選びます。カードには載りません。</p>';
    h += '<p class="pt-count">選択中 ' + sel.length + '/' + max + '</p>';
    if (d.swap) h += '<div class="pt-swap"><p>「' + esc(ptagLabel(d.swap)) + '」と入れ替えるタグを選んでください。</p><button class="btn line small" data-act="ptag-swap-cancel">やめる</button></div>';
    h += '<ul class="pt-sel">' + sel.map(function (t, i) {
      return '<li><span class="chip lchip tg63' + (d.swap ? ' pick' : '') + '">' + lg(ptagIcon(ptagLabel(t))) + esc(ptagLabel(t)) + '</span>' +
        (d.swap ? '<button class="btn small" data-act="ptag-swap-do" data-id="' + i + '">入れ替える</button>' :
          '<button class="icon-btn" data-act="ptag-move" data-id="' + i + '" data-to="-1" aria-label="前へ"' + (i ? '' : ' disabled') + '>↑</button><button class="icon-btn" data-act="ptag-move" data-id="' + i + '" data-to="1" aria-label="後ろへ"' + (i < sel.length - 1 ? '' : ' disabled') + '>↓</button><button class="icon-btn" data-act="ptag-del" data-id="' + i + '" aria-label="外す">×</button>') + '</li>';
    }).join('') + '</ul>';
    if (d.last) h += '<button class="link-btn" data-act="ptag-undo">元に戻す</button>';
    h += '<label class="pt-q"><span class="vh">タグを探す</span><input id="ptQ" type="search" placeholder="タグを探す（例：料理、夜型）" value="' + esc(d.q || '') + '" autocomplete="off"></label><div id="ptList">' + ptagListHtml() + '</div>';
    h += '<label class="sw-row"><input type="checkbox" id="ptShow"' + (d.show ? ' checked' : '') + '> ページに表示する</label><p class="faint">オフの間は、あなたにだけ見えます。</p>';
    h += '<div class="row"><button class="btn line" data-act="close-sheet">やめる</button><button class="btn" data-act="ptag-save">保存する</button></div>';
    return h;
  }
  // v6.3：最初の画面はアイコン付きの分類パネル。押すとその分類のタグ（アイコン付き）を出す
  function ptagListHtml() {
    var d = UI.ptDraft, has = {}; d.tags.forEach(function (t) { has[t] = 1; });
    var btn = function (it) { var on = has[it[0]] || has[it[1]]; return '<button class="chip-btn tg63' + (on ? ' on' : '') + '" data-act="ptag-pick" data-id="' + esc(it[1]) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + lg(ptagIcon(it[1])) + esc(it[1]) + '</button>'; };
    if (d.q && d.q.trim()) {
      var r = C.searchProfileTags(d.q);
      if (!r.length) return '<p class="faint">見つかりませんでした。</p><div class="row"><button class="btn line small" data-act="ptag-clear">検索をクリア</button><button class="btn line small" data-act="ptag-clear">分類から選ぶ</button></div>';
      return '<div class="pt-res">' + r.slice(0, 24).map(function (x) { var id = typeof x === 'string' ? x : x.id; return btn([id, ptagLabel(id)]); }).join('') + '</div>';
    }
    var groups = C.PTAG_GROUPS.concat([{ k: 'time', t: '時間帯', i: C.PTAG_TIME }]);
    var g = groups.filter(function (x) { return x.k === d.g; })[0];
    if (g) return '<div class="pt-gh"><button class="link-btn" data-act="ptag-back">分類に戻る</button><b>' + lg(PTAG_GROUP_ICON[g.k] || 'spark') + esc(g.t) + '</b></div><div class="pt-res">' + g.i.map(btn).join('') + '</div>';
    return '<div class="pt-tiles">' + groups.map(function (x) {
      var n = x.i.filter(function (it) { return has[it[0]] || has[it[1]]; }).length;
      return '<button class="pt-tile' + (n ? ' on' : '') + '" data-act="ptag-group" data-id="' + esc(x.k) + '">' + lg(PTAG_GROUP_ICON[x.k] || 'spark') + '<span>' + esc(x.t) + '</span>' + (n ? '<em>' + n + '</em>' : '') + '</button>';
    }).join('') + '</div>';
  }
  function ptagRepaint(keepQ) {
    var sh = document.querySelector('#sheet .sheet'); if (!sh) return;
    if (keepQ) { var l = document.getElementById('ptList'); if (l) l.innerHTML = ptagListHtml(); return; }
    var open = Array.prototype.map.call(sh.querySelectorAll('details.pt-g'), function (x) { return x.open; });
    UI.sheet = ptagSheet(); paintSheet();
    Array.prototype.forEach.call(document.querySelectorAll('#sheet details.pt-g'), function (x, i) { if (open[i]) x.open = true; });
    var q = document.getElementById('ptQ'); if (q && document.activeElement !== q && UI.ptDraft.q) {}
  }
  function heroHtml(p, o, has, rx) {
    var edit = o.edit && o.home, mine = guest() || p.id === S.me ? [] : me().likes;
    var hl = heroHighlights(p, o);
    // 第35回：好きなもの・交流の一行は下の領域で一度だけ出す（名前の欄は、名前・画像・一言を主役に）
    var paras = has.about && p.about ? String(p.about).split(/\n{2,}|\n/).filter(function (x) { return x.trim(); }) : [];
    var ag = [p.age, p.gender, p.mbti].filter(Boolean).join('・'), sp = p.spot || null;
    var top = p.banner || (sp && sp.photo ? sp.photo.src : ''), cbg = top ? '' : cardCover(p);
    // 追補v2 §3：名前の横のタイプ名も、証と5つの傾向がそろって私らしさを出している時だけ（LIVE）
    var dg = (LIVE.on ? C.selfCardOf(p.diagnosis) : p.diagnosis && p.diagnosis.label) ? '<div class="pf-type"' + pac(p) + '><span class="ty-ic">' + (ELI[p.diagElementKey || keyOf(p)] || '') + '</span>' + (vibeTag(p) || esc(p.diagnosis.label)) + '</div>' : '';
    var agl = agShort(p, o.own && !UI.previewAs);   // v6.3：タイプの横に「年代 / 性別 / MBTI」
    var share = !o.own ? '<button class="icon-btn hero-share" data-act="share" data-slug="' + esc(p.slug) + '" aria-label="ページの URL をコピー">' + I.share + '</button>' : '';
    var h = '<header class="pf-hero v8">' +
      (top ? '<figure class="pf-top"><img src="' + esc(asset(top)) + '" alt="' + esc(!p.banner && sp.photo.caption ? sp.photo.caption : '') + '"></figure>' :
        cbg ? (edit ? '<button class="pf-top card-bg" data-act="ava-menu" aria-label="背景を選ぶ"><img src="' + esc(cbg) + '" alt=""><span class="pf-top-chg">' + I.image + '背景を選ぶ</span></button>' : '<figure class="pf-top card-bg"><img src="' + esc(cbg) + '" alt=""></figure>') :
        (edit ? '<button class="pf-top empty" data-act="ava-menu">' + I.image + '<span>背景を選ぶ</span></button>' : '')) +
      '<div class="hero-row">' + heroAvatar(p, edit) +
      '<div class="hero-id"><h1 class="pf-name">' + esc(p.name) + '</h1><div class="pf-handle">@' + esc(p.handle) + (p.sample ? '<span class="tag tiny">見本</span>' : '') + ((F('interaction') || F('reactions')) && !o.own && !guest() && C.isMutual(S, S.me, p.id) ? '<span class="tag tiny">旅の仲間</span>' : '') + '</div>' + (dg || agl ? '<div class="pf-type-row">' + dg + (agl ? '<span class="pf-ag63">' + esc(agl) + '</span>' : '') + '</div>' : '') + '</div>' + share + '</div>' +
      // v6.4：X と同じく、名前の下に短い自己紹介（3行まで）→ SNS
      (p.headline ? '<p class="pf-bio">' + esc(p.headline) + '</p>' : '') +
      (o.own && !UI.previewAs && P1x() ? xOwnLine(me()) : '') + heroLinks(o.own && !UI.previewAs && P1x() ? Object.assign({}, p, { links: (p.links || []).filter(function (l) { return l.kind !== 'x'; }) }) : p, has.links || LIVE.on) + heroJumps(p, o);
    return h + '</header>';
  }
  function cardFigure(p, o) {
    var owner = o.own && !UI.previewAs, img = LIVE.on && o.own ? liveOwnCardHtml(p) : hasCard(p) ? '<figure class="cover-card"><img src="' + esc(cardSrc(p)) + '" alt="' + esc(p.name) + 'の旅人カード" loading="lazy"></figure>' : (o.own ? ownCardHtml(p) : '');
    if (!img) return '';
    var acts = owner && o.home ? cardShareRow(p) : '';
    var st = img.indexOf('<p class="card-stale">'); if (acts && st > 0) { acts += img.slice(st); img = img.slice(0, st); }   // 共有はカードのすぐ下。保存の案内はその後
    return '<div class="card-wrap">' + img + acts + '</div>';
  }
  // 私の旅：カードのすぐ下の共有と公開 URL（本人のページだけ。公開確認・ほかの人のページには出さない）
  function cardShareRow(p) {
    p = me();   // カードの有無は、本人の行から読む（公開用に絞った値には入っていない）
    var top = cardForShare(p) ? '<div class="cs-row"><button class="btn cs-x" data-act="share-x" aria-label="Xでカードをシェア">' + IX + '<span>でカードをシェア</span></button><button class="btn line cs-dl" data-act="png" aria-label="カード画像を保存">' + I.download + '</button></div>'
      : '<div class="cs-row">' + makerLink(I.card + '<span>カードを作る</span>', 'btn cs-x') + '</div>';
    return '<div class="cs">' + top + '</div>';
  }
  // カードの右上の「⋯」：公開 URL とコピー（常に見える URL の行は置かない。運営者の指示 2026-12-24）
  function cardMenu() {
    var p = me(), u = p.published ? publicUrl(p) : '', cut = u.indexOf('/t/');
    openSheet('<h2 class="sheet-t">ページの共有</h2><div class="cs">' + (u
      ? '<div class="cs-url"><span class="cs-u">' + (cut > 0 ? esc(u.slice(0, cut).replace(/^https?:\/\//, '')) + '<wbr><b>' + esc(u.slice(cut)) + '</b>' : '<b>' + esc(publicHost(p)) + '</b>') + '</span><button class="cs-cp" data-act="copy">' + ICOPY + '<span>URLをコピー</span></button></div>'
      : '<div class="cs-url"><span class="cs-u">ページを公開するとリンクを共有できます</span><button class="cs-cp" data-act="publish-now"><span>公開の確認へ</span></button></div>') + '</div><button class="btn quiet block" data-act="close-sheet">閉じる</button>');
  }
  // v6.2 S6：領域の見出し（公開 URL と同じ名前）
  var S6_AREA = { welcome: '交流', journey: '私の旅', self: '私らしさ', about: '好きなもの・価値観', world: '私の世界' };
  // v6.2 S6：「私について」＝年齢・性別、紹介文、いまの遊び方、伝えたいこと、プロフィールタグ。本人には「自己紹介を編集」
  function aboutHtml(p, o, has) {
    var owner = o.own && !UI.previewAs;
    var paras = has.about && p.about ? String(p.about).split(/\n{2,}|\n/).filter(function (x) { return x.trim(); }) : [];
    var ag = [p.age, p.gender, p.mbti].filter(Boolean).join('・'), sp = p.spot || null;
    var inner = (ag ? '<p class="pf-ag-line"><span class="pf-ag">' + esc(ag) + '</span></p>' : '') +
      (sp && sp.quote && !paras.length ? '<p class="pf-quote">' + esc(sp.quote) + '</p>' : '') +
      (paras.length ? '<div class="hero-about">' + paras.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') + '</div>' : '') +
      heroMood(p, o) + heroHighlights(p, o) + ptagsHtml(p, o);
    var hasText = ag || paras.length || (p.mood && p.mood.key) || (p.highlights || []).length || (p.ptags || []).length;
    if (!hasText && !(owner && o.home)) return '';
    return '<section class="pf-about-s"><h2 class="area-h" data-area="intro"><span class="en">ABOUT</span>私について</h2>' + inner +
      (owner && o.home && !o.edit ? '<button class="pill-edit" data-act="intro-edit">' + I.edit + '自己紹介を編集</button>' : '') + '</section>';
  }
  // =====================================================================
  // v6.3（運営者の指示 12/18）：私のページは、見ている画面から項目ごとに直す。
  //   顔（名前・タイプ・年代/性別/MBTI・SNS）→ 私について（自己紹介＋タグ）→ 交流 → 私の旅
  //   （カード → 好きなキャラ → 好きな元素・戦い方 → プレイ情報 → UID → 編成 → 好きなこと・旅の楽しみ方）→ 私らしさ → 価値観 → 自分で足した項目
  //   伝えたいこと3つ・今の遊び方・ひとこと・どんなふうに仲良くなりたい・一緒に旅をするなら・私の世界（既製）は表示しない（保存済みの値は消さない）
  // =====================================================================
  var PTAG_GROUP_ICON = { game: 'gamepad', explore: 'compass', photo: 'camera', story: 'book', coop: 'users', build: 'swords', invite: 'chat', hobby: 'cup', create: 'palette', relate: 'ear', mind: 'smile', values: 'gem', gourmet: 'cake', life: 'home', time: 'clock' };
  function ptagGroupOf(label) { for (var i = 0; i < C.PTAG_GROUPS.length; i++) { var g = C.PTAG_GROUPS[i]; for (var j = 0; j < g.i.length; j++) if (g.i[j][1] === label) return g.k; } return ''; }
  function ptagIcon(label) {
    if (label === '朝型') return 'sun'; if (label === '夜型') return 'moon';
    return C.likeIcon(label) || PTAG_GROUP_ICON[ptagGroupOf(label)] || 'spark';
  }
  // 好きなもの（旧）とプロフィールタグを1つの並びにする。タグを選んでいない人は、好きなもの（原神の遊び方を除く）をそのまま出す
  function tagList(p) {
    var t = (p.ptags || []).slice(0, C.PTAG_MAX).map(ptagLabel);
    if (t.length) return t;
    var pl = C.playOf(p);
    return (p.likes || []).map(C.likeName).filter(function (l) { return pl.indexOf(l) < 0 && l !== '朝型' && l !== '夜型'; }).slice(0, C.PTAG_MAX);
  }
  function tagPills(list, mine, open, id) {
    var n = C.PTAG_COLLAPSED, sh = open ? list : list.slice(0, n);
    var pill = function (l) { return '<li class="chip lchip tg63' + (mine && mine.indexOf(l) >= 0 ? ' common' : '') + '">' + lg(ptagIcon(l)) + esc(l) + '</li>'; };
    return '<ul class="chips tg63-l">' + sh.map(pill).join('') + '</ul>' + (list.length > n ? '<button class="link-btn" data-act="ptag-more" data-id="' + esc(id) + '">' + (open ? '閉じる' : 'ほか' + (list.length - n) + '件') + '</button>' : '');
  }
  // 名前の横の一行：年代・性別・MBTI（例：20↑ / ♀ / INFP）。年代・性別は本人が「ページに出す」を選んだ時だけ（publicProfile が渡す）
  var AGE_SHORT = { '20歳以上': '20↑', '50代以上': '50代↑' }, GENDER_MARK = { '女性': '♀', '男性': '♂' };
  function agShort(p, own) {
    var age = p.age, gen = C.genderOf(p.gender);   // publicProfile が「ページに出す」を選んだ時だけ渡す（本人の画面も同じ見え方）
    if (C.ageMinor(age)) age = '';
    return [age ? C.ageShort(age) : '', gen ? GENDER_MARK[gen] || gen : '', p.mbti || ''].filter(Boolean).join(' / ');
  }
  function v63Own(o) { return o.own && !UI.previewAs && o.home; }
  // 見出しの右に「編集」（本人だけ・見え方の確認中は出さない）
  function v63Head(area, title, act, o, sub) {
    var ed = act && v63Own(o) ? '<button class="sec-ed" data-act="' + act + '" aria-label="' + esc(act === 'card-edit' ? 'プロフィールカード' : title) + 'を編集">' + I.edit + '<span>編集</span></button>' : '';
    if (act === 'card-edit' && ed) ed += '<button class="sec-ed dot" data-act="card-menu" aria-label="ページの共有（URLをコピー）"><i aria-hidden="true">⋯</i></button>';
    if (sub) return '<div class="v63-sh"><h3>' + esc(title) + '</h3>' + ed + '</div>';
    return '<div class="v63-h"><h2 class="area-h" data-area="' + area + '"><span class="en">' + (SEC_EN_AREA[area] || '') + '</span>' + esc(title) + '</h2>' + ed + '</div>';
  }
  function v63Empty(act, text, o) { return v63Own(o) ? '<button class="cb-empty" data-act="' + act + '">' + I.plus + esc(text) + '</button>' : ''; }
  function aboutText(p) { return String(p.about || ''); }   // v6.4：短い自己紹介（headline）は名前の下。ここは長文だけ
  function aboutV63(p, o) {
    var own = v63Own(o), txt = aboutText(p), tags = tagList(p), games = C.cleanGames(p.games);
    if (o.own && !own && !p.ptagsShow && (p.ptags || []).length) tags = [];   // 見え方の確認：非公開のタグは出さない
    if (!txt && !tags.length && !games.length && !own) return '';
    var mine = guest() || p.id === S.me ? [] : (me().ptags || []).map(ptagLabel).concat(me().likes || []);
    return '<section class="pf-about-s v63">' + v63Head('intro', '私について', 'intro-edit', o) +
      (txt ? '<p class="v63-about">' + esc(txt) + '</p>' : v63Empty('intro-edit', '自己紹介を書く', o)) +
      (tags.length ? tagPills(tags, mine, UI.ptOpen === p.id, p.id) : '') +
      (own ? '<button class="pill-edit tg63-ed" data-act="ptag-edit">' + I.edit + (tags.length ? 'タグを編集' : 'タグを選ぶ') + '</button>' + ((p.ptags || []).length && !p.ptagsShow ? '<p class="faint mini-note">タグは今、自分にだけ見えています。</p>' : '') : '') +
      // 追補v2 §5：ほかに好きなゲーム（タグとは別。登録が無ければ見出しごと出さない）
      (games.length || own ? '<div class="games-s">' + v63Head('intro', 'ほかに好きなゲーム', 'games-edit', o, true) + (games.length ? '<ul class="chips games-l">' + games.map(function (g) { return '<li class="chip game-chip">' + esc(g) + '</li>'; }).join('') + '</ul>' : v63Empty('games-edit', 'ほかに好きなゲームを追加', o)) + '</div>' : '') +
      '</section>';
  }
  // 追補v2 §6：好きなキャラはキャラごとのモチーフ（js/sc-motifs.js）。登録にない名前は無地の星印（色だけで同元素を区別させない）
  function favIconSrc(name) { var M = typeof window !== 'undefined' && window.SC_MOTIFS, m = M && M.srcOf(name); if (m) return m; var ch = C.charOf(name); return ch && EL_BY[ch.el] ? '/assets/traveler/icons/' + ch.el + '.webp' : '/assets/traveler/marks/plain.webp'; }
  function favV63(p, o) {
    var list = (p.oshi || []).slice(0, FAV_CHAR_MAX), notes = p.oshiNotes || {};
    if (!list.length) return v63Own(o) ? v63Head('', '好きなキャラ', 'fav-edit', o, true) + v63Empty('fav-edit', '好きなキャラと理由を書く', o) : '';
    return v63Head('', '好きなキャラ', 'fav-edit', o, true) + '<ul class="fav63 favA">' + list.map(function (n) {
      // 12/23 決定版（A案）：モチーフだけを左に置き、名前はそのキャラの元素の色。元素が決まらない名前は本文の色
      var ch = C.charOf(n), el = ch && EL_BY[ch.el] ? ch.el : '';
      return '<li class="favA-i' + (el ? '' : ' plain') + '"' + (el ? ' data-fe="' + el + '"' : '') + '><img class="favA-ic" src="' + favIconSrc(n) + '" alt="" width="56" height="56" loading="lazy"><div class="favA-t"><b class="favA-n">' + esc(n) + '</b>' + (notes[n] ? '<p>' + esc(notes[n]) + '</p>' : '') + '</div></li>';
    }).join('') + '</ul>';
  }
  function elbV63(p, o) {
    var els = elementsOf(p), bts = (p.battle || []).map(C.battleById).filter(Boolean);
    if (!els.length && !bts.length) return v63Own(o) ? v63Head('', '好きな元素・戦い方', 'elb-edit', o, true) + v63Empty('elb-edit', '好きな元素と戦い方を選ぶ', o) : '';
    return v63Head('', '好きな元素・戦い方', 'elb-edit', o, true) +
      (els.length ? '<div class="chips el63">' + els.map(function (e) { var x = EL.filter(function (y) { return y.ja === e; })[0]; return '<span class="chip elc"' + (x ? ' style="--c:' + x.color + '"' : '') + '>' + (x ? ELI[x.key] || '' : '') + esc(e) + '</span>'; }).join('') + '</div>' : '') +
      (bts.length ? '<div class="bt-chips">' + bts.map(function (b) { return '<span class="bt-chip">' + battleArt(b.id) + '<b>' + esc(b.label) + '</b></span>'; }).join('') + '</div>' : '');
  }
  var BASIC63 = [['ar', '冒険ランク'], ['worldLevel', '世界ランク'], ['hours', '活動時間'], ['platform', 'プレイ環境'], ['server', 'サーバー'], ['since', 'プレイ歴']];
  function basicV63(p, o) {
    var rows = BASIC63.map(function (r) {
      var v = r[0] === 'ar' ? (p.ar ? 'AR ' + p.ar : '') : r[0] === 'worldLevel' ? (p.worldLevel ? 'WL ' + String(p.worldLevel).replace(/^WL\s*/i, '') : '') : r[0] === 'platform' ? String(p.platform || '').replace(/・/g, ' / ') : String(p[r[0]] || '');
      if (v) return '<div><dt>' + r[1] + '</dt><dd>' + esc(v) + '</dd></div>';
      if ((p.hidden || []).indexOf(r[0]) >= 0) return '<div class="locked"><dt>' + r[1] + '</dt><dd>' + I.lock + '</dd></div>';
      return '';
    }).join('');
    if (!rows) return v63Own(o) ? v63Head('', 'プレイ情報', 'basic-edit', o, true) + v63Empty('basic-edit', '冒険ランク・活動時間などを入れる', o) : '';
    return v63Head('', 'プレイ情報', 'basic-edit', o, true) + '<dl class="jh-basic">' + rows + '</dl>';
  }
  function playV63(p, o) {
    var play = C.playOf(p).length ? C.playOf(p) : (p.playstyle || []), lf = p.lookingFor || [];
    var mine = guest() || p.id === S.me ? [] : me().likes, mlf = guest() || p.id === S.me ? [] : me().lookingFor;
    if (!play.length && !lf.length) return v63Own(o) ? v63Head('', '原神で好きなこと・旅の楽しみ方', 'play-edit', o, true) + v63Empty('play-edit', '好きなことと、出会いたい仲間を選ぶ', o) : '';
    return v63Head('', '原神で好きなこと・旅の楽しみ方', 'play-edit', o, true) +
      (play.length ? '<div class="chips">' + play.map(function (l) { return likeChip(l, mine); }).join('') + '</div>' : '') +
      (lf.length ? '<p class="mini">出会いたい仲間</p><div class="chips">' + lf.map(function (t) { return '<span class="chip' + (mlf.indexOf(t) >= 0 ? ' common' : '') + '">' + esc(t) + '</span>'; }).join('') + '</div>' : '');
  }
  // 価値観：大切にしていること（パネルで選ぶ）。保存は values の「大切にしていること」1件（ほかの問いは消さずに残す）
  var CARE_Q = '大切にしていること';
  var VALUE_PICKS = [['お互いのペース', 'clock'], ['楽しむ気持ち', 'smile'], ['相手への思いやり', 'heart'], ['自分らしさ', 'leaf'], ['誠実さ', 'shield'], ['長く続く関係', 'users'],
    ['感謝を伝えること', 'gift'], ['挑戦する気持ち', 'trophy'], ['好きを大切に', 'star'], ['のんびりした時間', 'cup'], ['約束を守ること', 'pen'], ['新しい発見', 'compass']];
  var VALUE_PICK_MAX = 5;
  function careValues(p) { var v = (p.values || []).filter(function (x) { return x && x.q === CARE_Q && x.show !== false; })[0]; return v ? String(v.a || '').split('・').map(function (x) { return x.trim(); }).filter(Boolean) : []; }
  function valueIcon(l) { var x = VALUE_PICKS.filter(function (v) { return v[0] === l; })[0]; return x ? x[1] : 'spark'; }
  function valuesV63(p, o) {
    var list = careValues(p);
    if (!list.length) return v63Own(o) ? v63Head('values', '価値観', 'care-edit', o) + v63Empty('care-edit', '大切にしていることを選ぶ', o) : '';
    return v63Head('values', '価値観', 'care-edit', o) + '<p class="mini">' + CARE_Q + '</p><ul class="chips tg63-l">' + list.map(function (l) { return '<li class="chip lchip tg63">' + lg(valueIcon(l)) + esc(l) + '</li>'; }).join('') + '</ul>';
  }
  // v6.3：本文の並び（本人・公開確認・相手のページで同じ。/t/ も lib/starconnect-share.mjs で同じ順）
  function bodyV63(p, o, vis, order, raw) {
    var own = v63Own(o), body = '', shown = 0, seenA = {};
    var bl = function (b) { var x = blockHtml({ id: b.id, show: true }, p, o, b.idx, raw.length, true); if (x) shown++; return x || ''; };
    var builtIn = function (id) { return C.BLOCK_IDS ? C.BLOCK_IDS.indexOf(id) >= 0 : !(p.custom && p.custom[id]); };
    var isOn = function (id) { return o.own && !UI.previewAs ? true : vis.indexOf(id) >= 0; };
    body += aboutV63(p, o);
    // 交流（声のかけ方 → 人数 → 送る操作）
    var wel = order.filter(function (b) { return b.id === 'welcome'; }).map(bl).join('');
    var rxs = !o.own || UI.previewAs ? reactStrip(p, !!UI.previewAs) : '', cnt = !o.own && LIVE.on ? rxAppHtml(p) : '';
    var social = commonCard(p, o) + talkHtml(p, o) + (!o.own && F('interaction') ? relationPanel(p) : '');
    var gp = wel ? '' : igHtml(C.interactionGroups({ vc: p.vc, genderPref: p.genderPref }));   // 交流の欄を出さない人も、カードの VC と交流したい相手は同じ形で
    if (wel || rxs || cnt || social || gp || own) body += v63Head('welcome', '交流', 'welcome-edit', o) + (wel || gp ? '' : v63Empty('welcome-edit', 'DM・タメ口・マルチ・VC などを選ぶ', o)) + wel + gp + cnt + rxs + social;
    // 私の旅
    var card = cardFigure(p, o), party = '';
    if (isOn('party')) { var px = SEC.party(p, o); if (px || own) party = v63Head('', 'お気に入り編成', 'party-edit', o, true) + (px || v63Empty('party-edit', 'お気に入りの編成を登録する（4人を選ぶだけ）', o)); }
    var uid = typeof uidRow === 'function' ? uidRow(p, o) : '';
    var jr = favV63(p, o) + elbV63(p, o) + basicV63(p, o) + (uid ? '<div class="v63-uid">' + uid + '</div>' : '') + party + playV63(p, o);
    if (card || jr) { body += '<span id="pf-journey"></span>' + v63Head('journey', '私の旅', 'card-edit', o) + (card ? '<div class="pf-record" id="pf-record">' + card + '</div>' : '') + '<div class="v63-j">' + jr + '</div>'; shown++; }
    // 私らしさ（診断。本人が飾った時だけ）
    var self = order.filter(function (b) { return b.area === 'self'; }).map(bl).join('');
    if (LIVE.on && !self) self = bl({ id: 'eti', idx: 0 });   // ETI は隠せない（12/22）：項目の表示の設定に関わらず出す
    if (self) { body += v63Head('self', S6_AREA.self, '', o) + self; seenA.self = 1; }
    // 価値観（大切にしていること）
    if (isOn('values') || own) { var vv = valuesV63(p, o); if (vv) { body += vv; shown++; } }
    // 自分で足した項目（「＋」から）。既製の「私の世界」などは出さない
    var cust = order.filter(function (b) { return !builtIn(b.id) && b.area !== 'self' && b.area !== 'welcome'; }).map(bl).join('');
    if (cust) body += '<div class="v63-cust">' + cust + '</div>';
    return { html: body, shown: shown, seen: seenA };
  }
  // ---------- v6.3：項目ごとの編集シート ----------
  function v63Actions() { return '<div class="row sheet-actions"><button type="button" class="btn line" data-act="close-sheet">やめる</button><button class="btn" type="submit">保存する</button></div>'; }
  function introSheet() {
    var m = me(), v = m.about || '', tags = tagList(m);
    openSheet('<form id="introForm"><h2 class="sheet-t">私について</h2><p class="faint">自由に書けます（' + C.ABOUT_LINES + '行・' + C.ABOUT_MAX + '字まで）。</p>' +
      '<label class="field"><span class="vh">自己紹介</span><textarea name="about" rows="10" maxlength="' + C.ABOUT_MAX + '" placeholder="例：週末の夜に、のんびり探索しています。&#10;推しはタルタリヤ。景色のいい場所を見つけるのが好きです。">' + esc(v) + '</textarea></label>' +
      '<p class="faint" id="introCount"></p>' +
      '<p class="mini">プロフィールタグ</p>' + (tags.length ? '<ul class="chips tg63-l">' + tags.map(function (l) { return '<li class="chip lchip tg63">' + lg(ptagIcon(l)) + esc(l) + '</li>'; }).join('') + '</ul>' : '<p class="faint">まだ選んでいません。</p>') +
      '<button type="button" class="btn line block" data-act="ptag-edit">' + I.edit + 'タグを選ぶ（' + C.PTAG_MAX + '件まで）</button>' + v63Actions() + '</form>');
    introCount();
  }
  function gamesSheet() {
    var g = C.cleanGames(me().games), rows = [];
    for (var i = 0; i < C.GAMES_MAX; i++) rows.push('<label class="field"><span class="vh">ゲーム' + (i + 1) + '</span><input name="game' + i + '" maxlength="' + C.GAME_LEN + '" autocomplete="off" value="' + esc(g[i] || '') + '" placeholder="' + (i ? '' : '例：崩壊：スターレイル') + '"></label>');
    openSheet('<form id="gamesForm"><h2 class="sheet-t">ほかに好きなゲーム</h2><p class="faint">' + C.GAMES_MAX + '件まで・1件' + C.GAME_LEN + '字まで。URL は入れられません。空にした欄は削除されます。</p>' + rows.join('') + v63Actions() + '</form>');
  }
  function introCount() { var t = document.querySelector('#introForm textarea'), c = document.getElementById('introCount'); if (!t || !c) return; var n = t.value.split('\n').length; c.textContent = n + '/' + C.ABOUT_LINES + '行・' + t.value.length + '/' + C.ABOUT_MAX + '字'; c.classList.toggle('warn', n > C.ABOUT_LINES); }
  function favSheet() {
    var m = me(), list = (m.oshi || []).slice(0, FAV_CHAR_MAX), notes = m.oshiNotes || {}, rows = '';
    for (var i = 0; i < FAV_CHAR_MAX; i++) {
      var n = list[i] || '';
      rows += '<div class="fav63-f"><span class="fav63-mi" aria-hidden="true"><img data-fav-mi="' + i + '" src="' + favIconSrc(n) + '" alt="" width="36" height="36"></span><label class="field"><span>' + (i + 1) + '人目</span><input name="fav' + i + '" list="fcChars" maxlength="20" autocomplete="off" value="' + esc(n) + '" placeholder="キャラの名前（例：タルタリヤ）"></label>' +
        '<label class="field"><span>好きな理由 <em>任意・' + C.OSHI_NOTE_LINES + '行まで</em></span><textarea name="why' + i + '" rows="3" maxlength="' + C.OSHI_NOTE_MAX + '" placeholder="例：不器用でも信念を貫くところ">' + esc(notes[n] || '') + '</textarea></label></div>';
    }
    openSheet('<form id="favForm"><h2 class="sheet-t">好きなキャラ</h2><p class="faint">' + FAV_CHAR_MAX + '人まで。選んだキャラのモチーフと元素の色で表示します。</p>' + rows +
      '<datalist id="fcChars">' + C.CHARACTERS.map(function (c) { return '<option value="' + esc(c.name) + '">'; }).join('') + '</datalist>' + v63Actions() + '</form>');
  }
  function elbSheet() {
    var m = me(), cur = m.battle || [];
    openSheet('<form id="elbForm" class="bt-pick"><h2 class="sheet-t">好きな元素・戦い方</h2>' + elementPicker(elementsOf(m)) +
      '<p class="mini">戦い方のこだわり <em class="faint">' + C.BATTLE_MAX + 'つまで</em></p>' + (cur.length > C.BATTLE_MAX ? '<p class="notice">' + I.info + '<span>前に' + cur.length + 'つ選んでいます。残したい' + C.BATTLE_MAX + 'つになるよう外してください。</span></p>' : '') +
      '<div class="bt-grid">' + C.BATTLE_STYLES.map(function (b) { return battleCard(b, cur.indexOf(b.id) >= 0, 'bt-tap'); }).join('') + '</div>' + v63Actions() + '</form>');
  }
  var PLATFORMS63 = ['PC', 'PS5', 'PS4', 'iOS', 'Android', 'Xbox'];
  function basicSheet() {
    var m = me(), plat = String(m.platform || '').split(/[・\/、,\s]+/).filter(Boolean);
    var sel = function (name, list, v) { var has = !v || list.indexOf(v) >= 0; return '<select name="' + name + '"><option value="">未設定</option>' + (has ? '' : '<option selected>' + esc(v) + '</option>') + list.map(function (x) { return '<option' + (x === v ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>'; };
    var wl = String(m.worldLevel || '').replace(/^WL\s*/i, '');
    openSheet('<form id="basicForm"><h2 class="sheet-t">プレイ情報</h2><p class="faint">どれも任意です。プロフィールカードにも使われます。</p>' +
      '<div class="row"><label class="field"><span>冒険ランク</span><input name="ar" inputmode="numeric" maxlength="2" value="' + esc(m.ar || '') + '" placeholder="1〜60"></label>' +
      '<label class="field"><span>世界ランク</span>' + sel('worldLevel', ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'], wl) + '</label></div>' +
      '<label class="field"><span>活動時間</span><input name="hours" maxlength="30" value="' + esc(m.hours || '') + '" placeholder="例：平日 21:00–24:00"></label>' +
      '<div class="field"><span>プレイ環境 <em>複数選べます</em></span><div class="seg-chips">' + PLATFORMS63.map(function (x) { return '<button type="button" class="chip" data-multi="plat" data-v="' + x + '" aria-pressed="' + (plat.indexOf(x) >= 0) + '">' + x + '</button>'; }).join('') + '</div></div>' +
      '<div class="row"><label class="field"><span>サーバー</span>' + sel('server', PROF.options.server || [], m.server || '') + '</label>' +
      '<label class="field"><span>プレイ歴</span><input name="since" maxlength="30" value="' + esc(m.since || '') + '" placeholder="例：2021年から"></label></div>' +
      '<p class="faint">UID は別の欄（UID）から登録します。</p>' + v63Actions() + '</form>');
  }
  function playSheet() {
    var m = me(), cur = C.playOf(m), lf = m.lookingFor || [];
    openSheet('<form id="playForm"><h2 class="sheet-t">原神で好きなこと・旅の楽しみ方</h2>' +
      '<div class="field"><span>原神で好きなこと <em>' + C.PLAY_MAX + 'つまで</em></span><div class="seg-chips">' + C.GAME_LIKES.map(function (l) { return '<button type="button" class="chip" data-act="play-tap" data-v="' + esc(l) + '" aria-pressed="' + (cur.indexOf(l) >= 0) + '">' + lg(C.likeIcon(l) || 'spark') + esc(l) + '</button>'; }).join('') + '</div></div>' +
      '<div class="field"><span>出会いたい仲間 <em>複数選べます</em></span><div class="seg-chips">' + (PROF.options.lookingFor || []).map(function (l) { return '<button type="button" class="chip" data-multi="lf" data-v="' + esc(l) + '" aria-pressed="' + (lf.indexOf(l) >= 0) + '">' + esc(l) + '</button>'; }).join('') + '</div></div>' + v63Actions() + '</form>');
  }
  function careSheet() {
    var cur = careValues(me());
    openSheet('<form id="careForm"><h2 class="sheet-t">価値観</h2><p class="faint">' + CARE_Q + 'を ' + VALUE_PICK_MAX + ' つまで選べます。</p><div class="lk-grid v63-vg">' +
      VALUE_PICKS.map(function (v) { var on = cur.indexOf(v[0]) >= 0; return '<button type="button" class="lk' + (on ? ' on' : '') + '" data-multi="care63" data-v="' + esc(v[0]) + '" aria-pressed="' + on + '">' + lg(v[1]) + '<span>' + esc(v[0]) + '</span></button>'; }).join('') +
      '</div>' + v63Actions() + '</form>');
  }
  // 「プロフィールを編集」（X と同じ）：アイコン・背景・名前・年代・性別・MBTI・SNS。タイプ・自己紹介は各欄で
  function quickKeep() { var f = document.getElementById('quickForm'); if (!f) return; var d = {}; Array.prototype.forEach.call(f.elements, function (el) { if (el.name) d[el.name] = el.type === 'checkbox' ? el.checked : el.value; }); UI.quickDraft = d; }
  // v6.4：年齢は「数値」「以上」「〇〇代」から選ぶ
  var AGE_DECADES = ['10代', '20代', '30代', '40代', '50代', '60代', '50代以上', '60代以上'];
  function ageField(v, pre) {
    var a = C.ageParts(v) || (v === '20歳以上' ? { mode: 'plus', n: 20 } : null), mode = a ? (a.mode === 'decade' ? 'decade' : a.mode) : '';
    var dec = a && a.mode === 'decade' ? v : '', num = a && a.mode !== 'decade' ? a.n : '';
    var mo = [['', '未設定'], ['exact', '数値（例：25歳）'], ['plus', '以上（例：18歳以上）'], ['decade', '〇〇代（例：20代）']];
    return '<div class="age-f" data-am="' + mode + '"><select name="' + pre + 'ageMode" aria-label="年齢の入れ方">' + mo.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === mode ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>' +
      '<span class="age-n"><input name="' + pre + 'ageNum" type="number" inputmode="numeric" min="' + 13 + '" max="99" value="' + esc(num) + '" aria-label="年齢（数字）"><i>歳</i><i class="age-plus">以上</i></span>' +
      '<select class="age-d" name="' + pre + 'ageDec" aria-label="年代">' + AGE_DECADES.map(function (x) { return '<option' + (x === dec ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></div>';
  }
  function readAge(f, pre) {
    pre = pre || ''; var mode = f.elements[pre + 'ageMode'].value, n = parseInt(f.elements[pre + 'ageNum'].value, 10);
    if (!mode) return { ok: true, v: '' };
    if (mode === 'decade') return { ok: true, v: f.elements[pre + 'ageDec'].value };
    if (!(n >= 13 && n <= 99)) return { ok: false };
    return { ok: true, v: n + '歳' + (mode === 'plus' ? '以上' : '') };
  }
  var QUICK_SNS = [['x', 'X', '@ユーザー名 か https://x.com/…'], ['blog', 'Web', 'https:// から始まる URL']];
  function quickFields(m) {
    var d = UI.quickDraft || {}, val = function (k, v) { return k in d ? d[k] : v; }, minor = m.minor || C.ageMinor(m.age);
    var gen = val('gender', C.genderOf(m.gender));
    var row = function (label, inner, cls) { return '<div class="xr' + (cls ? ' ' + cls : '') + '"><span class="xr-k">' + label + '</span><div class="xr-v">' + inner + '</div></div>'; };
    return '<form id="quickForm" class="quick-f x-ed">' +
      row('名前', '<input name="name" maxlength="24" aria-label="名前" value="' + esc(val('name', m.name)) + '">') +
      row('自己紹介', '<textarea name="headline" rows="3" maxlength="' + C.HEADLINE_MAX + '" aria-label="自己紹介" placeholder="名前の下に出る、短い紹介（' + C.HEADLINE_LINES + '行まで）">' + esc(val('headline', m.headline || '')) + '</textarea>') +
      QUICK_SNS.map(function (r) { if (r[0] === 'x') return row('X', xField(m, d), 'sns-f'); return row(r[1], '<input name="sns_' + r[0] + '" maxlength="200" autocomplete="off" aria-label="' + r[1] + '" value="' + esc(val('sns_' + r[0], snsOf(m, r[0]))) + '" placeholder="' + esc(r[2]) + '">', 'sns-f'); }).join('') +
      row('年齢', ageField('ageMode' in d ? (d.ageMode === 'decade' ? d.ageDec : d.ageMode && d.ageNum ? d.ageNum + '歳' + (d.ageMode === 'plus' ? '以上' : '') : '') : m.age, '') + '<label class="chk"><input type="checkbox" name="agePublic"' + (val('agePublic', !!m.agePublic) && !minor ? ' checked' : '') + (minor ? ' disabled' : '') + '> ページに出す</label>' + (minor ? '<p class="faint">18歳未満・10代の方は、年齢をページに出せません。</p>' : '')) +
      row('性別', '<select name="gender" aria-label="性別"><option value="">未設定</option>' + C.GENDERS.map(function (x) { return '<option' + (x === gen ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select><label class="chk"><input type="checkbox" name="genderPublic"' + (val('genderPublic', !!m.genderPublic) ? ' checked' : '') + '> ページに出す</label>') +
      row('MBTI', '<select name="mbti" aria-label="MBTI"><option value="">選ばない</option>' + MBTI.map(function (x) { return '<option' + (val('mbti', m.mbti || '') === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select>') +
      '<p class="faint">年齢・性別は「ページに出す」を選んだ時だけ、タイプ名の横に出ます（例：18↑ / ♀ / INFP）。MBTI は自己申告で、元素診断の結果とは別です。</p>' +
      '<button class="btn block" type="submit">保存</button></form>';
  }
  function renderProfile(p, o) {
    var m = o.own ? me() : null, cov = coverOf(p);
    var h = '<div class="pf v6' + (F('cosmetics') ? cosClass(p.id) : '') + themeAttr(p) + '">';
    var P1 = !F('interaction'), prev = o.own && !!UI.previewAs, owner = o.own && !UI.previewAs;
    o.tap = false;   // 第6回：常に出ていた鉛筆はやめ、「編集」を押した時だけ道具を出す
    if (o.own && P1 && o.home) {
      var VJ = { public: 'URLを開いた人の見え方', linked: '相互リンクからの見え方', connected: '旅の仲間からの見え方' };
      // v6.2 S6：公開確認は「URLを開いた人」から。会員・旅の仲間に見える内容が違う時だけ切り替えを出す。下書き／公開中を明示し、実 URL は公開中だけ
      if (prev) {
        var pvDiff = JSON.stringify(C.publicProfile(S, m.id, m.id, 'public')) !== JSON.stringify(C.publicProfile(S, m.id, m.id, 'connected'));
        h += '<div class="pf-bar prev"><span class="tag">' + I.eye + VJ[UI.previewAs] + '</span><span class="mp-status' + (m.published ? ' on' : '') + '">' + (m.published ? '公開中' : '下書き（未公開）') + '</span><span class="sp"></span>' +
          (pvDiff ? '<button class="mode" data-act="preview-cycle">切り替え</button>' : '') + '<button class="btn small" data-act="preview-end">戻る</button></div>' +
          (m.published && p.slug ? '<p class="pv-url faint">公開 URL：/t/' + esc(urlId(p)) + '</p>' : '<p class="pv-url faint">公開すると、この内容が公開 URL に出ます。</p>');
      }
      else if (o.edit) h += '<div class="pf-bar edit-bar"><b>編集中</b><span class="sp"></span><button class="tool" data-act="design-open">' + PALETTE + '<span>見た目</span></button><button class="tool" data-act="edit-menu">' + I.layers + '<span>項目</span></button><button class="btn small" data-act="edit-mode">完了</button></div>';
      else h += '<div class="pf-bar own-top"><span class="mp-status' + (m.published ? ' on' : '') + '">' + (m.published ? '公開中' : '未公開') + '</span><span class="sp"></span><button class="icon-btn" data-act="preview-public" aria-label="公開ページを確認" title="公開ページを確認">' + I.eye + '</button><button class="icon-btn" data-act="share" data-slug="' + esc(p.slug) + '" aria-label="ページの URL を共有" title="共有">' + I.share + '</button><button class="mode edit-go" data-act="edit-mode" aria-pressed="false">' + I.edit + '編集</button></div>';
    } else if (o.own) {
      h += '<div class="pf-bar"><span class="label">マイページ</span>' + (UI.previewAs ? '<span class="tag">' + (UI.previewAs === 'public' ? '他の人からの見え方' : UI.previewAs === 'linked' ? '相互リンクからの見え方' : '仲間からの見え方') + '</span>' : '') +
        '<span class="sp"></span><button class="icon-btn" data-act="design-open" aria-label="見た目を変える">' + PALETTE + '</button><button class="icon-btn" data-act="starter-open" aria-label="はじめ方を選ぶ">' + I.layers + '</button><button class="mode" data-act="preview-cycle" aria-label="見え方を切り替える">' + I.eye + '</button>' +
        '<button class="mode' + (o.edit ? ' on' : '') + '" data-act="edit-mode" aria-pressed="' + !!o.edit + '">編集</button><button class="icon-btn" data-act="share" data-slug="' + esc(p.slug) + '" aria-label="共有">' + I.share + '</button></div>';
    } else {
      h += '<div class="pf-bar"><span class="sp"></span>' + (guest() ? '' : '<button class="icon-btn" data-act="safety" data-to="' + esc(p.id) + '" aria-label="ブロック・通報">' + svg('<circle cx="6" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18" cy="12" r="1"/>', 2) + '</button>') + '</div>';
    }
    if (owner && P1 && o.home && !o.edit) h += statsLine(p.id);
    if (o.edit && !(P1 && o.home)) h += '<button class="card-change" data-act="design-open">' + I.image + '表紙と見た目を変える' + I.edit + '</button>';
    // どのブロックが見えているか（上部に出すものは、本人が隠していない時だけ）
    var vis = o.edit ? m.blocks.filter(function (b) { return b.show; }).map(function (b) { return b.id; }) : p.blocks.slice();
    var has = { about: vis.indexOf('about') >= 0, likes: vis.indexOf('likes') >= 0, welcome: vis.indexOf('welcome') >= 0, links: vis.indexOf('links') >= 0 };
    h += heroHtml(p, o, has, '');
    // 本人：X のプロフィールのように、名前の欄のすぐ下に「編集」と「共有」
    if (owner && P1 && o.home && !o.edit) h += '<div class="pf-own-acts"><button class="btn line" data-act="prof-quick">' + I.edit + 'プロフィールを編集</button><button class="btn line" data-act="share" data-slug="' + esc(p.slug) + '">' + I.share + 'プロフィールを共有</button></div>';
    // v6.2 S6：本人・公開確認・相手のページ（#/p/）・公開 URL（/t/）は同じ並び。
    //   顔と声 → 私について → 交流 → 私の旅（カード → 好きなキャラ → 活動時間・遊び方 → 一緒に旅をするなら）→ 私らしさ → 任意の項目
    var raw = o.edit ? m.blocks.map(function (b) { return { id: b.id, show: b.show }; }) : p.blocks.map(function (id) { return { id: id, show: true }; });
    var AO = ['welcome', 'journey', 'self', 'about', 'world'];
    var order = C.groupByArea(raw, p.custom).filter(function (b) { return b.show; }).sort(function (x, y) { return (AO.indexOf(x.area) - AO.indexOf(y.area)) || (x.idx - y.idx); });
    var shown = 0, body = '', seen = {};
    var openArea = function (a) {
      if (seen[a]) return '';
      seen[a] = true; return '<h2 class="area-h" data-area="' + a + '">' + '<span class="en">' + (SEC_EN_AREA[a] || '') + '</span>' + esc(S6_AREA[a] || C.AREAS[a]) + '</h2>';
    };
    var blocksOf = function (area) {
      var out = '';
      order.filter(function (b) { return b.area === area; }).forEach(function (b) {
        var x = blockHtml({ id: b.id, show: true }, p, o, b.idx, raw.length, !out);
        if (x) { shown++; out += x; }
      });
      return out;
    };
    var bv = bodyV63(p, o, vis, order, raw); body += bv.html; shown += bv.shown; seen.self = bv.seen.self;
    h += '<div class="pf-blocks">' + (o.edit ? '<button class="ins" data-act="add-sec" data-after="-1" aria-label="先頭にブロックを追加">' + I.plus + '</button>' : '') + body + '</div>';
    if (o.edit) h += '<button class="add-sec" data-act="add-sec">' + I.plus + 'ブロックを追加</button>';
    else if (!LIVE.on && owner && P1 && o.home) h += growGuide(m);   // 12/22：「プロフィールを充実させる」は公開初期は出さない（デモの画面だけ）
    else if (!shown && !paraOf(p)) h += '<p class="faint">まだブロックがありません。</p>';
    if (!o.own && p.hidden.length && F('interaction')) h += '<div class="locked-note">' + I.lock + '<span>旅の仲間になると見られる項目：' + p.hidden.map(function (k) { return esc(FIELD_LABEL[k] || k); }).join('・') + '</span></div>';
    if (!o.own && !p.diagnosis && !seen.self) h += '<div class="pf-understand"><a href="#/compat/' + esc(p.slug) + '" data-auth>' + EMB.others + '<span><b>共通点と関わり方を見る</b><span>好きなもの・遊び方から、もう少し知る</span></span>' + I.chev + '</a></div>';
    if (o.own && !o.edit && !UI.previewAs && !(P1 && o.home)) h += '<div class="pf-foot-actions"><a class="btn line" href="#/settings">' + I.gear + '公開の設定</a><a class="btn line" href="#/published">' + I.share + '共有</a></div>';
    h += '<footer class="pf-foot"><span class="brand">星 縁</span><span>あなたの世界を、ひとつのページに。</span>' + (!o.own ? '<p class="faint">' + esc(p.name) + 'さんのページは、旅人カードから作られています。</p><a class="btn block" href="' + (STANDALONE ? '#' : CARD_MAKER) + '" data-act="visitor-card">' + I.card + '自分も旅人カードを作る（無料）</a>' : prev ? makerLink('あなたも旅人カードとページを作る（無料）', 'btn line block') : '') + '</footer></div>';
    return h;
  }
  // 第12回：本人だけに見える集計（誰が見たかは出さない）
  function statsLine(id) {
    var st = C.pageStats(S, S.me, id); if (!st) return '';
    return '<div class="own-stats" aria-label="このページの反応（この集計は本人だけに表示）"><span><b>' + st.views + '</b>ページ閲覧</span><span><b>' + st.hearts + '</b>共感</span><span><b>' + st.stars + '</b>仲良くしたい</span><em>この集計は本人だけに表示</em></div>';
  }
  function paraOf(p) { return !!(p.about || p.headline); }
  var SEC_EN_AREA = { intro: 'ABOUT', values: 'VALUES', about: 'FAVORITES', journey: 'JOURNEY', welcome: 'SOCIAL', world: 'WORLD', self: 'NATURE' };
  var AREA_SKIP_TITLE = { journey: 1, welcome: 1, eti: 1 };   // 領域の見出しと同じ名前のブロックは、小見出しを省く
  function linkIcon(kind) { return ({ x: IX, youtube: I.play, twitch: I.broadcast, instagram: I.camera, hoyolab: I.layers, blog: I.book })[kind] || I.globe; }
  // 他の人のページ：あなたとの共通点と、控えめな交流の操作（常時固定はしない）
  function relationPanel(p) {
    var h = '';
    if (!guest()) {
      var pts = C.commonFor(S, S.me, p.id);
      if (pts.length) h += '<div class="common"><span class="lbl">' + I.spark + 'あなたとの共通点</span>' + chipList(pts.map(function (x) { return x.text; })) + '</div>';
      var disc = C.disclosedTo(S, S.me, p.id);
      if (Object.keys(disc).length) h += '<div class="disclosed"><span class="lbl">' + I.lock + esc(p.name) + 'さんがあなたにだけ見せている情報</span><dl class="facts">' + Object.keys(disc).map(function (k) { return '<dt>' + esc(C.DISCLOSE_FIELDS[k]) + '</dt><dd>' + esc(disc[k]) + '</dd>'; }).join('') + '</dl></div>';
    }
    if (!F('interaction')) return h;
    var hs = !guest() && heartSent(p.id), ss = !guest() && starSent(S.me, p.id), rs = !guest() && starSent(p.id, S.me);
    var mutual = !guest() && C.isMutual(S, S.me, p.id);
    h += '<div class="pf-actions"><button class="act' + (hs ? ' on' : '') + '" data-act="heart" data-to="' + esc(p.id) + '">' + (hs ? I.heartF : I.heart) + 'ハート</button>' +
      '<button class="act' + (ss ? ' on' : '') + '" data-act="star" data-to="' + esc(p.id) + '">' + (ss ? I.starF : I.star) + (rs && !ss ? 'スターを返す' : 'スター') + '</button>' +
      '<a class="act" href="#/compat/' + esc(p.slug) + '" data-auth>' + I.spark + '相性を見る</a></div>';
    h += rxAppHtml(p);
    if (mutual) h += '<div class="pf-actions two"><a class="act" href="#/invite/' + esc(p.slug) + '">' + I.gamepad + '初めてのマルチに招待</a><a class="act" href="#/grants/' + esc(p.slug) + '">' + I.lock + '見せる情報</a></div>';
    else h += '<p class="faint center">' + (!guest() && C.isLinked(S, S.me, p.id) ? '相互リンクです。スターを送り合うと旅の仲間になります。' : 'ハートを送り合うと相互リンク、スターを送り合うと旅の仲間。') + '</p>';
    return h;
  }
  var SEC = {
    about: function (p) {
      if (!p.about && !p.personality.length) return '';
      return (p.about ? '<p class="prose">' + esc(p.about) + '</p>' : '') + (p.personality.length ? chipList(p.personality) : '');
    },
    diagnosis: function (p, o) {
      if (!p.diagnosis) return o.own && o.edit ? '<p class="faint">診断の結果は、公開に同意した時だけここに並びます。</p>' : '';
      var d = p.diagnosis;
      return '<div class="diag"><div class="diag-ic"' + pac(p) + '>' + (ELI[p.diagElementKey] || '') + '</div><div><p class="eyebrow-s">元素診断（ETI）</p><b class="diag-t">' + esc(d.label) + '</b><span class="diag-s">' + esc((EL_BY[p.diagElementKey] || {}).ja || '') + '元素・' + esc(weaponOf(d.typeCode)) + '</span></div></div>' +
        (d.summary ? '<p class="prose">' + esc(d.summary) + '</p>' : '') + (o.own ? '<p class="faint">邪眼診断を受けると、その結果もここに並べられます（デモでは未接続）。</p>' : '') + '<p class="faint">本人が公開に同意した診断の結果です。</p>';
    },
    journey: function (p, o) {
      // 数字の大きな枠はやめ、左に項目・右に値の行だけ
      var row = function (lab, val, key) {
        if (val) return '<div><dt>' + lab + '</dt><dd>' + esc(val) + '</dd></div>';
        if (key && p.hidden.indexOf(key) >= 0) return '<div class="locked"><dt>' + lab + '</dt><dd>' + I.lock + '</dd></div>';
        return '';
      };
      // 第31回：冒険ランク・プレイ環境・活動時間は名前の下の「旅人のプロフィール」に出す（ここでは鍵付きの時だけ）
      var rows = (p.ar ? '' : row('冒険ランク', '', 'ar')) + row('サーバー', p.server) + row('世界ランク', p.worldLevel) + row('プレイ歴', p.since) + row('平日', p.weekday !== p.hours ? p.weekday : '') + row('休日', p.holiday);
      var u = typeof uidRow === 'function' && o ? uidRow(p, o) : '';
      return rows || u ? '<dl class="kv">' + rows + '</dl>' + u : '';
    },
    playstyle: function (p) {
      // v6.2 S6：「原神で好きなこと」を出している時は、同じ意味の遊び方を二重に出さない（データは残す）
      //   遊び方は「私の旅」の先頭（journeyHead）で、好きなこと → なければ旧の遊び方、の1回だけ出す
      var ps = [];
      if (!ps.length && !p.lookingFor.length) return '';
      var mine = guest() || p.id === S.me ? [] : me().lookingFor;
      return (ps.length ? chipList(ps) : '')   // 見出しはブロック名「旅の楽しみ方」と重ねない
 +
        (p.lookingFor.length ? '<p class="mini">どんな仲間と出会いたい？</p><div class="chips">' + p.lookingFor.map(function (t) { return '<span class="chip' + (mine.indexOf(t) >= 0 ? ' common' : '') + '">' + esc(t) + '</span>'; }).join('') + '</div>' : '') ;
    },
    likes: function (p) {
      var mine = guest() || p.id === S.me ? [] : me().likes, pl = C.playOf(p);
      var rest = p.likes.filter(function (l) { return pl.indexOf(C.likeName(l)) < 0 && l !== '朝型' && l !== '夜型'; });   // 第35回：「原神で好きなこと」に出したものは重ねない。推しキャラは「原神での私」へ
      return (p.featured ? '<div class="featured"><p class="eyebrow-s">いちばん好きなこと</p><b>' + esc(p.featured) + '</b><p>' + esc(p.reason) + '</p></div>' : '') +
        // 第12回：代表6つ＋もっと見る（第35回で名前の欄から、この欄へ移した）
        (rest.length ? '<div class="chips">' + rest.slice(0, 6).map(function (l) { return likeChip(C.likeName(l), mine); }).join('') + (rest.length > 6 ? '<details class="more-likes"><summary>もっと見る（' + (rest.length - 6) + '）</summary>' + rest.slice(6).map(function (l) { return likeChip(C.likeName(l), mine); }).join('') + '</details>' : '') + '</div>' : '');
    },
    values: function (p) {
      var vs = p.values.filter(function (v) { return v.a && v.show !== false; });
      if (!vs.length) return '';
      return vs.map(function (v) { return '<div class="qa"><span class="q">' + esc(v.q) + '</span><p>' + esc(v.a) + '</p></div>'; }).join('');
    },
    gallery: function (p) {
      if (!p.gallery.length) return '';
      var fig = function (g) { return '<figure><img src="' + esc(asset(g.src)) + '" alt="' + esc(g.caption) + '" loading="lazy"><figcaption>' + esc(g.caption) + '</figcaption></figure>'; };
      // イラストはページ全体で3枚まで（運営者の指示。以前に4枚以上を保存した人も、表示は先頭の3枚）
      return '<div class="gallery">' + p.gallery.slice(0, C.ILLUST_MAX).map(fig).join('') + '</div>' + (p.sample ? '<p class="faint">見本の画像です。</p>' : '');
    },
    works: function (p) { var w = linksHost(p) === 'works' ? worksAndLinks(p) : ''; return w ? '<span id="pf-works"></span>' + w : ''; },
    links: function (p) { var w = worksAndLinks(p); return w ? '<span id="pf-works"></span>' + w : ''; },   // 空なら見出しごと出さない
  };

  // 第11回：作品とリンクは一つの欄に。作品（大きく）→ リンク（一行）の順
  function linksHost(p) { var ids = (p.blocks || []).map(function (b) { return typeof b === 'string' ? b : b.show ? b.id : ''; }); return ids.indexOf('links') >= 0 ? 'links' : 'works'; }
  function worksAndLinks(p) {
    var w = p.works || [], l = p.links || [];
    if (!w.length && !l.length) return '';
    var wk = PROF.options.workKinds;
    var cards = w.map(function (x) {
      var inner = (x.img ? '<img src="' + esc(x.img) + '" alt="' + esc(x.title || '作品の画像') + '" loading="lazy">' : '') + '<div class="wk-t"><span class="k">' + esc(wk[x.kind] || 'その他') + '</span>' + (x.title ? '<b>' + esc(x.title) + '</b>' : '') + (x.note ? '<p>' + esc(x.note) + '</p>' : '') + (x.url ? '<span class="wk-host">' + esc(C.urlHost(x.url)) + ' ›</span>' : '') + '</div>';
      return x.url ? '<button class="work2' + (x.img ? ' has-img' : '') + '" data-act="demo-link">' + inner + '</button>' : '<div class="work2' + (x.img ? ' has-img' : '') + '">' + inner + '</div>';
    }).join('');
    var rows = l.map(function (x) { return '<button class="linkrow" data-act="demo-link">' + linkIcon(x.kind) + '<span class="t"><b>' + esc(x.label) + '</b><span>' + esc(/^https?:/i.test(x.handle) ? C.urlHost(x.handle) : (PROF.options.linkKinds[x.kind] || 'リンク') + (x.handle ? '・' + x.handle : '')) + '</span></span>' + I.chev + '</button>'; }).join('');
    return (cards ? '<div class="works2">' + cards + '</div>' : '') + rows + '<p class="faint">デモのリンクです（外部には移動しません）。</p>';
  }
  var LINK_GUESS = [[/(^|\.)(x|twitter)\.com$/, 'x'], [/youtu(\.be|be\.com)$/, 'youtube'], [/twitch\.tv$/, 'twitch'], [/instagram\.com$/, 'instagram'], [/hoyolab\.com$/, 'hoyolab'], [/(note\.com|hatenablog|ameblo|fc2)/, 'blog']];
  function guessKind(url) { var h = C.urlHost(url) || ''; for (var i = 0; i < LINK_GUESS.length; i++) if (LINK_GUESS[i][0].test(h)) return LINK_GUESS[i][1]; return ''; }
  function wlDraft(m) { return m.works.map(function (w) { return Object.assign({ t: 'work' }, w); }).concat(m.links.map(function (l) { return Object.assign({ t: 'link' }, l); })); }
  function wlRow(r, i, m) {
    var o = PROF.options, del = '<button type="button" class="pen" data-act="row-del" data-i="' + i + '" aria-label="削除">' + I.x + '</button>';
    if (r.t === 'work') {
      var img = r.media && m.media && m.media[r.media] ? m.media[r.media].src : '';
      return '<div class="editrow wl-work" data-row="' + i + '" data-t="work"><div class="wl-top"><b class="mini">大きく紹介</b><span class="sp"></span><button type="button" class="btn quiet small" data-act="wl-toggle" data-i="' + i + '">一行に戻す</button>' + del + '</div>' +
        '<div class="wl-photo">' + (img ? '<img src="' + esc(img) + '" alt="">' : '') + '<label class="btn line small upl">' + I.plus + (img ? '写真を変える' : '写真を添える') + '<input type="file" accept="image/*" data-wupload="' + i + '" hidden></label>' + (img ? '<button type="button" class="btn quiet small" data-act="wl-nophoto" data-i="' + i + '">写真を外す</button>' : '') + '</div>' +
        '<input name="wt_' + i + '" placeholder="題名（写真だけでも載せられます）" maxlength="40" value="' + esc(r.title || '') + '">' +
        '<textarea name="wn_' + i + '" rows="2" maxlength="120" placeholder="ひとこと（任意）">' + esc(r.note || '') + '</textarea>' +
        '<input class="wide" name="wu_' + i + '" placeholder="URL（任意）" maxlength="200" value="' + esc(r.url || '') + '">' +
        '<select name="wk_' + i + '" aria-label="作品の種類">' + Object.keys(o.workKinds).map(function (k) { return '<option value="' + k + '"' + (r.kind === k ? ' selected' : '') + '>' + esc(o.workKinds[k]) + '</option>'; }).join('') + '</select>' +
        '<input type="hidden" name="wm_' + i + '" value="' + esc(r.media || '') + '"></div>';
    }
    return '<div class="editrow wl-link" data-row="' + i + '" data-t="link"><input class="wide" name="lh_' + i + '" placeholder="URL か ID を貼る" maxlength="200" value="' + esc(r.handle || '') + '">' + del +
      '<input name="ll_' + i + '" placeholder="表示名（空なら自動）" maxlength="30" value="' + esc(r.label || '') + '"><select name="lk_' + i + '" aria-label="リンクの種類">' + Object.keys(o.linkKinds).map(function (k) { return '<option value="' + k + '"' + (r.kind === k ? ' selected' : '') + '>' + esc(o.linkKinds[k]) + '</option>'; }).join('') + '</select>' +
      '<button type="button" class="btn quiet small wl-big" data-act="wl-toggle" data-i="' + i + '">大きく紹介する（題名・写真・ひとこと）</button></div>';
  }

  // セクションの編集（シート）
  function visSel(k) { var m = me(); return '<select class="vis" name="vis_' + k + '" aria-label="' + esc(FIELD_LABEL[k] || k) + 'の公開範囲">' + C.VIS_LEVELS.map(function (v) { return '<option value="' + v + '"' + (m.visibility[k] === v ? ' selected' : '') + '>' + esc(PROF.fieldVisibility[v]) + '</option>'; }).join('') + '</select>'; }
  function multi(name, all, cur) { return '<div class="chips">' + all.map(function (x) { return '<button type="button" class="chip" data-multi="' + name + '" data-v="' + esc(x) + '" aria-pressed="' + (cur.indexOf(x) >= 0) + '">' + esc(x) + '</button>'; }).join('') + '</div>'; }
  function sel(name, all, cur) { return '<select name="' + name + '">' + all.map(function (x) { return '<option' + (cur === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>'; }
  function secEditor(sec) {
    var m = me(), o = PROF.options, f = '';
    if (sec === 'works') sec = 'links';
    var title = sec === 'basic' ? 'ひとこと' : o.blocks[sec];
    if (sec === 'basic') f = '<label class="field"><span>ひとこと <em>' + C.HEADLINE_LINES + '行・' + C.HEADLINE_MAX + '字まで・名前の下</em></span><textarea name="headline" rows="3" maxlength="' + C.HEADLINE_MAX + '">' + esc(m.headline) + '</textarea></label><p class="faint">名前・元素・活動時間などカードに載る内容は、旅人カードで変えられます。</p>';
    else if (sec === 'about') f = easyPanel(m) + '<label class="field"><span>自己紹介 <em>400字まで・改行はそのまま表示</em></span><textarea name="about" rows="6" maxlength="400">' + esc(m.about) + '</textarea></label><p class="mini">性格タグ（6つまで）</p>' + multi('personality', o.personality, m.personality);
    else if (sec === 'diagnosis') f = '<p class="muted">元素診断のタイプ：<b>' + esc(m.diagnosis.label || '未受検') + '</b></p><label class="field"><span>公開範囲 ' + visSel('diagnosis') + '</span></label><p class="faint">診断結果をページに出すかどうかは、診断の同意設定に従います（デモでは変更不可）。</p>';
    else if (sec === 'journey') f = ['server', 'ar', 'worldLevel', 'since', 'weekday', 'holiday'].map(function (k) {
      return '<label class="field"><span>' + esc(FIELD_LABEL[k]) + ' ' + visSel(k) + '</span>' + (k === 'server' ? sel('server', o.server, m.server) : '<input name="' + k + '" maxlength="30" value="' + esc(m[k] || '') + '">') + '</label>';
    }).join('');
    else if (sec === 'playstyle') f = '<p class="mini">旅の楽しみ方</p>' + multi('playstyle', o.playstyle, m.playstyle) + '<p class="mini">どんな仲間と出会いたい？</p>' + multi('lookingFor', o.lookingFor, m.lookingFor) + '<p class="faint">どんなふうに仲良くなりたいかは「私との付き合い方」で選べます。</p>';
    else if (sec === 'likes') f = '<label class="field"><span>いちばん好きなこと</span>' + sel('featured', m.likes, m.featured) + '</label><label class="field"><span>その理由 <em>80字まで</em></span><textarea name="reason" rows="2" maxlength="80">' + esc(m.reason) + '</textarea></label>' +
      favPicker(m.oshi) + '<a class="btn line small" href="#/search">好みカードを追加・外す</a>';
    else if (sec === 'values') f = '<p class="faint">答えたい質問だけで大丈夫です。候補を押すと入ります。ページに飾るのは ' + C.VALUES_SHOW_MAX + ' つまでです。</p>' + valueQs(m).map(function (q, i) {
      var cur = m.values.filter(function (v) { return v.q === q.q; })[0];
      return '<div class="field vq"><span>' + esc(q.q) + '</span>' + (q.opts.length ? '<div class="chips">' + q.opts.map(function (a) { return '<button type="button" class="chip" data-act="val-sug" data-i="' + i + '" data-t="' + esc(a) + '">' + esc(a) + '</button>'; }).join('') + '</div>' : '') +
        '<textarea name="val_' + i + '" rows="2" maxlength="140">' + esc(cur ? cur.a : '') + '</textarea><label class="chk"><input type="checkbox" name="vshow_' + i + '"' + (cur && cur.show !== false ? ' checked' : '') + '> ページに飾る</label></div>';
    }).join('');
    else if (sec === 'gallery') {
      if (!UI.draft) UI.draft = m.gallery.map(function (g) { return Object.assign({}, g); });
      var L = C.LIMITS, inBlocks = C.illustrations(m) - m.gallery.length, left = Math.max(0, C.ILLUST_MAX - inBlocks - UI.draft.length);   // ほかのブロックの画像と合わせて3枚まで
      f = '<label class="field"><span>公開範囲 ' + visSel('gallery') + '</span></label>' + UI.draft.map(function (g, i) {
        var kb = C.dataUriBytes(g.src);
        return '<div class="galrow" data-row="' + i + '"><img src="' + esc(asset(g.src)) + '" alt=""><div><input name="gc_' + i + '" maxlength="30" placeholder="説明" value="' + esc(g.caption) + '"><span class="faint">' + (kb > 0 ? Math.round(kb / 1024) + 'KB（この端末で縮小済み）' : '見本の画像（共有素材・容量を使わない）') + '</span></div><button type="button" class="pen" data-act="gal-del" data-i="' + i + '" aria-label="削除">' + I.x + '</button></div>';
      }).join('') +
        (left > 0 ? '<label class="btn line small upl">' + I.plus + '画像を追加（あと ' + left + ' 枚）<input type="file" accept="image/*" data-upload="gallery" hidden></label>' : '<p class="faint">画像はページ全体で ' + C.ILLUST_MAX + ' 枚までです' + (inBlocks ? '（ほかの欄に ' + inBlocks + ' 枚あります）' : '') + '。</p>') +
        '<p class="faint">選んだ画像はこの端末で長辺1280px・' + L.galleryImageKB + 'KB 以下に縮めてから保存します（JPEG/WebP）。高画質の元画像はサーバーに置きません。</p>';
    }
    else if (sec === 'links') {
      if (!UI.draft) UI.draft = wlDraft(m);
      f = '<p class="faint">URL を貼るだけなら一行で載ります。紹介したい作品は「大きく紹介する」で、題名・写真・ひとことを添えられます。</p><label class="field"><span>リンクの公開範囲 ' + visSel('links') + '</span></label>' +
        UI.draft.map(function (r, i) { return wlRow(r, i, m); }).join('') +
        '<button type="button" class="btn line small" data-act="row-add">' + I.plus + 'リンクを追加</button>';
    }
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
    if (sec === 'playstyle') { x.playstyle = picked('playstyle'); x.lookingFor = picked('lookingFor'); }
    if (sec === 'likes') { x.oshi = favRead(f); x._featured = fd.featured; x._reason = fd.reason; }
    if (sec === 'values' && f.querySelectorAll('input[name^="vshow_"]:checked').length > C.VALUES_SHOW_MAX) return { _err: 'ページに飾るのは ' + C.VALUES_SHOW_MAX + ' つまでです' };
    if (sec === 'values') x.values = valueQs(me()).map(function (q, i) { return { q: q.q, a: fd['val_' + i] || '', show: !!(f.elements['vshow_' + i] && f.elements['vshow_' + i].checked) }; }).filter(function (v) { return v.a.trim(); });
    if (sec === 'gallery') x.gallery = Array.prototype.map.call(f.querySelectorAll('[data-row]'), function (r) { var i = +r.getAttribute('data-row'); return { src: UI.draft[i].src, caption: fd['gc_' + i] || '' }; });
    if (sec === 'links') {
      x.works = []; x.links = []; x._rows = [];
      Array.prototype.forEach.call(f.querySelectorAll('[data-row]'), function (r) {
        var i = r.getAttribute('data-row');
        if (r.getAttribute('data-t') === 'work') { var w = { t: 'work', kind: fd['wk_' + i], title: fd['wt_' + i] || '', note: fd['wn_' + i] || '', url: (fd['wu_' + i] || '').trim(), media: fd['wm_' + i] || '' }; x._rows.push(w); x.works.push(w); }
        else {
          var h = (fd['lh_' + i] || '').trim(), kind = fd['lk_' + i], label = (fd['ll_' + i] || '').trim(), g = /^https?:/i.test(h) ? guessKind(h) : '';
          if (g && (kind === 'x' || kind === 'other') && !label) kind = g;
          if (!label && h) label = /^https?:/i.test(h) ? (g ? PROF.options.linkKinds[g] : C.urlHost(h)) : PROF.options.linkKinds[kind] || h;
          var l = { t: 'link', kind: kind, label: label, handle: h }; x._rows.push(l); x.links.push(l);
        }
      });
    }
    return x;
  }
  function addSecSheet() {
    var m = me(), hidden = m.blocks.map(function (b, i) { return { b: b, i: i }; }).filter(function (x) { return !x.b.show; });
    openSheet('<h2 class="sheet-t">セクションを追加</h2><p class="faint">ページに並べたいものを選んでください。並びは、各セクションの矢印で変えられます。</p>' +
      (hidden.length ? '<div class="list">' + hidden.map(function (x) { return '<button class="frow as-btn" data-act="block-show" data-i="' + x.i + '"><span class="sq">' + I.plus + '</span><span class="t"><b>' + esc(PROF.options.blocks[x.b.id]) + '</b><span>' + esc(SEC_HINT[x.b.id] || '') + '</span></span></button>'; }).join('') + '</div>' : emptyState(I.layers, 'すべてのセクションを表示しています。')) +
      '<button class="btn line block" data-act="close-sheet">閉じる</button>');
  }
  var SEC_HINT = { about: '自分の紹介文と性格タグ', diagnosis: '元素診断・邪眼診断から分かる性格', journey: '冒険ランク・活動時間・プレイ環境', playstyle: '遊び方・探している関係', likes: '好きなこと・趣味・推し', values: '大切にしている価値観', gallery: 'スクリーンショット・イラスト', works: '活動実績・作品（作品・リンクにまとめて表示）', links: 'SNS・作品・外部サイト（URLを貼るだけ）' };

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
    if (F('discovery')) h += '<h2 class="sec-title">もっと深く探す</h2>' + discoveryBlock();
    h += '<p class="faint">「見本」は架空の旅人です。似ている人と、補い合う人は別の探し方です。</p></div>';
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
    var itl = loadIntent(), ctxh = '';
    if (itl) { var pvx = itl.key === 'type_report' && TR.preview(itl.code, TD && TD.TYPES), whoI = itl.subject ? C.personBySlug(S, itl.subject) : null;
      ctxh = '<div class="panel login-buy"><p class="kicker">購入を続ける</p><dl class="facts"><dt>商品</dt><dd>' + esc(C.SHOP_GROUP_JA[C.SHOP_GROUP[itl.key]]) + '・' + esc(C.SHOP_TITLE[itl.key]) + '</dd>' + (whoI ? '<dt>対象</dt><dd>' + esc(whoI.name) + 'さん' + (itl.record ? '（' + esc(itl.record) + '）' : '') + '</dd>' : '') + (pvx ? '<dt>対象</dt><dd>' + esc(pvx.name) + 'タイプ</dd>' : '') + '<dt>戻る先</dt><dd>ログイン後、価格と対象を確かめてから同じ購入画面へ</dd></dl></div>'; }
    var h = '<div class="page"><p class="kicker">SIGN IN</p><h1 class="ttl">' + (itl ? 'ログインして購入を続ける' : '自分のページへ') + '</h1>' + ctxh + '<p class="muted">ログインすると、カードの公開・ページの編集・ハートやスター・相性を使えます。ログイン後は元の画面に戻ります。</p>' +
      '<button class="btn block" data-act="real-login">Google でログイン <span class="tag real">実接続</span></button>' +
      '<p class="faint">既存のアカウント（Preview の接続先）を使います。' + (REAL.error ? 'この環境ではログインの設定を読めませんでした（' + esc(REAL.error) + '）。' : '') + '実アカウントの方をデモの人物として扱うことはありません（購入はサーバー接続後）（サーバー保存は未接続）。</p><hr class="rule">' +
      '<button class="btn line block" data-act="demo-login">デモとしてログイン（澪） <span class="tag mock">模擬</span></button><p class="faint">Preview 専用。この端末の画面の印だけで、サーバーの権限は発行しません。</p></div>';
    return { title: 'ログイン', back: '#/card', body: h };
  };

  // =====================================================================
  // 第38回：ショップと共通の購入入口
  //   価格付きのボタン → #/buy（購入内容の確認＝決済画面の代わり）→「テスト決済で支払う」。画面を開いただけでは注文を作らない。
  //   未ログインは商品・対象・入口を短時間保持してログインへ。ログイン後に同じ購入へ戻る（別端末・再ログインでも期限内なら復帰）
  // =====================================================================
  var INTENT_KEY = 'seien_buy_intent_v1';
  function shopCtx() { return { eti: ETI, pair: PAIR, records: function (id) { return recordsOf(id); } }; }
  function slugOf(id) { var p = person(id); return p ? p.slug : ''; }
  function buyHash(key, t, from) {
    var x = t || {}, tg = x.subject ? slugOf(x.subject) : (x.code || '');
    return '#/buy/' + key + '/' + encodeURIComponent(tg || '-') + '/' + encodeURIComponent(x.record || '-') + '/' + encodeURIComponent(from || '');
  }
  function parseBuy(arg) {
    var a = String(arg || '').split('/'), key = a[0] || '', tg = a[1] && a[1] !== '-' ? a[1] : '', rec = a[2] && a[2] !== '-' ? a[2] : '', from = a[3] || '';
    var t = { record: rec };
    if (C.SHOP_GROUP[key] === 'type' || C.SHOP_GROUP[key] === 'theme') t.code = tg;
    else if (tg) { var p = C.personBySlug(S, tg); t.subject = p ? p.id : ''; t.slug = tg; }
    return { key: key, t: t, from: from };
  }
  function offerOf(key, t) { return C.shopOffer(S, shopCtx(), viewerId(), key, t || {}); }
  function readHref(o) {
    if (o.group === 'other') return '#/sharedread/' + esc(slugOf(o.target.subject)) + (o.target.record ? '/' + esc(o.target.record) : '');
    if (o.group === 'pair') return '#/pairreport/' + esc(o.purchase || '');
    if (o.group === 'type') return '#/tr/' + esc(o.target.code);
    if (o.group === 'theme') return themeCardHref(o.target.code);
    return '#/archive';
  }
  // 第45回：有償カードテーマ。カードの作成画面（Preview）でテーマを試す・使う。単体版では作成画面が無いのでショップの詳細へ
  function themeCardHref(k) { return STANDALONE ? '#/shop/theme/' + esc(k) : '/traveler.html?theme=' + esc(k) + '&amp;from=seien&amp;back=' + encodeURIComponent('/seien.html#/shop/theme/' + k); }
  function themeImg(k) { return asset('/assets/seien/shop/theme/' + k + '.webp'); }
  // 価格付きのボタン（状態ごとに一つだけ）。opt.cls / opt.label / opt.hidePrep / opt.hideStop
  function buyBtn(key, t, from, opt) {
    var o = offerOf(key, t), x = opt || {}, cls = x.cls || 'btn block', price = o.priceJPY > 0 ? yen(o.priceJPY) : '';
    var href = buyHash(key, t, from), lbl = x.label ? esc(x.label) + '　' : '';
    if (o.status === 'buyable' || o.status === 'login') return '<a class="' + cls + ' buy-cta" data-buy="' + esc(key) + '" data-from="' + esc(from || '') + '" href="' + esc(href) + '">' + (o.upgrade ? lbl + '差額 税込' + price + 'で' + esc(o.title) + 'へ' : lbl + '税込' + price + 'で購入へ') + '</a>';
    if (o.status === 'pending') return '<a class="' + cls + ' buy-cta" data-buy="' + esc(key) + '" href="' + esc(href) + '">' + lbl + '決済を再開</a>';
    if (o.status === 'owned') return '<a class="btn line block" href="' + readHref(o) + '">' + (x.ownedLabel ? esc(x.ownedLabel) : lbl + '購入済み・読む') + '</a>';
    if (o.status === 'need_diag') return STANDALONE ? '<button class="btn line block" data-act="rediag">診断して結果を見る（無料）</button>' : '<a class="btn line block" href="/">診断して結果を見る（無料）</a>';
    if (o.status === 'select') return '<a class="btn line block" href="#/shop/' + esc(o.group) + '">ショップで対象を選ぶ</a>';
    if (o.status === 'preparing') return x.hidePrep ? '' : '<button class="btn line block" disabled>' + lbl + '準備中</button>';
    return x.hideStop ? '' : '<p class="faint">' + esc(shopReason(o.reason)) + '</p>';
  }
  function shopReason(r) {
    var M = { no_text: 'この診断の解析は購入できません（対応する本文がありません）。', not_pilot: '先行販売の対象外です。', no_consent: 'この記録は販売対象として共有されていません。', withdrawn: '共有が停止されています。', age_buyer: '年齢確認を済ませると購入できます。', age_subject: '相手の年齢確認が済んでいないため購入できません。', needs_review: '本人が共有内容を確認し直しています。', no_record: 'この記録は見つかりません。', self: 'ご自身の解析は「自分の診断」から購入できます。', not_companion: '旅の仲間（お互いにスター）になると購入できます。', subject_opt_out: '相手が相性解析を受け付けていません。', self_opt_out: '設定で相性解析を止めています。', subject_no_diag: '相手の診断がまだありません。', subject_old: '相手の診断が以前の版です。', subject_incomplete: '相手の診断に、比べるのに必要な項目がそろっていません。', self_incomplete: 'あなたの診断に、比べるのに必要な項目がそろっていません。', version_mismatch: '二人の診断の採点の版が違います。', blocked: '購入できません。', unpublished: '公開が停止されています。', stopped: '一時的に停止しています。', minor: '購入できません。' };
    return M[r] || errText(r);
  }
  function saveIntent(b) {
    var it = C.makeIntent(b.key, { subject: b.t.slug || '', record: b.t.record || '', code: b.t.code || '' }, b.from);
    if (!it) return;
    try { localStorage.setItem(INTENT_KEY, JSON.stringify(it)); sessionStorage.setItem(NEXT_KEY, intentHash(it)); } catch (e) { /* 保持できなくても続ける */ }
  }
  function loadIntent() { try { var it = C.readIntent(localStorage.getItem(INTENT_KEY)); if (!it) localStorage.removeItem(INTENT_KEY); return it; } catch (e) { return null; } }
  function clearIntent() { try { localStorage.removeItem(INTENT_KEY); } catch (e) { /* 続ける */ } }
  function intentHash(it) { return '#/buy/' + it.key + '/' + encodeURIComponent(it.subject || it.code || '-') + '/' + encodeURIComponent(it.record || '-') + '/' + encodeURIComponent(it.from || ''); }
  function targetLine(o) {
    if (o.group === 'self') return o.record ? esc(o.record.date) + 'の' + (o.record.kind === 'jagan' ? '邪眼診断' : '元素診断') + (o.record.label ? '・' + esc(o.record.label) : '') : '最新の診断';
    if (o.group === 'type') { var pv = TR.preview(o.target.code, TD && TD.TYPES); return pv ? esc(pv.name) + 'タイプ（このタイプに共通する解説）' : ''; }
    if (o.group === 'theme') return o.theme ? '「' + esc(o.theme.name) + '」（' + esc(o.theme.elementJa) + 'のテーマ）' : '';
    if (o.group === 'other') return esc(o.target.name || '') + 'さん' + (o.record ? '・' + esc(o.record.date) + 'の診断（' + esc(o.record.typeName) + '）' + (o.record.latest ? '' : '・過去の記録') : '');
    return 'あなたと' + esc(o.target.name || '') + 'さん' + (o.dates ? '（あなた：' + esc(o.dates.buyer) + '・' + esc(o.types.buyer) + '／相手：' + esc(o.dates.subject) + '・' + esc(o.types.subject) + '）' : '');
  }
  function contentLine(o) {
    if (o.key === 'self_insight') return '診断の結果を深く読み解く解析レポート（既存の商品）';
    if (o.key === 'self_complete') return '解析レポート＋完全解析の章（既存の商品）' + (o.upgrade ? '。解析レポートは購入済みのため差額です' : '');
    if (o.group === 'other') return (o.key === 'shared_full' ? '共有された完全解析（通常解析の章を含む）' : '共有された通常解析') + '・購入時の版で固定';
    if (o.key === 'pair_detail') return '相性レポートの内容＋場面別の章（遊ぶ予定・連絡とVC・マルチでの役割・意見が違ったとき・遊んだ後の振り返り）' + (o.upgrade ? '。同じ二人・同じ記録の相性レポートは購入済みのため差額です' : '');
    if (o.group === 'theme') return 'プロフィールカードの完成デザイン（背景と枠）。ETIの1/4〜4/4で同じ画像を使います。紋章の形・タイプ名・菱形の点灯はあなたのETIのまま、紋章の色だけテーマに合わせます';
    if (o.key === 'pair_report') return '本編8面＋詳細4面：二人の相性と3つの近さ、似ている所と違う所、相手という人、自分の感じ方、似ているキャラ、一緒に楽しめそうなこと、関わり方（あなたの視点）';
    return '35タイプ共通の解説（5章）。個人の診断結果や背景特典は含みません';
  }
  function benefitLine(o) {
    if (o.group === 'other' && o.bg) return o.bg.none ? '背景特典なし（この過去の記録は対象外）' : (o.bg.already ? shBgLabel(o.bg.element, o.bg.stage) + '（解放済み）' : shBgLabel(o.bg.element, o.bg.stage) + 'を解放');
    if (o.group === 'self') return o.key === 'self_complete' ? '本人の元素の背景 4/4（カードの点灯も本人の段階で）' : '本人の元素の背景 3/4';
    if (o.group === 'theme') return 'ETIの結果・段階・レポートの権限は変わりません';
    return 'なし';
  }
  // 第38回：自分の解析への入口（商品と対象が決まる画面では1回で決済画面へ）
  function selfCta(from) {
    var o = offerOf('self_insight', {}), key = 'self_insight';
    if (o.status === 'owned') { var o2 = offerOf('self_complete', {}); if (o2.status === 'owned') return guest() ? '' : '<div class="own-offer"><p class="mini">最新の診断は完全解析まで読めます</p><a class="btn line block" href="#/shop/self">過去の診断から購入</a></div>'; key = 'self_complete'; }
    return '<div class="own-offer"><p class="mini">あなた自身の解析</p>' + buyBtn(key, {}, from) + '</div>';
  }
  var SHOP_NAME = { self_complete: 'ETI完全解析', self_insight: 'ETI解析', pair_report: '二人の相性解析', type_report: 'タイプ解説' };
  function buyArt(o) {
    if (o.key === 'self_complete' || o.key === 'self_insight') return coverImg(o.key, 'sh-thumb', '');
    if (o.group === 'theme' && o.target && o.target.code) return '<img class="sh-thumb wide" src="' + themeImg(o.target.code) + '" alt="">';
    if (o.target && o.target.subject) { var p = person(o.target.subject); if (p) return o.group === 'pair' ? '<span class="sh-thumb av2">' + av(me(), 'sm') + av(p, 'sm') + '</span>' : '<span class="sh-thumb av2">' + av(p, 'md') + '</span>'; }
    return '<span class="sh-thumb ic">' + I.book + '</span>';
  }
  // 戻る：S2〜S4 の対象選択へ（選んだ記録・相手・タイプを保つ）
  function buyBack(o, b) {
    var t = b.t || {};
    if (o.group === 'self') return '#/shop/' + (o.key === 'self_complete' ? 'complete' : 'insight') + (t.record ? '/' + t.record : '');
    if (o.group === 'pair') return '#/shop/pair' + (t.slug ? '/' + t.slug : '');
    if (o.group === 'other') return '#/shop/other' + (t.slug ? '/' + t.slug : '');
    if (o.group === 'type') return '#/shop/type' + (t.code ? '/' + t.code : '');
    if (o.group === 'theme') return b.from === 'card' && !STANDALONE ? '/traveler.html?theme=' + (t.code || '') + '&from=seien' : '#/shop/theme' + (t.code ? '/' + t.code : '');
    return '#/shop';
  }
  V.buy = function (arg) {
    var b = parseBuy(arg);
    if (!C.SHOP_GROUP[b.key]) return { title: '購入', back: '#/shop', body: '<div class="page">' + emptyState(I.info, errText('not_found')) + '</div>' };
    if (guest()) {
      if (REAL.user) return { title: '購入', back: '#/shop', body: '<div class="page"><div class="notice">' + I.info + '<span>実アカウントでの購入は、サーバーへの接続後に使えます。デモの人物としての操作とは分けています（Preview）。</span></div><button class="btn line block" data-act="demo-login">デモとしてログインして試す <span class="tag mock">模擬</span></button></div>' };
      saveIntent(b); mlog('auth_start', { entry: b.from || 'direct', product: b.key }); setTimeout(function () { go('#/login'); }, 0); return null;
    }
    var o = offerOf(b.key, b.t);
    if (o.status === 'owned') { setTimeout(function () { location.replace(readHref(o).replace(/&amp;/g, '&')); }, 0); return null; }
    if (o.status === 'select') { setTimeout(function () { go('#/shop/' + o.group); }, 0); return null; }
    if (!render.keep) mlog('checkout_open', { entry: b.from || 'direct', product: b.key });
    var price = o.priceJPY > 0 ? yen(o.priceJPY) : '', priceT = o.priceJPY > 0 ? yenT(o.priceJPY) : '';
    var chg = UI.buyChanged; UI.buyChanged = '';
    var h = '<div class="page buy shop2"><p class="kicker">CHECKOUT</p><h1 class="ttl sh-ttl">購入内容の確認</h1>' + (chg ? '<div class="notice warn" role="alert">' + I.info + '<span>' + esc(chg) + '</span></div>' : '') +
      '<div class="sh-buyhead">' + buyArt(o) + '<div><b>' + esc(SHOP_NAME[o.key] || o.title) + (o.upgrade ? '（差額）' : '') + '</b><span>' + esc(C.SHOP_GROUP_JA[o.group]) + '</span></div></div>' +
      '<div class="panel"><dl class="facts">' +
      '<dt>' + (o.group === 'type' ? 'タイプ' : o.group === 'pair' ? '二人' : '対象') + '</dt><dd>' + targetLine(o) + '</dd><dt>受け取るもの</dt><dd>' + esc(contentLine(o)) + (o.key === 'pair_report' ? '<br>' + '<a class="mini p2-sample" href="#/pairsample">見本を読む（架空の二人・はじめの3面）</a>' : '') + '</dd><dt>特典</dt><dd>' + esc(benefitLine(o)) + '</dd>' +
      '</dl><hr class="rule">' +
      (o.upgrade && o.fullJPY ? '<dl class="sh-break"><dt>通常価格</dt><dd>' + yenT(o.fullJPY) + '</dd><dt>購入済みの分</dt><dd>−' + yenT(o.fullJPY - o.priceJPY) + '</dd></dl>' : '') +
      '<div class="total"><span class="muted">税込の支払総額</span><span class="price">' + (priceT || '—') + '</span></div>' +
      (o.testPrice ? '<p class="faint">テスト価格（Preview）。実売の価格は未設定です。</p>' : '') + (o.rebuy ? '<p class="faint">以前の診断記録で購入したレポートは別のものとしてそのまま読めます。今回は新しい記録での購入です。</p>' : '') + '</div>';
    if (o.status === 'buyable' || o.status === 'pending') {
      h += '<div class="notice">' + I.info + '<span>テスト決済の模擬です（Preview 専用）。実際の請求は起きません。<span class="tag mock">模擬</span></span></div>' +
        '<button class="btn block sh-go" data-act="shop-pay" data-key="' + esc(b.key) + '" data-sub="' + esc(b.t.subject || '') + '" data-rec="' + esc(o.target.record || b.t.record || '') + '" data-code="' + esc(b.t.code || '') + '" data-from="' + esc(b.from) + '" data-price="' + (o.priceJPY | 0) + '">' + (o.status === 'pending' ? '決済を再開する（税込 ' + priceT + '）' : '税込 ' + priceT + 'を支払う') + ' <span class="tag mock">テスト決済</span></button>';
    } else if (o.reason === 'age_buyer') {
      h += '<div class="notice">' + I.info + '<span>先行販売は、年齢確認を済ませた方だけが購入できます。確認済みなら再入力はいりません。</span></div><button class="btn line block" data-act="sh-age">年齢確認を済ませる（デモ）</button>';
    } else if (o.status === 'need_diag') {
      h += '<div class="notice">' + I.info + '<span>診断の結果があると購入できます。</span></div>' + buyBtn(b.key, b.t, b.from);
    } else {
      h += '<div class="notice">' + I.info + '<span>' + esc(o.status === 'preparing' ? 'この商品は準備中です（販売は始まっていません）。' : shopReason(o.reason)) + '</span></div>';
    }
    h += '<div class="panel sh-terms"><dl class="facts"><dt>数量</dt><dd>1</dd><dt>お支払い</dt><dd>1回のみ・買い切り（自動の更新なし）</dd><dt>提供時期</dt><dd>支払いの確認後すぐ（私の記録から読めます）</dd>' +
      '<dt>取消・返金</dt><dd>デジタル商品のため購入後の取消はできません。二重の請求・未納品は返金します（実売前に条件を確定）。</dd>' +
      '<dt>お問い合わせ</dt><dd>設定 → お問い合わせ</dd><dt>訂正</dt><dd>支払う前なら、戻って商品・対象を選び直せます。</dd></dl></div>' +
      '<a class="btn quiet block" href="' + esc(buyBack(o, b)) + '">戻る（商品・対象を選び直す）</a></div>';
    return { title: '購入', back: buyBack(o, b), body: h };
  };
  V.bought = function (id) {
    var o = (S.selfOrders || []).filter(function (x) { return x.id === id && x.buyer === S.me; })[0];
    if (!o) return { title: '購入', back: '#/archive', body: '<div class="page">' + emptyState(I.lock, errText('not_found')) + '</div>' };
    var paid = o.status === 'paid';
    var rec = recordsOf(S.me).filter(function (r) { return r.id === o.record; })[0];
    var h = '<div class="page shop2 sh-done"><p class="kicker">THANK YOU</p><h1 class="ttl sh-ttl">' + (paid ? 'お支払いを確認しました' : '支払いを確認中です') + '</h1>' +
      '<div class="sh-buyhead">' + buyArt({ key: o.product, target: {} }) + '<div><b>' + esc(SHOP_NAME[o.product] || C.SHOP_TITLE[o.product]) + (o.upgrade ? '（差額）' : '') + '</b><span>' + (rec ? recLine(rec) : 'あなたの診断') + '・' + yen(o.amountJPY) + '（テスト）</span></div></div>' +
      (paid ? '<a class="btn block sh-go" href="#/archive">レポートを読む</a><a class="btn quiet block" href="#/archive">私の記録へ</a>' + (o.product === 'self_complete' || o.product === 'self_insight' ? '<a class="btn line block" href="#/card">解放された背景でカードを作る</a>' : '') :
        '<div class="notice">' + I.clock + '<span>決済の確定を待っています。この画面で二重に支払う必要はありません。</span></div><button class="btn line block" data-act="sh-recheck">状態を確認する</button>') + '</div>';
    return { title: '購入', back: '#/archive', body: h };
  };
  // 第45回：カードテーマの購入完了。購入だけでは公開中のカードを切り替えない（作成画面の「このテーマを使う」で適用）
  V.themedone = function (id) {
    var o = (S.cardThemes || []).filter(function (x) { return x.id === id && x.buyer === S.me; })[0];
    if (!o) return { title: '購入', back: '#/shop/theme', body: '<div class="page">' + emptyState(I.lock, errText('not_found')) + '</div>' };
    var paid = o.status === 'paid', nm = C.CARD_THEME_JA[o.theme], ej = C.CARD_THEME_EL_JA[o.theme];
    var h = '<div class="page shop2 sh-done"><p class="kicker">THANK YOU</p><h1 class="ttl sh-ttl">' + (paid ? 'お支払いを確認しました' : '支払いを確認中です') + '</h1>' +
      '<div class="sh-buyhead">' + buyArt({ group: 'theme', target: { code: o.theme } }) + '<div><b>カードテーマ「' + esc(nm) + '」</b><span>' + esc(ej) + 'のテーマ・' + yen(o.amountJPY) + '（テスト）</span></div></div>' +
      (paid ? '<p class="muted">購入後すぐに完成デザインを使えます。カードの作成画面で「このテーマを使う」を押すまで、公開中のカードの見た目は変わりません。</p>' +
        (STANDALONE ? '<div class="notice">' + I.info + '<span>カードの作成画面は Preview 版（/traveler）で開けます。</span></div>' : '<a class="btn block sh-go" href="' + themeCardHref(o.theme) + '" data-act="theme-go">カードの作成画面で使う</a>') + '<a class="btn quiet block" href="#/shop/theme">カードテーマの一覧へ</a>' :
        '<div class="notice">' + I.clock + '<span>決済の確定を待っています。この画面で二重に支払う必要はありません。</span></div><button class="btn line block" data-act="sh-recheck">状態を確認する</button>') + '</div>';
    return { title: '購入', back: '#/shop/theme', body: h };
  };
  // 第45回：ショップのカードテーマ（一覧 → 詳細。主操作は「自分のカードで試す」、副操作は既存の購入画面へ）
  function shopThemeRow() {
    return '<section class="sh-themes"><div class="sh-th-h"><h2>カードテーマ</h2><a class="mini" href="#/shop/theme">すべて見る</a></div><p class="faint">冬限定・プロフィールカードの完成デザイン・各 税込' + yenT(C.PRODUCTS.card_theme.priceJPY) + '・買い切り・' + esc(C.themeSaleLabel()) + '</p><div class="sh-th-strip">' +
      C.CARD_THEME_KEYS.map(function (k) { return '<a class="sh-th" href="#/shop/theme/' + k + '"><img src="' + themeImg(k) + '" alt="" loading="lazy"><span><b>' + esc(C.CARD_THEME_JA[k]) + '</b><small>' + esc(C.CARD_THEME_EL_JA[k]) + '</small></span></a>'; }).join('') + '</div></section>';
  }
  function shopTheme(sel) {
    var h = '<div class="page shop2 sh-detail">' + shopHead('カードテーマ', 'CARD THEME');
    if (sel && C.CARD_THEME_KEYS.indexOf(sel) >= 0) {
      var o = offerOf('card_theme', { code: sel }), nm = C.CARD_THEME_JA[sel], ej = C.CARD_THEME_EL_JA[sel];
      var main = o.status === 'owned' ? (STANDALONE ? '<button class="btn block sh-go" disabled>購入済み（作成画面は Preview 版で）</button>' : '<a class="btn block sh-go" href="' + themeCardHref(sel) + '" data-act="theme-go">カードに使う</a>') :
        o.status === 'pending' ? '<a class="btn block sh-go buy-cta" href="' + esc(buyHash('card_theme', { code: sel }, 'shop')) + '">決済を再開</a>' :
        o.status === 'stopped' && /^season_/.test(o.reason) ? '<p class="sh-season">' + esc(o.season.phase === 'before' ? '販売は' + o.season.label + 'です。' : 'この冬限定テーマの販売は終了しました。購入済みの方は引き続き使えます。') + '</p>' :
        (STANDALONE ? '' : '<a class="btn block sh-go" href="' + themeCardHref(sel) + '" data-act="theme-go">自分のカードで試す</a>') + (o.status === 'buyable' || o.status === 'login' ? '<a class="btn line block buy-cta" data-buy="card_theme" href="' + esc(buyHash('card_theme', { code: sel }, 'shop')) + '">税込 ' + yenT(o.priceJPY) + 'で購入へ</a>' : o.status === 'preparing' ? '<button class="btn line block" disabled>準備中</button>' : '');
      h += '<figure class="sh-th-big"><img src="' + themeImg(sel) + '" alt="カードテーマ「' + esc(nm) + '」の装着見本（架空の旅人）"><figcaption>装着見本・架空の旅人</figcaption></figure>' +
        '<div class="sh-th-meta"><div><b class="sh-th-name">' + esc(nm) + '</b><span>' + esc(ej) + 'のテーマ・冬限定（' + esc(o.season ? o.season.label : '') + '）</span></div>' + shopPriceTag(o, C.PRODUCTS.card_theme.priceJPY) + '</div>' +
        '<ul class="checks sh-know"><li>' + I.check + 'ETIの1/4〜4/4で同じ背景と枠を使います</li><li>' + I.check + '紋章の形とタイプ名はあなたのETI、色はこのテーマの' + esc(ej) + 'の色</li><li>' + I.check + '菱形はあなたのETI段階で点灯（未診断は1つ）</li><li>' + I.check + '購入しても、ETIの結果・段階・レポートの権限は変わりません</li></ul>' +
        '<div class="sh-cta"><div class="sh-cta-in">' + main + '</div></div>';
      h += '<h2 class="sec-title">ほかのテーマ</h2>';
    } else h += '<p class="muted">プロフィールカードの完成デザインです。購入後すぐに使えます。紋章の色はテーマに合わせ、菱形はあなたのETI段階に合わせて点灯します。</p>';
    h += '<div class="sh-th-grid">' + C.CARD_THEME_KEYS.filter(function (k) { return k !== sel; }).map(function (k) {
      var o2 = offerOf('card_theme', { code: k });
      return '<a class="sh-th" href="#/shop/theme/' + k + '"><img src="' + themeImg(k) + '" alt="" loading="lazy"><span><b>' + esc(C.CARD_THEME_JA[k]) + '</b><small>' + esc(C.CARD_THEME_EL_JA[k]) + '</small>' + shopPriceTag(o2, C.PRODUCTS.card_theme.priceJPY) + '</span></a>';
    }).join('') + '</div>';
    return { title: 'カードテーマ', back: sel ? '#/shop/theme' : '#/shop', body: h + '</div>' };
  }
  // ショップ：自分の診断／相手の診断／二人の相性／タイプ解説
  var SHOP_SECS = ['self', 'other', 'pair', 'type'];
  function shopRecent() { try { return JSON.parse(localStorage.getItem('seien_recent_v1') || '[]').filter(function (x) { return typeof x === 'string'; }).slice(0, 12); } catch (e) { return []; } }
  function pushRecent(id) { if (!id || id === S.me) return; try { var a = shopRecent().filter(function (x) { return x !== id; }); a.unshift(id); localStorage.setItem('seien_recent_v1', JSON.stringify(a.slice(0, 12))); } catch (e) { /* 続ける */ } }
  function shopCard(title, sub, body, cls) { return '<div class="shop-item' + (cls ? ' ' + cls : '') + '"><div class="si-h"><b>' + title + '</b>' + (sub ? '<span>' + sub + '</span>' : '') + '</div>' + body + '</div>'; }
  // =====================================================================
  // 第41回：ショップ改修（S1 トップ／S2 自分の解析・完全解析／S3 二人の相性／S4 旅人・タイプ）
  //   商品名・価格・操作はHTMLテキスト。価格と状態は既存の見積（shopOffer）だけから出す。画面を開いても注文は作らない
  // =====================================================================
  var SHOP_IMG = {
    complete: [{ src: '/assets/seien/shop/complete-three.webp', cap: '三層統合 — 元素・武器種・国家の重なり' }, { src: '/assets/seien/shop/complete-mirror.webp', cap: 'MIRROR — 近い人物上位3名との交わり' }],
    insight: [{ src: '/assets/seien/shop/insight-factors.webp', cap: 'あなたの元素（気質）特性 — 強み・弱みとスコアの根拠' }]
  };
  var SHOP_PROD = {
    complete: { key: 'self_complete', name: 'ETI完全解析', copy: '気質・行動・価値観を深く知る', cover: '/assets/seien/shop/complete-cover.webp', more: '内容を詳しく見る',
      know: ['気質・行動・価値観の三層が、どこで一致し、どこで引っ張り合うか', '20項目の山と谷、近い人物（MIRROR）上位3名との交わり', '曖昧な場面で、三つの層がどう表れるか（観察候補）'] },
    insight: { key: 'self_insight', name: 'ETI解析', copy: '自分の強みや傾向を知る', cover: '/assets/seien/shop/insight-cover.webp', more: '詳しく見る',
      know: ['元素・武器種・国家それぞれの特性と、強み・弱み', 'それぞれの判定に、どのスコアが寄与しているか', '近い人物と、行動スタイル・価値観のプロフィール'] }
  };
  var SHOP_COMPARE = [['読める内容', '元素・武器種・国家の特性、価値観10次元、行動スタイル5軸、Big Five', '三層統合、20軸の山と谷、ドメイン平均、COMPASS（全46ページ）'], ['人物との比較', '近しい人物4名', 'MIRROR・HIDDEN SHAPE・MENTOR'], ['閲覧できるレポート', '解析レポートだけ', '完全解析だけ（解析レポートは別の商品）'], ['特典', '本人の元素の背景 3/4', '本人の元素の背景 4/4']];
  var EL_KEY_JA = { 炎: 'pyro', 水: 'hydro', 風: 'anemo', 雷: 'electro', 草: 'dendro', 氷: 'cryo', 岩: 'geo' };
  function yenT(n) { return '¥' + Number(n).toLocaleString('ja-JP'); }
  function recLine(r) { return r ? esc(dateJa(r.date)) + '　' + (r.kind === 'jagan' ? '邪眼診断' : '元素診断') + (r.label ? '・' + esc(r.label) : '') : ''; }
  // 状態ごとの主操作（1画面に1つ）。label は購入前の文言
  function shopMain(o, key, t, from, opt) {
    var x = opt || {}, price = o.priceJPY > 0 ? yenT(o.priceJPY) : '', href = buyHash(key, t, from);
    if (o.status === 'buyable' || o.status === 'login') return '<a class="' + (x.cls ? x.cls + ' buy-cta' : 'btn block sh-go buy-cta') + '" data-buy="' + esc(key) + '" href="' + esc(href) + '">' + (o.upgrade ? '差額 税込 ' + price + 'で' + esc(o.title) + 'へ' : esc(x.buyLabel || '税込 ' + price + 'で購入へ')) + '</a>';
    if (o.status === 'pending') return '<a class="btn block sh-go buy-cta" data-buy="' + esc(key) + '" href="' + esc(href) + '">決済を再開</a>';
    if (o.status === 'owned') return '<a class="btn block sh-go" href="' + readHref(o) + '">' + esc(x.readLabel || 'レポートを読む') + '</a>';
    if (o.status === 'need_diag') return STANDALONE ? '<button class="btn block sh-go" data-act="rediag">無料で診断する</button>' : '<a class="btn block sh-go" href="/">無料で診断する</a>';
    if (o.status === 'select') return '<a class="btn block sh-go" href="#/shop/' + esc(o.group) + '">対象を選ぶ</a>';
    if (o.status === 'preparing') return '<button class="btn line block sh-go" disabled>準備中</button>';
    return '<p class="faint sh-stop">' + esc(shopReason(o.reason)) + '</p>';
  }
  function shopPriceTag(o, list) {
    if (o.status === 'owned') return '<span class="sh-price own">購入済み</span>';
    if (o.status === 'stopped' && o.season && /^season_/.test(o.reason)) return '<span class="sh-price">' + esc(o.season.label) + '</span>';   // v6.2：冬限定の期間外
    if (o.status === 'pending') return '<span class="sh-price">支払い途中</span>';
    if (o.upgrade && o.priceJPY > 0) return '<span class="sh-price"><small>差額 税込</small>' + yenT(o.priceJPY) + '</span>';
    return '<span class="sh-price"><small>税込</small>' + yenT(o.priceJPY > 0 ? o.priceJPY : list) + '</span>';
  }
  function shopHead(title, kicker) { return '<p class="kicker">' + esc(kicker) + '</p><h1 class="ttl sh-ttl">' + esc(title) + '</h1>'; }
  function zoomBtn(set, i, cls) { var g = SHOP_IMG[set][i]; return '<button class="sh-shot' + (cls ? ' ' + cls : '') + '" data-act="sh-zoom" data-set="' + set + '" data-i="' + i + '" aria-label="見本を拡大：' + esc(g.cap) + '"><img src="' + esc(asset(g.src)) + '" alt="" loading="lazy"><span class="sh-lbl">見本</span></button>'; }
  function openZoom(set, i, from) {
    var list = SHOP_IMG[set]; if (!list) return; i = Math.max(0, Math.min(list.length - 1, i | 0));
    var host = document.getElementById('zoom'); if (!host) { host = document.createElement('div'); host.id = 'zoom'; document.body.appendChild(host); }
    UI.zoomFrom = from || UI.zoomFrom || null; UI.zoomSet = set; UI.zoomI = i;
    if (!render.keep) mlog('sample_open', { entry: 'shop', product: set === 'complete' ? 'self_complete' : 'self_insight' });
    var g = list[i];
    host.innerHTML = '<div class="zoom" role="dialog" aria-modal="true" aria-label="見本 ' + (i + 1) + '枚目／' + list.length + '枚"><div class="zoom-bar"><span>見本　' + (i + 1) + ' / ' + list.length + '</span><button class="btn quiet small" data-act="sh-zoom-close">閉じる</button></div>' +
      '<div class="zoom-img"><img src="' + esc(asset(g.src)) + '" alt="' + esc(g.cap) + '（見本）"></div><p class="zoom-cap">' + esc(g.cap) + '<br><small>架空の人物による見本です。あなたの結果ではありません。</small></p>' +
      (list.length > 1 ? '<div class="zoom-nav"><button class="btn line small" data-act="sh-zoom-go" data-d="-1"' + (i ? '' : ' disabled') + '>前へ</button><button class="btn line small" data-act="sh-zoom-go" data-d="1"' + (i < list.length - 1 ? '' : ' disabled') + '>次へ</button></div>' : '') + '</div>';
    document.body.classList.add('zooming'); var cb = host.querySelector('[data-act="sh-zoom-close"]'); if (cb) cb.focus();
  }
  function closeZoom() {
    var host = document.getElementById('zoom'); if (host) host.innerHTML = '';
    document.body.classList.remove('zooming'); var f = UI.zoomFrom; UI.zoomFrom = null;
    if (f && f.isConnected) f.focus({ preventScroll: true });
  }
  // S1 トップ
  function shopTop() {
    var oc = offerOf('self_complete', {}), oi = offerOf('self_insight', {}), P1 = SHOP_PROD.complete, P2 = SHOP_PROD.insight;
    var heroBtn = oc.status === 'owned' ? '<a class="btn block sh-go" href="' + readHref(oc) + '">レポートを読む</a>' : oc.status === 'pending' ? '<a class="btn block sh-go buy-cta" href="' + esc(buyHash('self_complete', {}, 'shop')) + '">決済を再開</a>' : '<a class="sh-more" href="#/shop/complete"><span>' + P1.more + '</span><small>対象の診断はこの先で選べます</small>' + I.chev + '</a>';
    var rowGo = oi.status === 'owned' ? ['レポートを読む', readHref(oi)] : oi.status === 'pending' ? ['決済を再開', esc(buyHash('self_insight', {}, 'shop'))] : [P2.more, '#/shop/insight'];
    var h = '<div class="page shop2"><div class="sh-top"><div>' + shopHead('ショップ', 'ETI REPORT SHOP') + '</div>' + (guest() ? '' : '<a class="sh-rec" href="#/archive">' + I.book + '私の記録</a>') + '</div>' +
      '<section class="sh-hero"><a class="sh-hero-art" href="#/shop/complete" aria-label="' + P1.name + 'の詳細"><img class="b" src="' + asset('/assets/seien/shop/complete-portrait.webp') + '" alt=""><img class="f" src="' + asset(P1.cover) + '" alt="' + P1.name + 'の表紙（見本）"></a>' +
      '<div class="sh-hero-t"><span class="sh-badge">看板の解析</span><h2>' + P1.name + '</h2><p>' + P1.copy + '</p>' + shopPriceTag(oc, C.PRODUCTS.self_complete.priceJPY) + (oc.upgrade && oc.record ? '<span class="sh-note">' + recLine(oc.record) + 'の解析は購入済み</span>' : '') + '</div>' +
      heroBtn + '<button class="sh-sub" data-act="sh-zoom" data-set="complete" data-i="0">見本を読む</button></section>' +
      '<a class="sh-row sh-insight" href="' + rowGo[1] + '">' + coverImg(P2.key, 'sh-cv') + '<span class="t"><b>' + P2.name + '</b><span>' + P2.copy + '</span>' + shopPriceTag(oi, C.PRODUCTS.self_insight.priceJPY) + '</span><span class="sh-rowgo">' + rowGo[0] + I.chev + '</span></a>' +
      shopThemeRow() +
      '<div class="sh-list">' +
      '<a class="sh-ent" href="#/shop/pair"><span class="ic">' + I.users + '</span><span class="t"><b>二人の相性解析</b><span>旅の仲間と、響き合うところと違うところ</span></span>' + I.chev + '</a>' +
      '<a class="sh-ent" href="#/shop/other"><span class="ic">' + I.compass + '</span><span class="t"><b>旅人の解析</b><span>本人が共有した解析を読む</span></span>' + I.chev + '</a>' +
      '<a class="sh-ent" href="#/shop/type"><span class="ic">' + I.book + '</span><span class="t"><b>タイプ解説</b><span>35タイプ共通の解説（個人の診断データは含みません）</span></span>' + I.chev + '</a></div>' +
      '<p class="faint sh-foot">購入したレポートと背景は「私の記録」にまとまります。邪眼診断の解析は、診断結果の画面から購入できます。</p></div>';
    return { title: 'ショップ', body: h };
  }
  // S2 自分の解析・完全解析
  function shopSelf(which, recId) {
    var P = SHOP_PROD[which], key = P.key, t = recId ? { record: recId } : {}, o = offerOf(key, t), other = which === 'complete' ? 'insight' : 'complete';
    var recs = guest() ? [] : recordsOf(S.me).filter(function (r) { return !r.noText && r.kind !== 'jagan'; });
    var tg = o.record ? recLine(o.record) : guest() ? 'ログインすると、あなたの最新の元素診断が対象になります' : '元素診断の結果がまだありません';
    var h = '<div class="page shop2 sh-detail"><div class="sh-dhead">' + coverImg(P.key, 'sh-cv') + '<div><p class="kicker">' + (which === 'complete' ? 'COMPLETE ANALYSIS' : 'ANALYSIS') + '</p><h1 class="ttl sh-ttl">' + P.name + '</h1><p class="muted">' + P.copy + '</p>' + shopPriceTag(o, C.PRODUCTS[key].priceJPY) + '</div></div>' +
      '<div class="sh-target"><span class="lbl">対象</span><span class="v">' + tg + '</span>' + (recs.length > 1 ? '<button class="btn quiet small" data-act="sh-recs" data-w="' + which + '">別の記録</button>' : '') + '</div>' +
      '<h2 class="sec-title">読むとわかること</h2><ul class="checks sh-know">' + P.know.map(function (k) { return '<li>' + I.check + esc(k) + '</li>'; }).join('') + '</ul>' +
      '<h2 class="sec-title">最初から読める中面<small>見本</small></h2><div class="sh-shots">' + SHOP_IMG[which].map(function (g, i) { return '<figure>' + zoomBtn(which, i) + '<figcaption>' + esc(g.cap) + '</figcaption></figure>'; }).join('') + '</div>' +
      '<p class="faint">見本は架空の人物の結果です。購入すると、あなた自身の診断から同じ構成で作られます。</p>' +
      (which === 'complete' ? '<blockquote class="sh-quote"><span>見本からの抜粋</span>三つの層は、雷・片手剣・稲妻。違和感を変化の合図として言葉にする力と、相手ごとにやり方を整える力が、一人の中で重なる配置です。</blockquote>' : '<blockquote class="sh-quote"><span>見本からの抜粋</span>共感力 — 他者の感情への共感が自然に働きます。<br><small>協調性のスコア（59）が、この判定に直接寄与しています。</small></blockquote>') +
      '<h2 class="sec-title">解析と完全解析の違い</h2><table class="sh-cmp"><thead><tr><th></th><th' + (which === 'insight' ? ' class="on"' : '') + '>解析<br><small>税込' + yenT(C.PRODUCTS.self_insight.priceJPY) + '</small></th><th' + (which === 'complete' ? ' class="on"' : '') + '>完全解析<br><small>税込' + yenT(C.PRODUCTS.self_complete.priceJPY) + '</small></th></tr></thead><tbody>' +
      SHOP_COMPARE.map(function (r) { return '<tr><th>' + r[0] + '</th><td>' + r[1] + '</td><td>' + r[2] + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<a class="btn quiet block" href="#/shop/' + other + (recId ? '/' + esc(recId) : '') + '">' + SHOP_PROD[other].name + 'を見る</a>' +
      (o.status === 'owned' && which === 'insight' ? '<a class="btn quiet block" href="#/shop/complete' + (recId ? '/' + esc(recId) : '') + '">完全解析へ進む</a>' : '') +
      '<div class="sh-cta"><div class="sh-cta-in"><span class="sh-cta-t">' + (o.record ? recLine(o.record) : esc(P.name)) + '</span>' + shopMain(o, key, t, 'shop') + '</div></div></div>';
    return { title: P.name, back: '#/shop', body: h };
  }
  function recSheet(which) {
    var P = SHOP_PROD[which], cur = (route().arg || '').split('/')[1] || '', recs = recordsOf(S.me).filter(function (r) { return !r.noText && r.kind !== 'jagan'; });
    if (!cur && recs[0]) cur = recs[0].id;
    openSheet('<h3>対象の記録を選ぶ</h3><p class="faint">' + P.name + 'を作る元素診断の記録です。選び直すと、価格と購入状態を取り直します。</p><div class="flist sh-pick">' + recs.map(function (r) {
      var o = offerOf(P.key, { record: r.id });
      return '<a class="frow' + (r.id === cur ? ' on' : '') + '" href="#/shop/' + which + '/' + esc(r.id) + '" data-act="sh-pick-rec"' + (r.id === cur ? ' aria-current="true"' : '') + '><span class="t"><b>' + recLine(r) + '</b><span>' + (o.status === 'owned' ? '購入済み' : o.upgrade ? '差額 税込' + yenT(o.priceJPY) : o.priceJPY ? '税込' + yenT(o.priceJPY) : esc(shopReason(o.reason))) + '</span></span>' + (r.id === cur ? I.check : '') + '</a>';
    }).join('') + '</div><button class="btn line block" data-act="close-sheet">閉じる</button>');
  }
  // S3 二人の相性
  function pairSampleBits() {
    var R = p2Sample(); if (!R || !R.ok) return null;
    var L = R.legend, ca = p2Color(L.a.element), cb = p2Color(L.b.element); if (cb === ca) cb = '#d9e1e7';
    var ch = function (id) { return R.chapters.filter(function (c) { return c.id === id; })[0]; };
    var st = ch('style'), sv = st && (st.v || st);
    var tg = ch('together'), tv = tg && (tg.v || tg), nr = sv && sv.nearest;
    return { R: R, L: L, ca: ca, cb: cb, big: sv && sv.rows ? { head: sv.head, rows: sv.rows } : null, contact: ch('action'), cover: ch('result'),
      three: [['共通点', tv && tv.both && tv.both.length ? '「' + tv.both.slice(0, 2).join('」「') + '」が好き' + (nr ? '・' + nr.ja + 'が近い' : '') : nr ? nr.ja + 'が近い' : ''], ['違い', sv && sv.head], ['一緒に遊ぶなら', tv && !tv.empty ? (tv.bottom || tv.head) : '']].filter(function (x) { return x[1]; }) };
  }
  function pairPicker(selSlug) {
    var list = C.shopPairCandidates(S, S.me), cur = UI.pairPick || selSlug || '';
    var rows = list.map(function (id) {
      var p = person(id), o = offerOf('pair_report', { subject: id }), on = p.slug === cur;
      return '<button class="frow sh-pp' + (on ? ' on' : '') + '" role="radio" aria-checked="' + (on ? 'true' : 'false') + '" data-act="sh-pp" data-slug="' + esc(p.slug) + '">' + av(p, 'sm') + '<span class="t"><b>' + esc(p.name) + '</b><span>' + (o.types ? '相手：' + esc(o.types.subject) + '・' + esc(dateJa(o.dates.subject)) : o.status === 'owned' ? '購入済み' : esc(shopReason(o.reason))) + '</span></span><i class="radio"></i></button>';
    }).join('');
    var sel = cur ? C.personBySlug(S, cur) : null;
    openSheet('<h3>相手を選ぶ</h3><p class="faint">お互いにスターを送り合った旅の仲間です。相手に通知は届きません。</p>' + (rows ? '<div class="flist sh-pick" role="radiogroup" aria-label="旅の仲間">' + rows + '</div>' : '<p class="faint">まだ旅の仲間がいません。</p>') +
      (sel ? '<a class="btn block sh-go" href="#/shop/pair/' + esc(sel.slug) + '" data-act="sh-pp-go">' + esc(sel.name) + 'さんとの相性を見る</a>' : '<button class="btn block" disabled>相手を選んでください</button>') + '<button class="btn quiet block" data-act="close-sheet">閉じる</button>');
  }
  function shopPair(sel) {
    var on = C.flagOn(S, 'pair_paid'), sb = pairSampleBits(), who = sel ? C.personBySlug(S, sel) : null;
    var h = '<div class="page shop2 sh-detail">' + shopHead('二人の相性解析', 'PAIR REPORT') + '<p class="muted">二人のETIから、響き合うところと違うところ、最初の関わり方を読み解きます。相性の数値で人を順位付けしません。</p>';
    var top = '';
    if (on && !guest() && who) {
      var o = offerOf('pair_report', { subject: who.id });
      top = '<div class="sh-target sh-who">' + av(who, 'sm') + '<span class="v"><b>' + esc(who.name) + 'さんとの相性</b>' + (o.dates ? '<small>あなた ' + esc(dateJa(o.dates.buyer)) + '・' + esc(o.types.buyer) + '／' + esc(who.name) + 'さん ' + esc(dateJa(o.dates.subject)) + '・' + esc(o.types.subject) + '</small>' : '') + '</span><button class="btn quiet small" data-act="sh-pairpick" data-slug="' + esc(who.slug) + '">選び直す</button></div>' +
        '<div class="sh-price-line">' + shopPriceTag(o, C.PAIR_PRICE_JPY) + (o.status === 'stopped' ? '<span class="faint"> ' + esc(shopReason(o.reason)) + '</span>' : '') + '</div>';
    }
    h += top;
    if (sb) {
      var ka = EL_KEY_JA[sb.L.a.element] || 'anemo', kb = EL_KEY_JA[sb.L.b.element] || 'anemo';
      h += '<div class="sh-pairart"><img src="' + asset('/assets/traveler/marks/' + ka + '-' + ka + '.webp') + '" alt="' + esc(sb.L.a.element) + 'の紋章"><span class="sh-pair-x"></span><img src="' + asset('/assets/traveler/marks/' + kb + '-' + kb + '.webp') + '" alt="' + esc(sb.L.b.element) + 'の紋章"></div>' +
        '<div class="sh-sample p3" style="--ca:' + sb.ca + ';--cb:' + sb.cb + '"><p class="sh-lbl2">見本・架空の二人（灯・颯）</p>' + (sb.three.length ? '<dl class="sh-three">' + sb.three.map(function (x) { return '<dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd>'; }).join('') + '</dl>' : '') + (sb.big ? '<h3>' + esc(sb.big.head) + '</h3>' + p3Legend(sb.L) + sb.big.rows.map(function (x) { return '<p class="sh-dl"><b>' + esc(x.ja) + '</b></p>' + p3Dots({ ja: x.ja, a: x.a, b: x.b, aName: sb.L.a.name, bName: sb.L.b.name }); }).join('') : '') +
        (sb.contact && sb.contact.scene ? '<blockquote class="sh-quote"><span>関わり方（見本からの抜粋）</span>' + esc(sb.contact.scene.title) + '</blockquote>' : '') +
        '<p class="faint">数値は架空の二人の見本です。実際の二人のレポートは、購入するまで作りません。</p></div>';
    }
    h += '<a class="btn quiet block p2-sample" href="#/pairsample">見本を読む（架空の二人・はじめの3面）</a>';
    var cta = '';
    if (!on) { h += '<div class="notice">' + I.info + '<span>二人の相性解析は準備中です。見本はいつでも読めます。</span></div>'; cta = '<button class="btn line block sh-go" disabled>準備中</button>'; }
    else if (guest()) cta = '<a class="btn block sh-go buy-cta" href="' + esc(buyHash('pair_report', {}, 'shop')) + '">相手を選ぶ</a>';
    else {
      var cands = C.shopPairCandidates(S, S.me);
      if (who) {
        cta = '<span class="sh-cta-t">' + esc(who.name) + 'さんとの相性解析</span>' + shopMain(o, 'pair_report', { subject: who.id }, 'shop');
        var od = offerOf('pair_detail', { subject: who.id });
        if (od.status === 'owned' || od.status === 'buyable') h += '<p class="mini sh-aux"><a href="' + (od.status === 'owned' ? readHref(od) : esc(buyHash('pair_detail', { subject: who.id }, 'shop'))) + '">' + (od.status === 'owned' ? '相性詳細を読む' : '場面別の相性詳細（税込' + yenT(od.priceJPY) + '）') + '</a></p>';
      } else if (!cands.length) {
        h += '<div class="notice">' + I.lock + '<span>旅の仲間（お互いにスターを送り合った相手）がいると購入できます。無料の共通点は相手のページから見られます。</span></div>';
        cta = '<a class="btn line block sh-go" href="#/connect/friends">つながりを見る</a>';
      } else cta = '<button class="btn block sh-go" data-act="sh-pairpick">相手を選ぶ</button><p class="faint sh-cta-sub">税込' + yenT(C.PAIR_PRICE_JPY) + '・相手を選ぶと、使う診断と価格を確認できます</p>';
    }
    h += '<div class="sh-cta"><div class="sh-cta-in">' + cta + '</div></div></div>';
    return { title: '二人の相性解析', back: '#/shop', body: h };
  }
  // S4 旅人の解析
  function shopOther(sel) {
    var h = '<div class="page shop2 sh-detail">' + shopHead('旅人の解析', 'TRAVELER') + '<p class="muted">本人が公開内容を確認して共有した解析を読めます。通常・完全の内容、特典、価格は、旅人と記録を選んだあとに確認できます。</p>' +
      (sel ? '' : '<div class="sh-otherintro"><figure>' + zoomBtn('insight', 0) + '</figure><ul class="sh-know">' + ['その人の元素・行動・価値観の特性と、強み・弱み', 'どのスコアが判定に寄与しているか', '通常解析にはその人の元素の背景 3/4（記録による）'].map(function (k) { return '<li>' + I.check + esc(k) + '</li>'; }).join('') + '</ul></div>');
    var who = sel ? C.personBySlug(S, sel) : null;
    if (who) {
      var rs = C.sharedRecords(ETI, who.id), rows = [];
      rs.forEach(function (r) {
        var tb = { subject: who.id, record: r.id }, ob = offerOf('shared_basic', tb), of = offerOf('shared_full', tb);
        if ((ob.status === 'stopped' && (ob.reason === 'no_consent' || ob.reason === 'withdrawn')) && of.status !== 'owned') return;
        rows.push({ r: r, html: shopCard(esc(dateJa(r.date)) + '　' + esc(r.typeName), r.latest ? '最新の共有記録' : '過去の共有記録', buyBtn('shared_basic', tb, 'shop', { label: '通常解析' }) + buyBtn('shared_full', tb, 'shop', { label: '完全解析', cls: 'btn line block', hidePrep: true })) });
      });
      h += '<div class="sh-target sh-who">' + av(who, 'sm') + '<span class="v"><b>' + esc(who.name) + 'さん</b><small>@' + esc(who.slug) + '</small></span><a class="btn quiet small" href="#/shop/other">選び直す</a></div>';
      if (!rows.length) h += '<p class="faint">いま購入できる共有記録はありません（共有が停止されたか、まだ共有されていません）。</p>';
      else { h += rows[0].html; if (rows.length > 1) h += '<details class="shop-past"><summary>過去の共有記録（' + (rows.length - 1) + '件）</summary>' + rows.slice(1).map(function (x) { return x.html; }).join('') + '</details>'; }
      h += '<p class="faint">相手が販売対象として確認した記録だけを表示します。他の日付や別の人の同じタイプには権利を流用しません。</p>';
    } else {
      var cand = guest() ? [] : C.shopOtherCandidates(S, ETI, S.me, shopRecent());
      h += '<h2 class="sec-title">旅人を選ぶ</h2>' + (cand.length ? '<p class="faint">最近見た旅人</p><div class="flist">' + cand.map(function (id) { var p = person(id); return '<a class="frow" href="#/shop/other/' + esc(p.slug) + '">' + av(p, 'sm') + '<span class="t"><b>' + esc(p.name) + '</b><span>共有された解析あり</span></span>' + I.chev + '</a>'; }).join('') + '</div>' : '<p class="faint">最近見た旅人のうち、購入できる人はいません。</p>') +
        '<details class="sh-find"' + (UI.shopQ ? ' open' : '') + '><summary>公開名・公開ID・プロフィールURLで探す</summary><form class="shop-find" data-form="shop-find"><input name="q" placeholder="例：toru または 透" value="' + esc(UI.shopQ || '') + '" aria-label="公開名・公開ID"><button class="btn small">探す</button></form>';
      if (UI.shopQ) { var found = C.shopFindPerson(S, viewerId(), UI.shopQ); h += found.length ? '<div class="flist">' + found.map(function (id) { var p = person(id); return '<a class="frow" href="#/shop/other/' + esc(p.slug) + '">' + av(p, 'sm') + '<span class="t"><b>' + esc(p.name) + '</b><span>@' + esc(p.slug) + '</span></span>' + I.chev + '</a>'; }).join('') + '</div>' : '<p class="faint">見つかりませんでした。</p>'; }
      h += '</details>';
    }
    return { title: '旅人の解析', back: '#/shop', body: h + '</div>' };
  }
  // S4 タイプ解説（元素の色と紋章で並べる。購入の操作は1つだけ）
  function shopType(sel) {
    var els = ['PY', 'HY', 'AN', 'EL', 'DE', 'CR', 'GE'], ELJ = { PY: '炎', HY: '水', AN: '風', EL: '雷', DE: '草', CR: '氷', GE: '岩' }, f = UI.typeEl || '';
    var T = (TD && TD.TYPES) || {}, price = C.PRODUCTS.eti_type_report.priceJPY;
    var emb = function (k, cls) { var ej = ELJ[k.slice(0, 2)]; return '<img class="' + (cls || 'tg-emb') + '" src="' + esc(emblemSrc('element', ej, 'diagnosed')) + '" alt="" loading="lazy">'; };
    var h = '<div class="page shop2 sh-detail sh-types">' + shopHead('タイプ解説', 'TYPE GUIDE') +
      (LIVE.on ? '<p class="muted"><b>タイプ共通の読み物です。あなたの回答は使いません。</b>自分の回答から作るレポートは「元素診断｜解析レポート」です。各タイプのページで「タイプ別レポート」（税込 ¥1,000）を購入できます。自分と違うタイプも購入できます。</p>'
        : '<p class="muted">35タイプそれぞれに共通する解説です（5章・税込' + yenT(price) + '）。<b>個人の診断データや背景特典は含みません。</b>自分と違うタイプも購入できます。</p>') +
      '<div class="tg-els" role="group" aria-label="元素で絞り込む">' + [''].concat(els).map(function (e) {
        return '<button class="tg-el' + (f === e ? ' on' : '') + '" data-act="type-el" data-v="' + e + '"' + (e ? ' style="--c:' + elColor(ELJ[e]) + '"' : '') + ' aria-pressed="' + (f === e) + '">' + (e ? '<i></i>' + ELJ[e] : 'すべて') + '</button>'; }).join('') + '</div>';
    if (sel && T[sel]) {
      var o = offerOf('type_report', { code: sel }), pv = TR.preview(sel, T), ej = ELJ[sel.slice(0, 2)];
      h += '<section class="tg-sel" style="--c:' + elColor(ej) + '"><div class="tg-sel-h">' + emb(sel, 'tg-sel-emb') + '<div><p class="tg-code">' + esc(sel) + '</p><h2>' + esc(T[sel].name) + '</h2><p class="tg-sub">' + esc(ej) + '元素・' + esc(weaponOf(sel)) + '</p></div></div>' +
        (T[sel].keywords ? '<p class="tg-kw">' + esc(T[sel].keywords) + '</p>' : '') +
        (pv && pv.sample ? '<blockquote class="tg-ex"><span>解説の抜粋</span>' + esc(pv.sample) + '</blockquote>' : '') +
        (LIVE.on   // v6.2 E：実際に販売しているのは /type/xxxx#report のタイプ別レポート（¥1,000）。参照元をそちらに統一する
          ? '<div class="tg-buy"><span class="sh-price"><b>税込 ¥1,000</b></span><a class="btn tg-go" href="/type/' + esc(sel.toLowerCase()) + '#report">タイプ別レポートのページへ</a></div><p class="faint tg-note">タイプ共通の内容です（あなたの回答は使いません）。</p></section>'
          : '<div class="tg-buy">' + shopPriceTag(o, price) + shopMain(o, 'type_report', { code: sel }, 'shop', { cls: 'tg-go', buyLabel: '購入へ進む', readLabel: '解説を読む' }) + '</div></section>');
    }
    h += '<div class="tg-grid">' + Object.keys(T).filter(function (k) { return !f || k.indexOf(f) === 0; }).map(function (k) {
      var ej = ELJ[k.slice(0, 2)];
      return '<a class="tg-pick' + (k === sel ? ' on' : '') + '" href="#/shop/type/' + k + '" style="--c:' + elColor(ej) + '"' + (k === sel ? ' aria-current="true"' : '') + '>' + emb(k) + '<b>' + esc(T[k].name) + '</b><span>' + esc(ej) + '・' + esc(weaponOf(k)) + '</span></a>'; }).join('') + '</div>';
    return { title: 'タイプ解説', back: '#/shop', body: h + '</div>' };
  }
  V.shop = function (arg) {
    var parts = String(arg || '').split('/'), sec = parts[0] || '', sel = parts[1] || '';
    if (!render.keep) mlog('shop_view', { entry: 'shop', product: sec === 'complete' ? 'self_complete' : sec === 'insight' ? 'self_insight' : sec === 'jinsight' ? 'jagan_insight' : sec === 'jcomplete' ? 'jagan_complete' : sec || 'top' });
    if (LIVE.on && (!sec || LSHOP[sec] || sec === 'self')) {
      if (liveNeedsSnap() && liveSnapFetch(false)) return { title: 'ショップ', body: '<div class="page shop2"><p class="muted sh-chk">' + I.info + '<span>私の記録を確認しています…</span></p></div>' };
      if (sec === 'self') sec = 'complete';
      return LSHOP[sec] ? liveShopSelf(sec, sel) : liveShopTop();
    }
    if (sec === 'self') {   // 第38回の直リンク：記録の段階で解析／完全解析へ
      var r = sel ? recordsOf(S.me || '').filter(function (x) { return x.id === sel; })[0] : null;
      return shopSelf(r && C.proofTier(r) !== 'diagnosed' ? 'complete' : sel ? 'insight' : 'complete', sel);
    }
    if (sec === 'complete' || sec === 'insight') return shopSelf(sec, sel);
    if (sec === 'pair') return shopPair(sel);
    if (sec === 'other') return shopOther(sel);
    if (sec === 'type') return shopType(sel);
    if (sec === 'theme') return shopTheme(sel);
    return shopTop();
  };
  // =====================================================================
  // 実データ（LIVE）のショップ：本人の診断回と購入状態は「私の記録」と同じ計算の結果（js/starconnect-mypage.js が
  //   localStorage の sc_records_v1 に書く要約）から出す。購入・閲覧の操作は「私の記録」のその診断回（今のボタン）で行う。
  //   要約が無い・別の本人の物の時は「確認中」で私の記録へ一度寄って戻る。購入状態を確かめられない回は「確認できません」
  // =====================================================================
  var SNAP_KEY = 'sc_records_v1', SNAP_MAX_AGE = 30 * 60 * 1000;
  // 追補v2 §1：商品の表紙は商品ID（key）から引く（js/sc-product-covers.js）。縦横比を保ち、上に何も重ねない
  function coverImg(key, cls, alt) {
    var CV = typeof window !== 'undefined' && window.SC_COVERS ? window.SC_COVERS.coverOf(key) : null;
    if (!CV) return '';
    return '<img class="sc-pcover' + (cls ? ' ' + cls : '') + '" src="' + asset(CV.src) + '" alt="' + esc(alt === undefined ? CV.alt : alt) + '" loading="lazy" width="640" height="960">';
  }
  var LSHOP = {
    insight: { kind: 'element', p: 'a', key: 'self_insight', name: '元素診断｜解析レポート', short: '解析レポート', price: 1000, cover: '/assets/seien/shop/insight-cover.webp',
      copy: 'あなたの元素・武器・国家が表す気質、行動スタイル、価値観を、回答に基づくスコアとともに読み解きます。自分の強みと弱み、その判定の根拠を知りたい人へ。',
      know: [['元素（気質）と武器種（行動）の特性・強み・弱みと、判定に寄与したスコア', '01 あなたの土台'], ['国家が示す価値観と、10の価値の重み', '02 国家（価値観）'], ['行動スタイル5軸（推進・調和・完遂・熟考・自律）', '03 行動スタイルの深層'], ['Big Five 5因子の数値と読み方', '04 気質のデータ'], ['近しい人物像4名との照合', '05 近しい人物像'], ['気質・行動・価値観のまとめ', '06 総括']],
      sample: '/report_sample.html', sampleLabel: '解析レポートの見本を読む（全文）', grant: '元素診断の解析レポート（この診断回）' },
    complete: { kind: 'element', p: 'b', key: 'self_complete', name: '元素診断｜完全解析', short: '完全解析', price: 3000, cover: '/assets/seien/shop/complete-cover.webp',
      copy: '気質・行動・価値観が自分の中でどう重なるかを読み解きます。20軸の山と谷に加え、近い人物、普段は見えにくい側面、参考にできる人物をそれぞれ見られます。全46ページ。',
      know: [['あなたの核：三層の一位と、20軸の山と谷', 'あなたの核'], ['元素・武器種・国家の重なりと引っ張り合い', '三層統合'], ['今のあなたに近い人物（MIRROR）', 'MIRROR'], ['表に出にくい一面に近い人物（HIDDEN SHAPE）', 'HIDDEN SHAPE'], ['選んだ方向へ広げる時に参考にできる人物（MENTOR）', 'MENTOR'], ['4つのドメイン平均と、迷った日に読み返すページ', 'ドメイン平均・YOUR COMPASS']],
      sample: '/complete-sample.html', sampleLabel: '完全解析の見本を読む（46ページ中8ページ）', grant: '元素診断の完全解析（この診断回）。解析レポートは含みません' },
    jinsight: { kind: 'jagan', p: 'a', key: 'jagan_insight', name: '邪眼診断｜解析レポート', short: '邪眼解析レポート', price: 1000,
      copy: '邪眼元素と異相が、どんな回答傾向から表れたかを読み解きます。不安と距離、行動のくせ、他者との向き合い方の3つから12特性を見て、近しいファトゥスも紹介します。',
      know: [['邪眼元素と異相の組み合わせ、12特性の上位3・下位3', '01 あなたの深淵'], ['不安・依存・猜疑・撤退', '02 不安と距離'], ['衝動・危険志向・固執・完璧', '03 行動のくせ'], ['敵意・顕示・操作・冷淡', '04 他者との向き合い'], ['近しいファトゥス上位3名', '05 近しいファトゥス'], ['3つの領域のまとめ', '06 総括']],
      sample: '/jagan/sample', sampleLabel: '邪眼解析レポートの見本を読む（全文）', grant: '邪眼診断の解析レポート（この診断回）' },
    jcomplete: { kind: 'jagan', p: 'b', key: 'jagan_complete', name: '邪眼診断｜完全解析「DIPPER」', short: '完全解析「DIPPER」', price: 3000,
      copy: '邪眼と異相が重なると、どんな場面でどんな反応が出やすいかを掘り下げます。四つの反応領域や近しいファトゥス上位3名との比較を通じて、自分の反応の背景を読み解きます。全23ページ。',
      know: [['邪眼・異相・ファトゥスの三つの結果と、その根拠', 'あなたの影'], ['きっかけ・受け止め方・気持ちと行動・選べる対応の流れ', '邪眼×異相'], ['近しいファトゥス上位3名との交わり', '上位3名のファトゥス'], ['四つの反応領域での特性の配置', 'あなたの反応領域'], ['経験に照らした読み直し方', '再読']],
      sample: '/jagan/complete-sample', sampleLabel: 'DIPPERの見本を読む（23ページ中6ページ）', grant: '邪眼診断の完全解析「DIPPER」（この診断回）。解析レポートは含みません' }
  };
  var LSHOP_KIND = { element: { ja: '元素診断', free: '/', pair: ['insight', 'complete'] }, jagan: { ja: '邪眼診断', free: '/jagan/', pair: ['jinsight', 'jcomplete'] } };
  function jwtSub(tok) {
    try { var p = String(tok || '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); return String(JSON.parse(decodeURIComponent(escape(atob(p)))).sub || ''); } catch (e) { return ''; }
  }
  function liveSnap() {
    var s = null; try { s = JSON.parse(localStorage.getItem(SNAP_KEY) || 'null'); } catch (e) { s = null; }
    if (!s || s.v !== 1 || !Array.isArray(s.recs) || !LIVE.uid || s.uid !== LIVE.uid) return null;
    return s;
  }
  // 種類ごとの状態：loading（まだ確かめていない）／none（記録なし）／ok
  function liveKind(kind) {
    var s = liveSnap(); if (!s) return { st: 'loading', recs: [] };
    var recs = s.recs.filter(function (r) { return r && r.kind === kind && r.id; }).sort(function (a, b) { return (b.t || 0) - (a.t || 0); });
    return { st: recs.length ? 'ok' : 'none', recs: recs, at: s.at };
  }
  // 私の記録へ寄って要約を書いてもらい、この画面へ戻る（2分に1回まで。戻っても無ければ「確認できません」）
  function liveSnapFetch(force) {
    try {
      var last = +sessionStorage.getItem('sc_snap_try') || 0;
      if (!force && Date.now() - last < 120000) return false;
      sessionStorage.setItem('sc_snap_try', String(Date.now()));
      sessionStorage.setItem('sc_snap_back', /^#\/[\w\/%\-.:]*$/.test(location.hash || '') ? location.hash : '#/shop');
    } catch (e) { return false; }
    location.replace('/mypage');
    return true;
  }
  function liveNeedsSnap() { var s = liveSnap(); return !s || Date.now() - (s.at || 0) > SNAP_MAX_AGE; }
  function liveOffer(pk, recId) {
    var P = LSHOP[pk], K = liveKind(P.kind);
    if (K.st === 'loading') return { status: 'loading', P: P };
    if (K.st === 'none') return { status: 'need_diag', P: P };
    // v6.1 S5：記録を指定された時は、その記録だけ。見つからなければ別の回（先頭）へ差し替えない
    var r = recId ? K.recs.filter(function (x) { return x.id === recId; })[0] : K.recs[0];
    if (!r) return { status: 'missing', P: P, recs: K.recs };
    if (!r.known) return { status: 'unknown', P: P, record: r, recs: K.recs };
    return { status: (P.p === 'a' ? r.hasA : r.hasB) ? 'owned' : 'buyable', P: P, record: r, recs: K.recs };
  }
  function liveRecLine(r) { return r ? esc(r.date) + '　' + esc(r.label || '') + (r.code ? '（' + esc(r.code) + '）' : '') : ''; }
  function liveRecHref(o) { return '/mypage#sc-rec=' + encodeURIComponent(o.record.id) + '&p=' + o.P.p; }
  function livePriceTag(o) {
    if (o.status === 'owned') return '<span class="sh-price own">購入済み</span>';
    return '<span class="sh-price"><small>税込</small>' + yenT(o.P.price) + '</span>';
  }
  function liveStatusText(o) {
    if (o.status === 'loading') return '記録を確認しています';
    if (o.status === 'need_diag') return LSHOP_KIND[o.P.kind].ja + 'の結果がまだありません';
    if (o.status === 'unknown') return '購入状態を確認できませんでした';
    if (o.status === 'missing') return '対象の記録を確認できません';
    return o.status === 'owned' ? '購入済み・読めます' : '未購入';
  }
  function liveMain(o, cls) {
    var c = cls || 'btn block sh-go';
    if (o.status === 'loading' || o.status === 'unknown') return '<button class="' + c + '" data-act="sc-recheck">記録を再確認する</button>';
    if (o.status === 'missing') return '<a class="' + c + '" href="/mypage">私の記録の診断履歴へ</a>';
    if (o.status === 'need_diag') return '<a class="' + c + '" href="' + LSHOP_KIND[o.P.kind].free + '">無料で' + LSHOP_KIND[o.P.kind].ja + 'を受ける</a>';
    if (o.status === 'owned') return '<a class="' + c + '" href="' + esc(liveRecHref(o)) + '">' + esc(o.P.short) + 'を読む</a>';
    return '<a class="' + c + ' buy-cta" href="' + esc(liveRecHref(o)) + '">税込 ' + yenT(o.P.price) + 'で購入へ</a>';
  }
  function liveProdCard(pk) {
    var o = liveOffer(pk), P = o.P, art = coverImg(P.key, 'sh-cv', '');
    return '<a class="sh-row sh-lp" href="#/shop/' + pk + '">' + art + '<span class="t"><b>' + esc(P.short) + '</b><span>' + esc(o.record ? liveRecLine(o.record) : liveStatusText(o)) + '</span>' + livePriceTag(o) + '</span><span class="sh-rowgo">' + (o.status === 'owned' ? '読む' : '詳しく見る') + I.chev + '</span></a>';
  }
  function liveShopTop() {
    var sec = function (kind, en) {
      var K = LSHOP_KIND[kind], st = liveKind(kind).st;
      return '<section class="sh-sec"><p class="kicker">' + en + '</p><h2 class="sec-title">' + K.ja + 'のレポート</h2>' +
        (st === 'none' ? '<p class="faint">' + K.ja + 'を受けると、その結果でレポートを読めます。<a href="' + K.free + '">無料で診断する</a></p>' : '') +
        K.pair.map(liveProdCard).join('') + '</section>';
    };
    var h = '<div class="page shop2"><div class="sh-top"><div>' + shopHead('ショップ', 'REPORT SHOP') + '</div><a class="sh-rec" href="/mypage">' + I.book + '私の記録</a></div>' +
      (liveKind('element').st === 'loading' ? '<p class="faint sh-chk">' + I.info + '<span>記録を確認できませんでした。</span><button class="btn line small" data-act="sc-recheck">再確認</button></p>' : '') +
      sec('element', 'ELEMENT DIAGNOSIS') + sec('jagan', 'DELUSION DIAGNOSIS') +
      '<section class="sh-sec"><p class="kicker">PAIR</p><h2 class="sec-title">二人の相性解析</h2><a class="sh-ent" href="#/shop/pair"><span class="ic">' + I.users + '</span><span class="t"><b>二人の相性解析</b><span>旅の仲間と、響き合うところと違うところ</span></span>' + I.chev + '</a></section>' +
      '<section class="sh-sec"><p class="kicker">CARD THEME</p><h2 class="sec-title">カードテーマ</h2>' + shopThemeRow() + '</section>' +
      '<div class="sh-list"><a class="sh-ent" href="#/shop/type"><span class="ic">' + I.book + '</span><span class="t"><b>タイプ別レポート</b><span>35タイプ共通の読み物・税込 ¥1,000（あなたの回答は使いません）</span></span>' + I.chev + '</a>' +
      '<a class="sh-ent" href="#/shop/other"><span class="ic">' + I.compass + '</span><span class="t"><b>旅人の解析</b><span>本人が共有した解析を読む</span></span>' + I.chev + '</a></div>' +
      '<p class="faint sh-foot">購入したレポートは「私の記録」の診断回ごとにまとまります。購入は、選んだ診断回のページで進みます。</p></div>';
    return { title: 'ショップ', body: h };
  }
  function liveShopSelf(pk, recId) {
    var o = liveOffer(pk, recId), P = o.P, K = LSHOP_KIND[P.kind], pair = K.pair, other = pair[0] === pk ? pair[1] : pair[0], OP = LSHOP[other];
    var art = coverImg(P.key, 'sh-cv');
    var tg = o.record ? liveRecLine(o.record) + '<small>' + esc(liveStatusText(o)) + '</small>' : esc(liveStatusText(o));
    var h = '<div class="page shop2 sh-detail"><div class="sh-dhead">' + art + '<div><p class="kicker">' + (P.kind === 'jagan' ? 'DELUSION DIAGNOSIS' : 'ELEMENT DIAGNOSIS') + '</p><h1 class="ttl sh-ttl">' + esc(P.name) + '</h1>' + livePriceTag(o) + '</div></div>' +
      '<p class="sh-copy">' + esc(P.copy) + '</p>' +
      '<div class="sh-target"><span class="lbl">対象の診断回</span><span class="v">' + tg + '</span>' + (o.recs && o.recs.length > 1 ? '<button class="btn quiet small" data-act="sh-lrecs" data-w="' + pk + '">別の診断回</button>' : '') + '</div>' +
      '<h2 class="sec-title">収録内容<small>見本の章</small></h2><ul class="sh-know2">' + P.know.map(function (k) { return '<li>' + I.check + '<span>' + esc(k[0]) + '<small>' + esc(k[1]) + '</small></span></li>'; }).join('') + '</ul>' +
      '<a class="btn line block" href="' + P.sample + '">' + esc(P.sampleLabel) + '</a>' +
      '<p class="faint">見本は架空の回答から作った物です。購入すると、あなた自身の診断回から同じ構成で作られます。</p>' +
      '<h2 class="sec-title">' + esc(K.ja) + 'の2つのレポート</h2><table class="sh-cmp"><thead><tr><th></th><th' + (P.p === 'a' ? ' class="on"' : '') + '>' + esc(LSHOP[pair[0]].short) + '<br><small>税込' + yenT(LSHOP[pair[0]].price) + '</small></th><th' + (P.p === 'b' ? ' class="on"' : '') + '>' + esc(LSHOP[pair[1]].short) + '<br><small>税込' + yenT(LSHOP[pair[1]].price) + '</small></th></tr></thead><tbody>' +
      (P.kind === 'jagan' ? '<tr><th>読める内容</th><td>12特性を3つの領域で読む・近しいファトゥス3名</td><td>邪眼×異相の流れ・四つの反応領域・ファトゥス3名との交わり・再読（全23ページ）</td></tr>'
        : '<tr><th>読める内容</th><td>元素・武器種・国家の特性、価値観10次元、行動スタイル5軸、Big Five、近しい人物4名</td><td>三層統合、20軸の山と谷、MIRROR・HIDDEN SHAPE・MENTOR、ドメイン平均、COMPASS（全46ページ）</td></tr>') +
      '<tr><th>閲覧できるレポート</th><td>' + esc(LSHOP[pair[0]].short) + 'だけ</td><td>' + esc(LSHOP[pair[1]].short) + 'だけ（' + esc(LSHOP[pair[0]].short) + 'は別の商品）</td></tr></tbody></table>' +
      '<a class="btn quiet block" href="#/shop/' + other + (o.record ? '/' + esc(o.record.id) : '') + '">' + esc(OP.short) + 'を見る</a>' +
      '<p class="faint">購入すると「' + esc(P.grant) + '」を読めます。購入は「私の記録」のこの診断回から、今と同じ手続きで進みます。</p>' +
      '<div class="sh-cta"><div class="sh-cta-in"><span class="sh-cta-t">' + (o.record ? liveRecLine(o.record) : esc(P.short)) + '</span>' + liveMain(o) + '</div></div></div>';
    return { title: P.short, back: '#/shop', body: h };
  }
  function liveRecSheet(pk) {
    var P = LSHOP[pk], cur = (route().arg || '').split('/')[1] || '', K = liveKind(P.kind);
    if (!cur && K.recs[0]) cur = K.recs[0].id;
    openSheet('<h3>購入・閲覧する診断回を選ぶ</h3><p class="faint">' + esc(P.short) + 'を作る' + esc(LSHOP_KIND[P.kind].ja) + 'の診断回です。</p><div class="flist sh-pick">' + K.recs.map(function (r) {
      var o = liveOffer(pk, r.id);
      return '<a class="frow' + (r.id === cur ? ' on' : '') + '" href="#/shop/' + pk + '/' + esc(r.id) + '" data-act="sh-pick-rec"' + (r.id === cur ? ' aria-current="true"' : '') + '><span class="t"><b>' + liveRecLine(r) + '</b><span>' + esc(liveStatusText(o)) + '</span></span>' + I.chev + '</a>';
    }).join('') + '</div><button class="btn line block" data-act="close-sheet">閉じる</button>');
  }
  // 本人の商品（マイページ・診断の説明で1件だけ）
  function ownOffer(from) {
    if (guest()) return '';
    var recs = recordsOf(S.me).filter(function (r) { return r.kind !== 'jagan'; });
    if (!recs.length) return '<div class="own-offer"><span>元素診断の結果がまだありません</span>' + buyBtn('self_insight', {}, from) + '</div>';
    var r = recs[0], tier = C.proofTier(r), key = tier === 'diagnosed' ? 'self_insight' : 'self_complete';
    if (tier === 'complete') return '';
    return '<div class="own-offer"><span>' + esc(r.date) + 'の診断（' + esc(r.label || '') + '）の' + (key === 'self_insight' ? '解析レポート' : '完全解析') + '</span>' + buyBtn(key, { record: r.id }, from, { cls: 'btn small' }) + '</div>';
  }

  // 相性（無料）＋詳細（有料）の入口
  V.compat = function (slug) {
    if (LIVE.on) return livePairView(slug);
    var who = C.personBySlug(S, slug);
    if (!who) return V.p(slug);
    if (needAuth('#/compat/' + slug)) return null;
    if (!F('interaction')) return compatPhase1(who, slug);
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
    var q = C.quote(S, S.me, who.id), member = C.isMember(S, S.me), unlocked = S.memberUnlocks.some(function (u) { return u.who === S.me && u.subject === who.id; });
    var usedToday = S.memberUnlocks.some(function (u) { return u.who === S.me && u.day === C.tokyoDay(); });
    h += '<div class="premium"><p class="eyebrow-s gold">ETI RESONANCE</p><h3>相性解析</h3><ul><li>合いやすい場面</li><li>違いが出る場面</li><li>調整のしかた</li><li>そのまま使える誘い文</li></ul>';
    if (paid) h += '<a class="btn block" href="#/report/' + esc(paid.id) + '">購入済み・開く</a>';
    else if (member && unlocked) h += '<a class="btn block" href="#/resonance/' + esc(who.slug) + '">会員の詳細相性で開く</a>';
    else {
      h += '<div class="price">' + yen(C.REPORT_PRICE_JPY) + '<small>税込・1回</small></div><p class="faint">' + esc(q.excludes) + '</p>';
      if (member) h += '<button class="btn block" data-act="member-unlock" data-to="' + esc(who.id) + '"' + (usedToday ? ' disabled' : '') + '>会員の1日1件で開く' + (usedToday ? '（今日は使用済み）' : '') + '</button>';
      h += '<button class="btn ' + (member ? 'line ' : '') + 'block" data-act="buy" data-to="' + esc(who.id) + '">単品で購入する</button>';
      if (!member) h += '<a class="more-link" href="#/plans">会員なら1日1件まで開けます' + I.chev + '</a>';
    }
    h += '</div></div>';
    return { title: '相性', back: '#/p/' + slug, body: h };
  };

  // ---------- 第15回：二人の相性解析（1,000円・買い切り） ----------
  // 第37回：旅の仲間（相互スター）になったら購入できる。相手ごとの許可画面は出さない。販売OFFの時は無料の共通点まで（ボタン・金額も出さない）
  function pairOffer(who, from) {
    if (guest()) return '';
    // 第38回：相性レポート／相性詳細を同じ対象で並べ、価格付きのボタンから1操作で購入画面へ。販売OFFは無料の共通点まで（枠ごと出さない）
    var t = { subject: who.id }, o1 = offerOf('pair_report', t), o2 = offerOf('pair_detail', t), fr = from || 'compat';
    var owned = o1.status === 'owned' || o2.status === 'owned';
    if (!owned && (o1.status === 'stopped' || o1.status === 'preparing') && ['minor', 'blocked', 'unpublished', 'subject_opt_out', 'pair_off', 'checkout_off'].indexOf(o1.reason) >= 0 && o2.status !== 'buyable') return '';
    if (!owned && o1.status === 'preparing' && o2.status === 'preparing') return '';
    if (o1.status === 'buyable') track('pair_eligible', { product: 'pair_report' });
    var h = '<section class="pair-offer" id="pair-offer"><h3>二人の相性解析</h3><p class="faint">お二人の診断データから、違いと具体的な関わり方を比べます。相性の数値で人を順位付けしません。</p>' +
      '<ul class="checks"><li>' + I.check + '相性レポート：共通点と違い・最初の誘い方・話題の例</li><li>' + I.check + '相性詳細：遊ぶ予定・連絡とVC・マルチでの役割・意見が違ったとき・振り返り</li></ul>';
    if (o1.reason === 'not_companion' && !owned) h += '<div class="notice">' + I.lock + '<span>旅の仲間になると利用できます。お互いにスターを送り合うと旅の仲間になります。</span></div>';
    else if (o1.reason === 'self_opt_out') h += '<p class="mini">' + esc(errText('self_opt_out')) + '</p><a class="btn line block" href="#/settings">設定を開く</a>';
    else {
      if (o1.dates) h += '<p class="faint">使う診断：あなた ' + esc(o1.dates.buyer) + '・' + esc(o1.types.buyer) + '／' + esc(who.name) + 'さん ' + esc(o1.dates.subject) + '・' + esc(o1.types.subject) + '</p>';
      h += '<p>' + '<a class="mini p2-sample" href="#/pairsample">見本を読む（架空の二人・はじめの3面）</a>' + '</p>' + buyBtn('pair_report', t, fr, { label: '相性レポート', ownedLabel: '相性レポートを読む' }) + buyBtn('pair_detail', t, fr, { label: '相性詳細', cls: 'btn line block', ownedLabel: '相性詳細を読む', hidePrep: true });
      if (o1.status === 'buyable') h += '<p class="faint">旅の仲間なので購入できます。相手に通知は届きません。</p>';
    }
    h += '<p class="faint">タイプに共通の解説（500円）・相手が共有した通常解析とは別の商品です。</p>' +
      '<button class="btn quiet block" data-act="pair-invite">まだ星縁にいない友達と調べる</button></section>';
    return h;
  }

  function pairAllowBox(who, on) {
    return '<div class="pair-allow"><p class="faint">許可すると、' + esc(who.name) + 'さんが購入した時に、あなたの性格・行動・価値観の診断の値（0〜100）が比較に使われます。生回答は渡りません。いつでも取り消せます。</p>' +
      '<button class="btn ' + (on ? 'quiet' : 'line') + ' block" data-act="pair-allow" data-to="' + esc(who.id) + '" data-on="' + (on ? '0' : '1') + '">' + (on ? 'あなたは許可しています（取り消す）' : esc(who.name) + 'さんとの詳細比較を許可する') + '</button></div>';
  }
  V.pair = function (slug) {
    if (LIVE.on) return livePairView(slug);
    if (needAuth('#/pair/' + slug)) return null;
    var who = C.personBySlug(S, slug);
    if (!who) return { title: '二人の相性解析', back: '#/', body: '<div class="page">' + emptyState(I.info, errText('not_found')) + '</div>' };
    var q = C.pairQuote(S, PAIR, S.me, who.id);
    if (!q.ok) return { title: '二人の相性解析', back: '#/compat/' + slug, body: '<div class="page"><div class="notice">' + I.info + '<span>' + esc(errText(q.error)) + '</span></div><a class="btn line block" href="#/compat/' + esc(slug) + '">二人の共通点に戻る</a></div>' };
    if (q.owned) { setTimeout(function () { go('#/pairreport/' + q.owned); }, 0); return null; }
    track('product_preview', { product: 'pair_report', value_jpy: q.totalJPY, source: 'compat' });
    var pend = (S.pairPurchases || []).filter(function (x) { return x.buyer === S.me && x.subject === who.id && x.status === 'pending'; })[0];
    var h = '<div class="page"><p class="kicker">PAIR REPORT</p><h1 class="ttl">二人の相性解析</h1><div class="panel"><div class="pair">' + av(me(), 'md') + '<span class="pair-line"></span>' + av(who, 'md') + '</div>' +
      '<dl class="facts"><dt>購入する人</dt><dd>' + esc(q.buyer) + '（あなた）・' + esc(q.types.buyer) + '</dd><dt>相手</dt><dd>' + esc(q.subject) + '・' + esc(q.types.subject) + '</dd>' +
      '<dt>使う診断</dt><dd>あなた：' + dateJa(q.dates.buyer) + '／' + esc(q.subject) + '：' + dateJa(q.dates.subject) + '（元素診断 ETI v2）</dd>' +
      '<dt>入る内容</dt><dd><ol class="pair-ch">' + q.chapters.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ol>' + '<a class="mini p2-sample" href="#/pairsample">見本を読む（架空の二人・はじめの3面）</a>' + '</dd>' +
      '<dt>お支払い</dt><dd>1回のみ・買い切り（自動の更新はありません）</dd><dt>読み返し</dt><dd>' + esc(q.reread) + '</dd><dt>許可の取り消し</dt><dd>' + esc(q.withdraw) + '</dd></dl><hr class="rule">' +
      '<div class="total"><span class="muted">税込総額</span><span class="price">' + yen(q.totalJPY) + '</span></div><p class="faint">' + esc(q.excludes) + '</p></div>' +
      '<div class="notice">' + I.info + '<span>テスト決済の模擬です（Preview 専用）。実際の請求は起きません。<span class="tag mock">模擬</span></span></div>';
    if (pend && pend.paying) h += '<div class="notice">' + I.clock + '<span>支払いを受け付けました。確定の通知を待っています…</span></div>';
    else h += '<button class="btn block" data-act="pair-buy" data-to="' + esc(who.id) + '">テスト決済で購入する（' + yen(q.totalJPY) + '）</button>' + (pend ? '<button class="btn line block" data-act="pair-cancel" data-id="' + esc(pend.id) + '">手続きをキャンセルする</button>' : '');
    if (pend) h += '<details class="qa-panel"><summary>確認用（支払通知の遅延・重複）</summary><div class="row"><button class="btn line small" data-act="pair-webhook" data-id="' + esc(pend.id) + '" data-evt="evt_' + esc(pend.id) + '">通知を届ける</button><button class="btn line small" data-act="pair-webhook" data-id="' + esc(pend.id) + '" data-evt="evt_' + esc(pend.id) + '">同じ通知をもう一度</button></div><p class="faint">同じ通知は1回だけ処理します。権限は確定の通知のあとに付きます。</p></details>';
    return { title: '二人の相性解析', back: '#/compat/' + slug, body: h + '</div>' };
  };
  V.realpair = function (id) { if (SC_ON && /^[0-9a-f-]{36}$/.test(id)) { realPairView(id); return null; } return V.me(''); };
  // LIVE：この人の解析レポート（買う前の確認・読む）。買えるか・金額・本文はサーバーが決める
  var REP_WHY = { not_accepting: 'この方の解析レポートは、いまは購入できません。', sales_closed: 'この方の解析レポートは、いまは販売していません。', blocked: 'この方のレポートは表示できません。', not_found: 'この方のページは、いまは公開されていません。', profile_required: '先にページを作ってください。', attempt_conflict: '処理中です。少し待ってから、もう一度お試しください。' };
  V.theirreport = function (slug) {
    if (!LIVE.on) return V.me('');
    if (liveFetchPerson(slug)) return liveLoading('解析レポート');
    var p = C.personBySlug(S, slug), back = '#/p/' + slug;
    if (!p) return { title: '解析レポート', back: '#/connect', body: '<div class="page">' + emptyState(I.info, REP_WHY.not_found) + '</div>' };
    var own = ((LIVE.account || {}).reportOwned || []).indexOf(p.id) >= 0;
    setTimeout(function () { own ? repRead(slug) : repQuote(slug, 0); }, 0);
    var d = p.diagnosis || {}, head = '<div class="page orp"><p class="kicker">ANALYSIS REPORT</p><h1 class="ttl">' + esc(p.name) + 'さんの解析レポート</h1><div class="orp-who">' + av(p, 'md') + '<span><b>' + esc(d.label || '') + '</b><small>' + esc([d.element ? d.element + '元素' : '', d.weapon || ''].filter(Boolean).join('・')) + '</small></span></div>';
    return { title: '解析レポート', back: back, body: head + '<div id="sc-rep" data-slug="' + esc(slug) + '" aria-live="polite"><div class="skeleton" style="height:120px"></div></div></div>' };
  };
  function repBox(slug) { var b = document.getElementById('sc-rep'); return b && b.getAttribute('data-slug') === slug ? b : null; }
  function repFail(slug) { var b = repBox(slug); if (b) b.innerHTML = '<div class="notice">' + I.info + '<span>読み込めませんでした。</span></div><button class="btn line block" data-act="rep-retry" data-slug="' + esc(slug) + '">もう一度確認する</button>'; }
  function repQuote(slug, was) {
    return liveApi('report-quote', { slug: slug }).then(function (x) {
      var j = x.j || {}, b = repBox(slug); if (!b) return;
      if (!j.ok) throw new Error('quote');
      if (j.reason === 'owned') return repRead(slug);
      if (!j.canBuy) { b.innerHTML = '<div class="notice">' + I.info + '<span>' + esc(REP_WHY[j.reason] || errText(j.reason)) + '</span></div><a class="btn line block" href="#/p/' + esc(slug) + '">ページに戻る</a>'; return; }
      b.innerHTML = (was && was !== j.amount ? '<div class="notice" role="alert">' + I.info + '<span>価格が変わりました（' + yen(was) + ' → ' + yen(j.amount) + '）。もう一度ご確認ください。</span></div>' : '') +
        '<p class="orp-lead">この人の元素診断から、人柄や大切にしていること、心地よい距離感を文章で読み解きます。</p><ul class="orp-ch">' + j.chapters.map(function (c) { return '<li>' + I.book + '<span>' + esc(c) + '</span></li>'; }).join('') + '</ul>' +
        (j.sample ? '<div class="orp-smp"><small>「' + esc(j.sample.title) + '」から</small><p>' + esc(j.sample.line) + '</p></div>' : '') +
        '<ul class="orp-note"><li>' + (j.numbers ? '点数・順位・人物との一致度を含みます。回答・連絡先・非公開の項目は含みません。' : '回答・点数・連絡先・非公開の項目は含みません。') + '</li><li>購入した時の診断の内容です。相手が受付を止めても読めます。</li><li>ブロック・相手のページの非公開・返金の時は読めなくなります。</li></ul>' +
        '<div class="px-sum"><span>買い切り · 自動更新なし</span><b>税込 ' + (j.amount | 0).toLocaleString('ja-JP') + '円</b></div><button class="btn block" data-act="rep-buy" data-slug="' + esc(slug) + '" data-amt="' + (j.amount | 0) + '">支払いに進む</button><p class="faint">お支払いは Stripe の画面で行います。</p>';
      track('product_preview', { product: 'member_report', source: 'p' });
    }).catch(function () { repFail(slug); });
  }
  function repRead(slug) {
    return liveApi('report-view', { slug: slug }).then(function (x) {
      var j = x.j || {}, b = repBox(slug); if (!b) return;
      if (!j.ok && REP_WHY[j.error]) { b.innerHTML = '<div class="notice">' + I.info + '<span>' + esc(REP_WHY[j.error]) + '</span></div>'; return; }
      if (!j.ok || !j.report) throw new Error('view');
      // 新しい紙面で買ったレポート：読む画面（/report?member=）へ本文を渡して開く。端末に控えられない時は、下の文章だけの表示
      if (j.report.book && j.report.book.pages) {
        var kept = false; try { sessionStorage.setItem('ed_member_book_v1', JSON.stringify({ slug: slug, book: j.report.book })); kept = true; } catch (e) { kept = false; }
        if (kept) {
          b.innerHTML = '<p class="orp-lead">' + esc(j.report.name) + 'さんの解析レポート</p><p class="faint">' + esc((j.report.date ? j.report.date.replace(/-/g, '.') + ' の診断から・' : '') + '全6章') + '</p><a class="btn block" href="/report?member=' + encodeURIComponent(slug) + '">レポートを読む</a><a class="btn line block" href="#/p/' + esc(slug) + '">ページに戻る</a>';
          return;
        }
      }
      b.innerHTML = '<p class="faint">' + esc((j.report.date ? j.report.date.replace(/-/g, '.') + ' の診断から' : '')) + '</p>' + (j.report.chapters || []).map(function (c, i) { return '<section class="orp-sec"><small>' + ('0' + (i + 1)).slice(-2) + '</small><h2>' + esc(c.title) + '</h2>' + c.lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</section>'; }).join('') +
        '<p class="faint">診断の結果から書いた文章です。本人の言葉や希望が優先です。</p><a class="btn line block" href="#/p/' + esc(slug) + '">ページに戻る</a>';
    }).catch(function () { repFail(slug); });
  }
  // 押した時にもう一度見積りを取り、見せていた金額と同じ時だけ決済の画面を作る（連打しても1回）
  function repBuy(el) {
    if (UI.paying) return; UI.paying = true; el.disabled = true;
    var slug = el.getAttribute('data-slug'), amt = +el.getAttribute('data-amt'), done = function () { UI.paying = false; el.disabled = false; };
    liveApi('report-quote', { slug: slug }).then(function (q) {
      var k = q.j || {}; if (!k.ok) throw new Error('quote');
      if (!k.canBuy || k.amount !== amt) { done(); return repQuote(slug, amt); }
      return liveApi('report-buy', { slug: slug }).then(function (x) {
        var j = x.j || {};
        if (j.checkoutUrl && /^https:\/\/checkout\.stripe\.com\//.test(j.checkoutUrl)) { track('checkout_started', { product: 'member_report', value_jpy: amt }); setTimeout(done, 4000); location.href = j.checkoutUrl; return; }
        done(); if (j.error === 'owned') return liveLoad().then(rerenderKeep);
        toast(REP_WHY[j.error] || errText(j.error));
      });
    }).catch(function () { done(); toast('通信できませんでした。もう一度お試しください。'); });
  }
  function repReturn(orderId) {
    root.innerHTML = '<div class="page"><div class="notice">' + I.clock + '<span>お支払いを確かめています…</span></div></div>';
    var n = 0;
    (function again() {
      liveApi('report-confirm', { orderId: orderId }).then(function (x) {
        var j = x.j || {};
        if (j.ok && j.state === 'paid' && j.slug) { track('purchase_confirmed', { product: 'member_report' }); history.replaceState(null, '', '/seien#/theirreport/' + j.slug); return liveLoad().then(render); }
        if (++n < 8 && (j.state === 'pending' || x.status >= 500 || !x.status)) { setTimeout(again, 1500); return; }
        root.innerHTML = '<div class="page"><div class="notice">' + I.info + '<span>' + (j.state === 'duplicate' ? 'このレポートは、すでに購入されています（今回のお支払いは返金の対象です。運営が確認します）。' : 'お支払いの確定を待っています。確定すると、相手のページから読めます。') + '</span></div><a class="btn line block" href="/seien#/connect">つながりへ戻る</a></div>';
      });
    })();
  }
  // LIVE：設定（公開・X・相性解析の公開範囲・診断タイプの表示・ブロック）。公開範囲と同意はサーバーの列（op=save）
  var LIVE_PV = [['members', 'ログインしている会員'], ['companions', '旅の仲間だけ'], ['private', '受け付けない']];
  function liveSettings() {
    var m = me(), A = LIVE.account || {};
    // 見出しの「設定」は上の帯に出るので、本文では繰り返さない。ログアウトは名前の行に1つだけ
    var h = '<div class="page">';
    h += '<h2 class="sec-title">アカウント</h2><div class="panel"><div class="setting"><span class="t"><b>' + esc(m.name) + '</b><span>ログイン中</span></span><button class="btn line small" data-act="live-logout">ログアウト</button></div>' +
      '<a class="setting link" href="/mypage#account"><span class="t"><b>アカウントを管理</b><span>ログイン方法の連携・解除、アカウントの設定</span></span>' + I.chev + '</a></div>';
    h += '<h2 class="sec-title">公開の設定</h2><form class="panel" id="flagsForm">' +
      [['published', 'URL で公開する', 'ページを URL で誰でも見られるようにします。公開をやめると、紹介への掲載もオフになります。'], ['listed', '「つながり」の紹介に載せる', 'ほかの会員への紹介に出します（URL で公開している時だけ選べます）']]
        .map(function (r) { return '<div class="setting"><span class="t"><b>' + r[1] + '</b><span>' + esc(r[2]) + '</span></span>' + toggle(r[0], m[r[0]]) + '</div>'; }).join('') +
      (m.published ? '<div class="setting"><span class="t" style="min-width:0"><b>公開 URL</b><span style="overflow-wrap:anywhere">' + esc(publicHost(m)) + '</span></span><button type="button" class="btn line small" data-act="copy">コピー</button><a class="btn line small" href="/t/' + esc(m.slug) + '">公開画面を確認</a></div>' : '') + '</form>';
    // 追補v2 §2：反応した人の表示名・人数・旅の仲間は、公開ページから誰でも見られる（範囲の選択はなくした）。
    //   以前に「件数のみ」「非公開」を選んだページは、本人が切り替えるまでそのまま（過去の限定の反応も遡って公開しない）
    var rv = C.reactVisOf(m), rvLegacy = C.REACT_KINDS.some(function (k) { return rv[k] !== 'public'; });
    h += '<h2 class="sec-title">反応と旅の仲間の表示</h2><div class="panel" id="reactVisPanel"><p class="faint">反応した人の表示名・人数・旅の仲間は、公開ページで誰でも見られます。閲覧数は本人だけに表示します。名前を出さない設定で以前に届いた反応は、名前を出さないままです。</p>' +
      (rvLegacy ? '<form id="reactVisForm"><p class="faint">このページは以前の設定（' + C.REACT_KINDS.filter(function (k) { return rv[k] !== 'public'; }).map(function (k) { return { heart: '共感', star: '仲良くしたい', mate: '旅の仲間' }[k] + '：' + C.REACT_VIS_JA[rv[k]]; }).join('・') + '）のままです。</p><button class="btn line block" type="submit">公開ページに表示する</button></form>' : '') +
      '</div>';
    var sx = xInfo(m);
    h += '<h2 class="sec-title">外部リンク</h2><div class="panel"><div class="setting"><span class="t"><b>X</b><span>' + (sx.h ? esc(sx.h) + '・' + (sx.held ? '一時停止中' : esc(xScopeText(sx.scope))) : '未登録') + '</span></span><button class="btn line small" data-act="x-edit">' + (sx.h ? '編集' : '追加') + '</button></div>' +
      '<a class="btn line block" href="#/me" data-act="open-shared">Webなど、ほかのリンクを編集する</a></div>';
    if (A.isAdmin) h += '<h2 class="sec-title">運営</h2><div class="panel"><a class="setting link" href="#/mod"><span class="t"><b>通報の確認</b></span>' + I.chev + '</a></div>';
    // 12/23 運営者の指示：説明は置かず、3つから選ぶだけ（選ぶとすぐ保存）。選ぶことを、二人のレポートへの診断の利用の同意として送る
    h += '<h2 class="sec-title">今後の相性解析の受付</h2><form class="panel" id="livePairForm" role="radiogroup" aria-label="今後の相性解析の受付">' +
      LIVE_PV.map(function (v) { return '<label class="setting"><span class="t"><b>' + esc(v[1]) + '</b></span><input type="radio" name="pv" value="' + v[0] + '"' + (A.pairVisibility === v[0] ? ' checked' : '') + '></label>'; }).join('') + '</form>';
    // 12/23 運営者の決定：受付の初期値は「受け付ける」。止められるのはこの設定の画面だけ。文言は1行だけ
    if (A.reportMine) h += '<h2 class="sec-title">あなたの解析レポート</h2><div class="panel" id="repPanel"><div class="setting"><span class="t"><b>会員が購入できるようにする</b>' + (A.reportMine === 'minor' ? '<span>18歳未満の方のレポートは販売しません。</span>' : '') + '</span>' +
      (A.reportMine === 'minor' ? '' : '<button type="button" class="pub-tg" data-act="rep-accept" aria-label="会員が購入できるようにする" aria-pressed="' + (A.reportMine === 'on') + '"><i></i>' + (A.reportMine === 'on' ? 'ON' : 'OFF') + '</button>') + '</div></div>';
    // 12/22：私らしさ（ETI）はいつも表示する。ON/OFF は置かない（サーバーも隠す操作を受け付けない）
    var bl = S.blocks.filter(function (b) { return b.by === m.id && person(b.target); });
    h += '<h2 class="sec-title">安全</h2><div class="panel">' + (bl.length ? bl.map(function (b) { return '<div class="setting"><span class="t"><b>' + esc(person(b.target).name) + '</b><span>ブロック中</span></span><button class="btn line small" data-act="block" data-to="' + esc(b.target) + '">解除</button></div>'; }).join('') : '<div class="setting"><span class="t"><b>ブロックしている人</b><span>いません。相手のページの「…」からブロック・通報ができます。</span></span></div>') + '</div>';
    return { title: '設定', back: '#/me', body: h + '</div>' };
  }
  function liveSave(body, okMsg) {
    return liveApi('save', body).then(function (x) {
      if (!x.j || !x.j.ok) { toast(({ consent_required: '公開範囲を変えるには、同意にチェックしてください。', x_url: 'X は @ユーザー名 か https://x.com/… の形で入れてください。', no_diagnosis: '表示できる元素診断の記録がありません（最新版の100問）。' })[x.j && x.j.error] || errText(x.j && x.j.error)); return liveLoad().then(rerenderKeep); }
      toast(okMsg || '保存しました'); return liveLoad().then(rerenderKeep);
    });
  }
  // LIVE：二人の相性解析の購入（買えるか・金額はサーバーが決める。決済は Stripe の画面）
  var LIVE_PAIR_WHY = { 'private': 'この方との相性解析は、いまは購入できません。', subject_no_diag: 'この方との相性解析は、いまは購入できません。', version_mismatch: 'この方との相性解析は、いまは購入できません。', companions_only: 'お互いにスターを送って旅の仲間になると、購入できるようになります。', sales_closed: '二人の相性解析は、いまは販売していません。', not_found: '見つかりません。', profile_required: '先にページを作ってください。', attempt_conflict: '処理中です。少し待ってから、もう一度お試しください。' };
  function livePairView(slug) {
    if (liveFetchPerson(slug)) return liveLoading('二人の相性解析');
    var who = C.personBySlug(S, slug);
    if (!who) return { title: '二人の相性解析', back: '#/connect', body: '<div class="page">' + emptyState(I.info, errText('not_found')) + '</div>' };
    var ch = (C.PAIR_CHAPTERS_V2 || []).slice(0, 17);
    var h = '<div class="page"><p class="kicker">PAIR REPORT</p><h1 class="ttl">二人の相性解析</h1><div class="panel"><div class="pair">' + av(me(), 'md') + '<span class="pair-line"></span>' + av(who, 'md') + '</div>' +
      '<dl class="facts"><dt>購入する人</dt><dd>' + esc(me().name) + '（あなた）</dd><dt>相手</dt><dd>' + esc(who.name) + '</dd>' +
      '<dt>使う診断</dt><dd>お二人の最新の元素診断（ETI v2・100問）</dd>' +
      (ch.length ? '<dt>入る内容</dt><dd><ul class="pair-ch">' + ch.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul></dd>' : '') +
      '<dt>相手には</dt><dd>相手の視点のレポートが、相手に無料で届きます（相手は受け取らないこともできます）。</dd>' +
      '<dt>お支払い</dt><dd>1回のみ・買い切り（自動の更新はありません）。同じ二人は、どちらからでも1回だけです。</dd>' +
      '<dt>作成の内容</dt><dd>購入時の診断結果と公開情報をもとに作成します。購入後に受付設定を変えても、作成済みのレポートは二人の手元に残ります。</dd></dl><hr class="rule">' +
      '<div class="total"><span class="muted">税込総額</span><span class="price" id="sc-price">確認中…</span></div></div>' +
      '<div id="sc-pq"><div class="skeleton" style="height:48px"></div></div></div>';
    pairQuoteBox(slug, UI.cx && UI.cx.px === who.id ? UI.cx.amt | 0 : 0);
    return { title: '二人の相性解析', back: pxFrom() || '#/p/' + slug, body: h };
  }
  // 見積りを取り直して、ボタンと金額を出す。was＝直前に見せた金額（変わっていたら先に知らせる）
  function pairQuoteBox(slug, was) {
    return liveApi('pair-quote', { slug: slug }).then(function (x) {
      var box = document.getElementById('sc-pq'); if (!box) return null;
      var j = x.j || {}, pr = document.getElementById('sc-price');
      if (!j.ok) throw new Error('quote');
      if (pr) pr.textContent = j.amount > 0 && j.reason !== 'owned' ? yen(j.amount) : '—';
      if (j.reason === 'owned' && !j.readable) { box.innerHTML = '<div class="notice">' + I.info + '<span>この二人の相性解析は、すでに作成されています。あなたの受け取り状況は「私の記録」で確認できます。</span></div>'; return j; }
      if (j.orderId && j.reason === 'owned') { box.innerHTML = '<a class="btn block" href="/seien.html#/realpair/' + esc(j.orderId) + '">二人の相性解析を読む</a>'; return j; }
      if (j.canBuy && j.amount > 0) {
        track('product_preview', { product: 'pair_report', source: 'confirm' });
        box.innerHTML = (was && was !== j.amount ? '<div class="notice" role="alert">' + I.info + '<span>価格が変わりました（' + yen(was) + ' → ' + yen(j.amount) + '）。もう一度ご確認ください。</span></div>' : '') +
          '<button class="btn block" data-act="pair-buy-live" data-slug="' + esc(slug) + '" data-amt="' + (j.amount | 0) + '">支払いに進む（税込' + yen(j.amount) + '）</button><p class="faint">お支払いは Stripe の画面で行います。</p>'; return j;
      }
      box.innerHTML = '<div class="notice">' + I.info + '<span>' + esc(LIVE_PAIR_WHY[j.reason] || errText(j.reason || j.error)) + '</span></div>'; return j;
    }).catch(function () {
      var box = document.getElementById('sc-pq'), pr = document.getElementById('sc-price'); if (pr) pr.textContent = '—';
      if (box) box.innerHTML = '<div class="notice">' + I.info + '<span>価格と購入の可否を確認できませんでした。</span></div><button class="btn line block" data-act="pair-requote">もう一度確認する</button>'; return null;
    });
  }
  // 相性のシートから来た時は、同じ相手のシートへ戻す
  function pxFrom() { return UI.cx && UI.cx.px || (function () { try { return (JSON.parse(sessionStorage.getItem(CX_KEY) || '{}') || {}).px; } catch (e) { return ''; } })() ? '#/connect' : ''; }
  // 押した時にもう一度見積りを取り、見せていた金額・条件と同じ時だけ決済の画面を作る
  function livePairBuy(el) {
    if (UI.paying) return; UI.paying = true; el.disabled = true;
    var slug = el.getAttribute('data-slug'), amt = +el.getAttribute('data-amt'), done = function () { UI.paying = false; el.disabled = false; };
    liveApi('pair-quote', { slug: slug }).then(function (q) {
      var k = q.j || {}; if (!k.ok) throw new Error('quote');
      if (!k.canBuy || k.amount !== amt) { done(); return pairQuoteBox(slug, amt); }
      return liveApi('pair-buy', { slug: slug }).then(function (x) {
        var j = x.j || {};
        if (j.checkoutUrl && /^https:\/\/checkout\.stripe\.com\//.test(j.checkoutUrl)) { track('checkout_started', { product: 'pair_report', value_jpy: amt }); setTimeout(done, 4000); location.href = j.checkoutUrl; return; }
        done();
        if (j.error === 'owned' && j.orderId) { location.href = '/seien.html#/realpair/' + j.orderId; return; }
        toast(LIVE_PAIR_WHY[j.error] || errText(j.error));
      });
    }).catch(function () { done(); toast('通信できませんでした。もう一度お試しください。'); });
  }
  // 決済から戻った時（/seien?sc_pair=注文ID）：確定を確かめてからレポートを開く（Webhook が先に確定していても同じ結果）
  function livePairReturn(orderId) {
    root.innerHTML = '<div class="page"><div class="notice">' + I.clock + '<span>お支払いを確かめています…</span></div></div>';
    var n = 0;
    (function tryConfirm() {
      liveApi('pair-confirm', { orderId: orderId }).then(function (x) {
        var j = x.j || {};
        if (j.ok && j.state === 'paid') { track('purchase_confirmed', { product: 'pair_report' }); history.replaceState(null, '', '/seien.html#/realpair/' + orderId); realPairView(orderId); return; }
        if (++n < 8 && (j.state === 'pending' || x.status >= 500 || !x.status)) { setTimeout(tryConfirm, 1500); return; }
        var msg = j.state === 'pending' ? 'お支払いの確定を待っています。確定すると「私の記録」に届きます。' : j.state === 'duplicate' ? 'この二人の相性解析は、すでに購入されています（今回のお支払いは返金の対象です。運営が確認します）。' : j.state === 'canceled' ? errText('canceled') : '読み込めませんでした。「私の記録」から開けます。';
        root.innerHTML = '<div class="page"><div class="notice">' + I.info + '<span>' + esc(msg) + '</span></div><a class="btn line block" href="/mypage">私の記録へ</a></div>';
      });
    })();
  }
  // 相性の総合の数値（例：77%）は、意味の定義が決まるまで画面に出さない（保存した内容には残すので、決まれば戻せる）
  var PAIR_TOTAL_SHOWN = false;
  function pairRing(v) {
    var r = 42, c = 2 * Math.PI * r, off = c * (1 - v / 100);
    return '<svg class="pr-ring" viewBox="0 0 100 100" role="img" aria-label="相性指標 ' + v + '%"><circle cx="50" cy="50" r="' + r + '" class="bg"/><circle cx="50" cy="50" r="' + r + '" class="fg" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '" transform="rotate(-90 50 50)"/><text x="50" y="50" class="v">' + v + '%</text><text x="50" y="66" class="l">相性指標</text></svg>';
  }
  // ---- 第46回：相性解析（通常版）。結果が先に分かる 本編8面＋詳細4面 ----
  //   図はSVG、文はHTML。あなた＝左・先・実線・丸、相手＝右・後・破線・菱形。Web は縦に続け、詳細は「診断データを詳しく見る」に畳む。PDF は12ページ。
  function p2Color(ja) { var e = EL.filter(function (x) { return x.ja === ja; })[0]; return e ? e.color : '#9fb4c2'; }
  var P3_ID = 0;
  var P3_WEAPON = { 片手剣: 'sword', 両手剣: 'claymore', 長柄武器: 'polearm', 長柄: 'polearm', 弓: 'bow', 法器: 'catalyst' };
  function p3Mark(kind, x, y, r, cls) { return kind === 'b' ? '<path class="' + (cls || 'mb') + '" d="M' + x.toFixed(1) + ' ' + (y - r - 1).toFixed(1) + 'l' + (r + 1) + ' ' + (r + 1) + 'l' + -(r + 1) + ' ' + (r + 1) + 'l' + -(r + 1) + ' ' + -(r + 1) + 'z"/>' : '<circle class="' + (cls || 'ma') + '" cx="' + x.toFixed(1) + '" cy="' + y + '" r="' + r + '"/>'; }
  function p3Who(L, w) { var n = w === 'a' ? L.a.name : L.b.name; return '<span class="p3-who ' + w + '" title="' + esc(n) + '"><i class="' + (w === 'a' ? 'm-c' : 'm-d') + '"></i><span class="nm">' + esc(n) + '</span>' + (w === 'a' ? '<small>あなた</small>' : '') + '</span>'; }
  function p3Src(t) { return '<span class="p3-src">' + esc(t) + '</span>'; }
  function p3Crest(el) { var k = EL_KEY_JA[el]; return asset('/assets/traveler/marks/' + (k ? k + '-' + k : 'plain') + '.webp'); }
  // 詳細への参照：Web はボタン（開いて見出しへ移動、元の位置へ戻れる）、PDF はページ番号
  function p3Ref(R, id, label) {
    var pg = R.chapters.filter(function (c) { return c.id === id; })[0];
    if (!pg) return '';
    return '<button class="p3-jump" data-act="p3-jump" data-to="' + id + '">' + esc(label || pg.q) + '<span aria-hidden="true">›</span></button><span class="p3-pref">→ 詳細 P' + pg.no + '「' + esc(label || pg.q) + '」</span>';
  }
  // 共通の0〜100の点の行（あなた＝丸、相手＝菱形、間は二人の色のグラデーション）
  function p3Dots(x, big) {
    var id = 'p3g' + (++P3_ID), W = 320, x0 = 12, x1 = 308, y = big ? 30 : 26, H = big ? 42 : 36, sx = function (v) { return x0 + (x1 - x0) * v / 100; };
    var lo = Math.min(x.a, x.b), hi = Math.max(x.a, x.b), aLo = x.a <= x.b, la = sx(x.a), lb = sx(x.b), close = Math.abs(la - lb) < 26;
    var ty = y - 11;
    return '<svg class="p3-dots" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(x.ja + '　' + x.aName + ' ' + x.a + '・' + x.bName + ' ' + x.b) + '"><defs><linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + sx(lo).toFixed(1) + '" x2="' + sx(hi).toFixed(1) + '" y1="0" y2="0"><stop offset="0" style="stop-color:' + (aLo ? 'var(--ca)' : 'var(--cb)') + '"/><stop offset="1" style="stop-color:' + (aLo ? 'var(--cb)' : 'var(--ca)') + '"/></linearGradient></defs>' +
      '<line class="tr" x1="' + x0 + '" y1="' + y + '" x2="' + x1 + '" y2="' + y + '"/>' + [25, 50, 75].map(function (v) { return '<line class="tk" x1="' + sx(v) + '" y1="' + (y - 3) + '" x2="' + sx(v) + '" y2="' + (y + 3) + '"/>'; }).join('') +
      (hi > lo ? '<line x1="' + sx(lo).toFixed(1) + '" y1="' + y + '" x2="' + sx(hi).toFixed(1) + '" y2="' + y + '" stroke="url(#' + id + ')" stroke-width="4" stroke-linecap="round"/>' : '') +
      p3Mark('a', la, y, 6) + p3Mark('b', lb, y, 6) +
      '<text class="va" x="' + (close ? (aLo ? la - 8 : la + 8) : la).toFixed(1) + '" y="' + ty + '" text-anchor="' + (close ? (aLo ? 'end' : 'start') : 'middle') + '">' + x.a + '</text>' +
      '<text class="vb" x="' + (close ? (aLo ? lb + 8 : lb - 8) : lb).toFixed(1) + '" y="' + ty + '" text-anchor="' + (close ? (aLo ? 'start' : 'end') : 'middle') + '">' + x.b + '</text></svg>';
  }
  function p3Radar(axes, L) {
    var n = axes.length, W = 320, H = 280, cx = 160, cy = 146, R = 100;
    var pt = function (i, v) { var t = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(t) * R * v / 100, cy + Math.sin(t) * R * v / 100]; };
    var g = '', id = 'p3r' + (++P3_ID);
    [25, 50, 75, 100].forEach(function (lv) { g += '<polygon class="grid" points="' + axes.map(function (_, i) { return pt(i, lv).map(function (z) { return z.toFixed(1); }).join(','); }).join(' ') + '"/>'; });
    axes.forEach(function (ax, i) { var e = pt(i, 100), lb = pt(i, 118); g += '<line class="grid" x1="' + cx + '" y1="' + cy + '" x2="' + e[0].toFixed(1) + '" y2="' + e[1].toFixed(1) + '"/><text class="ax" x="' + lb[0].toFixed(1) + '" y="' + (lb[1] + 5).toFixed(1) + '" text-anchor="middle">' + esc(ax.ja) + '</text>'; });
    var poly = function (w) { var ps = axes.map(function (ax, i) { return pt(i, ax[w]); }); return '<polygon class="pl ' + w + '" fill="url(#' + id + w + ')" points="' + ps.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '"/>' + ps.map(function (p) { return p3Mark(w, p[0], +p[1].toFixed(1), 3.6); }).join(''); };
    return '<svg class="p3-radar" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(axes.map(function (x) { return x.ja + '　' + L.a.name + ' ' + x.a + '・' + L.b.name + ' ' + x.b; }).join('、')) + '"><defs>' + ['a', 'b'].map(function (w) { return '<radialGradient id="' + id + w + '" cx="50%" cy="50%" r="60%"><stop offset="0" style="stop-color:var(--c' + w + ')" stop-opacity=".05"/><stop offset="1" style="stop-color:var(--c' + w + ')" stop-opacity=".32"/></radialGradient>'; }).join('') + '</defs>' + g + poly('a') + poly('b') + '</svg>';
  }
  function p3Legend(L) { return '<p class="p3-legend">' + p3Who(L, 'a') + '<span class="ln a">実線・丸</span>' + p3Who(L, 'b') + '<span class="ln b">破線・菱形</span></p>'; }
  function p3Hours(t, L) {
    // 二人の時間が入る範囲だけを帯にして（前後1時間、3時間刻み）、重なりを示す
    if (!t || t.unknown || !t.a || !t.b) return '';
    var a = t.a.slice(), b = t.b.slice();
    if (b[0] - a[0] > 720) { b[0] -= 1440; b[1] -= 1440; } else if (a[0] - b[0] > 720) { b[0] += 1440; b[1] += 1440; }
    var lo = Math.floor((Math.min(a[0], b[0]) - 60) / 180) * 180, hi = Math.ceil((Math.max(a[1], b[1]) + 60) / 180) * 180;
    var W = 320, x0 = 12, x1 = 308, sx = function (m) { return x0 + (x1 - x0) * (m - lo) / (hi - lo); };
    var bar = function (sp, y, w) { return '<rect class="hb ' + w + '" x="' + sx(sp[0]).toFixed(1) + '" y="' + y + '" width="' + (sx(sp[1]) - sx(sp[0])).toFixed(1) + '" height="12" rx="6"/>'; };
    var g = '';
    for (var m = lo; m <= hi; m += 180) { var x = sx(m), hh = ((m / 60) % 24 + 24) % 24, nx = m >= 1440 || m < 0 && false; g += '<line class="tk" x1="' + x.toFixed(1) + '" y1="4" x2="' + x.toFixed(1) + '" y2="58"/><text class="hl" x="' + x.toFixed(1) + '" y="74" text-anchor="' + (m === lo ? 'start' : m === hi ? 'end' : 'middle') + '">' + (m >= 1440 ? '翌' : '') + hh + '時</text>'; void nx; }
    var ov = '';
    if (t.span) { var s0 = Math.max(a[0], b[0]), e0 = Math.min(a[1], b[1]); if (e0 > s0) ov = '<rect class="ov" x="' + sx(s0).toFixed(1) + '" y="2" width="' + (sx(e0) - sx(s0)).toFixed(1) + '" height="58" rx="4"/>'; }
    return '<svg class="p3-hours" viewBox="0 0 ' + W + ' 80" role="img" aria-label="' + esc(L.a.name + ' と ' + L.b.name + ' の活動時間' + (t.from ? '。重なり ' + t.from + '〜' + t.to : '')) + '">' + ov + g + bar(a, 14, 'a') + bar(b, 36, 'b') + '</svg>';
  }
  function p3Page(c, R, L, o, body) {
    var lab = c.part === 'main' ? '本編 ' + c.idx + ' / ' + c.of : '詳細 ' + c.idx + ' / ' + c.of;
    return '<section class="p3-pg p3-' + c.id + ' p3-' + c.part + '" id="p3-' + c.id + '" data-no="' + c.no + '"><header><span>' + esc(c.part === 'main' ? '二人の相性解析' : '診断データ') + '</span>' + (o.sample ? '<em>SAMPLE</em>' : '') + '</header>' + body +
      '<footer><span>' + esc(L.a.name) + '（あなた）× ' + esc(L.b.name) + '</span><span>' + lab + '<i class="p3-pno">　P' + c.no + '</i></span></footer></section>';
  }
  function p3Head(c, h) { return '<p class="p3-q">' + esc(c.q) + '</p><h2 class="p3-h">' + esc(h || c.head || '') + '</h2>'; }
  function p3Body(c, R, L, o) {
    var Bs = L.b.name + 'さん';
    if (c.id === 'result') {
      var side = function (w) { var p = c.people[w]; return '<div class="p3-cr ' + w + '"><img src="' + p3Crest(p.element) + '" alt="' + esc((p.element || '元素未取得') + 'の紋章') + '"><b>' + esc(p.name) + (w === 'a' ? '<small>（あなた）</small>' : '') + '</b><em>' + esc(p.type || '') + '</em></div>'; };
      return '<p class="p3-q">' + esc(c.q) + '</p><div class="p3-crests">' + side('a') + '<span class="p3-x" aria-hidden="true">×</span>' + side('b') + '</div>' +
        (PAIR_TOTAL_SHOWN ? '<div class="p3-total"><p class="lb">総合相性</p><p class="num"><b>' + c.total + '</b><i>%</i></p><p class="sub">' + esc(c.sub) + '</p></div>' : '') +
        '<p class="p3-tag">' + esc(c.tagline) + '</p>' +
        '<div class="p3-cats">' + c.cats.map(function (k) { return '<div class="' + (k.top ? 'top' : '') + '"><span>' + esc(k.ja) + '</span><b>' + k.v + '<i>%</i></b></div>'; }).join('') + '</div>' +
        '<dl class="p3-lines">' + c.lines.map(function (x, i) { return '<div class="l' + i + '"><dt>' + esc(x.label) + '</dt><dd>' + esc(x.text) + '</dd></div>'; }).join('') + '</dl>' +
        '<p class="p3-note">' + p3Src('ETI') + esc(c.note) + '</p>';
    }
    if (c.id === 'diff') {
      return p3Head(c) + p3Legend(L) + '<div class="p3-rows">' + c.rows.map(function (x) {
        return '<div class="p3-row' + (x.near ? ' near' : ' far') + '"><p class="t"><b>' + esc(x.ja) + '</b><span class="tg">' + (x.near ? '近い' : '差がある') + '</span></p>' +
          '<p class="ends"><span>' + esc(x.ends[0]) + '</span><span>' + esc(x.ends[1]) + '</span></p>' + p3Dots({ ja: x.ja, a: x.a, b: x.b, aName: L.a.name, bName: L.b.name }, true) + '<p class="rd">' + esc(x.read) + '</p></div>';
      }).join('') + '</div><p class="p3-bottom">' + esc(c.bottom) + '</p><p class="p3-refs">' + p3Ref(R, 'bigfive', '気質の近さ') + p3Ref(R, 'style', '行動の近さ') + '</p>' + '<p class="p3-note">' + p3Src('ETI') + '0〜100の共通の目盛り。値は二人それぞれの診断結果です。</p>';
    }
    if (c.id === 'partner') {
      return p3Head(c) + '<div class="p3-cmp"><p class="hd">' + p3Who(L, 'a') + p3Who(L, 'b') + '</p>' + c.table.map(function (r) { return '<div class="r"><p class="t">' + esc(r.title) + '</p><p class="a">' + esc(r.a) + '</p><p class="b">' + esc(r.b) + '</p></div>'; }).join('') + '</div>' +
        '<div class="p3-disc"><span>発見</span><b>' + esc(c.discovery.title) + '</b><p>' + esc(c.discovery.text) + '</p></div><p class="p3-note">' + p3Src('ETI') + '表は二人の診断の傾向です。本人の好みは、話しながら確かめてください。</p>';
    }
    if (c.id === 'feel') {
      var h = p3Head(c);
      if (c.good) {
        h += '<div class="p3-card good"><p class="k">' + esc(c.good.label) + '</p><div class="pair"><div class="a">' + p3Who(L, 'a') + '<b>' + esc(c.good.a.text) + '</b></div><div class="b">' + p3Who(L, 'b') + '<b>' + esc(c.good.b.text) + '</b></div></div><div class="merge"><span aria-hidden="true"></span><b>' + esc(c.good.merge) + '</b></div></div>' +
          '<div class="p3-card strain"><p class="k">' + esc(c.strain.label) + '</p><p class="center">' + esc(c.strain.center) + '</p><div class="pair"><div class="a">' + p3Who(L, 'a') + '<b>' + esc(c.strain.a.text) + '</b></div><div class="b">' + p3Who(L, 'b') + '<b>' + esc(c.strain.b.text) + '</b></div></div></div>';
      } else {
        h += '<div class="p3-card good"><p class="k">' + esc(c.same.label) + '</p><div class="merge"><span aria-hidden="true"></span><b>' + esc(c.same.text) + '</b></div></div><div class="p3-card none"><p class="k">' + esc(c.strain.label) + '</p><p>' + esc(c.strain.text) + '</p></div>';
      }
      return h + '<p class="p3-bottom">' + esc(c.pivot) + '</p><p class="p3-note">' + p3Src('ETI') + esc(c.note) + '</p>';
    }
    if (c.id === 'mirror') {
      if (!c.ok) return p3Head(c) + '<p class="p3-empty">キャラクター照合の結果がそろっていないため、この面は表示していません。</p>';
      var bar2 = function (a, b) { return '<div class="p3-bars"><p>' + p3Who(L, 'a') + '<span class="bar a"><i style="width:' + a + '%"></i></span><b>' + a + '%</b></p><p>' + p3Who(L, 'b') + '<span class="bar b"><i style="width:' + b + '%"></i></span><b>' + b + '%</b></p></div>'; };
      var hh = p3Head(c);
      if (c.common) hh += '<div class="p3-hero"><p class="nm">' + esc(c.common.name) + '</p>' + bar2(c.common.a, c.common.b) + '<p class="ds">' + esc(c.desc) + '</p></div>';
      if (!c.sameTop) hh += '<div class="p3-tops"><div class="a"><span>' + esc(L.a.name) + 'に一番近い</span><b>' + esc(c.topA.name) + '</b><em>' + c.topA.v + '%</em></div><div class="b"><span>' + esc(L.b.name) + 'に一番近い</span><b>' + esc(c.topB.name) + '</b><em>' + c.topB.v + '%</em></div></div>';
      else hh += '<p class="p3-bottom">二人とも一番近いのは' + esc(c.topA.name) + 'です。</p>';
      if (c.even && (!c.common || c.even.name !== c.common.name)) hh += '<p class="p3-aside"><span>一致度の差が最も小さい</span>' + esc(c.even.name) + '　' + esc(L.a.name) + ' ' + c.even.a + '%・' + esc(L.b.name) + ' ' + c.even.b + '%</p>';
      return hh + '<p class="p3-refs">' + p3Ref(R, 'mirrorall', '全候補で見る') + '</p><p class="p3-note">' + p3Src('ETI') + esc(c.note) + '</p>';
    }
    if (c.id === 'attrs') {
      var ic = function (r, v, w) { if (r.kind === 'element') return '<img class="ic" src="' + p3Crest(v) + '" alt="">'; if (r.kind === 'weapon' && P3_WEAPON[v]) { var k = EL_KEY_JA[w === 'a' ? L.a.element : L.b.element] || ''; return '<span class="ic pc" aria-hidden="true" style="--ec:' + (PIECE_COLOR[k] || '#c9d3da') + ';--pi:url(' + asset('/assets/seien/pieces/' + P3_WEAPON[v] + '.webp') + ')"></span>'; } return '<span class="ic nt" aria-hidden="true">' + esc(String(v).slice(0, 1)) + '</span>'; };
      return p3Head(c) + (c.rows.length ? '<div class="p3-attrs"><p class="hd">' + p3Who(L, 'a') + '<span></span>' + p3Who(L, 'b') + '</p>' + c.rows.map(function (r) {
        return '<div class="r' + (r.same ? ' same' : '') + '"><div class="a">' + ic(r, r.a, 'a') + '<b>' + esc(r.a) + '</b>' + (r.da ? '<small>' + esc(r.da) + '</small>' : '') + '</div><span class="k">' + esc(r.ja) + (r.same ? '<i>同じ</i>' : '') + '</span><div class="b">' + ic(r, r.b, 'b') + '<b>' + esc(r.b) + '</b>' + (r.db ? '<small>' + esc(r.db) + '</small>' : '') + '</div></div>';
      }).join('') + '</div>' : '') + '<p class="p3-bottom">' + esc(c.read) + '</p><p class="p3-note">' + p3Src('ETI') + esc(c.note) + '</p>';
    }
    if (c.id === 'together') {
      var t = c.time, tl = t && t.from ? '<p class="p3-time"><span>共通の活動時間</span><b>' + esc(t.from) + '〜' + esc(t.to) + '</b><em>（' + esc(durOf(t.minutes)) + '）</em></p>' : t && t.none ? '<p class="p3-time none">公開している時間帯に重なりはありません</p>' : '<p class="p3-time none">活動時間は' + (c.hours.a || c.hours.b ? 'どちらかしか公開されていません' : 'まだ分かりません') + '</p>';
      var line = function (k, v) { return v && v.length ? '<div><dt>' + k + '</dt><dd>' + v.map(esc).join('・') + '</dd></div>' : ''; };
      var oshi = c.oshi.both.length ? '<div><dt>二人の好きなキャラ</dt><dd>' + c.oshi.both.map(esc).join('・') + '</dd></div>' : (c.oshi.a.length || c.oshi.b.length ? '<div><dt>推し</dt><dd>' + (c.oshi.a.length ? esc(L.a.name) + '：' + c.oshi.a.map(esc).join('・') : '') + (c.oshi.a.length && c.oshi.b.length ? '　' : '') + (c.oshi.b.length ? esc(L.b.name) + '：' + c.oshi.b.map(esc).join('・') : '') + '</dd></div>' : '');
      return p3Head(c) + tl + p3Hours(t && !t.unknown && !t.none ? t : (t && t.none ? t : null), L) + (t && (t.from || t.none) ? '<p class="p3-legend sm">' + p3Who(L, 'a') + '<span class="ln a">' + esc(c.hours.a) + '</span>' + p3Who(L, 'b') + '<span class="ln b">' + esc(c.hours.b) + '</span></p>' : '') +
        '<dl class="p3-prof">' + line('二人とも', c.both) + line(Bs + 'の希望', c.wish) + line('まだ分からない', c.unknown) + oshi + '</dl>' + (c.bottom ? '<p class="p3-bottom">' + esc(c.bottom) + '</p>' : '') + '<p class="p3-note">' + p3Src('プロフィール') + esc(c.note) + '</p>';
    }
    if (c.id === 'action') {
      var x = c.contact, hc = p3Head(c);
      if (c.noProfile) hc += '<p class="p3-aside"><span>プロフィール</span>' + esc(c.noProfile) + '</p>';
      if (c.scene) hc += '<ol class="p3-scene">' + c.scene.steps.map(function (s, i) { return '<li><em>' + (i + 1) + '</em><b>' + esc(s) + '</b></li>'; }).join('') + '</ol>';
      if (x.state === 'invite' || x.state === 'ask') hc += '<div class="p3-say"><p class="k">' + (x.state === 'invite' ? '誘い文の例' : '最初のひとこと') + '</p><p class="tx" id="p3-say-tx">' + esc(x.text) + '</p><button class="btn line block p3-web" data-act="p3-copy">誘い文をコピー</button><p class="p3-copied" role="status" aria-live="polite"></p></div>';
      else if (x.state === 'react') hc += '<div class="p3-say p3-now"><p class="k">今できること</p><p class="tx">' + esc(x.text) + '</p>' + (x.canView && o.otherSlug ? '<a class="btn line block p3-web" href="#/p/' + esc(o.otherSlug) + '">' + esc(Bs) + 'のプロフィールを見る</a>' : '') + '</div>';
      hc += '<div class="p3-after"><p class="k">' + esc(c.after.title) + '</p>' + c.after.items.map(function (s) { return '<p>◇ ' + esc(s) + '</p>'; }).join('') + '<a class="mini p3-web" href="#/help">交流で困ったときは</a><span class="p3-pref">交流で困ったときは、星縁のヘルプへ</span></div>';
      return hc + '<p class="p3-end">' + esc(c.end) + '</p><p class="p3-note">' + p3Src('二人の場合') + '場面と文は、二人の診断と公開プロフィールから作った例です。</p>';
    }
    if (c.id === 'bigfive') {
      var full = c.axes.length === 5 && c.axes.every(function (a) { return typeof a.a === 'number' && typeof a.b === 'number'; });
      return '<p class="p3-meta">診断日　' + esc(L.a.name) + ' ' + esc(c.dates.a) + '・' + esc(L.b.name) + ' ' + esc(c.dates.b) + '　／　' + esc(c.version.diagnosis || '') + '・' + esc(c.version.scoring || '') + '</p>' + p3Head(c) + p3Legend(L) + (full ? p3Radar(c.axes, L) : '') +
        '<table class="p3-tbl"><thead><tr><th></th><th>' + esc(L.a.name) + '</th><th>' + esc(L.b.name) + '</th></tr></thead><tbody>' + c.axes.map(function (a) { return '<tr><th>' + esc(a.ja) + '</th><td>' + a.a + '</td><td class="b">' + a.b + '</td></tr>'; }).join('') + '</tbody></table><p class="p3-bottom">' + esc(c.read) + '</p><p class="p3-note">' + p3Src('ETI') + esc(c.note) + '</p>';
    }
    if (c.id === 'style') {
      return p3Head(c) + p3Legend(L) + '<div class="p3-strows">' + c.rows.map(function (x) { var hl = x.key === c.nearest.key ? ' near' : c.farthest && x.key === c.farthest.key ? ' far' : ''; return '<div class="r' + hl + '"><p class="t"><b>' + esc(x.ja) + '</b><span class="v"><i class="a">' + x.a + '</i>・<i class="b">' + x.b + '</i></span></p>' + p3Dots({ ja: x.ja, a: x.a, b: x.b, aName: L.a.name, bName: L.b.name }) + '<p class="ends"><span>' + esc(x.ends[0]) + '</span><span>' + esc(x.ends[1]) + '</span></p>' + (x.def ? '<p class="df">' + esc(x.def) + '</p>' : '') + '</div>'; }).join('') + '</div>' +
        '<dl class="p3-sum"><div><dt>' + esc(c.nearest.label) + '</dt><dd>' + esc(c.nearest.ja) + '　' + c.nearest.a + '・' + c.nearest.b + '</dd></div>' + (c.farthest ? '<div><dt>' + esc(c.farthest.label) + '</dt><dd>' + esc(c.farthest.ja) + '　' + c.farthest.a + '・' + c.farthest.b + '</dd></div>' : '') + '</dl>' + (c.extra ? '<p class="p3-aside"><span>補足</span>主導性 ' + c.extra.a + '・' + c.extra.b + '　' + esc(c.extra.text) + '</p>' : '') + '<p class="p3-note">' + p3Src('ETI') + '各行の説明は ETI の項目の定義です。</p>';
    }
    if (c.id === 'values') {
      return p3Head(c) + '<div class="p3-vc"><p class="cnt"><span>近い項目</span><b>' + c.nearCount + '</b><i>／' + c.total + '</i></p><div class="cells">' + c.grid.map(function (g) { return '<span class="' + (g.near ? 'on' : '') + '">' + esc(g.ja) + '</span>'; }).join('') + '</div></div>' +
        '<table class="p3-tbl"><thead><tr><th></th><th>' + esc(L.a.name) + '</th><th>' + esc(L.b.name) + '</th></tr></thead><tbody>' + c.grid.map(function (g) { return '<tr class="' + (g.near ? 'on' : '') + '"><th>' + esc(g.ja) + '</th><td>' + g.a + '</td><td class="b">' + g.b + '</td></tr>'; }).join('') + '</tbody></table>' +
        '<dl class="p3-sum">' + c.picks.map(function (x) { return '<div><dt>' + esc(x.label) + '</dt><dd>' + esc(x.ja) + '　' + x.a + '・' + x.b + '</dd></div>'; }).join('') + '</dl>' + (c.read ? '<p class="p3-bottom">' + esc(c.read) + '</p>' : '') + '<p class="p3-note">' + p3Src('ETI') + esc(c.explain) + '</p>';
    }
    if (c.id === 'mirrorall') {
      return p3Head(c) + (c.ok ? p3Legend(L) + '<table class="p3-mir"><tbody>' + c.rows.map(function (r) { var cell = function (v, w) { return v === null || v === undefined ? '<td class="na">―</td>' : '<td><span class="bar ' + w + '"><i style="width:' + v + '%"></i></span><b>' + v + '</b></td>'; }; return '<tr><th>' + esc(r.name) + '</th>' + cell(r.a, 'a') + cell(r.b, 'b') + '</tr>'; }).join('') + '</tbody></table><p class="p3-bottom">' + esc(c.bottom) + '</p>' : '') +
        '<p class="p3-note">' + p3Src('ETI') + esc(c.rule) + '</p><button class="btn line block p3-web" data-act="p3-top">総合結果へ戻る</button>';
    }
    return '';
  }
  function durOf(m) { var h = Math.floor(m / 60), r = m % 60; return (h ? h + '時間' : '') + (r ? r + '分' : ''); }
  function p3Report(R, opt) {
    if (R.layout === 'PAIR-STD-12P-2.0' || R.layout === 'PAIR-STD-3.0') return p4Report(R, opt);
    var L = R.legend, o = opt || {}, ca = p2Color(L.a.element), cb = p2Color(L.b.element);
    if (cb === ca) cb = '#d9e1e7';   // 同じ元素の二人：相手は白銀＋破線・菱形で区別
    var main = R.chapters.filter(function (c) { return c.part === 'main'; }), det = R.chapters.filter(function (c) { return c.part === 'detail'; });
    var pg = function (c) { return p3Page(c, R, L, o, p3Body(c, R, L, o)); };
    return '<div class="p3" style="--ca:' + ca + ';--cb:' + cb + '">' + main.map(pg).join('') +
      (det.length ? '<details class="p3-more" id="p3-more"><summary>診断データを詳しく見る<small>気質・行動・価値観・キャラ一致度（' + det.length + '面）</small></summary>' + det.map(pg).join('') + '</details>' : '') +
      '<button class="p3-back" data-act="p3-back" hidden>元の位置に戻る</button></div>';
  }
  // ---- 第47回：相性解析 通常版 全12面（元素診断シリーズと同じ地・章名・リング・星図）----
  //   各面＝英字の章名 → 答えを含む見出し → 主図 → 読み取り → 下端（星縁 A × B ／ 03 / 12）。
  //   図は数値からベクターで描き、同じ内容を aria-label とテキストにも持たせる。
  var P4_EC = { 炎: '#F2A27A', 水: '#82C4F4', 風: '#86D9C2', 雷: '#C3A6F2', 草: '#A8D883', 氷: '#A9DCEB', 岩: '#E3C07E' };
  var P4_ID = 0;
  // 第48回：強調の印（⟦a:…⟧ あなた・⟦b:…⟧ 相手・⟦k:…⟧ 要点・⟦c:名前⟧ キャラ）を色付きの文字に
  var P4_EN = { pyro: '#F2A27A', hydro: '#82C4F4', anemo: '#86D9C2', electro: '#C3A6F2', dendro: '#A8D883', cryo: '#A9DCEB', geo: '#E3C07E' };
  var P4_CH = null;
  function p4CharColor(n) {
    if (!P4_CH) { P4_CH = {}; (window.SeienCharacters || []).forEach(function (x) { P4_CH[x[0]] = x[1]; }); }
    return P4_EN[P4_CH[n]] || '#E6D3A3';
  }
  function p4Rich(t) {
    return esc(t == null ? '' : t).replace(/⟦([abkcpq]):([^⟧]*)⟧/g, function (_, w, x) {
      return w === 'c' ? '<em class="ec" style="color:' + p4CharColor(x) + '">' + x + '</em>' : w === 'p' || w === 'q' ? '<em class="er ' + (w === 'p' ? 'a' : 'b') + '">' + x + '</em>' : '<em class="e' + w + '">' + x + '</em>';
    });
  }
  function p4Plain(t) { return String(t == null ? '' : t).replace(/⟦[abkcpq]:([^⟧]*)⟧/g, '$1'); }
  // 第51回：グラフの中のキャラは専用色（二人の元素色と混ざらない）。名前の文字は元素色のまま
  var P4_CHART = ['#F49AC1', '#F5D08A'];
  // 第51回：同じ元素の二人。相手は同じ系統で色相を少しずらした色（明るさと色みで見分ける）
  var P4_SAME = { 炎: '#F58A8E', 水: '#8C9DF8', 風: '#8FE0A8', 雷: '#E89EE2', 草: '#DCE27C', 氷: '#9AA6F6', 岩: '#F0A774' };
  // 同じ元素の二人：相手は同じ色相で明るく淡い色（彩度を下げる）
  function p4Mix(hex, w, t) { var c = parseInt(hex.slice(1), 16), r = c >> 16, g = (c >> 8) & 255, b = c & 255, m = function (x) { return Math.round(x + (w - x) * t); }; return '#' + ((1 << 24) + (m(r) << 16) + (m(g) << 8) + m(b)).toString(16).slice(1); }
  // 二人の値を結ぶ線（近い＝金の短い線、差がある＝二人の色のグラデーション）
  function p4Dumb(x, L, o) {
    o = o || {};
    var W = 150, H = 24, x0 = 6, x1 = 144, y = 12, sx = function (v) { return x0 + (x1 - x0) * v / 100; };
    var la = sx(x.a), lb = sx(x.b), id = 'p4dg' + (++P4_ID), near = o.near !== undefined ? o.near : x.near;
    var g = '<line class="tr" x1="' + x0 + '" y1="' + y + '" x2="' + x1 + '" y2="' + y + '"/><line class="tk" x1="' + sx(50) + '" y1="' + (y - 3) + '" x2="' + sx(50) + '" y2="' + (y + 3) + '"/>';
    if (!near && Math.abs(la - lb) > 1) g += ('<defs><linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + la.toFixed(1) + '" y1="0" x2="' + lb.toFixed(1) + '" y2="0"><stop offset="0" stop-color="var(--ca)"/><stop offset="1" stop-color="var(--cb)"/></linearGradient></defs>') +
      '<line class="bar far" x1="' + la.toFixed(1) + '" y1="' + y + '" x2="' + lb.toFixed(1) + '" y2="' + y + '"' + ' stroke="url(#' + id + ')"/>';
    var close = Math.abs(la - lb) < 9;
    g += p4Mark('a', la, close ? y - 4 : y, 4.6) + p4Mark('b', lb, close ? y + 4 : y, 4.6);
    return '<svg class="p4-dumb" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(x.ja + '　' + L.a.name + ' ' + x.a + '・' + L.b.name + ' ' + x.b) + '">' + g + '</svg>';
  }
  function p4DRow(x, L) {
    return '<div class="p4-dr ' + (x.near ? 'near' : 'far') + '"><p class="k"><b>' + esc(x.ja) + (x.near ? '' : '<span class="gp">差 ' + Math.abs(x.a - x.b) + '</span>') + '</b>' + (x.mean ? '<small>' + esc(x.mean) + '</small>' : '') + '</p>' + p4Dumb(x, L) +
      '<p class="vv"><i class="a">' + x.a + '</i><i class="b">' + x.b + '</i></p></div>';
  }
  function p4Texts(v) { return (v.texts || []).map(function (t) { return '<p class="p4-tx">' + p4Rich(t) + '</p>'; }).join(''); }
  function p4Read(t) { return t ? '<p class="p4-read"><span>図の読み方</span>' + esc(t) + '</p>' : ''; }
  function p4Basis(t) { return t ? '<p class="p4-basis">' + esc(t) + '</p>' : ''; }
  function p4Mark(w, x, y, r) { return w === 'b' ? '<path class="mk b" d="M' + x.toFixed(1) + ' ' + (y - r - 1).toFixed(1) + 'l' + (r + 1) + ' ' + (r + 1) + 'l' + -(r + 1) + ' ' + (r + 1) + 'l' + -(r + 1) + ' ' + -(r + 1) + 'z"/>' : '<circle class="mk a" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + r + '"/>'; }
  // 見出し・凡例・表紙・フッター用の短い名前（本文は省略しない）
  function p4Short(n, k) { n = String(n || ''); k = k || 8; var a = Array.from(n); return a.length > k ? a.slice(0, k - 1).join('') + '…' : n; }
  // 第51回：名前の長さで文字の大きさを変える（1〜3文字は大きく、4文字以上は一行に収める）
  function p4NmCls(n) { var k = Array.from(String(n || '')).length; return k <= 3 ? 'n1' : k <= 5 ? 'n2' : 'n3'; }
  function p4Legend(L) { return '<p class="p4-legend"><span class="a"><i></i>' + esc(p4Short(L.a.name, 10)) + '<small>あなた</small></span><span class="b"><i></i>' + esc(p4Short(L.b.name, 10)) + '</span></p>'; }
  // 共通の0〜100の細い数直線（丸＝あなた・菱形＝相手）。近い時は上下にずらして値の横位置を保つ
  function p4Line(x, L, o) {
    o = o || {};
    var W = 340, x0 = 10, x1 = 330, y = 18, H = 36, sx = function (v) { return x0 + (x1 - x0) * v / 100; };
    var la = sx(x.a), lb = sx(x.b), close = Math.abs(la - lb) < 12, ya = close ? y - 6 : y, yb = close ? y + 6 : y;
    var g = '<line class="tr" x1="' + x0 + '" y1="' + y + '" x2="' + x1 + '" y2="' + y + '"/>' + [50].map(function (v) { return '<line class="tk" x1="' + sx(v) + '" y1="' + (y - 4) + '" x2="' + sx(v) + '" y2="' + (y + 4) + '"/>'; }).join('');
    if (Math.abs(la - lb) > 1) g += '<line class="span" x1="' + Math.min(la, lb).toFixed(1) + '" y1="' + y + '" x2="' + Math.max(la, lb).toFixed(1) + '" y2="' + y + '"/>';
    g += p4Mark('a', la, ya, 6) + p4Mark('b', lb, yb, 6);
    return '<svg class="p4-line" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc((o.label || x.ja || '') + '　' + L.a.name + ' ' + x.a + '・' + L.b.name + ' ' + x.b) + '">' + g + '</svg>' +
      (o.ends ? '<p class="p4-ends"><span>' + esc(o.ends[0]) + '</span><span>' + esc(o.ends[1]) + '</span></p>' : '');
  }
  function p4Ring(v, top, label) {
    var r = 30, c = 2 * Math.PI * r, off = c * (1 - v / 100), id = 'p4rg' + (++P4_ID);
    var gd = top ? '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF1C4"/><stop offset=".45" stop-color="#E9C46A"/><stop offset="1" stop-color="#B8862F"/></linearGradient><radialGradient id="' + id + 'f"><stop offset="0" stop-color="#F6D98C" stop-opacity=".42"/><stop offset=".7" stop-color="#C9973E" stop-opacity=".16"/><stop offset="1" stop-color="#C9973E" stop-opacity="0"/></radialGradient></defs><circle cx="36" cy="36" r="27" fill="url(#' + id + 'f)"/>'
      : '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--ca)"/><stop offset="1" stop-color="var(--cb)"/></linearGradient></defs>';
    return '<div class="p4-ring' + (top ? ' top' : '') + '"><svg viewBox="0 0 72 72" aria-hidden="true">' + gd + '<circle class="bg" cx="36" cy="36" r="' + r + '"/><circle class="fg" cx="36" cy="36" r="' + r + '"' + ' style="stroke:url(#' + id + ')"' + ' stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + off.toFixed(2) + '" transform="rotate(-90 36 36)"/></svg><b>' + v + '<small>％</small></b><span>' + esc(label) + (top ? '<em>いちばん近い</em>' : '') + '</span></div>';
  }
  // 01 表紙の星の軌道（横長）。中央に数字、両端に二人の紋章を置く
  function p4Orbit(cls) {
    var g = '<ellipse class="o1" cx="180" cy="100" rx="158" ry="70"/><ellipse class="o2" cx="180" cy="100" rx="124" ry="52"/><ellipse class="o3" cx="180" cy="100" rx="88" ry="36"/>';
    [[-150, .35, 'g'], [-40, .5, 'a'], [20, .45, 'b'], [196, .6, 'g'], [236, .4, 'a'], [320, .5, 'b']].forEach(function (d) { var t = d[0] * Math.PI / 180; g += '<circle class="st ' + d[2] + '" cx="' + (180 + 158 * Math.cos(t)).toFixed(1) + '" cy="' + (100 + 70 * Math.sin(t)).toFixed(1) + '" r="' + (2 + d[1] * 2).toFixed(1) + '"/>'; });
    return '<svg class="p4-orbit ' + (cls || '') + '" viewBox="0 0 360 200" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs><radialGradient id="p4og' + (++P4_ID) + '"><stop offset="0" stop-color="#9fb8d8" stop-opacity=".16"/><stop offset="1" stop-color="#9fb8d8" stop-opacity="0"/></radialGradient></defs><ellipse cx="180" cy="100" rx="120" ry="80" fill="url(#p4og' + P4_ID + ')"/>' + g + '</svg>';
  }
  // 第49回：キャラと二人の位置を一本の目盛りで（点線を使わない）。✦＝キャラ（キャラの元素色）、●＝あなた、◆＝相手
  function p4Star(x, y, r, col) { var q = r * .28; return '<path d="M' + x + ' ' + (y - r) + 'L' + (x + q) + ' ' + (y - q) + 'L' + (x + r) + ' ' + y + 'L' + (x + q) + ' ' + (y + q) + 'L' + x + ' ' + (y + r) + 'L' + (x - q) + ' ' + (y + q) + 'L' + (x - r) + ' ' + y + 'L' + (x - q) + ' ' + (y - q) + 'Z" fill="' + col + '"/>'; }
  function p4Track(x, chars, who) {
    var x0 = 10, x1 = 330, sx = function (v) { return x0 + (x1 - x0) * v / 100; }, g = '';
    g += '<line class="tl" x1="' + x0 + '" y1="26" x2="' + x1 + '" y2="26"/><line class="tm" x1="170" y1="21" x2="170" y2="31"/>';
    chars.forEach(function (c) { var cx = sx(c.v); g += '<line x1="' + cx.toFixed(1) + '" y1="13" x2="' + cx.toFixed(1) + '" y2="26" stroke="' + c.col + '" stroke-opacity=".45" stroke-width="1"/>' + p4Star(+cx.toFixed(1), 9, 6.5, c.col); });
    if (who.indexOf('a') >= 0) g += '<circle class="mk a" cx="' + sx(x.a).toFixed(1) + '" cy="26" r="5.2"/>';
    if (who.indexOf('b') >= 0) { var bx = sx(x.b); g += '<path class="mk b" d="M' + bx.toFixed(1) + ' 20.4l5.6 5.6l-5.6 5.6l-5.6 -5.6z"/>'; }
    return '<svg class="p4-trk" viewBox="0 0 340 36" aria-hidden="true">' + g + '</svg>';
  }
  function p4TraitRows(rows, chars, who, L) {
    return rows.map(function (x) {
      var cs = chars.map(function (c) { return { v: x[c.k], col: c.col, name: c.name }; });
      var vals = cs.map(function (c) { return '<i class="c" style="color:' + c.col + '">✦</i>'; }).join('') + (who.indexOf('a') >= 0 ? '<i class="a">●' + x.a + '</i>' : '') + (who.indexOf('b') >= 0 ? '<i class="b">◆' + x.b + '</i>' : '');
      return '<div class="tr"><p class="k"><span class="cat">' + esc(x.cat) + '</span>' + esc(x.ja) + '<span class="vv">' + vals + '</span></p>' + (x.phrase ? '<p class="ph">' + esc(x.phrase) + '</p>' : '') + p4Track(x, cs, who) +
        (x.ends ? '' : '') + '</div>';
    }).join('');
  }
  function p4CharLegend(chars, L, who) {
    return '<p class="p4-legend tl">' + chars.map(function (c) { return '<span class="c"><i style="color:' + c.col + '">✦</i><b style="color:' + p4CharColor(c.name) + '">' + esc(c.name) + '</b></span>'; }).join('') +
      (who.indexOf('a') >= 0 ? '<span class="a"><i></i>' + esc(p4Short(L.a.name, 8)) + '</span>' : '') + (who.indexOf('b') >= 0 ? '<span class="b"><i></i>' + esc(p4Short(L.b.name, 8)) + '</span>' : '') + '</p>';
  }
  function p4Crest(el, cls) { return el ? '<img class="p4-crest ' + (cls || '') + '" src="' + p3Crest(el) + '" alt="' + esc(el) + '">' : '<span class="p4-crest none ' + (cls || '') + '"></span>'; }
  function p4Page(c, R, L, o, body, n, N) {
    var pad = function (k) { return ('0' + k).slice(-2); };
    return '<section class="p4-pg p4-' + c.id + ' p4-' + c.part + '" id="p3-' + c.id + '" data-no="' + c.no + '">' +
      '<header><span class="s-no">' + pad(n) + '</span><span class="p4-en">' + esc(c.v.en) + '</span>' + (o.sample ? '<em>SAMPLE</em>' : '') + '</header>' + body +
      '<footer><span>星縁　' + esc(p4Short(L.a.name)) + ' × ' + esc(p4Short(L.b.name)) + '</span><span>' + pad(n) + ' / ' + pad(N) + '</span></footer></section>';
  }
  function p4H(t, cls) { return '<h2 class="p4-h' + (cls ? ' ' + cls : '') + '">' + esc(t) + '</h2>'; }
  function p4Hours(t, L) {
    var a = t.a.slice(), b = t.b.slice();
    if (b[0] - a[0] > 720) { b[0] -= 1440; b[1] -= 1440; } else if (a[0] - b[0] > 720) { b[0] += 1440; b[1] += 1440; }
    var lo = Math.floor(Math.min(a[0], b[0]) / 60) * 60, hi = Math.ceil(Math.max(a[1], b[1]) / 60) * 60;
    if (hi - lo < 240) hi = lo + 240;
    var W = 340, x0 = 14, x1 = 326, sx = function (m) { return x0 + (x1 - x0) * (m - lo) / (hi - lo); };
    var g = '', s0 = Math.max(a[0], b[0]), e0 = Math.min(a[1], b[1]);
    if (e0 > s0) g += '<rect class="ov" x="' + sx(s0).toFixed(1) + '" y="22" width="' + (sx(e0) - sx(s0)).toFixed(1) + '" height="66" rx="3"/><path class="moon" transform="translate(' + ((sx(s0) + sx(e0)) / 2).toFixed(1) + ' 11)" d="M3 -6a6.5 6.5 0 1 0 4 11a5.2 5.2 0 1 1 -4 -11z"/>';
    for (var m = lo; m <= hi; m += 60) { var x = sx(m), hh = ((m / 60) % 24 + 24) % 24; g += '<line class="tk" x1="' + x.toFixed(1) + '" y1="24" x2="' + x.toFixed(1) + '" y2="86"/><text class="hl" x="' + x.toFixed(1) + '" y="104" text-anchor="middle">' + (m >= 1440 ? '翌' : '') + hh + '時</text>'; }
    g += '<rect class="hb a" x="' + sx(a[0]).toFixed(1) + '" y="36" width="' + (sx(a[1]) - sx(a[0])).toFixed(1) + '" height="12" rx="6"/><rect class="hb b" x="' + sx(b[0]).toFixed(1) + '" y="62" width="' + (sx(b[1]) - sx(b[0])).toFixed(1) + '" height="12" rx="6"/>';
    return '<svg class="p4-hours" viewBox="0 0 ' + W + ' 110" role="img" aria-label="' + esc(L.a.name + ' ' + t.ha + '、' + L.b.name + ' ' + t.hb + '。重なり ' + t.from + '〜' + t.to) + '">' + g + '</svg>';
  }
  function p4Radar(rows, L) {
    var n = rows.length, W = 340, H = 300, cx = 170, cy = 156, R = 112;
    var pt = function (i, v) { var t = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(t) * R * v / 100, cy + Math.sin(t) * R * v / 100]; };
    var g = '';
    [25, 50, 75, 100].forEach(function (lv) { g += '<polygon class="grid' + (lv === 100 ? ' out' : '') + '" points="' + rows.map(function (_, i) { return pt(i, lv).map(function (z) { return z.toFixed(1); }).join(','); }).join(' ') + '"/>'; });
    rows.forEach(function (x, i) { var e = pt(i, 100), lb = pt(i, 121); g += '<line class="grid" x1="' + cx + '" y1="' + cy + '" x2="' + e[0].toFixed(1) + '" y2="' + e[1].toFixed(1) + '"/><text class="ax" x="' + lb[0].toFixed(1) + '" y="' + (lb[1] + (lb[1] < cy - 20 ? -4 : 2)).toFixed(1) + '" text-anchor="middle">' + esc(x.ja) + '<tspan class="av" x="' + lb[0].toFixed(1) + '" dy="15"><tspan class="a">' + x.a + '</tspan><tspan class="sep">・</tspan><tspan class="b">' + x.b + '</tspan></tspan></text>'; });
    ['a', 'b'].forEach(function (w) { var ps = rows.map(function (x, i) { return pt(i, x[w]); }); g += '<polygon class="pl ' + w + '" points="' + ps.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '"/>' + ps.map(function (p) { return p4Mark(w, p[0], p[1], 4); }).join(''); });
    return '<svg class="p4-radar" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(rows.map(function (x) { return x.ja + '　' + L.a.name + ' ' + x.a + '・' + L.b.name + ' ' + x.b; }).join('、')) + '">' + g + '</svg>';
  }
  // ---- 第52回：元素診断・邪眼診断の解析レポートと同じ部品で組む ----
  //   面＝.sec（夜の地・元素色の細い枠）／番号 → 「日本語 — English」の章題 → 説明 → 図 → ◆強み✓・◆弱み! の一覧 → 引用枠。
  //   図は解析レポートと同じ描き方：細いリング（太さ6・丸い端）、6px のバー（暗→元素色→明のグラデーション）、
  //   価値観は10色の軸名の多角形、星図の飾り（.r5-img）。二人の色は元素の色（あなた＝明るい色・相手＝相手の元素色）、
  //   三つ目の色に金（要点・いちばん近いもの）。同じ元素・近い色の二人は、相手を同じ系統で色みを変えた色に。
  var P5_PAL = { 炎: { p: '#c84a20', l: '#f0a878', d: '#7a2c10' }, 水: { p: '#2a7aaa', l: '#8fd0ec', d: '#123a52' }, 氷: { p: '#4a80c0', l: '#a8c8ec', d: '#20385a' },
    雷: { p: '#9040d0', l: '#d0a0f0', d: '#4a1c68' }, 風: { p: '#3a8a60', l: '#8fd8b0', d: '#1a4230' }, 岩: { p: '#a07830', l: '#e0c088', d: '#4a3712' }, 草: { p: '#4a8020', l: '#9cd070', d: '#22400e' } };
  var P5_ALT = { 炎: '#F58A8E', 水: '#8C9DF8', 風: '#7FD6D0', 雷: '#E89EE2', 草: '#DCE27C', 氷: '#B4B0F6', 岩: '#F0A774' };
  var P5_OK = '#7fbf6a', P5_NG = '#e0a860';
  var P5_KEY = { SD: '#c9a860', ST: '#8a5fc0', AC: '#5fb0a0', TR: '#d17a52', SE: '#5b8fd1', UN: '#7fbf6a', CO: '#d1a55b', PO: '#a85f5f', HE: '#c98abf', BE: '#e08ab0',
    E: '#e0805a', O: '#9a86e0', C: '#d4ad5a', A: '#5fb8a0', N: '#6aa4dc', AGY: '#e0805a', REL: '#5fb8a0', ROL: '#d4ad5a', REF: '#9a86e0', AUT: '#6aa4dc' };
  var P5_EJ = { pyro: '炎', hydro: '水', anemo: '風', electro: '雷', dendro: '草', cryo: '氷', geo: '岩' };
  var P5_WJ = { sword: '片手剣', claymore: '両手剣', polearm: '長柄武器', bow: '弓', catalyst: '法器' };
  function p5Rgb(h) { var c = parseInt(h.slice(1), 16); return [c >> 16, (c >> 8) & 255, c & 255]; }
  function p5Dist(x, y) { var a = p5Rgb(x), b = p5Rgb(y); return Math.sqrt(Math.pow(a[0] - b[0], 2) + Math.pow(a[1] - b[1], 2) + Math.pow(a[2] - b[2], 2)); }
  // 文字色の候補（どれも元素の色味のまま、明るさ・色相を少しずつ変えたもの）。二人の組み合わせごとに見分けやすい色を選ぶ
  var P5_TXT = { 炎: ['#f0a878', '#ff6458', '#ffc05a'], 水: ['#8fd0ec', '#5f9dff', '#4cc4f2'], 氷: ['#a8c8ec', '#a69cff', '#8fb2ff'], 雷: ['#d0a0f0', '#a874ff', '#f4a6e6'],
    風: ['#8fd8b0', '#45dccc', '#8fe67a'], 岩: ['#e0c088', '#f0883a', '#f4dc52'], 草: ['#9cd070', '#dcec64', '#5ccf82'] };
  function p5CieLab(hex) {
    var c = p5Rgb(hex).map(function (v) { v /= 255; return v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92; });
    var x = (c[0] * 0.4124 + c[1] * 0.3576 + c[2] * 0.1805) / 0.95047, y = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, z = (c[0] * 0.0193 + c[1] * 0.1192 + c[2] * 0.9505) / 1.08883;
    var f = function (t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; };
    return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
  }
  function p5DE(x, y) { var a = p5CieLab(x), b = p5CieLab(y); return Math.sqrt(Math.pow(a[0] - b[0], 2) + Math.pow(a[1] - b[1], 2) + Math.pow(a[2] - b[2], 2)); }
  // 二人の文字色：元の色を優先し、色差（CIE76）が足りないときだけ同じ元素の別候補へ。同じ元素は必ず別の候補
  function p5PickPair(ea, eb) {
    var ca = P5_TXT[ea] || P5_TXT['水'], cb = P5_TXT[eb] || P5_TXT['風'], best = null;
    ca.forEach(function (x, i) { cb.forEach(function (y, j) {
      if (ea === eb && i === j) return;
      var d = p5DE(x, y), sc = Math.min(d, 48) - (i ? 9 : 0) - (j ? 7 : 0);
      if (!best || sc > best.sc) best = { a: x, b: y, sc: sc, d: d };
    }); });
    return best;
  }
  function p5Pal(L) {
    var a = P5_PAL[L.a.element] || P5_PAL['水'], b = P5_PAL[L.b.element] || P5_PAL['風'], k = p5PickPair(L.a.element, L.b.element);
    var mk = function (base, l) { return l === base.l ? base : { l: l, p: p4Mix(l, 0, 0.32), d: p4Mix(l, 0, 0.7) }; };
    return { a: mk(a, k.a), b: mk(b, k.b), de: Math.round(k.d) };
  }
  function p5Char(n) {
    if (!P4_CH) p4CharColor(n);
    var r = (window.SeienCharacters || []).filter(function (x) { return x[0] === n; })[0];
    return r ? { el: P5_EJ[r[1]] || '', w: P5_WJ[r[2]] || '' } : { el: '', w: '' };
  }
  function p5Title(c, ja, en, col) { return '<h2 class="r5-title"' + (col ? ' style="color:' + col + '"' : '') + '>' + esc(ja) + (en ? '<span> — ' + esc(en) + '</span>' : '') + '</h2>'; }
  function p5Desc(t) { return t ? '<p class="r5-desc">' + p4Rich(t) + '</p>' : ''; }
  function p5Quote(t, col) { return t ? '<div class="r5-quote"' + (col ? ' style="border-color:' + col + '"' : '') + '>' + p4Rich(t) + '</div>' : ''; }
  function p5Eye(t) { return '<p class="r5-eye">' + esc(t) + '</p>'; }
  function p5Lab(t, col) { return '<p class="r5-lab" style="color:' + col + '">◆ ' + esc(t) + '</p>'; }
  function p5Note(t) { return t ? '<p class="r5-note">' + esc(t) + '</p>' : ''; }
  function p5Scale(hi, mid, lo) { return '<p class="r5-scale">数値は0〜100。<span class="h">60以上</span>＝' + hi + '、<span class="m">41〜59</span>＝' + mid + '、<span class="l">40以下</span>＝' + lo + 'として説明しています。</p>'; }
  function p5Sw(ok, title, desc, note, extra) {
    return '<div class="r5-sw"><span class="ic ' + (ok ? 'ok' : 'ng') + '">' + (ok ? '✓' : '!') + '</span><div><p class="t">' + esc(title) + '</p>' + (desc ? '<p class="d">' + p4Rich(desc) + '</p>' : '') + (extra || '') + (note ? '<p class="n">' + esc(note) + '</p>' : '') + '</div></div>';
  }
  // 解析レポートと同じリング（半径32・太さ6・丸い端・中央に数値）。いちばん近い層は金のグラデーション
  function p5Ring(v, col, label, top) {
    var r = 32, c = 2 * Math.PI * r, off = c * (1 - v / 100), id = 'p5r' + (++P4_ID);
    return '<div class="r5-ring' + (top ? ' top' : '') + '"><svg viewBox="0 0 76 76" aria-hidden="true">' + (top ? '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e6b8"/><stop offset=".55" stop-color="#d8b468"/><stop offset="1" stop-color="#a8823a"/></linearGradient></defs>' : '') +
      '<circle cx="38" cy="38" r="32" fill="none" stroke="#1c1830" stroke-width="6"/><circle cx="38" cy="38" r="32" fill="none" style="stroke:' + (top ? 'url(#' + id + ')' : col) + '" stroke-width="6" stroke-linecap="round" stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + off.toFixed(2) + '" transform="rotate(-90 38 38)"/>' +
      '<text x="38" y="43" text-anchor="middle" font-size="16" font-weight="700" font-family="sans-serif" style="fill:' + (top ? '#f0dca0' : col) + '">' + v + '%</text></svg><p class="lb">' + esc(label) + '</p>' + (top ? '<p class="r5tp">いちばん近い</p>' : '') + '</div>';
  }
  // 二人の値を、名前・6px のバー・数値の3列で（解析レポートの「国家との近さ」と同じ組み方）
  function p5Twin(x, L, o) {
    o = o || {};
    var row = function (w) { var v = x[w]; return '<p class="tw ' + w + '"><span class="nm">' + esc(p4Short(w === 'a' ? L.a.name : L.b.name, 5)) + '</span><span class="tk"><i style="width:' + Math.max(2, v) + '%"></i></span><b>' + v + '</b></p>'; };
    return '<div class="r5-bar' + (o.cls ? ' ' + o.cls : '') + '"><p class="top"><span class="lb"' + (o.col ? ' style="color:' + o.col + '"' : '') + '>' + esc(o.label || x.ja) + '</span>' + (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + (o.tag ? '<em class="r5g">' + esc(o.tag) + '</em>' : '') + '</p>' +
      row('a') + row('b') + (o.ends ? '<p class="ends"><span>' + esc(o.ends[0]) + '</span><span>' + esc(o.ends[1]) + '</span></p>' : '') + (o.note ? '<p class="nt">' + p4Rich(o.note) + '</p>' : '') + '</div>';
  }
  // 多角形（解析レポートの価値観レーダーと同じ：細い格子・軸名は軸ごとの色・その下に二人の値）
  function p5Radar(rows, L, size) {
    var n = rows.length, W = 320, H = size || 300, cx = 160, cy = H / 2, R = Math.min(96, H / 2 - 50);
    var pt = function (i, v) { var t = -Math.PI / 2 + i * 2 * Math.PI / n, k = Math.max(0.06, v / 100); return [cx + Math.cos(t) * R * k, cy + Math.sin(t) * R * k]; };
    var ring = function (f) { return rows.map(function (_, i) { var t = -Math.PI / 2 + i * 2 * Math.PI / n; return (cx + Math.cos(t) * R * f).toFixed(1) + ',' + (cy + Math.sin(t) * R * f).toFixed(1); }).join(' '); };
    var g = '<polygon points="' + ring(1) + '" fill="none" stroke="#2a2240" stroke-width="1"/><polygon points="' + ring(0.66) + '" fill="none" stroke="#2a2240" stroke-width=".6"/><polygon points="' + ring(0.33) + '" fill="none" stroke="#2a2240" stroke-width=".6"/>';
    rows.forEach(function (_, i) { var e = pt(i, 100); g += '<line x1="' + cx + '" y1="' + cy + '" x2="' + e[0].toFixed(1) + '" y2="' + e[1].toFixed(1) + '" stroke="#221c38" stroke-width=".6"/>'; });
    ['b', 'a'].forEach(function (w) { var ps = rows.map(function (x, i) { return pt(i, x[w]); }); g += '<polygon class="pl ' + w + '" points="' + ps.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '"/>' + ps.map(function (p) { return w === 'a' ? '<circle class="pd a" cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="2.8"/>' : '<rect class="pd b" x="' + (p[0] - 2.4).toFixed(1) + '" y="' + (p[1] - 2.4).toFixed(1) + '" width="4.8" height="4.8" transform="rotate(45 ' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + ')"/>'; }).join(''); });
    rows.forEach(function (x, i) {
      var t = -Math.PI / 2 + i * 2 * Math.PI / n, lx = cx + Math.cos(t) * (R + 26), ly = cy + Math.sin(t) * (R + 22), up = Math.sin(t) < -0.6;
      var anc = Math.cos(t) > 0.35 ? 'start' : Math.cos(t) < -0.35 ? 'end' : 'middle'; if (anc !== 'middle') lx = cx + Math.cos(t) * (R + 12);
      var y1 = up ? ly - 8 : ly + (Math.sin(t) > 0.6 ? 6 : -2);
      g += '<text x="' + lx.toFixed(1) + '" y="' + y1.toFixed(1) + '" text-anchor="' + anc + '" font-size="11" style="fill:' + (P5_KEY[x.key] || '#b6c4bc') + '">' + esc(x.ja) + '</text>' +
        '<text x="' + lx.toFixed(1) + '" y="' + (y1 + 13).toFixed(1) + '" text-anchor="' + anc + '" font-size="9.5"><tspan class="va"><tspan font-size="12">●</tspan>' + x.a + '</tspan><tspan fill="#5a4d75"> </tspan><tspan class="vb">◆' + x.b + '</tspan></text>';
    });
    return '<svg class="r5-radar" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(rows.map(function (x) { return x.ja + '　' + L.a.name + ' ' + x.a + '・' + L.b.name + ' ' + x.b; }).join('、')) + '">' + g + '</svg>';
  }
  // 第58回：二人の値を並べるコンパクトな表（●=あなた・◆=相手。差10以内は近い）
  function p5Table(rows, L, subOf) {
    return '<table class="r5-tbl"><thead><tr><th>項目</th><th class="a">●' + esc(p4Short(L.a.name, 4)) + '</th><th class="b">◆' + esc(p4Short(L.b.name, 4)) + '</th><th>差</th></tr></thead><tbody>' +
      rows.map(function (x) { var g = x.gap != null ? x.gap : Math.abs(x.a - x.b); return '<tr class="' + (g <= 10 ? 'near' : 'far') + '"><td><b>' + esc(x.ja) + '</b>' + (subOf && subOf(x) ? '<small>' + esc(subOf(x)) + '</small>' : '') + '</td><td class="a">' + x.a + '</td><td class="b">' + x.b + '</td><td class="g">' + g + '</td></tr>'; }).join('') + '</tbody></table>';
  }
  function p5Img(inner, cap, glow, cls) {
    return '<div class="r5-img' + (cls ? ' ' + cls : '') + '" style="background:radial-gradient(ellipse at 50% 45%,' + glow + '90,#050408 75%)"><svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + inner +
      '<text x="320" y="335" text-anchor="middle" font-family="serif" font-size="11" letter-spacing="4" fill="#c9a860" opacity=".8">' + esc(cap) + '</text></svg></div>';
  }
  // 01 の星図：二つの円の重なりが総合の近さ（重なりが大きいほど近い）
  function p5Resonance(total, P) {
    var d = Math.round(30 + (100 - total) * 2.2), ax = 320 - d, bx = 320 + d, id = 'p5g' + (++P4_ID);
    var circ = function (x, c) { return '<circle cx="' + x + '" cy="170" r="118" fill="none" stroke="' + c + '" stroke-width="1.2" opacity=".85"/><circle cx="' + x + '" cy="170" r="84" fill="none" stroke="' + c + '" stroke-width=".7" opacity=".5"/><circle cx="' + x + '" cy="170" r="4" fill="' + c + '"/>'; };
    return '<defs><radialGradient id="' + id + '"><stop offset="0" stop-color="#f0dca0" stop-opacity=".75"/><stop offset="1" stop-color="#f0dca0" stop-opacity="0"/></radialGradient></defs>' +
      circ(ax, P.a.l) + circ(bx, P.b.l) + '<circle cx="320" cy="170" r="40" fill="url(#' + id + ')"/><circle cx="320" cy="170" r="5" fill="#f4e6c0"/><circle cx="320" cy="170" r="22" fill="none" stroke="#c0a860" stroke-width="1"/>';
  }
  function p5Constellation(P, cc, lb) {
    var id = 'p5c' + (++P4_ID), t = '';
    if (lb) {
      var tx = function (x, y, s, col, an) { return s ? '<text x="' + x + '" y="' + y + '" text-anchor="' + (an || 'middle') + '" font-size="20" font-weight="700" style="fill:' + col + '">' + esc(s) + '</text>' : ''; }, sl = lb.s || [];
      t = tx(170, 74, p4Short(lb.a || '', 6), P.a.l) + tx(470, 74, p4Short(lb.b || '', 6), P.b.l) + tx(320, 222, lb.c || '', cc) +
        tx(214, 294, sl[0] || '', '#c9bfe0') + tx(430, 300, sl[1] || '', '#e0c890') + tx(320, 112, sl[2] || '', '#c9bfe0');
    }
    return '<defs><radialGradient id="' + id + '"><stop offset="0" stop-color="' + cc + '" stop-opacity=".9"/><stop offset="1" stop-color="' + cc + '" stop-opacity="0"/></radialGradient></defs>' +
      '<g stroke="#c0a860" stroke-width=".8" opacity=".5"><line x1="320" y1="170" x2="170" y2="104"/><line x1="320" y1="170" x2="470" y2="104"/><line x1="320" y1="170" x2="214" y2="262"/><line x1="320" y1="170" x2="430" y2="268"/></g>' +
      '<circle cx="320" cy="170" r="36" fill="url(#' + id + ')"/><circle cx="320" cy="170" r="7" fill="' + cc + '"/>' +
      '<circle cx="170" cy="104" r="17" fill="none" stroke="' + P.a.l + '" stroke-width="1.4"/><circle cx="170" cy="104" r="4.5" fill="' + P.a.l + '"/>' +
      '<circle cx="470" cy="104" r="17" fill="none" stroke="' + P.b.l + '" stroke-width="1.4"/><circle cx="470" cy="104" r="4.5" fill="' + P.b.l + '"/>' +
      '<circle cx="214" cy="262" r="11" fill="none" stroke="#5a4d75" stroke-width="1.2"/><circle cx="214" cy="262" r="3.5" fill="#5a4d75"/><circle cx="430" cy="268" r="10" fill="none" stroke="#c0a860" stroke-width="1.2" opacity=".7"/><circle cx="430" cy="268" r="3.5" fill="#c0a860"/>' + t;
  }
  // 総括の色帯（解析レポートの総括と同じ：4px の縦帯・英字のタグ・見出し・本文）
  function p5Ov(col, tag, title, body) { return '<div class="r5-ov"><span class="bd" style="background:' + col + '"></span><div><p class="r5t" style="color:' + col + '">' + esc(tag) + (title ? '<span>' + esc(title) + '</span>' : '') + '</p><p class="tx">' + p4Rich(body) + '</p></div></div>'; }
  function p5Card(name, right, tags, body, cls) {
    return '<div class="r5-card' + (cls ? ' ' + cls : '') + '"><p class="top"><b style="color:' + p4CharColor(name) + '">' + esc(name) + '</b>' + (right ? '<span class="rt">' + right + '</span>' : '') + '</p>' + (tags && tags.length ? '<p class="tags">' + tags.join('') + '</p>' : '') + (body ? '<p class="bd">' + body + '</p>' : '') + '</div>';
  }
  function p5Tag(t, col) { return '<span' + (col ? ' style="color:' + col + ';border-color:' + col + '55"' : '') + '>' + esc(t) + '</span>'; }
  function p5CharTags(n) { var c = p5Char(n); return [c.el ? p5Tag(c.el, P5_PAL[c.el] && P5_PAL[c.el].l) : '', c.w ? p5Tag(c.w) : ''].filter(Boolean); }
  function p4Body(c, R, L, o) {
    var v = c.v, A = L.a.name, B = L.b.name, P = o.pal, h = '', nmA = esc(p4Short(A, 8)), nmB = esc(p4Short(B, 8));
    var GT = '#e0c890';
    switch (c.id) {
      case 'result': {
        var pa = c.people.a, pb = c.people.b, cols = [P.a.l, P.b.l];
        h += p5Title(c, '二人の相性', 'Pair Report', P.a.l) +
          '<div class="r5-p2top">' + p5Img(p5Resonance(c.total, P), '', P.a.d, 'mini') + (PAIR_TOTAL_SHOWN ? '<p class="r5-big"><b>' + c.total + '<small>%</small></b><span>' + esc(c.sub) + '</span></p>' : '') + '</div>' +
          '<p class="r5-who"><span class="a">' + nmA + '<small>' + esc(pa.type || '') + '</small></span><i>×</i><span class="b">' + nmB + '<small>' + esc(pb.type || '') + '</small></span></p>';
        // 第58回：79% → 共通点・最大差（早見表）→ 3つの層の順
        if (v.quick && v.quick.length) h += p5Desc(v.lead2) +
          '<dl class="r5-quick">' + v.quick.map(function (x) { return '<div class="' + (x.far ? 'far' : '') + '"><dt>' + esc(x.k) + '</dt><dd><b>' + esc(x.v) + '</b>' + (x.n ? '<small>' + esc(x.n) + '</small>' : '') + '</dd></div>'; }).join('') + '</dl>';
        h += '<p class="r5-sub" style="color:' + P.a.l + '">三つの層の近さ</p>' +
          '<div class="r5-rings">' + c.cats.map(function (k, i) { return p5Ring(k.v, k.top ? '' : cols[i % 2], k.ja, k.top); }).join('') + '</div>' + p5Quote(c.tagline, P.a.p) + (PAIR_TOTAL_SHOWN ? p5Note(v.disc) : '');
        return h;
      }
      case 'mesh': {
        h += p5Title(c, 'どんな二人？', '', P.a.l) + (v.duo ? '<div class="r5-duo"><div class="a">' + p4Crest(v.duo.a.element, 'md') + '<b>' + esc(v.duo.a.type || '') + '</b><span>' + nmA + '</span></div><i>×</i><div class="b">' + p4Crest(v.duo.b.element, 'md') + '<b>' + esc(v.duo.b.type || '') + '</b><span>' + nmB + '</span></div></div>' : '') + (v.pairName ? '<p class="r5-pair">' + esc(v.pairName) + '</p>' : '') + p5Quote(v.lead, P.a.p);
        var mc = { base: '#5cc4b0', role: '#dcae5a', dir: '#b48ad8' }, mt = { base: 'BASE', role: 'ROLE', dir: 'DIRECTION' };
        if (v.mesh && v.mesh.length) h += '<div class="r5-ovbox">' + v.mesh.map(function (x) { return p5Ov(mc[x.k] || '#9a86e0', mt[x.k] || 'MORE', x.t, x.d); }).join('') + '</div>';
        if (v.strong.length) h += p5Lab('強み', P5_OK) + v.strong.map(function (x) { return p5Sw(true, x.t, x.d, x.note); }).join('');
        if (v.frictions.length) h += p5Lab('ズレやすいところ', P5_NG) + v.frictions.map(function (x) { return p5Sw(false, x.t, x.d, x.note, '<p class="tip"><span>戻り方</span>' + p4Rich(x.tip) + '</p>'); }).join('');
        if (v.roles.a.length || v.roles.b.length) h += '<p class="r5-sub" style="color:' + P.a.l + '">役割分担</p><div class="r5-roles">' + ['a', 'b'].map(function (w) { return '<div class="r5c ' + w + '"><p class="nm">' + (w === 'a' ? nmA : nmB) + '</p><ul>' + v.roles[w].map(function (x) { return '<li>' + esc(x.t) + '</li>'; }).join('') + '</ul></div>'; }).join('') + '</div>';
        h += p5Note(v.read);
        return h;
      }
      case 'values': {
        h += p5Title(c, '大切にしていること', 'Ten Basic Values', GT) + p5Desc('二人が何を大切にして選ぶかを、10の価値の重みで重ねています。二つの形が重なっている価値ほど、判断の基準が近い価値です。') +
          '<p class="r5-stat"><b>' + v.n + '</b><span>／10項目が近い</span><small>差が10点以内 ・ 価値観の近さ ' + v.score + '%</small></p>' +
          '<div class="r5-fig">' + p5Radar([].concat.apply([], v.groups.map(function (g) { return g.rows; })).sort(function (a, b) { return 'SD ST HE AC PO SE CO TR BE UN'.indexOf(a.key) - 'SD ST HE AC PO SE CO TR BE UN'.indexOf(b.key); }), L, 310) + '</div>' + p5Legend(L);
        // 第58回：上位の共通点＋10項目の数値表（差が大きい項目の解説は次のページ）
        var allV = [].concat.apply([], v.groups.map(function (g) { return g.rows; }));
        var topN = allV.filter(function (x) { return x.near; }).sort(function (a, b) { return (b.a + b.b) - (a.a + a.b); }).slice(0, 3);
        if (topN.length) h += p5Lab('二人とも重視している価値観', P5_OK) + '<div class="r5-chipsv">' + topN.map(function (x) { return '<span><b>' + esc(x.ja) + '</b><i class="a">' + x.a + '</i><i class="b">' + x.b + '</i></span>'; }).join('') + '</div>';
        h += p5Table(allV.slice().sort(function (a, b) { return (a.near === b.near ? 0 : a.near ? -1 : 1) || a.gap - b.gap; }), L, function (x) { return x.mean; });
        h += (v.texts || []).map(function (t, i) { return i === 0 ? p5Quote(t, '#c9a860') : p5Desc(t); }).join('');
        return h;
      }
      case 'valuesfar':
        h += p5Title(c, '価値観の違い', 'Value Gap', GT) + p5Desc('差が10点を超えた価値観です。違いがどちら側に出ているかを見ると、遊び方を選ぶときの動機の違いが分かります。') + p5Legend(L) +
          '<div class="r5-bars">' + v.rows.map(function (x) { return p5Twin(x, L, { col: P5_KEY[x.key], sub: x.mean, tag: '差 ' + x.gap }); }).join('') + '</div>' +
          (v.texts || []).map(function (t, i) { return i === (v.texts.length - 1) ? p5Quote(t, '#c9a860') : p5Desc(t); }).join('') + p5Note(v.basis);
        return h;
      case 'bigfive':
        h += p5Title(c, '気質のデータ', 'Big Five 5因子', P.a.l) + p5Desc('Big Five は、性格を5つの基本的な側面から測る、心理学でもっとも広く使われている枠組みです。二人の形が重なる因子ほど、反応の仕方が似ています。') +
          '<div class="r5-fig">' + p5Radar(v.rows, L, 290) + '</div>' + p5Legend(L) +
          '<div class="r5-bars">' + v.rows.map(function (x) { return p5Twin(x, L, { col: P5_KEY[x.key], sub: x.mean, tag: x.gap >= 15 ? '差 ' + x.gap : '' }); }).join('') + '</div>' +
          (v.texts || []).map(function (t, i) { return i === 0 ? p5Quote(t, P.a.p) : p5Desc(t); }).join('') + p5Scale('その傾向がはっきり出ている', 'どちらにも偏らない', '反対側の傾向が出ている') + p5Note(v.note) + p5Note(v.basis) +
          '<p class="r5-ver">診断日　' + esc(A) + ' ' + esc(dateJa(c.dates.a)) + '・' + esc(B) + ' ' + esc(dateJa(c.dates.b)) + '<br>版　' + esc(c.version.diagnosis) + ' / ' + esc(c.version.scoring) + ' / ' + esc(R.calcVersion) + '</p>';
        return h;
      case 'style': {
        var near = v.rows.filter(function (x) { return x.near; }), far = v.rows.filter(function (x) { return !x.near; });
        h += p5Title(c, '行動スタイル', 'STYLE', P.a.l) + p5Desc('行動スタイルは、人や物事に向き合うときの「動き方」を5つの軸で表したものです。') +
          '<div class="r5-lead" style="border-color:' + P.b.l + '">' + (v.texts || []).map(function (t) { return '<p>' + p4Rich(t) + '</p>'; }).join('') + '</div>' + p5Legend(L) +
          '<div class="r5-bars">' + near.concat(far).map(function (x) { return p5Twin(x, L, { col: P5_KEY[x.key], sub: x.mean, tag: x.near ? '' : '差 ' + Math.abs(x.a - x.b), ends: x.ends }); }).join('') + '</div>' +
          p5Scale('強く出ている', '場面によって使い分けている', '控えめ') + p5Note(v.basis);
        return h;
      }
      case 'commit':
        h += p5Title(c, '心地よい距離感', '', P.a.l);
        // 第58回：結論（一緒に決めたい・任せてもよさそう・聞いてみたい）を先に、比較は表で
        if (v.lists && v.lists.length) h += '<div class="r5-lists">' + v.lists.map(function (x) { return '<div class="ls ' + x.k + '"><p class="t">' + esc(x.t) + '</p><ul>' + x.items.map(function (t) { return '<li>' + p4Rich(t) + '</li>'; }).join('') + '</ul></div>'; }).join('') + '</div>';
        var cmRows = [].concat.apply([], (v.blocks || []).map(function (bk) { return bk.rows; }));
        if (cmRows.length) h += '<p class="r5-sub" style="color:' + P.a.l + '">根拠にした6つの値</p>' + p5Table(cmRows, L, function (x) { return x.cat; });
        (v.blocks || []).forEach(function (bk) { h += p5Desc(bk.text); });
        h += p5Note(v.read);
        return h;
      case 'partner':
        h += p5Title(c, '相手はどんな人？', '', P.b.l) +
          '<div class="r5-person">' + p4Crest(v.element, 'md') + '<p><b style="color:' + P.b.l + '">' + esc(v.name) + '</b><span>' + esc(v.type) + '</span></p></div>' + p5Quote(v.head, P.b.p) + p5Legend(L) +
          '<div class="r5-bars">' + (v.bars || []).map(function (x) { return p5Twin(x, L, { col: P5_KEY[x.key], label: x.ja, sub: x.cat + '・' + (x.mean || '') }); }).join('') + '</div>' +
          (v.texts || []).map(p5Desc).join('') + p5Note(v.read);
        return h;
      case 'foryou':
        h += p5Title(c, 'あなたにとっての相手', '', P.b.l) + p5Quote(v.head, P.b.p);
        (v.blocks || []).forEach(function (bk) {
          var ok = bk.k === 'good';
          h += p5Lab(bk.lab, ok ? P5_OK : P5_NG) + '<p class="r5-sub" style="color:' + (ok ? P.b.l : '#e8b0a0') + '">' + esc(bk.t) + '</p>' + p5Desc(bk.d) + p5Legend(L) +
            '<div class="r5-bars">' + bk.rows.map(function (x) { return p5Twin(x, L, { col: P5_KEY[x.key], sub: x.cat, tag: x.gap >= 15 ? '差 ' + x.gap : '', ends: x.ends, cls: 'sm' }); }).join('') + '</div>';
        });
        if (v.pivot) h += '<div class="r5-pivot"><p class="k">あなたにとっての分かれ目</p><p class="v">' + esc(v.pivot) + '</p>' + (v.pivotNote ? '<p class="n">' + esc(v.pivotNote) + '</p>' : '') + '</div>';
        return h;
      case 'multi': {
        var MI = { explore: '<circle cx="12" cy="12" r="8"/><path d="M15 9l-2 4-4 2 2-4z"/>', photo: '<rect x="4" y="7" width="16" height="11" rx="2"/><circle cx="12" cy="12.5" r="3.2"/><path d="M9 7l1.5-2h3L15 7"/>', map: '<path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2z"/><path d="M9 4v14M15 6v14"/>', peak: '<path d="M3 19l6-10 4 6 2-3 6 7z"/>', loop: '<path d="M5 12a7 7 0 0 1 12-5l2 2M19 12a7 7 0 0 1-12 5l-2-2"/><path d="M19 5v4h-4M5 19v-4h4"/>', voice: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>' };
        // 適性は二人の元素診断だけから3段階（高い／まあまあ／工夫しだい）
        h += p5Title(c, '二人のマルチ適性', '', P.a.l) + p5Desc(v.read) +
          '<div class="r5-multi">' + v.rows.map(function (x) { var n = x.s === 'high' ? 3 : x.s === 'mid' ? 2 : 1; return '<div class="mr ' + x.s + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + (MI[x.ic] || MI.explore) + '</svg><div><p class="t"><span>' + esc(x.t) + '</span><em><i class="lv" aria-hidden="true">' + [1, 2, 3].map(function (k) { return '<b' + (k <= n ? ' class="on"' : '') + '></b>'; }).join('') + '</i>' + esc(x.lv || '') + '</em></p><p class="d">' + p4Rich(x.d) + '</p>' + (x.n ? '<p class="n">' + esc(x.n) + '</p>' : '') + '</div></div>'; }).join('') + '</div>';
        return h;
      }
      case 'feel':
        h += p5Title(c, '二人で過ごすと', 'Together', P.a.l) + p5Quote(v.head, P.a.p) + p5Legend(L) +
          '<div class="r5-bars">' + v.rows.map(function (x) { return p5Twin(x, L, { col: P5_KEY[x.key], label: x.label, sub: x.ja, tag: '差 ' + x.gap }); }).join('') +
          (v.common ? p5Twin(v.common, L, { col: P5_KEY[v.common.key], label: v.common.label, sub: v.common.ja, tag: '共通' }) : '') + '</div>' +
          (v.texts ? v.texts.map(p5Desc).join('') : p5Desc(v.body) + p5Desc(v.buyer));
        return h;
      case 'mirror': {
        h += p5Title(c, '二人に共通するキャラクター', '', P.a.l);
        if (!c.ok) return h + p5Desc('片方、または二人の照合結果がないため、比べていません。');
        h += p5Desc(v.pool + '。各自の診断結果と、キャラクターの傾向の近さで順位を出しています。');
        var ma = R.chapters.filter(function (z) { return z.id === 'mirrorall'; })[0], rk = function (w, nm) { var l = ma && ma.v && (w === 'a' ? ma.v.colA : ma.v.colB) || []; for (var i = 0; i < l.length; i++) if (l[i].name === nm) return l[i].rank || i + 1; return null; };
        var cn = v.common ? v.common.name : (v.own && v.own[0] && v.own[0].name);
        h += p5Img(p5Constellation(P, cn ? p4CharColor(cn) : '#c0a860', { a: A, b: B, c: cn, s: v.starLabels }), '', P.a.d);
        if (v.common) {
          h += p5Card(v.common.name, '<i class="a">' + nmA + 'の' + (rk('a', v.common.name) || '―') + '位</i><i class="b">' + nmB + 'の' + (rk('b', v.common.name) || '―') + '位</i>', p5CharTags(v.common.name).concat([p5Tag('二人の共通候補', '#c9a860')]), '', 'hero');
        }
        if (v.char && v.char.rows && v.char.rows.length) {
          h += p5Lab(v.char.name + 'と重なるところ', P5_OK) + v.char.rows.map(function (x) { return p5Sw(true, '〈' + x.cat + '〉' + x.ja, x.phrase, A + ' ' + x.a + '・' + B + ' ' + x.b + '。' + v.char.name + 'も同じ側'); }).join('');
        } else if (v.own && v.own.length) {
          h += v.own.map(function (x) { return p5Card(x.name, '<i class="' + x.w + '">' + (x.w === 'a' ? nmA : nmB) + 'の一位</i>', p5CharTags(x.name), esc(x.phrase || '')); }).join('');
        }
        if (v.meaning) h += v.meaning.map(p5Desc).join('');
        if (v.sum) h += p5Quote(v.sum, p4CharColor(cn || ''));
        if (!v.meaning) h += p5Desc(v.body);
        h += p5Note(v.read);
        return h;
      }
      case 'mirrorall': {
        h += p5Title(c, 'それぞれに近いキャラクター', '', P.a.l);
        if (!c.ok) return h;
        var hl = v.highlight || [], both = {}; (v.both || []).forEach(function (n) { both[n] = 2; });
        var col = function (list, w) { return '<div class="cl ' + w + '"><p class="cap">' + (w === 'a' ? nmA + '（あなた）' : nmB + 'さん') + 'の順</p><ol>' + list.map(function (x) { return '<li class="' + (both[x.name] === 2 ? 'co' : '') + (hl.indexOf(x.name) >= 0 ? ' hl' : '') + '"><span class="rk">' + x.rank + '</span><b style="color:' + p4CharColor(x.name) + '">' + esc(x.name) + '</b>' + (both[x.name] === 2 ? '<em>共通</em>' : '') + '</li>'; }).join('') + '</ol></div>'; };
        h += p5Desc(v.lead + '。') + '<div class="r5-rank">' + col(v.colA, 'a') + col(v.colB, 'b') + '</div>';
        if (v.split && v.split.rows.length) h += '<p class="r5-sub" style="color:' + P.a.l + '">一位を分ける軸</p>' + p5Legend(L) + '<div class="r5-bars">' + v.split.rows.map(function (x) { return p5Twin(x, L, { col: P5_KEY[x.key], sub: x.cat }); }).join('') + '</div>';
        h += (v.splitText ? v.splitText.map(function (t, i) { return i === v.splitText.length - 1 && v.splitText.length > 1 ? p5Quote(t, P.a.p) : p5Desc(t); }).join('') : v.body.map(p5Desc).join('') + p5Quote(v.close, P.a.p)) +
          p5Note(v.rule + (v.version ? '（' + v.version + '）' : ''));
        return h;
      }
      case 'attrs':
        h += p5Title(c, '属性で見る二人', 'Element · Weapon · Nation', P.a.l) + p5Desc('元素・武器種・国家は、ETI の診断結果の属性です。総合相性には加点していません。') +
          '<div class="r5-attrs">' + v.rows.map(function (x) { return '<div class="ar' + (x.same ? ' same' : '') + '"><p class="k">' + esc(x.ja) + (x.same ? '<em>同じ</em>' : '') + '</p><div class="vs"><p class="a"><b>' + esc(x.a) + '</b><span>' + esc(x.sa) + '</span></p><p class="b"><b>' + esc(x.b) + '</b><span>' + esc(x.sb) + '</span></p></div></div>'; }).join('') + '</div>' +
          (v.lines ? '<div class="r5-ovbox">' + v.lines.map(function (t, i) { return p5Ov(i ? P.b.l : P.a.l, '', i ? B + 'さん' : A + 'さん', t); }).join('') + '</div>' : p5Desc(v.close || v.read || ''));
        return h;
      case 'travelers':
        h += p5Title(c, '二人の旅人像', 'Travelers', P.a.l) +
          '<div class="r5-duo"><div class="a">' + p4Crest(v.a.element, 'md') + '<b>' + esc(v.a.type || '') + '</b><span>' + nmA + '</span></div><i>×</i><div class="b">' + p4Crest(v.b.element, 'md') + '<b>' + esc(v.b.type || '') + '</b><span>' + nmB + '</span></div></div>' +
          p5Eye('WHAT SETS THEM APART') + '<p class="r5-sub" style="color:' + P.a.l + '">それぞれが相手より高い気質</p>' + p5Legend(L) +
          '<div class="r5-bars">' + v.portrait.rows.map(function (x) { return p5Twin(x, L, { col: P5_KEY[x.key], sub: x.cat, ends: x.ends }); }).join('') + '</div>' + p5Desc(v.portrait.data) + p5Quote(v.portrait.sum, P.a.p);
        return h;
      case 'together':
        h += p5Title(c, '一緒に遊べる条件', '', P.a.l);
        if (v.time) h += '<p class="r5-time"><b>' + esc(v.time.from) + '<i>—</i>' + esc(v.time.to) + '</b><span>公開している活動時間の重なり（' + v.time.minutes + '分）</span></p>' + p4Hours(v.time, L) +
          '<p class="r5-legend"><span class="a"><i></i>' + esc(p4Short(A, 6)) + '<small>' + esc(v.time.ha) + '</small></span><span class="b"><i></i>' + esc(p4Short(B, 6)) + '<small>' + esc(v.time.hb) + '</small></span></p>';
        else h += p5Quote(v.head, P.a.p);
        if (v.likes.length) h += '<p class="r5-sub" style="color:' + P.a.l + '">二人とも好き</p><p class="r5-chips">' + v.likes.map(function (l) { var ic = C.likeIcon(l); return '<span>' + (ic ? lg(ic) : '') + esc(l) + '</span>'; }).join('') + '</p>';
        if (v.oshi.length) h += '<p class="r5-kv"><span>二人の好きなキャラ</span>' + esc(v.oshi.join('・')) + '</p>';
        if (v.wishA && v.wishA.length) h += '<p class="r5-kv"><span>' + esc(A) + 'さんが探している人</span>' + esc(v.wishA.join('・')) + '</p>';
        var wb = v.wishB2 || v.wish; if (wb && wb.length) h += '<p class="r5-kv"><span>' + esc(B) + 'さんが探している人</span>' + esc(wb.join('・')) + '</p>';
        if (v.vc) h += '<p class="r5-kv"><span>通話の希望</span>' + esc(p4Short(A, 6) + '：' + v.vc.a + '・' + p4Short(B, 6) + '：' + v.vc.b) + '</p>';
        if (v.unknown.length) h += '<p class="r5-kv"><span>' + esc(v.unknown.join('・')) + '</span>記載なし</p>';
        h += p5Desc(v.body) + p5Note(v.note);
        return h;
      case 'map': {
        var S = 210, x0 = 55, y0 = 40, sx = function (val) { return x0 + 16 + (S - 32) * val / 100; }, sy = function (val) { return y0 + 30 + (S - 60) * (100 - val) / 100; };
        var g = '<rect x="' + x0 + '" y="' + y0 + '" width="' + S + '" height="' + S + '" fill="none" stroke="#c0a860" stroke-width=".7" opacity=".5"/>' +
          '<line x1="' + (x0 - 6) + '" y1="' + (y0 + S / 2) + '" x2="' + (x0 + S + 6) + '" y2="' + (y0 + S / 2) + '" stroke="#c0a860" stroke-width=".6" opacity=".45"/><line x1="' + (x0 + S / 2) + '" y1="' + (y0 - 6) + '" x2="' + (x0 + S / 2) + '" y2="' + (y0 + S + 6) + '" stroke="#c0a860" stroke-width=".6" opacity=".45"/>' +
          '<circle cx="' + (x0 + S / 2) + '" cy="' + (y0 + S / 2) + '" r="60" fill="none" stroke="#c0a860" stroke-width=".4" opacity=".25"/>' +
          '<text class="ql" x="' + (x0 + 7) + '" y="' + (y0 + 15) + '">' + esc(v.quads[0]) + '</text><text class="ql" x="' + (x0 + S - 7) + '" y="' + (y0 + 15) + '" text-anchor="end">' + esc(v.quads[1]) + '</text>' +
          '<text class="ql" x="' + (x0 + 7) + '" y="' + (y0 + S - 8) + '">' + esc(v.quads[2]) + '</text><text class="ql" x="' + (x0 + S - 7) + '" y="' + (y0 + S - 8) + '" text-anchor="end">' + esc(v.quads[3]) + '</text>' +
          '<text class="al" x="' + (x0 + S / 2) + '" y="' + (y0 - 13) + '" text-anchor="middle">' + esc(v.axes.y.hi) + '</text><text class="al" x="' + (x0 + S / 2) + '" y="' + (y0 + S + 22) + '" text-anchor="middle">' + esc(v.axes.y.lo) + '</text>' +
          '<text class="al" x="' + (x0 - 9) + '" y="' + (y0 + S / 2 + 4) + '" text-anchor="end">' + esc(v.axes.x.lo) + '</text><text class="al" x="' + (x0 + S + 9) + '" y="' + (y0 + S / 2 + 4) + '" text-anchor="start">' + esc(v.axes.x.hi) + '</text>';
        var ax1 = sx(v.a.x), ay1 = sy(v.a.y), bx1 = sx(v.b.x), by1 = sy(v.b.y), id = 'p5m' + (++P4_ID);
        var node = function (w, x, y, cl) { return '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="20" fill="url(#' + id + w + ')"/><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="11" fill="none" stroke="' + cl + '" stroke-width="1.4"/><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4" fill="' + cl + '"/>'; };
        var lab = function (w, x, y, ox, oy) { var nm = esc(p4Short(w === 'a' ? A : B, 6)), dx = x - ox, dy = y - oy, tx, ty, an;
          if (Math.abs(dx) >= 34 || Math.abs(dy) >= 30) { var left = Math.abs(dx) >= 34 ? dx < 0 : x > x0 + S / 2; var lw = p4Short(w === 'a' ? A : B, 6).length * 10; if (left && x - 17 - lw < 4) left = false; else if (!left && x + 17 + lw > 316) left = true; tx = x + (left ? -17 : 17); ty = y + 4.5; an = left ? 'end' : 'start'; if (Math.abs(dx) < 34 && Math.abs(dy) < 30) ty += dy < 0 ? -6 : 6; }
          else { var up = dy < 0 || (dy === 0 && w === 'a'); tx = x; ty = up ? y - 24 : y + 32; an = 'middle'; }
          return '<text class="dn ' + w + '" x="' + tx.toFixed(1) + '" y="' + ty.toFixed(1) + '" text-anchor="' + an + '">' + nm + '</text>'; };
        g = '<defs><radialGradient id="' + id + 'a"><stop offset="0" stop-color="' + P.a.l + '" stop-opacity=".45"/><stop offset="1" stop-color="' + P.a.l + '" stop-opacity="0"/></radialGradient><radialGradient id="' + id + 'b"><stop offset="0" stop-color="' + P.b.l + '" stop-opacity=".45"/><stop offset="1" stop-color="' + P.b.l + '" stop-opacity="0"/></radialGradient></defs>' + g +
          '<line x1="' + ax1.toFixed(1) + '" y1="' + ay1.toFixed(1) + '" x2="' + bx1.toFixed(1) + '" y2="' + by1.toFixed(1) + '" stroke="#e8d8a0" stroke-width="1" opacity=".55"/>' + node('a', ax1, ay1, P.a.l) + node('b', bx1, by1, P.b.l) + lab('a', ax1, ay1, bx1, by1) + lab('b', bx1, by1, ax1, ay1);
        h += p5Title(c, '二人の関係マップ', '', P.a.l) + p5Desc('横は主導性（行き先や作戦を自分から出す度合い）、縦は熟考（動く前に考える度合い）。二人の位置と、進め方の違いの大きさを見ます。') +
          '<div class="r5-img sq" style="background:radial-gradient(ellipse at 50% 45%,' + P.a.d + '90,#050408 78%)"><svg viewBox="0 0 320 300" role="img" aria-label="' + esc('横：' + v.axes.x.ja + '、縦：' + v.axes.y.ja + '。' + A + '（' + v.a.x + '、' + v.a.y + '）「' + v.a.q + '」、' + B + '（' + v.b.x + '、' + v.b.y + '）「' + v.b.q + '」') + '">' + g +
          '</svg></div>' +
          '<div class="r5-pos"><div class="a"><p class="cap">' + nmA + 'の位置</p><p class="q">' + esc(v.a.q) + '</p><p class="n">主導性 ' + v.a.x + '・熟考 ' + v.a.y + '</p></div><div class="b"><p class="cap">' + nmB + 'の位置</p><p class="q">' + esc(v.b.q) + '</p><p class="n">主導性 ' + v.b.x + '・熟考 ' + v.b.y + '</p></div></div>' +
          '<div class="r5-dist"><p class="top"><span>' + esc(v.distLabel || '二人の距離') + '</span><b>' + esc(v.gap) + '<small>（' + v.dist + '）</small></b></p><p class="tk"><i style="width:' + (v.fill != null ? v.fill : Math.min(100, Math.round(v.dist / 1.2))) + '%"></i><em class="t1"></em><em class="t2"></em><u style="left:' + (v.fill != null ? v.fill : Math.min(100, Math.round(v.dist / 1.2))) + '%">' + v.dist + '</u></p><p class="r5sc3"><span>小さめ</span><span class="m">20</span><span>中くらい</span><span class="m">40</span><span>大きめ</span></p></div>' +
          v.texts.map(p5Desc).join('') + p5Quote(v.concl, P.a.p) + p5Note(v.distNote || '距離は二人の点の離れ具合です。');
        return h;
      }
      case 'action': {
        var oc = ['#5cc4b0', '#b48ad8', '#dcae5a'], ot = ['', '', ''];
        h += p5Title(c, 'あなたと相手の総合相性', '', P.a.l) + (PAIR_TOTAL_SHOWN && v.total != null ? '<p class="r5-big sm"><b>' + v.total + '<small>%</small></b><span>' + esc((v.cats || []).map(function (k) { return k.ja + ' ' + k.v + '%'; }).join('・')) + '</span></p>' : '');
        if (v.key) h += '<div class="r5-key"><p class="k">' + esc(v.key.k) + '</p><p class="t">' + esc(v.key.t) + '</p><p class="d">' + p4Rich(v.key.d) + '</p></div>';
        if (v.chips && v.chips.length) h += '<div class="r5-stats">' + v.chips.map(function (x) { return '<div class="' + (x.far ? 'far' : '') + '"><span>' + esc(x.label) + '</span><b>' + esc(x.ja) + '</b><p>' + (x.mins ? x.mins + '分' : '<i class="a">' + x.a + '</i><i class="b">' + x.b + '</i>') + '</p></div>'; }).join('') + '</div>';
        h += '<div class="r5-ovbox">' + v.reads.map(function (x, i) { return p5Ov(oc[i % 3], ot[i % 3], x.label, x.text); }).join('') +
          '<p class="r5-synth" style="background:linear-gradient(90deg,' + P.a.p + '33,transparent)">' + esc(v.synth) + '</p></div>' + p5Desc(v.body);
        if (c.noProfile) h += p5Note(c.noProfile + '。好きなものや活動時間が公開されると、一緒に楽しめそうなことも分かります。');
        return h;
      }
      case 'advice': {
        var ac = { invite: '#e0805a', prep: '#9a86e0', play: '#5fb8a0', time: '#6aa4dc', talk: '#d4ad5a', thanks: '#e08ab0' };
        h += p5Title(c, '最初の一歩', '', P.a.l) + p5Desc(v.lead) + (v.say ? '<div class="r5-say"><p class="k">最初の一言の例</p><p class="v">' + esc(v.say) + '</p></div>' : '') +
          '<div class="r5-adv">' + v.items.map(function (x, i) { var cl = ac[x.k] || '#9a86e0'; return '<div class="it"><p class="hd"><span class="no" style="color:' + cl + '">' + ('0' + (i + 1)).slice(-2) + '</span><b style="color:' + cl + '">' + esc(x.t) + '</b></p><p class="d">' + p4Rich(x.d) + '</p>' + (x.note ? '<p class="n">' + esc(x.note) + '</p>' : '') + '</div>'; }).join('') + '</div>' +
          '<p class="r5-sub" style="color:' + P.a.l + '">最初の一回</p><div class="r5-ovbox">' + v.steps.map(function (x, i) { return p5Ov(['#6aa4dc', '#dcae5a', '#5cc4b0'][i % 3], ['STEP 1', 'STEP 2', 'STEP 3'][i % 3], x.t, x.d); }).join('') + '</div>';
        var ct = v.contact || {};
        if (ct.state === 'invite') h += '<div class="p4-web p4-act"><p class="p4-say" id="p3-say-tx">' + esc(ct.text) + '</p><button class="btn line block" data-act="p3-copy">誘い文をコピー</button><p class="p3-copied" aria-live="polite"></p></div>';
        else if (ct.state === 'ask') h += '<div class="p4-web p4-act"><p class="p4-say" id="p3-say-tx">' + esc(ct.text) + '</p><button class="btn line block" data-act="p3-copy">話しかける文をコピー</button><p class="p3-copied" aria-live="polite"></p></div>';
        else if (ct.state === 'stopped') h += '<p class="p4-note p4-web">いまは連絡できない状態です。</p>';
        else h += '<div class="p4-web p4-act">' + (o.otherSlug ? '<a class="btn line block" href="#/p/' + esc(o.otherSlug) + '">' + esc(B) + 'さんのプロフィールを見る</a>' : '<span class="btn line block is-off" aria-disabled="true">' + esc(B) + 'さんのプロフィールを見る</span>') + '</div>';
        return h;
      }
    }
    return h;
  }
  function p5Legend(L) { return '<p class="r5-legend"><span class="a"><i></i>' + esc(p4Short(L.a.name, 10)) + '<small>あなた</small></span><span class="b"><i></i>' + esc(p4Short(L.b.name, 10)) + '</span></p>'; }
  // 本文の「名前 数値」を本人の色と印（あなた＝●、相手＝◆）で示す。タグの中と SVG の中は触らない
  function p5MarkNums(html, L) {
    var rx = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
    var forms = function (n) { var a = [n]; [4, 5, 6, 8, 10].forEach(function (k) { var x = p4Short(n, k); if (a.indexOf(x) < 0) a.push(x); }); return a.map(function (x) { return rx(esc(x)); }).sort(function (x, y) { return y.length - x.length; }); };
    var fa = forms(L.a.name || ''), fb = forms(L.b.name || ''), all = fa.concat(fb).sort(function (x, y) { return y.length - x.length; });
    if (!L.a.name || !L.b.name) return html;
    var re = new RegExp('(' + all.join('|') + ')((?:さん)?[ 　]?)(\\d{1,3})(?![\\d%％時分])', 'g'), inSvg = 0;
    return html.split(/(<[^>]+>)/).map(function (t) {
      if (t.charAt(0) === '<') { if (/^<svg[\s>]/.test(t)) inSvg++; else if (/^<\/svg>/.test(t)) inSvg = Math.max(0, inSvg - 1); return t; }
      if (inSvg || !t) return t;
      return t.replace(re, function (m, nm, sp, v) { var w = fa.indexOf(rx(nm)) >= 0 ? 'a' : 'b'; if (fa.indexOf(rx(nm)) >= 0 && fb.indexOf(rx(nm)) >= 0) w = 'a'; return '<span class="r5n ' + w + (nm.length > 8 ? ' lg' : '') + '">' + nm + sp + '<b>' + v + '</b></span>'; });
    }).join('');
  }
  function p4Report(R, opt) {
    var L = R.legend, o = Object.assign({}, opt || {}), P = p5Pal(L); o.pal = P;
    var N = R.chapters.length;
    var pg = function (c) { return p4Page(c, R, L, o, p4Body(c, R, L, o), c.no, N); };
    var ms = R.chapters.filter(function (c) { return c.id === 'mesh'; })[0], pn = ms && ms.v && ms.v.pairName;
    var pp = R.chapters.filter(function (c) { return c.id === 'result'; })[0], ppl = (pp && (pp.people || (pp.v && pp.v.people))) || R.people || {}, tot = pp ? pp.total : null;
    var dots = [[0, P.a.l, 2.5], [60, '#c0a860', 3.5], [120, P.b.l, 2.5], [180, P.a.p, 3.5], [240, '#c0a860', 2.5], [300, P.b.p, 3.5]].map(function (d) { var t = d[0] * Math.PI / 180; return '<circle cx="' + (110 + 104 * Math.cos(t)).toFixed(1) + '" cy="' + (110 + 104 * Math.sin(t)).toFixed(1) + '" r="' + d[2] + '" fill="' + d[1] + '"/>'; }).join('');
    var cover = '<div class="s-cover r5-cover"><div class="dots"><svg viewBox="0 0 220 220" aria-hidden="true"><circle cx="110" cy="110" r="104" fill="none" stroke="#c0a860" stroke-width=".7" opacity=".35"/>' +
      '<circle cx="84" cy="110" r="62" fill="none" stroke="' + P.a.p + '" stroke-width=".9" opacity=".7"/><circle cx="136" cy="110" r="62" fill="none" stroke="' + P.b.p + '" stroke-width=".9" opacity=".7"/>' + dots +
      '<text x="70" y="120" text-anchor="middle" font-family="serif" font-size="28" fill="' + P.a.l + '">' + esc(L.a.element || '') + '</text><text x="150" y="120" text-anchor="middle" font-family="serif" font-size="28" fill="' + P.b.l + '">' + esc(L.b.element || '') + '</text></svg></div>' +
      '<p class="k">PAIR DIAGNOSIS — ' + esc(L.a.element || '') + ' × ' + esc(L.b.element || '') + '</p><h1>相性解析<br>レポート</h1>' +
      (PAIR_TOTAL_SHOWN && tot != null ? '<p class="code" style="background-image:linear-gradient(90deg,' + P.a.l + ',' + P.b.l + ');text-shadow:none">' + tot + '%</p><p class="cvsub">ETI傾向の近さ</p>' : '') +
      (pn ? '<p class="pn">' + esc(pn) + '</p>' : '') +
      '<p class="who"><span class="a">' + esc(p4Short(L.a.name, 8)) + (ppl.a && ppl.a.type ? '（' + esc(ppl.a.type) + '）' : '') + '</span><i>×</i><span class="b">' + esc(p4Short(L.b.name, 8)) + (ppl.b && ppl.b.type ? '（' + esc(ppl.b.type) + '）' : '') + '</span></p></div>';
    var vars = '--ca:' + P.a.l + ';--cb:' + P.b.l + ';--ap:' + P.a.p + ';--ad:' + P.a.d + ';--bp:' + P.b.p + ';--bd:' + P.b.d + ';--al:' + P.a.l + ';--bl:' + P.b.l + ';--k:#f0dca0';
    // 見本：はじめの数面だけを読める形で出し、残りは章の名前だけ（運営者の指示：全面の見本は出さない）
    var shown = o.sampleLimit ? R.chapters.slice(0, o.sampleLimit) : R.chapters, rest = o.sampleLimit ? R.chapters.slice(o.sampleLimit) : [];
    var lock = rest.length ? '<section class="p4-lock" aria-label="見本で読めない面"><p class="k">ここから先は、購入したレポートで読めます</p><ol start="' + (shown.length + 1) + '">' + rest.map(function (c) {
      return '<li><span class="s-no">' + ('0' + c.no).slice(-2) + '</span><b>' + esc((c.v && c.v.en) || '') + '</b>' + I.lock + '</li>'; }).join('') + '</ol><p class="faint">全' + N + '面。二人の診断と公開プロフィールから作ります。</p></section>' : '';
    return '<div class="p4 ser r52" id="p4-top" style="' + vars + '">' + cover + p5MarkNums(shown.map(pg).join(''), L) + lock +
      '<button class="p3-back" data-act="p3-back" hidden>元の位置に戻る</button></div>';
  }
  // 印刷：PDF 幅 323pt。各面を同じ高さ 600pt で組み、収まらない面だけ 696／792pt に伸ばす
  function p4Fit() {
    var root = document.documentElement; root.classList.add('p4-printing'); p3OpenAll();
    var rp = document.querySelector('.p4'); if (!rp) { root.classList.remove('p4-printing'); return []; }
    for (var an = rp.parentElement; an && an !== document.body; an = an.parentElement) an.classList.add('p4-path');
    var out = [];
    if (rp.classList.contains('ser')) {
      // 第54回：PDF は「表紙」と「章ごとに1ページ」。章の途中で改ページしない。ページの高さは章の長さに合わせて 24pt 刻み（最小 600pt）
      var blocks = [rp.querySelector('.s-cover')].concat(Array.prototype.slice.call(rp.querySelectorAll('.p4-pg'))).filter(Boolean), sizes = {};
      var tot = blocks.length, outS = blocks.map(function (el, i) {
        el.removeAttribute('data-ph'); el.style.removeProperty('page'); el.style.removeProperty('height');
        var pt = Math.max(i ? 360 : 600, Math.ceil((el.scrollHeight * 0.75 + 2) / 24) * 24);
        sizes[pt] = 1; el.style.setProperty('page', 'ph' + pt); el.style.height = pt + 'pt';
        el.setAttribute('data-pn', ('0' + (i + 1)).slice(-2) + ' / ' + ('0' + tot).slice(-2));
        return { id: el.id || 'cover', pt: pt };
      });
      var st = document.getElementById('p4-pages') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'p4-pages' }));
      st.textContent = Object.keys(sizes).map(function (h) { return '@page ph' + h + ' { size: 323pt ' + h + 'pt; margin: 0; }'; }).join('\n');
      return outS;
    }
    Array.prototype.forEach.call(document.querySelectorAll('.p4-pg'), function (el) {
      el.removeAttribute('data-ph'); var px = el.scrollHeight, pt = px * 0.75;
      var ph = pt <= 600 ? 600 : pt <= 696 ? 696 : 792; el.setAttribute('data-ph', ph); if (pt > 792) el.setAttribute('data-over', '1');
      out.push({ id: el.id, pt: Math.round(pt), ph: ph });
    });
    return out;
  }
  if (typeof window !== 'undefined') { window.addEventListener('beforeprint', p4Fit); window.addEventListener('afterprint', function () { document.documentElement.classList.remove('p4-printing'); Array.prototype.forEach.call(document.querySelectorAll('.p4.ser .s-cover, .p4.ser .p4-pg'), function (el) { el.style.removeProperty('page'); el.style.removeProperty('height'); el.removeAttribute('data-pn'); }); }); window.__p4Fit = p4Fit; }
  // 詳細を開く（印刷・参照の移動の前）。戻る位置を覚えておく
  var P3_BACK = null;
  function p3OpenAll() { var d = document.getElementById('p3-more'); if (d) d.open = true; }
  function p3Jump(id) {
    var t = document.getElementById('p3-' + id); if (!t) return;
    P3_BACK = window.scrollY; p3OpenAll();
    t.scrollIntoView({ block: 'start' });
    var h = t.querySelector('.p4-h') || t.querySelector('.p3-h') || t.querySelector('.p3-q'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    var bk = document.querySelector('.p3-back'); if (bk) bk.hidden = false;
  }
  function p3Back() { var bk = document.querySelector('.p3-back'); if (bk) bk.hidden = true; if (P3_BACK !== null) window.scrollTo(0, P3_BACK); P3_BACK = null; }
  function p3Copy(btn) {
    var tx = document.getElementById('p3-say-tx'), out = document.querySelector('.p3-copied'); if (!tx) return;
    var done = function () { if (out) out.textContent = 'コピーしました'; };
    var fail = function () { if (out) out.textContent = 'コピーできませんでした。文を長押しして選んでください'; try { var r = document.createRange(); r.selectNodeContents(tx); var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r); } catch (e) { /* 続ける */ } };
    try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(tx.textContent).then(done, fail); else fail(); } catch (e) { fail(); }
    void btn;
  }
  if (typeof window !== 'undefined') window.addEventListener('beforeprint', p3OpenAll);
  // 見本（架空の灯・颯。第10版と同じ値）。購入前に誰でも読める
  function p2Sample() {
    var L2 = C.pairLib2(), a = PAIR.people.S7, b = PAIR.people.S5, ov = typeof window !== 'undefined' && window.__P2_SAMPLE_OVERRIDE;   // 検証用：端の条件を見本で再現する
    if (ov) return L2.build(ov(PAIR.people));
    return L2.build({ buyer: { name: '灯', rec: a, attrs: a.attrs, mirror: a.mirror, profile: { likes: ['写真', '世界探索'], playstyle: ['探索'], hours: '20:00–23:00' } },
      other: { name: '颯', rec: b, attrs: b.attrs, mirror: b.mirror, profile: { likes: ['写真', '世界探索'], playstyle: ['探索', 'ストーリー'], lookingFor: ['マルチ仲間'], hours: '21:30–24:00', welcome: { multi: 'yes' } } }, sameTz: true, contact: { canView: false } });
  }
  V.pairsample = function () {
    var R = p2Sample();
    if (!R.ok) return { title: '相性解析の見本', body: '<div class="page"><p class="faint">見本を表示できません。</p></div>' };
    track('product_preview', { product: 'pair_report', source: 'sample' });
    return { title: '相性解析の見本', back: pxFrom() || '#/shop/pair', body: '<div class="page pair-v2"><div class="notice">' + I.info + '<span>架空の二人（灯・颯）による見本です。実際のレポートは、あなたと旅の仲間の診断・公開プロフィールから作ります。</span></div>' + p3Report(R, { sample: true, sampleLimit: 3 }) +
      '<div class="p2-actions">' + (C.flagOn(S, 'pair_paid') ? '<a class="btn block" href="#/shop/pair">旅の仲間と相性解析を見る</a>' : '<a class="btn block" href="#/connect">つながりへ戻る</a><p class="faint center">二人の相性解析は準備中です。</p>') + '</div></div>' };
  };
  V.pairreport = function (pid) {
    if (needAuth('#/pairreport/' + pid)) return null;
    var r = C.pairRead(S, PAIR, S.me, pid);
    if (!r.ok) return { title: '二人の相性解析', back: '#/reports', body: '<div class="page"><div class="notice">' + I.lock + '<span>' + esc(errText(r.error)) + '</span></div><a class="btn line block" href="#/reports">購入済みレポートへ</a></div>' };
    track('pair_report_viewed', { product: 'pair_report' });
    if (r.v2) {
      var oth = person(r.viewerIsBuyer ? r.purchase.subject : r.purchase.buyer), h2 = '<div class="page pair-v2">' + (r.viewerIsBuyer ? '' : '<div class="notice">' + I.info + '<span>' + esc(r.a.name) + 'さんが購入した、' + esc(r.a.name) + 'さんの視点のレポートです（共有を選んだ時だけ読めます）。</span></div>') + p3Report(r.report, { otherSlug: oth && oth.slug });
      if (r.viewerIsBuyer) { var ud2 = offerOf('pair_detail', { subject: r.purchase.subject }); if (ud2.status === 'buyable') h2 += '<div class="upsell"><p class="mini">遊ぶ予定・連絡とVC・マルチでの役割など、場面別のヒント</p>' + buyBtn('pair_detail', { subject: r.purchase.subject }, 'report', { label: '相性詳細' }) + '</div>'; }
      h2 += '<div class="p2-actions"><button class="btn line block" data-act="p2-print">PDFで保存（印刷）</button>' + (oth ? '<a class="btn line block" href="#/p/' + esc(oth.slug) + '">' + esc(oth.name) + 'さんのページへ</a>' : '') + '</div><p class="faint">購入時の診断（' + esc(r.a.date) + '・' + esc(r.b.date) + '）と、購入時に見えていたプロフィールで作っています（算出版 ' + esc(r.report.calcVersion) + '）。</p></div>';
      return { title: '相性解析', back: '#/reports', body: h2 };
    }
    var R = r.report, A = r.a, B = r.b, other = person(r.viewerIsBuyer ? r.purchase.subject : r.purchase.buyer);
    var h = '<div class="page pair-rep"><p class="kicker center">PAIR REPORT</p><h1 class="ttl center">' + esc(A.name) + ' × ' + esc(B.name) + '</h1>' +
      '<div class="uc-types"><div><span>' + esc(A.name) + '</span><b>' + esc(A.type) + '</b><em>' + dateJa(A.date) + '</em></div><span class="x">×</span><div><span>' + esc(B.name) + '</span><b>' + esc(B.type) + '</b><em>' + dateJa(B.date) + '</em></div></div>' +
      '<div class="pr-top">' + pairRing(R.scores.total) + '<div class="pr-cats">' + R.cats.map(function (c) { return '<div class="pr-cat"><span>' + esc(c.ja) + '</span><b>' + c.score + '%</b><i style="--w:' + c.score + '%"></i></div>'; }).join('') + '</div></div>' +
      '<p class="faint center">相性指標（診断傾向の近さ）。二人の回答傾向の距離から算出した独自の指標です。</p>';
    // 第37回：相手の0〜100の値は個別に出さない。軸ごとの「近さ」と、具体的な関わり方を中心にする
    R.cats.forEach(function (c) {
      h += '<h2 class="pr-h">' + esc(c.ja) + '<em>' + esc(c.src) + '・' + c.score + '%</em></h2><div class="pr-bars">' + c.rows.map(function (x) {
        var ax = SeienPair.AXIS[x.key];
        var near = x.gap <= 8 ? ['近い', 'n'] : x.gap < 20 ? ['少し違う', 'm'] : ['違いが大きい', 'f'];
        return '<div class="pr-row"><div class="pr-k"><b>' + esc(x.ja) + '</b>' + (ax.lo ? '<span>' + esc(ax.lo) + ' ⟷ ' + esc(ax.hi) + '</span>' : '') + '</div><div class="pr-near ' + near[1] + '">' + near[0] + '</div></div>';
      }).join('') + '</div>';
    });
    var cards = function (list) { return list.map(function (x) { return '<div class="pr-pt"><b>' + esc(x.title) + '</b><p>' + esc(x.text) + '</p></div>'; }).join(''); };
    h += '<h2 class="pr-h">共通点</h2>' + (R.common.length ? cards(R.common) : '<p class="faint">差が8点以内の軸はありませんでした。</p>') +
      '<h2 class="pr-h">違い</h2>' + (R.differ.length ? cards(R.differ) : '<p class="faint">差が20点以上の軸はありませんでした。</p>') +
      '<h2 class="pr-h">大切にしていること</h2><p>' + esc(R.values.text) + '</p>' + (R.values.note ? '<p class="faint">' + esc(R.values.note) + '</p>' : '');
    var ul = function (t, l) { return '<h3 class="pr-h3">' + t + '</h3><ul class="pr-list">' + l.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; };
    h += '<h2 class="pr-h">関わり方のヒント</h2>' + ul('補い合える可能性', R.complement) + ul('すれ違いやすい場面（マルチ・会話・予定調整）', R.mismatch) + ul('実際に使える働きかけ', R.actions);
    if (R.profile.length) h += '<h2 class="pr-h">公開プロフィールの共通点</h2><div class="cc-chips">' + R.profile.map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + '</div><p class="faint">本人が公開している好み・時間帯からの共通点です。上の指標には含めていません。</p>';
    // 第38回：相性詳細（場面別）。購入していなければ、同じ二人の差額アップグレードを1件だけ
    if (R.detail && R.detail.scenes) h += '<h2 class="pr-h">場面別のヒント（相性詳細）</h2>' + R.detail.scenes.map(function (sc) { return '<section class="pr-scene"><h3>' + esc(sc.title) + '</h3><p class="k">参考にした傾向</p><ul class="pr-list">' + sc.basis.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('') + '</ul><p class="k">起こり得る小さな違い</p><p>' + esc(sc.diff) + '</p><p class="k">取れる行動</p><p>' + esc(sc.act) + '</p><p class="k">会話例</p><p class="talk">' + esc(sc.talk) + '</p></section>'; }).join('') + '<p class="faint">' + esc(R.detail.note) + '</p>';
    else if (r.viewerIsBuyer) { var ud = offerOf('pair_detail', { subject: r.purchase.subject }); if (ud.status === 'buyable') h += '<div class="upsell"><p class="mini">遊ぶ予定・連絡とVC・マルチでの役割など、場面別のヒント</p>' + buyBtn('pair_detail', { subject: r.purchase.subject }, 'report', { label: '相性詳細' }) + '</div>'; }
    h += '<details class="pr-method"><summary>算出方法と限界</summary><p>' + esc(R.method) + '</p><p class="faint">解析の版：' + esc(R.calcVersion) + '／採点：ETI-SCORE-2.0.0</p></details>';
    h += '<div class="pr-share"><p class="mini">' + esc(other.name) + 'さんも読めるようにする</p><p class="faint">お二人とも選んだ時だけ、相手も同じレポートを読めます（追加の支払いはありません）。一般公開や X への共有はしません。</p>' +
      '<button class="btn ' + (r.shareMine ? 'quiet' : 'line') + ' block" data-act="pair-share" data-id="' + esc(pid) + '" data-on="' + (r.shareMine ? '0' : '1') + '">' + (r.shareMine ? '選んでいます（やめる）' : '相手も読めるようにする') + '</button>' + (r.shared ? '<p class="rx-note mutual">お二人とも選んだため、' + esc(other.name) + 'さんも読めます。</p>' : '') + '</div>' +
      '<a class="btn line block" href="#/p/' + esc(other.slug) + '">' + esc(other.name) + 'さんのページへ</a><p class="faint">関係を決めつけるものではありません。結果を相手に送ったり、転載したりしないでください。</p></div>';
    return { title: '二人の相性解析', back: '#/reports', body: h };
  };
  // 未登録の友達を診断へ招くリンクの受け取り画面（招かれた人が見る）
  V.pairinvite = function (token) {
    var st = C.pairInviteStatus(S, token);
    if (!st.ok) return { title: '招待', back: '#/', body: '<div class="page">' + emptyState(I.info, errText(st.error)) + '</div>' };
    var h = '<div class="page"><p class="kicker">INVITATION</p><h1 class="ttl">' + esc(st.fromName) + 'さんから、相性を調べる招待</h1><p class="muted">二人とも元素診断を受けて、比べてよいと選ぶと、二人の相性解析が使えるようになります。</p>' +
      '<ol class="steps">' + st.steps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' +
      (STANDALONE ? '<button class="btn block" data-act="proof-go" data-step="diagnose" data-kind="element">元素診断を受ける（無料）</button>' : '<a class="btn block" href="/" data-track="diagnosis_click">元素診断を受ける（無料）</a>') +
      '<p class="faint">リンクの期限：' + new Date(st.expiresAt).toLocaleDateString('ja-JP') + 'まで。診断の回答やあなたの情報は、このリンクには入っていません。招待を断っても、相手に通知はしません。</p></div>';
    track('invite_accepted', { product: 'pair_report' });
    return { title: '招待', back: '#/', body: h };
  };
  function randToken() {
    var a = new Uint8Array(18); (window.crypto || {}).getRandomValues ? window.crypto.getRandomValues(a) : a.forEach(function (_, i) { a[i] = Math.floor(Math.random() * 256); });
    return Array.prototype.map.call(a, function (b) { return 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[b & 63]; }).join('');
  }
  function deliverPair(pid, evt) {
    var p = (S.pairPurchases || []).filter(function (x) { return x.id === pid; })[0];
    var r = commit(function (s) { return C.pairConfirm(s, pid, evt, p ? p.amountJPY : 0); });
    if (r.ok && !r.duplicate) { track('purchase_confirmed', { product: 'pair_report', value_jpy: p.amountJPY }); toast('支払いが確定しました'); go('#/pairreport/' + pid); return; }
    toast(r.duplicate ? '同じ通知は処理済みです' : errText(r.error)); render();
  }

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
    return { title: '相性解析', back: '#/reports', body: reportHtml(r.report, person(r.purchase.subject), '購入した人だけが読めます。解析レポートからいつでも開き直せます。') };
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
    if (!F('interaction')) return connectPhase1();
    if (tab) UI.conn = tab;
    if (guest()) return { title: '', body: '<div class="page"><p class="kicker">CONNECTIONS</p><h1 class="ttl">つながり</h1><p class="muted">スターを送り合った旅人が「旅の仲間」として並びます。ハート・スター・招待もここで確かめられます。</p>' + emptyState(I.users, 'まだ旅の仲間はいません。') + '<a class="btn line block" href="#/login">ログインする</a></div>' };
    var ib = C.inbox(S, S.me);
    var newStars = ib.starsReceived.filter(function (x) { return !starSent(S.me, x.from); }).length;
    var newInv = ib.invitesReceived.filter(function (i) { return !i.reply; }).length;
    var linked = Object.keys(S.people).filter(function (k) { return k !== S.me && C.isLinked(S, S.me, k); });
    var tabs = [['friends', '旅の仲間', ''], ['links', '相互リンク', ''], ['stars', 'スター', newStars], ['hearts', 'ハート', ''], ['invites', '招待', newInv]];
    var h = '<div class="page"><h1 class="ttl">つながり</h1><div class="tabs line" role="tablist">' + tabs.map(function (t) { return '<button role="tab" data-conn="' + t[0] + '" aria-selected="' + (UI.conn === t[0]) + '">' + t[1] + (t[2] ? '<span class="n">' + t[2] + '</span>' : '') + '</button>'; }).join('') + '</div>';
    if (UI.conn === 'friends') {
      h += ib.connections.length ? '<div class="flist">' + ib.connections.map(function (id) { return friendRow(id); }).join('') + '</div><p class="faint">仲間のページから、初めてのマルチへの招待や、見せる情報を選べます。</p>' : emptyState(I.users, 'スターを送り合うと、旅の仲間としてここに並びます。');
    } else if (UI.conn === 'links') {
      h += linked.length ? '<div class="flist">' + linked.map(function (id) { return friendRow(id, 'ハートを送り合いました', '<button class="btn line small" data-act="unlink" data-to="' + esc(id) + '">解除</button>'); }).join('') + '</div><p class="faint">相互リンクの人には「相互リンクまで」に設定した項目が見えます。</p>' : emptyState(I.heart, 'ハートを送り合うと、相互リンクとしてここに並びます。');
    } else if (UI.conn === 'stars') {
      h += ib.starsReceived.length ? '<div class="flist">' + ib.starsReceived.map(function (x) {
        var replied = starSent(S.me, x.from);
        return friendRow(x.from, 'スターが届きました', replied ? '<span class="tag">仲間</span>' : '<button class="btn line small" data-act="star" data-to="' + esc(x.from) + '">' + I.star + '返す（無料）</button>');
      }).join('') + '</div><p class="faint">届いたスターへの返信は無料です。送り合うと旅の仲間になります。</p>' : emptyState(I.star, 'まだスターは届いていません。');
    } else if (UI.conn === 'hearts') {
      var got = ib.hearts, sent = S.hearts.filter(function (x) { return x.from === S.me; });
      h += '<div class="seg2"><button data-hearts="received" aria-pressed="' + (UI.hearts === 'received') + '">届いた</button><button data-hearts="sent" aria-pressed="' + (UI.hearts === 'sent') + '">送った</button></div>';
      got = got.filter(function (x) { return !C.isMuted(S, S.me, x.from) && !C.blockedEither(S, S.me, x.from); });
      if (UI.hearts === 'received') h += got.length ? '<div class="flist">' + got.map(function (x) { return friendRow(x.from, 'ハートが届きました', C.isLinked(S, S.me, x.from) ? '<span class="tag">相互リンク</span>' : '<button class="btn line small" data-act="heart" data-to="' + esc(x.from) + '">' + I.heart + '返す</button>'); }).join('') + '</div>' : emptyState(I.heart, 'まだハートは届いていません。');
      else h += sent.length ? '<div class="flist">' + sent.map(function (x) { return friendRow(x.to, C.isLinked(S, S.me, x.to) ? '相互リンク' : '承諾待ち', ''); }).join('') + '</div>' : emptyState(I.heart, 'まだ送っていません。');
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
    if (LIVE.on) return liveSettings();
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
        [['published', 'URL で公開する', publicHost(m) + ' を誰でも見られます'], ['listed', '「旅人を探す」に載せる', 'URL の公開とは別に選べます'], ['recommend', '今日の星縁で紹介される', '公開している情報だけを使い、一日に最大3人の紹介に出ます。「旅人を探す」に載せている時だけ'], ['agePublic', '年齢をページに出す', '初期設定は出さない。旅の仲間ごとに見せることもできます'], ['genderPublic', '性別をページに出す', '初期設定は出さない']]
          .map(function (r) { return '<div class="setting"><span class="t"><b>' + r[1] + '</b><span>' + esc(r[2]) + '</span></span>' + toggle(r[0], r[0] === 'recommend' ? m.recommend !== false : m[r[0]]) + '</div>'; }).join('') + '</form>';
      var ec = C.etiOf(S, m.id), sub = S.subscriptions[m.id];
      if (!F('eti_individual')) h += '<h2 class="sec-title">ETI・証</h2><div class="panel"><a class="setting link" href="#/eticonsent"><span class="t"><b>診断タイプの表示</b><span>' + (ec.consent.show ? 'オン（特性レポートの購入先が出ます）' : 'オフ') + '</span></span>' + I.chev + '</a>' +
        '<button type="button" class="setting link" data-act="proof-edit"><span class="t"><b>公開する証</b><span>' + C.proofsFor(S, m.id, m.id, recordsOf(m.id)).filter(function (x) { return x.public; }).length + ' 件を公開中</span></span>' + I.chev + '</button></div>';
      else h += '<h2 class="sec-title">ETI情報と会員</h2><div class="panel">' +
        '<a class="setting link" href="#/eticonsent"><span class="t"><b>ETI情報の提供</b><span>' + (ec.consent.paid ? '詳細を提供中' : '詳細は非公開') + '・タイプ表示 ' + (ec.consent.show ? 'オン' : 'オフ') + '</span></span>' + I.chev + '</a>' +
        '<a class="setting link" href="#/plans"><span class="t"><b>会員（ETI DISCOVERY）</b><span>' + (C.isMember(S, m.id) ? (sub.status === 'active' ? '会員中' : '解約済み・' + esc(sub.periodEnd) + ' まで') : '未加入') + '</span></span>' + I.chev + '</a>' +
        '<a class="setting link" href="#/plans"><span class="t"><b>購入の管理</b><span>価格・内容・期間・返金の条件・履歴</span></span>' + I.chev + '</a>' +
        '<a class="setting link" href="#/collection"><span class="t"><b>証と装飾</b><span>公開する証・装飾・記念抽選</span></span>' + I.chev + '</a></div>';
      h += '<h2 class="sec-title">旅の仲間との相性解析</h2><div class="panel"><div class="setting"><span class="t"><b>旅の仲間との相性解析を受け付ける</b><span>お互いにスターを送り合った旅の仲間は、二人の相性解析（有料）を購入できます。止めると、あなたとの新しい購入はできなくなります。</span></span><button class="pub-tg" data-act="pair-optout" aria-pressed="' + !C.pairOptedOut(S, m.id) + '"><i></i>' + (C.pairOptedOut(S, m.id) ? '止めている' : '受け付ける') + '</button></div></div>';
      var shc = C.shareConsentOf(S, m.id, 'shared_basic');
      h += '<h2 class="sec-title">私のことをもっと知ってもらう</h2><div class="panel"><a class="setting link" href="#/sharing"><span class="t"><b>解析の共有</b><span>' + (shc && shc.status === 'on' ? (C.shareNeedsReview(S, ETI, m.id, 'shared_basic') ? '内容が変わりました・確認が必要です' : '共有中（通常解析）') : shc ? '共有していません' : '未確認') + '</span></span>' + I.chev + '</a></div>';
      var bl = S.blocks.filter(function (b) { return b.by === m.id; });
      h += '<h2 class="sec-title">安全</h2><div class="panel"><div class="setting"><span class="t"><b>招待を受け付けない</b><span>旅の仲間からの招待を止めます</span></span>' + toggle('inviteOff', !!S.inviteOff[m.id], ' data-inviteoff="1"') + '</div>' +
        (bl.length ? bl.map(function (b) { return '<div class="setting"><span class="t"><b>' + esc(person(b.target).name) + '</b><span>ブロック中</span></span><button class="btn line small" data-act="block" data-to="' + esc(b.target) + '">解除</button></div>'; }).join('') : '<div class="setting"><span class="t"><b>ブロック中の人</b><span>いません</span></span></div>') +
        '<a class="setting link" href="#/admin"><span class="t"><b>運営（デモ）</b><span>通報の確認・販売フラグ・日次集計の見本</span></span>' + I.chev + '</a></div>';
      if (F('interaction')) h += '<h2 class="sec-title">購入した相性</h2>' + (ib.purchases.length ? '<div class="flist">' + ib.purchases.map(function (p) {
        var o = person(p.subject);
        return '<div class="frow"' + pac(o) + '>' + av(o) + '<span class="t"><b>' + esc(o.name) + 'さんとの相性</b><span>' + p.amountJPY + '円・' + ({ paid: '購入済み', pending: '確定待ち', canceled: 'キャンセル' })[p.status] + '</span></span><span class="end">' +
          (p.status === 'paid' ? '<a class="btn line small" href="#/report/' + esc(p.id) + '">もう一度読む</a>' : p.status === 'pending' ? '<a class="btn line small" href="#/checkout/' + esc(p.id) + '">手続きへ</a>' : '') + '</span></div>';
      }).join('') + '</div>' : '<p class="faint">まだありません。相手のページの「相性を見る」から購入できます。</p>');
      if (F('interaction')) h += '<h2 class="sec-title">スター・ハート</h2><dl class="facts"><dt>スター残高</dt><dd>' + (S.stars[S.me] | 0) + '（新しく送る時に1つ。返信は無料）</dd><dt>今日のハート</dt><dd>あと ' + heartsLeft() + ' 回（1日' + S.heartDailyLimit + '回）</dd></dl>';
    }
    h += '<h2 class="sec-title">デモの操作</h2><p class="faint">役割の切替と初期化（この端末だけ）。</p>' +
      '<div class="panel"><div class="setting"><span class="t"><b>第2段階の機能を表示（確認用）</b><span>個別ETI情報・月額・高度な検索・相性・交流・装飾。既定はオフ</span></span>' + toggle('phase2', !!S.phase2Preview, ' data-phase2="1"') + '</div></div>' + demoRoles() + '<button class="btn line block" data-act="reset">この端末のデモを初期化</button></div>';
    return { title: '設定', back: '#/me', body: h };
  };

  // =====================================================================
  // v5：ETI情報・相性解析・月額・安全・証・装飾（すべて模擬。判断は SeienCore）
  // =====================================================================
  function yen(n) { return Number(n).toLocaleString('ja-JP') + '円'; }
  function viewerId() { return guest() ? null : S.me; }
  // 計測は設計だけ：送らずに、この画面の中に記録する（Preview の確認用。本番の計測とは分ける）
  // 第15回：計測の名前をそろえる（既存の名前はそのまま残し、循環を測る名前も同時に記録）。表示系は同じ画面の重複を数えない
  var EV_ALIAS = { profile_view: 'view_public_profile', card_shared: 'share_intent_click', heart_sent: 'reaction_sent', star_sent: 'reaction_sent', companion_made: 'mutual_star', x_contact_click: 'contact_outbound' };
  var EV_ONCE = { x_contact_shown: 1, pair_entry_shown: 1, view_public_profile: 1, pair_eligible: 1, product_preview: 1, return_visit: 1, pair_report_viewed: 1 }, evSeen = {};
  // 会員の画面（/seien）だけ。共有ページ（/t/…）は URL に相手の番号が入るので読み込まない。seien.html を開いた時に js/ga.js を読み、読めるまでの出来事はためておく
  var gaQ = [];
  function gaSend(g) { if (typeof window.gtag === 'function') { try { window.gtag('event', g.name, g.params); } catch (x) { /* 計測だけ */ } } else if (gaQ && gaQ.length < 30) gaQ.push(g); }
  function gaLoad() {
    if (STANDALONE || !/^\/seien(\.html)?\/?$/.test(location.pathname) || document.getElementById('sc-ga')) { gaQ = null; return; }
    var sc = document.createElement('script'); sc.id = 'sc-ga'; sc.async = true; sc.src = '/js/ga.js';
    sc.onload = function () { var q = gaQ || []; gaQ = null; if (typeof window.gtag === 'function') q.forEach(gaSend); }; sc.onerror = function () { gaQ = null; };
    document.head.appendChild(sc);
  }
  function track(name, params) {
    [name, EV_ALIAS[name]].forEach(function (n) {
      if (!n) return;
      var e = C.eventPayload(n, n === name ? params : Object.assign({ source: name }, params));
      if (!e) return;
      if (EV_ONCE[n]) { var k = n + '|' + location.hash + '|' + JSON.stringify(e.params); if (evSeen[k]) return; evSeen[k] = 1; }
      (window.__SEIEN_EVENTS__ = window.__SEIEN_EVENTS__ || []).push(e);
      // GA4：既存の js/ga.js（本番のドメインだけで動く）を通す。決めた名前と値だけ
      var g = LIVE.on && n === name ? C.sentEvent(e) : null; if (g) gaSend(g);
    });
  }
  // 独自の紋章（細い線の幾何学。公式の意匠は使わない）
  var EMB = {
    self: svg('<circle cx="12" cy="12" r="8.5"/><path d="m12 6.5 2.2 5.5L12 17.5 9.8 12z"/><circle cx="12" cy="12" r="1"/>', 1.2),
    express: svg('<rect x="5" y="4.5" width="14" height="15" rx="1.5"/><path d="m12 8.2 1.1 2.3 2.5.3-1.8 1.7.5 2.5-2.3-1.3-2.3 1.3.5-2.5-1.8-1.7 2.5-.3z"/>', 1.2),
    others: svg('<circle cx="9" cy="12" r="5.5"/><circle cx="15" cy="12" r="5.5"/><path d="M12 7.6v8.8"/>', 1.2),
    meet: svg('<circle cx="5.5" cy="15.5" r="1.6"/><circle cx="12" cy="6.5" r="1.6"/><circle cx="18.5" cy="14" r="1.6"/><path d="m6.6 14.3 4.4-6.4M13.4 7.4l4.1 5.2M7.1 15.4l9.8-1.2"/>', 1.2),
    eti: svg('<path d="M12 2.8 20 7.4v9.2l-8 4.6-8-4.6V7.4z"/><path d="M12 7.2 16 9.6v4.8l-4 2.4-4-2.4V9.6z"/>', 1.2),
  };
  var BADGE_GLYPH = {
    element: '<path d="M12 7v10M7 12h10"/>', abyss: '<circle cx="12" cy="12" r="2.6"/><path d="M7.5 12s1.8-3 4.5-3 4.5 3 4.5 3-1.8 3-4.5 3-4.5-3-4.5-3z"/>',
    inquiry: '<path d="M9 9.5a3 3 0 1 1 3 3v1.5M12 16.5h.01"/>', awaken: '<path d="m12 7 1.5 3.3 3.5.5-2.5 2.4.6 3.5L12 15l-3.1 1.7.6-3.5L7 10.8l3.5-.5z"/>',
    dawn: '<path d="M7 14.5a5 5 0 0 1 10 0M5.5 14.5h13M12 7v2"/>', creation: '<rect x="8.5" y="8" width="7" height="8.5" rx="1"/><path d="M10.5 11h3M10.5 13.5h2"/>',
    resonance: '<path d="M8 12a4 4 0 0 1 8 0M10 12a2 2 0 0 1 4 0"/><circle cx="12" cy="12" r=".6"/>', eternal: '<path d="M8.5 12c0-1.7 1.3-2.5 2.2-1.6l2.6 3.2c.9.9 2.2.1 2.2-1.6s-1.3-2.5-2.2-1.6l-2.6 3.2c-.9.9-2.2.1-2.2-1.6z"/>',
  };
  function badgeIcon(id, on) { return '<span class="badge-ic' + (on ? ' on' : '') + '">' + svg('<path d="M12 2.8 19.8 7.3v9.4L12 21.2l-7.8-4.5V7.3z"/>' + (BADGE_GLYPH[id] || ''), 1.1) + '</span>'; }
  function badgeName(id) { return (C.BADGES.filter(function (b) { return b.id === id; })[0] || {}).name || id; }
  function shownBadges(id) { var d = S.badgeDisplay[id]; return d && d.length ? d : []; }
  // 事実から証を付ける（同じ証は1回だけ。core が重複を防ぐ）
  function syncBadges() {
    if (guest()) return;
    var id = S.me, recs = recordsOf(id), facts = [];
    if (recs.some(function (r) { return r.kind === 'eti'; })) facts.push('element');
    if (recs.some(function (r) { return r.kind === 'jagan'; })) facts.push('abyss');
    if (reportsOf(id).length) facts.push('inquiry');
    if (person(id).published) facts.push('creation');
    if (S.purchases.some(function (p) { return p.buyer === id && p.status === 'paid'; }) || S.memberUnlocks.some(function (u) { return u.who === id; })) facts.push('resonance');
    var miss = facts.filter(function (b) { return C.badgesOf(S, id).indexOf(b) < 0; });
    if (!miss.length) return;
    commit(function (s) { var x = { state: s }; miss.forEach(function (b) { x = C.awardBadge(x.state, id, b); }); return x; });
    miss.forEach(function (b) { track('badge_unlocked', { kind: b }); });
  }
  function equippedOf(id) { return (S.equipped && S.equipped[id]) || {}; }
  function cosClass(id) { var e = equippedOf(id); return Object.keys(e).filter(function (k) { return C.canUseCosmetic(S, id, e[k]); }).map(function (k) { return ' cos-' + e[k]; }).join(''); }

  // ---------- ETI情報（公開ページのセクション） ----------
  function etiHead(p) {
    var d = p.diagnosis;
    return '<div class="eti-head"><span class="eti-emb"' + pac(p) + '>' + EMB.eti + '<i>' + (ELI[p.diagElementKey] || '') + '</i></span><div><p class="eyebrow-s">ETI</p><b class="diag-t">' + esc(d ? d.label : '') + '</b><span class="diag-s">' + (d ? esc((EL_BY[p.diagElementKey] || {}).ja || '') + '元素・' + esc(weaponOf(d.typeCode)) : '') + '</span></div></div>';
  }
  function lockRows(list) { return list.map(function (c) { return '<div class="lk">' + I.lock + '<span class="t"><b>' + esc(c.title) + '</b><span>' + esc(c.desc) + '</span></span></div>'; }).join(''); }
  function etiCta(p, r) {
    if (r.tier === 'eti_deep') return '';
    var deep = C.PRODUCTS.eti_deep, ins = C.PRODUCTS.eti_insight;
    if (r.tier === 'eti_insight') return '<button class="btn block" data-act="eti-buy" data-to="' + esc(p.id) + '" data-product="eti_deep">完全なETI情報へ（差額 ' + yen(deep.upgradeJPY) + '）</button>';
    return '<button class="btn block" data-act="eti-buy" data-to="' + esc(p.id) + '" data-product="eti_insight">詳細なETI情報を見る（' + yen(ins.priceJPY) + '）</button>' +
      '<button class="btn line block" data-act="eti-buy" data-to="' + esc(p.id) + '" data-product="eti_deep">完全なETI情報（' + yen(deep.priceJPY) + '）</button>';
  }
  function selfProofs(p, o) {
    var own = !!o.own, list = C.proofsFor(S, own ? p.id : viewerId(), p.id, recordsOf(p.id)).filter(function (x) { return !own || x.public; });
    var edit = own && o.edit && !UI.previewAs;
    if (!list.length && !edit) return '';
    return '<div class="self-proofs">' + list.map(function (pf) {
      return '<button class="sp-tile" data-act="proof" data-owner="' + esc(p.id) + '" data-rec="' + esc(pf.record) + '" aria-label="' + esc(pf.element + 'の' + PROOF_KIND[pf.kind].ja + '・' + C.PROOF_TIER_JA[pf.tier] + '（押すと詳細）') + '">' + proofEmb(pf) + '<b>' + esc(pf.label || '') + '</b><span>' + esc(PROOF_KIND[pf.kind].ja) + '</span></button>';
    }).join('') + (edit ? '<button class="pr-add" data-act="proof-edit" aria-label="公開する証を選ぶ">' + (list.length ? I.edit + '<span>飾る証</span>' : I.plus + '<span>証を飾る</span>') + '</button>' : '') + '</div>';
  }
  // 第11回：「元素診断で見る私」。今回紹介する証一つ → 診断名／タイプ名 → 一文 → 傾向（3本まで）→ 詳細 → ほかの証
  // 追補v2 §3（LIVE）：「私らしさ」＝正式な元素の証と、同じ記録の5つの傾向を1枚のカードで。そろわない時は証だけ・傾向だけを出さない。
  //   邪眼は公開用パラメータが未定義のため出さない。表示の ON/OFF は設定に集約（ここに個別の切り替えは置かない）
  // ---------- 未診断の本人への元素診断の案内（私のページの「私らしさ」だけ） ----------
  //   未診断と言ってよいのは、サーバーが「元素診断の記録は0件」と確かめた時（account.eti === 'none'）だけ。
  //   p.diagnosis が空・証を出していない・購入状態・邪眼診断の有無からは決めない
  var ETI_RETURN_KEY = 'sc_eti_return';
  // 保存待ちの診断結果（この端末）。読むだけで消さない。保存と再試行は既存の処理（/mypage を開くと diagnosis-save.js が行う）
  function etiPending() {
    try {
      var v = JSON.parse(localStorage.getItem('pendingDiagnosis_v2') || 'null');
      if (v && v.diagnosisVersion === 'ETI-2.0' && typeof v.createdAt === 'number' && Date.now() - v.createdAt <= 864e5) return true;
      return !!JSON.parse(localStorage.getItem('pendingDiagnosis_v1') || 'null');
    } catch (e) { return false; }
  }
  function etiOwnState() {
    var A = LIVE.account || {};
    if (LIVE.etiChecking) return 'loading';
    if (A.eti === 'ok') return 'ok';
    if (LIVE.stale || ['none', 'old', 'unreadable'].indexOf(A.eti) < 0) return 'fail';
    return A.eti !== 'unreadable' && etiPending() ? 'pending' : A.eti;
  }
  function etiCta(sheet) {
    return '<section class="eti-cta' + (sheet ? ' in-sheet' : '') + '" data-eti="none" aria-labelledby="etiCtaT"><p class="en" lang="en">ELEMENT TYPE</p><img src="' + asset('/assets/seien/eti-undiscovered.webp') + '" alt="" width="150" height="150" decoding="async" onerror="this.remove()">' +
      '<h3 id="etiCtaT"' + (sheet ? ' class="sheet-t"' : '') + '>あなたは、<wbr>何元素？</h3><p class="lead">あなたの性格や価値観から、35タイプの中で自分らしい元素と武器を見つけよう。</p>' +
      '<a class="go" href="/" data-act="eti-go" data-src="' + (sheet || 'mypage') + '"><span>無料で元素診断をする</span>' + I.chev + '</a><p class="nt">診断後は、旅人との相性も確かめられます。</p></section>';
  }
  function etiEmptyCard() {
    var st = etiOwnState(), note = function (t, d, act) { return '<div class="eti-note" data-eti="' + st + '"' + (st === 'loading' ? ' aria-busy="true"' : '') + ' role="status"><p class="t">' + t + '</p>' + (d ? '<p class="d">' + d + '</p>' : '') + (act || '') + '</div>'; };
    var rec = '<a class="btn line small" href="/mypage">私の記録を開く</a>';
    if (st === 'loading') return note('診断の記録を確認しています…', '');
    if (st === 'fail') return note('診断の記録を確認できませんでした', '通信状況を確かめて、もう一度お試しください。', '<button class="btn line small" data-act="eti-recheck">もう一度確認する</button>');
    if (st === 'pending') return note('まだ保存されていない診断結果があります', '保存すると、このページに表示できます。', '<a class="btn line small" href="/mypage">診断結果を保存する</a>');
    if (st === 'old') return note('以前の版の診断記録があります', '今の版の元素診断を受けると、このページに表示できます。以前の記録はそのまま残ります。', '<div class="row">' + rec + '<a class="btn line small" href="/" data-act="eti-go">今の版で診断する</a></div>');
    if (st !== 'none') return note('元素診断の記録があります', 'ページに出す記録は、私の記録で確かめられます。', rec);
    return etiCta('');
  }
  // 計測：再訪（翌日・7日以内）と、ここから始めた診断が保存まで進んだか。個人の情報は持たない（この端末の日付と入口だけ）
  function liveMarks() {
    try {
      var td = C.tokyoDay(), lv = localStorage.getItem('sc_last_visit'), n = lv ? Math.round((Date.parse(td) - Date.parse(lv)) / 864e5) : 0;
      if (n > 0) track('return_visit', { source: 'boot', kind: n === 1 ? 'next_day' : n <= 7 ? 'within_7days' : 'later' }); localStorage.setItem('sc_last_visit', td);
      var f = JSON.parse(localStorage.getItem('sc_eti_from') || 'null'); if (f && Date.now() - f.at > 7 * 864e5) { localStorage.removeItem('sc_eti_from'); f = null; }
      if (f && (LIVE.account || {}).eti === 'ok') { track('diagnosis_completed', { kind: 'element', source: f.s === 'connect' ? 'connect' : 'me' }); localStorage.removeItem('sc_eti_from'); }
    } catch (e) { /* 計測だけ */ }
  }
  // 記録を読み直す（もう一度確認・診断から戻った時）。確かめている間は「未診断」と出さない
  function etiRecheck() {
    if (!LIVE.on || guest() || LIVE.etiChecking) return;
    LIVE.etiChecking = true; LIVE.etiAt = Date.now(); if (route().name === 'me') rerenderKeep();
    liveQueue = liveQueue.then(liveLoad).then(null, function () { LIVE.stale = true; }).then(function () { LIVE.etiChecking = false; if (route().name === 'me' && !UI.sheet) rerenderKeep(); });
  }
  function etiBack(e) {
    if (e.type === 'visibilitychange' && document.hidden) return;
    if (e.type === 'pageshow' && !e.persisted) return;
    if (!LIVE.on || !S || guest() || route().name !== 'me' || UI.sheet || (LIVE.account || {}).eti === 'ok' || Date.now() - (LIVE.etiAt || 0) < 3000) return;
    etiRecheck();
  }
  document.addEventListener('visibilitychange', etiBack); window.addEventListener('pageshow', etiBack);
  // 案内が実際に見えた時に1回だけ数える（同じ画面の描き直しでは数えない）
  function etiCtaWatch() {
    var el = root.querySelector('.eti-cta'); if (!el || UI.etiSeen || typeof IntersectionObserver !== 'function') return;
    var io = new IntersectionObserver(function (l) { if (l.some(function (x) { return x.isIntersecting; })) { io.disconnect(); if (!UI.etiSeen) { UI.etiSeen = 1; track('diagnosis_cta_view', { kind: 'element', source: 'seien_mypage_undiagnosed' }); } } }, { threshold: .5 });
    io.observe(el);
  }
  function liveSelfCard(p, o) {
    var own = !!o.own && !UI.previewAs, card = C.selfCardOf(p.diagnosis), A = LIVE.account || {};
    if (card) {
      // 最終指示（12/22）の並び：ELEMENT TYPE と詳細 → タイプ解説 → 見る人に合わせたレポートの入口 → MY MIRROR → 5つの傾向（5つの傾向の見た目と計算は今のまま）
      // 12/22：MY MIRROR は ELEMENT TYPE のカードの中（レポートの入口の直下・細い区切り線と余白だけ。独立した外枠は付けない）
      var h = '<div class="self-card"' + ' style="--el:' + elColor(card.element) + '">' + liveDiagMain(p, o);
      // MY MIRROR：値と解放の段階はサーバーが記録と購入状態から作ったもの（画面では変えない）。押すと MIRROR AWAKENING
      if (window.SC_MIRROR && p.diagnosis.mirror) { var mmh = window.SC_MIRROR.html(p.diagnosis.mirror); if (mmh) { h += '<hr class="mm-sep">' + mmh; UI.mmPerson = p.id; if (own && p.id === S.me) mmCheckAwaken(p); } }
      h += '</div>';
      h += '<div class="self-card prm-card"' + ' style="--el:' + elInk(card.element, p) + '"><div class="prm5">' + card.params.map(function (x) { return paramRow5({ key: x.key, level: x.level, public: true }); }).join('') + '</div>' +
        '<p class="faint prm5-note">元素診断の回答から、大まかな傾向を5段階で表示しています。左右どちらにも良さがあります。</p>' + typeReadLine(p.diagnosis.label) + '</div>';
      h += reportLine(p, o, true);
      if (!o.own) h += visitorDiagCta(p);
      return h + (o.own ? '' : sharedOfferBlock(p));
    }
    if (own) {
      return etiEmptyCard() + (p.jagan && p.jagan.label ? liveJaganRow(p.jagan) : '<p class="eti-jg"><a href="/jagan/">邪眼診断も無料で受けられます' + I.chev + '</a></p>');
    }
    var none = '<p class="faint">' + esc(p.name) + 'さんの診断結果は、まだ公開されていません。</p>';
    if (o.own) return none;   // 本人の「見え方を確認」：公開ページ（/t/）と同じ文
    return none + visitorDiagCta(p) + sharedOfferBlock(p);
  }
  function etiOnePlace(p, o) {
    if (LIVE.on) return liveSelfCard(p, o);
    var own = !!o.own, edit = own && o.edit && !UI.previewAs;
    var list = C.proofsFor(S, own ? p.id : viewerId(), p.id, recordsOf(p.id)).filter(function (x) { return !own || x.public; });
    var sp = C.splitProofs(S, p.id, list), m = sp.main;
    var prm = C.paramsFor(S, ETI, own ? S.me : viewerId(), p.id).filter(function (x) { return x.public; });
    var tb = reportLine(p, o, true);
    if (!m && !p.diagnosis && !prm.length) return edit ? '<p class="faint">診断タイプや証を表示すると、ここに並びます。</p><button class="btn line small" data-act="proof-edit">' + I.plus + '証を飾る</button> <a class="btn line small" href="#/eticonsent">表示の設定</a>' : '';
    var h = '';
    if (m) {
      var code = m.kind === 'element' ? m.code : '', pv = code && TR ? TR.preview(code, TD && TD.TYPES) : null;
      // 本人が公開に同意した診断の一文（同じタイプの時）を優先。なければタイプ共通の一文
      var own1 = p.diagnosis && p.diagnosis.summary && code && p.diagnosis.typeCode === code ? p.diagnosis.summary : '';
      var nat = m.nation || (p.diagnosis && p.diagnosis.typeCode === code ? p.diagnosis.nation : '') || '';
      var full = code ? C.fullTypeCode(code, nat) : '';
      var sub = m.kind === 'element' ? esc(m.element) + '元素' + (code ? '・' + esc(weaponOf(code)) : '') : esc(m.element) + '・邪眼';
      h += '<button class="eti1-main big" data-act="proof" data-owner="' + esc(p.id) + '" data-rec="' + esc(m.record) + '" aria-label="' + esc(m.element + 'の' + PROOF_KIND[m.kind].ja + '（押すと詳細）') + '">' + proofEmb(m) +
        '<span class="eti1-t"><span class="eti1-k">' + (m.kind === 'element' ? 'ELEMENT TYPE' : 'JAGAN') + (full ? '<i class="eti1-code">' + esc(full) + '</i>' : '') + '</span><b>' + esc(m.label || '') + '</b><span class="eti1-s">' + sub + '</span>' +
        (nat ? '<span class="eti1-nat">' + esc(nat) + '<em>' + esc(C.NATION_MEANING[nat] || '') + '</em></span>' : '') + '</span></button>' +
        (own1 ? '<p class="eti1-line">' + esc(own1) + '</p>' : pv ? voiceHtml(code, pv.sample) : '<p class="eti1-line">' + esc(own ? PROOF_KIND[m.kind].mean : PROOF_KIND[m.kind].mean.replace('あなたの', 'その人の').replace('内に秘めた', 'その人が内に秘めた')) + '</p>');
    } else if (LIVE.on && p.diagnosis && p.diagnosis.label && p.diagnosis.element) h += liveDiagMain(p);
    else if (p.diagnosis) h += etiHead(p);
    // 邪眼診断は本人が「ページに飾る」を選んだ時だけ（名前・元素・異相の名前。コード・購入段階は出さない）
    if (LIVE.on && p.jagan && p.jagan.label) h += liveJaganRow(p.jagan);
    // LIVE：傾向はサーバーが確かめた記録の5段階（点数は来ない）
    if (!prm.length && LIVE.on && p.diagnosis && p.diagnosis.params) prm = C.PARAM_FIVE.filter(function (k) { var v = p.diagnosis.params[k]; return v >= 1 && v <= 5; }).map(function (k) { return { key: k, level: p.diagnosis.params[k], public: true }; });
    // 第12回：傾向は5項目を既定で表示（本人が隠した項目は出さない）。菱形の色は診断の元素の色
    var dEl = (m && m.kind === 'element' && m.element) || (p.diagnosis && p.diagnosis.element) || '';
    if (prm.length) h += '<div class="prm5"' + (dEl ? ' style="--el:' + elInk(dEl, p) + '"' : '') + '>' + prm.map(paramRow5).join('') + '</div><p class="faint prm5-note">元素診断の回答から、大まかな傾向を5段階で表示しています。左右どちらにも良さがあります。</p>';
    if (edit) h += '<div class="eti1-tools"><button class="btn line small" data-act="proof-edit">' + I.edit + '紹介する証</button></div>';
    h += tb;
    if (!own) h += visitorDiagCta(p);
    if (sp.others.length) h += '<details class="self-more eti1-others"><summary>ほかの証を見る（' + sp.others.length + '）</summary><div class="self-proofs">' + sp.others.map(function (pf) {
      return '<button class="sp-tile" data-act="proof" data-owner="' + esc(p.id) + '" data-rec="' + esc(pf.record) + '" aria-label="' + esc(pf.element + 'の' + PROOF_KIND[pf.kind].ja + '・' + C.PROOF_TIER_JA[pf.tier] + '（押すと詳細）') + '">' + proofEmb(pf) + '<b>' + esc(pf.label || '') + '</b><span>' + esc(PROOF_KIND[pf.kind].ja) + '</span></button>';
    }).join('') + '</div></details>';
    return h + (own ? '' : sharedOfferBlock(p));
  }
  // LIVE の「診断から分かる私」：サーバーが確かめた最新（または本人が選んだ）元素診断の記録から。タイプ名からタイプのコード（35種の公開のもの）を引く
  // 35タイプのひと目ラベルと紹介文（js/sc-type-voice.js）。タイプを公開している人にだけ出す
  function voiceOf(code) { var V = window.SCTypeVoice; return V && code ? V.of(code) : null; }
  function voiceHtml(code, fallback) { var v = voiceOf(code); return '<p class="eti1-line">' + esc(v ? v.about : fallback) + '</p>'; }
  function vibeTag(p) {
    var d = p && p.diagnosis, v = d && d.label ? voiceOf(d.typeCode || liveTypeCode(d.label)) : null;
    return v ? '<span class="vibe" data-fe="' + v.el + '"><span class="vh">性格の印象：</span>' + esc(v.label) + '</span>' : '';
  }
  function liveTypeCode(label) {
    var t = TD && TD.TYPES, hit = '';
    if (!t || !label) return '';
    (Array.isArray(t) ? t : Object.keys(t).map(function (k) { return [k, t[k]]; })).forEach(function (e) { if (!hit && e[1] && e[1].name === label) hit = e[0]; });
    return hit;
  }
  // 証の段階：私の記録と同じ購入状態からサーバーが決めた値（diagnosis.tier）。分からない時は診断済みの証（画面で上げない）
  var DIAG_TIERS = { diagnosed: 1, analyzed: 1, complete: 1 };
  function diagTier(d) { return d && DIAG_TIERS[d.tier] === 1 ? d.tier : 'diagnosed'; }
  function liveDiagMain(p, o) {
    var d = p.diagnosis, code = liveTypeCode(d.label), nat = d.nation || '', full = code ? C.fullTypeCode(code, nat) : '';
    var pv = code && TR ? TR.preview(code, TD && TD.TYPES) : null;
    var pf = { kind: 'element', element: d.element, tier: diagTier(d) };
    return '<div class="eti1-main live big">' + proofEmb(pf) +
      '<span class="eti1-t"><span class="eti1-k">ELEMENT TYPE' + (full ? '<i class="eti1-code">' + esc(full) + '</i>' : '') + '</span><b>' + esc(d.label) + '</b><span class="eti1-s">' + esc(d.element) + '元素' + (d.weapon ? '・' + esc(d.weapon) : '') + '</span>' +
      (nat ? '<span class="eti1-nat">' + esc(nat) + '<em>' + esc(C.NATION_MEANING[nat] || '') + '</em></span>' : '') + '</span></div>' +
      (pv && pv.sample ? voiceHtml(code, pv.sample) : '') + (code && reportCta(p, o || {}, code) ? '<div class="eti1-links">' + reportCta(p, o || {}, code) + '</div>' : '');
  }
  function liveJaganRow(j) {
    var el = j.element || '';
    return '<div class="eti1-jagan" style="--c:' + elColor(el) + '">' + proofEmb({ kind: 'jagan', element: el, tier: 'diagnosed' }, 'sm') +
      '<span class="eti1-t"><span class="eti1-k">JAGAN 邪眼診断</span><b>' + esc(j.label) + '</b><span class="eti1-s">' + esc(el) + (j.type ? '・' + esc(j.type) : '') + '</span></span></div>';
  }
  // 元素診断のタイプ解説（公開ページ /type/xxxx）と、そこからそのまま買えるタイプ別レポート（¥1,000）
  // タイプ解説への入口：目立たせず、5つの傾向の下に小さく置く（12/23 運営者の指示）
  function typeReadLine(label) {
    var code = liveTypeCode(label);
    return /^[A-Z]{4}$/.test(code || '') ? '<p class="eti1-more"><a class="eti1-read" href="/type/' + esc(code.toLowerCase()) + '">' + esc(label) + 'のタイプ解説を読む<span aria-hidden="true">›</span></a></p>' : '';
  }
  // 最終指示（12/22）：見る人の状態でレポートの入口を変える。商品は取り違えない
  //   未会員 → タイプ別レポート（35タイプ共通・¥1,000・/type/xxxx#report）。会員 → 相手の解析レポート（12/23 運営者の決定。受付を止めている相手はタイプ別）。本人 → この記録の解析レポート（¥1,000。私の記録の申込・閲覧をそのまま使う）
  //   相手の解析レポートは、本人の購入権とは別の商品・別の権限（docs/starconnect/OTHERS_REPORT_GAP.md）。買っても相手の証・段階は変わらない
  // 本人だけ：この記録で持っている商品 { a, b }。確かめられない時は null（段階は「どちらか片方で 2/3」なので、段階から商品は決められない）
  function mmOwned() { var w = LIVE.on ? (LIVE.account || {}).owned : null; return w && typeof w === 'object' ? { a: w.a === true, b: w.b === true } : null; }
  function reportCtaOf(p, o, code) {
    var own = !!o.own && !UI.previewAs && !guest() && p.id === S.me, A = LIVE.account || {};
    if (own) {
      var rid = String(A.diagnosisRecordId || ''), read = !!(mmOwned() && mmOwned().a);
      var kind = read ? 'self_read' : 'self_buy', href = /^[A-Za-z0-9_-]{1,80}$/.test(rid) ? '/mypage#sc-rec=' + rid + '&p=a&go=1&src=sc_' + kind : '/mypage';
      return read ? { kind: kind, label: '解析レポートを読む', href: href, price: '' } : { kind: kind, label: '解析レポートを購入', href: href, price: '税込 ¥1,000' };
    }
    if (!/^[A-Z]{4}$/.test(code || '')) return null;
    var tk = guest() || UI.previewAs ? 'type_guest' : 'type_member';
    // 会員 → 相手の解析レポート（買っていれば読む）。相手が受付を止めている・販売していない時は、タイプ別レポート
    if (tk === 'type_member' && LIVE.on) {
      if ((A.reportOwned || []).indexOf(p.id) >= 0) return { kind: 'other_read', label: '解析レポートを読む', href: '#/theirreport/' + p.slug, price: '' };
      if (LIVE.reportSalesOpen && (LIVE.repAccept || {})[p.id]) return { kind: 'other_buy', label: p.name + 'さんの解析レポートを購入', href: '#/theirreport/' + p.slug, price: '税込 ¥1,000' };
    }
    return { kind: tk, label: 'タイプ別レポートを購入', href: '/type/' + code.toLowerCase() + '?src=sc_' + tk + '#report', price: '税込 ¥1,000' };
  }
  function reportCta(p, o, code) {
    var c = reportCtaOf(p, o, code);
    if (!c) return '';
    return '<a class="eti1-buy' + (c.price ? '' : ' owned') + '" href="' + esc(c.href) + '" data-cta="' + esc(c.kind) + '">' + esc(c.label) + (c.price ? '<em>' + esc(c.price) + '</em>' : '') + '</a>';
  }
  // MIRROR AWAKENING（MY MIRROR を押した時）。購入の案内は本人だけ（他の人の紋章は見る人の購入で覚醒しない）
  var MM_SEEN = 'sc_mm_tier';
  function mmSheet(pid, celebrate) {
    var p = person(pid), m = p && p.diagnosis && p.diagnosis.mirror;
    if (!m || !window.SC_MIRROR) return;
    // 12/22：解析レポートと完全解析レポートは別の商品。購入の案内は本人だけ（他の人の紋章を見る人の購入では覚醒させない）
    var own = pid === S.me && !guest() && !UI.previewAs, products = [], note = '', compare = '';
    if (own) {
      var rid = String((LIVE.account || {}).diagnosisRecordId || ''), ok = /^[A-Za-z0-9_-]{1,80}$/.test(rid), base = ok ? '/mypage#sc-rec=' + rid : '/mypage';
      var own2 = mmOwned() || { a: false, b: false }, card = function (k, name, price, desc, has, read, go) {
        return { kind: 'mm_' + k + (has ? '_read' : ''), main: k === 'complete', name: name, price: price, owned: has, desc: desc, go: has ? read : go,
          href: ok ? base + '&p=' + (k === 'complete' ? 'b' : 'a') + '&go=1&src=sc_' + (has ? 'self_read' : 'mm_' + k) : base };
      };
      if (m.tier !== 'complete') {
        // 価格は商品ごとに固定（追加 ¥2,000 は廃止済み）。段階は片方で 2/3、両方で 3/3
        products.push(card('analysis', '解析レポート', '税込 ¥1,000', '気質・行動傾向への理解を深める。', own2.a, '解析レポートを読む', '解析を解放する'));
        products.push(card('complete', '完全解析レポート', '税込 ¥3,000', '自己理解を深め、これからの人生に活かす。', own2.b, '完全解析を読む', '完全解析を解放する'));
        compare = '#/shop/insight' + (ok ? '/' + rid : '');
        note = own2.a || own2.b ? (own2.a ? '完全解析レポート' : '解析レポート') + 'もそろうと、最終段階（3/3）に覚醒します。' : 'どちらか1つで 2/3、両方そろうと最終段階（3/3）に覚醒します。';
      } else note = 'すべての段階が覚醒しています。';
    } else note = 'この紋章は' + (p.name || 'この人') + 'さん本人の記録の段階です。';
    openSheet('<div class="sheet-body mm-sheet">' + window.SC_MIRROR.awaken(m, { onlyComplete: own && !!own2 && own2.b && !own2.a, products: products, compare: compare, note: note, celebrate: !!celebrate }) + '</div>');
  }
  // 購入の後に段階が上がった初回だけ、覚醒の演出（本人の端末だけ・記録ごと）
  function mmCheckAwaken(p) {
    var m = p && p.diagnosis && p.diagnosis.mirror; if (!m || !window.SC_MIRROR) return;
    var rank = { diagnosed: 1, analyzed: 2, complete: 3 }, key = (LIVE.account || {}).diagnosisRecordId || '', seen = {};
    try { seen = JSON.parse(localStorage.getItem(MM_SEEN) || '{}') || {}; } catch (e) { seen = {}; }
    var prev = seen[key];
    seen[key] = m.tier; try { localStorage.setItem(MM_SEEN, JSON.stringify(seen)); } catch (e) { /* 演出だけ */ }
    if (prev && (rank[m.tier] || 0) > (rank[prev] || 0)) setTimeout(function () { mmSheet(p.id, true); }, 300);
  }
  function paramRow5(x) {
    var d = C.PARAM_SHOW[x.key];
    return '<div class="p5' + (x.public ? '' : ' off') + '"><span class="p5-lr"><span>' + esc(d.left) + '</span><b class="p5-n">' + esc(d.name) + (x.public ? '' : '<em>非公開</em>') + '</b><span>' + esc(d.right) + '</span></span>' +
      '<span class="p5-track" role="img" aria-label="' + esc(d.left + 'と' + d.right + 'の間の5段階のうち' + x.level + '段階目') + '">' + [1, 2, 3, 4, 5].map(function (n) { return '<i class="' + (n === x.level ? 'on' : '') + '"></i>'; }).join('') + '</span></div>';
  }
  // 第12回：見る人の状態で入口を変える（診断済み＝二人の共通点・未診断＝無料で診断）
  function visitorDiagCta(p) {
    var mine = guest() ? [] : recordsOf(S.me).filter(function (r) { return r.kind === 'eti'; });
    if (mine.length) return '<a class="eti-compat" href="#/compat/' + esc(p.slug) + '" data-auth><span class="t"><b>二人の共通点を見る</b></span>' + I.chev + '</a>';
    if (LIVE.on && !guest() && etiOwnState() !== 'none') return '';   // 診断済み・保存待ち・確かめられない時は、もう一度の診断をすすめない
    return '<button class="eti-compat diag-cta" data-act="proof-go" data-step="diagnose" data-kind="element"><span class="t"><b>あなたは何元素？ 無料で診断する</b><span>100問・登録なしで受けられます</span></span>' + I.chev + '</button>';
  }
  function etiSection(p, o) {
    if (!F('eti_individual')) return etiOnePlace(p, o);
    if (o.own) {
      var mine = C.readEti(S, ETI, p.id, p.id), e = C.etiOf(S, p.id);
      if (!mine.ok) return '<p class="muted">元素診断（100問）の記録から作ります。' + (e.source === 'self' ? '自分で選んだタイプからは作りません。' : e.source === 'v1' ? '旧版の診断からは作りません。' : '') + '</p>';
      return (p.diagnosis ? etiHead(p) : '') + '<p class="prose">' + esc(mine.intro.intro) + '</p>' +
        '<div class="eti-own"><span class="state ' + (e.consent.paid ? 'on' : '') + '">' + (e.consent.paid ? '詳細を提供中' : '詳細は非公開') + '</span><a class="btn line small" href="#/eti/' + esc(p.slug) + '">内容を確認（無料）</a><a class="btn line small" href="#/eticonsent">提供の設定</a></div>';
    }
    var viewer = viewerId(), st = C.etiStatus(S, ETI, p.id, viewer);
    if (!st.ok || (!st.typeVisible && !st.intro)) return '';
    var r = C.readEti(S, ETI, viewer, p.id);
    var h = (st.typeVisible && p.diagnosis ? etiHead(p) : '') + (st.intro ? '<p class="prose">' + esc(st.intro.intro) + '</p>' : '');
    if (r.withdrawn) return h + '<div class="notice">' + I.info + '<span>' + esc(r.refundNote) + '</span></div>';
    if (r.chapters.length) h += '<a class="eti-open" href="#/eti/' + esc(p.slug) + '">' + I.book + '<span class="t"><b>' + (r.tier === 'eti_deep' ? '完全なETI情報' : '詳細なETI情報') + '</b><span>購入済み・' + r.chapters.length + '章</span></span>' + I.chev + '</a>';
    if (st.sellable || r.tier) {
      h += '<div class="lk-list">' + lockRows(r.locked.detail) + (r.locked.deep.length ? '<p class="mini">完全版で加わる章</p>' + lockRows(r.locked.deep) : '') + '</div>' + etiCta(p, r);
    }
    return h + typeReportBlock(p, o);
  }

  // 読む画面（本人は無料で全文を確認。他の人は購入した段階まで）
  V.eti = function (slug) {
    var who = C.personBySlug(S, slug);
    if (!who) return V.p(slug);
    var viewer = viewerId(), self = viewer === who.id;
    var p = C.publicProfile(S, who.id, viewer) || (self ? C.publicProfile(Object.assign({}, S, { people: Object.assign({}, S.people, (function () { var o = {}; o[who.id] = Object.assign({}, who, { published: true }); return o; })()) }), who.id, who.id) : null);
    var r = C.readEti(S, ETI, viewer, who.id);
    if (!p || (!self && !r.ok && !r.tier)) return { title: 'ETI情報', back: '#/p/' + slug, body: '<div class="page">' + emptyState(I.lock, errText(r.error || 'not_found')) + '</div>' };
    if (!self) track('eti_preview', { tier: r.tier || 'free' });
    var h = '<div class="page eti-page"' + pac(p) + '><p class="kicker">ETI INSIGHT</p><h1 class="ttl">' + esc(p.name) + 'さんのETI情報</h1>' + (p.diagnosis ? etiHead(p) : '');
    if (self) h += '<div class="notice">' + I.eye + '<span>あなたの診断（100問）から作った内容です。購入した人には、この内容が表示されます。数値や回答は表示されません。</span></div>';
    if (r.intro) h += '<p class="prose lead">' + esc(r.intro.intro) + '</p>';
    if (r.withdrawn) h += '<div class="notice">' + I.info + '<span>' + esc(r.refundNote) + '</span></div>';
    h += r.chapters.map(function (c) {
      return '<section class="eti-ch"><h2>' + esc(c.title) + '</h2>' + c.lines.map(function (l) { return '<p>' + esc(l.text) + (l.basis.length ? '<span class="basis">' + esc(l.basis.join('・')) + '</span>' : '') + '</p>'; }).join('') + '</section>';
    }).join('');
    if (!self && (r.sellable || r.tier) && !r.withdrawn) h += (r.locked.detail.length || r.locked.deep.length ? '<div class="lk-list">' + lockRows(r.locked.detail.concat(r.locked.deep)) + '</div>' : '') + etiCta(p, r);
    h += '<p class="faint">傾向の説明です。医療・心理の診断や、採用・人柄の優劣を決めるものではありません。本人の希望は直接確認してください。転載・嫌がらせ・選別への利用は禁止です。</p>' +
      '<p class="faint">規則の版 ' + esc(r.ruleVersion || ETI.ruleVersion) + '・同じ診断からは同じ文章になります。</p></div>';
    return { title: 'ETI情報', back: self ? '#/profile' : '#/p/' + slug, body: h, accent: litAccent(p) };
  };

  // 初回の連携と同意（購入のたびに本人へ確認はしない。ここで明確に選んでもらう）
  V.eticonsent = function () {
    if (needAuth('#/eticonsent')) return null;
    var m = me(), e = C.etiOf(S, m.id), rec = ETI.people[m.id], ver = S.eti.consentVersion;
    var row = function (k, label, sub, dis) { return '<div class="setting"><span class="t"><b>' + label + '</b><span>' + sub + '</span></span>' + toggle('c_' + k, e.consent[k], ' data-consent="' + k + '"' + (dis ? ' disabled' : '')) + '</div>'; };
    if (!F('eti_individual')) {
      var tc = m.diagnosis && m.diagnosis.typeCode;
      return { title: 'タイプの表示', back: F('interaction') ? '#/profile' : '#/archive', body: '<div class="page"><p class="kicker">ETI</p><h1 class="ttl">診断タイプの表示</h1>' +
        (tc ? '<div class="tr-top"><span class="tr-emb"' + pac(m) + '>' + EMB.eti + '</span><div><b>' + esc(typeName(tc)) + '</b><span>' + esc((TD.TYPES[tc] || {}).keywords || '') + '</span></div></div>' : '') +
        '<form class="panel" id="consentForm">' + row('show', '診断タイプを公開ページに表示', 'タイプ名と三語だけ') + row('match', '相性で、診断の傾向を比べる', '双方が許可した相手とだけ。段階・数値は相手に見せません') + '</form>' +
        (C.paramsFor(S, ETI, m.id, m.id).length ? '<div class="panel"><div class="setting"><span class="t"><b>公開する傾向の指標</b><span>' + C.paramsFor(S, ETI, m.id, m.id).filter(function (x) { return x.public; }).length + ' 件を公開中</span></span><button class="btn line small" data-act="param-edit">選ぶ</button></div></div>' : '') +
        '<p class="muted">表示すると、見る人が「この人への理解を深める」から、タイプ共通の特性レポート（' + yen(TR.PRICE_JPY) + '）を読めます。</p>' +
        '<p class="faint">あなたの回答・数値・記録は使いません。同じタイプの人には同じ内容が表示されます。表示はいつでも止められます。</p></div>' };
    }
    var h = '<div class="page"><p class="kicker">ETI</p><h1 class="ttl">ETI情報の提供</h1>' +
      '<div class="panel consent-box"><p>診断結果から作成した性格・行動・価値観の解説を、他の利用者が有料で閲覧できるようにします。<b>生回答やスコアは提供しません。</b></p>' +
      '<dl class="facts"><dt>内容</dt><dd>詳細（' + ETI.chapters.detail.length + '章）・完全（+' + ETI.chapters.deep.length + '章）' + (rec ? '　<a href="#/eti/' + esc(m.slug) + '">確認する（無料）</a>' : '') + '</dd>' +
      '<dt>提供先</dt><dd>購入したログイン中の利用者</dd><dt>目的</dt><dd>相手を理解し、尊重して関わるため</dd>' +
      '<dt>含まない</dt><dd>生回答・数値・自己解析／完全解析の本文・邪眼診断</dd>' +
      '<dt>停止</dt><dd>いつでも。停止後は新しい購入を止め、購入済みの人への表示も止めます。返金の扱いは本番前に確定します。</dd><dt>版</dt><dd>' + esc(ver) + '</dd></dl></div>';
    if (!rec) h += '<div class="notice">' + I.info + '<span>' + esc(errText(e.source === 'self' ? 'self_selected' : e.source === 'v1' ? 'old_version' : 'no_diagnosis')) + '</span></div>';
    h += '<form class="panel" id="consentForm">' + row('show', '診断タイプを表示', '公開ページにタイプ名を出す') + row('intro', '無料の個別紹介', '短い紹介文を誰でも読める', !e.consent.show) + row('match', '相性・高度な検索に使う', '双方が許可した時だけ') + '</form>';
    if (e.consent.paid) h += '<div class="panel"><div class="setting"><span class="t"><b>有料のETI情報</b><span>提供中（' + esc(e.consent.version) + '）</span></span><button class="btn line small" data-act="eti-stop">提供を停止</button></div></div>';
    else if (e.adult !== true) h += '<div class="notice">' + I.lock + '<span>成年の確認ができていないため、有料の提供は選べません。年齢はどこにも公開されません。</span></div>';
    else if (rec && e.consent.show) h += '<div class="panel"><label class="check"><input type="checkbox" id="etiAgree"> 内容・提供先・停止の扱いを確認しました</label><button class="btn block" data-act="eti-start" disabled>有料の提供を始める</button></div>';
    h += '<p class="faint">同意しなくても、旅人カードと公開ページはそのまま使えます。診断をやり直した時や、提供する内容が大きく変わる時は、あらためて確認します。</p></div>';
    return { title: 'ETI情報の提供', back: F('interaction') ? '#/profile' : '#/archive', body: h };
  };

  // ETI情報の購入（テスト決済の模擬）
  V.etibuy = function (id) {
    var p = S.etiPurchases.filter(function (x) { return x.id === id && x.buyer === S.me; })[0];
    if (!p) return { title: '購入', back: '#/me', body: '<div class="page">' + emptyState(I.lock, errText('forbidden')) + '</div>' };
    var sub = person(p.subject), pr = C.PRODUCTS[p.product];
    if (p.status === 'paid') { setTimeout(function () { go('#/eti/' + sub.slug); }, 0); return null; }
    var chapters = p.product === 'eti_deep' ? ETI.chapters.detail.concat(ETI.chapters.deep) : ETI.chapters.detail;
    var h = '<div class="page"><p class="kicker">CHECKOUT</p><h1 class="ttl">購入内容の確認</h1><div class="panel">' +
      '<dl class="facts"><dt>商品</dt><dd>' + esc(pr.ja) + '（' + esc(pr.en) + '）' + (p.upgrade ? '・差額' : '') + '</dd><dt>相手</dt><dd>' + esc(sub.name) + 'さん</dd><dt>内容</dt><dd>' + esc(chapters.map(function (c) { return c.title; }).join('・')) + '</dd>' +
      '<dt>お支払い</dt><dd>1回のみ（自動の更新なし）</dd><dt>含まない</dt><dd>生回答・数値・自己解析／完全解析の本文・邪眼診断</dd></dl><hr class="rule">' +
      '<div class="total"><span class="muted">税込総額</span><span class="price">' + yen(p.amountJPY) + '</span></div>' +
      '<p class="faint">転載・嫌がらせ・選別への利用は禁止です。相手が提供を停止した場合、本文の表示は止まります。</p></div>';
    if (p.status === 'refund_due') return { title: '購入', back: '#/p/' + sub.slug, body: h + '<div class="notice">' + I.info + '<span>手続きの途中で相手が提供を停止したため、購入は成立しませんでした。返金の対象です（デモでは処理しません）。</span></div></div>' };
    if (p.status === 'canceled') return { title: '購入', back: '#/p/' + sub.slug, body: h + '<div class="notice">' + I.info + '<span>キャンセルしました。</span></div></div>' };
    if (p.paying) return { title: '購入', body: h + '<div class="notice">' + I.clock + '<span>確定の通知を待っています…</span></div></div>' };
    return { title: '購入', back: '#/p/' + sub.slug, body: h + '<div class="notice">' + I.info + '<span>テスト決済の模擬です。実際の請求は起きません。<span class="tag mock">模擬</span></span></div>' +
      '<button class="btn block" data-act="eti-pay" data-id="' + esc(p.id) + '">テスト決済で支払う（' + yen(p.amountJPY) + '）</button><button class="btn line block" data-act="eti-cancel" data-id="' + esc(p.id) + '">キャンセルする</button></div>' };
  };

  // ETI の説明（入口の「他者理解」から）
  V.etiinfo = function () {
    if (!F('eti_individual')) {
      return { title: 'ETI特性レポート', back: guest() ? '#/card' : '#/me', body: '<div class="page"><p class="kicker">ETI TYPE REPORT</p><h1 class="ttl">この人への理解を深める</h1><div class="eti-hero">' + EMB.eti + '</div>' +
        trChapters() + '<div class="tri two"><div><b>35</b><span>タイプ</span></div><div><b>' + yen(TR.PRICE_JPY) + '</b><span>タイプごとに1回</span></div></div>' +
        '<p class="tr-note">' + esc(TR.DISCLAIMER) + '</p>' +
        '<a class="btn block" href="#/p/toru">見本の旅人のページで見る</a><a class="btn line block" href="#/shop/type">タイプを選んで購入</a>' + selfCta('etiinfo') + '</div>' };
    }
    var h = '<div class="page"><p class="kicker">ETI</p><h1 class="ttl">ETI情報</h1><div class="eti-hero">' + EMB.eti + '</div>' +
      '<div class="tri"><div><b>無料</b><span>タイプと短い紹介</span></div><div><b>' + yen(C.PRODUCTS.eti_insight.priceJPY) + '</b><span>詳細（6章）</span></div><div><b>' + yen(C.PRODUCTS.eti_deep.priceJPY) + '</b><span>完全（11章）</span></div></div>' +
      '<p class="muted">元素診断の100問の回答から、その人ごとに作る性格・行動・価値観の解説です。同じタイプでも、回答が違えば内容が変わります。</p>' +
      '<p class="faint">本人が提供に同意した旅人だけ。数値や回答は表示しません。</p>' +
      '<a class="btn block" href="#/p/toru">見本の旅人で見る</a><a class="btn line block" href="#/compare">同じタイプの二人を比べる（確認用）</a>' + selfCta('etiinfo') + '</div>';
    return { title: 'ETI情報', back: guest() ? '#/card' : '#/me', body: h };
  };
  // 同じタイプ（透徹者）の二人の比較（確認用。見本の旅人の、同意済みの内容だけ）
  V.compare = function () {
    var a = ETI.people.B, b = ETI.people.S6;
    var col = function (id, rec) {
      var p = person(id);
      return '<div class="cmp-col"' + pac(p) + '><b class="cmp-n">' + esc(p.name) + '</b><span class="faint">' + esc(rec.typeName) + '</span><p class="prose">' + esc(rec.free.intro) + '</p>' +
        rec.detail.filter(function (c) { return c.id === 'values' || c.id === 'communication'; }).map(function (c) { return '<p class="mini">' + esc(c.title) + '</p>' + c.lines.map(function (l) { return '<p class="small-p">' + esc(l.text) + '<span class="basis">' + esc(l.basis.join('・')) + '</span></p>'; }).join(''); }).join('') + '</div>';
    };
    var h = '<div class="page"><p class="kicker">SAME TYPE</p><h1 class="ttl">同じ透徹者でも</h1><p class="muted">タイプは同じでも、100問の回答が違えば文章が変わります。文の後ろは、その文の根拠です（数値は出しません）。</p>' +
      '<div class="cmp">' + col('B', a) + col('S6', b) + '</div><p class="faint">確認用の画面です。澪の内容は本人確認の表示、透は見本の旅人（提供に同意済みの想定）です。</p></div>';
    return { title: '同じタイプの比較', back: '#/etiinfo', body: h };
  };

  // ---------- 商品と購入の管理（模擬） ----------
  V.plans = function () {
    var sub = !guest() && S.subscriptions[S.me], member = !guest() && C.isMember(S, S.me);
    var P = C.PRODUCTS;
    var item = function (key, content, term, state, extra) {
      var p = P[key];
      return '<div class="plan"><div class="plan-h"><b>' + esc(p.ja) + '</b>' + (p.en ? '<span class="en">' + esc(p.en) + '</span>' : '') + '<span class="price">' + yen(p.priceJPY) + (key === 'discovery' ? '<small>／月</small>' : '') + '</span></div>' +
        '<dl class="facts"><dt>内容</dt><dd>' + content + '</dd><dt>期間</dt><dd>' + term + '</dd><dt>状態</dt><dd>' + state + '</dd></dl>' + (extra || '') + '</div>';
    };
    var my = guest() ? [] : S.etiPurchases.filter(function (x) { return x.buyer === S.me && x.status === 'paid'; });
    var myRes = guest() ? [] : S.purchases.filter(function (x) { return x.buyer === S.me && x.status === 'paid'; });
    var h = '<div class="page"><p class="kicker">PLANS</p><h1 class="ttl">商品と購入の管理</h1><p class="faint">価格・名称は仮です。すべてテスト決済の模擬で、実際の請求は起きません。</p>';
    h += item('discovery', '価値観・行動の近さ・補い合う可能性で探す／理由の表示／条件の保存／詳細相性 1日1件（日本時間）', '1か月ごとに更新', member ? (sub.status === 'active' ? '会員中（次回 ' + esc(sub.periodEnd) + '）' : '解約済み（' + esc(sub.periodEnd) + ' まで利用可）') : '未加入',
      guest() ? '<a class="btn line block" href="#/login">ログインして加入</a>' : sub && sub.status === 'active' ? '<button class="btn line block" data-act="sub-cancel">解約する（期間の終わりまで使えます）</button>' : '<button class="btn block" data-act="subscribe">会員になる（模擬）</button>');
    h += item('eti_insight', '相手1人の詳細なETI情報（6章）', '購入後、相手が提供を続けている間', my.filter(function (x) { return x.product === 'eti_insight'; }).length + ' 人分');
    h += item('eti_deep', '詳細＋5章。詳細を購入済みなら差額 ' + yen(P.eti_deep.upgradeJPY), '同上', my.filter(function (x) { return x.product === 'eti_deep'; }).length + ' 人分');
    h += item('resonance', '二人の相性解析（双方が許可した情報だけ）', '購入後いつでも', myRes.length + ' 組');
    h += '<div class="plan"><div class="plan-h"><b>既存の商品</b></div><dl class="facts"><dt>' + esc(P.self_insight.ja) + '</dt><dd>' + yen(P.self_insight.priceJPY) + '</dd><dt>' + esc(P.self_complete.ja) + '</dt><dd>' + yen(P.self_complete.priceJPY) + '</dd></dl><p class="faint">価格・権限は変更していません。</p></div>';
    h += '<h2 class="sec-title">返金について（仮）</h2><p class="faint">デジタル内容のため、購入後の返金は原則行いません。相手の提供停止や決済の失敗など、こちらの事情で読めない場合は返金します。条件は本番前に法務の確認を経て確定します。</p>';
    if (!guest()) {
      var hist = S.etiPurchases.filter(function (x) { return x.buyer === S.me; }).map(function (x) { return { t: C.PRODUCTS[x.product].ja + '・' + person(x.subject).name, a: x.amountJPY, st: x.status, href: x.status === 'paid' ? '#/eti/' + person(x.subject).slug : x.status === 'pending' ? '#/etibuy/' + x.id : '' }; })
        .concat(S.purchases.filter(function (x) { return x.buyer === S.me; }).map(function (x) { return { t: '相性解析・' + person(x.subject).name, a: x.amountJPY, st: x.status, href: x.status === 'paid' ? '#/report/' + x.id : '' }; }))
        .concat(S.cosmeticOrders.filter(function (x) { return x.who === S.me; }).map(function (x) { return { t: '装飾・' + (C.cosmetic(x.item) || {}).name, a: x.amountJPY, st: x.status, href: '#/collection' }; }));
      var stl = { paid: '購入済み', pending: '確定待ち', canceled: 'キャンセル', refund_due: '返金対象' };
      h += '<h2 class="sec-title">購入履歴</h2>' + (hist.length ? '<div class="flist">' + hist.map(function (x) { return '<div class="frow">' + (x.href ? '<a href="' + esc(x.href) + '">' : '<span class="a">') + '<span class="t"><b>' + esc(x.t) + '</b><span>' + yen(x.a) + '・' + (stl[x.st] || x.st) + '</span></span>' + (x.href ? I.chev + '</a>' : '</span>') + '</div>'; }).join('') + '</div>' : '<p class="faint">まだありません。</p>');
    }
    return { title: '商品と購入', back: guest() ? '#/card' : '#/settings', body: h + '</div>' };
  };

  // ---------- 高度な相性検索（会員） ----------
  function discoveryBlock() {
    if (guest()) return '<a class="disc-teaser" href="#/plans">' + EMB.others + '<span class="t"><b>ETI DISCOVERY</b><span>価値観・行動の近さ・補い合う可能性で探す</span></span><span class="price">' + yen(C.PRODUCTS.discovery.priceJPY) + '<small>／月</small></span></a>';
    if (!C.isMember(S, S.me)) return '<a class="disc-teaser" href="#/plans">' + EMB.others + '<span class="t"><b>ETI DISCOVERY</b><span>価値観・行動の近さ・補い合う可能性で探す</span></span><span class="price">' + yen(C.PRODUCTS.discovery.priceJPY) + '<small>／月</small></span></a>';
    var q = UI.s, modes = [['similar', '価値観が近い'], ['behavior', '行動が近い'], ['complement', '補い合う']];
    var r = C.advancedSearch(S, ETI, S.me, q.dmode, { time: q.dtime, page: q.dpage });
    var h = '<div class="disc"><div class="disc-h">' + EMB.others + '<b>ETI DISCOVERY</b><span class="tag">会員</span></div>' +
      '<div class="seg3">' + modes.map(function (x) { return '<button data-dmode="' + x[0] + '" aria-pressed="' + (q.dmode === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="row wrap"><button class="chip" data-act="dtime" aria-pressed="' + !!q.dtime + '">時間帯も合う</button><button class="chip" data-act="save-search">' + I.plus + 'この条件を保存</button></div>';
    if (!r.ok) h += emptyState(I.info, errText(r.error));
    else if (!r.results.length) h += emptyState(I.compass, '条件に合う旅人がいません。');
    else {
      h += '<p class="faint">' + r.total + '人' + (r.total > r.perPage ? '（' + (r.page + 1) + 'ページ目）' : '') + '</p><div class="tlist">' + r.results.map(function (x) {
        var p = x.profile;
        return '<a class="trow tall" href="#/p/' + esc(p.slug) + '"' + pac(p) + '><span class="thumb" style="background-image:url(\'' + esc(cardSrc(p)) + '\')"></span><span class="t"><b>' + esc(p.name) + '<small>' + esc(subLabel(p)) + '</small>' + (p.sample ? '<span class="tag">見本</span>' : '') + '</b>' +
          x.diagnosisReasons.map(function (t) { return '<span class="why diag">' + esc(t) + '</span>'; }).join('') + x.observedReasons.map(function (t) { return '<span class="why obs">' + esc(t) + '</span>'; }).join('') + '</span>' + I.chev + '</a>';
      }).join('') + '</div>' + (r.total > (r.page + 1) * r.perPage ? '<button class="btn line block" data-act="dpage">次の20人</button>' : '');
      h += '<p class="faint"><span class="why diag">診断の傾向</span><span class="why obs">公開情報</span>　' + esc(r.note) + '</p>';
    }
    var saved = S.savedSearches.filter(function (x) { return x.who === S.me; });
    if (saved.length) h += '<p class="mini">保存した条件</p><div class="chips">' + saved.map(function (x) { return '<button class="chip" data-dmode="' + esc(x.mode) + '" data-dtime="' + (x.time ? 1 : 0) + '">' + esc((modes.filter(function (m) { return m[0] === x.mode; })[0] || [0, x.mode])[1]) + (x.time ? '・時間帯' : '') + '</button>'; }).join('') + '</div>';
    return h + '</div>';
  }

  // ---------- 相性解析（会員の1日1件・単品） ----------
  function reportHtml(R, sub, note) {
    return '<div class="page"><div class="pair">' + av(me(), 'md') + '<span class="pair-line"></span>' + av(sub, 'md') + '</div><p class="eyebrow-s gold center">ETI RESONANCE</p><h1 class="ttl center">' + esc(R.title) + '</h1><p class="muted center">根拠：' + esc(R.basis) + '</p><div class="panel">' +
      '<div class="report-sec"><p class="eyebrow-s">合いやすい場面</p><p>' + esc(R.good) + '</p></div>' +
      '<div class="report-sec"><p class="eyebrow-s">違いが出る場面</p><p>' + esc(R.differ) + '</p></div>' +
      '<div class="report-sec"><p class="eyebrow-s">調整のしかた</p><p>' + esc(R.adjust) + '</p></div>' +
      '<div class="report-sec"><p class="eyebrow-s">誘い文</p><div class="qa"><p>' + esc(R.invite) + '</p></div><button class="btn line small" data-act="copy-text" data-text="' + esc(R.invite) + '">文をコピー</button></div></div>' +
      '<p class="faint">' + esc(note) + '</p><a class="btn line block" href="#/reports">解析レポートへ</a></div>';
  }
  V.resonance = function (slug) {
    var who = C.personBySlug(S, slug);
    if (!who || guest()) return { title: '相性解析', back: '#/search', body: '<div class="page">' + emptyState(I.lock, errText('forbidden')) + '</div>' };
    var r = C.readResonance(S, S.me, who.id);
    if (!r.ok) return { title: '相性解析', back: '#/compat/' + slug, body: '<div class="page"><div class="notice">' + I.lock + '<span>' + esc(errText(r.error)) + '</span></div></div>' };
    return { title: '相性解析', back: '#/compat/' + slug, body: reportHtml(r.report, who, '会員の詳細相性で開いた内容です。会員期間中は読み返せます（仮仕様）。') };
  };

  // ---------- 安全（ブロック・ミュート・通報） ----------
  function safetySheet(id) {
    var p = person(id), blocked = S.blocks.some(function (b) { return b.by === S.me && b.target === id; }), muted = C.isMuted(S, S.me, id);
    openSheet('<h2 class="sheet-t">' + esc(p.name) + 'さん</h2><div class="list">' +
      '<button class="frow as-btn" data-act="mute" data-to="' + esc(id) + '"><span class="sq">' + I.eyeOff + '</span><span class="t"><b>' + (muted ? '非表示を解除' : '非表示') + '</b><span>紹介と届いた反応に出しません。相手には伝わりません</span></span></button>' +
      '<button class="frow as-btn" data-act="block" data-to="' + esc(id) + '"><span class="sq">' + I.x + '</span><span class="t"><b>' + (blocked ? 'ブロックを解除' : 'ブロック') + '</b><span>お互いのページ・ハート・スター・購入を止めます</span></span></button>' +
      '<button class="frow as-btn" data-act="report-open" data-to="' + esc(id) + '"><span class="sq">' + I.info + '</span><span class="t"><b>通報</b><span>運営が確認します。通報したことは相手に伝わりません</span></span></button></div>' +
      '<button class="btn line block" data-act="close-sheet">閉じる</button>');
  }
  // 通報：理由を選ぶ → 内容を確かめる → 送る → 受付番号。送れなかった時は入力を残す。通報した人の情報は相手に出さない
  function reportSheet(id, d) {
    var p = person(id), pp = C.publicProfile(S, id, viewerId()) || {}, xh = C.xHandleOf(pp); d = UI.rep = d || { to: id, x: xh, reason: '', note: '', contact: '' };
    openSheet('<form id="abuseForm" class="rp"><h2 class="sheet-t">星縁運営への通報</h2><div class="rp-who">' + pav(id, 'md') + '<p><b>' + esc(p.name) + '</b>' + (d.x ? '<span>' + esc(d.x) + '</span>' : '') + '</p></div>' +
      '<fieldset class="rp-r"><legend>どのような状況ですか？</legend>' + Object.keys(C.PAGE_REPORT_REASONS).map(function (k) { return '<label><input type="radio" name="reason" value="' + k + '"' + (d.reason === k ? ' checked' : '') + '><span>' + esc(C.PAGE_REPORT_REASONS[k]) + '</span></label>'; }).join('') + '</fieldset>' +
      '<label class="field"><span>補足 <em>任意・300字まで</em></span><textarea name="note" rows="3" maxlength="300" placeholder="公開情報だけで説明できます">' + esc(d.note) + '</textarea></label>' +
      '<label class="field"><span>返信が必要な時の連絡先 <em>任意</em></span><input name="contact" maxlength="200" autocomplete="off" value="' + esc(d.contact) + '" placeholder="メールアドレスなど"></label>' +
      '<p class="faint">通報者の名前は相手に表示されません。身分証・DMの画像・パスワードは送らないでください。</p><p class="rp-err" role="alert"></p>' +
      '<button class="btn block" type="submit">通報内容を確認する</button><button type="button" class="btn quiet block" data-act="close-sheet">やめる</button></form>');
  }
  function reportConfirmSheet() {
    var d = UI.rep, p = person(d.to);
    openSheet('<div class="rp"><h2 class="sheet-t">この内容で送りますか？</h2><dl class="facts"><dt>対象</dt><dd>' + esc(p.name) + (d.x ? ' ' + esc(d.x) : '') + '</dd><dt>理由</dt><dd>' + esc(C.PAGE_REPORT_REASONS[d.reason]) + '</dd>' + (d.note ? '<dt>補足</dt><dd class="pre">' + esc(d.note) + '</dd>' : '') + (d.contact ? '<dt>連絡先</dt><dd>' + esc(d.contact) + '</dd>' : '') + '</dl>' +
      '<p class="rp-err" role="alert"></p><button class="btn block" data-act="rep-send">星縁に通報する</button><button class="btn quiet block" data-act="rep-edit">入力に戻る</button></div>');
  }
  function reportSend(el) {
    var d = UI.rep; if (!d) return; var t = person(d.to), er = document.querySelector('#sheet .rp-err'); el.disabled = true;
    var done = function (no) {
      openSheet('<div class="rp"><h2 class="sheet-t">通報を受け付けました</h2><p>受付番号</p><p class="rp-no">' + esc(no) + '</p><p class="faint">運営が確認します。相手には伝わりません。ブロックは別の操作です。</p>' +
        (d.reason === 'impersonate' || d.reason === 'x_unauthorized' ? '<p class="faint">Xの中にも偽のアカウントがある場合は、<a href="https://help.x.com/ja/safety-and-security/report-x-impersonation" target="_blank" rel="noopener noreferrer">Xの公式窓口</a>にも報告してください。星縁からXへは送りません。</p>' : '') +
        '<button class="btn line block" data-act="block" data-to="' + esc(d.to) + '">この人をブロックする</button><button class="btn quiet block" data-act="close-sheet">閉じる</button></div>'); UI.rep = null;
    };
    if (!LIVE.on) { commit(function (s) { return C.reportAbuse(s, s.me, d.to, C.REPORT_REASONS[d.reason] ? d.reason : 'other', d.note, opId()); }); done('見本'); return; }
    var b = { slug: t.slug, reason: d.reason }; if (d.note) b.note = d.note; if (d.contact) b.contact = d.contact; if (d.x) b.x = d.x;
    liveApi('page-report', b).then(function (x) { if (!x.j || !x.j.ok) throw new Error((x.j && x.j.error) || ''); done(x.j.receipt); })
      .catch(function (e) { el.disabled = false; if (er) er.textContent = (ERR[e.message] || '送信できませんでした。') + ' 入力した内容は残っています。'; });
  }
  // ---------- X の登録（12/23）：任意の手入力。同じ欄を、プロフィール編集・公開準備・X の編集で使う ----------
  function xInfo(m) { var A = LIVE.account || {}, l = (m.links || []).filter(function (x) { return x.kind === 'x'; })[0]; return { h: C.xHandleOf(m), raw: l ? l.handle : '', scope: C.xScope(m), held: !!(LIVE.on && A.xHeld) }; }
  function xScopeText(v) { return C.X_VIS[v] || (v === 'private' ? '非表示' : '相互リンクの人まで'); }
  function xNote(h, v) { return v === 'hidden' ? '@' + h + ' は保存しますが、どこにも表示しません。' : v === 'connected' ? '@' + h + ' を、お互いにスターを送り合った旅の仲間にだけ表示します。ご自身のXかご確認ください。' : '@' + h + ' をあなたのページとつながり欄に表示します。ご自身のXかご確認ください。'; }
  function xField(m, draft) {
    var x = xInfo(m), v = draft && 'sns_x' in draft ? draft.sns_x : x.h || x.raw, c = C.cleanX(v), known = !!C.X_VIS[x.scope], sel = draft && draft.xVis !== undefined ? draft.xVis : x.h ? (known ? x.scope : '') : 'public';
    return '<div class="xf" data-old="' + esc(x.h) + '"><input name="sns_x" maxlength="200" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="url" aria-label="X" value="' + esc(v) + '" placeholder="@ユーザー名 または XのプロフィールURL">' +
      '<p class="xf-e" role="alert">' + (v && !c.ok ? esc(errText(c.error)) : '') + '</p><div class="xf-m"' + (c.handle ? '' : ' hidden') + '><a class="xf-go" target="_blank" rel="noopener noreferrer" href="' + (c.handle ? 'https://x.com/' + esc(c.handle) : '#') + '">リンク先を確認 ↗</a>' +
      '<label class="xf-v"><span>公開範囲</span><select name="xVis">' + (known || !x.h ? '' : '<option value=""' + (sel === '' ? ' selected' : '') + '>今までどおり（' + esc(xScopeText(x.scope)) + '）</option>') + Object.keys(C.X_VIS).map(function (k) { return '<option value="' + k + '"' + (sel === k ? ' selected' : '') + '>' + esc(C.X_VIS[k]) + '</option>'; }).join('') + '</select></label>' +
      '<p class="faint xf-n">' + (c.handle ? esc(xNote(c.handle, sel || x.scope)) : '') + '</p></div></div>';
  }
  document.addEventListener('input', function (e) {
    var t = e.target, w = t && t.closest && t.closest('.xf'); if (!w) return;
    var i = w.querySelector('[name="sns_x"]'), v = w.querySelector('[name="xVis"]'), c = C.cleanX(i.value), er = w.querySelector('.xf-e'), m = w.querySelector('.xf-m');
    if (c.ok) er.textContent = ''; m.hidden = !c.handle;
    if (c.handle) { w.querySelector('.xf-go').setAttribute('href', 'https://x.com/' + c.handle); w.querySelector('.xf-n').textContent = xNote(c.handle, v.value || C.xScope(me())); }
  });
  // 欄を離れた時に理由を出す（入力の途中では出さない）。「@」と前後の空白はそろえる
  document.addEventListener('change', function (e) {
    var t = e.target, w = t && t.name === 'sns_x' && t.closest('.xf'); if (!w) return; var c = C.cleanX(t.value);
    if (c.handle) t.value = '@' + c.handle; w.querySelector('.xf-e').textContent = c.ok ? '' : errText(c.error);
  });
  // フォームの値 → C.setX に渡す形。形が違う時は null（理由を出して、その欄へ戻す）
  function xRead(f) {
    var i = f.elements.sns_x, c = C.cleanX(i.value), v = f.elements.xVis.value, m = me();
    if (!c.ok) { i.closest('.xf').querySelector('.xf-e').textContent = errText(c.error); i.focus(); return null; }
    var out = {}; if (c.handle !== C.xHandleOf(m).slice(1)) out.x = c.handle; if (c.handle && v && v !== m.xVis) out.vis = v; return out;
  }
  function xApply(s, d) { return d && ('x' in d || 'vis' in d) ? C.setX(s, s.me, s.me, d) : { state: s, ok: true }; }
  function xLinks(s) { return (s.people[s.me].links || []).filter(function (l) { return l.kind === 'x'; }); }
  function xSheet() {
    var m = me(), x = xInfo(m);
    openSheet('<form id="xForm"><h2 class="sheet-t">' + (x.h ? 'Xのリンク' : 'Xでもつながれるように') + '</h2><p class="faint">あなたのページや紹介欄から、旅人が直接あなたのXを開けるようになります。パスワードは不要です。</p>' + xField(m) +
      '<p class="faint">Xのリンクは各ユーザーが登録しています。</p><button class="btn block" type="submit">保存</button>' + (x.h || x.raw ? '<button type="button" class="btn line block" data-act="x-del">Xの登録を削除</button>' : '') + '<button type="button" class="btn quiet block" data-act="close-sheet">閉じる</button></form>');
  }
  // 本人のページ：ひとことのすぐ下。未入力なら「＋ X を追加」、登録後は範囲つきで、押すと編集
  function xOwnLine(m) {
    var x = xInfo(m);
    if (!x.h) return '<button class="x-own add" data-act="x-edit">' + (x.raw ? 'Xの入力を確認してください' : '＋ Xを追加') + '</button>';
    return '<div class="x-own"><a target="_blank" rel="noopener noreferrer" href="https://x.com/' + esc(x.h.slice(1)) + '" aria-label="X ' + esc(x.h) + ' を開く">' + IX + '<b>' + esc(x.h) + '</b></a><button data-act="x-edit" aria-label="Xの公開範囲と登録を編集"><span>' + (x.held ? '一時停止中' : esc(xScopeText(x.scope))) + '</span>' + I.edit + '</button></div>' +
      (x.held ? '<div class="x-held" role="status"><p>このXのリンクは、掲載についての確認のため、運営が一時的に表示を止めています。ページのほかの部分は、そのまま使えます。</p><button class="btn line small" data-act="x-appeal">異議を申し立てる</button></div>' : '');
  }
  // 運営の画面（担当者だけ）：通報の一覧と、X の一時停止・解除
  V.mod = function () {
    if (!LIVE.on || !(LIVE.account || {}).isAdmin) return { title: '運営', back: '#/settings', body: '<div class="page">' + emptyState(I.lock, errText('not_found')) + '</div>' };
    var u = UI.mod = UI.mod || { done: false };
    if (!u.list && !u.busy) { u.busy = true; liveApi('mod-list', { done: u.done }).then(function (x) { u.busy = false; u.list = x.j && x.j.ok ? x.j.reports : []; u.err = !(x.j && x.j.ok); rerenderKeep(); }, function () { u.busy = false; u.list = []; u.err = true; rerenderKeep(); }); }
    var ST = { open: '未対応', checking: '確認中', acted: '措置済み', dismissed: '問題なし' }, b = function (r, a, t) { return '<button class="btn line small" data-act="mod" data-do="' + a + '" data-id="' + esc(r.id) + '">' + t + '</button>'; };
    var h = '<div class="page"><h1 class="ttl">通報の確認</h1><div class="cx-kinds conn2" role="radiogroup" aria-label="状態"><button role="radio" data-act="mod-tab" data-v="" aria-checked="' + !u.done + '">未対応・確認中</button><button role="radio" data-act="mod-tab" data-v="1" aria-checked="' + u.done + '">対応済み</button></div>';
    if (!u.list) return { title: '運営', back: '#/settings', body: h + '<div class="skeleton" style="height:120px"></div></div>' };
    h += u.err ? '<p class="notice">一覧を取得できませんでした。</p>' : !u.list.length ? emptyState(I.info, '通報はありません。') : u.list.map(function (r) {
      return '<article class="panel mod"><p class="mod-h"><b>' + esc(r.receipt) + '</b><span class="tag">' + ST[r.status] + '</span></p><dl class="facts"><dt>理由</dt><dd>' + esc(r.reasonLabel) + '</dd><dt>対象</dt><dd>' + (r.slug ? '<a href="#/p/' + esc(r.slug) + '">' + esc(r.name) + '</a>' : esc(r.name) + '（非公開）') + '</dd>' +
        (r.x ? '<dt>掲載時のX</dt><dd>@' + esc(r.x) + (r.xChanged ? '（今は別の値：' + esc(r.xNow ? '@' + r.xNow : 'なし') + '）' : '') + (r.held ? '　<b>停止中</b>' : '') + '</dd>' + (r.sameX > 1 ? '<dt>同じX</dt><dd>' + r.sameX + 'ページが登録</dd>' : '') : '') +
        '<dt>受付</dt><dd>' + esc(new Date(r.at).toLocaleString('ja-JP')) + '</dd>' + (r.note ? '<dt>補足</dt><dd class="pre">' + esc(r.note) + '</dd>' : '') + (r.contact ? '<dt>連絡先</dt><dd>' + esc(r.contact) + '</dd>' : '') + '</dl>' +
        '<label class="field"><span>担当メモ</span><textarea rows="2" maxlength="500" data-memo="' + esc(r.id) + '">' + esc(r.memo) + '</textarea></label><div class="row wrap">' + b(r, 'memo', 'メモを保存') + (r.status === 'open' ? b(r, 'checking', '確認中にする') : '') +
        (r.x ? r.held ? b(r, 'release', '停止を解除') : b(r, 'hold', 'Xを一時停止') : '') + (r.x && !r.xChanged ? b(r, 'remove', 'Xの登録を削除') : '') + (r.status !== 'dismissed' ? b(r, 'dismiss', '問題なし') : '') + '</div></article>';
    }).join('');
    return { title: '運営', back: '#/settings', body: h + '</div>' };
  };
  V.admin = function () {
    var rs = S.abuseReports.slice().reverse();
    var h = '<div class="page"><p class="kicker">ADMIN（デモ）</p><h1 class="ttl">通報の確認</h1><p class="faint">運営の簡易画面の見本です。本番では担当者と対応手順を決めてから公開します。</p>' +
      (rs.length ? '<div class="flist">' + rs.map(function (r) {
        var t = person(r.target);
        return '<div class="frow tall"><span class="t"><b>' + esc(t.name) + '　<span class="tag">' + esc(C.REPORT_REASONS[r.reason]) + '</span><span class="tag">' + esc({ open: '未対応', warned: '注意済み', hidden: '非表示', dismissed: '対応不要' }[r.status]) + '</span></b><span class="msg">' + esc(r.note || '（詳細なし）') + '</span>' +
          (r.status === 'open' ? '<div class="row wrap"><button class="btn line small" data-act="admin" data-id="' + esc(r.id) + '" data-do="warn">注意</button><button class="btn line small" data-act="admin" data-id="' + esc(r.id) + '" data-do="hide">非表示</button><button class="btn line small" data-act="admin" data-id="' + esc(r.id) + '" data-do="dismiss">対応不要</button></div>' : '') + '</span></div>';
      }).join('') + '</div>' : emptyState(I.info, '通報はありません。')) + '</div>';
    return { title: '運営', back: '#/settings', body: h + '<div class="page">' + adminCommerce() + '</div>' };
  };

  // ---------- 証・装飾・記念抽選 ----------
  V.collection = function () {
    if (needAuth('#/collection')) return null;
    var m = me(), own = C.badgesOf(S, m.id), shown = shownBadges(m.id), title = C.titleOf(S, m.id);
    var h = '<div class="page"><p class="kicker">COLLECTION</p><h1 class="ttl">証と装飾</h1>' + (title ? '<p class="title-mark">' + esc(title) + '</p>' : '') +
      '<div class="sec-label"><span class="en">BADGES</span><span class="ja">証 ' + own.length + '／' + C.BADGES.length + '</span></div><div class="badge-grid">' +
      C.BADGES.map(function (b) { var on = own.indexOf(b.id) >= 0; return '<button class="badge' + (on ? ' on' : '') + '" data-badge="' + b.id + '" aria-pressed="' + (shown.indexOf(b.id) >= 0) + '"' + (on ? '' : ' disabled') + '>' + badgeIcon(b.id, on) + '<b>' + esc(b.name) + '</b><span>' + esc(on ? (shown.indexOf(b.id) >= 0 ? '公開中' : '') : b.how) + '</span></button>'; }).join('') + '</div>' +
      '<p class="faint">押すと公開する証を選べます（3つまで）。称号：' + C.TITLES.map(function (t) { return t.n + '種類 ' + t.name + (t.unreachable ? '（未実装）' : ''); }).join('・') + '</p>';
    var eq = equippedOf(m.id);
    h += '<div class="sec-label"><span class="en">DECOR</span><span class="ja">装飾</span></div><div class="cos-grid">' + C.COSMETICS.map(function (c) {
      var owned = C.ownsCosmetic(S, m.id, c.id), usable = C.canUseCosmetic(S, m.id, c.id), on = eq[c.kind] === c.id;
      var btn = usable ? '<button class="btn line small" data-act="equip" data-id="' + c.id + '">' + (on ? '外す' : '使う') + '</button>' : c.priceJPY ? '<button class="btn line small" data-act="cos-buy" data-id="' + c.id + '">' + yen(c.priceJPY) + '</button>' : '<span class="faint">' + (c.member ? '会員限定' : '記念抽選') + '</span>';
      return '<div class="cos' + (on ? ' on' : '') + '"><span class="cos-sw cos-' + c.id + '"></span><b>' + esc(c.name) + '</b>' + btn + '</div>';
    }).join('') + '</div><p class="faint">装飾はカードの外側（公開ページの枠・背景）にだけ使います。承認済みのカードの段階や、4/4 の演出は変えません。購入はテスト決済の模擬です。</p>';
    var left = C.drawsLeft(S, m.id);
    h += '<div class="sec-label"><span class="en">PRAYER</span><span class="ja">' + esc(C.DRAW.name) + '</span></div><div class="panel draw">' +
      '<dl class="facts">' + C.DRAW.pool.map(function (x) { return '<dt>' + esc((C.cosmetic(x.id) || {}).name) + '</dt><dd>' + x.rate + '%</dd>'; }).join('') + '</dl>' +
      '<p class="faint">無料・1人1回。売買・換金・有料の回数追加はありません。重なった時は「星の欠片」1つ（' + C.DRAW.exchangeShards + 'つで記念装飾と交換）。演出はありません。</p>' +
      (left ? '<button class="btn block" data-act="pray">祈る（無料・あと ' + left + ' 回）</button>' : '<p class="muted center">今回の祈りは済んでいます。星の欠片 ' + (S.shards[m.id] | 0) + '</p>') + '</div></div>';
    return { title: '証と装飾', back: '#/me', body: h };
  };


  // =====================================================================
  // 第1段階：証（既存の診断エンブレム）・ETI特性レポート（35タイプ共通・500円）・公開範囲の分離
  //   ・エンブレムの画像は既存のものをそのまま使い、段階の光・銀の縁は CSS の重ねで出す（画像は改変しない）。
  //   ・段階は記録の購入状態（解析・完全解析）から自動。追加の課金・権限の変更はしない。
  // =====================================================================
  function F(k) { return C.featureOn(S, k); }
  var P2_ROUTES = { invite: 'interaction', grants: 'interaction', search: 'search', like: 'search', plans: 'discovery', resonance: 'resonance', collection: 'cosmetics', compare: 'eti_individual', etibuy: 'eti_individual', eti: 'eti_individual' };
  function phase2Gate() {
    return { title: '準備中', back: guest() ? '#/card' : '#/me', body: '<div class="page">' + emptyState(I.lock, 'この機能は、需要を確かめた後に公開します。') + '<p class="faint center">確認用に、設定の「デモの操作」から表示できます。</p><a class="btn line block" href="#/settings">設定へ</a></div>' };
  }
  var TR = window.SeienTypeReport;
  // 菱形などの小さな印に使う元素の色：明るいページ（白銀）では、見分けられる濃さにそろえる
  function elInk(ja, p) { var c = elColor(ja); return themeOf(p).light ? C.accentFor(c, C.ELEMENT_KEYS[ja] || '', true) : c; }
  function elColor(ja) { return (EL_BY[C.ELEMENT_KEYS[ja]] || {}).color || '#9fb4c2'; }
  // 第16回：画像の決定は SeienCore.emblemPath に集約（ETI は診断済み・解析・完全解析の3段階）。第3引数は段階か、旧来の真偽値
  function emblemSrc(kind, element, tier) { return asset(C.emblemPath(kind, element, tier)); }
  var PROOF_KIND = { element: { ja: '元素の証', diag: '元素診断', mean: '元素診断で見つけた、あなたの元素を示す章です。' }, jagan: { ja: '邪眼の証', diag: '邪眼診断', mean: '邪眼診断で見つけた、内に秘めた元素を示す章です。' } };
  // 段階の重ね：診断済み＝章のみ／解析＝元素色の光と銀の細線／完全解析＝結晶の面・四方の銀飾り・深い光
  // 証の枠（解析＝細い円弧、完全解析＝専用の円）は素材 PNG を紋章の背面に重ねる（マイページの「私の記録」と同じ素材・同じ配置）。
  //   素材が読めない時は枠だけ消える（紋章・名前・段階はそのまま）
  function proofFrameSrc(kind, element, tier) {
    if (tier !== 'analyzed' && tier !== 'complete') return '';
    var k = kind === 'jagan' ? 'jagan' : 'element', f = String(C.emblemPath(k, element, tier)).split('/').pop();
    return asset('assets/emblems/frames/' + k + '/' + (tier === 'complete' ? 'complete' : 'analysis') + '/' + f);
  }
  function proofEmb(pf, size) {
    var fr = proofFrameSrc(pf.kind, pf.element, pf.tier);
    return '<span class="proof k-' + (pf.kind === 'jagan' ? 'jagan' : 'element') + ' t-' + pf.tier + (fr ? ' framed' : '') + (size ? ' ' + size : '') + '" style="--c:' + elColor(pf.element) + '"><i class="pr-glow"></i>' +
      (fr ? '<img class="pr-frame" src="' + esc(fr) + '" alt="" aria-hidden="true" onerror="this.remove()">' : '') +
      '<img class="pr-emb" src="' + esc(emblemSrc(pf.kind, pf.element, pf.tier)) + '" alt="' + esc(pf.element + 'の' + PROOF_KIND[pf.kind].ja) + '"></span>';
  }
  function proofsStrip(p, own, canEdit) {
    if (canEdit === undefined) canEdit = own;
    var list = C.proofsFor(S, own ? p.id : viewerId(), p.id, recordsOf(p.id)).filter(function (x) { return !own || x.public; });
    if (!list.length && (!own || !canEdit)) return '';
    return '<div class="proofs"><span class="pr-lbl">証</span><div class="pr-row">' + list.map(function (pf) {
      return '<button class="pr-btn" data-act="proof" data-owner="' + esc(p.id) + '" data-rec="' + esc(pf.record) + '" aria-label="' + esc(pf.element + 'の' + PROOF_KIND[pf.kind].ja + '・' + C.PROOF_TIER_JA[pf.tier]) + '">' + proofEmb(pf) + '</button>';
    }).join('') + (own && canEdit ? '<button class="pr-add" data-act="proof-edit" aria-label="公開する証を選ぶ">' + (list.length ? I.edit : I.plus + '<span>証を飾る</span>') + '</button>' : '') + '</div></div>';
  }
  function tierLadder(pf) {
    var at = C.PROOF_TIERS.indexOf(pf.tier);
    return '<ol class="ladder">' + C.PROOF_TIERS.map(function (t, i) {
      var x = { kind: pf.kind, element: pf.element, tier: t };
      return '<li class="' + (i <= at ? 'on' : '') + (i === at ? ' cur' : '') + (i > at ? ' locked' : '') + '">' + proofEmb(x, 'sm') + '<b>' + C.PROOF_TIER_JA[t] + '</b>' + (i > at ? '<i class="tier-lock">未解放</i>' : '') + '<span>' + (i === 0 ? pf.kind === 'jagan' ? '邪眼診断' : '元素診断' : i === 1 ? (pf.kind === 'jagan' ? '邪眼解析' : '解析レポート') : (pf.kind === 'jagan' ? '邪眼完全解析' : '完全解析')) + '</span></li>';
    }).join('') + '</ol>';
  }
  function proofSheet(owner, recId) {
    var o = person(owner), pf = C.proofsFor(S, owner === S.me && !guest() ? S.me : viewerId(), owner, recordsOf(owner)).filter(function (x) { return x.record === recId; })[0];
    if (!pf) return;
    var K = PROOF_KIND[pf.kind], own = !guest() && owner === S.me;
    var next = C.proofNextStep(pf, guest() ? [] : recordsOf(S.me));
    track('proof_view', { kind: pf.kind, tier: pf.tier, source: own ? 'self' : 'profile' });
    var cta = '';
    var tpv = pf.kind === 'element' && pf.code && TR ? TR.preview(pf.code, TD && TD.TYPES) : null;   // 第11回：タイプの短い説明（タイプ共通の一文）
    if (next.step === 'diagnose') cta = '<button class="btn block" data-act="proof-go" data-step="diagnose" data-kind="' + pf.kind + '">' + EMB.self + (pf.kind === 'element' ? '自分の元素も調べる（無料）' : 'あなたも' + K.diag + 'を受ける（無料）') + '</button>';
    else if (next.step === 'analyze' || next.step === 'complete') cta = '<button class="btn block" data-act="proof-go" data-step="' + next.step + '" data-kind="' + pf.kind + '">あなたの証を' + (next.step === 'analyze' ? '覚醒させる' : '完全にする') + '（' + esc(C.PRODUCTS[next.product].ja) + ' ' + yen(next.priceJPY) + '）</button>';
    else cta = '<p class="faint center">あなたの' + K.ja + 'は、すでに最上段です。</p>';
    openSheet('<div class="proof-sheet" style="--c:' + elColor(pf.element) + '">' + proofEmb(pf, 'xl') +
      '<p class="kicker center">' + (pf.kind === 'jagan' ? 'JAGAN' : 'ELEMENT') + '・' + esc(pf.element) + '</p><h2 class="sheet-t center">' + esc(K.ja) + '</h2>' +
      (tpv ? '<p class="pf-type center"><b>' + esc(tpv.name) + '</b><span>' + esc(tpv.keywords) + '</span></p><p class="muted">' + esc((voiceOf(pf.code) || { about: tpv.sample }).about) + '</p>' : '<p class="muted center">' + esc(own ? K.mean : K.mean.replace('あなたの', 'その人の').replace('内に秘めた', 'その人が内に秘めた')) + '</p>') +
      tierLadder(pf) +
      '<p class="faint center">' + esc(own ? '' : o.name + 'さん・') + C.PROOF_TIER_JA[pf.tier] + 'の段階。段階は購入済みの解析から自動で決まります。</p>' +
      (own ? '<button class="btn line block" data-act="proof-edit">公開する証を選ぶ</button>' : cta) + '</div>');
  }
  function proofEditSheet() {
    var m = me(), list = C.proofsFor(S, m.id, m.id, recordsOf(m.id)), main = C.splitProofs(S, m.id, list.filter(function (x) { return x.public; })).main;
    openSheet('<h2 class="sheet-t">紹介する証・公開する証</h2><p class="faint">「紹介する」を選んだ証が、「元素診断で見る私」の先頭に大きく出ます。ほかの公開した証は「ほかの証を見る」にまとまります。</p>' +
      (list.length ? '<div class="pr-pick">' + list.map(function (pf) {
        return '<button class="pr-opt' + (pf.public ? ' on' : '') + '" data-act="proof-toggle" data-rec="' + esc(pf.record) + '" aria-pressed="' + pf.public + '">' + proofEmb(pf, 'sm') + '<b>' + esc(pf.element) + '・' + esc(PROOF_KIND[pf.kind].ja) + '</b><span>' + C.PROOF_TIER_JA[pf.tier] + '</span></button><button class="pr-main' + (main && main.record === pf.record ? ' on' : '') + '" data-act="proof-main" data-rec="' + esc(pf.record) + '" aria-pressed="' + !!(main && main.record === pf.record) + '">' + (main && main.record === pf.record ? '紹介中' : '紹介する') + '</button>';
      }).join('') + '</div>' : emptyState(I.book, 'まだ証がありません。診断を受けると章が届きます。')) +
      '<button class="btn line block" data-act="close-sheet">閉じる</button>');
  }

  // ---------- 第7回：その場で直す小さなシート（写真と背景・上に出す一文と一枚・年代と性別） ----------
  // 訪問した人と、この人の共通点（ログイン中だけ。点数は出さない）
  // 第9回：身近な質問（新しい6問）＋すでに答えてある質問（消さない）
  function valueQs(m) {
    var list = C.RV_QUESTIONS.map(function (q) { return { q: q.q, opts: q.opts }; });
    (m.values || []).forEach(function (v) { if (!list.some(function (q) { return q.q === v.q; })) list.push({ q: v.q, opts: [] }); });
    return list;
  }
  // 一緒に旅をするなら：本人の文と、雰囲気が伝わる3つ
  function togetherHtml(p, o) {
    var t = p.together || { text: '', points: [] }, edit = o.own && o.edit && o.home && !UI.previewAs;
    if (!t.text && !t.points.length) return edit ? '<button class="cb-empty together-empty" data-act="together-edit">' + I.spark + '「一緒に旅をするなら」を書く（候補から作れます）</button>' : '';
    return '<section class="together"><h2>一緒に旅をするなら' + (edit ? '<button class="pen" data-act="together-edit" aria-label="一緒に旅をするならを編集">' + I.edit + '</button>' : '') + '</h2>' +
      (t.text ? '<p>' + esc(t.text) + '</p>' : '') + (t.points.length ? '<ul>' + t.points.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + '</section>';
  }
  function togetherSheet(draft) {
    var m = me(), cur = draft || m.together || { text: '', points: [] }, sug = C.composeTogether(m);
    var pts = cur.points.slice(); sug.points.forEach(function (x) { if (pts.indexOf(x) < 0) pts.push(x); });
    openSheet('<form id="togForm"><h2 class="sheet-t">一緒に旅をするなら</h2><p class="faint">あなたと遊ぶとどんな時間になりそうか、ページを見た人が想像できるようにします。どちらも任意です。</p>' +
      '<label class="field"><span>文章 <em>' + C.TOGETHER_MAX + '字まで</em></span><textarea name="text" rows="3" maxlength="' + C.TOGETHER_MAX + '">' + esc(cur.text) + '</textarea></label>' +
      '<button type="button" class="btn line small" data-act="together-compose">' + I.spark + '遊び方から文章を作る</button>' +
      '<p class="mini">雰囲気が伝わること（3つまで）</p><div class="chips">' + pts.map(function (x) { return '<button type="button" class="chip" data-multi="tpt" data-v="' + esc(x) + '" aria-pressed="' + (cur.points.indexOf(x) >= 0) + '">' + esc(x) + '</button>'; }).join('') + '</div>' +
      '<label class="field"><span>自分の言葉で足す <em>24字まで</em></span><input name="extra" maxlength="24" placeholder="例：綺麗な景色を一緒に撮りたい"></label>' +
      '<div class="row sheet-actions"><button type="button" class="btn line" data-act="close-sheet">やめる</button><button class="btn" type="submit">保存する</button></div></form>');
  }
  // 声をかけるきっかけ：普段は小さなリンク。開いた人にだけ、公開内容から作った話題を出す
  function talkHtml(p, o) {
    if (o.own || guest() || !(F('reactions') || F('interaction'))) return '';
    var tt = C.talkTopics(S, S.me, p.id);
    if (!tt || (!tt.topics.length && !C.talkHint(S, S.me, p.id))) return '';   // v6.3：距離の縮め方は出さない
    var ib = C.icebreaker(S, S.me, p.id);
var th = C.talkHint(S, S.me, p.id), lines = (th ? th.lines : []).concat(tt.rest ? [] : tt.topics).filter(function (x, k, l) { return l.indexOf(x) === k; }).slice(0, 3);
    if (F('reactions') && !F('interaction')) return '<details class="talk"><summary>' + I.spark + '話題のヒント</summary>' + (tt.rest ? '<p class="faint">いまは交流をお休み中です。落ち着いた頃に声をかけてみてください。</p>' : '') +
      (th && th.dmNo ? '<p class="faint">DMは控えてほしい、とのことです。リプなど、公開の場でどうぞ。</p>' : '') +
      '<ul class="talk-list">' + lines.map(function (x) { return '<li><span>' + esc(x) + '</span><button class="icon-btn" data-act="talk-copy" data-t="' + esc(x) + '" aria-label="この文をコピー">' + ICOPY + '</button></li>'; }).join('') + '</ul>' +
      '<p class="faint">公開しているプロフィールから見つけた例です。自動で送ることはありません。</p></details>';
        return '<details class="talk"><summary>' + I.spark + esc(p.name) + 'さんに声をかけるなら</summary>' +
      (tt.rest ? '<p class="faint">いまは交流をお休み中です。落ち着いた頃に声をかけてみてください。</p>' : '') +
      (tt.topics.length ? '<p class="mini">公開しているページから見つかった話題</p><ul class="talk-list">' + tt.topics.map(function (x) { return '<li><span>' + esc(x) + '</span><button class="icon-btn" data-act="talk-copy" data-t="' + esc(x) + '" aria-label="コピー">' + ICOPY + '</button></li>'; }).join('') + '</ul>' : '') +
      (false ? '<p class="mini">' + esc(p.name) + 'さんの距離の縮め方</p><p class="talk-close">' + tt.closeness.map(esc).join('・') + '</p>' : '') +
      (ib && ib.text ? '<p class="mini">はじめのひとことの例</p><p class="ib-text">' + esc(ib.text) + '</p><button class="btn line small" data-act="ib-copy" data-to="' + esc(p.id) + '">' + ICOPY + '例文をコピー</button>' : '') +
      '<p class="faint">送るかどうかは、あなたが決めます。星縁から自動で送ることはありません。</p></details>';
  }
  function commonCard(p, o) {
    if (o.own || guest()) return '';
    var cp = C.commonFor(S, S.me, p.id), th = LIVE.on ? C.talkHint(S, S.me, p.id) : null;
    if (th) cp = { chips: th.chips, sentence: th.facts.slice(0, 2).join(' ') };   // 人柄・価値観の共通点を先に（つながりの一覧と同じ言葉）
    if (!cp || !cp.chips.length) return '';
    track('common_view', { n: cp.chips.length });
    return '<section class="common-card"><h2>' + svg(LG.spark, 1.5) + 'あなたと' + esc(p.name) + 'の共通点</h2><div class="cc-chips">' + cp.chips.map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + '</div>' +
      (cp.sentence ? '<p>' + esc(cp.sentence) + '</p>' : '') + '<a class="cc-more" href="#/compat/' + esc(p.slug) + '" data-auth>二人の共通点を見る' + I.chev + '</a></section>';
  }
  var HL_LABEL = { camera: '写真', element: '元素', moon: '夜', sun: '朝', heart: '推し', star: 'その他', game: 'ゲーム', sword: '戦闘', book: '読書', music: '音楽', cup: 'カフェ', brush: '創作' };
  // 第15回：アイコンは文字のプルダウンをやめ、いまのアイコン＋小さな下向き矢印。押すとアイコンと名前の一覧が開く
  function hlSheet() {
    var m = me(), cur = (m.highlights || []).slice(), sug = C.highlightSuggestions(m);
    while (cur.length < C.HL_MAX) cur.push({ icon: 'star', text: '' });
    var row = function (x, i) {
      return '<div class="hl-edit-row"><input type="hidden" name="hli' + i + '" value="' + esc(x.icon) + '">' +
        '<button type="button" class="hl-pick" data-act="hl-pick" data-i="' + i + '" aria-haspopup="listbox" aria-expanded="false" aria-controls="hlg' + i + '" aria-label="' + (i + 1) + 'つめのアイコン：' + HL_LABEL[x.icon] + '（押して変える）">' + hlIcon(x.icon, m) + '<i class="hl-chev" aria-hidden="true">' + I.chev + '</i></button>' +
        '<input name="hlt' + i + '" maxlength="' + C.HL_TEXT_MAX + '" value="' + esc(x.text) + '" placeholder="' + (i + 1) + 'つめ（' + C.HL_TEXT_MAX + '字まで）" aria-label="' + (i + 1) + 'つめの文章">' +
        (x.text ? '<button type="button" class="hl-del" data-act="hl-del" data-i="' + i + '" aria-label="' + (i + 1) + 'つめを消す">' + I.x + '</button>' : '<span class="hl-del-sp"></span>') + '</div>' +
        '<div class="hl-grid" id="hlg' + i + '" role="listbox" aria-label="アイコンを選ぶ" hidden>' + C.HL_ICONS.map(function (k) { return '<button type="button" role="option" class="hl-opt' + (x.icon === k ? ' on' : '') + '" aria-selected="' + (x.icon === k) + '" data-act="hl-icon" data-i="' + i + '" data-k="' + k + '">' + hlIcon(k, m) + '<span>' + HL_LABEL[k] + '</span></button>'; }).join('') + '</div>';
    };
    openSheet('<h2 class="sheet-t">伝えたいこと3つ</h2><p class="faint">アイコンを選び、文章を書きます。空の欄はページに出ません。</p>' +
      '<form id="hlForm">' + cur.map(row).join('') +
      (sug.length ? '<p class="mini">候補から追加（あなたのページから）</p><div class="chips">' + sug.map(function (x) { return '<button type="button" class="chip" data-act="hl-sug" data-i="' + esc(x.icon) + '" data-t="' + esc(x.text) + '">' + esc(x.text) + '</button>'; }).join('') + '</div>' : '') +
      '<p class="mini">公開時のプレビュー</p><div class="hl-box hl-prev" id="hlPrev" aria-live="polite"></div>' +
      '<div class="row"><button type="button" class="btn line" data-act="close-sheet">やめる</button><button class="btn">保存する</button></div></form>');
    hlPreview();
  }
  function hlPreview() {
    var f = document.getElementById('hlForm'), box = document.getElementById('hlPrev'); if (!f || !box) return;
    var m = me(), out = [];
    for (var i = 0; i < C.HL_MAX; i++) { var t = (f.elements['hlt' + i].value || '').trim(); if (t) out.push('<span class="hl">' + hlIcon(f.elements['hli' + i].value, m) + '<b>' + esc(t) + '</b></span>'); }
    box.innerHTML = out.length ? out.join('') : '<span class="faint">まだ何も出ません</span>';
  }
  function hlSetIcon(i, k) {
    var f = document.getElementById('hlForm'); if (!f || C.HL_ICONS.indexOf(k) < 0) return;
    f.elements['hli' + i].value = k;
    var b = f.querySelector('.hl-pick[data-i="' + i + '"]'), g = document.getElementById('hlg' + i), m = me();
    if (b) { b.innerHTML = hlIcon(k, m) + '<i class="hl-chev" aria-hidden="true">' + I.chev + '</i>'; b.setAttribute('aria-label', (+i + 1) + 'つめのアイコン：' + HL_LABEL[k] + '（押して変える）'); }
    if (g) Array.prototype.forEach.call(g.querySelectorAll('.hl-opt'), function (o) { var on = o.getAttribute('data-k') === k; o.classList.toggle('on', on); o.setAttribute('aria-selected', String(on)); });
    hlPreview();
  }
  function moodSheet() {
    var m = me(), md = m.mood || {};
    openSheet('<h2 class="sheet-t">今週の遊び方</h2><p class="faint">押すとすぐ変わります。ページを見た人に、いまの過ごし方が伝わります。7日たつと、ほかの人の画面からは自然に消えます。</p>' +
      '<div class="chips mood-pick">' + Object.keys(C.MOODS).map(function (k) { return '<button class="chip' + (md.key === k ? ' on' : '') + '" data-act="mood-set" data-k="' + k + '" aria-pressed="' + (md.key === k) + '">' + esc(C.MOODS[k]) + '</button>'; }).join('') + '</div>' +
      '<form id="moodForm"><label class="field"><span>ひとこと（任意・' + C.MOOD_NOTE_MAX + '字まで）</span><input name="note" maxlength="' + C.MOOD_NOTE_MAX + '" value="' + esc(md.note || '') + '"' + (md.key ? '' : ' disabled') + '></label>' +
      '<div class="row">' + (md.key ? '<button type="button" class="btn line" data-act="mood-set" data-k="">気分を出さない</button>' : '') + '<button class="btn"' + (md.key ? '' : ' disabled') + '>ひとことを保存</button></div></form>');
  }
  // 第12回：プロフィール画像のトリミング（拡大・縮小、左右・上下、ドラッグ、ピンチ）。保存すると正方形に切り出す
  var CROP_V = 220, CROP_OUT = 480;
  function cropHtml(src, pos) {
    UI.crop = { x: pos.x == null ? 50 : pos.x, y: pos.y == null ? 50 : pos.y, z: 100 };
    return '<p class="mini">写真を調整 <em>ドラッグで位置、2本の指で拡大・縮小</em></p>' +
      '<div class="crop-vp" style="width:' + CROP_V + 'px;height:' + CROP_V + 'px"><img src="' + esc(src) + '" alt="" draggable="false" data-crop-img><i class="crop-ring"></i></div>' +
      '<label class="field rng"><span>拡大・縮小 <b class="crop-z">1.0倍</b></span><input type="range" min="100" max="300" step="5" value="100" data-crop="z"></label>' +
      '<label class="field rng"><span>左右の位置</span><input type="range" min="0" max="100" value="' + UI.crop.x + '" data-crop="x"></label>' +
      '<label class="field rng"><span>上下の位置</span><input type="range" min="0" max="100" value="' + UI.crop.y + '" data-crop="y"></label>' +
      '<div class="row center"><button class="btn line small" data-act="crop-reset">調整をリセット</button><button class="btn small" data-act="crop-save">この範囲で保存</button></div>';
  }
  function cropGeom() {
    var im = document.querySelector('[data-crop-img]'), c = UI.crop;
    if (!im || !im.naturalWidth || !c) return null;
    var w = im.naturalWidth, h = im.naturalHeight, sc = Math.max(CROP_V / w, CROP_V / h) * c.z / 100, dw = w * sc, dh = h * sc;
    return { im: im, dw: dw, dh: dh, left: (CROP_V - dw) * c.x / 100, top: (CROP_V - dh) * c.y / 100 };
  }
  function cropPaint() {
    var g = cropGeom(); if (!g) return;
    var st = g.im.style; st.width = g.dw + 'px'; st.height = g.dh + 'px'; st.left = g.left + 'px'; st.top = g.top + 'px';
    var zl = document.querySelector('.crop-z'); if (zl) zl.textContent = (UI.crop.z / 100).toFixed(1) + '倍';
    ['x', 'y', 'z'].forEach(function (k) { var r = document.querySelector('[data-crop="' + k + '"]'); if (r && +r.value !== Math.round(UI.crop[k])) r.value = Math.round(UI.crop[k]); });
  }
  function cropSave() {
    var g = cropGeom(); if (!g) return;
    var k = CROP_OUT / CROP_V, c = document.createElement('canvas'); c.width = c.height = CROP_OUT;
    var d = '';
    try {
      c.getContext('2d').drawImage(g.im, g.left * k, g.top * k, g.dw * k, g.dh * k);
      [.86, .78, .7, .6, .5].some(function (q) { d = c.toDataURL('image/webp', q); if (!/^data:image\/webp/.test(d)) d = c.toDataURL('image/jpeg', q); return C.dataUriBytes(d) <= C.MEDIA_LIMITS.avatarKB * 1024; });
    } catch (e) { d = ''; }
    if (!d || C.dataUriBytes(d) > C.MEDIA_LIMITS.avatarKB * 1024) { toast('この写真は切り出せませんでした。写真を選び直してください。'); return; }
    var r = commit(function (s) {
      var a = C.setAvatar(s, s.me, s.me, { clear: true }); if (!a.ok) return { ok: false, error: a.error };
      var b = C.addMedia(a.state, s.me, s.me, d, 'avatar'); return b.ok ? b : { ok: false, error: b.error };
    });
    toast(r.ok ? '正方形に切り出して保存しました' : errText(r.error)); rerenderKeep(); avaSheet();
  }
  function cropBind() {
    var vp = document.querySelector('.crop-vp'); if (!vp) return;
    var im = vp.querySelector('img'), pts = {}, last = null;
    if (im.complete) cropPaint(); else im.onload = cropPaint;
    var dist = function () { var a = Object.keys(pts).map(function (k) { return pts[k]; }); return a.length < 2 ? 0 : Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); };
    vp.addEventListener('pointerdown', function (e) { vp.setPointerCapture(e.pointerId); pts[e.pointerId] = { x: e.clientX, y: e.clientY }; last = { d: dist(), z: UI.crop.z }; e.preventDefault(); });
    vp.addEventListener('pointermove', function (e) {
      var p = pts[e.pointerId]; if (!p) return;
      var n = Object.keys(pts).length, g = cropGeom(); if (!g) return;
      if (n >= 2) { pts[e.pointerId] = { x: e.clientX, y: e.clientY }; var d = dist(); if (last && last.d) UI.crop.z = Math.max(100, Math.min(300, last.z * d / last.d)); }
      else {
        var dx = e.clientX - p.x, dy = e.clientY - p.y; pts[e.pointerId] = { x: e.clientX, y: e.clientY };
        if (g.dw > CROP_V) UI.crop.x = Math.max(0, Math.min(100, UI.crop.x + dx * 100 / (CROP_V - g.dw)));
        if (g.dh > CROP_V) UI.crop.y = Math.max(0, Math.min(100, UI.crop.y + dy * 100 / (CROP_V - g.dh)));
      }
      cropPaint();
    });
    var up = function (e) { delete pts[e.pointerId]; last = { d: dist(), z: UI.crop.z }; };
    vp.addEventListener('pointerup', up); vp.addEventListener('pointercancel', up);
    vp.addEventListener('wheel', function (e) { e.preventDefault(); UI.crop.z = Math.max(100, Math.min(300, UI.crop.z - e.deltaY * 0.2)); cropPaint(); }, { passive: false });
  }
  function avaSheet() {
    var m = me(), pv = C.publicProfile(S, m.id, m.id) || {}, pos = m.avatarPos || { x: 50, y: 50 };
    var up = function (kind, label) { return '<label class="btn line small upl">' + I.image + label + '<input type="file" accept="image/*" data-mupload="' + kind + '" data-from="ava" hidden></label>'; };
    var qk = !!UI.avaQuick, hlv = UI.quickHl != null ? UI.quickHl : (m.headline || '');
    if (qk) {
      var cam = '<span class="x-cam" aria-hidden="true">' + I.image + '</span>';
      openSheet('<h2 class="sheet-t">プロフィールを編集</h2>' +
        '<div class="x-head"><label class="x-bn"' + (pv.banner ? ' style="background-image:url(\'' + esc(asset(pv.banner)) + '\')"' : '') + '>' + cam + '<span class="vh">背景を変える</span><input type="file" accept="image/*" data-mupload="banner" data-from="ava" hidden></label>' +
        '<label class="x-ava"' + pac(m) + '>' + (pv.avatar ? avaImg(pv) : '<span class="glyph">' + (ELI[keyOf(m)] || '') + '</span>') + cam + '<span class="vh">アイコンを変える</span><input type="file" accept="image/*" data-mupload="avatar" data-from="ava" hidden></label></div>' +
        '<p class="x-sub">' + (pv.avatar ? '<button class="lnk" data-act="ava-menu">位置を調整</button><button class="lnk" data-act="ava-clear">元素の印に戻す</button>' : '') + (pv.banner ? '<button class="lnk" data-act="banner-clear">背景を外す</button>' : '') + '<span class="faint">背景・アイコンはタップで変えられます</span></p>' +
        quickFields(m) + '<button class="btn line block" data-act="close-sheet">キャンセル</button>');
      return;
    }
    openSheet('<h2 class="sheet-t">' + (qk ? 'プロフィールを編集' : '写真と背景') + '</h2><p class="faint">' + (qk ? 'アイコン・背景・名前・年代・性別・MBTI・SNS を変えられます。自己紹介やほかの項目は、ページの各欄の「編集」から直せます。' : '旅人カードの画像とは別に選べます。') + '</p>' +
      '<div class="ava-prev"' + pac(m) + '>' + (pv.avatar ? '<span class="hero-ava">' + avaImg(pv) + '</span>' : '<span class="hero-ava glyph">' + (ELI[keyOf(m)] || '') + '</span>') + '</div>' +
      '<div class="row center">' + up('avatar', pv.avatar ? '写真を選び直す' : '写真を選ぶ') + (pv.avatar ? '<button class="btn line small" data-act="ava-clear">元素の印に戻す</button>' : '') + '</div>' +
      (pv.avatar ? (qk ? '<div class="row center"><button class="btn line small" data-act="ava-menu">写真の位置を調整</button></div>' : cropHtml(asset(pv.avatar), pos)) : '<p class="faint">写真がない時は、名前と本人の言葉がページの主役になります。</p>') +
      '<hr class="rule"><p class="mini">背景（ページのいちばん上に横長で出ます）</p>' + (pv.banner ? '<figure class="ava-bn"><img src="' + esc(asset(pv.banner)) + '" alt=""></figure>' : '') +
      '<div class="row">' + up('banner', pv.banner ? '背景を選び直す' : '背景を選ぶ') + (pv.banner ? '<button class="btn line small" data-act="banner-clear">背景を外す</button>' : '') + '</div>' +
      (qk ? quickFields(m) : '') +
      '<button class="btn line block" data-act="close-sheet">' + (qk ? 'キャンセル' : '閉じる') + '</button>');
    if (!qk) cropBind();
  }
  function spotSheet() {
    var m = me(), ch = C.spotChoices(m), sp = m.spot || {};
    var on = function (k, v) { return (sp[k] || '') === v; };
    openSheet('<h2 class="sheet-t">上に出す一文と一枚</h2><p class="faint">いま書いてある言葉と画像から選ぶだけです。名前のすぐ下に出ます。</p>' +
      '<p class="mini">一文</p>' + (ch.quotes.length ? '<div class="spot-q">' + ch.quotes.map(function (q) { return '<button class="spq" data-act="spot-set" data-k="quote" data-v="' + esc(q) + '" aria-pressed="' + on('quote', q) + '">「' + esc(q) + '」</button>'; }).join('') + '<button class="spq none" data-act="spot-set" data-k="quote" data-v="" aria-pressed="' + on('quote', '') + '">出さない</button></div>' : '<p class="faint">自己紹介や「大切にしていること」を書くと、ここから選べます。</p>') +
      '<p class="mini">一枚</p>' + (ch.photos.length ? '<div class="spot-p">' + ch.photos.map(function (ph) { return '<button class="spp" data-act="spot-set" data-k="photo" data-v="' + esc(ph.id) + '" aria-pressed="' + on('photo', ph.id) + '"><img src="' + esc(asset(ph.src)) + '" alt=""><span>' + esc(ph.caption || '画像') + '</span></button>'; }).join('') + '<button class="spp none" data-act="spot-set" data-k="photo" data-v="" aria-pressed="' + on('photo', '') + '"><span>出さない</span></button></div>' : '<p class="faint">ギャラリーや画像のブロックに画像を入れると、ここから選べます（入れ直しは要りません）。</p>') +
      '<p class="faint">ギャラリーや画像を隠すと、他の人にはその一枚も出ません。</p><button class="btn line block" data-act="close-sheet">閉じる</button>');
  }
  function agSheet() {
    var m = me(), minor = m.minor || C.ageMinor(m.age);
    var opt = function (list, v) { return '<option value="">未設定</option>' + list.map(function (x) { return '<option' + (x === v ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join(''); };
    var line = [m.agePublic && m.age && !minor ? m.age : '', m.genderPublic && m.gender ? m.gender : ''].filter(Boolean).join('・');
    openSheet('<h2 class="sheet-t">年齢の表示・性別</h2><p class="faint">どちらも任意です。片方だけでも保存できます。旅人カードの画像とは別の設定です。「20歳以上」は自己申告の表記で、年齢の確認とは別です。</p>' +
      '<label class="field"><span>年齢の表示（任意）</span><select data-ag="age">' + opt(C.AGE_BANDS, m.age) + '</select></label>' +
      '<label class="chk"><input type="checkbox" data-ag="agePublic"' + (m.agePublic && !minor ? ' checked' : '') + (minor || !m.age ? ' disabled' : '') + '> 年齢の表示をページに出す</label>' + (minor ? '<p class="faint">10代の方は、年齢をページに出せません。</p>' : '') +
      '<label class="field"><span>性別</span><select data-ag="gender">' + opt(C.GENDERS, m.gender) + '</select></label>' +
      '<label class="chk"><input type="checkbox" data-ag="genderPublic"' + (m.genderPublic ? ' checked' : '') + (!m.gender ? ' disabled' : '') + '> 性別をページに出す</label>' +
      '<p class="mini">他の人からの見え方</p><p class="ag-prev">@' + esc(m.handle) + (line ? '<span class="pf-ag">' + esc(line) + '</span>' : '<span class="faint">（年代・性別は出ません）</span>') + '</p>' +
      '<button class="btn line block" data-act="close-sheet">閉じる</button>');
  }

  // ---------- ETI特性レポート（35タイプ共通） ----------
  var TR_GLYPH = [
    '<circle cx="12" cy="12" r="6.5"/><path d="M12 5.5v13"/>',
    '<path d="M12 4.5 18 12l-6 7.5L6 12z"/>',
    '<circle cx="9" cy="12" r="4"/><circle cx="15" cy="12" r="4"/>',
    '<path d="M5 8.5h10v6H9l-3 2.5v-2.5H5z"/><path d="M15 10.5h4v5h-1v2l-2.5-2H13"/>',
    '<path d="M6 16c2.5-5 9.5-5 12 0"/><path d="M12 7v4M10 9h4"/>',
  ];
  function trChapters() { return '<ol class="tr-ch">' + TR.CHAPTERS.map(function (c, i) { return '<li>' + svg(TR_GLYPH[i], 1.2) + '<span>' + esc(c.title) + '</span></li>'; }).join('') + '</ol>'; }
  function typeReportBlock(p, o) {
    var viewer = o.own ? S.me : viewerId(), off = C.typeReportOffer(S, viewer, p.id);
    if (!off.ok || !off.code) return '';
    var pv = TR.preview(off.code, TD && TD.TYPES);
    var h = '<div class="tr-box"><p class="tr-h">この人への理解を深める</p>' +
      '<div class="tr-top"><span class="tr-emb"' + pac(p) + '>' + EMB.eti + '</span><div><b>' + esc(pv.name) + 'の特性レポート</b><span>' + esc(pv.keywords) + '</span></div></div>' + trChapters();
    if (o.own) return h + '<p class="faint">見る人には、あなたのタイプに共通の解説（' + yen(TR.PRICE_JPY) + '）が表示されます。あなたの回答や数値は使いません。</p></div>';
    if (!off.sellable) return h + '<p class="faint">' + esc(off.reason === 'self_selected' ? '自分で選んだタイプのため、レポートはありません。' : '診断で確かめたタイプだけが対象です。') + '</p></div>';
    h += '<p class="tr-note">' + esc(TR.DISCLAIMER) + '</p>';
    if (off.owned) return h + '<a class="btn block" href="#/tr/' + esc(off.code) + '">' + I.book + '購入済み・読む</a></div>';
    return h + '<button class="btn block" data-act="tr-buy" data-to="' + esc(p.id) + '">' + esc(pv.name) + 'のレポートを読む（' + yen(TR.PRICE_JPY) + '）</button></div>';
  }
  function reportLine(p, o, compact) {
    var own = !!o.own, off = C.typeReportOffer(S, own ? S.me : viewerId(), p.id);
    if (!off.ok || !off.code || (own && !C.etiOf(S, p.id).consent.show) || (!own && !off.sellable)) return '';
    var pv = TR.preview(off.code, TD && TD.TYPES); if (!pv) return '';
    return '<a class="tr-line' + (compact ? ' compact' : '') + '" href="#/tr/' + esc(off.code) + '/' + esc(p.slug) + '">' + (compact ? '' : '<span class="tr-ex">' + esc(pv.sample) + '</span>')+'<span class="tr-go">' + esc(pv.name) + (off.owned ? 'のタイプ解説の続きを読む' : 'のタイプ解説を読む') + ' ›</span></a>';
  }
  // 読む画面（購入済みだけ本文。未購入は無料の一節・続きの内容・価格）。#/tr/タイプ/ページの人
  V.tr = function (arg) {
    var parts = String(arg || '').split('/'), code = parts[0], via = parts[1] ? C.personBySlug(S, parts[1]) : null;
    var pv = TR.preview(code, TD && TD.TYPES);
    if (!pv) return { title: 'ETI特性レポート', back: '#/reports', body: '<div class="page">' + emptyState(I.lock, errText('not_found')) + '</div>' };
    var back = via ? '#/p/' + via.slug : '#/reports';
    var can = !guest() && C.canReadTypeReport(S, S.me, code);
    var el = C.ELEMENT_KEYS[pv.element] || 'anemo', col = (EL_BY[el] || {}).color;
    var h = '<div class="page tr-page" style="--pac:' + esc(col) + '"><p class="kicker">ETI TYPE REPORT</p><div class="tr-hero"><span class="tr-emb lg">' + EMB.eti + '<i>' + (ELI[el] || '') + '</i></span><h1 class="ttl">' + esc(pv.name) + '</h1><p class="muted">' + esc(pv.element) + 'の元素・' + esc(pv.weapon) + '　' + esc(pv.keywords) + '</p></div>' +
      '<p class="tr-note">' + esc(TR.DISCLAIMER) + '</p>';
    if (!can) {
      track('type_report_view', { tier: 'preview' });
      var R0 = TR.build(code, TD && TD.TYPES), vo = via ? C.typeReportOffer(S, viewerId(), via.id) : null, own7 = via && via.id === S.me && !guest();
      h += '<h2 class="sec-title">無料で読める一節</h2><p class="prose lead">' + esc(R0.lead) + '</p><p class="prose">' + esc(pv.sample) + '</p>' +
        '<h2 class="sec-title">続きで読める内容</h2>' + trChapters() +
        '<div class="tr-price"><span>' + esc(pv.name) + 'タイプ共通</span><b>' + yen(TR.PRICE_JPY) + '</b></div><p class="faint">本人の回答や数値は使いません。購入はタイプごとに1回だけです。</p>';
      if (own7) h += '<p class="faint">あなたのページを見た人には、この画面が表示されます。</p>';
      else if (vo && vo.ok && vo.sellable && vo.code === code) h += '<button class="btn block" data-act="tr-buy" data-to="' + esc(via.id) + '">続きを読む（' + yen(TR.PRICE_JPY) + '）</button>';
      else h += '<p class="faint">このタイプを公開している人のページから購入できます。</p>';
      if (via && !own7) h += '<a class="eti-compat" href="#/compat/' + esc(via.slug) + '" data-auth><span class="t"><b>自分との共通点・相性を見る</b></span>' + I.chev + '</a>';
      return { title: 'ETI特性レポート', back: back, body: h + '</div>' };
    }
    track('type_report_view', { tier: 'paid' });
    var R = TR.build(code, TD && TD.TYPES);
    h += '<p class="prose lead">' + esc(R.lead) + '</p>' + R.chapters.map(function (c, i) {
      return '<section class="eti-ch tr-sec"><h2>' + svg(TR_GLYPH[i], 1.2) + esc(c.title) + '</h2>' + c.lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</section>';
    }).join('') + '<p class="faint">' + esc(R.note) + '</p><p class="faint">文案の版 ' + esc(R.version) + '（監修前）。傾向の説明であり、医療・心理の診断や人柄の優劣を決めるものではありません。</p></div>';
    return { title: 'ETI特性レポート', back: back, body: h };
  };
  // 購入内容の確認（テスト決済の模擬）
  V.trbuy = function (id) {
    var p = S.typeReports.filter(function (x) { return x.id === id && x.buyer === S.me; })[0];
    if (!p) return { title: '購入', back: '#/me', body: '<div class="page">' + emptyState(I.lock, errText('forbidden')) + '</div>' };
    if (p.status === 'paid') { setTimeout(function () { go('#/tr/' + p.typeCode); }, 0); return null; }
    var pv = TR.preview(p.typeCode, TD && TD.TYPES), back = person(p.via) ? '#/p/' + person(p.via).slug : '#/me';
    var h = '<div class="page"><p class="kicker">CHECKOUT</p><h1 class="ttl">購入内容の確認</h1><div class="panel">' +
      '<div class="tr-top"><span class="tr-emb">' + EMB.eti + '</span><div><b>' + esc(pv.name) + 'の特性レポート</b><span>ETI 35タイプ共通・5章</span></div></div>' +
      '<dl class="facts"><dt>内容</dt><dd>' + esc(pv.chapters.join('・')) + '</dd><dt>お支払い</dt><dd>1回のみ（タイプごと。同じタイプは再購入なし）</dd></dl>' +
      '<p class="tr-note">' + esc(TR.DISCLAIMER) + '</p><hr class="rule"><div class="total"><span class="muted">税込総額</span><span class="price">' + yen(p.amountJPY) + '</span></div></div>';
    if (p.status === 'refund_due') return { title: '購入', back: back, body: h + '<div class="notice">' + I.info + '<span>同じタイプを別の手続きで購入済みのため、この支払いは返金の対象です（デモでは処理しません）。</span></div><a class="btn block" href="#/tr/' + esc(p.typeCode) + '">レポートを読む</a></div>' };
    if (p.status === 'canceled') return { title: '購入', back: back, body: h + '<div class="notice">' + I.info + '<span>キャンセルしました。</span></div></div>' };
    return { title: '購入', back: back, body: h + '<div class="notice">' + I.info + '<span>テスト決済の模擬です。実際の請求は起きません。<span class="tag mock">模擬</span></span></div>' +
      '<button class="btn block" data-act="tr-pay" data-id="' + esc(p.id) + '">テスト決済で支払う（' + yen(p.amountJPY) + '）</button><button class="btn line block" data-act="tr-cancel" data-id="' + esc(p.id) + '">キャンセルする</button></div>' };
  };
  // 証の説明（入口）
  V.proofinfo = function () {
    var ex = function (t) { return proofEmb({ kind: 'element', element: '氷', tier: t }); };
    var h = '<div class="page proofinfo"><p class="kicker">PROOF</p><h1 class="ttl">診断の証</h1>' +
      '<p class="faint center pi-cap">見本（氷）・まだ持っていない段階は飾れません</p><div class="pi-row">' + C.PROOF_TIERS.map(function (t) { return '<div>' + ex(t) + '<b>' + C.PROOF_TIER_JA[t] + '</b><span>' + (t === 'diagnosed' ? '診断で届く章' : t === 'analyzed' ? '解析で覚醒' : '完全解析で結晶に') + '</span></div>'; }).join('') + '</div>' +
      '<p class="muted center">元素診断・邪眼診断の章を、あなたのページに飾れます。解析・完全解析を購入済みなら、段階は自動で反映されます。</p>' +
      (STANDALONE ? '<button class="btn block" data-act="rediag">元素診断を受ける（無料）</button>' : '<a class="btn block" href="/">元素診断を受ける（無料）</a>') +
      '<a class="btn line block" href="#/p/toru">見本の旅人の証を見る</a>' + selfCta('proofinfo') + '</div>';
    return { title: '診断の証', back: guest() ? '#/card' : '#/me', body: h };
  };


  // =====================================================================
  // 第1段階：個人ページ（自由なブロック・見た目のプリセット・はじめ方・かんたん入力・傾向の指標・理解を深める相性）
  //   ・運営サイトの夜紺・墨黒・白銀は外枠だけ。利用者のページは、限られたプリセットの中で見た目を選べる。
  //   ・ブロックは文字と素材 ID だけ。動画は外部リンク（埋め込みなし）。空のブロックは公開側に出さない。
  // =====================================================================
  var SEC_EN = { about: 'ABOUT', eti: 'NATURE', diagnosis: 'DIAGNOSIS', journey: 'JOURNEY', playstyle: 'PLAY', likes: 'FAVORITES', values: 'VALUES', gallery: 'GALLERY', works: 'WORKS', links: 'LINKS' };
  var TYPE_EN = { text: 'NOTE', gallery: 'GALLERY', links: 'LINKS', video: 'VIDEO', tags: 'TAGS', list: 'NOTES', oshi: 'OSHI', commission: 'COMMISSION', image: '' };
  var TYPE_ICON = {
    text: '<path d="M5 6.5h14M5 11h14M5 15.5h9"/>', heading: '<path d="M6 5v14M18 5v14M6 12h12"/>', image: '<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="m4 16 5-5 4 4 3-3 4 4"/>',
    gallery: '<rect x="3.5" y="5" width="8" height="6" rx="1"/><rect x="12.5" y="5" width="8" height="6" rx="1"/><rect x="3.5" y="13" width="17" height="6" rx="1"/>',
    links: '<path d="M10 14a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 0 0-5.7-5.7L11.4 6.9"/><path d="M14 10a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 0 0 5.7 5.7l1.2-1.2"/>', video: '<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="m10.5 9.5 4 2.5-4 2.5z"/>',
    divider: '<path d="M4 12h6M14 12h6"/><path d="m12 10 1 2-1 2-1-2z"/>', tags: '<path d="M4 11.5V5h6.5l9 9-6.5 6.5z"/><circle cx="8" cy="8.5" r="1"/>', list: '<path d="M9 7h11M9 12h11M9 17h11"/><circle cx="5" cy="7" r=".8"/><circle cx="5" cy="12" r=".8"/><circle cx="5" cy="17" r=".8"/>',
    oshi: '<path d="M12 19s-6.5-4-6.5-8.5A3.5 3.5 0 0 1 12 8.6a3.5 3.5 0 0 1 6.5 1.9C18.5 15 12 19 12 19z"/><path d="m16.5 4 .6 1.3 1.4.2-1 1 .2 1.4-1.2-.7-1.2.7.2-1.4-1-1 1.4-.2z"/>', commission: '<path d="M4 20 15.5 8.5l-4-4L0 16"/><path d="m14 4 6 6"/><path d="M4 20h7"/>',
  };
  var TPL_ICON = { oshi: 'oshi', policy: 'list', fandoms: 'tags', dislikes: 'text', party: 'list', clips: 'video', works: 'gallery', commission: 'commission', pricing: 'list', favorite: 'text' };
  var PALETTE = svg('<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.6-.9 1.2-1.8-.5-1-.1-2.2 1.2-2.2H17a3.5 3.5 0 0 0 3.5-3.5c0-5.2-3.8-9.5-8.5-9.5z"/><circle cx="8" cy="11" r="1"/><circle cx="11" cy="7.5" r="1"/><circle cx="15.5" cy="8.5" r="1"/>', 1.4);
  function tIcon(t) { return svg(TYPE_ICON[t] || TYPE_ICON.text, 1.3); }
  function nl(t) { return esc(t).replace(/\n/g, '<br>'); }
  var EXT_MARK = '<i class="ext-mark" aria-label="外部サイト">' + svg('<path d="M14 5h5v5M19 5l-8 8M17 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4"/>', 1.8) + '</i>';
  function extBtn(url, inner, cls) { return '<button class="' + cls + ' ext" data-act="ext-link" data-url="' + esc(url) + '">' + inner + EXT_MARK + '</button>'; }   // 第12回：外部サイトへ移ることを印で示す（https のみ）
  var STATUS_JA = { open: '受付中', closed: '受付停止中', soon: '受付準備中' };
  var CB = {
    text: function (b) { return '<div class="cb-text">' + nl(b.body) + '</div>'; },
    image: function (b) { return b.src ? '<figure class="cb-img sz-' + b.size + '"><img src="' + esc(asset(b.src)) + '" alt="' + esc(b.caption || '') + '" loading="lazy">' + (b.caption ? '<figcaption>' + esc(b.caption) + '</figcaption>' : '') + '</figure>' : ''; },
    // 第37回：本人が選んだ代表写真1枚 → 短い文章の順。ほかの写真は消さずに保存したまま（編集から代表を変えられる）
    gallery: function (b) {
      var it = b.items[Math.min(b.cover | 0, b.items.length - 1)] || b.items[0];
      return '<div class="cb-gal one">' + (it ? '<figure><img src="' + esc(asset(it.src)) + '" alt="' + esc(it.caption || '') + '" loading="lazy">' + (it.caption ? '<figcaption>' + esc(it.caption) + '</figcaption>' : '') + '</figure>' : '') + '</div>' +
        (b.body ? '<p class="cb-gal-body">' + esc(b.body).replace(/\n/g, '<br>') + '</p>' : '');
    },
    links: function (b) { return '<div class="cb-links st-' + b.style + '">' + b.items.map(function (it) { return extBtn(it.url, '<span class="t"><b>' + esc(it.label) + '</b><span>' + esc(C.urlHost(it.url)) + '</span></span>' + I.chev, 'cb-link'); }).join('') + '</div>'; },
    video: function (b) { return '<div class="cb-video">' + b.items.map(function (it) { return extBtn(it.url, '<span class="play">' + svg('<path d="m9.5 7.5 7 4.5-7 4.5z"/>', 1.4) + '</span><span class="t"><b>' + esc(it.label || it.platform) + '</b><span>' + esc(it.platform) + '・' + esc(C.urlHost(it.url)) + '</span></span>', 'cb-vid'); }).join('') + '<p class="faint">動画は外部サイトで開きます（このページには読み込みません）。</p></div>'; },
    divider: function (b) { return '<div class="cb-div st-' + b.style + '" role="separator"><i></i>' + (b.style === 'star' ? '<span>' + svg('<path d="m12 5 1.4 5.6L19 12l-5.6 1.4L12 19l-1.4-5.6L5 12l5.6-1.4z"/>', 1.1) + '</span><i></i>' : '') + '</div>'; },
    tags: function (b) { return '<div class="chips cb-tags">' + b.tags.map(function (t) { return '<span class="chip">' + esc(t) + '</span>'; }).join('') + '</div>'; },
    list: function (b) { return '<dl class="cb-list">' + b.items.map(function (it) { return '<div><dt>' + esc(it.k) + '</dt><dd>' + esc(it.v) + '</dd></div>'; }).join('') + '</dl>'; },
    oshi: function (b) { return '<div class="cb-oshi">' + b.items.map(function (it) { return '<div class="oshi">' + (it.src ? '<img src="' + esc(asset(it.src)) + '" alt="">' : '<span class="o-ic">' + tIcon('oshi') + '</span>') + '<div><b>' + esc(it.name) + '</b>' + (it.from ? '<span class="from">' + esc(it.from) + '</span>' : '') + (it.note ? '<p>' + esc(it.note) + '</p>' : '') + '</div></div>'; }).join('') + '</div>'; },
    commission: function (b) {
      return '<div class="cb-com"><span class="cstat s-' + b.status + '"><i></i>' + STATUS_JA[b.status] + '</span>' + (b.note ? '<p class="cb-text">' + nl(b.note) + '</p>' : '') +
        (b.menu.length ? '<div class="menu">' + b.menu.map(function (m) { return '<div class="mi"><b>' + esc(m.name) + '</b><span class="pr">' + esc(m.price) + '</span>' + (m.note ? '<span class="nt">' + esc(m.note) + '</span>' : '') + '</div>'; }).join('') + '</div>' : '') +
        b.links.map(function (l) { return extBtn(l.url, esc(l.label) + I.chev, 'btn line block'); }).join('') + '</div>';
    },
  };
  function blockTitle(b) { return b.title || (C.TEMPLATES[b.template] || {}).ja || C.BLOCK_TYPES[b.type]; }
  function headHtml(en, title, tools) { return '<div class="sec-h">' + (en ? '<span class="en">' + esc(en) + '</span>' : '') + '<h3>' + esc(title) + '</h3>' + (tools || '') + '</div>'; }
  function blockTools(b, i, n, custom) {
    // 編集中の道具は「編集」と「⋯」の2つだけ（並べ替え・隠す・削除は ⋯ の中）
    return '<span class="sec-tools"><button class="pill-edit" data-act="' + (custom ? 'blk-edit' : editActFor(b.id)) + '" data-sec="' + esc(b.id) + '">' + I.edit + '編集</button><button class="pen more-dots" data-act="block-menu" data-i="' + i + '" aria-label="並べ替え・隠す">' + svg('<circle cx="6" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18" cy="12" r="1"/>', 2) + '</button></span>';
  }
  // 押すと開く編集（診断の欄は「表示の設定」から。編成は一つずつ押す）
  var TAP_ACT = { about: 'sec-edit', likes: 'like-pick', battle: 'battle-pick', welcome: 'welcome-edit', party: 'party-edit', journey: 'sec-edit', playstyle: 'sec-edit', values: 'sec-edit', gallery: 'sec-edit', works: 'sec-edit', links: 'sec-edit' };
  var TOP_NOTE = { about: '自己紹介は、ページのいちばん上に表示しています。', likes: '好きなもののタグは、ページのいちばん上に表示しています。下には「いちばん好きなこと」と推しが並びます。' };
  function blockHtml(b, p, o, i, n, first) {
    var c = p.custom && p.custom[b.id], tools = o.edit ? blockTools(b, i, n, !!c) : '';
    var ins = o.edit ? '<button class="ins" data-act="add-sec" data-after="' + i + '" aria-label="ここにブロックを追加">' + I.plus + '</button>' : '';
    if (c) {
      var empty = C.blockIsEmpty(c);
      if (empty && !o.edit) return '';
      if (c.type === 'heading') return '<div class="cb-heading" data-sec-id="' + b.id + '">' + (c.sub ? '<span class="en">' + esc(c.sub) + '</span>' : '') + '<h3>' + esc(c.text || '見出し') + '</h3>' + tools + '</div>' + ins;
      if (c.type === 'divider') return '<div class="cb-divwrap" data-sec-id="' + b.id + '">' + CB.divider(c) + tools + '</div>' + ins;
      var body = empty ? '<button class="cb-empty" data-act="blk-edit" data-sec="' + b.id + '">' + tIcon(c.type) + 'まだ空です。押して書く（空のままなら公開ページには出ません）</button>' : CB[c.type](c, p);
      var notitle = c.type === 'image';
      return '<section class="sec cb cbt-' + c.type + '" data-sec-id="' + b.id + '">' + (notitle && !o.edit ? '' : headHtml('', notitle ? '画像' : blockTitle(c), tools)) + body + '</section>' + ins;
    }
    // 上部に出している自己紹介・好きなもの：編集中は「上に出ています」と道具だけ
    if (o.edit && TOP_NOTE[b.id] && o.home) return '<section class="sec top-note" data-sec-id="' + b.id + '">' + headHtml('', PROF.options.blocks[b.id], tools) + '<p class="faint">' + TOP_NOTE[b.id] + '</p></section>' + ins;
    if (b.id === 'about' && !o.edit) return '';
    if (b.id === 'works' && linksHost(p) === 'links') return '';
    if (b.id === 'diagnosis' && !F('eti_individual') && (p.blocks || []).some(function (x) { return (typeof x === 'string' ? x : x.show && x.id) === 'eti'; })) return '';   // 診断の結果は「元素診断で見る私」に一つにまとめた   // 作品は「作品・リンク」にまとめて出す
    var body2 = SEC[b.id] ? SEC[b.id](p, o) : '';
    if (!body2 && !o.edit) return '';
    var title = PROF.options.blocks[b.id] || b.id;
    if (b.id === 'likes') title = p.featured ? 'いちばん好きなこと・好きなもの' : '好きなもの';   // 第35回：推しキャラは「原神での私」へ移した
    var areaName = Object.keys(C.AREAS).some(function (k) { return C.AREAS[k] === title; });
    var head = !o.edit && ((first && AREA_SKIP_TITLE[b.id]) || areaName) ? '' : headHtml('', title, tools);   // 第12回：領域の見出しと同じ名前の小見出しは出さない
    return '<section class="sec s-' + b.id + '" data-sec-id="' + b.id + '">' + head + (body2 || '<p class="faint">まだ書かれていません。「編集」から追加できます。</p>') + '</section>' + ins;
  }
  function coverOf(p) { var c = p.design.cover; if (c === 'portrait' && !p.avatar) c = 'card'; if (c === 'banner' && !p.banner) c = 'card'; return c; }
  // 追加テーマは、明るい既存テーマ（淡色・白銀）の読みやすさの調整を受け継いで色だけ変える
  // 第29回：テーマは夜紺・白銀・元素カラーの3つ。配色はすべて C.PALETTES の変数で渡す（固定色を画面ごとに持たない）
  //   書体・見出し・枠・文字の配置は選ばせず、テーマの決まりとして固定（名前と見出しは明朝、本文と操作はゴシック）
  var PAL_VARS = ['bg', 'bg2', 'surface', 'surface2', 'surface3', 'line', 'line2', 'line3', 'silver', 'text', 'sub', 'faint', 'gold', 'on', 'panel', 'icon', 'ok', 'heart'];
  function themeOf(p) { return C.pageTheme(p, p && p.id === S.me && UI.themeDraft ? UI.themeDraft : ''); }
  function pageAccent(p, t) {
    t = t || themeOf(p);
    if (t.theme === 'element') return t.palette.silver;
    return C.accentFor(accentOf(p), p.accent ? '' : keyOf(p), t.light);
  }
  function palVars(t) {
    var pal = t.palette;
    return PAL_VARS.map(function (k) { return '--' + k + ':' + pal[k]; }).join(';') + ';--tint:' + (t.light ? pal.text : '#ffffff') + ';--pg:linear-gradient(180deg,' + pal.bg2 + ',' + pal.bg + ')';
  }
  function applyPageTheme(p) {
    var t = themeOf(p), de = document.documentElement, pal = t.palette;
    PAL_VARS.forEach(function (k) { de.style.setProperty('--' + k, pal[k]); });
    de.style.setProperty('--tint', t.light ? pal.text : '#ffffff');
    de.style.setProperty('--ac', p ? pageAccent(p, t) : '#9fb4c2');
    UI.pageLight = t.light; de.setAttribute('data-theme', t.key); de.setAttribute('data-art', t.light ? 'silver' : 'night'); de.style.colorScheme = t.light ? 'light' : 'dark';
    var mt = document.querySelector('meta[name="theme-color"]'); if (mt) mt.setAttribute('content', pal.bg);
    // 私の記録（/mypage）が最初から同じ色で開けるよう、本人の保存済みのテーマの色だけをこの端末に覚える（試し見の間は覚えない）
    if (LIVE.on && p && S && p.id === S.me && !UI.themeDraft && UI.themeKept !== t.key) { UI.themeKept = t.key; try { localStorage.setItem('sc_theme_v1', JSON.stringify(C.themeVars(p))); } catch (e) { /* 私の記録が自分で確かめる */ } }
    return t;
  }
  function themeAttr(p) {
    var t = themeOf(p), col = pageAccent(p, t), el = t.light ? C.accentFor((EL_BY[keyOf(p)] || {}).color || col, keyOf(p), true) : ((EL_BY[keyOf(p)] || {}).color || col);
    return ' th-' + t.theme + (t.light ? ' th-light' : '') + ' fn-mincho al-center fr-line hd-line cv-' + coverOf(p) + '" data-theme="' + t.key + '" style="' + palVars(t) + ';--pac:' + esc(col) + ';--el:' + esc(el);
  }

  // ---------- 傾向の指標（両極・5段階。数値は出さない） ----------
  function paramRow(x) {
    var d = C.PARAM_DEF[x.key];
    return '<div class="prm' + (x.public ? '' : ' off') + '"><span class="l">' + esc(d.left) + '</span><span class="track" aria-label="' + esc(d.left + 'と' + d.right + 'の間の5段階のうち' + x.level + '段階目') + '">' +
      [1, 2, 3, 4, 5].map(function (n) { return '<i class="' + (n === x.level ? 'on' : '') + '"></i>'; }).join('') + '</span><span class="r">' + esc(d.right) + '</span>' + (x.public ? '' : '<em>非公開</em>') + '</div>';
  }
  function paramsHtml(p, o) {
    var list = C.paramsFor(S, ETI, o.own ? S.me : viewerId(), p.id);
    if (!list.length) return '';
    return '<div class="params"><p class="prm-h"><span>傾向</span><em>左右どちらにも良さがあります</em></p>' + list.map(paramRow).join('') +
      (o.own ? '<button class="btn line small" data-act="param-edit">公開する指標を選ぶ</button>' : '') + '<p class="faint">元素診断の回答から、大まかな傾向だけを5段階で表示しています。数値や回答は表示しません。</p></div>';
  }
  function paramSheet() {
    var list = C.paramsFor(S, ETI, S.me, S.me);
    openSheet('<h2 class="sheet-t">表示する傾向</h2><p class="faint">診断タイプの公開に同意していると、5つの傾向を表示します。見せたくない項目だけ外せます。</p><div class="panel">' + list.map(function (x) {
      var d = C.PARAM_SHOW[x.key];
      return '<div class="setting"><span class="t"><b>' + esc(d.name) + '</b><span>' + esc(d.left) + ' ↔ ' + esc(d.right) + '</span></span>' + toggle('pm_' + x.key, x.public, ' data-param="' + x.key + '"') + '</div>';
    }).join('') + '</div><button class="btn line block" data-act="close-sheet">閉じる</button>');
  }

  // ---------- ブロックの追加・編集 ----------
  function addBlockSheet(after) {
    UI.addAfter = after;
    var m = me(), hidden = m.blocks.map(function (b, i) { return { b: b, i: i }; }).filter(function (x) { return !x.b.show && !m.custom[x.b.id]; });
    openSheet('<h2 class="sheet-t">ブロックを追加</h2>' +
      '<p class="mini">テンプレート</p><div class="bk-grid">' + Object.keys(C.TEMPLATES).map(function (k) { return '<button class="bk" data-act="blk-add" data-kind="' + k + '">' + tIcon(TPL_ICON[k]) + '<span>' + esc(C.TEMPLATES[k].ja) + '</span></button>'; }).join('') + '</div>' +
      '<p class="mini">基本のブロック</p><div class="bk-grid">' + Object.keys(C.BLOCK_TYPES).filter(function (k) { return k !== 'oshi' && k !== 'commission'; }).map(function (k) { return '<button class="bk" data-act="blk-add" data-kind="' + k + '">' + tIcon(k) + '<span>' + esc(C.BLOCK_TYPES[k]) + '</span></button>'; }).join('') + '</div>' +
      (hidden.length ? '<p class="mini">隠しているセクション</p><div class="list">' + hidden.map(function (x) { return '<button class="frow as-btn" data-act="block-show" data-i="' + x.i + '"><span class="sq">' + I.plus + '</span><span class="t"><b>' + esc(PROF.options.blocks[x.b.id]) + '</b><span>' + esc(SEC_HINT[x.b.id] || '') + '</span></span></button>'; }).join('') + '</div>' : '') +
      '<p class="faint">書きたいものだけを足してください。空のブロックは公開ページに出ません。</p><button class="btn line block" data-act="close-sheet">閉じる</button>');
  }
  function rowsField(arr, name, cols, addLabel, max) {
    return '<div class="rows">' + arr.map(function (it, i) {
      return '<div class="brow">' + cols.map(function (c) {
        var v = it && it[c.k] != null ? it[c.k] : '';
        return c.area ? '<textarea name="' + name + '.' + i + '.' + c.k + '" rows="2" maxlength="' + c.max + '" placeholder="' + esc(c.ph) + '">' + esc(v) + '</textarea>' : '<input name="' + name + '.' + i + '.' + c.k + '" maxlength="' + c.max + '" placeholder="' + esc(c.ph) + '" value="' + esc(v) + '"' + (c.type ? ' type="' + c.type + '" inputmode="url"' : '') + '>';
      }).join('') + '<button type="button" class="pen" data-act="blk-rowdel" data-arr="' + name + '" data-i="' + i + '" aria-label="この行を消す">' + I.x + '</button></div>';
    }).join('') + '</div>' + (arr.length < max ? '<button type="button" class="btn line small" data-act="blk-row" data-arr="' + name + '">' + I.plus + esc(addLabel) + '</button>' : '');
  }
  function optSel(name, opts, cur) { return '<select name="' + name + '">' + Object.keys(opts).map(function (k) { return '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' + esc(opts[k]) + '</option>'; }).join('') + '</select>'; }
  function mediaThumb(mid) { var src = me().media[mid] ? me().media[mid].src : ''; return src ? '<img src="' + esc(asset(src)) + '" alt="">' : ''; }
  function blockEditor(cid) {
    var m = me(), cur = m.custom[cid];
    if (!cur) return;
    if (!UI.bdraft || UI.bdraft.id !== cid) UI.bdraft = { id: cid, d: JSON.parse(JSON.stringify(cur)) };
    var d = UI.bdraft.d, t = d.type, f = '', url = { k: 'url', max: 200, ph: 'https://…', type: 'url' };
    var titleF = '<label class="field"><span>見出し</span><input name="title" maxlength="30" value="' + esc(d.title || '') + '" placeholder="' + esc(blockTitle(d)) + '"></label>';
    var L = C.MEDIA_LIMITS;
    if (t === 'text') f = titleF + '<label class="field"><span>文章 <em>800字まで・改行はそのまま表示</em></span><textarea name="body" rows="7" maxlength="800">' + esc(d.body || '') + '</textarea></label>';
    else if (t === 'heading') f = '<label class="field"><span>見出し</span><input name="text" maxlength="30" value="' + esc(d.text || '') + '"></label><label class="field"><span>副題 <em>英字など・空欄でも可</em></span><input name="sub" maxlength="40" value="' + esc(d.sub || '') + '"></label>';
    else if (t === 'image') f = '<input type="hidden" name="media" value="' + esc(d.media || '') + '"><div class="bimg">' + (d.media ? mediaThumb(d.media) : '<span class="faint">まだ画像がありません</span>') + '</div><label class="btn line small upl">' + I.image + (d.media ? '画像を替える' : '画像を選ぶ') + '<input type="file" accept="image/*" data-bupload="image" hidden></label>' +
      '<label class="field"><span>説明</span><input name="caption" maxlength="40" value="' + esc(d.caption || '') + '"></label><label class="field"><span>大きさ</span>' + optSel('size', { wide: '横いっぱい', half: '半分', round: '丸く' }, d.size) + '</label>';
    else if (t === 'gallery') f = titleF + '<input type="hidden" name="layout" value="wide">' +
      '<p class="faint">ページには代表写真を1枚だけ大きく出します。' + (d.items.length > 1 ? 'ほかの写真は消さずに残しています。代表にする1枚を選んでください。' : '') + '</p>' +
      '<div class="rows">' + d.items.map(function (it, i) { return '<div class="brow img"><input type="hidden" name="items.' + i + '.media" value="' + esc(it.media) + '">' + mediaThumb(it.media) + '<input name="items.' + i + '.caption" maxlength="30" placeholder="ひとこと（任意）" value="' + esc(it.caption || '') + '">' + (d.items.length > 1 ? '<label class="cover-pick"><input type="radio" name="cover" value="' + i + '"' + ((d.cover | 0) === i ? ' checked' : '') + '>代表</label>' : '<input type="hidden" name="cover" value="0">') + '<button type="button" class="pen" data-act="blk-rowdel" data-arr="items" data-i="' + i + '" aria-label="消す">' + I.x + '</button></div>'; }).join('') + '</div>' +
      (!d.items.length ? '<label class="btn line small upl">' + I.plus + '代表写真を選ぶ<input type="file" accept="image/*" data-bupload="gallery" hidden></label>' : '') +
      '<label class="field"><span>文章 <em>200字まで・写真の下に出ます</em></span><textarea name="body" rows="3" maxlength="200">' + esc(d.body || '') + '</textarea></label>';
    else if (t === 'links') f = titleF + '<label class="field"><span>見せ方</span>' + optSel('style', { list: '一覧', buttons: 'ボタン' }, d.style) + '</label>' + rowsField(d.items, 'items', [{ k: 'label', max: 30, ph: '表示名' }, url], 'リンクを加える', 8);
    else if (t === 'video') f = titleF + rowsField(d.items, 'items', [{ k: 'label', max: 40, ph: '動画の題名' }, url], '動画リンクを加える', 4) + '<p class="faint">YouTube・X・TikTok・ニコニコ などの URL。ページには埋め込まず、外部で開きます。</p>';
    else if (t === 'divider') f = '<label class="field"><span>線の種類</span>' + optSel('style', { star: '星', line: '細線', space: '余白だけ' }, d.style) + '</label>';
    else if (t === 'tags') f = titleF + '<label class="field"><span>タグ <em>読点・空白で区切る（16個まで）</em></span><input name="tags" maxlength="300" value="' + esc((d.tags || []).join('、')) + '"></label>';
    else if (t === 'list') f = titleF + rowsField(d.items, 'items', [{ k: 'k', max: 20, ph: '項目' }, { k: 'v', max: 80, ph: '説明' }], '項目を加える', 10);
    else if (t === 'oshi') f = titleF + rowsField(d.items, 'items', [{ k: 'name', max: 20, ph: '推しの名前・呼び名' }, { k: 'from', max: 30, ph: 'どこで出会ったか' }, { k: 'note', max: 80, ph: '好きなところ', area: true }], '推しを加える', 6);
    else if (t === 'commission') f = titleF + '<label class="field"><span>受付状況</span>' + optSel('status', STATUS_JA, d.status) + '</label><label class="field"><span>案内 <em>300字まで</em></span><textarea name="note" rows="4" maxlength="300">' + esc(d.note || '') + '</textarea></label>' +
      '<p class="mini">料金の目安</p>' + rowsField(d.menu, 'menu', [{ k: 'name', max: 20, ph: '内容' }, { k: 'price', max: 20, ph: '料金（例：8,000円〜）' }, { k: 'note', max: 60, ph: 'ひとこと' }], 'メニューを加える', 6) +
      '<p class="mini">依頼の窓口</p>' + rowsField(d.links, 'links', [{ k: 'label', max: 30, ph: '表示名' }, url], '窓口を加える', 3) + '<p class="faint">料金や受付は、あなたが外部サービスで行うものです。星縁では決済しません。</p>';
    openSheet('<form id="blkForm" data-cid="' + esc(cid) + '"><h2 class="sheet-t">' + tIcon(t) + esc(C.BLOCK_TYPES[t]) + '</h2>' + f +
      '<div class="row sheet-actions"><button type="button" class="btn quiet" data-act="blk-del" data-sec="' + esc(cid) + '">削除</button><span class="sp"></span><button type="button" class="btn line" data-act="close-sheet">やめる</button><button class="btn" type="submit">保存する</button></div></form>' +
      (t === 'image' || t === 'gallery' ? '<p class="faint">画像は端末で ' + L.imageKB + 'KB 以下に縮めてから保存します。画像の合計は ' + L.totalKB + 'KB まで（いま ' + Math.round(C.mediaBytes(m) / 1024) + 'KB）。</p>' : ''));
  }
  function readBlk(f) {
    var x = {};
    Array.prototype.forEach.call(f.elements, function (el) {
      if (!el.name || (el.type === 'radio' && !el.checked)) return;
      var parts = el.name.split('.');
      if (parts.length === 1) { x[el.name] = el.value; return; }
      var a = parts[0], i = +parts[1];
      x[a] = x[a] || []; x[a][i] = x[a][i] || {}; x[a][i][parts[2]] = el.value;
    });
    Object.keys(x).forEach(function (k) { if (Array.isArray(x[k])) x[k] = x[k].filter(Boolean); });
    if (typeof x.tags === 'string') x.tags = x.tags.split(/[、,，\s]+/).filter(Boolean);
    return x;
  }
  function syncDraft() { var f = document.getElementById('blkForm'); if (f && UI.bdraft) Object.assign(UI.bdraft.d, readBlk(f)); }

  // ---------- 見た目・はじめ方 ----------
  // 第29回：見た目の設定は「テーマ（3つ）」と「表紙」だけ。テーマは縮小見本で選び、選んだ時点でページに仮反映、「このテーマを適用」で保存。
  //   閉じたら適用していない変更は破棄して元のテーマに戻す（画面にもそう書く）
  function themeThumb(m, th, cur, direct) {
    var t = C.pageTheme(m, th), pal = t.palette, ac = th === 'element' ? pal.silver : C.accentFor(accentOf(m), m.accent ? '' : keyOf(m), t.light);
    var lab = C.DESIGN_OPTIONS.theme[th] + (th === 'element' ? '（' + t.elementName + '）' : '');
    return '<button class="thm' + (cur === th ? ' on' : '') + '" data-act="' + (direct ? 'design" data-k="theme' : 'theme-pick') + '" data-v="' + th + '" aria-pressed="' + (cur === th) + '" aria-label="' + esc(lab) + '">' +
      '<span class="thm-prev" style="background:linear-gradient(180deg,' + pal.bg2 + ',' + pal.bg + ');color:' + pal.text + ';border-color:' + pal.line2 + '">' +
        '<i class="c" style="background:linear-gradient(135deg,' + pal.surface3 + ',' + pal.surface + ')"></i><i class="a" style="background:' + pal.surface2 + ';border-color:' + ac + '"></i>' +
        '<b style="color:' + pal.text + '">' + esc(m.name) + '</b><i class="l" style="background:' + pal.sub + '"></i><i class="l s" style="background:' + pal.faint + '"></i>' +
        '<i class="p" style="background:' + pal.surface + ';border-color:' + pal.line + '"><em style="background:' + ac + '"></em></i>' +
        '<span class="ck" style="background:' + ac + ';color:' + pal.on + '">' + I.check + '</span></span>' +
      '<span class="thm-n">' + esc(C.DESIGN_OPTIONS.theme[th]) + '</span><span class="thm-s">' + (th === 'element' ? 'カードの' + esc(t.elementName) + '元素' : th === 'night' ? '標準' : '明るい配色') + '</span></button>';
  }
  function designSheet() {
    var m = me(), d = m.design, saved = C.pageTheme(m).theme, cur = UI.themeDraft || saved, et = C.pageTheme(m, 'element');
    var dirty = cur !== saved;
    openSheet('<h2 class="sheet-t">' + PALETTE + 'ページの見た目</h2>' +
      '<div class="thm-row" role="group" aria-label="テーマ">' + Object.keys(C.DESIGN_OPTIONS.theme).map(function (th) { return themeThumb(m, th, cur); }).join('') + '</div>' +
      '<p class="faint thm-note">' + (cur === 'element' ? '元素カラーは、旅人カードのテーマ元素（いまは' + esc(et.elementName) + '）に合わせて色が変わります。カードの画像は変わりません。' : '書体や配置はテーマに合わせて自動で整えます。') + '</p>' +
      '<button class="btn block" data-act="theme-apply"' + (dirty ? '' : ' disabled') + '>' + (dirty ? 'このテーマを適用' : '適用中のテーマです') + '</button>' +
      (dirty ? '<p class="faint thm-note">いまは見本としてページに当てています。適用せずに閉じると、元のテーマに戻ります。</p>' : '') +
      '<div class="dz"><p class="mini">表紙</p><div class="seg-chips">' + Object.keys(C.DESIGN_OPTIONS.cover).map(function (v) {
        return '<button class="chip" data-act="design" data-k="cover" data-v="' + v + '" aria-pressed="' + (d.cover === v) + '">' + esc(C.DESIGN_OPTIONS.cover[v]) + '</button>'; }).join('') + '</div>' +
      '<div class="row"><label class="btn line small upl">' + I.user + 'プロフィール画像' + (m.avatar ? '（設定済み）' : '') + '<input type="file" accept="image/*" data-mupload="avatar" hidden></label><label class="btn line small upl">' + I.image + '好きな画像' + (m.banner ? '（設定済み）' : '') + '<input type="file" accept="image/*" data-mupload="banner" hidden></label></div>' +
      '<p class="faint">プロフィール画像は ' + C.MEDIA_LIMITS.avatarKB + 'KB、好きな画像は ' + C.MEDIA_LIMITS.bannerKB + 'KB まで（端末で縮めます）。画像がない間は、旅人カードを表紙にします。</p></div>' +
      '<button class="btn line block" data-act="close-sheet">' + (dirty ? '適用せずに閉じる' : '閉じる') + '</button>');
  }
  // 第29回：編集できるものを5つの分類にまとめた入口（ページ上の各項目を直接押しても同じ画面が開く。設定は一か所ずつ）
  var EDIT_GROUPS = [
    ['基本情報', [['prof-quick', '', '名前・年代・性別・MBTI・SNS'], ['intro-edit', '', '自己紹介'], ['ptag-edit', '', 'プロフィールタグ']]],
    ['見た目', [['design-open', '', 'テーマ・表紙'], ['ava-menu', '', '写真と背景'], ['starter-open', '', '項目の並び（はじめ方）']]],
    ['交流', [['welcome-edit', '', '交流の歓迎・配慮してほしいこと']]],
    ['原神・価値観', [['fav-edit', '', '好きなキャラ'], ['elb-edit', '', '好きな元素・戦い方'], ['basic-edit', '', 'プレイ情報'], ['play-edit', '', '原神で好きなこと・旅の楽しみ方'], ['care-edit', '', '価値観（大切にしていること）']]],
  ];
  function editMenuSheet() {
    openSheet('<h2 class="sheet-t">編集する項目</h2>' + EDIT_GROUPS.map(function (g) {
      return '<div class="em-g"><p class="mini">' + esc(g[0]) + '</p><div class="em-list">' + g[1].map(function (x) {
        return '<button class="em-i" data-act="' + x[0] + '"' + (x[1] ? ' data-sec="' + x[1] + '"' : '') + '><span>' + esc(x[2]) + '</span>' + I.chev + '</button>'; }).join('') + '</div></div>';
    }).join('') + '<div class="em-g"><p class="mini">公開設定</p><div class="em-list"><a class="em-i" href="#/settings"><span>公開範囲・UID・ブロック</span>' + I.chev + '</a></div><p class="faint">公開範囲は見た目と分けて、設定画面だけで変えます。</p></div>' +
      '<button class="btn line block" data-act="close-sheet">閉じる</button>');
  }
  function starterSheet() {
    openSheet('<h2 class="sheet-t">はじめ方を選ぶ</h2><p class="faint">項目の並びを当てはめます（テーマは変わりません）。書いた内容は消えません。あとから自由に変えられます。</p>' +
      Object.keys(C.STARTERS).map(function (k) {
        var st = C.STARTERS[k];
        return '<button class="starter th-' + C.pageTheme(me()).theme + '" data-act="starter" data-k="' + k + '"><span class="st-prev"><i></i><i></i><i></i></span><span class="t"><b>' + esc(st.ja) + '</b><span>' + st.templates.map(function (t) { return esc(C.TEMPLATES[t].ja); }).join('・') + '</span></span>' + I.chev + '</button>';
      }).join('') + '<button class="btn line block" data-act="close-sheet">閉じる</button>');
  }

  // ---------- かんたん入力（定型文。外部の生成 AI は使わない） ----------
  // 第6回：質問に答えて自己紹介を作る（すべて任意。選ぶと下の欄に入り、そのまま書き換えもできる）
  function easyPanel(m) {
    return '<details class="easy intro"' + (m.about ? '' : ' open') + '><summary>' + I.spark + '質問に答えて自己紹介を作る</summary><div class="easy-in">' +
      '<p class="faint">答えたい質問だけで大丈夫です。選ぶか、自分の言葉で書いてください。</p>' +
      C.INTRO_QUESTIONS.map(function (Q) {
        return '<div class="iq"><p class="wf-k">' + esc(Q.q) + '</p><div class="seg-chips">' + Q.opts.map(function (t) { return '<button type="button" class="pill sm" data-iq="' + Q.id + '" data-v="' + esc(t) + '" aria-pressed="false">' + esc(t) + '</button>'; }).join('') + '</div>' +
          '<input name="iq_' + Q.id + '" maxlength="' + C.INTRO_ANSWER_MAX + '" placeholder="' + esc(Q.ph) + '" autocomplete="off"></div>';
      }).join('') +
      '<button type="button" class="btn line block" data-act="intro-make">' + I.spark + '文章にする（下の欄に入ります）</button></div></details>';
  }

  // ---------- 理解を深める相性（第1段階：公開プロフィールから） ----------
  var PARAM_HINT = {
    E: { L: '二人とも静かな時間を大切にするほう。少人数でゆっくり話す場が合いそうです。', R: '二人とも、にぎやかな場を楽しめるほう。', d: '人と過ごす時間の心地よさが違います。会う長さや人数を先に話しておくと安心です。' },
    O: { L: '二人とも、慣れたやり方に安心するほう。', R: '二人とも、新しいことに惹かれるほう。', d: '新しいことへの向き合い方が違います。片方が試し、片方が確かめる、という役になれます。' },
    C: { L: '二人とも、その場で決めるのが得意なほう。', R: '二人とも、計画して進めたいほう。', d: '予定の立て方が違います。決めておく部分と、その場に任せる部分を分けると進めやすくなります。' },
    A: { L: '二人とも、思ったことを率直に伝えるほう。', R: '二人とも、相手に合わせるやさしさがあるほう。', d: '伝え方の温度が違います。率直な言葉にも、気づかいの言葉にも悪気はない、と知っておくとすれ違いにくくなります。' },
    LEAD: { L: '二人とも、歩調を合わせるほう。どちらが決めるかを先に話しておくとスムーズです。', R: '二人とも、先頭に立ちたいほう。役割を分けると力が合わさります。', d: '引っ張る側と合わせる側に、自然と分かれやすい二人です。' },
    THINK: { L: '二人とも、まず動いてみるほう。', R: '二人とも、じっくり考えるほう。', d: '動き出す速さが違います。「少し考える時間を待つ」「試してから話す」をお互いに。' },
    OWN: { L: '二人とも、役割に沿って動くのが得意なほう。', R: '二人とも、自分のやり方を大切にするほう。', d: 'やり方へのこだわりが違います。任せる範囲を決めておくと、気持ちよく進めます。' },
  };
  function sideLabel(k, sd) { return C.PARAM_DEF[k][sd === 'L' ? 'left' : 'right']; }
  function compatPhase1(who, slug) {
    var m = me(), c = C.freeCompat(S, S.me, who.id), pc = C.paramCompare(S, ETI, S.me, who.id);
    if (!c.ok) return { title: '二人の共通点', back: '#/p/' + slug, body: '<div class="page">' + emptyState(I.info, errText(c.error)) + '</div>' };
    track('compat_view', { source: 'profile', mode: pc.available ? 'diagnosis' : 'likes' });
    var pa = C.publicProfile(S, who.id, S.me) || {}, mine = C.publicProfile(S, S.me, S.me);
    var oshiC = (who.oshi || []).filter(function (o) { return (m.oshi || []).indexOf(o) >= 0; });
    var common = c.likes.concat(oshiC), tend = pc.available ? pc.common : [];
    var h = '<div class="page understand reso"><div class="pair">' + av(m, 'md') + '<span class="pair-line"></span>' + av(who, 'md') + '</div><p class="kicker center">RESONANCE</p><p class="center mini">' + esc(who.name) + 'さんとあなたの共通点</p>' +
      '<h1 class="ttl center">' + esc(C.resonanceHeadline(common.length, tend.length)) + '</h1>';
    if (pa.diagnosis && mine && mine.diagnosis) h += '<div class="uc-types"><div><span>あなた</span><b>' + esc(mine.diagnosis.label) + '</b></div><span class="x">×</span><div><span>' + esc(who.name) + 'さん</span><b>' + esc(pa.diagnosis.label) + '</b></div></div>';
    // 第38回：購入できる時は、ファーストビューにも同じ価格付きボタン（末尾の枠と同じ商品）
    var topP = offerOf('pair_report', { subject: who.id });
    if (topP.status === 'buyable' || topP.status === 'pending') h += '<div class="top-buy">' + buyBtn('pair_report', { subject: who.id }, 'compat_top', { label: '相性レポート', cls: 'btn small' }) + '<a class="mini" href="#pair-offer" data-act="jump" data-to="pair-offer">相性詳細も見る</a></div>';
    h += '<div class="sec-label"><span class="en">HOBBIES</span><span class="ja">趣味の共通点</span></div>' +
      (common.length ? '<div class="chips">' + common.map(function (x) { return '<span class="chip common">' + esc(x) + '</span>'; }).join('') + '</div>' : '<p class="faint">まだ重なる好きなものは見つかっていません。相手のページから話題を探してみてください。</p>');
    h += '<div class="sec-label"><span class="en">TENDENCY</span><span class="ja">価値観・行動傾向</span></div>';
    if (pc.available) {
      h += '<div class="panel uc">' + (tend.length ? tend.map(function (x) { return '<div class="point"><span class="ic">' + EMB.eti + '</span><div><div class="lbl">' + esc(sideLabel(x.key, x.side)) + '</div><p>' + esc(PARAM_HINT[x.key][x.side]) + '</p></div></div>'; }).join('') : '<p class="faint">大きく重なる傾向は見つかりませんでした。違いがあるのも自然なことです。</p>') +
        pc.diff.map(function (x) { return '<div class="point dif"><span class="ic">' + EMB.others + '</span><div><div class="lbl">あなたは「' + esc(sideLabel(x.key, x.self)) + '」、' + esc(who.name) + 'さんは「' + esc(sideLabel(x.key, x.other)) + '」寄り</div><p>' + esc(PARAM_HINT[x.key].d) + '</p></div></div>'; }).join('') +
        '<div class="basis">元素診断の大まかな傾向のうち、二人とも公開を許可したものだけを使っています。関係を決めつけるものではありません。</div></div>';
    } else {
      var msg = { self: 'あなたが元素診断と連携すると、遊び方の傾向も比べられます。', subject: esc(who.name) + 'さんは元素診断と連携していないため、好きなものだけを比べています。', self_consent: '診断の傾向を相性に使う許可がオフです。オンにすると、双方が許可している相手と比べられます。', subject_consent: esc(who.name) + 'さんが許可していないため、診断の比較は表示しません。' }[pc.missing];
      h += '<div class="notice">' + I.info + '<span>' + msg + '</span></div>';
      if (pc.missing === 'self') h += (STANDALONE ? '<button class="btn line block" data-act="proof-go" data-step="diagnose" data-kind="element">元素診断を受ける（無料）</button>' : '<a class="btn line block" href="/" data-track="diagnosis_click">元素診断を受ける（無料）</a>');
      if (pc.missing === 'self_consent') h += '<a class="btn line block" href="#/eticonsent">許可の設定へ</a>';
    }
    var topics = C.firstTopics(S, S.me, who.id).slice(0, 1);   // 第15回：無料の話題例は1つ
    h += '<div class="sec-label"><span class="en">FIRST STEP</span><span class="ja">声をかけるなら</span></div><ul class="topics">' + topics.map(function (t) { return '<li>' + I.spark + '<span>' + esc(t) + '</span></li>'; }).join('') + '</ul>';
    var ss = starSent(S.me, who.id), mutual = C.isMutual(S, S.me, who.id), xh = C.xHandleOf(pa);
    var suggest = oshiC.length ? 'oshi' : c.likes.length ? 'taste' : 'talk';
    h += '<div class="reso-acts">' + (mutual ? '<p class="rx-note mutual">' + I.starF + '旅の仲間です。話しかけてみましょう。</p>' : ss ? '<p class="rx-note">「仲良くしたい」を送りました。' + esc(who.name) + 'さんからも届くと旅の仲間になります。</p>' :
      '<button class="btn block" data-act="star" data-to="' + esc(who.id) + '" data-reason="' + suggest + '">' + I.star + (starSent(who.id, S.me) ? 'スターを返して旅の仲間になる' : '仲良くしたい気持ちを伝える') + '</button>') +
      xTo(pa, who.id, 'profile', 'btn line block', IX + 'を開く' + IOUT) + '</div>';
    // 第9回：35タイプ共通のタイプ解説（相手のタイプを知る）と、二人の診断から作る相性解析を分けて並べる
    var trl = reportLine(who, { own: false });
    if (trl) h += '<div class="sec-label"><span class="ja">' + esc(who.name) + 'さんのタイプを知る</span></div><p class="faint">タイプに共通の解説です。無料の一節から読めます。</p>' + trl;
    h += pairOffer(who);
    h += '<p class="faint">相手を選んだり、評価したりするための機能ではありません。結果を相手に送ったり、転載したりしないでください。</p></div>';
    return { title: '二人の共通点', back: '#/p/' + slug, body: h };
  }

  // ---------- 見本の3人（トップ） ----------
  var SHOWCASE = [['toru', '静かに遊ぶゲームユーザー'], ['hiyori', '淡色の推し活'], ['nagi', '作品をつくる人']];
  function showcase() {
    return '<div class="showcase">' + SHOWCASE.map(function (x) {
      var p = C.personBySlug(S, x[0]); if (!p) return '';
      var pp = C.publicProfile(S, p.id); if (!pp) return '';
      var img = coverOf(pp) === 'banner' ? pp.banner : coverOf(pp) === 'portrait' ? pp.avatar : '';
      return '<a class="sc th-' + pp.design.theme + '" href="#/p/' + esc(p.slug) + '" style="--pac:' + esc(accentOf(pp)) + '"><span class="sc-img' + (img ? '' : ' card') + '"><img src="' + esc(img ? asset(img) : cardSrc(pp)) + '" alt=""></span><b>' + esc(pp.name) + '</b><span>' + esc(x[1]) + '</span></a>';
    }).join('') + '</div>';
  }

  // =====================================================================
  // 第1段階：統合マイページ・軽い交流（ハート＝共感／スター＝仲良くしたい／相互スター＝旅の仲間）・交流について・
  //          話しかけるきっかけ・初回作成（4段階）・旅人カードとの共通情報
  //   検索・おすすめ・独自 DM は作らない。X で見つけて、ページを見て、気持ちを伝えて、X で話す。
  // =====================================================================
  SEC_EN.welcome = 'SOCIAL'; SEC_EN.eti = 'PERSONALITY';
  var ICHAT = svg('<path d="M5 6.5h14a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H10l-4 3v-3H5A1.5 1.5 0 0 1 3.5 16V8A1.5 1.5 0 0 1 5 6.5z"/>', 1.5);
  var ICOPY = svg('<rect x="8" y="8" width="11" height="11" rx="2"/><path d="M5 15V6a1 1 0 0 1 1-1h9"/>', 1.5);
  var REACT_HELP = { heart: '共感した：好きなものや考え方に共感した、という気軽なしるし。返信や交流は求めません。', star: '仲良くしたい：話してみたい、一緒に遊びたい、という気持ちのしるし。送り合うと「旅の仲間」になります。' };
  function welRows(p) {
    var w = p.welcome || {};
    return C.WELCOME_KEYS.filter(function (k) { return w[k]; }).map(function (k) {
      return '<div class="wel-row w-' + w[k] + '"><span class="k">' + esc(C.WELCOME_DEF[k]) + '</span><span class="v"><i></i>' + esc(C.WELCOME_LEVELS[w[k]]) + '</span></div>';
    }).join('');
  }
  function xHandle(p) { return C.xHandleOf(p); }
  function reactBar(p) {
    if (!F('reactions') || F('interaction')) return '';   // 第2段階の確認時は従来の操作パネル（relationPanel）を使う
    var g = guest(), hs = !g && heartSent(p.id), ss = !g && starSent(S.me, p.id), rs = !g && starSent(p.id, S.me), mutual = !g && C.isMutual(S, S.me, p.id), xh = xHandle(p);
    var h = '<div class="react">' +
      '<button class="rx heart' + (hs ? ' on' : '') + '" data-act="heart" data-to="' + esc(p.id) + '" aria-pressed="' + hs + '">' + (hs ? I.heartF : I.heart) + '<b>共感した</b></button>' +
      '<button class="rx star' + (ss ? ' on' : '') + '" data-act="star" data-to="' + esc(p.id) + '" aria-pressed="' + ss + '">' + (ss ? I.starF : I.star) + '<b>' + (rs && !ss ? 'スターを返す' : '仲良くしたい') + '</b></button>' +
      xTo(p, p.id, 'profile', 'rx x', IX + '<b>を開く</b>' + IOUT) + '</div>';
    if (mutual) h += '<p class="rx-note mutual">' + I.starF + '旅の仲間です。お互いに「仲良くしたい」を送り合っています（X の相互フォローとは別です）。</p>';
    else if (rs && !ss) h += '<p class="rx-note">' + esc(p.name) + 'さんから「仲良くしたい」が届いています。返すと旅の仲間になります。</p>';
    else if (ss) h += '<p class="rx-note">「仲良くしたい」を送りました。' + esc(p.name) + 'さんからも届くと、旅の仲間になります。</p>';
    else h += '<p class="rx-note faint">' + esc(p.name) + 'さんからのスターは、仲良くなりたいという気持ちです。</p>';
    return h;
  }
  function icebreakerHtml(p) {
    if (!F('reactions') || guest()) return '';
    var ib = C.icebreaker(S, S.me, p.id);
    if (!ib) return '';
    return '<details class="ib"><summary>' + I.spark + '話しかけるきっかけ</summary>' + (ib.common.length ? '<div class="chips">' + ib.common.map(function (c) { return '<span class="chip common">' + esc(c) + '</span>'; }).join('') + '</div>' : '') +
      '<p class="ib-text">' + esc(ib.text) + '</p>' + (ib.note ? '<p class="faint">' + esc(ib.note) + '</p>' : '') +
      '<button class="btn line small" data-act="ib-copy" data-to="' + esc(p.id) + '">' + ICOPY + '例文をコピー</button><p class="faint">送るかどうかは、あなたが決めます。星縁から自動で送ることはありません。</p></details>';
  }
  var WG_OK = svg('<path d="M5 12.5l4.2 4L19 7"/>', 2), WG_CLOCK = svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', 1.8), WG_SHIELD = svg('<path d="M12 3.5l7 3v5.2c0 4.3-3 7.4-7 8.8-4-1.4-7-4.5-7-8.8V6.5z"/>', 1.8);
  var CARE_DEFAULT_TITLE = '苦手なこと・配慮してほしいこと';
  var WG_AVOID = svg('<circle cx="12" cy="12" r="8.5"/><path d="M8 12h8"/>', 1.8);
  var IG_ICON = { open: WG_OK, cond: WG_CLOCK, avoid: WG_AVOID, care: WG_SHIELD };
  // 交流A案：4つのまとまり（本人・公開確認・相手のページで同じ。/t/ も lib/starconnect-share.mjs で同じ形）
  function igHtml(ig) {
    if (C.interactionIsEmpty(ig)) return '';
    return '<div class="ig">' + ig.groups.map(function (g) {
      return '<div class="ig-g ig-' + g.k + '"><p class="ig-h">' + IG_ICON[g.k] + '<span>' + esc(g.title) + '</span></p>' +
        (g.chips.length ? '<ul class="ig-c">' + g.chips.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' : '') +
        (g.note ? '<p class="ig-n">' + esc(g.note) + '</p>' : '') + '</div>';
    }).join('') + (ig.pref ? '<p class="ig-pref"><span>交流したい相手</span>' + esc(ig.pref) + '</p>' : '') + (ig.extra ? '<p class="ig-x">' + esc(ig.extra) + '</p>' : '') + '</div>';
  }
  SEC.welcome = function (p, o) {
    var h = igHtml(C.interactionGroups(p));
    // カードの VC と食い違う時は、本人にだけ案内する（入力は変えない）
    if (o.own && !UI.previewAs) { var hint = C.vcConflict(p.vc, (p.welcome || {}).vc); if (hint) h += '<p class="ig-hint">' + esc(hint) + '</p>'; }
    if (!o.own && h) h += xTo(p, p.id, 'profile', 'wg-x', ICHAT + '<span>X から交流する</span>' + I.chev);
    if (o.own) {
      if (!h && o.edit && !UI.previewAs) h += '<button class="cb-empty" data-act="welcome-edit">' + I.users + 'DM・タメ口・マルチ・VC などを選ぶだけ（未設定の項目は表示しません）</button>';
      return h;
    }
    if (!h && !F('interaction')) return '';
    return h + (F('interaction') ? reactBar(p) : '') + (F('search') ? icebreakerHtml(p) : '');   // 第1段階のボタンは名前の下（reactStrip）
  };
  function readWel(f) { var x = {}; Array.prototype.forEach.call(f.querySelectorAll('[data-wel][aria-pressed="true"]'), function (b) { x[b.getAttribute('data-wel')] = b.getAttribute('data-v'); }); return x; }

  // ---------- 統合マイページ（自分の分身を育てる場所） ----------
  function proofRows(m) {
    var list = C.proofsFor(S, m.id, m.id, recordsOf(m.id));
    return ['element', 'jagan'].map(function (kind) {
      var pf = list.filter(function (x) { return x.kind === kind; })[0], K = PROOF_KIND[kind];
      if (!pf) return '<div class="pfrow empty"><span class="proof ghost">' + EMB.self + '</span><span class="t"><b>' + K.ja + '</b><span>まだありません</span></span>' +
        (STANDALONE ? '<button class="more" data-act="proof-go" data-step="diagnose" data-kind="' + kind + '">診断する' + I.chev + '</button>' : '<a class="more" href="' + (kind === 'jagan' ? '/jagan/' : '/') + '">診断する' + I.chev + '</a>') + '</div>';
      return '<button class="pfrow" data-act="proof" data-owner="' + esc(m.id) + '" data-rec="' + esc(pf.record) + '">' + proofEmb(pf) + '<span class="t"><b>' + K.ja + '</b><span>' + esc(pf.label) + ' · ' + esc(C.PROOF_TIER_JA[pf.tier] === '解析' ? '解析済み' : C.PROOF_TIER_JA[pf.tier]) + '</span></span><span class="more">詳細を見る' + I.chev + '</span></button>';
    }).join('');
  }
  function meHome() {
    var m = me(), rs = C.reactionSummary(S, S.me), typ = m.diagnosis && m.diagnosis.label;
    var h = '<div class="page mypage mp2"' + pac(m) + '>' +
      '<div class="mp-head">' + (m.avatar ? '<span class="av md img"><img src="' + esc(asset(C.publicProfile(S, m.id, m.id) ? C.publicProfile(S, m.id, m.id).avatar : '')) + '" alt=""></span>' : av(m, 'md')) +
      '<div class="t"><h1 class="mp-name">' + esc(m.name || '名前はまだありません') + '</h1><span class="mp-handle">@' + esc(m.handle) + '</span></div><span class="mp-status' + (m.published ? ' on' : '') + '">' + (m.published ? '公開中' : '非公開') + '</span></div>';
    if (!m.setupDone) h += '<a class="setup-cta" href="#/setup">' + I.spark + '<span class="t"><b>3分でプロフィールを作る</b><span>名前・好きなもの・交流の希望・見た目の4つだけ。作り込みは後からでも。</span></span>' + I.chev + '</a>';
    // TRAVELER'S RECORD：旅人カード
    h += '<section class="mp-sec"><p class="mp-en">TRAVELER\'S RECORD</p><figure class="mp-card"><img src="' + esc(cardSrc(m)) + '" alt="' + esc(m.name) + 'の旅人カード"></figure>' +
      '<p class="mp-who"><b>' + esc(m.name) + '</b><span>' + esc(m.element + 'の旅人' + (typ ? '　／　' + typ : '')) + '</span></p>' + (m.headline ? '<p class="mp-hl">' + esc(m.headline) + '</p>' : '') +
      '<div class="row">' + makerLink(I.edit + 'カード編集', 'btn line') + '<a class="btn line" href="#/published">' + ICHAT + 'X で共有</a></div></section>';
    // 私のプロフィール
    h += '<section class="mp-sec"><p class="mp-en">MY PROFILE</p><h2 class="mp-h">私のプロフィール</h2><p class="faint">自己紹介・好きなもの・活動・SNS・交流について</p>' +
      '<div class="row"><a class="btn" href="#/profile/edit">' + I.edit + 'ページを編集</a><a class="btn line" href="#/profile">' + I.globe + '公開ページ</a></div></section>';
    // 私の証
    h += '<section class="mp-sec"><p class="mp-en">PROOFS</p><h2 class="mp-h">私の証</h2><div class="pfrows">' + proofRows(m) + '</div>' +
      '<a class="more-link" href="#/history">' + I.book + '診断履歴・購入済みレポート' + I.chev + '</a></section>';
    // 旅のつながり
    h += '<section class="mp-sec"><p class="mp-en">CONNECTIONS</p><h2 class="mp-h">旅のつながり</h2><a class="conn-grid" href="#/connect">' +
      '<span class="cg' + (rs.newCount ? ' hot' : '') + '"><b>' + rs.newCount + '</b><span>新着</span></span><span class="cg"><b>' + rs.hearts.length + '</b><span>届いたハート</span></span><span class="cg"><b>' + rs.stars.length + '</b><span>届いたスター</span></span><span class="cg"><b>' + rs.companions.length + '</b><span>旅の仲間</span></span></a></section>' +
      (F('badges') ? '<a class="more-link" href="#/collection">' + I.star + '証と装飾（第2段階の確認）' + I.chev + '</a>' : '') +
      '<p class="faint center">記録・購入状態・届いたリアクションは見本データです（既存マイページは未変更）。</p></div>';
    return { title: '', body: h, accent: litAccent(m) };
  }
  // 診断履歴・購入済みレポート（必要な時に開く場所）
  V.history = function () {
    if (needAuth('#/history')) return null;
    var m = me(), recs = recordsOf(m.id), reps = reportsOf(m.id).length + C.typeReportsOf(S, S.me).length;
    var h = '<div class="page"><p class="kicker">HISTORY</p><h1 class="ttl">診断履歴・購入済みレポート</h1>' +
      '<div class="flist"><div class="frow"><a href="#/records"><span class="hub-emb sm">' + EMB.self + '</span><span class="t"><b>診断の記録</b><span>' + recs.length + ' 件・最新 ' + esc(recs[0] ? dateJa(recs[0].date) : 'なし') + '</span></span>' + I.chev + '</a></div>' +
      '<div class="frow"><a href="#/reports"><span class="hub-emb sm">' + EMB.eti + '</span><span class="t"><b>購入済みレポート</b><span>解析・ETI特性レポート ' + reps + ' 件</span></span>' + I.chev + '</a></div>' +
      '<div class="frow"><a href="#/eticonsent"><span class="hub-emb sm">' + EMB.others + '</span><span class="t"><b>ETI の表示と傾向の公開</b><span>' + (C.etiOf(S, m.id).consent.show ? '表示中' : '表示しない') + '</span></span>' + I.chev + '</a></div></div>' +
      '<p class="faint">記録と購入状態は既存のマイページから読みます（デモは見本データ）。</p></div>';
    return { title: '履歴', back: '#/me', body: h };
  };

  // ---------- つながり（第1段階）：届いたリアクションと旅の仲間 ----------
  // ---------- 第32回：つながり（今日の星縁 → 件数 → 旅の仲間 → 交流の記録） ----------
  function pav(id, cls) {
    var pp = C.publicProfile(S, id, S.me) || person(id);
    return pp.avatar ? '<span class="av img' + (cls ? ' ' + cls : '') + '"' + pac(pp) + '>' + avaImg(pp) + '</span>' : av(pp, cls);
  }
  function dayLabel(d) {
    if (!d || d === 'seed') return '';
    var m = /^(\d+)-(\d+)-(\d+)$/.exec(d); if (!m) return '';
    var t = new Date(), y = new Date(t.getTime() - 864e5);
    if (+m[1] === t.getFullYear() && +m[2] === t.getMonth() + 1 && +m[3] === t.getDate()) return '今日';
    if (+m[1] === y.getFullYear() && +m[2] === y.getMonth() + 1 && +m[3] === y.getDate()) return '昨日';
    return (+m[2]) + '月' + (+m[3]) + '日';
  }
  // ---------- つながり v2（2026-12-23）：今日の紹介／届いた反応／旅の仲間 ----------
  //   相性の入口は3画面で同じ判定とシート（pxOpen）。一覧には購入ボタンを置かない。
  //   タブ・絞り込み・表示中の旅人・検索・スクロールは、このタブの間だけ覚える（sessionStorage）
  var ISEARCH = svg('<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>', 1.5);
  var IX = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.6 3.5h3l-6.6 7.5 7.8 9.5h-6.1l-4.8-5.8-5.5 5.8h-3l7-8.1L2 3.5h6.3l4.3 5.3zm-1.1 15.2h1.7L7.6 5.2H5.8z"/></svg>';
  var IBOOK = svg('<path d="M12 6.5C10 5 7 4.6 3.5 5v13c3.500-.4 6.500 0 8.500 1.500 2-1.500 5-1.900 8.500-1.500V5C17 4.600 14 5 12 6.500zM12 6.500v13"/>');
  var CX_KEY = 'sc_conn_ui_v2', CX_PAGE = 20;
  function cxUi() {
    if (UI.cx && UI.cx.me === S.me) return UI.cx;
    var u = null; try { u = JSON.parse(sessionStorage.getItem(CX_KEY) || 'null'); } catch (e) { u = null; }
    if (!u || u.me !== S.me) u = {};
    return (UI.cx = { me: S.me, tab: ['intro', 'react', 'mates'].indexOf(u.tab) >= 0 ? u.tab : 'intro', dir: u.dir === 'out' ? 'out' : 'in', kind: ['star', 'heart'].indexOf(u.kind) >= 0 ? u.kind : 'all', i: u.i | 0, day: u.day || '', q: String(u.q || '').slice(0, 30), n: Math.max(CX_PAGE, u.n | 0), y: u.y | 0, px: u.px || '', amt: u.amt | 0, open: u.open || '', back: u.back || '' });
  }
  function cxSave() { if (!UI.cx) return; try { sessionStorage.setItem(CX_KEY, JSON.stringify(UI.cx)); } catch (e) { /* 覚えられなくても続ける */ } }
  function cxOn() { return !guest() && route().name === 'connect' && !F('interaction'); }
  // 今日の紹介：日本時間の同じ日は同じ人・同じ順（この端末に保存）
  function cxIntros() {
    var k = 'sc_intro_v2:' + S.me, h = null; try { h = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { h = null; }
    if (!h && UI.introHist) h = UI.introHist;
    var r = C.dailyIntros(S, S.me, C.tokyoDay(), h, LIVE.on ? LIVE.fresh || [] : []);
    if (r.hist !== h) { UI.introHist = r.hist; try { localStorage.setItem(k, JSON.stringify(r.hist)); } catch (e) { /* 続ける */ } }
    return r.ids;
  }
  function cxPub(id) { return C.publicProfile(S, id, S.me); }
  function ago(x) {
    if (LIVE.on && x.at > 1e9) {
      var m = Math.max(0, Math.floor((Date.now() / 1000 - x.at) / 60));
      if (m < 1) return 'たった今'; if (m < 60) return m + '分前'; if (m < 1440) return Math.floor(m / 60) + '時間前'; if (m < 1440 * 7) return Math.floor(m / 1440) + '日前';
      var t = new Date((x.at + 9 * 3600) * 1000); return (t.getUTCMonth() + 1) + '月' + t.getUTCDate() + '日';
    }
    return dayLabel(x.day);
  }
  // 送信中の印：サーバーで確定するまで「送信済み」と出さない・二重に送らない
  function rxPend(kind, id) { return !!(LIVE.pend && LIVE.pend[kind + ':' + id]); }
  function starsLeft() { return Math.max(0, (S.starDailyLimit || 3) - C.starsSentToday(S, S.me, sendDay())); }
  function heartsLeftToday() { return Math.max(0, S.heartDailyLimit - C.heartsSentToday(S, S.me, sendDay())); }
  function heartGone(id) { return S.hearts.some(function (h) { return h.from === S.me && h.to === id; }); }
  function starBtn(id, cls, short) {
    var nm = cxPub(id) ? cxPub(id).name : '', back = starSent(id, S.me);
    var b = function (label, dis) { return '<button class="cxb star' + (cls ? ' ' + cls : '') + '" data-act="star" data-to="' + esc(id) + '" aria-label="' + esc(nm + 'さんに：' + label) + '"' + (dis ? ' disabled' : '') + '>' + (dis === 'sent' ? I.starF : I.star) + '<span>' + (short && label === 'スター送信済み' ? '送信済み' : label) + '</span></button>'; };
    if (rxPend('star', id)) return b('送信中…', 'wait');
    if (C.isMutual(S, S.me, id)) return b('旅の仲間', 'sent');
    if (starSent(S.me, id)) return b('スター送信済み', 'sent');
    if (back) return b('スターを返す');
    return b('仲良くしたい', starsLeft() ? '' : 'limit');
  }
  function heartBtn(id, cls, short) {
    var nm = cxPub(id) ? cxPub(id).name : '', back = S.hearts.some(function (h) { return h.from === id && h.to === S.me; });
    var b = function (label, dis) { return '<button class="cxb heart' + (cls ? ' ' + cls : '') + '" data-act="heart" data-to="' + esc(id) + '" aria-label="' + esc(nm + 'さんに：' + label) + '"' + (dis ? ' disabled' : '') + '>' + (dis === 'sent' ? I.heartF : I.heart) + '<span>' + (short ? { '共感する': '共感', '共感を返す': '共感', '共感 送信済み': '送信済み' }[label] || label : label) + '</span></button>'; };
    if (rxPend('heart', id)) return b('送信中…', 'wait');
    if (heartGone(id)) return b('共感 送信済み', 'sent');
    return b(back ? '共感を返す' : '共感する', heartsLeftToday() ? '' : 'limit');
  }
  // 上限に達した操作だけ、理由を添える（返信のスターは上限に数えない）
  function limitNote(id, star, heart) {
    var t = [];
    if (star && !starSent(S.me, id) && !starSent(id, S.me) && !starsLeft()) t.push('「仲良くしたい」は1日' + (S.starDailyLimit || 3) + '人までです。明日また送れます。');
    if (heart && !heartGone(id) && !heartsLeftToday()) t.push('「共感」は1日' + S.heartDailyLimit + '回までです。明日また送れます。');
    return t.length ? '<p class="cx-limit">' + t.join('<br>') + '</p>' : '';
  }
  function profBtn(p) { return '<a class="cxb prof" href="#/p/' + esc(p.slug) + '" data-cev="profile" aria-label="' + esc(p.name) + 'さんのプロフィールを見る">プロフィール' + I.chev + '</a>'; }
  var IOUT = svg('<path d="M8 16 17 7M9.500 7H17v7.500"/>', 1.8);
  // X を開く（v3.2）：公開を許可された正しい ID の時だけ、本人の X へ直接つながる普通のリンク。載せていない人には枠ごと出さない
  //   place＝どの画面から（計測用）。見本の人物・1枚版は外へ出さない（模擬の動作のまま）
  function xTo(p, id, place, cls, inner) {
    var h = xHandle(p); if (!h) return '';
    var al = ' data-xp="' + place + '" aria-label="' + esc(p.name) + 'さんのXを開く（外部サイト）"';
    if (STANDALONE || (person(id) || {}).sample) return '<button class="' + cls + '" data-act="x-contact" data-to="' + esc(id) + '"' + al + '>' + inner + '</button>';
    return '<a class="' + cls + '" href="https://x.com/' + encodeURIComponent(h.slice(1)) + '" target="_blank" rel="noopener noreferrer"' + al + '>' + inner + '</a>';
  }
  function xBtn(p, id, place) { return xTo(p, id, place, 'cxb xo', IX + '<span>を開く</span>' + IOUT); }
  document.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('a[data-xp]'); if (t && S) track('x_contact_click', { source: route().name === 'connect' ? 'connect' : 'p', placement: t.getAttribute('data-xp') }); }, true);
  // 見えた数（X・相性の入口）：同じ画面では1回だけ
  function cxShown(box) {
    if (!box) return; var one = function (sel, at, ev) { var seen = {}; Array.prototype.forEach.call(box.querySelectorAll(sel), function (el) { var v = el.getAttribute(at); if (v && !seen[v]) { seen[v] = 1; track(ev, { placement: v }); } }); };
    one('[data-xp]', 'data-xp', 'x_contact_shown'); one('[data-pp]', 'data-pp', 'pair_entry_shown');
  }
  // 「風元素 · 漂識者」。診断が無い・公開していない人は出さない
  function cxType(p) {
    if (!p.diagnosis || !p.diagnosis.label) return '';
    var k = p.diagElementKey || C.ELEMENT_KEYS[p.diagnosis.element] || '', e = C.ELEMENT_THEME[k];
    return '<span class="cx-type">' + (ELI[k] || '') + '<span>' + (e ? e.ja + '元素 · ' : '') + esc(p.diagnosis.label) + '</span></span>';
  }
  function cxTags(l) { return l.length ? '<ul class="cx-tags" aria-label="人柄・価値観">' + l.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : ''; }
  // ひとこと（無ければ自己紹介）。文は変えず、長い時だけ画面で省略する
  function cxLine(p, own) { var t = String(p.headline || '').trim() || String(p.about || '').trim(); return t ? '<p class="cx-line' + (own ? ' own' : '') + '">' + (own ? '<span>自己紹介</span>' : '') + esc(t) + '</p>' : ''; }
  function dots(l) { return l.map(function (t, n) { return '<span>' + (n ? '<i> · </i>' : '') + esc(t) + '</span>'; }).join(''); }
  function profHref(p) { return 'href="#/p/' + esc(p.slug) + '" data-cev="profile"'; }
  function cxAva(p, id) { return '<a class="cx-ava" ' + profHref(p) + ' aria-label="' + esc(p.name) + 'さんのページ">' + pav(id, 'md') + '</a>'; }
  function cxName(p, handle) { var h = handle ? xHandle(p) : ''; return '<a class="cx-name" ' + profHref(p) + '>' + esc(p.name) + '</a>' + (h ? '<span class="cx-h">' + esc(h) + '</span>' : ''); }
  function cxProf(p) { return '<a class="cx-prof" ' + profHref(p) + ' aria-label="' + esc(p.name) + 'さんのプロフィールを見る">プロフィール' + I.chev + '</a>'; }
  // 二人の図版（成立・旅の仲間の展開中の1件・相性の詳細）。背景は飾り、丸は公開している画像（無ければ元素の印）
  function duo(id) { return '<div class="cx-duo" aria-hidden="true">' + pav(S.me, 'md') + pav(id, 'md') + '</div>'; }
  function duoNames(id) { return '<p class="cx-duon">あなた<i>×</i>' + esc(cxPub(id) ? cxPub(id).name : person(id).name) + 'さん</p>'; }

  // ---- 相性の入口：状態は1か所で決める ----
  // LIVE.pairs：読めるレポート・支払い途中の注文（相手ごと）。サーバーの一覧（pair-list）から作る
  function loadPairs() {
    if (!LIVE.on || guest()) return Promise.resolve();
    var by = {}, pend = {}, n = 0, seq = LIVE.pairSeq = (LIVE.pairSeq | 0) + 1;
    return (function next(before) {
      return liveApi('pair-list', before ? { before: before } : {}).then(function (x) {
        if (!x.j || !x.j.ok) throw new Error('pair-list');
        (x.j.reports || []).forEach(function (r) { if (r.otherId) (by[r.otherId] = by[r.otherId] || []).push({ orderId: r.orderId, date: r.paidOn || '' }); });
        (x.j.pending || []).forEach(function (r) { pend[r.otherId] = r.orderId; });
        if (x.j.next && ++n < 10) return next(x.j.next);
      });
    })('').then(function () { if (seq === LIVE.pairSeq) LIVE.pairs = { st: 'ok', by: by, pend: pend }; }, function () { if (seq === LIVE.pairSeq) LIVE.pairs = { st: 'fail', by: {}, pend: {} }; });
  }
  function demoPair(id) {
    var o = offerOf('pair_report', { subject: id });
    if (o.status === 'owned') return { k: 'read', href: readHref(o) };
    if (o.status === 'pending' || o.status === 'buyable') return { k: o.status === 'pending' ? 'pending' : 'buy', amount: o.priceJPY, canBuy: true, href: buyHash('pair_report', { subject: id }, 'connect') };
    if (o.reason === 'self_no_diag' || o.reason === 'self_old' || o.reason === 'self_incomplete') return { k: 'diag' };
    if (o.reason === 'not_companion') return { k: 'mutual' };
    if (o.reason === 'self_allow' || o.reason === 'self_opt_out') return { k: 'settings' };
    return { k: 'none' };
  }
  function pairNow(id) {
    if (!LIVE.on) return demoPair(id);
    var P = LIVE.pairs; if (!P) return { k: 'loading' };
    if (P.by[id] && P.by[id].length) return { k: 'read', orders: P.by[id], href: P.by[id].length === 1 ? '#/realpair/' + P.by[id][0].orderId : '' };
    if (P.pend[id]) return { k: 'pending', orderId: P.pend[id] };
    return { k: 'check' };
  }
  // 入口を出すか・押した先。相手が受け付けていない時は、新しい入口を出さない（読める・支払い途中の人には出す）
  function pairEntry(id) {
    var st = pairNow(id); if (st.k === 'loading' || st.k === 'read' || st.k === 'pending') return st;
    if (LIVE.on) return LIVE.pairSalesOpen !== false && (LIVE.accept || {})[id] ? { k: 'open' } : { k: 'none' };
    return st.k === 'none' ? st : { k: 'open' };
  }
  // where：intro＝人物の下の帯／react＝反応の下の一行／mates＝仲間の行／mate＝展開中の図版の下。押すと状態を確かめるシートが開くだけ（購入・送信はしない）
  function pairRow(id, where) {
    var st = pairEntry(id), nm = cxPub(id).name, read = st.k === 'read', pend = st.k === 'pending', pp = where === 'mate' ? 'mates' : where === 'react' ? (cxUi().dir === 'out' ? 'sent' : 'received') : where, solo = C.soloPair(S, S.me, id);
    if (st.k === 'none') return '';
    if (st.k === 'loading') return where === 'intro' ? '<div class="cx-band wait" aria-busy="true"></div>' : '';
    var w = read ? '相性レポートを読む' : pend ? '決済状況を確認' : '相性を確かめる', paid = read || pend ? '' : '<small>有料</small>';
    var cls = { intro: 'cx-pair cx-band', react: 'cx-pair react', mates: 'cxb cx-pair mates', mate: 'cx-pair cx-gold' }[where] + (read ? ' read' : '');
    var inner = where === 'intro' ? '<span class="q">' + (read ? '二人の相性レポート' : pend ? 'お支払いの途中です' : 'ふたりの距離感、似ている？') + '</span><b>' + w + I.chev + paid + '</b>' : where === 'react' ? I.spark + '<b>' + w + I.chev + '</b>' + paid : where === 'mates' ? '<span>' + (read ? 'レポート' : pend ? '決済状況' : '相性') + '</span>' : '<b>' + w + I.chev + '</b>' + paid;
    var al = ' data-pp="' + pp + '" aria-label="' + esc(nm + 'さんとの' + w + (paid ? '（有料）' : '')) + '"';
    var b = read && st.href ? '<a class="' + cls + '" href="' + esc(st.href) + '" data-cev="read"' + al + '>' + inner + '</a>' : '<button class="' + cls + '" data-act="pair-open" data-to="' + esc(id) + '"' + al + '>' + inner + '</button>';
    if (where !== 'mate') return b;
    return '<div class="cx-pairbox">' + duo(id) + (read ? '' : pend ? '<p class="s">お支払いは、まだ完了していません。</p>' : '<h3>' + (solo ? '心地よい距離感、どこが似ている？' : '二人でマルチをしたら？') + '</h3><p class="s">' + (solo ? '心地よい距離感や、関わり方のヒントを読み解きます。' : '役割分担や心地よい距離感を読み解きます。') + '</p>') + b + '</div>';
  }
  // 状態をサーバーに確かめる。決済の作成・同意の変更・スターの送信・相手への通知はしない
  function pairAsk(id) {
    if (!LIVE.on) return Promise.resolve(demoPair(id));
    var p = person(id); if (!p || !p.slug) return Promise.resolve({ k: 'none' });
    var known = pairNow(id); if (known.k === 'read') return Promise.resolve(known);
    return liveApi('pair-quote', { slug: p.slug }).then(function (x) {
      var j = x.j || {}; if (!j.ok) return { k: 'error' };
      var paidNow = function (oid) { return loadPairs().then(function () { var n = pairNow(id); return n.k === 'read' ? n : { k: 'read', href: '#/realpair/' + oid }; }); };
      if (j.reason === 'owned') return j.readable && UUID36.test(j.orderId || '') ? paidNow(j.orderId) : { k: 'kept' };
      if (j.pendingOrderId) return liveApi('pair-confirm', { orderId: j.pendingOrderId }).then(function (c) {
        var s = c.j && c.j.ok ? c.j.state : ''; if (!s) return { k: 'error' };
        if (s === 'paid') return paidNow(j.pendingOrderId);
        if (s === 'duplicate') return { k: 'dup' };
        return { k: 'pending', canBuy: !!j.canBuy, amount: j.amount, href: '#/pair/' + p.slug };
      });
      if (j.canBuy && j.amount > 0) return { k: 'buy', amount: j.amount, href: '#/pair/' + p.slug };
      if (j.canBuy) return { k: 'error' };
      if (j.reason === 'companions_only') return { k: LIVE.account && LIVE.account.hasDiagnosis === false ? 'diag' : 'mutual' };   // 診断が無い人には、先に診断を案内する
      if (j.reason === 'self_no_diag') return { k: 'diag' };
      if (j.reason === 'subject_no_diag') return { k: 'none' };
      return { k: 'none' };
    }).catch(function () { return { k: 'error' }; });
  }
  var UUID36 = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  // ---- シート（04・05） ----
  var pxSeq = 0;
  function pxHist(id) { if (!STANDALONE) { try { if (history.state && history.state.scPair) history.replaceState({ scPair: id }, ''); else history.pushState({ scPair: id }, ''); } catch (e) { /* 履歴が使えなくても開く */ } } }
  function cxPlace() { var u = cxUi(); return u.tab === 'react' ? (u.dir === 'out' ? 'sent' : 'received') : u.tab; }
  function pxOpen(id, src) {
    if (!cxPub(id)) { toast('このページは、いま公開されていません'); rerenderKeep(); return; }
    var seq = ++pxSeq; UI.px = { id: id, seq: seq, st: { k: 'loading' } };
    pxHist(id);
    openSheet(pxHtml()); track('pair_entry_open', { source: src || cxUi().tab, placement: src === 'mutual' ? 'mutual' : cxPlace() });
    var ask = LIVE.on && ['read', 'pending'].indexOf(pairNow(id).k) < 0 && etiOwnState() === 'none' ? Promise.resolve({ k: 'diag' }) : pairAsk(id);
    ask.then(function (st) {
      if (!UI.px || UI.px.seq !== seq || !cxOn()) return;   // 閉じた後・別の人に切り替えた後の応答は捨てる
      if (st.k === 'read' && !st.orders && st.href) st.orders = [];
      // 開いたままのシートの中身だけを替える（もう一度せり上がらない・位置を失わない）
      var box = document.querySelector('#sheet .px'); UI.px.st = st; UI.sheet = pxHtml(); if (box) box.outerHTML = UI.sheet; else paintSheet();
      var h2 = document.querySelector('#sheet .sheet-t'), sb = document.querySelector('#sheet .sheet'); if (h2) h2.id = 'sheetT'; if (sb && !sb.contains(document.activeElement)) sb.focus({ preventScroll: true }); cxShown(document.getElementById('sheet'));
      if (st.k === 'buy') track('pair_eligible', { product: 'pair_report', placement: src === 'mutual' ? 'mutual' : cxPlace() });
    });
  }
  // 自分の元素診断がまだの人：記録が0件と確かめられた時だけ「何元素？」の案内。以前の版・保存待ち・確かめられない時は、診断をやり直させない
  function pxDiag() {
    var st = LIVE.on ? etiOwnState() : 'none', x = function (t, act) { return '<p class="px-w">' + t + '</p>' + act; };
    if (st === 'pending') return x('まだ保存されていない診断結果があります。保存すると、利用できるようになります。', '<a class="btn block" href="/mypage" data-px="1">診断結果を保存する</a>');
    if (st === 'old') return x('今の版の元素診断の記録があると、利用できるようになります。以前の記録はそのまま残ります。', '<a class="btn block" href="/" data-act="eti-go" data-src="connect">今の版で診断する</a>');
    return x('あなたの元素診断の記録を確認できませんでした。', '<a class="btn line block" href="/mypage" data-px="1">私の記録を開く</a>');
  }
  // 相性を確かめる（見本05）：対象の二人を固定し、場面の問い → 見本 → 受け取り方 → 金額 → 確認 の順。ここでは注文しない
  var IROLE = svg('<path d="M5 6.500h14a1.500 1.500 0 0 1 1.500 1.500v8a1.500 1.500 0 0 1-1.500 1.500H10l-4 3v-3H5A1.500 1.500 0 0 1 3.500 16V8A1.500 1.500 0 0 1 5 6.500z"/>', 1.5);
  function pxHtml() {
    var id = UI.px.id, st = UI.px.st, p = cxPub(id) || person(id), v = C.personView(S, S.me, id, { common: 3 }), nm = esc(p.name);
    if (st.k === 'diag' && !STANDALONE && (!LIVE.on || etiOwnState() === 'none')) return '<div class="px eti-px"><button class="px-x" data-act="close-sheet">閉じる</button>' + etiCta('connect') + '</div>';
    var h = '<div class="px"><div class="px-head"><h2 class="sheet-t">二人の相性解析</h2><button class="px-x" data-act="close-sheet">閉じる</button></div>' + duo(id) + duoNames(id);
    var links = '<div class="cx-r1">' + xBtn(p, id, cxPlace()) + profBtn(p) + '</div>', box = function (t, more) { return '<div class="px-paid"><p class="px-d" role="status">' + t + '</p>' + (more || '') + '</div>'; };
    var sample = '<a class="px-s" href="#/pairsample" data-px="1">レポートの見本を読む' + I.chev + '</a>';
    // 問いは、実際のレポートの章にあるものだけ（役割分担・マルチ適性／心地よい距離感／最初の一歩）
    var oshi = v && v.common.some(function (t) { return /推し$/.test(t); }), solo = C.soloPair(S, S.me, id), ask = [[IROLE, 'マルチで自然に分担できる役割は？'], [I.spark, 'お互いが心地よい距離感は？'], [IBOOK, '最初の一歩は、どう誘う？']];
    var intro = '<h3 class="px-q">' + (solo ? '心地よい距離感、<wbr>どこが似ている？' : oshi ? '同じ推しの二人。<wbr>遊び方は？' : '二人で遊ぶと、<wbr>どんな役割？') + '</h3>' +
      '<p class="px-lead">二人の元素診断から、<wbr>こんなことを読み解きます。</p><ul class="px-ask">' + ask.map(function (x) { return '<li>' + x[0] + '<span>' + x[1] + '</span></li>'; }).join('') + '</ul>';
    var both = '<div class="px-both"><b>一度の購入で、二人が読めます</b><p>' + nm + 'さんにも、' + nm + 'さん視点のレポートが無料で届きます。受け取りは任意です。</p></div>';
    var buy = function (label) { return '<div class="px-sum"><span>買い切り · 自動更新なし</span><b>税込 ' + yen(st.amount) + '</b></div><a class="btn block px-buy" data-px="1" data-amt="' + (st.amount | 0) + '" href="' + esc(st.href) + '">' + label + I.chev + '</a><p class="px-n">ここではまだ決済されません</p>'; };
    if (st.k === 'loading') h += '<div class="px-paid" aria-busy="true"><div class="skeleton" style="height:120px"></div><p class="px-n" role="status">状況を確認しています…</p></div>';
    else if (st.k === 'error') h += box('相性解析の状況を確認できませんでした。', '<button class="btn line block" data-act="pair-open" data-to="' + esc(id) + '">もう一度確認する</button>') + links;
    else if (st.k === 'read') h += (st.orders || []).length > 1 ? box('読むレポートを選んでください。', st.orders.map(function (o) { return '<a class="btn line block" href="#/realpair/' + esc(o.orderId) + '">' + esc(o.date || '日付なし') + ' のレポートを読む</a>'; }).join('')) : '<div class="px-paid"><a class="btn block px-buy" href="' + esc(st.href) + '">相性レポートを読む' + I.chev + '</a></div>';
    else if (st.k === 'kept') h += box('この二人の相性解析は、すでに作成されています。あなたの受け取り状況は「私の記録」で確認できます。', '<a class="btn line block" href="/mypage">私の記録で確認する</a>') + links;
    else if (st.k === 'dup') h += box('この二人の相性解析は、すでに購入されています。今回のお支払いは返金の対象です。運営が確認します。');
    else if (st.k === 'pending') h += box('お支払いは、まだ完了していません。', LIVE.on ? '<button class="btn line block" data-act="pair-open" data-to="' + esc(id) + '">決済状況を確認</button>' : '') + (st.canBuy ? both + buy('購入手続きの続きへ') : '');
    else if (st.k === 'buy') h += intro + sample + both + buy('購入内容を確認する');
    else if (st.k === 'mutual') h += intro + '<p class="px-w">この方との相性解析は、旅の仲間だけが利用できます。お互いにスターを送ると旅の仲間になります。ほかの利用条件も満たすと購入できます。</p>' + starBtn(id, 'wide') + (starSent(S.me, id) ? '<p class="px-n">相手からのスターを待っています</p>' : '<p class="px-n">相手にスターを送ります</p>') + limitNote(id, true, false) + sample + links;
    else if (st.k === 'diag') h += '<div class="px-paid">' + pxDiag() + '</div>' + sample;
    // 相手側の条件：何が足りないかは書かない（相手の診断の状況を推測させない）
    else if (st.k === 'settings') h += box('あなたの設定で、相性解析の利用が止まっています。', '<a class="btn line block" href="#/settings">設定を確認する</a>');
    else h += box('この方との相性解析は、いまご利用いただけません。') + links;
    return h + '</div>';
  }
  // 開いた元のボタンへ戻す。シートのために足した履歴があれば1つ戻す
  function cxFocusBack() {
    if (UI.cxDirty) { UI.cxDirty = false; rerenderKeep(); }
    var k = UI.focusKey; UI.focusKey = null; if (!k) return;
    var el = root.querySelector('[data-act="' + k.act + '"]' + (k.to ? '[data-to="' + k.to + '"]' : '')); if (el) el.focus({ preventScroll: true });
  }
  function cxPopState() { UI.px = null; pxSeq++; if (history.state && history.state.scPair) { UI.skipPop = true; history.back(); } }
  function syncInert() {
    var on = !!S && !!UI.sheet && cxOn(); if (root.inert !== on) root.inert = on;
    document.documentElement.classList.toggle('sheet-lock', on);
  }
  window.addEventListener('popstate', function (e) {
    if (UI.skipPop) { UI.skipPop = false; return; }
    if (!S || !cxOn()) return;
    if (UI.sheet && !(e.state && e.state.scPair)) { UI.px = null; pxSeq++; closeSheet(true); cxFocusBack(); }
    else if (!UI.sheet && e.state && e.state.scPair && person(e.state.scPair) && root.querySelector('.conn2')) pxOpen(e.state.scPair);
  });
  document.addEventListener('keydown', function (e) {
    var box = document.querySelector('#sheet .sheet'); if (!UI.sheet || !box || (!cxOn() && !box.querySelector('.mu'))) return;
    if (e.key === 'Escape') { e.preventDefault(); act(box.parentNode.querySelector('[data-act="close-sheet"]')); return; }
    if (e.key !== 'Tab') return;
    var f = Array.prototype.filter.call(box.querySelectorAll('a[href],button,input,select,textarea'), function (x) { return !x.disabled && x.offsetParent; }); if (!f.length) { e.preventDefault(); return; }
    var i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && (i < 0 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
  });
  // 計測（名前・ID・X・自由文・診断値は入れない）と、シートから離れた相手の記憶
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-cev],[data-px]'); if (!t || !S || !cxOn()) return;
    var ev = t.getAttribute('data-cev');
    if (ev === 'profile') { track('intro_profile_open', { source: cxUi().tab }); if (cxUi().tab === 'intro') mlog('pick_profile_open', {}); }
    if (t.hasAttribute('data-px') && UI.px) { cxUi().px = UI.px.id; if (t.hasAttribute('data-amt')) cxUi().amt = +t.getAttribute('data-amt'); cxSave(); }
  }, true);
  document.addEventListener('input', function (e) {
    if (!e.target || e.target.id !== 'cxq') return;
    var u = cxUi(); u.q = e.target.value.slice(0, 30); u.n = CX_PAGE; cxSave();
    var b = document.getElementById('cxMates'); if (b) b.innerHTML = cxMatesList(); var c = document.querySelector('.cx-clear'); if (c) c.hidden = !u.q;
  });
  window.addEventListener('scroll', function () { if (UI.cx && cxOn() && root.querySelector('.conn2')) { UI.cx.y = window.scrollY; clearTimeout(UI.cxT); UI.cxT = setTimeout(cxSave, 150); } }, { passive: true });
  window.addEventListener('pagehide', cxSave);
  // 画面に入った時・アプリに戻った時に取り直す（公開の取り消し・ブロック・新しい反応を反映）
  function cxRefresh(force) {
    if (!LIVE.on || guest() || LIVE.refreshing) return;
    var fresh = !force && LIVE.loadedAt && Date.now() - LIVE.loadedAt < 15000;
    if (fresh && LIVE.pairs && LIVE.pairs.st === 'ok') return;
    LIVE.refreshing = true;
    liveQueue = liveQueue.then(fresh ? function () {} : liveLoad).then(loadPairs).then(function () { LIVE.stale = LIVE.pairs && LIVE.pairs.st === 'fail'; }, function () { LIVE.stale = true; if (!LIVE.pairs) LIVE.pairs = { st: 'fail', by: {}, pend: {} }; })
      .then(function () {
        LIVE.refreshing = false; if (!cxOn() || !root.querySelector('.conn2')) return;
        if (UI.sheet) { UI.cxDirty = true; return; }   // 開いているシートは動かさない（閉じた時に一覧へ反映）
        // 検索の入力中は、入力欄を作り直さない（変換中の文字を消さない）
        if (document.activeElement && document.activeElement.id === 'cxq') { document.getElementById('cxMates').innerHTML = cxMatesList(); return; }
        rerenderKeep();
      });
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && S && cxOn()) { if (LIVE.on) cxRefresh(); else if (!UI.sheet) rerenderKeep(); } });

  function rxTag(kind, x) { return '<span class="cx-rx ' + kind + '"' + (x && x.seen === false ? ' data-seen-kind="' + kind + '" data-seen-id="' + esc(x.id) + '"' : '') + '>' + (kind === 'star' ? I.star : I.heart) + (kind === 'star' ? '仲良くしたい' : '共感') + '</span>'; }
  // 未読：この画面を開いた時点のまま並べる（見ている間に並びを変えない）
  function cxUnread() {
    if (UI.cxNew && UI.cxNew.me === S.me) return UI.cxNew.ids;
    var ids = {}; C.reactionCards(S, S.me, 'in', 'all').list.forEach(function (c) { if (['star', 'heart'].some(function (k) { return c[k] && !C.rowSeen(S, S.me, k, c.id); })) ids[c.id] = 1; });
    UI.cxNew = { me: S.me, ids: ids }; return ids;
  }
  function cxIntroTab() {
    var u = cxUi(), ids = cxIntros(), d = C.tokyoDay();
    if (u.day !== d) { u.day = d; u.i = 0; }
    if (u.i >= ids.length) u.i = 0;
    cxSave();
    var h = '<section class="cx-sec" aria-labelledby="cxToday"><h2 class="vh" id="cxToday">今日の紹介<span class="cx-date">' + d.slice(5).replace('-', '.') + '</span></h2>';
    if (!ids.length) {
      if (!render.keep) mlog('pick_empty', {});
      // 存在する行動を1つだけ：届いた反応 → 旅の仲間 → 自分のページの共有
      var nx = C.reactionCards(S, S.me, 'in', 'all').people ? '<button class="cxb" data-act="cx-in">届いた反応を見る</button>' : C.visibleCompanions(S, S.me).length ? '<button class="cxb" data-act="cx-tab" data-tab="mates">旅の仲間を見る</button>' : '<button class="cxb" data-act="share" data-slug="' + esc(me().slug || '') + '">自分のページを共有する</button>';
      return h + (LIVE.stale ? '' : '<div class="cx-none"><p>今日は新しい紹介がありません</p>' + nx + '</div>') + '</section>';
    }
    var id = ids[u.i], p = cxPub(id), v = C.personView(S, S.me, id, { tags: 3, common: 3, style: 1 });
    v.when = v.when.filter(function (t) { return v.common.indexOf(t) < 0; });   // 共通点に出した時間帯は、二度書かない
    var fact = v.lead ? '<div class="cx-lead">' + I.spark + '<p><b>' + esc(v.lead.text) + '</b>' + (v.rest.length ? '<span>' + dots(v.rest) + '</span>' : '') + '</p></div>' :
      v.likes.length ? '<div class="cx-lead own">' + I.spark + '<p><b>' + esc(p.name) + 'さんの好きなこと</b><span>' + dots(v.likes) + '</span></p></div>' : '';
    h += '<article class="cx-card intro" id="cx-' + esc(id) + '"' + pac(p) + ' aria-label="' + esc(p.name) + 'さん"><a class="cx-cover' + (p.banner ? ' own' : '') + '" data-el="' + (p.diagElementKey || 'neutral') + '" ' + profHref(p) + ' tabindex="-1" aria-hidden="true">' + (p.banner ? '<img src="' + esc(asset(p.banner)) + '" alt="">' : '') + '</a>' +
      '<button class="cx-more3" data-act="safety" data-to="' + esc(id) + '" aria-label="' + esc(p.name) + 'さんの非表示・ブロック・通報"><i>⋯</i></button><div class="cx-who">' + cxAva(p, id) + '<div class="cx-nm">' + cxName(p, true) + '</div>' + cxProf(p) + '</div><div class="cx-body">' + vibeTag(p) + cxLine(p) + cxTags(v.tags) + fact +
      (v.style.length || v.when.length ? '<div class="cx-style">' + (v.style.length ? '<p class="s">' + dots(v.style) + '</p>' : '') + (v.when.length ? '<p class="w">' + dots(v.when) + '</p>' : '') + '</div>' : '') +
      '<div class="cx-r1">' + xBtn(p, id, 'intro') + heartBtn(id, '', true) + starBtn(id, '', true) + '</div>' + limitNote(id, true, true) + '</div></article>' + pairRow(id, 'intro');
    if (ids.length > 1) h += '<div class="cx-pager"><button class="cx-more" data-act="cx-step" data-d="-1" aria-label="前の旅人"' + (u.i ? '' : ' disabled') + '>' + I.back + '</button><span role="status" aria-label="' + ids.length + '人中 ' + (u.i + 1) + '人目">' + (u.i + 1) + ' / ' + ids.length + '</span><button class="cx-more" data-act="cx-step" data-d="1"' + (u.i < ids.length - 1 ? '' : ' disabled') + '>次の旅人' + I.chev + '</button></div>';
    var sk = d + ':' + id; UI.introSeen = UI.introSeen || {}; if (!UI.introSeen[sk]) { UI.introSeen[sk] = 1; track('intro_shown', { source: 'connect' }); mlog('daily_pick_shown', {}); }
    return h + '</section>';
  }
  function moreBtn(total, n) { return total > n ? '<button class="btn line block cx-next" data-act="cx-next">さらに表示（あと' + (total - n) + '人）</button>' : ''; }
  function cxReactTab() {
    var u = cxUi(), r = C.reactionCards(S, S.me, u.dir, u.kind), out = u.dir === 'out', un = cxUnread();
    var seg = function (v, label) { return '<button role="radio" data-act="cx-dir" data-v="' + v + '" aria-checked="' + (u.dir === v) + '">' + label + '</button>'; };
    // 端末のメニュー（select）は iPhone で一覧に重なって見えにくいので、選択肢をそのまま並べる
    var opt = function (v, label, ic) { return '<button role="radio" class="' + v + '" data-act="cx-kind" data-v="' + v + '" aria-checked="' + (u.kind === v) + '">' + (ic || '') + label + '</button>'; };
    var h = '<div class="cx-bar"><div class="cx-seg" role="radiogroup" aria-label="届いた・送った">' + seg('in', '届いた') + seg('out', '送った') + '</div></div><div class="cx-kinds" role="radiogroup" aria-label="反応の種類">' + opt('all', 'すべて') + opt('star', '仲良くしたい', I.star) + opt('heart', '共感', I.heart) + '</div><section class="cx-sec cx-rows" aria-label="' + (out ? '送った反応' : '届いた反応') + '">';
    if (!r.list.length) {
      if (LIVE.stale) return h + '</section>';
      return h + '<div class="cx-none">' + (out ? '<p>' + (r.counts.all ? 'この種類の反応は、まだ送っていません。' : '気になる人に「共感」「仲良くしたい」を送ると、ここに並びます。') + '</p>' : '<p>' + (r.counts.all ? 'この種類の反応は、まだ届いていません。' : 'まだ反応は届いていません。') + '</p><button class="cxb" data-act="cx-tab" data-tab="intro">今日の紹介を見る</button>') + '</div></section>';
    }
    // 未読を先に。同じ人からのスターと共感は1枚（reactionCards がまとめる）
    var list = out ? r.list : r.list.filter(function (c) { return un[c.id]; }).concat(r.list.filter(function (c) { return !un[c.id]; }));
    h += list.slice(0, u.n).map(function (c) {
      var id = c.id, p = cxPub(id), mutual = C.isMutual(S, S.me, id), isNew = !out && un[id];
      ['star', 'heart'].forEach(function (k) { if (c[k]) c[k].seen = out || C.rowSeen(S, S.me, k, id); });
      var time = '<small class="cx-time">' + (isNew ? '<i class="cx-un"></i><span class="vh">未読</span>' : '') + esc(ago(c)) + '</small>';
      var tags = '<p class="cx-rxs">' + (c.star ? rxTag('star', c.star) : '') + (c.heart ? rxTag('heart', c.heart) : '') + (out ? '<span class="cx-sent">送信済み</span>' : '') + '</p>';
      var undo = !out ? '' : ['star', 'heart'].map(function (k) { return c[k] && c[k].canWithdraw ? '<button class="cxb undo" data-act="withdraw" data-kind="' + k + '" data-to="' + esc(id) + '"' + (rxPend(k, id) ? ' disabled' : '') + '>' + (rxPend(k, id) ? '送信中…' : (k === 'star' ? '「仲良くしたい」' : '「共感」') + 'を取り消す') + '</button>' : ''; }).join('');
      if (!p) return '<article class="cx-row" id="cx-' + esc(id) + '"><span class="cx-ava">' + av(person(id), 'md') + '</span><div class="cx-rb"><div class="cx-nm"><span class="cx-name">' + esc(person(id).name) + '</span>' + time + '</div><p class="cx-gone">現在はページを公開していません</p>' + tags + (undo ? '<div class="cx-r1">' + undo + '</div>' : '') + '</div></article>';
      // 引用符は、相手が実際に選んで送った言葉だけ。無い時は本人の自己紹介と分かるように添える
      var rsn = c.star && c.star.reason && C.STAR_REASONS[c.star.reason] ? '<p class="cx-rsn">「' + esc(C.STAR_REASONS[c.star.reason]) + '」</p>' : cxLine(p, true);
      // 主な操作は1つ：届いたスター → 返す。共感だけ → 共感を返す。旅の仲間になった後は、返信を出さない
      var main = mutual ? '<span class="cxb done">' + I.starF + '旅の仲間</span>' : out ? '' : c.star && !starSent(S.me, id) ? starBtn(id, 'main') : c.heart && !heartGone(id) ? heartBtn(id, 'main') : c.star ? starBtn(id) : heartBtn(id), xb = xBtn(p, id, out ? 'sent' : 'received');
      return '<article class="cx-row" id="cx-' + esc(id) + '"' + pac(p) + ' aria-label="' + esc(p.name) + 'さん">' + cxAva(p, id) + '<div class="cx-rb"><div class="cx-nm">' + cxName(p) + cxProf(p) + time + '</div>' + vibeTag(p) + tags + rsn + '</div>' +
        (xb || main ? '<div class="cx-r1">' + xb + main + '</div>' : '') + (undo ? '<div class="cx-r1">' + undo + '</div>' : '') + (out ? '' : limitNote(id, false, !!c.heart && !c.star)) + pairRow(id, 'react') + '</article>';
    }).join('') + moreBtn(list.length, u.n);
    if (!out && r.hidden) h += '<p class="faint">現在ページを公開していない人からの反応は、表示していません。</p>';
    return h + '</section>';
  }
  function cxNorm(v) { v = String(v || ''); return (v.normalize ? v.normalize('NFKC') : v).toLowerCase().replace(/\s+/g, ''); }
  function cxMatesList() {
    var u = cxUi(), all = C.visibleCompanions(S, S.me), q = cxNorm(u.q), l = all.filter(function (c) { return !q || cxNorm(cxPub(c.id).name).indexOf(q) >= 0; });
    if (!all.length) return LIVE.stale ? '' : '<div class="cx-none"><p>お互いにスターを送ると、ここに旅の仲間が並びます</p><button class="cxb" data-act="cx-in"><span>届いた反応を見る</span></button></div>';
    if (!l.length) return '<div class="cx-none" role="status"><p>「' + esc(u.q) + '」に当てはまる旅の仲間はいません</p><button class="cxb" data-act="cx-clear"><span>検索をクリア</span></button></div>';
    var one = all.length === 1, cur = one ? all[0].id : u.open;
    return l.slice(0, u.n).map(function (c) {
      var p = cxPub(c.id), id = c.id, on = cur === id, v = C.personView(S, S.me, id, { tags: 0, common: 3, style: 0 }), t = on ? C.topicLine(S, S.me, id) : '', dm = (p.welcome || {}).dm === 'no', xb = xBtn(p, id, 'mates');
      var say = v.common.length ? '<p class="cx-com">' + dots(v.common) + '</p>' : '';
      return '<article class="cx-row mate' + (on ? ' on' : '') + '" id="cx-' + esc(id) + '"' + pac(p) + ' aria-label="' + esc(p.name) + 'さん">' + cxAva(p, id) + '<div class="cx-rb"><div class="cx-nm">' + cxName(p, true) + '</div>' + vibeTag(p) + cxType(p) + '</div>' +
        '<button class="cx-dot" data-act="talk" data-to="' + esc(id) + '" aria-label="' + esc(p.name) + 'さんへの話題・解除・通報">⋯</button>' + (on ? say || cxLine(p) : cxLine(p) || say) +
        (on ? (t ? '<div class="cx-topic"><div><h3>' + ICHAT + '話題のヒント</h3><button data-act="cx-copy" data-t="' + esc(t) + '">コピー</button></div><p>「' + esc(t) + '」</p>' + (dm ? '<small>DMは控えてほしい、とのことです。リプなど、公開の場でどうぞ。</small>' : '') + '</div>' : '') + '<div class="cx-r1">' + xb + profBtn(p) + '</div>' + pairRow(id, 'mate') :
          '<div class="cx-r1">' + xb + pairRow(id, 'mates') + '</div>') +
        (one ? '' : '<button class="cx-fold" data-act="cx-open" data-to="' + esc(id) + '" aria-expanded="' + on + '">' + (on ? '閉じる' : '話題を見る') + I.chev + '</button>') + '</article>';
    }).join('') + moreBtn(l.length, u.n);
  }
  function cxMatesTab() {
    var u = cxUi(), many = C.visibleCompanions(S, S.me).length > 2 || u.q;   // 2人までは検索を出さない
    return '<section class="cx-sec cx-rows" aria-label="旅の仲間">' + (many ? '<div class="cx-find">' + ISEARCH + '<input id="cxq" type="search" enterkeyhint="search" autocomplete="off" maxlength="30" placeholder="名前で探す" aria-label="旅の仲間を名前で探す" value="' + esc(u.q) + '"><button class="cx-clear" data-act="cx-clear" aria-label="検索をクリア"' + (u.q ? '' : ' hidden') + '>×</button></div>' : '') + '<div id="cxMates">' + cxMatesList() + '</div></section>';
  }
  function connectPhase1() {
    if (guest()) return { title: '', body: '<div class="page"><p class="kicker">CONNECTIONS</p><h1 class="ttl">つながり</h1><p class="muted">あなたのページに届いた「共感した」「仲良くしたい」と、旅の仲間がここに並びます。</p>' + meaningBox() + '<a class="btn block" href="#/login">ログイン</a></div>' };
    var u = cxUi(), n = C.reactionCards(S, S.me, 'in', 'all').people, m = C.visibleCompanions(S, S.me).length;
    if (!render.keep) UI.cxNew = null;
    var fresh = n && Object.keys(cxUnread()).length;
    var tab = function (k, label, c, dot) { return '<button role="tab" id="cxt-' + k + '" data-act="cx-tab" data-tab="' + k + '" aria-selected="' + (u.tab === k) + '" aria-controls="cxPanel"><span>' + label + '</span>' + (c ? '<span class="n">' + c + '</span>' : '') + (dot ? '<i class="cx-un"></i><span class="vh">未読あり</span>' : '') + '</button>'; };
    var h = '<div class="page conn2"><div class="cx-head"><h1 class="ttl">つながり</h1><button class="cx-info" data-act="conn-info" aria-label="つながりについて">' + I.info + '</button></div>' +
      '<div class="cx-tabs2" role="tablist" aria-label="つながり">' + tab('intro', '今日の紹介') + tab('react', '反応', n, fresh && u.tab !== 'react') + tab('mates', '旅の仲間', m) + '</div>' +
      (LIVE.stale ? '<div class="cx-err" role="alert"><span>最新の情報を取得できませんでした。</span><button class="cxb" data-act="cx-reload"><span>再読み込み</span></button></div>' : '') +
      '<div id="cxPanel" role="tabpanel" aria-labelledby="cxt-' + u.tab + '">' + (u.tab === 'react' ? cxReactTab() : u.tab === 'mates' ? cxMatesTab() : cxIntroTab()) + '</div></div>';
    return { title: '', body: h };
  }
  // 描いた後：位置と、見本・確認画面から戻った時の相手を戻す
  function cxAfter(keep) {
    if (S) cxShown(root);
    if (cxOn() && UI.afterGo) { var ag = UI.afterGo; UI.afterGo = ''; setTimeout(function () { if (cxOn() && !UI.sheet) pxOpen(ag, 'mutual'); }, 60); }   // ほかの画面で旅の仲間になり、相性を見に来た時
    if (!cxOn()) { if (UI.cx && UI.cx.px && ['pairsample', 'pair', 'buy', 'checkout'].indexOf(route().name) < 0) { UI.cx.px = ''; cxSave(); } if (root.inert) syncInert(); return; }
    if (keep) return;
    var u = cxUi(); window.scrollTo(0, u.y); cxRefresh();
    if (u.back && etiOwnState() === 'ok') { u.px = u.back; u.back = ''; }   // 相性を確かめる途中で元素診断を受けた人：同じ相手の確認へ戻す（購入はしない）
    if (u.px && person(u.px)) { var id = u.px; u.px = ''; cxSave(); pxOpen(id); }
  }
  // 話題のヒントのコピー。できない時は、文を選んだ状態にして長押し・キーでコピーできるようにする（X を開く前の条件にはしない）
  function cxCopy(el) {
    var t = el.getAttribute('data-t'), pick = function () { var q = el.closest('.cx-topic').querySelector('p'), r = document.createRange(); r.selectNodeContents(q); var g = window.getSelection(); g.removeAllRanges(); g.addRange(r); toast('コピーできませんでした。文を選んだので、そのままコピーしてください。'); };
    track('talk_copy', {}); if (!navigator.clipboard) { pick(); return; }
    navigator.clipboard.writeText(t).then(function () { toast('コピーしました。自分の言葉に直して使えます。'); }, pick);
  }
  function cxAct(a, el, to) {
    var u = cxUi(), top = function () { u.y = 0; u.n = CX_PAGE; cxSave(); render.keep = true; render(); window.scrollTo(0, 0); };
    if (a === 'cx-tab') { u.tab = el.getAttribute('data-tab'); if (u.tab === 'react') UI.cxNew = null; top(); var tb = document.getElementById('cxt-' + u.tab); if (tb) tb.focus({ preventScroll: true }); return true; }
    if (a === 'cx-kind') { u.kind = el.getAttribute('data-v'); u.n = CX_PAGE; cxSave(); rerenderKeep(); var kb = document.querySelector('.cx-kinds [data-v="' + u.kind + '"]'); if (kb) kb.focus({ preventScroll: true }); return true; }
    if (a === 'cx-in') { u.tab = 'react'; u.dir = 'in'; u.kind = 'all'; top(); return true; }
    if (a === 'cx-dir') { u.dir = el.getAttribute('data-v'); u.n = CX_PAGE; cxSave(); rerenderKeep(); var nb = root.querySelector('[data-act="' + a + '"][data-v="' + el.getAttribute('data-v') + '"]'); if (nb) nb.focus({ preventScroll: true }); return true; }
    if (a === 'cx-step') { var n = cxIntros().length, d = +el.getAttribute('data-d'); u.i = Math.max(0, Math.min(n - 1, u.i + d)); cxSave(); rerenderKeep(); var sb = root.querySelector('[data-act="cx-step"][data-d="' + d + '"]:not(:disabled)') || root.querySelector('.cx-card .cx-name'); if (sb) sb.focus({ preventScroll: true }); var cd = root.querySelector('.cx-sec'); if (cd && cd.getBoundingClientRect().top < 0) window.scrollTo(0, Math.max(0, cd.getBoundingClientRect().top + window.scrollY - 72)); return true; }
    if (a === 'cx-open') { u.open = u.open === to ? '' : to; cxSave(); rerenderKeep(); var ob = root.querySelector('[data-act="cx-open"][data-to="' + to + '"]'); if (ob) ob.focus({ preventScroll: true }); return true; }
    if (a === 'cx-copy') { cxCopy(el); return true; }
    if (a === 'cx-next') { u.n += CX_PAGE; cxSave(); rerenderKeep(); return true; }
    if (a === 'cx-clear') { u.q = ''; cxSave(); rerenderKeep(); var q2 = document.getElementById('cxq'); if (q2) q2.focus(); return true; }
    if (a === 'cx-reload') { el.disabled = true; cxRefresh(true); return true; }
    if (a === 'pair-open') { pxOpen(to, el.getAttribute('data-src') || ''); return true; }
    return false;
  }
  // 第36回：受信行が実際に画面へ出た時だけ既読にする（開いた瞬間の一括既読はしない）。NEW の印は次に開いた時に消える
  var seenIO = null;
  function connSeenObserve() {
    if (seenIO) { seenIO.disconnect(); seenIO = null; }
    var rows = root.querySelectorAll('[data-seen-kind]'); if (!rows.length || guest()) return;
    var mark = function (list) { if (!list.length) return; var x = commit(function (s) { return C.markRowsSeen(s, s.me, list); }); return x; };
    if (!('IntersectionObserver' in window)) return;
    seenIO = new IntersectionObserver(function (ents) {
      var list = []; ents.forEach(function (e) { if (e.isIntersecting && e.intersectionRatio >= 0.6) { list.push({ kind: e.target.getAttribute('data-seen-kind'), id: e.target.getAttribute('data-seen-id') }); seenIO.unobserve(e.target); } });
      mark(list);
    }, { threshold: [0.6] });
    Array.prototype.forEach.call(rows, function (r) { seenIO.observe(r); });
  }
  // 送った回数を数える日：LIVE はサーバーと同じ日本時間の日付、見本は従来の日付
  function sendDay() { return LIVE.on ? C.tokyoDay() : C.today(); }
  function todayKey() { var t = new Date(); return t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate(); }
  function meaningBox() {
    return '<div class="meaning"><div><span class="mi h">' + I.heartF + '</span><b>共感した</b><span>好きなもの・考え方に共感。返信は求めない気軽なしるし</span></div>' +
      '<div><span class="mi s">' + I.starF + '</span><b>仲良くしたい</b><span>話してみたい・一緒に遊びたい、という気持ち</span></div>' +
      '<div><span class="mi c">' + I.starF + I.starF + '</span><b>旅の仲間</b><span>お互いに「仲良くしたい」。話しかける時の安心に</span></div></div>';
  }

  // =====================================================================
  // 第36回：相手が共有した解析（見本 → 自分のカードで試す → 確認 → テスト決済 → 読む）。Preview 専用の判定（seien-core）を使う
  // =====================================================================
  var SH_EL_JA = { pyro: '炎', hydro: '水', anemo: '風', electro: '雷', dendro: '草', cryo: '氷', geo: '岩' };
  var STAGE_TIER = { 1: 0, 2: 3, 3: 5, 4: 6 };
  function shRecords() { return guest() ? [] : recordsOf(S.me); }
  function shQuote(subject, product) { return C.offerQuote(S, ETI, viewerId(), subject, product || 'shared_basic', shRecords()); }
  function mlog(name, params) { if (guest() && name !== 'shared_visit') return; var r = C.logMetric(S, name, guest() ? 'guest' : S.me, params || {}, C.tokyoDay(), true); if (r.ok) { S = r.state; save(); } }
  // プロフィールの「診断から分かる私」の直後。未許可なら販売の枠ごと出さない
  function sharedOfferBlock(p) {
    if (!p || p.id === S.me) return '';
    // 第38回：販売中なら、選んだ診断日と通常／完全の価格・購入ボタンをこの枠で。見本は小さく。ゲストにも販売対象だけ価格を出す
    var rs = C.sharedRecords(ETI, p.id), vis = [];
    rs.forEach(function (r) {
      var t = { subject: p.id, record: r.id }, ob = offerOf('shared_basic', t), of = offerOf('shared_full', t);
      var sellable = function (o) { return o.status === 'buyable' || o.status === 'login' || o.status === 'pending' || o.status === 'owned' || o.reason === 'age_buyer'; };
      if (sellable(ob) || sellable(of)) vis.push({ r: r, t: t, ob: ob, of: of });
    });
    if (!vis.length) return '';
    if (!render.keep) mlog('offer_visible', { entry: 'profile', product: 'shared_basic' });
    var cur = vis[0], el = SH_EL_JA[cur.ob.bg && cur.ob.bg.element] || '';
    var rowBtns = function (v) {
      return buyBtn('shared_basic', v.t, 'profile', { label: '通常解析', ownedLabel: '通常解析を読む', hideStop: true }) +
        buyBtn('shared_full', v.t, 'profile', { label: '完全解析', cls: 'btn line block', ownedLabel: '完全解析を読む', hidePrep: false, hideStop: true });
    };
    var h = '<section class="sh-offer-box" id="sh-offer"><div class="sob-h">' + EMB.eti + '<span><b>' + esc(p.name) + 'さんの解析</b><span>' + esc(cur.r.date) + 'の診断・' + esc(cur.r.typeName) + (el && cur.ob.bg && !cur.ob.bg.none ? '・' + esc(shBgLabel(cur.ob.bg.element, 3)) + '〜4/4の背景付き' : '') + '</span></span></div>' +
      '<p class="faint">' + esc(p.name) + 'さんが販売対象として確認した記録です。あなた自身の診断とは別の商品です。</p>' + rowBtns(cur);
    if (vis.length > 1) h += '<details class="sh-past"><summary>共有している診断を見る（ほか' + (vis.length - 1) + '件）</summary>' + vis.slice(1).map(function (v) { return '<div class="sh-past-row"><b>' + esc(v.r.date) + '　' + esc(v.r.typeName) + '</b>' + rowBtns(v) + '</div>'; }).join('') + '</details>';
    h += '<a class="sob-sample" href="#/shared/' + esc(p.slug) + '">無料の見本を読む' + I.chev + '</a></section>';
    return h;
  }
  function shBgLabel(el, stage) { return (SH_EL_JA[el] || el) + 'の背景 ' + stage + '/4'; }
  // 見本の画面
  V.shared = function (slug) {
    var p = C.personBySlug(S, slug); if (!p) return null;
    var q = shQuote(p.id, 'shared_basic'), sm = C.sharedSample(S, ETI, viewerId(), p.id);
    if (!render.keep) { mlog('sample_open', { entry: UI.shEntry || 'profile', product: 'shared_basic' }); }
    var h = '<div class="page sh"' + pac(p) + '><p class="kicker">SHARED REPORT</p><h1 class="ttl">' + esc(p.name) + 'さんが大切にしていること</h1><p class="muted">' + esc(p.name) + 'さんが共有した通常解析</p>';
    if (!sm.ok && q.status !== 'owned') return { title: '', back: '#/p/' + p.slug, body: h + '<div class="notice">' + I.info + '<span>' + esc(shReason(q.reason)) + '</span></div></div>' };
    h += '<div class="sh-sample"><p class="sh-k">' + (sm.generic ? '見本（架空）' : '無料の見本・「' + esc(sm.from) + '」より') + '</p><p class="sh-text">' + esc(sm.text) + '</p>' +
      '<p class="faint">' + (sm.generic ? esc(sm.note) : '診断の傾向から書いた文です。本人の言葉ではありません。本人の希望が優先です。') + '</p></div>';
    if (p.headline && !sm.generic) h += '<div class="sh-own"><p class="sh-k">' + esc(p.name) + 'さん本人の言葉</p><p>' + esc(p.headline) + '</p></div>';
    if (sm.locked && sm.locked.length) h += '<h2 class="sec-title">購入すると読めること</h2><ul class="sh-lock">' + sm.locked.map(function (c) { return '<li>' + I.lock + '<span><b>' + esc(c.title) + '</b><span>' + esc(c.desc) + '</span></span></li>'; }).join('') + '</ul><p class="faint">全' + (sm.chapterCount || 6) + '章。診断の結果から本心や関係の成否を断定するものではありません。</p>';
    var el = q.bg && q.bg.element, price = q.priceJPY ? yen(q.priceJPY) : '';
    if (price) h += '<div class="sh-price"><b>' + price + '</b><span>税込・買い切り（テスト価格・仮）。' + esc(shBgLabel(el, 3)) + 'が付きます。</span></div>';
    if (q.bg && q.bg.already && q.status !== 'owned') h += '<p class="notice">' + I.info + '<span>' + esc(shBgLabel(el, 3)) + 'は解放済みです。今回はレポートのみ追加されます。</span></p>';
    h += '<button class="btn line block" data-act="sh-try" data-slug="' + esc(p.slug) + '" data-shel="' + esc(el || '') + '">' + I.card + '自分のカードで試す（' + esc(shBgLabel(el, 3)) + '）</button>';
    if (q.status === 'owned') h += '<a class="btn block" href="#/sharedread/' + esc(p.slug) + '">レポートを読む</a>';
    else if (q.status === 'login') h += '<button class="btn block" data-act="sh-login" data-slug="' + esc(p.slug) + '">ログインして購入内容を確認</button>';
    else if (q.status === 'pending') h += '<a class="btn block" href="#/shareddone/' + esc(q.order.id) + '">決済の状況を見る</a>';
    else if (q.status === 'eligible') h += '<a class="btn block" href="#/sharedbuy/' + esc(p.slug) + '">購入内容を確認</a>';
    else if (q.reason === 'age_buyer') h += '<div class="notice">' + I.info + '<span>先行販売は、年齢確認を済ませた方だけが購入できます。</span></div><button class="btn line block" data-act="sh-age">年齢確認を済ませる（デモ）</button>';
    else h += '<div class="notice">' + I.info + '<span>' + esc(shReason(q.reason)) + '</span></div>';
    h += '<p class="faint">購入しても、相手に通知は届きません。スターや DM も自動では送りません。</p></div>';
    return { title: '', back: '#/p/' + p.slug, body: h, accent: litAccent(p) };
  };
  function shReason(r) {
    return ({ not_found: '見つかりませんでした。', blocked: 'この人の解析は見られません。', unpublished: 'このページは公開されていません。', stopped: '現在、この解析の提供は止まっています。', flag: '現在、新しい販売を止めています。', not_pilot: '現在は先行公開中です（協力者の方だけ）。', no_consent: 'この人は解析を共有していません。', withdrawn: '共有が止まったため、新しく購入できません。', needs_review: '内容の確認中のため、今は購入できません。', no_price: '価格が決まるまで販売しません。', age_subject: '現在は購入できません。', self: '自分の解析は「私の記録」から読めます。', buyer_suspended: '現在は購入できません。', age_buyer: '年齢確認を済ませた方だけが購入できます。', checkout_off: '現在、決済を止めています。', owned: '購入済みです。' })[r] || '現在は購入できません。';
  }
  // 決済前の確認
  V.sharedbuy = function (slug) {
    // 第38回：旧URLは共通の購入画面へ（商品・対象を消さずに渡す）
    if (C.personBySlug(S, slug)) { setTimeout(function () { location.replace('#/buy/shared_basic/' + encodeURIComponent(slug) + '/-/legacy'); }, 0); return null; }
    if (needAuth('#/sharedbuy/' + slug)) return null;
    var p = C.personBySlug(S, slug); if (!p) return null;
    var q = shQuote(p.id, 'shared_basic');
    if (q.status === 'owned') { go('#/sharedread/' + slug); return null; }
    if (q.status === 'pending') { go('#/shareddone/' + q.order.id); return null; }
    if (q.status !== 'eligible') { go('#/shared/' + slug); return null; }
    var el = q.bg.element;
    var rows = [['対象', esc(p.name) + 'さん'], ['商品', esc(q.name)], ['総額', '<b>' + yen(q.priceJPY) + '</b>（税込・買い切り・テスト価格）'], ['特典', q.bg.already ? esc(shBgLabel(el, 3)) + '（解放済みのため追加なし）' : esc(shBgLabel(el, 3))],
      ['読めなくなる時', 'ブロック・相手の非公開・退会・運営の緊急停止の時は読めなくなります。相手が共有を止めても、購入した時の版は読めます。'], ['返金・問い合わせ', '問い合わせ窓口（デモ）から。返金の扱いは運営が判断します。'], ['ほかの商品', '二人の相性とは別の商品です。']];
    var h = '<div class="page sh"><p class="kicker">CONFIRM</p><h1 class="ttl">購入内容を確認</h1><dl class="sh-confirm">' + rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>'; }).join('') + '</dl>' +
      '<button class="btn block" data-act="sh-pay" data-slug="' + esc(slug) + '">税込' + yen(q.priceJPY) + 'で購入する（テスト）</button><a class="btn line block" href="#/shared/' + esc(slug) + '">戻る</a>' +
      '<p class="faint">Preview のテスト決済です。実際の請求は発生しません。金額はサーバー側の見積（この Preview では判定関数）から表示しています。</p></div>';
    return { title: '', back: '#/shared/' + slug, body: h };
  };
  V.shareddone = function (oid) {
    if (needAuth('#/shareddone/' + oid)) return null;
    var o = (S.orders || []).filter(function (x) { return x.id === oid && x.buyer === S.me; })[0];
    if (!o) return { title: '', back: '#/archive', body: '<div class="page"><p class="muted">注文が見つかりませんでした。</p></div>' };
    var p = person(o.subject), el = o.element, h = '<div class="page sh">';
    if (o.status === 'pending' || o.status === 'paid') h += '<p class="kicker">CHECKING</p><h1 class="ttl">決済を確認しています</h1><p class="muted">この画面を閉じても、確認が済むと「私の記録」に入ります。</p><button class="btn line block" data-act="sh-recheck" data-id="' + esc(oid) + '">もう一度確かめる</button>';
    else if (o.status === 'fulfilled') {
      h += '<p class="kicker">THANK YOU</p><h1 class="ttl">' + esc(p.name) + 'さんの解析が読めます</h1><p class="muted">' + esc(shBgLabel(el, 3)) + 'が使えるようになりました（自動では付け替えません）。</p>' +
        '<a class="btn block" href="#/sharedread/' + esc(p.slug) + '">レポートを読む</a><button class="btn line block" data-act="sh-usebg" data-shel="' + esc(el) + '">' + esc(SH_EL_JA[el]) + 'の背景でカードを作る</button>';
      var fb = (S.purchaseFeedback || []).filter(function (f) { return f.order === oid; })[0];
      if (!fb) h += '<div class="sh-fb"><p class="mini">（任意）一番の購入理由は？</p><div class="seg-chips">' + [['know', '相手を知りたい'], ['background', '背景'], ['both', '両方'], ['other', 'その他']].map(function (x) { return '<button class="chip" data-act="sh-fb" data-id="' + esc(oid) + '" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div><p class="faint">答えなくても大丈夫です。相手には伝わりません。</p></div>';
    } else h += '<p class="kicker">NOT COMPLETED</p><h1 class="ttl">購入は完了していません</h1><p class="muted">状態：' + esc({ expired: '共有が止まったため失効しました（請求はありません）', refund_due: '入金を確認しましたが納品できませんでした。運営が返金を確認します', refunded: '返金しました', canceled: '取り消しました' }[o.status] || o.status) + '</p><p class="faint">問い合わせ番号：' + esc(o.id) + '</p>';
    return { title: '', back: '#/archive', body: h + '</div>' };
  };
  V.sharedread = function (arg) {
    var sp = String(arg || '').split('/'), slug = sp[0], recA = sp[1] || '';
    if (needAuth('#/sharedread/' + arg)) return null;
    var p = C.personBySlug(S, slug); if (!p) return null;
    // 第38回：記録ごとの購入。完全解析を持っていれば完全の本文、通常だけなら通常の本文（完全の章は開かない）
    var rf = C.readShared(S, ETI, S.me, p.id, 'shared_full', recA), r = rf.ok ? rf : C.readShared(S, ETI, S.me, p.id, 'shared_basic', recA);
    if (!render.keep) mlog(UI.shReadOnce && UI.shReadOnce[slug] ? 'report_reopen' : 'report_open', { product: 'shared_basic' });
    UI.shReadOnce = UI.shReadOnce || {}; UI.shReadOnce[slug] = 1;
    var h = '<div class="page sh read"' + pac(p) + '><p class="kicker">SHARED REPORT</p><h1 class="ttl">' + esc(p.name) + 'さんが大切にしていること</h1><p class="muted">' + esc(p.name) + 'さんが共有した通常解析（購入した時の版）</p>';
    if (!r.ok) return { title: '', back: '#/archive', body: h + '<div class="notice">' + I.info + '<span>' + esc({ not_owned: 'まだ購入していません。', blocked: 'ブロック中のため表示を止めています。', unpublished: '相手のページが非公開のため、表示を止めています。', stopped: '運営が提供を止めたため、表示を止めています。返金は運営が判断します。', gone: '相手が退会したため、表示を止めています。', edition_missing: '購入した時の版を準備中です（最新の版で代わりに見せることはしません）。' }[r.error] || '表示できません。') + '</span></div></div>' };
    h += r.chapters.map(function (c) { return '<section class="sh-ch"><h2>' + esc(c.title) + '</h2>' + (c.lines || []).map(function (l) { return '<p>' + esc(l.text) + '</p>'; }).join('') + '</section>'; }).join('');
    h += '<p class="faint">診断の結果から書いた文章です。本人の希望・言葉が優先です。</p>';
    if (!rf.ok) { var up = offerOf('shared_full', { subject: p.id, record: recA }); if (up.status === 'buyable' && up.upgrade) h += '<div class="upsell"><p class="mini">完全解析の章（特性の組み合わせ・活動時の役割など）と背景 4/4</p>' + buyBtn('shared_full', { subject: p.id, record: recA }, 'report') + '</div>'; }
    h += '<a class="btn line block" href="#/p/' + esc(p.slug) + '">' + esc(p.name) + 'さんのページへ</a></div>';
    return { title: '', back: '#/archive', body: h, accent: litAccent(p) };
  };
  // 私の記録：購入した相手の解析・未利用の特典（一度だけ）
  function sharedArchiveBlock() {
    var lib = C.sharedLibrary(S, S.me), ub = C.unusedBenefit(S, S.me, shRecords()), h = '';
    if (ub) h += '<div class="sh-benefit">' + I.spark + '<span class="t"><b>' + esc(shBgLabel(ub.element, ub.stage)) + 'が使えます</b><span>カードの背景に選べます（自動では付け替えません）。</span></span><button class="btn small" data-act="sh-usebg" data-shel="' + esc(ub.element) + '" data-bid="' + esc(ub.id) + '">背景を使う</button><button class="x" data-act="sh-benefit-close" data-bid="' + esc(ub.id) + '" aria-label="閉じる">' + I.x + '</button></div>';
    if (lib.length) h += '<div class="sec-label"><span class="en">SHARED</span><span class="ja">相手の解析 ' + lib.length + '</span></div><div class="flist">' + lib.map(function (x) {
      return '<div class="frow"><a href="#/sharedread/' + esc(x.slug) + (x.record ? '/' + esc(x.record) : '') + '">' + I.book + '<span class="t"><b>' + esc(x.name) + 'さんの' + (x.product === 'shared_full' ? '完全解析' : '通常解析') + (x.record ? '（過去の記録）' : '') + '</b><span>' + (x.status === 'active' ? '続きから読む・' + esc(shBgLabel(x.element, x.stage)) : '返金済み') + '</span></span>' + I.chev + '</a></div>';
    }).join('') + '</div>';
    return h;
  }
  // 共有の設定「私のことをもっと知ってもらう」
  V.sharing = function () {
    if (needAuth('#/sharing')) return null;
    var m = me(), e = C.etiOf(S, m.id), h = '<div class="page sh"><p class="kicker">SHARE</p><h1 class="ttl">私のことをもっと知ってもらう</h1>' +
      '<p class="prose">診断レポートを通じて、あなたの考え方や、大切にしていることを伝えられます。共有したいレポートを選ぶと、プロフィールを見られる星縁の会員が購入できます。旅の仲間以外も対象です。</p>';
    if (C.flagOn(S, 'pilot_allowlist') && (S.pilot || []).indexOf(m.id) < 0) return { title: '', back: '#/settings', body: h + '<div class="notice">' + I.info + '<span>現在は先行公開中です（協力者の方だけ）。対象が広がっても、確認していない人を自動で載せることはありません。</span></div></div>' };
    if (e.source !== 'diagnosis') return { title: '', back: '#/settings', body: h + '<div class="notice">' + I.info + '<span>元素診断（100問）の記録がある方だけが共有できます。</span></div></div>' };
    ['shared_basic', 'shared_full'].forEach(function (pk) {
      var pr = C.SHARED_PRODUCTS[pk], c = C.shareConsentOf(S, m.id, pk), ed = C.editionOf(ETI, m.id, pk), on = c && c.status === 'on', review = C.shareNeedsReview(S, ETI, m.id, pk);
      var draft = UI.shDraft && pk in UI.shDraft ? UI.shDraft[pk] : (c ? on : pk === 'shared_basic');   // 初回は通常版だけ ON の下書き（保存するまで有効にしない）
      h += '<div class="panel sh-cons"><div class="setting"><span class="t"><b>' + esc(pr.ja) + '</b><span>' + (on ? (review ? '内容が変わりました。確認し直すまで販売しません' : '共有中') : c && c.status === 'off' ? '共有していません' : '未確認') + '</span></span>' +
        '<button class="pub-tg" data-act="sh-draft" data-k="' + pk + '" aria-pressed="' + !!draft + '"' + (pr.priceJPY ? '' : ' disabled') + '><i></i>' + (draft ? '共有する' : '共有しない') + '</button></div>' +
        '<ul class="sh-facts"><li>購入者が読める内容：' + (ed ? (pk === 'shared_full' ? '全章（通常＋完全）' : '通常解析の6章') : '準備中') + '（生回答・数値・UID・連絡先・非公開の項目は含みません）</li><li>無料の見本：「心地よい交流」の最初の一文</li><li>価格：' + (pr.priceJPY ? yen(pr.priceJPY) + '（' + esc(pr.priceNote) + '）' : esc(pr.priceNote)) + '</li><li>購入者への特典：その人の診断の元素の背景 ' + pr.bgStage + '/4</li><li>販売主体：運営（デモ）／あなたへの還元：なし（実売前に運営が確定）</li><li>止めると：新しい販売が止まります。購入済みの人は購入時の版を読めます。ブロックした相手は読めなくなります。</li></ul></div>';
    });
    h += '<button class="btn block" data-act="sh-consent-save" data-v="1">この内容で共有して保存</button><button class="btn line block" data-act="sh-consent-save" data-v="0">共有せず保存</button>' +
      '<p class="faint">通常のプロフィール保存や、画面を離れただけでは共有されません。完全版を共有しても、通常版の共有は別に確認します。</p></div>';
    if (!render.keep) mlog('consent_preview', {});
    return { title: '', back: '#/settings', body: h };
  };
  // 運営（デモ）：販売フラグ・照合・日次集計
  function adminCommerce() {
    var rc = C.reconcile(S, ETI, S.clockMin | 0), ag = C.aggregateDaily(S, C.tokyoDay());
    var h = '<h2 class="sec-title">販売フラグ（Preview）</h2><div class="panel">' + C.FLAG_KEYS.map(function (k) { return '<div class="setting"><span class="t"><b>' + esc(k) + '</b></span><button class="pub-tg" data-act="adm-flag" data-k="' + k + '" aria-pressed="' + C.flagOn(S, k) + '"><i></i>' + (C.flagOn(S, k) ? 'ON' : 'OFF') + '</button></div>'; }).join('') + '</div>';
    h += '<h2 class="sec-title">テスト価格（実売では使わない）</h2><div class="panel">' + ['shared_full', 'pair_detail'].map(function (k) { return '<div class="setting"><span class="t"><b>' + esc(k) + '</b><span>税込' + yen((S.testPrices || {})[k] | 0) + '</span></span><button class="btn line small" data-act="adm-price" data-k="' + k + '" data-d="-500">−500</button><button class="btn line small" data-act="adm-price" data-k="' + k + '" data-d="500">+500</button></div>'; }).join('') + '</div>';
    h += '<h2 class="sec-title">注文と要対応</h2><p class="faint">注文 ' + (S.orders || []).length + ' 件（テスト）・要対応 ' + rc.alerts.length + ' 件</p>' + (rc.alerts.length ? '<ul>' + rc.alerts.map(function (a) { return '<li>' + esc(a.order + '：' + a.reason) + '</li>'; }).join('') + '</ul>' : '') +
      '<button class="btn line small" data-act="adm-reconcile">照合を実行</button>';
    if (ag.ok) h += '<h2 class="sec-title">日次集計（' + esc(ag.report.day) + '）</h2><pre class="adm-csv">' + esc(C.aggregateCsv(ag.report)) + '</pre><p class="faint">テストの注文・テスト中の操作は集計から外します（除外したテスト注文 ' + ag.report.testOrdersExcluded + ' 件）。0 件と計測の失敗は区別して表示します。</p>';
    return h;
  }
  // カード作成（traveler.html）へ渡す解放情報。形と名前は本人、点灯は本人段階、背景は元素ごとの上限（同じ端末の Preview 専用）
  //   実データ：見本の記録ではなく、サーバーが決めた本人の診断と段階を渡す（以前は見本の記録を見ていたため、診断済みの人のカードも 1/4 に戻っていた）
  var LIVE_TIER = { diagnosed: 3, analyzed: 5, complete: 6 };
  function liveUnlock() {
    var m = me(), d = m && m.diagnosis, code = '', T = (TD && TD.TYPES) || {}, A = LIVE.account || {};
    if (!m || !TD) return;
    if (d && d.label) Object.keys(T).forEach(function (k) { if (T[k].name === d.label) code = k; });
    var tier = code ? LIVE_TIER[d.tier] || 3 : 0, bg = {}, prev = null, old = {};
    try { prev = JSON.parse(localStorage.getItem('ed_traveler_unlock_v1') || 'null'); } catch (e) { prev = null; }
    if (prev && prev.src === 'seien-preview' && prev.code === code && prev.bg && typeof prev.bg === 'object') old = prev.bg;   // 前の診断の元素の背景（私の記録が書いた分）
    Object.keys(old).forEach(function (k) { bg[k] = old[k]; });
    if (code) bg[T[code].element] = tier;
    localStorage.setItem('ed_traveler_unlock_v1', JSON.stringify({ src: 'seien-preview', me: 'live', code: code, ownTier: tier, bg: bg, want: {}, themes: [], rid: /^[A-Za-z0-9_-]{1,80}$/.test(A.diagnosisRecordId || '') ? A.diagnosisRecordId : '', own: mmOwned(), name: String(m.name || '').slice(0, 60) }));
  }
  function writeUnlock() {
    if (guest()) return;
    if (LIVE.on) { try { liveUnlock(); } catch (e3) { /* 書けなくても続ける */ } return; }
    try {
      var recs = shRecords(), caps = C.bgCaps(S, S.me, recs), bg = {}, ch = (S.bgChoice || {})[S.me] || {};
      Object.keys(caps).forEach(function (k) { bg[k] = STAGE_TIER[caps[k]]; });
      var want = {}; Object.keys(ch).forEach(function (k) { want[k] = STAGE_TIER[ch[k]]; });
      var e = C.etiOf(S, S.me) || {};
      localStorage.setItem('ed_traveler_unlock_v1', JSON.stringify({ src: 'seien-preview', me: S.me, code: e.source === 'diagnosis' ? (e.typeCode || '') : '', ownTier: STAGE_TIER[C.ownStage(recs)], bg: bg, want: want, themes: C.cardThemesOf(S, S.me) }));   // 第45回：所有する有償カードテーマ
    } catch (e2) { /* 書けなくても続ける */ }
  }
  // 話す：許可された連絡先だけ。誘い文は自分の言葉に直して送る前提（自動では送らない）
  function talkSheet(id) {
    var tp = C.talkPlan(S, S.me, id), p = person(id), pp = C.publicProfile(S, id, S.me) || p;
    if (!tp.ok) { toast('この人のページは見られません'); return; }
    var h = '<h2 class="sheet-t">' + esc(pp.name) + 'さんと話す</h2>';
    if (tp.common.length) h += '<p class="faint">二人の共通点：' + tp.common.map(esc).join('・') + '</p>';
    h += '<div class="talk-line"><p class="mini">誘い文の例（自分の言葉に直して送ってください）</p><p class="tl">' + esc(tp.line) + '</p><button class="btn line small" data-act="talk-copy" data-to="' + esc(id) + '">コピー</button></div>';
    if (tp.dmNote) h += '<p class="notice">' + I.info + '<span>' + esc(tp.dmNote) + '</span></p>';
    if (tp.contact === 'dm' || tp.contact === 'x') h += xTo(pp, id, 'mates', 'btn block', IX + 'を開く（' + esc(tp.handle) + '）' + IOUT);
    else h += '<p class="faint">連絡先は載っていません。ページの話題から、ハートやスターで気持ちを伝えられます。</p><a class="btn block" href="#/p/' + esc(p.slug) + '">話題を見る</a>';
    h += '<div class="row sheet-actions"><button class="btn line small" data-act="dissolve" data-to="' + esc(id) + '">旅の仲間を解除</button><button class="btn line small" data-act="report" data-to="' + esc(id) + '">通報・ブロック</button></div>';
    openSheet(h);
  }

  // ---------- 初回作成（4段階・3分で公開。作り込みは後から） ----------
  var SETUP_JA = { basic: '基本', likes: '好きなもの', welcome: '交流スタイル', design: 'デザイン' };
  function travelerCardData() {
    try { var raw = localStorage.getItem('ed_traveler_card_v1'); if (raw) { var c = JSON.parse(raw); if (c && !c.sample && c.name) return c; } } catch (e) { /* 読めなければ使わない */ }
    return S.me === 'N' ? PROF.newcomerCard : null;
  }
  function likeChoices(m) {
    var all = {}; Object.keys(S.people).forEach(function (k) { (S.people[k].likes || []).forEach(function (l) { all[l] = (all[l] | 0) + 1; }); });
    var top = Object.keys(all).filter(function (l) { return C.GAME_LIKES.indexOf(C.likeName(l)) < 0; }).sort(function (a, b) { return all[b] - all[a]; }).slice(0, 14);   // 原神で好きなことは別の欄
    (m.likes || []).forEach(function (l) { if (top.indexOf(l) < 0 && C.GAME_LIKES.indexOf(C.likeName(l)) < 0) top.unshift(l); });
    return top;
  }
  V.setup = function (step) {
    if (needAuth('#/setup')) return null;
    // 追補v2 §2（QA-06）：名前のある下書きが既にあれば、どの入口から来ても同じ下書き（私のページ）へ戻す（再入力させない）
    if (!step && !UI.setupStep && me() && me().name) { setTimeout(function () { go('#/me'); }); return null; }
    var m = me(), i = Math.max(0, C.SETUP_STEPS.indexOf(step || UI.setupStep || 'basic')), st = C.SETUP_STEPS[i];
    UI.setupStep = st;
    if (st === 'basic' && !UI.cardTried) {
      UI.cardTried = true;
      var card = travelerCardData(), patch = card ? C.cardToProfile(card) : {};
      // v6.1 S3：ページに値がある項目はカードの値で上書きしない（空の項目だけ取り込む）。初回かどうかを好きなものの件数で決めない
      Object.keys(patch).forEach(function (k) { var cur = m[k]; if (Array.isArray(cur) ? cur.length : cur) delete patch[k]; });
      if (Object.keys(patch).length && !m.setupDone) {
        commit(function (s) { return C.setShared(s, s.me, s.me, patch); }); takeCardAvatar(); track('card_imported', { source: 'setup' }); UI.imported = Object.keys(patch); m = me();
        // 第31回：カードから来た人は、手順を踏まずに「もうできている自分のページ」へ（公開は本人が確認してから）
        if (patch.name && !m.setupDone) { UI.autoImp = S.me; UI.autoImpNow = true; setTimeout(function () { go('#/me'); }); return null; }
      }
    }
    var h = '<div class="page setup"' + pac(m) + '><div class="steps">' + C.SETUP_STEPS.map(function (k, n) { return '<span class="' + (n < i ? 'done' : n === i ? 'cur' : '') + '"><i>' + (n + 1) + '</i>' + SETUP_JA[k] + '</span>'; }).join('') + '</div>' +
      '<form id="setupForm" data-step="' + st + '">';
    if (st === 'basic') {
      h += '<h1 class="ttl">まずは、あなたのこと</h1>' + (UI.imported && UI.imported.length ? '<p class="imported">' + I.card + '旅人カードから取り込みました：名前・ひとこと・推し・好きなこと・活動時間。カードとページは同じ情報を使います。</p>' : '') +
        '<div class="setup-ava">' + (m.avatar ? '<span class="av lg img"><img src="' + esc(asset(m.media && m.media[m.avatar] ? m.media[m.avatar].src : '')) + '" alt=""></span>' : av(m, 'lg')) + '<label class="btn line small upl">' + I.image + 'アイコンの画像（任意）<input type="file" accept="image/*" data-mupload="avatar" hidden></label></div>' +
        '<label class="field"><span>名前 <em>必須・24字まで</em></span><input name="name" maxlength="24" required value="' + esc(m.name) + '" placeholder="旅人の名前"></label>' +
        '<label class="field"><span>ひとこと <em>任意・' + C.HEADLINE_LINES + '行・' + C.HEADLINE_MAX + '字まで</em></span><textarea name="headline" rows="3" maxlength="' + C.HEADLINE_MAX + '" placeholder="例：寄り道しながら、のんびり。">' + esc(m.headline) + '</textarea></label><div class="field"><span>Xでもつながれるように <em>任意</em></span>' + xField(m) + '</div>';
    } else if (st === 'likes') {
      var ch = likeChoices(m), o = m.oshi.concat(['', '', '']).slice(0, 3);
      h += '<h1 class="ttl">好きなもの</h1><p class="faint">全部書かなくて大丈夫です。あとから増やせます。</p>' +
        favPicker(m.oshi.filter(Boolean)) +
        '<p class="mini">原神で好きなこと（任意・' + C.PLAY_MAX + 'つまで）</p>' + multi('play', C.GAME_LIKES, C.playOf(m)) +
        '<p class="mini">ゲーム以外の好きなこと・趣味</p>' + multi('likes', ch, m.likes) +
        '<div class="row"><label class="field"><span>活動時間</span><input name="hours" maxlength="30" value="' + esc(m.hours) + '" placeholder="21:00–23:00"></label><label class="field"><span>遊ぶ環境</span><input name="platform" maxlength="30" value="' + esc(m.platform) + '" placeholder="PC・iOS"></label></div>' +
        '<label class="field"><span>自由に書く <em>任意・400字まで</em></span><textarea name="about" rows="3" maxlength="400" placeholder="好きなものへの思いなど、ひとことでも。">' + esc(m.about) + '</textarea></label>';
    } else if (st === 'welcome') {
      var w = m.welcome || {};
      h += '<h1 class="ttl">どんな関わり方が心地よいですか</h1><p class="faint">話しかける人の不安を減らすための表示です。選ばない項目は「歓迎」と表示しません。</p>' +
        C.WELCOME_EDIT_KEYS.map(function (k) { return '<div class="dz"><p class="mini">' + esc(C.WELCOME_OPTS[k].label) + '</p><div class="seg-chips">' + Object.keys(C.WELCOME_OPTS[k].opts).concat(['']).map(function (v) { return '<button type="button" class="chip" data-wel="' + k + '" data-v="' + v + '" aria-pressed="' + ((w[k] || '') === v) + '">' + (v ? esc(C.welcomeLabel(k, v)) : '選ばない') + '</button>'; }).join('') + '</div></div>'; }).join('') +
        '<label class="field"><span>ひとこと <em>任意</em></span><textarea name="note" rows="2" maxlength="' + C.WELCOME_NOTE_MAX + '" placeholder="例：人見知りなので、最初はゆっくりめだと安心します。">' + esc(m.welcomeNote || '') + '</textarea></label>' +
        '<div class="meaning small">' + '<div><span class="mi s">' + I.starF + '</span><b>あなたからのスター</b><span>「仲良くしたい」という気持ちとして相手に届きます</span></div></div>' +
        // 第35回：作品やリンクを見せたいだけの人は、交流の設定をあとにできる（未設定のまま。今日の星縁には載らない）
        '<button type="button" class="btn quiet block setup-skip" data-act="setup-skip"><b>あとで設定する</b><span>作品・リンクのページとして使う人も、ここは空のままで大丈夫です。今日の星縁には、あとで設定から載せられます。</span></button>';
    } else {
      h += '<h1 class="ttl">見た目を選んで公開</h1><p class="faint">あとから「編集」で、ブロックを足したり、細かく変えたりできます。</p><div class="theme-pick thm-row">' +
        Object.keys(C.DESIGN_OPTIONS.theme).map(function (k) { return themeThumb(m, k, C.pageTheme(m).theme, true); }).join('') + '</div>' +
        '<p class="mini">表紙</p><div class="seg-chips">' + Object.keys(C.DESIGN_OPTIONS.cover).map(function (k) { return '<button type="button" class="chip" data-act="design" data-k="cover" data-v="' + k + '" aria-pressed="' + (m.design.cover === k) + '">' + esc(C.DESIGN_OPTIONS.cover[k]) + '</button>'; }).join('') + '</div>' +
        '<p class="faint">画像がない間は、旅人カードを表紙にします。</p>';
    }
    h += '<div class="setup-nav">' + (i ? '<button type="button" class="btn line" data-act="setup-back">戻る</button>' : '<a class="btn line" href="#/me">あとで</a>') +
      '<button class="btn" type="submit">' + (i === C.SETUP_STEPS.length - 1 ? '公開する' : '次へ') + '</button></div>' +
      (i === C.SETUP_STEPS.length - 1 ? '<button type="button" class="btn quiet block" data-act="setup-later">公開せずに保存</button>' : '') + '</form></div>';
    return { title: 'プロフィールを作る', back: '#/me', body: h, accent: litAccent(m) };
  };
  function saveSetupStep(f) {
    var st = f.getAttribute('data-step'), r;
    if (st === 'basic') { var bx = xRead(f); if (!bx) return { ok: false, error: C.cleanX(f.elements.sns_x.value).error }; r = commit(function (s) { var a = C.setShared(s, s.me, s.me, { name: f.elements.name.value, headline: f.elements.headline.value }); return a.ok ? xApply(a.state, bx) : a; }); }
    else if (st === 'likes') {
      var likes = Array.prototype.map.call(f.querySelectorAll('[data-multi="likes"][aria-pressed="true"]'), function (b) { return b.getAttribute('data-v'); });
      var oshi = favRead(f);
      var play = Array.prototype.map.call(f.querySelectorAll('[data-multi="play"][aria-pressed="true"]'), function (b) { return b.getAttribute('data-v'); });
      // 好きなものの欄に出ていない選択（原神で好きなことなど）は消さない
      var shownL = Array.prototype.map.call(f.querySelectorAll('[data-multi="likes"]'), function (b) { return b.getAttribute('data-v'); });
      likes = likes.concat((me().likes || []).filter(function (l) { return shownL.indexOf(l) < 0; }));
      r = commit(function (s) { var a = C.setShared(s, s.me, s.me, { likes: likes, play: play, oshi: oshi, hours: f.elements.hours.value, platform: f.elements.platform.value }); return a.ok ? C.setProfile(a.state, s.me, s.me, { about: f.elements.about.value }, PROF.options) : a; });
    } else if (st === 'welcome') { UI.skipSocial = false; r = commit(function (s) { return C.setWelcome(s, s.me, s.me, readWel(f), f.elements.note.value); }); }
    else r = { ok: true };
    if (r.ok) track('setup_step', { mode: st });
    return r;
  }
  // 旅人カードと共通の情報（カードの画面から直す）
  var MBTI = ['INTJ', 'INTP', 'ENTJ', 'ENTP', 'INFJ', 'INFP', 'ENFJ', 'ENFP', 'ISTJ', 'ISFJ', 'ESTJ', 'ESFJ', 'ISTP', 'ISFP', 'ESTP', 'ESFP'];
  function sharedEditor() {
    var m = me(), minor = m.minor || C.ageMinor(m.age);
    var opt = function (list, v, none) { return '<option value="">' + (none || '未設定') + '</option>' + list.map(function (x) { return '<option' + (x === v ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join(''); };
    openSheet('<form id="sharedForm"><h2 class="sheet-t">' + I.card + 'プロフィールを編集</h2><p class="faint">プロフィールカード（旅人の記録）と私のページの両方に使われます。ここで直すと、両方に反映されます。</p>' +
      '<p class="mini sf-h">基本</p>' +
      '<label class="field"><span>名前</span><input name="name" maxlength="24" value="' + esc(m.name) + '"></label>' +
      '<label class="field"><span>ひとこと <em>' + C.HEADLINE_LINES + '行・' + C.HEADLINE_MAX + '字まで</em></span><textarea name="headline" rows="3" maxlength="' + C.HEADLINE_MAX + '" placeholder="例：気軽に一緒に旅を。&#10;タルタリヤ推し。">' + esc(m.headline) + '</textarea></label>' +
      '<div class="row"><label class="field"><span>年齢の表示</span><select name="age">' + opt(C.AGE_BANDS, m.age) + '</select></label><label class="field"><span>性別</span><select name="gender">' + opt(C.GENDERS, m.gender) + '</select></label></div>' +
      '<div class="row sf-pub"><label class="chk"><input type="checkbox" name="agePublic"' + (m.agePublic && !minor ? ' checked' : '') + (minor ? ' disabled' : '') + '> 年齢をページに出す</label><label class="chk"><input type="checkbox" name="genderPublic"' + (m.genderPublic ? ' checked' : '') + '> 性別をページに出す</label></div>' +
      (minor ? '<p class="faint">10代の方は、年齢をページに出せません。</p>' : '') +
      '<label class="field"><span>交流したい相手 <em>任意・選んだ時だけページに出ます</em></span><select name="genderPref"><option value="">指定しない</option>' + Object.keys(C.GENDER_PREFS).map(function (k) { return '<option value="' + k + '"' + (m.genderPref === k ? ' selected' : '') + '>' + esc(C.GENDER_PREFS[k]) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>MBTI <em>自己申告・任意</em></span><select name="mbti"><option value="">選ばない</option>' + MBTI.map(function (x) { return '<option' + (m.mbti === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label>' +
      '<p class="mini sf-h">原神での私</p>' +
      favPicker(m.oshi) +
      '<div class="field"><span>原神で好きなこと <em>任意・' + C.PLAY_MAX + 'つまで</em></span><div class="seg-chips" id="playPick">' + C.GAME_LIKES.map(function (l) { var on = C.playOf(m).indexOf(l) >= 0; return '<button type="button" class="chip" data-act="play-tap" data-v="' + esc(l) + '" aria-pressed="' + on + '">' + esc(l) + '</button>'; }).join('') + '</div></div>' +
      elementPicker(elementsOf(m)) +
      '<div class="row"><label class="field"><span>冒険ランク</span><input name="ar" inputmode="numeric" maxlength="2" value="' + esc(m.ar || '') + '" placeholder="1〜60"></label><label class="field"><span>活動時間</span><input name="hours" maxlength="30" value="' + esc(m.hours) + '" placeholder="21:00–24:00"></label></div>' +
      '<div class="row"><label class="field"><span>プレイ環境</span><input name="platform" maxlength="30" value="' + esc(m.platform) + '" placeholder="PC・iOS"></label><label class="field"><span>VC</span><input name="vc" maxlength="30" value="' + esc(m.vc) + '" placeholder="VC 可"></label></div>' +
      '<div class="field"><span>好きなもの</span><button type="button" class="lp-open" data-act="like-pick">' + lg('heart') + '<span><b>' + (m.likes.length ? m.likes.length + '個選択中' : 'タップで選ぶ') + '</b><span>' + esc(m.likes.slice(0, 4).join('・')) + '</span></span>' + I.chev + '</button></div>' +
      '<p class="mini sf-h">SNS・リンク</p><p class="faint">入れたものは、名前の欄のマークから開けます。空にすると外します。</p>' +
      SNS_FIELDS.map(function (r) { var v = r[0] === 'x' ? (snsOf(m, 'x') || '') : snsOf(m, r[0]); return '<label class="field sns-f"><span class="sns-k">' + linkIcon(r[0]) + esc(r[1]) + '</span><input name="sns_' + r[0] + '" maxlength="200" autocomplete="off" value="' + esc(v) + '" placeholder="' + esc(r[2]) + '"></label>'; }).join('') +
      '<p class="faint">MBTI は自己申告です。元素診断の結果とは別のものです。年齢・性別は「ページに出す」を選んだ時だけ公開されます。</p>' +
      '<div class="row sheet-actions"><button type="button" class="btn line" data-act="close-sheet">やめる</button><button class="btn" type="submit">保存する</button></div></form>');
  }
  var splitList = function (v) { return String(v || '').split(/[、,，\n]/).map(function (x) { return x.trim(); }).filter(Boolean); };
  function sampleNotice(p) { toast(p.name + 'さんは見本のため、X には移動しません。'); }

  // =====================================================================
  // 第1段階（第3回）：マイページ＝自分のプロフィールそのもの／私の記録／ワンタップの共有／スターに理由／相性から交流へ
  //   画面は「マイページ・私の記録・つながり」の3つだけ。カードを作ればページは自動でできている。
  // =====================================================================
  var ILINK = svg('<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>', 1.5);
  // 作ったばかりの人（デモ）はカード画像を同梱していないため、枠だけを出す（承認済みのカードは描き替えない）
  // 旅人カードとの同期（作ったばかりの人＝この端末で作ったカードを持つ人）。
  //   ページで直す → カードの入力（ed_traveler_card_v1）へ返す → カード作成画面が描き直し、縮小画像（ed_traveler_card_preview_v1）を置く → ここに出す
  var CARD_KEY = 'ed_traveler_card_v1', CARD_PREVIEW_KEY = 'ed_traveler_card_preview_v1';
  function cardTagList() { var all = []; ((TD && TD.TAG_GROUPS) || []).forEach(function (g) { g.tags.forEach(function (t) { all.push(t); }); }); return all; }
  function cardWriteBack() {
    var m = me(); if (!m || hasCard(m)) return;
    try {
      var base = travelerCardData() || PROF.newcomerCard || {};
      localStorage.setItem(CARD_KEY, JSON.stringify(C.profileToCard(m, base, cardTagList())));
    } catch (e) { /* 書けなくてもページは続ける */ }
  }
  function ownCardPreview(p) {
    if (!p || p.id !== S.me || hasCard(p)) return null;
    try { var pv = JSON.parse(localStorage.getItem(CARD_PREVIEW_KEY) || 'null'); if (!pv || !/^data:image\/jpeg;base64,/.test(pv.src || '')) return null; return { src: pv.src, fresh: localStorage.getItem(CARD_KEY) === pv.sig }; } catch (e) { return null; }
  }
  function ownCardHtml(p) {
    var pv = ownCardPreview(p); if (!pv) return cardPh(p);
    return '<figure class="cover-card"><img src="' + esc(pv.src) + '" alt="' + esc(p.name) + 'の旅人カード"></figure>' +
      (pv.fresh ? '' : '<p class="card-stale">' + I.info + '<span>カードの内容が変わりました。カード作成画面を開くと、新しい内容で描き直します。</span>' + makerLink('描き直す', 'btn line small') + '</p>');
  }
  // 実データ：保存したカード（サーバー）と、この端末で作ったカード（カード作成画面の縮小画像）。新しく作ったら「公開ページに使う」で保存する
  var CARD_UP_KEY = 'sc_card_uploaded_sig';
  function localCardPreview() {
    try { var pv = JSON.parse(localStorage.getItem(CARD_PREVIEW_KEY) || 'null'); if (!pv || !/^data:image\/jpeg;base64,/.test(pv.src || '')) return null; return pv; } catch (e) { return null; }
  }
  // カードの版：入力の内容＋診断・購入の段階（段階が上がった時も、描き直したカードへ差し替えられるように）
  function cardSig(pv) { return pv.sig + (pv.st ? '|' + pv.st : ''); }
  // カードの元素（自動の時は好きな元素の先頭。どちらも無ければ風＝カードの描き方と同じ）
  function cardElOf(pv) {
    try { var c = JSON.parse(pv.sig), k = c.accent && c.accent !== 'auto' ? c.accent : (c.favorites || [])[0] || 'anemo'; return C.ELEMENT_THEME[k] ? k : ''; } catch (e) { return ''; }
  }
  function cardBody(pv) { var b = { kind: 'card', data: pv.src }, k = cardElOf(pv); if (k) b.element = k; try { b.names = (JSON.parse(pv.sig).oshi || []).filter(function (n) { return typeof n === 'string' && n; }).map(function (n) { return n.slice(0, 40); }).slice(0, 8); } catch (e) { /* 名前が読めないカードは、名前なしで保存 */ } return b; }
  // 以前に保存したカードで、ページの元素カラーだけ古いままのもの：この端末から保存した本人のカードなら、色だけを合わせる（1回）
  function syncCardElement() {
    var m = me(), pv = LIVE.on && m && m.cardImage ? localCardPreview() : null, up = '', k; if (!pv || UI.cardElSync) return;
    try { up = localStorage.getItem(CARD_UP_KEY) || ''; } catch (e) { up = ''; }
    if (up !== pv.sig && up !== cardSig(pv)) return;
    try { if (JSON.parse(pv.sig).name !== m.name) return; } catch (e) { return; }
    k = cardElOf(pv); if (!k || k === m.cardElement) return;
    UI.cardElSync = true;
    commit(function (s) { return C.setShared(s, s.me, s.me, { cardElement: k }); });
  }
  function liveOwnCardHtml(p) {
    var pv = localCardPreview(), up = ''; try { up = localStorage.getItem(CARD_UP_KEY) || ''; } catch (e) { up = ''; }
    var src = p.cardImage || (pv ? pv.src : '');
    var h = src ? '<figure class="cover-card"><img src="' + esc(src) + '" alt="' + esc(p.name) + 'の旅人カード"></figure>' : cardPh(p);
    if (pv && cardSig(pv) !== up) h += '<p class="card-stale">' + I.info + '<span>' + (p.cardImage ? 'カード作成画面で作り直したカードがあります。' : 'この端末で作ったカードを、公開ページと X のプレビューに使えます。') + '画像はサーバーに保存されます。</span><button class="btn line small" data-act="live-card-up">' + (p.cardImage ? '差し替える' : 'このカードを使う') + '</button></p>';
    return h;
  }
  function liveCardUp(el) {
    var pv = localCardPreview(); if (!pv) { toast('カードが見つかりませんでした。カード作成画面で作り直してください。'); return; }
    if (el) el.disabled = true;
    liveApi('media-put', cardBody(pv)).then(function (x) {
      if (!x.j || !x.j.ok) { if (el) el.disabled = false; toast(errText(x.j && x.j.error) + '（カードは保存されていません）'); return; }
      try { localStorage.setItem(CARD_UP_KEY, cardSig(pv)); } catch (e) { /* 次に開いた時も案内が出るだけ */ }
      toast('カードを保存しました。公開ページと X のプレビューに使われます。');
      return liveLoad().then(function () { rerenderKeep(); });
    }).catch(function () { if (el) el.disabled = false; toast('通信できませんでした。'); });
  }
  // ---------- カードをシェア（12/23 決定版） ----------
  //   ・投稿は本人が X で確定する。画像は本人が添付する（添付されること・投稿されたことは、こちらでは分からない）
  //   ・本文の推しは、共有するカードに載っている名前だけ。公開していない人は URL の行を入れない
  //   ・本文・URL・名前は計測に送らない
  var CS = null;   // 開いている共有：{ blob, err, saved, up }
  function upSig() { try { return localStorage.getItem(CARD_UP_KEY) || ''; } catch (e) { return ''; } }
  // 共有するカード：この端末で作り直したものがあればそれ、無ければ保存済みの画像
  function cardForShare(m) {
    if (!m) return null;
    if (!LIVE.on) return hasCard(m) ? { src: cardSrc(m), names: m.oshi || [] } : null;
    var pv = localCardPreview(), c = null; if (pv) try { c = JSON.parse(pv.sig); } catch (e) { c = null; }
    if (c && (!m.cardImage || c.name === m.name)) return { src: pv.src, names: c.oshi || [], fresh: cardSig(pv) !== upSig() };
    if (!m.cardImage) return null;
    return { src: m.cardImage, names: m.cardOshi || [] };   // カードに載っている名前だけ。分からない古いカードは「推し」の行を出さない
  }
  function shareTextX(m) {
    var c = cardForShare(m), n = ((c && c.names) || []).filter(Boolean).slice(0, 3), t = ['原神のプロフィールカードを作りました！', ''];
    if (n.length) t.push('推しは' + n.join('、') + 'です。');
    t.push('気軽に仲良くしてください！', '');
    if (m.published && urlId(m)) t.push('私のプロフィールはこちら', publicUrl(m), '');
    return t.concat('#原神自己紹介カード', '#原神好きと繋がりたい', '#スターコネクト').join('\n');
  }
  function imgBlob(src, cors) {
    return new Promise(function (ok, ng) {
      var im = new Image(); if (cors) im.crossOrigin = 'anonymous';
      im.onerror = function () { ng(new Error('image')); };
      im.onload = function () {
        try { var c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); c.toBlob(function (b) { if (b && b.size) ok(b); else ng(new Error('image')); }, 'image/png'); } catch (e) { ng(e); }
      };
      im.src = src;
    });
  }
  function cardFile(m) {
    var c = cardForShare(m); if (!c) return Promise.reject(new Error('no card'));
    var d = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(c.src);
    if (d) { try { var b = atob(d[2]), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return Promise.resolve(new Blob([u], { type: d[1] })); } catch (e) { return Promise.reject(e); } }
    // 保存済みの画像：読み込むだけ（こちらから値は送らない）。別の置き場所から読めない時は、公開ページのカード画像で作る
    return imgBlob(c.src, true).catch(function (e) { if (!m.published || !m.cardImage) throw e; return imgBlob('/t/' + urlId(m) + '/card', false); });
  }
  function cardName(b) { return 'starconnect-card.' + ({ 'image/png': 'png', 'image/webp': 'webp' }[b.type] || 'jpg'); }
  function downloadCard(b) {
    var a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = cardName(b);
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 30000);
  }
  function cardShare() {
    var m = me(), c = cardForShare(m);
    if (!c) { openSheet('<div class="share-menu"><h2 class="sheet-t">カードをシェア</h2><p class="muted">プロフィールカードがまだありません。</p>' + makerLink('カードを作る', 'btn block') + '<button class="btn quiet block" data-act="close-sheet">閉じる</button></div>'); return; }
    track('share_open', { source: 'card' });
    var base = shareTextX(m); if (!UI.csText || UI.csText.base !== base) UI.csText = { base: base, text: base };   // 閉じても、書き換えた文は残す
    CS = { m: m.id };
    openSheet('<div class="cs-sheet"><div class="cs-hd"><h2 class="sheet-t">カードをシェア</h2><button class="cs-close" data-act="close-sheet">閉じる</button></div>' +
      '<img class="cs-img" src="' + esc(c.src) + '" alt="' + esc(m.name) + 'のプロフィールカード">' +
      '<label class="cs-lb" for="csPost">投稿文を編集</label><textarea id="csPost" rows="11">' + esc(UI.csText.text) + '</textarea>' +
      (m.published ? '' : '<p class="cs-note">ページを公開するとリンクを共有できます。<button class="cs-cp" data-act="publish-now"><span>公開の確認へ</span></button></p>') +
      '<div id="csAct" aria-live="polite"></div></div>');
    csFit(); csPrepare();
  }
  function csFit() { var t = document.getElementById('csPost'); if (t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 4 + 'px'; } }   // 投稿文の全体が見える高さにする
  function csAlive() { return CS && document.getElementById('csAct'); }
  function csPaint() {
    var h = csAlive(); if (!h) return;
    var can = false; try { can = !!(CS.blob && navigator.canShare && window.File && navigator.canShare({ files: [new File([CS.blob], cardName(CS.blob), { type: CS.blob.type })] })); } catch (e) { can = false; }
    var cp = '<button class="btn quiet block cs-t" data-act="cs-text">投稿文をコピー</button>';
    h.innerHTML = '<div class="cs-acts">' + (CS.err
      ? '<p class="cs-note err">カードの画像を用意できませんでした。投稿文は残っています。</p><button class="btn block" data-act="cs-retry">再試行</button><button class="btn line block" data-act="cs-save">画像だけを保存</button>' + cp
      : CS.saved
        ? '<p class="cs-note">画像のダウンロードを始めました。Xの投稿画面で、保存した画像を添付してください。</p><button class="btn block" data-act="cs-open">Xを開く' + IOUT + '</button><button class="btn line block" data-act="cs-save">画像をもう一度保存</button>' + cp
        : '<p class="cs-note">保存したカード画像をXで添付してください。</p><button class="btn block" data-act="cs-go"' + (CS.blob ? '' : ' disabled') + '>' + (CS.blob ? '画像を保存してXを開く' + IOUT : '画像を用意しています…') + '</button>' + cp) +
      (can ? '<button class="btn quiet block cs-t" data-act="cs-native">ほかのアプリで共有</button>' : '') +
      (CS.up === 'err' ? '<p class="cs-note err">公開ページのカードを更新できませんでした。<button class="cs-cp" data-act="cs-up"><span>もう一度更新</span></button></p>' : '') + '</div>';
  }
  function csPrepare() {
    var my = CS; if (!my) return; my.err = false; my.blob = null; csPaint();
    cardFile(me()).then(function (b) { my.blob = b; }, function () { my.err = true; }).then(function () { if (CS === my) csPaint(); });
  }
  function csText() { var t = document.getElementById('csPost'); return t ? t.value : (UI.csText || {}).text || ''; }
  // 外の画面を開く。開けなかった時は「Xを開く」が残る（画像は保存し直さない）
  function csOpenX() {
    if (window.EdShare && !window.EdShare.isProd()) { window.EdShare.open(csText()); return; }   // テスト環境：X へ送らない
    var w = window.open('https://x.com/intent/post?text=' + encodeURIComponent(csText()), '_blank');
    if (w) { try { w.opener = null; } catch (e) { /* 続ける */ } track('card_shared', { source: 'x' }); } else toast('Xを開けませんでした。「Xを開く」を押してください');
  }
  function csGo() {
    if (!CS || !CS.blob || CS.saved) return;   // 二重に保存しない
    CS.saved = true; downloadCard(CS.blob); csOpenX(); csPaint(); csUpload();
  }
  function csSave() {
    var my = CS; if (!my) return;
    (my.blob ? Promise.resolve(my.blob) : cardFile(me())).then(function (b) { my.blob = b; downloadCard(b); toast('画像のダウンロードを始めました'); }).catch(function () { toast('画像を用意できませんでした'); });
  }
  function csNative() {
    if (!CS || !CS.blob) return;
    try { navigator.share({ files: [new File([CS.blob], cardName(CS.blob), { type: CS.blob.type })], text: csText() }).catch(function (e) { if (!e || e.name !== 'AbortError') toast('共有できませんでした。画像を保存してお使いください'); }); } catch (e) { toast('共有できませんでした。画像を保存してお使いください'); }
    csUpload();
  }
  // 公開している人：作り直したカードを公開ページにも保存する（URL のプレビューの画像と揃える）
  function csUpload() {
    var m = me(), pv = localCardPreview(), c = cardForShare(m), my = CS;
    if (!LIVE.on || !m.published || !pv || !c || !c.fresh || UI.xBusy) return;
    UI.xBusy = true; if (my) my.up = '';
    liveApi('media-put', cardBody(pv)).then(function (x) {
      if (!(x.j && x.j.ok)) throw new Error('up');
      try { localStorage.setItem(CARD_UP_KEY, cardSig(pv)); } catch (e) { /* 次も保存し直すだけ */ }
      UI.xBusy = false; return liveLoad().then(function () { rerenderKeep(); }, function () { /* 次に開いた時に読み直す */ });
    }).catch(function () { UI.xBusy = false; if (my) my.up = 'err'; if (CS === my) csPaint(); });
  }
  document.addEventListener('input', function (e) { if (e.target && e.target.id === 'csPost' && UI.csText) { UI.csText.text = e.target.value; csFit(); } });
  // カード作成画面の「X でシェア」から来た時：カードを保存して、共有の画面を開く（投稿は本人がボタンを押して行う）
  var SHARE_X_KEY = 'ed_traveler_share_x_v1';
  function takeShareRequest() {
    var t = ''; try { t = localStorage.getItem(SHARE_X_KEY) || ''; localStorage.removeItem(SHARE_X_KEY); } catch (e) { t = ''; }
    if (!t || !LIVE.on || !me()) return;
    var pv = localCardPreview(), up = ''; try { up = localStorage.getItem(CARD_UP_KEY) || ''; } catch (e) { up = ''; }
    var open = function () { if (route().name !== 'me') go('#/me'); setTimeout(cardShare, 60); };
    if (!pv || cardSig(pv) === up || !me().published) { open(); return; }
    liveApi('media-put', cardBody(pv)).then(function (x) {
      if (x.j && x.j.ok) { try { localStorage.setItem(CARD_UP_KEY, cardSig(pv)); } catch (e) { /* 続ける */ } toast('カードを保存しました。X のプレビューに使われます'); }
      return liveLoad();
    }).catch(function () { /* 共有の画面は出す */ }).then(function () { rerenderKeep(); open(); });
  }
  function hasCard(p) { if (LIVE.on) return !!p.cardImage; return !(PROF.newcomers || []).some(function (n) { return n.id === p.id; }); }
  function cardPh(p) { return '<div class="card-ph"' + pac(p) + '>' + I.card + '<b>プロフィールカード</b><span>' + (LIVE.on ? 'カードはまだありません。カードの作成画面で作れます。' : '作ったカードの画像がここに入ります（デモでは画像を同梱していません）') + '</span></div>'; }
  var WEL_SHORT = { dm: 'DM歓迎', tame: 'タメ口OK', follow: '無言フォロー歓迎', multi: 'マルチ歓迎', vc: 'VC歓迎' };
  var WEL_OSHI = { same: '同担歓迎', other: '他担歓迎' };
  var TIER_STATUS = { diagnosed: '診断済み', analyzed: '解析解放済み', complete: '完全解析解放済み' };
  var TIER_NEXT = { diagnosed: '解析すると、証が覚醒します', analyzed: '完全解析で、証が完成します', complete: 'この証は完成しています' };
  function ownProfile(m) {
    var p = C.publicProfile(S, m.id, m.id, UI.previewAs || undefined);
    if (p) return p;
    var tmp = Object.assign({}, S, { people: Object.assign({}, S.people) }); tmp.people[m.id] = Object.assign({}, m, { published: true });
    return C.publicProfile(tmp, m.id, m.id, UI.previewAs || undefined);
  }
  // カードを作った人は、初めてマイページを開いた時にカードの内容でページができている（まだ公開しない）
  function autoImportCard() {
    var m = me();
    if (m.setupDone || UI.autoImp === S.me) return;
    UI.autoImp = S.me;
    var card = travelerCardData(); if (!card) return;
    var patch = C.cardToProfile(card);
    Object.keys(patch).forEach(function (k) { var cur = m[k]; if (Array.isArray(cur) ? cur.length : cur) delete patch[k]; });
    if (!Object.keys(patch).length || (!patch.name && !m.name)) return;
    var r = commit(function (s) { return C.setShared(s, s.me, s.me, patch); });
    if (r.ok) { takeCardAvatar(); UI.autoImpNow = true; track('card_imported', { source: 'auto' }); }
  }
  // 第31回：カード作成画面で本人が「プロフィール画像にも使う」を選んだ時だけ、渡された画像をアイコンにする（受け取ったらすぐ消す。設定済みのアイコンは変えない）
  function takeCardAvatar() {
    var KEY = 'ed_traveler_card_avatar_v1', v = null;
    try { v = JSON.parse(localStorage.getItem(KEY) || 'null'); localStorage.removeItem(KEY); } catch (e) { return; }
    if (!v || typeof v.src !== 'string' || !/^data:image\/jpeg;base64,/.test(v.src) || Date.now() - (+v.at || 0) > 30 * 60 * 1000 || me().avatar) return;
    commit(function (s) { return C.addMedia(s, s.me, s.me, v.src, 'avatar'); });
  }
  // 第31回：カードから来た人は、もうページができている。上には小さく「公開する」だけ（好きなもの・付き合い方は下の「育てる」案内から、選んだ時だけ）
  function publishPanel(m) {
    return '<div class="pub-panel slim"' + pac(m) + '><p class="mini">' + I.spark + (UI.autoImpNow ? '旅人カードから、あなたのページを作りました' : 'あなたのページができています') + '</p>' +
      '<p class="faint">カードに入れた名前・ひとこと・好きなキャラ・冒険ランク・活動時間などを使っています。自己紹介や付き合い方は、あなたが選ぶまで空のまま。年代・性別はページに出していません。</p>' +
      '<button class="btn block" data-act="publish-now">' + I.globe + '確認して公開する</button></div>';
  }

  function meProfile() {
    autoImportCard(); syncCardElement();
    var m = me(), p = ownProfile(m), edit = UI.edit && !UI.previewAs;
    var h = (!m.published && !UI.previewAs && !edit ? publishPanel(m) : '') + renderProfile(p, { own: true, edit: edit, home: true });
    if (!UI.previewAs && !edit) h += '<div class="own-foot"><a href="#/settings">' + I.gear + '公開の設定</a><a href="#/connect">' + I.users + 'つながり</a><a href="#/archive">' + I.book + '私の記録</a></div>' + (LIVE.on ? '' : '<p class="faint center own-note">記録・購入状態・届いたリアクションは見本データです。</p>');
    return { title: '', body: '<div class="mine-wrap">' + h + '</div>', accent: litAccent(m) };
  }
  // 追補v2 §2：初回の公開確認。項目ごとのチェックリストは置かず、実際の公開プレビュー・既定の状態の説明・公開／今は公開しない・設定への入口だけ。
  //   押すまでは下書きのまま（外へは出さない）。新しいページの既定は「紹介・おすすめ ON／相性解析の受付 ON／私らしさ ON」
  function publishItems(m) {
    var p = ownProfile(m) || {}, out = [];
    if (m.name) out.push('名前');
    if (m.avatar || m.banner) out.push('画像');
    if (m.headline) out.push('ひとこと');
    if ((m.links || []).some(function (l) { return l.kind !== 'x' || (C.xScope(m) !== 'hidden' && C.xScope(m) !== 'private'); }) || (m.sns && Object.keys(m.sns).some(function (k) { return m.sns[k]; })) ) out.push('SNS');
    if (m.about) out.push('私について');
    if ((m.ptags || []).length) out.push('人柄');
    if (m.values && Object.keys(m.values).some(function (k) { return m.values[k] && String(m.values[k]).length; })) out.push('価値観');
    if ((m.games || []).length) out.push('好きなゲーム');
    if ((m.oshi || []).length || m.ar || m.hours || m.platform || (m.battle || []).length) out.push('私の旅');
    if ((m.parties || []).length) out.push('編成');
    if (!C.interactionIsEmpty(C.interactionGroups(p))) out.push('交流情報');
    if (p.diagnosis) out.push('私らしさ');
    return out;
  }
  function publishConfirm() {
    var m = me(), A = LIVE.account || {}, fresh = !m.published && !m.joinedAt, items = publishItems(m);
    var listedOn = fresh ? true : !!m.listed, pairOn = LIVE.on ? A.pairVisibility !== 'private' : !C.pairOptedOut(S, S.me), dg = m.diagnosis && m.diagnosis.consented && m.diagnosis.label;
    var row = function (t, on, note) { return '<div class="pc-row"><span>' + esc(t) + (note ? '<small>' + esc(note) + '</small>' : '') + '</span><b>' + (on ? 'ON' : 'OFF') + '</b></div>'; };
    openSheet('<div class="pub-confirm"><p class="kicker">公開確認</p><h2 class="sheet-t">ページを公開する</h2><p class="faint">登録したプロフィールは、公開すると誰でも見られます。</p>' +
      '<div class="pc-me">' + av(m, 'md') + '<div><b>' + esc(m.name) + '</b>' + (m.headline ? '<span>' + esc(m.headline) + '</span>' : '') + '</div></div>' +
      '<form id="pubXForm" class="pc-box xf-box"><p class="mini"><b>Xでもつながれるように</b>　任意</p><p class="faint">あなたのページや紹介欄から、旅人が直接あなたのXを開けるようになります。</p>' + xField(m) + '<button type="button" class="btn line block" data-act="x-clear" hidden>Xを外して続ける</button></form>' +
      '<div class="pc-box"><p class="mini">公開する内容</p><p>' + (items.length ? esc(items.join('・')) : '名前') + '</p><button class="btn line block" data-act="preview-public">' + I.eye + '公開ページを確認</button></div>' +
      '<div class="pc-box"><p class="mini">つながりの設定</p>' + row('紹介・おすすめへの掲載', listedOn) + row('相性解析の受付', pairOn, '受付できる条件を満たした場合のみ') + (LIVE.on && A.reportMine && A.reportMine !== 'minor' ? row('解析レポートの販売', A.reportMine === 'on', '会員があなたの解析レポート（文章だけ）を購入できます') : '') + row('私らしさ', !!dg, dg ? '証と5つの傾向をいつも表示します' : '診断すると表示されます') +
      '<p class="faint">あとから設定で変更できます。反応した人の表示名は公開されます。</p></div>' +
      '<p class="pc-private">公開対象として登録していない情報、診断の生回答・購入レポート・閲覧数は公開されません。</p>' +
      '<a class="pc-set" href="#/settings" data-act="close-sheet-go">公開設定を変更する ›</a>' +
      '<button class="btn block" data-act="publish-go">' + I.globe + 'この内容で公開する</button><button class="btn quiet block" data-act="close-sheet">今は公開しない</button></div>');
  }
  // 共有はワンタップのメニュー（専用の画面へ移らない）
  function shareMenu() {
    var m = me();
    track('share_open', { source: route().name });
    if (!m.published) {
      openSheet('<div class="share-menu"><h2 class="sheet-t">共有</h2><p class="muted">まだ公開していません。公開すると、URL とカード画像で共有できます。</p><button class="btn block" data-act="publish-now">' + I.globe + '確認して公開する</button><button class="btn line block" data-act="png">' + I.download + 'カードの画像だけ保存する</button><button class="btn quiet block" data-act="close-sheet">閉じる</button></div>');
      return;
    }
    openSheet('<div class="share-menu"><div class="sm-head">' + (hasCard(m) ? '<img src="' + esc(cardSrc(m)) + '" alt="">' : '<span class="sm-ph">' + I.card + '</span>') + '<div><b>' + esc(m.name) + 'のページ</b><span>' + esc(publicHost(m)) + '</span></div></div>' +
      '<div class="sm-grid"><button data-act="share-x">' + IX + '<b>でカードをシェア</b></button><button data-act="copy">' + ILINK + '<b>URL をコピー</b></button>' +
      '<button data-act="png">' + I.download + '<b>画像を保存</b></button><button data-act="preview-public">' + I.eye + '<b>見え方を確認</b></button>' +
      (!STANDALONE && m.slug ? '<a href="/t/' + esc(urlId(m)) + '" target="_blank" rel="noopener">' + I.globe + '<b>共有ページを開く</b></a>' : '') + (navigator.share ? '<button data-act="share-native">' + I.share + '<b>ほかのアプリで共有</b></button>' : '') + '</div>' +
      '<p class="faint">' + (hasCard(m) ? 'URL だけでも、保存したプロフィールカードの画像付きで表示されます。' : 'プロフィールカードを保存すると、URL にカードの画像が付きます。今は共通の画像で表示されます。') + '</p><button class="btn quiet block" data-act="close-sheet">閉じる</button></div>');
  }
  // 名前・ひとことのすぐ下：訪れた人がまず目にする交流の入口
  function reactStrip(p, preview) {
    if (!F('reactions') || F('interaction')) return '';
    var g = guest(), hs = !g && heartSent(p.id), ss = !g && starSent(S.me, p.id), rs = !g && starSent(p.id, S.me), mutual = !g && C.isMutual(S, S.me, p.id), xh = xHandle(p);
    var act = function (a) { return preview ? 'preview-noop' : a; };
    var h = '<div class="rx-mini">' +
      '<button class="rxm heart' + (hs ? ' on' : '') + '" data-act="' + act('heart') + '" data-to="' + esc(p.id) + '" aria-pressed="' + hs + '">' + (hs ? I.heartF : I.heart) + '<span>共感した</span></button>' +
      '<button class="rxm star' + (ss ? ' on' : '') + '" data-act="' + act('star') + '" data-to="' + esc(p.id) + '" aria-pressed="' + ss + '">' + (ss ? I.starF : I.star) + '<span>' + (rs && !ss ? 'スターを返す' : '仲良くしたい') + '</span></button>' +
      (preview ? (xh ? '<button class="rxm x" data-act="preview-noop">' + IX + '<span>を開く</span>' + IOUT + '</button>' : '') : xTo(p, p.id, 'profile', 'rxm x', IX + '<span>を開く</span>' + IOUT)) + '</div>';
    var note = mutual ? '旅の仲間です。お互いに「仲良くしたい」を送り合っています。' : rs && !ss ? p.name + 'さんから「仲良くしたい」が届いています。' : ss ? '「仲良くしたい」を送りました。' : '';
    return h + (note ? '<p class="rx-note' + (mutual ? ' mutual' : '') + '">' + esc(note) + '</p>' : '') + (mutual && !preview ? mateNext(p, xh) : '');
  }
  // v6.2 D：旅の仲間になった後は、公開済みの共通点1つと、相手が許可した連絡手段だけ（DM 不可・お休み中は尊重。有料の案内は挟まない）
  function mateNext(p, xh) {
    var cp = C.commonFor(S, S.me, p.id), first = cp && cp.chips && cp.chips[0];
    var dm = (p.welcome || {}).dm, rest = p.mood && p.mood.key === 'rest';
    var line = first ? 'ふたりとも「' + first + '」が共通です。' : '';
    var go = xh && !rest && dm !== 'no' ? xTo(p, p.id, 'profile', 'btn line small', IX + 'を開く' + IOUT) :
      '<a class="btn line small" href="#pf-journey" data-act="jump" data-to="pf-journey">' + esc(p.name) + 'さんの私の旅を見る</a>';
    return '<div class="mate-next">' + (line ? '<p>' + esc(line) + '</p>' : '') + (rest ? '<p class="faint">いまは交流をお休み中です。</p>' : '') + go + '</div>';
  }
  // スターに添える理由（任意・定型文だけ）
  // v6.2：名前の公開の選択（初期は未選択）
  // 追補v2 §2：反応した人の表示名は公開ページで誰でも見られる。送る前に必ず一度その案内を見せる（旧版の「名前を出さない」確認済みの印は使わない）
  var RX_PUBLIC_NOTE = '送ると、相手の公開ページの一覧にあなたの表示名が出ます（誰でも見られます）。';
  function heartOk() { try { return localStorage.getItem('sc_heart_ok_v2') === '1'; } catch (e) { return false; } }
  function heartSheet(to) {
    var p = person(to);
    openSheet('<div class="star-sheet"><p class="kicker">' + I.heart + ' 共感</p><h2 class="sheet-t">' + esc(p.name) + 'さんに共感を送る</h2>' +
      '<p>相手にはあなたの名前が届きます。</p><p class="rx-pubnote">' + esc(RX_PUBLIC_NOTE) + '</p>' +
      '<button class="btn block" data-act="heart-go" data-to="' + esc(to) + '">' + I.heart + '共感を送る</button><button class="btn quiet block" data-act="close-sheet">やめる</button>' +
      '<p class="faint">この案内は、次から省略します。</p></div>');
  }
  function starSheet(to, suggest) {
    var p = person(to), left = (S.starDailyLimit || 3) - C.starsSentToday(S, S.me, sendDay());
    if (suggest && !C.STAR_REASONS[suggest]) suggest = '';
    var opts = Object.keys(C.STAR_REASONS).map(function (k) { return [k, C.STAR_REASONS[k]]; }).concat([['', '理由を添えない']]);
    openSheet('<div class="star-sheet"><p class="kicker">' + I.starF + ' 仲良くしたい</p><h2 class="sheet-t">' + esc(p.name) + 'さんにスターを送る</h2>' +
      '<p class="mini">仲良くなりたい理由を添える（任意）</p><div class="reasons">' + opts.map(function (o) {
        return '<button type="button" class="reason" data-act="star-reason" data-r="' + o[0] + '" aria-pressed="' + ((suggest || '') === o[0]) + '">' + esc(o[1]) + '</button>';
      }).join('') + '</div>' +
      '<div class="rs-prev"><span class="mini">相手への表示</span><p>仲良くしたい、とスターが届きました。<b id="rsPrev">' + (suggest ? '「' + esc(C.STAR_REASONS[suggest]) + '」' : '') + '</b></p></div>' +
      '<p class="faint pair-note">お互いにスターを送り合うと「旅の仲間」になります。</p>' +
      '<p class="faint">相手にはあなたの名前が届きます。</p><p class="rx-pubnote">' + esc(RX_PUBLIC_NOTE) + 'お互いにスターを送ると、二人のページの「旅の仲間」にも名前が出ます。</p>' +
      '<button class="btn block" data-act="star-send" data-to="' + esc(to) + '">' + I.star + 'スターを送る</button>' +
      '<p class="faint">「仲良くしたい」は1日 ' + (S.starDailyLimit || 3) + ' 人まで（今日はあと ' + Math.max(0, left) + ' 人）。自由なメッセージは送れません。</p><button class="btn quiet block" data-act="close-sheet">やめる</button></div>');
  }
  function doStar(to, reason, source, opts) {
    var op = opId(), r = commit(function (s) { return C.sendStar(s, s.me, to, op, undefined, reason || undefined, opts || {}); });
    closeSheet(true); if (cxOn()) cxPopState();
    if (r.ok) rxDrop(to);
    if (!r.ok || r.duplicate) toast(r.ok ? '送り済みです' : errText(r.error));
    else whenSent(function () {
      track('star_sent', { source: source || route().name, kind: r.reply ? 'reply' : reason ? 'reason_' + reason : 'new' });
      if (r.mutual) { track('companion_made', {}); becameFriends(to); return; }
      toast(r.reply ? 'スターを返しました' : F('interaction') ? 'スターを送りました' : '「仲良くしたい」を伝えました（今日はあと ' + r.left + ' 人）');
    });
    rerenderKeep();
  }
  // 私の記録：診断・証・レポートを1か所に。証は購入状態から自動で段階が決まり、本人はページに飾るかだけ選ぶ
  function bestProof(list, kind) {
    return list.filter(function (x) { return x.kind === kind; }).sort(function (a, b) { return C.PROOF_TIERS.indexOf(b.tier) - C.PROOF_TIERS.indexOf(a.tier); })[0];
  }
  // 第12回：初期参加の記念の証（自作の図形。診断の証・購入とは別）
  var MEM_EMB = '<span class="mem-emb">' + svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="6.2" stroke-dasharray="1.2 2.2"/><path d="M12 7.2l1.3 3.1 3.3.2-2.6 2.1.9 3.2L12 14l-2.9 1.8.9-3.2-2.6-2.1 3.3-.2z"/>', 1.2) + '</span>';
  function memorialSheet() {
    var mem = C.memorialFor(S, S.me, S.me); if (!mem) return;
    openSheet('<div class="center">' + MEM_EMB.replace('mem-emb', 'mem-emb lg') + '<h2 class="sheet-t">' + esc(mem.label) + '</h2><p>星縁を公開した日：' + esc(dateJa(mem.day)) + '</p><p class="faint">星縁の公開開始から' + C.MEMORIAL_DAYS + '日間（' + esc(dateJa(C.LAUNCH_DATE)) + '〜' + esc(dateJa(C.EARLY_UNTIL)) + '）に、初めてページを公開した人へ贈る記念の証です。1人1回。診断の証や購入とは関係ありません。期間と名前は仮です。</p></div><button class="btn line block" data-act="close-sheet">閉じる</button>');
  }
  V.archive = function () {
    if (LIVE.on) { location.assign('/mypage'); return null; }
    if (guest()) return { title: '', body: '<div class="page archive2"><p class="kicker">MY ARCHIVE</p><h1 class="ttl">私の記録</h1><p class="muted">元素診断・邪眼診断の結果と、解析で覚醒していく証が、ここに集まります。</p>' +
      '<div class="ak locked"><span class="ak-emb"><img class="lockimg" src="' + esc(emblemSrc('element', '風', false)) + '" alt=""></span><div class="t"><span class="en">ELEMENT</span><b>元素診断</b><span class="st">診断すると、最初の証が届きます</span></div></div>' +
      (STANDALONE ? '<button class="btn block" data-act="rediag">元素診断を受ける（無料）</button>' : '<a class="btn block" href="/">元素診断を受ける（無料）</a>') + '<a class="btn line block" href="#/login">ログインして記録を見る</a></div>' };
    var m = me(), recs = recordsOf(m.id), list = C.proofsFor(S, m.id, m.id, recs);
    if (!render.keep) track('archive_view', { mode: list.length ? 'has' : 'empty' });
    var h = '<div class="page archive2"' + pac(m) + '><p class="kicker">MY ARCHIVE</p><h1 class="ttl">私の記録</h1><p class="muted">これまでに見つめてきた、あなた自身。</p>';
    h += sharedArchiveBlock();
    ['element', 'jagan'].forEach(function (kind) {
      var K = PROOF_KIND[kind], pf = bestProof(list, kind), en = kind === 'jagan' ? 'JAGAN' : 'ELEMENT';
      if (!pf) {
        h += '<div class="ak locked"><span class="ak-emb"><img class="lockimg" src="' + esc(emblemSrc(kind, m.element || '風', false)) + '" alt="未解放の' + esc(K.ja) + '"></span><div class="t"><span class="en">' + en + '</span><b>' + K.diag + '</b><span class="st">未診断・診断すると証が届きます</span></div>' +
          '<div class="ak-acts"><button class="btn small" data-act="proof-go" data-step="diagnose" data-kind="' + kind + '">' + K.diag + 'を受ける（無料）</button></div></div>';
        return;
      }
      var next = C.proofNextStep(pf, recs);
      h += '<div class="ak t-' + pf.tier + '" style="--c:' + elColor(pf.element) + '"><button class="ak-emb" data-act="proof" data-owner="' + esc(m.id) + '" data-rec="' + esc(pf.record) + '" aria-label="' + esc(K.ja) + 'の詳細">' + proofEmb(pf, 'lg') + '</button>' +
        '<div class="t"><span class="en">' + en + '</span><b>' + K.diag + '</b><span class="type">' + esc(pf.label) + '</span><span class="st">' + TIER_STATUS[pf.tier] + '</span><span class="nx">' + TIER_NEXT[pf.tier] + '</span></div>' +
        '<div class="ak-acts">' + (pf.tier !== 'diagnosed' ? '<button class="more" data-act="rec-report" data-kind="' + kind + '">レポートを読む' + I.chev + '</button>' : '') +
        (next.step === 'analyze' || next.step === 'complete' ? '<a class="btn small buy-cta" data-buy="' + (next.step === 'analyze' ? 'self_insight' : 'self_complete') + '" data-from="archive" href="' + esc(buyHash(next.step === 'analyze' ? 'self_insight' : 'self_complete', { record: pf.record }, 'archive')) + '">' + (next.step === 'analyze' ? '証を覚醒させる' : '証を完成させる') + '（税込' + yen(offerOf(next.step === 'analyze' ? 'self_insight' : 'self_complete', { record: pf.record }).priceJPY) + '）</a>' : '') +
        (LIVE.on ? '' : '<button class="pub-tg" data-act="proof-pub" data-rec="' + esc(pf.record) + '" aria-pressed="' + !!pf.public + '"><i></i>ページに飾る</button>') + '</div></div>';   // 追補v2 §3：LIVE では私の記録に飾る切り替えを置かない（設定に集約）
    });
    var mem = C.memorialFor(S, m.id, m.id);
    h += '<div class="sec-label"><span class="en">COLLECTION</span><span class="ja">証のコレクション ' + (list.length + (mem ? 1 : 0)) + '</span></div><div class="pcoll">' + list.map(function (pf) {
      return '<button data-act="proof" data-owner="' + esc(m.id) + '" data-rec="' + esc(pf.record) + '">' + proofEmb(pf, 'sm') + '<span>' + esc(pf.element) + '・' + C.PROOF_TIER_JA[pf.tier] + '</span></button>';
    }).join('') + (mem ? '<button class="mem" data-act="memorial">' + MEM_EMB + '<span>' + esc(mem.label) + '</span></button>' : '') + '<span class="pc-lock">' + I.lock + '<span>次の証</span></span></div>';
    var reps = reportsOf(m.id).length + C.typeReportsOf(S, S.me).length + S.purchases.filter(function (x) { return x.buyer === S.me && x.status === 'paid'; }).length;
    h += '<div class="flist arc-links">' +
      '<div class="frow"><a href="#/records">' + I.book + '<span class="t"><b>診断履歴</b><span>' + recs.length + ' 件' + (recs[0] ? '・最新 ' + esc(dateJa(recs[0].date)) : '') + '</span></span>' + I.chev + '</a></div>' +
      '<div class="frow"><a href="#/shop/self">' + I.bag + '<span class="t"><b>過去の診断から購入</b><span>日付・タイプを選んで解析・完全解析へ</span></span>' + I.chev + '</a></div>' +
      '<div class="frow"><a href="#/reports">' + I.layers + '<span class="t"><b>購入済みレポート</b><span>解析・ETI特性・相性 ' + reps + ' 件</span></span>' + I.chev + '</a></div>' +
      '<div class="frow"><a href="#/eticonsent">' + EMB.others + '<span class="t"><b>ページに出す傾向</b><span>' + (C.etiOf(S, m.id).consent.show ? '表示中' : '表示しない') + '</span></span>' + I.chev + '</a></div></div>' +
      '<div class="rediag"><p class="en">RE-DIAGNOSIS</p><p>今のあなたは、あの日と同じだろうか。</p>' + (STANDALONE ? '<button class="btn line block" data-act="rediag">もう一度診断する</button>' : '<a class="btn line block" href="/">もう一度診断する</a>') +
      '<p class="faint">新しい結果は別の記録として残ります。これまでの記録と購入済みのレポートは消えません。</p></div>' +
      '<p class="faint center">記録・購入状態は見本データです（実装時は既存の記録・購入状態を読みます）。</p></div>';
    return { title: '', body: h, accent: litAccent(m) };
  };
  // ブロックの「⋯」メニュー（並べ替え・隠す・削除をまとめる）
  function blockMenu(i) {
    var b = me().blocks[i]; if (!b) return;
    var c = me().custom && me().custom[b.id], label = c ? blockTitle(c) : (PROF.options.blocks[b.id] || b.id);
    openSheet('<h2 class="sheet-t">' + esc(label) + '</h2><div class="menu-list">' +
      '<button data-act="' + (c ? 'blk-edit' : editActFor(b.id)) + '" data-sec="' + esc(b.id) + '">' + I.edit + '中身を編集</button>' +
      '<button data-act="block-up" data-i="' + i + '">' + I.up + '上へ移動</button><button data-act="block-down" data-i="' + i + '">' + I.down + '下へ移動</button>' +
      '<button data-act="block-hide" data-i="' + i + '">' + I.eyeOff + 'ページから隠す</button>' +
      (c ? '<button class="danger" data-act="blk-del" data-sec="' + esc(b.id) + '">' + I.x + '削除</button>' : '') + '</div><button class="btn quiet block" data-act="close-sheet">閉じる</button>');
  }

  var ICHECK = svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 2);
  // =====================================================================
  // 第4回：選ぶだけで完成するプロフィール（好みカード・関わり方・UID・戦闘スタイル・お気に入り編成）
  //   公開ページと同じ並びのまま、各ブロックの「編集」からシートで選ぶ。自由入力は任意。
  // =====================================================================
  var LG = {
    compass: '<circle cx="12" cy="12" r="8.5"/><path d="m15 9-2 4-4 2 2-4z"/>',
    swords: '<path d="m5 5 9 9M5 5h3l8 8M5 5v3l8 8M19 5l-9 9M19 5h-3M19 5v3M14.5 15.5l3 3M9.5 15.5l-3 3"/>',
    camera: '<rect x="3.5" y="7" width="17" height="12" rx="2.5"/><path d="M9 7l1.5-2.5h3L15 7"/><circle cx="12" cy="13" r="3.2"/>',
    book: '<path d="M4 6.5c2.5-1.2 5.5-1.2 8 .5 2.5-1.7 5.5-1.7 8-.5v12c-2.5-1.2-5.5-1.2-8 .5-2.5-1.7-5.5-1.7-8-.5z"/><path d="M12 7v12"/>',
    heart: '<path d="M12 19.5s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7.5 2.5c0 5.4-7.5 10-7.5 10z"/>',
    home: '<path d="M4.5 11 12 4.5l7.5 6.5V19a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1z"/><path d="M10 20v-5h4v5"/>',
    trophy: '<path d="M8 4.5h8v5a4 4 0 0 1-8 0z"/><path d="M8 6.5H5a3 3 0 0 0 3 3.5M16 6.5h3a3 3 0 0 1-3 3.5M12 13.5v3M8.5 19.5h7l-.8-3h-5.4z"/>',
    users: '<circle cx="9" cy="9" r="3"/><circle cx="16.5" cy="9.5" r="2.5"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M14.5 14.3c2.6-.4 5 1.1 5.8 4.2"/>',
    spark: '<path d="M12 3.5c.8 4.2 2.3 5.7 6.5 6.5-4.2.8-5.7 2.3-6.5 6.5-.8-4.2-2.3-5.7-6.5-6.5 4.2-.8 5.7-2.3 6.5-6.5z"/><circle cx="18" cy="5.5" r="1.3"/>',
    layers: '<path d="m12 4 8.5 4.5L12 13 3.5 8.5z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5M3.5 16.5 12 21l8.5-4.5"/>',
    star: '<path d="m12 4 2.4 5 5.4.7-4 3.7 1 5.4L12 16.3 7.2 18.8l1-5.4-4-3.7 5.4-.7z"/>',
    mountain: '<path d="M3 19.5 9 8l3.5 6 2.5-3.5 6 9z"/>',
    cup: '<path d="M5 9.5h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16M8 4.5v2M11 4.5v2M14 4.5v2"/>',
    bars: '<path d="M6 19V11M12 19V5.5M18 19v-6"/>',
    gem: '<path d="M7 4.5h10l3.5 4.5L12 20 3.5 9z"/><path d="M3.5 9h17M9.5 4.5 12 20l2.5-15.5"/>',
    leaf: '<path d="M5 19c0-8 5-13.5 14-14 .5 9-5 14-13 14z"/><path d="M5 19c3-4 6-6.5 9-8"/>',
    shield: '<path d="M12 3.5 19 6v5.5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14c1.8 2.2 5.2 2.2 7 0M9 9.5h.01M15 9.5h.01"/>',
    chat: '<path d="M5 6.5h14a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H10l-4 3v-3H5A1.5 1.5 0 0 1 3.5 16V8A1.5 1.5 0 0 1 5 6.5z"/>',
    gift: '<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3.5 9h17M12 9v11M12 9c-1.5-3.5-5-4-5-1.8C7 9 12 9 12 9s5 0 5-1.8C17 5 13.5 5.5 12 9z"/>',
    pen: '<path d="m15 5 4 4L9 19H5v-4z"/><path d="m13 7 4 4"/>',
    cake: '<path d="M4.5 20h15v-6.5a1.5 1.5 0 0 0-1.5-1.5H6a1.5 1.5 0 0 0-1.5 1.5z"/><path d="M4.5 15.5c2.5 1.3 5 1.3 7.5 0s5-1.3 7.5 0M12 12V8M12 5.5v.5"/>',
    ticket: '<path d="M4 7.5h16v3a2 2 0 0 0 0 3v3H4v-3a2 2 0 0 0 0-3z"/><path d="M14 7.5v9" stroke-dasharray="1.5 1.8"/>',
    mask: '<path d="M4 8c3-1.5 13-1.5 16 0 0 6-3 9-8 9s-8-3-8-9z"/><path d="M8 11.5c1-.8 2-.8 3 0M13 11.5c1-.8 2-.8 3 0"/>',
    ear: '<path d="M8 16c0 2 1.5 3.5 3.5 3.5S15 18 15 16c0-2.5 3-3.5 3-7.5a6 6 0 0 0-12 0"/><path d="M10 9a2 2 0 0 1 4 0c0 1.5-1.5 2-1.5 3.5"/>',
    moon: '<path d="M18.5 15A7.5 7.5 0 0 1 9 5.5a7.5 7.5 0 1 0 9.5 9.5z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
    paw: '<circle cx="7" cy="10" r="1.8"/><circle cx="10.5" cy="6.5" r="1.8"/><circle cx="14.5" cy="6.5" r="1.8"/><circle cx="18" cy="10" r="1.8"/><path d="M12 11.5c-3 0-5.5 3.5-5.5 5.5 0 1.5 1.5 2.5 3 2l2.5-.5 2.5.5c1.5.5 3-.5 3-2 0-2-2.5-5.5-5.5-5.5z"/>',
    music: '<path d="M9 17.5V6l10-2v11.5"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/>',
    palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 1.8-1 1.3-2-.6-1.2.2-2.5 1.6-2.5H17a3.5 3.5 0 0 0 3.5-3.5c0-5-3.8-9-8.5-9z"/><circle cx="8" cy="11" r="1.1"/><circle cx="10.5" cy="7.5" r="1.1"/><circle cx="15" cy="8" r="1.1"/>',
    film: '<rect x="4" y="4.5" width="16" height="15" rx="2"/><path d="M8 4.5v15M16 4.5v15M4 9h4M4 15h4M16 9h4M16 15h4"/>',
    gamepad: '<path d="M7 8h10a4 4 0 0 1 4 4.5l-.5 3a2.5 2.5 0 0 1-4.3 1.3L14.5 15h-5l-1.7 1.8a2.5 2.5 0 0 1-4.3-1.3l-.5-3A4 4 0 0 1 7 8z"/><path d="M8 10.5v3M6.5 12h3M15.5 11.5h.01M17.5 13h.01"/>',
    play: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m10.5 9.5 4 2.5-4 2.5z"/>',
    mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/>',
  };
  function lg(k) { return svg(LG[k] || LG.spark, 1.4); }
  function likeChip(l, mine) { var ic = C.likeIcon(l); if (F('search') && mine) return '<a class="chip lchip' + (mine.indexOf(l) >= 0 ? ' common' : '') + '" href="#/like/' + encodeURIComponent(l) + '">' + (ic ? lg(ic) : '') + esc(l) + '</a>'; return '<span class="chip lchip' + (mine && mine.indexOf(l) >= 0 ? ' common' : '') + '">' + (ic ? lg(ic) : '') + esc(l) + '</span>'; }

  // ---------- 好みカード（タップするだけ） ----------
  function likePicker() {
    var m = me();
    UI.likeDraft = (m.likes || []).slice();
    var cat = {}; C.LIKE_CATALOG.forEach(function (g) { g.items.forEach(function (it) { cat[it[0]] = 1; }); });
    var own = UI.likeDraft.filter(function (l) { return !cat[l]; });
    var card = function (label, ic) { var on = UI.likeDraft.indexOf(label) >= 0; return '<button type="button" class="lk' + (on ? ' on' : '') + '" data-act="like-tap" data-v="' + esc(label) + '" aria-pressed="' + on + '">' + lg(ic) + '<span>' + esc(label) + '</span></button>'; };
    openSheet('<div class="like-pick"><div class="lp-head"><h2 class="sheet-t">あなたの好きなもの</h2><span class="lp-count" id="lpCount">' + UI.likeDraft.length + '個選択中</span></div><p class="faint">当てはまるカードをタップするだけ。旅人カードと公開ページの両方に使われます。原神で好きなこと（3つまで）は「原神での私」から選べます。</p>' +
      C.LIKE_CATALOG.filter(function (g) { return g.key !== 'play'; }).map(function (g, gi) {
        var n = g.items.filter(function (it) { return UI.likeDraft.indexOf(it[0]) >= 0; }).length;
        return '<details class="lp-group"' + (gi < 2 || n ? ' open' : '') + '><summary>' + esc(g.label) + '<em>' + g.items.length + '</em></summary><div class="lk-grid">' + g.items.map(function (it) { return card(it[0], it[1]); }).join('') + '</div></details>';
      }).join('') +
      '<details class="lp-group" open><summary>自分の言葉で</summary><div class="lk-grid" id="lpOwn">' + own.map(function (l) { return card(l, 'pen'); }).join('') + '</div>' +
      '<div class="lp-add"><input id="lpFree" maxlength="20" placeholder="例：雪の街を歩く"><button type="button" class="btn line small" data-act="like-free">追加</button></div></details>' +
      '<p class="mini">プロフィールへの反映イメージ</p><div class="chips" id="lpPrev">' + UI.likeDraft.map(function (l) { return likeChip(l); }).join('') + '</div>' +
      '<div class="row sheet-actions sticky"><button type="button" class="btn line" data-act="close-sheet">やめる</button><button type="button" class="btn" data-act="like-save">' + UI.likeDraft.length + '個で決める</button></div></div>');
  }
  function likePaint() {
    var n = UI.likeDraft.length, c = document.getElementById('lpCount'), pv = document.getElementById('lpPrev'), sv = document.querySelector('[data-act="like-save"]');
    if (c) c.textContent = n + '個選択中';
    if (sv) sv.textContent = n ? n + '個で決める' : '選ばずに閉じる';
    if (pv) pv.innerHTML = UI.likeDraft.map(function (l) { return likeChip(l); }).join('');
  }

  // ---------- 私との関わり方（選ぶだけ） ----------
  var WEL_GOOD = { yes: 1, same: 1, other: 1 }, WEL_MID = { later: 1, note: 1, plan: 1, care: 1 };
  function welTone(v) { return WEL_GOOD[v] ? 'good' : WEL_MID[v] ? 'mid' : 'low'; }
  // 交流A案：「交流を編集」。7行は閉じた状態で並び、押した行だけ開く。1回押すと選んで閉じる。変えた項目だけ保存する
  var ICHK = svg('<path d="M5 12.5l4.2 4L19 7"/>', 2);
  function welLegacy(w, k) { return !w[k] && ((k === 'same' && w.oshi === 'same' && !w.other) || (k === 'other' && w.oshi === 'other' && !w.same)) ? 'yes' : ''; }
  function interactionEditor() {
    var m = me();
    UI.welDraft = { welcome: Object.assign({}, m.welcome || {}), care: (m.care || []).slice(), careTitle: C.CARE_TITLES.indexOf(m.careTitle) >= 0 ? m.careTitle : C.CARE_TITLES[0],
      careNote: m.careNote || '', note: m.welcomeNote || '', genderPref: m.genderPref || '' };
    UI.welOrig = JSON.stringify(UI.welDraft); UI.welOpen = ''; UI.welMore = false; UI.welBusy = false;
    welPaint();
  }
  function welSync() {
    var f = document.getElementById('welForm'), d = UI.welDraft;
    if (!f || !d) return;
    ['careNote', 'note', 'careTitle', 'genderPref'].forEach(function (k) { if (f.elements[k]) d[k] = f.elements[k].value; });
  }
  function welPaint(focusK) {
    var d = UI.welDraft, w = d.welcome, sc = document.querySelector('#sheet .sheet'), top = sc ? sc.scrollTop : 0;
    var rows = C.WELCOME_EDIT_KEYS.map(function (k) {
      var def = C.WELCOME_OPTS[k], lg = welLegacy(w, k), v = w[k] || lg, open = UI.welOpen === k;
      return '<div class="wa-row' + (open ? ' open' : '') + '"><button type="button" class="wa-h" data-act="wel-row" data-k="' + k + '" aria-expanded="' + open + '"' + (open ? ' aria-controls="wa-' + k + '"' : '') + '>' +
        '<span class="wa-k">' + esc(def.label) + '</span><span class="wa-v' + (v ? '' : ' unset') + '">' + esc(v ? def.opts[v] + (lg ? '（旧設定）' : '') : '未設定') + '</span>' + I.chev + '</button>' +
        (open ? '<div class="wa-opts" id="wa-' + k + '" role="radiogroup" aria-label="' + esc(def.label) + '">' + Object.keys(def.opts).concat(['']).map(function (o) {
          var on = v === o;
          return '<button type="button" class="wa-o' + (on ? ' on' : '') + '" role="radio" data-act="wel-pick" data-k="' + k + '" data-v="' + o + '" aria-checked="' + on + '">' + (on ? ICHK : '') + esc(o ? def.opts[o] : '未設定') + '</button>';
        }).join('') + '</div>' : '') + '</div>';
    }).join('');
    if (w.oshi === 'care' && !w.same && !w.other) rows += '<div class="wa-row legacy"><p class="wa-h static"><span class="wa-k">推しの話（旧設定）</span><span class="wa-v">配慮希望</span></p><p class="mini">同担・他担のどちらかを選ぶと、この旧設定は表示しなくなります。</p></div>';
    var more = UI.welMore ? '<div class="wa-more-b">' +
      '<label class="field"><span>その他、伝えておきたいこと <em>' + C.CARE_NOTE_MAX + '字まで</em></span><textarea name="careNote" rows="3" maxlength="' + C.CARE_NOTE_MAX + '" placeholder="入力してください">' + esc(d.careNote) + '</textarea></label>' +
      '<label class="field"><span>表示する見出し</span><select name="careTitle">' + C.CARE_TITLES.map(function (t) { return '<option' + (d.careTitle === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>交流したい相手</span><select name="genderPref"><option value="">指定しない</option>' + Object.keys(C.GENDER_PREFS).map(function (k) { return '<option value="' + k + '"' + (d.genderPref === k ? ' selected' : '') + '>' + esc(C.GENDER_PREFS[k]) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>交流についての補足 <em>' + C.WELCOME_NOTE_MAX + '字まで・交流の欄の最後に出ます</em></span><textarea name="note" rows="2" maxlength="' + C.WELCOME_NOTE_MAX + '" placeholder="例：人見知りなので、最初はゆっくりめだと安心します。">' + esc(d.note) + '</textarea></label></div>'
      : '<input type="hidden" name="careNote" value="' + esc(d.careNote) + '"><input type="hidden" name="careTitle" value="' + esc(d.careTitle) + '"><input type="hidden" name="genderPref" value="' + esc(d.genderPref) + '"><input type="hidden" name="note" value="' + esc(d.note) + '">';
    UI.sheet = '<form id="welForm" class="wa-form"><div class="wa-top"><h2 class="sheet-t">交流を編集</h2><button type="button" class="btn line small" data-act="close-sheet">閉じる</button></div><p class="faint">すべて任意です。</p>' +
      '<div class="wa-list">' + rows + '</div>' +
      '<p class="wa-sh">' + WG_SHIELD + '<span>配慮してほしいこと</span></p><div class="wa-care">' + C.CARE_OPTS.map(function (c) { var on = d.care.indexOf(c) >= 0; return '<button type="button" class="wa-o' + (on ? ' on' : '') + '" data-act="wel-care" data-v="' + esc(c) + '" aria-pressed="' + on + '">' + (on ? ICHK : '') + esc(c) + '</button>'; }).join('') + '</div>' +
      '<button type="button" class="wa-mh" data-act="wel-more" aria-expanded="' + !!UI.welMore + '">' + svg('<path d="M4 7h10M18 7h2M4 12h4M12 12h8M4 17h12M20 17h0"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="17" r="2"/>', 1.5) + '<span>その他・表示の設定</span>' + I.chev + '</button>' + more +
      '<div class="row sheet-actions sticky"><button type="button" class="btn line" data-act="close-sheet">キャンセル</button><button class="btn" type="submit"' + (UI.welBusy ? ' disabled' : '') + '>保存する</button></div></form>';
    paintSheet();
    var sc2 = document.querySelector('#sheet .sheet'); if (sc2) sc2.scrollTop = top;
    if (focusK) { var fb = document.querySelector('#welForm [data-act="' + focusK[0] + '"][data-k="' + focusK[1] + '"]'); if (fb) fb.focus(); }
  }
  // 変えた項目だけ。旧設定の推し（同担・他担）は、本人が同担・他担を変えた時だけ新しい形へ移す
  function welPayload() {
    welSync();
    var d = UI.welDraft, o = JSON.parse(UI.welOrig), x = {}, wd = {}, ow = o.welcome || {};
    C.WELCOME_EDIT_KEYS.forEach(function (k) { if ((d.welcome[k] || '') !== (ow[k] || '')) wd[k] = d.welcome[k] || ''; });
    if (('same' in wd || 'other' in wd) && (ow.oshi === 'same' || ow.oshi === 'other')) {
      wd.oshi = '';
      if (ow.oshi === 'same' && !('same' in wd) && !ow.same) wd.same = 'yes';
      if (ow.oshi === 'other' && !('other' in wd) && !ow.other) wd.other = 'yes';
    }
    if (Object.keys(wd).length) x.welcome = wd;
    if (JSON.stringify(d.care) !== JSON.stringify(o.care)) x.care = d.care.slice();
    if (d.careTitle !== o.careTitle) x.careTitle = d.careTitle;
    if (d.careNote !== o.careNote) x.careNote = d.careNote;
    if (d.note !== o.note) x.note = d.note;
    return { x: x, genderPref: d.genderPref !== o.genderPref ? d.genderPref : null };
  }
  function welList(p) {
    var w = p.welcome || {};
    var rows = C.WELCOME_KEYS.filter(function (k) { return w[k]; }).map(function (k) {
      return '<div class="wl-row"><span class="k">' + esc(C.WELCOME_OPTS[k].label) + '</span><span class="v t-' + welTone(w[k]) + '"><i></i>' + esc(C.welcomeLabel(k, w[k])) + '</span></div>';
    }).join('');
    var care = (p.care || []).length || p.careNote ? '<div class="wl-care"><p class="mini">' + esc(p.careTitle || C.CARE_TITLES[0]) + '</p>' + ((p.care || []).length ? '<p class="wl-cv">' + p.care.map(esc).join('・') + '</p>' : '') + (p.careNote ? '<p class="faint">' + esc(p.careNote) + '</p>' : '') + '</div>' : '';
    return rows || care ? '<div class="wl">' + rows + care + '</div>' : '';
  }

  // ---------- UID（任意・初期は自分だけ） ----------
  function uidRow(p, o) {
    var u = C.uidFor(S, viewerId(), p.id);
    if (o.own && !UI.previewAs) {
      var m = me();
      return '<div class="uid-row own"><span class="k">UID</span>' + (m.uid ? '<span class="v">' + esc(m.uid) + '<em>' + esc(C.UID_VIS[m.uidVis || 'self']) + '</em></span>' : '<span class="v faint">未登録（任意）</span>') + '<button class="btn line small" data-act="uid-edit">' + (m.uid ? '公開範囲' : '登録する') + '</button></div>';
    }
    if (o.own && UI.previewAs) {   // 見え方の確認：本人の値ではなく、その相手に見える内容だけ
      var pv = C.uidPreview(S, p.id, UI.previewAs); u = pv.uid;
      if (!u && pv.note) return '<div class="uid-row"><span class="k">UID</span><span class="v faint">' + esc(pv.note) + '</span></div>';
    }
    if (!u) return '';
    return '<div class="uid-row"><span class="k">UID</span><span class="v">' + esc(u) + '</span><button class="btn line small" data-act="copy-text" data-text="' + esc(u) + '">' + ICOPY + 'コピー</button></div>';
  }
  function uidEditor() {
    var m = me(), ch = C.uidChoices(m), vis = UI.uidVis || m.uidVis || 'self';
    var comps = Object.keys(S.people).filter(function (k) { return k !== m.id && C.isMutual(S, m.id, k); });
    var granted = function (k) { return S.grants.some(function (g) { return g.owner === m.id && g.viewer === k && g.field === 'uid'; }); };
    openSheet('<form id="uidForm"><h2 class="sheet-t">UID</h2><p class="faint">任意です。最初は自分だけが見られます。旅人カードの画像には入りません。</p>' +
      '<label class="field"><span>UID <em>9〜10桁の数字</em></span><input name="uid" inputmode="numeric" maxlength="10" value="' + esc(m.uid || '') + '" placeholder="例：800123456"></label>' +
      '<p class="wf-k">見せる範囲</p><div class="seg-chips">' + Object.keys(C.UID_VIS).map(function (v) {
        var ok = ch.indexOf(v) >= 0;
        return '<button type="button" class="pill" data-uidvis="' + v + '" aria-pressed="' + (vis === v) + '"' + (ok ? '' : ' disabled') + '>' + esc(C.UID_VIS[v]) + '</button>';
      }).join('') + '</div>' +
      (m.minor ? '<p class="notice">' + I.info + '<span>年齢の確認ができるまで、UID は自分だけに表示されます。</span></p>' : !C.uidPublicAllowed(m) ? '<p class="faint">一般公開は、年齢確認が済んだ成人の方だけ選べます。</p>' : '') +
      (vis === 'chosen' ? '<div class="uid-grants"><p class="mini">見せる旅の仲間（個別に選ぶ）</p>' + (comps.length ? comps.map(function (k) { var on = granted(k); return '<button type="button" class="frow as-btn" data-act="uid-grant" data-to="' + esc(k) + '" aria-pressed="' + on + '">' + av(person(k), 'sm') + '<span class="t"><b>' + esc(person(k).name) + '</b><span>' + (on ? '見せている' : '見せていない') + '</span></span><span class="pub-tg" aria-pressed="' + on + '"><i></i></span></button>'; }).join('') : '<p class="faint">旅の仲間ができると、ここで1人ずつ選べます。</p>') + '</div>' : '') +
      (vis === 'public' ? '<label class="switch"><input type="checkbox" name="understood"> UID を見た人が、ゲームの中であなたを探せることを理解しました</label>' : '') +
      '<div class="row sheet-actions"><button type="button" class="btn line" data-act="close-sheet">やめる</button><button class="btn" type="submit">保存する</button></div></form>');
  }

  // ---------- 戦闘スタイル（本人の好み。診断とは別） ----------
  // 2026-12-11：戦闘スタイルの紋章（提供素材を透過マスクにして、配色ごとの色で塗る。夜紺・元素カラーは dark、白銀は light）
  function battleColor(b) { return UI.pageLight ? b.light : b.dark; }
  function battleArt(id) {
    var b = C.battleById(id) || C.battleById('steady'), src = asset('/assets/seien/battle/' + b.id + '.png');
    return '<span class="bt-art" style="--bc:' + battleColor(b) + '"><i class="bt-ic" style="-webkit-mask-image:url(' + src + ');mask-image:url(' + src + ')" aria-hidden="true"></i></span>';
  }
  function battleCard(b, on, act) {
    return '<' + (act ? 'button type="button" data-act="' + act + '" data-v="' + b.id + '" aria-pressed="' + !!on + '"' : 'div') + ' class="bt' + (on ? ' on' : '') + '">' + battleArt(b.id) + '<span class="bt-t"><b>' + esc(b.label) + '</b><span>' + esc(b.desc) + '</span></span>' + (act ? '<i class="bt-ck">' + ICHECK + '</i>' : '') + '</' + (act ? 'button' : 'div') + '>';
  }
  function battlePicker() {
    var cur = me().battle || [];
    openSheet('<div class="bt-pick"><h2 class="sheet-t">戦闘スタイル</h2><p class="faint">好きな戦い方を選んでください（' + C.BATTLE_MAX + 'つまで）。心理診断ではなく、あなたの好みとして表示します。</p>' +
      (cur.length > C.BATTLE_MAX ? '<p class="notice">' + I.info + '<span>前に' + cur.length + 'つ選んでいます。残したい' + C.BATTLE_MAX + 'つになるよう外してから「決める」を押してください。「やめる」なら今のままです。</span></p>' : '') + '<div class="bt-grid">' +
      C.BATTLE_STYLES.map(function (b) { return battleCard(b, cur.indexOf(b.id) >= 0, 'bt-tap'); }).join('') + '</div>' +
      '<div class="row sheet-actions sticky"><button type="button" class="btn line" data-act="close-sheet">やめる</button><button type="button" class="btn" data-act="bt-save">決める</button></div></div>');
  }

  // ---------- お気に入り編成（4人＋任意のひとこと。最大3つ） ----------
  // 武器紋章（第10回）：武器種5種の紋章を共通の型（マスク）にして、元素の色で塗る。35通りを5枚で表す
  // 色は7元素シンボルの配色を正本にする（金属光沢・発光・影はつけない）
  var PIECE_COLOR = { pyro: '#f98a41', geo: '#edb62e', hydro: '#03e6fd', dendro: '#4acc77', cryo: '#68e1f7', anemo: '#4dd8ca', electro: '#9f59c4' };
  // 昇格版の台座側の色。同じ元素のまま一段深い色合いへ進む（水は深い青、氷は淡い青白に寄せて見分けを保つ）
  var LEAD_DEEP = { pyro: '#d8382a', geo: '#c4700f', hydro: '#1c63f0', dendro: '#178f4f', cryo: '#7d9cf2', anemo: '#119a8c', electro: '#5f2fc4' };
  // 第13回：昇格版（編成の主軸）は武器種5種の昇格紋章。光輪・発光・白銀の縁は CSS で描く（70通りを10枚で表す）
  function piece(c, lead) {
    var src = asset('/assets/seien/pieces/' + (lead ? 'lead-' : '') + c.weapon + '.webp'), col = PIECE_COLOR[c.el] || '#c9d3da';
    return '<span class="pc' + (lead ? ' up' : '') + '" role="img" aria-label="' + esc((EL_BY[c.el] || {}).ja || '') + '・' + esc(C.WEAPONS[c.weapon] || '') + (lead ? '・編成の主軸' : '') + '" style="--ec:' + col + (lead ? ';--ec2:' + (LEAD_DEEP[c.el] || col) : '') + ';--pi:url(' + src + ')"></span>';
  }
  var HALO = '<svg class="halo" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45" pathLength="100" stroke-dasharray="20 5.5 14 5.5 20 5.5 24 5.5"/><circle class="h2" cx="50" cy="50" r="40" pathLength="100" stroke-dasharray="1 5"/>' +
    [[50, 5], [89, 72], [11, 72]].map(function (p) { return '<path class="st" d="M' + p[0] + ' ' + (p[1] - 4) + 'L' + (p[0] + 1.1) + ' ' + (p[1] - 1.1) + 'L' + (p[0] + 4) + ' ' + p[1] + 'L' + (p[0] + 1.1) + ' ' + (p[1] + 1.1) + 'L' + p[0] + ' ' + (p[1] + 4) + 'L' + (p[0] - 1.1) + ' ' + (p[1] + 1.1) + 'L' + (p[0] - 4) + ' ' + p[1] + 'L' + (p[0] - 1.1) + ' ' + (p[1] - 1.1) + 'Z"/>'; }).join('') + '</svg>';
  function pieceStage(c, lead, awaken) {
    // 枠の大きさは通常版と同じ。昇格は拡大を transform で行い、台座と名前の位置を動かさない
    return '<span class="pcw' + (lead ? ' up' : '') + (awaken ? ' awaken' : '') + '">' + (lead ? HALO + '<i class="flare"></i>' : '') + (awaken ? piece(c, false).replace('class="pc"', 'class="pc old"') : '') + piece(c, lead) + '</span>';
  }
  function memberTile(name, lead, opt) {
    var c = C.charOf(name); if (!c) return '<span class="pm empty"></span>';
    var on = !!lead && lead === name, o2 = opt || {}, tag = o2.act ? 'button' : 'span';
    return '<' + tag + (o2.act ? ' type="button" data-act="' + o2.act + '" data-n="' + esc(name) + '" aria-pressed="' + on + '"' : '') + ' class="pm' + (on ? ' lead' : '') + '" style="--ec:' + (PIECE_COLOR[c.el] || '#c9d3da') + '" title="' + esc((EL_BY[c.el] || {}).ja || '') + '・' + esc(C.WEAPONS[c.weapon] || '') + (on ? '・編成の主軸' : '') + '">' + pieceStage(c, on, on && o2.awaken === name) + '<b>' + esc(name) + '</b></' + tag + '>';
  }
  function partyHtml(x, i, own) {
    var head = (x.name || x.main || own) ? '<div class="pt-h"><b>' + esc(x.name || '編成') + '</b>' + (x.main ? '<span class="tag">メイン</span>' : '') + (own && !x.show ? '<span class="tag">非公開</span>' : '') + '</div>' : '';
    var inner = head + '<div class="pm-row">' + x.members.map(function (n) { return memberTile(n, x.lead); }).join('') + '</div>' +
      (x.note ? '<p class="pt-note">' + esc(x.note) + '</p>' : '') +
      (x.tags.length ? '<div class="chips pt-tags">' + x.tags.map(function (t) { var b = C.battleById(t); return b ? '<span class="chip soft">' + esc(b.label) + '</span>' : ''; }).join('') + '</div>' : '');
    // 本人のページでは、編成そのものを押すと編集できる（別の編集画面を探させない）
    return own ? '<button type="button" class="party tap' + (x.main ? ' main' : '') + '" data-act="party-edit" data-i="' + i + '" aria-label="' + esc(x.name || '編成') + 'を編集">' + inner + '<span class="tap-hint">' + I.edit + '編集</span></button>'
      : '<div class="party' + (x.main ? ' main' : '') + '">' + inner + '</div>';
  }
  function partyEditor(i) {
    var m = me(), list = m.parties || [], isNew = i == null || i >= list.length;
    if (isNew && list.length >= C.PARTY_MAX) { toast('編成は' + C.PARTY_MAX + 'つまでです'); return; }
    var x = isNew ? { name: '', members: ['', '', '', ''], tags: [], note: '', show: true } : list[i];
    UI.partyIdx = isNew ? list.length : i;
    UI.pd = { isNew: isNew, name: x.name, members: x.members.slice(), tags: x.tags.slice(), note: x.note, show: x.show !== false, main: isNew ? !list.length : (m.partyMain | 0) === i, lead: x.lead || '' };
    UI.pk = null; UI.cpQ = '';
    partyForm();
  }
  // 第6回：編成の登録は1画面。上に4つの枠（名前と「外す」）、下に名前だけの一覧。駒は完成した編成の表示にだけ使う
  function firstEmpty(d) { var k = d.members.indexOf(''); return k < 0 ? (d.members.length < 4 ? d.members.length : -1) : k; }
  function partyForm() {
    var d = UI.pd; while (d.members.length < 4) d.members.push('');
    if (UI.pk == null || UI.pk < 0 || d.members[UI.pk]) UI.pk = firstEmpty(d);
    openSheet('<form id="partyForm"><h2 class="sheet-t">' + (d.isNew ? '編成を追加' : '編成を編集') + '</h2>' +
      '<ol class="slot-list">' + d.members.map(function (n, k) {
        var c = C.charOf(n);
        return '<li class="slot-row' + (k === UI.pk ? ' on' : '') + '"><button type="button" class="slot-name" data-act="pslot" data-k="' + k + '">' + (c ? '<i class="el-dot" style="--ec:' + ((EL_BY[c.el] || {}).color) + '"></i>' + esc(n) : '<span class="faint">' + (k + 1) + '人目・未選択</span>') + '</button>' + (c ? '<button type="button" class="btn quiet small" data-act="pk-clear" data-k="' + k + '">外す</button>' : '') + '</li>';
      }).join('') + '</ol>' +
      (d.members.some(Boolean) ? '<div class="lead-pick"><p class="wf-k">編成の主軸 <em class="faint">任意・1人。押すと紋章が昇格します（もう一度押すと解除）</em></p><div class="pm-row">' + d.members.map(function (n) { return n ? memberTile(n, d.lead, { act: 'pk-lead', awaken: UI.awaken }) : '<span class="pm empty"></span>'; }).join('') + '</div></div>' : '') +
      '<div class="cpick"><input id="cpQ" type="search" placeholder="名前で探す" autocomplete="off" enterkeyhint="search" value="' + esc(UI.cpQ || '') + '">' +
      '<div class="seg-chips cp-els"><button type="button" class="pill sm" data-cpel="" aria-pressed="' + (!UI.pkEl) + '">すべて</button>' + EL.map(function (e) { return '<button type="button" class="pill sm" data-cpel="' + e.key + '" aria-pressed="' + (UI.pkEl === e.key) + '" style="--ec:' + e.color + '">' + e.ja + '</button>'; }).join('') + '</div>' +
      '<div class="cp-list">' + C.CHARACTERS.map(function (c) {
        var on = d.members.indexOf(c.name) >= 0;
        return '<button type="button" class="cp' + (on ? ' on' : '') + '" data-act="pk-pick" data-n="' + esc(c.name) + '" data-cel="' + c.el + '" aria-pressed="' + on + '"' + (UI.pkEl && UI.pkEl !== c.el ? ' hidden' : '') + '><i class="el-dot" style="--ec:' + ((EL_BY[c.el] || {}).color) + '"></i>' + esc(c.name) + '</button>';
      }).join('') + '</div><p class="faint cp-none" hidden>見つかりませんでした。</p></div>' +
      '<label class="field"><span>編成の名前 <em>任意</em></span><input name="name" maxlength="20" value="' + esc(d.name) + '" placeholder="例：雪の日の編成"></label>' +
      '<p class="wf-k">この編成の楽しさ <em class="faint">2つまで・任意</em></p><div class="seg-chips">' + C.BATTLE_STYLES.map(function (b) { return '<button type="button" class="pill sm" data-ptag="' + b.id + '" aria-pressed="' + (d.tags.indexOf(b.id) >= 0) + '">' + esc(b.label) + '</button>'; }).join('') + '</div>' +
      '<label class="field"><span>コメント <em>任意・80字まで</em></span><textarea name="note" rows="2" maxlength="80" placeholder="例：元素反応が連鎖する瞬間が好き。">' + esc(d.note) + '</textarea></label>' +
      '<label class="switch pt-sw"><input type="checkbox" name="main"' + (d.main ? ' checked' : '') + '> いまのメイン編成にする</label>' +
      '<label class="switch pt-sw"><input type="checkbox" name="show"' + (d.show ? ' checked' : '') + '> ページに出す</label>' +
      '<div class="row sheet-actions sticky">' + (d.isNew ? '' : '<button type="button" class="btn quiet" data-act="party-del">削除</button><span class="sp"></span>') + '<button type="button" class="btn line" data-act="close-sheet">やめる</button><button class="btn" type="submit">保存する</button></div></form>');
    if (UI.cpQ) cpFilter();
  }
  // 枠と一覧だけを描き直す（入力中の文字やスクロールを保つ）
  function partyRefresh() {
    var sh = document.querySelector('#sheet .sheet'), y = sh ? sh.scrollTop : 0;
    partyKeep(); partyForm();
    sh = document.querySelector('#sheet .sheet'); if (sh) sh.scrollTop = y;
  }
  function partyKeep() { var f = document.getElementById('partyForm'); if (!f || !UI.pd) return; UI.pd.name = f.elements.name.value; UI.pd.note = f.elements.note.value; UI.pd.show = f.elements.show.checked; UI.pd.main = f.elements.main.checked; UI.pd.tags = Array.prototype.map.call(f.querySelectorAll('[data-ptag][aria-pressed="true"]'), function (b) { return b.getAttribute('data-ptag'); }); }
  function cpFilter() {
    var q = ((document.getElementById('cpQ') || {}).value || '').trim(), n = 0;
    UI.cpQ = q;
    document.querySelectorAll('.cp-list .cp').forEach(function (b) { var ok = (!UI.pkEl || b.getAttribute('data-cel') === UI.pkEl) && (!q || b.getAttribute('data-n').indexOf(q) >= 0); b.hidden = !ok; if (ok) n++; });
    var none = document.querySelector('.cp-none'); if (none) none.hidden = n > 0;
  }
  document.addEventListener('input', function (e) { if (e.target && e.target.id === 'cpQ') cpFilter(); });
  // 好きなキャラの入力中に、モチーフを差し替える（登録にない名前は無地の星印）
  document.addEventListener('input', function (e) { var t = e.target, m = t && t.form && t.form.id === 'favForm' && /^fav(\d)$/.exec(t.name || ''); if (!m) return; var im = t.form.querySelector('[data-fav-mi="' + m[1] + '"]'); if (im) im.src = favIconSrc(t.value.trim()); });
  document.addEventListener('input', function (e) { if (e.target && e.target.id === 'ptQ' && UI.ptDraft) { UI.ptDraft.q = e.target.value; ptagRepaint(true); } });
  document.addEventListener('change', function (e) { if (e.target && e.target.id === 'ptShow' && UI.ptDraft) UI.ptDraft.show = !!e.target.checked; });
  document.addEventListener('input', function (e) { if (e.target && e.target.form && e.target.form.id === 'hlForm') hlPreview(); });
  document.addEventListener('input', function (e) { var r = e.target && e.target.closest && e.target.closest('[data-crop]'); if (!r || !UI.crop) return; UI.crop[r.getAttribute('data-crop')] = +r.value; cropPaint(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.body.classList.contains('zooming')) { closeZoom(); return; } if (document.body.classList.contains('zooming') && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { openZoom(UI.zoomSet, (UI.zoomI | 0) + (e.key === 'ArrowRight' ? 1 : -1)); return; } if (e.target && (e.target.id === 'cpQ' || /^iq_/.test(e.target.name || '')) && e.key === 'Enter') e.preventDefault(); if (e.target && e.target.id === 'fcIn' && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); favAdd(); } });
  // 自分の言葉に書き換えたら、選んでいた選択肢の印を外す
  document.addEventListener('input', function (e) { if (e.target && e.target.closest && e.target.closest('#introForm')) introCount(); var n = e.target && e.target.name; if (n && /^iq_/.test(n)) { var fm = e.target.form; Array.prototype.forEach.call(fm.querySelectorAll('[data-iq="' + n.slice(3) + '"]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === e.target.value)); }); } });
  function editActFor(id) { return ({ welcome: 'welcome-edit', likes: 'like-pick', battle: 'battle-pick', party: 'party-edit' })[id] || 'sec-edit'; }

  SEC_EN.battle = 'BATTLE STYLE'; SEC_EN.party = 'MY PARTY';
  SEC_HINT.battle = '一撃必殺・元素反応・推しで戦う…（選ぶだけ）'; SEC_HINT.party = 'キャラクター4人と、好きな理由';
  SEC.battle = function (p, o) {
    // 大きなカードではなく、小さなタグとして編成の下に添える
    var list = (p.battle || []).map(C.battleById).filter(Boolean);
    if (!list.length) return o.own && o.edit && !UI.previewAs ? '<button class="cb-empty" data-act="battle-pick">' + lg('swords') + '好きな戦い方を選ぶ（任意）</button>' : '';
    // 第35回：選ぶ画面と同じ紋章と名前を並べる（前に4つ選んだ人も消さずに出す）
    return '<div class="bt-chips">' + list.map(function (b) { return '<span class="bt-chip">' + battleArt(b.id) + '<b>' + esc(b.label) + '</b></span>'; }).join('') + '</div>';
  };
  SEC.party = function (p, o) {
    var own = o.own && !UI.previewAs, ed = own && o.edit, list = (p.parties || []).map(function (x, i) { return { x: x, i: i }; });
    if (!own) list = list.filter(function (y) { return y.x.show; });
    list.sort(function (a, b) { return (b.x.main ? 1 : 0) - (a.x.main ? 1 : 0); });
    if (!list.length) return ed ? '<button class="cb-empty" data-act="party-edit">' + lg('users') + 'お気に入りの編成を登録する（任意・4人を選ぶだけ）</button>' : '';
    var first = partyHtml(list[0].x, list[0].i, ed), rest = list.slice(1);
    return first + (rest.length ? (ed ? rest.map(function (y) { return partyHtml(y.x, y.i, ed); }).join('') : '<details class="more-parties"><summary>ほかの編成（' + rest.length + '）</summary>' + rest.map(function (y) { return partyHtml(y.x, y.i, false); }).join('') + '</details>') : '') +
      (ed && (me().parties || []).length < C.PARTY_MAX ? '<button class="add-sec soft small" data-act="party-edit">' + I.plus + '編成を追加</button>' : '');
  };
  var SEC_BASE_LIKES = SEC.likes;
  SEC.likes = function (p, o) {
    // 第35回：推しキャラ・原神で好きなことは「原神での私」へ。ここはゲーム以外の好きなもの（代表6つ＋もっと見る）
    var h = SEC_BASE_LIKES(p);
    if (!h && o.own && !UI.previewAs && o.edit) return '<button class="cb-empty" data-act="like-pick">' + lg('heart') + '好きなものをタップで選ぶ</button>';
    return h;
  };

  SEC.eti = etiSection;
  SEC_HINT.eti = 'その人ごとの性格・行動・価値観（ETI）';

  // ---------- 描画・ルーティング ----------
  function route() {
    var m = /^#\/([a-z]+)(?:\/(.*))?$/.exec(location.hash || '');
    var dflt = guest() ? 'card' : 'me';
    var name = m ? m[1] : dflt, arg = m && m[2] ? decodeURIComponent(m[2]) : '';
    return { name: V[name] ? name : dflt, arg: arg };
  }
  var TAB_OF = { setup: 'me', history: 'me', card: 'card', published: 'card', me: 'me', settings: 'me', profile: 'me', records: 'me', mod: 'me', reports: 'me', report: 'me', checkout: 'me', p: 'search', search: 'search', like: 'search', compat: 'search', pair: 'search', pairreport: 'me', pairinvite: '', connect: 'connect', invite: 'connect', grants: 'connect', login: '', eti: 'search', eticonsent: 'me', etibuy: 'search', etiinfo: 'card', compare: 'card', plans: 'me', resonance: 'search', admin: 'me', collection: 'me', shared: 'search', sharedbuy: 'search', shareddone: 'me', sharedread: 'me', sharing: 'me', tr: 'me', trbuy: 'search', proofinfo: 'card' };
  // 第1段階のタブ：マイページ／私の記録／つながり
  var TAB1 = { me: 'me', profile: 'me', card: 'me', published: 'me', setup: 'me', settings: 'me', archive: 'archive', records: 'archive', reports: 'archive', report: 'archive', history: 'archive', eticonsent: 'archive', tr: 'archive', trbuy: 'archive', proofinfo: 'archive', checkout: 'archive', etiinfo: 'archive', connect: 'connect', shareddone: 'archive', sharedread: 'archive', sharing: 'me', shop: 'shop', buy: 'shop', bought: 'archive', themedone: 'shop' };
  // v6.2：相手のページの反応の人数（公開ページと同じ数え方・同じ公開範囲。押すと一覧だけ、送信は上のボタン）
  function rxAppHtml(p) {
    if (!LIVE.on || !p || !p.slug) return '';
    var v = C.reactVisOf(p);
    if (!C.REACT_KINDS.some(function (k) { return v[k] !== 'private'; })) return '';
    return '<ul class="rx-app" data-rx-slug="' + esc(p.slug) + '" aria-live="polite"><li class="faint">人数を確認中…</li></ul>';
  }
  var RXN = { heart: '共感', star: '仲良くしたい', mate: '旅の仲間' };
  function rxFetch(slug, kind, list) {
    // 公開の人数（サーバーが相手の公開設定どおりに返す）。ほかの送信と同じ liveApi を通す
    return liveApi('reactions', list ? { slug: slug, kind: kind, list: true } : { slug: slug, kind: kind })
      .then(function (r) { return r.j; });
  }
  // 人数は相手ごとに1回だけ取りにいき、描き直し（render）のたびに手元の結果で埋め直す
  var RXC = {};
  // 送った後は、その人の公開人数を取り直す（自分の反応を含めた数にする）
  function rxDrop(to) { var p = person(to); if (p && p.slug) delete RXC[p.slug]; }
  function rxPaint(box, slug, rs) {
    box.innerHTML = rs.map(function (j, i) {
      var k = C.REACT_KINDS[i];
      if (!j || !j.ok) return '<li><span>' + RXN[k] + '</span><button class="link-btn" data-act="rx-retry">人数を読み込めませんでした・再読み込み</button></li>';
      if (j.vis === 'private') return '';
      if (j.vis === 'count' || !j.count) return '<li><span>' + RXN[k] + ' <b>' + j.count + '</b></span>' + (j.vis === 'count' ? '<small>件数のみ公開</small>' : '') + '</li>';
      return '<li><button class="rx-open" data-act="rx-list" data-k="' + k + '" data-slug="' + esc(slug) + '"><span>' + RXN[k] + ' <b>' + j.count + '</b></span><small>一覧を見る</small></button></li>';
    }).join('');
  }
  function fillRx() {
    var box = document.querySelector('[data-rx-slug]'); if (!box) return;
    var slug = box.getAttribute('data-rx-slug'), c = RXC[slug];
    if (c && c !== 'loading') { rxPaint(box, slug, c); return; }
    if (c === 'loading') return;
    RXC[slug] = 'loading';
    Promise.all(C.REACT_KINDS.map(function (k) { return rxFetch(slug, k).catch(function () { return null; }); })).then(function (rs) {
      RXC[slug] = rs;
      var now = document.querySelector('[data-rx-slug="' + slug + '"]'); if (now) rxPaint(now, slug, rs);
    });
  }
  function rxListSheet(slug, k) {
    openSheet('<h2 class="sheet-t">' + RXN[k] + '</h2><div id="rxList"><p class="faint">読み込み中…</p></div><button class="btn quiet block" data-act="close-sheet">閉じる</button>');
    rxFetch(slug, k, true).then(function (j) {
      var l = document.getElementById('rxList'); if (!l) return;
      if (!j || !j.ok || typeof j.count !== 'number') { l.innerHTML = '<p class="faint">読み込めませんでした。</p><button class="btn line small" data-act="rx-list" data-k="' + k + '" data-slug="' + esc(slug) + '">再読み込み</button>'; return; }
      var n = j.names || [];
      l.innerHTML = '<p class="faint">' + RXN[k] + ' ' + j.count + '人</p>' + (n.length ? '<ul class="rx-names">' + n.map(function (x) { return '<li>' + (x.slug ? '<a href="#/p/' + esc(x.slug) + '" data-act="close-sheet-go">' + esc(x.name) + '</a>' : esc(x.name)) + '</li>'; }).join('') + '</ul>' + (n.length < j.count ? '<p class="faint">名前の公開を許可した人だけ表示しています。</p>' : '') : '<p class="faint">公開されている名前はありません。</p>');
    }).catch(function () { var l = document.getElementById('rxList'); if (l) l.innerHTML = '<p class="faint">読み込めませんでした。</p>'; });
  }
  function render() {
    if (!S) return;
    var r = route();
    var rkey = r.name === 'profile' ? 'me' : r.name;
    if (rkey !== UI.lastKey) { UI.previewAs = ''; UI.edit = false; UI.autoImpNow = UI.lastKey === undefined ? UI.autoImpNow : false; }
    UI.lastKey = rkey;
    syncBadges();
    // 配色は画面を描く前に決める（ページの持ち主のテーマ。明るい配色なら元素の色も濃い方へ）
    var owner = r.name === 'p' ? C.personBySlug(S, r.arg) : (guest() ? null : me());
    if (owner && r.name === 'p' && !C.publicProfile(S, owner.id, guest() ? undefined : S.me)) owner = null;
    applyPageTheme(owner);
    var gate = P2_ROUTES[r.name];
    var out = gate && !F(gate) ? phase2Gate() : V[r.name](r.arg);
    if (!out) return;
    var unread = 0;
    if (!guest()) { var ib = C.inbox(S, S.me); unread = ib.starsReceived.filter(function (x) { return !starSent(S.me, x.from); }).length + ib.invitesReceived.filter(function (i) { return !i.reply; }).length; }
    if (out.accent) document.documentElement.style.setProperty('--ac', out.accent);
    var tab = TAB_OF[r.name];
    if (!F('search')) tab = TAB1[r.name] || '';
    var newRx = !guest() && F('reactions') && !F('interaction') && r.name !== 'connect' ? C.reactionCards(S, S.me, 'in', 'all').list.filter(function (c) { return ['star', 'heart'].some(function (k) { return c[k] && !C.rowSeen(S, S.me, k, c.id); }); }).length : 0;
    var bar = '<header class="appbar">' + (out.back ? '<a class="icon-btn" href="' + esc(out.back) + '" aria-label="戻る">' + I.back + '</a><span class="title">' + esc(out.title) + '</span>' :
      '<a class="brand" href="#/' + (guest() ? 'card' : 'me') + '">星縁</a>' + (LIVE.on ? '' : '<button class="demo-tag" data-act="demo-menu" aria-label="デモの操作">DEMO・' + esc(guest() ? 'はじめての人' : me().name) + '</button>') + '<span class="sp"></span>') +
      (F('interaction') ? '<a class="icon-btn" href="#/connect/' + (unread ? 'stars' : 'friends') + '" aria-label="お知らせ' + (unread ? '（' + unread + '件）' : '') + '">' + I.bell + (unread ? '<span class="pip"></span>' : '') + '</a>' : '') +
      (['buy', 'login', 'setup', 'shop'].indexOf(r.name) < 0 && C.flagOn(S, 'shop') ? '<a class="icon-btn" href="#/shop" aria-label="ショップ">' + I.bag + '</a>' : '') +
      '<a class="icon-btn" href="#/settings" aria-label="設定">' + I.gear + '</a></header>';
    var nav = '<nav class="tabbar" aria-label="メニュー"><div class="in">' +
      (F('search') ? [['me', 'マイページ', I.user], ['card', '旅人カード', I.card], ['search', '旅人を探す', I.compass], ['connect', 'つながり', I.users]] : [['me', '私のページ', I.user], ['archive', '私の記録', I.book], ['connect', 'つながり' + (newRx ? '<i class="tab-dot" aria-label="新着あり"></i>' : ''), I.users], ['shop', 'ショップ', I.bag]]).filter(function (t) { return t[0] !== 'connect' || F('interaction') || F('reactions'); }).map(function (t) {
        return '<a href="#/' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '"' + (tab === t[0] ? ' aria-current="page"' : '') + '>' + t[2] + '<span>' + t[1] + '</span></a>';
      }).join('') + '</div></nav>';
    var noNav = (r.name === 'me' && !!UI.previewAs) || (guest() && r.name === 'p');   // 公開時の見え方では下のメニューを出さない
    // 自分のページ：上の「編集」が見えなくなったら、下のメニューのすぐ上に小さく出す
    var fab = r.name === 'me' && !guest() && !UI.previewAs ? '<button class="fab-edit" data-act="edit-mode" aria-pressed="' + !!UI.edit + '">' + (UI.edit ? '✓ 完了' : '✎ 編集') + '</button>' : '';
    root.innerHTML = '<div class="shell' + (noNav ? ' nonav' : '') + '">' + bar + out.body + '</div>' + fab + (noNav ? '' : nav);
    var kept = render.keep;
    if (!render.keep) window.scrollTo(0, 0);
    render.keep = false;
    // LIVE：「私の記録」は今のマイページ（記録・購入・納品の処理をそのまま使う）
    if (LIVE.on) Array.prototype.forEach.call(root.querySelectorAll('a[href^="#/archive"],a[href^="#/records"],a[href^="#/history"]'), function (a) { a.setAttribute('href', '/mypage'); });
    connSeenObserve(); writeUnlock();
    paintSheet();
    syncFab(); fillRx(); cxAfter(kept); etiCtaWatch();
  }
  // 画面の上端にいちばん近いブロックを基準に、描き直しの前後で同じ位置に戻す（編集の出し入れで高さが変わっても、見ていた項目に戻る）
  function anchorBlock() {
    var top = 0;
    ['.appbar', '.pf-bar.edit-bar'].forEach(function (q) { var e = document.querySelector(q); if (e) top = Math.max(top, e.getBoundingClientRect().bottom); });
    var list = document.querySelectorAll('[data-sec-id]'), hold = null;
    for (var i = 0; i < list.length; i++) {
      var rc = list[i].getBoundingClientRect();
      if (rc.top >= top - 4 && rc.top < window.innerHeight * 0.6) return { id: list[i].getAttribute('data-sec-id'), y: rc.top };
      if (rc.top < top && rc.bottom > top + 24) hold = { id: list[i].getAttribute('data-sec-id'), y: rc.top };
    }
    return hold;
  }
  // つながり：描き直しても、キーボード・読み上げの位置を失わない
  function focusSel() {
    var a = document.activeElement; if (!a || !root.contains(a)) return '';
    if (a.id) return '#' + a.id;
    var c = a.closest('.cx-card'), q = c && c.id ? '[id="' + c.id + '"] ' : '', act = a.getAttribute('data-act');
    if (act) return q + '[data-act="' + act + '"]' + ['data-to', 'data-v', 'data-d', 'data-kind'].map(function (k) { var v = a.getAttribute(k); return v ? '[' + k + '="' + v + '"]' : ''; }).join('');
    return q && a.classList[0] ? q + '.' + a.className.trim().split(/\s+/).join('.') : '';
  }
  function rerenderKeep() {
    var y = window.scrollY, an = anchorBlock(), fk = cxOn() ? focusSel() : '';
    render.keep = true; render(); window.scrollTo(0, y);
    if (fk && !UI.sheet) { var fe = root.querySelector(fk); if (fe && !fe.disabled) fe.focus({ preventScroll: true }); }
    if (an) {
      // 画像の読み込みで上の高さが変わっても、見ていた項目の位置に合わせ直す（1.5秒まで）
      var until = Date.now() + 1500, fix = function () {
        if (Date.now() > until) return;
        var el = document.querySelector('[data-sec-id="' + an.id + '"]'); if (!el) return;
        var top = 0; ['.appbar', '.pf-bar.edit-bar'].forEach(function (q) { var e = document.querySelector(q); if (e) top = Math.max(top, e.getBoundingClientRect().bottom); });
        window.scrollBy(0, el.getBoundingClientRect().top - Math.max(an.y, top + 8));
      };
      fix();
      Array.prototype.forEach.call(document.querySelectorAll('.shell img'), function (im) { if (!im.complete) im.addEventListener('load', fix, { once: true }); });
    }
    syncFab(); fillRx();
  }
  function syncFab() {
    var fab = document.querySelector('.fab-edit'); if (!fab) return;
    var top = document.querySelector('.pf-bar [data-act="edit-mode"]'), show = true;
    if (top) { var rc = top.getBoundingClientRect(); show = rc.bottom < 60 || rc.top > window.innerHeight; }
    fab.classList.toggle('on', show);
  }
  window.addEventListener('scroll', function () { var a = document.querySelector('.appbar'); if (a) a.classList.toggle('scrolled', window.scrollY > 4); syncFab(); }, { passive: true });

  // ---------- 操作 ----------
  // 旅の仲間になった時（指示書 v3.0 の見本04）。はじめて成立した時だけ。解除後の成立し直し・同じ相手の2回目は、短い知らせだけ
  function mutualFirst(id) {
    var k = 'sc_mutual_v1:' + S.me, l = []; try { l = JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { l = []; }
    if (!Array.isArray(l)) l = []; if (l.indexOf(id) >= 0) return false;
    try { localStorage.setItem(k, JSON.stringify(l.concat([id]).slice(-300))); } catch (e) { /* 続ける */ } return true;
  }
  function becameFriends(id) {
    var o = person(id), st = pairEntry(id), on = cxOn(); UI.newMutual = id; mlog('mutual_created', {});
    if (!mutualFirst(id)) { toast(o.name + 'さんと旅の仲間になりました'); return; }
    var pp = cxPub(id) || o, v = C.personView(S, S.me, id, { common: 3 }), solo = C.soloPair(S, S.me, id), open = st.k === 'open';
    var go = st.k === 'read' ? '<a class="btn block mu-go" href="' + esc(st.href || '#/pair/' + o.slug) + '" data-act="close-sheet-go">相性レポートを読む' + I.chev + '</a>' :
      open || st.k === 'pending' ? (on ? '<button class="btn block mu-go" data-pp="mutual" data-act="pair-open" data-src="mutual" data-to="' + esc(id) + '">' : '<a class="btn block mu-go" data-pp="mutual" href="#/connect" data-act="mutual-pair" data-to="' + esc(id) + '">') + (open ? '相性を確かめる' : '決済状況を確認') + I.chev + (on ? '</button>' : '</a>') + (open ? '<p class="mu-n">有料レポート · 内容と価格を確認</p>' : '') : '';
    var askX = LIVE.on && !me().xAsked && !xInfo(me()).h; if (askX) commit(function (s) { return C.setX(s, s.me, s.me, { asked: true }); });   // 一度だけ。閉じた後・非表示・削除の後は出さない
    if (on) pxHist(id);
    openSheet('<div class="mu"><button class="px-x" data-act="close-sheet">閉じる</button><p class="mu-en" lang="en">' + I.spark + 'COMPANIONS' + I.spark + '</p>' +
      '<h2 class="sheet-t">旅の仲間に<wbr>なりました</h2>' + duo(id) + duoNames(id) + (v && v.lead ? '<p class="mu-c">' + esc(v.lead.text) + '。</p>' : '') +
      '<div class="cx-r1">' + xBtn(pp, id, 'mutual') + '<a class="cxb prof" href="#/p/' + esc(o.slug) + '" data-act="close-sheet-go" aria-label="' + esc(o.name) + 'さんのプロフィールを見る">プロフィール' + I.chev + '</a></div>' + (askX ? '<button class="btn quiet block" data-act="x-edit">あなたのXも相手に知らせる</button>' : '') +
      (go ? '<div class="mu-pair">' + (open ? '<h3>' + (solo ? '二人の心地よい距離感は？' : '初めてのマルチ、どう誘う？') + '</h3><p>二人の行動や価値観から、関わり方のヒントを。</p>' : '') + go + '</div>' : '') + '</div>'); cxShown(document.getElementById('sheet'));
  }
  function act(el) {
    var a = el.getAttribute('data-act'), to = el.getAttribute('data-to'), id = el.getAttribute('data-id');
    var r;
    if (a === 'close-sheet') { if (cxOn()) { closeSheet(true); cxFocusBack(); cxPopState(); } else closeSheet(); return; }
    if (a === 'rx-list') { rxListSheet(el.getAttribute('data-slug'), el.getAttribute('data-k')); return; }
    if (a === 'rx-retry') { var bx = document.querySelector('[data-rx-slug]'); if (bx) { delete RXC[bx.getAttribute('data-rx-slug')]; fillRx(); } return; }
    if (a === 'mutual-pair') { UI.afterGo = to; closeSheet(true); location.hash = '#/connect'; return; }
    if (a === 'close-sheet-go') { closeSheet(true); location.hash = el.getAttribute('href') || '#/me'; return; }
    if (a === 'ptag-more') { UI.ptOpen = UI.ptOpen === id ? null : id; rerenderKeep(); return; }
    if (a === 'ptag-edit') { var mp = me(); UI.ptDraft = { tags: (mp.ptags || []).slice(), show: mp.ptagsShow === true || !(mp.ptags || []).length, q: '', g: '', swap: null, last: null }; openSheet(ptagSheet()); return; }
    if (a && a.indexOf('ptag-') === 0 && UI.ptDraft) {
      var d = UI.ptDraft, i = +id;
      if (a === 'ptag-pick') {
        var at = d.tags.indexOf(id);
        if (at >= 0) { d.last = d.tags.slice(); d.tags.splice(at, 1); d.swap = null; }
        else if (d.tags.length >= C.PTAG_MAX) d.swap = id;
        else { d.last = d.tags.slice(); d.tags.push(id); }
      } else if (a === 'ptag-swap-do' && d.swap) { d.last = d.tags.slice(); d.tags[i] = d.swap; d.swap = null; }
      else if (a === 'ptag-swap-cancel') d.swap = null;
      else if (a === 'ptag-undo' && d.last) { d.tags = d.last; d.last = null; }
      else if (a === 'ptag-del') { d.last = d.tags.slice(); d.tags.splice(i, 1); }
      else if (a === 'ptag-move') { var j = i + (+to); if (j >= 0 && j < d.tags.length) { d.last = d.tags.slice(); var t = d.tags[i]; d.tags[i] = d.tags[j]; d.tags[j] = t; } }
      else if (a === 'ptag-clear') { d.q = ''; d.g = ''; }
      else if (a === 'ptag-group') { d.g = id; d.q = ''; }
      else if (a === 'ptag-back') d.g = '';
      else if (a === 'ptag-save') {
        var sh = document.getElementById('ptShow'); if (sh) d.show = !!sh.checked;
        var res = commit(function (st) { return C.setProfileTags(st, st.me, st.me, { tags: d.tags, show: d.show }); });
        if (res && res.ok === false) { toast(res.error === 'too_many' ? '新しく足すときは合計' + C.PTAG_MAX + '件までです。先に外してから足してください。' : '保存できませんでした。選んだタグは残っています。'); return; }
        UI.ptDraft = null; closeSheet(true); rerenderKeep(); toast('プロフィールタグを保存しました'); return;
      }
      ptagRepaint(false); return;
    }

    if (a === 'demo-menu') { demoMenu(); return; }
    if (a === 'card-edit') { if (STANDALONE) toast('カードの作成画面は Preview 版（/traveler）で開けます。'); else location.href = cardEditHref(me()); return; }
    if (a === 'maker') { toast('カードの作成画面は Preview 版（/traveler）で開けます。'); return; }
    if (a === 'reset') {
      if (!confirm('この端末のデモを初期状態に戻します（他の人には影響しません）。')) return;
      try { localStorage.removeItem(STORE_KEY); } catch (e) { /* 続ける */ }
      S = fresh(); save(); UI.edit = false; toast('初期化しました'); go('#/card'); return;
    }
    if (a === 'heart') {
      if (needAuth(location.hash)) return;
      // v6.2：初めての共感は確認を挟む（名前が届くこと・公開人数に入ること・一覧に名前を出すかは本人が選ぶ。初期は出さない）
      if (!heartOk()) { heartSheet(to); return; }
      r = commit(function (s) { return C.sendHeart(s, s.me, to, undefined, { showName: true }); });
      if (r.ok && !r.duplicate) { rxDrop(to); whenSent(function () { track('heart_sent', { source: route().name }); toast(F('interaction') ? 'ハートを送りました' : '「共感した」を伝えました'); }); }
      else toast(r.ok ? '今日は送り済みです' : errText(r.error));
    } else if (a === 'star' && !F('interaction')) {
      if (needAuth(location.hash)) return;
      // 届いたスターへの返信はそのまま。新しく送る時は理由を添えるシートを開く
      // 第37回：返すと旅の仲間になる。確定の前に、相性解析が使えるようになることを短く伝える
      if (starSent(to, S.me) && !starSent(S.me, to)) {
        var rp = person(to);
        openSheet('<div class="star-sheet"><p class="kicker">' + I.starF + ' スターを返す</p><h2 class="sheet-t">' + esc(rp.name) + 'さんと旅の仲間になります</h2>' +
          '<p class="faint pair-note">旅の仲間になると、お互いに二人の相性解析（有料・詳細比較）が利用できるようになります。設定の「旅の仲間との相性解析」で止められます。</p>' +
          '<p class="rx-pubnote">' + esc(RX_PUBLIC_NOTE) + '旅の仲間になると、二人のページの「旅の仲間」にも名前が出ます。</p>' +
          '<button class="btn block" data-act="star-reply-go" data-to="' + esc(to) + '">' + I.star + 'スターを返す</button><button class="btn quiet block" data-act="close-sheet">やめる</button></div>');
        return;
      }
      if (starSent(S.me, to)) { toast('送り済みです'); return; }
      starSheet(to, el.getAttribute('data-reason') || ''); return;
    } else if (a === 'star') {
      if (needAuth(location.hash)) return;
      var op = opId(); r = commit(function (s) { return C.sendStar(s, s.me, to, op); });
      if (r.ok && !r.duplicate) track('star_sent', { source: route().name, kind: r.reply ? 'reply' : 'new' });
      if (r.ok && r.mutual && !r.duplicate) { track('companion_made', {}); rerenderKeep(); becameFriends(to); return; }
      toast(r.ok ? (r.duplicate ? '送り済みです' : r.reply ? 'スターを返しました（無料）' : F('interaction') ? 'スターを送りました' : '「仲良くしたい」を伝えました（今日はあと ' + r.left + ' 人）') : errText(r.error));
    } else if (a === 'toggle-like') {
      if (needAuth(location.hash)) return;
      r = commit(function (s) { return C.toggleLike(s, s.me, el.getAttribute('data-like')); });
      toast(r.ok ? (r.joined ? '自分のページに加えました' : '自分のページから外しました') : errText(r.error));
    } else if (a === 'buy') {
      var op2 = opId(); r = commit(function (s) { return C.startPurchase(s, s.me, to, op2); });
      if (!r.ok) toast(errText(r.error));
      else if (r.already) { toast('購入済みです'); go('#/report/' + r.purchase.id); return; }
      else if (r.purchase) { go('#/checkout/' + r.purchase.id); return; }
    } else if (a === 'pair-allow') {
      var on15 = el.getAttribute('data-on') === '1';
      r = commit(function (s) { return C.setPairAllow(s, s.me, to, on15); });
      toast(r.ok ? (on15 ? '詳細比較を許可しました。いつでも取り消せます。' : '許可を取り消しました') : errText(r.error)); rerenderKeep(); return;
    } else if (a === 'rep-buy') { repBuy(el); return;
    } else if (a === 'rep-retry') { rerenderKeep(); return;
    } else if (a === 'rep-accept') {
      var rOn = el.getAttribute('aria-pressed') !== 'true'; el.disabled = true;
      liveApi('report-accept', { on: rOn }).then(function (x) { if (!x.j || !x.j.ok) throw new Error('accept'); toast(rOn ? '会員が購入できるようにしました' : '新しい購入を止めました'); return liveLoad().then(rerenderKeep); }).catch(function () { el.disabled = false; toast('保存できませんでした。もう一度お試しください。'); }); return;
    } else if (a === 'pair-buy-live') { livePairBuy(el); return;
    } else if (a === 'pair-buy') {
      var op15 = opId(); r = commit(function (s) { return C.pairStart(s, PAIR, s.me, to, op15); });
      if (!r.ok) { toast(errText(r.error)); render(); return; }
      if (r.already) { toast('購入済みです'); go('#/pairreport/' + r.purchase.id); return; }
      var pid15 = r.purchase.id;
      track('checkout_started', { product: 'pair_report', value_jpy: C.PAIR_PRICE_JPY });
      commit(function (s) { var p = (s.pairPurchases || []).filter(function (x) { return x.id === pid15; })[0]; if (p) p.paying = true; return { state: s }; });
      render(); setTimeout(function () { deliverPair(pid15, 'evt_' + pid15); }, 1500); return;
    } else if (a === 'pair-webhook') { deliverPair(id, el.getAttribute('data-evt')); return; }
    else if (a === 'pair-cancel') { r = commit(function (s) { return C.pairCancel(s, id, s.me); }); toast(r.ok ? 'キャンセルしました' : errText(r.error)); render(); return; }
    else if (a === 'pair-share') {
      r = commit(function (s) { return C.pairSetShare(s, s.me, id, el.getAttribute('data-on') === '1'); });
      toast(r.ok ? (r.shared ? 'お二人とも選んだので、相手も読めます' : '保存しました') : errText(r.error)); rerenderKeep(); return;
    } else if (a === 'pair-invite') {
      if (needAuth(location.hash)) return;
      var tk = randToken(); r = commit(function (s) { return C.createPairInvite(s, s.me, tk); });
      if (!r.ok) { toast(errText(r.error)); return; }
      track('invite_created', { product: 'pair_report' });
      var url = location.origin + location.pathname + '#/pairinvite/' + tk;
      openSheet('<h2 class="sheet-t">友達を診断に招く</h2><p class="faint">このリンクを、あなたから友達に送ってください（' + C.PAIR_INVITE_DAYS + '日間有効）。星縁から自動で送ることはありません。</p><p class="ib-text">' + esc(url) + '</p>' +
        '<p class="faint">友達が無料の元素診断を受け、アカウントを作り、比べてよいと選ぶと、二人の相性解析が使えるようになります。リンクに回答や個人情報は入っていません。</p>' +
        '<div class="row"><button class="btn line" data-act="close-sheet">閉じる</button><button class="btn" data-act="copy-url" data-t="' + esc(url) + '">' + ICOPY + 'リンクをコピー</button></div>');
      return;
    } else if (a === 'copy-url') { copyText(el.getAttribute('data-t'), 'コピーしました'); return; }
    else if (a === 'pay') {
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
    else if (a === 'live-card-up') { liveCardUp(el); return; }
    else if (a === 'live-logout') { if (REAL.client) REAL.client.auth.signOut().then(function () { location.href = '/'; }); return; }
    else if (a === 'logout') { commit(function (s) { s.guest = true; return { state: s }; }); if (REAL.client && REAL.user) { REAL.client.auth.signOut(); REAL.user = null; } toast('ログアウトしました'); go('#/card'); return; }
    else if (a === 'gal-del') { var gf = document.getElementById('secForm'); UI.draft = readSec(gf).gallery; UI.draft.splice(+el.getAttribute('data-i'), 1); secEditor('gallery'); return; }
    else if (a === 'demo-link') { toast('デモのリンクです（外部には移動しません）'); return; }
    else if (a === 'compat-hint') { toast('相手のページの「相性を見る」から開けます'); return; }
    else if (a === 'edit-mode') { UI.edit = !UI.edit; UI.previewAs = ''; rerenderKeep(); return; }
    else if (a === 'preview-cycle') { UI.edit = false; UI.previewAs = !UI.previewAs ? 'public' : UI.previewAs === 'public' ? 'linked' : UI.previewAs === 'linked' ? 'connected' : ''; toast(UI.previewAs === 'public' ? 'URLを開いた人の見え方' : UI.previewAs === 'linked' ? '相互リンクの人からの見え方' : UI.previewAs === 'connected' ? '旅の仲間からの見え方' : '自分の表示に戻しました'); rerenderKeep(); return; }
    else if (a === 'sec-edit') { UI.draft = null; secEditor(el.getAttribute('data-sec')); return; }
    else if (a === 'pair-requote') { render(); return; }
    else if (a === 'conn-info') {
      openSheet('<h2 class="sheet-t">つながりについて</h2>' + meaningBox() + '<p class="faint">「今日の星縁」は、紹介に載せている人の公開情報だけから、1日に最大3人を選びます（日本時間の午前0時に更新・無料）。人気や購入の有無では選びません。ハートやスターを自動で送ることはありません。紹介されたくない時は、設定の「' + (LIVE.on ? '「つながり」の紹介に載せる' : '今日の星縁で紹介される') + '」をオフにできます。</p>' +
        '<p class="faint">「仲良くしたい」は1日' + (S.starDailyLimit || 3) + '人まで（今日はあと' + starsLeft() + '人・返信は数えません）。「共感」は1日' + S.heartDailyLimit + '回まで（今日はあと' + heartsLeftToday() + '回）。</p><p class="faint">送った反応は「届いた反応」の「送った反応」から取り消せます。取り消しても、その日の回数は戻りません。旅の仲間になった後のスターは取り消せません。</p><button class="btn line block" data-act="close-sheet">閉じる</button>'); return;
    }
    else if (/^cx-|^pair-open$/.test(a || '') && cxAct(a, el, to)) return;
    else if (a === 'withdraw') {
      var wk = el.getAttribute('data-kind'), wp = person(to);
      if (!confirm((wk === 'star' ? 'スター' : 'ハート') + 'を取り消します。' + wp.name + 'さんの記録からも消えます（その日の回数は戻りません）。')) return;
      r = commit(function (s) { return C.withdrawReaction(s, s.me, wk, to); });
      if (r.ok) whenSent(function () { toast('取り消しました'); }); else toast(r.error === 'mutual' ? '旅の仲間になった後は取り消せません' : errText(r.error)); rerenderKeep(); return;
    }
    // 第36回：相手の共有した解析
    else if (a === 'sh-login') { needAuth('#/shared/' + el.getAttribute('data-slug')); return; }
    else if (a === 'sh-age') { commit(function (s) { return C.demoVerifyAge(s, s.me); }); toast('年齢確認を済ませました（デモ）'); rerenderKeep(); return; }
    else if (a === 'sh-try') {
      var tel = el.getAttribute('data-shel'), tslug = el.getAttribute('data-slug');
      mlog('try_on', { entry: 'sample', product: 'shared_basic' });
      if (STANDALONE) { toast('このファイルではカード作成を開けません。Preview で試せます'); return; }
      writeUnlock(); location.href = '/traveler.html?try=' + encodeURIComponent(tel + ':3') + '&back=' + encodeURIComponent('/seien.html#/shared/' + tslug); return;
    }
    else if (a === 'sh-pay') {
      var pslug = el.getAttribute('data-slug'), pp2 = C.personBySlug(S, pslug);
      UI.shIdem = UI.shIdem || {}; if (!UI.shIdem[pslug]) UI.shIdem[pslug] = 'idem_' + S.me + '_' + pp2.id + '_' + Date.now();
      r = commit(function (s) { return C.createOrder(s, ETI, s.me, pp2.id, 'shared_basic', UI.shIdem[pslug]); });
      if (!r.ok) { toast(shReason(r.error)); rerenderKeep(); return; }
      mlog('checkout_start', { entry: 'confirm', product: 'shared_basic', value_jpy: r.order.amountJPY });
      var oid = r.order.id; go('#/shareddone/' + oid);
      // テスト決済の通知（検証済みの想定）。少し遅れて届く
      setTimeout(function () { commit(function (s) { var o = (s.orders || []).filter(function (x) { return x.id === oid; })[0]; return o ? C.paymentEvent(s, ETI, { id: 'evt_' + oid, type: 'paid', order: oid, amountJPY: o.amountJPY, currency: 'JPY', env: 'test' }) : {}; }); writeUnlock(); if (route().name === 'shareddone') render(); }, 900);
      return;
    }
    else if (a === 'sh-recheck') { commit(function (s) { return C.reconcile(s, ETI, s.clockMin | 0); }); writeUnlock(); render(); return; }
    else if (a === 'sh-fb') { commit(function (s) { return C.setPurchaseFeedback(s, s.me, el.getAttribute('data-id'), el.getAttribute('data-v')); }); mlog('purchase_reason', {}); toast('ありがとうございます'); rerenderKeep(); return; }
    else if (a === 'sh-usebg') {
      var bel = el.getAttribute('data-shel'), bid = el.getAttribute('data-bid');
      var cap = C.bgCaps(S, S.me, shRecords())[bel] || 1;
      commit(function (s) { var x = C.setBgChoice(s, s.me, s.me, shRecords(), bel, cap); if (x.ok && bid) x = C.markBenefitSeen(x.state, s.me, bid); return x; });
      mlog('background_applied', { bg_added: 'yes' }); writeUnlock();
      if (STANDALONE) { toast(shBgLabel(bel, cap) + 'を選びました'); rerenderKeep(); return; }
      location.href = '/traveler.html?bg=' + encodeURIComponent(bel); return;
    }
    else if (a === 'sh-benefit-close') { commit(function (s) { return C.markBenefitSeen(s, s.me, el.getAttribute('data-bid')); }); rerenderKeep(); return; }
    else if (a === 'sh-draft') { var dk = el.getAttribute('data-k'); UI.shDraft = UI.shDraft || {}; var cur0 = C.shareConsentOf(S, S.me, dk); UI.shDraft[dk] = !(dk in UI.shDraft ? UI.shDraft[dk] : (cur0 ? cur0.status === 'on' : dk === 'shared_basic')); rerenderKeep(); return; }
    else if (a === 'sh-consent-save') {
      var share = el.getAttribute('data-v') === '1', errs = [];
      ['shared_basic', 'shared_full'].forEach(function (pk) {
        var c0 = C.shareConsentOf(S, S.me, pk), want = share && (UI.shDraft && pk in UI.shDraft ? UI.shDraft[pk] : (c0 ? c0.status === 'on' : pk === 'shared_basic')) && C.SHARED_PRODUCTS[pk].priceJPY > 0;
        if (want && c0 && c0.status === 'on' && !C.shareNeedsReview(S, ETI, S.me, pk)) return;
        if (!want && (!c0 || c0.status === 'off') && !share) { var x0 = commit(function (s) { return C.setShareConsent(s, ETI, s.me, s.me, pk, false, {}); }); return x0; }
        var x = commit(function (s) { return C.setShareConsent(s, ETI, s.me, s.me, pk, want, { confirmed: true, terms: C.SHARE_TERMS_VERSION }); });
        if (!x.ok) errs.push(x.error);
        else mlog(want ? 'consent_saved' : 'consent_revoked', { product: pk });
      });
      UI.shDraft = null; toast(errs.length ? '保存できない項目がありました（' + errs.join('・') + '）' : share ? '共有の設定を保存しました' : '共有せずに保存しました'); rerenderKeep(); return;
    }
    else if (a === 'p2-print') { mlog('pair_pdf', {}); p3OpenAll(); window.print(); return; }
    else if (a === 'p3-jump') { p3Jump(el.getAttribute('data-to')); return; }
    else if (a === 'p3-back') { p3Back(); return; }
    else if (a === 'p3-top') { var t0 = document.getElementById('p3-result'); if (t0) { t0.scrollIntoView({ block: 'start' }); var h0 = t0.querySelector('.p4-h') || t0.querySelector('.p3-q'); if (h0) { h0.setAttribute('tabindex', '-1'); h0.focus({ preventScroll: true }); } } return; }
    else if (a === 'p3-copy') { p3Copy(el); return; }
    else if (a === 'adm-price') { var pk = el.getAttribute('data-k'), pd = +el.getAttribute('data-d'); commit(function (s) { return C.setTestPrice(s, 'admin', pk, ((s.testPrices || {})[pk] | 0) + pd); }); rerenderKeep(); return; }
    else if (a === 'adm-flag') { var fk = el.getAttribute('data-k'); commit(function (s) { return C.setFlag(s, 'admin', fk, !C.flagOn(s, fk)); }); rerenderKeep(); return; }
    else if (a === 'adm-reconcile') { r = commit(function (s) { return C.reconcile(s, ETI, s.clockMin | 0); }); toast('照合：納品 ' + (r.fixed || []).length + ' 件・要対応 ' + (r.alerts || []).length + ' 件'); rerenderKeep(); return; }
    // 第36回：つながり
    else if (a === 'shop-pay') {
      if (UI.paying) return;   // 連打で二重に注文・課金しない
      var kshop = el.getAttribute('data-key'), tshop = { subject: el.getAttribute('data-sub') || '', record: el.getAttribute('data-rec') || '', code: el.getAttribute('data-code') || '' }, fshop = el.getAttribute('data-from') || '';
      var o0 = offerOf(kshop, tshop), p0 = +(el.getAttribute('data-price') || 0);   // 支払い直前に見積を取り直す
      if ((o0.status !== 'buyable' && o0.status !== 'pending') || (o0.priceJPY | 0) !== p0) {
        UI.buyChanged = o0.status === 'owned' ? 'すでに購入済みです。支払いは行っていません。' : (o0.status === 'buyable' || o0.status === 'pending') ? '価格または対象が変わりました（税込 ' + yenT(o0.priceJPY) + '）。新しい内容を確認してから、もう一度押してください。支払いは行っていません。' : '購入できる状態ではなくなりました（' + shopReason(o0.reason) + '）。支払いは行っていません。';
        rerenderKeep(); return;
      }
      UI.paying = true; mlog('buy_press', { entry: fshop || 'direct', product: kshop + (o0.upgrade ? '_upgrade' : '') });
      r = commit(function (s) { return C.shopStart(s, shopCtx(), s.me, kshop, tshop, opId()); });
      if (!r.ok) { UI.paying = false; toast(r.error === 'owned' ? '購入済みです' : shopReason(r.error)); render(); return; }
      var kd = r.kind, kid = r.id;
      el.disabled = true; el.textContent = '支払いを確認しています…';
      setTimeout(function () {
        var pr = commit(function (s) { return C.shopPay(s, shopCtx(), kd, kid, 'evt_' + kid); });
        UI.paying = false;
        if (!pr.ok && !pr.duplicate) { toast(errText(pr.error)); }
        else if (pr.ok && !pr.duplicate) mlog('paid', { entry: fshop || 'direct', product: kshop + (o0.upgrade ? '_upgrade' : ''), value_jpy: o0.priceJPY | 0 });
        if (kd === 'theme') writeUnlock();   // カードの作成画面へ所有を渡す（Preview・同じ端末）
        go(kd === 'shared' ? '#/shareddone/' + kid : kd === 'pair' ? '#/pairreport/' + kid : kd === 'type' ? '#/tr/' + tshop.code : kd === 'theme' ? '#/themedone/' + kid : '#/bought/' + kid);
      }, 900);
      return;
    }
    else if (a === 'sh-recheck') { rerenderKeep(); return; }
    else if (a === 'theme-go') { writeUnlock(); location.href = el.getAttribute('href'); return; }   // 第45回：作成画面へ所有を渡してから移動
    else if (a === 'sh-zoom') { openZoom(el.getAttribute('data-set'), +el.getAttribute('data-i'), el); return; }
    else if (a === 'sh-zoom-close') { closeZoom(); return; }
    else if (a === 'sh-zoom-go') { openZoom(UI.zoomSet, (UI.zoomI | 0) + (+el.getAttribute('data-d'))); return; }
    else if (a === 'sh-recs') { recSheet(el.getAttribute('data-w')); return; }
    else if (a === 'sh-lrecs') { liveRecSheet(el.getAttribute('data-w')); return; }
    else if (a === 'sc-recheck') { if (!liveSnapFetch(true)) toast('私の記録を開けませんでした。'); return; }
    else if (a === 'sh-pick-rec') { closeSheet(true); location.replace(el.getAttribute('href')); return; }
    else if (a === 'sh-pairpick') { UI.pairPick = el.getAttribute('data-slug') || ''; pairPicker(UI.pairPick); return; }
    else if (a === 'sh-pp') { UI.pairPick = el.getAttribute('data-slug'); pairPicker(UI.pairPick); var fb = document.querySelector('#sheet [data-slug="' + UI.pairPick + '"]'); if (fb) fb.focus(); return; }
    else if (a === 'sh-pp-go') { UI.pairPick = ''; closeSheet(true); go(el.getAttribute('href')); return; }
    else if (a === 'type-el') { UI.typeEl = el.getAttribute('data-v') || ''; rerenderKeep(); return; }
    else if (a === 'star-reply-go') { closeSheet(true); doStar(to, '', route().name, { showName: true, mateName: true }); return; }
    else if (a === 'heart-go') {
      var show = true;   // 追補v2 §2：案内を見たうえで送る反応は、表示名を公開一覧に出す
      try { localStorage.setItem('sc_heart_ok_v2', '1'); } catch (e) { /* 次回も案内を出すだけ */ }
      closeSheet(true);
      r = commit(function (s) { return C.sendHeart(s, s.me, to, undefined, { showName: show }); });
      if (r.ok) rxDrop(to);
      if (r.ok && !r.duplicate) whenSent(function () { track('heart_sent', { source: route().name }); toast('「共感した」を伝えました'); });
      else toast(r.ok ? '今日は送り済みです' : errText(r.error));
      rerenderKeep(); return;
    }
    else if (a === 'pair-optout') { r = commit(function (s) { return C.setPairOptOut(s, s.me, !C.pairOptedOut(s, s.me)); }); toast(C.pairOptedOut(S, S.me) ? '旅の仲間との相性解析を止めました' : '旅の仲間との相性解析を受け付けます'); rerenderKeep(); return; }
    else if (a === 'talk') { talkSheet(to); return; }
    else if (a === 'talk-copy') { var tp = C.talkPlan(S, S.me, to); if (tp.ok) { mlog('talk_open', {}); copyText(tp.line, '誘い文をコピーしました。自分の言葉に直して送ってください。'); } return; }
    else if (a === 'dissolve') {
      var dp = person(to); if (!confirm(dp.name + 'さんとの「旅の仲間」を解除します。相手には通知しません。もう一度仲間になるには、二人ともスターを送り直す必要があります。')) return;
      r = commit(function (s) { return C.dissolveCompanion(s, s.me, to); }); closeSheet(true); toast(r.ok ? '解除しました' : errText(r.error)); rerenderKeep(); return;
    }
    else if (a === 'x-edit') { xSheet(); return; }
    else if (a === 'x-del') { r = commit(function (s) { return C.setX(s, s.me, s.me, { x: '' }); }); toast(r.ok ? 'Xの登録を削除しました' : errText(r.error)); if (r.ok) { closeSheet(true); rerenderKeep(); } return; }
    else if (a === 'x-clear') { var xw = el.closest('.xf-box').querySelector('.xf'); xw.querySelector('[name="sns_x"]').value = ''; xw.querySelector('.xf-e').textContent = ''; xw.querySelector('.xf-m').hidden = true; el.hidden = true; return; }
    else if (a === 'x-appeal') { openSheet('<form id="appealForm"><h2 class="sheet-t">異議を申し立てる</h2><p class="faint">このXがご自身のものだと分かる説明を書いてください。身分証・DMの画像・パスワードは不要です。</p><label class="field"><span>説明 <em>300字まで</em></span><textarea name="note" rows="4" maxlength="300" required></textarea></label><p class="rp-err" role="alert"></p><button class="btn block" type="submit">送る</button><button type="button" class="btn quiet block" data-act="close-sheet">やめる</button></form>'); return; }
    else if (a === 'rep-send') { reportSend(el); return; }
    else if (a === 'rep-edit') { reportSheet(UI.rep.to, UI.rep); return; }
    else if (a === 'mod-tab') { UI.mod = { done: el.getAttribute('data-v') === '1' }; rerenderKeep(); return; }
    else if (a === 'mod') {
      var mdo = el.getAttribute('data-do'), mta = document.querySelector('[data-memo="' + id + '"]');
      if ((mdo === 'hold' || mdo === 'remove') && !window.confirm(mdo === 'hold' ? 'このXのリンクを、全部の画面で表示しないようにします。' : 'このXの登録を消し、同じXの載せ直しも止めます。')) return;
      el.disabled = true; liveApi('mod-act', { id: id, act: mdo, memo: mta ? mta.value : '' }).then(function (x) { toast(x.j && x.j.ok ? '保存しました' : errText(x.j && x.j.error)); UI.mod.list = null; rerenderKeep(); }, function () { el.disabled = false; toast('通信できませんでした。'); }); return;
    }
    else if (a === 'x-contact') {
      var xp = person(el.getAttribute('data-to')), xpp = C.publicProfile(S, xp.id, viewerId()) || {}, xh = C.xHandleOf(xpp);
      track('x_contact_click', { source: route().name, placement: el.getAttribute('data-xp') || 'profile' });
      if (xp.sample || STANDALONE || !xh) { if (xp.sample) sampleNotice(xp); else toast(xh ? 'X（' + xh + '）を開きます（このファイルでは移動しません）' : 'X のアカウントが載っていません'); return; }
      window.open('https://x.com/' + encodeURIComponent(xh.slice(1)), '_blank', 'noopener,noreferrer'); return;
    }
    else if (a === 'ib-copy') { var ibx = C.icebreaker(S, S.me, el.getAttribute('data-to')); if (ibx) { track('icebreaker_copy', { source: 'profile' }); copyText(ibx.text, '例文をコピーしました。X で、自分の言葉に直して送ってください。'); } return; }
    else if (a === 'welcome-edit') { interactionEditor(); return; }
    else if (a === 'wel-row') { if (!UI.welDraft) return; welSync(); var wk2 = el.getAttribute('data-k'); UI.welOpen = UI.welOpen === wk2 ? '' : wk2; welPaint(['wel-row', wk2]); return; }
    else if (a === 'wel-pick') { if (!UI.welDraft) return; welSync(); var pk = el.getAttribute('data-k'); UI.welDraft.welcome[pk] = el.getAttribute('data-v'); UI.welOpen = ''; welPaint(['wel-row', pk]); return; }
    else if (a === 'wel-care') { if (!UI.welDraft) return; welSync(); var cv = el.getAttribute('data-v'), ci = UI.welDraft.care.indexOf(cv); if (ci >= 0) UI.welDraft.care.splice(ci, 1); else UI.welDraft.care.push(cv); UI.welDraft.care = C.CARE_OPTS.filter(function (c) { return UI.welDraft.care.indexOf(c) >= 0; }); welPaint(); return; }
    else if (a === 'wel-more') { if (!UI.welDraft) return; welSync(); UI.welMore = !UI.welMore; welPaint(); return; }
    else if (a === 'shared-edit') { UI.avaQuick = true; UI.quickDraft = null; avaSheet(); return; }   // v6.3：全体の入力フォームはやめ、名前の欄の「プロフィールを編集」へ
    else if (a === 'setup-back') { var si = C.SETUP_STEPS.indexOf(UI.setupStep); UI.setupStep = C.SETUP_STEPS[Math.max(0, si - 1)]; render(); return; }
    else if (a === 'setup-skip') { UI.skipSocial = true; UI.setupStep = 'design'; track('setup_step', { mode: 'welcome_skipped' }); render(); return; }
    else if (a === 'setup-later') { toast('保存しました。マイページからいつでも公開できます。'); go('#/me'); return; }
    else if (a === 'add-sec') { addBlockSheet(el.hasAttribute('data-after') ? +el.getAttribute('data-after') : null); return; }
    else if (a === 'ext-link') {
      var u = el.getAttribute('data-url'), hst = C.urlHost(u);
      var pg = route(), owner = pg.name === 'p' ? C.personBySlug(S, pg.arg) : null;
      if (STANDALONE || (owner && owner.sample)) { toast('外部サイト（' + hst + '）へのリンクです。見本のため移動しません。'); return; }
      if (confirm('外部サイトへ移動します：' + hst)) window.open(u, '_blank', 'noopener,noreferrer');
      return;
    }
    else if (a === 'blk-add') {
      var kd = el.getAttribute('data-kind'), aft = UI.addAfter;
      r = commit(function (s) { return C.addBlock(s, s.me, s.me, kd, aft === null || aft === undefined ? undefined : aft); });
      if (!r.ok) { toast(errText(r.error)); return; }
      track('block_added', { kind: kd });
      closeSheet(true); rerenderKeep();
      if (kd !== 'divider') { UI.bdraft = null; blockEditor(r.block); }
      return;
    }
    else if (a === 'blk-edit') { UI.bdraft = null; blockEditor(el.getAttribute('data-sec')); return; }
    else if (a === 'blk-del') { if (!confirm('このブロックを削除します。')) return; r = commit(function (s) { return C.removeBlock(s, s.me, s.me, el.getAttribute('data-sec')); }); closeSheet(true); toast(r.ok ? '削除しました' : errText(r.error)); rerenderKeep(); return; }
    else if (a === 'blk-row' || a === 'blk-rowdel') {
      syncDraft(); var an = el.getAttribute('data-arr'), dd = UI.bdraft.d;
      dd[an] = dd[an] || [];
      if (a === 'blk-row') dd[an].push({}); else dd[an].splice(+el.getAttribute('data-i'), 1);
      blockEditor(UI.bdraft.id); return;
    }
    else if (a === 'design-open') { designSheet(); return; }
    else if (a === 'edit-menu') { editMenuSheet(); return; }
    else if (a === 'theme-pick') { var tp = el.getAttribute('data-v'); UI.themeDraft = tp === C.pageTheme(me()).theme ? '' : tp; rerenderKeep(); designSheet(); return; }
    else if (a === 'theme-apply') {
      var ta = UI.themeDraft; if (!ta) return;
      r = commit(function (s) { return C.setDesign(s, s.me, s.me, { theme: ta }); });
      UI.themeDraft = '';
      if (!r.ok) { toast(errText(r.error)); rerenderKeep(); designSheet(); return; }
      track('theme_changed', { mode: ta }); toast('「' + C.DESIGN_OPTIONS.theme[ta] + '」を適用しました'); rerenderKeep(); designSheet(); return;
    }
    else if (a === 'design') {
      var dk = el.getAttribute('data-k'), dv = el.getAttribute('data-v'), pt = {}; pt[dk] = dv;
      r = commit(function (s) { return C.setDesign(s, s.me, s.me, pt); });
      if (!r.ok) { toast(errText(r.error)); return; }
      if (dk === 'theme') track('theme_changed', { mode: dv });
      if (dk === 'cover' && ((dv === 'portrait' && !me().avatar) || (dv === 'banner' && !me().banner))) toast('画像を選ぶと表紙になります（それまでは旅人カード）');
      rerenderKeep(); if (route().name !== 'setup') designSheet(); return;
    }
    else if (a === 'starter-open') { starterSheet(); return; }
    else if (a === 'starter') {
      var sk = el.getAttribute('data-k');
      if (!confirm('「' + C.STARTERS[sk].ja + '」の見た目と並びにします。書いた内容は消えません。')) return;
      r = commit(function (s) { return C.applyStarter(s, s.me, s.me, sk); });
      if (r.ok) { track('template_applied', { kind: sk }); UI.edit = true; closeSheet(true); toast('当てはめました。空のブロックは、書くまで公開されません。'); rerenderKeep(); } else toast(errText(r.error));
      return;
    }
    else if (a === 'intro-make') {
      var qf = el.closest('form'), ans = {};
      C.INTRO_QUESTIONS.forEach(function (Q) { var inp = qf.elements['iq_' + Q.id]; if (inp && inp.value.trim()) ans[Q.id] = inp.value; });
      var txt = C.composeIntro(ans, { oshi: (me().oshi || [])[0] || '' });
      if (!txt) { toast('答えたい質問を1つ以上選んでください'); return; }
      if (qf.elements.about.value.trim() && qf.elements.about.value.trim() !== txt && !confirm('いまの自己紹介を、作った文章に置き換えます。')) return;
      qf.elements.about.value = txt; track('intro_composed', { kind: String(Object.keys(ans).length) });
      toast('文章にしました。確かめて、自由に書き直してください。'); qf.elements.about.focus(); return;
    }
    else if (a === 'param-edit') { paramSheet(); return; }
    else if (a === 'row-add' || a === 'row-del') {
      var f = document.getElementById('secForm'), sec = f.getAttribute('data-sec'), cur = sec === 'links' ? readSec(f)._rows : readSec(f)[sec];
      if (a === 'row-add') cur.push(sec === 'links' ? { t: 'link', kind: 'other', label: '', handle: '' } : { kind: 'other', title: '', note: '' });
      else cur.splice(+el.getAttribute('data-i'), 1);
      UI.draft = cur; secEditor(sec); return;
    }
    else if (a === 'wl-toggle' || a === 'wl-nophoto') {
      var fw = document.getElementById('secForm'), rw = readSec(fw)._rows, iw = +el.getAttribute('data-i'), cw = rw[iw];
      if (a === 'wl-nophoto') cw.media = '';
      else if (cw.t === 'link') rw[iw] = { t: 'work', kind: cw.kind === 'youtube' || cw.kind === 'twitch' ? 'video' : cw.kind === 'blog' ? 'guide' : 'other', title: cw.label && cw.label !== C.urlHost(cw.handle) ? cw.label : '', note: '', url: /^https?:/i.test(cw.handle) ? cw.handle : '', media: '' };
      else rw[iw] = { t: 'link', kind: guessKind(cw.url) || 'other', label: cw.title, handle: cw.url };
      UI.draft = rw; secEditor('links'); return;
    }
    else if (/^block-(up|down|hide|show)$/.test(a)) { moveBlock(a, +el.getAttribute('data-i')); return; }
    else if (a === 'share') {
      var sp = C.personBySlug(S, el.getAttribute('data-slug'));
      if (sp && sp.id === S.me && !guest()) { if (!F('interaction')) shareMenu(); else go('#/published'); return; }
      copyText(publicUrl(sp), 'ページの URL をコピーしました'); return;
    }
    else if (a === 'card-menu') { cardMenu(); return; }
    else if (a === 'copy') { copyText(publicUrl(me()), 'コピーしました', el); return; }
    else if (a === 'share-native') { var mn = me(); try { navigator.share({ title: mn.name + 'のページ', url: publicUrl(mn) }).catch(function () {}); } catch (e2) { copyText(publicUrl(mn), 'URL をコピーしました'); } return; }
    else if (a === 'fc-add') { favAdd(); return; }
    else if (a === 'open-shared') { go('#/me'); setTimeout(sharedEditor, 60); return; }
    else if (a === 'fc-del') { var it = el.closest('.fc-item'); if (it) it.remove(); return; }
    else if (a === 'copy-text') { copyText(el.getAttribute('data-text'), 'コピーしました'); return; }
    else if (a === 'png') { savePng(me()); return; }
    else if (a === 'share-x') { if (needAuth('#/me')) return; cardShare(); return; }
    else if (a === 'cs-go') { csGo(); return; }
    else if (a === 'cs-open') { csOpenX(); return; }
    else if (a === 'cs-save') { csSave(); return; }
    else if (a === 'cs-retry') { csPrepare(); return; }
    else if (a === 'cs-up') { csUpload(); return; }
    else if (a === 'cs-text') { copyText(csText(), 'コピーしました', el); return; }
    else if (a === 'cs-native') { csNative(); return; }
    else if (a === 'preview-public') { closeSheet(true); UI.edit = false; UI.previewAs = 'public'; if (route().name !== 'me') { go('#/me'); return; } rerenderKeep(); return; }
    else if (a === 'preview-end') { UI.previewAs = ''; rerenderKeep(); return; }
    else if (a === 'preview-noop') { toast('見え方の確認中です（自分には送れません）'); return; }
    else if (a === 'add-start') { UI.edit = true; UI.previewAs = ''; rerenderKeep(); addBlockSheet(null); return; }
    else if (a === 'rec-report') { track('report_open', { kind: el.getAttribute('data-kind'), source: 'archive' }); go('#/reports'); return; }
    else if (a === 'like-pick') { if (needAuth('#/me')) return; likePicker(); return; }
    else if (a === 'like-tap') {
      var lv = el.getAttribute('data-v'), li = UI.likeDraft.indexOf(lv);
      if (li >= 0) UI.likeDraft.splice(li, 1);
      else { if (UI.likeDraft.length >= C.LIKES_MAX) { toast('好きなものは' + C.LIKES_MAX + '個まで選べます'); return; } UI.likeDraft.push(lv); }
      Array.prototype.forEach.call(document.querySelectorAll('.lk[data-v="' + lv.replace(/"/g, '\\"') + '"]'), function (b) { b.classList.toggle('on', li < 0); b.setAttribute('aria-pressed', String(li < 0)); });
      likePaint(); return;
    }
    else if (a === 'like-free') {
      var fi = document.getElementById('lpFree'), fv = (fi.value || '').trim().slice(0, 20);
      if (!fv) return;
      if (UI.likeDraft.indexOf(fv) < 0) { if (UI.likeDraft.length >= C.LIKES_MAX) { toast('好きなものは' + C.LIKES_MAX + '個まで選べます'); return; } UI.likeDraft.push(fv); var own = document.getElementById('lpOwn'); if (own) own.insertAdjacentHTML('beforeend', '<button type="button" class="lk on" data-act="like-tap" data-v="' + esc(fv) + '" aria-pressed="true">' + lg('pen') + '<span>' + esc(fv) + '</span></button>'); }
      fi.value = ''; likePaint(); return;
    }
    else if (a === 'like-save') {
      var lk = UI.likeDraft.slice();
      r = commit(function (s) { return C.setShared(s, s.me, s.me, { likes: lk }); });
      if (!r.ok) { toast(errText(r.error)); return; }
      cardWriteBack(); track('block_added', { kind: 'likes', source: 'picker' }); closeSheet(true); toast(lk.length ? '好きなものを' + lk.length + '個のせました' : '保存しました'); rerenderKeep(); return;
    }
    else if (a === 'battle-pick') { if (needAuth('#/me')) return; battlePicker(); return; }
    else if (a === 'play-tap') {
      var pon = el.getAttribute('aria-pressed') !== 'true';
      if (pon && document.querySelectorAll('[data-act="play-tap"][aria-pressed="true"]').length >= C.PLAY_MAX) { toast('原神で好きなことは' + C.PLAY_MAX + 'つまでです（選んだものはそのままです）'); return; }
      el.setAttribute('aria-pressed', String(pon)); return;
    }
    else if (a === 'jump') { e.preventDefault(); var jt = document.getElementById(el.getAttribute('data-to')); if (jt) jt.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    else if (a === 'bt-tap') {
      var bon = el.getAttribute('aria-pressed') !== 'true';
      if (bon && document.querySelectorAll('.bt-pick .bt[aria-pressed="true"]').length >= C.BATTLE_MAX) { toast(C.BATTLE_MAX + 'つまで選べます'); return; }
      el.setAttribute('aria-pressed', String(bon)); el.classList.toggle('on', bon); return;
    }
    else if (a === 'bt-save') {
      var ids = Array.prototype.map.call(document.querySelectorAll('.bt-pick .bt[aria-pressed="true"]'), function (b) { return b.getAttribute('data-v'); });
      if (ids.length > C.BATTLE_MAX) { toast('残したい' + C.BATTLE_MAX + 'つを選んでください'); return; }
      r = commit(function (s) { return C.setBattle(s, s.me, s.me, ids); });
      if (!r.ok) { toast(errText(r.error)); return; }
      cardWriteBack();
      track('block_added', { kind: 'battle', source: 'picker' }); closeSheet(true); toast('保存しました'); rerenderKeep(); return;
    }
    else if (a === 'pslot') { UI.pk = +el.getAttribute('data-k'); partyRefresh(); var q = document.getElementById('cpQ'); if (q) q.scrollIntoView({ block: 'center' }); return; }
    else if (a === 'pk-clear') { var ck = +el.getAttribute('data-k'); if (UI.pd.lead === UI.pd.members[ck]) UI.pd.lead = ''; UI.pd.members[ck] = ''; UI.pk = ck; partyRefresh(); return; }
    else if (a === 'pk-lead') { var ln = el.getAttribute('data-n'); UI.pd.lead = UI.pd.lead === ln ? '' : ln; UI.awaken = UI.pd.lead; partyRefresh(); UI.awaken = ''; if (UI.pd.lead) track('party_lead', { source: 'editor' }); return; }
    else if (a === 'pk-pick') {
      // 同じ人は二度入らない：選択中の名前を押すと外れる。新しい名前は選んでいる枠（なければ空いている枠）へ
      var nm = el.getAttribute('data-n'), at = UI.pd.members.indexOf(nm);
      if (at >= 0) { UI.pd.members[at] = ''; UI.pk = at; if (UI.pd.lead === nm) UI.pd.lead = ''; }
      else { var slot = UI.pk != null && UI.pk >= 0 && !UI.pd.members[UI.pk] ? UI.pk : firstEmpty(UI.pd); if (slot < 0) { toast('4人まで選べます。外してから選んでください'); return; } UI.pd.members[slot] = nm; UI.pk = firstEmpty(UI.pd); }
      partyRefresh(); return;
    }
    else if (a === 'party-edit') { if (needAuth('#/me')) return; partyEditor(el.hasAttribute('data-i') ? +el.getAttribute('data-i') : null); return; }
    else if (a === 'party-del') {
      if (!confirm('この編成を削除します。')) return;
      var pl = (me().parties || []).slice(); pl.splice(UI.partyIdx, 1);
      var pmn = me().partyMain | 0; if (pmn >= UI.partyIdx && pmn > 0) pmn--;
      r = commit(function (s) { return C.setParties(s, s.me, s.me, pl, pmn); });
      closeSheet(true); toast(r.ok ? '削除しました' : errText(r.error)); rerenderKeep(); return;
    }
    else if (a === 'uid-edit') { if (needAuth('#/me')) return; UI.uidVis = null; UI.uidDraft = null; uidEditor(); return; }
    else if (a === 'uid-grant') {
      var gto = el.getAttribute('data-to'), gon = el.getAttribute('aria-pressed') !== 'true';
      var uf0 = document.getElementById('uidForm'), keepU = uf0 ? uf0.elements.uid.value : null;
      r = commit(function (s) { return gon ? C.grant(s, s.me, gto, 'uid') : C.revoke(s, s.me, gto, 'uid'); });
      if (!r.ok) { toast(errText(r.error)); return; }
      uidEditor(); var uf1 = document.getElementById('uidForm'); if (uf1 && keepU != null) uf1.elements.uid.value = keepU; return;
    }
    else if (a === 'block-menu') { blockMenu(+el.getAttribute('data-i')); return; }
    else if (a === 'publish-now') { if (needAuth('#/me')) return; publishConfirm(); return; }
    else if (a === 'close-sheet-go') { closeSheet(true); go(el.getAttribute('href')); return; }
    else if (a === 'publish-go') {
      if (needAuth('#/me')) return;
      var pxf = document.getElementById('pubXForm'), pxd = pxf ? xRead(pxf) : {};
      if (!pxd) { pxf.querySelector('[data-act="x-clear"]').hidden = false; return; }   // 形が違う時は公開せず、直すか外すかを選んでもらう
      r = commit(function (s) { var a0 = xApply(s, pxd); return a0.ok ? C.completeSetup(a0.state, s.me, s.me) : a0; });
      if (!r.ok) { toast(errText(r.error)); return; }
      track('setup_done', { source: 'auto' }); if (r.first) track('profile_published', { source: 'mypage' });
      closeSheet(true); rerenderKeep(); toast('公開しました'); shareMenu(); return;
    }
    else if (a === 'wel-quick') {
      var wk = el.getAttribute('data-k'), wp = {}; wp[wk] = (me().welcome || {})[wk] === 'yes' ? '' : 'yes';
      r = commit(function (s) { return C.setWelcome(s, s.me, s.me, wp); });
      if (!r.ok) toast(errText(r.error)); rerenderKeep(); return;
    }
    else if (a === 'star-reason') {
      Array.prototype.forEach.call(el.parentNode.querySelectorAll('.reason'), function (b) { b.setAttribute('aria-pressed', String(b === el)); });
      var rv = el.getAttribute('data-r'), pv = document.getElementById('rsPrev'); if (pv) pv.textContent = rv ? '「' + C.STAR_REASONS[rv] + '」' : '';
      return;
    }
    else if (a === 'star-send') {
      var sel2 = document.querySelector('.star-sheet .reason[aria-pressed="true"]');
      doStar(el.getAttribute('data-to'), sel2 ? sel2.getAttribute('data-r') : '', 'sheet', { showName: true, mateName: true }); return;
    }
    else if (a === 'proof-pub') {
      var prid = el.getAttribute('data-rec'), pon = el.getAttribute('aria-pressed') !== 'true';
      r = commit(function (s) { return C.setProofPublic(s, s.me, s.me, recordsOf(s.me), prid, pon); });
      if (!r.ok) { toast(errText(r.error)); return; }
      toast(pon ? 'ページに飾りました' : 'ページから外しました'); rerenderKeep(); return;
    }
    else if (a === 'mm-open') { mmSheet(UI.mmPerson); return; }
    else if (a === 'proof') { proofSheet(el.getAttribute('data-owner'), el.getAttribute('data-rec')); return; }
    else if (a === 'proof-edit') { if (needAuth(location.hash)) return; proofEditSheet(); return; }
    else if (a === 'ava-menu') { UI.avaQuick = false; UI.quickHl = null; avaSheet(); return; }
    else if (a === 'prof-quick') { UI.avaQuick = true; UI.quickDraft = null; avaSheet(); return; }
    else if (a === 'fav-edit') { favSheet(); return; }
    else if (a === 'elb-edit') { elbSheet(); return; }
    else if (a === 'basic-edit') { basicSheet(); return; }
    else if (a === 'play-edit') { playSheet(); return; }
    else if (a === 'care-edit') { careSheet(); return; }
    else if (a === 'crop-reset') { UI.crop = { x: 50, y: 50, z: 100 }; cropPaint(); return; }
    else if (a === 'crop-save') { cropSave(); return; }
    else if (a === 'memorial') { memorialSheet(); return; }
    else if (a === 'spot-edit') { spotSheet(); return; }
    else if (a === 'ag-edit') { UI.avaQuick = true; avaSheet(); return; }
    else if (a === 'intro-edit') { introSheet(); return; }
    else if (a === 'games-edit') { gamesSheet(); return; }
    else if (a === 'hl-edit') { hlSheet(); return; }
    else if (a === 'mood-edit' || a === 'weekly-edit') { moodSheet(); return; }
    else if (a === 'together-edit') { togetherSheet(); return; }
    else if (a === 'together-compose') { var tf = document.getElementById('togForm'), cmp = C.composeTogether(me()); tf.elements.text.value = cmp.text; return; }
    else if (a === 'talk-copy') { track('talk_copy', {}); copyText(el.getAttribute('data-t'), 'コピーしました。X で、自分の言葉に直して送ってください。'); return; }
    else if (a === 'val-sug') { var vf = document.getElementById('secForm'); if (vf) { vf.elements['val_' + el.getAttribute('data-i')].value = el.getAttribute('data-t'); var cb = vf.elements['vshow_' + el.getAttribute('data-i')]; if (cb && vf.querySelectorAll('input[name^="vshow_"]:checked').length < C.VALUES_SHOW_MAX) cb.checked = true; } return; }
    else if (a === 'hl-sug') {
      var fm8 = document.getElementById('hlForm'); if (!fm8) return;
      for (var i8 = 0; i8 < C.HL_MAX; i8++) { var t8 = fm8.elements['hlt' + i8]; if (t8 && !t8.value.trim()) { t8.value = el.getAttribute('data-t'); hlSetIcon(i8, el.getAttribute('data-i')); break; } }
      hlPreview(); return;
    } else if (a === 'hl-pick') {
      var gi = el.getAttribute('data-i'), gg = document.getElementById('hlg' + gi), open8 = gg && gg.hidden;
      Array.prototype.forEach.call(document.querySelectorAll('.hl-grid'), function (x) { x.hidden = true; });
      Array.prototype.forEach.call(document.querySelectorAll('.hl-pick'), function (x) { x.setAttribute('aria-expanded', 'false'); });
      if (gg && open8) { gg.hidden = false; el.setAttribute('aria-expanded', 'true'); var on8 = gg.querySelector('.hl-opt.on') || gg.querySelector('.hl-opt'); if (on8) on8.focus(); }
      return;
    } else if (a === 'hl-icon') {
      var ii = el.getAttribute('data-i'); hlSetIcon(ii, el.getAttribute('data-k'));
      var g8 = document.getElementById('hlg' + ii); if (g8) g8.hidden = true;
      var pb = document.querySelector('.hl-pick[data-i="' + ii + '"]'); if (pb) { pb.setAttribute('aria-expanded', 'false'); pb.focus(); }
      return;
    } else if (a === 'hl-del') {
      var fd = document.getElementById('hlForm'), di = el.getAttribute('data-i'); if (!fd) return;
      fd.elements['hlt' + di].value = ''; hlPreview(); return;
    } else if (a === 'mood-set') {
      var mk = el.getAttribute('data-k') || '';
      var rm8 = commit(function (s) { return C.setMood(s, s.me, s.me, mk); });
      if (rm8.ok) { track('mood_set', { mood: mk || 'none' }); if (mk) mlog('weekly_updated', {}); toast(mk ? '今の気分を「' + C.MOODS[mk] + '」にしました' : '気分を出さないようにしました'); closeSheet(true); } else toast(errText(rm8.error));
      rerenderKeep(); return;
    }
    else if (a === 'ava-clear' || a === 'banner-clear') {
      quickKeep();
      var ra = commit(function (s) { return C.setAvatar(s, s.me, s.me, a === 'ava-clear' ? { clear: true } : { clearBanner: true }); });
      toast(ra.ok ? (a === 'ava-clear' ? '元素の印に戻しました' : '背景を外しました') : errText(ra.error)); rerenderKeep(); avaSheet(); return;
    } else if (a === 'spot-set') {
      var spx = {}; spx[el.getAttribute('data-k')] = el.getAttribute('data-v') || '';
      var rs7 = commit(function (s) { return C.setSpot(s, s.me, s.me, spx); });
      toast(rs7.ok ? '保存しました' : errText(rs7.error)); rerenderKeep(); spotSheet(); return;
    }
    else if (a === 'proof-toggle') {
      var rid = el.getAttribute('data-rec'), on = el.getAttribute('aria-pressed') !== 'true';
      r = commit(function (s) { return C.setProofPublic(s, s.me, s.me, recordsOf(s.me), rid, on); });
      if (!r.ok) { toast(errText(r.error)); return; }
      proofEditSheet(); rerenderKeep(); return;
    }
    else if (a === 'proof-main') {
      var rm2 = commit(function (s) { return C.setProofMain(s, s.me, s.me, recordsOf(s.me), el.getAttribute('data-rec')); });
      if (!rm2.ok) { toast(errText(rm2.error)); return; }
      proofEditSheet(); rerenderKeep(); return;
    }
    else if (a === 'visitor-card') { track('visitor_card_cta', { from: 'profile' }); if (STANDALONE) { toast('カードの作成画面は Preview 版（/traveler）で開けます。'); return; } location.href = el.getAttribute('href'); return; }
    else if (a === 'eti-recheck') { etiRecheck(); return; }
    else if (a === 'eti-go') {   // リンク（/）の移動はそのまま。診断を保存した後、結果の画面から私のページへ戻れるように、このタブに印だけ残す
      if (UI.px && cxOn()) { cxUi().back = UI.px.id; cxSave(); }
      try { sessionStorage.setItem(ETI_RETURN_KEY, el.getAttribute('data-src') === 'connect' ? 'connect' : '1'); localStorage.setItem('sc_eti_from', JSON.stringify({ s: el.getAttribute('data-src') === 'connect' ? 'connect' : 'me', at: Date.now() })); } catch (e2) { /* 続ける */ }
      track('diagnosis_click', { kind: 'element', source: el.getAttribute('data-src') === 'connect' ? 'seien_connect_undiagnosed' : 'seien_mypage_undiagnosed' });
      if (STANDALONE) return;
      location.href = '/'; return;
    }
    else if (a === 'proof-go') {
      var stp = el.getAttribute('data-step'), knd = el.getAttribute('data-kind');
      track('proof_cta', { kind: knd, mode: stp });
      track(stp === 'diagnose' ? 'diagnosis_click' : 'analysis_click', { kind: knd, source: 'proof' });
      if (STANDALONE) { toast(stp === 'diagnose' ? '診断は Preview 版のトップから受けられます。' : '既存のマイページの購入画面へ進みます（このファイルでは移動しません）。'); return; }
      location.href = stp === 'diagnose' ? (knd === 'jagan' ? '/jagan/' : '/') : '/mypage.html';
      return;
    }
    else if (a === 'tr-buy') {
      if (needAuth(location.hash)) return;
      var op5 = opId();
      r = commit(function (s) { return C.typeReportStart(s, s.me, to, op5); });
      if (r.ok && r.purchase) { track('type_report_checkout', { product: 'eti_type_report', value_jpy: r.purchase.amountJPY }); go('#/trbuy/' + r.purchase.id); return; }
      if (r.error === 'owned') { go('#/tr/' + r.code); return; }
      toast(errText(r.error));
    } else if (a === 'tr-pay') {
      el.disabled = true;
      setTimeout(function () {
        var p = S.typeReports.filter(function (x) { return x.id === id; })[0];
        var rr = commit(function (s) { return C.typeReportConfirm(s, id, 'evt_' + id, p ? p.amountJPY : 0); });
        if (rr.ok) { track('type_report_purchase', { product: 'eti_type_report', value_jpy: p.amountJPY }); toast('購入が確定しました'); go('#/tr/' + p.typeCode); }
        else { toast(errText(rr.error)); render(); }
      }, 900);
      return;
    } else if (a === 'tr-cancel') { r = commit(function (s) { return C.typeReportCancel(s, id, s.me); }); toast(r.ok ? 'キャンセルしました' : errText(r.error)); }
    else if (a === 'eti-buy') {
      if (needAuth(location.hash)) return;
      var op3 = opId(), prod = el.getAttribute('data-product');
      r = commit(function (s) { return C.etiStartPurchase(s, ETI, s.me, to, prod, op3); });
      if (r.ok && r.purchase) { track('eti_checkout', { product: prod }); go('#/etibuy/' + r.purchase.id); return; }
      toast(errText(r.error));
    } else if (a === 'eti-pay') {
      el.disabled = true;
      commit(function (s) { var p = s.etiPurchases.filter(function (x) { return x.id === id; })[0]; if (p) p.paying = true; return { state: s }; });
      render();
      setTimeout(function () {
        var p = S.etiPurchases.filter(function (x) { return x.id === id; })[0];
        var rr = commit(function (s) { var q = s.etiPurchases.filter(function (x) { return x.id === id; })[0]; if (q) delete q.paying; return C.etiConfirm(s, ETI, id, 'evt_' + id, p ? p.amountJPY : 0); });
        if (rr.ok) { track('eti_purchase', { product: p.product, value_jpy: p.amountJPY }); toast('購入が確定しました'); go('#/eti/' + person(p.subject).slug); }
        else { toast(errText(rr.error)); render(); }
      }, 1500);
      return;
    } else if (a === 'eti-cancel') { r = commit(function (s) { return C.etiCancel(s, id, s.me); }); toast(r.ok ? 'キャンセルしました' : errText(r.error)); }
    else if (a === 'eti-start') { r = commit(function (s) { return C.setEtiConsent(s, s.me, s.me, 'paid', true, s.eti.consentVersion); }); toast(r.ok ? '有料の提供を始めました' : errText(r.error)); }
    else if (a === 'eti-stop') { if (!confirm('有料のETI情報の提供を停止します。新しい購入は止まり、購入済みの人への表示も止まります。')) return; r = commit(function (s) { return C.setEtiConsent(s, s.me, s.me, 'paid', false); }); toast(r.ok ? '提供を停止しました' : errText(r.error)); }
    else if (a === 'subscribe') { var op4 = opId(); r = commit(function (s) { return C.subscribe(s, s.me, C.tokyoDay(), op4); }); if (r.ok && !r.duplicate) track('subscription_started', { product: 'discovery', value_jpy: C.PRODUCTS.discovery.priceJPY }); toast(r.ok ? '会員になりました（模擬）' : errText(r.error)); }
    else if (a === 'sub-cancel') { if (!confirm('解約します。期間の終わりまでは使えます。')) return; r = commit(function (s) { return C.cancelSubscription(s, s.me); }); toast(r.ok ? '解約しました' : errText(r.error)); }
    else if (a === 'dtime') { UI.s.dtime = !UI.s.dtime; UI.s.dpage = 0; }
    else if (a === 'dpage') { UI.s.dpage += 1; }
    else if (a === 'save-search') { r = commit(function (s) { return C.saveSearch(s, s.me, { mode: UI.s.dmode, time: UI.s.dtime }); }); toast(r.ok ? (r.duplicate ? '保存済みです' : '条件を保存しました') : errText(r.error)); }
    else if (a === 'member-unlock') {
      r = commit(function (s) { return C.memberUnlock(s, s.me, to, C.tokyoDay()); });
      if (r.ok) { if (r.consumed) track('compatibility_purchase', { source: 'member' }); go('#/resonance/' + person(to).slug); return; }
      toast(errText(r.error));
    }
    else if (a === 'safety') { safetySheet(to); return; }
    else if (a === 'mute') { var on = !C.isMuted(S, S.me, to); commit(function (s) { return C.mute(s, s.me, to, on); }); if (LIVE.on) { try { localStorage.setItem('sc_hide_v1:' + S.me, JSON.stringify(S.mutes.filter(function (x) { return x.by === S.me; }).map(function (x) { return x.target; }).slice(-300))); } catch (e) { /* 続ける */ } } closeSheet(true); rerenderKeep(); toast(on ? '非表示にしました' : '非表示を解除しました'); return; }
    else if (a === 'block') {
      var isB = S.blocks.some(function (b) { return b.by === S.me && b.target === to; });
      if (!isB && !confirm(person(to).name + 'さんをブロックします。お互いのページが見えなくなり、旅の仲間・見せる情報も止まります。')) return;
      commit(function (s) { return isB ? C.unblock(s, s.me, to) : C.block(s, s.me, to); }); closeSheet(true);
      toast(isB ? 'ブロックを解除しました' : 'ブロックしました'); if (!isB) { go('#/search'); return; }
    }
    else if (a === 'report-open') { reportSheet(to); return; }
    else if (a === 'admin') { r = commit(function (s) { return C.adminAction(s, id, el.getAttribute('data-do')); }); toast(r.ok ? '対応を記録しました' : errText(r.error)); }
    else if (a === 'unlink') { r = commit(function (s) { return C.unlink(s, s.me, to); }); toast(r.ok ? '相互リンクを解除しました' : errText(r.error)); }
    else if (a === 'equip') {
      var c = C.cosmetic(id), cur = equippedOf(S.me)[c.kind] === id;
      r = commit(function (s) { return cur ? C.unequip(s, s.me, c.kind) : C.equip(s, s.me, id); }); toast(r.ok ? (cur ? '外しました' : '公開ページに使いました') : errText(r.error));
    }
    else if (a === 'cos-buy') {
      var cc = C.cosmetic(id);
      if (!confirm(cc.name + '（' + yen(cc.priceJPY) + '）をテスト決済の模擬で購入します。実際の請求は起きません。')) return;
      var op5 = opId(); r = commit(function (s) { return C.buyCosmetic(s, s.me, id, op5); });
      if (r.ok) track('cosmetic_purchase', { kind: cc.kind, value_jpy: cc.priceJPY });
      toast(r.ok ? '購入しました（模擬）' : errText(r.error));
    }
    else if (a === 'pray') { r = commit(function (s) { return C.pray(s, s.me); }); toast(r.ok ? (r.duplicate ? '重なったため、星の欠片を1つ受け取りました' : (C.cosmetic(r.item) || {}).name + 'を受け取りました') : errText(r.error)); }
    rerenderKeep();
  }
  function moveBlock(a, i) {
    var blocks = me().blocks.map(function (b) { return { id: b.id, show: b.show }; });
    var j = a === 'block-up' ? i - 1 : a === 'block-down' ? i + 1 : i;
    if (a === 'block-up' || a === 'block-down') {
      // 表示は領域ごと。見えている順で、同じ領域の隣と入れ替える（領域はまたがない）
      var ord = C.groupByArea(blocks, me().custom).filter(function (x) { return x.show; }), at = -1;
      ord.forEach(function (x, k) { if (x.idx === i) at = k; });
      var nb = ord[at + (a === 'block-up' ? -1 : 1)];
      if (at < 0 || !nb || nb.area !== ord[at].area) { closeSheet(true); toast('「' + C.AREAS[ord[at] ? ord[at].area : 'about'] + '」の' + (a === 'block-up' ? '先頭' : '最後') + 'です'); return; }
      j = nb.idx; var t = blocks[j]; blocks[j] = blocks[i]; blocks[i] = t;
    }
    if (a === 'block-hide') blocks[i].show = false;
    if (a === 'block-show') blocks[i].show = true;
    var r = commit(function (s) { return C.setProfile(s, s.me, s.me, { blocks: blocks }, PROF.options); });
    var bc = me().custom && me().custom[blocks[i].id], bl = bc ? blockTitle(bc) : (PROF.options.blocks[blocks[i].id] || 'ブロック');
    closeSheet(true);
    if (a === 'block-show') toast(bl + 'を加えました');
    else if (a === 'block-hide') toast(bl + 'を隠しました（ブロックを追加から戻せます）');
    if (r.ok) rerenderKeep();
  }
  // コピー：できた時だけ msg を出す。できない時は、押したボタンの下に全文を選べる形で出す
  function copyText(t, msg, el) {
    var ng = function () {
      if (!el || !el.parentNode) { prompt('コピーしてください', t); return; }
      var box = el.parentNode.parentNode.querySelector('.cs-full');
      if (!box) { box = document.createElement('textarea'); box.className = 'cs-full'; box.readOnly = true; box.setAttribute('aria-label', 'コピーする文'); el.parentNode.insertAdjacentElement('afterend', box); }
      box.value = t; box.rows = Math.min(8, t.split('\n').length + 1); box.focus(); box.select(); toast('コピーできませんでした。下の文を選んでコピーしてください');
    };
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast(msg); }, ng);
  }
  function deliver(pid, evt) {
    var p = S.purchases.filter(function (x) { return x.id === pid; })[0];
    var r = commit(function (s) { return C.confirmPayment(s, pid, evt, p ? p.amountJPY : 0); });
    if (r.ok && !r.duplicate && location.hash === '#/checkout/' + pid) { toast('支払いが確定しました'); go('#/report/' + pid); return; }
    toast(r.duplicate ? '同じ通知は処理済みです' : r.ok ? '確定しました' : errText(r.error));
    render();
  }
  function savePng(m) {
    if (!cardForShare(m)) { toast(LIVE.on ? 'プロフィールカードがまだありません。カードを作ると、画像を保存できます。' : 'デモではカード画像を同梱していません（本番では作ったカードを保存します）'); return; }
    cardFile(m).then(function (b) { downloadCard(b); toast('画像のダウンロードを始めました'); }).catch(function () { toast('画像を用意できませんでした。もう一度お試しください'); });
  }
  document.addEventListener('click', function (e) {
    var t = e.target;
    var role = t.closest('[data-role]');
    if (role) {
      var k = role.getAttribute('data-role');
      commit(function (s) { if (k === 'G') { s.guest = true; } else { s.guest = false; s.me = k; s.auth = s.auth || {}; s.auth[k] = 'demo'; } return { state: s }; });
      UI.edit = false; UI.cardTried = false; UI.imported = null; UI.autoImp = null; UI.autoImpNow = false; UI.setupStep = ''; closeSheet(true); toast(k === 'G' ? 'はじめて訪れた人として見ます' : (me().name || 'カードを作ったばかりの人') + 'として操作します'); go(k === 'G' ? '#/card' : !me().setupDone ? (F('interaction') ? '#/setup' : '#/me') : location.hash || '#/me'); return;
    }
    var sm = t.closest('[data-smode]'); if (sm) { UI.s.mode = sm.getAttribute('data-smode'); rerenderKeep(); return; }
    var cat = t.closest('[data-cat]'); if (cat) { UI.s.cat = cat.getAttribute('data-cat'); rerenderKeep(); return; }
    var ek = t.closest('[data-elkind]'); if (ek) { UI.s.elKind = ek.getAttribute('data-elkind'); rerenderKeep(); return; }
    var el = t.closest('[data-el]'); if (el) { var v = el.getAttribute('data-el'); UI.s.el = UI.s.el === v ? '' : v; rerenderKeep(); return; }
    var te = t.closest('[data-typeel]'); if (te) { UI.s.typeEl = te.getAttribute('data-typeel'); UI.s.type = ''; rerenderKeep(); return; }
    var ty = t.closest('[data-type]'); if (ty) { var tv = ty.getAttribute('data-type'); UI.s.type = UI.s.type === tv ? '' : tv; rerenderKeep(); return; }
    var fl = t.closest('[data-filter]');
    if (fl) { var fk = fl.getAttribute('data-filter'), fi = UI.s.filters.indexOf(fk); if (fi >= 0) UI.s.filters.splice(fi, 1); else UI.s.filters.push(fk); rerenderKeep(); return; }
    var bd = t.closest('[data-badge]');
    if (bd) {
      var cur = shownBadges(S.me).slice(), bid = bd.getAttribute('data-badge'), bi = cur.indexOf(bid);
      if (bi >= 0) cur.splice(bi, 1); else { if (cur.length >= 3) { toast('公開できる証は3つまでです'); return; } cur.push(bid); }
      commit(function (s) { return C.setBadgeDisplay(s, s.me, cur); }); rerenderKeep(); return;
    }
    var dm = t.closest('[data-dmode]');
    if (dm) { UI.s.dmode = dm.getAttribute('data-dmode'); if (dm.hasAttribute('data-dtime')) UI.s.dtime = dm.getAttribute('data-dtime') === '1'; UI.s.dpage = 0; track('discovery_search', { mode: UI.s.dmode }); rerenderKeep(); return; }
    var cn = t.closest('[data-conn]'); if (cn) { go('#/connect/' + cn.getAttribute('data-conn')); return; }
    var hs = t.closest('[data-hearts]'); if (hs) { UI.hearts = hs.getAttribute('data-hearts'); rerenderKeep(); return; }
    var wl = t.closest('[data-wel]');
    if (wl) { var wasOn = wl.getAttribute('aria-pressed') === 'true' && wl.closest('#welForm'); Array.prototype.forEach.call(wl.parentNode.querySelectorAll('[data-wel]'), function (b) { b.setAttribute('aria-pressed', String(b === wl && !wasOn)); }); return; }
    var cr = t.closest('[data-care]'); if (cr) { cr.setAttribute('aria-pressed', String(cr.getAttribute('aria-pressed') !== 'true')); return; }
    var ct = t.closest('[data-ctitle]'); if (ct) { Array.prototype.forEach.call(ct.parentNode.querySelectorAll('[data-ctitle]'), function (b) { b.setAttribute('aria-pressed', String(b === ct)); }); return; }
    var cpe = t.closest('[data-cpel]'); if (cpe) { UI.pkEl = cpe.getAttribute('data-cpel'); document.querySelectorAll('[data-cpel]').forEach(function (b) { b.setAttribute('aria-pressed', String(b === cpe)); }); cpFilter(); return; }
    var pt = t.closest('[data-ptag]'); if (pt) { var pon = pt.getAttribute('aria-pressed') !== 'true'; if (pon && pt.parentNode.querySelectorAll('[data-ptag][aria-pressed="true"]').length >= 2) { toast('2つまで選べます'); return; } pt.setAttribute('aria-pressed', String(pon)); return; }
    var uv = t.closest('[data-uidvis]'); if (uv && !uv.disabled) { var uf = document.getElementById('uidForm'); if (uf) UI.uidDraft = uf.elements.uid.value; UI.uidVis = uv.getAttribute('data-uidvis'); uidEditor(); var uf2 = document.getElementById('uidForm'); if (uf2 && UI.uidDraft != null) uf2.elements.uid.value = UI.uidDraft; return; }
    var iq = t.closest('[data-iq]');
    if (iq) { var qid = iq.getAttribute('data-iq'), was = iq.getAttribute('aria-pressed') === 'true', fm = iq.closest('form'); Array.prototype.forEach.call(fm.querySelectorAll('[data-iq="' + qid + '"]'), function (b) { b.setAttribute('aria-pressed', 'false'); }); if (!was) iq.setAttribute('aria-pressed', 'true'); fm.elements['iq_' + qid].value = was ? '' : iq.getAttribute('data-v'); return; }
    var mu = t.closest('[data-multi]');
    if (mu && mu.getAttribute('data-multi') === 'play' && mu.getAttribute('aria-pressed') !== 'true' && document.querySelectorAll('[data-multi="play"][aria-pressed="true"]').length >= C.PLAY_MAX) { toast('原神で好きなことは' + C.PLAY_MAX + 'つまでです（選んだものはそのままです）'); return; }
    if (mu && mu.getAttribute('data-multi') === 'care63' && mu.getAttribute('aria-pressed') !== 'true' && document.querySelectorAll('[data-multi="care63"][aria-pressed="true"]').length >= VALUE_PICK_MAX) { toast(VALUE_PICK_MAX + 'つまで選べます'); return; }
    if (mu) { var mon = mu.getAttribute('aria-pressed') !== 'true'; mu.setAttribute('aria-pressed', String(mon)); if (mu.classList.contains('lk')) mu.classList.toggle('on', mon); return; }
    var tz = t.closest('[data-tap]');
    if (tz && !t.closest('a[href], button, input, textarea, select, label, [data-act], .proofs')) { var pen = tz.querySelector('.sec-pen'); if (pen) { pen.click(); return; } }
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
    var wu = e.target.closest('[data-wupload]');
    if (wu && wu.files && wu.files[0]) {
      var wrows = readSec(document.getElementById('secForm'))._rows, wi = +wu.getAttribute('data-wupload');
      toast('画像を縮めています…');
      compressImage(wu.files[0], C.MEDIA_LIMITS.imageKB, function (err, d) {
        if (err) { toast(err === 'decode' ? '画像を読めませんでした。' : C.MEDIA_LIMITS.imageKB + 'KB 以下に縮められませんでした。'); return; }
        var rm = commit(function (s) { return C.addMedia(s, s.me, s.me, d, 'image'); });
        if (!rm.ok) { toast(errText(rm.error)); return; }
        wrows[wi].media = rm.media; UI.draft = wrows; secEditor('links'); toast('写真を添えました。保存すると反映されます。');
      });
      return;
    }
    var cs = e.target.closest('[data-consent]');
    if (cs) {
      var k = cs.getAttribute('data-consent');
      var rc = commit(function (s) { return C.setEtiConsent(s, s.me, s.me, k, cs.checked, s.eti.consentVersion); });
      toast(rc.ok ? '保存しました' : errText(rc.error)); rerenderKeep(); return;
    }
    if (e.target.id === 'etiAgree') { var sb = document.querySelector('[data-act="eti-start"]'); if (sb) sb.disabled = !e.target.checked; return; }
    var pmx = e.target.closest('[data-param]');
    if (pmx) { var rp = commit(function (s) { return C.setParamPublic(s, s.me, s.me, pmx.getAttribute('data-param'), pmx.checked); }); toast(rp.ok ? '保存しました' : errText(rp.error)); rerenderKeep(); paramSheet(); return; }
    var ap = e.target.closest('[data-avapos]');
    if (ap) { var rngs = document.querySelectorAll('[data-avapos]'), pz = {}; Array.prototype.forEach.call(rngs, function (r) { pz[r.getAttribute('data-avapos')] = +r.value; }); commit(function (s) { return C.setAvatar(s, s.me, s.me, { pos: pz }); }); rerenderKeep(); avaSheet(); return; }
    if (e.target.name === 'pv' && e.target.closest('#livePairForm')) { var pv = e.target.value; liveSave(pv !== 'private' ? { pairVisibility: pv, pairConsent: true } : { pairVisibility: pv }); return; }
    if (e.target.name && /ageMode$/.test(e.target.name)) { var af = e.target.closest('.age-f'); if (af) af.setAttribute('data-am', e.target.value); }
    var agx = e.target.closest('[data-ag]');
    if (agx) { var k7 = agx.getAttribute('data-ag'), pg = {}; pg[k7] = agx.type === 'checkbox' ? agx.checked : agx.value; var rg = commit(function (s) { return C.setAgeGender(s, s.me, s.me, pg); }); if (!rg.ok) toast(errText(rg.error)); rerenderKeep(); agSheet(); return; }
    var bu = e.target.closest('[data-bupload]'), mu2 = e.target.closest('[data-mupload]');
    if ((bu || mu2) && e.target.files && e.target.files[0]) {
      var kind = mu2 ? mu2.getAttribute('data-mupload') : 'image', maxKB = kind === 'avatar' ? C.MEDIA_LIMITS.avatarKB : kind === 'banner' ? C.MEDIA_LIMITS.bannerKB : C.MEDIA_LIMITS.imageKB;
      if (bu) syncDraft();
      quickKeep();
      toast('画像を縮めています…');
      compressImage(e.target.files[0], maxKB, function (err, d) {
        if (err) { toast(err === 'decode' ? '画像を読めませんでした。' : maxKB + 'KB 以下に縮められませんでした。'); return; }
        var rm = commit(function (s) { return C.addMedia(s, s.me, s.me, d, mu2 ? kind : 'image'); });
        if (!rm.ok) { toast(errText(rm.error)); return; }
        if (mu2 && route().name === 'setup') { rerenderKeep(); toast('アイコンにしました'); return; }
        if (mu2 && mu2.getAttribute('data-from') === 'ava') { rerenderKeep(); avaSheet(); toast(kind === 'avatar' ? '写真にしました' : '背景にしました'); return; }
        if (mu2) { var cp = {}; cp.cover = kind === 'avatar' ? 'portrait' : 'banner'; commit(function (s) { return C.setDesign(s, s.me, s.me, cp); }); rerenderKeep(); designSheet(); toast('表紙にしました'); return; }
        var dd = UI.bdraft.d;
        if (bu.getAttribute('data-bupload') === 'gallery') dd.items.push({ media: rm.media, caption: '' }); else dd.media = rm.media;
        blockEditor(UI.bdraft.id); toast(Math.round(C.dataUriBytes(d) / 1024) + 'KB に縮めました。保存すると反映されます。');
      });
      return;
    }
    if (e.target.closest('[data-phase2]')) { commit(function (s) { return C.setPhase2Preview(s, e.target.checked); }); toast(e.target.checked ? '第2段階の機能を表示します（確認用）' : '第1段階の表示に戻しました'); rerenderKeep(); return; }
    var io = e.target.closest('[data-inviteoff]');
    if (io) { commit(function (s) { return C.setInviteOff(s, s.me, io.checked); }); toast('保存しました'); return; }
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
      if (r2.ok && flags.published && !was) { track('profile_published', { source: 'settings' }); if (!F('interaction')) { go('#/me'); setTimeout(shareMenu, 0); } else go('#/published'); return; }
      rerenderKeep();
    }
  });
  document.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target;
    if (f.id === 'reactVisForm') {
      var rvx = {}; C.REACT_KINDS.forEach(function (k) { rvx[k] = 'public'; });   // 追補v2 §2：本人が押した時だけ、以前の設定から公開表示へ
      var rr = commit(function (s) { return C.setReactVis(s, s.me, s.me, rvx); });
      toast(rr && rr.ok !== false ? '交流の表示を保存しました' : '保存できませんでした'); return;
    }
    if (f.id === 'liveXForm') { liveSave({ x: (f.elements.x.value || '').trim() || null }); return; }
    if (f.id === 'livePairForm') return;   // 選んだ時に保存する（change）
    if (f.getAttribute('data-form') === 'shop-find') { UI.shopQ = (f.elements.q.value || '').slice(0, 60); rerenderKeep(); return; }
    if (f.id === 'togForm') {
      var tp = Array.prototype.map.call(f.querySelectorAll('[data-multi="tpt"][aria-pressed="true"]'), function (b) { return b.getAttribute('data-v'); });
      var ex = f.elements.extra.value.trim(); if (ex && tp.indexOf(ex) < 0) tp.push(ex);
      if (tp.length > 3) { toast('雰囲気が伝わることは 3 つまでです'); return; }
      var rtg = commit(function (s) { return C.setTogether(s, s.me, s.me, { text: f.elements.text.value, points: tp }); });
      if (rtg.ok) track('together_set', { n: tp.length });
      toast(rtg.ok ? '保存しました' : errText(rtg.error)); if (rtg.ok) { closeSheet(true); rerenderKeep(); }
      return;
    }
    if (f.id === 'hlForm') {
      var hl8 = []; for (var j8 = 0; j8 < C.HL_MAX; j8++) { var tx = (f.elements['hlt' + j8].value || '').trim(); if (tx) hl8.push({ icon: f.elements['hli' + j8].value, text: tx }); }
      var rh = commit(function (s) { return C.setHighlights(s, s.me, s.me, hl8); });
      if (rh.ok) { track('highlights_set', { n: hl8.length }); toast('保存しました'); closeSheet(true); } else toast(errText(rh.error));
      rerenderKeep(); return;
    }
    if (f.id === 'moodForm') {
      var cur8 = (me().mood || {}).key; if (!cur8) return;
      var rn = commit(function (s) { return C.setMood(s, s.me, s.me, cur8, f.elements.note.value); });
      toast(rn.ok ? '保存しました' : errText(rn.error)); if (rn.ok) closeSheet(true); rerenderKeep(); return;
    }
    if (f.id === 'inviteForm') {
      var fd = {}; Array.prototype.forEach.call(f.elements, function (el) { if (el.name) fd[el.name] = el.value; });
      var who = C.personBySlug(S, route().arg), op = opId();
      var r = commit(function (s) { return C.sendInvite(s, s.me, who.id, fd, op); });
      toast(r.ok ? '招待を送りました' : errText(r.error));
      if (r.ok) { UI.conn = 'invites'; go('#/connect/invites'); }
    } else if (f.id === 'abuseForm') {
      var rr = (f.querySelector('[name="reason"]:checked') || {}).value || '';
      Object.assign(UI.rep, { reason: rr, note: f.elements.note.value.trim(), contact: f.elements.contact.value.trim() });
      if (!rr) { f.querySelector('.rp-err').textContent = '理由を選んでください。'; return; }
      reportConfirmSheet();
    } else if (f.id === 'xForm') {
      var xd = xRead(f); if (!xd) return;
      var rx = commit(function (s) { return xApply(s, xd); }); toast(rx.ok ? '保存しました' : errText(rx.error)); if (rx.ok) { closeSheet(true); rerenderKeep(); }
    } else if (f.id === 'appealForm') {
      var ab = f.querySelector('button[type="submit"]'); ab.disabled = true;
      liveApi('x-appeal', { note: f.elements.note.value.trim() }).then(function (x) { if (!x.j || !x.j.ok) throw new Error((x.j && x.j.error) || ''); openSheet('<h2 class="sheet-t">受け付けました</h2><p>受付番号</p><p class="rp-no">' + esc(x.j.receipt) + '</p><p class="faint">運営が確認します。</p><button class="btn block" data-act="close-sheet">閉じる</button>'); })
        .catch(function (e2) { ab.disabled = false; f.querySelector('.rp-err').textContent = (ERR[e2.message] || '送信できませんでした。') + ' 入力した内容は残っています。'; });
    } else if (f.id === 'partyForm') {
      var pl2 = (me().parties || []).map(function (x) { return Object.assign({}, x); });
      partyKeep();
      var px = { name: f.elements.name.value, members: UI.pd.members.slice(), tags: Array.prototype.map.call(f.querySelectorAll('[data-ptag][aria-pressed="true"]'), function (b) { return b.getAttribute('data-ptag'); }), note: f.elements.note.value, show: f.elements.show.checked, lead: UI.pd.lead || '' };
      if (!px.members.some(Boolean)) { toast('キャラクターを1人以上選んでください'); return; }
      pl2[UI.partyIdx] = px;
      var pm2 = f.elements.main.checked ? UI.partyIdx : (me().partyMain | 0);
      var rp = commit(function (s) { return C.setParties(s, s.me, s.me, pl2, pm2); });
      if (rp.ok) track('block_added', { kind: 'party', source: 'editor' });
      toast(rp.ok ? '保存しました' : errText(rp.error)); if (rp.ok) { closeSheet(true); rerenderKeep(); }
    } else if (f.id === 'uidForm') {
      var vis2 = UI.uidVis || me().uidVis || 'self';
      var ru = commit(function (s) { return C.setUid(s, s.me, s.me, f.elements.uid.value, vis2, !!(f.elements.understood && f.elements.understood.checked)); });
      toast(ru.ok ? '保存しました' : errText(ru.error)); if (ru.ok) { UI.uidVis = null; closeSheet(true); rerenderKeep(); }
    } else if (f.id === 'welForm') {
      // 交流A案：変えた項目だけ送る。変えていなければ通信しない。二重送信を防ぐ。失敗したら下書きを残す
      if (UI.welBusy || !UI.welDraft) return;
      var wpl = welPayload();
      if (!Object.keys(wpl.x).length && wpl.genderPref === null) { UI.welDraft = null; closeSheet(true); rerenderKeep(); toast('変更はありません'); return; }
      UI.welBusy = true;
      var rw = commit(function (s) {
        var r1 = Object.keys(wpl.x).length ? C.setInteraction(s, s.me, s.me, wpl.x) : { state: s, ok: true };
        return r1.ok && wpl.genderPref !== null ? C.setShared(r1.state, s.me, s.me, { genderPref: wpl.genderPref }) : r1;
      });
      UI.welBusy = false;
      if (rw.ok) { UI.welDraft = null; closeSheet(true); rerenderKeep(); toast('保存しました'); } else { welPaint(); toast(errText(rw.error)); }
    } else if (f.id === 'sharedForm') {
      var playSel = Array.prototype.map.call(f.querySelectorAll('[data-act="play-tap"][aria-pressed="true"]'), function (b) { return b.getAttribute('data-v'); });
      var elSel = Array.prototype.map.call(f.querySelectorAll('[data-multi="elements"][aria-pressed="true"]'), function (b) { return b.getAttribute('data-v'); });
      var snsBad = '', snsLinks = [];
      var sxC = C.cleanX(f.elements.sns_x.value); if (!sxC.ok) { toast(errText(sxC.error)); return; }
      SNS_FIELDS.forEach(function (r) { if (r[0] === 'x') return; var v = String(f.elements['sns_' + r[0]].value || '').trim(); if (!v) return; if (!snsUrl(r[0], v)) { snsBad = snsBad || r[1]; return; } snsLinks.push({ kind: r[0], label: r[1], handle: v.slice(0, 200) }); });
      if (snsBad) { toast(snsBad + ' は @ユーザー名 か https:// から始まる URL で入れてください'); return; }
      var keepLinks = (me().links || []).filter(function (l) { return !SNS_FIELDS.some(function (r) { return r[0] === l.kind; }); });
      var rsh = commit(function (s) {
        var a1 = C.setShared(s, s.me, s.me, { name: f.elements.name.value, headline: f.elements.headline.value, oshi: favRead(f), play: playSel, elements: elSel, genderPref: f.elements.genderPref.value, hours: f.elements.hours.value, platform: f.elements.platform.value, vc: f.elements.vc.value, ar: /^\d{1,2}$/.test(f.elements.ar.value) ? f.elements.ar.value : '', mbti: f.elements.mbti.value });
        var a2 = a1.ok ? C.setAgeGender(a1.state, s.me, s.me, { age: f.elements.age.value, gender: f.elements.gender.value, agePublic: !!f.elements.agePublic.checked, genderPublic: !!f.elements.genderPublic.checked }) : a1;
        var a3 = a2.ok ? xApply(a2.state, sxC.handle !== C.xHandleOf(me()).slice(1) ? { x: sxC.handle } : null) : a2;
        return a3.ok ? C.setProfile(a3.state, s.me, s.me, { links: xLinks(a3.state).concat(snsLinks, keepLinks).slice(0, 8) }, PROF.options) : a3;
      });
      if (rsh.ok) cardWriteBack();
      toast(rsh.ok ? (hasCard(me()) ? 'ページに反映しました' : 'カードとページの両方に反映しました') : errText(rsh.error)); if (rsh.ok) { closeSheet(true); rerenderKeep(); }
    } else if (f.id === 'quickForm') {
      // v6.4：X と同じ「プロフィールを編集」：名前・自己紹介（3行）・X・Web・年齢・性別・MBTI
      var qBad = '', qLinks = [];
      var qxD = xRead(f); if (!qxD) return;
      QUICK_SNS.forEach(function (r) { if (r[0] === 'x') return; var v = String(f.elements['sns_' + r[0]].value || '').trim(); if (!v) return; if (!snsUrl(r[0], v)) { qBad = qBad || r[1]; return; } qLinks.push({ kind: r[0], label: r[0] === 'blog' ? 'Web' : r[1], handle: v.slice(0, 200) }); });
      if (qBad) { toast('Web は https:// から始まる URL で入れてください'); return; }
      if (!String(f.elements.name.value || '').trim()) { toast('名前を入れてください'); return; }
      if (String(f.elements.headline.value || '').split('\n').length > C.HEADLINE_LINES) { toast('自己紹介は' + C.HEADLINE_LINES + '行までです'); return; }
      var qa = readAge(f, ''); if (!qa.ok) { toast('年齢は 13〜99 の数字で入れてください'); return; }
      // ほかの SNS（Instagram など、前に入れたもの）は消さずに残す
      var qKeep = (me().links || []).filter(function (l) { return !QUICK_SNS.some(function (r) { return r[0] === l.kind; }); });
      var rq = commit(function (s) {
        var a1 = C.setShared(s, s.me, s.me, { name: f.elements.name.value, headline: f.elements.headline.value, mbti: f.elements.mbti.value });
        var a2 = a1.ok ? C.setAgeGender(a1.state, s.me, s.me, { age: qa.v, gender: f.elements.gender.value, agePublic: !!f.elements.agePublic.checked, genderPublic: !!f.elements.genderPublic.checked }) : a1;
        var a3 = a2.ok ? xApply(a2.state, qxD) : a2;
        return a3.ok ? C.setProfile(a3.state, s.me, s.me, { links: xLinks(a3.state).concat(qLinks, qKeep).slice(0, 8) }, PROF.options) : a3;
      });
      if (rq.ok) cardWriteBack();
      toast(rq.ok ? 'プロフィールを保存しました' : errText(rq.error)); if (rq.ok) { UI.avaQuick = false; UI.quickDraft = null; closeSheet(true); rerenderKeep(); }
    } else if (f.id === 'gamesForm') {
      var gl = []; for (var gi = 0; gi < C.GAMES_MAX; gi++) gl.push(String(f.elements['game' + gi].value || ''));
      gl = gl.filter(function (v) { return v.trim(); });
      if (gl.some(function (v) { return !C.cleanGameName(v); })) { toast('ゲーム名は' + C.GAME_LEN + '字まで、URL は入れられません'); return; }
      var rg = commit(function (s) { return C.setGames(s, s.me, s.me, gl); });
      toast(rg.ok ? '保存しました' : errText(rg.error)); if (rg.ok) { closeSheet(true); rerenderKeep(); }
    } else if (f.id === 'introForm') {
      var ab = String(f.elements.about.value || '');
      if (ab.split('\n').length > C.ABOUT_LINES) { toast('自己紹介は' + C.ABOUT_LINES + '行までです'); return; }
      // ひとことは自己紹介にまとめた（入力欄の初期値に入れてある）。保存したら、ひとこと側は空にして二重に出さない
      var ri = commit(function (s) { return C.setProfile(s, s.me, s.me, { about: ab }, PROF.options); });
      toast(ri.ok ? '保存しました' : errText(ri.error)); if (ri.ok) { closeSheet(true); rerenderKeep(); }
    } else if (f.id === 'favForm') {
      var fl = [], fn = {};
      for (var fi = 0; fi < FAV_CHAR_MAX; fi++) { var nm = String(f.elements['fav' + fi].value || '').replace(/[、,，]/g, ' ').trim().slice(0, 20); if (!nm || fl.indexOf(nm) >= 0) continue; fl.push(nm); fn[nm] = f.elements['why' + fi].value; }
      var rf = commit(function (s) { return C.setShared(s, s.me, s.me, { oshi: fl, oshiNotes: fn }); });
      if (rf.ok) cardWriteBack();
      toast(rf.ok ? '保存しました' : errText(rf.error)); if (rf.ok) { closeSheet(true); rerenderKeep(); }
    } else if (f.id === 'elbForm') {
      var els2 = Array.prototype.map.call(f.querySelectorAll('[data-multi="elements"][aria-pressed="true"]'), function (b) { return b.getAttribute('data-v'); });
      var bts2 = Array.prototype.map.call(f.querySelectorAll('.bt[aria-pressed="true"]'), function (b) { return b.getAttribute('data-v'); });
      if (bts2.length > C.BATTLE_MAX) { toast('戦い方は' + C.BATTLE_MAX + 'つまでです'); return; }
      var re2 = commit(function (s) { var r1 = C.setShared(s, s.me, s.me, { elements: els2 }); return r1.ok ? C.setBattle(r1.state, s.me, s.me, bts2) : r1; });
      if (re2.ok) cardWriteBack();
      toast(re2.ok ? '保存しました' : errText(re2.error)); if (re2.ok) { closeSheet(true); rerenderKeep(); }
    } else if (f.id === 'basicForm') {
      var arv = String(f.elements.ar.value || '').trim();
      if (arv && !/^\d{1,2}$/.test(arv)) { toast('冒険ランクは数字で入れてください'); return; }
      var plv = Array.prototype.map.call(f.querySelectorAll('[data-multi="plat"][aria-pressed="true"]'), function (b) { return b.getAttribute('data-v'); }).join('・');
      var rb2 = commit(function (s) {
        var r1 = C.setShared(s, s.me, s.me, { ar: arv, hours: f.elements.hours.value, platform: plv });
        return r1.ok ? C.setProfile(r1.state, s.me, s.me, { server: f.elements.server.value, worldLevel: f.elements.worldLevel.value, since: f.elements.since.value }, PROF.options) : r1;
      });
      if (rb2.ok) cardWriteBack();
      toast(rb2.ok ? '保存しました' : errText(rb2.error)); if (rb2.ok) { closeSheet(true); rerenderKeep(); }
    } else if (f.id === 'playForm') {
      var pls = Array.prototype.map.call(f.querySelectorAll('[data-act="play-tap"][aria-pressed="true"]'), function (b) { return b.getAttribute('data-v'); });
      var lfs = Array.prototype.map.call(f.querySelectorAll('[data-multi="lf"][aria-pressed="true"]'), function (b) { return b.getAttribute('data-v'); });
      var rp3 = commit(function (s) { var r1 = C.setShared(s, s.me, s.me, { play: pls }); return r1.ok ? C.setProfile(r1.state, s.me, s.me, { lookingFor: lfs }, PROF.options) : r1; });
      if (rp3.ok) cardWriteBack();
      toast(rp3.ok ? '保存しました' : errText(rp3.error)); if (rp3.ok) { closeSheet(true); rerenderKeep(); }
    } else if (f.id === 'careForm') {
      var cv = Array.prototype.map.call(f.querySelectorAll('[data-multi="care63"][aria-pressed="true"]'), function (b) { return b.getAttribute('data-v'); });
      if (cv.length > VALUE_PICK_MAX) { toast(VALUE_PICK_MAX + 'つまで選べます'); return; }
      var others = (me().values || []).filter(function (v) { return v.q !== CARE_Q; });
      var vals = (cv.length ? [{ q: CARE_Q, a: cv.join('・'), show: true }] : []).concat(others);
      var rc = commit(function (s) { return C.setProfile(s, s.me, s.me, { values: vals }, PROF.options); });
      toast(rc.ok ? '保存しました' : errText(rc.error)); if (rc.ok) { closeSheet(true); rerenderKeep(); }
    } else if (f.id === 'setupForm') {
      var rsu = saveSetupStep(f);
      if (!rsu.ok) { toast(errText(rsu.error)); return; }
      var sn = C.SETUP_STEPS.indexOf(f.getAttribute('data-step'));
      // 追補v2 §2（QA-06〜08）：名前を入れたら、同じ非公開の下書き（私のページ）へ。残りの段階を必須にせず、公開は公開確認を経てから（自動で公開しない）
      if (sn === 0 && !me().setupDone) { UI.setupStep = ''; toast('下書きを保存しました。内容を確かめてから公開できます。'); go('#/me'); return; }
      if (sn < C.SETUP_STEPS.length - 1) { UI.setupStep = C.SETUP_STEPS[sn + 1]; render(); return; }
      UI.setupStep = '';
      if (me().published) { toast('保存しました'); go('#/me'); return; }
      go('#/me'); setTimeout(publishConfirm, 60);
    } else if (f.id === 'blkForm') {
      var cid = f.getAttribute('data-cid'), bx = readBlk(f);
      var rb = commit(function (s) { return C.updateBlock(s, s.me, s.me, cid, bx); });
      toast(rb.ok ? (C.blockIsEmpty(rb.block) ? '保存しました（空のため、公開ページには出ません）' : '保存しました') : errText(rb.error));
      if (rb.ok) { UI.bdraft = null; closeSheet(true); rerenderKeep(); }
    } else if (f.id === 'secForm') {
      var p = readSec(f);
      if (p._err) { toast(p._err); return; }
      var r2 = commit(function (s) {
        var x = C.setProfile(s, s.me, s.me, p, PROF.options);
        return x.ok && p._featured ? C.setOwnerFlags(x.state, s.me, s.me, { featured: p._featured, reason: p._reason }) : x;
      });
      toast(r2.ok ? '保存しました' : errText(r2.error));
      if (r2.ok) { closeSheet(true); rerenderKeep(); }
    }
  });
  window.addEventListener('hashchange', function () { if (!S && LIVE.on && REAL_PAIR) { location.reload(); return; } if (UI.px) { UI.px = null; pxSeq++; } closeSheet(true); UI.themeDraft = ''; render(); });

  // ---------- スターコネクト：実データの相性解析レポート ----------
  var SC_ERR = { pending: '支払いの確定を確かめています。少し待ってから、もう一度開いてください。', blocked: 'このレポートは読めません。', record_changed: '購入時の内容を確かめられないため、いまは表示できません。運営が確認します（今の診断で作り直すことはしません）。', not_found: 'このレポートは見つかりません。', login_required: 'ログインしてください。' };
  function realPairView(orderId) {
    var here = function () { return (location.hash || '').indexOf(orderId) > 0; };
    root.innerHTML = '<div class="page"><div class="notice">' + I.clock + '<span>レポートを開いています…</span></div></div>';
    var back = (S && !guest() ? '<a class="btn line block" href="#/connect">つながりへ戻る</a>' : '') + '<a class="btn line block" href="/mypage">私の記録へ戻る</a>';
    var fail = function (code) { if (!here()) return; root.innerHTML = '<div class="page"><div class="notice">' + I.lock + '<span>' + esc(SC_ERR[code] || '読み込めませんでした。時間をおいて、もう一度開いてください。') + '</span></div>' + back + '</div>'; };
    if (!SC_CFG || !window.supabase || typeof window.supabase.createClient !== 'function') return fail('');
    var cl = window.supabase.createClient(SC_CFG.supabaseUrl, SC_CFG.supabaseAnonKey);
    cl.auth.getSession().then(function (r) {
      var tok = r && r.data && r.data.session ? r.data.session.access_token : '';
      if (!tok) return fail('login_required');
      return fetch('/api/starconnect?op=pair-view', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ orderId: orderId }) })
        .then(function (res) { return res.json().then(function (j) { return { status: res.status, j: j }; }); })
        .then(function (x) {
          if (!x.j || !x.j.ok) return fail((x.j && x.j.error) || '');
          if (!here()) return;
          var v = x.j, note = v.perspective === 'subject' ? '<div class="notice">' + I.info + '<span>' + esc(v.b.name) + 'さんが購入した相性解析の、あなたの視点のレポートです（無料でお届けしています）。</span></div>' : '';
          root.innerHTML = '<div class="page pair-v2">' + note + p4Report(v.report, {}) +
            '<div class="p2-actions"><button class="btn line block" id="sc-print">PDFで保存（印刷）</button>' + back + '</div>' +
            '<p class="faint">購入日 ' + esc(v.paidOn || '') + '。参照した診断日：' + esc(v.a.name) + ' ' + esc(v.a.date) + '・' + esc(v.b.name) + ' ' + esc(v.b.date) + '。購入時の診断結果と公開情報で作成し、その内容のまま保存しています（算出版 ' + esc(v.calc || v.report.calcVersion || '') + '）。第三者への共有・転載はしないでください。</p></div>';
          var pb = document.getElementById('sc-print'); if (pb) pb.addEventListener('click', function () { p3OpenAll(); window.print(); });
        });
    }).catch(function () { fail(''); });
  }
  if (REAL_PAIR) { if (SC_ON) realPairView(REAL_PAIR[1]); else root.innerHTML = '<div class="closed">ただいま準備中です。</div>'; return; }

  // ---------- 起動 ----------
  root.innerHTML = '<div class="skeleton"></div><div class="skeleton" style="height:120px"></div>';
  var data = window.__SEIEN_DEMO__ ? Promise.resolve([window.__SEIEN_DEMO__, window.__SEIEN_PROFILES__, window.__SEIEN_ETI__, window.__SEIEN_PAIR__]) :
    Promise.all(['demo', 'profiles', 'eti-demo', 'pair-demo'].map(function (n) { return fetch('/assets/seien/' + n + '.json').then(function (r) { return r.json(); }); }));
  data.then(function (d) {
    DEMO = d[0]; PROF = d[1]; ETI = d[2]; PAIR = d[3] || { people: {} };
    if (LIVE.on) return liveBoot();
    S = load();
    try { var lv = localStorage.getItem('seien_last_visit'), td = new Date().toISOString().slice(0, 10); if (lv && lv !== td) track('return_visit', { source: 'boot' }); localStorage.setItem('seien_last_visit', td); } catch (e) { /* 続ける */ } save();
    if (!location.hash) { var start = root.getAttribute('data-start'); if (start) history.replaceState(null, '', '#/p/' + start); }
    render(); initReal();
  }).catch(function () { root.innerHTML = '<div class="closed">読み込めませんでした。通信を確かめて、もう一度開いてください。</div>'; });
  // LIVE の起動：ログインは既存のマイページ（同意・初回の登録を含む）で行い、戻ってきたら本人の状態を読む
  function liveBoot() {
    var cfg = window.__ED_PUBLIC_CONFIG__;
    if (!cfg || !window.supabase || typeof window.supabase.createClient !== 'function') { root.innerHTML = '<div class="closed">読み込めませんでした。通信を確かめて、もう一度開いてください。</div>'; return; }
    REAL.client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    return REAL.client.auth.getSession().then(function (r) {
      REAL.user = r && r.data && r.data.session ? r.data.session.user : null; REAL.ready = true;
      if (!REAL.user) { try { sessionStorage.setItem('seien_return', '1'); sessionStorage.setItem('seien_return_hash', location.hash || '#/me'); } catch (e) { /* 続ける */ } location.replace('/mypage.html'); return; }
      var ret = /[?&]sc_pair=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/.exec(location.search);
      if (ret) { gaLoad(); return livePairReturn(ret[1]); }
      var rep = /[?&]sc_report=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/.exec(location.search);
      if (rep) { gaLoad(); return repReturn(rep[1]); }
      gaLoad();
      return liveLoad().then(function () { if (!location.hash) history.replaceState(null, '', '#/me'); render(); takeShareRequest(); liveMarks(); });
    }).catch(function () { root.innerHTML = '<div class="closed"><p>読み込めませんでした。通信を確かめて、もう一度お試しください。</p><button class="btn line" id="scReload">再読み込み</button></div>'; document.getElementById('scReload').addEventListener('click', function () { location.reload(); }); });
  }
})();

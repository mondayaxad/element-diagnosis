// js/seien-app.js — 星縁（仮）交流デモの画面（Preview 限定）。処理の判断は js/seien-core.js（SeienCore）。
//   ・状態はこの端末の localStorage（キーは端末ごとのデモ ID 付き）。初期化はこの端末の状態だけを消す（他の人には影響しない）。
//   ・役割の切替（Aster／澪／紫苑）はデモ専用。同じ端末で「Aが送った物をBが受け取り、Bの返答がAに見える」を確かめるため。
//   ・ログインは実アカウント（既存の Supabase 認証・Preview の接続先）か、デモの模擬ログイン。模擬ログインはこの画面の中の印だけで、
//     サーバーの権限は何も発行しない。決済はテスト決済の模擬（実際の請求は起きない）。どちらも画面に「模擬」と出す。
//   ・誘い・スターなどの操作は、実際の連絡（通知・メッセージ）にはつながらない。
(function () {
  'use strict';
  var C = window.SeienCore;
  var PRODUCTION_HOST = 'element-diagnosis-five.vercel.app';
  var root = document.getElementById('app');
  if (!root) return;
  if (location.hostname === PRODUCTION_HOST) {
    root.innerHTML = '<div class="closed">ただいま準備中です。</div>';
    return;
  }

  var STORE_KEY = 'seien_demo_v1';
  var NEXT_KEY = 'seien_next';
  var DEMO = null, S = null;
  var REAL = { client: null, user: null, ready: false, error: '' };

  // ---------- 小物 ----------
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function opId() { return 'op_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function sid() { try { var v = localStorage.getItem('seien_demo_sid'); if (!v) { v = 'd' + Math.random().toString(36).slice(2, 10); localStorage.setItem('seien_demo_sid', v); } return v; } catch (e) { return 'd0'; } }
  function toast(msg) {
    var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2600);
  }
  function cardSrc(p) { return '/assets/seien/card-' + p.slug + '.jpg?v=' + p.publicVersion; }
  function publicUrl(p) { return location.origin + '/t/' + p.slug; }
  function me() { return S.people[S.me]; }
  function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
  var ERR = {
    no_stars: 'スターの残高がありません。', limit: '今日のハートは使い切りました（1日10回）。', not_mutual: 'つながってから使えます。',
    consent: '相性の利用に同意していない人がいるため、相性は作りません。', forbidden: 'この操作はできません。', unpublished: '公開が停止されています。',
    pending: '支払いの確定を待っています。', withdrawn: '相手が公開を停止したか、相性の利用への同意を取り消したため、本文を表示できません。',
    canceled: 'この購入はキャンセルされました。', input: '目的と時間帯を入れてください。', not_found: '見つかりません。', amount_mismatch: '金額が一致しません。',
  };
  function errText(e) { return ERR[e] || '操作できませんでした。'; }

  // ---------- 保存（この端末だけ） ----------
  function load() {
    try { var raw = localStorage.getItem(STORE_KEY); if (raw) { var s = JSON.parse(raw); if (s && s.v === 1 && s.people) return s; } } catch (e) { /* 読めなければ初期化 */ }
    return C.initialState(DEMO, { sessionId: sid(), me: 'B' });
  }
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* 保存できなくても画面は続ける */ } }
  // 複数タブで同時に操作しても重ならないよう、最新の状態を読み直してから1つの操作を当てる
  function commit(fn) {
    S = load();
    var r = fn(S);
    if (r && r.state) { S = r.state; save(); }
    return r || {};
  }
  window.addEventListener('storage', function (e) { if (e.key === STORE_KEY) { S = load(); render(); } });

  // ---------- ログイン ----------
  function authed() { return !!(REAL.user || (S.auth && S.auth[S.me] === 'demo')); }
  function authLabel() {
    if (REAL.user) return '実アカウントでログイン中<span class="tag real">実接続</span>';
    if (S.auth && S.auth[S.me] === 'demo') return 'デモのログイン中<span class="tag mock">模擬</span>';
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

  // ---------- 画面の部品 ----------
  function personRow(p, viewer) {
    var common = C.commonLikes(S, viewer, p.id);
    return '<a class="person panel" href="#/p/' + esc(p.slug) + '"><img src="' + esc(cardSrc(p)) + '" alt="" loading="lazy"><div>' +
      '<div class="name">' + esc(p.name) + '</div><div class="sub">代表の好み：' + esc(p.featured) + '</div>' +
      '<div class="sub">「' + esc(p.reason) + '」</div>' +
      (common.length ? '<div class="sub">共通点：' + common.map(esc).join('・') + '</div>' : '') + '</div></a>';
  }
  function likeChips(p, viewer) {
    var mine = viewer && viewer !== p.id ? S.people[viewer].likes : [];
    return '<div class="chips">' + p.likes.map(function (l) {
      return '<a class="chip' + (mine.indexOf(l) >= 0 ? ' common' : '') + '" href="#/like/' + encodeURIComponent(l) + '">' + esc(l) + (mine.indexOf(l) >= 0 ? ' ・共通' : '') + '</a>';
    }).join('') + '</div>';
  }

  // ---------- 画面 ----------
  var views = {};

  // 発見：6分類から好みを選ぶ → 同じ好みの公開旅人
  var discTab = 'ゲーム';
  views.discover = function () {
    var m = me();
    var tabs = C.CATEGORIES.map(function (c) { return '<button role="tab" aria-selected="' + (c === discTab) + '" data-tab="' + esc(c) + '">' + esc(c) + '</button>'; }).join('');
    var likes = (S.catalog[discTab] || []).map(function (l) {
      var n = C.searchByLike(S, l, S.me).length;
      return '<a class="chip' + (m.likes.indexOf(l) >= 0 ? ' on' : '') + '" href="#/like/' + encodeURIComponent(l) + '">' + esc(l) + ' <span class="note">' + n + '人</span></a>';
    }).join('');
    return '<h1>好みから旅人を探す</h1><p class="lead">好みを押すと、同じ好みを持つ公開中の旅人が並びます。</p>' +
      '<div class="tabs" role="tablist">' + tabs + '</div><div class="chips">' + likes + '</div>' +
      '<h2>あなたの代表の好み</h2><div class="panel"><p><b>' + esc(m.featured) + '</b></p><p class="quote">' + esc(m.reason) + '</p>' +
      '<p class="note">代表の好みと一言は「自分のカード」で変えられます。</p></div>';
  };
  views.like = function (like) {
    var list = C.searchByLike(S, like, S.me);
    return '<p><a href="#/discover">← 好みを選び直す</a></p><h1>「' + esc(like) + '」が好きな旅人</h1>' +
      '<p class="lead">' + esc(C.categoryOf(S.catalog, like)) + '・' + list.length + '人（一覧への掲載を選んだ人だけ）</p>' +
      (list.length ? list.map(function (p) { return personRow(p, S.me); }).join('') : '<div class="panel"><p>まだ見つかりません。</p></div>');
  };

  // 公開プロフィール
  views.p = function (slug) {
    var who = C.personBySlug(S, slug);
    var p = who ? C.publicProfile(S, who.id) : null;
    if (!p) return '<h1>公開されていません</h1><p class="lead">このカードは公開が停止されたか、存在しません。</p><p><a href="#/discover">好みから旅人を探す</a></p>';
    var own = p.id === S.me;
    var mutual = C.isMutual(S, S.me, p.id);
    var disc = C.disclosedTo(S, S.me, p.id);
    var h = '<img class="card-img" src="' + esc(cardSrc(p)) + '" alt="' + esc(p.name) + 'さんの旅人カード">' +
      '<h1>' + esc(p.name) + '</h1>' + (p.bio ? '<p class="quote">' + esc(p.bio) + '</p>' : '');
    h += '<h2>私の旅</h2><div class="panel"><dl class="kv"><dt>遊び方</dt><dd>' + p.likes.filter(function (l) { return C.categoryOf(S.catalog, l) === 'ゲーム'; }).map(esc).join('・') + '</dd>' +
      '<dt>活動時間</dt><dd>' + esc(p.hours) + '</dd><dt>端末</dt><dd>' + esc(p.platform) + '</dd><dt>VC</dt><dd>' + esc(p.vc) + '</dd></dl></div>';
    if (p.personality) h += '<h2>私という人間</h2><div class="panel"><p>' + esc(p.personality) + '</p></div>';
    h += '<h2>代表の好み</h2><div class="panel"><p><b>' + esc(p.featured) + '</b></p><p class="quote">' + esc(p.reason) + '</p></div>' +
      '<h2>好み</h2>' + likeChips(p, S.me);
    if (Object.keys(disc).length) {
      h += '<h2>' + esc(p.name) + 'さんがあなたに見せている情報</h2><div class="panel"><dl class="kv">' + Object.keys(disc).map(function (k) { return '<dt>' + esc(C.DISCLOSE_FIELDS[k]) + '</dt><dd>' + esc(disc[k]) + '</dd>'; }).join('') + '</dl><p class="note">あなたにだけ表示されています。</p></div>';
    }
    if (own) {
      h += '<div class="notice">これはあなたの公開ページです。<a href="#/card">公開の設定を変える</a></div>';
    } else {
      var hs = S.hearts.some(function (x) { return x.from === S.me && x.to === p.id && x.day === C.today(); });
      var ss = S.starTransfers.some(function (x) { return x.from === S.me && x.to === p.id; });
      var rs = S.starTransfers.some(function (x) { return x.from === p.id && x.to === S.me; });
      h += '<h2>相性・交流</h2><div class="panel">' +
        '<a class="btn block" href="#/compat/' + esc(p.slug) + '" data-auth>無料で相性を見る</a>' +
        '<div class="row"><button class="btn heart" data-act="heart" data-to="' + esc(p.id) + '"' + (hs ? ' disabled' : '') + '>' + (hs ? '♡ 送りました' : '♡ ハート（気軽な関心）') + '</button>' +
        '<button class="btn star" data-act="star" data-to="' + esc(p.id) + '"' + (ss ? ' disabled' : '') + '>' + (ss ? '☆ 送りました' : rs ? '☆ スターを返す（無料）' : '☆ スター（つながりたい）') + '</button></div>' +
        '<p class="note">スター残高：' + (S.stars[S.me] | 0) + '。新しいスターは1つ使います。届いたスターへの返信は無料です。' + (mutual ? '' : '') + '</p>' +
        (mutual ? '<div class="notice">つながりました。<a href="#/invite/' + esc(p.slug) + '">初めてのマルチに誘う</a></div>' : '') + '</div>';
    }
    return h;
  };

  // ログイン（実アカウント／デモの模擬）
  views.login = function () {
    return '<h1>ログイン</h1><p class="lead">ログインすると、相性を見たり、カードを公開したりできます。ログイン後は元の画面に戻ります。</p>' +
      '<div class="panel"><button class="btn block" data-act="real-login">Google でログイン<span class="tag real">実接続</span></button>' +
      '<p class="note">既存のアカウント（Preview の接続先）を使います。ログイン後はマイページを経由して、この画面の元の相手へ戻ります。' + (REAL.error ? '<br>この環境ではログインの設定を読めませんでした（' + esc(REAL.error) + '）。' : '') + '</p></div>' +
      '<div class="panel"><button class="btn ghost block" data-act="demo-login">デモとしてログインした状態にする<span class="tag mock">模擬</span></button>' +
      '<p class="note">Preview 専用。この端末の画面の印だけで、サーバーの権限は発行しません。</p></div>';
  };

  // 無料相性＋有料相性の入口
  views.compat = function (slug) {
    var who = C.personBySlug(S, slug);
    if (!who) return views.p(slug);
    if (needAuth('#/compat/' + slug)) return '';
    var c = C.freeCompat(S, S.me, who.id);
    if (!c.ok) return '<h1>相性</h1><p>' + esc(errText(c.error)) + '</p>';
    var h = '<p><a href="#/p/' + esc(slug) + '">← ' + esc(who.name) + 'さんのページ</a></p><h1>' + esc(me().name) + 'さんと' + esc(who.name) + 'さん</h1>';
    if (!c.consent) {
      h += '<div class="notice warn">' + (c.missing === 'self' ? 'あなたが' : esc(who.name) + 'さんが') + '相性の利用に同意していないため、診断から相性は作りません。</div>' +
        '<h2>共通の好みから話しかける</h2><div class="panel"><p>' + esc(c.starter.text) + '</p><p class="basis note">根拠：' + esc(c.starter.basis) + '</p></div>';
      return h;
    }
    h += '<p class="lead">一致率のような数値は出しません。根拠と一緒に、話しかけるきっかけを3つ。</p><div class="panel">' + c.items.map(function (it) {
      return '<div class="item"><div class="label">' + esc(it.label) + (it.kind === 'like' ? '<span class="tag">好みの共通点</span>' : it.kind === 'diagnosis' ? '<span class="tag">公開情報から</span>' : '') + '</div><p>' + esc(it.text) + '</p><div class="basis">根拠：' + esc(it.basis) + '</div></div>';
    }).join('') + '</div>';
    var q = C.quote(S, S.me, who.id);
    var paid = S.purchases.filter(function (x) { return x.buyer === S.me && x.subject === who.id && x.status === 'paid'; })[0];
    h += '<h2>もっと詳しく（有料）</h2><div class="panel">';
    if (paid) h += '<p>購入済みです。</p><a class="btn block" href="#/report/' + esc(paid.id) + '">詳細を開く</a>';
    else h += '<p>合いやすい場面・違いが出る場面・調整方法・誘い文例。</p><p class="note">' + esc(q.excludes) + '</p><button class="btn block" data-act="buy" data-to="' + esc(who.id) + '">内容と金額を確認する（' + C.REPORT_PRICE_JPY + '円）</button>';
    h += '<p class="note">' + esc(C.SUBSCRIPTION.note) + '</p></div>';
    return h;
  };

  // 購入前の確認と、テスト決済（模擬）
  views.checkout = function (pid) {
    var p = S.purchases.filter(function (x) { return x.id === pid && x.buyer === S.me; })[0];
    if (!p) return '<h1>購入</h1><p>' + esc(errText('forbidden')) + '</p>';
    if (p.status === 'paid') { setTimeout(function () { go('#/report/' + pid); }, 0); return ''; }
    var q = C.quote(S, p.buyer, p.subject);
    var h = '<h1>購入内容の確認</h1><div class="panel"><dl class="kv"><dt>購入する人</dt><dd>' + esc(q.buyer) + '</dd><dt>相手</dt><dd>' + esc(q.subject) + '</dd><dt>内容</dt><dd>' + esc(q.item) + '</dd><dt>税込総額</dt><dd class="price">' + q.totalJPY + '円</dd></dl><p class="note">' + esc(q.excludes) + '</p></div>';
    if (p.status === 'canceled') return h + '<div class="notice warn">この購入はキャンセルしました。</div><a class="btn block" href="#/compat/' + esc(S.people[p.subject].slug) + '">相性に戻る</a>';
    if (p.paying) return h + '<div class="notice">支払いを受け付けました。確定の通知を待っています…</div>' + qaPanel(p);
    return h + '<div class="notice warn">テスト決済の模擬です（Preview 専用）。実際の請求は起きません。<span class="tag mock">模擬</span></div>' +
      '<button class="btn block" data-act="pay" data-id="' + esc(p.id) + '">テスト決済で支払う（500円）</button>' +
      '<button class="btn ghost block" data-act="cancel" data-id="' + esc(p.id) + '">キャンセルする</button>' + qaPanel(p);
  };
  function qaPanel(p) {
    return '<details class="qa"><summary>確認用（支払通知の遅延・重複）</summary><div class="row">' +
      '<button class="btn ghost" data-act="webhook" data-id="' + esc(p.id) + '" data-evt="evt_' + esc(p.id) + '">通知を届ける</button>' +
      '<button class="btn ghost" data-act="webhook" data-id="' + esc(p.id) + '" data-evt="evt_' + esc(p.id) + '">同じ通知をもう一度</button></div>' +
      '<p class="note">「テスト決済で支払う」は通知を2秒遅らせて届けます。同じ通知は1回だけ処理します。</p></details>';
  }
  views.report = function (pid) {
    var r = C.readReport(S, S.me, pid);
    if (!r.ok) return '<h1>相性の詳細</h1><div class="notice warn">' + esc(errText(r.error)) + '</div><p><a href="#/me">マイページへ</a></p>';
    var R = r.report;
    return '<h1>' + esc(R.title) + '</h1><p class="lead">根拠：' + esc(R.basis) + '</p><div class="panel">' +
      '<div class="item"><div class="label">合いやすい場面</div><p>' + esc(R.good) + '</p></div>' +
      '<div class="item"><div class="label">違いが出る場面</div><p>' + esc(R.differ) + '</p></div>' +
      '<div class="item"><div class="label">調整方法</div><p>' + esc(R.adjust) + '</p></div>' +
      '<div class="item"><div class="label">誘い文例</div><p class="quote">' + esc(R.invite) + '</p></div></div>' +
      '<p class="note">購入した人だけが読めます。いつでもマイページから開き直せます。</p><a class="btn ghost block" href="#/me">閉じる</a>';
  };

  // 初マルチの誘い
  views.invite = function (slug) {
    var who = C.personBySlug(S, slug);
    if (!who || !C.isMutual(S, S.me, who.id)) return '<h1>誘う</h1><p>' + esc(errText('not_mutual')) + '</p>';
    var games = S.catalog['ゲーム'] || [];
    var ov = C.hoursOverlap(me().hours, who.hours);
    return '<p><a href="#/p/' + esc(slug) + '">← ' + esc(who.name) + 'さんのページ</a></p><h1>' + esc(who.name) + 'さんを初めてのマルチに誘う</h1>' +
      '<form class="panel" id="inviteForm"><label class="field">目的<select name="purpose">' + games.map(function (g) { return '<option' + (who.likes.indexOf(g) >= 0 && me().likes.indexOf(g) >= 0 ? ' selected' : '') + '>' + esc(g) + '</option>'; }).join('') + '<option>デイリー</option></select></label>' +
      '<label class="field">時間帯<input name="slot" maxlength="30" value="' + esc(ov ? '週末 ' + ov.split('〜')[0] : '週末 21:00') + '"></label>' +
      '<label class="field">VC<select name="vc"><option>VCなし</option><option>VCあり</option><option>どちらでも</option></select></label>' +
      '<button class="btn block" type="submit">誘いを送る</button><p class="note">デモの操作です。実際のメッセージや通知は送られません。</p></form>';
  };

  // 自分のカード（公開・一覧・停止・同意・代表の好み）
  views.card = function () {
    var m = me();
    var h = '<h1>自分のカード</h1><img class="card-img" src="' + esc(cardSrc(m)) + '" alt="">' +
      '<p class="note">カードの見た目は<a href="/traveler">カードメーカー</a>で作れます（ログインなし・PNG 保存可）。ここでは公開の設定をします。</p>' +
      '<div class="panel"><div class="note">' + authLabel() + '</div></div>' +
      '<form class="panel" id="cardForm"><label class="field">代表の好み<select name="featured">' + m.likes.map(function (l) { return '<option' + (l === m.featured ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field">選んだ理由（一言）<textarea name="reason" maxlength="80" rows="2">' + esc(m.reason) + '</textarea></label>' +
      '<label class="field">ひとこと（公開ページの先頭）<textarea name="bio" maxlength="140" rows="2">' + esc(m.bio) + '</textarea></label>' +
      '<label class="switch">URL で公開する<input type="checkbox" name="published"' + (m.published ? ' checked' : '') + '></label>' +
      '<label class="switch">好みの一覧に載せる（URL の公開とは別）<input type="checkbox" name="listed"' + (m.listed ? ' checked' : '') + '></label>' +
      '<label class="switch">相性の利用に同意する<input type="checkbox" name="compatibilityConsent"' + (m.compatibilityConsent ? ' checked' : '') + '></label>' +
      '<label class="switch">年齢を公開ページに出す（初期設定：出さない）<input type="checkbox" name="agePublic"' + (m.agePublic ? ' checked' : '') + '></label>' +
      '<label class="switch">性別を公開ページに出す（初期設定：出さない）<input type="checkbox" name="genderPublic"' + (m.genderPublic ? ' checked' : '') + '></label>' +
      '<button class="btn block" type="submit">保存する</button></form>' +
      (m.published ? '<a class="btn ghost block" href="#/published">公開ページを共有する</a>' : '');
    return h;
  };
  // 公開完了：X 投稿・URL コピー・公開ページ確認・公開 PNG の保存
  views.published = function () {
    var m = me();
    if (!m.published) return '<h1>公開していません</h1><p><a href="#/card">自分のカードへ</a></p>';
    var url = publicUrl(m);
    var text = '旅人カードを公開しました。' + m.featured + 'が好きな人、一緒に旅しませんか？';
    return '<h1>公開しました</h1><img class="card-img" src="' + esc(cardSrc(m)) + '" alt=""><div class="panel">' +
      '<label class="field">投稿文（編集できます）<textarea id="postText" rows="3" maxlength="120">' + esc(text) + '</textarea></label>' +
      '<p class="note">公開 URL：<span id="pubUrl">' + esc(url) + '</span></p>' +
      '<button class="btn block" data-act="x">X の投稿画面を開く</button>' +
      '<p class="note">画像を添えるときは、先に「公開用の画像を保存」→ X の投稿画面で画像を添付してください。URL だけでもカード画像付きで表示されます。</p>' +
      '<div class="row"><button class="btn ghost" data-act="png">公開用の画像を保存</button><button class="btn ghost" data-act="copy">URL をコピー</button></div>' +
      '<a class="btn ghost block" href="/t/' + esc(m.slug) + '" target="_blank" rel="noopener">公開ページを確認する</a>' +
      '<p class="note">公開用の画像と公開ページには、年齢・性別など公開を許可していない情報は入りません。</p></div>';
  };

  // マイページ：受信・返信・成立・開示・誘い・購入
  views.me = function () {
    var ib = C.inbox(S, S.me);
    var name = function (id) { return esc(S.people[id].name); };
    var slug = function (id) { return esc(S.people[id].slug); };
    var h = '<h1>マイページ</h1><div class="panel"><dl class="kv"><dt>名前</dt><dd>' + esc(me().name) + '</dd><dt>スター残高</dt><dd>' + (S.stars[S.me] | 0) + '</dd><dt>今日のハート</dt><dd>あと ' + (S.heartDailyLimit - S.hearts.filter(function (x) { return x.from === S.me && x.day === C.today(); }).length) + ' 回</dd><dt>ログイン</dt><dd>' + authLabel() + '</dd></dl></div>';
    h += '<h2>届いたハート・スター</h2><div class="panel">';
    var got = ib.hearts.map(function (x) { return { from: x.from, kind: 'heart' }; }).concat(ib.starsReceived.map(function (x) { return { from: x.from, kind: 'star' }; }));
    if (!got.length) h += '<p class="note">まだありません。</p>';
    got.forEach(function (g) {
      var replied = g.kind === 'star' && ib.starsSent.some(function (x) { return x.to === g.from; });
      h += '<div class="item"><p>' + (g.kind === 'heart' ? '♡ ' : '☆ ') + '<a href="#/p/' + slug(g.from) + '">' + name(g.from) + '</a>さんから' + (g.kind === 'heart' ? 'ハート' : 'スター') + '</p>' +
        (g.kind === 'star' && !replied ? '<button class="btn star" data-act="star" data-to="' + esc(g.from) + '">☆ スターを返す（無料）</button>' : g.kind === 'star' ? '<p class="note">返しました</p>' : '') + '</div>';
    });
    h += '</div><h2>つながった相手</h2><div class="panel">';
    if (!ib.connections.length) h += '<p class="note">スターを送り合うと、つながります。</p>';
    ib.connections.forEach(function (id) {
      var given = ib.grantsGiven.filter(function (g) { return g.viewer === id; }).map(function (g) { return g.field; });
      h += '<div class="item"><p><a href="#/p/' + slug(id) + '">' + name(id) + '</a>さん ・ <a href="#/invite/' + slug(id) + '">初マルチに誘う</a></p>' +
        '<p class="note">' + name(id) + 'さんにだけ見せる情報（項目ごと・いつでも取り消せます）</p>' +
        Object.keys(C.DISCLOSE_FIELDS).map(function (f) {
          var has = !!me()[f];
          return '<label class="switch">' + esc(C.DISCLOSE_FIELDS[f]) + (has ? '（' + esc(me()[f]) + '）' : '（未入力）') + '<input type="checkbox" data-grant="' + esc(f) + '" data-to="' + esc(id) + '"' + (given.indexOf(f) >= 0 ? ' checked' : '') + (has ? '' : ' disabled') + '></label>';
        }).join('') + '</div>';
    });
    h += '</div><h2>マルチの誘い</h2><div class="panel">';
    if (!ib.invitesReceived.length && !ib.invitesSent.length) h += '<p class="note">まだありません。</p>';
    ib.invitesReceived.forEach(function (i) {
      h += '<div class="item"><p>' + name(i.from) + 'さんから：<span class="quote">' + esc(i.message) + '</span></p>' +
        (i.reply ? '<p class="note">あなたの返答：' + esc(C.INVITE_REPLIES[i.reply]) + '</p>' : '<div class="row">' + Object.keys(C.INVITE_REPLIES).map(function (k) { return '<button class="btn ghost" data-act="reply" data-id="' + esc(i.id) + '" data-reply="' + k + '">' + esc(C.INVITE_REPLIES[k]) + '</button>'; }).join('') + '</div>') + '</div>';
    });
    ib.invitesSent.forEach(function (i) {
      h += '<div class="item"><p>' + name(i.to) + 'さんへ：<span class="quote">' + esc(i.message) + '</span></p><p class="note">' + (i.reply ? name(i.to) + 'さんの返答：<b>' + esc(C.INVITE_REPLIES[i.reply]) + '</b>' : '返答待ち') + '</p></div>';
    });
    h += '<p class="note">誘いはデモの操作で、実際の連絡にはつながりません。困った時はマンデーへの相談をご案内します（デモでは案内のみ）。</p></div>';
    h += '<h2>購入した相性の詳細</h2><div class="panel">';
    if (!ib.purchases.length) h += '<p class="note">まだありません。</p>';
    ib.purchases.forEach(function (p) {
      h += '<div class="item"><p>' + name(p.subject) + 'さんとの相性の詳細 ・ ' + p.amountJPY + '円 ・ ' + ({ paid: '購入済み', pending: '確定待ち', canceled: 'キャンセル' })[p.status] + '</p>' +
        (p.status === 'paid' ? '<a class="btn ghost" href="#/report/' + esc(p.id) + '">もう一度読む</a>' : p.status === 'pending' ? '<a class="btn ghost" href="#/checkout/' + esc(p.id) + '">手続きに戻る</a>' : '') + '</div>';
    });
    return h + '</div>';
  };

  // ---------- 描画・ルーティング ----------
  function route() {
    var m = /^#\/([a-z]+)(?:\/(.*))?$/.exec(location.hash || '');
    var name = m ? m[1] : 'discover', arg = m && m[2] ? decodeURIComponent(m[2]) : '';
    return { name: views[name] ? name : 'discover', arg: arg };
  }
  function render() {
    if (!S) return;
    var r = route();
    var body = views[r.name](r.arg);
    if (body === '') return;
    var unread = C.inbox(S, S.me).starsReceived.filter(function (x) { return !S.starTransfers.some(function (y) { return y.from === S.me && y.to === x.from; }); }).length +
      C.inbox(S, S.me).invitesReceived.filter(function (i) { return !i.reply; }).length;
    root.innerHTML =
      '<div class="demo-bar"><b>デモ（Preview 専用）</b>：操作はこの端末の中だけで、実際の連絡・請求は起きません。役割を切り替えて、送った側と受け取った側を確かめられます。</div>' +
      '<div class="wrap"><header class="top"><a class="brand" href="#/discover">星縁</a><div class="roles" role="group" aria-label="役割の切替（デモ）">' +
      Object.keys(S.people).map(function (k) { return '<button data-role="' + esc(k) + '" aria-pressed="' + (k === S.me) + '">' + esc(S.people[k].name) + '</button>'; }).join('') +
      '<button class="reset" data-act="reset" title="この端末のデモを初期化">初期化</button></div></header>' +
      body + '</div>' +
      '<nav class="bottom"><a href="#/discover" class="' + (r.name === 'discover' || r.name === 'like' ? 'on' : '') + '">発見</a><a href="#/card" class="' + (r.name === 'card' || r.name === 'published' ? 'on' : '') + '">自分のカード</a><a href="#/me" class="' + (r.name === 'me' ? 'on' : '') + '">マイページ' + (unread ? '<span class="badge">' + unread + '</span>' : '') + '</a></nav>';
    window.scrollTo(0, 0);
  }

  // ---------- 操作 ----------
  function act(el) {
    var a = el.getAttribute('data-act'), to = el.getAttribute('data-to'), id = el.getAttribute('data-id');
    var r;
    if (a === 'reset') {
      if (!confirm('この端末のデモを初期状態に戻します（他の人には影響しません）。')) return;
      try { localStorage.removeItem(STORE_KEY); } catch (e) { /* 続ける */ }
      S = load(); save(); toast('初期化しました'); go('#/discover'); return;
    }
    if (a === 'heart') { if (needAuth(location.hash)) return; el.disabled = true; r = commit(function (s) { return C.sendHeart(s, s.me, to); }); toast(r.ok ? (r.duplicate ? '今日は送り済みです' : 'ハートを送りました') : errText(r.error)); }
    else if (a === 'star') { if (needAuth(location.hash)) return; el.disabled = true; var op = opId(); r = commit(function (s) { return C.sendStar(s, s.me, to, op); }); toast(r.ok ? (r.duplicate ? '送り済みです' : r.mutual ? 'つながりました' : r.reply ? 'スターを返しました（無料）' : 'スターを送りました') : errText(r.error)); }
    else if (a === 'buy') {
      var op2 = opId(); r = commit(function (s) { return C.startPurchase(s, s.me, to, op2); });
      if (!r.ok) { toast(errText(r.error)); }
      else if (r.already) { toast('購入済みです'); go('#/report/' + r.purchase.id); return; }
      else if (r.purchase) { go('#/checkout/' + r.purchase.id); return; }
    }
    else if (a === 'pay') {
      el.disabled = true;
      commit(function (s) { var p = s.purchases.filter(function (x) { return x.id === id; })[0]; if (p) p.paying = true; return { state: s }; });
      render();
      // 支払通知（模擬）：少し遅れて届く
      setTimeout(function () { deliver(id, 'evt_' + id); }, 2000);
      return;
    }
    else if (a === 'webhook') { deliver(id, el.getAttribute('data-evt')); return; }
    else if (a === 'cancel') { r = commit(function (s) { return C.cancelPurchase(s, id, s.me); }); toast(r.ok ? 'キャンセルしました' : errText(r.error)); }
    else if (a === 'reply') { r = commit(function (s) { return C.replyInvite(s, s.me, id, el.getAttribute('data-reply')); }); toast(r.ok ? '返答しました' : errText(r.error)); }
    else if (a === 'real-login') { realLogin(); return; }
    else if (a === 'demo-login') { commit(function (s) { s.auth = s.auth || {}; s.auth[s.me] = 'demo'; return { state: s }; }); afterAuth(); return; }
    else if (a === 'x') {
      var m = me(), t = document.getElementById('postText').value;
      window.open('https://x.com/intent/post?text=' + encodeURIComponent(t) + '&url=' + encodeURIComponent(publicUrl(m)), '_blank', 'noopener');
      return;
    }
    else if (a === 'copy') { var u = publicUrl(me()); (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { toast('URL をコピーしました'); }, function () { prompt('URL', u); }); return; }
    else if (a === 'png') { savePng(me()); return; }
    render();
  }
  function deliver(pid, evt) {
    var p = S.purchases.filter(function (x) { return x.id === pid; })[0];
    var r = commit(function (s) { return C.confirmPayment(s, pid, evt, p ? p.amountJPY : 0); });
    if (r.ok && !r.duplicate && location.hash === '#/checkout/' + pid) { toast('支払いが確定しました'); go('#/report/' + pid); }
    else toast(r.duplicate ? '同じ通知は処理済みです' : r.ok ? '確定しました' : errText(r.error));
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
  root.addEventListener('click', function (e) {
    var role = e.target.closest('[data-role]');
    if (role) { commit(function (s) { s.me = role.getAttribute('data-role'); return { state: s }; }); toast(S.people[S.me].name + 'さんとして操作します'); render(); return; }
    var tab = e.target.closest('[data-tab]');
    if (tab) { discTab = tab.getAttribute('data-tab'); render(); return; }
    var a = e.target.closest('[data-act]');
    if (a) { e.preventDefault(); act(a); return; }
    var au = e.target.closest('a[data-auth]');
    if (au && !authed()) { e.preventDefault(); needAuth(au.getAttribute('href')); }
  });
  root.addEventListener('change', function (e) {
    var g = e.target.closest('[data-grant]');
    if (!g) return;
    var f = g.getAttribute('data-grant'), to = g.getAttribute('data-to');
    var r = commit(function (s) { return g.checked ? C.grant(s, s.me, to, f) : C.revoke(s, s.me, to, f); });
    toast(r.ok ? (g.checked ? S.people[to].name + 'さんにだけ表示します' : '表示を取り消しました') : errText(r.error));
    render();
  });
  root.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, fd = {};
    Array.prototype.forEach.call(f.elements, function (el) { if (el.name) fd[el.name] = el.type === 'checkbox' ? el.checked : el.value; });
    if (f.id === 'inviteForm') {
      var slug = route().arg, who = C.personBySlug(S, slug), op = opId();
      var r = commit(function (s) { return C.sendInvite(s, s.me, who.id, fd, op); });
      toast(r.ok ? '誘いを送りました' : errText(r.error));
      if (r.ok) go('#/me');
    } else if (f.id === 'cardForm') {
      if (fd.published && !me().published && needAuth('#/card')) return;
      var wasPub = me().published;
      var r2 = commit(function (s) { return C.setOwnerFlags(s, s.me, s.me, fd); });
      toast(r2.ok ? '保存しました' : errText(r2.error));
      if (r2.ok && fd.published && !wasPub) { go('#/published'); return; }
      render();
    }
  });
  window.addEventListener('hashchange', render);

  // ---------- 起動 ----------
  fetch('/assets/seien/demo.json').then(function (r) { return r.json(); }).then(function (d) {
    DEMO = d; S = load(); save();
    if (!location.hash) {
      var start = root.getAttribute('data-start');
      if (start) history.replaceState(null, '', '#/p/' + start);
    }
    render(); initReal();
  }).catch(function () { root.innerHTML = '<div class="closed">読み込めませんでした。通信を確かめて、もう一度開いてください。</div>'; });
})();

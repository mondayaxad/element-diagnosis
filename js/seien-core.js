// js/seien-core.js — 星縁（仮）の交流デモの中核（画面・保存先に依存しない純粋な処理）。
//   ・ブラウザでは window.SeienCore、Node（テスト・API）では module.exports。
//   ・状態は1つの JSON（people・hearts・stars・purchases・grants・invites…）。各操作は新しい状態と結果を返す（引数の状態は変えない）。
//   ・権限の判断（誰が何を読めるか・何を消費するか）はすべてここ。画面と API は同じ関数を使う。
//   ・根拠のない一致率（%）は出さない。診断由来の相性は、双方が相性の利用に同意している時だけ作る。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SeienCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CATEGORIES = ['心理', 'グルメ', '価値観', 'お酒', '生活', 'ゲーム'];
  var DISCLOSE_FIELDS = { age: '年齢', gender: '性別', uid: 'ゲームUID' };
  var INVITE_REPLIES = { join: '参加したい', reschedule: '別の時間を相談', pass: '今回は見送る' };
  var REPORT_PRICE_JPY = 500;
  var SUBSCRIPTION = { priceJPY: 1000, perDay: 1, note: '月額案（仮設定）：月1,000円で1日1件の紹介見本まで。条件は確定していません。' };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  // ---------- 初期状態 ----------
  function initialState(demo, opts) {
    var o = opts || {};
    var people = {};
    (demo.people || []).forEach(function (p) {
      people[p.id] = {
        id: p.id, slug: slugOf(p), name: p.name, element: p.element, hours: p.hours, platform: p.platform, vc: p.vc,
        likes: (p.likes || []).slice(), featured: p.featured, reason: p.reason,
        bio: p.bio || '', personality: p.personality || '',
        age: p.age || '', gender: p.gender || '', uid: p.uid || '',
        agePublic: p.agePublic === true, genderPublic: p.genderPublic === true,
        listed: p.listed === true, published: p.published === true, publicVersion: p.published ? 1 : 0,
        compatibilityConsent: p.compatibilityConsent === true,
      };
    });
    var stars = {};
    (demo.people || []).forEach(function (p) { stars[p.id] = Math.max(0, p.stars | 0); });
    var init = demo.initialState || {};
    return {
      v: 1,
      sessionId: o.sessionId || '',
      me: o.me && people[o.me] ? o.me : (demo.people && demo.people[0] ? demo.people[0].id : ''),
      catalog: clone(demo.catalog || {}),
      people: people,
      heartDailyLimit: init.heartDailyLimit || 10,
      hearts: [],
      stars: stars,
      starTransfers: [],
      purchases: [],
      processedEvents: [],
      grants: [],
      invites: [],
      ops: [],
      auth: {},
      sampleReport: demo.sampleReport ? clone(demo.sampleReport) : null,
      seq: 0,
    };
  }

  var SLUGS = { Aster: 'aster', '澪': 'mio', '紫苑': 'shion' };
  function slugOf(p) { return p.slug || SLUGS[p.name] || String(p.id).toLowerCase(); }
  function personBySlug(state, slug) {
    var ks = Object.keys(state.people);
    for (var i = 0; i < ks.length; i++) if (state.people[ks[i]].slug === slug) return state.people[ks[i]];
    return null;
  }
  function nextId(s, prefix) { s.seq = (s.seq | 0) + 1; return prefix + s.seq; }

  // 同じ操作（同じ opId）を二度処理しない。連打・複数タブ・通知の重複に使う
  function seenOp(s, opId) {
    if (!opId) return false;
    if (s.ops.indexOf(opId) >= 0) return true;
    s.ops.push(opId);
    if (s.ops.length > 500) s.ops = s.ops.slice(-500);
    return false;
  }

  function categoryOf(catalog, like) {
    for (var i = 0; i < CATEGORIES.length; i++) {
      var c = CATEGORIES[i];
      if ((catalog[c] || []).indexOf(like) >= 0) return c;
    }
    return '';
  }

  // ---------- 公開プロフィール ----------
  // 公開ページ・公開 PNG・OGP は、この1つの射影から作る（年齢・性別・UID は公開許可が無ければ出さない。デモは常に非公開）
  function publicProfile(state, id) {
    var p = state.people[id];
    if (!p || !p.published) return null;
    var out = {
      id: p.id, slug: p.slug, name: p.name, element: p.element, hours: p.hours, platform: p.platform, vc: p.vc,
      likes: p.likes.slice(), featured: p.featured, reason: p.reason, bio: p.bio, personality: p.personality,
      publicVersion: p.publicVersion,
    };
    if (p.agePublic && p.age) out.age = p.age;
    if (p.genderPublic && p.gender) out.gender = p.gender;
    return out;
  }

  // 一覧（同じ好みの公開旅人）。一覧掲載と URL 公開は別：listed=false でも URL からは読める
  function searchByLike(state, like, viewer) {
    return Object.keys(state.people).map(function (k) { return state.people[k]; })
      .filter(function (p) { return p.published && p.listed && p.id !== viewer && p.likes.indexOf(like) >= 0; })
      .map(function (p) { return publicProfile(state, p.id); });
  }

  function commonLikes(state, a, b) {
    var A = state.people[a], B = state.people[b];
    if (!A || !B) return [];
    return A.likes.filter(function (l) { return B.likes.indexOf(l) >= 0; });
  }

  // "21:00–24:00" → [1260, 1440]（分）。24:00 も可。日をまたぐ時は終わりに 1440 を足す
  function parseHours(h) {
    var m = /^(\d{1,2}):(\d{2})\s*[–\-~〜]\s*(\d{1,2}):(\d{2})$/.exec(String(h || '').trim());
    if (!m) return null;
    var a = (+m[1]) * 60 + (+m[2]), b = (+m[3]) * 60 + (+m[4]);
    if (b <= a) b += 1440;
    return [a, b];
  }
  function fmt(min) { min = ((min % 1440) + 1440) % 1440; return (min / 60 | 0) + ':' + ('0' + (min % 60)).slice(-2); }
  function hoursOverlap(h1, h2) {
    var a = parseHours(h1), b = parseHours(h2);
    if (!a || !b) return '';
    var s = Math.max(a[0], b[0]), e = Math.min(a[1], b[1]);
    if (e - s < 30) return '';
    return fmt(s) + '〜' + fmt(e);
  }

  // ---------- 無料相性 ----------
  // 双方の同意が無い時は、診断由来の相性は作らない（好みの共通点から話題を出すだけ。kind で区別）
  function freeCompat(state, viewer, subject) {
    var A = state.people[viewer], B = state.people[subject];
    if (!A || !B || viewer === subject) return { ok: false, error: 'not_found' };
    if (!B.published) return { ok: false, error: 'unpublished' };
    var likes = commonLikes(state, viewer, subject);
    var starter = likes.length
      ? { kind: 'like', text: '共通の好み「' + likes[0] + '」の話から始めてみましょう。', basis: '好みの共通点' }
      : { kind: 'like', text: B.name + 'さんの代表の好み「' + B.featured + '」について聞いてみましょう。', basis: '相手の公開プロフィール' };
    if (!(A.compatibilityConsent && B.compatibilityConsent)) {
      return { ok: true, consent: false, missing: !A.compatibilityConsent ? 'self' : 'subject', likes: likes, starter: starter, items: [] };
    }
    var ov = hoursOverlap(A.hours, B.hours);
    var items = [];
    // 共通点・理由・誘い方を1件ずつ
    items.push({ kind: 'like', label: '共通点', text: likes.length ? '二人とも「' + likes.join('」「') + '」が好きです。' : '好みの重なりはまだ見つかっていません。', basis: '好みの共通点（本人が選んだもの）' });
    items.push({ kind: 'diagnosis', label: '理由', text: ov ? ov + 'は二人とも遊べる時間帯です。' : '活動時間は重なりが少ないので、週末に合わせると会いやすそうです。', basis: '公開された活動時間（' + A.hours + ' / ' + B.hours + '）' });
    var inv = state.sampleReport && state.sampleReport.buyer === viewer && state.sampleReport.subject === subject
      ? state.sampleReport.invite
      : (ov ? ov.split('〜')[0] + 'ごろ、' : '') + (likes[0] ? likes[0] + 'を' : '') + '30分ほど一緒にしませんか？';
    items.push({ kind: 'invite', label: '誘い方', text: inv, basis: 'VC の希望（' + B.vc + '）に合わせた文例' });
    return { ok: true, consent: true, likes: likes, starter: starter, items: items, overlap: ov };
  }

  // ---------- 有料相性（単品 500円・テスト決済） ----------
  function purchaseOf(state, buyer, subject, status) {
    for (var i = 0; i < state.purchases.length; i++) {
      var p = state.purchases[i];
      if (p.buyer === buyer && p.subject === subject && (!status || p.status === status)) return p;
    }
    return null;
  }
  // 購入前の確認（購入する2人・内容・税込総額）
  function quote(state, buyer, subject) {
    var A = state.people[buyer], B = state.people[subject];
    if (!A || !B || buyer === subject) return { ok: false, error: 'not_found' };
    var c = freeCompat(state, buyer, subject);
    if (!c.ok) return c;
    if (!c.consent) return { ok: false, error: 'consent' };
    return { ok: true, buyer: A.name, subject: B.name, item: A.name + 'さんと' + B.name + 'さんの相性の詳細（合いやすい場面・違いが出る場面・調整方法・誘い文例）', totalJPY: REPORT_PRICE_JPY, taxIncluded: true,
      excludes: '相手の個人解析の本文や、相手が限定公開している情報は含みません。' };
  }
  // 購入の開始。購入者と対象ペアはここ（サーバー側）で確定。既に購入済みなら既購入として返す。手続き中なら同じものを返す（二重押し）
  function startPurchase(state, buyer, subject, opId) {
    var s = clone(state);
    var q = quote(s, buyer, subject);
    if (!q.ok) return { state: state, ok: false, error: q.error };
    var paid = purchaseOf(s, buyer, subject, 'paid');
    if (paid) return { state: state, ok: true, already: true, purchase: paid };
    var pend = purchaseOf(s, buyer, subject, 'pending');
    if (pend) return { state: state, ok: true, pending: true, purchase: pend };
    if (seenOp(s, opId)) return { state: state, ok: true, duplicate: true };
    var p = { id: nextId(s, 'pur_'), buyer: buyer, subject: subject, status: 'pending', amountJPY: REPORT_PRICE_JPY, createdSeq: s.seq };
    s.purchases.push(p);
    return { state: s, ok: true, purchase: p };
  }
  // 支払通知（検証済みとして渡される）。同じ通知 ID は1回だけ処理する。金額・対象の食い違いは拒否
  function confirmPayment(state, purchaseId, eventId, amountJPY) {
    var s = clone(state);
    if (eventId && s.processedEvents.indexOf(eventId) >= 0) return { state: state, ok: true, duplicate: true };
    var p = s.purchases.filter(function (x) { return x.id === purchaseId; })[0];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    if (amountJPY !== p.amountJPY) return { state: state, ok: false, error: 'amount_mismatch' };
    if (eventId) s.processedEvents.push(eventId);
    if (p.status === 'paid') return { state: s, ok: true, duplicate: true, purchase: p };
    if (p.status === 'canceled') return { state: s, ok: false, error: 'canceled' };
    p.status = 'paid';
    return { state: s, ok: true, purchase: p };
  }
  function cancelPurchase(state, purchaseId, actor) {
    var s = clone(state);
    var p = s.purchases.filter(function (x) { return x.id === purchaseId; })[0];
    if (!p || p.buyer !== actor) return { state: state, ok: false, error: 'forbidden' };
    if (p.status !== 'pending') return { state: state, ok: false, error: 'not_pending' };
    p.status = 'canceled';
    return { state: s, ok: true, purchase: p };
  }
  // 購入したレポートを読めるのは購入者だけ。相手が公開停止・相性の同意を撤回したら、本文の配信を止める（デモの扱い）
  function readReport(state, viewer, purchaseId) {
    var p = state.purchases.filter(function (x) { return x.id === purchaseId; })[0];
    if (!p || p.buyer !== viewer) return { ok: false, error: 'forbidden' };
    if (p.status !== 'paid') return { ok: false, error: p.status === 'pending' ? 'pending' : 'not_paid' };
    var A = state.people[p.buyer], B = state.people[p.subject];
    if (!B.published || !B.compatibilityConsent || !A.compatibilityConsent) return { ok: false, error: 'withdrawn' };
    var c = freeCompat(state, p.buyer, p.subject);
    var sr = state.sampleReport && state.sampleReport.buyer === p.buyer && state.sampleReport.subject === p.subject ? state.sampleReport : null;
    return { ok: true, purchase: p, report: {
      title: A.name + 'さんと' + B.name + 'さん',
      basis: sr ? sr.basis : (c.likes.length ? '共通の' + c.likes[0] + 'と活動時間' : '活動時間と遊び方'),
      good: sr ? sr.free : c.items[0].text + ' ' + c.items[1].text,
      differ: B.vc !== A.vc ? 'VC の希望が違います（' + A.name + '：' + A.vc + ' / ' + B.name + '：' + B.vc + '）。' : '遊ぶ時間の長さに違いが出るかもしれません。',
      adjust: sr ? sr.detail : '最初は30分ほどで区切り、続けるかどうかをその場で決めると気楽です。',
      invite: sr ? sr.invite : c.items[2].text,
    } };
  }

  // ---------- ハート・スター ----------
  function today(d) { var t = d || new Date(); return t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate(); }
  function heartsSentToday(state, from, day) { return state.hearts.filter(function (h) { return h.from === from && h.day === day; }).length; }
  function sendHeart(state, from, to, day) {
    if (!state.people[from] || !state.people[to] || from === to) return { state: state, ok: false, error: 'not_found' };
    if (!state.people[to].published) return { state: state, ok: false, error: 'unpublished' };
    var d = day || today();
    // 同じ相手へは1日1回（連打しても数えない）
    if (state.hearts.some(function (h) { return h.from === from && h.to === to && h.day === d; })) return { state: state, ok: true, duplicate: true };
    if (heartsSentToday(state, from, d) >= state.heartDailyLimit) return { state: state, ok: false, error: 'limit' };
    var s = clone(state);
    s.hearts.push({ from: from, to: to, day: d });
    return { state: s, ok: true, left: s.heartDailyLimit - heartsSentToday(s, from, d) };
  }
  function starSent(state, from, to) { return state.starTransfers.some(function (t) { return t.from === from && t.to === to; }); }
  function isMutual(state, a, b) { return starSent(state, a, b) && starSent(state, b, a); }
  // 新規スターは残高から1つ引く。相手から先に届いているスターへの返信は無料。同じ相手へ二度送っても消費しない
  function sendStar(state, from, to, opId) {
    if (!state.people[from] || !state.people[to] || from === to) return { state: state, ok: false, error: 'not_found' };
    if (!state.people[to].published) return { state: state, ok: false, error: 'unpublished' };
    if (starSent(state, from, to)) return { state: state, ok: true, duplicate: true, mutual: isMutual(state, from, to) };
    var s = clone(state);
    if (seenOp(s, opId)) return { state: state, ok: true, duplicate: true };
    var reply = starSent(s, to, from);
    if (!reply) {
      if ((s.stars[from] | 0) < 1) return { state: state, ok: false, error: 'no_stars' };
      s.stars[from] = (s.stars[from] | 0) - 1;
    }
    s.starTransfers.push({ id: nextId(s, 'star_'), from: from, to: to, kind: reply ? 'reply' : 'new' });
    return { state: s, ok: true, reply: reply, mutual: isMutual(s, from, to), balance: s.stars[from] };
  }
  function inbox(state, me) {
    return {
      hearts: state.hearts.filter(function (h) { return h.to === me; }),
      starsReceived: state.starTransfers.filter(function (t) { return t.to === me; }),
      starsSent: state.starTransfers.filter(function (t) { return t.from === me; }),
      connections: Object.keys(state.people).filter(function (k) { return k !== me && isMutual(state, me, k); }),
      purchases: state.purchases.filter(function (p) { return p.buyer === me; }),
      invitesReceived: state.invites.filter(function (i) { return i.to === me; }),
      invitesSent: state.invites.filter(function (i) { return i.from === me; }),
      grantsGiven: state.grants.filter(function (g) { return g.owner === me; }),
    };
  }

  // ---------- 相互開示（成立後、相手ごと・項目ごと） ----------
  function grant(state, owner, viewer, field) {
    if (!has(DISCLOSE_FIELDS, field)) return { state: state, ok: false, error: 'field' };
    if (!isMutual(state, owner, viewer)) return { state: state, ok: false, error: 'not_mutual' };
    if (state.grants.some(function (g) { return g.owner === owner && g.viewer === viewer && g.field === field; })) return { state: state, ok: true, duplicate: true };
    var s = clone(state);
    s.grants.push({ owner: owner, viewer: viewer, field: field });
    return { state: s, ok: true };
  }
  function revoke(state, owner, viewer, field) {
    var s = clone(state);
    s.grants = s.grants.filter(function (g) { return !(g.owner === owner && g.viewer === viewer && g.field === field); });
    return { state: s, ok: true };
  }
  // viewer が owner について見てよい限定情報（許可＋成立中のときだけ。購入・成立だけでは出さない）
  function disclosedTo(state, viewer, owner) {
    var out = {};
    if (!isMutual(state, owner, viewer)) return out;
    var p = state.people[owner];
    state.grants.forEach(function (g) {
      if (g.owner === owner && g.viewer === viewer && p[g.field]) out[g.field] = p[g.field];
    });
    return out;
  }

  // ---------- 初マルチの誘い ----------
  function sendInvite(state, from, to, form, opId) {
    if (!isMutual(state, from, to)) return { state: state, ok: false, error: 'not_mutual' };
    var f = form || {};
    var purpose = String(f.purpose || '').slice(0, 20), slot = String(f.slot || '').slice(0, 30), vc = String(f.vc || '').slice(0, 20);
    if (!purpose || !slot) return { state: state, ok: false, error: 'input' };
    var s = clone(state);
    if (seenOp(s, opId)) return { state: state, ok: true, duplicate: true };
    var msg = slot + 'ごろ、' + (vc ? vc + 'で' : '') + purpose + 'を一緒にしませんか？';
    var inv = { id: nextId(s, 'inv_'), from: from, to: to, purpose: purpose, slot: slot, vc: vc, message: String(f.message || msg).slice(0, 120), reply: null };
    s.invites.push(inv);
    return { state: s, ok: true, invite: inv };
  }
  function replyInvite(state, me, inviteId, reply) {
    if (!has(INVITE_REPLIES, reply)) return { state: state, ok: false, error: 'reply' };
    var s = clone(state);
    var inv = s.invites.filter(function (i) { return i.id === inviteId; })[0];
    if (!inv || inv.to !== me) return { state: state, ok: false, error: 'forbidden' };
    inv.reply = reply;
    return { state: s, ok: true, invite: inv };
  }

  // ---------- 所有者の操作（公開・一覧・停止・同意） ----------
  function setOwnerFlags(state, actor, id, flags) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    var f = flags || {};
    var changedPublic = false;
    ['published', 'listed', 'compatibilityConsent', 'agePublic', 'genderPublic'].forEach(function (k) {
      if (typeof f[k] === 'boolean' && p[k] !== f[k]) { p[k] = f[k]; if (k !== 'listed' && k !== 'compatibilityConsent') changedPublic = true; }
    });
    ['bio', 'reason', 'featured'].forEach(function (k) {
      if (typeof f[k] === 'string') { var v = f[k].slice(0, k === 'bio' ? 140 : 80); if (k === 'featured' && p.likes.indexOf(v) < 0) return; if (p[k] !== v) { p[k] = v; changedPublic = true; } }
    });
    // 公開内容が変わったら版を上げる（画像の URL も版で変わる）
    if (changedPublic && p.published) p.publicVersion = (p.publicVersion | 0) + 1;
    return { state: s, ok: true, person: p };
  }

  return {
    CATEGORIES: CATEGORIES, DISCLOSE_FIELDS: DISCLOSE_FIELDS, INVITE_REPLIES: INVITE_REPLIES, REPORT_PRICE_JPY: REPORT_PRICE_JPY, SUBSCRIPTION: SUBSCRIPTION,
    initialState: initialState, slugOf: slugOf, personBySlug: personBySlug, categoryOf: categoryOf,
    publicProfile: publicProfile, searchByLike: searchByLike, commonLikes: commonLikes, hoursOverlap: hoursOverlap,
    freeCompat: freeCompat, quote: quote, startPurchase: startPurchase, confirmPayment: confirmPayment, cancelPurchase: cancelPurchase, readReport: readReport,
    today: today, sendHeart: sendHeart, sendStar: sendStar, isMutual: isMutual, inbox: inbox,
    grant: grant, revoke: revoke, disclosedTo: disclosedTo, sendInvite: sendInvite, replyInvite: replyInvite, setOwnerFlags: setOwnerFlags,
  };
});

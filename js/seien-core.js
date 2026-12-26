// js/seien-core.js — 星縁（仮）の交流デモの中核（画面・保存先に依存しない純粋な処理）。
//   ・ブラウザでは window.SeienCore、Node（テスト・API）では module.exports。
//   ・状態は1つの JSON（people・hearts・stars・purchases・grants・invites…）。各操作は新しい状態と結果を返す（引数の状態は変えない）。
//   ・権限の判断（誰が何を読めるか・何を消費するか）はすべてここ。画面と API は同じ関数を使う。
//   ・根拠のない一致率（%）は出さない。診断由来の相性は、双方が相性の利用に同意している時だけ作る。
//     第15回の「二人の相性解析」だけは、算出方法（js/seien-pair.js）を本文に明記した独自の指標を、双方の詳細比較の許可と購入のあとに出す。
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
  var DETAIL_KEYS = ['xVis', 'xAsked', 'xHeld', 'cardOshi', 'reactVis', 'ptags', 'ptagsShow', 'handle', 'headline', 'accent', 'elementKey', 'about', 'server', 'ar', 'worldLevel', 'since', 'weekday', 'holiday', 'playstyle', 'lookingFor', 'firstContact', 'personality', 'values', 'diagnosis', 'oshi', 'links', 'gallery', 'works', 'blocks', 'visibility', 'design', 'custom', 'media', 'avatar', 'banner', 'welcome', 'welcomeNote', 'setupDone', 'minor', 'care', 'careNote', 'careTitle', 'battle', 'parties', 'partyMain', 'uidVis', 'ageConfirmed', 'spot', 'avatarPos', 'highlights', 'mood', 'closeness', 'closenessNote', 'together', 'joinedAt', 'cardElement', 'mbti', 'play', 'elements', 'genderPref', 'jagan', 'oshiNotes'];
  var VIS_KEYS = ['server', 'ar', 'worldLevel', 'since', 'weekday', 'holiday', 'diagnosis', 'links', 'gallery'];
  var VIS_LEVELS = ['public', 'linked', 'connected', 'private'];   // linked：相互ハート（相互リンク）の人まで。connected：相互スター（旅の仲間）の人まで
  // 原神向けの標準の並び：自己紹介 → 好きなもの・推し → 編成 → 戦闘スタイル → 交流について → 旅・遊び方 → 画像・活動・SNS → 診断（ETI・DTI）。
  // 既存の人が決めた並びは変えない（足りない項目だけ隠して末尾に足す）
  var BLOCK_IDS = ['about', 'likes', 'values', 'journey', 'party', 'battle', 'playstyle', 'welcome', 'gallery', 'works', 'links', 'eti', 'diagnosis'];   // 5つの領域の順（私について・私の旅・交流・私の世界・私らしさ）
  // 元素の和名と鍵。性格タイプ（ETI・35種）のコードは先頭2文字が元素（js/traveler-data.js と同じ）
  var ELEMENT_KEYS = { '炎': 'pyro', '水': 'hydro', '氷': 'cryo', '雷': 'electro', '風': 'anemo', '岩': 'geo', '草': 'dendro' };
  var TYPE_ELEMENT = { PY: 'pyro', HY: 'hydro', CR: 'cryo', EL: 'electro', AN: 'anemo', GE: 'geo', DE: 'dendro' };
  function defaultBlocks() { return BLOCK_IDS.map(function (id) { return { id: id, show: true }; }); }
  // 02_demo.json の人物に、プロフィール項目（profiles.json の details）を重ねる。見本の旅人（samples）は一覧を見せるための人物
  function initialState(demo, opts) {
    var st = initialStateBase(demo, opts), seed = ((opts || {}).profiles || {}).reactions || {};
    // 見本のリアクション（デモで「届いた」一覧を見せるため。実データでは使わない）
    (seed.hearts || []).forEach(function (h) { if (st.people[h.from] && st.people[h.to]) st.hearts.push({ from: h.from, to: h.to, day: 'seed', at: (st.seq = (st.seq | 0) + 1) }); });
    (seed.stars || []).forEach(function (t) { if (st.people[t.from] && st.people[t.to]) st.starTransfers.push({ id: 'star_s' + (st.seq + 1), from: t.from, to: t.to, kind: st.starTransfers.some(function (x) { return x.from === t.to && x.to === t.from; }) ? 'reply' : 'new', day: 'seed', at: (st.seq = (st.seq | 0) + 1) }); });
    (seed.seen || []).forEach(function (id) { st.reactSeen[id] = st.seq; });
    st.views = {};
    ensureCommerce(st);
    // 見本の協力者（透）：共有の確認を済ませた状態（架空）
    if (st.people.S6 && (opts || {}).store) { var r0 = setShareConsent(st, opts.store, 'S6', 'S6', 'shared_basic', true, { confirmed: true, terms: SHARE_TERMS_VERSION, day: 'seed' }); if (r0.ok) st = r0.state; }
    Object.keys(seed.views || {}).forEach(function (id) { if (st.people[id]) st.views[id] = { n: Math.max(0, seed.views[id] | 0), by: {} }; });   // 見本の閲覧数（デモ用の架空の数）
    return st;
  }
  function initialStateBase(demo, opts) {
    var o = opts || {};
    var prof = o.profiles || {};
    var people = {};
    var all = (demo.people || []).slice();
    (prof.samples || []).forEach(function (x) { all.push(Object.assign({ listed: true, published: true, sample: true, stars: 0 }, x)); });
    (prof.newcomers || []).forEach(function (x) { all.push(Object.assign({ listed: false, published: false, stars: 0 }, x, { sample: false })); });   // デモ：カードを作ったばかりの人（初回作成を試す）
    all.forEach(function (p) {
      people[p.id] = {
        id: p.id, slug: slugOf(p), name: p.name, element: p.element, hours: p.hours, platform: p.platform, vc: p.vc,
        likes: (p.likes || []).slice(), featured: p.featured, reason: p.reason,
        bio: p.bio || '', personality: p.personality || '',
        age: p.age || '', gender: p.gender || '', uid: p.uid || '',
        agePublic: p.agePublic === true, genderPublic: p.genderPublic === true,
        listed: p.listed === true, published: p.published === true, publicVersion: p.published ? 1 : 0,
        compatibilityConsent: p.compatibilityConsent === true,
        sample: p.sample === true,
      };
      var d = Object.assign({}, p, (prof.details || {})[p.id] || {});
      var q = people[p.id];
      DETAIL_KEYS.forEach(function (k) { if (d[k] !== undefined) q[k] = clone(d[k]); });
      if (d.gender) q.gender = genderOf(d.gender) || d.gender;
      if (d.uid) q.uid = d.uid;
      if (p.pid) q.pid = p.pid;   // 公開 URL の短い ID（サーバーが発行）
      q.handle = q.handle || q.slug;
      q.headline = q.headline || '';
      q.about = q.about || '';
      ['playstyle', 'lookingFor', 'personality', 'values', 'oshi', 'links', 'gallery', 'works'].forEach(function (k) { if (!Array.isArray(q[k])) q[k] = []; });
      if (!Array.isArray(q.blocks)) q.blocks = defaultBlocks();
      else {
        // ETI情報は自己紹介の次に置く（後から並べ替えられる）。それ以外の足りないセクションは隠した状態で末尾に
        if (!q.blocks.some(function (x) { return x.id === 'eti'; })) { var ai = q.blocks.map(function (x) { return x.id; }).indexOf('about'); q.blocks.splice(ai + 1, 0, { id: 'eti', show: true }); }
        BLOCK_IDS.forEach(function (b) { if (!q.blocks.some(function (x) { return x.id === b; })) q.blocks.push({ id: b, show: false }); });
      }
      q.visibility = Object.assign({}, VIS_KEYS.reduce(function (m, k) { m[k] = 'public'; return m; }, {}), q.visibility || {});
      if (!q.diagnosis) q.diagnosis = { typeCode: '', label: '', summary: '', consented: false };
      if (!q.weekday) q.weekday = q.hours;
      // 個人ページ（第1段階）：見た目・自由なブロック・画像の置き場
      q.design = cleanDesign(q.design);
      q.cardElement = ELEMENT_THEME[q.cardElement] ? q.cardElement : '';   // 旅人カードのテーマ元素（元素カラーのテーマが参照）。未設定は好きな元素
      q.media = q.media && typeof q.media === 'object' ? q.media : {};
      q.custom = q.custom && typeof q.custom === 'object' ? q.custom : {};
      Object.keys(q.custom).forEach(function (cid) { if (!q.blocks.some(function (x) { return x.id === cid; })) q.blocks.push({ id: cid, show: true }); });
      q.avatar = q.avatar || ''; q.banner = q.banner || '';
      // 保存済みのプロフィールカード：サーバーが署名した https の URL だけ受け取る（実データの画面で、本人・会員ともカードを出す）
      if (typeof d.cardImage === 'string' && /^https:\/\//.test(d.cardImage)) q.cardImage = d.cardImage;
      // 交流について（第1段階の標準セクション）：自己紹介の次。未設定は「歓迎」と見なさない
      q.welcome = cleanWelcome(q.welcome); q.welcomeNote = cleanStr(q.welcomeNote, WELCOME_NOTE_MAX);
      q.care = cleanCare(q.care); q.careNote = q.careNote || ''; q.careTitle = CARE_TITLES.indexOf(q.careTitle) >= 0 ? q.careTitle : CARE_TITLES[0];
      q.battle = (Array.isArray(q.battle) ? q.battle : []).filter(function (b) { return battleById(b); }).slice(0, BATTLE_KEEP);
      q.ptags = cleanProfileTags(q.ptags, q.ptags) || []; q.reactVis = reactVisOf(q);   // v6.2：交流の表示（無い＝既存のページは非公開） q.ptagsShow = q.ptagsShow === true;   // v6.1：プロフィールタグ（好きなものとは別の欄・初期は自分だけ）
      q.oshiNotes = cleanOshiNotes(q.oshiNotes, q.oshi);   // v6.3：好きなキャラの理由
      q.likes = cleanLikes(q.likes); if (Array.isArray(q.play)) q.play = cleanPlay(q.play); else delete q.play;   // 第35回：古い名前は新しい名前に（同じ意味のものだけ）
      q.parties = (Array.isArray(q.parties) ? q.parties : []).map(cleanParty).filter(Boolean).slice(0, PARTY_MAX); q.partyMain = q.partyMain | 0;
      q.uidVis = UID_VIS[q.uidVis] ? q.uidVis : 'self'; q.ageConfirmed = q.ageConfirmed === true;
      q.spot = cleanSpot(q.spot); q.avatarPos = cleanPos(q.avatarPos);
      q.highlights = cleanHighlights(q.highlights); q.mood = cleanMood(q.mood);
      if (!Array.isArray(q.closeness)) q.closeness = CLOSE_FROM_CONTACT[q.firstContact] ? [CLOSE_FROM_CONTACT[q.firstContact]] : [];
      q.closeness = pickList(q.closeness, CLOSENESS, CLOSE_MAX); q.closenessNote = cleanStr(q.closenessNote, CLOSE_NOTE_MAX);
      q.together = cleanTogether(q.together);
      q.values = cleanValues(q.values);
      if (q.firstContact === 'まずはスタンプやチャットから') q.firstContact = 'まずは星縁で反応をもらえるとうれしい';   // 第7回：星縁にチャットはないため
      var wi = q.blocks.map(function (x) { return x.id; }).indexOf('welcome'), ab = q.blocks.map(function (x) { return x.id; }).indexOf('about');
      if (wi > ab + 1 && !(d.blocks || []).some(function (x) { return x.id === 'welcome'; })) { var wb = q.blocks.splice(wi, 1)[0]; wb.show = true; q.blocks.splice(ab + 1, 0, wb); }
      q.setupDone = q.setupDone === true || q.sample === true || !!(d.about || d.headline);
      q.minor = q.minor === true;
    });
    var stars = {};
    all.forEach(function (p) { stars[p.id] = Math.max(0, p.stars | 0); });
    var init = demo.initialState || {};
    return {
      v: 1,
      sessionId: o.sessionId || '',
      me: o.me && people[o.me] ? o.me : (demo.people && demo.people[0] ? demo.people[0].id : ''),
      catalog: clone(demo.catalog || {}),
      people: people,
      heartDailyLimit: init.heartDailyLimit || 10,
      starDailyLimit: init.starDailyLimit || 3,   // 第1段階：スターは無料・1日3人まで（連続送信の防止）
      reactSeen: {},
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
      visits: [],
      seq: 0,
      // ---- v5 で追加（ETI情報・月額・安全・証・装飾）----
      eti: initialEti(prof.eti, people),
      consentEvents: [],
      etiPurchases: [],
      pairAllow: clone(prof.pairAllow || {}),   // 第15回：この相手に詳細比較を許可する（本人が個別に選ぶ）
      pairPurchases: [],
      pairShare: {},
      pairInvites: [],
      themePurchases: [],
      subscriptions: {},
      memberUnlocks: [],
      savedSearches: [],
      unlinks: [],
      blocks: [],
      mutes: [],
      abuseReports: [],
      inviteOff: {},
      badges: [],
      badgeDisplay: {},
      cosmetics: [],
      cosmeticOrders: [],
      equipped: {},
      draws: [],
      shards: {},
      // ---- 第1段階（証・ETI特性レポート・公開範囲の分離）----
      proofPublic: initialProofs(prof.proofs),
      typeReports: [],
      phase2Preview: false,
    };
  }

  var SLUGS = { Aster: 'aster', '澪': 'mio', '紫苑': 'shion' };
  function slugOf(p) { return p.slug || SLUGS[p.name] || String(p.id).toLowerCase(); }
  function personBySlug(state, slug) {
    var ks = Object.keys(state.people);
    for (var i = 0; i < ks.length; i++) if (state.people[ks[i]].slug === slug) return state.people[ks[i]];
    if (slug) for (i = 0; i < ks.length; i++) if (state.people[ks[i]].pid === slug) return state.people[ks[i]];   // 公開 URL の短い ID でも同じ人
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
  // viewer を省くと「全体に公開」の項目だけ（公開ページ・OGP・公開 PNG はこれ）。viewer がつながった相手なら「つながった人だけ」も出す。
  // 本人は自分の物をすべて見る（編集画面のプレビュー用に previewAs で「他人からの見え方」も作れる）
  function publicProfile(state, id, viewer, previewAs) {
    var p = state.people[id];
    if (!p || !p.published || p.suspended) return null;
    if (viewer && viewer !== id && blockedEither(state, viewer, id)) return null;   // ブロックした・された相手には出さない
    var self = viewer === id && !previewAs;
    var rel = self ? 'self' : (viewer && isMutual(state, viewer, id)) || previewAs === 'connected' ? 'connected' : (viewer && isLinked(state, viewer, id)) || previewAs === 'linked' ? 'linked' : 'public';
    var can = function (k) { var v = p.visibility[k] || 'public'; return self || v === 'public' || (v === 'linked' && (rel === 'linked' || rel === 'connected')) || (v === 'connected' && rel === 'connected'); };
    var out = {
      id: p.id, slug: p.slug, name: p.name, element: p.element, elementKey: p.elementKey || '', accent: p.accent || '', hours: p.hours, platform: p.platform, vc: p.vc,
      likes: p.likes.slice(), featured: p.featured, reason: p.reason, bio: p.bio, sample: p.sample,
      handle: p.handle, headline: p.headline, about: p.about, playstyle: p.playstyle.slice(), lookingFor: p.lookingFor.slice(), firstContact: p.firstContact || '',
      personality: p.personality.slice(), values: clone(p.values), oshi: p.oshi.slice(),
      blocks: p.blocks.filter(function (b) { return b.show; }).map(function (b) { return b.id; }),
      publicVersion: p.publicVersion, relation: rel, hidden: [],
    };
    out.reactVis = reactVisOf(p);   // v6.2：設定そのものは公開してよい（人数と名前は別にサーバーが数える）
    ['server', 'ar', 'worldLevel', 'since', 'weekday', 'holiday'].forEach(function (k) { if (p[k] && can(k)) out[k] = p[k]; else if (p[k]) out.hidden.push(k); });
    // 原神で好きなこと：編集画面で選んだもの（運営者の承認 12/23）。選んでいない人は従来どおり likes から出す（playOf）
    if (Array.isArray(p.play)) out.play = cleanPlay(p.play);
    // X（12/23）：本人の公開範囲・運営の保留を1か所で判断する。見せない時は値ごと渡さない（自由リンク・自由ブロックの X も同じ）
    var xOk = self || xCan(p, rel), xMine = (xHandleOf(p) || '').slice(1).toLowerCase(), xHeld = (p.xHeld || []);
    var xPass = function (url) { var seg = xSeg(url); if (!seg) return true; if (self) return true; if (xHeld.indexOf('*') >= 0 || xHeld.indexOf(seg) >= 0) return false; return xOk || !(seg === xMine || cleanX(url).ok); };
    out.links = (p.links || []).map(function (l) { if (l.kind !== 'x') return can('links') && xPass(l.handle) ? clone(l) : null; var x = cleanX(l.handle); if (!x.handle) return self ? clone(l) : null; return xOk && (self || xPass('https://x.com/' + x.handle)) ? Object.assign(clone(l), { handle: '@' + x.handle }) : null; }).filter(Boolean);
    if (self) { out.xVis = xScope(p); out.xAsked = p.xAsked === true; }
    out.gallery = can('gallery') ? clone(p.gallery) : [];
    out.works = (can('works') ? p.works || [] : []).map(function (w) { var r = clone(w); delete r.media; var img = mediaSrc(p, w.media); if (img) r.img = img; return r; });
    // 診断由来の性格紹介：本人が同意し、公開範囲が許す時だけ
    var etiShow = !state.eti || !state.eti.people[id] || state.eti.people[id].consent.show;   // 診断タイプの表示の許可（ETI の同意）
    out.diagnosis = p.diagnosis && p.diagnosis.consented && p.diagnosis.label && etiShow && can('diagnosis') ? clone(p.diagnosis) : null;
    // 邪眼診断は本人が飾った時だけ（名前・元素・異相の名前。コード・購入段階は持たない）
    out.jagan = p.jagan && p.jagan.consented && p.jagan.label && can('diagnosis') ? { label: String(p.jagan.label), element: String(p.jagan.element || ''), type: String(p.jagan.type || '') } : null;
    out.favElementKey = ELEMENT_KEYS[p.element] || '';
    out.elements = (Array.isArray(p.elements) && p.elements.length ? p.elements : p.element ? [p.element] : []).filter(function (e) { return ELEMENT_KEYS[e]; });
    out.genderPref = GENDER_PREFS[p.genderPref] ? p.genderPref : '';
    out.diagElementKey = !out.diagnosis ? '' : out.diagnosis.typeCode ? TYPE_ELEMENT[out.diagnosis.typeCode.slice(0, 2)] || '' : ELEMENT_KEYS[out.diagnosis.element] || '';   // 会員の実データは元素の名前だけを持つ
    if (p.agePublic && p.age && !p.minor && !ageMinor(p.age)) { out.age = p.age; out.agePublic = true; }   // v6.3：公開を選んだ印も渡す（サーバー→アプリでもう一度通しても消えない）
    if (p.genderPublic && p.gender) { out.gender = p.gender; out.genderPublic = true; }
    out.design = clone(p.design);
    out.cardElement = p.cardElement || '';
    out.mbti = p.mbti || '';
    out.welcome = clone(p.welcome || {}); out.welcomeNote = p.welcomeNote || '';
    out.care = (p.care || []).slice(); out.careNote = p.careNote || ''; out.careTitle = p.careTitle || CARE_TITLES[0];
    out.battle = (p.battle || []).slice();
    out.oshiNotes = cleanOshiNotes(p.oshiNotes, p.oshi);
    out.games = cleanGames(p.games);   // 追補v2 §5：登録したゲームは公開（無ければ項目ごと出さない）
    out.ptags = self || p.ptagsShow ? (p.ptags || []).slice() : [];   // 非公開の時は外へ渡さない（見出しも出さない）
    if (self) out.ptagsShow = !!p.ptagsShow;
    else if (out.ptags.length) out.ptagsShow = true;   // v6.2 S6：公開済みのタグは、もう一度 publicProfile を通しても（サーバー→アプリ）消えない
    var pts = (p.parties || []).map(function (x, i) { return Object.assign(clone(x), { main: i === (p.partyMain | 0) }); });
    out.parties = self ? pts : pts.filter(function (x) { return x.show; });   // UID は入れない（uidFor で見る人ごとに判断）
    out.avatar = mediaSrc(p, p.avatar); out.banner = mediaSrc(p, p.banner);
    if (typeof p.cardImage === 'string' && p.cardImage) out.cardImage = p.cardImage;   // 保存済みのプロフィールカード（サーバーが署名した URL。公開ページ・OGP と同じ画像）
    out.avatarPos = clone(p.avatarPos || { x: 50, y: 50 });
    out.highlights = clone(p.highlights || []);
    out.closeness = (p.closeness || []).slice(); out.closenessNote = p.closenessNote || '';
    out.together = clone(p.together || { text: '', points: [] });
    if (!self) out.values = out.values.filter(function (v) { return v.show !== false; });
    out.mood = p.mood && p.mood.key ? clone(p.mood) : null;
    // 第7回：本人が選んだ一文と一枚（選んだ元が公開されている時だけ）
    out.spot = null;
    if (p.spot && (p.spot.quote || p.spot.photo)) {
      var sq = p.spot.quote && spotChoices(p).quotes.indexOf(p.spot.quote) >= 0 && (self || p.blocks.some(function (b) { return b.show && (b.id === 'about' || b.id === 'values' || b.id === 'welcome'); })) ? p.spot.quote : '';
      var sp = spotPhoto(p, p.spot.photo, self ? null : can);
      if (sq || sp) out.spot = { quote: sq, photo: sp };
    }
    out.custom = {};
    // 空の自由ブロックは本人（編集用）にだけ渡す。他の人・見え方の確認には並びごと出さない
    Object.keys(p.custom || {}).forEach(function (cid) { if (self || !blockIsEmpty(p.custom[cid])) { var cb = resolveBlock(p, p.custom[cid]); if (!self) { ['items', 'links'].forEach(function (k) { if (Array.isArray(cb[k])) cb[k] = cb[k].filter(function (it) { return !it || !it.url || xPass(it.url); }); }); if (cb.url && !xPass(cb.url)) cb.url = ''; } out.custom[cid] = cb; } });
    out.blocks = out.blocks.filter(function (bid) { return !p.custom || !p.custom[bid] || out.custom[bid]; });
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
    if (blockedEither(state, buyer, subject)) return { ok: false, error: 'blocked' };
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
    return resonanceReport(state, p.buyer, p.subject, p);
  }
  // 相性解析の本文（単品購入、または会員の1日1件で解放した組）。撤回・公開停止・ブロック中は配信しない
  function readResonance(state, viewer, subject) {
    if (!canReadResonance(state, viewer, subject)) return { ok: false, error: 'forbidden' };
    return resonanceReport(state, viewer, subject, purchaseOf(state, viewer, subject, 'paid'));
  }
  function resonanceReport(state, buyer, subject, p) {
    var A = state.people[buyer], B = state.people[subject];
    if (!B.published || B.suspended || !B.compatibilityConsent || !A.compatibilityConsent || blockedEither(state, buyer, subject)) return { ok: false, error: 'withdrawn' };
    p = p || { buyer: buyer, subject: subject, via: 'member' };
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

  // ---------- 第15回：二人の相性解析（1,000円・買い切り）----------
  //   store は採点済みの値の置き場（本番はサーバー側だけ。デモは assets/seien/pair-demo.json）。生回答は扱わない。
  //   詳細比較の許可は「この相手に」の個別の許可（公開している5つの傾向とは別）。二人とも許可した時だけ購入できる。
  var PAIR_PRICE_JPY = 1000;
  function pairLib() {
    try { return (typeof module === 'object' && module.exports) ? require('./seien-pair.js') : ((typeof self !== 'undefined' && self.SeienPair) || null); } catch (e) { return null; }
  }
  // 第39回：相性解析レポート通常版（20軸。第46回から本編8面＋詳細4面）。旧版（0.1.0）で買ったものは旧版のまま読み返す
  function pairLib2() {
    try { return (typeof module === 'object' && module.exports) ? require('./seien-pair-report.js') : ((typeof self !== 'undefined' && self.SeienPairReport) || null); } catch (e) { return null; }
  }
  var PAIR_CHAPTERS_V2 = ['二人の相性早見表（総合と3つの近さ）', 'どんな二人？（強み・注意点・役割分担）', '一緒に遊べる条件（時間・好み・通話）', '大切にしていること：価値観10項目の近さ', '価値観のどこが違う？', '性格（Big Five）の近さ', '行動の違い', '相手はどんな人？', 'あなたにとっての相手', '原神の誰に似ている？（共通の人物像）', 'それぞれに近いキャラクター', '元素・武器種・国家', '二人のマルチ適性', '心地よい距離感', '二人の関係マップ（主導性×熟考）', 'あなたと相手の総合相性', '最初の一歩'];   // 第51回：関係マップとアドバイスを加えた16面。第54回：目標と距離感を加えて17面
  // 買い手に見えるプロフィールだけ（相手は公開範囲と表示ブロックに従う。年齢・性別は使わない）
  function pairFacts(state, viewer, subject) {
    var me = state.people[viewer], B = publicProfile(state, subject, viewer);
    var w = function (x) { var o = {}; ['dm', 'multi', 'vc'].forEach(function (k) { if (x && x[k]) o[k] = x[k]; }); return o; };
    var mine = me ? { likes: (me.likes || []).slice(), oshi: (me.oshi || []).slice(), playstyle: (me.playstyle || []).slice(), lookingFor: (me.lookingFor || []).slice(), hours: me.hours || '', vc: me.vc || '', welcome: w(me.welcome) } : {};
    if (!B) return { buyer: mine, other: {} };
    var vis = function (id) { return B.blocks.indexOf(id) >= 0; };
    return { buyer: mine, other: {
      likes: vis('likes') || vis('about') ? (B.likes || []).slice() : [], oshi: vis('likes') ? (B.oshi || []).slice() : [], playstyle: vis('playstyle') ? (B.playstyle || []).slice() : [],
      lookingFor: vis('welcome') || vis('about') ? (B.lookingFor || []).slice() : [], hours: B.hours || '', vc: B.vc || '', welcome: vis('welcome') ? w(B.welcome) : {} }, sameTz: true };
  }
  var PAIR_CHAPTERS = ['総合の指標と3つのカテゴリ（気質・性格／行動スタイル／価値観）', '19の軸の比較（グラフと表）', '数値に基づく共通点と違い', '補い合える可能性・すれ違いやすい場面・実際に使える働きかけ', '公開プロフィールから分かる共通の遊び方・時間帯', '算出方法と限界'];
  function pairAllowed(state, owner, target) { return !!(((state.pairAllow || {})[owner] || {})[target]); }
  function setPairAllow(state, actor, target, on) {
    var A = state.people[actor], B = state.people[target];
    if (!A || !B || actor === target) return { state: state, ok: false, error: 'not_found' };
    if (on && (A.minor || B.minor)) return { state: state, ok: false, error: 'minor' };
    if (on && blockedEither(state, actor, target)) return { state: state, ok: false, error: 'blocked' };
    var s = clone(state);
    s.pairAllow = s.pairAllow || {}; s.pairAllow[actor] = s.pairAllow[actor] || {};
    if (on) s.pairAllow[actor][target] = true; else delete s.pairAllow[actor][target];
    s.consentEvents = s.consentEvents || [];
    s.consentEvents.push({ who: actor, kind: 'pair_detail', target: target, value: !!on, seq: (s.seq = (s.seq | 0) + 1) });
    return { state: s, ok: true };
  }
  // 購入できるか。理由は画面の案内に使う（診断へ招く・許可の設定へ・相手の許可待ち）
  // 第37回：相手ごとの許可は使わない。「旅の仲間」（今有効な相互スター・解除後は不成立）であること＋販売フラグ pair_paid で決める。
  //   本人が設定で「旅の仲間との相性解析」を止めていれば新規購入は不可。opts.forRead は購入済みの読み返し（フラグ・仲間の解除では止めない。実売前に確定）
  function pairOptedOut(state, id) { return !!((state.pairOptOut || {})[id]); }
  function setPairOptOut(state, actor, off) {
    if (!state.people[actor]) return { state: state, ok: false, error: 'not_found' };
    var s = clone(state); s.pairOptOut = Object.assign({}, s.pairOptOut); if (off) s.pairOptOut[actor] = true; else delete s.pairOptOut[actor];
    return { state: s, ok: true };
  }
  function pairFlagOn(state) { var f = state.flags; return f && typeof f.pair_paid === 'boolean' ? f.pair_paid : FLAG_DEFAULTS.pair_paid; }
  function pairEligible(state, store, buyer, subject, opts) {
    var L = pairLib(), A = state.people[buyer], B = state.people[subject], forRead = !!(opts && opts.forRead);
    if (!buyer || !A) return { ok: false, reason: 'login' };
    if (!B || buyer === subject) return { ok: false, reason: 'not_found' };
    if (!B.published || B.suspended || A.suspended) return { ok: false, reason: 'unpublished' };
    if (blockedEither(state, buyer, subject)) return { ok: false, reason: 'blocked' };
    if (A.minor || B.minor) return { ok: false, reason: 'minor' };
    if (!forRead) {
      if (opts && opts.product === 'pair_detail' ? !flagOn(state, 'pair_detail') : !pairFlagOn(state)) return { ok: false, reason: opts && opts.product === 'pair_detail' ? 'detail_off' : 'pair_off' };
      if (!isMutual(state, buyer, subject)) return { ok: false, reason: 'not_companion' };
      if (pairOptedOut(state, buyer)) return { ok: false, reason: 'self_opt_out' };
      if (pairOptedOut(state, subject)) return { ok: false, reason: 'subject_opt_out' };
    }
    var ra = store && store.people ? store.people[buyer] : null, rb = store && store.people ? store.people[subject] : null;
    var L2 = pairLib2(), v1 = (opts && opts.calc && opts.calc !== (L2 && L2.CALC_VERSION)) || (opts && opts.product === 'pair_detail');
    var V = v1 || !L2 ? L : L2;
    var va = V && ra ? V.validate(ra) : { ok: false, error: 'missing' }, vb = V && rb ? V.validate(rb) : { ok: false, error: 'missing' };
    var why = function (pre, x) { return pre + (x.error === 'old_version' ? '_old' : x.error === 'missing_axis' || x.error === 'invalid' ? '_incomplete' : '_no_diag'); };
    if (etiOf(state, buyer).source !== 'diagnosis' || !va.ok) return { ok: false, reason: why('self', va) };
    if (etiOf(state, subject).source !== 'diagnosis' || !vb.ok) return { ok: false, reason: why('subject', vb) };
    if (!v1 && L2 && !L2.comparable(ra, rb).ok) return { ok: false, reason: 'version_mismatch' };
    return { ok: true, recA: ra, recB: rb };
  }
  function pairPaid(state, buyer, subject) {
    return (state.pairPurchases || []).filter(function (p) { return p.status === 'paid' && ((p.buyer === buyer && p.subject === subject) || (p.buyer === subject && p.subject === buyer && pairShared(state, p))); })[0] || null;
  }
  function pairShared(state, p) { var sh = (state.pairShare || {})[p.id] || {}; return !!(sh[p.buyer] && sh[p.subject]); }
  // 購入前の確認：二人・対象の診断日・入る章・金額・読み返し・撤回時の扱い
  function pairQuote(state, store, buyer, subject) {
    var e = pairEligible(state, store, buyer, subject);
    if (!e.ok) return { ok: false, error: e.reason };
    var owned = pairPaid(state, buyer, subject);
    var L = pairLib();
    return { ok: true, owned: owned ? owned.id : '', buyer: state.people[buyer].name, subject: state.people[subject].name,
      dates: { buyer: e.recA.diagnosedAt, subject: e.recB.diagnosedAt }, types: { buyer: e.recA.typeName, subject: e.recB.typeName },
      chapters: (pairLib2() ? PAIR_CHAPTERS_V2 : PAIR_CHAPTERS).slice(), totalJPY: PAIR_PRICE_JPY, taxIncluded: true, calcVersion: (pairLib2() || L).CALC_VERSION,
      reread: '購入後は「購入済みレポート」から読み返せます。旅の仲間を解除した後の読み返しの扱いは、実際の販売の前に確定してここに記載します（Preview では読み返せます）。',
      withdraw: 'ブロック・ページの非公開・退会の時は、その時点で読めなくなります。返金と再計算の扱いは運営の確認後に決めます（Preview では未確定）。',
      excludes: '生回答・内部データ・相手が許可していない項目は含みません。タイプに共通の解説（500円）とは別の商品です。' };
  }
  function pairStart(state, store, buyer, subject, opId) {
    var q = pairQuote(state, store, buyer, subject);
    if (!q.ok) return { state: state, ok: false, error: q.error };
    var list = state.pairPurchases || [];
    var paid = list.filter(function (x) { return x.buyer === buyer && x.subject === subject && x.status === 'paid'; })[0];
    if (paid) return { state: state, ok: true, already: true, purchase: paid };
    var pend = list.filter(function (x) { return x.buyer === buyer && x.subject === subject && x.status === 'pending'; })[0];
    if (pend) return { state: state, ok: true, pending: true, purchase: pend };
    var s = clone(state);
    if (seenOp(s, opId)) return { state: state, ok: true, duplicate: true };
    var e = pairEligible(s, store, buyer, subject);
    var p = { id: nextId(s, 'pair_'), product: 'pair_report', buyer: buyer, subject: subject, status: 'pending', amountJPY: PAIR_PRICE_JPY,
      recA: e.recA.recordId, recB: e.recB.recordId, calcVersion: q.calcVersion, createdSeq: s.seq, facts: pairFacts(s, buyer, subject) };   // 第39回：使うプロフィールの範囲を購入時に固定
    s.pairPurchases = (s.pairPurchases || []).concat([p]);
    return { state: s, ok: true, purchase: p };
  }
  // 決済の確定通知（検証済みとして渡される。本番は Webhook）。同じ通知は1回だけ。金額の食い違いは拒否
  function pairConfirm(state, purchaseId, eventId, amountJPY) {
    var p0 = (state.pairPurchases || []).filter(function (x) { return x.id === purchaseId; })[0];
    // 第37回：確定の時にも、旅の仲間・販売フラグ・本人の停止を確かめ直す（解除後・販売停止後は納品せず返金の要対応）
    if (p0 && p0.status === 'pending' && ((p0.product === 'pair_detail' ? !flagOn(state, 'pair_detail') : !pairFlagOn(state)) || !isMutual(state, p0.buyer, p0.subject) || pairOptedOut(state, p0.buyer) || pairOptedOut(state, p0.subject))) {
      var s0 = clone(state), q0 = s0.pairPurchases.filter(function (x) { return x.id === purchaseId; })[0]; q0.status = 'refund_due';
      if (eventId) { s0.processedEvents = (s0.processedEvents || []).concat([eventId]); }
      return { state: s0, ok: false, error: 'not_eligible', purchase: q0 };
    }
    var s = clone(state);
    s.processedEvents = s.processedEvents || [];
    if (eventId && s.processedEvents.indexOf(eventId) >= 0) return { state: state, ok: true, duplicate: true };
    var p = (s.pairPurchases || []).filter(function (x) { return x.id === purchaseId; })[0];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    if (amountJPY !== p.amountJPY) return { state: state, ok: false, error: 'amount_mismatch' };
    if (eventId) s.processedEvents.push(eventId);
    if (p.status === 'paid') return { state: s, ok: true, duplicate: true, purchase: p };
    if (p.status === 'canceled') return { state: s, ok: false, error: 'canceled' };
    p.status = 'paid';
    return { state: s, ok: true, purchase: p };
  }
  function pairCancel(state, purchaseId, actor) {
    var s = clone(state), p = (s.pairPurchases || []).filter(function (x) { return x.id === purchaseId; })[0];
    if (!p || p.buyer !== actor) return { state: state, ok: false, error: 'forbidden' };
    if (p.status !== 'pending') return { state: state, ok: false, error: 'not_pending' };
    p.status = 'canceled';
    return { state: s, ok: true, purchase: p };
  }
  // 読めるのは購入者。相手も読めるのは、二人とも「相手も読める」を選んだ時だけ。許可の取り消し・非公開・ブロックで止める
  function pairRead(state, store, viewer, purchaseId) {
    var p = (state.pairPurchases || []).filter(function (x) { return x.id === purchaseId; })[0];
    if (!p) return { ok: false, error: 'not_found' };
    var mine = p.buyer === viewer, theirs = p.subject === viewer && pairShared(state, p);
    if (!mine && !theirs) return { ok: false, error: 'forbidden' };
    if (p.status !== 'paid') return { ok: false, error: p.status === 'pending' ? 'pending' : 'not_paid' };
    var e = pairEligible(state, store, p.buyer, p.subject, { forRead: true, calc: p.calcVersion, product: p.product });
    if (!e.ok) return { ok: false, error: 'withdrawn', reason: e.reason };
    if (e.recA.recordId !== p.recA || e.recB.recordId !== p.recB) return { ok: false, error: 'record_changed' };
    var A = state.people[p.buyer], B = state.people[p.subject], cf = commonFor(state, p.buyer, p.subject);
    var L2 = pairLib2();
    if (L2 && p.calcVersion === L2.CALC_VERSION && (p.product || 'pair_report') === 'pair_report') {
      // 第39回：購入者の視点（第46回：本編8面＋詳細4面）。プロフィールは購入時に固定した範囲だけ（無ければ今見える範囲）
      var fx = p.facts || pairFacts(state, p.buyer, p.subject);
      var r2 = L2.build({ buyer: { name: A.name, rec: e.recA, attrs: e.recA.attrs, mirror: e.recA.mirror, profile: fx.buyer }, other: { name: B.name, rec: e.recB, attrs: e.recB.attrs, mirror: e.recB.mirror, profile: fx.other }, sameTz: !!fx.sameTz,
        contact: { stopped: !!(B.suspended || blockedEither(state, p.buyer, p.subject)), canView: !!publicProfile(state, p.subject, p.buyer) } });
      if (!r2.ok) return { ok: false, error: r2.error };
      return { ok: true, v2: true, purchase: p, viewerIsBuyer: mine, a: { name: A.name, type: e.recA.typeName, date: e.recA.diagnosedAt }, b: { name: B.name, type: e.recB.typeName, date: e.recB.diagnosedAt }, report: r2, shared: pairShared(state, p), shareMine: !!(((state.pairShare || {})[p.id] || {})[viewer]) };
    }
    var r = pairLib().build(A.name, e.recA, B.name, e.recB, cf ? cf.chips : []);
    if (!r.ok) return { ok: false, error: r.error };
    if (p.product === 'pair_detail') { var dd = pairLib().buildDetail(A.name, e.recA, B.name, e.recB); r.detail = dd.ok ? dd : null; }
    return { ok: true, purchase: p, viewerIsBuyer: mine, a: { name: A.name, type: e.recA.typeName, date: e.recA.diagnosedAt }, b: { name: B.name, type: e.recB.typeName, date: e.recB.diagnosedAt }, report: r, shared: pairShared(state, p), shareMine: !!(((state.pairShare || {})[p.id] || {})[viewer]) };
  }
  function pairSetShare(state, actor, purchaseId, on) {
    var p = (state.pairPurchases || []).filter(function (x) { return x.id === purchaseId; })[0];
    if (!p || (p.buyer !== actor && p.subject !== actor)) return { state: state, ok: false, error: 'forbidden' };
    if (p.status !== 'paid') return { state: state, ok: false, error: 'not_paid' };
    var s = clone(state); s.pairShare = s.pairShare || {}; s.pairShare[p.id] = s.pairShare[p.id] || {};
    s.pairShare[p.id][actor] = !!on;
    return { state: s, ok: true, shared: pairShared(s, p) };
  }
  function pairReportsOf(state, viewer) {
    return (state.pairPurchases || []).filter(function (p) { return p.status === 'paid' && (p.buyer === viewer || (p.subject === viewer && pairShared(state, p))); });
  }
  // 未登録の相手を診断へ招くリンク。識別子はランダム（画面側で作る）・期限つき。回答や個人情報は URL に入れない。催促・自動送信はしない
  var PAIR_INVITE_DAYS = 7, PAIR_INVITE_DAILY = 5;
  function createPairInvite(state, actor, token, nowMs) {
    if (!state.people[actor]) return { state: state, ok: false, error: 'login' };
    if (state.people[actor].minor) return { state: state, ok: false, error: 'minor' };
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(token)) return { state: state, ok: false, error: 'token' };
    var now = nowMs || Date.now(), day = 86400000, list = state.pairInvites || [];
    if (list.filter(function (x) { return x.from === actor && now - x.createdAt < day; }).length >= PAIR_INVITE_DAILY) return { state: state, ok: false, error: 'limit' };
    var s = clone(state), inv = { token: token, from: actor, createdAt: now, expiresAt: now + PAIR_INVITE_DAYS * day, acceptedBy: '' };
    s.pairInvites = list.concat([inv]);
    return { state: s, ok: true, invite: inv };
  }
  function pairInviteStatus(state, token, nowMs) {
    var inv = (state.pairInvites || []).filter(function (x) { return x.token === token; })[0];
    if (!inv) return { ok: false, error: 'not_found' };
    if ((nowMs || Date.now()) > inv.expiresAt) return { ok: false, error: 'expired' };
    var from = state.people[inv.from];
    if (!from || from.suspended) return { ok: false, error: 'not_found' };
    return { ok: true, fromName: from.name, expiresAt: inv.expiresAt, accepted: !!inv.acceptedBy,
      steps: ['無料の元素診断を受ける', 'アカウントを作る（星縁と元素診断をつなぐ）', '比べてよいか、自分で選ぶ（任意。断っても相手に通知はしません）'] };
  }

  // ---------- ハート・スター ----------
  function today(d) { var t = d || new Date(); return t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate(); }
  // 第32回：取り消したものも、その日の回数には数えたまま（取り消しで1日の上限が戻ることはない）
  function wdCount(state, kind, from, day, test) { return (state.withdrawn || []).filter(function (w) { return w.kind === kind && w.from === from && w.day === day && (!test || test(w)); }).length; }
  function heartsSentToday(state, from, day) { return state.hearts.filter(function (h) { return h.from === from && h.day === day; }).length + wdCount(state, 'heart', from, day); }
  // 未成年の可能性がある利用者は、リアクションを送ることも受け取ることもしない（年齢の確認は登録時。デモは minor の印で代用）
  function reactGuard(state, from, to) {
    if (!state.people[from] || !state.people[to] || from === to) return 'not_found';
    if (!state.people[to].published) return 'unpublished';
    if (state.people[from].suspended || state.people[to].suspended) return 'suspended';
    if (blockedEither(state, from, to)) return 'blocked';
    if (state.people[from].minor || state.people[to].minor) return 'minor';
    return '';
  }
  // v6.2：opts.showName ＝ 第三者向けの一覧にも名前を出す（初期は出さない。反応そのものは相手に記名で届く）
  function sendHeart(state, from, to, day, opts) {
    var g = reactGuard(state, from, to); if (g) return { state: state, ok: false, error: g };
    var d = day || today();
    // 同じ相手へは1日1回（連打しても数えない）
    if (state.hearts.some(function (h) { return h.from === from && h.to === to && h.day === d; })) return { state: state, ok: true, duplicate: true };
    if (heartsSentToday(state, from, d) >= state.heartDailyLimit) return { state: state, ok: false, error: 'limit' };
    var s = clone(state);
    s.hearts.push({ from: from, to: to, day: d, at: (s.seq = (s.seq | 0) + 1), showName: !!(opts && opts.showName === true) });
    return { state: s, ok: true, left: s.heartDailyLimit - heartsSentToday(s, from, d) };
  }
  function starSent(state, from, to) { var d = dissolveAt(state, from, to); return state.starTransfers.some(function (t) { return t.from === from && t.to === to && (t.at | 0) > d; }); }   // 第36回：仲間を解除した後は、解除前のスターで再成立しない
  function isMutual(state, a, b) { return starSent(state, a, b) && starSent(state, b, a) && !blockedEither(state, a, b); }
  // 新規スターは残高から1つ引く。相手から先に届いているスターへの返信は無料。同じ相手へ二度送っても消費しない
  // 第1段階：スターは無料（1日の上限つき。返信は上限に数えない）。第2段階の確認時だけ、従来の残高制（消さずに残す）
  function starsSentToday(state, from, day) { return state.starTransfers.filter(function (t) { return t.from === from && t.day === day && t.kind === 'new'; }).length + wdCount(state, 'star', from, day, function (w) { return w.tk === 'new'; }); }
  // スターに添える理由（任意・定型文のみ。自由記述のメッセージは扱わない）
  var STAR_REASONS = { oshi: '推しが同じ', game: '一緒にゲームをしたい', taste: '趣味や価値観が似ている', profile: 'プロフィールが素敵', talk: 'もっと話してみたい' };
  // v6.2：opts.showName ＝ 一覧に名前を出す、opts.mateName ＝ お互いにスターを送ったら仲間一覧に名前を出す（どちらも初期は出さない）
  function sendStar(state, from, to, opId, day, reason, opts) {
    var g = reactGuard(state, from, to); if (g) return { state: state, ok: false, error: g };
    if (reason && !STAR_REASONS.hasOwnProperty(reason)) return { state: state, ok: false, error: 'reason' };
    if (starSent(state, from, to)) return { state: state, ok: true, duplicate: true, mutual: isMutual(state, from, to) };
    var s = clone(state), d = day || today(), paid = !!s.phase2Preview;
    if (seenOp(s, opId)) return { state: state, ok: true, duplicate: true };
    var reply = starSent(s, to, from);
    if (!reply) {
      if (paid) {
        if ((s.stars[from] | 0) < 1) return { state: state, ok: false, error: 'no_stars' };
        s.stars[from] = (s.stars[from] | 0) - 1;
      } else if (starsSentToday(s, from, d) >= (s.starDailyLimit || 3)) return { state: state, ok: false, error: 'star_limit' };
    }
    var tr = { id: nextId(s, 'star_'), from: from, to: to, kind: reply ? 'reply' : 'new', day: d, at: s.seq };
    if (reason) tr.reason = reason;
    tr.showName = !!(opts && opts.showName === true); tr.mateName = !!(opts && opts.mateName === true);
    s.starTransfers.push(tr);
    return { state: s, ok: true, reply: reply, mutual: isMutual(s, from, to), balance: s.stars[from], left: paid ? null : (s.starDailyLimit || 3) - starsSentToday(s, from, d) };
  }
  // =====================================================================
  // 第32回：つながり（交流の記録・取り消し・旅の仲間になった日・今日の星縁）
  // =====================================================================
  // 送ったハート・スターの取り消し。記録は消さずに withdrawn へ移す（いつ送り、いつ取り消したかを残す）。
  //   スターは旅の仲間になる前だけ（成立後の関係はここでは解かない）。付与数・消費・成立の規則は変えない
  function withdrawReaction(state, actor, kind, to) {
    if (!state.people[actor] || !state.people[to] || actor === to) return { state: state, ok: false, error: 'not_found' };
    if (kind !== 'heart' && kind !== 'star') return { state: state, ok: false, error: 'kind' };
    if (kind === 'star' && isMutual(state, actor, to)) return { state: state, ok: false, error: 'mutual' };
    var s = clone(state), now = (s.seq = (s.seq | 0) + 1), moved = 0;
    s.withdrawn = (s.withdrawn || []).slice();
    var keep = function (x) {
      if (x.from !== actor || x.to !== to) return true;
      var w = { kind: kind, from: x.from, to: x.to, day: x.day, at: x.at | 0, withdrawnAt: now };
      if (kind === 'star') w.tk = x.kind;
      s.withdrawn.push(w); moved++; return false;
    };
    if (kind === 'heart') s.hearts = s.hearts.filter(keep); else s.starTransfers = s.starTransfers.filter(keep);
    if (!moved) return { state: state, ok: false, error: 'not_found' };
    return { state: s, ok: true };
  }
  // 交流の記録：kind = heart|star、dir = in|out。相手ごとに一つ（最新）。ブロックした・された相手は出さない。
  //   届いたものは、ミュートした相手も出さない。status は穏やかな言い方（返事待ちとは言わない）
  function reactionLog(state, me, kind, dir) {
    if (!state.people[me]) return [];
    var src = kind === 'heart' ? state.hearts : state.starTransfers, by = {};
    src.forEach(function (x) {
      var other = dir === 'in' ? x.from : x.to, mine = dir === 'in' ? x.to : x.from;
      if (mine !== me || !state.people[other] || blockedEither(state, me, other)) return;
      if (dir === 'in' && isMuted(state, me, other)) return;
      if (!by[other] || (x.at | 0) > by[other].at) by[other] = { id: other, at: x.at | 0, day: x.day || '', reason: x.reason || '' };
    });
    return Object.keys(by).map(function (k) {
      var r = by[k];
      if (kind === 'star') { r.mutual = isMutual(state, me, k); r.status = r.mutual ? '旅の仲間' : dir === 'in' ? 'スターが届きました' : '送信済み'; r.canReply = dir === 'in' && !r.mutual; r.canWithdraw = dir === 'out' && !r.mutual; }
      else { r.mutual = isLinked(state, me, k); r.status = r.mutual ? '相互の共感' : dir === 'in' ? '共感が届きました' : '送信済み'; r.canReply = dir === 'in' && !heartEver(state, me, k); r.canWithdraw = dir === 'out'; }
      return r;
    }).sort(function (a, b) { return b.at - a.at; });
  }
  // 旅の仲間：相互スターの相手と、仲間になった日（二人目のスターが届いた日）
  function companionsOf(state, me) {
    return Object.keys(state.people).filter(function (k) { return k !== me && isMutual(state, me, k); }).map(function (k) {
      var a = state.starTransfers.filter(function (t) { return (t.from === me && t.to === k) || (t.from === k && t.to === me); });
      var last = a.reduce(function (m, t) { return (t.at | 0) > (m.at | 0) ? t : m; }, { at: 0, day: '' });
      return { id: k, since: last.day || '', at: last.at | 0 };
    }).sort(function (a, b) { return b.at - a.at; });
  }

  // ---------- 今日の星縁：一日一人（日本時間で日付が変わると更新・同じ日は同じ人・再抽選なし・無料） ----------
  //   使うのは、相手が公開している情報と、紹介に使ってよいと選んだ人（recommend !== false かつ「旅人を探す」に載せている人）だけ。
  //   除外：自分・旅の仲間・ブロック（双方向）・ミュート・停止中・非公開・未成年の可能性がある人（どちらか一方でも）。
  //   配点（初期の仮）：性格・行動 35／価値観・付き合い方 25／趣味・遊び方 20／活動時間・環境 15／交流の希望・最近 5。
  //   点数は画面に出さず、理由の文だけを出す。候補がいない日・合う人がいない日は紹介しない
  var PICK_WEIGHTS = { nature: 35, values: 25, taste: 20, time: 15, recent: 5 };
  var PICK_MIN = 12;   // これに満たない日は紹介しない（無理に紹介しない）
  function pickHash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function pickEligible(state, me, id) {
    var A = state.people[me], B = state.people[id];
    if (!A || !B || me === id) return false;
    if (!B.published || !B.listed || B.recommend === false || B.suspended || A.suspended) return false;
    if (A.minor || B.minor || ageMinor(A.age) || ageMinor(B.age)) return false;
    if (blockedEither(state, me, id) || isMuted(state, me, id) || isMuted(state, id, me)) return false;
    if (isMutual(state, me, id)) return false;
    return true;
  }
  function pickScore(state, store, me, id) {
    var A = state.people[me], B = publicProfile(state, id, me), part = {}, why = {};
    if (!A || !B) return null;
    // 性格・行動：双方が相性への利用を許可している時だけ（似ている所も、補い合える違いも点にする）
    var pc = paramCompare(state, store, me, id);
    if (pc.ok && pc.available) { part.nature = Math.min(1, (pc.common.length + 0.6 * pc.diff.length) / 3); why.nature = pc.common.length >= pc.diff.length ? 'same' : 'diff'; } else part.nature = 0;
    // 価値観・付き合い方：歓迎している関わり方・仲良くなり方の重なり
    var wa = A.welcome || {}, wb = B.welcome || {}, wv = 0;
    Object.keys(wb).forEach(function (k) { if (wb[k] && wb[k] === wa[k]) wv++; });
    var cl = (A.closeness || []).filter(function (x) { return (B.closeness || []).indexOf(x) >= 0; }).length;
    part.values = Math.min(1, (wv + cl) / 3);
    // 趣味・遊び方：公開されている好き・推し・遊び方・戦い方の重なり（commonFor は公開範囲を守る）
    var cf = commonFor(state, me, id) || { chips: [] };
    var bt = (A.battle || []).filter(function (x) { return (B.battle || []).indexOf(x) >= 0; }).length;
    var tasteChips = cf.chips.filter(function (c) { return c !== '夜に活動' && c !== '朝に活動'; });
    part.taste = Math.min(1, (tasteChips.length + bt) / 3);
    // 活動時間・環境
    var ov = overlapMinutes(A.hours, B.hours), plat = A.platform && B.platform && String(A.platform).split(/\s*[\/・]\s*/).some(function (d) { return d && String(B.platform).indexOf(d) >= 0; });
    part.time = Math.min(1, ov / 120) * 0.7 + (plat ? 0.3 : 0);
    // 交流の希望・最近：付き合い方を書いている／今の気分が交流向き
    var md = B.mood && B.mood.key;
    part.recent = (welcomeIsSet(B) ? 0.5 : 0) + (md === 'multi' || md === 'friend' || md === 'explore' || md === 'photo' ? 0.5 : md === 'rest' ? -1 : 0);
    if (md === 'rest') return null;   // 交流お休み中の人は紹介しない
    var score = 0; Object.keys(PICK_WEIGHTS).forEach(function (k) { score += PICK_WEIGHTS[k] * Math.max(0, part[k] || 0); });
    return { id: id, score: score, part: part, why: why, chips: cf.chips, ov: ov };
  }
  var PICK_HEADS = {
    nature: { same: '考え方や行動のテンポが近い人', diff: 'お互いの違いを補い合えそうな人' },
    values: '人との距離感が合いそうな人', taste: '好きなものが重なる人', time: '同じ時間に旅をしている人', recent: '今、旅の仲間を探している人',
  };
  var PICK_LINES = { nature: '考え方や行動の傾向', values: '人との距離感', taste: '好きなものや遊び方', time: '活動時間' };
  function pickReason(sc) {
    var order = Object.keys(PICK_WEIGHTS).filter(function (k) { return (sc.part[k] || 0) > 0; }).sort(function (a, b) { return PICK_WEIGHTS[b] * sc.part[b] - PICK_WEIGHTS[a] * sc.part[a]; });
    var top = order[0];
    var head = top === 'nature' ? PICK_HEADS.nature[sc.why.nature || 'same'] : PICK_HEADS[top];
    if (order.indexOf('values') >= 0 && order.indexOf('time') >= 0 && top !== 'nature') head = '穏やかな時間を共有できそうな人';
    var ls = order.filter(function (k) { return PICK_LINES[k]; }).slice(0, 3).map(function (k) { return PICK_LINES[k]; });
    var line = !ls.length ? '旅の仲間を探しているようです。' : ls.length === 1 ? ls[0] + 'に、共通点があります。' : ls[0] + 'が近く、' + ls.slice(1).join('、') + 'にも共通点があります。';
    if (top === 'nature' && sc.why.nature === 'diff') line = '考え方の違いが、お互いの視点を広げてくれるかもしれません。' + (ls.length > 1 ? ls.slice(1).join('や') + 'には共通点があります。' : '');
    var chips = sc.chips.slice();
    if (chips.indexOf('夜に活動') >= 0) chips = chips.filter(function (c) { return c !== '夜型'; });
    return { headline: head, line: line, chips: chips.slice(0, 2) };   // 第36回：共通タグは最大二つ
  }
  // 今日の一人を返す。同じ日に一度決めたら state.dailyPicks に保存して変えない（相手がブロック等で対象外になった時だけ取り下げる）
  function dailyPick(state, store, me, day) {
    var A = state.people[me]; if (!A) return { state: state, pick: null };
    var d = day || tokyoDay(), cur = state.dailyPicks && state.dailyPicks[me];
    if (cur && cur.day === d) {
      if (cur.id && !pickEligible(state, me, cur.id)) { var s0 = clone(state); s0.dailyPicks[me] = Object.assign({}, cur, { id: '', dropped: true }); return { state: s0, pick: null }; }
      if (!cur.id) return { state: state, pick: null, empty: true, dropped: !!cur.dropped };   // 失効・候補なしは同日に補充しない
      // 第36回：紹介理由は表示の時に判定し直す（公開が変わった時に古い理由を出さない。根拠がなければ性格の近さを作らない）
      var sc0 = pickScore(state, store, me, cur.id);
      var fresh0 = sc0 ? pickReason(sc0) : { headline: '今日の星縁', line: '', chips: [] };
      return { state: state, pick: Object.assign({}, cur, fresh0) };
    }
    var recent = cur && cur.recent ? cur.recent.slice(-6) : [];
    if (cur && cur.id) recent.push(cur.id);
    var cands = Object.keys(state.people).filter(function (k) { return pickEligible(state, me, k) && recent.indexOf(k) < 0; })
      .map(function (k) { return pickScore(state, store, me, k); }).filter(function (x) { return x && x.score >= PICK_MIN; })
      .sort(function (a, b) { return b.score - a.score || pickHash(me + d + a.id) - pickHash(me + d + b.id); });
    // 毎日同じ人にならないよう、上位3人から日付で一人を選ぶ（再抽選はない）
    var top = cands.slice(0, 3), chosen = top.length ? top[pickHash(me + '|' + d) % top.length] : null;
    var s = clone(state); s.dailyPicks = Object.assign({}, s.dailyPicks);
    var rec = { day: d, id: chosen ? chosen.id : '', recent: recent };
    if (chosen) Object.assign(rec, pickReason(chosen));
    s.dailyPicks[me] = rec;   // 候補なしも当日分として保存する（同日に再抽選しない）
    return { state: s, pick: chosen ? rec : null, empty: !chosen };
  }
  function setRecommend(state, actor, id, on) {
    if (actor !== id || !state.people[id]) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state); s.people[id].recommend = on !== false; return { state: s, ok: true };
  }
  // 届いたリアクションのまとめ。新着は「最後に一覧を開いた時」より後のもの（ブロック中の相手は数えない）
  function reactionSummary(state, me) {
    var ok = function (id) { return state.people[id] && !blockedEither(state, me, id); };
    var seen = (state.reactSeen && state.reactSeen[me]) | 0;
    var hearts = state.hearts.filter(function (h) { return h.to === me && ok(h.from); });
    var stars = state.starTransfers.filter(function (t) { return t.to === me && ok(t.from); });
    var fresh = hearts.concat(stars).filter(function (x) { return (x.at | 0) > seen; });
    var heartFrom = {}; hearts.forEach(function (h) { heartFrom[h.from] = Math.max(heartFrom[h.from] | 0, h.at | 0); });
    return {
      newCount: fresh.length,
      hearts: Object.keys(heartFrom).map(function (k) { return { from: k, at: heartFrom[k], fresh: heartFrom[k] > seen }; }).sort(function (a, b) { return b.at - a.at; }),
      stars: stars.map(function (t) { return { from: t.from, at: t.at | 0, fresh: (t.at | 0) > seen, replied: starSent(state, me, t.from), reason: t.reason || '' }; }).sort(function (a, b) { return b.at - a.at; }),
      companions: Object.keys(state.people).filter(function (k) { return k !== me && isMutual(state, me, k); }),
      starsSent: state.starTransfers.filter(function (t) { return t.from === me && ok(t.to) && !starSent(state, t.to, me); }).map(function (t) { return t.to; }),
    };
  }
  function markReactionsSeen(state, me) { var s = clone(state); s.reactSeen = Object.assign({}, s.reactSeen); s.reactSeen[me] = s.seq | 0; return { state: s, ok: true }; }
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
    if (state.inviteOff && state.inviteOff[to]) return { state: state, ok: false, error: 'invites_off' };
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
    ['published', 'listed', 'compatibilityConsent', 'agePublic', 'genderPublic', 'recommend'].forEach(function (k) {
      if (typeof f[k] === 'boolean' && p[k] !== f[k]) { p[k] = f[k]; if (k !== 'listed' && k !== 'compatibilityConsent' && k !== 'recommend') changedPublic = true; }
    });
    if (f.recommend === true && typeof f.listed !== 'boolean') p.listed = true;   // 第35回：「今日の星縁で紹介される」を本人が有効にしたら、紹介の対象にも載せる
    ['bio', 'reason', 'featured'].forEach(function (k) {
      if (typeof f[k] === 'string') { var v = f[k].slice(0, k === 'bio' ? 140 : 80); if (k === 'featured' && p.likes.indexOf(v) < 0) return; if (p[k] !== v) { p[k] = v; changedPublic = true; } }
    });
    // 公開内容が変わったら版を上げる（画像の URL も版で変わる）
    if (changedPublic && p.published) p.publicVersion = (p.publicVersion | 0) + 1;
    return { state: s, ok: true, person: p };
  }

  // ---------- おすすめ・絞り込み ----------
  // 並べる順の目安だけに使う（数値は画面に出さない）。共通の好み・活動時間の重なり・探している関係の重なり
  function overlapMinutes(h1, h2) {
    var a = parseHours(h1), b = parseHours(h2);
    if (!a || !b) return 0;
    return Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0]));
  }
  function commonPoints(state, viewer, id) {
    var A = state.people[viewer], B = state.people[id];
    if (!A || !B) return [];
    var pts = [];
    commonLikes(state, viewer, id).forEach(function (l) { pts.push({ kind: 'like', text: l }); });
    var ov = hoursOverlap(A.hours, B.hours);
    if (ov) pts.push({ kind: 'time', text: ov + 'に遊べる' });
    A.lookingFor.filter(function (x) { return B.lookingFor.indexOf(x) >= 0; }).forEach(function (x) { pts.push({ kind: 'looking', text: x }); });
    A.playstyle.filter(function (x) { return B.playstyle.indexOf(x) >= 0; }).forEach(function (x) { pts.push({ kind: 'style', text: x }); });
    if (A.platform && B.platform && A.platform.split(/\s*\/\s*/).some(function (d) { return B.platform.indexOf(d) >= 0; })) pts.push({ kind: 'platform', text: '同じ端末' });
    return pts;
  }
  var FILTERS = {
    time: { label: '時間帯が合う', test: function (A, B) { return overlapMinutes(A.hours, B.hours) >= 30; } },
    novc: { label: 'VCなしでOK', test: function (A, B) { return /なし|任意/.test(B.vc); } },
    platform: { label: '同じ端末', test: function (A, B) { return A.platform.split(/\s*\/\s*/).some(function (d) { return B.platform.indexOf(d) >= 0; }); } },
    element: { label: '同じ元素', test: function (A, B) { return A.element === B.element; } },
    consent: { label: '相性を見られる', test: function (A, B) { return A.compatibilityConsent && B.compatibilityConsent; } },
  };
  function recommend(state, viewer, filters) {
    var A = state.people[viewer];
    if (!A) return [];
    var fs = (filters || []).filter(function (f) { return FILTERS[f]; });
    return Object.keys(state.people).map(function (k) { return state.people[k]; })
      .filter(function (B) { return B.id !== viewer && B.published && B.listed; })
      .filter(function (B) { return fs.every(function (f) { return FILTERS[f].test(A, B); }); })
      .map(function (B) { var pts = commonPoints(state, viewer, B.id); return { p: publicProfile(state, B.id, viewer), points: pts, rank: pts.length * 10 + overlapMinutes(A.hours, B.hours) / 30 }; })
      .sort(function (x, y) { return y.rank - x.rank; })
      .map(function (x) { return { profile: x.p, points: x.points }; });
  }
  // 旅人を探す（無料の検索）。好み・好きな元素・診断の元素・性格タイプ・時間帯や端末。
  // 診断（元素・タイプ）は、本人が同意し公開範囲が許す人だけを対象にする（公開射影 publicProfile の結果で絞る）。viewer を省くと未登録の訪問者
  function searchTravelers(state, viewer, q) {
    var x = q || {}, A = viewer ? state.people[viewer] : null;
    var fs = (x.filters || []).filter(function (f) { return FILTERS[f]; });
    return Object.keys(state.people).map(function (k) { return state.people[k]; })
      .filter(function (B) { return B.id !== viewer && B.published && B.listed && !B.suspended && !(viewer && blockedEither(state, viewer, B.id)); })
      .map(function (B) { return { B: B, p: publicProfile(state, B.id, viewer) }; })
      .filter(function (r) { return r.p; })
      .filter(function (r) {
        var p = r.p;
        if (x.like && p.likes.indexOf(x.like) < 0) return false;
        if (x.favElement && p.favElementKey !== x.favElement) return false;
        if (x.diagElement && p.diagElementKey !== x.diagElement) return false;
        if (x.type && !(p.diagnosis && p.diagnosis.typeCode === x.type)) return false;
        if (fs.length && !A) return false;
        return fs.every(function (f) { return FILTERS[f].test(A, r.B); });
      })
      .map(function (r) { var pts = A ? commonPoints(state, viewer, r.B.id) : []; return { profile: r.p, points: pts, rank: pts.length * 10 + (A ? overlapMinutes(A.hours, r.B.hours) / 30 : 0) }; })
      .sort(function (a, b) { return b.rank - a.rank; })
      .map(function (r) { return { profile: r.profile, points: r.points }; });
  }
  // 好みカードの参加人数（一覧に載せている公開旅人）
  function likeCount(state, like) {
    return Object.keys(state.people).filter(function (k) { var p = state.people[k]; return p.published && p.listed && p.likes.indexOf(like) >= 0; }).length;
  }
  // 好みカードに参加・外す（本人だけ。代表の好みは外せない）
  function toggleLike(state, actor, like) {
    var s = clone(state), p = s.people[actor];
    if (!p || !categoryOf(s.catalog, like)) return { state: state, ok: false, error: 'not_found' };
    var i = p.likes.indexOf(like);
    if (i >= 0) { if (p.featured === like) return { state: state, ok: false, error: 'featured' }; p.likes.splice(i, 1); }
    else { if (p.likes.length >= 20) return { state: state, ok: false, error: 'limit' }; p.likes.push(like); }
    if (p.published) p.publicVersion += 1;
    return { state: s, ok: true, joined: i < 0 };
  }

  // ---------- 足あと ----------
  function recordVisit(state, viewer, id, day) {
    if (!viewer || viewer === id || !state.people[id]) return { state: state, ok: false };
    var d = day || today();
    if (state.visits.some(function (v) { return v.from === viewer && v.to === id && v.day === d; })) return { state: state, ok: true, duplicate: true };
    var s = clone(state);
    s.visits.push({ from: viewer, to: id, day: d, seq: (s.seq = (s.seq | 0) + 1) });
    if (s.visits.length > 300) s.visits = s.visits.slice(-300);
    return { state: s, ok: true };
  }
  function footprints(state, me) {
    return state.visits.filter(function (v) { return v.to === me; }).sort(function (a, b) { return b.seq - a.seq; });
  }

  // ---------- プロフィールの充実度（本人だけに見せる。相性の数値ではない） ----------
  function completeness(state, id) {
    var p = state.people[id];
    if (!p) return { done: 0, total: 0, missing: [] };
    var checks = [
      ['headline', 'ひとこと', !!p.headline], ['about', '自己紹介', (p.about || '').length >= 30], ['likes', '好みカード（3つ以上）', p.likes.length >= 3],
      ['reason', '代表の好みの理由', !!p.reason], ['playstyle', '遊び方', p.playstyle.length > 0], ['lookingFor', '探している関係', p.lookingFor.length > 0],
      ['personality', '性格タグ', p.personality.length > 0], ['values', '価値観の質問（2つ以上）', p.values.filter(function (v) { return v.a; }).length >= 2],
      ['links', 'リンク', p.links.length > 0], ['gallery', 'ギャラリー', p.gallery.length > 0],
    ];
    return { done: checks.filter(function (c) { return c[2]; }).length, total: checks.length, missing: checks.filter(function (c) { return !c[2]; }).map(function (c) { return c[1]; }) };
  }

  // ---------- 保存容量の上限（仮） ----------
  // 画像は端末で縮めてから送る。サーバーは大きさと形式だけを確かめる（高画質のカード PNG は端末に保存し、サーバーには置かない）
  var LIMITS = { galleryImageKB: 150, galleryMax: 3, profileImageKB: 100, coverImageKB: 200, publicCardKB: 200, perUserKB: 950 };
  function dataUriBytes(src) {
    var m = /^data:image\/(jpeg|webp|png);base64,([A-Za-z0-9+\/=]+)$/.exec(String(src || ''));
    if (!m) return -1;
    var b = m[2]; return Math.floor(b.length * 3 / 4) - (b.slice(-2) === '==' ? 2 : b.slice(-1) === '=' ? 1 : 0);
  }
  // 見本の画像（サイトの静的ファイル）か、上限内の JPEG/WebP だけを通す
  function okImage(src, maxKB) {
    if (/^\/assets\/[A-Za-z0-9_\-\/.]+\.(jpg|jpeg|webp|png)$/.test(String(src || ''))) return true;
    var n = dataUriBytes(src);
    return n > 0 && n <= maxKB * 1024 && !/^data:image\/png/.test(src);
  }

  // ---------- プロフィールの編集（本人だけ。値は整形してから入れる） ----------
  function cleanStr(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n); }
  // ひとこと：X のプロフィールのように3行まで（160字まで）。空の行は詰める
  var HEADLINE_MAX = 160, HEADLINE_LINES = 3;
  function cleanLines(v, n, lines) {
    var rows = String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').split('\n')
      .map(function (x) { return x.trim(); }).filter(Boolean).slice(0, lines);
    return rows.join('\n').slice(0, n).trim();
  }
  function cleanHeadline(v) { return cleanLines(v, HEADLINE_MAX, HEADLINE_LINES); }
  // 交流したい相手の性別の希望（任意。本人が選んだ時だけページに出す）
  var GENDER_PREFS = { any: '性別は問いません', same: '同性の方を希望', noOpposite: '異性の方はご遠慮ください' };
  function pickList(v, allowed, n) { return (Array.isArray(v) ? v : []).filter(function (x, i, a) { return (!allowed || allowed.indexOf(x) >= 0) && a.indexOf(x) === i; }).slice(0, n); }
  // v6.3：自己紹介（私について）は長文。行数は ABOUT_LINES まで（それより後ろは最後の行につなげる）
  var ABOUT_MAX = 1000, ABOUT_LINES = 20;
  function cleanAbout(v) {
    var t = String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').slice(0, ABOUT_MAX);
    var ls = t.split('\n'); if (ls.length > ABOUT_LINES) ls = ls.slice(0, ABOUT_LINES - 1).concat([ls.slice(ABOUT_LINES - 1).join(' ')]);
    return ls.join('\n').replace(/^\s+|\s+$/g, '');
  }
  // v6.3：好きなキャラごとの「好きな理由」（複数行・任意）。今の好きなキャラの分だけ残す
  var OSHI_NOTE_MAX = 200, OSHI_NOTE_LINES = 6;
  function cleanOshiNotes(v, oshi) {
    var out = {}, src = v && typeof v === 'object' ? v : {};
    (oshi || []).forEach(function (n) {
      var t = String(src[n] == null ? '' : src[n]).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').slice(0, OSHI_NOTE_MAX).split('\n').slice(0, OSHI_NOTE_LINES).join('\n').trim();
      if (t) out[n] = t;
    });
    return out;
  }
  function setProfile(state, actor, id, patch, options) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    var o = options || {}, x = patch || {};
    if ('headline' in x) p.headline = cleanHeadline(x.headline);
    if ('about' in x) p.about = cleanAbout(x.about);   // v6.3：自己紹介は20行・1000字まで
    ['server', 'ar', 'worldLevel', 'since', 'weekday', 'holiday', 'firstContact'].forEach(function (k) { if (k in x) p[k] = cleanStr(x[k], 30); });
    if ('playstyle' in x) p.playstyle = pickList(x.playstyle, o.playstyle, 8);
    if ('lookingFor' in x) p.lookingFor = pickList(x.lookingFor, o.lookingFor, 6);
    if ('personality' in x) p.personality = pickList(x.personality, o.personality, 6);
    if ('values' in x && Array.isArray(x.values)) p.values = cleanValues(x.values);
    // 第11回：作品は題名か写真のどちらかがあれば載せる（画像だけの作品も可）。URL は http(s) のみ・写真は自分の素材だけ
    if ('works' in x && Array.isArray(x.works) && x.works.filter(function (w) { return w && w.media; }).length > MEDIA_LIMITS.imageWorks) return { state: state, ok: false, error: 'image_works' };
    if ('works' in x && Array.isArray(x.works)) p.works = x.works.slice(0, 6).map(function (w) { var u = cleanUrl(w && w.url), mid = w && typeof w.media === 'string' && p.media && p.media[w.media] ? w.media : ''; var r = { kind: o.workKinds && o.workKinds[w && w.kind] ? w.kind : 'other', title: cleanStr(w && w.title, 40), note: cleanStr(w && w.note, 120) }; if (u) r.url = u; if (mid) r.media = mid; return r; }).filter(function (w) { return w.title || w.media; });
    if ('oshi' in x) p.oshi = pickList((Array.isArray(x.oshi) ? x.oshi : []).map(function (v) { return cleanStr(v, 20); }).filter(Boolean), null, 8);
    if ('gallery' in x && Array.isArray(x.gallery)) {
      var g = x.gallery.filter(function (it) { return it && okImage(it.src, LIMITS.galleryImageKB); });
      if (g.length !== x.gallery.length) return { state: state, ok: false, error: 'image' };
      if (g.length > LIMITS.galleryMax || Object.keys(p.media || {}).length + g.length > MEDIA_LIMITS.publicImages) return { state: state, ok: false, error: 'image_count' };
      if (g.length + blockIllustrations(p) > ILLUST_MAX && g.length > (p.gallery || []).length) return { state: state, ok: false, error: 'illust_count' };   // ギャラリーと画像のブロックを合わせて3枚まで
      var gb = 0; g.forEach(function (it) { var b = dataUriBytes(it.src); if (b > 0) gb += b; });
      if (gb + mediaBytes({ media: p.media }) > MEDIA_LIMITS.totalKB * 1024) return { state: state, ok: false, error: 'storage' };   // 第12回：6枚に増やしても合計容量は変えない
      p.gallery = g.map(function (it) { return { src: it.src, caption: cleanStr(it.caption, 30) }; });
    }
    if ('links' in x && Array.isArray(x.links)) p.links = x.links.slice(0, 8).map(function (l) { return { kind: o.linkKinds && o.linkKinds[l && l.kind] ? l.kind : 'other', label: cleanStr(l && l.label, 30), handle: cleanStr(l && l.handle, 200) }; }).filter(function (l) { return l.label; });
    if ('blocks' in x && Array.isArray(x.blocks)) {
      var seen = {};
      var nb = x.blocks.filter(function (b) { return b && (BLOCK_IDS.indexOf(b.id) >= 0 || (p.custom && p.custom[b.id])) && !seen[b.id] && (seen[b.id] = 1); }).map(function (b) { return { id: b.id, show: b.show !== false }; });
      BLOCK_IDS.forEach(function (id2) { if (!seen[id2]) nb.push({ id: id2, show: false }); });
      Object.keys(p.custom || {}).forEach(function (id3) { if (!seen[id3]) nb.push({ id: id3, show: false }); });
      p.blocks = nb;
    }
    if (x.visibility && typeof x.visibility === 'object') VIS_KEYS.forEach(function (k) { if (VIS_LEVELS.indexOf(x.visibility[k]) >= 0) p.visibility[k] = x.visibility[k]; });
    if (p.published) p.publicVersion += 1;
    return { state: s, ok: true, person: p };
  }

  // =====================================================================
  // v5：ETI情報・相性解析・月額（ETI DISCOVERY）・相互リンク・安全・証・装飾・記念抽選
  //   すべて模擬（実決済・実DBなし）。購入・閲覧のたびに、ここで許可を確かめる（画面の非表示は認可として扱わない）。
  // =====================================================================

  // 商品（価格は仮。設定で変えられるように1か所に置く）
  var PRODUCTS = {
    self_insight: { ja: '自己解析', priceJPY: 1000, existing: true, note: '既存商品。価格・権限は変更しない' },
    self_complete: { ja: '完全解析', priceJPY: 3000, existing: true, note: '既存商品。価格・権限は変更しない' },
    eti_insight: { ja: '詳細なETI情報', en: 'ETI INSIGHT', priceJPY: 980, unit: '人物ごと', chapters: 'detail' },
    eti_deep: { ja: '完全なETI情報', en: 'ETI DEEP INSIGHT', priceJPY: 1980, unit: '人物ごと', chapters: 'deep', upgradeFrom: 'eti_insight', upgradeJPY: 1000 },
    resonance: { ja: '相性解析', en: 'ETI RESONANCE', priceJPY: 500, unit: '二人ごと' },
    discovery: { ja: '高度な相性検索', en: 'ETI DISCOVERY', priceJPY: 980, unit: '月額', perDay: 1 },
    jagan_insight: { ja: '邪眼解析', priceJPY: 1000, existing: true, note: '既存商品。価格・権限は変更しない' },
    jagan_complete: { ja: '邪眼完全解析', priceJPY: 3000, existing: true, note: '既存商品。価格・権限は変更しない' },
    eti_type_report: { ja: 'ETI特性レポート', priceJPY: 500, unit: 'タイプごと', note: '35タイプ共通の解説。本人の診断データは含まない' },
    card_theme: { ja: 'カードテーマ', priceJPY: 500, unit: 'テーマごと', note: '第45回：7元素に1種ずつ・買い切り・常設。ETI の結果・段階・レポートの権限は変えない' },
  };
  var CONSENT_KINDS = { show: '診断タイプの表示', intro: '無料の個別紹介', paid: '有料のETI情報（他の利用者が購入して閲覧）', match: '相性・高度な検索への利用' };

  function blockedEither(state, a, b) {
    return (state.blocks || []).some(function (x) { return (x.by === a && x.target === b) || (x.by === b && x.target === a); });
  }
  function heartEver(state, a, b) { return state.hearts.some(function (h) { return h.from === a && h.to === b; }); }
  // 相互ハート＝相互リンク。解除（unlink）した組、ブロック中の組は成立しない
  function isLinked(state, a, b) {
    if (!a || !b || a === b) return false;
    if (blockedEither(state, a, b)) return false;
    if ((state.unlinks || []).some(function (u) { return (u.a === a && u.b === b) || (u.a === b && u.b === a); })) return false;
    return heartEver(state, a, b) && heartEver(state, b, a);
  }
  function unlink(state, me, other) {
    if (!isLinked(state, me, other)) return { state: state, ok: false, error: 'not_linked' };
    var s = clone(state);
    s.unlinks.push({ a: me, b: other });
    return { state: s, ok: true };
  }

  // ---------- ETI：初期状態と同意 ----------
  function initialEti(meta, people) {
    var m = meta || {}, out = { consentVersion: m.consentVersion || 'SEIEN-CONSENT-0.1', people: {} };
    Object.keys(people).forEach(function (id) {
      var e = (m.people || {})[id] || {};
      var c = e.consent || {};
      out.people[id] = {
        source: e.source || '', adult: e.adult === true ? true : e.adult === false ? false : null,
        consent: { show: c.show === true, intro: c.intro === true, paid: c.paid === true, match: c.match === true, version: c.version || '' },
        paramsPublic: Array.isArray(e.paramsPublic) ? e.paramsPublic.filter(function (k) { return ['E', 'O', 'C', 'A', 'LEAD', 'THINK', 'OWN'].indexOf(k) >= 0; }) : [],
        // 第12回：公開に同意した人は5項目を既定で表示し、本人が個別に隠す（隠した項目だけを持つ）
        paramsHidden: Array.isArray(e.paramsHidden) ? e.paramsHidden.filter(function (k) { return PARAM_FIVE.indexOf(k) >= 0; }) : [],
      };
    });
    return out;
  }
  function etiOf(state, id) { return state.eti && state.eti.people[id] ? state.eti.people[id] : { source: '', adult: null, consent: {} }; }

  // 本人が許可を変える（初回の連携画面・設定から）。paid は文言の版に結びつけて記録する。撤回はいつでも
  function setEtiConsent(state, actor, id, kind, value, version) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    if (!has(CONSENT_KINDS, kind)) return { state: state, ok: false, error: 'kind' };
    var s = clone(state), e = s.eti.people[id];
    if (!e) return { state: state, ok: false, error: 'not_found' };
    if (value && kind === 'paid') {
      if (version !== s.eti.consentVersion) return { state: state, ok: false, error: 'version' };
      if (e.adult !== true) return { state: state, ok: false, error: 'age' };
      if (!e.consent.show) return { state: state, ok: false, error: 'needs_show' };
    }
    if (value && kind === 'intro' && !e.consent.show) return { state: state, ok: false, error: 'needs_show' };
    e.consent[kind] = !!value;
    if (kind === 'paid') e.consent.version = value ? version : e.consent.version;
    if (kind === 'match') s.people[id].compatibilityConsent = !!value;
    // 表示をやめたら、その上に乗る許可も止める（隠れた範囲の拡大をしない）
    if (kind === 'show' && !value) { e.consent.intro = false; e.consent.paid = false; }
    s.consentEvents.push({ who: id, kind: kind, value: !!value, version: kind === 'paid' ? version || e.consent.version : '', seq: (s.seq = (s.seq | 0) + 1) });
    return { state: s, ok: true, consent: e.consent };
  }

  // 他の人が、この人の ETI情報をどこまで見られるか・買えるか。store は文章の置き場（本番はサーバー側だけにある）
  function etiStatus(state, store, subject, viewer) {
    var p = state.people[subject];
    if (!p) return { ok: false, reason: 'not_found' };
    var e = etiOf(state, subject), rec = store && store.people ? store.people[subject] : null;
    var self = viewer === subject;
    var r = { ok: true, self: self, typeVisible: false, intro: null, sellable: false, reason: '' };
    if (!self && (!p.published || p.suspended)) return { ok: false, reason: 'unpublished' };
    if (viewer && !self && blockedEither(state, viewer, subject)) return { ok: false, reason: 'blocked' };
    if (!e.source) r.reason = 'no_diagnosis';
    else if (e.source === 'self') r.reason = 'self_selected';
    else if (e.source !== 'diagnosis') r.reason = 'old_version';
    else if (!rec || !rec.detail) r.reason = 'missing';
    var recOk = !r.reason;
    r.typeVisible = !!(p.diagnosis && p.diagnosis.typeCode && (self || e.consent.show));
    if (recOk && (self || (e.consent.show && e.consent.intro))) r.intro = rec.free;
    if (recOk && !self) {
      if (!e.consent.paid) r.reason = 'consent';
      else if (e.consent.version !== state.eti.consentVersion) r.reason = 'consent_version';
      else if (e.adult !== true) r.reason = 'age';
      else r.sellable = true;
    }
    return r;
  }
  function etiOwned(state, buyer, subject) {
    var tiers = state.etiPurchases.filter(function (x) { return x.buyer === buyer && x.subject === subject && x.status === 'paid'; }).map(function (x) { return x.product; });
    return tiers.indexOf('eti_deep') >= 0 ? 'eti_deep' : tiers.indexOf('eti_insight') >= 0 ? 'eti_insight' : '';
  }
  // 購入前の確認：価格（B→C の差額）・内容・含まないもの
  function etiQuote(state, store, buyer, subject, product) {
    var pr = PRODUCTS[product];
    if (!pr || (product !== 'eti_insight' && product !== 'eti_deep')) return { ok: false, error: 'product' };
    if (!state.people[buyer] || buyer === subject) return { ok: false, error: 'not_found' };
    var st = etiStatus(state, store, subject, buyer);
    if (!st.ok) return { ok: false, error: st.reason };
    if (!st.sellable) return { ok: false, error: st.reason || 'not_sellable' };
    var owned = etiOwned(state, buyer, subject);
    if (owned === 'eti_deep' || owned === product) return { ok: false, error: 'owned', owned: owned };
    var upgrade = product === 'eti_deep' && owned === 'eti_insight';
    var rec = store.people[subject];
    return { ok: true, product: product, name: pr.ja, en: pr.en, subject: state.people[subject].name, totalJPY: upgrade ? pr.upgradeJPY : pr.priceJPY, upgrade: upgrade, taxIncluded: true,
      chapters: (product === 'eti_deep' ? store.chapters.detail.concat(store.chapters.deep) : store.chapters.detail).map(function (c) { return c.title; }),
      ruleVersion: rec.ruleVersion, consentVersion: state.eti.consentVersion,
      excludes: '生回答・数値・自己解析／完全解析の本文・邪眼診断（DTI）は含みません。' };
  }
  function etiStartPurchase(state, store, buyer, subject, product, opId) {
    var q = etiQuote(state, store, buyer, subject, product);
    if (!q.ok) return { state: state, ok: false, error: q.error, owned: q.owned };
    var pend = state.etiPurchases.filter(function (x) { return x.buyer === buyer && x.subject === subject && x.product === product && x.status === 'pending'; })[0];
    if (pend) return { state: state, ok: true, pending: true, purchase: pend };
    var s = clone(state);
    if (seenOp(s, opId)) return { state: state, ok: true, duplicate: true };
    var p = { id: nextId(s, 'eti_'), buyer: buyer, subject: subject, product: product, status: 'pending', amountJPY: q.totalJPY, upgrade: q.upgrade, ruleVersion: q.ruleVersion, consentVersion: q.consentVersion };
    s.etiPurchases.push(p);
    return { state: s, ok: true, purchase: p, quote: q };
  }
  // 支払通知（検証済みとして渡される想定）。通知の重複・金額の食い違い・決済途中の撤回をここで止める
  function etiConfirm(state, store, purchaseId, eventId, amountJPY) {
    var s = clone(state);
    if (eventId && s.processedEvents.indexOf(eventId) >= 0) return { state: state, ok: true, duplicate: true };
    var p = s.etiPurchases.filter(function (x) { return x.id === purchaseId; })[0];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    if (amountJPY !== p.amountJPY) return { state: state, ok: false, error: 'amount_mismatch' };
    if (eventId) s.processedEvents.push(eventId);
    if (p.status === 'paid') return { state: s, ok: true, duplicate: true, purchase: p };
    if (p.status !== 'pending') return { state: s, ok: false, error: p.status };
    var st = etiStatus(s, store, p.subject, p.buyer);
    if (!st.ok || !st.sellable) { p.status = 'refund_due'; p.refundReason = st.reason || 'withdrawn'; return { state: s, ok: false, error: 'withdrawn', purchase: p }; }
    p.status = 'paid';
    return { state: s, ok: true, purchase: p };
  }
  function etiCancel(state, purchaseId, actor) {
    var s = clone(state), p = s.etiPurchases.filter(function (x) { return x.id === purchaseId; })[0];
    if (!p || p.buyer !== actor) return { state: state, ok: false, error: 'forbidden' };
    if (p.status !== 'pending') return { state: state, ok: false, error: 'not_pending' };
    p.status = 'canceled';
    return { state: s, ok: true };
  }
  // 閲覧：本人は無料で全文を確認できる。他の人は購入した段階まで。撤回・公開停止・削除・ブロック中は本文を配信しない
  function readEti(state, store, viewer, subject) {
    var rec = store && store.people ? store.people[subject] : null;
    var st = etiStatus(state, store, subject, viewer);
    var locked = { detail: store.chapters.detail, deep: store.chapters.deep };
    if (viewer === subject) {
      if (!rec) return { ok: false, error: st.reason || 'missing', locked: locked };
      return { ok: true, self: true, tier: 'eti_deep', intro: rec.free, chapters: rec.detail.concat(rec.deep), locked: { detail: [], deep: [] }, ruleVersion: rec.ruleVersion };
    }
    var owned = etiOwned(state, viewer, subject);
    var out = { ok: true, self: false, tier: owned, intro: st.ok ? st.intro : null, typeVisible: st.ok && st.typeVisible, sellable: st.ok && st.sellable, reason: st.ok ? st.reason : st.reason, chapters: [], locked: locked };
    if (!st.ok) { out.ok = false; out.error = st.reason; }
    if (owned) {
      var e = etiOf(state, subject), p = state.people[subject];
      var stopped = !st.ok || !e.consent.paid || !p.published || p.suspended;
      if (stopped) { out.withdrawn = true; out.withdrawnReason = !st.ok ? st.reason : 'consent'; out.refundNote = '相手が提供を停止したため、本文の表示を停止しました。返金・閲覧期間の扱いは本番前に確定します（デモでは返金処理は行いません）。'; return out; }
      out.chapters = owned === 'eti_deep' ? rec.detail.concat(rec.deep) : rec.detail.slice();
      out.locked = owned === 'eti_deep' ? { detail: [], deep: [] } : { detail: [], deep: store.chapters.deep };
    }
    return out;
  }

  // ---------- 月額（ETI DISCOVERY・模擬）と高度な検索 ----------
  // 日付は日本時間（Asia/Tokyo）で数える
  function tokyoDay(d) { var t = new Date((d ? d.getTime() : Date.now()) + 9 * 3600 * 1000); return t.getUTCFullYear() + '-' + ('0' + (t.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + t.getUTCDate()).slice(-2); }
  function addDays(day, n) { var t = new Date(day + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  function subscribe(state, who, day, opId) {
    if (!state.people[who]) return { state: state, ok: false, error: 'not_found' };
    var cur = state.subscriptions[who];
    var d = day || tokyoDay();
    if (cur && cur.status === 'active') return { state: state, ok: true, duplicate: true, sub: cur };
    var s = clone(state);
    if (seenOp(s, opId)) return { state: state, ok: true, duplicate: true };
    s.subscriptions[who] = { status: 'active', since: d, periodEnd: addDays(d, 30), priceJPY: PRODUCTS.discovery.priceJPY };
    return { state: s, ok: true, sub: s.subscriptions[who] };
  }
  // 解約：次の更新を止める。期間の終わりまでは使える（仮仕様）
  function cancelSubscription(state, who) {
    var cur = state.subscriptions[who];
    if (!cur || cur.status !== 'active') return { state: state, ok: false, error: 'not_active' };
    var s = clone(state);
    s.subscriptions[who].status = 'canceled';
    return { state: s, ok: true, sub: s.subscriptions[who] };
  }
  function isMember(state, who, day) {
    var cur = state.subscriptions && state.subscriptions[who];
    if (!cur) return false;
    var d = day || tokyoDay();
    return (cur.status === 'active' || cur.status === 'canceled') && d < cur.periodEnd;
  }
  // 候補の絞り込み：公開・一覧掲載・ブロックなし・双方が相性と検索への利用を許可・双方とも成年確認済み（年齢不明には推薦しない）
  function discoveryPool(state, store, viewer) {
    var A = state.people[viewer], ea = etiOf(state, viewer);
    if (!A || !ea.consent.match || ea.adult !== true) return [];
    var fa = store.people[viewer] && store.people[viewer].features;
    if (!fa) return [];
    return Object.keys(state.people).map(function (k) { return state.people[k]; }).filter(function (B) {
      if (B.id === viewer || !B.published || !B.listed || B.suspended || blockedEither(state, viewer, B.id)) return false;
      var eb = etiOf(state, B.id);
      return eb.consent.match && eb.adult === true && eb.source === 'diagnosis' && store.people[B.id] && store.people[B.id].features;
    });
  }
  var V_NAME = { SD: '自分で決める自由', ST: '新しい刺激', HE: '楽しむこと', AC: '目標の達成', PO: '任されること', SE: '安心と安定', CO: '約束とルール', TR: '受け継がれてきたもの', BE: '身近な人への思いやり', UN: '公平さと広い視野' };
  var S_NAME = { AGY: '方針を示す', REL: '歩調を合わせる', ROL: '役割を支え続ける', REF: '考えてから動く', AUT: '自分で決める' };
  // 補い合う可能性がある組（良いと決めつけない。「違いを活かせる場面」として示す）
  var COMPLEMENT = [
    ['AGY', 'H', 'ROL', 'H', '方針を示す人と、持ち場を支え続ける人'],
    ['REF', 'H', 'AGY', 'H', '考えて整理する人と、先に動いて道を開く人'],
    ['REL', 'H', 'AUT', 'H', '歩調を合わせる人と、自分の判断で動く人'],
  ];
  function advancedSearch(state, store, viewer, mode, opt) {
    var o = opt || {};
    if (!isMember(state, viewer, o.day)) return { ok: false, error: 'member' };
    if (['similar', 'behavior', 'complement'].indexOf(mode) < 0) return { ok: false, error: 'mode' };
    var A = state.people[viewer], fa = store.people[viewer] && store.people[viewer].features;
    var pool = discoveryPool(state, store, viewer);
    var rows = pool.map(function (B) {
      var fb = store.people[B.id].features, diag = [], obs = [];
      if (mode === 'similar') fa.valuesTop.forEach(function (v) { if (fb.valuesTop.indexOf(v) >= 0) diag.push('大切にしているもの「' + V_NAME[v] + '」が共通'); });
      if (mode === 'behavior') Object.keys(S_NAME).forEach(function (a) { if (fa.bands[a] === 'H' && fb.bands[a] === 'H') diag.push('どちらも「' + S_NAME[a] + '」傾向'); });
      if (mode === 'complement') COMPLEMENT.forEach(function (c) {
        if ((fa.bands[c[0]] === c[1] && fb.bands[c[2]] === c[3]) || (fa.bands[c[2]] === c[3] && fb.bands[c[0]] === c[1])) diag.push(c[4] + 'の組み合わせ（違いを活かせる場面がありそう）');
      });
      var ov = hoursOverlap(A.hours, B.hours);
      if (ov) obs.push(ov + 'に遊べる（公開された活動時間）');
      commonLikes(state, viewer, B.id).slice(0, 2).forEach(function (l) { obs.push('共通の好み「' + l + '」'); });
      return { B: B, diag: diag, obs: obs };
    }).filter(function (r) { return r.diag.length && (!o.time || r.obs.some(function (x) { return /遊べる/.test(x); })); });
    rows.sort(function (a, b) { return (b.diag.length * 2 + b.obs.length) - (a.diag.length * 2 + a.obs.length) || (a.B.id < b.B.id ? -1 : 1); });
    var per = Math.min(20, o.perPage || 20), page = Math.max(0, o.page | 0);
    return { ok: true, total: rows.length, page: page, perPage: per,
      results: rows.slice(page * per, page * per + per).map(function (r) { return { profile: publicProfile(state, r.B.id, viewer), diagnosisReasons: r.diag, observedReasons: r.obs }; }),
      note: '理由は、公開された情報（活動時間・好み）と、双方が許可した診断の傾向を分けて表示しています。相性の良さを保証するものではありません。' };
  }
  function saveSearch(state, who, q) {
    if (!isMember(state, who)) return { state: state, ok: false, error: 'member' };
    var s = clone(state), mine = s.savedSearches.filter(function (x) { return x.who === who; });
    if (mine.length >= 5) return { state: state, ok: false, error: 'limit' };
    var item = { id: nextId(s, 'ss_'), who: who, mode: String(q.mode || ''), time: !!q.time };
    if (mine.some(function (x) { return x.mode === item.mode && x.time === item.time; })) return { state: state, ok: true, duplicate: true };
    s.savedSearches.push(item);
    return { state: s, ok: true, saved: item };
  }
  // 会員の「詳細相性 1日1件」。単品購入済み・同じ組で同じ版の解放済みは消費しない。日付は日本時間
  function memberUnlock(state, who, subject, day, version) {
    var d = day || tokyoDay(), v = version || 'v1';
    if (!isMember(state, who, d)) return { state: state, ok: false, error: 'member' };
    var c = freeCompat(state, who, subject);
    if (!c.ok) return { state: state, ok: false, error: c.error };
    if (!c.consent) return { state: state, ok: false, error: 'consent' };
    if (purchaseOf(state, who, subject, 'paid')) return { state: state, ok: true, owned: true, consumed: false };
    if (state.memberUnlocks.some(function (u) { return u.who === who && u.subject === subject && u.version === v; })) return { state: state, ok: true, already: true, consumed: false };
    if (state.memberUnlocks.some(function (u) { return u.who === who && u.day === d; })) return { state: state, ok: false, error: 'daily_limit' };
    var s = clone(state);
    s.memberUnlocks.push({ who: who, subject: subject, day: d, version: v });
    return { state: s, ok: true, consumed: true };
  }
  function canReadResonance(state, who, subject) {
    return !!purchaseOf(state, who, subject, 'paid') || (isMember(state, who) && state.memberUnlocks.some(function (u) { return u.who === who && u.subject === subject; }));
  }

  // ---------- 安全：ブロック・ミュート・通報・招待の受け付け ----------
  // ページの通報（12/23）：公開ページ・アプリの共通の窓口。最初の4つは X のリンクとなりすまし
  var PAGE_REPORT_REASONS = { x_unauthorized: '私のXが無断で掲載されている', impersonate: '別の人になりすましている', x_wrong: 'リンク先が違う・古い', harass: '嫌がらせ・攻撃的な言動', spam: '宣伝・勧誘・スパム', minor: '未成年の可能性', repost: '情報の転載・晒し', other: 'その他' };
  var REPORT_REASONS = { harass: '嫌がらせ・攻撃的な言動', spam: '宣伝・勧誘・スパム', impersonate: 'なりすまし', minor: '未成年の可能性', repost: '情報の転載・晒し', other: 'その他' };
  function block(state, by, target) {
    if (!state.people[by] || !state.people[target] || by === target) return { state: state, ok: false, error: 'not_found' };
    if (state.blocks.some(function (b) { return b.by === by && b.target === target; })) return { state: state, ok: true, duplicate: true };
    var s = clone(state);
    s.blocks.push({ by: by, target: target });
    // 限定情報の許可は止める（ブロックを外しても自動では戻さない）
    s.grants = s.grants.filter(function (g) { return !((g.owner === by && g.viewer === target) || (g.owner === target && g.viewer === by)); });
    return { state: s, ok: true };
  }
  function unblock(state, by, target) {
    var s = clone(state);
    s.blocks = s.blocks.filter(function (b) { return !(b.by === by && b.target === target); });
    return { state: s, ok: true };
  }
  function mute(state, by, target, on) {
    var s = clone(state);
    s.mutes = s.mutes.filter(function (m) { return !(m.by === by && m.target === target); });
    if (on !== false) s.mutes.push({ by: by, target: target });
    return { state: s, ok: true };
  }
  function isMuted(state, by, target) { return (state.mutes || []).some(function (m) { return m.by === by && m.target === target; }); }
  function reportAbuse(state, by, target, reason, note, opId) {
    if (!state.people[by] || !state.people[target] || by === target) return { state: state, ok: false, error: 'not_found' };
    if (!has(REPORT_REASONS, reason)) return { state: state, ok: false, error: 'reason' };
    var s = clone(state);
    if (seenOp(s, opId)) return { state: state, ok: true, duplicate: true };
    var r = { id: nextId(s, 'rep_'), by: by, target: target, reason: reason, note: cleanStr(note, 200), status: 'open' };
    s.abuseReports.push(r);
    return { state: s, ok: true, report: { id: r.id, status: r.status } };
  }
  // 通報された本人に見せる情報（通報者は出さない）
  function reportsAbout(state, target) {
    return state.abuseReports.filter(function (r) { return r.target === target && r.status === 'hidden'; }).map(function (r) { return { status: r.status }; });
  }
  // 運営の簡易画面（デモ）：注意・非表示（公開を止める）・対応不要
  function adminAction(state, reportId, action) {
    if (['warn', 'hide', 'dismiss'].indexOf(action) < 0) return { state: state, ok: false, error: 'action' };
    var s = clone(state), r = s.abuseReports.filter(function (x) { return x.id === reportId; })[0];
    if (!r) return { state: state, ok: false, error: 'not_found' };
    r.status = action === 'hide' ? 'hidden' : action === 'warn' ? 'warned' : 'dismissed';
    if (action === 'hide') s.people[r.target].suspended = true;
    return { state: s, ok: true, report: r };
  }
  function setInviteOff(state, who, off) { var s = clone(state); s.inviteOff[who] = !!off; return { state: s, ok: true }; }

  // ---------- 証（あかし）と称号 ----------
  var BADGES = [
    { id: 'element', name: '元素の証', how: '元素診断を完了する' },
    { id: 'abyss', name: '深淵の証', how: '邪眼診断を完了する（公開は本人が選んだ時だけ）', privateByDefault: true },
    { id: 'inquiry', name: '探究の証', how: '自己解析を読む' },
    { id: 'awaken', name: '覚醒の証', how: '完全解析を読む' },
    { id: 'dawn', name: '黎明の証', how: '初期の期間に参加する（実際の参加者のみ）' },
    { id: 'creation', name: '創造の証', how: '公開ページを作る' },
    { id: 'resonance', name: '共鳴の証', how: '相性の機能を使う（相手の情報は出さない）' },
    { id: 'eternal', name: '悠久の証', how: '続けて利用する（条件は仮）' },
  ];
  var TITLES = [
    { n: 3, name: '星の旅人' }, { n: 5, name: '星々の蒐集者' }, { n: 10, name: '星辰の探究者', unreachable: true }, { n: 15, name: '天穹の継承者', unreachable: true },
  ];
  function badgeIds() { return BADGES.map(function (b) { return b.id; }); }
  // 同じ証は1回だけ（反復・重複購入で増えない）
  function awardBadge(state, who, id) {
    if (!state.people[who] || badgeIds().indexOf(id) < 0) return { state: state, ok: false, error: 'not_found' };
    if (state.badges.some(function (b) { return b.who === who && b.id === id; })) return { state: state, ok: true, duplicate: true };
    var s = clone(state);
    s.badges.push({ who: who, id: id, seq: (s.seq = (s.seq | 0) + 1) });
    return { state: s, ok: true, awarded: id };
  }
  function badgesOf(state, who) { return state.badges.filter(function (b) { return b.who === who; }).map(function (b) { return b.id; }); }
  function titleOf(state, who) {
    var n = badgesOf(state, who).length, t = null;
    TITLES.forEach(function (x) { if (!x.unreachable && n >= x.n) t = x.name; });
    return t;
  }
  // 公開する証は本人が選んだ最大3つ（深淵の証も、選んだ時だけ公開）
  function setBadgeDisplay(state, who, ids) {
    var own = badgesOf(state, who);
    var pick = (Array.isArray(ids) ? ids : []).filter(function (x, i, a) { return own.indexOf(x) >= 0 && a.indexOf(x) === i; }).slice(0, 3);
    var s = clone(state);
    s.badgeDisplay[who] = pick;
    return { state: s, ok: true, display: pick };
  }

  // ---------- 装飾（直接購入の見本・会員限定・記念抽選） ----------
  var COSMETICS = [
    { id: 'frame-silver', kind: 'frame', name: '白銀の細枠', priceJPY: 300 },
    { id: 'frame-constellation', kind: 'frame', name: '星座の枠', priceJPY: 600 },
    { id: 'emblem-moon', kind: 'emblem', name: '月影の紋', priceJPY: 300 },
    { id: 'bg-nightlake', kind: 'bg', name: '夜の湖の背景', priceJPY: 800 },
    { id: 'theme-dawn', kind: 'theme', name: '薄明のテーマ', priceJPY: 1500 },
    { id: 'theme-member', kind: 'theme', name: '星図のテーマ（会員）', member: true },
    { id: 'frame-stardust', kind: 'frame', name: '星屑の枠（記念）', draw: true },
    { id: 'emblem-comet', kind: 'emblem', name: '彗星の紋（記念）', draw: true },
    { id: 'bg-aurora', kind: 'bg', name: '極光の背景（記念）', draw: true },
    { id: 'theme-meteor', kind: 'theme', name: '流星のテーマ（記念）', draw: true },
  ];
  function cosmetic(id) { return COSMETICS.filter(function (c) { return c.id === id; })[0] || null; }
  function ownsCosmetic(state, who, id) { return state.cosmetics.some(function (c) { return c.who === who && c.id === id; }); }
  function buyCosmetic(state, who, id, opId) {
    var c = cosmetic(id);
    if (!c || !c.priceJPY) return { state: state, ok: false, error: 'not_for_sale' };
    if (ownsCosmetic(state, who, id)) return { state: state, ok: false, error: 'owned' };
    var s = clone(state);
    if (seenOp(s, opId)) return { state: state, ok: true, duplicate: true };
    s.cosmeticOrders.push({ id: nextId(s, 'cos_'), who: who, item: id, amountJPY: c.priceJPY, status: 'paid', mock: true });
    s.cosmetics.push({ who: who, id: id, via: 'purchase' });
    return { state: s, ok: true };
  }
  // 会員限定は購読中だけ使える（解約後は使えなくなる。所有の記録は残し、再加入で戻る）
  function canUseCosmetic(state, who, id) {
    var c = cosmetic(id);
    if (!c) return false;
    if (c.member) return isMember(state, who);
    return ownsCosmetic(state, who, id);
  }
  function equip(state, who, id) {
    var c = cosmetic(id);
    if (!c || !canUseCosmetic(state, who, id)) return { state: state, ok: false, error: 'not_owned' };
    var s = clone(state);
    s.equipped[who] = Object.assign({}, s.equipped[who] || {});
    s.equipped[who][c.kind] = id;
    return { state: s, ok: true };
  }
  function unequip(state, who, kind) { var s = clone(state); if (s.equipped[who]) delete s.equipped[who][kind]; return { state: s, ok: true }; }

  // 記念抽選「星の祈り」：無料・1つの催しにつき1回。売買・換金・有料の回数追加なし。確率は表示どおり。
  // 重複したら「星の欠片」1つ（非金銭）。欠片3つで記念装飾を1つ選んで交換できる
  var DRAW = {
    event: 'dawn-2026', name: '星の祈り（黎明の記念）', perAccount: 1,
    pool: [{ id: 'frame-stardust', rate: 40 }, { id: 'emblem-comet', rate: 30 }, { id: 'bg-aurora', rate: 20 }, { id: 'theme-meteor', rate: 10 }],
    exchangeShards: 3,
  };
  function drawsLeft(state, who) { return Math.max(0, DRAW.perAccount - state.draws.filter(function (d) { return d.who === who && d.event === DRAW.event; }).length); }
  function pray(state, who, roll) {
    if (!state.people[who]) return { state: state, ok: false, error: 'not_found' };
    if (drawsLeft(state, who) < 1) return { state: state, ok: false, error: 'used' };
    var r = typeof roll === 'number' ? roll : Math.random() * 100, acc = 0, got = DRAW.pool[DRAW.pool.length - 1].id;
    for (var i = 0; i < DRAW.pool.length; i++) { acc += DRAW.pool[i].rate; if (r < acc) { got = DRAW.pool[i].id; break; } }
    var s = clone(state), dup = ownsCosmetic(s, who, got);
    s.draws.push({ who: who, event: DRAW.event, item: got, duplicate: dup });
    if (dup) s.shards[who] = (s.shards[who] | 0) + 1;
    else s.cosmetics.push({ who: who, id: got, via: 'draw' });
    return { state: s, ok: true, item: got, duplicate: dup, shards: s.shards[who] | 0 };
  }
  function exchangeShards(state, who, id) {
    var c = cosmetic(id);
    if (!c || !c.draw) return { state: state, ok: false, error: 'not_found' };
    if ((state.shards[who] | 0) < DRAW.exchangeShards) return { state: state, ok: false, error: 'shards' };
    if (ownsCosmetic(state, who, id)) return { state: state, ok: false, error: 'owned' };
    var s = clone(state);
    s.shards[who] -= DRAW.exchangeShards;
    s.cosmetics.push({ who: who, id: id, via: 'exchange' });
    return { state: s, ok: true };
  }



  // =====================================================================
  // 第1段階：個人ページ（自由なブロック・見た目のプリセット・画像の置き場）
  //   ・複雑なページビルダーは作らない。限られたブロックとテーマの組み合わせだけ。
  //   ・ブロックは文字と「素材 ID（media）」だけを持つ。画像は素材として1回だけ保存し、容量の上限は既存の 950KB の枠の中。
  //   ・動画は外部リンクだけ（埋め込み・外部読み込みはしない）。リンクは https だけ。
  // =====================================================================
  var DESIGN_OPTIONS = {
    theme: { night: '夜紺', silver: '白銀', element: '元素カラー' },   // 2026-12-11：3 種類に集約（夜紺が標準）
    font: { mincho: '明朝', gothic: 'ゴシック', display: '欧文セリフ' },
    align: { center: '中央', left: '左' },
    frame: { line: '細線', ornament: '飾り枠', none: 'なし' },
    heading: { line: '線', en: '英字の副題', plain: 'シンプル' },
    cover: { card: '旅人カード', portrait: 'プロフィール画像', banner: '好きな画像' },
  };
  var DEFAULT_DESIGN = { theme: 'night', font: 'mincho', align: 'center', frame: 'line', heading: 'line', cover: 'card' };
  // 以前のテーマ（淡色・夢幻・旅情）は明るいテーマなので白銀として表示する。元の値は legacyTheme に残す（データは消さない）
  var LEGACY_THEME = { pastel: 'silver', dream: 'silver', journey: 'silver' };
  // 書体・見出し・枠・文字の配置は、通常の編集画面から外した（値は互換のため残すが、表示はテーマの決まりで自動）
  var DESIGN_EDIT_KEYS = ['theme', 'cover'];
  function cleanDesign(d) {
    var out = {}, x = d && typeof d === 'object' ? d : {};
    var legacy = LEGACY_THEME[x.theme] ? x.theme : (LEGACY_THEME[x.legacyTheme] ? x.legacyTheme : '');
    Object.keys(DEFAULT_DESIGN).forEach(function (k) { out[k] = DESIGN_OPTIONS[k][x[k]] ? x[k] : DEFAULT_DESIGN[k]; });
    if (LEGACY_THEME[x.theme]) out.theme = LEGACY_THEME[x.theme];
    if (legacy) out.legacyTheme = legacy;
    return out;
  }
  // ---------- ページのテーマ（夜紺・白銀・元素カラー × 7 = 9 配色） ----------
  //   元素カラーは「旅人カードのテーマ元素」に連動する（診断の元素・好きな元素とは別）。カードの画像は変えない
  var EL_KEYS = ['anemo', 'geo', 'electro', 'dendro', 'hydro', 'pyro', 'cryo'];
  // 暗い背景用（dark）と明るい背景用（light）を分ける。白銀に暗い背景用の淡い色をそのまま使わない
  var ELEMENT_THEME = {
    anemo: { ja: '風', tone: '翡翠・青緑', dark: '#a8d5c4', light: '#23705f' },
    geo: { ja: '岩', tone: '琥珀・黄土', dark: '#dcc08a', light: '#7a5a1c' },
    electro: { ja: '雷', tone: '藤・紫水晶', dark: '#bea9ea', light: '#6447a8' },
    dendro: { ja: '草', tone: '若葉・セージ', dark: '#bfd498', light: '#4b6f1f' },
    hydro: { ja: '水', tone: '蒼・サファイア', dark: '#9cbcea', light: '#2c5aa6' },
    pyro: { ja: '炎', tone: '深紅・珊瑚', dark: '#e3a397', light: '#a8402f' },
    cryo: { ja: '氷', tone: '氷青・銀青', dark: '#b9dfed', light: '#21708c' },
  };
  function hexRgb(h) { var m = /^#?([0-9a-f]{6})$/i.exec(String(h || '')); if (!m) return null; var n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function rgbHex(c) { return '#' + c.map(function (v) { return ('0' + Math.round(Math.max(0, Math.min(255, v))).toString(16)).slice(-2); }).join(''); }
  function mixHex(a, b, t) { var x = hexRgb(a), y = hexRgb(b); if (!x || !y) return a; return rgbHex(x.map(function (v, i) { return v * t + y[i] * (1 - t); })); }   // a を t の割合で混ぜる
  function rgba(h, al) { var c = hexRgb(h) || [214, 224, 232]; return 'rgba(' + c.join(',') + ',' + al + ')'; }
  function luminance(h) { var c = hexRgb(h); if (!c) return 0; var f = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; }
  function contrast(a, b) { var x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  // 9 配色の変数。画面のすべての部品（背景・見出し・本文・補足・枠・線・入力・ボタン・下のメニュー・シート）がここから色を取る
  //   指示書 v3.0 の参考色（背景・カード・アクセント）を基に、線・補足文字は明るさの差を計算して決める（枠・選択 3:1 以上、文字 4.5:1 以上）
  //   元素の色はアクセント（選択中・主ボタン・見出し・アイコン）だけに使い、地と本文は強く染めない
  var PALETTES = {};
  function toContrast(c, toward, bg, min) { var t = 1, x = c; while (contrast(x, bg) < min && t > 0) { t -= 0.04; x = mixHex(c, toward, t); } return x; }
  function darkPalette(bg, card, ac, el) {
    var ink = '#f0f5fa', up = mixHex(ink, card, 0.1);
    var P = { light: false, bg: bg, bg2: mixHex(card, bg, 0.35), surface: card, surface2: mixHex(ink, card, 0.05), surface3: up,
      line: mixHex(ink, card, 0.17), line2: mixHex(ink, card, 0.25), line3: toContrast(mixHex(ink, card, 0.36), ink, up, 3.1),
      silver: ac, text: ink, sub: '#bdcbd6', faint: toContrast('#8f9fab', ink, up, 4.8), gold: '#efd098', on: '#101821', panel: rgba(card, 0.62), icon: el ? ac : '#bdcbd6', ok: '#86d0a6', heart: '#ffaec3' };
    if (el) P.el = el;
    return P;
  }
  PALETTES.night = darkPalette('#0a1018', '#15212d', '#d9e5f0');
  PALETTES.silver = { light: true, bg: '#eff3f7', bg2: '#f6f8fa', surface: '#ffffff', surface2: '#f5f7f9', surface3: '#e6ebef', line: '#cfd8df', line2: '#a9b9c5', line3: '#738594',
    silver: '#15545a', text: '#102536', sub: '#455968', faint: '#52626e', gold: '#785000', on: '#ffffff', panel: 'rgba(255,255,255,.78)', icon: '#15545a', ok: '#226b47', heart: '#a93659' };
  [['anemo', '#0c171b', '#18262e', '#a9dfcb'], ['geo', '#181510', '#2b261d', '#e8cb91'], ['electro', '#130f1e', '#241e35', '#c7aff5'], ['dendro', '#101810', '#202d22', '#bbd99b'],
    ['hydro', '#0c1420', '#172639', '#9bc5f8'], ['pyro', '#190f13', '#291d24', '#f2a295'], ['cryo', '#0c171d', '#182b36', '#b9e3f2']].forEach(function (x) { PALETTES['element-' + x[0]] = darkPalette(x[1], x[2], x[3], x[0]); });
  function cardElementOf(p) { var k = p && p.cardElement; if (ELEMENT_THEME[k]) return k; k = p && (p.elementKey || ELEMENT_KEYS[p.element]); return ELEMENT_THEME[k] ? k : 'anemo'; }
  function pageTheme(p, override) {
    var th = override || (p && p.design && p.design.theme) || 'night';
    if (LEGACY_THEME[th]) th = LEGACY_THEME[th];
    if (!DESIGN_OPTIONS.theme[th]) th = 'night';
    var el = cardElementOf(p), key = th === 'element' ? 'element-' + el : th;
    return { theme: th, el: el, key: key, light: !!PALETTES[key].light, palette: PALETTES[key], elementName: ELEMENT_THEME[el].ja };
  }
  // 私の記録（/mypage）へ渡すテーマの色。seien-core を読まないページでも、同じ配色で描けるようにする
  function themeVars(p, override) {
    var t = pageTheme(p, override), v = {};
    Object.keys(t.palette).forEach(function (k) { if (k !== 'light' && k !== 'el') v[k] = t.palette[k]; });
    return { key: t.key, light: t.light, v: v };
  }
  // 明るい配色では、元素の色を濃い方に置き換える（自由な色は墨色と混ぜて濃くする）
  //   elKey を渡すのは、色が元素の表から来た時だけ（その元素の濃い色に置き換える）。自由な色は、白に対して 3:1 になるまで墨色と混ぜる
  function accentFor(color, elKey, light) {
    if (!light) return color;
    if (ELEMENT_THEME[elKey]) return ELEMENT_THEME[elKey].light;
    if (!hexRgb(color)) return PALETTES.silver.icon;
    var c = color, t = 0.85;
    while (contrast(c, '#ffffff') < 3 && t > 0.2) { c = mixHex(color, '#1b232a', t); t -= 0.1; }
    return c;
  }
  // 第15回：追加テーマ（買い切り・仮価格。Preview の模擬購入だけ）。夜紺・白銀・淡色・元素の色は無料のまま
  //   2026-12-11：リリースでは有料テーマを出さない（仕組みだけ残す。将来、季節・記念・有料のテーマを完成したデザイン単位で足す）。
  //   以前の模擬購入の記録（themePurchases）は消さない
  var PREMIUM_THEMES = {};
  function themeOwned(state, id, theme) {
    if (!PREMIUM_THEMES[theme]) return true;
    return (state.themePurchases || []).some(function (x) { return x.buyer === id && x.theme === theme && x.status === 'paid'; });
  }
  function themeStart(state, actor, theme, opId) {
    if (!state.people[actor]) return { state: state, ok: false, error: 'login' };
    if (!PREMIUM_THEMES[theme]) return { state: state, ok: false, error: 'design' };
    if (themeOwned(state, actor, theme)) return { state: state, ok: true, already: true };
    var list = state.themePurchases || [];
    var pend = list.filter(function (x) { return x.buyer === actor && x.theme === theme && x.status === 'pending'; })[0];
    if (pend) return { state: state, ok: true, pending: true, purchase: pend };
    var s = clone(state);
    if (seenOp(s, opId)) return { state: state, ok: true, duplicate: true };
    var p = { id: nextId(s, 'th_'), product: 'theme_' + theme, buyer: actor, theme: theme, status: 'pending', amountJPY: PREMIUM_THEMES[theme].priceJPY };
    s.themePurchases = list.concat([p]);
    return { state: s, ok: true, purchase: p };
  }
  function themeConfirm(state, purchaseId, eventId, amountJPY) {
    var s = clone(state); s.processedEvents = s.processedEvents || [];
    if (eventId && s.processedEvents.indexOf(eventId) >= 0) return { state: state, ok: true, duplicate: true };
    var p = (s.themePurchases || []).filter(function (x) { return x.id === purchaseId; })[0];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    if (amountJPY !== p.amountJPY) return { state: state, ok: false, error: 'amount_mismatch' };
    if (eventId) s.processedEvents.push(eventId);
    if (p.status === 'paid') return { state: s, ok: true, duplicate: true, purchase: p };
    p.status = 'paid';
    return { state: s, ok: true, purchase: p };
  }
  function setDesign(state, actor, id, patch) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    var x = patch || {};
    if (x.theme && !themeOwned(state, id, x.theme)) return { state: state, ok: false, error: 'theme_locked' };
    Object.keys(x).forEach(function (k) { if (DESIGN_OPTIONS[k] && !DESIGN_OPTIONS[k][x[k]]) x = null; });
    if (!x) return { state: state, ok: false, error: 'design' };
    p.design = cleanDesign(Object.assign({}, p.design, x));
    if ((p.design.cover === 'portrait' && !p.avatar) || (p.design.cover === 'banner' && !p.banner)) { /* 画像が無い間は旅人カードを表紙に出す（表示側で判断） */ }
    if (p.published) p.publicVersion += 1;
    return { state: s, ok: true, design: p.design };
  }

  // ---------- 素材（画像） ----------
  var MEDIA_LIMITS = { imageKB: 150, avatarKB: 100, bannerKB: 200, totalKB: 750, count: 10, publicImages: 11, imageWorks: 3, links: 8 };   // 第12回：公開ページの画像は合計11枚まで（プロフィール1・カバー1・ギャラリー6・画像付きリンク3）   // 合計＝950KB − 公開用カード 200KB
  function mediaBytes(p) {
    var n = 0;
    Object.keys(p.media || {}).forEach(function (k) { var b = dataUriBytes(p.media[k].src); if (b > 0) n += b; });
    (p.gallery || []).forEach(function (g) { var b = dataUriBytes(g.src); if (b > 0) n += b; });
    return n;
  }
  // 公開ページに出る画像の枚数（同じ素材を使い回した分は1枚と数える）
  function imageCount(p) { return Object.keys((p && p.media) || {}).length + ((p && p.gallery) || []).length; }
  function mediaSrc(p, mid) { return mid && p.media && p.media[mid] ? p.media[mid].src : ''; }
  function addMedia(state, actor, id, src, kind) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    var max = kind === 'avatar' ? MEDIA_LIMITS.avatarKB : kind === 'banner' ? MEDIA_LIMITS.bannerKB : MEDIA_LIMITS.imageKB;
    if (!okImage(src, max)) return { state: state, ok: false, error: 'image' };
    if (Object.keys(p.media).length >= MEDIA_LIMITS.count || imageCount(p) >= MEDIA_LIMITS.publicImages) return { state: state, ok: false, error: 'image_count' };
    var b = dataUriBytes(src);
    if (b > 0 && mediaBytes(p) + b > MEDIA_LIMITS.totalKB * 1024) return { state: state, ok: false, error: 'storage' };
    var mid; do { mid = nextId(s, 'm'); } while (p.media[mid]);
    p.media[mid] = { src: src };
    if (kind === 'avatar') p.avatar = mid;
    if (kind === 'banner') p.banner = mid;
    return { state: s, ok: true, media: mid };
  }
  // どのブロックからも使われていない素材を消す（表紙・プロフィール画像は残す）
  function cleanUrl(v) { var u = cleanStr(v, 200); return /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; }
  function pruneMedia(p) {
    var used = {}; used[p.avatar] = 1; used[p.banner] = 1;
    (p.works || []).forEach(function (w) { if (w && w.media) used[w.media] = 1; });
    JSON.stringify(p.custom || {}).replace(/"media":"(m\d+)"/g, function (_, m) { used[m] = 1; return _; });
    Object.keys(p.media || {}).forEach(function (k) { if (!used[k]) delete p.media[k]; });
  }

  // ---------- ブロック ----------
  var BLOCK_TYPES = {
    text: '文章', heading: '見出し', image: '画像', gallery: '複数の画像', links: 'リンク', video: '動画リンク',
    divider: '区切り線', tags: 'タグ', list: '項目と説明', oshi: '推し紹介', commission: '依頼の受付',
  };
  var TEMPLATES = {
    oshi: { type: 'oshi', ja: '推し紹介', data: { title: '推し紹介', items: [{ name: '', from: '', note: '' }] } },
    policy: { type: 'list', ja: 'ほかのお願い', data: { title: 'ほかのお願い', items: [{ k: '同担', v: '' }, { k: '布教', v: '' }, { k: 'お願い', v: '' }] } },   // 交流の可否は標準セクション「交流について」で選ぶ
    fandoms: { type: 'tags', ja: 'ほかに好きなジャンル', data: { title: 'ほかに好きなジャンル', tags: [] } },
    dislikes: { type: 'text', ja: '苦手なこと', data: { title: '苦手なこと', body: '' } },
    party: { type: 'list', ja: 'よく使う編成', data: { title: 'よく使う編成', items: [{ k: '', v: '' }] } },
    clips: { type: 'video', ja: 'プレイ動画', data: { title: 'プレイ動画', items: [{ label: '', url: '' }] } },
    works: { type: 'gallery', ja: '作品', data: { title: '作品', layout: 'mosaic', items: [] } },
    commission: { type: 'commission', ja: '依頼の受付', data: { title: 'ご依頼について', status: 'closed', menu: [], note: '', links: [] } },
    pricing: { type: 'list', ja: '料金の目安', data: { title: '料金の目安', items: [{ k: '', v: '' }] } },
    favorite: { type: 'text', ja: 'いちばん好きな瞬間', data: { title: 'いちばん好きな瞬間', body: '' } },
    memory: { type: 'gallery', ja: '私の旅の記憶', data: { title: '私の旅の記憶', layout: 'wide', body: '', items: [] } },   // 第9回：文章と写真を交互に
  };
  // はじめ方（初期テンプレート）：見た目と、並べるブロック。必須の項目は増やさない（空のブロックは公開ページに出さない）
  var STARTERS = {
    game: { ja: 'ゲームを楽しむ人', design: { theme: 'night', font: 'gothic', align: 'left', frame: 'line', heading: 'en', cover: 'card' }, sections: ['about', 'likes', 'journey', 'party', 'battle', 'welcome', 'eti'], templates: ['clips'] },   // 私について→私の旅（ゲーム情報・編成・戦闘スタイル）→交流→私の世界→私らしさ
    oshi: { ja: '推し活をする人', design: { theme: 'silver', font: 'gothic', align: 'center', frame: 'ornament', heading: 'plain', cover: 'portrait' }, sections: ['about', 'welcome', 'likes'], templates: ['oshi', 'fandoms', 'dislikes'] },
    creator: { ja: '作品をつくる人', design: { theme: 'silver', font: 'display', align: 'left', frame: 'none', heading: 'en', cover: 'banner' }, sections: ['about', 'welcome', 'links'], templates: ['works', 'commission', 'pricing', 'clips'] },
  };
  var BLOCK_LIMITS = { blocks: 24, text: 800, title: 30, items: 10 };
  var VIDEO_HOSTS = { 'youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'x.com': 'X', 'twitter.com': 'X', 'tiktok.com': 'TikTok', 'nicovideo.jp': 'ニコニコ', 'nico.ms': 'ニコニコ', 'twitch.tv': 'Twitch', 'bilibili.com': 'bilibili', 'instagram.com': 'Instagram', 'vimeo.com': 'Vimeo' };
  function cleanUrl(u) {
    var v = String(u == null ? '' : u).trim().slice(0, 200);
    return /^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?::\d+)?(\/[^\s"'<>\\]*)?$/.test(v) ? v : '';
  }
  function urlHost(u) { var m = /^https:\/\/([^\/:]+)/.exec(u || ''); return m ? m[1].replace(/^www\./, '').replace(/^m\./, '') : ''; }
  function videoPlatform(u) { var h = urlHost(u); var k = Object.keys(VIDEO_HOSTS).filter(function (d) { return h === d || h.slice(-d.length - 1) === '.' + d; })[0]; return k ? VIDEO_HOSTS[k] : ''; }
  function multiline(v, n) { return String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, n); }
  function arr(v, n) { return (Array.isArray(v) ? v : []).slice(0, n); }
  function mediaRef(p, m) { return typeof m === 'string' && p.media && p.media[m] ? m : ''; }
  function cleanBlock(p, type, d) {
    var x = d || {}, t = cleanStr(x.title, BLOCK_LIMITS.title);
    switch (type) {
      case 'text': return { type: type, title: t, body: multiline(x.body, BLOCK_LIMITS.text) };
      case 'heading': return { type: type, text: cleanStr(x.text, 30), sub: cleanStr(x.sub, 40) };
      case 'image': return { type: type, media: mediaRef(p, x.media), caption: cleanStr(x.caption, 40), size: { wide: 1, half: 1, round: 1 }[x.size] ? x.size : 'wide' };
      case 'gallery': return { type: type, title: t, body: cleanStr(x.body, 200), layout: { grid: 1, row: 1, mosaic: 1, wide: 1, pair: 1, trio: 1 }[x.layout] ? x.layout : 'grid', items: arr(x.items, ILLUST_MAX).map(function (it) { return { media: mediaRef(p, it && it.media), caption: cleanStr(it && it.caption, 30) }; }).filter(function (it) { return it.media; }), cover: Math.max(0, x.cover | 0) };   // 第37回：公開面は代表写真1枚（cover）。既存の写真は残す
      case 'links': return { type: type, title: t, style: x.style === 'buttons' ? 'buttons' : 'list', items: arr(x.items, 8).map(function (it) { return { label: cleanStr(it && it.label, 30), url: cleanUrl(it && it.url) }; }).filter(function (it) { return it.label && it.url; }) };
      case 'video': return { type: type, title: t, items: arr(x.items, 4).map(function (it) { var u = cleanUrl(it && it.url); return { label: cleanStr(it && it.label, 40), url: u, platform: videoPlatform(u) || 'リンク' }; }).filter(function (it) { return it.url; }) };
      case 'divider': return { type: type, style: { line: 1, star: 1, space: 1 }[x.style] ? x.style : 'star' };
      case 'tags': return { type: type, title: t, tags: arr(x.tags, 16).map(function (v) { return cleanStr(v, 20); }).filter(function (v, i, a) { return v && a.indexOf(v) === i; }) };
      case 'list': return { type: type, title: t, items: arr(x.items, BLOCK_LIMITS.items).map(function (it) { return { k: cleanStr(it && it.k, 20), v: cleanStr(it && it.v, 80) }; }).filter(function (it) { return it.k || it.v; }) };
      case 'oshi': return { type: type, title: t, items: arr(x.items, 6).map(function (it) { return { name: cleanStr(it && it.name, 20), from: cleanStr(it && it.from, 30), note: cleanStr(it && it.note, 80), media: mediaRef(p, it && it.media) }; }).filter(function (it) { return it.name; }) };
      case 'commission': return { type: type, title: t, status: { open: 1, closed: 1, soon: 1 }[x.status] ? x.status : 'closed', menu: arr(x.menu, 6).map(function (it) { return { name: cleanStr(it && it.name, 20), price: cleanStr(it && it.price, 20), note: cleanStr(it && it.note, 60) }; }).filter(function (it) { return it.name; }), note: multiline(x.note, 300), links: arr(x.links, 3).map(function (it) { return { label: cleanStr(it && it.label, 30), url: cleanUrl(it && it.url) }; }).filter(function (it) { return it.label && it.url; }) };
    }
    return null;
  }
  // 公開側：素材 ID を画像に置き換える（素材そのものの一覧は出さない）
  function resolveBlock(p, b) {
    var x = clone(b);
    if (x.media !== undefined) x.src = mediaSrc(p, x.media);
    ['items'].forEach(function (k) { (x[k] || []).forEach(function (it) { if (it && it.media !== undefined) it.src = mediaSrc(p, it.media); }); });
    return x;
  }
  // 空のブロックは公開ページに出さない（書きたい人だけが書けばよい）
  function blockIsEmpty(b) {
    if (!b) return true;
    switch (b.type) {
      case 'text': return !b.body; case 'heading': return !b.text; case 'image': return !b.media;
      case 'divider': return false; case 'tags': return !b.tags.length; case 'commission': return false;
      default: return !(b.items && b.items.length);
    }
  }
  // イラスト・画像（ギャラリー＋「画像」「複数の画像」のブロック）は、ページ全体で3枚まで（別の場所に足しても増やせない）
  var ILLUST_MAX = 3;
  function blockIllustrations(p) {
    var n = 0;
    Object.keys(p.custom || {}).forEach(function (cid) {
      var b = p.custom[cid];
      if (!b) return;
      if (b.type === 'image' && b.media) n++;
      if (b.type === 'gallery') n += (b.items || []).filter(function (it) { return it && it.media; }).length;
    });
    return n;
  }
  function illustrations(p) { return (p.gallery || []).length + blockIllustrations(p); }
  function addBlock(state, actor, id, kind, after) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    var tpl = TEMPLATES[kind], type = tpl ? tpl.type : kind;
    if (!BLOCK_TYPES[type]) return { state: state, ok: false, error: 'kind' };
    if (Object.keys(p.custom).length >= BLOCK_LIMITS.blocks) return { state: state, ok: false, error: 'block_count' };
    var cid; do { cid = nextId(s, 'c'); } while (p.custom[cid] || BLOCK_IDS.indexOf(cid) >= 0);
    var b = cleanBlock(p, type, tpl ? tpl.data : {});
    if (tpl) { b.template = kind; if (tpl.data.items) b.items = clone(tpl.data.items); }   // 下書きの行（空欄）も残す。空のままなら公開側には出ない
    p.custom[cid] = b;
    var at = typeof after === 'number' && after >= -1 && after < p.blocks.length ? after + 1 : p.blocks.length;
    p.blocks.splice(at, 0, { id: cid, show: true });
    if (p.published) p.publicVersion += 1;
    return { state: s, ok: true, block: cid };
  }
  function updateBlock(state, actor, id, cid, data) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p || !p.custom[cid]) return { state: state, ok: false, error: 'not_found' };
    var cur = p.custom[cid], b = cleanBlock(p, cur.type, Object.assign({}, cur, data || {}));
    if (cur.template) b.template = cur.template;
    var before = illustrations(p);
    p.custom[cid] = b;
    var after = illustrations(p);
    if (after > ILLUST_MAX && after > before) return { state: state, ok: false, error: 'illust_count' };
    pruneMedia(p);
    if (p.published) p.publicVersion += 1;
    return { state: s, ok: true, block: b };
  }
  function removeBlock(state, actor, id, cid) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p || !p.custom[cid]) return { state: state, ok: false, error: 'not_found' };
    delete p.custom[cid];
    p.blocks = p.blocks.filter(function (b) { return b.id !== cid; });
    pruneMedia(p);
    if (p.published) p.publicVersion += 1;
    return { state: s, ok: true };
  }
  // はじめ方を当てはめる：見た目と並び。既にあるブロックは消さず、足りないものだけ足す
  function applyStarter(state, actor, id, key) {
    var st = STARTERS[key];
    if (!st) return { state: state, ok: false, error: 'kind' };
    // 第29回：はじめ方は「項目の並び」だけを当てはめる（テーマはテーマ選択の一か所で決める。重複させない）
    var r = setDesign(state, actor, id, { cover: st.design.cover });
    if (!r.ok) return r;
    var s = r.state, p = s.people[id];
    st.templates.forEach(function (t) {
      if (!Object.keys(p.custom).some(function (c) { return p.custom[c].template === t; })) { var x = addBlock(s, actor, id, t); if (x.ok) { s = x.state; p = s.people[id]; } }
    });
    s = clone(s); p = s.people[id];
    var order = st.sections.concat(Object.keys(p.custom).filter(function (c) { return st.templates.indexOf(p.custom[c].template) >= 0; }));
    var rest = p.blocks.filter(function (b) { return order.indexOf(b.id) < 0; }).map(function (b) { return { id: b.id, show: b.show && !!p.custom[b.id] }; });
    p.blocks = order.map(function (bid) { return { id: bid, show: true }; }).concat(rest);
    return { state: s, ok: true };
  }

  // ---------- 傾向の指標（ETI・両極5段階）：本人が許可した項目だけ ----------
  var PARAM_KEYS = ['E', 'O', 'C', 'A', 'LEAD', 'THINK', 'OWN'];
  // 左右どちらも長所として書く（js/seien-eti.js の PARAMS と同じ言葉。tests で一致を確かめる）
  var PARAM_DEF = {
    E: { left: 'ひとりの時間', right: 'にぎやかな場' }, O: { left: '慣れたやり方', right: '新しい発想' }, C: { left: 'その場で決める', right: '計画して進む' },
    A: { left: '率直に伝える', right: '相手に合わせる' }, LEAD: { left: '歩調を合わせる', right: '先頭に立つ' }, THINK: { left: 'まず動く', right: 'じっくり考える' }, OWN: { left: '役割に沿う', right: '自分のやり方' },
  };
  // 第12回：表示は5項目（社交性・好奇心・計画性・協調性・思考スタイル）。言葉は表示用で、ETI 側の定義（PARAM_DEF）は変えない
  var PARAM_FIVE = ['E', 'O', 'C', 'A', 'THINK'];
  var PARAM_SHOW = {
    E: { name: '社交性', left: '少人数', right: '幅広く交流' }, O: { name: '好奇心', left: '馴染みを好む', right: '新しいものを好む' },
    C: { name: '計画性', left: '柔軟', right: '計画的' }, A: { name: '協調性', left: '自分の考え', right: '周囲との調和' }, THINK: { name: '思考スタイル', left: '直感的', right: '熟考型' },
  };
  // 追補v2 §3：「私らしさ」は証とパラメータを1枚で出す。同じ診断記録の5項目（1〜5）がそろっている時だけ表示し、
  //   証（タイプ）だけ・パラメータだけの表示はしない。邪眼は公開用パラメータが未定義のため、一体カードを作らない（全体を出さない）
  function selfCardOf(d) {
    if (!d || !d.label || !d.element || !d.params) return null;
    var ok = PARAM_FIVE.every(function (k) { var v = d.params[k]; return typeof v === 'number' && v >= 1 && v <= 5 && Math.round(v) === v; });
    if (!ok) return null;
    return { label: d.label, element: d.element, weapon: d.weapon || '', nation: d.nation || '', params: PARAM_FIVE.map(function (k) { return { key: k, level: d.params[k] }; }) };
  }
  function jaganCardOf() { return null; }
  function setParamPublic(state, actor, id, key, on) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    if (PARAM_FIVE.indexOf(key) < 0) return { state: state, ok: false, error: 'kind' };
    var s = clone(state), e = s.eti.people[id];
    if (!e) return { state: state, ok: false, error: 'not_found' };
    var hid = (e.paramsHidden || []).filter(function (k) { return k !== key; });
    if (!on) hid.push(key);
    e.paramsHidden = PARAM_FIVE.filter(function (k) { return hid.indexOf(k) >= 0; });
    e.paramsPublic = PARAM_FIVE.filter(function (k) { return hid.indexOf(k) < 0; });
    return { state: s, ok: true };
  }
  function paramsFor(state, store, viewer, subject) {
    var p = state.people[subject], e = etiOf(state, subject), rec = store && store.people ? store.people[subject] : null;
    if (!p || !rec || !rec.params || e.source !== 'diagnosis') return [];
    var self = viewer === subject;
    if (!self && (!p.published || p.suspended)) return [];
    if (!self && viewer && blockedEither(state, viewer, subject)) return [];
    if (!self && !(e.consent && e.consent.show)) return [];
    var hid = e.paramsHidden || [];
    return PARAM_FIVE.filter(function (k) { return rec.params[k] && (self || hid.indexOf(k) < 0); }).map(function (k) { return { key: k, level: rec.params[k], public: hid.indexOf(k) < 0 }; });
  }
  function side(l) { return l <= 2 ? 'L' : l >= 4 ? 'R' : 'M'; }
  // 二人の傾向の共通点と違い：双方が「相性への利用」を許可している時だけ。段階・数値は返さず、向きだけ
  function paramCompare(state, store, a, b) {
    var A = state.people[a], B = state.people[b];
    if (!A || !B || a === b) return { ok: false, error: 'not_found' };
    var ra = store && store.people ? store.people[a] : null, rb = store && store.people ? store.people[b] : null;
    var ea = etiOf(state, a), eb = etiOf(state, b);
    if (!ra || !ra.params || ea.source !== 'diagnosis') return { ok: true, available: false, missing: 'self' };
    if (!rb || !rb.params || eb.source !== 'diagnosis') return { ok: true, available: false, missing: 'subject' };
    if (!(ea.consent.match && A.compatibilityConsent)) return { ok: true, available: false, missing: 'self_consent' };
    if (!(eb.consent.match && B.compatibilityConsent)) return { ok: true, available: false, missing: 'subject_consent' };
    if (blockedEither(state, a, b)) return { ok: false, error: 'blocked' };
    var common = [], diff = [];
    PARAM_KEYS.forEach(function (k) {
      var x = side(ra.params[k]), y = side(rb.params[k]);
      if (x === y && x !== 'M') common.push({ key: k, side: x });
      else if (x !== 'M' && y !== 'M' && x !== y) diff.push({ key: k, self: x, other: y });
    });
    return { ok: true, available: true, common: common.slice(0, 3), diff: diff.slice(0, 3) };
  }
  // =====================================================================
  // 第1段階：公開範囲の分離・証（既存エンブレム）・ETI特性レポート（35タイプ共通）
  //   ・第2段階の機能（個別ETI情報・月額・高度な検索・相性解析・装飾・記念抽選）は消さずに残し、既定では出さない。
  //   ・証の段階は既存の購入状態（記録の insight／complete）から決める。追加の課金・権限の変更はしない。
  // =====================================================================

  // =====================================================================
  // 第1段階：交流について（安心して話しかけられるための標準セクション）・話しかけるきっかけ・初回作成・カードとの共通情報
  // =====================================================================
  var WELCOME_KEYS = ['dm', 'tame', 'follow', 'multi', 'vc', 'oshi', 'same', 'other'];   // oshi は旧設定（読むだけ。編集は same / other）
  var WELCOME_EDIT_KEYS = ['follow', 'dm', 'tame', 'multi', 'vc', 'same', 'other'];   // 交流A案：編集シートの7行の順
  var WELCOME_DEF = { dm: 'DM', tame: 'タメ口', follow: '無言フォロー', multi: 'マルチ', vc: 'VC', oshi: '世界観・推し', same: '同担', other: '他担' };
  var WELCOME_LEVELS = { yes: '歓迎', later: '仲良くなってから', no: '控えてほしい' };   // 未設定（''）は歓迎と見なさない
  var WELCOME_NOTE_MAX = 80;
  // 旧形式（歓迎／仲良くなってから／控えてほしい の3段階）は項目ごとの選択肢へ読み替える
  var WELCOME_MIGRATE = { follow: { later: 'note', no: 'note' }, multi: { later: 'plan', no: 'solo' } };
  function cleanWelcome(w) {
    var x = w && typeof w === 'object' ? w : {}, out = {};
    WELCOME_KEYS.forEach(function (k) { var v = x[k]; if (WELCOME_MIGRATE[k] && WELCOME_MIGRATE[k][v]) v = WELCOME_MIGRATE[k][v]; out[k] = WELCOME_OPTS[k].opts[v] ? v : ''; });
    return out;
  }
  // ---------- 第7回：上に出す「本人の一文」と「一枚」 ----------
  //   新しい入力は増やさない。自己紹介・大切にしていること・交流のひとこと・カードの理由から、本人が選ぶだけ。
  var SPOT_QUOTE_MAX = 80;
  function cleanSpot(v) { v = v && typeof v === 'object' ? v : {}; return { quote: cleanStr(v.quote, SPOT_QUOTE_MAX), photo: /^(g:\d{1,2}|m:m\d+)$/.test(v.photo || '') ? v.photo : '' }; }
  function cleanPos(v) { v = v && typeof v === 'object' ? v : {}; var n = function (x) { x = Math.round(Number(x)); return isFinite(x) ? Math.max(0, Math.min(100, x)) : 50; }; return { x: n(v.x), y: n(v.y) }; }
  function spotChoices(p) {
    var q = [], add = function (t) { t = cleanStr(t, 200); if (t && t.length <= SPOT_QUOTE_MAX && q.indexOf(t) < 0) q.push(t); };
    String(p.about || '').split(/\n+/).forEach(function (line) { (line.match(/[^。！？!?]+[。！？!?]?/g) || []).forEach(function (x) { if (x.trim().length >= 6) add(x.trim()); }); });
    (p.values || []).forEach(function (v) { if (v && v.a && v.show !== false) add(v.a); });
    if (p.welcomeNote) add(p.welcomeNote);
    if (p.reason) add(p.reason);
    var photos = [];
    (p.gallery || []).forEach(function (g, i) { if (g && g.src) photos.push({ id: 'g:' + i, src: g.src, caption: g.caption || '' }); });
    Object.keys(p.custom || {}).forEach(function (cid) {
      var b = p.custom[cid];
      if (b && b.media && p.media[b.media]) photos.push({ id: 'm:' + b.media, src: p.media[b.media].src, caption: b.caption || '', block: cid });
      ((b && b.items) || []).forEach(function (it) { if (it && it.media && p.media[it.media] && !photos.some(function (x) { return x.id === 'm:' + it.media; })) photos.push({ id: 'm:' + it.media, src: p.media[it.media].src, caption: it.caption || '', block: cid }); });
    });
    if (p.banner && p.media[p.banner] && !photos.some(function (x) { return x.id === 'm:' + p.banner; })) photos.push({ id: 'm:' + p.banner, src: p.media[p.banner].src, caption: '' });
    return { quotes: q, photos: photos };
  }
  // 他の人には、元の場所（ギャラリー・画像のブロック・背景）が見えている時だけ出す
  function spotPhoto(p, id, can) {
    if (!id) return null;
    var c = spotChoices(p).photos.filter(function (x) { return x.id === id; })[0];
    if (!c) return null;
    if (can) {
      var shown = function (bid) { return p.blocks.some(function (b) { return b.id === bid && b.show; }); };
      if (id.indexOf('g:') === 0 && !(can('gallery') && shown('gallery'))) return null;
      if (id.indexOf('m:') === 0 && c.block && (!shown(c.block) || blockIsEmpty(p.custom[c.block]))) return null;
    }
    return { src: c.src, caption: c.caption };
  }
  function setSpot(state, actor, id, patch) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    var x = Object.assign({}, p.spot || {}, patch || {}), ch = spotChoices(p);
    if (x.quote && ch.quotes.indexOf(x.quote) < 0) return { state: state, ok: false, error: 'spot' };
    if (x.photo && !ch.photos.some(function (c) { return c.id === x.photo; })) return { state: state, ok: false, error: 'spot' };
    p.spot = cleanSpot(x);
    if (p.published) p.publicVersion += 1;
    return { state: s, ok: true };
  }
  // プロフィール画像：位置の調整と「元素の印に戻す」（カードの画像とは別）
  function setAvatar(state, actor, id, patch) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    var x = patch || {};
    if (x.clear) { p.avatar = ''; p.avatarPos = cleanPos(null); }
    if (x.clearBanner) { if (p.spot && p.spot.photo === 'm:' + p.banner) p.spot.photo = ''; p.banner = ''; }
    if (x.pos) p.avatarPos = cleanPos(x.pos);
    pruneMedia(p);
    if (p.published) p.publicVersion += 1;
    return { state: s, ok: true };
  }
  // 第7回：年代・性別は、本人が「ページに出す」を選んだ時だけ公開プロフィールに載せる（カードの画像・年齢確認とは別）
  // 第35回：「20歳以上」は自己申告の表記（年齢確認・交流の参加判定は ageConfirmed など既存の確認状態を使う）
  var AGE_BANDS = ['10代', '20歳以上', '20代', '30代', '40代', '50代以上'], GENDERS = ['男性', '女性', 'その他'];
  // v6.4：年齢は「数値（25歳）」「以上（18歳以上）」「〇〇代（20代・50代以上）」から本人が選ぶ。旧来の区分もそのまま有効
  var AGE_MIN = 13, AGE_MAX = 99, ADULT_AGE = 18, GENDER_ALIAS = { 'そのほか': 'その他' };
  function ageParts(v) {
    v = String(v || '');
    var m = /^(\d{1,2})歳(以上)?$/.exec(v);
    if (m) { var n = +m[1]; return n >= AGE_MIN && n <= AGE_MAX ? { mode: m[2] ? 'plus' : 'exact', n: n } : null; }
    m = /^([1-9]0)代(以上)?$/.exec(v);
    if (m) return { mode: 'decade', n: +m[1], plus: !!m[2] };
    return null;
  }
  function ageOk(v) { return !v || AGE_BANDS.indexOf(v) >= 0 || !!ageParts(v); }
  // 未成年の可能性がある年齢（10代・18歳未満）はページに出さない
  function ageMinor(v) { var a = ageParts(v); return v === '10代' || (!!a && a.mode !== 'decade' && a.n < ADULT_AGE); }
  function ageShort(v) { var a = ageParts(v); if (!a) return v === '20歳以上' ? '20↑' : v === '50代以上' ? '50代↑' : String(v || ''); return a.mode === 'plus' ? a.n + '↑' : a.mode === 'decade' ? a.n + '代' + (a.plus ? '↑' : '') : a.n + '歳'; }
  function genderOf(v) { v = GENDER_ALIAS[v] || v; return GENDERS.indexOf(v) >= 0 ? v : ''; }
  function setAgeGender(state, actor, id, x) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    x = x || {};
    if ('age' in x) { if (!ageOk(x.age)) return { state: state, ok: false, error: 'welcome' }; p.age = x.age || ''; }
    if ('gender' in x) { if (x.gender && !genderOf(x.gender)) return { state: state, ok: false, error: 'welcome' }; p.gender = genderOf(x.gender); }
    if ('agePublic' in x) p.agePublic = x.agePublic === true;
    if ('genderPublic' in x) p.genderPublic = x.genderPublic === true;
    // 10代・未成年の可能性がある人は、年代をページに出さない
    if (p.minor || ageMinor(p.age)) p.agePublic = false;
    if (!p.age) p.agePublic = false;
    if (!p.gender) p.genderPublic = false;
    if (p.published) p.publicVersion += 1;
    return { state: s, ok: true };
  }
  // ---------- 第8回：伝えたいこと3つ・今の気分・訪問時の共通点 ----------
  var HL_ICONS = ['camera', 'element', 'moon', 'sun', 'heart', 'star', 'game', 'sword', 'book', 'music', 'cup', 'brush'];
  var HL_MAX = 3, HL_TEXT_MAX = 20;
  function cleanHighlights(v) {
    return (Array.isArray(v) ? v : []).map(function (x) { x = x || {}; var t = cleanStr(x.text, HL_TEXT_MAX); return t ? { icon: HL_ICONS.indexOf(x.icon) >= 0 ? x.icon : 'star', text: t } : null; }).filter(Boolean).slice(0, HL_MAX);
  }
  function isNight(h) { var r = parseHours(h); return !!r && (r[0] >= 19 * 60 || r[1] > 23 * 60); }
  function isMorning(h) { var r = parseHours(h); return !!r && r[0] < 10 * 60 && r[1] <= 12 * 60; }
  // 書いてある内容から候補を出す（本人が選んで直す。自動では公開しない）
  function highlightSuggestions(p) {
    var out = [], add = function (icon, t) { t = cleanStr(t, HL_TEXT_MAX); if (t && !out.some(function (x) { return x.text === t; })) out.push({ icon: icon, text: t }); };
    (p.likes || []).forEach(function (l) { var t = /好き$|[いるす]$|[型派勢]$/.test(l) ? l : l + 'が好き'; add(/写真|撮影|景色|スクショ/.test(l) ? 'camera' : /推し/.test(l) ? 'heart' : /本|読書|考察|ストーリー/.test(l) ? 'book' : /音楽|歌/.test(l) ? 'music' : /カフェ|甘い|料理/.test(l) ? 'cup' : /絵|イラスト|創作/.test(l) ? 'brush' : /高難度|戦闘|螺旋/.test(l) ? 'sword' : 'star', t); });
    if (p.element) add('element', 'お気に入りは' + p.element + '元素');
    if (isNight(p.hours)) add('moon', p.welcome && p.welcome.multi === 'yes' ? '夜にのんびりマルチ' : '夜に遊んでいます');
    else if (isMorning(p.hours)) add('sun', '朝に遊んでいます');
    (p.oshi || []).slice(0, 1).forEach(function (o) { add('heart', '推しは' + o); });
    return out.slice(0, 8);
  }
  function setHighlights(state, actor, id, list) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    if (!Array.isArray(list) || list.length > HL_MAX) return { state: state, ok: false, error: 'welcome' };
    p.highlights = cleanHighlights(list);
    if (p.published) p.publicVersion += 1;
    return { state: s, ok: true };
  }
  var MOODS = { multi: '気軽にマルチしたい', friend: 'フレンド募集中', photo: '写真を撮りたい', explore: '探索したい', hard: '高難度に挑戦したい', oshi: '推しについて語りたい', solo: 'のんびりソロ活動中', rest: '現在は交流お休み中' };
  var MOOD_NOTE_MAX = 30;
  function cleanMood(v) { v = v && typeof v === 'object' ? v : {}; return MOODS[v.key] ? { key: v.key, note: cleanStr(v.note, MOOD_NOTE_MAX), day: cleanStr(v.day, 10) } : { key: '', note: '', day: '' }; }
  function setMood(state, actor, id, key, note) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    if (key && !MOODS[key]) return { state: state, ok: false, error: 'welcome' };
    p.mood = key ? { key: key, note: cleanStr(note === undefined ? (p.mood && p.mood.note) : note, MOOD_NOTE_MAX), day: today() } : { key: '', note: '', day: '' };
    if (p.published) p.publicVersion += 1;
    return { state: s, ok: true };
  }
  // 訪問した人（ログイン中）と、ページの人の公開情報の共通点。断定せず、点数は出さない
  function commonFor(state, viewer, subject) {
    var A = state.people[viewer], B = publicProfile(state, subject, viewer);
    if (!A || !B || viewer === subject) return null;
    var vis = function (id) { return B.blocks.indexOf(id) >= 0; }, chips = [], words = [];
    var add = function (c, w) { if (!chips.some(function (x) { return x.indexOf(c) >= 0 || c.indexOf(x) >= 0; })) { chips.push(c); if (w) words.push(w); } };
    if (A.element && A.element === B.element) add(B.element + '元素が好き', B.element + '元素');
    var norm = function (v) { return String(v || '').trim(); };
    if (vis('likes')) (B.oshi || []).forEach(function (o) { if ((A.oshi || []).some(function (x) { return norm(x) === norm(o); })) add('推し：' + o, o); });
    if (vis('likes') || vis('about')) (B.likes || []).forEach(function (l) { if ((A.likes || []).indexOf(l) >= 0) add(l, l.replace(/が好き$|好き$/, '')); });
    if (vis('playstyle')) (B.playstyle || []).forEach(function (x) { if ((A.playstyle || []).indexOf(x) >= 0) add(x, x); });
    if (isNight(A.hours) && isNight(B.hours)) add('夜に活動'); else if (isMorning(A.hours) && isMorning(B.hours)) add('朝に活動');
    chips = chips.slice(0, 5);
    if (!chips.length) return { chips: [], sentence: '' };
    var w = words.filter(function (x, i, a) { return x && a.indexOf(x) === i; }).slice(0, 2);
    var sentence = w.length ? '二人とも、' + w.join('と') + 'が好きなようです。' : '二人とも、同じ時間帯に遊んでいるようです。';
    if (w.length && chips.indexOf('夜に活動') >= 0) sentence = '二人とも、' + w.join('と') + 'が好きで、夜に遊んでいるようです。';
    return { chips: chips, sentence: sentence };
  }
  // ---------- 第9回：距離の縮め方・一緒に旅をするなら・身近な価値観・声をかけるきっかけ ----------
  //   「最初の連絡」（連絡手段のアンケート）をやめ、「どんなふうに仲良くなりたい？」を3つまで選ぶ
  var CLOSENESS = ['まずはXで相互フォローから', '気軽にリプを送り合いたい', 'DMでゆっくりお話ししたい', '一緒にマルチしながら仲良くなりたい', 'Discordで話すのも好き', '自然に距離が縮まるとうれしい', '自分から誘うのは少し苦手'];
  var CLOSE_MAX = 3, CLOSE_NOTE_MAX = 60;
  var CLOSE_FROM_CONTACT = { 'Xのリプから気軽に': '気軽にリプを送り合いたい', 'Xは相互フォロー後にDM歓迎': 'まずはXで相互フォローから', 'Discordは仲良くなってから': 'Discordで話すのも好き', 'まずは星縁で反応をもらえるとうれしい': '自然に距離が縮まるとうれしい', 'まずはスタンプやチャットから': '自然に距離が縮まるとうれしい', '最初からマルチでOK': '一緒にマルチしながら仲良くなりたい' };
  function setCloseness(state, actor, id, list, note) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    if (!Array.isArray(list) || list.some(function (x) { return CLOSENESS.indexOf(x) < 0; }) || list.length > CLOSE_MAX) return { state: state, ok: false, error: 'welcome' };
    p.closeness = pickList(list, CLOSENESS, CLOSE_MAX);
    if (note !== undefined) p.closenessNote = cleanStr(note, CLOSE_NOTE_MAX);
    if (p.published) p.publicVersion += 1;
    return { state: s, ok: true };
  }
  // 一緒に旅をするなら：本人の文（140字まで）と、雰囲気が伝わる3つ。候補は遊び方・時間・交流方針から作る（外部AIなし）
  var TOGETHER_MAX = 140, TOGETHER_POINT_MAX = 24;
  function cleanTogether(v) { v = v && typeof v === 'object' ? v : {}; return { text: cleanStr(v.text, TOGETHER_MAX), points: (Array.isArray(v.points) ? v.points : []).map(function (x) { return cleanStr(x, TOGETHER_POINT_MAX); }).filter(Boolean).slice(0, 3) }; }
  function composeTogether(p) {
    var words = [].concat(p.likes || [], p.playstyle || [], p.personality || []).join(' ');
    var has = function (re) { return re.test(words); };
    var acts = [], pts = [], add = function (a) { if (acts.indexOf(a) < 0) acts.push(a); }, addP = function (t) { if (pts.indexOf(t) < 0) pts.push(t); };
    if (has(/高難度|螺旋|攻略/)) add('作戦を立てて高難度に挑んだり');
    if (has(/探索|景色|散歩|地図/)) add('景色のいい場所を探したり');
    if (has(/写真|撮影|スクショ/)) add('お気に入りの場所で写真を撮ったり');
    if (has(/推し/)) add('推しの話をしたり');
    if (has(/ストーリー|考察|物語/)) add('物語の感想を話したり');
    if (has(/育成|厳選|秘境/)) add('秘境を周回したり');
    if (has(/絵|イラスト|創作/)) add('旅の景色を描いたり');
    if (has(/塵歌壺|ハウジング/)) add('塵歌壺を見せ合ったり');
    if (!acts.length) add('のんびり探索したり');
    var quiet = has(/人見知り|聞き上手|マイペース/) || (p.welcome && (p.welcome.vc === 'later' || p.welcome.vc === 'no'));
    var talk = has(/話し好き/);
    var close = talk ? '気づけば何時間も雑談しているような、そんな関係が好きです。' : quiet ? '無理に話さなくても、一緒にいて落ち着ける関係が好きです。' : '気負わずに、それぞれのペースで遊べる関係が好きです。';
    var text = acts.slice(0, 2).join('、') + '。' + close;
    if (isNight(p.hours)) addP('夜にのんびり遊ぶことが多い'); else if (isMorning(p.hours)) addP('朝の短い時間に遊ぶことが多い');
    if (has(/写真|撮影|景色/)) addP('綺麗な景色を一緒に撮りたい');
    if (has(/高難度|攻略/)) addP('作戦を立てて一緒に攻略したい');
    if (has(/推し/)) addP('推しの話で盛り上がりたい');
    if (quiet) addP('無言の時間も心地よく過ごしたい');
    if (talk) addP('ボイスチャットで雑談しながら遊びたい');
    if (p.welcome && p.welcome.multi === 'yes') addP('気軽にマルチに誘ってほしい');
    return { text: cleanStr(text, TOGETHER_MAX), points: pts.slice(0, 6) };
  }
  function setTogether(state, actor, id, x) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    if (!x || (x.points && (!Array.isArray(x.points) || x.points.length > 3))) return { state: state, ok: false, error: 'welcome' };
    p.together = cleanTogether(x);
    if (p.published) p.publicVersion += 1;
    return { state: s, ok: true };
  }
  // 身近な質問から価値観を。答えた中から、本人が選んだ3つまでをページに飾る（ほかは本人だけ）
  var RV_QUESTIONS = [
    { q: '友達との関係で大切にしたいことは？', opts: ['お互いに無理をしないこと', '約束を大切にすること', '気軽に話せること', '相手のペースを尊重すること'] },
    { q: 'どんな人に魅力を感じる？', opts: ['好きなことに夢中になれる人', '聞き上手な人', '自分のペースを持っている人', '優しい言葉を選べる人'] },
    { q: 'どんな時間が心地よい？', opts: ['特に目的もなく話している時間', '黙々と一緒に遊んでいる時間', '新しい場所を見つけた瞬間', '同じものを見て笑っている時間'] },
    { q: '仲良くなったら何をしたい？', opts: ['原神以外のことも話してみたい', '一緒にイベントを回りたい', '通話しながら遊びたい', '好きな作品を教え合いたい'] },
    { q: '苦手な関わり方は？', opts: ['過度な干渉や返信の催促', '急に距離を詰められること', '強い言葉での指示', '比べられること'] },
    { q: '自分から誘うタイプ？', opts: ['誘われるとうれしいタイプ', '自分から誘うタイプ', '気分によってどちらも', '誘うのは少し苦手'] },
  ];
  var VALUES_MAX = 10, VALUES_SHOW_MAX = 3;
  function cleanValues(list) {
    var n = 0;
    return (Array.isArray(list) ? list : []).slice(0, VALUES_MAX).map(function (v) { return { q: cleanStr(v && v.q, 30), a: cleanStr(v && v.a, 140), show: !(v && v.show === false) }; })
      .filter(function (v) { return v.q && v.a; })
      .map(function (v) { if (v.show) { n += 1; if (n > VALUES_SHOW_MAX) v.show = false; } return v; });
  }
  // 声をかけるきっかけ：相手が公開している内容と交流の希望から、短い話題を3つまで（自動で送らない）
  function talkTopics(state, viewer, subject) {
    var A = viewer ? state.people[viewer] : null, Bp = state.people[subject];
    if (!Bp || viewer === subject || (A && (blockedEither(state, viewer, subject) || A.minor)) || Bp.minor) return null;
    var B = publicProfile(state, subject, viewer); if (!B) return null;
    var vis = function (id) { return B.blocks.indexOf(id) >= 0; }, out = [], add = function (t) { if (t && out.indexOf(t) < 0) out.push(t); };
    var words = (vis('likes') || vis('about') ? (B.likes || []).join(' ') : '') + ' ' + (vis('playstyle') ? (B.playstyle || []).join(' ') : '');
    if (/写真|撮影|景色/.test(words)) add('お気に入りの撮影スポットはありますか？');
    if (vis('likes') && B.oshi && B.oshi[0]) add(B.oshi[0] + 'のどんなところが好きですか？');
    if (B.element) add(B.element + '元素のキャラがお好きなんですね！');
    if (/高難度|攻略/.test(words)) add('いつもどんな編成で挑んでいますか？');
    if (/探索/.test(words) && out.length < 3) add('最近見つけたお気に入りの場所はありますか？');
    var w = B.welcome || {}, md = B.mood && B.mood.key;
    var invite = md === 'rest' ? '' : md === 'hard' ? '今度、一緒に高難度に挑戦しませんか？' : md === 'photo' ? '今度、一緒に写真を撮りに行きませんか？' : w.multi === 'yes' ? '今度、一緒にのんびり探索しませんか？' : '';
    var list = out.slice(0, invite ? 2 : 3);
    if (invite) list.push(invite);
    return { topics: list, closeness: (B.closeness || []).slice(), rest: md === 'rest' };
  }
  function setWelcome(state, actor, id, patch, note) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    var x = patch || {};
    Object.keys(x).forEach(function (k) { if (x && (WELCOME_KEYS.indexOf(k) < 0 || (x[k] !== '' && !WELCOME_OPTS[k].opts[x[k]]))) x = null; });
    if (!x) return { state: state, ok: false, error: 'welcome' };
    p.welcome = cleanWelcome(Object.assign({}, p.welcome, x));
    if (note !== undefined) p.welcomeNote = cleanStr(note, WELCOME_NOTE_MAX);
    if (p.published) p.publicVersion += 1;
    return { state: s, ok: true };
  }
  function welcomeIsSet(p) { return WELCOME_KEYS.some(function (k) { return !!(p.welcome && p.welcome[k]); }) || !!p.welcomeNote || !!(p.care && p.care.length) || !!p.careNote; }
  // X の連絡先（本人が「SNS・リンク」に載せた X だけ。公開範囲が許す時だけ publicProfile の links に入る）
  function xHandleOf(prof) { var l = (prof.links || []).filter(function (x) { return x && x.kind === 'x'; })[0], x = l ? cleanX(l.handle) : null; return x && x.handle ? '@' + x.handle : ''; }
  // X の入力（@名前・プロフィールの URL）を同じ形（英数字と _・1〜15文字）にそろえる。形だけを確かめる（実在・本人かどうかは確かめない）
  //   error：x_post 投稿など複数階層の URL／x_host ほかのサイト／x_reserved X の機能のページ／x_form そのほか
  var X_RESERVED = ['home', 'search', 'intent', 'i', 'settings', 'explore', 'notifications', 'messages', 'login', 'signup', 'logout', 'share', 'hashtag', 'compose', 'tos', 'privacy', 'about', 'jobs', 'download', 'account', 'help', 'oauth', 'who_to_follow', 'bookmarks', 'lists', 'communities', 'premium'];
  function cleanX(v) {
    var bad = function (e) { return { ok: false, handle: '', error: e }; }, t = String(v == null ? '' : v).trim().replace(/^＠/, '@'), h = '';
    if (!t) return { ok: true, handle: '' };
    if (/^[a-z][a-z0-9+.-]*:/i.test(t) || t.indexOf('/') >= 0) {
      if (/[\\\s]/.test(t)) return bad('x_form');
      var u; try { u = new URL(t); } catch (e) { return bad('x_form'); }
      if (u.protocol !== 'https:' || ['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com'].indexOf(u.hostname.toLowerCase()) < 0 || u.port || u.username || u.password) return bad('x_host');
      var parts = u.pathname.replace(/^\//, '').replace(/\/$/, '').split('/');
      if (parts.length > 1) return bad(X_RESERVED.indexOf(parts[0].toLowerCase()) >= 0 ? 'x_reserved' : 'x_post');
      h = parts[0];
    } else h = t.replace(/^@/, '');
    if (!/^[A-Za-z0-9_]{1,15}$/.test(h)) return bad('x_form');
    if (X_RESERVED.indexOf(h.toLowerCase()) >= 0) return bad('x_reserved');
    return { ok: true, handle: h };
  }
  // URL が X のものなら、最初の階層（小文字）。それ以外は ''
  function xSeg(v) { var u; try { u = new URL(String(v || '')); } catch (e) { return ''; } return /^(www\.|m\.|mobile\.)?(x|twitter)\.com$/i.test(u.hostname) ? (u.pathname.split('/')[1] || '').toLowerCase() : ''; }
  // 公開範囲：public ページを見られる全員／connected 旅の仲間のみ／hidden 非表示。選んでいない人は、これまでのリンクの範囲のまま（広げない）
  var X_VIS = { public: 'ページを見られる全員', connected: '旅の仲間のみ', hidden: '非表示' };
  function xScope(p) { return has(X_VIS, p.xVis || '') ? p.xVis : ((p.visibility || {}).links || 'public'); }
  function xCan(p, rel) { var v = xScope(p); return v === 'public' || (v === 'linked' && (rel === 'linked' || rel === 'connected')) || (v === 'connected' && rel === 'connected'); }
  // 登録・編集・非表示・削除。x を渡さない時は値を変えない。asked：「あなたの X も知らせる」をもう出さない印
  function setX(state, actor, id, patch) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id], x = patch || {};
    if (!p) return { state: state, ok: false, error: 'not_found' };
    if ('vis' in x && !has(X_VIS, x.vis)) return { state: state, ok: false, error: 'invalid' };
    if ('x' in x) {
      var c = cleanX(x.x); if (!c.ok) return { state: state, ok: false, error: c.error };
      var rest = (p.links || []).filter(function (l) { return l.kind !== 'x'; }), had = !!xHandleOf(p);
      p.links = (c.handle ? [{ kind: 'x', label: 'X', handle: '@' + c.handle }] : []).concat(rest).slice(0, 8);
      if (c.handle && !had && !('vis' in x)) p.xVis = 'public';
      if (!c.handle) { delete p.xVis; p.xAsked = true; }
    }
    if ('vis' in x) { p.xVis = x.vis; if (x.vis === 'hidden') p.xAsked = true; }
    if (x.asked === true) p.xAsked = true;
    return { state: s, ok: true };
  }

  // 話しかけるきっかけ：共通の好きなもの・推しから定型文を作る（外部 AI なし・自動送信なし）。本人がコピーして自分で送る
  function icebreaker(state, viewer, subject) {
    var A = state.people[viewer], B = state.people[subject];
    if (!A || !B || viewer === subject || blockedEither(state, viewer, subject) || A.minor || B.minor) return null;
    var norm = function (v) { return String(v || '').trim(); };
    var mine = {}; (A.likes || []).concat(A.oshi || []).forEach(function (v) { mine[norm(v)] = 1; });
    var common = [], seen = {};
    (B.likes || []).concat(B.oshi || []).forEach(function (v) { var k = norm(v); if (k && mine[k] && !seen[k]) { seen[k] = 1; common.push(k); } });
    common = common.slice(0, 3);
    var topic = common.length ? common.join('や') : norm((B.likes || [])[0]);
    var text = common.length
      ? 'はじめまして！プロフィールを見て、' + topic + 'が好きなところが同じだったので、気になって声をかけました。よければ仲良くしてください！'
      : (topic ? 'はじめまして！プロフィールを見て、' + topic + 'の話をしてみたくなって声をかけました。よければ仲良くしてください！' : 'はじめまして！プロフィールを見て、気になって声をかけました。よければ仲良くしてください！');
    var dm = B.welcome && B.welcome.dm;
    return { common: common, text: text, dm: dm || '', note: dm === 'yes' ? '' : dm === 'later' ? 'DM は「仲良くなってから」を希望しています。まずはリアクションやリプライから。' : dm === 'no' ? 'DM は控えてほしいそうです。X ではリプライなどで。' : 'DM の希望はまだ設定されていません。' };
  }

  // =====================================================================
  // 第4回：選ぶだけで完成するプロフィール（好みカード・関わり方・UID・戦闘スタイル・お気に入り編成）
  //   すべて任意。カードとページで共通のデータとして1か所に持つ（重複入力をさせない）
  // =====================================================================
  var LIKES_MAX = 20;
  // 好みカード：カテゴリ別に約80種。i はアイコンの種類（画面側で描く。公式の画像・アイコンは使わない）
  var LIKE_CATALOG = [
    { key: 'play', label: '原神で好きなこと', items: [['世界探索', 'compass'], ['ゲーム内撮影', 'camera'], ['ストーリー鑑賞', 'book'], ['世界観考察', 'layers'], ['キャラ育成・厳選', 'spark'], ['高難度攻略', 'trophy'], ['のんびりマルチ', 'users'], ['塵歌壺づくり', 'home'], ['推し活', 'heart']] },
    { key: 'traveler', label: '旅人としての価値観', items: [['のんびり勢', 'cup'], ['キャラ愛重視', 'spark'], ['火力研究', 'bars'], ['完凸を目指す', 'gem'], ['無課金・微課金', 'leaf'], ['初心者サポート', 'shield'], ['デイリーはこつこつ', 'clock'], ['効率重視', 'bars'], ['ロマン重視', 'star'], ['エンジョイ勢', 'smile'], ['自分のペース', 'leaf']] },
    { key: 'oshi', label: '推し活', items: [['同担と語りたい', 'chat'], ['グッズ集め', 'gift'], ['二次創作が好き', 'pen'], ['推しの誕生日を祝う', 'cake'], ['イベント・コラボに行く', 'ticket'], ['推しの育成を極める', 'gem'], ['コスプレ', 'mask'], ['考察を語りたい', 'book']] },
    { key: 'mind', label: '性格', items: [['聞き上手', 'ear'], ['話し好き', 'chat'], ['人見知り', 'leaf'], ['マイペース', 'cup'], ['好奇心旺盛', 'compass'], ['慎重派', 'shield'], ['直感派', 'spark'], ['凝り性', 'gem'], ['褒め上手', 'heart'], ['計画派', 'clock'], ['負けず嫌い', 'trophy'], ['ゆるめ', 'smile']] },
    { key: 'life', label: '生活', items: [['夜型', 'moon'], ['朝型', 'sun'], ['猫好き', 'paw'], ['犬好き', 'paw'], ['インドア派', 'home'], ['アウトドア派', 'mountain'], ['スキマ時間に遊ぶ', 'clock'], ['長時間まったり', 'cup'], ['週末にゆっくり', 'sun'], ['平日の夜に遊ぶ', 'moon']] },
    { key: 'hobby', label: 'ゲーム以外の趣味', items: [['読書', 'book'], ['映画・アニメ', 'film'], ['音楽', 'music'], ['写真', 'camera'], ['カフェ巡り', 'cup'], ['料理', 'cake'], ['旅行', 'mountain'], ['散歩', 'leaf'], ['漫画', 'book'], ['他のゲーム', 'gamepad'], ['甘いもの', 'cake'], ['配信を見る', 'play'], ['ライブ・フェス', 'ticket']] },
    { key: 'create', label: '創作・活動', items: [['イラスト', 'palette'], ['文章', 'pen'], ['動画編集', 'film'], ['配信', 'mic'], ['音楽制作', 'music'], ['攻略をまとめる', 'layers'], ['スクショ加工', 'camera']] },
    { key: 'relate', label: '私との付き合い方', items: [['少人数だと話しやすい', 'users'], ['まずは聞き役', 'ear'], ['自分のペースで仲良くなりたい', 'leaf'], ['一緒に達成したい', 'trophy']] },
    { key: 'values', label: '交流で大切にしたいこと', items: [['誠実第一', 'shield'], ['仲間思い', 'users'], ['自由が好き', 'compass'], ['コツコツ型', 'clock'], ['挑戦したい', 'trophy'], ['ほどよい距離感', 'leaf'], ['少人数が好き', 'users'], ['にぎやかなのが好き', 'smile']] },
  ];
  // 第35回：同じ意味の古い名前は新しい名前で表示・保存する（意味が分かれるもの＝「考察・ストーリー」「マルチプレイ」「イラスト（趣味）」などは本人の言葉のまま残す）
  var LIKE_ALIAS = { '探索が好き': '世界探索', '写真撮影': 'ゲーム内撮影', '育成・厳選': 'キャラ育成・厳選', '塵歌壺': '塵歌壺づくり', 'ボス戦・腕試し': '高難度攻略', '螺旋挑戦': '高難度攻略', '高難度挑戦': '高難度攻略',
    'イラストを描く': 'イラスト', '小説を書く': '文章', '動画をつくる': '動画編集', '配信している': '配信', '音楽をつくる': '音楽制作' };
  // 一覧からは外したが、保存されている人がいる名前のアイコン（表示だけ）
  var LIKE_LEGACY_ICON = { '戦闘が好き': 'swords', '考察・ストーリー': 'book', 'マルチプレイ': 'users', '収集・図鑑': 'layers', 'イベント全力': 'star', '景色を眺める': 'mountain', 'アニメ': 'film', '映画': 'film', '手芸': 'pen' };
  function likeName(v) { return LIKE_ALIAS[v] || v; }
  function likeIcon(label) {
    label = likeName(label);
    for (var i = 0; i < LIKE_CATALOG.length; i++) for (var j = 0; j < LIKE_CATALOG[i].items.length; j++) if (LIKE_CATALOG[i].items[j][0] === label) return LIKE_CATALOG[i].items[j][1];
    return LIKE_LEGACY_ICON[label] || '';
  }
  function cleanLikes(arr) {
    var out = [];
    (Array.isArray(arr) ? arr : []).forEach(function (v) { var t = likeName(cleanStr(v, 20)); if (t && out.indexOf(t) < 0) out.push(t); });
    return out.slice(0, LIKES_MAX);
  }
  // 第35回：「原神で好きなこと」（推しキャラのすぐ下。任意・3つまで）。まだ選んでいない人は、好きなものの中の原神の項目を表示に使う（データは書き換えない）
  var PLAY_MAX = 3;
  var GAME_LIKES = LIKE_CATALOG[0].items.map(function (x) { return x[0]; });
  function cleanPlay(arr) {
    var out = [];
    (Array.isArray(arr) ? arr : []).forEach(function (v) { var t = likeName(cleanStr(v, 20)); if (GAME_LIKES.indexOf(t) >= 0 && out.indexOf(t) < 0) out.push(t); });
    return out.slice(0, PLAY_MAX);
  }
  // v6.1：マイページのプロフィールタグ（docs/starconnect/v6.1/StarConnect_Tags_v6.1_FINAL.json と同じ。tests/starconnect_v61_tags.test.js が一致を確かめる）
  //   カードの遊び方・戦闘スタイルとは別。keywords は検索専用。legacyAliases は旧ラベルの解決専用
  // 追補v2 §4：15分類・171件の候補辞書（docs の監査辞書 01_profile_tags.csv と同じ並び）。自由タグは作れない。時間帯は PTAG_TIME
  var PTAG_GROUPS = [{"k":"game","t":"旅の楽しみ方","i":[["game_01","世界探索",["たんさく","マップ","探索好き","探索派"]],["game_02","ゲーム内撮影",["写真","スクショ","SS","撮影会","景色を撮る"]],["game_03","ストーリー鑑賞",["ストーリー重視"]],["game_04","世界観考察",[]],["game_05","キャラ育成・厳選",["育成派"]],["game_06","高難度攻略",["ボス戦・腕試し","螺旋挑戦","高難度挑戦"]],["game_07","のんびりマルチ",["まったり協力"]],["game_08","塵歌壺づくり",["壺","ハウジング","壺作り","じんかつぼ"]],["game_09","推し活",[]],["proposal_game_1","任務のお手伝い",[]],["proposal_game_2","七聖召喚好き",[]],["proposal_game_3","音楽鑑賞",[]],["proposal_game_4","素材周回",[]]]},{"k":"explore","t":"探索・寄り道","i":[["explore_01","宝箱探し",[]],["explore_02","瞳集め",[]],["explore_03","ギミック好き",[]],["explore_04","探索度100％",[]],["explore_05","素材集め",[]],["explore_06","絶景探し",[]],["explore_07","水中探索",[]],["explore_08","目的地は未定",[]],["proposal_explore_1","隠し任務探し",[]],["proposal_explore_2","地形観察",[]],["proposal_explore_3","ルート開拓",[]],["proposal_explore_4","図鑑集め",[]]]},{"k":"photo","t":"撮影・推し","i":[["photo_01","推しと撮影",["写真","スクショ"]],["photo_02","合わせ撮影",["写真","ペア撮影","併せ","併せ撮影"]],["photo_03","風景写真",["撮影","絶景"]],["photo_04","ポーズ研究",[]],["photo_05","推し語り",["推し活"]],["photo_06","ボイス好き",[]],["photo_07","衣装好き",[]],["photo_08","モーション好き",[]],["proposal_photo_1","推しの誕生日を祝う",[]],["proposal_photo_2","グッズ集め",[]],["proposal_photo_3","色合わせ",[]],["proposal_photo_4","スクショ加工",[]]]},{"k":"story","t":"物語・世界","i":[["story_01","魔神任務",[]],["story_02","伝説任務",[]],["story_03","世界任務",[]],["story_04","デートイベント",[]],["story_05","任務の感想会",[]],["story_06","伏線探し",[]],["story_07","作中の本巡り",[]],["story_08","劇伴好き",["BGM","音楽","サントラ"]],["proposal_story_1","キャラ同士の関係考察",[]],["proposal_story_2","テキスト精読",[]],["proposal_story_3","時系列考察",[]],["proposal_story_4","地名の由来探し",[]]]},{"k":"coop","t":"一緒に遊ぶ","i":[["coop_01","秘境周回",["樹脂","マルチ"]],["coop_02","週ボス巡り",["週ボス","マルチ"]],["coop_03","お手伝い歓迎",[]],["coop_04","手伝うのが好き",[]],["coop_05","壺訪問",[]],["coop_06","七聖召喚",["カードゲーム"]],["coop_07","アチーブ集め",["実績"]],["coop_08","イベント巡り",[]],["proposal_coop_1","撮影散歩",[]],["proposal_coop_2","週課を一緒に",[]],["proposal_coop_3","特産品交換",[]],["proposal_coop_4","気ままに寄り道",[]]]},{"k":"build","t":"編成・育成","i":[["build_01","編成研究",[]],["build_02","ビルド相談",[]],["build_03","聖遺物鑑賞",["せいいぶつ"]],["build_04","推しを育成",[]],["build_05","螺旋攻略",["深境螺旋"]],["build_06","幻想シアター",["シアター"]],["build_07","少人数縛り",[]],["build_08","ダメチャレ",[]],["proposal_build_1","低レア編成",[]],["proposal_build_2","元素反応研究",[]],["proposal_build_3","育成計画",[]],["proposal_build_4","初心者サポート",[]]]},{"k":"invite","t":"誘い方・ペース","i":[["invite_01","初マルチ歓迎",["初心者"]],["invite_02","まずはリプから",["返信","リプライ"]],["invite_03","チャット中心",["テキスト"]],["invite_04","短時間でも歓迎",["短時間マルチ"]],["invite_05","週末中心",[]],["invite_06","飛び入り歓迎",[]],["invite_07","事前に相談",[]],["invite_08","ネタバレ配慮",[]],["invite_09","途中抜けOK",[]],["proposal_invite_1","前日相談が安心",[]],["proposal_invite_2","当日のお誘い歓迎",[]],["proposal_invite_3","見学から希望",[]],["proposal_invite_4","休憩多め",[]]]},{"k":"hobby","t":"ゲーム以外の趣味","i":[["hobby_01","読書",[]],["hobby_02","映画・アニメ",["映画"]],["hobby_03","音楽",[]],["hobby_04","写真",[]],["hobby_05","カフェ巡り",[]],["hobby_06","料理",["料理好き"]],["hobby_07","旅行",[]],["hobby_08","散歩",[]],["proposal_hobby_1","漫画",[]],["proposal_hobby_2","他のゲーム",[]],["proposal_hobby_3","配信を見る",[]],["proposal_hobby_4","ライブ・フェス",[]],["proposal_hobby_5","ボードゲーム",[]],["proposal_hobby_6","手芸",[]]]},{"k":"create","t":"創作・活動","i":[["create_01","イラスト",[]],["create_02","文章",[]],["create_03","動画編集",[]],["create_04","配信",[]],["create_05","音楽制作",[]],["proposal_create_1","攻略をまとめる",[]],["proposal_create_2","コスプレ",[]],["proposal_create_3","作曲",[]],["proposal_create_4","映像撮影",[]],["proposal_create_5","デザイン",[]],["proposal_create_6","翻訳",[]]]},{"k":"relate","t":"人との距離感","i":[["relate_01","少人数だと話しやすい",[]],["relate_02","まずは聞き役",[]],["relate_03","自分のペースで仲良くなりたい",[]],["relate_04","一緒に達成したい",[]],["proposal_relate_1","ほどよい距離感",[]],["proposal_relate_2","少人数が好き",[]],["proposal_relate_3","にぎやかなのが好き",[]],["proposal_relate_4","慣れるとよく話す",[]],["proposal_relate_5","返信はゆっくり",[]]]},{"k":"mind","t":"性格","i":[["mind_01","聞き上手",[]],["mind_02","人見知り",[]],["mind_03","マイペース",[]],["mind_04","好奇心旺盛",[]],["mind_05","慎重派",[]],["mind_06","直感派",[]],["mind_07","凝り性",[]],["proposal_mind_1","話し好き",[]],["proposal_mind_2","褒め上手",[]],["proposal_mind_3","計画派",[]],["proposal_mind_4","負けず嫌い",[]],["proposal_mind_5","ゆるめ",[]],["proposal_mind_6","楽観派",[]]]},{"k":"values","t":"価値観","i":[["values_01","推しを極める",[]],["values_02","誠実第一",[]],["values_03","自由が好き",[]],["values_04","仲間思い",[]],["values_05","コツコツ型",[]],["values_06","挑戦したい",[]],["proposal_values_1","過程を楽しむ",[]],["proposal_values_2","多様性を尊重",[]],["proposal_values_3","小さな達成を喜ぶ",[]],["proposal_values_4","お互いに助け合う",[]]]},{"k":"gourmet","t":"グルメ","i":[["gourmet_01","甘いもの好き",[]],["gourmet_02","辛党",[]],["gourmet_03","ラーメン好き",[]],["gourmet_04","パン好き",[]],["proposal_gourmet_1","コーヒー好き",[]],["proposal_gourmet_2","お茶好き",[]],["proposal_gourmet_3","町中華巡り",[]],["proposal_gourmet_4","お菓子作り",[]],["proposal_gourmet_5","ご当地グルメ",[]],["proposal_gourmet_6","朝ごはん派",[]]]},{"k":"life","t":"生活","i":[["life_01","猫好き",[]],["life_02","犬好き",[]],["life_03","インドア派",[]],["life_04","アウトドア派",[]],["proposal_life_1","スキマ時間に遊ぶ",[]],["proposal_life_2","長時間まったり",[]],["proposal_life_3","休日は寝たい",[]],["proposal_life_4","朝活好き",[]],["proposal_life_5","植物を育てる",[]],["proposal_life_6","週末にゆっくり",[]]]}];
  var PTAG_TIME = [["time_01","朝型",[]],["time_02","夜型",[]],["proposal_time_1","昼型",[]],["proposal_time_2","夕方中心",[]],["proposal_time_3","深夜中心",[]],["proposal_time_4","平日の夜に遊ぶ",[]],["proposal_time_5","休日昼",[]],["proposal_time_6","不定期",[]]];
  var PTAG_LEGACY_ALIAS = {"ボス戦・腕試し":"高難度攻略","探索好き":"世界探索","探索派":"世界探索","育成派":"キャラ育成・厳選","螺旋挑戦":"高難度攻略","高難度挑戦":"高難度攻略","景色を撮る":"ゲーム内撮影","ストーリー重視":"ストーリー鑑賞","まったり協力":"のんびりマルチ","料理好き":"料理","映画":"映画・アニメ"};
  var PTAG_LEGACY_READONLY = ["手芸"];
  var PTAG_MAX = 12, PTAG_COLLAPSED = 6;   // v6.3：12件まで（運営者の指示 12/18）
  var PTAG_ALL = []; PTAG_GROUPS.forEach(function (g) { g.i.forEach(function (x) { PTAG_ALL.push(x); }); }); PTAG_TIME.forEach(function (x) { PTAG_ALL.push(x); });
  var PTAG_LABELS = PTAG_ALL.map(function (x) { return x[1]; });
  // 検索の正規化：先頭の #、空白、全半角、英字の大小、カタカナとひらがなの違いを吸収（検索語は送信しない）
  function ptagNorm(v) {
    var t = String(v == null ? '' : v); try { t = t.normalize('NFKC'); } catch (e) { /* 古い環境 */ }
    return t.replace(/^[#＃]+/, '').replace(/\s+/g, '').toLowerCase().replace(/[\u30a1-\u30f6]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); });
  }
  // 完全一致 → 前方一致 → 部分一致 → 補助語の順
  function searchProfileTags(q) {
    var n = ptagNorm(q); if (!n) return [];
    var hits = [];
    PTAG_ALL.forEach(function (x, i) {
      var l = ptagNorm(x[1]), sc = l === n ? 0 : l.indexOf(n) === 0 ? 1 : l.indexOf(n) > 0 ? 2 : -1;
      if (sc < 0 && x[2].some(function (k) { var kn = ptagNorm(k); return kn === n || kn.indexOf(n) >= 0; })) sc = 3;
      if (sc >= 0) hits.push([sc, i, x[1]]);
    });
    return hits.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (h) { return h[2]; });
  }
  function ptagResolve(v) { var t = cleanStr(v, 20); return PTAG_LEGACY_ALIAS[t] || t; }
  // 保存：辞書の候補だけ（旧ラベルは同じ意味の新しい名前に）。すでに保存済みの候補外の値（旧「手芸」など）は消さない。
  //   v6.2：合計は6件まで。以前から7件以上ある人は、新しく足さない限りそのまま残せる（並べ替え・外すのは可）。
  //   新しく足して6件を超える時は切り捨てず null を返し、呼び出し側は元の値を保つ
  function cleanProfileTags(arr, prev) {
    var before = Array.isArray(prev) ? prev : [], out = [], added = 0;
    (Array.isArray(arr) ? arr : []).forEach(function (v) {
      var t = ptagResolve(v); if (!t || out.indexOf(t) >= 0) return;
      var known = PTAG_LABELS.indexOf(t) >= 0, kept = before.indexOf(t) >= 0 || before.indexOf(cleanStr(v, 20)) >= 0;
      if (!known && !kept) return;
      if (!kept) added++;
      out.push(t);
    });
    if (out.length > PTAG_MAX && added > 0) return null;
    return out;
  }
  // v6.2 §1.1：交流の表示（共感・仲良くしたい・旅の仲間）。公開（人数と許可した人）／件数のみ／非公開。
  //   値が無い・不正な時は「非公開」（公開範囲が不明なら閉じる）。新しいページは作る時にサーバーが「公開」を入れる
  var REACT_KINDS = ['heart', 'star', 'mate'], REACT_VIS = ['public', 'count', 'private'];
  var REACT_VIS_JA = { public: '公開（人数と許可した人）', count: '件数のみ', private: '非公開' };
  function reactVisOf(p) {
    var v = (p && p.reactVis) || {}, out = {};
    REACT_KINDS.forEach(function (k) { out[k] = REACT_VIS.indexOf(v[k]) >= 0 ? v[k] : 'private'; });
    return out;
  }
  function setReactVis(state, actor, id, x) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    var cur = reactVisOf(p), v = x || {};
    for (var i = 0; i < REACT_KINDS.length; i++) {
      var k = REACT_KINDS[i];
      if (k in v) { if (REACT_VIS.indexOf(v[k]) < 0) return { state: state, ok: false, error: 'invalid' }; cur[k] = v[k]; }
    }
    p.reactVis = cur;
    return { state: s, ok: true };
  }
  // 追補v2 §5：ほかに好きなゲーム（自由文字列・タグとは別の項目）。5件まで・1件30字。前後の空白を除き、改行は空白に、
  //   同じ表記（全半角・大小を揃えて同じ）は1件に。URL のような値は入れない。表示は必ずエスケープ（HTML として扱わない）
  var GAMES_MAX = 5, GAME_LEN = 30;
  function cleanGameName(v) {
    var t = String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028\u2029\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t || t.length > GAME_LEN) return '';
    if (/(https?:|www\.|:\/\/)/i.test(t)) return '';
    return t;
  }
  function cleanGames(arr) {
    var out = [], seen = {};
    (Array.isArray(arr) ? arr : []).forEach(function (v) {
      var t = cleanGameName(v); if (!t) return;
      var k = ptagNorm(t); if (seen[k]) return; seen[k] = 1; out.push(t);
    });
    return out.slice(0, GAMES_MAX);
  }
  function setGames(state, actor, id, list) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    if (!Array.isArray(list)) return { state: state, ok: false, error: 'games' };
    var raw = list.filter(function (v) { return String(v == null ? '' : v).trim(); });
    if (raw.length > GAMES_MAX) return { state: state, ok: false, error: 'too_many' };
    if (raw.some(function (v) { return !cleanGameName(v); })) return { state: state, ok: false, error: 'game_name' };
    p.games = cleanGames(raw);
    return { state: s, ok: true };
  }
  function setProfileTags(state, actor, id, x) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    var v = x || {};
    if ('tags' in v) {
      if (!Array.isArray(v.tags)) return { state: state, ok: false, error: 'tags' };
      var nt = cleanProfileTags(v.tags, p.ptags || []);
      if (!nt) return { state: state, ok: false, error: 'too_many' };
      p.ptags = nt;
    }
    if ('show' in v) p.ptagsShow = v.show === true;   // 初期は自分だけ。本人が「ページに表示」を選んだ時だけ公開
    return { state: s, ok: true };
  }
  function playOf(p) {
    if (!p) return [];
    if (Array.isArray(p.play)) return cleanPlay(p.play);
    return cleanPlay((p.likes || []).filter(function (l) { return GAME_LIKES.indexOf(likeName(l)) >= 0; }));
  }

  // 関わり方：項目ごとに選択肢が違う。未設定は表示しない（「歓迎」とみなさない）
  var WELCOME_OPTS = {
    dm: { label: 'DM', opts: { yes: '歓迎', later: '仲良くなってから', no: '控えてほしい' } },
    tame: { label: 'タメ口', opts: { yes: '最初からOK', later: '仲良くなってから', no: '敬語希望' } },
    follow: { label: '無言フォロー', opts: { yes: '歓迎', note: '一言ほしい' } },
    multi: { label: 'マルチ', opts: { yes: '気軽に誘って', plan: '予定を合わせたい', solo: 'ソロ中心' } },
    vc: { label: 'VC', opts: { yes: '歓迎', later: '仲良くなってから', listen: '聞き専', no: 'なし' } },
    oshi: { label: '世界観・推し', opts: { same: '同担歓迎', other: '他担歓迎', care: '配慮希望' } },   // 旧設定
    same: { label: '同担', opts: { yes: '歓迎', care: '配慮希望' } },
    other: { label: '他担', opts: { yes: '歓迎', care: '配慮希望' } },
  };
  var CARE_OPTS = ['出会い目的', 'ネタバレ', 'リーク情報', '過度な煽り', 'キャラクターへの悪口', '過度な指示', '無理な誘い', '課金額での比較'];
  // 交流A案：新しい初期値は「配慮してほしいこと」（保存済みの見出しは変えない。空の時だけ初期値）
  var CARE_TITLES = ['配慮してほしいこと', '苦手なこと', '苦手なこと・配慮してほしいこと', '地雷'];
  var CARE_NOTE_MAX = 80;
  // ---------- 人物中心の表示（第6回） ----------
  // 交流の希望を、一覧表ではなく短い文章とタグにする（未設定の項目は何も言わない）
  var WEL_YES_WORD = { follow: '無言フォロー', dm: 'DM', tame: 'タメ口', multi: 'マルチ', vc: 'VC' };
  var WEL_SENT = {
    dm: { later: 'DMは仲良くなってから。', no: 'DMは控えてもらえると助かります。' },
    tame: { later: 'タメ口は仲良くなってから。', no: '最初は敬語だと嬉しいです。' },
    follow: { note: 'フォローの時は、一言もらえると嬉しいです。' },
    multi: { plan: 'マルチは予定を合わせて遊びたいです。', solo: 'ふだんはソロで遊んでいます。' },
    vc: { later: 'VCは仲良くなってから。', no: 'VCはしていません。' },
    oshi: { care: '推しの話は、少し配慮してもらえると嬉しいです。' },
  };
  function welcomeSummary(p) {
    var w = (p && p.welcome) || {}, yes = ['follow', 'dm', 'tame', 'multi', 'vc'].filter(function (k) { return w[k] === 'yes'; }).map(function (k) { return WEL_YES_WORD[k]; });
    if (w.oshi === 'same') yes.push('同担'); else if (w.oshi === 'other') yes.push('他担');
    var lines = ['dm', 'tame', 'follow', 'multi', 'vc', 'oshi'].map(function (k) { return (WEL_SENT[k] || {})[w[k]] || ''; }).filter(Boolean);
    var care = cleanCare(p && p.care);
    return { short: yes.length ? yes.join('・') + '歓迎' : '', lines: lines, careTitle: (p && p.careTitle) || CARE_TITLES[0], care: care, careNote: (p && p.careNote) || '' };
  }
  // 第12回：同じ条件をまとめて見せる。open＝気軽にどうぞ／later＝仲良くなってから／notes＝それ以外の短い文
  var WG_ORDER = ['follow', 'multi', 'oshi', 'dm', 'tame', 'vc'];
  function welcomeGroups(p) {
    var w = cleanWelcome(p && p.welcome), open = [], later = [], notes = [];
    WG_ORDER.forEach(function (k) {
      var v = w[k];
      if (!v) return;
      if (k === 'oshi') { if (v === 'same') open.push('同担'); else if (v === 'other') open.push('他担'); else notes.push(WEL_SENT.oshi[v]); return; }
      if (v === 'yes') open.push(WEL_YES_WORD[k]);
      else if (v === 'later') later.push(WEL_YES_WORD[k]);
      else if (WEL_SENT[k] && WEL_SENT[k][v]) notes.push(WEL_SENT[k][v]);
    });
    return { open: open, later: later, notes: notes };
  }
  // ---------- 交流A案：4つのまとまり（本人・公開確認・相手のページ・/t/ で同じ） ----------
  //   p は publicProfile を通した後の値（見せてよい値だけ）。未設定は何も言わない。空のまとまりは出さない。
  var IG_TITLES = { open: '気軽にどうぞ', cond: '条件・希望あり', avoid: '控えてほしいこと' };
  var IG_SIMPLE = {
    follow: { yes: ['open', '無言フォロー'], note: ['cond', 'フォロー時に一言希望'] },
    dm: { yes: ['open', 'DM'], later: ['cond', 'DM：仲良くなってから'], no: ['avoid', 'DM：控えてほしい'] },
    tame: { yes: ['open', 'タメ口'], later: ['cond', 'タメ口：仲良くなってから'], no: ['cond', 'タメ口：敬語希望'] },
    multi: { yes: ['open', 'マルチ'], plan: ['cond', 'マルチ：予定を合わせたい'], solo: ['cond', 'マルチ：ソロ中心'] },
    same: { yes: ['open', '同担'], care: ['cond', '同担：配慮希望'] },
    other: { yes: ['open', '他担'], care: ['cond', '他担：配慮希望'] },
  };
  // カードの VC（自由な文字列・VC_JA）を4つに読み替える
  function cardVcKey(v) { var x = String(v || ''); return !x ? '' : /なし/.test(x) ? 'ng' : /聞き専/.test(x) ? 'listen' : /時々/.test(x) ? 'sometimes' : /可/.test(x) ? 'ok' : ''; }
  var CARD_VC_JA = { ok: 'VC 可', sometimes: 'VC 時々', listen: 'VC 聞き専', ng: 'VC なし' };
  // カードの VC × 交流の VC → 表示は1つだけ（矛盾する時は控えめな方。歓迎とは言わない）
  function vcMerged(cardVc, wv) {
    var c = cardVcKey(cardVc);
    if (c === 'ng' || wv === 'no') return ['avoid', 'VCなし'];
    if (c === 'listen') return ['cond', wv === 'later' ? 'VC：聞き専・仲良くなってから' : 'VC：聞き専'];
    if (c === 'sometimes') return wv === 'listen' ? ['cond', 'VC：聞き専'] : ['cond', wv === 'later' ? 'VC：時々・仲良くなってから' : 'VC：時々'];
    if (wv === 'later') return ['cond', 'VC：仲良くなってから'];
    if (wv === 'listen') return ['cond', 'VC：聞き専'];
    if (wv === 'yes') return ['open', 'VC'];
    if (c === 'ok') return ['cond', 'VC可'];
    return null;
  }
  // 本人だけに見せる矛盾の案内（入力は変えない）
  function vcConflict(cardVc, wv) {
    var c = cardVcKey(cardVc), m = vcMerged(cardVc, wv);
    if (!c || !wv || !m) return '';
    var clash = (c === 'ng' && wv !== 'no') || (wv === 'no' && c !== 'ng') || (c === 'listen' && wv !== 'listen') || (c === 'sometimes' && wv !== 'later' && wv !== 'yes');
    if (!clash) return '';
    return 'プロフィールカードの旅のVC設定：' + CARD_VC_JA[c].replace('VC ', '') + '。ページでは「' + m[1] + '」と表示しています（カードの編集で変えられます）。';
  }
  function interactionGroups(p) {
    p = p || {};
    var w = cleanWelcome(p.welcome), g = { open: [], cond: [], avoid: [] };
    var put = function (r) { if (r && g[r[0]].indexOf(r[1]) < 0) g[r[0]].push(r[1]); };
    ['follow', 'dm', 'tame', 'multi'].forEach(function (k) { put((IG_SIMPLE[k] || {})[w[k]]); });
    put(vcMerged(p.vc, w.vc));
    // 旧設定（推し）は、新しい同担・他担が空の時だけ読む（二重に出さない）
    var same = w.same || (w.oshi === 'same' && !w.other ? 'yes' : ''), other = w.other || (w.oshi === 'other' && !w.same ? 'yes' : '');
    put(IG_SIMPLE.same[same]); put(IG_SIMPLE.other[other]);
    if (w.oshi === 'care' && !w.same && !w.other) put(['cond', '推しの話：配慮希望']);
    var groups = ['open', 'cond', 'avoid'].filter(function (k) { return g[k].length; }).map(function (k) { return { k: k, title: IG_TITLES[k], chips: g[k] }; });
    var care = cleanCare(p.care), cn = cleanStr(p.careNote, CARE_NOTE_MAX);
    if (care.length || cn) groups.push({ k: 'care', title: CARE_TITLES.indexOf(p.careTitle) >= 0 ? p.careTitle : CARE_TITLES[0], chips: care, note: cn });
    var extra = cleanStr(p.welcomeNote, WELCOME_NOTE_MAX);
    if (extra && extra === String(p.headline || '').trim()) extra = '';   // 名前の下の自己紹介と同じ文は二度出さない
    return { groups: groups, pref: GENDER_PREFS[p.genderPref] || '', extra: extra };
  }
  function interactionIsEmpty(ig) { return !ig || (!ig.groups.length && !ig.pref && !ig.extra); }

  // 公開ページの5つの領域（ブロックの並びは本人のまま。見出しだけ領域ごとに出す）
  // 第31回：並びは「私との付き合い方 → 診断から分かる私 → 原神での私 → 好きなもの・価値観 → 私の世界」。基本プロフィールと旅人カードは名前のすぐ下に別に出す
  var AREAS = { about: '好きなもの・価値観', journey: '原神での私', welcome: '私との付き合い方', world: '私の世界', self: '診断から分かる私' };
  var AREA_OF = { about: 'about', likes: 'about', values: 'about', journey: 'journey', playstyle: 'journey', party: 'journey', battle: 'journey', welcome: 'welcome', gallery: 'world', works: 'world', links: 'world', eti: 'self', diagnosis: 'self' };
  // 第35回：原神での私 → 私との付き合い方 → 診断から分かる私 → 好きなもの・価値観 → 私の世界（ブロックの並びは領域の中で本人のまま）
  var AREA_ORDER = ['journey', 'welcome', 'self', 'about', 'world'];
  var AREA_OF_TYPE = { image: 'world', gallery: 'world', links: 'world', video: 'world', commission: 'world' };
  var AREA_OF_TEMPLATE = { oshi: 'about', fandoms: 'about', favorite: 'about', policy: 'welcome', dislikes: 'welcome', party: 'journey', clips: 'world', works: 'world', commission: 'world', pricing: 'world' };
  // 自由ブロックは、ひな形→種類→直前のブロックの領域、の順で決める（交流・私らしさは自由ブロックを吸い込まない）
  function areaOf(blockId, custom, prev) {
    if (AREA_OF[blockId]) return AREA_OF[blockId];
    var c = custom || {};
    return AREA_OF_TEMPLATE[c.template] || AREA_OF_TYPE[c.type] || (prev === 'welcome' || prev === 'self' || !prev ? 'about' : prev);
  }
  // 表示の順：領域の順に並べ、領域の中では本人の並びのまま。items: [{ id, show }]
  function groupByArea(items, customMap) {
    var last = 'about', tagged = (items || []).map(function (b, i) {
      var a = areaOf(b.id, customMap && customMap[b.id], last);
      if (AREA_OF[b.id] !== 'welcome' && AREA_OF[b.id] !== 'self' && a !== 'welcome' && a !== 'self') last = a;
      return { id: b.id, show: b.show !== false, idx: i, area: a };
    });
    return tagged.sort(function (x, y) { return (AREA_ORDER.indexOf(x.area) - AREA_ORDER.indexOf(y.area)) || (x.idx - y.idx); });
  }
  // 自己紹介を作る質問（すべて任意。選ぶか、自分の言葉で書く。外部AIは使わない）
  var INTRO_QUESTIONS = [
    { id: 'self', q: '自分はどんな人？', ph: '例：最初は緊張しますが、話すのは好きです', opts: ['最初は人見知りですが、慣れるとよく話します', 'のんびりマイペースです', '好きなことには、とことん熱中します', '話すより、聞くほうが得意です', '夜にのんびり遊ぶことが多いです'], tpl: '{x}。' },
    { id: 'time', q: '原神のどんな時間が好き？', ph: '例：夕焼けの中を歩いているとき', opts: ['綺麗な景色を見つけたとき', 'のんびり探索しているとき', '強敵を倒せたとき', '推しと一緒にいるとき', 'ストーリーを読んでいるとき', '友だちとマルチをしているとき'], tpl: '原神では、{x}がいちばん好きな時間です。' },
    { id: 'oshi', q: '推しのどこが好き？', ph: '例：誰にでも優しいところ', opts: ['不器用でも信念を貫くところ', '優しさと強さを両方持っているところ', '見た目や立ち姿', '戦い方がかっこいいところ', '物語の中での生き方'], tpl: '{o}{x}が好きです。' },
    { id: 'value', q: '大切にしていることは？', ph: '例：楽しかったと思える一日', opts: ['無理なく長く付き合える関係', 'お互いのペース', '楽しむ気持ち', '相手への思いやり', '自分らしくいること'], tpl: '{x}を大切にしています。' },
    { id: 'friend', q: 'どんな人と仲良くなりたい？', ph: '例：同じ景色を見て喜べる人', opts: ['お互いのペースを尊重できる人', '同じ推しが好きな人', '一緒に探索や攻略を楽しめる人', '気軽に雑談できる人', '初心者を応援できる人'], tpl: '{x}と仲良くなれたら嬉しいです。' },
    { id: 'together', q: '一緒に何をしたい？', ph: '例：塵歌壺のお披露目', opts: ['のんびり探索や写真撮影', '秘境や高難度の攻略', '推しの話', '素材集めや日課', '雑談しながらのマルチ'], tpl: 'よければ、一緒に{x}をしましょう。' },
  ];
  var INTRO_ANSWER_MAX = 40;
  // answers: { self: '…', time: '…', … }（選んだ文か、自由記述）。2つの段落にまとめる
  function composeIntro(answers, opts) {
    var a = answers || {}, oshi = opts && opts.oshi ? String(opts.oshi) : '', out = [[], []];
    INTRO_QUESTIONS.forEach(function (Q, i) {
      var x = cleanStr(a[Q.id], INTRO_ANSWER_MAX).replace(/[。．.!！?？\s]+$/, '');
      if (!x) return;
      var t = Q.tpl.replace('{x}', x).replace('{o}', oshi ? '推しの' + oshi + 'は、' : '推しの、');
      out[i < 3 ? 0 : 1].push(t);
    });
    return out.map(function (g) { return g.join(''); }).filter(Boolean).join('\n\n').slice(0, 400);
  }
  function welcomeLabel(k, v) { var d = WELCOME_OPTS[k]; return d && d.opts[v] ? d.opts[v] : ''; }
  function cleanCare(arr) { return (Array.isArray(arr) ? arr : []).filter(function (v, i, a) { return CARE_OPTS.indexOf(v) >= 0 && a.indexOf(v) === i; }); }
  function setInteraction(state, actor, id, x) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    x = x || {};
    if (x.welcome) {
      var bad = Object.keys(x.welcome).some(function (k) { return !WELCOME_OPTS[k] || (x.welcome[k] !== '' && !WELCOME_OPTS[k].opts[x.welcome[k]]); });
      if (bad) return { state: state, ok: false, error: 'welcome' };
      p.welcome = cleanWelcome(Object.assign({}, p.welcome, x.welcome));
    }
    if (x.note !== undefined) p.welcomeNote = cleanStr(x.note, WELCOME_NOTE_MAX);
    if (x.care !== undefined) {
      if (!Array.isArray(x.care) || x.care.some(function (v) { return CARE_OPTS.indexOf(v) < 0; })) return { state: state, ok: false, error: 'care' };
      p.care = cleanCare(x.care);
    }
    if (x.careNote !== undefined) p.careNote = cleanStr(x.careNote, CARE_NOTE_MAX);
    if (x.careTitle !== undefined) { if (CARE_TITLES.indexOf(x.careTitle) < 0) return { state: state, ok: false, error: 'care' }; p.careTitle = x.careTitle; }
    if (p.published) p.publicVersion += 1;
    return { state: s, ok: true };
  }

  // UID：任意・初期は自分だけ。一般公開は年齢確認済みの成人が、公開範囲を理解したうえで選んだ時だけ。
  //      未成年の可能性がある人は自分だけ。画像カード・OGP・publicProfile には入れない（uidFor で個別に判断）
  var UID_VIS = { self: '自分だけ', chosen: '旅の仲間に個別に', public: '一般公開' };
  function uidPublicAllowed(p) { return !!p && p.ageConfirmed === true && !p.minor; }
  function uidChoices(p) { if (!p || p.minor) return ['self']; return uidPublicAllowed(p) ? ['self', 'chosen', 'public'] : ['self', 'chosen']; }
  function setUid(state, actor, id, uid, vis, understood) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    var u = String(uid == null ? '' : uid).replace(/\s/g, '');
    if (u && !/^\d{9,10}$/.test(u)) return { state: state, ok: false, error: 'uid' };
    var v = vis || 'self';
    if (!UID_VIS[v]) return { state: state, ok: false, error: 'uid' };
    if (uidChoices(p).indexOf(v) < 0) return { state: state, ok: false, error: p.minor ? 'minor' : 'uid_public' };
    if (v === 'public' && understood !== true) return { state: state, ok: false, error: 'uid_understood' };
    p.uid = u; p.uidVis = u ? v : 'self';
    return { state: s, ok: true };
  }
  function uidFor(state, viewer, owner) {
    var p = state.people[owner];
    if (!p || !p.uid) return null;
    if (viewer === owner) return p.uid;
    if (!viewer && p.uidVis !== 'public') return null;
    if (viewer && blockedEither(state, viewer, owner)) return null;
    if (p.minor) return null;
    if (p.uidVis === 'public' && uidPublicAllowed(p) && p.published && !p.suspended) return p.uid;
    if (p.uidVis === 'chosen' && viewer && isMutual(state, owner, viewer) && state.grants.some(function (g) { return g.owner === owner && g.viewer === viewer && g.field === 'uid'; })) return p.uid;
    return null;
  }

  // 「他の人からの見え方」の確認で出す UID。本人として引かない（本人の値をそのまま出すと、非公開の UID が見えてしまう）。
  //   public：ログインしていない人と同じ。linked／connected：一般公開なら番号、個別に許可する設定なら「許可した仲間にだけ」とだけ出す
  function uidPreview(state, owner, as) {
    var p = state.people[owner]; if (!p || !p.uid) return { uid: null, note: '' };
    var pub = uidFor(state, null, owner);
    if (pub) return { uid: pub, note: '' };
    if (as !== 'public' && p.uidVis === 'chosen' && !p.minor) return { uid: null, note: '個別に許可した旅の仲間にだけ表示されます' };
    return { uid: null, note: '' };
  }
  // 戦闘スタイル：本人のゲームの好み（心理診断の結果とは混ぜない）。複数選択・4つまで
  var BATTLE_STYLES = [
    { id: 'burst', label: '一撃必殺', desc: '大きな一撃を叩き込む爽快感', dark: '#D9947C', light: '#A34F38', colorName: '緋銅' },
    { id: 'combo', label: '連撃・手数', desc: '途切れない攻撃とスピード感', dark: '#8CB9DC', light: '#356A98', colorName: '蒼銀' },
    { id: 'reaction', label: '元素反応', desc: '反応を組み合わせて戦う楽しさ', dark: '#B29ADD', light: '#7352A7', colorName: '紫水晶' },
    { id: 'balance', label: 'チームバランス', desc: '全員の役割を活かして戦う', dark: '#8FC5AD', light: '#39775E', colorName: '翡翠' },
    { id: 'support', label: '支援・サポート', desc: '仲間の力を引き出す楽しさ', dark: '#CDC69A', light: '#807038', colorName: '淡金' },
    { id: 'oshi', label: '推しで戦う', desc: '強さよりも好きなキャラを大切に', dark: '#D5A0BC', light: '#A1517B', colorName: '薔薇水晶' },
    { id: 'skill', label: '技術を極めたい', desc: '操作の上達そのものが楽しい', dark: '#8ACAD2', light: '#307782', colorName: '青水晶' },
    { id: 'abyss', label: '高難度攻略', desc: '手強い相手に挑むのが好き', dark: '#8D9CD6', light: '#505EAB', colorName: '菫青石' },
    { id: 'roman', label: 'ロマン火力', desc: '効率より、夢のある一撃', dark: '#E6B36D', light: '#97601F', colorName: '琥珀' },
    { id: 'steady', label: '安定重視', desc: '崩れにくい編成で着実に', dark: '#AABBC7', light: '#526674', colorName: '白銀' },
  ];
  // 2026-12-11：紋章は assets/seien/battle/<id>.png（白の透過マスク）。色は dark＝夜紺・元素カラー用、light＝白銀用
  // 第35回：新しく選べるのは3つまで。前に4つ保存した人のデータは消さず（BATTLE_KEEP）、次に直す時に3つへ選び直してもらう
  var BATTLE_MAX = 3, BATTLE_KEEP = 4;
  function battleById(id) { return BATTLE_STYLES.filter(function (b) { return b.id === id; })[0] || null; }
  function setBattle(state, actor, id, ids) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    if (!Array.isArray(ids) || ids.some(function (x) { return !battleById(x); })) return { state: state, ok: false, error: 'battle' };
    var u = ids.filter(function (x, i) { return ids.indexOf(x) === i; });
    if (u.length > BATTLE_MAX) return { state: state, ok: false, error: 'battle_limit' };
    p.battle = u;
    if (p.published) p.publicVersion += 1;
    return { state: s, ok: true };
  }

  // お気に入り編成：最大3つ。キャラクターは名前と元素だけ（公式画像は使わない）。武器・聖遺物・数値は扱わない
  // キャラクター（名前・元素・武器種）は正本 js/characters118_v2.js から生成した js/seien-characters.js を使う（二重管理しない）。
  // 旅人（主人公）だけは正本に無いため、ここで足す（片手剣・元素は本人が選ぶ）
  var WEAPONS = { sword: '片手剣', claymore: '両手剣', polearm: '長柄武器', bow: '弓', catalyst: '法器' };
  var CHARACTERS = (function () {
    var rows = [];
    try { rows = (typeof module === 'object' && module.exports) ? require('./seien-characters.js') : ((typeof self !== 'undefined' && self.SeienCharacters) || []); } catch (e) { rows = []; }
    var out = rows.map(function (r) { return { name: r[0], el: r[1], weapon: r[2] }; });
    [['炎', 'pyro'], ['水', 'hydro'], ['風', 'anemo'], ['雷', 'electro'], ['草', 'dendro'], ['岩', 'geo']].forEach(function (t) { out.push({ name: '旅人（' + t[0] + '）', el: t[1], weapon: 'sword', traveler: true }); });
    return out;
  })();
  function charOf(name) { return CHARACTERS.filter(function (c) { return c.name === name; })[0] || null; }
  var PARTY_MAX = 3;
  function cleanParty(x) {
    if (!x || typeof x !== 'object') return null;
    var mem = Array.isArray(x.members) ? x.members.slice(0, 4) : [];
    while (mem.length < 4) mem.push('');
    if (mem.some(function (n) { return n && !charOf(n); })) return null;
    var picked = mem.filter(Boolean);
    if (!picked.length || picked.some(function (n, i) { return picked.indexOf(n) !== i; })) return null;
    var tags = Array.isArray(x.tags) ? x.tags.filter(function (t, i, a) { return battleById(t) && a.indexOf(t) === i; }).slice(0, 2) : [];
    // 第13回：編成の主軸（任意・1編成に1人）。編成にいない名前や旧データは未指定
    var lead = typeof x.lead === 'string' && x.lead && picked.indexOf(x.lead) >= 0 ? x.lead : '';
    return { name: cleanStr(x.name, 20), members: mem, tags: tags, note: cleanStr(x.note, 80), show: x.show !== false, lead: lead };
  }
  function setParties(state, actor, id, parties, main) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    if (!Array.isArray(parties) || parties.length > PARTY_MAX) return { state: state, ok: false, error: 'party_limit' };
    var list = parties.map(cleanParty);
    if (list.some(function (x) { return !x; })) return { state: state, ok: false, error: 'party' };
    p.parties = list;
    p.partyMain = list.length ? Math.max(0, Math.min(list.length - 1, main | 0)) : 0;
    if (p.published) p.publicVersion += 1;
    return { state: s, ok: true };
  }

  // 相性（第1段階）：共通点から「最初の交流におすすめ」を定型文で出す。関係を断定しない
  var TOPIC_RULES = [
    [/写真|スクショ|撮影|カメラ/, 'お気に入りの撮影スポットを紹介し合う'],
    [/探索|散歩|景色|旅/, 'のんびり一緒に探索する'],
    [/絵|イラスト|作品|創作|動画/, '最近つくったものを見せ合う'],
    [/音楽|歌|BGM/, '好きな曲を教え合う'],
    [/カフェ|料理|お菓子|食/, '好きなカフェや食べ物の話をする'],
    [/読書|本|小説|物語|ストーリー/, '好きな物語やストーリーの話をする'],
    [/マルチ|協力|ボス|育成|攻略|厳選/, '一緒にマルチで遊ぶ'],
    [/推し|グッズ|ライブ/, '推しの好きなところを話す'],
  ];
  function firstTopics(state, viewer, subject) {
    var A = state.people[viewer], B = state.people[subject];
    if (!A || !B || viewer === subject) return [];
    var norm = function (v) { return String(v || '').trim(); };
    var mineOshi = {}; (A.oshi || []).forEach(function (v) { mineOshi[norm(v)] = 1; });
    var out = [], add = function (t) { if (t && out.indexOf(t) < 0) out.push(t); };
    if ((B.oshi || []).some(function (v) { return mineOshi[norm(v)]; })) add('好きなキャラクターについて話す');
    commonLikes(state, viewer, subject).forEach(function (l) { TOPIC_RULES.forEach(function (r) { if (r[0].test(l)) add(r[1]); }); });
    if (out.length < 3) add('プロフィールで気になったことを聞いてみる');
    if (out.length < 3 && B.welcome && B.welcome.multi === 'yes') add('一緒にマルチで遊ぶ');
    return out.slice(0, 3);
  }
  // 見出しは「〜かもしれない」程度にとどめる。common = 共通の好き・推しの数、tend = 共通の傾向の数
  function resonanceHeadline(common, tend) {
    if (common >= 2) return '共通の楽しみを見つけやすい二人';
    if (common === 1 && tend) return '好きなものも、遊び方も近いかもしれない二人';
    if (common === 1) return '話のきっかけがひとつある二人';
    if (tend) return '遊び方の感覚が近いかもしれない二人';
    return 'これから共通点を見つけていく二人';
  }

  // 旅人カードと公開ページの共通情報（同じことを二度入力させない）。カード作成画面（js/traveler-card.js の状態）から取り込む
  var SHARED_FIELDS = ['name', 'headline', 'oshi', 'play', 'likes', 'hours', 'platform', 'vc', 'element'];
  var CARD_DEVICES = ['PC', 'PS5', 'PS4', 'iOS', 'Android', 'Xbox'];
  var VC_JA = { ok: 'VC 可', sometimes: 'VC 時々', listen: 'VC 聞き専', ng: 'VC なし' };
  var EL_JA = { pyro: '炎', hydro: '水', cryo: '氷', electro: '雷', anemo: '風', geo: '岩', dendro: '草' };
  // 旅人カードのタグを、好みカードの名前にそろえる（同じ意味のものだけ。ほかは本人の言葉のまま）
  // 「螺旋挑戦」「高難度挑戦」「ボス戦・腕試し」（旧名）は、原神で好きなことの「高難度攻略」へ（運営者の指示で改名）
  var CARD_TAG_ALIAS = { 'ボス戦・腕試し': '高難度攻略', '探索好き': '世界探索', '探索派': '世界探索', '育成派': 'キャラ育成・厳選', '螺旋挑戦': '高難度攻略', '高難度挑戦': '高難度攻略', '景色を撮る': 'ゲーム内撮影', 'ストーリー重視': 'ストーリー鑑賞', 'まったり協力': 'のんびりマルチ', '推しを極める': '推しの育成を極める', '甘いもの好き': '甘いもの', '料理好き': '料理', '映画': '映画・アニメ' };
  // 逆向き：ページで直した共通の情報を、旅人カードの入力にも返す（名前・ひとこと・推し・タグ）。
  //   タグはカードで選べるものだけ（同じ意味の好みカードは元のタグ名に戻す）。カードの描画・デザインには触れない
  function profileToCard(p, card, tagList) {
    var c = Object.assign({}, card || {}), all = Array.isArray(tagList) ? tagList : [];
    if (p.name) c.name = cleanStr(p.name, 24);
    if (p.headline !== undefined) c.bio = cleanHeadline(p.headline).slice(0, 70);
    if (Array.isArray(p.elements)) { var back2 = {}; Object.keys(EL_JA).forEach(function (k) { back2[EL_JA[k]] = k; }); c.favorites = p.elements.map(function (e) { return back2[e]; }).filter(Boolean); }
    if (Array.isArray(p.oshi)) c.oshi = p.oshi.map(function (v) { return cleanStr(v, 20); }).filter(Boolean).slice(0, 3);
    if (Array.isArray(p.play)) c.play = cleanPlay(p.play);
    if (Array.isArray(p.battle)) c.battle = p.battle.filter(function (b) { return battleById(b); }).slice(0, BATTLE_KEEP);
    // v6.1 S3：ページの現在値でカードを書き直す（古いカードの AR・時間・端末・VC へ戻さない）。ページにない値は触らない
    if (p.ar !== undefined && /^\d{1,2}$/.test(String(p.ar)) && +p.ar >= 1 && +p.ar <= 60) c.ar = String(+p.ar);
    var hm = /^(\d{1,2}:\d{2})\s*[–〜~\-]\s*(?:翌)?(\d{1,2}:\d{2})$/.exec(String(p.hours || ''));
    if (hm) { c.timeStart = hm[1].length === 4 ? '0' + hm[1] : hm[1]; c.timeEnd = hm[2] === '24:00' ? '00:00' : (hm[2].length === 4 ? '0' + hm[2] : hm[2]); c.timeShow = true; }
    if (typeof p.platform === 'string' && p.platform) { var dv = p.platform.split(/[・\/、,\s]+/).filter(function (d) { return CARD_DEVICES.indexOf(d) >= 0; }); if (dv.length) c.devices = CARD_DEVICES.filter(function (d) { return dv.indexOf(d) >= 0; }); }
    if (p.vc !== undefined) { var vk = Object.keys(VC_JA).filter(function (k) { return VC_JA[k] === p.vc; })[0]; if (vk) c.vc = vk; }
    // v6.1：プロフィールタグ（likes）はマイページだけで扱う。カードのタグへは書かない（tagList は互換のため受け取るだけ）
    void all;
    c.sample = false;
    return c;
  }
  var CARD_GENDER = { female: '女性', male: '男性', other: 'その他' };
  function cardAgeBand(a) {
    if (!a || typeof a !== 'object' || a.mode === 'hidden') return '';
    var d = a.mode === 'exact' ? Math.floor((parseInt(a.value, 10) || 0) / 10) * 10 : parseInt(a.decade, 10) || 0;
    if (a.mode === 'adult') return '20歳以上';
    if (d < 10) return ''; if (d >= 50) return '50代以上'; return d + '代';
  }
  function cardToProfile(card) {
    var c = card && typeof card === 'object' ? card : {}, out = {};
    if (c.sample === true) return out;   // 見本のカードは取り込まない
    if (c.name) out.name = cleanStr(c.name, 24);
    if (c.bio) out.headline = cleanHeadline(c.bio);
    if (Array.isArray(c.oshi) && c.oshi.length) out.oshi = c.oshi.map(function (v) { return cleanStr(v, 20); }).filter(Boolean).slice(0, 8);
    if (Array.isArray(c.play) && c.play.length) out.play = cleanPlay(c.play);
    // v6.1：カードのタグからプロフィールタグ（likes）を作らない（本人がマイページで選ぶ）
    if (c.timeShow && /^\d{1,2}:\d{2}$/.test(c.timeStart || '') && /^\d{1,2}:\d{2}$/.test(c.timeEnd || '')) out.hours = c.timeStart + '–' + c.timeEnd;
    if (Array.isArray(c.devices) && c.devices.length) out.platform = c.devices.join('・');
    if (VC_JA[c.vc]) out.vc = VC_JA[c.vc];
    if (Array.isArray(c.favorites) && EL_JA[c.favorites[0]]) { out.element = EL_JA[c.favorites[0]]; out.elements = c.favorites.filter(function (k) { return EL_JA[k]; }).map(function (k) { return EL_JA[k]; }); }
    if (EL_JA[c.accent]) out.cardElement = c.accent;   // カードのテーマ元素（ページの元素カラーが連動）
    // 第30回：カードで入れた冒険ランク・戦闘スタイル・年代・性別も引き継ぐ（年代・性別はページでは非公開のまま。公開は本人が星縁で選ぶ）
    if (/^\d{1,2}$/.test(String(c.ar || '')) && +c.ar >= 1 && +c.ar <= 60) out.ar = String(+c.ar);
    if (Array.isArray(c.battle) && c.battle.length) { var bt = c.battle.filter(function (b) { return battleById(b); }).slice(0, BATTLE_KEEP); if (bt.length) out.battle = bt; }
    var band = cardAgeBand(c.age); if (band) out.age = band;
    if (CARD_GENDER[c.gender]) out.gender = CARD_GENDER[c.gender];
    // 第31回：MBTI（自己申告。元素診断とは別）と、カードのデザイン（夜→夜紺・白銀→白銀）をページの初期テーマに
    if (/^[EI][SN][TF][JP]$/.test(String(c.mbti || ''))) out.mbti = c.mbti;
    if (typeof c.theme === 'string' && c.theme) out.pageTheme = c.theme === 'silver' ? 'silver' : 'night';
    return out;
  }
  function setShared(state, actor, id, patch) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    var x = patch || {};
    if ('name' in x) { var n = cleanStr(x.name, 24); if (!n) return { state: state, ok: false, error: 'name' }; p.name = n; }
    if ('headline' in x) p.headline = cleanHeadline(x.headline);
    if ('oshi' in x) p.oshi = (Array.isArray(x.oshi) ? x.oshi : []).map(function (v) { return cleanStr(v, 20); }).filter(Boolean).slice(0, 8);
    if ('oshiNotes' in x || 'oshi' in x) p.oshiNotes = cleanOshiNotes('oshiNotes' in x ? x.oshiNotes : p.oshiNotes, p.oshi);
    if ('likes' in x) p.likes = cleanLikes(x.likes);
    if ('play' in x) p.play = cleanPlay(x.play);
    ['hours', 'platform', 'vc'].forEach(function (k) { if (k in x) p[k] = cleanStr(x[k], 30); });
    if ('hours' in x) p.weekday = p.hours;
    if ('element' in x && ELEMENT_KEYS[x.element]) { p.element = x.element; p.elementKey = ELEMENT_KEYS[x.element]; if (!('elements' in x)) p.elements = [x.element]; }
    // 好きな元素は複数選べる（旅人の記録と同じ）。先頭を代表（element）にする
    if ('elements' in x) {
      var els = (Array.isArray(x.elements) ? x.elements : []).filter(function (e, i, a) { return ELEMENT_KEYS[e] && a.indexOf(e) === i; }).slice(0, 7);
      p.elements = els; p.element = els[0] || ''; p.elementKey = els[0] ? ELEMENT_KEYS[els[0]] : '';
    }
    if ('genderPref' in x) p.genderPref = GENDER_PREFS[x.genderPref] ? x.genderPref : '';
    if ('cardElement' in x && ELEMENT_THEME[x.cardElement]) p.cardElement = x.cardElement;
    if ('ar' in x) p.ar = cleanStr(x.ar, 30);
    if ('mbti' in x) p.mbti = /^[EI][SN][TF][JP]$/.test(String(x.mbti || '')) ? x.mbti : '';
    if ('pageTheme' in x && (x.pageTheme === 'night' || x.pageTheme === 'silver')) { p.design = p.design || {}; p.design.theme = x.pageTheme; }
    if ('battle' in x) p.battle = (Array.isArray(x.battle) ? x.battle : []).filter(function (b) { return battleById(b); }).slice(0, BATTLE_KEEP);
    if ('age' in x && ageOk(x.age)) { p.age = x.age || ''; if (!p.age || ageMinor(p.age) || p.minor) p.agePublic = false; }
    if ('gender' in x && (!x.gender || genderOf(x.gender))) { p.gender = genderOf(x.gender); if (!p.gender) p.genderPublic = false; }
    p.cardVersion = (p.cardVersion | 0) + 1;   // 本番ではカード画像をこの版で描き直す（デモは同梱の画像のまま）
    if (p.published) p.publicVersion += 1;
    return { state: s, ok: true };
  }
  // 初回作成：4段階のどこまで済んだか。最後に公開して完了（作り込みは後から）
  var SETUP_STEPS = ['basic', 'likes', 'welcome', 'design'];
  // 第35回：opts.skipSocial＝交流の設定を「あとで設定する」にした人。ページは公開できるが「今日の星縁」には載せない（本人があとで有効にする）
  function completeSetup(state, actor, id, opts) {
    if (actor !== id) return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = s.people[id];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    if (!p.name) return { state: state, ok: false, error: 'name' };
    if (opts && opts.skipSocial === true && !p.setupDone) p.recommend = false;
    // 追補v2 §2：はじめて公開する新しいページは「紹介・おすすめへの掲載」を既定で ON（あとで設定から変えられる）。
    //   一度でも公開したことがあるページ（joinedAt あり）は、本人が選んだ掲載の設定を変えない
    var fresh = !p.published && !p.joinedAt;
    if (fresh && !(opts && opts.skipSocial === true)) { p.listed = true; p.recommend = true; }
    if (fresh && p.ptagsShow === undefined) p.ptagsShow = true;   // 登録したタグも既定で公開（本人が一度でも選んだ表示は変えない）
    p.setupDone = true; var first = !p.published; p.published = true; p.publicVersion += 1;
    if (first && !p.joinedAt) p.joinedAt = tokyoDay();
    return { state: s, ok: true, first: first };
  }
  // 第12回：本人だけが見られる集計（ページ閲覧・共感・仲良くしたい）。誰が見たか（足あと）は残さない
  function recordView(state, viewer, id, day) {
    var p = state.people[id];
    if (!p || !p.published || p.suspended || viewer === id) return { state: state, ok: false };
    var d = day || tokyoDay(), v = (state.views && state.views[id]) || { n: 0, by: {} }, key = viewer || 'guest';
    if (key !== 'guest' && v.by && v.by[key] === d) return { state: state, ok: false };
    var s = clone(state); s.views = s.views || {}; var nv = s.views[id] = { n: (v.n | 0) + 1, by: Object.assign({}, v.by) };
    if (key !== 'guest') nv.by[key] = d;   // 1日1回だけ数えるための印。画面には出さない
    return { state: s, ok: true };
  }
  function pageStats(state, actor, id) {
    if (actor !== id || !state.people[id]) return null;
    var hearts = {}, stars = {};
    (state.hearts || []).forEach(function (h) { if (h.to === id) hearts[h.from] = 1; });
    (state.starTransfers || []).forEach(function (t) { if (t.to === id) stars[t.from] = 1; });
    return { views: ((state.views || {})[id] || {}).n | 0, hearts: Object.keys(hearts).length, stars: Object.keys(stars).length };
  }
  // 第12回：初期参加の記念の証（診断の証・購入とは別。公開した日を記録する）
  // 第15回：「始まりの星」。公開開始から30日間に初めてページを公開した人へ、1アカウント1回（joinedAt は最初の公開日・書き換えない）。
  //   開始日・期間・名前は仮。本番は運営の承認後にサーバーの時刻で決める。Preview は 2026-12-01 開始として扱う
  var LAUNCH_DATE = '2026-12-01', MEMORIAL_DAYS = 30, MEMORIAL_NAME = '始まりの星';
  var EARLY_UNTIL = (function () { var d = new Date(LAUNCH_DATE + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + MEMORIAL_DAYS - 1); return d.toISOString().slice(0, 10); })();
  function memorialFor(state, viewer, owner) {
    var p = state.people[owner];
    if (!p || !p.joinedAt || p.joinedAt < LAUNCH_DATE || p.joinedAt > EARLY_UNTIL) return null;
    if (viewer !== owner && (!p.published || p.suspended || (viewer && blockedEither(state, viewer, owner)))) return null;
    return { kind: 'early', label: MEMORIAL_NAME, day: p.joinedAt };
  }
  // reactions：ハート・スター・届いたリアクション・旅の仲間（相互スター）・X への導線。検索とは切り離す
  var PHASE1 = ['card', 'share', 'profile', 'mypage', 'proofs', 'eti_type_report', 'compat', 'safety', 'reactions', 'setup'];
  var PHASE2 = ['eti_individual', 'discovery', 'advanced_search', 'search', 'resonance', 'cosmetics', 'draw', 'badges', 'interaction'];
  function featureOn(state, key) {
    if (PHASE1.indexOf(key) >= 0) return true;
    if (PHASE2.indexOf(key) >= 0) return !!(state && state.phase2Preview);
    return false;
  }
  function setPhase2Preview(state, on) { var s = clone(state); s.phase2Preview = !!on; return { state: s, ok: true }; }

  // ---------- 証（診断エンブレム） ----------
  var PROOF_TIERS = ['diagnosed', 'analyzed', 'complete'];
  var PROOF_TIER_JA = { diagnosed: '診断済み', analyzed: '解析', complete: '完全解析' };
  function initialProofs(m) { var out = {}; Object.keys(m || {}).forEach(function (k) { if (Array.isArray(m[k])) out[k] = m[k].filter(function (x) { return typeof x === 'string'; }); }); return out; }
  // 記録の購入状態から段階を決める（complete は解析の上位。解析なしの complete は認めない）
  function proofTier(rec) { if (!rec) return ''; return rec.insight && rec.complete ? 'complete' : rec.insight ? 'analyzed' : 'diagnosed'; }
  // 第16回：証の画像はここだけで決める。元素診断（ETI）は3段階（record／awakened／complete）、邪眼診断（DTI）も第17回から3段階（完全解析は jagan/complete）。
  //   段階は proofTier で決まった値だけを渡す（画面の都合で上げない）。旧呼び出しの真偽値は true＝解析・false＝診断済みとして読む。
  //   不明な元素は従来どおり風の章。complete の画像が無い場合に解析の画像へ黙って戻さない（ビルドとテストで欠落を検出する）
  var EMBLEM_DIR = { element: '/assets/emblems/2026-autumn/', jagan: '/assets/emblems/jagan/' };
  var EMBLEM_STAGE = { element: { diagnosed: 'record', analyzed: 'awakened', complete: 'complete' }, jagan: { diagnosed: 'record', analyzed: 'awakened', complete: 'complete' } };
  function emblemPath(kind, element, tier) {
    var k = kind === 'jagan' ? 'jagan' : 'element';
    var t = tier === true ? 'analyzed' : (tier === false || tier == null || tier === '') ? 'diagnosed' : tier;
    var st = EMBLEM_STAGE[k][t] || 'record';
    return EMBLEM_DIR[k] + st + '/' + (ELEMENT_KEYS[element] || 'anemo') + '.png';
  }
  // 第12回：ETI の国（元素診断の結果の一部。英字は元素2字＋武器2字＋「-」＋国1字）
  var NATION_CODE = { 'モンド': 'M', '璃月': 'L', '稲妻': 'I', 'スメール': 'S', 'フォンテーヌ': 'F', 'ナタ': 'N', 'スネージナヤ': 'Z', 'ナドクライ': 'D' };
  var NATION_MEANING = { 'モンド': '自由', '璃月': '契約', '稲妻': '永遠', 'スメール': '知恵', 'フォンテーヌ': '正義', 'ナタ': '戦争', 'スネージナヤ': '慈愛', 'ナドクライ': '月光' };
  function fullTypeCode(code, nation) { return code ? code + (NATION_CODE[nation] ? '-' + NATION_CODE[nation] : '') : ''; }
  function proofOf(rec) {
    return { record: rec.id, kind: rec.kind === 'jagan' ? 'jagan' : 'element', element: rec.element, label: rec.label, code: rec.code, nation: NATION_CODE[rec.nation] ? rec.nation : '', date: rec.date, tier: proofTier(rec) };
  }
  // 本人だけが公開する証を選べる。自分の記録にあるものだけ
  function setProofPublic(state, actor, owner, records, recordId, on) {
    if (actor !== owner) return { state: state, ok: false, error: 'forbidden' };
    if (!(records || []).some(function (r) { return r.id === recordId; })) return { state: state, ok: false, error: 'not_found' };
    var s = clone(state), cur = (s.proofPublic[owner] || []).filter(function (x) { return x !== recordId; });
    if (on) cur.push(recordId);
    s.proofPublic[owner] = cur;
    return { state: s, ok: true };
  }
  // 第11回：今回紹介する証を一つ選ぶ（本人だけ・自分の記録にある証だけ）。空にすると自動
  function setProofMain(state, actor, owner, records, recordId) {
    if (actor !== owner) return { state: state, ok: false, error: 'forbidden' };
    if (recordId && !(records || []).some(function (r) { return r.id === recordId; })) return { state: state, ok: false, error: 'not_found' };
    var s = clone(state); s.proofMain = Object.assign({}, s.proofMain || {}); s.proofMain[owner] = recordId || '';
    if (recordId && !isProofPublic(s, owner, recordId)) s.proofPublic[owner] = (s.proofPublic[owner] || []).concat([recordId]);   // 紹介する証は公開にする
    return { state: s, ok: true };
  }
  // 見せる証の一覧（proofsFor の結果）から、主役の一つと「ほかの証」に分ける。選んだ証が見えない時は、元素診断の段階の高いもの
  var TIER_RANK = { diagnosed: 1, analyzed: 2, complete: 3 };
  function splitProofs(state, owner, list) {
    var pick = ((state.proofMain || {})[owner]) || '', main = null;
    list.forEach(function (x) { if (x.record === pick) main = x; });
    if (!main) list.forEach(function (x) { if (!main || (x.kind === 'element' && main.kind !== 'element') || (x.kind === main.kind && (TIER_RANK[x.tier] || 0) > (TIER_RANK[main.tier] || 0))) main = x; });
    return { main: main, others: list.filter(function (x) { return x !== main; }) };
  }
  function isProofPublic(state, owner, recordId) { return (state.proofPublic[owner] || []).indexOf(recordId) >= 0; }
  // 見る人に出す証。本人は全件（公開の印つき）。他の人には公開を選んだものだけ。非公開・停止・ブロック中は出さない
  function proofsFor(state, viewer, owner, records) {
    var p = state.people[owner];
    if (!p) return [];
    var self = viewer === owner;
    if (!self && (!p.published || p.suspended)) return [];
    if (!self && viewer && blockedEither(state, viewer, owner)) return [];
    return (records || []).filter(function (r) { return self || isProofPublic(state, owner, r.id); }).map(function (r) {
      var x = proofOf(r); x.public = isProofPublic(state, owner, r.id); return x;
    });
  }
  // 証を見た人が自分で進める先（既存商品・既存価格のまま。自分の記録の状態で変わる）
  function proofNextStep(proof, viewerRecords) {
    var kind = proof.kind, mine = (viewerRecords || []).filter(function (r) { return (r.kind === 'jagan' ? 'jagan' : 'element') === kind; });
    if (!mine.length) return { step: 'diagnose', kind: kind, href: kind === 'jagan' ? '/jagan/' : '/' };
    var best = mine.map(proofTier).sort(function (a, b) { return PROOF_TIERS.indexOf(b) - PROOF_TIERS.indexOf(a); })[0];
    if (best === 'diagnosed') return { step: 'analyze', kind: kind, product: kind === 'jagan' ? 'jagan_insight' : 'self_insight', priceJPY: PRODUCTS[kind === 'jagan' ? 'jagan_insight' : 'self_insight'].priceJPY };
    if (best === 'analyzed') { var cp = kind === 'jagan' ? 'jagan_complete' : 'self_complete'; return { step: 'complete', kind: kind, product: cp, priceJPY: PRODUCTS[cp].priceJPY }; }
    return { step: 'done', kind: kind };
  }

  // ---------- ETI特性レポート（タイプ共通・500円） ----------
  var TYPE_CODE_RE = /^(PY|HY|CR|EL|AN|GE|DE)(SW|CM|PL|CT|BW)$/;
  function typeReportOwned(state, buyer, code) {
    return (state.typeReports || []).some(function (x) { return x.buyer === buyer && x.typeCode === code && x.status === 'paid'; });
  }
  // その人の公開プロフィールから買えるか。公開しているタイプ（表示の許可あり・診断で確かめたもの）だけ
  function typeReportOffer(state, viewer, subject) {
    var p = state.people[subject];
    if (!p) return { ok: false, reason: 'not_found' };
    var self = viewer === subject;
    if (!self && (!p.published || p.suspended)) return { ok: false, reason: 'unpublished' };
    if (viewer && !self && blockedEither(state, viewer, subject)) return { ok: false, reason: 'blocked' };
    var e = etiOf(state, subject), code = p.diagnosis && p.diagnosis.typeCode;
    if (!self && !(e.consent && e.consent.show)) return { ok: false, reason: 'hidden' };
    if (!code || !TYPE_CODE_RE.test(code)) return { ok: false, reason: 'no_type' };
    if (e.source === 'self') return { ok: true, code: code, sellable: false, reason: 'self_selected' };
    if (!e.source) return { ok: true, code: code, sellable: false, reason: 'no_diagnosis' };
    var owned = !!viewer && typeReportOwned(state, viewer, code);
    return { ok: true, code: code, sellable: true, owned: owned, priceJPY: PRODUCTS.eti_type_report.priceJPY, needsLogin: !viewer };
  }
  function typeReportStart(state, buyer, subject, opId) {
    if (!buyer || !state.people[buyer]) return { state: state, ok: false, error: 'auth' };
    var o = typeReportOffer(state, buyer, subject);
    if (!o.ok) return { state: state, ok: false, error: o.reason };
    if (!o.sellable) return { state: state, ok: false, error: o.reason };
    if (o.owned) return { state: state, ok: false, error: 'owned', code: o.code };
    var pend = state.typeReports.filter(function (x) { return x.buyer === buyer && x.typeCode === o.code && x.status === 'pending'; })[0];
    if (pend) return { state: state, ok: true, pending: true, purchase: pend };
    var s = clone(state);
    if (seenOp(s, opId)) return { state: state, ok: true, duplicate: true };
    var p = { id: nextId(s, 'tr_'), buyer: buyer, typeCode: o.code, via: subject, status: 'pending', amountJPY: PRODUCTS.eti_type_report.priceJPY };
    s.typeReports.push(p);
    return { state: s, ok: true, purchase: p };
  }
  // 支払通知（検証済みとして渡される想定）。同じタイプを別の手続きで買い終えていたら、二重の請求として返金扱い
  function typeReportConfirm(state, purchaseId, eventId, amountJPY) {
    var s = clone(state);
    if (eventId && s.processedEvents.indexOf(eventId) >= 0) return { state: state, ok: true, duplicate: true };
    var p = s.typeReports.filter(function (x) { return x.id === purchaseId; })[0];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    if (amountJPY !== p.amountJPY) return { state: state, ok: false, error: 'amount_mismatch' };
    if (eventId) s.processedEvents.push(eventId);
    if (p.status === 'paid') return { state: s, ok: true, duplicate: true, purchase: p };
    if (p.status !== 'pending') return { state: s, ok: false, error: p.status };
    if (typeReportOwned(s, p.buyer, p.typeCode)) { p.status = 'refund_due'; p.refundReason = 'duplicate'; return { state: s, ok: false, error: 'owned', purchase: p }; }
    p.status = 'paid';
    return { state: s, ok: true, purchase: p };
  }
  function typeReportCancel(state, purchaseId, actor) {
    var s = clone(state), p = s.typeReports.filter(function (x) { return x.id === purchaseId; })[0];
    if (!p || p.buyer !== actor) return { state: state, ok: false, error: 'forbidden' };
    if (p.status !== 'pending') return { state: state, ok: false, error: 'not_pending' };
    p.status = 'canceled';
    return { state: s, ok: true };
  }
  // 閲覧の可否：買ったタイプだけ。タイプ共通の内容なので、相手が後で非公開にしても購入者は読める
  function canReadTypeReport(state, viewer, code) { return !!viewer && typeReportOwned(state, viewer, code); }
  function typeReportsOf(state, buyer) { return (state.typeReports || []).filter(function (x) { return x.buyer === buyer && x.status === 'paid'; }).map(function (x) { return x.typeCode; }); }

  // ---------- 計測（設計だけ。本文・診断の数値・相手の ID・非公開情報は送らない） ----------
  var EVENTS = ['card_created', 'card_shared', 'profile_view', 'profile_created', 'eti_preview', 'eti_checkout', 'eti_purchase', 'compatibility_purchase', 'discovery_search', 'subscription_started', 'badge_unlocked', 'cosmetic_purchase', 'proof_view', 'proof_cta', 'type_report_view', 'type_report_checkout', 'type_report_purchase', 'diagnosis_click', 'analysis_click', 'compat_view', 'block_added', 'theme_changed', 'template_applied', 'profile_published', 'heart_sent', 'star_sent', 'companion_made', 'x_contact_click', 'icebreaker_copy', 'setup_step', 'setup_done', 'card_imported', 'share_open', 'archive_view', 'report_open', 'intro_composed', 'mood_set', 'highlights_set', 'common_view', 'together_set', 'talk_copy', 'visitor_card_cta', 'proof_main_set', 'links_saved', 'party_lead',
    // 第15回：集客と購入の循環を測る（名前・回答・生データ・UID は送らない。投稿の完了とボタンのクリックは別）
    'view_public_profile', 'share_intent_click', 'sign_up_completed', 'diagnosis_completed', 'product_preview', 'checkout_started', 'purchase_confirmed', 'invite_created', 'invite_accepted', 'pair_eligible', 'pair_report_viewed', 'reaction_sent', 'mutual_star', 'contact_outbound', 'return_visit',
    // つながり v2：紹介の表示 → プロフィール → 相性の入口（見本・購入開始・確定は既存の名前）
    'intro_shown', 'intro_profile_open', 'pair_entry_open',
    // つながり v3.2：X のボタンが見えた・相性の入口が見えた（どの画面か＝placement）
    'x_contact_shown', 'pair_entry_shown',
    // 未診断の本人への元素診断の案内：実際に見えた時に1回（押した時は既存の diagnosis_click）
    'diagnosis_cta_view'];
  var EVENT_PARAMS = ['product', 'tier', 'mode', 'kind', 'value_jpy', 'source', 'placement'];
  // GA4 へ送る出来事（指示書 v3.0 §12）。ここに無いものは送らない。名前・X のアカウント・自己紹介・回答・URL は、値の候補を決め打ちにして入り込めないようにする
  //   反応の別名（reaction_sent・mutual_star など）は同じ操作の二重の記録なので送らない
  var SENT_EVENTS = { intro_shown: 'sc_intro_view', intro_profile_open: 'sc_profile_open', x_contact_shown: 'sc_x_view', x_contact_click: 'sc_x_open', heart_sent: 'sc_heart_sent', star_sent: 'sc_star_sent', companion_made: 'sc_companion_made', pair_entry_shown: 'sc_pair_cta_view', pair_entry_open: 'sc_pair_cta_click', pair_eligible: 'sc_pair_quote_view', product_preview: 'sc_pair_detail_view', checkout_started: 'sc_pair_checkout_start', purchase_confirmed: 'sc_pair_purchase_confirmed', diagnosis_cta_view: 'sc_diagnosis_cta_view', diagnosis_click: 'sc_diagnosis_start', diagnosis_completed: 'sc_diagnosis_complete', return_visit: 'sc_return_visit' };
  var SENT_VALUES = { source: ['connect', 'intro', 'react', 'mates', 'mutual', 'p', 'me', 'compat', 'sample', 'confirm', 'boot', 'seien_mypage_undiagnosed', 'seien_connect_undiagnosed'], kind: ['new', 'reply', 'element', 'next_day', 'within_7days', 'later'], product: ['member_report', 'pair_report'], placement: ['intro', 'received', 'sent', 'mates', 'mutual', 'profile'] };
  function sentEvent(e) {
    if (!e || !SENT_EVENTS[e.name]) return null;
    var p = {}; Object.keys(SENT_VALUES).forEach(function (k) { var v = e.params[k]; if (k === 'kind' && /^reason_/.test(v || '')) v = 'new'; if (SENT_VALUES[k].indexOf(v) >= 0) p[k] = v; });
    if (typeof e.params.value_jpy === 'number') p.value_jpy = e.params.value_jpy;
    return { name: SENT_EVENTS[e.name], params: p };
  }
  function eventPayload(name, params) {
    if (EVENTS.indexOf(name) < 0) return null;
    var out = {};
    Object.keys(params || {}).forEach(function (k) { if (EVENT_PARAMS.indexOf(k) >= 0 && (typeof params[k] === 'string' || typeof params[k] === 'number')) out[k] = params[k]; });
    return { name: name, params: out };
  }

  // ======================================================================
  // 第36回：相手が共有した解析（shared_basic / shared_full）と背景・注文・納品（Preview 専用アダプター）
  //   本番のサーバーが無い間、同じ規則をここに置く（画面と API は同じ関数を使う）。実決済・実DBには繋がない。
  //   既存の自己解析・完全解析（self_insight / self_complete）、ETI特性レポート、旧 eti_insight / eti_deep の権利は変えない。
  // ======================================================================
  var SHARE_TERMS_VERSION = 'SEIEN-SHARE-0.1';
  // 価格はテスト仮説（確定価格ではない）。0 は「未設定＝新規販売しない」
  var SHARED_PRODUCTS = {
    shared_basic: { ja: '共有された通常解析', short: '通常解析', priceJPY: 1000, priceNote: '仮（テスト仮説の税込価格）', bgStage: 3, flag: 'shared_basic', chapters: 'detail' },
    shared_full: { ja: '共有された完全解析', short: '完全解析', priceJPY: 0, priceNote: '未設定（差額の決まりが決まるまで販売しない）', bgStage: 4, flag: 'shared_full', chapters: 'deep' },
  };
  // サーバーのフラグ（Preview の初期値）。新商品を止めても、既存のETI販売・既購入者の再読・入金照合は止めない
  var FLAG_KEYS = ['connections', 'shared_basic', 'shared_full', 'pair_paid', 'pair_detail', 'pilot_allowlist', 'checkout_enabled', 'past_bg', 'shop'];
  var FLAG_DEFAULTS = { connections: true, shared_basic: true, shared_full: false, pair_paid: false, pair_detail: false, pilot_allowlist: true, checkout_enabled: true, past_bg: true, shop: true };
  // 第38回：Preview のテスト価格（実売の価格ではない）。実売の価格が未設定（0）の商品だけに使い、画面に「テスト価格」と出す。admin で変えられる
  var TEST_PRICE_DEFAULTS = { shared_full: 2500, pair_detail: 1500 };
  var PILOT_DEFAULT = ['S6'];   // 見本の協力者（透）。架空の人物
  var RECONCILE_MIN = 15;
  function ensureCommerce(state) {
    var s = state;
    if (!s.flags) s.flags = Object.assign({}, FLAG_DEFAULTS);
    FLAG_KEYS.forEach(function (k) { if (typeof s.flags[k] !== 'boolean') s.flags[k] = FLAG_DEFAULTS[k]; });
    if (!Array.isArray(s.pilot)) s.pilot = PILOT_DEFAULT.slice();
    ['orders', 'paymentEvents', 'outbox', 'reportAccess', 'bgGrants', 'shareEvents', 'dissolved', 'metricsLog', 'purchaseFeedback'].forEach(function (k) { if (!Array.isArray(s[k])) s[k] = []; });
    if (!s.shareConsents) s.shareConsents = {};
    if (!s.editions) s.editions = {};
    if (!s.emergencyStop) s.emergencyStop = {};
    if (!s.bgChoice) s.bgChoice = {};
    if (!s.benefitSeen) s.benefitSeen = {};
    if (!s.seenRows) s.seenRows = {};
    if (!s.testPrices) s.testPrices = Object.assign({}, TEST_PRICE_DEFAULTS);
    ['selfOrders', 'selfGrants'].forEach(function (k) { if (!Array.isArray(s[k])) s[k] = []; });
    return s;
  }
  function flagOn(state, key) { var f = (state && state.flags) || FLAG_DEFAULTS; return typeof f[key] === 'boolean' ? f[key] : !!FLAG_DEFAULTS[key]; }
  function setFlag(state, actor, key, on) {
    if (FLAG_KEYS.indexOf(key) < 0) return { state: state, ok: false, error: 'flag' };
    if (actor !== 'admin') return { state: state, ok: false, error: 'forbidden' };
    var s = ensureCommerce(clone(state)); s.flags[key] = !!on; return { state: s, ok: true };
  }
  function diagElementOf(state, id) { var p = state.people[id], c = p && p.diagnosis && p.diagnosis.typeCode; return c ? TYPE_ELEMENT[c.slice(0, 2)] || '' : ''; }
  // 承認済みの版（本文は不変。内容のハッシュで識別）。store は本文の置き場（本番はサーバーだけ）
  function textHash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); }
  // 第38回：診断の記録ごとに売る。record が空・最新の記録なら store.people、過去の記録は store.history[subject][record]
  function latestRecordId(store, subject) { var r = store && store.people ? store.people[subject] : null; return r ? (r.recordId || subject + '-latest') : ''; }
  function normRec(store, subject, record) { return !record || record === latestRecordId(store, subject) ? '' : String(record); }
  function recordEntry(store, subject, record) {
    var r = normRec(store, subject, record);
    if (!r) return store && store.people ? store.people[subject] || null : null;
    return ((store && store.history) || {})[subject] ? store.history[subject][r] || null : null;
  }
  function sharedRecords(store, subject) {
    var out = [], L = store && store.people ? store.people[subject] : null;
    if (L) out.push({ id: latestRecordId(store, subject), latest: true, date: L.diagnosedAt || '', typeCode: L.typeCode || '', typeName: L.typeName || '' });
    var h = ((store && store.history) || {})[subject] || {};
    Object.keys(h).forEach(function (k) { out.push({ id: k, latest: false, date: h[k].diagnosedAt || '', typeCode: h[k].typeCode || '', typeName: h[k].typeName || '', noText: !Array.isArray(h[k].detail) || !h[k].detail.length }); });
    return out;
  }
  function editionOf(store, subject, product, record) {
    var rec = recordEntry(store, subject, record), pr = SHARED_PRODUCTS[product];
    if (!rec || !pr || !Array.isArray(rec.detail) || !rec.detail.length) return null;
    var ch = product === 'shared_full' ? rec.detail.concat(rec.deep || []) : rec.detail;
    var body = JSON.stringify(ch);
    return { subject: subject, product: product, record: normRec(store, subject, record), version: rec.ruleVersion || 'v1', hash: textHash(body), element: TYPE_ELEMENT[String(rec.typeCode || '').slice(0, 2)] || '', typeCode: rec.typeCode || '', date: rec.diagnosedAt || '' };
  }
  function consentKey(product, r) { return product + (r ? '@' + r : ''); }
  function shareConsentOf(state, subject, product, r) { var c = (state.shareConsents || {})[subject], k = consentKey(product, r || ''); return c && c[k] ? c[k] : null; }
  // 本人の確認：「この内容で共有して保存」の時だけ有効にする（通常の保存・離脱・自動保存・移行では有効にしない）
  function setShareConsent(state, store, actor, subject, product, on, opts) {
    if (actor !== subject) return { state: state, ok: false, error: 'forbidden' };
    if (!SHARED_PRODUCTS[product]) return { state: state, ok: false, error: 'product' };
    var s = ensureCommerce(clone(state)), o = opts || {}, e = etiOf(s, subject), rr = normRec(store, subject, o.record), ck = consentKey(product, rr);
    s.shareConsents[subject] = Object.assign({}, s.shareConsents[subject]);
    var cur = s.shareConsents[subject][ck];
    if (on) {
      if (o.confirmed !== true) return { state: state, ok: false, error: 'needs_confirm' };
      if (o.terms !== SHARE_TERMS_VERSION) return { state: state, ok: false, error: 'terms_version' };
      if (e.source !== 'diagnosis') return { state: state, ok: false, error: 'no_diagnosis' };
      if (e.adult !== true) return { state: state, ok: false, error: 'age' };
      var ed = editionOf(store, subject, product, rr);
      if (!ed) return { state: state, ok: false, error: 'no_edition' };
      s.shareConsents[subject][ck] = { status: 'on', version: ed.version, hash: ed.hash, terms: SHARE_TERMS_VERSION, at: (s.seq = (s.seq | 0) + 1), day: o.day || tokyoDay() };
    } else {
      s.shareConsents[subject][ck] = { status: 'off', version: cur ? cur.version : '', hash: cur ? cur.hash : '', terms: cur ? cur.terms : '', at: (s.seq = (s.seq | 0) + 1), day: o.day || tokyoDay(), declined: !cur };
      // 未決済の注文は失効（入金済みは影響なし）
      s.orders.forEach(function (x) { if (x.subject === subject && x.product === product && (x.record || '') === rr && x.status === 'pending') { x.status = 'expired'; x.reason = 'consent_revoked'; } });
    }
    s.shareEvents.push({ who: subject, product: product, record: rr, on: !!on, terms: SHARE_TERMS_VERSION, seq: s.seq });
    return { state: s, ok: true, consent: s.shareConsents[subject][ck] };
  }
  // 共有の確認が必要か（再診断・章の追加＝版が変わった時は確認し直す。完全版から通常版へ許可を広げない）
  function shareNeedsReview(state, store, subject, product, record) {
    var rr = normRec(store, subject, record), c = shareConsentOf(state, subject, product, rr), ed = editionOf(store, subject, product, rr);
    if (!c || c.status !== 'on') return false;
    return !ed || ed.hash !== c.hash || c.terms !== SHARE_TERMS_VERSION;
  }
  function isAdultVerified(state, id) { var p = state.people[id]; return !!p && (etiOf(state, id).adult === true || !!(state.ageVerified || {})[id]) && !p.minor && p.age !== '10代'; }
  // デモの年齢確認（本番は登録時の確認。自己申告の「20歳以上」はここに使わない）
  function demoVerifyAge(state, actor) { if (!state.people[actor]) return { state: state, ok: false, error: 'not_found' }; var s = clone(state); s.ageVerified = Object.assign({}, s.ageVerified); s.ageVerified[actor] = true; return { state: s, ok: true }; }
  function ownedShared(state, buyer, subject, product, r) {
    return (state.reportAccess || []).filter(function (a) { return a.buyer === buyer && a.subject === subject && a.product === product && (a.record || '') === (r || '') && a.status === 'active'; })[0] || null;
  }
  function sharedPriceOf(state, product) { var pr = SHARED_PRODUCTS[product]; if (!pr) return { price: 0 }; if (pr.priceJPY > 0) return { price: pr.priceJPY, test: false }; var t = ((state && state.testPrices) || {})[product] | 0; return { price: t > 0 ? t : 0, test: t > 0 }; }
  // 見積：unavailable / login / eligible / pending / owned / withdrawn。価格・既得権・追加背景・許可を一か所で決める
  function offerQuote(state, store, buyer, subject, product, records, record) {
    var s = state, pr = SHARED_PRODUCTS[product], P = s.people[subject], rr = normRec(store, subject, record);
    var out = { product: product, status: 'unavailable', reason: '', name: pr ? pr.ja : '', subject: subject, record: rr };
    if (!pr || !P) { out.reason = 'not_found'; return out; }
    var own = buyer ? ownedShared(s, buyer, subject, product, rr) || (product === 'shared_basic' ? ownedShared(s, buyer, subject, 'shared_full', rr) : null) : null;   // 完全解析は通常解析を含む（逆はない）
    if (own) { out.status = 'owned'; out.access = own; out.bg = { element: own.element, stage: SHARED_PRODUCTS[own.product].bgStage, granted: true }; return out; }
    if (buyer && blockedEither(s, buyer, subject)) { out.reason = 'blocked'; return out; }
    if (!P.published || P.suspended) { out.reason = 'unpublished'; return out; }
    if ((s.emergencyStop || {})[subject]) { out.reason = 'stopped'; return out; }
    if (!flagOn(s, pr.flag) || !flagOn(s, 'connections')) { out.reason = 'flag'; return out; }
    if (flagOn(s, 'pilot_allowlist') && (s.pilot || []).indexOf(subject) < 0) { out.reason = 'not_pilot'; return out; }
    var c = shareConsentOf(s, subject, product, rr), ed = editionOf(store, subject, product, rr);
    if (!recordEntry(store, subject, rr)) { out.reason = 'no_record'; return out; }
    if (!ed) { out.reason = 'no_text'; return out; }
    if (!c || c.status !== 'on') { out.reason = c && c.status === 'off' && !c.declined ? 'withdrawn' : 'no_consent'; if (out.reason === 'withdrawn') out.status = 'withdrawn'; return out; }
    if (!ed || ed.hash !== c.hash || c.terms !== SHARE_TERMS_VERSION) { out.reason = 'needs_review'; return out; }
    var pz = sharedPriceOf(s, product);
    if (!(pz.price > 0)) { out.reason = 'no_price'; return out; }
    if (!isAdultVerified(s, subject)) { out.reason = 'age_subject'; return out; }
    out.priceJPY = pz.price; out.fullJPY = pz.price; out.testPrice = !!pz.test; out.priceNote = pz.test ? 'テスト価格（Preview。実売の価格は未設定）' : pr.priceNote; out.taxIncluded = true; out.edition = ed;
    // 通常→完全の差額（同じ人・同じ記録の通常解析を持つ時だけ。返金済みは対象外）
    if (product === 'shared_full' && buyer) { var bo = ownedShared(s, buyer, subject, 'shared_basic', rr); if (bo) { var bp = (s.orders || []).filter(function (x) { return x.id === bo.order; })[0]; var paidB = bp ? bp.amountJPY : sharedPriceOf(s, 'shared_basic').price; out.upgrade = true; out.priceJPY = Math.max(0, pz.price - paidB); } }
    var caps = bgCaps(s, buyer || '', records || null);   // 本人の診断元素の段階も含めて「解放済み」を判定する
    var bgOn = !rr || flagOn(s, 'past_bg');   // 過去の記録の背景特典は設定で切り替え（Preview は両方を試す）
    out.bg = bgOn ? { element: ed.element, stage: pr.bgStage, granted: false, already: (caps[ed.element] || 1) >= pr.bgStage } : { element: ed.element, stage: 0, none: true };
    if (!buyer || !s.people[buyer]) { out.status = 'login'; return out; }
    if (buyer === subject) { out.status = 'unavailable'; out.reason = 'self'; return out; }
    if (s.people[buyer].suspended) { out.reason = 'buyer_suspended'; return out; }
    if (!isAdultVerified(s, buyer)) { out.reason = 'age_buyer'; return out; }   // 先行販売は成人確認済みの購入者だけ（未成年・年齢不明は別途承認まで）
    var pend = (s.orders || []).filter(function (x) { return x.buyer === buyer && x.subject === subject && x.product === product && (x.record || '') === rr && x.status === 'pending'; })[0];
    if (pend) { out.status = 'pending'; out.order = pend; return out; }
    if (!flagOn(s, 'checkout_enabled')) { out.reason = 'checkout_off'; return out; }
    out.status = 'eligible';
    out.chapters = (product === 'shared_full' ? store.chapters.detail.concat(store.chapters.deep) : store.chapters.detail).map(function (x) { return x.title; });
    return out;
  }
  // 注文：同じ人・同じ商品の進行中注文があれば同じ注文を返す（再タップ・連打で増やさない）。金額はサーバーの見積から
  function createOrder(state, store, buyer, subject, product, idemKey, record) {
    var s = ensureCommerce(clone(state));
    var dup = idemKey && s.orders.filter(function (x) { return x.idem === idemKey; })[0];
    if (dup) return { state: state, ok: true, order: dup, duplicate: true };
    var q = offerQuote(s, store, buyer, subject, product, null, record);
    if (q.status === 'pending') return { state: state, ok: true, order: q.order, duplicate: true };
    if (q.status !== 'eligible') return { state: state, ok: false, error: q.status === 'owned' ? 'owned' : q.reason || q.status };
    var o = { id: nextId(s, 'ord_'), buyer: buyer, subject: subject, product: product, edition: q.edition.version, hash: q.edition.hash, element: q.edition.element, amountJPY: q.priceJPY, currency: 'JPY', env: 'test', status: 'pending', idem: idemKey || '', createdSeq: s.seq, createdMin: (state.clockMin | 0), record: q.record || '', upgrade: !!q.upgrade, bgStage: q.bg && !q.bg.none ? q.bg.stage : 0, testPrice: !!q.testPrice };
    s.orders.push(o);
    return { state: s, ok: true, order: o };
  }
  // 検証済みの支払通知（Preview はテスト用の通知だけ）。重複・逆順・金額不一致・撤回競合をここで止める。本文権限と背景付与は同じ処理で確定
  function paymentEvent(state, store, ev) {
    var s = ensureCommerce(clone(state)), e = ev || {};
    if (!e.id) return { state: state, ok: false, error: 'event_id' };
    if (s.paymentEvents.some(function (x) { return x.id === e.id; })) return { state: state, ok: true, duplicate: true };
    s.paymentEvents.push({ id: e.id, type: e.type, order: e.order, amountJPY: e.amountJPY, currency: e.currency, env: e.env, seq: (s.seq = (s.seq | 0) + 1) });
    var o = s.orders.filter(function (x) { return x.id === e.order; })[0];
    if (!o) { s.outbox.push({ kind: 'alert', reason: 'unknown_order', event: e.id, tries: 0 }); return { state: s, ok: false, error: 'not_found' }; }
    if (e.env !== o.env) return { state: s, ok: false, error: 'env' };
    if (e.type === 'refunded') return refundOrder(s, o.id, 'payment_refunded');
    if (e.type !== 'paid') return { state: s, ok: true, ignored: true };
    if (e.amountJPY !== o.amountJPY || e.currency !== o.currency) { o.flag = 'amount_mismatch'; s.outbox.push({ kind: 'alert', reason: 'amount_mismatch', order: o.id, tries: 0 }); return { state: s, ok: false, error: 'amount_mismatch' }; }
    if (o.status === 'fulfilled' || o.status === 'paid') return { state: s, ok: true, duplicate: true, order: o };
    if (o.status === 'refunded') return { state: s, ok: false, error: 'refunded' };
    // 入金の前に共有が止まった・失効した注文：納品せず返金の要対応へ
    if (o.status === 'expired' || o.status === 'canceled') { o.status = 'refund_due'; o.reason = o.reason || 'expired_before_paid'; s.outbox.push({ kind: 'alert', reason: 'paid_after_expiry', order: o.id, tries: 0 }); return { state: s, ok: false, error: 'refund_due' }; }
    o.status = 'paid'; o.paidMin = (state.clockMin | 0);
    var r = fulfillOrder(s, store, o.id);
    return { state: r.state, ok: r.ok, order: r.order, error: r.error };
  }
  // 納品（本文の権利＋背景の付与＋計測用の出力）。一つの処理で確定し、二重に付与しない
  function fulfillOrder(state, store, orderId) {
    var s = ensureCommerce(state === undefined ? state : state), o = s.orders.filter(function (x) { return x.id === orderId; })[0];
    if (!o) return { state: state, ok: false, error: 'not_found' };
    if (o.status === 'fulfilled') return { state: s, ok: true, duplicate: true, order: o };
    if (o.status !== 'paid') return { state: s, ok: false, error: o.status };
    if (s.reportAccess.some(function (a) { return a.order === o.id; })) { o.status = 'fulfilled'; return { state: s, ok: true, duplicate: true, order: o }; }
    var rec = recordEntry(store, o.subject, o.record), ed = editionOf(store, o.subject, o.product, o.record);
    if (!rec || !ed) { s.outbox.push({ kind: 'deliver', order: o.id, tries: 1, error: 'edition_missing' }); return { state: s, ok: false, error: 'edition_missing', order: o }; }
    // 購入時の版の本文を保存（承認済み本文は不変。最新版で代用しない）
    var key = o.subject + ':' + o.product + ':' + (o.record ? o.record + ':' : '') + o.hash;
    if (!s.editions[key]) {
      if (ed.hash !== o.hash) { s.outbox.push({ kind: 'deliver', order: o.id, tries: 1, error: 'edition_changed' }); return { state: s, ok: false, error: 'edition_changed', order: o }; }
      s.editions[key] = { chapters: clone(o.product === 'shared_full' ? rec.detail.concat(rec.deep || []) : rec.detail), version: ed.version };
    }
    s.reportAccess.push({ id: 'acc_' + o.id, order: o.id, buyer: o.buyer, subject: o.subject, product: o.product, record: o.record || '', edition: o.hash, element: o.element, status: 'active' });
    var bst = typeof o.bgStage === 'number' ? o.bgStage : SHARED_PRODUCTS[o.product].bgStage;
    if (bst > 0) s.bgGrants.push({ id: 'bg_' + o.id, order: o.id, buyer: o.buyer, element: o.element, stage: bst, status: 'active' });
    o.status = 'fulfilled';
    s.outbox.push({ kind: 'metric', name: 'fulfilled', order: o.id, done: true });
    return { state: s, ok: true, order: o };
  }
  // 返金：その注文だけを無効にする（他の注文由来の背景は残る）。共有の停止と返金は別
  function refundOrder(state, orderId, reason) {
    var s = ensureCommerce(state), o = s.orders.filter(function (x) { return x.id === orderId; })[0];
    if (!o) return { state: state, ok: false, error: 'not_found' };
    if (o.status === 'refunded') return { state: s, ok: true, duplicate: true, order: o };
    o.status = 'refunded'; o.reason = reason || 'refund';
    s.reportAccess.forEach(function (a) { if (a.order === o.id) a.status = 'refunded'; });
    s.bgGrants.forEach(function (g) { if (g.order === o.id) g.status = 'refunded'; });
    return { state: s, ok: true, order: o };
  }
  function adminRefund(state, actor, orderId) { if (actor !== 'admin') return { state: state, ok: false, error: 'forbidden' }; return refundOrder(ensureCommerce(clone(state)), orderId, 'admin'); }
  // 照合（5分ごとの想定）：入金済み未納品を納品し直す。15分超過・金額不一致・権限の片落ちは要対応の一覧へ。何度実行しても再課金しない
  function reconcile(state, store, nowMin) {
    var s = ensureCommerce(clone(state)), fixed = [], alerts = [];
    s.orders.forEach(function (o) {
      if (o.status === 'paid') { var r = fulfillOrder(s, store, o.id); if (r.ok) fixed.push(o.id); else if ((nowMin | 0) - (o.paidMin | 0) > RECONCILE_MIN) alerts.push({ order: o.id, reason: 'undelivered_' + (r.error || '') }); }
      if (o.flag === 'amount_mismatch') alerts.push({ order: o.id, reason: 'amount_mismatch' });
      if (o.status === 'refund_due') alerts.push({ order: o.id, reason: 'refund_due' });
      if (o.status === 'fulfilled') {
        var a = s.reportAccess.some(function (x) { return x.order === o.id; }), g = s.bgGrants.some(function (x) { return x.order === o.id; }) || o.bgStage === 0;
        if (a !== g) alerts.push({ order: o.id, reason: 'partial_grant' });
      }
    });
    return { state: s, ok: true, fixed: fixed, alerts: alerts };
  }
  // 本文の閲覧：取得のたびに権限と緊急停止を確かめる。共有OFFは新規販売の停止だけ（購入済みの版は読める）。
  //   ブロック・非公開・退会・緊急停止は閲覧も止める。購入時の版が無ければ最新版で代用しない
  function readShared(state, store, viewer, subject, product, record) {
    var rr = normRec(store, subject, record), acc = viewer ? ownedShared(state, viewer, subject, product, rr) || (product === 'shared_basic' ? ownedShared(state, viewer, subject, 'shared_full', rr) : null) : null, P = state.people[subject];
    if (!acc) return { ok: false, error: 'not_owned' };
    if (!P || P.deleted) return { ok: false, error: 'gone', stopped: true };
    if (blockedEither(state, viewer, subject)) return { ok: false, error: 'blocked', stopped: true };
    if (!P.published || P.suspended) return { ok: false, error: 'unpublished', stopped: true };
    if ((state.emergencyStop || {})[subject]) return { ok: false, error: 'stopped', stopped: true };
    var ed = (state.editions || {})[subject + ':' + acc.product + ':' + (rr ? rr + ':' : '') + acc.edition];
    if (!ed) return { ok: false, error: 'edition_missing' };
    var chs = clone(ed.chapters);
    if (product === 'shared_basic' && acc.product === 'shared_full') chs = chs.filter(function (c) { return (store.chapters.detail || []).some(function (d) { return d.id === c.id; }); });
    return { ok: true, chapters: chs, version: ed.version, element: acc.element, product: product, record: rr };
  }
  // 無料見本：購入前に閲覧資格を満たす会員だけ（ゲストは架空の一般見本まで）。本文の短い一段落だけ
  function sharedSample(state, store, viewer, subject) {
    var q = offerQuote(state, store, viewer, subject, 'shared_basic');
    if (!viewer || q.status === 'login') return { ok: true, generic: true, text: '初めてのマルチでは、先にやることが一つ決まっていると参加しやすい傾向があります。', note: '架空の見本です。ログインすると、この人が確認した見本を読めます。' };
    if (q.status !== 'eligible' && q.status !== 'pending' && q.status !== 'owned' && q.reason !== 'age_buyer' && q.reason !== 'checkout_off') return { ok: false, error: q.reason || q.status };   // 年齢確認前・決済停止中でも見本は読める（購入だけ止める）
    // 一つの意味が完結する短い一文（「心地よい交流」の章の最初の文）。残りの章は名前と、何が分かるかだけ
    var rec = store.people[subject], ch = rec.detail.filter(function (c) { return c.id === 'comfort'; })[0] || rec.detail[rec.detail.length - 1];
    var line = ch && ch.lines && ch.lines[0] ? ch.lines[0].text : '';
    var locked = store.chapters.detail.filter(function (c) { return !ch || c.id !== ch.id; }).slice(0, 3).map(function (c) { return { title: c.title, desc: c.desc || '' }; });
    return { ok: true, generic: false, text: line, from: ch ? ch.title : '', locked: locked, chapterCount: store.chapters.detail.length };
  }
  // 本人の段階：未診断1・診断済み2・自己通常解析3・自己完全解析4（records は本人の診断記録）
  function ownStage(records) {
    var best = 1;
    (records || []).forEach(function (r) { if (!r || r.kind === 'jagan') return; var t = proofTier(r); best = Math.max(best, t === 'complete' ? 4 : t === 'analyzed' ? 3 : 2); });
    return best;
  }
  function ownElement(records) { var r = (records || []).filter(function (x) { return x && x.kind !== 'jagan'; })[0]; return r ? (ELEMENT_KEYS[r.element] || r.element || '') : ''; }
  // 元素ごとの背景の上限：全員1 ／ 本人の診断元素は本人段階 ／ 有効な購入特典の最大値
  function bgCaps(state, me, records) {
    var out = { pyro: 1, hydro: 1, anemo: 1, electro: 1, dendro: 1, cryo: 1, geo: 1 };
    if (records) { var el = ownElement(records); if (out[el]) out[el] = Math.max(out[el], ownStage(records)); }
    (state.bgGrants || []).forEach(function (g) { if (g.buyer === me && g.status === 'active' && out[g.element]) out[g.element] = Math.max(out[g.element], g.stage); });
    return out;
  }
  // カードの表示：形と名前は本人の結果。点灯数は常に本人段階。背景の段階は上限以下で本人が選ぶ（購入で勝手に装着しない）
  function cardUnlock(state, me, records, cardElement, wantStage) {
    var caps = bgCaps(state, me, records), cap = caps[cardElement] || 1, choice = ((state.bgChoice || {})[me] || {})[cardElement];
    var want = wantStage || choice || cap;
    return { ownStage: ownStage(records), ownElement: ownElement(records), cardElement: cardElement, bgCap: cap, bgStage: Math.max(1, Math.min(cap, want | 0 || cap)), caps: caps };
  }
  function setBgChoice(state, actor, me, records, element, stage) {
    if (actor !== me) return { state: state, ok: false, error: 'forbidden' };
    var cap = bgCaps(state, me, records)[element];
    if (!cap) return { state: state, ok: false, error: 'element' };
    if (!(stage >= 1 && stage <= cap)) return { state: state, ok: false, error: 'over_cap' };
    var s = ensureCommerce(clone(state)); s.bgChoice[me] = Object.assign({}, s.bgChoice[me]); s.bgChoice[me][element] = stage | 0;
    return { state: s, ok: true };
  }
  // 私の記録：購入した相手の解析（先頭）。未利用の特典の案内は一度だけ
  function sharedLibrary(state, me) {
    return (state.reportAccess || []).filter(function (a) { return a.buyer === me; }).map(function (a) {
      var p = state.people[a.subject] || {};
      return { subject: a.subject, name: p.name || '', slug: p.slug || '', product: a.product, element: a.element, status: a.status, stage: SHARED_PRODUCTS[a.product].bgStage, record: a.record || '' };
    });
  }
  function unusedBenefit(state, me, records) {
    var seen = (state.benefitSeen || {})[me] || [], ch = (state.bgChoice || {})[me] || {};
    var g = (state.bgGrants || []).filter(function (x) { return x.buyer === me && x.status === 'active' && seen.indexOf(x.id) < 0 && !ch[x.element]; })[0];
    return g ? { id: g.id, element: g.element, stage: g.stage } : null;
  }
  function markBenefitSeen(state, me, id) { var s = ensureCommerce(clone(state)); s.benefitSeen[me] = ((s.benefitSeen[me] || []).concat([id])).filter(function (x, i, a) { return a.indexOf(x) === i; }); return { state: s, ok: true }; }
  function setPurchaseFeedback(state, me, orderId, reason, helpful) {
    var REASONS = ['know', 'background', 'both', 'other'];
    if (reason && REASONS.indexOf(reason) < 0) return { state: state, ok: false, error: 'reason' };
    var s = ensureCommerce(clone(state)), o = s.orders.filter(function (x) { return x.id === orderId && x.buyer === me; })[0];
    if (!o) return { state: state, ok: false, error: 'not_found' };
    s.purchaseFeedback = s.purchaseFeedback.filter(function (f) { return f.order !== orderId; }).concat([{ order: orderId, product: o.product, reason: reason || '', helpful: typeof helpful === 'boolean' ? helpful : null }]);
    return { state: s, ok: true };   // 相手には通知しない
  }
  function setEmergencyStop(state, actor, subject, on) { if (actor !== 'admin') return { state: state, ok: false, error: 'forbidden' }; var s = ensureCommerce(clone(state)); s.emergencyStop[subject] = !!on; return { state: s, ok: true }; }

  // ---------- つながり v2：今日の星縁（最大3人）・反応の一覧・無料の共通点 ----------
  //   使うのは相手が公開している項目だけ（publicProfile を通す）。診断の値・人気・購入の状態は使わない。
  //   配点（指示書 v3.0）：交流スタイル25／価値観20／性格15／遊び方15／推し15／活動時間10。点数は順番を決めるだけで、画面にもサーバーにも出さない
  function dayMinutes(h) {
    var m = /(\d{1,2}):(\d{2})\s*[–\-~〜～]\s*(\d{1,2}):(\d{2})/.exec(String(h || '')); if (!m) return null;
    var a = (+m[1]) * 60 + (+m[2]), b = (+m[3]) * 60 + (+m[4]); if (b <= a) b += 1440;
    return [a, b];
  }
  // 日をまたぐ時間帯どうしも比べる（22:00–2:00 と 0:00–3:00 など）。30分以上重なる時だけ
  function hoursMeet(h1, h2) {
    var a = dayMinutes(h1), b = dayMinutes(h2), best = 0; if (!a || !b) return 0;
    [-1440, 0, 1440].forEach(function (k) { best = Math.max(best, Math.min(a[1], b[1] + k) - Math.max(a[0], b[0] + k)); });
    return best >= 30 ? best : 0;
  }
  // ---- 人柄を中心にした紹介（指示書 v3.0）。使うのは相手が公開している項目だけ。文は作らず、登録された言葉をそのまま使う ----
  var TAG_KIND = {}, TAG_JA = {}; PTAG_GROUPS.forEach(function (g) { g.i.forEach(function (x) { TAG_JA[x[0]] = TAG_JA[x[1]] = x[1]; if (!TAG_KIND[x[1]]) TAG_KIND[x[1]] = g.k; }); });
  function tagsOf(p) { return ((p && p.ptags) || []).map(function (t) { return TAG_JA[t] || (PTAG_LEGACY_ALIAS || {})[t] || t; }).filter(function (t, i, a) { return a.indexOf(t) === i; }); }   // 保存の形（ID・名前）を、画面の名前にそろえる
  var PERSON_KINDS = ['mind', 'values', 'relate', 'invite', 'hobby'], PERSON_CORE = ['mind', 'values', 'relate', 'invite'];
  // 人柄・価値観のタグ：性格 → 価値観 → 距離感 → 誘い方 → 趣味 の順に、まず違う分類から1つずつ。分類の中は本人の登録順
  function personTags(p, max, skip) {
    var l = tagsOf(p).filter(function (t) { return (skip || []).indexOf(t) < 0; }), by = PERSON_KINDS.map(function (k) { return l.filter(function (t) { return TAG_KIND[t] === k; }); }), out = [];
    for (var r = 0; r < l.length && out.length < max; r++) by.forEach(function (x) { if (x[r] && out.length < max) out.push(x[r]); });
    return out.length ? out : l.slice(0, max);   // 人柄のタグが無い人は、登録したほかのタグ
  }
  // 二人の共通点（全部）。k：分類。並びは人柄 → 推し → 遊び方 → 趣味 → 活動時間
  function sharedPoints(state, me, id) {
    var A = state.people[me], B = publicProfile(state, id, me); if (!A || !B || me === id) return [];
    var both = function (x, y) { return (x || []).filter(function (v) { return (y || []).indexOf(v) >= 0; }); }, out = [], add = function (k, t) { if (!out.some(function (x) { return x.t === t; })) out.push({ k: k, t: t }); };
    var tags = both(tagsOf(A), tagsOf(B)), pick = function (ks) { ks.forEach(function (k) { tags.forEach(function (t) { if (TAG_KIND[t] === k) add(k, t); }); }); };
    pick(['relate', 'values', 'mind', 'invite']);
    if (B.blocks.indexOf('likes') >= 0) both(A.oshi, B.oshi).forEach(function (o) { add('oshi', o + '推し'); });
    both(playOf(A), playOf(B)).forEach(function (t) { add('play', t); });
    pick(['hobby']); tags.forEach(function (t) { add('tag', t); });
    if (hoursMeet(A.hours, B.hours)) add('time', isNight(A.hours) && isNight(B.hours) ? '夜中心' : isMorning(A.hours) && isMorning(B.hours) ? '朝中心' : '活動時間が重なる');
    return out;
  }
  // 画面に出す共通点（最大 max 件）：人柄から1つ → 推し → 遊び方 → 残り。同じ種類ばかりにしない
  function topCommon(list, max) {
    var core = function (x) { return PERSON_CORE.indexOf(x.k) >= 0; }, out = [], take = function (f) { var x = list.filter(function (y) { return out.indexOf(y) < 0 && f(y); })[0]; if (x && out.length < max) out.push(x); };
    take(core); take(function (x) { return x.k === 'oshi'; }); take(function (x) { return x.k === 'play'; });
    while (out.length < max && out.length < list.length) take(function () { return true; });
    return out.map(function (x) { return x.t; });
  }
  // 交流スタイル（最大2つ）。本人の交流設定が優先：DM・VC を控えたい人に、逆の誘い方のタグを出さない
  var STYLE_FIRST = ['まずはリプから', '少人数が好き', '慣れるとよく話す', '返信はゆっくり', 'チャット中心', '事前に相談'];
  var STYLE_AGAINST = { solo: ['飛び入り歓迎', '当日のお誘い歓迎', '初マルチ歓迎', '短時間でも歓迎'], plan: ['飛び入り歓迎', '当日のお誘い歓迎'] };
  function styleLines(p, max, skip) {
    var w = cleanWelcome(p && p.welcome), vc = vcMerged(p && p.vc, w.vc), out = [], no = skip || [], add = function (t) { if (t && out.length < max && out.indexOf(t) < 0 && no.indexOf(t) < 0) out.push(t); };
    if (w.dm === 'no') add('DMは控えてほしい');
    var ng = STYLE_AGAINST[w.multi] || [], l = tagsOf(p).filter(function (t) { return (TAG_KIND[t] === 'relate' || TAG_KIND[t] === 'invite') && ng.indexOf(t) < 0; });
    STYLE_FIRST.forEach(function (t) { if (l.indexOf(t) >= 0) add(t); });
    add({ yes: '気軽にマルチに誘って', plan: 'マルチは予定を合わせて', solo: 'ふだんはソロ' }[w.multi]);
    add(vc && vc[0] !== 'open' ? vc[1] : '');
    add({ later: 'DMは仲良くなってから', yes: 'DM歓迎' }[w.dm]); add(w.vc === 'yes' && vc && vc[0] === 'open' ? 'VC歓迎' : '');
    l.forEach(add); return out;
  }
  // 一番に見せる共通点（指示書 v3.2）：推し → 遊び方 → 人柄 → 残り。言い切るのは、二人とも公開している事実だけ
  function leadOf(list) {
    var f = function (k) { return list.filter(function (x) { return x.k === k; })[0]; }, x = f('oshi') || f('play') || list[0]; if (!x) return null;
    return { t: x.t, k: x.k, text: x.t === '活動時間が重なる' ? 'ふたりの活動時間が重なる' : 'ふたりとも、' + x.t + (x.k === 'play' || x.k === 'hobby' ? 'が好き' : '') };
  }
  // 話題のヒント（1件）：二人とも公開している項目があるものだけ、短い質問にする。無ければ出さない
  var TOPIC_Q = { 'ゲーム内撮影': '最近撮った中で、お気に入りの場所はありますか？', '世界探索': '最近の探索で、印象に残っている場所はありますか？', '高難度攻略': '高難度の攻略、最近はどんな編成で挑んでいますか？', 'のんびりマルチ': 'マルチでは、どんなことをして過ごすのが好きですか？', 'キャラ育成・厳選': '最近、育てているキャラクターはいますか？',
    'ストーリー鑑賞': '最近のストーリーで、好きだった場面はありますか？', '世界観考察': '最近、気になっている考察はありますか？', '塵歌壺づくり': '塵歌壺で、お気に入りの場所はありますか？', '推し活': '推しの好きなところ、聞かせてもらえますか？' };
  function topicLine(state, me, id) {
    if (blockedEither(state, me, id)) return '';
    var l = sharedPoints(state, me, id), o = l.filter(function (x) { return x.k === 'oshi'; })[0], pl = l.filter(function (x) { return x.k === 'play' && TOPIC_Q[x.t]; }), h = l.filter(function (x) { return x.k === 'hobby'; })[0], who = o ? o.t.replace(/推し$/, '') : '';
    if (o && pl.some(function (x) { return x.t === 'ゲーム内撮影'; })) return who + 'と一緒に写真を撮るなら、どこの景色がおすすめですか？';
    var ph = pl.filter(function (x) { return x.t === 'ゲーム内撮影'; })[0] || pl[0];
    return ph ? TOPIC_Q[ph.t] : o ? who + 'の好きなところ、聞かせてもらえますか？' : h ? '「' + h.t + '」で、おすすめはありますか？' : '';
  }
  // ソロ中心の人がいる二人には、マルチの話を前に出さない
  function soloPair(state, me, id) { var A = state.people[me], B = publicProfile(state, id, me); return [A, B].some(function (p) { return !!p && cleanWelcome(p.welcome).multi === 'solo'; }); }
  function timeWord(h) { return isNight(h) ? '夜中心' : isMorning(h) ? '朝中心' : String(h || ''); }
  // 紹介カードに出す言葉をまとめて決める（共通点・交流スタイル・タグで同じ言葉を繰り返さない）
  function personView(state, me, id, n) {
    var B = publicProfile(state, id, me); if (!B) return null; n = n || {};
    var all = sharedPoints(state, me, id), common = topCommon(all, n.common || 3), style = styleLines(B, n.style === undefined ? 2 : n.style, common), used = common.concat(style);
    var tags = personTags(B, n.tags || 3, used);
    var likes = playOf(B).slice(); if (B.blocks.indexOf('likes') >= 0) (B.oshi || []).forEach(function (o) { likes.push(o + '推し'); });
    var lead = leadOf(all.filter(function (x) { return common.indexOf(x.t) >= 0; }));
    return { lead: lead, rest: common.filter(function (t) { return !lead || t !== lead.t; }).slice(0, 2), common: common, style: style, tags: tags, likes: likes.concat(tagsOf(B)).filter(function (t, i, x) { return x.indexOf(t) === i && used.indexOf(t) < 0 && tags.indexOf(t) < 0; }).slice(0, 3), when: [timeWord(B.hours), B.server].filter(Boolean) };
  }
  var INTRO_WEIGHTS = { style: 25, values: 20, mind: 15, play: 15, oshi: 15, time: 10 };
  // 分類ごとの近さ（0〜1）。どちらかが未入力なら null（合わない扱いにしない）
  function introParts(A, B, likesOpen) {
    var kind = function (p, ks) { return tagsOf(p).filter(function (t) { return ks.indexOf(TAG_KIND[t]) >= 0; }); };
    // たくさん選んだ人が有利にならないよう、選んだ数で割る。1件ずつが同じだけでは満点にしない
    var near = function (x, y) { x = x || []; y = y || []; if (!x.length || !y.length) return null; return Math.min(1, x.filter(function (t) { return y.indexOf(t) >= 0; }).length / Math.max(2, Math.sqrt(x.length * y.length))); };
    return { style: near(kind(A, ['relate', 'invite']), kind(B, ['relate', 'invite'])), values: near(kind(A, ['values']), kind(B, ['values'])), mind: near(kind(A, ['mind']), kind(B, ['mind'])),
      play: near(playOf(A), playOf(B)), oshi: likesOpen ? near(A.oshi, B.oshi) : null, time: dayMinutes(A.hours) && dayMinutes(B.hours) ? Math.min(1, hoursMeet(A.hours, B.hours) / 120) : null };
  }
  // 重みつきの平均。分かっている項目が少ない人は控えめにする（全体の3割の重みを「分からない＝0.2」として足す）
  function introScore(parts, keys) {
    var w = 0, v = 0, all = 0; keys.forEach(function (k) { all += INTRO_WEIGHTS[k]; if (parts[k] === null) return; w += INTRO_WEIGHTS[k]; v += INTRO_WEIGHTS[k] * parts[k]; });
    var pad = all * 0.3; return (v + pad * 0.2) / (w + pad);
  }
  function introMatch(state, me, id) {
    var A = state.people[me], B = publicProfile(state, id, me); if (!A || !B || me === id) return null;
    var all = sharedPoints(state, me, id), parts = introParts(A, B, B.blocks.indexOf('likes') >= 0);
    var likes = playOf(B).slice(); tagsOf(B).concat(B.blocks.indexOf('likes') >= 0 ? B.oshi || [] : []).forEach(function (t) { if (likes.indexOf(t) < 0) likes.push(t); });
    return { id: id, score: introScore(parts, Object.keys(INTRO_WEIGHTS)), person: introScore(parts, ['style', 'values', 'mind']), taste: introScore(parts, ['play', 'oshi', 'time']), reasons: topCommon(all, 3), common: all.filter(function (x) { return x.k !== 'time'; }).map(function (x) { return x.t; }), play: all.filter(function (x) { return x.k === 'play'; }).map(function (x) { return x.t; }), likes: likes.slice(0, 3) };
  }
  // 1日3人：1人目＝人柄・価値観が近い人／2人目＝推し・楽しみ方が似ている人／3人目＝新しく公開した人（いなければ、まだ紹介していない人から順番に）
  //   hist = { day, ids, seen: { 相手: 最後に紹介した日 } }（この端末に保存）。日本時間の同じ日は同じ人・同じ順。紹介できなくなった人の枠だけ、別の人で埋める
  function dailyIntros(state, me, day, hist, freshIds) {
    var d = day || tokyoDay(), h = hist && typeof hist === 'object' ? hist : {}, seen = Object.assign({}, h.seen);
    if (!state.people[me]) return { ids: [], hist: { day: '', ids: [], seen: seen } };
    var ok = function (id) { var b = state.people[id]; return pickEligible(state, me, id) && !(b.mood && b.mood.key === 'rest'); };
    var same = h.day === d && Array.isArray(h.ids) && h.ids.length > 0, ids = same ? h.ids.slice(0, 3) : [];
    if (same && ids.every(ok)) return { ids: ids, hist: h };
    var floor = addDays(d, -7);
    Object.keys(seen).forEach(function (k) { if (!(seen[k] >= floor && seen[k] <= d)) delete seen[k]; });
    var pool = Object.keys(state.people).filter(function (id) { return ids.indexOf(id) < 0 && ok(id); }).map(function (id) { return introMatch(state, me, id); }).filter(Boolean);
    var used = [], hash = function (x) { return pickHash(me + d + x.id); }, late = function (x) { return seen[x.id] || ''; };
    var take = function (slot) {
      var c = pool.filter(function (x) { return used.indexOf(x.id) < 0; }), fresh = function (x) { return (freshIds || []).indexOf(x.id) >= 0 ? 1 : 0; };
      c.sort(function (a, b) {
        var r = late(a) < late(b) ? -1 : late(a) > late(b) ? 1 : 0; if (r) return r;   // 直近7日に紹介した人は後ろ（候補が少ない時だけ再び出る）
        r = slot === 0 ? b.person - a.person || b.score - a.score : slot === 1 ? b.taste - a.taste || b.score - a.score : fresh(b) - fresh(a);
        return r || hash(a) - hash(b) || (a.id < b.id ? -1 : 1);
      });
      if (c[0]) { used.push(c[0].id); return c[0].id; } return '';
    };
    if (same) ids = ids.map(function (id, i) { return ok(id) ? id : take(i) || id; });   // 代わりがいなければ枠を空けておく（後で埋められる）
    else for (var i = 0; i < 3; i++) { var x = take(i); if (x) ids.push(x); }
    ids.forEach(function (id) { seen[id] = d; });
    return { ids: ids.filter(ok), hist: { day: ids.length ? d : '', ids: ids, seen: seen } };   // 0人の日は決めない（後で公開した人・遊び方の更新を反映できる）
  }
  // 反応を相手ごとに1枚へまとめる。件数は反応の数（取り消し済み・ブロック・ミュート・非公開の相手からの受信は含めない）
  function reactionCards(state, me, dir, kind) {
    var by = {}, n = { star: 0, heart: 0, hidden: 0 };
    ['star', 'heart'].forEach(function (k) {
      reactionLog(state, me, k, dir).forEach(function (x) {
        var p = state.people[x.id];
        if (!p.published || p.suspended) { n.hidden++; if (dir === 'in') return; }
        n[k]++;
        if (kind === 'star' || kind === 'heart') { if (kind !== k) return; }
        var c = by[x.id] = by[x.id] || { id: x.id, at: 0, day: '' };
        c[k] = x; if (x.at >= c.at) { c.at = x.at; c.day = x.day; }
      });
    });
    var list = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.at - a.at || (a.id < b.id ? -1 : 1); });
    return { list: list, people: list.length, counts: { all: n.star + n.heart, star: n.star, heart: n.heart }, hidden: n.hidden };
  }
  function visibleCompanions(state, me) {
    return companionsOf(state, me).filter(function (c) { return !!publicProfile(state, c.id, me); }).sort(function (a, b) { return b.at - a.at || (a.id < b.id ? -1 : 1); });
  }
  // 無料部分：公開プロフィールの共通点（無ければ相手の好きなこと）と、話しかける時の例。診断・一致度は使わない
  function freeTalk(state, me, id) {
    var m = introMatch(state, me, id); if (!m) return null;
    var B = state.people[id], w = B.welcome || {}, topic = m.play[0] || (m.common.length ? '' : playOf(publicProfile(state, id, me))[0]) || '';
    var th = talkHint(state, me, id);   // 「聞き上手」のような人柄のタグを「私も好きです」と言わない
    var line = TALK_LINES[topic] || (th && th.lines[0] ? th.lines[0] : m.common.length ? 'プロフィールを読んで、近いところがありそうだなと思いました。' : m.likes.length ? '「' + m.likes[0] + '」のこと、聞かせてもらえませんか？' : '');
    if (!m.common.length && !m.likes.length && !m.reasons.length) return null;
    return { common: m.common.length ? m.common.slice(0, 3) : m.reasons.slice(0, 3), likes: m.likes, line: line, dmNo: w.dm === 'no' };
  }

  // 話題のヒント（指示書 v3.0 §10）：二人が公開している項目の重なりだけから、決まった文を作る。文を作る外部の仕組みは使わない
  var FACT_JA = { '少人数が好き': '二人とも少人数で遊ぶのが好きです。', 'まずはリプから': '二人とも、まずはリプからの交流を選んでいます。', '返信はゆっくり': '二人とも、返信はゆっくりです。', '夜中心': '二人とも、夜に遊ぶことが多いようです。', '朝中心': '二人とも、朝に遊ぶことが多いようです。', '活動時間が重なる': '二人の活動時間が重なっています。' };
  function talkHint(state, me, id) {
    var B = publicProfile(state, id, me), l = sharedPoints(state, me, id); if (!B || !l.length || blockedEither(state, me, id)) return null;
    var top = topCommon(l, 3), kind = function (t) { return l.filter(function (x) { return x.t === t; })[0].k; }, lines = [];
    var facts = top.map(function (t) { var k = kind(t); return FACT_JA[t] || (k === 'oshi' ? '二人とも' + t + 'です。' : k === 'play' ? '二人とも「' + t + '」が好きです。' : '二人とも「' + t + '」を選んでいます。'); });
    l.forEach(function (x) {
      if (lines.length >= 3) return;
      if (x.k === 'oshi' && !lines.some(function (y) { return /編成/.test(y); })) lines.push(x.t + 'なんですね！ 私も好きです。普段はどんな編成で遊んでいますか？');
      else if (x.k === 'play' && !lines.some(function (y) { return /最近の/.test(y); })) lines.push('「' + x.t + '」、私も好きです。最近のお気に入りはありますか？');
      else if (x.k === 'hobby' && !lines.some(function (y) { return /おすすめ/.test(y); })) lines.push('「' + x.t + '」、私も好きです。おすすめがあれば教えてください。');
    });
    if (!lines.length && top[0]) lines.push('プロフィールを読んで、近いところがありそうだなと思いました。');
    return { facts: facts, chips: top, lines: lines, dmNo: cleanWelcome(B.welcome).dm === 'no' };
  }

  // ---------- 第36回：つながり ----------
  // 実際に表示した受信行だけ既読にする（ページを開いた瞬間の一括既読はしない）
  function markRowsSeen(state, me, rows) {
    var s = ensureCommerce(clone(state)), cur = Object.assign({}, s.seenRows[me]);
    (rows || []).forEach(function (r) { if (r && r.kind && r.id) cur[r.kind + ':' + r.id] = true; });
    s.seenRows[me] = cur; return { state: s, ok: true };
  }
  function rowSeen(state, me, kind, id) { var r = (state.seenRows || {})[me]; return !!(r && r[kind + ':' + id]); }
  // 件数：仲間＝今の相互の人数、届いた＝有効な送り主の人数（未読数とは別に数える）
  function connCounts(state, me) {
    var comp = companionsOf(state, me), sin = reactionLog(state, me, 'star', 'in'), hin = reactionLog(state, me, 'heart', 'in');
    var uniq = function (l) { return l.map(function (x) { return x.id; }).filter(function (x, i, a) { return a.indexOf(x) === i; }); };
    var stars = uniq(sin.filter(function (x) { return !x.mutual; })), hearts = uniq(hin);
    return { companions: comp.length, stars: stars.length, hearts: hearts.length,
      unreadStars: stars.filter(function (id) { return !rowSeen(state, me, 'star', id); }).length, unreadHearts: hearts.filter(function (id) { return !rowSeen(state, me, 'heart', id); }).length };
  }
  // 仲間の解除：以前の相互スターでは再成立しない（解除後に二人とも送り直した時だけ）
  function dissolveAt(state, a, b) { var t = 0; (state.dissolved || []).forEach(function (d) { if ((d.a === a && d.b === b) || (d.a === b && d.b === a)) t = Math.max(t, d.at); }); return t; }
  function dissolveCompanion(state, me, other) {
    if (!state.people[me] || !state.people[other] || me === other) return { state: state, ok: false, error: 'not_found' };
    if (!isMutual(state, me, other)) return { state: state, ok: false, error: 'not_companion' };
    var s = ensureCommerce(clone(state)); s.dissolved.push({ a: me, b: other, at: (s.seq = (s.seq | 0) + 1) });
    return { state: s, ok: true };
  }
  // 話す：許可された連絡先だけ。DM不可なら DM の導線は出さない。連絡手段がなければ話題だけ
  var TALK_LINES = {
    'ゲーム内撮影': '今週どこかで、30分くらい景色を撮りに行きませんか？', '世界探索': '今度、まだ行っていない場所を一緒に探索しませんか？',
    '高難度攻略': '今度、高難度の攻略を一緒にしませんか？', 'のんびりマルチ': '今度、のんびりマルチしませんか？', 'キャラ育成・厳選': '今度、素材集めを一緒にやりませんか？',
    'ストーリー鑑賞': '最近のストーリー、どこが好きでしたか？', '世界観考察': '最近気になっている考察、聞かせてください。', '塵歌壺づくり': '塵歌壺、見せ合いませんか？', '推し活': '推しの好きなところ、聞かせてください。',
  };
  function talkPlan(state, me, other) {
    var A = state.people[me], B = publicProfile(state, other, me);
    if (!A || !B) return { ok: false, error: 'not_found' };
    var common = playOf(A).filter(function (x) { return playOf(B).indexOf(x) >= 0; });
    var pick = common[0] || playOf(B)[0] || '';
    var line = TALK_LINES[pick] || '今度、一緒に遊びませんか？';
    var w = (state.people[other].welcome) || {}, x = xHandleOf(B);
    var dm = w.dm === 'yes' || (w.dm === 'later' && isMutual(state, me, other));   // 「仲良くなってから」は旅の仲間になってから
    return { ok: true, line: line, topic: pick, common: common.slice(0, 2), contact: x ? (dm ? 'dm' : 'x') : 'none', handle: x, dmNote: w.dm === 'no' ? 'DMは控えてほしい、とのことです。' : '' };
  }
  // 今週の遊び方（P0 は今の気分の欄を使う）。7日で表示だけ終える。本人が出し直せる
  var WEEKLY_DAYS = 7;
  function padDay(d) { var x = String(d || '').split('-'); return x.length === 3 ? x[0] + '-' + ('0' + x[1]).slice(-2) + '-' + ('0' + x[2]).slice(-2) : ''; }
  function moodActive(p, day) { if (!p || !p.mood || !p.mood.key) return false; var md = padDay(p.mood.day); if (!md || md === 'seed') return true; return addDays(md, WEEKLY_DAYS) > padDay(day || tokyoDay()); }

  // ---------- 第36回：計測（外部へは名前・相手ID・本文・回答・診断値・URL・決済IDを送らない） ----------
  var R36_EVENTS = ['card_created', 'png_saved', 'share_intent', 'link_copied', 'shared_visit', 'visitor_card_created', 'daily_pick_shown', 'pick_empty', 'pick_profile_open', 'reaction_sent', 'mutual_created', 'talk_open', 'weekly_updated', 'consent_preview', 'consent_saved', 'consent_revoked', 'eligible_profile_view', 'offer_visible', 'sample_open', 'try_on', 'checkout_start', 'paid', 'fulfilled', 'refund', 'report_open', 'report_reopen', 'background_applied', 'unlocked_png_saved', 'purchase_reason', 'helpful', 'pair_interest', 'shop_view', 'buy_press', 'auth_start', 'auth_return', 'checkout_open'];   // 第38回：入口ごとの表示→押下→認証→決済画面
  var SERVER_ONLY_EVENTS = ['paid', 'fulfilled', 'refund'];   // 画面からは送らない（サーバーで確定）
  // 内部の記録（日次集計用）。who は内部IDのまま（外部へは出さない）
  function logMetric(state, name, who, params, day, test) {
    if (R36_EVENTS.indexOf(name) < 0) return { state: state, ok: false, error: 'event' };
    var s = ensureCommerce(clone(state)), p = {};
    Object.keys(params || {}).forEach(function (k) { if (['entry', 'product', 'env', 'variant', 'bg_added', 'value_jpy'].indexOf(k) >= 0) p[k] = params[k]; });
    s.metricsLog.push({ name: name, who: who || '', day: day || tokyoDay(), p: p, test: !!test });
    return { state: s, ok: true };
  }
  // 日次集計：前日・直近7日・28日。再実行は同日分を上書き。ゼロ件（count 0）と計測失敗（failed）を区別
  function aggregateDaily(state, day) {
    var log = (state.metricsLog || []).filter(function (e) { return !e.test; });
    if (!Array.isArray(state.metricsLog)) return { ok: false, failed: true };
    var win = function (n) { var from = addDays(day, -n); return log.filter(function (e) { return e.day > from && e.day <= day; }); };
    var count = function (list, name) { var u = {}; list.forEach(function (e) { if (e.name === name) u[e.who + ':' + e.day + ':' + JSON.stringify(e.p.product || '')] = 1; }); return Object.keys(u).length; };
    var out = { day: day, windows: {} };
    [1, 7, 28].forEach(function (n) {
      var l = win(n), cards = count(l, 'card_created');
      var paidOrders = (state.orders || []).filter(function (o) { return o.env !== 'test' && (o.status === 'fulfilled'); });
      out.windows[n] = { events: l.length, cards: cards, offer_visible: count(l, 'offer_visible'), sample_open: count(l, 'sample_open'), checkout_start: count(l, 'checkout_start'), daily_pick_shown: count(l, 'daily_pick_shown'), pick_empty: count(l, 'pick_empty'),
        revenue_jpy: paidOrders.reduce(function (a, o) { return a + o.amountJPY; }, 0), revenuePer100Cards: cards ? Math.round(paidOrders.reduce(function (a, o) { return a + o.amountJPY; }, 0) * 100 / cards) : null };
    });
    out.testOrdersExcluded = (state.orders || []).filter(function (o) { return o.env === 'test'; }).length;
    return { ok: true, report: out };
  }
  function aggregateCsv(rep) {
    var rows = [['window', 'events', 'cards', 'offer_visible', 'sample_open', 'checkout_start', 'daily_pick_shown', 'pick_empty', 'revenue_jpy', 'revenue_per_100_cards']];
    [1, 7, 28].forEach(function (n) { var w = rep.windows[n]; rows.push([n + 'd', w.events, w.cards, w.offer_visible, w.sample_open, w.checkout_start, w.daily_pick_shown, w.pick_empty, w.revenue_jpy, w.revenuePer100Cards === null ? '対象なし' : w.revenuePer100Cards]); });
    return rows.map(function (r) { return r.join(','); }).join('\n');
  }

  // ======================================================================
  // 第38回：ショップ・共通の購入入口（Preview 専用アダプター。実決済・実DBには繋がない）
  //   購入できる商品と対象が決まっていれば、どの画面からも同じ見積→同じ確認画面（決済画面の代わり）へ1操作で進む。
  //   画面を開いただけでは注文を作らない。注文は支払いボタンで作る（同じ人・同じ対象の進行中注文は再利用）。
  // ======================================================================
  // ---- 自分の解析・完全解析（既存商品。価格は既存の決済設定に合わせる：解析1,000円・完全解析3,000円）----
  //   第58回：完全解析は解析レポートの購入の有無にかかわらず 3,000円（元素診断の complete_13 と同じ。追加 2,000円は廃止）
  function selfKind(r) { return r && r.kind === 'jagan' ? 'jagan' : 'element'; }
  function applySelfGrants(state, me, records) {
    var g = (state.selfGrants || []).filter(function (x) { return x.buyer === me && x.status === 'active'; });
    return (records || []).map(function (r) {
      var mine = g.filter(function (x) { return x.record === r.id; });
      if (!mine.length) return r;
      var c = Object.assign({}, r); mine.forEach(function (x) { c.insight = true; if (x.tier === 'complete') c.complete = true; }); return c;
    });
  }
  function selfQuote(state, me, records, product, recordId) {
    var out = { key: product, status: 'unavailable', reason: '', priceJPY: PRODUCTS[product === 'self_complete' ? 'self_complete' : 'self_insight'].priceJPY };
    out.fullJPY = out.priceJPY;
    if (!me || !state.people[me]) { out.status = 'login'; return out; }
    var recs = applySelfGrants(state, me, records || []);
    if (!recs.length) { out.status = 'need_diag'; return out; }
    var r = recordId ? recs.filter(function (x) { return x.id === recordId; })[0] : recs.filter(function (x) { return selfKind(x) === 'element'; })[0] || recs[0];
    if (!r) { out.status = 'select'; return out; }
    out.record = { id: r.id, date: r.date, label: r.label || '', kind: selfKind(r), element: r.element || '', code: r.code || '' };
    if (r.noText) { out.reason = 'no_text'; return out; }   // 旧記録に対応する本文がない：別の日の結果で代用しない
    var tier = proofTier(r);
    if (tier === 'complete' || (product === 'self_insight' && tier === 'analyzed')) { out.status = 'owned'; return out; }
    var pend = (state.selfOrders || []).filter(function (x) { return x.buyer === me && x.record === r.id && x.product === product && x.status === 'pending'; })[0];
    if (pend) { out.status = 'pending'; out.order = pend; return out; }
    if (!flagOn(state, 'checkout_enabled')) { out.reason = 'checkout_off'; return out; }
    out.status = 'buyable';
    return out;
  }
  function selfStart(state, me, records, product, recordId, opId) {
    var q = selfQuote(state, me, records, product, recordId);
    if (q.status === 'pending') return { state: state, ok: true, pending: true, order: q.order };
    if (q.status !== 'buyable') return { state: state, ok: false, error: q.status === 'owned' ? 'owned' : q.reason || q.status };
    var s = ensureCommerce(clone(state));
    if (seenOp(s, opId)) return { state: state, ok: true, duplicate: true };
    var o = { id: nextId(s, 'so_'), buyer: me, record: q.record.id, kind: q.record.kind, product: product, amountJPY: q.priceJPY, upgrade: !!q.upgrade, status: 'pending', env: 'test' };
    s.selfOrders.push(o);
    return { state: s, ok: true, order: o };
  }
  function selfConfirm(state, orderId, eventId, amountJPY) {
    var s = ensureCommerce(clone(state)), o = s.selfOrders.filter(function (x) { return x.id === orderId; })[0];
    s.processedEvents = s.processedEvents || [];
    if (eventId && s.processedEvents.indexOf(eventId) >= 0) return { state: state, ok: true, duplicate: true };
    if (!o) return { state: state, ok: false, error: 'not_found' };
    if (amountJPY !== o.amountJPY) return { state: state, ok: false, error: 'amount_mismatch' };
    if (eventId) s.processedEvents.push(eventId);
    if (o.status === 'paid') return { state: s, ok: true, duplicate: true, order: o };
    if (o.status !== 'pending') return { state: s, ok: false, error: o.status };
    o.status = 'paid';
    s.selfGrants.push({ id: 'sg_' + o.id, order: o.id, buyer: o.buyer, record: o.record, tier: o.product === 'self_complete' ? 'complete' : 'insight', status: 'active' });
    return { state: s, ok: true, order: o };
  }
  // ---- 相性詳細レポート（相性レポートとは別の販売フラグ。同じ二人・同じ診断記録の通常版を持つ人は差額）----
  function pairDetailQuote(state, store, buyer, subject) {
    var e = pairEligible(state, store, buyer, subject, { product: 'pair_detail' });
    if (!e.ok) return { ok: false, error: e.reason };
    var price = ((state.testPrices || {}).pair_detail) | 0;
    if (!(price > 0)) return { ok: false, error: 'no_price' };
    var list = state.pairPurchases || [], same = function (x) { return x.buyer === buyer && x.subject === subject && x.recA === e.recA.recordId && x.recB === e.recB.recordId && x.status === 'paid'; };
    var own = list.filter(function (x) { return x.product === 'pair_detail' && same(x); })[0];
    var older = !own && list.filter(function (x) { return x.product === 'pair_detail' && x.buyer === buyer && x.subject === subject && x.status === 'paid'; })[0];
    var normal = list.filter(function (x) { return (x.product || 'pair_report') === 'pair_report' && same(x); })[0];
    var L = pairLib();
    return { ok: true, owned: own ? own.id : '', rebuy: !!older, upgrade: !!normal, totalJPY: normal ? Math.max(0, price - normal.amountJPY) : price, fullJPY: price, testPrice: true,
      buyer: state.people[buyer].name, subject: state.people[subject].name, dates: { buyer: e.recA.diagnosedAt, subject: e.recB.diagnosedAt }, types: { buyer: e.recA.typeName, subject: e.recB.typeName },
      recA: e.recA.recordId, recB: e.recB.recordId, scenes: ['遊ぶ予定を決める', '連絡・VC', 'マルチでの役割', '意見が違ったとき', '遊んだ後の振り返り'], calcVersion: L.CALC_VERSION };
  }
  function pairDetailStart(state, store, buyer, subject, opId) {
    var q = pairDetailQuote(state, store, buyer, subject);
    if (!q.ok) return { state: state, ok: false, error: q.error };
    var list = state.pairPurchases || [];
    if (q.owned) return { state: state, ok: true, already: true, purchase: list.filter(function (x) { return x.id === q.owned; })[0] };
    var pend = list.filter(function (x) { return x.product === 'pair_detail' && x.buyer === buyer && x.subject === subject && x.status === 'pending'; })[0];
    if (pend) return { state: state, ok: true, pending: true, purchase: pend };
    var s = clone(state);
    if (seenOp(s, opId)) return { state: state, ok: true, duplicate: true };
    var p = { id: nextId(s, 'pair_'), product: 'pair_detail', buyer: buyer, subject: subject, status: 'pending', amountJPY: q.totalJPY, upgrade: q.upgrade, testPrice: true, recA: q.recA, recB: q.recB, calcVersion: q.calcVersion, createdSeq: s.seq };
    s.pairPurchases = list.concat([p]);
    return { state: s, ok: true, purchase: p };
  }
  // ---- タイプ解説（ショップからタイプを選んで買う。自分と違うタイプも可。個人の結果は含まない）----
  function typeReportQuoteCode(state, buyer, code) {
    if (!TYPE_CODE_RE.test(code || '')) return { ok: false, reason: 'not_found' };
    var owned = !!buyer && typeReportOwned(state, buyer, code);
    var pend = buyer ? (state.typeReports || []).filter(function (x) { return x.buyer === buyer && x.typeCode === code && x.status === 'pending'; })[0] : null;
    return { ok: true, code: code, owned: owned, pending: pend || null, priceJPY: PRODUCTS.eti_type_report.priceJPY };
  }
  function typeReportStartCode(state, buyer, code, opId) {
    if (!buyer || !state.people[buyer]) return { state: state, ok: false, error: 'auth' };
    var q = typeReportQuoteCode(state, buyer, code);
    if (!q.ok) return { state: state, ok: false, error: q.reason };
    if (q.owned) return { state: state, ok: false, error: 'owned', code: code };
    if (q.pending) return { state: state, ok: true, pending: true, purchase: q.pending };
    var s = clone(state);
    if (seenOp(s, opId)) return { state: state, ok: true, duplicate: true };
    var p = { id: nextId(s, 'tr_'), buyer: buyer, typeCode: code, via: '', status: 'pending', amountJPY: q.priceJPY };
    s.typeReports.push(p);
    return { state: s, ok: true, purchase: p };
  }
  // ---- 第45回：有償カードテーマ（7元素に1種ずつ・税込500円の買い切り）----
  //   権限は「利用者×テーマ」だけ。ETI の結果・段階・レポート閲覧権限・覚醒背景の権限とは別に持つ（購入で勝手に装着しない）
  var CARD_THEME_KEYS = ['pyro', 'hydro', 'anemo', 'electro', 'dendro', 'cryo', 'geo'];
  var CARD_THEME_JA = { pyro: '残火', hydro: '深潮', anemo: '蒼天', electro: '宵灯', dendro: '翠晶', cryo: '霜光', geo: '琥珀' };
  var CARD_THEME_EL_JA = { pyro: '炎', hydro: '水', anemo: '風', electro: '雷', dendro: '草', cryo: '氷', geo: '岩' };
  // ---- v6.2 §1.2：冬限定テーマの販売期間（日本時間 2026-12-21 12:00 から 2027-02-28 まで）----
  //   判定はこの1か所（一覧・詳細・試着・確認・注文の作成・決済の開始が同じ関数を使う）。白銀・夜は通年無料で対象外。
  //   購入済みの人は期間の後も使える（所有の判定は期間を見ない）。時計は試験のために差し替えられる（実日付を待たない）
  var THEME_SALE_START = Date.parse('2026-12-21T12:00:00+09:00'), THEME_SALE_END = Date.parse('2027-03-01T00:00:00+09:00');
  var themeClock = function () { return Date.now(); };
  function setThemeClock(fn) { themeClock = typeof fn === 'function' ? fn : function () { return Date.now(); }; }
  function themeSalePhase(t) { var n = typeof t === 'number' ? t : themeClock(); return n < THEME_SALE_START ? 'before' : n < THEME_SALE_END ? 'during' : 'after'; }
  var THEME_SALE_LABEL = { before: '12月21日 12時から', during: '2月28日まで（日本時間）', after: '販売終了' };
  function themeSaleLabel(t) { return THEME_SALE_LABEL[themeSalePhase(t)]; }
  function cardThemeProductId(theme) { return CARD_THEME_KEYS.indexOf(theme) >= 0 ? 'card_theme_' + theme : ''; }
  function cardThemeOwned(state, buyer, theme) { return !!buyer && (state.cardThemes || []).some(function (x) { return x.buyer === buyer && x.theme === theme && x.status === 'paid'; }); }
  function cardThemesOf(state, buyer) { return CARD_THEME_KEYS.filter(function (k) { return cardThemeOwned(state, buyer, k); }); }
  function cardThemeQuote(state, buyer, theme) {
    if (CARD_THEME_KEYS.indexOf(theme) < 0) return { ok: false, reason: 'not_found' };
    var pend = buyer ? (state.cardThemes || []).filter(function (x) { return x.buyer === buyer && x.theme === theme && x.status === 'pending'; })[0] : null;
    return { ok: true, theme: theme, productId: cardThemeProductId(theme), name: CARD_THEME_JA[theme], elementJa: CARD_THEME_EL_JA[theme], owned: cardThemeOwned(state, buyer, theme), pending: pend || null, priceJPY: PRODUCTS.card_theme.priceJPY };
  }
  function cardThemeStart(state, buyer, theme, opId) {
    if (!buyer || !state.people[buyer]) return { state: state, ok: false, error: 'auth' };
    var q = cardThemeQuote(state, buyer, theme);
    if (!q.ok) return { state: state, ok: false, error: q.reason };
    if (q.owned) return { state: state, ok: false, error: 'owned' };
    if (q.pending) return { state: state, ok: true, pending: true, purchase: q.pending };   // 決済の再開（二重の注文を作らない）
    if (themeSalePhase() !== 'during') return { state: state, ok: false, error: 'season_' + themeSalePhase() };   // v6.2：期間外は注文を作らない
    var s = clone(state);
    if (seenOp(s, opId)) return { state: state, ok: true, duplicate: true };
    var p = { id: nextId(s, 'ct_'), buyer: buyer, theme: theme, productId: q.productId, status: 'pending', amountJPY: q.priceJPY };
    s.cardThemes = (s.cardThemes || []).concat([p]);
    return { state: s, ok: true, purchase: p };
  }
  // 入金の確定（検証済みの決済通知から。金額が合わない・二重の通知・すでに所有は付与しない）
  function cardThemeConfirm(state, purchaseId, eventId, amountJPY) {
    var s = clone(state); s.processedEvents = s.processedEvents || []; s.cardThemes = s.cardThemes || [];
    if (eventId && s.processedEvents.indexOf(eventId) >= 0) return { state: state, ok: true, duplicate: true };
    var p = s.cardThemes.filter(function (x) { return x.id === purchaseId; })[0];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    if (amountJPY !== p.amountJPY) return { state: state, ok: false, error: 'amount_mismatch' };
    if (eventId) s.processedEvents.push(eventId);
    if (p.status === 'paid') return { state: s, ok: true, duplicate: true, purchase: p };
    if (p.status !== 'pending') return { state: s, ok: false, error: p.status };
    if (cardThemeOwned(s, p.buyer, p.theme)) { p.status = 'refund_due'; p.refundReason = 'duplicate'; return { state: s, ok: false, error: 'owned', purchase: p }; }
    p.status = 'paid';
    return { state: s, ok: true, purchase: p };
  }
  function cardThemeCancel(state, purchaseId, actor) {
    var s = clone(state), p = (s.cardThemes || []).filter(function (x) { return x.id === purchaseId; })[0];
    if (!p || p.buyer !== actor) return { state: state, ok: false, error: 'forbidden' };
    if (p.status !== 'pending') return { state: state, ok: false, error: 'not_pending' };
    p.status = 'canceled';
    return { state: s, ok: true };
  }
  // 返金（運営のみ）：利用権限を失効。保存済みのカードは描く側で無料のデザインへ戻る（プロフィールの情報は消さない）
  function cardThemeRefund(state, actor, purchaseId) {
    if (actor !== 'admin') return { state: state, ok: false, error: 'forbidden' };
    var s = clone(state), p = (s.cardThemes || []).filter(function (x) { return x.id === purchaseId; })[0];
    if (!p) return { state: state, ok: false, error: 'not_found' };
    if (p.status !== 'paid') return { state: state, ok: false, error: 'not_paid' };
    p.status = 'refunded';
    return { state: s, ok: true };
  }
  // 表示に使うテーマ：所有しているときだけ。未所有（試着・失効）は '' ＝無料のデザイン
  function cardThemeFor(state, me, wanted) { return wanted && cardThemeOwned(state, me, wanted) ? wanted : ''; }
  // ---- 商品の解決（全商品の状態を一か所で）----
  //   状態：preparing（準備中・販売停止・価格未設定）／login／select（対象を選ぶ）／need_diag（要診断）／buyable／pending（入金待ち）／owned／stopped（閲覧・購入の停止）
  var SHOP_KEYS = ['self_insight', 'self_complete', 'shared_basic', 'shared_full', 'pair_report', 'pair_detail', 'type_report', 'card_theme'];
  var SHOP_GROUP = { self_insight: 'self', self_complete: 'self', shared_basic: 'other', shared_full: 'other', pair_report: 'pair', pair_detail: 'pair', type_report: 'type', card_theme: 'theme' };
  var SHOP_TITLE = { self_insight: '解析レポート', self_complete: '完全解析', shared_basic: '通常解析', shared_full: '完全解析', pair_report: '相性レポート', pair_detail: '相性詳細レポート', type_report: 'タイプ解説', card_theme: 'カードテーマ' };
  var SHOP_GROUP_JA = { self: '自分の診断', other: '相手の診断', pair: '二人の相性', type: 'タイプ解説', theme: 'カードテーマ' };
  var PREP_REASONS = ['flag', 'no_price', 'pair_off', 'detail_off', 'checkout_off', 'shop_off'];
  function shopOffer(state, ctx, buyer, key, t) {
    var c = ctx || {}, x = t || {}, out = { key: key, group: SHOP_GROUP[key] || '', title: SHOP_TITLE[key] || '', status: 'preparing', reason: '', target: { subject: x.subject || '', record: x.record || '', code: x.code || '' } };
    if (SHOP_KEYS.indexOf(key) < 0) { out.reason = 'product'; return out; }
    var who = x.subject ? state.people[x.subject] : null;
    if (who) out.target.name = who.name;
    var recsOf = c.records || function () { return []; };
    if (out.group === 'self') {
      var q = selfQuote(state, buyer, recsOf(buyer), key, x.record);
      out.priceJPY = q.priceJPY; out.fullJPY = q.fullJPY; out.upgrade = !!q.upgrade; out.record = q.record || null; out.order = q.order || null;
      out.status = q.status === 'unavailable' ? (PREP_REASONS.indexOf(q.reason) >= 0 ? 'preparing' : 'stopped') : q.status; out.reason = q.reason;
      if (q.record) out.target.record = q.record.id;
      return out;
    }
    if (out.group === 'theme') {
      if (!x.code) { out.status = 'select'; out.priceJPY = PRODUCTS.card_theme.priceJPY; return out; }
      var cq = cardThemeQuote(state, buyer, x.code);
      if (!cq.ok) { out.status = 'stopped'; out.reason = cq.reason; return out; }
      out.priceJPY = out.fullJPY = cq.priceJPY; out.theme = { key: cq.theme, name: cq.name, elementJa: cq.elementJa, productId: cq.productId };
      out.title = 'カードテーマ「' + cq.name + '」';
      // v6.2 §1.2：所有は期間に関係なく使える。未所有は「運営の切り替え（checkout_enabled）」と「販売期間」の両方がそろった時だけ買える
      var ph = themeSalePhase();
      out.season = { phase: ph, label: THEME_SALE_LABEL[ph] };
      out.status = cq.owned && buyer ? 'owned' : ph !== 'during' ? 'stopped' : !buyer ? 'login' : cq.pending ? 'pending' : flagOn(state, 'checkout_enabled') ? 'buyable' : 'preparing';
      if (out.status === 'stopped') out.reason = 'season_' + ph;
      if (cq.pending && out.status === 'pending') out.order = cq.pending;
      if (out.status === 'preparing') out.reason = 'checkout_off';
      return out;
    }
    if (out.group === 'type') {
      if (!x.code) { out.status = 'select'; out.priceJPY = PRODUCTS.eti_type_report.priceJPY; return out; }
      var tq = typeReportQuoteCode(state, buyer, x.code);
      if (!tq.ok) { out.status = 'stopped'; out.reason = tq.reason; return out; }
      out.priceJPY = out.fullJPY = tq.priceJPY;
      out.status = !buyer ? 'login' : tq.owned ? 'owned' : tq.pending ? 'pending' : flagOn(state, 'checkout_enabled') ? 'buyable' : 'preparing';
      if (tq.pending) out.order = tq.pending;
      if (out.status === 'preparing') out.reason = 'checkout_off';
      return out;
    }
    if (!x.subject || !who) { out.status = 'select'; return out; }
    if (out.group === 'other') {
      var oq = offerQuote(state, c.eti, buyer, x.subject, key, buyer ? recsOf(buyer) : null, x.record);
      out.priceJPY = oq.priceJPY; out.fullJPY = oq.fullJPY; out.upgrade = !!oq.upgrade; out.testPrice = !!oq.testPrice; out.bg = oq.bg || null; out.edition = oq.edition || null; out.order = oq.order || null; out.reason = oq.reason;
      out.target.record = oq.record || '';
      var rr = recordEntry(c.eti, x.subject, oq.record);
      if (rr) out.record = { id: oq.record || latestRecordId(c.eti, x.subject), date: rr.diagnosedAt || '', typeName: rr.typeName || '', typeCode: rr.typeCode || '', latest: !oq.record };
      out.status = oq.status === 'eligible' ? 'buyable' : oq.status === 'withdrawn' ? 'stopped' : oq.status === 'unavailable' ? (PREP_REASONS.indexOf(oq.reason) >= 0 ? 'preparing' : 'stopped') : oq.status;
      return out;
    }
    // 二人の相性
    out.priceJPY = out.fullJPY = key === 'pair_detail' ? ((state.testPrices || {}).pair_detail | 0) : PAIR_PRICE_JPY;
    if (key === 'pair_detail') out.testPrice = true;
    if (!buyer) { out.status = 'login'; return out; }
    var list = state.pairPurchases || [], prod = key === 'pair_detail' ? 'pair_detail' : 'pair_report';
    var pend = list.filter(function (z) { return (z.product || 'pair_report') === prod && z.buyer === buyer && z.subject === x.subject && z.status === 'pending'; })[0];
    var pq = key === 'pair_detail' ? pairDetailQuote(state, c.pair, buyer, x.subject) : pairQuote(state, c.pair, buyer, x.subject);
    if (!pq.ok) {
      var paidAny = list.filter(function (z) { return (z.product || 'pair_report') === prod && z.buyer === buyer && z.subject === x.subject && z.status === 'paid'; })[0];
      if (paidAny) { out.status = 'owned'; out.purchase = paidAny.id; return out; }
      out.reason = pq.error;
      out.status = PREP_REASONS.indexOf(pq.error) >= 0 ? 'preparing' : pq.error === 'self_no_diag' || pq.error === 'self_old' ? 'need_diag' : 'stopped';
      return out;
    }
    out.dates = pq.dates; out.types = pq.types;
    if (key === 'pair_detail') { out.priceJPY = pq.totalJPY; out.upgrade = pq.upgrade; out.rebuy = pq.rebuy; if (pq.owned) { out.status = 'owned'; out.purchase = pq.owned; return out; } }
    else if (pq.owned) { var po = list.filter(function (z) { return z.id === pq.owned; })[0]; if (po && (po.product || 'pair_report') === 'pair_report') { out.status = 'owned'; out.purchase = pq.owned; return out; } if (po) { out.status = 'owned'; out.purchase = pq.owned; out.included = true; return out; } }
    if (pend) { out.status = 'pending'; out.order = pend; return out; }
    out.status = flagOn(state, 'checkout_enabled') ? 'buyable' : 'preparing';
    if (out.status === 'preparing') out.reason = 'checkout_off';
    return out;
  }
  // 支払いボタン：見積を取り直し、購入できる時だけ注文を作る（進行中の注文は再開）。kind と id は支払い・取り消しで使う
  function shopStart(state, ctx, buyer, key, t, opId) {
    var c = ctx || {}, x = t || {}, q = shopOffer(state, c, buyer, key, x);
    if (q.status === 'owned') return { state: state, ok: false, error: 'owned', offer: q };
    if (q.status !== 'buyable' && q.status !== 'pending') return { state: state, ok: false, error: q.reason || q.status, offer: q };
    var g = SHOP_GROUP[key], r;
    if (g === 'self') { r = selfStart(state, buyer, (c.records || function () { return []; })(buyer), key, x.record, opId); return r.ok ? { state: r.state, ok: true, kind: 'self', id: r.order && r.order.id, amountJPY: r.order && r.order.amountJPY, offer: q } : r; }
    if (g === 'theme') { r = cardThemeStart(state, buyer, x.code, opId); return r.ok ? { state: r.state, ok: true, kind: 'theme', id: r.purchase && r.purchase.id, amountJPY: r.purchase && r.purchase.amountJPY, offer: q } : r; }
    if (g === 'type') { r = typeReportStartCode(state, buyer, x.code, opId); return r.ok ? { state: r.state, ok: true, kind: 'type', id: r.purchase && r.purchase.id, amountJPY: r.purchase && r.purchase.amountJPY, offer: q } : r; }
    if (g === 'other') { r = createOrder(state, c.eti, buyer, x.subject, key, opId || '', x.record); return r.ok ? { state: r.state, ok: true, kind: 'shared', id: r.order.id, amountJPY: r.order.amountJPY, offer: q } : r; }
    r = key === 'pair_detail' ? pairDetailStart(state, c.pair, buyer, x.subject, opId) : pairStart(state, c.pair, buyer, x.subject, opId);
    return r.ok ? { state: r.state, ok: true, kind: 'pair', id: r.purchase && r.purchase.id, amountJPY: r.purchase && r.purchase.amountJPY, offer: q } : r;
  }
  // テスト決済の確定（Preview。本番は検証済みの決済通知から同じ処理を呼ぶ）
  function shopPay(state, ctx, kind, id, eventId) {
    var c = ctx || {};
    if (kind === 'self') { var so = (state.selfOrders || []).filter(function (x) { return x.id === id; })[0]; return so ? selfConfirm(state, id, eventId, so.amountJPY) : { state: state, ok: false, error: 'not_found' }; }
    if (kind === 'theme') { var ct = (state.cardThemes || []).filter(function (x) { return x.id === id; })[0]; return ct ? cardThemeConfirm(state, id, eventId, ct.amountJPY) : { state: state, ok: false, error: 'not_found' }; }
    if (kind === 'type') { var tp = (state.typeReports || []).filter(function (x) { return x.id === id; })[0]; return tp ? typeReportConfirm(state, id, eventId, tp.amountJPY) : { state: state, ok: false, error: 'not_found' }; }
    if (kind === 'pair') { var pp = (state.pairPurchases || []).filter(function (x) { return x.id === id; })[0]; return pp ? pairConfirm(state, id, eventId, pp.amountJPY) : { state: state, ok: false, error: 'not_found' }; }
    if (kind === 'shared') { var od = (state.orders || []).filter(function (x) { return x.id === id; })[0]; return od ? paymentEvent(state, c.eti, { id: eventId, type: 'paid', order: id, amountJPY: od.amountJPY, currency: 'JPY', env: 'test' }) : { state: state, ok: false, error: 'not_found' }; }
    return { state: state, ok: false, error: 'kind' };
  }
  // ショップの「相手の診断」：最近見た人のうち、販売中の共有記録がある人だけ（公開停止・共有停止・ブロックは外す）
  function shopOtherCandidates(state, store, buyer, recent) {
    var out = [];
    (recent || []).forEach(function (id) {
      if (out.indexOf(id) >= 0 || id === buyer || !state.people[id]) return;
      var any = sharedRecords(store, id).some(function (r) { var q = offerQuote(state, store, buyer, id, 'shared_basic', null, r.id); return q.status === 'eligible' || q.status === 'owned' || q.status === 'pending' || q.reason === 'age_buyer'; });
      if (any) out.push(id);
    });
    return out;
  }
  // 公開名・公開ID（slug）での検索。閲覧できる公開プロフィールだけ
  function shopFindPerson(state, buyer, text) {
    var q = String(text || '').trim().replace(/^@/, '').replace(/^.*#\/p\//, '').toLowerCase();
    if (!q) return [];
    return Object.keys(state.people).filter(function (id) { var p = state.people[id]; return id !== buyer && p.published && !p.suspended && !(buyer && blockedEither(state, buyer, id)) && ((p.slug || '').toLowerCase() === q || (p.name || '').toLowerCase().indexOf(q) >= 0); }).slice(0, 10);
  }
  // 購入できる旅の仲間（相性）
  function shopPairCandidates(state, buyer) { return companionsOf(state, buyer).map(function (c) { return c.id; }).filter(function (id) { return !blockedEither(state, buyer, id); }); }
  // ---- 購入意図（未ログインで押した時。商品・対象・入口だけを短時間保持する。個人情報・外部URLは入れない）----
  var INTENT_TTL_MS = 30 * 60 * 1000, INTENT_FIELD = /^[A-Za-z0-9_-]{0,48}$/;
  function makeIntent(key, t, from, nowMs) {
    var x = t || {};
    if (SHOP_KEYS.indexOf(key) < 0) return null;
    var it = { v: 1, key: key, subject: x.subject || '', record: x.record || '', code: x.code || '', from: from || '', exp: (nowMs || Date.now()) + INTENT_TTL_MS };
    return ['subject', 'record', 'code', 'from'].every(function (k) { return INTENT_FIELD.test(it[k]); }) ? it : null;
  }
  function readIntent(raw, nowMs) {
    var it; try { it = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return null; }
    if (!it || it.v !== 1 || SHOP_KEYS.indexOf(it.key) < 0) return null;
    if (!(it.exp > (nowMs || Date.now()))) return null;
    if (!['subject', 'record', 'code', 'from'].every(function (k) { return INTENT_FIELD.test(it[k] || ''); })) return null;
    return it;
  }
  function setTestPrice(state, actor, key, yen) {
    if (actor !== 'admin') return { state: state, ok: false, error: 'forbidden' };
    if (['shared_full', 'pair_detail'].indexOf(key) < 0) return { state: state, ok: false, error: 'product' };
    var v = Math.max(0, Math.min(100000, yen | 0)), s = ensureCommerce(clone(state)); s.testPrices[key] = v; return { state: s, ok: true };
  }

  return {
    // 第38回
    pairLib2: pairLib2, pairFacts: pairFacts, PAIR_CHAPTERS_V2: PAIR_CHAPTERS_V2,
    latestRecordId: latestRecordId, sharedRecords: sharedRecords, recordEntry: recordEntry, sharedPriceOf: sharedPriceOf, TEST_PRICE_DEFAULTS: TEST_PRICE_DEFAULTS, applySelfGrants: applySelfGrants, selfQuote: selfQuote, selfStart: selfStart, selfConfirm: selfConfirm, pairDetailQuote: pairDetailQuote, pairDetailStart: pairDetailStart, typeReportQuoteCode: typeReportQuoteCode, typeReportStartCode: typeReportStartCode, SHOP_KEYS: SHOP_KEYS, SHOP_GROUP: SHOP_GROUP, SHOP_TITLE: SHOP_TITLE, SHOP_GROUP_JA: SHOP_GROUP_JA, shopOffer: shopOffer, shopStart: shopStart, shopPay: shopPay, shopOtherCandidates: shopOtherCandidates, shopFindPerson: shopFindPerson, shopPairCandidates: shopPairCandidates, makeIntent: makeIntent, readIntent: readIntent, INTENT_TTL_MS: INTENT_TTL_MS, setTestPrice: setTestPrice,
    VIS_LEVELS: VIS_LEVELS, VIS_KEYS: VIS_KEYS, BLOCK_IDS: BLOCK_IDS, FILTERS: FILTERS, ELEMENT_KEYS: ELEMENT_KEYS, LIMITS: LIMITS, dataUriBytes: dataUriBytes, TYPE_ELEMENT: TYPE_ELEMENT, searchTravelers: searchTravelers,
    recommend: recommend, commonPoints: commonPoints, likeCount: likeCount, toggleLike: toggleLike, recordVisit: recordVisit, footprints: footprints,
    completeness: completeness, setProfile: setProfile,
    CATEGORIES: CATEGORIES, DISCLOSE_FIELDS: DISCLOSE_FIELDS, INVITE_REPLIES: INVITE_REPLIES, REPORT_PRICE_JPY: REPORT_PRICE_JPY, SUBSCRIPTION: SUBSCRIPTION,
    PRODUCTS: PRODUCTS, CONSENT_KINDS: CONSENT_KINDS, REPORT_REASONS: REPORT_REASONS, BADGES: BADGES, TITLES: TITLES, COSMETICS: COSMETICS, DRAW: DRAW, EVENTS: EVENTS,
    blockedEither: blockedEither, isLinked: isLinked, unlink: unlink, setEtiConsent: setEtiConsent, etiStatus: etiStatus, etiOwned: etiOwned, etiQuote: etiQuote,
    etiStartPurchase: etiStartPurchase, etiConfirm: etiConfirm, etiCancel: etiCancel, readEti: readEti, tokyoDay: tokyoDay, subscribe: subscribe, cancelSubscription: cancelSubscription,
    isMember: isMember, advancedSearch: advancedSearch, saveSearch: saveSearch, memberUnlock: memberUnlock, canReadResonance: canReadResonance, readResonance: readResonance,
    block: block, unblock: unblock, mute: mute, isMuted: isMuted, reportAbuse: reportAbuse, reportsAbout: reportsAbout, adminAction: adminAction, setInviteOff: setInviteOff,
    awardBadge: awardBadge, badgesOf: badgesOf, titleOf: titleOf, setBadgeDisplay: setBadgeDisplay, cosmetic: cosmetic, ownsCosmetic: ownsCosmetic, buyCosmetic: buyCosmetic,
    canUseCosmetic: canUseCosmetic, equip: equip, unequip: unequip, drawsLeft: drawsLeft, pray: pray, exchangeShards: exchangeShards, eventPayload: eventPayload, etiOf: etiOf,
    DESIGN_OPTIONS: DESIGN_OPTIONS, LEGACY_THEME: LEGACY_THEME, DESIGN_EDIT_KEYS: DESIGN_EDIT_KEYS, ELEMENT_THEME: ELEMENT_THEME, PALETTES: PALETTES, pageTheme: pageTheme, themeVars: themeVars, cardElementOf: cardElementOf, accentFor: accentFor, contrast: contrast, mixHex: mixHex, cleanDesign: cleanDesign, DEFAULT_DESIGN: DEFAULT_DESIGN, setDesign: setDesign, MEDIA_LIMITS: MEDIA_LIMITS, imageCount: imageCount, mediaBytes: mediaBytes, addMedia: addMedia,
    BLOCK_TYPES: BLOCK_TYPES, TEMPLATES: TEMPLATES, STARTERS: STARTERS, BLOCK_LIMITS: BLOCK_LIMITS, cleanUrl: cleanUrl, urlHost: urlHost, videoPlatform: videoPlatform,
    blockIsEmpty: blockIsEmpty, addBlock: addBlock, updateBlock: updateBlock, removeBlock: removeBlock, applyStarter: applyStarter,
    GAMES_MAX: GAMES_MAX, GAME_LEN: GAME_LEN, cleanGames: cleanGames, cleanGameName: cleanGameName, setGames: setGames,
    PARAM_KEYS: PARAM_KEYS, PARAM_DEF: PARAM_DEF, PARAM_FIVE: PARAM_FIVE, PARAM_SHOW: PARAM_SHOW, selfCardOf: selfCardOf, jaganCardOf: jaganCardOf, NATION_CODE: NATION_CODE, NATION_MEANING: NATION_MEANING, fullTypeCode: fullTypeCode, setParamPublic: setParamPublic, paramsFor: paramsFor, paramCompare: paramCompare,
    PAIR_PRICE_JPY: PAIR_PRICE_JPY, PAIR_CHAPTERS: PAIR_CHAPTERS, pairAllowed: pairAllowed, setPairAllow: setPairAllow, pairEligible: pairEligible, setPairOptOut: setPairOptOut, pairOptedOut: pairOptedOut, pairPaid: pairPaid, pairQuote: pairQuote, pairStart: pairStart, pairConfirm: pairConfirm, pairCancel: pairCancel, pairRead: pairRead, pairSetShare: pairSetShare, pairReportsOf: pairReportsOf, PAIR_INVITE_DAYS: PAIR_INVITE_DAYS, createPairInvite: createPairInvite, pairInviteStatus: pairInviteStatus,
    CARD_THEME_KEYS: CARD_THEME_KEYS, CARD_THEME_JA: CARD_THEME_JA, CARD_THEME_EL_JA: CARD_THEME_EL_JA, cardThemeProductId: cardThemeProductId, cardThemeOwned: cardThemeOwned, cardThemesOf: cardThemesOf, cardThemeQuote: cardThemeQuote, cardThemeStart: cardThemeStart, cardThemeConfirm: cardThemeConfirm, cardThemeCancel: cardThemeCancel, cardThemeRefund: cardThemeRefund, cardThemeFor: cardThemeFor,
    PREMIUM_THEMES: PREMIUM_THEMES, themeOwned: themeOwned, themeStart: themeStart, themeConfirm: themeConfirm,
    SHARE_TERMS_VERSION: SHARE_TERMS_VERSION, SHARED_PRODUCTS: SHARED_PRODUCTS, FLAG_KEYS: FLAG_KEYS, FLAG_DEFAULTS: FLAG_DEFAULTS, ensureCommerce: ensureCommerce, flagOn: flagOn, setFlag: setFlag, diagElementOf: diagElementOf, editionOf: editionOf, shareConsentOf: shareConsentOf, setShareConsent: setShareConsent, shareNeedsReview: shareNeedsReview, isAdultVerified: isAdultVerified, demoVerifyAge: demoVerifyAge, ownedShared: ownedShared, offerQuote: offerQuote, createOrder: createOrder, paymentEvent: paymentEvent, fulfillOrder: fulfillOrder, adminRefund: adminRefund, reconcile: reconcile, readShared: readShared, sharedSample: sharedSample, ownStage: ownStage, ownElement: ownElement, bgCaps: bgCaps, cardUnlock: cardUnlock, setBgChoice: setBgChoice, sharedLibrary: sharedLibrary, unusedBenefit: unusedBenefit, markBenefitSeen: markBenefitSeen, setPurchaseFeedback: setPurchaseFeedback, setEmergencyStop: setEmergencyStop, markRowsSeen: markRowsSeen, rowSeen: rowSeen, connCounts: connCounts, dissolveCompanion: dissolveCompanion, dissolveAt: dissolveAt, talkPlan: talkPlan, TALK_LINES: TALK_LINES, WEEKLY_DAYS: WEEKLY_DAYS, moodActive: moodActive, R36_EVENTS: R36_EVENTS, SERVER_ONLY_EVENTS: SERVER_ONLY_EVENTS, logMetric: logMetric, aggregateDaily: aggregateDaily, aggregateCsv: aggregateCsv,
    ABOUT_MAX: ABOUT_MAX, ABOUT_LINES: ABOUT_LINES, cleanAbout: cleanAbout, OSHI_NOTE_MAX: OSHI_NOTE_MAX, OSHI_NOTE_LINES: OSHI_NOTE_LINES, cleanOshiNotes: cleanOshiNotes, PTAG_GROUPS: PTAG_GROUPS, PTAG_TIME: PTAG_TIME, PTAG_MAX: PTAG_MAX, PTAG_COLLAPSED: PTAG_COLLAPSED, PTAG_LEGACY_ALIAS: PTAG_LEGACY_ALIAS, searchProfileTags: searchProfileTags, cleanProfileTags: cleanProfileTags, setProfileTags: setProfileTags, ptagNorm: ptagNorm, setReactVis: setReactVis, reactVisOf: reactVisOf, REACT_VIS_JA: REACT_VIS_JA, setThemeClock: setThemeClock, themeSalePhase: themeSalePhase, themeSaleLabel: themeSaleLabel, THEME_SALE_LABEL: THEME_SALE_LABEL, REACT_KINDS: REACT_KINDS,
    interactionGroups: interactionGroups, interactionIsEmpty: interactionIsEmpty, vcMerged: vcMerged, vcConflict: vcConflict, cardVcKey: cardVcKey, WELCOME_EDIT_KEYS: WELCOME_EDIT_KEYS, IG_TITLES: IG_TITLES,
    cleanX: cleanX, setX: setX, xScope: xScope, X_VIS: X_VIS, PAGE_REPORT_REASONS: PAGE_REPORT_REASONS, reactionSummary: reactionSummary, withdrawReaction: withdrawReaction, reactionLog: reactionLog, companionsOf: companionsOf, dailyIntros: dailyIntros, introMatch: introMatch, sharedPoints: sharedPoints, talkHint: talkHint, topicLine: topicLine, soloPair: soloPair, sentEvent: sentEvent, personTags: personTags, styleLines: styleLines, personView: personView, hoursMeet: hoursMeet, reactionCards: reactionCards, visibleCompanions: visibleCompanions, freeTalk: freeTalk, dailyPick: dailyPick, pickEligible: pickEligible, pickScore: pickScore, PICK_WEIGHTS: PICK_WEIGHTS, setRecommend: setRecommend, markReactionsSeen: markReactionsSeen, heartsSentToday: heartsSentToday, starsSentToday: starsSentToday, WELCOME_KEYS: WELCOME_KEYS, WELCOME_DEF: WELCOME_DEF, WELCOME_LEVELS: WELCOME_LEVELS, WELCOME_NOTE_MAX: WELCOME_NOTE_MAX, setWelcome: setWelcome, welcomeIsSet: welcomeIsSet, xHandleOf: xHandleOf, icebreaker: icebreaker, LIKES_MAX: LIKES_MAX, CARD_TAG_ALIAS: CARD_TAG_ALIAS, LIKE_CATALOG: LIKE_CATALOG, likeIcon: likeIcon, WELCOME_OPTS: WELCOME_OPTS, welcomeLabel: welcomeLabel, CARE_OPTS: CARE_OPTS, CARE_TITLES: CARE_TITLES, CARE_NOTE_MAX: CARE_NOTE_MAX, setInteraction: setInteraction, UID_VIS: UID_VIS, uidPublicAllowed: uidPublicAllowed, uidChoices: uidChoices, setUid: setUid, uidFor: uidFor, uidPreview: uidPreview, welcomeSummary: welcomeSummary, welcomeGroups: welcomeGroups, recordView: recordView, pageStats: pageStats, EARLY_UNTIL: EARLY_UNTIL, LAUNCH_DATE: LAUNCH_DATE, MEMORIAL_DAYS: MEMORIAL_DAYS, MEMORIAL_NAME: MEMORIAL_NAME, memorialFor: memorialFor, SPOT_QUOTE_MAX: SPOT_QUOTE_MAX, spotChoices: spotChoices, setSpot: setSpot, setAvatar: setAvatar, AGE_BANDS: AGE_BANDS, GENDERS: GENDERS, ageParts: ageParts, ageOk: ageOk, ageMinor: ageMinor, ageShort: ageShort, genderOf: genderOf, ADULT_AGE: ADULT_AGE, setAgeGender: setAgeGender, GENDER_PREFS: GENDER_PREFS, HEADLINE_MAX: HEADLINE_MAX, HEADLINE_LINES: HEADLINE_LINES, cleanHeadline: cleanHeadline, HL_ICONS: HL_ICONS, HL_MAX: HL_MAX, HL_TEXT_MAX: HL_TEXT_MAX, highlightSuggestions: highlightSuggestions, setHighlights: setHighlights, MOODS: MOODS, MOOD_NOTE_MAX: MOOD_NOTE_MAX, setMood: setMood, setProofMain: setProofMain, splitProofs: splitProofs, commonFor: commonFor, CLOSENESS: CLOSENESS, CLOSE_MAX: CLOSE_MAX, CLOSE_NOTE_MAX: CLOSE_NOTE_MAX, setCloseness: setCloseness, TOGETHER_MAX: TOGETHER_MAX, composeTogether: composeTogether, setTogether: setTogether, RV_QUESTIONS: RV_QUESTIONS, VALUES_SHOW_MAX: VALUES_SHOW_MAX, talkTopics: talkTopics, AREAS: AREAS, AREA_ORDER: AREA_ORDER, areaOf: areaOf, groupByArea: groupByArea, INTRO_QUESTIONS: INTRO_QUESTIONS, INTRO_ANSWER_MAX: INTRO_ANSWER_MAX, composeIntro: composeIntro, BATTLE_STYLES: BATTLE_STYLES, BATTLE_MAX: BATTLE_MAX, BATTLE_KEEP: BATTLE_KEEP, PLAY_MAX: PLAY_MAX, GAME_LIKES: GAME_LIKES, cleanPlay: cleanPlay, playOf: playOf, likeName: likeName, LIKE_ALIAS: LIKE_ALIAS, battleById: battleById, setBattle: setBattle, CHARACTERS: CHARACTERS, WEAPONS: WEAPONS, charOf: charOf, PARTY_MAX: PARTY_MAX, setParties: setParties, STAR_REASONS: STAR_REASONS, firstTopics: firstTopics, resonanceHeadline: resonanceHeadline, SHARED_FIELDS: SHARED_FIELDS, ILLUST_MAX: ILLUST_MAX, illustrations: illustrations, cardToProfile: cardToProfile, profileToCard: profileToCard, setShared: setShared, SETUP_STEPS: SETUP_STEPS, completeSetup: completeSetup,
    PHASE1: PHASE1, PHASE2: PHASE2, featureOn: featureOn, setPhase2Preview: setPhase2Preview,
    PROOF_TIERS: PROOF_TIERS, PROOF_TIER_JA: PROOF_TIER_JA, proofTier: proofTier, EMBLEM_STAGE: EMBLEM_STAGE, emblemPath: emblemPath, setProofPublic: setProofPublic, isProofPublic: isProofPublic, proofsFor: proofsFor, proofNextStep: proofNextStep,
    typeReportOwned: typeReportOwned, typeReportOffer: typeReportOffer, typeReportStart: typeReportStart, typeReportConfirm: typeReportConfirm, typeReportCancel: typeReportCancel,
    canReadTypeReport: canReadTypeReport, typeReportsOf: typeReportsOf,
    initialState: initialState, slugOf: slugOf, personBySlug: personBySlug, categoryOf: categoryOf,
    publicProfile: publicProfile, searchByLike: searchByLike, commonLikes: commonLikes, hoursOverlap: hoursOverlap,
    freeCompat: freeCompat, quote: quote, startPurchase: startPurchase, confirmPayment: confirmPayment, cancelPurchase: cancelPurchase, readReport: readReport,
    today: today, sendHeart: sendHeart, sendStar: sendStar, isMutual: isMutual, inbox: inbox,
    grant: grant, revoke: revoke, disclosedTo: disclosedTo, sendInvite: sendInvite, replyInvite: replyInvite, setOwnerFlags: setOwnerFlags,
  };
});

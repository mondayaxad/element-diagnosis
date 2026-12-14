// 第15回：二人の相性解析（計算・同意・購入・撤回・招待）、伝えたいことのアイコン選択、追加テーマ、始まりの星、計測イベント
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../js/seien-core.js');
const P = require('../js/seien-pair.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const store = require('../assets/seien/pair-demo.json');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const fresh0 = () => C.initialState(demo, { sessionId: 't', profiles });
// 第37回：相性解析は「旅の仲間（相互スター）」＋販売フラグ pair_paid が ON の時だけ。以下の購入・閲覧の確認は、B と S6 を仲間・販売 ON にして行う
const mutual = (s, a, b) => { const t = s.starTransfers; const at = (s.seq = (s.seq | 0) + 1); if (!t.some((x) => x.from === a && x.to === b)) t.push({ from: a, to: b, at }); if (!t.some((x) => x.from === b && x.to === a)) t.push({ from: b, to: a, at: at + 1 }); s.seq = at + 1; return s; };
const fresh = () => { const s = C.ensureCommerce(fresh0()); s.flags.pair_paid = true; return mutual(s, 'B', 'S6'); };

function rec(v, over) {
  const sc = { personality: {}, style: {}, values: {} };
  for (const c of P.CATS) for (const k of c.axes) sc[c.id][k] = typeof v === 'function' ? v(c.id, k) : v;
  return Object.assign({ source: 'diagnosis', recordId: 'r', diagnosisVersion: 'ETI-2.0', scoringVersion: 'ETI-SCORE-2.0.0', scores: sc }, over || {});
}

test('R15-01 計算：同じなら100、正反対なら0、入れ替えても同じ、総合は 0.4/0.3/0.3', () => {
  assert.equal(P.scores(rec(50), rec(50)).total, 100);
  assert.equal(P.scores(rec(0), rec(100)).total, 0);
  const a = rec((c, k) => (k.charCodeAt(0) * 7) % 101), b = rec((c, k) => (k.charCodeAt(0) * 13) % 101);
  assert.deepEqual(P.scores(a, b), P.scores(b, a));
  const s = P.scores(a, b);
  const raw = 0.4 * s.catsRaw.personality + 0.3 * s.catsRaw.style + 0.3 * s.catsRaw.values;
  assert.equal(s.total, Math.round(raw));
  assert.deepEqual(P.WEIGHTS, { personality: 0.4, style: 0.3, values: 0.3 });
  // カテゴリ＝100−二乗平均平方根
  const one = rec(50); one.scores.style.AGY = 90;
  assert.equal(Math.round(P.scores(one, rec(50)).catsRaw.style * 100) / 100, Math.round((100 - Math.sqrt(1600 / 5)) * 100) / 100);
});

test('R15-02 計算：情緒の揺れやすさ（N）は他人に渡す比較に使わない。違う人なら違う結果。同じ入力なら毎回同じ', () => {
  assert.deepEqual(P.CATS[0].axes, ['E', 'O', 'C', 'A']);
  // 第39回：通常版の相性解析は N を含む20軸（統合仕様）。旧版（0.1.0）の計算は4軸のまま。N があっても旧版の結果は変わらない
  const noN = JSON.parse(JSON.stringify(store.people.B)); delete noN.scores.personality.N;
  assert.deepEqual(P.scores(noN, store.people.S6), P.scores(store.people.B, store.people.S6));
  const B = store.people.B, r1 = P.scores(B, store.people.S6), r2 = P.scores(B, store.people.S9), r3 = P.scores(B, store.people.A);
  assert.ok(new Set([r1.total, r2.total, r3.total]).size >= 2);
  assert.deepEqual(P.scores(B, store.people.S6), r1);
});

test('R15-03 検証：欠損・NaN・範囲外・古い版・自己申告は計算しない', () => {
  assert.equal(P.validate(rec(50)).ok, true);
  const nan = rec(50); nan.scores.values.SD = NaN; assert.equal(P.validate(nan).ok, false);
  const miss = rec(50); delete miss.scores.style.REL; assert.equal(P.validate(miss).ok, false);
  const big = rec(50); big.scores.personality.E = 140; assert.equal(P.validate(big).ok, false);
  assert.equal(P.validate(rec(50, { scoringVersion: 'ETI-SCORE-1.0.0' })).error, 'old_version');
  assert.equal(P.validate(rec(50, { source: 'self' })).ok, false);
});

test('R15-04 第37回：旅の仲間になったら購入できる（相手ごとの許可は使わない）。販売OFF・仲間でない・本人の停止・未成年・自分は不可', () => {
  let s = fresh();
  assert.equal(C.pairEligible(s, store, 'B', 'S6').ok, true);
  // 相手ごとの許可を外しても、仲間なら購入できる
  assert.equal(C.pairEligible(C.setPairAllow(s, 'S6', 'B', false).state, store, 'B', 'S6').ok, true);
  // 販売 OFF（初期値）では購入できない
  assert.equal(C.pairEligible(fresh0(), store, 'B', 'S6').reason, 'pair_off');
  // 仲間になる前（片側だけのスター・ハートだけ）は不可
  const one = C.ensureCommerce(fresh0()); one.flags.pair_paid = true; one.starTransfers = one.starTransfers.filter((t) => !((t.from === 'S6' && t.to === 'B') || (t.from === 'B' && t.to === 'S6')));
  one.starTransfers.push({ from: 'B', to: 'S6', at: 999 });
  assert.equal(C.pairEligible(one, store, 'B', 'S6').reason, 'not_companion');
  // 解除した後は不可
  assert.equal(C.pairEligible(C.dissolveCompanion(s, 'B', 'S6').state, store, 'B', 'S6').reason, 'not_companion');
  // 本人の設定で止める
  assert.equal(C.pairEligible(C.setPairOptOut(s, 'S6', true).state, store, 'B', 'S6').reason, 'subject_opt_out');
  assert.equal(C.pairEligible(C.setPairOptOut(s, 'B', true).state, store, 'B', 'S6').reason, 'self_opt_out');
  assert.equal(C.pairEligible(s, store, 'B', 'B').reason, 'not_found');
  assert.equal(C.pairEligible(s, store, '', 'S6').reason, 'login');
  const m = fresh(); m.people.S6.minor = true;
  assert.equal(C.pairEligible(m, store, 'B', 'S6').reason, 'minor');
  // 確定の時にも確かめ直す：注文後に解除したら納品しない
  let t = fresh(); const r = C.pairStart(t, store, 'B', 'S6', 'o'); t = C.dissolveCompanion(r.state, 'B', 'S6').state;
  const c = C.pairConfirm(t, r.purchase.id, 'e', 1000);
  assert.equal(c.error, 'not_eligible'); assert.equal(c.purchase.status, 'refund_due');
});

test('R15-05 購入：二重に作らない・確定は同じ通知を1回だけ・金額の食い違いと取消後の確定は拒否', () => {
  let s = fresh();
  const q = C.pairQuote(s, store, 'B', 'S6');
  assert.equal(q.ok, true); assert.equal(q.totalJPY, 1000); assert.equal(C.PAIR_PRICE_JPY, 1000);
  let r = C.pairStart(s, store, 'B', 'S6', 'op1'); s = r.state; const id = r.purchase.id;
  assert.equal(C.pairStart(s, store, 'B', 'S6', 'op2').pending, true);
  assert.equal(C.pairRead(s, store, 'B', id).error, 'pending');
  assert.equal(C.pairConfirm(s, id, 'ev1', 500).error, 'amount_mismatch');
  r = C.pairConfirm(s, id, 'ev1', 1000); s = r.state; assert.equal(r.purchase.status, 'paid');
  assert.equal(C.pairConfirm(s, id, 'ev1', 1000).duplicate, true);
  assert.equal(C.pairStart(s, store, 'B', 'S6', 'op3').already, true);
  assert.equal(C.pairRead(s, store, 'B', id).ok, true);
  let t = fresh(); r = C.pairStart(t, store, 'B', 'S6', 'x'); t = r.state;
  assert.equal(C.pairCancel(t, r.purchase.id, 'S6').error, 'forbidden');
  t = C.pairCancel(t, r.purchase.id, 'B').state;
  assert.equal(C.pairConfirm(t, r.purchase.id, 'ev9', 1000).error, 'canceled');
});

function bought() {
  let s = fresh(); let r = C.pairStart(s, store, 'B', 'S6', 'o'); s = r.state;
  s = C.pairConfirm(s, r.purchase.id, 'e', 1000).state; return { s, id: r.purchase.id };
}

test('R15-06 読む：相手は双方が「相手も読める」を選んだ時だけ。非公開・ブロック・診断の更新で止まる（第37回：仲間の解除・販売停止では止めない＝実売前に確定）', () => {
  let { s, id } = bought();
  assert.equal(C.pairRead(s, store, 'S6', id).error, 'forbidden');
  assert.equal(C.pairRead(s, store, 'A', id).error, 'forbidden');
  s = C.pairSetShare(s, 'B', id, true).state; assert.equal(C.pairRead(s, store, 'S6', id).error, 'forbidden');
  s = C.pairSetShare(s, 'S6', id, true).state; assert.equal(C.pairRead(s, store, 'S6', id).ok, true);
  assert.equal(C.pairReportsOf(s, 'S6').length, 1);
  assert.equal(C.pairRead(C.dissolveCompanion(s, 'B', 'S6').state, store, 'B', id).ok, true);
  const u = JSON.parse(JSON.stringify(s)); u.people.S6.published = false; assert.equal(C.pairRead(u, store, 'B', id).error, 'withdrawn');
  const st2 = JSON.parse(JSON.stringify(store)); st2.people.S6.recordId = 'dr_new';
  assert.equal(C.pairRead(s, st2, 'B', id).error, 'record_changed');
});

test('R15-07 レポート：章立て・共通点と違い・算出方法。生回答や N を含まない', () => {
  const { s, id } = bought();
  const r = C.pairRead(s, store, 'B', id);
  const rep = r.report;
  // 第39回：通常版（第46回で本編8面＋詳細4面）（購入時の版で固定）
  assert.equal(r.v2, true);
  assert.ok(rep.scores.total >= 0 && rep.scores.total <= 100);
  assert.ok([11, 12].includes(rep.chapters.length), '二人ともプロフィールが空なら一緒に楽しめる面を関わり方に統合');
  const js = JSON.stringify(r);
  assert.doesNotMatch(js, /answers|rawAnswers/);
});

test('R15-08 招待：ランダムな識別子・7日の期限・1日5件まで。URL に個人情報を入れない', () => {
  let s = fresh(); const now = Date.UTC(2026, 11, 10);
  assert.equal(C.createPairInvite(s, 'B', 'short', now).error, 'token');
  assert.equal(C.createPairInvite(s, 'B', 'name=澪&answers=1234567890', now).error, 'token');
  for (let i = 0; i < 5; i++) s = C.createPairInvite(s, 'B', 'tok_abcdefghijklmn' + i, now).state;
  assert.equal(C.createPairInvite(s, 'B', 'tok_abcdefghijklmnX', now).error, 'limit');
  assert.equal(C.pairInviteStatus(s, 'tok_abcdefghijklmn0', now).ok, true);
  assert.equal(C.pairInviteStatus(s, 'tok_abcdefghijklmn0', now + 8 * 86400000).error, 'expired');
  const app = read('js/seien-app.js');
  assert.match(app, /#\/pairinvite\/' \+/);
  assert.match(app, /crypto\.getRandomValues/);
});

test('R15-09 追加テーマ：リリース時は販売しない。旧テーマは選べず、試着・購入の入口も出さない（仕組みは将来用に残す）', () => {
  let s = fresh();
  assert.deepEqual(Object.keys(C.PREMIUM_THEMES), []);
  assert.equal(C.setDesign(s, 'B', 'B', { theme: 'dream' }).error, 'design');
  assert.equal(C.setDesign(s, 'B', 'B', { theme: 'silver' }).ok, true);
  assert.equal(C.themeStart(s, 'B', 'dream', 'o1').ok, false);
  const app = read('js/seien-app.js');
  assert.doesNotMatch(app, /theme-buy|UI\.tryTheme/);
});

test('R15-10 始まりの星：公開開始から30日以内に参加した人だけ。1アカウント1回', () => {
  assert.equal(C.MEMORIAL_NAME, '始まりの星'); assert.equal(C.MEMORIAL_DAYS, 30);
  const s = fresh();
  s.people.B.joinedAt = C.LAUNCH_DATE; assert.equal(C.memorialFor(s, 'B', 'B').label, '始まりの星');
  s.people.B.joinedAt = '2026-12-30'; assert.ok(C.memorialFor(s, 'B', 'B'));
  s.people.B.joinedAt = '2026-12-31'; assert.equal(C.memorialFor(s, 'B', 'B'), null);
  s.people.B.joinedAt = '2026-11-30'; assert.equal(C.memorialFor(s, 'B', 'B'), null);
});

test('R15-11 伝えたいこと：アイコンは一覧から日本語の名前つきで選ぶ。文字は20字・空の項目は出さない', () => {
  const app = read('js/seien-app.js');
  const hl = app.slice(app.indexOf('function hlSheet'), app.indexOf('function hlSheet') + 4000);
  assert.match(hl, /hl-pick/); assert.match(hl, /aria-haspopup/); assert.match(hl, /role="listbox"/);
  assert.match(hl, /maxlength="' \+ C\.HL_TEXT_MAX/); assert.equal(C.HL_TEXT_MAX, 20);
  const r = C.setHighlights(fresh(), 'B', 'B', [{ icon: 'moon', text: '' }, { icon: 'moon', text: '夜にのんびり' }]);
  assert.equal(r.ok, true); assert.deepEqual(r.state.people.B.highlights, [{ icon: 'moon', text: '夜にのんびり' }]);
  for (const ja of ['写真', '元素', '夜', '朝', '推し', 'その他', '戦闘', '読書', 'カフェ', '創作']) assert.match(app, new RegExp("'" + ja + "'"), ja);
});

test('R15-12 計測：循環を測るイベントを受け付ける。名前・本文・UID は送らない', () => {
  for (const n of ['view_public_profile', 'share_intent_click', 'sign_up_completed', 'diagnosis_completed', 'product_preview', 'checkout_started', 'purchase_confirmed', 'invite_created', 'invite_accepted', 'pair_eligible', 'pair_report_viewed', 'reaction_sent', 'mutual_star', 'contact_outbound', 'return_visit']) assert.ok(C.eventPayload(n, {}), n);
  const e = C.eventPayload('pair_eligible', { product: 'pair_report', name: '澪', uid: '800000000', text: 'こんにちは' });
  assert.equal(e.params.name, undefined); assert.equal(e.params.uid, undefined); assert.equal(e.params.text, undefined);
  assert.equal(e.params.product, 'pair_report');
});

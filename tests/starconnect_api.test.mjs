// 星縁スターコネクトの API（lib/starconnect.mjs）：旗・本人確認・プロフィールの保存・ハート／スターの規則（seien-core と同じ）・
//   ブロック・相性解析（公開範囲・同意・逆視点の無料配布・同じ二人は1回だけ・受取拒否・撤回で閲覧停止）。
//   DB はメモリ上の模型（tests/fixtures/fake_starconnect_db.js）、Stripe は偽物（tests/fixtures/fake_stripe.js）。
import test from 'node:test';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHandler, xUrlOf, pairAllowedBy, recOf, tokyoDay, PAIR_TERMS_VERSION } from '../lib/starconnect.mjs';

const require = createRequire(import.meta.url);
const { PREVIEW_ENV } = require('./fixtures/server_env');
const { fakeStripe } = require('./fixtures/fake_stripe');
const { createFakeDb } = require('./fixtures/fake_starconnect_db');

const ORIGIN = 'https://element-diagnosis-git-release-c-preview-nmkw0322-4497s-projects.vercel.app';
const HOST = new URL(ORIGIN).host;
const ENV = { ...PREVIEW_ENV, STARCONNECT_ENABLED: 'true', STARCONNECT_PAIR_SALES_OPEN: 'true', COMPLETE_CHECKOUT_ORIGIN: ORIGIN };
const S1 = { personality: { E: 60, O: 55, C: 70, A: 65, N: 30 }, style: { AGY: 50, REL: 70, ROL: 60, REF: 55, AUT: 40 }, values: { SD: 50, ST: 45, HE: 60, AC: 70, PO: 35, SE: 55, CO: 50, TR: 40, BE: 75, UN: 65 } };
const S2 = { personality: { E: 40, O: 70, C: 45, A: 60, N: 50 }, style: { AGY: 65, REL: 45, ROL: 50, REF: 70, AUT: 60 }, values: { SD: 70, ST: 65, HE: 50, AC: 55, PO: 45, SE: 40, CO: 35, TR: 30, BE: 60, UN: 70 } };

function setup(env = ENV) {
  const db = createFakeDb();
  const stripe = fakeStripe();
  const h = createHandler({ env, fetchImpl: db.fetchImpl, stripeFactory: stripe.factory, logger: { error() {} } });
  async function call(op, body, token, extra = {}) {
    const res = { statusCode: 0, headers: {}, body: null, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { this.body = b ? JSON.parse(b) : null; return this; } };
    const req = { method: extra.method || 'POST', url: `/api/starconnect?op=${op}`, headers: { host: HOST, 'content-type': 'application/json', origin: extra.origin || ORIGIN, ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) };
    await h(req, res, op);
    return res;
  }
  return { db, stripe, call };
}
async function member(env, token, name, scores, extra) {
  const uid = env.db.addUser(token);
  if (scores) env.db.addRecord(uid, scores, extra);
  const r = await env.call('save', { shared: { name }, published: true, listed: true }, token);
  assert.equal(r.statusCode, 200, JSON.stringify(r.body));
  return r.body.profile;
}

test('旗が無ければ 404（今のマイページのまま）。未ログインは 401、別サイトからの送信は 403', async () => {
  const off = setup({ ...ENV, STARCONNECT_ENABLED: '' });
  assert.equal((await off.call('me', {}, 't')).statusCode, 404);
  const e = setup();
  assert.equal((await e.call('me', {})).statusCode, 401);
  e.db.addUser('ta');
  assert.equal((await e.call('me', {}, 'ta', { origin: 'https://evil.example' })).statusCode, 403);
  assert.equal((await e.call('me', {}, 'ta', { method: 'GET' })).statusCode, 405);
  const me = await e.call('me', {}, 'ta');
  assert.equal(me.statusCode, 200);
  assert.equal(me.body.profile, null);
});

test('プロフィール：作成・項目の保存（seien-core の規則で整える）・X は専用の1項目・公開をやめると一覧からも外れる', async () => {
  const e = setup();
  const p = await member(e, 'ta', 'あかり');
  assert.match(p.slug, /^sc-[0-9a-f]{10}$/);
  let r = await e.call('save', { profile: { about: '探索が好き', playstyle: ['探索', '存在しない選択肢'] }, x: '@akari_01' }, 'ta');
  assert.equal(r.statusCode, 200);
  assert.equal(r.body.profile.profile.about, '探索が好き');
  assert.deepEqual(r.body.profile.profile.playstyle, ['探索']);
  assert.equal(r.body.profile.xUrl, 'https://x.com/akari_01');
  assert.equal((await e.call('save', { x: 'https://evil.example/akari' }, 'ta')).body.error, 'x_url');
  assert.equal((await e.call('save', { name: 'x' }, 'ta')).statusCode, 400); // 知らない項目は受け付けない
  r = await e.call('save', { published: false }, 'ta');
  assert.equal(r.body.profile.published, false);
  assert.equal(r.body.profile.listed, false);
  // 公開していない人は、他の人の一覧にも個別ページにも出ない
  await member(e, 'tb', 'ぼたん');
  const list = await e.call('people', {}, 'tb');
  assert.equal(list.body.people.length, 0);
  assert.equal((await e.call('person', { slug: p.slug }, 'tb')).statusCode, 404);
  assert.equal(xUrlOf('https://twitter.com/abc_d/'), 'https://x.com/abc_d');
  assert.equal(xUrlOf('javascript:alert(1)'), undefined);
});

test('ハート：同じ相手は1日1回・1日10人まで。スター：新しいスターは1日3人まで、返信は数えない。相互スターで旅の仲間', async () => {
  const e = setup();
  const a = await member(e, 'ta', 'あかり');
  const others = [];
  for (let i = 0; i < 11; i++) others.push(await member(e, 't' + i, '旅人' + i));
  let r = await e.call('heart', { to: others[0].id }, 'ta');
  assert.equal(r.statusCode, 200); assert.equal(r.body.left, 9);
  assert.equal((await e.call('heart', { to: others[0].id }, 'ta')).body.duplicate, true);
  for (let i = 1; i < 10; i++) assert.equal((await e.call('heart', { to: others[i].id }, 'ta')).statusCode, 200);
  assert.equal((await e.call('heart', { to: others[10].id }, 'ta')).body.error, 'limit');
  for (let i = 0; i < 3; i++) assert.equal((await e.call('star', { to: others[i].id, reason: 'talk' }, 'ta')).statusCode, 200);
  assert.equal((await e.call('star', { to: others[3].id }, 'ta')).body.error, 'star_limit');
  assert.equal((await e.call('star', { to: others[4].id, reason: 'free text' }, 'ta')).body.error, 'reason');
  // 相手からの返信は無料で、相互スター＝旅の仲間
  r = await e.call('star', { to: a.id }, 't0');
  assert.equal(r.body.mutual, true);
  const me = await e.call('me', {}, 'ta');
  assert.equal(me.body.companions.length, 1);
  assert.equal(me.body.companions[0].name, '旅人0');
  assert.equal(me.body.reactions.starsOut.length, 3);
  assert.equal(me.body.limits.starsLeft, 0);
  // 旅の仲間になったスターは取り消せない。ハートは取り消せるが、その日の回数は戻らない
  assert.equal((await e.call('withdraw', { to: others[0].id, kind: 'star' }, 'ta')).body.error, 'mutual');
  assert.equal((await e.call('withdraw', { to: others[1].id, kind: 'heart' }, 'ta')).statusCode, 200);
  assert.equal((await e.call('heart', { to: others[10].id }, 'ta')).body.error, 'limit');
  assert.equal(e.db.T.sc_withdrawn.length, 1);
});

test('ブロック：した側もされた側も、ハート・スター・個別ページ・相性解析ができない', async () => {
  const e = setup();
  const a = await member(e, 'ta', 'あかり', S1);
  const b = await member(e, 'tb', 'ぼたん', S2);
  assert.equal((await e.call('block', { to: b.id }, 'ta')).statusCode, 200);
  assert.equal((await e.call('heart', { to: a.id }, 'tb')).body.error, 'blocked');
  assert.equal((await e.call('star', { to: b.id }, 'ta')).body.error, 'blocked');
  assert.equal((await e.call('person', { slug: a.slug }, 'tb')).statusCode, 404);
  assert.equal((await e.call('pair-quote', { slug: a.slug }, 'tb')).body.reason, 'blocked');
  assert.equal((await e.call('report', { to: a.id, reason: 'spam', note: 'x' }, 'tb')).statusCode, 200);
});

test('相性解析の公開範囲：新しいページの初期は全会員（作成時に同意の日時と規約の版を残す）', async () => {
  const e = setup();
  await member(e, 'ta', 'あかり', S1);
  const b = await member(e, 'tb', 'ぼたん', S2);
  assert.equal(b.pairVisibility, 'members');
  const row = e.db.T.sc_profiles.find((x) => x.name === 'ぼたん');
  assert.ok(row.pair_consent_at, '同意の日時がある');
  assert.equal(row.pair_terms_version, PAIR_TERMS_VERSION);
  assert.equal((await e.call('pair-quote', { slug: b.slug }, 'ta')).body.canBuy, true);
});

test('相性解析の公開範囲：非公開・全会員・相互スター限定。同意の無い行は、全会員・相互スター限定にできない。相互スターは companions の時だけ条件', async () => {
  const e = setup();
  const a = await member(e, 'ta', 'あかり', S1);
  const b = await member(e, 'tb', 'ぼたん', S2);
  // 同意の無い行（初期値を変える前に作られたページ）
  const row = e.db.T.sc_profiles.find((x) => x.name === 'ぼたん');
  row.pair_visibility = 'private'; row.pair_consent_at = null; row.pair_terms_version = null;
  assert.equal((await e.call('pair-quote', { slug: b.slug }, 'ta')).body.reason, 'private');
  assert.equal((await e.call('save', { pairVisibility: 'members' }, 'tb')).body.error, 'consent_required');
  assert.equal((await e.call('save', { pairVisibility: 'companions', pairConsent: true }, 'tb')).statusCode, 200);
  assert.equal((await e.call('pair-quote', { slug: b.slug }, 'ta')).body.reason, 'companions_only');
  await e.call('save', { pairVisibility: 'members' }, 'tb'); // 同意済みなら範囲だけ変えられる
  const q = await e.call('pair-quote', { slug: b.slug }, 'ta');
  assert.equal(q.body.canBuy, true);
  assert.equal(q.body.amount, 1000);
  assert.equal(pairAllowedBy({ published: false, pair_visibility: 'members' }, true), 'unpublished');
  // 自分に診断記録が無ければ買えない
  await member(e, 'tc', 'こはる');
  assert.equal((await e.call('pair-quote', { slug: b.slug }, 'tc')).body.reason, 'self_no_diag');
  assert.equal(a.pairVisibility, 'members', '新しいページの初期値');
});

test('相性解析の購入：1,000円・支払いをサーバーで確かめると2部（購入者・逆視点）。同じ二人は向きを問わず1回だけ', async () => {
  const e = setup();
  const a = await member(e, 'ta', 'あかり', S1, { element: '炎', weapon: '片手剣', nation: 'モンド' });
  const b = await member(e, 'tb', 'ぼたん', S2, { element: '水', weapon: '長柄', nation: 'フォンテーヌ' });
  await e.call('save', { pairVisibility: 'members', pairConsent: true }, 'tb');
  await e.call('save', { pairVisibility: 'members', pairConsent: true }, 'ta');
  const buy = await e.call('pair-buy', { slug: b.slug }, 'ta');
  assert.equal(buy.statusCode, 200, JSON.stringify(buy.body));
  assert.match(buy.body.checkoutUrl, /^https:\/\/checkout\.stripe\.com\//);
  const sess = Object.values(e.stripe.st.sessions)[0];
  assert.equal(sess.amount_total, 1000);
  assert.equal(sess.metadata.order_id, buy.body.orderId);
  // 同じ注文をもう一度押しても、決済画面は増えない
  assert.equal((await e.call('pair-buy', { slug: b.slug }, 'ta')).body.checkoutUrl, buy.body.checkoutUrl);
  // 未払いでは確定しない
  assert.equal((await e.call('pair-confirm', { orderId: buy.body.orderId }, 'ta')).body.state, 'pending');
  assert.equal((await e.call('pair-confirm', { orderId: buy.body.orderId }, 'tb')).statusCode, 404); // 購入者だけ
  e.stripe.pay(sess.id);
  assert.equal((await e.call('pair-confirm', { orderId: buy.body.orderId }, 'ta')).body.state, 'paid');
  assert.equal(e.db.T.sc_pair_copies.length, 2);
  // 購入者の視点
  const va = await e.call('pair-view', { orderId: buy.body.orderId }, 'ta');
  assert.equal(va.body.ok, true, JSON.stringify(va.body));
  assert.equal(va.body.perspective, 'buyer');
  assert.equal(va.body.a.name, 'あかり'); assert.equal(va.body.b.name, 'ぼたん');
  // 解析対象者は無料で逆視点（自分＝ぼたん）
  const vb = await e.call('pair-view', { orderId: buy.body.orderId }, 'tb');
  assert.equal(vb.body.ok, true);
  assert.equal(vb.body.perspective, 'subject');
  assert.equal(vb.body.a.name, 'ぼたん'); assert.equal(vb.body.b.name, 'あかり');
  assert.equal(va.body.report.total, vb.body.report.total); // 点数は入れ替えても同じ
  // 第三者は読めない
  await member(e, 'tc', 'こはる', S1);
  assert.equal((await e.call('pair-view', { orderId: buy.body.orderId }, 'tc')).statusCode, 404);
  // 逆向き（ぼたん→あかり）は既に持っているので買わない
  const q = await e.call('pair-quote', { slug: a.slug }, 'tb');
  assert.equal(q.body.reason, 'owned');
  assert.equal(q.body.orderId, buy.body.orderId);
  assert.equal((await e.call('pair-buy', { slug: a.slug }, 'tb')).body.error, 'owned');
  const list = await e.call('pair-list', {}, 'tb');
  assert.equal(list.body.reports.length, 1);
  assert.equal(list.body.reports[0].perspective, 'subject');
  assert.equal(list.body.reports[0].otherName, 'あかり');
});

test('受取拒否と受付停止：解析対象者は逆視点を拒否できる。今後の受付を止めても、購入済みは購入時の内容で読める（第2版：撤回で止める仕組みは廃止）', async () => {
  const e = setup();
  await member(e, 'ta', 'あかり', S1);
  const b = await member(e, 'tb', 'ぼたん', S2);
  await e.call('save', { pairVisibility: 'members', pairConsent: true }, 'tb');
  const buy = await e.call('pair-buy', { slug: b.slug }, 'ta');
  e.stripe.pay(Object.values(e.stripe.st.sessions)[0].id);
  await e.call('pair-confirm', { orderId: buy.body.orderId }, 'ta');
  assert.equal((await e.call('pair-refuse', { orderId: buy.body.orderId }, 'ta')).statusCode, 404); // 購入者は拒否するものが無い
  assert.equal((await e.call('pair-refuse', { orderId: buy.body.orderId }, 'tb')).statusCode, 200);
  assert.equal((await e.call('pair-view', { orderId: buy.body.orderId }, 'tb')).statusCode, 404);
  assert.equal((await e.call('pair-list', {}, 'tb')).body.reports.length, 0);
  assert.equal((await e.call('pair-view', { orderId: buy.body.orderId }, 'ta')).body.ok, true); // 購入者には拒否を知らせない
  await e.call('save', { pairVisibility: 'private' }, 'tb');
  assert.equal((await e.call('pair-view', { orderId: buy.body.orderId }, 'ta')).body.ok, true, '受付を止めても購入者は読める');
  assert.equal((await e.call('pair-view', { orderId: buy.body.orderId }, 'tb')).statusCode, 404, '受取拒否はそのまま');
});

test('販売の旗が無ければ買えない（見積もりは sales_closed）', async () => {
  const e = setup({ ...ENV, STARCONNECT_PAIR_SALES_OPEN: '' });
  await member(e, 'ta', 'あかり', S1);
  const b = await member(e, 'tb', 'ぼたん', S2);
  await e.call('save', { pairVisibility: 'members', pairConsent: true }, 'tb');
  const q = await e.call('pair-quote', { slug: b.slug }, 'ta');
  assert.equal(q.body.canBuy, false); assert.equal(q.body.reason, 'sales_closed');
  assert.equal((await e.call('pair-buy', { slug: b.slug }, 'ta')).statusCode, 503);
});

test('診断記録 → 相性解析の入力：採点済みの値・元素／武器／国家・照合の上位。長柄は長柄武器に読み替え', () => {
  const r = recOf({ id: 'r1', completed_at: '2026-12-01T00:00:00Z', diagnosis_results: [{ diagnosis_version: 'ETI-2.0', scoring_version: 'ETI-SCORE-2.0.0', v2_scores: S1,
    v2_rankings: { element: [{ name: '炎' }], weapon: [{ name: '長柄' }], nation: [{ name: 'ナタ' }] }, mirror_snapshot: [{ name: 'キィニチ', match: 78 }], mirror_model_version: 'ETI-MIRROR-2.1.0' }] });
  assert.equal(r.attrs.weapon, '長柄武器');
  assert.equal(r.typeName, '殉衛者');
  assert.deepEqual(r.mirror, { version: 'ETI-MIRROR-2.1.0', top: [{ name: 'キィニチ', match: 78 }] });
  assert.equal(recOf({ id: 'x', diagnosis_results: [] }), null);
  assert.match(tokyoDay(Date.parse('2026-12-15T16:00:00Z')), /^2026-12-16$/);
});

test('公開プロフィール /t/:slug：公開している人だけ（名前・ひとこと・OGP）。非公開・存在しない・旗なしは 404。本文は必ずエスケープ', async () => {
  const { handleShare } = await import('../api/seien-share.mjs');
  const env = setup();
  await member(env, 'ta', 'テスト<旅人>', S1);
  const r0 = await env.call('me', {}, 'ta');
  const slug = r0.body.profile.slug;
  async function open(s, e = ENV) {
    const res = { statusCode: 0, headers: {}, body: '', setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { this.body = b; } };
    await handleShare({ url: `/api/seien-share?slug=${s}`, headers: { host: HOST } }, res, { env: e, fetchImpl: env.db.fetchImpl });
    return res;
  }
  const a = await open(slug);
  assert.equal(a.statusCode, 200);
  assert.match(a.body, /テスト&lt;旅人&gt;さんの旅人ページ/);
  assert.doesNotMatch(a.body, /テスト<旅人>/);
  assert.match(a.body, /property="og:url" content="https:\/\/[^"]+\/t\//);
  assert.match(a.body, /noindex/);
  assert.equal(a.headers['x-robots-tag'], 'noindex, nofollow');
  // 非公開にすると 404
  await env.call('save', { published: false }, 'ta');
  const b = await open(slug);
  assert.equal(b.statusCode, 404);
  assert.doesNotMatch(b.body, /og:/);
  assert.equal((await open('nobody-here')).statusCode, 404);
  // 旗が無ければ今のデモのまま（Preview のデモ、DB は見ない）
  await env.call('save', { published: true }, 'ta');
  const c = await open(slug, { ...ENV, STARCONNECT_ENABLED: 'false', VERCEL_ENV: 'production' });
  assert.equal(c.statusCode, 404);
  assert.doesNotMatch(c.body, /テスト/);
});

test('Webhook：購入者が決済の後に戻らなくても、Stripe の通知で相性解析を確定し2部を作る（ETI・邪眼・タイプ別の関数は呼ばない）', async () => {
  const Webhook = require('../api/stripe-webhook.js');
  const { eventRequest } = require('./fixtures/fake_stripe');
  const WH = 'whsec_test_fake_secret_for_starconnect_tests';
  const env2 = { ...ENV, STRIPE_COMPLETE_WEBHOOK_SECRET: WH };
  const e = setup(env2);
  await member(e, 'ta', 'あかり', S1);
  const b = await member(e, 'tb', 'ぼたん', S2);
  await e.call('save', { pairVisibility: 'members', pairConsent: true }, 'tb');
  const buy = await e.call('pair-buy', { slug: b.slug }, 'ta');
  const sess = Object.values(e.stripe.st.sessions)[0];
  e.stripe.pay(sess.id);
  const seen = [];
  const wfetch = async (url, init) => { seen.push(new URL(url).pathname); return e.db.fetchImpl(url, init); };
  const wh = Webhook.createHandler({ env: env2, fetchImpl: wfetch, stripeFactory: e.stripe.factory, logger: { error() {} }, waitUntil: () => {} });
  const send = async () => {
    const { req: rq } = eventRequest({ type: 'checkout.session.completed', objectId: sess.id, secret: WH });
    rq.headers.host = HOST;
    const out = { code: 0, body: null, status(c) { this.code = c; return this; }, json(x) { this.body = x; return this; }, setHeader() {} };
    await wh(rq, out);
    return out;
  };
  const r = await send();
  assert.equal(r.code, 200, JSON.stringify(r.body));
  assert.equal(r.body.result, 'processed', JSON.stringify(r.body));
  assert.equal(e.db.T.sc_pair_orders.find((o) => o.id === buy.body.orderId).status, 'paid');
  assert.equal(e.db.T.sc_pair_copies.length, 2);
  assert.ok(!seen.some((p) => /rpc\/(complete_|jagan_|type_report_)/.test(p)), JSON.stringify(seen));
  // 同じ通知がもう一度来ても増えない。戻り（pair-confirm）も同じ結果
  assert.equal((await send()).code, 200);
  assert.equal(e.db.T.sc_pair_copies.length, 2);
  assert.equal((await e.call('pair-confirm', { orderId: buy.body.orderId }, 'ta')).body.state, 'paid');
  // 異議申し立て：閲覧を止め、勝てば戻す。全額返金：閲覧を止め、同じ二人をもう一度買えるようにする
  const sendObj = async (type, objectId) => {
    const { req: rq } = eventRequest({ type, objectId, secret: WH });
    rq.headers.host = HOST;
    const out = { code: 0, body: null, status(c) { this.code = c; return this; }, json(x) { this.body = x; return this; }, setHeader() {} };
    await wh(rq, out);
    return out;
  };
  const order = () => e.db.T.sc_pair_orders.find((o) => o.id === buy.body.orderId);
  const pay = e.stripe.pay(sess.id);
  const du = e.stripe.dispute(pay.chargeId);
  assert.equal((await sendObj('charge.dispute.created', du)).body.result, 'processed');
  assert.equal(order().status, 'disputed');
  assert.equal((await e.call('pair-view', { orderId: buy.body.orderId }, 'ta')).statusCode, 404);
  e.stripe.st.disputes[du].status = 'won';
  assert.equal((await sendObj('charge.dispute.closed', du)).body.result, 'processed');
  assert.equal(order().status, 'paid');
  assert.equal((await e.call('pair-view', { orderId: buy.body.orderId }, 'ta')).body.ok, true);
  e.stripe.refund(pay.chargeId, 500);
  await sendObj('charge.refunded', pay.chargeId);
  assert.equal(order().status, 'paid', '一部の返金では止めない');
  e.stripe.refund(pay.chargeId, 1000);
  assert.equal((await sendObj('charge.refunded', pay.chargeId)).body.result, 'processed');
  assert.equal(order().status, 'refunded');
  assert.equal((await e.call('pair-view', { orderId: buy.body.orderId }, 'tb')).statusCode, 404);
  assert.deepEqual((await e.call('pair-list', {}, 'ta')).body.reports, []);
  assert.equal((await e.call('pair-quote', { slug: b.slug }, 'ta')).body.canBuy, true);
});

test('承認済みの画面（LIVE）：state は本人の全項目と、他の人は見せてよい形だけ。はじめての人は非公開の下書きを作る', async () => {
  const e = setup();
  e.db.addUser('tn');
  let r = await e.call('state', {}, 'tn');
  assert.equal(r.statusCode, 200, JSON.stringify(r.body));
  const meId = r.body.me;
  const self = r.body.people.find((p) => p.id === meId);
  assert.equal(self.published, false);
  assert.equal(self.setupDone, false);
  assert.equal(r.body.account.published, false);
  // 2回目も同じ下書き（作り直さない）
  r = await e.call('state', {}, 'tn');
  assert.equal(r.body.me, meId);
  // 他の人：非公開にした項目（サーバー）・旅の仲間だけの項目は届かない
  const b = await member(e, 'tb', 'ひかり');
  await e.call('save', { profile: { server: 'アジア', worldLevel: '8' }, visibility: { server: 'private', worldLevel: 'connected' } }, 'tb');
  r = await e.call('state', {}, 'tn');
  const other = r.body.people.find((p) => p.id === b.id);
  assert.ok(other, '公開・一覧の人は届く');
  assert.equal(other.name, 'ひかり');
  assert.equal(other.server, undefined);
  assert.equal(other.worldLevel, undefined);
  assert.equal(JSON.stringify(other).includes('アジア'), false);
  assert.equal(other.owner_user_id, undefined);
  assert.deepEqual(other.visibility, {});
  // 非公開の人は届かない
  await e.call('save', { published: false }, 'tb');
  r = await e.call('state', {}, 'tn');
  assert.equal(r.body.people.some((p) => p.id === b.id), false);
});

test('承認済みの画面（LIVE）：apply は本人の操作だけを seien-core の同じ関数で当てて保存する', async () => {
  const e = setup();
  e.db.addUser('ta');
  const st = await e.call('state', {}, 'ta');
  const id = st.body.me;
  // 名前・ひとこと・気分・付き合い方（ページの作り込みの項目も残る）
  let r = await e.call('apply', { calls: [{ fn: 'setShared', args: [id, id, { name: 'そら', headline: 'よろしく' }] }, { fn: 'setMood', args: [id, id, 'multi', ''] }] }, 'ta');
  assert.equal(r.statusCode, 200, JSON.stringify(r.body));
  r = await e.call('state', {}, 'ta');
  let me = r.body.people.find((p) => p.id === id);
  assert.equal(me.name, 'そら');
  assert.equal(me.headline, 'よろしく');
  assert.equal(me.mood.key, 'multi');
  // 公開（初回作成の完了）は列にも反映する
  r = await e.call('apply', { calls: [{ fn: 'completeSetup', args: [id, id, {}] }] }, 'ta');
  assert.equal(r.statusCode, 200);
  assert.equal((await e.call('state', {}, 'ta')).body.account.published, true);
  // 他人を名乗る・許可のない関数・診断の表示の書き換えは受け付けない
  const b = await member(e, 'tb', 'ひかり');
  assert.equal((await e.call('apply', { calls: [{ fn: 'setShared', args: [b.id, b.id, { name: 'x' }] }] }, 'ta')).statusCode, 403);
  assert.equal((await e.call('apply', { calls: [{ fn: 'setFlag', args: ['admin', 'shop', false] }] }, 'ta')).body.error, 'not_supported');
  assert.equal((await e.call('apply', { calls: [{ fn: 'addMedia', args: [id, id, {}] }] }, 'ta')).body.error, 'not_supported');
  assert.equal((await e.call('apply', { calls: [{ fn: 'setOwnerFlags', args: [id, id, { published: true, minor: false, sample: true }] }] }, 'ta')).statusCode, 200);
  me = (await e.call('state', {}, 'ta')).body.people.find((p) => p.id === id);
  assert.equal(me.sample, false);
  assert.equal(me.diagnosis && me.diagnosis.consented, false);
  assert.equal((await e.call('apply', { calls: [] }, 'ta')).statusCode, 400);
  assert.equal((await e.call('apply', { calls: [{ fn: 'setMood', args: [id, id, 'multi'] }], extra: 1 }, 'ta')).statusCode, 400);
  // 相手のいる操作は既存の規則（ハート・スター）へ
  r = await e.call('apply', { calls: [{ fn: 'sendHeart', args: [id, b.id, '2000-01-01'] }] }, 'ta');
  assert.equal(r.statusCode, 200, JSON.stringify(r.body));
  r = await e.call('apply', { calls: [{ fn: 'sendStar', args: [id, b.id, 'op1', '2000-01-01', ''] }] }, 'ta');
  assert.equal(r.statusCode, 200, JSON.stringify(r.body));
  const rel = (await e.call('state', {}, 'ta')).body.rel;
  assert.equal(rel.hearts.filter((h) => h.from === id && h.to === b.id).length, 1);
  assert.equal(rel.starTransfers.filter((t) => t.from === id && t.to === b.id).length, 1);
  // 相手のいる操作を他の操作と一緒には送れない。本人以外の送り主も不可
  assert.equal((await e.call('apply', { calls: [{ fn: 'sendHeart', args: [id, b.id] }, { fn: 'setMood', args: [id, id, 'multi'] }] }, 'ta')).statusCode, 400);
  assert.equal((await e.call('apply', { calls: [{ fn: 'sendHeart', args: [b.id, id] }] }, 'ta')).statusCode, 403);
});

test('承認済みの画面（LIVE）：ページを公開していない人から届いたスターも、名前だけで一覧に出る（中身・URL は渡さない）', async () => {
  const e = setup();
  const b = await member(e, 'tb', 'ひかり');
  e.db.addUser('ta');
  const a = (await e.call('state', {}, 'ta')).body.me;
  await e.call('apply', { calls: [{ fn: 'setShared', args: [a, a, { name: 'そら', headline: 'ひみつ' }] }] }, 'ta');
  assert.equal((await e.call('star', { to: b.id }, 'ta')).statusCode, 200);
  const r = await e.call('state', {}, 'tb');
  const p = r.body.people.find((x) => x.id === a);
  assert.deepEqual(Object.keys(p).sort(), ['id', 'listed', 'minor', 'name', 'published', 'sample', 'slug', 'stars']);
  assert.equal(p.name, 'そら');
  assert.equal(p.slug, '');
  assert.equal(r.body.rel.starTransfers.filter((t) => t.from === a && t.to === b.id).length, 1);
});

// ---- 画像（プロフィール画像・表紙・プロフィールカード）：非公開の Storage（sc-media）に置き、見てよい人にだけ署名付き URL を渡す ----
const JPEG = (n = 2000) => 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(n, 7)]).toString('base64');
test('画像：JPEG・WebP だけ（先頭のバイトも確かめる）。大きさの上限。本人のフォルダにだけ置き、外したら消す', async () => {
  const { decodeImage, cleanMedia } = await import('../lib/starconnect-media.mjs');
  assert.ok(decodeImage(JPEG(), 100));
  assert.equal(decodeImage(JPEG(120 * 1024), 100), null);   // 大きすぎ
  assert.equal(decodeImage('data:image/jpeg;base64,' + Buffer.from('<svg></svg>').toString('base64'), 100), null);   // 中身が JPEG でない
  assert.equal(decodeImage('data:image/png;base64,iVBORw0KGgo=', 100), null);
  assert.equal(decodeImage('data:image/svg+xml;base64,PHN2Zz4=', 100), null);
  const pid = '11111111-1111-4111-8111-111111111111';
  const okRef = `sc:${pid}/avatar-${'a'.repeat(24)}.jpg`;
  assert.deepEqual(cleanMedia({ id: pid, media: { m1: { src: okRef }, m2: { src: JPEG() }, m3: { src: `sc:22222222-2222-4222-8222-222222222222/avatar-${'a'.repeat(24)}.jpg` }, m4: { src: 'https://evil.example/x.jpg' } } }), { m1: { src: okRef } });

  const e = setup();
  await member(e, 'ta', '旅人A', S1);
  await member(e, 'tb', '旅人B', S2);
  // 形式が違う・大きすぎる・種類が違う
  assert.equal((await e.call('media-put', { kind: 'avatar', data: 'data:image/png;base64,iVBORw0KGgo=' }, 'ta')).body.error, 'image');
  assert.equal((await e.call('media-put', { kind: 'avatar', data: JPEG(110 * 1024) }, 'ta')).body.error, 'image');
  assert.equal((await e.call('media-put', { kind: 'gallery', data: JPEG() }, 'ta')).statusCode, 400);
  assert.equal(e.db.objects.size, 0);
  // プロフィール画像を置く → 本人の state では署名付き URL、DB には参照だけ
  let r = await e.call('media-put', { kind: 'avatar', data: JPEG() }, 'ta');
  assert.equal(r.statusCode, 200, JSON.stringify(r.body));
  assert.match(r.body.url, /\/storage\/v1\/object\/sign\/sc-media\//);
  const rowA = e.db.T.sc_profiles.find((x) => x.name === '旅人A');
  assert.equal(e.db.objects.size, 1);
  assert.match(JSON.stringify(rowA.body.media), /"sc:[0-9a-f-]{36}\/avatar-[0-9a-f]{24}\.jpg"/);
  assert.doesNotMatch(JSON.stringify(rowA.body), /base64/);
  const key1 = [...e.db.objects.keys()][0];
  assert.ok(key1.startsWith(rowA.id + '/avatar-'));
  let st = await e.call('state', {}, 'ta');
  const selfA = st.body.people.find((p) => p.id === st.body.me);
  assert.match(selfA.media[selfA.avatar].src, /\/object\/sign\/sc-media\//);
  // 他の人（公開中）からは、プロフィール画像だけが見える
  st = await e.call('state', {}, 'tb');
  const aSeen = st.body.people.find((p) => p.id === rowA.id);
  assert.ok(aSeen && aSeen.avatar && /\/object\/sign\//.test(aSeen.media[aSeen.avatar].src));
  // 差し替えると古い画像は消える
  r = await e.call('media-put', { kind: 'avatar', data: JPEG(3000) }, 'ta');
  assert.equal(r.statusCode, 200);
  assert.equal(e.db.objects.size, 1);
  assert.ok(!e.db.objects.has(key1));
  // 表紙も置ける。apply の setAvatar で外すと Storage からも消える
  r = await e.call('media-put', { kind: 'banner', data: JPEG() }, 'ta');
  assert.equal(e.db.objects.size, 2);
  r = await e.call('apply', { calls: [{ fn: 'setAvatar', args: [rowA.id, rowA.id, { clearBanner: true }] }] }, 'ta');
  assert.equal(r.statusCode, 200, JSON.stringify(r.body));
  assert.equal(e.db.objects.size, 1);
  // 他人の行に画像の参照を書き込むことはできない（setProfile などは media に触れない・保存時に自分のフォルダ以外は落とす）
  r = await e.call('apply', { calls: [{ fn: 'setAvatar', args: [rowA.id, rowA.id, { clear: true }] }] }, 'tb');
  assert.equal(r.statusCode, 403);
});

test('プロフィールカード：保存すると私の記録・公開ページ・X のプレビュー（/t/:slug/card）に使う。公開していない人のカードは返さない', async () => {
  const { handleShare } = await import('../api/seien-share.mjs');
  const e = setup();
  await member(e, 'ta', '旅人A', S1);
  const slug = (await e.call('me', {}, 'ta')).body.profile.slug;
  assert.equal((await e.call('media-put', { kind: 'card', data: JPEG(500 * 1024) }, 'ta')).statusCode, 413);   // 受け取りの上限を超える
  const r = await e.call('media-put', { kind: 'card', data: JPEG(50 * 1024) }, 'ta');
  assert.equal(r.statusCode, 200, JSON.stringify(r.body));
  const me = (await e.call('me', {}, 'ta')).body.profile;
  assert.match(me.cardImageUrl, /\/object\/sign\/sc-media\/[0-9a-f-]{36}\/card-/);
  const st = await e.call('state', {}, 'ta');
  assert.match(st.body.people.find((p) => p.id === st.body.me).cardImage, /\/object\/sign\//);
  async function open(q) {
    const res = { statusCode: 0, headers: {}, body: '', setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { this.body = b; } };
    await handleShare({ url: `/api/seien-share?slug=${slug}${q}`, headers: { host: HOST } }, res, { env: ENV, fetchImpl: e.db.fetchImpl });
    return res;
  }
  const page = await open('');
  assert.match(page.body, new RegExp(`property="og:image" content="https://[^"]+/t/[a-z2-9]{6}/card\\?v=\\d+"`));
  const img = await open('&card=1');
  assert.equal(img.statusCode, 200);
  assert.equal(img.headers['content-type'], 'image/jpeg');
  assert.equal(img.body[0], 0xff);
  // 差し替えると古いカードは消える
  await e.call('media-put', { kind: 'card', data: JPEG(60 * 1024) }, 'ta');
  assert.equal(e.db.objects.size, 1);
  // カードの元素はページの元素カラーに一緒に保存する。ほかの内容は変えない。決まった7元素だけ・カードの時だけ
  const before = Object.assign({}, e.db.T.sc_profiles[0].body);
  assert.equal((await e.call('media-put', { kind: 'card', data: JPEG(60 * 1024), element: 'electro' }, 'ta')).statusCode, 200);
  assert.deepEqual(e.db.T.sc_profiles[0].body, Object.assign({}, before, { cardElement: 'electro' }));
  const s2 = (await e.call('state', {}, 'ta')).body; assert.equal(s2.people.find((p) => p.id === s2.me).cardElement, 'electro');
  await e.call('media-put', { kind: 'card', data: JPEG(60 * 1024) }, 'ta');
  assert.equal(e.db.T.sc_profiles[0].body.cardElement, 'electro', '元素を送らない時は変えない');
  for (const bad of ['constructor', 'light', '']) assert.equal((await e.call('media-put', { kind: 'card', data: JPEG(), element: bad }, 'ta')).statusCode, 400);
  assert.equal((await e.call('media-put', { kind: 'avatar', data: JPEG(), element: 'electro' }, 'ta')).statusCode, 400);
  // 公開をやめるとカードも返さない
  await e.call('save', { published: false }, 'ta');
  assert.equal((await open('&card=1')).statusCode, 404);
});

// ---- 第2版 P0 ----
async function paidPair(e) {
  await member(e, 'ta', 'あかり', S1);
  const b = await member(e, 'tb', 'ぼたん', S2);
  await e.call('save', { pairVisibility: 'members', pairConsent: true }, 'tb');
  const buy = await e.call('pair-buy', { slug: b.slug }, 'ta');
  assert.equal(buy.statusCode, 200, JSON.stringify(buy.body));
  const sess = Object.values(e.stripe.st.sessions)[0];
  e.stripe.pay(sess.id);
  return { b, orderId: buy.body.orderId, sess };
}

test('A：支払い確定の途中で止まっても、同じ注文の再処理で両視点がそろう（注文1・視点別1・照合1・決済画面は増えない）', async () => {
  const e = setup();
  const { orderId } = await paidPair(e);
  // 確定（1つのトランザクション）が3回続けて失敗しても、何も半端に残らない
  e.db.faults.settle = 3;
  for (let i = 0; i < 3; i++) assert.notEqual((await e.call('pair-confirm', { orderId }, 'ta')).statusCode, 200);
  assert.equal(e.db.T.sc_pair_orders.find((o) => o.id === orderId).status, 'pending');
  assert.equal(e.db.T.sc_pair_copies.length, 0);
  // 4回目で確定。もう一度呼んでも増えない
  assert.equal((await e.call('pair-confirm', { orderId }, 'ta')).body.state, 'paid');
  assert.equal((await e.call('pair-confirm', { orderId }, 'ta')).body.state, 'paid');
  assert.equal(e.db.T.sc_pair_orders.filter((o) => o.status === 'paid').length, 1);
  assert.deepEqual(e.db.T.sc_pair_copies.map((c) => c.perspective).sort(), ['buyer', 'subject']);
  assert.equal(e.db.T.sc_payment_events.length, 1);
  assert.equal(Object.keys(e.stripe.st.sessions).length, 1, '購入者に新しい決済画面を出していない');
});

test('A：以前の処理で片方の視点だけ残った支払い済みの注文も、再処理で不足分だけ補う。受取拒否済みは上書きしない。返金・異議は戻さない', async () => {
  const e = setup();
  const { orderId } = await paidPair(e);
  await e.call('pair-confirm', { orderId }, 'ta');
  // 以前の不具合の形：相手の視点が無い
  e.db.T.sc_pair_copies.splice(e.db.T.sc_pair_copies.findIndex((c) => c.perspective === 'subject'), 1);
  assert.equal((await e.call('pair-view', { orderId }, 'tb')).statusCode, 404);
  assert.equal((await e.call('pair-confirm', { orderId }, 'ta')).body.state, 'paid');
  assert.equal(e.db.T.sc_pair_copies.length, 2);
  assert.equal((await e.call('pair-view', { orderId }, 'tb')).body.ok, true);
  // 受取拒否のあとに再処理しても、拒否は残る
  await e.call('pair-refuse', { orderId }, 'tb');
  await e.call('pair-confirm', { orderId }, 'ta');
  assert.ok(e.db.T.sc_pair_copies.find((c) => c.perspective === 'subject').refused_at);
  assert.equal(e.db.T.sc_pair_copies.length, 2);
  // 返金済みの注文は再処理しても paid に戻らない
  e.db.T.sc_pair_orders.find((o) => o.id === orderId).status = 'refunded';
  assert.equal((await e.call('pair-confirm', { orderId }, 'ta')).body.state, 'refunded');
  assert.equal(e.db.T.sc_pair_orders.find((o) => o.id === orderId).status, 'refunded');
});

test('B：一覧の相手の名前と注文が、並び順や返金・拒否の混在でずれない。名前が無い時は otherMissing', async () => {
  const e = setup();
  const me = await member(e, 'tm', 'みなみ', S1);
  const names = ['あかり', 'ぼたん', 'こはる', 'つばき'];
  const orders = {};
  for (let i = 0; i < names.length; i++) {
    const p = await member(e, 'u' + i, names[i], S2);
    await e.call('save', { pairVisibility: 'members', pairConsent: true }, 'u' + i);
    await e.call('save', { pairVisibility: 'members', pairConsent: true }, 'tm');
    // 半分は相手から買われる（受取側の視点）
    const [buyerTok, slug] = i % 2 ? ['u' + i, me.slug] : ['tm', p.slug];
    const buy = await e.call('pair-buy', { slug }, buyerTok);
    assert.equal(buy.statusCode, 200, JSON.stringify(buy.body));
    const sess = Object.values(e.stripe.st.sessions).find((x) => x.metadata.order_id === buy.body.orderId);
    e.stripe.pay(sess.id);
    await e.call('pair-confirm', { orderId: buy.body.orderId }, buyerTok);
    orders[names[i]] = buy.body.orderId;
    await new Promise((r) => setTimeout(r, 5));
  }
  // 先頭（新しい）と中間に、返金・異議・拒否を混ぜる
  e.db.T.sc_pair_orders.find((o) => o.id === orders['こはる']).status = 'refunded';
  e.db.T.sc_pair_orders.find((o) => o.id === orders['ぼたん']).status = 'disputed';
  assert.equal((await e.call('pair-refuse', { orderId: orders['つばき'] }, 'tm')).statusCode, 200); // 受取側の視点を拒否
  const list = (await e.call('pair-list', {}, 'tm')).body;
  assert.deepEqual(list.reports.map((r) => r.otherName), ['あかり']);
  assert.equal(list.reports[0].orderId, orders['あかり']);
  // 異議が終われば戻り、名前と注文は正しく対応する
  e.db.T.sc_pair_orders.find((o) => o.id === orders['ぼたん']).status = 'paid';
  const l2 = (await e.call('pair-list', {}, 'tm')).body.reports;
  for (const r of l2) assert.equal(r.orderId, orders[r.otherName], r.otherName);
  assert.equal(l2.length, 2);
  // 本文の相手も同じ
  for (const r of l2) assert.equal((await e.call('pair-view', { orderId: r.orderId }, 'tm')).body.b.name, r.otherName);
  // 相手の情報が取れない時
  const bot = e.db.T.sc_profiles.find((p) => p.name === 'あかり');
  bot.id = crypto.randomUUID();
  const l3 = (await e.call('pair-list', {}, 'tm')).body.reports;
  assert.equal(l3.find((r) => r.orderId === orders['あかり']).otherMissing, true);
});

test('C：購入時点の内容で読む。受付停止・再診断・改名のあとも、両者の本文と日付は購入時のまま。第三者は新規に買えない。受取拒否でも購入者は読める', async () => {
  const e = setup();
  const { b, orderId } = await paidPair(e);
  await e.call('pair-confirm', { orderId }, 'ta');
  const va0 = (await e.call('pair-view', { orderId }, 'ta')).body;
  const vb0 = (await e.call('pair-view', { orderId }, 'tb')).body;
  assert.equal(va0.source, 'fixed');
  // B が今後の受付を止める → 両者が再診断・改名
  await e.call('save', { pairVisibility: 'private' }, 'tb');
  const uidA = e.db.T.sc_profiles.find((p) => p.name === 'あかり').owner_user_id;
  const uidB = e.db.T.sc_profiles.find((p) => p.name === 'ぼたん').owner_user_id;
  e.db.addRecord(uidA, S2, { element: '炎' });
  e.db.addRecord(uidB, S1, { element: '雷' });
  await e.call('save', { shared: { name: 'あかり改' } }, 'ta');
  await e.call('save', { shared: { name: 'ぼたん改' } }, 'tb');
  const va1 = (await e.call('pair-view', { orderId }, 'ta')).body;
  const vb1 = (await e.call('pair-view', { orderId }, 'tb')).body;
  assert.deepEqual(va1.report.scores, va0.report.scores);
  assert.deepEqual([va1.a, va1.b, va1.paidOn], [va0.a, va0.b, va0.paidOn]);
  assert.deepEqual([vb1.a, vb1.b], [vb0.a, vb0.b]);
  assert.equal(va1.b.name, 'ぼたん', '当時の表示名');
  // 第三者 C は B との新規購入ができない
  await member(e, 'tc', 'こはる', S1);
  const qc = await e.call('pair-quote', { slug: b.slug }, 'tc');
  assert.equal(qc.body.canBuy, false);
  assert.equal((await e.call('pair-buy', { slug: b.slug }, 'tc')).statusCode, 409);
  // 受取側だけ拒否しても、A は読める
  await e.call('pair-refuse', { orderId }, 'tb');
  assert.equal((await e.call('pair-view', { orderId }, 'ta')).body.ok, true);
});

test('C：固定した本文の無い古い注文は、注文の記録ID・facts で作り直す。記録が消えていれば今の診断で上書きせず record_changed', async () => {
  const e = setup();
  const { orderId } = await paidPair(e);
  await e.call('pair-confirm', { orderId }, 'ta');
  const o = e.db.T.sc_pair_orders.find((x) => x.id === orderId);
  o.snapshot = null;
  e.db.T.sc_pair_copies.forEach((c) => { c.content = null; c.fixed_at = null; });
  const v = (await e.call('pair-view', { orderId }, 'ta')).body;
  assert.equal(v.ok, true); assert.equal(v.source, 'rebuilt');
  const uidB = e.db.T.sc_profiles.find((p) => p.name === 'ぼたん').owner_user_id;
  e.db.addRecord(uidB, S1);
  e.db.T.diagnosis_sessions.splice(e.db.T.diagnosis_sessions.findIndex((x) => x.id === o.subject_record_id), 1);
  assert.equal((await e.call('pair-view', { orderId }, 'ta')).body.error, 'record_changed');
});

test('C：決済を開いたあとに受付が止まると、新しい決済は始められない。既に開いた決済が成功した時は、その注文の内容で届く', async () => {
  const e = setup();
  await member(e, 'ta', 'あかり', S1);
  const b = await member(e, 'tb', 'ぼたん', S2);
  await e.call('save', { pairVisibility: 'members', pairConsent: true }, 'tb');
  const buy = await e.call('pair-buy', { slug: b.slug }, 'ta');
  await e.call('save', { pairVisibility: 'private' }, 'tb');
  assert.equal((await e.call('pair-buy', { slug: b.slug }, 'ta')).statusCode, 409);
  const uidA = e.db.T.sc_profiles.find((p) => p.name === 'あかり').owner_user_id;
  e.db.addRecord(uidA, S2, { element: '炎' }); // 支払い待ちの間に再診断
  e.stripe.pay(Object.values(e.stripe.st.sessions)[0].id);
  assert.equal((await e.call('pair-confirm', { orderId: buy.body.orderId }, 'ta')).body.state, 'paid');
  const v = (await e.call('pair-view', { orderId: buy.body.orderId }, 'ta')).body;
  assert.equal(v.ok, true);
  const o = e.db.T.sc_pair_orders.find((x) => x.id === buy.body.orderId);
  assert.deepEqual(v.report.scores, o.snapshot.buyer.report.scores, '注文を作った時の内容');
});

test('D：診断の公開は、タイプ名と、確かめた記録の元素・武器・国・5つの傾向（運営者の指示で追加）。コードは出さない。確認した記録と違えば保存しない。以前の保存の（元素×武器）はタイプ名に戻す', async () => {
  const e = setup();
  await member(e, 'ta', 'あかり', S1);
  const me = (await e.call('me', {}, 'ta')).body;
  assert.ok(me.diagnosisPreview && me.diagnosisPreview.type);
  assert.equal(me.diagnosisPreview.text, me.diagnosisPreview.type);
  const uid = e.db.T.sc_profiles[0].owner_user_id;
  e.db.addRecord(uid, S2, { element: '岩', weapon: '片手剣', completed_at: new Date(Date.now() + 1000).toISOString() }); // 確認の後に再診断
  assert.equal((await e.call('save', { showDiagnosis: true, diagnosisRecordId: me.diagnosisPreview.recordId }, 'ta')).body.error, 'record_changed');
  const me2 = (await e.call('me', {}, 'ta')).body;
  const r = await e.call('save', { showDiagnosis: true, diagnosisRecordId: me2.diagnosisPreview.recordId }, 'ta');
  assert.equal(r.statusCode, 200);
  assert.equal(r.body.profile.profile.diagnosis.label, me2.diagnosisPreview.type);
  const dg = r.body.profile.profile.diagnosis;
  assert.doesNotMatch(dg.label, /×|片手剣/, 'タイプ名の欄には元素×武器を混ぜない');
  assert.equal(dg.typeCode, '', '診断コードは出さない');
  assert.equal(dg.element, '岩'); assert.equal(dg.weapon, '片手剣', '確かめた（再診断後の）記録の元素・武器');
  assert.deepEqual(Object.keys(dg.params).sort(), ['A', 'C', 'E', 'O', 'THINK'], '5つの傾向がそろう');
  for (const v of Object.values(dg.params)) assert.ok(Number.isInteger(v) && v >= 1 && v <= 5, '5つの傾向は1〜5の段階だけ（点数は出さない）');
  assert.doesNotMatch(JSON.stringify(dg), /HYSW|PYSW|[A-Z]{4}-[A-Z]/, 'コードの形の文字を出さない');
  // 以前の形で保存されたもの
  const row = e.db.T.sc_profiles[0];
  row.body.diagnosis = { typeCode: '', label: '包容者（岩×片手剣）', summary: '', consented: true };
  assert.equal((await e.call('me', {}, 'ta')).body.profile.profile.diagnosis.label, '包容者');
});

test('D：私のページに出している記録の印（展示中）は本人の me だけ。公開側・他の会員には記録 ID を出さない。ほかの保存でも消えない', async () => {
  const e = setup();
  await member(e, 'ta', 'あかり', S1);
  await member(e, 'tb', 'ぼたん');
  const me = (await e.call('me', {}, 'ta')).body;
  // 記録は原則公開（運営者の指示）：本人がまだ選んでいなければ、最初の保存で最新の記録を出す
  const rid = me.diagnosisPreview.recordId;
  assert.equal(me.shownRecordId, rid, '選ぶ前は最新の記録を出す（原則公開）');
  assert.equal((await e.call('save', { showDiagnosis: true, diagnosisRecordId: rid, published: true }, 'ta')).statusCode, 200);
  assert.equal((await e.call('me', {}, 'ta')).body.shownRecordId, rid);
  // ほかの保存（プロフィールの書き換え）でも残る
  assert.equal((await e.call('save', { profile: { hitokoto: 'よろしく' } }, 'ta')).statusCode, 200);
  assert.equal((await e.call('me', {}, 'ta')).body.shownRecordId, rid);
  // 公開側・他の会員には出さない
  const slug = e.db.T.sc_profiles[0].slug;
  const pub = await e.call('person', { slug }, 'tb');
  assert.equal(pub.statusCode, 200);
  assert.ok(!JSON.stringify(pub.body).includes(rid), '公開ページに記録 ID を出さない');
  assert.ok(!JSON.stringify((await e.call('state', {}, 'tb')).body).includes(rid));
  // 12/22（運営者の決定）：ETI は隠せない。隠す操作は断り、表示も印もそのまま（旧：公開をやめると印も消える）
  const off = await e.call('save', { showDiagnosis: false }, 'ta');
  assert.equal(off.statusCode, 400); assert.equal(off.body.error, 'diagnosis_always_shown');
  const after = (await e.call('me', {}, 'ta')).body;
  assert.equal(after.shownRecordId, rid); assert.ok(after.profile.profile.diagnosis.label);
});

test('ETI はいつも表示：開くたびに最新の元素診断（タイプ・元素・武器・国・5段階）にそろう。以前に非表示を選んだページも、開いた時に表示へ戻る', async () => {
  const e = setup();
  await member(e, 'ta', 'あかり', S1);
  const uid = e.db.T.sc_profiles[0].owner_user_id;
  const d1 = (await e.call('me', {}, 'ta')).body.profile.profile.diagnosis;
  assert.ok(d1 && d1.label && d1.element, '作った時点で最新の記録を出す');
  e.db.addRecord(uid, S2, { element: '岩', weapon: '片手剣', completed_at: new Date(Date.now() + 1000).toISOString() }); // 再診断
  const m2 = (await e.call('me', {}, 'ta')).body;
  assert.equal(m2.profile.profile.diagnosis.element, '岩', '再診断の後は最新へ');
  assert.equal(m2.shownRecordId, m2.diagnosisPreview.recordId);
  // 公開側にも同じものが出る（記録 ID・コードは出さない）
  await member(e, 'tb', 'ぼたん');
  const slug = e.db.T.sc_profiles[0].slug;
  assert.equal((await e.call('save', { published: true }, 'ta')).statusCode, 200);
  const pub = (await e.call('person', { slug }, 'tb')).body;
  assert.ok(!JSON.stringify(pub).includes(m2.shownRecordId));
  // 「ページに飾る」を本人が選んだ後も、表示中なら再診断で最新へそろう
  assert.equal((await e.call('save', { showDiagnosis: true }, 'ta')).statusCode, 200);
  e.db.addRecord(uid, S1, { element: '水', weapon: '法器', completed_at: new Date(Date.now() + 3000).toISOString() });
  const m25 = (await e.call('me', {}, 'ta')).body;
  assert.equal(m25.profile.profile.diagnosis.element, '水', '選んだ後の再診断も最新へ');
  assert.equal(m25.shownRecordId, m25.diagnosisPreview.recordId);
  // 以前の版で非表示にしたページ：開いた時に最新の記録を表示する。保存された公開範囲（自分だけ）も使わない
  const row = e.db.T.sc_profiles[0];
  row.body.diagnosis = { typeCode: '', label: '', summary: '', consented: false }; row.body.diagnosisDecided = true; delete row.body.diagnosisRecordId;
  row.body.visibility = Object.assign({}, row.body.visibility, { diagnosis: 'private' });
  const m3 = (await e.call('me', {}, 'ta')).body;
  assert.ok(m3.profile.profile.diagnosis.label); assert.equal(m3.shownRecordId, m3.diagnosisPreview.recordId);
  assert.ok((await e.call('person', { slug }, 'tb')).body.person.diagnosis.label, '他の会員にも出る');
});

test('以前の形（タイプ名だけ）で表示中のページは、開いた時に元素・武器・国・5段階を足す。以前に非表示のページも表示へ戻す', async () => {
  const e = setup();
  await member(e, 'ta', 'あかり', S1);
  const row = e.db.T.sc_profiles[0];
  row.body.diagnosis = { typeCode: '', label: '包容者', summary: '', consented: true }; row.body.diagnosisDecided = true;
  const st = (await e.call('state', {}, 'ta')).body;
  const mine = st.people.find((p) => p.id === st.me);
  assert.ok(mine.diagnosis && mine.diagnosis.element, 'state でも足される');
  assert.equal(Object.keys(mine.diagnosis.params).length, 5);
  // 以前の保存で傾向が空だったものも足す（本人がまだ選んでいない時も）
  delete row.body.diagnosisDecided; row.body.diagnosis = Object.assign({}, mine.diagnosis, { params: {} });
  assert.equal(Object.keys((await e.call('me', {}, 'ta')).body.profile.profile.diagnosis.params).length, 5);
  row.body.diagnosisDecided = true;
  row.body.diagnosis = Object.assign({}, mine.diagnosis, { params: {} });
  assert.equal(Object.keys((await e.call('me', {}, 'ta')).body.profile.profile.diagnosis.params).length, 5);
  row.body.diagnosis = { typeCode: '', label: '', summary: '', consented: false };
  const m = (await e.call('me', {}, 'ta')).body;
  assert.ok(m.profile.profile.diagnosis && m.profile.profile.diagnosis.label, '12/22：ETI は隠せない');
});

test('段階は持っている商品で決まる：今の購入（登録したレポート）も数え、片方だけは 2/3、両方で 3/3。返金・取消・別の記録は数えない。持っている商品は本人にだけ渡す', async () => {
  const e = setup();
  await member(e, 'ta', 'あかり', S1, { code: 'AAAA' });
  await member(e, 'tb', 'ぼたん', S2);
  const T = e.db.T, uid = T.sc_profiles[0].owner_user_id, slug = T.sc_profiles[0].slug, rid = T.diagnosis_sessions[0].id;
  const id = () => globalThis.crypto.randomUUID();
  const buy = (product, sid, o = {}) => {
    const d = { id: id(), order_id: id(), diagnosis_session_id: sid, product, report_id: product === 'complete' ? id() : null, status: 'active' };
    T.report_deliveries.push(d); T.complete_orders.push({ id: d.order_id, user_id: null, status: 'paid' });
    if (d.report_id) T.complete_reports.push({ id: d.report_id, user_id: null, status: 'ready' });
    if (o.reg !== false) T.account_report_registrations.push({ user_id: uid, delivery_id: d.id });
    return { d, order: T.complete_orders.at(-1), report: T.complete_reports.at(-1) };
  };
  const look = async () => { const st = (await e.call('state', {}, 'ta')).body, p = st.people.find((x) => x.id === st.me); return [p.diagnosis.tier, st.account.owned]; };
  assert.deepEqual(await look(), ['diagnosed', { a: false, b: false }]);
  buy('complete', rid, { reg: false });
  assert.deepEqual(await look(), ['diagnosed', { a: false, b: false }], '登録していないレポートは数えない');
  const c = buy('complete', rid);
  assert.deepEqual(await look(), ['analyzed', { a: false, b: true }], '完全解析だけは 2/3');
  const a = buy('analysis', rid);
  assert.deepEqual(await look(), ['complete', { a: true, b: true }], '両方で 3/3');
  a.order.status = 'refunded';
  assert.deepEqual(await look(), ['analyzed', { a: false, b: true }], '返金は数えない');
  c.report.status = 'revoked';
  assert.deepEqual(await look(), ['diagnosed', { a: false, b: false }]);
  // ログイン前（ゲスト）の同じ診断結果で買って登録した分は、同じ結果の本人の記録に付く。違う結果の分は付かない
  const g = (code) => { const s = id(); T.diagnosis_sessions.push({ id: s, user_id: null, diagnosis_version: 'ETI-2.0' }); T.diagnosis_answers.push({ session_id: s, encoded_answers: code }); return s; };
  buy('analysis', g('BBBB'));
  assert.deepEqual(await look(), ['diagnosed', { a: false, b: false }]);
  buy('analysis', g('AAAA'));
  assert.deepEqual(await look(), ['analyzed', { a: true, b: false }], '解析レポートだけも 2/3');
  // 一時的に確かめられない時は、段階を下げない。商品は「不明」
  const keep = T.report_deliveries; delete T.report_deliveries;
  assert.deepEqual(await look(), ['analyzed', null]);
  T.report_deliveries = keep;
  // 他の会員・公開側には、段階だけ。どの商品を持っているかは渡さない
  assert.ok(!/"owned"/.test(JSON.stringify((await e.call('person', { slug }, 'tb')).body)));
});

test('邪眼診断は任意：初期値は出さない。「ページに飾る」で名前・元素・異相だけ出す（コード・購入段階・記録 ID は公開側に出さない）。再診断で最新へ・外すと戻さない', async () => {
  const e = setup();
  await member(e, 'ta', 'あかり', S1);
  await member(e, 'tb', 'ぼたん', S2);
  const uid = e.db.T.sc_profiles[0].owner_user_id;
  const slug = e.db.T.sc_profiles[0].slug;
  // 邪眼の記録が無いうちは飾れない
  assert.equal((await e.call('save', { showJagan: true }, 'ta')).statusCode, 409);
  const j1 = e.db.addJagan(uid, { element: '氷', name: '迷走者', type: '迷走', code: 'ANAX' }, new Date(Date.now() - 1000).toISOString());
  let m = (await e.call('me', {}, 'ta')).body;
  assert.equal(m.jaganPreview.recordId, j1);
  assert.equal(m.shownJaganId, null, '初期値は出さない');
  assert.equal((await e.call('person', { slug }, 'tb')).body.person.jagan, null);
  // 確かめた記録と違えば保存しない
  assert.equal((await e.call('save', { showJagan: true, jaganRecordId: 'other' }, 'ta')).statusCode, 409);
  assert.equal((await e.call('save', { showJagan: true, jaganRecordId: j1 }, 'ta')).statusCode, 200);
  m = (await e.call('me', {}, 'ta')).body;
  assert.equal(m.shownJaganId, j1);
  let pub = (await e.call('person', { slug }, 'tb')).body;
  assert.deepEqual(pub.person.jagan, { label: '迷走者', element: '氷', type: '迷走' });
  const raw = JSON.stringify(pub);
  assert.ok(!raw.includes(j1) && !raw.includes('ANAX'), '記録 ID・コードは出さない');
  // ほかの保存（apply）でも消えない
  const st = (await e.call('state', {}, 'ta')).body;
  assert.equal((await e.call('apply', { calls: [{ fn: 'setShared', args: [st.me, st.me, { headline: 'こんにちは' }] }] }, 'ta')).statusCode, 200);
  assert.equal((await e.call('person', { slug }, 'tb')).body.person.jagan.label, '迷走者');
  // 元素診断の表示とは別に扱う
  assert.ok((await e.call('person', { slug }, 'tb')).body.person.diagnosis.label);
  // 再診断の後は最新へ
  const j2 = e.db.addJagan(uid, { element: '雷', name: '疑潮者', type: '疑潮', code: 'HYSU' });
  m = (await e.call('me', {}, 'ta')).body;
  assert.equal(m.shownJaganId, j2);
  assert.equal((await e.call('person', { slug }, 'tb')).body.person.jagan.element, '雷');
  // 外すと、再診断しても戻さない
  assert.equal((await e.call('save', { showJagan: false }, 'ta')).statusCode, 200);
  e.db.addJagan(uid, { element: '炎' }, new Date(Date.now() + 5000).toISOString());
  m = (await e.call('me', {}, 'ta')).body;
  assert.equal(m.shownJaganId, null);
  assert.equal((await e.call('person', { slug }, 'tb')).body.person.jagan, null);
});

test('state に slug：紹介に載せていない・つながりのない公開ページも、その1人だけ加える（非公開・ブロック中・形の違う値は加えない）', async () => {
  const e = setup();
  await member(e, 'tv', '見る人', S1);
  const u = e.db.addUser('tu'); e.db.addRecord(u, S2);
  let r = await e.call('save', { shared: { name: '共有した人' }, published: true, listed: false }, 'tu');
  assert.equal(r.statusCode, 200); const slug = r.body.profile.slug;
  r = await e.call('state', {}, 'tv');
  assert.ok(!r.body.people.some((p) => p.slug === slug), '紹介に載せていない人は、ふだんは入らない');
  r = await e.call('state', { slug }, 'tv');
  assert.equal(r.statusCode, 200);
  assert.ok(r.body.people.some((p) => p.slug === slug && p.name === '共有した人'), 'slug を渡すとその人が入る');
  r = await e.call('pair-quote', { slug }, 'tv');
  assert.equal(r.body.canBuy, true, JSON.stringify(r.body));
  assert.equal((await e.call('state', { slug: 'x/../y' }, 'tv')).body.people.length, (await e.call('state', {}, 'tv')).body.people.length, '形の違う slug は無視');
  assert.equal((await e.call('state', { slug, extra: 1 }, 'tv')).statusCode, 400);
  await e.call('save', { published: false }, 'tu');
  r = await e.call('state', { slug }, 'tv');
  assert.ok(!r.body.people.some((p) => p.slug === slug), '非公開にした人は入らない');
  await e.call('save', { published: true }, 'tu');
  const uid = (await e.call('state', { slug }, 'tv')).body.people.find((p) => p.slug === slug).id;
  assert.equal((await e.call('block', { to: uid }, 'tv')).statusCode, 200);
  r = await e.call('state', { slug }, 'tv');
  assert.ok(!r.body.people.some((p) => p.slug === slug && p.name === '共有した人' && p.published), 'ブロックした相手のページは入らない');
});

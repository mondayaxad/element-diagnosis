// この人の解析レポート（ほかの会員が買う）：受付の初期値・権限・決済・中身・返金。偽の DB と偽の Stripe（外部通信なし）
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHandler } from '../lib/starconnect.mjs';
const require = createRequire(import.meta.url);
const { createFakeDb } = require('./fixtures/fake_starconnect_db');
const { PREVIEW_ENV } = require('./fixtures/server_env');
const { fakeStripe, eventRequest } = require('./fixtures/fake_stripe');
const ORIGIN = 'https://element-diagnosis-git-release-c-preview-nmkw0322-4497s-projects.vercel.app', HOST = new URL(ORIGIN).host, WH = 'whsec_test_fake_secret_for_starconnect_tests';
const ENV = { ...PREVIEW_ENV, STARCONNECT_ENABLED: 'true', STARCONNECT_REPORT_SALES_OPEN: 'true', COMPLETE_CHECKOUT_ORIGIN: ORIGIN, STRIPE_COMPLETE_WEBHOOK_SECRET: WH };
const S1 = { personality: { E: 60, O: 55, C: 70, A: 65, N: 30 }, style: { AGY: 50, REL: 70, ROL: 60, REF: 55, AUT: 40 }, values: { SD: 50, ST: 45, HE: 60, AC: 70, PO: 35, SE: 55, CO: 50, TR: 40, BE: 75, UN: 65 } };
async function setup(env = ENV) {
  const db = createFakeDb(), stripe = fakeStripe(), h = createHandler({ env, fetchImpl: db.fetchImpl, stripeFactory: stripe.factory, logger: { error() {} } });
  const call = async (op, body, token) => { const res = { statusCode: 0, setHeader() {}, end(b) { this.body = b ? JSON.parse(b) : null; return this; } }; await h({ method: 'POST', url: '/api/starconnect?op=' + op, headers: { host: HOST, origin: ORIGIN, 'content-type': 'application/json', authorization: 'Bearer ' + token }, body: JSON.stringify(body || {}) }, res, op); return res; };
  const P = {};
  for (const [t, n] of [['ta', 'あかり'], ['tb', 'ぼたん'], ['tc', 'ちとせ']]) { const uid = db.addUser(t); if (t !== 'tc') db.addRecord(uid, S1); const sv = await call('save', { shared: { name: n }, published: true, listed: true }, t); assert.equal(sv.statusCode, 200, JSON.stringify(sv.body)); P[t] = sv.body.profile; }
  const buy = async (t, s) => { const n = Object.keys(stripe.st.sessions).length, r = await call('report-buy', { slug: P[s].slug }, t); return { r, sess: Object.values(stripe.st.sessions)[n] }; };
  const seen = async (t, s) => { const b = (await call('state', { slug: P[s].slug }, t)).body; return { b, p: b.people.find((x) => x.id === P[s].id) }; };
  return { db, stripe, call, P, buy, seen, row: (t) => db.T.sc_profiles.find((r) => r.id === P[t].id) };
}

test('受付の初期値は「受け付ける」。設定で止めると新しい購入が止まり、買った人は読める', async () => {
  const e = await setup(); let s = await e.seen('ta', 'tb');
  assert.equal(s.b.reportSalesOpen, true); assert.equal(s.p.reportAccept, true); assert.deepEqual(s.b.account.reportOwned, []); assert.equal(s.b.account.reportMine, 'on');
  assert.equal((await e.call('report-quote', { slug: e.P.tb.slug }, 'ta')).body.canBuy, true);
  const { r, sess } = await e.buy('ta', 'tb'); assert.equal(r.statusCode, 200, JSON.stringify(r.body)); assert.equal(sess.amount_total, 1000);
  assert.equal((await e.call('report-view', { slug: e.P.tb.slug }, 'ta')).body.ok, false, '支払いの前は読めない');
  assert.equal((await e.call('report-confirm', { orderId: r.body.orderId }, 'ta')).body.state, 'pending');
  e.stripe.pay(sess.id);
  assert.equal((await e.call('report-confirm', { orderId: r.body.orderId }, 'tc')).statusCode, 404, '他の人の注文は確かめられない');
  assert.deepEqual((await e.call('report-confirm', { orderId: r.body.orderId }, 'ta')).body, { ok: true, state: 'paid', slug: e.P.tb.slug });
  assert.equal((await e.call('report-accept', { on: false }, 'tb')).body.on, false);
  s = await e.seen('ta', 'tb'); assert.equal(s.p.reportAccept, undefined); assert.deepEqual(s.b.account.reportOwned, [e.P.tb.id]);
  assert.equal((await e.call('report-view', { slug: e.P.tb.slug }, 'ta')).body.ok, true);
  assert.equal((await e.buy('tc', 'tb')).r.body.error, 'not_accepting'); assert.equal((await e.buy('ta', 'tb')).r.body.error, 'owned');
  assert.equal((await e.call('report-accept', { on: true }, 'tb')).body.on, true); assert.equal((await e.call('report-quote', { slug: e.P.tb.slug }, 'tc')).body.canBuy, true);
});

test('買った人だけが読める。中身は文章だけ（数値・記録ID・持ち主のIDなし）で、相手の購入状態・証は変わらない', async () => {
  const e = await setup(), { r, sess } = await e.buy('ta', 'tb'); e.stripe.pay(sess.id); await e.call('report-confirm', { orderId: r.body.orderId }, 'ta');
  const v = (await e.call('report-view', { slug: e.P.tb.slug }, 'ta')).body; assert.equal(v.report.chapters.length, 6); assert.ok(v.report.chapters.every((c) => c.lines.length && c.lines.every((l) => typeof l === 'string')));
  const t = JSON.stringify(v); assert.ok(t.includes('ぼたんさんは') && !t.includes('この人さん')); assert.ok(!t.includes(e.row('tb').owner_user_id)); assert.ok(!/basis|scores|record|"(E|SD|AGY)"/.test(t)); assert.ok(!/\d{2}(点|%|％)/.test(t));
  assert.equal((await e.call('report-view', { slug: e.P.tb.slug }, 'tc')).body.ok, false);
  const own = await e.seen('tb', 'ta'); assert.deepEqual(own.b.account.reportOwned, []); assert.ok(!JSON.stringify(own.b).includes('sc_report'));
  assert.ok(!JSON.stringify((await e.seen('tc', 'tb')).b).includes(r.body.orderId), '他の人には買ったことが出ない');
});

test('買えない相手：自分・未診断・未成年・ブロック・非公開。未成年は受付を開けない', async () => {
  const e = await setup(), why = async (t, s) => (await e.call('report-quote', { slug: e.P[s].slug }, t)).body.reason;
  assert.equal(await why('ta', 'ta'), 'not_found'); assert.equal(await why('ta', 'tc'), 'not_accepting'); assert.equal((await e.seen('ta', 'tc')).p.reportAccept, undefined);
  e.row('tb').body.minor = true; assert.equal(await why('ta', 'tb'), 'not_accepting'); assert.equal((await e.call('report-accept', { on: true }, 'tb')).body.error, 'minor'); e.row('tb').body.minor = false;
  e.row('tb').published = false; assert.equal(await why('ta', 'tb'), 'not_found'); e.row('tb').published = true;
  const { r, sess } = await e.buy('ta', 'tb'); e.stripe.pay(sess.id); await e.call('report-confirm', { orderId: r.body.orderId }, 'ta');
  await e.call('block', { to: e.P.ta.id }, 'tb'); assert.equal((await e.call('report-view', { slug: e.P.tb.slug }, 'ta')).body.error, 'blocked');
});

test('旗が無い・表が無い時は売らない（画面はタイプ別レポートのまま動く）', async () => {
  const e = await setup({ ...ENV, STARCONNECT_REPORT_SALES_OPEN: '' }); assert.equal((await e.seen('ta', 'tb')).b.reportSalesOpen, false); assert.equal((await e.buy('ta', 'tb')).r.statusCode, 503);
  const db = createFakeDb(), h = createHandler({ env: ENV, fetchImpl: (u, i) => (/sc_report_/.test(String(u)) ? Promise.resolve(new Response('{"code":"42P01"}', { status: 404 })) : db.fetchImpl(u, i)), stripeFactory: fakeStripe().factory, logger: { error() {} } });
  db.addUser('t'); const res = { statusCode: 0, setHeader() {}, end(b) { this.body = JSON.parse(b); return this; } };
  await h({ method: 'POST', url: '/api/starconnect?op=state', headers: { host: HOST, origin: ORIGIN, 'content-type': 'application/json', authorization: 'Bearer t' }, body: '{}' }, res, 'state');
  assert.equal(res.statusCode, 200); assert.equal(res.body.reportSalesOpen, false);
});

test('支払い待ちは作り直さず同じ画面へ。Webhook だけでも確定し、全額返金で読めなくなり、もう一度買える', async () => {
  const Webhook = require('../api/stripe-webhook.js'), e = await setup(), a = await e.buy('ta', 'tb'), again = await e.call('report-buy', { slug: e.P.tb.slug }, 'ta');
  assert.equal(again.body.orderId, a.r.body.orderId); assert.equal(Object.keys(e.stripe.st.sessions).length, 1);
  const wh = Webhook.createHandler({ env: ENV, fetchImpl: e.db.fetchImpl, stripeFactory: e.stripe.factory, logger: { error() {} }, waitUntil: () => {} });
  const send = async (type, objectId) => { const { req } = eventRequest({ type, objectId, secret: WH }); req.headers.host = HOST; const out = { code: 0, status(c) { this.code = c; return this; }, json(x) { this.body = x; return this; }, setHeader() {} }; await wh(req, out); return out; };
  const pay = e.stripe.pay(a.sess.id); assert.equal((await send('checkout.session.completed', a.sess.id)).body.result, 'processed');
  assert.equal(e.db.T.sc_report_orders[0].status, 'paid'); assert.equal((e.db.T.sc_pair_orders || []).length, 0); assert.equal((await e.call('report-view', { slug: e.P.tb.slug }, 'ta')).body.ok, true);
  e.stripe.refund(pay.chargeId, 1000); await send('charge.refunded', pay.chargeId); assert.equal(e.db.T.sc_report_orders[0].status, 'refunded');
  assert.equal((await e.call('report-view', { slug: e.P.tb.slug }, 'ta')).body.ok, false); assert.equal((await e.call('report-quote', { slug: e.P.tb.slug }, 'ta')).body.canBuy, true);
});

test('見本ページ（/seien-sample）は Preview のビルドにだけ入り、通信しない架空のデータで動く', async () => {
  const fs = require('fs'), os = require('os'), path = require('path'), B = require('../scripts/build-public.js');
  const mk = (VERCEL_ENV) => { const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-sample-')), r = B.build({ outDir, env: { VERCEL_ENV } }), has = fs.existsSync(path.join(outDir, 'seien-sample.html')), html = has ? fs.readFileSync(path.join(outDir, 'seien-sample.html'), 'utf8') : ''; fs.rmSync(outDir, { recursive: true, force: true }); return { r, has, html }; };
  const p = mk('preview'); assert.deepEqual(p.r.problems, []); assert.ok(p.has); assert.match(p.html, /noindex/); assert.doesNotMatch(p.html, /supabase-js|public-config/);
  assert.equal(mk('production').has, false); assert.equal(mk(undefined).has, false);
  const d = fs.readFileSync('docs/starconnect/sample/data.js', 'utf8'); for (const m of d.matchAll(/https?:\/\/[^"\\]+/g)) assert.match(m[0], /^https:\/\/x\.com\/sample_/);
});

test('124人の版の記録：点数つきの新しい紙面を固定して渡す。以前の版・本番（未設定）は文章だけ', async () => {
  const { E, Q } = require('../api/_complete/rc1/src/engine.js').loadEngine();
  const code = E.encodeAnswersV2(Object.fromEntries(Q.map((q, i) => [q.id, (i % 5) - 2])), Q);
  const e = await setup(); const uid = e.row('tb').owner_user_id;
  assert.equal((await e.call('report-quote', { slug: e.P.tb.slug }, 'ta')).body.numbers, false);
  e.db.addRecord(uid, S1, { code, mirrorVersion: 'ETI-MIRROR-2.2.0', completed_at: new Date(Date.now() + 1000).toISOString() });
  const row = e.row('tb'); if (row.body && row.body.diagnosisRecordId) delete row.body.diagnosisRecordId;
  const q = (await e.call('report-quote', { slug: e.P.tb.slug }, 'ta')).body; assert.equal(q.numbers, true); assert.equal(q.chapters.length, 6);
  const { r, sess } = await e.buy('ta', 'tb'); e.stripe.pay(sess.id); await e.call('report-confirm', { orderId: r.body.orderId }, 'ta');
  const v = (await e.call('report-view', { slug: e.P.tb.slug }, 'ta')).body, t = JSON.stringify(v.report);
  assert.equal(v.report.book.pages.length, 7); assert.ok(t.includes('ぼたんさんの土台') && !t.includes('あなた')); assert.ok(!t.includes(code) && !t.includes(uid));
  assert.equal((await e.call('report-view', { slug: e.P.tb.slug }, 'tc')).body.ok, false);
});

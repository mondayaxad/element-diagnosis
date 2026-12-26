// v6.2 §1.1：反応の人数と公開一覧。新しいページは3種類とも公開、既存（設定なし）は非公開のまま。
//   人数は有効な送り手（公開中・ブロックなし）だけ、名前は送り手が許可した人だけ。未ログインでも読める（ op=reactions ）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHandler, NEW_REACT_VIS, PUBLIC_OPS } from '../lib/starconnect.mjs';

const require = createRequire(import.meta.url);
const C = require('../js/seien-core.js');
const { PREVIEW_ENV } = require('./fixtures/server_env');
const { fakeStripe } = require('./fixtures/fake_stripe');
const { createFakeDb } = require('./fixtures/fake_starconnect_db');
const ORIGIN = 'https://element-diagnosis-git-release-c-preview-nmkw0322-4497s-projects.vercel.app';
const ENV = { ...PREVIEW_ENV, STARCONNECT_ENABLED: 'true', COMPLETE_CHECKOUT_ORIGIN: ORIGIN };

function setup() {
  const db = createFakeDb();
  const h = createHandler({ env: ENV, fetchImpl: db.fetchImpl, stripeFactory: fakeStripe().factory, logger: { error() {} } });
  async function call(op, body, token) {
    const res = { statusCode: 0, headers: {}, body: null, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { this.body = b ? JSON.parse(b) : null; return this; } };
    const req = { method: 'POST', url: `/api/starconnect?op=${op}`, headers: { host: new URL(ORIGIN).host, 'content-type': 'application/json', origin: ORIGIN, ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) };
    await h(req, res, op);
    return res;
  }
  return { db, call };
}
async function member(e, token, name) {
  e.db.addUser(token);
  const r = await e.call('save', { shared: { name }, published: true, listed: true }, token);
  assert.equal(r.statusCode, 200, JSON.stringify(r.body));
  return r.body.profile;
}

test('core：交流の表示は種類ごと（公開・件数のみ・非公開）。設定のない既存ページは非公開', () => {
  assert.deepEqual(C.reactVisOf({}), { heart: 'private', star: 'private', mate: 'private' });
  assert.deepEqual(C.reactVisOf({ reactVis: { heart: 'public', star: 'count', mate: 'bogus' } }), { heart: 'public', star: 'count', mate: 'private' });
  assert.deepEqual(NEW_REACT_VIS, { heart: 'public', star: 'public', mate: 'public' });
  assert.ok(PUBLIC_OPS.has('reactions') && PUBLIC_OPS.has('page-report') && PUBLIC_OPS.size === 2, '未ログインで読めるのは人数だけ（12/23：ページの通報は登録なしで送れる）');
});

test('新しいページは公開。名前は許可した人だけ、人数は送り手を1人ずつ（ブロック・非公開の人は数えない）', async () => {
  const e = setup();
  const a = await member(e, 'ta', 'あかり');
  const b = await member(e, 'tb', 'ぼたん');
  const c = await member(e, 'tc', 'ちせ');
  const d = await member(e, 'td', 'でん');
  assert.deepEqual(e.db.T.sc_profiles.find((x) => x.id === a.id).body.reactVis, NEW_REACT_VIS);
  assert.equal((await e.call('heart', { to: a.id, showName: true }, 'tb')).statusCode, 200);
  assert.equal((await e.call('heart', { to: a.id }, 'tc')).statusCode, 200);
  assert.equal((await e.call('heart', { to: a.id, showName: true }, 'td')).statusCode, 200);
  assert.equal((await e.call('heart', { to: a.id, showName: 'yes' }, 'tb')).statusCode, 200, '同じ日の2回目は重複として扱う');
  const row = (n) => e.db.T.sc_hearts.find((h) => h.from_profile === n.id);
  assert.equal(row(b).name_public, true); assert.equal(row(c).name_public, false, '名前の公開は既定で外れている');
  // 未ログイン（トークンなし）で読める
  let r = await e.call('reactions', { slug: a.slug, kind: 'heart' });
  assert.equal(r.statusCode, 200); assert.deepEqual(r.body, { ok: true, kind: 'heart', vis: 'public', count: 3 });
  r = await e.call('reactions', { slug: a.slug, kind: 'heart', list: true });
  assert.deepEqual(r.body.names.map((n) => n.name).sort(), ['でん', 'ぼたん']);
  // でんをブロック → 人数からも一覧からも外れる
  assert.equal((await e.call('block', { to: d.id }, 'ta')).statusCode, 200);
  r = await e.call('reactions', { slug: a.slug, kind: 'heart', list: true });
  assert.equal(r.body.count, 2); assert.deepEqual(r.body.names.map((n) => n.name), ['ぼたん']);
  // ぼたんが公開をやめる → 数えない
  await e.call('save', { published: false }, 'tb');
  r = await e.call('reactions', { slug: a.slug, kind: 'heart', list: true });
  assert.equal(r.body.count, 1); assert.deepEqual(r.body.names, []);
});

test('件数のみ・非公開：名前は返さない／人数も返さない。既存ページ（設定なし）は非公開。余計な項目・不正な種類は 400', async () => {
  const e = setup();
  const a = await member(e, 'ta', 'あかり');
  await member(e, 'tb', 'ぼたん');
  await e.call('heart', { to: a.id, showName: true }, 'tb');
  let r = await e.call('apply', { calls: [{ fn: 'setReactVis', args: [a.id, a.id, { heart: 'count', star: 'private', mate: 'public' }] }] }, 'ta');
  assert.equal(r.statusCode, 200, JSON.stringify(r.body));
  r = await e.call('reactions', { slug: a.slug, kind: 'heart', list: true });
  assert.deepEqual(r.body, { ok: true, kind: 'heart', vis: 'count', count: 1 });
  r = await e.call('reactions', { slug: a.slug, kind: 'star', list: true });
  assert.deepEqual(r.body, { ok: true, kind: 'star', vis: 'private' });
  // 既存ページ：reactVis を持たない行
  const row = e.db.T.sc_profiles.find((x) => x.id === a.id); delete row.body.reactVis;
  r = await e.call('reactions', { slug: a.slug, kind: 'heart', list: true });
  assert.deepEqual(r.body, { ok: true, kind: 'heart', vis: 'private' }, '既存ページは一括で公開しない');
  assert.equal((await e.call('reactions', { slug: a.slug, kind: 'heart', uid: 'x' })).statusCode, 400);
  assert.equal((await e.call('reactions', { slug: a.slug, kind: 'views' })).statusCode, 400);
  assert.equal((await e.call('reactions', { slug: 'sc-0000000000', kind: 'heart' })).statusCode, 404);
});

test('仲間：お互いのスター＋両方の同意＋相手のページ設定がそろった時だけ名前を出す', async () => {
  const e = setup();
  const a = await member(e, 'ta', 'あかり');
  const b = await member(e, 'tb', 'ぼたん');
  await e.call('star', { to: b.id, mateName: true }, 'ta');
  let r = await e.call('reactions', { slug: a.slug, kind: 'mate', list: true });
  assert.equal(r.body.count, 0, '片方向は仲間ではない');
  await e.call('star', { to: a.id }, 'tb');
  r = await e.call('reactions', { slug: a.slug, kind: 'mate', list: true });
  assert.equal(r.body.count, 1); assert.deepEqual(r.body.names, [], '相手が同意していなければ名前は出さない');
  e.db.T.sc_stars.find((x) => x.from_profile === b.id).mate_public = true;
  r = await e.call('reactions', { slug: a.slug, kind: 'mate', list: true });
  assert.deepEqual(r.body.names.map((n) => n.name), ['ぼたん']);
  e.db.T.sc_profiles.find((x) => x.id === b.id).body.reactVis.mate = 'count';
  r = await e.call('reactions', { slug: a.slug, kind: 'mate', list: true });
  assert.deepEqual(r.body.names, [], '厳しい側の設定に合わせる');
});

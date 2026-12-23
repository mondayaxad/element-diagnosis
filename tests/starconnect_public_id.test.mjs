// 公開 URL の短い ID（docs/sql/starconnect_09）：一度だけ決まる・旧 URL も同じ人・非公開と削除では何も出さない・発行できない時は今の URL のまま
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHandler } from '../lib/starconnect.mjs';
import { loadPublicProfile, renderPublicProfile } from '../lib/starconnect-share.mjs';
const require = createRequire(import.meta.url);
const C = require('../js/seien-core.js');
const { PREVIEW_ENV } = require('./fixtures/server_env');
const { createFakeDb } = require('./fixtures/fake_starconnect_db');
const ORIGIN = 'https://element-diagnosis-git-release-c-preview-nmkw0322-4497s-projects.vercel.app', HOST = new URL(ORIGIN).host;

function setup(extra = {}) {
  const db = createFakeDb(), admin = db.addUser('adm'), clock = { t: Date.now() };
  const env = { ...PREVIEW_ENV, STARCONNECT_ENABLED: 'true', STARCONNECT_ADMIN_USER_IDS: admin, COMPLETE_CHECKOUT_ORIGIN: ORIGIN, ...extra };
  const h = createHandler({ env, fetchImpl: db.fetchImpl, stripeFactory: () => { throw new Error('no stripe'); }, now: () => clock.t, logger: { error() {} } });
  const call = async (op, body, token, ip = '203.0.113.5') => {
    const res = { statusCode: 0, setHeader() {}, end(b) { this.body = b ? JSON.parse(b) : null; return this; } };
    await h({ method: 'POST', url: `/api/starconnect?op=${op}`, headers: { host: HOST, 'content-type': 'application/json', origin: ORIGIN, 'x-real-ip': ip, ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body || {}) }, res, op);
    return res;
  };
  const member = async (t, name, x) => { db.addUser(t); const r = await call('save', { shared: { name }, published: true, listed: true, ...(x ? { x } : {}) }, t); assert.equal(r.statusCode, 200, JSON.stringify(r.body)); return r.body.profile; };
  const setX = (t, p, v) => call('apply', { calls: [{ fn: 'setX', args: [p.id, p.id, v] }] }, t);
  const seenBy = async (t, slug) => { const r = await call('state', { slug }, t); return JSON.stringify((r.body.people || []).find((q) => q.slug === slug) || null); };
  return { db, env, call, member, setX, seenBy, clock };
}

import fs from 'node:fs';
import { handleShare } from '../api/seien-share.mjs';
const ID6 = /^[a-hjkmnp-z2-9]{6}$/;
async function page(e, slug, card) {
  const r = { statusCode: 200, h: {}, body: '', setHeader(k, v) { this.h[k.toLowerCase()] = v; }, end(b) { this.body = b === undefined ? '' : b; } };
  await handleShare({ url: `/api/seien-share?slug=${slug}${card ? '&card=1' : ''}`, headers: { host: HOST } }, r, { env: e.env, fetchImpl: e.db.fetchImpl });
  return r;
}
const pidOf = (e, id) => (e.db.T.sc_public_ids.find((x) => x.profile_id === id) || {}).code;

test('短い ID：公開した時に1つ決まり、名前・公開のやり直し・何度開いても変わらない。2人は別の ID', async () => {
  const e = setup(), a = await e.member('ta', 'あかり'), b = await e.member('tb', '凪');
  const s = async (t) => (await e.call('state', {}, t)).body;
  const sa = await s('ta'), pa = sa.people.find((p) => p.id === a.id).pid; await s('tb');
  assert.match(pa, ID6); assert.match(pidOf(e, b.id), ID6); assert.notEqual(pa, pidOf(e, b.id));
  await e.call('save', { published: false }, 'ta'); await e.call('save', { published: true, shared: { headline: '変えました' } }, 'ta'); await s('ta'); await s('ta');
  assert.equal(pidOf(e, a.id), pa); assert.equal(e.db.T.sc_public_ids.length, 2);
  assert.equal(e.db.T.sc_profiles.find((r) => r.id === a.id).slug, a.slug, '旧 URL の ID は書き換えない');
});
test('新旧どちらの URL でも同じ人。canonical と og:url は短い方。版・共有の値は付けない', async () => {
  const e = setup(), a = await e.member('ta', 'あかり'), b = await e.member('tb', '凪'); await e.call('state', {}, 'ta'); await e.call('state', {}, 'tb');
  for (const [m, name] of [[a, 'あかり'], [b, '凪']]) for (const k of [m.slug, pidOf(e, m.id)]) {
    const r = await page(e, k); assert.equal(r.statusCode, 200, k); assert.match(r.body, new RegExp(`<h1[^>]*>${name}`)); assert.match(r.h['cache-control'], /no-store/);
    assert.ok(r.body.includes(`<link rel="canonical" href="${ORIGIN}/t/${pidOf(e, m.id)}">`)); assert.ok(r.body.includes(`property="og:url" content="${ORIGIN}/t/${pidOf(e, m.id)}"`));
  }
  // ログイン中の別の人が短い URL から来ても、その相手だけが加わる（本人のページにはならない）
  const st = (await e.call('state', { slug: pidOf(e, b.id) }, 'ta')).body; assert.equal(st.people.filter((p) => p.id === b.id).length, 1); assert.equal(st.me, a.id);
});
test('非公開・削除：新旧とも 404 で、名前も画像も出さない。消えた人の ID はだれにも渡らない。公開に戻すと同じ URL', async () => {
  const e = setup(), a = await e.member('ta', 'あかり'); await e.call('state', {}, 'ta'); const pid = pidOf(e, a.id);
  await e.call('save', { published: false }, 'ta');
  for (const k of [a.slug, pid]) { const r = await page(e, k); assert.equal(r.statusCode, 404); assert.doesNotMatch(r.body, /あかり|og:title|og:image|canonical/); assert.equal((await page(e, k, true)).statusCode, 404); }
  await e.call('save', { published: true }, 'ta'); assert.equal((await page(e, pid)).statusCode, 200);
  e.db.T.sc_profiles.splice(0, 1); e.db.T.sc_public_ids[0].profile_id = null;   // on delete set null と同じ
  assert.equal((await page(e, pid)).statusCode, 404); assert.equal((await page(e, a.slug)).statusCode, 404);
});
test('発行に失敗した時：保存と公開は続き、今までの URL が使える。次に開いた時に発行する', async () => {
  const e = setup(); e.db.faults.publicId = 99; const a = await e.member('ta', 'あかり');
  const st = (await e.call('state', {}, 'ta')); assert.equal(st.statusCode, 200); assert.equal(st.body.people[0].pid, '');
  const r = await page(e, a.slug); assert.equal(r.statusCode, 200); assert.ok(r.body.includes(`href="${ORIGIN}/t/${a.slug}"`));
  e.db.faults.publicId = 0; await e.call('state', {}, 'ta'); assert.match(pidOf(e, a.id), ID6);
});
test('カードに載っている推しの名前：画像と一緒に残し、本人にだけ返す。名前なしで保存し直したら消える', async () => {
  const e = setup(), a = await e.member('ta', 'あかり'); await e.member('tb', '凪');
  const data = 'data:image/jpeg;base64,' + fs.readFileSync(new URL('../portal/src/seien/card-sample.jpg', import.meta.url)).toString('base64');
  const put = (x) => e.call('media-put', { kind: 'card', data, ...x }, 'ta'), row = () => e.db.T.sc_profiles.find((r) => r.id === a.id);
  const r = await put({ names: ['カーヴェ', ' ローエン '] }); assert.equal(r.statusCode, 200, JSON.stringify(r.body)); assert.deepEqual(row().body.cardOshi, ['カーヴェ', 'ローエン']);
  const mine = (await e.call('state', {}, 'ta')).body; assert.deepEqual(mine.people.find((p) => p.id === a.id).cardOshi, ['カーヴェ', 'ローエン']);
  await e.call('save', { shared: { headline: '変えました' } }, 'ta'); assert.deepEqual(row().body.cardOshi, ['カーヴェ', 'ローエン'], 'ほかの保存では変わらない');
  assert.doesNotMatch(await e.seenBy('tb', a.slug), /カーヴェ|cardOshi/); assert.doesNotMatch((await page(e, a.slug)).body, /カーヴェ/);
  for (const bad of ['x', [1], Array(9).fill('a'), ['あ'.repeat(41)]]) assert.equal((await put({ names: bad })).statusCode, 400);
  assert.equal((await put({})).statusCode, 200); assert.equal(row().body.cardOshi, undefined);
});

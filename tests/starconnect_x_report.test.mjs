// X の登録（形・公開範囲・1か所の正本）と、ページの通報・一時停止（lib/starconnect-moderation.mjs）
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

test('X の形：@名前・プロフィールの URL を同じ形に。投稿・ほかのサイト・機能のページ・紛らわしい URL は理由つきで断る', () => {
  for (const v of ['nagi_aster', '@nagi_aster', '＠nagi_aster', ' https://x.com/nagi_aster?s=21 ', 'https://twitter.com/nagi_aster/', 'https://www.x.com/nagi_aster#a']) assert.deepEqual(C.cleanX(v), { ok: true, handle: 'nagi_aster' }, v);
  const bad = { 'https://x.com/a/status/1': 'x_post', 'https://x.com/home': 'x_reserved', 'https://x.com/i/flow/login': 'x_reserved', settings: 'x_reserved', 'http://x.com/a': 'x_host', 'https://x.com:8443/a': 'x_host', 'https://u:p@x.com/a': 'x_host', 'https://x.com.evil.test/a': 'x_host',
    'https://evil.test/x.com/a': 'x_host', 'javascript:alert(1)': 'x_host', 'a b': 'x_form', 'abcdefghijklmnop': 'x_form', 'https://x.com/': 'x_form', 'なまえ': 'x_form' };
  for (const [v, e] of Object.entries(bad)) { const r = C.cleanX(v); assert.equal(r.ok, false, v); assert.equal(r.error, e, v); }
  assert.deepEqual(C.cleanX(''), { ok: true, handle: '' });
});

test('公開範囲：全員／旅の仲間のみ／非表示。見せない相手には値ごと渡さない（アプリ・/t/・仲間の一覧）。別のリンク欄の X も同じ', async () => {
  const e = setup(), a = await e.member('ta', 'あかり'), b = await e.member('tb', 'ぼたん'); await e.member('tc', 'ちとせ');
  assert.equal((await e.setX('ta', a, { x: 'https://x.com/Akari_01?s=21' })).statusCode, 200);
  const row = () => e.db.T.sc_profiles.find((r) => r.id === a.id);
  assert.equal(row().x_url, 'https://x.com/Akari_01'); assert.ok(!JSON.stringify(row().body).includes('Akari_01'), '正本は x_url だけ'); assert.equal(row().body.xVis, 'public');
  const guard = require('./fixtures/server_env');
  assert.ok(guard);
  assert.match(await e.seenBy('tb', a.slug), /Akari_01/);
  await e.setX('ta', a, { vis: 'connected' });
  assert.doesNotMatch(await e.seenBy('tb', a.slug), /Akari_01/);
  await e.call('star', { to: a.id }, 'tb'); await e.call('star', { to: b.id }, 'ta');
  assert.match(await e.seenBy('tb', a.slug), /Akari_01/, '旅の仲間には見える');
  assert.doesNotMatch(await e.seenBy('tc', a.slug), /Akari_01/, '仲間でない人には見えない');
  await e.setX('ta', a, { vis: 'hidden' });
  assert.doesNotMatch(await e.seenBy('tb', a.slug), /Akari_01/);
  assert.doesNotMatch(JSON.stringify((await e.call('me', {}, 'tb')).body), /Akari_01/, '仲間の一覧にも値を残さない');
  // 本人の値は残り、他人は変えられない
  assert.equal((await e.call('me', {}, 'ta')).body.profile.xUrl, 'https://x.com/Akari_01');
  assert.notEqual((await e.call('apply', { calls: [{ fn: 'setX', args: [a.id, a.id, { x: 'evil' }] }] }, 'tb')).statusCode, 200);
  assert.equal((await e.setX('ta', a, { x: 'https://x.com/a/status/1' })).body.error, 'x_post');
  assert.equal((await e.setX('ta', a, { x: '' })).statusCode, 200); assert.equal(row().x_url, null);
});

test('以前の登録：公開範囲を選んでいない人は、これまでのリンクの範囲のまま（広げない）', () => {
  const mk = (links) => C.initialState({ people: [{ id: 'a', slug: 'sc-a', name: 'a', published: true, blocks: [], links: [{ kind: 'x', handle: '@old_x' }], visibility: links ? { links } : {} }] }, {});
  assert.equal(C.xHandleOf(C.publicProfile(mk(''), 'a', null)), '@old_x');
  assert.equal(C.xHandleOf(C.publicProfile(mk('private'), 'a', null)), '');
  assert.equal(C.xHandleOf(C.publicProfile(mk('linked'), 'a', null)), '');
});

test('新しい X だけを止める切り替え：新規・変更は 403。今の登録とほかの保存は続けられる', async () => {
  const e = setup(), a = await e.member('ta', 'あかり', '@akari_01');
  e.env.STARCONNECT_X_NEW_CLOSED = 'true';
  assert.equal((await e.setX('ta', a, { x: 'other_x' })).body.error, 'x_closed');
  assert.equal((await e.call('save', { x: 'other_x' }, 'ta')).body.error, 'x_closed');
  assert.equal((await e.call('save', { shared: { headline: 'こんにちは' } }, 'ta')).statusCode, 200);
  assert.equal(e.db.T.sc_profiles.find((r) => r.id === a.id).x_url, 'https://x.com/akari_01');
});

test('通報：登録なしでも受付番号。連打は1件・上限あり・自分は不可・余計な項目と長文は 400。相手には何も伝わらない', async () => {
  const e = setup(), a = await e.member('ta', 'あかり', '@Akari_01'), T = e.db.T, b = { slug: a.slug, reason: 'x_unauthorized', x: 'akari_01', note: '私のアカウントです', contact: 'me@example.com' };
  const r = await e.call('page-report', b);
  assert.equal(r.statusCode, 200); assert.match(r.body.receipt, /^R-[2-9A-HJ-NP-TV-Z]{8}$/); assert.deepEqual(Object.keys(r.body).sort(), ['ok', 'receipt']);
  const again = await e.call('page-report', b); assert.equal(again.body.receipt, r.body.receipt); assert.equal(T.sc_page_reports.length, 1);
  assert.ok(!JSON.stringify(T.sc_page_reports).includes('203.0.113.5'), 'IP はそのまま残さない');
  assert.doesNotMatch(JSON.stringify((await e.call('me', {}, 'ta')).body) + JSON.stringify((await e.call('state', {}, 'ta')).body), /私のアカウントです|me@example\.com|R-[2-9A-Z]{8}/);
  assert.equal((await e.call('page-report', { ...b, reason: 'nope' })).body.error, 'reason');
  assert.equal((await e.call('page-report', { ...b, note: 'あ'.repeat(301) })).body.error, 'too_long');
  assert.equal((await e.call('page-report', { ...b, website: 'http://spam' })).statusCode, 400);
  assert.equal((await e.call('page-report', { ...b, extra: 1 })).statusCode, 400);
  assert.equal((await e.call('page-report', { ...b, slug: 'sc-0000000000' })).statusCode, 404);
  assert.equal((await e.call('page-report', b, 'ta')).body.error, 'self');
  for (const reason of ['impersonate', 'x_wrong', 'spam', 'other']) assert.equal((await e.call('page-report', { slug: a.slug, reason })).statusCode, 200);
  assert.equal((await e.call('page-report', { slug: a.slug, reason: 'harass' })).statusCode, 429);
  assert.equal((await e.call('page-report', { slug: a.slug, reason: 'harass' }, null, '203.0.113.9')).statusCode, 200, '別の人は送れる');
});

test('運営：担当者だけ。一時停止は全部の画面から消え、ページは残る。別の X は止めない。異議・解除・削除・記録', async () => {
  const e = setup(), a = await e.member('ta', 'あかり', '@Akari_01'); await e.member('tb', 'ぼたん', '@AKARI_01'); await e.member('tc', 'ちとせ');
  const T = e.db.T, listing = async () => JSON.stringify((await e.call('state', {}, 'tc')).body.people.find((p) => p.id === a.id));
  await e.call('page-report', { slug: a.slug, reason: 'x_unauthorized' });
  assert.equal((await e.call('mod-list', {}, 'tb')).statusCode, 404); assert.equal((await e.call('mod-act', { id: T.sc_page_reports[0].id, act: 'hold' }, 'tb')).statusCode, 404);
  assert.match(await listing(), /Akari_01/, '通報だけでは止まらない');
  const l = (await e.call('mod-list', {}, 'adm')).body.reports; assert.equal(l.length, 1); assert.equal(l[0].sameX, 2); assert.equal(l[0].held, false);
  assert.equal((await e.call('mod-act', { id: l[0].id, act: 'hold', memo: '確認中' }, 'adm')).statusCode, 200);
  assert.equal((await e.call('mod-act', { id: l[0].id, act: 'hold' }, 'adm')).statusCode, 200, '二度押しても同じ');
  assert.equal(T.sc_x_holds.length, 1);
  assert.ok(await listing() !== undefined); assert.doesNotMatch(await listing(), /Akari_01/); assert.match(await listing(), /あかり/);
  const me = (await e.call('state', {}, 'ta')).body.account; assert.equal(me.xHeld, true); assert.equal(me.isAdmin, false); assert.equal((await e.call('state', {}, 'tb')).body.account.xHeld, false, '同じ X の別の人は自動で止めない');
  const ap = await e.call('x-appeal', { note: '本人です' }, 'ta'); assert.match(ap.body.receipt, /^R-/); assert.equal((await e.call('x-appeal', { note: 'もう一度' }, 'ta')).body.receipt, ap.body.receipt);
  assert.equal((await e.call('x-appeal', { note: 'x' }, 'tc')).body.error, 'not_held');
  await e.setX('ta', a, { x: 'new_akari' }); assert.match(await listing(), /new_akari/, '変えた後の X は止めない');
  await e.setX('ta', a, { x: 'akari_01' }); assert.doesNotMatch(await listing(), /akari_01/i, '同じ X に戻しても出ない');
  const apRow = T.sc_page_reports.find((r) => r.reason === 'appeal');
  await e.call('mod-act', { id: apRow.id, act: 'release' }, 'adm'); assert.match(await listing(), /akari_01/i);
  await e.call('mod-act', { id: l[0].id, act: 'remove' }, 'adm'); assert.equal(T.sc_profiles.find((r) => r.id === a.id).x_url, null);
  assert.deepEqual(T.sc_mod_log.map((x) => x.act), ['hold', 'hold', 'release', 'remove']);
  // 担当者が未設定なら、誰も開けない
  const off = setup({ STARCONNECT_ADMIN_USER_IDS: '' }); assert.equal((await off.call('mod-list', {}, 'adm')).statusCode, 404);
});

test('保存期間：終結から30日で補足・連絡先・送り主の印を消す。異議が続く間は残す', async () => {
  const e = setup(), a = await e.member('ta', 'あかり', '@akari_01'), T = e.db.T;
  await e.call('page-report', { slug: a.slug, reason: 'x_unauthorized', note: '補足', contact: 'me@example.com' });
  await e.call('mod-act', { id: T.sc_page_reports[0].id, act: 'hold' }, 'adm');
  await e.call('x-appeal', { note: '本人です' }, 'ta');
  e.clock.t += 31 * 864e5; await e.call('mod-list', {}, 'adm'); assert.equal(T.sc_page_reports[0].contact, 'me@example.com');
  await e.call('mod-act', { id: T.sc_page_reports[1].id, act: 'release' }, 'adm'); await e.call('mod-list', {}, 'adm');
  assert.deepEqual([T.sc_page_reports[0].note, T.sc_page_reports[0].contact, T.sc_page_reports[0].reporter_key], ['', '', '']); assert.equal(T.sc_page_reports[1].note, '本人です');
});

test('保留を確かめられない時は、他の人に X を出さない（本人の値は残る）', async () => {
  const e = setup(), a = await e.member('ta', 'あかり', '@akari_01'); await e.member('tb', 'ぼたん');
  delete e.db.T.sc_x_holds;
  assert.doesNotMatch(await e.seenBy('tb', a.slug), /akari_01/); assert.equal((await e.call('me', {}, 'ta')).body.profile.xUrl, 'https://x.com/akari_01');
});

test('公開ページ（/t/）：「このページを報告」が登録なしで開け、値はエスケープ。GA4 へ送る項目に X・補足を入れない', async () => {
  const h = renderPublicProfile({ slug: 'sc-abc123', name: '<b>あ</b>', blocks: [], links: [{ kind: 'x', url: 'https://x.com/akari_01' }], tags: [] }, 'https://example.test');
  assert.match(h, /<summary>このページを報告<\/summary>/); assert.match(h, /data-x="akari_01"/); assert.doesNotMatch(h, /<b><b>あ/); assert.match(h, /op=page-report/);
  for (const v of Object.values(C.PAGE_REPORT_REASONS)) assert.ok(h.includes(v), v);
  assert.match(h, /\.rp \[hidden\]\{display:none!important\}/, '確認の前に「入力に戻る」を出さない');
  const app = require('node:fs').readFileSync(new URL('../js/seien-app.js', import.meta.url), 'utf8');
  assert.ok(!(app.match(/track\([^;]*?\)/g) || []).some((t) => /sns_x|xHandleOf|\.note|receipt/.test(t)));
  assert.doesNotMatch(app, /本人確認済み/);
  assert.equal(typeof loadPublicProfile, 'function');
});

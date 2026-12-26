// 未診断の本人への元素診断の案内・相性レポートのキャラクターとマルチ適性・つながりのプレイヤー情報（本物の API 処理＋メモリ上の DB。実データではない）
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';
import { buildDist } from './support/build_dist.mjs';
import { createHandler, alignMirrors } from '../lib/starconnect.mjs';
const require = createRequire(import.meta.url);
const { PREVIEW_ENV } = require('./fixtures/server_env');
const { createFakeDb } = require('./fixtures/fake_starconnect_db');
const { fakeStripe } = require('./fixtures/fake_stripe');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SC = { personality: { E: 45, O: 65, C: 50, A: 60, N: 45 }, style: { AGY: 60, REL: 50, ROL: 50, REF: 65, AUT: 60 }, values: { SD: 65, ST: 60, HE: 50, AC: 55, PO: 45, SE: 45, CO: 40, TR: 35, BE: 60, UN: 65 } };

test('照合の版が違う二人は、新しい版に揃えて計算し直す。同じ版・計算できない時は保存のまま', () => {
  const rec = (version) => ({ scores: SC, mirror: { version, top: [{ name: '閑雲', match: 77 }] } });
  const old = rec('ETI-MIRROR-2.1.0'), nw = rec('ETI-MIRROR-2.2.0');
  for (const [a, b] of [[old, nw], [nw, old]]) {
    const [x, y] = alignMirrors(a, b);
    assert.equal(x.version, 'ETI-MIRROR-2.2.0'); assert.equal(y.version, 'ETI-MIRROR-2.2.0');
    const re = a === old ? x : y, keep = a === old ? y : x;
    assert.ok(re.top.length >= 4); assert.equal(keep, nw.mirror);
  }
  assert.equal(old.mirror.top.length, 1, '元の記録は変えない');
  assert.deepEqual(alignMirrors(old, old), [old.mirror, old.mirror]);
  assert.deepEqual(alignMirrors({ mirror: null }, nw), [null, nw.mirror]);
  assert.deepEqual(alignMirrors(rec('X-1'), nw).map((m) => m.version), ['X-1', 'ETI-MIRROR-2.2.0']);
});

test('診断の記録の有無（state.account.eti）：0件・以前の版だけ・読めない・あり・確かめられない を分ける', async () => {
  const db = createFakeDb(); let broken = false;
  const fetchImpl = (u, o) => (broken && /select=id(,|%2C)diagnosis_version/.test(String(u)) ? Promise.reject(new Error('down')) : db.fetchImpl(u, o));
  const h = createHandler({ env: { ...PREVIEW_ENV, STARCONNECT_ENABLED: 'true' }, fetchImpl, stripeFactory: fakeStripe().factory, logger: { error() {} } });
  const eti = async (t) => { const r = { setHeader() {}, end(b) { this.body = b; } }; await h({ method: 'POST', url: '/api/starconnect?op=state', headers: { host: 'x.vercel.app', 'content-type': 'application/json', authorization: 'Bearer ' + t }, body: '{}' }, r, 'state'); return JSON.parse(r.body).account; };
  const push = (uid, v) => db.T.diagnosis_sessions.push({ id: 's' + Math.random(), user_id: uid, diagnosis_version: v, completed_at: '2026-01-01T00:00:00Z', created_at: '2026-01-01T00:00:00Z' });
  db.addJagan(db.addUser('n')); assert.equal((await eti('n')).eti, 'none', '邪眼の記録は数えない');
  push(db.addUser('o'), 'element-v1'); assert.equal((await eti('o')).eti, 'old');
  push(db.addUser('b'), 'ETI-2.0'); assert.equal((await eti('b')).eti, 'unreadable');
  db.addRecord(db.addUser('k'), SC); const k = await eti('k'); assert.equal(k.eti, 'ok'); assert.equal(k.hasDiagnosis, true);
  broken = true; const f = await eti('n'); assert.equal(f.eti, null); assert.equal(f.hasDiagnosis, null, '確かめられない時は未診断と言わない');
});

let built = false;
const run = (PART) => new Promise((res, rej) => { if (!built) { buildDist(); built = true; } execFile(process.execPath, ['scripts/starconnect-connect-shot.mjs'], { cwd: ROOT, timeout: 240000, maxBuffer: 2e7, env: { ...process.env, SCENARIO: 'starconnect-eti-cta-scenario.mjs', PART } }, (e, out) => { if (e) return rej(e); const d = JSON.parse(out.trim().split('\n').pop()); if (d.crash) return rej(new Error(d.crash)); res(d); }); });

test('画面：未診断の本人だけに案内を1枚。幅320〜1280・表示と押下の計測は1回・無料の診断へ', async () => {
  const d = await run('a');
  assert.deepEqual(d.errs, []);
  for (const w of [320, 390, 430, 1280]) { const x = d.w[w]; assert.equal(x.cta, 1); assert.equal(x.over, 0, '横のはみ出し ' + w); assert.deepEqual(x.box.clip, []); assert.deepEqual(x.box.img, [150, 150]); assert.ok(x.box.go[1] >= 52); }
  for (const t of ['ELEMENT TYPE', 'あなたは、何元素？', 'あなたの性格や価値観から、35タイプの中で自分らしい元素と武器を見つけよう。', '無料で元素診断をする', '診断後は、旅人との相性も確かめられます。']) assert.ok(d.text.includes(t), t);
  const P = { kind: 'element', source: 'seien_mypage_undiagnosed' };
  assert.deepEqual(d.view, [{ name: 'diagnosis_cta_view', params: P }]); assert.deepEqual(d.click.ev, [{ name: 'diagnosis_click', params: P }]);
  assert.equal(d.click.path, '/'); assert.deepEqual(d.click.ops, [], '設定の変更・購入は起きない'); assert.equal(d.focus, 'solid');
});

test('画面：取得中・失敗・保存待ち・旧版・邪眼だけ・公開確認・他人のページ・保存後の切り替え・別アカウント／レポート／つながり', async () => {
  const d = await run('b'), only = (x, o) => assert.deepEqual([x.cta, x.note, x.card], o);
  assert.deepEqual(d.errs, []);
  assert.equal(d.noimg, true); assert.equal(d.zoom, 0);
  assert.equal(d.pvBtn, 1); only(d.preview, [0, '', 0]); only(d.other, [0, '', 0]);
  only(d.jag, [1, '', 0]); assert.equal(d.jag.jagan, 1); only(d.old, [0, 'old', 0]); only(d.bad, [0, 'unreadable', 0]); only(d.done, [0, '', 1]);
  only(d.pending, [0, 'pending', 0]); assert.equal(d.pendingKept, true);
  only(d.nul, [0, 'fail', 0]); only(d.loading, [0, 'loading', 0]); only(d.net, [0, 'fail', 0]); only(d.again, [1, '', 0]);
  only(d.notSaved, [1, '', 0]); only(d.saved, [0, '', 1]); only(d.switched, [1, '', 0]);
  assert.equal(d.report.none, false); assert.equal(d.report.unk, false); assert.ok(d.report.rank >= 6); assert.equal(d.report.multi.length, 6);
  d.report.multi.forEach((t) => assert.match(t, /高い|まあまあ|工夫しだい/));
  for (const n of ['水瀬', '紫苑']) assert.deepEqual(d.cxinfo[n].slice(0, 2), ['', ''], '一覧にプレイヤー情報の表・年齢を置かない（指示書 v3.0。プロフィールには残す）'); assert.equal(d.cxinfo['水瀬'][2], 'A'); assert.equal(d.cxinfo['紫苑'][2] || null, null, 'X が無い人には枠ごと出さない');
  assert.equal(d.cxOver.x, 0); assert.equal(d.profX, 3, 'v3.2：公開プロフィールの X の入口（名前の下・交流・リンク）は、どれも本人の X への普通のリンク'); assert.equal(d.profBasic, 1);
});

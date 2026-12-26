// 指示書 v3.0 §6：星縁の主な画面とシートが、9配色すべてで読める（文字 4.5:1 以上）・はみ出さない・44px で押せる
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), C = createRequire(import.meta.url)('../js/seien-core.js');
let PW = false; try { PW = !!createRequire(import.meta.url).resolve('playwright'); } catch { PW = false; }
const run = (t, w) => new Promise((ok, no) => execFile('node', ['scripts/starconnect-connect-shot.mjs'], { cwd: ROOT, env: { ...process.env, SCENARIO: 'starconnect-theme-sweep-scenario.mjs', THEMES: t, W: String(w) }, timeout: 170000, maxBuffer: 1 << 24 }, (e, out) => { try { ok(JSON.parse(out.trim().split('\n').pop())); } catch { no(e || new Error('no output')); } }));
const jobs = Object.keys(C.PALETTES).map((t) => [t, 390]).concat([['silver', 320], ['element-electro', 320]]);
test('9配色：文字の明るさの差・はみ出し・押せる大きさ', { skip: PW ? false : 'playwright なし', timeout: 400000 }, async () => {
  const bad = {};
  await Promise.all([0, 1, 2].map(async (n) => { for (let i = n; i < jobs.length; i += 3) { const [t, w] = jobs[i], d = await run(t, w); assert.equal(d.crash, undefined, t + ' ' + d.crash); assert.deepEqual(d.errs, []); const r = d.r[t]; assert.ok(r.acts >= 8, '編集シートを開けている'); delete r.acts; if (Object.keys(r).length) bad[t + w] = r; } }));
  assert.deepEqual(bad, {});
});
test('配色の表：参考色に沿い、文字・枠・主ボタンの基準を満たす', () => {
  for (const [k, P] of Object.entries(C.PALETTES)) {
    const min = (c) => Math.min(...[P.bg, P.surface, P.surface2, P.surface3].map((b) => C.contrast(c, b)));
    assert.ok(min(P.text) >= 7, k + ' 本文'); for (const c of ['sub', 'faint', 'silver', 'gold', 'heart', 'ok']) assert.ok(min(P[c]) >= 4.5, k + ' ' + c);
    assert.ok(min(P.line3) >= 3, k + ' 枠'); for (const c of ['silver', 'gold', 'heart']) assert.ok(C.contrast(P.on, P[c]) >= 4.5, k + ' ボタン ' + c);
  }
});

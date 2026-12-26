// 解析レポートの新しい紙面：任意の結果から本文が作れる・版で分かれる・会員レポートの主語・配信に本文の資料を含めない
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const G = require('../lib/report-next/eti-standard.js');
const { loadEngine } = require('../api/_complete/rc1/src/engine.js');
const { calculateResult } = require('../api/_complete/rc1/src/calculate-result.js');
const { E, Q } = loadEngine();
let s = 7; const rnd = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
const random = () => { const b = {}; return Object.fromEntries(Q.map((q) => { if (!(q.axis in b)) b[q.axis] = rnd() * 4 - 2; return [q.id, Math.max(-2, Math.min(2, Math.round(b[q.axis] * q.direction + (rnd() - 0.5) * 2)))]; })); };
const flat = (v) => Object.fromEntries(Q.map((q) => [q.id, v]));
const clean = (b) => JSON.stringify(b).replaceAll('"group":""', '').replaceAll('"date":""', '');
const BAD = /undefined|NaN|null|\[object|。。|、。|「」|情動反応|自己方向|""(?=[,\]])/;

test('任意の結果（偏り・全問同じ・同点を含む400件）で、欠けのない6章ができる', () => {
  const types = new Set();
  for (const a of [flat(0), flat(2), flat(-2), ...Array.from({ length: 397 }, random)]) {
    const b = G.build({ answers: a, diagnosedAt: '2026-12-26T00:00:00Z' });
    assert.deepEqual(b.pages.map((p) => p.id), ['cover', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6']);
    assert.ok(!BAD.test(clean(b)), (clean(b).match(BAD) || [''])[0]);
    assert.equal(b.pages[5].faces[0].blocks[0].items.length, 4); types.add(b.record.name);
  }
  assert.ok(types.size >= 25, String(types.size));
});

test('点数・先頭の人物・一致度は正本エンジンの値と同じ。同じ入力なら同じ本文', () => {
  for (let i = 0; i < 40; i++) {
    const a = random(), code = E.encodeAnswersV2(a, Q), b = G.buildFromCode(code, '2026-12-26');
    const t = '2026-01-01T00:00:00+09:00', { EXPECTED_VERSIONS, LATEST_MIRROR, CHARACTER_MODELS } = require('../api/_complete/rc1/src/engine.js');
    const r = calculateResult({ session_id: 'x', display_name: 'x', diagnosed_at: t, generated_at: t, answers: a, mentor_goal: null, versions: { ...EXPECTED_VERSIONS, mirror: LATEST_MIRROR, characters: CHARACTER_MODELS[LATEST_MIRROR].characters } });
    assert.deepEqual(b.scores, { ...r.axes.personality, ...r.axes.style, ...r.axes.values });
    const first = b.pages[5].faces[0].blocks[0].items[0]; assert.equal(first.name, r.mirror.selected.name);
    assert.equal(first.v, r.mirror.top10.find((x) => x.canonicalIndex === r.mirror.selected.canonicalIndex).display);
    assert.equal(JSON.stringify(G.buildFromCode(code, '2026-12-26')), JSON.stringify(b));
  }
});

test('会員の解析レポートは、主語が本人の名前になり「あなた」が残らない', () => {
  const b = G.build({ answers: random(), who: 'ぼたんさん' }), t = JSON.stringify(b);
  assert.ok(!t.includes('あなた')); assert.ok(t.includes('ぼたんさんの土台'));
});

test('復号できないコードは例外（呼び出し側が今までの表示に戻す）', () => { assert.throws(() => G.buildFromCode('ABC!', null)); });

test('配信するのは画面の部品だけ。本文を作る資料・生成器は公開リストに入れない', () => {
  const src = fs.readFileSync(new URL('../scripts/build-public.js', import.meta.url), 'utf8');
  assert.ok(src.includes("dir: 'report-next/ui'")); assert.ok(!src.includes('lib/report-next'));
  for (const f of fs.readdirSync(new URL('../report-next/ui/', import.meta.url))) assert.ok(!/架空|デモの|請求なし/.test(fs.readFileSync(new URL('../report-next/ui/' + f, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')) || ['screens.js', 'app.js'].includes(f), f);
});

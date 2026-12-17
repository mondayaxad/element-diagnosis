'use strict';
// 第49回：キャラは「どんな傾向のキャラか（気質・行動・価値観）」と二人の位置を図で示す。
//   順位の違いが二人のどの差から来るか、二人の旅人像を図と文で示す。点線を使わない。「つまり」で締めない。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const R = require('../js/seien-pair-report.js');
const T = require('../js/seien-char-traits.js');
const store = require('../assets/seien/pair-demo.json');
const read = (f) => fs.readFileSync(f, 'utf8');
const P = store.people;
const side = (name, p, profile) => ({ name, rec: p, attrs: p.attrs, mirror: p.mirror, profile: profile || {} });
const pg = (r, id) => r.chapters.find((c) => c.id === id);
const keys = Object.keys(P);
const pairs = [];
keys.forEach((a) => keys.forEach((b) => { if (a !== b) pairs.push([a, b]); }));
const strs = (o, out) => { if (typeof o === 'string') out.push(o); else if (o && typeof o === 'object') Object.values(o).forEach((x) => strs(x, out)); return out; };
const sample = () => R.build({ buyer: side('灯', P.S7), other: side('颯', P.S5), sameTz: true });

test('R49-01 キャラ傾向値は 118 人・19 軸（N を含まない）・元のデータと同じ版', () => {
  assert.equal(Object.keys(T.rows).length, 118);
  assert.equal(T.axes.length, 19);
  assert.ok(!T.axes.includes('N'));
  assert.match(T.version, /ETI-CHAR-2\.1/);
  Object.values(T.rows).forEach((r) => assert.equal(r.length, 20));
});

test('R49-02 共通候補のページは、キャラの傾向と二人の位置を図で示し、三つの区分を使える', () => {
  const v = pg(sample(), 'mirror').v;
  assert.ok(v.char && v.char.rows.length >= 1);
  const cats = v.char.rows.map((x) => x.cat);
  assert.ok(cats.includes('価値観'), cats.join());
  v.char.rows.forEach((x) => { assert.ok(Math.abs(x.c - 50) >= 10); assert.equal(Math.sign(x.a - 50) || 1, Math.sign(x.c - 50)); });
});

test('R49-03 すべての組み合わせで：キャラの意味の説明がある。順位を分ける軸は本人に近い側。旅人像は図と文', () => {
  pairs.forEach(([a, b]) => {
    const r = R.build({ buyer: side('甲', P[a]), other: side('乙', P[b]), sameTz: true });
    const m = pg(r, 'mirror');
    if (m && m.v.tops !== undefined || (m && m.v.common)) assert.ok(m.v.meaning && m.v.meaning.length, a + b);
    const ma = pg(r, 'mirrorall');
    if (ma && ma.v.split) ma.v.split.rows.forEach((x) => assert.ok(typeof x.a === 'number' && typeof x.ca === 'number'));
    const at = pg(r, 'attrs');
    if (at && at.v.portrait) { assert.ok(at.v.portrait.rows.length >= 1); assert.ok(at.v.portrait.sum); }
  });
});

test('R49-04 本文を「つまり」で締めない。N（情緒）を旅人像やキャラの説明に使わない', () => {
  pairs.slice(0, 40).forEach(([a, b]) => {
    const r = R.build({ buyer: side('甲', P[a]), other: side('乙', P[b]), sameTz: true });
    strs(r.chapters.map((c) => c.v), []).forEach((t) => assert.doesNotMatch(t, /^つまり|。つまり/, t));
    const m = pg(r, 'mirror'), at = pg(r, 'attrs');
    if (m && m.v.char) m.v.char.rows.forEach((x) => assert.notEqual(x.key, 'N'));
    if (at && at.v.portrait) at.v.portrait.rows.forEach((x) => assert.notEqual(x.key, 'N'));
  });
});

test('R49-05 相性解析の図に点線・破線を使わない。キャラ傾向値を配信・単体版に含める', () => {
  const css = read('assets/seien/seien.css');
  const blk = css.slice(css.indexOf('.p4 '));
  const dashed = blk.split('\n').filter((l) => /^\.p4|html\.p4-printing/.test(l) && /stroke-dasharray|border-style:\s*dashed|dotted/.test(l) && !/ring/.test(l));
  assert.deepEqual(dashed, []);
  assert.match(read('scripts/build-public.js'), /seien-char-traits\.js/);
  assert.match(read('scripts/build-seien-standalone.mjs'), /seien-char-traits\.js/);
  assert.match(read('lib/seien-page.mjs'), /seien-char-traits\.js/);
});

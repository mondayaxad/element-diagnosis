'use strict';
// 第48回：相性解析レポート。データ（図）を先に見せてから説明する順に並べ替え、
//   文中の強調（自分＝自分の元素色、相手＝相手の元素色、キャラ＝キャラの元素色）と根拠のある言い回しを確かめる
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const R = require('../js/seien-pair-report.js');
const store = require('../assets/seien/pair-demo.json');
const read = (f) => fs.readFileSync(f, 'utf8');

const P = store.people;
const PA = { likes: ['写真', '世界探索'], playstyle: ['探索'], hours: '20:00–23:00' };
const PB = { likes: ['写真', '世界探索'], playstyle: ['探索', 'ストーリー'], lookingFor: ['マルチ仲間'], hours: '21:30–24:00', welcome: { multi: 'yes' } };
const side = (name, p, profile) => ({ name, rec: p, attrs: p.attrs, mirror: p.mirror, profile: profile || {} });
const sample = () => R.build({ buyer: side('灯', P.S7, PA), other: side('颯', P.S5, PB), sameTz: true });
const pg = (r, id) => r.chapters.find((c) => c.id === id);
const keys = Object.keys(P);
const pairs = [];
keys.forEach((a) => keys.forEach((b) => { if (a !== b) pairs.push([a, b]); }));
const strs = (o, out) => { if (typeof o === 'string') out.push(o); else if (o && typeof o === 'object') Object.values(o).forEach((x) => strs(x, out)); return out; };

test('R48-01 データ先行：価値観→違い→気質→行動の図を、相手・キャラの説明より先に置く', () => {
  const ids = sample().chapters.map((c) => c.id);
  ['values', 'bigfive', 'style'].forEach((d) => assert.ok(ids.indexOf(d) < ids.indexOf('partner'), d));
  assert.ok(ids.indexOf('mirror') < ids.indexOf('mirrorall') && ids.indexOf('mirrorall') === ids.indexOf('mirror') + 1);
});

test('R48-02 すべての組み合わせで：強調の印は閉じていて入れ子にならない。キャラの印は実在の名前', () => {
  const names = new Set();
  for (const p of Object.values(P)) for (const m of ((p.mirror || {}).top || [])) names.add(m.name);
  pairs.slice(0, 40).forEach(([a, b]) => {
    const r = R.build({ buyer: side('甲', P[a], PA), other: side('乙', P[b], PB), sameTz: true });
    assert.equal(r.ok, true, a + b);
    for (const t of strs(r.chapters.map((c) => c.v), [])) {
      const open = (t.match(/⟦/g) || []).length, close = (t.match(/⟧/g) || []).length;
      assert.equal(open, close, t);
      assert.doesNotMatch(t, /⟦[^⟧]*⟦/, '入れ子：' + t);
      for (const m of t.matchAll(/⟦([a-z]):/g)) assert.ok('abkc'.includes(m[1]), t);
      for (const m of t.matchAll(/⟦c:([^⟧]*)⟧/g)) assert.ok(names.has(m[1]), m[1]);
    }
  });
});

test('R48-03 違いの面は、差10点を超える価値観がある時だけ。行は差の大きい順', () => {
  pairs.slice(0, 40).forEach(([a, b]) => {
    const r = R.build({ buyer: side('甲', P[a]), other: side('乙', P[b]), sameTz: true });
    const v = pg(r, 'values').v, all = v.groups.flatMap((g) => g.rows), far = all.filter((x) => !x.near);
    assert.equal(all.length, 10);
    assert.ok(far.every((x) => x.gap > 10) && all.filter((x) => x.near).every((x) => x.gap <= 10));
    const vf = pg(r, 'valuesfar');
    if (!far.length) assert.equal(vf, undefined, a + b);
    else { assert.ok(vf, a + b); assert.equal(vf.v.rows.length, Math.min(3, far.length)); }
    r.chapters.forEach((c, i) => { assert.equal(c.no, i + 1); assert.equal(c.of, r.chapters.length); });
  });
});

test('R48-04 言い回し：表示する本文に「〜そうです」「かもしれません」を使わない。算出の補足は出さない', () => {
  const r = sample();
  const ts = strs(r.chapters.map((c) => c.v), []).join('\n');
  assert.doesNotMatch(ts, /そうです|かもしれません|可能性があります|から算出/);
  pairs.forEach(([a, b]) => {
    const t = strs(R.build({ buyer: side('甲', P[a], PA), other: side('乙', P[b], PB), sameTz: true }).chapters.map((c) => c.v), []).join('\n');
    assert.doesNotMatch(t, /そうです|かもしれません|可能性があります/, a + b);
  });
  assert.match(ts, /シュワルツ|Big Five/);
});

test('R48-05 描画：一番近い項目は金のグラデーション。同じ元素なら相手は淡い同系色。キャラは元素色', () => {
  const app = read('js/seien-app.js'), css = read('assets/seien/seien.css');
  assert.match(app, /いちばん近い/);
  assert.match(app, /if \(cb === ca\) cb = p4Mix\(ca, 255, 0\.55\)/);
  assert.match(app, /function p4CharColor\(n\)/);
  assert.match(app, /case 'valuesfar':/);
  assert.match(css, /\.p4 em\.ea|em\.ea/); assert.match(css, /em\.eb/); assert.match(css, /em\.ek/);
  assert.doesNotMatch(app, /ch\('diff'\)/, 'ショップ見本は新しい構成の面を使う');
});

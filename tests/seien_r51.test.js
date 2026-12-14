'use strict';
// 第51回：関係マップ（主導性×熟考）、総括を2面に（まとめ＋一緒に遊ぶときのアドバイス）、
//   キャラの数値は載せない、同じ元素は同系統の別の色、役の言葉の強調
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const R = require('../js/seien-pair-report.js');
const store = require('../assets/seien/pair-demo.json');
const read = (f) => fs.readFileSync(f, 'utf8');
const P = store.people;
const side = (name, p, profile) => ({ name, rec: p, attrs: p.attrs, mirror: p.mirror, profile: profile || {} });
const pg = (r, id) => r.chapters.find((c) => c.id === id);
const keys = Object.keys(P);
const pairs = [];
keys.forEach((a) => keys.forEach((b) => { if (a !== b) pairs.push([a, b]); }));
const strs = (o, out) => { if (typeof o === 'string') out.push(o); else if (o && typeof o === 'object') Object.values(o).forEach((x) => strs(x, out)); return out; };
const prof = { likes: ['写真', '世界探索'], hours: '20:00–23:00' };
const sample = () => R.build({ buyer: side('灯', P.S7, prof), other: side('颯', P.S5, { likes: ['写真', '世界探索'], hours: '21:30–24:00' }), sameTz: true });

test('R51-01 並び：関係マップ → まとめ → アドバイスで終わる', () => {
  const ids = sample().chapters.map((c) => c.id);
  assert.deepEqual(ids.slice(-3), ['map', 'action', 'advice']);
});

test('R51-02 関係マップ：二人の位置・象限・距離（小中大）は二人の値から', () => {
  const v = pg(sample(), 'map').v;
  assert.deepEqual([v.a.x, v.a.y, v.b.x, v.b.y], [50, 38, 72, 76]);
  assert.equal(v.a.q, 'その場で一緒に動く');   // 第54回：主導性50は中間 assert.equal(v.b.q, '段取りして先導');
  assert.equal(v.dist, 44); assert.equal(v.gap, '大きめ'); assert.equal(v.distLabel, '行動の進め方の違い');
  pairs.forEach(([a, b]) => { const m = pg(R.build({ buyer: side('甲', P[a]), other: side('乙', P[b]), sameTz: true }), 'map'); assert.ok(m && ['小さめ', '中くらい', '大きめ'].includes(m.v.gap), a + b); });
});

test('R51-03 アドバイス：誘い方・準備・時間・話し方など4つ以上、最初の一回は3段階。連絡の導線はこの面に', () => {
  const v = pg(sample(), 'advice').v;
  assert.ok(v.items.length >= 4);
  ['invite', 'prep', 'play', 'talk'].forEach((k) => assert.ok(v.items.some((x) => x.k === k), k));
  assert.match(v.say, /^「/, '第57回：最初の一言の例');
  assert.equal(v.steps.length, 3);
  assert.ok(v.contact);
  assert.equal(pg(sample(), 'action').v.play, undefined);
  pairs.forEach(([a, b]) => { const r = R.build({ buyer: side('甲', P[a]), other: side('乙', P[b]), sameTz: true }); const x = pg(r, 'advice').v; assert.ok(x.items.length >= 4, a + b);
    strs(x, []).concat(strs(pg(r, 'map').v, [])).forEach((t) => assert.doesNotMatch(t, /しそうです|かもしれません|可能性があります/, t)); });
});

test('R51-04 キャラの数値は載せない（09・10 の文と描画）', () => {
  const r = sample();
  const t = strs(pg(r, 'mirror').v.meaning, []).concat(pg(r, 'mirror').v.read, pg(r, 'mirrorall').v.rule).join('');
  assert.doesNotMatch(t, /ポイントです|（%）/);
  const app = read('js/seien-app.js');
  assert.doesNotMatch(app, /'✦' \+ c\.v/);
  assert.doesNotMatch(app, /esc\(x\.name\) \+ '　' \+ x\.v/);
  assert.match(app, /P4_CHART = \[/);
});

test('R51-05 役の言葉は、その人の色の帯で強調（⟦p:⟧／⟦q:⟧）', () => {
  const v = pg(sample(), 'mesh').v;
  assert.match(v.lead, /⟦[pq]:「[^」]+」⟧/);
  const css = read('assets/seien/seien.css');
  assert.match(css, /\.p4 em\.er \{/);
});

test('R51-06 描画：総合％の強調、一番近い輪の金の塗り、03 の近い／離れたの帯、マップ', () => {
  const app = read('js/seien-app.js'), css = read('assets/seien/seien.css');
  assert.match(app, /class="meter"/); assert.match(app, /'f\)"\/>/);
  // 第52回：近い／離れたの帯は「差10点以内／超える」の二群の棒に置換
  assert.match(app, /差が10点以内/); assert.match(app, /case 'map'/); assert.match(app, /case 'advice'/);
  assert.match(css, /\.p4\.r52 \.r5-bar/);
});

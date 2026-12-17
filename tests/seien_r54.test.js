'use strict';
// 第54回：相性レポート最終調整（PDF の改ページ、最大差の表記、心理の解釈の言い過ぎ、VC、関係マップの名称、目標と距離感）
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
const sample = (pa, pb) => R.build({ buyer: side('灯', P.S7, pa || { likes: ['写真', '世界探索'], hours: '20:00–23:00' }), other: side('颯', P.S5, pb || { likes: ['写真', '世界探索'], hours: '21:30–24:00' }), sameTz: true });

test('R54-01 旅人像：「差が最も開く値」と書かない。5因子で最大の差は実際の最大と一致', () => {
  for (const [a, b] of pairs) {
    const r = R.build({ buyer: side('甲', P[a]), other: side('乙', P[b]), sameTz: true });
    const t = pg(r, 'travelers'); if (!t) continue;
    assert.doesNotMatch(t.v.portrait.data, /差が最も開く値/);
    const m = /5因子で差がいちばん大きいのは⟦k:(.+?)（差 (\d+)）⟧/.exec(t.v.portrait.data);
    const big = r.compare.rows.filter((x) => x.cat === 'personality');
    const max = Math.max(...big.map((x) => x.gap));
    assert.ok(m, a + b); assert.equal(+m[2], max, a + b);
  }
});

test('R54-02 解釈：価値観が同じ＝説明なしで伝わる、キャラが同じ＝遊び方まで共有、とは書かない', () => {
  for (const [a, b] of pairs) {
    const t = strs(R.build({ buyer: side('甲', P[a]), other: side('乙', P[b]), sameTz: true }).chapters, []).join('\n');
    assert.doesNotMatch(t, /説明なしで伝わ|言葉にしなくても共有/);
  }
});

test('R54-03 VC：通話の希望が未記載なら、外向性の差から VC を勧めない', () => {
  const adv = pg(sample(), 'advice').v.items.find((x) => x.k === 'talk');
  assert.match(adv.d, /^通話の希望はまだ確認できていません。最初はゲーム内チャットで交流し/);
  assert.doesNotMatch(adv.d, /ボイスチャットは短めから/);
});

test('R54-04 関係マップ：名称は「行動の進め方の違い」。主導性 41〜59 は中間の言葉', () => {
  const v = pg(sample(), 'map').v;
  assert.equal(v.distLabel, '行動の進め方の違い'); assert.match(v.distNote, /主導性と熟考の二つに絞って/);
  assert.equal(v.a.x, 50); assert.equal(v.a.q, 'その場で一緒に動く');
});

test('R54-05 目標と距離感：達成・役割持続・誠実性／自主・自律距離・歩調合わせ の値から。全ペアで壊れない', () => {
  const v = pg(sample(), 'commit').v;
  assert.deepEqual(v.blocks.map((b) => b.rows.map((x) => x.key)), [['AC', 'ROL', 'C'], ['SD', 'AUT', 'REL']]);
  assert.match(v.blocks[0].text, /颯さん.*目標を達成すること/);
  for (const [a, b] of pairs) { const c = pg(R.build({ buyer: side('甲', P[a]), other: side('乙', P[b]), sameTz: true }), 'commit'); assert.ok(c && c.v.blocks.length === 2 && c.v.blocks.every((k) => k.text), a + b); }
});

test('R54-06 PDF：表紙と章ごとに1ページ。章の途中で改ページしない。ページ番号', () => {
  const app = read('js/seien-app.js'), css = read('assets/seien/seien.css');
  assert.match(app, /\[rp\.querySelector\('\.s-cover'\)\]\.concat/);
  assert.match(app, /el\.style\.setProperty\('page', 'ph' \+ pt\)/);
  assert.match(app, /setAttribute\('data-pn'/);
  assert.match(css, /html\.p4-printing \.p4\.ser > \.s-cover, html\.p4-printing \.p4\.ser \.p4-pg \{ break-after: page; page-break-after: always; break-inside: avoid;/);
});

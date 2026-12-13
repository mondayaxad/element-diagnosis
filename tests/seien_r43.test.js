'use strict';
// 第43回：相性解析レポートのデザイン改修。紙面の型、部の始まり、表紙の一文、結論が先、今できること→条件付きの例文、同じ属性・長い名前
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const R = require('../js/seien-pair-report.js');
const FA = { E: 59, O: 44, C: 44, A: 59, N: 44, AGY: 50, REL: 67, ROL: 42, REF: 38, AUT: 54, SD: 50, ST: 33, HE: 58, AC: 42, PO: 33, SE: 58, CO: 50, TR: 42, BE: 75, UN: 67 };
const FB = { E: 42, O: 70, C: 78, A: 65, N: 64, AGY: 72, REL: 70, ROL: 68, REF: 76, AUT: 58, SD: 72, ST: 68, HE: 61, AC: 71, PO: 38, SE: 65, CO: 54, TR: 40, BE: 78, UN: 61 };
function rec(flat) { const sc = {}; for (const c of R.CATS) { sc[c.id] = {}; for (const k of c.axes) sc[c.id][k] = flat[k]; } return { source: 'diagnosis', diagnosisVersion: 'ETI-2.0', scoringVersion: 'ETI-SCORE-2.0.0', scores: sc, typeName: '追風者' }; }
const who = (name, flat, profile, mirror) => ({ name, rec: rec(flat), attrs: {}, mirror: mirror || null, profile: profile || {} });
const build = (a, b) => R.build({ buyer: a, other: b, sameTz: true });
const ch = (r, id) => r.chapters.find((c) => c.id === id);
const sample = () => build(who('灯', FA, { likes: ['写真', '世界探索'], playstyle: ['探索'], hours: '20:00–23:00' }), who('颯', FB, { likes: ['写真'], playstyle: ['探索', 'ストーリー'], lookingFor: ['マルチ仲間'], hours: '21:30–24:00', welcome: { multi: 'yes' } }));
const app = fs.readFileSync('js/seien-app.js', 'utf8'), css = fs.readFileSync('assets/seien/seien.css', 'utf8');

test('R43-01 紙面の型は4種類。部の始まりは相手を知る・二人を比べる・関わってみるの3か所', () => {
  const r = sample();
  assert.deepEqual([...new Set(r.chapters.map((c) => c.kind))].sort(), ['analysis', 'compare', 'cover', 'practice']);
  assert.equal(ch(r, 'cover').kind, 'cover'); assert.equal(ch(r, 'distance').kind, 'compare');
  assert.equal(ch(r, 'before').kind, 'practice'); assert.equal(ch(r, 'contact').kind, 'practice');
  assert.deepEqual(r.chapters.filter((c) => c.opens).map((c) => c.no), [3, 5, 11]);
  assert.deepEqual(ch(r, 'partner').figure.band, { name: '颯', element: '', type: '追風者' });
});

test('R43-02 表紙：総合の下に「ETI の診断傾向の近さ」。一文は近い軸と違う軸で変わる', () => {
  const a = ch(sample(), 'cover');
  assert.equal(a.figure.sub, 'ETI の診断傾向の近さ');
  const b = ch(build(who('甲', FA), who('乙', Object.assign({}, FA, { REL: 10, AGY: 95 }))), 'cover');
  assert.notEqual(a.blocks[0].text, b.blocks[0].text);
  assert.match(b.blocks[0].text, /^.+は近い。.+に違いがある。$/);
});

test('R43-03 相手を知る：棒は軸の順（値の順にしない）、注記は本人の傾向であること', () => {
  const p = ch(sample(), 'partner');
  const order = R.CATS[0].axes.concat(R.CATS[1].axes, R.CATS[2].axes);
  for (const g of p.figure.groups) { const ix = g.rows.map((x) => order.indexOf(x.key)); assert.deepEqual(ix, [...ix].sort((x, y) => x - y)); }
  assert.match(p.note, /颯さん自身の傾向です/);
});

test('R43-04 キャラクター：比べた人数と、推しとは別のものという注記', () => {
  const m = { top: [{ name: 'イファ', score: 75 }, { name: '行秋', score: 78 }] };
  const r = build(who('灯', FA, {}, m), who('颯', FB, {}, { top: [{ name: 'イファ', score: 83 }, { name: '楓原万葉', score: 82 }] }));
  const c = ch(r, 'mirror');
  if (c.figure.ok) assert.match(c.note, /上位候補を合わせた\d+人/);
  assert.match(JSON.stringify(c), /推し/);
});

test('R43-05 比較：ほかの軸は補足に（近い軸・差が出る軸）', () => {
  const d = ch(sample(), 'distance');
  assert.ok(Array.isArray(d.figure.more.near) && Array.isArray(d.figure.more.far));
  assert.ok(!d.figure.more.near.concat(d.figure.more.far).some((x) => ['歩調合わせ', '主導性', '熟考'].includes(x)));
});

test('R43-06 反応表は番号で対応、安全の行を区別。振り返りの外に三つの結果', () => {
  const r = sample();
  const rows = ch(r, 'response').figure.rows;
  assert.ok(rows.every((x, i) => x.no === i + 1));
  assert.equal(rows.filter((x) => x.safety).length, 1);
  assert.match(rows.find((x) => x.safety)[1], /ブロック|通報/);
  const o = ch(r, 'decision').blocks.find((b) => b.kind === 'outcomes');
  assert.deepEqual(o.items.map((x) => x.t), ['また誘う', '条件を変える', '今の距離を保つ']);
});

test('R43-07 同じ属性の二人：「AとA」を繰り返さない', () => {
  const at = { element: '氷', weapon: '法器', nation: 'スネージナヤ' };
  const r = R.build({ buyer: Object.assign(who('甲', FA), { attrs: at }), other: Object.assign(who('乙', FB), { attrs: at }), sameTz: true });
  const t = JSON.stringify(ch(r, 'elements').blocks);
  assert.doesNotMatch(t, /「([^」]+)」と「\1」/);
  assert.match(t, /同じ氷元素の二人/);
});

test('R43-08 削除した内容は戻さない（友達になるまでの時間・長い会話劇・夫婦研究の数値）', () => {
  const t = JSON.stringify(sample().chapters);
  assert.doesNotMatch(t, /200時間|50時間|90時間|半年ほど|86%|33%|ある夜のマルチ/);
});

test('R43-09 描画：部の帯・結論を先に・今できること/条件付きの例文・番号の反応表・長い名前', () => {
  assert.match(app, /p2-band/); assert.match(app, /c\.leadFirst/);
  assert.match(app, /b\.kind === 'section'/); assert.match(app, /b\.kind === 'quote'/); assert.match(app, /b\.kind === 'outcomes'/);
  assert.match(app, /p2-resp/); assert.match(app, /' long'/);
  assert.match(css, /第43回：相性解析レポート/);
  assert.match(css, /--nv: #0C1520/); assert.match(css, /--sv: #EAF0F3/);
  assert.match(css, /\.p2-page p \{ font-size: 16px;/);
});

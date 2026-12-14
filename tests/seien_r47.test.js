'use strict';
// 第47回：相性解析レポート通常版を診断シリーズと同じ判型・文字組み（323pt 幅・PDF 本文12.5pt）に作り直した。
//   各面の表示用の値（p.v）、テーマの選び方、入れ替え・空のプロフィール・長い名前・印刷の決まりを確かめる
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
const build = (a, pa, b, pb, x) => R.build(Object.assign({ buyer: side(a, P[pa.k], pa.p), other: side(b, P[pb.k], pb.p), sameTz: true }, x || {}));
const sample = () => build('灯', { k: 'S7', p: PA }, '颯', { k: 'S5', p: PB });
const pg = (r, id) => r.chapters.find((c) => c.id === id);

test('R47-01 版：レイアウト 2.0、算出版は変えない。12面すべてに表示用の値 v と英字の章名', () => {
  const r = sample();
  assert.equal(r.layout, 'PAIR-STD-12P-2.0');
  assert.equal(r.calcVersion, 'SEIEN-PAIR-0.2.0');
  assert.equal(r.chapters.length, 12);
  r.chapters.forEach((c) => { assert.ok(c.v, c.id); assert.match(c.v.en, /^[A-Z ]+$/, c.id); });
  assert.deepEqual(r.chapters.map((c) => c.v.en), ['PAIR REPORT', 'COMMON GROUND', 'PORTRAIT', 'TOGETHER', 'CHARACTER MATCH', 'ELEMENTS', 'IN GAME', 'SYNTHESIS', 'BIG FIVE', 'STYLE', 'VALUES', 'MIRROR']);
});

test('R47-02 P1・P2：要約二文、価値観は 7／10 項目が近い', () => {
  const r = sample();
  const v1 = pg(r, 'result').v;
  assert.equal(v1.summary.length, 2);
  assert.match(v1.summary.join(''), /身近な人に喜んでもらえること/);
  assert.match(v1.formula, /確率や好意は測っていません/);
  const v2 = pg(r, 'diff').v;
  assert.equal(v2.lead.n, 7); assert.equal(v2.lead.of, 10);
  assert.equal(v2.rows.length, 3);
});

test('R47-03 P4：テーマは差の大きい軸から選び、「共通」は差が小さい軸だけ', () => {
  const v = pg(sample(), 'feel').v;
  assert.equal(v.mode, 'theme');
  assert.equal(v.rows.length, 2);
  assert.ok(v.common, '灯×颯は楽しみ 58・61 で近い');
  assert.ok(Math.abs(v.common.a - v.common.b) < 8);
  // 澪×透：同調の差が大きいので「共通」に出さない
  const w = pg(build('澪', { k: 'S6', p: {} }, '透', { k: 'B', p: {} }), 'feel').v;
  if (w.common) assert.ok(Math.abs(w.common.a - w.common.b) < 8);
});

test('R47-04 P7：活動時間の重なりは 21:30〜23:00（夜の90分）', () => {
  const v = pg(sample(), 'together').v;
  assert.equal(v.time.from, '21:30'); assert.equal(v.time.to, '23:00'); assert.equal(v.time.minutes, 90);
  assert.match(v.head, /夜の90分/);
});

test('R47-05 P11・P12：価値観の近い項目数と、照合の順位の入れ替わり', () => {
  const r = sample();
  assert.match(pg(r, 'values').v.lead, /^7／10項目が近い$/);
  const m = pg(r, 'mirrorall').v;
  assert.equal(m.colA[0].name, '行秋'); assert.equal(m.colB[0].name, 'イファ');
});

test('R47-06 入れ替え：あなたと相手を入れ替えると P3 は相手（灯）の肖像になり、総合は同じ', () => {
  const a = sample(), b = build('颯', { k: 'S5', p: PB }, '灯', { k: 'S7', p: PA });
  assert.equal(pg(a, 'result').total, pg(b, 'result').total);
  assert.equal(pg(b, 'partner').v.name, '灯');
  assert.equal(pg(a, 'partner').v.name, '颯');
});

test('R47-07 空のプロフィール：時間・好きなものを推測で埋めない', () => {
  const r = build('甲', { k: 'S9', p: {} }, '乙', { k: 'S10', p: {} });
  const t = pg(r, 'together');
  assert.ok(!t || !t.v || !t.v.time, '活動時間がない時は重なりを作らない');
  assert.doesNotMatch(JSON.stringify(r.chapters), /SAMPLE_FILL|undefined|NaN/);
});

test('R47-08 描画：見出し・凡例・表紙・フッターは長い名前を短くし、本文は省略しない', () => {
  const app = read('js/seien-app.js');
  assert.match(app, /function p4Short\(/);
  assert.match(app, /星縁　' \+ esc\(p4Short\(L\.a\.name\)\)/);
  assert.match(app, /R\.layout === 'PAIR-STD-12P-2\.0'\) return p4Report/);
});

test('R47-09 印刷：幅 323pt、高さは 600／696／792pt から面ごとに選ぶ', () => {
  const css = read('assets/seien/seien.css');
  ['600', '696', '792'].forEach((h) => assert.match(css, new RegExp('@page p' + h + ' \\{ size: 323pt ' + h + 'pt')));
  assert.match(css, /html\.p4-printing \.p4 \{ --fs: 12\.5pt; --lh: 21pt; --fh: 20pt; --lhh: 29pt; --fn: 10\.5pt; --lhn: 16pt;/);
  assert.match(read('js/seien-app.js'), /window\.__p4Fit/);
});

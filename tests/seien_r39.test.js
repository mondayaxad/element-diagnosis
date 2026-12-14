'use strict';
// 第39回：相性解析レポート通常版（20軸・購入者の視点。第46回から本編8面＋詳細4面）。見本 v10 の数値を再現し、境界の場合を確かめる
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const R = require('../js/seien-pair-report.js');
const C = require('../js/seien-core.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const store = require('../assets/seien/pair-demo.json');
const read = (f) => fs.readFileSync(f, 'utf8');

// 見本 v10 の合成データ（Pair_Visual_fixture.json）
const FA = { E: 59, O: 44, C: 44, A: 59, N: 44, AGY: 50, REL: 67, ROL: 42, REF: 38, AUT: 54, SD: 50, ST: 33, HE: 58, AC: 42, PO: 33, SE: 58, CO: 50, TR: 42, BE: 75, UN: 67 };
const FB = { E: 42, O: 70, C: 78, A: 65, N: 64, AGY: 72, REL: 70, ROL: 68, REF: 76, AUT: 58, SD: 72, ST: 68, HE: 61, AC: 71, PO: 38, SE: 65, CO: 54, TR: 40, BE: 78, UN: 61 };
const MIRROR = [['行秋', 78, 66], ['白朮', 76, 71], ['イファ', 75, 83], ['楓原万葉', 72, 82], ['フリーナ', 70, 69], ['八重神子', 65, 77]];
function rec(flat, over) {
  const sc = {};
  for (const c of R.CATS) { sc[c.id] = {}; for (const k of c.axes) sc[c.id][k] = typeof flat === 'number' ? flat : flat[k]; }
  return Object.assign({ source: 'diagnosis', recordId: 'r', diagnosisVersion: R.SUPPORTED.diagnosisVersion[0], scoringVersion: R.SUPPORTED.scoringVersion[0], scores: sc }, over || {});
}
const mir = (i) => ({ version: 'ETI-MIRROR-2.1.0', top: MIRROR.map((m) => ({ name: m[0], match: m[i] })) });
const who = (name, flat, i, extra) => Object.assign({ name, rec: rec(flat), attrs: { element: i === 1 ? '水' : '風', weapon: i === 1 ? '長柄武器' : '弓', nation: i === 1 ? 'フォンテーヌ' : 'モンド' }, mirror: mir(i), profile: {} }, extra || {});
const build = (a, b, x) => R.build(Object.assign({ buyer: a, other: b, sameTz: true }, x || {}));
const text = (r) => JSON.stringify(r.chapters);

test('R39-01 見本の再現：灯×颯は 気質77・行動77・価値観84・総合79（丸めは表示のみ）。入れ替えても同じ', () => {
  const s = R.scores(rec(FA), rec(FB));
  assert.deepEqual(s.cats, { personality: 77, style: 77, values: 84 });
  assert.equal(s.total, 79);
  assert.ok(Math.abs(s.totalRaw - 79.14756234063795) < 1e-9);
  assert.ok(Math.abs(s.catsRaw.personality - 77.38584514070888) < 1e-9);
  assert.deepEqual(R.scores(rec(FB), rec(FA)).cats, s.cats);
  assert.deepEqual(R.WEIGHTS, { personality: 0.4, style: 0.3, values: 0.3 });
  assert.deepEqual(R.CATS.map((c) => c.axes.length), [5, 5, 10], '20軸（N を含む）');
});

test('R39-02 本編8面＋詳細4面（第46回）・印・評価の言葉。属性やプロフィールは点に加えない', () => {
  const pf = { profile: { likes: ['写真'], hours: '21:00–23:00' } };
  const r = build(who('灯', FA, 1, pf), who('颯', FB, 2, pf));
  assert.equal(r.ok, true); assert.equal(r.chapters.length, 17);
  assert.deepEqual(r.chapters.map((c) => c.no), [...Array(17).keys()].map((i) => i + 1));
  assert.equal(r.legend.a.mark, 'circle'); assert.equal(r.legend.b.mark, 'diamond');
  assert.equal(r.legend.a.line, 'solid'); assert.equal(r.legend.b.line, 'dashed');
  const t = text(r);
  assert.match(t, /ETIの診断傾向の近さ/);
  assert.match(t, /歩調は近い。違うのは、決めるタイミング。/);
  // 属性・プロフィールを変えても点は同じ
  const r2 = build(who('灯', FA, 1, { attrs: { element: '炎', weapon: '片手剣', nation: 'ナタ' }, profile: { likes: ['写真'] } }), who('颯', FB, 2, { profile: { likes: ['写真'] } }));
  assert.deepEqual(r2.scores, r.scores);
});

test('R39-03 購入者の入れ替え：凡例と文章が入れ替わる。数値は同じ', () => {
  const a = build(who('灯', FA, 1), who('颯', FB, 2)), b = build(who('颯', FB, 2), who('灯', FA, 1));
  assert.equal(a.scores.total, b.scores.total);
  assert.equal(a.legend.a.name, '灯'); assert.equal(b.legend.a.name, '颯');
  assert.notEqual(text(a), text(b));
  assert.match(text(b), /灯さん/);
});

test('R39-04 N だけ違う：気質だけが下がり、行動・価値観は100のまま', () => {
  const x = rec(50), y = rec(50); y.scores.personality.N = 90;
  const s = R.scores(x, y);
  assert.ok(s.cats.personality < 100); assert.equal(s.cats.style, 100); assert.equal(s.cats.values, 100);
});

test('R39-05 同じ値・同じ元素：100点。元素が同じでも凡例は印と線で区別できる', () => {
  const r = build(who('甲', 50, 1), who('乙', 50, 1, { attrs: { element: '水', weapon: '弓', nation: 'モンド' } }));
  assert.equal(r.scores.total, 100);
  assert.equal(r.legend.a.element, r.legend.b.element);
  assert.notEqual(r.legend.a.mark, r.legend.b.mark);
  // 同色のとき相手を白銀で描く（画面）
  assert.match(read('js/seien-app.js'), /#d9e1e7/);
});

test('R39-06 違いが最も大きい軸で、場面のカードと分かれ目が変わる', () => {
  // 第57回：分かれ目は「あなたにとっての相手」の面へ
  const a = build(who('甲', FA, 1), who('乙', FB, 2)).chapters.find((c) => c.id === 'foryou').v;
  const b = build(who('甲', Object.assign({}, FA, { AUT: 10, REF: 60 }), 1), who('乙', Object.assign({}, FB, { AUT: 95, REF: 62, C: 50, ROL: 45, AGY: 52 }), 2)).chapters.find((c) => c.id === 'foryou').v;
  assert.match(a.pivot, /途中で希望を言える余地/);
  assert.notEqual(a.pivot, b.pivot);
  assert.match(b.pivot, /相談したい範囲/);
});

test('R39-07 同じ購入者でも相手が違えば内容が変わる', () => {
  const other = Object.assign({}, FB, { REF: 30, AGY: 40, O: 30, C: 35 });
  assert.notEqual(text(build(who('灯', FA, 1), who('颯', FB, 2))), text(build(who('灯', FA, 1), who('楓', other, 2))));
});

test('R39-08 似ているキャラクター：共通なし・上位4人だけ・片方なしでも壊れない', () => {
  const none = R.mirrorCompare({ version: 'v', top: [{ name: 'X', match: 80 }] }, { version: 'v', top: [{ name: 'Y', match: 70 }] });
  assert.equal(none.ok, true); assert.equal(none.common, null);
  const top4 = R.mirrorCompare({ version: 'ETI-MIRROR-2.1.0', top: MIRROR.slice(0, 4).map((m) => ({ name: m[0], match: m[1] })) }, mir(2));
  assert.equal(top4.ok, true); assert.ok(top4.common);
  assert.equal(R.mirrorCompare(null, mir(2)).ok, false);
  const r = build(who('灯', FA, 1, { mirror: null, profile: { likes: ['写真'] } }), who('颯', FB, 2));
  assert.equal(r.ok, true); assert.equal(r.chapters.length, 17, '面は残し、案内に替える');
  assert.equal(r.chapters.find((c) => c.id === 'mirror').ok, false);
  // 共通候補＝低い側が最も高い人、差が最小の人は別に
  const m = R.mirrorCompare(mir(1), mir(2));
  assert.equal(m.topA, '行秋'); assert.equal(m.topB, 'イファ', '並び順でなく一致度で一番を選ぶ');
  assert.equal(m.common.name, 'イファ'); assert.equal(m.even.name, 'フリーナ');
});

test('R39-09 購入前の判定：未診断・軸の欠け・算出版の違いを説明する（0で埋めない）', () => {
  assert.equal(R.validate(null).error, 'missing');
  const noN = rec(FA); delete noN.scores.personality.N;
  assert.equal(R.validate(noN).error, 'missing_axis'); assert.equal(R.validate(noN).axis, 'N');
  assert.equal(R.scores(noN, rec(FB)).ok, false);
  assert.equal(R.comparable(rec(FA), rec(FB, { scoringVersion: 'X-9' })).ok, false);
  const v2 = rec(FB); v2.scoringVersion = 'ETI-SCORE-OTHER';
  const cmp = R.comparable(rec(FA), v2);
  assert.ok(['version_mismatch', 'old_version'].includes(cmp.error));
  assert.equal(R.validate(rec(FA, { source: 'self' })).error, 'self_selected');
  const app = read('js/seien-app.js');
  for (const k of ['self_incomplete', 'subject_incomplete', 'version_mismatch']) assert.match(app, new RegExp(k + ':'));
});

test('R39-10 空のプロフィール・DM未記載：例文を出さず、今できることだけ。空なら一緒に楽しめる面は関わり方に統合', () => {
  const r = build(who('灯', FA, 1, { profile: {} }), who('颯', FB, 2, { profile: {} }));
  const t = text(r);
  assert.equal(r.chapters.find((c) => c.id === 'together'), undefined);
  assert.equal(r.chapters.length, 16, '第48回：すべて本編。空なら一緒に楽しめる面を省く');
  const act = r.chapters.find((c) => c.id === 'action');
  assert.equal(act.contact.state, 'react'); assert.ok(act.noProfile);
  assert.doesNotMatch(t, /一緒に.{0,10}しませんか/);
  const r2 = build(who('灯', FA, 1, { profile: { likes: ['写真'], welcome: { multi: 'yes' } } }), who('颯', FB, 2, { profile: { likes: ['写真'], welcome: { multi: 'yes' } } }));
  assert.match(text(r2), /写真/);
});

test('R39-11 根拠のキー：本編の一文に付くキーは実在する軸', () => {
  const r = build(who('灯', FA, 1), who('颯', FB, 2));
  let n = 0;
  const keys = [];
  for (const c of r.chapters) { for (const x of c.lines || []) keys.push(...x.keys); if (c.discovery) keys.push(...c.discovery.keys); if (c.good) keys.push(...c.good.keys, ...c.strain.keys); if (c.v && c.v.blocks) c.v.blocks.forEach((bk) => (bk.rows || []).forEach((x) => keys.push(x.key))); }
  for (const k of keys) { n++; assert.ok(R.AXIS[k], k); }
  assert.ok(n >= 6, '根拠が付いている');
});

test('R39-12 購入：使う記録とプロフィールの範囲を購入時に固定。生回答・N・非公開を渡さない。二重に納品しない。他の人は読めない', () => {
  const mutual = (s, a, b) => { s.starTransfers.push({ from: a, to: b, at: 9001 }, { from: b, to: a, at: 9002 }); return s; };
  let s = C.ensureCommerce(C.initialState(demo, { sessionId: 't', profiles })); s.flags.pair_paid = true; s = mutual(s, 'B', 'S6');
  const q = C.pairQuote(s, store, 'B', 'S6');
  assert.equal(q.ok, true); assert.equal(q.chapters.length, 17);
  let r = C.pairStart(s, store, 'B', 'S6', 'o'); s = r.state;
  const p = r.purchase;
  assert.ok(p.facts && p.facts.other, 'プロフィールの範囲を保存');
  assert.doesNotMatch(JSON.stringify(p.facts), /"N"|answers|uid/i);
  s = C.pairConfirm(s, p.id, 'e', 1000).state;
  const again = C.pairStart(s, store, 'B', 'S6', 'o2');
  assert.equal(again.already, true);
  assert.equal(s.pairPurchases.filter((x) => x.buyer === 'B' && x.subject === 'S6' && x.status === 'paid').length, 1);
  const rd = C.pairRead(s, store, 'B', p.id);
  assert.equal(rd.ok, true); assert.equal(rd.v2, true); assert.ok([16, 17].includes(rd.report.chapters.length));
  assert.doesNotMatch(JSON.stringify(rd), /answers|rawAnswers/);
  assert.equal(C.pairRead(s, store, 'A', p.id).error, 'forbidden');
  // あとからプロフィールを変えても、購入時の範囲で読む
  s.people.S6.likes = ['新しく足した趣味'];
  assert.doesNotMatch(JSON.stringify(C.pairRead(s, store, 'B', p.id).report), /新しく足した趣味/);
});

test('R39-13 見本ページ・入口・印刷：12ページ・見本への導線・新しいフラグなし', () => {
  const app = read('js/seien-app.js'), css = read('assets/seien/seien.css');
  assert.match(app, /V\.pairsample = function/);
  assert.ok((app.match(/#\/pairsample/g) || []).length >= 2);
  assert.match(css, /@media print[\s\S]*\.p3-pg[\s\S]*break-after: page/);
  assert.match(read('scripts/build-public.js'), /js\/seien-pair-report\.js/);
  assert.match(read('lib/seien-page.mjs'), /seien-pair-report\.js/);
  assert.doesNotMatch(app, /pair_v2|pair_report_v2/, '別の承認やフラグを足さない');
});

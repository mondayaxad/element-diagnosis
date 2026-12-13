'use strict';
// 第40回：相性解析レポート完成版。第42回で14章・4部に再構成（合図→反応、ある夜→補い合い、結論→合いそう？、距離の章は外す）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const R = require('../js/seien-pair-report.js');
const C = require('../js/seien-core.js');
const FA = { E: 59, O: 44, C: 44, A: 59, N: 44, AGY: 50, REL: 67, ROL: 42, REF: 38, AUT: 54, SD: 50, ST: 33, HE: 58, AC: 42, PO: 33, SE: 58, CO: 50, TR: 42, BE: 75, UN: 67 };
const FB = { E: 42, O: 70, C: 78, A: 65, N: 64, AGY: 72, REL: 70, ROL: 68, REF: 76, AUT: 58, SD: 72, ST: 68, HE: 61, AC: 71, PO: 38, SE: 65, CO: 54, TR: 40, BE: 78, UN: 61 };
function rec(flat) { const sc = {}; for (const c of R.CATS) { sc[c.id] = {}; for (const k of c.axes) sc[c.id][k] = typeof flat === 'number' ? flat : flat[k]; } return { source: 'diagnosis', diagnosisVersion: 'ETI-2.0', scoringVersion: 'ETI-SCORE-2.0.0', scores: sc, typeName: '追風者' }; }
const who = (name, flat, profile) => ({ name, rec: rec(flat), attrs: {}, mirror: null, profile: profile || {} });
const build = (a, b) => R.build({ buyer: a, other: b, sameTz: true });
const ORDER = ['cover', 'portrait', 'partner', 'mirror', 'bigfive', 'style', 'values', 'distance', 'complement', 'elements', 'before', 'contact', 'response', 'decision'];

test('R40-01 14章を4部で並べる（結果・相手を知る・比べる・関わる）', () => {
  const r = build(who('灯', FA), who('颯', FB));
  assert.deepEqual(r.chapters.map((c) => c.id), ORDER);
  assert.deepEqual([...new Set(r.chapters.map((c) => c.part))].length, 4);
  assert.equal(r.chapters.find((c) => c.id === 'partner').part, r.chapters.find((c) => c.id === 'mirror').part);
  assert.equal(C.PAIR_CHAPTERS_V2.length, 14);
});

test('R40-02 二人の核：最初に伝えたい二つ（第43回：共通の価値観と、いちばん大きい違い）', () => {
  const p = build(who('灯', FA), who('颯', FB)).chapters.find((c) => c.id === 'portrait');
  const f = p.blocks.find((b) => b.kind === 'facts');
  assert.equal(f.title, '最初に伝えたい二つ'); assert.equal(f.items.length, 2);
  assert.match(f.items[0].text, /二人とも「身近な人を喜ばせること」/);
  assert.match(f.items[1].text, /熟考/);
  assert.match(p.note, /伝統/, '差が最小の軸は補足に回す');
});

test('R40-03 他己理解：相手の値だけで書く（購入者を入れ替えても、同じ相手なら山・谷は同じ）', () => {
  const x = build(who('灯', FA), who('颯', FB)).chapters.find((c) => c.id === 'partner');
  const y = build(who('澪', Object.assign({}, FA, { E: 10, REF: 90 })), who('颯', FB)).chapters.find((c) => c.id === 'partner');
  const rows = (c) => c.figure.groups.flatMap((g) => g.rows.map((r) => r.key + r.v));
  assert.deepEqual(rows(x), rows(y));
  assert.deepEqual(x.blocks.find((b) => b.kind === 'traits').good, y.blocks.find((b) => b.kind === 'traits').good);
  const t = x.blocks.find((b) => b.kind === 'traits');
  assert.ok(t.good.length >= 2 && t.bad.length >= 1);
  for (const g of t.good.concat(t.bad)) assert.ok(R.AXIS[Object.keys(R.AXIS).find((k) => R.AXIS[k].ja === g.by)], '根拠の軸名を付ける');
});

test('R40-04 反応の章：合図は「見えた行動」で読む。夫婦研究の数値は本文に出さない', () => {
  const r = build(who('甲', FA), who('乙', FB));
  const t = JSON.stringify(r.chapters);
  assert.doesNotMatch(t, /86%|33%|Gottman|本気の合図/);
  assert.match(r.chapters.find((c) => c.id === 'response').blocks[0].text, /希望を聞き返す・別日を提案する/);
});

test('R40-05 行き先を決める場面：熟考の差で図が変わる（差が小さければ二人で一つ）', () => {
  const s = build(who('甲', FA), who('乙', FB)).chapters.find((c) => c.id === 'complement');
  assert.equal(s.figure.type, 'decide'); assert.equal(s.figure.near, false);
  assert.equal(s.figure.plan, '目的だけ先に決め、寄り道は当日選ぶ');
  const same = build(who('甲', 50), who('乙', 50)).chapters.find((c) => c.id === 'complement');
  assert.equal(same.figure.near, true); assert.equal(same.figure.a.who, 'both');
});

test('R40-06 友達になるまでの時間（期限・攻略目安に見える章）は載せない', () => {
  const r = build(who('甲', FA, { hours: '21:00-23:00' }), who('乙', FB, { hours: '21:30-24:00' }));
  assert.ok(!r.chapters.some((c) => c.id === 'roadmap' || c.id === 'scene' || c.id === 'bids' || c.id === 'fit'));
  assert.doesNotMatch(JSON.stringify(r.chapters), /半年ほど|Hall, 2018|200時間/);
});

test('R40-07 根拠の数値：本文の下に「軸 あなた・相手」を出す（実在する軸だけ）', () => {
  const r = build(who('灯', FA), who('颯', FB));
  let n = 0;
  for (const c of r.chapters) for (const b of c.blocks) for (const x of b.refs || []) { n++; assert.ok(R.AXIS[x.key]); assert.equal(typeof x.a, 'number'); }
  assert.ok(n >= 20);
  const app = fs.readFileSync('js/seien-app.js', 'utf8');
  assert.match(app, /p2-ref/);
  assert.match(app, /P2_NOREF = \['cover', 'portrait', 'partner'/, '図に値がある章・他己理解の章では根拠の数値を重ねない');
});

test('R40-08 PDF：B5 縦・1章1ページ。長い章は切らずに次のページへ', () => {
  const css = fs.readFileSync('assets/seien/seien.css', 'utf8');
  assert.match(css, /@page \{ size: 182mm 257mm/);
  assert.match(css, /min-height: 256mm/);
  assert.doesNotMatch(css.slice(css.indexOf('@media print')), /\.p2-page \{[^}]*overflow: hidden/);
});

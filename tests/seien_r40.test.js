'use strict';
// 第40回：相性解析レポート完成版（18章・4部）。他己理解・合図・補い合い・ある夜・距離の章と、根拠の数値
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
const ORDER = ['cover', 'portrait', 'partner', 'bids', 'mirror', 'bigfive', 'style', 'values', 'distance', 'complement', 'scene', 'elements', 'fit', 'before', 'contact', 'roadmap', 'response', 'decision'];

test('R40-01 18章を4部で並べる（輪郭・相手を知る・重ねる・誘う）', () => {
  const r = build(who('灯', FA), who('颯', FB));
  assert.deepEqual(r.chapters.map((c) => c.id), ORDER);
  assert.deepEqual([...new Set(r.chapters.map((c) => c.part))].length, 4);
  assert.equal(r.chapters.find((c) => c.id === 'partner').part, r.chapters.find((c) => c.id === 'bids').part);
  assert.equal(C.PAIR_CHAPTERS_V2.length, 18);
});

test('R40-02 二人の核：三つの事実・一つの緊張・問い（数値は表示と同じ）', () => {
  const p = build(who('灯', FA), who('颯', FB)).chapters.find((c) => c.id === 'portrait');
  const f = p.blocks.find((b) => b.kind === 'facts');
  assert.equal(f.items.length, 3);
  assert.match(f.items[0].text, /総合は79/);
  assert.match(f.items[2].text, /熟考/);
  assert.ok(p.blocks.some((b) => b.title === '一つの緊張'));
});

test('R40-03 他己理解：相手の値だけで書く（購入者を入れ替えても、同じ相手なら山・谷は同じ）', () => {
  const x = build(who('灯', FA), who('颯', FB)).chapters.find((c) => c.id === 'partner');
  const y = build(who('澪', Object.assign({}, FA, { E: 10, REF: 90 })), who('颯', FB)).chapters.find((c) => c.id === 'partner');
  assert.deepEqual(x.figure.rows.map((r) => r.key + r.v), y.figure.rows.map((r) => r.key + r.v));
  assert.deepEqual(x.blocks.find((b) => b.kind === 'traits').good, y.blocks.find((b) => b.kind === 'traits').good);
  const t = x.blocks.find((b) => b.kind === 'traits');
  assert.ok(t.good.length >= 2 && t.bad.length >= 1);
  for (const g of t.good.concat(t.bad)) assert.match(g.by, /\d+$/, '根拠の値を付ける');
});

test('R40-04 合図：外向性で出し方が変わり、研究の出典と限界を書く', () => {
  const hi = build(who('甲', FA), who('乙', Object.assign({}, FB, { E: 80 }))).chapters.find((c) => c.id === 'bids');
  const lo = build(who('甲', FA), who('乙', Object.assign({}, FB, { E: 20 }))).chapters.find((c) => c.id === 'bids');
  assert.notEqual(hi.figure.cols[0].items[0].t, lo.figure.cols[0].items[0].t);
  assert.match(hi.note, /Gottman/); assert.match(hi.note, /そのまま当てはまるとは限りません/);
});

test('R40-05 ある夜：7場面。差が小さい場面は二人で一つ、差が最大の場面を注意に選ぶ', () => {
  const s = build(who('甲', FA), who('乙', FB)).chapters.find((c) => c.id === 'scene');
  assert.equal(s.figure.steps.length, 7);
  const same = build(who('甲', 50), who('乙', 50)).chapters.find((c) => c.id === 'scene');
  assert.ok(same.figure.steps.every((st) => st.lines.length === 1 && st.lines[0].who === 'both'));
  assert.match(s.blocks[1].title, /行き先を決める/, '熟考の差（38）が最大');
  assert.match(s.blocks[0].text, /観察候補/);
});

test('R40-06 距離：Hall(2018) の目安（50・90・200時間）。時間帯が重なれば週の例を出す', () => {
  const r = build(who('甲', FA, { hours: '21:00-23:00' }), who('乙', FB, { hours: '21:30-24:00' })).chapters.find((c) => c.id === 'roadmap');
  assert.deepEqual(r.figure.stages.map((s) => s.hours), ['はじめ', '約50時間', '約90時間', '200時間〜']);
  assert.match(r.figure.stages[1].text, /21:30〜23:00/);
  assert.match(r.note, /Hall, 2018/);
  const none = build(who('甲', FA), who('乙', FB)).chapters.find((c) => c.id === 'roadmap');
  assert.doesNotMatch(none.figure.stages[1].text, /週2回/);
});

test('R40-07 根拠の数値：本文の下に「軸 あなた・相手」を出す（実在する軸だけ）', () => {
  const r = build(who('灯', FA), who('颯', FB));
  let n = 0;
  for (const c of r.chapters) for (const b of c.blocks) for (const x of b.refs || []) { n++; assert.ok(R.AXIS[x.key]); assert.equal(typeof x.a, 'number'); }
  assert.ok(n >= 20);
  const app = fs.readFileSync('js/seien-app.js', 'utf8');
  assert.match(app, /p2-ref/);
  assert.match(app, /cid === 'partner'/, '他己理解の章では比較の数値を出さない');
});

test('R40-08 PDF：B5 縦・1章1ページ。長い章は切らずに次のページへ', () => {
  const css = fs.readFileSync('assets/seien/seien.css', 'utf8');
  assert.match(css, /@page \{ size: 182mm 257mm/);
  assert.match(css, /min-height: 256mm/);
  assert.doesNotMatch(css.slice(css.indexOf('@media print')), /\.p2-page \{[^}]*overflow: hidden/);
});

'use strict';
// 第44回：相性解析レポートの書体（明朝・細い数字・IM Fell English）、章の色、根拠の図（読みどころカード・まとめ）、文字量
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

const len = (c) => c.blocks.map((b) => (b.text || '') + (b.items || []).map((x) => x.text || x.x || '').join('')).join('').length;

test('R44-01 気質・行動・価値観：読みどころは「近い・違う」の二枚。本文は一文、根拠の値つき', () => {
  const r = sample();
  for (const id of ['bigfive', 'style', 'values']) {
    const ins = ch(r, id).blocks.filter((b) => b.kind === 'insight');
    assert.deepEqual(ins.map((b) => b.tag), ['近いところ', '違うところ'], id);
    for (const b of ins) { assert.equal((b.text.match(/。/g) || []).length, 1, id + ' 一文'); assert.ok(b.refs.length >= 1, id + ' 根拠'); }
  }
});

test('R44-02 文字量：相手・キャラクター・反応のページを減らす', () => {
  const r = sample(), m = (top) => ({ version: 'v1', top });
  const rm = build(who('灯', FA, {}, m([{ name: 'イファ', match: 75 }, { name: 'フリーナ', match: 70 }, { name: '行秋', match: 78 }])), who('颯', FB, {}, m([{ name: 'イファ', match: 83 }, { name: 'フリーナ', match: 69 }])));
  assert.ok(len(ch(rm, 'mirror')) < 200, 'mirror ' + len(ch(rm, 'mirror')));
  assert.ok(!ch(r, 'response').blocks.some((b) => b.kind === 'p'));
  assert.equal((ch(r, 'partner').blocks[0].text.match(/。/g) || []).length, 1);
  assert.match(JSON.stringify(ch(rm, 'mirror').blocks), /イファは、双方との一致度が高い人/);
});

test('R44-03 読後のまとめ：二人とも大切に・近い・違うを数値で（表紙の一文と同じ軸）', () => {
  const r = sample(), c = ch(r, 'decision').blocks.find((b) => b.kind === 'closing');
  assert.deepEqual(c.items.map((x) => x.label), ['二人とも大切に', '近いところ', '違うところ']);
  assert.deepEqual(c.items.map((x) => x.key), ['BE', 'REL', 'REF']);
  assert.ok(c.items.every((x) => typeof x.a === 'number' && typeof x.b === 'number'));
  assert.match(ch(r, 'cover').blocks[0].text, /歩調.*動き出すタイミング/);
});

test('R44-04 書体と色：診断レポートと同じ明朝・細い数字・IM Fell English。章ごとの色', () => {
  assert.match(css, /第44回：相性解析レポート/);
  assert.match(css, /--f-serif: 'Hiragino Mincho ProN', 'Yu Mincho', 'YuMincho', 'Noto Serif JP'/);
  assert.match(css, /--f-num: 'Hiragino Sans'/); assert.match(css, /--f-en: 'IM Fell English'/);
  for (const t of ['el', 'st', 'va', 'mi', 'nt']) assert.match(css, new RegExp('\\.p2-t-' + t + ' \\{'));
  assert.match(app, /P2_THEME = \{ cover: 'el'/);
  const html = fs.readFileSync('seien.html', 'utf8');
  assert.match(html, /Noto\+Serif\+JP:wght@400;500;600;700/); assert.match(html, /IM\+Fell\+English/);
});

test('R44-05 描画：グラデーション（レーダー・二点比較・輪・棒）、「」の言葉に色、章番号', () => {
  assert.match(app, /radialGradient id="' \+ gid/); assert.match(app, /linearGradient id="' \+ id \+ '" gradientUnits="userSpaceOnUse"/);
  assert.match(app, /function p2Mini\(r\)/); assert.match(app, /function p2Hl\(s\)/);
  assert.match(app, /class="p2-no"/); assert.match(app, /p2-insg/); assert.match(app, /p2-close/);
  assert.match(app, /background:linear-gradient\(90deg, color-mix/);
});

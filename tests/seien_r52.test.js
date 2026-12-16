'use strict';
// 第52回：相性解析レポートを、元素診断・邪眼診断の解析レポートと同じ部品で組み直す
//   （節パネル・輪グラフ・二人の棒・◆強み／ズレやすいところ・16:9 の挿絵）。
//   色は二人の元素色が主。黄色の丸印・章ごとの一色縛りは使わない。図の文字と図形が重ならない。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const read = (f) => fs.readFileSync(f, 'utf8');
const app = read('js/seien-app.js'), css = read('assets/seien/seien.css');

test('R52-01 解析レポートと同じ部品（輪・二人の棒・◆リスト・挿絵）', () => {
  for (const f of ['p5Ring', 'p5Twin', 'p5Sw', 'p5Img', 'p5Radar', 'p5Ov', 'p5Resonance', 'p5Constellation']) assert.match(app, new RegExp('function ' + f + '\\('));
  assert.match(app, /class="p4 ser r52"/);
  assert.match(css, /\.p4\.r52 \.r5-ring/); assert.match(css, /\.p4\.r52 \.r5-bar/);
});

test('R52-02 色：解析レポートの元素パレット、同じ元素は別の色に寄せる', () => {
  assert.match(app, /P5_PAL = \{/); assert.match(app, /P5_ALT = \{/);
  assert.match(app, /function p5Pal\(/);
  assert.ok(app.includes("炎: { p: '#c84a20'"));
});

test('R52-03 古い部品の名前とぶつからない（tg・sc・rl は使わない）', () => {
  const body = app.slice(app.indexOf('function p4Body('), app.indexOf('// 印刷：PDF 幅 323pt'));
  assert.ok(body.length > 1000);
  assert.doesNotMatch(body, /class="(tg|sc|rl|tp)[ "]/);
  assert.match(css, /\.p4\.r52 \.r5t, \.p4\.r52 \.r5g, \.p4\.r52 \.r5tp \{ border-width: 0/);
});

test('R52-04 関係マップ：名前は相手と反対側、近いときは上下に分ける', () => {
  assert.match(app, /var lab = function \(w, x, y, ox, oy\)/);
  assert.match(app, /lab\('a', ax1, ay1, bx1, by1\) \+ lab\('b', bx1, by1, ax1, ay1\)/);
});

test('R52-05 キャラクターの数値は載せない（順位だけ）', () => {
  const m = app.slice(app.indexOf("case 'mirrorall'"), app.indexOf("case 'attrs'"));
  assert.ok(m.length > 100); assert.doesNotMatch(m, /%/);
});

// 第52回 追補：7元素どうしの文字色の見分け、数値の左右の見分け（●あなた／◆相手）
function loadPick() {
  const s = app.slice(app.indexOf('  function p5Rgb'), app.indexOf('  function p5Dist')) + app.slice(app.indexOf('  // 文字色の候補'), app.indexOf('  function p5Pal(L)'));
  return new Function(s + '; return { p5PickPair, p5DE };')();
}
test('R52-06 49通りの組み合わせすべてで二人の文字色の色差 ΔE が35以上', () => {
  const { p5PickPair } = loadPick(); const E = ['炎', '水', '氷', '雷', '風', '岩', '草'];
  for (const a of E) for (const b of E) { const k = p5PickPair(a, b); assert.ok(k.d >= 35, a + b + ' ' + k.d.toFixed(1)); if (a === b) assert.notEqual(k.a, k.b); }
});
test('R52-07 水と風は元の色のままでは近いので、別の候補で離す', () => {
  const { p5PickPair, p5DE } = loadPick();
  assert.ok(p5DE('#8fd0ec', '#8fd8b0') < 40);
  const k = p5PickPair('水', '風'); assert.ok(k.d >= 60, String(k.d));
});
test('R52-08 数値に本人の印（●／◆）と色：本文・棒・凡例・多角形', () => {
  assert.match(app, /function p5MarkNums\(html, L\)/);
  assert.match(app, /p5MarkNums\((?:R\.chapters|shown)\.map\(pg\)\.join\(''\), L\)/);
  assert.match(css, /\.p4\.r52 \.r5n\.a::before \{ content: '●'; \}/);
  assert.match(css, /\.p4\.r52 \.r5-bar \.tw\.b \.nm::before \{ content: '◆'; \}/);
  assert.doesNotMatch(css, /\.p4\.r52 \.r5-radar[^}]*stroke-dasharray/); // 点線は使わない（第49回）
  assert.match(app, /<rect class="pd b"/);
});

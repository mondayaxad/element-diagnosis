// 星縁（仮）第29回：テーマは夜紺・白銀・元素カラーの3つ。配色は一か所（C.PALETTES）で管理し、全9配色で読みやすさを確かめる
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const C = require('../js/seien-core.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const fresh = () => C.initialState(demo, { sessionId: 't', profiles });
const read = (f) => fs.readFileSync(f, 'utf8');
const EL = ['anemo', 'geo', 'electro', 'dendro', 'hydro', 'pyro', 'cryo'];

test('R29-01 テーマは3つ。見た目で選べるのはテーマと表紙だけ（書体・見出し・枠・配置は固定）', () => {
  assert.deepEqual(Object.keys(C.DESIGN_OPTIONS.theme), ['night', 'silver', 'element']);
  assert.equal(C.DEFAULT_DESIGN.theme, 'night');
  assert.deepEqual(C.DESIGN_EDIT_KEYS, ['theme', 'cover']);
  const app = read('js/seien-app.js');
  const ds = app.slice(app.indexOf('function designSheet'), app.indexOf('function editMenuSheet'));
  for (const w of ["row('font'", '見出しの雰囲気', '文字の配置', "row('frame'", "row('align'", "row('heading'"]) assert.ok(!ds.includes(w), w);
  assert.match(ds, /このテーマを適用/); assert.match(ds, /適用せずに閉じる/); assert.match(ds, /thm-row/);
});

test('R29-02 以前のテーマは読み込み時に白銀へ置き換え、元の値は残す。書体などの保存値も消さない', () => {
  for (const old of ['pastel', 'dream', 'journey']) {
    const d = C.cleanDesign({ theme: old, font: 'gothic', align: 'left', frame: 'none', heading: 'en' });
    assert.equal(d.theme, 'silver'); assert.equal(d.legacyTheme, old);
    assert.equal(d.font, 'gothic'); assert.equal(d.align, 'left'); assert.equal(d.frame, 'none'); assert.equal(d.heading, 'en');
  }
  assert.equal(C.cleanDesign({ theme: 'night' }).legacyTheme, undefined);
});

test('R29-03 全9配色：本文・補足 4.5:1 以上、アイコン・元素色 3:1 以上（背景と面のすべてに対して）', () => {
  const keys = Object.keys(C.PALETTES);
  assert.deepEqual(keys.sort(), ['night', 'silver'].concat(EL.map((k) => 'element-' + k)).sort());
  for (const k of keys) {
    const P = C.PALETTES[k], bgs = [P.bg, P.bg2, P.surface, P.surface2];
    const min = (c) => Math.min(...bgs.map((b) => C.contrast(c, b)));
    assert.ok(min(P.text) >= 7, k + ' text'); assert.ok(min(P.sub) >= 4.5, k + ' sub'); assert.ok(min(P.faint) >= 4.5, k + ' faint');
    for (const x of ['icon', 'silver', 'ok', 'heart', 'gold']) assert.ok(min(P[x]) >= 3, k + ' ' + x);
    assert.ok(C.contrast(P.on, P.silver) >= 4.5, k + ' button');
    assert.equal(!!P.light, k === 'silver');
  }
});

test('R29-04 明るい配色では元素の色を濃い方に置き換える（暗い配色用の淡い色を使わない）', () => {
  for (const k of EL) {
    const c = C.accentFor(C.ELEMENT_THEME[k].dark, k, true);
    assert.equal(c, C.ELEMENT_THEME[k].light);
    assert.ok(C.contrast(c, C.PALETTES.silver.bg) >= 3 && C.contrast(c, '#ffffff') >= 3, k);
    assert.equal(C.accentFor(C.ELEMENT_THEME[k].dark, k, false), C.ELEMENT_THEME[k].dark);
  }
  assert.ok(C.contrast(C.accentFor('#a8d6e8', '', true), '#ffffff') >= 3, '自由な色も濃くする');
});

test('R29-05 元素カラーは旅人カードのテーマ元素に連動。診断の元素・好きな元素とは別', () => {
  let s = fresh();
  const p = s.people.B;
  p.design.theme = 'element'; p.cardElement = 'pyro'; p.element = '氷'; p.elementKey = 'cryo';
  const t = C.pageTheme(p);
  assert.equal(t.key, 'element-pyro'); assert.equal(t.elementName, '炎');
  assert.equal(C.cardToProfile({ accent: 'electro', favorites: ['水'] }).cardElement, 'electro');
  assert.equal(C.pageTheme(p, 'silver').key, 'silver');
  const pub = C.publicProfile(s, 'B', 'A'); assert.equal(pub.cardElement, 'pyro');
});

test('R29-06 はじめ方は項目の並びだけを変え、テーマは変えない', () => {
  let s = fresh();
  s = C.setDesign(s, 'B', 'B', { theme: 'element' }).state;
  for (const k of Object.keys(C.STARTERS)) { s = C.applyStarter(s, 'B', 'B', k).state; assert.equal(s.people.B.design.theme, 'element', k); }
});

test('R29-07 固定色を画面ごとに持たない：旧テーマの CSS がなく、配色は変数で渡す', () => {
  const css = read('assets/seien/seien.css'), app = read('js/seien-app.js');
  assert.ok(!/th-(pastel|dream|journey)/.test(css)); assert.ok(!/#9fd3d0|#9fc4ff|#c9cfdc/.test(css));
  assert.ok(!/color: #0[cd]141b/.test(css), 'ボタン文字は --on');
  for (const v of ['--on', '--panel', '--ok', '--heart', '--tint']) assert.ok(css.includes('var(' + v), v);
  assert.match(app, /PAL_VARS = \['bg', 'bg2', 'surface'/); assert.match(app, /applyPageTheme\(owner\)/);
  for (const g of ['基本情報', '見た目', '交流', '原神・価値観', '公開設定'])   // v6.3：項目の分類名（旧：私との付き合い方・趣味・価値観）
  assert.ok(app.includes("'" + g + "'") || app.includes('>' + g + '<') || app.includes(g), g);
});

test('R29-08 見本の3人は夜紺・元素カラー・白銀で、見た目がはっきり違う', () => {
  const s = fresh();
  assert.deepEqual(['S6', 'S9', 'S10'].map((id) => C.publicProfile(s, id, null).design.theme), ['night', 'element', 'silver']);
});

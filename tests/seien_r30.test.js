'use strict';
// 第30回：アセットの版付け・戦闘スタイルの新アイコンと配色・カード作成の1ページ化・カードから星縁への引き継ぎ
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const C = require('../js/seien-core.js');
const T = require('../js/traveler-card.js');
const read = (f) => fs.readFileSync(f, 'utf8');

test('R30-01 配信 HTML の /assets の CSS・JS には内容から作った版が付く（古いキャッシュで崩れない）', () => {
  const src = read('scripts/build-public.js');
  assert.match(src, /function stampAssetVersions/);
  if (fs.existsSync('dist/seien.html')) assert.match(read('dist/seien.html'), /\/assets\/seien\/seien\.css\?v=[0-9a-f]{10}/);
});

test('R30-02 戦闘スタイル10種は新しい形のアイコン（白の透過マスク）と、夜用・白銀用の2色を持つ', () => {
  assert.equal(C.BATTLE_STYLES.length, 10);
  const pub = read('scripts/build-public.js');
  for (const b of C.BATTLE_STYLES) {
    assert.ok(fs.existsSync(`assets/seien/battle/${b.id}.png`), b.id);
    assert.ok(pub.includes(`'assets/seien/battle/${b.id}.png'`), b.id + ' 公開リスト');
    assert.match(b.dark, /^#[0-9A-F]{6}$/i); assert.match(b.light, /^#[0-9A-F]{6}$/i); assert.ok(b.colorName);
    assert.ok(C.contrast(b.light, C.PALETTES.silver.surface) >= 3, b.id + ' 白銀で 3:1');
    assert.ok(C.contrast(b.dark, C.PALETTES.night.surface) >= 3, b.id + ' 夜紺で 3:1');
  }
  const app = read('js/seien-app.js');
  assert.match(app, /UI\.pageLight \? b\.light : b\.dark/);
  assert.doesNotMatch(app, /BATTLE_ART\s*=/);
});

test('R30-03 カードの戦闘スタイルは星縁と同じ10種・上限（第35回で3つ。保存済みの4つは残す）', () => {
  assert.deepEqual(T.BATTLE_IDS, C.BATTLE_STYLES.map((b) => b.id));
  assert.equal(T.BATTLE_MAX, C.BATTLE_MAX); assert.equal(C.BATTLE_MAX, 3); assert.equal(T.BATTLE_KEEP, C.BATTLE_KEEP);
  assert.deepEqual(T.normalizeState({ battle: ['combo', 'x', 'burst', 'combo'] }).battle, ['combo', 'burst']);   // 第35回：選んだ順を保つ・重複なし
});

test('R30-04 カードの冒険ランク・戦闘スタイル・年代・性別は星縁へ引き継ぐ。年代・性別はページでは非公開のまま', () => {
  const p = C.cardToProfile({ name: '澪', ar: '58', battle: ['combo', 'burst'], age: { mode: 'decade', decade: '20' }, gender: 'female' });
  assert.equal(p.ar, '58'); assert.deepEqual(p.battle, ['combo', 'burst']); assert.equal(p.age, '20代'); assert.equal(p.gender, '女性');
  assert.equal(C.cardToProfile({ name: 'a', age: { mode: 'exact', value: '17' } }).age, '10代');
  assert.deepEqual(C.cardToProfile({ name: 'a', age: { mode: 'hidden', decade: '30' }, gender: 'hidden' }), { name: 'a' });
});

test('R30-05 カード作成：スマホは下に固定ボタン、PC は入力が左。完成の後に「星縁でページを作る」', () => {
  const html = read('traveler.html');
  assert.match(html, /\.studio > \.panel \{ order: -1; \}/);
  assert.match(html, /\.dock \{ display: block; position: fixed;/);
  assert.match(html, /id="seienLink" href="\/seien#\/setup"/);
});

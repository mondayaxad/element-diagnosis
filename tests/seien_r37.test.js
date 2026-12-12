'use strict';
// 第37回：新規は任意項目が空・戦闘スタイルは好きな元素の直後・旅の記憶は代表写真1枚・タグの高さ揃え・相性解析は旅の仲間から
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const C = require('../js/seien-core.js');
const T = require('../js/traveler-card.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const store = require('../assets/seien/pair-demo.json');
const read = (f) => fs.readFileSync(f, 'utf8');
const fresh0 = () => C.initialState(demo, { sessionId: 't', profiles });
const mutual = (s, a, b) => { s.starTransfers.push({ from: a, to: b, at: 9001 }, { from: b, to: a, at: 9002 }); return s; };

test('R37-01 新規・見本とも任意の項目は空。例はプレースホルダー。保存済みの入力は復元する', () => {
  for (const s of [T.defaultState(), T.sampleState()]) {
    assert.deepEqual(s.oshi, []); assert.deepEqual(s.tags, []); assert.deepEqual(s.play, []); assert.deepEqual(s.battle, []);
  }
  const mio = profiles.find ? profiles.find((p) => p.slug === 'mio') : Object.values(profiles).find((p) => p && p.slug === 'mio');
  if (mio) assert.ok(!(mio.oshi || []).some((x) => x === '雪の街' || x === '静かな図書館'));
  const saved = T.normalizeState(Object.assign(T.defaultState(), { oshi: ['ナヒーダ'], battle: ['support'] }));
  assert.deepEqual(saved.oshi, ['ナヒーダ']);
});

test('R37-02 戦闘スタイルは好きな元素のすぐ下。3列・2行まで・選択の印・0/3 の数', () => {
  const h = read('traveler.html');
  const fav = h.indexOf('id="favorites"'), bat = h.indexOf('id="battle"'), vc = h.indexOf('id="vc"');
  assert.ok(fav > 0 && bat > fav && bat < vc);
  assert.ok(h.slice(fav, bat).length < 600, '好きな元素と戦闘スタイルの間に別の欄がない');
  assert.match(h, /\.bt-pick\s*\{[^}]*repeat\(3/);
  assert.match(h, /\.btp\[aria-pressed="true"\]::after/);
  assert.match(h, /-webkit-line-clamp:\s*2/);
  assert.match(h, /battleOver/);
});

test('R37-03 私の旅の記憶は代表写真1枚。既存の写真は残し、代表を選べる', () => {
  const app = read('js/seien-app.js');
  assert.match(app, /cb-gal one/);
  assert.match(app, /代表写真を選ぶ/);
  assert.match(read('js/seien-core.js'), /cover: Math\.max\(0, x\.cover \| 0\)/);
});

test('R37-04 タグ：共通の印のタグにセクション用の余白を当てない', () => {
  const css = read('assets/seien/seien.css');
  assert.match(css, /div\.common\s*\{/);
  assert.ok(!/(^|\n)\.common\s*\{/.test(css), '.common 単独のセレクタは残さない');
});

test('R37-05 相性解析：仲間になる前・仲間・販売OFF・本人の停止（同じ二人）', () => {
  const base = C.ensureCommerce(fresh0());
  base.starTransfers = base.starTransfers.filter((t) => !((t.from === 'B' && t.to === 'S6') || (t.from === 'S6' && t.to === 'B')));
  const on = JSON.parse(JSON.stringify(base)); on.flags.pair_paid = true;
  assert.equal(C.pairEligible(on, store, 'B', 'S6').reason, 'not_companion');
  const after = mutual(JSON.parse(JSON.stringify(on)), 'B', 'S6');
  assert.equal(C.pairEligible(after, store, 'B', 'S6').ok, true);
  const off = mutual(JSON.parse(JSON.stringify(base)), 'B', 'S6');
  assert.equal(C.pairEligible(off, store, 'B', 'S6').reason, 'pair_off');
  // 販売OFFでは見積・注文も止まる（直接URLからでも）
  assert.equal(C.pairStart(off, store, 'B', 'S6', 'o').ok, false);
  // 一括の停止
  const opt = C.setPairOptOut(after, 'S6', true).state;
  assert.equal(C.pairOptedOut(opt, 'S6'), true);
  assert.equal(C.pairEligible(opt, store, 'B', 'S6').reason, 'subject_opt_out');
  assert.equal(C.setPairOptOut(after, 'B', true, 'x').state.pairOptOut.S6, undefined);
});

test('R37-06 画面：スター・返信の前に短く伝える／設定に一括の項目／個人の値は出さない', () => {
  const app = read('js/seien-app.js');
  assert.ok((app.match(/pair-note/g) || []).length >= 2);
  assert.match(app, /star-reply-go/);
  assert.match(app, /data-act="pair-optout"/);
  assert.match(app, /旅の仲間になると利用できます/);
  assert.match(app, /pr-near/);
});

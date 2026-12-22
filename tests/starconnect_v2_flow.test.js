// 追補v2 §2・§6：カード完成→同じ下書き→公開確認→公開（自動で公開しない）、公開ページ /t/ の編成（武器×元素の駒）
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../js/seien-core.js');
const app = fs.readFileSync(path.join(__dirname, '..', 'js', 'seien-app.js'), 'utf8');

test('FL-01 #/setup：名前のある下書きがあれば同じ下書き（私のページ）へ。名前を入れたら残りの段階を必須にせず下書きへ。最後も公開確認を経る', () => {
  const v = app.slice(app.indexOf('  V.setup = function (step) {'), app.indexOf("    var m = me(), i = Math.max(0, C.SETUP_STEPS.indexOf("));
  assert.match(v, /if \(!step && !UI\.setupStep && me\(\) && me\(\)\.name\) \{ setTimeout\(function \(\) \{ go\('#\/me'\); \}\); return null; \}/);
  const sf = app.slice(app.indexOf("} else if (f.id === 'setupForm') {"), app.indexOf("} else if (f.id === 'blkForm') {"));
  assert.match(sf, /if \(sn === 0 && !me\(\)\.setupDone\) \{[^}]*go\('#\/me'\); return; \}/);
  assert.doesNotMatch(sf, /completeSetup/, '段階の最後でも直接は公開しない');
  assert.match(sf, /setTimeout\(publishConfirm, 60\)/);
});

test('FL-02 /t/ の編成：出すと決めた編成だけ・メインが先頭・武器×元素の駒（主軸は昇格版）。推しのモチーフに置き換えない', async () => {
  const S = await import('../lib/starconnect-share.mjs');
  const row = { slug: 'sc-aaaaaaaaaa', x_url: '', public_version: 1, card_image_path: '' };
  const pp = { name: '澪', blocks: ['party'], reactVis: C.reactVisOf({}),
    parties: [{ name: '雨の日', members: ['ナヒーダ', 'フリーナ', '鍾離', '存在しない名'], lead: 'フリーナ', note: '<i>注</i>', tags: [], show: true, main: false },
      { name: 'メイン', members: ['ナヒーダ'], lead: '', note: '', tags: [], show: true, main: true },
      { name: '秘密', members: ['鍾離'], lead: '', note: '', tags: [], show: false, main: false }] };
  const h = S.renderPublicProfile(S.publicView(pp, row), 'https://example.test');
  assert.match(h, /お気に入り編成/);
  assert.ok(h.indexOf('メイン</b>') < h.indexOf('雨の日'), 'メインが先頭');
  assert.doesNotMatch(h, /秘密/);
  assert.match(h, /\/assets\/seien\/pieces\/catalyst\.webp/); assert.match(h, /\/assets\/seien\/pieces\/lead-catalyst\.webp|\/assets\/seien\/pieces\/lead-[a-z]+\.webp/);
  assert.match(h, /--ec:#4acc77/);   // 草の色（アプリの PIECE_COLOR と同じ）
  assert.doesNotMatch(h, /存在しない名/); assert.match(h, /&lt;i&gt;注&lt;\/i&gt;/);
  const off = S.renderPublicProfile(S.publicView({ ...pp, blocks: [] }, row), 'https://example.test');
  assert.doesNotMatch(off, /お気に入り編成/);
  // アプリと同じ色の対応
  const appCol = app.match(/var PIECE_COLOR = (\{[^}]+\})/)[1];
  const share = fs.readFileSync(path.join(__dirname, '..', 'lib', 'starconnect-share.mjs'), 'utf8');
  assert.ok(share.includes(appCol.replace(/^\{ /, '{ ').trim()), '駒の色はアプリと同じ');
});

// X でシェア：私のページの共有は、作り直したカードを先に保存し、版つきの /t/:slug で投稿画面を開く（X のプレビューにカードが出る）。
//   カード作成画面の「X でシェア」は、私のページがある人（ログイン中・スターコネクトが有効）なら、写真なしのカードを渡して私のページの共有へ進む
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const app = fs.readFileSync(path.join(__dirname, '..', 'js', 'seien-app.js'), 'utf8');
const studio = fs.readFileSync(path.join(__dirname, '..', 'js', 'traveler-studio.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'traveler.html'), 'utf8');

test('私のページ：X の2つのボタンは shareToX を通る（URL を直接組み立てない）', () => {
  assert.match(app, /a === 'x'\) \{ track\('card_shared', \{ source: 'x' \}\); shareToX\(/);
  assert.match(app, /a === 'share-x'\) \{ track\('card_shared', \{ source: 'x' \}\); shareToX\(/);
  assert.equal((app.match(/x\.com\/intent\/post/g) || []).length, 1, '投稿画面の URL は1か所だけ');
});
test('私のページ：未保存のカードは media-put（card）で先に保存し、版つきの URL（?v=）で共有する。窓は押した直後に開く', () => {
  const f = app.slice(app.indexOf('function shareToX('), app.indexOf('function takeShareRequest('));
  assert.match(f, /window\.open\('about:blank', '_blank'\)/);
  assert.ok(f.indexOf("window.open('about:blank'") < f.indexOf("liveApi('media-put'"));
  assert.match(f, /kind: 'card', data: pv\.src/);
  assert.match(app, /function shareUrlX\(p\) \{ return publicUrl\(p\) \+ \(STANDALONE \? '' : '\?v=' \+/);
});
test('カード作成画面：「私のページの URL で X に共有」は写真なしのカードを端末に置いて私のページの共有へ（この画面は通信しない）', () => {
  const f = studio.slice(studio.indexOf("$('xSharePage')"), studio.indexOf("$('xShare').addEventListener"));
  assert.match(f, /if \(photo\) \{ toast\(/);
  assert.match(f, /writePreview\(\)/);
  assert.match(f, /localStorage\.setItem\(SHARE_X_KEY, '1'\)/);
  assert.match(f, /location\.href = '\/seien#\/me'/);
  assert.match(app, /var SHARE_X_KEY = 'ed_traveler_share_x_v1'/);
  assert.match(studio, /var SHARE_X_KEY = 'ed_traveler_share_x_v1'/);
  assert.match(html, /id="xSharePage"/);
  assert.match(app, /render\(\); takeShareRequest\(\);/);
});

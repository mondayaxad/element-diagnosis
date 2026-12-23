// X でシェア：私のページの共有は、作り直したカードを先に保存し、版つきの /t/:slug で投稿画面を開く（X のプレビューにカードが出る）。
//   カード作成画面の「X でシェア」は、私のページがある人（ログイン中・スターコネクトが有効）なら、写真なしのカードを渡して私のページの共有へ進む
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const app = fs.readFileSync(path.join(__dirname, '..', 'js', 'seien-app.js'), 'utf8');
const studio = fs.readFileSync(path.join(__dirname, '..', 'js', 'traveler-studio.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'traveler.html'), 'utf8');

// 12/23 決定版で変更：文を編集する画面を挟み、URL は版（?v=）なしの短い公開 URL だけ。画像は本人が添付する
const cs = app.slice(app.indexOf('// ---------- カードをシェア（12/23 決定版）'), app.indexOf('function takeShareRequest('));
test('私のページ：X の投稿画面を開くのは csOpenX の1か所だけ。本文は1回だけエンコードし、URL に版や追跡の値を付けない', () => {
  assert.equal((app.match(/x\.com\/intent\/post/g) || []).length, 1, '投稿画面の URL は1か所だけ');
  assert.match(cs, /'https:\/\/x\.com\/intent\/post\?text=' \+ encodeURIComponent\(csText\(\)\)/);
  assert.doesNotMatch(cs, /\?v=|&url=|_vercel|utm_/);
  assert.match(app, /a === 'share-x'\) \{ if \(needAuth\('#\/me'\)\) return; cardShare\(\); return; \}/);
});
test('私のページ：画像の用意に失敗したら X へ進まない。保存は1回だけ。作り直したカードは公開ページにも保存する', () => {
  assert.match(cs, /if \(!CS \|\| !CS\.blob \|\| CS\.saved\) return;/);
  assert.match(cs, /再試行/); assert.match(cs, /画像だけを保存/); assert.match(cs, /投稿文をコピー/);
  assert.match(cs, /cardBody\(pv\)/); assert.match(app, /var b = \{ kind: 'card', data: pv\.src \}/);
  assert.doesNotMatch(cs, /保存しました/, '端末への保存は確かめられないので、完了と言わない');
});
test('私のページ：計測に本文・URL・名前を送らない。X を開けた時だけ数え、投稿の完了とは呼ばない', () => {
  assert.deepEqual([...cs.matchAll(/track\(([^;]*)\);/g)].map((m) => m[1]), ["'share_open', { source: 'card' }", "'card_shared', { source: 'x' }"]);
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

test('カードとページの元素：カードを保存する時に元素も送る。段階が上がった時も差し替えを案内する。段階は本人の診断から渡す', () => {
  assert.equal((app.match(/liveApi\('media-put', cardBody\(pv\)\)/g) || []).length, 3, 'カードの保存は3か所とも元素つき');
  assert.match(app, /if \(pv && cardSig\(pv\) !== up\)/); assert.match(studio, /st: unlock && unlock\.code \?/);
  assert.match(app, /if \(LIVE\.on\) \{ try \{ liveUnlock\(\); \}/, '見本の記録で段階を上書きしない');
  const run = new Function('JSON', 'C', app.slice(app.indexOf('function cardElOf('), app.indexOf('function cardBody(')) + '; return cardElOf;')(JSON, require('../js/seien-core.js'));
  const el = (c) => run({ sig: JSON.stringify(c) });
  assert.equal(el({ accent: 'electro', favorites: ['anemo'] }), 'electro'); assert.equal(el({ accent: 'auto', favorites: ['geo'] }), 'geo');
  assert.equal(el({ accent: 'auto', favorites: [] }), 'anemo'); assert.equal(run({ sig: 'x' }), '');
});
test('カード作成画面：ログイン中は「ページを作る」ではなくマイページへ（鍵の名前だけを見て、中身は読まない）', () => {
  assert.match(studio, /'マイページへ移動する'/); assert.match(studio, /setAttribute\('href', '\/seien#\/me'\)/);
  assert.match(studio, /-auth-token\$\/\.test\(localStorage\.key\(i\)/); assert.doesNotMatch(studio, /getItem\([^)]*auth-token/);
});

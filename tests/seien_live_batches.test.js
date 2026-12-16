// 私のページ（LIVE）：1回の操作で5件以上の変更が出ても、4件ずつ（交流の操作は1件ずつ）順に送り、5件目以降を落とさない
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const src = fs.readFileSync(require('path').join(__dirname, '..', 'js', 'seien-app.js'), 'utf8');
const LIVE_FNS = eval('({' + src.match(/var LIVE_FNS = \{([\s\S]*?)\};/)[1] + '})');
const liveBatches = new Function('LIVE_FNS', src.match(/function liveBatches\(calls\) \{[\s\S]*?\n  \}/)[0] + '; return liveBatches;')(LIVE_FNS);

test('5件以上は4件ずつに分ける・順番を保つ・交流の操作は単独', () => {
  const c = (fn, i) => ({ fn, args: [i] });
  const calls = [c('setShared', 1), c('setProfile', 2), c('setMood', 3), c('setSpot', 4), c('setDesign', 5), c('sendHeart', 6), c('setBattle', 7)];
  const parts = liveBatches(calls);
  assert.deepEqual(parts.map((p) => p.map((x) => x.args[0])), [[1, 2, 3, 4], [5], [6], [7]]);
  assert.ok(parts.every((p) => p.length <= 4));
  assert.equal([].concat(...parts).length, calls.length, '1件も落とさない');
});
test('送信は分けた全部を順に送る（以前のように先頭4件だけにしない）', () => {
  assert.ok(!/calls\.slice\(0, 4\)/.test(src));
  assert.match(src, /liveApi\('apply', \{ calls: parts\[i\+\+\] \}\)/);
});

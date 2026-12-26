// v6.1 S7・S8・S9：私の記録の証の寸法・展示中の記録・VC の一文
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const hub = fs.readFileSync(path.join(__dirname, '..', 'js', 'starconnect-mypage.js'), 'utf8');
const share = fs.readFileSync(path.join(__dirname, '..', 'lib', 'starconnect-share.mjs'), 'utf8');
const C = require('../js/seien-core.js');

test('S8: 上段の証は列幅と同じ変数で決まり、固定の 124px・132px・92px を持たない', () => {
  assert.match(hub, /\.sc-ak\{--proof-size:clamp\(80px,24vw,116px\);display:grid;grid-template-columns:var\(--proof-size\) minmax\(0,1fr\)/);
  assert.match(hub, /\.sc-ak \.sc-proof\.lg\{box-sizing:border-box;width:var\(--proof-size\);height:var\(--proof-size\)/);
  assert.match(hub, /\.sc-ak-emb\{box-sizing:border-box;width:var\(--proof-size\);height:var\(--proof-size\)/);
  assert.doesNotMatch(hub, /\.sc-ak \.sc-proof\.lg\{width:(124|92)px/);
  assert.doesNotMatch(hub, /\.sc-ak\{grid-template-columns:(132|96)px 1fr/);
});
test('S8: コレクションは最大4列で、証は 72px まで大きくする', () => {
  assert.match(hub, /\.sc-pcoll\{display:grid;grid-template-columns:repeat\(auto-fill,minmax\(max\(78px,calc\(\(100% - 24px\) \/ 4\)\),1fr\)\);gap:8px/);
  assert.match(hub, /\.sc-pcoll \.sc-proof\.sm\{width:min\(100%,72px\);height:auto;aspect-ratio:1\}/);
});
test('S7: 展示中の証は記録IDで決め、上段に「展示中・最新の結果と連動」を出す', () => {
  const f = hub.slice(hub.indexOf('function markShown()'), hub.indexOf('async function savePubSwitch'));
  assert.match(f, /x\.kind === kind && x\.id === id/);
  assert.match(f, /展示中・最新の結果と連動/);
  assert.match(f, /H\.top0\[kind\]/, '展示オフでは元の代表の証に戻す');
  // 追補v2 §3：私の記録に「ページに飾る」を独立させない（旧：確認できない時だけ隠す → 新：常に隠し、ON/OFF は設定に集約）
  assert.match(f, /sw\.hidden = true;/, '私の記録に飾る切り替えを出さない');
  assert.match(hub, /data-sc-ak="' \+ kind \+ '"/);
  assert.match(hub, /NOTE = \{ complete: 'この証は完成しています'/);
});
test('S9: VC はカードと交流の設定を合わせて1つだけ出す（交流A案で「VC：仲良くなってから」に置き換え）', async () => {
  assert.match(share, /C\.interactionGroups\(/); assert.doesNotMatch(share, /vcLine/);
  assert.deepEqual(C.vcMerged('VC 可', 'later'), ['cond', 'VC：仲良くなってから']);
  assert.deepEqual(C.vcMerged('VC なし', 'later'), ['avoid', 'VCなし']);
});

test('ちらつき（12/22）：me が届くまで別の証を仮に出さず枠で待つ。前の答えは新しい診断が無い時だけ使い、遅れて届いても入れ替えない', () => {
  const prep = hub.slice(hub.indexOf('function prepareTop('), hub.indexOf('function rememberTop('));
  assert.match(prep, /m && m\.n === n && typeof m\.s === 'string'/); assert.match(prep, /if \(id === null\) \{ CTX\.pend\[kind\] = true; return; \}/);
  assert.match(hub, /if \(!PUB\.ready\) return;/); assert.match(hub, /setTimeout\(settleTop, TOP_WAIT\)/);
  assert.match(hub, /CTX\.topFixed && want !== H\.top\[kind\]/);
});

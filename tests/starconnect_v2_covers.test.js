// 追補v2 §1：4商品の表紙は商品IDで引き、一覧・詳細・購入確認・本棚で同じ画像を使う
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const path = require('path');
const CV = require('../js/sc-product-covers.js');
const R = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
test('CV-01 4商品の商品IDに表紙が1枚ずつ（ファイルあり・公開リストに載る）', () => {
  const keys = ['self_insight', 'self_complete', 'jagan_insight', 'jagan_complete'];
  assert.deepStrictEqual(Object.keys(CV.COVERS).sort(), keys.slice().sort());
  const pub = R('scripts/build-public.js');
  keys.forEach((k) => { const c = CV.coverOf(k); assert.ok(fs.existsSync(path.join(__dirname, '..', c.src.slice(1))), k); assert.ok(pub.includes(c.src.slice(1)), k); });
  assert.strictEqual(CV.coverOf('タイプ別'), null); assert.strictEqual(CV.coverOf('__proto__'), null);
  assert.strictEqual(CV.keyOf('element', 'a'), 'self_insight'); assert.strictEqual(CV.keyOf('element', 'b'), 'self_complete');
  assert.strictEqual(CV.keyOf('jagan', 'a'), 'jagan_insight'); assert.strictEqual(CV.keyOf('jagan', 'b'), 'jagan_complete');
});
test('CV-02 ショップ・購入確認・本棚が同じ部品を使い、名前で判定しない', () => {
  const app = R('js/seien-app.js'), mp = R('mypage.html'), smp = R('js/starconnect-mypage.js');
  assert.ok(/coverImg\(P\.key, 'sh-cv', ''\)/.test(app) && /coverImg\(P\.key, 'sh-cv'\)/.test(app), 'ショップの一覧・詳細');
  ['self_insight', 'self_complete', 'jagan_insight', 'jagan_complete'].forEach((k) => assert.ok(mp.includes(`data-product-key="${k}">\${caCoverHtml('${k}')}`), '購入確認 ' + k));
  assert.ok(smp.includes("K.keyOf(x.kind, 'b')") && smp.includes("K.keyOf(x.kind, 'a')"), '本棚');
  assert.ok(R('seien.html').includes('/js/sc-product-covers.js') && mp.includes('js/sc-product-covers.js'));
  // 縦横比を保つ（切り抜かない）
  assert.ok(/\.sc-pcover \{ object-fit: contain !important/.test(R('assets/seien/seien.css')));
  assert.ok(/\.sc-covers \.sc-pcover\{[^}]*object-fit:contain/.test(smp) && /\.ca-pcover\{[^}]*object-fit:contain/.test(smp));
});
test('CV-03 価格・付与の文言は変えていない', () => {
  const app = R('js/seien-app.js');
  ["key: 'self_insight', name: '元素診断｜解析レポート', short: '解析レポート', price: 1000", "key: 'self_complete', name: '元素診断｜完全解析', short: '完全解析', price: 3000", "key: 'jagan_insight', name: '邪眼診断｜解析レポート', short: '邪眼解析レポート', price: 1000", "key: 'jagan_complete', name: '邪眼診断｜完全解析「DIPPER」', short: '完全解析「DIPPER」', price: 3000"].forEach((t) => assert.ok(app.includes(t), t));
});

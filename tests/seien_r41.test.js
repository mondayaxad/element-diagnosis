'use strict';
// 第41回：ショップ改修（看板＝ETI完全解析、トップで通常解析の価格、相手選択シート、購入確認の再見積、完了から再読）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const C = require('../js/seien-core.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const ETI = require('../assets/seien/eti-demo.json');
const PAIR = require('../assets/seien/pair-demo.json');
const app = fs.readFileSync('js/seien-app.js', 'utf8');
const css = fs.readFileSync('assets/seien/seien.css', 'utf8');
const shop = app.slice(app.indexOf('第41回：ショップ改修'), app.indexOf('V.shop = function (arg) {', app.indexOf('第41回：ショップ改修')) + 1200);
const recs = (id) => (profiles.records[id] || []).map((r) => Object.assign({}, r));
const ctx = { eti: ETI, pair: PAIR, records: recs };
const fresh = () => C.ensureCommerce(C.initialState(demo, { sessionId: 't', profiles, store: ETI }));

test('R41-01 掲載順：完全解析（看板）→通常解析→相性→旅人→タイプ。価格は既存の商品定義と見積から', () => {
  const top = shop.slice(shop.indexOf('function shopTop()'), shop.indexOf('// S2 自分の解析'));
  const at = (s) => top.indexOf(s);
  assert.ok(at("P1.name + '</h2>'") < at('P2.name') && at('P2.name') < at('#/shop/pair') && at('#/shop/pair') < at('#/shop/other') && at('#/shop/other') < at('#/shop/type'));
  assert.match(top, /C\.PRODUCTS\.self_complete\.priceJPY/); assert.match(top, /C\.PRODUCTS\.self_insight\.priceJPY/);
  assert.match(top, /完全解析の中身を見る|P1\.more/); assert.match(shop, /'気質・行動・価値観を深く知る'/); assert.match(shop, /'自分の強みや傾向を知る'/);
  assert.equal(C.PRODUCTS.self_complete.priceJPY, 3000); assert.equal(C.PRODUCTS.self_insight.priceJPY, 1000); assert.equal(C.PAIR_PRICE_JPY, 1000); assert.equal(C.PRODUCTS.eti_type_report.priceJPY, 500);
  assert.doesNotMatch(top, /pair_detail|shared_full/, 'トップに相性詳細・他人の完全解析を出さない');
});

test('R41-02 差額は見積から：解析購入済みの記録なら 2,000円、別の記録に替えると定価に戻る', () => {
  const s = fresh();
  const up = C.shopOffer(s, ctx, 'A', 'self_complete', { record: 'r1' });
  assert.equal(up.status, 'buyable'); assert.equal(up.upgrade, true); assert.equal(up.priceJPY, 2000);
  const other = C.shopOffer(s, ctx, 'A', 'self_complete', { record: 'r0' });
  assert.equal(other.upgrade, false); assert.equal(other.priceJPY, 3000);
  assert.match(shop, /差額 税込 ' \+ price \+ 'で' \+ esc\(o\.title\) \+ 'へ'/);
});

test('R41-03 状態ごとの主操作は1つ（購入へ・決済を再開・レポートを読む・無料で診断・準備中）', () => {
  const m = shop.slice(shop.indexOf('function shopMain'), shop.indexOf('function shopPriceTag'));
  for (const w of ["'税込 ' + price + 'で購入へ'", '決済を再開', 'レポートを読む', '無料で診断する', '準備中']) assert.ok(m.includes(w), w);
  assert.ok(!/C\.shopStart|selfStart|pairStart/.test(shop), 'ショップの画面を開いても注文を作らない');
});

test('R41-04 見本は「見本」ラベル付きで拡大でき、閉じると元の位置へ。Esc・前後で操作できる', () => {
  assert.match(shop, /function openZoom/); assert.match(shop, /function closeZoom/);
  assert.match(shop, /aria-modal="true"/); assert.match(shop, /架空の人物による見本です。あなたの結果ではありません。/);
  assert.match(app, /e\.key === 'Escape' && document\.body\.classList\.contains\('zooming'\)/);
  assert.match(shop, /f\.focus\(\{ preventScroll: true \}\)/);
  for (const f of ['complete-cover', 'complete-portrait', 'complete-three', 'complete-mirror', 'insight-cover', 'insight-factors']) {
    assert.ok(fs.existsSync('assets/seien/shop/' + f + '.webp'), f);
    assert.ok(fs.statSync('assets/seien/shop/' + f + '.webp').size < 80 * 1024, f + ' は軽量');
    assert.match(fs.readFileSync('scripts/build-public.js', 'utf8'), new RegExp('assets/seien/shop/' + f + '\\.webp'));
    assert.match(fs.readFileSync('scripts/build-seien-standalone.mjs', 'utf8'), new RegExp(f));
  }
});

test('R41-05 相性：販売OFFは見本と「準備中」だけ。ONは相手選択シート→選択済みで詳細へ。候補なしは理由とつながり', () => {
  const p = shop.slice(shop.indexOf('function shopPair'), shop.indexOf('// S4 旅人の解析'));
  assert.match(p, /C\.flagOn\(S, 'pair_paid'\)/);
  assert.match(p, /if \(!on\) \{[^}]*準備中/);
  assert.match(shop, /role="radio" aria-checked=/); assert.match(shop, /'さんとの相性を見る<\/a>'/);
  assert.match(p, /#\/connect\/friends/); assert.match(p, /数値は架空の二人の見本です。実際の二人のレポートは、購入するまで作りません。/);
  assert.doesNotMatch(p, /pair-allow|setPairAllow/, '相手への個別の許可を催促しない');
  const s = fresh(); s.flags = Object.assign({}, s.flags, { pair_paid: false });
  assert.notEqual(C.shopOffer(s, ctx, 'B', 'pair_report', { subject: 'S7' }).status, 'buyable');
});

test('R41-06 購入確認：支払い直前に見積を取り直し、価格や状態が変わったら支払わずに再確認', () => {
  const h = app.slice(app.indexOf("else if (a === 'shop-pay')"), app.indexOf("else if (a === 'type-el')"));
  assert.ok(h.indexOf('offerOf(kshop, tshop)') < h.indexOf('C.shopStart'), '再見積が注文より先');
  assert.match(h, /data-price/); assert.match(h, /支払いは行っていません/);
  assert.match(h, /if \(UI\.paying\) return;/, '連打で二重に注文しない');
  assert.match(h, /mlog\('paid'/); assert.match(h, /_upgrade/, '完全解析の直接購入と差額を区別して計測');
  assert.match(app, /'税込 ' \+ priceT \+ 'を支払う'/); assert.match(app, /テスト決済<\/span><\/button>/);
  assert.match(app, /function buyBack/); assert.match(app, /戻る（商品・対象を選び直す）/);
});

test('R41-07 計測：名前・本文は送らない（product・entry・value_jpy だけ）', () => {
  const s = fresh();
  const r = C.logMetric(s, 'paid', 'A', { product: 'self_complete_upgrade', entry: 'shop', value_jpy: 2000, name: '澪', text: '本文' }, '2026-12-13', true);
  assert.ok(r.ok); const e = r.state.metricsLog[r.state.metricsLog.length - 1];
  assert.deepEqual(Object.keys(e.p).sort(), ['entry', 'product', 'value_jpy']);
});

test('R41-08 見た目：固定の購入ボタンは下部ナビとセーフエリアの上、タップ領域44px以上、価格はゴシック', () => {
  assert.match(css, /\.sh-cta \{ position: fixed; left: 0; right: 0; bottom: calc\(var\(--tab-h\) \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(css, /\.sh-price \{[^}]*font-family: inherit/);
  assert.match(css, /\.sh-ent \{[^}]*min-height: 60px/); assert.match(css, /\.sh-sub \{[^}]*min-height: 44px/);
  assert.match(css, /focus-visible/);
});

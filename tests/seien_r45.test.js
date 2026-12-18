'use strict';
// 第45回：有償プロフィールカードテーマ7種（各 税込500円・買い切り）
//   形とタイプ名＝本人のETI、色＝テーマの元素、菱形＝本人の段階、背景＝全段階で同じ画像
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../js/seien-core.js');
const T = require('../js/traveler-card.js');
const D = require('../js/traveler-data.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const ETI = require('../assets/seien/eti-demo.json');
const PAIR = require('../assets/seien/pair-demo.json');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
// v6.2 §1.2：冬限定の販売期間（2026-12-21 12:00〜2027-02-28 JST）の中で購入の流れを確かめる。期間の外は tests/starconnect_v62_winter.test.js
C.setThemeClock(() => Date.parse('2027-01-10T12:00:00+09:00'));
const fresh = () => C.ensureCommerce(C.initialState(demo, { sessionId: 't', profiles, store: ETI }));
const recs = (id) => (profiles.records[id] || []).map((r) => Object.assign({}, r));
const ctx = { eti: ETI, pair: PAIR, records: recs };
const KEYS = ['pyro', 'hydro', 'anemo', 'electro', 'dendro', 'cryo', 'geo'];
const NAMES = { pyro: '残火', hydro: '深潮', anemo: '蒼天', electro: '宵灯', dendro: '翠晶', cryo: '霜光', geo: '琥珀' };
const typeOf = (el) => Object.keys(D.TYPES).find((k) => D.TYPES[k].element === el);
function buy(s, buyer, k, op) {
  const st = C.shopStart(s, ctx, buyer, 'card_theme', { code: k }, op || 'op_' + k); assert.ok(st.ok, JSON.stringify(st.error));
  assert.equal(st.kind, 'theme');
  const p = C.shopPay(st.state, ctx, st.kind, st.id, 'evt_' + st.id); assert.ok(p.ok, JSON.stringify(p.error));
  return { s: p.state, id: st.id };
}

test('R45-01 商品：7種・各500円・商品IDと名前・素材は公開の一覧に入る', () => {
  assert.equal(C.PRODUCTS.card_theme.priceJPY, 500);
  assert.deepEqual(C.CARD_THEME_KEYS.slice().sort(), KEYS.slice().sort());
  for (const k of KEYS) {
    assert.equal(C.cardThemeProductId(k), 'card_theme_' + k);
    assert.equal(C.CARD_THEME_JA[k], NAMES[k]);
    assert.equal(T.PAID_THEMES[k].id, 'card_theme_' + k);
    assert.equal(T.PAID_THEMES[k].ja, NAMES[k]);
    assert.equal(T.paidSrc(k), '/assets/traveler/paid/' + k + '.webp');
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'assets/traveler/paid', k + '.webp')), k);
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'assets/seien/shop/theme', k + '.webp')), 'shop ' + k);
  }
  const pub = read('scripts/build-public.js');
  assert.ok(pub.includes("{ dir: 'assets/traveler/paid', ext: '.webp' }"));
  assert.ok(pub.includes("{ dir: 'assets/seien/shop/theme', ext: '.webp' }"));
  assert.equal(C.cardThemeProductId('nope'), '');
});

test('R45-02 ショップの状態：未ログイン→login、購入可→buyable、途中→pending（再開は同じ注文）、購入後→owned', () => {
  let s = fresh();
  assert.equal(C.shopOffer(s, ctx, '', 'card_theme', { code: 'hydro' }).status, 'login');
  assert.equal(C.shopOffer(s, ctx, 'A', 'card_theme', {}).status, 'select');
  const o = C.shopOffer(s, ctx, 'A', 'card_theme', { code: 'hydro' });
  assert.equal(o.status, 'buyable'); assert.equal(o.priceJPY, 500); assert.equal(o.theme.name, '深潮');
  const st = C.shopStart(s, ctx, 'A', 'card_theme', { code: 'hydro' }, 'op1'); assert.ok(st.ok);
  s = st.state;
  assert.equal(C.shopOffer(s, ctx, 'A', 'card_theme', { code: 'hydro' }).status, 'pending');
  const again = C.shopStart(s, ctx, 'A', 'card_theme', { code: 'hydro' }, 'op2');
  assert.equal(again.id, st.id, '途中の注文を再開（二つ目を作らない）');
  assert.equal(again.state.cardThemes.length, 1);
  const p = C.shopPay(again.state, ctx, 'theme', st.id, 'evt1'); assert.ok(p.ok);
  assert.equal(C.shopOffer(p.state, ctx, 'A', 'card_theme', { code: 'hydro' }).status, 'owned');
  assert.deepEqual(C.cardThemesOf(p.state, 'A'), ['hydro']);
  // 販売停止（テスト決済OFF）では新規の購入を始めない
  const off = fresh(); off.flags = Object.assign({}, off.flags, { checkout_enabled: false });
  assert.equal(C.shopOffer(off, ctx, 'A', 'card_theme', { code: 'geo' }).status, 'preparing');
});

test('R45-03 二重決済・二重付与・金額違い・取消・返金', () => {
  const b = buy(fresh(), 'A', 'cryo');
  const dup = C.cardThemeConfirm(b.s, b.id, 'evt_' + b.id, 500);
  assert.equal(dup.duplicate, true, '同じ決済通知は一度だけ');
  assert.equal(b.s.cardThemes.filter((x) => x.status === 'paid').length, 1);
  // 所有済みのテーマは新しく注文しない
  const st2 = C.shopStart(b.s, ctx, 'A', 'card_theme', { code: 'cryo' }, 'opx');
  assert.equal(st2.ok, false);
  // 金額違いは確定しない
  const s1 = C.shopStart(fresh(), ctx, 'A', 'card_theme', { code: 'geo' }, 'op');
  const bad = C.cardThemeConfirm(s1.state, s1.id, 'evtX', 100);
  assert.equal(bad.ok, false); assert.equal(C.cardThemeOwned(bad.state, 'A', 'geo'), false);
  // 取消：本人だけ・途中だけ
  assert.equal(C.cardThemeCancel(s1.state, s1.id, 'B').ok, false);
  const cc = C.cardThemeCancel(s1.state, s1.id, 'A'); assert.ok(cc.ok);
  assert.equal(C.shopOffer(cc.state, ctx, 'A', 'card_theme', { code: 'geo' }).status, 'buyable');
  // 返金：運営だけ。返金後は使えない（保存中のテーマは無料のデザインへ）
  assert.equal(C.cardThemeRefund(b.s, 'A', b.id).ok, false);
  const rf = C.cardThemeRefund(b.s, 'admin', b.id); assert.ok(rf.ok);
  assert.equal(C.cardThemeOwned(rf.state, 'A', 'cryo'), false);
  assert.equal(C.cardThemeFor(rf.state, 'A', 'cryo'), '');
  assert.equal(C.cardThemeFor(b.s, 'A', 'cryo'), 'cryo');
});

test('R45-04 所有は本人だけ。別のアカウントには適用されない。ETI・段階・レポート権限は変わらない', () => {
  const s0 = fresh();
  const b = buy(s0, 'A', 'electro');
  assert.equal(C.cardThemeOwned(b.s, 'A', 'electro'), true);
  assert.equal(C.cardThemeOwned(b.s, 'B', 'electro'), false);
  assert.equal(C.cardThemeFor(b.s, 'B', 'electro'), '');
  // 既存の購入・特典の持ち物は変わらない
  for (const k of ['purchases', 'orders', 'bgCaps', 'selfGrants']) assert.deepEqual(b.s[k], s0[k], k);
  assert.equal(C.ownStage(C.applySelfGrants(b.s, 'A', recs('A'))), C.ownStage(C.applySelfGrants(s0, 'A', recs('A'))));
});

test('R45-05 紋章：形とタイプ名＝本人のETI、色＝テーマ、点灯＝本人の段階（テーマの元素と違っても）', () => {
  const lit = (owned) => (owned >= 6 ? 6 : owned >= 5 ? 5 : owned >= 3 ? 3 : 0);
  // 風で診断・水のテーマ
  for (const t of [3, 5, 6]) {
    const c = T.crestState('hydro', { code: typeOf('anemo'), tier: t }, D);
    assert.equal(c.markKey, 'anemo-hydro'); assert.equal(c.type.element, 'anemo'); assert.equal(c.owned, lit(t));
  }
  // 未診断・雷のテーマ：未明の星、1/4
  const u = T.crestState('electro', null, D);
  assert.equal(u.markKey, 'plain'); assert.equal(u.type, null); assert.equal(u.owned, 0);
  // 同じ元素
  const same = T.crestState('geo', { code: typeOf('geo'), tier: 6 }, D);
  assert.equal(same.markKey, 'geo-geo'); assert.equal(same.owned, 6);
});

test('R45-06 描画：有償テーマは opts.paidTheme の時だけ。背景は段階によらず同じ画像、点灯は本人の段階', () => {
  const src = read('js/traveler-card.js');
  assert.ok(/var paid = opts\.paidTheme === true && state\.cardTheme && PAID_THEMES\[state\.cardTheme\]/.test(src));
  assert.ok(/crest\.tier = crest\.owned; crest\.lit = crest\.owned/.test(src), '点灯は本人の段階');
  assert.ok(src.includes("assets.paid ? assets.paid[paid] : null"), '背景はテーマの1枚だけ');
  // 正規化：知らないテーマは捨てる。既定は空
  assert.equal(T.normalizeState({ cardTheme: 'xxx' }, D).cardTheme, '');
  assert.equal(T.normalizeState({ cardTheme: 'hydro' }, D).cardTheme, 'hydro');
  assert.equal(T.defaultState(D).cardTheme, '');
  // 好きな元素・プロフィールは上書きしない（テーマは別の項目）
  const st = T.normalizeState({ cardTheme: 'hydro', accent: 'anemo', favElement: 'pyro' }, D);
  assert.equal(st.accent, 'anemo');
});

test('R45-07 作成画面：試着は保存・共有・PNG に使わない。未所有は書き出しで外す。所有は「このテーマを使う」で適用', () => {
  const s = read('js/traveler-studio.js');
  assert.ok(s.includes("TRY_THEME_KEY = 'ed_traveler_try_theme_v1'"));
  assert.ok(/function exportState\(\)/.test(s));
  assert.ok(/pt = themeOwned\(es\.cardTheme\)/.test(s) && /paidTheme: pt/.test(s), 'PNG は所有しているテーマだけ');
  assert.ok(s.includes('このテーマを使う') && s.includes('試着をやめる') && s.includes('税込500円で購入へ'));
  assert.ok(s.includes("'/seien.html#/buy/card_theme/' + k + '/-/card'"));
  const h = read('traveler.html');
  assert.ok(h.includes('id="paidField"') && h.includes('id="paidThemes"') && h.includes('id="tryBar"'));
  assert.ok(h.includes('購入後すぐに完成デザインを使えます。紋章の色はテーマに合わせ、菱形はあなたのETI段階に合わせて点灯します。'));
});

test('R45-08 星縁：ショップの一覧と詳細、購入後は作成画面へ所有を渡す（購入だけで公開カードを切り替えない）', () => {
  const a = read('js/seien-app.js');
  assert.ok(a.includes('function shopThemeRow()') && a.includes('function shopTheme(sel)'));
  assert.ok(a.includes('自分のカードで試す') && a.includes('カードに使う') && a.includes('決済を再開'));
  assert.ok(a.includes("themes: C.cardThemesOf(S, S.me)"));
  assert.ok(a.includes("kd === 'theme' ? '#/themedone/' + kid"));
  assert.ok(a.includes('V.themedone'));
  assert.ok(/公開中のカードの見た目は変わりません/.test(a));
  // 商品ページに人物入りの参考画像・キャラクター名を載せない（見本は架空の旅人・写真なし）
  assert.ok(!/reference\/paid/.test(a));
});

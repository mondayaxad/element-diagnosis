// v6.2 §1.2：冬限定テーマ（残火・深潮・蒼天・宵灯・翠晶・霜光・琥珀）の販売期間。白銀・夜は通年無料で対象外。
//   2026-12-21 12:00 JST ≦ t ＜ 2027-03-01 00:00 JST。運営の切り替え（checkout_enabled）と期間の両方がそろった時だけ買える。
//   購入済みは期間の後も使える。時計を差し替えて確かめる（実日付を待たない。実販売の旗には触れない）
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/seien-core.js');
const T = require('../js/traveler-card.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const ETI = require('../assets/seien/eti-demo.json');
const PAIR = require('../assets/seien/pair-demo.json');
const fresh = () => C.ensureCommerce(C.initialState(demo, { sessionId: 't', profiles, store: ETI }));
const ctx = { eti: ETI, pair: PAIR, records: (id) => (profiles.records[id] || []).map((r) => Object.assign({}, r)) };
const at = (iso) => () => Date.parse(iso);
const BEFORE = '2026-12-21T11:59:59+09:00', START = '2026-12-21T12:00:00+09:00', LAST = '2027-02-28T23:59:59+09:00', END = '2027-03-01T00:00:00+09:00';
const buyer = () => { const s = fresh(); return { s, me: s.me }; };

test('境界：開始の1秒前は before、開始ちょうどは during、2/28 23:59:59 は during、3/1 0:00 は after。表示の文言', () => {
  assert.equal(C.themeSalePhase(Date.parse(BEFORE)), 'before');
  assert.equal(C.themeSalePhase(Date.parse(START)), 'during');
  assert.equal(C.themeSalePhase(Date.parse(LAST)), 'during');
  assert.equal(C.themeSalePhase(Date.parse(END)), 'after');
  assert.deepEqual(C.THEME_SALE_LABEL, { before: '12月21日 12時から', during: '2月28日まで（日本時間）', after: '販売終了' });
  // カードの作成画面（試着）も同じ境界
  for (const t of [BEFORE, START, LAST, END]) assert.equal(T.themeSalePhase(Date.parse(t)), C.themeSalePhase(Date.parse(t)), t);
  assert.deepEqual(T.THEME_SALE_LABEL, C.THEME_SALE_LABEL);
});

test('期間の前と後は、一覧・詳細で買えない（注文も作らない）。期間中は運営の切り替えがある時だけ買える', () => {
  for (const [iso, ph] of [[BEFORE, 'before'], [END, 'after']]) {
    C.setThemeClock(at(iso));
    const { s, me } = buyer();
    const o = C.shopOffer(s, ctx, me, 'card_theme', { code: 'pyro' });
    assert.equal(o.status, 'stopped'); assert.equal(o.reason, 'season_' + ph); assert.equal(o.season.phase, ph);
    const st = C.shopStart(s, ctx, me, 'card_theme', { code: 'pyro' }, 'op_x');
    assert.equal(st.ok, false, '期間外は注文を作らない');
    assert.equal((C.cardThemeStart(s, me, 'pyro', 'op_y')).error, 'season_' + ph);
  }
  C.setThemeClock(at(START));
  const { s, me } = buyer();
  assert.equal(C.shopOffer(s, ctx, me, 'card_theme', { code: 'pyro' }).status, 'buyable');
  const off = fresh(); off.flags = Object.assign({}, off.flags, { checkout_enabled: false });
  assert.equal(C.shopOffer(off, ctx, off.me, 'card_theme', { code: 'pyro' }).status, 'preparing', '運営の切り替えが無ければ期間中でも買えない');
  C.setThemeClock(null);
});

test('期間中に買ったテーマは、期間の後も「購入済み」で使える（所有の判定は期間を見ない）', () => {
  C.setThemeClock(at(LAST));
  const { s, me } = buyer();
  const st = C.shopStart(s, ctx, me, 'card_theme', { code: 'geo' }, 'op_geo'); assert.ok(st.ok, JSON.stringify(st));
  const p = C.shopPay(st.state, ctx, st.kind, st.id, 'evt_geo'); assert.ok(p.ok);
  C.setThemeClock(at(END));
  assert.equal(C.shopOffer(p.state, ctx, me, 'card_theme', { code: 'geo' }).status, 'owned');
  assert.equal(C.cardThemeFor(p.state, me, 'geo'), 'geo');
  assert.equal(C.shopOffer(p.state, ctx, me, 'card_theme', { code: 'pyro' }).status, 'stopped', 'ほかのテーマは販売終了');
  C.setThemeClock(null);
});

test('白銀・夜（無料のデザイン）は販売の対象外。有償は7種だけ', () => {
  assert.deepEqual(C.CARD_THEME_KEYS, ['pyro', 'hydro', 'anemo', 'electro', 'dendro', 'cryo', 'geo']);
  assert.ok(!C.CARD_THEME_KEYS.includes('silver') && !C.CARD_THEME_KEYS.includes('night'));
  const studio = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'traveler-studio.js'), 'utf8');
  assert.match(studio, /if \(C\.themeSalePhase\(\) !== 'during'\) \{ setTry\(''\); sync\(\); return; \}/, '期間外は試着しない');
  assert.match(studio, /b\.disabled = !own && ph !== 'during';/, '購入済みは期間外でも選べる');
});

test('v6.2 E: LIVE のショップのタイプ解説は実販売のタイプ別レポート（/type/xxxx#report・¥1,000）へ案内し、デモの ¥500 を出さない', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'seien-app.js'), 'utf8');
  const i = src.indexOf('function shopType('), j = src.indexOf('V.shop = function', i);
  const seg = src.slice(i, j);
  assert.match(seg, /LIVE\.on[\s\S]*href="\/type\/' \+ esc\(sel\.toLowerCase\(\)\) \+ '#report"/);
  assert.match(seg, /あなたの回答は使いません/);
  const top = src.slice(src.indexOf('function liveShopTop()'), src.indexOf('function liveShopSelf'));
  assert.match(top, /タイプ別レポート<\/b><span>35タイプ共通の読み物・税込 ¥1,000/);
});

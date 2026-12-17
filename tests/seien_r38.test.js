'use strict';
// 第38回：統合仕様（1操作で購入画面・ショップ・過去の記録・相性詳細・購入意図）。Preview の判定関数で確かめる
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const C = require('../js/seien-core.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const ETI = require('../assets/seien/eti-demo.json');
const PAIR = require('../assets/seien/pair-demo.json');
const read = (f) => fs.readFileSync(f, 'utf8');
const app = read('js/seien-app.js');
const fresh = () => C.ensureCommerce(C.initialState(demo, { sessionId: 't', profiles, store: ETI }));
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r.error)); return r.state; };
const recs = (id) => (profiles.records[id] || []).map((r) => Object.assign({}, r));
const ctx = { eti: ETI, pair: PAIR, records: recs };
const mutual = (s, a, b) => { s.starTransfers.push({ from: a, to: b, at: 9001 }, { from: b, to: a, at: 9002 }); return s; };
const agree = (s, product, record) => ok(C.setShareConsent(s, ETI, 'S6', 'S6', product, true, { confirmed: true, terms: C.SHARE_TERMS_VERSION, day: 't', record: record || '' }));
// ショップの通し：押す → 注文 → テスト決済の確定
function buyVia(s, buyer, key, t, op) {
  const st = C.shopStart(s, ctx, buyer, key, t, op || 'op1'); assert.ok(st.ok, JSON.stringify(st.error));
  const p = C.shopPay(st.state, ctx, st.kind, st.id, 'evt_' + st.id); assert.ok(p.ok, JSON.stringify(p.error));
  return { s: p.state, start: st };
}

test('R38-01 自分の解析：最新は購入可、過去の記録も選べる。本文のない旧記録は別の日で代用しない。完全解析は常に3,000円', () => {
  const s = fresh();
  assert.equal(C.selfQuote(s, '', [], 'self_insight').status, 'login');
  assert.equal(C.selfQuote(s, 'A', [], 'self_insight').status, 'need_diag');
  assert.equal(C.selfQuote(s, 'A', recs('A'), 'self_insight', 'r1').status, 'owned', 'r1 は購入済み');
  const up = C.selfQuote(s, 'A', recs('A'), 'self_complete', 'r1');
  assert.equal(up.status, 'buyable'); assert.ok(!up.upgrade); assert.equal(up.priceJPY, 3000, '完全解析は解析の購入済みでも 3,000円');
  const past = C.selfQuote(s, 'A', recs('A'), 'self_insight', 'r0');
  assert.equal(past.status, 'buyable'); assert.equal(past.record.id, 'r0'); assert.equal(past.priceJPY, C.PRODUCTS.self_insight.priceJPY);
  const old = C.selfQuote(s, 'A', recs('A'), 'self_insight', 'r00');
  assert.notEqual(old.status, 'buyable'); assert.equal(old.reason, 'no_text');
  // 購入すると、その記録だけ解析済み（他の日には移らない）
  const b = buyVia(s, 'A', 'self_insight', { record: 'r0' });
  const g = C.applySelfGrants(b.s, 'A', recs('A'));
  assert.equal(g.find((r) => r.id === 'r0').insight, true);
  assert.equal(g.find((r) => r.id === 'r00').insight, false);
  assert.equal(C.applySelfGrants(b.s, 'B', recs('A')).find((r) => r.id === 'r0').insight, false, '別の人には付かない');
});

test('R38-02 相手の過去の記録：本人が記録ごとに共有したものだけ販売。未共有の記録は自動では売らない', () => {
  let s = fresh();
  const list = C.sharedRecords(ETI, 'S6').map((r) => r.id);
  assert.ok(list.indexOf('s6p') >= 0 && list.indexOf('s6q') >= 0);
  assert.notEqual(C.shopOffer(s, ctx, 'N', 'shared_basic', { subject: 'S6', record: 's6p' }).status, 'buyable', '共有前は買えない');
  s = agree(s, 'shared_basic', 's6p');
  const q = C.shopOffer(s, ctx, 'N', 'shared_basic', { subject: 'S6', record: 's6p' });
  assert.ok(q.status === 'buyable' || q.reason === 'age_buyer', q.status + ' ' + q.reason);
  assert.notEqual(C.shopOffer(s, ctx, 'N', 'shared_basic', { subject: 'S6', record: 's6q' }).status, 'buyable', 's6q は共有していない');
  // 最新の共有は過去の記録に広がらない
  const s2 = fresh();
  assert.notEqual(C.shopOffer(s2, ctx, 'N', 'shared_basic', { subject: 'S6', record: 's6p' }).status, 'buyable');
});

test('R38-03 相手の記録の権利は日付・人をまたがない。完全は通常の差額、完全を持てば通常も読める', () => {
  let s = agree(agree(fresh(), 'shared_basic', 's6p'), 'shared_full', '');
  s.flags.shared_full = true;
  s = ok(C.demoVerifyAge(s, 'N'));
  const b1 = buyVia(s, 'N', 'shared_basic', { subject: 'S6', record: 's6p' }); s = b1.s;
  assert.equal(C.readShared(s, ETI, 'N', 'S6', 'shared_basic', 's6p').ok, true);
  assert.equal(C.readShared(s, ETI, 'N', 'S6', 'shared_basic', '').ok, false, '過去の記録の購入で最新は読めない');
  assert.equal(C.readShared(s, ETI, 'B', 'S6', 'shared_basic', 's6p').ok, false, '別の人は読めない');
  // 最新：通常 → 完全の差額
  s = agree(s, 'shared_basic', '');
  const b2 = buyVia(s, 'N', 'shared_basic', { subject: 'S6' }, 'op2'); s = b2.s;
  const up = C.shopOffer(s, ctx, 'N', 'shared_full', { subject: 'S6' });
  assert.equal(up.status, 'buyable'); assert.equal(up.upgrade, true);
  assert.equal(up.priceJPY, up.fullJPY - b2.start.amountJPY);
  const b3 = buyVia(s, 'N', 'shared_full', { subject: 'S6' }, 'op3'); s = b3.s;
  assert.equal(C.readShared(s, ETI, 'N', 'S6', 'shared_full', '').ok, true);
  assert.equal(C.readShared(s, ETI, 'N', 'S6', 'shared_basic', '').ok, true);
  // 完全だけ持つ人は通常を「購入済み」として扱う
  let t = agree(agree(fresh(), 'shared_basic', ''), 'shared_full', ''); t.flags.shared_full = true; t = ok(C.demoVerifyAge(t, 'N'));
  t = buyVia(t, 'N', 'shared_full', { subject: 'S6' }).s;
  assert.equal(C.shopOffer(t, ctx, 'N', 'shared_basic', { subject: 'S6' }).status, 'owned');
});

test('R38-04 完全解析（相手）：テスト価格で通る。フラグ OFF は準備中。過去の記録の背景は past_bg で切り替え', () => {
  let s = agree(agree(fresh(), 'shared_basic', 's6p'), 'shared_full', '');
  assert.equal(C.shopOffer(s, ctx, 'N', 'shared_full', { subject: 'S6' }).status, 'preparing', '既定は OFF');
  s.flags.shared_full = true; s = ok(C.demoVerifyAge(s, 'N'));
  const q = C.shopOffer(s, ctx, 'N', 'shared_full', { subject: 'S6' });
  assert.equal(q.status, 'buyable'); assert.equal(q.testPrice, true); assert.equal(q.priceJPY, C.TEST_PRICE_DEFAULTS.shared_full);
  const pb = C.shopOffer(s, ctx, 'N', 'shared_basic', { subject: 'S6', record: 's6p' });
  assert.ok(pb.bg && pb.bg.stage > 0, '過去の記録にも背景');
  s.flags.past_bg = false;
  const nb = C.shopOffer(s, ctx, 'N', 'shared_basic', { subject: 'S6', record: 's6p' });
  assert.ok(!nb.bg || !(nb.bg.stage > 0), 'past_bg OFF なら背景なし');
  assert.equal(C.setTestPrice(s, 'N', 'shared_full', 1).error, 'forbidden');
  assert.equal(C.setTestPrice(s, 'admin', 'shared_full', 3000).state.testPrices.shared_full, 3000);
});

test('R38-05 相性詳細：別フラグ。仲間・両者の診断が要る。通常を持つ人は差額。相性レポートのフラグとは独立', () => {
  let s = mutual(fresh(), 'B', 'S6');
  s.flags.pair_paid = true;
  assert.equal(C.shopOffer(s, ctx, 'B', 'pair_detail', { subject: 'S6' }).status, 'preparing', 'pair_detail OFF');
  s.flags.pair_detail = true;
  const q = C.shopOffer(s, ctx, 'B', 'pair_detail', { subject: 'S6' });
  assert.equal(q.status, 'buyable'); assert.equal(q.priceJPY, C.TEST_PRICE_DEFAULTS.pair_detail);
  // 相性レポートを買うと、詳細は差額
  const b = buyVia(s, 'B', 'pair_report', { subject: 'S6' }); s = b.s;
  const up = C.shopOffer(s, ctx, 'B', 'pair_detail', { subject: 'S6' });
  assert.equal(up.upgrade, true); assert.equal(up.priceJPY, Math.max(0, C.TEST_PRICE_DEFAULTS.pair_detail - b.start.amountJPY));
  const d = buyVia(s, 'B', 'pair_detail', { subject: 'S6' }, 'op2'); s = d.s;
  assert.equal(C.shopOffer(s, ctx, 'B', 'pair_detail', { subject: 'S6' }).status, 'owned');
  const r = C.pairRead(s, PAIR, 'B', d.start.id);
  assert.equal(r.ok, true); assert.ok(r.report.detail && r.report.detail.scenes.length >= 3);
  r.report.detail.scenes.forEach((sc) => { assert.ok(!/\d{2,}/.test(sc.diff + sc.act + sc.talk), '場面の文に個人の数値を出さない'); });
  // 相性レポートが OFF でも、詳細のフラグが ON なら判定は詳細のフラグに従う
  const t = mutual(fresh(), 'B', 'S6'); t.flags.pair_detail = true;
  assert.equal(C.pairEligible(t, PAIR, 'B', 'S6', { product: 'pair_detail' }).ok, true);
  t.flags.pair_detail = false;
  assert.equal(C.pairEligible(t, PAIR, 'B', 'S6', { product: 'pair_detail' }).reason, 'detail_off');
  // 仲間でなければ買えない
  const u = fresh(); u.flags.pair_detail = true;
  u.starTransfers = u.starTransfers.filter((x) => !((x.from === 'B' && x.to === 'S6') || (x.from === 'S6' && x.to === 'B')));
  assert.notEqual(C.shopOffer(u, ctx, 'B', 'pair_detail', { subject: 'S6' }).status, 'buyable');
});

test('R38-06 タイプ解説：コードで選ぶ。不正なコードは止める。未ログインはログインへ', () => {
  const s = fresh();
  assert.equal(C.shopOffer(s, ctx, 'B', 'type_report', {}).status, 'select');
  assert.equal(C.shopOffer(s, ctx, 'B', 'type_report', { code: 'zz<>' }).status, 'stopped');
  assert.equal(C.shopOffer(s, ctx, '', 'type_report', { code: 'ANSW' }).status, 'login');
  const b = buyVia(s, 'B', 'type_report', { code: 'ANSW' });
  assert.equal(C.shopOffer(b.s, ctx, 'B', 'type_report', { code: 'ANSW' }).status, 'owned');
  assert.equal(C.shopOffer(b.s, ctx, 'B', 'type_report', { code: 'CRCT' }).status, 'buyable', '別のタイプは別');
});

test('R38-07 二度押し：同じ操作IDでは注文を増やさない。進行中は再開。決済通知の重複は一度だけ', () => {
  const s = fresh();
  const a = C.shopStart(s, ctx, 'A', 'self_insight', { record: 'r0' }, 'same');
  const again = C.shopStart(a.state, ctx, 'A', 'self_insight', { record: 'r0' }, 'same');
  assert.equal(again.state.selfOrders.length, 1);
  assert.equal(C.shopOffer(a.state, ctx, 'A', 'self_insight', { record: 'r0' }).status, 'pending');
  const p1 = C.shopPay(a.state, ctx, 'self', a.id, 'evt1'); const p2 = C.shopPay(p1.state, ctx, 'self', a.id, 'evt1');
  assert.equal(p2.duplicate, true); assert.equal(p2.state.selfGrants.length, 1);
  assert.equal(C.shopStart(p2.state, ctx, 'A', 'self_insight', { record: 'r0' }, 'x').error, 'owned');
});

test('R38-08 購入意図：商品・対象・入口だけ。30分で失効。形式外は捨てる', () => {
  const now = 1e12;
  const it = C.makeIntent('shared_basic', { subject: 'S6', record: 's6p' }, 'profile', now);
  assert.deepEqual(Object.keys(it).sort(), ['code', 'exp', 'from', 'key', 'record', 'subject', 'v']);
  assert.ok(C.readIntent(JSON.stringify(it), now + 1000));
  assert.equal(C.readIntent(JSON.stringify(it), now + C.INTENT_TTL_MS + 1), null);
  assert.equal(C.makeIntent('shared_basic', { subject: 'https://x.example/' }, 'p', now), null);
  assert.equal(C.makeIntent('nope', {}, 'p', now), null);
  assert.equal(C.readIntent('{bad', now), null);
  assert.equal(C.readIntent(JSON.stringify(Object.assign({}, it, { subject: 'a b' })), now), null);
});

test('R38-09 画面：ショップが下部タブ、共通の購入画面、各画面の入口、実ログインを見本の澪にしない', () => {
  assert.match(app, /\['shop', 'ショップ'/);
  assert.match(app, /V\.buy = function/);
  assert.match(app, /V\.shop = function/);
  assert.match(app, /data-act="shop-pay"/);
  assert.match(app, /UI\.paying/, '二度押し防止');
  ['profile_head', 'etiinfo', 'proofinfo', 'records', 'compat', 'shop'].forEach((f) => assert.ok(app.indexOf("'" + f + "'") >= 0, f));
  const init = app.slice(app.indexOf('function initReal'), app.indexOf('function initReal') + 1500);
  assert.ok(!/S\.me\s*=\s*'B'/.test(init), '実ログインを B にしない');
  // 決済画面に一度だけ必要事項
  const buy = app.slice(app.indexOf('V.buy = function'), app.indexOf('V.bought'));
  ['支払', '提供', '返金', '問い合わせ'].forEach((w) => assert.ok(buy.indexOf(w) >= 0, w));
});

test('R38-10 既存の価格・購入権限は変えない', () => {
  assert.equal(C.PRODUCTS.self_insight.priceJPY, 1000);
  assert.equal(C.PRODUCTS.self_complete.priceJPY, 3000);
  assert.equal(C.SELF_UPGRADE_JPY, undefined, '追加 2,000円は廃止');
  assert.equal(C.PAIR_PRICE_JPY, 1000);
  const idx = read('index.html');
  assert.ok(idx.indexOf('https://buy.stripe.com/3cIcMXdCy5VbavmgsK3Nm08') >= 0, '旧レポート用の決済リンクはそのまま');
});

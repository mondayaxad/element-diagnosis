'use strict';
// 第36回：継続利用・つながり・収益化（Preview の判定関数）。T01〜T12 のうち判定関数で確かめられる部分
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const C = require('../js/seien-core.js');
const T = require('../js/traveler-card.js');
const D = require('../js/traveler-data.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const ETI = require('../assets/seien/eti-demo.json');
const read = (f) => fs.readFileSync(f, 'utf8');
const fresh = (store) => C.initialState(demo, { sessionId: 't', profiles, store: store || ETI });
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r.error)); return r.state; };
// 購入の通し：A（未診断の新規）が年齢確認 → 注文 → テスト決済の通知
function buy(s, store, buyer, subject, product, idem) {
  s = ok(C.demoVerifyAge(s, buyer));
  const o = C.createOrder(s, store, buyer, subject, product || 'shared_basic', idem || 'k1'); s = ok(o);
  const p = C.paymentEvent(s, store, { id: 'evt_' + o.order.id, type: 'paid', order: o.order.id, amountJPY: o.order.amountJPY, currency: 'JPY', env: 'test' });
  return { s: ok(p), order: o.order };
}
const REC = (el, tier) => [{ kind: 'eti', element: el, insight: tier >= 3, complete: tier >= 4, date: '2026-12-01' }];
const storeWith = (id, typeCode) => { const s = JSON.parse(JSON.stringify(ETI)); s.people[id].typeCode = typeCode; return s; };

test('T01 協力者（透・S6）だけが先行販売の対象。初期の共有は見本の確認済み。C（澪・同じタイプ）は未確認', () => {
  const s = fresh();
  assert.equal(C.shareConsentOf(s, 'S6', 'shared_basic').status, 'on');
  assert.equal(C.shareConsentOf(s, 'B', 'shared_basic'), null);
  assert.deepEqual(C.FLAG_DEFAULTS, { connections: true, shared_basic: true, shared_full: false, pair_paid: false, pair_detail: false, pilot_allowlist: true, checkout_enabled: true, past_bg: true, shop: true });   // 第38回：相性詳細・過去記録の背景・ショップを追加
  assert.equal(C.offerQuote(s, ETI, 'N', 'B', 'shared_basic').reason, 'not_pilot');
  assert.equal(C.offerQuote(s, ETI, 'N', 'S6', 'shared_full').reason, 'flag', '完全版はフラグで止める');
});

test('T02 同意：確認ボタンの時だけ ON。通常の保存（confirmed なし）・規約の版違いでは有効にしない。OFF から勝手に ON に戻さない', () => {
  let s = fresh();
  assert.equal(C.setShareConsent(s, ETI, 'S6', 'S6', 'shared_basic', true, {}).error, 'needs_confirm');
  assert.equal(C.setShareConsent(s, ETI, 'S6', 'S6', 'shared_basic', true, { confirmed: true, terms: 'old' }).error, 'terms_version');
  assert.equal(C.setShareConsent(s, ETI, 'N', 'S6', 'shared_basic', false, {}).error, 'forbidden', '本人以外は変えられない');
  s = ok(C.setShareConsent(s, ETI, 'S6', 'S6', 'shared_basic', false, {}));
  assert.equal(C.offerQuote(s, ETI, 'N', 'S6', 'shared_basic').status, 'withdrawn');
  s = ok(C.ensureCommerce(s) && { ok: true, state: C.ensureCommerce(s) });
  assert.equal(C.shareConsentOf(s, 'S6', 'shared_basic').status, 'off', '読み込み直しても OFF のまま');
});

test('T03 見積：未ログイン→login／未確認の購入者→age_buyer／確認後→eligible（税込1,000円・氷3/4）。自己購入はできない', () => {
  let s = fresh();
  assert.equal(C.offerQuote(s, ETI, '', 'S6', 'shared_basic').status, 'login');
  assert.equal(C.offerQuote(s, ETI, 'N', 'S6', 'shared_basic').reason, 'age_buyer');
  assert.equal(C.offerQuote(s, ETI, 'S6', 'S6', 'shared_basic').reason, 'self');
  s = ok(C.demoVerifyAge(s, 'N'));
  const q = C.offerQuote(s, ETI, 'N', 'S6', 'shared_basic');
  assert.equal(q.status, 'eligible'); assert.equal(q.priceJPY, 1000); assert.equal(q.taxIncluded, true);
  assert.deepEqual([q.bg.element, q.bg.stage, q.bg.already], ['cryo', 3, false]);
  assert.ok(q.chapters.length >= 3);
});

test('T04 注文は冪等。連打・同じキーで増えない。進行中は同じ注文を返す', () => {
  let s = ok(C.demoVerifyAge(fresh(), 'N'));
  const a = C.createOrder(s, ETI, 'N', 'S6', 'shared_basic', 'idem1'); s = ok(a);
  const b = C.createOrder(s, ETI, 'N', 'S6', 'shared_basic', 'idem1');
  const c = C.createOrder(s, ETI, 'N', 'S6', 'shared_basic', 'idem2');
  assert.equal(b.duplicate, true); assert.equal(c.duplicate, true); assert.equal(c.order.id, a.order.id);
  assert.equal(s.orders.length, 1); assert.equal(s.orders[0].env, 'test');
  assert.equal(C.offerQuote(s, ETI, 'N', 'S6', 'shared_basic').status, 'pending');
});

test('T05 決済通知：同じ通知は一度だけ。金額の不一致は納品せず要対応。環境違いは受けない', () => {
  let s = ok(C.demoVerifyAge(fresh(), 'N'));
  const o = C.createOrder(s, ETI, 'N', 'S6', 'shared_basic', 'k'); s = ok(o);
  const bad = C.paymentEvent(s, ETI, { id: 'e0', type: 'paid', order: o.order.id, amountJPY: 1, currency: 'JPY', env: 'test' });
  assert.equal(bad.error, 'amount_mismatch'); assert.equal(bad.state.reportAccess.length, 0);
  assert.equal(C.paymentEvent(s, ETI, { id: 'e1', type: 'paid', order: o.order.id, amountJPY: 1000, currency: 'JPY', env: 'live' }).error, 'env');
  const p1 = C.paymentEvent(s, ETI, { id: 'e2', type: 'paid', order: o.order.id, amountJPY: 1000, currency: 'JPY', env: 'test' }); s = ok(p1);
  const p2 = C.paymentEvent(s, ETI, { id: 'e2', type: 'paid', order: o.order.id, amountJPY: 1000, currency: 'JPY', env: 'test' });
  assert.equal(p2.duplicate, true);
  const p3 = C.paymentEvent(s, ETI, { id: 'e3', type: 'paid', order: o.order.id, amountJPY: 1000, currency: 'JPY', env: 'test' });
  assert.equal(ok(p3).reportAccess.length, 1, '別の通知でも二重に納品しない');
  assert.equal(s.bgGrants.length, 1);
});

test('T06 順番違い：入金前に共有が止まった注文は失効。後から入金が来たら返金の要対応（納品しない）', () => {
  let s = ok(C.demoVerifyAge(fresh(), 'N'));
  const o = C.createOrder(s, ETI, 'N', 'S6', 'shared_basic', 'k'); s = ok(o);
  s = ok(C.setShareConsent(s, ETI, 'S6', 'S6', 'shared_basic', false, {}));
  assert.equal(s.orders[0].status, 'expired');
  const p = C.paymentEvent(s, ETI, { id: 'e', type: 'paid', order: o.order.id, amountJPY: 1000, currency: 'JPY', env: 'test' });
  assert.equal(p.error, 'refund_due'); assert.equal(p.state.reportAccess.length, 0);
  assert.ok(C.reconcile(p.state, ETI, 0).alerts.some((x) => x.reason === 'refund_due'));
});

test('T07 納品と閲覧：購入時の版を保存。共有 OFF でも読める。ブロック・非公開・緊急停止では止まる。C（同じタイプ）の購入では透は読めない', () => {
  let { s } = buy(fresh(), ETI, 'N', 'S6');
  let r = C.readShared(s, ETI, 'N', 'S6', 'shared_basic');
  assert.ok(r.ok); assert.equal(r.chapters.length, ETI.people.S6.detail.length);
  assert.equal(C.readShared(s, ETI, 'S5', 'S6', 'shared_basic').error, 'not_owned', '買っていない人は読めない');
  assert.equal(C.readShared(s, ETI, 'N', 'B', 'shared_basic').error, 'not_owned', '同じタイプの別人の解析は読めない');
  const off = ok(C.setShareConsent(s, ETI, 'S6', 'S6', 'shared_basic', false, {}));
  assert.ok(C.readShared(off, ETI, 'N', 'S6', 'shared_basic').ok, '共有を止めても購入済みの版は読める');
  // 最新版で代用しない：本文が変わっても購入時の版を返す
  const st2 = storeWith('S6', ETI.people.S6.typeCode); st2.people.S6.detail[0].lines[0].text = '変更後';
  assert.notEqual(C.readShared(s, st2, 'N', 'S6', 'shared_basic').chapters[0].lines[0].text, '変更後');
  const stop = ok(C.setEmergencyStop(s, 'admin', 'S6', true));
  assert.equal(C.readShared(stop, ETI, 'N', 'S6', 'shared_basic').error, 'stopped');
  const un = JSON.parse(JSON.stringify(s)); un.people.S6.published = false;
  assert.equal(C.readShared(un, ETI, 'N', 'S6', 'shared_basic').error, 'unpublished');
  // 版が変わったら確認し直すまで新規販売しない
  assert.equal(C.shareNeedsReview(s, st2, 'S6', 'shared_basic'), true);
  assert.equal(C.offerQuote(s, st2, 'S5', 'S6', 'shared_basic').reason, 'needs_review');
});

test('T08 返金：その注文だけを無効にする。背景の上限もその注文の分だけ下がる', () => {
  let { s, order } = buy(fresh(), ETI, 'N', 'S6');
  assert.equal(C.bgCaps(s, 'N', []).cryo, 3);
  s = ok(C.adminRefund(s, 'admin', order.id));
  assert.equal(C.bgCaps(s, 'N', []).cryo, 1);
  assert.equal(C.readShared(s, ETI, 'N', 'S6', 'shared_basic').error, 'not_owned');
  assert.equal(C.adminRefund(s, 'N', order.id).error, 'forbidden');
});

test('T09 背景と紋章（§7 の表）：点灯は常に本人の段階。背景は元素ごとの上限まで。購入で自動装着しない', () => {
  // 未診断が氷の通常解析を購入 → 氷3・プレーン・点灯1
  let { s } = buy(fresh(), ETI, 'N', 'S6');
  let u = C.cardUnlock(s, 'N', [], 'cryo');
  assert.deepEqual([u.bgCap, u.ownStage, u.ownElement], [3, 1, '']);
  let cs = T.crestState('cryo', { code: '', tier: 0, bg: { cryo: 5 } }, D);
  assert.deepEqual([cs.markKey, cs.tier, cs.lit], ['plain', 5, 0]);
  // 風で診断済み（2/4）が雷の完全解析を購入 → 雷4・風の紋章・点灯2
  const old = C.SHARED_PRODUCTS.shared_full.priceJPY; C.SHARED_PRODUCTS.shared_full.priceJPY = 3000;
  try {
    const st = storeWith('S6', 'ELCT');
    let s2 = fresh(st); s2 = ok(C.setFlag(s2, 'admin', 'shared_full', true));
    s2 = ok(C.setShareConsent(s2, st, 'S6', 'S6', 'shared_basic', true, { confirmed: true, terms: C.SHARE_TERMS_VERSION }));
    s2 = ok(C.setShareConsent(s2, st, 'S6', 'S6', 'shared_full', true, { confirmed: true, terms: C.SHARE_TERMS_VERSION }));
    const b2 = buy(s2, st, 'S5', 'S6', 'shared_full'); s2 = b2.s;
    const caps = C.bgCaps(s2, 'S5', REC('風', 2));
    assert.deepEqual([caps.electro, caps.anemo], [4, 2]);
    const anemoCode = Object.keys(D.TYPES).find((k) => D.TYPES[k].element === 'anemo');
    cs = T.crestState('electro', { code: anemoCode, tier: 3, bg: { electro: 6, anemo: 3 } }, D);
    assert.deepEqual([cs.shape, cs.tier, cs.lit], ['anemo', 6, 3], '風の紋章・雷4/4の背景・点灯は本人の 2/4');
    // 風の完全解析を持つ人が雷の通常解析を購入 → 雷3・風4はそのまま・点灯4
    assert.deepEqual([C.bgCaps(s2, 'S5', REC('風', 4)).anemo, C.bgCaps(s2, 'S5', REC('風', 4)).electro], [4, 4]);
    const b3 = buy(ok(C.setFlag(fresh(st), 'admin', 'pilot_allowlist', true)), st, 'S9', 'S6', 'shared_basic');
    const c3 = C.bgCaps(b3.s, 'S9', REC('風', 4));
    assert.deepEqual([c3.electro, c3.anemo], [3, 4]);
    // 雷3を持つ人がもう一つ雷の通常解析を買う → 新しい背景は増えない（解放済みの表示）
    assert.equal(C.offerQuote(b3.s, st, 'S9', 'S6', 'shared_basic').status, 'owned');
    assert.equal(C.offerQuote(fresh(st), st, 'S9', 'S6', 'shared_basic', REC('雷', 3)).bg.already, true);
  } finally { C.SHARED_PRODUCTS.shared_full.priceJPY = old; }
  // 購入しても選んだ背景は勝手に変わらない
  assert.equal((s.bgChoice || {}).N, undefined);
  assert.equal(C.setBgChoice(s, 'N', 'N', [], 'cryo', 4).error, 'over_cap');
  s = ok(C.setBgChoice(s, 'N', 'N', [], 'cryo', 2));
  assert.equal(C.cardUnlock(s, 'N', [], 'cryo').bgStage, 2);
  // 相手が再診断・共有 OFF でも、購入時の元素の背景は残る
  const off = ok(C.setShareConsent(s, ETI, 'S6', 'S6', 'shared_basic', false, {}));
  assert.equal(C.bgCaps(off, 'N', []).cryo, 3);
  assert.equal(C.bgCaps(fresh(), 'N', []).cryo, 1, '全員1/4の背景は無料');
});

test('T10 つながり：開いただけでは既読にしない。表示した行だけ既読。件数は人数（未読とは別）', () => {
  let s = fresh();
  s.me = 'B';
  const before = C.connCounts(s, 'B');
  const rows = C.reactionLog(s, 'B', 'heart', 'in');
  assert.ok(rows.length > 0);
  {
    s = ok(C.markRowsSeen(s, 'B', [{ kind: 'heart', id: rows[0].id }]));
    const after = C.connCounts(s, 'B');
    assert.equal(after.hearts, before.hearts, '件数は変わらない');
    assert.equal(after.unreadHearts, Math.max(0, before.unreadHearts - 1));
  }
  const app = read('js/seien-app.js');
  assert.ok(!/markReactionsSeen\(s, s\.me\); \}\);   \/\/ 開いた時点で既読/.test(app), '一括既読は外した');
  assert.match(app, /IntersectionObserver/);
});

test('T11 仲間の解除：以前の相互スターでは再成立しない。話す：DM 不可なら DM を出さない', () => {
  let s = fresh();
  const comp = C.companionsOf(s, 'B');
  assert.ok(comp.length > 0);
  {
    const o = comp[0].id;
    s = ok(C.dissolveCompanion(s, 'B', o));
    assert.ok(!C.companionsOf(s, 'B').some((c) => c.id === o));
    assert.ok(!C.companionsOf(s, o).some((c) => c.id === 'B'));
  }
  assert.equal(C.dissolveCompanion(fresh(), 'B', 'B').error, 'not_found');
  const t = C.talkPlan(fresh(), 'B', 'S6');
  assert.ok(t.ok); assert.ok(t.line.length > 0); assert.ok(t.common.length <= 2);
  const s2 = fresh(); s2.people.S6.welcome = Object.assign({}, s2.people.S6.welcome, { dm: 'no' });
  assert.notEqual(C.talkPlan(s2, 'B', 'S6').contact, 'dm');
  assert.equal(C.TALK_LINES['ゲーム内撮影'], '今週どこかで、30分くらい景色を撮りに行きませんか？');
  // 今週の遊び方は7日で他人の画面から消える
  assert.equal(C.moodActive({ mood: { key: 'multi', day: '2026-12-01' } }, '2026-12-12'), false);
  assert.equal(C.moodActive({ mood: { key: 'multi', day: '2026-12-10' } }, '2026-12-12'), true);
  assert.equal(C.moodActive({ mood: { key: 'multi', day: '2026-12-10' } }, '2026-12-12'), true, '桁の揃っていない日付でも読む');
});

test('T12 計測：テストの操作とテスト注文は集計から外す。ゼロ件と失敗を区別。外部に出さない項目は記録しない', () => {
  let s = fresh();
  s = ok(C.logMetric(s, 'sample_open', 'N', { product: 'shared_basic', name: '透', text: '本文' }, '2026-12-12', true));
  assert.deepEqual(Object.keys(s.metricsLog[0].p), ['product'], '名前・本文は残さない');
  assert.equal(C.logMetric(s, 'unknown_event', 'N', {}, '2026-12-12').error, 'event');
  const ag = C.aggregateDaily(s, '2026-12-12');
  assert.ok(ag.ok);
  const csv = C.aggregateCsv(ag.report);
  assert.ok(typeof csv === 'string' && csv.length > 0);
  assert.equal(C.aggregateDaily({ metricsLog: null }, '2026-12-12').failed, true);
  assert.ok(C.SERVER_ONLY_EVENTS.includes('paid'));
  // 今日の星縁：同日の補充はしない・理由のタグは2つまで
  let st = fresh(); const d = '2026-12-12';
  const p1 = C.dailyPick(st, ETI, 'B', d); st = p1.state;
  const p2 = C.dailyPick(st, ETI, 'B', d);
  assert.equal((p2.pick || {}).id, (p1.pick || {}).id);
  if (p2.pick) assert.ok((p2.pick.chips || []).length <= 2);
});

test('R36 カード：保存済みの playDerived は normalize で保つ（v6.1：遊び方からタグへの自動追加はしない）', () => {
  const s = T.normalizeState({ tags: ['世界探索', '読書'], play: ['世界探索'], playDerived: ['世界探索', '存在しない'] }, D);
  assert.deepEqual(s.playDerived, ['世界探索']);
  const studio = read('js/traveler-studio.js');
  assert.doesNotMatch(studio, /st\.playDerived\.push\(it\.key\)/, 'v6.1：自動追加・自動解除をやめる');
  assert.match(studio, /ed_traveler_unlock_v1/);
  assert.match(studio, /試着中/);
});

test('R36 画面：共有の文言・確認ボタン・購入画面の項目・自動送信しない案内', () => {
  const app = read('js/seien-app.js');
  assert.ok(app.includes('診断レポートを通じて、あなたの考え方や、大切にしていることを伝えられます。共有したいレポートを選ぶと、プロフィールを見られる星縁の会員が購入できます。旅の仲間以外も対象です。'));
  assert.ok(app.includes('この内容で共有して保存') && app.includes('共有せず保存'));
  for (const k of ['対象', '商品', '総額', '特典', '読めなくなる時', '返金・問い合わせ', 'ほかの商品']) assert.ok(app.includes("['" + k + "'"), k);
  assert.ok(app.includes('購入しても、相手に通知は届きません'));
  // 第2版：紹介が空の日は、次にできることを1つ先に（紹介の対象外なら設定、届いたスターがあればそれ、なければ共有）
  assert.ok(app.includes('今日は新しい紹介がありません') && app.includes('紹介の設定を見る') && app.includes('届いたスターを見る') && app.includes('プロフィールを共有') && app.includes('遊び方を更新'));
  assert.ok(app.includes('決済を確認しています') && app.includes('問い合わせ番号'));
});

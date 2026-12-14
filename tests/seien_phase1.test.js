// 星縁（仮）第1段階：公開範囲の分離・証（既存エンブレム）・ETI 35タイプ別の特性レポート（js/seien-core.js・js/seien-type-report.js）
// 実DB・実決済は未接続。模擬の状態で、権限・段階・重複課金の防止を確かめる。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/seien-core.js');
const TR = require('../js/seien-type-report.js');
const TD = require('../js/traveler-data.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const fresh = () => C.initialState(demo, { sessionId: 't', profiles });
const recs = (id) => profiles.records[id] || [];

test('P1-01 第2段階の機能は既定で出さない。確認用の切替でだけ出る（コードは残す）', () => {
  let s = fresh();
  for (const k of C.PHASE1) assert.equal(C.featureOn(s, k), true, k);
  for (const k of C.PHASE2) assert.equal(C.featureOn(s, k), false, k);
  s = C.setPhase2Preview(s, true).state;
  for (const k of C.PHASE2) assert.equal(C.featureOn(s, k), true, k);
  assert.equal(C.featureOn(s, 'unknown'), false);
  // 第2段階の判断（個別ETI・月額など）は消していない
  for (const fn of ['etiStartPurchase', 'subscribe', 'advancedSearch', 'readResonance', 'pray']) assert.equal(typeof C[fn], 'function', fn);
});

test('P1-02 証の段階は既存の購入状態から自動で決まる（追加の課金なし）', () => {
  const b = Object.fromEntries(recs('B').map((r) => [r.id, C.proofTier(r)]));
  assert.deepEqual(b, { r2: 'analyzed', r3: 'complete', r4: 'diagnosed' });
  // complete だけ立っていても解析がなければ完全解析にしない
  assert.equal(C.proofTier({ insight: false, complete: true }), 'diagnosed');
  assert.equal(C.PRODUCTS.self_insight.priceJPY, 1000);
  assert.equal(C.PRODUCTS.self_complete.priceJPY, 3000);
  assert.equal(C.PRODUCTS.jagan_insight.priceJPY, 1000);
});

test('P1-03 本人が選んだ証だけを公開。本人は全件、他の人は公開分だけ。非公開・停止・ブロック中は出さない', () => {
  let s = fresh();
  assert.deepEqual(C.proofsFor(s, 'A', 'B', recs('B')).map((x) => x.record).sort(), ['r2', 'r3']);
  assert.deepEqual(C.proofsFor(s, null, 'B', recs('B')).map((x) => x.record).sort(), ['r2', 'r3']);
  const own = C.proofsFor(s, 'B', 'B', recs('B'));
  assert.equal(own.length, 3);
  assert.equal(own.find((x) => x.record === 'r4').public, false);
  // 他人は変えられない・自分の記録にないものは選べない
  assert.equal(C.setProofPublic(s, 'A', 'B', recs('B'), 'r4', true).error, 'forbidden');
  assert.equal(C.setProofPublic(s, 'B', 'B', recs('B'), 'r1', true).error, 'not_found');
  s = C.setProofPublic(s, 'B', 'B', recs('B'), 'r4', true).state;
  s = C.setProofPublic(s, 'B', 'B', recs('B'), 'r2', false).state;
  assert.deepEqual(C.proofsFor(s, 'A', 'B', recs('B')).map((x) => x.record).sort(), ['r3', 'r4']);
  // 同じものを二重に入れない
  s = C.setProofPublic(s, 'B', 'B', recs('B'), 'r4', true).state;
  assert.equal(s.proofPublic.B.filter((x) => x === 'r4').length, 1);
  const blocked = C.block(s, 'B', 'A').state;
  assert.deepEqual(C.proofsFor(blocked, 'A', 'B', recs('B')), []);
  const hidden = JSON.parse(JSON.stringify(s)); hidden.people.B.published = false;
  assert.deepEqual(C.proofsFor(hidden, 'A', 'B', recs('B')), []);
  assert.equal(C.proofsFor(hidden, 'B', 'B', recs('B')).length, 3);
  assert.deepEqual(C.proofsFor(s, 'A', 'S4', recs('S4')), []);
});

test('P1-04 証から自分の診断・既存の解析商品へ進める（自分の記録の段階で行き先が変わる）', () => {
  const pf = { kind: 'element' }, pj = { kind: 'jagan' };
  assert.equal(C.proofNextStep(pf, []).step, 'diagnose');
  assert.equal(C.proofNextStep(pj, recs('A')).step, 'diagnose');
  assert.deepEqual(C.proofNextStep(pf, [{ kind: 'eti', insight: false }]), { step: 'analyze', kind: 'element', product: 'self_insight', priceJPY: 1000 });
  assert.deepEqual(C.proofNextStep(pf, recs('A')), { step: 'complete', kind: 'element', product: 'self_complete', priceJPY: 3000 });
  assert.equal(C.proofNextStep(pj, [{ kind: 'jagan', insight: false }]).product, 'jagan_insight');
  assert.equal(C.proofNextStep(pf, recs('B')).step, 'done');
});

test('P1-05 ETI特性レポート：公開しているタイプだけ・500円・テスト決済で確定・同じタイプは二重に買えない', () => {
  let s = fresh();
  const o = C.typeReportOffer(s, 'A', 'S6');
  assert.deepEqual([o.code, o.sellable, o.owned, o.priceJPY], ['CRCT', true, false, 500]);
  assert.equal(C.typeReportOffer(s, 'A', 'S4').reason, 'hidden');
  assert.equal(C.typeReportOffer(s, 'A', 'C').reason, 'hidden');
  assert.equal(C.typeReportOffer(s, null, 'S6').needsLogin, true);
  assert.equal(C.typeReportStart(s, null, 'S6').error, 'auth');

  let r = C.typeReportStart(s, 'A', 'S6', 'op1'); s = r.state;
  assert.equal(r.purchase.amountJPY, 500);
  assert.equal(C.typeReportStart(s, 'A', 'S6', 'op2').pending, true);
  assert.equal(C.canReadTypeReport(s, 'A', 'CRCT'), false);
  assert.equal(C.typeReportConfirm(s, r.purchase.id, 'e1', 980).error, 'amount_mismatch');
  s = C.typeReportConfirm(s, r.purchase.id, 'e1', 500).state;
  assert.equal(C.canReadTypeReport(s, 'A', 'CRCT'), true);
  assert.equal(C.typeReportConfirm(s, r.purchase.id, 'e1', 500).duplicate, true);
  // 同じタイプの別の人（澪も透徹者）からは買えない
  assert.equal(C.typeReportOffer(s, 'A', 'B').owned, true);
  assert.equal(C.typeReportStart(s, 'A', 'B', 'op3').error, 'owned');
  // 別の手続きが残っていて後から確定した時は、二重の請求として返金扱い
  const s2 = JSON.parse(JSON.stringify(s));
  s2.typeReports.push({ id: 'tr_x', buyer: 'A', typeCode: 'CRCT', via: 'B', status: 'pending', amountJPY: 500 });
  const d = C.typeReportConfirm(s2, 'tr_x', 'e9', 500);
  assert.equal(d.error, 'owned'); assert.equal(d.purchase.status, 'refund_due');
  assert.equal(d.state.typeReports.filter((x) => x.buyer === 'A' && x.typeCode === 'CRCT' && x.status === 'paid').length, 1);
  // 別のタイプは別に買える
  assert.equal(C.typeReportStart(s, 'A', 'S1', 'op4').ok, true);
  assert.deepEqual(C.typeReportsOf(s, 'A'), ['CRCT']);
});

test('P1-06 相手が後でタイプを非公開にしても、購入者はタイプ共通のレポートを読める。新しい購入は止まる', () => {
  let s = fresh();
  const r = C.typeReportStart(s, 'A', 'S6', 'op'); s = C.typeReportConfirm(r.state, r.purchase.id, 'e', 500).state;
  s = C.setEtiConsent(s, 'S6', 'S6', 'show', false).state;
  assert.equal(C.canReadTypeReport(s, 'A', 'CRCT'), true);
  assert.equal(C.typeReportOffer(s, 'S1', 'S6').reason, 'hidden');
  assert.equal(C.typeReportStart(s, 'S1', 'S6').ok, false);
  // ブロック中・キャンセル
  const bl = C.block(fresh(), 'S6', 'A').state;
  assert.equal(C.typeReportOffer(bl, 'A', 'S6').reason, 'blocked');
  let c = C.typeReportStart(fresh(), 'A', 'S1', 'o');
  assert.equal(C.typeReportCancel(c.state, c.purchase.id, 'B').error, 'forbidden');
  assert.equal(C.typeReportCancel(c.state, c.purchase.id, 'A').ok, true);
});

test('P1-07 35タイプすべてに5章。タイプ名は既存のものと同じ。本人のデータを受け取らず、同じタイプなら同じ文章', () => {
  const codes = TR.allCodes();
  assert.equal(codes.length, 35);
  for (const code of codes) {
    assert.ok(TD.TYPES[code], code);
    const a = TR.build(code, TD.TYPES), b = TR.build(code, TD.TYPES);
    assert.deepEqual(a, b);
    assert.equal(a.name, TD.TYPES[code].name);
    assert.deepEqual(a.chapters.map((c) => c.title), ['性格・思考の特徴', '大切にする価値観', '人間関係・距離感', 'コミュニケーション', 'より良い関わり方']);
    const flat = a.lead + a.chapters.map((c) => c.lines.join('')).join('');
    assert.ok(!/undefined|null|NaN/.test(flat), code);
    assert.ok(!/[0-9０-９]/.test(flat), code + ' に数値');
    assert.equal(a.disclaimer, '公開されたETIタイプの共通特性を解説するレポートです。本人固有の非公開診断データは含みません。');
  }
  assert.equal(TR.build.length, 2);
  assert.equal(TR.build('XXXX', TD.TYPES), null);
  assert.equal(TR.PRICE_JPY, C.PRODUCTS.eti_type_report.priceJPY);
  // 予告には本文を入れない
  const pv = TR.preview('CRCT', TD.TYPES);
  assert.ok(!('lines' in pv) && pv.chapters.length === 5);
});

test('P1-08 計測の新しい項目は、許可した値だけを送る', () => {
  assert.deepEqual(C.eventPayload('type_report_purchase', { product: 'eti_type_report', value_jpy: 500, typeCode: 'CRCT', buyer: 'A' }), { name: 'type_report_purchase', params: { product: 'eti_type_report', value_jpy: 500 } });
  assert.deepEqual(C.eventPayload('proof_view', { kind: 'element', tier: 'complete', record: 'r3' }).params, { kind: 'element', tier: 'complete' });
});

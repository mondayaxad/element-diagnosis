// 星縁（仮）v5：ETI情報・相性解析・月額・相互リンク・安全・証・装飾の判断（js/seien-core.js・js/seien-eti.js）。
// 指示書 v5 の受入試験 04〜11 のうち、状態だけで確かめられるもの。実DB・実決済は未接続（ここでは模擬の状態で確かめる）。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../js/seien-core.js');
const Eti = require('../js/seien-eti.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const store = require('../assets/seien/eti-demo.json');
const fresh = () => C.initialState(demo, { sessionId: 't', profiles });
const pay = (s, r) => C.etiConfirm(s, store, r.purchase.id, 'evt_' + r.purchase.id, r.purchase.amountJPY);

test('04 同じタイプ（透徹者）の澪と透で、文章が理由つきで変わる。同じデータなら同じ文章。数値・生回答・DTIなし', () => {
  const b = store.people.B, t = store.people.S6;
  assert.equal(b.typeCode, 'CRCT'); assert.equal(t.typeCode, 'CRCT');
  assert.notEqual(b.free.intro, t.free.intro);
  const flat = (p) => p.detail.concat(p.deep).map((c) => c.lines.map((l) => l.text).join('')).join('');
  assert.notEqual(flat(b), flat(t));
  const vb = b.detail.find((c) => c.id === 'values').lines.map((l) => l.basis.join()).join();
  const vt = t.detail.find((c) => c.id === 'values').lines.map((l) => l.basis.join()).join();
  assert.notEqual(vb, vt, '違いには根拠（重視する価値）がつく');
  // 再現性：同じ入力から同じ文章
  const rec = { name: '澪', typeCode: 'CRCT', diagnosisVersion: 'ETI-2.0', source: 'diagnosis', scores: { personality: { O: 50, C: 70, E: 20, A: 55, N: 80 }, style: { AGY: 30, REL: 60, ROL: 70, REF: 85, AUT: 70 }, valuesCentered: { SD: 0, ST: -0.5, HE: -0.2, AC: -0.3, PO: -0.8, SE: 0.6, CO: 0.4, TR: 0.1, BE: 0.8, UN: 0.2 } } };
  assert.deepEqual(Eti.build(rec), Eti.build(rec));
  // 配る文章に数値・生回答・DTI・N（情緒）の言葉が入らない
  const raw = fs.readFileSync(path.join(__dirname, '../assets/seien/eti-demo.json'), 'utf8');
  assert.ok(!/"answers"|"Q0\d\d"|"display"|"centered"|"mean"/.test(raw));
  assert.ok(!/\d+(\.\d+)?\s*(%|点|％)/.test(raw), '百分率・点数なし');
  assert.ok(!/邪眼|DTI|不安|神経症|情緒/.test(raw));
  // 境界付近は断定しない
  const edge = Eti.build(Object.assign({}, rec, { scores: Object.assign({}, rec.scores, { personality: { O: 63, C: 50, E: 50, A: 50, N: 50 } }) }));
  assert.ok(edge.detail.find((c) => c.id === 'traits').lines[0].text.startsWith('場面によっては'));
});

test('05 未診断・自己選択・旧版・欠損・同意なし・年齢不明・非公開・ブロックでは販売も配信もしない', () => {
  let s = fresh();
  const q = (sub, st = s) => C.etiQuote(st, store, 'A', sub, 'eti_insight');
  assert.equal(q('C').error, 'self_selected', '紫苑：自分で選んだタイプ');
  assert.equal(q('S8').error, 'old_version', '楓：旧版の診断');
  assert.equal(q('S4').error, 'missing', '岳：個別の文章がない（同意もない）');
  assert.equal(q('B').error, 'consent', '澪：有料の提供に未同意（初期状態）');
  assert.equal(q('S3').error, 'age', '芽依：年齢が確認できない');
  assert.equal(Eti.checkInput(null), 'no_diagnosis');
  assert.equal(Eti.checkInput({ source: 'diagnosis', diagnosisVersion: 'ETI-2.0', scores: { personality: {}, style: {}, valuesCentered: {} } }), 'missing');
  assert.ok(q('S6').ok);
  s = C.setOwnerFlags(s, 'S6', 'S6', { published: false }).state;
  assert.equal(q('S6', s).error, 'unpublished');
  s = fresh();
  s = C.block(s, 'S6', 'A').state;
  assert.equal(q('S6', s).error, 'blocked');
  // 未成年は有料の提供に同意できない
  s = fresh(); s.eti.people.B.adult = false;
  assert.equal(C.setEtiConsent(s, 'B', 'B', 'paid', true, s.eti.consentVersion).error, 'age');
});

test('本人の同意：初期は未同意。古い文言の版では同意できない。表示をやめると上に乗る許可も止まる。記録が残る', () => {
  let s = fresh();
  assert.equal(C.etiStatus(s, store, 'B', 'A').reason, 'consent');
  assert.equal(C.setEtiConsent(s, 'B', 'B', 'paid', true, 'OLD').error, 'version');
  assert.equal(C.setEtiConsent(s, 'A', 'B', 'paid', true, s.eti.consentVersion).error, 'forbidden');
  s = C.setEtiConsent(s, 'B', 'B', 'paid', true, s.eti.consentVersion).state;
  assert.ok(C.etiStatus(s, store, 'B', 'A').sellable);
  s = C.setEtiConsent(s, 'B', 'B', 'show', false).state;
  assert.equal(s.eti.people.B.consent.paid, false);
  assert.equal(s.eti.people.B.consent.intro, false);
  assert.equal(C.publicProfile(s, 'B').diagnosis, null, 'タイプも出さない');
  assert.equal(s.consentEvents.length, 2);
  // 本人は無料で全文を確認できる（同意していなくても）
  const self = C.readEti(fresh(), store, 'B', 'B');
  assert.ok(self.ok && self.self && self.chapters.length === 11);
});

test('06 同意済みの相手の ETI情報を、相互リンクなしで買える。再購入の防止・詳細→完全の差額・別人の権限は混ざらない', () => {
  let s = fresh();
  assert.equal(C.isLinked(s, 'B', 'S6'), false);
  let r = C.etiStartPurchase(s, store, 'B', 'S6', 'eti_insight', 'op1');
  assert.ok(r.ok); assert.equal(r.purchase.amountJPY, 980);
  s = pay(r.state, r).state;
  assert.equal(C.etiOwned(s, 'B', 'S6'), 'eti_insight');
  assert.equal(C.etiQuote(s, store, 'B', 'S6', 'eti_insight').error, 'owned');
  let v = C.readEti(s, store, 'B', 'S6');
  assert.equal(v.chapters.length, 6); assert.equal(v.locked.deep.length, 5);
  const up = C.etiQuote(s, store, 'B', 'S6', 'eti_deep');
  assert.equal(up.totalJPY, 1000); assert.ok(up.upgrade);
  r = C.etiStartPurchase(s, store, 'B', 'S6', 'eti_deep', 'op2');
  s = pay(r.state, r).state;
  assert.equal(C.readEti(s, store, 'B', 'S6').chapters.length, 11);
  assert.equal(C.etiQuote(s, store, 'B', 'S6', 'eti_deep').error, 'owned');
  // 別の人物には権限が及ばない
  const other = C.readEti(s, store, 'B', 'S1');
  assert.equal(other.tier, ''); assert.equal(other.chapters.length, 0);
  // 別の購入者にも及ばない
  assert.equal(C.readEti(s, store, 'A', 'S6').chapters.length, 0);
  // ロック中は章の名前と説明だけ（本文は入らない）
  const lockedJson = JSON.stringify(C.readEti(fresh(), store, 'B', 'S6'));
  assert.ok(!lockedJson.includes(store.people.S6.detail[1].lines[0].text));
});

test('07 撤回・公開停止の直後は買えず、本文も止まる。決済途中の撤回は返金対象にする。二重押し・通知の再送は1回だけ', () => {
  let s = fresh();
  let r = C.etiStartPurchase(s, store, 'B', 'S1', 'eti_insight', 'op1');
  s = r.state;
  assert.ok(C.etiStartPurchase(s, store, 'B', 'S1', 'eti_insight', 'op1').pending, '二重押しは同じ手続き');
  s = pay(s, r).state;
  assert.ok(pay(s, r).duplicate, '通知の再送は1回だけ');
  assert.equal(C.etiConfirm(s, store, r.purchase.id, 'evt_x', 1).error, 'amount_mismatch');
  s = C.setEtiConsent(s, 'S1', 'S1', 'paid', false).state;
  assert.equal(C.etiQuote(s, store, 'A', 'S1', 'eti_insight').error, 'consent');
  const v = C.readEti(s, store, 'B', 'S1');
  assert.ok(v.withdrawn && v.chapters.length === 0 && /返金/.test(v.refundNote));
  // 決済の途中で撤回
  s = fresh();
  r = C.etiStartPurchase(s, store, 'B', 'S5', 'eti_insight', 'opx');
  s = C.setEtiConsent(r.state, 'S5', 'S5', 'paid', false).state;
  const c = pay(s, r);
  assert.equal(c.error, 'withdrawn'); assert.equal(c.purchase.status, 'refund_due');
});

test('08 月額：会員だけが高度な検索を使える。候補は同意・成年・ブロックで絞る。理由は観察できる事実と診断の傾向を分ける。日本時間で1日1件', () => {
  let s = fresh();
  assert.equal(C.advancedSearch(s, store, 'B', 'similar').error, 'member');
  s = C.subscribe(s, 'B', '2026-12-08', 'sub1').state;
  assert.ok(C.subscribe(s, 'B', '2026-12-08', 'sub1').duplicate);
  const sim = C.advancedSearch(s, store, 'B', 'similar', { day: '2026-12-08' });
  assert.ok(sim.ok && sim.total > 0);
  const ids = sim.results.map((x) => x.profile.id);
  assert.ok(!ids.includes('S3'), '年齢不明は推薦しない');
  assert.ok(!ids.includes('C') && !ids.includes('S4') && !ids.includes('S8'), '同意なし・自己選択・旧版は出ない');
  assert.ok(sim.results.every((x) => x.diagnosisReasons.length > 0 && Array.isArray(x.observedReasons)));
  assert.ok(!/\d+\s*%/.test(JSON.stringify(sim)));
  assert.ok(C.advancedSearch(s, store, 'B', 'complement', { day: '2026-12-08' }).ok);
  const blocked = C.block(s, 'B', ids[0]).state;
  assert.ok(!C.advancedSearch(blocked, store, 'B', 'similar', { day: '2026-12-08' }).results.some((x) => x.profile.id === ids[0]));
  // 空の結果
  assert.equal(C.advancedSearch(s, store, 'B', 'similar', { day: '2026-12-08', page: 9 }).results.length, 0);
  // 1日1件：同じ日に2人目は不可。翌日（日本時間）は可。単品購入済みは消費しない。同じ組は二重に消費しない
  let u = C.memberUnlock(s, 'B', 'A', '2026-12-08');
  assert.ok(u.ok && u.consumed); s = u.state;
  assert.ok(C.memberUnlock(s, 'B', 'A', '2026-12-08').already);
  assert.equal(C.memberUnlock(s, 'B', 'S1', '2026-12-08').error, 'daily_limit');
  assert.ok(C.memberUnlock(s, 'B', 'S1', '2026-12-09').consumed);
  assert.ok(C.readResonance(s, 'B', 'A').ok);
  assert.equal(C.tokyoDay(new Date('2026-12-08T15:30:00Z')), '2026-12-09', 'UTC 15:30 は日本の翌日');
  // 解約：期間の終わりまでは使える
  s = C.cancelSubscription(s, 'B').state;
  assert.ok(C.isMember(s, 'B', '2026-12-20')); assert.ok(!C.isMember(s, 'B', '2027-01-08'));
  // 保存検索は5件まで、同じ条件は重ねない
  let t = s;
  t = C.saveSearch(t, 'B', { mode: 'similar' }).state;
  assert.ok(C.saveSearch(t, 'B', { mode: 'similar' }).duplicate);
});

test('09 相互ハート＝相互リンク（リンク限定の項目が見える）。相互スター＝旅の仲間。解除・ブロックで限定閲覧が止まる', () => {
  let s = fresh();
  s = C.setProfile(s, 'A', 'A', { visibility: { links: 'linked' } }, profiles.options).state;
  assert.deepEqual(C.publicProfile(s, 'A', 'B').links, []);
  s = C.sendHeart(s, 'B', 'A', '2026-12-08').state;
  assert.equal(C.isLinked(s, 'A', 'B'), false, '片方向では成立しない');
  s = C.sendHeart(s, 'A', 'B', '2026-12-08').state;
  assert.ok(C.isLinked(s, 'A', 'B'));
  assert.ok(C.publicProfile(s, 'A', 'B').links.length > 0);
  assert.equal(C.publicProfile(s, 'A', 'B').relation, 'linked');
  const un = C.unlink(s, 'B', 'A').state;
  assert.deepEqual(C.publicProfile(un, 'A', 'B').links, []);
  // ブロック：プロフィールが見えず、ハート・スター・購入もできない。旅の仲間も止まる
  s = C.sendStar(s, 'B', 'A', 'x1').state; s = C.sendStar(s, 'A', 'B', 'x2').state;
  assert.ok(C.isMutual(s, 'A', 'B'));
  s = C.grant(s, 'A', 'B', 'age').state;
  const b = C.block(s, 'A', 'B').state;
  assert.equal(C.publicProfile(b, 'A', 'B'), null);
  assert.equal(C.isMutual(b, 'A', 'B'), false);
  assert.deepEqual(C.disclosedTo(b, 'B', 'A'), {});
  assert.equal(C.sendHeart(b, 'B', 'A', '2026-12-09').error, 'blocked');
  assert.equal(C.quote(b, 'B', 'A').error, 'blocked');
  // 通報：理由が必要。通報者は相手に出さない。運営の非表示で公開が止まる
  let r = C.reportAbuse(s, 'B', 'S1', 'spam', '勧誘', 'r1');
  assert.ok(r.ok);
  const rid = r.state.abuseReports[0].id;
  assert.equal(C.reportAbuse(s, 'B', 'S1', 'x').error, 'reason');
  const h = C.adminAction(r.state, rid, 'hide').state;
  assert.ok(!JSON.stringify(C.reportsAbout(h, 'S1')).includes('"B"'));
  assert.equal(C.publicProfile(h, 'S1'), null);
  // 招待を受け付けない
  const off = C.setInviteOff(s, 'A', true).state;
  assert.equal(C.sendInvite(off, 'B', 'A', { purpose: '探索', slot: '21時' }).error, 'invites_off');
});

test('10 証は1回だけ。称号は3・5種類（10・15種類は未実装で到達不可）。装飾は所有・会員の時だけ使える。記念抽選は1回・重複は欠片', () => {
  let s = fresh();
  ['element', 'element', 'creation', 'resonance'].forEach((b) => { s = C.awardBadge(s, 'B', b).state; });
  assert.equal(C.badgesOf(s, 'B').length, 3);
  assert.equal(C.titleOf(s, 'B'), '星の旅人');
  assert.ok(C.TITLES.filter((t) => t.n >= 10).every((t) => t.unreachable));
  assert.equal(C.setBadgeDisplay(s, 'B', ['element', 'creation', 'resonance', 'abyss']).display.length, 3);
  assert.equal(C.equip(s, 'B', 'frame-silver').error, 'not_owned');
  s = C.buyCosmetic(s, 'B', 'frame-silver', 'c1').state;
  assert.equal(C.buyCosmetic(s, 'B', 'frame-silver', 'c2').error, 'owned');
  assert.ok(C.equip(s, 'B', 'frame-silver').ok);
  assert.equal(C.buyCosmetic(s, 'B', 'theme-member').error, 'not_for_sale');
  assert.equal(C.equip(s, 'B', 'theme-member').error, 'not_owned');
  const m = C.subscribe(s, 'B', C.tokyoDay()).state;
  assert.ok(C.equip(m, 'B', 'theme-member').ok);
  // 抽選：確率の合計は100、1回だけ
  assert.equal(C.DRAW.pool.reduce((a, x) => a + x.rate, 0), 100);
  const d = C.pray(s, 'B', 5);
  assert.equal(d.item, 'frame-stardust');
  assert.equal(C.pray(d.state, 'B', 5).error, 'used');
  // 重複は欠片（所有済みの見本を作って確かめる）
  let t = fresh(); t.cosmetics.push({ who: 'B', id: 'frame-stardust', via: 'draw' });
  const dup = C.pray(t, 'B', 5);
  assert.ok(dup.duplicate); assert.equal(dup.shards, 1);
  assert.equal(C.exchangeShards(dup.state, 'B', 'bg-aurora').error, 'shards');
  // 有料の回数追加は存在しない
  assert.ok(!('priceJPY' in C.DRAW));
});

test('計測：決めたイベント名と許可した項目だけ（本文・相手の ID・数値の結果は送らない）', () => {
  assert.equal(C.eventPayload('unknown', {}), null);
  const e = C.eventPayload('eti_purchase', { product: 'eti_insight', value_jpy: 980, subject: 'S6', text: '本文' });
  assert.deepEqual(e, { name: 'eti_purchase', params: { product: 'eti_insight', value_jpy: 980 } });
});

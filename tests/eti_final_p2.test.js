// ETI 最終仕様（2026-12-24）P2：旅人カード（図11）・テスト環境の共有・切り戻し（02_TEST.csv の T20・T39〜T42・T44・T50）
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite, hasBrowser } = require('./support/eti_site.js');

let S;
test.before(async () => { S = await startSite(); });
test.after(async () => { if (S) await S.close(); });
const skip = () => (hasBrowser ? false : 'playwright がありません');
const stored = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('ed_traveler_card_v1') || 'null'));
const toCard = async (p) => { await p.click('#etiCardBtn'); await p.waitForFunction(() => document.querySelector('#etiStart') && !document.querySelector('#etiStart').hidden); };
const TYPE = (p) => p.evaluate(() => document.querySelector('#etiTitle') && JSON.parse(sessionStorage.getItem('ed_traveler_eti_v1')).code);
const CARD = { v: 1, theme: 'silver', accent: 'pyro', sample: false, name: '架空の旅人', oshi: ['タルタリヤ', '鍾離'], ar: '58', timeShow: true, timeStart: '21:00', timeEnd: '23:00', bio: '寄り道しながら', battle: [], tags: [], favorites: ['pyro'], play: [] };
const seed = (c) => `if (!sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); localStorage.setItem('ed_traveler_card_v1', ${JSON.stringify(JSON.stringify(c))}); }`;

test('T39：結果から、名前だけで画像を保存できる。見本の値を持ち込まず、登録・記録・公開・投稿は起きない。渡すのは4文字のタイプだけ', { skip: skip() }, async () => {
  const p = await S.result();
  const api = p.__calls.length;
  await toCard(p);
  assert.match(await p.innerText('#etiTitle'), /の印を、あなたの名刺に。$/);
  assert.equal(await p.inputValue('#etiName'), '', '架空の名前を入れない');
  assert.equal(await p.locator('#etiSave').isDisabled(), true);
  assert.match(await p.evaluate(() => sessionStorage.getItem('ed_traveler_eti_v1')), /^\{"code":"[A-Z]{4}"\}$/);
  const type = await TYPE(p);
  await p.fill('#etiName', '夜の旅人');
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('#etiSave')]);
  assert.match(d.suggestedFilename(), /\.png$/);
  const c = await stored(p);
  assert.deepEqual([c.name, c.sample, c.oshi, c.ar, c.bio, c.eti.code], ['夜の旅人', false, [], '', '', type]);
  assert.equal(p.__calls.slice(api).filter((x) => /save|register|apply|upload|publish/.test(JSON.stringify(x))).length, 0);
  assert.equal(await p.getAttribute('#etiPage', 'href'), '/seien#/setup');
  assert.match(await p.innerText('.eti-sc'), /推しの理由や、一緒に遊べる時間も伝えられるプロフィールを作れます。[\s\S]*無料で自分のページを作る[\s\S]*公開前に内容を確認できます。/);
  assert.deepEqual(p.__errors, []);
  await p.context().close();
});

test('T40：「写真や好きなキャラを追加する」は今の編集画面へ。閉じても同じ結果に戻り、下書きは残る', { skip: skip() }, async () => {
  const p = await S.result();
  const url = p.url();
  await toCard(p);
  await p.fill('#etiName', '夜の旅人');
  await p.click('#etiMore');
  assert.equal(await p.locator('#etiStart').isVisible(), false);
  assert.equal(await p.locator('#name').isVisible(), true);
  assert.equal(await p.inputValue('#name'), '夜の旅人');
  await p.waitForTimeout(400);
  await p.click('#backLink');
  await p.waitForSelector('#etiCardBtn');
  assert.equal(p.url(), url);
  assert.equal(await p.innerText('#etiCardBtn'), 'この結果をカードで試す');
  assert.equal((await stored(p)).name, '夜の旅人');
  await p.context().close();
});

test('T41：既にカードがある人は見比べてから。やめると何も変わらず、更新しても変わるのは印と元素の色だけ', { skip: skip() }, async () => {
  const p = await S.result({ init: seed(CARD) });
  await toCard(p);
  const before = await stored(p);
  assert.equal(await p.locator('#etiTrial').isVisible(), true);
  assert.equal(await p.locator('#etiSave').isVisible(), false, '決める前は保存・ページ作成を出さない');
  const shot = () => p.evaluate(() => document.querySelector('#card').toDataURL().length + ':' + document.querySelector('#card').toDataURL().slice(-4000));
  await p.waitForTimeout(500); const neu = await shot();
  await p.click('#etiNow'); await p.waitForTimeout(500); const now = await shot();
  assert.notEqual(neu, now, '切り替えで見た目が変わる');
  await p.waitForTimeout(400);
  assert.deepEqual(await stored(p), before, '見比べている間は保存しない');
  await p.click('#etiCancel');
  await p.waitForSelector('#etiCardBtn');
  assert.deepEqual(await stored(p), before);
  await toCard(p);
  await p.click('#etiApply');
  const after = await stored(p);
  assert.equal(after.eti.code, await TYPE(p));
  for (const k of ['name', 'theme', 'oshi', 'ar', 'timeStart', 'timeEnd', 'timeShow', 'bio', 'favorites', 'battle', 'tags', 'play']) assert.deepEqual(after[k], before[k] === undefined ? after[k] : before[k], k);
  assert.equal(await p.locator('#etiSave').isVisible(), true);
  await p.context().close();
});

test('T42：私の記録から来た時は私の記録へ戻る。外の URL や知らない経路は戻り先にしない', { skip: skip() }, async () => {
  for (const [back, want, label] of [['/mypage#records', /\/mypage#records$/, '私の記録に戻る'], ['https://example.com/', null, '結果に戻る'], ['/mypage#records?x=1', null, '結果に戻る']]) {
    const p = await S.open('/traveler?eti=1', { init: `sessionStorage.setItem('ed_traveler_eti_v1', ${JSON.stringify(JSON.stringify({ code: 'HYBW', back }))})` });
    await p.waitForSelector('#etiStart:not([hidden])');
    assert.equal((await p.innerText('#backText')).trim(), label);
    if (want) { await p.click('#backLink'); await p.waitForURL(want); }
    await p.context().close();
  }
});

test('T44・T20：テスト環境の X 共有は外へ出ない（投稿文を画面に出すだけ）。画像を作れない時は投稿画面も出さない', { skip: skip() }, async () => {
  const p = await S.result({ init: seed(CARD) });
  await toCard(p); await p.click('#etiApply'); await p.click('#etiMore');
  await p.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; navigator.canShare = undefined; });
  await p.evaluate(() => document.querySelector('#xShare').click());
  await p.waitForSelector('dialog.eds-sim');
  assert.deepEqual(await p.evaluate(() => window.__opened), []);
  await p.click('dialog.eds-sim button');
  await p.evaluate(() => { HTMLCanvasElement.prototype.toBlob = function (f) { f(null); }; document.querySelector('#xShare').click(); });
  await p.waitForFunction(() => /保存できませんでした/.test(document.querySelector('#toast').textContent));
  assert.equal(await p.locator('dialog.eds-sim').count(), 0);
  await p.context().close();
});

test('T50：カードの入口だけを外せる（ロック・演出・購入の欄は残る）', { skip: skip() }, async () => {
  const p = await S.result({ init: "sessionStorage.setItem('eti_off_v1', 'card')" });
  assert.equal(await p.locator('#etiCardBtn').count(), 0);
  assert.equal(await p.locator('[data-lock]').count(), 4);
  assert.equal(await p.locator('#recordCard').count(), 1);
  await p.context().close();
});

test('T48・T49：カードの画面は 320px・文字200%でも横にはみ出さず、押す所は44px以上', { skip: skip() }, async () => {
  for (const o of [{ width: 320 }, { width: 390, text: 2 }]) {
    const p = await S.open('/traveler?eti=1', Object.assign({ init: "sessionStorage.setItem('ed_traveler_eti_v1', JSON.stringify({ code: 'HYBW' }))" }, o));
    await p.waitForSelector('#etiStart:not([hidden])');
    const r = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth, small: [...document.querySelectorAll('#etiMake button, #etiMake a, #etiMake input')].filter((e) => e.offsetHeight < 44).map((e) => e.id) }));
    assert.ok(r.over <= 0, JSON.stringify([o, r])); assert.deepEqual(r.small, []);
    await p.context().close();
  }
});

// 私の記録：手元の架空の記録（同じ元素・別タイプ、旧版つき）
const { previewPublicConfigJs } = require('./fixtures/server_env');
const row = (id, date, weapon, over) => Object.assign({ id, completed_at: date, created_at: date, diagnosis_type: 'element', diagnosis_version: 'ETI-2.0', scoring_version: 'ETI-SCORE-2.0.0', item_set_version: 'ETI-ITEM-2.0.0',
  diagnosis_answers: [{ answers: {}, encoded_answers: S.code }],
  diagnosis_results: [{ primary_result: {}, scores: {}, character_matches: [], diagnosis_code: S.code, item_set_version: 'ETI-ITEM-2.0.0', scoring_version: 'ETI-SCORE-2.0.0', translation_model_version: 'ETI-TRANS-2.0.0', character_profile_version: 'ETI-CHAR-2.2.0', mirror_model_version: S.VERSIONS.mirrorModelVersion, v2_scores: null,
    v2_rankings: { element: [{ name: '水', score: 80 }], weapon: [{ name: weapon, score: 80 }], nation: [{ name: 'フォンテーヌ', score: 80 }] } }] }, over || {});
const records = (hash, extra) => S.open('/mypage.html' + hash, Object.assign({ signedIn: true,
  rows: [row(S.REC_ID, '2026-12-24T01:00:00Z', '弓'), row('33333333-3333-4333-8333-333333333333', '2026-11-02T01:00:00Z', '片手剣')],
  route: (c) => c.route(/\/api\/public-config/, (r) => r.fulfill({ contentType: 'application/javascript', body: previewPublicConfigJs({ completeSalesOpen: true, completeApiReady: true, starconnectEnabled: true }) })) }, extra || {}));

test('T46：自分のレポートと相性は別のタブ。同じ元素でも別のタイプはまとめず、日付・商品ごとの状態・当時の結果・カードで試す・同じ診断の受け直しが揃う', { skip: skip() }, async () => {
  const p = await records('#reports');
  await p.waitForSelector('[data-sc-newest="element"]');
  const pane = (k) => p.locator(`[data-sc-rpane="${k}"]`).isVisible();
  assert.deepEqual([await pane('self'), await pane('pair')], [true, false]);
  await p.click('[data-sc-rtab="pair"]');
  assert.deepEqual([await pane('self'), await pane('pair')], [false, true]);
  await p.click('[data-sc-rtab="self"]');
  const t = await p.innerText('[data-sc-newest="element"]');
  assert.match(t, /HYBW-F ／ 2026\.12\.24/); assert.match(t, /完全解析[\s\S]*¥3,000/); assert.match(t, /解析レポート[\s\S]*¥1,000/);
  assert.match(t, /当時の診断結果を見る/);
  assert.equal(await p.getAttribute('[data-sc-newest="element"] > a:last-child', 'href'), '/?start=1');
  assert.equal(p.__calls.filter((c) => c.op === 'buy').length, 0);
  await p.evaluate(() => { location.hash = '#records'; });
  await p.waitForSelector('.mp-rec');
  const codes = await p.$$eval('.mp-rec .mp-free-list .mp-typecode', (b) => b.map((x) => x.textContent));
  assert.deepEqual(codes, ['HYBW-F', 'HYSW-F']);
  assert.deepEqual(await p.$$eval('.mp-rec [data-sc-try]', (b) => b.map((x) => x.dataset.scTry)), ['HYBW', 'HYSW']);
  assert.deepEqual(p.__errors, []);
  await p.context().close();
});

test('T46・T12：カードで試すは、その記録の印で開き、私の記録に戻る。今のカードは変えない', { skip: skip() }, async () => {
  const p = await records('#records', { init: seed(CARD) });
  await p.waitForSelector('.mp-rec');
  await p.evaluate(() => { document.querySelectorAll('.mp-rec').forEach((d) => { d.open = true; d.hidden = false; d.classList.remove('sc-rest'); }); document.querySelectorAll('.mp-rec [data-sc-try]')[1].click(); });
  await p.waitForSelector('#etiTrial:not([hidden])');
  assert.equal(await p.evaluate(() => JSON.parse(sessionStorage.getItem('ed_traveler_eti_v1')).code), 'HYSW');
  await p.click('#etiCancel');
  await p.waitForURL(/\/mypage(\.html)?#records$/);
  assert.equal((await stored(p)).eti, undefined);
  await p.context().close();
});

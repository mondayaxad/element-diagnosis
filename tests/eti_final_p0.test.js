// ETI 最終仕様（2026-12-24）P0：設問の移動・二重送り・途中経過・共有データ・見本の直来・環境の分離（02_TEST.csv の T03〜T08・T17・T20・T31）
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite, hasBrowser } = require('./support/eti_site.js');

let S;
test.before(async () => { S = await startSite(); });
test.after(async () => { if (S) await S.close(); });
const skip = () => (hasBrowser ? false : 'playwright がありません');
const page = (p) => p.evaluate(() => Number(/Q (\d+)/.exec(document.querySelector('.qz-no span').textContent)[1]));
const count = (p) => p.evaluate(() => Number(document.querySelector('.qz-count b').textContent));
const start = async (o) => { const p = await S.open('/', o); await p.click('[data-entry-start] >> nth=0'); await p.waitForSelector('.qz'); return p; };
const pick = (p, i, n) => p.locator('.q-card-v2').nth(i).locator('.qz-dot').nth(n).click();
const MAIN = '.qz-go';

test('T03・T04・T05：0件・4件では進まず最初の空欄へ。5件目の直後に連打しても1組だけ進む。同じ値では消えず、別の値だけ変わる', { skip: skip() }, async () => {
  const p = await start();
  assert.equal(await p.innerText(MAIN), '未回答の5問へ');
  await p.click(MAIN);
  assert.equal(await page(p), 1);
  for (const i of [0, 1, 3, 4]) await pick(p, i, 3);
  assert.equal(await p.innerText(MAIN), '未回答の1問へ');
  await p.click(MAIN);
  assert.equal(await page(p), 1, 'Q6 へ進まない');
  assert.equal(await p.evaluate(() => document.activeElement.closest('.q-card-v2').dataset.qid === document.querySelectorAll('.q-card-v2')[2].dataset.qid), true, '最初の空欄へ');
  assert.equal(await count(p), 4, '勝手に値が入らない');
  await pick(p, 2, 1); await pick(p, 2, 1);
  assert.equal(await count(p), 5, '同じ値をもう一度押しても消えない');
  await p.evaluate(() => { for (let i = 0; i < 5; i++) document.querySelector('.qz-go').click(); });
  assert.equal(await page(p), 6, '連打しても1組だけ');
  await p.waitForTimeout(450);
  await p.click('#prev-btn-v2');
  assert.equal(await page(p), 1);
  assert.equal(await p.locator('.q-card-v2').nth(2).locator('.qz-picked').innerText(), '2 を選択中');
  await pick(p, 2, 4);
  assert.equal(await p.locator('.q-card-v2').nth(2).locator('.qz-picked').innerText(), '5 を選択中');
  assert.equal(await count(p), 5);
  assert.deepEqual(p.__errors, []);
  await p.context().close();
});

test('T06・T07・T24：末尾だけ回答済みの途中経過は最初の欠けへ。最後の欠けを埋めたら「結果を見る」は1つ。連打しても計算・履歴・完了は各1回', { skip: skip() }, async () => {
  const p = await S.open('/');
  await p.evaluate(() => { const o = getV2CanonicalOrder(), a = {}; o.forEach((id, i) => { if (i !== 41 && i !== 68) a[id] = (i % 5) - 2; }); sessionStorage.setItem('ed_quiz_progress_v2', JSON.stringify({ a, i: 95, at: Date.now(), p: 1 })); }); // eslint-disable-line no-undef
  await p.reload();
  assert.equal(await p.locator('[data-entry-resume]').first().innerText(), '続きから（回答済み 98 / 100）');
  await p.locator('[data-entry-resume]').first().click();
  await p.waitForSelector('.qz');
  assert.equal(await page(p), 41);
  assert.match(await p.innerText('.qz-ch'), /02 \/ 03[\s\S]*関わり方/);
  await pick(p, 1, 2);
  await p.click(MAIN); // 組が完了 → 次の5問
  await p.waitForTimeout(450);
  await p.evaluate(() => { currentIdxV2 = 95; renderQuizV2(document.getElementById('diagnosis-root')); }); // eslint-disable-line no-undef
  assert.equal(await p.innerText(MAIN), '未回答の1問へ');
  assert.match(await p.innerText('.qz-lead'), /文中の「この人」/);
  await p.click(MAIN);
  assert.equal(await page(p), 66);
  await pick(p, 3, 2);
  await p.waitForTimeout(450); // 組が変わった直後の 0.4 秒は押下を受け付けない
  assert.equal(await p.locator(MAIN).count(), 1);
  assert.equal(await p.innerText(MAIN), '結果を見る');
  await p.evaluate(() => { window.__n = 0; const f = computeResultsV2ForUI; computeResultsV2ForUI = function () { window.__n++; return f.apply(this, arguments); }; const b = document.querySelector('.qz-go'); for (let i = 0; i < 6; i++) b.click(); }); // eslint-disable-line no-undef, no-global-assign
  await p.waitForSelector('#recordCard');
  assert.equal(await p.evaluate(() => window.__n), 1, '計算は1回');
  assert.equal((await S.events(p, 'quiz_complete')).length, 1);
  assert.equal((await S.events(p, 'diagnosis_result')).length, 1);
  assert.equal(await p.evaluate(() => sessionStorage.getItem('ed_quiz_progress_v2')), null);
  assert.deepEqual(p.__errors, []);
  await p.context().close();
});

test('T07：結果の表示に失敗したら、回答を残して同じ画面からやり直せる（完了は1回だけ）', { skip: skip() }, async () => {
  const p = await start();
  await p.evaluate(() => { // eslint-disable-next-line no-undef
    getV2CanonicalOrder().forEach((id, i) => { answersV2[id] = (i % 5) - 2; }); currentIdxV2 = 95; renderQuizV2(document.getElementById('diagnosis-root'));
    window.__f = renderResult; renderResult = () => { throw new Error('x'); }; // eslint-disable-line no-undef, no-global-assign
  });
  await p.click(MAIN);
  assert.match(await p.innerText('#qzErr'), /回答は残っています/);
  assert.equal(await count(p), 100);
  assert.equal((await S.events(p, 'quiz_complete')).length, 0);
  await p.evaluate(() => { renderResult = window.__f; }); // eslint-disable-line no-undef, no-global-assign
  await p.click(MAIN);
  await p.waitForSelector('#recordCard');
  assert.equal((await S.events(p, 'quiz_complete')).length, 1);
  await p.context().close();
});

test('T21・T25：中断すると条件を示して入口へ。「続きから」を優先し、最初からは破棄の確認。6時間を過ぎた回答は出さない', { skip: skip() }, async () => {
  const p = await start();
  await pick(p, 0, 0);
  await p.click('#pause-btn-v2');
  assert.match(await p.innerText('.qz-dialog'), /6時間[\s\S]*タブやブラウザを閉じると消えます/);
  await p.click('.qz-dialog [data-ok]');
  await p.waitForSelector('[data-entry-resume] >> nth=0');
  assert.equal(await p.locator('[data-entry-resume]').first().innerText(), '続きから（回答済み 1 / 100）');
  await p.locator('[data-entry-start]').first().click();
  assert.match(await p.innerText('.qz-dialog'), /1 \/ 100/);
  await p.click('.qz-dialog [data-no]');
  assert.equal(await p.evaluate(() => peekQuizProgressV2().count), 1, 'やめたら消えない'); // eslint-disable-line no-undef
  await p.reload();
  assert.equal(await p.locator('[data-entry-resume]').first().isVisible(), true, '中断した時は、読み直しても入口のまま');
  await p.evaluate(() => { const v = JSON.parse(sessionStorage.getItem('ed_quiz_progress_v2')); v.at -= 6 * 3600e3 + 1; sessionStorage.setItem('ed_quiz_progress_v2', JSON.stringify(v)); });
  await p.reload();
  assert.equal(await p.locator('[data-entry-resume]').first().isVisible(), false);
  await p.context().close();
});

test('T08・T20：X・URL のコピーは要約の URL だけ（回答・復元の秘密値なし）。本番以外では X を開かず模擬表示', { skip: skip() }, async () => {
  const p = await S.result();
  await p.evaluate(() => { window.__open = []; window.open = (u) => { window.__open.push(u); }; navigator.clipboard.writeText = (t) => { window.__clip = t; return Promise.resolve(); }; });
  await p.click('#tweetShareBtn');
  const text = await p.innerText('[data-sim-text]');
  assert.deepEqual(await p.evaluate(() => window.__open), []);
  await p.click('.eds-sim button');
  await p.click('#copyUrlBtn');
  const clip = await p.evaluate(() => window.__clip);
  for (const t of [text, clip]) {
    assert.match(t, /\/api\/share\?p=[0-9a-z]+/);
    assert.ok(!t.includes(S.code) && !t.includes(S.RESUME) && !/code=|#r=|dv=/.test(t));
  }
  assert.doesNotMatch(text, /127\.0\.0\.1|localhost/, 'テスト環境の URL を出さない');
  await p.context().close();
});

test('T17：決済を中止した画面は「手続きを中止しました」「結果に戻る」だけ（確認中と同時に出さない）', { skip: skip() }, async () => {
  const p = await S.open('/purchase-complete?status=canceled', { init: "sessionStorage.setItem('ed_buy_return_v1','/result#r=" + 'A'.repeat(43) + "')" });
  const t = await p.innerText('main');
  assert.match(t, /手続きを中止しました[\s\S]*結果に戻る/);
  assert.doesNotMatch(t, /確認しています|確認中/);
  assert.equal(await p.getAttribute('#pcResultLink', 'href'), '/result#r=' + 'A'.repeat(43));
  await p.context().close();
});

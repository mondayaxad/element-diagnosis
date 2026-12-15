// スターコネクト（マイページの組み替え）を、実物の mypage.html・seien.html をブラウザで開いて確かめる。
//   scripts/starconnect-mypage-shot.mjs：supabase-js は模擬、/api/starconnect は本物の処理をメモリ上の DB と偽の Stripe で動かす。
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
function run(env) {
  execFileSync('node', ['scripts/build-public.js'], { cwd: ROOT, stdio: 'ignore' });
  const text = execFileSync('node', ['scripts/starconnect-mypage-shot.mjs'], { cwd: ROOT, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 170000, stdio: ['ignore', 'pipe', 'ignore'] });
  return JSON.parse(text.trim().split('\n').pop());
}

test('旗が無ければ、今のマイページのまま（ページの切り替えも /api/starconnect への通信も無い）', { timeout: 180000 }, () => {
  const i = run({ FLAG: '0' });
  assert.deepEqual(i, { errs: [], navs: 0, pages: 0, scCalls: [] });
});

test('旗あり：6ページ・プロフィール作成・X の形の確認・同意なしの公開範囲変更は止まる・ハート／スター・相性解析の購入と両方の視点・同じ二人は二度買えない', { timeout: 180000 }, () => {
  const i = run({});
  assert.deepEqual(i.errs, []);
  assert.deepEqual(i.navs, ['プロフィール', '私の記録', 'カード', 'ショップ', 'つながり', '設定']);
  assert.deepEqual(i.first, ['profile']);
  for (const id of ['records', 'card', 'shop', 'settings', 'connections']) assert.deepEqual(i['page_' + id], [id]);
  assert.match(i.xBad, /@ユーザー名/);
  assert.equal(i.xSaved, true);
  assert.match(i.noConsent, /同意/);
  assert.equal(i.settingsSaved, '保存しました。');
  assert.equal(i.people, 1);
  assert.equal(i.heartBtn, '共感済み（今日）');
  assert.equal(i.pairBtn, 1);
  assert.equal(i.buyOk, true);
  assert.equal(i.afterPayUrl, '/mypage.html#/connections', '戻った後は注文番号を URL から消す');
  assert.match(i.afterPay, /相性解析レポートが届きました/);
  assert.equal(i.readBuyerHasNames, true);
  assert.match(i.readSubject, /無料でお届け/);
  assert.match(i.quoteAgain, /"reason":"owned"/);
  assert.deepEqual(i.banned, []);
  assert.equal(i.overflowX, false);
});

test('販売前（STARCONNECT_PAIR_SALES_OPEN が無い）：申込のボタンを出さない', { timeout: 180000 }, () => {
  const i = run({ SALES: '0' });
  assert.deepEqual(i.errs, []);
  assert.equal(i.pairBtn, 0);
  assert.match(i.pairText, /準備中/);
});

// マイページ（元素診断と共通）に、邪眼診断の記録が同じ欄で並ぶこと（実物の mypage.html を、ログイン済みを模して開く）。
//   scripts/jagan-mypage-shot.mjs：supabase-js・/api/* は模擬。邪眼の記録は jagan/engine の計算で作った架空の回答（3件）。
//   ENT：購入済み（権利 active）にする記録の番号、SALES：販売中か。
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
function run(env) {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'jgmp-')), 'shot');
  execFileSync('node', ['scripts/build-public.js'], { cwd: ROOT, stdio: 'ignore' });
  const text = execFileSync('node', ['scripts/jagan-mypage-shot.mjs', out], { cwd: ROOT, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 120000 });
  return JSON.parse(text.trim().split('\n').pop().replace(/ \[\]$/, ''));
}

test('邪眼の記録：私の記録の入口に邪眼の証のカード、診断履歴に最新・これまで・右上が並ぶ。購入済みは覚醒の証と「読む」、未購入は ¥1,000 の申込', { timeout: 180000 }, () => {
  const i = run({ ENT: '1', SALES: '1' });
  // 旧マイページ（集計・記録章）は廃止。入口の邪眼のカードは、いちばん進んだ記録（購入済みの2件目・解析）を代表に出す
  assert.deepEqual([i.stats, i.badges], [[], 0]);
  // 運営者の指示（2026-12-16）：代表の証は v52b の見せ方。片方だけ購入＝「証を完成させる（3,000円）」（押すと今の ¥3,000 の申込を押す）
  assert.match(i.hub.cards[1], /^JAGAN邪眼診断迷走者ANAX解析解放済み完全解析で、証が完成します解析レポートを読む証を完成させる（3,000円）ページに飾る$/);
  // 今の ¥3,000 の申込ボタンは「証を完成させる」の中（押した時に置いて押す）。入口には直接は出さない
  assert.deepEqual([i.hub.jaganBuy, i.hub.jaganRead], [0, 1]);
  assert.match(i.hub.cards[0], /元素診断を受ける（無料）/);
  assert.equal(i.trigger.trim(), 'アップグレード');
  assert.equal(i.recs, 3);
  assert.deepEqual(i.chips, ['2026.11.07', 'NEW', '邪眼診断']);
  // 診断履歴：最新（未購入）・これまで（3件）の証。購入済み（2件目）だけ覚醒後
  assert.deepEqual(i.imgs, ['record/hydro.png', 'record/hydro.png', 'awakened/anemo.png', 'record/cryo.png']);
  assert.equal(i.read, 1);
  assert.equal(i.buy, 3, '解析レポート ¥1,000 は未購入の2件（最新とこれまで）＋もう1件');
  // 完全解析 ¥3,000：未購入の記録すべて（最新・これまで3件＝4）。どちらも未購入の記録は「その先を見る」の中
  assert.equal(i.buyComplete, 4);
  assert.equal(i.reveal, 3);
  assert.equal(i.overflowX, false);
  // 申込のボタンは赤黒（元素の青ではない）。これまでのあなたの印は「邪眼」
  assert.ok(i.ctaBg.every((b) => /linear-gradient/.test(b) && /28, 6, 12|74, 15, 31/.test(b)), JSON.stringify(i.ctaBg));
  assert.ok(i.recChips.every((c) => c.includes('邪眼')));
});

test('最新が購入済み：INSIGHT・覚醒の証・「邪眼解析レポートを読む」。販売前は申込のボタンを押せない（準備中）', { timeout: 180000 }, () => {
  const i = run({ ENT: '0', SALES: '0' });
  assert.deepEqual(i.chips, ['2026.11.07', 'NEW', '邪眼診断', 'INSIGHT']);
  assert.ok(i.imgs[0].startsWith('awakened/'));
  assert.equal(i.buy, 0, '販売前は申込を出さない');
  assert.match(i.hub.cards[1], /疑潮者HYSU解析解放済み完全解析で、証が完成します解析レポートを読む.*（準備中）ページに飾る$/);   // 販売前は今のボタン（押せない）をそのまま
  assert.equal(i.hub.jaganBuy, 0, '販売前は入口のカードにも申込を出さない');
  assert.ok(i.pending >= 2, '準備中のボタン');
  assert.equal(i.read, 2, '最新とこれまでの同じ記録');
});

test('完全解析：両方購入＝COMPLETE、片方だけ＝INSIGHT。完全解析だけ購入の記録は「完全解析を読む」と ¥1,000 の申込', { timeout: 180000 }, () => {
  const i = run({ ENT: '0', CENT: '0,1', SALES: '1' });
  assert.deepEqual(i.chips, ['2026.11.07', 'NEW', '邪眼診断', 'COMPLETE']);
  // 記録の札の並び：NEW → 種類 → INSIGHT/COMPLETE（元素診断と同じ）
  assert.ok(i.recChips.every((c) => !/(COMPLETE|INSIGHT)邪眼/.test(c)), JSON.stringify(i.recChips));
  assert.ok(i.completeChip >= 2, '最新とこれまでの COMPLETE');
  assert.equal(i.readComplete, 3, '最新・これまで（2件）の「完全解析を読む」');
  assert.match(i.hub.cards[1], /疑潮者HYSU完全解析解放済みこの証は完成していますDIPPERを読むページに飾る$/);   // 全部解放済みは「読む」だけ（解析レポートは証の詳細から）
  assert.equal(i.hub.jaganBuy, 0, '完成した証には申込を出さない');
  assert.equal(i.buy, 2, '2件目（完全解析だけ）と3件目の解析レポート ¥1,000');
  assert.equal(i.buyComplete, 1, '3件目だけ ¥3,000');
});

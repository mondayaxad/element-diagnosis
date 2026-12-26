// スターコネクト（承認済みの画面を本人のデータで動かす）を、実物の mypage.html・seien.html をブラウザで開いて確かめる。
//   scripts/starconnect-live-shot.mjs：supabase-js は模擬、/api/starconnect は本物の処理をメモリ上の DB と偽の Stripe で動かす。
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { buildDist } from './support/build_dist.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
function run(env) {
  buildDist();
  const text = execFileSync('node', ['scripts/starconnect-live-shot.mjs'], { cwd: ROOT, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 230000, stdio: ['ignore', 'pipe', 'ignore'] });
  return JSON.parse(text.trim().split('\n').pop());
}

test('旗が無ければ、私の記録（入口）だけ（星縁の画面への導線・メニュー・/api/starconnect への通信は無い）', { timeout: 240000 }, () => {
  const i = run({ FLAG: '0' });
  // 旧マイページは廃止。上の帯はロゴと設定だけ（星縁の画面へは行かない）
  assert.deepEqual(i, { errs: [], appbar: 1, tabbar: 0, scCalls: [], seienLinks: 0, title: '私の記録', cards: 2 });
});

test('旗あり：私の記録（今のマイページ）＋承認済みの画面。公開・X・公開範囲（同意が要る）・ハート／スター・相性解析の購入と両方の視点・同じ二人は二度買えない', { timeout: 240000 }, () => {
  const i = run({});
  assert.deepEqual(i.errs, []);
  assert.deepEqual(i.boot, { top: 0, loading: 0, skel: true, left: false }, '最初の1コマ目から私の記録の枠を出し、旧ページの枠は見せない');
  assert.equal(i.records.appbar, 1);
  assert.deepEqual(i.records.tabs, ['私のページ', '私の記録', 'つながり', 'ショップ']);
  assert.equal(i.records.current, '私の記録');
  // 私の記録の入口（v52b）：元素・邪眼の証のカード、入口の一覧。診断履歴は # で開き、戻るで入口へ
  assert.equal(i.records.title, '私の記録');
  assert.equal(i.hub.cards, 2);
  assert.deepEqual(i.hub.links.slice(0, 1), ['診断履歴']);
  assert.ok(i.hub.links.includes('マイレポート'));
  assert.equal(i.hub.recordsHidden, true);
  assert.equal(i.hub.recordsShown, true);
  assert.equal(i.hub.backToHub, true);
  assert.match(i.meFirst, /確認して公開する/);
  assert.doesNotMatch(i.meFirst + i.afterPublishClick, /DEMO|見本データ/);
  assert.match(i.afterPublishClick, /公開中/);
  // 追補v2 §2：公開確認はチェックリストを置かず、プレビュー・既定の状態・公開しない選択・設定への入口
  assert.match(i.publishConfirm, /公開確認/); assert.match(i.publishConfirm, /紹介・おすすめへの掲載\s*ON/); assert.match(i.publishConfirm, /今は公開しない/); assert.match(i.publishConfirm, /公開設定を変更する/); assert.match(i.publishConfirm, /反応した人の表示名は公開されます/);
  assert.match(i.v_connect, /つながり/);
  assert.match(i.v_settings, /今後の相性解析の受付/);
  assert.doesNotMatch(i.v_settings, /受付を停止すると/, '12/23 運営者の指示：受付は説明なしで3つから選ぶだけ');
  assert.match(i.v_settings, /アカウントを管理/);
  assert.match(i.xBad, /プロフィールURLを入力してください/);
  assert.equal(i.xSaved, 'https://x.com/tester_a');
  assert.ok(i.xIcon >= 1, '登録した X は私のページのマークから開ける');
  assert.equal(i.topBar, 'preview-public,share,edit-mode', '右上に見え方・共有・編集');
  assert.equal(i.quickUploads, 'banner,avatar', '簡単な編集はアイコンと背景を選べる');
  // v6.3（12/18 運営者の指示）：簡単な編集＝アイコン・背景・名前・年代・性別・MBTI・交流したい相手・SNS。自己紹介は「私について」の編集から（旧：ひとことの欄だけ）
  // v6.4（運営者の指示 12/18）：X と同じ並び。名前→自己紹介（3行）→X→Web→年齢→性別→MBTI。交流したい相手・ほかの SNS は外した
  assert.equal(i.quickFields, 'name,headline,sns_x,xVis,sns_blog,ageMode,ageNum,ageDec,agePublic,gender,genderPublic,mbti', i.quickFields);
  assert.equal(i.quickRows, '名前,自己紹介,X,Web,年齢,性別,MBTI', i.quickRows);
  assert.equal(i.quickTextarea, 1, '自己紹介の欄だけ（長文の「私について」は別）');
  assert.equal(i.quickTap, 'true,true', '背景・アイコンはタップで変える');
  assert.equal(i.ageNumShown, true, '「以上」を選ぶと数字の欄が出る');
  assert.equal(i.agLine, '18↑ / ♀ / INFP', 'タイプの横に年代・性別・MBTI');
  assert.equal(i.bio, '気軽に一緒に旅を\n探索が好きです', '名前の下に自己紹介（改行を保つ）');
  assert.match(i.quickHl, /週末の夜に探索\s*のんびり遊べる人/, '自己紹介は改行ごと保存される');
  for (const a of ['intro-edit', 'welcome-edit', 'fav-edit', 'elb-edit', 'basic-edit', 'play-edit', 'care-edit']) assert.ok(i.secEdits.split(',').includes(a), a + ' / ' + i.secEdits);
  assert.equal(i.pvInitial, 'members', '相性解析の受付の初期は全会員');
  assert.equal(i.pvOrder, 'members,companions,private');
  assert.equal(i.pvConsentBox, 0, '同意の欄は出さない');
  assert.equal(i.pvPrivate, 'private');
  assert.equal(i.pvSaved, 'members');
  // v6.2 S6：相手のページは 私について → 交流 → 私の旅 → 私らしさ の順（出ている見出しだけ）
  const want = ['intro', 'welcome', 'journey', 'self', 'about', 'world'];
  assert.ok(i.pAreas.length >= 2, JSON.stringify(i.pAreas));
  assert.deepEqual(i.pAreas, [...i.pAreas].sort((a, b) => want.indexOf(a) - want.indexOf(b)), JSON.stringify(i.pAreas));
  // v6.2 D：相手のページの人数（新しいページは公開。送る前は 0 と出る。取得は op=reactions）
  assert.match(i.rxText, /共感\s*0[\s\S]*仲良くしたい\s*0[\s\S]*旅の仲間\s*0/); assert.equal(i.rxCalls, 3);
  assert.equal(i.heartSheet, 1, '初めての共感は確認シートを通す（v6.2 §1.1）');
  assert.notEqual(i.heartNameDefault, true, '一覧に名前を出す欄は既定で外れている');
  assert.match(i.heartToast, /共感/);
  assert.match(i.starToast, /仲良くしたい/);
  assert.equal(i.dbHeartsOut, 1);
  assert.equal(i.dbStarsOut, 1);
  assert.equal(i.pairBtn, 1);
  assert.equal(i.buyOk, true);
  assert.match(i.afterPayUrl, /^\/seien\.html#\/realpair\/[0-9a-f-]{36}$/, '戻った後は注文番号を URL から消してレポートを開く');
  assert.match(i.afterPay, /相性解析/);
  assert.match(i.subjectRecords, /届いたレポート（無料）/);
  assert.match(i.readSubject, /無料でお届け/);
  assert.match(i.pairAgain, /読む/);
  assert.deepEqual(i.banned, []);
  assert.equal(i.overflowX, false);
});

test('販売前（STARCONNECT_PAIR_SALES_OPEN が無い）：購入のボタンを出さない', { timeout: 240000 }, () => {
  const i = run({ SALES: '0' });
  assert.deepEqual(i.errs, []);
  assert.equal(i.pairBtn, 0);
  assert.match(i.pairText, /販売していません/);
});

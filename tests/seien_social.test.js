// 星縁（仮）第1段階の軽い交流：ハート・スター（無料・上限つき）・届いたリアクション・旅の仲間・交流について・話しかけるきっかけ・
// 初回作成・旅人カードとの共通情報（js/seien-core.js）。実DB・実際の連絡はなし。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/seien-core.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const fresh = () => C.initialState(demo, { sessionId: 't', profiles });

test('SO-01 ハート・スターは検索と切り離して第1段階から使える（検索・月額は第2段階のまま）', () => {
  const s = fresh();
  assert.equal(C.featureOn(s, 'reactions'), true);
  assert.equal(C.featureOn(s, 'setup'), true);
  for (const k of ['search', 'advanced_search', 'discovery', 'interaction']) assert.equal(C.featureOn(s, k), false, k);
});

test('SO-02 第1段階のスターは無料。1日3人まで（返信は数えない）。二度送っても増えない', () => {
  let s = fresh();
  const bal = s.stars.B;
  let r;
  for (const to of ['S1', 'S2', 'S3']) { r = C.sendStar(s, 'B', to, null, 'd1'); assert.equal(r.ok, true, to); s = r.state; }
  assert.equal(s.stars.B, bal, '残高は減らない');
  assert.equal(r.left, 0);
  assert.equal(C.sendStar(s, 'B', 'S4', null, 'd1').error, 'star_limit');
  assert.equal(C.sendStar(s, 'B', 'S1', null, 'd1').duplicate, true);
  // 届いているスターへの返信は上限に数えない（＝旅の仲間）
  r = C.sendStar(s, 'B', 'S6', null, 'd1'); assert.equal(r.ok, true); assert.equal(r.reply, true); assert.equal(r.mutual, true);
  // 翌日はまた送れる
  assert.equal(C.sendStar(s, 'B', 'S4', null, 'd2').ok, true);
});

test('SO-03 ブロック中・非公開・未成年の可能性がある相手とは、ハートもスターもやり取りしない', () => {
  let s = fresh();
  s.people.S2.minor = true;
  assert.equal(C.sendHeart(s, 'B', 'S2').error, 'minor');
  assert.equal(C.sendStar(s, 'S2', 'B').error, 'minor');
  assert.equal(C.icebreaker(s, 'B', 'S2'), null);
  s = fresh(); s.people.S3.published = false;
  assert.equal(C.sendHeart(s, 'B', 'S3').error, 'unpublished');
  s = fresh(); s.blocks.push({ by: 'B', target: 'S1' });
  assert.equal(C.sendStar(s, 'B', 'S1').error, 'blocked');
  // ハートは同じ相手へ1日1回・1日の上限あり
  s = fresh();
  let r = C.sendHeart(s, 'B', 'S5', 'd1'); s = r.state;
  assert.equal(C.sendHeart(s, 'B', 'S5', 'd1').duplicate, true);
});

test('SO-04 届いたリアクション：新着は一覧を開くまで数える。旅の仲間＝相互スター。ブロックした相手は出さない', () => {
  let s = fresh();
  let sum = C.reactionSummary(s, 'B');
  assert.ok(sum.newCount >= 4);
  assert.deepEqual(sum.hearts.map((h) => h.from).sort(), ['S1', 'S7', 'S9']);
  assert.deepEqual(sum.stars.map((t) => t.from).sort(), ['S6', 'S7']);
  assert.deepEqual(sum.companions, ['S7']);
  assert.equal(sum.stars.find((t) => t.from === 'S6').replied, false);
  s = C.markReactionsSeen(s, 'B').state;
  assert.equal(C.reactionSummary(s, 'B').newCount, 0);
  s = C.sendHeart(s, 'S2', 'B', 'd9').state;
  assert.equal(C.reactionSummary(s, 'B').newCount, 1);
  s.blocks.push({ by: 'B', target: 'S9' });
  assert.ok(!C.reactionSummary(s, 'B').hearts.some((h) => h.from === 'S9'));
});

test('SO-05 交流について：本人だけが選べる。未設定は歓迎と見なさない。不正な値は拒否', () => {
  let s = fresh();
  s.people.B.welcome = { follow: '', dm: '', multi: '', vc: '' }; s.people.B.welcomeNote = ''; s.people.B.care = []; s.people.B.careNote = '';
  assert.equal(C.welcomeIsSet(s.people.B), false);
  let r = C.setWelcome(s, 'B', 'B', { dm: 'later', vc: 'no' }, 'ゆっくり仲良くなりたいです<script>');
  assert.equal(r.ok, true); s = r.state;
  assert.deepEqual(s.people.B.welcome, { dm: 'later', tame: '', follow: '', multi: '', vc: 'no', oshi: '', same: '', other: '' });
  assert.equal(C.publicProfile(s, 'B', 'A').welcome.dm, 'later');
  assert.equal(C.setWelcome(s, 'B', 'B', { dm: 'always' }).error, 'welcome');
  assert.equal(C.setWelcome(s, 'B', 'B', { phone: 'yes' }).error, 'welcome');
  assert.equal(C.setWelcome(s, 'A', 'B', { dm: 'yes' }).error, 'forbidden');
  assert.ok(s.people.B.welcomeNote.length <= C.WELCOME_NOTE_MAX);
  // 見本の3人は設定済み。自己紹介の次に置かれる
  for (const id of ['S9', 'S10']) { const p = C.publicProfile(s, id, null); assert.ok(C.welcomeIsSet(p), id); assert.equal(p.blocks[1], 'welcome', id); }
  // 原神向けの見本（toru）は、好きなもの → 編成 → 戦闘スタイル → 交流について の順
  assert.deepEqual(C.publicProfile(s, 'S6', null).blocks.slice(0, 6), ['about', 'likes', 'journey', 'party', 'battle', 'welcome']);
});

test('SO-06 話しかけるきっかけ：共通の好きなもの・推しから定型文。DM の希望を添える。自動送信はしない', () => {
  const s = fresh();
  const ib = C.icebreaker(s, 'B', 'S9');
  assert.ok(ib.common.length >= 1 && ib.common.length <= 3);
  assert.ok(ib.text.startsWith('はじめまして！') && ib.text.includes(ib.common[0]));
  assert.equal(ib.dm, 'later'); assert.ok(ib.note.includes('仲良くなってから'));
  assert.equal(C.icebreaker(s, 'B', 'B'), null);
  // 本文に年齢・UID などの個人情報は入らない
  assert.ok(!/30代|uid|@/.test(ib.text));
});

test('SO-07 旅人カードの内容を公開ページに取り込める（同じことを二度入力させない）。見本のカードは取り込まない', () => {
  const card = profiles.newcomerCard;
  const x = C.cardToProfile(card);
  assert.deepEqual(x, { name: '朔', headline: 'のんびり景色を集めています。', oshi: ['風の詩人', '月影の歌い手'], hours: '21:00–23:30', platform: 'PC・iOS', vc: 'VC 時々', element: '風', elements: ['風'] });
  assert.deepEqual(C.cardToProfile(Object.assign({}, card, { sample: true })), {});
  assert.equal(C.cardToProfile(Object.assign({}, card, { timeShow: false })).hours, undefined, '時間を出さない設定なら取り込まない');
  let s = fresh();
  const r = C.setShared(s, 'N', 'N', x); assert.equal(r.ok, true); s = r.state;
  for (const k of C.SHARED_FIELDS) if (k in x) assert.deepEqual(s.people.N[k], x[k], k);
  assert.equal(s.people.N.weekday, '21:00–23:30');
  assert.equal(C.setShared(s, 'N', 'N', { name: '  ' }).error, 'name');
  assert.equal(C.setShared(s, 'A', 'N', { name: 'x' }).error, 'forbidden');
});

test('SO-08 初回作成：カードを作ったばかりの人は未完了。名前があれば4段階のあとに公開して完了', () => {
  let s = fresh();
  assert.deepEqual(C.SETUP_STEPS, ['basic', 'likes', 'welcome', 'design']);
  assert.equal(s.people.N.setupDone, false);
  assert.equal(s.people.N.published, false);
  assert.equal(C.publicProfile(s, 'N', null), null);
  assert.equal(C.completeSetup(s, 'N', 'N').error, 'name');
  s = C.setShared(s, 'N', 'N', { name: '朔' }).state;
  const r = C.completeSetup(s, 'N', 'N'); assert.equal(r.ok, true); assert.equal(r.first, true); s = r.state;
  assert.equal(s.people.N.setupDone, true);
  assert.ok(C.publicProfile(s, 'N', null));
  for (const id of ['A', 'B', 'S6']) assert.equal(fresh().people[id].setupDone, true, id);
});

test('SO-09 測定イベント：交流と初回作成の記録は決まった名前と項目だけ（自由記述は落とす）', () => {
  for (const n of ['heart_sent', 'star_sent', 'companion_made', 'x_contact_click', 'icebreaker_copy', 'setup_step', 'setup_done', 'card_imported']) assert.ok(C.eventPayload(n, {}), n);
  assert.deepEqual(C.eventPayload('icebreaker_copy', { source: 'profile', text: 'はじめまして', to: 'S9' }), { name: 'icebreaker_copy', params: { source: 'profile' } });
});

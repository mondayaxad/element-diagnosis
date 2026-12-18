// 星縁（仮）第1段階・第4回：選ぶだけで完成（好みカード・関わり方・UID・戦闘スタイル・お気に入り編成・カード作成3段階）
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../js/seien-core.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const fresh = () => C.initialState(demo, { sessionId: 't', profiles });
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('SL-01 好みカードはカテゴリ別に60〜100種類。名前の重複なし、すべてにアイコンがある', () => {
  const all = C.LIKE_CATALOG.flatMap((g) => g.items.map((i) => i[0]));
  assert.ok(all.length >= 60 && all.length <= 100, String(all.length));
  assert.ok(C.LIKE_CATALOG.length >= 6);
  assert.equal(new Set(all).size, all.length);
  for (const g of C.LIKE_CATALOG) for (const [label] of g.items) assert.ok(C.likeIcon(label), label);
  ['原神で好きなこと', '旅人としての価値観', 'ゲーム以外の趣味', '創作・活動', '私との付き合い方'].forEach((t) => assert.ok(C.LIKE_CATALOG.some((g) => g.label === t), t));
});

test('SL-02 好きなものは20個まで。カタログにない本人の言葉も残る', () => {
  let s = fresh();
  const many = C.LIKE_CATALOG.flatMap((g) => g.items.map((i) => i[0])).slice(0, 30);
  let r = C.setShared(s, 'B', 'B', { likes: many.concat(['ねこ']) }); assert.equal(r.ok, true);
  assert.equal(r.state.people.B.likes.length, C.LIKES_MAX);
  r = C.setShared(s, 'B', 'B', { likes: ['探索が好き', '雪の街を歩く'] });
  assert.deepEqual(r.state.people.B.likes, ['世界探索', '雪の街を歩く']);   // 第35回：同じ意味の古い名前は新しい名前に
});

test('SL-03 v6.1：カードのタグからプロフィールタグ（好きなもの）を作らない（タグはマイページだけで選ぶ）', () => {
  const p = C.cardToProfile({ name: 'A', tags: ['探索好き', '探索派', '景色を撮る', '猫好き', '推しを極める', '螺旋挑戦'] });
  assert.equal('likes' in p, false);
  assert.equal(p.name, 'A');
});

test('SL-04 関わり方は選択式だけ。選択肢にない値・本人以外は受け付けない', () => {
  const s = fresh();
  // 交流A案：同担・他担を足した（oshi は旧設定として読むだけ）。編集は7行
  assert.deepEqual(C.WELCOME_KEYS, ['dm', 'tame', 'follow', 'multi', 'vc', 'oshi', 'same', 'other']);
  assert.deepEqual(C.WELCOME_EDIT_KEYS, ['follow', 'dm', 'tame', 'multi', 'vc', 'same', 'other']);
  assert.deepEqual(Object.keys(C.WELCOME_OPTS.tame.opts), ['yes', 'later', 'no']);
  assert.deepEqual(Object.keys(C.WELCOME_OPTS.multi.opts), ['yes', 'plan', 'solo']);
  let r = C.setInteraction(s, 'B', 'B', { welcome: { tame: 'yes', multi: 'plan', oshi: 'care' } }); assert.equal(r.ok, true);
  assert.equal(r.state.people.B.welcome.tame, 'yes'); assert.equal(r.state.people.B.welcome.multi, 'plan');
  assert.equal(C.setInteraction(s, 'B', 'B', { welcome: { tame: 'maybe' } }).error, 'welcome');
  assert.equal(C.setInteraction(s, 'B', 'B', { welcome: { hug: 'yes' } }).error, 'welcome');
  assert.equal(C.setInteraction(s, 'S1', 'B', { welcome: { tame: 'yes' } }).error, 'forbidden');
  // 2回押すと未設定に戻せる（未設定は「歓迎」と表示しない）
  r = C.setInteraction(r.state, 'B', 'B', { welcome: { tame: '' } }); assert.equal(r.state.people.B.welcome.tame, '');
});

test('SL-05 苦手なこと：定型の複数選択・見出しは4つから・補足は80字まで', () => {
  const s = fresh();
  let r = C.setInteraction(s, 'B', 'B', { care: ['ネタバレ', 'リーク情報', 'ネタバレ'], careTitle: '地雷', careNote: 'あ'.repeat(120) });
  assert.equal(r.ok, true);
  assert.deepEqual(r.state.people.B.care, ['ネタバレ', 'リーク情報']);
  assert.equal(r.state.people.B.careTitle, '地雷');
  assert.equal(r.state.people.B.careNote.length, C.CARE_NOTE_MAX);
  assert.equal(C.setInteraction(s, 'B', 'B', { care: ['なんでも'] }).error, 'care');
  assert.equal(C.setInteraction(s, 'B', 'B', { careTitle: 'NG' }).error, 'care');
  const pub = C.publicProfile(r.state, 'B', 'S1');
  assert.deepEqual(pub.care, ['ネタバレ', 'リーク情報']); assert.equal(pub.careTitle, '地雷');
});

test('SL-06 以前の関わり方の値は、新しい選択肢へ読み替える', () => {
  const s0 = fresh(); s0.people.B.welcome = { follow: 'later', multi: 'no', dm: 'yes' };
  const r = C.setInteraction(s0, 'B', 'B', { welcome: { dm: 'yes' } });
  assert.equal(r.state.people.B.welcome.follow, 'note'); assert.equal(r.state.people.B.welcome.multi, 'solo');
});

test('SL-07 UID：初期は自分だけ。形式・公開範囲・年齢を守る', () => {
  const s = fresh();
  assert.equal(s.people.B.uidVis, 'self');
  assert.equal(C.setUid(s, 'B', 'B', '12ab', 'self').error, 'uid');
  assert.equal(C.setUid(s, 'S1', 'B', '800123456', 'self').error, 'forbidden');
  // 一般公開は、確認のチェックがないと不可
  assert.equal(C.setUid(s, 'B', 'B', '800123456', 'public').error, 'uid_understood');
  // 年齢未確認の人は一般公開を選べない
  const s2 = fresh(); s2.people.B.ageConfirmed = false;
  assert.deepEqual(C.uidChoices(s2.people.B), ['self', 'chosen']);
  assert.equal(C.setUid(s2, 'B', 'B', '800123456', 'public', true).error, 'uid_public');
  // 未成年の可能性がある人は自分だけ
  const s3 = fresh(); s3.people.B.minor = true;
  assert.deepEqual(C.uidChoices(s3.people.B), ['self']);
  assert.equal(C.setUid(s3, 'B', 'B', '800123456', 'chosen').error, 'minor');
});

test('SL-08 UID は公開プロフィール（OGP・カードと同じ経路）に入らず、見せてよい相手にだけ返る', () => {
  let s = fresh();
  assert.equal(C.uidFor(s, 'S1', 'B'), null); // 自分だけ
  assert.equal(C.uidFor(s, 'B', 'B'), '800123456');
  let r = C.setUid(s, 'B', 'B', '800123456', 'public', true); assert.equal(r.ok, true); s = r.state;
  assert.equal(JSON.stringify(C.publicProfile(s, 'B', null)).includes('800123456'), false);
  assert.equal(C.uidFor(s, null, 'B'), '800123456');
  // 旅の仲間に個別に：相互スター＋個別の許可がある相手だけ
  r = C.setUid(s, 'B', 'B', '800123456', 'chosen'); s = r.state;
  assert.equal(C.uidFor(s, 'S6', 'B'), null);
  s = C.sendStar(s, 'S6', 'B', null, 'd1').state; s = C.sendStar(s, 'B', 'S6', null, 'd1').state;
  assert.equal(C.uidFor(s, 'S6', 'B'), null);
  s.grants.push({ owner: 'B', viewer: 'S6', field: 'uid' });
  assert.equal(C.uidFor(s, 'S6', 'B'), '800123456');
  assert.equal(C.uidFor(s, 'S1', 'B'), null);
  // 未成年になれば誰にも返らない
  s.people.B.minor = true; assert.equal(C.uidFor(s, 'S6', 'B'), null);
});

test('SL-09 戦闘スタイル：10種から4つまで。心理診断の値とは別に保存する', () => {
  assert.equal(C.BATTLE_STYLES.length, 10);
  ['一撃必殺', '連撃・手数', '元素反応', 'チームバランス', '支援・サポート', '推しで戦う'].forEach((l) => assert.ok(C.BATTLE_STYLES.some((b) => b.label === l), l));
  const s = fresh();
  let r = C.setBattle(s, 'B', 'B', ['burst', 'reaction', 'burst']); assert.equal(r.ok, true);
  assert.deepEqual(r.state.people.B.battle, ['burst', 'reaction']);
  assert.deepEqual(r.state.eti, s.eti); // 診断データは変えない
  assert.equal(C.setBattle(s, 'B', 'B', ['burst', 'combo', 'reaction', 'balance', 'support']).error, 'battle_limit');
  assert.equal(C.setBattle(s, 'B', 'B', ['dps']).error, 'battle');
});

test('SL-10 お気に入り編成：最大3つ・4人まで・重複なし・名前と元素だけ（画像の参照はない）', () => {
  const s = fresh();
  const ok = { name: '雪', members: ['神里綾華', '申鶴', '楓原万葉', '珊瑚宮心海'], tags: ['reaction', 'support', 'burst'], note: 'すき' };
  let r = C.setParties(s, 'B', 'B', [ok, { members: ['甘雨'] }], 1); assert.equal(r.ok, true);
  const p = r.state.people.B;
  assert.equal(p.parties.length, 2); assert.equal(p.partyMain, 1);
  assert.deepEqual(p.parties[0].tags, ['reaction', 'support']);
  assert.deepEqual(p.parties[1].members, ['甘雨', '', '', '']);
  assert.deepEqual(Object.keys(p.parties[0]).sort(), ['lead', 'members', 'name', 'note', 'show', 'tags']);   // 第13回：編成の主軸（未指定は空）
  assert.equal(C.setParties(s, 'B', 'B', [ok, ok, ok, ok]).error, 'party_limit');
  assert.equal(C.setParties(s, 'B', 'B', [{ members: ['甘雨', '甘雨'] }]).error, 'party');
  assert.equal(C.setParties(s, 'B', 'B', [{ members: ['だれか'] }]).error, 'party');
  assert.equal(C.setParties(s, 'B', 'B', [{ members: [] }]).error, 'party');
  assert.ok(C.CHARACTERS.every((c) => c.name && c.el && c.weapon && !Object.keys(c).some((k) => /img|image|icon|url/i.test(k))));
});

test('SL-11 非公開の編成は他の人に見えない。本人には見える', () => {
  let s = fresh();
  const r = C.setParties(s, 'B', 'B', [{ name: '表', members: ['甘雨'] }, { name: '裏', members: ['申鶴'], show: false }], 0); s = r.state;
  const other = C.publicProfile(s, 'B', 'S1').parties.map((x) => x.name);
  const own = C.publicProfile(s, 'B', 'B').parties.map((x) => x.name);
  assert.deepEqual(other, ['表']); assert.deepEqual(own, ['表', '裏']);
});

test('SL-12 新しい項目はどれも初回の必須ではない（名前だけで公開できる）', () => {
  const s = fresh();
  const n = s.people.N || Object.values(s.people).find((p) => !p.published);
  assert.ok(n);
  assert.deepEqual(n.battle || [], []); assert.deepEqual(n.parties || [], []); assert.equal(n.uid || '', '');
});

test('SL-13 画面：人気の数字を大きく見せない（タブは点だけ）。公式画像・外部AI・独自DM・検索を足していない', () => {
  const app = read('js/seien-app.js');
  assert.match(app, /tab-dot/);
  assert.doesNotMatch(app, /api\.openai|anthropic\.com\/v1|generativelanguage/);
  assert.doesNotMatch(app, /https?:\/\/[^'"\s]*(enka\.network|ambr\.top|hoyoverse|hoyolab|mihoyo)[^'"\s]*\.(png|webp|jpg)/i);
  // UID は画像カード・OGP の生成に渡さない
  assert.doesNotMatch(read('js/traveler-card.js'), /\buid\b/i);
});

test('SL-14 カード作成は1ページの4セクション（2026-12-16：名前と画像 → デザイン〔有料テーマは「着せ替える」で開く〕 → 基本プロフィール → もっと自分らしく〔任意・畳む〕）と完成。第37回：戦闘スタイルは好きな元素の直後', () => {
  const html = read('traveler.html'); const js = read('js/traveler-studio.js');
  assert.match(js, /STEP_NAMES = \['design', 'name', 'basic', 'more', 'done'\]/);
  const order = ['data-panel="1"', 'id="name"', 'id="drop"', 'data-panel="0"', 'id="themes"', 'id="accents"', 'data-panel="2"', 'id="gender"', 'id="ar"', 'id="mbti"', 'id="oshiList"', 'id="favorites"', 'id="battle"', 'id="vc"', 'id="bio"', 'id="tagMoved"', 'data-panel="3"', 'data-panel="4"', 'id="savePng"', 'id="seienLink"'];
  let at = -1; for (const k of order) { const i = html.indexOf(k); assert.ok(i > at, k); at = i; }
  assert.match(html, /<details class="sec more" data-panel="3" id="secMore" hidden>/);   // v6.1：カードのタグ欄と開閉は撤去（タグはマイページ）
  assert.doesNotMatch(html, /id="tagGroups"|id="timeTags"/);
  assert.match(html, /<details class="field paid-fold" id="paidField">/);   // 有料テーマは最初は畳む（試着中は開く）
  assert.match(html, /id="dockBtn"/); assert.doesNotMatch(html, /id="nextBtn"/);
  // 必須は名前だけ
  assert.equal((html.match(/class="opt">必須</g) || []).length, 1);
});

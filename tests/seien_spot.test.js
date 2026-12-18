'use strict';
// 第7回：本人の一文と一枚・写真の直接編集・年代と性別・最初の声かけ・販売の一行・入口
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../js/seien-core.js');
const TR = require('../js/seien-type-report.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const fresh = () => C.initialState(demo, { sessionId: 't', profiles });
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const pub = (s, id, viewer) => C.publicProfile(s, id, viewer);

test('SP-01 一文と一枚は、いま書いてある言葉と画像から選ぶだけ（新しい入力・必須項目は増やさない）', () => {
  let s = fresh();
  const mio = pub(s, 'B', 'A');
  assert.equal(mio.spot.quote, '無理に話さなくても気まずくならないこと。');
  assert.ok(mio.spot.photo && mio.spot.photo.src);
  // 書いていない文や、無い画像は選べない
  assert.equal(C.setSpot(s, 'B', 'B', { quote: '勝手な文' }).error, 'spot');
  assert.equal(C.setSpot(s, 'B', 'B', { photo: 'g:9' }).error, 'spot');
  assert.equal(C.setSpot(s, 'A', 'B', { quote: '' }).error, 'forbidden');
  const ch = C.spotChoices(s.people.B);
  s = C.setSpot(s, 'B', 'B', { quote: ch.quotes[0] }).state;
  assert.equal(pub(s, 'B', 'A').spot.quote, ch.quotes[0]);
  assert.ok(ch.quotes.every((q) => q.length <= C.SPOT_QUOTE_MAX));
});

test('SP-02 ギャラリーを隠す・旅の仲間だけにすると、他の人にはその一枚も出ない（本人には見える）', () => {
  let s = fresh();
  s.people.B.blocks.forEach((b) => { if (b.id === 'c1') b.show = false; });   // 第9回：澪の一枚は「私の旅の記憶」から
  assert.equal((pub(s, 'B', 'A').spot || {}).photo || null, null);
  assert.ok(pub(s, 'B', 'B').spot.photo);
  s = fresh(); s.people.B.spot.photo = 'g:1'; s.people.B.blocks.forEach((b) => { if (b.id === 'gallery') b.show = true; }); s.people.B.visibility.gallery = 'connected';
  assert.equal((pub(s, 'B', null).spot || {}).photo || null, null);
});

test('SP-03 プロフィール画像：位置の調整と「元素の印に戻す」。旅人カードの画像とは別', () => {
  let s = fresh();
  const img = 'data:image/jpeg;base64,' + Buffer.alloc(300).toString('base64');
  const card = JSON.stringify([s.people.B.name, s.people.B.element, s.people.B.likes]);
  s = C.addMedia(s, 'B', 'B', img, 'avatar').state;
  assert.ok(pub(s, 'B', 'A').avatar);
  s = C.setAvatar(s, 'B', 'B', { pos: { x: 140, y: -3 } }).state;
  assert.deepEqual(s.people.B.avatarPos, { x: 100, y: 0 });
  s = C.setAvatar(s, 'B', 'B', { clear: true }).state;
  assert.equal(pub(s, 'B', 'A').avatar, '');
  assert.deepEqual(Object.keys(s.people.B.media).sort(), ['m1', 'm2', 'm3']);   // 使わなくなった画像（アイコン）は端末からも消す。旅の記憶の画像は残す
  assert.equal(JSON.stringify([s.people.B.name, s.people.B.element, s.people.B.likes]), card);
  assert.equal(C.setAvatar(s, 'A', 'B', { clear: true }).error, 'forbidden');
});

test('SP-04 年代・性別は任意で片方だけでも。「ページに出す」を選んだ時だけ公開。10代・未成年の可能性は年代を出さない', () => {
  let s = fresh();
  s = C.setAgeGender(s, 'B', 'B', { age: '20代', agePublic: true }).state;
  assert.equal(pub(s, 'B', 'A').age, '20代');
  assert.equal(pub(s, 'B', 'A').gender, undefined);
  s = C.setAgeGender(s, 'B', 'B', { gender: '女性' }).state;
  assert.equal(pub(s, 'B', 'A').gender, undefined);   // 出すと選ぶまでは出ない
  s = C.setAgeGender(s, 'B', 'B', { genderPublic: true }).state;
  assert.equal(pub(s, 'B', 'A').gender, '女性');
  s = C.setAgeGender(s, 'B', 'B', { age: '10代', agePublic: true }).state;
  assert.equal(s.people.B.agePublic, false);
  assert.equal(pub(s, 'B', 'A').age, undefined);
  // v6.4（運営者の指示 12/18）：年齢は数値でも入れられる。ただし18歳未満は保存できてもページに出さない（旧：17歳は保存できない）
  assert.equal(C.setAgeGender(s, 'B', 'B', { age: '7歳' }).ok, false);
  s = C.setAgeGender(s, 'B', 'B', { age: '17歳', agePublic: true }).state;
  assert.equal(s.people.B.agePublic, false);
  assert.equal(pub(s, 'B', 'A').age, undefined);
  s = C.setAgeGender(s, 'B', 'B', { age: '17歳以上', agePublic: true }).state;
  assert.equal(pub(s, 'B', 'A').age, undefined);
  s = fresh(); s.people.B.minor = true;
  s = C.setAgeGender(s, 'B', 'B', { age: '20代', agePublic: true }).state;
  assert.equal(pub(s, 'B', 'A').age, undefined);
});

test('SP-05 最初の声かけ：星縁にないチャットを案内しない。X を開くボタン。相互スターは X の相互フォローとは別', () => {
  const opts = profiles.options.firstContact;
  assert.ok(opts.includes('Xのリプから気軽に') && opts.includes('Discordは仲良くなってから'));
  assert.ok(!JSON.stringify(profiles).includes('スタンプやチャット'));
  assert.ok(!/最初はチャットから/.test(JSON.stringify(profiles)));
  const s = fresh();
  assert.ok(Object.values(s.people).every((p) => p.firstContact !== 'まずはスタンプやチャットから'));
  const app = read('js/seien-app.js');
  assert.ok(!/X で話す</.test(app));
  assert.match(app, /X を開く/);
  assert.match(app, /X の相互フォローとは別です/);
  assert.doesNotMatch(app, /最初の声かけ：|>最初の連絡</);   // 第9回：距離の縮め方に置き換え
});

test('SP-06 販売は一行：無料の一節と「タイプ解説を読む ›」。価格・購入は押した先（タイプ共通と明記）', () => {
  const pv = TR.preview('CRCT', { CRCT: { name: '透徹者', keywords: '' } });
  assert.ok(pv.sample.endsWith('。') && pv.sample.length > 10);
  const app = read('js/seien-app.js');
  assert.match(app, /function reportLine/);
  assert.match(app, /のタイプ解説を読む/);
  assert.match(app, /タイプ共通<\/span><b>/);
  assert.match(app, /無料で読める一節/);
  // 第1段階の私らしさに、章の一覧や価格の箱を出さない
  const eti = app.slice(app.indexOf('function etiSection'), app.indexOf('if (o.own) {', app.indexOf('function etiSection')));
  assert.ok(!/typeReportBlock\(/.test(eti));
});

test('SP-07 はじめての人の入口：4つの大きなパネルはなく、見本のカード・作るボタン・ログインだけ', () => {
  const app = read('js/seien-app.js');
  const g = app.slice(app.indexOf('V.card = function'), app.indexOf("if (!F('search'))", app.indexOf('V.card = function')));
  assert.ok(!/realm\(/.test(g) && !/cardShelf\(/.test(g));
  assert.match(g, /自分のカードを作る/);
  assert.match(g, /#\/login/);
});

test('SP-08 伝えたいこと3つ：3つまで・20字まで。候補は本人のページから作り、自動では公開しない', () => {
  let s = fresh();
  assert.deepEqual(pub(s, 'B', 'A').highlights.map((x) => x.text), ['景色を撮るのが好き', 'お気に入りは氷元素', '夜にのんびりマルチ']);
  const sug = C.highlightSuggestions(s.people.B);
  assert.ok(sug.some((x) => x.text === 'お気に入りは氷元素'));
  assert.ok(sug.every((x) => x.text.length <= C.HL_TEXT_MAX));
  assert.equal(C.setHighlights(s, 'B', 'B', [{}, {}, {}, {}]).ok, false);
  assert.equal(C.setHighlights(s, 'A', 'B', []).error, 'forbidden');
  s = C.setHighlights(s, 'B', 'B', [{ icon: 'bad', text: 'あ'.repeat(40) }]).state;
  assert.deepEqual(s.people.B.highlights, [{ icon: 'star', text: 'あ'.repeat(C.HL_TEXT_MAX) }]);
  s = fresh(); s.people.N && (s.people.N.highlights = []);
  assert.equal((s.people.C.highlights || []).length, 0);   // 見本以外は空のまま（必須ではない）
});

test('SP-09 今の気分：決まった8つから一つ。ひとことは任意。外すこともできる', () => {
  let s = fresh();
  assert.equal(pub(s, 'B', 'A').mood.key, 'multi');
  assert.equal(C.setMood(s, 'B', 'B', 'party').ok, false);
  s = C.setMood(s, 'B', 'B', 'rest', '今週は忙しいです').state;
  assert.equal(pub(s, 'B', 'A').mood.note, '今週は忙しいです');
  s = C.setMood(s, 'B', 'B', '').state;
  assert.equal(pub(s, 'B', 'A').mood, null);
  assert.equal(Object.keys(C.MOODS).length, 8);
});

test('SP-10 訪問時の共通点：公開している情報だけ。点数は出さず、言い切らない', () => {
  let s = fresh();
  const c = C.commonFor(s, 'B', 'S6');
  assert.ok(c.chips.includes('氷元素が好き'));
  assert.match(c.sentence, /ようです。$/);
  assert.equal(C.commonFor(s, 'B', 'B'), null);
  assert.ok(!/\d+%|点/.test(JSON.stringify(c)));
  // 好きなものを隠すと、好きなものの共通点は出さない
  const before = C.commonFor(s, 'A', 'B').chips;
  s.people.B.blocks.forEach((b) => { if (b.id === 'likes' || b.id === 'about') b.show = false; });
  const after = C.commonFor(s, 'A', 'B').chips;
  assert.ok(before.includes('世界探索') && !after.includes('世界探索'));
  // おすすめ（第2段階）の共通点は別の関数のまま
  assert.ok(Array.isArray(C.commonPoints(s, 'A', 'B')));
});

test('SP-11 人物欄：写真の横に名前。証のエンブレムは名前の下に出さず、元素の印とタイプ名だけ', () => {
  const app = read('js/seien-app.js');
  assert.ok(!/function heroProof/.test(app));
  const hero = app.slice(app.indexOf('function heroHtml'), app.indexOf('function cardFigure'));
  assert.match(hero, /class="hero-row"/);
  assert.match(hero, /class="pf-type"/);
  assert.ok(!/proofEmb\(/.test(hero));
});

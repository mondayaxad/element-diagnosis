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
  s.people.B.blocks.forEach((b) => { if (b.id === 'gallery') b.show = false; });
  assert.equal((pub(s, 'B', 'A').spot || {}).photo || null, null);
  assert.ok(pub(s, 'B', 'B').spot.photo);
  s = fresh(); s.people.B.visibility.gallery = 'connected';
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
  assert.equal(Object.keys(s.people.B.media).length, 0);   // 使わなくなった画像は端末からも消す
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
  assert.equal(C.setAgeGender(s, 'B', 'B', { age: '17歳' }).ok, false);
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
  assert.match(app, /最初の声かけ：/);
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

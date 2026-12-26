'use strict';
// 第31回：カードを作って登録した瞬間に、もう自分のページがある（入れたものは使い、本人の意思や価値観は勝手に補わない）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const C = require('../js/seien-core.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const fresh = () => C.initialState(demo, { sessionId: 't', profiles });
const read = (f) => fs.readFileSync(f, 'utf8');
const CARD = { v: 1, theme: 'silver', accent: 'cryo', sample: false, name: '澪', bio: '気軽に一緒に旅を。', oshi: ['旅の仲間'], ar: '60', timeShow: true, timeStart: '21:00', timeEnd: '24:00', devices: ['PC', 'iOS'], vc: 'ok', favorites: ['cryo'], tags: [], battle: [], gender: 'female', age: { mode: 'decade', decade: '20' }, mbti: 'INFJ' };

test('R31-01 カードから引き継ぐ：名前・一言・推し・冒険ランク・活動時間・環境・VC・好きな元素・MBTI・テーマ元素、カードのデザイン（夜→夜紺・白銀→白銀）', () => {
  const x = C.cardToProfile(CARD);
  assert.equal(x.mbti, 'INFJ'); assert.equal(x.pageTheme, 'silver'); assert.equal(x.cardElement, 'cryo'); assert.equal(x.ar, '60');
  assert.equal(C.cardToProfile(Object.assign({}, CARD, { theme: 'night' })).pageTheme, 'night');
  assert.equal(C.cardToProfile(Object.assign({}, CARD, { theme: 'edge' })).pageTheme, 'night');
  assert.equal(C.cardToProfile(Object.assign({}, CARD, { mbti: 'XXXX' })).mbti, undefined);
  let s = fresh(); const r = C.setShared(s, 'N', 'N', x); assert.ok(r.ok); s = r.state;
  const n = s.people.N;
  assert.equal(n.design.theme, 'silver'); assert.equal(n.mbti, 'INFJ'); assert.equal(n.element, '氷'); assert.equal(n.hours, '21:00–24:00');
});

test('R31-02 本人の意思に関わるものは空のまま：自己紹介・今の気分・付き合い方・リンクは設定しない。年代・性別は引き継いでも公開しない', () => {
  let s = fresh(); s = C.setShared(s, 'N', 'N', C.cardToProfile(CARD)).state;
  const n = s.people.N;
  assert.equal(n.about, ''); assert.ok(!n.mood || !n.mood.key); assert.equal(C.welcomeIsSet(n), false); assert.equal((n.links || []).length, 0);
  assert.equal(n.age, '20代'); assert.equal(n.gender, '女性'); assert.notEqual(n.agePublic, true); assert.notEqual(n.genderPublic, true);
  s = C.completeSetup(s, 'N', 'N').state;
  const pub = C.publicProfile(s, 'N', 'A');
  assert.equal(pub.age, undefined); assert.equal(pub.gender, undefined); assert.equal(pub.mbti, 'INFJ');
});

test('R31-03 並び：名前の欄（旅人のプロフィール）→ 旅人の記録（カード）→ 付き合い方 → 診断から分かる私 → 原神での私 → 好きなもの・価値観 → 私の世界', () => {
  // 第35回で並びを変更（tests/seien_r35.test.js）：基本情報は「原神での私」の先頭、カードは領域のあと
  assert.deepEqual(C.AREA_ORDER, ['journey', 'welcome', 'self', 'about', 'world']);
  const app = read('js/seien-app.js');
  // v6.3（12/18 運営者の指示）：「私の旅」はカード → 好きなキャラ → 好きな元素・戦い方 → プレイ情報 → UID → 編成 → 好きなこと・旅の楽しみ方（旧：journeyHead の一枠）
  assert.match(app, /v63Head\('journey', '私の旅', 'card-edit', o\) \+ \(card \? '<div class="pf-record" id="pf-record">' \+ card/);
  assert.match(app, /var jr = favV63\(p, o\) \+ elbV63\(p, o\) \+ basicV63\(p, o\) \+ \(uid \? '<div class="v63-uid">' \+ uid \+ '<\/div>' : ''\) \+ party \+ playV63\(p, o\);/);
  // 空なら出さない（本人には入れる入口だけ）
  assert.match(app, /if \(!rows\) return v63Own\(o\) \?/);
});

test('R31-04 表紙の画像がない間は、カードの背景（デザイン×テーマ元素×段階）を使う', () => {
  const app = read('js/seien-app.js');
  assert.match(app, /'\/assets\/traveler\/silver\/' \+ el \+ '\/s' \+ stage \+ '\.webp'/);
  assert.match(app, /'\/assets\/traveler\/night\/' \+ el \+ '\/bg\.webp'/);
  for (const el of ['pyro', 'hydro', 'cryo', 'electro', 'anemo', 'geo', 'dendro']) {
    assert.ok(fs.existsSync(`assets/traveler/night/${el}/bg.webp`), el);
    for (let i = 1; i <= 4; i++) assert.ok(fs.existsSync(`assets/traveler/silver/${el}/s${i}.webp`), el + i);
  }
});

test('R31-05 育てる案内は本人だけ。カードの画像は本人が選んだ時だけ、押した瞬間に渡し、星縁が受け取ったら消す', () => {
  const app = read('js/seien-app.js');
  assert.match(app, /else if \(!LIVE\.on && owner && P1 && o\.home\) h \+= growGuide\(m\);/, '12/22：実データの画面では出さない');
  assert.match(app, /localStorage\.removeItem\(KEY\)/);
  assert.match(app, /me\(\)\.avatar\) return;/);   // 設定済みのアイコンは変えない
  const st = read('js/traveler-studio.js');
  assert.match(st, /\$\('seienLink'\)\.addEventListener\('click', handoffAvatar\)/);
  assert.match(st, /if \(!photo \|\| !\$\('seienAva'\)\.checked\) return;/);
  // 初期値に「フレンド募集中」などを入れない
  assert.doesNotMatch(read('js/seien-core.js').slice(read('js/seien-core.js').indexOf('function cardToProfile'), read('js/seien-core.js').indexOf('function setShared')), /welcome|mood|about/);
});

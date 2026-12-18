'use strict';
// 第35回：原神での私・タグの整理・戦闘スタイル3つ・20歳以上・交流設定をあとで・送受信履歴
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const C = require('../js/seien-core.js');
const T = require('../js/traveler-card.js');
const D = require('../js/traveler-data.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const fresh = () => C.initialState(demo, { sessionId: 't', profiles });
const read = (f) => fs.readFileSync(f, 'utf8');

test('R35-01 螺旋挑戦・高難度挑戦・ボス戦・腕試し（旧名）は、原神で好きなことの「高難度攻略」へ（運営者の指示で改名）', () => {
  for (const t of ['螺旋挑戦', '高難度挑戦']) {
    assert.equal(C.CARD_TAG_ALIAS[t], '高難度攻略');
    assert.equal(D.TAG_ALIAS[t], '高難度攻略');
    assert.deepEqual(T.normalizeState({ tags: [t] }, D).tags, ['高難度攻略']);
    assert.deepEqual(C.cardToProfile({ name: 'A', tags: [t] }).battle || [], []);
  }
  assert.equal(C.battleById('abyss').label, '高難度攻略', '戦闘スタイルの高難度攻略は残す');
  // 両方選んでもそれぞれの欄に残る
  const p = C.cardToProfile({ name: 'A', tags: ['高難度攻略'], battle: ['abyss'] });
  assert.equal('likes' in p, false, 'v6.1：カードのタグはページの好きなものへ移さない'); assert.deepEqual(p.battle, ['abyss']);
});

test('R35-02 戦闘スタイルは3つまで。保存済みの4つは消さない（次の編集で3つに選び直す）', () => {
  assert.equal(C.BATTLE_MAX, 3); assert.equal(C.BATTLE_KEEP, 4); assert.equal(T.BATTLE_MAX, 3);
  let s = fresh();
  const four = C.BATTLE_STYLES.slice(0, 4).map((b) => b.id);
  assert.equal(C.setBattle(s, 'B', 'B', four).error, 'battle_limit');
  assert.equal(C.setBattle(s, 'B', 'B', four.slice(0, 3)).ok, true);
  assert.deepEqual(T.normalizeState({ battle: four }, D).battle, four, 'カードも4つは残す');
  assert.deepEqual(C.cardToProfile({ name: 'A', battle: four }).battle, four);
  const x = JSON.parse(JSON.stringify(demo)); const b = x.people.find((q) => q.id === 'B'); b.battle = four;
  assert.deepEqual(C.initialState(x, { sessionId: 't' }).people.B.battle, four, '読み込みでも消えない');
});

test('R35-03 原神で好きなこと：3つまで。未保存の人は好きなものから自動で拾う', () => {
  assert.equal(C.PLAY_MAX, 3);
  assert.deepEqual(C.cleanPlay(['世界探索', '読書', 'ゲーム内撮影', 'ストーリー鑑賞', '推し活']), ['世界探索', 'ゲーム内撮影', 'ストーリー鑑賞']);
  assert.deepEqual(C.playOf({ likes: ['読書', '世界探索', '猫好き'] }), ['世界探索']);
  assert.deepEqual(C.playOf({ play: [], likes: ['世界探索'] }), [], '本人が空にしたら空のまま');
  assert.equal(D.LIMITS.play, 3);
  assert.equal(T.normalizeState({ play: ['世界探索', 'ゲーム内撮影', 'ストーリー鑑賞', '推し活'] }, D).play.length, 3);
  // 古い名前は同じ意味の新しい名前に。意味があいまいな「写真」はそのまま
  assert.equal(C.likeName('写真撮影'), 'ゲーム内撮影');
  assert.equal(C.likeName('写真'), '写真');
});

test('R35-04 年齢の表示に「20歳以上」。年齢確認は別（自己申告では変わらない）', () => {
  assert.ok(C.AGE_BANDS.includes('20歳以上'));
  let s = fresh();
  const before = s.people.B.minor;
  const r = C.setAgeGender(s, 'B', 'B', { age: '20歳以上' });
  assert.equal(r.ok, true); assert.equal(r.state.people.B.age, '20歳以上');
  assert.equal(r.state.people.B.minor, before, '年齢確認の状態は変えない');
  assert.equal(T.ageText({ age: { mode: 'adult' } }), '20歳以上');
  assert.equal(C.cardToProfile({ name: 'A', age: { mode: 'adult' } }).age, '20歳以上');
});

test('R35-05 交流設定を「あとで」：公開ページは見られる。今日の星縁には出ない。既存の人の設定は変えない', () => {
  const s = fresh();
  const id = Object.keys(s.people).find((k) => k !== 'B' && C.pickEligible(s, 'B', k));
  assert.ok(id);
  const x = JSON.parse(JSON.stringify(s)); x.people[id].setupDone = false;
  const r = C.completeSetup(x, id, id, { skipSocial: true });
  assert.equal(r.ok, true);
  assert.equal(r.state.people[id].published, true);
  assert.equal(r.state.people[id].recommend, false);
  assert.ok(C.publicProfile(r.state, id, null), '共有リンクから見られる');
  assert.equal(C.pickEligible(r.state, 'B', id), false, '今日の星縁には出ない');
  // 設定済みの人が開き直しても、紹介の設定は変わらない
  const again = C.completeSetup(s, id, id, { skipSocial: true });
  assert.notEqual(again.state.people[id].recommend, false);
  // 本人が紹介を有効にすると候補に戻る
  const on = C.setRecommend(r.state, id, id, true);
  assert.equal(C.pickEligible(on.state, 'B', id), true);
});

test('R35-06 ハート・スターの記録は当事者だけ。第三者には出ない', () => {
  const s = fresh();
  const third = Object.keys(s.people).find((k) => k !== 'B' && k !== 'S7' && k !== 'S9');
  // B 宛ての共感・スターは B には届いた記録として、送った側には送った記録として出る
  assert.ok(C.reactionLog(s, 'B', 'heart', 'in').some((e) => e.id === 'S9'));
  assert.ok(C.reactionLog(s, 'S9', 'heart', 'out').some((e) => e.id === 'B'));
  assert.ok(C.reactionLog(s, 'B', 'star', 'in').some((e) => e.id === 'S7'));
  assert.ok(C.reactionLog(s, 'S7', 'star', 'out').some((e) => e.id === 'B'));
  // 第三者の記録には B と S9／S7 の間のことは出ない（記録は本人の分だけ）
  for (const kind of ['heart', 'star']) for (const dir of ['in', 'out']) {
    const src = kind === 'heart' ? s.hearts : s.starTransfers;
    const ids = C.reactionLog(s, third, kind, dir).map((e) => e.id);
    const allowed = new Set(src.filter((x) => (dir === 'in' ? x.to : x.from) === third).map((x) => (dir === 'in' ? x.from : x.to)));
    ids.forEach((i) => assert.ok(allowed.has(i), kind + dir + ':' + i));
  }
  assert.deepEqual(C.reactionLog(s, 'nobody', 'heart', 'in'), []);
});

test('R35-07 プロフィール：上部→原神での私→付き合い方→診断→好きなもの・作品。作品へ飛べる', () => {
  assert.deepEqual(C.AREA_ORDER, ['journey', 'welcome', 'self', 'about', 'world']);
  const app = read('js/seien-app.js');
  assert.match(app, /function journeyHead\(/);
  assert.match(app, /function heroJumps\(/);
  assert.match(app, /id="pf-works"/);
  assert.match(app, /推しキャラ/);
  assert.match(app, /setup-skip/);
  assert.match(app, /あとで設定する/);
  // 推しキャラは「原神での私」で一度だけ（後ろの上書きで好きなもの欄に推しを出さない）
  const ov = app.slice(app.indexOf('  SEC.likes = function'), app.indexOf('  SEC.eti = etiSection;'));
  assert.ok(ov && !/p\.oshi/.test(ov));
  // 作品・リンクが空なら見出しも出さない
  assert.match(app, /return w \? '<span id="pf-works"><\/span>' \+ w : ''/);
});

test('R35-08 カード作成：プレビューが縮むたびに表示が繰り返される不具合（縮小をやめ、上に固定した写しを出す）', () => {
  const html = read('traveler.html'), js = read('js/traveler-studio.js');
  assert.match(html, /id="miniPv"/);
  assert.ok(html.indexOf('id="miniPv"') < html.indexOf('class="preview"'), 'スクリプトより前に置く');
  assert.ok(!/\.preview\.mini\b/.test(html), '大きさの変わる縮小表示はやめた');
  assert.match(js, /copyMini/);
});

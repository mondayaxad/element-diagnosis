'use strict';
// 第9回：関係が始まる瞬間を想像できるように（距離の縮め方・一緒に旅をするなら・身近な価値観・声をかけるきっかけ・写真と文章）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../js/seien-core.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const fresh = () => C.initialState(demo, { sessionId: 't', profiles });
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const pub = (s, id, viewer) => C.publicProfile(s, id, viewer);

test('RL-01 距離の縮め方：7つから3つまで・補足は60字まで。本人だけが変えられる', () => {
  assert.equal(C.CLOSENESS.length, 7);
  let s = fresh();
  assert.deepEqual(pub(s, 'B', 'A').closeness, ['一緒にマルチしながら仲良くなりたい', '自然に距離が縮まるとうれしい', '自分から誘うのは少し苦手']);
  assert.equal(C.setCloseness(s, 'B', 'B', C.CLOSENESS.slice(0, 4)).error, 'welcome');
  assert.equal(C.setCloseness(s, 'B', 'B', ['チャットで話したい']).error, 'welcome');
  assert.equal(C.setCloseness(s, 'A', 'B', []).error, 'forbidden');
  s = C.setCloseness(s, 'B', 'B', ['気軽にリプを送り合いたい'], 'x'.repeat(90)).state;
  assert.equal(pub(s, 'B', 'A').closenessNote.length, C.CLOSE_NOTE_MAX);
});

test('RL-02 以前の「最初の連絡」は、近い「距離の縮め方」に置き換えて読み込む（未設定は推測しない）', () => {
  const p = JSON.parse(JSON.stringify(profiles));
  p.details.C = Object.assign({}, p.details.C, { firstContact: 'Xは相互フォロー後にDM歓迎' }); delete p.details.C.closeness;
  p.details.S6 = Object.assign({}, p.details.S6); delete p.details.S6.closeness; delete p.details.S6.firstContact;
  const s = C.initialState(demo, { sessionId: 't', profiles: p });
  assert.deepEqual(s.people.C.closeness, ['まずはXで相互フォローから']);
  assert.deepEqual(s.people.S6.closeness, []);
  const app = read('js/seien-app.js');
  assert.doesNotMatch(app, /最初の声かけ：|>最初の連絡</);
  // v6.3（12/18 運営者の指示）：「どんなふうに仲良くなりたい」は画面に出さない（保存済みの値と読み込みの置き換えは残す）
  assert.doesNotMatch(app, /どんなふうに仲良くなりたい？/);
});

test('RL-03 一緒に旅をするなら：遊び方・時間・交流の希望から候補を作る（外部AIなし）。文140字・3つまで', () => {
  const s = fresh();
  const c = C.composeTogether(s.people.B);
  assert.match(c.text, /景色/); assert.match(c.text, /関係が好きです。$/);
  assert.ok(c.points.includes('夜にのんびり遊ぶことが多い'));
  assert.equal(C.setTogether(s, 'B', 'B', { text: 'a', points: ['1', '2', '3', '4'] }).error, 'welcome');
  assert.equal(C.setTogether(s, 'A', 'B', { text: 'a' }).error, 'forbidden');
  const r = C.setTogether(s, 'B', 'B', { text: 'あ'.repeat(200), points: ['夜に遊ぶ'] });
  assert.equal(pub(r.state, 'B', 'A').together.text.length, C.TOGETHER_MAX);
  // 名前のすぐ後に出す
  const app = read('js/seien-app.js');
  // v6.2 S6（運営方針で確定・2026-12-17）：公開 URL と同じ並び。顔と声 → 私について → 交流 → 私の旅（カード → 好きなキャラ → 活動時間・遊び方 → 一緒に旅をするなら）→ 私らしさ
  //   旧：運営者の指示（2026-12-16）名前の欄 → 診断から分かる私 → カード → 原神での私 → 一緒に旅をするなら
  const rp = app.slice(app.indexOf('function renderProfile('), app.indexOf('function statsLine('));
  const at = (x) => { const i = rp.indexOf(x); assert.ok(i > 0, x); return i; };
  // v6.3（12/18 運営者の指示）：「一緒に旅をするなら」は画面に出さない（composeTogether と保存済みの値は残す）。並びは bodyV63 に1か所
  const bv = app.slice(app.indexOf('function bodyV63('), app.indexOf('function renderProfile('));
  const bt = (x) => { const i = bv.indexOf(x); assert.ok(i > 0, x); return i; };
  assert.ok(at('h += heroHtml(') < at('var bv = bodyV63('));
  assert.ok(bt('body += aboutV63(') < bt("v63Head('welcome', '交流'"));
  assert.ok(bt("v63Head('welcome', '交流'") < bt("v63Head('journey', '私の旅'"));
  assert.ok(bt("v63Head('journey', '私の旅'") < bt("v63Head('self', S6_AREA.self"));
  assert.ok(bt("v63Head('self', S6_AREA.self") < bt('valuesV63(p, o)'));
  assert.doesNotMatch(bv, /togetherHtml\(/);
});

test('RL-04 身近な価値観：6つの質問。答えは残し、ページに飾るのは3つまで（ほかは本人だけ）', () => {
  assert.equal(C.RV_QUESTIONS.length, 6);
  assert.ok(C.RV_QUESTIONS.some((q) => q.q === '自分から誘うタイプ？' && q.opts.includes('誘われるとうれしいタイプ')));
  let s = fresh();
  const vals = C.RV_QUESTIONS.slice(0, 5).map((q) => ({ q: q.q, a: q.opts[0], show: true }));
  s = C.setProfile(s, 'B', 'B', { values: vals }, profiles.options).state;
  assert.equal(s.people.B.values.length, 5);
  assert.equal(pub(s, 'B', 'A').values.length, C.VALUES_SHOW_MAX);
  assert.equal(pub(s, 'B', 'B').values.length, 5);
  assert.ok(pub(fresh(), 'B', 'A').values.every((v) => v.show !== false));
  assert.ok(!pub(fresh(), 'B', 'A').values.some((v) => v.q === '休日の過ごし方'));
});

test('RL-05 声をかけるきっかけ：公開している内容だけから。ブロック・未成年・本人には出さない。お休み中は誘わない', () => {
  let s = fresh();
  const t = C.talkTopics(s, 'A', 'B');
  assert.ok(t.topics.includes('お気に入りの撮影スポットはありますか？'));
  assert.ok(t.topics.length <= 3);
  assert.equal(C.talkTopics(s, 'B', 'B'), null);
  s.people.B.minor = true; assert.equal(C.talkTopics(s, 'A', 'B'), null);
  s = fresh(); s.people.B.blocks.forEach((b) => { if (b.id === 'likes' || b.id === 'about' || b.id === 'playstyle') b.show = false; });
  assert.ok(!C.talkTopics(s, 'A', 'B').topics.some((x) => /撮影|雪の街/.test(x)));
  s = fresh(); s = C.setMood(s, 'B', 'B', 'rest').state;
  const r = C.talkTopics(s, 'A', 'B'); assert.ok(r.rest); assert.ok(!r.topics.some((x) => /今度/.test(x)));
});

test('RL-06 写真と文章：ギャラリーのブロックに文章と、横長1枚・横並び2枚・3枚組。テンプレート「私の旅の記憶」', () => {
  const s = fresh();
  const c1 = pub(s, 'B', 'A').custom.c1;
  assert.equal(c1.layout, 'trio'); assert.match(c1.body, /静かな夜の景色/);
  const core = read('js/seien-core.js');
  assert.match(core, /memory: \{ type: 'gallery', ja: '私の旅の記憶'/);
  assert.match(core, /wide: 1, pair: 1, trio: 1/);
});

test('RL-07 言葉の統一：私のページ・私との付き合い方・私のパーティ・戦い方のこだわり・私が大切にしていること・旅の楽しみ方', () => {
  const b = profiles.options.blocks;
  assert.equal(b.welcome, '私との付き合い方'); assert.equal(b.party, '私のパーティ'); assert.equal(b.battle, '戦い方のこだわり');
  assert.equal(b.values, '私が大切にしていること'); assert.equal(b.playstyle, '旅の楽しみ方');
  assert.equal(C.AREAS.welcome, '私との付き合い方');
  const app = read('js/seien-app.js');
  assert.match(app, /\['me', '私のページ', I\.user\]/);
  assert.match(app, /どんな仲間と出会いたい？/);
});

test('RL-08 相性画面：タイプ共通の解説（相手のタイプを知る）と、二人の診断から作る相性レポートを分けて出す', () => {
  const app = read('js/seien-app.js');
  const cp = app.slice(app.indexOf('function compatPhase1'), app.indexOf('var SHOWCASE'));
  assert.match(cp, /さんのタイプを知る/);
  // 第15回：500円の相性レポートは「二人の相性解析」（1,000円・双方の同意）に置き換え
  assert.match(cp, /pairOffer\(who\)/);
  const po = app.slice(app.indexOf('function pairOffer'), app.indexOf('function pairAllowBox'));
  assert.match(po, /二人の相性解析/); assert.match(po, /お二人の診断データから/);
  assert.ok(cp.indexOf('さんのタイプを知る') < cp.indexOf('pairOffer(who)'));
});

test('RL-09 新しい計測イベントは送信項目を増やさない', () => {
  for (const n of ['together_set', 'talk_copy']) assert.ok(C.eventPayload(n, {}), n);
  const e = C.eventPayload('talk_copy', { text: '本文', name: '澪' });
  assert.equal(e.params.text, undefined); assert.equal(e.params.name, undefined);
});

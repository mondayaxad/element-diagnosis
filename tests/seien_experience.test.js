// 星縁（仮）第1段階・第3回：マイページ＝自分のページ／私の記録／ワンタップ共有／スターに理由／相性から交流へ（js/seien-core.js と画面の配線）
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../js/seien-core.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const fresh = () => C.initialState(demo, { sessionId: 't', profiles });
const APP = fs.readFileSync(path.join(__dirname, '../js/seien-app.js'), 'utf8');

test('EX-01 スターに添える理由は定型文5つだけ。保存され、届いた側の一覧に出る', () => {
  assert.deepEqual(Object.values(C.STAR_REASONS), ['推しが同じ', '一緒にゲームをしたい', '趣味や価値観が似ている', 'プロフィールが素敵', 'もっと話してみたい']);
  let s = fresh();
  let r = C.sendStar(s, 'S1', 'B', null, 'd1', 'game'); assert.equal(r.ok, true); s = r.state;
  assert.equal(s.starTransfers[s.starTransfers.length - 1].reason, 'game');
  const got = C.reactionSummary(s, 'B').stars.filter((x) => x.from === 'S1')[0];
  assert.equal(got.reason, 'game');
});

test('EX-02 理由なしでも送れる。定型にない理由（自由記述）は受け付けず、何も増えない', () => {
  const s = fresh();
  const r = C.sendStar(s, 'S1', 'B', null, 'd1'); assert.equal(r.ok, true);
  assert.equal('reason' in r.state.starTransfers[r.state.starTransfers.length - 1], false);
  const bad = C.sendStar(s, 'S1', 'B', null, 'd1', 'よろしくお願いします！');
  assert.equal(bad.ok, false); assert.equal(bad.error, 'reason'); assert.equal(bad.state.starTransfers.length, s.starTransfers.length);
});

test('EX-03 理由を添えても、上限・ブロック・未成年の判断は変わらない', () => {
  let s = fresh();
  for (const to of ['S1', 'S2', 'S3']) s = C.sendStar(s, 'B', to, null, 'd1', 'talk').state;
  assert.equal(C.sendStar(s, 'B', 'S4', null, 'd1', 'talk').error, 'star_limit');
  s = fresh(); s.people.S2.minor = true;
  assert.equal(C.sendStar(s, 'B', 'S2', null, 'd1', 'oshi').error, 'minor');
});

test('EX-04 最初の交流のおすすめは、共通点から定型文で3つまで。共通点がなくても空にしない', () => {
  const s = fresh();
  s.people.B.likes = ['写真', '世界探索']; s.people.S1.likes = ['写真', '世界探索', '音楽'];
  s.people.B.oshi = ['風の詩人']; s.people.S1.oshi = ['風の詩人'];
  const t = C.firstTopics(s, 'B', 'S1');
  assert.deepEqual(t, ['好きなキャラクターについて話す', 'お気に入りの撮影スポットを紹介し合う', 'のんびり一緒に探索する']);
  s.people.S2.likes = ['料理']; s.people.S2.oshi = []; s.people.B.oshi = [];
  const t2 = C.firstTopics(s, 'B', 'S2');
  assert.ok(t2.length >= 1 && t2.length <= 3);
  assert.ok(t2.includes('プロフィールで気になったことを聞いてみる'));
  assert.deepEqual(C.firstTopics(s, 'B', 'B'), []);
});

test('EX-05 相性の見出しは断定しない（「相性抜群」「運命」などは使わない）', () => {
  const all = [[0, 0], [1, 0], [0, 2], [1, 1], [3, 2]].map(([a, b]) => C.resonanceHeadline(a, b));
  assert.equal(C.resonanceHeadline(2, 0), '共通の楽しみを見つけやすい二人');
  for (const h of all) assert.doesNotMatch(h, /抜群|運命|最高|相性が良い|合わない|最悪/);
});

test('EX-06 画面は「マイページ・私の記録・つながり」の3つ。旅人カードのタブと #/published への遷移は第1段階で使わない', () => {
  assert.match(APP, /\['me', 'マイページ', I\.user\], \['archive', '私の記録', I\.book\], \['connect', 'つながり'/);
  assert.match(APP, /V\.archive = function/);
  // 共有はメニュー（シート）で開く
  assert.match(APP, /if \(!F\('interaction'\)\) shareMenu\(\); else go\('#\/published'\)/);
  // マイページは自分のプロフィールを描く。#/profile と #/card は #/me に寄せる
  assert.match(APP, /if \(!F\('interaction'\)\) return meProfile\(\);/);
  assert.match(APP, /history\.replaceState\(null, '', '#\/me'\); return V\.me\(\);/);
});

test('EX-07 公開時の見え方では下のメニューと編集の道具を出さない／証は購入状態から自動で、本人は飾るかだけ選ぶ', () => {
  assert.match(APP, /noNav = \(r\.name === 'me' && !!UI\.previewAs\)/);
  assert.match(APP, /owner = o\.own && !UI\.previewAs/);
  assert.match(APP, /data-act="proof-pub"/);
  assert.doesNotMatch(APP, /data-act="proof-tier/);
});

test('EX-08 新しい計測イベント（共有メニュー・私の記録・レポートを開く）は送信項目が増えない', () => {
  for (const n of ['share_open', 'archive_view', 'report_open']) assert.ok(C.eventPayload(n, { source: 'x' }), n);
  const e = C.eventPayload('archive_view', { mode: 'has', name: '澪', uid: '123' });
  assert.equal(e.params.name, undefined); assert.equal(e.params.uid, undefined);
});

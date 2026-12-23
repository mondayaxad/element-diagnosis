// 追補v2 §2：新しいページの公開の既定・初回の公開確認・反応した人の表示（js/seien-core.js と画面の文言）
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../js/seien-core.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const fresh = () => C.initialState(demo, { sessionId: 't', profiles });
const app = fs.readFileSync(path.join(__dirname, '..', 'js', 'seien-app.js'), 'utf8');
const srv = fs.readFileSync(path.join(__dirname, '..', 'lib', 'starconnect.mjs'), 'utf8');

test('PB-01 はじめて公開する新しいページは「紹介・おすすめ」が既定で ON', () => {
  let s = fresh();
  assert.equal(s.people.N.published, false);
  s = C.setShared(s, 'N', 'N', { name: '朔' }).state;
  const r = C.completeSetup(s, 'N', 'N'); assert.equal(r.ok, true);
  assert.equal(r.state.people.N.listed, true);
  assert.equal(r.state.people.N.recommend, true);
});

test('PB-02 既存ユーザーが明示的に OFF にした掲載は、公開し直しても上書きしない', () => {
  let s = fresh();
  s = C.setShared(s, 'N', 'N', { name: '朔' }).state;
  s = C.completeSetup(s, 'N', 'N').state;
  s.people.N.listed = false; s.people.N.recommend = false; s.people.N.published = false;   // 本人が掲載を外し、公開もやめた
  const r = C.completeSetup(s, 'N', 'N'); assert.equal(r.ok, true);
  assert.equal(r.state.people.N.listed, false);
  assert.equal(r.state.people.N.recommend, false);
});

test('PB-03 公開は確認を経てから（確認して公開する→公開確認→この内容で公開する）。チェックリストは置かない', () => {
  assert.match(app, /else if \(a === 'publish-now'\) \{ if \(needAuth\('#\/me'\)\) return; publishConfirm\(\); return; \}/);
  const pc = app.slice(app.indexOf('function publishConfirm('), app.indexOf('// 共有はワンタップのメニュー'));
  for (const t of ['公開確認', '公開ページを確認', '紹介・おすすめへの掲載', '相性解析の受付', '私らしさ', 'あとから設定で変更できます。反応した人の表示名は公開されます。', '公開設定を変更する', 'この内容で公開する', '今は公開しない']) assert.ok(pc.includes(t), t);
  assert.doesNotMatch(pc, /type="checkbox"/);
  assert.match(app, /else if \(a === 'publish-go'\) \{\n      if \(needAuth\('#\/me'\)\) return;\n      [\s\S]{0,500}?var a0 = xApply\(s, pxd\); return a0\.ok \? C\.completeSetup\(a0\.state, s\.me, s\.me\) : a0;/);
});

test('PB-04 反応の公開範囲の選択（公開／件数のみ／非公開）を設定から外し、以前の設定のページだけに本人の切り替えボタンを出す', () => {
  const st = app.slice(app.indexOf("// 追補v2 §2：反応した人の表示名・人数・旅の仲間は"), app.indexOf("h += '<h2 class=\"sec-title\">外部リンク</h2>"));
  assert.doesNotMatch(st, /type="radio"/);
  assert.match(st, /rvLegacy \?/);
  assert.match(st, /公開ページに表示する/);
  // 新しい反応は表示名を公開して送る（サーバーは showName===true の時だけ name_public=true）
  assert.match(app, /doStar\(el\.getAttribute\('data-to'\), sel2 \? sel2\.getAttribute\('data-r'\) : '', 'sheet', \{ showName: true, mateName: true \}\)/);
  assert.match(app, /C\.sendHeart\(s, s\.me, to, undefined, \{ showName: true \}\)/);
  assert.match(srv, /name_public: b\.showName === true/);
  // 新しいページの既定は公開（以前の限定の反応は遡って公開しない：サーバーの sc_reaction_public は name_public の行だけ名前を返す）
  assert.match(srv, /const NEW_REACT_VIS = \{ heart: 'public', star: 'public', mate: 'public' \}/);
});

test('PB-05 以前に「件数のみ／非公開」を選んだページは、本人が切り替えるまでそのまま（読み込みで変えない）', () => {
  let s = fresh();
  s = C.setReactVis(s, 'A', 'A', { heart: 'count', star: 'private' }).state;
  const v = C.reactVisOf(s.people.A);
  assert.equal(v.heart, 'count'); assert.equal(v.star, 'private');
});

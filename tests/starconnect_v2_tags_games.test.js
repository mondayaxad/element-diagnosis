// 追補v2 §4・§5：タグ辞書 15分類171件（自由タグなし・旧値は消さない）と「ほかに好きなゲーム」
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

test('TG-01 辞書は15分類・171件。表示名は重複せず、上限12件・先頭6件', () => {
  const all = C.PTAG_GROUPS.flatMap((g) => g.i).concat(C.PTAG_TIME);
  assert.equal(C.PTAG_GROUPS.length + 1, 15);
  assert.equal(all.length, 171);
  assert.equal(new Set(all.map((x) => x[1])).size, 171);
  assert.equal(new Set(all.map((x) => x[0])).size, 171);
  assert.equal(C.PTAG_MAX, 12); assert.equal(C.PTAG_COLLAPSED, 6);
  for (const t of ['世界探索', '高難度攻略', '平日の夜に遊ぶ', '気ままに寄り道', '不定期']) assert.ok(all.some((x) => x[1] === t), t);
});

test('TG-02 自由タグは保存できない。保存済みの候補外の旧値は消さず、別の意味に置き換えない', () => {
  let s = fresh();
  s = C.setProfileTags(s, 'N', 'N', { tags: ['世界探索', 'なんでも自由に'] }).state;
  assert.deepEqual(s.people.N.ptags, ['世界探索']);
  s.people.N.ptags = ['手芸', '世界探索'];   // 旧来の候補外の値
  s = C.setProfileTags(s, 'N', 'N', { tags: ['手芸', '世界探索', '不定期'] }).state;
  assert.deepEqual(s.people.N.ptags, ['手芸', '世界探索', '不定期']);
  assert.equal(C.searchProfileTags('ハウジング')[0], '塵歌壺づくり');
  assert.doesNotMatch(app, /自由タグ|以前のタグを引き継ぐ/);
});

test('GM-01 ほかに好きなゲーム：5件・30字・前後の空白・改行・同じ表記・URL', () => {
  let s = fresh();
  let r = C.setGames(s, 'N', 'N', [' 崩壊：スターレイル ', 'ﾏｲﾝｸﾗﾌﾄ', 'マインクラフト', 'ゼルダ\nの伝説', '<b>どうぶつの森</b>']);
  assert.equal(r.ok, true);
  assert.deepEqual(r.state.people.N.games, ['崩壊：スターレイル', 'ﾏｲﾝｸﾗﾌﾄ', 'ゼルダ の伝説', '<b>どうぶつの森</b>']);
  assert.equal(C.setGames(s, 'N', 'N', ['a', 'b', 'c', 'd', 'e', 'f']).error, 'too_many');
  assert.equal(C.setGames(s, 'N', 'N', ['x'.repeat(31)]).error, 'game_name');
  assert.equal(C.setGames(s, 'N', 'N', ['https://example.com']).error, 'game_name');
  assert.equal(C.setGames(s, 'A', 'N', ['x']).error, 'forbidden');
  r = C.setGames(r.state, 'N', 'N', []); assert.deepEqual(r.state.people.N.games, []);   // 全部消す
});

test('GM-02 公開ページはエスケープして表示し、未登録なら見出しごと出さない。サーバーは保存と操作を受け付ける', async () => {
  const S = await import('../lib/starconnect-share.mjs');
  const row = { slug: 'sc-aaaaaaaaaa', x_url: '', public_version: 1, card_image_path: '' };
  const base = { name: '澪', blocks: [], reactVis: C.reactVisOf({}) };
  const on = S.renderPublicProfile(S.publicView({ ...base, games: ['<b>どうぶつの森</b>', '崩壊：スターレイル'] }, row), 'https://example.test');
  assert.match(on, /ほかに好きなゲーム/); assert.match(on, /&lt;b&gt;どうぶつの森&lt;\/b&gt;/); assert.doesNotMatch(on, /<b>どうぶつの森/);
  const off = S.renderPublicProfile(S.publicView(base, row), 'https://example.test');
  assert.doesNotMatch(off, /ほかに好きなゲーム/);
  assert.match(srv, /'reactVis', 'games'\]/); assert.match(srv, /'setReactVis', 'setGames', 'setX'\]/);
  assert.match(app, /setGames: 1/);
  // カード画像（作成画面）には入れない
  const studio = fs.readFileSync(path.join(__dirname, '..', 'js', 'traveler-studio.js'), 'utf8');
  assert.doesNotMatch(studio, /games/);
});

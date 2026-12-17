// v6.1 §5.1-C：プロフィールタグはマイページだけ。初期は自分だけ・6件まで・検索・旧データを消さない
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../js/seien-core.js');
const J = JSON.parse(fs.readFileSync(path.join(__dirname, '../docs/starconnect/v6.1/StarConnect_Tags_v6.1_FINAL.json'), 'utf8'));

const st0 = () => C.initialState({ people: [{ id: 'a', slug: 'sc-a', name: 'A', published: true, listed: true }, { id: 'b', slug: 'sc-b', name: 'B', published: true }] }, {});

test('辞書：渡された JSON と同じ14分類96件＋朝型・夜型（ID・名前・補助語・旧名）', () => {
  assert.deepEqual(C.PTAG_GROUPS.map((g) => [g.k, g.t, g.i]), J.groups.map((g) => [g.key, g.title, g.items.map((i) => [i.id, i.label, i.keywords])]));
  assert.equal(C.PTAG_GROUPS.reduce((n, g) => n + g.i.length, 0), 96);
  assert.deepEqual(C.PTAG_TIME.map((x) => x[1]), ['朝型', '夜型']);
  assert.deepEqual(C.PTAG_LEGACY_ALIAS, J.legacyAliases);
  assert.equal(C.PTAG_MAX, J.limits.profileSelection); assert.equal(C.PTAG_COLLAPSED, J.limits.collapsedPublicView);
});

test('検索：#・全角・カタカナの違いを吸収し、別名から見つける。完全一致→前方→部分→補助語の順', () => {
  assert.deepEqual(C.searchProfileTags('＃ＳＳ'), ['ゲーム内撮影']);
  assert.deepEqual(C.searchProfileTags('じんかつぼ'), ['塵歌壺づくり']);
  assert.deepEqual(C.searchProfileTags('ハウジング'), ['塵歌壺づくり']);
  assert.equal(C.searchProfileTags('写真')[0], '写真');
  assert.deepEqual(C.searchProfileTags('該当しない語ｘｙｚ'), []);
  assert.deepEqual(C.searchProfileTags('  '), []);
});

test('初期は自分だけ：本人は読めるが、他の人・未ログインには見出しごと渡さない。公開後は3件＋ほか', () => {
  let r = C.setProfileTags(st0(), 'a', 'a', { tags: ['聞き上手', '推し語り', '合わせ撮影', 'まずはリプから'] });
  assert.equal(r.ok, true);
  assert.deepEqual(C.publicProfile(r.state, 'a', 'a').ptags, ['聞き上手', '推し語り', '合わせ撮影', 'まずはリプから']);
  assert.equal(C.publicProfile(r.state, 'a', 'a').ptagsShow, false);
  assert.deepEqual(C.publicProfile(r.state, 'a', null).ptags, []);
  assert.deepEqual(C.publicProfile(r.state, 'a', 'b').ptags, []);
  assert.equal('ptagsShow' in C.publicProfile(r.state, 'a', null), false);
  r = C.setProfileTags(r.state, 'a', 'a', { show: true });
  assert.deepEqual(C.publicProfile(r.state, 'a', null).ptags.length, 4);
  assert.equal(C.setProfileTags(r.state, 'b', 'a', { show: false }).error, 'forbidden');
});

test('6件まで：7件目は足さない。並び替え・入れ替えは同じ位置で保存', () => {
  const six = ['世界探索', '宝箱探し', '推し語り', '合わせ撮影', 'マイペース', '聞き上手'];
  let r = C.setProfileTags(st0(), 'a', 'a', { tags: six.concat(['猫好き']) });
  assert.deepEqual(r.state.people.a.ptags, six);
  const swapped = six.slice(); swapped[2] = '猫好き';
  r = C.setProfileTags(r.state, 'a', 'a', { tags: swapped });
  assert.deepEqual(r.state.people.a.ptags, swapped);
});

test('旧データ：旧ラベルは新しい名前に。保存済みの候補外（旧「手芸」）は消さず、新しく候補外を足すことはできない', () => {
  const s = C.initialState({ people: [{ id: 'a', slug: 'sc-a', name: 'A', published: true, ptags: ['手芸', 'ボス戦・腕試し', '存在しない語'] }] }, {});
  assert.deepEqual(s.people.a.ptags, ['手芸', '高難度攻略', '存在しない語']);
  const r = C.setProfileTags(s, 'a', 'a', { tags: ['手芸', '高難度攻略', '新しい未知の語'] });
  assert.deepEqual(r.state.people.a.ptags, ['手芸', '高難度攻略']);
});

test('タグだけの保存はカードの項目・好きなもの・遊び方を変えない', () => {
  const s = C.initialState({ people: [{ id: 'a', slug: 'sc-a', name: 'A', published: true, likes: ['読書'], play: ['世界探索'], ar: '56', hours: '21:00–24:00', battle: ['reaction'] }] }, {});
  const before = JSON.parse(JSON.stringify(s.people.a));
  const r = C.setProfileTags(s, 'a', 'a', { tags: ['推し語り'], show: true });
  const after = r.state.people.a;
  for (const k of ['likes', 'play', 'ar', 'hours', 'battle', 'name', 'headline', 'oshi', 'cardImage', 'publicVersion']) assert.deepEqual(after[k], before[k], k);
});

test('サーバー：保存できる操作と項目に入っている。タグだけの保存では公開の版を上げない', () => {
  const src = fs.readFileSync(path.join(__dirname, '../lib/starconnect.mjs'), 'utf8');
  assert.match(src, /'setAgeGender', 'setProfileTags'\]\)/);
  assert.match(src, /'bio', 'ptags', 'ptagsShow'\]/);
  assert.match(src, /if \(patch\.published && !calls\.every\(\(c\) => c\.fn === 'setProfileTags'\)\) patch\.public_version/);
});

test('タグ編集シート：検索結果（ID の配列）を名前で並べる', () => {
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'seien-app.js'), 'utf8');
  assert.match(app, /var id = typeof x === 'string' \? x : x\.id; return btn\(\[id, ptagLabel\(id\)\]\)/);
});

test('タグ編集シート：分類の候補は保存と同じ「名前」で選ぶ（ID で送ると保存されない）', () => {
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'seien-app.js'), 'utf8');
  assert.match(app, /data-act="ptag-pick" data-id="' \+ esc\(it\[1\]\)/);
  const C = require('../js/seien-core.js');
  const g = C.PTAG_GROUPS[0].i[0];
  assert.deepEqual(C.cleanProfileTags([g[1]], []), [g[1]]);
  assert.deepEqual(C.cleanProfileTags([g[0]], []), [], 'ID は候補外として捨てられる');
});

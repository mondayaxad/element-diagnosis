// v6.1 §5.1：カードにプロフィールタグを載せない・原神で好きなことは専用の行・共有文に URL を足さない・見本を本人の入力に持ち込まない
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const D = require('../js/traveler-data.js');
const C = require('../js/traveler-card.js');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('描画：state.tags を # 付きで描く処理がない（両方の描画経路）', () => {
  const src = read('js/traveler-card.js');
  assert.doesNotMatch(src, /state\.tags\.map\(function \(t\) \{ return '#' \+ t/);
  assert.match(src, /function drawPlayLine\(/);
  assert.equal((src.match(/= drawPlayLine\(ctx, state/g) || []).length, 2, '白銀・夜の経路と旧テーマの経路');
  assert.match(src, /PLAY_COLOR = \{ light: '#586B74', dark: '#A3B8C1' \}/);
});

test('掲載内容の確認：タグの行はなく、原神で好きなことを # 付きで1回ずつ', () => {
  const s = C.normalizeState({ name: 'Aster', tags: ['読書', '猫好き'], play: ['世界探索', 'ストーリー鑑賞', 'キャラ育成・厳選'] }, D);
  const items = Object.fromEntries(C.visibleItems(s, D));
  assert.equal(items['タグ'], undefined);
  assert.equal(items['原神で好きなこと'], '#世界探索　#ストーリー鑑賞　#キャラ育成・厳選');
  assert.deepEqual(s.play, ['世界探索', 'ストーリー鑑賞', 'キャラ育成・厳選'], '保存値に # を足さない');
  const none = Object.fromEntries(C.visibleItems(C.normalizeState({ name: 'A' }, D), D));
  assert.equal(none['原神で好きなこと'], undefined, '未選択なら行を出さない');
});

test('共有文：URL を渡さなければリンクなし。診断の宣伝・本人の自由記述を入れない', () => {
  const s = C.normalizeState({ name: '秘密の名前', bio: '自由記述', oshi: ['推しX'], play: ['世界探索'] }, D);
  const t = C.shareText(s, D);
  assert.doesNotMatch(t, /https?:|元素診断|秘密の名前|自由記述|推しX|#世界探索/);
  assert.match(C.shareText(s, D, 'https://example.test/t/abc'), /https:\/\/example\.test\/t\/abc$/);
});

test('作成画面：見本は表示だけ。最初の入力で本人の空の入力に切り替える（見本の AR・時間・端末・VC を持ち込まない）', () => {
  const js = read('js/traveler-studio.js');
  assert.match(js, /var fresh = C\.normalizeState\(C\.defaultState\(\), D\); fresh\.sample = true; return fresh;/);
  assert.match(js, /if \(state\.sample && !keepSample\) state = C\.normalizeState\(Object\.assign\(C\.defaultState\(\), \{ theme: state\.theme, accent: state\.accent, cardTheme: state\.cardTheme \}\), D\);/);
  assert.match(js, /function baseState\(\) \{ return state\.sample \? C\.normalizeState\(Object\.assign\(C\.sampleState\(\)/);
  // 名前だけ入れた後の状態を再現
  let st = C.normalizeState(C.defaultState(), D); st.sample = true;
  st = C.normalizeState(Object.assign(C.defaultState(), { theme: st.theme, accent: st.accent }), D); st.name = 'Aster'; st = C.normalizeState(st, D);
  assert.equal(st.ar, ''); assert.equal(st.timeShow, false); assert.deepEqual(st.devices, []); assert.equal(st.vc, 'hidden'); assert.equal(st.bio, '');
});

test('作成画面：プロフィールタグの欄・朝型夜型・遊び方からタグへの自動追加がない', () => {
  const js = read('js/traveler-studio.js'), html = read('traveler.html');
  assert.doesNotMatch(js, /syncTags|timeTags|playDerived\.push/);
  assert.doesNotMatch(html, /id="tagGroups"|id="timeTags"/);
  assert.match(html, /id="tagMoved"/);
  assert.match(html, /id="postText" maxlength="140"/);
});

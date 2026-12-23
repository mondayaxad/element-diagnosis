'use strict';
// 第6回：人物から始まるページ（上部は本人・5つの領域・質問から自己紹介・交流の要約）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../js/seien-core.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const fresh = () => C.initialState(demo, { sessionId: 't', profiles });
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('PE-01 5つの領域：私について・私の旅・交流について・私の世界・私らしさ。領域の中は本人の並びのまま', () => {
  // 第35回：並びを「原神での私 → 付き合い方 → 診断から分かる私 → 好きなもの・価値観 → 私の世界」に変更
  assert.deepEqual(C.AREA_ORDER.map((a) => C.AREAS[a]), ['原神での私', '私との付き合い方', '診断から分かる私', '好きなもの・価値観', '私の世界']);
  const g = C.groupByArea(['eti', 'gallery', 'welcome', 'battle', 'journey', 'party', 'likes', 'about'].map((id) => ({ id })), {});
  assert.deepEqual(g.map((x) => x.id), ['battle', 'journey', 'party', 'welcome', 'eti', 'likes', 'about', 'gallery']);
  assert.deepEqual(g.map((x) => x.area), ['journey', 'journey', 'journey', 'welcome', 'self', 'about', 'about', 'world']);
  // 自由ブロック：ひな形→種類→直前の領域。交流・私らしさは吸い込まない
  assert.equal(C.areaOf('c1', { type: 'text', template: 'dislikes' }, 'about'), 'welcome');
  assert.equal(C.areaOf('c1', { type: 'gallery' }, 'about'), 'world');
  assert.equal(C.areaOf('c1', { type: 'text' }, 'journey'), 'journey');
  assert.equal(C.areaOf('c1', { type: 'text' }, 'welcome'), 'about');
  // 並べ替えの元データは消さない（隠しているブロックも残る）
  const s = fresh(), raw = s.people.S6.blocks;
  assert.equal(C.groupByArea(raw, s.people.S6.custom).length, raw.length);
});

test('PE-02 見本の並び：ひよりの「苦手なこと」は交流について、作品・動画は私の世界へ', () => {
  const s = fresh();
  const area = (id) => { const p = C.publicProfile(s, id, null); return C.groupByArea(p.blocks.map((x) => ({ id: x })), p.custom).map((x) => x.id + ':' + x.area); };
  assert.ok(area('S9').includes('c7:welcome'));
  assert.ok(area('S9').includes('c8:world'));
  assert.ok(area('S10').every((x) => !/^c\d:welcome/.test(x)));
  assert.deepEqual(area('B').slice(0, 1), ['journey:journey']);   // 第35回の並び（原神での私が先頭）
  assert.ok(area('B').indexOf('welcome:welcome') < area('B').indexOf('eti:self'));
});

test('PE-03 質問から自己紹介：すべて任意。選んだ答えだけを定型文で2つの段落にする（外部AIなし）', () => {
  assert.equal(C.INTRO_QUESTIONS.length, 6);
  assert.deepEqual(C.INTRO_QUESTIONS.map((q) => q.q), ['自分はどんな人？', '原神のどんな時間が好き？', '推しのどこが好き？', '大切にしていることは？', 'どんな人と仲良くなりたい？', '一緒に何をしたい？']);
  assert.equal(C.composeIntro({}), '');
  const t = C.composeIntro({ time: '綺麗な景色を見つけたとき', oshi: '不器用でも信念を貫くところ', friend: 'お互いのペースを尊重できる人。' }, { oshi: '鍾離' });
  assert.equal(t, '原神では、綺麗な景色を見つけたときがいちばん好きな時間です。推しの鍾離は、不器用でも信念を貫くところが好きです。\n\nお互いのペースを尊重できる人と仲良くなれたら嬉しいです。');
  // 自由記述は長さと制御文字を整える
  const long = C.composeIntro({ value: 'あ'.repeat(200) + '\u0007' });
  assert.ok(long.length <= 400 && !/\u0007/.test(long));
  assert.ok(C.eventPayload('intro_composed', { kind: '3' }));
  const app = read('js/seien-app.js');
  assert.doesNotMatch(app.slice(app.indexOf('function easyPanel('), app.indexOf('function easyPanel(') + 1500), /fetch\(|anthropic|openai/i);
});

test('PE-04 交流の要約：歓迎だけを短く。未設定は何も言わない。苦手なことは本人が選んだ見出しで', () => {
  assert.deepEqual(C.welcomeSummary({}), { short: '', lines: [], careTitle: C.CARE_TITLES[0], care: [], careNote: '' });
  const w = C.welcomeSummary({ welcome: { dm: 'yes', follow: 'yes', tame: 'later', vc: 'no', oshi: 'other' }, care: ['ネタバレ', '不正な項目'], careTitle: '地雷' });
  assert.equal(w.short, '無言フォロー・DM・他担歓迎');
  assert.deepEqual(w.lines, ['タメ口は仲良くなってから。', 'VCはしていません。']);
  assert.deepEqual(w.care, ['ネタバレ']); assert.equal(w.careTitle, '地雷');
});

test('PE-05 上部は人物が主役：旅人カード・証・傾向・購入は上部に出さない。ハート・スター・X は小さなアイコン', () => {
  const app = read('js/seien-app.js');
  const hero = app.slice(app.indexOf('function heroHtml('), app.indexOf('function cardFigure('));
  assert.doesNotMatch(hero, /cardSrc|proofsStrip|selfProofs|paramsHtml|typeReportBlock|eti-buy|tr-buy/);
  // v6.2 S6：名前の欄は顔と声（名前・ひとこと・SNS・本人の商品1件）。紹介文は「私について」（aboutHtml）へ
  assert.match(hero, /xOwnLine\(me\(\)\)[^\n]* heroLinks\([^\n]* : p, has\.links \|\| LIVE\.on\) \+ heroJumps\(p, o\)/); assert.doesNotMatch(hero, /hero-chips|basicProfile|hero-about|ptagsHtml/);
  const ab = app.slice(app.indexOf('function aboutHtml('), app.indexOf('function introSheet('));
  assert.match(ab, /hero-about/); assert.match(ab, /ptagsHtml\(p, o\)/); assert.match(ab, /自己紹介を編集/);
  const rs = app.slice(app.indexOf('function reactStrip('), app.indexOf('// スターに添える理由'));
  assert.match(rs, /class="rx-mini"/); assert.match(rs, /data-act="' \+ act\('heart'\)/); assert.match(rs, /act\('star'\)/); assert.match(rs, /xTo\(p, p\.id, 'profile', 'rxm x'/);   // v3.2：X は本人の X への普通のリンク
  // 第35回：旅人カードは領域のあとの「旅人の記録」へ。名前の欄から飛べる。傾向とレポートは「見る」を押した先
  assert.match(app, /\(card \? '<div class="pf-record" id="pf-record">' \+ card/);   // v6.2：カードは「私の旅」の先頭
  // 第12回：傾向は訪問者にも最初から5本（本人が外した項目は出さない）。購入はタイプ解説の一行の先
  assert.match(app, /<div class="prm5"/);   // 菱形の色は診断の元素（style を足すことがある）
  // 公開ページの区切りに英語の見出しを出さない（第29回：見出しの雰囲気は選べなくなったので、英語の小見出しは出さない）
  const css = read('assets/seien/seien.css');
  assert.match(css, /\.pf\.v6 \.area-h \.en \{ display: none; \}/);
  assert.doesNotMatch(css, /\.hd-en/);
});

test('PE-06 戦闘スタイルは小さなタグ。編成はメインを先に、ほかは畳む。武器種の文字は出さない', () => {
  const app = read('js/seien-app.js');
  const bt = app.slice(app.indexOf('  SEC.battle = function'), app.indexOf('  SEC.party = function'));
  assert.match(bt, /bt-chips/); assert.match(bt, /battleArt\(b\.id\)/); assert.doesNotMatch(bt, /battleCard\(/);   // 第35回：紋章と名前の小さなチップ
  const pt = app.slice(app.indexOf('  SEC.party = function'), app.indexOf('  SEC.likes = function'));
  assert.match(pt, /b\.x\.main \? 1 : 0/); assert.match(pt, /<details class="more-parties">/);
  const mt = app.slice(app.indexOf('function memberTile('), app.indexOf('function partyHtml('));
  assert.doesNotMatch(mt, /<small>/);
});

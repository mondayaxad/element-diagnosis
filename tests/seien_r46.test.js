'use strict';
// 第46回：相性解析レポート通常版を「結果が先に分かる」本編8面＋詳細4面に再構成。
//   各面の役割と受け入れ条件、別の組み合わせ（入れ替え・同じ元素・すべて同じ値・空のプロフィール・連絡の状態）を確かめる
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const R = require('../js/seien-pair-report.js');
const C = require('../js/seien-core.js');
const store = require('../assets/seien/pair-demo.json');
const read = (f) => fs.readFileSync(f, 'utf8');

const P = store.people;
const PA = { likes: ['写真', '世界探索'], playstyle: ['探索'], hours: '20:00–23:00' };
const PB = { likes: ['写真', '世界探索'], playstyle: ['探索', 'ストーリー'], lookingFor: ['マルチ仲間'], hours: '21:30–24:00', welcome: { multi: 'yes' } };
const side = (name, p, profile) => ({ name, rec: p, attrs: p.attrs, mirror: p.mirror, profile: profile || {} });
const sample = (x) => R.build(Object.assign({ buyer: side('灯', P.S7, PA), other: side('颯', P.S5, PB), sameTz: true }, x || {}));
const pg = (r, id) => r.chapters.find((c) => c.id === id);
const txt = (r) => JSON.stringify(r.chapters);

test('R46-01 構成：本編8面（結果→違い→相手→自分→キャラ→属性→楽しめること→関わり方）＋詳細4面', () => {
  const r = sample();
  assert.equal(r.ok, true); assert.equal(r.layout, 'PAIR-STD-12P-2.0');
  assert.deepEqual(r.chapters.map((c) => c.id), ['result', 'diff', 'partner', 'feel', 'mirror', 'attrs', 'together', 'action', 'bigfive', 'style', 'values', 'mirrorall']);
  assert.deepEqual(r.chapters.map((c) => c.part), [...Array(8).fill('main'), ...Array(4).fill('detail')]);
  assert.deepEqual(r.chapters.map((c) => c.q).slice(0, 5), ['二人の相性は何％？', 'どこが似て、どこが違う？', '相手は自分と比べてどんな人？', 'この人といると、自分はどう感じそう？', '原神の誰に似ている？']);
  assert.equal(r.calcVersion, 'SEIEN-PAIR-0.2.0', '算出版は変えない（購入済みの読み返し）');
});

test('R46-02 P1：総合79・気質77・行動77・価値観84。最大に下線、見出し一文と三行', () => {
  const p = pg(sample(), 'result');
  assert.equal(p.total, 79); assert.deepEqual(p.cats.map((c) => c.v), [77, 77, 84]);
  assert.deepEqual(p.cats.map((c) => c.top), [false, false, true]);
  assert.equal(p.sub, 'ETIの診断傾向の近さ');
  assert.equal(p.tagline, '歩調は近い。違うのは、決めるタイミング。');
  assert.deepEqual(p.lines.map((x) => x.label), ['共通点', '違い', 'あなたにとって']);
  assert.match(p.lines[0].text, /身近な人を喜ばせたい/);
  assert.equal(p.lines[1].text, '灯は動きながら、颯は動く前に考えやすい');
  assert.deepEqual([p.people.a.type, p.people.b.type], ['静衛者', '追風者']);
  // 表示前の値は丸めない
  assert.ok(Math.abs(p.cats[0].raw - 77.386) < 0.01);
});

test('R46-03 P1：同点は全部に下線、全部同じなら下線なし。違いがなければ「もう一つの共通点」', () => {
  const same = JSON.parse(JSON.stringify(P.S7)); same.recordId = 'x';
  const r = R.build({ buyer: side('甲', P.S7), other: side('乙', same), sameTz: true });
  const p = pg(r, 'result');
  assert.ok(p.cats.every((c) => !c.top));
  assert.equal(p.lines[1].label, 'もう一つの共通点');
  assert.doesNotMatch(txt(r), /灯|颯/);
});

test('R46-04 P2：行動の最小差・行動の最大差・気質の最大差を重複なしで、共通の0〜100', () => {
  const p = pg(sample(), 'diff');
  assert.equal(p.head, '合わせるペースは近く、決め方は違う');
  assert.deepEqual(p.rows.map((x) => [x.key, x.a, x.b]), [['REL', 67, 70], ['REF', 38, 76], ['C', 44, 78]]);
  assert.equal(p.bottom, '同じペースで遊べても、準備にかけたい時間は違いそう');
  assert.deepEqual(p.refs, [9, 10]);
});

test('R46-05 P3：見出しは主導性と熟考がともに裏づける時だけ。発見は「提案と主導権は別」。入れ替えると主語が替わる', () => {
  const p = pg(sample(), 'partner');
  assert.equal(p.head, '颯さんは、先を見通して案を出しやすい人');
  assert.equal(p.discovery.title, '提案することと、主導権を持ちたいことは別');
  assert.deepEqual(p.table.map((x) => x.title), ['予定を決める', '方針を出す', '大切なこと']);
  assert.doesNotMatch(JSON.stringify(p), /嬉しいこと/);
  const rv = R.build({ buyer: side('颯', P.S5, PB), other: side('灯', P.S7, PA), sameTz: true });
  assert.match(pg(rv, 'partner').head, /^灯さん/);
  assert.doesNotMatch(pg(rv, 'partner').head, /先を見通して/);
});

test('R46-06 P4：気が合いそう／気を遣いそうの二枚と分かれ目。証拠が弱ければ判断できないと書く', () => {
  const p = pg(sample(), 'feel');
  assert.equal(p.head, '候補があると助かる。決まりすぎると窮屈かも');
  assert.equal(p.good.merge, '行き先の候補から、その日の気分で選べる');
  assert.deepEqual([p.good.a.text, p.good.b.text], ['現地で選びたい', '候補を用意しやすい']);
  assert.equal(p.strain.center, '出発前に寄り道まで決まっている');
  assert.equal(p.pivot, 'あなたにとっての分かれ目は、途中で希望を言える余地があるか');
  const same = JSON.parse(JSON.stringify(P.S7)); same.recordId = 'x';
  const q = pg(R.build({ buyer: side('甲', P.S7), other: side('乙', same) }), 'feel');
  assert.equal(q.strain.text, 'この場面は診断だけでは判断できません。');
  assert.ok(q.same.text);
});

test('R46-07 P5/P12：二人とも似ているイファ、各自の一番、差が最小のフリーナ。二人の相性とは呼ばない', () => {
  const r = sample(), p = pg(r, 'mirror'), q = pg(r, 'mirrorall');
  assert.equal(p.head, '二人とも似ているのは、イファ');
  assert.deepEqual(p.common, { name: 'イファ', a: 75, b: 83 });
  assert.deepEqual([p.topA, p.topB], [{ name: '行秋', v: 78 }, { name: 'イファ', v: 83 }]);
  assert.deepEqual(p.even, { name: 'フリーナ', a: 70, b: 69 });
  assert.match(p.desc, /6人の中で/);
  assert.match(p.note, /二人の相性ではありません/);
  assert.deepEqual(q.rows.map((x) => [x.name, x.a, x.b]), [['行秋', 78, 66], ['白朮', 76, 71], ['イファ', 75, 83], ['楓原万葉', 72, 82], ['フリーナ', 70, 69], ['八重神子', 65, 77]]);
  assert.equal(q.bottom, '二人とも高い候補はイファ。二人の値が最も近い候補はフリーナ。');
});

test('R46-08 P6：元素・武器種・国家。辞書の一文があるところだけ。同じ属性は「同じ」、欠けた行は除く', () => {
  const p = pg(sample(), 'attrs');
  assert.equal(p.head, '水と風。二人の旅人像');
  assert.deepEqual(p.rows.map((x) => [x.ja, x.a, x.b]), [['元素', '水', '風'], ['武器種', '長柄武器', '弓'], ['国家', 'フォンテーヌ', 'モンド']]);
  assert.ok(p.rows.every((x) => x.da && x.db));
  assert.match(p.read, /三つの属性はすべて別/);
  const a = Object.assign({}, P.S7, { attrs: { element: '水', weapon: '弓' } });
  const q = pg(R.build({ buyer: side('甲', a), other: side('乙', Object.assign({}, P.S5, { attrs: { element: '水', weapon: '弓' } })) }), 'attrs');
  assert.equal(q.rows.length, 2); assert.ok(q.rows.every((x) => x.same)); assert.equal(q.head, '同じ水。二人の旅人像');
});

test('R46-09 P7：活動時間の重なり（日付またぎ・重なりなし・不明）、二人とも／相手の希望／まだ分からない', () => {
  const p = pg(sample(), 'together');
  assert.equal(p.head, '夜の探索と写真が、二人の接点');
  assert.deepEqual([p.time.from, p.time.to, p.time.minutes], ['21:30', '23:00', 90]);
  assert.deepEqual(p.both, ['写真', '世界探索']); assert.deepEqual(p.wish, ['マルチ仲間']); assert.deepEqual(p.unknown, ['通話の希望']);
  const m = R.overlapSpan('23:00–02:00', '00:00–01:00', true);
  assert.deepEqual([m.from, m.to, m.minutes], ['00:00', '01:00', 60]);
  assert.equal(R.overlapSpan('10:00-12:00', '20:00-22:00', true).none, true);
  assert.equal(R.overlapSpan('10:00-12:00', '11:00-13:00', false).unknown, true, 'タイムゾーンが分からなければ出さない');
  // 推し：共通があれば共通だけ、なければ各3人まで
  const q = pg(sample({ buyer: side('灯', P.S7, Object.assign({}, PA, { oshi: ['a', 'b', 'c', 'd'] })), other: side('颯', P.S5, Object.assign({}, PB, { oshi: ['e'] })) }), 'together');
  assert.deepEqual(q.oshi, { both: [], a: ['a', 'b', 'c'], b: ['e'] });
});

test('R46-10 P8：連絡の状態は一つだけ（誘い文／最初のひとこと／ハート／止まっている）。本編の終わり', () => {
  const st = (pb, c) => pg(sample({ other: side('颯', P.S5, pb), contact: c || {} }), 'action').contact;
  assert.equal(st(PB).state, 'react');
  assert.match(st(PB).text, /ハートで反応できます/);
  assert.equal(st(Object.assign({}, PB, { welcome: { dm: 'yes' } })).state, 'invite');
  assert.equal(st({ welcome: { dm: 'yes' } }).state, 'ask');
  assert.equal(st({ welcome: { dm: 'yes' } }).text, '最近、原神では何をして遊ぶことが多いですか？');
  assert.equal(st(PB, { stopped: true }).state, 'stopped');
  const p = pg(sample(), 'action');
  assert.equal(p.head, '二人で遊ぶなら、景色を探す短い旅');
  assert.deepEqual(p.scene.steps, ['集合', '気になる場所へ', '一枚ずつ撮影']);
  assert.deepEqual(p.after.items, ['自分の希望も言えた？', 'また一緒にしたいことがある？']);
});

test('R46-11 P9：N を入力として使い、五角形は E・O・C・A・N。見出しと結びは値で変わる', () => {
  const r = sample(), p = pg(r, 'bigfive');
  assert.deepEqual(p.axes.map((x) => x.key), ['E', 'O', 'C', 'A', 'N']);
  assert.equal(p.head, '協調性は近く、計画の立て方に差');
  assert.equal(p.read, '相手と折り合う姿勢は近くても、事前に計画を決めたい度合いは違います。');
  assert.deepEqual([p.dates.a, p.dates.b], ['2026-09-12', '2026-11-27']);
  const y = JSON.parse(JSON.stringify(P.S5)); y.scores.personality.N = 10;
  assert.notEqual(R.scores(P.S7, y).catsRaw.personality, r.scores.catsRaw.personality, 'N を点に使う');
  assert.doesNotMatch(JSON.stringify(p), /不安定|減点/);
});

test('R46-12 P10：行動5行、最も近い・最も差がある（同差は「一つ」）、主導性は補足', () => {
  const p = pg(sample(), 'style');
  assert.deepEqual(p.rows.map((x) => x.key), ['AGY', 'REL', 'ROL', 'REF', 'AUT']);
  assert.ok(p.rows.every((x) => x.def));
  assert.deepEqual([p.nearest.label, p.nearest.ja, p.nearest.a, p.nearest.b], ['最も近い行動', '歩調合わせ', 67, 70]);
  assert.deepEqual([p.farthest.label, p.farthest.ja, p.farthest.a, p.farthest.b], ['最も差がある行動', '熟考', 38, 76]);
  assert.deepEqual([p.extra.a, p.extra.b], [50, 72]);
  const y = JSON.parse(JSON.stringify(P.S7)); y.scores.style.REL = 70; y.scores.style.AUT = 58;
  assert.equal(pg(sample({ buyer: side('灯', y, PA) }), 'style').nearest.label, '近い行動の一つ');
});

test('R46-13 P11：近い項目 7／10（％に換算しない）、三つの答え、結び', () => {
  const p = pg(sample(), 'values');
  assert.equal(p.head, '共に大切なのは、身近な人の喜び');
  assert.equal(p.nearCount, 7); assert.equal(p.total, 10);
  assert.deepEqual(p.picks.map((x) => [x.label, x.ja, x.a, x.b]), [['優先度が一番近い', '伝統', 42, 40], ['二人とも重視', '慈愛', 75, 78], ['差が大きい', '刺激', 33, 68]]);
  assert.match(p.read, /^颯さんのほうが新鮮さを求めやすくても/);
  assert.doesNotMatch(JSON.stringify(p), /70％|70%/);
});

test('R46-14 入れ替え：総合は同じ、左右と文が入れ替わる。ほかの組み合わせで灯・颯が漏れない', () => {
  const a = sample(), b = R.build({ buyer: side('颯', P.S5, PB), other: side('灯', P.S7, PA), sameTz: true });
  assert.equal(a.scores.total, b.scores.total);
  assert.equal(b.legend.a.name, '颯');
  assert.equal(pg(b, 'result').lines[1].text, '灯は動きながら、颯は動く前に考えやすい');
  assert.notEqual(pg(a, 'result').lines[2].text, pg(b, 'result').lines[2].text);
  for (const [x, y] of [['S6', 'B'], ['A', 'S1'], ['S9', 'S10'], ['S2', 'S3'], ['B', 'S6']]) {
    const r = R.build({ buyer: side('甲', P[x]), other: side('乙', P[y]), sameTz: true });
    assert.equal(r.ok, true, x + y);
    const t = txt(r);
    assert.doesNotMatch(t, /灯|颯|undefined|NaN|null」/, x + y);
    assert.doesNotMatch(t, /確率が|好意の|成功率|不安定/, x + y);
  }
});

test('R46-15 空のプロフィール：楽しめる面を関わり方に統合し、詳細への参照番号もずらす', () => {
  const r = R.build({ buyer: side('甲', P.S7), other: side('乙', P.S5), sameTz: true });
  assert.equal(r.chapters.length, 11);
  assert.deepEqual(pg(r, 'diff').refs, [pg(r, 'bigfive').no, pg(r, 'style').no]);
  assert.equal(pg(r, 'mirror').ref, pg(r, 'mirrorall').no);
  assert.ok(pg(r, 'action').noProfile);
  assert.ok(r.chapters.every((c) => c.of === (c.part === 'main' ? 7 : 4)));
});

test('R46-16 削除した内容は戻さない（友達になるまでの時間・会話劇・夫婦研究・嬉しいこと一覧）', () => {
  const t = txt(sample());
  assert.doesNotMatch(t, /200時間|50時間|90時間|半年ほど|86%|33%|ある夜のマルチ|Hall, 2018|嬉しいこと/);
});

test('R46-17 描画：結果を先に（目次・表紙なし）、詳細は「診断データを詳しく見る」、参照は移動して戻れる。PDF は12ページ', () => {
  const app = read('js/seien-app.js'), css = read('assets/seien/seien.css');
  assert.match(app, /function p3Report\(R, opt\)/);
  assert.match(app, /<summary>診断データを詳しく見る/);
  assert.match(app, /data-act="p3-jump"/); assert.match(app, /function p3Back\(\)/);
  assert.match(app, /p3-pref">→ 詳細 P/, 'PDF では参照をページ番号に');
  assert.match(app, /data-act="p3-copy">誘い文をコピー/); assert.match(app, /コピーしました/); assert.match(app, /長押しして選んで/);
  assert.match(app, /beforeprint', p3OpenAll/);
  assert.match(app, /o\.sample \? '<em>SAMPLE<\/em>'/);
  assert.match(css, /@media print[\s\S]*\.p3-pg \{[^}]*break-after: page/);
  assert.match(css, /\.p3-jump \{[^}]*min-height: 44px/);
  assert.doesNotMatch(app, /p2Report\(/, '旧14章の描画は使わない');
  // 商品の説明も新しい構成
  assert.doesNotMatch(app, /14章/);
  assert.equal(C.PAIR_CHAPTERS_V2.length, 9);
});

test('R46-18 名前：24文字まで。記号は落とし、各面に「あなた」を残す', () => {
  const long = 'あ'.repeat(30) + '<b>';
  const r = R.build({ buyer: side(long, P.S7, PA), other: side('乙', P.S5, PB), sameTz: true });
  assert.equal(r.legend.a.name.length, 24);
  assert.doesNotMatch(txt(r), /<b>/);
  assert.equal(r.legend.a.you, true);
});

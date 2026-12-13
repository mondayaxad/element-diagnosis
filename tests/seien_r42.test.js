'use strict';
// 第42回：相性解析レポート 14章版。表紙の一枚絵、他己理解の尺度分け、結論と誘い方が根拠で変わること、プロフィールの出どころ
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const R = require('../js/seien-pair-report.js');
const FA = { E: 59, O: 44, C: 44, A: 59, N: 44, AGY: 50, REL: 67, ROL: 42, REF: 38, AUT: 54, SD: 50, ST: 33, HE: 58, AC: 42, PO: 33, SE: 58, CO: 50, TR: 42, BE: 75, UN: 67 };
const FB = { E: 42, O: 70, C: 78, A: 65, N: 64, AGY: 72, REL: 70, ROL: 68, REF: 76, AUT: 58, SD: 72, ST: 68, HE: 61, AC: 71, PO: 38, SE: 65, CO: 54, TR: 40, BE: 78, UN: 61 };
function rec(flat) { const sc = {}; for (const c of R.CATS) { sc[c.id] = {}; for (const k of c.axes) sc[c.id][k] = flat[k]; } return { source: 'diagnosis', diagnosisVersion: 'ETI-2.0', scoringVersion: 'ETI-SCORE-2.0.0', scores: sc, typeName: '追風者' }; }
const who = (name, flat, profile, mirror) => ({ name, rec: rec(flat), attrs: {}, mirror: mirror || null, profile: profile || {} });
const build = (a, b) => R.build({ buyer: a, other: b, sameTz: true });
const ch = (r, id) => r.chapters.find((c) => c.id === id);
const sample = () => build(who('灯', FA, { likes: ['写真', '世界探索'], playstyle: ['探索'], hours: '20:00–23:00' }), who('颯', FB, { likes: ['写真'], playstyle: ['探索', 'ストーリー'], lookingFor: ['マルチ仲間'], hours: '21:30–24:00', welcome: { multi: 'yes' } }));

test('R42-01 表紙は一文だけ。要約の主役は二人とも強い価値観（差の最小ではない）', () => {
  const r = sample();
  const c = ch(r, 'cover');
  assert.equal(c.blocks.length, 1); assert.equal(c.blocks[0].kind, 'lead');
  assert.match(c.blocks[0].text, /身近な人を喜ばせること/);
  const f = ch(r, 'portrait').blocks.find((b) => b.kind === 'facts');
  assert.match(f.items[1].text, /二人とも「身近な人を喜ばせること」/);
  assert.doesNotMatch(f.items[1].text, /伝統/);
});

test('R42-02 相手という人：気質・行動と価値観を分け、価値観の低さは「優先度が相対的に低め」とだけ書く', () => {
  const p = ch(sample(), 'partner');
  assert.deepEqual(p.figure.groups.map((g) => g.h), ['気質・行動', '価値観（優先度）']);
  const t = JSON.stringify(p.blocks);
  assert.match(t, /主導性は高めで、自分から案を出す傾向。一方、価値観で「権力」の優先度は相対的に低め/);
  assert.match(t, /本人の希望として確かめて/);
  assert.doesNotMatch(t, /前に出なくても満足|急にリーダーを任される/);
  assert.equal((t.match(/「権力」の優先度は相対的に低め/g) || []).length, 1, '同じ一文を繰り返さない');
});

test('R42-03 キャラクター：双方との一致度が高い人と、二人の一致度差が小さい人に印', () => {
  const m = (top) => ({ version: 'v1', top });
  const r = build(who('灯', FA, {}, m([{ name: 'イファ', match: 75 }, { name: 'フリーナ', match: 70 }, { name: '行秋', match: 78 }])), who('颯', FB, {}, m([{ name: 'イファ', match: 83 }, { name: 'フリーナ', match: 69 }])));
  const rows = ch(r, 'mirror').figure.rows;
  assert.equal(rows.find((x) => x.name === 'イファ').common, true);
  assert.equal(rows.find((x) => x.name === 'フリーナ').even, true);
  assert.match(ch(r, 'mirror').blocks[0].text, /双方との一致度が高い人.*二人の一致度差が小さい人/);
});

test('R42-04 この人、私に合いそう？：結論と最初の一手が、主導性の差で変わる', () => {
  const a = ch(build(who('甲', FA), who('乙', FB)), 'distance');
  const b = ch(build(who('甲', Object.assign({}, FB, { AGY: 85 })), who('乙', Object.assign({}, FA, { AGY: 30 }))), 'distance');
  assert.equal(a.title, 'この人、私に合いそう？'); assert.deepEqual(a.figure.labels, ['近い軸', '差が出る軸']);
  assert.match(a.blocks[1].title, /行き先は提案してもらいやすい/);
  assert.match(a.blocks[2].text, /行き先か終わる時間のどちらかを、あなたから一つ提案/);
  assert.match(b.blocks[1].title, /あなたから出しやすい/);
  assert.match(b.blocks[2].text, /候補を二つ出して/);
  assert.notEqual(a.blocks[0].text, b.blocks[0].text);
});

test('R42-05 すれ違いは気質・行動の差から（価値観の低さから負担を推し量らない）', () => {
  const r = build(who('甲', FA), who('乙', FB));
  const tx = ch(r, 'complement').blocks.find((x) => x.title === 'すれ違いやすいのは、ここ').text;
  const keys = R.CATS[2].axes.map((k) => R.AXIS[k].ja);
  for (const k of keys) assert.doesNotMatch(tx, new RegExp('「' + k + '」の向き'));
  assert.doesNotMatch(tx, /\d+・\d+/, '数値の繰り返しを外す');
});

test('R42-06 誘う前の確認：二人とも公開／相手だけ／記載なし を分ける', () => {
  const cards = ch(sample(), 'before').figure.cards;
  const st = Object.fromEntries(cards.map((c) => [c.id, c.state]));
  assert.deepEqual(st, { purpose: 'partner', voice: 'none', time: 'shared', play: 'shared' });
  assert.match(cards.find((c) => c.id === 'play').known, /^二人とも：探索/);
});

test('R42-07 声のかけ方：話題の出どころを書き、DM の歓迎がなければ例文は「連絡できるようになったら」', () => {
  const r = sample(), c = ch(r, 'contact');
  assert.ok(c.blocks.some((b) => b.title === '今できること' && /ハート/.test(b.text)));
  const l = c.blocks.find((b) => b.kind === 'line');
  assert.equal(l.title, '連絡できるようになったら');
  assert.match(l.sub, /二人とも「好きなもの」に「写真」を公開/);
  const dm = ch(build(who('甲', FA, { likes: ['音楽'] }), who('乙', FB, { likes: ['料理'], welcome: { dm: 'yes' } })), 'contact');
  assert.ok(!dm.blocks.some((b) => b.title === '今できること'));
  assert.match(dm.blocks.find((b) => b.kind === 'line').sub, /乙さんの「好きなもの」にある話題/);
  assert.doesNotMatch(JSON.stringify(r.chapters), /写真しませんか/);
});

test('R42-08 振り返り：自分の希望・相手の提案・もう一度やりたいこと', () => {
  const d = ch(sample(), 'decision');
  assert.deepEqual(d.figure.items, ['自分の希望も言えた？', '颯さんも次を提案してくれた？', 'もう一度やりたいことがある？']);
});

test('R42-09 描画：一枚絵の表紙・紋章・決め方の図・キャラの印・根拠は要点だけ', () => {
  const app = fs.readFileSync('js/seien-app.js', 'utf8'), css = fs.readFileSync('assets/seien/seien.css', 'utf8');
  assert.match(app, /p2-cover2/); assert.match(app, /marks\/' \+ \(k \? k \+ '-' \+ k : 'plain'\)/);
  assert.match(app, /f\.type === 'decide'/); assert.match(app, /hl-c/);
  assert.match(app, /\['callout', 'conclusion'\]\.indexOf\(b\.kind\)/);
  assert.match(css, /第42回：相性解析レポート/);
  assert.match(css, /\.p2-svg\.wide \{ width: 100%; \}/);
});

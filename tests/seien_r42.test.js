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

test('R42-01 表紙は一文だけ（第43回：近い軸と違いが出る軸を一文で）。要約の主役は二人とも強い価値観', () => {
  const r = sample();
  const c = ch(r, 'cover');
  assert.equal(c.blocks.length, 1); assert.equal(c.blocks[0].kind, 'lead');
  assert.equal(c.blocks[0].text, '歩調は近い。動き出すタイミングに違いがある。');
  const f = ch(r, 'portrait').blocks.find((b) => b.kind === 'facts');
  assert.match(f.items[0].text, /二人とも「身近な人を喜ばせること」/);
  assert.doesNotMatch(JSON.stringify(f.items), /伝統/);
});

test('R42-02 相手という人：気質・行動と価値観を分け、価値観の低さは「優先度が相対的に低め」とだけ書く', () => {
  const p = ch(sample(), 'partner');
  assert.deepEqual(p.figure.groups.map((g) => g.h), ['気質・行動', '価値観（優先度）']);
  const t = JSON.stringify(p.blocks);
  assert.match(t, /優先度は相対的に低め/);
  assert.match(t, /主導性は高めでも、価値観で「権力」の優先度は低め/);
  assert.match(t, /本人の希望として聞いてみて/);
  assert.doesNotMatch(t, /前に出なくても満足|急にリーダーを任される/);
  assert.deepEqual(p.blocks.map((b) => b.kind), ['h', 'h', 'traits', 'callout'], '二つの傾向と確かめたいこと一つ');
});

test('R42-03 キャラクター：双方との一致度が高い人と、二人の一致度差が小さい人に印', () => {
  const m = (top) => ({ version: 'v1', top });
  const r = build(who('灯', FA, {}, m([{ name: 'イファ', match: 75 }, { name: 'フリーナ', match: 70 }, { name: '行秋', match: 78 }])), who('颯', FB, {}, m([{ name: 'イファ', match: 83 }, { name: 'フリーナ', match: 69 }])));
  const rows = ch(r, 'mirror').figure.rows;
  assert.equal(rows.find((x) => x.name === 'イファ').common, true);
  assert.equal(rows.find((x) => x.name === 'フリーナ').even, true);
  assert.match(ch(r, 'mirror').blocks[0].text, /双方との一致度が高い人.*二人の一致度差が小さい人/);
});

test('R42-04 この人、私に合いそう？：結論が先、最初の一手が主導性の差で変わる', () => {
  const a = ch(build(who('甲', FA), who('乙', FB)), 'distance');
  const b = ch(build(who('甲', Object.assign({}, FB, { AGY: 85 })), who('乙', Object.assign({}, FA, { AGY: 30 }))), 'distance');
  assert.equal(a.title, 'この人、私に合いそう？'); assert.equal(a.leadFirst, true);
  assert.equal(a.blocks[0].kind, 'conclusion'); assert.equal(a.blocks[0].text, '目的は先に。\n遊び方は当日に。');
  assert.deepEqual(a.figure.rows.map((x) => x.key), ['REL', 'AGY', 'REF']);
  assert.equal(a.blocks[1].style, 'split'); assert.deepEqual(a.blocks[1].items.map((x) => x.tag), ['楽になりそうな点', '先に相談したい点']);
  assert.match(a.blocks[2].text, /行き先か終わる時間のどちらかを、あなたから一つ提案/);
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

test('R42-07 最初のひと声：今できることが先。DM の歓迎がなければ例文は「連絡できるようになったら」', () => {
  const r = sample(), c = ch(r, 'contact');
  assert.equal(c.title, '最初のひと声'); assert.deepEqual(c.figure.steps, ['接点', '誘い', '時間']);
  const secs = c.blocks.filter((b) => b.kind === 'section').map((b) => b.title);
  assert.deepEqual(secs, ['今できること', '連絡できるようになったら']);
  assert.ok(c.blocks.findIndex((b) => /ハート/.test(b.text || '')) < c.blocks.findIndex((b) => b.kind === 'quote'), '今できることが先');
  assert.equal(c.blocks.filter((b) => b.kind === 'quote').length, 1, '主役の例文は一つ');
  assert.ok(c.blocks.some((b) => /二人とも「好きなもの」に「写真」を公開/.test(b.sub || '')));
  const dm = ch(build(who('甲', FA, { likes: ['音楽'] }), who('乙', FB, { likes: ['料理'], welcome: { dm: 'yes' } })), 'contact');
  assert.ok(dm.blocks.some((b) => b.title === '声をかけるなら'));
  assert.ok(!dm.blocks.some((b) => b.title === '連絡できるようになったら'));
  assert.match(dm.blocks.find((b) => b.kind === 'quote').sub, /乙さんの「好きなもの」にある話題/);
  assert.doesNotMatch(JSON.stringify(r.chapters), /写真しませんか/);
});

test('R42-08 振り返り：自分の希望・相手の提案・もう一度やりたいこと', () => {
  const d = ch(sample(), 'decision');
  assert.deepEqual(d.figure.items, ['自分の希望も言えた？', '颯さんも次を提案してくれた？', 'もう一度やりたいことがある？']);
});

test('R42-09 描画：表紙の紋章・決め方の図・キャラの印・根拠は要点だけ', () => {
  const app = fs.readFileSync('js/seien-app.js', 'utf8'), css = fs.readFileSync('assets/seien/seien.css', 'utf8');
  assert.match(app, /p2-cvart/); assert.match(app, /marks\/' \+ \(k \? k \+ '-' \+ k : 'plain'\)/);
  assert.match(app, /f\.type === 'decide'/); assert.match(app, /hl-c/);
  assert.match(app, /\['callout', 'conclusion'\]\.indexOf\(b\.kind\)/);
  assert.match(css, /第42回：相性解析レポート/);
  assert.match(css, /\.p2-svg\.wide \{ width: 100%; \}/);
});

'use strict';
// 第57回：相性解析レポートの最終監査への対応（構成17面・早見表・閾値に合った言い回し・繰り返しの整理）。文字の大きさは変えない
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const R = require('../js/seien-pair-report.js');
const store = require('../assets/seien/pair-demo.json');
const read = (f) => fs.readFileSync(f, 'utf8');

const P = store.people;
const PA = { likes: ['写真', '世界探索'], playstyle: ['探索'], hours: '20:00–23:00' };
const PB = { likes: ['写真', '世界探索'], playstyle: ['探索', 'ストーリー'], lookingFor: ['マルチ仲間'], hours: '21:30–24:00', welcome: { multi: 'yes' } };
const side = (name, p, profile) => ({ name, rec: p, attrs: p.attrs, mirror: p.mirror, profile: profile || {} });
const build = (a, pa, b, pb) => R.build({ buyer: side(a, P[pa.k], pa.p), other: side(b, P[pb.k], pb.p), sameTz: true });
const sample = () => build('灯', { k: 'S7', p: PA }, '颯', { k: 'S5', p: PB });
const pg = (r, id) => r.chapters.find((c) => c.id === id);
const keys = Object.keys(P);
const pairs = [];
keys.forEach((a) => keys.forEach((b) => { if (a !== b) pairs.push([a, b]); }));
const strs = (o, out) => { if (typeof o === 'string') out.push(o); else if (o && typeof o === 'object') Object.values(o).forEach((x) => strs(x, out)); return out; };

test('R57-01 構成：表紙＋17面。早見表→どんな二人→遊べる条件→…→総合相性→最初の一歩', () => {
  const r = sample();
  assert.deepEqual(r.chapters.map((c) => c.id), ['result', 'mesh', 'together', 'values', 'valuesfar', 'bigfive', 'style', 'partner', 'foryou', 'mirror', 'mirrorall', 'attrs', 'multi', 'commit', 'map', 'action', 'advice']);
  assert.equal(r.calcVersion, 'SEIEN-PAIR-0.2.0', '算出版は変えない');
});

test('R57-02 「二人とも高め」は両方が60以上のときだけ（41〜59 を高めと呼ばない）', () => {
  pairs.forEach(([a, b]) => {
    const r = R.build({ buyer: side('甲', P[a], PA), other: side('乙', P[b], PB), sameTz: true });
    pg(r, 'mesh').v.strong.forEach((s) => {
      const m = s.note.match(/（甲 (\d+)・乙 (\d+)）/);
      if (m && /二人とも高め/.test(s.note)) assert.ok(+m[1] >= 60 && +m[2] >= 60, a + b + s.note);
    });
  });
  const st = pg(sample(), 'mesh').v.strong.find((s) => s.key === 'A');
  assert.match(st.note, /二人は近く、颯さんがやや高め/);
});

test('R57-03 価値観の違い：全部同じ向きなら「N項目とも」。「ほかの章で使っていない値」は出さない', () => {
  const r = sample();
  const t = strs(pg(r, 'valuesfar').v, []).join('');
  assert.match(t, /3項目とも/);
  r.chapters.forEach((c) => strs(c.v, []).forEach((x) => assert.doesNotMatch(x, /ほかの章で使っていない値/, c.id)));
});

test('R57-04 共通のキャラは二人とも上位3人に入る人だけ。単独の軸で順位を説明しない', () => {
  pairs.forEach(([a, b]) => {
    const r = R.build({ buyer: side('甲', P[a]), other: side('乙', P[b]), sameTz: true });
    const m = pg(r, 'mirrorall'); if (!m || !m.ok) return;
    const top = (l) => l.filter((x) => x.rank <= 3).map((x) => x.name);
    const ta = top(m.v.colA), tb = top(m.v.colB);
    (m.v.both || []).forEach((n) => assert.ok(ta.includes(n) && tb.includes(n), a + b + n));
    assert.ok(m.v.split == null, '一位を分ける軸の図は出さない');
  });
});

test('R57-05 関係マップ：棒の長さは判定（小さめ／中くらい／大きめ）の区間に収まる', () => {
  pairs.forEach(([a, b]) => {
    const v = pg(R.build({ buyer: side('甲', P[a]), other: side('乙', P[b]), sameTz: true }), 'map').v;
    const band = v.dist < 20 ? [0, 34] : v.dist < 40 ? [33, 67] : [67, 100];
    assert.ok(v.fill >= band[0] && v.fill <= band[1], a + b + ' ' + v.dist + ' ' + v.fill);
    assert.equal(v.gap, v.dist < 20 ? '小さめ' : v.dist < 40 ? '中くらい' : '大きめ');
  });
});

test('R57-06 最初の一歩は購入者から。一言の例・3段階。繰り返しを避ける', () => {
  const v = pg(sample(), 'advice').v;
  assert.match(v.items.find((x) => x.k === 'invite').d, /^⟦a:灯さん⟧から/);
  assert.match(v.lead, /灯さん/);
  assert.match(v.say, /^「.+」$/);
  assert.equal(v.steps.length, 3);
  v.steps.forEach((s) => v.items.forEach((x) => assert.ok(!x.d.startsWith(s.d.replace(/。$/, '')), '同じ文を二度書かない')));
});

test('R57-07 新しい面：あなたにとっての相手（根拠つき）・マルチ適性（％なし、情報源を区別）・心地よい距離感の三つの一覧', () => {
  const r = sample();
  const fy = pg(r, 'foryou').v;
  assert.equal(fy.blocks.length, 2);
  const mu = pg(r, 'multi').v;
  assert.ok(mu.rows.length >= 4);
  mu.rows.forEach((x) => { assert.ok(['pub', 'pub1', 'diag', 'unk'].includes(x.s), x.t); assert.doesNotMatch(x.t + x.d, /\d+\s*[%％]/); });
  assert.deepEqual(pg(r, 'commit').v.lists.map((x) => x.k), ['tog', 'each', 'unk']);
  const q = pg(r, 'result').v.quick;
  assert.equal(q.length, 5);
  assert.equal(pg(r, 'action').v.total, pg(r, 'result').total);
});

test('R57-08 全組：組み立てでき、ためらい語と算出の補足は出ない', () => {
  pairs.forEach(([a, b]) => {
    const r = R.build({ buyer: side('甲', P[a], PA), other: side('乙', P[b], PB), sameTz: true });
    assert.equal(r.chapters.length, 17, a + b);
    r.chapters.forEach((c) => strs(c.v, []).forEach((t) => assert.doesNotMatch(t, /かもしれません|可能性があります|から算出/, a + b + c.id)));
  });
});

test('R57-09 描画：英字の飾り見出しを隠し、灰色を明るく。文字の大きさは変えない', () => {
  const css = read('assets/seien/seien.css');
  assert.match(css, /\.p4\.r52 \.r5-title span, \.p4\.r52 \.r5-eye \{ display: none; \}/);
  assert.match(css, /\.p4\.r52 \.r5-desc \{ font-size: 12\.5px; color: #c3ccd5;/);
  assert.match(css, /\.p4\.r52 \.r5-note \{ font-size: 10\.5px; color: #9aa6b1;/);
  const app = read('js/seien-app.js');
  ["case 'foryou':", "case 'multi':", 'r5-quick', 'r5-lists', 'r5-say', 'ETI傾向の近さ'].forEach((k) => assert.ok(app.includes(k), k));
  assert.ok(!app.includes('PAIR RESONANCE MAP'));
});

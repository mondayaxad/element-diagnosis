'use strict';
// 第58回：相性レポートの販売前の最終修正（早見表の順番、価値観・距離感の表、解釈の強さ、関係マップの境界、総括の判断基準、交流を希望しない相手）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const R = require('../js/seien-pair-report.js');
const store = require('../assets/seien/pair-demo.json');
const P = store.people;
const PA = { likes: ['写真', '世界探索'], playstyle: ['探索'], hours: '20:00–23:00' };
const PB = { likes: ['写真', '世界探索'], playstyle: ['探索', 'ストーリー'], lookingFor: ['マルチ仲間'], hours: '21:30–24:00', welcome: { multi: 'yes' } };
const side = (name, p, profile) => ({ name, rec: p, attrs: p.attrs, mirror: p.mirror, profile: profile || {} });
const build = (pa, pb, swap) => swap ? R.build({ buyer: side('颯', P.S5, pb), other: side('灯', P.S7, pa), sameTz: true }) : R.build({ buyer: side('灯', P.S7, pa), other: side('颯', P.S5, pb), sameTz: true });
const pg = (r, id) => r.chapters.find((c) => c.id === id);
const strs = (o, out) => { if (typeof o === 'string') out.push(o); else if (o && typeof o === 'object') Object.values(o).forEach((x) => strs(x, out)); return out; };
const keys = Object.keys(P);

test('R58-01 早見表：慈愛が二人の最高値なら「二人とも最も重視する価値観」', () => {
  const q = pg(build(PA, PB), 'result').v.quick;
  assert.equal(q[0].k, '二人とも最も重視する価値観');
});
test('R58-02 言い切りを避ける（言い合い・不安・人の上に立つ）全ペア', () => {
  keys.forEach((a) => keys.forEach((b) => { if (a === b) return;
    const r = R.build({ buyer: side('A', P[a], PA), other: side('B', P[b], PB), sameTz: true });
    const t = strs(r.chapters, []).join('\n');
    assert.ok(!/言い合いが長引きにくい|不安になります|人の上に立つこと自体は求めていない|待ちくたびれ/.test(t), a + '×' + b);
  }));
});
test('R58-03 関係マップ：主導性が中間の人を「乗る側」と書かない', () => {
  const t = pg(build(PA, PB), 'map').v.texts[0];
  assert.match(t, /案を出す傾向は/); assert.match(t, /横軸の中央付近/); assert.ok(!/それに乗って/.test(t));
});
test('R58-04 総括：持ち帰る判断基準が一つある（購入者を入れ替えても）', () => {
  [false, true].forEach((sw) => { const v = pg(build(PA, PB, sw), 'action').v; assert.ok(v.key && v.key.t.length > 10); assert.deepEqual(v.chips, []); });
  assert.equal(pg(build(PA, PB), 'action').v.key.t, '寄り道や切り上げの希望を伝えたとき、お互いが自然に調整できるか');
});
test('R58-05 交流を希望しない相手には誘い文を出さない', () => {
  const ad = pg(build(PA, { likes: ['写真'], welcome: { multi: 'no', dm: 'no' } }), 'advice').v;
  assert.equal(ad.say, ''); assert.equal(ad.items.length, 1); assert.match(ad.items[0].d, /希望していません/);
  assert.ok(!/誘う。|誘い、/.test(strs(ad, []).join('')));
});
test('R58-06 好みが未公開なら「景色のいい場所」と決めつけない／時間が重ならなければ時刻を書かない', () => {
  const ad = pg(build({}, {}), 'advice').v;
  assert.ok(!/景色のいい場所/.test(strs(ad, []).join('')));
  assert.ok(!/時ごろから|時半ごろから/.test(pg(build({ hours: '06:00–08:00' }, PB), 'advice').v.say));
});
test('R58-07 画面：早見表は三つの層より前、価値観と距離感は表、関係マップに20・40の境界', () => {
  const app = fs.readFileSync(__dirname + '/../js/seien-app.js', 'utf8');
  const rs = app.slice(app.indexOf("case 'result': {"), app.indexOf("case 'mesh': {"));
  assert.ok(rs.indexOf('r5-quick') < rs.indexOf('三つの層の近さ'));
  const vs = app.slice(app.indexOf("case 'values': {"), app.indexOf("case 'valuesfar':"));
  assert.match(vs, /p5Table/); assert.ok(!/p5Twin/.test(vs));
  const cm = app.slice(app.indexOf("case 'commit':"), app.indexOf("case 'partner':"));
  assert.ok(cm.indexOf('r5-lists') < cm.indexOf('p5Table')); assert.ok(!/p5Twin/.test(cm));
  assert.match(app, /r5sc3[^]*20[^]*40/);
});

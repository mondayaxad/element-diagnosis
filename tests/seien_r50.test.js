'use strict';
// 第50回：二人の噛み合い方（強み・ズレやすいところ・戻り方・役割分担）を診断値から組み、
//   元素診断・邪眼診断の解析レポートと同じ体裁（明朝・節カード・表紙）で読ませる
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const R = require('../js/seien-pair-report.js');
const store = require('../assets/seien/pair-demo.json');
const read = (f) => fs.readFileSync(f, 'utf8');
const P = store.people;
const side = (name, p, profile) => ({ name, rec: p, attrs: p.attrs, mirror: p.mirror, profile: profile || {} });
const pg = (r, id) => r.chapters.find((c) => c.id === id);
const keys = Object.keys(P);
const pairs = [];
keys.forEach((a) => keys.forEach((b) => { if (a !== b) pairs.push([a, b]); }));
const strs = (o, out) => { if (typeof o === 'string') out.push(o); else if (o && typeof o === 'object') Object.values(o).forEach((x) => strs(x, out)); return out; };
const sample = () => R.build({ buyer: side('灯', P.S7), other: side('颯', P.S5), sameTz: true });

test('R50-01 噛み合い方は総合の直後。算出版は変えない', () => {
  const r = sample();
  assert.equal(r.chapters[1].id, 'mesh');
  assert.equal(r.calcVersion, 'SEIEN-PAIR-0.2.0');
  assert.equal(pg(r, 'mesh').v.en, 'CHEMISTRY');
});

test('R50-02 見本：ペア名・強み・ズレやすいところ（戻り方つき）・役割分担', () => {
  const v = pg(sample(), 'mesh').v;
  assert.match(v.pairName, /のペア$/);
  assert.ok(v.strong.length >= 2 && v.strong.length <= 3);
  assert.ok(v.frictions.length >= 1 && v.frictions.length <= 2, '第57回：注意点は2つまで');
  v.frictions.forEach((f) => { assert.ok(f.t && f.d && f.tip, f.key); assert.match(f.note, /差 \d+/); });
  assert.ok(v.roles && v.roles.a.length && v.roles.b.length);
  assert.deepEqual(v.mesh, [], '第57回：重複していた三本の帯は外す');
  assert.ok(v.duo && v.duo.a.type && v.duo.b.type);
});

test('R50-03 全90組：強みとズレやすいところがあり、根拠の値は二人の実際の値。N は使わない', () => {
  pairs.forEach(([a, b]) => {
    const r = R.build({ buyer: side('甲', P[a]), other: side('乙', P[b]), sameTz: true });
    const v = pg(r, 'mesh').v;
    assert.ok(v.strong.length >= 1, a + b); assert.ok(v.frictions.length >= 1, a + b);
    v.frictions.forEach((f) => { assert.notEqual(f.key, 'N'); });
    (v.strong || []).forEach((s) => { assert.notEqual(s.key, 'N'); });
  });
});

test('R50-04 言い切る文。「そうです」「かもしれません」「可能性があります」「つまり」を出さない', () => {
  pairs.forEach(([a, b]) => {
    const v = pg(R.build({ buyer: side('甲', P[a]), other: side('乙', P[b]), sameTz: true }), 'mesh').v;
    strs(v, []).forEach((t) => assert.doesNotMatch(t, /しそうです|かもしれません|可能性があります|^つまり/, a + b + ':' + t));
  });
});

test('R50-05 描画：表紙（ペア名・二人・タイプ）と節カード、明朝。PDF は流し込み', () => {
  const app = read('js/seien-app.js'), css = read('assets/seien/seien.css');
  assert.match(app, /class="p4 ser/); assert.match(app, /class="s-cover/); // 第52回で r52 部品に置換
  assert.match(app, /case 'mesh'/); assert.match(app, /戻り方/);
  assert.match(css, /\.p4\.ser \{[^}]*font-family: var\(--serif\)/);
  assert.match(css, /\.p4\.ser \.p4-pg \{[^}]*border-radius: 12px/);
  assert.match(css, /html\.p4-printing \.p4\.ser \.p4-pg \{[^}]*height: auto !important/);
});

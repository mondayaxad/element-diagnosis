'use strict';
// 第13回：編成の主軸（1編成に1人。主軸の武器紋章は昇格版になる）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../js/seien-core.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const fresh = () => C.initialState(demo, { sessionId: 't', profiles });
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const party = (lead, members) => ({ name: 'テスト', members: members || ['神里綾華', '申鶴', '楓原万葉', '珊瑚宮心海'], tags: [], note: '', show: true, lead });

test('R13-01 主軸は編成の4人の中から1人だけ。保存すると公開ページにも出る', () => {
  const r = C.setParties(fresh(), 'B', 'B', [party('楓原万葉')], 0);
  assert.ok(r.ok); assert.equal(r.state.people.B.parties[0].lead, '楓原万葉');
  assert.equal(C.publicProfile(r.state, 'B', 'A').parties[0].lead, '楓原万葉');
});

test('R13-02 編成にいない名前・空・旧データは未指定。主軸の人を外すと指定も外れる', () => {
  assert.equal(C.setParties(fresh(), 'B', 'B', [party('胡桃')], 0).state.people.B.parties[0].lead, '');
  assert.equal(C.setParties(fresh(), 'B', 'B', [party(undefined)], 0).state.people.B.parties[0].lead, '');
  const old = { name: '旧', members: ['神里綾華', '', '', ''], tags: [], note: '', show: true };
  assert.equal(C.setParties(fresh(), 'B', 'B', [old], 0).state.people.B.parties[0].lead, '');
  assert.equal(C.setParties(fresh(), 'B', 'B', [party('楓原万葉', ['神里綾華', '申鶴', '', '珊瑚宮心海'])], 0).state.people.B.parties[0].lead, '');
  assert.equal(C.setParties(fresh(), 'A', 'B', [party('申鶴')], 0).error, 'forbidden');
  const app = read('js/seien-app.js');
  assert.match(app, /if \(UI\.pd\.lead === UI\.pd\.members\[ck\]\) UI\.pd\.lead = '';/);
  assert.match(app, /if \(UI\.pd\.lead === nm\) UI\.pd\.lead = '';/);
});

test('R13-03 昇格版は武器種5枚の素材＋元素の色（70通りを10枚で表す）。光輪・発光は CSS', () => {
  for (const w of ['sword', 'claymore', 'polearm', 'bow', 'catalyst']) {
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'assets/seien/pieces/lead-' + w + '.webp')));
    assert.match(read('scripts/build-public.js'), new RegExp("assets/seien/pieces/lead-" + w + "\\.webp"));
  }
  const app = read('js/seien-app.js'), css = read('assets/seien/seien.css');
  assert.match(app, /'\/assets\/seien\/pieces\/' \+ \(lead \? 'lead-' : ''\) \+ c\.weapon \+ '\.webp'/);
  assert.match(app, /class="halo"/);
  assert.match(css, /\.pcw\.up > \.pc\.up \{ transform: scale\(1\.12\); transform-origin: 50% 100%;/);   // 台座の下端を基準に拡大。並びは動かない
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /@keyframes aw-flare/); assert.match(css, /@keyframes aw-ring/); assert.match(css, /@keyframes aw-rim/);
});

test('R13-04 編集画面：紋章を押して主軸を選ぶ・もう一度押すと解除。選んだ時だけ覚醒の演出', () => {
  const app = read('js/seien-app.js');
  assert.match(app, /data-act="' \+ o2\.act \+ '"/);
  assert.match(app, /UI\.pd\.lead = UI\.pd\.lead === ln \? '' : ln; UI\.awaken = UI\.pd\.lead;/);
  assert.match(app, /lead: UI\.pd\.lead \|\| '' \};/);
  assert.ok(C.EVENTS.includes('party_lead'));
});

test('R13-05 見本：澪・透・ひよりの編成に主軸を設定', () => {
  assert.equal(profiles.details.B.parties[0].lead, '神里綾華');
  assert.equal(profiles.details.S6.parties[0].lead, '甘雨');
  assert.equal(profiles.details.S9.parties[0].lead, 'ナヒーダ');
});

test('R14-01 昇格版は色も一段進む：7元素それぞれに台座側の深い色があり、昇格の時だけ渡す。水と氷は別の色', () => {
  const app = read('js/seien-app.js'), css = read('assets/seien/seien.css');
  const m = app.match(/var LEAD_DEEP = \{([^}]+)\}/); assert.ok(m);
  const deep = {}; m[1].replace(/(\w+): '(#[0-9a-f]{6})'/g, (_, k, v) => { deep[k] = v; });
  ['pyro', 'hydro', 'anemo', 'electro', 'dendro', 'cryo', 'geo'].forEach((e) => assert.ok(deep[e], e));
  assert.notEqual(deep.hydro, deep.cryo);
  assert.match(app, /\(lead \? ';--ec2:' \+ \(LEAD_DEEP\[c\.el\] \|\| col\) : ''\)/);
  assert.match(css, /\.pcw\.up > \.pc\.up \{[^}]*var\(--ec2, var\(--ec\)\)/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.pcw\.up > \.pc\.up, \.pcw\.awaken > \.pc\.up \{ animation: none !important; \} \}/);
});

// 35タイプのひと目ラベル・「私らしさ」の紹介文（js/sc-type-voice.js）、カード右上の「⋯」、私の記録の最初の表示
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const V = require('../js/sc-type-voice.js');
const TD = require('../js/traveler-data.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('35タイプすべてに、重ならないラベルと紹介文がある。元素はタイプの正本と同じ', () => {
  const codes = Object.keys(TD.TYPES);
  assert.equal(codes.length, 35); assert.deepEqual(V.codes().slice().sort(), codes.slice().sort());
  const labels = new Set(), abouts = new Set();
  for (const c of codes) {
    const v = V.of(c); assert.equal(v.el, TD.TYPES[c].element, c);
    assert.match(v.label, /系$/, c); assert.ok(v.label.length <= 10, c + v.label); labels.add(v.label);
    assert.ok(v.about.length >= 80 && v.about.length <= 120, `${c} ${v.about.length}`); assert.equal((v.about.match(/。/g) || []).length, 3, c); abouts.add(v.about);
    assert.doesNotMatch(v.about + v.label, /[0-9０-９]|診断コード|必ず|絶対|病|障害/, c);
  }
  assert.equal(labels.size, 35); assert.equal(abouts.size, 35);
  for (const x of ['', 'XXXX', 'constructor', null, undefined]) assert.equal(V.of(x), null);
});

test('ラベルはタイプを公開している人にだけ付き、配信と見本の両方に入る', () => {
  const app = read('js/seien-app.js');
  assert.match(app, /function vibeTag\(p\) \{\s*var d = p && p\.diagnosis, v = d && d\.label \?/);
  assert.match(read('scripts/build-public.js'), /'js\/sc-type-voice\.js'/); assert.match(read('scripts/build-seien-standalone.mjs'), /sc-type-voice\.js/);
  for (const f of ['seien.html', 'lib/seien-page.mjs']) assert.match(read(f), /<script src="\/js\/sc-type-voice\.js"><\/script>/, f);
});

test('カードの下に URL の行は無く、右上の「⋯」からコピーする', () => {
  const app = read('js/seien-app.js'), row = app.slice(app.indexOf('function cardShareRow'), app.indexOf('function cardMenu')), menu = app.slice(app.indexOf('function cardMenu'), app.indexOf('var S6_AREA'));
  assert.doesNotMatch(row, /cs-url|data-act="copy"/); assert.match(menu, /data-act="copy"/); assert.match(menu, /publish-now/);
  assert.match(app, /data-act="card-menu" aria-label="ページの共有（URLをコピー）"/);
});

test('私の記録：読み込み中から専用の枠を出し、ログイン・エラーの画面では TOP へのリンクを戻す', () => {
  const h = read('mypage.html');
  assert.match(h, /読み込み中…<\/div>\s*<\/div>\s*<\/div>\s*<script>if \(window\.StarConnect && window\.StarConnect\.boot\)/);
  for (const f of ['renderGate', 'renderRegistrationError', 'renderError']) assert.match(h, new RegExp('function ' + f + '\\(root[^)]*\\) \\{\\s*if \\(window\\.StarConnect && window\\.StarConnect\\.leave\\)'), f);
  assert.match(read('js/starconnect-mypage.js'), /function boot\(root\) \{\s*if \(!enabled\(\) \|\| !root\) return;/);
});

test('公開ページ（/t/）にも同じラベルと紹介文が入り、タイプを公開していない人には出ない', () => {
  const s = read('lib/starconnect-share.mjs');
  assert.match(s, /const vo = notFound \|\| !dg \? null : VOICE\.of\(/); assert.match(s, /vo \? `<p class="vr">\$\{ELM\.svg\(vo\.el\)\}/); assert.match(s, /vo \? `<p>\$\{esc\(vo\.about\)\}/);
});

test('元素のマークは7元素とも支給画像の形・色。アプリと公開ページで同じ部品を使い、名前の下は「〇〇系」だけ', () => {
  const E = require('../js/sc-elements.js'), app = read('js/seien-app.js');
  assert.deepEqual(E.keys.slice().sort(), ['anemo', 'cryo', 'dendro', 'electro', 'geo', 'hydro', 'pyro']);
  assert.deepEqual(['pyro', 'geo', 'hydro', 'dendro', 'cryo', 'anemo', 'electro'].map(E.color), ['#f98a41', '#edb62e', '#03e6fd', '#4acc77', '#68e1f7', '#4dd8ca', '#9f59c4']);
  for (const k of E.keys) assert.match(E.svg(k), new RegExp('^<svg viewBox="0 0 24 24"[^>]*><path class="ei ei-' + k + '" fill="#[0-9a-f]{6}"[^>]* d="M[-0-9. MLCz]+"/></svg>$'), k);
  assert.equal(E.svg('constructor'), ''); assert.match(app, /window\.SCElements\.svg\(k\)/);
  assert.match(app, /'<\/span>' \+ \(vibeTag\(p\) \|\| esc\(p\.diagnosis\.label\)\)/);
  for (const f of ['seien.html', 'lib/seien-page.mjs']) assert.match(read(f), /<script src="\/js\/sc-elements\.js"><\/script>/, f);
});

// 追補v2 §6：好きなキャラはキャラごとのモチーフ。編成は武器×元素の駒のまま（モチーフに置き換えない）
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../js/seien-core.js');
const M = require('../js/sc-motifs.js');
const root = path.join(__dirname, '..');

test('MT-01 登録キャラ全員にモチーフがあり、ファイルがあって公開リストに載る。登録にない名前は null', () => {
  for (const c of C.CHARACTERS) {
    const src = M.srcOf(c.name);
    assert.ok(src, c.name + ' にモチーフがない');
    assert.ok(fs.existsSync(path.join(root, src)), src);
    assert.ok(M.keyOf(c.name).startsWith(c.el + '-'), c.name + ' のモチーフが別の元素');
  }
  assert.equal(M.srcOf('存在しない名前'), null);
  assert.equal(M.srcOf('toString'), null);
  const pub = fs.readFileSync(path.join(root, 'scripts', 'build-public.js'), 'utf8');
  assert.match(pub, /\{ dir: 'assets\/seien\/motifs', ext: '\.webp' \}/);
  assert.match(pub, /'js\/sc-motifs\.js'/);
});

test('MT-02 アプリ・公開ページ /t/ とも好きなキャラはモチーフ、編成は駒のまま', async () => {
  const app = fs.readFileSync(path.join(root, 'js', 'seien-app.js'), 'utf8');
  assert.match(app, /function favIconSrc\(name\) \{ var M = typeof window !== 'undefined' && window\.SC_MOTIFS, m = M && M\.srcOf\(name\); if \(m\) return m;/);
  assert.ok(fs.readFileSync(path.join(root, 'seien.html'), 'utf8').includes('<script src="/js/sc-motifs.js"></script>'));
  const S = await import('../lib/starconnect-share.mjs');
  const row = { slug: 'sc-aaaaaaaaaa', x_url: '', public_version: 1, card_image_path: '' };
  const pp = { name: '澪', blocks: ['party'], reactVis: C.reactVisOf({}), oshi: ['タルタリヤ', '名前のないキャラ'],
    parties: [{ name: 'A', members: ['タルタリヤ'], lead: '', note: '', tags: [], show: true, main: true }] };
  const h = S.renderPublicProfile(S.publicView(pp, row), 'https://example.test');
  assert.ok(h.includes('src="' + M.srcOf('タルタリヤ') + '"'), '好きなキャラにモチーフ');
  assert.match(h, /\/assets\/traveler\/marks\/plain\.webp/, '登録にない名前は無地の星印');
  assert.match(h, /--pi:url\(\/assets\/seien\/pieces\/bow\.webp\)/, '編成は駒のまま');
});

test('MT-03 カード作成：推しの入力にモチーフ（追加した欄も）。カードはラベル横に名前の順で描き、サーバーとは通信しない', () => {
  const st = fs.readFileSync(path.join(root, 'js', 'traveler-studio.js'), 'utf8');
  const card = fs.readFileSync(path.join(root, 'js', 'traveler-card.js'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'traveler.html'), 'utf8');
  assert.ok(html.includes('<script src="/js/sc-motifs.js"></script>'));
  assert.equal((st.match(/mim\.src = oshiMotifSrc\(v\)/g) || []).length, 2, '最初の欄・追加した欄の両方');
  assert.match(st, /return \{ motifs: motifImgs, oshiEl: oshiElOf, paid: paidImgs/);
  assert.match(st, /\(state\.oshi \|\| \[\]\)\.forEach\(needMotif\)/);
  assert.match(card, /mo: MO \? state\.oshi\.map\(function \(n\) \{ return imgReady\(MO\[n\]\) \? MO\[n\] : null; \}\) : null, oe:/);
  assert.equal((card.match(/drawMotifs\(it, lyy\);/g) || []).length, 2, '有償テーマと通常の両方');
  for (const src of [st, card]) assert.doesNotMatch(src, /\bfetch\(|XMLHttpRequest|\/api\//);
});

test('MT-04 カード：推しの名前は元素の文字色（夜は明るめ・白銀は濃いめ）、名前はカードの元素のグラデーション。有償テーマは変えない', () => {
  const card = fs.readFileSync(path.join(root, 'js', 'traveler-card.js'), 'utf8');
  const T = card.match(/var ELEMENT_TEXT = \{([\s\S]*?)\n  \};/)[1];
  for (const e of ['pyro', 'hydro', 'anemo', 'electro', 'dendro', 'cryo', 'geo']) assert.match(T, new RegExp(e + ": \\{ night: '#[0-9a-f]{6}', silver: '#[0-9a-f]{6}' \\}"));
  assert.match(card, /if \(it\.c\.label === 'OSHI' && OE\) drawOshiLines\(/);
  // 登録にない名前は白・本文の色ではなく、7元素と重ならない差し色
  assert.match(card, /var OSHI_OTHER = \{ night: '#f0b4c9', silver: '#9c4467' \};/);
  assert.match(card, /e = \(OE\[pt\] && ELEMENT_TEXT\[OE\[pt\]\]\) \|\| OSHI_OTHER;/);
  assert.match(card, /REC_ROLE = 'value'; drawLines\(ctx, it\.vf, it\.x, vyy, vlh, P\.body\);/, '有償テーマの本文色はそのまま');
  assert.match(card, /pal = Object\.assign\(\{\}, pal, \{ elKey: el\.key \}\);/);
  assert.match(card, /gv\.addColorStop\(1, ek \? ek\.night :/);
  assert.match(card, /gv\.addColorStop\(1, ek \? ek\.silver :/);
});

'use strict';
// 第55回：有償テーマ4種（岩・水・草・氷）の差し替え、MONDAY の削除、見本・試着の透かし
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const T = require('../js/traveler-card.js');
const card = fs.readFileSync(path.join(ROOT, 'js/traveler-card.js'), 'utf8');
const studio = fs.readFileSync(path.join(ROOT, 'js/traveler-studio.js'), 'utf8');

test('R55-01 paid backgrounds exist and originals are kept out of the public list', () => {
  const { files } = require('../scripts/build-public.js').listPublicFiles();
  for (const k of ['geo', 'hydro', 'dendro', 'cryo', 'anemo', 'electro', 'pyro']) {
    assert.ok(files.includes(`assets/traveler/paid/${k}.webp`), k);
    assert.ok(fs.existsSync(path.join(ROOT, `docs/traveler/reference/paid-20261214/${k}.png`)), 'original ' + k);
  }
  assert.ok(!files.some(f => f.startsWith('docs/')), 'docs are not published');
});

test('R55-02 MONDAY is no longer drawn on any card', () => {
  assert.match(card, /function freeBrand\(\) \{ \/\* 何も描かない \*\/ \}/);
  assert.ok(!/fillTracked\(ctx, 'MONDAY'|var text = 'MONDAY'/.test(card));
});

test('R55-03 samples and try-on carry the watermark; owned output does not', () => {
  assert.equal(typeof T.drawWatermark, 'function');
  assert.match(card, /if \(state\.sample \|\| opts\.watermark === true\) drawWatermark\(ctx\);/);
  assert.match(studio, /var wm = !!tryOn \|\| \(!!tryTheme && !themeOwned\(tryTheme\)\);/);
  assert.match(studio, /var wk = !themeOwned\(k\);/);
  // PNG の書き出しは所有しているテーマだけで、透かしの指定を渡さない
  const exp = studio.slice(studio.indexOf('var es = exportState()'), studio.indexOf('var es = exportState()') + 800);
  assert.ok(!/watermark/.test(exp));
});

test('R56-01 night and silver samples carry no mark; 2/4-4/4 are watermarked only when logged out', () => {
  assert.match(card, /if \(opts\.watermark === true \|\| \(state\.sample && paid\)\) drawWatermark\(ctx\);/);
  assert.ok(!/drawMark\(ctx, 'SAMPLE · 見本'/.test(card), 'the small SAMPLE label is gone');
  assert.match(studio, /\(tier > 0 && !unlock\)/);
  assert.match(studio, /if \(unlock\) tier = 0;\n  \$\('compareBox'\)\.hidden = !!unlock;/);
  assert.match(studio, /watermark: x\[1\] > 0 && !\(unlock && \(unlock\.ownTier \| 0\) >= x\[1\]\)/);
});

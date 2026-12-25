// レポート全文の確認ページ（/review）：Preview のビルドにだけ入り、検索に出ない。
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const B = require('../scripts/build-public.js');
const PAGES = ['review', 'review-eti-report', 'review-type-report', 'review-eti-complete', 'review-jagan-report', 'review-jagan-dipper'].map((f) => f + '.html');
function mk(VERCEL_ENV) {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'review-')), r = B.build({ outDir, env: { VERCEL_ENV } });
  const html = Object.fromEntries(PAGES.filter((f) => fs.existsSync(path.join(outDir, f))).map((f) => [f, fs.readFileSync(path.join(outDir, f), 'utf8')]));
  fs.rmSync(outDir, { recursive: true, force: true });
  return { r, html };
}
test('確認ページは Preview のビルドにだけ入る', () => {
  const p = mk('preview');
  assert.deepEqual(p.r.problems, []); assert.deepEqual(Object.keys(p.html).sort(), [...PAGES].sort());
  for (const [f, h] of Object.entries(p.html)) assert.match(h, /<meta name="robots" content="noindex/, f);
  assert.equal((p.html['review.html'].match(/review-type-report\?type=/g) || []).length, 35);
  assert.match(p.html['review.html'], /seien-sample#\/realpair\/[0-9a-f-]{36}/);
  for (const env of ['production', undefined]) assert.deepEqual(Object.keys(mk(env).html), []);
});

// LIVE：共有 URL などから、紹介に載っていない・つながりのない人のページ（#/p・#/pair・#/compat）を開いた時は、
//   その人の slug を state に渡して読み直してから描く（いきなり「見つかりません」にしない）。読み直しは1人につき1回だけ
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const app = fs.readFileSync(path.join(__dirname, '..', 'js', 'seien-app.js'), 'utf8');

test('liveLoad は今のページの slug（#/p・#/pair・#/compat・#/theirreport の時だけ）を state に渡す', () => {
  assert.match(app, /function liveSlug\(\) \{ var m = \/\^#\\\/\(\?:p\|pair\|compat\|theirreport\)\\\//);
  const f = app.slice(app.indexOf('function liveLoad()'), app.indexOf('function liveLoad()') + 300);
  assert.match(f, /liveApi\('state', sl \? \{ slug: sl \} : \{\}\)/);
});
test('人のページと相性解析のページは、画面にない人を1回だけ読み直す', () => {
  const f = app.slice(app.indexOf('function liveFetchPerson('), app.indexOf('function liveLoading('));
  assert.match(f, /LIVE_TRIED\[slug\]/);
  assert.match(f, /C\.personBySlug\(S, slug\)/);
  assert.match(f, /liveLoad\(\)\.then\(function \(\) \{ render\(\); \}, function \(\) \{ render\(\); \}\)/);
  const vp = app.slice(app.indexOf('V.p = function (slug) {'), app.indexOf('V.p = function (slug) {') + 600);
  assert.ok(vp.indexOf('liveFetchPerson(slug)') > 0 && vp.indexOf('liveFetchPerson(slug)') < vp.indexOf('var who = C.personBySlug'));
  const pv = app.slice(app.indexOf('function livePairView(slug) {'), app.indexOf('function livePairView(slug) {') + 300);
  assert.ok(pv.indexOf('liveFetchPerson(slug)') > 0 && pv.indexOf('liveFetchPerson(slug)') < pv.indexOf('var who = C.personBySlug'));
});

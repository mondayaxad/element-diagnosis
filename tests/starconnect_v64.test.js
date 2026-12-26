// v6.4（12/18 運営者の指示）：X と同じ「プロフィールを編集」・年齢の入れ方・性別（男性・女性・その他）・好きなキャラの札
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../js/seien-core.js');
const app = fs.readFileSync(path.join(__dirname, '..', 'js', 'seien-app.js'), 'utf8');
const slice = (a, b) => { const i = app.indexOf(a); const j = app.indexOf(b, i + 1); assert.ok(i >= 0 && j > i, a); return app.slice(i, j); };

test('年齢：数値・以上・〇〇代を選べる。旧来の区分も有効。範囲外や文字は保存しない', () => {
  for (const v of ['25歳', '18歳以上', '30代', '50代以上', '20歳以上', '10代', '']) assert.equal(C.ageOk(v), true, v);
  for (const v of ['7歳', '100歳', 'abc', '25', '5代']) assert.equal(C.ageOk(v), false, v);
  assert.equal(C.ageShort('18歳以上'), '18↑'); assert.equal(C.ageShort('25歳'), '25歳'); assert.equal(C.ageShort('30代'), '30代');
  assert.equal(C.ageShort('50代以上'), '50代↑'); assert.equal(C.ageShort('20歳以上'), '20↑');
});

test('年齢：18歳未満・10代は、ページに出すを選んでも出ない（相手・おすすめにも使わない）', () => {
  for (const v of ['17歳', '17歳以上', '13歳', '10代']) assert.equal(C.ageMinor(v), true, v);
  for (const v of ['18歳', '18歳以上', '20代']) assert.equal(C.ageMinor(v), false, v);
  const core = fs.readFileSync(path.join(__dirname, '..', 'js', 'seien-core.js'), 'utf8');
  assert.match(core, /if \(p\.agePublic && p\.age && !p\.minor && !ageMinor\(p\.age\)\)/);
  assert.match(core, /ageMinor\(A\.age\) \|\| ageMinor\(B\.age\)/);
  assert.doesNotMatch(core, /age === '10代'/);
});

test('性別：男性・女性・その他。前の「そのほか」は「その他」として読む', () => {
  assert.deepEqual(C.GENDERS, ['男性', '女性', 'その他']);
  assert.equal(C.genderOf('そのほか'), 'その他'); assert.equal(C.genderOf('女性'), '女性'); assert.equal(C.genderOf('x'), '');
});

test('プロフィールを編集：背景・アイコンはタップ、下に名前・自己紹介（3行）・X・Web・年齢・性別・MBTI。ほかの SNS は消さずに残す', () => {
  const qf = slice('  function quickFields(m) {', '  function renderProfile(');
  const order = ["row('名前'", "row('自己紹介'", 'QUICK_SNS.map', "row('年齢'", "row('性別'", "row('MBTI'"].map((k) => { const i = qf.indexOf(k); assert.ok(i >= 0, k); return i; });
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.match(qf, /rows="3"/); assert.doesNotMatch(qf, /genderPref|instagram|youtube/);
  const sub = slice("} else if (f.id === 'quickForm') {", "} else if (f.id === 'introForm') {");
  assert.match(sub, /QUICK_SNS\.some\(function \(r\) \{ return r\[0\] === l\.kind; \}\)/);   // 入れていない SNS は残す
  assert.match(sub, /headline: f\.elements\.headline\.value/);
  // 交流したい相手は「交流」の編集へ移した（消さない）
  assert.match(slice('function welPaint(', 'function welPayload('), /name="genderPref"/);
});

test('自己紹介：短い紹介は名前の下、長文は「私について」。同じ文を二度出さない', () => {
  assert.match(app, /'<p class="pf-bio">' \+ esc\(p\.headline\)/);
  assert.match(app, /function aboutText\(p\) \{ return String\(p\.about \|\| ''\); \}/);
});

test('好きなキャラ（12/23 決定版 A案）：モチーフを左、名前は元素の色、理由。プレイアブルでないキャラは未明の星', () => {
  // v6.4 の「一枚の札（左の線）」は運営者が A案を選んだため置き換え
  const fv = slice('function favV63(', 'function elbV63(');
  assert.match(fv, /class="fav63 favA"/); assert.match(fv, /favA-ic/); assert.match(fv, /favA-n/);
  assert.match(app, /'\/assets\/traveler\/icons\/' \+ ch\.el \+ '\.webp' : '\/assets\/traveler\/marks\/plain\.webp'/);
  for (const f of ['assets/traveler/marks/plain.webp', 'assets/traveler/icons/hydro.webp']) assert.ok(fs.existsSync(path.join(__dirname, '..', f)), f);
  assert.equal(C.charOf('存在しないキャラ'), null);
  const css = fs.readFileSync(path.join(__dirname, '..', 'assets', 'seien', 'seien.css'), 'utf8');
  // 12/23：丸・点線・発光をやめ、区切りは文字の列だけ
  assert.match(css, /\.favA-t \{[^}]*border-bottom: 1px solid/); assert.doesNotMatch(css, /\.favA-ic::after/); assert.doesNotMatch(css, /\.favA-ic \{[^}]*(border|shadow|gradient)/);
  for (const e of ['pyro', 'hydro', 'cryo', 'electro', 'anemo', 'geo', 'dendro']) assert.equal((css.match(new RegExp(`\\[data-fe="${e}"\\] \\{ --fn: #`, 'g')) || []).length, 2, e);
});

// 12/22（運営者の決定）で変更：ETI は隠せない（旧 追補v2 §3：設定に ON/OFF が1つ）
test('私らしさの表示：ON/OFF をどこにも置かない。サーバーも隠す操作を断る', () => {
  const st = slice('// LIVE：設定（', 'function liveSave(');
  assert.doesNotMatch(app, /data-live-diag|私らしさを表示する|私らしさは表示していません|診断タイプを表示する/); assert.doesNotMatch(st, /<h2 class="sec-title">私らしさ<\/h2>/);
  assert.match(app, /if \(LIVE\.on && !self\) self = bl\(\{ id: 'eti', idx: 0 \}\);/);
  const srv = fs.readFileSync(path.join(__dirname, '..', 'lib', 'starconnect.mjs'), 'utf8');
  assert.match(srv, /if \(b\.showDiagnosis === false\) return \{ status: 400, body: \{ error: 'diagnosis_always_shown' \} \};/);
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'js', 'starconnect-mypage.js'), 'utf8'), /showDiagnosis: false/);
});

test('カード作成画面：元素診断の案内は編集の時だけ（新しく作る時・診断済みは出さない）。私の旅の見出しの右から直接編集', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'traveler.html'), 'utf8'), js = fs.readFileSync(path.join(__dirname, '..', 'js', 'traveler-studio.js'), 'utf8');
  assert.match(html, /id="ctaDiag" hidden>/);
  for (const t of ['次の段階', 'ETIの称号', 'キャラクターエンブレム']) assert.ok(html.slice(html.indexOf('id="ctaDiag"')).includes(t), t);
  assert.doesNotMatch(html, /今後の対応です/);
  assert.match(js, /q\.get\('dg'\) !== '1' && !\(unlock && unlock\.code\) && \(q\.get\('edit'\) === '1' \|\| made\)/);
  assert.match(app, /v63Head\('journey', '私の旅', 'card-edit', o\)/); assert.match(app, /if \(a === 'card-edit'\)/);
});

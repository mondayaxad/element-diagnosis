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

test('好きなキャラ（v6.5 A案）：丸の中に元素の紋、右に名前と理由。プレイアブルでないキャラは未診断と同じ未明の星', () => {
  // v6.4 の「一枚の札（左の線）」は運営者が A案を選んだため置き換え
  const fv = slice('function favV63(', 'function elbV63(');
  assert.match(fv, /class="fav63 favA"/); assert.match(fv, /favA-ic/); assert.match(fv, /favA-n/);
  assert.match(app, /'\/assets\/traveler\/icons\/' \+ ch\.el \+ '\.webp' : '\/assets\/traveler\/marks\/plain\.webp'/);
  for (const f of ['assets/traveler/marks/plain.webp', 'assets/traveler/icons/hydro.webp']) assert.ok(fs.existsSync(path.join(__dirname, '..', f)), f);
  assert.equal(C.charOf('存在しないキャラ'), null);
  const css = fs.readFileSync(path.join(__dirname, '..', 'assets', 'seien', 'seien.css'), 'utf8');
  assert.match(css, /\.fav63 li\.favA-i \{[^}]*border-bottom: 1px solid/);
});

// 追補v2 §3 で変更：私らしさの ON/OFF は設定に集約（旧 v6.5：設定に切り替えを置かず、私の記録の「ページに飾る」で隠す）
test('私らしさの表示：設定に ON/OFF が1つだけ（診断していれば初期値で出る。私の記録には切り替えを置かない）', () => {
  const st = slice('// LIVE：設定（', 'function liveSave(');
  assert.equal((st.match(/data-live-diag/g) || []).length, 1); assert.match(st, /<h2 class="sec-title">私らしさ<\/h2>/);
  assert.doesNotMatch(st, /<h2 class="sec-title">診断タイプの表示<\/h2>/);
  assert.doesNotMatch(app, /\['診断タイプを表示する'/);
  const srv = fs.readFileSync(path.join(__dirname, '..', 'lib', 'starconnect.mjs'), 'utf8');
  assert.match(srv, /const autoShow = !decided \? await latestRecord/);   // まだ選んでいない人は最新の記録を出す（前に隠した人の選択は残す）
  const mp = fs.readFileSync(path.join(__dirname, '..', 'js', 'starconnect-mypage.js'), 'utf8');
  assert.match(mp, /showDiagnosis: true/); assert.match(mp, /showDiagnosis: false|showDiagnosis: on/);
});

// 追補v2 §3：私らしさ＝証と同じ記録の5つの傾向を1枚で。証だけ・傾向だけは出さない。邪眼は公開用の傾向が決まるまで出さない
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../js/seien-core.js');
const app = fs.readFileSync(path.join(__dirname, '..', 'js', 'seien-app.js'), 'utf8');
const full = { label: '深識者', element: '水', weapon: '法器', nation: 'スメール', consented: true, params: { E: 2, O: 4, C: 3, A: 5, THINK: 1 } };

test('SF-01 5項目がそろった時だけ一体カードを作る（タイプだけ・傾向の欠け・範囲外は作らない）', () => {
  const c = C.selfCardOf(full);
  assert.equal(c.label, '深識者'); assert.deepEqual(c.params.map((x) => x.key), ['E', 'O', 'C', 'A', 'THINK']);
  assert.equal(C.selfCardOf({ ...full, params: undefined }), null);
  assert.equal(C.selfCardOf({ ...full, params: { E: 2, O: 4, C: 3, A: 5 } }), null);
  assert.equal(C.selfCardOf({ ...full, params: { ...full.params, THINK: 6 } }), null);
  assert.equal(C.selfCardOf({ ...full, params: { ...full.params, THINK: 2.5 } }), null);
  assert.equal(C.selfCardOf({ ...full, label: '' }), null);
  assert.equal(C.selfCardOf(null), null);
  assert.equal(C.jaganCardOf({ label: '蒼の眼', element: '水', type: 'x' }), null);
});

test('SF-02 公開ページ /t/：証の画像と5項目を1枚で。そろわない時はタイプ名も出さず、見る人の無料診断へ', async () => {
  const S = await import('../lib/starconnect-share.mjs');
  const row = { slug: 'sc-aaaaaaaaaa', x_url: '', public_version: 1, card_image_path: '' };
  const base = { name: '澪', blocks: [], reactVis: C.reactVisOf({}) };
  const on = S.renderPublicProfile(S.publicView({ ...base, diagnosis: full, jagan: { label: '蒼の眼', element: '水' } }, row), 'https://example.test');
  assert.match(on, /class="sc1"/); assert.match(on, /\/assets\/emblems\/2026-autumn\/record\/hydro\.png/);
  for (const n of ['社交性', '好奇心', '計画性', '協調性', '思考スタイル']) assert.ok(on.includes(n), n);
  assert.doesNotMatch(on, /もっと見る/); assert.doesNotMatch(on, /蒼の眼|邪眼診断<\/span>/);
  const part = S.renderPublicProfile(S.publicView({ ...base, diagnosis: { ...full, params: { E: 2 } } }, row), 'https://example.test');
  assert.doesNotMatch(part, /深識者/); assert.doesNotMatch(part, /社交性/);
  assert.match(part, /澪さんの診断結果は、まだ公開されていません。/); assert.match(part, /無料で元素診断する/); assert.match(part, /無料で邪眼診断する/);
});

test('SF-03 アプリ（LIVE）：一体カード・本人の未診断の案内・設定への集約。傾向ごとの切り替えと邪眼の行は出さない', () => {
  const f = app.slice(app.indexOf('function liveSelfCard('), app.indexOf('function etiOnePlace('));
  assert.match(f, /C\.selfCardOf\(p\.diagnosis\)/);
  assert.match(f, /etiEmptyCard\(\)/); assert.match(app, /無料で元素診断をする/); assert.match(f, /邪眼診断も無料で受けられます/); assert.match(f, /まだ公開されていません/);
  assert.doesNotMatch(f, /param-edit/);
  assert.doesNotMatch(f.slice(0, f.indexOf('if (own) {')), /liveJaganRow/, '診断済みのカードには邪眼の行を出さない');   // 元素が未診断の本人には、表示中の邪眼を残す（CTA 指示書 12/22）
  assert.match(app, /function etiOnePlace\(p, o\) \{\n    if \(LIVE\.on\) return liveSelfCard\(p, o\);/);
  assert.doesNotMatch(app, /data-act="param-edit">' \+ I\.edit \+ '表示する傾向/);
});

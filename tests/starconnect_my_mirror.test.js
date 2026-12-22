// MY MIRROR（ELEMENT TYPE の直下）：素材と対応表・表示・解放の段階・内訳の値・公開の範囲
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const MM = require('../js/sc-mirror.js');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const master = new Function(read('js/characters124_v2_2.js') + ';return ETI_V2_CHARACTERS_2_2_0;')();
const manifest = JSON.parse(read('docs/starconnect/mirror/mirror-asset-manifest.json'));
const EJ = { pyro: '炎', hydro: '水', anemo: '風', electro: '雷', dendro: '草', cryo: '氷', geo: '岩' };
// WebP（VP8L・VP8・VP8X）の幅と高さ
function webpSize(buf) {
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF'); assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
  const k = buf.toString('ascii', 12, 16);
  if (k === 'VP8L') { const b = buf.readUInt32LE(21); return [(b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1]; }
  if (k === 'VP8X') return [1 + buf.readUIntLE(24, 3), 1 + buf.readUIntLE(27, 3)];
  return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
}
const sample = (o) => Object.assign({ name: 'タルタリヤ', element: '水', weapon: '弓', match: 85, p: 88, s: 82, v: 84, tier: 'diagnosed' }, o);

test('MM-01 素材393点：全131モチーフ×3段階がそろい、360×360 の WebP。キーの重複なし', () => {
  assert.equal(manifest.length, 131);
  assert.equal(new Set(manifest.map((m) => m.assetKey)).size, 131);
  assert.equal(new Set(manifest.map((m) => m.nameJa)).size, 131);
  let n = 0;
  for (const m of manifest) for (const st of ['1', '2', '3']) {
    const f = path.join(root, 'assets/seien', m.stages[st].replace(/^assets\//, ''));
    assert.ok(fs.existsSync(f), f);
    assert.deepEqual(webpSize(fs.readFileSync(f)), [360, 360], f);
    n++;
  }
  assert.equal(n, 393);
});

test('MM-02 対応表：ETI-CHAR-2.2.0 の124名を名前と元素の完全一致で。旅人7種は載せない。他キャラの紋章を出さない', () => {
  assert.equal(Object.keys(MM.MAP).length, master.length);
  for (const c of master) {
    const k = MM.keyOf(c.name), m = manifest.find((x) => x.assetKey === k);
    assert.ok(m, c.name);
    assert.equal(m.nameJa, c.name); assert.equal(EJ[m.element], c.element, c.name);
  }
  assert.equal(new Set(Object.values(MM.MAP)).size, master.length, '同じ紋章を2人に当てない');
  for (const m of manifest.filter((x) => /^旅人/.test(x.nameJa))) assert.equal(MM.keyOf(m.nameJa), null);
  assert.equal(MM.keyOf('タルタリヤ'), 'hydro-024');
  assert.equal(MM.srcOf('タルタリヤ', 'complete'), '/assets/seien/mirror/hydro/024/stage-3.webp');
  assert.equal(MM.keyOf('スカラマシュ'), null);
  assert.equal(MM.keyOf('constructor'), null);
  // 配信：対応表のキャラの3段階は公開の許可リストに載る
  const bp = read('scripts/build-public.js');
  assert.match(bp, /require\('\.\.\/js\/sc-mirror\.js'\)\.MAP\)\.map/);
  assert.match(bp, /'js\/sc-mirror\.js', 'assets\/seien\/mirror\.css'/);
});

test('MM-03 表示：段階の素材・表記が変わり、数値（総合・内訳）は3段階で同じ。色はキャラの元素のトークン', () => {
  const html = {};
  for (const t of ['diagnosed', 'analyzed', 'complete']) html[t] = MM.html(sample({ tier: t }));
  assert.match(html.diagnosed, /mm-s1[^"]*"/); assert.match(html.diagnosed, /stage-1\.webp/); assert.match(html.diagnosed, /元素診断済/);
  assert.match(html.analyzed, /mm-s2/); assert.match(html.analyzed, /stage-2\.webp/); assert.match(html.analyzed, /解析済/);
  assert.match(html.complete, /mm-s3/); assert.match(html.complete, /stage-3\.webp/); assert.match(html.complete, /完全解析済/);
  const nums = (h) => h.match(/>\d+%</g).join(',');
  assert.equal(nums(html.diagnosed), nums(html.analyzed)); assert.equal(nums(html.analyzed), nums(html.complete));
  assert.equal(nums(html.complete), '>85%<,>88%<,>82%<,>84%<');
  for (const [k, ja] of Object.entries(EJ)) {
    const name = Object.keys(MM.MAP).find((n) => MM.MAP[n].startsWith(k + '-'));
    const h = MM.html(sample({ name, element: ja }));
    assert.match(h, new RegExp('mm-' + k + '"'));
    assert.ok(h.includes('--mb:' + MM.THEME[k].base + ';--mm:' + MM.THEME[k].mid + ';--mh:' + MM.THEME[k].highlight), k);
  }
  // 説明文（「…あなたに最も近しい人物。」）は出さない。バーは名称と値を読み上げる
  assert.doesNotMatch(html.complete, /最も近しい人物/);
  assert.match(html.complete, /role="meter" aria-label="気質の一致度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="88"/);
  // CSS：紋章は切らない・枠を重ねない・数値は等幅
  const css = read('assets/seien/mirror.css');
  assert.match(css, /object-fit: contain/); assert.match(css, /tabular-nums/); assert.doesNotMatch(css, /\.mm-em[^{]*\{[^}]*border/);
});

test('MM-04 値の確認：不明なキャラ・元素の食い違い・範囲外は出さない。内訳の欠損は「—」（作らない）。画面の値で段階を上げない', () => {
  assert.equal(MM.html(sample({ name: '旅人（水）' })), '');
  assert.equal(MM.html(sample({ element: '炎' })), '', 'キャラと元素が食い違う');
  assert.equal(MM.html(sample({ match: 101 })), '');
  assert.equal(MM.html(sample({ match: 85.5 })), '');
  assert.equal(MM.html(null), '');
  const h = MM.html(sample({ p: null, s: undefined, v: 140 }));
  assert.equal((h.match(/<em>—<\/em>/g) || []).length, 3);
  assert.match(h, /aria-valuetext="不明"/);
  assert.equal(MM.clean(sample({ tier: 'premium' })).tier, 'diagnosed');
  assert.equal(MM.clean(sample({ weapon: '<b>' })).weapon, '');
});

test('MM-05 内訳は既存の計算（resolver.computeMirror）の値そのまま。保存済みの1人・一致度と合わない時・旧版は出さない', async () => {
  const { mirrorBreakdown, mirrorTierOf } = await import('../lib/starconnect.mjs');
  const eng = require('../api/_complete/rc1/src/engine').loadEngine();
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let t = 0; t < 12; t++) {
    const ans = {}; eng.Q.forEach((q) => { ans[q.id] = Math.floor(rnd() * 5) - 2; });
    const res = eng.E.computeResultsV2(ans, { questions: eng.Q, meta: eng.META, elementPrototypes: eng.EP, weaponPrototypes: eng.WP, nationPrototypes: eng.NP });
    for (const v of ['ETI-MIRROR-2.1.0', 'ETI-MIRROR-2.2.0']) {
      const mir = eng.resolver.computeMirror(res, v);
      const pk = eng.resolver.buildMirrorSnapshot(Object.assign({ mirrorModelVersion: v }, mir)).find((x) => x.selected);
      const scores = { personality: res.personality, style: res.style, values: res.values };
      const bd = mirrorBreakdown({ name: pk.name, match: pk.match, el: pk.el, w: pk.w, version: v }, scores, eng);
      assert.deepEqual(bd, { p: Math.round(mir.mirror.pSim * 100), s: Math.round(mir.mirror.sSim * 100), v: Math.round(mir.mirror.vSim * 100) });
      assert.ok(MM.keyOf(pk.name), pk.name + ' は対応表にある');
      // 一致度が保存値と違う（改ざん・別版）→ 内訳は出さない
      assert.deepEqual(mirrorBreakdown({ name: pk.name, match: pk.match + 1, version: v }, scores, eng), { p: null, s: null, v: null });
    }
  }
  assert.deepEqual(mirrorBreakdown({ name: 'ディルック', match: 80, version: 'ETI-MIRROR-2.0.2' }, {}, eng), { p: null, s: null, v: null });
  // 段階：完全解析の権利が有効 → 完全解析済／解析を読める（旧購入を含む）→ 解析済／それ以外・不明 → 元素診断済
  assert.equal(mirrorTierOf({ completeEntitlement: 'active', analysisAccess: true }), 'complete');
  assert.equal(mirrorTierOf({ completeEntitlement: 'suspended', analysisAccess: true }), 'analyzed');
  assert.equal(mirrorTierOf({ completeEntitlement: null, analysisAccess: true, legacyAnalysis: true }), 'analyzed');
  assert.equal(mirrorTierOf({ completeEntitlement: 'revoked', analysisAccess: false }), 'diagnosed');
  assert.equal(mirrorTierOf(undefined), 'diagnosed');
});

test('MM-06 置き場所と公開の範囲：ELEMENT TYPE の直下（アプリ・/t/）。診断を出していない人には出さない', async () => {
  const app = read('js/seien-app.js');
  assert.match(app, /prm5-note">[^']*<\/p><\/div>';\n\s*\/\/ MY MIRROR[^\n]*\n\s*if \(window\.SC_MIRROR && p\.diagnosis\.mirror\) h \+= window\.SC_MIRROR\.html\(p\.diagnosis\.mirror\);\n\s*h \+= reportLine/);
  for (const f of ['seien.html', 'lib/seien-page.mjs']) { const s = read(f); assert.ok(s.includes('<script src="/js/sc-mirror.js"></script>') && s.includes('/assets/seien/mirror.css'), f); }
  const srv = read('lib/starconnect.mjs');
  assert.match(srv, /const mm = await mirrorOf\(ctx\.conn, ctx\.userId, rec\);\n\s*if \(mm\) person\.diagnosis\.mirror = mm;/);
  const S = await import('../lib/starconnect-share.mjs');
  const params = { E: 3, O: 4, C: 2, A: 3, THINK: 5 };
  const pp = { name: '澪', blocks: [], diagnosis: { label: '殉愛者', element: '水', weapon: '弓', nation: 'フォンテーヌ', params, consented: true, mirror: sample({ tier: 'complete' }) } };
  const v = S.publicView(pp, { slug: 'sc-test', public_version: 1 });
  assert.equal(v.mirror.tier, 'complete');
  const page = S.renderPublicProfile(v, 'https://example.test');
  assert.ok(page.indexOf('class="sc1"') < page.indexOf('class="mm mm-s3 mm-hydro"'), 'ELEMENT TYPE の後');
  assert.match(page, /\/assets\/seien\/mirror\/hydro\/024\/stage-3\.webp/);
  // 診断を出していない（publicProfile が diagnosis を渡さない）→ MY MIRROR も出ない
  const none = S.publicView(Object.assign({}, pp, { diagnosis: null }), { slug: 'sc-test', public_version: 1 });
  assert.equal(none.mirror, null);
  assert.doesNotMatch(S.renderPublicProfile(none, 'https://example.test'), /class="mm /);
  // 改ざんした値（不明なキャラ）は公開ページに出さない
  const bad = S.publicView(Object.assign({}, pp, { diagnosis: Object.assign({}, pp.diagnosis, { mirror: sample({ name: '誰か' }) }) }), { slug: 'sc-test', public_version: 1 });
  assert.equal(bad.mirror, null);
});

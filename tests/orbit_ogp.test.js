// 結果の共有画像（元素診断・邪眼診断）：135 名の対応・過去の URL の互換・円の点灯・境界値・画像が取れない時。
//   実行: node --test tests/orbit_ogp.test.js
'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path'); const http = require('http'); const crypto = require('crypto');
const { pathToFileURL } = require('url');
const ROOT = path.join(__dirname, '..');
const imp = (f) => import(pathToFileURL(path.join(ROOT, f)).href);
const has = (f) => fs.existsSync(path.join(ROOT, f));
const EL = { 炎: 'pyro', 水: 'hydro', 氷: 'cryo', 雷: 'electro', 風: 'anemo', 岩: 'geo', 草: 'dendro' };
const Orbit = require('../js/orbit-engine.js'); const T = require('../js/orbit-characters.js');
const text = (n) => (n == null || typeof n !== 'object' ? String(n ?? '') : [].concat(n.props.children ?? []).map(text).join('|'));

test('対応表：124＋11 名。画面とサーバーは同じ中身。元素・名前は現行の名簿と一致し、画像がそろい、配信の対象', async () => {
  const S = (await imp('lib/orbit-characters.mjs')).ORBIT_CHARACTERS;
  assert.deepEqual(JSON.parse(JSON.stringify(T)), JSON.parse(JSON.stringify(S)));
  assert.equal(Object.keys(T.eti).length, 124); assert.equal(Object.keys(T.dti).length, 11);
  const master = Object.fromEntries(vmRoster().map((c) => [c.name, c.element]));
  assert.equal(Object.keys(master).length, 124);
  const M = require('../js/sc-motifs.js'), files = require('../scripts/build-public.js').listPublicFiles().files;
  for (const [id, c] of Object.entries(T.eti)) { assert.equal(EL[master[c.name]], c.element, c.name); assert.equal(M.keyOf(c.name), id); }
  const { BUNDLE } = await imp('jagan/engine/data.mjs'), { FATUI_PAIR } = await imp('jagan/site-copy.mjs');
  assert.deepEqual(BUNDLE.characters.characters.map((c) => [c.id, c.name]).sort(), Object.entries(T.dti).map(([id, c]) => [id, c.name]).sort());
  for (const [id, c] of Object.entries(T.dti)) {
    assert.deepEqual(c.fatuiColors, FATUI_PAIR[id].map((h) => h.toLowerCase()), id);
    for (const k of c.phases) assert.ok(files.includes(`assets/jagan/aspects/${k}.webp`));
  }
  for (const id of [...Object.keys(T.eti), ...Object.keys(T.dti)]) for (const f of [`assets/orbit/motifs/${id}.webp`, T.eti[id] ? `assets/ogp/orbit/emblem/${id}.png` : `assets/ogp/orbit/base/dti-${id}.jpg`]) assert.ok(has(f) && files.includes(f), f);
  const D = await imp('api/_og-data.mjs'), O = await imp('lib/orbit-ogp.mjs');
  for (const el of D.PACK_ELEMENTS) for (const w of D.PACK_WEAPONS) assert.ok(files.includes(`assets/ogp/orbit/base/${D.ELEMENT_CODE[el] + D.WEAPON_CODE[w]}.jpg`));
  assert.ok(files.includes('assets/ogp/orbit/base/dti-none.jpg'));
  // 印は、置く大きさのまま（実行時に縮めない）
  const chips = files.filter((f) => f.startsWith('assets/ogp/orbit/chip/')); assert.equal(chips.length, 39);
  for (const f of chips) assert.equal(fs.readFileSync(path.join(ROOT, f)).readUInt32BE(16), O.ICON[path.basename(f).slice(0, 2)], f);
});
function vmRoster() {
  const vm = require('vm'), c = {}; vm.createContext(c);
  return JSON.parse(vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/characters124_v2_2.js'), 'utf8') + '\n;JSON.stringify(ETI_V2_CHARACTERS_2_2_0)', c));
}

test('演出の位相は指示書の固定表どおり（本人の異相・色からは求めない）', () => {
  const want = { pierro: 'PSV,HOS', capitano: 'PSV', columbina: 'ANX', tartaglia: 'RSK', sandrone: 'WDR,HOS', arlecchino: 'MAN', pulcinella: 'MAN', pantalone: 'MAN,HOS', signora: 'HOS,PSV', scaramouche: 'HOS,SUS', dottore: 'MAN,CAL' };
  assert.deepEqual(Object.fromEntries(Object.entries(T.dti).map(([k, c]) => [k, c.phases.join()])), want);
});

test('過去の URL：人物番号 0〜123 は凍結した ID を指し、名簿の名前と一致する。p・旧 el/w/nat/c/m が同じ人物', async () => {
  const D = await imp('api/_og-data.mjs');
  assert.equal(D.CHAR_IDS.length, 124); assert.equal(new Set(D.CHAR_IDS).size, 124); assert.ok(Object.isFrozen(D.CHAR_IDS));
  D.CHAR_IDS.forEach((id, i) => assert.equal(T.eti[id].name, D.CHAR_NAMES[i], String(i)));
  assert.deepEqual(vmRoster().map((c) => c.name), D.CHAR_NAMES);
  // 並びを変えたら必ず落ちる（発行済みの URL の番号）。新しい人物は末尾に足し、この値は 124 名分のまま
  assert.equal(crypto.createHash('sha256').update(D.CHAR_IDS.slice(0, 124).join()).digest('hex').slice(0, 16), '0526ea6b5da0d8f9');
  const share = fs.readFileSync(path.join(ROOT, 'api/share.js'), 'utf8'), names = JSON.parse(share.match(/const CHAR_NAMES = (\[[^\]]*\])/)[1]);
  assert.deepEqual(names, D.CHAR_NAMES, '共有ページと画像で同じ番号');
});

test('円の点灯：邪眼診断は11名とも、演出の着地と同じ向き・同じ2色（元素診断は背景の画像に描かれた、本人の元素の1点）', async () => {
  const O = await imp('lib/orbit-ogp.mjs'); const norm = (a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  for (const [id, c] of Object.entries(T.dti)) {
    const lit = O.ringNodes(id).filter((n) => n.color).map((n) => [norm(n.angle).toFixed(4), n.color]).sort();
    const want = Orbit.stateAt('dti', c, Orbit.DURATION).targets.map((t) => [norm(t.finalAngle).toFixed(4), t.color]).sort();
    assert.deepEqual(lit, want, id); assert.equal(lit.length, 2);
    assert.equal(O.ringNodes(id).length, 12);
  }
  assert.ok(O.ringNodes(null).every((n) => !n.color));
});

let og = true; try { require.resolve('@vercel/og', { paths: [ROOT] }); } catch { og = false; }
async function rig(serve = true) {
  const srv = http.createServer((q, r) => {
    const f = path.join(ROOT, new URL(q.url, 'http://x').pathname);
    if (!serve || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': f.endsWith('.png') ? 'image/png' : 'image/jpeg' }); r.end(fs.readFileSync(f));
  });
  await new Promise((k) => srv.listen(0, '127.0.0.1', k));
  const base = 'http://127.0.0.1:' + srv.address().port, h = { e: (await imp('api/og-image.mjs')).default, j: (await imp('api/jagan-og.mjs')).default };
  return { close: () => srv.close(), hit: (u) => h[u.startsWith('/api/og-image') ? 'e' : 'j'](new Request(base + u)), base };
}
const png = async (r) => { const b = Buffer.from(await r.arrayBuffer()); assert.equal(b.toString('latin1', 1, 4), 'PNG'); assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [1200, 630]); return b; };

test('描く：200・PNG・1200×630・1MB 未満。版なし p・旧形式・0%/100%・人物なし・新しい人物・長い名前。壊れた値は安全に', { skip: !og && '@vercel/og が無い' }, async () => {
  const D = await imp('api/_og-data.mjs'), R = await rig();
  try {
    const p = (el, w, n, name, m) => D.packShareParams(el, w, n, name ? D.CHAR_NAMES.indexOf(name) : 127, m);
    const a = p('水', '長柄', 'フォンテーヌ', 'オロルン', 87);
    for (const u of [`p=${a}`, `p=${a}&v=4`, `p=${p('風', '弓', 'スネージナヤ', 'ヴォジャニーツァ', 100)}&v=4`, `p=${p('草', '法器', 'ナドクライ', '', 0)}&v=4`]) {
      const r = await R.hit('/api/og-image?' + u); assert.equal(r.status, 200, u); assert.equal(r.headers.get('content-type'), 'image/png');
      assert.match(r.headers.get('cache-control'), /immutable/); assert.equal(r.headers.get('x-og-render'), 'base'); assert.ok((await png(r)).length < 1e6);
    }
    const c = D.CHAR_NAMES.indexOf('オロルン');
    const old = await R.hit(`/api/og-image?el=HY&w=PL&nat=F&c=${c}&m=87`);
    assert.equal(old.status, 308); assert.equal(old.headers.get('location'), `${R.base}/api/og-image?p=${a}&v=4`, '旧形式も同じ結果の画像へ');
    for (const u of [`p=${a}&v=2`, `p=${a}&x=http://evil.example/a.png`]) assert.equal((await R.hit('/api/og-image?' + u)).headers.get('location'), `${R.base}/api/og-image?p=${a}&v=4`);
    assert.equal((await R.hit('/api/og-image?p=%25%25')).status, 400);
    assert.equal((await R.hit('/api/og-image?el=../x&c=999&m=abc')).status, 200, '読めない旧形式は既定の描き方');
    for (const u of ['e=HY&t=ANX&c=pierro&m=78', 'e=PY&t=RSK&c=arlecchino&m=0', 'e=GE&t=PRF', 'e=HY&t=ANX&c=capitano&m=100&v=dti-naming-v1-20261104.dti-og-4', 'e=xx&t=../../y']) {
      const r = await R.hit('/api/jagan-og?' + u); assert.equal(r.status, 200, u); await png(r);
    }
  } finally { R.close(); }
});

test('下地が取れない時：文字と円だけで描き、短いキャッシュにする（欠けた画像を1年残さない）', { skip: !og && '@vercel/og が無い' }, async () => {
  const D = await imp('api/_og-data.mjs'), R = await rig(false);
  try {
    for (const u of [`/api/og-image?p=${D.packShareParams('水', '長柄', 'フォンテーヌ', 3, 87)}&v=4`, '/api/jagan-og?e=HY&t=ANX&c=pierro&m=78']) {
      const r = await R.hit(u); assert.equal(r.status, 200); assert.equal(r.headers.get('x-og-render'), 'plain'); assert.match(r.headers.get('cache-control'), /max-age=60\b/); await png(r);
    }
  } finally { R.close(); }
});

test('文字：書体に全部の文字がある。各邪眼に、結果ページと同じ呼び名を添える。高め・低め・演出の位相は出さない。コードは公開中と同じグラデーション', async () => {
  const O = await imp('lib/orbit-ogp.mjs'), F = await imp('api/_orbit-og-font.mjs'), D = await imp('api/_og-data.mjs'), { BUNDLE } = await imp('jagan/engine/data.mjs');
  for (const n of [...D.CHAR_NAMES, ...Object.values(D.TYPE_NAME).flatMap((w) => Object.values(w)), ...BUNDLE.dti.patterns.map((x) => x.name), ...BUNDLE.characters.characters.map((x) => x.name)]) for (const ch of n) assert.ok(F.ORBIT_CHARS_700.includes(ch), n);
  for (const n of [...D.PACK_ELEMENTS, ...D.PACK_WEAPONS, ...D.PACK_NATIONS, ...BUNDLE.dti.aspects.map((x) => x.label), '一致度異相', ...Object.values((await imp('jagan/site-copy.mjs')).ELEMENT_NAME)]) for (const ch of n) assert.ok(F.ORBIT_CHARS_400.includes(ch), n);
  const v = { mode: 'dti', element: 'hydro', typeName: '憂溺者', code: 'HYAX', note: '寄る辺なき深淵', attrs: [{ icon: 'a', label: '水', color: '#fff' }], isou: { icon: 'b', label: '不安', color: '#fff' }, characterId: 'pierro', match: 78 };
  assert.equal(text(O.buildOrbitTree(v, { base: 'x', isou: 'x', icons: ['x'] })).replace(/\|+/g, '|').replace(/^\||\|$/g, ''), 'HYAX|憂溺者|水|寄る辺なき深淵|異相|不安|FATUI|ピエロ|78|%|一致度');
  assert.doesNotMatch(text(O.buildOrbitTree(v, {})), /高め|低め|象徴|固執|敵意/);
  const theme = await imp('js/ogp-theme.mjs'); assert.ok(JSON.stringify(O.buildOrbitTree(v, { base: 'x' })).includes(theme.codeGradient(theme.themeFor('水'))));
  // 7つの邪眼それぞれの呼び名が、実際の画像の組み立てに渡る
  const api = fs.readFileSync(path.join(ROOT, 'api/jagan-og.mjs'), 'utf8'); assert.match(api, /note: ELEMENT_NAME\[v\.elementId\]/);
  assert.equal(new Set(Object.values((await imp('jagan/site-copy.mjs')).ELEMENT_NAME)).size, 7);
  // 人物なし：MIRROR／FATUI の欄を出さない
  assert.doesNotMatch(text(O.buildOrbitTree({ ...v, characterId: null, match: null }, { base: 'x' })), /FATUI|一致度/);
});

test('共有ページ：以前の p・旧形式・code 付きの行き先は同じ。画像の大きさと版を付ける', async () => {
  const D = await imp('api/_og-data.mjs'), h = require('../api/share.js');
  const get = async (u) => { let b = ''; const res = { setHeader() {}, status() { return this; }, send(x) { b = x; } }; await h({ url: u, headers: { host: 'element-diagnosis-five.vercel.app' } }, res); return b; };
  const p = D.packShareParams('水', '長柄', 'フォンテーヌ', D.CHAR_NAMES.indexOf('オロルン'), 87);
  const a = await get('/api/share?p=' + p);
  for (const s of ['オロルン', '87', `og-image?p=${p}&amp;v=4`, 'og:image:width" content="1200"', 'og:image:height" content="630"', 'summary_large_image', 'href="/type/hypl"']) assert.ok(a.includes(s), s);
  const b = await get(`/api/share?code=AUDITDUMMY&el=HY&w=PL&nat=F&c=${D.CHAR_NAMES.indexOf('オロルン')}&m=87`);
  assert.ok(b.includes('オロルン（87%一致）') && b.includes('window.location.replace("https://element-diagnosis-five.vercel.app/?code=AUDITDUMMY")'));
});

test('邪眼の共有 URL：版1〜3 の投稿済みの URL は、版4 と同じ結果で開ける', async () => {
  const R = await imp('jagan/engine/runtime.mjs'), P = await imp('lib/jagan-og-params.mjs');
  const s = { namingVersion: 'dti-naming-v1-20261104', dti: { code: 'HYAX' }, element: { id: 'HY' }, isou: { id: 'ANX' }, character: { id: 'pierro', matchPercent: 78 } };
  const k = R.shareKey(s); assert.equal(k.length, 4); assert.equal(k[3], '4'); assert.match(R.ogQuery(s), /dti-og-6$/);
  for (const v of ['1', '2', '3', '4']) { const o = P.parseOg(new URLSearchParams('k=' + k.slice(0, 3) + v)); assert.deepEqual([o.code, o.name, o.character], ['HYAX', '憂溺者', { id: 'pierro', name: 'ピエロ', match: 78 }], v); }
});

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

test('MM-03 カード（12/22 最終指示）：MY MIRROR・紋章・名前・総合一致度だけ。段階で紋章と色が変わり、数値は同じ。色はキャラの元素', () => {
  const html = {};
  for (const t of ['diagnosed', 'analyzed', 'complete']) html[t] = MM.html(sample({ tier: t }));
  assert.match(html.diagnosed, /mm-s1/); assert.match(html.diagnosed, /stage-1\.webp/);
  assert.match(html.analyzed, /mm-s2/); assert.match(html.analyzed, /stage-2\.webp/);
  assert.match(html.complete, /mm-s3/); assert.match(html.complete, /stage-3\.webp/);
  for (const h of Object.values(html)) {
    assert.match(h, /MY MIRROR/); assert.match(h, /<b>タルタリヤ<\/b>/); assert.match(h, /<strong>85%<\/strong>/);
    // 出さない：元素・武器、気質・傾向・価値観、段階の表記、説明文
    assert.doesNotMatch(h, /水元素|弓|気質|傾向|価値観|88%|82%|84%|元素診断済|解析済|完全解析済|最も近しい人物/);
    // 全体が押せる・右端に小さなシェブロン
    assert.match(h, /^<button type="button" class="mm [^"]*" [^>]*data-act="mm-open" aria-haspopup="dialog"/); assert.match(h, /class="mm-chev"/);
    assert.match(h, /width="120" height="120"/);
  }
  assert.match(MM.html(sample(), { as: 'summary' }), /^<summary class="mm /);
  for (const [k, ja] of Object.entries(EJ)) {
    const name = Object.keys(MM.MAP).find((n) => MM.MAP[n].startsWith(k + '-'));
    const h = MM.html(sample({ name, element: ja }));
    assert.match(h, new RegExp('mm-' + k + '"'));
    assert.ok(h.includes('--mb:' + MM.THEME[k].base + ';--mm:' + MM.THEME[k].mid + ';--mh:' + MM.THEME[k].highlight), k);
  }
  // CSS：紋章は切らない・枠を重ねない・数値は等幅・スマートフォンは 100px 前後
  const css = read('assets/seien/mirror.css');
  assert.match(css, /object-fit: contain/); assert.match(css, /tabular-nums/); assert.doesNotMatch(css, /\.mm-em[^{]*\{[^}]*border/);
  assert.match(css, /@media \(max-width: 430px\) \{[^}]*\}\s*\.mm-em \{ width: 100px; height: 100px; \}/);
});

test('MM-03b MIRROR AWAKENING（12/22）：中央に見出し・覚醒の軌跡・名前。3段階を横並び（枠なし）・現在地とロック・3分割の進み具合と n/3。商品は渡した時だけ（本人）', () => {
  const a = MM.awaken(sample({ tier: 'analyzed' }));
  assert.match(a, /MIRROR AWAKENING<\/p><h2 class="aw-ttl">覚醒の軌跡<\/h2><p class="aw-name">タルタリヤ<\/p>/);
  ['stage-1', 'stage-2', 'stage-3'].forEach((st) => assert.match(a, new RegExp('/hydro/024/' + st + '\\.webp')));
  assert.match(a, /aw-done[\s\S]*解放済み[\s\S]*aw-now[\s\S]*現在地[\s\S]*aw-lock[\s\S]*未解放/);
  assert.match(a, /role="progressbar"[^>]*aria-valuenow="2"/); assert.equal((a.match(/<i class="on"><\/i>/g) || []).length, 2);
  assert.match(a, /AWAKENING<\/p><p class="aw-n">2<span>\/<\/span>3<\/p>/);
  assert.doesNotMatch(a, /aw-p|aw-catch|aw-new|一致度/, '商品も演出も渡さない時は出さない。一致度の再表示はしない');
  const b = MM.awaken(sample({ tier: 'diagnosed' }), { products: [{ kind: 'mm_analysis', name: '解析レポート', price: '税込 ¥1,000', desc: 'x', go: '解析を解放する', href: '/mypage#sc-rec=x&p=a&go=1' }, { kind: 'mm_complete', main: true, name: '完全解析レポート', price: '税込 ¥3,000', go: '完全解析を解放する', href: '/mypage#sc-rec=x&p=b&go=1' }], compare: '#/shop/insight/x', celebrate: true });
  assert.match(b, /自分の可能性を、さらに灯す。/);
  assert.match(b, /class="aw-p" href="\/mypage#sc-rec=x&amp;p=a&amp;go=1" data-mm-cta="mm_analysis"><span class="aw-ph"><b>解析レポート<\/b><em>税込 ¥1,000<\/em>/);
  assert.match(b, /class="aw-p main"[^>]*><span class="aw-ph"><b>完全解析レポート<\/b>/);
  assert.match(b, /レポートの内容・サンプルを比較する/); assert.match(b, /aw-new/); assert.match(b, /紋章が覚醒しました/);
  // CSS：外枠・個別の枠なし、未解放はモノクロにしない
  const css = read('assets/seien/mirror.css');
  assert.match(css, /\.aw-lock img \{ opacity: \.5; filter: saturate\(\.75\) brightness\(\.8\); \}/); assert.doesNotMatch(css, /grayscale/);
  assert.match(css, /margin: 0; padding: 6px 0; border-radius: 12px; background: transparent; border: 0;/);
});

test('MM-04 値の確認：不明なキャラ・元素の食い違い・範囲外は出さない。内訳の値は残す（表示しないだけ）。画面の値で段階を上げない', () => {
  assert.equal(MM.html(sample({ name: '旅人（水）' })), '');
  assert.equal(MM.html(sample({ element: '炎' })), '', 'キャラと元素が食い違う');
  assert.equal(MM.html(sample({ match: 101 })), '');
  assert.equal(MM.html(sample({ match: 85.5 })), '');
  assert.equal(MM.html(null), '');
  assert.equal(MM.awaken(null), '');
  const c = MM.clean(sample({ p: null, s: undefined, v: 140 }));
  assert.deepEqual([c.p, c.s, c.v], [null, null, null]);
  assert.deepEqual((({ p, s, v }) => [p, s, v])(MM.clean(sample())), [88, 82, 84]);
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
  // 12/22（運営者の決定）：完全解析だけは 2/3。3/3 は両方
  assert.equal(mirrorTierOf({ completeEntitlement: 'active', analysisAccess: false }), 'analyzed');
});

test('MM-06 並び（12/22）：ELEMENT TYPE → タイプ解説 → レポートの入口 → MY MIRROR → 5つの傾向（アプリ・/t/）。診断を出していない人には出さない', async () => {
  const app = read('js/seien-app.js');
  const i1 = app.indexOf(`elColor(card.element) + '">' + liveDiagMain(p, o);`), i2 = app.indexOf(`h += '<hr class="mm-sep">' + mmh;`), i2b = app.indexOf(`h += '</div>';`, i2), i3 = app.indexOf('<div class="self-card prm-card"');
  assert.ok(i1 > 0 && i1 < i2 && i2 < i2b && i2b < i3, 'アプリ：ELEMENT TYPE の枠の中に MY MIRROR（区切り線）→ 枠を閉じて傾向');
  assert.match(app, /typeLinks\(code, d\.label, reportCta\(p, o \|\| \{\}, code\)\)/);
  for (const f of ['seien.html', 'lib/seien-page.mjs']) { const s = read(f); assert.ok(s.includes('<script src="/js/sc-mirror.js"></script>') && s.includes('/assets/seien/mirror.css'), f); }
  const srv = read('lib/starconnect.mjs');
  assert.match(srv, /person\.diagnosis\.tier = tier;\n\s*const mm = mirrorOf\(rec, tier\);\n\s*if \(mm\) person\.diagnosis\.mirror = mm;/);
  const S = await import('../lib/starconnect-share.mjs');
  const params = { E: 3, O: 4, C: 2, A: 3, THINK: 5 };
  const pp = { name: '澪', blocks: [], diagnosis: { label: '殉愛者', element: '水', weapon: '弓', nation: 'フォンテーヌ', params, consented: true, tier: 'complete', mirror: sample({ tier: 'complete' }) } };
  const v = S.publicView(pp, { slug: 'sc-test', public_version: 1 });
  assert.equal(v.mirror.tier, 'complete'); assert.equal(v.diag.tier, 'complete');
  const page = S.renderPublicProfile(v, 'https://example.test');
  const a = page.indexOf('/emblems/2026-autumn/complete/'), b = page.indexOf('のタイプ解説を読む'), c = page.indexOf('タイプ別レポートを購入'), d = page.indexOf('<hr class="mm-sep"><details class="mm-d"><summary class="mm mm-s3 mm-hydro"'), e = page.indexOf('class="pm"');
  assert.ok(a > 0 && a < b && b < c && c < d && d < e, '/t/ の並び ' + [a, b, c, d, e]);
  assert.match(page, /href="\/type\/pysw\?src=sc_type_guest#report"/);
  assert.doesNotMatch(page, /aw-p|aw-catch|解析レポートを購入|この人の解析レポート/, '/t/ では個人の解析レポート・覚醒の購入を出さない');
  // 段階の値が不正 → 診断済みの証
  assert.equal(S.publicView(Object.assign({}, pp, { diagnosis: Object.assign({}, pp.diagnosis, { tier: 'gold' }) }), { slug: 'sc-test', public_version: 1 }).diag.tier, 'diagnosed');
  // 診断を出していない → MY MIRROR も出ない
  const none = S.publicView(Object.assign({}, pp, { diagnosis: null }), { slug: 'sc-test', public_version: 1 });
  assert.equal(none.mirror, null);
  assert.doesNotMatch(S.renderPublicProfile(none, 'https://example.test'), /class="mm /);
  const bad = S.publicView(Object.assign({}, pp, { diagnosis: Object.assign({}, pp.diagnosis, { mirror: sample({ name: '誰か' }) }) }), { slug: 'sc-test', public_version: 1 });
  assert.equal(bad.mirror, null);
});

test('MM-07 レポートの入口：未会員・他の会員はタイプ別レポート、本人は解析レポート（購入済みは価格なしで読む）。他の人の個人の解析は売らない', () => {
  const app = read('js/seien-app.js');
  const f = app.slice(app.indexOf('function reportCtaOf('), app.indexOf('function reportCta(p, o, code)'));
  assert.match(f, /var own = !!o\.own && !UI\.previewAs && !guest\(\) && p\.id === S\.me/);
  assert.match(f, /read \? \{ kind: kind, label: '解析レポートを読む', href: href, price: '' \} : \{ kind: kind, label: '解析レポートを購入', href: href, price: '税込 ¥1,000' \}/);
  assert.match(f, /'\/mypage#sc-rec=' \+ rid \+ '&p=a&go=1&src=sc_' \+ kind/);
  assert.match(f, /label: 'タイプ別レポートを購入', href: '\/type\/' \+ code\.toLowerCase\(\) \+ '\?src=sc_' \+ tk \+ '#report'/);
  assert.doesNotMatch(f, /この人の解析レポート/);
  // 12/22：読めるかはサーバーが渡す本人の持ち物で決める（段階 2/3 は完全解析だけでもなるので、段階からは決めない）
  assert.match(f, /read = !!\(mmOwned\(\) && mmOwned\(\)\.a\)/);
  // 覚醒の購入の案内は本人だけ
  const m = app.slice(app.indexOf('function mmSheet('), app.indexOf('function mmCheckAwaken('));
  assert.match(m, /var own = pid === S\.me && !guest\(\) && !UI\.previewAs, products = \[\]/);
  assert.match(m, /if \(own\) \{/);
  assert.match(m, /'完全解析レポート', '税込 ¥3,000'/); assert.doesNotMatch(m, /2,000円|追加 税込/, '追加 ¥2,000 は廃止済み');
  // 完全解析だけの本人：2段目が完全解析、残りが解析
  const only = MM.awaken(sample({ tier: 'analyzed' }), { onlyComplete: true }).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(only, /元素診断 解放済み 完全解析 現在地 解析 /); assert.match(only, /2 ?\/ ?3/);
  // 私の記録：&go=1 は今のボタン（購入済みなら読む・未購入なら申込）を押すだけ。source は sc_ の英小文字だけ
  const mp = read('js/starconnect-mypage.js');
  assert.match(mp, /\(&go=1\)\?\(\?:&src=\(sc_\[a-z_\]\{1,29\}\)\)\?\$\//);
  const td = read('js/type-detail.js');
  assert.match(td, /\/\^sc_\[a-z_\]\{1,29\}\$\/\.test\(v\) \? v : 'type_page'/);
});

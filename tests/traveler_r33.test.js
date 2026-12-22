'use strict';
// 第33回：旅人の記録の紋章（形＝診断の元素・色＝カードの元素・段階＝一致する時だけ）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../js/traveler-card.js');
const D = require('../js/traveler-data.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const EL = ['pyro', 'geo', 'hydro', 'dendro', 'cryo', 'anemo', 'electro'];
const typeOf = (el) => Object.keys(D.TYPES).find((k) => D.TYPES[k].element === el);

test('T33-01 素材：49 種（診断元素×カード元素）と未明の星がそろい、公開の一覧に入っている', () => {
  for (const d of EL) for (const c of EL) assert.ok(fs.existsSync(path.join(__dirname, '..', 'assets/traveler/marks', d + '-' + c + '.webp')), d + '-' + c);
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'assets/traveler/marks/plain.webp')));
  assert.ok(read('scripts/build-public.js').includes("{ dir: 'assets/traveler/marks', ext: '.webp' }"));
  assert.equal(C.markSrc('anemo-electro'), '/assets/traveler/marks/anemo-electro.webp');
});

test('T33-02 7×7×4 段階：一致する時は持っている段階、違う時は 1/4（形とタイプ名は診断のまま・色はカード）', () => {
  for (const d of EL) for (const c of EL) for (const t of [3, 5, 6]) {
    const s = C.crestState(c, { code: typeOf(d), tier: t }, D);
    assert.equal(s.markKey, d + '-' + c); assert.equal(s.shape, d); assert.equal(s.color, c);
    assert.equal(s.type.element, d); assert.equal(s.owned, t);
    assert.equal(s.tier, d === c ? t : 0); assert.equal(s.matched, d === c);
  }
});

test('T33-03 未診断：未明の星・タイプ名なし・1/4。不正な値も未診断として扱う', () => {
  for (const c of EL) {
    for (const diag of [null, undefined, { code: 'XXXX', tier: 6 }, { tier: 6 }]) {
      const s = C.crestState(c, diag, D);
      assert.equal(s.markKey, 'plain'); assert.equal(s.type, null); assert.equal(s.tier, 0); assert.equal(s.owned, 0);
    }
  }
  // 診断済みなら段階の指定が無くても最低 2/4
  assert.equal(C.crestState('anemo', { code: typeOf('anemo'), tier: 0 }, D).tier, 3);
});

test('T33-04 保存・共有の PNG は診断を受け取らない（未診断で上位素材を出さない）', () => {
  const card = read('js/traveler-card.js');
  assert.ok(card.includes("var diag = opts.diag && (opts.compare === true || opts.verified === true) ? opts.diag : null;"));
  const studio = read('js/traveler-studio.js');
  assert.ok(/C\.draw\(out\.getContext\('2d'\), es, assetsFor\(state\.theme\), \{ data: D, tier: 0, paidTheme: pt \}\)/.test(studio), '保存は段階0・診断なし');
  // 本番は準備中の案内だけで、作成の処理へ進まない。模擬のテスト購入は廃止（12/22）
  assert.ok(studio.includes("if (location.hostname === PRODUCTION_HOST) {")); assert.ok(!studio.includes('テスト購入（模擬）'));
});

test('T33-05 紋章を押すと解放の状況：未診断・診断済み・購入済み・他元素カードの 4 通りの案内', () => {
  const s = read('js/traveler-studio.js'), h = read('traveler.html');
  assert.ok(h.includes('id="crestTap"') && h.includes('id="crestSheet"'));
  for (const k of ['無料で元素診断を受ける', '購入済みのレポートを読む', '解析レポートの見本を読む', 'カラーにする', 'あなたの解放段階は']) assert.ok(s.includes(k), k);
  assert.ok(/min-width: 44px; min-height: 44px/.test(h), '押せる大きさ');
  const box = C.crestBox({ theme: 'night', accent: 'anemo', favorites: [], eti: {} }, D); assert.ok(box && box.r > 0);
  const sb = C.crestBox({ theme: 'silver', accent: 'anemo', favorites: [], eti: {} }, D); assert.ok(sb && sb.x < 800, '白銀は見出しの右');
});

test('T33-06 星縁の表紙：カードの元素と同じ元素の証だけが段階を上げる', () => {
  const app = read('js/seien-app.js');
  assert.ok(app.includes("if ((EL_BY[el] || {}).ja === x.element || x.element === el) stage = Math.max(stage, rank[x.tier] || 1);"));
});

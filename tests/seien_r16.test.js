// 第16回：元素診断（ETI）の完全解析専用エンブレム。7元素×3段階の画像の決定・既存画像の不変・邪眼は従来どおり
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const C = require('../js/seien-core.js');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const EL = { '炎': 'pyro', '水': 'hydro', '氷': 'cryo', '雷': 'electro', '風': 'anemo', '岩': 'geo', '草': 'dendro' };
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

test('R16-01 7元素×3段階＝21通り：無料は record、解析は awakened、完全解析は新しい complete', () => {
  const seen = new Set();
  for (const [ja, key] of Object.entries(EL)) {
    assert.equal(C.emblemPath('element', ja, 'diagnosed'), `/assets/emblems/2026-autumn/record/${key}.png`);
    assert.equal(C.emblemPath('element', ja, 'analyzed'), `/assets/emblems/2026-autumn/awakened/${key}.png`);
    assert.equal(C.emblemPath('element', ja, 'complete'), `/assets/emblems/2026-autumn/complete/${key}.png`);
    for (const t of C.PROOF_TIERS) { const p = C.emblemPath('element', ja, t); seen.add(p); assert.ok(fs.existsSync(path.join(ROOT, p.slice(1))), p); }
  }
  assert.equal(seen.size, 21);
});

test('R16-02 無料・解析の画像は変更前と同じファイル（ハッシュ一致）。完全解析は別の画像', () => {
  let base = 'HEAD';
  try { execFileSync('git', ['cat-file', '-e', 'd218fe7'], { cwd: ROOT, stdio: 'ignore' }); base = 'd218fe7'; } catch (e) { /* 浅い取得では HEAD と比べる */ }
  for (const key of Object.values(EL)) {
    for (const st of ['record', 'awakened']) {
      const f = `assets/emblems/2026-autumn/${st}/${key}.png`;
      if (st === 'awakened' && (key === 'geo' || key === 'dendro')) continue; // 第17回で差し替え（R17-01）
      let old;
      try { old = execFileSync('git', ['show', `${base}:${f}`], { cwd: ROOT, maxBuffer: 1 << 26 }); } catch (e) { continue; }
      assert.equal(sha(fs.readFileSync(path.join(ROOT, f))), sha(old), f);
    }
    const cp = fs.readFileSync(path.join(ROOT, `assets/emblems/2026-autumn/complete/${key}.png`));
    assert.notEqual(sha(cp), sha(fs.readFileSync(path.join(ROOT, `assets/emblems/2026-autumn/awakened/${key}.png`))), key);
    assert.ok(fs.existsSync(path.join(ROOT, `assets/emblems/2026-autumn/complete-src/${key}.png`)), '原寸の保管 ' + key);
  }
});

test('R16-03 邪眼診断（DTI）は従来の2段階のまま。完全解析でも awakened', () => {
  for (const [ja, key] of Object.entries(EL)) {
    assert.equal(C.emblemPath('jagan', ja, 'diagnosed'), `/assets/emblems/jagan/record/${key}.png`);
    assert.equal(C.emblemPath('jagan', ja, 'analyzed'), `/assets/emblems/jagan/awakened/${key}.png`);
    assert.equal(C.emblemPath('jagan', ja, 'complete'), `/assets/emblems/jagan/complete/${key}.png`); // 第17回
  }
});

test('R16-04 段階は購入状態だけで決まる。旧来の真偽値の呼び出しと不明な元素の扱いは従来どおり', () => {
  assert.equal(C.proofTier({ insight: true, complete: true }), 'complete');
  assert.equal(C.proofTier({ insight: true }), 'analyzed');
  assert.equal(C.proofTier({ complete: true }), 'diagnosed', '解析なしの完全解析で昇格させない');
  assert.equal(C.emblemPath('element', '氷', true), '/assets/emblems/2026-autumn/awakened/cryo.png');
  assert.equal(C.emblemPath('element', '氷', false), '/assets/emblems/2026-autumn/record/cryo.png');
  assert.equal(C.emblemPath('element', '？', 'complete'), '/assets/emblems/2026-autumn/complete/anemo.png');
  assert.equal(C.emblemPath('element', '氷', 'bogus'), '/assets/emblems/2026-autumn/record/cryo.png');
});

test('R16-05 星縁の画面：画像の決定は共通の関数だけ。段階の比較は列ごとの段階の画像で、持っていない段階は「未解放」', () => {
  const app = read('js/seien-app.js');
  assert.match(app, /function emblemSrc\(kind, element, tier\) \{ return asset\(C\.emblemPath\(kind, element, tier\)\); \}/);
  assert.doesNotMatch(app, /\/assets\/emblems\//, '画面にパスを直書きしない');
  assert.match(app, /emblemSrc\(pf\.kind, pf\.element, pf\.tier\)/);
  assert.match(app, /emblemSrc\(r\.kind, r\.element, C\.proofTier\(r\)\)/);
  const lad = app.slice(app.indexOf('function tierLadder'), app.indexOf('function proofSheet'));
  assert.match(lad, /var x = \{ kind: pf\.kind, element: pf\.element, tier: t \}/);
  assert.match(lad, /未解放/);
});

test('R16-06 元素診断のマイページ：完全解析（両方購入済み）だけ complete。邪眼は従来どおり', () => {
  const h = read('mypage.html');
  for (const [ja, key] of Object.entries(EL)) assert.ok(h.includes(`"${ja}":"assets/emblems/2026-autumn/complete/${key}.png"`), ja);
  assert.match(h, /const state = mpIsComplete\(record\) && season\.complete \? 'complete' : mpAwake\(record\) \? 'awakened' : 'record';/);
  assert.match(h, /assets\/emblems\/jagan\/\$\{st\}\//); // 第17回：邪眼も3段階（R17-03）
});

test('R16-07 配信とオフライン版：complete は配信し、原寸の保管は配信しない。オフライン版も同じ関数で解決', () => {
  const B = read('scripts/build-public.js');
  assert.match(B, /dir: 'assets\/emblems\/2026-autumn\/complete', ext: '\.png'/);
  assert.doesNotMatch(B, /dir: 'assets\/emblems\/2026-autumn\/complete-src'/);
  const sa = read('scripts/build-seien-standalone.mjs');
  assert.match(sa, /SeienCore\.emblemPath\(r\.kind, r\.element, t\)/);
  assert.match(sa, /throw new Error\('画像がありません: '/);
});

test('R16-08 見た目：ETI の完全解析だけ重ねる光を控えめにし、常時の明滅をやめる。邪眼の完全解析の見た目は変えない', () => {
  const css = read('assets/seien/seien.css');
  assert.match(css, /\.proof\.t-complete \.pr-facet \{ display: none; \}/);
  assert.match(css, /\.proof\.t-complete \.pr-glow \{[^}]*animation: none;/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.proof-sheet \.proof\.t-complete\.xl img \{ animation: none; \}/);
  assert.match(css, /\.proof\.t-complete \.pr-glow \{ background: radial-gradient\(closest-side, color-mix\(in srgb, var\(--c\) 46%/, '従来の規則（邪眼に効く）は残す');
});

test('R16-09 マイページの画像の決定を実際に動かす：無料・解析・完全解析・完全解析だけ（解析なし）・邪眼', () => {
  const vm = require('vm');
  const h = read('mypage.html');
  const src = h.slice(h.indexOf('const MP_EMBLEM_SEASONS'), h.indexOf('function mpEmblemHtml'));
  const box = vm.createContext({ mpAwake: (r) => !!(r && (r.purchased || r.cOwn)), mpIsComplete: (r) => !!(r && r.purchased === true && r.cOwn), mpEsc: String, mpNum: Number, caServerOf: () => ({}) });
  vm.runInContext(src + '\nthis.f = mpEmblemSrc;', box);
  const at = (o) => box.f(Object.assign({ el: '氷', date: '2026-10-18T00:00:00+09:00' }, o));
  assert.equal(at({}), 'assets/emblems/2026-autumn/record/cryo.png');
  assert.equal(at({ purchased: true }), 'assets/emblems/2026-autumn/awakened/cryo.png');
  assert.equal(at({ purchased: true, cOwn: true }), 'assets/emblems/2026-autumn/complete/cryo.png');
  assert.equal(at({ cOwn: true }), 'assets/emblems/2026-autumn/awakened/cryo.png', '解析なしの完全解析は従来どおり解析の章');
  assert.equal(at({ kind: 'jagan', purchased: true, cOwn: true, entKnown: true }), 'assets/emblems/jagan/complete/cryo.png'); // 第17回
  assert.equal(at({ kind: 'jagan', purchased: true, entKnown: true }), 'assets/emblems/jagan/awakened/cryo.png');
  assert.equal(at({ el: '？' }), '');
});

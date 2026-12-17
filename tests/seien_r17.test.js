// 第17回：元素診断の解析（岩・草）の差し替えと、邪眼診断の完全解析専用エンブレム
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const C = require('../js/seien-core.js');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const EL = { '炎': 'pyro', '水': 'hydro', '氷': 'cryo', '雷': 'electro', '風': 'anemo', '岩': 'geo', '草': 'dendro' };
const old = (f) => { try { return execFileSync('git', ['show', `7363ec1:${f}`], { cwd: ROOT, maxBuffer: 1 << 26 }); } catch (e) { return null; } };
const png = (b) => ({ ok: b.subarray(1, 4).toString() === 'PNG', w: b.readUInt32BE(16), h: b.readUInt32BE(20) });

test('R17-01 元素診断の解析：岩・草だけ新しい画像（原寸を保管）。他の5元素と無料・完全解析は変えない', () => {
  for (const key of Object.values(EL)) {
    const f = `assets/emblems/2026-autumn/awakened/${key}.png`;
    const prev = old(f); if (!prev) continue;
    const now = fs.readFileSync(path.join(ROOT, f));
    if (key === 'geo' || key === 'dendro') {
      assert.notEqual(sha(now), sha(prev), f);
      const p = png(now); assert.ok(p.ok); assert.equal(p.w, p.h);
      assert.ok(fs.existsSync(path.join(ROOT, `assets/emblems/2026-autumn/awakened-src/${key}.png`)));
    } else assert.equal(sha(now), sha(prev), f);
    for (const st of ['record', 'complete']) {
      const g = `assets/emblems/2026-autumn/${st}/${key}.png`; const o = old(g);
      if (o) assert.equal(sha(fs.readFileSync(path.join(ROOT, g))), sha(o), g);
    }
  }
});

test('R17-02 邪眼の完全解析：7元素の専用画像（360px の PNG）。覚醒・覚醒前とは別の画像で、覚醒前・覚醒は変えない', () => {
  for (const [ja, key] of Object.entries(EL)) {
    assert.equal(C.emblemPath('jagan', ja, 'complete'), `/assets/emblems/jagan/complete/${key}.png`);
    assert.equal(C.emblemPath('jagan', ja, 'analyzed'), `/assets/emblems/jagan/awakened/${key}.png`);
    const b = fs.readFileSync(path.join(ROOT, `assets/emblems/jagan/complete/${key}.png`));
    const p = png(b); assert.ok(p.ok); assert.equal(p.w, 360); assert.equal(p.h, 360); assert.ok(b.length < 400 * 1024);
    for (const st of ['record', 'awakened']) {
      const f = `assets/emblems/jagan/${st}/${key}.png`;
      assert.notEqual(sha(b), sha(fs.readFileSync(path.join(ROOT, f))), f);
      const o = old(f); if (o) assert.equal(sha(fs.readFileSync(path.join(ROOT, f))), sha(o), f);
    }
    assert.ok(fs.existsSync(path.join(ROOT, `assets/emblems/jagan/complete-src/${key}.png`)));
  }
});

test('R17-03 配信・DIPPER の表紙・マイページが邪眼の完全解析の章を使う。原寸フォルダは配信しない', () => {
  const b = read('scripts/build-public.js');
  assert.match(b, /\{ dir: 'assets\/emblems\/jagan\/complete', ext: '\.png' \}/);
  assert.doesNotMatch(b, /dir: '[^']*-src'/);
  const v = read('jagan/complete/view.mjs');
  assert.match(v, /dp-cover-emblem"><img src="\/assets\/emblems\/jagan\/complete\//);
  assert.doesNotMatch(v, /dp-cover-emblem"><img src="\/assets\/emblems\/jagan\/awakened\//);
  assert.match(read('mypage.html'), /record\.entKnown && mpIsComplete\(record\) \? 'complete'/);
});

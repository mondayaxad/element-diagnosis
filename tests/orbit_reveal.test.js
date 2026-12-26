// 結果を開く演出（js/orbit-reveal.js）：どう終わっても結果は1回だけ。画像の失敗・遅れ・連打・戻る・離脱・狭い画面。
'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const { startSite, hasBrowser } = require('./support/eti_site.js'); const T = require('../js/orbit-characters.js');
const opt = { skip: !hasBrowser && 'ブラウザが無い' };
let S = null;
test.before(async () => { if (hasBrowser) S = await startSite(); });
test.after(async () => { if (S) await S.close(); });
const page = async (o = {}) => {
  const p = await S.open(o.url || '/', { reducedMotion: 'no-preference', ...o });
  await p.waitForFunction(() => window.EdOrbitReveal && window.DiagnosisOrbit);
  return p;
};
const start = (p, mode, key) => p.evaluate(([m, k]) => { window.__end = []; const t = performance.now(); return window.EdOrbitReveal.play(m, k, () => window.__end.push(performance.now() - t)); }, [mode, key]);
const ended = (p, ms = 7000) => p.waitForFunction(() => window.__end.length, null, { timeout: ms }).then(() => p.evaluate(() => window.__end));

test('3.9秒で1回だけ終わる。名前・1行・印だけを出し、邪眼では位相だけ（見出し・説明・元素名・高め低め・数値なし）', opt, async () => {
  await Promise.all([['eti', 'オロルン', 'ELEMENT / ETI|最も近いキャラクター|オロルン|雷'], ['dti', 'pierro', 'DELUSION / DTI|あなたのファトゥス|ピエロ|固執|敵意'], ['dti', 'capitano', 'DELUSION / DTI|あなたのファトゥス|カピターノ|固執']].map(async ([m, k, want]) => {
    const p = await page();
    assert.equal(await start(p, m, k), true); assert.equal(await start(p, m, k).catch(() => null), false, '重ねて始めない');
    await p.waitForFunction((n) => document.querySelector('.ob-name')?.textContent === n && document.querySelectorAll('.ob-chip').length, T[m][k] ? T[m][k].name : k);
    assert.equal((await p.locator('.ob-in').innerText()).split('\n').map((x) => x.trim()).filter(Boolean).join('|'), want);
    const e = await ended(p); await p.waitForTimeout(300);
    assert.equal((await p.evaluate(() => window.__end)).length, 1); assert.ok(e[0] > 3000 && e[0] < 6400, String(e[0]));
    assert.equal(await p.locator('.ob').count(), 0); assert.equal(await p.evaluate(() => document.documentElement.classList.contains('ob-lock')), false);
    await p.context().close();
  }));
});

test('スキップ・連打・Esc・戻る・タブを離れる：すぐ1回だけ終わる。始まってすぐの連打では飛ばさない', opt, async () => {
  const p = await page();
  const acts = { skip: () => p.locator('.ob-skip').click({ clickCount: 3 }), Escape: () => p.keyboard.press('Escape'), Enter: () => p.keyboard.press('Enter'), hidden: () => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))), pop: () => p.evaluate(() => dispatchEvent(new PopStateEvent('popstate'))) };
  for (const [n, f] of Object.entries(acts)) {
    assert.equal(await start(p, 'eti', 'ナヒーダ'), true, n); await p.evaluate(() => { const b = document.querySelector('.ob'); b.click(); b.click(); });
    assert.equal(await p.locator('.ob').count(), 1, '直後の連打では飛ばさない');
    await p.waitForTimeout(500); await f(); await ended(p, 1000); await p.waitForTimeout(80);
    assert.equal((await p.evaluate(() => window.__end)).length, 1, n); assert.equal(await p.locator('.ob').count(), 0, n); assert.equal(new URL(p.url()).pathname, '/', '連打が下のページに届かない'); await p.waitForTimeout(400);
  }
  assert.deepEqual(p.__errors, []); await p.context().close();
});

test('画像が取れない・届かない：結果へ進む（読み込みは2秒まで）。表にない人物・動きを減らす設定では重ねない', opt, async () => {
  const bad = await page(); await bad.route('**/assets/orbit/motifs/**', (r) => r.fulfill({ status: 404, body: '' }));
  await start(bad, 'eti', 'ジン'); assert.ok((await ended(bad))[0] < 1500);
  const slow = await page(); await slow.route('**/assets/orbit/motifs/**', () => {});
  await start(slow, 'eti', 'ジン'); const t = (await ended(slow))[0]; assert.ok(t > 1500 && t < 3500, String(t));
  assert.equal(await start(slow, 'eti', 'だれか'), false); assert.equal(await start(slow, 'dti', '__proto__'), false);
  const calm = await page({ reducedMotion: 'reduce' }); assert.equal(await start(calm, 'eti', 'ジン'), false);
  for (const p of [bad, slow, calm]) await p.context().close();
});

test('320・390・430・1280px・横向き：円・名前・印・スキップが画面に収まり、重ならない', opt, async () => {
  await Promise.all([[320, 568], [390, 844], [430, 932], [1280, 800], [844, 390]].map(async ([w, h]) => {
    const p = await page({ width: w }); await p.setViewportSize({ width: w, height: h });
    for (const [m, k] of [['eti', 'ヴォジャニーツァ'], ['dti', 'pantalone']]) {
      await start(p, m, k); await p.waitForFunction(() => document.querySelectorAll('.ob-chip').length && document.querySelector('.ob-name').textContent !== 'あなたに響く星座');
      const r = await p.evaluate(() => ['.ob-brand', '.ob-scene', '.ob-state', '.ob-name', '.ob-lights', '.ob-skip'].map((s) => { const b = document.querySelector(s).getBoundingClientRect(); return [s, b.top, b.bottom, b.left, b.right, b.width]; }));
      r.forEach(([s, t, b, l, x], i) => { assert.ok(t >= -0.5 && b <= h + 0.5 && l >= -0.5 && x <= w + 0.5, `${w}×${h} ${m} ${s} ${t} ${b} ${l} ${x}`); if (i) assert.ok(t >= r[i - 1][2] - 1, `${w} ${s} が重なる`); });
      assert.ok(r[1][5] >= Math.min(120, h - 270)); await p.keyboard.press('Escape');
    }
    await p.context().close();
  }));
});

// TOPのエンブレム（元素診断・邪眼診断）：採用素材・対になる大きさ・見出しとの並び・はみ出しと重なり
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path');
const { startSite, hasBrowser } = require('./support/eti_site.js');
let S = null; test.before(async () => { S = await startSite(); }); test.after(async () => { if (S) await S.close(); });
const rule = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').split('\n').filter((l) => /^(@media[^{]*\{)?\.hero-emblem\{/.test(l)).join('\n');

test('両ページの大きさ・中央揃えの規則は同じ。画像は素材のまま（切り抜き・フィルター・枠なし）', () => {
  const a = rule('assets/eti/eti.css'); assert.ok(a.includes('object-fit:contain'));
  assert.equal(a, rule('jagan/jagan-dti.css')); assert.ok(!/filter|border|background|shadow|animation/.test(a));
});

for (const width of [320, 390, 430, 1280]) test(`幅${width}：英字→エンブレム→大見出しの順。読み込み済み・同じ大きさ・被りとはみ出しなし`, { skip: hasBrowser ? false : 'playwright がありません' }, async () => {
  const size = [];
  for (const [url, label, cta] of [['/', '.en-eti', '[data-entry-start]'], ['/jagan/', '.jt-hero .jr-en', '#startBtn']]) {
    const p = await S.open(url, { width });
    await p.waitForFunction(() => { const i = document.querySelector('.hero-emblem'); return i && i.complete && i.naturalWidth === 887; });
    const m = await p.evaluate(([l, c]) => { const r = (q) => { const b = document.querySelector(q).getBoundingClientRect(); return { t: b.top, b: b.bottom, w: b.width, x: b.left + b.width / 2 }; }; const i = document.querySelector('.hero-emblem');
      return { n: document.querySelectorAll('.hero-emblem').length, alt: i.getAttribute('alt'), pe: getComputedStyle(i).pointerEvents, e: r('.hero-emblem'), l: r(l), h: r('h1'), c: r(c), over: document.documentElement.scrollWidth - innerWidth, old: document.querySelectorAll('.jt-orb,.jt-pupil').length, vw: innerWidth }; }, [label, cta]);
    assert.deepEqual([m.n, m.alt, m.pe, m.old, m.over <= 0], [1, '', 'none', 0, true]);
    // 素材の上下には約9%以上の透明な余白がある。図柄そのものは文字に重ならない
    assert.ok(m.e.t + m.e.w * 0.09 >= m.l.b && m.e.b - m.e.w * 0.11 <= m.h.t, JSON.stringify(m));
    assert.ok(Math.abs(m.e.x - m.vw / 2) < m.e.w * 0.03);
    assert.ok(m.c.b < 640, `開始ボタンが最初の画面に入る ${m.c.b}`);
    size.push(m.e.w); await p.context().close();
  }
  assert.ok(Math.abs(size[0] - size[1]) < 0.1, String(size)); assert.ok(width < 768 ? size[0] >= 180 && size[0] <= 216 : size[0] >= 220 && size[0] <= 260);
});

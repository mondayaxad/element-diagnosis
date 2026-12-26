// 改修 v4（文字の色・強調・見出し・凡例・二つの不具合）の試験。 node tests/v4.js [night|silver] [幅]
const { chromium } = require('playwright'); const th = process.argv[2] || 'night', W = +(process.argv[3] || 390); let bad = 0, n = 0; const ok = (t, v, x) => { n++; if (!v) bad++; console.log((v ? '合 ' : '不 ') + t + (v ? '' : '　' + JSON.stringify(x))); };
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: W, height: 844 } })).newPage(), err = []; p.on('pageerror', (e) => err.push(e.message));
  await p.goto(process.env.RRN_URL || 'http://127.0.0.1:4917/'); await p.waitForSelector('h1'); await p.evaluate((t) => { RRN.clear(); RRN.seed('owned', Object.keys(RRN.PRODUCTS)); RRN.set('theme', t); }, th);
  const go = async (h) => { await p.evaluate((h) => RRN.go(h), h); await p.waitForFunction((h) => location.hash === h && document.querySelector('#main h1,#main h2'), h); await p.waitForTimeout(60); };
  const col = (s, i = 0) => p.evaluate(([s, i]) => { const e = document.querySelectorAll('#main ' + s)[i]; return e ? getComputedStyle(e).color : null; }, [s, i]);
  // 1・8：全81頁。頁の色があり、左の線・題・説明・注記の明るさが分かれ、行末の調整が残っていない
  const T = await p.evaluate(() => Object.fromEntries(Object.entries(RRN.D.toc).map(([k, v]) => [k, v.map((x) => [x.id, x.tone])]))); const miss = [], tone = [], pretty = [], long = []; let em = 0, pages = 0;
  for (const [k, v] of Object.entries(T)) for (const [id, t] of v) { await go(`#/read/${k}/${id}/${k[0] === 'e' ? 'r1' : 'd1'}`); pages++;
    const r = await p.evaluate(() => { const w = document.querySelector('.tone'), m = document.querySelector('#main'); m.querySelectorAll('details').forEach((d) => { d.open = true; }); m.querySelectorAll('[role=tabpanel][hidden]').forEach((d) => { d.hidden = false; }); const h = m.querySelector('.body h2'), cs = (e) => getComputedStyle(e), root = cs(w), ps = [...m.querySelectorAll('.body p')];
      return { c: w && w.className, t: root.getPropertyValue('--t').trim(), h: !h || cs(h).borderLeftWidth === '4px', pretty: [...m.querySelectorAll('p,dd,li')].filter((e) => cs(e).textWrap === 'pretty' || cs(e).textWrapStyle === 'pretty').length, em: ps.filter((e) => e.querySelector('b')).length, over: document.documentElement.scrollWidth - innerWidth,
        plain: [...m.querySelectorAll('.body>p,.fold>div>p,[role=tabpanel]>p')].filter((e) => !e.className && e.textContent.replace(/\s/g, '').length >= 45 && !e.querySelector('b,.axn,em,a')).map((e) => e.textContent.slice(0, 24)) }; });
    if (r.c !== 'tone to-' + t || !r.t || !r.h) tone.push(id + r.c); if (r.pretty) pretty.push(id); if (r.over > 0) long.push(k + id); em += r.em; if (r.plain.length) miss.push(k + id + ' ' + r.plain[0]); }
  const N = `${th} ${W}px `; ok(N + pages + '頁すべてに頁の色と、見出しの左の線がある', pages === 81 && !tone.length, tone); ok(N + '行を途中で折り返す指定が残っていない', !pretty.length, pretty); ok(N + '色を付けたあとも横のはみ出しなし', !long.length, long); /* v5 で「太字は一節に一か所」に改めた。節ごとの数は tests/data-v5.mjs で数える */ console.log('   強調のある段落', em);
  await go('#/read/eti-complete/p04/r1'); const L = [await col('.lead'), await col('.body>p:not([class])'), await col('.fine,#main .ev')]; ok(N + '結論・説明・注記の明るさが三段階', new Set(L).size === 3, L);
  // 2：四領域
  await go('#/read/dti-complete/p18/d1'); const A = await p.evaluate(() => [...document.querySelectorAll('.body>h3')].map((e) => getComputedStyle(e).color)); ok(N + '四領域の見出しが四つの色', A.length === 4 && new Set(A).size === 4, A);
  await go('#/read/dti-complete/p17/d1'); const R = await p.evaluate(() => [...document.querySelectorAll('.reg td span')].map((e) => getComputedStyle(e).color)); ok(N + '四領域の表も同じ四色で、名前がある', JSON.stringify(R) === JSON.stringify(A), { R, A });
  // 3：特性名
  await go('#/read/dti-standard/c1/d1'); const X = await p.evaluate(() => [...document.querySelectorAll('.axn')].map((e) => e.textContent)); ok(N + '本文の「依存70点」「不安69点」に特性の色', X.includes('依存70点') && X.includes('不安69点'), X);
  const plain = await p.evaluate(() => (RRN.seen = {}) && RRN.rich('返事がなくて不安になる。安全な場所で刺激を探す。')); ok(N + '普通の言葉としての「不安」「安全」「刺激」には色を付けない', !/axn/.test(plain), plain);
  ok(N + '記号や命令文字は無害化されたまま', await p.evaluate(() => { const h = (RRN.seen = {}, RRN.rich('<img src=x onerror=1>不安69点<b>')); return !/<img|<b>/.test(h) && /axn/.test(h); }), 0);
  // 6・7：目次
  await go('#/read/eti-complete/p13/r1'); await p.click('[data-act=toc]'); const C = await p.evaluate(() => [...document.querySelectorAll('.tsh li[class^=to-] i')].map((e) => getComputedStyle(e).color)); ok(N + '目次の46頁に番号の色があり、三系統以上に分かれる', C.length === 46 && new Set(C).size >= 4, [C.length, new Set(C).size]); await p.keyboard.press('Escape');
  const H = await p.evaluate(() => ['h1', '.body h2', '.kv dt'].map((s) => { const c = getComputedStyle(document.querySelector('#main ' + s)); return parseFloat(c.fontSize); })); ok(N + '題 ＞ 見出し ＞ 項目名 の順に小さくなる', H[0] > H[1] && H[1] > H[2], H);
  // 9：三つの比べ方
  await go('#/read/eti-complete/p36/r1'); const M = await p.evaluate(() => [...document.querySelectorAll('.mx thead th')].slice(1, 4).map((e) => getComputedStyle(e).color)); ok(N + '現在・バランス・目標が三つの色', new Set(M).size === 3, M);
  // 10：凡例
  for (const [h, c] of [['eti-standard/c1/r1', 3], ['dti-standard/c1/d1', 3], ['eti-complete/p02/r1', 3], ['dti-complete/p02/d1', 4]]) { await go('#/read/' + h); const body = await p.locator('#main .lgd:visible').count(); await p.click('[data-act=howto]'); const g = await p.evaluate(() => [...document.querySelectorAll('.hw li')].map((e) => getComputedStyle(e.querySelector('b')).color)); ok(N + h + ' の色の凡例は「読み方」にあり、本文の冒頭には置かない', !body && g.length >= c && new Set(g.slice(0, c)).size === c, [body, g]); await p.keyboard.press('Escape'); await p.waitForTimeout(80); }
  // 11：点の区分
  await go('#/read/eti-standard/c1/r1'); const B = await p.evaluate(() => [...document.querySelectorAll('.axes li')].map((l) => { const v = parseInt(l.querySelector('.av').textContent), b = l.querySelector('.bnl'); return b && b.textContent === (v >= 60 ? 'はっきり' : v <= 40 ? '控えめ' : '中間') && b.classList.contains(v >= 60 ? 'b-hi' : v <= 40 ? 'b-lo' : 'b-mid'); })); ok(N + '点の区分の言葉と色が点と一致', B.length > 3 && B.every(Boolean), B);
  // 12・13・P35
  await go('#/read/eti-complete/p32/r1'); const S = await p.evaluate(() => [...document.querySelectorAll('.steps li')].map((l) => [...l.children].map((c) => c.tagName + (/^例：/.test(c.textContent) ? '例' : '')).join())); ok(N + 'P32は見出し・説明・例の順', S.length === 4 && S.every((x) => x === 'B,P,SMALL例'), S);
  await go('#/read/eti-complete/p02/r1'); const Q = await p.evaluate(() => ({ t: document.querySelectorAll('#main table').length, r: [...document.querySelectorAll('.trow li')].map((l) => [l.querySelector('b').textContent, l.querySelector('strong').textContent, l.querySelector('strong').getClientRects().length]) })); ok(N + 'P02は表をやめ、六つの点が一行で読める', !Q.t && Q.r.length === 6 && Q.r.every((x) => x[2] === 1) && Q.r[0].slice(0, 2).join() === '水,79点' && Q.r[5].slice(0, 2).join() === 'シャルロット,74%', Q);
  await go('#/read/eti-complete/p35/r1'); ok(N + 'P35の場面名と文が分かれている', await p.evaluate(() => { const t = document.querySelector('#main').textContent; return !/会議方向|制作目標を/.test(t) && [...document.querySelectorAll('.li li>b')].map((e) => e.textContent).join() === '会議,支援,制作,引き継ぎ'; }), 0);
  ok(N + '画面のエラーなし', !err.length, err.slice(0, 2)); console.log(`${n - bad}/${n} 合格`); await b.close(); process.exitCode = bad ? 1 : 0;
})().catch((e) => { console.log('不 中断', e.message.slice(0, 300)); process.exit(1); });

// 星縁の主な画面とシートを、9配色・各幅で開き、文字の明るさの差（4.5:1）・はみ出し・押せる大きさを測る。
//   使い方：SCENARIO=starconnect-theme-sweep-scenario.mjs [THEMES=silver] [W=320] node scripts/starconnect-connect-shot.mjs <出力先>
import C from '../js/seien-core.js';
export const measure = () => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true }), memo = {};
  const px = (c) => { if (memo[c]) return memo[c].slice(); cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return (memo[c] = [d[0], d[1], d[2], d[3] / 255]).slice(); };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const L = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const root = px(getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()), bad = [], out = [], small = [], W = document.documentElement.clientWidth;
  const scope = document.querySelector('#sheet') || document.getElementById('root') || document.body;
  // 地が画像の所は測らない（写真・証の絵の上の文字は目で確かめる）
  const bgOf = (e) => { const s = []; for (let n = e; n && n !== document.documentElement; n = n.parentElement) { const st = getComputedStyle(n); if (/url\(/.test(st.backgroundImage)) return null; let c = px(st.backgroundColor); const g = /gradient/.test(st.backgroundImage) && st.backgroundImage.match(/(?:color\(srgb [^)]*\)|rgba?\([^)]*\))/g); if (g) s.push(px(g[g.length - 1])); if (c[3]) s.push(c); if (c[3] === 1) break; } return s.reduceRight((b, c) => over(c, b), root); };
  const w = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const e = w.currentNode.parentElement, t = w.currentNode.data.trim(); if (!t || !(e.offsetParent || e.ownerSVGElement) || e.closest('[aria-hidden="true"],:disabled,style,script,.sr')) continue;
    const st = getComputedStyle(e), r = e.getBoundingClientRect(); if (r.width < 2 || st.visibility === 'hidden') continue;
    let op = 1; for (let n = e; n; n = n.parentElement) op *= +getComputedStyle(n).opacity;
    const bg = bgOf(e); if (!bg) continue; const f = px(e.ownerSVGElement ? st.fill : st.webkitTextFillColor || st.color); f[3] *= op; const a = L(over(f, bg)), b = L(bg), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (k < 4.5) bad.push(`${k.toFixed(2)} ${e.className.baseVal === undefined ? e.className || e.tagName : 'svg'}<${(e.parentElement.className || '') + ''}「${t.slice(0, 14)}」`);
  }
  if (document.documentElement.scrollWidth > W + 1) out.push('PAGE ' + document.documentElement.scrollWidth);
  scope.querySelectorAll('button,a,input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]),select').forEach((e) => { const r = e.getBoundingClientRect(); if (!e.offsetParent || !r.width) return; if (r.height < 43.5) small.push(`${Math.round(r.height)} ${e.className || e.tagName}「${(e.innerText || '').trim().slice(0, 10)}」`); if ((r.right > W + 1 || r.left < -1) && getComputedStyle(e).position !== 'absolute' && ![...function* (n) { while ((n = n.parentElement)) yield n; }(e)].some((n) => /auto|scroll/.test(getComputedStyle(n).overflowX))) out.push(`${e.className}「${(e.innerText || '').trim().slice(0, 10)}」`); });
  return { bad: [...new Set(bad)], out: [...new Set(out)], small: [...new Set(small)] };
};
export default async function ({ member, star, heart, open, info, ID, row, as, base }) {
  const mk = async (t, name, body, o) => { await member(t, name, {}, o); Object.assign(row(t).body, { ptagsShow: true, setupDone: true }, body); };
  const full = { headline: 'テイワットの景色を撮って歩くのが好きです。', about: '週末の夜に遊んでいます。', oshi: ['放浪者', '鍾離'], play: ['ゲーム内撮影', '世界探索'], likes: ['読書'], hours: '21:00〜23:59', server: 'アジア', ar: '60', worldLevel: '9', since: '2021年から', platform: 'PC', vc: 'VC 可', age: '18+', gender: 'f', mbti: 'INFP', ptags: ['少人数が好き', '聞き上手', 'マイペース', '誠実第一', 'まずはリプから', '読書'], welcome: { multi: 'ok', dm: 'reply', vc: 'later' } };
  await mk('me', 'わたし', full, { x: 'demo_me2', vis: 'members' }); await mk('mio', '澪', full, { x: 'mio_aster', vis: 'members', element: '風', weapon: '弓', k: 3 });
  await star('mio', 'me'); await heart('mio', 'me'); await star('me', 'mio');
  const P = (process.env.PART || 'edit,page,cx').split(',');
  const T = (process.env.THEMES || Object.keys(C.PALETTES).join(',')).split(','), W = +(process.env.W || 390); info.r = {};
  const one = async (t) => {
    const g = await open(W, 844, +(process.env.SCALE || 1)), p = g.page; await p.addInitScript((k) => { if (location.hostname === 'localhost') localStorage.setItem(k, JSON.stringify({ v: 1, uid: 'u-1', at: Date.now(), recs: [{ id: 'sess-1', kind: 'element', t: Date.now(), label: '深識者', el: 'hydro', weapon: '法器' }] })); }, 'sc_records_v1'); const R = info.r[t] = {};
    const see = async (n, full = false) => { await p.waitForTimeout(260); const m = await p.evaluate(measure); if (m.bad.length || m.out.length || m.small.length) R[n] = m; await g.shot(`${t}-${W}-${n}`, full); };
    const go = async (h) => { await p.goto(base + '/seien.html?r=' + Math.random() + h, { waitUntil: 'load' }); await p.waitForSelector('nav.tabbar, .pf, .page', { timeout: 12000 }); await p.waitForTimeout(500); };
    if (P.includes('edit')) { await go('#/me'); await see('me', true);
    const acts = await p.evaluate(() => [...new Set([...document.querySelectorAll('.sec-ed, .icon-btn[data-act], .x-act [data-act], [data-act="basic-edit"], [data-act="edit-menu"], [data-act="pf-edit"]')].filter((e) => e.offsetParent).map((e) => e.dataset.act + '|' + (e.dataset.sec || '')))]);
    for (const a of acts) { const [k, s] = a.split('|'); if (/share|copy|go$|preview|^card-edit/.test(k)) continue; await p.evaluate(([x, y]) => { const e = [...document.querySelectorAll(`[data-act="${x}"]`)].find((n) => (n.dataset.sec || '') === y && n.offsetParent); if (e) e.click(); }, [k, s]); await p.waitForTimeout(200); if (await p.locator('#sheet').count()) { await see('sheet-' + k + (s ? '-' + s : '')); await p.evaluate(() => { const b = document.querySelector('.sheet-back'); if (b) b.click(); }); await p.waitForTimeout(150); if (await p.locator('#sheet').count()) await go('#/me'); } else if (!/#\/me/.test(p.url())) await go('#/me'); }
    R.acts = acts.length; }
    if (P.includes('page')) {
    await go('#/p/' + row('mio').slug); await see('public', true);
    for (const h of ['settings', 'shop', 'pairsample']) { await go('#/' + h).catch(() => { R['x-' + h] = { bad: ['開けない ' + p.url()], out: [], small: [] }; }); await see(h, true); }
    await go('#/pair/' + row('mio').slug); await see('pairbuy', true);
    }
    if (P.includes('cx')) { await go('#/connect'); await see('intro', true); await g.tab('react'); await see('react', true); await g.tab('mates'); await see('mates', true); await g.pair('mio'); await see('pairsheet'); }
    await g.ctx.close();
  };
  // テーマは本人の行に持つので、色を変えてから開く（本人・相手とも同じ色）
  for (const t of T) { for (const k of ['me', 'mio']) { row(k).body.design = { ...(row(k).body.design || {}), theme: t.split('-')[0] }; row(k).body.cardElement = t.split('-')[1] || 'anemo'; } as('me'); await one(t); }
}

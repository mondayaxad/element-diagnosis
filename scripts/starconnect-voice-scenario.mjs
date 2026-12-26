// ひと目ラベル・紹介文・カードの「⋯」・ログイン画面（人物はすべて架空）。使い方は starconnect-connect-shot.mjs と同じ。THEMES=配色
export default async function ({ member, star, heart, open, info, row, as, db, base }) {
  for (const r of db.T.sc_profiles) r.listed = false;
  await member('me', 'わたし', { headline: '気軽に一緒に旅を。' }, { element: '水', weapon: '法器', listed: false, vis: 'members' });
  const P = [['a', '葵', '風', '弓'], ['b', '凛', '氷', '法器'], ['c', '陽向', '炎', '両手剣'], ['d', '岩見', '岩', '長柄'], ['e', '若葉', '草', '片手剣'], ['f', '紫苑', '雷', '法器']];
  for (const [t, n, element, weapon] of P) { await member(t, n, { headline: 'よろしくお願いします。' }, { element, weapon, k: 3, vis: 'members', listed: t === 'a' }); row(t).body.setupDone = true; }
  await member('z', '澄', { headline: '景色を眺めるのが好きです。', likes: ['世界探索'] }, { element: '風', weapon: '法器', k: 4, vis: 'members' }); row('z').body.setupDone = true;
  row('me').body.setupDone = true; for (const [t] of P) await (t < 'd' ? star : heart)(t, 'me'); await star('me', 'a'); await star('me', 'b');
  as('me'); const W = +(process.env.W || 390), g = await open(W, 844), p = g.page; info.c = {};
  const cr = () => p.evaluate(() => {
    const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), px = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
    const bgOf = (e) => { const st = []; for (; e; e = e.parentElement) { const c = px(getComputedStyle(e).backgroundColor); if (c[3]) st.push(c); if (c[3] === 255) break; } let o = [0, 0, 0]; st.reverse().forEach((c) => { const a = c[3] / 255; o = o.map((v, i) => v * (1 - a) + c[i] * a); }); return o; };
    const lum = (c) => c.slice(0, 3).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
    const l = [...document.querySelectorAll('.vibe')], out = [];
    for (const e of l) for (const k of ['pyro', 'hydro', 'cryo', 'electro', 'anemo', 'geo', 'dendro']) { const was = e.dataset.fe; e.dataset.fe = k; const x = lum(px(getComputedStyle(e).color)), y = lum(bgOf(e)); out.push((Math.max(x, y) + .05) / (Math.min(x, y) + .05)); e.dataset.fe = was; }
    return { n: l.length, min: +Math.min(...out).toFixed(1), over: document.documentElement.scrollWidth - document.documentElement.clientWidth, t: l.map((e) => e.lastChild.textContent) };
  });
  for (const th of (process.env.THEMES || 'night').split(',')) {
    row('me').body.design = { theme: ['night', 'silver'].includes(th) ? th : 'element' }; if (!['night', 'silver'].includes(th)) row('me').body.cardElement = th;
    const r = info.c[th] = {};
    await g.go(); await g.tab('intro'); await p.waitForSelector('.cx-card .vibe'); r.intro = await cr(); await g.shot(`intro-${th}-${W}`, false);
    await g.tab('react'); await p.waitForSelector('.cx-row .vibe'); r.react = await cr(); await g.shot(`react-${th}-${W}`, false);
    await g.tab('mates'); await p.waitForSelector('.cx-row.mate'); r.mates = await cr(); await g.shot(`mates-${th}-${W}`, false);
    await p.goto(`${base}/seien.html?r=${Math.random()}#/me`, { waitUntil: 'load' }); await p.waitForSelector('.pf-hero .vibe'); await p.waitForTimeout(400); r.me = await cr(); r.about = await p.innerText('.eti1-line'); await g.shot(`me-${th}-${W}`, false);
    await p.evaluate(() => { document.querySelector('.eti1-main').scrollIntoView({ block: 'start' }); scrollBy(0, -120); }); await p.waitForTimeout(300); await g.shot(`self-${th}-${W}`, false);
    if (th === 'night') { await p.evaluate(() => { document.querySelector('#pf-journey').scrollIntoView(); scrollBy(0, -70); }); await g.shot(`journey-${W}`, false); await p.click('[data-act="card-menu"]'); await p.waitForSelector('#sheet .cs-url'); await p.waitForTimeout(400); await g.shot(`menu-${W}`, false); }
  }
  // ログアウト中の私の記録：ログイン画面は今までの見た目（TOPへ戻る・元の地の色）
  await p.goto(`${base}/mypage.html`, { waitUntil: 'load' }); await p.waitForSelector('#historyGateArea'); await p.waitForTimeout(400); await g.shot('gate-' + W, false); info.gate = await p.evaluate(() => [getComputedStyle(document.body).backgroundColor, !!document.querySelector('.top-link').offsetParent, document.documentElement.classList.contains('sc-theme')]);
  await g.ctx.close();
}

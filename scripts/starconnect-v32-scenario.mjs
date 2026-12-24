// つながり v3.2 の確認（指示書の試験 01〜05・07）。人物はすべて架空。PART=x（X・行・0人の日）／pay（状態・決済前の再確認・診断から戻る）
export default async function ({ member, star, heart, open, info, ID, row, as, db, call, setHold, base, ops }) {
  const mk = async (t, name, body, o) => { await member(t, name, {}, o); Object.assign(row(t).body, { ptagsShow: true, setupDone: true }, body); };
  const likes = { oshi: ['放浪者'], play: ['ゲーム内撮影'] };
  for (const r of db.T.sc_profiles) r.listed = false;
  await mk('me', 'わたし', likes, { x: 'demo_me2', vis: 'members', listed: false });
  await mk('aoi', '葵', { ...likes, headline: '写真が好きです。' }, { x: 'demo_aoi', vis: 'members', element: '風', weapon: '弓', k: 3 });
  await mk('nox', '無印', { headline: 'X は載せていません。' }, { vis: 'members', element: '氷', weapon: '弓', k: 5, listed: false });
  await mk('bad', '不正値', {}, { vis: 'members', element: '雷', weapon: '法器', k: 7, listed: false }); row('bad').x_url = 'https://x.com/bad name!<b>';
  await mk('und', '未診断', {}, { rec: false, vis: 'members', listed: false });
  const P = process.env.PART || 'x', evs = (g, n) => g.page.evaluate((k) => (window.__SEIEN_EVENTS__ || []).filter((e) => e.name === k).map((e) => e.params), n);
  as('me');
  if (P === 'x') {
    info.x = {}; const g = await open(390, 844), p = g.page; await g.ctx.route('https://x.com/**', (r) => { info.x.url = r.request().url(); r.fulfill({ status: 200, contentType: 'text/html', body: 'x' }); });
    const x = async (k, sel, src) => {
      const l = p.locator(sel).first(), at = await l.evaluate((e) => ({ href: e.href, target: e.target, rel: e.rel, label: e.getAttribute('aria-label') }));
      const n = (await evs(g, 'x_contact_click')).length, o = ops.length, h = await p.evaluate(() => location.href + document.querySelectorAll('#sheet .sheet').length);
      const [pop] = await Promise.all([g.ctx.waitForEvent('page'), l.click()]); await pop.close(); await p.waitForTimeout(150);
      info.x[k] = { ...at, src, ops: ops.slice(o), ev: (await evs(g, 'x_contact_click')).slice(n), same: h === await p.evaluate(() => location.href + document.querySelectorAll('#sheet .sheet').length) };
    };
    const a = '#cx-' + ID.aoi + ' a.xo'; await g.go(); await x('intro', a, 'connect');
    await g.page.goto(`${base}/seien.html#/p/${row('aoi').slug}`); await p.waitForSelector('a[data-xp="profile"]'); await x('profile', 'a[data-xp="profile"]', 'p');
    await star('aoi', 'me'); await star('nox', 'me'); await heart('bad', 'me'); await heart('me', 'aoi');
    await g.go(); info.emptyIntro = ''; await g.tab('react'); await x('received', a, 'connect'); info.none = { nox: await p.locator(`#cx-${ID.nox} .xo`).count(), bad: await p.locator(`#cx-${ID.bad} .xo`).count(), nav: await p.locator(`#cx-${ID.nox} .cx-prof`).count() === 1 };
    await p.click('[data-act="cx-dir"][data-v="out"]'); await x('sent', a, 'connect'); await p.click('[data-act="cx-dir"][data-v="in"]');
    await p.click(`#cx-${ID.aoi} .cxb.star`); await p.waitForTimeout(250); if (await p.locator('#sheet [data-act="star-reply-go"]').count()) await p.click('#sheet [data-act="star-reply-go"]'); await p.waitForSelector('#sheet .mu'); await p.waitForTimeout(300);
    await x('mutual', '#sheet a.xo', 'connect'); await p.keyboard.press('Escape'); await p.waitForTimeout(300); if (await p.locator('#sheet .sheet').count()) await p.click('#sheet .px-x'); await p.waitForTimeout(200);
    info.noReply = await p.locator(`#cx-${ID.aoi} button.heart, #cx-${ID.aoi} button.star`).count();
    await g.tab('mates'); await x('mates', a, 'connect'); info.topic = await g.text('.cx-topic');
    await p.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.__c = t; return Promise.resolve(); } } }); }); await p.click('.cx-topic button'); info.copied = await p.evaluate(() => window.__c);
    await p.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('no')) } }); }); await p.click('.cx-topic button'); await p.waitForTimeout(150); info.copyFail = await p.evaluate(() => String(getSelection()));
    // 仲間が2人：最初は閉じた行、選んだ1人だけ開く
    await star('me', 'nox'); await g.go(); await g.tab('mates'); const op = () => p.locator('.cx-row.on').count(); const n0 = await p.locator('.cx-fold').count(); info.fold = []; await p.click('.cx-row:nth-child(1) .cx-fold'); info.fold.push(await op()); info.fold.push(n0); await p.click('.cx-row:nth-child(2) .cx-fold'); info.fold.push(await op()); info.foldCur = await p.locator('.cx-pairbox').count();
    row('aoi').listed = false; await g.go(); await g.tab('intro'); info.emptyIntro = await g.text('#cxPanel');
    info.leak = /demo_|葵|無印|x\.com|sc-[0-9a-f]{6}/.test(JSON.stringify(await p.evaluate(() => window.__SEIEN_EVENTS__))); await g.ctx.close();
  }
  if (P === 'pay') {
    let amount = 1000, dead = false, buys = 0; const g = await open(390, 844), p = g.page;
    await p.route('**/api/starconnect?*', async (route) => {
      const op = new URL(route.request().url()).searchParams.get('op'), b = JSON.parse(route.request().postData() || '{}');
      if (op === 'pair-quote' && amount !== 1000) { if (dead) return route.abort(); const r = await call(op, b, 'me'); r.body.amount = amount; return route.fulfill({ status: r.status, contentType: 'application/json', body: JSON.stringify(r.body) }); }
      if (op === 'pair-quote' && dead) return route.abort();
      if (op === 'pair-buy') { buys++; await new Promise((r) => setTimeout(r, 300)); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_x' }) }); }
      return route.fallback();
    });
    await star('aoi', 'me'); await star('nox', 'me'); await g.go(); await g.tab('react');
    // 前の相手の確認が遅れて届いても、今の相手の画面を上書きしない
    let go; setHold({ op: 'pair-quote', p: new Promise((r) => { go = r; }) }); await p.click(`#cx-${ID.aoi} .cx-pair`); await p.waitForTimeout(150); await p.click('#sheet .px-x'); await p.waitForTimeout(200); await p.click(`#cx-${ID.nox} .cx-pair`); await p.waitForTimeout(150); go(); setHold(null); await p.waitForTimeout(700);
    info.stale = { box: await g.text('#sheet .cx-duon'), n: await p.locator('#sheet .px-buy').count() }; await p.click('#sheet .px-x'); await p.waitForTimeout(250);
    // 確認 → 価格が変わった → 知らせてもう一度確認 → 連打
    await g.pair('aoi'); await p.click('#sheet .px-buy'); await p.waitForSelector('[data-act="pair-buy-live"]'); info.confirm = await g.text('body');
    amount = 1200; await p.click('[data-act="pair-buy-live"]'); await p.waitForTimeout(500); info.changed = await g.text('#sc-pq'); info.buysBefore = buys;
    // 計測は画面が移る直前に記録される。混雑していても見逃さないよう、押す前から記録の瞬間を console で受け取る
    info.started = null; p.on('console', (m) => { const t = m.text(); if (t.startsWith('ev:checkout_started:')) (info.started = info.started || []).push(JSON.parse(t.slice(20))); });
    await p.evaluate(() => { const ev = window.__SEIEN_EVENTS__ = window.__SEIEN_EVENTS__ || [], push = ev.push; ev.push = function (x) { if (x.name === 'checkout_started') console.log('ev:checkout_started:' + JSON.stringify(x.params)); return push.apply(this, arguments); };
      const b = document.querySelector('[data-act="pair-buy-live"]'); b.click(); b.click(); b.click(); });
    for (let k = 0; k < 100 && !info.started; k++) await p.waitForTimeout(50); await p.waitForTimeout(500); info.buys = buys;
    dead = true; await g.go('#/connect'); await p.goto(`${base}/seien.html#/pair/${row('aoi').slug}`); await p.waitForTimeout(900); info.quoteFail = await g.text('#sc-pq'); dead = false; amount = 1000;
    // 受付を止めた相手
    row('aoi').pair_visibility = 'off'; await g.go(); await g.tab('react'); info.closed = { pair: await p.locator(`#cx-${ID.aoi} .cx-pair`).count(), x: await p.locator(`#cx-${ID.aoi} .xo`).count(), prof: await p.locator(`#cx-${ID.aoi} .cx-prof`).count() }; row('aoi').pair_visibility = 'members';
    // 大きい文字（200%＝表示幅が半分）
    info.zoom = {}; for (const w of [195, 160]) { const z = await open(w, 420); await z.go(); info.zoom[w + 'intro'] = await z.over(); await z.tab('react'); info.zoom[w + 'react'] = await z.over(); await z.pair('aoi'); info.zoom[w + 'sheet'] = await z.over(); await z.ctx.close(); }
    await g.ctx.close();
    // 未診断 → 診断 → 同じ相手の確認へ戻る（購入はしない）
    as('und'); const u = await open(390, 844), q = u.page; await u.go(); await q.click('#cxPanel .cx-pair'); await q.waitForSelector('#sheet .go'); await q.click('#sheet .go'); await q.waitForTimeout(600);
    info.flag = await q.evaluate(() => sessionStorage.getItem('sc_eti_return')); db.addRecord(row('und').owner_user_id, { personality: { E: 48, O: 62, C: 53, A: 60, N: 42 }, style: { AGY: 57, REL: 53, ROL: 50, REF: 62, AUT: 60 }, values: { SD: 62, ST: 65, HE: 50, AC: 63, PO: 45, SE: 48, CO: 35, TR: 30, BE: 60, UN: 70 } }, {}); const n = ops.length; await u.go(); await q.waitForTimeout(600); info.back = await u.text('#sheet'); info.backBuys = ops.slice(n).filter((o) => o === 'pair-buy').length; await u.ctx.close();
  }
}

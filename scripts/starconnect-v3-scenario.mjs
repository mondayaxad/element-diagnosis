// つながり v3 の撮影（指示書 v3.0 の見本 01〜05 と同じ状態・9配色）。人物はすべて架空。
//   使い方：SCENARIO=starconnect-v3-scenario.mjs [THEMES=silver,element-pyro] node scripts/starconnect-connect-shot.mjs <出力先>
export default async function ({ member, star, heart, open, info, ID, row, as, since, db, base }) {
  const mk = async (t, name, body, o) => { await member(t, name, {}, o); Object.assign(row(t).body, { ptagsShow: true, setupDone: true }, body); };
  const N = '21:00〜23:59';
  await mk('me', 'わたし', { oshi: ['放浪者'], play: ['ゲーム内撮影', '世界探索'], hours: N, ptags: ['少人数が好き', '聞き上手'] }, { x: 'demo_me2', vis: 'members', listed: false });
  await mk('mio', '澪', { headline: '一人の時間も好き。気の合う人と一緒に、テイワットの景色を撮って歩きたいです。', oshi: ['放浪者'], play: ['ゲーム内撮影'], hours: N, server: 'アジア', ptags: ['マイペース', '仲間思い', '少人数が好き', 'まずはリプから', '読書'] }, { x: 'mio_aster', vis: 'members', element: '風', weapon: '弓', k: 3 });
  await mk('rit', '莉月', { headline: 'ゲーム内撮影が好きな旅人です。', play: ['世界探索'], hours: N, ptags: ['慎重派', '自由が好き'] }, { x: 'demo_ritsuki', vis: 'members', element: '雷', weapon: '法器', k: 5, listed: false });
  await mk('nag', '凪', { headline: '週末にのんびり遊んでいます。', play: ['世界探索'], hours: N, ptags: ['慎重派', '自由が好き'] }, { x: 'demo_nagi', vis: 'members', element: '水', weapon: '弓', k: 7, listed: false });
  await mk('und', 'はじめの旅人', { hours: N }, { rec: false, vis: 'members', listed: false });
  await star('mio', 'me'); await heart('mio', 'me'); await heart('rit', 'me'); await star('nag', 'me'); await star('me', 'nag');
  Object.assign(info, { over: {}, small: {} });
  const setTheme = (t) => { row('me').body.design = { ...(row('me').body.design || {}), theme: t.split('-')[0] }; row('me').body.cardElement = t.split('-')[1] || 'anemo'; };
  const L = (process.env.THEMES || 'element-anemo').split(','), W = +(process.env.W || 390), H = +(process.env.H || 844);
  for (const t of L) {
    setTheme(t); as('me'); const g = await open(W, H, +(process.env.SCALE || 2)); await g.go();
    const id = await g.page.locator('#cxPanel .cx-card').first().getAttribute('id'); if (id !== 'cx-' + ID.mio) { for (let i = 0; i < 2 && !await g.page.locator('#cx-' + ID.mio).count(); i++) await g.page.click('[data-act="cx-step"][data-d="1"]'); }
    await g.page.evaluate(() => { window.scrollTo(0, 0); document.activeElement.blur(); }); info.text = await g.text();
    const step = async (k) => { info.over[t + k] = await g.over(); info.small[t + k] = await g.small(); await g.shot(`${t}-${k}`, false); };
    await step('01'); await g.tab('react'); await g.page.evaluate(() => document.activeElement.blur()); await step('02'); await g.tab('mates'); await g.page.evaluate(() => document.activeElement.blur()); await step('03');
// 04：はじめて相互になった時（この後は旅の仲間なので、次の配色の前に取り消す）／05：自分が未診断
    if (!process.env.ONLY3) {
      await g.tab('react'); await g.page.click(`#cx-${ID.mio} .cxb.star`); await g.page.waitForTimeout(300); if (await g.page.locator('#sheet [data-act="star-reply-go"]').count()) await g.page.click('#sheet [data-act="star-reply-go"]'); await g.page.waitForSelector('#sheet .mu', { timeout: 8000 }); await g.page.waitForTimeout(500); await step('04'); info.mu = await g.text('#sheet');
      info.ev = await g.page.evaluate(() => (window.dataLayer || []).length); info.names = await g.page.evaluate(() => [...new Set((window.__SEIEN_EVENTS__ || []).map((e) => e.name))]); info.ga = await g.page.evaluate(() => [!!document.getElementById('sc-ga'), typeof window.gtag]);
      info.muPay = await since(async () => { await g.page.click('#sheet .mu-go'); await g.page.waitForTimeout(700); }); await step('04b'); info.muPair = await g.text('#sheet');
      for (const T of ['sc_stars']) db.T[T] = db.T[T].filter((r) => !(r.from_profile === row('me').id && r.to_profile === row('mio').id));
      row('und').body.design = { ...(row('und').body.design || {}), theme: t.split('-')[0] }; row('und').body.cardElement = t.split('-')[1] || 'anemo'; as('und');
      const u = await open(W, H, +(process.env.SCALE || 2)); await u.go(); info.undOps = await since(async () => { await u.page.click('#cxPanel .cx-pair'); await u.page.waitForTimeout(600); }); info.over[t + '05'] = await u.over(); info.small[t + '05'] = await u.small(); await u.shot(`${t}-05`, false); info.und = await u.text('#sheet'); await u.ctx.close();
    }
    { const o = await open(W, H, +(process.env.SCALE || 2)); as('me'); await o.page.goto(`${base}/seien.html#/p/${row('nag').slug}`, { waitUntil: 'load' }); await o.page.waitForSelector('details.talk', { timeout: 9000 }); info.talkOpen = await o.page.locator('details.talk[open]').count(); await o.page.click('details.talk summary'); info.talk = await o.text('details.talk'); info.common = await o.text('.common-card'); await o.page.locator('.common-card').scrollIntoViewIfNeeded(); await o.page.evaluate(() => window.scrollBy(0, 200)); await o.shot(`${t}-10`, false); await o.ctx.close(); }
    await g.ctx.close();
  }
}

// つながり v3 の撮影（指示書 v3.0 の見本 01〜05 と同じ状態・9配色）。人物はすべて架空。
//   使い方：SCENARIO=starconnect-v3-scenario.mjs [THEMES=silver,element-pyro] node scripts/starconnect-connect-shot.mjs <出力先>
export default async function ({ member, star, heart, open, info, ID, row, as, since, ops }) {
  const mk = async (t, name, body, o) => { await member(t, name, {}, o); Object.assign(row(t).body, { ptagsShow: true, setupDone: true }, body); };
  const N = '21:00〜23:59';
  await mk('me', 'わたし', { oshi: ['放浪者'], play: ['ゲーム内撮影', '世界探索'], hours: N, ptags: ['少人数が好き', '聞き上手'] }, { x: 'demo_me2', vis: 'members', listed: false });
  await mk('mio', '澪', { headline: '一人の時間も好き。気の合う人と一緒に、テイワットの景色を撮って歩きたいです。', oshi: ['放浪者'], play: ['ゲーム内撮影'], hours: N, server: 'アジア', ptags: ['マイペース', '仲間思い', '少人数が好き', 'まずはリプから', '読書'] }, { x: 'mio_aster', vis: 'members', element: '風', weapon: '弓', k: 3 });
  await mk('rit', '莉月', { headline: 'ゲーム内撮影が好きな旅人です。', play: ['世界探索'], hours: N, ptags: ['慎重派', '自由が好き'] }, { x: 'demo_ritsuki', vis: 'members', element: '雷', weapon: '法器', k: 5, listed: false });
  await mk('nag', '凪', { headline: '週末にのんびり遊んでいます。', play: ['世界探索'], hours: N, ptags: ['慎重派', '自由が好き'] }, { x: 'demo_nagi', vis: 'members', element: '水', weapon: '弓', k: 7, listed: false });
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
    if (process.env.MORE) { info.pair = await g.pair('nag'); await step('06pair'); }
    await g.ctx.close();
  }
}

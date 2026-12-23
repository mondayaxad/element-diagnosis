// 指示書 v3.0 §13 の必須状態のうち、極端な入力と非公開：長い名前・長文・タグ6件・タグなし・共通点なし・結果非公開・紹介1人。人物はすべて架空。
export default async function ({ member, open, info, ID, row, as, db, since }) {
  const mk = async (t, name, body, o) => { await member(t, name, {}, o); Object.assign(row(t).body, { ptagsShow: true, setupDone: true }, body); };
  const one = (t) => { for (const r of db.T.sc_profiles) r.listed = r.id === ID[t]; };   // 紹介に出るのを1人だけにする
  await mk('me', 'わたし', { ptags: ['少人数が好き'], oshi: ['放浪者'] }, { vis: 'members', listed: false });
  await mk('long', 'とても長い名前の旅人さんその一二三四五六七八', { headline: '', about: '長い自己紹介です。'.repeat(60), ptags: ['マイペース', '仲間思い', '少人数が好き', 'まずはリプから', '読書', '慎重派'], oshi: ['放浪者'], ar: '60', mbti: 'INFP' }, { x: 'demo_very_long_15', vis: 'members', element: '風', weapon: '弓', k: 3 });
  await mk('bare', '無印', { ptags: [], oshi: [], play: [], hours: '', headline: '', about: '' }, { vis: 'members', element: '氷', weapon: '弓', k: 5 });
  await mk('priv', '非公開さん', { ptags: ['慎重派'] }, { vis: 'members', element: '雷', weapon: '法器', k: 7 });
  row('priv').body.diagnosis = { ...(row('priv').body.diagnosis || {}), consented: false };
  await mk('mepriv', '自分は非公開', {}, { vis: 'members', element: '水', weapon: '弓', k: 9, listed: false });
  row('mepriv').body.diagnosis = { ...(row('mepriv').body.diagnosis || {}), consented: false };
  info.s = {};
  for (const [w, h] of [[320, 640], [390, 844], [1366, 768]]) for (const t of ['long', 'bare', 'priv']) {
    one(t); as('me'); const g = await open(w, h, w === 390 ? 2 : 1); await g.go(); const k = t + w;
    info.s[k] = { n: await g.page.locator('#cxPanel .cx-card').count(), id: await g.page.locator('#cx-' + ID[t]).count(), over: await g.over(), small: await g.small(), text: await g.text('#cxPanel'), next: await g.page.locator('[data-act="cx-step"][data-d="1"]:not(:disabled)').count(),
      lines: await g.page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('#cxPanel .cx-card p')].map((e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight))))) };
    if (w === 390) await g.shot('st-' + t, false); await g.ctx.close();
  }
  // 相手のデータに、非公開の診断が入っていない
  one('priv'); as('me'); { const g = await open(390, 844, 1); await g.go(); await g.page.click('#cxPanel .cx-prof'); await g.page.waitForTimeout(900); info.privPage = await g.text('body'); await g.ctx.close(); }
  // 自分の結果を非公開にしている人：再診断を求めない
  one('long'); as('mepriv'); { const g = await open(390, 844, 1); await g.go(); info.meprivOps = await since(async () => { const c = g.page.locator('#cxPanel .cx-pair'); if (await c.count()) { await c.first().click(); await g.page.waitForTimeout(900); } }); info.mepriv = await g.text('#sheet'); await g.ctx.close(); }
}

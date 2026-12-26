// 背景画像（今日の紹介・旅の仲間・成立）：テーマ × 相手の元素。THEMES・W で分けて実行する。架空の人物だけ
export default async function ({ member, open, info, ID, row, as, db }) {
  const EL = { pyro: '炎', hydro: '水', cryo: '氷', electro: '雷', anemo: '風', geo: '岩', dendro: '草' };
  for (const r of db.T.sc_profiles) r.listed = false;
  await member('me', 'わたし', { oshi: ['放浪者'] }, { k: 1, listed: false });
  let i = 0; for (const [k, ja] of Object.entries(EL)) await member('e_' + k, i++ % 2 ? '澪' : '長い名前の旅人さんその一二三四', { headline: 'ゲーム内撮影と、一人で歩く時間が好きな旅人です。', oshi: ['放浪者'] }, { x: 'sample_' + k, vis: 'members', element: ja, weapon: '弓', k: i, listed: false });
  await member('e_neutral', '凪', { headline: '週末にのんびり遊んでいます。', oshi: ['放浪者'] }, { rec: false, listed: false });
  as('me'); const g = await open(+(process.env.W || 390), 844, +(process.env.SCALE || 1)), p = g.page; info.r = {}; info.req = {};
  await p.addInitScript(() => { try { localStorage.clear(); } catch (e) { /* 紹介の履歴を毎回空にする */ } });
  let reqs = []; p.on('request', (q) => { if (/connect\/(night|silver)\//.test(q.url())) reqs.push(q.url().split('/connect/')[1]); });
  for (const th of (process.env.THEMES || 'night').split(',')) {
    row('me').body.design = { theme: EL[th] ? 'element' : th }; if (EL[th]) row('me').body.cardElement = th;
    for (const el of [...Object.keys(EL), 'neutral']) {
      for (const r of db.T.sc_profiles) r.listed = r.id === ID['e_' + el]; reqs = [];
      await g.go('#/connect'); await p.waitForSelector('.cx-cover', { timeout: 8000 });
      const r = await p.evaluate(() => { const c = document.querySelector('.cx-cover'), W = document.documentElement; return { art: document.documentElement.dataset.art, el: c.dataset.el, bg: (getComputedStyle(c).backgroundImage.match(/connect\/[^")]+/) || [''])[0], over: W.scrollWidth - W.clientWidth }; });
      info.r[th + '/' + el] = [r.art, r.el, r.bg.replace('connect/', ''), r.over]; info.req[th + '/' + el] = [...new Set(reqs)].length;
      await g.shot(th + '-' + el, false);
    }
  }
  await g.ctx.close();
}

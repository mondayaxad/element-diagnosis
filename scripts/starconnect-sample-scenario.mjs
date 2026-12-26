// 相手の解析レポート（買う・読む・受付を止めた人）と反応の絞り込みの確認。DATA=1 で見本ページのデータ（docs/starconnect/sample/data.js）を作り直す。人物はすべて架空
import { writeFileSync } from 'node:fs';
export default async function ({ member, star, heart, open, info, ID, row, as, db, stripe, call, base, ops }) {
  const mk = async (t, name, body, o) => { await member(t, name, {}, o); Object.assign(row(t).body, { ptagsShow: true, setupDone: true }, body); };
  for (const r of db.T.sc_profiles) r.listed = false;
  const N = '21:00〜23:59';
  await mk('me', 'わたし', { oshi: ['放浪者'], play: ['ゲーム内撮影', '世界探索'], hours: N, ptags: ['少人数が好き', '聞き上手'] }, { x: 'sample_me', vis: 'members', listed: false });
  await mk('aoi', '葵', { headline: '写真が好きです。景色のきれいな場所を教えてください。', oshi: ['放浪者'], play: ['ゲーム内撮影'], hours: N, ptags: ['慎重派', '自由が好き'] }, { x: 'sample_aoi', vis: 'members', element: '風', weapon: '弓', k: 3 });
  await mk('mio', '澪', { headline: '一人の時間も好き。気の合う人とゆっくり遊びたいです。', oshi: ['放浪者'], play: ['ゲーム内撮影'], hours: N, ptags: ['聞き上手', '自由が好き'] }, { x: 'sample_mio', vis: 'members', element: '氷', weapon: '弓', k: 5, listed: false });
  await mk('rit', '莉月', { headline: 'ゲーム内撮影が好きな旅人です。', play: ['世界探索'], ptags: ['慎重派'] }, { vis: 'members', element: '水', weapon: '法器', k: 2, listed: false });
  await mk('nag', '凪', { headline: '週末にのんびり遊んでいます。', play: ['世界探索'], hours: N, ptags: ['慎重派', '自由が好き'] }, { x: 'sample_nagi', vis: 'members', element: '岩', weapon: '長柄', k: 6, listed: false });
  await mk('sor', '空音', { headline: '夜の探索が好きです。', oshi: ['放浪者'], hours: N }, { x: 'sample_sorane', vis: 'members', element: '雷', weapon: '片手剣', k: 8, listed: false });
  for (const t of ['nag', 'sor']) { await star(t, 'me'); await star('me', t); }
  await star('mio', 'me'); await heart('mio', 'me'); await heart('rit', 'me'); await heart('me', 'aoi');
  const slug = (t) => row(t).slug, rbuy = async (t) => { const n = Object.keys(stripe.st.sessions).length, r = await call('report-buy', { slug: slug(t) }, 'me'); if (!r.body.checkoutUrl) throw new Error(JSON.stringify(r.body)); stripe.pay(Object.values(stripe.st.sessions)[n].id); return (await call('report-confirm', { orderId: r.body.orderId }, 'me')).body.state; };
  { const n = Object.keys(stripe.st.sessions).length, r = await call('pair-buy', { slug: slug('sor') }, 'me'); stripe.pay(Object.values(stripe.st.sessions)[n].id); await call('pair-confirm', { orderId: r.body.orderId }, 'me'); info.pairOrder = r.body.orderId; }
  info.paid = await rbuy('nag');
  if (process.env.DATA) {
    const T = ['aoi', 'mio', 'rit', 'nag', 'sor'], D = { state: (await call('state', {}, 'me')).body, 'pair-quote': {}, 'report-quote': {}, 'report-view': {}, pairView: {}, pairList: (await call('pair-list', {}, 'me')).body };
    for (const t of T) for (const op of ['pair-quote', 'report-quote', 'report-view']) D[op][slug(t)] = (await call(op, { slug: slug(t) }, 'me')).body;
    D.pairView[info.pairOrder] = (await call('pair-view', { orderId: info.pairOrder }, 'me')).body;
    writeFileSync('docs/starconnect/sample/data.js', '// 見本ページのデータ（架空の人だけ）。DATA=1 SCENARIO=starconnect-sample-scenario.mjs node scripts/starconnect-connect-shot.mjs で作り直す\nwindow.__SC_SAMPLE__=' + JSON.stringify(D).replace(/</g, '\\u003c') + ';\n');
    info.data = JSON.stringify(D).length; return;
  }
  as('me'); const g = await open(+(process.env.W || 390), +(process.env.H || 844), +(process.env.SCALE || 1)), p = g.page; info.over = {}; info.small = {};
  const step = async (k, full) => { await p.evaluate(() => document.activeElement && document.activeElement.blur()); info.over[k] = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); info.small[k] = await p.evaluate(() => [...document.querySelectorAll('.orp button,.orp a,.cx-kinds button,#repPanel button,.eti1-buy')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 43.5).map((e) => e.className)); await g.shot(k, full); };
  const at = async (h, sel) => { await p.goto(`${base}/seien.html?r=${Math.random()}#${h}`, { waitUntil: 'load' }); await p.waitForSelector(sel, { timeout: 12000 }); await p.waitForTimeout(400); };
  // 反応の絞り込み：並んだボタンで切り替わる（端末のメニューは使わない）
  await g.go(); await step('01-intro'); await g.tab('react'); info.kinds = {}; info.select = await p.locator('.conn2 select').count();
  for (const k of ['all', 'star', 'heart']) { await p.click(`[data-act="cx-kind"][data-v="${k}"]`); info.kinds[k] = [await p.locator('.cx-row').count(), await p.locator('.cx-kinds [aria-checked="true"]').innerText()]; await step('02-react-' + k, false); }
  await p.click('[data-act="cx-dir"][data-v="out"]'); await p.click('[data-act="cx-kind"][data-v="star"]'); info.outStar = await p.locator('.cx-row').count(); await p.click('[data-act="cx-dir"][data-v="in"]'); await p.click('[data-act="cx-kind"][data-v="all"]');
  await g.tab('mates'); await step('03-mates');
  // 相手のページ：買える／買った／受付を止めた
  const cta = async (t) => { await at('/p/' + slug(t), '.eti1-links'); return p.evaluate(() => [...document.querySelectorAll('a')].filter((a) => /レポート/.test(a.innerText) && /theirreport|\/type\//.test(a.getAttribute('href') || '')).map((a) => [a.innerText.replace(/\s+/g, ' ').trim(), a.getAttribute('href').replace(/sc[-_][0-9a-f]+/g, '*')])); };
  info.cta = { buy: await cta('mio') }; await step('04-page-buy'); info.cta.read = await cta('nag'); await step('05-page-read');
  await call('report-accept', { on: false }, 'rit'); info.cta.off = await cta('rit');
  // 買う前の確認 → 連打しても1回 → 戻って読む
  await at('/theirreport/' + slug('mio'), '[data-act="rep-buy"]'); info.confirm = (await p.innerText('.orp')).replace(/\s+/g, ' ').slice(0, 700); await step('06-confirm');
  const n = ops.length, ns = Object.keys(stripe.st.sessions).length; await p.evaluate(() => { const b = document.querySelector('[data-act="rep-buy"]'); b.click(); b.click(); }); await p.waitForURL(/checkout\.stripe\.com/); info.buyOps = ops.slice(n);
  const o = db.T.sc_report_orders.find((x) => x.status === 'pending'); stripe.pay(Object.values(stripe.st.sessions)[ns].id);
  await p.goto(`${base}/seien.html?sc_report=${o.id}`); await p.waitForSelector('.orp-sec'); info.back = await p.evaluate(() => location.pathname + location.hash.replace(/sc-[0-9a-f]+/, '*')); info.secs = await p.locator('.orp-sec').count(); info.nums = /[0-9]{2}\s*(点|%|％)|スコア/.test(await p.innerText('.orp')); await step('07-read');
  // 設定（歯車）だけに受付の切り替えがある
  await at('/settings', '#repPanel'); const sw = () => p.locator('[data-act="rep-accept"]').getAttribute('aria-pressed'); info.accept = [await sw()]; await step('08-settings'); await p.click('[data-act="rep-accept"]'); await p.waitForTimeout(500); info.accept.push(await sw(), (db.T.sc_report_consents.find((x) => x.owner_profile === row('me').id) || {}).status);
  await at('/me', '.eti1-links'); info.elsewhere = await p.locator('[data-act="rep-accept"]').count(); await g.ctx.close();
}

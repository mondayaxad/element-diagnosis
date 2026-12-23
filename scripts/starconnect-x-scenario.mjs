// X の登録・通報・運営の画面（人物はすべて架空）。使い方は starconnect-connect-shot.mjs と同じ
export default async function ({ member, open, info, ID, row, as, db, call, base, star, ops, fail, ORIGIN }) {
  for (const r of db.T.sc_profiles) r.listed = false;
  await member('nx', '新しい旅人', { headline: 'のんびり遊べる人を探しています' }, { rec: false, listed: false });
  await member('ow', '凪', { headline: '景色を探して旅しています' }, { x: 'sample_nagi', element: '水', weapon: '弓', k: 4 }); Object.assign(row('ow').body, { setupDone: true }); Object.assign(row('nx').body, { setupDone: true });
  const slug = (t) => row(t).slug, g = await open(+(process.env.W || 390), +(process.env.H || 844), +(process.env.SCALE || 1)), p = g.page; info.over = {}; info.small = {};
  const at = async (h, sel) => { await p.goto(`${base}/seien.html?r=${Math.random()}#${h}`, { waitUntil: 'load' }); await p.waitForSelector(sel, { timeout: 12000 }); await p.waitForTimeout(400); };
  const step = async (k) => { info.over[k] = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); const sm = await p.evaluate(() => [...document.querySelectorAll('#sheet button, #sheet .xf-go, #sheet input:not([type=radio]), #sheet select, .x-own a, .x-own button, .mod button')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 43.5 && !e.closest('.x-bn,.x-ava')).map((e) => (e.className || e.tagName) + Math.round(e.getBoundingClientRect().height))); if (sm.length) info.small[k] = sm; await g.shot(k, false); };
  const sheet = async () => (await p.locator('#sheet').innerText()).replace(/\s+/g, ' ');
  // 未入力：入口 → 誤り → 直す → 表示・公開範囲 → 保存
  as('nx'); await at('/me', '.x-own'); info.add = await p.innerText('.x-own'); await step('01-add');
  await p.click('[data-act="x-edit"]'); await p.fill('#xForm [name="sns_x"]', 'https://x.com/nagi/status/12'); await p.locator('#xForm [name="sns_x"]').blur(); info.bad = await p.innerText('.xf-e'); await step('02-bad');
  await p.click('#xForm button[type=submit]'); info.kept = await p.inputValue('#xForm [name="sns_x"]'); info.notSaved = row('nx').x_url;
  await p.fill('#xForm [name="sns_x"]', 'https://x.com/new_tabi?s=21'); await p.locator('#xForm [name="sns_x"]').blur(); info.norm = [await p.inputValue('#xForm [name="sns_x"]'), await p.getAttribute('.xf-go', 'href'), await p.innerText('.xf-n')]; await step('03-ok');
  await p.click('#xForm button[type=submit]'); await p.waitForTimeout(600); info.saved = [row('nx').x_url, row('nx').body.xVis, (await p.innerText('.x-own')).replace(/\s+/g, ' '), await p.getAttribute('.x-own a', 'href')]; await step('04-own');
  await p.click('.x-own [data-act="x-edit"]'); await p.selectOption('#xForm [name="xVis"]', 'hidden'); await p.click('#xForm button[type=submit]'); await p.waitForTimeout(500); info.hidden = [row('nx').body.xVis, row('nx').x_url];
  // 通報：理由なし → 確認 → 失敗（入力は残る）→ 送る → 受付番号
  await at('/p/' + slug('ow'), '[data-act="safety"]'); info.link = await p.locator('a[href="https://x.com/sample_nagi"]').count(); await p.click('[data-act="safety"]'); await p.waitForTimeout(300); info.menu = await sheet(); await step('05-menu');
  await p.click('#sheet [data-act="report-open"]'); await p.click('#abuseForm button[type=submit]'); info.need = await p.innerText('.rp-err'); await p.check('#abuseForm [value="x_unauthorized"]'); await p.fill('#abuseForm [name="note"]', '私が使っているアカウントです。'); await step('06-report');
  await p.click('#abuseForm button[type=submit]'); info.confirm = await sheet(); info.early = db.T.sc_page_reports.length; await step('07-confirm');
  fail.add('page-report'); await p.click('[data-act="rep-send"]'); await p.waitForTimeout(400); info.failed = await p.innerText('.rp-err'); fail.delete('page-report');
  await p.click('[data-act="rep-edit"]'); info.still = await p.inputValue('#abuseForm [name="note"]'); await p.click('#abuseForm button[type=submit]'); await p.evaluate(() => { const b = document.querySelector('[data-act="rep-send"]'); b.click(); b.click(); }); await p.waitForSelector('.rp-no'); info.receipt = await p.innerText('.rp-no'); info.rows = db.T.sc_page_reports.length; await step('08-done');
  // 非表示：紹介・反応から消える（この端末）
  // 運営：一覧 → 一時停止
  as('adm'); await member('adm2', '運営', {}, { rec: false, listed: false }); await call('save', { shared: { name: '運営' } }, 'adm'); await at('/settings', '#livePairForm'); info.modLink = await p.locator('a[href="#/mod"]').count(); info.pvText = (await p.innerText('#livePairForm')).replace(/\s+/g, ' '); info.rep = (await p.innerText('#repPanel')).replace(/\s+/g, ' ');
  await at('/mod', '.mod'); info.mod = (await p.innerText('.mod')).replace(/\s+/g, ' '); await step('09-mod');
  p.on('dialog', (d) => d.accept()); await p.click('[data-act="mod"][data-do="hold"]'); await p.waitForTimeout(800); info.holds = db.T.sc_x_holds.length;
  // 止められた本人と、ほかの人
  as('ow'); await at('/me', '.x-held'); info.held = (await p.innerText('.x-held')).replace(/\s+/g, ' '); await step('10-held');
  await p.click('[data-act="x-appeal"]'); await p.fill('#appealForm textarea', '本人のアカウントです'); await p.click('#appealForm button[type=submit]'); await p.waitForSelector('.rp-no'); info.appeal = db.T.sc_page_reports.filter((r) => r.reason === 'appeal').length;
  as('nx'); await at('/p/' + slug('ow'), '[data-act="safety"]'); info.after = [await p.locator('a[href*="x.com/sample_nagi"]').count(), /凪/.test(await p.innerText('body')), (await p.content()).includes('sample_nagi')];
  await at('/mod', 'body'); info.modOther = /通報の確認/.test(await p.innerText('body'));
  await g.ctx.close();
}

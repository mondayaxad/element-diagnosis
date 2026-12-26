// 未診断の本人への元素診断の案内（私のページの「私らしさ」）。starconnect-connect-shot.mjs を SCENARIO=starconnect-eti-cta-scenario.mjs で動かす
export default async function ({ member, open, info, ops, fail, ID, db, row, call, base, as, setHold, buy }) {
  const uid = (t) => row(t).owner_user_id;
  const names = { none: 'はじめの旅人', jag: '邪眼だけの旅人', old: '以前の版の旅人', bad: '読めない記録の旅人' };
  for (const [t, n] of Object.entries(names)) await member(t, n, {}, { rec: false, listed: false });
  db.addJagan(uid('jag')); await call('save', { showJagan: true }, 'jag').catch(() => {});
  row('jag').body = Object.assign({}, row('jag').body, { showJagan: true });
  db.T.diagnosis_sessions.push({ id: 'old-1', user_id: uid('old'), diagnosis_version: 'element-v1', completed_at: '2026-01-01T00:00:00Z', created_at: '2026-01-01T00:00:00Z' });
  db.T.diagnosis_sessions.push({ id: 'bad-1', user_id: uid('bad'), diagnosis_version: 'ETI-2.0', completed_at: '2026-12-01T00:00:00Z', created_at: '2026-12-01T00:00:00Z' });
  const me = async (w = 390, h = 844, scale = 2, init) => {
    const g = await open(w, h, scale); if (init) await g.page.addInitScript(init);
    g.me = async (hash = '#/me', sel = '.v63-j, .eti-cta, .eti-note, .self-card') => { await g.page.goto(base + '/seien.html?r=' + Math.random() + hash, { waitUntil: 'load' }); await g.page.waitForSelector(sel, { timeout: 12000 }); await g.page.waitForTimeout(500); };
    g.st = () => g.page.evaluate(() => ({ cta: document.querySelectorAll('.eti-cta').length, note: (document.querySelector('.eti-note') || { dataset: {} }).dataset.eti || '', card: document.querySelectorAll('.self-card .eti1-main').length, jagan: document.querySelectorAll('.eti1-jagan').length, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
    g.around = async (n) => { const el = g.page.locator('.eti-cta, .eti-note, .self-card').first(); await el.scrollIntoViewIfNeeded(); await g.page.evaluate(() => { const e = document.querySelector('.eti-cta, .eti-note, .self-card'); window.scrollBy(0, e.getBoundingClientRect().top - 130); }); await g.page.waitForTimeout(250); await g.shot(n, false); };
    return g;
  };
  const ev = (p, n) => p.evaluate((x) => (window.__SEIEN_EVENTS__ || []).filter((e) => e.name === x), n);
  // 未診断：4つの幅・表示1回・押すと無料の診断（/）へ
  as('none'); info.w = {};
  const P = (process.env.PART || 'a,b').split(',');
  if (P.includes('a')) for (const [w, h] of [[320, 700], [390, 844], [430, 932], [1280, 900]]) {
    const g = await me(w, h); await g.me(); const s = info.w[w] = await g.st(); await g.around('cta-' + w);
    s.box = await g.page.evaluate(() => { const r = (q) => { const b = document.querySelector(q).getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; }; return { card: r('.eti-cta'), img: r('.eti-cta img'), go: r('.eti-cta .go'), clip: [...document.querySelectorAll('.eti-cta *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth).map((e) => e.tagName) }; });
    if (w === 390) {
      info.text = await g.text('.eti-cta'); info.head = await g.page.evaluate(() => { const c = document.querySelector('.eti-cta'), h = [...document.querySelectorAll('h2,h3')].filter((e) => e.textContent.includes('私らしさ') && e.compareDocumentPosition(c) & 4); return h.length; });
      await g.page.evaluate(() => window.scrollTo(0, 0)); await g.page.waitForTimeout(150); await g.page.locator('.eti-cta').scrollIntoViewIfNeeded(); await g.page.waitForTimeout(200);
      info.view = await ev(g.page, 'diagnosis_cta_view');
      const n = ops.length; await g.page.evaluate(() => { document.addEventListener('click', () => { window.__c = (window.__SEIEN_EVENTS__ || []).filter((e) => e.name === 'diagnosis_click'); sessionStorage.setItem('__c', JSON.stringify(window.__c)); }); });
      await g.page.locator('.eti-cta .go').focus(); info.focus = await g.page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
      await g.page.click('.eti-cta .go'); await g.page.waitForURL((u) => u.pathname === '/', { timeout: 8000 });
      info.click = { path: new URL(g.page.url()).pathname + new URL(g.page.url()).search, ev: await g.page.evaluate(() => JSON.parse(sessionStorage.getItem('__c'))), mark: await g.page.evaluate(() => sessionStorage.getItem('sc_eti_return')), ops: ops.slice(n) };
    }
    await g.ctx.close();
  }
  if (!P.includes('b')) return;
  // 200%拡大（390px の端末で 195px 相当）・画像なし
  { const g = await me(390); await g.page.route('**/eti-undiscovered.webp*', (r) => r.abort()); await g.me(); info.noimg = await g.page.locator('.eti-cta .go').isVisible() && !(await g.page.locator('.eti-cta img').count()); await g.page.setViewportSize({ width: 195, height: 422 }); await g.page.waitForTimeout(200); info.zoom = await g.page.evaluate(() => [...document.querySelectorAll('.eti-cta, .eti-cta *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth).length); await g.ctx.close(); }
  // 公開確認（見え方を確認）・他の人から見たページ
  { const g = await me(390); await g.me(); const b = g.page.locator('[data-act="preview-public"], [data-act="preview-cycle"]').first(); info.pvBtn = await b.count(); if (info.pvBtn) { await b.click(); await g.page.waitForTimeout(500); } info.preview = await g.st(); await g.ctx.close(); }
  { as('t'); const g = await me(390); await g.me('#/p/' + row('none').slug, '.pf, .page'); info.other = await g.st(); await g.ctx.close(); }
  // 邪眼だけ・旧版だけ・読めない・診断済み
  for (const [t, k] of [['jag', 'jag'], ['old', 'old'], ['bad', 'bad'], ['t', 'done']]) { as(t); const g = await me(390); await g.me(); info[k] = await g.st(); info[k].text = (await g.text('.eti-cta, .eti-note, .self-card')).slice(0, 120); await g.around(k); await g.ctx.close(); }
  // 保存待ち（この端末）
  as('none');
  { const g = await me(390, 844, 2, () => localStorage.setItem('pendingDiagnosis_v2', JSON.stringify({ diagnosisVersion: 'ETI-2.0', createdAt: Date.now() }))); await g.me(); info.pending = await g.st(); info.pendingKept = await g.page.evaluate(() => !!localStorage.getItem('pendingDiagnosis_v2')); await g.around('pending'); await g.ctx.close(); }
  // 確かめられない（サーバーが null）→ もう一度確認 → 取得中 → 失敗 → 成功
  { const g = await me(390); let nul = true;
    await g.page.route('**/api/starconnect?op=state', async (r) => { if (!nul) return r.fallback(); const x = await call('state', JSON.parse(r.request().postData() || '{}'), 'none'); x.body.account.eti = null; x.body.account.hasDiagnosis = null; return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x.body) }); });
    await g.me(); info.nul = await g.st(); await g.around('fail');
    nul = false; let go; setHold({ op: 'state', p: new Promise((r) => { go = r; }) }); await g.page.click('[data-act="eti-recheck"]'); await g.page.waitForTimeout(250); info.loading = await g.st(); await g.around('loading'); fail.add('state'); go(); setHold(null); await g.page.waitForTimeout(700); info.net = await g.st();
    fail.clear(); await g.page.click('[data-act="eti-recheck"]'); await g.page.waitForTimeout(900); info.again = await g.st(); await g.ctx.close(); }
  // 保存した後に戻ると、本人の結果へ切り替わる（保存できていない間は変わらない）
  { const g = await me(390); await g.me(); const back = async () => { await g.page.waitForTimeout(3100); await g.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await g.page.waitForTimeout(1000); };
    await back(); info.notSaved = await g.st(); db.addRecord(uid('none'), { personality: { E: 45, O: 65, C: 50, A: 60, N: 45 }, style: { AGY: 60, REL: 50, ROL: 50, REF: 65, AUT: 60 }, values: { SD: 65, ST: 60, HE: 50, AC: 55, PO: 45, SE: 45, CO: 40, TR: 35, BE: 60, UN: 65 } }, {}); await back(); info.saved = await g.st(); await g.around('saved');
    // 同じ端末で別のアカウントに替わった
    as('jag'); await g.me(); info.switched = await g.st(); await g.ctx.close(); }
  // 相性レポート：二人の照合の版が違う・購入時に出なかった面・以前のマルチ適性
  { const S = db.T.diagnosis_results.find((r) => db.T.diagnosis_sessions.some((s) => s.id === r.session_id && s.user_id === uid('m1'))); const keep = [S.mirror_model_version, S.mirror_snapshot]; S.mirror_model_version = 'ETI-MIRROR-2.2.0';
    as('t'); const o = db.T.sc_pair_orders.find((x) => x.buyer_profile === ID.t && x.subject_profile === ID.m1 && x.status === 'paid'); info.oldFixed = !!o;
    const c = db.T.sc_pair_copies.find((x) => x.order_id === o.id && x.viewer_profile === ID.t), src = c.content || o.snapshot.buyer; c.content = JSON.parse(JSON.stringify(src)); c.content.report.chapters.forEach((x) => { if (x.id === 'mirror' || x.id === 'mirrorall') { x.ok = false; } if (x.id === 'multi') x.v = { legend: [], rows: [{ ic: 'explore', t: '世界探索', s: 'unk', d: '判断材料なし' }], read: '' }; });
    const g = await me(390); await g.me('#/realpair/' + o.id, '.r5-multi'); info.report = await g.page.evaluate(() => { const t = document.body.innerText; return { none: t.includes('照合結果がない'), unk: /未確認・判断材料|判断材料なし|診断からの読み/.test(t), rank: document.querySelectorAll('.r5-rank li').length, multi: [...document.querySelectorAll('.r5-multi .mr')].map((e) => e.innerText.replace(/\s+/g, ' ')) }; });
    for (const [q, n] of [['.r5-rank', 'rep-chars'], ['.r5-multi', 'rep-multi']]) { await g.page.evaluate((x) => { const e = document.querySelector(x); window.scrollBy(0, e.getBoundingClientRect().top - 190); }, q); await g.page.waitForTimeout(250); await g.shot(n, false); }
    [S.mirror_model_version, S.mirror_snapshot] = keep; await g.ctx.close(); }
  // つながり：X とプレイヤー情報
  Object.assign(row('s1').body, { ar: '60', worldLevel: '8', platform: 'PC・iOS', hours: '21:00〜23:59', server: 'アジア', vc: 'VC 可', age: '18+', gender: 'f', mbti: 'INFP' });
  { as('t'); const g = await me(390, 1500); await g.go(); await g.shot('cx-intro', false); await g.tab('react'); info.cxinfo = await g.page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.cx-card, .cx-row')].map((e) => [e.querySelector('.cx-name').innerText.trim(), [e.querySelector('.cx-info') ? e.querySelector('.cx-info').innerText.replace(/\s+/g, ' ') : '', (e.querySelector('.cx-ag') || {}).textContent || '', (e.querySelector('.cxb.xo') || {}).tagName, (e.querySelector('.cxb.xo') || {}).innerText]]))); await g.shot('cx-react', false); await g.tab('mates'); await g.shot('cx-mates', false); info.cxOver = await g.over(); await g.me('#/p/' + row('s1').slug, '.pf, .page'); info.profX = await g.page.locator('a[href*="x.com/demo_minase"]').count(); info.profBasic = await g.page.locator('.jh-basic').count(); await g.shot('cx-profile', true); await g.ctx.close(); }
}

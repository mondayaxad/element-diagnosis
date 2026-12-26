// starconnect-connect-shot.mjs の手順。各項目の結果を info に入れる（判定は tests/starconnect_connect_ui.test.mjs）
export default async function ({ open, info, ops, fail, ID, db, stripe, star, row, since, as, setHold }) {
  const P = (process.env.PART || 'a').split(',');
  if (P.includes('a')) {
    const g = await open(390, 1500, 2), p = g.page;
    info.first = await since(() => g.go()); await g.shot('01', false); info.t1 = await g.text(); info.id1 = ID.rin && await p.locator('#cxPanel .cx-card').getAttribute('id');
    info.xHref = await p.locator('#cxPanel .cx-card a.xo').getAttribute('href');
    await p.click('[data-act="cx-step"][data-d="1"]'); info.step = await g.text('.cx-pager'); info.id2 = await p.locator('#cxPanel .cx-card').getAttribute('id');
    // プロフィールへ行って戻る → 同じ人
    await p.click('#cxPanel .cx-card .cx-prof'); await p.waitForTimeout(500); info.profHash = await p.evaluate(() => location.hash); await p.goBack(); await p.waitForSelector('.conn2'); info.id2back = await p.locator('#cxPanel .cx-card').getAttribute('id');
    await p.reload(); await p.waitForSelector('.conn2'); await p.waitForTimeout(600); info.id2reload = await p.locator('#cxPanel .cx-card').getAttribute('id');
    info.dot = await p.locator('#cxt-react .cx-un').count(); await g.tab('react'); info.rowTab = await p.locator('[role=tab][aria-selected=true]').innerText(); info.merged = await p.locator(`#cx-${ID.s1} .cx-rx`).allInnerTexts();
    await p.evaluate(() => window.scrollTo(0, 0)); await g.shot('02', false); info.t2 = await g.text();
    await p.click('[data-act="cx-kind"][data-v="heart"]'); info.kindHeart = await p.locator('.cx-row').count();
    await p.click('[data-act="cx-dir"][data-v="out"]'); await p.click('[data-act="cx-kind"][data-v="all"]'); info.out = await g.text();
    info.search = await p.locator('.cx-head button').count(); await g.tab('mates'); await p.fill('#cxq', ' ソ'.trim()); info.none = await g.text('#cxMates'); await p.fill('#cxq', '伊'); info.hit = await p.locator('#cxMates .cx-name').allInnerTexts();
    await p.click('.cx-clear'); info.cleared = await p.locator('#cxMates .cx-row').count(); await g.shot('03', false); info.t3 = await g.text();
    // 04 購入できる（仲間以外・全会員受付）→ 見本 → 戻る → 確認 → 戻る
    await g.tab('react'); await p.click('[data-act="cx-dir"][data-v="in"]'); await p.setViewportSize({ width: 390, height: 844 });
    await p.evaluate(() => window.scrollTo(0, 90)); await p.waitForTimeout(250);
    info.pairOps = await since(async () => { info.s04 = await g.pair('s1'); }); await g.shot('04', false);
    info.inert = await p.evaluate(() => [document.getElementById('app') ? document.getElementById('app').inert : null, document.activeElement.className, history.state && history.state.scPair ? 1 : 0]);
    await p.click('#sheet .px-s'); await p.waitForTimeout(300); info.sampleHash = await p.evaluate(() => location.hash); await p.goBack(); await p.waitForTimeout(700); info.afterSample = (await g.text('#sheet')).slice(0, 20);
    await p.click('#sheet .px-buy'); await p.waitForTimeout(700); info.confirm = (await g.text('body')).slice(0, 700); info.confirmHash = await p.evaluate(() => location.hash.replace(/sc-\w+/, 'SLUG'));
    await p.goBack(); await p.waitForTimeout(700); info.afterConfirm = (await g.text('#sheet')).slice(0, 20);
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    info.closed = await p.evaluate(() => ({ sheet: document.querySelectorAll('#sheet .sheet').length, tab: document.querySelector('[role=tab][aria-selected=true]').id, focus: document.activeElement.getAttribute('data-act'), hash: location.hash, state: !!(history.state && history.state.scPair) }));
    // 端末の戻る
    await g.pair('s1'); await p.goBack(); await p.waitForTimeout(300); info.deviceBack = await p.evaluate(() => [location.hash, document.querySelectorAll('#sheet .sheet').length, document.querySelector('[role=tab][aria-selected=true]').id]);
    info.payOps = ops.filter((o) => o === 'pair-buy').length;
    // 支払い途中・読める（買った／受け取った）
    await g.tab('mates'); info.pend = await g.pair('m3'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    info.readHref = [await p.locator(`#cx-${ID.m1} .cx-pair`).getAttribute('href'), await p.locator(`#cx-${ID.m2} .cx-pair`).getAttribute('href')].map((h) => /^#\/realpair\/[0-9a-f-]{36}$/.test(h || ''));
    info.readOps = await since(async () => { await p.click(`#cx-${ID.m2} .cx-pair`); await p.waitForTimeout(900); }); info.readBody = (await g.text('body')).slice(0, 160); await p.goBack(); await p.waitForTimeout(900); info.readBack = await p.locator('[role=tab][aria-selected=true]').innerText().catch(() => 'なし');
  }
  if (P.includes('b')) {
    const g = await open(390, 844, 2), p = g.page; await g.go();
    // 仲間限定の相手 → 05（紹介の2人目以降にいる）
    for (let i = 0; i < 3 && await p.locator(`#cx-${ID.haru}`).count() === 0; i++) await p.click('[data-act="cx-step"][data-d="1"]');
    info.s05 = await g.pair('haru'); await g.shot('05', false);
    // スターの確認（既存のシート）→ 二重に押しても1回・確定するまで「送信済み」と出さない
    await p.click('#sheet .cxb.star'); await p.waitForTimeout(300); info.starSheet = await g.text('#sheet');
    let go; setHold({ op: 'apply', p: new Promise((r) => { go = r; }) });
    info.starOps = await since(async () => { await p.evaluate(() => { const b = document.querySelector('#sheet [data-act="star-send"]'); b.click(); b.click(); }); await p.waitForTimeout(300); info.pending = await p.locator(`#cx-${ID.haru} .cxb.star`).innerText(); info.toastBefore = (await g.text('body')).includes('を伝えました'); go(); setHold(null); await p.waitForTimeout(900); });
    info.sent = await p.locator(`#cx-${ID.haru} .cxb.star`).innerText(); info.starToast = (await g.text('body')).includes('「仲良くしたい」を伝えました'); info.starHist = await p.evaluate(() => [location.hash, !!(history.state && history.state.scPair)]);
    // 通信に失敗したら元に戻る
    fail.add('apply'); await p.click(`#cx-${ID.haru} .cxb.heart`); await p.waitForTimeout(200); if (await p.locator('#sheet [data-act="heart-go"]').count()) await p.click('#sheet [data-act="heart-go"]'); await p.waitForTimeout(700); info.failBack = await p.locator(`#cx-${ID.haru} .cxb.heart`).innerText(); info.failOff = await p.locator(`#cx-${ID.haru} .cxb.heart`).isDisabled(); fail.clear();
    // 相性の状況を取れない時は購入を出さない
    fail.add('pair-quote'); info.quoteFail = await g.pair('haru'); fail.clear(); await p.click('#sheet [data-act="pair-open"]'); await p.waitForTimeout(500); info.quoteRetry = await g.text('#sheet'); await p.keyboard.press('Escape'); await p.waitForTimeout(250);
    // スターを返す → 旅の仲間
    await g.tab('react'); await p.click(`#cx-${ID.s1} .cxb.star`); await p.waitForTimeout(300); if (await p.locator('#sheet [data-act="star-reply-go"]').count()) await p.click('#sheet [data-act="star-reply-go"]'); await p.waitForTimeout(1000); info.mutual = (await g.text('body')).includes('旅の仲間になりました'); await g.shot('06-mutual', false);
    await p.evaluate(() => { const b = document.querySelector('#sheet [data-act="close-sheet"]'); if (b) b.click(); }); await p.waitForTimeout(300);
    info.matesAfter = await p.locator('#cxt-mates').innerText();
    // 送ったスターの取り消し
    p.on('dialog', (d) => d.accept()); await p.click('[data-act="cx-dir"][data-v="out"]'); await p.click(`#cx-${ID.haru} [data-act="withdraw"][data-kind="star"]`); await p.waitForTimeout(900); info.withdrawn = await p.locator(`#cx-${ID.haru} [data-act="withdraw"][data-kind="star"]`).count();
    // 紹介中の人が非公開になったら外れる
    await g.tab('intro'); row('rin').published = false; await g.go(); info.unpub = await p.locator(`#cx-${ID.rin}`).count(); info.unpubPager = (await g.text('.cx-sec:has(#cxToday)')).slice(0, 400); row('rin').published = true;
    // 取得に失敗
    fail.add('state'); await p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }); await p.waitForTimeout(100); await p.reload(); await p.waitForTimeout(1200); info.bootFail = (await g.text('body')).slice(0, 80); fail.clear();
    // 翌日は選び直す
    await g.go(); info.dayA = await p.locator('.cx-date').first().innerText(); const hist = await p.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('sc_intro_v2:')); return JSON.parse(localStorage.getItem(k)); }); info.histDay = hist.day; info.histN = hist.ids.length;
    // 見本と同じ状態の、誰もいない人・未診断の人
    as('solo'); const q = await open(390, 844, 2); await q.go(); info.empty1 = await q.text(); await q.shot('07-empty-intro', false); await q.tab('react'); info.empty2 = await q.text(); await q.shot('08-empty-react', false); await q.tab('mates'); info.empty3 = await q.text(); await q.shot('09-empty-mates', false);
    as('lim'); const l = await open(390, 844, 2); await l.go(); info.limit = await l.page.evaluate(() => [...document.querySelectorAll('#cxPanel .cx-r1 .cxb:not(.xo)')].map((b) => b.innerText + ':' + b.disabled)); info.limitNote = await l.page.locator('.cx-limit').first().innerText();
    as('plain'); const r = await open(390, 844, 2); await r.go(); info.undiag = await r.text(); const c = await r.page.locator('#cxPanel .cx-pair').count(); info.undiagRow = c; if (c) { await r.page.click('#cxPanel .cx-pair'); await r.page.waitForTimeout(600); info.undiagSheet = await r.text('#sheet'); await r.shot('10-undiagnosed', false); }
  }
  if (P.includes('c')) {
    info.width = {};
    for (const [w, h] of [[320, 640], [390, 844], [430, 932], [1280, 900]]) {
      const g = await open(w, h, w === 320 || w === 1280 ? 2 : 1); await g.go(); const o = info.width[w] = {};
      const chk = async (k) => { o[k] = [await g.over(), await g.small()]; };
      for (let i = 0; i < 3 && await g.page.locator(`#cx-${ID.haru}`).count() === 0; i++) await g.page.click('[data-act="cx-step"][data-d="1"]');
      await chk('intro'); if (w === 320 || w === 1280) await g.shot('w' + w + '-1', false); await g.tab('react'); await chk('react'); if (w === 320 || w === 1280) await g.shot('w' + w + '-2', false); await g.tab('mates'); await chk('mates'); await g.tab('react'); await g.pair('s1'); await chk('sheet'); if (w === 320 || w === 1280) await g.shot('w' + w + '-4', false);
      o.lastSeen = await g.page.evaluate(() => { document.querySelector('#sheet [data-act="close-sheet"]').click(); return 1; }); await g.page.waitForTimeout(200);
      await g.page.evaluate(() => window.scrollTo(0, 1e6)); await g.page.waitForTimeout(150); o.bottom = await g.page.evaluate(() => { const l = document.querySelector('#cxPanel').getBoundingClientRect().bottom, n = document.querySelector('.tabbar'); return n && n.offsetParent !== null || n ? Math.round(n.getBoundingClientRect().top - l) : null; });
      await g.ctx.close();
    }
  }
}

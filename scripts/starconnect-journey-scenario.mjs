// 私の旅・カードの共有・公開 URL・好きなキャラ（人物はすべて架空）。使い方は starconnect-connect-shot.mjs と同じ。CARD=カード画像（jpg）
//   PART=flow：共有の操作一式／PART=look：THEMES×幅の表示とコントラスト。X へは出ない（x.com は空のページで受ける）
import fs from 'node:fs';
export default async function ({ member, open, info, ID, row, as, db, base }) {
  const CHARS = ['カーヴェ', 'ローエン', 'アルハイゼン'], src = 'data:image/jpeg;base64,' + fs.readFileSync(process.env.CARD).toString('base64');
  for (const r of db.T.sc_profiles) r.listed = false;
  await member('me', 'Aster', { headline: '気軽に一緒に旅を。', oshi: CHARS }, { k: 1, listed: false }); await member('ot', '凪', { oshi: ['鍾離', 'タルタリヤ', 'フリーナ'] }, { k: 3, listed: false });
  for (const t of ['me', 'ot']) Object.assign(row(t).body, { setupDone: true });
  const notes = { カーヴェ: '不器用でも、人に優しいところ。', ローエン: '凛とした立ち姿が好き。', アルハイゼン: '自分の軸を曲げない生き方に憧れる。' }; row('me').body.oshiNotes = notes;
  as('me'); const W = +(process.env.W || 390), g = await open(W, 844, +(process.env.SCALE || 1)), p = g.page;
  await g.ctx.route(/^https:\/\/x\.com\//, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'x' }));
  const card = (names, name = 'Aster') => p.evaluate(([n, s, nm]) => { localStorage.setItem('ed_traveler_card_preview_v1', JSON.stringify({ sig: JSON.stringify({ name: nm, oshi: n, favorites: ['hydro'], accent: 'auto' }), st: '', src: s })); }, [names, src, name]);
  const me = async (sel = '.cs') => { await p.goto(`${base}/seien.html?r=${Math.random()}#/me`, { waitUntil: 'load' }); await p.waitForSelector(sel, { timeout: 12000 }); await p.waitForTimeout(350); };
  const over = () => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const shot = async (n, sel, h) => { if (!sel) { await p.waitForTimeout(600); return g.shot(n, false); } await p.evaluate(([q]) => { document.querySelector(q).scrollIntoView({ block: 'start' }); scrollBy(0, -70); }, [sel]); await p.waitForTimeout(150); return g.shot(n, false); };
  await me('.v63-h'); await card(CHARS); await me();
  if (process.env.PART === 'look') {
    info.look = {};
    for (const th of (process.env.THEMES || 'night').split(',')) {
      row('me').body.design = { theme: ['night', 'silver'].includes(th) ? th : 'element' }; if (!['night', 'silver'].includes(th)) row('me').body.cardElement = th;
      row('me').body.oshi = ['ディルック', 'タルタリヤ', '甘雨']; row('me').body.oshiNotes = { ディルック: '長い理由。'.repeat(24), 甘雨: '' }; await me();
      info.look[th] = await p.evaluate(() => {
        const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        const px = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
        const bgOf = (e) => { const st = []; for (; e; e = e.parentElement) { const c = px(getComputedStyle(e).backgroundColor); if (c[3]) st.push(c); if (c[3] === 255) break; } let o = [0, 0, 0]; st.reverse().forEach((c) => { const a = c[3] / 255; o = o.map((v, i) => v * (1 - a) + c[i] * a); }); return o; };
        const lum = (c) => c.slice(0, 3).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
        const cr = (a, b) => { const x = lum(a), y = lum(b); return +((Math.max(x, y) + .05) / (Math.min(x, y) + .05)).toFixed(1); };
        const li = document.querySelector('.favA-i'), n = li.querySelector('.favA-n'), bg = bgOf(n), out = {};
        for (const k of ['pyro', 'hydro', 'cryo', 'electro', 'anemo', 'geo', 'dendro']) { li.dataset.fe = k; out[k] = cr(px(getComputedStyle(n).color), bg); }
        li.dataset.fe = 'pyro';
        const t = (q) => { const e = document.querySelector(q); return e ? cr(px(getComputedStyle(e).color), bgOf(e)) : null; };
        return { min: Math.min(...Object.values(out)), url: t('.cs-u'), id: t('.cs-u b'), copy: t('.cs-cp'), why: t('.favA-i p'), x: t('.cs-x'), over: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      });
      await p.evaluate(() => { document.body.style.zoom = 1; document.documentElement.style.fontSize = ''; }); await shot(`look-${th}-${W}`, '#pf-record');
      // 文字の拡大（200%）：共有の行と好きなキャラの文字だけを2倍にして、はみ出しと切れを見る
      info.look[th].big = await p.evaluate(() => { document.querySelectorAll('.cs *, .favA *').forEach((e) => { e.dataset.fs = parseFloat(getComputedStyle(e).fontSize) * 2; }); document.querySelectorAll('[data-fs]').forEach((e) => { e.style.fontSize = e.dataset.fs + 'px'; }); const cut = [...document.querySelectorAll('.cs *, .favA *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && e.clientWidth).map((e) => e.className || e.tagName); return [document.documentElement.scrollWidth - document.documentElement.clientWidth, cut]; });
    }
    await g.ctx.close(); return;
  }
  const pid = () => (db.T.sc_public_ids.find((x) => x.profile_id === ID.me) || {}).code;
  info.pid = pid(); info.rowUrl = await p.locator('.card-wrap .cs-u, .card-wrap .cs-cp').count(); const menu = async () => { await p.click('[data-act="card-menu"]'); await p.waitForSelector('#sheet .cs-url'); }; await menu(); info.url = await p.innerText('.cs-u'); info.over = { me: await over() };
  info.size = await p.evaluate(() => { const b = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }; const f = b('.card-wrap .cover-card img'), x = b('.cs-x'), d = b('.cs-dl'), c = b('.cs-cp'); return { gapTop: x[1] - f[1] - f[3], x, d, gap: d[0] - x[0] - x[2], copy: c, icon: b('.favA-ic') }; });
  await shot('01-journey', '#pf-journey'); await shot('02-fav', '.favA');
  // コピー：成功／拒否
  await p.evaluate(() => { window.__c = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => (window.__no ? Promise.reject(new Error('no')) : (window.__c.push(t), Promise.resolve())) } }); });
  await p.click('.cs-url .cs-cp'); info.copied = await p.evaluate(() => window.__c); await p.evaluate(() => { window.__no = true; }); await p.click('.cs-url .cs-cp'); await p.waitForSelector('.cs-full'); info.copyFail = await p.inputValue('.cs-full'); await p.evaluate(() => { window.__no = false; });
  // 共有：開く → 書き換える → 閉じる → 残っている → 保存して X（保存1回・画面1つ）
  let dl = 0; p.on('download', () => { dl++; }); const popup = []; g.ctx.on('page', (w) => popup.push(w));
  await p.click('[data-act="share-x"]'); await p.waitForSelector('[data-act="cs-go"]:not([disabled])'); info.text = await p.inputValue('#csPost'); await shot('03-share'); info.over.sheet = await over();
  await p.fill('#csPost', info.text + '\n編集 & 50% #テスト'); await p.click('.cs-close'); info.back = await p.evaluate(() => location.hash); await p.click('[data-act="share-x"]'); await p.waitForSelector('[data-act="cs-go"]:not([disabled])'); info.keep = (await p.inputValue('#csPost')).endsWith('編集 & 50% #テスト');
  await p.evaluate(() => { const b = document.querySelector('[data-act="cs-go"]'); b.click(); b.click(); }); await p.waitForTimeout(900);
  const u = popup[0] && new URL(popup[0].url()); info.x = u && { n: popup.length, dl, at: u.origin + u.pathname, keys: [...u.searchParams.keys()], same: u.searchParams.get('text') === await p.inputValue('#csPost') };
  info.after = (await p.innerText('#csAct')).replace(/\s+/g, ' '); await shot('04-after'); info.uploaded = !!row('me').card_image_path;
  // 別の端末（この端末にカードの控えが無い）：保存した時の名前を使う
  await p.evaluate(() => localStorage.removeItem('ed_traveler_card_preview_v1')); await me(); await p.click('[data-act="share-x"]'); await p.waitForSelector('#csPost'); info.otherDevice = (await p.inputValue('#csPost')).split('\n')[2]; row('me').body.cardOshi = undefined; await me(); await p.click('[data-act="share-x"]'); await p.waitForSelector('#csPost'); info.oldCard = (await p.inputValue('#csPost')).split('\n')[2]; await card(CHARS);
  // 外の画面を開けない → 「Xを開く」が残る・保存し直さない
  await me(); await p.evaluate(() => { window.open = () => null; }); await p.click('[data-act="share-x"]'); await p.waitForSelector('[data-act="cs-go"]:not([disabled])'); dl = 0; await p.click('[data-act="cs-go"]'); await p.waitForTimeout(300); await p.click('[data-act="cs-open"]'); await p.waitForTimeout(300); info.blocked = [dl, await p.locator('[data-act="cs-open"]').count()];
  // 画像の用意に失敗 → 進まない
  await me(); await p.evaluate(() => { window.__a = window.atob; window.atob = () => { throw new Error('x'); }; window.__o = 0; window.open = () => { window.__o++; return null; }; }); await p.click('[data-act="share-x"]'); await p.waitForSelector('[data-act="cs-retry"]'); await shot('05-error');
  info.err = [(await p.innerText('#csAct')).replace(/\s+/g, ' '), await p.evaluate(() => window.__o)]; await p.evaluate(() => { window.atob = window.__a; }); await p.click('[data-act="cs-retry"]'); await p.waitForSelector('[data-act="cs-go"]:not([disabled])'); info.retry = true;
  // 推し 0・1 名
  for (const n of [[], ['ミティヤ']]) { await card(n); await me(); await p.click('[data-act="share-x"]'); await p.waitForSelector('#csPost'); (info.names = info.names || []).push((await p.inputValue('#csPost')).split('\n').slice(0, 5).join('|')); }
  // 公開確認・ほかの人のページには出さない
  await me(); await p.locator('[data-act="preview-public"]').first().click(); await p.waitForTimeout(400); info.preview = [await p.locator('.cs').count(), await p.locator('.favA-i').count()];
  await p.goto(`${base}/seien.html?r=2#/p/${row('ot').slug}`, { waitUntil: 'load' }); await p.waitForSelector('.favA'); info.other = [await p.locator('.cs').count(), await p.innerText('.favA')];
  as('ot'); await me(); const op = db.T.sc_public_ids.find((x) => x.profile_id === ID.ot).code; info.two = op !== pid();
  as('me'); await p.goto(`${base}/seien.html?r=3#/p/${op}`, { waitUntil: 'load' }); await p.waitForSelector('.favA'); info.byShort = [/凪/.test(await p.innerText('body')), await p.locator('.cs').count()];
  // 非公開・カードなし
  row('me').published = false; await me(); info.unpub = (await p.innerText('.cs')).replace(/\s+/g, ' '); await shot('06-unpub', '#pf-record'); await p.click('[data-act="share-x"]'); await p.waitForSelector('#csPost'); info.unpubText = await p.inputValue('#csPost');
  await p.evaluate(() => localStorage.removeItem('ed_traveler_card_preview_v1')); row('me').card_image_path = null; row('me').body.media = undefined; await me(); info.none = (await p.innerText('.cs')).replace(/\s+/g, ' ');
  await g.ctx.close();
}

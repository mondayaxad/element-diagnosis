#!/usr/bin/env node
// 試作の検証（Playwright・Chromium）。node tests/check.mjs  （先に node build.mjs）
//   ・全ページ × 幅 375/390/768/1440：横スクロール・コンソールエラー・h1・noindex・title/description/canonical・画像の代替テキスト
//   ・内部リンク（全ページの a[href^="/"]・#見出し）が 200 で開けるか。外部リンクは開かない（送り先の一覧だけ）
//   ・外部への通信が 0 件か（127.0.0.1 以外へのリクエストは止めて記録）
//   ・キーボード：本文へ移動、フォーカスの見え方、モバイルメニュー（開く・Esc・フォーカスの戻り・閉じ込め）
//   ・書庫：検索・カテゴリー・ページ送り・URL 同期・戻る・下書きの除外／診断：35タイプの絞り込み
//   ・色のコントラスト（WCAG 2.x の計算）
//   ・v2.6：HOME のファーストビュー（二つの診断）・表示演出の安全性（JS なし・動きを減らす・# リンク・キーボード・印刷・スクロール）
//          ・記事の公開管理（sample／approved／draft・本番ビルドの検査）・記事 0/1/12/100/500 件・リンク先の検証・JSON-LD のエスケープ
//          ・棚（カテゴリー）ページ・記事の OGP 画像・サービスの5領域と「受付準備中」
//   ・v2.8：TOP の二つの無料診断カード（説明・無料・「無料で診断する →」）・星縁の見せ場と紹介ページ（見本・項目・公開状況）
//   結果：docs/TEST_RESULTS.md と tests/results.json、スクリーンショット：screenshots/
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { loadChromium } = await import(path.join(ROOT, 'tools/playwright.mjs'));
const { chromium, version: PW_VERSION } = loadChromium();
const { start } = await import(path.join(ROOT, 'serve.mjs'));
const srv = await start(0);
const BASE = `http://127.0.0.1:${srv.address().port}`;
const SHOTS = path.join(ROOT, 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });
const pagesMeta = JSON.parse(fs.readFileSync(path.join(ROOT, 'site/pages.json'), 'utf8'));
const urlOf = (file) => '/' + file.replace(/index\.html$/, '').replace(/\.html$/, '');
const PAGES = pagesMeta.pages.filter((p) => p.file !== '404.html').map((p) => urlOf(p.file));
const results = [];
const rec = (group, name, ok, detail = '') => { results.push({ group, name, status: ok === null ? '未実施' : ok ? '成功' : '失敗', detail }); if (ok === false) console.log('✗', group, name, detail); };

const browser = await chromium.launch();
const blocked = [];
async function newPage(width, dpr = 1, extra = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 700 ? 844 : 900 }, deviceScaleFactor: dpr, locale: 'ja-JP', ...extra });
  await ctx.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.hostname !== '127.0.0.1') { blocked.push(u.href); return r.abort(); } return r.continue(); });
  const pg = await ctx.newPage();
  pg._errors = [];
  pg.on('console', (m) => { if (m.type() === 'error') pg._errors.push(m.text()); });
  pg.on('pageerror', (e) => pg._errors.push(String(e)));
  return pg;
}

// ---- 1. 全ページ × 幅 ----
const internal = new Set(); const external = new Map(); const hashes = [];
for (const width of [375, 390, 768, 1440]) {
  const pg = await newPage(width);
  for (const u of PAGES) {
    pg._errors.length = 0;
    const res = await pg.goto(BASE + u, { waitUntil: 'load' });
    const info = await pg.evaluate(() => ({
      sw: document.documentElement.scrollWidth, iw: window.innerWidth,
      wide: Array.from(document.querySelectorAll('body *')).filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > window.innerWidth + 1 && !e.closest('.table-scroll,.hero-chart,.mnav,.visually-hidden,.skip'); }).slice(0, 3).map((e) => e.tagName + '.' + e.className),
      h1: document.querySelectorAll('h1').length,
      h1Left: (() => { const h = document.querySelector('h1'); return h ? Math.round(h.getBoundingClientRect().left) : -1; })(),
      crumbLeft: (() => { const c = document.querySelector('.crumbs ol'); return c ? Math.round(c.getBoundingClientRect().left) : null; })(),
      robots: (document.querySelector('meta[name=robots]') || {}).content || '',
      title: document.title, desc: (document.querySelector('meta[name=description]') || {}).content || '',
      canonical: (document.querySelector('link[rel=canonical]') || {}).href || '',
      imgNoAlt: Array.from(document.images).filter((i) => !i.hasAttribute('alt')).length,
      svgUnlabeled: Array.from(document.querySelectorAll('svg')).filter((s) => s.getAttribute('aria-hidden') !== 'true' && !s.querySelector('title') && !s.getAttribute('aria-label')).length,
      links: Array.from(document.querySelectorAll('a[href]')).map((a) => a.getAttribute('href')),
      ids: Array.from(document.querySelectorAll('[id]')).map((e) => e.id),
      emptyLinks: Array.from(document.querySelectorAll('a[href]')).filter((a) => !(a.innerText || '').trim() && !a.getAttribute('aria-label')).length,
      smallTargets: Array.from(document.querySelectorAll('button, .chip, .btn, .menu-btn')).filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 40 || r.width < 40); }).length,
    }));
    const where = `${u} @${width}px`;
    rec('表示', `${where} 応答200`, res.status() === 200, String(res.status()));
    rec('表示', `${where} 横スクロールなし`, info.sw <= info.iw + 1 && !info.wide.length, `scrollWidth ${info.sw} / 幅 ${info.iw}${info.wide.length ? '｜はみ出し ' + info.wide.join(', ') : ''}`);
    rec('表示', `${where} 見出し・パンくずの左の余白 ${width < 768 ? 16 : 32}px 以上`, info.h1Left >= (width < 768 ? 16 : 32) && (info.crumbLeft === null || info.crumbLeft >= (width < 768 ? 16 : 32)), `h1 ${info.h1Left}px・パンくず ${info.crumbLeft}px`);
    rec('表示', `${where} コンソールエラーなし`, pg._errors.length === 0, pg._errors.slice(0, 2).join(' | '));
    if (width === 390) {
      rec('構造', `${u} h1 が1つ`, info.h1 === 1, `h1=${info.h1}`);
      rec('構造', `${u} noindex`, /noindex/.test(info.robots), info.robots);
      rec('構造', `${u} title・description・canonical`, !!(info.title && info.desc && info.canonical), `${info.title.slice(0, 30)}…`);
      rec('構造', `${u} 画像の代替テキスト・装飾SVG`, info.imgNoAlt === 0 && info.svgUnlabeled === 0, `alt なし ${info.imgNoAlt}・名前なし SVG ${info.svgUnlabeled}`);
      rec('構造', `${u} 名前のないリンクなし`, info.emptyLinks === 0, String(info.emptyLinks));
      rec('構造', `${u} 押せる部品の大きさ40px以上`, info.smallTargets === 0, `40px 未満 ${info.smallTargets}件`);
      for (const h of info.links) {
        if (h.startsWith('#')) hashes.push({ page: u, id: h.slice(1), ids: info.ids });
        else if (h.startsWith('/')) internal.add(h.split('#')[0]);
        else if (/^https?:/.test(h)) { const host = new URL(h).host; external.set(host, (external.get(host) || 0) + 1); }
      }
    }
  }
  await pg.context().close();
}

// ---- 2. 内部リンク・見出しへのリンク ----
for (const h of [...internal].sort()) {
  const r = await fetch(BASE + h);
  rec('リンク', `内部 ${h}`, r.status === 200, String(r.status));
}
const badHash = hashes.filter((x) => !x.ids.includes(decodeURIComponent(x.id)));
rec('リンク', `ページ内リンク（#）${hashes.length}件の行き先`, badHash.length === 0, badHash.slice(0, 3).map((x) => x.page + '#' + x.id).join(', '));
const allowedHosts = ['element-diagnosis-five.vercel.app', 'x.com', 'note.com'];
rec('リンク', '外部リンクの送り先が確認済みのものだけ', [...external.keys()].every((h) => allowedHosts.includes(h)), [...external].map(([h, n]) => `${h}（${n}）`).join('、'));
const r404 = await fetch(BASE + '/no-such-page/');
rec('リンク', '存在しない URL は 404 と案内ページ', r404.status === 404 && (await r404.text()).includes('ページが見つかりません'), String(r404.status));
const draft = pagesMeta.drafts[0];
const rd = await fetch(BASE + `/archive/${draft}/`);
rec('記事', `下書き（${draft}）のページは生成されない`, rd.status === 404, String(rd.status));
const sm = fs.readFileSync(path.join(ROOT, 'site/sitemap.prototype.xml'), 'utf8');
rec('記事', '下書きはサイトマップに出ない・公開記事は全件', !sm.includes(draft) && pagesMeta.pages.filter((p) => p.file.startsWith('archive/') && p.file !== 'archive/index.html').every((p) => sm.includes(urlOf(p.file))), '');
rec('記事', 'robots.txt は全体を Disallow', fs.readFileSync(path.join(ROOT, 'site/robots.txt'), 'utf8').includes('Disallow: /'), '');

// ---- 3. キーボード・モバイルメニュー ----
{
  const pg = await newPage(390);
  await pg.goto(BASE + '/');
  await pg.keyboard.press('Tab');
  const skip = await pg.evaluate(() => ({ cls: document.activeElement.className, top: document.activeElement.getBoundingClientRect().top }));
  rec('キーボード', '最初の Tab で「本文へ移動」が見える', skip.cls === 'skip' && skip.top >= 0, JSON.stringify(skip));
  await pg.keyboard.press('Enter');
  rec('キーボード', '「本文へ移動」で main へ', await pg.evaluate(() => location.hash === '#main'), '');
  await pg.goto(BASE + '/');
  for (let i = 0; i < 5; i++) await pg.keyboard.press('Tab'); // 本文へ移動・ロゴ・CONTACT・MY PAGE・メニュー
  const f = await pg.evaluate(() => { const e = document.activeElement; const s = getComputedStyle(e); return { tag: e.tagName, menu: e.hasAttribute('data-menu-open'), outline: s.outlineStyle, w: s.outlineWidth }; });
  rec('キーボード', 'Tab でメニューボタンへ・フォーカス枠が見える', f.menu && f.outline !== 'none' && f.w !== '0px', JSON.stringify(f));
  await pg.keyboard.press('Enter');
  const open = await pg.evaluate(() => ({ hidden: document.getElementById('mnav').hidden, exp: document.querySelector('[data-menu-open]').getAttribute('aria-expanded'), focusClose: document.activeElement.hasAttribute('data-menu-close') }));
  rec('キーボード', 'Enter でメニューが開き、閉じるボタンにフォーカス', !open.hidden && open.exp === 'true' && open.focusClose, JSON.stringify(open));
  await pg.screenshot({ path: path.join(SHOTS, 'mobile-menu-390.jpg'), type: 'jpeg', quality: 72 });
  await pg.keyboard.press('Shift+Tab');
  rec('キーボード', 'メニューの中でフォーカスが循環する（Shift+Tab で最後へ）', await pg.evaluate(() => !!document.activeElement.closest('#mnav')), '');
  await pg.keyboard.press('Escape');
  const closed = await pg.evaluate(() => ({ hidden: document.getElementById('mnav').hidden, back: document.activeElement.hasAttribute('data-menu-open') }));
  rec('キーボード', 'Esc で閉じてメニューボタンにフォーカスが戻る', closed.hidden && closed.back, JSON.stringify(closed));
  // メニューから全ページへ行けるか
  await pg.click('[data-menu-open]');
  const mlinks = await pg.$$eval('#mnav nav a', (as) => as.map((a) => a.getAttribute('href')));
  rec('導線', 'スマホのメニューから全ページへ（HOME〜ABOUT・CONTACT・MY PAGE）', ['/', '/diagnosis/', '/archive/', '/service/', '/about/', '/contact/', '/mypage/'].every((h) => mlinks.includes(h)), mlinks.join(' '));
  await pg.context().close();
  const pd = await newPage(1440);
  await pd.goto(BASE + '/');
  const nav = await pd.$$eval('.gnav a', (as) => as.map((a) => a.getAttribute('href')));
  rec('導線', 'PC のヘッダーから全ページへ（CONTACT・MY PAGE はボタン）', ['/', '/diagnosis/', '/archive/', '/service/', '/about/'].every((h) => nav.includes(h)) && !nav.includes('/tools/') && (await pd.getAttribute('.site-header .btn-contact', 'href')) === '/contact/' && !!(await pd.$('.btn-mypage')), nav.join(' '));
  await pd.click('.site-header .btn-contact');
  rec('導線', 'ヘッダーの CONTACT でお問い合わせへ移動', pd.url().endsWith('/contact/'), pd.url().replace(BASE, ''));
  await pd.context().close();
}

// ---- 4. 主要導線 ----
{
  const pg = await newPage(390);
  await pg.goto(BASE + '/');
  const fv = await pg.evaluate(() => { const a = document.querySelector('.dcard'); const r = a.getBoundingClientRect(); return { top: r.top, h: innerHeight, href: a.getAttribute('href') }; });
  rec('導線', 'HOME：元素診断の入口がスマホのファーストビューに入る', fv.top < fv.h - 80, `入口の上端 ${Math.round(fv.top)}px / 画面 ${fv.h}px → ${fv.href}`);
  await pg.click('a[href="/diagnosis/"] >> nth=0').catch(() => pg.goto(BASE + '/diagnosis/'));
  await pg.goto(BASE + '/diagnosis/');
  const diagLinks = await pg.$$eval('a', (as) => as.map((a) => a.href));
  rec('導線', '診断 → 既存の元素診断・邪眼診断（本番の入口）へのリンク', diagLinks.includes('https://element-diagnosis-five.vercel.app/') && diagLinks.includes('https://element-diagnosis-five.vercel.app/jagan/'), '');
  const vis = async () => pg.$$eval('#types-grid [data-type-el]', (c) => c.filter((x) => !x.hidden).length);
  rec('導線', '診断：35タイプが35件', (await vis()) === 35, String(await vis()));
  await pg.click('[data-type-filter] button[data-el="py"]');
  rec('導線', '診断：元素「炎」で5件に絞れる', (await vis()) === 5, String(await vis()));
  await pg.click('[data-type-filter] button[data-el="all"]');
  rec('導線', '診断：「すべて」で35件に戻る', (await vis()) === 35, '');
  const typeHrefs = await pg.$$eval('#types-grid a', (as) => as.map((a) => a.getAttribute('href')));
  const sitemapCodes = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/types.json'), 'utf8')).types.map((t) => `https://element-diagnosis-five.vercel.app/type/${t.code}`);
  rec('導線', '診断：35タイプのリンク先が本番の正規 URL（/type/コード）と一致', typeHrefs.length === 35 && typeHrefs.every((h) => sitemapCodes.includes(h)), '');
  // 書庫
  await pg.goto(BASE + '/archive/');
  const items = () => pg.$$eval('[data-archive-list] .a-item a', (a) => a.length);
  const count = () => pg.$eval('[data-archive-count]', (e) => e.textContent);
  rec('書庫', '一覧：12件ずつ（12件・1ページ・ページ送りなし）', (await items()) === 12 && (await count()).includes('12件') && (await count()).includes('1 / 1') && (await pg.$$('[data-archive-pager] button')).length === 0, await count());
  const order = await pg.evaluate(() => { const y = (q) => document.querySelector(q).getBoundingClientRect().top + scrollY; return { search: y('[data-archive-search]'), chips: y('.cat-chips'), feat: y('[data-featured]'), list: y('[data-archive-list]'), n: document.querySelectorAll('[data-featured] .story').length }; });
  const chipN = await pg.$$eval('.cat-chips .chip .n', (ns) => ns.map((n) => n.textContent));
  rec('書庫', 'カテゴリーの件数は単位つき（すべて 12件・各棚の件数）', JSON.stringify(chipN) === JSON.stringify(['12件', '2件', '3件', '3件', '2件', '2件']), chipN.join(' '));
  rec('書庫', '検索とカテゴリーが注目記事・一覧より上、注目は3件', order.search < order.feat && order.chips < order.feat && order.feat < order.list && order.n === 3, JSON.stringify(order));
  const pv = await newPage(1440);
  await pv.goto(BASE + '/archive/');
  const fr = await pv.evaluate(() => { const c = Array.from(document.querySelectorAll('[data-featured] .story')).map((e) => e.getBoundingClientRect()); return { tops: c.map((r) => Math.round(r.top)), hs: c.map((r) => Math.round(r.height)), searchTop: Math.round(document.querySelector('[data-archive-search]').getBoundingClientRect().top), h: innerHeight }; });
  rec('書庫', 'PC：注目の記事は横一列（高さがそろい、大きな空白なし）・検索が最初の画面に入る', new Set(fr.tops).size === 1 && Math.max(...fr.hs) - Math.min(...fr.hs) <= 2 && Math.max(...fr.hs) < 520 && fr.searchTop < fr.h, JSON.stringify(fr));
  await pv.context().close();
  await pg.click('[data-cat="DELUSION"]');
  rec('書庫', 'カテゴリー DELUSION で2件・絞り込み中は注目の記事を隠す', (await items()) === 2 && pg.url().includes('cat=DELUSION') && (await pg.$eval('[data-featured]', (e) => e.hidden)), await count());
  await pg.goBack();
  rec('書庫', 'ブラウザの「戻る」で絞り込み前に戻る（注目の記事も戻る）', (await items()) === 12 && !(await pg.$eval('[data-featured]', (e) => e.hidden)), await count());
  await pg.click('[data-cat="DELUSION"]');
  await pg.click('[data-cat=""]');
  await pg.fill('#archive-q', 'big five');
  rec('書庫', '検索「big five」（大文字小文字を区別しない）で該当記事', (await items()) >= 1 && (await pg.$$eval('[data-archive-list] .a-title', (t) => t.map((x) => x.textContent))).some((t) => t.includes('Big Five')), await count());
  await pg.fill('#archive-q', 'zzzz存在しない');
  rec('書庫', '該当なしの案内', (await items()) === 0 && (await pg.$('.empty')) !== null, await count());
  await pg.goto(BASE + '/archive/?cat=SELF');
  rec('書庫', 'URL（?cat=SELF）から直接開ける', (await items()) === 2, await count());
  const listSlugs = await pg.evaluate(() => JSON.parse(document.getElementById('archive-data').textContent).articles.map((a) => a.slug));
  rec('書庫', '下書きは一覧のデータに入らない', !listSlugs.includes(pagesMeta.drafts[0]), '');
  const sampleBadges = await pg.evaluate(() => ({ rows: document.querySelectorAll('[data-archive-list] .a-item').length, badges: document.querySelectorAll('[data-archive-list] .badge-sample').length, st: JSON.parse(document.getElementById('archive-data').textContent).articles.map((a) => a.status) }));
  rec('公開管理', '記事は status: approved（2026-12-17 正式記事に承認）・一覧に SAMPLE の表示なし', sampleBadges.st.length === 12 && sampleBadges.st.every((x) => x === 'approved') && sampleBadges.badges === 0, JSON.stringify({ rows: sampleBadges.rows, badges: sampleBadges.badges }));
  await pg.goto(BASE + '/archive/category/delusion/');
  const cp = await pg.evaluate(() => ({ h1: document.querySelector('h1').textContent, n: document.querySelectorAll('.articles .a-item').length, ld: Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((x) => JSON.parse(x.textContent)['@type']), canon: document.querySelector('link[rel=canonical]').href }));
  rec('書庫', '棚のページ（/archive/category/delusion/）：見出し・2件・CollectionPage・canonical', cp.h1 === '邪眼と影' && cp.n === 2 && cp.ld.includes('CollectionPage') && cp.canon.endsWith('/archive/category/delusion/'), JSON.stringify(cp));
  const cats = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/site.json'), 'utf8')).archiveCategories.map((c) => c.key.toLowerCase());
  rec('書庫', '棚のページ5つがサイトマップに入る', cats.every((c) => fs.readFileSync(path.join(ROOT, 'site/sitemap.prototype.xml'), 'utf8').includes(`/archive/category/${c}/`)), '');
  await pg.goto(BASE + '/archive/big-five-basics/');
  const crumb = await pg.$$eval('.crumbs a', (as) => as.map((a) => a.getAttribute('href')));
  rec('書庫', '記事のパンくず・カテゴリーのリンクが棚のページへ', crumb.includes('/archive/category/psychology/') && (await pg.$eval('.article-head .a-meta a', (a) => a.getAttribute('href'))) === '/archive/category/psychology/', crumb.join(' '));
  const ogs = pagesMeta.pages.filter((x) => /^archive\/[a-z0-9-]+\/index\.html$/.test(x.file) && !x.file.startsWith('archive/category/')).map((x) => { const h = fs.readFileSync(path.join(ROOT, 'site', x.file), 'utf8'); const m = h.match(/property="og:image" content="([^"]+)"/); return m ? m[1] : ''; });
  rec('OGP', `記事 ${ogs.length}件それぞれに専用の OGP 画像（1200×630、ファイルあり）`, ogs.length === 12 && ogs.every((u) => /\/assets\/ogp\/archive\/[a-z0-9-]+\.jpg$/.test(u) && fs.existsSync(path.join(ROOT, 'site', new URL(u).pathname))), ogs[0]);
  await pg.goto(BASE + '/archive/');
  await pg.click('[data-archive-list] .a-item a >> nth=0');
  await pg.waitForLoadState('load');
  const art = await pg.evaluate(() => ({ toc: document.querySelectorAll('.toc li').length, src: !!document.querySelector('.sources'), next: !!document.querySelector('.next-step a'), crumbs: document.querySelectorAll('.crumbs li').length, ld: Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((s) => JSON.parse(s.textContent)['@type']) }));
  rec('書庫', '一覧 → 記事：目次・根拠欄・診断への導線・パンくず・構造化データ', art.toc > 0 && art.src && art.next && art.crumbs === 4 && art.ld.includes('Article') && art.ld.includes('BreadcrumbList'), JSON.stringify(art));
  await pg.goto(BASE + '/archive/types-map-35/');
  const tl = await pg.$$eval('.related a.chip', (as) => as.map((a) => a.getAttribute('href')));
  rec('導線', '記事 → タイプ解説（本番 /type/…）への案内', tl.length > 0 && tl.every((h) => /\/type\/[a-z]{4}$/.test(h)), tl.join(' '));
  const rt = await pg.goto(BASE + '/tools/');
  const toolLinks = await pg.goto(BASE + '/').then(() => pg.$$eval('a[href^="/tools"]', (a) => a.length));
  rec('導線', 'ツール：初期は非公開（ページなし・リンクなし・サイトマップなし）', rt.status() === 404 && toolLinks === 0 && !fs.readFileSync(path.join(ROOT, 'site/sitemap.prototype.xml'), 'utf8').includes('/tools/'), `status ${rt.status()}・リンク ${toolLinks}`);
  await pg.goto(BASE + '/service/');
  const svc = await pg.evaluate(() => ({ prices: Array.from(document.querySelectorAll('.product .price')).map((p) => p.firstChild.textContent.trim()), buyLinks: Array.from(document.querySelectorAll('.product a')).filter((a) => !/sample/.test(a.href)).length, disabled: document.querySelectorAll('.product [aria-disabled="true"]').length }));
  rec('導線', 'サービス：価格（¥1,000×3・¥3,000×2）・購入ボタンは無効・サンプルだけリンク', JSON.stringify(svc.prices) === JSON.stringify(['¥1,000', '¥3,000', '¥1,000', '¥1,000', '¥3,000']) && svc.buyLinks === 0 && svc.disabled === 5, JSON.stringify(svc));
  const offers = await pg.$$eval('.offer', (os) => os.map((o) => ({ id: o.id, href: o.querySelector('.o-cta').getAttribute('href') })));
  rec('導線', 'サービス：相談・依頼9件、それぞれ問い合わせ（項目つき）へ', offers.length === 9 && offers.every((o) => o.href === `/contact/?type=${o.id}#contact-form`), offers.map((o) => o.id).join(' '));
  const dom = await pg.evaluate(() => ({ idx: Array.from(document.querySelectorAll('.svc-index a')).map((a) => a.getAttribute('href')), groups: Object.fromEntries(['personal', 'creator', 'venture', 'people', 'partnership'].map((g) => [g, Array.from(document.querySelectorAll(`#g-${g} .offer`)).map((o) => o.id)])), terms: Array.from(document.querySelectorAll('.offer')).map((o) => ({ badge: !!Array.from(o.querySelectorAll('.badge')).find((b) => b.textContent === '受付準備中'), price: Array.from(o.querySelectorAll('.o-spec div')).find((d) => d.querySelector('dt').textContent === '料金').querySelector('dd').textContent })) }));
  rec('サービス', '6つの分類（診断・自己理解／個人相談／クリエイター支援／AI・事業開発／組織・人材支援／執筆・パートナーシップ）に分かれている', JSON.stringify(dom.idx) === JSON.stringify(['#reports', '#g-personal', '#g-creator', '#g-venture', '#g-people', '#g-partnership']) && JSON.stringify(dom.groups) === JSON.stringify({ personal: ['counseling'], creator: ['streamer'], venture: ['ai', 'bizdev'], people: ['labor', 'org'], partnership: ['writing', 'collab', 'sponsor'] }), JSON.stringify(dom.groups));
  const cnt = await pg.$$eval('.svc-index .c', (cs) => cs.map((c) => c.textContent));
  rec('サービス', '目次の件数は単位つき（レポート 5件・サービス 1/1/2/2/3件）', JSON.stringify(cnt) === JSON.stringify(['レポート 5件', 'サービス 1件', 'サービス 1件', 'サービス 2件', 'サービス 2件', 'サービス 3件']), cnt.join('／'));
  rec('サービス', '相談・依頼9件すべてに「受付準備中」と料金「未確定」', dom.terms.length === 9 && dom.terms.every((t) => t.badge && t.price.includes('未確定')), JSON.stringify(dom.terms[0]));
  const holeFn = () => ['.svc-index', '.products'].map((q) => { const g = document.querySelector(q); const gr = g.getBoundingClientRect(); const kids = Array.from(g.children).map((c) => c.getBoundingClientRect()); const bottom = Math.max(...kids.map((r) => r.bottom)); const lastRow = kids.filter((r) => Math.abs(r.bottom - bottom) < 2); return Math.round(gr.right - 1 - Math.max(...lastRow.map((r) => r.right))); });
  const holes = {};
  for (const w of [390, 768, 1024, 1440]) { const hp = await newPage(w); await hp.goto(BASE + '/service/'); holes[w] = await hp.evaluate(holeFn); await hp.context().close(); }
  rec('サービス', '目次・レポートの格子に空きのマスがない（390・768・1024・1440px）', Object.values(holes).flat().every((h) => h <= 2), JSON.stringify(holes));
  // お問い合わせ
  await pg.click('#ai .o-cta');
  await pg.waitForLoadState('load');
  rec('問い合わせ', 'サービスから来ると項目が選ばれている（AIコンサルティング）', await pg.evaluate(() => (document.querySelector('input[name="type"]:checked') || {}).value === 'ai'), pg.url().replace(BASE, ''));
  await pg.goto(BASE + '/contact/');
  const labels = await pg.$$eval('.cform .field > label, .cform .field > legend', (l) => l.map((x) => x.firstChild.textContent.trim()));
  const types = await pg.$$eval('input[name="type"] + span', (s) => s.map((x) => x.textContent));
  rec('問い合わせ', '項目（お名前・団体名・メール・電話・問い合わせ項目・内容）と11の選択肢', JSON.stringify(labels) === JSON.stringify(['お名前', '団体名', 'メールアドレス', '電話番号', '問い合わせ項目', 'お問い合わせ内容']) && types.length === 11 && types[0] === '元素診断・邪眼診断' && types[10] === 'スポンサー', labels.join('・') + '｜' + types.length);
  await pg.click('.cform button[type="submit"]');
  const e1 = await pg.evaluate(() => ({ errs: document.querySelectorAll('.field.is-error').length, sum: !document.querySelector('.err-summary').hidden, focus: document.activeElement.id, confirm: !document.querySelector('[data-confirm]').hidden }));
  rec('問い合わせ', '空のまま「確認」→ 必須4項目のエラー・最初の欄にフォーカス・先へ進まない', e1.errs === 4 && e1.sum && e1.focus === 'cf-name' && !e1.confirm, JSON.stringify(e1));
  await pg.fill('#cf-name', 'テスト 太郎'); await pg.fill('#cf-email', 'not-an-email'); await pg.check('input[name="type"][value="writing"]'); await pg.fill('#cf-msg', 'コラムの執筆について相談したいです。\n2行目');
  await pg.click('.cform button[type="submit"]');
  const e2 = await pg.evaluate(() => ({ errs: Array.from(document.querySelectorAll('.field.is-error')).map((f) => f.getAttribute('data-field')), focus: document.activeElement.id }));
  rec('問い合わせ', 'メールの形式の誤りを指摘', JSON.stringify(e2.errs) === '["cf-email"]' && e2.focus === 'cf-email', JSON.stringify(e2));
  await pg.fill('#cf-email', 'taro@example.com');
  await pg.click('.cform button[type="submit"]');
  const c = await pg.evaluate(() => ({ shown: !document.querySelector('[data-confirm]').hidden, form: document.querySelector('[data-contact]').hidden, rows: Array.from(document.querySelectorAll('[data-confirm-list] div')).map((d) => d.children[1].textContent), focus: document.activeElement.id, step: document.querySelector('.steps [aria-current="step"]').getAttribute('data-step') }));
  rec('問い合わせ', '「確認」で確認画面へ（入力内容・未入力の表示・見出しにフォーカス）', c.shown && c.form && c.rows[0] === 'テスト 太郎' && c.rows[1] === '（未入力）' && c.rows[4] === '執筆・コラム' && c.rows[5].includes('\n2行目') && c.focus === 'cc-h' && c.step === '2', JSON.stringify(c));
  await pg.click('[data-back]');
  rec('問い合わせ', '「修正する」で入力が残ったまま戻る', await pg.evaluate(() => !document.querySelector('[data-contact]').hidden && document.getElementById('cf-name').value === 'テスト 太郎'), '');
  await pg.click('.cform button[type="submit"]');
  await pg.click('[data-send]');
  const d = await pg.evaluate(() => ({ done: !document.querySelector('[data-done]').hidden, focus: document.activeElement.id, step: document.querySelector('.steps [aria-current="step"]').getAttribute('data-step') }));
  rec('問い合わせ', '「送信する」で完了画面（試作：送信しない）', d.done && d.focus === 'cd-h' && d.step === '3', JSON.stringify(d));
  await pg.context().close();
}

// ---- 4b. v2.8：星縁の紹介ページ ----
{
  const SITE = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/site.json'), 'utf8'));
  const pg = await newPage(390);
  await pg.goto(BASE + '/starconnect/');
  await pg.$eval('.seien-fig img', (e) => e.scrollIntoView());
  await pg.waitForFunction(() => { const i = document.querySelector('.seien-fig img'); return i.complete && i.naturalWidth > 0; }, null, { timeout: 5000 }).catch(() => {});
  const sp = await pg.evaluate(() => ({ heads: [...document.querySelectorAll('main h2')].map((h) => h.textContent), h1: document.querySelector('h1').textContent, items: [...document.querySelectorAll('.seien-items li')].map((l) => l.innerText.replace(/\s+/g, ' ')), phases: [...document.querySelectorAll('[data-seien-phases] .row')].map((r) => [r.querySelector('h3').textContent, r.querySelector('.badge').textContent]), forms: document.querySelectorAll('main form, main button, main input').length, actions: [...document.querySelectorAll('main a')].map((a) => a.textContent).filter((t) => /作成する|カードを作る|通知を受け取る|登録する/.test(t)), img: (() => { const i = document.querySelector('.seien-fig img'); return { nw: i.naturalWidth, w: i.getBoundingClientRect().width }; })(), cap: document.querySelector('.seien-fig figcaption').textContent }));
  rec('星縁', '紹介ページは「カードの見本 → 載せられる項目 → 公開状況」の順', JSON.stringify(sp.heads.slice(0, 3)) === JSON.stringify(['カードの見本', '載せられる項目', '公開状況']), sp.heads.join(' → '));
  rec('星縁', '見本は大きく表示し「開発中の見本」「架空のプロフィール」と明記（スマホでも画面幅いっぱい）', sp.img.nw >= 1600 && sp.img.w >= 385 && /開発中の見本/.test(sp.cap) && /架空/.test(sp.cap), `${Math.round(sp.img.w)}px / ${sp.cap}`);
  rec('星縁', '載せられる項目に推し・遊び方・活動時間があり、元素診断のタイプの連携は「開発中」', ['推し', '遊び方のタグ', '活動時間'].every((k) => sp.items.some((t) => t.startsWith(k))) && sp.items.some((t) => t.startsWith('元素診断のタイプ') && t.includes('開発中')), sp.items.length + '項目');
  rec('星縁', '公開状況：見本は公開中、作成・タイプ連携は開発中、お知らせは準備中（閲覧者が現在の段階を判断できる）', JSON.stringify(sp.phases) === JSON.stringify(SITE.seien.phases.map((p) => [p.t, p.status])) && sp.phases[0][1] === '公開中', sp.phases.map((p) => p.join('：')).join('／'));
  rec('星縁', '作成・通知登録のボタンやフォームはまだ置かない', sp.forms === 0 && sp.actions.length === 0, String(sp.forms));
  rec('星縁', 'ツールのページの公開フラグとは独立（flags.tools が false でも星縁の紹介ページは出る）', SITE.flags.tools === false && fs.existsSync(path.join(ROOT, 'site/starconnect/index.html')) && !fs.existsSync(path.join(ROOT, 'site/tools/index.html')), '');
  await pg.context().close();
  const pd = await newPage(1440);
  await pd.goto(BASE + '/');
  const lay = await pd.evaluate(() => { const f = document.querySelector('#seien .seien-fig').getBoundingClientRect(); const h = document.querySelector('#seien .seien-head').getBoundingClientRect(); const b = document.querySelector('#seien .seien-body').getBoundingClientRect(); return { fr: f.right, hl: h.left, bl: b.left, fw: f.width }; });
  rec('HOME（v2.8）', 'PC（1440px）：星縁の見本とコピーが横並び（見本が左・幅 560px 以上）', lay.fr < lay.hl && lay.fr < lay.bl && lay.fw >= 560, JSON.stringify(lay));
  const dpc = await pd.$$eval('.dcard', (as) => as.map((a) => a.getBoundingClientRect().toJSON()));
  rec('HOME（v2.8）', 'PC（1440px）：二つの診断カードが横並びで最初の画面に入る', dpc.length === 2 && Math.abs(dpc[0].top - dpc[1].top) < 2 && dpc.every((r) => r.bottom <= 900), dpc.map((r) => Math.round(r.bottom)).join(','));
  await pd.context().close();
}

// ---- 4a. v2.6：HOME のファーストビュー・4つの柱 ----
for (const [w, h] of [[390, 844], [375, 667], [768, 1024], [1440, 900]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'ja-JP' });
  const pg = await ctx.newPage();
  await pg.goto(BASE + '/');
  const fv = await pg.evaluate(() => Array.from(document.querySelectorAll('.dcard')).map((a) => { const r = a.getBoundingClientRect(); return { name: a.querySelector('.name').firstChild.textContent, top: Math.round(r.top), bottom: Math.round(r.bottom), href: a.getAttribute('href'), op: getComputedStyle(a).opacity }; }));
  rec('HOME', `ファーストビュー（${w}×${h}）に元素診断・邪眼診断の入口が2つとも入る`, fv.length === 2 && fv.every((x) => x.bottom <= h && x.op === '1') && fv[0].href.endsWith('vercel.app/') && fv[1].href.endsWith('/jagan/'), fv.map((x) => `${x.name} ${x.top}〜${x.bottom}px`).join('／') + ` / 画面 ${h}px`);
  await ctx.close();
}
{
  const pg = await newPage(390);
  await pg.goto(BASE + '/');
  // v2.8：二つの無料診断カード
  const SITE = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/site.json'), 'utf8'));
  const dc = await pg.$$eval('.dcard', (as) => as.map((a) => { const vis = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && r.bottom <= innerHeight; }; return { href: a.getAttribute('href'), tag: a.tagName, nested: a.querySelectorAll('a,button').length, name: a.querySelector('.name').firstChild.textContent, desc: a.querySelector('.desc').textContent, free: a.querySelector('.free').textContent, cta: a.querySelector('.cta').textContent.replace(/\s+/g, ' ').trim(), vis: ['.name', '.desc', '.free', '.cta'].map((q) => vis(a.querySelector(q))), fs: parseFloat(getComputedStyle(a.querySelector('.cta')).fontSize), track: a.dataset.track }; }));
  rec('HOME（v2.8）', 'スマホ 390×844 の最初の画面で、二つの診断の名前・説明・無料の範囲・「無料で診断する →」が文字で見える', dc.length === 2 && dc.every((d) => d.vis.every(Boolean) && d.cta === '無料で診断する →' && d.fs >= 14), dc.map((d) => `${d.name}:${d.vis.join('/')}`).join('　'));
  rec('HOME（v2.8）', '診断カードの文言（元素診断＝性格・行動・価値観…／100問・結果まで無料、邪眼診断＝欲求や葛藤…／50問・結果まで無料）', dc.length === 2 && dc[0].name === '元素診断' && dc[0].desc === '性格・行動・価値観から、あなたのタイプを見つける。' && dc[0].free === '100問・結果まで無料' && dc[1].name === '邪眼診断' && dc[1].desc === '自分の欲求や葛藤、心が揺れたときの反応を知る。' && dc[1].free === '50問・結果まで無料', dc.map((d) => d.desc + d.free).join('／'));
  rec('HOME（v2.8）', '診断カードはカード全体が一つのリンク（中に別のリンク・ボタンなし）で、既存の診断の入口へ', dc.every((d) => d.tag === 'A' && d.nested === 0) && dc[0].href === SITE.diagnoses[0].url && dc[1].href === SITE.diagnoses[1].url, dc.map((d) => d.href).join(' '));
  const sub = await pg.$eval('.hero-sub .link-arrow', (a) => { const c = document.querySelectorAll('.dcard'); return { href: a.getAttribute('href'), text: a.textContent.trim(), below: a.getBoundingClientRect().top > c[c.length - 1].getBoundingClientRect().bottom }; });
  rec('HOME（v2.8）', '「二つの診断の違い」はカードの下の補助リンク（診断ページの比較へ）', sub.href === '/diagnosis/#h-compare' && sub.below && sub.text.startsWith('二つの診断の違い'), JSON.stringify(sub));
  const order = await pg.evaluate(() => ['.hero', '#seien', '#h-types', '#h-archive', '#h-service'].map((q) => { const e = document.querySelector(q); return e ? Math.round(e.getBoundingClientRect().top + scrollY) : -1; }));
  rec('HOME（v2.8）', 'TOP の順番：無料診断 → 星縁 → 35タイプ → 書庫 → サービス', order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])), order.join(' < '));
  rec('HOME（v2.8）', '4つの柱（リンクなしの星縁枠）はなくなり、星縁は専用の欄に', (await pg.$$('.pillar')).length === 0 && (await pg.$$('#seien')).length === 1, '');
  await pg.$eval('#seien', (e) => e.scrollIntoView());
  await pg.waitForFunction(() => { const i = document.querySelector('#seien img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 5000 }).catch(() => {});
  const se = await pg.evaluate(() => { const s = document.querySelector('#seien'); const img = s.querySelector('img'); const b = s.querySelector('a.btn'); return { badge: s.querySelector('.seien-head .badge').textContent, h2: s.querySelector('h2').textContent, lead: s.querySelector('.seien-body p').textContent, btn: b.textContent.replace(/\s+/g, ' ').trim(), href: b.getAttribute('href'), track: b.dataset.track, nw: img.naturalWidth, w: img.getBoundingClientRect().width, alt: img.alt, cap: s.querySelector('figcaption').textContent }; });
  rec('HOME（v2.8）', '星縁の欄：見出し・本文・状態「開発中」・ボタン「スターコネクトのカード見本を見る →」（ポータル内の紹介ページへ）', se.badge === '開発中' && se.h2 === '推しも、遊び方も。あなたらしさが伝わる一枚に。' && se.lead === SITE.seien.lead && se.btn === 'スターコネクトのカード見本を見る →' && se.href === '/starconnect/', `${se.h2}／${se.btn} → ${se.href}`);
  rec('HOME（v2.8）', '星縁の見本：画像が読み込まれ、架空のプロフィールと明記。代替テキストに名前・推し・遊び方', se.nw >= 1600 && /架空/.test(se.cap) && ['澪', 'ユキネ', '世界探索', 'ゲーム内撮影', 'のんびりマルチ'].every((k) => se.alt.includes(k)), `${se.nw}px / ${se.cap}`);
  rec('HOME（v2.8）', '星縁の見本（スマホ 390px）：画面の幅いっぱいに出し、画像の中の遊び方のタグ・推しが約12px以上', se.w >= 385 && (40 * se.w) / 1200 >= 12, `表示幅 ${Math.round(se.w)}px → タグ ${(40 * se.w / 1200).toFixed(1)}px・推し ${(54 * se.w / 1200).toFixed(1)}px`);
  rec('計測', 'ポータルの計測の印は診断リンク（diagnosis_entry・diagnosis_compare）とスターコネクト紹介への移動（starconnect_intro）だけ。外部の計測タグは入れていない', dc.every((d) => d.track === 'diagnosis_entry') && se.track === 'starconnect_intro' && JSON.stringify(await pg.$$eval('[data-track]', (es) => [...new Set(es.map((e) => e.dataset.track))].sort())) === '["diagnosis_compare","diagnosis_entry","starconnect_intro"]' && !(await pg.content()).match(/googletagmanager|gtag\(|google-analytics/), '');
  await Promise.all([pg.waitForURL('**/starconnect/'), pg.click('#seien a.btn')]);
  rec('HOME（v2.8）', '星縁のボタンを押すとポータル内の星縁紹介ページに着く', new URL(pg.url()).pathname === '/starconnect/' && (await pg.$eval('h1', (h) => h.textContent)).startsWith('星縁'), pg.url().replace(BASE, ''));
  await pg.goto(BASE + '/');
  const tiles = await pg.$$eval('.svc-tile', (ts) => ts.map((t) => ({ href: t.getAttribute('href'), name: t.querySelector('.st-name').textContent, text: t.innerText.replace(/\s+/g, ''), svg: t.querySelector('svg').getAttribute('aria-hidden'), r: t.getBoundingClientRect().toJSON() })));
  rec('HOME', 'サービス欄は紋章つきの6分類（リンク先・名前）', JSON.stringify(tiles.map((t) => [t.name, t.href])) === JSON.stringify([['診断・自己理解', '/service/#reports'], ['個人相談', '/service/#g-personal'], ['クリエイター支援', '/service/#g-creator'], ['AI・事業開発', '/service/#g-venture'], ['組織・人材支援', '/service/#g-people'], ['執筆・パートナーシップ', '/service/#g-partnership']]), tiles.map((t) => t.name).join('・'));
  rec('HOME', 'サービスのタイル：カード全体が1つのリンク・紋章は装飾（読み上げない）・価格や長い説明を載せない', tiles.every((t) => t.svg === 'true' && !/[¥円]/.test(t.text) && t.text.length <= 26), tiles.map((t) => t.text.length).join(','));
  const cols = (rs) => new Set(rs.map((r) => Math.round(r.left))).size;
  rec('HOME', 'サービスのタイル：スマホ（390px）は2列×3段', cols(tiles.map((t) => t.r)) === 2 && new Set(tiles.map((t) => Math.round(t.r.top))).size === 3, `${cols(tiles.map((t) => t.r))}列`);
  const ring = await pg.$$eval('.el-nodes a', (as) => as.map((a) => a.getAttribute('href')));
  rec('HOME', '元素の輪：7元素それぞれが診断ページの絞り込みへのリンク', ring.length === 7 && ring.every((h) => /^\/diagnosis\/\?el=[a-z]{2}#types$/.test(h)), ring.join(' '));
  const typeLinks = await pg.$$eval('a[href*="/type/"]', (a) => a.length);
  rec('HOME', '35タイプの一覧（本番のタイプ解説への内部リンク35件）は折りたたみの中に残す', typeLinks === 35 && (await pg.$eval('details.types-all', (d) => !d.open)), `${typeLinks}件`);
  await pg.click('details.types-all summary');
  rec('HOME', '「35タイプの名前を一覧で見る」で一覧が開く', await pg.$eval('details.types-all', (d) => d.open && d.querySelector('.type-matrix').getBoundingClientRect().height > 100), '');
  const chars = await pg.evaluate(() => document.querySelector('main').innerText.replace(/\s+/g, '').length);
  rec('HOME', 'TOP の本文の文字数（スマホ 1,300字以下。v2.6 は 1,904字・v2.7 は 1,059字。v2.8 は指示による星縁の欄と診断の説明文の分を見込む）', chars <= 1300, `${chars}字`);
  await pg.click('.el-nodes a >> nth=0');
  await pg.waitForLoadState('load');
  const shown = await pg.$$eval('#types-grid [data-type-el]', (c) => c.filter((x) => !x.hidden).map((x) => x.getAttribute('data-type-el')));
  rec('HOME', '元素の輪の「炎」→ 診断ページで炎の5タイプに絞った状態で開く', shown.length === 5 && shown.every((x) => x === 'py'), pg.url().replace(BASE, ''));
  await pg.context().close();
  const pd = await newPage(1440);
  await pd.goto(BASE + '/');
  const tr = await pd.$$eval('.svc-tile', (ts) => ts.map((t) => t.getBoundingClientRect().toJSON()));
  rec('HOME', 'サービスのタイル：PC（1440px）は3列×2段', new Set(tr.map((r) => Math.round(r.left))).size === 3 && new Set(tr.map((r) => Math.round(r.top))).size === 2, '');
  await pd.context().close();
}
// 文字の大きさの下限（12px）：全ページ・スマホと PC
for (const w of [390, 1440]) {
  const pg = await newPage(w);
  const bad = [];
  for (const u of PAGES) {
    await pg.goto(BASE + u);
    const sm = await pg.evaluate(() => { const out = []; const wk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = wk.nextNode())) { if (!n.textContent.trim()) continue; const e = n.parentElement; if (e.closest('.visually-hidden, svg, script, [hidden], details:not([open])')) continue; if (!e.getBoundingClientRect().width) continue; const fs = parseFloat(getComputedStyle(e).fontSize); if (fs < 12) out.push(`${e.className || e.tagName}:${fs}px`); } return [...new Set(out)]; });
    if (sm.length) bad.push(`${u} ${sm.slice(0, 3).join(' ')}`);
  }
  rec('文字', `全${PAGES.length}ページ（${w}px）で 12px 未満の文字がない`, bad.length === 0, bad.slice(0, 3).join(' / '));
  await pg.context().close();
}

// ---- 4c. v2.6：表示演出（.reveal）が失敗しても読める ----
{
  const opac = (pg) => pg.$$eval('.reveal', (rs) => rs.map((r) => Number(getComputedStyle(r).opacity)));
  const noJs = await newPage(1440, 1, { javaScriptEnabled: false });
  for (const u of ['/', '/service/', '/archive/', '/about/']) { await noJs.goto(BASE + u); const o = await opac(noJs); rec('表示演出', `JS が動かない時も ${u} の内容がすべて見える（${o.length}要素）`, o.length > 0 && o.every((x) => x === 1), `透明 ${o.filter((x) => x < 1).length}件`); }
  await noJs.context().close();
  const rm = await newPage(1440, 1, { reducedMotion: 'reduce' });
  await rm.goto(BASE + '/service/');
  const o2 = await opac(rm);
  rec('表示演出', '動きを減らす設定では、スクロールしなくても SERVICE の全要素が見える', o2.every((x) => x === 1), `透明 ${o2.filter((x) => x < 1).length}件 / ${o2.length}`);
  await rm.context().close();
  const pg = await newPage(1440);
  await pg.goto(BASE + '/service/');
  const hiddenAtLoad = (await opac(pg)).filter((x) => x < 1).length;
  rec('表示演出', '通常は、画面の外の要素だけが後から浮かび上がる（最初の画面は隠さない）', hiddenAtLoad > 0 && (await pg.$$eval('.reveal', (rs) => rs.filter((r) => r.getBoundingClientRect().top < innerHeight && Number(getComputedStyle(r).opacity) < 1).length)) === 0, `読み込み直後に画面外で待機 ${hiddenAtLoad}件`);
  await pg.goto(BASE + '/service/#g-people'); await pg.waitForTimeout(1300);
  const jump = await pg.evaluate(() => { const t = document.getElementById('g-people'); const above = Array.from(document.querySelectorAll('.reveal')).filter((r) => r.getBoundingClientRect().top < innerHeight); return { target: Array.from(t.querySelectorAll('.reveal')).filter((r) => r.getBoundingClientRect().top < innerHeight).every((r) => getComputedStyle(r).opacity === '1'), above: above.filter((r) => getComputedStyle(r).opacity !== '1').length }; });
  rec('表示演出', 'ページ内リンク（/service/#g-people）で開くと、行き先と通り過ぎた要素が見える', jump.target && jump.above === 0, JSON.stringify(jump));
  await pg.goto(BASE + '/service/');
  const kb = await pg.evaluate(async () => { const r = Array.from(document.querySelectorAll('.reveal')).reverse().find((x) => !x.classList.contains('is-in') && x.querySelector('a, button')); const a = r.querySelector('a, button'); a.focus(); await new Promise((ok) => setTimeout(ok, 1100)); return { inn: r.classList.contains('is-in'), op: getComputedStyle(r).opacity }; });
  rec('表示演出', 'キーボードでフォーカスが入った要素はすぐに表示', kb.inn && kb.op === '1', JSON.stringify(kb));
  await pg.goto(BASE + '/service/');
  await pg.emulateMedia({ media: 'print' });
  const pr = (await opac(pg)).filter((x) => x < 1).length;
  rec('表示演出', '印刷するときは全要素を表示', pr === 0, `透明 ${pr}件`);
  await pg.emulateMedia({ media: 'screen' });
  await pg.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.8) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 50)); } });
  await pg.waitForTimeout(1100);
  const sc = (await opac(pg)).filter((x) => x < 1).length;
  rec('表示演出', '最後までスクロールすると SERVICE の全要素が表示される（大きな空白が残らない）', sc === 0, `透明 ${sc}件`);
  await pg.context().close();
}

// ---- 4d. v2.6：記事の件数・公開管理・安全性（別の出力先にビルドして確かめる） ----
{
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'portal-check-'));
  const CATS = ['CHARACTER', 'ELEMENT', 'PSYCHOLOGY', 'DELUSION', 'SELF'];
  const md = (a) => `---\n${Object.entries({ slug: a.slug, title: a.title || `検証用の記事 ${a.slug}`, description: '件数と表示の検証に使う記事。', category: a.category, tags: ['検証'], publishedAt: '2024-01-01', updatedAt: a.updatedAt || '2026-01-01', author: 'マンデー', status: a.status || 'sample', ...(a.approvedAt ? { approvedAt: a.approvedAt } : {}), relatedTypeCodes: [], relatedArticles: a.rel || [], sources: [], ogImage: '' }).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n')}\n---\n${a.body || '## 見出し\n本文です。'}\n`;
  const fixture = (name, arts) => { const dir = path.join(TMP, name, 'archive'); fs.mkdirSync(dir, { recursive: true }); for (const a of arts) fs.writeFileSync(path.join(dir, a.slug + '.md'), md(a)); return dir; };
  const build = (archive, out, mode = 'prototype') => spawnSync(process.execPath, [path.join(ROOT, 'build.mjs'), `--archive=${archive}`, `--out=${out}`, `--mode=${mode}`], { encoding: 'utf8' });
  const many = (n) => Array.from({ length: n }, (_, i) => { const d = new Date(Date.UTC(2025, 0, 1) + i * 86400000).toISOString().slice(0, 10); return { slug: `test-${String(i + 1).padStart(3, '0')}`, category: CATS[i % 5], updatedAt: d }; });
  const outs = {};
  for (const n of [0, 1, 12, 100, 500]) {
    const out = path.join(TMP, `out-${n}`);
    const r = build(fixture(`n${n}`, many(n)), out);
    outs[n] = out;
    const meta = r.status === 0 ? JSON.parse(fs.readFileSync(path.join(out, 'pages.json'), 'utf8')) : { pages: [] };
    const arts = meta.pages.filter((x) => /^archive\/test-\d+\/index\.html$/.test(x.file)).length;
    const perCat = CATS.map((c) => Math.ceil(many(n).filter((a) => a.category === c).length / 24));
    const catPages = meta.pages.filter((x) => x.file.startsWith('archive/category/')).length;
    const html = r.status === 0 ? fs.readFileSync(path.join(out, 'archive/index.html'), 'utf8') : '';
    const data = r.status === 0 ? JSON.parse(html.match(/<script type="application\/json" id="archive-data">([\s\S]*?)<\/script>/)[1]) : { articles: [] };
    const feat = (html.match(/<div class="feature-row">([\s\S]*?)<\/div>\s*<\/div>/) || ['', ''])[1].split('class="story').length - 1;
    rec('記事の件数', `${n}件：ビルド成功・記事ページ ${n}・棚のページ ${perCat.reduce((x, y) => x + y, 0)}・注目 ${Math.min(3, n)}・一覧のデータ ${n}`, r.status === 0 && arts === n && catPages === perCat.reduce((x, y) => x + y, 0) && feat === Math.min(3, n) && data.articles.length === n && (n > 0 || html.includes('data-archive-empty')), r.status === 0 ? `記事 ${arts}・棚 ${catPages}・注目 ${feat}・データ ${data.articles.length}` : r.stderr.slice(0, 160));
  }
  // 0件・500件をブラウザで
  for (const n of [0, 500]) {
    const s2 = await start(0, outs[n]);
    const B2 = `http://127.0.0.1:${s2.address().port}`;
    const pg = await newPage(390);
    pg._errors.length = 0;
    await pg.goto(B2 + '/'); await pg.goto(B2 + '/archive/');
    if (n === 0) {
      rec('記事の件数', '0件：HOME・書庫がエラーなく開き、「記事はありません」の案内', pg._errors.length === 0 && !!(await pg.$('[data-archive-empty]')), pg._errors.slice(0, 2).join(' | '));
    } else {
      const st = async () => pg.evaluate(() => ({ items: document.querySelectorAll('[data-archive-list] .a-item').length, count: document.querySelector('[data-archive-count]').textContent, btns: document.querySelectorAll('[data-archive-pager] .chip').length, sw: document.documentElement.scrollWidth, w: innerWidth }));
      const a = await st();
      rec('記事の件数', '500件：1ページ12件・42ページ・ページ送りのボタンは10個以下・横スクロールなし（390px）', a.items === 12 && a.count.includes('500件') && a.count.includes('1 / 42') && a.btns <= 10 && a.sw <= a.w + 1, JSON.stringify(a));
      await pg.click('[data-archive-pager] .pg-step');
      const b = await st();
      rec('記事の件数', '500件：「次へ」で2ページ目・URL に page=2', b.count.includes('2 / 42') && pg.url().includes('page=2'), b.count);
      await pg.goto(B2 + '/archive/?page=42');
      const c = await st();
      rec('記事の件数', '500件：最後のページ（?page=42）に8件・ボタン10個以下', c.items === 8 && c.count.includes('42 / 42') && c.btns <= 10, JSON.stringify(c));
      await pg.goto(B2 + '/archive/category/self/page/5/');
      rec('記事の件数', '500件：棚のページの5ページ目（/archive/category/self/page/5/）に4件', (await pg.$$eval('.articles .a-item', (x) => x.length)) === 4, '');
      rec('記事の件数', '500件：コンソールエラーなし', pg._errors.length === 0, pg._errors.slice(0, 2).join(' | '));
    }
    await pg.context().close(); s2.close();
  }
  // 本番のビルド：承認済みだけ。サンプル・下書きの混入は検査で止まる
  {
    const out = path.join(TMP, 'prod-real');
    const r = build(path.join(ROOT, 'content/archive'), out, 'production');
    const meta = r.status === 0 ? JSON.parse(fs.readFileSync(path.join(out, 'pages.json'), 'utf8')) : { pages: [], excluded: [] };
    rec('公開管理', '本番のビルド（--mode=production）：承認済みの12件だけが出て、下書き1件は出ない・検査に合格', r.status === 0 && meta.pages.filter((x) => /^archive\/[a-z0-9-]+\/index\.html$/.test(x.file) && !x.file.startsWith('archive/category/')).length === 12 && meta.excluded.length === 1 && r.stdout.includes('混入なし'), (r.stdout + r.stderr).trim().split('\n').slice(-2).join(' / '));
    const fx = fixture('mixed', [{ slug: 'ok-approved', category: 'SELF', status: 'approved', approvedAt: '2026-12-01' }, { slug: 'only-sample', category: 'SELF', status: 'sample', rel: ['ok-approved'] }, { slug: 'hidden-draft', category: 'SELF', status: 'draft' }]);
    const rp = build(fx, path.join(TMP, 'prod-mixed'), 'production');
    const rt = build(fx, path.join(TMP, 'proto-mixed'), 'prototype');
    const ex = (o, s) => fs.existsSync(path.join(TMP, o, 'archive', s, 'index.html'));
    rec('公開管理', '承認済み＋サンプル＋下書き：本番は承認済みだけ、試作は承認済み＋サンプル（下書きはどちらも出ない）', rp.status === 0 && rt.status === 0 && ex('prod-mixed', 'ok-approved') && !ex('prod-mixed', 'only-sample') && ex('proto-mixed', 'ok-approved') && ex('proto-mixed', 'only-sample') && !ex('proto-mixed', 'hidden-draft') && !ex('prod-mixed', 'hidden-draft'), rp.stderr.slice(0, 120));
    const apHtml = rt.status === 0 ? fs.readFileSync(path.join(TMP, 'proto-mixed/archive/ok-approved/index.html'), 'utf8') : '';
    rec('公開管理', '承認済みの記事には SAMPLE の表示・サンプルの注記が出ない', apHtml && !apHtml.includes('badge-sample">SAMPLE') && !apHtml.includes('構成確認用のサンプル'), '');
    const chk = spawnSync(process.execPath, [path.join(ROOT, 'tools/check-release.mjs'), path.join(TMP, 'proto-mixed'), fx], { encoding: 'utf8' });
    rec('公開管理', '公開前の検査（tools/check-release.mjs）は、サンプルを含む試作の出力を検出して失敗する', chk.status === 1 && chk.stderr.includes('sample'), chk.stderr.split('\n')[0]);
    const leak = path.join(TMP, 'prod-mixed/index.html');
    fs.appendFileSync(leak, '<li data-article-status="sample"><a href="/archive/only-sample/">x</a></li>');
    const { checkRelease } = await import(path.join(ROOT, 'tools/check-release.mjs'));
    const pr = checkRelease(path.join(TMP, 'prod-mixed'), fx);
    rec('公開管理', '本番の出力にサンプルが紛れ込んだら検出できる（わざと混ぜて確認）', pr.length >= 2 && pr.some((x) => x.includes('only-sample')), pr.slice(0, 2).join(' / '));
    const bad1 = build(fixture('no-approved-at', [{ slug: 'no-date', category: 'SELF', status: 'approved' }]), path.join(TMP, 'o-x1'));
    rec('公開管理', '承認日（approvedAt）のない approved はビルドを止める', bad1.status === 1 && bad1.stderr.includes('approvedAt'), bad1.stderr.split('\n')[1] || '');
    const bad2 = build(fixture('rel-down', [{ slug: 'ap-one', category: 'SELF', status: 'approved', approvedAt: '2026-12-01', rel: ['sm-one'] }, { slug: 'sm-one', category: 'SELF', status: 'sample' }]), path.join(TMP, 'o-x2'));
    rec('公開管理', '承認済みの記事からサンプルへの関連付けはビルドを止める', bad2.status === 1 && bad2.stderr.includes('sm-one'), bad2.stderr.split('\n')[1] || '');
    const bad3 = build(fixture('old-status', [{ slug: 'old-one', category: 'SELF', status: 'published' }]), path.join(TMP, 'o-x3'));
    rec('公開管理', '廃止した status: published はビルドを止める（段階の付け直しを促す）', bad3.status === 1 && bad3.stderr.includes('published は廃止'), bad3.stderr.split('\n')[1] || '');
  }
  // 安全性：Markdown のリンク先・JSON-LD のエスケープ
  {
    for (const [i, u] of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', '//evil.example/', '/\\evil.example/', 'vbscript:x'].entries()) {
      const r = build(fixture(`bad-link-${i}`, [{ slug: 'bad-link', category: 'SELF', body: `## 見出し\n[ここ](${u}) を読む。` }]), path.join(TMP, `o-bl${i}`));
      rec('安全性', `Markdown のリンク先「${u}」はビルドを止める`, r.status === 1 && r.stderr.includes('使えないリンク先'), r.stderr.split('\n')[1] || '');
    }
    const ok = build(fixture('good-link', [{ slug: 'good-link', category: 'SELF', body: '## 見出し\n[内部](/archive/) と [外部](https://example.com/a?b=1&c=2) と [見出し](#s1) と [メール](mailto:a@example.com)。' }]), path.join(TMP, 'o-gl'));
    const gh = ok.status === 0 ? fs.readFileSync(path.join(TMP, 'o-gl/archive/good-link/index.html'), 'utf8') : '';
    rec('安全性', '許可したリンク先（/・https://・#・mailto:）は通り、外部リンクに rel="noopener"', ok.status === 0 && gh.includes('href="/archive/"') && gh.includes('href="https://example.com/a?b=1&amp;c=2" rel="noopener"') && gh.includes('href="#s1"') && gh.includes('href="mailto:a@example.com"'), ok.stderr.slice(0, 120));
    const evil = '</script><script>alert(1)</script><!-- "x" &  ';
    const rj = build(fixture('evil-title', [{ slug: 'evil-title', category: 'SELF', title: evil }]), path.join(TMP, 'o-ev'));
    const eh = rj.status === 0 ? fs.readFileSync(path.join(TMP, 'o-ev/archive/evil-title/index.html'), 'utf8') : '';
    const lds = [...eh.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    const ai = rj.status === 0 ? fs.readFileSync(path.join(TMP, 'o-ev/archive/index.html'), 'utf8') : '';
    const ad = (ai.match(/<script type="application\/json" id="archive-data">([\s\S]*?)<\/script>/) || ['', ''])[1];
    rec('安全性', 'JSON-LD・一覧のデータ：題名の </script> などは \\u003c 等に置き換わり、元の文字列に戻せる', lds.length >= 2 && lds.every((t) => !/[<>&]/.test(t)) && JSON.parse(lds.find((t) => t.includes('Article'))).headline === evil && !/[<>]/.test(ad) && JSON.parse(ad).articles[0].title === evil && !eh.includes('<script>alert(1)'), `JSON-LD ${lds.length}件`);
  }
  fs.rmSync(TMP, { recursive: true, force: true });
}

// ---- 4b. 運営者の個人情報を載せない ----
{
  const all = pagesMeta.pages.map((p) => fs.readFileSync(path.join(ROOT, 'site', p.file), 'utf8')).join('\n') + fs.readFileSync(path.join(ROOT, 'src/assets/app.js'), 'utf8');
  // 語そのものはリポジトリに書かない（SHA-256 の先頭24桁だけ）。本文の同じ長さの部分文字列をすべて照合する
  const NG = [{"n":2,"h":"eaa1b513c5825983217e1808"},{"n":6,"h":"c267139d2a0d6851acd0a5ca"},{"n":6,"h":"8d52bd606fcaa66d0778b650"},{"n":2,"h":"4d37987c09d3066b5baa0549"},{"n":2,"h":"b8e818626054bf539dca0432"},{"n":4,"h":"5af74e3b5ffbc85d72e55956"},{"n":4,"h":"65961edf3ba5284885f80849"},{"n":3,"h":"6ee7b49d5ad8a69693235b6f"},{"n":4,"h":"d57107b152452e87d58cce2a"},{"n":9,"h":"0aaf1f4ecf2186e27259de22"},{"n":3,"h":"4ec505d52402497e4b7d2d6d"},{"n":2,"h":"e12bf2ac108dd2b6510a26f5"},{"n":4,"h":"0eaec2b8a28ae3ddc5c9e533"},{"n":5,"h":"3481a937cede8b72cecfa6ba"},{"n":2,"h":"b17acb6779b7b9bc2e45a6b5"}];
  const { createHash } = await import('node:crypto');
  const chars = [...all]; const lens = [...new Set(NG.map((x) => x.n))]; const want = new Set(NG.map((x) => x.n + ':' + x.h)); let hits = 0;
  for (const n of lens) for (let i = 0; i + n <= chars.length; i++) { const w = chars.slice(i, i + n).join(''); if (want.has(n + ':' + createHash('sha256').update(w).digest('hex').slice(0, 24))) hits++; }
  rec('プライバシー', '運営者が特定されうる情報（本名・勤務先・業種と年数・役職など）を載せていない', hits === 0, hits ? `${hits}か所` : 'なし');
}

// ---- 5. コントラスト ----
{
  const css = fs.readFileSync(path.join(ROOT, 'src/assets/style.css'), 'utf8');
  const tok = (n) => (css.match(new RegExp(`--${n}:\\s*(#[0-9a-fA-F]{6})`)) || [])[1];
  const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const pairs = [['text', 'bg', 4.5], ['text-2', 'bg', 4.5], ['text-2', 'bg-2', 4.5], ['text-2', 'surface', 4.5], ['text-3', 'bg', 4.5], ['text-3', 'bg-2', 4.5], ['gold', 'bg', 4.5], ['gold', 'bg-2', 4.5], ['ok', 'bg-2', 4.5], ['wait', 'bg-2', 4.5], ['dev', 'bg-2', 4.5], ['danger', 'bg', 4.5], ['focus', 'bg', 3]];
  for (const [f, b, need] of pairs) { const r = ratio(tok(f), tok(b)); rec('コントラスト', `--${f} on --${b}（基準 ${need}:1）`, r >= need, `${r.toFixed(2)}:1`); }
  const r = ratio('#15110a', tok('gold')); rec('コントラスト', '主ボタン（#15110a on --gold）', r >= 4.5, `${r.toFixed(2)}:1`);
  const pb = ratio('#f1dca6', '#1a1408'); rec('コントラスト', '試作の帯（#f1dca6 on #1a1408）', pb >= 4.5, `${pb.toFixed(2)}:1`);
}

// ---- 6. スクリーンショット ----
const SHOT_PAGES = [['home', '/'], ['diagnosis', '/diagnosis/'], ['archive', '/archive/'], ['archive-category', '/archive/category/psychology/'], ['archive-detail', '/archive/big-five-basics/'], ['service', '/service/'], ['contact', '/contact/'], ['about', '/about/'], ['seien', '/starconnect/'], ['mypage', '/mypage/'], ['404', '/no-such-page/']];
for (const [w, dpr] of [[390, 1.5], [768, 1], [1440, 1]]) {
  const pg = await newPage(w, dpr);
  for (const [name, u] of SHOT_PAGES) {
    if (w === 768 && !['home', 'archive', 'archive-detail', 'diagnosis'].includes(name)) continue;
    await pg.goto(BASE + u); await pg.waitForTimeout(150);
    if (name === 'home') await pg.screenshot({ path: path.join(SHOTS, `home-firstview-${w}.jpg`), type: 'jpeg', quality: 72 });
    // 全体の撮影：上から下までスクロールして、表示演出を済ませてから撮る（撮影で空白が残らないように）
    await pg.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.8) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } scrollTo(0, 0); });
    await pg.waitForTimeout(1000);
    const left = await pg.$$eval('.reveal', (rs) => rs.filter((r) => getComputedStyle(r).opacity !== '1').length);
    if (left) rec('表示演出', `撮影：${name} @${w}px に表示されていない要素`, false, `${left}件`);
    await pg.screenshot({ path: path.join(SHOTS, `${name}-${w}.jpg`), fullPage: true, type: 'jpeg', quality: 58 });
  }
  await pg.context().close();
}
rec('外部通信', '127.0.0.1 以外へのリクエスト 0 件（計測タグ・本番 API・外部フォントなし）', blocked.length === 0, blocked.slice(0, 3).join(' '));

// ---- 7. 未実施（この環境で確かめられないもの） ----
rec('未実施', '実機（iPhone Safari・Android Chrome）での表示', null, 'Chromium の幅の切り替えだけで確認');
rec('未実施', 'スクリーンリーダー（VoiceOver・NVDA）での読み上げ', null, '属性（aria・見出し・ラベル）の確認まで');
rec('未実施', '日本語の明朝体での表示', null, 'この環境に日本語の明朝体がなく、ゴシック体で描画されている（下記の注を参照）');
rec('未実施', '本番の診断・決済・マイページとのつなぎ込み', null, '試作は本番へのリンクだけ。リンク先は開いていない');

const chromiumVersion = browser.version();
await browser.close(); srv.close();
const env = { version: 'v2.8', date: new Date().toISOString(), node: process.version, playwright: PW_VERSION, chromium: chromiumVersion, base: 'http://127.0.0.1（ローカル）' };
fs.writeFileSync(path.join(ROOT, 'tests/results.json'), JSON.stringify({ env, results }, null, 1));
const sum = (s) => results.filter((r) => r.status === s).length;
const groups = [...new Set(results.map((r) => r.group))];
const md = [`# テスト結果 ${env.version}（自動生成：tests/check.mjs）`, '', `- 実行：${env.date}（UTC）`, `- 環境：Node ${env.node}／Playwright ${env.playwright}・Chromium ${env.chromium}（ヘッドレス）／ローカルサーバー ${env.base}`, `- 対象：site/（node build.mjs で生成）・${PAGES.length}ページ＋404`, `- 合計：成功 ${sum('成功')}・失敗 ${sum('失敗')}・未実施 ${sum('未実施')}`, '', '> 「成功」は下のチェックを実際に実行して通ったものだけ。「未実施」はこの環境では確かめていないもの。', '',
  ...groups.flatMap((g) => { const rs = results.filter((r) => r.group === g); const fail = rs.filter((r) => r.status !== '成功'); const show = g === '表示' || g === 'リンク' ? fail : rs; return [`## ${g}（成功 ${rs.filter((r) => r.status === '成功').length} / ${rs.length}）`, '', ...(show.length ? ['| 結果 | 項目 | 詳細 |', '|---|---|---|', ...show.map((r) => `| ${r.status} | ${r.name.replace(/\|/g, '｜')} | ${String(r.detail).replace(/\|/g, '｜').slice(0, 160)} |`)] : ['（すべて成功。個別の結果は tests/results.json）']), '']; })].join('\n');
fs.writeFileSync(path.join(ROOT, 'docs/TEST_RESULTS.md'), md);
console.log(`成功 ${sum('成功')}・失敗 ${sum('失敗')}・未実施 ${sum('未実施')}`);
process.exit(sum('失敗') ? 1 : 0);

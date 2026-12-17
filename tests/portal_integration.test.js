// 総合ポータル（portal/）の dist への合流（scripts/build-public.js の buildPortal・portalCollisions）。2026-12-17
//   ・TOP は /portal/、紹介は /starconnect/、資産は /assets/portal/。ルート / は元素診断のまま。ポータルの /mypage/ は作らない
//   ・診断・タイプ・規約・マイページへのリンクは同じドメインの相対パス（テスト環境の中で完結する）
//   ・スターコネクトの旗（STARCONNECT_ENABLED）で、公開状況・「マイページでカードを作る →」・相性解析の表示が切り替わる
//   ・既存の dist と同じパス（同じ URL）があれば失敗する（既存のページを上書きしない）
//   ・承認済みの記事だけ（サンプルは入らない）。試作だけのもの（pages.json・robots.txt・sitemap・404・型紙）は合流しない
//   ・ブラウザ（指示書 §6）：最初の画面の二つの診断・押した先・横スクロールなし・コンソールエラーなし・12px 未満の文字なし・外部への通信なし・noindex
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const B = require('../scripts/build-public.js');

let chromium = null;
for (const p of ['playwright', '/opt/node22/lib/node_modules/playwright', '/opt/node-tools/node_modules/playwright']) {
  try { ({ chromium } = require(p)); break; } catch (e) { /* 次へ */ }
}
const ROOT = path.join(__dirname, '..');
const PROD = 'https://element-diagnosis-five.vercel.app';
const PORTAL_PAGES = ['portal/index.html', 'starconnect/index.html', 'diagnosis/index.html', 'archive/index.html', 'service/index.html', 'about/index.html', 'contact/index.html'];
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ed-portal-'));
const OFF = { STARCONNECT_ENABLED: '' }, ON = { STARCONNECT_ENABLED: 'true' };
const builds = {};
// 切り替え（scripts/portal-release.json）は既定で3つとも false として作る（統合そのものの確認）。true の出力は下の「切り替え」のテストで確かめる
const DARK = { index: false, analytics: false, links: false };
function distWith(name, env, release = DARK) {
  if (builds[name]) return builds[name];
  const outDir = path.join(tmp(), 'dist');
  const r = B.build({ outDir, env: { ...process.env, ...env, VERCEL_ENV: 'preview' }, release });
  assert.deepEqual(r.problems, [], r.problems.join('\n'));
  builds[name] = { outDir, r, read: (f) => fs.readFileSync(path.join(outDir, f), 'utf8') };
  return builds[name];
}
test.after(() => { for (const b of Object.values(builds)) fs.rmSync(path.dirname(b.outDir), { recursive: true, force: true }); });
const hrefs = (html) => [...html.matchAll(/\s(?:href|src)="([^"]*)"/g)].map((m) => m[1]);

test('合流：ポータルの7ページと /assets/portal/ が dist に入り、ルートの / ・/seien・/mypage は既存のまま（ポータルの /mypage/・試作だけのものは入らない）', () => {
  const d = distWith('off', OFF);
  for (const f of PORTAL_PAGES) assert.ok(fs.existsSync(path.join(d.outDir, f)), f);
  for (const f of ['assets/portal/style.css', 'assets/portal/app.js', 'assets/portal/fonts/fonts.css', 'assets/portal/seien/card-sample.jpg']) assert.ok(fs.existsSync(path.join(d.outDir, f)), f);
  for (const f of ['mypage/index.html', 'seien/index.html', 'pages.json', 'sitemap.prototype.xml', '404.html', '_seien', '_ogp']) assert.ok(!fs.existsSync(path.join(d.outDir, f)), `${f} は合流しない`);
  // 既存のファイルはリポジトリのものと同じ（ポータルが上書きしていない）
  for (const f of ['index.html', 'seien.html', 'mypage.html', 'robots.txt', 'sitemap.xml']) {
    const a = d.read(f), b = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.equal(a.replace(/\?v=[0-9a-f]{10}/g, ''), b.replace(/\?v=[0-9a-f]{10}/g, ''), `${f} が変わっています`);
  }
  assert.ok(!fs.readFileSync(path.join(d.outDir, 'robots.txt'), 'utf8').includes('Disallow: /\n'), '既存の robots.txt のまま（試作の全体拒否は入らない）');
});

test('リンク：診断・タイプ・規約・マイページは同じドメインの相対パス。本番ドメインは canonical・og・JSON-LD だけ', () => {
  const d = distWith('off', OFF);
  for (const f of PORTAL_PAGES) {
    const html = d.read(f);
    const bad = hrefs(html).filter((h) => h.startsWith(PROD));
    const canon = (/<link rel="canonical" href="([^"]*)"/.exec(html) || [])[1];
    assert.deepEqual(bad.filter((h) => h !== canon), [], `${f} に本番ドメインへのリンク`);
    assert.ok(canon && canon.startsWith(PROD + '/'), `${f} の canonical は本番ドメインの絶対 URL`);
    assert.ok(!hrefs(html).some((h) => h === '/mypage/' || h.startsWith('/seien/')), `${f}：/mypage/・/seien/ へのリンクは無い`);
    assert.ok(!/（本番サイト|本番のタイプ解説|本番サイトで開く）/.test(html), `${f}：「本番」の読み上げ文は外す`);
    assert.match(html, /<meta name="robots" content="noindex, nofollow">/, `${f} は noindex`);
    assert.match(html, /<a class="btn-mypage" href="\/mypage">/, `${f}：MY PAGE は既存の /mypage`);
    assert.match(html, /<a class="brand" href="\/portal\/"/, `${f}：ロゴはポータルの TOP`);
  }
  const top = d.read('portal/index.html');
  assert.match(top, /<a class="dcard" href="\/" rel="noopener" data-diag="eti"/);
  assert.match(top, /<a class="dcard" href="\/jagan\/" rel="noopener" data-diag="dti"/);
  assert.match(top, /href="\/type\/pysw"/);
  assert.match(top, /<a class="btn btn-primary" href="\/starconnect\/" data-track="starconnect_intro">/);
  const svc = d.read('service/index.html');
  for (const h of ['/terms', '/tokushoho', '/report_sample', '/complete-sample', '/jagan/sample', '/jagan/complete-sample']) assert.ok(hrefs(svc).includes(h), `サービス：${h}`);
  assert.ok(hrefs(d.read('contact/index.html')).includes('/privacy'));
});

test('価格・問数：いまの実物（元素診断 100問・邪眼診断 50問・解析 ¥1,000・完全解析 ¥3,000・邪眼完全解析 ¥3,000・タイプ別 ¥1,000）。¥2,000 の差額は出さない', () => {
  const d = distWith('off', OFF);
  const top = d.read('portal/index.html');
  assert.match(top, /100問・結果まで無料/); assert.match(top, /50問・結果まで無料/);
  const svc = d.read('service/index.html');
  for (const [name, price] of [['解析レポート', '¥1,000'], ['完全解析', '¥3,000'], ['タイプ別レポート', '¥1,000'], ['邪眼解析レポート', '¥1,000'], ['邪眼完全解析「DIPPER」', '¥3,000']]) {
    assert.ok(new RegExp(`<h3 id="p-[a-z0-9_]+">${name.replace(/[「」]/g, '.')}</h3>\\s*<p class="price">${price.replace('¥', '¥')}`).test(svc), `${name} ${price}`);
  }
  assert.ok(!/¥2,000/.test(svc) && !/¥2,000/.test(d.read('diagnosis/index.html')));
  // サーバー側の価格（正）とも一致している
  const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  assert.match(src('lib/complete-payment.js'), /analysis: 1000, direct_complete: 3000/);
  assert.match(src('lib/jagan-purchase.mjs'), /amount: 1000, name: '邪眼解析レポート'/);
  assert.match(src('lib/jagan-purchase.mjs'), /amount: 3000, name: '邪眼完全解析レポート「DIPPER」'/);
  assert.match(src('lib/type-report-purchase.mjs'), /export const AMOUNT = 1000;/);
  assert.match(src('lib/starconnect.mjs'), /export const PAIR_AMOUNT = 1000;/);
});

test('スターコネクトの旗：未設定（本番の今）は見本だけ・開発中。true（テスト環境・リリース後）は公開中・「マイページでカードを作る →」・相性解析 ¥1,000', () => {
  const off = distWith('off', OFF), on = distWith('on', ON);
  const so = off.read('starconnect/index.html'), sn = on.read('starconnect/index.html');
  assert.match(so, /<h1>星縁スターコネクト <span class="badge badge-dev">開発中<\/span><\/h1>/);
  assert.ok(!so.includes('/seien#/card') && !so.includes('マイページでカードを作る'));
  assert.match(so, /NOTICE/);
  assert.match(sn, /<h1>星縁スターコネクト <span class="badge badge-ok">公開中<\/span><\/h1>/);
  assert.match(sn, /<a class="btn btn-primary" href="\/seien#\/card" data-sc-create>マイページでカードを作る <span aria-hidden="true">→<\/span><\/a>/);
  assert.ok(!/<span class="k">NOTICE<\/span>/.test(sn), 'お知らせの行は消す');
  for (const k of ['X のプロフィール', '付き合い方', 'ハート・スター・旅の仲間', '二人の相性解析']) { assert.ok(sn.includes(k), k); assert.ok(!so.includes(`<span class="k">${k}`), `旗なしでは ${k} を出さない`); }
  assert.ok(!off.read('service/index.html').includes('二人の相性解析'));
  assert.match(on.read('service/index.html'), /<h3 id="p-pair_report_v1">二人の相性解析<\/h3>\s*<p class="price">¥1,000/);
  assert.match(on.read('service/index.html'), /href="\/seien#\/shop"/);
  // TOP の欄は名前・ボタンの行き先が同じで、状態だけ旗に合わせる
  assert.match(off.read('portal/index.html'), /Star Connect.*badge-dev">開発中/s);
  assert.match(on.read('portal/index.html'), /Star Connect.*badge-ok">公開中/s);
  assert.match(on.read('portal/index.html'), /スターコネクトのカード見本を見る/);
});

test('記事：承認済みの12件だけが入り、下書き・サンプルの表示は無い（2026-12-17 運営者が正式記事に承認）', () => {
  const d = distWith('off', OFF);
  const dir = path.join(ROOT, 'portal/content/archive');
  const st = Object.fromEntries(fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => [f.slice(0, -3), fs.readFileSync(path.join(dir, f), 'utf8').match(/^status:\s*"([a-z]+)"/m)[1]]));
  const approved = Object.keys(st).filter((k) => st[k] === 'approved');
  assert.equal(approved.length, 12);
  for (const s of approved) {
    const html = fs.readFileSync(path.join(d.outDir, `archive/${s}/index.html`), 'utf8');
    assert.doesNotMatch(html, /SAMPLE|構成確認用のサンプル|data-article-status="(sample|draft)"|（ここに/, s);
    assert.match(html, /noindex/, `${s} は検索公開の判断まで noindex`);
  }
  for (const s of Object.keys(st).filter((k) => st[k] !== 'approved')) assert.ok(!fs.existsSync(path.join(d.outDir, `archive/${s}`)), `${s}（${st[s]}）は出さない`);
  assert.doesNotMatch(d.read('archive/index.html'), /構成確認用のサンプル|badge-sample/);
  assert.equal(B.portalMode({ PORTAL_INCLUDE_SAMPLES: 'true', VERCEL_ENV: 'production' }), 'production', 'Production ではサンプルを入れない');
  assert.equal(B.portalMode({ PORTAL_INCLUDE_SAMPLES: 'true', VERCEL_ENV: 'preview' }), 'prototype');
  assert.equal(B.portalMode({}), 'production');
});

test('衝突の検査：同じパス・同じ URL（cleanUrls で /x と /x/）があれば失敗。実際に同名のページを置くと build-public が失敗する', () => {
  assert.deepEqual(B.portalCollisions(['a.html'], ['b/index.html']), []);
  assert.equal(B.portalCollisions(['about/index.html'], ['about/index.html']).length, 1);
  assert.equal(B.portalCollisions(['portal.html'], ['portal/index.html']).length, 1, '/portal と /portal/ は同じページ');
  assert.equal(B.portalCollisions(['assets/portal/app.js'], ['assets/portal/app.js']).length, 1);
  // 手元に既存のサイトの形を作り、ポータルと同じ about/index.html を置いて build する
  const root = tmp();
  fs.symlinkSync(path.join(ROOT, 'portal'), path.join(root, 'portal'));
  fs.mkdirSync(path.join(root, 'api')); fs.mkdirSync(path.join(root, 'about')); fs.writeFileSync(path.join(root, 'package.json'), '{}');
  fs.writeFileSync(path.join(root, 'about', 'index.html'), '<!doctype html><title>既存</title>');
  const outDir = path.join(root, 'dist');
  const r = B.build({ root, outDir, files: [], dirs: [{ dir: 'about', ext: '.html' }], portal: true, env: { ...process.env, ...OFF } });
  assert.ok(r.problems.some((p) => p.includes('ポータルの出力が既存の dist と重なります: about/index.html')), r.problems.join('\n'));
  assert.equal(fs.readFileSync(path.join(outDir, 'about', 'index.html'), 'utf8'), '<!doctype html><title>既存</title>', '既存のページは上書きしない');
  fs.rmSync(root, { recursive: true, force: true });
});

// ---- ブラウザ（指示書 §6）。dist を cleanUrls と同じ形で配る ----
function serve(dir) {
  const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp' };
  const srv = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.startsWith('/api/')) { res.writeHead(404); return res.end('{}'); }
    const cands = p.endsWith('/') ? [p + 'index.html'] : [p, p + '.html', p + '/index.html'];
    for (const c of cands) {
      const f = path.join(dir, c);
      if (f.startsWith(dir) && fs.existsSync(f) && fs.statSync(f).isFile()) { res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); return res.end(fs.readFileSync(f)); }
    }
    res.writeHead(404, { 'Content-Type': 'text/html' }); res.end('not found');
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}
const PAGE_URLS = ['/portal/', '/starconnect/', '/diagnosis/', '/archive/', '/archive/big-five-basics/', '/archive/category/psychology/', '/service/', '/about/', '/contact/'];

test('ブラウザ：最初の画面に二つの診断（375・390・768・1440）、押すとテスト環境の / と /jagan/ に着く。紹介と「カードを作る」も同じドメインの中', { skip: !chromium }, async () => {
  const d = distWith('on', ON);
  const srv = await serve(d.outDir); const base = `http://127.0.0.1:${srv.address().port}`;
  const b = await chromium.launch();
  try {
    for (const [w, h] of [[390, 844], [375, 667], [768, 1024], [1440, 900]]) {
      const pg = await b.newPage({ viewport: { width: w, height: h } });
      await pg.goto(base + '/portal/', { waitUntil: 'load' });
      const cards = await pg.$$eval('.dcard', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, text: e.innerText }; }));
      assert.equal(cards.length, 2);
      for (const c of cards) {
        assert.ok(c.bottom <= h + 1 && c.top >= 0, `${w}×${h}：カードが最初の画面に入る（${Math.round(c.top)}〜${Math.round(c.bottom)}）`);
        assert.match(c.text, /無料で診断する/); assert.match(c.text, /結果まで無料/);
      }
      await pg.close();
    }
    const pg = await b.newPage({ viewport: { width: 390, height: 844 } });
    await pg.goto(base + '/portal/'); await pg.click('.dcard[data-diag="eti"]'); await pg.waitForLoadState('load');
    assert.equal(new URL(pg.url()).origin + new URL(pg.url()).pathname, base + '/');
    await pg.goto(base + '/portal/'); await pg.click('.dcard[data-diag="dti"]'); await pg.waitForLoadState('load');
    assert.equal(new URL(pg.url()).pathname, '/jagan/');
    await pg.goto(base + '/portal/'); await pg.click('[data-track="starconnect_intro"]'); await pg.waitForLoadState('load');
    assert.equal(new URL(pg.url()).pathname, '/starconnect/');
    const img = await pg.$eval('.seien-fig img', (i) => ({ ok: i.complete && i.naturalWidth > 0, w: i.getBoundingClientRect().width }));
    assert.ok(img.ok, '見本の画像が読める');
    assert.ok(img.w >= 340, `390px で見本の幅 ${Math.round(img.w)}px（画像の中のタグ・推しが読める大きさ）`);
    await pg.click('[data-sc-create]'); await pg.waitForLoadState('domcontentloaded');
    assert.equal(new URL(pg.url()).pathname + new URL(pg.url()).hash, '/seien#/card');
    await pg.close();
  } finally { await b.close(); srv.close(); }
});

test('ブラウザ：ポータルの全ページで横スクロールなし・コンソールエラーなし・12px 未満の文字なし・外部への通信なし・noindex', { skip: !chromium }, async () => {
  const d = distWith('on', ON);
  const srv = await serve(d.outDir); const base = `http://127.0.0.1:${srv.address().port}`;
  const b = await chromium.launch();
  try {
    for (const w of [390, 1440]) {
      const ctx = await b.newContext({ viewport: { width: w, height: 900 } });
      const external = [], errors = [];
      await ctx.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.hostname !== '127.0.0.1') { external.push(u.href); return r.abort(); } return r.continue(); });
      const pg = await ctx.newPage();
      pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      pg.on('pageerror', (e) => errors.push(e.message));
      for (const u of PAGE_URLS) {
        const res = await pg.goto(base + u, { waitUntil: 'load' });
        assert.equal(res.status(), 200, u);
        await pg.evaluate(() => { document.querySelectorAll('details').forEach((x) => { x.open = true; }); });
        const m = await pg.evaluate(() => {
          const ov = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          const small = [];
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const n = walker.currentNode; if (!n.textContent.trim()) continue;
            const el = n.parentElement; if (!el || el.closest('svg,.visually-hidden,[aria-hidden="true"]')) continue;
            const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
            const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
            if (parseFloat(cs.fontSize) < 12) small.push(`${el.tagName}.${el.className}:${parseFloat(cs.fontSize)}px「${n.textContent.trim().slice(0, 12)}」`);
          }
          return { ov, small: small.slice(0, 5), robots: (document.querySelector('meta[name="robots"]') || {}).content };
        });
        assert.ok(m.ov <= 0, `${w}px ${u}：横スクロール ${m.ov}px`);
        assert.deepEqual(m.small, [], `${w}px ${u}：12px 未満の文字`);
        assert.match(m.robots || '', /noindex/, `${u} は noindex`);
      }
      assert.deepEqual(errors, [], `${w}px：コンソールエラー`);
      assert.deepEqual(external, [], `${w}px：外部への通信`);
      await ctx.close();
    }
  } finally { await b.close(); srv.close(); }
});

// ---- 公開の切り替え（scripts/portal-release.json）。今は3つとも false。true にした時の出力も先に確かめておく ----
const LIVE = { index: true, analytics: true, links: true };
test('切り替え（false の時）：ポータルは noindex・計測なし・既存ページに導線なし', () => {
  const d = distWith('off', OFF);
  for (const f of ['portal/index.html', 'starconnect/index.html', 'archive/big-five-basics/index.html']) {
    assert.match(d.read(f), /<meta name="robots" content="noindex, nofollow">/, f);
    assert.doesNotMatch(d.read(f), /js\/ga\.js/, `${f} に計測を入れない`);
  }
  for (const f of B.PORTAL_LINK_PAGES) assert.doesNotMatch(d.read(f), /href="\/portal\/"/, `${f} に導線を足さない`);
});
test('切り替えの今の値：scripts/portal-release.json・SEO 方針・vercel.json・sitemap.xml が同じ状態を指す', () => {
  const rel = B.portalRelease();
  const P = require('../scripts/seo-policy.js');
  assert.equal(P.PORTAL_INDEX, rel.index);
  const { robotsHeaders, sitemapLocs } = require('./seo_helpers.js');
  const noHdr = (p) => !robotsHeaders(p).some((h) => /noindex/.test(h));
  for (const p of ['/portal/', '/starconnect/', '/archive/', '/archive/big-five-basics/']) {
    assert.equal(noHdr(p), rel.index, `${p} の vercel.json ヘッダー`);
    assert.equal(sitemapLocs().includes(P.ORIGIN + p), rel.index, `${p} の sitemap`);
  }
  assert.ok(!noHdr('/contact/') && !sitemapLocs().includes(P.ORIGIN + '/contact/'), 'お問い合わせはどちらでも noindex');
});
test('切り替え（true にした時）：お問い合わせ以外は index・試作の帯なし、計測は js/ga.js、既存3ページのフッターに1行だけ', () => {
  const d = distWith('live', { STARCONNECT_ENABLED: 'true' }, LIVE);
  const pages = fs.readdirSync(d.outDir, { recursive: true }).filter((f) => /index\.html$/.test(f) && /^(portal|starconnect|diagnosis|archive|service|about|contact)\//.test(f));
  assert.ok(pages.length >= 24, String(pages.length));
  for (const f of pages) {
    const h = d.read(f);
    if (f.startsWith('contact/')) assert.match(h, /content="noindex, nofollow"/, f);
    else assert.match(h, /<meta name="robots" content="index, follow">/, f);
    assert.doesNotMatch(h, /class="proto-bar"|· NOINDEX/, f);
    assert.equal((h.match(/<script src="\/js\/ga\.js(\?v=[^"]*)?"><\/script>/g) || []).length, 1, `${f} の計測`);
  }
  for (const f of B.PORTAL_LINK_PAGES) {
    const h = d.read(f);
    assert.equal((h.match(/<a href="\/portal\/"[^>]*>総合ポータル<\/a>/g) || []).length, 1, f);
    assert.ok(h.indexOf('href="/portal/"') > h.indexOf('<footer') && h.indexOf('href="/portal/"') < h.indexOf('href="/tokushoho"', h.indexOf('<footer')), `${f}：フッターの特商法の前`);
  }
  // 既存ページは導線の1行以外は変わらない
  const off = distWith('off', OFF);
  for (const f of B.PORTAL_LINK_PAGES) assert.equal(d.read(f).replace(/<a href="\/portal\/"[^>]*>総合ポータル<\/a>\n[ \t]*/, ''), off.read(f), f);
  assert.deepEqual(B.addPortalLinks(path.join(tmp(), 'none')).length, 3, '見つからなければ build が失敗として報告する');
});
test('計測（true にした時）：送るのは診断カード（eti / jagan）とスターコネクト紹介の2つだけ。本番以外のドメインでは GA に送らない', async () => {
  const d = distWith('live', { STARCONNECT_ENABLED: 'true' }, LIVE);
  const { chromium } = require('playwright');
  const srv = await serve(d.outDir);
  const base = `http://127.0.0.1:${srv.address().port}`;
  const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(() => { window.__ev = []; window.gtag = function (k, n, p) { if (k === 'event') window.__ev.push([n, p]); }; document.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); }, true); });
    const ext = [];
    ctx.on('request', (r) => { if (!r.url().startsWith(base)) ext.push(r.url()); });
    const pg = await ctx.newPage();
    await pg.goto(base + '/portal/');
    await pg.click('.dcard >> nth=0'); await pg.click('.dcard >> nth=1'); await pg.click('#seien a.btn');
    await pg.click('.hero-sub .link-arrow');
    const ev = await pg.evaluate(() => window.__ev);
    assert.deepEqual(ev, [['portal_diagnosis_click', { diagnosis_type: 'eti', source: 'portal' }], ['portal_diagnosis_click', { diagnosis_type: 'jagan', source: 'portal' }], ['portal_starconnect_intro', { source: 'portal' }]]);
    assert.equal(await pg.evaluate(() => window.__edContentGroup('/portal/')), 'portal');
    assert.equal(await pg.evaluate(() => window.__edContentGroup('/')), 'eti');
    assert.equal(await pg.evaluate(() => window.__edContentGroup('/mypage')), 'shared');
    assert.deepEqual(ext, [], 'ローカルでは googletagmanager を読まない');
  } finally { await b.close(); srv.close(); }
});

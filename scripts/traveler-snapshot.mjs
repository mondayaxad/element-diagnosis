#!/usr/bin/env node
// 旅人の記録（仮称）：完成見本・変更前後の記録を作る開発用スクリプト（Playwright・Chromium。アプリの実行時には使わない）。
//   実行: node scripts/build-public.js && node scripts/traveler-snapshot.mjs --out <dir> [--image <人物画像>] [--state '<JSON>'] [--theme night] [--base <URL>]
//     --base を省くと dist/ を一時的な静的サーバーで配信する（cleanUrls と同じく /traveler → traveler.html）。
//   作るもの（<dir> に保存）
//     mypage-entry-390.png  … マイページの入口（ログイン後の画面はローカルで再現できないため、入口の部分だけを描いて撮る）
//     screen-390.png / screen-1360.png … 作成画面（プレビュー込み）
//     saved.png             … 「PNG で保存」ボタンで実際にダウンロードしたファイル
//     preview.png           … 同じ時点のプレビューの canvas
//     report.json           … 文字の切れ、保存 PNG の大きさ、プレビューとの画素差、性別の表示の有無
//   手順の説明：docs/traveler/PRODUCTION_GUIDE.md
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const OUT = arg('--out');
if (!OUT) { console.error('--out <dir> を指定してください'); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });
const IMAGE = arg('--image');
const PATCH = Object.assign({ theme: arg('--theme') || 'night' }, JSON.parse(arg('--state') || '{}'));
// --state を渡さない時は見本のまま（「見本」の印と見本の人物画像を残す）
const KEEP_SAMPLE = !arg('--state');

function serve(dir) {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.css': 'text/css' };
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    let f = path.join(dir, p);
    if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html';
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv)));
}

const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {});
let srv = null;
let BASE = arg('--base');
if (!BASE) { srv = await serve(path.join(ROOT, 'dist')); BASE = 'http://127.0.0.1:' + srv.address().port; }
const report = { base: BASE, patch: PATCH, keepSample: KEEP_SAMPLE, image: IMAGE ? path.basename(IMAGE) : null, errors: [] };

async function studio(page) {
  if (IMAGE) { await page.setInputFiles('#file', IMAGE); await page.waitForFunction(() => document.getElementById('imageControls').style.opacity === '1'); }
  if (Object.keys(PATCH).length) await page.evaluate(([p, keep]) => window.__travelerStudio.set(p, keep), [PATCH, KEEP_SAMPLE]);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
}

// 1) スマホ幅：マイページの入口 → 作成画面
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.errors.push('studio390: ' + e));
  // マイページはログインが必要なため、ページの関数で入口の部分だけを描く（本番ドメインでは空になることも確かめる）
  const mp = await ctx.newPage();
  await mp.goto(BASE + '/mypage', { waitUntil: 'domcontentloaded' });
  await mp.waitForFunction(() => typeof window.mpTravelerHtml === 'function');
  await mp.evaluate(() => { const r = document.getElementById('root'); r.innerHTML = window.mpTravelerHtml(); r.style.padding = '24px 16px'; });
  report.mypageEntry = await mp.evaluate(() => !!document.getElementById('mp-traveler-link'));
  await mp.locator('#root').screenshot({ path: path.join(OUT, 'mypage-entry-390.png') });
  await Promise.all([mp.waitForURL(/\/traveler\?from=mypage/), mp.click('#mp-traveler-link')]);
  await mp.waitForFunction(() => !!window.__travelerStudio);
  report.backLinkFromMypage = await mp.evaluate(() => document.getElementById('backLink').getAttribute('href'));
  await mp.close();
  await page.goto(BASE + '/traveler?from=mypage', { waitUntil: 'networkidle' });
  await studio(page);
  await page.screenshot({ path: path.join(OUT, 'screen-390.png') });
  await ctx.close();
}

// 2) PC 幅：作成画面 → 保存 PNG（ボタンで実際にダウンロード）とプレビューの一致
{
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 }, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.errors.push('studio1360: ' + e));
  page.on('console', (m) => { if (m.type() === 'error') report.errors.push('console: ' + m.text()); });
  await page.goto(BASE + '/traveler', { waitUntil: 'networkidle' });
  await studio(page);
  await page.screenshot({ path: path.join(OUT, 'screen-1360.png') });
  report.render = await page.evaluate(() => window.__travelerStudio.report());
  await page.evaluate(() => window.__travelerStudio.goStep(2));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#savePng')]);
  const saved = path.join(OUT, 'saved.png');
  await dl.saveAs(saved);
  const preview = await page.evaluate(() => document.getElementById('card').toDataURL('image/png'));
  fs.writeFileSync(path.join(OUT, 'preview.png'), Buffer.from(preview.split(',')[1], 'base64'));
  const b64 = fs.readFileSync(saved).toString('base64');
  report.saved = await page.evaluate(async (data) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
    const a = document.createElement('canvas'); a.width = img.naturalWidth; a.height = img.naturalHeight;
    a.getContext('2d').drawImage(img, 0, 0);
    const p = document.getElementById('card');
    const da = a.getContext('2d').getImageData(0, 0, a.width, a.height).data;
    const db = p.getContext('2d').getImageData(0, 0, p.width, p.height).data;
    let diff = 0;
    if (da.length === db.length) for (let k = 0; k < da.length; k += 4) if (Math.abs(da[k] - db[k]) + Math.abs(da[k + 1] - db[k + 1]) + Math.abs(da[k + 2] - db[k + 2]) > 6) diff++;
    return { width: img.naturalWidth, height: img.naturalHeight, differentPixels: da.length === db.length ? diff : -1 };
  }, b64);
  report.genderShown = await page.evaluate(() => window.__travelerStudio.state().gender !== 'hidden');
  await ctx.close();
}

fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
await browser.close();
if (srv) srv.close();
const ok = report.errors.length === 0 && report.saved.width === 1600 && report.saved.height === 900 && report.saved.differentPixels === 0 && report.render.truncated.length === 0;
process.exit(ok ? 0 : 1);

#!/usr/bin/env node
// 星縁（自己紹介カード）の見本画像（1920×1080・JPEG）を作る。node build.mjs → node tools/seien-card.mjs → もう一度 node build.mjs
//   site/_seien/card.html（試作のビルドが data/site.json の seien.sample から作る型紙）を Chromium で撮影し、src/seien/card-sample.jpg に保存する。
//   見本は架空のプロフィールを、このサイト独自の素材（幾何学の図形・同梱フォント）だけで組んだもの。開発中のカード（別ブランチ）の素材は使わない。
//   型紙は 1200×675 で組み、1.6 倍で撮る（スマホ幅 358px に縮めても主な文字が約 12px 以上になる大きさ）。外部には接続しない。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadChromium } from './playwright.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (!fs.existsSync(path.join(ROOT, 'site/_seien/card.html'))) { console.error('site/_seien/card.html がありません。先に node build.mjs（試作のビルド）を実行してください。'); process.exit(1); }
const OUT = path.join(ROOT, 'src/seien');
fs.mkdirSync(OUT, { recursive: true });
const { chromium } = loadChromium();
const { start } = await import(path.join(ROOT, 'serve.mjs'));
const srv = await start(0);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 675 }, deviceScaleFactor: 1.6 });
await ctx.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
const pg = await ctx.newPage();
await pg.goto(`http://127.0.0.1:${srv.address().port}/_seien/card.html`, { waitUntil: 'load' });
await pg.evaluate(() => document.fonts.ready);
const over = await pg.evaluate(() => [...document.querySelectorAll('.right > *, .facts, .tags')].filter((e) => e.getBoundingClientRect().right > 1160 || e.getBoundingClientRect().bottom > 640).map((e) => e.className));
await pg.screenshot({ path: path.join(OUT, 'card-sample.jpg'), type: 'jpeg', quality: 84 });
await browser.close(); srv.close();
console.log(`src/seien/card-sample.jpg を作成${over.length ? `（はみ出し：${over.join(', ')}）` : ''}`);

#!/usr/bin/env node
// 記事ごとの OGP 画像（1200×630・JPEG）を作る。node build.mjs のあとに node tools/ogp.mjs → もう一度 node build.mjs
//   site/_ogp/<slug>.html（試作のビルドが作る型紙。同梱フォントと記事の扉絵を使う）を Chromium で撮影し、src/ogp/<slug>.jpg に保存する。
//   build.mjs は src/ogp/<slug>.jpg があれば og:image に使う（記事の前置きの ogImage が優先）。
//   画像は記事の題名・カテゴリーから作るので、題名を変えたら作り直す。外部には接続しない。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadChromium } from './playwright.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'site/_ogp');
if (!fs.existsSync(SRC)) { console.error('site/_ogp がありません。先に node build.mjs（試作のビルド）を実行してください。'); process.exit(1); }
const OUT = path.join(ROOT, 'src/ogp');
fs.mkdirSync(OUT, { recursive: true });
const { chromium } = loadChromium();
const { start } = await import(path.join(ROOT, 'serve.mjs'));
const srv = await start(0);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await ctx.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
const pg = await ctx.newPage();
const only = process.argv.slice(2);
let n = 0;
for (const f of fs.readdirSync(SRC).filter((x) => x.endsWith('.html'))) {
  const slug = f.replace(/\.html$/, '');
  if (only.length && !only.includes(slug)) continue;
  await pg.goto(`http://127.0.0.1:${srv.address().port}/_ogp/${f}`, { waitUntil: 'load' });
  await pg.evaluate(() => document.fonts.ready);
  await pg.screenshot({ path: path.join(OUT, `${slug}.jpg`), type: 'jpeg', quality: 82 });
  n++;
}
await browser.close(); srv.close();
console.log(`OGP 画像 ${n}件 → src/ogp/（node build.mjs で og:image に反映）`);

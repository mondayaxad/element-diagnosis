#!/usr/bin/env node
// 旅人の記録（仮称）β1 カードメーカーのブラウザ確認（Playwright・Chromium）。
//   実行: node scripts/build-public.js && node scripts/traveler-e2e.mjs [--base http://localhost:8765] [--out <dir>]
//     --base を省くと dist/ を一時的な静的サーバーで配信する。
//   確かめること
//     ・長文・全角24字・絵文字・多言語・空欄 × 3テーマ × 段階（0/3/5/6）で、文字の切れ（…）・はみ出しが無い
//     ・35タイプ × 3テーマで切れが無い
//     ・画像（縦長・横長・透過 PNG）を読み込める。保存した PNG が 1600×900 で、EXIF などの付加情報を含まない
//     ・比較見本の表示中は保存できない、ニックネームが空なら保存できない
//     ・320px・390px（iPhone 13）・1280px で横スクロールが出ない、操作部品の高さが 44px 以上、ブラウザの「戻る」で手順だけが戻り入力は残る
//     ・本番のドメイン名では準備中の表示だけ（作成画面を出さない）
//     ・ページのエラー（pageerror・console.error）が無い
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const OUT = arg('--out');
if (OUT) fs.mkdirSync(OUT, { recursive: true });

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

// テスト用の画像（人物風の図形。外部の画像は使わない）を PNG で作る
function pngOf(w, h, alpha) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const o = y * (w * 4 + 1) + 1 + x * 4;
      const dx = (x - w / 2) / (Math.min(w, h) * 0.2), dy = (y - h * 0.42) / (Math.min(w, h) * 0.24);
      const head = dx * dx + dy * dy < 1;
      const body = y > h * 0.62 && Math.abs(x - w / 2) < w * 0.35;
      const c = head ? [236, 205, 186] : body ? [32, 34, 48] : [50 + 80 * y / h, 70 + 80 * y / h, 100 + 80 * y / h];
      raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2]; raw[o + 3] = alpha && !head && !body ? 0 : 255;
    }
  }
  const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
function pngInfo(buf) {
  const sig = buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const chunks = []; let o = 8;
  while (o < buf.length) { const len = buf.readUInt32BE(o); chunks.push(buf.toString('latin1', o + 4, o + 8)); o += 12 + len; }
  return { sig, w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), chunks };
}

const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); };

(async () => {
  let base = arg('--base'), srv = null;
  if (!base) { srv = await serve(path.join(ROOT, 'dist')); base = `http://127.0.0.1:${srv.address().port}`; }
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {});
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'traveler-'));
  const imgs = { tall: [1200, 1600, false], wide: [2400, 1200, false], transparent: [800, 800, true] };
  for (const [k, [w, h, a]] of Object.entries(imgs)) fs.writeFileSync(path.join(tmp, k + '.png'), pngOf(w, h, a));

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(`${base}/traveler`, { waitUntil: 'networkidle' });
  check(await page.isVisible('#studio'), '作成画面が表示されない');

  const cases = [
    { label: 'long-jp', name: '星を数える旅の途中で出会った風の詩人', oshi: ['とても長い推しの名前ですよ', 'もう一人の長い推し名前', '三人目の推しキャラクター'], bio: '原神を始めて三年目。探索と景色の写真が好きで、マルチでのんびり一緒に冒険してくれる方を探しています。気軽に声をかけてください！', tags: ['探索好き', '聞き上手', 'カフェ巡り', '推しを極める', '読書', '夜型'], devices: ['PC', 'PS5', 'PS4', 'iOS', 'Android', 'Xbox'], gender: 'other', vc: 'sometimes', ar: '60', timeShow: true, timeStart: '23:30', timeEnd: '02:00', favorites: ['pyro', 'hydro', 'cryo', 'electro', 'anemo', 'geo', 'dendro'] },
    { label: 'fullwidth24', name: 'ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸ' },
    { label: 'emoji', name: '🌸Sakura🌙✨', oshi: ['🐱ねこ', '🍰'], bio: '🎮🎵📷 よろしく〜！🌟🌟🌟' },
    { label: 'multilang', name: 'Ελένη 한글 العربية', oshi: ['Zhongli 钟离', '나히다'], bio: 'Hello! 안녕하세요 / Bonjour / Привет — 気軽にどうぞ。' },
    { label: 'latin-long', name: 'Wolfgang Amadeus Mozart X', bio: 'abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqr' },
    { label: 'empty', name: '', oshi: [], bio: '', tags: [], devices: [], gender: 'hidden', vc: 'hidden', ar: '', timeShow: false, favorites: [], eti: { show: false, code: '', keywords: true } },
  ];
  for (const img of [null, 'tall', 'wide', 'transparent']) {
    if (img) { await page.setInputFiles('#file', path.join(tmp, img + '.png')); await page.waitForTimeout(400); }
    for (const c of cases) for (const theme of ['night', 'silver', 'edge']) for (const tier of [0, 3, 5, 6]) {
      const patch = Object.assign({ eti: { show: true, code: 'ANSW', keywords: true } }, c, { theme }); delete patch.label;
      await page.evaluate((p) => window.__travelerStudio.set(p), patch);
      await page.evaluate((t) => window.__travelerStudio.setTier(t), tier);
      const r = await page.evaluate(() => window.__travelerStudio.report());
      check(!r.truncated.length && !r.overflowY, `文字の切れ・はみ出し: ${img || 'no-image'}/${c.label}/${theme}/${tier} ${JSON.stringify(r)}`);
      if (OUT && tier === 0 && (img === 'tall' || img === null)) {
        const data = await page.evaluate(() => document.getElementById('card').toDataURL('image/png'));
        fs.writeFileSync(path.join(OUT, `${img || 'noimg'}-${c.label}-${theme}.png`), Buffer.from(data.split(',')[1], 'base64'));
      }
    }
  }
  await page.evaluate(() => window.__travelerStudio.setTier(0));
  for (const code of Object.keys(await page.evaluate(() => window.TravelerData.TYPES))) for (const theme of ['night', 'silver', 'edge']) {
    await page.evaluate((p) => window.__travelerStudio.set(p), { theme, name: 'Aster', eti: { show: true, code, keywords: true }, accent: 'auto', bio: '気軽に一緒に旅を。', oshi: ['旅の仲間'] });
    const r = await page.evaluate(() => window.__travelerStudio.report());
    check(!r.truncated.length && !r.overflowY, `35タイプ: ${code}/${theme} ${JSON.stringify(r)}`);
  }

  // PNG の保存（実ファイル）
  await page.evaluate(() => window.__travelerStudio.goStep(4));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#savePng')]);
  const buf = fs.readFileSync(await dl.path());
  const info = pngInfo(buf);
  check(info.sig && info.w === 1600 && info.h === 900, `PNG の形式・大きさ: ${JSON.stringify(info)}`);
  check(!info.chunks.some((c) => /eXIf|tEXt|iTXt|zTXt/.test(c)), `PNG に付加情報: ${info.chunks}`);
  check(buf.length < 8 * 1024 * 1024, `PNG が大きすぎる: ${buf.length}`);
  console.log(`PNG: ${info.w}×${info.h} ${(buf.length / 1024).toFixed(0)}KB chunks=${[...new Set(info.chunks)].join(',')}`);
  // 比較見本の表示中・名前が空は保存不可
  await page.evaluate(() => window.__travelerStudio.setTier(3));
  await page.evaluate(() => window.__travelerStudio.goStep(4));
  check(await page.isDisabled('#savePng'), '比較見本の表示中に保存できてしまう');
  await page.evaluate(() => window.__travelerStudio.setTier(0));
  await page.evaluate(() => window.__travelerStudio.set({ name: '' }));
  await page.evaluate(() => window.__travelerStudio.goStep(4));
  check(await page.isDisabled('#savePng'), 'ニックネームが空で保存できてしまう');
  check(!errs.length, `ページのエラー: ${errs.join(' / ')}`);
  await ctx.close();

  // 画面幅（1ページの4セクション。スマホは下に固定ボタン、PC は左に入力・右にプレビュー）
  for (const [label, opt] of [['390', devices['iPhone 13']], ['320', { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true }], ['1280', { viewport: { width: 1280, height: 800 } }]]) {
    const c2 = await browser.newContext(opt);
    const p = await c2.newPage();
    await p.goto(`${base}/traveler`, { waitUntil: 'networkidle' });
    await p.evaluate(() => { document.getElementById('secMore').open = true; });
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(ov <= 0, `${label}px 横にはみ出す: ${ov}px`);
    const order = await p.evaluate(() => [...document.querySelectorAll('.sec')].map((e) => e.id).join(','));
    check(order === 'secDesign,secName,secBasic,secMore,secDone', `${label}px セクションの順番: ${order}`);
    if (OUT) await p.screenshot({ path: path.join(OUT, `ui-${label}.png`), fullPage: true });
    // 操作できる部品は高さ 44px 以上（トグル・スライダーは行全体が押せる高さで確かめる）
    const small = await p.evaluate(() => [...document.querySelectorAll('.sec button, .sec a.btn, .sec input[type=range], .sec label.switch, .sec summary, #dockBtn, header a')]
      .filter((e) => e.offsetParent && !e.closest('#compareBox')).map((e) => ({ t: (e.textContent || e.id).trim().slice(0, 10), h: Math.round(e.getBoundingClientRect().height) })).filter((r) => r.h < 44));
    check(!small.length, `${label}px 44px 未満の操作部品: ${JSON.stringify(small)}`);
    const dock = await p.isVisible('#dockBtn');
    check(dock === (label !== '1280'), `${label}px 下の固定ボタンの表示が誤り`);
    if (label === '1280') {
      const lr = await p.evaluate(() => [document.querySelector('.panel').getBoundingClientRect().left, document.querySelector('.preview').getBoundingClientRect().left]);
      check(lr[0] < lr[1], `PC で入力が左・プレビューが右になっていない: ${lr}`);
    } else {
      await p.click('#dockBtn'); await p.waitForTimeout(700);
      check(await p.evaluate(() => document.getElementById('secDone').getBoundingClientRect().top < window.innerHeight), `${label}px 固定ボタンで完成へ進まない`);
    }
    await p.fill('#name', 'テスト');
    await p.waitForTimeout(400);
    await p.reload({ waitUntil: 'networkidle' });
    check(await p.inputValue('#name') === 'テスト', `${label}px 再読み込みで入力が消える`);
    await c2.close();
  }

  // 本番のドメイン名では準備中だけ（本番ドメインへの要求をこのサーバーの内容で返して確かめる。実際の本番には接続しない）
  const c3 = await browser.newContext();
  await c3.route('https://element-diagnosis-five.vercel.app/**', async (route) => {
    const u = new URL(route.request().url());
    const r = await fetch(base + u.pathname);
    route.fulfill({ status: r.status, headers: { 'content-type': r.headers.get('content-type') || 'text/plain' }, body: Buffer.from(await r.arrayBuffer()) });
  });
  await c3.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
  const p3 = await c3.newPage();
  try {
    await p3.goto('https://element-diagnosis-five.vercel.app/traveler', { waitUntil: 'domcontentloaded' });
    await p3.waitForFunction(() => document.getElementById('closed') && (!document.getElementById('closed').hidden || !document.getElementById('studio').hidden), null, { timeout: 10000 });
    const g = await p3.evaluate(() => ({ host: location.hostname, closed: !document.getElementById('closed').hidden, studio: !document.getElementById('studio').hidden }));
    check(g.closed && !g.studio, '本番のドメイン名で作成画面が出る: ' + JSON.stringify(g));
  } catch (e) { check(false, '本番ドメインの確認に失敗: ' + e.message); }
  await c3.close();

  await browser.close();
  if (srv) srv.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  if (failures.length) { console.error('NG\n' + failures.join('\n')); process.exit(1); }
  console.log('traveler-e2e: OK');
})();

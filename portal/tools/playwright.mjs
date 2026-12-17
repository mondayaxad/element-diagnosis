// Playwright（Chromium）を読み込む。テスト（tests/check.mjs）と OGP 画像の生成（tools/ogp.mjs）で共用。
//   通常：npm i（package.json の devDependencies の playwright）→ npx playwright install chromium
//   すでに別の場所に入っている時：PLAYWRIGHT_MODULE=<playwright のフォルダ> を指定
import { createRequire } from 'node:module';
import path from 'node:path';
export function loadChromium() {
  const req = createRequire(import.meta.url);
  const tries = [process.env.PLAYWRIGHT_MODULE, 'playwright'].filter(Boolean);
  for (const t of tries) {
    try { const m = req(t.startsWith('/') ? path.resolve(t) : t); return { chromium: m.chromium, version: (() => { try { return req(path.join(t.startsWith('/') ? t : path.dirname(req.resolve('playwright/package.json')), 'package.json')).version; } catch { return 'unknown'; } })() }; } catch { /* 次へ */ }
  }
  console.error('Playwright が見つかりません。monday-portal で `npm i` と `npx playwright install chromium` を実行するか、PLAYWRIGHT_MODULE に playwright のフォルダを指定してください（README「テスト」）。');
  process.exit(3);
}

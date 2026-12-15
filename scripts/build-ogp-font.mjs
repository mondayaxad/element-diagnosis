#!/usr/bin/env node
// 元素診断の共有カード用フォント（assets/ogp/fonts/noto-serif-jp-700-og.woff）を作り直す。
//   Noto Serif JP 700（SIL Open Font License 1.1。Google Fonts）を、収録文字だけに絞った WOFF。
//   収録文字 = assets/ogp/fonts/og-chars.txt（既存の収録文字）＋ api/_og-data.mjs の名前すべて。
//   キャラクターやタイプ名を足したら実行し、続けて node scripts/build-ogp-bases.mjs で api/_og-font.mjs を更新する。
//   実行: node scripts/build-ogp-font.mjs          → WOFF と og-chars.txt を書き出す
//         node scripts/build-ogp-font.mjs --chars  → 収録する文字だけを表示する
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TYPE_NAME, ELEMENT_NAME, WEAPON_NAME, NATION_NAME, CHAR_NAMES } from '../api/_og-data.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHARS_FILE = path.join(ROOT, 'assets/ogp/fonts/og-chars.txt');
const OUT = path.join(ROOT, 'assets/ogp/fonts/noto-serif-jp-700-og.woff');
const UA = 'Mozilla/5.0 (Windows NT 6.1) AppleWebKit/534.30 (KHTML, like Gecko) Safari/534.30'; // WOFF を返させる

export function ogChars() {
  const base = fs.readFileSync(CHARS_FILE, 'utf8').replace(/\n/g, '');
  const parts = [base, ...Object.values(TYPE_NAME).flatMap((w) => Object.values(w)), ...Object.values(ELEMENT_NAME), ...Object.values(WEAPON_NAME),
    ...Object.values(NATION_NAME), ...CHAR_NAMES];
  return [...new Set(parts.join(''))].sort().join('');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const chars = ogChars();
  if (process.argv.includes('--chars')) { console.log(chars.length, chars); process.exit(0); }
  const css = await (await fetch(`https://fonts.googleapis.com/css2?family=Noto+Serif+JP:wght@700&text=${encodeURIComponent(chars)}`, { headers: { 'User-Agent': UA } })).text();
  const url = (css.match(/src:\s*url\(([^)]+)\)\s*format\('woff'\)/) || [])[1];
  if (!url) throw new Error('no woff in Google Fonts response');
  const res = await fetch(url);
  if (!res.ok) throw new Error(`font download failed: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(OUT, buf);
  fs.writeFileSync(CHARS_FILE, chars + '\n');
  console.log(`wrote ${path.relative(ROOT, OUT)}: ${chars.length} chars, ${buf.length} B`);
}

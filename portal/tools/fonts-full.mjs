// 同梱フォントを「サイトで使う文字だけ」の軽量版から、全文字の完全版に差し替える（任意）。
// 記事を増やして、軽量版に無い漢字が出てきた時に使う（build.mjs が警告を出す）。
//   1) npm i --no-save @fontsource/shippori-mincho-b1@5 @fontsource/zen-kaku-gothic-new@5 @fontsource/cormorant-garamond@5 @fontsource/ibm-plex-mono@5
//   2) node tools/fonts-full.mjs            （node_modules の場所を変える時は第1引数、出力先を変える時は第2引数で指定）
// 軽量版を作り直す時（tools/fonts-subset.py）は、完全版を src/fonts ではなく別のフォルダに出す：node tools/fonts-full.mjs node_modules .fonts-full
// 完全版は約20MB。ページは unicode-range で使う分だけ読むので、表示の速さはほぼ変わらない。
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const NM = path.resolve(process.argv[2] || path.join(ROOT, 'node_modules'));
const OUT = path.resolve(process.argv[3] || path.join(ROOT, 'src/fonts'));
const WANT = { 'shippori-mincho-b1': ['400', '600', '800'], 'zen-kaku-gothic-new': ['400', '500', '700'], 'cormorant-garamond': ['500', '500-italic', '600'], 'ibm-plex-mono': ['400', '500'] };

for (const fam of Object.keys(WANT)) {
  if (!fs.existsSync(path.join(NM, '@fontsource', fam))) { console.error(`@fontsource/${fam} が ${NM} にありません。先に手順 1 の npm i を実行してください。`); process.exit(1); }
}
fs.rmSync(path.join(OUT, 'files'), { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'files'), { recursive: true });
let css = '/* 同梱フォント・完全版（SIL Open Font License 1.1。@fontsource 5 の woff2 を複製。tools/fonts-full.mjs で生成） */\n';
let n = 0;
for (const [fam, weights] of Object.entries(WANT)) {
  const dir = path.join(NM, '@fontsource', fam);
  for (const w of weights) {
    const src = fs.readFileSync(path.join(dir, `${w}.css`), 'utf8')
      .replace(/,\s*url\(\.\/files\/[^)]+\.woff\) format\('woff'\)/g, '')
      .replace(/url\(\.\/files\//g, 'url(files/');
    css += src + '\n';
    for (const m of src.matchAll(/url\(files\/([^)]+\.woff2)\)/g)) { fs.copyFileSync(path.join(dir, 'files', m[1]), path.join(OUT, 'files', m[1])); n++; }
  }
  fs.copyFileSync(path.join(dir, 'LICENSE'), path.join(OUT, `LICENSE-${fam}.txt`));
}
fs.writeFileSync(path.join(OUT, 'fonts.css'), css);
fs.rmSync(path.join(OUT, 'chars.txt'), { force: true }); // 完全版は文字の制限がない
console.log(`完全版：woff2 ${n} ファイル → ${path.relative(ROOT, OUT) || OUT}/`);

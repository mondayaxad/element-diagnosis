#!/usr/bin/env node
// 診断結果の共有画像の下地と書体を作る。背景・円・コードのグラデーションは、公開中のカード（js/ogp-card.mjs・lib/jagan-og-card.mjs）をそのまま使う。
//   出力：assets/ogp/orbit/base/<タイプ>.jpg（35。背景・円・見出し・コード・タイプ名）・base/dti-<人物ID>.jpg（11）・base/dti-none.jpg（背景・円・見出し・紋章）
//         assets/ogp/orbit/emblem/<人物ID>.png（元素診断124。円の中央に重ねる紋章）・chip/*.png（印。icons/ の元画像から）・icons/je-<元素>.png（クリスタルの元画像を渡した時）、api/_orbit-og-font.mjs
//   実行: node scripts/build-orbit-ogp.mjs [クリスタルの元画像のフォルダ（pyro.png など7点）]   （開発用。Playwright と @vercel/og を使う）
//   人物・タイプ名・属性の名前・固定の文言を変えたら作り直してコミットする
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { ImageResponse } from '@vercel/og';
import { ORBIT_CHARACTERS } from '../lib/orbit-characters.mjs';
import { TONE, ringNodes, CENTER, EMBLEM, ICON } from '../lib/orbit-ogp.mjs';
import { CARD_BG, ornamentSvg } from '../lib/jagan-og-card.mjs';
import { buildOgpCardTree } from '../js/ogp-card.mjs';
import { ELEMENT_KEY, OGP_LAYOUT } from '../js/ogp-theme.mjs';
import { TYPE_NAME, CHAR_NAMES, PACK_ELEMENTS, PACK_WEAPONS, PACK_NATIONS, ELEMENT_CODE, WEAPON_CODE } from '../api/_og-data.mjs';
import { BUNDLE } from '../jagan/engine/data.mjs';
import { ELEMENT_NAME } from '../jagan/site-copy.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, 'assets/ogp/orbit');
const CRYSTAL = process.argv[2] ? path.resolve(process.argv[2]) : null;
const UA = 'Mozilla/5.0 (Windows NT 6.1) AppleWebKit/534.30 (KHTML, like Gecko) Safari/534.30'; // WOFF を返させる
const uniq = (a) => [...new Set(a.join(''))].sort().join('');
async function font(family, weight, text) {
  const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family}:wght@${weight}&text=${encodeURIComponent(text)}`, { headers: { 'User-Agent': UA } })).text();
  const url = (css.match(/src:\s*url\(([^)]+)\)\s*format\('woff'\)/) || [])[1];
  if (!url) throw new Error('no woff: ' + family);
  const r = await fetch(url); if (!r.ok) throw new Error('font ' + r.status);
  return Buffer.from(await r.arrayBuffer()).toString('base64');
}
const labels = [...PACK_ELEMENTS, ...PACK_WEAPONS, ...PACK_NATIONS, ...BUNDLE.core.elements.map((e) => e.label), ...BUNDLE.dti.aspects.map((a) => a.label), ...Object.values(ELEMENT_NAME)];
const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789% —';
const fixed = [...Object.values(TONE).map((t) => t.title), '異相一致度', AZ];
const names = [...Object.values(TYPE_NAME).flatMap((w) => Object.values(w)), ...BUNDLE.dti.patterns.map((p) => p.name), ...CHAR_NAMES, ...BUNDLE.characters.characters.map((c) => c.name), AZ];
const chars400 = uniq([...labels, ...fixed]), chars700 = uniq(names);
const F = { ORBIT_SERIF_400: await font('Noto+Serif+JP', 400, chars400), ORBIT_SERIF_700: await font('Noto+Serif+JP', 700, chars700), ORBIT_LATIN_500: await font('Cormorant+Garamond', 500, uniq([AZ])) };
fs.writeFileSync(path.join(ROOT, 'api/_orbit-og-font.mjs'), '// 生成物：scripts/build-orbit-ogp.mjs が作る。手で編集しない。\n// Noto Serif JP 400/700・Cormorant Garamond 500 の部分集合（WOFF・base64）。SIL Open Font License 1.1\n'
  + `export const ORBIT_CHARS_400 = ${JSON.stringify(chars400)};\nexport const ORBIT_CHARS_700 = ${JSON.stringify(chars700)};\n` + Object.entries(F).map(([k, v]) => `export const ${k} = '${v}';\n`).join(''));

const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
const b64 = (f) => fs.readFileSync(path.join(ROOT, f)).toString('base64');
const save = (f, data) => { const q = path.join(OUT, f); fs.mkdirSync(path.dirname(q), { recursive: true }); fs.writeFileSync(q, data); };

// 1. 元素診断の下地：公開中のカードの下地から、下の帯だけを外したもの（同じ描き方・同じ書体）
const og = fs.readFileSync(path.join(ROOT, 'assets/ogp/fonts/noto-serif-jp-700-og.woff'));
for (const el of PACK_ELEMENTS) for (const w of PACK_WEAPONS) {
  const code = ELEMENT_CODE[el] + WEAPON_CODE[w];
  const tree = buildOgpCardTree({ code, typeName: TYPE_NAME[el][w], element: el }, { part: 'base', band: false, fontSerif: 'N', fontSans: 'N', backgroundUrl: 'data:image/jpeg;base64,' + b64(`assets/ogp/backgrounds/${ELEMENT_KEY[el]}.jpg`) });
  const png = Buffer.from(await new ImageResponse(tree, { width: 1200, height: 630, fonts: [{ name: 'N', data: og, weight: 700, style: 'normal' }] }).arrayBuffer());
  await p.setContent(`<style>*{margin:0}img{display:block}</style><img src="data:image/png;base64,${png.toString('base64')}">`); await p.waitForFunction(() => document.images[0].complete && document.images[0].naturalWidth);
  save(`base/${code}.jpg`, await p.screenshot({ type: 'jpeg', quality: 92 }));
}

// 2. 邪眼診断の下地：公開中のカードの背景・額縁・円（中央の目の代わりに、ファトゥスの紋章）
const L = OGP_LAYOUT, face = `@font-face{font-family:S;font-weight:400;src:url(data:font/woff;base64,${F.ORBIT_SERIF_400})}`;
const css = Object.entries(CARD_BG).map(([k, v]) => k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()) + ':' + v).join(';');
for (const id of ['none', ...Object.keys(ORBIT_CHARACTERS.dti)]) {
  const at = CENTER.dti, R = 280, m = id === 'none' ? '' : `<div class="m"><img src="data:image/webp;base64,${b64(`assets/orbit/motifs/${id}.webp`)}"></div>`;
  await p.setContent(`<style>${face}*{margin:0;box-sizing:border-box}body{position:relative;width:1200px;height:630px;overflow:hidden;${css}}
    .o{position:absolute;left:${at.x - R}px;top:${at.y - R}px;width:560px;height:560px}.f{position:absolute;inset:22px;border:1.5px solid rgba(216,184,120,.32);border-radius:22px}
    .k{position:absolute;left:${L.padLeft}px;top:${L.header.top}px;font:400 ${L.header.size}px/1 S;letter-spacing:${L.header.tracking}px;color:#d8b878;white-space:nowrap}
    .m{position:absolute;left:${at.x - 165}px;top:${at.y - 165}px;width:330px;height:330px;display:flex}.m img{width:100%;height:100%;object-fit:contain}</style>
    <div class="o">${ornamentSvg(undefined, null, id === 'none' ? null : ringNodes(id))}</div><div class="f"></div><div class="k">${TONE.dti.title} — MY RESULT</div>${m}`);
  await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  save(`base/dti-${id}.jpg`, await p.screenshot({ type: 'jpeg', quality: 92 }));
}

// 3. 元素診断の紋章：図案をそのまま、置く大きさにする。4. 邪眼のクリスタル：縁の薄いにじみだけを消す。5. 印は、置く大きさ（等倍）にして chip/ に出す（実行時に縮めると粗くなるため）
await p.setContent('');
const pic = (src, type, S, w, hgt, cut) => p.evaluate(async ([src, type, S, w, hgt, cut]) => {
  const im = new Image(); im.src = `data:${type};base64,${src}`; await im.decode();
  const t = document.createElement('canvas'); t.width = im.width; t.height = im.height; const x = t.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, im.width, im.height), a = d.data; let x1 = im.width, y1 = im.height, x2 = 0, y2 = 0;
  for (let i = 3; i < a.length; i += 4) {
    if (cut) a[i] = Math.max(0, Math.min(255, Math.round((a[i] - cut) * 255 / (235 - cut))));
    if (a[i] > 25) { const q = (i - 3) / 4, X = q % im.width, Y = (q - X) / im.width; if (X < x1) x1 = X; if (X > x2) x2 = X; if (Y < y1) y1 = Y; if (Y > y2) y2 = Y; }
  }
  if (cut) x.putImageData(d, 0, 0);
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  const sw = x2 - x1 + 1, sh = y2 - y1 + 1, k = Math.min(w / sw, hgt / sh); g.drawImage(t, x1, y1, sw, sh, S / 2 - sw * k / 2, S / 2 - sh * k / 2, sw * k, sh * k);
  return c.toDataURL('image/png').split(',')[1];
}, [src, type, S, w, hgt, cut]);
for (const id of Object.keys(ORBIT_CHARACTERS.eti)) save(`emblem/${id}.png`, Buffer.from(await pic(b64(`assets/orbit/motifs/${id}.webp`), 'image/webp', EMBLEM, 316, 250, 0), 'base64'));
if (CRYSTAL) for (const e of Object.values(ELEMENT_KEY)) save(`icons/je-${e}.png`, Buffer.from(await pic(fs.readFileSync(path.join(CRYSTAL, e + '.png')).toString('base64'), 'image/png', 208, 204, 204, 90), 'base64'));
for (const n of fs.readdirSync(path.join(OUT, 'icons'))) { const k = ICON[n.slice(0, 2)]; save('chip/' + n, Buffer.from(await pic(b64('assets/ogp/orbit/icons/' + n), 'image/png', k, k, k, 0), 'base64')); }
await b.close();
console.log('ok', chars400.length, chars700.length);

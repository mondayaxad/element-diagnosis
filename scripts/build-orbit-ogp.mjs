#!/usr/bin/env node
// 診断結果の共有画像の下地を作る（納品キットの参照レンダラー render-reference.cjs の描き方を、同じ座標で使う）。
//   出力：assets/ogp/orbit/left-{eti,dti}.jpg・right/<人物ID>.jpg（135）・right/none-{eti,dti}.jpg・icons/*.png、api/_orbit-og-font.mjs
//   実行: node scripts/build-orbit-ogp.mjs <キットのフォルダ>   （Playwright の Chromium の canvas で描く。実行時には使わない）
//   人物・タイプ名・属性の名前・固定の文言を変えたら作り直してコミットする
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { ORBIT_CHARACTERS } from '../lib/orbit-characters.mjs';
import { TONE, ringNodes, nameColor, SPLIT } from '../lib/orbit-ogp.mjs';
import { TYPE_NAME, CHAR_NAMES, PACK_ELEMENTS, PACK_WEAPONS, PACK_NATIONS } from '../api/_og-data.mjs';
import { BUNDLE } from '../jagan/engine/data.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const KIT = path.resolve(process.argv[2]), OUT = path.join(ROOT, 'assets/ogp/orbit');
const UA = 'Mozilla/5.0 (Windows NT 6.1) AppleWebKit/534.30 (KHTML, like Gecko) Safari/534.30'; // WOFF を返させる
const uniq = (a) => [...new Set(a.join(''))].sort().join('');
async function font(family, weight, text) {
  const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family}:wght@${weight}&text=${encodeURIComponent(text)}`, { headers: { 'User-Agent': UA } })).text();
  const url = (css.match(/src:\s*url\(([^)]+)\)\s*format\('woff'\)/) || [])[1];
  if (!url) throw new Error('no woff: ' + family);
  const r = await fetch(url); if (!r.ok) throw new Error('font ' + r.status);
  return Buffer.from(await r.arrayBuffer()).toString('base64');
}
const labels = [...PACK_ELEMENTS, ...PACK_WEAPONS, ...PACK_NATIONS, ...BUNDLE.core.elements.map((e) => e.label), ...BUNDLE.dti.aspects.map((a) => a.label)];
const fixed = [...Object.values(TONE).flatMap((t) => [t.title, t.self, t.near]), '邪眼位相一致度 0123456789%'];
const names = [...Object.values(TYPE_NAME).flatMap((w) => Object.values(w)), ...BUNDLE.dti.patterns.map((p) => p.name), ...CHAR_NAMES, ...BUNDLE.characters.characters.map((c) => c.name)];
const chars400 = uniq([...labels, ...fixed]), chars700 = uniq(names), latin = uniq(['ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789%× ']);
const F = { ORBIT_SERIF_400: await font('Noto+Serif+JP', 400, chars400), ORBIT_SERIF_700: await font('Noto+Serif+JP', 700, chars700), ORBIT_LATIN_500: await font('Cormorant+Garamond', 500, latin), ORBIT_LATIN_700: await font('Cormorant+Garamond', 700, latin) };
fs.writeFileSync(path.join(ROOT, 'api/_orbit-og-font.mjs'), '// 生成物：scripts/build-orbit-ogp.mjs が作る。手で編集しない。\n// Noto Serif JP 400/700・Cormorant Garamond 500/700 の部分集合（WOFF・base64）。SIL Open Font License 1.1。\n'
  + `export const ORBIT_CHARS_400 = ${JSON.stringify(chars400)};\nexport const ORBIT_CHARS_700 = ${JSON.stringify(chars700)};\n` + Object.entries(F).map(([k, v]) => `export const ${k} = '${v}';\n`).join(''));

const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch(), p = await b.newPage();
await p.exposeFunction('readB64', (f) => { const q = path.resolve(f); if (!q.startsWith(KIT + path.sep) && !q.startsWith(ROOT + path.sep)) throw new Error('path'); return fs.readFileSync(q).toString('base64'); });
await p.exposeFunction('saveB64', (f, s) => { const q = path.join(OUT, f); fs.mkdirSync(path.dirname(q), { recursive: true }); fs.writeFileSync(q, Buffer.from(s, 'base64')); });
await p.setContent('<canvas id="c" width="1200" height="630"></canvas>');
const chars = ['eti', 'dti'].flatMap((mode) => [{ mode, id: 'none-' + mode, name: '', nodes: ringNodes(mode, null) },
  ...Object.entries(ORBIT_CHARACTERS[mode]).map(([id, c]) => ({ mode, id, name: c.name, nodes: ringNodes(mode, id), color: nameColor(mode === 'dti' ? c.fatuiColors[0] : c.colors[0]) }))]);
const icons = [];
const add = (dir, ext, pre, map) => fs.readdirSync(path.join(KIT, 'ogp/assets', dir)).filter((n) => n.endsWith(ext)).forEach((n) => icons.push([path.join(KIT, 'ogp/assets', dir, n), pre + map(n.slice(0, -4))]));
add('elements', '.png', 'el-', (n) => n.slice(3)); add('weapons/dark', '.png', 'wp-', (n) => n.slice(3)); add('regions/dark', '.png', 'rg-', (n) => n.slice(3));
add('dti-elements', '.png', 'je-', (n) => n); add('phases', '.png', 'ph-', (n) => n);

await p.evaluate(async ({ F, TONE, chars, icons, kit, root, SPLIT }) => {
  for (const [n, k, w] of [['J', 'ORBIT_SERIF_400', '400'], ['J', 'ORBIT_SERIF_700', '700'], ['L', 'ORBIT_LATIN_500', '400'], ['L', 'ORBIT_LATIN_700', '700']]) {
    const f = new FontFace(n, `url(data:font/woff;base64,${F[k]})`, { weight: w }); await f.load(); document.fonts.add(f);
  }
  const W = 1200, H = 630, C = document.getElementById('c'), c = C.getContext('2d');
  const load = async (f, type) => { const i = new Image(); i.src = `data:${type};base64,${await readB64(f)}`; await i.decode(); return i; };
  const txt = (s, x, y, size, color, { bold = false, align = 'left', max = 800 } = {}) => {
    c.textAlign = align; c.textBaseline = 'middle'; const set = () => { c.font = `${bold ? 700 : 400} ${size}px J`; }; set(); c.fillStyle = color;
    const w = c.measureText(s).width; if (w > max) { size *= max / w; set(); } c.fillText(s, x, y + size * .04);
  };
  const tracked = (t, x, y, size, col, sp, fam) => { c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = `400 ${size}px ${fam}`; c.fillStyle = col; const dy = fam === 'J' ? size * .04 : 0; for (const ch of t) { c.fillText(ch, x, y + dy); x += c.measureText(ch).width + sp; } return x; };
  const line = (x, y, x2, y2, s, w = 1) => { c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.strokeStyle = s; c.lineWidth = w; c.stroke(); };
  const grad = (x, y, x2, y2, st) => { const g = c.createLinearGradient(x, y, x2, y2); st.forEach(([q, k]) => g.addColorStop(q, k)); return g; };
  const radial = (x, y, r, st) => { const g = c.createRadialGradient(x, y, 0, x, y, r); st.forEach(([q, k]) => g.addColorStop(q, k)); return g; };
  const fill = (x, y, w, h, k) => { c.fillStyle = k; c.fillRect(x, y, w, h); };
  const ring = (x, y, r, col, w = 1) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.strokeStyle = col; c.lineWidth = w; c.stroke(); };
  const dot = (x, y, r, k) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = k; c.fill(); };
  const star = (x, y, s, col) => { c.beginPath(); [[0, -1], [.22, -.2], [1, 0], [.22, .2], [0, 1], [-.22, .2], [-1, 0], [-.22, -.2]].forEach(([a, b], i) => (i ? c.lineTo : c.moveTo).call(c, x + s * a, y + s * b)); c.closePath(); c.fillStyle = col; c.fill(); };
  const glow = (x, y, r, col, a) => fill(x - r, y - r, r * 2, r * 2, radial(x, y, r, [[0, col + a], [1, '#00000000']]));
  const bounds = (im) => {
    const cv = new OffscreenCanvas(im.width, im.height), x = cv.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, im.width, im.height).data;
    let x1 = im.width, y1 = im.height, x2 = 0, y2 = 0;
    for (let y = 0; y < im.height; y++) for (let i = 0; i < im.width; i++) if (d[(y * im.width + i) * 4 + 3] > 25) { x1 = Math.min(x1, i); x2 = Math.max(x2, i); y1 = Math.min(y1, y); y2 = Math.max(y2, y); }
    const a = Math.max(0, x1 - 3), b2 = Math.max(0, y1 - 3); return [a, b2, Math.min(im.width, x2 + 4) - a, Math.min(im.height, y2 + 4) - b2];
  };
  const lake = await load(kit + '/orbit/assets/night-lake.webp', 'image/webp');
  const bg = (dti) => {
    c.clearRect(0, 0, W, H); const s = Math.max(W / lake.width, H / lake.height); c.drawImage(lake, (W - lake.width * s) / 2, (H - lake.height * s) / 2, lake.width * s, lake.height * s);
    if (dti) {
      c.save(); c.globalCompositeOperation = 'color'; fill(0, 0, W, H, '#9a3d50'); c.restore();
      fill(0, 0, W, H, grad(0, 0, W, 0, [[0, '#10060dee'], [.44, '#170a13c4'], [1, '#22091059']])); fill(0, 0, W, H, grad(0, 0, 0, H, [[0, '#09040b85'], [.65, '#15071015'], [1, '#08050999']]));
    } else {
      fill(0, 0, W, H, grad(0, 0, W, 0, [[0, '#070c19ed'], [.43, '#07101cca'], [1, '#08132752']])); fill(0, 0, W, H, grad(0, 0, 0, H, [[0, '#07091350'], [.67, '#07111a00'], [1, '#060913a8']]));
    }
    fill(0, 0, W, H, radial(900, 260, 430, [[0, dti ? '#6d233b59' : '#55508c56'], [.6, dti ? '#3e172b20' : '#22395833'], [1, '#00000000']]));
    c.strokeStyle = dti ? '#ac737955' : '#9bbbe657'; c.lineWidth = 1.6; c.beginPath(); c.roundRect(15, 15, W - 30, H - 30, 15); c.stroke();
    c.strokeStyle = dti ? '#c38e8528' : '#b2c7e228'; c.lineWidth = .8; c.beginPath(); c.roundRect(24, 24, W - 48, H - 48, 11); c.stroke();
    [[24, 24], [1176, 24], [24, 606], [1176, 606]].forEach(([x, y]) => star(x, y, 8, dti ? '#e3b7ae' : '#c4dcf4'));
    line(610, 103, 610, 548, grad(0, 103, 0, 548, [[0, '#ffffff00'], [.25, dti ? '#bd8b9169' : '#99c4ed60'], [.75, dti ? '#bd8b9169' : '#99c4ed60'], [1, '#ffffff00']]), 1);
  };
  const orbit = (dti, nodes) => {
    const x = 899, y = 247, r = 150, light = dti ? '#d49b9b' : '#b3d2f4', hi = dti ? '#e8b4bb' : '#a7d9ff';
    nodes.filter((n) => n.color).forEach((n) => glow(x, y, 185, n.color, '18'));
    ring(x, y, r, light + '75', 1.45); ring(x, y, r + 12, light + '29', .8); c.save(); c.setLineDash([1.6, 5]); ring(x, y, r - 18, light + '52', 1); c.restore();
    const ax = (k) => [[0, '#ffffff00'], [.12, light + k], [.44, '#ffffff00'], [.56, '#ffffff00'], [.88, light + k], [1, '#ffffff00']];
    line(x - r - 18, y, x + r + 18, y, grad(x - r - 18, 0, x + r + 18, 0, ax('47'))); line(x, y - r - 18, x, y + r + 18, grad(0, y - r - 18, 0, y + r + 18, ax('40')));
    if (dti) { c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); c.lineWidth = .7; c.strokeStyle = light + '44'; c.stroke(); }
    for (const n of nodes) {
      const xx = x + r * Math.cos(n.angle), yy = y + r * Math.sin(n.angle);
      if (n.color) { glow(xx, yy, 38, n.color, 'd0'); glow(xx, yy, 19, n.color, 'cc'); ring(xx, yy, 11, n.color + 'c8', 1.3); star(xx, yy, 12, n.color); star(xx, yy, 5, '#f4feff'); }
      else if (n.cardinal) star(xx, yy, 6, hi + '9a'); else dot(xx, yy, 3.5, light + '80');
    }
    if (!dti) for (const a of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]) star(x + (r + 12) * Math.cos(a), y + (r + 12) * Math.sin(a), 6, light + 'b9');
  };
  const save = async (f, x, w) => { const o = document.createElement('canvas'); o.width = w; o.height = H; o.getContext('2d').drawImage(C, -x, 0); await saveB64(f, o.toDataURL('image/jpeg', .93).split(',')[1]); };
  for (const mode of ['eti', 'dti']) {
    const dti = mode === 'dti', t = TONE[mode]; bg(dti);
    const end = tracked(t.title, 61, 62, 27, '#f2eef5', 3, 'J'); line(end + 14, 62, end + 51, 62, t.tint + '8c'); tracked('MY RESULT', end + 66, 62, 23, t.tint, 3, 'L');
    txt(t.self, 62, 139, 25, t.muted); line(61, 366, 555, 366, grad(61, 0, 555, 0, [[0, t.tint + '6e'], [.8, t.tint + '33'], [1, '#ffffff00']]));
    if (dti) { txt('邪眼', 112, 485, 23, t.muted); txt('異相', 272, 485, 23, t.muted); }
    await save(`left-${mode}.jpg`, 0, SPLIT);
  }
  c.imageSmoothingQuality = 'high';
  for (const k of chars) {
    const dti = k.mode === 'dti'; bg(dti);
    if (k.name) txt(TONE[k.mode].near, 899, 66, 27, TONE[k.mode].muted, { align: 'center' });
    orbit(dti, k.nodes);
    if (k.name) {
      const im = await load(`${root}/assets/orbit/motifs/${k.id}.webp`, 'image/webp'), [sx, sy, sw, sh] = bounds(im), s = Math.min((dti ? 220 : 280) / sw, (dti ? 243 : 190) / sh);
      c.save(); c.globalCompositeOperation = 'screen'; c.drawImage(im, sx, sy, sw, sh, 899 - sw * s / 2, 247 - sh * s / 2, sw * s, sh * s); c.restore();
      txt(k.name, 899, 439, 60, k.color, { bold: true, align: 'center', max: 490 });
    }
    await save(`right/${k.id}.jpg`, SPLIT, W - SPLIT);
  }
  // 属性の印：42px の枠に、参照レンダラーと同じ大きさ（37×40 に収める）で置いた 2 倍の PNG
  for (const [f, name] of icons) {
    const im = await load(f, 'image/png'), [sx, sy, sw, sh] = bounds(im), s = Math.min(74 / sw, 80 / sh); const o = document.createElement('canvas'); o.width = o.height = 84; const x = o.getContext('2d'); x.imageSmoothingQuality = 'high';
    x.drawImage(im, sx, sy, sw, sh, 42 - sw * s / 2, 42 - sh * s / 2, sw * s, sh * s); await saveB64(`icons/${name}.png`, o.toDataURL('image/png').split(',')[1]);
  }
}, { F, TONE, chars, icons, kit: KIT, root: ROOT, SPLIT });
await b.close();
console.log('right', chars.length, 'icons', icons.length, '400字', chars400.length, '700字', chars700.length);

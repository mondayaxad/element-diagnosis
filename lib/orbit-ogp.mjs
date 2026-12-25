// lib/orbit-ogp.mjs — 診断結果の共有画像（1200×630）の組み立て。元素診断（api/og-image.mjs）と邪眼診断（api/jagan-og.mjs）で共通。
//   ・左：本人のタイプ（下地 left-eti/left-dti.jpg に、タイプ名・コード・属性を文字で重ねる）
//   ・右：最も近い1名（人物ごとに事前に描いた right/<ID>.jpg に、一致度だけを重ねる）
//   ・下地は scripts/build-orbit-ogp.mjs で作る。実行時は画像を変換しない。人物の画像は対応表の ID からだけ引く
//   ・下地が取れない時も、文字と円は必ず描く（この時はキャッシュを短くする）
import { ORBIT_CHARACTERS } from './orbit-characters.mjs';

export const ORBIT_OG_VERSION = '3'; // 画像のデザインの版（og:image の URL に付けて、新しい共有で新しい画像を取らせる）
export const W = 1200, H = 630, SPLIT = 600;
const CX = 899, CY = 247, R = 150;
const SERIF = 'OrbitSerif', LATIN = 'OrbitLatin';

// 本人の元素の文字色（コード・元素名）
export const ELEMENT_LIGHT = { pyro: '#ff947c', hydro: '#8fd0ec', cryo: '#bcebf7', electro: '#cf98ff', anemo: '#83ead5', geo: '#f3cc85', dendro: '#a5d87a' };
export const PHASE_COLOR = { ANX: '#B59AD8', SEP: '#7FA7D8', SUS: '#9FB0C8', WDR: '#8FC0D0', IMP: '#E0A050', RSK: '#E07A5A', PSV: '#B8A27A', PRF: '#D8C27A', HOS: '#E0694F', ATT: '#E08AA8', MAN: '#C88AD8', CAL: '#9AA7B5' };
export const TONE = {
  eti: { title: '元素診断', self: 'あなたの土台', near: '最も近いキャラクター', tint: '#a9cef3', muted: '#c3d4e8', line: '#99c4ed', bg: 'linear-gradient(90deg, #070c19 0%, #0a1526 45%, #12243c 100%)', ring: '#b3d2f4' },
  dti: { title: '邪眼診断', self: 'あなたのタイプ', near: 'あなたのファトゥス', tint: '#e9b8bc', muted: '#dbc3ca', line: '#bd8b91', bg: 'linear-gradient(90deg, #10060d 0%, #1b0a14 45%, #3a1019 100%)', ring: '#d49b9b' },
};
const TEXT = '#f2eef5', GOLD = '#f2e3b9';
// 図案の1色目を、暗い地で読める明るさにした名前の色（図案の色は変えない）
export function nameColor(hex) {
  return '#' + hex.slice(1).match(/../g).map((s) => Math.round(parseInt(s, 16) * 0.52 + 255 * 0.48).toString(16).padStart(2, '0')).join('');
}

// ---- 円の点（演出 js/orbit-engine.js の着地の向きと同じ。tests/orbit_ogp.test.js で照合する） ----
export const ETI_NODES = { pyro: [.511, .221], hydro: [.664, .704], cryo: [.774, .540], electro: [.716, .327], anemo: [.351, .704], geo: [.238, .540], dendro: [.298, .326] };
export const ETI_NODE_COLOR = { pyro: '#ff581b', hydro: '#098bff', cryo: '#70dfff', electro: '#a444ff', anemo: '#13e2c0', geo: '#ffb21b', dendro: '#44e542' };
export const DTI_SLOTS = { '#ece8f2': 0, '#7db3c6': 1, '#3f82bc': 2, '#9563cf': 3, '#4fae98': 5, '#7a2a2a': 6, '#c9503c': 7, '#c9a04e': 8, '#78a84a': 9 };
const TOP = -Math.PI / 2;
// 円の点の一覧：[{ angle, color（灯す時だけ）, cardinal }]
export function ringNodes(mode, id) {
  const c = id ? ORBIT_CHARACTERS[mode][id] : null;
  if (mode === 'eti') return Object.entries(ETI_NODES).map(([el, [x, y]]) => ({ key: el, angle: Math.atan2(y - .492, x - .511), color: c && c.element === el ? ETI_NODE_COLOR[el] : null, cardinal: false }));
  const lit = new Map((c ? c.fatuiColors : []).map((h) => [DTI_SLOTS[h], h]));
  return Array.from({ length: 12 }, (_, i) => ({ key: String(i), angle: TOP + (i * Math.PI) / 6, color: lit.get(i) || null, cardinal: i % 3 === 0 }));
}
const star = (x, y, s, fill, op = 1) => `<path d="M${x} ${y - s}L${x + s * .22} ${y - s * .2}L${x + s} ${y}L${x + s * .22} ${y + s * .2}L${x} ${y + s}L${x - s * .22} ${y + s * .2}L${x - s} ${y}L${x - s * .22} ${y - s * .2}Z" fill="${fill}" opacity="${op}"/>`;
// 下地が取れない時の円（図案なし）
export function ringSvg(mode, id) {
  const t = TONE[mode], S = 420, o = S / 2, p = (n, r) => [(o + r * Math.cos(n.angle)).toFixed(1), (o + r * Math.sin(n.angle)).toFixed(1)].map(Number);
  const nodes = ringNodes(mode, id).map((n, i) => {
    const [x, y] = p(n, R);
    if (!n.color) return n.cardinal ? star(x, y, 6, t.ring, .6) : `<circle cx="${x}" cy="${y}" r="3.5" fill="${t.ring}" opacity=".5"/>`;
    return `<radialGradient id="g${i}"><stop offset="0" stop-color="${n.color}" stop-opacity=".85"/><stop offset="1" stop-color="${n.color}" stop-opacity="0"/></radialGradient><circle cx="${x}" cy="${y}" r="38" fill="url(#g${i})"/><circle cx="${x}" cy="${y}" r="11" fill="none" stroke="${n.color}" stroke-width="1.3"/>${star(x, y, 12, n.color)}${star(x, y, 5, '#f4feff')}`;
  }).join('');
  const rhomb = mode === 'dti' ? `<path d="M${o} ${o - R}L${o + R} ${o}L${o} ${o + R}L${o - R} ${o}Z" fill="none" stroke="${t.ring}" stroke-opacity=".27" stroke-width=".7"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}"><circle cx="${o}" cy="${o}" r="${R}" fill="none" stroke="${t.ring}" stroke-opacity=".46" stroke-width="1.45"/><circle cx="${o}" cy="${o}" r="${R + 12}" fill="none" stroke="${t.ring}" stroke-opacity=".16" stroke-width=".8"/><circle cx="${o}" cy="${o}" r="${R - 18}" fill="none" stroke="${t.ring}" stroke-opacity=".32" stroke-dasharray="1.6 5"/>${rhomb}${nodes}</svg>`;
}

// ---- 使う画像（自サイトの決まったファイルだけ） ----
//   v：{ mode, typeName, code, element, attrs:[{icon,label,color}…], characterId|null, match|null }
export function assetPaths(v) {
  const base = '/assets/ogp/orbit/';
  return { left: `${base}left-${v.mode}.jpg`, right: `${base}right/${v.characterId || 'none-' + v.mode}.jpg`, icons: v.attrs.map((a) => `${base}icons/${a.icon}.png`) };
}

// ---- 組み立て ----
const h = (style, children) => ({ type: 'div', props: { style: { display: 'flex', ...style }, children } });
const img = (src, style) => ({ type: 'img', props: { src, width: style.width, height: style.height, style } });
// 縦の中心 y に1行を置く
const row = (x, y, height, style, children) => h({ position: 'absolute', left: x, top: y - height / 2, height, alignItems: 'center', ...style }, children);
const txt = (s, size, color, extra = {}) => h({ fontSize: size, color, lineHeight: 1, whiteSpace: 'nowrap', ...extra }, s);
const fit = (n, size, max) => Math.floor(Math.min(size, max / Math.max(1, n)));

export function buildOrbitTree(v, a = {}) {
  const t = TONE[v.mode], light = ELEMENT_LIGHT[v.element], c = v.characterId ? ORBIT_CHARACTERS[v.mode][v.characterId] : null;
  const kids = [];
  if (a.left) kids.push(img(a.left, { position: 'absolute', left: 0, top: 0, width: SPLIT, height: H }));
  else {
    kids.push(row(61, 62, 40, {}, [txt(t.title, 27, TEXT, { letterSpacing: 3 })]), row(62, 139, 40, {}, [txt(t.self, 25, t.muted)]));
    if (v.mode === 'dti') kids.push(row(112, 485, 40, {}, [txt('邪眼', 23, t.muted)]), row(272, 485, 40, {}, [txt('位相', 23, t.muted)]));
  }
  if (a.right) kids.push(img(a.right, { position: 'absolute', left: SPLIT, top: 0, width: W - SPLIT, height: H }));
  else if (c) {
    kids.push(img(`data:image/svg+xml;base64,${btoa(ringSvg(v.mode, v.characterId))}`, { position: 'absolute', left: CX - 210, top: CY - 210, width: 420, height: 420 }));
    kids.push(row(CX - 290, 66, 40, { width: 580, justifyContent: 'center' }, [txt(t.near, 27, t.muted)]));
    kids.push(row(CX - 290, 439, 80, { width: 580, justifyContent: 'center' }, [txt(c.name, fit([...c.name].length, 60, 490), nameColor(v.mode === 'dti' ? c.fatuiColors[0] : c.colors[0]), { fontWeight: 700 })]));
  }
  kids.push(row(58, 223, 110, {}, [txt(v.typeName, fit([...v.typeName].length, 89, 500), TEXT, { fontWeight: 700 })]));
  kids.push(row(60, 307, 80, {}, [txt(v.code, 67, light, { fontFamily: LATIN, fontWeight: 700 })]));
  const attr = (x, y, i, size) => {
    const at = v.attrs[i], src = a.icons && a.icons[i];
    return [h({ width: 42, height: 42, marginRight: 10 }, src ? [img(src, { width: 42, height: 42 })] : []), txt(at.label, size, at.color)];
  };
  // 2つ目の属性は、1つ目の名前の幅に続けて置く
  kids.push(row(60, 419, 60, {}, [...attr(0, 0, 0, 36), h({ width: 72, paddingLeft: 6, justifyContent: 'center', fontFamily: LATIN, fontSize: 36, color: t.muted, lineHeight: 1 }, '×'), ...attr(0, 0, 1, v.mode === 'dti' ? 36 : 35)]));
  if (v.attrs[2]) kids.push(row(60, 485, 60, {}, attr(0, 0, 2, 31)));
  if (c && v.match !== null) {
    kids.push(row(CX - 299, 511, 90, { width: 580, justifyContent: 'center' }, [
      txt(String(v.match), 66, GOLD, { fontFamily: LATIN, fontWeight: 700 }),
      txt('%', 36, GOLD, { fontFamily: LATIN, marginLeft: 4, marginTop: 16 }),
      txt('一致度', 25, t.muted, { marginLeft: 17, marginTop: 12 })]));
  }
  return h({ position: 'relative', width: W, height: H, overflow: 'hidden', fontFamily: SERIF, fontWeight: 400, backgroundColor: v.mode === 'dti' ? '#10060d' : '#070c19', backgroundImage: t.bg }, kids);
}

// ---- 描く（ImageResponse と書体は呼ぶ側から渡す） ----
const b64 = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const CACHE = { 'cache-control': 'public, immutable, no-transform, max-age=31536000, s-maxage=31536000', 'cdn-cache-control': 'public, max-age=31536000, immutable', 'vercel-cdn-cache-control': 'public, max-age=31536000, immutable' };
const SHORT = { 'cache-control': 'public, max-age=60, s-maxage=60' };
export const LONG_CACHE = CACHE;
let fontCache = null;
export function orbitFonts(F) {
  const dec = (s) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0)).buffer;
  return fontCache || (fontCache = [
    { name: SERIF, data: dec(F.ORBIT_SERIF_400), weight: 400, style: 'normal' },
    { name: SERIF, data: dec(F.ORBIT_SERIF_700), weight: 700, style: 'normal' },
    { name: LATIN, data: dec(F.ORBIT_LATIN_500), weight: 400, style: 'normal' },
    { name: LATIN, data: dec(F.ORBIT_LATIN_700), weight: 700, style: 'normal' }]);
}
export async function renderOrbit({ v, req, ImageResponse, fonts }) {
  const url = new URL(req.url), p = assetPaths(v);
  // テスト環境は閲覧の許可が要る：開いている人の許可を、同じサイトの画像を読む時にもそのまま使う
  const cookie = req.headers && req.headers.get && req.headers.get('cookie');
  const get = async (path) => {
    try {
      const r = await fetch(url.origin + path, { headers: cookie ? { cookie } : {}, signal: AbortSignal.timeout(4000) });
      const type = (r.headers.get('content-type') || '').split(';')[0].trim();
      if (r.ok && /^image\/(jpeg|png)$/.test(type)) return `data:${type};base64,${b64(await r.arrayBuffer())}`;
    } catch { /* 取れない時は、画像なしの描き方にする */ }
    return null;
  };
  const [left, right, ...icons] = await Promise.all([p.left, p.right, ...p.icons].map(get));
  const full = !!(left && right && icons.every(Boolean));
  return new ImageResponse(buildOrbitTree(v, { left, right, icons }), { width: W, height: H, fonts, headers: { ...(full ? CACHE : SHORT), 'x-og-render': full ? 'base' : 'plain' } });
}

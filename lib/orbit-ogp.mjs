// lib/orbit-ogp.mjs — 診断結果の共有画像（1200×630）の組み立て。元素診断（api/og-image.mjs）と邪眼診断（api/jagan-og.mjs）で共通。
//   ・下地：背景・円・見出しまで描いた画像。元素診断はタイプごと（コードとタイプ名も含む）、邪眼診断はファトゥスごと（紋章も含む）。
//     背景・円・コードのグラデーションは、公開中のカード（js/ogp-card.mjs・lib/jagan-og-card.mjs）と同じもの
//   ・実行時に重ねる：人物の紋章（元素診断）・属性の印と名前・各邪眼の呼び名と異相・MIRROR／FATUI の欄
//   ・下地は scripts/build-orbit-ogp.mjs で作る。実行時は画像を変換しない。人物の画像は対応表の ID からだけ引く
//   ・下地が取れない時も、文字と円は必ず描く（この時はキャッシュを短くする）
import { ORBIT_CHARACTERS } from './orbit-characters.mjs';
import { codeGradient, themeFor, ringSvg, getMatchStyle, OGP_LAYOUT as L } from '../js/ogp-theme.mjs';
import { ornamentSvg, CARD_BG } from './jagan-og-card.mjs';

export const ORBIT_OG_VERSION = '4'; // 画像のデザインの版（og:image の URL に付けて、新しい共有で新しい画像を取らせる）
export const W = 1200, H = 630;
const SERIF = 'OrbitSerif', LATIN = 'OrbitLatin';
// 円の中心：元素診断は背景画像に描かれた円、邪眼診断は lib/jagan-og-card.mjs の円
export const CENTER = { eti: { x: 921, y: 279 }, dti: { x: 894, y: 315 } };
export const EMBLEM = 340; // 紋章の画像の一辺（元素診断）
export const ICON = { el: 32, wp: 32, rg: 32, je: 54, ph: 34 }; // 印の大きさ（元素・武器・国家・邪眼のクリスタル・異相）

// 本人の元素の文字色（コード・元素名）
export const ELEMENT_LIGHT = { pyro: '#ff947c', hydro: '#8fd0ec', cryo: '#bcebf7', electro: '#cf98ff', anemo: '#83ead5', geo: '#f3cc85', dendro: '#a5d87a' };
export const PHASE_COLOR = { ANX: '#B59AD8', SEP: '#7FA7D8', SUS: '#9FB0C8', WDR: '#8FC0D0', IMP: '#E0A050', RSK: '#E07A5A', PSV: '#B8A27A', PRF: '#D8C27A', HOS: '#E0694F', ATT: '#E08AA8', MAN: '#C88AD8', CAL: '#9AA7B5' };
export const TONE = {
  eti: { title: '元素診断', panel: 'MIRROR', muted: '#9fb0cc', edge: 'rgba(160,185,215,.30)', chip: 'rgba(7,11,24,.62)' },
  dti: { title: '邪眼診断', panel: 'FATUI', muted: '#c6abb4', edge: 'rgba(216,184,120,.32)', chip: 'rgba(20,6,11,.66)' },
};
const TEXT = '#eef3ff';
// 図案の1色目を、暗い地で読める明るさにした名前の色（図案の色は変えない）
export function nameColor(hex) {
  return '#' + hex.slice(1).match(/../g).map((s) => Math.round(parseInt(s, 16) * 0.52 + 255 * 0.48).toString(16).padStart(2, '0')).join('');
}

// ---- 邪眼診断の円の12点（演出 js/orbit-engine.js の着地の向き・色と同じ。tests/orbit_ogp.test.js で照合する） ----
export const DTI_SLOTS = { '#ece8f2': 0, '#7db3c6': 1, '#3f82bc': 2, '#9563cf': 3, '#4fae98': 5, '#7a2a2a': 6, '#c9503c': 7, '#c9a04e': 8, '#78a84a': 9 };
export function ringNodes(id) {
  const c = id ? ORBIT_CHARACTERS.dti[id] : null, lit = new Map((c ? c.fatuiColors : []).map((h) => [DTI_SLOTS[h], h]));
  return Array.from({ length: 12 }, (_, i) => ({ angle: -Math.PI / 2 + (i * Math.PI) / 6, color: lit.get(i) || null, cardinal: i % 3 === 0 }));
}

// ---- 使う画像（自サイトの決まったファイルだけ） ----
//   v：{ mode, typeName, code, element, attrs:[{icon,label,color}…], note?, isou?:{icon,label,color}, characterId|null, match|null }
export function assetPaths(v) {
  const o = '/assets/ogp/orbit/', icon = (a) => `${o}chip/${a.icon}.png`, eti = v.mode === 'eti';
  return {
    base: `${o}base/${eti ? v.code : 'dti-' + (v.characterId || 'none')}.jpg`,
    emblem: eti && v.characterId ? `${o}emblem/${v.characterId}.png` : null,
    plate: eti && v.characterId ? `/assets/ogp/bases/mirror-${ORBIT_CHARACTERS.eti[v.characterId].element}.png` : null, // 公開中のカードと同じ欄の地
    icons: v.attrs.map(icon), isou: v.isou ? icon(v.isou) : null,
  };
}

// ---- 組み立て ----
const h = (style, children) => ({ type: 'div', props: { style: { display: 'flex', ...style }, children } });
const img = (src, style) => ({ type: 'img', props: { src, width: style.width, height: style.height, style } });
const abs = (left, top, style, children) => h({ position: 'absolute', left, top, ...style }, children);
const txt = (s, size, color, extra = {}) => h({ fontSize: size, color, lineHeight: 1, whiteSpace: 'nowrap', ...extra }, s);
const fit = (n, size, max) => Math.floor(Math.min(size, max / Math.max(1, n)));
const LEFT = L.padLeft, PANEL = L.mirror;
const EL_LABEL = { pyro: '炎', hydro: '水', cryo: '氷', electro: '雷', anemo: '風', geo: '岩', dendro: '草' };
const svgUri = (s) => `data:image/svg+xml;base64,${btoa(s)}`;

export function buildOrbitTree(v, a = {}) {
  const t = TONE[v.mode], eti = v.mode === 'eti', theme = themeFor(EL_LABEL[v.element]), at = CENTER[v.mode];
  const c = v.characterId ? ORBIT_CHARACTERS[v.mode][v.characterId] : null, kids = [];
  if (a.base) kids.push(img(a.base, { position: 'absolute', left: 0, top: 0, width: W, height: H }));
  else {
    const S = eti ? L.ring.size : 560;
    kids.push(img(svgUri(eti ? ringSvg(theme) : ornamentSvg(undefined, null, c && ringNodes(v.characterId))), { position: 'absolute', left: at.x - S / 2, top: at.y - S / 2, width: S, height: S }));
    kids.push(abs(LEFT, L.header.top, {}, [txt(`${t.title} — MY RESULT`, L.header.size, '#dccb9e', { letterSpacing: L.header.tracking })]));
  }
  // コード：公開中の元素診断と同じ大きさ・同じグラデーション（元素診断の下地には描いてある）
  if (!eti || !a.base) {
    kids.push(abs(LEFT - 6, L.code.top, { fontSize: L.code.size, lineHeight: 1, letterSpacing: L.code.tracking, fontWeight: 700, color: 'transparent', backgroundImage: codeGradient(theme), backgroundClip: 'text' }, v.code));
    kids.push(abs(LEFT, L.typeName.top, { fontSize: L.typeName.size, lineHeight: 1.2, letterSpacing: 6, fontWeight: 700, color: TEXT }, v.typeName));
  }
  // 背景の中央の光をしずめてから、紋章を置く
  if (a.emblem) kids.push(abs(at.x - 170, at.y - 170, { width: 340, height: 340, backgroundImage: 'radial-gradient(circle at 50% 50%, rgba(5,10,26,.9) 0%, rgba(5,10,26,.72) 32%, rgba(5,10,26,0) 70%)' }, []), img(a.emblem, { position: 'absolute', left: at.x - EMBLEM / 2, top: at.y - EMBLEM / 2, width: EMBLEM, height: EMBLEM }));
  // 属性：印と名前を丸い枠に入れる。邪眼診断は、右に各邪眼の呼び名を添える
  const box = eti ? ICON.el : ICON.je, ch = eti ? 50 : 60;
  const chips = v.attrs.map((x, i) => h({ alignItems: 'center', height: ch, padding: eti ? '0 20px 0 13px' : '0 24px 0 10px', marginRight: 12, borderRadius: ch / 2, border: `1px solid ${t.edge}`, backgroundColor: t.chip }, [
    ...(a.icons && a.icons[i] ? [img(a.icons[i], { width: box, height: box, marginRight: 8 })] : []), txt(x.label, eti ? 26 : 29, x.color)]));
  if (v.note) chips.push(h({ width: 1, height: 28, margin: '0 18px 0 8px', backgroundColor: 'rgba(216,184,120,.38)' }, []), txt(v.note, 27, '#dcc6cc', { letterSpacing: 1 }));
  kids.push(abs(LEFT, eti ? 322 : 317, { alignItems: 'center' }, chips));
  if (v.isou) kids.push(abs(LEFT + 4, 397, { alignItems: 'center', height: 40 }, [txt('異相', 22, t.muted, { marginRight: 14 }), ...(a.isou ? [img(a.isou, { width: ICON.ph, height: ICON.ph, marginRight: 8 })] : []), txt(v.isou.label, 27, v.isou.color)]));
  // MIRROR／FATUI の欄
  if (c) {
    const top = eti ? 430 : 458, n = [...c.name].length, ms = getMatchStyle(v.match);
    const inner = [
      h({ flexDirection: 'column' }, [
        txt(t.panel, 21, t.muted, { fontFamily: LATIN, letterSpacing: 4, marginBottom: 13 }),
        txt(c.name, fit(n, PANEL.nameSize, 350), nameColor(eti ? c.colors[0] : c.fatuiColors[0]), { fontWeight: 700, letterSpacing: n > 7 ? 0 : 2 })]),
      ...(v.match === null ? [] : [h({ alignItems: 'flex-end' }, [
        txt(String(v.match), 60, ms.color, { fontWeight: 700 }),
        h({ flexDirection: 'column', marginLeft: 7, marginBottom: 5 }, [txt('%', 26, ms.color, { fontFamily: LATIN, marginBottom: 5 }), txt('一致度', 16, t.muted)])])]),
    ];
    if (a.plate) kids.push(img(a.plate, { position: 'absolute', left: LEFT, top, width: PANEL.width, height: PANEL.height }));
    kids.push(abs(LEFT, top, { width: PANEL.width, height: PANEL.height, padding: `0 ${PANEL.padX}px`, alignItems: 'center', justifyContent: 'space-between', borderRadius: 12,
      ...(a.plate ? {} : { border: `1px solid ${t.edge}`, backgroundColor: eti ? 'rgba(6,9,20,.64)' : 'rgba(26,8,14,.78)' }) }, inner));
  }
  return h({ position: 'relative', width: W, height: H, overflow: 'hidden', fontFamily: SERIF, fontWeight: 400, ...(eti ? { backgroundColor: '#05070f' } : { backgroundColor: CARD_BG.background, ...(a.base ? {} : { backgroundImage: CARD_BG.backgroundImage }) }) }, kids);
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
    { name: LATIN, data: dec(F.ORBIT_LATIN_500), weight: 400, style: 'normal' }]);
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
  const [base, emblem, plate, isou, ...icons] = await Promise.all([p.base, p.emblem, p.plate, p.isou, ...p.icons].map((f) => (f ? get(f) : null)));
  const full = !!(base && (emblem || !p.emblem) && (plate || !p.plate) && (isou || !p.isou) && icons.every(Boolean));
  return new ImageResponse(buildOrbitTree(v, { base, emblem, plate, isou, icons }), { width: W, height: H, fonts, headers: { ...(full ? CACHE : SHORT), 'x-og-render': full ? 'base' : 'plain' } });
}

// jagan/card.mjs — 「画像を保存」の記念画像（1080×1080。押した時にブラウザで描く）。
//   公開要約（publicSummary）の値だけを使う。回答・得点・名前・結果 ID は入れない。
//   画像が読めない時は、呼び名を中心にした文字だけの構成にする（別の人物・別の元素で代用しない）。
import { ELEMENT_COLOR, NEUTRAL_COLOR, ISOU_COLOR, FATUI_PAIR } from './site-copy.mjs';

export function fatuiStops(id) { return FATUI_PAIR[id] || ['#E2C08C', '#C8405C']; }
const SERIF = '"Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif';
const light = (hex, k) => '#' + [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(v + (255 - v) * k).toString(16).padStart(2, '0'); }).join('');

// imgs：{ element, isou, character }（読めたものだけ。無ければ文字だけ）
export function drawCard(canvas, s, imgs = {}) {
  const W = 1080, ctx = (canvas.width = W, canvas.height = W, canvas.getContext('2d'));
  if (!ctx) throw new Error('canvas_unavailable');
  const el = ELEMENT_COLOR[s.element.id] || NEUTRAL_COLOR, ic = ISOU_COLOR[s.isou.id] || NEUTRAL_COLOR.main;
  const g = ctx.createRadialGradient(540, 350, 20, 540, 420, 760);
  g.addColorStop(0, el.dark); g.addColorStop(0.62, '#1B0D19'); g.addColorStop(1, '#0C080F');
  ctx.fillStyle = '#0C080F'; ctx.fillRect(0, 0, W, W); ctx.globalAlpha = 0.92; ctx.fillStyle = g; ctx.fillRect(0, 0, W, W); ctx.globalAlpha = 1;
  ctx.strokeStyle = '#D8A693'; ctx.lineWidth = 2; ctx.strokeRect(42, 42, 996, 996);
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  const txt = (t, x, y, size, fill, max = 930, weight = 'bold') => { ctx.font = `${weight} ${size}px ${SERIF}`; ctx.fillStyle = fill; ctx.fillText(t, x, y, max); };
  const main = imgs.character || imgs.element, dy = main ? 0 : -150;
  txt('邪眼診断　｜　DTI', 540, 150, 36, '#EBC5C2');
  if (main) {
    ctx.beginPath(); ctx.arc(540, 373, 160, 0, Math.PI * 2); ctx.stroke();
    ctx.drawImage(main, 540 - 120, 373 - 120, 240, 240);
  }
  txt(s.dti.name, 540, 680 + dy, main ? 112 : 150, '#FFF3F5');
  txt(s.dti.code, 540, 750 + dy, 42, '#F8CFBC');
  // 邪眼 × 異相（紋・名前を一組にして中央へ）
  ctx.font = `bold 56px ${SERIF}`;
  const a = s.element.label, b = s.isou.label, wa = ctx.measureText(a).width, wb = ctx.measureText(b).width, wx = ctx.measureText('×').width;
  const m = 84, gap = 14, xg = 34, ia = imgs.element ? m + gap : 0, ib = imgs.isou ? m + gap : 0;
  let x = 540 - (ia + wa + xg + wx + xg + ib + wb) / 2; const y = 860 + dy;
  const put = (t, w, fill) => { ctx.textAlign = 'left'; ctx.fillStyle = fill; ctx.fillText(t, x, y); x += w; };
  if (ia) { ctx.drawImage(imgs.element, x, y - 62, m, m); x += ia; }
  put(a, wa, light(el.main, 0.45)); x += xg; put('×', wx, '#C4B2BF'); x += xg;
  if (ib) { ctx.drawImage(imgs.isou, x, y - 62, m, m); x += ib; }
  put(b, wb, ic);
  ctx.textAlign = 'center';
  if (s.character) {
    const t = `${s.character.label}　${s.character.matchPercent}%`; ctx.font = `bold 42px ${SERIF}`;
    const w = ctx.measureText(t).width, f = fatuiStops(s.character.id), lg = ctx.createLinearGradient(540 - w / 2, 0, 540 + w / 2, 0);
    lg.addColorStop(0, light(f[0], 0.38)); lg.addColorStop(1, light(f[1], 0.38));
    txt(t, 540, 958 + dy, 42, lg);
  }
  txt('#邪眼診断', 540, 1010, 24, '#C4B2BF', 600, 'normal');
  return canvas;
}

const within = (p, ms) => Promise.race([p, new Promise((ok) => setTimeout(() => ok(null), ms))]);
async function load(path) { try { const i = new Image(); i.src = `/assets/jagan/${path}.webp`; await within(i.decode(), 4000); return i.naturalWidth ? i : null; } catch { return null; } }
export async function cardDataUrl(s, { marks = true } = {}) {
  const [element, isou, character] = marks ? await Promise.all([load(`elements/${s.element.id}`), load(`aspects/${s.isou.id}`), s.character ? load(`crystal/${s.character.id}`) : null]) : [];
  try { await within(document.fonts.load(`bold 60px "Noto Serif JP"`, `邪眼診断${s.dti.name}${s.element.label}${s.isou.label}${s.character ? s.character.label : ''}`), 3000); } catch { /* 端末の明朝体で描く */ }
  return drawCard(document.createElement('canvas'), s, { element, isou, character }).toDataURL('image/png');
}

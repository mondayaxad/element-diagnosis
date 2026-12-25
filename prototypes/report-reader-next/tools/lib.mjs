// 元の紙面（読み取り専用で書き出したHTML）から、表示用の部品データを作るための共通処理。
// 旧版のJSは実行しない。使わなかった文・書き換えた文は、必ず ledger に残す。
import { createRequire } from 'node:module';
const { parseHTML } = createRequire(import.meta.url)(process.env.LINKEDOM || 'linkedom');

export const ledger = [];
let page = 0, used = new Set(), leaves = [];
const norm = (s) => s.replace(/\*\*/g, '').replace(/[\s　]+/g, '');

// <b>/<strong> は **太字** として残す
export function tx(el) {
  if (!el) return '';
  let o = '';
  const walk = (n) => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) { o += c.textContent; continue; }
      if (c.nodeType !== 1 || /^svg$/i.test(c.tagName)) continue;
      if (c.tagName === 'BR') { o += '\n'; continue; }
      if (/^(B|STRONG)$/.test(c.tagName)) { o += '**'; walk(c); o += '**'; } else walk(c);
    }
  };
  walk(el);
  return o.replace(/[ \t\n]*\n[ \t\n]*/g, el.innerHTML.includes('<br') ? '\n' : ' ').replace(/ +/g, ' ').replace(/\*\*\s*\*\*/g, '').trim();
}
export function open(html, n, book) {
  page = `${book} P${String(n).padStart(2, '0')}`; used = new Set();
  const doc = parseHTML(`<html><body>${html}</body></html>`).document, root = doc.body.firstElementChild;
  leaves = [];
  const walk = (e) => { for (const c of e.childNodes) { if (c.nodeType === 3 && c.textContent.trim()) leaves.push(c); else if (c.nodeType === 1 && !/^svg$/i.test(c.tagName)) walk(c); } };
  walk(root);
  const mark = (el) => { const w = (e) => { for (const c of e.childNodes) { if (c.nodeType === 3) used.add(c); else if (c.nodeType === 1) w(c); } }; if (el) w(el); return el; };
  const one = (s, r = root) => { const e = r.querySelector(s); if (!e) throw new Error(`${page}: ${s} が無い`); return e; };
  return {
    root, mark, page,
    t: (s, r) => tx(mark(one(s, r))),
    opt: (s, r = root) => { const e = r.querySelector(s); return e ? tx(mark(e)) : ''; },
    el: one,
    all: (s, r = root) => [...r.querySelectorAll(s)],
    x: (e) => tx(mark(e)),
    skip: (s, why) => { for (const e of root.querySelectorAll(s)) { const v = norm(tx(e)); mark(e); if (v) ledger.push({ page, kind: '省略', before: tx(e).slice(0, 400), after: '', why }); } },
    done: () => { const rest = leaves.filter((c) => !used.has(c)).map((c) => c.textContent.trim()); return rest; },
  };
}
// 文の書き換え。元の文が見つからなければ止める（旧文の取り違えを防ぐ）
export function edit(blocks, before, after, why) {
  let hit = 0;
  const go = (v) => typeof v === 'string' ? (v.includes(before) ? (hit++, v.split(before).join(after)) : v)
    : Array.isArray(v) ? v.map(go) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, go(x)])) : v;
  const out = go(blocks);
  if (!hit) throw new Error(`${page}: 書き換え元が無い: ${before}`);
  ledger.push({ page, kind: '改稿', before, after, why });
  return out;
}
export const P = (x) => ({ t: 'p', x }), H = (x) => ({ t: 'h', x }), Q = (x) => ({ t: 'q', x });
export const ask = (x, k = '問い') => ({ t: 'ask', k, x }), scene = (x, k = 'たとえば') => ({ t: 'scene', k, x });
export const note = (x, k) => ({ t: 'note', k, x }), kv = (...items) => ({ t: 'kv', items });
export const fold = (k, ...blocks) => ({ t: 'fold', k, blocks }), links = (...items) => ({ t: 'links', items });
export const lead = (x) => ({ t: 'lead', x }), copy = (x, label = '問いをコピー') => ({ t: 'copy', x, label });

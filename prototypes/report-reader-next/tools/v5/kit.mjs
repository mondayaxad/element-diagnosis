// 改修 v5 の道具。前の版の部品を、一つ残らず「使った」か「移した・まとめた」と記録する。漏れがあれば止まる。
import { ledger } from '../lib.mjs';
const JPN = { 'eti-standard': '元素・解析', 'dti-standard': '邪眼・解析', 'eti-complete': '元素・完全', 'dti-complete': 'DIPPER' };
export const moves = [];
const first = (v) => { let r = ''; const go = (x) => { if (r.length > 60) return; if (typeof x === 'string') { if (/[ぁ-ん]/.test(x)) r += (r ? '／' : '') + x; } else if (x && typeof x === 'object') Object.values(x).forEach(go); }; go(v); return r.replace(/\*\*/g, '').slice(0, 60); };
export function maker(name, book, SC) {
  const at = {}; for (const p of book) at[p.id] = p; const done = new Set();
  const pg = (id, meta, build, drop = {}) => {
    const p = at[id]; if (!p) throw new Error('頁が無い ' + id); if (done.has(id)) throw new Error('二重の指定 ' + id); done.add(id);
    const o = p.blocks, seen = new Set(), next = build(o, p).filter(Boolean); const walk = (v) => { if (v && typeof v === 'object') { if (seen.has(v)) return; seen.add(v); Object.values(v).forEach(walk); } }; walk(next);
    o.forEach((b, i) => { const d = drop[i]; if (!d) { if (!seen.has(b)) throw new Error(`${name} ${id}: 旧い部品 ${i}（${b.t}）の行き先が無い`); return; }
      if (seen.has(b)) throw new Error(`${name} ${id}: 部品 ${i} は使われているのに、移動の記録がある`);
      const [act, to, why] = d; const m = { page: `${JPN[name]} ${id.startsWith('p') ? 'P' + id.slice(1) : '第' + id.slice(1) + '章'}`, block: `${id}#${i}`, head: first(b) || b.t, act, to, why }; moves.push(m); ledger.push({ page: m.page, kind: '移設', before: `[${m.block}] ${m.head}`, after: `${act}：${to}`, why }); });
    if (meta.head && meta.head !== p.head) ledger.push({ page: `${JPN[name]} ${id}`, kind: '改稿', before: p.head, after: meta.head, why: '見出しを、この頁の結論にする' });
    Object.assign(p, meta); for (const k of Object.keys(meta)) if (meta[k] === null) delete p[k]; p.blocks = next;
  };
  pg.end = () => { const left = book.filter((p) => !done.has(p.id)).map((p) => p.id); if (left.length) throw new Error(name + ' 未改修 ' + left); };
  return pg;
}
export const L = (x) => ({ t: 'lead', x }), P = (x) => ({ t: 'p', x }), H = (x) => ({ t: 'h', x }), Q = (x) => ({ t: 'q', x }), EV = (x) => ({ t: 'ev', x });
export const N = (k, x) => ({ t: 'note', k, x }), S = (x, k = 'たとえば') => ({ t: 'scene', k, x }), F = (k, ...blocks) => ({ t: 'fold', k, blocks }), KV = (...items) => ({ t: 'kv', items }), CTA = (to, x) => ({ t: 'cta', to, x });
// 根拠：[軸, 短い意味]
export const E = (...xs) => ({ t: 'trio', cls: 'ev5', items: xs.map(([ax, s]) => ({ ax, s })) });
export const T3 = (...xs) => ({ t: 'trio', cls: 'ev5', items: xs.map(([icon, n, v, s, u]) => ({ icon, k: '', n, s, v, ...(u ? { u } : {}) })) });
// 負担の境目と、取る行動
export const EDGE = (weak, tip, kw = '負担になる境目', kt = '一つ試すこと') => ({ t: 'tone', cls: 'edge', items: [{ c: 'weak', k: kw, x: weak }, { c: 'tip', k: kt, x: tip }] });
export const AX = (keys, sub, ends) => ({ t: 'axes', keys, ...(sub ? { sub } : {}), ...(ends ? { ends: true } : {}) });
// 記録から言えるときだけ、その文を使う。言えなければ、一般の説明に戻す
export const when = (cond, x, other) => (cond ? x : other);
export const LK = (...items) => ({ t: 'links', items });
/* 太字は、見出しで区切った一節に一か所だけ */
export function calm(book) {
  let cut = 0;
  const inner = ['blocks', 'items', 'sides', 'x', 'a', 'b', 'say', 'why', 'd', 's', 'h', 'def'];
  const go = (bs) => { let used = false; const str = (s) => /^\*\*[^*]{1,12}\*\*　/.test(s) ? s /* 項目名の太字は強調に数えない */ : s.replace(/\*\*(.+?)\*\*/g, (m, t) => { if (used) { cut++; return t; } used = true; return m; });
    const deep = (v, k) => { if (typeof v === 'string') return inner.includes(k) || typeof k === 'number' ? str(v) : v; if (Array.isArray(v)) return v.map((x, i) => deep(x, i)); if (v && typeof v === 'object') { if (Array.isArray(v.blocks)) { const r = {}; for (const [q, x] of Object.entries(v)) r[q] = q === 'blocks' ? go(x) : deep(x, q); return r; } const r = {}; for (const [q, x] of Object.entries(v)) r[q] = deep(x, q); return r; } return v; };
    return bs.map((b) => { if (b.t === 'h') { used = false; return b; } return deep(b); }); };
  for (const p of book) p.blocks = go(p.blocks); return cut;
}

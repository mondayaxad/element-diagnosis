// v6 原稿の部品。点数・順位・人物の一致度は文章に直接書かず、{調和} や {水} の形で、確定済みのデータから差し込む
export const FIG = new Set(['reso', 'rings', 'ax', 'rk', 'tri3', 'cmp', 'rad', 'dom', 'mx', 'ovl', 'ppl', 'mv', 'mean6', 'tri', 'three', 'duo6', 'branch', 'dict', 'cross', 'quad', 'sum3', 'tbl', 'list10', 'regroup', 'form6', 'weight', 'crest6', 'parts', 'lens6', 'typ', 'cond', 'pair6', 'share', 'near6', 'near6m', 'dicts']);
export function kit({ V5, SC, AX }) {
  const pg = (b, id) => V5[b].find((x) => x.id === id), blk = (b, id, t) => { const x = pg(b, id).blocks.find((y) => y.t === t); if (!x) throw new Error(b + id + t); return x; };
  const rk = { el: blk('eti-complete', 'p04', 'rank').items, wp: blk('eti-complete', 'p05', 'rank').items, na: blk('eti-complete', 'p06', 'rank').items, jg: blk('dti-complete', 'p04', 'rank').items, is: blk('dti-complete', 'p05', 'rank').items };
  const ch = { mirror: blk('eti-complete', 'p07', 'chars').items, hidden: blk('eti-complete', 'p08', 'chars').items, mentor: blk('eti-complete', 'p09', 'chars').items, fatui: blk('dti-complete', 'p06', 'fatui').items };
  const goal = blk('eti-complete', 'p09', 'move').items;
  // 差し込み語：軸の名前 → 点、型の名前 → 点、人物の名前 → %（.h＝配置、.m＝目標）
  const V = {}; const put = (k, v) => { if (k in V && V[k] !== v) throw new Error('同じ名前で値が違う ' + k); V[k] = v; };
  for (const s of ['eti', 'dti']) for (const [k, v] of Object.entries(SC[s])) { put(k, v); if (AX[k].n in V) throw new Error('軸名の重複 ' + AX[k].n); put(AX[k].n, v); }
  const el = {}; for (const x of [...rk.el, ...rk.wp, ...rk.na]) put(x.n, x.v); for (const x of rk.jg) el[x.name || x.n] = x.v;
  for (const x of ch.mirror) put(x.name, x.v); for (const x of ch.fatui) put(x.name, x.v); for (const x of ch.hidden) V[x.name + '.h'] = x.v; for (const x of ch.mentor) V[x.name + '.m'] = x.v; for (const [k, v] of Object.entries(el)) V['邪' + k] = v;
  for (const m of goal) { V[m.ax + '.from'] = m.from; V[m.ax + '.to'] = m.to; }
  { const d = Object.values(SC.dti).filter((x) => typeof x === 'number'); V['邪平均'] = Math.round(d.reduce((a, b) => a + b, 0) / d.length * 10) / 10; }
  const used = new Set();
  const f = (s) => s.replace(/\{([^{}]+)\}/g, (_, k) => { const d = k.match(/^(.+)-(.+)$/); if (d && d[1] in V && d[2] in V) return String(V[d[1]] - V[d[2]]); if (!(k in V)) throw new Error('差し込み語が無い ' + k); used.add(k); return String(V[k]); });
  const deep = (v) => typeof v === 'string' ? f(v) : Array.isArray(v) ? v.map(deep) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x)])) : v;
  const B = {
    h: (x) => ({ t: 'h', x }), p: (x) => ({ t: 'p', x }), nb: (x, k) => ({ t: 'nb', x, k }), u: (x) => ({ t: 'u', x }), eg: (x) => ({ t: 'eg', x }), rel: (...to) => ({ t: 'rel', to }),
    two: (a, x, b, y) => ({ t: 'two6', items: [[a, x], [b, y]] }), cond: (lo, ok, hi) => ({ t: 'cond', lo, ok, hi }), kv: (...items) => ({ t: 'kv', items }), more: (k, ...blocks) => ({ t: 'fold', k, blocks }),
    ax: (keys, o = {}) => ({ t: 'ax', keys, ...o }), rings: (keys) => ({ t: 'rings', keys }), rad: (keys, o = {}) => ({ t: 'rad', keys, ...o }),
    rk: (set, o = {}) => ({ t: 'rk', set, items: (o.cut ? rk[set].slice(0, o.cut) : rk[set]).map((x) => ({ n: x.name || x.n, s: x.s, v: x.v, icon: x.icon, ax: x.ax })), ...o }),
    cmp: (cols, rows) => ({ t: 'cmp', cols, rows }), tbl: (head, rows, o = {}) => ({ t: 'tbl', head, rows, ...o })
  };
  const face = (s, t, en, blocks, o = {}) => ({ s, t, en, ...o, blocks });
  const item = (n, id, group, label, sub, tone, ...faces) => ({ n, id, group, label, sub, tone, faces });
  const who = (list, name) => { const x = ch[list].find((y) => y.name === name); if (!x) throw new Error('人物 ' + name); return { id: x.id, name, v: x.v, rank: x.rank, meta: x.meta }; };
  const top = (set, i) => { const x = rk[set][i]; return { n: x.name || x.n, s: x.s, v: x.v, icon: x.icon, rank: i + 1 }; };
  const typ = (set, name) => { const i = rk[set].findIndex((y) => (y.name || y.n) === name); const L = rk[set].map((y, j) => top(set, j)); return { t: 'typ', set, ...L[i], of: L.length, prev: L[i - 1] || null, next: L[i + 1] || null, ties: L.filter((y) => y.v === L[i].v).length - 1 }; };
  // 目標の順位は、同じ人物が別の照合にも出るため、照合ごとに返す
  const chars = (l) => ch[l].map((x) => ({ id: x.id, name: x.name, v: x.v, rank: x.rank, meta: x.meta, x: x.x, ...(x.use ? { use: x.use } : {}) }));
  return { ...B, B, typ, chars, rkd: rk, ch, goal, V, f, deep, face, item, who, top, used, pg, blk, SC, AX };
}
// 原稿の約束を、作るたびに確かめる
export function lint(books, { order }) {
  const err = [];
  for (const [b, P] of Object.entries(books)) P.forEach((p, i) => { const nx = P[i + 1];
    p.faces.forEach((q, j) => { const bs = q.blocks, at = b + ' ' + p.id + '/' + q.s; if (q.cover) return;
      if (!q.t || !q.s) err.push(at + ' 題名か面IDが無い'); if (!FIG.has(bs[0].t)) err.push(at + ' 先頭が図・表でない ' + bs[0].t);
      const walk = (L) => L.forEach((x) => { if (x.t === 'rel') for (const to of x.to) { if (to === p.id || (nx && to === nx.id && j === p.faces.length - 1)) err.push(at + ' 関連が次の面と同じ ' + to); if (!P.some((y) => y.id === to)) err.push(at + ' 関連先が無い ' + to); } if (x.blocks) walk(x.blocks); if (x.items) x.items.forEach((y) => y && y.blocks && walk(y.blocks)); }); walk(bs);
      const s = JSON.stringify(bs); for (const w of ['任意の振り返り', '一つ試す', '当てはまらない日', '一周', '従属', '鈍感', '**', 'undefined', '自己方向']) if (s.includes(w)) err.push(at + ' 使わない語 ' + w); if (/情動反応性/.test(s) && p.id !== 'p43') err.push(at + ' 情動反応性'); if (/媒介思考|関係調整|役割持続|自律距離|主導性/.test(s) && !/p44|p41|p02|p05|p16/.test(p.id)) err.push(at + ' 正式名の混在');
      if (/「[^」]*「/.test(s)) err.push(at + ' かぎ括弧の重なり');
    }); const ids = p.faces.map((q) => q.s); if (new Set(ids).size !== ids.length) err.push(b + p.id + ' 面IDの重複'); });
  for (const [b, n] of Object.entries(order)) { const c = books[b].reduce((a, p) => a + p.faces.length, 0); if (c !== n) err.push(b + ' 面の数 ' + c + ' ≠ ' + n); }
  if (err.length) throw new Error('原稿の検査\n' + err.join('\n'));
}

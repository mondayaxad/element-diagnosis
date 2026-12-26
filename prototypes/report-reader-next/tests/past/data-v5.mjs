// 改修 v5 のデータ照合。 node tests/data-v5.mjs <前の版の fixtures> ：点・人物・順位・頁・価格が変わっていないこと、二回作っても増えないこと
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import crypto from 'crypto'; import { execFileSync } from 'child_process';
const HERE = path.join(path.dirname(new URL(import.meta.url).pathname), '..'), old = process.argv[2], now = path.join(HERE, 'fixtures'); let bad = 0, n = 0;
const ok = (t, v, x) => { n++; if (!v) bad++; console.log((v ? '合 ' : '不 ') + t + (v || x === undefined ? '' : ' → ' + JSON.stringify(x).slice(0, 500))); };
const load = (d) => { const w = { RRN: { D: {}, data: (k, v) => { w.RRN.D[k] = v; } } }; w.window = w; vm.createContext(w); for (const f of fs.readdirSync(d).filter((x) => x.endsWith('.js')).sort()) vm.runInContext(fs.readFileSync(path.join(d, f), 'utf8'), w); return w.RRN.D; };
const A = load(old), B = load(now), J = JSON.stringify, K = ['eti-standard', 'eti-complete', 'dti-standard', 'dti-complete'], N = { 'eti-standard': 6, 'eti-complete': 46, 'dti-standard': 6, 'dti-complete': 23 };
ok('点が同じ', J(A.scores) === J(B.scores)); ok('軸の名前・色が同じ', J(A.axes) === J(B.axes)); ok('人物の名簿が同じ', J(A.chars) === J(B.chars)); ok('商品と価格が同じ', J(A.products || null) === J(B.products || null));
const walk = (v, f) => { if (v && typeof v === 'object') { f(v); Object.values(v).forEach((x) => walk(x, f)); } };
const rows = (D, k) => { const r = {}; for (const p of D['book:' + k].pages) { const o = []; walk(p.blocks, (v) => { if (v.name && typeof v.v === 'number') o.push(`${v.name}${v.v}`); }); r[p.id] = [...new Set(o)].sort().join(' '); } return r; };
const order = (D, k) => D['book:' + k].pages.flatMap((p) => { const o = []; walk(p.blocks, (v) => { if (Array.isArray(v.items) && ['rank', 'chars', 'fatui', 'people'].includes(v.t)) o.push(p.id + ' ' + v.items.map((x) => x.name + x.v).join('>')); }); return o; });
for (const k of K) { const a = A['book:' + k].pages, b = B['book:' + k].pages; ok(`${k}：${N[k]}頁、番号と頁名の並びが同じ`, b.length === N[k] && J(a.map((p) => [p.id, p.n])) === J(b.map((p) => [p.id, p.n])));
  const x = rows(A, k), y = rows(B, k), d = Object.keys(x).filter((i) => x[i] !== y[i]).map((i) => [i, x[i].split(' ').filter((q) => !y[i].split(' ').includes(q)), y[i].split(' ').filter((q) => !x[i].split(' ').includes(q))]); ok(`${k}：頁ごとの名前と点が同じ`, !d.length, d);
  const s = new Set(order(B, k)), m = order(A, k).filter((q) => !s.has(q)); ok(`${k}：順位・人物の並びが同じ`, !m.length, m); }
// 本文に書いた「名前＋点」が、記録と一致する
const nm = {}; for (const [a, x] of Object.entries(B.axes)) for (const g of ['eti', 'dti']) if (a in (B.scores[g] || {})) (nm[g] = nm[g] || {})[x.n] = B.scores[g][a]; const wrong = []; let hit = 0;
for (const k of K) { const g = nm[k.slice(0, 3)], re = new RegExp(`(${Object.keys(g).sort((a, b) => b.length - a.length).join('|')})(?:（[^）]*）)?(?:の|は)?(\\d{1,3})(?!\\d|位|つ|人|点差|点低|点高|軸|→)`, 'g'); for (const p of B['book:' + k].pages) { const t = J(p).replace(/\*\*/g, ''); for (const m of t.matchAll(re)) { hit++; if (+m[2] !== g[m[1]]) wrong.push([k, p.id, m[0], g[m[1]]]); } } }
ok(`本文の「名前＋点」${hit}か所が記録と一致`, hit >= 80 && !wrong.length, wrong);
ok('「情動反応性」「中程度」の混在がない', !/情動反応性/.test(J(K.map((k) => B['book:' + k])))); const mv = JSON.parse(fs.readFileSync(path.join(now, 'v5-moves.json'), 'utf8')), M = mv.moves || mv; ok(`移設の記録${M.length}件に、行き先と理由がある`, M.length > 150 && M.every((x) => x.page && x.block && x.act && x.to && x.why));
// 強調は、見出しで区切った一節に一か所まで（項目名の太字は数えない）
const many = []; let emn = 0; const cnt = (v) => { let c = 0; const go = (x) => { if (typeof x === 'string') { if (!/^\*\*[^*]{1,12}\*\*　/.test(x)) c += (x.match(/\*\*.+?\*\*/g) || []).length; } else if (Array.isArray(x)) x.forEach(go); else if (x && typeof x === 'object') for (const [k, y] of Object.entries(x)) if (k !== 'blocks') go(y); }; go(v); return c; };
const sec = (bs, id) => { let c = 0; const end = () => { emn += c; if (c > 1) many.push([id, c]); c = 0; }; for (const b of bs) { if (b.t === 'h') end(); c += cnt(b); const nest = (v) => { if (v && typeof v === 'object') { if (Array.isArray(v.blocks)) sec(v.blocks, id); for (const [k, x] of Object.entries(v)) if (k !== 'blocks') nest(x); } }; nest(b); } end(); };
for (const k of K) for (const p of B['book:' + k].pages) sec(p.blocks, k + ' ' + p.id); ok(`強調${emn}か所、一節に一か所まで`, emn > 60 && !many.length, many);
const hash = () => fs.readdirSync(now).sort().map((f) => f + crypto.createHash('sha1').update(fs.readFileSync(path.join(now, f))).digest('hex')).join(); const h1 = hash(); if (process.env.BUILD) { execFileSync('bash', [process.env.BUILD], { stdio: 'ignore' }); ok('もう一度作っても、同じ結果になる', h1 === hash()); }
console.log(`${n}件中 合格${n - bad} 不合格${bad}`); process.exit(bad ? 1 : 0);

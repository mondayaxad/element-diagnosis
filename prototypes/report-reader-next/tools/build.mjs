// fixtures/*.js を作る（元の紙面の書き出し → 部品データ）。画面側はここで作られた静的ファイルだけを読む。
import fs from 'node:fs'; import path from 'node:path';
import * as ec from './build-eti-complete.mjs'; import * as dc from './build-dti-complete.mjs'; import * as st from './standard.mjs'; import { ledger } from './lib.mjs'; import { revise, sampleData } from './revise.mjs'; import { revise3 } from './revise3.mjs'; import { revise4 } from './revise4.mjs'; import { revise5 } from './revise5.mjs';
import { revise6 } from './revise6.mjs';
const OUT = path.join(import.meta.dirname, '..', 'fixtures'); const KIT = process.argv[5];
const J = (f) => JSON.parse(fs.readFileSync(path.join(KIT, f), 'utf8'));
const chars = {}; for (const c of J('character-assets.json')) { const id = c.mode === 'eti' ? 'eti:' + path.basename(c.file).replace(/\.\w+$/, '') : 'dti:' + c.id; if (chars[id]) throw new Error('重複 ' + id);
  chars[id] = { n: c.name, img: c.mode === 'eti' ? 'eti/' + path.basename(c.file).replace(/\.\w+$/, '.webp') : 'dti/' + c.id + '.webp' }; }
const byName = { eti: {}, dti: {} }; for (const [id, c] of Object.entries(chars)) byName[id.slice(0, 3)][c.n] = id;
// 名前 → 安定ID は、ここで一度だけ引き当てる。無ければ止める
const bind = (v, sys) => { if (Array.isArray(v)) return v.map((x) => bind(x, sys)); if (!v || typeof v !== 'object') return v; const o = {}; for (const [k, x] of Object.entries(v)) o[k] = bind(x, sys);
  if (['chars', 'people', 'three', 'fatui', 'near3', 'choose'].includes(o.t)) { const s = o.t === 'fatui' || o.fatui ? 'dti' : 'eti'; for (const it of o.items || [o]) { if (o.t === 'choose' && !it.name) continue; const id = byName[s][it.name]; if (!id) throw new Error('人物が対応表に無い ' + it.name); it.id = id; } delete o.fatui; o.sys = s; } return o; };
const uni = (v) => JSON.parse(JSON.stringify(v).replaceAll('自己方向', '自己志向').replaceAll('情動反応性', '神経症傾向'));
ledger.push({ page: '元素・完全 全頁', kind: '改稿', before: '自己方向', after: '自己志向', why: '通常版の表示名に統一（同じ軸）' }, { page: '元素・完全 全頁', kind: '改稿', before: '情動反応性', after: '神経症傾向', why: '通常版の表示名に統一（同じ軸）' });
const book = (sys, pages) => bind(uni(pages), sys).map((p) => { delete p._left; delete p._side; delete p._def; return p; });
const SC = { eti: { O: 44, C: 44, E: 59, A: 59, N: 44, AGY: 50, REL: 67, ROL: 42, REF: 38, AUT: 54, SD: 50, ST: 33, HE: 58, AC: 42, PO: 67, SE: 50, CO: 33, TR: 58, BE: 42, UN: 67 }, dti: { ANX: 69, SEP: 70, SUS: 44, WDR: 31, IMP: 20, RSK: 6, PSV: 44, PRF: 56, HOS: 19, ATT: 19, MAN: 31, CAL: 6 } };
revise({ ES: st.eti, DS: st.dti, EC: ec.pages, DC: dc.pages, SC });
revise3({ ES: st.eti, DS: st.dti, EC: ec.pages, DC: dc.pages });
const EC = book('eti', ec.pages), DC = book('dti', dc.pages), ES = book('eti', st.eti), DS = book('dti', st.dti);
console.log('強調', revise4({ 'eti-standard': ES, 'dti-standard': DS, 'eti-complete': EC, 'dti-complete': DC }));
const V5 = revise5({ 'eti-standard': ES, 'dti-standard': DS, 'eti-complete': EC, 'dti-complete': DC }, SC); console.log('v5 移設', V5.moves.length, '太字を外した所', V5.cut);
const people = {}; for (const c of Object.values(ec.charInfo)) people[byName.eti[c.name]] = { meta: c.meta, ranks: c.ranks, why: c.why };
const EXT = { eti: [3, 25, 26, 27, 28, 34, 36, 37, 39], dti: [1, 3, 15, 16, 18, 19, 20] };
const toc = (p) => p.map(({ n, id, group, label, sub, tone, faces }) => ({ n, id, group, label, sub, tone, faces: faces.map((f) => ({ s: f.s, t: f.t })) }));
const tr = J('trait-assets.json'); const trait = {}; for (const [k, v] of Object.entries({ ...tr.bigfive, ...tr.style, ...tr.values })) trait[k] = { n: v.label, c: v.color, img: 'trait/' + k + '.webp' };
const ph = Object.fromEntries(Object.entries(tr.phases || tr.dti || {}).map(([k, v]) => [k, { n: v.label, c: v.color, img: 'phase/' + k + '.webp' }]));
if (Object.keys(trait).length !== 20 || Object.keys(ph).length !== 12) throw new Error('特性の対応 ' + Object.keys(tr) + Object.keys(trait).length + '/' + Object.keys(ph).length);
const full = { AGY: '主導性', REL: '関係調整', ROL: '役割持続', REF: '媒介思考', AUT: '自律距離' }; for (const k in full) trait[k].f = full[k]; trait.SD.n = '自己志向';
const glo = {}; for (const [k, g] of Object.entries(uni({ ...ec.gloss, ...dc.gloss }))) glo[k] = g;
// 通常版の辞書は、定義と両端だけ（完全版の辞典本文は入れない）
const short = Object.fromEntries(Object.entries(glo).map(([k, g]) => [k, { def: g.def.replace(/^目標：/, '').split('両立しやすい')[0], lo: '', hi: '' }]));
const AXJ = JSON.parse(fs.readFileSync(process.argv[6], 'utf8')); const AXS = AXJ.axes || AXJ; for (const [k, a] of Array.isArray(AXS) ? AXS.map((x) => [x.code || x.id, x]) : Object.entries(AXS)) if (short[k] && a.lo_pole) { short[k].lo = a.lo_pole.replace(/側$/, ''); short[k].hi = a.hi_pole.replace(/側$/, ''); }
const SAMPLE = sampleData({ EC, people, id: (s, n) => { const v = byName[s][n]; if (!v) throw new Error(n); return v; } });
const V6 = revise6({ 'eti-standard': ES, 'dti-standard': DS, 'eti-complete': EC, 'dti-complete': DC }, SC, { ...trait, ...ph });
const w = (f, js) => fs.writeFileSync(path.join(OUT, f), '/* 生成物：tools/build.mjs。架空の回答例だけを含む */\n' + js + '\n');
const put = (k, v) => `RRN.data(${JSON.stringify(k)},${JSON.stringify(v)});`;
w('common.js', put('chars', chars) + '\n' + put('axes', { ...trait, ...ph }) + '\n' + put('short', short) + '\n' + put('scores', SC) + '\n' + put('toc', { 'eti-standard': toc(ES), 'dti-standard': toc(DS), 'eti-complete': toc(EC), 'dti-complete': toc(DC) }) + '\n' + put('sample', SAMPLE) + '\n' + put('extract', { eti: EXT.eti.map((n) => 'p' + String(n).padStart(2, '0')), dti: EXT.dti.map((n) => 'p' + String(n).padStart(2, '0')) }));
const pick = (g, sys) => Object.fromEntries(Object.entries(g).filter(([k]) => k in SC[sys]));
const files = { 'eti-standard': { pages: ES }, 'dti-standard': { pages: DS }, 'eti-complete': { pages: EC, gloss: pick(glo, 'eti'), people }, 'dti-complete': { pages: DC, gloss: pick(glo, 'dti') } };
for (const [k, v] of Object.entries(files)) w(k + '.js', put('book:' + k, v));
w('sample-eti.js', put('book:sample-eti', files['eti-standard'])); w('sample-dti.js', put('book:sample-dti', files['dti-standard']));
const ex = (sys) => ({ pages: files[sys + '-complete'].pages.filter((p) => EXT[sys].includes(p.n)), ...(sys === 'eti' ? { people: Object.fromEntries(Object.entries(people).filter(([, p]) => Object.keys(p.ranks).length > 1).map(([k, p]) => [k, { meta: p.meta, ranks: p.ranks }])) } : {}) });
w('sample-eti-complete.js', put('book:sample-eti-complete', ex('eti'))); w('sample-dti-complete.js', put('book:sample-dti-complete', ex('dti')));
fs.writeFileSync(path.join(OUT, 'edit-ledger.json'), JSON.stringify(ledger, null, 1));
fs.writeFileSync(path.join(OUT, 'v6-map.json'), JSON.stringify(V6.map(({ text, ...x }) => x), null, 1));
if (process.env.V6_OLD) fs.writeFileSync(process.env.V6_OLD, JSON.stringify(V6));
fs.writeFileSync(path.join(OUT, 'v5-moves.json'), JSON.stringify(V5.moves, null, 1));
console.log('頁', EC.length, DC.length, ES.length, DS.length, '台帳', ledger.length, '人物', Object.keys(chars).length, '目標2視点以上', Object.values(people).filter((p) => Object.keys(p.ranks).length > 1).length);

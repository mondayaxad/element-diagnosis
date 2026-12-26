// 改修 v6：旧版の「分析名 → 図 → 解釈」に戻す。原稿は tools/v6/、点数・順位・人物は v5 までに確定したデータを参照する
import { kit, lint } from './v6/kit.mjs';
import es from './v6/eti-standard.mjs'; import ds from './v6/dti-standard.mjs'; import ea from './v6/eti-a.mjs'; import eb from './v6/eti-b.mjs'; import dc from './v6/dipper.mjs'; import add7 from './v7/add.mjs';
export const FACES = { 'eti-standard': 10, 'eti-complete': 60, 'dti-standard': 8, 'dti-complete': 26 };
const FIGN = { reso: '紋章2枚と軸', rings: '独立した環', ax: '0〜100の位置図', rk: '全順位の棒', cmp: '比較表', rad: 'レーダーと値の一覧', dom: '領域図', mx: '順位の対応表', ovl: '共有と固有の図', ppl: '人物の選択と比較', mv: '現在と仮定', mean6: '平均線つきの棒', tri: '三角図', three: '三層の図', duo6: '二つの紋章と軸', pair6: '両立と葛藤の図', branch: '分岐図', dict: '一覧つき辞典', quad: '四区画', sum3: '3・2・1の要約', tbl: '対応表', list10: '人物の全順位', regroup: '分類の接続図', form6: '記録票', crest6: '三つの紋章と次点', parts: '構成の対応表', typ: '紋章・点・次点差', cond: '過少・適切・過剰の表', share: '共通特徴の表', near6: '前後の順位', near6m: '照合の対応表' };
export function revise6(V5, SC, AX) {
  const K = kit({ V5, SC, AX }), made = { 'eti-standard': es(K), 'dti-standard': ds(K), 'eti-complete': [...ea(K), ...eb(K)], 'dti-complete': dc(K) };
  for (const b of ['eti-standard', 'dti-standard']) made[b].unshift(K.item(0, 'cover', '', '表紙', '型名と組み合わせ', 'per', { s: 'cover', t: '表紙', cover: 1, blocks: [] }));
  // 改修 v7：旧版にあった分析を、面の終わりに戻す（関連・読み返しの案内より前）
  for (const [at, L] of Object.entries(add7(K))) { const [b, id, f] = at.split('/'), q = (made[b].find((x) => x.id === id) || { faces: [] }).faces.find((x) => x.s === f); if (!q) throw new Error('v7 の置き場所が無い ' + at); const B = q.blocks; let i = B.length; if (id === 'p39') i = 1; else while (i && ['rel', 'fold', 'back6'].includes(B[i - 1].t)) i--; B.splice(i, 0, ...L); }
  const out = Object.fromEntries(Object.entries(made).map(([b, P]) => [b, K.deep(P)])); lint(out, { order: FACES });
  const map = []; const oldText = (o) => { const r = []; const w = (v, k) => { if (typeof v === 'string') { if (!/^(t|icon|id|to|c|tone|ax|s|key|cls|on|of)$/.test(k || '')) r.push(v.replace(/\*\*|\[\[c\d\||\]\]/g, '')); } else if (Array.isArray(v)) v.forEach((x) => w(x, k)); else if (v && typeof v === 'object') Object.entries(v).forEach(([kk, x]) => w(x, kk)); }; w(o); return r; };
  for (const [b, P] of Object.entries(out)) for (const p of P) { const old = V5[b].find((x) => x.id === p.id); map.push({ book: b, id: p.id, item: p.label, v5: old ? old.head.replace(/\*\*/g, '') : '（表紙なし）', old: old ? old.orig || old.kicker || old.label : '（旧版の表紙）', faces: p.faces.map((f) => ({ s: f.s, t: f.t, fig: f.cover ? '表紙の構図' : FIGN[f.blocks[0].t] || f.blocks[0].t })), text: old ? oldText(old.blocks) : [] }); }
  for (const [b, P] of Object.entries(out)) V5[b].splice(0, V5[b].length, ...P);
  return map;
}

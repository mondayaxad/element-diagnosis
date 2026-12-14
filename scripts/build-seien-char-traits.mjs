// 相性解析レポートの「似ているキャラ」の説明に使う、キャラクターの傾向値（気質・行動・価値観）を正本から作る。
// 正本：js/characters118_v2_1.js（ETI-CHAR-2.1.0。キャラ照合 ETI-MIRROR-2.1.0 と同じ版）。手で編集しない。
// 情緒の反応（N）は説明に使わないため入れない。[元素, O, C, E, A, AGY, REL, ROL, REF, AUT, SD, ST, HE, AC, PO, SE, CO, TR, BE, UN]
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync(new URL('../js/characters118_v2_1.js', import.meta.url), 'utf8');
const list = new Function(src + '\n;return ETI_V2_CHARACTERS_2_1_0;')();
const P = ['O', 'C', 'E', 'A'], S = ['AGY', 'REL', 'ROL', 'REF', 'AUT'], V = ['SD', 'ST', 'HE', 'AC', 'PO', 'SE', 'CO', 'TR', 'BE', 'UN'];
const rows = {};
for (const c of list) {
  const r = [c.element].concat(P.map((k) => c.personality[k]), S.map((k) => c.style[k]), V.map((k) => c.values[k]));
  if (r.some((x) => x === undefined || x === null)) throw new Error('値が欠けている: ' + c.name);
  rows[c.name] = r;
}
const out = `// 生成物：scripts/build-seien-char-traits.mjs が js/characters118_v2_1.js（ETI-CHAR-2.1.0）から作る。手で編集しない。
// [元素, O, C, E, A, AGY, REL, ROL, REF, AUT, SD, ST, HE, AC, PO, SE, CO, TR, BE, UN]。N は入れない。
(function (root, t) {
  if (typeof module === 'object' && module.exports) module.exports = t; else root.SeienCharTraits = t;
})(typeof self !== 'undefined' ? self : this, { version: 'ETI-CHAR-2.1.0', axes: ${JSON.stringify(P.concat(S, V))}, rows: ${JSON.stringify(rows)} });
`;
writeFileSync(new URL('../js/seien-char-traits.js', import.meta.url), out);
console.log('seien-char-traits:', Object.keys(rows).length, Math.round(out.length / 1024) + 'KB');

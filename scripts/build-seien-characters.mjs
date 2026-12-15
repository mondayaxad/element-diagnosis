// 星縁の編成で使うキャラクター表（名前・元素・武器種）を、正本 js/characters124_v2_2.js から作る。
// 手で編集しない。正本を更新したら node scripts/build-seien-characters.mjs を実行する（tests/seien_pieces.test.js が一致を確かめる）。
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync(new URL('../js/characters124_v2_2.js', import.meta.url), 'utf8');
const list = new Function(src + '\n;return ETI_V2_CHARACTERS_2_2_0;')();
const EL = { '炎': 'pyro', '水': 'hydro', '風': 'anemo', '雷': 'electro', '草': 'dendro', '氷': 'cryo', '岩': 'geo' };
const WP = { '片手剣': 'sword', '両手剣': 'claymore', '長柄': 'polearm', '弓': 'bow', '法器': 'catalyst' };
const rows = list.map((c) => {
  if (!EL[c.element] || !WP[c.weapon]) throw new Error('未対応の元素・武器種: ' + c.name);
  return [c.name, EL[c.element], WP[c.weapon]];
});
const out = `// 生成物：scripts/build-seien-characters.mjs が js/characters124_v2_2.js（正本）から作る。手で編集しない。
// [名前, 元素, 武器種]。公式画像は持たない（星縁の編成は名前と白銀の駒だけで表示する）。
(function (root, rows) {
  if (typeof module === 'object' && module.exports) module.exports = rows; else root.SeienCharacters = rows;
})(typeof self !== 'undefined' ? self : this, ${JSON.stringify(rows)});
`;
writeFileSync(new URL('../js/seien-characters.js', import.meta.url), out);
console.log('seien-characters:', rows.length);

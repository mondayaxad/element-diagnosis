#!/usr/bin/env node
// 納品キット（ETI_DTI_OGP_Orbit_Integrated）の対応表 135 件を、画面用とサーバー用の同じ表に書き出す。
//   実行: node scripts/orbit/import-kit.mjs <キットのフォルダ>
//   ・人物の ID：元素診断は js/sc-motifs.js と同じ（pyro-01 など。素材のファイル名）、邪眼診断は既存の人物 ID（pierro など）
//   ・素材の番号は、共有 URL の人物番号（api/_og-data.mjs の CHAR_NAMES の並び）とは無関係。番号からは名前を経て ID に直す
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const rows = JSON.parse(fs.readFileSync(path.join(process.argv[2], 'ogp/character-assets.json'), 'utf8'));
const id = (r) => path.basename(r.file, '.png');
const eti = {}, dti = {};
for (const r of rows) {
  if (r.mode === 'eti') eti[id(r)] = { name: r.name, element: r.element, colors: r.colors };
  else dti[r.id] = { name: r.name, colors: r.colors, fatuiColors: r.fatuiColors, phases: r.symbolicPhases.map((p) => p.id) };
}
const line = (o) => '{\n' + Object.entries(o).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n  }';
const head = '// 生成物：scripts/orbit/import-kit.mjs が作る。手で編集しない（画面用 js/orbit-characters.js とサーバー用 lib/orbit-characters.mjs は同じ中身）。\n'
  + '// 結果を開く演出と結果の共有画像の対応表：元素診断 124 名・邪眼診断 11 名。色は確定済み。採点・順位には使わない。\n'
  + '//   element：キャラクター自身の元素（円で灯す1点）／colors：図案の2色／fatuiColors：円で灯す2点\n'
  + '//   phases：演出の名前の下に出す位相（演出だけの割り当て。本人の異相・人物の参照値とは別で、そこから計算しない）\n';
const body = `{\n  eti: ${line(eti)},\n  dti: ${line(dti)},\n}`;
fs.writeFileSync(path.join(ROOT, 'js/orbit-characters.js'), `${head}(function (g) {\n  'use strict';\n  var T = ${body.replace(/,\n}$/, '\n}')};\n  if (typeof module === 'object' && module.exports) module.exports = T;\n  g.ORBIT_CHARACTERS = T;\n})(typeof window !== 'undefined' ? window : globalThis);\n`);
fs.writeFileSync(path.join(ROOT, 'lib/orbit-characters.mjs'), `${head}export const ORBIT_CHARACTERS = ${body};\n`);
console.log(Object.keys(eti).length, Object.keys(dti).length);

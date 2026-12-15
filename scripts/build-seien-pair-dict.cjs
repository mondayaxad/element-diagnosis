#!/usr/bin/env node
// 第46回：相性解析レポート（通常版）が使う公式の辞書の抜粋を、js/seien-pair-report.js の DICT 区間に書き込む。
//   出典：api/_complete/rc1/src/content/{axes,elements,weapons,nations}.json（ETI の診断内の文章）。
//   使うのは軸の両極・定義と、元素・武器種・国家の一行説明だけ（本文の創作はしない）。
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'api/_complete/rc1/src/content');
const read = (f) => JSON.parse(fs.readFileSync(path.join(SRC, f), 'utf8'));

const axes = read('axes.json').axes;
const AXDEF = {};
for (const k of ['E', 'O', 'C', 'A', 'N', 'AGY', 'REL', 'ROL', 'REF', 'AUT', 'SD', 'ST', 'HE', 'AC', 'PO', 'SE', 'CO', 'TR', 'BE', 'UN']) {
  const a = axes[k];
  if (!a) throw new Error('axis missing: ' + k);
  AXDEF[k] = { name: a.name, poles: a.poles, def: a.definition };
}
const items = (f) => Object.values(read(f).items);
// 星縁の表記（長柄武器）と辞書の表記（長柄）をそろえる
const WEAPON_JA = { '長柄': '長柄武器' };
const ATTRDEF = { element: {}, weapon: {}, nation: {} };
for (const it of items('elements.json')) ATTRDEF.element[it.display_name] = it.one_liner;
for (const it of items('weapons.json')) ATTRDEF.weapon[WEAPON_JA[it.display_name] || it.display_name] = it.one_liner;
for (const it of items('nations.json')) ATTRDEF.nation[it.display_name] = it.one_liner;

const block = '/* DICT:BEGIN 自動生成（scripts/build-seien-pair-dict.cjs）。手で直さない */\n' +
  '  var AXDEF = ' + JSON.stringify(AXDEF) + ';\n' +
  '  var ATTRDEF = ' + JSON.stringify(ATTRDEF) + ';\n' +
  '  /* DICT:END */';
const file = path.join(ROOT, 'js/seien-pair-report.js');
const src = fs.readFileSync(file, 'utf8');
const re = /\/\* DICT:BEGIN[\s\S]*?\/\* DICT:END \*\//;
if (!re.test(src)) throw new Error('DICT markers not found in js/seien-pair-report.js');
const out = src.replace(re, block);
if (out !== src) fs.writeFileSync(file, out);
console.log('pair dict: axes', Object.keys(AXDEF).length, 'element', Object.keys(ATTRDEF.element).length, 'weapon', Object.keys(ATTRDEF.weapon).length, 'nation', Object.keys(ATTRDEF.nation).length, out === src ? '(unchanged)' : '(written)');

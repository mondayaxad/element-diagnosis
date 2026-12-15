#!/usr/bin/env node
// js/traveler-data.js を生成する（旅人の記録 β1：カードメーカーが使う正式データ）。
//   実行: node scripts/build-traveler-data.mjs          （生成して書き込む）
//         node scripts/build-traveler-data.mjs --check  （生成結果とファイルが一致するか確かめる。差があれば終了コード 1）
//
// 方針
//   ・タイプ名を新しく作らない。正式名は js/type-report-texts.js の TYPE_NAME（結果ページ・タイプ別レポートと同じ文）。
//   ・カード向けの短文は「類型共通」の説明。タイプ解説ページ（scripts/type-pages-data.json）の description にある
//     「性格傾向（…）」の三語をそのまま使う（本人固有の分析ではない。本人の個別紹介は β3 で別データにする）。
//   ・元素の色は β 仕様書の正式色。記章は assets/emblems/2026-autumn/record/<key>.png（既存の正式素材）。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'js/traveler-data.js');

const ELEMENTS = [
  { key: 'pyro', ja: '炎', code: 'PY', color: '#c84a20' },
  { key: 'hydro', ja: '水', code: 'HY', color: '#2a7aaa' },
  { key: 'cryo', ja: '氷', code: 'CR', color: '#4a80c0' },
  { key: 'electro', ja: '雷', code: 'EL', color: '#9040d0' },
  { key: 'anemo', ja: '風', code: 'AN', color: '#3a8a60' },
  { key: 'geo', ja: '岩', code: 'GE', color: '#a07830' },
  { key: 'dendro', ja: '草', code: 'DE', color: '#4a8020' },
];
const WEAPONS = [
  { key: 'sword', ja: '片手剣', code: 'SW' },
  { key: 'claymore', ja: '両手剣', code: 'CM' },
  { key: 'polearm', ja: '長柄', code: 'PL' },
  { key: 'catalyst', ja: '法器', code: 'CT' },
  { key: 'bow', ja: '弓', code: 'BW' },
];

// 自己表現用のタグ（6分類・横断で最大6件。検索・相性には使わない。SNS 用のハッシュタグとは別）。提案値。
const TAG_GROUPS = [
  { key: 'mind', label: '心理', tags: ['探索好き', '聞き上手', '人見知り', 'マイペース', '好奇心旺盛', '慎重派', '直感派', '凝り性'] },
  { key: 'gourmet', label: 'グルメ', tags: ['カフェ巡り', '甘いもの好き', '料理好き', '辛党', 'ラーメン好き', 'パン好き'] },
  { key: 'values', label: '価値観', tags: ['推しを極める', '誠実第一', '自由が好き', '仲間思い', 'コツコツ型', '挑戦したい'] },
  { key: 'hobby', label: '趣味', tags: ['読書', 'イラスト', '音楽', '写真', '映画', '旅行', '手芸', '散歩'] },
  { key: 'life', label: '生活', tags: ['夜型', '朝型', '猫好き', '犬好き', 'インドア派', 'アウトドア派'] },
  { key: 'game', label: 'ゲーム', tags: ['探索派', '育成派', '螺旋挑戦', '景色を撮る', 'ストーリー重視', 'まったり協力'] },
];

// 入力の上限（仕様書の提案値。要確認事項として報告済み。変える時はここだけを直す）
const LIMITS = {
  name: 24, oshi: 3, oshiItem: 16, bio: 70, tags: 6, arMin: 1, arMax: 60, imageMB: 20,
  cardW: 1600, cardH: 900,
};

function loadTypeNames() {
  const src = fs.readFileSync(path.join(ROOT, 'js/type-report-texts.js'), 'utf8');
  const ctx = { window: {} };
  vm.runInNewContext(src, ctx);
  const t = ctx.window.ED_TYPE_REPORT_TEXTS;
  if (!t || !t.TYPE_NAME) throw new Error('js/type-report-texts.js の TYPE_NAME が読めません');
  return t.TYPE_NAME;
}

function loadKeywords() {
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/type-pages-data.json'), 'utf8'));
  const out = {};
  for (const [code, v] of Object.entries(d)) {
    const m = String(v.head || '').match(/性格傾向（([^）]+)）/);
    if (!m) throw new Error(`タイプ解説の description に性格傾向がありません: ${code}`);
    out[code] = m[1];
  }
  return out;
}

export function buildData() {
  const names = loadTypeNames();
  const kw = loadKeywords();
  const TYPES = {};
  for (const e of ELEMENTS) {
    for (const w of WEAPONS) {
      const code = e.code + w.code;
      const name = names[e.ja] && names[e.ja][w.ja];
      if (!name) throw new Error(`正式名がありません: ${code}`);
      if (!kw[code]) throw new Error(`短文がありません: ${code}`);
      TYPES[code] = { code, element: e.key, weapon: w.key, name, keywords: kw[code] };
    }
  }
  return { ELEMENTS, WEAPONS, TYPES, TAG_GROUPS, LIMITS };
}

export function render(data) {
  return `// js/traveler-data.js（scripts/build-traveler-data.mjs で生成。手で編集しない）
// 旅人の記録（仮称）β1 カードメーカーの正式データ。
//   ・TYPES[code].name は js/type-report-texts.js の TYPE_NAME と同じ（タイプ名を新しく作らない）。
//   ・TYPES[code].keywords はタイプ解説ページの「性格傾向」の三語（類型共通。本人固有の分析ではない）。
//   ・TAG_GROUPS・LIMITS は仕様書の提案値（要確認）。
(function (root) {
  'use strict';
  var DATA = ${JSON.stringify(data, null, 1)};
  function freeze(o) { Object.keys(o).forEach(function (k) { if (o[k] && typeof o[k] === 'object') freeze(o[k]); }); return Object.freeze(o); }
  freeze(DATA);
  if (typeof module === 'object' && module.exports) module.exports = DATA;
  else root.TravelerData = DATA;
})(typeof window !== 'undefined' ? window : globalThis);
`;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const text = render(buildData());
  if (process.argv.includes('--check')) {
    const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (cur !== text) { console.error('js/traveler-data.js が生成結果と一致しません。node scripts/build-traveler-data.mjs を実行してください'); process.exit(1); }
    console.log('js/traveler-data.js：一致');
  } else {
    fs.writeFileSync(OUT, text);
    console.log('js/traveler-data.js を書き込みました');
  }
}

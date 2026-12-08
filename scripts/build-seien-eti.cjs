// 星縁デモの「ETI情報」を作る。node scripts/build-seien-eti.cjs
//   ・tests/fixtures/seien_eti_answers.json（架空の100問の回答。配信しない）を、既存の採点（js/eti_v2_engine.js）で採点し、
//     js/seien-eti.js で文章にする。出力 assets/seien/eti-demo.json には文章と粗い特徴（帯・価値の順位）だけを入れる。
//     生回答・数値・順位の値は入れない（tests/seien_eti.test.js で確かめる）。
//   ・本番ではこの処理をサーバー側で行い、未購入の本文はブラウザへ送らない。デモは端末内で動かすため、文章をまとめて配る（デモの制限）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/ETI_v2_QUESTIONS_100.js'), 'utf8') + '\n' + fs.readFileSync(path.join(ROOT, 'js/eti_v2_engine.js'), 'utf8') + ';this.Q=ETI_V2_QUESTIONS;this.M=ETI_V2_META;this.E=ETIv2;', ctx);
const P = require('../js/eti_v2_prototypes.js');
const T = require('../js/traveler-data.js');
const Eti = require('../js/seien-eti.js');
const prof = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/seien/profiles.json'), 'utf8'));
const demo = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/seien/demo.json'), 'utf8'));
const fx = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/seien_eti_answers.json'), 'utf8'));

const names = {};
(demo.people || []).forEach(p => { names[p.id] = p.name; });
(prof.samples || []).forEach(p => { names[p.id] = p.name; });

function score(answers) {
  return ctx.E.computeResultsV2(answers, { questions: ctx.Q, meta: ctx.M, elementPrototypes: P.ELEMENT_PROTOTYPES_V2, weaponPrototypes: P.WEAPON_PROTOTYPES_V2, nationPrototypes: P.NATION_PROTOTYPES_V2 });
}
function typeOf(R) {
  return T.ELEMENTS.find(e => e.ja === R.elementRanking[0].name).code + T.WEAPONS.find(w => w.ja === R.weaponRanking[0].name).code;
}

const out = {
  note: '星縁デモの ETI情報（架空の旅人）。文章と粗い特徴（帯・価値の順位・傾向の指標 1〜5）だけ。生回答・数値は含まない。本番ではサーバー側で生成し、未購入の本文は配信しない（デモは端末内で動かすため、まとめて配る）。',
  ruleVersion: Eti.RULE_VERSION,
  chapters: Eti.CHAPTERS,
  people: {},
};
Object.keys(fx.people).forEach(id => {
  const R = score(fx.people[id].answers);
  const code = typeOf(R);
  const rec = { name: names[id] || id, typeCode: code, typeName: (T.TYPES[code] || {}).name || '', diagnosisVersion: R.meta.diagnosisVersion, source: 'diagnosis', scores: { personality: R.personality, style: R.style, valuesCentered: R.valuesCentered } };
  const b = Eti.build(rec);
  if (!b.ok) throw new Error(id + ' ' + b.error);
  out.people[id] = { typeCode: code, typeName: rec.typeName, diagnosisVersion: b.diagnosisVersion, ruleVersion: b.ruleVersion, free: b.free, detail: b.detail, deep: b.deep, features: Eti.features(rec), params: Eti.params(rec) };
});
fs.writeFileSync(path.join(ROOT, 'assets/seien/eti-demo.json'), JSON.stringify(out, null, 1) + '\n');
console.log('ok', Object.keys(out.people).map(k => k + ':' + out.people[k].typeCode).join(' '));

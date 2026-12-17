// 星縁デモの「二人の相性解析」用の採点済みの値を作る。node scripts/build-seien-pair.cjs
//   ・tests/fixtures/seien_eti_answers.json（架空の100問の回答。配信しない）を既存の採点（js/eti_v2_engine.js）で採点し、
//     比較に使う軸の表示値（0〜100）だけを assets/seien/pair-demo.json に出す。生回答・N（情緒の揺れやすさ）は入れない。
//   ・本番ではこの値はサーバー側だけにあり、購入して許可された二人の比較にだけ使う。デモは端末内で動かすため配る（デモの制限）。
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
const Pair = require('../js/seien-pair.js');
const fx = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/seien_eti_answers.json'), 'utf8'));
const DATES = { A: '2026-11-02', B: '2026-10-18', S6: '2026-11-20', S1: '2026-09-30', S2: '2026-11-11', S3: '2026-10-05', S5: '2026-11-27', S9: '2026-10-22', S10: '2026-11-15', S7: '2026-09-12' };
const pick = (o, ks) => Object.fromEntries(ks.map(k => [k, o[k]]));
const out = { note: '星縁デモの「二人の相性解析」用の採点済みの値（架空の旅人・0〜100）。本番ではサーバー側だけに置く。生回答・N は含まない。', calcVersion: Pair.CALC_VERSION, people: {} };
Object.keys(fx.people).forEach((id, i) => {
  const R = ctx.E.computeResultsV2(fx.people[id].answers, { questions: ctx.Q, meta: ctx.M, elementPrototypes: P.ELEMENT_PROTOTYPES_V2, weaponPrototypes: P.WEAPON_PROTOTYPES_V2, nationPrototypes: P.NATION_PROTOTYPES_V2 });
  const code = T.ELEMENTS.find(e => e.ja === R.elementRanking[0].name).code + T.WEAPONS.find(w => w.ja === R.weaponRanking[0].name).code;
  const rec = { recordId: 'dr_demo_' + id.toLowerCase(), diagnosedAt: DATES[id] || '2026-11-01', typeName: (T.TYPES[code] || {}).name || '', source: 'diagnosis',
    diagnosisVersion: R.meta.diagnosisVersion, scoringVersion: R.meta.scoringVersion,
    scores: { personality: pick(R.personality, Pair.CATS[0].axes), style: pick(R.style, Pair.CATS[1].axes), values: pick(R.values, Pair.CATS[2].axes) } };
  if (!Pair.validate(rec).ok) throw new Error(id + ' ' + Pair.validate(rec).error);
  out.people[id] = rec;
});
fs.writeFileSync(path.join(ROOT, 'assets/seien/pair-demo.json'), JSON.stringify(out, null, 1) + '\n');
console.log('ok', Object.keys(out.people).join(' '));

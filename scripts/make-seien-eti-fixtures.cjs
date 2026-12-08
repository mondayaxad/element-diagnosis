// 星縁デモの架空の旅人について、100問の回答（架空）を作る。node scripts/make-seien-eti-fixtures.cjs
//   ・実在の人の回答ではない。各人の「狙いの傾向」から、既存の採点（js/eti_v2_engine.js）でそのタイプになる回答を決まった手順で作る。
//   ・出力：tests/fixtures/seien_eti_answers.json（配信しない。scripts/build-seien-eti.cjs が読み、文章だけを assets/seien/eti-demo.json に出す）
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

const EL = Object.fromEntries(T.ELEMENTS.map(e => [e.code, e.ja]));
const WP = Object.fromEntries(T.WEAPONS.map(w => [w.code, w.ja]));

// 各人の狙い：タイプ（元素×武器）と、そこからのずらし（性格・行動）と価値観の高低
const PEOPLE = {
  A: { type: 'ANSW', p: { E: -6 }, s: { REF: 8 }, v: { SD: 90, ST: 80, UN: 75, HE: 60, BE: 55, AC: 40, PO: 20, SE: 35, CO: 25, TR: 30 } },
  B: { type: 'CRCT', p: { A: 25, E: 6 }, s: { REL: 10, ROL: 15 }, v: { BE: 90, SE: 85, CO: 75, TR: 55, UN: 60, SD: 45, HE: 40, ST: 25, AC: 35, PO: 15 } },
  S6: { type: 'CRCT', p: { O: 15, C: 10 }, s: { AGY: 20, AUT: 15, REL: -10 }, v: { AC: 90, PO: 75, SD: 80, ST: 55, HE: 35, SE: 40, CO: 30, TR: 25, BE: 35, UN: 45 } },
  S1: { type: 'PYCM', p: {}, s: {}, v: { AC: 90, ST: 85, HE: 80, PO: 60, SD: 55, SE: 30, CO: 30, TR: 25, BE: 45, UN: 35 } },
  S2: { type: 'CRBW', p: { O: 10 }, s: {}, v: { SD: 90, UN: 80, HE: 70, ST: 60, BE: 50, AC: 35, PO: 20, SE: 40, CO: 30, TR: 30 } },
  S3: { type: 'DESW', p: {}, s: {}, v: { BE: 90, UN: 85, HE: 70, SD: 60, TR: 45, SE: 50, CO: 40, ST: 40, AC: 30, PO: 15 } },
  S5: { type: 'ANBW', p: {}, s: {}, v: { ST: 90, SD: 85, HE: 75, UN: 60, BE: 50, AC: 40, PO: 25, SE: 25, CO: 20, TR: 30 } },
  S9: { type: 'HYSW', p: { E: 10, A: 10 }, s: { REL: 10 }, v: { HE: 90, BE: 85, ST: 70, SD: 55, UN: 50, SE: 45, TR: 35, CO: 30, AC: 30, PO: 15 } },
  S10: { type: 'DECT', p: { O: 15, E: -10 }, s: { AUT: 15, REF: 10 }, v: { SD: 90, UN: 75, ST: 70, AC: 65, HE: 50, BE: 45, PO: 25, SE: 30, CO: 25, TR: 35 } },
  S7: { type: 'HYPL', p: {}, s: {}, v: { BE: 90, TR: 80, CO: 75, SE: 70, UN: 55, HE: 45, SD: 35, ST: 30, AC: 40, PO: 20 } },
};

function answersFor(target) {
  const [ec, wc] = [target.type.slice(0, 2), target.type.slice(2)];
  const pT = Object.assign({}, P.ELEMENT_PROTOTYPES_V2[EL[ec]]);
  const sT = Object.assign({}, P.WEAPON_PROTOTYPES_V2[WP[wc]]);
  Object.keys(target.p).forEach(k => { pT[k] = Math.max(5, Math.min(95, pT[k] + target.p[k])); });
  Object.keys(target.s).forEach(k => { sT[k] = Math.max(5, Math.min(95, sT[k] + target.s[k])); });
  const tgt = Object.assign({}, pT, sT, target.v);
  const ans = {};
  const byAxis = {};
  ctx.Q.forEach(q => { (byAxis[q.axis] = byAxis[q.axis] || []).push(q); });
  Object.keys(byAxis).forEach(ax => {
    const items = byAxis[ax];
    const mean = (tgt[ax] / 100) * 4 - 2;
    const total = Math.round(mean * items.length);
    // 合計が total になるように -2..2 を割り振る（決まった順で）
    const base = Math.floor(total / items.length);
    let rest = total - base * items.length;
    items.forEach((q, i) => {
      let signed = base + (rest > 0 ? 1 : 0);
      if (rest > 0) rest--;
      signed = Math.max(-2, Math.min(2, signed));
      ans[q.id] = q.direction === -1 ? -signed : signed;
    });
  });
  return ans;
}

const out = { note: '星縁デモの架空の旅人の回答（実在の人の回答ではない）。配信しない。scripts/make-seien-eti-fixtures.cjs で作成。', diagnosisVersion: ctx.M.diagnosisVersion, people: {} };
Object.keys(PEOPLE).forEach(id => {
  const ans = answersFor(PEOPLE[id]);
  const R = ctx.E.computeResultsV2(ans, { questions: ctx.Q, meta: ctx.M, elementPrototypes: P.ELEMENT_PROTOTYPES_V2, weaponPrototypes: P.WEAPON_PROTOTYPES_V2, nationPrototypes: P.NATION_PROTOTYPES_V2 });
  const got = T.ELEMENTS.find(e => e.ja === R.elementRanking[0].name).code + T.WEAPONS.find(w => w.ja === R.weaponRanking[0].name).code;
  if (got !== PEOPLE[id].type) throw new Error(id + ': ' + got + ' != ' + PEOPLE[id].type);
  out.people[id] = { answers: ans };
});
fs.writeFileSync(path.join(ROOT, 'tests/fixtures/seien_eti_answers.json'), JSON.stringify(out, null, 1) + '\n');
console.log('ok', Object.keys(out.people).join(' '));

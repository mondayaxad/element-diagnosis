// scripts/build-report-review.js — レポートの全文を確認するページ（/review と /review-*）。Preview のビルドだけに足す（scripts/build-public.js）。本番・手元の dist には出ない。
//   どれも架空の回答を、本物と同じ生成処理に入れて作る。購入・保存・通信はしない。検索には出さない（noindex）。
'use strict';
const fs = require('fs');
const path = require('path');

const ETI_CODE = '30fm9zj1kjiedagvbgw0e991pmj8wfx6z6179pzkb9d3c'; // 解析レポートの見本と同じ架空の回答（HYSW-F）
const once = (s, from, to) => { const a = s.split(from); if (a.length !== 2) throw new Error('review: 1か所だけのはずの箇所が ' + (a.length - 1) + ' か所: ' + from.slice(0, 60)); return a.join(to); };
const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
const BAR = '<p style="margin:0;padding:8px 12px;background:#26334d;color:#fff;font:13px/1.7 sans-serif;text-align:center" data-pdf-skip>全文の確認用（テスト環境だけ・架空の回答） <a href="/review" style="color:#cfe3ff">一覧へ</a></p>';

// 元素診断の完全解析：保存値を回答から作り、本番と同じ生成器へ渡す
function etiComplete() {
  const G = require('../api/_complete/generate-report'), eng = require('../api/_complete/rc1/src/engine').loadEngine(), { EXPECTED_VERSIONS, LATEST_MIRROR, CHARACTER_MODELS } = require('../api/_complete/rc1/src/engine');
  const goals = require('../api/_complete/rc1/src/content/mentor-goals.json');
  const answers = eng.E.decodeAnswersV2(ETI_CODE, eng.Q);
  const r = eng.E.computeResultsV2(answers, { questions: eng.Q, meta: eng.META, elementPrototypes: eng.EP, weaponPrototypes: eng.WP, nationPrototypes: eng.NP });
  return G.generateCompleteReport({
    answers, encodedAnswers: ETI_CODE,
    savedScores: { personality: r.personality, style: r.style, values: r.values, valuesCentered: r.valuesCentered },
    savedRankings: { element: r.elementRanking, weapon: r.weaponRanking, nation: r.nationRanking },
    mirrorSnapshot: eng.resolver.buildMirrorSnapshot(eng.resolver.computeMirror(r, LATEST_MIRROR)),
    versions: { diagnosis_version: EXPECTED_VERSIONS.diagnosis, item_set_version: EXPECTED_VERSIONS.items, scoring_version: EXPECTED_VERSIONS.scoring, translation_model_version: EXPECTED_VERSIONS.translation, character_profile_version: CHARACTER_MODELS[LATEST_MIRROR].characters, mirror_model_version: LATEST_MIRROR },
    mentorGoal: { goalId: 'GOAL_VISIBLE_01', goalCatalogVersion: goals.version || goals.goalCatalogVersion || 'CORE1-MENTOR-GOALS-1.0.0', selectedAt: '2026-12-25T10:00:00+09:00' },
    diagnosedAt: '2026-12-25T01:00:00.000Z',
  });
}

function addReportReview(root, outDir) {
  const read = (f) => fs.readFileSync(path.join(root, f), 'utf8'), out = [];
  const put = (f, s) => { if (!/<meta name="robots" content="noindex/.test(s)) throw new Error('review: noindex が無い ' + f); fs.writeFileSync(path.join(outDir, f), s); out.push(f); };
  // 解析レポート・タイプ別レポート：report.html をそのまま使い、/api/ への要求だけをページの中で答える
  const std = JSON.parse(read('lib/type-standard-answers.json')).types, types = Object.fromEntries(Object.entries(std).map(([k, v]) => [k, v.diagnosis_code]));
  const report = (kind) => {
    const shim = `<script>(function(){var T=${kind === 'type' ? json(types) : 'null'},q=new URLSearchParams(location.search),t=T?(T[q.get('type')]?q.get('type'):'HYCT'):null;
var D={code:t?T[t]:'${ETI_CODE}',diagnosis_version:'ETI-2.0',mirror_model_version:t?null:'ETI-MIRROR-2.2.0',entitlements:{core_analysis_access:true},viewer:null,complete:null};if(t){D.report_kind='type';D.type_code=t}
history.replaceState(null,'',location.pathname+'?token=review'+(t?'&type='+t:'')+location.hash);window.__ED_PUBLIC_CONFIG__=null;var real=window.fetch;
window.fetch=function(u){var p=new URL(typeof u==='string'?u:u.url,location.href).pathname;if(p.indexOf('/api/')!==0)return real.apply(this,arguments);return Promise.resolve(new Response(JSON.stringify(p==='/api/report-data'?D:{}),{status:200,headers:{'Content-Type':'application/json'}}))};})();</script>`;
    let h = once(read('report.html'), '<script src="/api/public-config?format=js"></script>', shim);
    h = once(h, '<body>\n<div id="root">', '<body>\n' + BAR + '<div id="root">');
    return h;
  };
  put('review-eti-report.html', report('own'));
  put('review-type-report.html', report('type'));
  // 完全解析（46ページ）：生成器の HTML そのまま
  const c = etiComplete();
  put('review-eti-complete.html', /<meta name="robots" content="noindex/.test(c.html) ? c.html : c.html.replace(/<head>/, '<head><meta name="robots" content="noindex,nofollow">'));
  // 邪眼の解析レポート（全6章）・DIPPER（全23ページ）
  let j = read('jagan/sample.html'); put('review-jagan-report.html', once(j, '<body', '<body data-review="1"'));
  j = read('jagan/complete-sample.html');
  j = once(j, '<script type="module" src="/jagan/complete-sample.mjs"></script>', `<script type="module">
import { computeDiagnosis } from '/jagan/engine/runtime.mjs'; import { BUNDLE } from '/jagan/engine/data.mjs'; import { SAMPLE_ANSWERS } from '/jagan/sample.mjs';
import { buildComplete } from '/jagan/complete/model.mjs'; import { renderComplete, fitPages } from '/jagan/complete/view.mjs';
const r = computeDiagnosis({ answers: { ...SAMPLE_ANSWERS }, resultId: 'review-dipper', itemSetVersion: BUNDLE.items.item_set_version }, BUNDLE), book = document.getElementById('dpBook');
book.innerHTML = renderComplete(buildComplete(r, BUNDLE, { diagnosedAt: '2026.12.25' }));
const fit = () => book.style.setProperty('--z', String(Math.min(1, (document.documentElement.clientWidth - 16) / 1240))), fill = () => fitPages(book);
fit(); addEventListener('resize', fit); fill(); document.fonts.ready.then(fill); document.fonts.addEventListener('loadingdone', fill); addEventListener('load', fill); setTimeout(fill, 1500); setTimeout(fill, 4000);
</script>`);
  j = j.replace(/<section class="jr-card jr-guide[\s\S]*?<\/section>/, '').replace(/<section class="dp-keep dp-sample-buy"[\s\S]*?<\/section>/, '');
  j = j.replace(/<div class="dp-bar-top">[\s\S]*?<\/div>/, BAR);
  put('review-jagan-dipper.html', j);
  // 一覧
  const D = read('docs/starconnect/sample/data.js'), pair = Object.keys(JSON.parse(D.slice(D.indexOf('{'), D.lastIndexOf('}') + 1)).pairView)[0];
  const names = Object.fromEntries(Object.entries(std).map(([k, v]) => [k, v.name]));
  const li = (u, t, n) => `<li><a href="${u}">${t}</a><small>${n}</small></li>`;
  put('review.html', `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>レポート全文の確認</title><style>body{margin:0;background:#0b1424;color:#eef3fb;font:16px/1.8 "Noto Serif JP","Hiragino Mincho ProN",serif}main{max-width:680px;margin:auto;padding:28px 18px 60px}h1{font-size:24px}h2{font-size:18px;margin:32px 0 8px}ul{list-style:none;margin:0;padding:0}li{border-top:1px solid #2c3b57;padding:12px 0}a{color:#bfdcff}li a{display:block;font-size:17px;min-height:28px}small{color:#b3c0d4;font-size:14px}.t{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:4px 12px}.t a{padding:9px 0}</style></head><body><main><h1>レポート全文の確認</h1><p>テスト環境だけのページです。どれも架空の回答から、本物と同じ処理で作っています。</p>
<ul>${li('/review-eti-report', '元素診断｜解析レポート', '全6章')}${li('/review-eti-complete', '元素診断｜完全解析', '全46ページ')}${li('/review-jagan-report', '邪眼診断｜解析レポート', '全6章')}${li('/review-jagan-dipper', '邪眼診断｜完全解析「DIPPER」', '全23ページ')}${li('/seien-sample#/pairreport/' + pair, '相性解析レポート', '架空の二人')}</ul>
<h2>タイプ別レポート（35タイプ）</h2><div class="t">${Object.keys(types).map((k) => `<a href="/review-type-report?type=${k}">${k} ${names[k] || ''}</a>`).join('')}</div></main></body></html>`);
  return out;
}
module.exports = { addReportReview, etiComplete };

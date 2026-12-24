// jagan/sample.mjs — 解析レポートのサンプル（開発用に作った架空の回答。人が受検した結果ではありません）。
//   依存（分離不安）と不安が高め、衝動・敵意・冷淡・危険志向が低め、という架空の回答パターン。
//   本文の組み立ては、販売開始後の本人のレポートと同じ renderReport を使います。
import { computeDiagnosis } from './engine/runtime.mjs';
import { BUNDLE } from './engine/data.mjs';
import { renderReport, dipperFoldHtml } from './view.mjs';
import { mountSampleBuy } from './sample-buy.mjs';

export const SAMPLE_RESULT_ID = 'sample-fictional-jagan-02';
export const SAMPLE_ANSWERS = Object.freeze({"ANX01":4,"ANX02":3,"ANX03":4,"ANX05":4,"SEP01":4,"SEP02":4,"SEP03":3,"SEP04":4,"SEP05":4,"SUS01":3,"SUS02":3,"SUS03":2,"SUS05":3,"WDR02":2,"WDR03":2,"WDR04":3,"WDR05":2,"IMP01":2,"IMP02":2,"IMP03":1,"IMP04":2,"IMP05":2,"PSV01":3,"PSV02":3,"PSV04":2,"PSV05":3,"PRF01":3,"PRF02":3,"PRF04":4,"PRF05":3,"HOS01":2,"HOS03":2,"HOS04":1,"HOS05":2,"ATT01":2,"ATT02":1,"ATT03":2,"ATT05":2,"MAN01":2,"MAN02":2,"MAN03":2,"MAN04":3,"RSK01":1,"RSK02":2,"RSK03":1,"RSK04":1,"CAL01":1,"CAL02":2,"CAL03":1,"CAL04":1});

export function sampleResult() {
  return computeDiagnosis({ answers: SAMPLE_ANSWERS, resultId: SAMPLE_RESULT_ID, itemSetVersion: BUNDLE.items.item_set_version }, BUNDLE);
}

if (typeof document !== 'undefined' && document.getElementById('sampleBody')) {
  document.getElementById('sampleBody').innerHTML = renderReport(sampleResult(), BUNDLE);
  // 目次：実際の章の見出しから作る
  const heads = [...document.querySelectorAll('#sampleBody .rp-no')].filter((n) => /^\d\d$/.test(n.textContent.trim()));
  document.getElementById('sampleToc').innerHTML = heads.map((n, i) => {
    n.closest('section').id = `ch${i + 1}`;
    return `<li><a href="#ch${i + 1}">${n.closest('section').querySelector('.rp-h2').firstChild.textContent.replace(/\s*—.*$/, '').trim()}</a></li>`;
  }).join('');
  // 「この章の見本」から来た時：本文を作った後で、その章へ（書体が届いて高さが変わった後にも合わせ直す。読み始めていたら動かさない）
  const at = /^#ch[1-6]$/.test(location.hash) && document.getElementById(location.hash.slice(1));
  if (at) {
    const go = () => at.scrollIntoView({ block: 'start', behavior: 'instant' });
    let moved = false; ['touchstart', 'wheel', 'keydown', 'pointerdown'].forEach((t) => addEventListener(t, () => { moved = true; }, { once: true, passive: true }));
    requestAnimationFrame(go);
    addEventListener('load', () => { if (!moved) go(); }, { once: true });
    if (document.fonts) document.fonts.ready.then(() => { if (!moved) go(); });
  }
  const dp = document.getElementById('sampleDipper');
  if (dp) dp.innerHTML = dipperFoldHtml({ where: 'report' });
  // 下部の申込（結果ページ・マイページから開いた時だけ、その記録で）。完全解析の欄のボタンも同じ記録で申し込む
  mountSampleBuy(document.getElementById('sampleBuy'), { page: 'report',
    extra: dp ? [{ button: dp.querySelector('[data-buy="complete"]'), product: 'complete', msg: dp.querySelector('[data-dipper-msg]') }] : [] });
}

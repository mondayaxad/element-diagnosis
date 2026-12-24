// lib/jagan-legacy-share.mjs — 以前に投稿された共有リンク（/j/<21文字>。回答を戻せる形）を読むためだけの部品。
//   2026-12-24 から、この形のリンクは作らない（作る処理は、画面にもサーバーにも置かない）。
//   読んだ回答は、公開してよい要約（邪眼・異相・人物と一致度）を計算するためだけに使い、応答・ログ・画面へは出さない。
import { computeDiagnosis, publicSummary } from '../jagan/engine/runtime.mjs';
import { BUNDLE } from '../jagan/engine/data.mjs';

const B62 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
// 版ごとに凍結した設問の並び（投稿済みのリンクを読むため、消さない・並べ替えない）
export const LEGACY_VERSIONS = Object.freeze({
  3: Object.freeze({ itemSet: 'jagan-shadow-items-0.4.0-semantic-review',
    order: Object.freeze(["ANX01","PRF01","SEP01","IMP01","WDR02","ATT01","SUS01","PSV01","HOS01","MAN01","RSK01","CAL01","ANX02","PRF02","SEP02","IMP02","WDR03","ATT02","SUS02","PSV02","HOS03","MAN02","RSK02","CAL02","ANX03","PRF04","SEP03","IMP03","WDR04","ATT03","SUS03","PSV04","HOS04","MAN03","RSK03","CAL03","ANX05","PRF05","SEP04","IMP04","WDR05","ATT05","SUS05","PSV05","HOS05","MAN04","RSK04","CAL04","SEP05","IMP05"]) }),
});
function parse(k) {
  const m = /^([0-9a-zA-Z]{20})([3-9])$/.exec(String(k || ''));
  const t = m && LEGACY_VERSIONS[m[2]];
  if (!t) return null;
  let n = 0n;
  for (const c of m[1]) n = n * 62n + BigInt(B62.indexOf(c));
  if (n >= 5n ** BigInt(t.order.length)) return null;
  const answers = {};
  for (let i = t.order.length - 1; i >= 0; i--) { answers[t.order[i]] = Number(n % 5n) + 1; n /= 5n; }
  return { answers, itemSetVersion: t.itemSet };
}
// 以前のリンクの値 → 公開してよい要約だけ。読めない時は null
export function legacySummary(k) {
  const p = parse(k);
  if (!p) return null;
  try { return publicSummary(computeDiagnosis({ ...p, resultId: null }, BUNDLE)); } catch { return null; }
}

// 旧本文の照合：架空例の旧テキストの文が、新しい本文か台帳（省略・改稿）のどちらかに必ずあるかを見る。 node tests/coverage.mjs <fixtures のあるフォルダ>
import fs from 'node:fs'; import path from 'node:path';
const R = path.resolve(import.meta.dirname, '..'), D = {}; globalThis.RRN = { data: (k, v) => { D[k] = v; } };
for (const f of ['common', 'eti-complete', 'dti-complete']) (0, eval)(fs.readFileSync(path.join(R, 'fixtures', f + '.js'), 'utf8'));
const L = JSON.parse(fs.readFileSync(path.join(R, 'fixtures/edit-ledger.json'), 'utf8')), n = (s) => String(s).replace(/\*\*/g, '').replace(/自己方向/g, '自己志向').replace(/[\s　·・、。「」『』（）()：:／/|｜—―\-–—＋+→＝=“”"'〜～…．.,，×%％点位]/g, '');
let bad = 0; const K = Array.isArray(L) ? L : Object.values(L).flat(), led = n(K.map((x) => (x.before || '') + (x.after || '')).join(' '));
for (const [b, f] of [['eti-complete', '02_ETI_complete.txt'], ['dti-complete', '04_DIPPER.txt']]) { let all = ''; (function w(v) { if (typeof v === 'string' || typeof v === 'number') all += v + ' '; else if (v && typeof v === 'object') Object.values(v).forEach(w); })([D['book:' + b], D.chars, D.axes, D.scores, D.short, D.toc]); const A = n(all), old = fs.readFileSync(path.join(process.argv[2], f), 'utf8');
  const sent = [...new Set(old.split(/[\n。]/).map((x) => x.trim()).filter((x) => n(x).length >= 14))], miss = sent.filter((x) => { const q = n(x); if (A.includes(q) || led.includes(q)) return false; let h = 0, t = 0; for (let i = 0; i + 6 <= q.length; i++) { t++; if (A.includes(q.slice(i, i + 6)) || led.includes(q.slice(i, i + 6))) h++; } return h / t < .7; });
  console.log(b, '14字以上の文', sent.length, '見つからない', miss.length); fs.writeFileSync((process.argv[3] || '.') + '/miss-' + b + '.txt', miss.join('\n')); bad += miss.length; }
process.exitCode = bad ? 1 : 0;

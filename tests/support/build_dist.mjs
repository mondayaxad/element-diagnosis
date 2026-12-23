// 画面の試験が共有する dist/ を用意する。試験ファイルは同時に走るので、dist/ を消して作り直すと互いに壊し合う。
//   別の場所に作ってから、中身が違うファイルだけを rename で入れ替え、余分なファイルを消す（dist/ が欠ける瞬間を作らない）。
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const B = createRequire(import.meta.url)('../../scripts/build-public.js');

export function buildDist(dist = path.join(ROOT, 'dist')) {
  const cache = path.join(ROOT, 'node_modules', '.cache');   // rename のため同じディスク上に置く
  fs.mkdirSync(cache, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(cache, 'dist-'));
  try {
    const r = B.build({ outDir: tmp });
    if (r.problems.length) throw new Error('build-public: ' + r.problems.slice(0, 5).join(' / '));
    const files = B.walk(tmp), keep = new Set(files);
    for (const f of files) {
      const from = path.join(tmp, f), to = path.join(dist, f);
      let same = false;
      try { same = fs.readFileSync(to).equals(fs.readFileSync(from)); } catch (e) { if (e.code !== 'ENOENT') throw e; }
      if (!same) { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.renameSync(from, to); }
    }
    for (const f of B.walk(dist)) if (!keep.has(f)) fs.rmSync(path.join(dist, f), { force: true });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// ETI-CHAR-2.2.0（124名）を作る：ETI-CHAR-2.1.0 の118名（座標・順序はそのまま。profile_version だけ 2.2.0）＋
//   docs/eti_mirror_v22/new_characters_v22.json の6名（スネージナヤ。並びの末尾＝既存の canonical 番号・シェアの番号を変えない）。
//   出力：docs/eti_mirror_v22/ETI_CHAR_2_2_0.json・js/characters124_v2_2.js（ETI_V2_CHARACTERS_2_2_0）。手で編集しない
//   実行: node scripts/build-characters-v22.mjs [--check]
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function buildV22() {
  const ctx = {};
  vm.runInNewContext(`${fs.readFileSync(path.join(ROOT, 'js/characters118_v2_1.js'), 'utf8')}\n;this.C = ETI_V2_CHARACTERS_2_1_0;`, ctx);
  const base = JSON.parse(JSON.stringify(ctx.C)).map((c) => ({ ...c, profile_version: 'ETI-CHAR-2.2.0' }));
  const add = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/eti_mirror_v22/new_characters_v22.json'), 'utf8'))
    .map(({ evidence, ...c }) => c);
  const all = base.concat(add);
  if (all.length !== 124 || new Set(all.map((c) => c.name)).size !== 124) throw new Error('ETI-CHAR-2.2.0 must have 124 unique names');
  const json = `${JSON.stringify(all, null, 2)}\n`;
  const js = `// ETI-CHAR-2.2.0（124名）：ETI-CHAR-2.1.0 の118名（座標・順序は同じ）＋スネージナヤの6名（末尾）。\n`
    + `// 生成元：scripts/build-characters-v22.mjs（docs/eti_mirror_v22/new_characters_v22.json）。手で編集しない。\n`
    + `// js/characters118_v2_1.js（ETI-CHAR-2.1.0）と並んで読み込む。版の選択は js/eti_v2_mirror_resolver.js。\n`
    + `const ETI_V2_CHARACTERS_2_2_0 = ${JSON.stringify(all, null, 2)};\n`
    + `if (typeof module !== "undefined" && module.exports) module.exports = ETI_V2_CHARACTERS_2_2_0;\n`;
  return { json, js, all };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { json, js } = buildV22();
  const targets = [['docs/eti_mirror_v22/ETI_CHAR_2_2_0.json', json], ['js/characters124_v2_2.js', js]];
  if (process.argv.includes('--check')) {
    const bad = targets.filter(([f, t]) => !fs.existsSync(path.join(ROOT, f)) || fs.readFileSync(path.join(ROOT, f), 'utf8') !== t);
    if (bad.length) { console.error('DIFF', bad.map((b) => b[0]).join(', ')); process.exit(1); }
    console.log('ok');
  } else for (const [f, t] of targets) { fs.writeFileSync(path.join(ROOT, f), t); console.log('wrote', f); }
}

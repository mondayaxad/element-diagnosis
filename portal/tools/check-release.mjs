#!/usr/bin/env node
// 公開前の検査：本番に出す site/ に、サンプル・下書きの記事が混ざっていないかを調べる。
//   node tools/check-release.mjs [site のフォルダ] [記事のフォルダ]   → 問題があれば一覧を出して終了コード 1
// node build.mjs --mode=production は、生成のあとに自動でこの検査を行う。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function checkRelease(siteDir, archiveDir) {
  const problems = [];
  const status = {};
  for (const f of fs.existsSync(archiveDir) ? fs.readdirSync(archiveDir).filter((x) => x.endsWith('.md')) : []) {
    const m = fs.readFileSync(path.join(archiveDir, f), 'utf8').match(/^status:\s*"([a-z]+)"/m);
    status[f.replace(/\.md$/, '')] = m ? m[1] : '(不明)';
  }
  const notApproved = Object.keys(status).filter((s) => status[s] !== 'approved');
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const files = walk(siteDir);
  for (const f of files) {
    const rel = path.relative(siteDir, f);
    if (rel.startsWith('_ogp')) { problems.push(`${rel}：OGP の型紙（試作だけのもの）`); continue; }
    if (!/\.(html|xml|json)$/.test(f)) continue;
    const t = fs.readFileSync(f, 'utf8');
    const mk = t.match(/data-article-status="(sample|draft)"|"status":"(sample|draft)"/);
    if (mk) problems.push(`${rel}：${mk[1] || mk[2]} の記事が載っている`);
    for (const s of notApproved) if (t.includes(`/archive/${s}/`)) { problems.push(`${rel}：承認されていない記事 ${s}（${status[s]}）へのリンク`); break; }
  }
  for (const s of notApproved) if (fs.existsSync(path.join(siteDir, 'archive', s))) problems.push(`archive/${s}/：承認されていない記事（${status[s]}）のページ`);
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const siteDir = path.resolve(process.argv[2] || path.join(root, 'site'));
  const archiveDir = path.resolve(process.argv[3] || path.join(root, 'content/archive'));
  const p = checkRelease(siteDir, archiveDir);
  if (p.length) { console.error(`本番に出せないもの ${p.length}件：\n- ` + p.slice(0, 30).join('\n- ') + (p.length > 30 ? `\n…ほか ${p.length - 30}件` : '')); process.exit(1); }
  console.log('公開前の検査：サンプル・下書きの混入なし');
}

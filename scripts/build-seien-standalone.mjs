#!/usr/bin/env node
// 星縁（仮）デモを、サーバーなしで開ける1枚の HTML にまとめる（共有・確認用。配信しない）。
// 使い方：node scripts/build-seien-standalone.mjs <出力先.html>
// - CSS・JS・demo.json・profiles.json・画像（data URI）を埋め込む。
// - 実ログイン（Supabase）は読み込まない。デモのログインだけが使える。
// - 公開 URL は、このファイル内の公開ページ（#/p/<slug>）を指す。カードの作成画面（/traveler）は含めない。
// - ImageMagick（convert）があればカード画像を縮めて軽くする。
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
import { createRequire } from 'node:module';
const SeienCore = createRequire(import.meta.url)('../js/seien-core.js');
const out = process.argv[2];
if (!out) { console.error('usage: node scripts/build-seien-standalone.mjs <out.html>'); process.exit(1); }

const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', png: 'image/png' };
let hasConvert = true;
try { execFileSync('convert', ['-version'], { stdio: 'ignore' }); } catch { hasConvert = false; }
const tmp = mkdtempSync(join(tmpdir(), 'seien-sa-'));

function dataUri(webPath, maxWidth) {
  const file = join(ROOT, webPath.replace(/^\//, '').replace(/\?.*$/, ''));
  if (!existsSync(file)) throw new Error('画像がありません: ' + webPath);
  const ext = file.split('.').pop().toLowerCase();
  let buf = readFileSync(file);
  if (maxWidth && hasConvert && ext === 'jpg') {
    const small = join(tmp, 'x-' + Math.random().toString(36).slice(2) + '.jpg');
    execFileSync('convert', [file, '-resize', maxWidth + 'x>', '-quality', '80', '-strip', small]);
    buf = readFileSync(small);
  }
  return 'data:' + MIME[ext] + ';base64,' + buf.toString('base64');
}

const demo = JSON.parse(read('assets/seien/demo.json'));
const profiles = JSON.parse(read('assets/seien/profiles.json'));
const eti = JSON.parse(read('assets/seien/eti-demo.json'));
const pair = JSON.parse(read('assets/seien/pair-demo.json'));   // 二人の相性解析用の採点済みの値（架空の旅人。本番はサーバー側だけ）   // ETI情報（架空の旅人の文章だけ。生回答・数値なし）

// 画像はパスをキーにした data URI の表で渡す（画面側は asset(path) で引く）
const assets = {};
const add = (p, w) => { if (!assets[p]) assets[p] = dataUri(p, w); };
JSON.stringify(profiles).replace(/\/assets\/[A-Za-z0-9_\-\/.]+\.(?:jpg|jpeg|webp|png)/g, (p) => { add(p, 720); return p; });
const slugs = ['aster', 'mio', 'shion', ...(profiles.samples || []).map((c) => c.slug)];
for (const s of new Set(slugs)) add('/assets/seien/card-' + s + '.jpg', 1000);
// 診断の記録（見本）が使う記録章だけを入れる
const EK = { '炎': 'pyro', '水': 'hydro', '氷': 'cryo', '雷': 'electro', '風': 'anemo', '岩': 'geo', '草': 'dendro' };
// 証（第1段階）：段階の見本で覚醒前・後の両方を出すため、記録にある元素は両方を入れる（既存の画像をそのまま）
// 第16回：画像の決定は SeienCore.emblemPath と同じ。元素診断は3段階（complete を含む）、邪眼診断は2段階。無い画像はここで止める
const STAGES = ['diagnosed', 'analyzed', 'complete'];
for (const list of Object.values(profiles.records || {})) for (const r of list) for (const t of STAGES) add(SeienCore.emblemPath(r.kind, r.element, t));
for (const t of STAGES) add(SeienCore.emblemPath('element', '氷', t));
for (const b of ['burst', 'combo', 'reaction', 'balance', 'support', 'oshi', 'skill', 'abyss', 'roman', 'steady']) add('/assets/seien/battle/' + b + '.png');   // 戦闘スタイルの紋章
for (const k of ['pyro', 'hydro', 'anemo', 'electro', 'dendro', 'cryo', 'geo']) add('/assets/seien/shop/theme/' + k + '.webp', 720);   // 第45回：カードテーマの装着見本
for (const f of ['complete-cover', 'complete-portrait', 'complete-three', 'complete-mirror', 'insight-cover', 'insight-factors']) add('/assets/seien/shop/' + f + '.webp');   // ショップの商品見本
for (const e of ['pyro', 'hydro', 'anemo', 'electro', 'dendro', 'cryo', 'geo']) add('/assets/traveler/marks/' + e + '-' + e + '.webp');   // 相性解析の紋章
for (const w of ['sword', 'claymore', 'polearm', 'bow', 'catalyst']) { add('/assets/seien/pieces/' + w + '.webp'); add('/assets/seien/pieces/lead-' + w + '.webp'); }   // 編成の白銀の駒   // 証の説明（#/proofinfo）の見本
const app = read('js/seien-app.js');
const safe = (s) => s.replace(/<\/script/gi, '<\\/script');
const html = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>星縁（デモ・単体版）</title>
<meta name="theme-color" content="#0b141c">
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;600&family=Noto+Serif+JP:wght@400;500;600;700&family=Cormorant+Garamond:wght@500;600&family=IM+Fell+English:ital@0;1&display=swap" rel="stylesheet">
<style>
${read('assets/seien/seien.css')}
</style>
</head>
<body>
<!-- 単体版：サーバーなしで開ける確認用。状態はこのブラウザの中だけに残る。実ログイン・実決済なし -->
<main id="app" data-start=""><div class="closed">読み込み中…</div></main>
<script>window.__SEIEN_DEMO__=${safe(JSON.stringify(demo))};window.__SEIEN_PROFILES__=${safe(JSON.stringify(profiles))};window.__SEIEN_ETI__=${safe(JSON.stringify(eti))};window.__SEIEN_PAIR__=${safe(JSON.stringify(pair))};window.__SEIEN_STANDALONE__=true;window.__SEIEN_ASSETS__=${safe(JSON.stringify(assets))};</script>
<script>
${safe(read('js/traveler-data.js'))}
</script>
<script>
${safe(read('js/seien-type-report.js'))}
${safe(read('js/sc-type-voice.js'))}
${safe(read('js/sc-elements.js'))}
</script>
<script>
${safe(read('js/seien-characters.js'))}
${safe(read('js/seien-char-traits.js'))}
</script>
<script>
${safe(read('js/seien-pair.js'))}
</script>
<script>
${safe(read('js/seien-pair-report.js'))}
</script>
<script>
${safe(read('js/seien-core.js'))}
</script>
<script>
${safe(app)}
</script>
</body>
</html>
`;
writeFileSync(out, html);
console.log(out, (html.length / 1024 / 1024).toFixed(2) + ' MB', hasConvert ? '(カード画像を縮小)' : '(縮小なし)');

#!/usr/bin/env node
// 星縁（仮）デモを、サーバーなしで開ける1枚の HTML にまとめる（共有・確認用。配信しない）。
// 使い方：node scripts/build-seien-standalone.mjs <出力先.html>
// - CSS・JS・demo.json・profiles.json・画像（data URI）を埋め込む。
// - 実ログイン（Supabase）は読み込まない。デモのログインだけが使える。
// - 公開 URL は、このファイル内の公開ページ（#/p/<slug>）を指す。
// - ImageMagick（convert）があればカード画像を縮めて軽くする。
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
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

// profiles.json の中の画像パス（ギャラリーなど）を data URI に置き換える
const profText = JSON.stringify(profiles).replace(/\/assets\/[A-Za-z0-9_\-\/.]+\.(?:jpg|jpeg|webp|png)/g, (p) => dataUri(p, 720));

const assets = {};
for (const k of ['anemo', 'geo', 'electro', 'dendro', 'hydro', 'pyro', 'cryo']) assets['icon-' + k] = dataUri('/assets/traveler/icons/' + k + '.webp');
const slugs = ['aster', 'mio', 'shion', ...(profiles.samples || []).map((c) => c.slug)];
for (const s of new Set(slugs)) assets['card-' + s] = dataUri('/assets/seien/card-' + s + '.jpg', 900);

let app = read('js/seien-app.js');
const rep = (from, to) => { if (!app.includes(from)) throw new Error('置き換え先が見つかりません: ' + from.slice(0, 60)); app = app.split(from).join(to); };
rep(`/assets/traveler/icons/' + esc(keyOf(p)) + '.webp`, `' + window.__SEIEN_ASSETS__['icon-' + keyOf(p)] + '`);
rep(`function cardSrc(p) { return '/assets/seien/card-' + p.slug + '.jpg?v=' + p.publicVersion; }`, `function cardSrc(p) { return window.__SEIEN_ASSETS__['card-' + p.slug] || ''; }`);
rep(`function publicUrl(p) { return location.origin + '/t/' + p.slug; }`, `function publicUrl(p) { return location.href.split('#')[0] + '#/p/' + p.slug; }`);
rep(`esc(location.host) + '/t/' + esc(m.slug)`, `'#/p/' + esc(m.slug)`);
rep(`Promise.all([fetch('/assets/seien/demo.json').then(function (r) { return r.json(); }), fetch('/assets/seien/profiles.json').then(function (r) { return r.json(); })])`, `Promise.resolve([window.__SEIEN_DEMO__, window.__SEIEN_PROFILES__])`);

const safe = (s) => s.replace(/<\/script/gi, '<\\/script');
const html = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>星縁（デモ・単体版）</title>
<meta name="theme-color" content="#0b141c">
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;600&family=Cormorant+Garamond:wght@500&display=swap" rel="stylesheet">
<style>
${read('assets/seien/seien.css')}
</style>
</head>
<body>
<!-- 単体版：サーバーなしで開ける確認用。状態はこのブラウザの中だけに残る。実ログイン・実決済なし -->
<main id="app" data-start=""><div class="closed">読み込み中…</div></main>
<script>window.__SEIEN_DEMO__=${safe(JSON.stringify(demo))};window.__SEIEN_PROFILES__=${safe(profText)};window.__SEIEN_ASSETS__=${safe(JSON.stringify(assets))};</script>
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

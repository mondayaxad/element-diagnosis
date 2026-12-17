#!/usr/bin/env node
// 元素診断（ElementDiagnosis）総合ポータル（暫定試作）の静的生成。依存パッケージなし（Node 18 以上）。
//   node build.mjs                      → site/ を作り直す（試作：承認済み＋サンプル記事。記事の検証に失敗したら終了コード 1）
//   node build.mjs --mode=production    → 承認済み（status: approved）の記事だけで生成し、サンプル・下書きの混入を検査する
//   node build.mjs --archive=<dir> --out=<dir>  → 記事の置き場所・出力先を変える（テストの 0/1/12/100/500 件の検証で使う）
// 入力：data/site.json・data/types.json・content/archive/*.md（先頭に key: JSON値 の前置き）
// 出力：site/ 以下の HTML・assets・archive/index（検索用データを埋め込み）・sitemap.prototype.xml・robots.txt
// 全ページ noindex。外部の計測タグ・本番 API は入れない。本番への導線は通常のリンク（↗）だけ。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const ARG = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : '1']; }));
const MODE = ARG.mode || process.env.BUILD_MODE || 'prototype';
if (!['prototype', 'production'].includes(MODE)) { console.error(`--mode は prototype か production（指定：${MODE}）`); process.exit(1); }
const OUT = path.resolve(ARG.out || path.join(ROOT, 'site'));
const ARCHIVE_DIR = path.resolve(ARG.archive || path.join(ROOT, 'content/archive'));
const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/site.json'), 'utf8'));
const T = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/types.json'), 'utf8'));
const PROD = site.production;
// 統合（--target=integrated）：元素診断のサイトの dist に合流させる形。TOP は /portal/、資産は /assets/portal/、
//   既存のページ（診断・タイプ解説・マイページ・規約など）へは同じドメインの相対パスで移動する（テスト環境の中で完結させる）
const INTEG = (ARG.target || process.env.PORTAL_TARGET || 'prototype') === 'integrated';
if (ARG.target && !['prototype', 'integrated'].includes(ARG.target)) { console.error(`--target は prototype か integrated（指定：${ARG.target}）`); process.exit(1); }
// スターコネクトの旗（STARCONNECT_ENABLED）。--starconnect=on|off が優先。公開状況・作成ボタン・相性解析の表示が切り替わる
const SC_ON = ARG.starconnect ? ARG.starconnect === 'on' : process.env.STARCONNECT_ENABLED === 'true';
// 公開の切り替え（統合のときだけ。scripts/portal-release.json を build-public が渡す）：検索に出す・計測を入れる
const INDEXABLE = INTEG && ARG.index === 'on';
const ANALYTICS = INTEG && ARG.analytics === 'on';
const HOME = INTEG ? '/portal/' : '/';
const ASSETS = INTEG ? '/assets/portal' : '/assets';
const MYPAGE = INTEG ? '/mypage' : '/mypage/';
const SC_INTRO = '/starconnect/';
const SC_CREATE = '/seien#/card';
// 既存のページへのリンク：統合では本番ドメインを外して同じドメインの相対パスに
const L = (u) => (INTEG && typeof u === 'string' && u.startsWith(PROD) ? u.slice(PROD.length) || '/' : u);
const ASSET_DIR = INTEG ? 'assets/portal' : 'assets';
// 本番に載せる場合の URL 案（案 A：既存の / はそのまま、総合トップは /portal/）。試作では canonical・OGP の設計例として出すだけ
const PROPOSED = { home: '/portal/', diagnosis: '/diagnosis/', archive: '/archive/', tools: '/tools/', service: '/service/', about: '/about/', contact: '/contact/', mypage: '/mypage', seien: '/starconnect/' };
const BUILD_DATE = '2026-12-07';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const yen = (n) => '¥' + Number(n).toLocaleString('ja-JP');
const dot = (d) => d.replace(/-/g, '.');
const ext = (href, label, cls = '') => (INTEG ? `<a${cls ? ` class="${cls}"` : ''} href="${esc(L(href))}">${label}</a>` : `<a class="${cls} ext" href="${esc(href)}" rel="noopener">${label}<span class="visually-hidden">（本番サイト）</span></a>`);
const PRODNOTE = (t) => (INTEG ? '' : t);
const catJa = Object.fromEntries(site.archiveCategories.map((c) => [c.key, c.ja]));
const typeBy = Object.fromEntries(T.types.map((t) => [t.code, t]));

// ---------- 記事の読み込みと検証 ----------
const REQUIRED = ['slug', 'title', 'description', 'category', 'tags', 'publishedAt', 'updatedAt', 'author', 'status', 'relatedTypeCodes', 'relatedArticles', 'sources', 'ogImage'];
const errors = [];
// 公開の段階：draft（下書き・どこにも出さない）→ sample（試作の構成確認用・本番に出さない）→ approved（運営者が承認・本番に出せる）
const STATUSES = ['draft', 'sample', 'approved'];
const RANK = { draft: 0, sample: 1, approved: 2 };
const visible = (st) => (MODE === 'production' ? st === 'approved' : st === 'sample' || st === 'approved');
// Markdown のリンク先として許すもの：https?:// ・ サイト内の /（// と /\ は除く）・ # ・ mailto:
const SAFE_URL = /^(?:https?:\/\/[^\s]+|\/(?![\/\\])[^\s]*|#[^\s]*|mailto:[^\s]+)$/i;
const all = (fs.existsSync(ARCHIVE_DIR) ? fs.readdirSync(ARCHIVE_DIR) : []).filter((f) => f.endsWith('.md')).sort().map((f) => {
  const raw = fs.readFileSync(path.join(ARCHIVE_DIR, f), 'utf8');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) { errors.push(`${f}: 前置き（---）がない`); return null; }
  const meta = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i < 1) continue;
    try { meta[line.slice(0, i).trim()] = JSON.parse(line.slice(i + 1).trim()); } catch { errors.push(`${f}: ${line.slice(0, i)} の値が JSON として読めない`); }
  }
  for (const k of REQUIRED) if (!(k in meta)) errors.push(`${f}: ${k} がない`);
  if (meta.slug && meta.slug + '.md' !== f) errors.push(`${f}: slug とファイル名が違う`);
  if (meta.slug && !/^[a-z0-9-]{3,64}$/.test(meta.slug)) errors.push(`${f}: slug は英小文字・数字・ハイフン`);
  if (!catJa[meta.category]) errors.push(`${f}: category ${meta.category} は未定義`);
  if (!STATUSES.includes(meta.status)) errors.push(`${f}: status は draft・sample・approved のどれか（published は廃止：サンプルは sample、承認済みは approved）`);
  if (meta.status === 'approved' && !/^\d{4}-\d{2}-\d{2}$/.test(meta.approvedAt || '')) errors.push(`${f}: approved には承認日 approvedAt（YYYY-MM-DD）が必要`);
  for (const mm of m[2].matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)) if (!SAFE_URL.test(mm[2])) errors.push(`${f}: 使えないリンク先「${mm[2]}」（https://・/・#・mailto: だけ）`);
  for (const so of meta.sources || []) if (so.url && !/^https:\/\/[^\s"<>]+$/.test(so.url)) errors.push(`${f}: sources の url は https:// で始まる URL だけ（${so.url}）`);
  for (const k of ['publishedAt', 'updatedAt']) if (!/^\d{4}-\d{2}-\d{2}$/.test(meta[k] || '')) errors.push(`${f}: ${k} は YYYY-MM-DD`);
  if (meta.updatedAt < meta.publishedAt) errors.push(`${f}: updatedAt が publishedAt より前`);
  for (const c of meta.relatedTypeCodes || []) if (!typeBy[c]) errors.push(`${f}: relatedTypeCodes ${c} は35タイプにない`);
  return { ...meta, body: m[2] };
}).filter(Boolean);
const bySlug = Object.fromEntries(all.map((a) => [a.slug, a]));
for (const a of all) for (const r of a.relatedArticles || []) {
  if (!bySlug[r]) errors.push(`${a.slug}: relatedArticles ${r} が存在しない`);
  else if (RANK[bySlug[r].status] < RANK[a.status]) errors.push(`${a.slug}（${a.status}）から、より公開の段階が低い ${r}（${bySlug[r].status}）へ関連付けている`);
}
if (errors.length) { console.error('記事の検証に失敗：\n- ' + errors.join('\n- ')); process.exit(1); }
// published＝このビルドで出す記事（試作：sample＋approved、本番：approved だけ）。drafts＝出さない記事
const published = all.filter((a) => visible(a.status)).sort((x, y) => (y.updatedAt + y.slug).localeCompare(x.updatedAt + x.slug));
const drafts = all.filter((a) => !visible(a.status));
const hasSample = published.some((a) => a.status === 'sample');
const sampleBadge = (a) => (a.status === 'sample' ? '<span class="badge badge-sample">SAMPLE</span>' : '');
// <script> の中に置く JSON：</script> や <!-- で抜けられないよう、< > & と行区切り文字を \uXXXX にする
const jsonScript = (o) => JSON.stringify(o).replace(/[<>&\u2028\u2029]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

// ---------- Markdown（このサイトで使う範囲だけ） ----------
function inline(s) {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => { const raw = u.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>'); return SAFE_URL.test(raw) ? `<a href="${u}"${/^https?:/i.test(raw) ? ' rel="noopener"' : ''}>${t}</a>` : t; });
}
function markdown(src) {
  const lines = src.split('\n'); const out = []; const toc = []; let i = 0; let h = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    let m;
    if ((m = l.match(/^(#{2,3})\s+(.*)$/))) {
      const lvl = m[1].length; const id = `s${++h}`;
      if (lvl === 2) toc.push({ id, text: m[2] });
      const n = lvl === 2 ? ` data-n="CHAPTER ${String(toc.length).padStart(2, '0')}"` : '';
      out.push(`<h${lvl} id="${id}"${n}>${inline(m[2])}</h${lvl}>`); i++; continue;
    }
    if (/^>\s?/.test(l)) { const b = []; while (i < lines.length && /^>\s?/.test(lines[i])) b.push(lines[i++].replace(/^>\s?/, '')); out.push(`<blockquote><p>${inline(b.join(' '))}</p></blockquote>`); continue; }
    if (/^- /.test(l)) { const b = []; while (i < lines.length && /^- /.test(lines[i])) b.push(`<li>${inline(lines[i++].slice(2))}</li>`); out.push(`<ul>${b.join('')}</ul>`); continue; }
    if (/^\d+\.\s/.test(l)) { const b = []; while (i < lines.length && /^\d+\.\s/.test(lines[i])) b.push(`<li>${inline(lines[i++].replace(/^\d+\.\s/, ''))}</li>`); out.push(`<ol>${b.join('')}</ol>`); continue; }
    const b = []; while (i < lines.length && lines[i].trim() && !/^(#{2,3}\s|>|- |\d+\.\s)/.test(lines[i])) b.push(lines[i++]);
    out.push(`<p>${inline(b.join(''))}</p>`);
  }
  return { html: out.join('\n'), toc };
}

// ---------- 装飾（すべてこのサイトで描いた線画。読み上げない） ----------
function rng(seed) { let s = 0; for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) % 233280; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }
function starChart(seed = 'hero', size = 600) {
  const rnd = rng(seed); const c = size / 2; const stars = [];
  for (let k = 0; k < 60; k++) { const r = 30 + rnd() * (c - 40); const a = rnd() * Math.PI * 2; stars.push([c + r * Math.cos(a), c + r * Math.sin(a), 0.5 + rnd() * 1.5]); }
  const pick = [3, 9, 14, 22, 27, 31, 38, 44];
  const path = pick.map((p, j) => `${j ? 'L' : 'M'}${stars[p][0].toFixed(1)} ${stars[p][1].toFixed(1)}`).join(' ');
  const ticks = Array.from({ length: 72 }, (_, i) => { const a = (i * 5 * Math.PI) / 180; const r1 = c - 12; const r2 = c - (i % 6 ? 18 : 28); return `<line x1="${(c + r1 * Math.cos(a)).toFixed(1)}" y1="${(c + r1 * Math.sin(a)).toFixed(1)}" x2="${(c + r2 * Math.cos(a)).toFixed(1)}" y2="${(c + r2 * Math.sin(a)).toFixed(1)}"/>`; }).join('');
  return `<svg class="hero-chart" viewBox="0 0 ${size} ${size}" aria-hidden="true" focusable="false">
    <g fill="none" stroke="#d6be8c" stroke-width="0.7">
      <g class="orbit" stroke-opacity="0.35">${ticks}<circle cx="${c}" cy="${c}" r="${c - 12}"/></g>
      ${[0.78, 0.56, 0.34].map((f) => `<circle cx="${c}" cy="${c}" r="${((c - 12) * f).toFixed(1)}" stroke-opacity="0.22"/>`).join('')}
      <ellipse cx="${c}" cy="${c}" rx="${c - 40}" ry="${(c - 40) * 0.36}" stroke-opacity="0.18" transform="rotate(-24 ${c} ${c})"/>
      <line x1="${c}" y1="14" x2="${c}" y2="${size - 14}" stroke-opacity="0.12"/><line x1="14" y1="${c}" x2="${size - 14}" y2="${c}" stroke-opacity="0.12"/>
      <path class="cline" d="${path}" stroke-opacity="0.75" stroke-width="0.9"/>
    </g>
    <g fill="#ece7db">${stars.map(([x, y, r], k) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(pick.includes(k) ? r + 0.8 : r).toFixed(2)}"${k % 6 === 0 ? ' class="twinkle"' : ''} fill-opacity="${pick.includes(k) ? 0.95 : 0.45}"/>`).join('')}</g>
  </svg>`;
}
const G = {
  element: () => { const pts = Array.from({ length: 7 }, (_, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / 7; return [32 + 22 * Math.cos(a), 32 + 22 * Math.sin(a)]; }); const star = [0, 3, 6, 2, 5, 1, 4, 0].map((i, j) => `${j ? 'L' : 'M'}${pts[i][0].toFixed(2)} ${pts[i][1].toFixed(2)}`).join(' '); return `<circle cx="32" cy="32" r="27"/><path d="${star}"/>${pts.map(([x, y]) => `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="1.6" fill="currentColor"/>`).join('')}`; },
  eye: () => '<path d="M6 32c8-11 17-16 26-16s18 5 26 16c-8 11-17 16-26 16S14 43 6 32z"/><circle cx="32" cy="32" r="9"/><path d="M32 23v18M23 32h18" stroke-opacity=".6"/><circle cx="32" cy="32" r="2.4" fill="currentColor"/><path d="M32 6v6M32 52v6M14 14l4 4M46 46l4 4M50 14l-4 4M18 46l-4 4" stroke-opacity=".5"/>',
  card: () => '<rect x="10" y="16" width="44" height="32" rx="3"/><circle cx="23" cy="30" r="6"/><path d="M34 26h14M34 31h10M16 41h32"/><path d="M48 10l1.5 3 3 1.5-3 1.5L48 19l-1.5-3-3-1.5 3-1.5z" fill="currentColor"/>',
  notebook: () => '<rect x="16" y="10" width="32" height="44" rx="2"/><path d="M22 10v44M28 22h14M28 28h14M28 34h9"/><path d="M40 42l1.6 3.4 3.4 1.6-3.4 1.6L40 52l-1.6-3.4-3.4-1.6 3.4-1.6z" fill="currentColor"/>',
  star: () => '<circle cx="32" cy="32" r="24" stroke-dasharray="2 4"/><path d="M32 14l3.6 14.4L50 32l-14.4 3.6L32 50l-3.6-14.4L14 32l14.4-3.6z"/>',
  book: () => '<path d="M10 16h18a6 6 0 0 1 6 6v28a5 5 0 0 0-5-5H10zM54 16H38a6 6 0 0 0-6 6v28a5 5 0 0 1 5-5h17z"/><path d="M16 24h10M16 29h8M40 24h8M40 29h10" stroke-opacity=".6"/>',
  user: () => '<circle cx="32" cy="24" r="9"/><path d="M14 52c2-10 9-15 18-15s16 5 18 15"/>',
  mail: () => '<rect x="8" y="15" width="48" height="34" rx="3"/><path d="M10 18l22 17 22-17"/>',
};
// 紋章（v2.7）：外周の輪と目盛り＋分類ごとの図形。すべてこのサイトで描いた幾何学の線画（読み上げない）
const EMBLEM = {
  diag: '<circle cx="32" cy="32" r="13"/><path d="M32 17l15 15-15 15-15-15z"/><circle cx="32" cy="32" r="2.2" fill="currentColor"/><circle cx="32" cy="12" r="1.3" fill="currentColor"/><circle cx="52" cy="32" r="1.3" fill="currentColor"/><circle cx="32" cy="52" r="1.3" fill="currentColor"/><circle cx="12" cy="32" r="1.3" fill="currentColor"/>',
  counsel: '<circle cx="26" cy="32" r="10.5"/><circle cx="38" cy="32" r="10.5"/><circle cx="32" cy="32" r="2" fill="currentColor"/><path d="M26 17.5a14.5 14.5 0 0 1 12 0" stroke-opacity=".6"/><path d="M26 46.5a14.5 14.5 0 0 0 12 0" stroke-opacity=".6"/>',
  creator: '<path d="M32 17l14 25H18z"/><circle cx="32" cy="34" r="4.5"/><path d="M32 13V8M23.5 15.5l-3-3M40.5 15.5l3-3" stroke-opacity=".75"/><path d="M14 46h36" stroke-opacity=".5"/>',
  venture: '<path d="M32 16l13.9 8v16L32 48l-13.9-8V24z"/><path d="M32 32V16M32 32l13.9 8M32 32l-13.9 8" stroke-opacity=".6"/><circle cx="32" cy="32" r="3.2"/>' + [[32, 16], [45.9, 24], [45.9, 40], [32, 48], [18.1, 40], [18.1, 24]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.5" fill="currentColor"/>`).join(''),
  people: '<circle cx="32" cy="32" r="16" stroke-dasharray="2 3" stroke-opacity=".6"/><path d="M32 22L22.5 38.5h19z" stroke-opacity=".7"/><circle cx="32" cy="20" r="4"/><circle cx="21" cy="40" r="4"/><circle cx="43" cy="40" r="4"/>',
  partner: '<rect x="22" y="22" width="20" height="20"/><rect x="22" y="22" width="20" height="20" transform="rotate(45 32 32)"/><path d="M26 38l12-12" stroke-opacity=".7"/><circle cx="32" cy="32" r="1.8" fill="currentColor"/>',
  hoshien: '<path d="M21 39a16 16 0 0 1 22-14" stroke-dasharray="2 3"/><path d="M21 33l1.6 4.4L27 39l-4.4 1.6L21 45l-1.6-4.4L15 39l4.4-1.6z"/><path d="M43 19l1.6 4.4L49 25l-4.4 1.6L43 31l-1.6-4.4L37 25l4.4-1.6z"/><circle cx="32" cy="45" r="1.4" fill="currentColor"/>',
  archive: '<path d="M18 46h28" stroke-opacity=".6"/><rect x="20" y="20" width="5" height="26"/><rect x="27" y="17" width="5" height="29"/><rect x="34" y="22" width="5" height="24"/><path d="M41 23.5l4.6-1.2 6 22.4-4.6 1.2z"/>',
};
const emblem = (kind, size = 72, cls = 'emblem') => `<svg class="${cls}" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round"><g class="em-ring"><circle cx="32" cy="32" r="29.5" stroke-opacity=".32"/>${Array.from({ length: 24 }, (_, i) => { const a = (i * 15 * Math.PI) / 180; const r2 = i % 6 ? 28 : 26.5; return `<line x1="${(32 + 29.5 * Math.cos(a)).toFixed(2)}" y1="${(32 + 29.5 * Math.sin(a)).toFixed(2)}" x2="${(32 + r2 * Math.cos(a)).toFixed(2)}" y2="${(32 + r2 * Math.sin(a)).toFixed(2)}" stroke-opacity=".45"/>`; }).join('')}</g><g class="em-motif">${EMBLEM[kind] || EMBLEM.diag}</g></svg>`;
// 元素の輪（TOP の 35タイプ）：7元素を七芒星の頂点に置き、それぞれ診断ページの絞り込みへ
function elementRing() {
  const R = 41; const pts = T.elements.map((e, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / 7; return [50 + R * Math.cos(a), 50 + R * Math.sin(a)]; });
  const star = [0, 3, 6, 2, 5, 1, 4, 0].map((i, j) => `${j ? 'L' : 'M'}${pts[i][0].toFixed(2)} ${pts[i][1].toFixed(2)}`).join(' ');
  return `<div class="el-ring reveal">
    <svg class="el-lines" viewBox="0 0 100 100" aria-hidden="true" focusable="false" fill="none" stroke="#d6be8c" stroke-width=".25"><circle cx="50" cy="50" r="${R}" stroke-opacity=".3"/><circle cx="50" cy="50" r="${R - 9}" stroke-opacity=".14" stroke-dasharray=".6 1.6"/><path d="${star}" stroke-opacity=".38"/></svg>
    <p class="el-center" aria-hidden="true"><span class="n">35</span><span class="l">TYPES</span></p>
    <ul class="el-nodes">${T.elements.map((e, i) => `<li style="left:${pts[i][0].toFixed(2)}%;top:${pts[i][1].toFixed(2)}%"><a href="/diagnosis/?el=${e.code}#types" style="--c:${e.color}"><span class="orb" aria-hidden="true"></span><span class="nm">${e.name}</span><span class="visually-hidden">元素のタイプ（5つ）を見る</span></a></li>`).join('')}</ul>
  </div>`;
}
const glyph = (kind, size = 72, cls = '') => `<svg class="${cls}" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round" style="color:#d6be8c">${(G[kind] || G.star)()}</svg>`;
// 記事の扉絵（カテゴリーの図形＋星座。記事ごとに配置が変わる）
const CAT_MOTIF = { ELEMENT: 'element', DELUSION: 'eye', PSYCHOLOGY: 'star', CHARACTER: 'book', SELF: 'user' };
function storyArt(a) {
  const rnd = rng(a.slug); const W = 640, H = 360; const stars = Array.from({ length: 40 }, () => [rnd() * W, rnd() * H, 0.4 + rnd() * 1.3]);
  const k = [2, 7, 11, 17, 23].map((i) => stars[i]);
  const line = k.map(([x, y], j) => `${j ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <defs><radialGradient id="g-${a.slug}" cx="${(30 + rnd() * 40).toFixed(0)}%" cy="40%" r="70%"><stop offset="0" stop-color="#23305a" stop-opacity=".75"/><stop offset="1" stop-color="#07070f"/></radialGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#g-${a.slug})"/>
    <g fill="#ece7db">${stars.map(([x, y, r]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill-opacity=".5"/>`).join('')}</g>
    <g fill="none" stroke="#d6be8c" stroke-width=".8"><path d="${line}" stroke-opacity=".55"/><circle cx="${W / 2}" cy="${H / 2}" r="120" stroke-opacity=".14"/><circle cx="${W / 2}" cy="${H / 2}" r="150" stroke-opacity=".08" stroke-dasharray="2 6"/></g>
    <g transform="translate(${W / 2 - 72} ${H / 2 - 72}) scale(2.25)" fill="none" stroke="#d6be8c" stroke-width=".7" stroke-linejoin="round" stroke-linecap="round" style="color:#d6be8c" opacity=".9">${G[CAT_MOTIF[a.category]]()}</g>
    <text x="24" y="${H - 22}" fill="#d6be8c" fill-opacity=".8" font-family="IBM Plex Mono, monospace" font-size="12" letter-spacing="3">${a.category} · ${a.slug.toUpperCase().slice(0, 18)}</text>
  </svg>`;
}

// ---------- 共通の枠 ----------
const SHOW_TOOLS = !!(site.flags && site.flags.tools);
const NAV = site.nav.filter((n) => n.key !== 'tools' || SHOW_TOOLS).map((n) => (n.href === '/' ? { ...n, href: HOME } : n));
function head({ title, description, canonicalPath, type = 'website', jsonld = [], ogImage, noindex = true }) {
  const canonical = PROD + canonicalPath;
  const img = ogImage || `${PROD}/assets/ogp/ogp-top-20261009.jpg`;
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="${noindex ? 'noindex, nofollow' : 'index, follow'}">
${ANALYTICS ? '<script src="/js/ga.js"></script>\n' : ''}<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<!-- 本番に載せる場合の canonical 案（案 A）。試作は noindex のため検索には出ない -->
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="元素診断">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(img)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#07070f">
<link rel="preload" href="${ASSETS}/fonts/fonts.css" as="style">
<link rel="stylesheet" href="${ASSETS}/style.css">
<script>document.documentElement.classList.add('js')</script>
${jsonld.map((j) => `<script type="application/ld+json">${jsonScript(j)}</script>`).join('\n')}
</head>`;
}
const BRAND_GLYPH = `<svg class="brand-glyph" viewBox="0 0 32 32" aria-hidden="true" focusable="false" fill="none" stroke="#d6be8c" stroke-width="1"><circle cx="16" cy="16" r="14.5"/><circle cx="16" cy="16" r="9" stroke-opacity=".5"/><path d="M16 1.5v29M1.5 16h29" stroke-opacity=".35"/><path d="M16 6l2.2 7.8L26 16l-7.8 2.2L16 26l-2.2-7.8L6 16l7.8-2.2z" fill="#d6be8c" fill-opacity=".9" stroke="none"/></svg>`;
const MENU_BARS = '<span class="bar" aria-hidden="true"></span><span class="bar" aria-hidden="true"></span>';
function header(active, transparent) {
  const items = NAV.map((n) => `<li><a href="${n.href}"${n.key === active ? ' aria-current="page"' : ''}>${n.label}</a></li>`).join('');
  const mitems = [...NAV, { key: 'contact', label: 'CONTACT', ja: 'お問い合わせ', href: '/contact/' }, { key: 'mypage', label: 'MY PAGE', ja: 'マイページ', href: MYPAGE }].map((n, i) => `<li><a href="${n.href}"${n.key === active ? ' aria-current="page"' : ''}><span class="n">${String(i + 1).padStart(2, '0')}</span><span class="en">${n.label.charAt(0) + n.label.slice(1).toLowerCase()}</span><span class="ja">${n.ja}</span></a></li>`).join('');
  return `<a class="skip" href="#main">本文へ移動</a>
${INDEXABLE ? '' : `<div class="proto-bar" role="note">`}${INDEXABLE ? '' : INTEG ? '総合ポータル（テスト公開・検索には出しません）｜価格・名称以外の文言は確認中です。診断・購入・ログインは既存のページで行います。' : '暫定試作（ローカル限定・非公開）｜価格・名称以外の文言と記事はサンプルです。購入・登録・ログインはできません。'}${INDEXABLE ? '' : '</div>'}
<header class="site-header"${transparent ? ' data-transparent' : ''}>
  <div class="wrap">
    <a class="brand" href="${HOME}" aria-label="元素診断（ElementDiagnosis）ホーム">${BRAND_GLYPH}<span class="brand-text"><span class="brand-mark">元素診断</span><span class="brand-sub">ELEMENT DIAGNOSIS</span></span></a>
    <nav class="gnav" aria-label="メインメニュー"><ul>${items}</ul></nav>
    <a class="btn-contact" href="/contact/"${active === 'contact' ? ' aria-current="page"' : ''}><svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round">${G.mail()}</svg><span class="lbl">CONTACT</span><span class="visually-hidden">（お問い合わせ）</span></a>
    <a class="btn-mypage" href="${MYPAGE}"${active === 'mypage' ? ' aria-current="page"' : ''}><svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="4">${G.user()}</svg>MY PAGE</a>
    <button class="menu-btn" type="button" data-menu-open aria-expanded="false" aria-controls="mnav">${MENU_BARS}<span class="visually-hidden">メニューを開く</span></button>
  </div>
</header>
<div class="mnav" id="mnav" hidden role="dialog" aria-modal="true" aria-label="メニュー">
  <div class="mnav-head"><span class="brand">${BRAND_GLYPH}<span class="brand-mark">元素診断</span></span><button class="menu-btn" type="button" data-menu-close>${MENU_BARS}<span class="visually-hidden">メニューを閉じる</span></button></div>
  <nav aria-label="メニュー（スマホ）"><ul>${mitems}</ul></nav>
  <div class="mnav-extra">
    <a class="btn btn-primary" href="${L(site.diagnoses[0].url)}">元素診断をはじめる<span class="arr" aria-hidden="true"></span></a>
    <a class="btn btn-ghost" href="${L(site.diagnoses[1].url)}">邪眼診断をはじめる<span class="arr" aria-hidden="true"></span></a>
  </div>
</div>`;
}
function crumbs(list) {
  if (!list) return '';
  return `<nav class="crumbs wrap" aria-label="パンくずリスト"><ol>${list.map((c, i) => `<li>${i === list.length - 1 ? `<span aria-current="page">${esc(c.label)}</span>` : `<a href="${c.href}">${esc(c.label)}</a>`}</li>`).join('')}</ol></nav>`;
}
function crumbLd(list) {
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: list.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.label, item: PROD + (c.proposed || c.href) })) };
}
function footer() {
  return `<footer class="site-footer">
  <div class="wrap">
    <div class="f-cta">
      <div><span class="eyebrow">BEGIN</span><h2 style="margin-top:var(--s4)">アナタの光と影を、<br>知るところから。</h2></div>
      <div class="btn-row">${ext(site.diagnoses[0].url, '元素診断をはじめる', 'btn btn-primary')}${ext(site.diagnoses[1].url, '邪眼診断をはじめる', 'btn btn-ghost')}</div>
    </div>
    <div class="f-grid">
      <div><p style="font-family:var(--serif);color:var(--text);font-size:1.0625rem;margin-bottom:var(--s3)">${esc(site.brand.copy)}</p><p>${esc(site.brand.mission)}</p>
        <p style="font-size:var(--t-micro);color:var(--text-3)">原神のファンによる非公式の診断・考察サイトです。公式とは関係ありません。診断は医療診断ではありません。</p></div>
      <div><h2>Site</h2><ul>${NAV.map((n) => `<li><a href="${n.href}">${n.ja}</a></li>`).join('')}<li><a href="${SC_INTRO}">星縁スターコネクト</a></li><li><a href="/contact/">お問い合わせ</a></li><li><a href="${MYPAGE}">マイページ</a></li></ul></div>
      <div><h2>Diagnosis</h2><ul>${site.diagnoses.map((d) => `<li>${ext(d.url, d.name)}</li>`).join('')}<li><a href="/diagnosis/#types">35タイプ一覧</a></li></ul></div>
      <div><h2>Info</h2><ul>${site.legal.map((l) => `<li>${ext(l.href, l.label)}</li>`).join('')}${site.sns.map((s) => `<li>${ext(s.url, `${s.name}（${s.handle}）`)}</li>`).join('')}</ul></div>
    </div>
    <p class="f-word" aria-hidden="true">Element Diagnosis</p>
    <div class="f-bottom"><span>© 元素診断（ElementDiagnosis）· 運営 MONDAY AXAD</span><span>${INTEG ? 'PORTAL' : 'PROTOTYPE'} ${BUILD_DATE}${INDEXABLE ? '' : ' · NOINDEX'}</span></div>
  </div>
</footer>
<script src="${ASSETS}/app.js" defer></script>
</body>
</html>`;
}
function page({ file, active, title, description, canonicalPath, crumbList, body, jsonld = [], type, ogImage, transparent }) {
  const ld = crumbList ? [...jsonld, crumbLd(crumbList)] : jsonld;
  // 検索に出すのは統合＋index のときだけ。お問い合わせ（受付の準備中）は出さない
  const noindex = !INDEXABLE || file.startsWith('contact/');
  const html = `${head({ title, description, canonicalPath, jsonld: ld, type, ogImage, noindex })}
<body>
${header(active, transparent)}
${crumbs(crumbList)}
<main id="main">
${body}
</main>
${footer()}`;
  const f = path.join(OUT, file);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, html);
  return { file, title, canonicalPath };
}
const status = (s) => {
  const cls = { '販売中': 'ok', '公開中': 'ok', '準備中': 'wait', '受付準備中': 'wait', '開発中': 'dev', '試作': 'dev', '構想': 'idea' }[s] || 'idea';
  return `<span class="badge badge-${cls}">${esc(s)}</span>`;
};
const eyebrow = (n, label) => `<span class="eyebrow"><span class="num">${n}</span>${label}</span>`;
const secHead = (n, label, title, lead = '', id) => `<div class="sec-head reveal">${eyebrow(n, label)}<div><h2 class="sec-title" id="${id}">${title}</h2>${lead ? `<p class="sec-lead" style="margin-top:var(--s4)">${lead}</p>` : ''}</div></div>`;
const ARR = '<span class="arr" aria-hidden="true"></span>';
// 日本語の名前は「・」の後でだけ折り返す（語の途中で切れないように）
const wbr = (t) => esc(t).replace(/・/g, '・<wbr>');
const serviceCats = () => [{ key: 'diagnosis', title: site.reportsCategory.title, en: site.reportsCategory.en, emblem: site.reportsCategory.emblem, href: '/service/#reports', label: `レポート ${PRODUCTS.length}件` }, ...site.serviceGroups.map((g) => ({ key: g.key, title: g.title, en: g.en, emblem: g.emblem, href: `/service/#g-${g.key}`, label: `サービス ${site.offers.filter((o) => o.group === g.key).length}件` }))];
function articleRow(a, headingLevel = 3) {
  return `<li class="a-item" data-article-status="${a.status}"><a class="a-link" href="/archive/${a.slug}/">
    <span class="a-meta"><span class="a-cat">${a.category}</span><time datetime="${a.updatedAt}">${dot(a.updatedAt)}</time>${sampleBadge(a)}</span>
    <span><span class="a-title" role="heading" aria-level="${headingLevel}">${esc(a.title)}</span><span class="a-desc" style="display:block">${esc(a.description)}</span></span><span class="a-go" aria-hidden="true"></span></a></li>`;
}
function story(a, lead = false) {
  const H = lead ? 'h2' : 'h3';
  return `<a class="story${lead ? ' lead' : ''} reveal" href="/archive/${a.slug}/" data-article-status="${a.status}">
    <span class="art">${storyArt(a)}</span>
    <span class="a-meta"><span class="a-cat">${a.category}</span><span>${esc(catJa[a.category])}</span><time datetime="${a.updatedAt}">${dot(a.updatedAt)}</time>${sampleBadge(a)}</span>
    <${H}>${esc(a.title)}</${H}><p>${esc(a.description)}</p></a>`;
}
function typeGrid(id) {
  return `<div class="type-filter" data-type-filter="${id}" role="group" aria-label="元素で絞り込む">
      <button type="button" class="chip" data-el="all" aria-pressed="true">すべて</button>
      ${T.elements.map((e) => `<button type="button" class="chip" data-el="${e.code}" aria-pressed="false"><span class="dot" style="--c:${e.color}" aria-hidden="true"></span>${e.name}</button>`).join('')}
    </div>
    <p class="visually-hidden" aria-live="polite" data-type-status></p>
    <div class="type-grid" id="${id}">
      ${T.types.map((t) => `<a class="type-cell" data-type-el="${t.element}" style="--c:${t.color}" href="${L(t.url)}" rel="noopener"><span class="meta"><span class="dot" aria-hidden="true"></span>${t.elementName} × ${t.weaponName}</span><span class="tname">${t.name}</span><span class="code">${t.code.toUpperCase()}${PRODNOTE('<span class="visually-hidden">（本番のタイプ解説ページ）</span>')}</span></a>`).join('')}
    </div>`;
}
function typeMatrix() {
  return `<div class="type-matrix" role="table" aria-label="35タイプ（行：元素、列：武器種）">
    <div class="h" role="columnheader"><span class="visually-hidden">元素</span></div>${T.weapons.map((w) => `<div class="h" role="columnheader">${w.name}</div>`).join('')}
    ${T.elements.map((e) => `<div class="h" role="rowheader"><span class="dot" style="--c:${e.color}" aria-hidden="true"></span>${e.name}</div>${T.weapons.map((w) => { const t = typeBy[e.code + w.code]; return `<div role="cell"><a href="${L(t.url)}" rel="noopener" aria-label="${t.elementName}×${t.weaponName}「${t.name}」（${INTEG ? '' : '本番の'}タイプ解説）">${t.name}</a></div>`; }).join('')}`).join('')}
  </div>`;
}

// ---------- 出力 ----------
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, ASSET_DIR), { recursive: true });
for (const f of fs.readdirSync(path.join(ROOT, 'src/assets'))) {
  const src = path.join(ROOT, 'src/assets', f), dst = path.join(OUT, ASSET_DIR, f);
  // CSS の中の /assets/ も統合の置き場所に合わせる
  if (INTEG && f.endsWith('.css')) fs.writeFileSync(dst, fs.readFileSync(src, 'utf8').replace(/(["'(])\/assets\//g, `$1${ASSETS}/`)); else fs.copyFileSync(src, dst);
}
fs.cpSync(path.join(ROOT, 'src/fonts'), path.join(OUT, ASSET_DIR, 'fonts'), { recursive: true });
const pages = [];
const [ETI, DTI] = site.diagnoses;
// 星縁スターコネクト：旗が on の時は「公開中」の文言・段階と、追加の項目（X・付き合い方・ハート/スター・相性解析）を使う
const SE0 = site.seien;
const SE = SC_ON ? { ...SE0, status: SE0.statusOn || SE0.status, lead: SE0.leadOn || SE0.lead,
  items: [...SE0.items.map((it) => ({ ...it, status: it.statusOn || it.status, d: it.dOn || it.d })), ...(SE0.itemsOn || [])],
  phases: SE0.phases.filter((ph) => !ph.hideOn).map((ph) => ({ ...ph, status: ph.statusOn || ph.status, d: ph.dOn || ph.d })) } : SE0;
const PRODUCTS = site.products.filter((p) => !p.starconnect || SC_ON);
const SEIEN_IMG = `${ASSETS}/seien/card-sample.jpg`;
const seienImg = (extra = '') => fs.existsSync(path.join(ROOT, 'src/seien/card-sample.jpg')) ? `<img src="${SEIEN_IMG}" width="1600" height="900" alt="${esc(SE.alt)}" loading="lazy" decoding="async">` : `<div class="seien-missing">見本の画像を準備中です${esc(extra)}</div>`;
if (fs.existsSync(path.join(ROOT, 'src/seien'))) fs.cpSync(path.join(ROOT, 'src/seien'), path.join(OUT, ASSET_DIR, 'seien'), { recursive: true });

// HOME
pages.push(page({
  file: INTEG ? 'portal/index.html' : 'index.html', active: 'home', transparent: true,
  title: '元素診断（ElementDiagnosis）｜己を知り、世界を識る。性格の診断・心の影の診断と考察の書庫',
  description: '物語と心理学を通じて、自分と他者への理解を深めるサイト。原神の元素と武器種で性格を映す「元素診断」、心の影を映す「邪眼診断」、考察の書庫、ツール、詳細レポート。',
  canonicalPath: PROPOSED.home,
  jsonld: [{ '@context': 'https://schema.org', '@type': 'WebSite', name: '元素診断', alternateName: 'ElementDiagnosis', publisher: { '@type': 'Organization', name: 'MONDAY AXAD' }, url: PROD + PROPOSED.home, inLanguage: 'ja' }],
  body: `
<section class="hero" aria-labelledby="hero-title">
  ${starChart('monday-axad')}
  <div class="wrap">
    <div class="hero-grid">
      <div>
        <div class="hero-kicker"><span class="eyebrow">Element Diagnosis</span></div>
        <h1 id="hero-title">${site.brand.copy.split('、').map((x, i, arr) => `<span class="l"><span>${esc(x)}${i < arr.length - 1 ? '、' : ''}</span></span>`).join('')}</h1>
        <p class="mission">${esc(site.brand.mission)}<span class="m-more"><br>診断を入口に、考察と記録を少しずつ積み重ねていく書庫です。</span></p>
      </div>
      <p class="hero-vertical" aria-hidden="true">光を<b>元素</b>に、影を<b>邪眼</b>に映す。</p>
    </div>
    <div class="dcards">
      ${site.diagnoses.map((d, i) => `<a class="dcard" href="${L(d.url)}" rel="noopener" data-diag="${d.key}" data-track="diagnosis_entry">
        ${glyph(i === 0 ? 'element' : 'eye', 40, 'ico')}
        <span class="en" aria-hidden="true">${String(i + 1).padStart(2, '0')} — ${d.en}</span>
        <span class="name">${d.name}${PRODNOTE('<span class="visually-hidden">（本番サイトで開く）</span>')}</span>
        <span class="desc">${esc(d.lead)}</span>
        <span class="foot"><span class="free">${esc(d.free)}</span><span class="cta">無料で診断する <span aria-hidden="true">→</span></span></span>
        ${glyph(i === 0 ? 'element' : 'eye', 150, 'deco')}
      </a>`).join('')}
    </div>
    <p class="hero-sub"><a class="link-arrow" href="/diagnosis/#h-compare" data-track="diagnosis_compare">二つの診断の違い ${ARR}</a><span class="stat"><span class="mono">${site.stats.label} ${site.stats.value}</span><span class="snote">${esc(site.stats.note)}</span></span></p>
  </div>
</section>

<section class="sec sec-seien" id="seien" aria-labelledby="h-seien"><div class="wrap seien-v">
  <div class="seien-head reveal">${eyebrow('I', 'Star Connect')}${status(SE.status)}<h2 class="sec-title" id="h-seien">${SE.title.split('。').filter(Boolean).map((x) => `<span class="l">${esc(x)}。</span>`).join('')}</h2></div>
  <figure class="seien-fig">${seienImg('（開発中・架空のプロフィール）')}<figcaption>開発中の見本。架空のプロフィールです。</figcaption></figure>
  <div class="seien-body reveal"><p>${esc(SE.lead)}</p>
    <a class="btn btn-primary" href="${SC_INTRO}" data-track="starconnect_intro">${esc(SE.cta)} <span aria-hidden="true">→</span></a></div>
</div></section>

<section class="sec" aria-labelledby="h-types"><div class="wrap types-v">
  <div class="types-copy reveal">${eyebrow('II', '35 Types')}<h2 class="sec-title" id="h-types">7元素 × 5武器種、<em>35</em>のタイプ</h2>
    <p class="types-weapons" aria-label="武器種">${T.weapons.map((w) => `<span>${w.name}</span>`).join('')}</p>
    <a class="link-arrow" href="/diagnosis/#types">35タイプを見る ${ARR}</a></div>
  ${elementRing()}
  <details class="types-all reveal"><summary>35タイプの名前を一覧で見る</summary><div class="table-scroll">${typeMatrix()}</div></details>
</div></section>

<div class="interlude" aria-hidden="true"><span></span>${emblem('diag', 40, 'emblem em-small')}<span></span></div>

<section class="sec" aria-labelledby="h-archive"><div class="wrap">
  <div class="sec-head-c reveal">${eyebrow('III', 'Archive')}<h2 class="sec-title" id="h-archive">最新の考察${hasSample ? ' <span class="badge badge-sample">SAMPLE</span>' : ''}</h2></div>
  ${published.length ? `<div class="feature-row">${published.slice(0, 3).map((a) => story(a)).join('')}</div>` : '<p class="empty-note">記事を準備しています。</p>'}
  <p class="sec-more"><a class="link-arrow" href="/archive/">書庫をすべて見る ${ARR}</a></p>
</div></section>

<section class="sec" aria-labelledby="h-service"><div class="wrap">
  <div class="sec-head-c reveal">${eyebrow('IV', 'Services')}<h2 class="sec-title" id="h-service">サービス</h2></div>
  <ul class="svc-tiles reveal">${serviceCats().map((c) => `<li><a class="svc-tile" href="${c.href}" data-svc="${c.key}">${emblem(c.emblem, 96)}<span class="st-name">${wbr(c.title)}</span><span class="st-en" aria-hidden="true">${c.en}</span><span class="st-go" aria-hidden="true"></span></a></li>`).join('')}</ul>
  <p class="sec-more"><a class="link-arrow" href="/service/">サービスの一覧へ ${ARR}</a></p>
</div></section>

<section class="sec" aria-labelledby="h-about"><div class="wrap author-v reveal">
  <svg class="monogram" viewBox="0 0 64 64" aria-hidden="true" focusable="false" fill="none" stroke="#d6be8c" stroke-width=".9"><circle cx="32" cy="32" r="29.5" stroke-opacity=".35"/><circle cx="32" cy="32" r="24" stroke-opacity=".2" stroke-dasharray="1 3"/><path d="M20 42V22l12 14 12-14v20" stroke-linejoin="round"/></svg>
  <div>${eyebrow('V', 'Author')}<h2 class="sec-title" id="h-about">物語の人物は、<br>なぜそう動くのか。</h2>
    <p class="author-line">物語と心理学を重ねて、マンデーが診断と考察を作っています。</p>
    <a class="link-arrow" href="/about/">マンデーについて ${ARR}</a></div>
</div></section>

<section class="sec" aria-labelledby="h-news"><div class="wrap news-v">
  <div class="reveal">${eyebrow('VI', 'News')}<h2 class="sec-title" id="h-news">お知らせ <span class="badge badge-check">要確認</span></h2></div>
  <ul class="news-list reveal">${site.news.slice(0, 3).map((n) => `<li><time datetime="${n.date}">${dot(n.date)}</time><span>${esc(n.text)}</span></li>`).join('')}</ul>
</div></section>

<section class="sec" aria-labelledby="h-sns"><div class="wrap contact-band reveal">
  <div>${eyebrow('VII', 'Contact')}<h2 class="sec-title" id="h-sns" style="margin-top:var(--s4)">ご相談・ご依頼は、<br>お気軽に。</h2></div>
  <div><p class="sec-lead">ご相談・ご依頼は、フォームから。</p>
    <div class="btn-row" style="margin-top:var(--s5)"><a class="btn btn-primary" href="/contact/">お問い合わせ ${ARR}</a>${site.sns.map((s) => ext(s.url, `${s.name}｜${s.handle}`, 'btn btn-ghost')).join('')}</div></div>
</div></section>`,
}));

// DIAGNOSIS
const faq = [
  ['無料でどこまで読めますか', '診断の結果ページ（元素診断ならタイプと要点、邪眼診断なら邪眼元素・異相・近いファトゥスなど）は無料です。さらに詳しい解析は有料のレポートです。'],
  ['医療診断ですか', 'いいえ。自己理解のための読み物です。病気や障害の有無を判断するものではありません。'],
  ['結果を保存できますか', `できます。マイページにログインすると、元素診断・邪眼診断の結果を保存できます${INTEG ? '' : '（本番の既存機能）'}。`],
  ['どちらから受けるのがよいですか', '性格や関わり方を知りたいなら元素診断、心が揺れたときの反応や欲求を知りたいなら邪眼診断から。両方受けると、強みと影を並べて読めます。'],
];
pages.push(page({
  file: 'diagnosis/index.html', active: 'diagnosis',
  title: '診断｜元素診断と邪眼診断の違い・35タイプ｜元素診断',
  description: '性格・行動様式・価値観を映す元素診断（100問）と、欲求・葛藤・反応傾向を映す邪眼診断（50問）の違い、無料で読める範囲、詳細レポート、35タイプ一覧。',
  canonicalPath: PROPOSED.diagnosis,
  crumbList: [{ label: 'HOME', href: HOME, proposed: PROPOSED.home }, { label: '診断', href: '/diagnosis/', proposed: PROPOSED.diagnosis }],
  jsonld: [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }],
  body: `
<div class="wrap page-head">${eyebrow('§', 'Diagnosis')}<h1>二つの診断</h1><span class="en-title">Light &amp; Shadow</span>
  <p>光の側から自分を映す「元素診断」と、影の側から映す「邪眼診断」。どちらも無料で、結果まで読めます。</p>
  <div class="diag-entries" style="margin-top:var(--s6)">
    ${site.diagnoses.map((d, i) => `<a class="diag-entry" href="${L(d.url)}" rel="noopener"><span class="en">${d.en}</span><span class="name">${d.name}${PRODNOTE('<span class="visually-hidden">（本番サイトで開く）</span>')}</span><span class="qnum">${d.questions}<small>QUESTIONS · FREE</small></span><span class="lens">${d.lens}</span><span class="cta">${d.name}をはじめる ${ARR}</span>${glyph(i === 0 ? 'element' : 'eye', 140, 'glyph')}</a>`).join('')}
  </div>
</div>

<section class="sec" aria-labelledby="h-compare"><div class="wrap">
  ${secHead('01', 'Compare', '違いを並べる', '', 'h-compare')}
  <div class="table-scroll reveal"><table class="compare">
    <caption>所要時間は目安（要確認）。参考にした理論は、どちらも研究用の検査そのものではありません。</caption>
    <thead><tr><th scope="col"><span class="visually-hidden">項目</span></th><th scope="col"><small>ELEMENT</small>元素診断</th><th scope="col"><small>DELUSION</small>邪眼診断</th></tr></thead>
    <tbody>
      <tr><th scope="row">映すもの</th><td>${ETI.lens}</td><td>${DTI.lens}</td></tr>
      <tr><th scope="row">設問</th><td>${ETI.questions}問</td><td>${DTI.questions}問</td></tr>
      <tr><th scope="row">時間</th><td>${ETI.minutes}</td><td>${DTI.minutes}</td></tr>
      <tr><th scope="row">わかること</th><td>${ETI.result}</td><td>${DTI.result}</td></tr>
      <tr><th scope="row">参考</th><td>${ETI.basis}</td><td>${DTI.basis}</td></tr>
      <tr><th scope="row">無料</th><td>結果ページ（タイプ・要点・近いキャラクター）</td><td>結果ページ（邪眼元素・異相・近いファトゥス）</td></tr>
      <tr><th scope="row">詳しく</th><td>解析レポート ${yen(1000)}／完全解析 ${yen(3000)}／タイプ別レポート ${yen(1000)}</td><td>邪眼解析レポート ${yen(1000)}／完全解析「DIPPER」${yen(3000)}</td></tr>
    </tbody>
  </table></div>
  <p style="margin-top:var(--s5)"><a class="link-arrow" href="/service/">レポートの違いを見る ${ARR}</a></p>
</div></section>

<section class="sec" id="types" aria-labelledby="h-types"><div class="wrap">
  ${secHead('02', '35 Types', '元素診断の<em>35</em>タイプ', `元素で絞り込めます。タイプを選ぶと、${INTEG ? '' : '本番の'}タイプ解説ページ（/type/…）が開きます。`, 'h-types')}
  ${typeGrid('types-grid')}
</div></section>

<section class="sec" aria-labelledby="h-theory"><div class="wrap">
  ${secHead('03', 'Theory', '理論と読み方', '', 'h-theory')}
  <div class="rows reveal">
    ${['big-five-basics', 'values-schwartz', 'dti-twelve-traits', 'not-medical'].filter((s) => bySlug[s] && visible(bySlug[s].status)).map((s) => { const a = bySlug[s]; return `<div class="row" data-article-status="${a.status}"><span class="k">${a.category}</span><div><h3><a href="/archive/${a.slug}/" style="color:var(--text);text-decoration:none">${esc(a.title)}</a></h3><p>${esc(a.description)}</p></div>${sampleBadge(a)}</div>`; }).join('') || '<p class="empty-note">記事を準備しています。</p>'}
    <div class="row"><span class="k">DELUSION</span><div><h3>${ext(PROD + '/jagan/about', '邪眼診断の理論のページ')}</h3><p>${INTEG ? '既存のページ' : '本番の既存ページ'}（基にした理論・邪眼とは・異相とは）。</p></div></div>
  </div>
</div></section>

<section class="sec" aria-labelledby="h-faq"><div class="wrap">
  ${secHead('04', 'FAQ', 'よくある質問', '', 'h-faq')}
  <div class="faq reveal">${faq.map(([q, a]) => `<details><summary>${esc(q)}<span class="pm" aria-hidden="true"></span></summary><p>${esc(a)}</p></details>`).join('')}</div>
</div></section>

<section class="sec" aria-labelledby="h-my"><div class="wrap">
  ${secHead('05', 'My Page', '結果を残す', '結果の保存と、購入したレポートの閲覧は、既存のマイページで行います。', 'h-my')}
  <a class="btn btn-ghost" href="${MYPAGE}">${INTEG ? 'マイページを開く' : 'マイページについて'} ${ARR}</a>
</div></section>`,
}));

// ARCHIVE 一覧
const PER_LIST = 12; // 一覧（JS）の1ページの件数。app.js の PER と合わせる
const catSlug = (k) => k.toLowerCase();
const catCount = Object.fromEntries(site.archiveCategories.map((c) => [c.key, published.filter((a) => a.category === c.key).length]));
const catHref = (k) => (catCount[k] ? `/archive/category/${catSlug(k)}/` : `/archive/?cat=${k}`);
const featured = [...(site.archiveFeatured || []).map((x) => published.find((a) => a.slug === x)).filter(Boolean), ...published].filter((a, i, arr) => arr.indexOf(a) === i).slice(0, 3);
const archiveData = { per: PER_LIST, categories: site.archiveCategories.map((c) => ({ key: c.key, ja: c.ja })), articles: published.map((a) => ({ slug: a.slug, url: `/archive/${a.slug}/`, title: a.title, description: a.description, category: a.category, tags: a.tags, updatedAt: a.updatedAt, status: a.status })) };
const shelves = () => `<ul class="shelves">${site.archiveCategories.map((c) => `<li><a class="shelf" href="${catHref(c.key)}"><span class="sh-en">${c.key}</span><span class="sh-ja">${esc(c.ja)}</span><span class="sh-n">${catCount[c.key]}<small>件</small></span><span class="sh-d">${esc(c.desc || '')}</span></a></li>`).join('')}</ul>`;
pages.push(page({
  file: 'archive/index.html', active: 'archive',
  title: '書庫（ARCHIVE）｜キャラクター・元素・心理学・邪眼・自己理解の考察｜元素診断',
  description: '原神のキャラクター考察、元素と武器種、性格心理学の基礎、邪眼と心の影、自己理解の方法をまとめた書庫。カテゴリーと言葉で探せます。',
  canonicalPath: PROPOSED.archive,
  crumbList: [{ label: 'HOME', href: HOME, proposed: PROPOSED.home }, { label: '書庫', href: '/archive/', proposed: PROPOSED.archive }],
  body: `
<div class="wrap page-head page-head-compact">${eyebrow('§', 'Archive')}<h1>書庫</h1><span class="en-title">The Library of Light &amp; Shadow</span>
  <p>物語と心理学の考察を、五つの棚に分けて収めています。言葉と棚で探せます。</p>
  ${hasSample ? `<p class="note"><strong>この書庫の記事は構成確認用のサンプルです（${published.filter((a) => a.status === 'sample').length}件）。</strong>本番公開用の解説ではありません。本番のビルド（--mode=production）では、承認済みの記事だけが出ます。下書き（${all.filter((a) => a.status === 'draft').length}件）はどちらにも出ません。</p>` : ''}
</div>
<section class="wrap" data-archive aria-labelledby="h-list">
  <h2 class="visually-hidden" id="h-search">記事を探す</h2>
  <div class="archive-tools">
    <form class="search" role="search" data-archive-search aria-labelledby="h-search">
      <label class="visually-hidden" for="archive-q">書庫の中を検索</label>
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>
      <input id="archive-q" type="search" name="q" placeholder="言葉で探す（例：Big Five、異相）" autocomplete="off">
      <button class="btn btn-ghost" type="submit">検索</button>
    </form>
    <div class="cat-chips" role="group" aria-label="カテゴリーで絞り込む">
      <button type="button" class="chip" data-cat="" aria-pressed="true">すべて<span class="n">${published.length}件</span></button>
      ${site.archiveCategories.map((c) => `<button type="button" class="chip" data-cat="${c.key}" aria-pressed="false">${c.ja}<span class="n">${catCount[c.key]}件</span><span class="visually-hidden">（${c.key}）</span></button>`).join('')}
    </div>
  </div>
  ${featured.length ? `<div class="featured" data-featured aria-labelledby="h-feature">
    <h2 class="list-h" id="h-feature"><span class="eyebrow"><span class="num">PICK</span>Featured</span>注目の記事</h2>
    <div class="feature-row">${featured.map((a) => story(a)).join('')}</div>
  </div>` : ''}
  <div class="list-head"><h2 class="list-h" id="h-list"><span class="eyebrow"><span class="num">NEW</span>Latest</span><span data-list-title>新着の記事</span></h2><p class="result-count" aria-live="polite" data-archive-count>${published.length}件</p></div>
  ${published.length ? `<ul class="articles" data-archive-list>${published.slice(0, PER_LIST).map((a) => articleRow(a)).join('')}</ul>
  <nav class="pager" data-archive-pager aria-label="ページ送り"></nav>` : `<p class="empty-state" data-archive-empty>まだ公開している記事はありません。診断を受けて、記事の公開をお待ちください。</p>`}
  <script type="application/json" id="archive-data">${jsonScript(archiveData)}</script>
</section>
<section class="sec sec-tight" aria-labelledby="h-shelves"><div class="wrap">
  <h2 class="list-h" id="h-shelves"><span class="eyebrow"><span class="num">SHELF</span>Categories</span>棚から探す</h2>
  ${shelves()}
</div></section>`,
}));

// ARCHIVE 棚ごとのページ（カテゴリー別。SEO の受け皿。記事のある棚だけ作る。24件ずつ /page/2/ …）
const PER_CAT = 24;
const catPages = [];
for (const c of site.archiveCategories) {
  const list = published.filter((a) => a.category === c.key);
  if (!list.length) continue;
  const n = Math.ceil(list.length / PER_CAT);
  for (let pi = 1; pi <= n; pi++) {
    const base = `/archive/category/${catSlug(c.key)}/`;
    const url = pi === 1 ? base : `${base}page/${pi}/`;
    catPages.push(url);
    const chunk = list.slice((pi - 1) * PER_CAT, pi * PER_CAT);
    const pg = n > 1 ? `<nav class="pager" aria-label="ページ送り">${Array.from({ length: n }, (_, k) => k + 1).map((k) => k === pi ? `<span class="chip" aria-current="page">${k}</span>` : `<a class="chip" href="${k === 1 ? base : `${base}page/${k}/`}">${k}<span class="visually-hidden">ページ目</span></a>`).join('')}</nav>` : '';
    pages.push(page({
      file: url.slice(1) + 'index.html', active: 'archive',
      title: `${c.ja}${pi > 1 ? `（${pi}ページ目）` : ''}｜書庫｜元素診断`,
      description: `${c.desc || c.ja}の記事一覧（${list.length}件）。元素診断の書庫。`,
      canonicalPath: url,
      crumbList: [{ label: 'HOME', href: HOME, proposed: PROPOSED.home }, { label: '書庫', href: '/archive/', proposed: PROPOSED.archive }, { label: c.ja, href: base, proposed: base }],
      jsonld: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: `${c.ja}｜書庫`, description: c.desc || '', url: PROD + url, inLanguage: 'ja', mainEntity: { '@type': 'ItemList', numberOfItems: list.length, itemListElement: chunk.map((a, k) => ({ '@type': 'ListItem', position: (pi - 1) * PER_CAT + k + 1, url: PROD + `/archive/${a.slug}/`, name: a.title })) } }],
      body: `
<div class="wrap page-head page-head-compact">${eyebrow(c.key, 'Shelf')}<h1>${esc(c.ja)}</h1><span class="en-title">${c.key.charAt(0) + c.key.slice(1).toLowerCase()}</span>
  <p>${esc(c.desc || '')}</p>
  <p class="result-count">${list.length}件${n > 1 ? `｜${pi} / ${n}ページ` : ''}</p>
</div>
<section class="wrap" aria-labelledby="h-cat-list"><h2 class="visually-hidden" id="h-cat-list">${esc(c.ja)}の記事</h2>
  <ul class="articles">${chunk.map((a) => articleRow(a)).join('')}</ul>
  ${pg}
</section>
<section class="sec sec-tight" aria-labelledby="h-shelves"><div class="wrap">
  <h2 class="list-h" id="h-shelves"><span class="eyebrow"><span class="num">SHELF</span>Categories</span>ほかの棚</h2>
  ${shelves()}
  <p style="margin-top:var(--s5)"><a class="link-arrow" href="/archive/">書庫のトップへ ${ARR}</a></p>
</div></section>`,
    }));
  }
}

// 記事ごとの OGP 画像：src/ogp/<slug>.jpg があれば使う（tools/ogp.mjs で生成）。なければ ogImage、それもなければ共通の画像
const ogpOf = (a) => { if (a.ogImage) return a.ogImage; const f = path.join(ROOT, 'src/ogp', `${a.slug}.jpg`); if (!fs.existsSync(f)) return undefined; fs.mkdirSync(path.join(OUT, ASSET_DIR, 'ogp/archive'), { recursive: true }); fs.copyFileSync(f, path.join(OUT, ASSET_DIR, 'ogp/archive', `${a.slug}.jpg`)); return `${PROD}${ASSETS}/ogp/archive/${a.slug}.jpg`; };
// 試作だけ：OGP 画像の型紙（1200×630。tools/ogp.mjs が撮影する。ページ一覧・サイトマップには入れない）
if (MODE === 'prototype') for (const a of published) {
  fs.mkdirSync(path.join(OUT, '_ogp'), { recursive: true });
  fs.writeFileSync(path.join(OUT, '_ogp', `${a.slug}.html`), `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="robots" content="noindex"><link rel="stylesheet" href="/assets/fonts/fonts.css"><style>
html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:#07070f;color:#ece7db}
.art{position:absolute;inset:0}.art svg{width:100%;height:100%}
.veil{position:absolute;inset:0;background:linear-gradient(90deg,rgba(7,7,15,.94) 0,rgba(7,7,15,.82) 52%,rgba(7,7,15,.25) 100%)}
.in{position:absolute;left:72px;top:64px;right:340px;bottom:64px;display:flex;flex-direction:column}
.cat{font:500 20px/1 'IBM Plex Mono',monospace;letter-spacing:.2em;color:#d6be8c}
h1{font:800 54px/1.35 'Shippori Mincho B1',serif;letter-spacing:.04em;margin:28px 0 0}
.brand{margin-top:auto;font:600 28px/1 'Shippori Mincho B1',serif;letter-spacing:.16em}.brand small{display:block;margin-top:12px;font:500 14px/1 'IBM Plex Mono',monospace;letter-spacing:.3em;color:#d6be8c}
.frame{position:absolute;inset:24px;border:1px solid rgba(214,190,140,.35);border-radius:6px}
</style></head><body><div class="art">${storyArt(a)}</div><div class="veil"></div><div class="frame"></div><div class="in"><span class="cat">${a.category} · ${esc(catJa[a.category])}</span><h1>${esc(a.title)}</h1><p class="brand">元素診断<small>ELEMENT DIAGNOSIS · ARCHIVE</small></p></div></body></html>`);
}

// ARCHIVE 詳細
for (const a of published) {
  const { html, toc } = markdown(a.body);
  const rel = a.relatedArticles.map((s) => bySlug[s]).filter((x) => x && visible(x.status));
  const types = a.relatedTypeCodes.map((c) => typeBy[c]);
  const isDelusion = a.category === 'DELUSION';
  const words = a.body.replace(/[#>*\-\s\d.]/g, '').length;
  const mins = Math.max(1, Math.round(words / 500));
  pages.push(page({
    file: `archive/${a.slug}/index.html`, active: 'archive', type: 'article',
    title: `${a.title}｜書庫｜元素診断`, description: a.description,
    canonicalPath: `/archive/${a.slug}/`, ogImage: ogpOf(a),
    crumbList: [{ label: 'HOME', href: HOME, proposed: PROPOSED.home }, { label: '書庫', href: '/archive/', proposed: PROPOSED.archive }, { label: catJa[a.category], href: catHref(a.category), proposed: catHref(a.category) }, { label: a.title, href: `/archive/${a.slug}/` }],
    jsonld: [{ '@context': 'https://schema.org', '@type': 'Article', headline: a.title, description: a.description, datePublished: a.publishedAt, dateModified: a.updatedAt, author: { '@type': 'Person', name: a.author }, publisher: { '@type': 'Organization', name: 'MONDAY AXAD' }, mainEntityOfPage: PROD + `/archive/${a.slug}/`, inLanguage: 'ja' }],
    body: `
<div class="read-progress" aria-hidden="true" data-progress></div>
<div class="wrap">
  <header class="article-head">
    <span class="a-meta" data-article-status="${a.status}"><span class="a-cat">${a.category}</span><a href="${catHref(a.category)}">${esc(catJa[a.category])}</a>${sampleBadge(a)}</span>
    <h1>${esc(a.title)}</h1>
    <p class="lead">${esc(a.description)}</p>
    <div class="byline"><span class="author"><span class="avatar" aria-hidden="true">M</span>文・${esc(a.author)}</span><span>公開 <time datetime="${a.publishedAt}">${dot(a.publishedAt)}</time></span><span>更新 <time datetime="${a.updatedAt}">${dot(a.updatedAt)}</time></span><span>約${mins}分</span><span class="spacer"></span>
      <button class="copy-btn" type="button" data-copy-link><span class="idle"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg></span><span class="done"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><span data-copy-label>リンクをコピー</span></button></div>
    ${a.status === 'sample' ? '<p class="note">この記事は構成確認用のサンプルです。本番公開用の心理学・キャラクター解説ではありません。</p>' : ''}
  </header>
  <div class="article-layout">
    ${toc.length ? `<nav class="toc" aria-labelledby="toc-h"><h2 id="toc-h">Contents</h2><ol>${toc.map((t) => `<li><a href="#${t.id}">${esc(t.text)}</a></li>`).join('')}</ol></nav>` : ''}
    <article class="prose">
      ${html}
      <ul class="tags" aria-label="タグ">${a.tags.map((t) => `<li>#${esc(t)}</li>`).join('')}</ul>
      <section class="sources" aria-labelledby="src-h"><h2 id="src-h">根拠・参考資料</h2>
        ${a.sources.length ? `<ol>${a.sources.map((s) => `<li>${esc(s.label)}${s.url ? ` <a href="${esc(s.url)}" rel="noopener">リンク</a>` : ''}</li>`).join('')}</ol>${a.status === 'sample' ? '<p style="font-size:var(--t-micro);color:var(--text-3)">出典の書き方の例です。内容の確認・監修は公開前に行います。</p>' : ''}` : '<p style="color:var(--text-2);font-size:var(--t-small)">この記事には参考資料がありません（公開時は、根拠となる原作の場面・文献を記載する）。</p>'}
      </section>
      ${types.length ? `<section class="related" aria-labelledby="types-h"><h2 id="types-h">この記事に関係するタイプ</h2><div class="btn-row">${types.map((t) => `<a class="chip" href="${L(t.url)}" rel="noopener"><span class="dot" style="--c:${t.color}" aria-hidden="true"></span>${t.elementName}×${t.weaponName}「${t.name}」${PRODNOTE('<span class="visually-hidden">（本番のタイプ解説ページ）</span>')}</a>`).join('')}</div></section>` : ''}
      <section class="next-step" aria-labelledby="next-h">${glyph(isDelusion ? 'eye' : 'element', 160, 'glyph')}<span class="eyebrow">Next</span><h2 id="next-h" style="margin-top:var(--s3)">${isDelusion ? '自分の邪眼を知る' : '自分のタイプを知る'}</h2>
        <p style="color:var(--text-2);font-size:var(--t-small)">${isDelusion ? '50問の邪眼診断で、あなたの邪眼元素・異相・近いファトゥスがわかります。' : '100問の元素診断で、あなたの元素・武器・国家と35タイプがわかります。'}</p>
        ${ext(isDelusion ? DTI.url : ETI.url, isDelusion ? '邪眼診断をはじめる（無料）' : '元素診断をはじめる（無料）', 'btn btn-primary')}
      </section>
      ${rel.length ? `<section class="related" aria-labelledby="rel-h"><h2 id="rel-h">関連する記事</h2><ul class="articles">${rel.map((r) => articleRow(r)).join('')}</ul></section>` : ''}
    </article>
  </div>
</div>`,
  }));
}

// TOOLS（公開するツールができるまで、ページ・ナビ・サイトマップに出さない。site.json の flags.tools で切り替え）
if (SHOW_TOOLS) pages.push(page({
  file: 'tools/index.html', active: 'tools',
  title: 'ツール｜自己紹介カード・星願手帳｜元素診断',
  description: '診断の結果を使うツールの案内。自己紹介カード（星縁）、星願手帳、今後の拡張。公開中と準備中を分けて表示します。',
  canonicalPath: PROPOSED.tools,
  crumbList: [{ label: 'HOME', href: HOME, proposed: PROPOSED.home }, { label: 'ツール', href: '/tools/', proposed: PROPOSED.tools }],
  body: `
<div class="wrap page-head">${eyebrow('§', 'Tools')}<h1>ツール</h1><span class="en-title">Instruments for the Self</span>
  <p>診断の結果を、日々の表現や記録に使うための道具です。公開中のものだけが使えます。</p>
</div>
<div class="wrap">
  ${site.tools.map((t, i) => `<section class="tool reveal" id="${t.key}" aria-labelledby="tool-${t.key}">
    <span class="tnum" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span>
    <div class="tool-art" aria-hidden="true">${glyph(t.key === 'card' ? 'card' : t.key === 'notebook' ? 'notebook' : 'star', 96)}</div>
    <div><p class="series">${esc(t.series)}</p><h2 id="tool-${t.key}">${esc(t.name)} ${status(t.status)}</h2>
      <p style="color:var(--text-2);margin-top:var(--s4);max-width:var(--max-text)">${esc(t.desc)}</p>
      <div class="btn-row"><span class="btn" aria-disabled="true" role="link">${t.status === '開発中' ? '公開準備中' : '準備中'}</span></div></div>
  </section>`).join('')}
</div>`,
}));

// SERVICE（診断レポート＋相談・依頼）
const offerBlock = (o, i) => `<article class="offer reveal" id="${o.key}" aria-labelledby="o-${o.key}">
    <span class="o-num" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span>
    <div class="o-main"><span class="o-en">${o.en}</span> ${status(site.offerTerms.status)}<h3 id="o-${o.key}">${esc(o.name)}</h3><p>${esc(o.desc)}</p>${o.note ? `<p class="o-note">${esc(o.note)}</p>` : ''}</div>
    <div class="o-side"><dl class="o-spec"><div><dt>対象</dt><dd>${esc(o.for)}</dd></div><div><dt>形式</dt><dd>${esc(o.format)}</dd></div><div><dt>料金</dt><dd>${esc(site.offerTerms.price)}</dd></div><div><dt>提供条件</dt><dd>${esc(site.offerTerms.scope)}</dd></div></dl>${o.evidence ? `<div class="o-ev"><p class="o-ev-h">これまでの実績</p><ul>${o.evidence.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>` : ''}</div>
    <a class="btn btn-ghost o-cta" href="/contact/?type=${o.key}#contact-form">このサービスについて問い合わせる ${ARR}</a>
  </article>`;
let offerNo = 0;
pages.push(page({
  file: 'service/index.html', active: 'service',
  title: 'サービス｜診断・自己理解、個人相談、クリエイター支援、AI・事業開発、組織・人材支援、執筆・パートナーシップ｜元素診断',
  description: '元素診断・邪眼診断の詳細レポート（¥1,000〜¥3,000）、お悩み相談（個人）、配信者向けWebコンサルティング、AIコンサルティング、新規事業・Webサービス開発支援、労務DX支援、組織づくり・人材育成支援、執筆・コラム、コラボ・連携、スポンサー。',
  canonicalPath: PROPOSED.service,
  crumbList: [{ label: 'HOME', href: HOME, proposed: PROPOSED.home }, { label: 'サービス', href: '/service/', proposed: PROPOSED.service }],
  body: `
<div class="wrap page-head">${eyebrow('§', 'Services')}<h1>サービス</h1><span class="en-title">Reports, Counsel &amp; Collaboration</span>
  <p>診断を詳しく読むレポートと、相談・コンサルティング・執筆・連携のご依頼を受け付けています。</p>
  <p class="note">${INTEG ? 'レポートの申し込みと決済は、既存の入口（結果ページ・タイプ解説・マイページ）で行います。価格は決済の設定（サーバー側）が正で、このページは表示だけです。' : '<strong>この試作では購入・申し込みはできません。</strong>レポートの価格・販売状況は 2026-12-07 の本番の設定を読み取ったものです。'}相談・依頼のサービスは<strong>受付準備中</strong>で、提供範囲・料金・受付開始日は未確定です。説明文は運営者の確認前の<span class="badge badge-sample">仮文</span>、実績は運営者の申告に基づきます。</p>
  <nav class="svc-index" aria-label="サービスの一覧">
    ${serviceCats().map((c) => `<a href="${c.href.replace('/service/', '')}">${emblem(c.emblem, 44, 'emblem si-em')}<span class="v">${esc(c.title)}</span><span class="c">${c.label}</span></a>`).join('')}
  </nav>
</div>

<section class="sec" id="reports" aria-labelledby="h-products"><div class="wrap">
  ${secHead('01', 'Diagnosis', esc(site.reportsCategory.title), '診断は無料で、結果まで読めます。レポートは、結果をもう一段深く読みたい人のためのものです。', 'h-products')}
  <div class="table-scroll reveal"><table class="compare">
    <thead><tr><th scope="col"><span class="visually-hidden">項目</span></th><th scope="col"><small>FREE</small>無料の結果</th><th scope="col"><small>REPORT</small>有料のレポート</th></tr></thead>
    <tbody>
      <tr><th scope="row">読めるもの</th><td>タイプ・要点・近いキャラクター（元素診断）／邪眼元素・異相・近いファトゥス（邪眼診断）</td><td>あなたの回答から、特性ごとの強さ・重なり方・場面での表れ方を詳しく解説</td></tr>
      <tr><th scope="row">形</th><td>結果ページ</td><td>ウェブで読むレポート（固有リンク・マイページから再閲覧）</td></tr>
      <tr><th scope="row">価格</th><td>無料</td><td>${yen(1000)}〜${yen(3000)}（税込・買い切り）</td></tr>
    </tbody>
  </table></div>
  <div class="products reveal" style="margin-top:var(--s7)">${PRODUCTS.map((p) => `<article class="product" aria-labelledby="p-${p.id}">
    <div class="p-top"><span class="p-diag">${p.diagnosis === '元素診断' ? 'ELEMENT' : p.starconnect ? 'STAR CONNECT' : 'DELUSION'} · ${esc(p.diagnosis)}</span>${status(p.status)}</div>
    <h3 id="p-${p.id}">${esc(p.name)}</h3>
    <p class="price">${yen(p.price)}<small>税込・買い切り</small></p>
    <p class="where">${p.pages ? esc(p.pages) + '｜' : ''}申し込み：${esc(p.where)}</p>
    <div class="btn-row">${p.sample ? ext(p.sample, 'サンプルを読む', 'btn btn-ghost') : ''}${INTEG && p.entry ? `<a class="btn btn-primary" href="${esc(L(p.entry))}">申し込みの入口へ ${ARR}</a>` : '<span class="btn" role="link" aria-disabled="true">試作では購入できません</span>'}</div>
  </article>`).join('')}</div>
  <h3 class="sub-h">申し込みの流れ</h3>
  <div class="rows">
    ${['診断を受ける（または、マイページに保存した結果を開く）', '結果ページ・マイページのレポートの欄から申し込む', '決済の画面（Stripe）で支払う', 'レポートの固有リンクが開く。マイページに登録すると、いつでも読み返せる'].map((t, i) => `<div class="row"><span class="k">STEP ${String(i + 1).padStart(2, '0')}</span><div><p style="margin:0;color:var(--text)">${t}</p></div></div>`).join('')}
  </div>
  <p class="note" style="margin-top:var(--s5)">レポートの申し込みは、既存の入口（結果ページ・タイプ解説・マイページ）から行います。決済の仕組みを二重に持たないためです。</p>
</div></section>

${site.serviceGroups.map((g, gi) => `<section class="sec" id="g-${g.key}" aria-labelledby="h-g-${g.key}"><div class="wrap">
  <div class="grp-head reveal">${emblem(g.emblem, 88)}${secHead(String(gi + 2).padStart(2, '0'), g.en, esc(g.title), esc(g.lead), `h-g-${g.key}`).replace('<div class="sec-head reveal">', '<div class="sec-head">')}</div>
  <div class="offers">${site.offers.filter((o) => o.group === g.key).map((o) => offerBlock(o, offerNo++)).join('')}</div>
</div></section>`).join('\n')}

<section class="sec" aria-labelledby="h-svc-contact"><div class="wrap contact-band reveal">
  <div>${eyebrow(String(site.serviceGroups.length + 2).padStart(2, '0'), 'Contact')}<h2 class="sec-title" id="h-svc-contact" style="margin-top:var(--s4)">まずは、<br>ご相談ください。</h2></div>
  <div><p class="sec-lead">内容が固まっていなくても大丈夫です。料金・期間は、内容をうかがってからご案内します。</p>
    <div class="btn-row" style="margin-top:var(--s5)"><a class="btn btn-primary" href="/contact/">お問い合わせフォームへ ${ARR}</a></div>
    <p style="margin-top:var(--s4);font-size:var(--t-small)">${ext(PROD + '/tokushoho', '特定商取引法に基づく表記')}　${ext(PROD + '/terms', '利用規約')}</p></div>
</div></section>`,
}));

// ABOUT（メッセージ・理念・強み・活動・方針）
const values = [
  ['決めつけない', 'Not a Verdict', '診断は答えではなく手がかり。タイプで人を裁かず、変わっていく余白を残します。'],
  ['根拠を示す', 'Show the Basis', '参考にした理論と、まだわからないことを分けて書きます。'],
  ['物語に敬意を', 'Respect the Story', '作品とキャラクターへの敬意を持って考察します。非公式であることを明記します。'],
];
const strengths = [
  ['物語 × 心理学', 'キャラクターの読み解きと、性格心理学（Big Five・価値観の理論・PID-5 など）の両方から、診断と考察を設計します。', '診断・考察'],
  ['人と組織の現場を知っている', '人事労務と業務の DX の専門職として、小さな会社から1万名を超える企業まで、働く人と職場の仕組みに長く向き合ってきました。', '人事労務・DX'],
  ['仕組みにする', '紙や口頭に頼っていた業務を整理し、IT で誰でも回せる形に変えてきました。相談ごとも、続けられる形に落とし込みます。', '業務改革'],
  ['作って、届けるまで', 'サービスの構想から、設計・AI を使った開発・公開・改善まで一貫して手がけ、約3か月で延べ30万件の診断完了に。', '新しいサービス'],
];
pages.push(page({
  file: 'about/index.html', active: 'about',
  title: '運営について（ABOUT）｜メッセージ・理念・できること｜元素診断',
  description: '元素診断（ElementDiagnosis）を運営する MONDAY AXAD（マンデー）のメッセージ、理念、できること。物語と心理学、人と組織の仕組みづくりの経験から、診断と相談を届けています。',
  canonicalPath: PROPOSED.about,
  crumbList: [{ label: 'HOME', href: HOME, proposed: PROPOSED.home }, { label: '運営について', href: '/about/', proposed: PROPOSED.about }],
  body: `
<div class="wrap page-head">${eyebrow('§', 'About')}<h1>運営について</h1><span class="en-title">${esc(site.brand.name)} — ${esc(site.brand.kana)}</span>
  <p>${esc(site.brand.copy)}　元素診断は、マンデー（${esc(site.brand.name)}）が運営しています。</p>
  <p class="note">メッセージと理念の文面は、運営者の確認前の<span class="badge badge-sample">仮文</span>です。</p>
</div>

<section class="sec" aria-labelledby="h-msg"><div class="wrap about-grid">
  <div class="reveal">${eyebrow('01', 'Message')}<h2 class="sec-title" id="h-msg" style="margin-top:var(--s4)">マンデーから、<br>アナタへ。</h2></div>
  <div class="letter reveal">
    <p class="first">はじめまして、マンデーです。</p>
    <p>ワタシは、物語の人物がなぜそう動くのかを考えるのが好きでした。その興味が心理学の考え方と出会って、元素診断と邪眼診断になりました。</p>
    <p>アナタが診断で見つけた言葉が、自分を責めるためではなく、自分を少し理解するために使われるといい。そして、隣にいる誰かを理解する手がかりにもなるといい。そう願って作っています。</p>
    <p>本業では、人と組織の仕組みづくりに携わり、たくさんの職場と、そこで働く人に向き合ってきました。仕組みが変わると、人の表情が変わる。その手ごたえも、ワタシの原点です。</p>
    <p>人が自分らしく生き、働き、他者と関われる仕組みを創る。診断も、相談も、ご依頼のお仕事も、ワタシにとっては同じテーマの上にあります。</p>
    <p>ここに並ぶものは、答えではなく手がかりです。一緒に、光と影を読み解いていけたらうれしいです。</p>
    <p class="sign"><span class="avatar" aria-hidden="true">M</span>マンデー<span class="en">${esc(site.brand.name)}</span></p>
  </div>
</div></section>

<section class="sec" aria-labelledby="h-phil"><div class="wrap">
  ${secHead('02', 'Philosophy', '理念', '', 'h-phil')}
  <div class="phil reveal">
    <div class="phil-row"><span class="k">MISSION</span><div><p class="phil-big">${esc(site.brand.mission)}</p><p>使命：診断と考察を通じて、自分と他者を理解する言葉を届ける。</p></div></div>
    <div class="phil-row"><span class="k">VISION</span><div><p class="phil-big">誰もが、自分の光と影を、言葉にできる世界へ。</p><p>目指す姿：強みだけでなく、揺らぎや弱さも、責めずに語り合えること。</p></div></div>
    <div class="phil-row"><span class="k">VALUES</span><div><ol class="values">${values.map(([ja, en, d], i) => `<li><span class="vn" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><div><span class="ven">${en}</span><h3>${ja}</h3><p>${d}</p></div></li>`).join('')}</ol></div></div>
  </div>
</div></section>

<section class="sec" aria-labelledby="h-str"><div class="wrap">
  ${secHead('03', 'Strengths', 'マンデーにできること', '人と組織の課題を、心理学とテクノロジーで、続けられる仕組みに。', 'h-str')}
  <ol class="strengths four reveal">${strengths.map(([t, d, tag], i) => `<li><span class="sn" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><span class="stag">${tag}</span><h3>${t}</h3><p>${esc(d)}</p></li>`).join('')}</ol>
</div></section>

<section class="sec" aria-labelledby="h-act"><div class="wrap about-grid">
  <div class="reveal">${eyebrow('04', 'Works')}<h2 class="sec-title" id="h-act" style="margin-top:var(--s4)">サービスの記録</h2></div>
  <dl class="dl reveal">
    <dt>ELEMENT</dt><dd>元素診断。100問。Big Five・対人スタイル・価値観理論を参考に、35タイプと近いキャラクターを示す（ETI v2）</dd>
    <dt>DELUSION</dt><dd>邪眼診断。50問。パーソナリティ特性の研究（PID-5）を参考に、心の影を読む。2026年11月公開</dd>
    <dt>TYPES</dt><dd>35タイプの解説ページ</dd>
    <dt>REPORTS</dt><dd>解析レポート・完全解析・タイプ別レポート・邪眼解析レポート・邪眼完全解析</dd>
    <dt>RECORD</dt><dd>${site.stats.label} ${site.stats.value}（${esc(site.stats.note)}）</dd>
    <dt>NEXT</dt><dd>理想の自分に近づく AI（Ideal Self Agent）、性格と価値観から深く関われる交流サービス「星縁スターコネクト」などを${SC_ON ? '公開・' : ''}開発中</dd>
  </dl>
</div></section>

<section class="sec" aria-labelledby="h-policy"><div class="wrap">
  ${secHead('05', 'Policy', '運営の方針', '', 'h-policy')}
  <div class="rows reveal">
    <div class="row"><span class="k">UNOFFICIAL</span><div><h3>非公式です</h3><p>原神のファンによる非公式の診断・考察です。公式とは関係ありません。画像・ロゴなどの公式素材は使いません。</p></div></div>
    <div class="row"><span class="k">NOT MEDICAL</span><div><h3>医療診断ではありません</h3><p>診断は自己理解のための読み物です。心身のつらさが続くときは、医療機関や専門の窓口に相談してください。</p></div></div>
    <div class="row"><span class="k">PRIVACY</span><div><h3>個人を特定する情報は公開しません</h3><p>運営者の本名・勤務先などは掲載しません。</p></div></div>
  </div>
</div></section>

<section class="sec" aria-labelledby="h-contact"><div class="wrap contact-band reveal">
  <div>${eyebrow('06', 'Contact')}<h2 class="sec-title" id="h-contact" style="margin-top:var(--s4)">お問い合わせ・SNS</h2></div>
  <div><p class="sec-lead">ご相談やご依頼は、お問い合わせフォームから受け付けています。</p>
    <div class="btn-row" style="margin-top:var(--s5)"><a class="btn btn-primary" href="/contact/">お問い合わせ ${ARR}</a>${site.sns.map((s) => ext(s.url, `${s.name}｜${s.handle}`, 'btn btn-ghost')).join('')}</div></div>
</div></section>`,
}));

// CONTACT（試作：送信しない。確認画面までの動きを見せる）
const field = (id, label, req, input, hint = '') => `<div class="field" data-field="${id}">
      <label for="${id}">${label}<span class="${req ? 'req' : 'opt'}">${req ? '必須' : '任意'}</span></label>
      ${hint ? `<p class="hint" id="${id}-hint">${hint}</p>` : ''}
      ${input}
      <p class="err" id="${id}-err" hidden></p>
    </div>`;
pages.push(page({
  file: 'contact/index.html', active: 'contact',
  title: 'お問い合わせ｜元素診断',
  description: '元素診断・邪眼診断、診断レポート、お悩み相談、配信者向けWebコンサルティング、AIコンサルティング、労務DX支援、執筆・コラム、コラボ・連携、スポンサーについてのご相談・ご依頼はこちらから。',
  canonicalPath: PROPOSED.contact,
  crumbList: [{ label: 'HOME', href: HOME, proposed: PROPOSED.home }, { label: 'お問い合わせ', href: '/contact/', proposed: PROPOSED.contact }],
  body: `
<div class="wrap page-head">${eyebrow('§', 'Contact')}<h1>お問い合わせ</h1><span class="en-title">Write to Monday</span>
  <p>ご相談やご依頼については、以下のフォームよりお気軽にお問い合わせください。</p>
  <p class="note"><strong>試作のフォームです。</strong>入力と確認画面までの動きを確かめられますが、内容は送信・保存されません（この画面の外に出ません）。</p>
</div>
<div class="wrap contact-layout">
  <div class="contact-side reveal">
    <ol class="steps" aria-label="お問い合わせの流れ"><li class="is-cur" data-step="1"><span>01</span>入力</li><li data-step="2"><span>02</span>確認</li><li data-step="3"><span>03</span>完了</li></ol>
    <p>通常、3営業日以内にメールでお返事します。<span class="badge badge-check">要確認</span></p>
    <p>診断の結果やレポートについてのお問い合わせは、診断の結果ページの URL（共有リンク）を添えていただくとスムーズです。</p>
    <p class="small">いただいた個人情報は、お問い合わせへの回答のためだけに使います（${ext(PROD + '/privacy', 'プライバシーポリシー')}）。</p>
  </div>
  <div>
  <form class="cform" id="contact-form" data-contact method="post" action="#" aria-labelledby="cf-h">
    <h2 id="cf-h" class="visually-hidden">お問い合わせフォーム</h2>
    <div class="err-summary" role="alert" tabindex="-1" hidden></div>
    ${field('cf-name', 'お名前', true, '<input id="cf-name" name="name" type="text" autocomplete="name" maxlength="60" required aria-describedby="cf-name-err">')}
    ${field('cf-org', '団体名', false, '<input id="cf-org" name="org" type="text" autocomplete="organization" maxlength="80" aria-describedby="cf-org-err">')}
    ${field('cf-email', 'メールアドレス', true, '<input id="cf-email" name="email" type="email" autocomplete="email" inputmode="email" maxlength="120" required aria-describedby="cf-email-err">')}
    ${field('cf-tel', '電話番号', false, '<input id="cf-tel" name="tel" type="tel" autocomplete="tel" inputmode="tel" maxlength="20" aria-describedby="cf-tel-hint cf-tel-err">', '半角数字とハイフン（例：03-1234-5678）')}
    <fieldset class="field" data-field="cf-type" aria-describedby="cf-type-err">
      <legend>問い合わせ項目<span class="req">必須</span></legend>
      <div class="choices">${site.contactCategories.map((c) => `<label class="choice"><input type="radio" name="type" value="${c.key}" required><span>${esc(c.label)}</span></label>`).join('')}</div>
      <p class="err" id="cf-type-err" hidden></p>
    </fieldset>
    ${field('cf-msg', 'お問い合わせ内容', true, '<textarea id="cf-msg" name="message" rows="8" maxlength="2000" required aria-describedby="cf-msg-count cf-msg-err"></textarea><p class="count" id="cf-msg-count" aria-live="polite"><span data-count>0</span> / 2000字</p>')}
    <div class="form-actions"><button class="btn btn-primary" type="submit">確認 ${ARR}</button></div>
    <noscript><p class="note">このフォームは JavaScript を使います。</p></noscript>
  </form>

  <section class="cconfirm" data-confirm hidden aria-labelledby="cc-h">
    <h2 id="cc-h" tabindex="-1">入力内容の確認</h2>
    <p class="hint">内容をご確認のうえ、「送信する」を押してください。</p>
    <dl class="cdl" data-confirm-list></dl>
    <div class="form-actions"><button class="btn btn-ghost" type="button" data-back>修正する</button><button class="btn btn-primary" type="button" data-send>送信する ${ARR}</button></div>
  </section>

  <section class="cdone" data-done hidden aria-labelledby="cd-h">
    ${glyph('star', 96, 'glyph')}
    <h2 id="cd-h" tabindex="-1">お問い合わせを受け付けました</h2>
    <p>ありがとうございます。内容を確認のうえ、ご入力のメールアドレスにお返事します。</p>
    <p class="note">${INTEG ? '<strong>フォームは受付の準備中のため、実際には送信していません。</strong>' : '<strong>試作のため、実際には送信していません。</strong>本番では、ここで送信され、受付の確認メールが届く想定です。'}</p>
    <div class="btn-row"><a class="btn btn-ghost" href="${HOME}">HOME へ</a><a class="btn btn-ghost" href="/service/">サービスを見る</a></div>
  </section>
  </div>
</div>`,
}));

// MY PAGE（統合の導線案だけ）。統合では作らず、MY PAGE は既存の /mypage へ直接
if (!INTEG) pages.push(page({
  file: 'mypage/index.html', active: 'mypage',
  title: 'マイページ｜元素診断',
  description: '診断の結果の保存と、購入したレポートの閲覧は既存のマイページで行います。',
  canonicalPath: PROPOSED.mypage,
  crumbList: [{ label: 'HOME', href: HOME, proposed: PROPOSED.home }, { label: 'マイページ', href: '/mypage/', proposed: PROPOSED.mypage }],
  body: `
<div class="wrap page-head">${eyebrow('§', 'My Page')}<h1>マイページ</h1><span class="en-title">Your Records</span>
  <p>結果の保存と、購入したレポートの閲覧は、既存のマイページ（本番 /mypage）で行います。</p>
  <p class="note"><strong>試作ではログイン・登録を作っていません。</strong>総合サイトの MY PAGE ボタンは、本番では既存の /mypage へそのまま移動する想定です（認証・DB を二重に持たない）。</p>
  <div class="btn-row" style="margin-top:var(--s5)">${ext(PROD + '/mypage', '既存のマイページを開く', 'btn btn-primary')}</div>
</div>
<section class="sec" aria-labelledby="h-now"><div class="wrap">
  ${secHead('01', 'Features', '既存のマイページでできること', '', 'h-now')}
  <div class="rows reveal">
    <div class="row"><span class="k">RECORDS</span><div><h3>診断の記録</h3><p>元素診断・邪眼診断の結果の保存と再表示</p></div>${status('公開中')}</div>
    <div class="row"><span class="k">REPORTS</span><div><h3>購入したレポート</h3><p>解析レポート・完全解析・邪眼のレポートの閲覧（固有リンクの登録）</p></div>${status('公開中')}</div>
    <div class="row"><span class="k">CARD</span><div><h3>自己紹介カードとの連携</h3><p>別の開発で進行中。統合の順番は報告書を参照</p></div>${status('開発中')}</div>
  </div>
</div></section>`,
}));

// 星縁（自己紹介カード）の紹介：見本 → 載せられる項目 → 公開状況。ツールのページ（flags.tools）とは別
pages.push(page({
  file: 'starconnect/index.html', active: '',
  title: `${SE.name}｜自己紹介カードの見本${SC_ON ? '' : '（開発中）'}｜元素診断`,
  description: `好きなことや遊び方を一枚にまとめる自己紹介カード「${SE.name}」の見本、載せられる項目、公開状況。${SC_ON ? 'マイページからカードを作れます。' : '現在開発中です。'}`,
  canonicalPath: PROPOSED.seien,
  crumbList: [{ label: 'HOME', href: HOME, proposed: PROPOSED.home }, { label: SE.name, href: SC_INTRO, proposed: PROPOSED.seien }],
  body: `
<div class="wrap page-head">${eyebrow('§', 'Star Connect')}<h1>${esc(SE.name)} ${status(SE.status)}</h1><span class="en-title">Self-introduction Card</span>
  <p>${esc(SE.lead)}</p>
</div>
<section class="sec sec-tight" aria-labelledby="h-sample"><div class="wrap">
  ${secHead('01', 'Sample', 'カードの見本', '', 'h-sample')}
  <figure class="seien-fig seien-fig-lg">${seienImg()}<figcaption><span class="badge badge-dev">開発中の見本</span>架空のプロフィールで、スターコネクトのカードを描いた見本です。項目や見た目は開発に合わせて変わることがあります。</figcaption></figure>
</div></section>
<section class="sec" aria-labelledby="h-items"><div class="wrap">
  ${secHead('02', 'Items', '載せられる項目', '', 'h-items')}
  <ul class="seien-items reveal">${SE.items.map((it) => `<li><span class="k">${esc(it.k)}${it.status ? ' ' + status(it.status) : ''}</span><span class="d">${esc(it.d)}</span></li>`).join('')}</ul>
</div></section>
<section class="sec" aria-labelledby="h-phase"><div class="wrap">
  ${secHead('03', 'Status', '公開状況', SC_ON ? 'カードの作成と、元素診断のタイプの連携を公開しています。カードはマイページから作れます。' : 'いまはカードの見本を見られます。作成や通知の登録は、一般の方が使える段階になったら、このページに追加します。', 'h-phase')}
  <div class="rows reveal" data-seien-phases>${SE.phases.map((p) => `<div class="row"><span class="k">${p.k}</span><div><h3>${esc(p.t)}</h3><p>${esc(p.d)}</p></div>${status(p.status)}</div>`).join('')}</div>
  <div class="btn-row" style="margin-top:var(--s6)">${SC_ON ? `<a class="btn btn-primary" href="${SC_CREATE}" data-sc-create>${esc(SE.create)} <span aria-hidden="true">→</span></a>` : ''}<a class="btn btn-ghost" href="/diagnosis/">二つの無料診断を選ぶ ${ARR}</a></div>
</div></section>`,
}));

// 試作だけ：星縁の見本の型紙（1200×675。tools/seien-card.mjs が撮影して src/seien/card-sample.jpg を作る）
if (MODE === 'prototype') {
  const c = SE.sample;
  const stars = Array.from({ length: 70 }, (_, i) => { const x = (i * 197 + 53) % 1200, y = (i * 113 + 29) % 675, r = ((i * 7) % 5) / 4 + 0.4; return `<circle cx="${x}" cy="${y}" r="${r.toFixed(2)}" fill="#dbe9f2" opacity="${(0.15 + ((i * 13) % 10) / 22).toFixed(2)}"/>`; }).join('');
  const crystal = Array.from({ length: 6 }, (_, i) => `<g transform="rotate(${i * 60} 200 200)"><line x1="200" y1="200" x2="200" y2="58"/><path d="M200 112l-22-22M200 112l22-22M200 82l-14-14M200 82l14-14"/></g>`).join('');
  fs.mkdirSync(path.join(OUT, '_seien'), { recursive: true });
  fs.writeFileSync(path.join(OUT, '_seien', 'card.html'), `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="robots" content="noindex"><link rel="stylesheet" href="/assets/fonts/fonts.css"><style>
html,body{margin:0;width:1200px;height:675px;overflow:hidden;background:#060912;color:#eef2f4}
.bg{position:absolute;inset:0;background:radial-gradient(ellipse at 22% 38%,#16304a 0,#0b1628 42%,#060912 78%)}
svg.layer{position:absolute;inset:0;width:1200px;height:675px}
.frame{position:absolute;inset:18px;border:1.5px solid rgba(214,190,140,.42);border-radius:14px}
.left{position:absolute;left:58px;top:0;width:400px;height:675px}
.mark{position:absolute;left:40px;top:52px;width:290px;height:290px}
.facts{position:absolute;left:0;bottom:56px;margin:0;display:grid;grid-template-columns:auto 1fr;gap:12px 18px;font:500 34px/1.3 'Zen Kaku Gothic New',sans-serif}
.facts dt{color:#a9c6d6;letter-spacing:.06em}.facts dd{margin:0;color:#fff;letter-spacing:.04em}
.right{position:absolute;left:592px;right:46px;top:52px;bottom:52px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:18px;font:600 30px/1 'Shippori Mincho B1',serif;letter-spacing:.3em;color:#d6be8c}
.brand .s{margin-left:auto;font:500 24px/1 'Zen Kaku Gothic New',sans-serif;letter-spacing:.08em;border:1.5px dashed rgba(214,190,140,.6);border-radius:999px;padding:9px 16px}
.name{margin-top:22px;font:800 112px/1 'Shippori Mincho B1',serif;letter-spacing:.08em}
.name small{margin-left:24px;font:500 38px/1 'Cormorant Garamond',serif;letter-spacing:.3em;color:#a9c6d6;vertical-align:middle}
.hk{margin-top:20px;font:600 38px/1.4 'Shippori Mincho B1',serif;letter-spacing:0;white-space:nowrap}
.row{margin-top:24px;display:flex;align-items:baseline;gap:22px}
.lb{font:500 36px/1 'Zen Kaku Gothic New',sans-serif;color:#a9c6d6;letter-spacing:.06em;min-width:3.6em}
.ov{font:700 54px/1 'Shippori Mincho B1',serif;letter-spacing:.08em}
.tags{margin-top:14px;display:flex;flex-wrap:wrap;gap:12px}
.tag{font:500 40px/1 'Zen Kaku Gothic New',sans-serif;padding:11px 17px;border-radius:999px;background:rgba(169,198,214,.14);border:1.5px solid rgba(169,198,214,.55);letter-spacing:0}
.foot{position:absolute;right:60px;bottom:40px;font:500 22px/1 'IBM Plex Mono',monospace;letter-spacing:.2em;color:rgba(214,190,140,.8)}
</style></head><body><div class="bg"></div>
<svg class="layer" viewBox="0 0 1200 675" aria-hidden="true">${stars}<line x1="572" y1="18" x2="470" y2="657" stroke="#a9d4e6" stroke-opacity=".55" stroke-width="1.5"/><line x1="584" y1="18" x2="482" y2="657" stroke="#d6be8c" stroke-opacity=".25" stroke-width="1"/></svg>
<div class="frame"></div>
<div class="left"><svg class="mark" viewBox="0 0 400 400" fill="none" stroke="#bfe0ee" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="200" cy="200" r="186" stroke-opacity=".35"/><circle cx="200" cy="200" r="168" stroke-opacity=".2" stroke-dasharray="2 8"/>${Array.from({ length: 36 }, (_, i) => { const a = (i * 10 * Math.PI) / 180; const r2 = i % 3 ? 178 : 170; return `<line x1="${(200 + 186 * Math.cos(a)).toFixed(1)}" y1="${(200 + 186 * Math.sin(a)).toFixed(1)}" x2="${(200 + r2 * Math.cos(a)).toFixed(1)}" y2="${(200 + r2 * Math.sin(a)).toFixed(1)}" stroke-opacity=".5"/>`; }).join('')}<g stroke-opacity=".9">${crystal}</g><polygon points="200,150 243,175 243,225 200,250 157,225 157,175" stroke="#d6be8c"/><circle cx="200" cy="200" r="10" fill="#d6be8c" stroke="none"/></svg>
<dl class="facts"><dt>好きな元素</dt><dd>${esc(c.element)}</dd><dt>活動時間</dt><dd>${esc(c.hours)}</dd><dt>VC</dt><dd>${esc(c.vc)}</dd><dt>診断タイプ</dt><dd>${esc(c.type)}</dd></dl></div>
<div class="right"><div class="brand">星縁<span class="s">見本・架空のプロフィール</span></div>
<div class="name">${esc(c.name)}<small>${esc(c.nameEn)}</small></div>
<p class="hk" style="margin-bottom:0">${esc(c.hitokoto)}</p>
<div class="row"><span class="lb">推し</span><span class="ov">${esc(c.oshi)}</span></div>
<div class="row" style="margin-top:20px"><span class="lb">遊び方</span></div>
<div class="tags">${c.tags.map((t) => `<span class="tag">#${esc(t)}</span>`).join('')}</div></div>
</body></html>`);
}

// 404
pages.push(page({
  file: '404.html', active: '',
  title: 'ページが見つかりません｜元素診断',
  description: 'お探しのページは見つかりませんでした。',
  canonicalPath: '/404',
  body: `<div class="wrap nf"><p class="code" aria-hidden="true">404</p><h1>ページが見つかりません</h1>
  <p style="color:var(--text-2);margin-top:var(--s4)">星図のこの場所には、まだ何もありません。移動したか、準備中のページです。</p>
  <div class="btn-row" style="justify-content:center;margin-top:var(--s6)"><a class="btn btn-primary" href="${HOME}">HOME へ ${ARR}</a><a class="btn btn-ghost" href="/diagnosis/">診断を選ぶ</a><a class="btn btn-ghost" href="/archive/">書庫を見る</a></div></div>`,
}));

// サイトマップ（公開記事と固定ページだけ。本番の sitemap.xml に足す時の差分の見本）
const urls = [PROPOSED.home, PROPOSED.diagnosis, PROPOSED.archive, ...catPages, ...(SHOW_TOOLS ? [PROPOSED.tools] : []), PROPOSED.seien, PROPOSED.service, PROPOSED.about, PROPOSED.contact, ...published.map((a) => `/archive/${a.slug}/`)];
fs.writeFileSync(path.join(OUT, 'sitemap.prototype.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<!-- 試作の生成例：本番の sitemap.xml に追加する候補（下書きは含めない）。試作は公開しない -->\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => { const a = published.find((x) => u === `/archive/${x.slug}/`); return `  <url><loc>${PROD}${u}</loc>${a ? `<lastmod>${a.updatedAt}</lastmod>` : ''}</url>`; }).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(OUT, 'robots.txt'), 'User-agent: *\nDisallow: /\n# 暫定試作：検索に出さない\n');
fs.writeFileSync(path.join(OUT, 'pages.json'), JSON.stringify({ built: BUILD_DATE, mode: MODE, pages, drafts: drafts.map((d) => d.slug), excluded: drafts.map((d) => ({ slug: d.slug, status: d.status })) }, null, 1));
console.log(`${path.relative(ROOT, OUT) || OUT}/ を生成（${MODE}）：${pages.length}ページ（記事 ${published.length}件・除外 ${drafts.length}件：${['draft', 'sample'].map((st) => `${st} ${drafts.filter((d) => d.status === st).length}`).join('・')}）`);
// 本番のビルド：サンプル・下書きが混ざっていないかを出力から検査（混ざっていたら終了コード 2）
if (MODE === 'production') {
  const { checkRelease } = await import('./tools/check-release.mjs');
  const problems = checkRelease(OUT, ARCHIVE_DIR);
  if (problems.length) { console.error('本番に出せないものが含まれています：\n- ' + problems.join('\n- ')); process.exit(2); }
  console.log('公開前の検査：サンプル・下書きの混入なし');
}

// ---------- 同梱フォント（軽量版）が持たない文字の警告 ----------
{
  const charsFile = path.join(ROOT, 'src/fonts/chars.txt');
  if (fs.existsSync(charsFile)) {
    const have = new Set(fs.readFileSync(charsFile, 'utf8'));
    const miss = new Set();
    const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.html')) for (const c of fs.readFileSync(p, 'utf8').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, '')) if (c.codePointAt(0) > 0x7e && !have.has(c) && !/\s/.test(c)) miss.add(c); } };
    walk(OUT);
    if (miss.size) console.warn(`[fonts] 同梱フォント（軽量版）に無い文字が ${miss.size} 字あります（端末のフォントで代わりに表示されます）：${[...miss].join('')}\n        完全版に差し替える手順：tools/fonts-full.mjs の先頭のコメント`);
  }
}

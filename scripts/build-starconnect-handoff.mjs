#!/usr/bin/env node
// 星縁スターコネクトの引き継ぎ資料を、ブラウザで読める1枚の HTML にまとめる（配信しない）。
// 使い方：node scripts/build-starconnect-handoff.mjs
// 出力：docs/starconnect/handoff/index.html（画面・カード・デザインの決まり・引き継ぎ書を収録）
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'docs/starconnect/handoff');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (m, t, u) => '<a href="' + u + '">' + t + '</a>');
}

// 引き継ぎ書で使っている範囲の Markdown（見出し・表・箇条書き・引用・コード・段落）だけを扱う。
function md(src, idPrefix) {
  const lines = src.replace(/\r/g, '').split('\n');
  const out = []; const toc = []; let hn = 0;
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^```/.test(l)) {
      const buf = []; i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++; out.push('<pre><code>' + esc(buf.join('\n')) + '</code></pre>'); continue;
    }
    const h = l.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const lv = Math.min(h[1].length + 1, 5); const id = idPrefix + '-' + (hn++);
      if (h[1].length <= 2) toc.push({ id, t: h[2] });
      out.push('<h' + lv + ' id="' + id + '">' + inline(h[2]) + '</h' + lv + '>'); i++; continue;
    }
    if (/^\|/.test(l)) {
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
      const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const body = rows.filter((r, k) => !(k === 1 && /^\|[\s:|-]+\|?$/.test(r)));
      out.push('<div class="tw"><table><thead><tr>' + cells(body[0]).map((c) => '<th>' + inline(c) + '</th>').join('') + '</tr></thead><tbody>' +
        body.slice(1).map((r) => '<tr>' + cells(r).map((c) => '<td>' + inline(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>');
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
      const ordered = /^\s*\d+\./.test(l); const items = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
        const depth = lines[i].match(/^\s*/)[0].length;
        items.push((depth >= 2 ? '<li class="sub">' : '<li>') + inline(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, '')) + '</li>'); i++;
      }
      out.push((ordered ? '<ol>' : '<ul>') + items.join('') + (ordered ? '</ol>' : '</ul>')); continue;
    }
    if (/^>\s?/.test(l)) {
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ''));
      out.push('<blockquote>' + buf.map(inline).join('<br>') + '</blockquote>'); continue;
    }
    if (/^---+\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
    if (!l.trim()) { i++; continue; }
    const buf = [];
    while (i < lines.length && lines[i].trim() && !/^(#|\||```|>|\s*([-*]|\d+\.)\s|---+\s*$)/.test(lines[i])) buf.push(lines[i++]);
    out.push('<p>' + buf.map(inline).join('<br>') + '</p>');
  }
  return { html: out.join('\n'), toc };
}

const SCREENS = {
  '01-guest-start': 'はじめて来た人（カード作成の入口）',
  '02-public-profile': '公開プロフィール（他の人から見たページ）',
  '03-mypage-profile': 'マイページのトップ＝本人のプロフィール',
  '04-my-records': '私の記録（診断・解析・証の蓄積）',
  '05-shop': 'ショップ',
  '06-connections': 'つながり（今日の星縁・ハート・スター・旅の仲間）',
  '07-settings': '設定（ログイン方法・保存画像の容量）',
  '08-pair-report': '相性解析レポート（見本の表紙）',
};
const CARDS = [
  ['cards/card-stage-scenes.jpg', 'カードの段階：未ログイン・ログイン後・夜・白銀'],
  ['cards/paid-themes-7.jpg', '有料カードテーマ 7元素'],
  ['cards/paid-themes-7-long-input.jpg', '有料カードテーマ 7元素（長い入力での確認）'],
  ['pair-report-v58-overview.jpg', '相性解析レポート v58 全18ページ一覧'],
];

// 星縁の画面の色と文字（assets/seien/seien.css の :root から読む）
const css = read('assets/seien/seien.css');
const rootBlock = (css.match(/:root\s*\{([^}]*)\}/) || [, ''])[1];
const vars = [...rootBlock.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]);
const swatches = vars.filter(([, v]) => /^(#|rgba?\()/.test(v));
const fonts = vars.filter(([k]) => /serif|sans/.test(k));

const handoff = md(read('docs/starconnect/HANDOFF_TO_GENSO_TEAM.md'), 'h');
const design = md(read('docs/traveler/DESIGN.md'), 'd');
const screens = readdirSync(join(OUT_DIR, 'screens')).filter((f) => f.endsWith('.jpg')).sort();

const html = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>星縁スターコネクト 引き継ぎ資料（元素診断チーム向け）</title>
<style>
:root{--bg:#0a0f15;--s:#101921;--s2:#142029;--line:rgba(214,224,232,.16);--t:#e8edf1;--sub:#b3bec7;--gold:#cdb98a;--ac:#9fb4c2}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--t);font-family:"Noto Sans JP",system-ui,-apple-system,"Hiragino Sans",sans-serif;line-height:1.75;font-size:15px}
.wrap{max-width:1080px;margin:0 auto;padding:32px 20px 80px}
h1,h2,h3,h4{font-family:"Cormorant Garamond","Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif;letter-spacing:.04em;line-height:1.4}
h1{font-size:30px;margin:0 0 6px}h2{font-size:24px;margin:56px 0 14px;padding-top:14px;border-top:1px solid var(--line);color:var(--gold)}
h3{font-size:19px;margin:32px 0 8px}h4,h5{font-size:16px;margin:22px 0 6px;color:var(--ac)}
p,li{color:var(--sub)}strong{color:var(--t)}a{color:var(--ac)}
code{background:var(--s2);padding:1px 5px;border-radius:4px;font-size:.9em;color:var(--t)}
pre{background:var(--s);padding:12px;border-radius:8px;overflow:auto}pre code{background:none;padding:0}
blockquote{margin:10px 0;padding:8px 14px;border-left:3px solid var(--gold);background:var(--s);color:var(--sub)}
.tw{overflow-x:auto;margin:10px 0}table{border-collapse:collapse;width:100%;font-size:14px}
th,td{border:1px solid var(--line);padding:7px 9px;text-align:left;vertical-align:top}th{background:var(--s2);color:var(--t)}td{color:var(--sub)}
li.sub{margin-left:1.4em;list-style:circle}
.lead{color:var(--sub);margin:0 0 20px}
.box{background:var(--s);border:1px solid var(--line);border-radius:12px;padding:16px 18px;margin:14px 0}
.files li{margin:4px 0}
nav.toc{columns:2;column-gap:28px;font-size:14px}nav.toc a{display:block;text-decoration:none;padding:2px 0}
.shots{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:18px}
.shots figure{margin:0}.shots img{width:100%;border-radius:10px;border:1px solid var(--line);max-height:620px;object-fit:cover;object-position:top}
figcaption{font-size:13px;color:var(--sub);margin-top:6px}
.wide figure{margin:0 0 22px}.wide img{width:100%;border-radius:10px;border:1px solid var(--line)}
.sw{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.sw div{background:var(--s);border:1px solid var(--line);border-radius:8px;padding:8px;font-size:12px;color:var(--sub)}
.sw i{display:block;height:34px;border-radius:5px;margin-bottom:6px;border:1px solid var(--line)}
@media (max-width:640px){nav.toc{columns:1}h1{font-size:25px}}
</style></head><body><div class="wrap">
<p style="color:var(--gold);letter-spacing:.24em;font-size:12px;margin:0">STAR CONNECT · HANDOFF</p>
<h1>星縁スターコネクト 引き継ぎ資料</h1>
<p class="lead">元素診断チーム向け。デザイン・画面・素材・仕様・運営者の決定を、この1ページにまとめました。2026-12-15 時点、ブランチ <code>claude/seien-release-integration</code>（Draft PR #52）。</p>

<div class="box"><b>この資料と一緒に渡すもの（同じフォルダ）</b><ul class="files">
<li><a href="starconnect-demo.html">starconnect-demo.html</a>：サーバーなしで動く星縁デモの1枚 HTML（画像も同梱。右上の DEMO からログイン）</li>
<li><a href="pair-report-sample-v58.pdf">pair-report-sample-v58.pdf</a>：相性解析レポート見本（全18ページ）</li>
<li><code>screens/</code>：主要画面（幅390px）　<code>cards/</code>：カードのデザイン一覧</li>
<li>リポジトリ内：素材は <code>assets/seien/</code>・<code>assets/traveler/</code>・<code>assets/emblems/</code>。素材の出典と利用条件は <code>docs/traveler/ASSETS.md</code>。経緯は <code>docs/seien/STATUS.md</code>。</li>
</ul></div>

<nav class="toc box">
<a href="#screens">1. 主要画面</a><a href="#cards">2. カードとレポートのデザイン</a><a href="#tokens">3. 星縁の画面の色と文字</a>
${handoff.toc.map((t) => '<a href="#' + t.id + '">引き継ぎ書：' + inline(t.t) + '</a>').join('')}
<a href="#design">旅人の記録（カード）のデザインの決まり</a>
</nav>

<h2 id="screens">1. 主要画面（スマホ幅390px・デモの人物「澪」）</h2>
<div class="shots">${screens.map((f) => { const k = f.replace(/\.jpg$/, ''); return '<figure><a href="screens/' + f + '"><img loading="lazy" src="screens/' + f + '" alt="' + esc(SCREENS[k] || k) + '"></a><figcaption>' + esc(SCREENS[k] || k) + '</figcaption></figure>'; }).join('')}</div>

<h2 id="cards">2. カードとレポートのデザイン</h2>
<div class="wide">${CARDS.filter(([p]) => existsSync(join(OUT_DIR, p))).map(([p, c]) => '<figure><a href="' + p + '"><img loading="lazy" src="' + p + '" alt="' + esc(c) + '"></a><figcaption>' + esc(c) + '</figcaption></figure>').join('')}</div>

<h2 id="tokens">3. 星縁の画面の色と文字（夜紺テーマの基準値）</h2>
<p>出典：<code>assets/seien/seien.css</code> の <code>:root</code>。白銀・元素カラーのテーマは同じ変数名を上書きする方式です。</p>
<div class="sw">${swatches.map(([k, v]) => '<div><i style="background:' + esc(v) + '"></i><b style="color:var(--t)">--' + esc(k) + '</b><br>' + esc(v) + '</div>').join('')}</div>
<div class="tw"><table><thead><tr><th>用途</th><th>指定</th></tr></thead><tbody>${fonts.map(([k, v]) => '<tr><td>--' + esc(k) + '</td><td>' + esc(v) + '</td></tr>').join('')}</tbody></table></div>

<h2 id="handoff">引き継ぎ書（docs/starconnect/HANDOFF_TO_GENSO_TEAM.md）</h2>
${handoff.html}

<h2 id="design">旅人の記録（カード）のデザインの決まり（docs/traveler/DESIGN.md）</h2>
${design.html}
</div></body></html>`;

writeFileSync(join(OUT_DIR, 'index.html'), html);
console.log('docs/starconnect/handoff/index.html', (html.length / 1024).toFixed(0) + ' KB');

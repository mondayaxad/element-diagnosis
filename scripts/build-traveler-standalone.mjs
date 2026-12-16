#!/usr/bin/env node
// 旅人の記録（プロフィールカード作成画面 traveler.html）を、サーバーなしで開ける1枚の HTML にまとめる（共有・確認用。配信しない）。
// 使い方：node scripts/build-public.js のあとに  node scripts/build-traveler-standalone.mjs <出力先.html>
// - dist/traveler.html と JS を埋め込み、画像（assets/traveler・記録章・戦闘スタイル）を data URI で同梱する。
// - 画像の読み込み先は、ページ側の <img>・new Image()・mask-image の /assets/... をこのファイル内の画像に置き換えて解決する。
// - 文字は Google Fonts を読む（オフラインでは端末の文字で表示）。ログイン・星縁への移動は動かない。
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const out = process.argv[2];
if (!out) { console.error('usage: node scripts/build-traveler-standalone.mjs <out.html>'); process.exit(1); }
if (!existsSync(join(DIST, 'traveler.html'))) { console.error('dist/traveler.html がありません。先に node scripts/build-public.js を実行してください。'); process.exit(1); }

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const DIRS = ['assets/traveler', 'assets/emblems/2026-autumn/record', 'assets/seien/battle'];
const map = {};
function walk(rel) {
  const abs = join(DIST, rel);
  if (!existsSync(abs)) return;
  for (const name of readdirSync(abs)) {
    const r = rel + '/' + name, a = join(DIST, r);
    if (statSync(a).isDirectory()) { walk(r); continue; }
    const mime = MIME[extname(name).toLowerCase()];
    if (mime) map['/' + r] = 'data:' + mime + ';base64,' + readFileSync(a).toString('base64');
  }
}
DIRS.forEach(walk);

const shim = `window.__TRV_ASSETS=${JSON.stringify(map)};
(function(){var A=window.__TRV_ASSETS;
function R(u){if(!u)return u;var s=String(u),i=s.indexOf('/assets/');if(i<0)return u;var k=s.slice(i).split('?')[0].split('#')[0];return A[k]||u;}
window.__trvAsset=R;
var d=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
Object.defineProperty(HTMLImageElement.prototype,'src',{configurable:true,enumerable:true,get:function(){return d.get.call(this);},set:function(v){d.set.call(this,R(v));}});
var sa=Element.prototype.setAttribute;Element.prototype.setAttribute=function(n,v){if(this.tagName==='IMG'&&n==='src')v=R(v);if(n==='style'&&typeof v==='string'&&v.indexOf('/assets/')>=0)v=v.replace(/url\\((['"]?)([^)'"]*\\/assets\\/[^)'"]+)\\1\\)/g,function(m,q,p){return 'url('+R(p)+')';});return sa.call(this,n,v);};
function fix(n){if(n.nodeType!==1)return;var imgs=n.tagName==='IMG'?[n]:[];imgs=imgs.concat([].slice.call(n.querySelectorAll('img')));imgs.forEach(function(i){var a=i.getAttribute('src'),r=R(a);if(r!==a)d.set.call(i,r);});
var st=[n].concat([].slice.call(n.querySelectorAll('[style]')));st.forEach(function(e){var s=e.getAttribute&&e.getAttribute('style');if(s&&s.indexOf('/assets/')>=0)e.setAttribute('style',s);});}
new MutationObserver(function(ms){ms.forEach(function(m){[].forEach.call(m.addedNodes,fix);});}).observe(document.documentElement,{childList:true,subtree:true});
})();`;

let html = readFileSync(join(DIST, 'traveler.html'), 'utf8');
html = html.replace(/<script src="\/js\/([^"?]+)(\?[^"]*)?"><\/script>/g, (m, f) => {
  const p = join(DIST, 'js', f);
  if (!existsSync(p)) throw new Error('JS がありません: ' + f);
  let js = readFileSync(p, 'utf8');
  // 戦闘スタイルのアイコンは mask-image の文字列で組み立てるため、同梱画像を直接指す
  js = js.split("url(/assets/seien/battle/' + x[0] + '.png)").join("url(' + window.__trvAsset('/assets/seien/battle/' + x[0] + '.png') + ')");
  return '<script>\n' + js.replace(/<\/script/gi, '<\\/script') + '\n</script>';
});
if (/<script src="\/js\//.test(html)) throw new Error('埋め込めなかった JS があります');
html = html.replace(/<head>/i, '<head>\n<script>' + shim + '</script>');
html = html.replace(/<meta name="robots"[^>]*>/i, '') .replace(/<head>/i, '<head>\n<meta name="robots" content="noindex">');
writeFileSync(out, html);
console.log(out, (html.length / 1048576).toFixed(2) + ' MB', Object.keys(map).length + ' images');

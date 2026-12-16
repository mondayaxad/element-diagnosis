// lib/starconnect-share.mjs — スターコネクトの公開プロフィール /t/:slug（旗 STARCONNECT_ENABLED=true の時だけ）。
//   ・sc_profiles の「公開している」行だけを、seien-core の公開の射影（publicProfile）で表に出す。非公開・存在しない相手は 404。
//   ・OGP は名前とひとことだけ（年齢・性別・診断の数値・X 以外の連絡先は出さない）。画像は本人が保存したプロフィールカード（/t/:slug/card）、無ければサイト共通の画像。
//   ・検索には出さない（noindex）。ハート・スターはログインしてマイページの「つながり」から。
import { createRequire } from 'node:module';
import { miniState } from './starconnect.mjs';
import { mediaStore, MEDIA_PATH_RE } from './starconnect-media.mjs';

const require = createRequire(import.meta.url);
const C = require('../js/seien-core.js');
const CP = require('./complete-payment.js');
const { requireServerEnv } = require('./server-env.js');

const SLUG_RE = /^[a-z0-9-]{3,32}$/;
const COLS = 'id,owner_user_id,slug,name,body,x_url,published,listed,pair_visibility,pair_consent_at,public_version,card_image_path,updated_at';
const OG_IMAGE = '/assets/ogp/ogp-top-20261009.jpg?v=20261027';
function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

export async function loadPublicProfile({ env, fetchImpl, host, slug }) {
  if (env.STARCONNECT_ENABLED !== 'true' || !SLUG_RE.test(String(slug || ''))) return null;
  const guard = requireServerEnv(env, { host, admin: true, user: false, stripe: false });
  if (!guard.ok) return null;
  const row = (await CP.selectRows(fetchImpl, guard, `sc_profiles?slug=eq.${slug}&published=is.true&select=${COLS}`))[0];
  if (!row) return null;
  const pp = C.publicProfile(miniState([row], {}), row.id, null);
  if (!pp) return null;
  return { slug: row.slug, name: pp.name, headline: pp.headline || '', about: pp.about || '', oshi: pp.oshi || [], playstyle: pp.playstyle || [], hours: pp.hours || '', elements: pp.elements || [],
    diagnosis: pp.diagnosis && pp.diagnosis.label ? pp.diagnosis.label : '', xUrl: row.x_url || '', publicVersion: row.public_version || 1,
    hasCard: MEDIA_PATH_RE.test(row.card_image_path || '') };
}

// /t/:slug/card：公開している人のプロフィールカードの画像（X などのプレビュー用）。公開していない・カードが無い人は null
export async function loadPublicCard({ env, fetchImpl, host, slug }) {
  if (env.STARCONNECT_ENABLED !== 'true' || !SLUG_RE.test(String(slug || ''))) return null;
  const guard = requireServerEnv(env, { host, admin: true, user: false, stripe: false });
  if (!guard.ok) return null;
  const row = (await CP.selectRows(fetchImpl, guard, `sc_profiles?slug=eq.${slug}&published=is.true&select=card_image_path`))[0];
  if (!row || !MEDIA_PATH_RE.test(row.card_image_path || '')) return null;
  return mediaStore(guard, fetchImpl).get(row.card_image_path);
}

export function renderPublicProfile(p, origin) {
  const notFound = !p;
  const title = notFound ? '公開されていません｜元素診断' : `${p.name}さんの旅人ページ｜元素診断`;
  const description = notFound ? 'このページは公開されていません。' : (p.headline ? p.headline.replace(/\n+/g, ' ') : `${p.name}さんの自己紹介ページです。`);
  const tags = (a) => a.map((x) => `<span class="t">${esc(x)}</span>`).join('');
  const ogImage = notFound ? '' : p.hasCard ? `${origin}/t/${p.slug}/card?v=${p.publicVersion}` : origin + OG_IMAGE;
  const og = notFound ? '' : [
    '<meta property="og:type" content="profile">', `<meta property="og:title" content="${esc(title)}">`, `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:url" content="${esc(origin + '/t/' + p.slug)}">`, `<meta property="og:image" content="${esc(ogImage)}">`,
    '<meta name="twitter:card" content="summary_large_image">', `<meta name="twitter:title" content="${esc(title)}">`, `<meta name="twitter:description" content="${esc(description)}">`, `<meta name="twitter:image" content="${esc(ogImage)}">`,
  ].join('\n');
  const body = notFound ? '<p>このページは現在公開されていません。</p>' :
    (p.hasCard ? `<img class="card" src="/t/${esc(p.slug)}/card?v=${esc(p.publicVersion)}" alt="${esc(p.name)}さんのプロフィールカード" width="800" height="450">` : '') +
    // 要点の順：名前 → ひとこと → 活動時間 → 遊び方 → （推し・自己紹介・診断）→ 交流の操作。画像だけにある文字に頼らない
    `<h1>${esc(p.name)}</h1>${p.headline ? `<p class="h pre">${esc(p.headline)}</p>` : ''}` +
    ((p.oshi.length || p.playstyle.length || p.hours || (p.elements || []).length) ? `<section><h2>原神での私</h2><dl>${p.hours ? `<dt>活動時間</dt><dd>${esc(p.hours)}</dd>` : ''}${p.playstyle.length ? `<dt>遊び方</dt><dd>${tags(p.playstyle)}</dd>` : ''}${p.oshi.length ? `<dt>好きなキャラ</dt><dd>${tags(p.oshi)}</dd>` : ''}${(p.elements || []).length ? `<dt>好きな元素</dt><dd>${tags(p.elements)}</dd>` : ''}</dl></section>` : '') +
    (p.about ? `<section><h2>私について</h2><p class="pre">${esc(p.about)}</p></section>` : '') +
    (p.diagnosis ? `<section><h2>診断から分かる私</h2><p>${esc(p.diagnosis)}</p></section>` : '') +
    (p.xUrl ? `<p><a class="b" href="${esc(p.xUrl)}" rel="noopener nofollow" target="_blank">X のプロフィール</a></p>` : '') +
    `<p><a class="b" href="/seien#/p/${esc(encodeURIComponent(p.slug))}">ログインしてハート・スターを送る</a></p>`;
  return `<!DOCTYPE html>
<html lang="ja"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex, nofollow"><title>${esc(title)}</title><meta name="description" content="${esc(description)}">
${og}
<style>:root{color-scheme:dark}body{margin:0;background:#0b141c;color:#e8eef3;font-family:"Noto Sans JP",system-ui,sans-serif;line-height:1.7}main{max-width:640px;margin:0 auto;padding:32px 16px 64px}
h1{font-size:24px;margin:0 0 4px}.card{display:block;width:100%;height:auto;border-radius:12px;border:1px solid rgba(255,255,255,.12);margin:0 0 16px}.h{opacity:.85;margin:0 0 16px}section{border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:14px;margin:0 0 12px}h2{font-size:15px;margin:0 0 8px}
.pre{white-space:pre-wrap;overflow-wrap:anywhere}dl{display:grid;grid-template-columns:6em 1fr;gap:6px 10px;margin:0}dt{opacity:.7;font-size:13px}dd{margin:0}.t{display:inline-block;padding:2px 8px;margin:2px;border:1px solid rgba(255,255,255,.2);border-radius:999px;font-size:12px}
a{color:#9cc8f0}.b{display:block;text-align:center;padding:12px;border:1px solid rgba(156,200,240,.5);border-radius:10px;text-decoration:none;margin-top:8px}footer{margin-top:24px;font-size:13px;opacity:.8}</style>
</head><body><main>${body}<footer><a href="/">元素診断（ETI）トップへ</a></footer></main></body></html>`;
}

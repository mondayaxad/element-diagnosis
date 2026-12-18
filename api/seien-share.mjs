// api/seien-share.mjs — 星縁（仮）の公開プロフィール /t/:slug（vercel.json の rewrite）。Preview 限定。
//   ・初期 HTML に、その人の固有の OGP（タイトル・説明・取得できる画像の URL）を出す。人はそのまま本人の公開ページ（#/p/:slug）に着地する。
//   ・OGP は公開プロフィールの射影（SeienCore.publicProfile）だけから作る。年齢・性別など公開を許可していない情報は入れない。
//   ・画像の URL は公開の版（publicVersion）付き。公開していない・存在しない相手は 404（OGP も画像の URL も出さない）。
//   ・現在の公開状態はデモの固定データ（assets/seien/demo.json）。DB への保存は未接続（docs/seien/STATUS.md）。
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { renderSeienShell } from '../lib/seien-page.mjs';
import { loadPublicProfile, renderPublicProfile, loadPublicCard } from '../lib/starconnect-share.mjs';

const require = createRequire(import.meta.url);
const C = require('../js/seien-core.js');
const DEMO = JSON.parse(readFileSync(new URL('../assets/seien/demo.json', import.meta.url), 'utf8'));
const PROFILES = JSON.parse(readFileSync(new URL('../assets/seien/profiles.json', import.meta.url), 'utf8'));

export function buildSharePage({ slug, origin, appEnv }) {
  if (appEnv === 'production') return { status: 404, html: renderSeienShell({ title: '準備中' }) };
  const s = C.initialState(DEMO, { profiles: PROFILES });
  const who = /^[a-z0-9-]{1,32}$/.test(String(slug || '')) ? C.personBySlug(s, slug) : null;
  const p = who ? C.publicProfile(s, who.id) : null;
  if (!p) return { status: 404, html: renderSeienShell({ title: '公開されていません｜星縁（デモ）' }) };
  const title = `${p.name}（@${p.handle}）の旅人ページ｜星縁（デモ）`;
  const description = `${p.headline ? p.headline + ' ' : ''}代表の好み：${p.featured}。「${p.reason}」`;
  return {
    status: 200,
    html: renderSeienShell({
      title, description, start: p.slug,
      og: { title, description, url: `${origin}/t/${p.slug}`, image: `${origin}/assets/seien/card-${p.slug}.jpg?v=${p.publicVersion}` },
    }),
  };
}

export async function handleShare(req, res, { env = process.env, fetchImpl = fetch } = {}) {
  const host = String((req.headers && (req.headers['x-forwarded-host'] || req.headers.host)) || '').split(',')[0].trim();
  const origin = /^[a-z0-9.-]+(:\d+)?$/i.test(host) ? `https://${host}` : '';
  const url = new URL(req.url || '/', 'http://x');
  const slug = url.searchParams.get('slug');
  let out;
  if (env.STARCONNECT_ENABLED === 'true' && url.searchParams.get('card') === '1') {
    // プロフィールカードの画像（公開している人だけ）
    let img = null;
    try { img = await loadPublicCard({ env, fetchImpl, host, slug }); } catch { img = null; }
    res.statusCode = img ? 200 : 404;
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!img) { res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end('not found'); return; }
    res.setHeader('Content-Type', img.mime);
    // v6.2：公開をやめた・画像を外した後に古い画像を配らない（共有キャッシュに置かない）
    res.setHeader('Cache-Control', 'private, no-store');
    res.end(img.buf);
    return;
  }
  if (env.STARCONNECT_ENABLED === 'true') {
    // スターコネクト：DB の公開プロフィール（デモのデータは使わない）
    let p = null;
    try { p = await loadPublicProfile({ env, fetchImpl, host, slug }); } catch { p = null; }
    out = { status: p ? 200 : 404, html: renderPublicProfile(p, origin) };
  } else out = buildSharePage({ slug, origin, appEnv: env.VERCEL_ENV });
  res.statusCode = out.status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  // v6.2：スターコネクトの公開ページは本人の公開設定に即時に従う（共有キャッシュに置かない）。デモは従来どおり
  res.setHeader('Cache-Control', env.STARCONNECT_ENABLED === 'true' ? 'private, no-store' : 'public, max-age=0, s-maxage=60');
  res.end(out.html);
}

export default function handler(req, res) { return handleShare(req, res); }

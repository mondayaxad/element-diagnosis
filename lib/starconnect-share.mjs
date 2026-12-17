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
const LINK_LABEL = { x: 'X', instagram: 'Instagram', youtube: 'YouTube', twitch: 'Twitch', hoyolab: 'HoYoLAB', blog: 'ブログ・サイト' };
const SNS_HOSTS = { x: ['x.com', 'twitter.com'], instagram: ['instagram.com'], youtube: ['youtube.com', 'youtu.be'], twitch: ['twitch.tv'], hoyolab: ['hoyolab.com'] };
const SNS_BASE = { x: 'https://x.com/', instagram: 'https://www.instagram.com/', youtube: 'https://www.youtube.com/@', twitch: 'https://www.twitch.tv/' };
// 本人が入れたリンク：https の URL（種類ごとの決まったサイト）か、@ユーザー名。それ以外は出さない（画面の snsUrl と同じ決まり）
export function snsUrl(kind, v) {
  v = String(v || '').trim(); if (!v || !LINK_LABEL[kind]) return '';
  if (/^https:\/\//i.test(v)) {
    let host = ''; try { host = new URL(v).hostname.replace(/^(www|m)\./, '').toLowerCase(); } catch (e) { return ''; }
    const ok = SNS_HOSTS[kind] ? SNS_HOSTS[kind].some((h) => host === h || host.endsWith('.' + h)) : true;
    return ok ? v.slice(0, 200) : '';
  }
  const id = v.replace(/^@/, '');
  if (!SNS_BASE[kind] || !/^[A-Za-z0-9_.-]{1,30}$/.test(id)) return '';
  return SNS_BASE[kind] + id;
}
function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

export async function loadPublicProfile({ env, fetchImpl, host, slug }) {
  if (env.STARCONNECT_ENABLED !== 'true' || !SLUG_RE.test(String(slug || ''))) return null;
  const guard = requireServerEnv(env, { host, admin: true, user: false, stripe: false });
  if (!guard.ok) return null;
  const row = (await CP.selectRows(fetchImpl, guard, `sc_profiles?slug=eq.${slug}&published=is.true&select=${COLS}`))[0];
  if (!row) return null;
  const pp = C.publicProfile(miniState([row], {}), row.id, null);
  if (!pp) return null;
  return publicView(pp, row);
}
// 公開ページに出す形（本人が公開を選んだ項目だけ。publicProfile を通した後の値から作る）
export function publicView(pp, row) {
  const has = (b) => (pp.blocks || []).indexOf(b) >= 0;
  const wg = C.welcomeGroups(pp);
  const d = pp.diagnosis && pp.diagnosis.label ? pp.diagnosis : null;
  return { slug: row.slug, name: pp.name, headline: pp.headline || '', about: pp.about || '', oshi: pp.oshi || [], playstyle: pp.playstyle || [], hours: pp.hours || '', elements: pp.elements || [],
    play: C.playOf(pp), ar: pp.ar || '', platform: pp.platform || '', vc: pp.vc || '',
    battle: has('battle') ? (pp.battle || []).map((b) => (C.battleById(b) || {}).label).filter(Boolean) : [],
    welcome: has('welcome') ? { open: wg.open, later: wg.later, notes: wg.notes } : { open: [], later: [], notes: [] },
    genderPref: pp.genderPref ? (C.GENDER_PREFS[pp.genderPref] || '') : '',
    links: (pp.links || []).map((l) => ({ kind: l && l.kind, url: snsUrl(l && l.kind, l && (l.handle || l.url)) })).filter((l) => l.url).slice(0, 6),
    diagnosis: d ? d.label : '',
    diag: d ? { label: d.label, element: d.element || '', weapon: d.weapon || '', nation: d.nation || '',
      params: C.PARAM_FIVE.filter((k) => d.params && d.params[k] >= 1 && d.params[k] <= 5).map((k) => ({ name: C.PARAM_SHOW[k].name, left: C.PARAM_SHOW[k].left, right: C.PARAM_SHOW[k].right, level: d.params[k] })) } : null,
    // v6.1：私について（プロフィールタグは本人が「ページに表示」を選んだ時だけ publicProfile が渡す）・本人が公開した年代と性別・飾った邪眼
    ptags: (pp.ptags || []).slice(0, C.PTAG_MAX), age: pp.age || '', gender: pp.gender || '',
    jagan: pp.jagan && pp.jagan.label ? { label: pp.jagan.label, element: pp.jagan.element || '' } : null,
    xUrl: row.x_url || '', publicVersion: row.public_version || 1,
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
    ...(p.hasCard ? ['<meta property="og:image:width" content="800">', '<meta property="og:image:height" content="450">'] : []),
    `<meta property="og:image:alt" content="${esc(p.hasCard ? p.name + 'さんのプロフィールカード' : '元素診断')}">`,
    '<meta name="twitter:card" content="summary_large_image">', `<meta name="twitter:title" content="${esc(title)}">`, `<meta name="twitter:description" content="${esc(description)}">`, `<meta name="twitter:image" content="${esc(ogImage)}">`,
    `<meta name="twitter:image:alt" content="${esc(p.hasCard ? p.name + 'さんのプロフィールカード' : '元素診断')}">`,
  ].join('\n');
  const dl = (rows) => rows.filter((r) => r[1]).map((r) => `<dt>${esc(r[0])}</dt><dd>${r[1]}</dd>`).join('');
  const w = (p && p.welcome) || { open: [], later: [], notes: [] };
  // v6.1 S9：機器の可否と初対面の希望を一文に。「VCは仲良くなってから」を優先し、交流欄と声のかけ方で矛盾させない
  const vcLine = (q, ww) => {
    const later = (ww.later || []).some((x) => /^VC/.test(String(x)));
    const no = !q.vc || /なし/.test(q.vc);
    if (later) return esc('VCは仲良くなってから' + (no ? '' : '（' + String(q.vc).replace(/^VC\s*/, '') + '）'));
    return q.vc ? esc(q.vc) : '';
  };
  const together = notFound ? '' : dl([['活動時間', p.hours ? esc(p.hours) : ''], ['遊び方', (p.playstyle || []).length ? tags(p.playstyle) : ''], ['好きな遊び', (p.play || []).length ? tags(p.play) : ''], ['戦い方', (p.battle || []).length ? tags(p.battle) : ''],
    ['プレイ環境', p.platform ? esc(p.platform) : ''], ['冒険ランク', p.ar ? esc(p.ar) : ''], ['VC', vcLine(p, w)]]);
  const talk = notFound ? '' : dl([['気軽にどうぞ', w.open.length ? tags(w.open) : ''], ['仲良くなってから', w.later.length ? tags(w.later) : ''], ['交流したい相手', p.genderPref ? esc(p.genderPref) : '']]) ;
  const links = notFound ? [] : (p.links || []).concat(p.xUrl && !(p.links || []).some((l) => l.kind === 'x') ? [{ kind: 'x', url: p.xUrl }] : []);
  const dg = notFound ? null : p.diag;
  const pt = notFound ? [] : (p.ptags || []);
  const ptHtml = pt.length ? `<p class="pt">${tags(pt.slice(0, 3).map((t) => '#' + t))}</p>` + (pt.length > 3 ? `<details class="more"><summary>ほか${pt.length - 3}件</summary><p class="pt">${tags(pt.slice(3).map((t) => '#' + t))}</p></details>` : '') : '';
  const self = notFound ? '' : dl([['年代', p.age ? esc(p.age) : ''], ['性別', p.gender ? esc(p.gender) : '']]);
  const journey = notFound ? '' : dl([['好きなキャラ', (p.oshi || []).length ? tags(p.oshi) : ''], ['好きな元素', (p.elements || []).length ? tags(p.elements) : '']]);
  const hasMe = !notFound && (dg || p.diagnosis || p.jagan);
  // v6.1 §3.1：本人のこと → 私について → 交流 → 私の旅（カード・推し・時間と遊び方）→ 私らしさ。アプリの本人ページ（renderProfile）と同じ順
  const body = notFound ? '<p>このページは現在公開されていません。</p>' :
    `<header class="hd"><h1>${esc(p.name)}</h1>${p.headline ? `<p class="h pre">${esc(p.headline)}</p>` : ''}` +
    (links.length ? `<p class="lk">${links.map((l) => `<a href="${esc(l.url)}" rel="noopener nofollow ugc" target="_blank">${esc(LINK_LABEL[l.kind] || 'リンク')}</a>`).join('')}</p>` : '') + `</header>` +
    (p.about || ptHtml || self ? `<section><h2>私について</h2>${p.about ? `<p class="pre">${esc(p.about)}</p>` : ''}${ptHtml}${self ? `<dl>${self}</dl>` : ''}</section>` : '') +
    `<section><h2>交流</h2>${talk ? `<dl>${talk}</dl>` : ''}${w.notes.map((n) => `<p class="n">${esc(n)}</p>`).join('')}` +
    `<p class="acts"><a class="b main" href="/seien#/p/${esc(encodeURIComponent(p.slug))}">この人と交流する<small>ログインしてハート・スターを送る</small></a></p></section>` +
    `<section><h2>私の旅</h2>` + (p.hasCard ? `<img class="card" src="/t/${esc(p.slug)}/card?v=${esc(p.publicVersion)}" alt="${esc(p.name)}さんのプロフィールカード" width="800" height="450">` : '') +
    (journey ? `<dl>${journey}</dl>` : '') + (together ? `<dl class="sp">${together}</dl>` : '') + `</section>` +
    (hasMe ? `<section><h2>私らしさ</h2>` +
      (dg || p.diagnosis ? `<p class="dg"><span class="k">元素診断</span><b>${esc(dg ? dg.label : p.diagnosis)}</b>${dg && (dg.element || dg.weapon || dg.nation) ? `<span class="m">${esc([dg.element ? dg.element + '元素' : '', dg.weapon, dg.nation].filter(Boolean).join('・'))}</span>` : ''}</p>` +
        (dg && dg.params.length ? `<ul class="pm">${dg.params.slice(0, 2).map((x) => `<li><span>${esc(x.name)}</span><i style="--v:${(x.level - 1) * 25}%"></i><small>${esc(x.left)}｜${esc(x.right)}</small></li>`).join('')}</ul>` +
          (dg.params.length > 2 ? `<details class="more"><summary>もっと見る</summary><ul class="pm">${dg.params.slice(2).map((x) => `<li><span>${esc(x.name)}</span><i style="--v:${(x.level - 1) * 25}%"></i><small>${esc(x.left)}｜${esc(x.right)}</small></li>`).join('')}</ul></details>` : '') : '') +
        `<a class="b" href="/">自分の元素も調べる（無料）</a>` : '') +
      (p.jagan ? `<p class="dg"><span class="k">邪眼診断</span><b>${esc(p.jagan.label)}</b></p><a class="b" href="/jagan/">自分も邪眼診断を受ける（無料）</a>` : '') + `</section>` : '') +
    `<p class="mine"><a href="/traveler?from=t">自分も無料でカードを作る</a>${hasMe ? '' : '・<a href="/">自分のタイプを知る</a>'}</p>`;
  return `<!DOCTYPE html>
<html lang="ja"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex, nofollow"><title>${esc(title)}</title><meta name="description" content="${esc(description)}">
${og}
<style>:root{color-scheme:dark}body{margin:0;background:#0b141c;color:#e8eef3;font-family:"Noto Sans JP",system-ui,sans-serif;line-height:1.7}main{max-width:640px;margin:0 auto;padding:32px 16px 64px}
h1{font-size:24px;margin:0 0 4px}.card{display:block;width:100%;height:auto;border-radius:12px;border:1px solid rgba(255,255,255,.12);margin:0 0 16px}.h{opacity:.85;margin:0 0 16px}section{border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:14px;margin:0 0 12px}h2{font-size:15px;margin:0 0 8px}
.pre{white-space:pre-wrap;overflow-wrap:anywhere}dl{display:grid;grid-template-columns:6em 1fr;gap:6px 10px;margin:0}dt{opacity:.7;font-size:13px}dd{margin:0}.t{display:inline-block;padding:2px 8px;margin:2px;border:1px solid rgba(255,255,255,.2);border-radius:999px;font-size:12px}
a{color:#9cc8f0}.b{display:block;text-align:center;padding:12px;border:1px solid rgba(156,200,240,.5);border-radius:10px;text-decoration:none;margin-top:8px}.b.main{background:#9cc8f0;color:#0b141c;font-weight:600}.hd{margin:0 0 16px}.hd .lk a{margin-right:12px}.pt{margin:8px 0 0}details.more summary{cursor:pointer;font-size:13px;opacity:.8;margin-top:6px}dl.sp{margin-top:10px}.mine{text-align:center;font-size:13px;opacity:.85;margin:18px 0}.b small{display:block;font-size:11px;font-weight:400;opacity:.8}.acts{margin:4px 0 14px}.n{margin:6px 0 0;font-size:13px;opacity:.85}.lk{display:flex;flex-wrap:wrap;gap:8px;margin:0}.lk a{padding:6px 12px;border:1px solid rgba(156,200,240,.4);border-radius:999px;text-decoration:none;font-size:13px}.dg{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;margin:0 0 8px}.dg .k{font-size:12px;opacity:.7}.dg b{font-size:18px}.dg .m{font-size:13px;opacity:.8}.pm{list-style:none;margin:0 0 6px;padding:0;display:grid;gap:8px}.pm li{display:grid;grid-template-columns:6.5em 1fr;gap:2px 10px;align-items:center;font-size:13px}.pm i{display:block;height:6px;border-radius:3px;background:linear-gradient(90deg,#9cc8f0 var(--v),rgba(255,255,255,.12) var(--v))}.pm small{grid-column:2;font-size:11px;opacity:.7}footer{margin-top:24px;font-size:13px;opacity:.8}</style>
</head><body><main>${body}<footer><a href="/">元素診断（ETI）トップへ</a></footer></main></body></html>`;
}

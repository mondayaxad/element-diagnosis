// lib/starconnect-share.mjs — スターコネクトの公開プロフィール /t/:slug（旗 STARCONNECT_ENABLED=true の時だけ）。
//   ・sc_profiles の「公開している」行だけを、seien-core の公開の射影（publicProfile）で表に出す。非公開・存在しない相手は 404。
//   ・OGP は名前とひとことだけ（年齢・性別・診断の数値・X 以外の連絡先は出さない）。画像は本人が保存したプロフィールカード（/t/:slug/card）、無ければサイト共通の画像。
//   ・検索には出さない（noindex）。ハート・スターはログインしてマイページの「つながり」から。
import { withPublicIds, profileFilter } from './starconnect-public-id.mjs';
import { createRequire } from 'node:module';
import { miniState } from './starconnect.mjs';
import { withXHolds } from './starconnect-moderation.mjs';
import { mediaStore, MEDIA_PATH_RE } from './starconnect-media.mjs';

const require = createRequire(import.meta.url);
const C = require('../js/seien-core.js');
const MOTIF = require('../js/sc-motifs.js');
const MM = require('../js/sc-mirror.js');
const ELM = require('../js/sc-elements.js');
const VOICE = require('../js/sc-type-voice.js');   // 35タイプのひと目ラベルと紹介文（アプリと同じ）
const TDATA = require('../js/traveler-data.js');   // タイプ名 → 35タイプのコード（タイプ解説・タイプ別レポートの入口）   // MY MIRROR（アプリと同じ部品）   // 追補v2 §6：好きなキャラはキャラごとのモチーフ
const CP = require('./complete-payment.js');
const { requireServerEnv } = require('./server-env.js');

const SLUG_RE = /^[a-z0-9-]{3,32}$/;
const COLS = 'id,owner_user_id,slug,name,body,x_url,published,listed,pair_visibility,pair_consent_at,public_version,card_image_path,updated_at';
const OG_IMAGE = '/assets/ogp/ogp-top-20261009.jpg?v=20261027';
const LINK_LABEL = { x: 'X', instagram: 'Instagram', youtube: 'YouTube', twitch: 'Twitch', hoyolab: 'HoYoLAB', blog: 'Web' };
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
  const sel = (q) => CP.selectRows(fetchImpl, guard, q), f = await profileFilter(sel, slug);
  const row = f && (await sel(`sc_profiles?${f}&published=is.true&select=${COLS}`))[0];
  if (!row) return null;
  await withPublicIds(sel, [row]);
  await withXHolds((q) => CP.selectRows(fetchImpl, guard, q), [row]);   // 運営が止めている X は出さない
  const pp = C.publicProfile(miniState([row], {}), row.id, null);
  if (!pp) return null;
  const v = publicView(pp, row);
  v.pid = row.pid;   // 正規の URL に使う短い ID（まだ無ければ旧 URL のまま）
  v.reactions = await reactionCounts({ guard, fetchImpl, id: row.id, vis: v.reactVis });
  return v;
}
// v6.2：公開ページの反応の人数（非公開は数えない）。取得に失敗した種類は null（0 と表示しない）
async function reactionCounts({ guard, fetchImpl, id, vis }) {
  const out = {};
  for (const k of C.REACT_KINDS) {
    if (vis[k] === 'private') { out[k] = { vis: 'private' }; continue; }
    try {
      const res = await fetchImpl(`${guard.supabaseUrl}/rest/v1/rpc/sc_reaction_public`, { method: 'POST', headers: { ...guard.adminHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ p_target: id, p_kind: k, p_names: 0 }) });
      const j = res.ok ? await res.json() : null;
      out[k] = j && typeof j.count === 'number' ? { vis: vis[k], count: j.count } : { vis: vis[k], count: null };
    } catch { out[k] = { vis: vis[k], count: null }; }
  }
  return out;
}
// 公開ページに出す形（本人が公開を選んだ項目だけ。publicProfile を通した後の値から作る）
// /t/ を見る人（ログインの有無が分からない・本人の購入状態は出さない）へは、35タイプ共通のタイプ別レポートだけ（個人の解析レポートは売らない）
function typeCodeOf(label) { let hit = ''; Object.keys(TDATA.TYPES || {}).forEach((k) => { if (!hit && TDATA.TYPES[k] && TDATA.TYPES[k].name === label) hit = k; }); return /^[A-Z]{4}$/.test(hit) ? hit : ''; }
// タイプ解説への入口は、5つの傾向の下に小さく（12/23 運営者の指示）
function typeRead(label) {
  const code = typeCodeOf(label);
  return code ? `<p class="n s"><a href="/type/${code.toLowerCase()}">${esc(label)}のタイプ解説を読む</a></p>` : '';
}
function typeCta(label) {
  const code = typeCodeOf(label); if (!code) return '';
  const u = '/type/' + code.toLowerCase();
  return `<a class="b tb" href="${u}?src=sc_type_guest#report">タイプ別レポートを購入<em>税込 ¥1,000</em></a>`;
}
export function publicView(pp, row) {
  const has = (b) => (pp.blocks || []).indexOf(b) >= 0;
  // 追補v2 §3：証とパラメータがそろった時だけ（タイプ名だけ・傾向だけは出さない）
  const d = C.selfCardOf(pp.diagnosis) ? pp.diagnosis : null;
  return { slug: row.slug, name: pp.name, headline: pp.headline || '', about: pp.about || '', oshi: pp.oshi || [], playstyle: pp.playstyle || [], hours: pp.hours || '', elements: pp.elements || [],
    play: C.playOf(pp), ar: pp.ar || '', platform: pp.platform || '', vc: pp.vc || '',
    battle: (pp.battle || []).map((b) => (C.battleById(b) || {}).label).filter(Boolean),   // v6.3：アプリと同じく「好きな元素・戦い方」に出す
    // 交流A案：アプリと同じ4つのまとまり。交流の欄を出さない人も、カードの VC と交流したい相手は同じ形で（X の投稿文・OGP には入れない）
    interaction: C.interactionGroups(has('welcome') ? pp : { vc: pp.vc, genderPref: pp.genderPref }),
    links: (pp.links || []).map((l) => ({ kind: l && l.kind, url: snsUrl(l && l.kind, l && (l.handle || l.url)) })).filter((l) => l.url).slice(0, 6),
    diagnosis: d ? d.label : '',
    // MY MIRROR：診断の表示と一緒（同じ記録・同じ公開の設定）。形を確かめた値だけ
    mirror: d ? MM.clean(d.mirror) : null,
    diag: d ? { label: d.label, element: d.element || '', weapon: d.weapon || '', nation: d.nation || '',
      tier: ['diagnosed', 'analyzed', 'complete'].indexOf(d.tier) >= 0 ? d.tier : 'diagnosed',   // 証の段階（私の記録と同じ購入状態からサーバーが決めた値）
      params: C.PARAM_FIVE.filter((k) => d.params && d.params[k] >= 1 && d.params[k] <= 5).map((k) => ({ name: C.PARAM_SHOW[k].name, left: C.PARAM_SHOW[k].left, right: C.PARAM_SHOW[k].right, level: d.params[k] })) } : null,
    // v6.1：私について（プロフィールタグは本人が「ページに表示」を選んだ時だけ publicProfile が渡す）・本人が公開した年代と性別・飾った邪眼
    // 追補v2 §5（/t/ とプレビューの一致）：お気に入り編成。アプリと同じく出すと決めた編成だけ・メインを先頭・最大3つ。駒は武器×元素の紋章
    parties: has('party') ? (pp.parties || []).filter((x) => x && x.show !== false).sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0)).slice(0, C.PARTY_MAX).map((x) => ({
      name: String(x.name || ''), main: !!x.main, lead: String(x.lead || ''), note: String(x.note || ''),
      members: (x.members || []).filter((n) => C.charOf(n)).slice(0, 4), tags: (x.tags || []).map((t) => (C.battleById(t) || {}).label).filter(Boolean) })).filter((x) => x.members.length) : [],
    games: C.cleanGames(pp.games),   // 追補v2 §5：ほかに好きなゲーム（無ければ項目ごと出さない）
    ptags: (pp.ptags || []).slice(0, C.PTAG_MAX), age: pp.age || '', gender: pp.gender || '', mbti: pp.mbti || '',
    // v6.3：タグを選んでいない人は好きなもの（原神の遊び方を除く）を同じ並びに。好きなキャラの理由・プレイ情報・出会いたい仲間・大切にしていること
    likes: (pp.likes || []).map(C.likeName).filter((l) => C.playOf(pp).indexOf(l) < 0 && l !== '朝型' && l !== '夜型').slice(0, C.PTAG_MAX),
    oshiNotes: pp.oshiNotes || {}, worldLevel: pp.worldLevel || '', server: pp.server || '', since: pp.since || '', lookingFor: pp.lookingFor || [],
    care: has('values') ? ((pp.values || []).filter((v) => v && v.q === '大切にしていること' && v.show !== false)[0] || { a: '' }).a.split('・').map((x) => x.trim()).filter(Boolean) : [],
    // 追補v2 §3：邪眼は公開用パラメータが定義されるまで出さない（証だけの表示はしない）
    jagan: C.jaganCardOf(pp.jagan),
    publicVersion: row.public_version || 1,
    // v6.2：交流の表示の設定（人数と名前は別に数える）・交流のお休み（送信の入口を出さない）
    reactVis: pp.reactVis || C.reactVisOf({}), resting: !!(pp.mood && pp.mood.key === 'rest'),
    hasCard: MEDIA_PATH_RE.test(row.card_image_path || '') };
}

// /t/:slug/card：公開している人のプロフィールカードの画像（X などのプレビュー用）。公開していない・カードが無い人は null
export async function loadPublicCard({ env, fetchImpl, host, slug }) {
  if (env.STARCONNECT_ENABLED !== 'true' || !SLUG_RE.test(String(slug || ''))) return null;
  const guard = requireServerEnv(env, { host, admin: true, user: false, stripe: false });
  if (!guard.ok) return null;
  const sel = (q) => CP.selectRows(fetchImpl, guard, q), f = await profileFilter(sel, slug);
  const row = f && (await sel(`sc_profiles?${f}&published=is.true&select=card_image_path`))[0];
  if (!row || !MEDIA_PATH_RE.test(row.card_image_path || '')) return null;
  return mediaStore(guard, fetchImpl).get(row.card_image_path);
}

export function renderPublicProfile(p, origin) {
  const notFound = !p;
  const urlId = notFound ? '' : p.pid || p.slug;   // 新旧どちらの URL で開いても、正規の URL と画像は短い ID
  const title = notFound ? '公開されていません｜元素診断' : `${p.name}さんの旅人ページ｜元素診断`;
  const lead = notFound ? '' : String(p.about || p.headline || '').replace(/\s+/g, ' ').trim();
  const description = notFound ? 'このページは公開されていません。' : (lead ? (lead.length > 90 ? lead.slice(0, 89) + '…' : lead) : `${p.name}さんの自己紹介ページです。`);
  const tags = (a) => a.map((x) => `<span class="t">${esc(x)}</span>`).join('');
  const ogImage = notFound ? '' : p.hasCard ? `${origin}/t/${urlId}/card?v=${p.publicVersion}` : origin + OG_IMAGE;
  const og = notFound ? '' : [
    '<meta property="og:type" content="profile">', `<meta property="og:title" content="${esc(title)}">`, `<meta property="og:description" content="${esc(description)}">`,
    `<link rel="canonical" href="${esc(origin + '/t/' + urlId)}">`, `<meta property="og:url" content="${esc(origin + '/t/' + urlId)}">`, `<meta property="og:image" content="${esc(ogImage)}">`,
    ...(p.hasCard ? ['<meta property="og:image:width" content="800">', '<meta property="og:image:height" content="450">'] : []),
    `<meta property="og:image:alt" content="${esc(p.hasCard ? p.name + 'さんのプロフィールカード' : '元素診断')}">`,
    '<meta name="twitter:card" content="summary_large_image">', `<meta name="twitter:title" content="${esc(title)}">`, `<meta name="twitter:description" content="${esc(description)}">`, `<meta name="twitter:image" content="${esc(ogImage)}">`,
    `<meta name="twitter:image:alt" content="${esc(p.hasCard ? p.name + 'さんのプロフィールカード' : '元素診断')}">`,
  ].join('\n');
  const dl = (rows) => rows.filter((r) => r[1]).map((r) => `<dt>${esc(r[0])}</dt><dd>${r[1]}</dd>`).join('');
  // 交流A案：4つのまとまり（アプリの igHtml と同じ並び・同じ言葉）。VC はカードの設定と合わせて1つだけ
  const IGI = { open: '<path d="M5 12.5l4.2 4L19 7"/>', cond: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', avoid: '<circle cx="12" cy="12" r="8.5"/><path d="M8 12h8"/>', care: '<path d="M12 3.5l7 3v5.2c0 4.3-3 7.4-7 8.8-4-1.4-7-4.5-7-8.8V6.5z"/>' };
  const ig = notFound ? null : (p.interaction || { groups: [], pref: '', extra: '' });
  const talk = !ig || C.interactionIsEmpty(ig) ? '' : `<div class="ig">${ig.groups.map((g) => `<div class="ig-g ig-${g.k}"><p class="ig-h"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IGI[g.k]}</svg><span>${esc(g.title)}</span></p>` +
    (g.chips.length ? `<ul class="ig-c">${g.chips.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : '') + (g.note ? `<p class="ig-n">${esc(g.note)}</p>` : '') + `</div>`).join('')}` +
    (ig.pref ? `<p class="ig-pref"><span>交流したい相手</span>${esc(ig.pref)}</p>` : '') + (ig.extra ? `<p class="ig-x">${esc(ig.extra)}</p>` : '') + `</div>`;
  const links = notFound ? [] : (p.links || []);   // X も publicProfile を通った後のリンクだけ
  const dg = notFound ? null : p.diag;
  // v6.3：タグはアイコン付きの枠（# は付けない）。アプリと同じく最初の数件＋ほか
  const pt = notFound ? [] : ((p.ptags || []).length ? p.ptags : (p.likes || []));
  const PN = C.PTAG_COLLAPSED;
  const ptHtml = pt.length ? `<p class="pt">${tags(pt.slice(0, PN))}</p>` + (pt.length > PN ? `<details class="more"><summary>ほか${pt.length - PN}件</summary><p class="pt">${tags(pt.slice(PN))}</p></details>` : '') : '';
  const aboutTxt = notFound ? '' : (p.about || '');   // v6.4：短い自己紹介（headline）は名前の下
  const GM = { '女性': '♀', '男性': '♂' }, pg = notFound ? '' : C.genderOf(p.gender);
  const agl = notFound ? '' : [p.age && !C.ageMinor(p.age) ? C.ageShort(p.age) : '', pg ? GM[pg] || pg : '', p.mbti || ''].filter(Boolean).join(' / ');
  // v6.4：名前と理由を一枚の札に。左の細い線はキャラの元素の色（アプリと同じ）
  // 12/23 決定版：名前の色はキャラの元素（アプリの暗い配色と同じ値）。決まらない名前は本文の色
  const FCOL = { pyro: '#FFA58F', hydro: '#93C4FF', cryo: '#96DBFF', electro: '#CCB0FF', anemo: '#87E0CF', geo: '#EFCC87', dendro: '#94E2AD' };
  const favHtml = notFound || !(p.oshi || []).length ? '' : `<h3>好きなキャラ</h3><ul class="fv">${p.oshi.slice(0, 3).map((n) => { const ch = C.charOf(n), col = ch && FCOL[ch.el] ? FCOL[ch.el] : ''; const ic = MOTIF.srcOf(n) || (col ? `/assets/traveler/icons/${ch.el}.webp` : '/assets/traveler/marks/plain.webp'); return `<li${col ? ` style="--c:${col}"` : ' class="plain"'}><img src="${ic}" alt="" width="56" height="56"><div><span class="t">${esc(n)}</span>${p.oshiNotes && p.oshiNotes[n] ? `<p class="pre">${esc(p.oshiNotes[n])}</p>` : ''}</div></li>`; }).join('')}</ul>`;
  const elbHtml = notFound || !((p.elements || []).length || (p.battle || []).length) ? '' : `<h3>好きな元素・戦い方</h3><p>${tags((p.elements || []).concat(p.battle || []))}</p>`;
  const basic = notFound ? '' : dl([['冒険ランク', p.ar ? esc('AR ' + p.ar) : ''], ['世界ランク', p.worldLevel ? esc('WL ' + String(p.worldLevel).replace(/^WL\s*/i, '')) : ''], ['活動時間', p.hours ? esc(p.hours) : ''],
    ['プレイ環境', p.platform ? esc(String(p.platform).replace(/・/g, ' / ')) : ''], ['サーバー', p.server ? esc(p.server) : ''], ['プレイ歴', p.since ? esc(p.since) : '']]);
  const playHtml = notFound || !((p.play || []).length || (p.playstyle || []).length || (p.lookingFor || []).length) ? '' : `<h3>原神で好きなこと・旅の楽しみ方</h3>${(p.play || []).length || (p.playstyle || []).length ? `<p>${tags((p.play || []).length ? p.play : p.playstyle)}</p>` : ''}${(p.lookingFor || []).length ? `<p class="n s">出会いたい仲間</p><p>${tags(p.lookingFor)}</p>` : ''}`;
  // 武器紋章：アプリ（js/seien-app.js の piece）と同じ素材・同じ元素色。主軸は昇格版の紋章
  const PCOL = { pyro: '#f98a41', geo: '#edb62e', hydro: '#03e6fd', dendro: '#4acc77', cryo: '#68e1f7', anemo: '#4dd8ca', electro: '#9f59c4' };
  const pcs = (n, lead) => { const c = C.charOf(n); if (!c) return ''; const up = lead === n; return `<li${up ? ' class="up"' : ''}><span class="pc" role="img" aria-label="${esc(C.WEAPONS[c.weapon] || '')}${up ? '・編成の主軸' : ''}" style="--ec:${PCOL[c.el] || '#c9d3da'};--pi:url(/assets/seien/pieces/${up ? 'lead-' : ''}${c.weapon}.webp)"></span><b>${esc(n)}</b></li>`; };
  const partyHtml = notFound || !(p.parties || []).length ? '' : `<h3>お気に入り編成</h3>` + p.parties.map((x) => `<div class="pty">${x.name || x.main ? `<p class="pty-h"><b>${esc(x.name || '編成')}</b>${x.main ? '<span class="t">メイン</span>' : ''}</p>` : ''}<ul class="pms">${x.members.map((n) => pcs(n, x.lead)).join('')}</ul>${x.note ? `<p class="n">${esc(x.note)}</p>` : ''}${x.tags.length ? `<p>${tags(x.tags)}</p>` : ''}</div>`).join('');
  const journey = favHtml + elbHtml + (basic ? `<h3>プレイ情報</h3><dl>${basic}</dl>` : '') + partyHtml + playHtml;
  const vo = notFound || !dg ? null : VOICE.of(Object.keys(TDATA.TYPES).find((c) => TDATA.TYPES[c].name === dg.label));
  const hasMe = !notFound && !!dg;
  // v6.2 §3②：反応の人数（押すと一覧だけ。送信は別の行）。件数のみは一覧を開けない。非公開は出さない。取得失敗は 0 にしない
  const RX = { heart: '共感', star: '仲良くしたい', mate: '旅の仲間' };
  const rx = notFound ? {} : (p.reactions || {});
  const rxItems = notFound ? [] : C.REACT_KINDS.filter((k) => rx[k] && rx[k].vis !== 'private').map((k) => {
    const x = rx[k];
    if (x.count == null) return `<li><span>${RX[k]}</span><a class="rl" href="">人数を読み込めませんでした・再読み込み</a></li>`;
    if (x.vis === 'count' || !x.count) return `<li><span>${RX[k]} <b>${x.count}</b></span>${x.vis === 'count' ? '<small>件数のみ公開</small>' : ''}</li>`;
    return `<li><button type="button" class="rxb" data-k="${k}" aria-expanded="false"><span>${RX[k]} <b>${x.count}</b></span><small>一覧を見る</small></button><div class="rxl" data-l="${k}" hidden></div></li>`;
  });
  const rxHtml = rxItems.length ? `<ul class="rx">${rxItems.join('')}</ul>` : '';
  const sendTo = notFound ? '' : `/seien#/p/${esc(encodeURIComponent(p.slug))}`;
  // v6.1 §3.1：本人のこと → 私について → 交流 → 私の旅（カード・推し・時間と遊び方）→ 私らしさ。アプリの本人ページ（renderProfile）と同じ順
  const body = notFound ? '<p>このページは現在公開されていません。</p>' :
    `<header class="hd"><h1>${esc(p.name)}</h1>${vo ? `<p class="vr">${ELM.svg(vo.el)}<span class="vb" style="--c:${FCOL[vo.el]}">${esc(vo.label)}</span></p>` : ''}${agl || (dg && !vo) ? `<p class="h">${esc([dg && !vo ? dg.label : '', agl].filter(Boolean).join(' · '))}</p>` : ''}` +
    (p.headline ? `<p class="bio pre">${esc(p.headline)}</p>` : '') +
    (links.length ? `<p class="lk">${links.map((l) => `<a href="${esc(l.url)}" rel="noopener nofollow ugc" target="_blank">${esc(LINK_LABEL[l.kind] || 'リンク')}</a>`).join('')}</p>` : '') + `</header>` +
    (aboutTxt || ptHtml || (p.games || []).length ? `<section><h2>私について</h2>${aboutTxt ? `<p class="pre">${esc(aboutTxt)}</p>` : ''}${ptHtml}` +
      ((p.games || []).length ? `<h3>ほかに好きなゲーム</h3><p class="pt">${tags(p.games)}</p>` : '') + `</section>` : '') +
    `<section><h2>交流</h2>${talk}` + rxHtml +
    (p.resting ? `<p class="n">現在は交流をお休みしています。</p>` :
      `<p class="acts two"><a class="b" href="${sendTo}">共感する</a><a class="b" href="${sendTo}">仲良くしたい</a></p><p class="n s">ログインすると、相手のページで送る前に内容を確かめられます。自動では送りません。</p>`) + `</section>` +
    (p.hasCard || journey ? `<section><h2>私の旅</h2>` + (p.hasCard ? `<img class="card" src="/t/${esc(urlId)}/card?v=${esc(p.publicVersion)}" alt="${esc(p.name)}さんのプロフィールカード" width="800" height="450">` : '') +
    journey + `</section>` : '') +
    // 追補v2 §3：証（正式な元素の証）と同じ記録の5つの傾向を1枚に。そろわない時は本人の未診断状態と、見る人の無料診断への入口だけ
    `<section><h2>私らしさ</h2>` + (dg ? `<div class="sc1"><p class="dg"><img class="em" src="${esc(C.emblemPath('element', dg.element, dg.tier).replace(/^\/?/, '/'))}" alt="${esc(dg.element)}の元素の証" width="56" height="56"><span><span class="k">元素診断</span><b>${esc(dg.label)}</b>` +
        `<span class="m">${esc([dg.element ? dg.element + '元素' : '', dg.weapon, dg.nation].filter(Boolean).join('・'))}</span></span></p>${vo ? `<p>${esc(vo.about)}</p>` : ''}` + typeCta(dg.label) +
        // MY MIRROR：ELEMENT TYPE の枠の中（区切り線だけ）。押すと MIRROR AWAKENING。見る人の購入の案内は出さない＝本人の紋章は見る人の購入で覚醒しない
        (p.mirror ? `<hr class="mm-sep"><details class="mm-d">${MM.html(p.mirror, { as: 'summary' })}${MM.awaken(p.mirror, { note: 'この紋章は' + p.name + 'さん本人の記録の段階です。' })}</details>` : '') + `</div>` +
        `<div class="sc1 sc1p"><ul class="pm" style="--el:${(C.ELEMENT_THEME[C.ELEMENT_KEYS[dg.element]] || {}).dark || '#9cc8f0'}">${dg.params.map((x) => `<li><span>${esc(x.name)}</span><i style="--v:${(x.level - 1) * 25}%"></i><small>${esc(x.left)}｜${esc(x.right)}</small></li>`).join('')}</ul>` +
        `<p class="n s">元素診断の回答から、大まかな傾向を5段階で表示しています。</p>` + typeRead(dg.label) + `</div>` + `<a class="b" href="/">自分の元素も調べる（無料）</a>`
      : `<p class="n">${esc(p.name)}さんの診断結果は、まだ公開されていません。</p><a class="b" href="/">あなたは何元素？ 無料で元素診断する</a><a class="b" href="/jagan/">無料で邪眼診断する</a>`) + `</section>` +
    ((p.care || []).length ? `<section><h2>価値観</h2><p class="n s">大切にしていること</p><p>${tags(p.care)}</p></section>` : '') +
    `<p class="mine"><a href="/traveler?from=t">自分も無料でカードを作る</a>${hasMe ? '' : '・<a href="/">自分のタイプを知る</a>'}</p>`;
  return `<!DOCTYPE html>
<html lang="ja"><head><meta charset="UTF-8"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Noto+Serif+JP:wght@700&display=swap" rel="stylesheet"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex, nofollow"><title>${esc(title)}</title><link rel="stylesheet" href="/assets/seien/mirror.css"><meta name="description" content="${esc(description)}">
${og}
<style>:root{color-scheme:dark}body{margin:0;background:#0b141c;color:#e8eef3;font-family:"Noto Sans JP",system-ui,sans-serif;line-height:1.7}main{max-width:640px;margin:0 auto;padding:32px 16px 64px}
h1{font-size:24px;margin:0 0 4px}.card{display:block;width:100%;height:auto;border-radius:12px;border:1px solid rgba(255,255,255,.12);margin:0 0 16px}.h{opacity:.85;margin:0 0 16px}section{border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:14px;margin:0 0 12px}h2{font-size:15px;margin:0 0 8px}h3{font-size:13px;opacity:.75;margin:12px 0 6px}.fv{list-style:none;margin:0;padding:0;display:grid;gap:0}.fv li{display:grid;grid-template-columns:56px minmax(0,1fr);gap:16px;align-items:start}.fv img{width:56px;height:56px;margin-top:17px;object-fit:contain}.fv li.plain img{filter:brightness(1.6)}.fv li>div{box-sizing:border-box;min-height:91px;padding:16px 0;display:grid;align-content:center;gap:7px;border-bottom:1px solid rgba(255,255,255,.12)}.fv li:last-child>div{border-bottom:0}.fv .t{display:block;margin:0;padding:0;border:0;background:none;font-family:"Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif;font-weight:700;font-size:19px;line-height:1.4;overflow-wrap:anywhere;color:var(--c,inherit)}.fv p{margin:0;font-size:14.5px;line-height:1.65;opacity:.85;overflow-wrap:anywhere}
.pre{white-space:pre-wrap;overflow-wrap:anywhere}.ig{margin:4px 0 8px}.ig-g{padding:14px 0;border-top:1px solid rgba(255,255,255,.1)}.ig-g:first-child{border-top:0;padding-top:2px}.ig-h{display:flex;align-items:center;gap:10px;margin:0 0 10px;font-size:15px;font-weight:600}.ig-h svg{width:19px;height:19px;flex:none}.ig-open .ig-h svg{color:#9DD5BF}.ig-cond .ig-h svg{color:#B1C7CF}.ig-avoid .ig-h svg,.ig-care .ig-h svg{color:#D9B3A2}.ig-c{list-style:none;display:flex;flex-wrap:wrap;gap:8px;margin:0;padding:0 0 0 29px}.ig-c li{font-size:13.5px;line-height:1.4;padding:6px 14px;border-radius:999px;border:1px solid rgba(255,255,255,.24);overflow-wrap:anywhere}.ig-open .ig-c li{border-color:rgba(157,213,191,.6)}.ig-cond .ig-c li{border-color:rgba(177,199,207,.55)}.ig-avoid .ig-c li,.ig-care .ig-c li{border-color:rgba(217,179,162,.6)}.ig-n,.ig-x{margin:10px 0 0;font-size:13.5px;opacity:.85;white-space:pre-wrap;overflow-wrap:anywhere}.ig-n{padding-left:29px}.ig-pref{display:flex;flex-wrap:wrap;gap:4px 12px;margin:4px 0 0;padding-top:12px;border-top:1px solid rgba(255,255,255,.1);font-size:13px}.ig-pref span{opacity:.65}dl{display:grid;grid-template-columns:minmax(0,6em) minmax(0,1fr);gap:6px 10px;margin:0}dd{overflow-wrap:anywhere}dt{opacity:.7;font-size:13px}dd{margin:0}.t{display:inline-block;padding:2px 8px;margin:2px;border:1px solid rgba(255,255,255,.2);border-radius:999px;font-size:12px}
.rp{margin:28px 0 0;font-size:14px}.rp [hidden]{display:none!important}.rp .m:empty{display:none}.rp summary{min-height:44px;line-height:44px;opacity:.75;cursor:pointer}.rp form,.rp fieldset{display:grid;gap:10px;margin:0;padding:0;border:0}.rp legend{margin:0 0 8px}.rp fieldset label{display:flex;gap:10px;align-items:center;min-height:44px;padding:0 12px;border:1px solid rgba(255,255,255,.2);border-radius:10px}.rp textarea,.rp input:not([type=radio]){display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:10px;border:1px solid rgba(255,255,255,.35);border-radius:10px;background:#101d28;color:inherit;font:inherit;font-size:16px}.rp .hp{position:absolute;left:-9999px;width:1px!important}.rp button{background:none;color:inherit;font:inherit;width:100%;min-height:46px}.rp .ck fieldset label:not(:has(:checked)){display:none}
a{color:#9cc8f0}.vr{display:flex;align-items:center;gap:9px;margin:4px 0 8px}.vr svg{width:26px;height:26px;flex:none}.vb{display:inline-block;padding:2px 12px;border:1px solid var(--c);border-radius:999px;color:var(--c);font-size:13px;font-weight:700;line-height:1.6}.tl{margin:12px 0 0}.tb{display:flex!important;justify-content:space-between;gap:10px;text-align:left!important}.tb em{font-style:normal;opacity:.75;font-size:13px}.b{display:block;text-align:center;padding:12px;border:1px solid rgba(156,200,240,.5);border-radius:10px;text-decoration:none;margin-top:8px}.pty{border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:10px 12px;margin:8px 0}.pty-h{margin:0 0 6px}.pms{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;list-style:none;margin:0;padding:0}.pms li{text-align:center;min-width:0}.pms b{display:block;font-size:12px;font-weight:500;overflow-wrap:anywhere}.pms .pc{display:block;width:100%;max-width:46px;margin:0 auto;aspect-ratio:234/320;background:var(--ec);-webkit-mask:var(--pi) center bottom/contain no-repeat;mask:var(--pi) center bottom/contain no-repeat}.pms li.up .pc{filter:drop-shadow(0 0 6px var(--ec))}.sc1{border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:12px 14px}.sc1 .dg{display:flex;gap:12px;align-items:center}.sc1 .em{flex:none;width:56px;height:56px}.b.main{background:#9cc8f0;color:#0b141c;font-weight:600}.hd{margin:0 0 16px}.hd .lk a{margin-right:12px}.pt{margin:8px 0 0}details.more summary{cursor:pointer;font-size:13px;opacity:.8;margin-top:6px}dl.sp{margin-top:10px}.mine{text-align:center;font-size:13px;opacity:.85;margin:18px 0}.b small{display:block;font-size:11px;font-weight:400;opacity:.8}.acts{margin:4px 0 14px}.n{margin:6px 0 0;font-size:13px;opacity:.85}.lk{display:flex;flex-wrap:wrap;gap:8px;margin:0}.lk a{padding:6px 12px;border:1px solid rgba(156,200,240,.4);border-radius:999px;text-decoration:none;font-size:13px}.dg{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;margin:0 0 8px}.dg .k{font-size:12px;opacity:.7}.dg b{font-size:18px}.dg .m{font-size:13px;opacity:.8}.pm{list-style:none;margin:0 0 6px;padding:0;display:grid;gap:8px}.pm li{display:grid;grid-template-columns:6.5em 1fr;gap:2px 10px;align-items:center;font-size:13px}.pm i{position:relative;display:block;height:3px;margin:0 6px;border-radius:2px;background:rgba(255,255,255,.18)}.pm i::after{content:'';position:absolute;top:50%;left:var(--v);width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:2px;transform:rotate(45deg);background:var(--el,#9cc8f0)}.pm small{grid-column:2;font-size:11px;opacity:.7}footer{margin-top:24px;font-size:13px;opacity:.8}
.rx{list-style:none;margin:12px 0 0;padding:0;display:grid;gap:6px}.rx li{display:grid;gap:4px}.rx li>span,.rxb{display:flex;justify-content:space-between;align-items:center;min-height:44px;padding:0 12px;border:1px solid rgba(255,255,255,.12);border-radius:10px;font-size:14px}.rxb{width:100%;background:transparent;color:inherit;font:inherit;cursor:pointer;text-align:left}.rx b{font-size:16px;margin-left:4px}.rx small{font-size:12px;opacity:.75}.rxl{padding:6px 12px 10px;font-size:13px}.rxl a{display:inline-block;margin:4px 10px 4px 0}.rl{display:flex;align-items:center;min-height:44px}.acts.two{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0 4px}.acts.two .b{margin:0}.n.s{font-size:12px;opacity:.7}</style>
</head><body><main>${body}${!notFound && rxHtml.includes('rxb') ? rxScript(p.slug) : ''}${notFound ? '' : reportBlock(p)}<footer><a href="/">元素診断（ETI）トップへ</a></footer></main></body></html>`;
}

// このページを報告：登録していない人も送れる。対象はこのページに固定。入力 → 確認 → 送信 → 受付番号（送れない時は入力を残す）
function reportBlock(p) {
  const xl = (p.links || []).find((l) => l.kind === 'x'), x = xl ? C.cleanX(xl.url).handle : '';
  const R = Object.entries(C.PAGE_REPORT_REASONS).map(([k, v]) => `<label><input type="radio" name="reason" value="${k}" required> ${esc(v)}</label>`).join('');
  return `<details class="rp"><summary>このページを報告</summary><form data-s="${esc(p.slug)}" data-x="${esc(x)}"><p><b>${esc(p.name)}</b>${x ? ' @' + esc(x) : ''}</p><fieldset><legend>どのような状況ですか？</legend>${R}</fieldset>` +
    `<label>補足（任意・300字まで）<textarea name="note" rows="3" maxlength="300" placeholder="公開情報だけで説明できます"></textarea></label><label>返信が必要な時の連絡先（任意）<input name="contact" maxlength="200" autocomplete="off"></label><input name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">` +
    `<p class="n s">通報者の名前は相手に表示されません。身分証・DMの画像・パスワードは送らないでください。</p><p class="m" role="status"></p><button class="b">通報内容を確認する</button><button class="b" type="button" hidden>入力に戻る</button></form></details>` +
    `<script>(function(){var f=document.querySelector('.rp form'),m=f.querySelector('.m'),b=f.querySelectorAll('button'),ok=false,E=f.elements;function lock(v){ok=v;f.classList.toggle('ck',v);b[0].textContent=v?'星縁に通報する':'通報内容を確認する';b[1].hidden=!v;m.textContent=v?'この内容で送りますか？':'';}b[1].onclick=function(){lock(false)};f.oninput=function(){if(ok)lock(false)};f.onsubmit=function(e){e.preventDefault();if(!ok){lock(true);return}b[0].disabled=true;var d={slug:f.dataset.s,reason:E.reason.value};if(E.note.value.trim())d.note=E.note.value.trim();if(E.contact.value.trim())d.contact=E.contact.value.trim();if(f.dataset.x)d.x=f.dataset.x;if(E.website.value)d.website=E.website.value;fetch('/api/starconnect?op=page-report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}).then(function(r){return r.json().then(function(j){if(!j.ok)throw r.status;var x=/^(x_unauthorized|impersonate)$/.test(d.reason);f.innerHTML='<p><b>通報を受け付けました</b></p><p>受付番号：<b></b></p>'+(x?'<p class="n s">Xの中にも偽のアカウントがある場合は、<a href="https://help.x.com/ja/safety-and-security/report-x-impersonation" target="_blank" rel="noopener noreferrer">Xの公式窓口</a>にも報告してください。</p>':'');f.querySelectorAll('b')[1].textContent=j.receipt})}).catch(function(s){b[0].disabled=false;lock(false);m.textContent=(s===429?'短い時間に多く送られたため、受け付けられませんでした。':'送信できませんでした。')+'入力した内容は残っています。'})}})()</script>`;
}

// 一覧は押した時だけ取りに行く（共有キャッシュに置かない）。戻ると同じ場所（ページ内で開閉するだけ）
function rxScript(slug) {
  return `<script>(function(){var S=${JSON.stringify(String(slug))};document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('.rxb');if(!b)return;var k=b.getAttribute('data-k'),l=document.querySelector('.rxl[data-l="'+k+'"]');if(!l)return;var open=b.getAttribute('aria-expanded')==='true';b.setAttribute('aria-expanded',String(!open));l.hidden=open;if(open||l.getAttribute('data-done'))return;l.textContent='読み込み中…';fetch('/api/starconnect?op=reactions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug:S,kind:k,list:true})}).then(function(r){return r.json();}).then(function(j){if(!j||!j.ok||typeof j.count!=='number'){l.textContent='読み込めませんでした。もう一度押してください。';b.setAttribute('aria-expanded','false');l.hidden=true;return;}l.setAttribute('data-done','1');l.textContent='';var n=j.names||[];if(!n.length){l.textContent='公開されている名前はありません';return;}n.forEach(function(x){var a=document.createElement(x.slug?'a':'span');a.textContent=x.name;if(x.slug)a.href='/t/'+encodeURIComponent(x.slug);l.appendChild(a);});if(n.length<j.count){var p=document.createElement('p');p.textContent='名前の公開を許可した人だけ表示しています';l.appendChild(p);}}).catch(function(){l.textContent='読み込めませんでした。もう一度押してください。';b.setAttribute('aria-expanded','false');});});})();</script>`;
}

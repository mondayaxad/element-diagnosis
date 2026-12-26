// lib/starconnect.mjs — 星縁スターコネクトのサーバー（/api/starconnect?op=…）。
//   方針（docs/starconnect/PLAN.md §0・§3）：
//   ・本人の確認は access token（/auth/v1/user）。呼び出し元から user_id・金額・相手の診断値を受け取らない。
//   ・読み書きは sc_* の表だけ（既存の表は診断記録の読み取りだけ）。サーバー用キーで行い、表は RLS で閉じている。
//   ・ハート・スター・取り消し・旅の仲間・公開範囲の規則は js/seien-core.js の関数をそのまま使う
//     （DB の行から、その操作に関わる人だけの小さな状態を作り、関数の結果を行に戻す）。
//   ・旗 STARCONNECT_ENABLED=true の時だけ動く（未設定なら 404）。相性解析の販売は STARCONNECT_PAIR_SALES_OPEN=true の時だけ。
//   ・相性解析レポート：1,000円・1種類。相手の公開範囲（private／companions／members）に従う。相互スターは条件にしない。
//     支払いが確かめられたら、購入者の視点と、解析対象者の逆視点（無料）の2部を作る。同じ二人（向きを問わない）は1回だけ。
import { withPublicIds, profileFilter, issuePublicId } from './starconnect-public-id.mjs';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

import { createModeration, withXHolds, clientIp } from './starconnect-moderation.mjs';
const require = createRequire(import.meta.url);
const C = require('../js/seien-core.js');
const PR = require('../js/seien-pair-report.js');
const ETI = require('../js/seien-eti.js');
const PROF = require('../assets/seien/profiles.json');
const CP = require('./complete-payment.js');
const PS = require('./purchase-state.js');
const MM = require('../js/sc-mirror.js');
const { requireServerEnv, requestHost, logEnvDenied } = require('./server-env.js');
const { TYPE_NAME } = await import('../api/_og-data.mjs');
import { mediaStore, decodeImage, newMediaPath, cleanMedia, MEDIA_KINDS, MEDIA_REF_RE, MEDIA_PATH_RE } from './starconnect-media.mjs';

export const PAIR_AMOUNT = 1000;
export const PAIR_APP = 'element-diagnosis-starconnect-pair';
export const PAIR_PRODUCT_NAME = '相性解析レポート';
export const PAIR_TERMS_VERSION = 'SC-PAIR-TERMS-2026-12-15';
// この人の解析レポート：ほかの会員が買う、その人についての文章（数値・回答は入れない）。本人の購入権・証の段階とは別（docs/sql/starconnect_07）
export const REPORT_AMOUNT = 1000;
export const REPORT_APP = 'element-diagnosis-starconnect-report';
export const REPORT_PRODUCT_NAME = '解析レポート（ほかの会員）';
export const REPORT_TERMS_VERSION = 'SC-REPORT-TERMS-2026-12-26';
export const OPS = new Set(['report-accept', 'report-quote', 'report-buy', 'report-confirm', 'report-view', 'me', 'save', 'state', 'apply', 'people', 'person', 'heart', 'star', 'withdraw', 'block', 'unblock', 'report',
  'pair-quote', 'pair-buy', 'pair-confirm', 'pair-list', 'pair-view', 'pair-refuse', 'media-put', 'reactions', 'page-report', 'x-appeal', 'mod-list', 'mod-act']);
// v6.2：ログインなしで呼べる操作（公開ページの反応の人数と、名前の公開を許可した人の一覧）
export const PUBLIC_OPS = new Set(['reactions', 'page-report']);   // page-report：公開ページの通報（登録していない人も送れる）
// 新しく作るページの交流の表示（v6.2 §1.1：3種類とも公開。既存のページは設定が無い＝非公開のまま）
export const NEW_REACT_VIS = { heart: 'public', star: 'public', mate: 'public' };
const VIS_LEVELS = new Set(['public', 'linked', 'connected', 'private']);
const VIS_KEYS = ['server', 'ar', 'worldLevel', 'since', 'weekday', 'holiday', 'links', 'gallery'];
const PAIR_VIS = new Set(['private', 'companions', 'members']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SLUG_RE = /^[a-z0-9-]{3,32}$/;
const MAX_BODY_BYTES = 32 * 1024;
const MAX_MEDIA_BODY_BYTES = 600 * 1024;   // 画像の受け取り（media-put）だけ。カードは 400KB まで（base64 で約 4/3 倍）
const WEAPON_ATTR = { '長柄': '長柄武器' };
// 本人が保存できる項目（文字と選択肢だけ。画像は扱わない）
const SHARED_KEYS = ['name', 'headline', 'oshi', 'likes', 'play', 'hours', 'platform', 'vc', 'element', 'elements', 'genderPref', 'age', 'gender', 'cardElement', 'ar', 'mbti', 'pageTheme', 'battle', 'oshiNotes'];
const PROFILE_KEYS = ['about', 'server', 'worldLevel', 'since', 'weekday', 'holiday', 'firstContact', 'playstyle', 'lookingFor', 'personality', 'values', 'links', 'blocks'];
// DB に残す人物の項目（seien-core の人物の形のうち、文字と選択肢だけ）
//   第2段（承認済みの画面 js/seien-app.js を実データで動かす）：ページの作り込みの項目も残す。画像の実体・UID は扱わない
//   年代・性別は運営者の指示で保存する（ページに出すのは本人が「出す」を選んだ時だけ。10代は年代を出さない＝seien-core の publicProfile）
const PAGE_KEYS = ['accent', 'welcome', 'welcomeNote', 'care', 'careNote', 'careTitle', 'parties', 'partyMain', 'spot', 'avatarPos', 'highlights', 'mood',
  'closeness', 'closenessNote', 'together', 'custom', 'joinedAt', 'recommend', 'featured', 'reason', 'bio', 'ptags', 'ptagsShow', 'reactVis', 'games'];
// 画像（media・avatar・banner）は Storage のパスの参照だけを残す（lib/starconnect-media.mjs の cleanMedia）
const STORED_KEYS = SHARED_KEYS.filter((k) => k !== 'pageTheme').concat(PROFILE_KEYS, ['elementKey', 'design', 'visibility', 'diagnosis', 'jagan', 'setupDone', 'agePublic', 'genderPublic'], PAGE_KEYS, ['media', 'avatar', 'banner', 'xVis', 'xAsked', 'cardOshi']);
const MAX_STORED_BYTES = 24 * 1024;
// 画面（seien-app）から受け付ける本人のページの操作。引数は (state, 本人, 本人, …) の形。サーバーで本人に置き換えてから同じ関数を当てる
export const SELF_FNS = new Set(['setShared', 'setProfile', 'setOwnerFlags', 'setMood', 'setWelcome', 'setHighlights', 'setDesign', 'setBattle', 'setParties',
  'setSpot', 'setTogether', 'setInteraction', 'updateBlock', 'addBlock', 'removeBlock', 'completeSetup', 'applyStarter', 'setAvatar', 'setAgeGender', 'setProfileTags', 'setReactVis', 'setGames', 'setX']);
// 本人の操作のうち、引数が本人だけのもの
const SELF1_FNS = new Set(['toggleLike']);
// 相手のいる操作 → 既存の操作（引数は (state, 本人, 相手, …)）
export const SOCIAL_FNS = { sendHeart: 'heart', sendStar: 'star', withdrawReaction: 'withdraw', block: 'block', unblock: 'unblock', reportAbuse: 'report' };
const OWNER_FLAG_KEYS = ['published', 'listed', 'recommend', 'bio', 'reason', 'featured'];

export function xUrlOf(v) {
  const c = C.cleanX(v);
  return !c.ok ? undefined : c.handle ? `https://x.com/${c.handle}` : null;
}
// 本人の X：正本は x_url の1か所。以前リンク欄にだけ入れた人の分も読む（保存した時に x_url へ寄せる）
export function xIsHeld(row) { const h = xHandleOfRow(row).toLowerCase(); return !!h && (row.xHeld || []).includes(h); }
export function xHandleOfRow(row) {
  const ls = row && row.body && Array.isArray(row.body.links) ? row.body.links : [], l = ls.find((x) => x && x.kind === 'x');
  return C.cleanX(row && row.x_url).handle || (l ? C.cleanX(l.handle).handle : '');
}
export function pairKeyOf(a, b) { return [a, b].sort().join(':'); }
export function tokyoDay(ms) { return new Date((ms || Date.now()) + 9 * 3600 * 1000).toISOString().slice(0, 10); }

// DB の行 → seien-core の人物（initialState が整える形）
function rawPerson(row) {
  const b = row.body && typeof row.body === 'object' ? row.body : {};
  const p = {};
  STORED_KEYS.forEach((k) => { if (b[k] !== undefined) p[k] = b[k]; });
  // 同意の範囲は「タイプ名だけ」。以前の保存で付いた（元素×武器）は出さない
  if (p.diagnosis && typeof p.diagnosis.label === 'string') p.diagnosis = Object.assign({}, p.diagnosis, { label: p.diagnosis.label.replace(/（[^）]*）\s*$/, '') });
  // ETI は隠せない（運営者の決定 12/22）：以前に保存された公開範囲も使わない
  if (p.visibility && typeof p.visibility === 'object') p.visibility = Object.assign({}, p.visibility, { diagnosis: 'public' });
  const xh = xHandleOfRow(row), ls = Array.isArray(p.links) ? p.links : [];
  p.links = (xh ? [{ kind: 'x', label: 'X', handle: '@' + xh }] : []).concat(ls.filter((l) => l && (l.kind !== 'x' || !xh))).slice(0, 8);
  p.xHeld = Array.isArray(row.xHeld) ? row.xHeld : [];
  return Object.assign(p, { id: row.id, name: row.name, slug: row.slug, published: row.published === true, listed: row.listed === true, minor: false, sample: false, stars: 0, publicVersion: row.public_version | 0 });
}
// 前にあって今は無い画像のパス（素材の ID は使い回されることがあるので、パスで比べる）
function goneMedia(before, after) {
  const now = new Set(Object.values(after || {}).map((m) => m.src));
  return Object.values(before || {}).filter((m) => !now.has(m.src)).map((m) => m.src.slice(3));
}
// 本人だけの印（公開側には出さない）を、書き直す時にも残す
function keepPrivate(body, row) {
  const v = row && row.body && typeof row.body.diagnosisRecordId === 'string' ? row.body.diagnosisRecordId : '';
  if (v && body.diagnosis && body.diagnosis.consented) body.diagnosisRecordId = v;
  const j = row && row.body && typeof row.body.jaganRecordId === 'string' ? row.body.jaganRecordId : '';
  if (j && body.jagan && body.jagan.consented) body.jaganRecordId = j;
  return body;
}
function storedBody(person) {
  const out = {};
  STORED_KEYS.forEach((k) => { if (person[k] !== undefined) out[k] = person[k]; });
  if (Array.isArray(out.links)) out.links = out.links.filter((l) => l && (l.kind !== 'x' || !C.cleanX(l.handle).ok));   // X は x_url だけに置く
  out.media = cleanMedia(person);
  ['avatar', 'banner'].forEach((k) => { out[k] = out.media[person[k]] ? person[k] : ''; });
  return out;
}
// 小さな状態：関わる人と、その人たちの間の記録だけ
export function miniState(rows, rel = {}) {
  const st = C.initialState({ people: rows.map(rawPerson) }, {});
  // 診断タイプの表示の許可は、本人の選択（diagnosis.consented・原則公開）で決める。画面の ETI の同意（デモ用）で隠さない
  if (st.eti && st.eti.people) Object.keys(st.people).forEach((id) => { const e = st.eti.people[id], dg = st.people[id].diagnosis; if (e && e.consent) e.consent.show = !!(dg && dg.consented && dg.label); });
  let seq = 0;
  const at = (iso) => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? Math.floor(t / 1000) : ++seq; };
  st.hearts = (rel.hearts || []).map((h) => ({ from: h.from_profile, to: h.to_profile, day: h.day, at: at(h.created_at) }));
  st.starTransfers = (rel.stars || []).map((t) => ({ id: 'star_' + t.from_profile + t.to_profile, from: t.from_profile, to: t.to_profile, kind: t.kind, day: t.day, at: at(t.created_at), ...(t.reason ? { reason: t.reason } : {}) }));
  st.withdrawn = (rel.withdrawn || []).map((w) => ({ kind: w.kind, from: w.from_profile, to: w.to_profile, day: w.day, at: 0, withdrawnAt: at(w.withdrawn_at), ...(w.star_kind ? { tk: w.star_kind } : {}) }));
  st.blocks = (rel.blocks || []).map((x) => ({ by: x.by_profile, target: x.target_profile }));
  st.seq = Math.max(seq, ...st.hearts.map((h) => h.at), ...st.starTransfers.map((t) => t.at), 0) + 1;
  return st;
}

// 相性解析の公開範囲：買える相手か（相互スターは companions の時だけ条件になる）
export function pairAllowedBy(subjectRow, mutual) {
  if (!subjectRow || !subjectRow.published) return 'unpublished';
  if (subjectRow.pair_visibility === 'members') return '';
  if (subjectRow.pair_visibility === 'companions') return mutual ? '' : 'companions_only';
  return 'private';
}

// 診断記録 → 相性解析の入力（サーバーで確かめた採点済みの値だけ）
export function recOf(row) {
  const r = row && Array.isArray(row.diagnosis_results) ? row.diagnosis_results[0] : row && row.diagnosis_results;
  if (!row || !r || !r.v2_scores) return null;
  const sc = r.v2_scores || {};
  const top = (k) => { const a = r.v2_rankings && Array.isArray(r.v2_rankings[k]) ? r.v2_rankings[k] : []; return a[0] && typeof a[0].name === 'string' ? a[0].name : ''; };
  const el = top('element'), w = top('weapon'), nat = top('nation');
  const snap = Array.isArray(r.mirror_snapshot) ? r.mirror_snapshot : [];
  const out = {
    source: 'diagnosis', recordId: row.id,
    diagnosisVersion: r.diagnosis_version || row.diagnosis_version, scoringVersion: r.scoring_version || '',
    scores: { personality: sc.personality, style: sc.style, values: sc.values },
    typeName: (TYPE_NAME[el] && TYPE_NAME[el][w]) || '', diagnosedAt: String(row.completed_at || row.created_at || '').slice(0, 10),
    attrs: { element: el, weapon: WEAPON_ATTR[w] || w, nation: nat },
    mirror: snap.length ? { version: r.mirror_model_version || '', top: snap.slice(0, 5).filter((x) => x && typeof x.name === 'string').map((x) => ({ name: x.name, match: Number(x.match) || 0 })) } : null,
  };
  // MY MIRROR 用：保存済みの snapshot の選ばれた1人（selected → 無ければ先頭。既存の mirrorFromSnapshot と同じ規則）と版。
  //   相性解析の入力（rec）の形は変えないよう、列挙されない値として持たせる
  const pick = snap.find((x) => x && x.selected) || snap[0] || null;
  Object.defineProperty(out, 'mirrorPick', { value: pick && typeof pick.name === 'string' ? { name: pick.name, match: pick.match, el: pick.el, w: pick.w, version: r.mirror_model_version || '' } : null, enumerable: false });
  // 価値観の本人の中での重み（診断が保存した値）。この人の解析レポートの文章だけに使う
  Object.defineProperty(out, 'valuesCentered', { value: sc.valuesCentered && typeof sc.valuesCentered === 'object' ? sc.valuesCentered : null, enumerable: false });
  return out;
}

// MY MIRROR：気質（P）・傾向（S）・価値観（V）の個別の類似度。保存した版の既存の計算（resolver.computeMirror → ETIv2.computeMirrorV2）を
//   記録の採点済みの値でそのまま呼び、表示は既存の結果画面と同じ Math.round(sim × 100)。計算式・重み・丸め・同率判定は変えない。
//   総合の一致度は保存済みの値を使う（内訳から作り直さない）。再計算の結果が保存済みの1人・一致度と一致しない時（旧版など）は内訳を出さない
// 記録の購入状態（lib/purchase-state.js の computeStates の値）→ 解放の段階。分からない時は上位を出さない
//   段階は持っている商品の数：どちらか片方 → 2/3、解析レポートと完全解析の両方 → 3/3（運営者の決定 12/22。私の記録の mpAwake・mpIsComplete と同じ）
export function mirrorTierOf(st) {
  if (!st) return 'diagnosed';
  const a = st.analysisAccess === true, b = st.completeEntitlement === 'active';
  return a && b ? 'complete' : a || b ? 'analyzed' : 'diagnosed';
}
let mirrorEngine = null;
export function mirrorBreakdown(pick, scores, engine) {
  const none = { p: null, s: null, v: null };
  if (!pick || (pick.version !== 'ETI-MIRROR-2.1.0' && pick.version !== 'ETI-MIRROR-2.2.0')) return none;
  if (!scores || !scores.personality || !scores.style || !scores.values) return none;
  try {
    const eng = engine || mirrorEngine || (mirrorEngine = require('../api/_complete/rc1/src/engine').loadEngine());
    const mir = eng.resolver.computeMirror({ personality: scores.personality, style: scores.style, values: scores.values }, pick.version);
    const row = mir && mir.mirror;
    if (!row || row.name !== pick.name || row.mirrorScore !== pick.match) return none;
    return { p: Math.round(row.pSim * 100), s: Math.round(row.sSim * 100), v: Math.round(row.vSim * 100) };
  } catch { return none; }
}

// 相性解析のキャラクター照合：二人の記録の照合の版が違う時だけ、保存済みの採点値から新しい方の版で二人とも計算し直して比べる。
//   2.2.0 は 2.1.0 にキャラクターを足した版で、共通のキャラクターの値は同じ。版が同じ二人・計算できない時は、保存されている照合のまま
const MIRROR_VERSIONS = ['ETI-MIRROR-2.1.0', 'ETI-MIRROR-2.2.0'];
export function alignMirrors(recA, recB, engine) {
  const va = recA && recA.mirror && recA.mirror.version, vb = recB && recB.mirror && recB.mirror.version;
  const same = [recA && recA.mirror, recB && recB.mirror];
  if (!va || !vb || va === vb || !MIRROR_VERSIONS.includes(va) || !MIRROR_VERSIONS.includes(vb)) return same;
  const version = MIRROR_VERSIONS[Math.max(MIRROR_VERSIONS.indexOf(va), MIRROR_VERSIONS.indexOf(vb))];
  try {
    const eng = engine || mirrorEngine || (mirrorEngine = require('../api/_complete/rc1/src/engine').loadEngine());
    return [recA, recB].map((rec) => (rec.mirror.version === version ? rec.mirror
      : { version, top: eng.resolver.buildMirrorSnapshot(eng.resolver.computeMirror(rec.scores, version)).map((x) => ({ name: x.name, match: Number(x.match) || 0 })) }));
  } catch { return same; }
}

function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(obj));
}
async function readBody(req, max = MAX_BODY_BYTES) {
  let text;
  if (typeof req.body === 'string') text = req.body;
  else if (Buffer.isBuffer(req.body)) text = req.body.toString('utf8');
  else if (req.body && typeof req.body === 'object') text = JSON.stringify(req.body);
  else {
    const chunks = []; let size = 0;
    for await (const c of req) { size += c.length; if (size > max) return { tooLarge: true }; chunks.push(c); }
    text = Buffer.concat(chunks).toString('utf8');
  }
  if (Buffer.byteLength(text || '', 'utf8') > max) return { tooLarge: true };
  try { const v = JSON.parse(text || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? { body: v } : { bad: true }; } catch { return { bad: true }; }
}
function crossSite(req) {
  const h = req.headers || {};
  const type = String(h['content-type'] || '');
  if (type && !/^application\/json\b/i.test(type)) return true;
  if (String(h['sec-fetch-site'] || '') === 'cross-site') return true;
  const origin = h.origin;
  if (origin === 'null') return true;
  if (origin) { try { if (new URL(origin).host !== requestHost(req)) return true; } catch { return true; } }
  return false;
}
const only = (body, allowed) => Object.keys(body).every((k) => allowed.includes(k));
function logError(logger, code) { const id = crypto.randomBytes(6).toString('hex'); try { logger.error(`[starconnect] ${code} incident=${id}`); } catch { /* noop */ } return id; }

export function createHandler({ env, fetchImpl, stripeFactory, logger = console, now = () => Date.now() }) {
  let stripe = null;
  const stripeOf = () => (stripe || (stripe = stripeFactory(env.STRIPE_SECRET_KEY)));
  const enabled = () => env.STARCONNECT_ENABLED === 'true';
  const pairSalesOpen = () => env.STARCONNECT_PAIR_SALES_OPEN === 'true';
  const reportSalesOpen = () => env.STARCONNECT_REPORT_SALES_OPEN === 'true';

  // ---- DB ----
  async function rest(conn, method, pathAndQuery, body, prefer) {
    let res;
    try {
      res = await fetchImpl(`${conn.supabaseUrl}/rest/v1/${pathAndQuery}`, {
        method, headers: { ...conn.adminHeaders(), 'Content-Type': 'application/json', Prefer: prefer || 'return=representation' }, body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch { throw new CP.PaymentError('db_unavailable', true); }
    if (res.status === 409) { const e = new Error('conflict'); e.code = 'conflict'; throw e; }
    if (!res.ok) { const e = new CP.PaymentError('db_error', res.status >= 500); e.status = res.status; throw e; }
    const t = await res.text();
    return t ? JSON.parse(t) : [];
  }
  const sel = (conn, q) => CP.selectRows(fetchImpl, conn, q);
  const inList = (ids) => `(${ids.map((x) => `"${x}"`).join(',')})`;
  const PROFILE_COLS = 'id,owner_user_id,slug,name,body,x_url,published,listed,pair_visibility,pair_consent_at,public_version,card_image_path,created_at,updated_at';
  const prof = async (conn, q) => withXHolds((p) => sel(conn, p), await sel(conn, q));   // 運営が止めている X を行に付ける
  const xClosed = () => env.STARCONNECT_X_NEW_CLOSED === 'true';   // 新しい X の掲載だけを止める（運営の切り替え）
  async function profileOfUser(conn, userId) { return (await prof(conn, `sc_profiles?owner_user_id=eq.${userId}&select=${PROFILE_COLS}`))[0] || null; }
  async function profileById(conn, id) { return UUID_RE.test(id) ? (await prof(conn, `sc_profiles?id=eq.${id}&select=${PROFILE_COLS}`))[0] || null : null; }
  // slug：旧 URL の ID か、短い公開 ID（どちらでも同じ人）
  async function profileBySlug(conn, slug) { if (!SLUG_RE.test(slug || '')) return null; const f = await profileFilter((q) => sel(conn, q), slug); return f ? (await prof(conn, `sc_profiles?${f}&select=${PROFILE_COLS}`))[0] || null : null; }
  const issueId = (conn, id) => issuePublicId({ url: conn.supabaseUrl, headers: conn.adminHeaders(), fetchImpl, id });
  async function profilesByIds(conn, ids) { const u = [...new Set(ids)].filter((x) => UUID_RE.test(x)); return u.length ? prof(conn, `sc_profiles?id=in.${inList(u)}&select=${PROFILE_COLS}`) : []; }
  // 二人（または本人とその相手全員）の間の記録
  async function relationsOf(conn, me, others) {
    const o = others && others.length ? `,and(from_profile.in.${inList(others)},to_profile.eq.${me}),and(from_profile.eq.${me},to_profile.in.${inList(others)})` : '';
    const both = others ? `or=(${o.slice(1)})` : `or=(from_profile.eq.${me},to_profile.eq.${me})`;
    if (others && !others.length) return { hearts: [], stars: [], withdrawn: [], blocks: [] };
    const [hearts, stars, withdrawn, blocks] = await Promise.all([
      sel(conn, `sc_hearts?${both}&select=from_profile,to_profile,day,created_at&order=created_at.asc&limit=2000`),
      sel(conn, `sc_stars?${both}&select=from_profile,to_profile,kind,reason,day,created_at&order=created_at.asc&limit=2000`),
      sel(conn, `sc_withdrawn?from_profile=eq.${me}&day=eq.${tokyoDay(now())}&select=kind,from_profile,to_profile,star_kind,day,withdrawn_at`),
      sel(conn, `sc_blocks?or=(by_profile.eq.${me},target_profile.eq.${me})&select=by_profile,target_profile`),
    ]);
    if (others) {
      // 1日の上限の判断には、今日送った全員分が要る（相手が誰でも数える）
      const day = tokyoDay(now());
      const [h2, s2] = await Promise.all([
        sel(conn, `sc_hearts?from_profile=eq.${me}&day=eq.${day}&select=from_profile,to_profile,day,created_at`),
        sel(conn, `sc_stars?from_profile=eq.${me}&day=eq.${day}&select=from_profile,to_profile,kind,reason,day,created_at`),
      ]);
      const has = (list, x) => list.some((y) => y.from_profile === x.from_profile && y.to_profile === x.to_profile && y.day === x.day);
      h2.forEach((x) => { if (!has(hearts, x)) hearts.push(x); });
      s2.forEach((x) => { if (!has(stars, x)) stars.push(x); });
    }
    return { hearts, stars, withdrawn, blocks };
  }
  // 本人の最新の ETI-2.0 の診断記録（相性解析・「診断から分かる私」に使う）
  async function latestRecord(conn, userId, recordId) {
    const cols = 'id,completed_at,created_at,diagnosis_version,diagnosis_results(diagnosis_version,scoring_version,v2_scores,v2_rankings,mirror_snapshot,mirror_model_version)';
    const q = recordId ? `diagnosis_sessions?id=eq.${recordId}&user_id=eq.${userId}&select=${cols}` : `diagnosis_sessions?user_id=eq.${userId}&diagnosis_version=eq.ETI-2.0&select=${cols}&order=completed_at.desc.nullslast&limit=5`;
    const rows = await sel(conn, q);
    for (const r of rows) { const rec = recOf(r); if (rec && PR.validate(rec).ok) return rec; }
    return null;
  }

  // 本人の元素診断の記録の有無。ok 読める記録がある／unreadable 今の版の記録はあるが読めない／old 以前の版だけ／none 0件を確かめた／null 確かめられない。
  //   「未診断」と言ってよいのは none だけ（表示の設定・購入状態・邪眼診断の記録は使わない）
  async function etiState(conn, userId) {
    try {
      if (await latestRecord(conn, userId)) return 'ok';
      const rows = await sel(conn, `diagnosis_sessions?user_id=eq.${userId}&select=id,diagnosis_version&limit=20`);
      if (!Array.isArray(rows)) return null;
      return !rows.length ? 'none' : rows.some((r) => r.diagnosis_version === 'ETI-2.0') ? 'unreadable' : 'old';
    } catch { return null; }
  }

  // その記録で本人が持っている商品 { a: 解析レポート, b: 完全解析 }。私の記録（mypage の mpMergeReports）と同じ根拠だけを使う：
  //   ・以前の仕組みの権利（lib/purchase-state.js）
  //   ・このアカウントに登録したレポート（今の購入の経路。返金・停止・取消は数えない。同じ診断結果の別の記録・ゲストの記録で買った分も同じ記録へ寄せる）
  //   確かめられない時は null（段階を上げも下げもしない）。画面・URL の値は使わない
  async function readOwned(conn, userId, recordId) {
    try {
      const states = PS.computeStates(await PS.loadUserFacts((q) => sel(conn, q), userId));
      const st = states[recordId];
      if (!st) return { a: false, b: false };
      const own = { a: st.analysisAccess === true, b: st.completeEntitlement === 'active' };
      if (own.a && own.b) return own;
      const regs = await sel(conn, `account_report_registrations?user_id=eq.${userId}&select=delivery_id`);
      const ids = regs.map((r) => r.delivery_id).filter((x) => UUID_RE.test(x));
      if (!ids.length) return own;
      const dels = (await sel(conn, `report_deliveries?id=in.${inList(ids)}&select=order_id,diagnosis_session_id,product,report_id,status`)).filter((d) => d.status !== 'revoked');
      const foreign = [...new Set(dels.map((d) => d.diagnosis_session_id).filter((x) => UUID_RE.test(x) && !states[x]))];
      const same = new Set(st.memberIds);
      if (foreign.length && st.key) (await sel(conn, `diagnosis_sessions?id=in.${inList(foreign)}&select=id,diagnosis_version,diagnosis_answers(encoded_answers)`)).forEach((x) => { if (PS.keyOf(x) === st.key) same.add(x.id); });
      const mine = dels.filter((d) => same.has(d.diagnosis_session_id));
      if (!mine.length) return own;
      const reportIds = mine.map((d) => d.report_id).filter((x) => UUID_RE.test(x || ''));
      const [orders, reports] = await Promise.all([
        sel(conn, `complete_orders?id=in.${inList(mine.map((d) => d.order_id))}&select=id,status`),
        reportIds.length ? sel(conn, `complete_reports?id=in.${inList(reportIds)}&select=id,status`) : [],
      ]);
      mine.forEach((d) => {
        const o = orders.find((x) => x.id === d.order_id), rp = reports.find((x) => x.id === d.report_id);
        if (!o || o.status !== 'paid') return;
        if (d.product === 'analysis') own.a = true;
        else if (d.product === 'complete' && !(rp && rp.status === 'revoked')) own.b = true;
      });
      return own;
    } catch { return null; }
  }
  // 1回の要求の中では読み直さない
  function ownedOf(ctx, recordId) {
    const m = ctx.owned || (ctx.owned = new Map());
    if (!m.has(recordId)) m.set(recordId, readOwned(ctx.conn, ctx.userId, recordId));
    return m.get(recordId);
  }
  const tierOfOwned = (o) => mirrorTierOf(o && { analysisAccess: o.a, completeEntitlement: o.b ? 'active' : null });
  // 記録 → MY MIRROR の表示の値（対応表にないキャラ・不正な値は null＝カードを出さない）
  function mirrorOf(rec, tier) {
    const pick = rec && rec.mirrorPick;
    if (!pick) return null;
    const bd = mirrorBreakdown(pick, rec.scores);
    return MM.clean({ name: pick.name, element: pick.el, weapon: pick.w, match: pick.match, p: bd.p, s: bd.s, v: bd.v, tier });
  }

  // 本人の最新の邪眼診断の記録（私のページに任意で飾る。出すのは名前・元素・異相の名前だけ）
  async function latestJagan(conn, userId) {
    const rows = await sel(conn, `jagan_results?user_id=eq.${userId}&select=result_id,created_at,headline&order=created_at.desc&limit=1`);
    const r = rows[0], h = r && r.headline;
    if (!r || !h || typeof h.element !== 'string' || !h.element) return null;
    return { recordId: r.result_id, date: r.created_at, name: typeof h.name === 'string' ? h.name : '', element: h.element, type: typeof h.type === 'string' ? h.type : '' };
  }
  function jaganShown(lt) { return { label: lt.name || lt.type || '', element: lt.element, type: lt.type || '', consented: true }; }

  // ---- 画像 ----
  // 人物の画像の参照（"sc:" パス）とカード画像を、署名付き URL に替える。読めない画像は外す（画面は画像なしで出す）
  async function signPeople(conn, people, rows) {
    const cardOf = {};
    rows.forEach((r) => { if (r && MEDIA_PATH_RE.test(r.card_image_path || '')) cardOf[r.id] = r.card_image_path; });
    const paths = [];
    people.forEach((p) => {
      Object.keys(p.media || {}).forEach((mid) => { const m = MEDIA_REF_RE.exec(p.media[mid].src || ''); if (m) paths.push(p.media[mid].src.slice(3)); });
      if (cardOf[p.id]) paths.push(cardOf[p.id]);
    });
    const urls = paths.length ? await mediaStore(conn, fetchImpl).sign(paths) : {};
    people.forEach((p) => {
      Object.keys(p.media || {}).forEach((mid) => {
        const src = p.media[mid].src || '';
        if (!MEDIA_REF_RE.test(src)) return;
        const u = urls[src.slice(3)];
        if (u) p.media[mid] = { src: u }; else { delete p.media[mid]; if (p.avatar === mid) p.avatar = ''; if (p.banner === mid) p.banner = ''; }
      });
      if (cardOf[p.id] && urls[cardOf[p.id]]) p.cardImage = urls[cardOf[p.id]];
    });
  }
  // 画像を受け取る：プロフィール画像（avatar）・表紙（banner）・プロフィールカード（card）。本人の行だけ
  async function mediaPut(ctx, b) {
    if (!only(b, ['kind', 'data', 'element', 'names']) || !Object.prototype.hasOwnProperty.call(MEDIA_KINDS, b.kind)) return { status: 400, body: { error: 'invalid_request' } };
    // カードの元素：ページの「元素カラー」はカードの色に合わせる。カードの画像と一緒に保存し、片方だけ古くならないようにする
    if (b.element !== undefined && (b.kind !== 'card' || !Object.prototype.hasOwnProperty.call(C.ELEMENT_THEME, String(b.element)))) return { status: 400, body: { error: 'invalid_request' } };
    // カードに載っている推しの名前：X の投稿文に「載っている名前だけ」を入れるために、画像と一緒に残す（本人だけに返す）
    if (b.names !== undefined && (b.kind !== 'card' || !Array.isArray(b.names) || b.names.length > 8 || !b.names.every((n) => typeof n === 'string' && n.length <= 40))) return { status: 400, body: { error: 'invalid_request' } };
    const img = decodeImage(b.data, MEDIA_KINDS[b.kind]);
    if (!img) return { status: 400, body: { error: 'image' } };
    const row = await profileOfUser(ctx.conn, ctx.userId);
    if (!row) return { status: 409, body: { error: 'profile_required' } };
    const store = mediaStore(ctx.conn, fetchImpl);
    const path = newMediaPath(row.id, b.kind, img.ext);
    if (b.kind === 'card') {
      await store.put(path, img);
      const patch = { card_image_path: path, updated_at: new Date(now()).toISOString() };
      if (row.published) patch.public_version = (row.public_version | 0) + 1;
      if (b.element || b.names || (row.body || {}).cardOshi) {
        patch.body = Object.assign({}, row.body || {}, b.element ? { cardElement: String(b.element) } : {});
        const names = (b.names || []).map((n) => n.replace(/[\u0000-\u001f\u007f]/g, '').trim()).filter(Boolean);
        if (names.length) patch.body.cardOshi = names; else delete patch.body.cardOshi;   // 分からない・載っていない時は、前のカードの名前を残さない
      }
      await rest(ctx.conn, 'PATCH', `sc_profiles?id=eq.${row.id}`, patch, 'return=minimal');
      if (row.card_image_path && row.card_image_path !== path) await store.remove([row.card_image_path]);
      const urls = await store.sign([path]);
      return { status: 200, body: { ok: true, url: urls[path] || '' } };
    }
    // プロフィール画像・表紙：seien-core の関数（setAvatar で外す → addMedia で入れる）をそのまま当て、入れた素材だけ Storage の参照に替える
    const id = row.id;
    let st = miniState([row], {});
    const before = cleanMedia(st.people[id]);
    const oldMid = st.people[id][b.kind];
    const r1 = C.setAvatar(st, id, id, b.kind === 'avatar' ? { clear: true } : { clearBanner: true });
    if (!r1.ok) return { status: 400, body: { error: r1.error || 'invalid' } };
    const r2 = C.addMedia(r1.state, id, id, b.data, b.kind);
    if (!r2.ok) return { status: 400, body: { error: r2.error || 'image' } };
    st = r2.state;
    await store.put(path, img);
    const person = st.people[id];
    person.media[r2.media] = { src: 'sc:' + path };
    // 差し替えた前の画像（同じ種類のもの）は残さない
    if (oldMid && oldMid !== r2.media && person.media[oldMid] && String(person.media[oldMid].src || '').includes(`/${b.kind}-`)) delete person.media[oldMid];
    const body = keepPrivate(storedBody(person), row);
    if (Buffer.byteLength(JSON.stringify(body)) > MAX_STORED_BYTES) { await store.remove([path]); return { status: 413, body: { error: 'too_large' } }; }
    const patch = { body, updated_at: new Date(now()).toISOString() };
    if (row.published) patch.public_version = (row.public_version | 0) + 1;
    await rest(ctx.conn, 'PATCH', `sc_profiles?id=eq.${id}`, patch, 'return=minimal');
    // 使われなくなった画像を消す
    await store.remove(goneMedia(before, body.media));
    const urls = await store.sign([path]);
    return { status: 200, body: { ok: true, media: r2.media, url: urls[path] || '' } };
  }

  // ---- 表示用 ----
  function ownView(row, st) {
    const p = st.people[row.id];
    return {
      id: row.id, slug: row.slug, name: row.name, published: row.published, listed: row.listed, xUrl: xUrlOf(xHandleOfRow(row)) || '',
      pairVisibility: row.pair_visibility, pairConsent: !!row.pair_consent_at, publicVersion: row.public_version,
      profile: storedBody(p), preview: C.publicProfile(st, row.id, null), options: PROF.options,
    };
  }
  function publicView(row, st, viewerId) {
    const pp = C.publicProfile(st, row.id, viewerId);
    if (!pp) return null;
    delete pp.id;
    return Object.assign(pp, { profileId: row.id, xUrl: xUrlOf(C.xHandleOf(pp)) || '', pairVisibility: row.pair_visibility,
      heartToday: viewerId ? st.hearts.some((h) => h.from === viewerId && h.to === row.id && h.day === tokyoDay(now())) : false,
      starSent: viewerId ? st.starTransfers.some((t) => t.from === viewerId && t.to === row.id) : false,
      starReceived: viewerId ? st.starTransfers.some((t) => t.from === row.id && t.to === viewerId) : false,
      mutual: viewerId ? C.isMutual(st, viewerId, row.id) : false });
  }

  // ---- 操作 ----
  // ETI はいつも表示する（隠す設定は無い。運営者の決定 12/22）：作成済みのページは、開いた時に最新の元素診断へそろえる。
  //   証・MY MIRROR の段階（購入の後）・内訳が変わった時も書き直す（記録・一致度・順位は変えない）
  async function syncDiagnosis(ctx, row) {
    if (!row || !row.body || row.body.setupDone !== true) return row;
    const d = row.body.diagnosis;
    let body = null;
    const lt = await latestRecord(ctx.conn, ctx.userId);
    if (lt && lt.typeName) {
      if (!d || !d.consented || !d.label || !d.element || !d.params || !Object.keys(d.params).length || row.body.diagnosisRecordId !== lt.recordId) body = {};
      else {
        const own = await ownedOf(ctx, lt.recordId), tier = own ? tierOfOwned(own) : d.tier || 'diagnosed';
        if (tier !== d.tier || JSON.stringify(mirrorOf(lt, tier) || null) !== JSON.stringify(d.mirror || null)) body = {};
      }
    }
    // 邪眼診断を飾っているページは、再診断の後に最新の記録へそろえる
    const jd = row.body.jagan;
    if (jd && jd.consented) {
      const lj = await latestJagan(ctx.conn, ctx.userId);
      if (lj && row.body.jaganRecordId !== lj.recordId) body = Object.assign(body || {}, { showJagan: true });
    }
    if (!body) return row;
    const r = await save(ctx, body);
    return r.status === 200 ? await profileOfUser(ctx.conn, ctx.userId) : row;
  }
  async function me(ctx) {
    const row = await syncDiagnosis(ctx, await profileOfUser(ctx.conn, ctx.userId));
    if (!row) return { status: 200, body: { ok: true, profile: null, options: PROF.options, pairSalesOpen: pairSalesOpen() } };
    const rel = await relationsOf(ctx.conn, row.id, null);
    const otherIds = [...new Set([].concat(rel.hearts, rel.stars).map((x) => (x.from_profile === row.id ? x.to_profile : x.from_profile)))];
    const others = await profilesByIds(ctx.conn, otherIds);
    const st = miniState([row].concat(others), rel);
    const brief = (id) => { const o = others.find((x) => x.id === id); return o ? { name: o.name, slug: o.published ? o.slug : '', xUrl: o.published ? xUrlOf(C.xHandleOf(C.publicProfile(st, id, row.id) || {})) || '' : '' } : null; };
    const log = (kind, dir) => C.reactionLog(st, row.id, kind, dir).map((r) => Object.assign({ profileId: r.id, day: r.day, status: r.status, mutual: r.mutual, canReply: r.canReply, canWithdraw: r.canWithdraw, reason: r.reason ? C.STAR_REASONS[r.reason] || '' : '' }, brief(r.id))).filter((r) => r.name);
    const prof = ownView(row, st);
    if (MEDIA_PATH_RE.test(row.card_image_path || '')) prof.cardImageUrl = (await mediaStore(ctx.conn, fetchImpl).sign([row.card_image_path]))[row.card_image_path] || '';
    // 「公開する診断を確認」で見せる内容：公開すると出る記録（日付・タイプ）と、実際に出る文
    const latest = await latestRecord(ctx.conn, ctx.userId);
    const diagnosisPreview = latest && latest.typeName ? { recordId: latest.recordId, date: latest.diagnosedAt, type: latest.typeName, text: latest.typeName } : null;
    const pd = prof && prof.profile && prof.profile.diagnosis;
    const shownRecordId = pd && pd.consented && pd.label && row.body && typeof row.body.diagnosisRecordId === 'string' ? row.body.diagnosisRecordId : null;
    const lj = await latestJagan(ctx.conn, ctx.userId);
    const jaganPreview = lj ? { recordId: lj.recordId, date: lj.date, type: lj.name || lj.type, element: lj.element } : null;
    const jd = row.body && row.body.jagan;
    const shownJaganId = jd && jd.consented && typeof row.body.jaganRecordId === 'string' ? row.body.jaganRecordId : null;
    return { status: 200, body: { ok: true, profile: prof, pageTheme: C.themeVars(st.people[row.id]), pairSalesOpen: pairSalesOpen(), diagnosisPreview, shownRecordId, jaganPreview, shownJaganId,
      reactions: { heartsIn: log('heart', 'in'), heartsOut: log('heart', 'out'), starsIn: log('star', 'in'), starsOut: log('star', 'out') },
      companions: C.companionsOf(st, row.id).map((c) => Object.assign({ profileId: c.id, since: c.since }, brief(c.id))).filter((c) => c.name),
      limits: { heartsLeft: st.heartDailyLimit - st.hearts.filter((h) => h.from === row.id && h.day === tokyoDay(now())).length - rel.withdrawn.filter((w) => w.kind === 'heart').length,
        starsLeft: (st.starDailyLimit || 3) - st.starTransfers.filter((t) => t.from === row.id && t.day === tokyoDay(now()) && t.kind === 'new').length - rel.withdrawn.filter((w) => w.kind === 'star' && w.star_kind === 'new').length },
      starReasons: C.STAR_REASONS, reportReasons: C.REPORT_REASONS } };
  }

  // 相性解析の受付の初期値は「ログインしている会員」（運営者の決定 2026-12-16）。
  //   買えるのはページを公開した後だけ（pairAllowedBy）。受付の説明は設定の画面に出し、本人はいつでも変えられる
  function pairDefaults() { return { pair_visibility: 'members', pair_consent_at: new Date(now()).toISOString(), pair_terms_version: PAIR_TERMS_VERSION }; }
  async function save(ctx, b) {
    if (!only(b, ['shared', 'profile', 'visibility', 'published', 'listed', 'x', 'pairVisibility', 'pairConsent', 'showDiagnosis', 'diagnosisRecordId', 'showJagan', 'jaganRecordId'])) return { status: 400, body: { error: 'invalid_request' } };
    let row = await profileOfUser(ctx.conn, ctx.userId);
    const shared = b.shared && typeof b.shared === 'object' ? b.shared : {};
    if (!row) {
      const name = String(shared.name || '').trim().slice(0, 24);
      if (!name) return { status: 400, body: { error: 'name' } };
      const slug = 'sc-' + crypto.randomBytes(5).toString('hex');
      row = (await rest(ctx.conn, 'POST', 'sc_profiles', Object.assign({ owner_user_id: ctx.userId, slug, name, body: { reactVis: NEW_REACT_VIS } }, pairDefaults())))[0];
    }
    let st = miniState([row], {});
    const id = row.id;
    const pick = (o, keys) => { const x = {}; keys.forEach((k) => { if (o && Object.prototype.hasOwnProperty.call(o, k)) x[k] = o[k]; }); return x; };
    const sp = pick(shared, SHARED_KEYS);
    if (Object.keys(sp).length) { const r = C.setShared(st, id, id, sp); if (!r.ok) return { status: 400, body: { error: r.error || 'invalid' } }; st = r.state; }
    const pp = pick(b.profile, PROFILE_KEYS);
    if (Object.keys(pp).length) { const r = C.setProfile(st, id, id, pp, PROF.options); if (!r.ok) return { status: 400, body: { error: r.error || 'invalid' } }; st = r.state; }
    const person = st.people[id];
    if (b.visibility && typeof b.visibility === 'object') VIS_KEYS.forEach((k) => { if (VIS_LEVELS.has(b.visibility[k])) person.visibility[k] = b.visibility[k]; });
    let shownRecordId = '';
    // ETI はいつも表示する（運営者の決定 12/22）：隠す操作は受け付けず、保存のたびに最新の記録をそのまま出す
    if (b.showDiagnosis === false) return { status: 400, body: { error: 'diagnosis_always_shown' } };
    const rec = await latestRecord(ctx.conn, ctx.userId);
    if (b.showDiagnosis === true && !rec) return { status: 409, body: { error: 'no_diagnosis' } };
    if (rec) {
      // 画面で本人が確かめた記録と違えば保存しない（確認のあとに再診断した時など）
      if (b.diagnosisRecordId !== undefined && b.diagnosisRecordId !== rec.recordId) return { status: 409, body: { error: 'record_changed' } };
      // 公開するのはタイプ名だけ（同意の範囲）。コード・購入段階は出さない（邪眼は showJagan で別に扱う）
      //   運営者の決定で、タイプ名に加えて元素・武器・国家と、5つの傾向（1〜5の段階だけ。数値・回答は出さない）も出す
      // 5つの傾向は性格・行動の点だけから作る（価値観は使わない。ETI.params の入力の形にそろえる）
      const vc = {}; (ETI.V_AXES || []).forEach((k) => { const v = rec.scores && rec.scores.values && rec.scores.values[k]; vc[k] = typeof v === 'number' ? v : 0; });
      const pr = ETI.params(Object.assign({}, rec, { scores: Object.assign({}, rec.scores, { valuesCentered: vc }) })) || {};
      const params = {}; ['E', 'O', 'C', 'A', 'THINK'].forEach((k) => { if (pr[k] >= 1 && pr[k] <= 5) params[k] = pr[k]; });
      person.diagnosis = { typeCode: '', label: rec.typeName || '', summary: '', consented: !!rec.typeName,
        element: rec.attrs.element || '', weapon: rec.attrs.weapon || '', nation: rec.attrs.nation || '', params };
      // MY MIRROR（同じ記録の MIRROR と解放の段階。公開は診断の表示の設定に従う＝diagnosis と一緒に出る）
      // 証（ELEMENT TYPE の紋章）と MY MIRROR の段階：私の記録と同じ購入状態から（同じ記録）。画面の値では上げない
      const own = await ownedOf(ctx, rec.recordId), was = row.body && row.body.diagnosisRecordId === rec.recordId && row.body.diagnosis ? row.body.diagnosis.tier : '';
      const tier = own ? tierOfOwned(own) : was || 'diagnosed';   // 確かめられない時は、同じ記録の前の段階のまま
      person.diagnosis.tier = tier;
      const mm = mirrorOf(rec, tier);
      if (mm) person.diagnosis.mirror = mm;
      shownRecordId = rec.recordId || '';
    }
    // 邪眼診断は任意（初期値は出さない）。本人が「ページに飾る」を選んだ時だけ、最新の記録の名前・元素・異相を出す（コード・購入段階は出さない）
    let shownJagan = row.body && typeof row.body.jaganRecordId === 'string' ? row.body.jaganRecordId : '';
    if (b.showJagan === true) {
      const lj = await latestJagan(ctx.conn, ctx.userId);
      if (!lj) return { status: 409, body: { error: 'no_jagan' } };
      if (b.jaganRecordId !== undefined && b.jaganRecordId !== lj.recordId) return { status: 409, body: { error: 'record_changed' } };
      person.jagan = jaganShown(lj); shownJagan = lj.recordId;
    } else if (b.showJagan === false) { person.jagan = { label: '', element: '', type: '', consented: false }; shownJagan = ''; }
    person.setupDone = true;
    const patch = { name: person.name, body: storedBody(person), updated_at: new Date(now()).toISOString() };
    // 私のページに出している記録の ID（本人の「展示中」の印だけに使う。公開側の rawPerson には載らない）
    const shownRec = shownRecordId || (row.body && typeof row.body.diagnosisRecordId === 'string' ? row.body.diagnosisRecordId : '');
    if (shownRec && person.diagnosis && person.diagnosis.consented) patch.body.diagnosisRecordId = shownRec;
    if (shownJagan && person.jagan && person.jagan.consented) patch.body.jaganRecordId = shownJagan;
    if (typeof b.published === 'boolean') patch.published = b.published;
    if (typeof b.listed === 'boolean') patch.listed = b.listed && (typeof b.published === 'boolean' ? b.published : row.published);
    if (patch.published === false) patch.listed = false;
    patch.x_url = xUrlOf(xHandleOfRow(row)) || null;
    if ('x' in b) {
      const c = C.cleanX(b.x); if (!c.ok) return { status: 400, body: { error: 'x_url', why: c.error } };
      if (c.handle && xClosed() && c.handle.toLowerCase() !== xHandleOfRow(row).toLowerCase()) return { status: 403, body: { error: 'x_closed' } };
      patch.x_url = xUrlOf(c.handle); patch.body.links = (patch.body.links || []).filter((l) => l.kind !== 'x');
    }
    if ('pairVisibility' in b) {
      if (!PAIR_VIS.has(b.pairVisibility)) return { status: 400, body: { error: 'invalid_request' } };
      if (b.pairVisibility !== 'private' && b.pairConsent !== true && !row.pair_consent_at) return { status: 400, body: { error: 'consent_required' } };
      patch.pair_visibility = b.pairVisibility;
      if (b.pairVisibility !== 'private' && b.pairConsent === true) { patch.pair_consent_at = new Date(now()).toISOString(); patch.pair_terms_version = PAIR_TERMS_VERSION; }
    }
    if ((patch.published ?? row.published)) patch.public_version = (row.public_version | 0) + 1;
    const saved = (await rest(ctx.conn, 'PATCH', `sc_profiles?id=eq.${id}`, patch))[0];
    if (patch.published && !row.published) await issueId(ctx.conn, id);
    return { status: 200, body: { ok: true, profile: ownView(saved, miniState([saved], {})) } };
  }

  async function people(ctx) {
    const mine = await profileOfUser(ctx.conn, ctx.userId);
    const rows = (await prof(ctx.conn, `sc_profiles?published=eq.true&listed=eq.true&select=${PROFILE_COLS}&order=updated_at.desc&limit=60`)).filter((r) => !mine || r.id !== mine.id);
    if (!mine) return { status: 200, body: { ok: true, people: rows.map((r) => publicView(r, miniState([r], {}), null)).filter(Boolean), needProfile: true } };
    const rel = await relationsOf(ctx.conn, mine.id, rows.map((r) => r.id));
    const st = miniState([mine].concat(rows), rel);
    return { status: 200, body: { ok: true, people: rows.map((r) => publicView(r, st, mine.id)).filter(Boolean) } };
  }

  async function person(ctx, b) {
    const row = await profileBySlug(ctx.conn, String(b.slug || ''));
    const mine = await profileOfUser(ctx.conn, ctx.userId);
    if (!row || (!row.published && (!mine || mine.id !== row.id))) return { status: 404, body: { error: 'not_found' } };
    if (!mine || mine.id === row.id) return { status: 200, body: { ok: true, person: publicView(row, miniState([row], {}), null), self: !!mine && mine.id === row.id } };
    const rel = await relationsOf(ctx.conn, mine.id, [row.id]);
    const st = miniState([mine, row], rel);
    const v = publicView(row, st, mine.id);
    if (!v) return { status: 404, body: { error: 'not_found' } };
    return { status: 200, body: { ok: true, person: v } };
  }

  // 二人の小さな状態（ハート・スター・ブロック・取り消しの判断に使う）
  async function pairState(ctx, targetId) {
    const mine = await profileOfUser(ctx.conn, ctx.userId);
    if (!mine) return { error: { status: 409, body: { error: 'profile_required' } } };
    const target = await profileById(ctx.conn, String(targetId || ''));
    if (!target || target.id === mine.id) return { error: { status: 404, body: { error: 'not_found' } } };
    const rel = await relationsOf(ctx.conn, mine.id, [target.id]);
    return { mine, target, rel, st: miniState([mine, target], rel) };
  }
  const ERR_STATUS = { not_found: 404, unpublished: 404, blocked: 403, minor: 403, suspended: 403, limit: 429, star_limit: 429, reason: 400, mutual: 409, kind: 400 };

  async function heart(ctx, b) {
    if (!only(b, ['to', 'showName'])) return { status: 400, body: { error: 'invalid_request' } };
    const x = await pairState(ctx, b.to); if (x.error) return x.error;
    const day = tokyoDay(now());
    const r = C.sendHeart(x.st, x.mine.id, x.target.id, day);
    if (!r.ok) return { status: ERR_STATUS[r.error] || 400, body: { error: r.error } };
    if (!r.duplicate) { try { await rest(ctx.conn, 'POST', 'sc_hearts', { from_profile: x.mine.id, to_profile: x.target.id, day, name_public: b.showName === true }, 'return=minimal'); } catch (e) { if (e.code !== 'conflict') throw e; } }
    return { status: 200, body: { ok: true, duplicate: !!r.duplicate, left: r.left } };
  }
  async function star(ctx, b) {
    if (!only(b, ['to', 'reason', 'showName', 'mateName'])) return { status: 400, body: { error: 'invalid_request' } };
    const x = await pairState(ctx, b.to); if (x.error) return x.error;
    const day = tokyoDay(now());
    const reason = b.reason ? String(b.reason) : '';
    const r = C.sendStar(x.st, x.mine.id, x.target.id, 'sc_' + crypto.randomBytes(6).toString('hex'), day, reason || undefined);
    if (!r.ok) return { status: ERR_STATUS[r.error] || 400, body: { error: r.error } };
    if (!r.duplicate) {
      const t = r.state.starTransfers[r.state.starTransfers.length - 1];
      try { await rest(ctx.conn, 'POST', 'sc_stars', { from_profile: x.mine.id, to_profile: x.target.id, kind: t.kind, reason: reason || null, day, name_public: b.showName === true, mate_public: b.mateName === true }, 'return=minimal'); } catch (e) { if (e.code !== 'conflict') throw e; }
    }
    return { status: 200, body: { ok: true, duplicate: !!r.duplicate, mutual: !!r.mutual, left: r.left } };
  }
  async function withdraw(ctx, b) {
    if (!only(b, ['to', 'kind'])) return { status: 400, body: { error: 'invalid_request' } };
    const x = await pairState(ctx, b.to); if (x.error) return x.error;
    const r = C.withdrawReaction(x.st, x.mine.id, b.kind, x.target.id);
    if (!r.ok) return { status: ERR_STATUS[r.error] || 400, body: { error: r.error } };
    const day = tokyoDay(now());
    if (b.kind === 'heart') {
      const rows = x.rel.hearts.filter((h) => h.from_profile === x.mine.id && h.to_profile === x.target.id);
      for (const h of rows) {
        await rest(ctx.conn, 'POST', 'sc_withdrawn', { kind: 'heart', from_profile: x.mine.id, to_profile: x.target.id, day: h.day }, 'return=minimal');
        await rest(ctx.conn, 'DELETE', `sc_hearts?from_profile=eq.${x.mine.id}&to_profile=eq.${x.target.id}&day=eq.${h.day}`, undefined, 'return=minimal');
      }
    } else {
      const t = x.rel.stars.find((s) => s.from_profile === x.mine.id && s.to_profile === x.target.id);
      if (t) {
        await rest(ctx.conn, 'POST', 'sc_withdrawn', { kind: 'star', from_profile: x.mine.id, to_profile: x.target.id, star_kind: t.kind, day: t.day || day }, 'return=minimal');
        await rest(ctx.conn, 'DELETE', `sc_stars?from_profile=eq.${x.mine.id}&to_profile=eq.${x.target.id}`, undefined, 'return=minimal');
      }
    }
    return { status: 200, body: { ok: true } };
  }
  async function block(ctx, b) {
    if (!only(b, ['to'])) return { status: 400, body: { error: 'invalid_request' } };
    const x = await pairState(ctx, b.to); if (x.error) return x.error;
    try { await rest(ctx.conn, 'POST', 'sc_blocks', { by_profile: x.mine.id, target_profile: x.target.id }, 'return=minimal'); } catch (e) { if (e.code !== 'conflict') throw e; }
    return { status: 200, body: { ok: true } };
  }
  async function unblock(ctx, b) {
    if (!only(b, ['to'])) return { status: 400, body: { error: 'invalid_request' } };
    const x = await pairState(ctx, b.to); if (x.error) return x.error;
    await rest(ctx.conn, 'DELETE', `sc_blocks?by_profile=eq.${x.mine.id}&target_profile=eq.${x.target.id}`, undefined, 'return=minimal');
    return { status: 200, body: { ok: true } };
  }
  async function report(ctx, b) {
    if (!only(b, ['to', 'reason', 'note']) || !Object.prototype.hasOwnProperty.call(C.REPORT_REASONS, b.reason || '')) return { status: 400, body: { error: 'invalid_request' } };
    const x = await pairState(ctx, b.to); if (x.error) return x.error;
    await rest(ctx.conn, 'POST', 'sc_abuse_reports', { by_profile: x.mine.id, target_profile: x.target.id, reason: b.reason, note: String(b.note || '').slice(0, 400) }, 'return=minimal');
    return { status: 200, body: { ok: true } };
  }

  // ---- 相性解析 ----
  async function pairCheck(ctx, slug) {
    const target = await profileBySlug(ctx.conn, String(slug || ''));
    const mine = await profileOfUser(ctx.conn, ctx.userId);
    if (!mine) return { reason: 'profile_required' };
    if (!target || target.id === mine.id) return { reason: 'not_found' };
    const rel = await relationsOf(ctx.conn, mine.id, [target.id]);
    const st = miniState([mine, target], rel);
    if (C.blockedEither(st, mine.id, target.id)) return { reason: 'blocked', mine, target };
    const key = pairKeyOf(mine.id, target.id);
    const paid = (await sel(ctx.conn, `sc_pair_orders?pair_key=eq.${encodeURIComponent(key)}&status=eq.paid&select=id,buyer_profile,subject_profile`))[0] || null;
    if (paid) {
      // 読めるのは、自分の視点の写しがあり、受け取りを断っていない時だけ（断った人に「読む」を出さない）
      const cp = (await sel(ctx.conn, `sc_pair_copies?order_id=eq.${paid.id}&viewer_profile=eq.${mine.id}&select=refused_at`))[0];
      return { reason: 'owned', orderId: paid.id, readable: !!cp && !cp.refused_at, mine, target };
    }
    const why = pairAllowedBy(target, C.isMutual(st, mine.id, target.id));
    if (why) return { reason: why, mine, target };
    const [recA, ownerB] = await Promise.all([latestRecord(ctx.conn, ctx.userId), target.owner_user_id]);
    if (!recA) return { reason: 'self_no_diag', mine, target };
    const recB = await latestRecord(ctx.conn, ownerB);
    if (!recB) return { reason: 'subject_no_diag', mine, target };
    if (!PR.comparable(recA, recB).ok) return { reason: 'version_mismatch', mine, target };
    return { reason: '', mine, target, recA, recB, st };
  }
  async function pairQuote(ctx, b) {
    if (!only(b, ['slug'])) return { status: 400, body: { error: 'invalid_request' } };
    const q = await pairCheck(ctx, b.slug);
    // 自分の支払い途中の注文（決済画面を作ったもの）。購入前の画面で「決済状況を確認」を先に出すために返す
    const pend = q.mine && q.target && q.reason !== 'owned' && q.reason !== 'blocked' ? (await sel(ctx.conn, `sc_pair_orders?buyer_profile=eq.${q.mine.id}&subject_profile=eq.${q.target.id}&status=eq.pending&select=id,stripe_checkout_session_id`)).find((o) => o.stripe_checkout_session_id) : null;
    return { status: 200, body: { ok: true, canBuy: !q.reason && pairSalesOpen(), reason: q.reason || (pairSalesOpen() ? '' : 'sales_closed'), orderId: q.orderId || null, readable: q.reason === 'owned' ? !!q.readable : null, pendingOrderId: pend ? pend.id : null, amount: PAIR_AMOUNT } };
  }
  function factsOf(st, buyer, subject) {
    const vis = (pp, id) => (pp && pp.blocks.indexOf(id) >= 0);
    const side = (id, viewer) => {
      const pp = C.publicProfile(st, id, viewer === id ? null : viewer);
      if (!pp) return {};
      return { likes: (pp.likes || []).slice(), oshi: vis(pp, 'likes') ? (pp.oshi || []).slice() : [], playstyle: vis(pp, 'playstyle') ? (pp.playstyle || []).slice() : [],
        lookingFor: vis(pp, 'welcome') || vis(pp, 'about') ? (pp.lookingFor || []).slice() : [], hours: pp.hours || '', vc: pp.vc || '' };
    };
    return { a: side(buyer, buyer), b: side(subject, buyer), a2: side(buyer, subject), b2: side(subject, subject) };
  }
  async function pairBuy(ctx, b) {
    if (!only(b, ['slug', 'attempt'])) return { status: 400, body: { error: 'invalid_request' } };
    if (!pairSalesOpen()) return { status: 503, body: { error: 'sales_closed' } };
    if (!ctx.payOk) return { status: 404, body: { error: 'not_available' } };
    const origin = CP.strictHttpsOrigin(env.COMPLETE_CHECKOUT_ORIGIN);
    const allowed = ctx.conn.appEnv === 'production' ? ['https://element-diagnosis-five.vercel.app'] : ['https://element-diagnosis-git-release-c-preview-nmkw0322-4497s-projects.vercel.app'];
    if (!origin || !allowed.includes(origin)) return { status: 503, body: { error: 'service_unavailable', incident_id: logError(logger, 'checkout_origin') } };
    if (ctx.conn.appEnv === 'production' && !env.STRIPE_PRICE_PAIR_REPORT) return { status: 503, body: { error: 'service_unavailable', incident_id: logError(logger, 'price_missing') } };
    const q = await pairCheck(ctx, b.slug);
    if (q.reason === 'owned') return { status: 409, body: { error: 'owned', orderId: q.orderId } };
    if (q.reason) return { status: 409, body: { error: q.reason } };
    // 支払い待ちの注文があれば、その決済画面を返す（同じ二人で決済画面を増やさない）
    const pend = (await sel(ctx.conn, `sc_pair_orders?buyer_profile=eq.${q.mine.id}&subject_profile=eq.${q.target.id}&status=eq.pending&select=id,stripe_checkout_session_id,created_at`))[0];
    if (pend && pend.stripe_checkout_session_id) {
      try {
        const s = await CP.stripeCall(() => stripeOf().checkout.sessions.retrieve(pend.stripe_checkout_session_id));
        if (s && s.status === 'open' && CP.isStripeCheckoutUrl(s.url)) return { status: 200, body: { checkoutUrl: s.url, orderId: pend.id } };
        if (s && s.status === 'complete') { await settle(ctx, pend.id); return { status: 409, body: { error: 'owned', orderId: pend.id } }; }
      } catch { /* 作り直す */ }
      await rest(ctx.conn, 'PATCH', `sc_pair_orders?id=eq.${pend.id}&status=eq.pending`, { status: 'canceled' }, 'return=minimal');
    } else if (pend) await rest(ctx.conn, 'PATCH', `sc_pair_orders?id=eq.${pend.id}&status=eq.pending`, { status: 'canceled' }, 'return=minimal');
    const facts = factsOf(q.st, q.mine.id, q.target.id);
    // 購入時点の内容：購入者が確認した両視点を、注文に保存する（支払いが確定した時に各視点の本文として固定する）
    const snapshot = { calc: PR.CALC_VERSION, buyer: pairContent('buyer', q.mine, q.target, q.recA, q.recB, facts), subject: pairContent('subject', q.mine, q.target, q.recA, q.recB, facts) };
    if (!snapshot.buyer.report || !snapshot.subject.report) return { status: 409, body: { error: 'version_mismatch' } };
    let order;
    try {
      order = (await rest(ctx.conn, 'POST', 'sc_pair_orders', { buyer_profile: q.mine.id, subject_profile: q.target.id, pair_key: pairKeyOf(q.mine.id, q.target.id), status: 'pending',
        amount_jpy: PAIR_AMOUNT, calc_version: PR.CALC_VERSION, env: ctx.conn.stripeMode === 'live' ? 'live' : 'test', buyer_record_id: q.recA.recordId, subject_record_id: q.recB.recordId, facts, snapshot }))[0];
    } catch (e) { if (e.code === 'conflict') return { status: 409, body: { error: 'attempt_conflict' } }; throw e; }
    const lineItem = env.STRIPE_PRICE_PAIR_REPORT ? { price: env.STRIPE_PRICE_PAIR_REPORT, quantity: 1 }
      : { price_data: { currency: 'jpy', unit_amount: PAIR_AMOUNT, product_data: { name: PAIR_PRODUCT_NAME } }, quantity: 1 };
    let session;
    try {
      session = await CP.stripeCall(() => stripeOf().checkout.sessions.create({
        mode: 'payment', line_items: [lineItem], payment_method_types: ['card'], locale: 'ja',
        success_url: `${origin}/seien?sc_pair=${order.id}`, cancel_url: `${origin}/seien#/connect`,
        metadata: { order_id: order.id, app: PAIR_APP, env: ctx.conn.appEnv },
      }, { idempotencyKey: `sc-pair-${order.id}` }));
    } catch (err) {
      await rest(ctx.conn, 'PATCH', `sc_pair_orders?id=eq.${order.id}`, { status: 'canceled' }, 'return=minimal');
      throw err;
    }
    if (!session || !CP.isStripeCheckoutUrl(session.url) || session.amount_total !== PAIR_AMOUNT || session.currency !== 'jpy' || session.livemode !== CP.livemodeOf(ctx.conn)) {
      try { if (session && session.id) await CP.stripeCall(() => stripeOf().checkout.sessions.expire(session.id)); } catch { /* 期限切れで閉じる */ }
      await rest(ctx.conn, 'PATCH', `sc_pair_orders?id=eq.${order.id}`, { status: 'canceled' }, 'return=minimal');
      return { status: 503, body: { error: 'service_unavailable', incident_id: logError(logger, 'checkout_session_invalid') } };
    }
    await rest(ctx.conn, 'PATCH', `sc_pair_orders?id=eq.${order.id}`, { stripe_checkout_session_id: session.id }, 'return=minimal');
    return { status: 200, body: { checkoutUrl: session.url, orderId: order.id, amount: PAIR_AMOUNT } };
  }
  // 支払いの確認：Stripe に問い合わせ、支払い済み・金額・注文の照合が合えば、DB の sc_pair_settle で確定する。
  //   sc_pair_settle は注文を行ロックし、paid 化・照合の記録・両視点の作成を1つのトランザクションで行う（docs/sql/starconnect_05）。
  //   既に paid の注文でも呼び、途中で止まって不足した視点だけを補う（受取拒否済み・既存の行は上書きしない）。取消・返金・異議中は戻さない。
  async function settle(ctx, orderId) {
    const o = (await sel(ctx.conn, `sc_pair_orders?id=eq.${orderId}&select=id,status,stripe_checkout_session_id`))[0];
    if (!o) return 'not_found';
    let event = null;
    if (o.status === 'pending') {
      if (!o.stripe_checkout_session_id) return 'pending';
      const s = await CP.stripeCall(() => stripeOf().checkout.sessions.retrieve(o.stripe_checkout_session_id));
      const meta = (s && s.metadata) || {};
      if (!s || s.payment_status !== 'paid' || s.amount_total !== PAIR_AMOUNT || s.currency !== 'jpy' || meta.order_id !== o.id || meta.app !== PAIR_APP || s.livemode !== CP.livemodeOf(ctx.conn)) return 'pending';
      event = 'confirm:' + s.id;
    } else if (o.status !== 'paid') return o.status;
    const r = await rest(ctx.conn, 'POST', 'rpc/sc_pair_settle', { p_order: o.id, p_event: event, p_paid_at: new Date(now()).toISOString() });
    // 同じ二人の支払い済みが既にある（同時に2件買われた）。この注文は pending のまま、返金の対象として残す
    if (r === 'duplicate') logError(logger, 'pair_duplicate_paid_refund_needed');
    return typeof r === 'string' ? r : 'pending';
  }
  async function pairConfirm(ctx, b) {
    if (!only(b, ['orderId']) || !UUID_RE.test(String(b.orderId || ''))) return { status: 400, body: { error: 'invalid_request' } };
    const mine = await profileOfUser(ctx.conn, ctx.userId);
    const o = mine && (await sel(ctx.conn, `sc_pair_orders?id=eq.${b.orderId}&buyer_profile=eq.${mine.id}&select=id`))[0];
    if (!o) return { status: 404, body: { error: 'not_found' } };
    if (!ctx.payOk) return { status: 404, body: { error: 'not_available' } };
    const st = await settle(ctx, o.id);
    return { status: 200, body: { ok: true, state: st } };
  }
  // 届いた・買った相性解析の一覧。支払い済みの注文だけを先に選び（返金・異議・取消・受取拒否は含めない）、
  //   相手は各行の注文から導き、ID で名前を結ぶ（並び順や絞り込みに頼らない）。続きは before（作成時刻）で取る
  async function pairList(ctx, b) {
    if (!only(b || {}, ['before'])) return { status: 400, body: { error: 'invalid_request' } };
    const mine = await profileOfUser(ctx.conn, ctx.userId);
    if (!mine) return { status: 200, body: { ok: true, reports: [], pending: [], next: null } };
    const before = b && b.before && !Number.isNaN(Date.parse(b.before)) ? `&created_at=lt.${encodeURIComponent(new Date(b.before).toISOString())}` : '';
    const LIMIT = 100;
    const copies = await sel(ctx.conn, `sc_pair_copies?viewer_profile=eq.${mine.id}&refused_at=is.null&select=order_id,perspective,created_at,sc_pair_orders!inner(buyer_profile,subject_profile,paid_at,status)&sc_pair_orders.status=eq.paid${before}&order=created_at.desc&limit=${LIMIT}`);
    const rows = copies.filter((c) => c.sc_pair_orders && c.sc_pair_orders.status === 'paid')
      .map((c) => ({ c, other: c.perspective === 'buyer' ? c.sc_pair_orders.subject_profile : c.sc_pair_orders.buyer_profile }));
    const byId = new Map((await profilesByIds(ctx.conn, rows.map((x) => x.other))).map((p) => [p.id, p]));
    // 自分が買い手の、支払い途中の注文（決済画面を作ったものだけ）。つながりの「決済状況を確認」に使う
    const pend = before ? [] : (await sel(ctx.conn, `sc_pair_orders?buyer_profile=eq.${mine.id}&status=eq.pending&select=id,subject_profile,stripe_checkout_session_id`)).filter((o) => o.stripe_checkout_session_id);
    return { status: 200, body: { ok: true, pending: pend.map((o) => ({ orderId: o.id, otherId: o.subject_profile })), next: copies.length === LIMIT ? copies[copies.length - 1].created_at : null, reports: rows.map(({ c, other }) => {
      const o = byId.get(other);
      return { orderId: c.order_id, perspective: c.perspective, otherId: other, otherName: o ? o.name : '', otherMissing: !o, paidOn: CP.jstDate(c.sc_pair_orders.paid_at) };
    }) } };
  }
  // 1つの視点の本文（表示名・タイプ・診断日・計算版・本文）。購入時の記録と facts から作る
  function pairContent(perspective, buyer, subject, recA, recB, f) {
    f = f || {};
    const asBuyer = perspective === 'buyer';
    const me1 = asBuyer ? { p: buyer, rec: recA, prof: f.a } : { p: subject, rec: recB, prof: f.b2 };
    const ot = asBuyer ? { p: subject, rec: recB, prof: f.b } : { p: buyer, rec: recA, prof: f.a2 };
    const [mm, om] = alignMirrors(me1.rec, ot.rec);
    const r = PR.build({ buyer: { name: me1.p.name, rec: me1.rec, attrs: me1.rec.attrs, mirror: mm, profile: me1.prof || {} },
      other: { name: ot.p.name, rec: ot.rec, attrs: ot.rec.attrs, mirror: om, profile: ot.prof || {} }, sameTz: true,
      contact: { stopped: false, canView: false } });
    return { a: { name: me1.p.name, type: me1.rec.typeName, date: me1.rec.diagnosedAt }, b: { name: ot.p.name, type: ot.rec.typeName, date: ot.rec.diagnosedAt },
      calc: PR.CALC_VERSION, report: r && r.ok ? r : null, error: r && !r.ok ? r.error : '' };
  }
  // 購入時に固定した本文のうち、当時の不具合でキャラクターが出なかった面と、以前の作り方のマルチ適性だけを、その注文の診断記録から作り直して見せる。
  //   ほかの面・点数・名前は購入時のまま。DB は書き換えない。記録が残っていない・作り直せない時は、購入時の本文をそのまま返す
  async function repairReport(ctx, o, perspective, buyer, subject, c) {
    const chs = Array.isArray(c.report.chapters) ? c.report.chapters : [];
    const need = chs.filter((x) => ((x.id === 'mirror' || x.id === 'mirrorall') && x.ok === false) || (x.id === 'multi' && x.v && Array.isArray(x.v.legend))).map((x) => x.id);
    if (!need.length || !o.buyer_record_id || !o.subject_record_id || (c.calc || o.calc_version) !== PR.CALC_VERSION) return c;
    try {
      const [recA, recB] = await Promise.all([latestRecord(ctx.conn, buyer.owner_user_id, o.buyer_record_id), latestRecord(ctx.conn, subject.owner_user_id, o.subject_record_id)]);
      if (!recA || !recB) return c;
      const [nb, ns] = perspective === 'buyer' ? [c.a.name, c.b.name] : [c.b.name, c.a.name];
      const n = pairContent(perspective, { name: nb }, { name: ns }, recA, recB, o.facts);
      if (!n.report) return c;
      const by = new Map(n.report.chapters.map((x) => [x.id, x]));
      return Object.assign({}, c, { report: Object.assign({}, c.report, { chapters: chs.map((x) => (need.includes(x.id) && by.has(x.id) ? Object.assign({}, x, by.get(x.id)) : x)) }) });
    } catch { return c; }
  }
  // 連絡の操作だけは、今の公開状態で決める（本文は購入時のまま）
  function withContact(report, otherPublished) {
    const x = JSON.parse(JSON.stringify(report));
    (Array.isArray(x.chapters) ? x.chapters : []).forEach((p) => { if (p.id === 'action' && p.contact && p.contact.state === 'react') p.contact.canView = !!otherPublished; });
    return x;
  }
  // 購入済みの相性解析を読む：本人の視点・有効な注文（paid）・受取拒否・ブロックを照合し、購入時に固定した本文を返す。
  //   解析対象者が今後の受付を止めても、購入済みは読める（撤回で閲覧を止める仕組みは廃止）。
  //   固定した本文が無い古い注文は、注文の記録ID・facts・当時の計算版で作り直す。作り直せない場合は record_changed（今の診断で上書きしない）
  async function pairView(ctx, b) {
    if (!only(b, ['orderId']) || !UUID_RE.test(String(b.orderId || ''))) return { status: 400, body: { error: 'invalid_request' } };
    const mine = await profileOfUser(ctx.conn, ctx.userId);
    const copy = mine && (await sel(ctx.conn, `sc_pair_copies?order_id=eq.${b.orderId}&viewer_profile=eq.${mine.id}&select=perspective,refused_at,content,fixed_at`))[0];
    if (!copy || copy.refused_at) return { status: 404, body: { error: 'not_found' } };
    const o = (await sel(ctx.conn, `sc_pair_orders?id=eq.${b.orderId}&status=eq.paid&select=id,buyer_profile,subject_profile,buyer_record_id,subject_record_id,facts,calc_version,paid_at,snapshot`))[0];
    if (!o) return { status: 404, body: { error: 'not_found' } };
    const [buyer, subject] = await Promise.all([profileById(ctx.conn, o.buyer_profile), profileById(ctx.conn, o.subject_profile)]);
    if (!buyer || !subject) return { status: 404, body: { error: 'not_found' } };
    const rel = await relationsOf(ctx.conn, buyer.id, [subject.id]);
    const st = miniState([buyer, subject], rel);
    if (C.blockedEither(st, buyer.id, subject.id)) return { status: 200, body: { ok: false, error: 'blocked' } };
    const asBuyer = copy.perspective === 'buyer';
    const other = asBuyer ? subject : buyer;
    let c = copy.content && copy.content.report ? copy.content : (o.snapshot && o.snapshot[copy.perspective] && o.snapshot[copy.perspective].report ? o.snapshot[copy.perspective] : null);
    let source = c ? 'fixed' : 'rebuilt';
    if (c) c = await repairReport(ctx, o, copy.perspective, buyer, subject, c);
    if (!c) {
      if (o.calc_version !== PR.CALC_VERSION) return { status: 200, body: { ok: false, error: 'record_changed' } };
      const [recA, recB] = await Promise.all([latestRecord(ctx.conn, buyer.owner_user_id, o.buyer_record_id), latestRecord(ctx.conn, subject.owner_user_id, o.subject_record_id)]);
      if (!recA || !recB || !o.buyer_record_id || !o.subject_record_id) return { status: 200, body: { ok: false, error: 'record_changed' } };
      c = pairContent(copy.perspective, buyer, subject, recA, recB, o.facts);
      if (!c.report) return { status: 200, body: { ok: false, error: c.error || 'record_changed' } };
    }
    return { status: 200, body: { ok: true, perspective: copy.perspective, a: c.a, b: c.b, report: withContact(c.report, other.published), paidOn: CP.jstDate(o.paid_at), calc: c.calc || o.calc_version, source } };
  }
  // ---- この人の解析レポート ----
  const reportMinor = (row) => { const b = (row && row.body) || {}; return b.minor === true || b.suspended === true || C.ageMinor(b.age || ''); };
  // 受付（行が無い＝受け付ける。止めた人だけ off の行がある）と、自分が買った相手。表を読めない時は売らない（ready=false）
  async function reportFacts(ctx, mine, others) {
    try {
      const ids = [mine.id].concat(others.map((r) => r.id));
      const off = new Set((await sel(ctx.conn, `sc_report_consents?owner_profile=in.${inList(ids)}&status=eq.off&select=owner_profile`)).map((r) => r.owner_profile));
      const owned = (await sel(ctx.conn, `sc_report_orders?buyer_profile=eq.${mine.id}&status=eq.paid&select=subject_profile`)).map((r) => r.subject_profile);
      return { ready: true, accept: new Set(others.filter((r) => !off.has(r.id) && !reportMinor(r)).map((r) => r.id)), owned, mine: reportMinor(mine) ? 'minor' : off.has(mine.id) ? 'off' : 'on' };
    } catch { return { ready: false, accept: new Set(), owned: [], mine: null }; }
  }
  // 本人の受付の切り替え（設定の画面だけから呼ぶ）
  async function reportAccept(ctx, b) {
    if (!only(b, ['on']) || typeof b.on !== 'boolean') return { status: 400, body: { error: 'invalid_request' } };
    const mine = await profileOfUser(ctx.conn, ctx.userId);
    if (!mine) return { status: 409, body: { error: 'profile_required' } };
    if (b.on && reportMinor(mine)) return { status: 403, body: { error: 'minor' } };
    const v = { status: b.on ? 'on' : 'off', terms_version: REPORT_TERMS_VERSION, updated_at: new Date(now()).toISOString() };
    const has = (await sel(ctx.conn, `sc_report_consents?owner_profile=eq.${mine.id}&select=owner_profile`))[0];
    if (!has) { try { await rest(ctx.conn, 'POST', 'sc_report_consents', Object.assign({ owner_profile: mine.id }, v), 'return=minimal'); return { status: 200, body: { ok: true, on: b.on } }; } catch (e) { if (e.code !== 'conflict') throw e; } }
    await rest(ctx.conn, 'PATCH', `sc_report_consents?owner_profile=eq.${mine.id}`, v, 'return=minimal');
    return { status: 200, body: { ok: true, on: b.on } };
  }
  // その人の診断記録（ページに出している記録を優先）から、文章だけの本文を作る。数値・根拠の軸・回答は入れない
  async function reportContent(ctx, target) {
    const rid = target.body && typeof target.body.diagnosisRecordId === 'string' && UUID_RE.test(target.body.diagnosisRecordId) ? target.body.diagnosisRecordId : null;
    const rec = (rid && await latestRecord(ctx.conn, target.owner_user_id, rid)) || await latestRecord(ctx.conn, target.owner_user_id);
    if (!rec) return null;
    const vals = rec.scores.values || {}, ks = ETI.V_AXES.filter((k) => typeof vals[k] === 'number');
    if (ks.length !== ETI.V_AXES.length) return null;
    const mean = ks.reduce((n, k) => n + vals[k], 0) / ks.length, vc = {};
    const kept = rec.valuesCentered || {};
    ks.forEach((k) => { vc[k] = typeof kept[k] === 'number' ? kept[k] : (vals[k] - mean) / 25; });   // 保存値。無い記録は同じ式（表示値 0〜100 → −2〜2 の目盛り）で出す
    const r = ETI.build(Object.assign({}, rec, { name: target.name, scores: Object.assign({}, rec.scores, { valuesCentered: vc }) }));
    if (!r || !r.ok || !Array.isArray(r.detail) || !r.detail.length) return null;
    // 124人の版の記録：新しい紙面（点数・順位・一致度を含む。12/26 運営者の決定）も一緒に固定する。
    //   作れない時・以前の版の記録は、今までの文章だけで売る。購入済みの内容は変えない
    let book = null;
    if (rec.mirror && rec.mirror.version === 'ETI-MIRROR-2.2.0' && (ctx.conn.appEnv === 'production' ? env.REPORT_NEXT_ENABLED === 'true' : env.REPORT_NEXT_ENABLED !== 'false')) {
      try {
        const [a] = await sel(ctx.conn, `diagnosis_answers?session_id=eq.${rec.recordId}&select=encoded_answers`);
        if (a && a.encoded_answers) book = require('./report-next/eti-standard.js').buildFromCode(a.encoded_answers, rec.diagnosedAt, `${target.name}さん`);
      } catch { logError(logger, 'member_report_next_failed'); }
    }
    return { recordId: rec.recordId, content: { ...(book ? { book } : {}), name: target.name, type: rec.typeName, element: rec.attrs.element || '', weapon: rec.attrs.weapon || '', date: rec.diagnosedAt, rule: ETI.RULE_VERSION,
      chapters: r.detail.map((c) => ({ id: c.id, title: c.title, lines: (c.lines || []).map((l) => String(l.text || '')).filter(Boolean) })) } };
  }
  async function reportCheck(ctx, slug) {
    const target = await profileBySlug(ctx.conn, String(slug || ''));
    const mine = await profileOfUser(ctx.conn, ctx.userId);
    if (!mine) return { reason: 'profile_required' };
    if (!target || target.id === mine.id) return { reason: 'not_found' };
    const st = miniState([mine, target], await relationsOf(ctx.conn, mine.id, [target.id]));
    if (C.blockedEither(st, mine.id, target.id)) return { reason: 'blocked', mine, target };
    if (!target.published) return { reason: 'not_found', mine };
    const paid = (await sel(ctx.conn, `sc_report_orders?buyer_profile=eq.${mine.id}&subject_profile=eq.${target.id}&status=eq.paid&select=id,content,paid_at`))[0];
    if (paid) return { reason: 'owned', order: paid, mine, target };
    const off = (await sel(ctx.conn, `sc_report_consents?owner_profile=eq.${target.id}&status=eq.off&select=owner_profile`))[0];
    if (off || reportMinor(target)) return { reason: 'not_accepting', mine, target };
    const made = await reportContent(ctx, target);
    return made ? { reason: '', mine, target, made } : { reason: 'not_accepting', mine, target };
  }
  async function reportQuote(ctx, b) {
    if (!only(b, ['slug'])) return { status: 400, body: { error: 'invalid_request' } };
    const q = await reportCheck(ctx, b.slug), c = q.made && q.made.content;
    const smp = c && c.chapters.find((x) => x.id === 'comfort');
    return { status: 200, body: { ok: true, canBuy: !q.reason && reportSalesOpen(), reason: q.reason || (reportSalesOpen() ? '' : 'sales_closed'), amount: REPORT_AMOUNT,
      numbers: !!(c && c.book), chapters: c ? (c.book ? c.book.pages.filter((x) => x.n).map((x) => x.label) : c.chapters.map((x) => x.title)) : [], sample: smp && smp.lines[0] ? { title: smp.title, line: smp.lines[0] } : null, type: c ? c.type : '', date: c ? c.date : '' } };
  }
  async function reportBuy(ctx, b) {
    if (!only(b, ['slug'])) return { status: 400, body: { error: 'invalid_request' } };
    if (!reportSalesOpen()) return { status: 503, body: { error: 'sales_closed' } };
    if (!ctx.payOk) return { status: 404, body: { error: 'not_available' } };
    const origin = CP.strictHttpsOrigin(env.COMPLETE_CHECKOUT_ORIGIN), prod = ctx.conn.appEnv === 'production';
    if (origin !== (prod ? 'https://element-diagnosis-five.vercel.app' : 'https://element-diagnosis-git-release-c-preview-nmkw0322-4497s-projects.vercel.app')) return { status: 503, body: { error: 'service_unavailable', incident_id: logError(logger, 'checkout_origin') } };
    if (prod && !env.STRIPE_PRICE_MEMBER_REPORT) return { status: 503, body: { error: 'service_unavailable', incident_id: logError(logger, 'price_missing') } };
    const q = await reportCheck(ctx, b.slug);
    if (q.reason) return { status: 409, body: { error: q.reason } };
    const T = 'sc_report_orders', patch = (id, v) => rest(ctx.conn, 'PATCH', `${T}?id=eq.${id}&status=eq.pending`, v, 'return=minimal');
    // 支払い待ちがあれば、その決済画面を返す（二重に作らない）
    const pend = (await sel(ctx.conn, `${T}?buyer_profile=eq.${q.mine.id}&subject_profile=eq.${q.target.id}&status=eq.pending&select=id,stripe_checkout_session_id`))[0];
    if (pend) {
      const s = pend.stripe_checkout_session_id ? await CP.stripeCall(() => stripeOf().checkout.sessions.retrieve(pend.stripe_checkout_session_id)) : null;
      if (s && s.status === 'open' && CP.isStripeCheckoutUrl(s.url)) return { status: 200, body: { checkoutUrl: s.url, orderId: pend.id, amount: REPORT_AMOUNT } };
      if (s && s.status === 'complete') { await reportSettle(ctx, pend.id); return { status: 409, body: { error: 'owned' } }; }
      await patch(pend.id, { status: 'canceled' });
    }
    let order;
    try {
      order = (await rest(ctx.conn, 'POST', T, { buyer_profile: q.mine.id, subject_profile: q.target.id, status: 'pending', amount_jpy: REPORT_AMOUNT, env: ctx.conn.stripeMode === 'live' ? 'live' : 'test',
        subject_record_id: q.made.recordId, rule_version: ETI.RULE_VERSION, terms_version: REPORT_TERMS_VERSION, content: q.made.content }))[0];
    } catch (e) { if (e.code === 'conflict') return { status: 409, body: { error: 'attempt_conflict' } }; throw e; }
    let session;
    try {
      session = await CP.stripeCall(() => stripeOf().checkout.sessions.create({
        mode: 'payment', payment_method_types: ['card'], locale: 'ja',
        line_items: [env.STRIPE_PRICE_MEMBER_REPORT ? { price: env.STRIPE_PRICE_MEMBER_REPORT, quantity: 1 } : { price_data: { currency: 'jpy', unit_amount: REPORT_AMOUNT, product_data: { name: REPORT_PRODUCT_NAME } }, quantity: 1 }],
        success_url: `${origin}/seien?sc_report=${order.id}`, cancel_url: `${origin}/seien#/theirreport/${q.target.slug}`,
        metadata: { order_id: order.id, app: REPORT_APP, env: ctx.conn.appEnv },
      }, { idempotencyKey: `sc-report-${order.id}` }));
    } catch (err) { await patch(order.id, { status: 'canceled' }); throw err; }
    if (!session || !CP.isStripeCheckoutUrl(session.url) || session.amount_total !== REPORT_AMOUNT || session.currency !== 'jpy' || session.livemode !== CP.livemodeOf(ctx.conn)) {
      try { if (session && session.id) await CP.stripeCall(() => stripeOf().checkout.sessions.expire(session.id)); } catch { /* 期限切れで閉じる */ }
      await patch(order.id, { status: 'canceled' });
      return { status: 503, body: { error: 'service_unavailable', incident_id: logError(logger, 'checkout_session_invalid') } };
    }
    await patch(order.id, { stripe_checkout_session_id: session.id });
    return { status: 200, body: { checkoutUrl: session.url, orderId: order.id, amount: REPORT_AMOUNT } };
  }
  // 支払いの確定：Stripe に問い合わせて、支払い済み・金額・注文が合う時だけ pending → paid（1行の更新。何度呼んでも同じ）
  async function reportSettle(ctx, orderId) {
    const o = (await sel(ctx.conn, `sc_report_orders?id=eq.${orderId}&select=id,status,stripe_checkout_session_id`))[0];
    if (!o) return 'not_found';
    if (o.status !== 'pending') return o.status;
    if (!o.stripe_checkout_session_id) return 'pending';
    const s = await CP.stripeCall(() => stripeOf().checkout.sessions.retrieve(o.stripe_checkout_session_id)), meta = (s && s.metadata) || {};
    if (!s || s.payment_status !== 'paid' || s.amount_total !== REPORT_AMOUNT || s.currency !== 'jpy' || meta.order_id !== o.id || meta.app !== REPORT_APP || s.livemode !== CP.livemodeOf(ctx.conn)) return 'pending';
    try { await rest(ctx.conn, 'PATCH', `sc_report_orders?id=eq.${o.id}&status=eq.pending`, { status: 'paid', paid_at: new Date(now()).toISOString() }, 'return=minimal'); } catch (e) {
      if (e.code === 'conflict') { logError(logger, 'report_duplicate_paid_refund_needed'); return 'duplicate'; } throw e;
    }
    return 'paid';
  }
  async function reportConfirm(ctx, b) {
    if (!only(b, ['orderId']) || !UUID_RE.test(String(b.orderId || ''))) return { status: 400, body: { error: 'invalid_request' } };
    if (!ctx.payOk) return { status: 404, body: { error: 'not_available' } };
    const mine = await profileOfUser(ctx.conn, ctx.userId);
    const o = mine && (await sel(ctx.conn, `sc_report_orders?id=eq.${b.orderId}&buyer_profile=eq.${mine.id}&select=id,subject_profile`))[0];
    if (!o) return { status: 404, body: { error: 'not_found' } };
    const st = await reportSettle(ctx, o.id), t = await profileById(ctx.conn, o.subject_profile);
    return { status: 200, body: { ok: true, state: st, slug: t ? t.slug : '' } };
  }
  // 読む：買った本人だけ。買った時の内容を返す（相手が受付を止めても読める。ブロック・相手の非公開・返金の時は読めない）
  async function reportView(ctx, b) {
    if (!only(b, ['slug'])) return { status: 400, body: { error: 'invalid_request' } };
    const q = await reportCheck(ctx, b.slug);
    if (q.reason !== 'owned') return { status: 200, body: { ok: false, error: q.reason === 'blocked' || q.reason === 'not_found' ? q.reason : 'not_owned' } };
    return { status: 200, body: { ok: true, report: q.order.content, paidOn: CP.jstDate(q.order.paid_at) } };
  }
  async function pairRefuse(ctx, b) {
    if (!only(b, ['orderId']) || !UUID_RE.test(String(b.orderId || ''))) return { status: 400, body: { error: 'invalid_request' } };
    const mine = await profileOfUser(ctx.conn, ctx.userId);
    if (!mine) return { status: 404, body: { error: 'not_found' } };
    const rows = await rest(ctx.conn, 'PATCH', `sc_pair_copies?order_id=eq.${b.orderId}&viewer_profile=eq.${mine.id}&perspective=eq.subject&refused_at=is.null`, { refused_at: new Date(now()).toISOString() });
    return rows.length ? { status: 200, body: { ok: true } } : { status: 404, body: { error: 'not_found' } };
  }


  // ---- 承認済みの画面（js/seien-app.js）を実データで動かす ----
  // 他の人：見る人（本人）に見せてよい形（C.publicProfile）だけを、画面の人物の形に戻して渡す。非公開の項目・画像・UID は渡さない
  function viewerPerson(st, row, viewerId) {
    const pp = C.publicProfile(st, row.id, viewerId);
    if (!pp) return null;
    const out = Object.assign({}, pp, { id: row.id, published: true, listed: row.listed === true, stars: 0, sample: false, minor: false });
    out.blocks = (pp.blocks || []).filter((b) => !(pp.custom && pp.custom[b])).map((b) => ({ id: b, show: true }));
    out.custom = {}; out.spot = null; out.gallery = [];
    // プロフィール画像・表紙：公開している人の分だけ（参照を state() で署名付き URL に替える）
    const rp = rawPerson(row), rm = cleanMedia(rp);
    out.media = {}; out.avatar = ''; out.banner = '';
    ['avatar', 'banner'].forEach((k) => { if (rp[k] && rm[rp[k]]) { out.media[rp[k]] = rm[rp[k]]; out[k] = rp[k]; } });
    out.works = (pp.works || []).map((w) => { const r = Object.assign({}, w); delete r.img; return r; });
    out.visibility = {}; delete out.hidden; delete out.relation;
    // 相性解析の受付（members／companions／受け付けない＝''）。受け付けていない人に、購入の入口を出さないため。判定そのものは pairCheck のまま
    out.pairAccept = row.pair_visibility === 'members' || row.pair_visibility === 'companions' ? row.pair_visibility : '';
    return out;
  }
  async function state(ctx, b) {
    // 開こうとしているページの slug（共有 URL・公開ページから来た時）。紹介に載せていない・つながりのない公開ページも、その1人だけ加える
    const want = b && typeof b.slug === 'string' && /^[a-z0-9][a-z0-9-]{0,62}$/i.test(b.slug) ? b.slug : '';
    if (b && !only(b, ['slug'])) return { status: 400, body: { error: 'invalid_request' } };
    let mine = await syncDiagnosis(ctx, await profileOfUser(ctx.conn, ctx.userId));
    if (!mine) {
      // はじめての人：非公開の下書きを作る（一覧にも URL にも出ない）。名前は初回作成の画面で本人が決める
      const slug = 'sc-' + crypto.randomBytes(5).toString('hex');
      try { mine = (await rest(ctx.conn, 'POST', 'sc_profiles', Object.assign({ owner_user_id: ctx.userId, slug, name: '旅人', body: { setupDone: false, reactVis: NEW_REACT_VIS } }, pairDefaults())))[0]; } catch (e) { if (e.code !== 'conflict') throw e; mine = await profileOfUser(ctx.conn, ctx.userId); }
    }
    const listed = (await prof(ctx.conn, `sc_profiles?published=eq.true&listed=eq.true&select=${PROFILE_COLS}&order=updated_at.desc&limit=60`)).filter((r) => r.id !== mine.id);
    const rel = await relationsOf(ctx.conn, mine.id, null);
    const relIds = [...new Set([].concat(rel.hearts, rel.stars).map((x) => (x.from_profile === mine.id ? x.to_profile : x.from_profile)))].filter((id) => !listed.some((r) => r.id === id));
    const relRows = await profilesByIds(ctx.conn, relIds);
    const others = listed.concat(relRows.filter((r) => r.published));
    if (want && !others.some((r) => r.slug === want)) { const wr = await profileBySlug(ctx.conn, want); if (wr && wr.published && wr.id !== mine.id && !others.some((r) => r.id === wr.id)) others.push(wr); }
    // 公開 URL の短い ID（公開中の本人にまだ無ければ、ここで発行する。発行できなければ今の URL のまま）
    await withPublicIds((q) => sel(ctx.conn, q), [mine].concat(others));
    if (mine.published && !mine.pid) mine.pid = await issueId(ctx.conn, mine.id);
    const st = miniState([mine].concat(others), rel);
    const people = [Object.assign(rawPerson(mine), { pid: mine.pid })];
    others.forEach((r) => { const v = viewerPerson(st, r, mine.id); if (v) people.push(Object.assign(v, { pid: r.pid })); });
    // ページを公開していない人から届いた・送ったハートとスター：名前だけ（ページの中身・URL は渡さない）
    relRows.filter((r) => !r.published).forEach((r) => people.push({ id: r.id, name: r.name, slug: '', published: false, listed: false, stars: 0, sample: false, minor: false }));
    await signPeople(ctx.conn, people, [mine].concat(others));
    // この人の解析レポート：受け付けている人の印と、自分が買った相手（自分の購入だけ。ほかの人の購入状態は出さない）
    const rep = await reportFacts(ctx, mine, others);
    people.forEach((p) => { if (rep.accept.has(p.id) && p.diagnosis && p.diagnosis.label) p.reportAccept = true; });
    const eti = await etiState(ctx.conn, ctx.userId);
    const mineRid = mine.body && typeof mine.body.diagnosisRecordId === 'string' ? mine.body.diagnosisRecordId : '';
    const ids = new Set(people.map((p) => p.id));
    const keep = (x) => ids.has(x.from) && ids.has(x.to);
    return { status: 200, body: { ok: true, me: mine.id, people,
      rel: { hearts: st.hearts.filter(keep), starTransfers: st.starTransfers.filter(keep), withdrawn: st.withdrawn.filter((w) => ids.has(w.to)), blocks: st.blocks.filter((b) => b.by === mine.id) },
      account: { reportOwned: rep.owned.filter((id) => ids.has(id)), reportMine: rep.mine, hasDiagnosis: eti === null ? null : eti === 'ok', eti, slug: mine.slug, published: mine.published, listed: mine.listed, xUrl: xUrlOf(xHandleOfRow(mine)) || '', xHeld: xIsHeld(mine), xClosed: xClosed(), isAdmin: isAdmin(ctx.userId), pairVisibility: mine.pair_visibility, pairConsent: !!mine.pair_consent_at, publicVersion: mine.public_version | 0,
        // 本人だけ：プロフィールに出している元素診断の記録（解析レポートの購入・閲覧の入口に使う。購入状態はこの記録の私の記録で確かめる）
        diagnosisRecordId: mineRid,
        // 本人だけ：その記録で持っている商品（a 解析レポート・b 完全解析）。確かめられない時は null（購入の案内は私の記録で確かめ直す）
        owned: mineRid ? await ownedOf(ctx, mineRid) : null },
      // 紹介に載せている人のうち、ページを作って14日以内の人（今日の星縁の3枠目に使う。日付は渡さない）
      fresh: listed.filter((r) => ids.has(r.id) && Date.parse(r.created_at) > now() - 14 * 864e5).map((r) => r.id),
      pairSalesOpen: pairSalesOpen(), reportSalesOpen: rep.ready && reportSalesOpen(), today: tokyoDay(now()) } };
  }
  // 画面の操作（seien-core の関数名と引数）を、本人に置き換えて同じ関数で当て、本人の行に戻す。
  //   相手のいる操作は既存の操作（ハート・スター・取り消し・ブロック・通報）へ。許可のない関数は受け付けない
  async function apply(ctx, b) {
    if (!only(b, ['calls']) || !Array.isArray(b.calls) || !b.calls.length || b.calls.length > 4) return { status: 400, body: { error: 'invalid_request' } };
    const calls = b.calls.map((c) => ({ fn: String((c && c.fn) || ''), args: Array.isArray(c && c.args) ? c.args : null }));
    if (calls.some((c) => !c.args || c.args.length > 6)) return { status: 400, body: { error: 'invalid_request' } };
    const social = calls.filter((c) => SOCIAL_FNS[c.fn]);
    if (social.length) {
      if (calls.length !== 1) return { status: 400, body: { error: 'invalid_request' } };
      const c = calls[0], a = c.args;
      const mine = await profileOfUser(ctx.conn, ctx.userId);
      if (!mine) return { status: 409, body: { error: 'profile_required' } };
      if (a[0] !== mine.id) return { status: 403, body: { error: 'forbidden' } };
      // v6.2：名前の公開の許可は true の時だけ送る（未指定・旧画面は「出さない」）
      const opt = (o, k) => (o && typeof o === 'object' && o[k] === true ? { [k]: true } : {});
      const body = c.fn === 'withdrawReaction' ? { kind: a[1], to: a[2] }
        : c.fn === 'sendStar' ? Object.assign({ to: a[1] }, a[4] ? { reason: a[4] } : {}, opt(a[5], 'showName'), opt(a[5], 'mateName'))
        : c.fn === 'sendHeart' ? Object.assign({ to: a[1] }, opt(a[3], 'showName'))
        : c.fn === 'reportAbuse' ? { to: a[1], reason: a[2], note: a[3] || '' } : { to: a[1] };
      return HANDLERS[SOCIAL_FNS[c.fn]](ctx, body);
    }
    if (calls.some((c) => !SELF_FNS.has(c.fn) && !SELF1_FNS.has(c.fn))) return { status: 400, body: { error: 'not_supported' } };
    const row = await profileOfUser(ctx.conn, ctx.userId);
    if (!row) return { status: 409, body: { error: 'profile_required' } };
    const id = row.id;
    let st = miniState([row], {});
    const keepDiag = st.people[id].diagnosis, keepJagan = st.people[id].jagan;
    const mediaBefore = cleanMedia(st.people[id]);
    for (const c of calls) {
      const a = c.args;
      let r;
      if (SELF1_FNS.has(c.fn)) { if (a[0] !== id) return { status: 403, body: { error: 'forbidden' } }; r = C[c.fn](st, id, ...a.slice(1)); }
      else {
        if (a[0] !== id || a[1] !== id) return { status: 403, body: { error: 'forbidden' } };
        let rest2 = a.slice(2);
        if (c.fn === 'setProfile') rest2 = [rest2[0], PROF.options];
        if (c.fn === 'setOwnerFlags') { const f = rest2[0] && typeof rest2[0] === 'object' ? rest2[0] : {}; const g = {}; OWNER_FLAG_KEYS.forEach((k) => { if (k in f) g[k] = f[k]; }); rest2 = [g]; }
        r = C[c.fn](st, id, id, ...rest2);
      }
      if (!r || !r.ok) return { status: 400, body: { error: (r && r.error) || 'invalid' } };
      st = r.state;
    }
    const person = st.people[id];
    person.diagnosis = keepDiag;   // 診断の表示はサーバーの記録からだけ（save の showDiagnosis）
    if (keepJagan !== undefined) person.jagan = keepJagan; else delete person.jagan;   // 邪眼も同じ（save の showJagan）
    const body = keepPrivate(storedBody(person), row);
    if (Buffer.byteLength(JSON.stringify(body)) > MAX_STORED_BYTES) return { status: 413, body: { error: 'too_large' } };
    const xNew = (C.xHandleOf(person) || '').slice(1), xWas = xHandleOfRow(row);
    const xBad = (person.links || []).find((l) => l.kind === 'x' && !C.cleanX(l.handle).ok);
    if (xBad && calls.some((c) => c.fn === 'setProfile' && c.args[2] && 'links' in c.args[2])) return { status: 400, body: { error: 'x_url', why: C.cleanX(xBad.handle).error } };
    if (xNew && xClosed() && xNew.toLowerCase() !== xWas.toLowerCase()) return { status: 403, body: { error: 'x_closed' } };
    const patch = { name: person.name, body, x_url: xUrlOf(xNew) || null, updated_at: new Date(now()).toISOString(), published: person.published === true };
    patch.listed = patch.published && person.listed === true;
    // v6.1：プロフィールタグだけの保存では公開の版（X のプレビューの読み直し）を上げない
    if (patch.published && !calls.every((c) => c.fn === 'setProfileTags')) patch.public_version = (row.public_version | 0) + 1;
    await rest(ctx.conn, 'PATCH', `sc_profiles?id=eq.${id}`, patch, 'return=minimal');
    // 外した画像（プロフィール画像・表紙を外した時など）は Storage からも消す
    const gone = goneMedia(mediaBefore, body.media);
    if (gone.length) await mediaStore(ctx.conn, fetchImpl).remove(gone);
    // はじめて公開した時：公開 URL の短い ID を決める（2回目からは同じ ID）
    if (patch.published && !row.published) { const pid = await issueId(ctx.conn, id); if (pid) return { status: 200, body: { ok: true, pid } }; }
    return { status: 200, body: { ok: true } };
  }

  // v6.2 §1.1：公開ページの反応。人数は DB の関数（有効な相手を1人1回）で数え、名前は許可した反応だけ。
  //   非公開は数も名前も返さない。件数のみは名前を返さない。本人の受信欄・閲覧数とは別（閲覧数は返さない）
  async function reactionsPublic(conn, b) {
    if (!only(b, ['slug', 'kind', 'list']) || !C.REACT_KINDS.includes(b.kind)) return { status: 400, body: { error: 'invalid_request' } };
    const row = await profileBySlug(conn, String(b.slug || ''));
    if (!row || !row.published || (row.body && row.body.suspended === true)) return { status: 404, body: { error: 'not_found' } };
    const vis = C.reactVisOf(row.body || {})[b.kind];
    if (vis === 'private') return { status: 200, body: { ok: true, kind: b.kind, vis } };
    const out = await rest(conn, 'POST', 'rpc/sc_reaction_public', { p_target: row.id, p_kind: b.kind, p_names: vis === 'public' && b.list === true ? 50 : 0 });
    const r = Array.isArray(out) ? out[0] : out;
    if (!r || typeof r.count !== 'number') throw Object.assign(new Error('reaction_count'), { transient: true });
    return { status: 200, body: Object.assign({ ok: true, kind: b.kind, vis, count: r.count }, vis === 'public' && b.list === true ? { names: (r.names || []).map((n) => ({ name: String(n.name || ''), slug: String(n.slug || '') })) } : {}) };
  }

  const isAdmin = (userId) => String(env.STARCONNECT_ADMIN_USER_IDS || '').split(',').map((x) => x.trim()).filter((x) => UUID_RE.test(x)).includes(userId);   // 未設定なら誰も運営の画面を開けない
  const MOD = createModeration({ sel, rest, now, profileBySlug, profileById, profileOfUser, handleOf: xHandleOfRow, isAdmin });
  const HANDLERS = { 'x-appeal': MOD.appeal, 'mod-list': MOD.list, 'mod-act': MOD.act, me, save, state, apply, people, person, heart, star, withdraw, block, unblock, report,
    'pair-quote': pairQuote, 'pair-buy': pairBuy, 'pair-confirm': pairConfirm, 'pair-list': pairList, 'pair-view': pairView, 'pair-refuse': pairRefuse, 'media-put': mediaPut,
    'report-accept': reportAccept, 'report-quote': reportQuote, 'report-buy': reportBuy, 'report-confirm': reportConfirm, 'report-view': reportView };
  const STRIPE_OPS = new Set(['pair-buy', 'pair-confirm', 'report-buy', 'report-confirm']);

  const handler = async function handler(req, res, op) {
    if (!enabled()) return send(res, 404, { error: 'not_found' });
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(res, 405, { error: 'method_not_allowed' }); }
    if (!OPS.has(op)) return send(res, 404, { error: 'not_found' });
    if (crossSite(req)) return send(res, 403, { error: 'forbidden' });
    const needStripe = STRIPE_OPS.has(op);
    const guard = requireServerEnv(env, { host: requestHost(req), admin: true, user: true, stripe: needStripe });
    if (!guard.ok) return send(res, 503, { error: 'service_unavailable', incident_id: logEnvDenied('starconnect', guard, logger) });
    if (PUBLIC_OPS.has(op)) {
      const pg = requireServerEnv(env, { host: requestHost(req), admin: true, user: false, stripe: false });
      if (!pg.ok) return send(res, 503, { error: 'service_unavailable', incident_id: logEnvDenied('starconnect', pg, logger) });
      const pb = await readBody(req, MAX_BODY_BYTES);
      if (pb.tooLarge) return send(res, 413, { error: 'payload_too_large' });
      if (!pb.body) return send(res, 400, { error: 'invalid_request' });
      try {
        let out;
        if (op === 'page-report') {
          const tk = CP.bearerToken(req), u = tk ? await CP.authUser(fetchImpl, guard, tk).catch(() => null) : null;
          out = await MOD.report(pg, pb.body, { userId: u && UUID_RE.test(String(u.id || '')) ? u.id : '', ip: clientIp(req), secret: String((pg.adminHeaders() || {}).apikey || '') });
        } else out = await reactionsPublic(pg, pb.body);
        return send(res, out.status, out.body); } catch (err) {
        return send(res, 503, { error: 'temporarily_unavailable', incident_id: logError(logger, (err && err.code) || (op === 'page-report' ? 'page_report' : 'reaction_count')) });
      }
    }
    const token = CP.bearerToken(req);
    if (!token) return send(res, 401, { error: 'login_required' });
    const parsed = await readBody(req, op === 'media-put' ? MAX_MEDIA_BODY_BYTES : MAX_BODY_BYTES);
    if (parsed.tooLarge) return send(res, 413, { error: 'payload_too_large' });
    if (!parsed.body) return send(res, 400, { error: 'invalid_request' });
    try {
      const user = await CP.authUser(fetchImpl, guard, token);
      if (!user || !UUID_RE.test(String(user.id || ''))) return send(res, 401, { error: 'login_required' });
      const ctx = { conn: guard, userId: user.id, payOk: needStripe ? CP.paymentEnvOk(guard, env) : false };
      const out = await HANDLERS[op](ctx, parsed.body);
      return send(res, out.status, out.body);
    } catch (err) {
      const transient = !!(err && err.transient);
      return send(res, transient ? 503 : 500, { error: transient ? 'temporarily_unavailable' : 'server_error', incident_id: logError(logger, (err && err.code) || 'unexpected') });
    }
  };
  // Webhook から：支払いの確定（戻りの pair-confirm と同じ処理。何度呼ばれても同じ結果）
  handler.settleOrder = (conn, orderId, app) => (app === REPORT_APP ? reportSettle : settle)({ conn }, orderId);
  // 返金（全額）・異議申し立て：閲覧を止める（refunded・disputed）。異議で勝てば paid に戻す（同じ二人が既に買い直していれば戻さない）
  handler.reverseOrder = async (conn, orderId, kind, app) => {
    const to = kind === 'dispute_won' ? 'paid' : kind;
    const from = kind === 'dispute_won' ? 'disputed' : 'paid';
    try {
      await rest(conn, 'PATCH', `${app === REPORT_APP ? 'sc_report_orders' : 'sc_pair_orders'}?id=eq.${orderId}&status=eq.${from}`, { status: to, reversed_at: to === 'paid' ? null : new Date(now()).toISOString() }, 'return=minimal');
    } catch (e) { if (e.code === 'conflict') { logError(logger, 'pair_dispute_won_but_repurchased'); return 'ignored:starconnect_conflict'; } throw e; }
    return 'applied';
  };
  return handler;
}

// Stripe の Webhook（api/stripe-webhook.js）から：相性解析の注文（metadata.app が PAIR_APP）なら確定する。
//   それ以外のイベントは null（ほかの処理に任せる）。購入者が決済の後に戻らなくても、2部（購入者・相手）が届く。
const SC_APPS = new Set([PAIR_APP, REPORT_APP]);
export async function handlePairWebhook({ env, fetchImpl, conn, stripe, type, obj, logger = console, now = () => Date.now() }) {
  // 返金・異議申し立て：PaymentIntent から相性解析の Checkout Session を探す
  async function orderOfPaymentIntent(pi, livemode) {
    if (!CP.PAYMENT_INTENT_RE.test(pi || '')) return null;
    const list = await CP.stripeCall(() => stripe.checkout.sessions.list({ payment_intent: pi, limit: 1 }));
    const s = list && Array.isArray(list.data) ? list.data[0] : null;
    const meta = (s && s.metadata) || {};
    if (!s || !SC_APPS.has(meta.app)) return null;
    if (meta.env !== conn.appEnv || !UUID_RE.test(String(meta.order_id || '')) || s.livemode !== CP.livemodeOf(conn) || livemode !== CP.livemodeOf(conn)) return { mismatch: true };
    return { orderId: meta.order_id, app: meta.app };
  }
  if (type === 'charge.refunded') {
    const chargeId = CP.idOf(obj);
    if (!/^(ch|py)_[A-Za-z0-9_]{8,200}$/.test(chargeId || '')) return null;
    const charge = await CP.stripeCall(() => stripe.charges.retrieve(chargeId));
    const f = await orderOfPaymentIntent(CP.idOf(charge && charge.payment_intent), charge && charge.livemode);
    if (!f) return null;
    if (f.mismatch) return 'ignored:starconnect_metadata_mismatch';
    if (charge.refunded !== true) return 'ignored:partial_refund';
    return createHandler({ env, fetchImpl, stripeFactory: () => stripe, logger, now }).reverseOrder(conn, f.orderId, 'refunded', f.app);
  }
  if (type === 'charge.dispute.created' || type === 'charge.dispute.closed') {
    const disputeId = CP.idOf(obj);
    if (!/^du_[A-Za-z0-9_]{8,200}$/.test(disputeId || '')) return null;
    const dispute = await CP.stripeCall(() => stripe.disputes.retrieve(disputeId));
    let pi = CP.idOf(dispute && dispute.payment_intent);
    if (!pi && dispute && dispute.charge) { const ch = await CP.stripeCall(() => stripe.charges.retrieve(CP.idOf(dispute.charge))); pi = CP.idOf(ch && ch.payment_intent); }
    const f = await orderOfPaymentIntent(pi, dispute && dispute.livemode);
    if (!f) return null;
    if (f.mismatch) return 'ignored:starconnect_metadata_mismatch';
    const kind = type === 'charge.dispute.created' ? 'disputed'
      : (dispute.status === 'won' || dispute.status === 'warning_closed') ? 'dispute_won' : null;
    if (!kind) return 'ignored:dispute_status';
    return createHandler({ env, fetchImpl, stripeFactory: () => stripe, logger, now }).reverseOrder(conn, f.orderId, kind, f.app);
  }
  if (type !== 'checkout.session.completed' && type !== 'checkout.session.async_payment_succeeded') return null;
  const id = CP.idOf(obj);
  if (!CP.checkoutSessionIdOk(id, conn.stripeMode)) return null;
  const s = await CP.stripeCall(() => stripe.checkout.sessions.retrieve(id));
  const meta = (s && s.metadata) || {};
  if (!SC_APPS.has(meta.app)) return null;
  if (meta.env !== conn.appEnv || !UUID_RE.test(String(meta.order_id || '')) || s.livemode !== CP.livemodeOf(conn)) return 'ignored:starconnect_metadata_mismatch';
  const h = createHandler({ env, fetchImpl, stripeFactory: () => stripe, logger, now });
  const st = await h.settleOrder(conn, meta.order_id, meta.app);
  return st === 'paid' ? 'applied' : 'ignored:starconnect_' + st;
}

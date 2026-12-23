// lib/starconnect-moderation.mjs — ページの通報と、X のリンクの一時停止（docs/sql/starconnect_08）。
//   ・通報は登録していない人も送れる。通報した人の情報は、相手にも、返事にも出さない（返すのは受付番号だけ）。
//   ・止めるのは運営の担当者だけ。通報の数では自動で止めない。止めるのは「その人の、その X」だけで、別の X に変えた後のリンクは止めない。
//   ・止めた X は、公開ページ・一覧・紹介・仲間のどこにも値ごと出さない。確かめられない時も出さない。
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const C = createRequire(import.meta.url)('../js/seien-core.js');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const NOTE_MAX = 300, CONTACT_MAX = 200, PER_DAY = 5, TARGET_PER_DAY = 40, KEEP_DAYS = 30;
const DAY = 864e5;
const only = (b, keys) => !!b && typeof b === 'object' && Object.keys(b).every((k) => keys.includes(k));
const text = (v, n) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim().slice(0, n);
const bad = (error, status = 400) => ({ status, body: { error } });

export function clientIp(req) {
  const h = (req && req.headers) || {};
  return String(h['x-vercel-forwarded-for'] || h['x-real-ip'] || h['x-forwarded-for'] || '').split(',')[0].trim().slice(0, 64);
}
const mayHaveX = (r) => !!r && (!!r.x_url || /"kind":"x"|x\.com|twitter\.com/i.test(JSON.stringify(r.body || {})));
export async function withXHolds(sel, rows) {
  const ids = (rows || []).filter(mayHaveX).map((r) => r.id);
  if (!ids.length) return rows;
  let holds = null;
  try { holds = await sel(`sc_x_holds?profile_id=in.(${ids.map((x) => `"${x}"`).join(',')})&active=is.true&select=profile_id,handle`); } catch { holds = null; }
  rows.forEach((r) => { if (ids.includes(r.id)) r.xHeld = holds ? holds.filter((h) => h.profile_id === r.id).map((h) => h.handle) : ['*']; });
  return rows;
}

export function createModeration({ sel, rest, now, profileBySlug, profileById, profileOfUser, handleOf, isAdmin }) {
  const iso = (ms) => new Date(ms).toISOString();
  const receiptNo = () => 'R-' + [...crypto.randomBytes(8)].map((b) => '23456789ABCDEFGHJKMNPQRSTVWXYZ'[b % 30]).join('');
  const key = (secret, who) => crypto.createHmac('sha256', 'sc-report:' + secret).update(who).digest('hex').slice(0, 32);

  // 通報を受け付ける。同じ人からの同じ内容は、確認が終わるまで1件にまとめる
  async function report(conn, b, who) {
    if (!only(b, ['slug', 'reason', 'note', 'contact', 'x', 'website'])) return bad('invalid_request');
    if (b.website) return bad('invalid_request');   // 人には見えない欄。機械の入力だけが埋める
    if (!Object.prototype.hasOwnProperty.call(C.PAGE_REPORT_REASONS, String(b.reason || ''))) return bad('reason');
    if (String(b.note || '').length > NOTE_MAX || String(b.contact || '').length > CONTACT_MAX) return bad('too_long');
    const t = await profileBySlug(conn, String(b.slug || ''));
    if (!t || !t.published) return bad('not_found', 404);
    if (!who.userId && !who.ip) return bad('invalid_request');
    const mine = who.userId ? await profileOfUser(conn, who.userId) : null;
    if (mine && mine.id === t.id) return bad('self');
    // 通報した人が見ていた X（画面が古いこともある）。無ければ今の登録
    const seen = C.cleanX(b.x), handle = (seen.ok && seen.handle) || handleOf(t) || '';
    const rk = key(who.secret, who.userId ? 'u:' + who.userId : 'ip:' + who.ip), since = encodeURIComponent(iso(now() - DAY));
    const same = (await sel(conn, `sc_page_reports?reporter_key=eq.${rk}&target_profile=eq.${t.id}&reason=eq.${b.reason}&x_handle=eq.${handle.toLowerCase()}&status=in.("open","checking")&select=receipt&limit=1`))[0];
    if (same) return { status: 200, body: { ok: true, receipt: same.receipt, again: true } };
    if ((await sel(conn, `sc_page_reports?reporter_key=eq.${rk}&created_at=gt.${since}&select=id&limit=${PER_DAY}`)).length >= PER_DAY) return bad('rate_limited', 429);
    if ((await sel(conn, `sc_page_reports?target_profile=eq.${t.id}&created_at=gt.${since}&select=id&limit=${TARGET_PER_DAY}`)).length >= TARGET_PER_DAY) return bad('rate_limited', 429);
    const row = { receipt: receiptNo(), target_profile: t.id, target_name: String(t.name || '').slice(0, 24), x_handle: handle.toLowerCase(), profile_version: t.public_version | 0, reason: b.reason, note: text(b.note, NOTE_MAX),
      contact: text(b.contact, CONTACT_MAX), reporter_profile: mine ? mine.id : null, reporter_key: rk, status: 'open' };
    await rest(conn, 'POST', 'sc_page_reports', row, 'return=minimal');
    return { status: 200, body: { ok: true, receipt: row.receipt } };
  }

  // 止められた本人の異議申し立て（1件が確認中の間は、内容を書き足さず受付番号を返す）
  async function appeal(ctx, b) {
    if (!only(b, ['note'])) return bad('invalid_request');
    const mine = await profileOfUser(ctx.conn, ctx.userId), h = mine ? handleOf(mine).toLowerCase() : '';
    if (!mine || !h || !(mine.xHeld || []).includes(h)) return bad('not_held', 409);
    if (String(b.note || '').length > NOTE_MAX) return bad('too_long');
    const open = (await sel(ctx.conn, `sc_page_reports?target_profile=eq.${mine.id}&reason=eq.appeal&status=in.("open","checking")&select=receipt&limit=1`))[0];
    if (open) return { status: 200, body: { ok: true, receipt: open.receipt, again: true } };
    const receipt = receiptNo();
    await rest(ctx.conn, 'POST', 'sc_page_reports', { receipt, target_profile: mine.id, target_name: mine.name, x_handle: h, profile_version: mine.public_version | 0, reason: 'appeal', note: text(b.note, NOTE_MAX), contact: '', reporter_profile: mine.id, reporter_key: '', status: 'open' }, 'return=minimal');
    return { status: 200, body: { ok: true, receipt } };
  }

  // ---- 運営の画面 ----
  // 補足・連絡先・送り主の印は、終結から30日で消す。異議申し立てが続いている相手の分は残す
  async function purge(conn) {
    const old = await sel(conn, `sc_page_reports?closed_at=lt.${encodeURIComponent(iso(now() - KEEP_DAYS * DAY))}&purged_at=is.null&select=id,target_profile&limit=200`);
    if (!old.length) return 0;
    const live = new Set((await sel(conn, 'sc_page_reports?reason=eq.appeal&status=in.("open","checking")&select=target_profile&limit=500')).map((r) => r.target_profile));
    const ids = old.filter((r) => !live.has(r.target_profile)).map((r) => r.id);
    if (ids.length) await rest(conn, 'PATCH', `sc_page_reports?id=in.(${ids.map((x) => `"${x}"`).join(',')})`, { note: '', contact: '', reporter_key: '', reporter_profile: null, purged_at: iso(now()) }, 'return=minimal');
    return ids.length;
  }
  async function list(ctx, b) {
    if (!isAdmin(ctx.userId)) return bad('not_found', 404);
    if (!only(b, ['done'])) return bad('invalid_request');
    await purge(ctx.conn);
    const st = b.done === true ? '("acted","dismissed")' : '("open","checking")';
    const rows = await sel(ctx.conn, `sc_page_reports?status=in.${st}&select=id,receipt,target_profile,target_name,x_handle,reason,note,contact,status,memo,created_at,closed_at&order=created_at.${b.done === true ? 'desc' : 'asc'}&limit=100`);
    const cache = {}, dup = {};
    rows.forEach((r) => { if (r.x_handle) dup[r.x_handle] = dup[r.x_handle] || 0; });
    // 同じ X を載せているほかのページの数（大小文字の違いは同じとみなす）。運営の確認材料だけに使う
    for (const h of Object.keys(dup)) dup[h] = (await sel(ctx.conn, `sc_profiles?x_url=ilike.${encodeURIComponent('https://x.com/' + h.replace(/_/g, '\\_'))}&select=id&limit=20`)).length;
    const out = [];
    for (const r of rows) {
      const t = cache[r.target_profile] || (cache[r.target_profile] = await profileById(ctx.conn, r.target_profile)), cur = t ? handleOf(t) : '';
      out.push({ id: r.id, receipt: r.receipt, name: r.target_name, slug: t && t.published ? t.slug : '', reason: r.reason, reasonLabel: r.reason === 'appeal' ? '本人からの異議申し立て' : C.PAGE_REPORT_REASONS[r.reason] || r.reason, x: r.x_handle, xNow: cur, xChanged: !!r.x_handle && cur.toLowerCase() !== r.x_handle,
        held: !!(t && (t.xHeld || []).includes(r.x_handle)), sameX: dup[r.x_handle] || 0, note: r.note, contact: r.contact, status: r.status, memo: r.memo || '', at: r.created_at, closedAt: r.closed_at });
    }
    return { status: 200, body: { ok: true, reports: out } };
  }
  async function act(ctx, b) {
    if (!isAdmin(ctx.userId)) return bad('not_found', 404);
    if (!only(b, ['id', 'act', 'memo']) || !UUID_RE.test(String(b.id || '')) || !['checking', 'hold', 'release', 'remove', 'dismiss', 'memo'].includes(b.act)) return bad('invalid_request');
    const r = (await sel(ctx.conn, `sc_page_reports?id=eq.${b.id}&select=id,target_profile,x_handle,reason,status`))[0];
    if (!r) return bad('not_found', 404);
    const patch = {}, h = r.x_handle, where = `sc_x_holds?profile_id=eq.${r.target_profile}&handle=eq.${h}&active=is.true`;
    const close = (st) => { patch.status = st; patch.closed_at = iso(now()); };
    if (b.memo !== undefined) patch.memo = text(b.memo, 500);
    if (['hold', 'release', 'remove'].includes(b.act) && !h) return bad('no_x');
    if (b.act === 'checking') { patch.status = 'checking'; patch.closed_at = null; }
    if (b.act === 'hold' || b.act === 'remove') {
      try { await rest(ctx.conn, 'POST', 'sc_x_holds', { profile_id: r.target_profile, handle: h, report_id: r.id, active: true }, 'return=minimal'); } catch (e) { if (e.code !== 'conflict') throw e; }
      if (b.act === 'remove') {
        // 登録そのものを消す（まだ同じ X の時だけ）。保留は残し、同じ人が同じ X を載せ直しても出さない
        const t = await profileById(ctx.conn, r.target_profile);
        if (t && handleOf(t).toLowerCase() === h) await rest(ctx.conn, 'PATCH', `sc_profiles?id=eq.${t.id}`, { x_url: null, body: Object.assign({}, t.body, { links: ((t.body || {}).links || []).filter((l) => l && l.kind !== 'x') }) }, 'return=minimal');
      }
      close('acted');
    }
    if (b.act === 'release') { await rest(ctx.conn, 'PATCH', where, { active: false, released_at: iso(now()) }, 'return=minimal'); close(r.reason === 'appeal' ? 'acted' : 'dismissed'); }
    if (b.act === 'dismiss') close('dismissed');
    if (Object.keys(patch).length) await rest(ctx.conn, 'PATCH', `sc_page_reports?id=eq.${r.id}`, patch, 'return=minimal');
    await rest(ctx.conn, 'POST', 'sc_mod_log', { report_id: r.id, actor_user_id: ctx.userId, act: b.act }, 'return=minimal');
    return { status: 200, body: { ok: true } };
  }
  return { report, appeal, list, act, purge };
}

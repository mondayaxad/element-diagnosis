// tests/fixtures/fake_starconnect_db.js — /api/starconnect の試験用の、メモリ上の PostgREST と Auth の模型。
//   使う形だけを扱う：select（埋め込みは diagnosis_results・sc_pair_orders）、eq／in／is.null／is.true／is.false／gt、or=(…, and(…))、order、limit、
//   POST（一意制約は docs/sql/starconnect_01 と同じ）、PATCH、DELETE。実 PG での制約は tests/pg/starconnect_01.pg.test.js が確かめる。
'use strict';
const crypto = require('crypto');

const UNIQUE = {
  sc_profiles: [['owner_user_id'], ['slug']],
  sc_hearts: [['from_profile', 'to_profile', 'day']],
  sc_stars: [['from_profile', 'to_profile']],
  sc_blocks: [['by_profile', 'target_profile']],
  sc_pair_orders: [['pair_key', { status: 'paid' }], ['buyer_profile', 'subject_profile', { status: 'pending' }], ['stripe_checkout_session_id']],
  sc_pair_copies: [['order_id', 'viewer_profile']],
  sc_payment_events: [['event_id']],
  sc_report_consents: [['owner_profile']],
  sc_report_orders: [['buyer_profile', 'subject_profile', { status: 'paid' }], ['buyer_profile', 'subject_profile', { status: 'pending' }], ['stripe_checkout_session_id']],
  sc_page_reports: [['receipt']],
  sc_x_holds: [['profile_id', 'handle', { active: true }]],
  sc_mod_log: [],
  sc_public_ids: [['code'], ['profile_id']],
};
const DEFAULTS = {
  sc_profiles: () => ({ id: crypto.randomUUID(), body: {}, x_url: null, published: false, listed: false, pair_visibility: 'private', pair_consent_at: null, public_version: 0, card_image_path: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }),
  sc_pair_orders: () => ({ id: crypto.randomUUID(), created_at: new Date().toISOString(), paid_at: null, stripe_checkout_session_id: null, facts: {}, snapshot: null }),
  sc_report_orders: () => ({ id: crypto.randomUUID(), created_at: new Date().toISOString(), paid_at: null, stripe_checkout_session_id: null }),
  sc_page_reports: () => ({ id: crypto.randomUUID(), status: 'open', memo: '', created_at: new Date().toISOString(), closed_at: null, purged_at: null }),
  sc_x_holds: () => ({ id: crypto.randomUUID(), active: true, created_at: new Date().toISOString(), released_at: null }),
  sc_mod_log: () => ({ created_at: new Date().toISOString() }),
  sc_pair_copies: () => ({ refused_at: null, content: null, fixed_at: null, created_at: new Date().toISOString() }),
};

function splitTop(s) {
  const out = []; let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}
function unq(v) { return v.replace(/^"|"$/g, ''); }
function cond(col, expr) {
  const i = expr.indexOf('.');
  const op = expr.slice(0, i), val = decodeURIComponent(expr.slice(i + 1));
  if (op === 'eq') return (r) => String(r[col]) === val;
  if (op === 'gt') return (r) => String(r[col]) > val;
  if (op === 'lt') return (r) => String(r[col]) < val;
  if (op === 'ilike') return (r) => String(r[col] == null ? '' : r[col]).toLowerCase() === val.replace(/\\_/g, '_').toLowerCase();   // 使う形は「\_ だけの完全一致」
  if (op === 'is' && val === 'null') return (r) => r[col] === null || r[col] === undefined;
  if (op === 'is' && (val === 'true' || val === 'false')) return (r) => r[col] === (val === 'true');
  if (op === 'in') { const set = new Set(splitTop(val.slice(1, -1)).map(unq)); return (r) => set.has(String(r[col])); }
  throw new Error('unsupported op ' + op);
}
function logical(expr) {
  // expr: a.eq.x | and(a.in.(..),b.eq.y)
  if (expr.startsWith('and(')) { const parts = splitTop(expr.slice(4, -1)).map(logical); return (r) => parts.every((f) => f(r)); }
  if (expr.startsWith('or(')) { const parts = splitTop(expr.slice(3, -1)).map(logical); return (r) => parts.some((f) => f(r)); }
  const i = expr.indexOf('.');
  return cond(expr.slice(0, i), expr.slice(i + 1));
}

function createFakeDb() {
  const T = { auth_users: [], diagnosis_sessions: [], diagnosis_results: [], jagan_results: [], diagnosis_answers: [] };
  // 購入の状態（段階の判定が読む表。既定は空＝購入なし）
  ['record_entitlements', 'complete_orders', 'record_mentor_goals', 'complete_reports', 'complete_legacy_bindings', 'purchase_entitlements', 'legacy_access_blocks', 'account_report_registrations', 'report_deliveries'].forEach((t) => { T[t] = []; });
  Object.keys(UNIQUE).concat(['sc_withdrawn', 'sc_abuse_reports']).forEach((t) => { T[t] = []; });
  const tokens = {};
  const clone = (x) => JSON.parse(JSON.stringify(x));
  function violates(table, rows) {
    for (const u of UNIQUE[table] || []) {
      const cols = u.filter((c) => typeof c === 'string'), where = u.find((c) => typeof c === 'object');
      const seen = new Set();
      for (const r of rows) {
        if (where && Object.keys(where).some((k) => r[k] !== where[k])) continue;
        if (cols.some((c) => r[c] === null || r[c] === undefined)) continue;
        const k = cols.map((c) => r[c]).join('|');
        if (seen.has(k)) return true;
        seen.add(k);
      }
    }
    return false;
  }
  function parse(url) {
    const u = new URL(url);
    const table = u.pathname.replace(/^\/rest\/v1\//, '');
    const filters = []; let select = '*', order = null, limit = null;
    for (const [k, v] of u.searchParams) {
      if (k === 'select') select = v;
      else if (k === 'order') order = v;
      else if (k === 'limit') limit = Number(v);
      else if (k === 'or') filters.push(logical('or' + v));
      else if (k.includes('.')) { const [emb, col] = k.split('.'); const f = cond(col, v); filters.push((r) => { const e = T[emb] && T[emb].find((x) => x.id === r.order_id); return !!e && f(e); }); }
      else filters.push(cond(k, v));
    }
    return { table, filters, select, order, limit };
  }
  function embed(table, row, select) {
    const r = clone(row);
    if (table === 'diagnosis_sessions' && /diagnosis_results\(/.test(select)) r.diagnosis_results = T.diagnosis_results.filter((x) => x.session_id === row.id).map(clone);
    if (table === 'diagnosis_sessions' && /diagnosis_answers\(/.test(select)) r.diagnosis_answers = T.diagnosis_answers.filter((x) => x.session_id === row.id).map(clone);
    if (table === 'sc_pair_copies' && /sc_pair_orders(!inner)?\(/.test(select)) r.sc_pair_orders = clone(T.sc_pair_orders.find((x) => x.id === row.order_id) || null);
    return r;
  }
  const objects = new Map();
  const faults = { settle: 0 };
  const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => (body === undefined ? '' : JSON.stringify(body)) });
  async function fetchImpl(url, opts = {}) {
    const method = (opts.method || 'GET').toUpperCase();
    if (url.includes('/auth/v1/user')) {
      const a = (opts.headers && (opts.headers.Authorization || opts.headers.authorization)) || '';
      const uid = tokens[a.replace(/^Bearer /, '')];
      return uid ? res(200, { id: uid, email: null }) : res(401, {});
    }
    // Storage（sc-media）：置く・消す・署名・読む
    const sm = /\/storage\/v1\/object\/(sign\/|authenticated\/)?sc-media(?:\/(.+))?$/.exec(url);
    if (sm) {
      const key = sm[2] ? decodeURIComponent(sm[2]) : '';
      if (sm[1] === 'sign/') { const b = JSON.parse(opts.body); return res(200, b.paths.map((p) => (objects.has(p) ? { path: p, signedURL: `/object/sign/sc-media/${p}?token=t` } : { path: p, error: 'not found' }))); }
      if (sm[1] === 'authenticated/') { const o = objects.get(key); return o ? { ok: true, status: 200, arrayBuffer: async () => o.buffer.slice(o.byteOffset, o.byteOffset + o.length) } : res(404, {}); }
      if (method === 'POST') { if (objects.has(key)) return res(409, {}); objects.set(key, Buffer.from(opts.body)); return res(200, { Key: key }); }
      if (method === 'DELETE') { JSON.parse(opts.body).prefixes.forEach((k) => objects.delete(k)); return res(200, []); }
      return res(405, {});
    }
    // rpc/sc_reaction_public：docs/sql/starconnect_06 の関数と同じ数え方（公開中・停止なし・未成年でない・ブロックなしの送り手だけ。名前は許可した人だけ）
    if (/\/rest\/v1\/rpc\/sc_reaction_public$/.test(url)) {
      const a = JSON.parse(opts.body); const tg = a.p_target;
      if (!['heart', 'star', 'mate'].includes(a.p_kind)) return res(200, null);
      const blocked = (id) => T.sc_blocks.some((b) => (b.by_profile === tg && b.target_profile === id) || (b.by_profile === id && b.target_profile === tg));
      const okp = (id) => { const p = T.sc_profiles.find((x) => x.id === id); return p && p.published && id !== tg && (p.body || {}).suspended !== true && (p.body || {}).minor !== true && !blocked(id) ? p : null; };
      const m = new Map();
      if (a.p_kind === 'heart') T.sc_hearts.filter((h) => h.to_profile === tg).forEach((h) => m.set(h.from_profile, (m.get(h.from_profile) || false) || h.name_public === true));
      if (a.p_kind === 'star') T.sc_stars.filter((x) => x.to_profile === tg).forEach((x) => m.set(x.from_profile, x.name_public === true));
      if (a.p_kind === 'mate') T.sc_stars.filter((x) => x.from_profile === tg).forEach((x) => {
        const back = T.sc_stars.find((y) => y.from_profile === x.to_profile && y.to_profile === tg); if (!back) return;
        const o = T.sc_profiles.find((p) => p.id === x.to_profile) || {};
        m.set(x.to_profile, x.mate_public === true && back.mate_public === true && ((o.body || {}).reactVis || {}).mate === 'public');
      });
      const valid = [...m].map(([id, named]) => ({ p: okp(id), named })).filter((v) => v.p);
      const lim = Math.max(0, Math.min(a.p_names == null ? 50 : a.p_names, 200));
      return res(200, { count: valid.length, names: valid.filter((v) => v.named).slice(0, lim).map((v) => ({ name: v.p.name || (v.p.body || {}).name || '', slug: v.p.slug })) });
    }
    // rpc/sc_issue_public_id：docs/sql/starconnect_09 と同じ動き（公開中の人に1つだけ）
    if (/\/rest\/v1\/rpc\/sc_issue_public_id$/.test(url)) {
      if (faults.publicId > 0) { faults.publicId--; return res(500, { message: 'injected' }); }
      const id = JSON.parse(opts.body).p_profile, p = T.sc_profiles.find((x) => x.id === id && x.published); if (!p) return res(200, null);
      const have = T.sc_public_ids.find((x) => x.profile_id === id); if (have) return res(200, have.code);
      const abc = 'abcdefghjkmnpqrstuvwxyz23456789'; let code;
      do { code = Array.from(crypto.randomBytes(6), (b) => abc[b % 31]).join(''); } while (T.sc_public_ids.some((x) => x.code === code) || T.sc_profiles.some((x) => x.slug === code));
      T.sc_public_ids.push({ code, profile_id: id, created_at: new Date().toISOString() });
      return res(200, code);
    }
    // rpc/sc_pair_settle：docs/sql/starconnect_05 の関数と同じ動き（1つのトランザクション：途中で失敗すれば何も残らない）
    if (/\/rest\/v1\/rpc\/sc_pair_settle$/.test(url)) {
      if (faults.settle > 0) { faults.settle--; return res(500, { message: 'injected' }); }
      const a = JSON.parse(opts.body);
      const o = T.sc_pair_orders.find((x) => x.id === a.p_order);
      if (!o) return res(200, 'not_found');
      const next = { orders: T.sc_pair_orders.map(clone), copies: T.sc_pair_copies.map(clone), events: T.sc_payment_events.map(clone) };
      const no = next.orders.find((x) => x.id === o.id);
      if (no.status === 'pending') {
        if (!a.p_event) return res(200, 'pending');
        no.status = 'paid'; no.paid_at = a.p_paid_at;
        if (violates('sc_pair_orders', next.orders)) return res(200, 'duplicate');
      } else if (no.status !== 'paid') return res(200, no.status);
      if (a.p_event && !next.events.some((x) => x.event_id === a.p_event)) next.events.push({ event_id: a.p_event, order_id: o.id, processed_at: new Date().toISOString() });
      const snap = no.snapshot || {};
      for (const [viewer, perspective] of [[no.buyer_profile, 'buyer'], [no.subject_profile, 'subject']]) {
        if (next.copies.some((x) => x.order_id === o.id && x.viewer_profile === viewer)) continue;
        next.copies.push({ order_id: o.id, viewer_profile: viewer, perspective, refused_at: null, content: snap[perspective] || null, fixed_at: snap[perspective] ? new Date().toISOString() : null, created_at: new Date().toISOString() });
      }
      T.sc_pair_orders.splice(0, T.sc_pair_orders.length, ...next.orders);
      T.sc_pair_copies.splice(0, T.sc_pair_copies.length, ...next.copies);
      T.sc_payment_events.splice(0, T.sc_payment_events.length, ...next.events);
      return res(200, 'paid');
    }
    const q = parse(url);
    const rows = T[q.table];
    if (!rows) return res(404, {});
    const match = (r) => q.filters.every((f) => f(r));
    if (method === 'GET') {
      let out = rows.filter(match);
      if (q.order) {
        const [col, dir] = q.order.split('.');
        out = out.slice().sort((a, b) => (String(a[col] ?? '') < String(b[col] ?? '') ? -1 : String(a[col] ?? '') > String(b[col] ?? '') ? 1 : 0) * (dir === 'desc' ? -1 : 1));
      }
      if (q.limit) out = out.slice(0, q.limit);
      return res(200, out.map((r) => embed(q.table, r, q.select)));
    }
    if (method === 'POST') {
      const body = JSON.parse(opts.body);
      const add = (Array.isArray(body) ? body : [body]).map((b) => Object.assign((DEFAULTS[q.table] || (() => ({ created_at: new Date().toISOString() })))(), b));
      if (violates(q.table, rows.concat(add))) return res(409, { code: '23505' });
      rows.push(...add);
      return res(201, add.map(clone));
    }
    if (method === 'PATCH') {
      const patch = JSON.parse(opts.body);
      const hit = rows.filter(match);
      const next = rows.map((r) => (hit.includes(r) ? Object.assign({}, r, patch) : r));
      if (violates(q.table, next)) return res(409, { code: '23505' });
      hit.forEach((r) => Object.assign(r, patch));
      return res(200, hit.map(clone));
    }
    if (method === 'DELETE') {
      const keep = rows.filter((r) => !match(r));
      rows.length = 0; rows.push(...keep);
      return res(204, undefined);
    }
    return res(405, {});
  }
  // 試験の準備：会員（token → user_id）と ETI-2.0 の診断記録
  function addUser(token) { const id = crypto.randomUUID(); tokens[token] = id; T.auth_users.push({ id }); return id; }
  function addRecord(userId, scores, extra = {}) {
    const id = crypto.randomUUID();
    T.diagnosis_sessions.push({ id, user_id: userId, diagnosis_version: 'ETI-2.0', completed_at: extra.completed_at || new Date().toISOString(), created_at: new Date().toISOString() });
    T.diagnosis_results.push({ session_id: id, diagnosis_version: 'ETI-2.0', scoring_version: 'ETI-SCORE-2.0.0', v2_scores: scores,
      v2_rankings: { element: [{ name: extra.element || '水' }], weapon: [{ name: extra.weapon || '法器' }], nation: [{ name: extra.nation || '璃月' }] },
      mirror_snapshot: [{ name: '閑雲', match: 77 }, { name: 'リオセスリ', match: 76 }, { name: '夜蘭', match: 75 }], mirror_model_version: extra.mirrorVersion || 'ETI-MIRROR-2.1.0' });
    if (extra.code) T.diagnosis_answers.push({ session_id: id, encoded_answers: extra.code });
    return id;
  }
  // 邪眼診断の記録（見出しだけ。本物の jagan_results の headline と同じ形）
  function addJagan(userId, h = {}, created_at) {
    const id = crypto.randomUUID();
    T.jagan_results.push({ result_id: id, user_id: userId, dti_code: h.code || 'ANAX', created_at: created_at || new Date().toISOString(),
      headline: { element: h.element || '氷', type: h.type || '迷走', code: h.code || 'ANAX', name: h.name || '迷走者', character: null, matchPercent: null } });
    return id;
  }
  return { T, fetchImpl, addUser, addRecord, addJagan, objects, faults };
}

module.exports = { createFakeDb };

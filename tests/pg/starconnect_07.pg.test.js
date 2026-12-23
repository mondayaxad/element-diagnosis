// 【実PGの試験】starconnect_07（この人の解析レポート）：二度適用できる・1人の相手に支払い済みは1件・会員の権限では触れない
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const pg = require('./pg_env');
const { createPreviewLikeDb, dropDb } = require('./db_setup');
const SKIP = pg.enabled() ? false : 'E2E_PG=1 が無いため skip（実PGの試験）';
const F = (n) => path.join(__dirname, '..', '..', 'docs', 'sql', `starconnect_${n}_DRAFT_PREVIEW_ONLY.sql`);
test('starconnect_07：二度適用・一意・権限', { skip: SKIP }, () => {
  const db = createPreviewLikeDb();
  try {
    ['01', '02', '03', '07', '07'].forEach((n) => pg.sqlFile(db, F(n)));
    const q = (s) => pg.sql(db, s).split('\n').filter(Boolean);
    const u = q('insert into auth.users (id) select gen_random_uuid() from generate_series(1, 2) returning id').slice(0, 2);
    const p = u.map((id, i) => q(`insert into public.sc_profiles (owner_user_id, slug, name, published, body) values ('${id}', 'p-${i}x', 'n${i}', true, '{}') returning id`)[0]);
    const ins = (a, b, st) => q(`insert into public.sc_report_orders (buyer_profile, subject_profile, status, amount_jpy, env, rule_version, terms_version, content) values ('${a}', '${b}', '${st}', 1000, 'test', 'r', 't', '{}') returning id`)[0];
    ins(p[0], p[1], 'paid'); ins(p[0], p[1], 'pending'); ins(p[1], p[0], 'paid');
    assert.throws(() => ins(p[0], p[1], 'paid')); assert.throws(() => ins(p[0], p[1], 'pending')); assert.throws(() => ins(p[0], p[0], 'paid'));
    ins(p[0], p[1], 'refunded');
    assert.equal(q(`select count(*) from information_schema.role_table_grants where table_schema='public' and table_name in ('sc_report_consents','sc_report_orders') and grantee in ('anon','authenticated','PUBLIC')`)[0], '0');
    assert.equal(q(`select count(*) from pg_class where relname in ('sc_report_consents','sc_report_orders') and relrowsecurity`)[0], '2');
  } finally { dropDb(db); }
});

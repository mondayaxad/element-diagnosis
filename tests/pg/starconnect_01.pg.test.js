// 【実PGの試験】starconnect_01（星縁スターコネクトの sc_* 表）：Preview 相当の DB に二度適用しても、
//   既存の表（件数・全行・列・制約・ポリシー・権限）が変わらないこと。sc_* は全表 RLS 有効・anon／authenticated の権限なし。
//   相性解析の注文は同じ二人（向きを問わない）で支払い済み1件まで・金額は 1,000 円だけ・公開範囲は同意が無ければ private だけ。
//   実行: E2E_PG=1 node --test tests/pg/starconnect_01.pg.test.js（docs/TESTING_PG.md）
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const pg = require('./pg_env');
const { createPreviewLikeDb, dropDb } = require('./db_setup');
const SKIP = pg.enabled() ? false : 'E2E_PG=1 が無いため skip（実PGの試験）';
const APPLY = path.join(__dirname, '..', '..', 'docs', 'sql', 'starconnect_01_DRAFT_PREVIEW_ONLY.sql');
const lines = (db, q) => pg.sql(db, q).split('\n').filter(Boolean);

// 既存の表の指紋（sc_* 以外）：表ごとの件数と全行の md5、列・制約・ポリシー・権限
function fingerprint(db) {
  const tables = lines(db, "select table_schema || '.' || table_name from information_schema.tables where table_schema in ('public','auth') and table_type = 'BASE TABLE' and table_name not like 'sc\\_%' order by 1");
  const rows = tables.map((t) => t + '=' + lines(db, `select count(*) || ':' || coalesce(md5(string_agg(x::text, ',' order by x::text)), '') from ${t} x`)[0]);
  const schema = lines(db, `select md5(string_agg(s, ',' order by s)) from (
      select table_schema||'.'||table_name||'.'||column_name||':'||data_type||':'||is_nullable||':'||coalesce(column_default,'') s from information_schema.columns where table_schema in ('public','auth') and table_name not like 'sc\\_%'
      union all select conrelid::regclass::text||':'||conname||':'||pg_get_constraintdef(oid) from pg_constraint where connamespace in ('public'::regnamespace) and conrelid::regclass::text not like 'sc\\_%'
      union all select tablename||':'||policyname||':'||coalesce(qual,'')||':'||coalesce(with_check,'') from pg_policies where schemaname = 'public' and tablename not like 'sc\\_%'
      union all select table_name||':'||grantee||':'||privilege_type from information_schema.role_table_grants where table_schema = 'public' and table_name not like 'sc\\_%'
      union all select p.proname||':'||md5(pg_get_functiondef(p.oid)) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
    ) q`);
  return { rows, schema };
}

test('starconnect_01：二度適用しても既存の表は変わらず、sc_* は RLS 有効・anon／authenticated の権限なし', { skip: SKIP }, () => {
  const db = createPreviewLikeDb();
  try {
    const before = fingerprint(db);
    pg.sqlFile(db, APPLY);
    pg.sqlFile(db, APPLY);
    const after = fingerprint(db);
    assert.deepEqual(after.rows, before.rows);
    assert.deepEqual(after.schema, before.schema);
    const sc = lines(db, "select relname || ':' || relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'sc\\_%' order by 1");
    assert.equal(sc.length, 9);
    sc.forEach((x) => assert.match(x, /:(t|true)$/, x));
    const grants = lines(db, "select count(*) from information_schema.role_table_grants where table_schema = 'public' and table_name like 'sc\\_%' and grantee in ('anon','authenticated')")[0];
    assert.equal(grants, '0');
    // サーバー（service_role）は読み書きできる（Supabase の既定の付与に頼らない）。削除は取り消し・ブロック解除の3表だけ
    const sr = lines(db, "select table_name || ':' || string_agg(privilege_type, ',' order by privilege_type) from information_schema.role_table_grants where table_schema = 'public' and table_name like 'sc\\_%' and grantee = 'service_role' and privilege_type in ('SELECT','INSERT','UPDATE','DELETE') group by table_name order by 1");
    assert.equal(sr.length, 9);
    sr.forEach((x) => assert.match(x, /^(sc_hearts|sc_stars|sc_blocks):DELETE,INSERT,SELECT,UPDATE$|^sc_[a-z_]+:INSERT,SELECT,UPDATE$/, x));
  } finally { dropDb(db); }
});

test('sc_pair_orders：同じ二人の支払い済みは向きを問わず1件まで、金額は 1,000 円だけ。公開範囲は同意が無ければ private だけ', { skip: SKIP }, () => {
  const db = createPreviewLikeDb();
  try {
    pg.sqlFile(db, APPLY);
    const ids = lines(db, `insert into auth.users (id) values (gen_random_uuid()), (gen_random_uuid()) returning id`);
    const [pa, pb] = lines(db, `insert into public.sc_profiles (owner_user_id, slug, name) values ('${ids[0]}', 'aaa-1', 'A'), ('${ids[1]}', 'bbb-2', 'B') returning id`);
    const key = [pa, pb].sort().join(':');
    const ins = (buyer, subject, status, amount) => pg.sql(db, `insert into public.sc_pair_orders (buyer_profile, subject_profile, pair_key, status, amount_jpy, calc_version, env)
      values ('${buyer}', '${subject}', '${key}', '${status}', ${amount}, 'SEIEN-PAIR-0.2.0', 'test')`);
    ins(pa, pb, 'paid', 1000);
    assert.throws(() => ins(pb, pa, 'paid', 1000), /duplicate key/);
    assert.throws(() => ins(pb, pa, 'pending', 500), /violates check constraint/);
    ins(pb, pa, 'pending', 1000);
    assert.throws(() => ins(pb, pa, 'pending', 1000), /duplicate key/);
    assert.throws(() => pg.sql(db, `update public.sc_profiles set pair_visibility = 'members' where id = '${pa}'`), /violates check constraint/);
    pg.sql(db, `update public.sc_profiles set pair_visibility = 'members', pair_consent_at = now() where id = '${pa}'`);
    assert.throws(() => pg.sql(db, `update public.sc_profiles set x_url = 'https://evil.example/x' where id = '${pa}'`), /violates check constraint/);
    pg.sql(db, `update public.sc_profiles set x_url = 'https://x.com/someone_1' where id = '${pa}'`);
  } finally { dropDb(db); }
});

test('starconnect_02：二度適用しても既存の表は変わらない。返金（refunded）・異議（disputed）の注文は支払い済みの1件から外れ、同じ二人をもう一度買える', { skip: SKIP }, () => {
  const APPLY2 = path.join(__dirname, '..', '..', 'docs', 'sql', 'starconnect_02_DRAFT_PREVIEW_ONLY.sql');
  const db = createPreviewLikeDb();
  try {
    pg.sqlFile(db, APPLY);
    const ids = lines(db, `insert into auth.users (id) values (gen_random_uuid()), (gen_random_uuid()) returning id`);
    const [pa, pb] = lines(db, `insert into public.sc_profiles (owner_user_id, slug, name) values ('${ids[0]}', 'aaa-1', 'A'), ('${ids[1]}', 'bbb-2', 'B') returning id`);
    const key = [pa, pb].sort().join(':');
    const ins = (status) => lines(db, `insert into public.sc_pair_orders (buyer_profile, subject_profile, pair_key, status, amount_jpy, calc_version, env)
      values ('${pa}', '${pb}', '${key}', '${status}', 1000, 'SEIEN-PAIR-0.2.0', 'test') returning id`)[0];
    const o1 = ins('paid');
    assert.throws(() => pg.sql(db, `update public.sc_pair_orders set status = 'refunded' where id = '${o1}'`), /violates check constraint/);
    const before = fingerprint(db);
    pg.sqlFile(db, APPLY2);
    pg.sqlFile(db, APPLY2);
    const after = fingerprint(db);
    assert.deepEqual(after.rows, before.rows);
    assert.deepEqual(after.schema, before.schema);
    pg.sql(db, `update public.sc_pair_orders set status = 'refunded', reversed_at = now() where id = '${o1}'`);
    ins('paid');
    assert.throws(() => ins('paid'), /duplicate key/);
    assert.throws(() => ins('refund'), /violates check constraint/);
  } finally { dropDb(db); }
});

test('starconnect_05：二度適用しても既存の表・関数は変わらない。sc_pair_settle は1つのトランザクションで paid 化と両視点を作り、不足分だけ補い、拒否・返金を戻さない', { skip: SKIP }, () => {
  const APPLY2 = path.join(__dirname, '..', '..', 'docs', 'sql', 'starconnect_02_DRAFT_PREVIEW_ONLY.sql');
  const APPLY3 = path.join(__dirname, '..', '..', 'docs', 'sql', 'starconnect_03_DRAFT_PREVIEW_ONLY.sql');
  const APPLY5 = path.join(__dirname, '..', '..', 'docs', 'sql', 'starconnect_05_DRAFT_PREVIEW_ONLY.sql');
  const db = createPreviewLikeDb();
  try {
    pg.sqlFile(db, APPLY); pg.sqlFile(db, APPLY2); pg.sqlFile(db, APPLY3);
    const ids = lines(db, `insert into auth.users (id) values (gen_random_uuid()), (gen_random_uuid()), (gen_random_uuid()) returning id`);
    const [pa, pb, pc] = lines(db, `insert into public.sc_profiles (owner_user_id, slug, name) values ('${ids[0]}', 'aaa-1', 'A'), ('${ids[1]}', 'bbb-2', 'B'), ('${ids[2]}', 'ccc-3', 'C') returning id`);
    const key = (x, y) => [x, y].sort().join(':');
    const ins = (buyer, subject, status) => lines(db, `insert into public.sc_pair_orders (buyer_profile, subject_profile, pair_key, status, amount_jpy, calc_version, env)
      values ('${buyer}', '${subject}', '${key(buyer, subject)}', '${status}', 1000, 'SEIEN-PAIR-0.2.0', 'test') returning id`)[0];
    const old = ins(pa, pc, 'paid');
    pg.sql(db, `insert into public.sc_pair_copies (order_id, viewer_profile, perspective) values ('${old}', '${pa}', 'buyer')`);
    const fns = () => lines(db, `select p.proname||':'||md5(pg_get_functiondef(p.oid)) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.proname <> 'sc_pair_settle' order by 1`);
    const before = fingerprint(db), fn0 = fns();
    const cols0 = lines(db, `select table_name||'.'||column_name from information_schema.columns where table_schema = 'public' and table_name like 'sc\\_%' order by 1`);
    pg.sqlFile(db, APPLY5);
    pg.sqlFile(db, APPLY5);
    assert.deepEqual(fingerprint(db).rows, before.rows);
    assert.deepEqual(fns(), fn0);
    const cols1 = lines(db, `select table_name||'.'||column_name from information_schema.columns where table_schema = 'public' and table_name like 'sc\\_%' order by 1`);
    assert.deepEqual(cols1.filter((c) => !cols0.includes(c)).sort(), ['sc_pair_copies.content', 'sc_pair_copies.fixed_at', 'sc_pair_orders.snapshot']);
    assert.ok(cols0.every((c) => cols1.includes(c)), '既存の列は残る');
    // anon・authenticated は呼べない
    assert.equal(lines(db, `select has_function_privilege('authenticated', 'public.sc_pair_settle(uuid, text, timestamptz)', 'execute')::text`)[0], 'false');
    assert.equal(lines(db, `select has_function_privilege('anon', 'public.sc_pair_settle(uuid, text, timestamptz)', 'execute')::text`)[0], 'false');
    assert.equal(lines(db, `select has_function_privilege('service_role', 'public.sc_pair_settle(uuid, text, timestamptz)', 'execute')::text`)[0], 'true');
    const settle = (o, ev) => lines(db, `select public.sc_pair_settle('${o}', ${ev ? `'${ev}'` : 'null'}, now())`)[0];
    const copies = (o) => lines(db, `select perspective||':'||(refused_at is not null)||':'||coalesce(content->>'k','') from public.sc_pair_copies where order_id = '${o}' order by 1`);
    // 新しい注文：照合ID が無ければ pending のまま。あれば paid と両視点（固定した本文つき）
    const o1 = ins(pa, pb, 'pending');
    pg.sql(db, `update public.sc_pair_orders set snapshot = '{"buyer":{"k":"b1"},"subject":{"k":"s1"}}' where id = '${o1}'`);
    assert.equal(settle(o1, null), 'pending');
    assert.deepEqual(copies(o1), []);
    assert.equal(settle(o1, 'confirm:cs_test_1'), 'paid');
    assert.equal(settle(o1, 'confirm:cs_test_1'), 'paid');
    assert.deepEqual(copies(o1), ['buyer:false:b1', 'subject:false:s1']);
    assert.equal(lines(db, `select count(*) from public.sc_payment_events where order_id = '${o1}'`)[0], '1');
    // 以前の処理で片方だけ残った paid：不足分だけ補う
    assert.equal(settle(old, null), 'paid');
    assert.deepEqual(copies(old), ['buyer:false:', 'subject:false:']);
    // 受取拒否は上書きしない
    pg.sql(db, `update public.sc_pair_copies set refused_at = now() where order_id = '${o1}' and perspective = 'subject'`);
    pg.sql(db, `update public.sc_pair_copies set content = null where order_id = '${o1}' and perspective = 'buyer'`);
    pg.sql(db, `delete from public.sc_pair_copies where order_id = '${o1}' and perspective = 'buyer'`);
    assert.equal(settle(o1, null), 'paid');
    assert.deepEqual(copies(o1), ['buyer:false:b1', 'subject:true:s1']);
    // 返金済みは戻さない。同じ二人の支払い済みがあれば duplicate（注文は pending のまま）
    pg.sql(db, `update public.sc_pair_orders set status = 'refunded' where id = '${old}'`);
    assert.equal(settle(old, 'confirm:cs_test_x'), 'refunded');
    const dup = ins(pb, pa, 'pending');
    assert.equal(settle(dup, 'confirm:cs_test_2'), 'duplicate');
    assert.equal(lines(db, `select status from public.sc_pair_orders where id = '${dup}'`)[0], 'pending');
    assert.deepEqual(copies(dup), []);
    assert.equal(settle('00000000-0000-0000-0000-000000000000', 'x'), 'not_found');
  } finally { dropDb(db); }
});

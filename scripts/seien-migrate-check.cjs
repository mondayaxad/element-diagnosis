// 本番相当のスキーマ（main の tests/pg/db_setup.js と同じ段階）を PGlite（PG17）に作り、
// 架空データを入れて、星縁の SQL を2回適用する。前後で既存テーブルの全行（記録ID・購入権の対応と状態）を照合する。
// 接続先はメモリ上の DB だけ。実環境には接続しない。
// 使い方: npm i --no-save @electric-sql/pglite@0.3 のあと node scripts/seien-migrate-check.cjs（結果は標準出力の JSON）
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { PGlite } = require('@electric-sql/pglite');
const { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto');
const { uuid_ossp } = require('@electric-sql/pglite/contrib/uuid_ossp');

const ROOT = process.argv[2] || path.resolve(__dirname, '..');
const SQL = path.join(ROOT, 'docs', 'sql');
const BASE = path.join(SQL, 'baseline_archive_20261006');
const PROD = path.join(SQL, 'production');
const SWAP = [['30665072821e4cafb1fe85fc56f4dc96', '97e7de0aa4e87b92d44f8424422c792c'], ['a5bc637c700f585024be751b912db9b6', '8b7054e5f23e3f805953e3cf55c8a85a']];
const swap = (t) => SWAP.reduce((s, [a, b]) => s.split(a).join(b), t);
const read = (f) => fs.readFileSync(f, 'utf8').replace(/^\\.*$/gm, ''); // psql のメタコマンドは除く

const ROLES = `do $$ declare r text; begin
  foreach r in array array['anon','authenticated','service_role','supabase_auth_admin'] loop
    begin
      if r = 'service_role' then execute 'create role service_role nologin bypassrls'; else execute format('create role %I nologin', r); end if;
    exception when duplicate_object or unique_violation then null; end;
  end loop; end $$;`;
const PRIVS = `
  alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, service_role;
  alter default privileges for role postgres in schema public grant truncate, references, trigger, maintain on tables to anon, authenticated, service_role;
  alter default privileges for role postgres in schema public revoke execute on functions from public;
  alter default privileges for role postgres in schema public revoke all on sequences from public;`;

async function buildProdLike() {
  const db = new PGlite({ extensions: { pgcrypto, uuid_ossp } });
  await db.exec(ROLES);
  await db.exec(read(path.join(BASE, 'restore_tools', '00_supabase_stub.sql')));
  await db.exec(`create table auth.identities(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, provider text);
    grant select on auth.identities to supabase_auth_admin;
    create schema storage;
    create table storage.buckets(id text primary key, name text);
    create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text);`);
  for (const f of fs.readdirSync(BASE).filter((x) => /^000[1-7].*\.sql$/.test(x)).sort()) await db.exec(read(path.join(BASE, f)));
  await db.exec(PRIVS);
  await db.exec(read(path.join(PROD, 'local_check', 'synthetic_data.sql')));
  await db.exec("insert into auth.identities(user_id, provider) select id, 'email' from auth.users;");
  for (const st of ['01_registration_compat', '02_orders_reports_links', '03_reissue_and_constraints']) await db.exec(swap(read(path.join(PROD, `prod_${st}.sql`))));
  await db.exec(read(path.join(SQL, '20261029120000_complete_17_legacy_link_binding.sql')));
  for (const st of ['04a_onboarding_required_state', '04b_onboarding_enforcement', '06_jagan', '07_type_report']) await db.exec(swap(read(path.join(PROD, `prod_${st}.sql`))));
  return db;
}

async function tables(db, like) {
  const r = await db.query(`select table_schema||'.'||table_name t from information_schema.tables where table_type='BASE TABLE' and table_schema in ('public','auth') and table_name ${like} order by 1`);
  return r.rows.map((x) => x.t);
}
async function snapshot(db, list) {
  const out = {};
  for (const t of list) {
    const rows = (await db.query(`select * from ${t}`)).rows.map((r) => JSON.stringify(r)).sort();
    out[t] = { n: rows.length, h: crypto.createHash('sha256').update(rows.join('\n')).digest('hex').slice(0, 16) };
  }
  return out;
}
// 記録ID と購入権の対応・状態（件数だけでなく中身で照合）
async function schemaPrint(db) {
  const q = async (x) => JSON.stringify((await db.query(x)).rows);
  const cols = await q(`select table_schema, table_name, column_name, data_type, is_nullable, column_default from information_schema.columns where table_schema in ('public','auth') and table_name not like 'seien%' order by 1,2,3`);
  const cons = await q(`select conrelid::regclass::text t, conname, pg_get_constraintdef(oid) d from pg_constraint where connamespace in ('public'::regnamespace,'auth'::regnamespace) and conrelid::regclass::text not like '%seien%' order by 1,2`);
  const pol = await q(`select tablename, policyname, cmd, roles::text, qual, with_check from pg_policies where schemaname='public' and tablename not like 'seien%' order by 1,2`);
  const grants = await q(`select table_name, grantee, privilege_type from information_schema.role_table_grants where table_schema='public' and table_name not like 'seien%' order by 1,2,3`);
  const fns = await q(`select p.proname, pg_get_function_identity_arguments(p.oid) a, md5(pg_get_functiondef(p.oid)) h from pg_proc p where p.pronamespace='public'::regnamespace and p.proname not like 'seien%' and p.prokind='f' order by 1,2`);
  return crypto.createHash('sha256').update(cols + cons + pol + grants + fns).digest('hex').slice(0, 16);
}
async function links(db) {
  const q = async (s) => (await db.query(s)).rows;
  return {
    sessions: await q(`select id, user_id, diagnosis_version, scoring_version from public.diagnosis_sessions order by id`),
    results: await q(`select session_id from public.diagnosis_results order by session_id`),
    entitlements: await q(`select * from public.purchase_entitlements order by 1`),
    orders: await q(`select id, status from public.complete_orders order by id`).catch(() => []),
  };
}

(async () => {
  const db = await buildProdLike();
  const legacy = await tables(db, "not like 'seien%'");
  const before = await snapshot(db, legacy);
  const linkBefore = await links(db);
  const schemaBefore = await schemaPrint(db);
  const counts = Object.fromEntries(Object.entries(before).map(([k, v]) => [k, v.n]));
  const files = ['seien_01_interactions_DRAFT_PREVIEW_ONLY.sql', 'seien_02_shared_reports_DRAFT_PREVIEW_ONLY.sql'];
  const report = { legacyTables: legacy.length, nonEmpty: Object.entries(counts).filter(([, n]) => n > 0) };
  for (let pass = 1; pass <= 2; pass++) {
    for (const f of files) await db.exec(read(path.join(SQL, f)));
    const after = await snapshot(db, legacy);
    const diff = legacy.filter((t) => after[t].h !== before[t].h || after[t].n !== before[t].n);
    report['pass' + pass] = { changedLegacyTables: diff };
    if (JSON.stringify(await links(db)) !== JSON.stringify(linkBefore)) report['pass' + pass].linksChanged = true;
    report['pass' + pass].legacySchemaSame = (await schemaPrint(db)) === schemaBefore;
  }
  const seien = await tables(db, "like 'seien%'");
  const sec = (await db.query(`select c.relname, c.relrowsecurity rls,
      has_table_privilege('anon', c.oid, 'SELECT') anon_read, has_table_privilege('authenticated', c.oid, 'SELECT') auth_read,
      has_table_privilege('authenticated', c.oid, 'INSERT') auth_write
    from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relname like 'seien%' order by 1`)).rows;
  report.seienTables = seien.length;
  report.seienBad = sec.filter((r) => !r.rls || r.anon_read || r.auth_write);
  report.bothEventTables = ['seien_payment_events', 'seien_shared_payment_events'].every((t) => sec.some((r) => r.relname === t));
  // 二つの通知テーブルの列が別物であること（以前は名前が衝突して 02 側が作られなかった）
  const cols = async (t) => (await db.query(`select column_name from information_schema.columns where table_name='${t}' order by ordinal_position`)).rows.map((r) => r.column_name).join(',');
  report.eventCols = { s01: await cols('seien_payment_events'), s02: await cols('seien_shared_payment_events') };
  // バックアップと復元：データディレクトリを書き出し、新しい DB に読み込んで同じか
  const dump = await db.dumpDataDir('none');
  const db2 = new PGlite({ loadDataDir: dump, extensions: { pgcrypto, uuid_ossp } });
  const restored = await snapshot(db2, legacy.concat(seien));
  const now = await snapshot(db, legacy.concat(seien));
  report.restoreSame = JSON.stringify(restored) === JSON.stringify(now);
  // 切り戻しの確認：DROP せず、星縁の行を残したまま旧コードが使う表が元のまま読めること
  await db.exec(`update public.seien_flags set enabled = false where key in ('checkout_enabled','connections','shared_basic')`).catch((e) => { report.flagNote = e.message; });
  const afterRollback = await snapshot(db, legacy);
  report.rollbackLegacySame = legacy.every((t) => afterRollback[t].h === before[t].h);
  report.counts = counts;
  console.log(JSON.stringify(report, null, 1));
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });

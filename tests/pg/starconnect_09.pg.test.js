// 【実PGの試験】starconnect_09（短い公開 ID）：二度適用・移行・同時発行・衝突・削除後に再配布しない・権限
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const pg = require('./pg_env');
const { createPreviewLikeDb, dropDb } = require('./db_setup');
const SKIP = pg.enabled() ? false : 'E2E_PG=1 が無いため skip（実PGの試験）';
const F = (n) => path.join(__dirname, '..', '..', 'docs', 'sql', `starconnect_${n}_DRAFT_PREVIEW_ONLY.sql`);
test('starconnect_09：移行・一意・固定・再配布なし・権限', { skip: SKIP }, async () => {
  const db = createPreviewLikeDb();
  try {
    ['01', '02', '03'].forEach((n) => pg.sqlFile(db, F(n)));
    const q = (s) => pg.sql(db, s).split('\n').filter(Boolean);
    const add = (slug, pub) => { const u = q('insert into auth.users (id) values (gen_random_uuid()) returning id')[0]; return q(`insert into public.sc_profiles (owner_user_id, slug, name, published, body) values ('${u}', '${slug}', 'n', ${pub}, '{}') returning id`)[0]; };
    const a = add('sc-aaaaaaaaaa', true), b = add('sc-bbbbbbbbbb', false), c = add('k7m4pa', true);
    const before = q('select md5(string_agg(p::text, \',\' order by id)) from public.sc_profiles p')[0];
    pg.sqlFile(db, F('09'));
    const code = (id) => q(`select code from public.sc_public_ids where profile_id = '${id}'`)[0];
    const ca = code(a); assert.match(ca, /^[a-hjkmnp-z2-9]{6}$/); assert.equal(code(b), undefined, '公開していない人には発行しない'); assert.equal(code(c), 'k7m4pa', '使えている短い ID はそのまま');
    pg.sqlFile(db, F('09')); assert.equal(code(a), ca, '二度目の移行でも変わらない');
    assert.equal(q('select md5(string_agg(p::text, \',\' order by id)) from public.sc_profiles p')[0], before, '既存の行は変えない');
    const issue = (id) => q(`select coalesce(public.sc_issue_public_id('${id}'), 'none')`)[0];
    assert.equal(issue(a), ca); assert.equal(issue(b), 'none');
    // 続けて同じ人に発行しても1つ。別の人の ID・旧 URL の名前と重ならない
    q(`update public.sc_profiles set published = true where id = '${b}'`); const cb = issue(b); assert.equal(issue(b), cb); assert.notEqual(cb, ca);
    assert.throws(() => add(ca, true), /reserved|duplicate/); assert.throws(() => q(`insert into public.sc_public_ids (code, profile_id) values ('${ca}', null)`)); assert.throws(() => q(`insert into public.sc_public_ids (code) values ('abc10l')`));
    // 消えた人の ID は残り、だれにも渡らない
    q(`delete from public.sc_profiles where id = '${a}'`); assert.equal(q(`select count(*) from public.sc_public_ids where code = '${ca}' and profile_id is null`)[0], '1'); assert.throws(() => add(ca, true), /reserved|duplicate/);
    assert.equal(q(`select count(*) from information_schema.role_table_grants where table_schema='public' and table_name='sc_public_ids' and grantee in ('anon','authenticated')`)[0], '0');
    assert.equal(q(`select has_function_privilege('anon', 'public.sc_issue_public_id(uuid)', 'execute')::text || has_function_privilege('authenticated', 'public.sc_issue_public_id(uuid)', 'execute')::text || has_function_privilege('service_role', 'public.sc_issue_public_id(uuid)', 'execute')::text`)[0], 'falsefalsetrue');
  } finally { dropDb(db); }
});

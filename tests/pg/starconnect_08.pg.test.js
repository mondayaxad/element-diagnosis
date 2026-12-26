// 【実PGの試験】starconnect_08（通報・X の一時停止）：二度適用できる・有効な保留は1件・形の制約・会員の権限では触れない
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const pg = require('./pg_env');
const { createPreviewLikeDb, dropDb } = require('./db_setup');
const SKIP = pg.enabled() ? false : 'E2E_PG=1 が無いため skip（実PGの試験）';
const F = (n) => path.join(__dirname, '..', '..', 'docs', 'sql', `starconnect_${n}_DRAFT_PREVIEW_ONLY.sql`);
test('starconnect_08：二度適用・一意・制約・権限', { skip: SKIP }, () => {
  const db = createPreviewLikeDb();
  try {
    ['01', '02', '03', '07', '08', '08'].forEach((n) => pg.sqlFile(db, F(n)));
    const q = (s) => pg.sql(db, s).split('\n').filter(Boolean);
    const u = q('insert into auth.users (id) values (gen_random_uuid()) returning id')[0];
    const p = q(`insert into public.sc_profiles (owner_user_id, slug, name, published, body) values ('${u}', 'p-1x', 'n', true, '{}') returning id`)[0];
    const rep = (no, reason, note) => q(`insert into public.sc_page_reports (receipt, target_profile, x_handle, reason, note) values ('${no}', '${p}', 'akari_01', '${reason}', '${note}') returning id`)[0];
    const r = rep('R-1', 'x_unauthorized', 'a');
    assert.throws(() => rep('R-1', 'other', '')); assert.throws(() => rep('R-2', 'bogus', '')); assert.throws(() => rep('R-3', 'other', 'a'.repeat(301)));
    const hold = (h) => q(`insert into public.sc_x_holds (profile_id, handle, report_id) values ('${p}', '${h}', '${r}')`);
    hold('akari_01'); assert.throws(() => hold('akari_01')); assert.throws(() => hold('Akari_02'));
    q(`update public.sc_x_holds set active = false`); hold('akari_01');
    q(`insert into public.sc_mod_log (report_id, actor_user_id, act) values ('${r}', '${u}', 'hold')`);
    const t = `('sc_page_reports','sc_x_holds','sc_mod_log')`;
    assert.equal(q(`select count(*) from information_schema.role_table_grants where table_schema='public' and table_name in ${t} and grantee in ('anon','authenticated')`)[0], '0');
    assert.equal(q(`select count(*) from pg_class where relname in ${t} and relrowsecurity`)[0], '3');
  } finally { dropDb(db); }
});

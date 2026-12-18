// 【実PGの試験】starconnect_06（v6.2 反応の公開人数・名前の許可）：
//   ・二度適用しても既存の行は変わらない（列の既定値で読むだけ）。旧コードの読み書き（列を指定しない挿入・選択）はそのまま動く。
//   ・人数は有効な相手を1人1回（同じ人の複数日・ブロック・非公開・停止・未成年を反映）。名前は許可した反応だけ。
//   ・旅の仲間の名前は双方の許可と、相手側の公開設定（厳しい方）が必要。
//   実行: E2E_PG=1 node --test tests/pg/starconnect_06.pg.test.js（docs/TESTING_PG.md）
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const pg = require('./pg_env');
const { createPreviewLikeDb, dropDb } = require('./db_setup');
const SKIP = pg.enabled() ? false : 'E2E_PG=1 が無いため skip（実PGの試験）';
const F = (n) => path.join(__dirname, '..', '..', 'docs', 'sql', `starconnect_${n}_DRAFT_PREVIEW_ONLY.sql`);
const lines = (db, q) => pg.sql(db, q).split('\n').filter(Boolean);

function setup(db) {
  ['01', '02', '03'].forEach((n) => pg.sqlFile(db, F(n)));
  const ids = lines(db, `insert into auth.users (id) select gen_random_uuid() from generate_series(1, 7) returning id`);
  const names = ['T', 'A', 'B', 'C', 'D', 'E', 'F'];
  const pid = names.map((n, i) => lines(db, `insert into public.sc_profiles (owner_user_id, slug, name, published, body) values ('${ids[i]}', 'p-${n.toLowerCase()}${i}', '${n}', true, '{}') returning id`)[0]);
  const P = {}; names.forEach((n, i) => { P[n] = pid[i]; });
  return P;
}
const pub = (db, t, k) => { const x = lines(db, `select public.sc_reaction_public('${t}', '${k}', 50)`)[0]; return x ? JSON.parse(x) : null; };

test('starconnect_06：二度適用しても既存の反応は変わらず、旧コードの書き方でも挿入・取得できる', { skip: SKIP }, () => {
  const db = createPreviewLikeDb();
  try {
    const P = setup(db);
    // 旧コードの書き方（新しい列を指定しない）で既存の反応を作る
    pg.sql(db, `insert into public.sc_hearts (from_profile, to_profile, day) values ('${P.A}', '${P.T}', '2026-12-01'), ('${P.A}', '${P.T}', '2026-12-02')`);
    pg.sql(db, `insert into public.sc_stars (from_profile, to_profile, kind, day) values ('${P.B}', '${P.T}', 'new', '2026-12-01')`);
    const before = lines(db, `select md5(string_agg(x::text, ',' order by x::text)) from (select from_profile, to_profile, day, created_at from public.sc_hearts union all select from_profile, to_profile, day, created_at from public.sc_stars) x`)[0];
    pg.sqlFile(db, F('06')); pg.sqlFile(db, F('06'));
    const after = lines(db, `select md5(string_agg(x::text, ',' order by x::text)) from (select from_profile, to_profile, day, created_at from public.sc_hearts union all select from_profile, to_profile, day, created_at from public.sc_stars) x`)[0];
    assert.equal(after, before);
    assert.equal(lines(db, `select count(*) from public.sc_hearts where name_public`)[0], '0', '既存の反応は名前を出さない');
    pg.sql(db, `insert into public.sc_hearts (from_profile, to_profile, day) values ('${P.C}', '${P.T}', '2026-12-03')`);
    assert.equal(lines(db, `select count(*) from public.sc_hearts`)[0], '3');
    assert.equal(lines(db, `select count(*) from information_schema.role_routine_grants where routine_name = 'sc_reaction_public' and grantee in ('anon', 'authenticated', 'PUBLIC')`)[0], '0');
  } finally { dropDb(db); }
});

test('共感：3人のうち2人だけ名前を許可 → 3人と2名。同じ人の複数日は1人。ブロック・非公開・停止・未成年は数えない', { skip: SKIP }, () => {
  const db = createPreviewLikeDb();
  try {
    const P = setup(db); pg.sqlFile(db, F('06'));
    const h = (f, d, n) => pg.sql(db, `insert into public.sc_hearts (from_profile, to_profile, day, name_public) values ('${P[f]}', '${P.T}', '${d}', ${n})`);
    h('A', '2026-12-01', true); h('A', '2026-12-02', false); h('B', '2026-12-01', true); h('C', '2026-12-01', false);
    let r = pub(db, P.T, 'heart');
    assert.equal(r.count, 3); assert.deepEqual(r.names.map((x) => x.name).sort(), ['A', 'B']);
    assert.deepEqual(Object.keys(r.names[0]).sort(), ['name', 'slug'], '名前と公開ページ以外は返さない');
    h('D', '2026-12-01', true); h('E', '2026-12-01', true); h('F', '2026-12-01', true);
    pg.sql(db, `insert into public.sc_blocks (by_profile, target_profile) values ('${P.T}', '${P.D}')`);
    pg.sql(db, `update public.sc_profiles set published = false where id = '${P.E}'`);
    pg.sql(db, `update public.sc_profiles set body = '{"minor": true}' where id = '${P.F}'`);
    r = pub(db, P.T, 'heart');
    assert.equal(r.count, 3); assert.deepEqual(r.names.map((x) => x.name).sort(), ['A', 'B']);
    pg.sql(db, `update public.sc_hearts set name_public = false where to_profile = '${P.T}'`);
    r = pub(db, P.T, 'heart'); assert.equal(r.count, 3); assert.deepEqual(r.names, []);
  } finally { dropDb(db); }
});

test('旅の仲間：相互スターの相手を1人1回。名前は双方の許可と相手側の公開設定が必要。スターの許可は仲間へ継承しない', { skip: SKIP }, () => {
  const db = createPreviewLikeDb();
  try {
    const P = setup(db); pg.sqlFile(db, F('06'));
    const s = (f, t, n, m) => pg.sql(db, `insert into public.sc_stars (from_profile, to_profile, kind, day, name_public, mate_public) values ('${P[f]}', '${P[t]}', 'new', '2026-12-01', ${n}, ${m})`);
    s('A', 'T', true, false); s('T', 'A', false, true);
    let r = pub(db, P.T, 'mate'); assert.equal(r.count, 1); assert.deepEqual(r.names, [], '片方だけの同意');
    assert.equal(pub(db, P.T, 'star').count, 1); assert.deepEqual(pub(db, P.T, 'star').names.map((x) => x.name), ['A']);
    pg.sql(db, `update public.sc_stars set mate_public = true where from_profile = '${P.A}'`);
    r = pub(db, P.T, 'mate'); assert.deepEqual(r.names, [], '相手側のページで仲間を公開していない');
    pg.sql(db, `update public.sc_profiles set body = '{"reactVis": {"mate": "public"}}' where id = '${P.A}'`);
    r = pub(db, P.T, 'mate'); assert.deepEqual(r.names.map((x) => x.name), ['A']);
    pg.sql(db, `update public.sc_profiles set body = '{"reactVis": {"mate": "count"}}' where id = '${P.A}'`);
    r = pub(db, P.T, 'mate'); assert.equal(r.count, 1); assert.deepEqual(r.names, [], '片方で絞ったら厳しい方');
    s('B', 'T', false, false);
    assert.equal(pub(db, P.T, 'mate').count, 1, '片方向は仲間に数えない');
    assert.equal(pub(db, P.T, 'nope'), null, '種類の外は何も返さない');
  } finally { dropDb(db); }
});

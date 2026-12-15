// 【実PGの試験】complete_18（完全解析を作れる版に ETI-CHAR-2.2.0／ETI-MIRROR-2.2.0 を加える）：
//   Preview 相当の DB（complete_01〜 を番号順に適用。complete_18 を含む）で、版の組が2つになり、
//   complete_reports の制約が 2.1.0・2.2.0 の組を許し、食い違う組は拒むこと。二度実行しても同じ・戻しの草案はデータが無い時だけ。
//   実行: E2E_PG=1 node --test tests/pg/complete_18.pg.test.js（docs/TESTING_PG.md）
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const pg = require('./pg_env');
const { createPreviewLikeDb, dropDb } = require('./db_setup');
const SKIP = pg.enabled() ? false : 'E2E_PG=1 が無いため skip（実PGの試験）';
const SQL = (f) => path.join(__dirname, '..', '..', 'docs', 'sql', f);
const APPLY = SQL('20261215120000_complete_18_character_v22.sql');
const ROLLBACK = SQL('complete_18_rollback_DRAFT_DO_NOT_RUN.sql');
const lines = (db, q) => pg.sql(db, q).split('\n').filter(Boolean);
const constraintDef = (db) => lines(db, "select pg_get_constraintdef(oid) from pg_constraint where conname = 'complete_reports_versions_rc1'").join('');
const versionSets = (db) => lines(db, 'select character_profile_version || \'/\' || mirror_model_version from public.complete_rc1_required_versions() order by 1');

test('complete_18：版の組が 2.1.0・2.2.0 の2つになり、二度実行しても同じ。権限は service_role だけ', { skip: SKIP }, () => {
  const db = createPreviewLikeDb();
  try {
    assert.deepEqual(versionSets(db), ['ETI-CHAR-2.1.0/ETI-MIRROR-2.1.0', 'ETI-CHAR-2.2.0/ETI-MIRROR-2.2.0']);
    const def = constraintDef(db);
    assert.match(def, /ETI-CHAR-2\.1\.0/); assert.match(def, /ETI-CHAR-2\.2\.0/);
    pg.sqlFile(db, APPLY); // 二度目
    assert.deepEqual(versionSets(db), ['ETI-CHAR-2.1.0/ETI-MIRROR-2.1.0', 'ETI-CHAR-2.2.0/ETI-MIRROR-2.2.0']);
    assert.equal(constraintDef(db), def);
    const priv = lines(db, "select has_function_privilege('anon', 'public.complete_rc1_required_versions()', 'EXECUTE')::text || ',' || has_function_privilege('service_role', 'public.complete_rc1_required_versions()', 'EXECUTE')::text")[0];
    assert.equal(priv, 'false,true');
  } finally { dropDb(db); }
});

test('complete_reports の版の制約：2.1.0 の組・2.2.0 の組は通り、キャラクターと MIRROR が食い違う組は拒む', { skip: SKIP }, () => {
  const db = createPreviewLikeDb();
  try {
    // 制約の式そのものを、同じ列を持つ一時表で評価する（注文・記録の前提データを作らずに確かめる）
    const def = constraintDef(db);
    // 一時表は接続ごとに消えるため、作成・挿入を1回の実行で評価する
    const check = (c, m) => lines(db, `create temp table v (diagnosis_version text, item_set_version text, scoring_version text, translation_model_version text,
      character_profile_version text, mirror_model_version text, constraint c ${def});
      insert into v values ('ETI-2.0','ETI-ITEM-2.0.0','ETI-SCORE-2.0.0','ETI-TRANS-2.0.0','${c}','${m}'); select 'ok';`).pop();
    assert.equal(check('ETI-CHAR-2.1.0', 'ETI-MIRROR-2.1.0'), 'ok');
    assert.equal(check('ETI-CHAR-2.2.0', 'ETI-MIRROR-2.2.0'), 'ok');
    assert.throws(() => check('ETI-CHAR-2.2.0', 'ETI-MIRROR-2.1.0'), /violates check constraint/);
    assert.throws(() => check('ETI-CHAR-2.1.0', 'ETI-MIRROR-2.2.0'), /violates check constraint/);
  } finally { dropDb(db); }
});

test('戻しの草案：2.2.0 の注文・レポートが無ければ 2.1.0 だけに戻る', { skip: SKIP }, () => {
  const db = createPreviewLikeDb();
  try {
    pg.sqlFile(db, ROLLBACK);
    assert.deepEqual(versionSets(db), ['ETI-CHAR-2.1.0/ETI-MIRROR-2.1.0']);
    assert.doesNotMatch(constraintDef(db), /2\.2\.0/);
    pg.sqlFile(db, APPLY); // 再適用
    assert.equal(versionSets(db).length, 2);
  } finally { dropDb(db); }
});

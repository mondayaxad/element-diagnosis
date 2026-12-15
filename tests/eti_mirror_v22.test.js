// ETI-CHAR-2.2.0 / ETI-MIRROR-2.2.0（スネージナヤの6人を追加・124名）の検証（node --test tests/*.test.js）
// 方針：新しい診断だけ 2.2.0。発行済みの結果（mv の無い URL・2.1.0 で保存された記録・レポート）は 2.1.0 のまま。
// 正本：docs/eti_mirror_v22/（new_characters_v22.json・ETI_CHAR_2_2_0.json・BIAS_REPORT.md）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const ctx = new Function(
  ['js/ETI_v2_QUESTIONS_100.js', 'js/eti_v2_prototypes.js', 'js/eti_v2_engine.js',
   'js/characters118_v2.js', 'js/characters118_v2_1.js', 'js/characters124_v2_2.js', 'js/eti_mirror_selection_v21.js'].map(read).join('\n') +
  ';return { Q: ETI_V2_QUESTIONS, META: ETI_V2_META, E: ETIv2, OLD: ETI_V2_CHARACTERS, V21: ETI_V2_CHARACTERS_2_1_0, V22: ETI_V2_CHARACTERS_2_2_0,' +
  ' SEL: ETIMirrorSelectionV21, EP: ELEMENT_PROTOTYPES_V2, WP: WEAPON_PROTOTYPES_V2, NP: NATION_PROTOTYPES_V2 };')();
const R = require('../js/eti_v2_mirror_resolver.js');
R.configure({
  ETI_V2_CHARACTERS: ctx.OLD, ETI_V2_CHARACTERS_2_1_0: ctx.V21, ETI_V2_CHARACTERS_2_2_0: ctx.V22, ETI_V2_META: ctx.META, ETIv2: ctx.E,
  ETIMirrorSelectionV21: ctx.SEL, ELEMENT_PROTOTYPES_V2: ctx.EP, WEAPON_PROTOTYPES_V2: ctx.WP, NATION_PROTOTYPES_V2: ctx.NP,
});
const NEW6 = JSON.parse(read('docs/eti_mirror_v22/new_characters_v22.json'));
const NEW_NAMES = ['ヴェスナ', 'ヴォジャニーツァ', 'バレリー', 'ミティヤ', 'ダニカ', 'アナスターシャ'];
const fixtures = JSON.parse(read('tests/fixtures/eti_mirror_v21_fixtures.json'));
const score = answers => ctx.E.computeResultsV2(Object.fromEntries(ctx.Q.map((q, i) => [q.id, answers[i]])),
  { elementPrototypes: ctx.EP, weaponPrototypes: ctx.WP, nationPrototypes: ctx.NP });
const strip = c => { const o = JSON.parse(JSON.stringify(c)); delete o.profile_version; return o; };

test('2.2.0：124名。先頭118名は 2.1.0 と同じ（並び・座標・タグ。版の表記だけ 2.2.0）、末尾6名が追加分', () => {
  assert.equal(ctx.V21.length, 118);
  assert.equal(ctx.V22.length, 124);
  for (let i = 0; i < 118; i++) assert.deepEqual(strip(ctx.V22[i]), strip(ctx.V21[i]), ctx.V21[i].name);
  assert.deepEqual(ctx.V22.slice(118).map(c => c.name), NEW_NAMES);
  assert.ok(ctx.V22.every(c => c.profile_version === 'ETI-CHAR-2.2.0'));
  assert.equal(new Set(ctx.V22.map(c => c.name)).size, 124, '名前の重複なし');
});

test('2.2.0：生成物（js/characters124_v2_2.js・ETI_CHAR_2_2_0.json）は正本から作り直しても同じ', () => {
  execFileSync(process.execPath, [path.join(ROOT, 'scripts/build-characters-v22.mjs'), '--check'], { cwd: ROOT, stdio: 'pipe' });
});

test('追加6名：20軸が0〜100・資料タグは完全解析の語彙にある・根拠の記録がある', () => {
  const tags = JSON.parse(read('api/_complete/rc1/src/content/character-language.json')).tags;
  const AX = [['personality', ctx.META.personalityAxes], ['style', ctx.META.styleAxes], ['values', ctx.META.valueAxes]];
  for (const c of NEW6) {
    for (const [k, axes] of AX) for (const a of axes) {
      assert.ok(Number.isFinite(c[k][a]) && c[k][a] >= 0 && c[k][a] <= 100, `${c.name} ${k}.${a}`);
    }
    assert.ok(c.basis_tags.length >= 3, c.name);
    for (const t of c.basis_tags) assert.ok(tags[t], `${c.name}：タグ ${t} が語彙にない`);
    assert.ok(c.evidence && c.evidence.basis.length > 0, c.name);
    assert.equal(c.region, 'スネージナヤ');
  }
});

test('版の振り分け：新しい診断＝2.2.0、mv の無い URL・2.1.0 の記録＝2.1.0（発行済みの結果は変わらない）', () => {
  assert.equal(R.versionFromUrlParam(null), 'ETI-MIRROR-2.1.0');
  assert.equal(R.versionFromUrlParam(''), 'ETI-MIRROR-2.1.0');
  assert.equal(R.versionFromUrlParam('2.1.0'), 'ETI-MIRROR-2.1.0');
  assert.equal(R.versionFromUrlParam('2.2.0'), 'ETI-MIRROR-2.2.0');
  assert.equal(R.urlParamFor('ETI-MIRROR-2.2.0'), '2.2.0');
  assert.equal(R.urlParamFor('ETI-MIRROR-2.1.0'), '2.1.0');
  assert.equal(R.displayVersionForSaved('ETI-MIRROR-2.2.0'), 'ETI-MIRROR-2.2.0');
  assert.equal(R.displayVersionForSaved('ETI-MIRROR-2.1.0'), 'ETI-MIRROR-2.1.0');
  assert.equal(R.displayVersionForSaved(null), 'ETI-MIRROR-2.1.0');
  assert.equal(R.normalizedCharacters('ETI-MIRROR-2.2.0').length, 124);
  assert.equal(R.normalizedCharacters('ETI-MIRROR-2.1.0').length, 118);
});

test('発行済みの結果：fixture の全件で、2.1.0 の MIRROR は従来どおり（2.2.0 を足しても変わらない）', () => {
  let changedIn22 = 0, checked = 0;
  for (const f of fixtures) {
    if (!Array.isArray(f.answers)) continue;
    const res = score(f.answers);
    const v21 = R.computeMirror(res, 'ETI-MIRROR-2.1.0');
    assert.equal(v21.mirrorModelVersion, 'ETI-MIRROR-2.1.0');
    assert.ok(!NEW_NAMES.includes(v21.mirror.name), '2.1.0 で新しい6人は選ばれない');
    if (f.mirror) { assert.equal(v21.mirror.name, f.mirror, f.id); checked++; }
    const v22 = R.computeMirror(res, 'ETI-MIRROR-2.2.0');
    assert.equal(v22.mirrorModelVersion, 'ETI-MIRROR-2.2.0');
    if (v22.mirror.name !== v21.mirror.name) { changedIn22++; assert.ok(NEW_NAMES.includes(v22.mirror.name), '変わるなら新しい6人のいずれか'); }
  }
  assert.ok(checked >= 200, `照合件数 ${checked}`);
});

test('シェア画像：キャラ名の表（og-image・share）は 124名で、先頭118名の番号は変わらない。新しい名前の文字がフォントにある', async () => {
  const D = await import('../api/_og-data.mjs');
  const E = await import('../api/_ogp-char-element.mjs');
  assert.deepEqual(D.CHAR_NAMES, ctx.V22.map(c => c.name));
  assert.ok(D.CHAR_NAMES.length <= 127, '7ビットに収まる（127 は「なし」）');
  const share = read('api/share.js').match(/^const CHAR_NAMES = (\[.*\]);$/m);
  assert.ok(share);
  assert.deepEqual(JSON.parse(share[1]), D.CHAR_NAMES, 'api/share.js と api/_og-data.mjs の表が同じ');
  for (const c of ctx.V22) assert.equal(E.CHAR_ELEMENT[c.name], c.element, c.name);
  const chars = read('assets/ogp/fonts/og-chars.txt');
  for (const ch of NEW_NAMES.join('')) assert.ok(chars.includes(ch), `フォントに ${ch} がない`);
});

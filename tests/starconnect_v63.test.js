// v6.3（運営者の指示 12/18）：私のページは見ている画面から項目ごとに直す。ソースの形とデータの決まりを確かめる
//   ブラウザでの保存と表示は tests/starconnect_mypage_ui.test.mjs（scripts/starconnect-live-shot.mjs）
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../js/seien-core.js');
const app = fs.readFileSync(path.join(__dirname, '..', 'js', 'seien-app.js'), 'utf8');
const srv = fs.readFileSync(path.join(__dirname, '..', 'lib', 'starconnect.mjs'), 'utf8');
const slice = (a, b) => app.slice(app.indexOf(a), app.indexOf(b, app.indexOf(a)));
const st0 = (extra) => C.initialState({ people: [Object.assign({ id: 'a', slug: 'sc-a', name: 'A', published: true, listed: true }, extra || {}), { id: 'b', slug: 'sc-b', name: 'B', published: true }] }, {});

test('自己紹介：20行・1000字まで。21行目以降は最後の行につなげ、文字は消さない', () => {
  const t = Array.from({ length: 25 }, (_, i) => 'L' + i).join('\n');
  const r = C.setProfile(st0(), 'a', 'a', { about: t }, {});
  const v = r.state.people.a.about;
  assert.equal(v.split('\n').length, C.ABOUT_LINES);
  assert.match(v, /L19 L20 L21 L22 L23 L24$/);
  assert.equal(C.cleanAbout('あ'.repeat(1200)).length, C.ABOUT_MAX);
});

test('好きなキャラの理由：キャラごとに複数行。外したキャラの理由は残さない。他人に見せるのは今のキャラの分だけ', () => {
  let r = C.setShared(st0(), 'a', 'a', { oshi: ['タルタリヤ', '鍾離'], oshiNotes: { 'タルタリヤ': '戦い方が好き\n信念がある', '鍾離': '落ち着き', 'ほか': 'x' } });
  assert.deepEqual(r.state.people.a.oshiNotes, { 'タルタリヤ': '戦い方が好き\n信念がある', '鍾離': '落ち着き' });
  r = C.setShared(r.state, 'a', 'a', { oshi: ['鍾離'] });
  assert.deepEqual(r.state.people.a.oshiNotes, { '鍾離': '落ち着き' });
  assert.deepEqual(C.publicProfile(r.state, 'a', 'b').oshiNotes, { '鍾離': '落ち着き' });
  assert.equal(C.setShared(r.state, 'b', 'a', { oshiNotes: {} }).error, 'forbidden');
  assert.ok(/SHARED_KEYS = \[[^\]]*'oshiNotes'/.test(srv), 'サーバーも本人の項目として保存する');
});

test('プロフィールタグは12件まで（初めの表示は6件）。最初の画面はアイコン付きの分類パネル', () => {
  assert.equal(C.PTAG_MAX, 12); assert.equal(C.PTAG_COLLAPSED, 6);
  const L = C.PTAG_GROUPS.flatMap((g) => g.i.map((x) => x[1]));
  assert.equal(C.setProfileTags(st0(), 'a', 'a', { tags: L.slice(0, 12) }).ok, true);
  assert.equal(C.setProfileTags(st0(), 'a', 'a', { tags: L.slice(0, 13) }).error, 'too_many');
  const pl = slice('function ptagListHtml()', 'function ptagRepaint(');
  assert.match(pl, /class="pt-tiles"/); assert.match(pl, /data-act="ptag-group"/); assert.match(pl, /lg\(ptagIcon\(it\[1\]\)\)/);
  assert.doesNotMatch(slice('function tagPills(', 'var AGE_SHORT'), /'#'/, 'タグは # ではなくアイコン');
});

test('名前の欄：タイプの横に年代・性別・MBTI（例：20↑ / ♀ / INFP）。ひとこと・上部の鉛筆の案内は出さない', () => {
  const hero = slice('function heroHtml(', 'function cardFigure(');
  assert.match(hero, /pf-ag63/); assert.doesNotMatch(hero, /pf-hl|hero-edit/);
  assert.ok(hero.indexOf('pf-type-row') < hero.indexOf('heroLinks('), 'SNS のマークはその下');
  const st = st0({ age: '20歳以上', agePublic: true, gender: '女性', genderPublic: true, mbti: 'INFP' });
  const pp = C.publicProfile(st, 'a', 'b');
  assert.equal(pp.age, '20歳以上'); assert.equal(pp.gender, '女性'); assert.equal(pp.mbti, 'INFP');
  // 「出さない」を選んだ年代・性別は他の人に渡らない
  const st2 = st0({ age: '20歳以上', agePublic: false, gender: '女性', genderPublic: false });
  assert.equal(C.publicProfile(st2, 'a', 'b').age, undefined); assert.equal(C.publicProfile(st2, 'a', 'b').gender, undefined);
});

test('各欄の見出しの右に「編集」。本人だけ・見え方の確認中は出さない。保存に使う操作はすべてサーバーが受け付ける', () => {
  const vh = slice('function v63Head(', 'function v63Empty(');
  assert.match(vh, /act && v63Own\(o\)/);
  assert.match(slice('function v63Own(', 'function v63Head('), /o\.own && !UI\.previewAs && o\.home/);
  for (const a of ['intro-edit', 'welcome-edit', 'fav-edit', 'elb-edit', 'basic-edit', 'play-edit', 'care-edit', 'party-edit']) assert.ok(app.includes("'" + a + "'"), a);
  const live = /var LIVE_FNS = \{([^}]*)\}/.exec(app)[1];
  const self = /SELF_FNS = new Set\(\[([^\]]*)\]\)/.exec(srv)[1];
  for (const f of ['setProfile', 'setShared', 'setAgeGender', 'setBattle', 'setInteraction', 'setProfileTags', 'setParties']) { assert.ok(live.includes(f + ':'), 'LIVE_FNS ' + f); assert.ok(self.includes("'" + f + "'"), 'SELF_FNS ' + f); }
  // 「どんなふうに仲良くなりたい」の保存（setCloseness）は交流の保存から外した（サーバーで受け付けない操作のため）
  assert.doesNotMatch(slice("} else if (f.id === 'welForm') {", "} else if (f.id === 'sharedForm') {"), /setCloseness/);
});

test('出さない項目（伝えたいこと3つ・今の遊び方・どんなふうに仲良くなりたい・一緒に旅をするなら・既製の私の世界・好きなもの欄）。データは消さない', () => {
  const bv = slice('function bodyV63(', '  function renderProfile(');
  assert.doesNotMatch(bv, /heroHighlights|heroMood|togetherHtml|'gallery'|'works'|'links'/);
  assert.match(bv, /!builtIn\(b\.id\)/, '自分で足した項目（＋）だけ');
  // 保存済みの値は読み込みでも消えない
  const st = st0({ highlights: [{ icon: 'star', text: '写真' }], closeness: ['まずはXで相互フォローから'], together: { text: 't', points: [] }, gallery: [] });
  assert.equal(st.people.a.highlights.length, 1); assert.deepEqual(st.people.a.closeness, ['まずはXで相互フォローから']);
});

test('価値観：大切にしていることだけ（パネルで5つまで）。ほかの問いの答えは消さずに残す', () => {
  const cf = slice("} else if (f.id === 'careForm') {", "    } else if (f.id === 'setupForm') {");
  assert.match(cf, /filter\(function \(v\) \{ return v\.q !== CARE_Q; \}\)/);
  const st = st0({ values: [{ q: '苦手な関わり方は？', a: '比べられること' }] });
  const r = C.setProfile(st, 'a', 'a', { values: [{ q: '大切にしていること', a: 'お互いのペース・誠実さ', show: true }].concat(st.people.a.values) }, {});
  assert.deepEqual(r.state.people.a.values.map((v) => v.q), ['大切にしていること', '苦手な関わり方は？']);
});

test('サーバー→アプリでもう一度 publicProfile を通しても、公開した年代・性別と好きなキャラの理由は消えない', () => {
  const st = st0({ age: '20歳以上', agePublic: true, gender: '女性', genderPublic: true, mbti: 'INFP', oshi: ['鍾離'], oshiNotes: { '鍾離': '落ち着き' } });
  const once = C.publicProfile(st, 'a', 'b');
  const again = C.initialState({ people: [Object.assign({}, once, { id: 'a', published: true }), { id: 'b', slug: 'sc-b', name: 'B', published: true }] }, {});
  const twice = C.publicProfile(again, 'a', 'b');
  assert.equal(twice.age, '20歳以上'); assert.equal(twice.gender, '女性'); assert.deepEqual(twice.oshiNotes, { '鍾離': '落ち着き' });
  // 公開していない年代は印も渡さない
  assert.equal(C.publicProfile(st0({ age: '20代', agePublic: false }), 'a', 'b').agePublic, undefined);
});

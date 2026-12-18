'use strict';
// 第12回：元素診断の5つの傾向（英字・国つき）・付き合い方のまとめ表示・画像とリンクの上限・トリミング・折り畳み・本人だけの集計・初期参加の記念
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../js/seien-core.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const fresh = () => C.initialState(demo, { sessionId: 't', profiles });
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const store = require('../assets/seien/eti-demo.json');
const jpg = (kb) => 'data:image/jpeg;base64,' + Buffer.alloc(kb * 1024).toString('base64');

test('R12-01 傾向は5つ（社交性・好奇心・計画性・協調性・思考スタイル）。左右は日常語。生の点数は返さない', () => {
  assert.deepEqual(C.PARAM_FIVE, ['E', 'O', 'C', 'A', 'THINK']);
  assert.deepEqual(C.PARAM_FIVE.map((k) => C.PARAM_SHOW[k].name), ['社交性', '好奇心', '計画性', '協調性', '思考スタイル']);
  assert.equal(C.PARAM_SHOW.THINK.left, '直感的'); assert.equal(C.PARAM_SHOW.THINK.right, '熟考型');
  const s = fresh(), xs = C.paramsFor(s, store, 'A', 'S6');
  assert.equal(xs.length, 5); assert.ok(xs.length <= 5 && xs.every((x) => x.level >= 1 && x.level <= 5 && Object.keys(x).join() === 'key,level,public'));
});

test('R12-02 本人が外した傾向は他の人に出ない。本人には「非公開」として残る。神経症傾向などは選べない', () => {
  let s = fresh();
  s = C.setParamPublic(s, 'B', 'B', 'A', false).state;
  assert.ok(!C.paramsFor(s, store, 'A', 'B').some((x) => x.key === 'A'));
  const own = C.paramsFor(s, store, 'B', 'B');
  assert.equal(own.length, 5); assert.equal(own.find((x) => x.key === 'A').public, false);
  assert.equal(C.setParamPublic(s, 'B', 'B', 'N', false).error, 'kind');
});

test('R12-03 ETI の英字と国：タイプの英字に国の1文字を添える（例 CRCT-Z）。国の意味も表示できる', () => {
  assert.equal(C.fullTypeCode('CRCT', 'スネージナヤ'), 'CRCT-Z');
  assert.equal(C.fullTypeCode('CRCT', 'ナドクライ'), 'CRCT-D');
  assert.equal(C.fullTypeCode('CRCT', ''), 'CRCT');
  assert.equal(C.NATION_MEANING['スネージナヤ'], '慈愛');
  const b = profiles.details.B.diagnosis; assert.equal(b.nation, 'スネージナヤ');
  const app = read('js/seien-app.js');
  assert.match(app, /class="eti1-code"/); assert.match(app, /class="eti1-nat"/); assert.match(app, /ELEMENT TYPE/);
});

test('R12-04 付き合い方：同じ条件をまとめる（気軽にどうぞ／仲良くなってから）。「仲良くなってから」を項目ごとに繰り返さない', () => {
  const g = C.welcomeGroups({ welcome: { dm: 'later', tame: 'later', follow: 'yes', multi: 'yes', vc: 'later', oshi: 'same' } });
  assert.deepEqual(g, { open: ['無言フォロー', 'マルチ', '同担'], later: ['DM', 'タメ口', 'VC'], notes: [] });
  const n = C.welcomeGroups({ welcome: { dm: 'no', multi: 'solo' } });
  assert.deepEqual(n.open, []); assert.deepEqual(n.later, []); assert.equal(n.notes.length, 2);
  assert.deepEqual(C.welcomeGroups({}), { open: [], later: [], notes: [] });   // 未設定は何も言わない
  const app = read('js/seien-app.js');
  // 交流A案：表示は interactionGroups の4つのまとまり（welcomeGroups は互換のため残す）。見出しは core の IG_TITLES
  assert.match(app, /igHtml\(C\.interactionGroups\(p\)\)/); assert.equal(C.IG_TITLES.open, '気軽にどうぞ'); assert.match(app, /X から交流する/);
  // 領域の見出しと同じ名前の小見出しは出さない
  assert.match(app, /var areaName = Object\.keys\(C\.AREAS\)/);
});

test('R12-05 画像の上限：ギャラリー3枚・画像付きの作品3件・公開ページの画像は合計11枚。容量の上限は変えない', () => {
  assert.equal(C.LIMITS.galleryMax, 3); assert.equal(C.ILLUST_MAX, 3);
  assert.equal(C.MEDIA_LIMITS.publicImages, 11); assert.equal(C.MEDIA_LIMITS.imageWorks, 3); assert.equal(C.MEDIA_LIMITS.links, 8);
  assert.equal(C.MEDIA_LIMITS.totalKB, 750); assert.equal(C.LIMITS.perUserKB, 950);
  const s = fresh();
  const works = [1, 2, 3, 4].map((i) => ({ kind: 'other', title: 'w' + i, media: 'm1' }));
  assert.equal(C.setProfile(s, 'B', 'B', { works }, profiles.options).error, 'image_works');
  assert.ok(C.setProfile(s, 'B', 'B', { works: works.slice(0, 3) }, profiles.options).ok);   // 同じ画像の使い回しは可
  // 公開ページの画像が11枚に達していたら、新しい画像は足せない
  const t = JSON.parse(JSON.stringify(s)); const p = t.people.B;
  p.gallery = [1, 2, 3].map(() => ({ src: jpg(1), caption: '' }));
  for (let i = 0; Object.keys(p.media).length + p.gallery.length < 11; i++) p.media['mx' + i] = { src: jpg(1) };
  assert.equal(C.addMedia(t, 'B', 'B', jpg(1), 'image').error, 'image_count');
});

test('R12-06 リンクは https だけ。外部サイトへ移ることを印で示す', () => {
  const s = fresh();
  const r = C.setProfile(s, 'B', 'B', { works: [{ kind: 'other', title: 'a', url: 'http://example.com' }, { kind: 'other', title: 'b', url: 'https://example.com/x' }] }, profiles.options);
  assert.equal(r.state.people.B.works[0].url, undefined); assert.equal(r.state.people.B.works[1].url, 'https://example.com/x');
  const app = read('js/seien-app.js');
  assert.match(app, /class="ext-mark" aria-label="外部サイト"/);
});

test('R12-07 プロフィール画像のトリミング：拡大・縮小、左右・上下、リセット、ドラッグとピンチ。保存は正方形に切り出す', () => {
  const app = read('js/seien-app.js');
  assert.match(app, /data-crop="z"/); assert.match(app, /data-crop="x"/); assert.match(app, /data-crop="y"/);
  assert.match(app, /data-act="crop-reset"/); assert.match(app, /pointermove/); assert.match(app, /n >= 2/);
  assert.match(app, /c\.width = c\.height = CROP_OUT/);
});

test('R12-08 長いページは折り畳む：好きなもの6つの先は「もっと見る」。ギャラリーは3枚まで（運営者の指示で上限を3枚にしたため、もっと見るは無い）', () => {
  const app = read('js/seien-app.js');
  assert.match(app, /rest\.length > 6/); assert.match(app, /p\.gallery\.slice\(0, C\.ILLUST_MAX\)/); assert.equal(C.ILLUST_MAX, 3);
  assert.equal(C.VALUES_SHOW_MAX, 3);
});

test('R12-09 訪問者の入口：診断済みなら「二人の共通点を見る」、未診断なら「あなたは何元素？ 無料で診断する」', () => {
  const app = read('js/seien-app.js');
  assert.match(app, /二人の共通点を見る/); assert.match(app, /あなたは何元素？ 無料で診断する/);
});

test('R12-10 閲覧数は本人だけ。足あとは残さず、同じ人の同じ日の閲覧は1回', () => {
  let s = fresh();
  const base = C.pageStats(s, 'B', 'B').views;
  s = C.recordView(s, 'A', 'B', '2026-12-10').state;
  s = C.recordView(s, 'A', 'B', '2026-12-10').state;
  assert.equal(C.pageStats(s, 'B', 'B').views, base + 1);
  assert.equal(C.pageStats(s, 'A', 'B'), null);
  assert.equal(C.recordView(s, 'B', 'B').ok, false);   // 本人の閲覧は数えない
  assert.ok(!('views' in C.publicProfile(s, 'B', 'A')));
  assert.deepEqual(Object.keys(C.pageStats(s, 'B', 'B')), ['views', 'hearts', 'stars']);
});

test('R12-11 初期参加の記念の証：公開した日を記録。期限を過ぎたら付かない。診断の証・購入とは別', () => {
  let s = fresh();
  assert.equal(C.memorialFor(s, 'B', 'B').day, '2026-12-01');
  const n = Object.keys(s.people).find((k) => !s.people[k].published && !s.people[k].sample);
  if (n) {
    s.people[n].name = s.people[n].name || 'テスト';
    const r = C.completeSetup(s, n, n);
    assert.ok(r.state.people[n].joinedAt);
  }
  const t = JSON.parse(JSON.stringify(fresh())); t.people.B.joinedAt = '2027-04-01';
  assert.equal(C.memorialFor(t, 'B', 'B'), null);
});

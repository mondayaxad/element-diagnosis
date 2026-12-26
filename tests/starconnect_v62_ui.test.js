// v6.2 S6・B・D：画面の決まり（ソースの形で確かめる。ブラウザでの並びは tests/starconnect_mypage_ui.test.mjs）
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const app = fs.readFileSync(path.join(__dirname, '..', 'js', 'seien-app.js'), 'utf8');
const slice = (a, b) => app.slice(app.indexOf(a), app.indexOf(b, app.indexOf(a)));

// v6.3（12/18 運営者の指示）：「プロフィールを編集」＝アイコン・背景・名前・年代・性別・MBTI（＋交流したい相手・SNS）。ひとことはやめ、自己紹介は「私について」の編集（20行まで）
//   旧（v6.2）：アイコン・背景・ひとことだけ／自己紹介を編集＝表示名・紹介文・年齢・性別のメニュー
test('B：プロフィールを編集はアイコン・背景・名前・年代・性別・MBTI（全体編集のフォームは出さない）', () => {
  const av = slice('function avaSheet()', 'function agSheet()');
  assert.doesNotMatch(av, /quick-more/);
  // v6.4（12/18 運営者の指示）：X と同じ。背景・アイコンはタップで変え、下に名前・自己紹介（3行）・X・Web・年齢・性別・MBTI だけ
  assert.match(av, /class="x-bn"[\s\S]*data-mupload="banner"/); assert.match(av, /class="x-ava"[\s\S]*data-mupload="avatar"/);
  const qf = slice('function quickFields(', '  function renderProfile(');
  for (const k of ['name="name"', 'name="headline"', 'name="gender"', 'name="mbti"']) assert.ok(qf.includes(k), k);
  assert.match(qf, /ageField\(/); assert.doesNotMatch(qf, /genderPref/);
  assert.match(app, /var QUICK_SNS = \[\['x', 'X'[^\]]*\], \['blog', 'Web'/);
  assert.match(app, /a === 'shared-edit'\) \{ UI\.avaQuick = true;/);   // 全体の入力フォーム（sharedEditor）へは行かない
});

test('B：私について＝自己紹介（20行・1000字まで）とタグ。今の気分・伝えたいこと3つは出さない（データと設定は残す）', () => {
  const is = slice('function introSheet()', 'function introCount(');
  assert.match(is, /name="about" rows="10" maxlength="' \+ C\.ABOUT_MAX/);
  assert.match(is, /data-act="ptag-edit"/);
  const ab = slice('function aboutV63(', 'function favV63(');
  assert.doesNotMatch(ab, /heroMood|heroHighlights/);
  assert.doesNotMatch(app, /<span class="k">今の気分<\/span>/);
  assert.match(app, /function heroMood\(p, o\)/);   // 関数と保存済みの値は残す
});

test('S6：公開確認は URL を開いた人から。差がある時だけ切り替え。下書き／公開中を表示し、実 URL は公開中だけ', () => {
  const rp = slice('function renderProfile(', 'function statsLine(');
  assert.match(rp, /public: 'URLを開いた人の見え方'/);
  assert.match(rp, /\(pvDiff \? '<button class="mode" data-act="preview-cycle">/);
  assert.match(rp, /'下書き（未公開）'/);
  assert.match(rp, /m\.published && p\.slug \? '<p class="pv-url/);
  assert.match(app, /a === 'preview-public'\) \{[^}]*UI\.previewAs = 'public'/);
});

test('S6：自分のページには送るボタンを出さない（交流の人数と送信は相手のページだけ）', () => {
  const rp = slice('function bodyV63(', 'function renderProfile(');   // v6.3：本文の並びは bodyV63
  assert.match(rp, /rxs = !o\.own \|\| UI\.previewAs \? reactStrip\(p, !!UI\.previewAs\) : ''/);
  assert.match(rp, /cnt = !o\.own && LIVE\.on \? rxAppHtml\(p\) : ''/);
});

test('D：旅の仲間の後は共通点1つと許可された連絡手段だけ。DM 不可・お休み中は X に誘わない。有料の案内は挟まない', () => {
  const mn = slice('function mateNext(', '// スターに添える理由');
  assert.match(mn, /cp\.chips\[0\]/);
  assert.match(mn, /xh && !rest && dm !== 'no'/);
  assert.doesNotMatch(mn, /buy|offerOf|税込|pair_report/);
});

// 追補v2 §2 で仕様が変わった（旧：名前の公開は送る人が選ぶ・既定で外す）。新：反応した人の表示名は誰でも見られる。送る前に必ずその案内を出す
test('D（追補v2 §2）：初めての共感は確認シート。表示名が公開一覧に出ることを送る前に伝え、名前を出すかの選択肢は置かない', () => {
  const hs = slice('function heartSheet(', 'function starSheet(');
  assert.match(hs, /相手にはあなたの名前が届きます。/);
  assert.match(hs, /RX_PUBLIC_NOTE/);
  assert.match(app, /var RX_PUBLIC_NOTE = '送ると、相手の公開ページの一覧にあなたの表示名が出ます（誰でも見られます）。';/);
  assert.doesNotMatch(app, /function rxCheck\(|id="rxName"|rxCheck\('rxMate'/);
  // 旧版の「確認済み」の印では案内を省略しない
  assert.match(app, /localStorage\.getItem\('sc_heart_ok_v2'\) === '1'/);
  // 人数は render のたびに手元の結果で埋め、相手ごとに1回だけ取りにいく
  assert.match(app, /paintSheet\(\);\n    syncFab\(\); fillRx\(\); cxAfter\(kept\); etiCtaWatch\(\);\n  \}/);
});

test('v6.2 D: 交流の表示の保存（setReactVis）は LIVE でサーバーへ送る（クライアントの LIVE_FNS とサーバーの SELF_FNS の両方にある）', () => {
  const fs = require('fs'), path = require('path');
  const app = fs.readFileSync(path.join(__dirname, '..', 'js', 'seien-app.js'), 'utf8');
  const srv = fs.readFileSync(path.join(__dirname, '..', 'lib', 'starconnect.mjs'), 'utf8');
  const live = app.slice(app.indexOf('var LIVE_FNS = {'), app.indexOf('};', app.indexOf('var LIVE_FNS = {')));
  assert.match(live, /\bsetReactVis: 1\b/);
  assert.match(srv.slice(srv.indexOf('export const SELF_FNS'), srv.indexOf(']);', srv.indexOf('export const SELF_FNS'))), /'setReactVis'/);
  // クライアントで呼ぶ自分用の関数は、サーバーも受け付けるものだけ
  const grab = (name) => srv.slice(srv.indexOf(name), srv.indexOf(']);', srv.indexOf(name))).match(/'([A-Za-z]+)'/g).map((x) => x.slice(1, -1));
  const self = grab('export const SELF_FNS').concat(grab('const SELF1_FNS'));
  const ones = (live.match(/(\w+): 1\b/g) || []).map((x) => x.split(':')[0]);
  for (const f of ones) assert.ok(self.includes(f), f + ' は LIVE_FNS にあるがサーバーの SELF_FNS にない');
});

test('v6.2 S6: 公開済みのプロフィールタグは publicProfile を二度通しても残り（サーバー→アプリ）、非公開のタグは二度目でも出ない', () => {
  const C = require('../js/seien-core.js');
  const st0 = () => C.initialState({ people: [{ id: 'a', slug: 'sc-a', name: 'A', published: true, listed: true }, { id: 'b', slug: 'sc-b', name: 'B', published: true }] }, {});
  for (const show of [true, false]) {
    let r = C.setProfileTags(st0(), 'a', 'a', { tags: ['聞き上手', '推し語り'] });
    r = C.setProfileTags(r.state, 'a', 'a', { show });
    const once = C.publicProfile(r.state, 'a', 'b');
    assert.ok(once, 'fixture must produce a public profile');
    assert.deepEqual(once.ptags, show ? ['聞き上手', '推し語り'] : []);
    // サーバーが返した形（publicProfile の結果）を、アプリがもう一度 publicProfile に通す
    const s2 = JSON.parse(JSON.stringify(r.state)); s2.people.a = Object.assign({}, s2.people.a, once, { id: 'a' }); if (!once.ptagsShow) delete s2.people.a.ptagsShow;
    assert.deepEqual(C.publicProfile(s2, 'a', 'b').ptags, show ? ['聞き上手', '推し語り'] : []);
  }
});

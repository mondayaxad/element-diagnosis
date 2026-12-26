'use strict';
// 第11回：どこからでも編集・作品とリンクの登録先を一つに・元素診断を一か所で・カード完成から解析の試着と共有へ
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../js/seien-core.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const fresh = () => C.initialState(demo, { sessionId: 't', profiles });
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const pub = (s, id, viewer) => C.publicProfile(s, id, viewer);

test('R11-01 作品は写真とURLを持てる。題名がなくても写真があれば載る。URLは http(s) だけ', () => {
  const s = fresh();
  const rm = { media: 'm1' };   // 見本の澪の素材
  const r = C.setProfile(s, 'B', 'B', { works: [
    { kind: 'screenshot', title: '', note: '', media: rm.media },
    { kind: 'guide', title: '撮影スポット', url: 'javascript:alert(1)' },
    { kind: 'video', title: '散歩動画', url: 'https://example.com/v' },
    { kind: 'other', title: '', note: 'ひとことだけ' },
    { kind: 'other', title: '他人の写真', media: 'm999' },
  ] }, profiles.options);
  assert.ok(r.ok);
  const w = r.state.people.B.works;
  assert.equal(w.length, 4);
  assert.equal(w[0].media, rm.media);
  assert.equal(w[1].url, undefined);
  assert.equal(w[2].url, 'https://example.com/v');
  assert.equal(w[3].media, undefined);
});

test('R11-02 公開ページには作品の画像だけを渡し、素材の番号は渡さない。作品の写真は素材の整理で消えない', () => {
  let s = fresh();
  const rm = { media: 'm2' };
  const src = s.people.B.media.m2.src;
  s = C.setProfile(s, 'B', 'B', { works: [{ kind: 'screenshot', title: '雪', media: rm.media }] }, profiles.options).state;
  // m2 を使う自由ブロックの参照を外しても、作品が使っていれば残る
  Object.keys(s.people.B.custom).forEach((cid) => { const c = s.people.B.custom[cid]; if (JSON.stringify(c).includes('"m2"')) s.people.B.custom[cid] = JSON.parse(JSON.stringify(c).replace(/"m2"/g, '"m1"')); });
  const w = pub(s, 'B', 'A').works[0];
  assert.equal(w.media, undefined);
  assert.equal(w.img, src);
  // 自由ブロックを足して消すと素材の整理が走る。作品が使う写真は残る
  const ab = C.addBlock(s, 'B', 'B', 'text');
  if (ab.ok) { const rb = C.removeBlock(ab.state, 'B', 'B', ab.id || ab.cid); if (rb.ok) s = rb.state; }
  assert.ok(s.people.B.media[rm.media], '作品の写真が残る');
});

test('R11-03 見本の澪：作品「雪の街の撮影スポット5選」に写真が付き、欄の名前は「作品・リンク」', () => {
  const s = fresh();
  const w = pub(s, 'B', 'A').works.find((x) => x.title === '雪の街の撮影スポット5選');
  assert.ok(w && w.img);
  assert.equal(profiles.options.blocks.links, '作品・リンク');
  assert.equal(profiles.options.blocks.eti, '元素診断で見る私');
});

test('R11-04 紹介する証：本人だけが選べ、自分の記録にある証だけ。選ぶと公開になる', () => {
  let s = fresh();
  const recs = profiles.records.B;
  assert.equal(C.setProofMain(s, 'A', 'B', recs, 'r4').error, 'forbidden');
  assert.equal(C.setProofMain(s, 'B', 'B', recs, 'nope').error, 'not_found');
  const r = C.setProofMain(s, 'B', 'B', recs, 'r4'); assert.ok(r.ok); s = r.state;
  assert.equal(s.proofMain.B, 'r4');
  assert.ok(s.proofPublic.B.includes('r4'));
  const list = C.proofsFor(s, 'A', 'B', recs);
  const sp = C.splitProofs(s, 'B', list);
  assert.equal(sp.main.record, 'r4');
  assert.equal(sp.others.length, list.length - 1);
});

test('R11-05 紹介する証を選んでいない時は、元素診断の段階の高い証が主役（澪は透徹者・完全解析）', () => {
  const s = fresh();
  const list = C.proofsFor(s, 'A', 'B', profiles.records.B);
  const sp = C.splitProofs(s, 'B', list);
  assert.equal(sp.main.label, '透徹者');
  assert.equal(sp.main.kind, 'element');
  assert.deepEqual(sp.others.map((x) => x.label), ['閉水者']);
  // 選んだ証が非公開に戻されたら、自動に戻る
  let s2 = C.setProofMain(s, 'B', 'B', profiles.records.B, 'r4').state;
  s2 = C.setProofPublic(s2, 'B', 'B', profiles.records.B, 'r4', false).state;
  assert.equal(C.splitProofs(s2, 'B', C.proofsFor(s2, 'A', 'B', profiles.records.B)).main.label, '透徹者');
});

test('R11-06 画面：どこからでも編集（上の「編集」が見えない時だけ出す・見ていた項目の位置に戻す）', () => {
  const app = read('js/seien-app.js');
  assert.match(app, /class="fab-edit" data-act="edit-mode"/);
  assert.match(app, /function anchorBlock\(\)/);
  assert.match(app, /function syncFab\(\)/);
  assert.match(read('assets/seien/seien.css'), /\.fab-edit\.on \{ opacity: 1; pointer-events: auto;/);
});

test('R11-07 画面：作品とリンクは一つの編集。「リンクを追加」から一行、または「大きく紹介する」', () => {
  const app = read('js/seien-app.js');
  assert.match(app, /if \(sec === 'works'\) sec = 'links';/);
  assert.match(app, /'リンクを追加<\/button>'/);
  assert.match(app, /大きく紹介する（題名・写真・ひとこと）/);
  assert.match(app, /data-wupload=/);
  assert.match(app, /if \(b\.id === 'works' && linksHost\(p\) === 'links'\) return '';/);
});

test('R11-08 画面：「元素診断で見る私」一か所。証一つ → 診断名／タイプ → 一文 → 傾向3本まで → ほかの証', () => {
  const app = read('js/seien-app.js');
  assert.match(app, /if \(!F\('eti_individual'\)\) return etiOnePlace\(p, o\);/);
  assert.match(app, /ELEMENT TYPE/);
  assert.match(app, /<div class="prm5"/);   // 菱形の色は診断の元素（style を足すことがある）
  assert.match(app, /ほかの証を見る（/);
  assert.match(app, /if \(b\.id === 'diagnosis' && !F\('eti_individual'\)/);
  assert.match(app, /自分の元素も調べる（無料）/);
  assert.match(app, /自分も旅人カードを作る（無料）/);
});

test('R11-09 カード完成：X で共有が主ボタン。4段階の試着・本文見本・価格・既存の購入へ。模擬のテスト購入は置かない', () => {
  const html = read('traveler.html'), js = read('js/traveler-studio.js');
  assert.match(html, /class="btn primary block" id="xShare"[^>]*>.*X で共有/);
  // 12/22（運営者の指示）：4枚を並べて試着し、その段階に必要なレポートの購入へ（旧：解析版の仕上がりを開く・模擬のテスト購入）
  assert.match(html, /カードは4段階で変わります/); assert.match(html, /id="fitBig"/); assert.match(html, /id="fitGrid"/);
  assert.match(js, /STAGES4 = \[\[0, '1\/4'[^\n]*\[3, '2\/4'[^\n]*\[5, '3\/4'[^\n]*\[6, '4\/4'/);
  assert.match(js, /\/report_sample\.html/); assert.match(js, /1,000円（税込）/); assert.match(js, /3,000円（税込）/);
  assert.match(js, /watermark: !!dg && !have/, '持っていない段階の試着は透かし');
  assert.doesNotMatch(html + js, /テスト購入（模擬）/); assert.match(js, /localStorage\.removeItem\('ed_traveler_test_unlock_v1'\)/);
  assert.match(js, /https:\/\/x\.com\/intent\/post\?text=/);
  // 12/22（運営者の指示）：メール・LINE の受け取りの欄は置かない（旧：希望だけを端末に記録）
  assert.doesNotMatch(html, /type="email"/);
  assert.doesNotMatch(html, /data-via=|公式LINE|更新のお知らせ/); assert.doesNotMatch(js, /notifyVia|traveler_notify_optin/);
});

test('R11-10 計測：訪問からカード作成・紹介する証のイベントを受け付ける', () => {
  ['visitor_card_cta', 'proof_main_set', 'links_saved'].forEach((n) => assert.ok(C.EVENTS.includes(n), n));
});

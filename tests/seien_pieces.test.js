// 星縁（仮）第1段階・第5回：白銀の駒（編成）・原神向けの並び・押してその場で編集・UID の見え方・カードとの同期
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../js/seien-core.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const fresh = () => C.initialState(demo, { sessionId: 't', profiles });
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('PC-01 編成のキャラクター表は正本（characters124_v2_2.js・ETI-CHAR-2.2.0）から生成したものと一致する（二重管理しない）', () => {
  const list = new Function(read('js/characters124_v2_2.js') + '\n;return ETI_V2_CHARACTERS_2_2_0;')();
  const rows = require('../js/seien-characters.js');
  const EL = { '炎': 'pyro', '水': 'hydro', '風': 'anemo', '雷': 'electro', '草': 'dendro', '氷': 'cryo', '岩': 'geo' };
  const WP = { '片手剣': 'sword', '両手剣': 'claymore', '長柄': 'polearm', '弓': 'bow', '法器': 'catalyst' };
  assert.deepEqual(rows, list.map((c) => [c.name, EL[c.element], WP[c.weapon]]), 'node scripts/build-seien-characters.mjs を実行してください');
  // 旅人だけは正本に無いので足す。それ以外は正本の人数と同じ
  assert.equal(C.CHARACTERS.filter((c) => !c.traveler).length, list.length);
  for (const c of C.CHARACTERS) { assert.ok(C.WEAPONS[c.weapon], c.name); assert.ok(EL[Object.keys(EL).find((k) => EL[k] === c.el)], c.name); }
});

test('PC-02 駒の素材は武器種5枚＋昇格版5枚だけ（第13回：7元素×5武器種×2段階＝70通りは色で表す）。軽く、透過の画像', () => {
  const dir = path.join(ROOT, 'assets/seien/pieces');
  const files = fs.readdirSync(dir).sort();
  assert.deepEqual(files, ['bow.webp', 'catalyst.webp', 'claymore.webp', 'lead-bow.webp', 'lead-catalyst.webp', 'lead-claymore.webp', 'lead-polearm.webp', 'lead-sword.webp', 'polearm.webp', 'sword.webp']);
  for (const f of files) { const b = fs.readFileSync(path.join(dir, f)); assert.equal(b.slice(8, 12).toString(), 'WEBP', f); assert.ok(b.length < 20 * 1024, f + ' ' + b.length); }
  assert.deepEqual(Object.keys(C.WEAPONS).sort(), files.filter((f) => !/^lead-/.test(f)).map((f) => f.replace('.webp', '')).sort());
  const css = read('assets/seien/seien.css'); assert.match(css, /\.pc \{[^}]*background: var\(--ec\);[^}]*mask: var\(--pi\)/);   // 第10回：紋章の型を元素の色で塗る
  const app = read('js/seien-app.js'); assert.match(app, /\/assets\/seien\/pieces\/' \+ \(lead \? 'lead-' : ''\) \+ c\.weapon \+ '\.webp'/);
  // 配信リストと API の共有モジュールに入っている
  const pub = require('../scripts/build-public.js');
  assert.ok(pub.PUBLIC_FILES.includes('js/seien-characters.js')); files.forEach((f) => assert.ok(pub.PUBLIC_FILES.includes('assets/seien/pieces/' + f), f));
  assert.ok(pub.SHARED_PUBLIC_MODULES.test('js/seien-characters.js'));
});

test('PC-03 見本の編成のキャラクターはすべて表にある。武器種・元素で駒が決まる（基本の駒は全員が無料）', () => {
  const s = fresh();
  for (const id of Object.keys(s.people)) for (const pt of s.people[id].parties || []) for (const n of pt.members) if (n) assert.ok(C.charOf(n), id + ':' + n);
  assert.deepEqual(C.charOf('タルタリヤ'), { name: 'タルタリヤ', el: 'hydro', weapon: 'bow' });
  assert.equal(C.charOf('ベネット').weapon, 'sword'); assert.equal(C.charOf('香菱').weapon, 'polearm');
  assert.doesNotMatch(read('js/seien-app.js'), /piece[^\n]*(premium|paid|isPremium|owned)/i);
});

test('PC-04 原神向けの標準の並び：私について → 私の旅（ゲーム情報・編成・戦闘スタイル）→ 交流について。既存の人の並びは変えない', () => {
  assert.deepEqual(C.BLOCK_IDS.slice(0, 8), ['about', 'likes', 'values', 'journey', 'party', 'battle', 'playstyle', 'welcome']);
  let s = fresh();
  const r = C.applyStarter(s, 'B', 'B', 'game'); assert.equal(r.ok, true);
  assert.deepEqual(r.state.people.B.blocks.slice(0, 6).map((b) => b.id), ['about', 'likes', 'journey', 'party', 'battle', 'welcome']);
  // 推し活の見本（ひより）は本人の並び（自己紹介の次に交流について）のまま
  assert.equal(C.publicProfile(s, 'S9', null).blocks[1], 'welcome');
});

test('PC-05 「他の人からの見え方」の UID は本人として引かない。非公開・個別許可の番号は出さない', () => {
  let s = fresh();
  assert.equal(s.people.B.uidVis, 'self');
  assert.deepEqual(C.uidPreview(s, 'B', 'public'), { uid: null, note: '' });
  assert.deepEqual(C.uidPreview(s, 'B', 'connected'), { uid: null, note: '' });
  s = C.setUid(s, 'B', 'B', '800123456', 'chosen').state;
  assert.equal(C.uidPreview(s, 'B', 'public').uid, null);
  const c = C.uidPreview(s, 'B', 'connected'); assert.equal(c.uid, null); assert.ok(c.note);
  s = C.setUid(s, 'B', 'B', '800123456', 'public', true).state;
  assert.equal(C.uidPreview(s, 'B', 'public').uid, '800123456');
  // 一般公開でも、公開プロフィール（API・OGP・カード画像の元）には入らない
  assert.equal(JSON.stringify(C.publicProfile(s, 'B', null)).includes('800123456'), false);
  assert.equal(JSON.stringify(C.publicProfile(s, 'B', null, 'public')).includes('800123456'), false);
  const app = read('js/seien-app.js'); assert.match(app, /C\.uidPreview\(S, p\.id, UI\.previewAs\)/);
});

test('PC-06 ページで直した名前・ひとこと・推しは旅人カードの入力にも返る（v6.1：タグは双方向に連携しない）', () => {
  const tags = require('../js/traveler-data.js').TAG_GROUPS.flatMap((g) => g.tags);
  const card = { name: '朔', bio: 'old', tags: ['読書'], theme: 'night', sample: true };
  const out = C.profileToCard({ name: '朔（さく）', headline: 'のんびり。', oshi: ['a', 'b', 'c', 'd'], likes: ['世界探索', 'ゲーム内撮影', 'カフェ巡り', '雪の街'] }, card, tags);
  assert.equal(out.name, '朔（さく）'); assert.equal(out.bio, 'のんびり。'); assert.deepEqual(out.oshi, ['a', 'b', 'c']);
  assert.deepEqual(out.tags, ['読書'], 'v6.1：ページの好きなものでカードのタグを書き換えない');
  assert.equal(out.theme, 'night'); assert.equal(out.sample, false);
  // v6.1：往復してもページの好きなものへタグを書き戻さない
  assert.equal('likes' in C.cardToProfile(out), false);
});

test('PC-07 カード作成画面は、写真を選んでいる時は縮小画像を端末に残さない（画像はメモリ内だけ）', () => {
  const js = read('js/traveler-studio.js');
  assert.match(js, /if \(photo\) \{ localStorage\.removeItem\(PREVIEW_KEY\); return; \}/);
  assert.match(js, /if \(tier > 0 \|\| state\.sample \|\| !state\.name \|\| tryOn \|\| tryTheme\) return;/);
  assert.doesNotMatch(read('js/traveler-card.js'), /ed_traveler_card_preview_v1/);
});

test('PC-08 編集の道具は「編集」を押した時だけ。キャラクター選びは名前だけの一覧（駒は完成した編成の表示だけ）', () => {
  const app = read('js/seien-app.js');
  assert.match(app, /o\.tap = false;/);                       // 常に出る鉛筆はやめた
  assert.doesNotMatch(app, /class="tap-note"/);
  // v6.3（12/18 運営者の指示）：上部の鉛筆の案内（hero-edit）は見づらいためやめ、各欄の見出しの右に「編集」（旧：編集中だけ上部の道具）
  assert.doesNotMatch(app, /class="hero-edit"/); assert.match(app, /class="sec-ed" data-act="/);
  assert.match(app, /data-act="pslot"/); assert.match(app, /id="cpQ"/); assert.match(app, /data-cpel=/); assert.match(app, /data-act="pk-clear"/);
  const pf = app.slice(app.indexOf('function partyForm()'), app.indexOf('function partyRefresh()'));
  assert.doesNotMatch(pf, /piece\(/);                          // 選ぶ画面に駒を並べない
  assert.doesNotMatch(pf, /C\.WEAPONS/);                       // 武器種の文字も出さない
  assert.doesNotMatch(app, /function charPicker\(/);
});

test('PC-09 X 共有リンク（/t/:slug）の初期 HTML・OGP に UID は入らない。未公開の人は 404、本番ドメインは準備中', async () => {
  const { buildSharePage } = await import('../api/seien-share.mjs');
  const s = fresh(); const uids = Object.values(s.people).map((p) => p.uid).filter(Boolean);
  assert.ok(uids.length >= 1);
  for (const p of Object.values(s.people)) {
    if (!p.slug) continue;
    const o = buildSharePage({ slug: p.slug, origin: 'https://example.test', appEnv: 'preview' });
    for (const u of uids) assert.equal(o.html.includes(u), false, p.slug);
    if (o.status === 200) assert.match(o.html, /og:image/);
  }
  assert.equal(buildSharePage({ slug: 'n', origin: 'https://example.test', appEnv: 'preview' }).status, 404);
  assert.equal(buildSharePage({ slug: 'toru', origin: 'https://example.test', appEnv: 'production' }).status, 404);
});

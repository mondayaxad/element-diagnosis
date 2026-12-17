// 星縁（仮）第1段階：個人ページ（見た目のプリセット・自由ブロック・はじめ方・画像の上限・傾向の指標・理解を深める相性）
// 文字と素材 ID だけを持つ。動画は外部リンクのみ。傾向は 1〜5 の段階だけで、生回答・数値は配らない。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const C = require('../js/seien-core.js');
const Eti = require('../js/seien-eti.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const store = require('../assets/seien/eti-demo.json');
const fresh = () => C.initialState(demo, { sessionId: 't', profiles });
const tinyJpeg = (kb) => 'data:image/jpeg;base64,' + Buffer.alloc(kb * 1024, 1).toString('base64');

test('PG-01 見た目は限られたプリセットだけ。不正な値・他人のページは拒否', () => {
  let s = fresh();
  // 第29回：テーマは夜紺・白銀・元素カラーの3つだけ。旧テーマは選べない（保存済みは読み込み時に置き換え）
  assert.deepEqual(Object.keys(C.DESIGN_OPTIONS.theme), ['night', 'silver', 'element']);
  let r = C.setDesign(s, 'B', 'B', { theme: 'silver', font: 'gothic' });
  assert.equal(r.ok, true); assert.equal(r.state.people.B.design.theme, 'silver'); assert.equal(r.state.people.B.design.font, 'gothic');
  assert.equal(C.setDesign(s, 'B', 'B', { theme: 'neon' }).error, 'design');
  assert.equal(C.setDesign(s, 'B', 'B', { theme: 'pastel' }).error, 'design');
  assert.equal(C.setDesign(s, 'B', 'B', { theme: 'silver', cover: 'video' }).error, 'design');
  assert.equal(C.setDesign(s, 'A', 'B', { theme: 'silver' }).error, 'forbidden');
  // 保存データの不正値は既定に戻す
  assert.deepEqual(C.cleanDesign({ theme: 'x', align: 'left', css: 'body{}' }), Object.assign({}, C.DEFAULT_DESIGN, { align: 'left' }));
});

test('PG-02 ブロックの追加・更新・削除。任意の位置に入れられ、必須項目はない。空のブロックは公開側に出ない', () => {
  let s = fresh();
  const before = s.people.B.blocks.length;
  let r = C.addBlock(s, 'B', 'B', 'text', 0);
  assert.equal(r.ok, true); s = r.state;
  assert.equal(s.people.B.blocks.length, before + 1);
  assert.equal(s.people.B.blocks[1].id, r.block);
  const cid = r.block;
  assert.equal(C.publicProfile(s, 'B', 'A').custom[cid], undefined, '空のブロックは配らない');
  r = C.updateBlock(s, 'B', 'B', cid, { title: 'メモ', body: '一行目\n\n\n\n二行目<script>' });
  assert.equal(r.ok, true); s = r.state;
  assert.equal(s.people.B.custom[cid].body, '一行目\n\n二行目<script>');   // 改行は保つ（表示時にエスケープ）
  assert.ok(C.publicProfile(s, 'B', 'A').custom[cid]);
  assert.equal(C.addBlock(s, 'B', 'B', 'iframe').error, 'kind');
  assert.equal(C.updateBlock(s, 'A', 'B', cid, { body: 'x' }).error, 'forbidden');
  r = C.removeBlock(s, 'B', 'B', cid); s = r.state;
  assert.equal(s.people.B.custom[cid], undefined);
  assert.ok(!s.people.B.blocks.some((b) => b.id === cid));
  // 上限
  for (let i = 0; i < C.BLOCK_LIMITS.blocks; i++) s = C.addBlock(s, 'B', 'B', 'divider').state;
  assert.equal(C.addBlock(s, 'B', 'B', 'divider').error, 'block_count');
});

test('PG-03 リンクと動画は https の外部リンクだけ（埋め込みなし）。対応外のサービスは「リンク」表示', () => {
  assert.equal(C.cleanUrl('https://example.com/a'), 'https://example.com/a');
  for (const u of ['http://example.com', 'javascript:alert(1)', 'https://exa mple.com', 'data:text/html,x', 'https://' + 'a'.repeat(300) + '.com']) assert.equal(C.cleanUrl(u), '', u);
  assert.equal(C.videoPlatform('https://www.youtube.com/watch?v=x'), 'YouTube');
  assert.equal(C.videoPlatform('https://evil-youtube.com/x'), '');
  let s = fresh(); const r = C.addBlock(s, 'B', 'B', 'video'); s = r.state;
  const b = C.updateBlock(s, 'B', 'B', r.block, { items: [{ label: 'a', url: 'https://youtu.be/x' }, { label: 'b', url: 'https://example.com/v' }, { label: 'c', url: 'http://youtu.be/y' }] }).block;
  assert.deepEqual(b.items.map((x) => x.url), ['https://youtu.be/x', 'https://example.com/v']);   // http は落とす
  assert.deepEqual(b.items.map((x) => x.platform), ['YouTube', 'リンク']);                        // 対応外は「リンク」として外部へ
  assert.ok(!('embed' in b) && !('html' in b));
});

test('PG-04 画像は端末で縮めた data URI だけ。1枚・合計・枚数の上限を守り、使わなくなった素材は消す', () => {
  let s = fresh();
  assert.equal(C.addMedia(s, 'B', 'B', 'https://example.com/a.jpg').error, 'image');
  assert.equal(C.addMedia(s, 'B', 'B', tinyJpeg(C.MEDIA_LIMITS.imageKB + 5)).error, 'image');
  assert.equal(C.addMedia(s, 'B', 'B', tinyJpeg(C.MEDIA_LIMITS.avatarKB + 5), 'avatar').error, 'image');
  let r = C.addMedia(s, 'B', 'B', tinyJpeg(20)); assert.equal(r.ok, true); s = r.state;
  const mid = r.media;
  const x = C.addBlock(s, 'B', 'B', 'image'); s = x.state;
  s = C.updateBlock(s, 'B', 'B', x.block, { media: mid }).state;
  assert.ok(s.people.B.media[mid]);
  s = C.updateBlock(s, 'B', 'B', x.block, { media: '' }).state;
  assert.equal(s.people.B.media[mid], undefined, '参照のない素材は消える');
  // 合計の上限
  let t = fresh(), n = 0;
  for (let i = 0; i < 20; i++) { const q = C.addMedia(t, 'B', 'B', tinyJpeg(C.MEDIA_LIMITS.imageKB - 10)); if (!q.ok) { assert.ok(['storage', 'image_count'].includes(q.error)); break; } t = q.state; n++; }
  assert.ok(n * (C.MEDIA_LIMITS.imageKB - 10) <= C.MEDIA_LIMITS.totalKB + 1);
});

test('PG-05 はじめ方は並び（と表紙）だけを当てはめ、書いた内容は消さない。テーマは変えない（第29回）', () => {
  let s = fresh();
  const about = s.people.B.about;
  for (const k of ['game', 'oshi', 'creator']) {
    const r = C.applyStarter(s, 'B', 'B', k); assert.equal(r.ok, true, k);
    const p = r.state.people.B;
    assert.deepEqual(p.design, Object.assign({}, C.DEFAULT_DESIGN, { cover: C.STARTERS[k].design.cover }));
    assert.equal(p.about, about);
    for (const t of C.STARTERS[k].templates) assert.ok(Object.values(p.custom).some((b) => b.template === t), k + ':' + t);
  }
  // 二度当てても重複しない
  let t = C.applyStarter(s, 'B', 'B', 'oshi').state; const n = Object.keys(t.people.B.custom).length;
  t = C.applyStarter(t, 'B', 'B', 'oshi').state; assert.equal(Object.keys(t.people.B.custom).length, n);
});

test('PG-06 見本の3人は同じ仕組みで、見た目がはっきり違う', () => {
  const s = fresh();
  const pages = ['S6', 'S9', 'S10'].map((id) => C.publicProfile(s, id, null));
  for (const p of pages) assert.ok(p && Object.keys(p.custom).length >= 3, p && p.id);
  const sig = pages.map((p) => [p.design.theme, p.design.font, p.design.cover, p.design.frame].join('/'));
  assert.equal(new Set(sig).size, 3);
  assert.equal(new Set(pages.map((p) => p.design.theme)).size, 3);
  assert.equal(new Set(pages.map((p) => p.design.cover)).size, 3);
  // 画像は自作の同梱素材だけ（外部 URL なし）
  const txt = JSON.stringify(pages);
  assert.ok(!/https?:\/\/[^"]+\.(jpe?g|png|webp|gif)/.test(txt));
  for (const m of txt.match(/assets\/seien\/media\/[a-z0-9-]+\.jpg/g) || []) assert.ok(fs.existsSync(m), m);
});

test('PG-07 傾向の指標は 1〜5 の段階だけ。生回答・数値を配らず、言葉は ETI 側の定義と一致', () => {
  assert.deepEqual(C.PARAM_KEYS, Eti.PARAMS.map((x) => x.key));
  for (const x of Eti.PARAMS) assert.deepEqual([x.left, x.right], [C.PARAM_DEF[x.key].left, C.PARAM_DEF[x.key].right]);
  assert.ok(!Eti.PARAMS.some((x) => x.key === 'N'), '情緒の揺れやすさは扱わない');
  for (const [id, rec] of Object.entries(store.people)) {
    if (!rec.params) continue;
    for (const [k, v] of Object.entries(rec.params)) assert.ok(Number.isInteger(v) && v >= 1 && v <= 5, id + k);
  }
  const raw = JSON.stringify(store);
  assert.ok(!/"(answers|scores|raw|personality|style|values)"\s*:\s*[\[{]/.test(raw));
});

test('PG-08 傾向は本人が選んだ項目だけ公開。本人は全項目（公開の印つき）', () => {
  let s = fresh();
  const others = C.paramsFor(s, store, 'A', 'S6').map((x) => x.key);
  // 第12回：5つの傾向（社交性・好奇心・計画性・協調性・思考スタイル）。本人が外した項目だけ出さない
  assert.deepEqual(others, ['E', 'O', 'C', 'A', 'THINK']);
  assert.ok(C.paramsFor(s, store, 'A', 'S6').every((x) => Object.keys(x).join() === 'key,level,public'));
  const own = C.paramsFor(s, store, 'B', 'B');
  assert.equal(own.length, 5);
  s = C.setParamPublic(s, 'B', 'B', 'O', false).state;
  assert.ok(!C.paramsFor(s, store, 'A', 'B').some((x) => x.key === 'O'));
  assert.equal(C.setParamPublic(s, 'A', 'B', 'O', true).error, 'forbidden');
  assert.equal(C.setParamPublic(s, 'B', 'B', 'N', true).error, 'kind');
  // 診断タイプを公開していなければ傾向も出さない
  s.eti.people.S6.consent.show = false;
  assert.deepEqual(C.paramsFor(s, store, 'A', 'S6'), []);
});

test('PG-09 傾向の比較は双方が許可した時だけ。向き（共通・違い）だけを返し、段階は返さない', () => {
  let s = fresh();
  const r = C.paramCompare(s, store, 'B', 'S9');
  assert.equal(r.ok, true); assert.equal(r.available, true);
  assert.ok(r.common.length <= 3 && r.diff.length <= 3);
  assert.ok(!/level/.test(JSON.stringify(r)));
  s.eti.people.S9.consent.match = false;
  assert.equal(C.paramCompare(s, store, 'B', 'S9').missing, 'subject_consent');
  s = fresh(); s.eti.people.B.consent.match = false;
  assert.equal(C.paramCompare(s, store, 'B', 'S9').missing, 'self_consent');
  assert.equal(C.paramCompare(fresh(), store, 'B', 'B').ok, false);
});

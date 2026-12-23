// 星縁（仮）交流デモの中核（js/seien-core.js）。朝の5分デモ（03_QA.md）の流れと、納品前の追加確認を状態だけで確かめる
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/seien-core.js');
const demo = require('../assets/seien/demo.json');
const fresh = () => C.initialState(demo, { sessionId: 't' });

test('公開プロフィール：年齢・性別は出さない。一覧解除でも URL からは読める', () => {
  let s = fresh();
  const p = C.publicProfile(s, 'A');
  assert.equal(p.name, 'Aster');
  assert.ok(!('age' in p) && !('gender' in p));
  assert.ok(!JSON.stringify(p).includes('20代後半'));
  assert.deepEqual(C.searchByLike(s, '世界探索', 'B').map((x) => x.id), ['A']);
  s = C.setOwnerFlags(s, 'A', 'A', { listed: false }).state;
  assert.deepEqual(C.searchByLike(s, '世界探索', 'B'), []);
  assert.ok(C.publicProfile(s, 'A'));
  s = C.setOwnerFlags(s, 'A', 'A', { published: false }).state;
  assert.equal(C.publicProfile(s, 'A'), null);
  assert.equal(C.setOwnerFlags(s, 'B', 'A', { published: true }).ok, false, '他人は編集できない');
});

test('公開内容の変更で版が上がる', () => {
  let s = fresh();
  const v = s.people.A.publicVersion;
  s = C.setOwnerFlags(s, 'A', 'A', { bio: '景色を撮るのが好きです。' }).state;
  assert.equal(s.people.A.publicVersion, v + 1);
});

test('無料相性：共通点・理由・誘い方を1件ずつ。% は出さない。同意が無い相手には診断由来を作らない', () => {
  const s = fresh();
  const c = C.freeCompat(s, 'B', 'A');
  assert.ok(c.consent);
  assert.deepEqual(c.items.map((i) => i.label), ['共通点', '理由', '誘い方']);
  assert.equal(c.overlap, '21:00〜22:00');
  assert.ok(!/%|％/.test(JSON.stringify(c)));
  const n = C.freeCompat(s, 'B', 'C');
  assert.equal(n.consent, false);
  assert.deepEqual(n.items, []);
  assert.equal(n.starter.kind, 'like');
  assert.equal(C.quote(s, 'B', 'C').ok, false);
});

test('有料相性：購入前の表示、二重押し、通知の重複、金額違い、キャンセル、既購入', () => {
  let s = fresh();
  const q = C.quote(s, 'B', 'A');
  assert.equal(q.totalJPY, 500); assert.equal(q.buyer, '澪'); assert.equal(q.subject, 'Aster');
  let r = C.startPurchase(s, 'B', 'A', 'op1'); s = r.state; const id = r.purchase.id;
  r = C.startPurchase(s, 'B', 'A', 'op1'); assert.ok(r.pending); assert.equal(s.purchases.length, 1);
  assert.equal(C.readReport(s, 'B', id).error, 'pending');
  assert.equal(C.confirmPayment(s, id, 'evt0', 499).error, 'amount_mismatch');
  r = C.confirmPayment(s, id, 'evt1', 500); s = r.state; assert.equal(r.purchase.status, 'paid');
  r = C.confirmPayment(s, id, 'evt1', 500); assert.ok(r.duplicate);
  r = C.startPurchase(s, 'B', 'A', 'op2'); assert.ok(r.already);
  const rep = C.readReport(s, 'B', id);
  assert.ok(rep.ok); assert.match(rep.report.invite, /世界探索/);
  assert.equal(C.readReport(s, 'C', id).error, 'forbidden', '第三者は読めない');
  assert.equal(C.readReport(s, 'A', id).error, 'forbidden', '相手も購入者でなければ読めない');
  // 撤回後は本文を配信しない
  const w = C.setOwnerFlags(s, 'A', 'A', { compatibilityConsent: false }).state;
  assert.equal(C.readReport(w, 'B', id).error, 'withdrawn');
  // キャンセル
  let t = fresh(); const p2 = C.startPurchase(t, 'A', 'B', 'x').purchase; t = C.startPurchase(t, 'A', 'B', 'x').state;
  t = C.startPurchase(fresh(), 'A', 'B', 'x').state;
  assert.equal(C.cancelPurchase(t, p2.id, 'B').ok, false);
  t = C.cancelPurchase(t, p2.id, 'A').state;
  assert.equal(C.confirmPayment(t, p2.id, 'e', 500).error, 'canceled');
});

test('ハート：1日10回、同じ相手への連打は数えない', () => {
  let s = fresh();
  s = C.sendHeart(s, 'B', 'A', 'd').state;
  const r = C.sendHeart(s, 'B', 'A', 'd'); assert.ok(r.duplicate);
  s.heartDailyLimit = 1;
  assert.equal(C.sendHeart(s, 'B', 'C', 'd').error, 'limit');
});

test('スター（第2段階の残高制）：新規は残高から、返信は無料、連打・複数タブで負にならない。成立', () => {
  let s = C.setPhase2Preview(fresh(), true).state;
  assert.equal(C.sendStar(s, 'A', 'B').error, 'no_stars', 'Aster は残高0');
  let r = C.sendStar(s, 'B', 'A', 'tabA'); s = r.state; assert.equal(s.stars.B, 0);
  r = C.sendStar(s, 'B', 'A', 'tabB'); assert.ok(r.duplicate); assert.equal(r.state.stars.B, 0);
  r = C.sendStar(s, 'B', 'C', 'tabC'); assert.equal(r.error, 'no_stars');
  r = C.sendStar(s, 'A', 'B', 'reply'); s = r.state; assert.ok(r.reply); assert.ok(r.mutual); assert.equal(s.stars.A, 0);
  assert.deepEqual(C.inbox(s, 'A').connections, ['B']);
  assert.deepEqual(C.inbox(s, 'B').connections, ['A']);
});

test('相互開示：成立後・相手ごと・項目ごと。撤回で消える。第三者には出ない', () => {
  let s = fresh();
  assert.equal(C.grant(s, 'A', 'B', 'age').error, 'not_mutual');
  s = C.sendStar(s, 'B', 'A').state; s = C.sendStar(s, 'A', 'B').state;
  s = C.grant(s, 'A', 'B', 'age').state;
  assert.deepEqual(C.disclosedTo(s, 'B', 'A'), { age: '20代後半' });
  assert.deepEqual(C.disclosedTo(s, 'C', 'A'), {});
  assert.deepEqual(C.disclosedTo(s, 'A', 'B'), {}, '澪は許可していない');
  s = C.revoke(s, 'A', 'B', 'age').state;
  assert.deepEqual(C.disclosedTo(s, 'B', 'A'), {});
});

test('初マルチ：成立後に誘う、受信側だけが返答できる', () => {
  let s = fresh();
  assert.equal(C.sendInvite(s, 'B', 'A', { purpose: '世界探索', slot: '土曜 21:00' }).error, 'not_mutual');
  s = C.sendStar(s, 'B', 'A').state; s = C.sendStar(s, 'A', 'B').state;
  let r = C.sendInvite(s, 'B', 'A', { purpose: '世界探索', slot: '土曜 21:00', vc: 'VCなし' }, 'i1'); s = r.state;
  assert.match(r.invite.message, /土曜 21:00ごろ、VCなしで世界探索/);
  assert.equal(C.replyInvite(s, 'C', r.invite.id, 'join').ok, false);
  s = C.replyInvite(s, 'A', r.invite.id, 'join').state;
  assert.equal(C.inbox(s, 'B').invitesSent[0].reply, 'join');
});

test('朝の5分デモの流れが一続きで通る', () => {
  let s = fresh();
  assert.ok(C.searchByLike(s, '世界探索', 'B').some((p) => p.name === 'Aster'));
  let r = C.startPurchase(s, 'B', 'A', 'buy'); s = C.confirmPayment(r.state, r.purchase.id, 'evt', 500).state;
  assert.ok(C.startPurchase(s, 'B', 'A', 'buy2').already);
  s = C.sendHeart(s, 'B', 'A', 'd').state; s = C.sendStar(s, 'B', 'A').state; s = C.sendStar(s, 'A', 'B').state;
  s = C.grant(s, 'A', 'B', 'age').state;
  s = C.sendInvite(s, 'B', 'A', { purpose: '世界探索', slot: '週末 21:00' }).state;
  s = C.replyInvite(s, 'A', s.invites[0].id, 'join').state;
  assert.equal(C.readReport(s, 'C', r.purchase.id).ok, false);
  assert.deepEqual(C.disclosedTo(s, 'C', 'A'), {});
});

test('公開ページ /t/:slug：固有の OGP、年齢は出さない、未公開・不正は 404、本番は準備中', async () => {
  const { buildSharePage } = await import('../api/seien-share.mjs');
  const fs = require('node:fs');
  const { renderSeienShell } = await import('../lib/seien-page.mjs');
  assert.equal(fs.readFileSync(require.resolve('../seien.html'), 'utf8'), renderSeienShell(), 'seien.html は scripts/build-seien-html.mjs で作り直す');
  const ok = buildSharePage({ slug: 'aster', origin: 'https://x.example', appEnv: 'preview' });
  assert.equal(ok.status, 200);
  assert.match(ok.html, /og:description" content="景色のいい場所で立ち止まる旅を。 代表の好み/);
  assert.match(ok.html, /<meta property="og:image" content="https:\/\/x\.example\/assets\/seien\/card-aster\.jpg\?v=1">/);
  assert.match(ok.html, /og:url" content="https:\/\/x\.example\/t\/aster"/);
  assert.match(ok.html, /data-start="aster"/);
  assert.match(ok.html, /noindex, nofollow/);
  assert.ok(!ok.html.includes('20代'));
  assert.equal(buildSharePage({ slug: '../x', origin: '', appEnv: 'preview' }).status, 404);
  assert.equal(buildSharePage({ slug: 'nobody', origin: '', appEnv: 'preview' }).status, 404);
  assert.equal(buildSharePage({ slug: 'aster', origin: '', appEnv: 'production' }).status, 404);
});

test('ログイン後の戻り：マイページで印がある時だけ /seien へ戻す。本番ドメインでは動かない', () => {
  const fs = require('node:fs');
  const my = fs.readFileSync(require.resolve('../mypage.html'), 'utf8');
  assert.match(my, /<script src="diagnosis-save\.js"><\/script>\n<script src="js\/seien-return\.js"><\/script>/);
  const r = fs.readFileSync(require.resolve('../js/seien-return.js'), 'utf8');
  assert.match(r, /getItem\('seien_return'\)/);
  assert.match(r, /element-diagnosis-five\.vercel\.app/);
  const app = fs.readFileSync(require.resolve('../js/seien-app.js'), 'utf8');
  // スターコネクト（実データ）：#/realpair/<注文ID> の閲覧と、旗がある時の本人のデータ（liveApi）だけ /api/starconnect を使う。デモの状態は送らない
  assert.doesNotMatch(app, /\bfetch\s*\((?!'\/assets\/seien\/' \+ n \+ '\.json'\)|'\/api\/starconnect\?op=pair-view'|'\/api\/starconnect\?op=' \+ op,)/, 'デモの固定データ以外は送受信しない（実データの画面を除く）');
  assert.equal((app.match(/\bfetch\s*\('\/api\/starconnect/g) || []).length, 2);
  assert.match(app, /var LIVE = \{ on: SC_ON && !STANDALONE,/, '本人のデータで動くのは旗がある時だけ（単体版は動かない）');
  assert.match(app, /function load\(\) \{\n    if \(LIVE\.on\) return S;/, '旗がある時はデモの保存（localStorage）を読まない');
  assert.match(app, /function save\(\) \{ if \(LIVE\.on\) return;/, '旗がある時はデモの保存（localStorage）に書かない');
  const ops = [...app.matchAll(/liveApi\('([a-z-]+)'/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(ops)].sort(), ['apply', 'media-put', 'mod-act', 'mod-list', 'page-report', 'pair-buy', 'pair-confirm', 'pair-list', 'pair-quote', 'reactions', 'report-accept', 'report-buy', 'report-confirm', 'report-quote', 'report-view', 'save', 'state', 'x-appeal'], 'サーバーへ送る操作の種類（12/23：ページの通報 page-report・異議 x-appeal・運営 mod-*、相手の解析レポート report-* を追加。v6.2：公開の人数 reactions、つながり v2：自分のレポートと支払い途中の一覧 pair-list を追加）');
  assert.match(app, /body: JSON\.stringify\(\{ orderId: orderId \}\)/, '送るのは注文IDだけ');
  assert.match(app, /\['demo', 'profiles', 'eti-demo', 'pair-demo'\]\.map\(function \(n\) \{ return fetch\('\/assets\/seien\/' \+ n \+ '\.json'\)/, '読むのは固定の4ファイルだけ（第15回で相性解析の見本を追加）');
});

const profiles = require('../assets/seien/profiles.json');
const rich = () => C.initialState(demo, { sessionId: 't', profiles });

test('プロフィール項目（仮）：公開範囲ごとに出し分ける。つながると「つながった人だけ」も見える。UID・性別は出さない', () => {
  let s = rich();
  const pub = C.publicProfile(s, 'B');
  assert.equal(pub.headline, '寄り道しながら、のんびり。');
  assert.ok(!('worldLevel' in pub) && !('holiday' in pub), 'つながった人だけの項目は公開側に出ない');
  assert.deepEqual(pub.hidden.sort(), ['holiday', 'worldLevel']);
  assert.ok(!JSON.stringify(pub).includes('8xx') && !JSON.stringify(pub).includes('女性'));
  assert.equal(C.publicProfile(s, 'C').diagnosis, null, '同意していない診断の紹介は出さない');
  assert.ok(C.publicProfile(s, 'A').diagnosis.summary);
  s = C.sendStar(s, 'B', 'A').state; s = C.sendStar(s, 'A', 'B').state;
  const con = C.publicProfile(s, 'B', 'A');
  assert.equal(con.relation, 'connected'); assert.equal(con.worldLevel, '8');
  assert.equal(C.publicProfile(s, 'B', 'C').worldLevel, undefined, '第三者には出ない');
  assert.equal(C.publicProfile(s, 'B', 'B').holiday, '14:00–22:00', '本人は全部見える');
  assert.equal(C.publicProfile(s, 'B', 'B', 'public').holiday, undefined, '本人の「他人からの見え方」');
});

test('おすすめ：見本も含めて並ぶ。絞り込みは条件どおり。自分・非掲載は出ない', () => {
  let s = rich();
  const all = C.recommend(s, 'B');
  assert.ok(all.length >= 6);
  assert.ok(all.every((r) => r.profile.id !== 'B'));
  assert.ok(all.slice(0, 3).some((r) => r.profile.id === 'A'), 'Aster は上位');
  for (let i = 1; i < all.length; i++) assert.ok(all[i - 1].points.length >= all[i].points.length - 1, '共通点の多い順');
  assert.ok(all.find((r) => r.profile.id === 'A').points.some((p) => p.kind === 'time'));
  assert.ok(C.recommend(s, 'B', ['novc']).every((r) => /なし|任意/.test(r.profile.vc)));
  assert.ok(C.recommend(s, 'B', ['consent']).every((r) => r.profile.id !== 'C' && r.profile.id !== 'S4'));
  s = C.setOwnerFlags(s, 'A', 'A', { listed: false }).state;
  assert.ok(!C.recommend(s, 'B').some((r) => r.profile.id === 'A'));
});

test('好みカード：参加・外す（代表は外せない）、人数。足あと（自分は残らない・1日1回）', () => {
  let s = rich();
  const n = C.likeCount(s, 'カフェ巡り');
  s = C.toggleLike(s, 'A', 'カフェ巡り').state;
  assert.equal(C.likeCount(s, 'カフェ巡り'), n + 1);
  assert.equal(C.toggleLike(s, 'A', '世界探索').error, 'featured');
  s = C.recordVisit(s, 'B', 'A', 'd').state;
  assert.ok(C.recordVisit(s, 'B', 'A', 'd').duplicate);
  assert.equal(C.recordVisit(s, 'A', 'A', 'd').ok, false);
  assert.deepEqual(C.footprints(s, 'A').map((v) => v.from), ['B']);
});

test('プロフィール編集：本人だけ・整形・ブロック順と表示・公開範囲・充実度', () => {
  let s = rich();
  assert.equal(C.setProfile(s, 'B', 'A', { headline: 'x' }).ok, false);
  const r = C.setProfile(s, 'A', 'A', {
    headline: '  新しいひとこと\u0000  ', playstyle: ['探索', '不正な値', '探索'],
    blocks: [{ id: 'links', show: true }, { id: 'about', show: false }, { id: 'evil' }],
    visibility: { gallery: 'connected', ar: 'everyone' }, links: [{ kind: 'javascript', label: 'L', handle: 'h' }],
  }, profiles.options);
  s = r.state;
  const A = s.people.A;
  assert.equal(A.headline, '新しいひとこと');
  assert.deepEqual(A.playstyle, ['探索']);
  assert.deepEqual(A.blocks.map((b) => b.id), ['links', 'about', 'likes', 'values', 'journey', 'party', 'battle', 'playstyle', 'welcome', 'gallery', 'works', 'eti', 'diagnosis']);
  assert.deepEqual(C.publicProfile(s, 'A').blocks, ['links']);
  assert.equal(A.visibility.gallery, 'connected'); assert.equal(A.visibility.ar, 'public');
  assert.equal(A.links[0].kind, 'other');
  assert.deepEqual(C.publicProfile(s, 'A').gallery, []);
  const c = C.completeness(rich(), 'C');
  assert.ok(c.done < c.total && c.missing.includes('ギャラリー'));
});

test('旅人を探す：好きな元素と診断の元素は別。性格タイプは同意して公開している人だけ。未登録でも探せる', () => {
  const s = rich();
  const names = (r) => r.map((x) => x.profile.name).sort();
  assert.deepEqual(names(C.searchTravelers(s, 'B', { favElement: 'hydro' })), ['ひより', '湊', '灯']);
  assert.deepEqual(names(C.searchTravelers(s, 'B', { diagElement: 'hydro' })), ['ひより', '灯']);
  assert.deepEqual(names(C.searchTravelers(s, 'B', { diagElement: 'cryo' })), ['湊', '透']);
  assert.deepEqual(names(C.searchTravelers(s, 'B', { type: 'ANSW' })), ['Aster']);
  assert.deepEqual(C.searchTravelers(s, 'A', { type: 'ELCM' }), [], '同意していない紫苑のタイプでは探せない');
  assert.deepEqual(C.searchTravelers(s, 'A', { type: 'GEPL' }), [], '同意していない見本も同じ');
  const guest = C.searchTravelers(s, null, { like: '世界探索' });
  assert.ok(guest.length >= 3 && guest.every((x) => x.points.length === 0));
  assert.ok(!JSON.stringify(guest).includes('20代'));
  const w = C.setProfile(s, 'A', 'A', { works: [{ kind: 'bad', title: '  作品\u0000 ', note: 'n' }, { title: '' }] }, profiles.options).state.people.A.works;
  assert.deepEqual(w, [{ kind: 'other', title: '作品', note: 'n' }]);
});

test('画像の容量：ギャラリーは3枚まで（運営者の指示で6枚から変更）・1枚150KBまで・JPEG/WebP だけ（PNG・外部 URL は不可）', () => {
  const s = rich();
  const jpg = (kb) => 'data:image/jpeg;base64,' + Buffer.alloc(kb * 1024).toString('base64');
  const ok = C.setProfile(s, 'A', 'A', { gallery: [{ src: jpg(140), caption: '夜景' }, { src: '/assets/backgrounds/quiet-starry-lake.jpg', caption: '湖' }] }, profiles.options);
  assert.ok(ok.ok); assert.equal(ok.state.people.A.gallery.length, 2);
  assert.equal(C.setProfile(s, 'A', 'A', { gallery: [{ src: jpg(151) }] }, profiles.options).error, 'image');
  assert.equal(C.setProfile(s, 'A', 'A', { gallery: [{ src: 'data:image/png;base64,' + Buffer.alloc(10).toString('base64') }] }, profiles.options).error, 'image');
  assert.equal(C.setProfile(s, 'A', 'A', { gallery: [{ src: 'https://example.com/a.jpg' }] }, profiles.options).error, 'image');
  assert.equal(C.setProfile(s, 'A', 'A', { gallery: [1, 2, 3, 4].map(() => ({ src: jpg(10) })) }, profiles.options).error, 'image_count');
  assert.ok(C.setProfile(s, 'A', 'A', { gallery: [1, 2, 3].map(() => ({ src: jpg(10) })) }, profiles.options).ok);
  // 合計の容量の上限は変えない（既存の画像と合わせて超える時は保存しない）
  const big = JSON.parse(JSON.stringify(s)); big.people.A.media = { m1: { src: jpg(140) }, m2: { src: jpg(140) }, m3: { src: jpg(140) } };
  assert.equal(C.setProfile(big, 'A', 'A', { gallery: [1, 2, 3].map(() => ({ src: jpg(140) })) }, profiles.options).error, 'storage');
  assert.equal(C.dataUriBytes(jpg(3)), 3 * 1024);
  assert.equal(C.LIMITS.perUserKB, 950);
});

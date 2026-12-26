'use strict';
// 第32回：つながり（今日の星縁・交流の記録・取り消し・旅の仲間）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const C = require('../js/seien-core.js');
const demo = require('../assets/seien/demo.json');
const profiles = require('../assets/seien/profiles.json');
const store = require('../assets/seien/eti-demo.json');
const fresh = () => C.initialState(demo, { sessionId: 't', profiles });
const read = (f) => fs.readFileSync(f, 'utf8');

test('R32-01 今日の星縁：一日一人。同じ日は同じ人（再読み込み・再計算でも変わらない）、日付が変わると更新', () => {
  let s = fresh();
  const a = C.dailyPick(s, store, 'B', '2026-12-11'); assert.ok(a.pick && a.pick.id); s = a.state;
  const b = C.dailyPick(s, store, 'B', '2026-12-11'); assert.equal(b.pick.id, a.pick.id); assert.equal(b.state, s, '同じ日は状態も変えない');
  const ids = new Set([a.pick.id]); let t = s;
  for (const d of ['2026-12-12', '2026-12-13']) { const r = C.dailyPick(t, store, 'B', d); t = r.state; if (r.pick) { assert.ok(!ids.has(r.pick.id), '直近の人は続けて出さない'); ids.add(r.pick.id); } }
  assert.ok(a.pick.headline && a.pick.line);
  assert.ok(!/%|確率|\d+点/.test(a.pick.headline + a.pick.line), '点数や確率は出さない');
});

test('R32-02 紹介しない人：旅の仲間・ブロック・ミュート・非掲載・紹介オフ・未成年（どちらか一方でも）', () => {
  const s = fresh();
  const comp = C.companionsOf(s, 'B').map((c) => c.id);
  comp.forEach((id) => assert.equal(C.pickEligible(s, 'B', id), false));
  const id = Object.keys(s.people).find((k) => k !== 'B' && C.pickEligible(s, 'B', k));
  assert.ok(id);
  const mod = (fn) => { const x = JSON.parse(JSON.stringify(s)); fn(x); return C.pickEligible(x, 'B', id); };
  assert.equal(mod((x) => { x.people[id].listed = false; }), false);
  assert.equal(mod((x) => { x.people[id].published = false; }), false);
  assert.equal(mod((x) => { x.people[id].recommend = false; }), false);
  assert.equal(mod((x) => { x.people[id].age = '10代'; }), false);
  assert.equal(mod((x) => { x.people.B.age = '10代'; }), false);
  const blk = C.block ? C.block(s, id, id, 'B') : null;
  if (blk && blk.ok) assert.equal(C.pickEligible(blk.state, 'B', id), false);
  // 紹介中の人がブロック等で対象外になったら、その日の紹介は取り下げる
  let t = C.dailyPick(s, store, 'B', '2026-12-11').state; const pid = t.dailyPicks.B.id;
  t = JSON.parse(JSON.stringify(t)); t.people[pid].recommend = false;
  assert.equal(C.dailyPick(t, store, 'B', '2026-12-11').pick, null);
});

test('R32-03 候補がいなければ紹介しない', () => {
  const s = JSON.parse(JSON.stringify(fresh()));
  Object.keys(s.people).forEach((k) => { if (k !== 'B') s.people[k].recommend = false; });
  const r = C.dailyPick(s, store, 'B', '2026-12-11');
  assert.equal(r.pick, null);
});

test('R32-04 紹介の設定：本人だけが変えられる。公開の変化としては扱わない', () => {
  const s = fresh();
  assert.equal(C.setRecommend(s, 'A', 'B', false).ok, false);
  const r = C.setOwnerFlags(s, 'B', 'B', { recommend: false }); assert.ok(r.ok); assert.equal(r.state.people.B.recommend, false);
});

test('R32-05 交流の記録：届いた・送ったの状態。送ったスターは「送信済み」（返事待ちとは言わない）、相互は旅の仲間', () => {
  let s = fresh();
  const other = Object.keys(s.people).find((k) => k !== 'A' && !C.isMutual(s, 'A', k) && !s.starTransfers.some((t) => (t.from === k && t.to === 'A') || (t.from === 'A' && t.to === k)));
  s = C.sendStar(s, 'A', other, 'op1').state;
  const out = C.reactionLog(s, 'A', 'star', 'out').find((x) => x.id === other);
  assert.equal(out.status, '送信済み'); assert.equal(out.canWithdraw, true);
  const inn = C.reactionLog(s, other, 'star', 'in').find((x) => x.id === 'A');
  assert.equal(inn.status, 'スターが届きました'); assert.equal(inn.canReply, true);
  s = C.sendStar(s, other, 'A', 'op2').state;
  const m = C.reactionLog(s, 'A', 'star', 'out').find((x) => x.id === other);
  assert.equal(m.status, '旅の仲間'); assert.equal(m.canWithdraw, false);
  assert.ok(C.companionsOf(s, 'A').some((c) => c.id === other && c.since));
  assert.ok(!JSON.stringify(C.reactionLog(s, 'A', 'star', 'out')).includes('返事待ち'));
});

test('R32-06 取り消し：記録を残して移す。旅の仲間になった後のスターは取り消せない。その日の回数は戻らない', () => {
  let s = fresh();
  const other = Object.keys(s.people).find((k) => k !== 'A' && !C.isMutual(s, 'A', k) && !s.starTransfers.some((t) => (t.from === k && t.to === 'A') || (t.from === 'A' && t.to === k)));
  const day = Object.keys(s).length && null;
  s = C.sendStar(s, 'A', other, 'op1').state;
  const sent = s.starTransfers.find((t) => t.from === 'A' && t.to === other);
  const before = C.starsSentToday(s, 'A', sent.day);
  const w = C.withdrawReaction(s, 'A', 'star', other); assert.ok(w.ok); s = w.state;
  assert.ok(!s.starTransfers.some((t) => t.from === 'A' && t.to === other));
  assert.ok(s.withdrawn.some((x) => x.kind === 'star' && x.from === 'A' && x.to === other && x.withdrawnAt));
  assert.equal(C.starsSentToday(s, 'A', sent.day), before, '回数は戻らない');
  assert.equal(C.reactionLog(s, other, 'star', 'in').some((x) => x.id === 'A'), false);
  const comp = C.companionsOf(fresh(), 'B')[0];
  assert.equal(C.withdrawReaction(fresh(), 'B', 'star', comp.id).error, 'mutual');
  assert.equal(C.withdrawReaction(fresh(), 'A', 'heart', 'A').ok, false);
  void day;
});

test('R32-07 ブロックした相手は交流の記録に出さない', () => {
  const s = fresh();
  const any = C.reactionLog(s, 'B', 'heart', 'in')[0]; assert.ok(any);
  const x = JSON.parse(JSON.stringify(s)); x.blocks = (x.blocks || []).concat([{ by: 'B', target: any.id }]);
  assert.equal(C.reactionLog(x, 'B', 'heart', 'in').some((r) => r.id === any.id), false);
});

// つながり v2（2026-12-23 の指示書）：1画面に並べる旧構成をやめ、今日の紹介／届いた反応／旅の仲間の3つに分けた
test('R32-08 画面：つながりは3つのタブ。説明は情報アイコンから。一覧に購入ボタン・点数は出さない', () => {
  const app = read('js/seien-app.js');
  const f = app.slice(app.indexOf('つながり v2（2026-12-23）'), app.indexOf('function todayKey()'));
  const i = (k) => f.indexOf(k);
  assert.ok(i("tab('intro', '今日の紹介')") > 0 && i("tab('intro'") < i("tab('react'") && i("tab('react'") < i("tab('mates'"));
  assert.ok(f.includes('data-act="conn-info"'));
  const page = f.slice(i('function connectPhase1()')); assert.ok(page.indexOf('meaningBox()') < page.indexOf('conn2'), '説明は一覧に置かない（未ログインの案内だけ）');
  const row = f.slice(i('function pairEntry(id)'), i('// 状態をサーバーに確かめる。'));
  assert.ok(row.includes('相性を確かめる') && !/購入[^・]*'/.test(row.replace(/^\s*\/\/.*$/gm, '')));
  assert.ok(!/\.score/.test(f)); assert.ok(!app.includes('conn-companions'));
  assert.ok(app.includes("'recommend', '今日の星縁で紹介される'"));
});

// 指示書 v3.0：色はページのテーマだけ・一覧に冒険ランクなどの表や未登録の注意書きを置かない（プロフィールには残す）
test('つながり：面・線・選択の色はテーマの配色だけで決まる／人柄を中心にし、プレイヤー情報の表は置かない', () => {
  const css = read('assets/seien/seien.css'), b = css.slice(css.indexOf('.conn2, .px { --cxc'), css.indexOf('.eti-cta {'));
  assert.deepEqual(b.split('\n').filter((l) => l.includes('--ac')), []);
  const app = read('js/seien-app.js'), f = app.slice(app.indexOf('つながり v2（2026-12-23）'), app.indexOf('function todayKey()'));
  for (const w of ['冒険ランク', '世界ランク', 'プレイ環境', 'まだ登録されていません', 'agShort', '未掲載']) assert.ok(!f.includes(w), w);
  assert.ok(app.includes('冒険ランク'), 'プロフィールの項目は残す');
});
test('人柄の紹介：違う分類から・登録順・重複なし・交流設定が優先・共通点は人柄から', () => {
  const s = fresh(), A = s.people.B, id = Object.keys(s.people).find((k) => C.pickEligible(s, 'B', k)), P = s.people[id];
  P.ptagsShow = true; P.ptags = ['絶景探し', '読書', '聞き上手', 'マイペース', '誠実第一', '少人数が好き', '飛び入り歓迎'];
  assert.deepEqual(C.personTags(P, 3), ['聞き上手', '誠実第一', '少人数が好き']); assert.deepEqual(C.personTags(P, 2, ['聞き上手']), ['マイペース', '誠実第一']);
  assert.deepEqual(C.personTags({ ptags: ['絶景探し'] }, 3), ['絶景探し']); assert.deepEqual(C.personTags({}, 3), []);
  P.welcome = { multi: 'solo', dm: 'no' }; assert.ok(!C.styleLines(P, 9).includes('飛び入り歓迎')); assert.equal(C.styleLines(P, 2)[0], 'DMは控えてほしい');
  A.ptags = ['読書', '聞き上手']; A.oshi = ['放浪者']; P.oshi = ['放浪者']; A.play = P.play = ['世界探索']; if (!P.blocks.some((b) => b.id === 'likes' && b.show)) P.blocks = P.blocks.filter((b) => b.id !== 'likes').concat({ id: 'likes', show: true });
  const v = C.personView(s, 'B', id); assert.deepEqual(v.common, ['聞き上手', '放浪者推し', '世界探索']); assert.ok(!v.tags.includes('聞き上手'));
  P.ptagsShow = false; assert.ok(!C.personView(s, 'B', id).common.includes('聞き上手'), '公開していないタグは理由に使わない');
});
test('話題のヒント：公開している共通点だけから。DMを控えたい人・共通点なし・非公開', () => {
  const s = fresh(), A = s.people.B, id = Object.keys(s.people).find((k) => C.pickEligible(s, 'B', k)), P = s.people[id];
  Object.assign(A, { ptags: ['少人数が好き'], ptagsShow: true, oshi: ['放浪者'], play: [], hours: '' }); Object.assign(P, { ptags: ['少人数が好き'], ptagsShow: true, oshi: ['放浪者'], play: [], hours: '', welcome: { dm: 'no' } }); P.blocks = P.blocks.filter((b) => b.id !== 'likes').concat({ id: 'likes', show: true });
  const h = C.talkHint(s, 'B', id); assert.deepEqual(h.facts, ['二人とも少人数で遊ぶのが好きです。', '二人とも放浪者推しです。']); assert.deepEqual(h.lines, ['放浪者推しなんですね！ 私も好きです。普段はどんな編成で遊んでいますか？']); assert.equal(h.dmNo, true);
  P.oshi = ['鍾離']; P.ptagsShow = false; assert.equal(C.talkHint(s, 'B', id), null, '重なりが無ければ作らない'); P.published = false; assert.equal(C.talkHint(s, 'B', id), null);
});
test('計測：GA4 へ送る名前と値は決めたものだけ。名前・ID・URL・自由な文は入らない／同じ操作を二重に送らない', () => {
  const e = (n, p) => C.sentEvent(C.eventPayload(n, p));
  assert.deepEqual(e('star_sent', { source: 'connect', kind: 'reason_taste', to: 'sc-abc', name: '澪' }), { name: 'sc_star_sent', params: { source: 'connect', kind: 'new' } });
  assert.deepEqual(e('x_contact_click', { source: 'https://x.com/mio' }), { name: 'sc_x_open', params: {} });
  for (const n of ['reaction_sent', 'mutual_star', 'contact_outbound', 'view_public_profile', 'intro_composed']) assert.equal(e(n, { source: 'connect' }), null, n);
  const app = read('js/seien-app.js'); assert.ok(app.includes("sc.src = '/js/ga.js'") && app.includes('n === name ? C.sentEvent(e)')); assert.ok(!read('lib/seien-page.mjs').includes('ga.js'), '共有ページの外枠には入れない');
});

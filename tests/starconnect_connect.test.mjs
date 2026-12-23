// つながり v2：紹介の選び方・反応の集計・サーバーが足した項目・画面（本物の API 処理＋メモリ上の DB＋偽の Stripe。実データではない）
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';
import { buildDist } from './support/build_dist.mjs';
const require = createRequire(import.meta.url);
const C = require('../js/seien-core.js');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

function world() {
  const s = C.initialState(require('../assets/seien/demo.json'), { sessionId: 't', me: 'B', profiles: require('../assets/seien/profiles.json') });
  return s;
}
test('今日の星縁：最大3人・同じ日は同じ人・対象外になった人の枠だけ埋める・翌日は未紹介の人を先に', () => {
  const s = world(), me = s.me;
  const a = C.dailyIntros(s, me, '2026-12-23', null, []);
  assert.ok(a.ids.length > 0 && a.ids.length <= 3); assert.equal(new Set(a.ids).size, a.ids.length); assert.ok(!a.ids.includes(me));
  assert.deepEqual(C.dailyIntros(s, me, '2026-12-23', a.hist, []).ids, a.ids);
  const x = JSON.parse(JSON.stringify(s)); x.people[a.ids[0]].published = false;
  const y = C.dailyIntros(x, me, '2026-12-23', a.hist, []); assert.deepEqual(y.ids.slice(-2), a.ids.slice(1), 'ほかの2人は同じ順のまま'); assert.ok(!y.ids.includes(a.ids[0])); assert.equal(new Set(y.ids).size, y.ids.length);
  assert.deepEqual(C.dailyIntros(x, me, '2026-12-23', y.hist, []).ids, y.ids, '埋めた後も固定');
  const b = C.dailyIntros(s, me, '2026-12-24', a.hist, []);
  const all = Object.keys(s.people).filter((id) => C.pickEligible(s, me, id));
  if (all.length >= a.ids.length + 2) assert.ok(!a.ids.includes(b.ids[0]));
  a.ids.forEach((id) => { const m = C.introMatch(s, me, id); assert.ok(m.reasons.length <= 3); });
});
// 指示書 v3.0 §7：架空の10人で、枠の役割・未入力の扱い・選びすぎの扱いを確かめる
test('今日の星縁：1人目は人柄・2人目は楽しみ方・3人目は新しい人。7日間は重ならない。0人なら作らない', () => {
  const base = world(), me = base.me, tpl = Object.keys(base.people).find((k) => C.pickEligible(base, me, k));
  const mk = (n, f) => { const s = JSON.parse(JSON.stringify(base)), A = s.people[me], src = s.people[tpl]; s.people = { [me]: A }; Object.assign(A, { ptags: [], ptagsShow: true, oshi: [], play: [], hours: '' });
    for (let i = 0; i < n; i++) { const p = s.people['x' + i] = JSON.parse(JSON.stringify(src)); Object.assign(p, { id: 'x' + i, slug: 'x-' + i, ptags: [], ptagsShow: true, oshi: [], play: [], hours: '', mood: null, welcome: {} }); if (!p.blocks.some((b) => b.id === 'likes' && b.show)) p.blocks = p.blocks.filter((b) => b.id !== 'likes').concat({ id: 'likes', show: true }); } if (f) f(s.people, A); return s; };
  const s = mk(10, (P, A) => { Object.assign(A, { ptags: ['少人数が好き', '聞き上手', '誠実第一'], oshi: ['放浪者'], play: ['ゲーム内撮影', '世界探索'], hours: '21:00–24:00' });
    P.x4.ptags = ['少人数が好き', '聞き上手', '誠実第一']; Object.assign(P.x7, { oshi: ['放浪者'], play: ['ゲーム内撮影', '世界探索'], hours: '22:00–24:00' }); });
  const a = C.dailyIntros(s, me, '2026-12-23', null, ['x2']); assert.deepEqual(a.ids, ['x4', 'x7', 'x2']);
  const seen = new Set(a.ids); let h = a.hist; for (const d of ['2026-12-24', '2026-12-25']) { const r = C.dailyIntros(s, me, d, h, []); r.ids.forEach((id) => { assert.ok(!seen.has(id), d); seen.add(id); }); h = r.hist; }
  assert.equal(C.dailyIntros(s, me, '2026-12-26', h, []).ids.length, 3, '候補が少なければ、また紹介する');
  assert.deepEqual(C.dailyIntros(mk(0), me, '2026-12-23', null, []).ids, []); assert.equal(C.dailyIntros(mk(1), me, '2026-12-23', null, []).ids.length, 1);
  const m = (f) => C.introMatch(mk(1, f), me, 'x0').score, all = C.PTAG_GROUPS.flatMap((g) => g.i.map((x) => x[1]));
  const one = m((P, A) => { A.oshi = P.x0.oshi = ['放浪者']; }), many = m((P, A) => { A.oshi = P.x0.oshi = ['放浪者', '鍾離']; A.play = P.x0.play = ['世界探索', 'ゲーム内撮影']; A.ptags = P.x0.ptags = ['聞き上手', 'マイペース', '誠実第一', '自由が好き', '少人数が好き', 'まずはリプから']; });
  assert.ok(one < 0.5 && many > one, '1つだけの一致で高くしない');
  const blank = m(() => {}), miss = m((P, A) => { A.oshi = ['放浪者']; P.x0.oshi = ['鍾離']; }); assert.ok(blank > miss, '未入力は合わない扱いにしない');
  const pick = m((P, A) => { A.ptags = ['聞き上手', 'マイペース']; P.x0.ptags = ['聞き上手', 'マイペース']; }), spam = m((P, A) => { A.ptags = ['聞き上手', 'マイペース']; P.x0.ptags = all; }); assert.ok(pick > spam, 'たくさん選んだ人が有利にならない');
  const hid = m((P, A) => { A.oshi = P.x0.oshi = ['放浪者', '鍾離']; P.x0.blocks = P.x0.blocks.filter((b) => b.id !== 'likes'); }); assert.ok(hid <= blank, '公開していない推しは使わない');
});
test('反応：相手ごとに1枚・件数は反応の数・ブロックした相手は出ない', () => {
  const s = world(), r = C.reactionCards(s, s.me, 'in', 'all');
  assert.equal(new Set(r.list.map((c) => c.id)).size, r.list.length); assert.equal(r.counts.all, r.counts.star + r.counts.heart);
  for (let i = 1; i < r.list.length; i++) assert.ok(r.list[i - 1].at >= r.list[i].at);
  if (r.list[0]) { const x = JSON.parse(JSON.stringify(s)); x.blocks.push({ by: s.me, target: r.list[0].id }); assert.ok(!C.reactionCards(x, s.me, 'in', 'all').list.some((c) => c.id === r.list[0].id)); }
});

test('原神で好きなこと：編集画面で選んだものが、ほかの会員に見え、共通点にも使われる。空にした人は出ない・非公開の人は渡さない', () => {
  const s = world(), me = s.me, id = Object.keys(s.people).find((k) => C.pickEligible(s, me, k));
  s.people[me].play = ['塵歌壺づくり']; s.people[id].play = ['塵歌壺づくり'];
  assert.deepEqual(C.publicProfile(s, id, me).play, ['塵歌壺づくり']); assert.deepEqual(C.publicProfile(s, id, null).play, ['塵歌壺づくり']);
  assert.ok(C.introMatch(s, me, id).reasons.includes('塵歌壺づくり'));
  s.people[id].play = []; assert.deepEqual(C.playOf(C.publicProfile(s, id, me)), []);
  s.people[id].published = false; assert.equal(C.publicProfile(s, id, me), null);
});

let built = null;
const run = (part) => { if (!built) { buildDist(); built = {}; ['a', 'b', 'c'].forEach((p) => { built[p] = new Promise((res, rej) => execFile('node', ['scripts/starconnect-connect-shot.mjs'], { cwd: ROOT, env: { ...process.env, PART: p }, timeout: 170000, maxBuffer: 1e7 }, (e, out) => (e && !out ? rej(e) : res(JSON.parse(out.trim().split('\n').pop()))))); }); } return built[part]; };

test('画面1：紹介・反応・仲間の表示、戻った時の復元、相性のシート、支払いを勝手に始めない', { timeout: 200000 }, async () => {
  const i = await run('a'); assert.equal(i.crash, undefined); assert.deepEqual(i.errs, []);
  assert.deepEqual(i.first, ['state', 'pair-list'], '最初の読み込みは二重にしない');
  assert.match(i.t1, /反応 5.*旅の仲間 3 今日の紹介.*@demo_rin プロフィール 性格の印象： クールな職人系 .*ふたりとも、放浪者推し 世界探索 · 夜中心.*を開く 共感 仲良くしたい ふたりの距離感、似ている？ 相性を確かめる 有料 1 \/ 3 次の旅人$/); assert.doesNotMatch(i.t1 + i.t2 + i.t3, /購入|冒険ランク|世界ランク|未掲載|まだ登録されていません/);
  assert.equal(i.xHref, 'https://x.com/demo_rin'); assert.notEqual(i.id1, i.id2); assert.equal(i.id2back, i.id2); assert.equal(i.id2reload, i.id2);
  assert.match(i.rowTab, /反応/); assert.equal(i.kindHeart, 2); assert.equal((i.out.match(/旅の仲間 (決済|相性)/g) || []).length, 3); assert.equal(i.dot, 1); assert.deepEqual(i.merged, ['仲良くしたい', '共感'], '同じ人のスターと共感は1枚');
  assert.equal(i.search, 1, '見出しの検索は置かない（旅の仲間のタブの中だけ）'); assert.match(i.none, /当てはまる旅の仲間はいません/); assert.deepEqual(i.hit, ['伊織']); assert.equal(i.cleared, 3);
  assert.match(i.t3, /レポート/); assert.match(i.t3, /決済状況/);
  assert.deepEqual(i.pairOps, ['pair-quote'], '開くだけでは状況の確認だけ'); assert.equal(i.payOps, 0);
  assert.match(i.s04, /二人の相性解析 .*あなた×水瀬さん 二人で遊ぶと、どんな役割？.*レポートの見本を読む 一度の購入で、二人が読めます 水瀬さんにも、水瀬さん視点のレポートが無料で届きます。受け取りは任意です。 買い切り · 自動更新なし 税込 1,000円 購入内容を確認する ここではまだ決済されません/);
  assert.equal(i.sampleHash, '#/pairsample'); assert.match(i.afterSample, /^二人の相性解析/); assert.equal(i.confirmHash, '#/pair/SLUG'); assert.match(i.confirm, /税込総額 1,000円/); assert.match(i.afterConfirm, /^二人の相性解析/);
  assert.deepEqual(i.closed, { sheet: 0, tab: 'cxt-react', focus: 'pair-open', hash: '#/connect', state: false }); assert.deepEqual(i.deviceBack, ['#/connect', 0, 'cxt-react']);
  assert.match(i.pend, /お支払いは、まだ完了していません/); assert.deepEqual(i.readHref, [true, true]); assert.deepEqual(i.readOps, ['pair-view']); assert.match(i.readBody, /あなたの視点のレポート/); assert.match(i.readBack, /旅の仲間/);
});
test('画面2：仲間になる前・送信の確定・失敗時に戻る・上限・非公開・空の状態・未診断', { timeout: 200000 }, async () => {
  const i = await run('b'); assert.equal(i.crash, undefined); assert.deepEqual(i.errs, []);
  assert.match(i.s05, /お互いにスターを送ると旅の仲間になります。ほかの利用条件も満たすと購入できます/); assert.doesNotMatch(i.s05, /円/);
  assert.equal(i.starOps.filter((o) => o.startsWith('apply')).length, 1, '二重に押しても1回'); assert.equal(i.pending, '送信中…'); assert.equal(i.toastBefore, false); assert.equal(i.sent, '送信済み'); assert.equal(i.starToast, true);
  assert.equal(i.failBack, '共感'); assert.equal(i.failOff, false); assert.match(i.quoteFail, /確認できませんでした/); assert.doesNotMatch(i.quoteFail, /円/); assert.match(i.quoteRetry, /スター送信済み/);
  assert.equal(i.mutual, true); assert.match(i.matesAfter, /4/); assert.equal(i.withdrawn, 0); assert.equal(i.unpub, 0); assert.match(i.unpubPager, /2 \/ 2/); assert.match(i.bootFail, /再読み込み/);
  assert.match(i.empty2, /今日の紹介を見る/); assert.match(i.empty3, /お互いにスターを送ると、ここに旅の仲間が並びます 届いた反応を見る/);
  assert.deepEqual(i.limit, ['共感:false', '仲良くしたい:true'], '上限の操作だけ止める'); assert.match(i.limitNote, /1日3人まで/); assert.match(i.undiagSheet, /あなたは、何元素？.*無料で元素診断をする/); assert.doesNotMatch(i.undiagSheet, /円/);
});
test('画面3：320・390・430・1280px で横にはみ出さず、押せる部分は44px以上', { timeout: 200000 }, async () => {
  const i = await run('c'); assert.equal(i.crash, undefined); assert.deepEqual(i.errs, []);
  for (const [w, o] of Object.entries(i.width)) { for (const k of ['intro', 'react', 'mates', 'sheet']) assert.deepEqual(o[k], [{ x: 0, bad: [] }, []], w + ' ' + k); assert.ok(o.bottom > 0, w + ' 下のタブに隠れない'); }
});

// 指示書 v3.0：見本と同じ状態（相互スターの初回・未診断）。開くだけでは決済もスターも起きない
test('画面：相互スターの初回だけ旅の仲間のシート → 相性の確認。未診断の人は無料の診断へ（価格を出さない）', { timeout: 120000 }, async () => {
  buildDist();
  const i = await new Promise((ok, no) => execFile('node', ['scripts/starconnect-connect-shot.mjs'], { cwd: ROOT, env: { ...process.env, SCENARIO: 'starconnect-v3-scenario.mjs', SCALE: '1' }, timeout: 100000, maxBuffer: 1e7 }, (e, out) => { try { ok(JSON.parse(out.trim().split('\n').pop())); } catch { no(e); } }));
  assert.equal(i.crash, undefined, i.crash); assert.deepEqual(i.errs, []);
  assert.match(i.mu, /旅の仲間になりました あなた×澪さん ふたりとも、放浪者推し。 を開く プロフィール 初めてのマルチ、どう誘う？ 二人の行動や価値観から、関わり方のヒントを。 相性を確かめる 有料レポート · 内容と価格を確認/); assert.doesNotMatch(i.mu, /円/);
  assert.deepEqual(i.muPay, ['pair-quote']); assert.match(i.muPair, /同じ推しの二人。遊び方は？.*レポートの見本を読む.*税込 1,000円 購入内容を確認する/);
  assert.match(i.und, /あなたは、何元素？.*無料で元素診断をする/); assert.doesNotMatch(i.und, /円|購入/); assert.deepEqual(i.undOps, []);
  for (const v of Object.values(i.over)) assert.deepEqual(v, { x: 0, bad: [] }); for (const v of Object.values(i.small)) assert.deepEqual(v, []);
});
test('画面：長い名前・長文・タグ6件・タグなし・共通点なし・結果非公開・紹介1人（320・390・1366px）', { timeout: 120000 }, async () => {
  buildDist();
  const i = await new Promise((ok, no) => execFile('node', ['scripts/starconnect-connect-shot.mjs'], { cwd: ROOT, env: { ...process.env, SCENARIO: 'starconnect-v3-states-scenario.mjs' }, timeout: 100000, maxBuffer: 1e7 }, (e, out) => { try { ok(JSON.parse(out.trim().split('\n').pop())); } catch { no(e); } }));
  assert.equal(i.crash, undefined, i.crash); assert.deepEqual(i.errs, []); assert.equal(Object.keys(i.s).length, 9);
  for (const [k, v] of Object.entries(i.s)) { assert.deepEqual([v.n, v.id, v.next, v.over, v.small], [1, 1, 0, { x: 0, bad: [] }, []], k); assert.ok(v.lines <= 3, k + ' 自己紹介は3行まで'); assert.doesNotMatch(v.text, /INFP|冒険ランク/); }
  assert.doesNotMatch(i.s.bare390.text, /共通点|好きなこと|未登録/, '無いものは作らない'); assert.doesNotMatch(i.s.priv390.text, /元素/); assert.match(i.privPage, /まだ公開されていません/); assert.doesNotMatch(i.privPage, /雷元素|無料で診断/, '診断済みの人に、もう一度の診断をすすめない');
  assert.match(i.mepriv, /購入内容を確認する/); assert.doesNotMatch(i.mepriv, /無料で元素診断/, '自分の結果が非公開でも、診断し直しを求めない');
});

// 指示書 v3.2 の試験 01・03・04・05・07（X・人物・状態・決済前の再確認・計測）
const v32 = (PART) => new Promise((ok, no) => execFile('node', ['scripts/starconnect-connect-shot.mjs'], { cwd: ROOT, env: { ...process.env, SCENARIO: 'starconnect-v32-scenario.mjs', PART }, timeout: 100000, maxBuffer: 1e7 }, (e, out) => { try { ok(JSON.parse(out.trim().split('\n').pop())); } catch { no(e); } }));
test('v3.2 画面：X を開く（正しい人だけ・送信0・計測1回）／反応と仲間の行／0人の日', { timeout: 120000 }, async () => {
  buildDist(); const i = await v32('x'); assert.equal(i.crash, undefined, i.crash); assert.deepEqual(i.errs, []);
  for (const k of ['intro', 'received', 'sent', 'mates', 'mutual', 'profile']) { const x = i.x[k]; assert.deepEqual([x.href, x.target, x.rel, x.label], ['https://x.com/demo_aoi', '_blank', 'noopener noreferrer', '葵さんのXを開く（外部サイト）'], k); assert.deepEqual(x.ops, [], k + ' 押しても送信しない'); assert.equal(x.same, true, k + ' 画面はそのまま'); assert.deepEqual(x.ev, [{ source: x.src, placement: k }], k + ' 1操作1回'); }
  assert.equal(i.x.url, 'https://x.com/demo_aoi'); assert.deepEqual(i.none, { nox: 0, bad: 0, nav: true }, '未登録・不正な値には出さない');
  assert.equal(i.noReply, 0, '旅の仲間になった後は返信を出さない'); assert.equal(i.leak, false, '計測に名前・ID・URL を入れない');
  assert.match(i.emptyIntro, /今日は新しい紹介がありません 届いた反応を見る$/); assert.deepEqual(i.fold, [1, 2, 1]); assert.equal(i.foldCur, 1);
  assert.match(i.topic, /放浪者と一緒に写真を撮るなら、どこの景色がおすすめですか？/); assert.equal(i.copied, '放浪者と一緒に写真を撮るなら、どこの景色がおすすめですか？'); assert.match(i.copyFail, /放浪者と一緒に写真/);
});
test('v3.2 画面：受付停止・販売停止・価格の変更・連打・診断から戻る・大きい文字', { timeout: 120000 }, async () => {
  buildDist(); const i = await v32('pay'); assert.equal(i.crash, undefined, i.crash); assert.deepEqual(i.errs, []);
  assert.deepEqual(i.closed, { pair: 0, x: 1, prof: 1 }, '受付外：購入の枠だけ出さない'); assert.deepEqual(i.stale, { box: 'あなた×無印さん', n: 1 }, '別の相手に替えた後の、前の応答は捨てる');
  assert.match(i.confirm, /支払いに進む（税込1,000円）/); assert.match(i.confirm, /どちらからでも1回だけ/); assert.match(i.changed, /価格が変わりました（1,000円 → 1,200円）.*支払いに進む（税込1,200円）/); assert.equal(i.buysBefore, 0, '金額が違う間は決済の画面を作らない');
  assert.equal(i.buys, 1, '連打しても1回'); assert.deepEqual(i.started, [{ product: 'pair_report', value_jpy: 1200 }]); assert.match(i.quoteFail, /確認できませんでした/); assert.doesNotMatch(i.quoteFail, /支払いに進む/);
  assert.match(i.back, /あなた×葵さん/, '診断の後は同じ相手の確認へ'); assert.equal(i.backBuys, 0);
  for (const [k, v] of Object.entries(i.zoom)) assert.deepEqual(v, { x: 0, bad: [] }, k);
});

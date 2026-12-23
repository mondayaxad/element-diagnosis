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
test('今日の星縁：最大3人・同じ日は同じ人・対象外だけ外れる・翌日は未紹介の人を先に', () => {
  const s = world(), me = s.me;
  const a = C.dailyIntros(s, me, '2026-12-23', null, []);
  assert.ok(a.ids.length > 0 && a.ids.length <= 3); assert.equal(new Set(a.ids).size, a.ids.length); assert.ok(!a.ids.includes(me));
  assert.deepEqual(C.dailyIntros(s, me, '2026-12-23', a.hist, []).ids, a.ids);
  const x = JSON.parse(JSON.stringify(s)); x.people[a.ids[0]].published = false;
  assert.deepEqual(C.dailyIntros(x, me, '2026-12-23', a.hist, []).ids, a.ids.slice(1), '補充しない');
  const b = C.dailyIntros(s, me, '2026-12-24', a.hist, []);
  const all = Object.keys(s.people).filter((id) => C.pickEligible(s, me, id));
  if (all.length >= a.ids.length + 2) assert.ok(!a.ids.includes(b.ids[0]));
  a.ids.forEach((id) => { const m = C.introMatch(s, me, id); assert.ok(m.reasons.length <= 3); });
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
  assert.match(i.t1, /届いた反応 5.*旅の仲間 3 今日の星縁.*氷元素 · 凍眼者.*あなたとの共通点 放浪者推し · 世界探索 · 夜中心.*プロフィールを見る.*二人の相性を確かめる 1 \/ 3 次の旅人$/); assert.doesNotMatch(i.t1 + i.t2 + i.t3, /購入|冒険ランク|世界ランク|未掲載|まだ登録されていません/);
  assert.equal(i.xHref, 'https://x.com/demo_rin'); assert.notEqual(i.id1, i.id2); assert.equal(i.id2back, i.id2); assert.equal(i.id2reload, i.id2);
  assert.match(i.rowTab, /届いた反応/); assert.equal(i.kindHeart, 2); assert.equal((i.out.match(/旅の仲間 (決済|相性)/g) || []).length, 3); assert.equal(i.dot, 1); assert.deepEqual(i.merged, ['仲良くしたい', '共感'], '同じ人のスターと共感は1枚');
  assert.equal(i.search, 1, '見出しの検索は置かない（旅の仲間のタブの中だけ）'); assert.match(i.none, /当てはまる旅の仲間はいません/); assert.deepEqual(i.hit, ['伊織']); assert.equal(i.cleared, 3);
  assert.match(i.t3, /レポートを読む/); assert.match(i.t3, /決済状況を確認/);
  assert.deepEqual(i.pairOps, ['pair-quote'], '開くだけでは状況の確認だけ'); assert.equal(i.payOps, 0);
  assert.match(i.s04, /水瀬さんとの相性.*プロフィールの共通点.*話しかけるなら.*購入前に見本を読む.*税込1,000円/);
  assert.equal(i.sampleHash, '#/pairsample'); assert.match(i.afterSample, /^水瀬さんとの相性/); assert.equal(i.confirmHash, '#/pair/SLUG'); assert.match(i.confirm, /税込総額 1,000円/); assert.match(i.afterConfirm, /^水瀬さんとの相性/);
  assert.deepEqual(i.closed, { sheet: 0, tab: 'cxt-react', focus: 'pair-open', hash: '#/connect', state: false }); assert.deepEqual(i.deviceBack, ['#/connect', 0, 'cxt-react']);
  assert.match(i.pend, /お支払いは、まだ完了していません/); assert.deepEqual(i.readHref, [true, true]); assert.deepEqual(i.readOps, ['pair-view']); assert.match(i.readBody, /あなたの視点のレポート/); assert.match(i.readBack, /旅の仲間/);
});
test('画面2：仲間になる前・送信の確定・失敗時に戻る・上限・非公開・空の状態・未診断', { timeout: 200000 }, async () => {
  const i = await run('b'); assert.equal(i.crash, undefined); assert.deepEqual(i.errs, []);
  assert.match(i.s05, /お互いにスターを送ると旅の仲間になります。ほかの利用条件も満たすと購入できます/); assert.doesNotMatch(i.s05, /円/);
  assert.equal(i.starOps.filter((o) => o.startsWith('apply')).length, 1, '二重に押しても1回'); assert.equal(i.pending, '送信中…'); assert.equal(i.toastBefore, false); assert.equal(i.sent, 'スター送信済み'); assert.equal(i.starToast, true);
  assert.equal(i.failBack, '共感する'); assert.equal(i.failOff, false); assert.match(i.quoteFail, /確認できませんでした/); assert.doesNotMatch(i.quoteFail, /円/); assert.match(i.quoteRetry, /スター送信済み/);
  assert.equal(i.mutual, true); assert.match(i.matesAfter, /4/); assert.equal(i.withdrawn, 0); assert.equal(i.unpub, 0); assert.match(i.unpubPager, /2 \/ 2/); assert.match(i.bootFail, /再読み込み/);
  assert.match(i.empty2, /今日の紹介を見る/); assert.match(i.empty3, /お互いにスターを送ると、ここに旅の仲間が並びます 届いた反応を見る/);
  assert.deepEqual(i.limit, ['共感する:false', '仲良くしたい:true'], '上限の操作だけ止める'); assert.match(i.limitNote, /1日3人まで/); assert.match(i.undiagSheet, /元素診断をする/); assert.doesNotMatch(i.undiagSheet, /円/);
});
test('画面3：320・390・430・1280px で横にはみ出さず、押せる部分は44px以上', { timeout: 200000 }, async () => {
  const i = await run('c'); assert.equal(i.crash, undefined); assert.deepEqual(i.errs, []);
  for (const [w, o] of Object.entries(i.width)) { for (const k of ['intro', 'react', 'mates', 'sheet']) assert.deepEqual(o[k], [{ x: 0, bad: [] }, []], w + ' ' + k); assert.ok(o.bottom > 0, w + ' 下のタブに隠れない'); }
});

// 08 公開ページ（/t/:slug）：要点の順・ログイン後に相手のページへ戻る導線・取り下げ時の文。noindex を保つ
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderPublicProfile } from '../lib/starconnect-share.mjs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../js/seien-core.js');

const P = { slug: 'sc-abc123', name: 'あかり', headline: '週末に一緒に探索したい', about: '雷が好き', oshi: ['雷電将軍'], playstyle: ['探索'], hours: '夜', diagnosis: '包容者', diag: { label: '包容者', element: '岩', weapon: '片手剣', nation: '璃月', tier: 'diagnosed', params: [] }, xUrl: '', publicVersion: 3, hasCard: false };

// v6.3（12/18 運営者の指示）：ひとことは自己紹介にまとめた（自己紹介が無い時だけ、ひとことを「私について」に出す）。名前の下はタイプと年代・性別・MBTI。
//   私の旅は 好きなキャラ → 好きな元素・戦い方 → プレイ情報 → 原神で好きなこと・旅の楽しみ方（旧：好きなキャラ・活動時間・遊び方の一覧）
test('公開ページ（v6.3）：名前 → タイプ → 私について → 交流（共感する・仲良くしたいを分けたボタン）→ 私の旅（好きなキャラ・プレイ情報・好きなこと）→ 私らしさ → 自分も作る。noindex', () => {
  const h = renderPublicProfile(P, 'https://example.test').split('<main>')[1];
  const at = (s) => { const i = h.indexOf(s); assert.ok(i >= 0, s); return i; };
  const order = ['<h1>あかり</h1>', 'ふところ深い系', '<h2>私について</h2>', '雷が好き', '<h2>交流</h2>', '>共感する</a>', '>仲良くしたい</a>', '<h2>私の旅</h2>', '<h3>好きなキャラ</h3>', '<h3>プレイ情報</h3>', '<dt>活動時間</dt>', '<h3>原神で好きなこと・旅の楽しみ方</h3>', '<h2>私らしさ</h2>', '自分も無料でカードを作る'].map(at);
  // v6.4（12/18 運営者の指示）：短い自己紹介（3行・headline）は X と同じく名前の下に。長文の自己紹介は「私について」。同じ文を二度は出さない
  assert.ok(at('週末に一緒に探索したい') < at('<h2>私について</h2>'), '短い自己紹介は名前の下');
  assert.equal(h.split('週末に一緒に探索したい').length, 2, '一度だけ');
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  // 12/24 運営者の指示：名前の下は元素のマークと「〇〇系」だけ。タイプ名は「私らしさ」に出す
  assert.ok(at('包容者') > at('<h2>私らしさ</h2>'), 'タイプ名は私らしさ'); assert.ok(at('ei ei-geo') < at('ふところ深い系'), '元素のマーク');
  assert.match(renderPublicProfile(P, 'https://example.test'), /<meta name="robots" content="noindex, nofollow">/);
});

test('公開ページ：交流の操作はログイン後にこの相手のページへ（/mypage#/connections 固定はやめる）', () => {
  const h = renderPublicProfile(P, 'https://example.test');
  assert.match(h, /href="\/seien#\/p\/sc-abc123"/);
  assert.doesNotMatch(h, /mypage#\/connections/);
});

test('公開ページ：取り下げ・非公開は「このページは現在公開されていません」。OGP を出さない', () => {
  const h = renderPublicProfile(null, 'https://example.test');
  assert.match(h, /このページは現在公開されていません/);
  assert.doesNotMatch(h, /og:image/);
});

test('本人・会員の画面：保存済みのプロフィールカード（署名した URL）を、公開側の投影でも落とさない', () => {
  const st = C.initialState({ people: [{ id: 'a', name: 'あかり', published: true, listed: true, cardImage: 'https://x.test/signed.jpg' }] }, {});
  const pp = C.publicProfile(st, 'a', 'a');
  assert.equal(pp && pp.cardImage, 'https://x.test/signed.jpg');
  // https 以外（javascript: など）は受け取らない
  const st2 = C.initialState({ people: [{ id: 'b', name: 'b', published: true, cardImage: 'javascript:alert(1)' }] }, {});
  assert.equal(C.publicProfile(st2, 'b', 'b').cardImage, undefined);
});

test('公開ページ：声のかけ方・リンク（決まったサイトの https だけ）・診断の5つの傾向と、同じ診断への入口', async () => {
  const { publicView, snsUrl } = await import('../lib/starconnect-share.mjs');
  const { miniState } = await import('../lib/starconnect.mjs');
  const st0 = C.initialState({ people: [{ id: 'a', slug: 'sc-abc123', name: 'あかり', published: true, welcome: { dm: 'yes', vc: 'later' }, blocks: [{ id: 'welcome', show: true }, { id: 'battle', show: true }], battle: ['reaction'],
    links: [{ kind: 'x', handle: '@akari_g' }, { kind: 'instagram', handle: 'https://evil.example/x' }], diagnosis: { consented: true, label: '包容者', element: '岩', weapon: '片手剣', nation: '璃月', params: { E: 2, O: 4, C: 3, A: 5, THINK: 1 } } }] }, {});
  assert.equal(C.publicProfile(st0, 'a', null).diagnosis, null);   // デモの同意のままでは出ない（サーバーは本人の選択で出す）
  const st = miniState([{ id: 'a', slug: 'sc-abc123', name: 'あかり', published: true, listed: true, body: st0.people.a }]);
  const v = publicView(C.publicProfile(st, 'a', null), { slug: 'sc-abc123', public_version: 2, card_image_path: '' });
  // 交流A案：アプリと同じ4つのまとまり（旧 welcome.open / later から置き換え）
  assert.deepEqual(v.interaction.groups.map((g) => g.k + ':' + g.chips.join('|')), ['open:DM', 'cond:VC：仲良くなってから']);
  assert.deepEqual(v.links, [{ kind: 'x', url: 'https://x.com/akari_g' }]);
  assert.deepEqual(v.battle, ['元素反応']);
  assert.equal(v.diag.params.length, 5);
  const h = renderPublicProfile(v, 'https://example.test');
  assert.match(h, /<h2>交流<\/h2>/); assert.match(h, /href="https:\/\/x\.com\/akari_g"/); assert.doesNotMatch(h, /evil\.example/);
  assert.match(h, /自分の元素も調べる（無料）/);
  // v6.1 §7：邪眼を飾っていない人に「公開されていません」と推定させる文を出さない（邪眼の入口は飾った人のページだけ）
  assert.doesNotMatch(h, /公開されていません/); assert.doesNotMatch(h, /href="\/jagan\/"/);
  // 追補v2 §3：5つの傾向を1枚に全部出す（旧：2軸＋もっと見る）
  assert.equal((h.split('<ul class="pm"')[1].split('</ul>')[0].match(/<li><span>/g) || []).length, 5);
  assert.equal(snsUrl('x', 'javascript:alert(1)'), ''); assert.equal(snsUrl('blog', 'http://a.test'), '');
});

test('X のプレビュー：保存したプロフィールカードを og:image・twitter:image（大きな画像・版つき・大きさと代わりの文）に使う。カードが無ければサイト共通の画像', () => {
  const h = renderPublicProfile(Object.assign({}, P, { hasCard: true, publicVersion: 7 }), 'https://example.test');
  assert.match(h, /<meta property="og:image" content="https:\/\/example\.test\/t\/sc-abc123\/card\?v=7">/);
  assert.match(h, /<meta name="twitter:image" content="https:\/\/example\.test\/t\/sc-abc123\/card\?v=7">/);
  assert.match(h, /<meta name="twitter:card" content="summary_large_image">/);
  assert.match(h, /og:image:width" content="800"/);
  assert.match(h, /og:image:height" content="450"/);
  assert.match(h, /twitter:image:alt" content="あかりさんのプロフィールカード"/);
  const n = renderPublicProfile(P, 'https://example.test');
  assert.match(n, /og:image" content="https:\/\/example\.test\/assets\/ogp\//);
  assert.doesNotMatch(n, /og:image:width/);
});

test('v6.2：交流の人数（公開・件数のみ・非公開・取得失敗）・お休み中は送るボタンなし・空の「私の旅」は出さない', () => {
  const R = { heart: { vis: 'public', count: 3 }, star: { vis: 'count', count: 2 }, mate: { vis: 'private' } };
  let h = renderPublicProfile({ ...P, reactions: R }, 'https://example.test');
  assert.match(h, /data-k="heart"[^>]*>[\s\S]*?3/, '公開は人数を押して一覧');
  assert.match(h, /件数のみ/);
  assert.doesNotMatch(h, /data-k="star"/, '件数のみは一覧を開かない');
  assert.equal((h.split('<ul class="rx">')[1].split('</ul>')[0].match(/<li>/g) || []).length, 2, '非公開（仲間）は人数も出さない');
  h = renderPublicProfile({ ...P, reactions: { heart: { vis: 'public', count: null } } }, 'https://example.test');
  assert.match(h, /人数を読み込めませんでした/, '失敗を 0 と表示しない');
  h = renderPublicProfile({ ...P, resting: true }, 'https://example.test');
  assert.match(h, /現在は交流をお休みしています/);
  assert.doesNotMatch(h, />共感する<\/a>/);
  h = renderPublicProfile({ slug: 'sc-abc123', name: 'ゆき', publicVersion: 1, hasCard: false }, 'https://example.test');
  assert.doesNotMatch(h, /<h2>私の旅<\/h2>/, '名前だけなら私の旅は出さない');
});

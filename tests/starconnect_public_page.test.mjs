// 08 公開ページ（/t/:slug）：要点の順・ログイン後に相手のページへ戻る導線・取り下げ時の文。noindex を保つ
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderPublicProfile } from '../lib/starconnect-share.mjs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../js/seien-core.js');

const P = { slug: 'sc-abc123', name: 'あかり', headline: '週末に一緒に探索したい', about: '雷が好き', oshi: ['雷電将軍'], playstyle: ['探索'], hours: '夜', diagnosis: '包容者', xUrl: '', publicVersion: 3, hasCard: false };

test('公開ページ：名前 → ひとこと → 活動時間 → 遊び方 → 好きなキャラ → 自己紹介 → 交流の操作の順。noindex', () => {
  const h = renderPublicProfile(P, 'https://example.test').split('<main>')[1];
  const at = (s) => { const i = h.indexOf(s); assert.ok(i >= 0, s); return i; };
  const order = ['<h1>あかり</h1>', '週末に一緒に探索したい', '<dt>活動時間</dt>', '<dt>遊び方</dt>', '<dt>好きなキャラ</dt>', '<h2>私について</h2>', 'ログインしてハート・スターを送る'].map(at);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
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

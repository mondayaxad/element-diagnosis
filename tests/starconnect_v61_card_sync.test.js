// v6.1 §5.3・S3：カードとページの往復で古いカードの値に戻らない／タグはマイページだけ
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/seien-core.js');

const oldCard = { name: 'Aster', ar: '10', timeShow: true, timeStart: '20:00', timeEnd: '22:00', devices: ['PC'], vc: 'ok', bio: '古いひとこと', tags: ['世界探索', '朝型', '料理'], play: ['世界探索'], sample: false };
const page = { name: 'Aster', ar: '56', hours: '22:00–翌1:00', platform: 'PS5', vc: 'VC なし', headline: 'あ'.repeat(95), likes: ['写真', '読書'], play: ['世界探索'] };

test('ページ→カード：ページの AR・時間・端末・VC がカードに入り、古い3値に戻らない', () => {
  const c = C.profileToCard(page, oldCard, []);
  assert.equal(c.ar, '56');
  assert.equal(c.timeStart, '22:00'); assert.equal(c.timeEnd, '01:00');
  assert.deepEqual(c.devices, ['PS5']);
  assert.equal(c.vc, 'ng');
  assert.equal(c.bio.length, 70, 'カードは70字に短縮');
  assert.deepEqual(c.tags, oldCard.tags, 'カードのタグはページの好きなものから書き換えない');
});

test('カード→ページ：カードのタグからプロフィールタグ（likes）を作らない', () => {
  const out = C.cardToProfile(oldCard);
  assert.equal('likes' in out, false);
  assert.equal(out.ar, '10');
});

test('往復：ページ→カード→ページでページの値（AR56・端末・VC・95字の原文）が保たれる', () => {
  const back = C.cardToProfile(C.profileToCard(page, oldCard, []));
  assert.equal(back.ar, '56');
  assert.equal(back.platform, 'PS5');
  assert.equal(back.vc, 'VC なし');
  assert.equal('likes' in back, false);
});

test('端末は4台以上でも切り捨てない', () => {
  const out = C.cardToProfile({ name: 'a', devices: ['PC', 'PS5', 'iOS', 'Android'] });
  assert.equal(out.platform, 'PC・PS5・iOS・Android');
});

test('見本のカードは取り込まない', () => {
  assert.deepEqual(C.cardToProfile(Object.assign({}, oldCard, { sample: true })), {});
});

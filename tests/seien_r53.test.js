'use strict';
// 第53回：有償名刺7種の文字の役割別の色・左寄せ固定・局所補正
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const T = require('../js/traveler-card.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const KEYS = ['pyro', 'hydro', 'anemo', 'electro', 'dendro', 'cryo', 'geo'];
const ROLES = ['name', 'body', 'title', 'label', 'tag', 'gem', 'signature', 'shadow'];
// 指示書の配色の正本
const SPEC = {
  pyro: '#FFF3EF #FFDFD8 #FFABA5 #EBC4C1 #FFB7AF #FF817C #D9ADAB #26060F',
  hydro: '#F1F8FF #D9EDFF #9EDBFF #C3DAF5 #ADE2FF #6FC5FF #B9D1ED #061634',
  anemo: '#F0FFFA #D3F8ED #93EFDB #BDE4DC #A2F4E0 #69DFC9 #ACD7CF #042529',
  electro: '#F4F3FF #E0E3FF #BDC4FF #CACDF1 #C5C9FF #9BA9FF #BCBFE4 #10122F',
  dendro: '#F5FAEB #E1F4D7 #C0EA90 #C6DEC1 #D0F1AC #ACDB79 #B9D2B1 #061E15',
  cryo: '#F5FCFF #E5F7FF #B9EDFF #D1E8FA #C7F2FF #A4E5FF #DAEEFF #0B213D',
  geo: '#FFF4DB #FFE7C5 #FFD48A #EACFAC #FFE0A6 #F2BE67 #DEC196 #291609',
};

test('R53-01 配色の正本：7テーマ×8役割が指示書どおり', () => {
  assert.deepEqual(Object.keys(T.PAID_TEXT).sort(), KEYS.slice().sort());
  KEYS.forEach((k) => assert.equal(ROLES.map((r) => T.PAID_TEXT[k][r]).join(' '), SPEC[k], k));
});

test('R53-02 左寄せ固定：有償は保存の夜／白銀に関係なく夜の配置で描き、紋章は右上', () => {
  const src = read('js/traveler-card.js');
  assert.match(src, /if \(paid\) state = Object\.assign\(\{\}, state, \{ theme: 'night' \}\);/);
  assert.match(src, /var paidLeft = false;/);
  const box = T.crestBox({ theme: 'silver', cardTheme: 'hydro', accent: 'anemo', favorites: [] }, require('../js/traveler-data.js'));
  assert.deepEqual([box.x, box.y], [1400, 146]);
  // 作成画面の「紋章の位置」の選択は出さない
  assert.doesNotMatch(read('js/traveler-studio.js'), /paidPosChips/);
  assert.doesNotMatch(read('traveler.html'), /id="paidPos"/);
});

test('R53-03 影・遮光なし：文字の後ろを暗くせず、書体は月夜と同じ（色だけ変える）', () => {
  const src = read('js/traveler-card.js');
  assert.doesNotMatch(src, /rgba\(4,7,11,\.34\)/, '一律の遮光グラデーションは削除');
  assert.doesNotMatch(src, /paidShade|PAID_SHADE|paidShadow/, '局所の暗がり・文字影は使わない');
  assert.doesNotMatch(src, /ctx\.filter\s*=/);
  assert.equal(T.PAID_SHADE, undefined);
  assert.deepEqual(T.PAID_SIG_RIGHT, {}, 'MONDAY の位置は月夜と同じ');
  // 書体：有償だけの別書体・別サイズを持たない
  assert.match(src, /var hf = \{ style: 'normal', weight: '500', family: JP, size: S\(v2 \? 28 : 32\)/);
  assert.match(src, /var lf = \{ style: 'normal', weight: '600', family: SANS, size: S\(14\)/);
  assert.match(src, /var font = \{ style: 'normal', weight: '400', family: SANS, size: S\(24\)/, 'v6.1：タグの行の代わりに原神で好きなことの行（通常の太さ・24px）');
  assert.match(src, /var bfont = \{ style: 'normal', weight: '500', family: JP/);
  assert.doesNotMatch(src, /size: S\(v2 \? \(P \?/);
});

test('R53-04 通常版には波及させない：役割の色・文字の記録は有償の時だけ', () => {
  const src = read('js/traveler-card.js');
  assert.match(src, /if \(paid\) pal\.pt = /);
  assert.match(src, /var snap = paid && opts\.measure === true \? snapCanvas\(ctx\) : null;/);
});

test('R53-05 紋章：中央の形は gem 色、点灯した菱形は gem 塗り、未点灯は輪郭だけ', () => {
  const src = read('js/traveler-card.js');
  assert.match(src, /crestIcon = recolorKeepShade\(crestIcon, pal\.pt\.gem\)/);
  assert.match(src, /path\(\); ctx\.fillStyle = P\.gem; ctx\.fill\(\);/);
  assert.match(src, /if \(!lit\) \{ path\(\); ctx\.strokeStyle = rgba\(P\.label, 0\.62\)/);
});

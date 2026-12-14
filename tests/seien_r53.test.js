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

test('R53-03 局所補正：一律の遮光をやめ、テーマと位置で濃さを変える（暗い所は 0）', () => {
  const src = read('js/traveler-card.js');
  assert.doesNotMatch(src, /rgba\(4,7,11,\.34\)/, '一律の遮光グラデーションは削除');
  const S = T.PAID_SHADE;
  assert.equal(S.pyro({ role: 'body', x0: 690, x1: 1120, y0: 430, y1: 470 }), 0);
  assert.equal(S.pyro({ role: 'tag', x0: 700, x1: 1300, y0: 580, y1: 610 }), 0.2);
  assert.equal(S.anemo({ role: 'head', x0: 770, x1: 940, y0: 96, y1: 125 }), 0.35);
  assert.equal(S.anemo({ role: 'title', x0: 1330, x1: 1470, y0: 247, y1: 287 }), 0.4);
  assert.equal(S.anemo({ role: 'body', x0: 690, x1: 1120, y0: 430, y1: 470 }), 0);
  assert.equal(S.cryo({ role: 'sig', x0: 1100, x1: 1200, y0: 806, y1: 820 }), 0.5);
  assert.equal(S.cryo({ role: 'body', x0: 690, x1: 1120, y0: 430, y1: 470 }), 0.15);
  assert.equal(S.geo({ role: 'body', x0: 690, x1: 1120, y0: 430, y1: 470 }), 0);
  assert.equal(S.geo({ role: 'bio', x0: 700, x1: 1400, y0: 730, y1: 790 }), 0.3);
  assert.equal(S.electro({ role: 'body', x0: 690, x1: 1120, y0: 430, y1: 470 }), 0);
  assert.equal(T.PAID_SIG_RIGHT.cryo, 1200, '氷の署名は右端 X600（設計値）');
  // 濃度図は背景の明るさで重み付けし、矩形の帯・全面フィルターを使わない
  assert.match(src, /function paidShade\(ctx, key, boxes, bg\)/);
  assert.doesNotMatch(src, /ctx\.filter\s*=/);
  Object.values(T.PAID_SHADE_BOOST).forEach((b) => Object.values(b).forEach((v) => assert.ok(v > 0 && v <= 0.4 && Math.abs(v * 20 - Math.round(v * 20)) < 1e-9, '補正の追加は 5 ポイント刻み')));
});

test('R53-04 通常版には波及させない：役割の色・文字の記録は有償の時だけ', () => {
  const src = read('js/traveler-card.js');
  assert.match(src, /if \(paid\) pal\.pt = /);
  assert.match(src, /var snap = paid \? snapCanvas\(ctx\) : null;/);
  // 計測は制作・テスト時だけ（opts.measure === true）
  assert.match(src, /if \(opts\.measure === true\)/);
});

test('R53-05 紋章：中央の形は gem 色、点灯した菱形は gem 塗り、未点灯は輪郭だけ', () => {
  const src = read('js/traveler-card.js');
  assert.match(src, /crestIcon = recolorKeepShade\(crestIcon, pal\.pt\.gem\)/);
  assert.match(src, /path\(\); ctx\.fillStyle = P\.gem; ctx\.fill\(\);/);
  assert.match(src, /if \(!lit\) \{ path\(\); ctx\.strokeStyle = rgba\(P\.label, 0\.62\)/);
});

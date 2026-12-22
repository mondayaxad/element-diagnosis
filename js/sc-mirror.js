// js/sc-mirror.js — スターコネクトの「MY MIRROR」カード（ELEMENT TYPE の直下）。画面（seien-app）と公開ページ（/t/・サーバー）で同じものを使う。
//   ・中身は ETI v2 の MIRROR の結果（保存済みの mirror_snapshot の選ばれた1人と一致度）と、気質・傾向・価値観の個別の類似度（既存の計算そのまま）。
//     計算はここではしない。サーバーが記録から作った値（clean で確かめた形）を表示するだけ。
//   ・解放の段階（元素診断済／解析済／完全解析済）はサーバーが既存の購入状態から決める。段階で数値・順位は変えない（見た目だけ）。
//   ・色はユーザー本人の元素ではなく、MIRROR のキャラクターの元素のトークン（THEME）。
//   ・紋章：assets/seien/mirror/<元素>/<番号>/stage-<1〜3>.webp（同梱の素材をそのまま。生成・色変更・変形・枠の追加はしない）。
//     対応表 MAP は ETI-CHAR-2.2.0 の名前と元素の完全一致で作った（曖昧一致・並び順の推測はしない）。旅人7種は診断の対象外なので載せない。
(function (root) {
  'use strict';
  var MAP = {"ディルック":"pyro-001","マーヴィカ":"pyro-002","嘉明":"pyro-003","ディシア":"pyro-004","辛炎":"pyro-005","ベネット":"pyro-006","胡桃":"pyro-007","香菱":"pyro-008","トーマ":"pyro-009","シュヴルーズ":"pyro-010","アルレッキーノ":"pyro-011","ニコ":"pyro-012","煙緋":"pyro-013","クレー":"pyro-014","リネ":"pyro-015","アンバー":"pyro-016","宵宮":"pyro-017","ドゥリン":"pyro-018","フリーナ":"hydro-020","ニィロウ":"hydro-021","神里綾人":"hydro-022","行秋":"hydro-023","タルタリヤ":"hydro-024","夜蘭":"hydro-025","シグウィン":"hydro-026","モナ":"hydro-027","珊瑚宮心海":"hydro-028","ヌヴィレット":"hydro-029","コロンビーナ":"hydro-030","ムアラニ":"hydro-031","バーバラ":"hydro-032","アイノ":"hydro-033","ダリア":"hydro-034","キャンディス":"hydro-035","オデット":"cryo-038","神里綾華":"cryo-039","スカーク":"cryo-040","七七":"cryo-041","レイラ":"cryo-042","ガイア":"cryo-043","申鶴":"cryo-044","ロサリア":"cryo-045","ミカ":"cryo-046","エスコフィエ":"cryo-047","ローエン":"cryo-048","甘雨":"cryo-049","ディオナ":"cryo-050","アーロイ":"cryo-051","リオセスリ":"cryo-052","シャルロット":"cryo-053","シトラリ":"cryo-054","アリョーシャ":"electro-061","刻晴":"electro-062","クロリンデ":"electro-063","久岐忍":"electro-064","雷電将軍":"electro-065","セノ":"electro-066","イアンサ":"electro-067","フィッシュル":"electro-068","九条裟羅":"electro-069","オロルン":"electro-070","セトス":"electro-071","八重神子":"electro-072","リサ":"electro-073","ヴァレサ":"electro-074","レザー":"electro-075","北斗":"electro-076","ドリー":"electro-077","楓原万葉":"anemo-084","ジン":"anemo-085","リネット":"anemo-086","ファルカ":"anemo-087","早柚":"anemo-088","ウェンティ":"anemo-089","チャスカ":"anemo-090","ファルザン":"anemo-091","ヤフォダ":"anemo-092","スクロース":"anemo-093","放浪者":"anemo-094","閑雲":"anemo-095","藍硯":"anemo-096","鹿野院平蔵":"anemo-097","夢見月瑞希":"anemo-098","イファ":"anemo-099","プルーネ":"anemo-100","鍾離":"geo-104","イルーガ":"geo-105","カチーナ":"geo-106","雲菫":"geo-107","ナヴィア":"geo-108","荒瀧一斗":"geo-109","ノエル":"geo-110","アルベド":"geo-111","茲白":"geo-112","千織":"geo-113","シロネン":"geo-114","ゴロー":"geo-115","リンネア":"geo-116","凝光":"geo-117","ナヒーダ":"dendro-119","白朮":"dendro-120","ラウマ":"dendro-121","ネフェル":"dendro-122","ティナリ":"dendro-123","コレイ":"dendro-124","アルハイゼン":"dendro-125","綺良々":"dendro-126","カーヴェ":"dendro-127","キィニチ":"dendro-128","エミリエ":"dendro-129","ヨォーヨ":"dendro-130","サンドローネ":"cryo-055","魈":"anemo-101","エウルア":"cryo-056","重雲":"cryo-057","フレミネ":"cryo-058","フリンズ":"electro-078","イネファ":"electro-079","ヴェスナ":"anemo-102","ヴォジャニーツァ":"hydro-036","バレリー":"electro-080","ミティヤ":"electro-081","ダニカ":"electro-082","アナスターシャ":"cryo-059"};
  var EL_KEY = { '炎': 'pyro', '水': 'hydro', '氷': 'cryo', '雷': 'electro', '風': 'anemo', '岩': 'geo', '草': 'dendro' };
  // 元素別カラートークン（指示書 §5）。必ずキャラクターの元素から引く
  var THEME = {
    pyro: { base: '#8E3436', mid: '#DC7770', highlight: '#FFD1A4' }, hydro: { base: '#3477B7', mid: '#84C6F7', highlight: '#C7CCF9' },
    cryo: { base: '#477995', mid: '#ABDEED', highlight: '#EFFAFF' }, electro: { base: '#664698', mid: '#B18BE6', highlight: '#E8CAFF' },
    anemo: { base: '#287C79', mid: '#72CBBB', highlight: '#C4F4E1' }, geo: { base: '#98703A', mid: '#D7AE64', highlight: '#F7E3AD' },
    dendro: { base: '#49773B', mid: '#96C86E', highlight: '#DEF3B0' },
  };
  var TIERS = { diagnosed: { stage: 1, ja: '元素診断済' }, analyzed: { stage: 2, ja: '解析済' }, complete: { stage: 3, ja: '完全解析済' } };
  var ROWS = [['p', '気質', '内面的な性格特性'], ['s', '傾向', '行動・対人関係の特徴'], ['v', '価値観', '大切にしているもの']];
  var WEAPONS = { '片手剣': 1, '両手剣': 1, '長柄': 1, '長柄武器': 1, '法器': 1, '弓': 1 };
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function keyOf(name) { return typeof name === 'string' && has(MAP, name) ? MAP[name] : null; }
  function srcOf(name, tier) {
    var k = keyOf(name), t = TIERS[tier] || TIERS.diagnosed;
    if (!k) return null;
    var a = k.split('-');
    return '/assets/seien/mirror/' + a[0] + '/' + a[1] + '/stage-' + t.stage + '.webp';
  }
  function pct(v) { return typeof v === 'number' && isFinite(v) && v >= 0 && v <= 100 && Math.round(v) === v ? v : null; }
  // 保存・表示の前に形を確かめる（不明なキャラ・元素の食い違い・範囲外の値は表示しない。内訳の欠損は null＝「—」）
  function clean(m) {
    if (!m || typeof m !== 'object') return null;
    var k = keyOf(m.name), ek = EL_KEY[m.element];
    if (!k || !ek || k.split('-')[0] !== ek || pct(m.match) === null) return null;
    return { name: m.name, element: m.element, weapon: WEAPONS[m.weapon] ? m.weapon : '', match: m.match,
      p: pct(m.p), s: pct(m.s), v: pct(m.v), tier: has(TIERS, m.tier) ? m.tier : 'diagnosed' };
  }
  function escH(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // カードの HTML（スタイルは assets/seien/mirror.css）。m は clean 済みの値
  function html(m0) {
    var m = clean(m0);
    if (!m) return '';
    var ek = EL_KEY[m.element], t = THEME[ek], tier = TIERS[m.tier];
    var style = '--mb:' + t.base + ';--mm:' + t.mid + ';--mh:' + t.highlight;
    var rows = ROWS.map(function (r) {
      var v = m[r[0]], val = v === null ? '—' : v + '%';
      return '<div class="mm-row"><div class="mm-rl"><b>' + r[1] + '</b><span>' + r[2] + '</span><em>' + val + '</em></div>' +
        '<div class="mm-bar" role="meter" aria-label="' + r[1] + 'の一致度" aria-valuemin="0" aria-valuemax="100"' + (v === null ? ' aria-valuetext="不明"' : ' aria-valuenow="' + v + '"') + '><i style="width:' + (v === null ? 0 : v) + '%"></i></div></div>';
    }).join('');
    return '<section class="mm mm-s' + tier.stage + ' mm-' + ek + '" style="' + style + '" aria-label="MY MIRROR">' +
      '<div class="mm-top"><span class="mm-k">MY MIRROR</span><span class="mm-st"><span aria-hidden="true">◇</span> ' + tier.ja + '</span></div>' +
      '<div class="mm-main"><img class="mm-em" src="' + escH(srcOf(m.name, m.tier)) + '" alt="' + escH(m.name) + 'の紋章" width="92" height="92" decoding="async">' +
      '<div class="mm-name"><b>' + escH(m.name) + '</b><span>' + escH(m.element + '元素' + (m.weapon ? '・' + m.weapon : '')) + '</span></div>' +
      '<div class="mm-score"><span>一致度</span><strong>' + m.match + '%</strong></div></div>' +
      '<div class="mm-rows">' + rows + '</div></section>';
  }
  var api = { MAP: MAP, EL_KEY: EL_KEY, THEME: THEME, TIERS: TIERS, keyOf: keyOf, srcOf: srcOf, clean: clean, html: html };
  root.SC_MIRROR = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

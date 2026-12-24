// 元素診断の表示の切り替え（ETI 最終仕様 T50・T58）。1つずつ独立に外せる。採点・購入権・決済・記録には関わらない。
//   本番で外す時は、下の値を false にして配信する。本番以外では ?eti_off=reveal,locks のように、このタブだけ外して確かめられる（?eti_off= で戻る）
(function (g) {
  'use strict';
  var F = {
    reveal: true, // 結果を開く演出（図03）
    locks: true,  // 4章の「解析レポートで読める内容」の行（図05〜07）。外しても末尾の2商品の比較は残る
    card: true,   // この結果で旅人カードを作る（図04・11）。本番はカード作成画面を公開するまで出さない（下）
    marks: true,  // 結晶・武器・国家の新しい画像（第10節）。外すと名称だけになる
    jagan: true,  // 邪眼診断の各テーマの入口（図13）
  };
  try {
    if (g.location.hostname === 'element-diagnosis-five.vercel.app') F.card = false; // 本番の /traveler は「準備中」。押しても作れない入口を出さない
    else {
      var q = new URLSearchParams(g.location.search).get('eti_off');
      if (q !== null) g.sessionStorage.setItem('eti_off_v1', q);
      String(g.sessionStorage.getItem('eti_off_v1') || '').split(',').forEach(function (k) { if (Object.prototype.hasOwnProperty.call(F, k)) F[k] = false; });
    }
  } catch (e) { /* 既定のまま */ }
  g.EtiFlags = F;
})(window);

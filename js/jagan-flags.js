// 邪眼診断の表示の切り替え（2026-12-24）。1つずつ独立に外せる。元素診断の旗（js/eti-flags.js）とは別。採点・購入権・決済・記録には関わらない。
//   共有を要約だけにする保護は、ここには置かない（旗で以前の共有へ戻せないようにする）。
//   本番で外す時は、下の値を false にして配信する。本番以外では ?jagan_off=reveal,marks のように、このタブだけ外して確かめられる（?jagan_off= で戻る）
(function (g) {
  'use strict';
  var F = {
    reveal: true, // 結果を開く演出
    marks: true,  // 邪眼・異相・ファトゥスの画像。外すと名称だけになる
    panels: true, // 章ごとの「解析レポートで読める内容」。外しても末尾の2商品の案内は残る
    record: true, // 記録に残した後の「今回の記録を見る」とプロフィール編集への案内。外すと「私の記録」への案内だけ
  };
  try {
    if (g.location.hostname !== 'element-diagnosis-five.vercel.app') {
      var q = new URLSearchParams(g.location.search).get('jagan_off');
      if (q !== null) g.sessionStorage.setItem('jagan_off_v1', q);
      String(g.sessionStorage.getItem('jagan_off_v1') || '').split(',').forEach(function (k) { if (Object.prototype.hasOwnProperty.call(F, k)) F[k] = false; });
    }
  } catch (e) { /* 既定のまま */ }
  g.JaganFlags = F;
})(window);

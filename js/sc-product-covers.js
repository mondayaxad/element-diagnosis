// 追補v2 §1：商品購入用の表紙（4種類）。商品ID（product key）から同じ画像を引く。名前の文字列では判定しない。
//   ショップ一覧・商品詳細・購入確認・診断結果の購入導線・マイレポート（本棚）で共通に使う。
//   画像は縦横比を保って表示し（object-fit: contain）、上に文字・装飾を重ねない。商品名は画像の外にも文字で出す。
(function (root) {
  var COVERS = {
    self_insight: { src: '/assets/seien/covers/self-insight.webp', alt: '元素解析の表紙' },
    self_complete: { src: '/assets/seien/covers/self-complete.webp', alt: '元素完全解析の表紙' },
    jagan_insight: { src: '/assets/seien/covers/jagan-insight.webp', alt: '邪眼解析の表紙' },
    jagan_complete: { src: '/assets/seien/covers/jagan-complete.webp', alt: '邪眼完全解析 DIPPER の表紙' }
  };
  function coverOf(key) { return Object.prototype.hasOwnProperty.call(COVERS, key) ? COVERS[key] : null; }
  // 診断の種類（element / jagan）と段階（a=解析・b=完全解析）から商品IDへ
  function keyOf(kind, p) { return (kind === 'jagan' ? 'jagan_' : 'self_') + (p === 'b' ? 'complete' : 'insight'); }
  var api = { COVERS: COVERS, coverOf: coverOf, keyOf: keyOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SC_COVERS = api;
})(typeof window !== 'undefined' ? window : this);

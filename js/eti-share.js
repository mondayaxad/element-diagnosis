// js/eti-share.js（EdShare）
// X の投稿画面を開く処理（元素診断の結果ページ・私の記録で共通）。
//   ・本番のドメインだけ、X の投稿画面を新しいタブで開く。
//   ・それ以外（テスト環境・手元）は外へ送らず、投稿文を画面に出すだけ（模擬）。テスト環境の URL は伏せて出す。
(function (g) {
  'use strict';
  var PROD = 'element-diagnosis-five.vercel.app';
  function isProd() { return g.location.hostname === PROD; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function open(text) {
    if (isProd()) { g.open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(text), '_blank', 'noopener'); return 'opened'; }
    simulate(text);
    return 'simulated';
  }
  function simulate(text) {
    var d = g.document;
    var from = d.activeElement;
    var old = d.querySelector('dialog.eds-sim');
    if (old) old.remove();
    var box = d.createElement('dialog');
    box.className = 'eds-sim';
    box.setAttribute('aria-labelledby', 'edsSimTitle');
    box.style.cssText = 'margin:auto;width:min(480px,calc(100% - 32px));padding:20px;border:1px solid #2b3d55;border-radius:14px;background:#0e1a2a;color:#f0f3ff;font:15px/1.7 "Noto Serif JP","Hiragino Mincho ProN",serif';
    box.innerHTML = '<h2 id="edsSimTitle" style="margin:0 0 8px;font-size:17px">テスト環境：X には送りません</h2>'
      + '<p style="margin:0 0 10px;color:#a9b9d0;font-size:13px">本番では、次の文章で X の投稿画面が開きます。</p>'
      + '<pre data-sim-text style="white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 14px;padding:12px;border-radius:8px;background:#080a14;font:inherit;font-size:14px">' + esc(text.split(g.location.origin).join('https://' + PROD)) + '</pre>'
      + '<button type="button" style="width:100%;min-height:46px;border:0;border-radius:10px;background:#a0e3d4;color:#071621;font:inherit;font-weight:700;cursor:pointer">閉じる</button>';
    function close() { if (box.open) box.close(); box.remove(); try { if (from && from.isConnected) from.focus(); } catch (e) { /* noop */ } }
    box.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    box.querySelector('button').onclick = close;
    d.body.appendChild(box);
    box.showModal();
  }
  g.EdShare = { open: open, isProd: isProd };
})(window);

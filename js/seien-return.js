// js/seien-return.js — 星縁（仮）デモからログインした人を、ログイン後に元の相手（デモの画面）へ戻す。
//   既存の認証の戻り先（マイページ）で読み込む。星縁のログインボタンがこのタブに印（seien_return）を残した時だけ動き、
//   ログインが済んでいれば /seien へ移る（戻り先の相手は星縁側が seien_next に残している）。印が無ければ何もしない。
(function () {
  'use strict';
  var flag = null;
  try { flag = sessionStorage.getItem('seien_return'); } catch (e) { return; }
  // スターコネクト（実データ・旗あり）の時は js/starconnect-mypage.js が、登録の手続きが済んでから戻す
  if (window.__ED_PUBLIC_CONFIG__ && window.__ED_PUBLIC_CONFIG__.starconnectEnabled === true) return;
  if (flag !== '1' || location.hostname === 'element-diagnosis-five.vercel.app') return;
  var tries = 0;
  (function wait() {
    // diagnosis-save.js の supabaseClient（最上位の const。window のプロパティではない）
    var c = typeof supabaseClient !== 'undefined' ? supabaseClient : null; // eslint-disable-line no-undef
    if (c && c.auth && typeof c.auth.getSession === 'function') {
      c.auth.getSession().then(function (r) {
        if (r && r.data && r.data.session) { try { sessionStorage.removeItem('seien_return'); } catch (e) { /* 続ける */ } location.replace('/seien'); }
      });
      return;
    }
    if (++tries < 40) setTimeout(wait, 250);
  })();
})();

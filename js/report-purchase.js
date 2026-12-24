// js/report-purchase.js（EdBuy）
// 解析レポート ¥1,000・完全解析 ¥3,000 の申込と、レポート固有リンク・マイページへの登録を、全ての入口で共通に扱う（complete_13）。
//   ・入口（診断結果・サンプル・マイページの「レポート」・最新の結果・過去の記録・解析レポートの最下部）は、
//     購入対象トークン（どの記録の商品か）と商品だけを渡す。価格・権利・目標の固定はサーバーが決める。
//   ・source は GA4 の計測だけに使う（申込の処理には使わない）。
//   ・購入対象トークン・固有リンクの秘密値・記録 ID・診断コード・回答は、URL のクエリ・GA4・console に出さない。
//     サンプルへは URL のフラグメント（#c=）で渡し、固有リンクは #t= に置く（Referrer に載らない）。
//   ・完全解析は、MENTOR の目標を選んでから決済へ進む（全ての入口で同じ選択の画面）。
(function (global) {
  'use strict';

  var API = '/api/complete-checkout?op=';
  var PRODUCTS = {
    analysis: { label: '解析レポート', price: 1000 },
    complete: { label: '完全解析', price: 3000 },
  };
  var COMPLETE_NOTICE = '完全解析は、解析レポートとは異なる内容を扱う別商品です。解析レポートの本文は含まれません。';
  var SHARE_NOTICE = 'このレポートのリンクから、診断結果と購入内容をマイページに登録できます。リンクは登録後も有効で、別のアカウントにも何度でも登録できます。共有する場合はご注意ください。';
  var PDF_NOTICE = 'このレポートは、PDFとして端末に保存できます。端末変更やサービス終了に備え、購入後にPDFを保存してください。';
  var RETURN_KEY = 'ed_buy_return_v1';
  var REGISTER_KEY = 'ed_register_v1';
  var LINK_KEY = 'ed_report_link_v1';
  var TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
  var CONTEXT_RE = /^[A-Za-z0-9_-]{60,200}$/;

  function yen(n) { return '¥' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function cfg() { return global.__ED_PUBLIC_CONFIG__ || null; }
  function salesOpen() { var c = cfg(); return !!(c && c.completeSalesOpen === true); }
  function session(fn) { try { return fn(global.sessionStorage); } catch (e) { return null; } }

  // GA4（送ってよい項目だけ。秘密値・記録 ID・コードは送らない）
  var SAFE_PARAMS = ['diagnosis_type', 'product_id', 'product', 'value', 'currency', 'source', 'state', 'result', 'reason'];
  function track(name, params) {
    if (typeof global.gtag !== 'function') return;
    var out = { diagnosis_type: 'eti' };
    var p = params || {};
    SAFE_PARAMS.forEach(function (k) { if (p[k] !== undefined && p[k] !== null) out[k] = p[k]; });
    if (p.product === 'analysis' || p.product === 'complete') out.product_id = 'eti_' + p.product + '_v1';
    try { global.gtag('event', name, out); } catch (e) { /* 計測の失敗は画面に影響させない */ }
  }

  async function call(op, body, opts) {
    var o = opts || {};
    var headers = { 'Content-Type': 'application/json' };
    if (o.token) headers.Authorization = 'Bearer ' + o.token;
    var res;
    // 応答が無いまま待ち続けない（15秒で通信の失敗として扱い、各画面の「もう一度」へ）
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 15000) : null;
    try {
      res = await fetch(API + op, { method: 'POST', credentials: 'same-origin', headers: headers, body: JSON.stringify(body || {}), referrerPolicy: 'no-referrer', signal: ctl ? ctl.signal : undefined });
    } catch (e) {
      return { ok: false, status: 0, body: { error: 'network' } };
    } finally {
      if (timer) clearTimeout(timer);
    }
    var data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    return { ok: res.ok, status: res.status, body: data || {} };
  }

  function randomToken(bytes) {
    var c = global.crypto;
    if (!c || typeof c.getRandomValues !== 'function') return null;
    var b = new Uint8Array(bytes);
    c.getRandomValues(b);
    var s = '';
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return global.btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  async function accountToken() {
    try {
      if (typeof supabaseClient === 'undefined' || !supabaseClient || supabaseClient.unavailable || !supabaseClient.auth) return null;
      var s = await supabaseClient.auth.getSession();
      return (s && s.data && s.data.session && s.data.session.access_token) || null;
    } catch (e) {
      return null;
    }
  }

  // ---- 購入対象トークン
  function contextFromResume(resume) {
    if (!TOKEN_RE.test(String(resume || ''))) return Promise.resolve({ ok: false, body: { error: 'record_not_found' } });
    return call('buy-context', { resume: resume });
  }
  async function contextFromRecord(recordId) {
    return call('buy-context', { record: recordId }, { token: await accountToken() });
  }
  function summary(context) { return call('buy-summary', { context: context }); }
  function contextOk(c) { return typeof c === 'string' && CONTEXT_RE.test(c); }

  // サンプルへ（購入対象トークンはフラグメントで渡す。from は戻り先の種類）
  // at：開く場所（解析レポートは章 1〜6、完全解析は見本のページ 1〜8）
  function sampleHref(product, context, from, at) {
    var page = product === 'complete' ? '/complete-sample.html' : '/report_sample.html';
    var f = /^[a-z_]{1,20}$/.test(String(from || '')) ? from : 'result';
    var n = Number(at);
    var to = n >= 1 && n <= (product === 'complete' ? 8 : 6) ? '&at=' + n : '';
    return (contextOk(context) ? page + '#c=' + context + '&from=' + f : page + '#from=' + f) + to;
  }
  function readFragment(name) {
    var m = new RegExp('(?:^#|&)' + name + '=([^&]*)').exec(global.location.hash || '');
    return m ? m[1] : null;
  }

  // ---- 申込の結果の説明
  var ERROR_TEXT = {
    sales_closed: 'ただいま、お申し込みの準備を整えています。',
    context_expired: 'この診断結果を確かめられませんでした。元の画面からもう一度お進みください。',
    record_not_found: 'この診断記録を確かめられませんでした。元の画面からもう一度お進みください。',
    not_eligible: 'この診断結果では、このレポートをお作りできません（最新版の100問の結果が対象です）。',
    mentor_goal_required: 'MENTOR の目標を選んでください。',
    offer_retired: 'この商品は現在お申し込みいただけません。',
    purchase_completed: 'お支払いは完了しています。レポートのリンクからお開きください。',
    too_many_attempts: 'お申し込みの回数が多いため、少し時間をおいてからお試しください。',
    network: '通信できませんでした。電波の良い場所で、もう一度お試しください。',
  };
  // ---- 購入の入口に置く、法務ページへのリンク（特定商取引法に基づく表記・利用規約・プライバシーポリシー）
  //   別のタブで開く（診断結果・選んだ商品・固有リンク・マイページの対象の記録を、そのまま残す）。リンクの先は正本のページだけ
  var LEGAL = [['/tokushoho', '特定商取引法に基づく表記'], ['/terms.html', '利用規約'], ['/privacy.html', 'プライバシーポリシー']];
  function legalLinksHtml(opts) {
    var o = opts || {};
    var links = LEGAL.map(function (l) { return '<a href="' + l[0] + '" target="_blank" rel="noopener noreferrer">' + l[1] + '</a>'; }).join('<span aria-hidden="true">｜</span>');
    return '<p class="ed-legal-links" data-legal-links>' + (o.lead ? '<span class="ed-legal-lead">' + esc(o.lead) + '</span> ' : '') + links + '</p>';
  }
  function errorText(code) { return ERROR_TEXT[code] || 'お手続きを開始できませんでした。時間をおいて、もう一度お試しください。'; }

  // ---- 完全解析の目標の選択（全ての入口で同じ画面）
  var goalsCache = null;
  function loadGoals() {
    if (!goalsCache) goalsCache = call('guest-goals', {}).then(function (r) { if (!r.ok) goalsCache = null; return r; });
    return goalsCache;
  }
  function closeDialog(el) { if (el && el.parentNode) el.parentNode.removeChild(el); try { global.document.body.style.overflow = ''; } catch (e) { /* noop */ } }
  // 目標の選択は同時に1つだけ（二度押し・Enter の連打で重ねて開かない。開いている間の呼び出しは同じ結果を待つ）
  var openDialog = null;
  // 選んだ目標は、同じ診断結果の間だけこのタブに残す（見本を読んで戻った時・決済を中止した時に、選び直さない）。
  //   画面が別の結果に変わったら goalScope() が消す（別の記録の目標で申し込まない）。初めての結果では未選択
  var GOAL_KEY = 'ed_goal_v1';
  function goalScope(scope) {
    session(function (st) {
      var v = null; try { v = JSON.parse(st.getItem(GOAL_KEY) || 'null'); } catch (e) { v = null; }
      if (!v || v.s !== String(scope || '')) st.setItem(GOAL_KEY, JSON.stringify({ s: String(scope || ''), g: null }));
    });
  }
  function keptGoal() { return session(function (st) { var v = JSON.parse(st.getItem(GOAL_KEY) || 'null'); return (v && v.g) || null; }); }
  function keepGoal(g) { session(function (st) { var v = JSON.parse(st.getItem(GOAL_KEY) || 'null') || { s: '' }; v.g = g; st.setItem(GOAL_KEY, JSON.stringify(v)); }); }
  // opts：who（対象の結果の名前）・onSample（見本の目標の章へ。無い時はリンクを出さない）・back（閉じるボタンの文言）
  function goalDialog(opts) {
    if (openDialog) return openDialog;
    var o = opts || {};
    var trigger = global.document.activeElement;
    var price = String(PRODUCTS.complete.price).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '円';
    openDialog = new Promise(function (resolveRaw) {
      // ダイアログの外（背景）は操作・読み上げの対象から外す（Tab で背景へ出ない）
      var inerted = [];
      var d = global.document;
      var overflow = d.body.style.overflow;
      function resolve(v) {
        openDialog = null;
        inerted.forEach(function (el) { el.removeAttribute('inert'); });
        d.removeEventListener('keydown', onKey, true);
        d.body.style.overflow = overflow;
        try { if (trigger && trigger.focus) trigger.focus(); } catch (e) { /* noop */ }
        resolveRaw(v);
      }
      // Escape：読み込み中・読み込めなかった時も、ダイアログの外にフォーカスがある時も閉じる
      function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); closeDialog(wrap); resolve(null); } }
      var wrap = d.createElement('div');
      wrap.className = 'edb-dialog';
      wrap.setAttribute('role', 'dialog');
      wrap.setAttribute('aria-modal', 'true');
      wrap.setAttribute('aria-labelledby', 'edbGoalTitle');
      wrap.innerHTML = '<div class="edb-panel"><div class="edb-top"><span>完全解析</span><button type="button" class="edb-x" data-edb-cancel aria-label="閉じる">閉じる</button></div>'
        + (o.who ? '<p class="edb-who">対象　' + esc(o.who) + '</p>' : '')
        + '<h2 id="edbGoalTitle" class="edb-title">目標をひとつ選ぶ</h2>'
        + '<p class="edb-note">選んだ目標に合わせて、いまのあなたが力を借りられる人物を読み解きます。支払い後は目標を変更できません。</p>'
        + '<div data-edb-goals><p class="edb-note">目標の一覧を読み込んでいます…</p></div>'
        + (o.onSample ? '<button type="button" class="edb-link" data-edb-sample>見本で目標の章を読む ›</button>' : '')
        + '<div class="edb-foot"><p class="edb-echo" data-edb-echo role="status">目標はまだ選ばれていません</p><p class="edb-price">' + price + '<small>（税込）</small></p></div>'
        + '<p class="edb-note edb-warn">支払い後は目標を変更できません。</p>'
        + '<p class="edb-msg" role="alert"></p>'
        + '<button type="button" class="edb-btn" data-edb-go disabled>' + price + 'で購入手続きへ</button>'
        + '<button type="button" class="edb-link edb-back" data-edb-cancel>' + esc(o.back || 'やめて元の画面に戻る') + '</button></div>';
      d.body.appendChild(wrap);
      d.body.style.overflow = 'hidden';
      var go = wrap.querySelector('[data-edb-go]');
      var msg = wrap.querySelector('.edb-msg');
      var echo = wrap.querySelector('[data-edb-echo]');
      wrap.querySelectorAll('[data-edb-cancel]').forEach(function (b) { b.onclick = function () { closeDialog(wrap); resolve(null); }; });
      var sm = wrap.querySelector('[data-edb-sample]');
      if (sm) sm.onclick = function () { closeDialog(wrap); resolve(null); o.onSample(); };
      d.addEventListener('keydown', onKey, true);
      Array.prototype.forEach.call(d.body.children, function (el) { if (el !== wrap && !el.hasAttribute('inert')) { el.setAttribute('inert', ''); inerted.push(el); } });
      wrap.setAttribute('tabindex', '-1');
      try { wrap.focus(); } catch (e) { /* noop */ }
      loadGoals().then(function (r) {
        var goals = (r.ok && r.body && r.body.catalog && r.body.catalog.goals) || [];
        var box = wrap.querySelector('[data-edb-goals]');
        if (!goals.length) { box.innerHTML = ''; msg.textContent = '目標の一覧を読み込めませんでした。時間をおいて、もう一度お試しください。'; return; }
        box.innerHTML = '<fieldset class="edb-goals"><legend class="edb-sr">目標（1つだけ）</legend>'
          + goals.map(function (g) {
            return '<label class="edb-goal"><input type="radio" name="edb-goal" value="' + esc(g.goalId) + '"><span><b>' + esc(g.label) + '</b><span>' + esc(g.description || '') + '</span></span></label>';
          }).join('') + '</fieldset>';
        function picked(i) { go.disabled = false; msg.textContent = ''; echo.textContent = '選んだ目標　' + i.parentNode.querySelector('b').textContent; keepGoal(i.value); }
        var kept = keptGoal(), first = null;
        box.querySelectorAll('input[name="edb-goal"]').forEach(function (i) {
          i.onchange = function () { picked(i); };
          if (kept && i.value === kept) { i.checked = true; picked(i); first = i; }
        });
        first = first || box.querySelector('input'); if (first) first.focus();
      });
      go.onclick = function () {
        var p = wrap.querySelector('input[name="edb-goal"]:checked');
        if (!p) { msg.textContent = errorText('mentor_goal_required'); return; }
        closeDialog(wrap);
        resolve(p.value);
      };
    });
    return openDialog;
  }

  // ---- 申込（全ての入口で共通）。成功すると同じタブで Stripe の決済画面へ移動する
  //   attempt：この購入操作の識別子（同じ操作の再試行は同じ値。サーバーは同じ注文・同じ決済画面を返す）
  // 申込は同時に1つだけ（どの入口のボタンでも、二度押しで注文を2つ作らない）
  var starting = null;
  function start(opts) {
    if (starting) return starting.then(function () { return { ok: false, error: 'in_progress', silent: true }; });
    starting = startOnce(opts).then(function (r) { starting = null; return r; }, function (e) { starting = null; throw e; });
    return starting;
  }
  async function startOnce(opts) {
    var o = opts || {};
    clearBuyFromMypage(); // 前の申込の印を残さない
    var info = PRODUCTS[o.product];
    if (!info) return { ok: false, error: 'invalid_request' };
    if (!contextOk(o.context)) return { ok: false, error: 'context_expired' };
    if (!salesOpen()) return { ok: false, error: 'sales_closed' };
    var goal = null;
    if (o.product === 'complete') {
      goal = o.goal || await goalDialog(o.dialog);
      if (!goal) return { ok: false, error: 'cancelled', silent: true };
    }
    track('checkout_start', { product: o.product, value: info.price, currency: 'JPY', source: o.source });
    // GA4 標準の購入ファネル（begin_checkout → purchase）。独自の checkout_start と同時に送る
    try {
      if (typeof global.gtag === 'function') global.gtag('event', 'begin_checkout', { diagnosis_type: 'eti', product_id: 'eti_' + o.product + '_v1', currency: 'JPY', value: info.price, source: o.source, items: [{ item_id: o.product, item_name: info.label, item_category: '元素診断', price: info.price, quantity: 1 }] });
    } catch (e) { /* 計測の失敗は画面に影響させない */ }
    var attempt = randomToken(18);
    if (!attempt) return { ok: false, error: 'unknown' };
    var body = { context: o.context, product: o.product, attempt: attempt };
    // GA4 の参照（購入を、申込の時点の利用者・流入元に結ぶ。lib/ga-ref.js）
    var gaRef = global.EdAnalytics && global.EdAnalytics.checkoutRef ? global.EdAnalytics.checkoutRef(o.source) : null;
    if (gaRef) body.ga = gaRef;
    if (goal) body.goal = goal;
    if (/^[a-z_]{1,32}$/.test(String(o.source || ''))) body.source = o.source;
    var r = await call('buy', body);
    // 通信の失敗は同じ購入操作のまま1回だけ再送する（二重の注文にならない）
    if (!r.ok && r.status === 0) r = await call('buy', body);
    if (!r.ok && (r.body.error === 'attempt_reused' || r.body.error === 'attempt_expired')) {
      body.attempt = randomToken(18);
      r = await call('buy', body);
    }
    if (r.ok && r.body && typeof r.body.checkoutUrl === 'string' && /^https:\/\/checkout\.stripe\.com\//.test(r.body.checkoutUrl)) {
      track('checkout_session_created', { product: o.product, value: info.price, currency: 'JPY', source: o.source });
      track('checkout_redirect', { product: o.product, value: info.price, currency: 'JPY', source: o.source });
      session(function (s) { s.setItem(RETURN_KEY, global.location.pathname + global.location.search + global.location.hash); });
      // マイページから申し込んだ時だけ、決済画面へ移る直前に印を付ける（ほかの入口・失敗した申込には残さない）
      if (o.fromMypage) markBuyFromMypage(r.body.linkRef);
      global.location.assign(r.body.checkoutUrl);
      return { ok: true };
    }
    var err = (r.body && r.body.error) || 'unknown';
    track('checkout_failed', { product: o.product, reason: err, source: o.source });
    return { ok: false, error: err };
  }
  // 決済を中止して戻った時の戻り先（この端末で申込を始めた画面）
  function returnPath() {
    var p = session(function (s) { return s.getItem(RETURN_KEY); });
    return typeof p === 'string' && /^\/[^/]/.test(p) ? p : '/';
  }

  // ---- レポート固有リンク
  function linkUrl(token) { return global.location.origin + '/report-link#t=' + token; }
  function rememberLink(token) { if (TOKEN_RE.test(String(token || ''))) session(function (s) { s.setItem(LINK_KEY, token); }); }
  function rememberedLink() { var t = session(function (s) { return s.getItem(LINK_KEY); }); return TOKEN_RE.test(String(t || '')) ? t : null; }
  // この端末で購入したレポートのうち、開いている診断結果（固有リンクの秘密値）のもの
  function deliveriesFor(resume) { return call('deliveries', { resume: resume }); }
  function openLink(token, open) { return call('link-open', { token: token, open: !!open }); }
  // マイページへの登録：秘密値はこのタブの sessionStorage にだけ置き、マイページ（ログインの後も含む）で登録する
  function startRegister(token, source, opts) {
    if (!TOKEN_RE.test(String(token || ''))) return false;
    var saved = session(function (s) { s.setItem(REGISTER_KEY, JSON.stringify({ t: token, at: Date.now() })); return true; });
    track('report_register_start', { source: source });
    // このタブに控えを置けない設定（Safari のプライベートなど）：マイページの URL の # で渡す（マイページはすぐに消す）
    if (!(opts && opts.stay)) global.location.assign(saved ? '/mypage.html' : '/mypage.html#reg=' + token);
    return true;
  }
  function takeRegisterIntent() {
    var raw = session(function (s) { var v = s.getItem(REGISTER_KEY); s.removeItem(REGISTER_KEY); return v; });
    try {
      var v = JSON.parse(raw || 'null');
      return v && TOKEN_RE.test(String(v.t || '')) && Date.now() - Number(v.at) < 2 * 60 * 60 * 1000 ? v.t : null;
    } catch (e) { return null; }
  }
  // マイページから申し込んだ印（このタブ）：支払いの後、レポートの入口がこのマイページへの登録に進む
  var BUY_MYPAGE_KEY = 'ed_buy_from_mypage_v1';
  //   印は、この購入の固有リンクの目印（サーバーが返すハッシュの先頭）と組。戻ってきた固有リンクが同じ時だけ登録に進む
  function markBuyFromMypage(ref) {
    if (!/^[0-9a-f]{16}$/.test(String(ref || ''))) return;
    session(function (s) { s.setItem(BUY_MYPAGE_KEY, JSON.stringify({ at: Date.now(), ref: ref })); });
  }
  function clearBuyFromMypage() { session(function (s) { s.removeItem(BUY_MYPAGE_KEY); }); }
  async function takeBuyFromMypage(token) {
    var raw = session(function (s) { var x = s.getItem(BUY_MYPAGE_KEY); s.removeItem(BUY_MYPAGE_KEY); return x; });
    var v = null;
    try { v = JSON.parse(raw || 'null'); } catch (e) { v = null; }
    if (!v || !v.ref || Date.now() - Number(v.at) > 2 * 60 * 60 * 1000) return false;
    try {
      var buf = await global.crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(token)));
      var hex = Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      return hex.slice(0, 16) === v.ref;
    } catch (e) { return false; }
  }
  // 登録の予定（期限内のものだけ）。期限切れは消す
  function peekRegisterIntent() { return registerIntentAt() !== null; }
  function peekRegisterToken() {
    if (registerIntentAt() === null) return null;
    try { var v = JSON.parse(session(function (s) { return s.getItem(REGISTER_KEY); }) || 'null'); return v && TOKEN_RE.test(String(v.t || '')) ? v.t : null; } catch (e) { return null; }
  }
  function registerIntentAt() {
    var raw = session(function (s) { return s.getItem(REGISTER_KEY); });
    try {
      var v = JSON.parse(raw || 'null');
      if (v && TOKEN_RE.test(String(v.t || '')) && Date.now() - Number(v.at) < 2 * 60 * 60 * 1000) return Number(v.at);
    } catch (e) { /* 下で消す */ }
    if (raw) session(function (s) { s.removeItem(REGISTER_KEY); });
    return null;
  }
  async function register(token) { return call('link-register', { token: token }, { token: await accountToken() }); }
  async function copyText(text) {
    try {
      if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) { await global.navigator.clipboard.writeText(text); return true; }
    } catch (e) { /* 下の方法へ */ }
    try {
      var d = global.document;
      var ta = d.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      d.body.appendChild(ta); ta.select();
      var ok = d.execCommand('copy');
      d.body.removeChild(ta);
      return !!ok;
    } catch (e) { return false; }
  }

  // ---- マイページ
  async function myReports() { return call('my-reports', {}, { token: await accountToken() }); }
  async function myOpen(delivery) { return call('my-report-open', { delivery: delivery }, { token: await accountToken() }); }
  async function myRegenerate(delivery) { return call('my-report-regenerate', { delivery: delivery }, { token: await accountToken() }); }

  // 共通の見た目（ダイアログ・ボタン）。ページの配色に合わせて控えめに
  function injectStyles() {
    var d = global.document;
    if (!d || d.getElementById('edb-style')) return;
    var s = d.createElement('style');
    s.id = 'edb-style';
    s.textContent = [
      '.edb-dialog{position:fixed;inset:0;z-index:2000;background:rgba(2,4,10,.8);display:flex;align-items:flex-end;justify-content:center;box-sizing:border-box;overscroll-behavior:contain}',
      '@media (min-width:640px){.edb-dialog{align-items:center;padding:24px}}',
      '.edb-panel{width:100%;max-width:560px;max-height:calc(100vh - 24px);max-height:calc(100dvh - 24px);overflow:auto;background:#0e1a2a;border:1px solid #2b3d55;border-radius:18px 18px 0 0;padding:6px 18px calc(18px + env(safe-area-inset-bottom));color:#f0f3ff;box-sizing:border-box;font-family:"Hiragino Sans","Noto Sans JP",system-ui,sans-serif;overflow-wrap:anywhere}',
      '@media (min-width:640px){.edb-panel{border-radius:18px}}',
      '.edb-top{display:flex;align-items:center;justify-content:space-between;color:#a9b9d0;font-size:14px;border-bottom:1px solid #24364c;margin-bottom:14px}',
      '.edb-x{min-width:44px;min-height:48px;border:0;background:none;color:#a9b9d0;font:inherit;cursor:pointer}',
      '.edb-who{margin:0 0 4px;font-size:14px;color:#a9b9d0}',
      '.edb-title{margin:0 0 8px;font-family:"Noto Serif JP","Hiragino Mincho ProN",serif;font-size:23px;letter-spacing:.04em}',
      '.edb-note{margin:0 0 14px;font-size:14px;line-height:1.7;color:#a9b9d0}',
      '.edb-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}',
      '.edb-goals{border:0;margin:0 0 6px;padding:0;min-width:0}',
      '.edb-goal{display:flex;gap:12px;align-items:flex-start;min-height:52px;padding:12px;border:1px solid #2b3d55;border-radius:12px;margin:0 0 8px;font-size:15px;line-height:1.6;cursor:pointer;box-sizing:border-box}',
      '.edb-goal:has(input:checked){border-color:#a0e3d4;background:#12283a}',
      '.edb-goal input{flex:none;width:20px;height:20px;margin:3px 0 0;accent-color:#a0e3d4}',
      '.edb-goal span span{display:block;color:#a9b9d0;font-size:13px}',
      '.edb-foot{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline;justify-content:space-between;margin-top:8px;padding-top:12px;border-top:1px solid #24364c}',
      '.edb-echo,.edb-price{margin:0;font-size:15px}.edb-price{font-size:20px;font-variant-numeric:tabular-nums}.edb-price small{font-size:13px;color:#a9b9d0}',
      '.edb-warn{margin:4px 0 12px;color:#e3c98c}',
      '.edb-msg{margin:0 0 8px;font-size:14px;color:#ffc4cf}.edb-msg:empty{display:none}',
      '.edb-btn{display:block;width:100%;min-height:52px;padding:8px 18px;border-radius:12px;border:0;color:#071621;font:inherit;font-size:16px;font-weight:700;cursor:pointer;background:#a0e3d4}',
      '.edb-btn[disabled]{opacity:.45;cursor:default}',
      '.edb-link{background:none;border:0;color:#a0e3d4;font:inherit;font-size:14px;cursor:pointer;padding:8px 0;min-height:44px;text-align:left}.edb-back{display:block;width:100%;color:#a9b9d0;text-align:center}',
      '.edb-dialog :focus-visible{outline:2px solid #fff;outline-offset:2px}',
      '.ed-legal-links{margin:10px 0 0;font-size:11.5px;line-height:1.9;text-align:center;color:inherit;opacity:.8;overflow-wrap:anywhere}',
      '.ed-legal-links a{color:inherit;text-decoration:underline;display:inline-block;padding:2px 4px}.ed-legal-links span[aria-hidden]{margin:0 2px;opacity:.6}',
      '.ed-legal-lead{display:block}',
    ].join('\n');
    d.head.appendChild(s);
  }
  if (global.document) {
    if (global.document.readyState === 'loading') global.document.addEventListener('DOMContentLoaded', injectStyles);
    else injectStyles();
  }

  global.EdBuy = {
    PRODUCTS: PRODUCTS, COMPLETE_NOTICE: COMPLETE_NOTICE, SHARE_NOTICE: SHARE_NOTICE, PDF_NOTICE: PDF_NOTICE,
    yen: yen, esc: esc, salesOpen: salesOpen, track: track, call: call, errorText: errorText,
    contextFromResume: contextFromResume, contextFromRecord: contextFromRecord, summary: summary, contextOk: contextOk,
    legalLinksHtml: legalLinksHtml, sampleHref: sampleHref, readFragment: readFragment, start: start, returnPath: returnPath, goalDialog: goalDialog, goalScope: goalScope,
    linkUrl: linkUrl, rememberLink: rememberLink, rememberedLink: rememberedLink, openLink: openLink, deliveriesFor: deliveriesFor,
    startRegister: startRegister, takeRegisterIntent: takeRegisterIntent, peekRegisterIntent: peekRegisterIntent, peekRegisterToken: peekRegisterToken, registerIntentAt: registerIntentAt, markBuyFromMypage: markBuyFromMypage, clearBuyFromMypage: clearBuyFromMypage, takeBuyFromMypage: takeBuyFromMypage, register: register,
    copyText: copyText, myReports: myReports, myOpen: myOpen, myRegenerate: myRegenerate, accountToken: accountToken,
  };
})(typeof window !== 'undefined' ? window : this);

// 見本ページ（/seien-sample・Preview だけ）：今の画面に、架空の人のデータを入れて動かす。
//   通信・保存・決済は起きない（/api/ への要求はすべてこの中で答える）。データは scripts/starconnect-sample-scenario.mjs が作る data.js。
(function () {
  var D = window.__SC_SAMPLE__, st = JSON.parse(JSON.stringify(D.state)), me = st.me, owned = {};
  window.__ED_PUBLIC_CONFIG__ = Object.freeze({ appEnv: 'preview', supabaseUrl: 'https://sample.invalid', supabaseAnonKey: 'sample', starconnectEnabled: true });
  var user = { id: 'sample', email: '', app_metadata: {}, identities: [], user_metadata: {} };
  var session = { access_token: 'x.' + btoa(JSON.stringify({ sub: 'sample' })) + '.y', user: user };
  var none = function () { return Promise.resolve({ data: null, error: null }); };
  window.supabase = { createClient: function () { return { auth: { getSession: function () { return Promise.resolve({ data: { session: session }, error: null }); }, getUser: function () { return Promise.resolve({ data: { user: user }, error: null }); }, onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; }, signOut: none }, from: function () { var b = {}; ['select', 'eq', 'order', 'limit', 'in', 'single', 'maybeSingle'].forEach(function (k) { b[k] = function () { return b; }; }); b.then = function (f, g) { return none().then(f, g); }; return b; }, rpc: none }; } };
  function note(t) { var n = document.getElementById('scSampleNote'); if (n) { n.textContent = t; clearTimeout(note.t); note.t = setTimeout(function () { n.textContent = LABEL; }, 5000); } }
  var LABEL = '見本：人物はすべて架空です。保存・決済はされません';
  function apply(c) {
    var a = c.args, R = st.rel, day = st.today, at = Date.now();
    if (c.fn === 'sendStar') R.starTransfers.push({ id: 's' + at, from: a[0], to: a[1], kind: R.starTransfers.some(function (t) { return t.from === a[1] && t.to === a[0]; }) ? 'reply' : 'new', day: day, at: 9e9 });
    if (c.fn === 'sendHeart') R.hearts.push({ id: 'h' + at, from: a[0], to: a[1], day: day, at: 9e9 });
    if (c.fn === 'withdrawReaction') { var k = a[2] === 'star' ? 'starTransfers' : 'hearts'; R[k] = R[k].filter(function (t) { return !(t.from === me && t.to === a[1]); }); }
    return { ok: true };
  }
  function answer(op, b) {
    if (op === 'state') return st;
    if (op === 'apply') { (b.calls || []).forEach(apply); return { ok: true }; }
    if (op === 'report-accept') { st.account.reportMine = b.on ? 'on' : 'off'; return { ok: true, on: b.on }; }
    if (op === 'report-buy' || op === 'pair-buy') { note('見本のため、支払いの画面には進みません'); return { error: 'sample' }; }
    if (op === 'pair-view') return D.pairView[b.orderId] || { ok: false, error: 'not_found' };
    if (op === 'pair-list') return D.pairList;
    var hit = (D[op] || {})[b.slug]; if (hit) return hit;
    return op === 'reactions' || op === 'save' ? { ok: true, people: [] } : { ok: false, error: 'not_found' };
  }
  var real = window.fetch;
  window.fetch = function (u, o) {
    var url = new URL(typeof u === 'string' ? u : u.url, location.href);
    if (url.pathname.indexOf('/api/') !== 0) return real.apply(this, arguments);
    var b = {}; try { b = JSON.parse((o && o.body) || '{}'); } catch (e) { /* 空のまま */ }
    var r = JSON.stringify(url.pathname === '/api/starconnect' ? answer(url.searchParams.get('op'), b) : {});
    return new Promise(function (ok) { setTimeout(function () { ok(new Response(r, { status: 200, headers: { 'Content-Type': 'application/json' } })); }, 120); });
  };
  if (!location.hash) history.replaceState(null, '', '#/connect');
  document.addEventListener('DOMContentLoaded', function () { var n = document.createElement('p'); n.id = 'scSampleNote'; n.setAttribute('role', 'status'); n.textContent = LABEL; n.style.cssText = 'margin:0;padding:8px 12px;text-align:center;font-size:12px;line-height:1.5;background:#e9d9a6;color:#1b1a22;position:relative;z-index:5'; document.body.insertBefore(n, document.body.firstChild); });
})();

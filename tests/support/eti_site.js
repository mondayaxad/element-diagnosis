// 元素診断の画面の試験の共通部品：手元のサーバー・差し替えた API・Playwright（外部へは接続しない）
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const { pipeFile } = require('../fixtures/serve_file');
const { previewPublicConfigJs } = require('../fixtures/server_env');
const CE = require('../../lib/complete-eligibility');
let chromium = null;
for (const p of ['playwright', '/opt/node22/lib/node_modules/playwright']) { try { ({ chromium } = require(p)); break; } catch (e) { /* 次を試す */ } }
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.mjs': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.svg': 'image/svg+xml' };
const RESUME = 'Rz0kEnSecretValueForResumeLink_ABCDEFGHIJKL';
const CTX = 'PurchaseContextToken_' + 'x'.repeat(60);
const LINK = 'LinkTokenForAnalysisReport_0123456789abcdef';
const REC_ID = '22222222-2222-4222-8222-222222222222';
const VERSIONS = { itemSetVersion: 'ETI-ITEM-2.0.0', scoringVersion: 'ETI-SCORE-2.0.0', translationModelVersion: 'ETI-TRANS-2.0.0', characterProfileVersion: 'ETI-CHAR-2.2.0', mirrorModelVersion: 'ETI-MIRROR-2.2.0' };

function supabaseJs(signedIn, rows) {
  return `window.supabase = { createClient() {
    const user = ${signedIn ? '{ id: "11111111-1111-4111-8111-111111111111", email: "owner@example.test" }' : 'null'}; const rows = ${JSON.stringify(rows || [])};
    function builder(table) { let one = false; const q = new Proxy({}, { get(_t, k) {
      if (k === 'then') return (res, rej) => Promise.resolve(table === 'diagnosis_sessions' ? { data: one ? rows[0] || null : rows, error: null }
        : table === 'profiles' ? { data: { onboarding_status: 'completed', newsletter_sync_status: 'synced', newsletter_sync_attempts: 1 }, error: null } : { data: one ? null : [], error: null }).then(res, rej);
      if (k === 'single' || k === 'maybeSingle') return () => { one = true; return q; };
      return () => q; } }); return q; }
    return { from: builder, rpc: async () => ({ data: null, error: null }), auth: { getUser: async () => ({ data: { user } }),
      getSession: async () => ({ data: { session: user ? { access_token: 'tok-user', user } : null } }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => ({}) } }; } };`;
}

async function startSite() {
  if (!chromium) return null;
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    let f = path.join(ROOT, decodeURIComponent(u.pathname === '/result' ? '/index.html' : u.pathname));
    if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html';
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
    return pipeFile(f, res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
  // 仕様書の例：水 × 弓 × フォンテーヌ ではなく、固定の回答（k=7）で作った符号
  const S = { base, browser, RESUME, CTX, LINK, REC_ID, VERSIONS, code: null };
  // api：op ごとの [status, body] または body を受け取る関数。route：最後に足す差し替え
  S.open = async (url, { width = 390, height = 844, scale = 1, api = {}, signedIn = false, rows = [], salesOpen = true, init = null, reducedMotion = 'reduce', route = null, code = null, text = 1 } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion });
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    p.__errors = []; p.__calls = [];
    p.on('pageerror', (e) => p.__errors.push(String(e)));
    await ctx.addInitScript(() => { window.__ev = []; window.gtag = function () { window.__ev.push(Array.from(arguments)); }; });
    if (init) await ctx.addInitScript(init);
    if (text !== 1) await ctx.addInitScript((t) => { addEventListener('DOMContentLoaded', () => { document.documentElement.style.zoom = t; }); }, text);
    const json = (r, s, b) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(b) });
    await ctx.route(/\/api\/public-config/, (r) => r.fulfill({ contentType: 'application/javascript', body: previewPublicConfigJs(salesOpen ? { completeSalesOpen: true, completeApiReady: true } : { completeApiReady: true }) }));
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route(/cdnjs\.cloudflare\.com|googletagmanager|jsdelivr/, (r) => r.fulfill({ contentType: 'application/javascript', body: '' }));
    await ctx.route(/supabase-js@2/, (r) => r.fulfill({ contentType: 'application/javascript', body: supabaseJs(signedIn, rows) }));
    await ctx.route('https://checkout.stripe.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<p>stripe</p>' }));
    await ctx.route('**/api/my-entitlements', (r) => json(r, 200, { purchased_by_version: {}, completeLookup: 'ok', records: {}, result_states: {} }));
    const summary = { diagnosedOn: '2026-12-24', element: '水', weapon: '弓', nation: 'フォンテーヌ', mirror: 'セノ' };
    const table = Object.assign({
      'result-open': (b) => (b.token === RESUME ? [200, { code: code || S.code, diagnosisVersion: 'ETI-2.0', versions: VERSIONS }] : [404, { error: 'result_not_found' }]),
      'result-link': [200, { ok: true }],
      'buy-context': [200, { context: CTX, summary, eligible: { analysis: true, complete: true } }],
      'buy-summary': [200, { summary, eligible: { analysis: true, complete: true } }],
      'guest-goals': [200, { salesOpen: true, catalog: CE.MENTOR_CATALOG }],
      buy: (b) => [200, { checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_fake', product: b.product }],
      'my-reports': [200, { reports: [], records: [] }],
      deliveries: [200, { purchases: [] }],
    }, api);
    await ctx.route('**/api/complete-checkout?op=*', async (r) => {
      const op = new URL(r.request().url()).searchParams.get('op');
      const body = JSON.parse(r.request().postData() || '{}');
      p.__calls.push({ op, body, url: r.request().url() });
      const h = table[op];
      const out = typeof h === 'function' ? await h(body) : h || [404, { error: 'not_found' }];
      if (out === 'abort') return r.abort();
      return json(r, out[0], out[1]);
    });
    if (route) await route(ctx);
    await p.goto(base + url);
    return p;
  };
  S.result = async (o = {}) => { const p = await S.open('/result#r=' + RESUME, o); await p.waitForSelector('#recordCard'); return p; };
  S.events = (p, name) => p.evaluate((n) => window.__ev.filter((e) => e[0] === 'event' && e[1] === n).map((e) => e[2]), name);
  S.calls = (p, op) => p.__calls.filter((c) => c.op === op);
  const t = await S.open('/');
  S.code = await t.evaluate(() => { const a = {}; ETI_V2_QUESTIONS.forEach((q, i) => { a[q.id] = ((i * 7) % 5) - 2; }); return ETIv2.encodeAnswersV2(a, ETI_V2_QUESTIONS); }); // eslint-disable-line no-undef
  await t.context().close();
  S.close = async () => { await browser.close(); server.close(); };
  return S;
}
module.exports = { startSite, ROOT, hasBrowser: !!chromium };

// 実物の mypage.html を、旗（STARCONNECT_ENABLED）を立て、ログイン済みを模して開き、スターコネクトのページを順にたどる（実データではない）。
//   /api/starconnect は本物の処理（lib/starconnect.mjs）を、メモリ上の DB（tests/fixtures/fake_starconnect_db.js）と偽の Stripe で動かす。
//   supabase-js・その他の /api/* は模擬。出力の最後の行に JSON で確認結果を出す。
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = path.join(REPO, 'dist');
const OUT = process.argv[2];
const { PREVIEW_ENV } = require(path.join(REPO, 'tests/fixtures/server_env'));
const { fakeStripe } = require(path.join(REPO, 'tests/fixtures/fake_stripe'));
const { createFakeDb } = require(path.join(REPO, 'tests/fixtures/fake_starconnect_db'));
const { createHandler } = await import(pathToFileURL(path.join(REPO, 'lib/starconnect.mjs')).href);
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml' };

const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/mypage') p = '/mypage.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('{}'); return; }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
}).listen(0);
const base = `http://localhost:${srv.address().port}`;

const db = createFakeDb();
const stripe = fakeStripe();
const ENV = { ...PREVIEW_ENV, STARCONNECT_ENABLED: 'true', STARCONNECT_PAIR_SALES_OPEN: process.env.SALES === '0' ? 'false' : 'true', COMPLETE_CHECKOUT_ORIGIN: 'https://element-diagnosis-git-release-c-preview-nmkw0322-4497s-projects.vercel.app' };
const handler = createHandler({ env: ENV, fetchImpl: db.fetchImpl, stripeFactory: stripe.factory, logger: { error(...a) { if (process.env.DEBUG) console.error('SCERR', JSON.stringify(a).slice(0, 300)); } } });
const S1 = { personality: { E: 60, O: 55, C: 70, A: 65, N: 30 }, style: { AGY: 50, REL: 70, ROL: 60, REF: 55, AUT: 40 }, values: { SD: 50, ST: 45, HE: 60, AC: 70, PO: 35, SE: 55, CO: 50, TR: 40, BE: 75, UN: 65 } };
const S2 = { personality: { E: 40, O: 70, C: 45, A: 60, N: 50 }, style: { AGY: 65, REL: 45, ROL: 50, REF: 70, AUT: 60 }, values: { SD: 70, ST: 65, HE: 50, AC: 55, PO: 45, SE: 40, CO: 35, TR: 30, BE: 60, UN: 70 } };
db.addRecord(db.addUser('t'), S1);
db.addRecord(db.addUser('t2'), S2);
async function call(op, body, token) {
  const res = { statusCode: 0, headers: {}, body: '', setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { this.body = b || ''; return this; } };
  const req = { method: 'POST', url: `/api/starconnect?op=${op}`, headers: { host: new URL(base).host, origin: base, 'content-type': 'application/json', authorization: 'Bearer ' + token }, body: JSON.stringify(body || {}) };
  await handler(req, res, op); return res;
}
// もう1人の会員（公開・一覧に載せる・相性解析は全会員に許可）
await call('save', { shared: { name: 'テスト旅人B', headline: 'よろしく' }, published: true, listed: true }, 't2');
const v = await call('save', { pairVisibility: 'members', pairConsent: true }, 't2');
if (v.statusCode !== 200) { console.log('seed failed', v.body); process.exit(1); }

const STUB = `
(function(){
  var user={id:'u-1',email:'tester@example.com',app_metadata:{provider:'email'},identities:[{provider:'email'}],user_metadata:{}};
  var session={access_token:'t',user:user};
  function builder(table){
    var b={};
    ['select','eq','order','limit','in','neq','gte','lte','is','match'].forEach(function(m){ b[m]=function(){return b;}; });
    b.single=b.maybeSingle=function(){ return Promise.resolve(table==='profiles'?{data:{onboarding_status:'completed'},error:null}:{data:null,error:null}); };
    b.then=function(res,rej){ return Promise.resolve({data:[],error:null}).then(res,rej); };
    return b;
  }
  var client={ auth:{ getUser:async function(){return {data:{user:user},error:null};}, getSession:async function(){return {data:{session:session},error:null};},
      onAuthStateChange:function(cb){ setTimeout(function(){cb('INITIAL_SESSION',session);},0); return {data:{subscription:{unsubscribe:function(){}}}}; },
      signOut:async function(){return {error:null};}, getUserIdentities:async function(){return {data:{identities:user.identities},error:null};} },
    from:builder, rpc:async function(){return {data:null,error:null};}, channel:function(){return {on:function(){return this;},subscribe:function(){return this;}};} };
  window.supabase={createClient:function(){return client;}};
})();`;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errs = [];
let AS = null; let lastBuy = null;
const scCalls = [];
page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.route('**/*', async (route) => {
  const rq = route.request();
  const u = new URL(rq.url());
  if (u.hostname === 'cdn.jsdelivr.net' && /supabase/.test(u.pathname)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: STUB });
  if (u.pathname === '/api/public-config') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.__ED_PUBLIC_CONFIG__=Object.freeze({appEnv:'preview',supabaseUrl:'https://qelqehkigydgrwedbgtr.supabase.co',supabaseAnonKey:'sb_publishable_x',projectRef:'qelqehkigydgrwedbgtr',completeSalesOpen:false,completeApiReady:false,jaganSalesOpen:false,starconnectEnabled:${process.env.FLAG !== '0'},starconnectPairSalesOpen:${process.env.SALES !== '0'}});` });
  if (u.hostname === 'localhost' && /\/(mypage|seien)(\.html)?$/.test(u.pathname)) { const html = fs.readFileSync(path.join(ROOT, /seien/.test(u.pathname) ? 'seien.html' : 'mypage.html'), 'utf8').replace(/ integrity="[^"]+"/g, '').replace(/ crossorigin="anonymous"/g, ''); return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }); }
  if (u.pathname === '/api/starconnect') {
    const op = u.searchParams.get('op'); scCalls.push(op);
    const tok = (rq.headers().authorization || '').replace(/^Bearer /, '');
    const r = await call(op, JSON.parse(rq.postData() || '{}'), AS || tok);
    if (op === 'pair-buy') lastBuy = r.body;
    return route.fulfill({ status: r.statusCode, contentType: 'application/json', body: r.body || '{}' });
  }
  if (u.pathname.startsWith('/api/')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  if (u.hostname === 'localhost') return route.continue();
  return route.abort();
});
const shot = async (n) => { if (OUT) await page.screenshot({ path: `${OUT}-${n}.png`, fullPage: true }); };
const visible = () => page.evaluate(() => { const s = [...document.querySelectorAll('[data-sc-page]')].filter((x) => !x.hidden); return s.map((x) => x.getAttribute('data-sc-page')); });
const info = { errs };
await page.goto(base + '/mypage.html', { waitUntil: 'load' });
if (process.env.FLAG === '0') {
  await page.waitForTimeout(3000);
  info.navs = await page.locator('[data-sc-nav]').count();
  info.pages = await page.locator('[data-sc-page]').count();
  info.scCalls = scCalls;
  console.log(JSON.stringify(info)); await browser.close(); srv.close(); process.exit(0);
}
await page.waitForSelector('[data-sc-nav]', { timeout: 20000 });
info.navs = await page.locator('[data-sc-nav]').evaluateAll((a) => a.map((x) => x.textContent));
info.first = await visible();
// プロフィールを作る
await page.waitForSelector('#sc-create', { timeout: 10000 });
await shot('1-create');
await page.fill('#sc-c-name', 'テスト旅人A');
await page.locator('#sc-create button[type=submit]').click();
await page.waitForSelector('#sc-edit-open', { timeout: 10000 });
info.profileText = (await page.locator('#sc-profile').innerText()).replace(/\s+/g, ' ').slice(0, 200);
await shot('2-profile');
// 編集：X の形の誤りは保存しない、正しい形は保存する
await page.click('#sc-edit-open');
await page.waitForSelector('#sc-edit-form');
await page.fill('#sc-e-x', 'https://example.com/a');
await page.locator('#sc-edit-form button[type=submit]').click();
await page.waitForFunction(() => (document.getElementById('sc-e-msg') || {}).textContent, null, { timeout: 5000 });
info.xBad = await page.locator('#sc-e-msg').textContent();
await page.fill('#sc-e-x', '@tester_a');
await page.fill('#sc-e-about', 'こんにちは');
await page.locator('#sc-edit-form button[type=submit]').click();
await page.waitForFunction(() => /x\.com\/tester_a/.test(document.getElementById('sc-profile').innerHTML), null, { timeout: 5000 });
info.xSaved = true;
// 各ページ
for (const id of ['records', 'card', 'shop', 'settings', 'connections']) {
  await page.click(`[data-sc-nav="${id}"]`); await page.waitForTimeout(400);
  info['page_' + id] = await visible();
  info['hash_' + id] = await page.evaluate(() => location.hash);
}
await shot('3-connections');
// 設定：公開して一覧に載せる（同意なしで公開範囲を変えると止まる）
await page.click('[data-sc-nav="settings"]'); await page.waitForSelector('#sc-s-pub');
await page.check('#sc-s-pub'); await page.check('#sc-s-list');
await page.locator('#sc-settings input[type=radio][value="members"]').check();
await page.locator('#sc-settings button[type=submit]').click();
await page.waitForFunction(() => (document.getElementById('sc-s-msg') || {}).textContent, null, { timeout: 5000 });
info.noConsent = await page.locator('#sc-s-msg').textContent();
await page.locator('#sc-settings input[type=radio][value="private"]').check();
await page.locator('#sc-settings button[type=submit]').click();
await page.waitForTimeout(800);
info.settingsSaved = await page.locator('#sc-s-msg').textContent();
await shot('4-settings');
// つながり：B を開いてハート・スター・相性解析の申込
await page.click('[data-sc-nav="connections"]');
await page.waitForSelector('[data-sc-person]', { timeout: 10000 });
info.people = await page.locator('[data-sc-person]').count();
await page.locator('[data-sc-person]').first().click();
await page.waitForSelector('[data-sc-heart]', { timeout: 10000 });
await page.locator('[data-sc-heart]').click(); await page.waitForTimeout(500);
info.heartBtn = await page.locator('[data-sc-heart]').textContent();
await page.locator('[data-sc-star]').click(); await page.waitForTimeout(800);
info.pairBtn = await page.locator('[data-sc-pairbuy]').count();
info.pairText = (await page.locator('#sc-person-view').innerText()).replace(/\s+/g, ' ').slice(0, 300);
await shot('5-person');
let checkoutUrl = null;
page.on('request', (r) => { if (/stripe|checkout/.test(r.url())) checkoutUrl = r.url(); });
if (info.pairBtn) { await page.locator('[data-sc-pairbuy]').click(); await page.waitForTimeout(1500); }
const buy = JSON.parse(lastBuy || '{}'); info.lastBuy = String(lastBuy).slice(0, 300);
info.buyOk = !!(buy.checkoutUrl && /^https:\/\/checkout\.stripe\.com\//.test(buy.checkoutUrl) && buy.orderId);
if (info.buyOk) {
  // 決済を済ませたことにして戻る
  stripe.pay(buy.checkoutUrl.split('/').pop());
  await page.goto(base + '/mypage.html?sc_pair=' + buy.orderId + '#/connections', { waitUntil: 'load' });
  await page.waitForSelector('[data-sc-pairread], a[href*="realpair"]', { timeout: 20000 }).catch(() => {});
  info.afterPay = (await page.locator('#sc-pair-records, #sc-connections').allInnerTexts()).join(' ').replace(/\s+/g, ' ').slice(0, 400);
  info.afterPayUrl = await page.evaluate(() => location.pathname + location.search + location.hash);
  await shot('6-paid');
  // 購入者として読む
  await page.goto(base + '/seien.html#/realpair/' + buy.orderId, { waitUntil: 'load' });
  await page.waitForTimeout(4000);
  info.readBuyer = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 300);
  info.readBuyerHasNames = /テスト旅人A/.test(info.readBuyer) && /テスト旅人B/.test(info.readBuyer);
  await shot('7-report-buyer');
  // 相手（B）として読む（無料の逆視点）
  AS = 't2';
  await page.goto(base + '/seien.html?x=1#/realpair/' + buy.orderId, { waitUntil: 'load' });
  await page.waitForTimeout(4000);
  info.readSubject = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 300);
  await shot('8-report-subject');
  // 2回目の申込はしない（同じ二人）
  AS = null;
  const again = await call('pair-quote', { slug: JSON.parse((await call('people', {}, 't')).body).people?.[0]?.slug }, 't');
  info.quoteAgain = again.body.slice(0, 200);
  // 禁止語が本文に無い
  const banned = ['そうです', 'かもしれません', '可能性があります', 'から算出'];
  info.banned = banned.filter((w) => (info.readBuyer + info.readSubject).includes(w));
}
info.overflowX = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
info.scCalls = [...new Set(scCalls)];
console.log(JSON.stringify(info));
await browser.close(); srv.close();

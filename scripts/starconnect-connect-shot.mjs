// 「つながり」（今日の紹介／届いた反応／旅の仲間／相性を確かめる）の画面確認。実データではない。
//   /api/starconnect は本物の処理を、メモリ上の DB と偽の Stripe で動かす（starconnect-live-shot.mjs と同じ方式）。
//   使い方：node scripts/build-public.js && node scripts/starconnect-connect-shot.mjs [画像の出力先フォルダ]。最後の行に JSON。
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = path.join(REPO, 'dist'), OUT = process.argv[2];
const { PREVIEW_ENV } = require(path.join(REPO, 'tests/fixtures/server_env'));
const { fakeStripe } = require(path.join(REPO, 'tests/fixtures/fake_stripe'));
const { createFakeDb } = require(path.join(REPO, 'tests/fixtures/fake_starconnect_db'));
const { createHandler } = await import(pathToFileURL(path.join(REPO, 'lib/starconnect.mjs')).href);
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end('{}'); return; }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
}).listen(0);
const base = `http://localhost:${srv.address().port}`;
const db = createFakeDb(), stripe = fakeStripe(), ADMIN_ID = db.addUser('adm');   // adm：運営の担当者（架空）
const ORIGIN = 'https://element-diagnosis-git-release-c-preview-nmkw0322-4497s-projects.vercel.app';
const handler = createHandler({ env: { ...PREVIEW_ENV, STARCONNECT_ENABLED: 'true', STARCONNECT_PAIR_SALES_OPEN: 'true', STARCONNECT_REPORT_SALES_OPEN: 'true', STARCONNECT_ADMIN_USER_IDS: ADMIN_ID, COMPLETE_CHECKOUT_ORIGIN: ORIGIN }, fetchImpl: db.fetchImpl, stripeFactory: stripe.factory, logger: { error(...a) { if (process.env.DEBUG) console.error('SCERR', JSON.stringify(a).slice(0, 300)); } } });
async function call(op, body, token) {
  const res = { statusCode: 0, headers: {}, body: '', setHeader() {}, end(b) { this.body = b || ''; return this; } };
  await handler({ method: 'POST', url: `/api/starconnect?op=${op}`, headers: { host: new URL(base).host, origin: base, 'content-type': 'application/json', authorization: 'Bearer ' + token }, body: JSON.stringify(body || {}) }, res, op);
  return { status: res.statusCode, body: JSON.parse(res.body || '{}') };
}
const must = (r, w) => { if (r.status !== 200 || r.body.ok === false) throw new Error(w + ' ' + r.status + JSON.stringify(r.body).slice(0, 200)); return r.body; };
const REC = (k) => ({ personality: { E: 40 + k, O: 70 - k, C: 45 + k, A: 60, N: 50 - k }, style: { AGY: 65 - k, REL: 45 + k, ROL: 50, REF: 70 - k, AUT: 60 }, values: { SD: 70 - k, ST: 65, HE: 50, AC: 55 + k, PO: 45, SE: 40 + k, CO: 35, TR: 30, BE: 60, UN: 70 } });
const ID = {}, row = (t) => db.T.sc_profiles.find((p) => p.id === ID[t]);
// 架空の旅人。rec: 診断あり／x: X／vis: 相性解析の受付
async function member(t, name, shared, o = {}) {
  const uid = db.addUser(t); if (o.rec !== false) db.addRecord(uid, REC(o.k || 0), o);
  const p = must(await call('save', { shared: { name }, published: true, listed: o.listed !== false }, t), 'save').profile; ID[t] = p.id;
  if (Object.keys(shared || {}).length) must(await call('apply', { calls: [{ fn: 'setShared', args: [p.id, p.id, shared] }] }, t), 'shared');
  if (o.x) row(t).x_url = 'https://x.com/' + o.x;
  if (o.vis) must(await call('save', { pairVisibility: o.vis, pairConsent: true }, t), 'vis');
  return p.id;
}
let opn = 0;
const star = async (a, b) => must(await call('apply', { calls: [{ fn: 'sendStar', args: [ID[a], ID[b], 'op' + (++opn), '', ''] }] }, a), 'star');
const heart = async (a, b) => must(await call('apply', { calls: [{ fn: 'sendHeart', args: [ID[a], ID[b]] }] }, a), 'heart');
const buy = async (a, b, pay = true) => { const n = Object.keys(stripe.st.sessions).length; const r = must(await call('pair-buy', { slug: row(b).slug }, a), 'buy'); const s = Object.values(stripe.st.sessions)[n]; if (pay) { stripe.pay(s.id); must(await call('pair-confirm', { orderId: r.orderId }, a), 'confirm'); } return r.orderId; };

const NIGHT = '21:00〜23:59';
await member('t', '白川', { headline: '夜に探索しています', oshi: ['放浪者', '鍾離'], likes: ['世界探索', 'ゲーム内撮影'], hours: NIGHT, platform: 'PC' }, { x: 'demo_me', vis: 'members' });
await member('rin', '凛', { headline: '静かな景色を探して旅しています', oshi: ['放浪者'], likes: ['世界探索'], hours: NIGHT, platform: 'PC' }, { x: 'demo_rin', vis: 'members', element: '氷', weapon: '弓', k: 5 });
await member('haru', '長い名前の旅人さんその一二三四五六七八九十', { headline: 'ひとことも少し長めに書いています。探索と写真が好きで、週末の夜によくいます。', likes: ['世界探索'] }, { x: 'demo_long_handle', vis: 'companions', k: 8 });
await member('plain', 'みお', {}, { rec: false, vis: null });
await member('s1', '水瀬', { headline: 'のんびり写真を撮っています', play: ['ゲーム内撮影'] }, { x: 'demo_minase', vis: 'members', element: '水', weapon: '法器', k: 3, listed: false });
await member('h1', '紫苑', { headline: '夜の探索に行きましょう' }, { rec: false, listed: false });
await member('m1', '伊織', { headline: '週末に遊んでいます', oshi: ['鍾離'], likes: ['世界探索'] }, { x: 'demo_iori', vis: 'members', element: '岩', weapon: '片手剣', k: 2, listed: false });
await member('m2', 'そら', { headline: '景色のよい場所が好きです' }, { vis: 'members', k: 7, listed: false });
await member('m3', '灯', { likes: ['世界探索'] }, { x: 'demo_akari', vis: 'members', k: 9, listed: false });
await star('m1', 't'); await star('t', 'm1'); await star('m2', 't'); await star('t', 'm2'); await star('m3', 't'); await star('t', 'm3');
// 1日3人の上限を使い切ったので、仲間づくりの分は前日にずらす
const shift = () => { for (const T of ['sc_stars', 'sc_hearts']) db.T[T].forEach((r) => { r.created_at = new Date(Date.parse(r.created_at) - 864e5).toISOString(); if (r.day) r.day = new Date(Date.parse(r.day) - 864e5).toISOString().slice(0, 10); }); };
shift();
await star('s1', 't'); await heart('s1', 't'); await heart('h1', 't');
await buy('t', 'm1'); await buy('m2', 't'); await buy('t', 'm3', false);
// 今日のスターを使い切った人
await member('lim', '上限の旅人', { likes: ['世界探索'] }, { listed: false }); await star('lim', 'm1'); await star('lim', 'm2'); await star('lim', 'm3');
// 誰もいない人・未診断の人
await member('solo', '一人旅', {}, { rec: false, listed: false });

const browser = await chromium.launch();
const errs = [], ops = [], fail = new Set(), info = { errs }; let AS = 't', hold = null;
const STUB = `(function(){var user={id:'u-1',email:'tester@example.com',app_metadata:{provider:'email'},identities:[{provider:'email'}],user_metadata:{}},session={access_token:'x.'+btoa(JSON.stringify({sub:'u-1'}))+'.y',user:user};
function builder(t){var b={};['select','eq','order','limit','in','neq','gte','lte','is','match'].forEach(function(m){b[m]=function(){return b;};});b.single=b.maybeSingle=function(){return Promise.resolve(t==='profiles'?{data:{onboarding_status:'completed'},error:null}:{data:null,error:null});};b.then=function(r,j){return Promise.resolve({data:[],error:null}).then(r,j);};return b;}
window.supabase={createClient:function(){return {auth:{getUser:async function(){return {data:{user:user},error:null};},getSession:async function(){return {data:{session:session},error:null};},onAuthStateChange:function(cb){setTimeout(function(){cb('INITIAL_SESSION',session);},0);return {data:{subscription:{unsubscribe:function(){}}}};},signOut:async function(){return {error:null};}},from:builder,rpc:async function(){return {data:null,error:null};}};}};})();`;
async function open(w = 390, h = 844, scale = 1) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, hasTouch: w < 700 });
  const page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await page.route('**/*', async (route) => {
    const rq = route.request(), u = new URL(rq.url());
    if (u.hostname === 'cdn.jsdelivr.net' && /supabase/.test(u.pathname)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: STUB });
    if (u.pathname === '/api/public-config') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.__ED_PUBLIC_CONFIG__=Object.freeze({appEnv:'preview',supabaseUrl:'https://qelqehkigydgrwedbgtr.supabase.co',supabaseAnonKey:'sb_publishable_x',projectRef:'qelqehkigydgrwedbgtr',completeSalesOpen:false,completeApiReady:false,jaganSalesOpen:false,starconnectEnabled:true,starconnectPairSalesOpen:true});` });
    if (u.hostname === 'localhost' && u.pathname === '/seien.html') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(ROOT, 'seien.html'), 'utf8').replace(/ integrity="[^"]+"/g, '').replace(/ crossorigin="anonymous"/g, '') });
    if (u.pathname === '/api/starconnect') {
      const op = u.searchParams.get('op'), b = JSON.parse(rq.postData() || '{}');
      ops.push(op === 'apply' ? 'apply:' + b.calls.map((c) => c.fn).join('+') : op);
      if (hold && hold.op === op) await hold.p;
      if (fail.has(op)) return route.abort();
      const r = await call(op, b, AS); return route.fulfill({ status: r.status, contentType: 'application/json', body: JSON.stringify(r.body) }).catch(() => {});
    }
    if (u.hostname === 'checkout.stripe.com') return route.fulfill({ status: 200, contentType: 'text/html', body: 'stripe' });
    if (u.pathname.startsWith('/api/')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    if (u.hostname === 'localhost') return route.continue();
    return route.abort();
  });
  const g = {
    page, ctx, go: async (x = '#/connect') => { await page.goto(base + '/seien.html?r=' + Math.random() + x, { waitUntil: 'load' }); await page.waitForSelector('.conn2', { timeout: 12000 }).catch(async (e) => { info.body = (await page.innerText('body')).slice(0, 300); throw e; }); await page.waitForTimeout(700); },
    tab: async (k) => { await page.click('#cxt-' + k); await page.waitForTimeout(120); },
    text: async (s = '.conn2') => (await page.locator(s).first().innerText()).replace(/\s+/g, ' '),
    pair: async (t) => { await page.click(`#cx-${ID[t]} .cx-pair, #cx-${ID[t]} + .cx-pair`); await page.waitForTimeout(500); return g.text('#sheet'); },
    shot: async (n, full = true) => { if (OUT) await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: full }); },
    over: () => page.evaluate(() => { const W = document.documentElement.clientWidth, bad = [...document.querySelectorAll('.conn2 *, #sheet *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > W + 1 || r.left < -1) && !e.closest('.cx-line,.cx-name,.vh'); }).map((e) => e.className && e.className.baseVal === undefined ? e.className : e.tagName); return { x: document.documentElement.scrollWidth - W, bad: [...new Set(bad)].slice(0, 5) }; }),
    small: () => page.evaluate(() => [...document.querySelectorAll('.conn2 button, .conn2 a, #sheet button, #sheet a')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 43.5 && !e.matches('.cx-name,.cx-ava,.info-btn,.cx-dot')).map((e) => e.className + ':' + Math.round(e.getBoundingClientRect().height))),
  };
  return g;
}
const since = async (fn) => { const n = ops.length; await fn(); return ops.slice(n); };
const { default: scenario } = await import(pathToFileURL(path.join(REPO, 'scripts', path.basename(process.env.SCENARIO || 'starconnect-connect-scenario.mjs'))).href);
try { await scenario({ member, open, info, ops, fail, ID, db, stripe, star, heart, row, since, call, ORIGIN, base, as: (t) => { AS = t; }, setHold: (h) => { hold = h; } }); } catch (e) { info.crash = String(e.stack || e).slice(0, 900); info.ops = ops.slice(-12); }
console.log(JSON.stringify(info)); await browser.close(); srv.close(); process.exit(0);

// 実物の mypage.html・seien.html を、旗（STARCONNECT_ENABLED）を立て、ログイン済みを模して開き、スターコネクトの画面を順にたどる（実データではない）。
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
const text = async () => (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');
const info = { errs };
const STEP = process.env.STEP || 'explore';
// 描かれた全フレームで、旧ページの枠（TOPへ戻る・読み込み中…）が見えないこと（最初の表示）
await page.addInitScript(() => { if (!/mypage/.test(location.pathname)) return; window.__f = []; const f = () => { const q = (s) => document.querySelector(s), tl = q('.top-link'); if (document.body && window.__f.length < 400) window.__f.push([!!(tl && tl.offsetParent), !!q('.loading'), !!q('.sc-boot')]); requestAnimationFrame(f); }; requestAnimationFrame(f); });
await page.goto(base + '/mypage.html', { waitUntil: 'load' });
if (process.env.FLAG === '0') {
  await page.waitForTimeout(3000);
  info.appbar = await page.locator('.sc-appbar').count();
  info.tabbar = await page.locator('.sc-tabbar').count();
  info.scCalls = scCalls;
  info.seienLinks = await page.locator('a[href^="/seien"]').count();
  info.title = await page.locator('[data-sc-view="hub"] .sc-ttl').first().textContent().catch(() => null);
  info.cards = await page.locator('.sc-ak').count();
  console.log(JSON.stringify(info)); await browser.close(); srv.close(); process.exit(0);
}
if (OUT) await page.screenshot({ path: `${OUT}-boot.png` });
await page.waitForSelector('[data-sc-view="hub"] .sc-ak', { timeout: 20000 });
info.boot = await page.evaluate(() => ({ top: window.__f.filter((x) => x[0]).length, loading: window.__f.filter((x) => x[1]).length, skel: window.__f.filter((x) => x[2]).length > 0, left: !!document.querySelector('.sc-boot') }));
info.records = { appbar: await page.locator('.sc-appbar').count(), title: await page.locator('.sc-ttl').first().textContent(), tabs: await page.locator('.sc-tabbar a').allTextContents(), current: await page.locator('.sc-tabbar a.on').textContent() };
await page.waitForSelector('#sc-pair-records section', { state: 'attached', timeout: 10000 });
// 私の記録（入口）：証のカード（元素・邪眼）・コレクション・入口の一覧
info.hub = { cards: await page.locator('.sc-ak').count(), locked: await page.locator('.sc-ak.locked').count(), links: (await page.locator('.sc-frow .t b').allTextContents()), recordsHidden: await page.locator('[data-sc-view="records"]').isHidden() };
await shot('0-records');
await page.locator('.sc-frow a[href="#records"]').first().click(); await page.waitForTimeout(300);
info.hub.recordsShown = await page.locator('[data-sc-view="records"]').isVisible();
await page.goBack(); await page.waitForTimeout(300);
info.hub.backToHub = await page.locator('[data-sc-view="hub"]').isVisible();
const B = JSON.parse((await call('me', {}, 't2')).body).profile;
const go = async (h, wait = 2000) => { await page.goto(base + '/seien.html' + h, { waitUntil: 'load' }); await page.waitForTimeout(wait); };
// 私のページ（はじめて）：公開する
await go('#/me');
info.meFirst = (await text()).slice(0, 160);
await shot('1-me-first');
await page.getByText('確認して公開する').first().click(); await page.waitForTimeout(600);
// 追補v2 §2：公開確認（実際のプレビュー・既定の説明・公開／今は公開しない）を経て公開する
info.publishConfirm = (await page.locator('#sheet').innerText().catch(() => '')).slice(0, 800);
await shot('1b-publish-confirm');
await page.getByText('この内容で公開する').first().click(); await page.waitForTimeout(1500);
info.afterPublishClick = (await text()).slice(0, 1500);
await shot('2-publish');
for (const h of ['#/connect', '#/shop', '#/settings']) { await go(h); info['v' + h.replace(/[#\/]+/g, '_')] = (await text()).slice(0, 1500); await shot('3' + h.replace(/[#\/]+/g, '_')); }
// X・SNS は「プロフィールを編集」で入れる（運営者の指示で設定から移動）
await go('#/me');
const openEditor = async () => { await page.locator('[data-act="prof-quick"]').first().click(); await page.waitForSelector('#quickForm input[name="sns_x"]'); };
await openEditor();
await page.fill('#quickForm input[name="sns_x"]', 'https://example.com/a'); await page.locator('#quickForm button[type=submit]').click(); await page.waitForTimeout(1200);
info.xBad = await page.locator('#quickForm .xf-e').textContent().catch(() => '');
await page.fill('#quickForm input[name="sns_x"]', '@tester_a'); await page.locator('#quickForm button[type=submit]').click(); await page.waitForTimeout(2000);
info.xSaved = JSON.parse((await call('me', {}, 't')).body).profile.xUrl;
info.xIcon = await page.locator('a[href="https://x.com/tester_a"]').count();
// 右上の編集・共有・見え方と、X と同じ簡単な編集（アイコン・背景・ひとことだけ）
await go('#/me');
info.topBar = await page.locator('.pf-bar.own-top [data-act]').evaluateAll((a) => a.map((x) => x.getAttribute('data-act')).join(','));
await page.locator('[data-act="prof-quick"]').click(); await page.waitForSelector('#quickForm input[name="name"]');
info.quickUploads = await page.locator('#sheet input[type=file]').evaluateAll((a) => a.map((x) => x.getAttribute('data-mupload')).join(','));
info.quickFields = await page.locator('#quickForm input, #quickForm select, #quickForm textarea').evaluateAll((a) => a.map((x) => x.name).join(','));
info.quickTextarea = await page.locator('#quickForm textarea').count();
info.quickRows = await page.locator('#quickForm .xr-k').evaluateAll((a) => a.map((x) => x.textContent).join(','));
info.quickTap = await page.evaluate(() => [!!document.querySelector('.x-bn input[data-mupload="banner"]'), !!document.querySelector('.x-ava input[data-mupload="avatar"]')].join(','));
// v6.3：年代・性別・MBTI は名前の欄のタイプの横に出る
// v6.4：年齢は「以上」を選んで数字を入れる
await page.selectOption('#quickForm select[name="ageMode"]', 'plus'); await page.fill('#quickForm input[name="ageNum"]', '18');
info.ageNumShown = await page.locator('#quickForm input[name="ageNum"]').isVisible();
await page.fill('#quickForm textarea[name="headline"]', '気軽に一緒に旅を\n探索が好きです'); await page.selectOption('#quickForm select[name="gender"]', '女性'); await page.selectOption('#quickForm select[name="mbti"]', 'INFP');
await page.check('#quickForm input[name="agePublic"]'); await page.check('#quickForm input[name="genderPublic"]');
await page.locator('#quickForm button[type=submit]').click(); await page.waitForTimeout(1800);
info.agLine = (await page.locator('.pf-ag63').first().textContent().catch(() => '')) || '';
info.bio = (await page.locator('.pf-bio').first().textContent().catch(() => '')) || '';
// v6.3：自己紹介は「私について」の右の編集から（20行まで）
await page.locator('.pf-about-s [data-act="intro-edit"]').first().click(); await page.waitForSelector('#introForm textarea');
await page.fill('#introForm textarea', '週末の夜に探索\nのんびり遊べる人を探しています'); await page.locator('#introForm button[type=submit]').click(); await page.waitForTimeout(1800);
info.quickHl = (await page.locator('.v63-about').first().textContent().catch(() => '')) || '';
info.secEdits = await page.locator('.sec-ed').evaluateAll((a) => a.map((x) => x.getAttribute('data-act')).join(','));
info.selfFirst = await page.evaluate(() => { const a = document.querySelector('.pf-self-top'), r = document.querySelector('#pf-record'), j = document.querySelector('[data-area="journey"]'); const pos = (e) => e ? e.getBoundingClientRect().top + scrollY : -1; return [pos(a), pos(r), pos(j)].join(','); });
// 設定：相性解析の受付（同意の欄は無く、選んで保存すると同意として送る）。初期は全会員
await go('#/settings');
info.pvInitial = await page.locator('#livePairForm input[name="pv"]:checked').getAttribute('value').catch(() => '');
info.pvOrder = await page.locator('#livePairForm input[name="pv"]').evaluateAll((a) => a.map((x) => x.value).join(','));
info.pvConsentBox = await page.locator('#livePairForm input[name="consent"]').count();
await page.locator('#livePairForm input[value="private"]').check(); await page.waitForTimeout(1500);
info.pvPrivate = JSON.parse((await call('me', {}, 't')).body).profile.pairVisibility;
await page.locator('#livePairForm input[value="members"]').check(); await page.waitForTimeout(1500);
info.pvSaved = JSON.parse((await call('me', {}, 't')).body).profile.pairVisibility;
await shot('4-settings');
// 相手のページ：ハート・スター
await go('#/p/' + B.slug);
info.pB = (await text()).slice(0, 1500);
// v6.2 D：相手のページでは人数（公開設定どおり）と送るボタンを別に出す
info.rxCounts = await page.locator('.rx-app li').count(); info.rxText = await page.locator('.rx-app').innerText().catch(() => ''); info.rxCalls = scCalls.filter((x) => x === 'reactions').length;
const areas = () => page.evaluate(() => Array.from(document.querySelectorAll('.pf .area-h')).map((x) => x.getAttribute('data-area')));
info.pAreas = await areas();
await page.locator('.rxm.heart').first().click().catch((e) => { info.heartErr = String(e).slice(0, 100); }); await page.waitForTimeout(800);
// v6.2：初めての共感は確認シート（名前の公開は既定で外れている）を通ってから送る
info.heartSheet = await page.locator('#sheet [data-act="heart-go"]').count();
info.heartNameDefault = await page.locator('#sheet #rxName').isChecked().catch(() => null);
if (info.heartSheet) await page.locator('#sheet [data-act="heart-go"]').click(); await page.waitForTimeout(1500);
info.heartToast = await page.locator('.toast').textContent().catch(() => '');
await page.locator('.rxm.star').first().click().catch((e) => { info.starErr = String(e).slice(0, 100); }); await page.waitForTimeout(800);
await page.getByRole('button', { name: 'スターを送る' }).click().catch((e) => { info.starErr2 = String(e).slice(0, 100); }); await page.waitForTimeout(1500);
info.starToast = await page.locator('.toast').textContent().catch(() => '');
const rel = JSON.parse((await call('me', {}, 't')).body).reactions;
info.dbHeartsOut = rel.heartsOut.length; info.dbStarsOut = rel.starsOut.length;
await shot('5-person');
// 相性解析を買う
await go('#/pair/' + B.slug, 2500);
await shot('6-pair');
info.pairText = (await page.locator('#sc-pq').innerText()).replace(/\s+/g, ' ');
info.pairBtn = await page.locator('[data-act="pair-buy-live"]').count();
if (info.pairBtn) await page.locator('[data-act="pair-buy-live"]').click().catch((e) => { info.buyErr = String(e).slice(0, 100); }); await page.waitForTimeout(1500);
const buy = JSON.parse(lastBuy || '{}'); info.buyOk = !!(buy.checkoutUrl && buy.orderId);
if (info.buyOk) {
  stripe.pay(buy.checkoutUrl.split('/').pop());
  await page.goto(base + '/seien.html?sc_pair=' + buy.orderId, { waitUntil: 'load' }); await page.waitForTimeout(5000);
  info.afterPay = (await text()).slice(0, 200); info.afterPayUrl = await page.evaluate(() => location.pathname + location.hash);
  await shot('7-report');
  AS = 't2';
  await page.goto(base + '/mypage.html#reports', { waitUntil: 'load' }); await page.waitForTimeout(3500);
  info.subjectRecords = (await page.locator('#sc-pair-records').innerText()).replace(/\s+/g, ' ');
  await shot('8-subject-records');
  await page.goto(base + '/seien.html?x=1#/realpair/' + buy.orderId, { waitUntil: 'load' }); await page.waitForTimeout(4000);
  info.readSubject = (await text()).slice(0, 1500);
  await shot('9-report-subject');
  AS = null;
  await go('#/pair/' + B.slug, 2500);
  info.pairAgain = (await page.locator('#sc-pq').innerText()).replace(/\s+/g, ' ');
}
const banned = ['そうです', 'かもしれません', '可能性があります', 'から算出'];
info.banned = banned.filter((w) => ((info.afterPay || '') + (info.readSubject || '')).includes(w));
info.overflowX = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
info.scCalls = [...new Set(scCalls)];
console.log(JSON.stringify(info));
await browser.close(); srv.close();

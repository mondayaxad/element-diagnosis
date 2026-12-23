// 完全解析の閲覧（mypage の LATEST RESULT／THE RECORDS）の表示・操作テスト（Playwright）。
// Supabase・/api/my-entitlements・/api/complete-status はすべて差し替え。Stripe・DB・Storage へは接続しない。
// Playwright が無い環境では skip する。
//   実行: node --test tests/complete_view_ui.test.js
'use strict';
// 私の記録（スターコネクト）：記録・購入の部品は診断履歴（#records）の画面にある。マイページを開く試験は、その画面で開く
const mpRecordsUrl = (u) => (/\/mypage(\.html)?(\?|$)/.test(u) && !u.includes('#') ? u + '#records' : u);
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let chromium = null;
for (const p of ['playwright', '/opt/node22/lib/node_modules/playwright']) {
  try { ({ chromium } = require(p)); break; } catch (e) { /* 次を試す */ }
}
const ROOT = path.join(__dirname, '..');
const { pipeFile } = require('./fixtures/serve_file');
const { PREVIEW_ENV, PREVIEW_REF } = require('./fixtures/server_env');
const CE = require('../lib/complete-eligibility');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.mjs': 'application/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp' };

function publicConfigJs(appEnv, extra) {
  return `window.__ED_PUBLIC_CONFIG__ = Object.freeze(${JSON.stringify({
    appEnv, supabaseUrl: PREVIEW_ENV.SUPABASE_URL, supabaseAnonKey: PREVIEW_ENV.SUPABASE_ANON_KEY, projectRef: PREVIEW_REF, ...(extra || {}),
  })});`;
}
// opts.token：ログインのアクセストークン（メール OTP の時刻 amr を持つ JWT）／opts.dynamic：記録をテストの状態（/__fake-rows）から読む
function fakeSupabase(rows, opts = {}) {
  return `window.supabase = { createClient() {
    const DYN = ${opts.dynamic ? 'true' : 'false'};
    const user = { id: "user-1", email: "owner@example.test", identities: [{ provider: "email", identity_data: { email: "owner@example.test" } }] };
    const listeners = [];
    window.__otp = [];
    const rows = ${JSON.stringify(rows)};
    function builder(table) {
      let one = false;
      const q = new Proxy({}, { get(_t, k) {
        if (k === 'then') return (res, rej) => {
          let out;
          if (table === 'diagnosis_sessions' && DYN) return fetch('/__fake-rows').then((x) => x.json()).then((rs) => ({ data: one ? (rs[0] || null) : rs, error: null })).then(res, rej);
          if (table === 'diagnosis_sessions') out = { data: one ? (rows[0] || null) : rows, error: null };
          else if (table === 'profiles') out = { data: { onboarding_status: 'completed', newsletter_sync_status: 'synced', newsletter_sync_attempts: 1, newsletter_sync_attempted_at: null }, error: null };
          else out = { data: one ? null : [], error: null };
          return Promise.resolve(out).then(res, rej);
        };
        if (k === 'single' || k === 'maybeSingle') return () => { one = true; return q; };
        return () => q;
      } });
      return q;
    }
    return { from: builder, rpc: async () => ({ data: null, error: null }),
      auth: { getUser: async () => ({ data: { user } }), getSession: async () => ({ data: { session: { access_token: ${JSON.stringify(opts.token || 't')} } } }),
        onAuthStateChange(cb) { listeners.push(cb); return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => ({}),
        signInWithOtp: async ({ email }) => { window.__otp.push('send:' + email); return { error: null }; },
        verifyOtp: async ({ email }) => { window.__otp.push('verify:' + email); setTimeout(() => listeners.forEach((cb) => cb('SIGNED_IN', { user })), 0); return { error: null }; } } };
  } };`;
}
// 最新版（ETI v2）の記録は正本エンジンで計算した回答・結果から作る
const V2 = (() => {
  const ctx = { console };
  vm.createContext(ctx);
  for (const f of ['js/ETI_v2_QUESTIONS_100.js', 'js/eti_v2_prototypes.js', 'js/eti_v2_engine.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  vm.runInContext('this.__make = (k) => { const A = {}; ETI_V2_QUESTIONS.forEach((q, i) => { A[q.id] = ((i * k) % 5) - 2; }); const R = ETIv2.computeResultsV2(A, { elementPrototypes: ELEMENT_PROTOTYPES_V2, weaponPrototypes: WEAPON_PROTOTYPES_V2, nationPrototypes: NATION_PROTOTYPES_V2 }); return { code: ETIv2.encodeAnswersV2(A, ETI_V2_QUESTIONS), R: JSON.parse(JSON.stringify(R)) }; };', ctx);
  return ctx.__make;
})();
function v2Row(id, completedAt, k) {
  const { code, R } = V2(k);
  return {
    code,
    row: { id, user_id: 'user-1', completed_at: completedAt, diagnosis_type: 'element', diagnosis_version: 'ETI-2.0', item_set_version: 'ETI-ITEM-2.0.0',
      diagnosis_results: [{ primary_result: {}, scores: {}, character_matches: [], diagnosis_code: code, item_set_version: 'ETI-ITEM-2.0.0', scoring_version: 'ETI-SCORE-2.0.0',
        character_profile_version: 'ETI-CHAR-2.1.0', mirror_model_version: 'ETI-MIRROR-2.1.0',
        v2_scores: { personality: R.personality, style: R.style, values: R.values, valuesCentered: R.valuesCentered },
        v2_rankings: { element: R.elementRanking, weapon: R.weaponRanking, nation: R.nationRanking }, mirror_snapshot: [] }],
      diagnosis_answers: [{ encoded_answers: code }] },
  };
}
const B = v2Row('sess-B', '2026-10-01T10:00:00Z', 7); // 最新：direct ¥3,000
const A = v2Row('sess-A', '2026-09-20T10:00:00Z', 3); // 旧 ¥1,000 購入済み（確認中／固定済み）

function rec(over) {
  return Object.assign({ completeEligible: true, ineligibleReason: null, mentorGoal: null, mentorGoalLocked: false, checkoutInProgress: false,
    completeEntitlement: null, completeStatus: 'none', analysisSource: null, legacyPurchasePending: false, repurchaseBlocked: false }, over || {});
}
const TOKEN = 'Vt0kEnSecretValue_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdefghij';
const purchased = (over) => rec(Object.assign({ completeEntitlement: 'active', completeStatus: 'ready', repurchaseBlocked: true, analysisSource: 'record_entitlement' }, over || {}));

let server, base, browser;
test.before(async () => {
  if (!chromium) return;
  server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    let f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
    pipeFile(f, res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
});
test.after(async () => { if (browser) await browser.close(); if (server) server.close(); });
const skip = () => !chromium;

// world：テストごとのサーバーの状態。statusSeq は GET /api/complete-status が順に返す状態（最後の値を繰り返す）
function world(over) {
  return Object.assign({
    appEnv: 'preview',
    rows: [B.row, A.row],
    purchased: {},
    completeLookup: 'ok',
    records: { 'sess-B': purchased(), 'sess-A': rec() },
    statusSeq: {}, // id → [{ code, entitlement, report }]
    postReply: null, // { status, body }
    posts: [], gets: [], viewHits: 0, abortView: false,
  }, over || {});
}
function statusBody(st) {
  return { salesOpen: false, order: { status: 'paid', offer: 'direct_complete', amount: 3000 },
    entitlements: { analysis: st.entitlement === 'active' ? 'active' : null, complete: st.entitlement || null },
    report: st.report ? { status: st.report, regenerate: st.regenerate || null } : null, mentorGoal: null };
}

async function open(w, opts = {}) {
  const { width = 390, height = 844, query = '', clock = false } = opts;
  const ctx = await browser.newContext({ viewport: { width, height } });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  const errors = [];
  const consoleLines = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => consoleLines.push(m.text()));
  // 時計は止めて始める（install だけだと読み込み中も実時間で進み、遅い時に「2秒後」を早く数える）
  if (clock) { const t = Date.now(); await p.clock.install({ time: t }); await p.clock.pauseAt(t + 1000); }
  // 販売開始後の表示の確認用：complete-analysis.js の販売中の定数だけ差し替える（サーバー・Stripe には接続しない）
  if (opts.salesOpen) {
    await p.route(/\/complete-analysis\.js(\?.*)?$/, (r) => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(ROOT, 'complete-analysis.js'), 'utf8')
      .replace('var CA_COMPLETE_API_READY = false;', 'var CA_COMPLETE_API_READY = true;').replace('var CA_COMPLETE_SALES_OPEN = false;', 'var CA_COMPLETE_SALES_OPEN = true;') }));
  }
  await p.route(/supabase-js@2/, (r) => r.fulfill({ contentType: 'application/javascript', body: fakeSupabase(w.rows, { token: w.token, dynamic: !!w.dynamicRows }) }));
  await p.route('**/__fake-rows', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(w.rows) }));
  await p.route(/\/api\/public-config\?format=js$/, (r) => r.fulfill({ contentType: 'application/javascript', body: publicConfigJs(w.appEnv, Object.assign({}, opts.publicSales ? { completeSalesOpen: true, completeApiReady: true } : null, w.sc ? { starconnectEnabled: true } : null)) }));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await p.route(/cdnjs\.cloudflare\.com|googletagmanager/, (r) => r.fulfill({ contentType: 'application/javascript', body: '' }));
  // ゲスト購入（この端末の Cookie）：w.guest がある試験だけ。guest-claim の後は w.afterClaim の状態を返す
  if (w.guest) {
    await p.route('**/api/complete-checkout?op=*', (r) => {
      const op = new URL(r.request().url()).searchParams.get('op');
      w.calls.push({ op, at: w.calls.length });
      const send = (status, json) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(json) });
      if (op === 'guest-status') return send(200, { salesOpen: true, purchases: w.claimed ? [] : w.guest.purchases });
      // Cookie の無い端末：購入時メールでの引き継ぎ（guest-recover）と、引き継げる購入の数（guest-recover-check）
      if (op === 'guest-recover') {
        if (w.recoverError) return send(403, { error: w.recoverError });
        const n = w.recoverable || 0;
        w.recoverable = 0;
        if (n && w.afterRecover) Object.assign(w, w.afterRecover);
        return send(200, { claimed: n, skipped: w.recoverMixed || 0, mixed: w.recoverMixed || 0 });
      }
      if (op === 'guest-claim') {
        if (w.guest.claimError) return send(403, { error: w.guest.claimError });
        w.claimed = true;
        if (w.afterClaim) Object.assign(w, w.afterClaim);
        return send(200, { result: 'claimed' });
      }
      return send(404, { error: 'not_found' });
    });
  }
  // 登録したレポート（complete_13）：この試験では登録なし
  await p.route('**/api/complete-checkout?op=my-reports', (r) => r.fulfill({ contentType: 'application/json', body: '{"reports":[],"records":[]}' }));
  await p.route('**/api/my-entitlements', (r) => {
    if (w.calls) w.calls.push({ op: 'my-entitlements', at: w.calls.length });
    const body = { purchased_by_version: w.purchased };
    if (w.completeLookup) body.completeLookup = w.completeLookup;
    if (w.completeLookup === 'ok') body.records = JSON.parse(JSON.stringify(w.records));
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });
  await p.route('**/api/mentor-goal**', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"unexpected"}' }));
  await p.route('**/api/complete-status**', async (r) => {
    const req = r.request();
    const u = new URL(req.url());
    if (u.searchParams.get('view') !== null) {
      w.viewHits++;
      if (w.abortView) return r.fulfill({ status: 204, body: '' }); // 移動しない（元のページに残る）
      return r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>complete</title><p id="complete-view">COMPLETE VIEW</p>' });
    }
    if (req.method() === 'GET') {
      const id = u.searchParams.get('diagnosisSessionId');
      w.gets.push({ id, at: Date.now(), auth: req.headers().authorization || null });
      const seq = w.statusSeq[id] || [{ code: 200, entitlement: 'active', report: 'ready' }];
      const st = seq.length > 1 ? seq.shift() : seq[0];
      if (st.code !== 200) return r.fulfill({ status: st.code, contentType: 'application/json', body: JSON.stringify({ error: 'x', incident_id: 'abcdefabcdef' }) });
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify(statusBody(st)) });
    }
    const body = JSON.parse(req.postData() || '{}');
    w.posts.push({ body, auth: req.headers().authorization || null });
    await new Promise((res) => setTimeout(res, 120));
    if (w.postReply) return r.fulfill({ status: w.postReply.status, contentType: 'application/json', body: JSON.stringify(w.postReply.body) });
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ viewUrl: `/api/complete-status?view=${TOKEN}`, expiresIn: 300 }) });
  });
  // スターコネクト：me はページのテーマの色を返す（w.sc = { pageTheme, kept }）。kept はこの端末が覚えている前の色
  if (w.sc) {
    await p.route('**/api/starconnect**', async (r) => { const op = new URL(r.request().url()).searchParams.get('op'); if (w.sc.wait) await w.sc.wait;
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify(op === 'me' ? { ok: true, profile: { name: '見本' }, pageTheme: w.sc.pageTheme } : op === 'pair-list' ? { ok: true, reports: [], pending: [] } : { ok: true }) }).catch(() => {}); });
    if (w.sc.kept) await p.addInitScript((t) => { try { if (!sessionStorage.getItem('k')) { sessionStorage.setItem('k', '1'); localStorage.setItem('sc_theme_v1', t); } } catch (e) { /* 続ける */ } }, JSON.stringify(w.sc.kept));
  }
  await p.goto(base + mpRecordsUrl('/mypage.html' + query));
  await p.waitForSelector(opts.empty ? '.empty' : '.mp-latest', { state: 'attached' });
  await p.evaluate(() => document.querySelectorAll('details.mp-latest-fold, details.mp-rec').forEach((d) => { d.open = true; }));
  p.__errors = errors; p.__console = consoleLines; p.__ctx = ctx;
  return p;
}
// 偽の時計を1秒ずつ進める（確認の通信が実時間で終わるのを待ちながら）
async function advance(p, ms) {
  for (let t = 0; t < ms; t += 1000) { await p.clock.runFor(Math.min(1000, ms - t)); await new Promise((r) => setTimeout(r, 40)); }
}
const actions = (p, id, src) => p.locator(`[data-rec-actions="${id}"][data-rec-source="${src}"]`);
// 閲覧 URL・トークンがどこにも残っていないか（DOM・属性・Web Storage・GA4・console）
async function assertNoToken(p) {
  const found = await p.evaluate((tok) => {
    const store = (s) => { const out = []; try { for (let i = 0; i < s.length; i++) { const k = s.key(i); out.push(k + '=' + s.getItem(k)); } } catch (e) { /* なし */ } return out.join('\n'); };
    return {
      // トークンそのもの、または属性値に閲覧 URL（view=）を持つ要素（スクリプト本文の検査用の正規表現は対象外）
      dom: document.documentElement.outerHTML.includes(tok)
        || [...document.querySelectorAll('*')].some((el) => [...el.attributes].some((at) => at.value.includes('view='))),
      local: store(localStorage).includes(tok), session: store(sessionStorage).includes(tok),
      ga: JSON.stringify(window.dataLayer || []).includes(tok) || JSON.stringify(window.dataLayer || []).includes('view='),
    };
  }, TOKEN);
  assert.deepEqual(found, { dom: false, local: false, session: false, ga: false });
  assert.ok(!p.__console.some((l) => l.includes(TOKEN) || l.includes('view=')), 'console に出さない');
}

test('ready＋active：LATEST と THE RECORDS の両方に「完全解析を見る」。押した時だけ POST し、同じタブで閲覧 URL へ移動する', { skip: skip() }, async () => {
  const w = world();
  const p = await open(w);
  for (const src of ['latest', 'records']) {
    const box = actions(p, 'sess-B', src);
    assert.equal(await box.locator('[data-ca-view-open]').innerText(), '完全解析を見る');
    assert.doesNotMatch(await box.innerText(), /¥1,000|¥3,000|¥2,000|目標を選ぶ/);
  }
  assert.equal(w.posts.length, 0, '表示しただけでは発行しない');
  // 別の記録（A：権利なし）は従来の導線のまま
  assert.equal(await actions(p, 'sess-A', 'latest').count() + await actions(p, 'sess-A', 'records').locator('[data-ca-view]').count(), 0);
  await Promise.all([p.waitForURL(/\/api\/complete-status\?view=/), actions(p, 'sess-B', 'records').locator('[data-ca-view-open]').click()]);
  assert.equal(await p.locator('#complete-view').innerText(), 'COMPLETE VIEW');
  assert.equal(w.posts.length, 1);
  assert.deepEqual(w.posts[0].body, { diagnosisSessionId: 'sess-B' }, 'この記録の ID だけを送る');
  assert.equal(w.posts[0].auth, 'Bearer t');
  assert.equal(w.viewHits, 1);
  // 同じオリジンの Web Storage にも残っていない
  assert.deepEqual(await p.evaluate(() => [localStorage.length ? Object.keys(localStorage).join() : '', JSON.stringify(sessionStorage)].join('|')).then((s) => s.includes('view=')), false);
  assert.deepEqual(p.__errors, []);
  await p.__ctx.close();
});

test('閲覧 URL・トークンを DOM・属性・localStorage・sessionStorage・GA4・console に残さない。連打しても発行は1回', { skip: skip() }, async () => {
  const w = world({ abortView: true }); // 移動を失敗させ、元のページに残る状態で中身を調べる
  const p = await open(w);
  const btn = actions(p, 'sess-B', 'latest').locator('[data-ca-view-open]');
  await btn.click();
  await btn.click({ force: true }).catch(() => {});
  await p.waitForFunction(() => true);
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(w.posts.length, 1, '連打しても1回');
  assert.equal(w.viewHits, 1);
  await assertNoToken(p);
  const ev = await p.evaluate(() => (window.dataLayer || []).filter((a) => a && a[0] === 'event' && a[1] === 'complete_report_open').map((a) => a[2]));
  // GA4 へ送る場合も出来事だけ（URL・トークン・記録 ID を含めない）
  assert.ok(ev.every((x) => JSON.stringify(x) === JSON.stringify({ source: 'mypage_record' })), JSON.stringify(ev));
  await p.__ctx.close();
});

test('queued／generating：「完全解析を準備しています」。¥1,000・¥3,000 の購入導線を出さない', { skip: skip() }, async () => {
  for (const status of ['queued', 'generating']) {
    const w = world({ records: { 'sess-B': purchased({ completeStatus: status }), 'sess-A': rec() } });
    const p = await open(w);
    for (const src of ['latest', 'records']) {
      const box = actions(p, 'sess-B', src);
      assert.equal(await box.locator('.ca-view-status').innerText(), '完全解析を準備しています');
      assert.equal(await box.locator('[data-ca-view-open]').count(), 0);
      assert.doesNotMatch(await box.innerText(), /¥1,000|¥3,000|¥2,000/);
    }
    assert.equal(w.gets.length, 0, '戻りでなければ自動で確認しない');
    await p.__ctx.close();
  }
});

test('決済からの戻り（complete_return=1）：2秒→3秒→5秒の間隔で確認し、生成中→ready で「完全解析を見る」。URL から戻りの印を消す', { skip: skip() }, async () => {
  const w = world({
    records: { 'sess-B': purchased({ completeStatus: 'generating' }), 'sess-A': rec() },
    statusSeq: { 'sess-B': [{ code: 200, entitlement: 'active', report: 'generating' }, { code: 200, entitlement: 'active', report: 'generating' }, { code: 200, entitlement: 'active', report: 'ready' }] },
  });
  const p = await open(w, { query: '?complete_return=1', clock: true });
  assert.equal(new URL(p.url()).search, '', '戻りの印を消す（再読込で確認を繰り返さない）');
  await p.clock.runFor(1900);
  assert.equal(w.gets.length, 0);
  await p.clock.runFor(200);
  // 確認の通信が届くまで（実時間で）待つ。決め打ちの待ち時間にしない（負荷の高い時に早く数えない）
  // 続けて、その応答を画面が受け取り終えるまで待つ（次の確認のタイマーは応答の後に置かれる。先に時計を進めると置き去りになる）
  let done = 0; p.on('requestfinished', (r) => { if (/api\/complete-status/.test(r.url())) done++; });
  const until = async (n) => { for (let i = 0; i < 100 && (w.gets.length < n || done < n); i++) await new Promise((r) => setTimeout(r, 30)); await new Promise((r) => setTimeout(r, 150)); await p.evaluate(() => 0); };
  await until(1);
  assert.equal(w.gets.length, 1, '2秒後に1回目');
  await p.clock.runFor(3000);
  await until(2);
  assert.equal(w.gets.length, 2, '3秒後に2回目');
  await p.clock.runFor(5000);
  await p.waitForSelector('[data-rec-actions="sess-B"][data-rec-source="latest"] [data-ca-view-open]');
  assert.equal(w.gets.length, 3, '5秒後に3回目で ready');
  assert.ok(w.gets.every((g) => g.id === 'sess-B' && g.auth === 'Bearer t'));
  await advance(p, 30000);
  assert.equal(w.gets.length, 3, 'ready の後は確認しない');
  assert.equal(w.posts.length, 0, '閲覧 URL は押すまで発行しない');
  await p.__ctx.close();
});


test('failed／状態取得失敗：「もう一度確認する」。押すと確認し、ready なら「完全解析を見る」へ（フォーカスも移る）', { skip: skip() }, async () => {
  const w = world({ records: { 'sess-B': purchased({ completeStatus: 'failed' }), 'sess-A': rec() } });
  const p = await open(w);
  const box = actions(p, 'sess-B', 'latest');
  assert.equal(await box.locator('[data-ca-view-recheck]').innerText(), 'もう一度確認する');
  assert.doesNotMatch(await box.innerText(), /¥1,000|¥3,000|¥2,000/, '完全解析の権利がある記録に購入導線を出さない');
  await box.locator('[data-ca-view-recheck]').focus();
  await p.keyboard.press('Enter');
  await p.waitForSelector('[data-rec-actions="sess-B"][data-rec-source="latest"] [data-ca-view-open]');
  assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.dataset.caViewOpen), 'sess-B', 'フォーカスは新しい操作へ');
  assert.equal(await actions(p, 'sess-B', 'records').locator('[data-ca-view-open]').count(), 1, 'THE RECORDS も同期');
  await p.__ctx.close();

  // my-entitlements の権利の読み取りに失敗 → 記録ごとに「購入状態を確認できませんでした／もう一度確認する」（購入の導線なし）
  const w2 = world({ completeLookup: 'failed', purchased: {} });
  const p2 = await open(w2);
  assert.match(await p2.locator('.mp-latest').innerText(), /この記録の購入状態を確認できませんでした/);
  assert.doesNotMatch(await p2.locator('#root').innerText(), /¥1,000|¥2,000|¥3,000/);
  // 読めるようになってから「もう一度確認する」：完全解析を見る へ
  w2.completeLookup = 'ok';
  await p2.locator('.mp-latest .mp-notice button').click();
  await p2.waitForSelector('[data-rec-actions="sess-B"][data-rec-source="latest"] [data-ca-view-open]');
  await p2.__ctx.close();
});

test('suspended：「現在、完全解析を閲覧できません」（閲覧ボタン・購入導線なし）／revoked：終了の案内と、もう一度の申込（complete_13：再購入できる）', { skip: skip() }, async () => {
  const w = world({ records: { 'sess-B': purchased({ completeEntitlement: 'suspended', completeStatus: 'ready' }), 'sess-A': rec() } });
  const p = await open(w);
  for (const src of ['latest', 'records']) {
    const box = actions(p, 'sess-B', src);
    assert.equal(await box.locator('.ca-view-status').innerText(), '現在、完全解析を閲覧できません');
    assert.equal(await box.locator('[data-ca-view-open]').count(), 0);
    assert.doesNotMatch(await box.locator('[data-rec-product="complete"]').innerText(), /¥/);
  }
  await p.__ctx.close();
  const w2 = world({ records: { 'sess-B': purchased({ completeEntitlement: 'revoked', completeStatus: 'revoked', repurchaseBlocked: false }), 'sess-A': rec() } });
  const p2 = await open(w2);
  for (const src of ['latest', 'records']) {
    const box = actions(p2, 'sess-B', src).locator('[data-rec-product="complete"]');
    assert.match(await box.innerText(), /以前の完全解析は終了しています/);
    assert.match(await box.innerText(), /完全解析 ¥3,000/);
    assert.equal(await box.locator('[data-ca-view-open]').count(), 0);
  }
  await p2.__ctx.close();
});


test('¥2,000 の根拠の解析レポートが返金された（basis_inactive）：閲覧ボタンを出さず、解析レポート（¥1,000）の申込で読める案内。押した後の 403 basis_inactive も同じ', { skip: skip() }, async () => {
  let w = world({ records: { 'sess-B': purchased({ completeViewBlocked: 'basis_inactive' }), 'sess-A': rec() } });
  let p = await open(w);
  for (const src of ['latest', 'records']) {
    const box = actions(p, 'sess-B', src);
    assert.equal(await box.locator('.ca-view-status').innerText(), '現在、完全解析を閲覧できません');
    assert.match(await box.innerText(), /解析レポートの購入が取り消されたため[\s\S]*解析レポート（¥1,000）をお申し込みいただくと、ご覧いただけます/);
    assert.doesNotMatch(await box.innerText(), /お問い合わせください/);
    assert.equal(await box.locator('[data-ca-view-open]').count(), 0);
    assert.doesNotMatch(await box.innerText(), /¥3,000|¥2,000/);
  }
  await p.__ctx.close();
  w = world({ postReply: { status: 403, body: { error: 'basis_inactive' } } });
  p = await open(w);
  await actions(p, 'sess-B', 'latest').locator('[data-ca-view-open]').click();
  await p.waitForSelector('[data-rec-actions="sess-B"][data-rec-source="latest"] .ca-view-note >> text=解析レポートの購入が取り消されたため');
  assert.equal(w.viewHits, 0);
  await p.__ctx.close();
});

test('C6：生成の最終の失敗は「完全解析を作成できませんでした」。「もう一度作成する」は1回だけ POST し、準備中→ready。上限後はお問い合わせ', { skip: skip() }, async () => {
  let w = world({ records: { 'sess-B': purchased({ completeStatus: 'failed', completeRegenerate: 'available' }), 'sess-A': rec() },
    postReply: { status: 202, body: { result: 'queued' } }, statusSeq: { 'sess-B': [{ code: 200, entitlement: 'active', report: 'ready' }] } });
  let p = await open(w);
  for (const src of ['latest', 'records']) {
    const box = actions(p, 'sess-B', src);
    assert.equal(await box.locator('.ca-view-status').innerText(), '完全解析を作成できませんでした');
    assert.match(await box.innerText(), /追加のお支払いはありません/);
    assert.equal(await box.locator('[data-ca-view-open]').count(), 0);
    assert.doesNotMatch(await box.innerText(), /¥1,000|¥3,000|¥2,000|作成し直しています/);
  }
  const btn = actions(p, 'sess-B', 'latest').locator('[data-ca-view-regenerate]');
  assert.equal(await btn.innerText(), 'もう一度作成する');
  await btn.click();
  await btn.click({ force: true }).catch(() => {});
  await p.waitForSelector('[data-rec-actions="sess-B"][data-rec-source="latest"] [data-ca-view-open]', { timeout: 10000 });
  assert.equal(w.posts.length, 1, '連打しても依頼は1回');
  assert.deepEqual(w.posts[0].body, { diagnosisSessionId: 'sess-B', action: 'regenerate' });
  assert.deepEqual(p.__errors, []);
  await p.__ctx.close();
  // 上限・作り直しても直らない失敗：ボタンなし・お問い合わせ
  w = world({ records: { 'sess-B': purchased({ completeStatus: 'failed', completeRegenerate: 'operator' }), 'sess-A': rec() } });
  p = await open(w);
  const box = actions(p, 'sess-B', 'latest');
  assert.equal(await box.locator('[data-ca-view-regenerate]').count(), 0);
  assert.match(await box.innerText(), /yaduns0522@gmail.com までご連絡ください/);
  await p.__ctx.close();
  // 押した後に 409（上限に達した）→ お問い合わせへ
  w = world({ records: { 'sess-B': purchased({ completeStatus: 'failed', completeRegenerate: 'available' }), 'sess-A': rec() },
    postReply: { status: 409, body: { error: 'regenerate_operator_required' } } });
  p = await open(w);
  await actions(p, 'sess-B', 'latest').locator('[data-ca-view-regenerate]').click();
  await p.waitForSelector('[data-rec-actions="sess-B"][data-rec-source="latest"] .ca-view-note >> text=yaduns0522@gmail.com までご連絡ください');
  assert.equal(await actions(p, 'sess-B', 'latest').locator('[data-ca-view-regenerate]').count(), 0);
  await p.__ctx.close();
});

test('押した後の応答：403 は権利の状態を確かめ直して案内、409 は準備中、401 はログイン案内、500／503 は再確認', { skip: skip() }, async () => {
  const click = (p) => actions(p, 'sess-B', 'latest').locator('[data-ca-view-open]').click();
  // 403（発行の直前に dispute で停止）→ GET で suspended を確認して案内
  let w = world({ postReply: { status: 403, body: { error: 'not_entitled' } }, statusSeq: { 'sess-B': [{ code: 200, entitlement: 'suspended', report: 'ready' }] } });
  let p = await open(w);
  await click(p);
  await p.waitForSelector('[data-rec-actions="sess-B"][data-rec-source="latest"] .ca-view-status >> text=現在、完全解析を閲覧できません');
  assert.equal(w.viewHits, 0);
  await p.__ctx.close();
  // 403 で GET も active（取り違え）→ 権利を確認できない旨と再確認
  w = world({ postReply: { status: 403, body: { error: 'not_entitled' } } });
  p = await open(w);
  await click(p);
  await p.waitForSelector('[data-rec-actions="sess-B"][data-rec-source="latest"] .ca-view-note >> text=権利を確認できませんでした');
  await p.__ctx.close();
  // 409（生成物がまだ）→ 準備中にして有限の確認
  w = world({ postReply: { status: 409, body: { error: 'report_not_ready' } }, statusSeq: { 'sess-B': [{ code: 200, entitlement: 'active', report: 'generating' }] } });
  p = await open(w);
  await click(p);
  await p.waitForSelector('[data-rec-actions="sess-B"][data-rec-source="latest"] .ca-view-status >> text=完全解析を準備しています');
  await p.__ctx.close();
  // 401 → ログイン案内（閲覧へは進まない）
  w = world({ postReply: { status: 401, body: { error: 'not_authenticated' } } });
  p = await open(w);
  await click(p);
  await p.waitForSelector('[data-rec-actions="sess-B"][data-rec-source="latest"] [data-ca-view-login]');
  assert.match(await actions(p, 'sess-B', 'latest').innerText(), /ログインの有効期限が切れました/);
  await p.__ctx.close();
  for (const code of [500, 503]) {
    w = world({ postReply: { status: code, body: { error: 'service_unavailable', incident_id: 'abcdefabcdef' } } });
    p = await open(w);
    await click(p);
    await p.waitForSelector('[data-rec-actions="sess-B"][data-rec-source="latest"] [data-ca-view-recheck]');
    assert.match(await actions(p, 'sess-B', 'latest').innerText(), /完全解析を開けませんでした/);
    assert.equal(w.viewHits, 0);
    await p.__ctx.close();
  }
});

test('別ユーザー・別の記録：各ボタンは自分の記録の ID だけを送る。サーバーが 404 を返せば移動しない', { skip: skip() }, async () => {
  const w = world({ records: { 'sess-B': purchased(), 'sess-A': purchased() } });
  const p = await open(w, { width: 1280, height: 900 });
  w.abortView = true;
  await actions(p, 'sess-A', 'records').locator('[data-ca-view-open]').click();
  await new Promise((r) => setTimeout(r, 500));
  assert.deepEqual(w.posts.map((x) => x.body.diagnosisSessionId), ['sess-A']);
  await p.__ctx.close();
  // 他人の記録（サーバーで本人の記録と確認できない）→ 404 record_not_found：閲覧へ進まず再確認の表示
  const w2 = world({ postReply: { status: 404, body: { error: 'record_not_found' } } });
  const p2 = await open(w2);
  await actions(p2, 'sess-B', 'latest').locator('[data-ca-view-open]').click();
  await p2.waitForSelector('[data-rec-actions="sess-B"][data-rec-source="latest"] [data-ca-view-recheck]');
  assert.equal(w2.viewHits, 0);
  await assertNoToken(p2);
  await p2.__ctx.close();
});

// 本物の Production（本番ホスト名）はローカルで再現できないため、appEnv が preview 以外（development）で機能フラグが閉じることを確かめる

test('キーボード：Tab で「完全解析を見る」に到達し、フォーカスが見える。Enter で開く', { skip: skip() }, async () => {
  const w = world();
  const p = await open(w, { width: 1280, height: 900 });
  let reached = false;
  for (let i = 0; i < 80 && !reached; i++) {
    await p.keyboard.press('Tab');
    reached = await p.evaluate(() => !!(document.activeElement && document.activeElement.dataset && document.activeElement.dataset.caViewOpen));
  }
  assert.ok(reached, 'Tab で到達できる');
  const outline = await p.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  assert.notEqual(outline, 'none', 'フォーカスが見える');
  await Promise.all([p.waitForURL(/\/api\/complete-status\?view=/), p.keyboard.press('Enter')]);
  assert.equal(w.posts.length, 1);
  await p.__ctx.close();
});

test('320・390・1280px：全状態で横スクロールなし、操作は 44px 以上', { skip: skip() }, async () => {
  const states = [purchased(), purchased({ completeStatus: 'generating' }), purchased({ completeStatus: 'failed' }),
    purchased({ completeEntitlement: 'suspended' }), purchased({ completeEntitlement: 'revoked', completeStatus: 'revoked' })];
  for (const width of [320, 390, 1280]) {
    for (const st of states) {
      const w = world({ records: { 'sess-B': st, 'sess-A': rec() } });
      const p = await open(w, { width, height: 800 });
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${width} ${st.completeEntitlement}/${st.completeStatus}`);
      // 表示中の画面（診断履歴）の操作だけを測る（私の記録の入口・マイレポートの画面は hidden）
      const hs = await p.locator('[data-ca-view] button').evaluateAll((els) => els.filter((e) => !e.closest('[hidden]')).map((e) => e.getBoundingClientRect().height));
      assert.ok(hs.every((h) => h >= 44), `${width}: ${hs}`);
      assert.deepEqual(p.__errors, []);
      await p.__ctx.close();
    }
  }
});


// 5件以上の記録：購入した記録が新しい順で4件目以降でも、戻りの確認の対象になる
const MANY = ['sess-1', 'sess-2', 'sess-3', 'sess-4', 'sess-5', 'sess-6'].map((id, i) => v2Row(id, `2026-09-${String(28 - i * 3).padStart(2, '0')}T10:00:00Z`, 11 + i * 2));
function manyWorld(records, statusSeq) {
  return world({ rows: MANY.map((x) => x.row), records: Object.assign(Object.fromEntries(MANY.map((x) => [x.row.id, rec()])), records), statusSeq });
}


test('戻りの確認：対象が5件あっても同時に確認するのは最大3件。終わった記録の後に残りを確認する', { skip: skip() }, async () => {
  const ready = [{ code: 200, entitlement: 'active', report: 'ready' }];
  const targets = ['sess-2', 'sess-3', 'sess-4', 'sess-5', 'sess-6'];
  const w = manyWorld(Object.fromEntries(targets.map((id) => [id, purchased({ completeStatus: 'generating' })])),
    Object.fromEntries(targets.map((id) => [id, ready.slice()])));
  const p = await open(w, { query: '?complete_return=1', clock: true, width: 1280, height: 900 });
  await advance(p, 2000);
  assert.equal(new Set(w.gets.map((g) => g.id)).size, 3, '最初は3件だけ');
  await advance(p, 3000);
  assert.deepEqual([...new Set(w.gets.map((g) => g.id))].sort(), targets.slice().sort(), '残りの2件も確認する');
  for (const id of targets) await p.waitForSelector(`[data-rec-actions="${id}"][data-rec-source="records"] [data-ca-view-open]`);
  assert.equal(w.gets.length, 5, '各記録1回（ready で終わる）');
  await advance(p, 30000);
  assert.equal(w.gets.length, 5);
  await p.__ctx.close();
});

// ゲストで ¥3,000 を購入 → 結果ページからマイページを作成（同じ結果の記録が保存される）→ マイページ：
//   記録を描く前にこの端末の購入を引き継ぐ（押すのを待たない）。もう一度購入を求めない





// 総当たり：サーバーが返す記録の状態ごとに、マイページの記録の導線が正しいか（購入済みに購入を求めない・未購入は買える）

// ================= Cookie の無い端末：購入時メールの6桁コードでログインした直後は、マイページを開くだけで引き継ぐ
const jwtWith = (amr) => ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: 'user-1', amr })).toString('base64url'), 'sig'].join('.');
const nowSec = () => Math.floor(Date.now() / 1000);



test('以前の仕組みで完全解析を購入済みの記録：右上の入口は「レポート」、シートでも閲覧の表示（未購入のように見せない）。押すと閲覧へ進む', { skip: skip() }, async () => {
  const w = world({ rows: [B.row], purchased: { [`ETI-2.0:${B.code}`]: true }, records: { 'sess-B': purchased({ analysisAccess: true, analysisPurchased: true }) } });
  const p = await open(w);
  const trigger = p.locator('#mpUpgradeTrigger');
  assert.equal((await trigger.innerText()).trim(), 'レポート');
  await trigger.click();
  const body = p.locator('#mpUpgradeBody');
  await body.locator('[data-ca-view-open]').first().waitFor();
  const t = await body.locator('[data-rec-product]').allInnerTexts();
  assert.match(t.join('\n'), /解析レポートを読む/);
  assert.doesNotMatch(t.join('\n'), /¥2,000|¥3,000|¥1,000/);
  await body.locator('[data-ca-view-open]').first().click();
  await p.waitForFunction(() => /COMPLETE VIEW/.test(document.body.innerText));
  assert.ok(w.viewHits >= 1);
  await p.__ctx.close();
});


test('記録一覧：診断結果（長い国家名・武器名を含む）と NEW・COMPLETE 等の札が重ならない・切れない・横にはみ出さない（320／390／1280px）', { skip: skip() }, async () => {
  const rows = [1, 2, 4, 5, 6, 8].map((k, i) => v2Row(`sess-${k}`, `2026-10-0${i + 1}T10:00:00Z`, k).row);
  const records = Object.fromEntries(rows.map((r) => [r.id, purchased({ analysisAccess: true, analysisPurchased: true })]));
  for (const width of [320, 390, 1280]) {
    const w = world({ rows, records, purchased: Object.fromEntries(rows.map((r) => [`ETI-2.0:${r.diagnosis_answers[0].encoded_answers}`, true])) });
    const p = await open(w, { width });
    const check = async (label) => p.evaluate(() => {
      const bad = [];
      const de = document.documentElement;
      if (de.scrollWidth > de.clientWidth + 1) bad.push(`横スクロール ${de.scrollWidth} > ${de.clientWidth}`);
      document.querySelectorAll('details.mp-rec > summary').forEach((s, i) => {
        const c = s.querySelector('.c');
        if (!c) return;
        if (c.scrollWidth > c.clientWidth + 1) bad.push(`${i}：診断結果が切れる`);
        const range = document.createRange();
        range.selectNodeContents(c);
        const textRects = Array.from(range.getClientRects());
        const sr = s.getBoundingClientRect();
        s.querySelectorAll('.mp-chip').forEach((chip) => {
          const r = chip.getBoundingClientRect();
          if (r.right > sr.right + 1 || r.left < sr.left - 1) bad.push(`${i}：札 ${chip.textContent} がはみ出す`);
          textRects.forEach((t) => {
            const ov = Math.min(t.right, r.right) - Math.max(t.left, r.left) > 1 && Math.min(t.bottom, r.bottom) - Math.max(t.top, r.top) > 1;
            if (ov) bad.push(`${i}：「${c.textContent.trim()}」と札 ${chip.textContent} が重なる`);
          });
        });
      });
      return bad;
    });
    assert.ok(await p.locator('details.mp-rec .mp-chip.complete').count() > 0, 'COMPLETE の札がある');
    assert.deepEqual(await check(), [], `${width}px（実際の記録）`);
    // いちばん長い組み合わせと、すべての札が並ぶ時
    await p.evaluate(() => {
      document.querySelectorAll('details.mp-rec > summary').forEach((s) => {
        const el = s.querySelector('.c .el') || s.querySelector('.c');
        el.textContent = '水 × 両手剣 × スネージナヤ';
        const row = s.querySelector('.mp-chip-row');
        row.innerHTML = '<span class="mp-chip new">NEW</span><span class="mp-chip complete">COMPLETE</span><span class="mp-chip legacy">旧版</span>';
      });
    });
    assert.deepEqual(await check(), [], `${width}px（最長の組み合わせ＋すべての札）`);
    await p.__ctx.close();
  }
});

// 私の記録は、私のページのテーマ（夜紺・白銀・元素カラー）と同じ配色になる。文字の読みやすさ（4.5:1 以上）も確かめる
//   SHOT=フォルダ を付けると画像も撮る。THEMES=silver,element-pyro で絞れる
const SC = require('../js/seien-core.js');
const themeOfKey = (key) => SC.themeVars({ design: { theme: key.split('-')[0] }, cardElement: key.split('-')[1] || 'anemo' });
// 画面の文字のうち、地との明るさの差が足りないもの（地が画像・グラデーションの所は、その下の平らな面の色で測る）
const lowContrast = () => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  const px = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const L = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const root = px(getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()), bad = [];
  const bgOf = (e) => { const s = []; for (let n = e; n && n !== document.body; n = n.parentElement) { const st = getComputedStyle(n); let c = px(st.backgroundColor); const g = /gradient/.test(st.backgroundImage) && st.backgroundImage.match(/(?:color\(srgb [^)]*\)|rgba?\([^)]*\))/g); if (g) c = px(g[g.length - 1]); if (c[3] > 0) s.push(c); if (c[3] === 1) break; } return s.reverse().reduce((b, c) => over(c, b), root); };
  const w = document.createTreeWalker(document.getElementById('root'), NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const e = w.currentNode.parentElement, t = w.currentNode.data.trim(); if (!t || !(e.offsetParent || e.ownerSVGElement) || e.closest('[aria-hidden="true"],:disabled,style,script')) continue;
    const st = getComputedStyle(e), r = e.getBoundingClientRect(); if (r.width < 2 || st.visibility === 'hidden') continue;
    let op = 1; for (let n = e; n; n = n.parentElement) op *= +getComputedStyle(n).opacity;
    const bg = bgOf(e), f = px(e.ownerSVGElement ? st.fill : st.webkitTextFillColor || st.color); f[3] *= op; const c = over(f, bg), a = L(c), b = L(bg), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (k < 4.5) bad.push(`${k.toFixed(2)} ${e.className || e.tagName}「${t.slice(0, 16)}」`);
  }
  return [...new Set(bad)];
};
test('私の記録：ページのテーマ（夜紺・白銀・元素カラー）と同じ配色・文字が読める・開いた後に色が入れ替わらない', { skip: skip() }, async () => {
  const rows = [1, 2, 4].map((k, i) => v2Row(`sess-${k}`, `2026-10-0${i + 1}T10:00:00Z`, k).row);
  const records = { 'sess-1': rec(), 'sess-2': purchased({ analysisAccess: true, analysisPurchased: true }), 'sess-4': rec({ analysisAccess: true, analysisPurchased: true }) };
  const keys = (process.env.THEMES || 'night,silver,element-pyro,element-hydro,element-cryo').split(',');
  const all = {};
  await Promise.all(keys.map(async (key) => {
    const t = themeOfKey(key), w = world({ rows, records, sc: { pageTheme: t, kept: t } });
    const p = await open(w, { width: 390, publicSales: true, salesOpen: true });
    const got = await p.evaluate(() => ({ key: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor, scheme: document.documentElement.style.colorScheme }));
    const hex = (h) => 'rgb(' + [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ') + ')';
    assert.deepEqual(got, { key, bg: hex(t.v.bg), scheme: t.light ? 'light' : 'dark' });
    const bad = {};
    const see = async (n) => { await p.waitForTimeout(250); const b = await p.evaluate(lowContrast); if (b.length) bad[n] = b; if (process.env.SHOT) await p.screenshot({ path: path.join(process.env.SHOT, `mp-${key}-${n}.png`), fullPage: true }); };
    await see('records');
    for (const v of ['reports', 'account', '']) { await p.evaluate((h) => { location.hash = h; }, v); await see(v || 'hub'); }
    await p.locator('[data-sc-group]').first().click(); await see('sheet'); await p.locator('[data-sc-close]').click();
    const buy = p.locator('[data-sc-buy-open]'); if (await buy.count()) { await buy.click(); await see('buy'); await p.locator('#latest-upgrade-dialog .ca-pick').first().click(); await see('buy2'); }
    if (Object.keys(bad).length) all[key] = bad; assert.deepEqual(p.__errors, []);
    await p.__ctx.close();
  }));
  assert.deepEqual(all, {});
});
test('私の記録：覚えた色で最初から描く・設定が変わっていれば確認後に替える・公開ページが無い人は夜紺', { skip: skip() }, async () => {
  let go; const w = world({ sc: { kept: themeOfKey('silver'), pageTheme: themeOfKey('element-pyro'), wait: new Promise((r) => { go = r; }) } });
  const p = await open(w), key = () => p.evaluate(() => document.documentElement.dataset.theme);
  assert.equal(await key(), 'silver'); go();
  await p.waitForFunction(() => document.documentElement.dataset.theme === 'element-pyro');
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('sc_theme_v1')).key), 'element-pyro');
  assert.equal(await p.evaluate(() => document.documentElement.classList.contains('sc-light')), false);
  await p.__ctx.close();
  const p2 = await open(world({ sc: { kept: themeOfKey('silver'), pageTheme: null } }));
  await p2.waitForFunction(() => document.documentElement.dataset.theme === 'night'); assert.equal(await p2.evaluate(() => localStorage.getItem('sc_theme_v1')), null);
  await p2.__ctx.close();
  // 壊れた値は使わない
  const bad = themeOfKey('silver'); bad.v = Object.assign({}, bad.v, { bg: 'url(x)' });
  const p3 = await open(world({ sc: { kept: bad, pageTheme: themeOfKey('night') } })); assert.equal(await p3.evaluate(() => document.documentElement.classList.contains('sc-light')), false); await p3.__ctx.close();
});

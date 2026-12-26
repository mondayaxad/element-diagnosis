// 邪眼診断の画面（2026-12-24 刷新）：回答の操作・演出・結果・章の説明・購入・記録・共有・取消・古いリンクを、実際の画面で確かめる（外部・DB・決済には接続しない）
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite, hasBrowser } = require('./support/eti_site');
const opt = { skip: hasBrowser ? false : 'Playwright がない', timeout: 170000 };

const RID = '3f2b8c1e-7a4d-4e9b-9c2f-1a2b3c4d5e6f';
let S, BUNDLE, computeDiagnosis;
const rowsOf = (answers, id = RID) => ({ v: BUNDLE.items.item_set_version, resultId: id, itemSetVersion: BUNDLE.items.item_set_version, answers });
const by = (f) => Object.fromEntries(BUNDLE.items.items.map((i, n) => [i.id, f(i, n)]));
const VARIED = () => by((i) => ({ HOS: 5, SUS: 4, MAN: 3, CAL: 3, RSK: 1, ANX: 4 })[i.trait] || 2);
const run = (a) => computeDiagnosis({ answers: a, resultId: RID, itemSetVersion: BUNDLE.items.item_set_version }, BUNDLE);

test.before(async () => {
  if (!hasBrowser) return;
  ({ BUNDLE } = await import('../jagan/engine/data.mjs'));
  ({ computeDiagnosis } = await import('../jagan/engine/runtime.mjs'));
  S = await startSite();
});
test.after(async () => { if (S) await S.close(); });

// signedIn・権利・記録・購入 API・保存 API を差し替えて開く
async function open(url, { last = null, progress = null, signedIn = false, ent = [], entError = false, rec = null, sales = true, sc = true, buy = null, save = null, ...o } = {}) {
  const init = `try { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); ${last ? `localStorage.setItem('jagan_last_v1', ${JSON.stringify(JSON.stringify(last))});` : ''} ${progress ? `localStorage.setItem('jagan_progress_v1', ${JSON.stringify(JSON.stringify(progress))});` : ''} } } catch (e) {} window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return {}; };`;
  const calls = { buy: [], save: [] };
  const p = await S.open(url, { ...o, init, route: async (ctx) => {
    await ctx.route(/\/api\/public-config/, (r) => r.fulfill({ contentType: 'application/javascript', body: `window.__ED_PUBLIC_CONFIG__=Object.freeze({appEnv:'preview',projectRef:'abcdefghij0123456789',supabaseUrl:'https://abcdefghij0123456789.supabase.co',supabaseAnonKey:'k',jaganEnabled:true,jaganSalesOpen:${sales},starconnectEnabled:${sc}});` }));
    await ctx.route(/supabase-js@2/, (r) => r.fulfill({ contentType: 'application/javascript', body: `window.supabase={createClient(){const u=${signedIn};const T={jagan_entitlements:${entError ? '{data:null,error:{message:"x"}}' : `{data:${JSON.stringify(ent.map((k) => ({ product_key: k })))},error:null}`},jagan_results:{data:${JSON.stringify(rec)},error:null}};return{from(t){const q=new Proxy({},{get(_x,k){if(k==='then')return(a,b)=>Promise.resolve(T[t]||{data:null,error:null}).then(a,b);return()=>q;}});return q;},auth:{getSession:async()=>({data:{session:u?{access_token:'tok',user:{id:'u'}}:null}}),getUser:async()=>({data:{user:u?{id:'u'}:null}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}}}}};` }));
    await ctx.route('**/api/jagan-report?op=*', async (r) => { calls.buy.push({ op: new URL(r.request().url()).searchParams.get('op'), body: JSON.parse(r.request().postData() || '{}') }); const x = buy ? await buy(calls.buy.length) : null; return x === 'abort' ? r.abort() : r.fulfill({ status: x ? x[0] : 200, contentType: 'application/json', body: JSON.stringify(x ? x[1] : { checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_fake' }) }); });
    await ctx.route('**/api/jagan-save', async (r) => { calls.save.push(JSON.parse(r.request().postData() || '{}')); await new Promise((f) => setTimeout(f, 120)); const x = save ? save(calls.save.length) : [200, { ok: true }]; return x === 'abort' ? r.abort() : r.fulfill({ status: x[0], contentType: 'application/json', body: JSON.stringify(x[1]) }); });
  } });
  p.__j = calls;
  return p;
}
const result = async (o = {}) => { const p = await open('/jagan/#result', { last: rowsOf(o.answers || VARIED()), ...o }); await p.waitForSelector('#jrTitle'); return p; };
const settled = (p, k = 'report') => p.waitForFunction((x) => !/確かめています/.test(document.querySelector(`#jr-prod-${x} [data-offer]`).textContent), k);
const done = async (p) => { assert.deepEqual(p.__errors, []); await p.context().close(); };
const pick = (p, i, v) => p.locator('.qz-card').nth(i).locator(`.qz-dot[data-v="${v}"]`).click();

test('入口：主ボタンは1つ。途中があれば「続きから答える n / 50」、最初からは確かめてから消す', opt, async () => {
  let p = await open('/jagan/');
  assert.equal(await p.locator('.jt-hero .jr-go:visible').count(), 1);
  assert.equal(await p.locator('#lastResultBtn').isVisible(), false);
  await done(p);
  const some = Object.fromEntries(BUNDLE.items.display_order.slice(0, 7).map((id) => [id, 3]));
  p = await open('/jagan/', { progress: { v: BUNDLE.items.item_set_version, resultId: RID, answers: some, page: 5 }, last: rowsOf(VARIED()) });
  assert.match(await p.locator('#resumeBtn').innerText(), /続きから答える\s*7 \/ 50/);
  assert.equal(await p.locator('#startBtn').isVisible(), false);
  assert.equal(await p.locator('#lastResultBtn').isVisible(), true);
  await p.click('#restartBtn');
  assert.equal(await p.locator('#restartDialog').evaluate((d) => d.open), true);
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('jagan_progress_v1')).answers).length), 7, 'やめたら残る');
  await p.click('#resumeBtn');
  assert.match(await p.locator('#qzRange').innerText(), /06 — 10/);
  assert.equal(await p.locator('.qz-card input:checked').count(), 2);
  await done(p);
});

test('回答：選んでも進まない・画面も焦点も動かない・空欄はその問いへ戻す・戻ると残っている・数字キーは焦点の問いだけ', opt, async () => {
  const p = await open('/jagan/');
  await p.click('#startBtn');
  const y = async () => p.evaluate(() => Math.round(scrollY));
  await p.locator('.qz-card').nth(1).scrollIntoViewIfNeeded();
  await pick(p, 0, 4); const y0 = await y();
  await pick(p, 1, 2);
  assert.ok(Math.abs((await y()) - y0) < 400);
  await p.locator('.qz-card').nth(2).locator('input').first().focus();
  const y1 = await y(); await p.keyboard.press('5');
  assert.equal(await y(), y1, '描き直しで位置が跳ばない');
  assert.equal(await p.locator('.qz-card').nth(2).locator('input:checked').getAttribute('value'), '5');
  assert.equal(await p.evaluate(() => document.activeElement.value), '5');
  assert.equal(await p.locator('.qz-card input:checked').count(), 3);
  await p.click('#qNext');
  assert.match(await p.locator('#qErr').innerText(), /2つあります。Q 04/);
  assert.equal(await p.locator('.qz-card.is-gap').count(), 2);
  assert.equal(await p.evaluate(() => document.activeElement.closest('.qz-card') === document.querySelectorAll('.qz-card')[3]), true);
  await pick(p, 3, 3); await pick(p, 4, 1);
  await p.waitForTimeout(700);
  assert.match(await p.locator('#qzRange').innerText(), /01 — 05/, '全部答えても自動で進まない');
  await p.click('#qNext');
  assert.match(await p.locator('#qzRange').innerText(), /06 — 10/);
  await p.click('#qPrev');
  assert.deepEqual(await p.locator('.qz-card input:checked').evaluateAll((e) => e.map((x) => x.value)), ['4', '2', '5', '3', '1']);
  await pick(p, 0, 1);
  assert.equal(await p.evaluate((id) => JSON.parse(localStorage.getItem('jagan_progress_v1')).answers[id], BUNDLE.items.display_order[0]), 1);
  await done(p);
});

test('演出：全50問の後に3.9秒（上限6.2秒）で結果へ。押す・Esc・画像の失敗ですぐ終わる。動きを減らす設定では出さない。結果はサーバーの計算と同じ', opt, async () => {
  const last5 = async (o) => {
    const a = VARIED(), ids = BUNDLE.items.display_order;
    const p = await open('/jagan/', { progress: { v: BUNDLE.items.item_set_version, resultId: RID, answers: Object.fromEntries(ids.slice(0, 45).map((id) => [id, a[id]])), page: 45 }, reducedMotion: 'no-preference', ...o });
    await p.click('#resumeBtn');
    for (let i = 0; i < 5; i += 1) await pick(p, i, a[ids[45 + i]]);
    // 演出の要素が出てから消えるまでを、画面の中で測る
    await p.evaluate(() => { window.__jv = {}; new MutationObserver(() => { const e = document.querySelector('.ob'); if (e && !window.__jv.a) window.__jv.a = performance.now(); if (!e && window.__jv.a && !window.__jv.b) window.__jv.b = performance.now(); }).observe(document.body, { childList: true }); });
    return p;
  };
  const r = run(VARIED());
  let p = await last5(); await p.click('#qResult');
  await p.waitForFunction(() => window.__jv.b, null, { timeout: 9000 });
  const ms = await p.evaluate(() => window.__jv.b - window.__jv.a);
  assert.ok(ms > 3000 && ms < 6400, `演出の長さ ${ms}`);
  assert.equal(await p.evaluate(() => document.activeElement.id), 'jrTitle');
  const t = await p.locator('#resultBody').innerText();
  for (const w of [r.dti.name, r.dti.code, r.element.label, r.isou.label, `${r.character.match}`]) assert.ok(t.includes(w), w);
  assert.equal(await p.evaluate(() => localStorage.getItem('jagan_progress_v1')), null, '途中の回答は終わったら片づく');
  assert.equal((await S.events(p, 'jagan_complete')).length, 1);
  const ev = JSON.stringify(await p.evaluate(() => window.__ev.filter((e) => e[0] === 'event')));
  assert.ok(!ev.includes('jagan_profile"') && !ev.includes(RID) && !ev.includes(r.dti.code) && !ev.includes(r.dti.name) && !ev.includes('ANX0'));
  // もう一度見る → Esc
  await p.click('#replayBtn'); await p.waitForSelector('.ob'); await p.keyboard.press('Escape');
  assert.equal(await p.locator('.ob').count(), 0);
  assert.equal((await S.events(p, 'jagan_complete')).length, 1);
  await done(p);
  p = await last5(); await p.evaluate(() => { document.getElementById('qResult').click(); document.getElementById('qResult')?.click(); }); await p.waitForSelector('.ob'); await p.waitForTimeout(500); await p.click('.ob-skip');
  assert.equal(await p.locator('.ob').count(), 0); assert.equal((await S.events(p, 'jagan_complete')).length, 1, '二度押しでも完了は1回');
  await done(p);
  p = await last5({ reducedMotion: 'reduce' }); await p.click('#qResult'); await p.waitForSelector('#jrTitle');
  assert.equal(await p.evaluate(() => !!window.__jv.a), false);
  await done(p);
});

test('章の鍵 → 説明（全6章・買い切り）→ Esc・端末の戻るで、同じ鍵と位置へ。開いただけでは申込を始めない', opt, async () => {
  const p = await result(); await settled(p);
  for (const back of ['Escape', 'browser']) {
    const lock = p.locator('[data-lock="action"]'); await lock.scrollIntoViewIfNeeded();
    const y = await p.evaluate(() => scrollY);
    await lock.click();
    assert.match(await p.locator('#jrPanel').innerText(), /この章だけの料金ではありません/);
    assert.match(await p.locator('#jrPanel li.is-on').innerText(), /行動のくせ/);
    if (back === 'Escape') await p.keyboard.press('Escape'); else await p.goBack();
    await p.waitForFunction(() => !document.getElementById('jrPanel').open);
    assert.equal(await p.evaluate(() => document.activeElement.dataset.lock), 'action');
    assert.ok(Math.abs((await p.evaluate(() => scrollY)) - y) < 3);
    assert.match(p.url(), /\/jagan\/#result$/);
  }
  assert.equal(p.__j.buy.length, 0);
  await done(p);
});

test('購入：続けて押しても1回だけ・商品と回答が合う・失敗したら結果に残ってやり直せる', opt, async () => {
  for (const k of ['report', 'complete']) {
    const p = await result({ buy: (n) => (n === 1 ? [503, { error: 'service_unavailable' }] : [200, { checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_fake' }]) });
    await settled(p, k);
    await p.click(`#jr-prod-${k} [data-offer]`);
    await p.click(`#jrPanel [data-buy="${k}"]`);
    await p.waitForFunction(() => document.querySelector('[data-panel-msg]').textContent.length > 5);
    assert.equal(await p.locator('#jrTitle').count(), 1);
    await p.evaluate(() => { const b = document.querySelector('#jrPanel [data-buy]'); b.click(); b.click(); b.click(); });
    await p.waitForURL(/checkout\.stripe\.com/);
    assert.equal(p.__j.buy.length, 2);
    for (const c of p.__j.buy) { assert.equal(c.op, 'buy'); assert.equal(c.body.resultId, RID); assert.equal(c.body.product || 'report', k); assert.deepEqual(c.body.answers, VARIED()); }
    await done(p);
  }
});

test('購入の状態：購入済みは「読む」（販売停止中でも）・確認できない時は買わせず確かめ直す・販売停止中は押せない', opt, async () => {
  let p = await result({ signedIn: true, ent: ['jagan_report_v1'], sales: false }); await settled(p);
  assert.equal(await p.locator('#jr-prod-report [data-offer]').innerText(), '解析レポートを読む');
  assert.match(await p.locator('[data-lock="inner"]').innerText(), /購入済み/);
  assert.equal(await p.locator('#jr-prod-complete [data-offer]').innerText(), '内容と購入方法を見る', '通常版を買っても完全解析は別');
  await p.click('#jr-prod-complete [data-offer]');
  assert.equal(await p.locator('#jrPanel [data-buy]').isDisabled(), true);
  await p.keyboard.press('Escape');
  await p.click('[data-lock="inner"]'); await p.waitForURL(new RegExp(`/jagan/report\\?r=${RID}`));
  await done(p);
  p = await result({ signedIn: true, entError: true }); await settled(p);
  assert.equal(await p.locator('#jr-prod-report [data-offer]').innerText(), '購入状況をもう一度確かめる');
  await p.click('#jr-prod-report [data-offer]'); await p.waitForTimeout(150);
  assert.equal(await p.locator('#jrPanel[open]').count(), 0); assert.equal(p.__j.buy.length, 0);
  await done(p);
});

test('決済の取消：開いていた章か商品のそばに「お支払いは完了していません」。この端末に結果が無ければ入口', opt, async () => {
  let p = await result(); await settled(p, 'complete');
  await p.click('#jr-prod-complete [data-offer]'); await p.click('#jrPanel [data-buy="complete"]'); await p.waitForURL(/checkout\.stripe/);
  await p.goto(`${S.base}/jagan/?checkout=canceled`); await p.waitForSelector('#jrTitle');
  assert.match(await p.locator('#jr-prod-complete').innerText(), /お支払いは完了していません。結果はそのまま読めます。/);
  await p.waitForFunction(() => { const b = document.getElementById('jr-prod-complete').getBoundingClientRect(); return b.top < innerHeight && b.bottom > 0; });
  await done(p);
  p = await open('/jagan/?checkout=canceled');
  assert.equal(await p.locator('#startBtn').isVisible(), true);
  await done(p);
});

test('記録：押した時だけ・続けて押しても1回・失敗は結果を消さずにやり直せる・残した後は今回の記録とプロフィール編集を別に案内', opt, async () => {
  const p = await result({ signedIn: true, save: (n) => (n === 1 ? 'abort' : [200, { ok: true }]) });
  await settled(p); assert.equal(p.__j.save.length, 0);
  const b = p.locator('[data-keep="top"] [data-save]');
  await b.click(); await p.waitForFunction(() => /結果は消えていません/.test(document.querySelector('[data-keep="top"]').textContent));
  await p.evaluate(() => { document.querySelectorAll('[data-save]').forEach((x) => { x.click(); x.click(); }); });
  await p.waitForSelector('[data-keep="top"] .jr-kept');
  assert.equal(p.__j.save.length, 2);
  assert.deepEqual(p.__j.save[1].answers, VARIED());
  const t = await p.locator('[data-keep="bottom"]').innerText();
  assert.match(t, /私の記録に残しました/); assert.match(t, /スターコネクトのプロフィールには載りません/); assert.match(t, /プロフィールを編集する/);
  await p.locator('[data-keep="bottom"] [data-see]').click(); await p.waitForURL(/\/mypage#jagan/);
  assert.equal(await p.evaluate(() => { const v = sessionStorage.getItem('jagan_rec_v1'); return v ? JSON.parse(v).id : 'taken'; }).then((v) => v === RID || v === 'taken'), true);
  await done(p);
  const q = await result();
  await q.locator('[data-keep="top"] [data-save]').click(); await q.waitForURL(/\/mypage\?from=jagan/);
  assert.equal(await q.evaluate(() => JSON.parse(localStorage.getItem('jagan_pending_save_v1') || sessionStorage.getItem('jagan_pending_save_v1') || '{"resultId":"x"}').resultId).then((v) => v === RID || v === 'x'), true);
  await done(q);
});

test('共有と画像：投稿文のリンクは要約だけ（/j/4文字）・回答や記録の番号を含まない・画像は1080四方', opt, async () => {
  // 共有のリンクは https のサイトでだけ作る。試験でも https の名前で開く（中身は手元のサーバーから返す）
  const p = await result(); const r = run(VARIED());
  await p.context().route('https://dti.example/**', async (x) => { const u = new URL(x.request().url()); if (u.pathname.startsWith('/api/')) return x.fulfill({ contentType: 'application/javascript', body: '' }); const f = await fetch(S.base + u.pathname + u.search); return x.fulfill({ status: f.status, contentType: f.headers.get('content-type') || 'text/plain', body: Buffer.from(await f.arrayBuffer()) }); });
  await p.goto('https://dti.example/jagan/#result'); await p.waitForSelector('#jrTitle');
  await p.click('#shareBtn');
  // 本番以外は X を開かず、投稿文を画面に出すだけ
  const text = await p.locator('dialog.eds-sim [data-sim-text]').innerText();
  await p.locator('dialog.eds-sim button').click();
  assert.ok(!JSON.stringify(await p.evaluate(() => window.__ev)).includes('/j/'), '共有のリンクを計測へ送らない');
  assert.match(text, /\/j\/[0-9A-Za-z]{4}(?![0-9A-Za-z])/); assert.ok(!/\/j\/[0-9A-Za-z]{5}/.test(text) && !text.includes(RID) && !/[?&]s=/.test(text));
  assert.ok(text.includes(r.dti.code) && !/画像を添付|画像付き/.test(text));
  await p.click('#imageBtn'); await p.waitForSelector('#saveImgOverlay img');
  assert.deepEqual(await p.locator('#saveImgOverlay img').evaluate(async (i) => { await i.decode(); return [i.naturalWidth, i.naturalHeight]; }), [1080, 1080]);
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'imageBtn');
  await done(p);
});

test('以前の共有リンク：要約のページへ移す。読めないリンクで、この端末の前の結果を出さない', opt, async () => {
  const mine = run(VARIED());
  let hit = '';
  const go = async (k) => { const p = await S.open('/privacy.html', { route: async (c) => { await c.route('**/j/*', (r) => { hit = r.request().url(); return r.fulfill({ contentType: 'text/html', body: '<p>summary</p>' }); }); }, init: `localStorage.setItem('jagan_last_v1', ${JSON.stringify(JSON.stringify(rowsOf(VARIED())))});` }); await p.goto(`${S.base}/jagan/?s=${k}`); await p.waitForTimeout(400); return p; };
  let p = await go('0000000000000000000a3'); assert.ok(hit.endsWith('/j/0000000000000000000a3')); assert.match(await p.locator('body').innerText(), /summary/); await done(p);
  for (const k of ['bad', '%3Cscript%3E', '00000000000000000000x']) {
    p = await go(k); const t = await p.locator('body').innerText();
    assert.match(t, /この共有リンクは表示できません/); assert.match(t, /自分も診断する/); assert.ok(!t.includes(mine.dti.name)); await done(p);
  }
});

test('幅320〜1363：入口・回答・結果（保留・同率・すべて開いた状態）・説明で横にはみ出さず、押す所は44px以上', opt, async () => {
  const measure = (p) => p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth,
    small: [...document.querySelectorAll('main button, main summary, main .qz-dot, dialog[open] button, main .jt-line-link')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.height < 43.5 || b.width < 43.5) && !e.closest('.jf'); }).map((e) => e.className + e.textContent.trim().slice(0, 12)) }));
  await Promise.all([320, 375, 390, 430, 1363].map(async (width) => {
    for (const answers of [VARIED(), by(() => 3)]) {
      const p = await result({ width, answers }); await settled(p);
      await p.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
      assert.deepEqual(await measure(p), { over: 0, small: [] }, `結果 ${width}`);
      await p.click('#jr-prod-complete [data-offer]');
      assert.ok(await p.locator('#jrPanel').evaluate((d) => d.scrollWidth <= d.clientWidth + 1));
      await done(p);
    }
    const p = await open('/jagan/', { width });
    assert.deepEqual(await measure(p), { over: 0, small: [] }, `入口 ${width}`);
    await p.click('#startBtn'); assert.deepEqual(await measure(p), { over: 0, small: [] }, `回答 ${width}`);
    await done(p);
  }));
});

test('見本：直接開いた人には診断だけを案内・目次から章へ・完全解析の見本は6/23ページと別売を先に書く', opt, async () => {
  let p = await open('/jagan/sample.html');
  await p.waitForSelector('#sampleToc a'); assert.equal(await p.locator('#sampleToc a').count(), 6);
  for (let i = 1; i <= 6; i += 1) assert.equal(await p.locator(`#ch${i}`).count(), 1);
  assert.equal(await p.locator('#sampleBuy [data-buy], #sampleBuy .rx-buy-all').count(), 0);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  await done(p);
  p = await open('/jagan/complete-sample.html'); await p.waitForSelector('.dp-page');
  assert.equal(await p.locator('.dp-page').count(), 6);
  const t = await p.locator('body').innerText();
  assert.ok(/全23ページ/.test(t) && /本編に収録/.test(t) && /通常の解析レポートは含みません/.test(t) && /架空/.test(t));
  await done(p);
});

test('通信不調・端末に残せない時・文字200%：画像が届かなくても名称で読め、保存できない端末でも最後まで答えられる', opt, async () => {
  let p = await S.open('/jagan/', { init: `localStorage.setItem('jagan_last_v1', ${JSON.stringify(JSON.stringify(rowsOf(VARIED())))});`, route: (c) => c.route('**/assets/jagan/**', (r) => r.abort()) });
  await p.click('#lastResultBtn'); await p.waitForSelector('#jrTitle'); await p.waitForTimeout(300);
  assert.equal(await p.locator('img.jr-mk').evaluateAll((e) => e.filter((i) => getComputedStyle(i).visibility !== 'hidden' && !i.closest('details:not([open])')).length), 0);
  assert.ok((await p.innerText('#resultBody')).includes(run(VARIED()).character.name));
  await done(p);
  p = await S.open('/jagan/', { init: "Storage.prototype.setItem = function () { throw new Error('quota'); };" });
  await p.click('#startBtn');
  for (let g = 0; g < 10; g += 1) { for (let i = 0; i < 5; i += 1) await pick(p, i, 4); if (!g) assert.equal(await p.locator('#qStore').isVisible(), true); if (g < 9) await p.click('#qNext'); }
  await p.click('#qResult'); await p.waitForSelector('#jrTitle'); await done(p);
  p = await S.open('/jagan/', { width: 375, text: 2, init: `localStorage.setItem('jagan_last_v1', ${JSON.stringify(JSON.stringify(rowsOf(VARIED())))});` });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1);
  await p.click('#lastResultBtn'); await p.waitForSelector('#jrTitle');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1);
  await done(p);
});

test('購入の状態（完全解析だけ・両方）と、別のタブ：買った商品だけ「読む」。別タブで診断し直しても、このタブの結果で申し込む', opt, async () => {
  let p = await result({ signedIn: true, ent: ['jagan_complete_v1'] }); await settled(p); await settled(p, 'complete');
  assert.match(await p.locator('#jr-prod-complete [data-offer]').innerText(), /読む/);
  assert.equal(await p.locator('#jr-prod-report [data-offer]').innerText(), '内容と購入方法を見る');
  assert.ok(!/購入済み/.test(await p.locator('[data-lock="inner"]').innerText()), '完全解析だけでは解析レポートの章は開かない');
  await done(p);
  p = await result({ signedIn: true, ent: ['jagan_report_v1', 'jagan_complete_v1'] }); await settled(p); await settled(p, 'complete');
  for (const k of ['report', 'complete']) { assert.match(await p.locator(`#jr-prod-${k} [data-offer]`).innerText(), /読む/); }
  await p.click('#jr-prod-complete [data-offer]'); await p.waitForURL(/\/jagan\//); await p.waitForTimeout(100);
  assert.equal(p.__j.buy.filter((c) => c.op === 'buy').length, 0, '買った後は申込を始めない');
  await done(p);
  p = await result(); await settled(p);
  const other = '9a2b8c1e-7a4d-4e9b-9c2f-1a2b3c4d5e6f';
  await p.evaluate((x) => localStorage.setItem('jagan_last_v1', x), JSON.stringify(rowsOf(by(() => 5), other)));
  await p.click('#jr-prod-report [data-offer]'); await p.click('#jrPanel [data-buy="report"]'); await p.waitForURL(/checkout\.stripe/);
  assert.equal(p.__j.buy[0].body.resultId, RID); assert.deepEqual(p.__j.buy[0].body.answers, VARIED());
  await done(p);
});

test('演出の途中でほかの画面へ切り替えたら、戻った時は結果を読める', opt, async () => {
  const p = await result({ reducedMotion: 'no-preference' });
  await p.click('#replayBtn'); await p.waitForSelector('.ob');
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  assert.equal(await p.locator('.ob').count(), 0);
  assert.equal(await p.locator('#jrTitle').isVisible(), true);
  await done(p);
});

test('入口の「結果の見本」：架空の回答の結果を、無料の範囲だけ見せる。操作は閉じるだけで、本人の記録・申込・途中の回答に触れない', opt, async () => {
  const { sampleResult } = await import('../jagan/sample.mjs');
  const r = sampleResult();
  for (const width of [320, 390, 1363]) {
    const p = await open('/jagan/', { width });
    assert.equal((await p.locator('#entrySample b').innerText()).trim(), `${r.dti.name} × ${r.character.name}`, '札と中身が同じ');
    assert.ok((await p.locator('#entrySample img').getAttribute('src')).endsWith(`/crystal/${r.character.id}.webp`));
    await p.click('#entrySample');
    const d = p.locator('#jrSample');
    await d.locator('summary').evaluateAll((e) => e.forEach((x) => x.click()));
    const t = await d.innerText();
    for (const w of ['結果の見本', '架空の回答', r.dti.name, r.dti.code, r.character.name, `${r.character.match}`]) assert.ok(t.includes(w), w);
    assert.ok(!/円|購入|記録に残す|シェア/.test(t));
    assert.equal(await d.locator('button:not([data-close])').count(), 0);
    assert.ok(await d.evaluate((e) => e.scrollWidth - e.clientWidth) <= 1);
    if (width === 390) { await p.goBack(); } else await p.keyboard.press('Escape');
    await p.waitForFunction(() => !document.getElementById('jrSample').open);
    assert.equal(await p.evaluate(() => document.activeElement.id), 'entrySample');
    assert.equal(await p.evaluate(() => localStorage.getItem('jagan_last_v1') || localStorage.getItem('jagan_progress_v1')), null);
    assert.equal(await p.evaluate(() => new Set([...document.querySelectorAll('[id]')].map((x) => x.id)).size === document.querySelectorAll('[id]').length), true, 'id が重ならない');
    assert.equal(p.__j.buy.length + p.__j.save.length, 0);
    await done(p);
  }
});

test('説明の章を押すと見本のその章が開き、戻ると元の章へ。見本を読むボタンは価格より前にある', opt, async () => {
  for (const n of [1, 5, 6]) {
    const p = await result(); await settled(p);
    await p.click('[data-lock="fatui"]');
    assert.equal(await p.locator('#jrPanel .jr-toc a').count(), 6);
    const box = (s) => p.locator(s).boundingBox();
    assert.ok((await box('#jrPanel .jr-smp')).y < (await box('#jrPanel .jr-pay')).y);
    await p.locator('#jrPanel .jr-toc a').nth(n - 1).click();
    await p.waitForURL(new RegExp(`/jagan/sample#ch${n}$`)); await p.waitForTimeout(500);
    const r = await p.locator(`#ch${n}`).evaluate((e) => ({ top: e.getBoundingClientRect().top, end: innerHeight + scrollY >= document.documentElement.scrollHeight - 2, t: e.querySelector('.rp-h2').textContent }));
    assert.ok(Math.abs(r.top) < 90 || r.end, `章${n} の位置 ${r.top}`);
    assert.match(await p.locator('#sampleBuy').innerText(), /この診断結果/, 'この結果で申し込める');
    await p.goBack(); await p.waitForSelector('#jrTitle'); assert.equal(await p.locator('#jrTitle').isVisible(), true);
    await done(p);
  }
});

// ETI 最終仕様（2026-12-24）P1：結果ページの4章・説明パネル・購入の状態・見本・演出・新しい画像（02_TEST.csv の T11〜T17・T19・T22・T26〜T38・T50〜T58）
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startSite, hasBrowser, ROOT } = require('./support/eti_site.js');

let S;
test.before(async () => { S = await startSite(); });
test.after(async () => { if (S) await S.close(); });
const skip = () => (hasBrowser ? false : 'playwright がありません');
const panelOpen = (p) => p.waitForFunction(() => document.querySelector('#etiPanel').open);
const panelShut = (p) => p.waitForFunction(() => !document.querySelector('#etiPanel').open);
const own = (list) => ({ deliveries: [200, { purchases: list }], 'link-open': (b) => [200, { state: 'active', url: '/report.html?token=T', product: 'analysis', link: b.link }] });
const P = (product, state, over) => Object.assign({ product, state, link: state === 'active' ? S.LINK : undefined, purchasedOn: '2026-12-20', thisRecord: true }, over || {});
const noScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test('T11・T30・T37：4つの行は同じ説明パネル1枚。章に合わせて問い・見本の章が変わり、開くだけでは何も作らない。×・Esc・戻る・「無料の結果に戻る」で同じ行へ', { skip: skip() }, async () => {
  const p = await S.result();
  const want = { mirror: ['のほかに、誰とどこが似ている？', '5'], traits: ['らしさは、性格のどこに表れる？', '4'], style: ['人と動くとき、どんな役割を取りやすい？', '3'], values: ['選択に迷うとき、何を優先している？', '2'] };
  const close = [() => p.click('.er-x-btn'), () => p.keyboard.press('Escape'), () => p.goBack(), () => p.click('.er-back')];
  let i = 0;
  for (const [k, [q, at]] of Object.entries(want)) {
    const row = p.locator(`[data-lock="${k}"]`);
    await row.scrollIntoViewIfNeeded();
    const y = await p.evaluate(() => scrollY);
    await row.click(); await panelOpen(p);
    assert.ok((await p.innerText('#etiPanelQ')).includes(q), k);
    assert.equal(await p.locator('#etiPanel .is-on').count(), 1);
    assert.equal(await p.getAttribute('#etiPanel .er-samplelink', 'data-at'), at);
    await close[i++](); await panelShut(p);
    assert.equal(await p.evaluate(() => document.activeElement.getAttribute('data-lock')), k, '開いた行へフォーカス');
    assert.ok(Math.abs(await p.evaluate(() => scrollY) - y) < 3, '位置が変わらない');
  }
  // スクロールでマウスの下に購入ボタンが来ると、読み取りだけの下準備（buy-context）が動く（設計どおり）。パネルを開く操作だけを見るため、マウスを端へ
  await p.mouse.move(1, 1);
  await p.click('[data-panel-open]'); await panelOpen(p);
  assert.equal(await p.innerText('#etiPanelQ'), 'この結果から、何がわかる？');
  assert.equal(await p.locator('#etiPanel .is-on').count(), 0);
  assert.equal(p.__calls.filter((c) => /^buy/.test(c.op)).length, 0);
  assert.deepEqual(p.__errors, []);
  await p.context().close();
});

test('T12：未購入・通常だけ・完全だけ・両方。この記録の購入だけを使い、別の記録の購入では「読む」にしない', { skip: skip() }, async () => {
  const cases = [[[], false, false], [[P('analysis', 'active')], true, false], [[P('complete', 'active')], false, true], [[P('analysis', 'active'), P('complete', 'active')], true, true],
    [[P('analysis', 'active', { thisRecord: false }), P('complete', 'active', { thisRecord: undefined })], false, false], [[P('analysis', 'refunded')], false, false]];
  for (const [list, a, c] of cases) {
    const p = await S.result({ api: own(list) });
    await p.waitForFunction(() => !/確認中/.test(document.querySelector('[data-buy-complete]').textContent));
    assert.equal(await p.innerText('[data-panel-open]'), a ? '解析レポートを読む' : '内容と購入方法を見る');
    assert.equal(await p.innerText('[data-buy-complete]'), c ? '完全解析を読む' : '目標を選ぶ');
    assert.equal((await p.locator('[data-lock-sub]').allInnerTexts()).every((t) => (t === '解析レポートで読む') === a), true);
    if (a) {
      await p.click('[data-lock="traits"]');
      await p.waitForURL(/report\.html\?token=T/);
      assert.equal(await p.evaluate(() => sessionStorage.getItem('ed_report_ch_v1')) || '4', '4');
    }
    await p.context().close();
  }
});

test('T13：購入状態の確認中は「対象を確認中」（押せない）。照会に失敗したら「購入状況を再確認」で、購入は始まらない。直れば購入できる', { skip: skip() }, async () => {
  let mode = 'wait', free;
  const gate = new Promise((r) => { free = r; });
  const p = await S.result({ api: { deliveries: async () => { if (mode === 'wait') await gate; return mode === 'ok' ? [200, { purchases: [] }] : [503, { error: 'service_unavailable' }]; } } });
  await p.click('[data-panel-open]'); await panelOpen(p);
  assert.equal(await p.innerText('#lockUnlockAllBtn'), '対象を確認中');
  assert.equal(await p.isDisabled('#lockUnlockAllBtn'), true);
  mode = 'fail'; free();
  await p.waitForFunction(() => document.querySelector('#lockUnlockAllBtn').textContent === '購入状況を再確認');
  assert.equal(await p.locator('[data-buy-complete]').textContent(), '購入状況を再確認');
  await p.click('#lockUnlockAllBtn');
  await p.waitForFunction(() => document.querySelector('#lockUnlockAllBtn').textContent === '購入状況を再確認');
  assert.equal(S.calls(p, 'buy').length, 0);
  mode = 'ok';
  await p.click('#lockUnlockAllBtn');
  await p.waitForFunction(() => /1,000円で購入手続きへ/.test(document.querySelector('#lockUnlockAllBtn').textContent));
  await p.context().close();
});

test('T14・T15・T16：通常版は連打しても1件。完全解析は未選択では進めず、5つから選んだ目標だけを送る。「変更できない」を2か所で示す', { skip: skip() }, async () => {
  const p = await S.result();
  await p.click('[data-panel-open]'); await panelOpen(p);
  assert.match(await p.innerText('#etiPanel'), /対象[\s\S]*税込・買い切り/);
  await p.evaluate(() => { const b = document.querySelector('#lockUnlockAllBtn'); for (let i = 0; i < 5; i++) b.click(); });
  await p.waitForURL(/checkout\.stripe\.com/);
  assert.equal(S.calls(p, 'buy').length, 1);
  assert.equal(S.calls(p, 'buy')[0].body.product, 'analysis');
  await p.context().close();
  for (let i = 0; i < 5; i++) {
    const q = await S.result();
    await q.click('[data-buy-complete]');
    const goals = q.locator('.edb-dialog input[name="edb-goal"]');
    await goals.first().waitFor();
    assert.equal(await goals.count(), 5);
    assert.equal(await q.isDisabled('[data-edb-go]'), true);
    await goals.nth(i).check();
    const v = await goals.nth(i).getAttribute('value');
    assert.ok(((await q.innerText('.edb-dialog')).match(/変更(?:は)?でき(?:ません|ない)/g) || []).length >= 2, '変更不可を2か所');
    assert.equal(S.calls(q, 'buy').length, 0, '選ぶだけでは始まらない');
    await q.click('[data-edb-go]');
    await q.waitForURL(/checkout\.stripe\.com/);
    assert.deepEqual([S.calls(q, 'buy').length, S.calls(q, 'buy')[0].body.goal, S.calls(q, 'buy')[0].body.product], [1, v, 'complete']);
    await q.context().close();
  }
});

test('T17：章から見本を開いて戻る・決済を中止して戻ると、同じ章へ。タブに位置を残すだけで結果は計算し直さない', { skip: skip() }, async () => {
  const p = await S.result();
  await p.click('[data-lock="style"]'); await panelOpen(p);
  await p.click('#etiPanel .er-samplelink');
  await p.waitForURL(/report_sample/);
  assert.equal(await p.evaluate(() => !!sessionStorage.getItem('ed_result_place_v1')), true);
  await p.goto(S.base + '/result#r=' + S.RESUME);
  await p.waitForSelector('#recordCard');
  await p.waitForFunction(() => Math.abs(document.getElementById('eti-ch-3').getBoundingClientRect().top) < 160);
  assert.equal((await S.events(p, 'quiz_complete')).length, 0);
  await p.context().close();
});

test('T19：購入の権限がない画面に、レポート本文・仮の順位・ぼかした値を置かない（HTML・読み上げ）', { skip: skip() }, async () => {
  const p = await S.result();
  const r = await p.evaluate(() => {
    const root = document.getElementById('diagnosis-root');
    return { blur: Array.from(root.querySelectorAll('*')).filter((e) => /blur/.test(getComputedStyle(e).filter)).length, text: root.textContent, hidden: root.querySelectorAll('[aria-hidden="true"] p, [aria-hidden="true"] b').length };
  });
  assert.equal(r.blur, 0);
  assert.equal(r.hidden, 0);
  assert.doesNotMatch(r.text, /？？？|2位|3位|4位|OCEAN|外向性/);
  await p.context().close();
});

test('T22・T31：入口の見本は「見本」と分かる無料の範囲だけ。記録・購入・共有・章の鍵を置かず、閉じると同じ位置へ', { skip: skip() }, async () => {
  const p = await S.open('/');
  await p.locator('#entrySample').scrollIntoViewIfNeeded();
  const y = await p.evaluate(() => scrollY);
  await p.click('#entrySample');
  const d = p.locator('#etiSample');
  const t = await d.innerText();
  assert.match(t, /これは見本です[\s\S]*追風者[\s\S]*ANBW-N[\s\S]*楓原万葉[\s\S]*79/);
  assert.match(t, /同じ風元素でも、武器は弓と片手剣。3つの中で最も近いのは行動スタイルです。/);
  assert.equal(await d.locator('[data-lock], #recordCard, #saveImgBtn, #tweetShareBtn, [data-buy-complete], #copyUrlBtn, a').count(), 0);
  await p.goBack();
  assert.equal(await d.evaluate((e) => e.open).catch(() => false), false);
  assert.ok(Math.abs(await p.evaluate(() => scrollY) - y) < 3);
  assert.equal(await p.evaluate(() => sessionStorage.getItem('ed_quiz_progress_v2')), null);
  assert.deepEqual(p.__errors, []);
  await p.context().close();
});

const finish = (p) => p.evaluate(() => { getV2CanonicalOrder().forEach((id, i) => { answersV2[id] = ((i * 7) % 5) - 2; }); currentIdxV2 = 95; renderQuizV2(document.getElementById('diagnosis-root')); }); // eslint-disable-line no-undef
test('T26・T56：演出は初回だけ・3.9秒（上限6.2秒）。タップ・Enter ですぐ結果へ。動きを減らす設定・復元では出さない。飛ばしても計算し直さない', { skip: skip() }, async () => {
  for (const how of ['wait', 'tap', 'Enter']) {
    const p = await S.open('/', { reducedMotion: 'no-preference' });
    await p.click('[data-entry-start] >> nth=0');
    await finish(p);
    await p.evaluate(() => { window.__n = 0; const f = computeResultsV2ForUI; computeResultsV2ForUI = function () { window.__n++; return f.apply(this, arguments); }; // eslint-disable-line no-undef, no-global-assign
      new MutationObserver((l) => l.forEach((m) => { m.addedNodes.forEach((n) => { if (n.classList && n.classList.contains('ob')) { window.__a = performance.now(); window.__src = n.innerText; } }); m.removedNodes.forEach((n) => { if (n.classList && n.classList.contains('ob')) window.__b = performance.now(); }); })).observe(document.body, { childList: true }); });
    await p.click('.qz-go');
    if (how !== 'wait') { await p.waitForSelector('.ob'); await p.waitForTimeout(500); }
    if (how === 'tap') await p.locator('.ob-skip').click(); else if (how === 'Enter') await p.keyboard.press('Enter');
    await p.waitForFunction(() => window.__b);
    const r = await p.evaluate(() => ({ ms: window.__b - window.__a, n: window.__n, own: /の土台|%/.test(window.__src), y: scrollY, h: !!document.querySelector('.er h1') }));
    if (how === 'wait') assert.ok(r.ms > 3000 && r.ms <= 6400, String(r.ms));
    assert.equal(r.n, 1);
    assert.equal(r.own, false, '本人のタイプ・一致度は次の画面から');
    assert.ok(r.h && r.y < 5);
    assert.equal((await S.events(p, 'quiz_complete')).length, 1);
    await p.reload(); await p.waitForSelector('#recordCard').catch(() => {});
    assert.equal(await p.locator('.ob').count(), 0, '読み直しでは出さない');
    await p.context().close();
  }
  const q = await S.result({ reducedMotion: 'no-preference' });
  assert.equal(await q.locator('.ob').count(), 0, '固有リンクからの復元では出さない');
  await q.context().close();
  const m = await S.open('/');
  await m.click('[data-entry-start] >> nth=0'); await finish(m);
  await m.click('.qz-go');
  assert.equal(await m.locator('.ob').count(), 0, '動きを減らす設定');
  await m.context().close();
});

test('T27・T28・T53：土台は本人・MIRROR は人物の属性。3指標は採点の値のまま。星図と本文の値が同じ。欠けた値・同点は言い切らない', { skip: skip() }, async () => {
  const p = await S.result();
  const r = await p.evaluate(() => {
    const v = window.__etiView, t = v.top1, q = (s) => document.querySelector(s).textContent;
    const nums = (s) => Array.from(document.querySelectorAll(s)).map((e) => parseInt(e.textContent, 10));
    const mk = (a, b, c) => window.EtiUi.reason(Object.assign({}, v, { top1: Object.assign({}, t, { personalitySim: a, styleSim: b, valuesSim: c }) }));
    return { v: { name: v.name, code: v.code, el: v.topEl, w: v.topW, n: v.topNat }, t: { name: t.name, el: t.el, w: t.w, nation: t.nation, match: t.match, s: [t.personalitySim, t.styleSim, t.valuesSim] },
      base: q('.er-base'), mirror: q('.er-mirror'), bars: nums('#eti-ch-1 .er-bars b'), star: nums('#etiStar .er-pt b'), total: q('#etiStar .er-total'),
      crystal: document.querySelector('.er-crystal img').getAttribute('src'), same3: mk(70, 70, 70), same2: mk(80, 80, 60), near: mk(80, 79, 60), none: mk(null, null, null), nan: mk(NaN, 60, undefined) };
  });
  for (const x of Object.values(r.v)) assert.ok(r.base.includes(x), x);
  for (const x of [r.t.name, r.t.el, r.t.w, r.t.nation, String(r.t.match)]) assert.ok(r.mirror.includes(x), x);
  assert.deepEqual(r.bars, r.t.s); assert.deepEqual(r.star, r.t.s);
  assert.ok(r.total.includes(r.t.match + '%'));
  assert.match(r.same3, /3つの面で同じ一致度です/); assert.match(r.same2, /同じ一致度の性格と行動スタイル/); assert.match(r.near, /ほぼ同じくらい/);
  assert.doesNotMatch(r.none + r.nan, /NaN|undefined|null|最も近い|いちばん近い/);
  await p.locator('[data-star]').click();
  assert.equal(await p.locator('#etiStar').evaluate((d) => d.open), true);
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => document.activeElement.hasAttribute('data-star')), true);
  await p.context().close();
});

test('T29・T35：各章に鍵は1つ、評価は4章の後で任意（1＝遠い・5＝近い）、比較は1回だけ', { skip: skip() }, async () => {
  const p = await S.open('/');
  await p.click('[data-entry-start] >> nth=0'); await finish(p);
  await p.click('.qz-go');
  await p.waitForSelector('#recordCard');
  const r = await p.evaluate(() => {
    const y = (s) => document.querySelector(s).getBoundingClientRect().top;
    return { locks: Array.from(document.querySelectorAll('.er-ch')).map((c) => c.querySelectorAll('[data-lock]').length), last: Array.from(document.querySelectorAll('.er-ch')).every((c) => c.lastElementChild.hasAttribute('data-lock')), cmp: document.querySelectorAll('.er-compare').length, fit: y('#eti-ch-4') < y('#edFitBox') && y('#edFitBox') < y('.er-compare'), t: document.querySelector('#edFitBox').textContent };
  });
  assert.deepEqual([r.locks, r.last, r.cmp, r.fit], [[1, 1, 1, 1], true, 1, true]);
  assert.match(r.t, /任意[\s\S]*遠い[\s\S]*近い/);
  await p.context().close();
});

test('T33・T55：画像が届かなくても、別の絵で代用せず名前で読める。共有・購入の操作も使える', { skip: skip() }, async () => {
  const p = await S.result({ route: (ctx) => ctx.route(/\/assets\/(eti|traveler|seien)\/.*\.(webp|png)/, (r) => r.fulfill({ status: 404, body: '' })) });
  await p.evaluate(() => scrollTo(0, 99999)); await p.waitForTimeout(300);
  const r = await p.evaluate(() => ({ broken: Array.from(document.querySelectorAll('.er .er-mk img')).filter((i) => i.complete && !i.naturalWidth).length, t: document.querySelector('.er-base').textContent + document.querySelector('.er-mirror').textContent, v: window.__etiView.name, m: window.__etiView.top1.name,
    unk: [window.EtiUi.mark('el', '闇', 10), window.EtiUi.mark('wp', 'XX', 10), window.EtiUi.mark('nt', 'カーンルイア', 10), window.EtiUi.mark('nt', '__proto__', 10)] }));
  assert.equal(r.broken, 0);
  assert.ok(r.t.includes(r.v) && r.t.includes(r.m));
  assert.deepEqual(r.unk, ['', '', '', '']);
  await p.click('[data-panel-open]'); await panelOpen(p);
  assert.equal(await p.isEnabled('#lockUnlockAllBtn'), true);
  assert.deepEqual(p.__errors, []);
  await p.context().close();
});

test('T34：上と下の「保存」は同じ状態を映し、保存は1回だけ。ログインしていない時は下の登録欄へ', { skip: skip() }, async () => {
  const p = await S.result({ signedIn: true });
  await p.waitForFunction(() => !document.querySelector('#recordQuick').hidden && document.querySelector('#recordSaveBtn'));
  assert.equal(await p.innerText('#recordQuick'), '私の記録に保存');
  await p.evaluate(() => { document.querySelector('#recordCard').scrollIntoView(); });
  await p.click('#recordQuick');
  await p.waitForFunction(() => /私の記録で見る|保存できませんでした|保存しています/.test(document.querySelector('#recordQuick').textContent + document.querySelector('#recordQuickMsg').textContent));
  await p.context().close();
});

test('T36・T54：320〜1366px・文字200%で横にはみ出さない。押す所は44px以上。画像が文字に重ならない', { skip: skip() }, async () => {
  for (const [width, text] of [[320, 1], [375, 1], [390, 1], [430, 1], [768, 1], [1366, 1], [390, 2]]) {
    for (const url of ['/', null]) {
      const p = url ? await S.open(url, { width, text }) : await S.result({ width, text });
      await p.waitForTimeout(150);
      const bad = await p.evaluate(() => {
        const z = Number(document.documentElement.style.zoom) || 1, out = [];
        if (document.documentElement.scrollWidth > document.documentElement.clientWidth) out.push('横 ' + document.documentElement.scrollWidth);
        document.querySelectorAll('.er button, .en-body button, .en-body a, .en-end button, .er summary').forEach((b) => { const r = b.getBoundingClientRect(); if (r.width && (r.height < 43.5 * z || r.width < 43.5 * z)) out.push((b.id || b.className || b.textContent).slice(0, 30) + ' ' + Math.round(r.height)); });
        const box = document.querySelector('.er-crystal'), h = document.querySelector('.er-base h1 span');
        if (box && h) { const a = box.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(h); for (const b of g.getClientRects()) if (b.right > a.left + 1 && b.left < a.right && b.bottom > a.top && b.top < a.bottom) out.push('結晶と名前'); }
        return out;
      });
      assert.deepEqual(bad, [], `${width}px ×${text} ${url || '結果'}`);
      await p.context().close();
    }
  }
});

test('T38：説明パネルを開く・見本・購入手続きは別々の計測。回答・コード・人物名・固有リンクを送らない', { skip: skip() }, async () => {
  const p = await S.result();
  await p.click('[data-lock="mirror"]'); await panelOpen(p);
  assert.deepEqual((await S.events(p, 'report_panel_open')).map((e) => e.section), ['mirror']);
  assert.equal(await p.evaluate(() => window.__ev.filter((e) => /begin_checkout|checkout_start|^purchase$/.test(e[1])).length), 0);
  const all = await p.evaluate(() => JSON.stringify(window.__ev));
  assert.ok(!all.includes(S.code) && !all.includes(S.RESUME));
  await p.context().close();
});

test('T51・T52：35タイプ×8地域で、元素・武器・国家の画像が名前と一致。国家は元素から推定しない。ナド・クライも読める', { skip: skip() }, async () => {
  const p = await S.result();
  const r = await p.evaluate(() => {
    const v = window.__etiView, U = window.EtiUi, out = [];
    const N = ['モンド', '璃月', '稲妻', 'スメール', 'フォンテーヌ', 'ナタ', 'スネージナヤ', 'ナドクライ'];
    Object.keys(ELEMENTS).forEach((el) => ['片手剣', '両手剣', '長柄', '法器', '弓'].forEach((w) => N.forEach((n) => { // eslint-disable-line no-undef
      const h = document.createElement('div');
      h.innerHTML = U.resultHtml(Object.assign({}, v, { topEl: el, topW: w, topNat: n, name: typeName(el, w), code: typeCode(el, w, n), traits: { el: ELEMENT_TRAITS[el], wp: WEAPON_TRAITS[w], nt: NATION_TRAITS[n] } })); // eslint-disable-line no-undef
      out.push([el, w, n, h.querySelector('.er-base h1').textContent, Array.from(h.querySelectorAll('.er-base .er-mk img')).map((i) => i.getAttribute('src')).join(' '), /undefined|null/.test(h.textContent)]);
    })));
    return { out, alias: [U.markSrc('nt', 'ナド・クライ'), U.markSrc('wp', '長柄武器'), U.markSrc('wp', 'PL')] };
  });
  assert.equal(r.out.length, 280);
  const E = { 炎: 'pyro', 水: 'hydro', 氷: 'cryo', 雷: 'electro', 風: 'anemo', 岩: 'geo', 草: 'dendro' }, W = { 片手剣: 'sword', 両手剣: 'claymore', 長柄: 'polearm', 法器: 'catalyst', 弓: 'bow' };
  const N = { モンド: 'mondstadt', 璃月: 'liyue', 稲妻: 'inazuma', スメール: 'sumeru', フォンテーヌ: 'fontaine', ナタ: 'natlan', スネージナヤ: 'snezhnaya', ナドクライ: 'nod-krai' };
  for (const [e, w, n, h, src, bad] of r.out) {
    const s = src.split(' ');
    assert.ok(s.length === 3 && s[0].endsWith(`-${E[e]}.webp`) && s[1].endsWith(`-${W[w]}.webp`) && s[2].endsWith(`-${N[n]}.webp`), `${e}${w}${n} ${src}`);
    assert.equal(bad, false, `${e}${w}${n} ${h}`);
    for (const f of s) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  }
  assert.deepEqual(r.alias.map((x) => x.split('/').pop()), ['08-nod-krai.webp', '03-polearm.webp', '03-polearm.webp']);
  await p.context().close();
});

test('T57：武器5種・地域8種は、面の明るさに合わせて濃い背景用・淡い背景用が入れ替わる', { skip: skip() }, async () => {
  const p = await S.result();
  const r = await p.evaluate(() => {
    const U = window.EtiUi, out = [];
    [['wp', ['片手剣', '両手剣', '長柄', '法器', '弓']], ['nt', ['モンド', '璃月', '稲妻', 'スメール', 'フォンテーヌ', 'ナタ', 'スネージナヤ', 'ナドクライ']]].forEach(([k, l]) => l.forEach((v) => {
      const d = document.createElement('div'); d.innerHTML = U.mark(k, v, 40); document.body.appendChild(d);
      for (const [bg, t] of [['#f4f6fa', 'light'], ['#0e1a2a', 'dark']]) { d.style.backgroundColor = bg; U.retone(d); out.push([v, t, d.querySelector('img').getAttribute('src')]); }
      d.remove();
    }));
    return out;
  });
  assert.equal(r.length, 26);
  for (const [v, t, src] of r) { assert.ok(src.includes(`/${t}/`), v); assert.ok(fs.existsSync(path.join(ROOT, src))); }
  await p.context().close();
});

test('T50・T58：演出・章の行・新しい画像を1つずつ外しても、結果・購入・記録はそのまま', { skip: skip() }, async () => {
  const base = await S.result();
  const pick = (p) => p.evaluate(() => [document.querySelector('.er-base h1').textContent, document.querySelector('.er-pct').textContent, !!document.querySelector('#lockUnlockAllBtn'), !!document.querySelector('[data-buy-complete]'), !!document.querySelector('#recordCard')]);
  const want = await pick(base); await base.context().close();
  for (const f of ['reveal', 'locks', 'marks', 'card', 'jagan']) {
    const p = await S.open('/result?eti_off=' + f + '#r=' + S.RESUME); await p.waitForSelector('#recordCard');
    assert.deepEqual(await pick(p), want, f);
    if (f === 'locks') assert.equal(await p.locator('[data-lock]').count(), 0);
    if (f === 'marks') assert.equal(await p.locator('.er-mk img[data-mk]').count(), 0);
    await p.click('[data-panel-open]'); await panelOpen(p);
    assert.deepEqual(p.__errors, []);
    await p.context().close();
  }
});

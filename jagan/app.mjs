// jagan/app.mjs — 邪眼診断の画面（TOP・質問・結果・保存・画像保存・X共有）。
//   採点は jagan/engine（仕様パッケージの runtime.mjs・math.mjs をそのまま使用）。サーバーも同じ版で再計算する。
//   ・回答は 1〜5 の5段階だけ（補助選択肢・スキップなし）。50問すべてに答えると結果へ進める。
//   ・この端末に残すもの（localStorage）：途中の回答、最後の結果（再表示用）、ログイン前の保存待ち、共有の取消用の値。
//     ETI の pending（pendingDiagnosis_v1・v2）とは別のキーにする。
//   ・GA4 へは操作の種類だけを送る（回答・12スコア・結果 ID・公開 ID は送らない）。
import { computeDiagnosis, publicSummary, makeShareText, shareTextFromSummary, shareUrl, answerShareUrl, parseAnswerShareKey, RESULT_SCHEMA_VERSION } from './engine/runtime.mjs';
import { BUNDLE } from './engine/data.mjs';
import { renderResultPage, esc, heroGemsHtml } from './view.mjs';
import { wireSampleLinks } from './sample-buy.mjs';
import { profileParams, PROFILE_EVENT } from './analytics.mjs';
import { cardDataUrl } from './card.mjs';
import { supabaseClient, accessToken, salesOpen, buy, buyErrorText } from './client.mjs';

const ITEMS = BUNDLE.items;
const VERSION = ITEMS.item_set_version;
const ORDER = ITEMS.display_order;
const ITEM_BY_ID = Object.fromEntries(ITEMS.items.map((i) => [i.id, i]));
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const K = { progress: 'jagan_progress_v1', last: 'jagan_last_v1', pending: 'jagan_pending_save_v1', shares: 'jagan_shares_v1' };
const PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000; // ETI v2 の保存待ちと同じ 24 時間

const $ = (id) => document.getElementById(id);
const store = {
  get(k) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch { /* noop */ } },
};
// 邪眼の全イベントに diagnosis_type: 'jagan' を付ける（元素診断と並べて比べられるように）
function track(name, params) { try { if (typeof window.gtag === 'function') window.gtag('event', name, { diagnosis_type: 'jagan', ...(params || {}) }); } catch { /* 計測だけ */ } }
const newResultId = () => (crypto.randomUUID ? crypto.randomUUID()
  : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));

// ---- Supabase（ETI と同じ公開設定。本番ホストでは本番の設定だけを使う）と購入の呼び出しは jagan/client.mjs（レポートのページと共通） ----

// ---- 画面 ----
function show(view) {
  document.querySelectorAll('[data-view]').forEach((el) => { el.hidden = el.id !== `view-${view}`; });
  window.scrollTo(0, 0);
}
function message(text) { $('messageText').textContent = text; show('message'); }

// ---- 回答の状態（途中の回答はこの端末に残す。版が違えば使わない） ----
// 元素診断と同じ形式：5問ずつのページ、1〜5の丸を押す。50問すべてに答えると結果へ進める。
// 同じ丸をもう一度押すと選択を外す（元素診断と同じ）。欠測（null）は画面からは作らない。
const PAGE = 5;
let state = null; // { resultId, answers, page, focus }
function loadProgress() {
  const p = store.get(K.progress);
  if (!p || p.v !== VERSION || !UUID_RE.test(p.resultId || '') || !p.answers || typeof p.answers !== 'object') return null;
  const answers = {};
  for (const [k, v] of Object.entries(p.answers)) if (ITEM_BY_ID[k] && Number.isInteger(v) && v >= 1 && v <= 5) answers[k] = v;
  const page = Math.max(0, Math.min(Math.floor((ORDER.length - 1) / PAGE) * PAGE, Number(p.page) || 0));
  return { resultId: p.resultId, answers, page: page - (page % PAGE), focus: null };
}
function saveProgress() { if (state) store.set(K.progress, { v: VERSION, resultId: state.resultId, answers: state.answers, page: state.page }); }
const answeredCount = (a) => ORDER.filter((id) => Number.isInteger(a[id])).length;
const firstUnanswered = () => ORDER.find((id) => !Number.isInteger(state.answers[id]));
const pad2 = (n) => String(n).padStart(2, '0');

// ---- 質問 ----
let prevFocus = null;
let popId = null; // 押した丸を「ポワン」と光らせる
function renderQuiz() {
  const ids = ORDER.slice(state.page, state.page + PAGE);
  if (!state.focus || !ids.includes(state.focus)) state.focus = ids.find((id) => !Number.isInteger(state.answers[id])) || ids[0];
  const n = answeredCount(state.answers);
  const all = n === ORDER.length;
  const last = state.page + PAGE >= ORDER.length;
  const moved = prevFocus !== null && prevFocus !== state.focus && ids.includes(prevFocus);
  const opt = ITEMS.options;
  $('quizRoot').innerHTML = `
    <div class="qz-prog">
      <div class="qz-prog-top"><span class="qz-range">Q${pad2(state.page + 1)}—${pad2(Math.min(state.page + PAGE, ORDER.length))} <span class="of">/ ${ORDER.length}</span></span><span class="qz-count">回答済 <b>${n}</b></span></div>
      <div class="qz-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${ORDER.length}" aria-valuenow="${n}"><i style="width:${(n / ORDER.length) * 100}%"></i></div>
    </div>
    ${ids.map((id, i) => {
      const cur = state.answers[id];
      const st = id === state.focus ? 'is-active' : (Number.isInteger(cur) ? 'is-done' : 'is-next');
      const mo = moved ? (id === state.focus ? ' is-arriving' : (id === prevFocus && Number.isInteger(cur) ? ' is-settling' : '')) : '';
      return `<div class="qz-card ${st}${mo}" data-qid="${id}">
        <div class="qz-no">Q${state.page + i + 1}</div>
        <p class="qz-text">${esc(ITEM_BY_ID[id].text)}</p>
        <div class="qz-scale" role="radiogroup" aria-label="Q${state.page + i + 1}の回答">
          ${opt.map((o) => `<button type="button" data-v="${o.value}" role="radio" aria-label="${esc(o.label)}" aria-checked="${cur === o.value}" class="qz-dot${cur === o.value ? ' is-on' : ''}${cur === o.value && popId === id ? ' is-pop' : ''}">${o.value}</button>`).join('')}
        </div>
        <div class="qz-labels"><span>${esc(opt[0].label)}</span><span>${esc(opt[opt.length - 1].label)}</span></div>
      </div>`;
    }).join('')}
    <div class="qz-pager">
      <button type="button" id="qPrev" ${state.page === 0 ? 'disabled' : ''}>← 前の5問</button>
      ${last ? '<span></span>' : '<button type="button" id="qNext">次の5問 →</button>'}
    </div>
    ${all ? '<button type="button" class="qz-result" id="qResult">結果を見る →</button>' : ''}
    ${!all && last ? '<button type="button" class="qz-jump" id="qJump">未回答の設問へ →</button>' : ''}`;
  popId = null;
  if (moved) {
    const card = $('quizRoot').querySelector('.qz-card.is-active');
    if (card) requestAnimationFrame(() => {
      const r = card.getBoundingClientRect(), vh = window.innerHeight;
      if (r.top >= 12 && r.bottom <= vh - 12) return;
      const dy = r.top < 12 ? r.top - 16 : Math.min(r.bottom - vh + 24, r.top - 72);
      if (Math.abs(dy) >= 8) window.scrollBy({ top: dy, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  }
  prevFocus = state.focus;
}
function gotoPage(page) { state.page = page; state.focus = null; prevFocus = null; saveProgress(); renderQuiz(); window.scrollTo({ top: 0 }); }
let pageLock = false; // ページ送りの直後の連打で次のページの設問に答えない
function choose(id, v) {
  if (pageLock) return;
  const wasFocused = id === state.focus;
  if (state.answers[id] === v) { delete state.answers[id]; state.focus = id; saveProgress(); renderQuiz(); return; } // 選択を外す
  state.answers[id] = v;
  popId = id;
  if (window.EdAnalytics) window.EdAnalytics.progress('jagan', answeredCount(state.answers), ORDER.length);
  state.focus = id;
  const ids = ORDER.slice(state.page, state.page + PAGE);
  if (wasFocused) {
    const after = ids.slice(ids.indexOf(id) + 1).find((x) => !Number.isInteger(state.answers[x]));
    if (after) state.focus = after;
  }
  saveProgress();
  const pageDone = ids.every((x) => Number.isInteger(state.answers[x]));
  const last = state.page + PAGE >= ORDER.length;
  renderQuiz();
  if (pageDone && !last) {
    pageLock = true;
    setTimeout(() => { pageLock = false; if (state && ORDER.slice(state.page, state.page + PAGE).every((x) => Number.isInteger(state.answers[x]))) gotoPage(state.page + PAGE); }, 320);
  }
}
function startQuiz(resume) {
  state = resume || { resultId: newResultId(), answers: {}, page: 0, focus: null };
  prevFocus = null;
  saveProgress();
  if (!resume) { track('jagan_start', {}); if (window.EdAnalytics) window.EdAnalytics.start('jagan'); }
  show('quiz'); renderQuiz();
}
function finish() {
  if (answeredCount(state.answers) !== ORDER.length) return;
  const answers = {};
  for (const id of ORDER) answers[id] = state.answers[id];
  const last = { v: VERSION, resultId: state.resultId, answers, completedAt: new Date().toISOString() };
  store.set(K.last, last);
  store.del(K.progress);
  track('jagan_complete', window.EdAnalytics ? window.EdAnalytics.durationParams('jagan') : {});
  // 全設問の回答（並びは設問の表示順。回答 1〜5）
  showResult(last, { mode: 'fresh' });
  // 診断の傾向（邪眼・異相・DTI・ファトゥス・12特性の10点刻み）。新しく終えた結果だけ
  try { const prof = profileParams(current && current.result); if (prof) track(PROFILE_EVENT, prof); } catch { /* 計測だけ */ }
  try { history.replaceState(null, '', '/jagan/#result'); } catch { /* noop */ }
}

// ---- 結果 ----
let current = null; // { result, answers, mode }
function showResult(record, { mode, savedAt } = {}) {
  let result;
  if (mode === 'saved') result = record.snapshot;
  else {
    try { result = computeDiagnosis({ answers: record.answers, resultId: record.resultId, itemSetVersion: VERSION }, BUNDLE); }
    catch (e) { message('結果を表示できませんでした。もう一度診断してください。'); return; }
  }
  current = { result, answers: mode === 'saved' ? result.answers : record.answers, mode };
  $('resultBody').innerHTML = renderResultPage(result, BUNDLE, { chapters: !!(window.EtiFlags && window.EtiFlags.jagan) });
  if (mode === 'shared') { showShared(); return; }
  bindResult();
  // 結果の納得度：いま診断を終えた結果だけ（保存した結果・共有リンクでは出さない）
  if (mode === 'fresh' && window.EdAnalytics) {
    const row = document.querySelector('#resultBody .rx-share-row');
    if (row) { const box = document.createElement('div'); row.insertAdjacentElement('afterend', box); window.EdAnalytics.mountFeedback(box, 'jagan'); }
  }
  const banner = $('savedBanner');
  banner.hidden = mode !== 'saved';
  if (mode === 'saved') banner.textContent = `私の記録に保存した結果です（${new Date(savedAt).toLocaleString('ja-JP')}・保存時の版 ${result.versions.interpretation}）。`;
  const shareable = summaryOf(result) !== null;
  $('imageBtn').disabled = !shareable;
  $('shareBtn').disabled = !shareable;
  $('pendingFix').hidden = true;
  setStatus(shareable ? '' : 'この結果は画像保存・共有できません。');
  const saveBtn = $('saveBtn');
  if (mode === 'saved') { saveBtn.textContent = '✓ 保存済み'; saveBtn.disabled = true; }
  else if (store.get(K.pending) && store.get(K.pending).resultId === result.resultId) { saveBtn.textContent = '私の記録に保存する（ログイン待ち）'; saveBtn.disabled = false; }
  else { saveBtn.textContent = '私の記録に保存する'; saveBtn.disabled = false; }
  show('result');
}
function summaryOf(result) { try { return publicSummary(result); } catch { return null; } }

// ---- 共有された結果（/jagan/?s=<回答の共有キー>。X の共有リンクから） ----
//   元素診断と同じく、共有した人の完了ページをそのまま表示し、この結果のレポート（¥1,000・¥3,000）も申し込める。
//   この端末の最後の結果と同じ回答なら（共有した本人）、ふだんの完了ページとして開く（保存・共有もできる）。
//   見る人の端末の記録（最後の結果）は、申し込むまで書き換えない。保存・共有は本人の完了ページだけ。
const SHARED_RID = 'jagan_shared_rid_v1';
function sameAnswers(a, b) { return !!a && !!b && ORDER.every((id) => a[id] === b[id]); }
function openShared(k) {
  const p = parseAnswerShareKey(k);
  if (!p || p.itemSetVersion !== VERSION) { message('この共有リンクの結果は、現在の邪眼診断では表示できません。'); return; }
  const last = store.get(K.last);
  if (last && last.v === VERSION && UUID_RE.test(last.resultId || '') && sameAnswers(last.answers, p.answers)) {
    showResult(last, { mode: 'fresh' });
    try { history.replaceState(null, '', '/jagan/#result'); } catch { /* noop */ }
    return;
  }
  // 申込に使う結果の ID（同じタブで開き直しても同じ ID。購入 API は UUID の resultId を求める）
  let rid = null;
  try { const m = JSON.parse(sessionStorage.getItem(SHARED_RID) || 'null'); if (m && m.k === k && UUID_RE.test(m.rid || '')) rid = m.rid; } catch { /* noop */ }
  if (!rid) { rid = newResultId(); try { sessionStorage.setItem(SHARED_RID, JSON.stringify({ k, rid })); } catch { /* noop */ } }
  showResult({ answers: p.answers, resultId: rid }, { mode: 'shared' });
}
function showShared() {
  const body = $('resultBody');
  body.querySelectorAll('.rx-share-row, .rx-save').forEach((el) => el.remove());
  const banner = $('savedBanner');
  banner.hidden = false;
  banner.textContent = '共有された邪眼診断の結果です。';
  body.insertAdjacentHTML('beforeend', `<section class="rx-card rx-save">
      <p class="rx-save-k">あなたの深淵は</p>
      <p class="rx-save-text">50問に答えると、あなたの邪眼・異相・ファトゥスがわかります。</p>
      <a class="rx-save-btn" href="/jagan/" data-shared-start style="display:inline-block;text-decoration:none">邪眼診断をはじめる</a>
    </section>`);
  body.querySelector('[data-shared-start]').addEventListener('click', () => track('jagan_shared_start', {}));
  setupBuy();
  wireSampleLinks(body, () => current && current.result, 'result');
  document.querySelectorAll('#resultBody details.rx-more-main').forEach((d) => d.addEventListener('toggle', () => { if (d.open) track('jagan_detail_open', { source: 'shared' }); }));
  $('retryBtn').textContent = '自分も診断する';
  track('jagan_shared_open', {});
  show('result');
}
function setStatus(text, isError) { const s = $('actionStatus'); s.textContent = text || ''; s.classList.toggle('is-error', !!isError); }

// 保存：ログイン中ならサーバーへ（サーバーが再計算して保存）。未ログインなら保存待ちを残してマイページでログイン
let saving = false;
async function save() {
  if (!current || current.mode === 'saved' || saving) return;
  track('jagan_save_click', {});
  const r = current.result;
  const payload = { resultId: r.resultId, itemSetVersion: r.versions.itemSet, answers: current.answers };
  const btn = $('saveBtn');
  const token = await accessToken();
  if (!token) {
    if (!supabaseClient()) { setStatus('ログイン・保存は現在ご利用いただけません。', true); return; }
    store.set(K.pending, { ...payload, at: Date.now() });
    // ETI の「保存後に結果ページへ戻る」印が残っていると、マイページから ETI の結果へ移るため消す
    try { localStorage.removeItem('ed_save_return_v1'); } catch { /* noop */ }
    setStatus('マイページでログインすると、この結果を保存します。');
    location.href = '/mypage?from=jagan';
    return;
  }
  saving = true; btn.disabled = true; btn.textContent = '保存中…'; setStatus('');
  try {
    const res = await fetch('/api/jagan-save', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(payload) });
    const out = await res.json().catch(() => ({}));
    if (res.ok && out.ok) {
      store.del(K.pending);
      btn.textContent = '✓ 保存しました';
      $('actionStatus').innerHTML = '私の記録に保存しました。<a href="/mypage#jagan">私の記録で見る ›</a>';
      track('jagan_save_success', {});
      return;
    }
    if (res.status === 403 && out.error === 'registration_required') {
      store.set(K.pending, { ...payload, at: Date.now() });
      $('actionStatus').innerHTML = '保存の前に、マイページで登録（利用規約への同意）を完了してください。完了すると自動で保存します。<a href="/mypage?from=jagan">マイページへ ›</a>';
      btn.disabled = false; btn.textContent = '私の記録に保存する';
      return;
    }
    const why = res.status === 503 ? '保存は現在ご利用いただけません（準備中）。' : res.status === 409 ? 'この結果は保存できません（別のアカウントで保存済みです）。' : '保存に失敗しました。';
    setStatus(`${why}もう一度押すと再試行します。`, true);
    btn.disabled = false; btn.textContent = '私の記録に保存する（再試行）';
  } catch {
    setStatus('通信に失敗しました。もう一度押すと再試行します。', true);
    btn.disabled = false; btn.textContent = '私の記録に保存する（再試行）';
  } finally { saving = false; }
}

// 画像保存：押したときに描く（生成中・失敗でも他の操作は止めない）
let imaging = false;
async function saveImage() {
  if (!current || imaging) return;
  const s = summaryOf(current.result);
  if (!s) return;
  imaging = true;
  track('jagan_image_save', {});
  try {
    // 元素診断と同じ：その場に画像を表示し、長押し（PCは右クリック）で保存してもらう
    const url = cardDataUrl(s);
    let overlay = $('saveImgOverlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'saveImgOverlay';
      overlay.className = 'jg-img-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-label', '結果の画像');
      document.body.appendChild(overlay);
    }
    overlay.innerHTML = `<p>画像を長押しして「写真に保存」を選んでください<br><small>パソコンでは右クリックで保存できます</small></p>
      <img src="${url}" alt="邪眼診断の結果画像">
      <button type="button" id="closeImgOverlay">閉じる</button>`;
    overlay.hidden = false;
    $('closeImgOverlay').onclick = () => { overlay.hidden = true; };
  } catch {
    setStatus('画像を作成できませんでした。もう一度押すと再試行します。', true);
  } finally { imaging = false; }
}

// X共有：元素診断と同じく、押したらすぐに X の投稿画面を開く（確認の画面は挟まない。投稿は X の画面で本人が確定する）
function share() {
  if (!current) return;
  const r = current.result;
  track('jagan_share_click', {});
  // 公開してよい結果だけを載せた共有 URL（サーバーへの登録なし。この URL から各結果の OGP が出る）
  let s;
  try { s = publicSummary(r); } catch { setStatus('この結果は共有できません。', true); return; }
  // 元素診断と同じく、回答を載せた URL（開くと、この完了ページをそのまま再現する）。載せられない時は結果だけの形
  const url = answerShareUrl(location.origin, current.answers, r.versions.itemSet) || shareUrl(location.origin, s);
  let text;
  try { text = makeShareText(r, url, `${location.origin}/`); } catch { text = shareTextFromSummary(s, url); }
  track('jagan_share_open_x', {});
  if (window.EdShare) { window.EdShare.open(text); return; }
  window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}

// ---- 保存した結果の再表示（/jagan/?saved=<結果ID>。本人の行だけ RLS で読める） ----
async function openSaved(resultId) {
  const c = supabaseClient();
  if (!c) { message('ログイン・保存は現在ご利用いただけません。'); return; }
  const token = await accessToken();
  if (!token) { message('保存した結果を見るには、マイページでログインしてください。'); return; }
  try {
    const { data, error } = await c.from('jagan_results').select('result_id,snapshot,created_at').eq('result_id', resultId).maybeSingle();
    if (error || !data) { message('保存した結果が見つかりませんでした（削除された、または別のアカウントの結果です）。'); return; }
    // 保存時の判定のまま表示する。旧版の記録は今回の判定へ読み替えない（再判定しない）
    if (!data.snapshot || data.snapshot.schemaVersion !== RESULT_SCHEMA_VERSION) {
      const h = data.snapshot || {};
      message(`この記録は旧版の判定（${h.schemaVersion || '版不明'}）で保存されています。現在の邪眼診断（DTI）とは判定の方法が異なるため、ここでは表示しません。新しく診断すると、DTIの結果として残せます。`);
      return;
    }
    showResult({ snapshot: data.snapshot }, { mode: 'saved', savedAt: data.created_at });
  } catch { message('読み込みに失敗しました。時間をおいて再度お試しください。'); }
}

// 結果ページの操作（結果を描くたびに結び直す）
function bindResult() {
  $('saveBtn').addEventListener('click', save);
  $('imageBtn').addEventListener('click', saveImage);
  $('shareBtn').addEventListener('click', share);
  setupBuy();
  // サンプルへ：この結果をこのタブに置いてから開く（サンプル下部から、この結果で申し込める）
  wireSampleLinks($('resultBody'), () => current && current.result, 'result');
  $('fixAnswersBtn').addEventListener('click', () => {
    if (!current || current.mode !== 'fresh') return;
    const answers = {};
    for (const [k, v] of Object.entries(current.answers)) if (Number.isInteger(v)) answers[k] = v;
    state = { resultId: current.result.resultId, answers, page: 0, focus: null };
    const id = firstUnanswered(); if (id) { const i = ORDER.indexOf(id); state.page = i - (i % PAGE); }
    saveProgress(); show('quiz'); renderQuiz();
  });
  document.querySelectorAll('#resultBody details.rx-more-main').forEach((d) => d.addEventListener('toggle', () => { if (d.open) track('jagan_detail_open', {}); }));
}

// ---- 邪眼解析レポート（¥1,000）・完全解析（¥3,000）の申込（販売中だけ。金額・商品はサーバーが決める） ----
//   元素診断と同じく、完了ページの導線はログイン・購入済みかどうかで変えない（常に ¥1,000・¥3,000。再購入も受け付ける）。
//   購入済みのレポートは、マイページ・固有リンクから読む。
// 申込ボタンの場所（GA4 の source。購入 API へ送る source と同じ値）
const ctaSource = () => (current && current.mode === 'saved' ? 'saved_result' : current && current.mode === 'shared' ? 'shared' : 'result');
const productOfBtn = (b) => (b.getAttribute('data-buy') === 'complete' ? 'complete' : 'report');
function setupBuy() {
  const btns = Array.from(document.querySelectorAll('#resultBody [data-buy]'));
  if (!salesOpen() || !current) {
    btns.forEach((b) => b.addEventListener('click', () => track(productOfBtn(b) === 'complete' ? 'jagan_complete_cta' : 'jagan_report_cta', { state: 'closed', source: ctaSource() })));
    return;
  }
  document.querySelectorAll('#resultBody .rx-sales-note').forEach((n) => { n.hidden = true; });
  if (window.EdAnalytics) {
    const src = ctaSource();
    window.EdAnalytics.ctaView(btns.filter((b) => productOfBtn(b) !== 'complete'), { diagnosis_type: 'jagan', product_id: 'jagan_report_v1', state: 'open', source: src });
    window.EdAnalytics.ctaView(btns.filter((b) => productOfBtn(b) === 'complete'), { diagnosis_type: 'jagan', product_id: 'jagan_complete_v1', state: 'open', source: src });
  }
  btns.forEach((b) => {
    const product = productOfBtn(b);
    b.disabled = false;
    b.removeAttribute('aria-disabled');
    if (product !== 'complete') { const small = b.querySelector('small'); if (small) small.remove(); }
    b.addEventListener('click', () => onBuy(b, product));
  });
}
async function onBuy(btn, product) {
  if (!current) return;
  const r = current.result;
  const isC = product === 'complete';
  track(isC ? 'jagan_complete_cta' : 'jagan_report_cta', { state: 'open', source: ctaSource() });
  const box = isC ? btn.closest('.dp-fold') : null;
  const msg = box ? box.querySelector('[data-dipper-msg]') : null;
  const old = !isC && btn.parentElement && btn.parentElement.querySelector('.rx-buy-error');
  if (old) old.remove();
  if (msg) msg.textContent = '';
  const label = btn.innerHTML;
  btn.disabled = true;
  btn.textContent = '決済の画面を準備しています…';
  // 共有リンクから申し込む：決済を中止して戻った時に、この結果へ戻れるよう最後の結果にする
  if (current.mode === 'shared') store.set(K.last, { v: VERSION, resultId: r.resultId, answers: current.answers, completedAt: new Date().toISOString() });
  const out = await buy({ resultId: r.resultId, itemSetVersion: r.versions.itemSet, answers: current.answers, source: ctaSource(), product });
  if (out.ok) return;
  btn.disabled = false;
  btn.innerHTML = label;
  if (out.error === 'in_progress') return;
  if (msg) { msg.textContent = buyErrorText(out.error); return; }
  const p = document.createElement('p');
  p.className = 'jg-small rx-buy-error';
  p.setAttribute('role', 'alert');
  p.textContent = buyErrorText(out.error);
  btn.insertAdjacentElement('afterend', p);
}

// ---- 起動 ----
function wire() {
  document.querySelectorAll('[data-start]').forEach((b) => b.addEventListener('click', () => startQuiz(null)));
  document.querySelectorAll('[data-track]').forEach((a) => a.addEventListener('click', () => track(a.dataset.track, {})));
  $('resumeBtn').addEventListener('click', () => { const p = loadProgress(); if (p) startQuiz(p); });
  $('lastResultBtn').addEventListener('click', (e) => {
    const l = store.get(K.last);
    if (l && l.v === VERSION && UUID_RE.test(l.resultId || '')) { e.preventDefault(); showResult(l, { mode: 'fresh' }); history.replaceState(null, '', '/jagan/#result'); }
    // この端末に前回の結果が無いときは、リンク先（マイページの邪眼診断の記録）へ進む
  });
  $('quizRoot').addEventListener('click', (e) => {
    const dot = e.target.closest('.qz-dot');
    const card = e.target.closest('.qz-card');
    if (dot && card) { choose(card.dataset.qid, Number(dot.dataset.v)); return; }
    if (card && card.dataset.qid !== state.focus) { state.focus = card.dataset.qid; renderQuiz(); return; }
    if (e.target.id === 'qPrev' && state.page > 0) gotoPage(state.page - PAGE);
    else if (e.target.id === 'qNext') gotoPage(state.page + PAGE);
    else if (e.target.id === 'qResult') finish();
    else if (e.target.id === 'qJump') { const id = firstUnanswered(); if (id) { const i = ORDER.indexOf(id); gotoPage(i - (i % PAGE)); state.focus = id; renderQuiz(); } }
  });
  $('retryBtn').addEventListener('click', () => { store.del(K.progress); history.replaceState(null, '', '/jagan/'); startQuiz(null); });
  document.addEventListener('keydown', (e) => {
    if ($('view-quiz').hidden || !state || e.target.closest('input,textarea')) return;
    if (/^[1-5]$/.test(e.key) && state.focus) choose(state.focus, Number(e.key));
  });
}

function boot() {
  wire();
  try { $('heroGems').innerHTML = heroGemsHtml(); } catch { /* 装飾だけ */ }
  document.querySelectorAll('[data-operator]').forEach((b) => b.addEventListener('click', () => $('operatorDialog').showModal()));
  document.querySelectorAll('[data-operator-close]').forEach((b) => b.addEventListener('click', () => $('operatorDialog').close()));
  const params = new URLSearchParams(location.search);
  const saved = params.get('saved');
  if (saved && UUID_RE.test(saved)) { openSaved(saved); return; }
  if (params.has('s')) { openShared(params.get('s')); return; }
  const last = store.get(K.last);
  const validLast = last && last.v === VERSION && UUID_RE.test(last.resultId || '') ? last : null;
  if (location.hash === '#result' && validLast) { showResult(validLast, { mode: 'fresh' }); return; }
  // 決済の画面で中止して戻った：前の結果に戻す（お支払いはされていない）
  if (params.get('checkout') === 'canceled' && validLast) {
    showResult(validLast, { mode: 'fresh' });
    setStatus('お支払いは完了していません（決済を中止しました）。もう一度お申し込みいただけます。');
    try { history.replaceState(null, '', '/jagan/#result'); } catch { /* noop */ }
    return;
  }
  const p = loadProgress();
  $('resumeBtn').hidden = !(p && answeredCount(p.answers) > 0);

  show('top');
}
boot();

// jagan/app.mjs — 邪眼診断の画面（入口・質問・演出・結果・記録・画像・X共有・購入への入口）。
//   採点は jagan/engine（仕様パッケージの runtime.mjs・math.mjs をそのまま使用）。サーバーも同じ版で再計算する。
//   ・回答は 1〜5 の5段階だけ。50問すべてに答えると結果へ進める。答えただけで次のページへは進まない。
//   ・この端末に残すもの（localStorage）：途中の回答、最後の結果（再表示用）、ログイン前の保存待ち。
//   ・外へ出すもの（共有）は公開要約だけ。回答・12特性の得点・結果 ID は、URL・文章・画像・計測に入れない。
//   ・GA4 へは操作の種類・場所・商品の種類だけを送る。
import { computeDiagnosis, publicSummary, makeShareText, shareUrl, RESULT_SCHEMA_VERSION } from './engine/runtime.mjs';
import { BUNDLE } from './engine/data.mjs';
import { esc } from './view.mjs';
import { renderResultPage, renderSample, offerHtml, mark, CHAPTERS } from './result-view.mjs';
import { ELEMENT_COLOR, ISOU_COLOR } from './site-copy.mjs';
import { sampleResult } from './sample.mjs';
import { wireSampleLinks } from './sample-buy.mjs';
import { cardDataUrl } from './card.mjs';
import { supabaseClient, accessToken, publicConfig, salesOpen, buy, buyErrorText } from './client.mjs';

const ITEMS = BUNDLE.items;
const VERSION = ITEMS.item_set_version;
const ORDER = ITEMS.display_order;
const ITEM_BY_ID = Object.fromEntries(ITEMS.items.map((i) => [i.id, i]));
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const K = { progress: 'jagan_progress_v1', last: 'jagan_last_v1', pending: 'jagan_pending_save_v1' };
const REC_KEY = 'jagan_rec_v1';     // 「今回の記録を見る」：私の記録でこの記録を開く印（このタブだけ・URL には出さない）
const PLACE_KEY = 'jagan_place_v1'; // 見本・決済から戻った時に、開いていた章・商品へ戻る印（このタブだけ）
const flag = (k) => !(window.JaganFlags && window.JaganFlags[k] === false);
const calmMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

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
function show(view, { keep } = {}) {
  document.querySelectorAll('[data-view]').forEach((el) => { el.hidden = el.id !== `view-${view}`; });
  document.body.dataset.phase = view;
  if (!keep) window.scrollTo(0, 0);
}
function message(html) { $('messageText').innerHTML = html; show('message'); }

// ---- 重ねる画面：閉じる・背景・Esc・端末の「戻る」で、開いた場所へ戻る ----
let layer = null;
function openLayer(d, from) {
  if (!d || d.open) return;
  layer = { d, from: from || document.activeElement, y: window.scrollY, pushed: false };
  try { history.pushState({ jaganLayer: 1 }, '', location.href); layer.pushed = true; } catch { /* 「戻る」で閉じられないだけ */ }
  d.showModal();
  document.documentElement.classList.add('jr-noscroll');
  d.scrollTop = 0;
}
function closeLayer(viaBack) {
  const c = layer; if (!c) return;
  layer = null;
  document.documentElement.classList.remove('jr-noscroll');
  if (c.d.open) c.d.close();
  if (Math.abs(window.scrollY - c.y) > 2) window.scrollTo({ top: c.y, behavior: 'instant' });
  try { if (c.from && c.from.isConnected) c.from.focus({ preventScroll: true }); } catch { /* noop */ }
  if (c.pushed && !viaBack && history.state && history.state.jaganLayer) history.back();
}
window.addEventListener('popstate', () => { if (layer) closeLayer(true); });
function wireLayer(d) {
  if (d.wired) return; d.wired = true;
  d.addEventListener('cancel', (e) => { e.preventDefault(); closeLayer(); });
  d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) closeLayer(); });
}

// ---- 回答の状態（途中の回答はこの端末に残す。版が違えば使わない） ----
const PAGE = 5;
let state = null; // { resultId, answers, page }
let storageOk = true;
function loadProgress() {
  const p = store.get(K.progress);
  if (!p || p.v !== VERSION || !UUID_RE.test(p.resultId || '') || !p.answers || typeof p.answers !== 'object') return null;
  const answers = {};
  for (const [k, v] of Object.entries(p.answers)) if (ITEM_BY_ID[k] && Number.isInteger(v) && v >= 1 && v <= 5) answers[k] = v;
  const page = Math.max(0, Math.min(ORDER.length - PAGE, Number(p.page) || 0));
  return { resultId: p.resultId, answers, page: page - (page % PAGE) };
}
function saveProgress() { if (state) storageOk = store.set(K.progress, { v: VERSION, resultId: state.resultId, answers: state.answers, page: state.page }); }
const answered = (a, id) => Number.isInteger(a[id]);
const answeredCount = (a) => ORDER.filter((id) => answered(a, id)).length;
const pad2 = (n) => String(n).padStart(2, '0');
const labelOf = (v) => (ITEMS.options.find((o) => o.value === v) || {}).label || '未回答';

// ---- 質問：5問ずつ。答えても自動では進まない。空欄のまま進もうとしたら、その問いへ戻す ----
const pageIds = () => ORDER.slice(state.page, state.page + PAGE);
function progressHtml(n) {
  return `<p class="qz-count">回答済み <b>${n}</b> / ${ORDER.length}</p>
    <div class="qz-bar" role="progressbar" aria-label="回答の進み具合" aria-valuemin="0" aria-valuemax="${ORDER.length}" aria-valuenow="${n}">${Array.from({ length: 10 }, (_, i) => `<i style="--p:${Math.min(100, Math.max(0, (n - PAGE * i) * 20))}%"></i>`).join('')}</div>`;
}
function renderQuiz() {
  const last = state.page + PAGE >= ORDER.length, opt = ITEMS.options;
  $('quizRoot').innerHTML = `<div class="qz-top"><b>邪眼診断</b><button type="button" id="qPause">中断する</button></div>
    <div class="qz-prog"><h2 id="qzRange" tabindex="-1">Q ${pad2(state.page + 1)} — ${pad2(state.page + PAGE)}</h2><div id="qzProg">${progressHtml(answeredCount(state.answers))}</div></div>
    <p class="qz-lead">ふだんの自分に近いものを選んでください。</p>
    ${pageIds().map((id, i) => {
      const cur = state.answers[id];
      return `<section class="qz-card${cur ? ' is-done' : ''}" data-qid="${id}"><p class="qz-no"><span>Q ${pad2(state.page + i + 1)}</span><span class="qz-picked" aria-hidden="true">${esc(labelOf(cur))}</span></p>
        <h3 class="qz-text" id="qt-${id}">${esc(ITEM_BY_ID[id].text)}</h3>
        <div class="qz-scale" role="radiogroup" aria-labelledby="qt-${id}">${opt.map((o) => `<label class="qz-dot" data-v="${o.value}"><input type="radio" name="q-${id}" value="${o.value}" aria-label="${o.value}　${esc(o.label)}"${cur === o.value ? ' checked' : ''}><span aria-hidden="true">${o.value}</span></label>`).join('')}</div>
        <p class="qz-labels" aria-hidden="true"><span>${esc(opt[0].label)}</span><span>${esc(opt[opt.length - 1].label)}</span></p></section>`;
    }).join('')}
    <p class="qz-err" id="qErr" role="alert" hidden></p>
    <p class="qz-lead" id="qStore"${storageOk ? ' hidden' : ''}>この端末には途中の回答を残せません。このまま最後まで答えると、結果は表示できます。</p>
    <button type="button" class="qz-go" id="${last ? 'qResult' : 'qNext'}">${last ? '診断結果を見る' : '次の5問へ　→'}</button>
    ${state.page ? '<button type="button" class="qz-prev" id="qPrev">←　前の5問</button>' : ''}`;
}
function gotoPage(page) { state.page = page; saveProgress(); renderQuiz(); window.scrollTo(0, 0); $('qzRange').focus({ preventScroll: true }); }
// 選んだ所だけを書き換える（描き直さないので、焦点も画面の位置も動かない）
function choose(id, v) {
  state.answers[id] = v;
  saveProgress();
  const n = answeredCount(state.answers), card = document.querySelector(`.qz-card[data-qid="${id}"]`);
  if (card) {
    card.classList.add('is-done'); card.classList.remove('is-gap');
    card.querySelector('.qz-picked').textContent = labelOf(v);
    const input = card.querySelector(`input[value="${v}"]`); if (input) input.checked = true;
  }
  $('qzProg').innerHTML = progressHtml(n);
  $('qStore').hidden = storageOk;
  if (!document.querySelector('.qz-card.is-gap')) $('qErr').hidden = true;
  if (window.EdAnalytics) window.EdAnalytics.progress('jagan', n, ORDER.length);
  if (n === ORDER.length) preload();
}
// 空欄がある時：その問いを見せて知らせる。戻り値は空欄が無いか
function checkBlank(ids) {
  const miss = ids.filter((id) => !answered(state.answers, id));
  if (!miss.length) return true;
  const i = ORDER.indexOf(miss[0]), page = i - (i % PAGE);
  if (page !== state.page) { state.page = page; saveProgress(); renderQuiz(); }
  document.querySelectorAll('.qz-card').forEach((c) => c.classList.toggle('is-gap', miss.includes(c.dataset.qid)));
  const e = $('qErr'); e.hidden = false; e.textContent = `まだ答えていない問いが${miss.length}つあります。Q ${pad2(i + 1)} から続けてください。`;
  const card = document.querySelector(`.qz-card[data-qid="${miss[0]}"]`);
  card.scrollIntoView({ block: 'center', behavior: 'instant' });
  card.querySelector('input').focus({ preventScroll: true });
  return false;
}
function startQuiz(resume) {
  state = resume || { resultId: newResultId(), answers: {}, page: 0 };
  saveProgress();
  if (!resume) { track('jagan_start', {}); if (window.EdAnalytics) window.EdAnalytics.start('jagan'); }
  show('quiz'); renderQuiz();
}
// 新しく始める。途中の回答がある時は、消してよいか確かめてから
function startNew(from) {
  const p = loadProgress(), n = p ? answeredCount(p.answers) : 0;
  if (!n) { startQuiz(null); return; }
  const d = $('restartDialog');
  $('restartN').textContent = `${n}問`;
  $('restartYes').onclick = () => { closeLayer(); store.del(K.progress); startQuiz(null); };
  openLayer(d, from);
}
function compute(record) { return computeDiagnosis({ answers: record.answers, resultId: record.resultId, itemSetVersion: VERSION }, BUNDLE); }
// 50問そろった時に、演出で使う画像だけ先に読む（結果の内容は画面に出さない）
let warm = [];
function preload() {
  if (!flag('reveal') || !flag('marks') || calmMotion()) return;
  try {
    const r = compute(state), c = r.character;
    warm = [`elements/${r.element.id}`, `aspects/${r.isou.id}`, ...(c.status === 'available' ? [`crystal/${c.id}`] : [])].map((x) => { const i = new Image(); i.src = `/assets/jagan/${x}.webp`; return i; });
  } catch { warm = []; }
}
let finishing = false;
function finish() {
  if (!state) return; // 続けて押された時
  if (finishing || !checkBlank(ORDER)) return;
  finishing = true;
  const answers = {};
  for (const id of ORDER) answers[id] = state.answers[id];
  const last = { v: VERSION, resultId: state.resultId, answers, completedAt: new Date().toISOString() };
  if (!showResult(last, { mode: 'fresh' })) { finishing = false; return; }
  store.set(K.last, last);
  store.del(K.progress);
  track('jagan_complete', window.EdAnalytics ? window.EdAnalytics.durationParams('jagan') : {});
  try { history.replaceState(null, '', '/jagan/#result'); } catch { /* noop */ }
  state = null; // 続けて押されても、完了は1回だけ
  reveal(false);
  finishing = false;
}

// ---- 演出：結果を作り終えてから、最大0.95秒だけ重ねる。押す・Esc・動きを減らす設定・画像の失敗・タブの切り替えで、すぐ結果へ ----
function reveal(replay) {
  const title = () => { const h = $('jrTitle'); if (h) { window.scrollTo({ top: 0, behavior: 'instant' }); h.focus({ preventScroll: true }); } };
  if (document.querySelector('.jv')) return;
  if (!current || !flag('reveal') || calmMotion() || document.hidden) { title(); return; }
  const r = current.result, c = r.character, held = c.status !== 'available';
  const d = document.createElement('div');
  d.className = 'jv'; d.setAttribute('role', 'button'); d.tabIndex = 0; d.setAttribute('aria-label', '演出をとばして結果へ');
  d.style.setProperty('--ec', ELEMENT_COLOR[r.element.id].main); d.style.setProperty('--ic', ISOU_COLOR[r.isou.id]);
  d.innerHTML = `<div class="jv-in" aria-hidden="true"><p class="jr-en">DELUSION　/　${esc(r.dti.code)}</p><div class="jv-orb"><i></i><i></i><i></i>${Array.from({ length: 12 }, (_, k) => `<em style="--r:${k * 30}deg"></em>`).join('')}<span class="jv-el${held ? ' is-only' : ''}">${mark('elements', r.element.id, 144)}</span>${held ? '' : `<span class="jv-fa">${mark('crystal', c.id, 144)}</span>`}</div>
    <div class="jv-name"><b>${esc(r.dti.name)}</b><p>${mark('elements', r.element.id, 30)}<span>${esc(r.element.label)}</span><i>×</i>${mark('aspects', r.isou.id, 30)}<span>${esc(r.isou.label)}</span></p></div></div><p class="jv-skip" aria-hidden="true">スキップ</p>`;
  let done = false, t = 0;
  const end = () => {
    if (done) return; done = true;
    clearTimeout(t); document.removeEventListener('keydown', key, true); document.removeEventListener('visibilitychange', end);
    document.documentElement.classList.remove('jr-noscroll'); d.remove(); title();
  };
  const key = (e) => { if (['Enter', ' ', 'Escape'].includes(e.key)) { e.preventDefault(); end(); } };
  d.addEventListener('click', end);
  d.querySelectorAll('img').forEach((i) => i.addEventListener('error', end));
  document.addEventListener('keydown', key, true); document.addEventListener('visibilitychange', end);
  document.documentElement.classList.add('jr-noscroll');
  document.body.appendChild(d); d.focus({ preventScroll: true });
  t = setTimeout(end, 950);
  if (replay) track('jagan_reveal_replay', {});
}

// ---- 結果 ----
let current = null; // { result, answers, mode }
const summaryOf = (result) => { try { return publicSummary(result); } catch { return null; } };
function showResult(record, { mode, savedAt } = {}) {
  let result;
  if (mode === 'saved') result = record.snapshot;
  else {
    try { result = compute(record); } catch { message('結果を表示できませんでした。もう一度診断してください。'); return false; }
  }
  current = { result, answers: mode === 'saved' ? result.answers : record.answers, mode };
  try { $('resultBody').innerHTML = renderResultPage(result, BUNDLE); }
  catch { current = null; message(mode === 'saved' ? 'この記録は、いまの結果ページでは表示できません。<a href="/mypage#jagan">私の記録へ戻る</a>' : '結果を表示できませんでした。もう一度診断してください。'); return false; }
  const banner = $('savedBanner');
  banner.hidden = mode !== 'saved';
  if (mode === 'saved') banner.textContent = `私の記録に残した結果です（${new Date(savedAt).toLocaleDateString('ja-JP')}）。`;
  bindResult();
  const ok = summaryOf(result) !== null;
  $('imageBtn').disabled = !ok; $('shareBtn').disabled = !ok;
  setStatus(ok ? '' : 'この結果は、画像の保存と共有ができません。');
  show('result');
  setKeep(mode === 'saved' ? 'saved' : 'idle');
  refreshAccount();
  return true;
}
function setStatus(text, isError) { const s = $('actionStatus'); s.textContent = text || ''; s.classList.toggle('is-error', !!isError); }

// ---- 私の記録に残す（本人だけの記録）。上と下の2つのボタンを、いつも同じ状態にする ----
let keep = 'idle', keepWhy = '';
function setKeep(s, why) {
  keep = s; keepWhy = why || '';
  const cfg = publicConfig(), sc = flag('record') && !!(cfg && cfg.starconnectEnabled === true);
  document.querySelectorAll('#resultBody [data-keep]').forEach((box) => {
    if (s === 'saved') {
      const r = current.result;
      box.innerHTML = `<div class="jr-card jr-kept"><h3>私の記録に残しました</h3><p>${esc(r.dti.name)}　${esc(r.dti.code)}</p><button type="button" class="jr-sub" data-see>${flag('record') ? '今回の記録を見る' : '私の記録を見る'}</button>
        <p class="jr-note">この記録を見られるのは、ログインしたあなただけです。${sc ? 'スターコネクトのプロフィールには載りません。' : ''}</p>${sc ? '<a class="jr-link" href="/seien#/me" data-track="jagan_profile_click">プロフィールを編集する ›</a>' : ''}</div>`;
    } else {
      const txt = s === 'saving' ? '残しています…' : s === 'error' ? 'もう一度、私の記録に残す' : s === 'register' ? '登録を終えて、記録に残す' : 'この結果を私の記録に残す';
      box.innerHTML = `<button type="button" class="jr-go" data-save${s === 'saving' ? ' disabled' : ''}>${txt}</button><p class="jr-note${s === 'error' ? ' is-error' : ''}" data-save-note>${esc(keepWhy || (s === 'idle' ? '記録は、ログインしたあなただけが見られます。' : ''))}</p>`;
    }
  });
}
function seeRecord() {
  if (flag('record')) { try { sessionStorage.setItem(REC_KEY, JSON.stringify({ id: current.result.resultId, at: Date.now() })); } catch { /* 記録の一覧が開くだけ */ } }
  location.assign('/mypage#jagan');
}
function toLogin(payload) {
  if (!store.set(K.pending, { ...payload, at: Date.now() })) { setKeep('error', 'この端末に結果を一時的に残せないため、ログインへ進めません。画像の保存はご利用いただけます。'); return; }
  try { localStorage.removeItem('ed_save_return_v1'); } catch { /* ETI の結果へ移らないように消す */ }
  location.assign('/mypage?from=jagan');
}
async function save() {
  if (!current || keep === 'saving' || keep === 'saved') return;
  const mine = current, r = mine.result, payload = { resultId: r.resultId, itemSetVersion: r.versions.itemSet, answers: mine.answers };
  track('jagan_save_click', {});
  setKeep('saving');
  const set = (s, why) => { if (current === mine) setKeep(s, why); };
  const token = await accessToken();
  if (!token) {
    if (!supabaseClient()) { set('error', 'ログインを読み込めませんでした。時間をおいて、もう一度お試しください。'); return; }
    toLogin(payload); return;
  }
  try {
    const res = await fetch('/api/jagan-save', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(payload) });
    const out = await res.json().catch(() => ({}));
    if (res.ok && out.ok) {
      const p = store.get(K.pending); if (p && p.resultId === r.resultId) store.del(K.pending);
      set('saved'); track('jagan_save_success', {});
      return;
    }
    if (res.status === 403 && out.error === 'registration_required') { toLogin(payload); return; }
    set('error', res.status === 503 ? '記録は、いま準備中です。結果はこのまま読めます。' : res.status === 409 ? 'この結果は、別のアカウントの記録に残っています。' : res.status === 401 ? 'ログインの有効期限が切れました。もう一度押すと、ログインへ進みます。' : '記録に残せませんでした。結果は消えていません。');
  } catch { set('error', '通信できませんでした。結果は消えていません。電波の良い場所で、もう一度お試しください。'); }
}

// ---- この結果の記録と購入の状態（本人の行だけ読める）。確かめ終わるまで、購入のボタンは出さない ----
let own = { report: 'checking', complete: 'checking' };
async function refreshAccount() {
  const mine = current, id = mine.result.resultId;
  own = { report: 'checking', complete: 'checking' }; paintOwn();
  let next = { report: 'none', complete: 'none' };
  try {
    const c = supabaseClient();
    if (c && await accessToken()) {
      const [ent, rec] = await Promise.all([
        c.from('jagan_entitlements').select('product_key').eq('result_id', id).eq('status', 'active'),
        mine.mode === 'saved' ? null : c.from('jagan_results').select('result_id').eq('result_id', id).maybeSingle(),
      ]);
      if (current !== mine) return;
      if (rec && !rec.error && rec.data && keep === 'idle') setKeep('saved');
      if (ent.error) next = { report: 'unknown', complete: 'unknown' };
      else { const has = (k) => (ent.data || []).some((x) => x.product_key === k); next = { report: has('jagan_report_v1') ? 'owned' : 'none', complete: has('jagan_complete_v1') ? 'owned' : 'none' }; }
    }
  } catch { next = { report: 'unknown', complete: 'unknown' }; }
  if (current !== mine) return;
  own = next; paintOwn();
}
const READ = { report: '解析レポートを読む', complete: '完全解析を読む' };
function paintOwn() {
  document.querySelectorAll('#resultBody [data-offer]').forEach((b) => {
    const k = b.dataset.offer, s = own[k];
    b.disabled = s === 'checking';
    b.textContent = s === 'checking' ? '購入状況を確かめています' : s === 'unknown' ? '購入状況をもう一度確かめる' : s === 'owned' ? READ[k] : '内容と購入方法を見る';
  });
  document.querySelectorAll('#resultBody [data-lock]').forEach((b) => {
    b.classList.toggle('is-owned', own.report === 'owned');
    b.querySelector('[data-lock-sub]').textContent = own.report === 'owned' ? '購入済み　解析レポートで読む' : '解析レポート 全6章　税込1,000円';
  });
}
const ctaSource = () => (current && current.mode === 'saved' ? 'saved_result' : 'result');
const PID = { report: 'jagan_report_v1', complete: 'jagan_complete_v1' };
function readOwned(k) {
  track(k === 'complete' ? 'jagan_complete_read' : 'jagan_report_read', { source: ctaSource() });
  location.assign(`/jagan/${k === 'complete' ? 'dipper' : 'report'}?r=${encodeURIComponent(current.result.resultId)}`);
}
function rememberPlace(product, chapter) { try { sessionStorage.setItem(PLACE_KEY, JSON.stringify({ id: current.result.resultId, p: product, c: chapter || null, at: Date.now() })); } catch { /* 先頭へ戻るだけ */ } }
function takePlace() {
  try {
    const v = JSON.parse(sessionStorage.getItem(PLACE_KEY) || 'null'); sessionStorage.removeItem(PLACE_KEY);
    return v && v.id === current.result.resultId && Date.now() - v.at < 12 * 3600e3 ? v : null;
  } catch { return null; }
}
// 開いていた章か商品へ戻す。text があれば、そのすぐそばに出す
function backToPlace(text) {
  const v = takePlace(), at = (v && v.c && Object.hasOwn(CHAPTERS, v.c) && $(`jr-ch-${v.c}`)) || $(`jr-prod-${v && v.p === 'complete' ? 'complete' : 'report'}`);
  if (!v && !text) return;
  if (text) {
    let m = at.querySelector('[data-prod-msg]');
    if (!m) { m = document.createElement('p'); m.className = 'jr-msg'; m.setAttribute('role', 'status'); at.appendChild(m); }
    m.textContent = text;
  }
  requestAnimationFrame(() => at.scrollIntoView({ block: text ? 'center' : 'start', behavior: 'instant' }));
}

// 商品の説明（章の鍵・下の商品から）。ここで初めて購入のボタンが出る
function openOffer(k, from, chapter) {
  if (own[k] === 'checking') return;
  if (own[k] === 'unknown') { refreshAccount(); return; }
  if (own[k] === 'owned') { readOwned(k); return; }
  const d = $('jrPanel'); wireLayer(d);
  d.innerHTML = offerHtml(k, current.result, chapter);
  const b = d.querySelector('[data-buy]'), open = salesOpen();
  if (!open) { b.disabled = true; b.textContent = '購入は準備中です'; }
  b.addEventListener('click', () => onBuy(b, k, chapter));
  wireSampleLinks(d, () => current && current.result, 'result');
  d.querySelectorAll('a[href^="/jagan/"]').forEach((a) => a.addEventListener('click', () => rememberPlace(k, chapter)));
  track('jagan_offer_open', { product_id: PID[k], section: chapter || 'compare', source: ctaSource() });
  if (window.EdAnalytics && open) window.EdAnalytics.ctaView([b], { diagnosis_type: 'jagan', product_id: PID[k], state: 'open', source: ctaSource() });
  openLayer(d, from);
  d.querySelector('#jrPanelT').focus({ preventScroll: true });
}
async function onBuy(btn, k, chapter) {
  if (!current || btn.disabled) return;
  const r = current.result, msg = $('jrPanel').querySelector('[data-panel-msg]');
  track(k === 'complete' ? 'jagan_complete_cta' : 'jagan_report_cta', { state: 'open', source: ctaSource() });
  msg.textContent = '';
  btn.disabled = true; btn.textContent = '決済の画面を準備しています…';
  rememberPlace(k, chapter);
  const out = await buy({ resultId: r.resultId, itemSetVersion: r.versions.itemSet, answers: current.answers, source: ctaSource(), product: k });
  if (out.ok) return;
  btn.disabled = false; btn.textContent = '購入手続きへ';
  if (out.error !== 'in_progress') msg.textContent = buyErrorText(out.error);
}

// ---- 画像保存：押した時に、公開要約だけで描く ----
let imaging = false;
async function saveImage() {
  const s = current && summaryOf(current.result);
  if (!s || imaging) return;
  imaging = true; $('imageBtn').disabled = true; setStatus('画像を作っています…');
  track('jagan_image_save', {});
  try {
    const url = await cardDataUrl(s, { marks: flag('marks') });
    setStatus('');
    let d = $('saveImgOverlay');
    if (!d) { d = document.createElement('dialog'); d.id = 'saveImgOverlay'; d.className = 'jr-panel jr-img'; d.setAttribute('aria-label', '結果の画像'); document.body.appendChild(d); }
    wireLayer(d);
    d.innerHTML = `<p>画像を長押しして「写真に保存」を選んでください。<small>パソコンでは、下のボタンから保存できます。</small></p><img src="${url}" width="1080" height="1080" alt="${esc(`${s.dti.name} ${s.dti.code}　${s.element.label}×${s.isou.label}`)}"><a class="jr-sub" href="${url}" download="jagan-${esc(s.dti.code)}.png">画像をダウンロード</a><button type="button" class="jr-plain" data-close>閉じる</button>`;
    openLayer(d, $('imageBtn'));
  } catch { setStatus('画像を作れませんでした。もう一度お試しください。', true); }
  finally { imaging = false; $('imageBtn').disabled = false; }
}

// ---- X共有：投稿画面を開くだけ。リンクは公開要約の形（/j/…）だけで、回答を載せた形は作らない ----
function share() {
  if (!current) return;
  track('jagan_share_click', {});
  let text;
  try { text = makeShareText(current.result, shareUrl(location.origin, publicSummary(current.result)), `${location.origin}/`); }
  catch { setStatus('共有リンクを作れませんでした。もう一度お試しいただくか、画像を保存してお使いください。', true); return; }
  setStatus('');
  track('jagan_share_open_x', {});
  if (window.EdShare) { window.EdShare.open(text); return; }
  if (!window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}`, '_blank', 'noopener')) setStatus('Xを開けない時は、画像を保存してお使いください。');
}

// ---- 保存した結果の再表示（/jagan/?saved=<結果ID>。本人の行だけ RLS で読める） ----
async function openSaved(resultId) {
  const c = supabaseClient();
  if (!c) { message('ログインを読み込めませんでした。時間をおいて、もう一度お試しください。'); return; }
  if (!(await accessToken())) { message('残した結果を見るには、<a href="/mypage#jagan">私の記録でログイン</a>してください。'); return; }
  try {
    const { data, error } = await c.from('jagan_results').select('result_id,snapshot,created_at').eq('result_id', resultId).maybeSingle();
    if (error || !data) { message('残した結果が見つかりませんでした（削除された、または別のアカウントの結果です）。'); return; }
    // 保存時の判定のまま表示する。旧版の記録は今回の判定へ読み替えない（再判定しない）
    if (!data.snapshot || data.snapshot.schemaVersion !== RESULT_SCHEMA_VERSION) {
      message('この記録は、以前の判定方法で残されたものです。いまの邪眼診断とは決め方が違うため、ここでは表示しません。新しく診断すると、いまの形の結果として残せます。');
      return;
    }
    if (showResult({ snapshot: data.snapshot }, { mode: 'saved', savedAt: data.created_at })) backToPlace();
  } catch { message('読み込めませんでした。時間をおいて、もう一度お試しください。'); }
}

// 結果ページの操作（結果を描くたびに結び直す）
function bindResult() {
  const root = $('resultBody'), on = (id, f) => $(id).addEventListener('click', f);
  on('imageBtn', saveImage); on('shareBtn', share);
  on('replayBtn', () => reveal(true)); on('retryBtn', (e) => startNew(e.currentTarget));
  if (!flag('reveal')) $('replayBtn').hidden = true;
  wireSampleLinks(root, () => current && current.result, 'result');
  root.querySelectorAll('.jr-prod a.jr-link').forEach((a) => a.addEventListener('click', () => rememberPlace(a.closest('#jr-prod-complete') ? 'complete' : 'report')));
  root.querySelectorAll('details.jr-more').forEach((d) => d.addEventListener('toggle', () => { const ch = d.closest('.jr-ch'); if (d.open) track('jagan_detail_open', { section: ch ? ch.id.slice(6) : 'hero' }); }));
  // 納得度：いま診断を終えた結果だけ（残した結果では出さない）
  if (current.mode === 'fresh' && window.EdAnalytics) window.EdAnalytics.mountFeedback($('jrFit'), 'jagan');
}

// ---- 起動 ----
const lastRecord = () => { const l = store.get(K.last); return l && l.v === VERSION && UUID_RE.test(l.resultId || '') ? l : null; };
function paintTop() {
  const p = loadProgress(), n = p ? answeredCount(p.answers) : 0;
  $('startBtn').hidden = n > 0; $('resumeBtn').hidden = !n; $('restartBtn').hidden = !n;
  if (n) $('resumeBtn').innerHTML = `続きから答える<small>${n} / ${ORDER.length}</small>`;
  $('lastResultBtn').hidden = !lastRecord();
}
function openLast() { const l = lastRecord(); if (!l || !showResult(l, { mode: 'fresh' })) return false; try { history.replaceState(null, '', '/jagan/#result'); } catch { /* noop */ } return true; }
// 画像が届かない時は、壊れた印を出さない（すぐ隣に必ず名称がある）
document.addEventListener('error', (e) => { const i = e.target; if (i && i.classList && i.classList.contains('jr-mk')) i.style.visibility = 'hidden'; }, true);
document.querySelectorAll('img.jr-mk').forEach((i) => { if (i.complete && !i.naturalWidth) i.style.visibility = 'hidden'; }); // この処理より先に失敗していた分
// 入口の「結果の見本」：解析レポートの見本と同じ架空の回答から作る
function openSample(from) {
  let d = $('jrSample');
  if (!d) {
    d = document.createElement('dialog'); d.id = 'jrSample'; d.className = 'jr jr-sample'; d.setAttribute('aria-labelledby', 'jrSampleT');
    d.innerHTML = renderSample(sampleResult(), BUNDLE); document.body.appendChild(d); wireLayer(d);
  }
  d.querySelectorAll('details[open]').forEach((x) => { x.open = false; });
  openLayer(d, from); d.querySelector('#jrSampleT').focus({ preventScroll: true });
  track('result_sample_open', {});
}
function wire() {
  $('entrySample').addEventListener('click', (e) => openSample(e.currentTarget));
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-start],[data-track],[data-save],[data-see],[data-lock],[data-offer]'); if (!t) return;
    if (t.dataset.track) track(t.dataset.track, {});
    if (t.hasAttribute('data-start')) startNew(t);
    else if (t.hasAttribute('data-save')) save();
    else if (t.hasAttribute('data-see')) seeRecord();
    else if (t.hasAttribute('data-lock')) openOffer('report', t, t.dataset.lock);
    else if (t.hasAttribute('data-offer')) openOffer(t.dataset.offer, t);
  });
  wireLayer($('restartDialog'));
  $('resumeBtn').addEventListener('click', () => { const p = loadProgress(); if (p) startQuiz(p); });
  $('restartBtn').addEventListener('click', (e) => startNew(e.currentTarget));
  $('lastResultBtn').addEventListener('click', openLast);
  const q = $('quizRoot');
  q.addEventListener('change', (e) => { const card = e.target.closest('.qz-card'); if (card) choose(card.dataset.qid, Number(e.target.value)); });
  q.addEventListener('click', (e) => {
    const id = (e.target.closest('button') || {}).id;
    if (id === 'qPrev') gotoPage(state.page - PAGE);
    else if (id === 'qNext') { if (checkBlank(pageIds())) gotoPage(state.page + PAGE); }
    else if (id === 'qResult') finish();
    else if (id === 'qPause') { saveProgress(); paintTop(); show('top'); }
  });
  // 1〜5 の数字キー：いま焦点のある問いにだけ答える
  q.addEventListener('keydown', (e) => { const card = e.target.closest('.qz-card'); if (card && /^[1-5]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { choose(card.dataset.qid, Number(e.key)); card.querySelector(`input[value="${e.key}"]`).focus({ preventScroll: true }); } });
  // 決済の画面から「戻る」で戻った時：購入の状態を確かめ直す
  addEventListener('pageshow', (e) => { if (e.persisted && current && !$('view-result').hidden) { if (layer) closeLayer(); refreshAccount(); } });
}

function boot() {
  wire();
  document.querySelectorAll('[data-operator]').forEach((b) => b.addEventListener('click', () => $('operatorDialog').showModal()));
  document.querySelectorAll('[data-operator-close]').forEach((b) => b.addEventListener('click', () => $('operatorDialog').close()));
  const params = new URLSearchParams(location.search), saved = params.get('saved');
  if (saved && UUID_RE.test(saved)) { openSaved(saved); return; }
  // 以前の共有リンク（回答を含む形）：ここでは読まず、結果の要約だけのページへ移す。読めない時に、この端末の結果は出さない
  if (params.has('s')) {
    const k = params.get('s');
    if (/^[0-9A-Za-z]{20}[3-9]$/.test(k)) { location.replace(`/j/${k}`); return; }
    message('この共有リンクは表示できません。<a href="/jagan/">自分も診断する</a>');
    return;
  }
  // 決済の画面で中止して戻った
  if (params.get('checkout') === 'canceled' && openLast()) { backToPlace('お支払いは完了していません。結果はそのまま読めます。'); return; }
  if (location.hash === '#result' && openLast()) { backToPlace(); return; }
  paintTop();
  show('top', { keep: true });
}
boot();

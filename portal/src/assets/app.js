// 元素診断（ElementDiagnosis）総合ポータル（暫定試作）— 画面の動き：モバイルメニュー・35タイプの絞り込み・書庫の検索/絞り込み/ページ送り
// 外部への通信は行わない。計測は、統合後に運営者が切り替えた時だけ（js/ga.js があるページで、2つのイベントだけ）。
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  // ---- モバイルメニュー（ボタンで開閉・Esc で閉じる・開いている間は中にフォーカスを留める） ----
  const btn = $('[data-menu-open]');
  const menu = $('#mnav');
  if (btn && menu) {
    const close = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); document.body.style.overflow = ''; btn.focus(); };
    btn.addEventListener('click', () => {
      menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); document.body.style.overflow = 'hidden';
      const first = $('[data-menu-close]', menu); if (first) first.focus();
    });
    $$('[data-menu-close]', menu).forEach((b) => b.addEventListener('click', close));
    menu.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      const f = $$('a[href], button:not([disabled])', menu);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
  }

  // ---- 35タイプの元素での絞り込み ----
  $$('[data-type-filter]').forEach((bar) => {
    const grid = document.getElementById(bar.getAttribute('data-type-filter'));
    const status = bar.parentElement.querySelector('[data-type-status]');
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-el]'); if (!b) return;
      const el = b.getAttribute('data-el');
      $$('button[data-el]', bar).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      let n = 0;
      $$('[data-type-el]', grid).forEach((c) => { const on = el === 'all' || c.getAttribute('data-type-el') === el; c.hidden = !on; if (on) n++; });
      if (status) status.textContent = `${n}タイプを表示しています`;
    });
    // TOP の元素の輪から来た時（/diagnosis/?el=py#types）は、その元素で絞った状態で開く
    const el0 = new URLSearchParams(location.search).get('el');
    const b0 = el0 && bar.querySelector(`button[data-el="${CSS.escape(el0)}"]`);
    if (b0) b0.click();
  });

  // ---- 書庫：検索・カテゴリー・ページ送り（URL の ?q=&cat=&page= と同期） ----
  const root = $('[data-archive]');
  if (root && $('[data-archive-list]', root)) {
    const data = JSON.parse($('#archive-data').textContent);
    const PER = data.per || 12;
    const featured = $('[data-featured]', root);
    const listTitle = $('[data-list-title]', root);
    const list = $('[data-archive-list]', root);
    const count = $('[data-archive-count]', root);
    const pager = $('[data-archive-pager]', root);
    const input = $('#archive-q', root);
    const form = $('[data-archive-search]', root);
    const catLabel = Object.fromEntries(data.categories.map((c) => [c.key, c.ja]));
    const read = () => { const p = new URLSearchParams(location.search); return { q: (p.get('q') || '').trim(), cat: p.get('cat') || '', page: Math.max(1, parseInt(p.get('page') || '1', 10) || 1) }; };
    const write = (s, push) => {
      const p = new URLSearchParams();
      if (s.q) p.set('q', s.q); if (s.cat) p.set('cat', s.cat); if (s.page > 1) p.set('page', String(s.page));
      const url = location.pathname + (p.toString() ? '?' + p : '');
      history[push ? 'pushState' : 'replaceState'](null, '', url);
    };
    const norm = (t) => String(t).toLowerCase().normalize('NFKC');
    const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    function render(s) {
      input.value = s.q;
      $$('[data-cat]', root).forEach((b) => b.setAttribute('aria-pressed', String((b.getAttribute('data-cat') || '') === s.cat)));
      const q = norm(s.q);
      const hits = data.articles.filter((a) => (!s.cat || a.category === s.cat) && (!q || norm([a.title, a.description, a.tags.join(' '), catLabel[a.category]].join(' ')).includes(q)));
      const pages = Math.max(1, Math.ceil(hits.length / PER));
      const page = Math.min(s.page, pages);
      const shown = hits.slice((page - 1) * PER, page * PER);
      list.innerHTML = shown.length ? shown.map((a) => `<li class="a-item"><a class="a-link" href="${a.url}">
          <span class="a-meta"><span class="a-cat">${esc(a.category)}</span><time datetime="${a.updatedAt}">${a.updatedAt.replace(/-/g, '.')}</time>${a.status === 'sample' ? '<span class="badge badge-sample">SAMPLE</span>' : ''}</span>
          <span><span class="a-title" role="heading" aria-level="3">${esc(a.title)}</span><span class="a-desc" style="display:block">${esc(a.description)}</span></span><span class="a-go" aria-hidden="true"></span></a></li>`).join('')
        : `<li class="empty">該当する記事はありません。言葉を変えるか、カテゴリーを「すべて」に戻してください。</li>`;
      count.textContent = `${hits.length}件${s.cat ? `（${catLabel[s.cat]}）` : ''}${s.q ? `「${s.q}」` : ''}${hits.length ? `｜${page} / ${pages}ページ` : ''}`;
      // ページ送り：前へ・1・…・前後2ページ・…・最後・次へ（500件・42ページでも9個前後に収まる）
      const nums = [...new Set([1, pages, ...[-2, -1, 0, 1, 2].map((d) => page + d)])].filter((n) => n >= 1 && n <= pages).sort((x, y) => x - y);
      const btn = (n) => `<button type="button" class="chip" data-page="${n}" aria-label="${n}ページ目"${n === page ? ' aria-current="true"' : ''}>${n}</button>`;
      let html = page > 1 ? `<button type="button" class="chip pg-step" data-page="${page - 1}">前へ</button>` : '';
      nums.forEach((n, i) => { if (i && n - nums[i - 1] > 1) html += '<span class="pg-gap" aria-hidden="true">…</span>'; html += btn(n); });
      if (page < pages) html += `<button type="button" class="chip pg-step" data-page="${page + 1}">次へ</button>`;
      pager.innerHTML = pages > 1 ? html : '';
      // 絞り込み・検索中は「注目の記事」を隠し、一覧の見出しを結果に変える
      const filtering = !!(s.q || s.cat);
      if (featured) featured.hidden = filtering || page > 1;
      if (listTitle) listTitle.textContent = filtering ? '検索・絞り込みの結果' : page > 1 ? `新着の記事（${page}ページ目）` : '新着の記事';
    }
    let state = read();
    render(state);
    form.addEventListener('submit', (e) => { e.preventDefault(); state = { ...state, q: input.value.trim(), page: 1 }; write(state, true); render(state); });
    input.addEventListener('input', () => { state = { ...state, q: input.value.trim(), page: 1 }; write(state, false); render(state); });
    root.addEventListener('click', (e) => {
      const c = e.target.closest('[data-cat]');
      if (c) { state = { ...state, cat: c.getAttribute('data-cat') || '', page: 1 }; write(state, true); render(state); return; }
      const p = e.target.closest('[data-page]');
      if (p) { state = { ...state, page: Number(p.getAttribute('data-page')) }; write(state, true); render(state); $('.list-head', root).scrollIntoView({ block: 'start' }); const f = $('a', list); if (f) f.focus({ preventScroll: true }); }
    });
    addEventListener('popstate', () => { state = read(); render(state); });
  }

  // ---- v2：見た目の動き（すべて prefers-reduced-motion を尊重。動かなくても内容は読める） ----
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // ヘッダー：スクロールしたら背景をすりガラスに
  const hdr = $('.site-header');
  if (hdr) { const onS = () => hdr.classList.toggle('is-scrolled', scrollY > 8); onS(); addEventListener('scroll', onS, { passive: true }); }
  // 出現：画面に入ったら .is-in。隠すのは html に .reveal-on が付いた後だけ（JS が途中で止まっても本文は見える）
  //  ・ページ内リンクや素早いスクロールで通り過ぎた要素、キーボードのフォーカスが入った要素も、すぐに表示する
  //  ・印刷の前・動きを減らす設定・IntersectionObserver がない環境では、最初からすべて表示
  const rev = $$('.reveal');
  if (rev.length) {
    const show = (r) => r.classList.add('is-in');
    if (reduce || !('IntersectionObserver' in window)) rev.forEach(show);
    else {
      const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { show(e.target); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
      let raf = 0;
      const catchUp = () => { raf = 0; const lim = innerHeight; rev.forEach((r) => { if (!r.classList.contains('is-in') && r.getBoundingClientRect().top < lim) { show(r); io.unobserve(r); } }); };
      const soon = () => { if (!raf) raf = requestAnimationFrame(catchUp); };
      catchUp(); // 最初から画面内・画面より上（#付きの URL で途中から開いた時）は、隠さずに表示
      document.documentElement.classList.add('reveal-on');
      rev.forEach((r) => { if (!r.classList.contains('is-in')) io.observe(r); });
      addEventListener('scroll', soon, { passive: true });
      addEventListener('resize', soon);
      addEventListener('hashchange', () => setTimeout(catchUp, 0));
      addEventListener('load', catchUp);
      document.addEventListener('focusin', (e) => { const r = e.target.closest && e.target.closest('.reveal'); if (r) show(r); });
      addEventListener('beforeprint', () => rev.forEach(show));
    }
  }
  // 記事：読了の進み具合
  const prog = $('[data-progress]'); const prose = $('.prose');
  if (prog && prose) {
    const upd = () => { const r = prose.getBoundingClientRect(); const total = r.height - innerHeight * 0.6; const p = Math.min(1, Math.max(0, -r.top / (total > 0 ? total : 1))); prog.style.setProperty('--p', p.toFixed(4)); };
    upd(); addEventListener('scroll', upd, { passive: true }); addEventListener('resize', upd);
  }
  // 記事：リンクをコピー → 「コピーしました」
  $$('[data-copy-link]').forEach((b) => {
    const label = $('[data-copy-label]', b); let t;
    b.addEventListener('click', async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(location.href); ok = true; } catch (e) {
        try { const ta = document.createElement('textarea'); ta.value = location.href; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); document.body.removeChild(ta); } catch (e2) { ok = false; }
      }
      b.classList.add('is-done'); label.textContent = ok ? 'コピーしました' : 'コピーできませんでした';
      clearTimeout(t); t = setTimeout(() => { b.classList.remove('is-done'); label.textContent = 'リンクをコピー'; }, 2000);
    });
  });
  // 記事：目次の現在地
  const tocLinks = $$('.toc a[href^="#"]');
  if (tocLinks.length && 'IntersectionObserver' in window) {
    const map = new Map(tocLinks.map((a) => [decodeURIComponent(a.getAttribute('href').slice(1)), a]));
    const heads = [...map.keys()].map((id) => document.getElementById(id)).filter(Boolean);
    const tio = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { tocLinks.forEach((a) => { a.classList.remove('is-active'); a.removeAttribute('aria-current'); }); const a = map.get(e.target.id); if (a) { a.classList.add('is-active'); a.setAttribute('aria-current', 'location'); } } }), { rootMargin: '0px 0px -70% 0px' });
    heads.forEach((h) => tio.observe(h));
  }

  // ---- お問い合わせ：入力チェック → 確認 → 完了（試作：送信・保存はしない） ----
  const cf = $('[data-contact]');
  if (cf) {
    const confirmBox = $('[data-confirm]'); const doneBox = $('[data-done]'); const list = $('[data-confirm-list]');
    const summary = $('.err-summary', cf); const steps = $$('.steps li');
    const setStep = (n) => steps.forEach((li) => { const cur = li.getAttribute('data-step') === String(n); li.classList.toggle('is-cur', cur); if (cur) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
    cf.setAttribute('novalidate', '');
    // URL の ?type= で項目を選んでおく（サービスのページから来た時）
    const pre = new URLSearchParams(location.search).get('type');
    if (pre) { const r = cf.querySelector(`input[name="type"][value="${CSS.escape(pre)}"]`); if (r) r.checked = true; }
    const msg = $('#cf-msg'); const cnt = $('[data-count]', cf);
    const upd = () => { cnt.textContent = String(msg.value.length); }; msg.addEventListener('input', upd); upd();
    const LABEL = { 'cf-name': 'お名前', 'cf-org': '団体名', 'cf-email': 'メールアドレス', 'cf-tel': '電話番号', 'cf-type': '問い合わせ項目', 'cf-msg': 'お問い合わせ内容' };
    const val = () => ({ name: $('#cf-name').value.trim(), org: $('#cf-org').value.trim(), email: $('#cf-email').value.trim(), tel: $('#cf-tel').value.trim(), type: (cf.querySelector('input[name="type"]:checked') || {}).value || '', message: msg.value.trim() });
    function check(v) {
      const e = {};
      if (!v.name) e['cf-name'] = 'お名前を入力してください。';
      if (!v.email) e['cf-email'] = 'メールアドレスを入力してください。';
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) e['cf-email'] = 'メールアドレスの形式を確認してください（例：name@example.com）。';
      if (v.tel && !/^[0-9０-９+\-−ー() ]{6,20}$/.test(v.tel)) e['cf-tel'] = '電話番号は数字とハイフンで入力してください。';
      if (!v.type) e['cf-type'] = '問い合わせ項目を1つ選んでください。';
      if (!v.message) e['cf-msg'] = 'お問い合わせ内容を入力してください。';
      return e;
    }
    function show(errs) {
      $$('.field', cf).forEach((f) => {
        const id = f.getAttribute('data-field'); const m = errs[id]; const p = $('#' + id + '-err');
        f.classList.toggle('is-error', !!m); if (p) { p.hidden = !m; p.textContent = m || ''; }
        $$('input, textarea', f).forEach((i) => (m ? i.setAttribute('aria-invalid', 'true') : i.removeAttribute('aria-invalid')));
      });
      const ids = Object.keys(errs);
      if (!ids.length) { summary.hidden = true; summary.innerHTML = ''; return; }
      summary.hidden = false;
      summary.innerHTML = `<p>${ids.length}件の入力を確認してください。</p><ul>${ids.map((id) => `<li><a href="#${id === 'cf-type' ? 'cf-type-err' : id}">${LABEL[id]}</a></li>`).join('')}</ul>`;
      const first = ids[0] === 'cf-type' ? cf.querySelector('input[name="type"]') : $('#' + ids[0]);
      if (first) first.focus();
    }
    // 入力し直したら、その項目のエラーを消す
    cf.addEventListener('input', (ev) => { const f = ev.target.closest('.field'); if (f && f.classList.contains('is-error')) { const id = f.getAttribute('data-field'); const e = check(val()); if (!e[id]) { f.classList.remove('is-error'); const p = $('#' + id + '-err'); if (p) p.hidden = true; $$('input, textarea', f).forEach((i) => i.removeAttribute('aria-invalid')); } } });
    cf.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const v = val(); const errs = check(v); show(errs);
      if (Object.keys(errs).length) return;
      const typeLabel = (cf.querySelector('input[name="type"]:checked').nextElementSibling || {}).textContent || '';
      const rows = [['お名前', v.name], ['団体名', v.org], ['メールアドレス', v.email], ['電話番号', v.tel], ['問い合わせ項目', typeLabel], ['お問い合わせ内容', v.message]];
      list.textContent = '';
      rows.forEach(([k, x]) => { const d = document.createElement('div'); const dt = document.createElement('dt'); const dd = document.createElement('dd'); dt.textContent = k; dd.textContent = x || '（未入力）'; if (!x) dd.className = 'is-empty'; d.append(dt, dd); list.appendChild(d); });
      cf.hidden = true; confirmBox.hidden = false; setStep(2);
      const h = $('#cc-h'); h.focus({ preventScroll: true }); confirmBox.scrollIntoView({ block: 'start' });
    });
    $('[data-back]').addEventListener('click', () => { confirmBox.hidden = true; cf.hidden = false; setStep(1); $('#cf-name').focus(); });
    $('[data-send]').addEventListener('click', () => {
      // 試作：ここで送信しない（本番は自前の API へ POST する想定。報告書 §8）
      confirmBox.hidden = true; doneBox.hidden = false; setStep(3);
      const h = $('#cd-h'); h.focus({ preventScroll: true }); doneBox.scrollIntoView({ block: 'start' });
    });
  }
  // ---- 計測（scripts/portal-release.json の analytics が true の時だけ js/ga.js が読み込まれる。それ以外は何もしない） ----
  //   送るのは2つだけ：診断カードのクリック（portal_diagnosis_click・diagnosis_type＝eti / jagan）と、スターコネクト紹介への移動（portal_starconnect_intro）
  if (typeof window.gtag === 'function' && window.EdAnalytics) {
    document.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a[data-track]');
      if (!a) return;
      const t = a.dataset.track;
      if (t === 'diagnosis_entry') window.gtag('event', 'portal_diagnosis_click', { diagnosis_type: /\/jagan\//.test(a.getAttribute('href') || '') ? 'jagan' : 'eti', source: 'portal' });
      else if (t === 'starconnect_intro') window.gtag('event', 'portal_starconnect_intro', { source: 'portal' });
    });
  }
})();

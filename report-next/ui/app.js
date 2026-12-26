/* 画面の切り替え・位置の復元・しおり・辞書・目次・コピー・印刷 */
(function (R) {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); }, main = $('#main'), barEl = $('#bar'), sheet = $('#sheet'), root = document.documentElement, now = null, pushed = null, seq = 0, inner = '#/';
  // アドレスには読書の位置を書かない（購入のリンク・閲覧トークンの URL をそのまま保つ）。戻る・進むは history の state で行う
  var hash = function () { return inner; };
  function go(h, o) { pushed = o || {}; if (h !== inner) try { history.pushState({ rr: h }, ''); } catch (x) { /* 履歴なしで続ける */ } inner = h; render(); }
  R.go = go;
  // 位置は、画面の先頭に近い見出しか図を目印にして覚える。幅や文字の大きさが変わっても、同じ所へ戻す
  var marksIn = function () { return [].slice.call(main.querySelectorAll('.x6 h1,.x6 h2,.x6 .x-f,.x6 .x-pt')).filter(function (x) { return x.offsetParent; }); };
  var anchor = function () { var L = marksIn(), i = -1; L.forEach(function (x, n) { if (x.getBoundingClientRect().top <= 90) i = n; }); return i < 0 ? null : { i: i, d: Math.round(L[i].getBoundingClientRect().top) }; };
  var saveScroll = function () { if (!now || sheet.open) return; var s = R.get('scroll', {}); s[now.route] = Math.round(scrollY); R.set('scroll', s); if (now.k) R.savePos(now.k, now.sec, Math.round(scrollY), R.short(now.pg, now.cx, now.f), who(), fid(), anchor()); };
  var fid = function () { return now.pg && now.pg.faces[0] !== now.f ? now.f.s : null; };
  var who = function () { var w = now && now.f ? R.sel(now.f, now.cx) : null; return w ? { n: w.n, id: w.id } : null; };
  function marked() { return now && now.k && R.markAt(now.k, now.sec, (who() || {}).id, fid()) >= 0; }
  function syncMark() { var on = marked(), f = $('.x-top .fl', main); if (f) f.toggleAttribute('hidden', !on); [].forEach.call(document.querySelectorAll('[data-act=mark]'), function (b) { b.setAttribute('aria-pressed', !!on); b.textContent = on ? 'しおりを外す' : 'しおりをつける'; }); }
  function toast(t) { var x = $('#toast'); x.textContent = t; x.className = 'on'; clearTimeout(toast.t); toast.t = setTimeout(function () { x.className = ''; }, 2600); }
  var night = false, theme = function () { root.dataset.theme = night || /^#\/print\//.test(hash()) ? 'night' : R.get('theme', 'night'); };
  function demo() { theme(); }
  function paint(v, route, o) {
    root.dataset.sys = v.sys; document.title = v.title + '｜元素診断'; main.innerHTML = v.html; barEl.innerHTML = v.bar || ''; root.classList.toggle('reading', !!v.bar);
    now = { route: route, k: v.k, sec: v.sec, g: v.g, cx: v.cx, pg: v.pg, f: v.f };
    var y = o.keep != null ? o.keep : o.push ? 0 : (R.get('scroll', {})[route] || 0); var put = function () { var L = o.at && marksIn()[o.at.i]; scrollTo(0, L ? L.getBoundingClientRect().top + scrollY - o.at.d : y); }; put(); requestAnimationFrame(put); if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(function () { if (now && now.route === route && Math.abs(scrollY - y) < 4) put(); });
    if (o.push) { var h = $('h1', main); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } } saveScroll();
  }
  function render() {
    var h = hash(), my = ++seq, o = pushed ? Object.assign({ push: true }, pushed) : { push: !now ? false : false }; pushed = null; inner = h; if (sheet.open) sheet.close();
    if (h === '#toc') { return; }
    var a = h.replace(/^#\/?/, '').split('/').map(decodeURIComponent), n = a.shift() || 'home'; demo();
    if (n === 'print') return printView(a, my, h);
    root.classList.remove('printing');
    if (n === 'confirm' || n === 'pick') { if (now && R.PRODUCTS[a[0]]) { var ps0 = R.PRODUCTS[a[0]].sys; R.set('pick:' + ps0, a[0]); if (/^#\/(samples|compare|read\/sample)/.test(now.route)) R.set('from', { sys: ps0, h: now.route }); } }
    if (n !== 'read') { var v = (R.view[n] && n !== 'blocked' && n !== 'nobody' ? R.view[n](a) : null) || R.view.blocked({ no: 'none' }); return paint(v, h, o); }
    var prod = a[0], sf = String(a[1] || '').split('~'), sec = sf[0], rec = a[2] || '', mode = a[3], g = R.gate(prod, sec, rec);
    if (g.no) return paint(R.view.blocked(g), h, o);
    if (!g.sample && !rec) rec = g.r.id;
    if (g.nobody) return paint(R.view.nobody(g), h, o);
    var route = '#/read/' + prod + '/' + sec + (sf[1] ? '~' + sf[1] : '') + (rec ? '/' + rec : ''), fail = function () { paint({ sys: g.p.sys, title: '読み込めませんでした', html: R.headBar('#/shelf', '私のレポート', R.SYS[g.p.sys]) + '<div class="body top"><h1>本文を読み込めませんでした</h1><p>購入した本や、しおりは残っています。</p><p class="act"><button type="button" class="btn" data-act="retry">もう一度読み込む</button></p></div>' }, route, o); };
    R.load(prod).then(function (book) {
      if (my !== seq) return; var was = now && now.route !== route ? now : null, T = R.D.toc[g.base], pg = book.pages.filter(function (x) { return x.id === sec; })[0], f = pg.faces.filter(function (x) { return x.s === sf[1]; })[0] || pg.faces[0], cx = R.cx(g, prod, rec, book), c = g.p.kind === 'complete';
      // 見本では許可した項目だけ、本人の本では表紙から最後まで。面の順番は、目次と同じ一か所の定義から作る
      var L = []; T.forEach(function (t) { if (cx.can(t.id)) t.faces.forEach(function (q, i) { L.push({ id: t.id, s: q.s, t: q.t, i: i, n: t.faces.length, p: t }); }); }); var j = L.findIndex(function (x) { return x.id === sec && x.s === f.s; }), pv = L[j - 1], nx = L[j + 1], cv = f.cover;
      var back = R.LIVE.back, at = cv ? '表紙' : R.no(g.p, pg) + (pg.faces.length > 1 ? ' ' + (pg.faces.indexOf(f) + 1) + '/' + pg.faces.length : '');
      var saved = mode === 'keep' ? R.pos(g.k) : mode && mode.indexOf('mark') === 0 ? R.marks()[R.markAt(g.k, sec, mode.slice(5) || null, fid0(pg, f))] : null; if (saved && o.push) { o.keep = saved.y || 0; o.at = saved.a; }
      if (saved && saved.u) R.setWho(R.pplKey(cx), saved.u.id); // 選択 → 描画 → 位置の順に戻す
      var html = '<div class="hd x-top"><a class="bk" href="' + back + '"' + (!nx && !cv ? ' data-dup="1"' : '') + '><i aria-hidden="true">‹</i>' + R.LIVE.backLabel + '</a><span class="x-dg">' + R.SYS[g.p.sys] + '</span><button type="button" data-act="data" aria-haspopup="dialog">データ</button><button type="button" data-act="more" aria-haspopup="dialog"><svg class="fl" viewBox="0 0 12 16" role="img" aria-label="しおりあり" hidden><path d="M2 1h8v14l-4-3.4L2 15z"/></svg>その他</button></div>' + (g.sample ? '<p class="smp">見本　架空の「' + (g.p.sys === 'eti' ? '同調者 HYSW-F' : '縋望者 HYDP') + '」の結果</p>' : '') + '<article>' + R.face(pg, f, cx, g) + '</article>' + (g.sample && !nx ? '<div class="body endb">' + R.buyBox(g.base) + '</div>' : '');
      var bar = (pv && !cv ? '<a class="pv" href="' + cx.href(pv.id, pv.s) + '" aria-label="前へ、' + R.esc(pv.t) + '"><i aria-hidden="true">‹</i>前へ</a>' : '<span class="pv"></span>') + '<button type="button" data-act="toc" aria-haspopup="dialog"><b>目次</b><small>' + at + '</small></button>' + (nx ? '<a class="nx' + (cv ? ' go' : '') + '" href="' + cx.href(nx.id, nx.s) + '" aria-label="' + (cv ? '読み始める' : '次へ') + '、' + R.esc(nx.t) + '">' + (cv ? '読み始める' : '次へ') + '<i aria-hidden="true">›</i></a>' : '<a class="nx" href="' + back + '">' + R.LIVE.backLabel + '<i aria-hidden="true">›</i></a>');
      paint({ sys: g.p.sys, title: (cv ? '表紙' : f.t) + '｜' + g.p.name, html: html, bar: bar, k: g.k, sec: sec, g: g, cx: cx, pg: pg, f: f }, route, o); syncMark(); R.LIVE.end(!nx); if (mode && mode.indexOf('ax-') === 0) openAx(mode.slice(3), was);
    }, function () { if (my === seq) fail(); });
  }
  var fid0 = function (pg, f) { return pg.faces[0] === f ? null : f.s; };
  function printView(a, my, h) { var prod = a[0], rec = a[1], g = R.gate(prod, (R.D.toc[prod] || [{}])[0].id, rec); if (g.no || g.sample) return paint(R.view.blocked(g.no ? g : { no: 'none' }), h, { push: true }); if (g.nobody) return paint(R.view.nobody(g), h, { push: true });
    R.load(prod).then(function (book) { if (my !== seq) return; root.classList.add('printing'); var cx = R.cx(g, prod, rec, book, true);
      paint({ sys: g.p.sys, title: g.r.name + '　' + g.p.name, html: '<div class="pbar"><a class="tl1" href="' + R.LIVE.start + '">‹ 読む画面へ戻る</a><p>全' + g.p.count + g.p.unit + 'を並べた、印刷用の表示です。黒い背景のまま出ます。開いた画面で「PDFに保存」を選べます。</p><button type="button" class="btn" data-act="print">印刷画面を開く</button></div>' + book.pages.map(function (p) { return '<article class="pp' + (p.faces[0].cover ? ' cvp' : '') + '">' + R.page(p, cx, Object.assign({}, g, { t: p })) + '</article>'; }).join('') }, h, { push: true });
      main.querySelectorAll('img').forEach(function (i) { i.loading = 'eager'; }); }); }
  function openSheet(html, from) { sheet.innerHTML = '<div class="sh"><button type="button" class="x" data-act="close">閉じる</button>' + html + '</div>'; sheet._y = scrollY; sheet._from = from; if (sheet.showModal) sheet.showModal(); else sheet.setAttribute('open', ''); sheet.scrollTop = 0; var c = $('[aria-current]', sheet); if (c) c.scrollIntoView({ block: 'center' }); }
  sheet.addEventListener('close', function () { if (sheet._link) { sheet._link = 0; return; } scrollTo(0, sheet._y || 0); if (sheet._from && sheet._from.isConnected) sheet._from.focus({ preventScroll: true }); });
  // 目次：閉じている間は、リンクそのものを画面に置かない
  function toc(from) { var g = now.g, cx = now.cx, gr = '', h = '<h2 id="sheet-h">目次</h2>' + (g.sample && g.p.kind === 'complete' ? '<p>見本で読める項目だけ、開けます。</p>' : '') + '<ol class="tsh">'; R.D.toc[g.base].forEach(function (t) { if (t.group && t.group !== gr) { gr = t.group; h += '<li class="gr">' + R.esc(gr) + '</li>'; } var here = t.id === now.sec, x = '<i>' + (t.faces[0].t === '表紙' ? '—' : R.no(g.p, t)) + '</i><span>' + R.esc(t.label) + '<small>' + R.esc(t.sub) + '</small></span>'; h += '<li class="to-' + t.tone + '">' + (cx.can(t.id) ? '<a href="' + cx.href(t.id) + '"' + (here ? ' aria-current="page"' : '') + '>' + x + (here ? '<em>いまここ</em>' : '') + '</a>' : '<span class="off">' + x + '</span>') + '</li>'; }); openSheet(h + '</ol>', from); }
  function data(from) { openSheet('<h2 id="sheet-h">データ</h2><div class="x6 x-data">' + R.dataHtml(now.cx, now.g, now.pg) + '</div>', from); sheet.scrollTop = 0; }
  function more(from) { var g = now.g, p = '#/print/' + g.base + '/' + (g.r ? g.r.id : ''); openSheet('<h2 id="sheet-h">その他</h2><div class="x-more">' + (g.sample ? '' : '<button type="button" data-act="mark"></button><a href="' + p + '">印刷用の表示を開く</a>') + '<button type="button" data-act="howto">読み方</button></div><h3>配色</h3><div class="x-more th">' + [['night', '夜'], ['silver', '白銀']].map(function (t) { return '<button type="button" data-act="theme" data-t="' + t[0] + '" aria-pressed="' + (R.get('theme', 'night') === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>', from); syncMark(); }
  // 読書メニュー：色・点・用語。画面の説明だけを置き、本文は入れない
  var HOW = { 'eti-standard': [['per', '気質', '元素に関わる見出し'], ['sty', '行動', '武器種に関わる見出し'], ['val', '価値観', '国家に関わる見出し'], ['near', '人物', '近い人物の章']], 'dti-standard': [['inn', '不安と距離', '第2章'], ['beh', '行動のくせ', '第3章'], ['rel', '他者との向き合い', '第4章'], ['near', '人物', '近いファトゥスの章']], 'eti-complete': [['per', '気質', '元素の頁は、その元素の色'], ['sty', '行動', '武器種の頁'], ['val', '価値観', '国家の頁'], ['near', 'MIRROR', '今の点が近い人'], ['hid', 'HIDDEN SHAPE', '目立つ特徴が近い人'], ['goal', 'MENTOR・実践', '目標に近い人と、試すこと']], 'dti-complete': [['anx', '不安と対人警戒', '依存・不安・猜疑・撤退'], ['act', '衝動と刺激', '衝動・危険志向'], ['fix', '固執と基準', '完璧・固執'], ['man', '他者への働きかけ', '操作・敵意・顕示・冷淡']] };
  function howto(from) { var b = now.g.base, eti = now.g.p.sys === 'eti'; openSheet('<h2 id="sheet-h">このレポートの読み方</h2><h3>点の区分</h3><p><mark class="bn b-hi">はっきり</mark>　60点以上<br><mark class="bn b-mid">中間</mark>　41〜59点<br><mark class="bn b-lo">控えめ</mark>　40点以下</p><p>点は0〜100です。人の中での順位や、能力の高さではありません。</p><h3>点と、%</h3><p>「点」は、回答から出した一つの軸の値です。「%」は、人物と比べたときの近さです。同じ数字でも、比べられません。</p><h3>表示は同点</h3><p>点は四捨五入して見せています。並び順は、丸める前の値で決めています。</p><h3>色の分け方</h3><ul class="hw">' + HOW[b].map(function (x) { return '<li class="to-' + x[0] + '"><b>' + x[1] + '</b><small>' + x[2] + '</small></li>'; }).join('') + '</ul><p>色は、分類を見つけるための目印です。良し悪しは表していません。</p><h3>図の見方</h3><p>特性の名前を押すと、その言葉の意味を開けます。棒は0から100の長さ、線の上の丸は0から100の位置です。帯は中間の範囲、中央の線は50点です。</p><h3>記号</h3><p class="x-lg">' + R.sym('near') + '近い　' + R.sym('mid') + 'やや近い　' + R.sym('far') + '離れる　' + R.sym('none') + '未比較</p>' + (eti ? '' : '<p>独自の50問で作った読み物で、医療診断ではありません。</p>'), from); }
  function dict(k, from) { var x = R.D.axes[k], cx = now.cx || { book: {} }; openSheet('<h2 id="sheet-h">' + R.img(x.img, 'ai') + R.esc(x.n) + (x.f ? '<small>' + x.f + '</small>' : '') + '</h2>' + R.dictBody(k, cx), from); }
  function copy(b) { var box = b.closest('.copy'), st = $('.cs', box), t = b.dataset.copy, bad = function () { st.textContent = 'コピーできませんでした。上の文章を選んでコピーしてください。'; var r = document.createRange(); r.selectNodeContents($('[data-copytext]', box)); var s = getSelection(); s.removeAllRanges(); s.addRange(r); };
    try { navigator.clipboard.writeText(t).then(function () { st.textContent = 'コピーしました。'; }, bad); } catch (x) { bad(); } }
  function holdings() { R.set('scen', R.get('was', 'diagnosed')); }
  var ACT = {
    demo: function () { R.set('demo', !R.get('demo', innerWidth >= 1000)); demo(); $('#demo button').focus(); }, reset: function () { R.clear(); R.seed('diagnosed'); go('#/'); }, scen: function (b) { R.seed(b.dataset.scen); go('#/samples/' + root.dataset.sys); },
    all: function () { R.seed('owned', Object.keys(R.PRODUCTS)); go('#/shelf'); },
    recheck: function (b) { b.disabled = true; b.textContent = '確認しています'; setTimeout(function () { holdings(); toast('購入の状態を確認しました'); R.replay(); }, 500); },
    retry: function () { if (R.scen() === 'error') holdings(); R.set('fail', false); toast('読み込みました'); R.replay(); },
    rec: function (b) { var p = R.PRODUCTS[b.dataset.prod]; R.set('rec:' + p.sys, b.dataset.rec); go(R.owns(b.dataset.rec, b.dataset.prod) ? '#/shelf' : '#/confirm/' + b.dataset.prod); },
    buy: function (b) { if (b.disabled) return; b.disabled = true; var t = b.textContent; b.textContent = '確認しています'; setTimeout(function () { if (R.scen() === 'payfail' && R.get('fail', true)) { R.set('fail', false); b.disabled = false; b.textContent = 'もう一度試す'; var x = $('#err'); x.className = 'err on'; x.innerHTML = '<p>手続きを完了できませんでした。選んだ記録と商品は、そのまま残っています。</p>'; return; } void t; if (R.scen() === 'payfail') R.set('scen', 'diagnosed'); R.buy(b.dataset.rec, b.dataset.prod); toast('デモの本棚に入れました（請求なし）'); go('#/shelf'); }, 450); },
    toc: function (b) { toc(b); }, data: function (b) { data(b); }, more: function (b) { more(b); }, howto: function () { howto(sheet._from); }, theme: function (b) { R.set('theme', b.dataset.t); demo(); [].forEach.call(b.parentNode.children, function (x) { x.setAttribute('aria-pressed', x === b); }); },
    all5: function (b) { var on = b.getAttribute('aria-pressed') !== 'true'; [].forEach.call(b.parentNode.nextElementSibling.querySelectorAll(':scope>details'), function (d) { d.open = on; }); b.setAttribute('aria-pressed', on); b.textContent = on ? 'すべて閉じる' : 'すべて開く'; }, close: function () { sheet.close(); }, print: function () { print(); },
    mark: function () { var on = R.mark(now.k, now.sec, Math.round(scrollY), R.short(now.pg, now.cx, now.f), who(), fid(), anchor()); syncMark(); toast(on ? 'しおりをつけました（この画面を閉じると消えます）' : 'しおりを外しました'); }
  };
  R.replay = function () { saveScroll(); pushed = null; render(); };
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('a,button'); if (!t) { if (ev.target === sheet) sheet.close(); return; }
    if (t.dataset.act) { ACT[t.dataset.act](t); return; } if (t.dataset.dict) { if (sheet.open) return; return dict(t.dataset.dict, t); } if (t.dataset.copy) return copy(t);
    if (t.dataset.jump) return jump(t.dataset.jump); if (t.dataset.open) return openAx(t.dataset.open);
    if (t.dataset.person) return person(t); if (t.getAttribute('role') === 'tab') return tab(t); var h = t.getAttribute('href');
    if (h === '#toc') { ev.preventDefault(); return toc(t); } if (h === '#main') { ev.preventDefault(); main.focus(); return; }
    if (h && h.indexOf('#/') === 0 && !ev.metaKey && !ev.ctrlKey) { ev.preventDefault(); if (t.dataset.who) pickWho(h, t.dataset.who); if (t.dataset.setrec) R.set('rec:' + R.record(t.dataset.setrec).sys, t.dataset.setrec); saveScroll(); if (sheet.open) { sheet._link = 1; sheet.close(); } go(h, t.matches('.bk,.back') && h !== '#/' ? { keep: R.get('scroll', {})[h] || 0 } : null); }
  });
  // 順位の表から人物の頁へ：その人物を選んだ状態で開く
  function pickWho(h, id) { var r = h.replace(/^#\/read\//, '').split('/'); R.setWho('ppl:' + r[0] + ':' + (r[2] || '') + ':' + r[1].split('~')[0], id); }
  function show(el) { if (!el) return; var m = matchMedia('(prefers-reduced-motion:reduce)').matches; el.tabIndex = el.tabIndex < 0 ? -1 : el.tabIndex; el.scrollIntoView({ block: 'start', behavior: m ? 'auto' : 'smooth' }); el.focus({ preventScroll: true }); }
  function jump(x) { show([].slice.call(main.querySelectorAll('article h2,article [data-name]')).filter(function (e) { return (e.dataset.name || e.textContent) === x; }).map(function (e) { e.tabIndex = -1; return e; })[0]); }
  function openAx(k, was) { var d = $('details[data-ax="' + k + '"]', main); if (!d) return; d.open = true; if (was && was.pg && !$('.back5', d)) { var p = document.createElement('p'); p.className = 'back5'; p.innerHTML = '<a class="tl1 back" href="' + was.route + '">‹ 元の頁へ戻る（' + R.esc(was.pg.label.split('｜')[0]) + '）</a>'; $('div', d).appendChild(p); } show($('summary', d)); }
  function tab(t, f) { var box = t.closest('[data-tabs],[data-ppl]'), L = [].slice.call(box.querySelectorAll(':scope>[role=tablist]>[role=tab]')), P = [].slice.call(box.querySelectorAll(':scope>[role=tabpanel]')), n = L.indexOf(t); L.forEach(function (x, i) { x.setAttribute('aria-selected', i === n); x.tabIndex = i === n ? 0 : -1; P[i].hidden = i !== n; }); if (t.dataset.id && now.cx) { R.setWho(R.pplKey(now.cx), t.dataset.id); syncMark(); } if (f) t.focus(); saveScroll(); }
  // 人物の末尾の操作：同じ面の中だけで動く。「○○を表示」はその人物の先頭へ、「人物一覧」は選択中の名前へ
  function person(t) { var box = t.closest('[data-ppl]'), L = box.querySelectorAll('[role=tab]'), P = box.querySelectorAll(':scope>[role=tabpanel]'), n = t.dataset.person, e; if (n === 'list') e = $('[aria-selected=true]', box); else { tab(L[+n]); e = $('.x-pt', P[+n]); } e.focus({ preventScroll: true }); (n === 'list' ? e.parentNode : P[+n]).scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); saveScroll(); }
  document.addEventListener('keydown', function (ev) { var t = ev.target; if (!t.getAttribute || t.getAttribute('role') !== 'tab') return; var L = [].slice.call(t.parentNode.children), i = L.indexOf(t), n = { ArrowRight: i + 1, ArrowLeft: i - 1,  Home: 0, End: L.length - 1 }[ev.key]; if (n == null) return; ev.preventDefault(); tab(L[(n + L.length) % L.length], 1); });
  document.addEventListener('change', function (ev) { var t = ev.target; if (t.name === 'sc') { if (/^(checking|error|payfail)$/.test(t.value)) { R.set('was', R.owned().length ? 'owned' : 'diagnosed'); R.set('scen', t.value); R.set('fail', t.value !== 'checking'); } else R.seed(t.value); } else if (t.name === 'ow') { var o = R.owned().filter(function (k) { return k !== t.value; }); if (t.checked) o.push(t.value); R.set('own', o); } else if (t.name === 'mn') { R.set('many', t.checked); if (!t.checked) { R.set('rec:eti', null); R.set('rec:dti', null); } } else if (t.name === 'th') { R.set('theme', t.value); } else return; var s = '[name=' + t.name + ']' + (t.type === 'radio' || t.name === 'ow' ? '[value="' + t.value + '"]' : ''); R.replay(); var x = $('#demo ' + s); if (x) x.focus({ preventScroll: true }); });
  // 画像が無いときは、名前で補う
  document.addEventListener('error', function (ev) { var t = ev.target; if (t.tagName !== 'IMG') return; var s = document.createElement('span'); s.className = 'noimg ' + t.className; s.textContent = t.alt || ''; t.replaceWith(s); }, true);
  var tm; addEventListener('scroll', function () { if (sheet.open) return; clearTimeout(tm); tm = setTimeout(saveScroll, 160); }, { passive: true });
  try { history.scrollRestoration = 'manual'; } catch (x) { /* なし */ }
  // 紙や PDF は、白銀で読んでいても夜の配色で出す（背景は styles の @page が余白まで敷く）
  addEventListener('beforeprint', function () { night = true; theme(); }); addEventListener('afterprint', function () { night = false; theme(); });
  addEventListener('popstate', function (ev) { clearTimeout(tm); inner = (ev.state && ev.state.rr) || R.LIVE.start; pushed = null; render(); });
  inner = R.LIVE.start; try { history.replaceState({ rr: inner }, '', location.href); } catch (x) { /* なし */ } render();
})(RRN);

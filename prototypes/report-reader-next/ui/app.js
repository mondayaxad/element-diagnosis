/* 画面の切り替え・位置の復元・しおり・辞書・目次・コピー・印刷 */
(function (R) {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); }, main = $('#main'), barEl = $('#bar'), sheet = $('#sheet'), root = document.documentElement, now = null, pushed = null, seq = 0, inner = '#/';
  var hash = function () { try { return location.hash || inner; } catch (x) { return inner; } };
  function go(h, o) { pushed = o || {}; inner = h; var before = ''; try { before = location.hash; if (before === h) return render(); location.hash = h; } catch (x) { return render(); } setTimeout(function () { if (pushed) render(); }, 60); }
  R.go = go;
  var saveScroll = function () { if (!now) return; var s = R.get('scroll', {}); s[now.route] = Math.round(scrollY); R.set('scroll', s); if (now.k) R.savePos(now.k, now.sec, Math.round(scrollY), R.short(now.pg, now.cx), who()); };
  // いま選んでいる人物。しおり・位置・見出しは、同じ値から決める
  var who = function () { var w = now && now.pg ? R.sel(now.pg, now.cx) : null; return w ? { i: w.i, n: w.n, id: w.id } : null; };
  // 保存した人物IDを、選択に戻す。見つからなければ先頭の人物
  function choose(pg, cx, id) { var i = pg.blocks.findIndex(function (b) { return b.t === 'people'; }); if (i < 0) return; var n = pg.blocks[i].items.findIndex(function (x) { return x.id === id; }), u = R.get('ui', {}); u[cx.route + '#' + i] = Math.max(0, n); R.set('ui', u); }
  function syncMark() { var on = now.k && R.markAt(now.k, now.sec, (who() || {}).id) >= 0; [].forEach.call(document.querySelectorAll('[data-act=mark]'), function (b) { b.setAttribute('aria-pressed', !!on); b.textContent = on ? 'しおりを外す' : 'しおりをつける'; }); }
  function toast(t) { var x = $('#toast'); x.textContent = t; x.className = 'on'; clearTimeout(toast.t); toast.t = setTimeout(function () { x.className = ''; }, 2600); }
  function demo() { var s = R.scen(), B = [['none', '未診断'], ['diagnosed', '診断済み'], ['owned', '購入済み'], ['checking', '権限確認中'], ['error', '取得失敗'], ['payfail', '手続き失敗']], open = R.get('demo', innerWidth >= 1000), own = R.owned();
    $('#demo').innerHTML = '<div class="dm"><p><b>デモ・請求なし</b><span>架空のデータだけで動く試作です</span></p><button type="button" data-act="demo" aria-expanded="' + open + '" aria-controls="dmb">デモの状態</button></div><div id="dmb"' + (open ? '' : ' hidden') + '><fieldset><legend>あなたの状態</legend>' + B.map(function (b) { return '<label><input type="radio" name="sc" value="' + b[0] + '"' + (b[0] === s ? ' checked' : '') + '><span>' + b[1] + '</span></label>'; }).join('') + '</fieldset>' +
      '<fieldset><legend>2026.12.25 の記録で持っている本</legend>' + Object.keys(R.PRODUCTS).map(function (p) { var k = R.key(R.PRODUCTS[p].sys === 'eti' ? 'r1' : 'd1', p); return '<label><input type="checkbox" name="ow" value="' + k + '"' + (own.indexOf(k) >= 0 ? ' checked' : '') + (s === 'none' ? ' disabled' : '') + '><span>' + R.SYS[R.PRODUCTS[p].sys].slice(0, 2) + '　' + (R.PRODUCTS[p].kind === 'complete' ? '完全解析' : '解析') + '</span></label>'; }).join('') + '</fieldset>' +
      '<fieldset><legend>記録の数</legend><label><input type="checkbox" name="mn"' + (R.get('many', false) ? ' checked' : '') + '><span>別の日・別の型の記録も置く</span></label></fieldset><fieldset><legend>見た目</legend>' + [['night', '夜'], ['silver', '白銀']].map(function (t) { return '<label><input type="radio" name="th" value="' + t[0] + '"' + (R.get('theme', 'night') === t[0] ? ' checked' : '') + '><span>' + t[1] + '</span></label>'; }).join('') + '</fieldset><p><a href="#/">入口へ</a>　<button type="button" class="tx" data-act="reset">最初の状態に戻す</button></p></div>'; root.dataset.theme = R.get('theme', 'night'); }
  function paint(v, route, o) {
    root.dataset.sys = v.sys; document.title = v.title + '｜新版レポート（デモ）'; main.innerHTML = v.html; barEl.innerHTML = v.bar || ''; root.classList.toggle('reading', !!v.bar);
    now = { route: route, k: v.k, sec: v.sec, g: v.g, cx: v.cx, pg: v.pg };
    var y = o.keep != null ? o.keep : o.push ? 0 : (R.get('scroll', {})[route] || 0); scrollTo(0, y); requestAnimationFrame(function () { scrollTo(0, y); });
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
    var prod = a[0], sec = a[1], rec = a[2] || '', mode = a[3], g = R.gate(prod, sec, rec);
    if (g.no) return paint(R.view.blocked(g), h, o);
    if (!g.sample && !rec) rec = g.r.id;
    if (g.nobody) return paint(R.view.nobody(g), h, o);
    var route = '#/read/' + prod + '/' + sec + (rec ? '/' + rec : ''), fail = function () { paint({ sys: g.p.sys, title: '読み込めませんでした', html: R.headBar('#/shelf', '私のレポート', R.SYS[g.p.sys]) + '<div class="body top"><h1>本文を読み込めませんでした</h1><p>購入した本や、しおりは残っています。</p><p class="act"><button type="button" class="btn" data-act="retry">もう一度読み込む</button></p></div>' }, route, o); };
    R.load(prod).then(function (book) {
      if (my !== seq) return; var T = R.D.toc[g.base], i = T.findIndex(function (x) { return x.id === sec; }), pg = book.pages.filter(function (x) { return x.id === sec; })[0], cx = R.cx(g, prod, rec, book), L = T.filter(function (x) { return cx.can(x.id); }), j = L.findIndex(function (x) { return x.id === sec; }), pv = L[j - 1], nx = L[j + 1], c = g.p.kind === 'complete';
      var back = g.sample ? '#/samples/' + g.p.sys + (c ? '-complete' : '') : '#/shelf', num = function (x) { return c ? 'P' + String(x.n).padStart(2, '0') : '第' + x.n + '章'; };
      var saved = mode === 'keep' ? R.pos(g.k) : mode && mode.indexOf('mark') === 0 ? R.marks()[R.markAt(g.k, sec, mode.slice(5))] : null; if (saved && o.push) o.keep = saved.y || 0;
      if (saved && (saved.u || mode.indexOf('mark') === 0)) choose(pg, cx, saved.u && saved.u.id); // 選択 → 描画 → 位置の順に戻す
      var html = R.headBar(back, g.sample ? '見本に戻る' : '私のレポート', R.SYS[g.p.sys] + '　／　' + (g.sample ? '見本' : g.p.name.replace('完全解析 ', ''))) + (g.sample ? '<p class="smp">見本　·　架空の' + (g.p.sys === 'eti' ? '「同調者 HYSW-F」' : '「縋望者 HYDP」') + 'の結果です</p>' : '') + '<article>' + R.page(pg, cx, g) + '</article>' + (g.sample && (!nx || sec === R.entry[g.base]) ? '<div class="body endb">' + R.buyBox(g.base) + '</div>' : '') + '<nav class="pn' + (g.sample && (!nx || sec === R.entry[g.base]) ? ' soft' : '') + '" aria-label="前後の頁">' + (nx ? '<a class="nx" href="' + cx.href(nx.id) + '"><small>次へ　' + num(nx) + '</small><b>' + R.esc(nx.head) + '</b><i aria-hidden="true">›</i></a>' : '<a class="nx" href="' + back + '"><small>ここで終わりです</small><b>' + (g.sample ? '見本の入口へ戻る' : '本棚へ戻る') + '</b><i aria-hidden="true">›</i></a>') + (pv ? '<a class="pv" href="' + cx.href(pv.id) + '"><small>前へ　' + num(pv) + '</small><b>' + R.esc(pv.head) + '</b></a>' : '') + '</nav>' + (g.sample ? '' : '<p class="center"><a class="tl1" href="#/print/' + prod + '/' + rec + '">PDFを保存（印刷用の表示へ）</a></p>');
      var bar = '<button type="button" data-act="toc" aria-haspopup="dialog">目次<small>' + (i + 1) + ' / ' + T.length + '</small></button>' + (g.sample ? '<a href="' + back + '">見本の入口</a>' : '<button type="button" data-act="mark"></button>') + (nx ? '<a href="' + cx.href(nx.id) + '">次へ ›</a>' : '<span></span>');
      paint({ sys: g.p.sys, title: pg.head.replace(/\*\*/g, '') + '｜' + g.p.name, html: html, bar: bar, k: g.k, sec: sec, g: g, cx: cx, pg: pg }, route, o); syncMark(); if (mode && mode.indexOf('ax-') === 0) openAx(mode.slice(3));
    }, function () { if (my === seq) fail(); });
  }
  function printView(a, my, h) { var prod = a[0], rec = a[1], g = R.gate(prod, (R.D.toc[prod] || [{}])[0].id, rec); if (g.no || g.sample) return paint(R.view.blocked(g.no ? g : { no: 'none' }), h, { push: true }); if (g.nobody) return paint(R.view.nobody(g), h, { push: true });
    R.load(prod).then(function (book) { if (my !== seq) return; root.classList.add('printing'); var cx = R.cx(g, prod, rec, book, true);
      paint({ sys: g.p.sys, title: g.r.name + '　' + g.p.name, html: '<div class="pbar"><a class="tl1" href="#/shelf">‹ 本棚へ戻る</a><p>全' + g.p.count + g.p.unit + 'を並べた、印刷用の表示です。開いた画面で「PDFに保存」を選べます。今のサイトの保存版とは、別のものです。</p><button type="button" class="btn" data-act="print">印刷画面を開く</button></div><div class="cover"><p>' + R.SYS[g.p.sys] + '　' + g.p.name + '</p><b>' + g.r.name + '</b><p>' + g.r.code + '　·　' + g.r.date + '</p><p>試作の印刷見本（架空の回答例）</p></div>' + book.pages.map(function (p) { return '<article class="pp">' + '<p class="pf">' + R.SYS[g.p.sys] + '　' + g.p.name + '　試作　' + p.n + ' / ' + g.p.count + '</p>' + R.page(p, cx, Object.assign({}, g, { t: p })) + '</article>'; }).join('') }, h, { push: true });
      main.querySelectorAll('img').forEach(function (i) { i.loading = 'eager'; }); }); }
  function openSheet(html, from) { sheet.innerHTML = '<div class="sh"><button type="button" class="x" data-act="close">閉じる</button>' + html + '</div>'; sheet._y = scrollY; sheet._from = from; if (sheet.showModal) sheet.showModal(); else sheet.setAttribute('open', ''); sheet.scrollTop = 0; var c = $('[aria-current]', sheet); if (c) c.scrollIntoView({ block: 'center' }); }
  sheet.addEventListener('close', function () { if (sheet._link) { sheet._link = 0; return; } scrollTo(0, sheet._y || 0); if (sheet._from && sheet._from.isConnected) sheet._from.focus({ preventScroll: true }); });
  function toc(from) { var g = now.g, cx = now.cx, gr = '', h = '<h2 id="sheet-h">目次</h2>' + (g.sample && g.p.kind === 'complete' ? '<p>見本で読める頁だけ、開けます。</p>' : '') + '<ol class="tsh">'; R.D.toc[g.base].forEach(function (t) { if (t.group && t.group !== gr) { gr = t.group; h += '<li class="gr">' + R.esc(gr) + '</li>'; } var n = g.p.kind === 'complete' ? 'P' + String(t.n).padStart(2, '0') : '第' + t.n + '章', x = '<i>' + n + '</i><span>' + R.esc(t.label) + '<small>' + R.esc(t.head) + '</small></span>'; h += '<li class="to-' + t.tone + '">' + (cx.can(t.id) ? '<a href="' + cx.href(t.id) + '"' + (t.id === now.sec ? ' aria-current="page"' : '') + '>' + x + (t.id === now.sec ? '<em>いまここ</em>' : '') + '</a>' : '<span class="off">' + x + '</span>') + '</li>'; }); openSheet(h + '</ol>', from); }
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
    toc: function (b) { toc(b); }, close: function () { sheet.close(); }, print: function () { print(); },
    mark: function () { var on = R.mark(now.k, now.sec, Math.round(scrollY), R.short(now.pg, now.cx), who()); syncMark(); toast(on ? 'しおりをつけました（閉じると消えます）' : 'しおりを外しました'); }
  };
  R.replay = function () { saveScroll(); pushed = null; render(); };
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('a,button'); if (!t) { if (ev.target === sheet) sheet.close(); return; }
    if (t.dataset.act) { ACT[t.dataset.act](t); return; } if (t.dataset.dict) return dict(t.dataset.dict, t); if (t.dataset.copy) return copy(t);
    if (t.dataset.jump) return jump(t.dataset.jump); if (t.dataset.open) return openAx(t.dataset.open);
    if (t.dataset.person) return person(t); if (t.getAttribute('role') === 'tab') return tab(t); var h = t.getAttribute('href');
    if (h === '#toc') { ev.preventDefault(); return toc(t); } if (h === '#main') { ev.preventDefault(); main.focus(); return; }
    if (h && h.indexOf('#/') === 0 && !ev.metaKey && !ev.ctrlKey) { ev.preventDefault(); if (t.dataset.who) pickWho(h, t.dataset.who); if (t.dataset.setrec) R.set('rec:' + R.record(t.dataset.setrec).sys, t.dataset.setrec); saveScroll(); if (sheet.open) { sheet._link = 1; sheet.close(); } go(h, t.matches('.bk,.back') && h !== '#/' ? { keep: R.get('scroll', {})[h] || 0 } : null); }
  });
  // 順位の表から人物の頁へ：その人物を選んだ状態で開く
  function pickWho(h, id) { var r = h.replace(/^#\/read\//, ''), pg = now.cx.book.pages.filter(function (p) { return p.id === r.split('/')[1]; })[0], i = pg ? pg.blocks.findIndex(function (b) { return b.t === 'people'; }) : -1, n = i < 0 ? -1 : pg.blocks[i].items.findIndex(function (x) { return x.id === id; }); if (n < 0) return; var u = R.get('ui', {}); u[r.split('/').concat('').slice(0, 3).join('/') + '#' + i] = n; R.set('ui', u); }
  function show(el) { if (!el) return; var m = matchMedia('(prefers-reduced-motion:reduce)').matches; el.tabIndex = el.tabIndex < 0 ? -1 : el.tabIndex; el.scrollIntoView({ block: 'start', behavior: m ? 'auto' : 'smooth' }); el.focus({ preventScroll: true }); }
  function jump(x) { show([].slice.call(main.querySelectorAll('article h2,article [data-name]')).filter(function (e) { return (e.dataset.name || e.textContent) === x; }).map(function (e) { e.tabIndex = -1; return e; })[0]); }
  function openAx(k) { var d = $('details[data-ax="' + k + '"]', main); if (!d) return; d.open = true; show($('summary', d)); }
  function tab(t, f) { var box = t.closest('[data-tabs]'), L = [].slice.call(box.querySelectorAll(':scope>[role=tablist]>[role=tab]')), P = [].slice.call(box.querySelectorAll(':scope>[role=tabpanel]')), n = L.indexOf(t); L.forEach(function (x, i) { x.setAttribute('aria-selected', i === n); x.tabIndex = i === n ? 0 : -1; P[i].hidden = i !== n; }); if (now.cx) { var u = R.get('ui', {}); u[now.cx.route + '#' + box.dataset.tabs] = n; R.set('ui', u); } if (f) t.focus(); if (now.pg && now.pg.who) hero(); saveScroll(); if (box.classList.contains('ppl')) syncMark(); }
  // 人物の末尾の操作：前・次は、その人物の先頭へ。一覧は、いま選んでいる人物のボタンへ
  function person(t) { var box = t.closest('[data-tabs]'), L = box.querySelectorAll(':scope>[role=tablist]>[role=tab]'), P = box.querySelectorAll(':scope>[role=tabpanel]'), n = t.dataset.person, list = n === 'list', e; if (!list) { tab(L[+n]); e = $('h3', P[+n]); } else e = $('[aria-selected=true]', box); var top = list ? e.parentNode : e.closest('.ph'); e.focus({ preventScroll: true }); top.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches || !list ? 'auto' : 'smooth' }); saveScroll(); }
  // 人物を切り替えたら、紋章と見出しも同じ人物に替える（読んでいる位置は動かさない）
  function hero() { var w = document.createElement('div'); w.innerHTML = R.page(now.pg, now.cx, now.g); var a = $('article .hero', main), b = $('.hero', w), h0 = a.offsetHeight, y = scrollY; a.replaceWith(b); if (y > h0) scrollTo(0, y + b.offsetHeight - h0); }
  document.addEventListener('keydown', function (ev) { var t = ev.target; if (!t.getAttribute || t.getAttribute('role') !== 'tab') return; var L = [].slice.call(t.parentNode.children), i = L.indexOf(t), n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: L.length - 1 }[ev.key]; if (n == null) return; ev.preventDefault(); tab(L[(n + L.length) % L.length], 1); });
  document.addEventListener('change', function (ev) { var t = ev.target; if (t.name === 'sc') { if (/^(checking|error|payfail)$/.test(t.value)) { R.set('was', R.owned().length ? 'owned' : 'diagnosed'); R.set('scen', t.value); R.set('fail', t.value !== 'checking'); } else R.seed(t.value); } else if (t.name === 'ow') { var o = R.owned().filter(function (k) { return k !== t.value; }); if (t.checked) o.push(t.value); R.set('own', o); } else if (t.name === 'mn') { R.set('many', t.checked); if (!t.checked) { R.set('rec:eti', null); R.set('rec:dti', null); } } else if (t.name === 'th') { R.set('theme', t.value); } else return; var s = '[name=' + t.name + ']' + (t.type === 'radio' || t.name === 'ow' ? '[value="' + t.value + '"]' : ''); R.replay(); var x = $('#demo ' + s); if (x) x.focus({ preventScroll: true }); });
  // 画像が無いときは、名前で補う
  document.addEventListener('error', function (ev) { var t = ev.target; if (t.tagName !== 'IMG') return; var s = document.createElement('span'); s.className = 'noimg ' + t.className; s.textContent = t.alt || ''; t.replaceWith(s); }, true);
  var tm; addEventListener('scroll', function () { if (sheet.open) return; clearTimeout(tm); tm = setTimeout(saveScroll, 160); }, { passive: true });
  try { history.scrollRestoration = 'manual'; } catch (x) { /* なし */ }
  addEventListener('hashchange', function () { if (hash() === inner && !pushed) return; clearTimeout(tm); render(); });
  if (R.get('scen', null) === null) R.seed('diagnosed'); render();
})(RRN);

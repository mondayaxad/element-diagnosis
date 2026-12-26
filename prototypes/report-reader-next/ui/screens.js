/* 画面：見本・比較・記録の選択・確認・本棚・本文・印刷 */
(function (R) {
  'use strict';
  var nb = R.nb, e = R.esc, rich = R.rich, icon = R.icon, orbit = R.orbit, G = R.PRODUCTS, V = {};
  R.view = V;
  var SYS = { eti: '元素診断', dti: '邪眼診断' };
  var head = function (back, label, right) { return '<div class="hd"><a class="bk" href="' + back + '"><i aria-hidden="true">‹</i>' + e(label) + '</a><span>' + e(right) + '</span></div>'; };
  var hero = function (h, lake) { return '<div class="hero' + (lake ? ' lake' : '') + '">' + h + '</div>'; };
  var target = function (r) { return '<p class="tg">購入対象　<b>' + e(r.name) + '</b>　·　' + r.date + ' の記録</p>'; };
  // 本人の状態から、購入まわりの操作を一つに決める。見本・比較・末尾の案内は、すべてこの結果だけを使う
  var act = R.act = function (prod) {
    var p = G[prod], sys = p.sys, s = R.scen(), rs = R.records(sys), r = R.current(sys);
    if (s === 'none') return { k: 'none', x: 'あなたの診断記録は、まだありません。', t: '診断をはじめる', href: '#/diagnose/' + sys };
    if (s === 'checking') return { k: 'checking', x: '購入の状態を確認しています。確認できるまで、購入の操作は出しません。', t: '再確認', act: 'recheck' };
    if (s === 'error' && R.get('fail', true)) return { k: 'error', x: '購入の状態を読み込めませんでした。購入したレポートがなくなったわけではありません。', t: 'もう一度読み込む', act: 'retry' };
    if (!r) return { k: 'pick', x: '記録が' + rs.length + '件あります。', t: '診断の記録を選ぶ', href: '#/pick/' + prod };
    if (R.owns(r.id, prod)) return { k: 'own', r: r, x: '購入済み', t: R.pos(R.key(r.id, prod)) ? '続きから読む' : '最初から読む', href: readHref(r.id, prod) };
    return { k: 'buy', r: r, x: '購入する記録', t: '購入内容を確認する', href: '#/confirm/' + prod };
  };
  var ab = function (a, cls) { var t = a.t + (cls === 'tl1' ? '<i aria-hidden="true">›</i>' : ''); return a.href ? '<a class="' + cls + '" href="' + a.href + '">' + t + '</a>' : '<button type="button" class="' + cls + '" data-act="' + a.act + '">' + t + '</button>'; };
  var who = function (a, prod) { return a.r ? '<p class="tg">' + a.x + '　<b>' + nb(a.r.name) + '</b>　' + a.r.date + (a.k === 'buy' && R.records(G[prod].sys).length > 1 ? '　<a href="#/pick/' + prod + '">変える</a>' : '') + '</p>' : '<p class="tg">' + a.x + '</p>'; };
  var unit = function (p) { return p.name + '　全' + p.count + p.unit; };
  var SEP = '解析レポート全6章は別売りです。';
  // sample：見本の入口では「見本を読む」を主にし、購入の確認は次に置く。読み終えた所では購入の確認を主にする
  function buyBox(prod, sample) {
    var p = G[prod], a = act(prod), hide = a.k === 'checking' || a.k === 'error' || a.k === 'own';
    return '<section class="buy" aria-label="' + p.name + '"><div class="pr"><b>' + unit(p) + '</b>' + (hide ? '' : '<strong>¥' + p.price + '<small>税込</small></strong>') + '</div>' + (p.kind === 'complete' && !hide ? '<p class="fine">' + SEP + '</p>' : '') +
      (sample ? '<a class="btn' + (a.k === 'own' ? ' sub' : '') + '" href="' + sample.href + '">' + sample.t + '</a>' + (a.k === 'own' ? ab(a, 'btn') : '<p class="center">' + ab(a, 'tl1') + '</p>') : ab(a, 'btn')) + who(a, prod) + '</section>';
  }
  R.buyBox = buyBox;
  var readHref = R.readHref = function (rec, prod) { var ps = R.pos(R.key(rec, prod)), first = G[prod].kind === 'complete' ? 'p01' : 'c1'; return '#/read/' + prod + '/' + (ps ? ps.sec : first) + '/' + rec + (ps ? '/keep' : ''); };

  var two = function (a, b) { return '<div class="twin">' + [a, b].map(function (x) { return '<div class="' + x.c + '">' + orbit(icon(x.id, '', R.D.chars[x.id].n)) + '<b>' + nb(R.D.chars[x.id].n) + '</b><span>' + x.t + '</span></div>'; }).join('<i aria-hidden="true">✦</i>') + '</div>'; };
  var one = function (id, t) { return orbit(icon(id, '', R.D.chars[id].n)) + '<p class="big">' + nb(R.D.chars[id].n) + '</p><p class="gold">' + t + '</p>'; };
  // 今の1位と目標の1位。同じ人物なら一枚、目標がなければ今の人物だけ
  R.pairOf = function (x) { return x.goal && x.goal !== x.now ? two({ id: x.now, c: 'c2', t: x.nt || '今のあなたに近い' }, { id: x.goal, c: 'c3', t: '目標に近い' }) : one(x.now, x.goal ? '今も、目標でも、いちばん近い人' : x.nt || '今のあなたに近い'); };
  var top = function (k, q, h, x) { return '<div class="body smpl"><p class="kick">' + k + '　／　架空の回答例</p><h1>' + rich(q) + '</h1>' + hero(h, 1) + x; };
  R.entry = { 'eti-standard': 'c5', 'dti-standard': 'c5', 'eti-complete': 'p26', 'dti-complete': 'p19' };
  V.samples = function (a) {
    var m = a[0].match(/^(eti|dti)(-complete)?$/); if (!m) return null; if (m[2]) return completeSample(m[1]);
    var s = m[1], D = R.D.sample[s], x = D.std, prod = s + '-standard', t = R.D.toc[prod];
    return { sys: s, title: SYS[s] + '　解析レポートの見本', html: head('#/', '診断結果', SYS[s] + '　／　見本') +
      top(D.type, x.q, one(x.id, '一致度　' + x.v + '%'), '<p>' + rich(x.x) + '</p><section class="panel"><h2>自分のレポートで読めること</h2><p>' + x.p + '</p></section>') +
      buyBox(prod, { href: '#/read/sample-' + s + '/' + x.to, t: x.cta }) +
      '<h2>見本の全6章</h2><p class="center"><a class="tl1" href="#/read/sample-' + s + '/c1">第1章から読む<i aria-hidden="true">›</i></a></p>' +
      '<ol class="toc6">' + t.map(function (c) { return '<li class="to-' + c.tone + '"><a href="#/read/sample-' + s + '/' + c.id + '"><i>' + c.n + '</i><span><small>' + e(c.label) + '</small>' + e(c.head) + '</span></a></li>'; }).join('') + '</ol>' +
      '<p class="center"><a class="tl1" href="#/compare/' + s + '">完全解析との違いを見る<i aria-hidden="true">›</i></a></p>' + fine(s) + '</div>' };
  };
  var fine = function (s) { return '<p class="fine">' + (s === 'dti' ? '独自の50問で作った、自己理解のための読み物です。医療診断ではありません。人の回答による信頼性・妥当性の検証は、まだ行っていません。' : 'ETI独自の設問による、自己理解のための読み物です。医療診断ではなく、能力や将来を示すものでもありません。') + '</p>'; };
  function tocList(prod, sample) { var ex = sample ? R.D.extract[prod.slice(0, 3)] : null, g = '', h = ''; R.D.toc[prod].forEach(function (p) { if (p.group && p.group !== g) { h += (g ? '</ol>' : '') + '<h3>' + e(p.group) + '</h3><ol>'; g = p.group; } var ok = !ex || ex.indexOf(p.id) >= 0, t = '<i>P' + String(p.n).padStart(2, '0') + '</i><span>' + e(p.label) + '</span>'; h += '<li class="to-' + p.tone + '">' + (ok && sample ? '<a href="#/read/' + sample + '/' + p.id + '">' + t + '<em>見本で読める</em></a>' : '<span class="off">' + t + '</span>') + '</li>'; }); return '<div class="tocl">' + h + '</ol></div>'; }
  function completeSample(s) {
    var prod = s + '-complete', sm = 'sample-' + prod, ex = R.D.extract[s], p = G[prod], D = R.D.sample[s], x = D.co, T = R.D.toc[prod], h;
    if (s === 'eti') { var same = x.goal === x.now, gn = x.goal && R.D.chars[x.goal].n, nn = R.D.chars[x.now].n;
      h = top(D.type, x.q, R.pairOf(x), '<p>' + (!x.goal ? '目標を選んでいない記録では、今の自分に近い人物だけを比べます。' : same ? '「' + x.goalText + '」を目標にしても、いちばん近いのは' + nn + 'のままです。変わるのは、' + x.move.map(function (m) { return (R.D.axes[m.ax].f || R.D.axes[m.ax].n) + m.from + '→' + m.to; }).join('、') + 'です。' : '<em class="k c3">「' + x.goalText + '」</em>を目標にすると、最も近い人物は' + gn + 'に変わります。') + '</p><section class="panel"><h2>自分のレポートで読めること</h2><p>今の得点の近さ、特徴のバランス、選んだ目標。三つの比べ方で、各10枠の人物を読めます。</p></section>'); }
    else h = top(D.type, x.q, '<div class="cryst">' + orbit(icon(x.el, '')) + '<div><b>' + x.name + '<i>｜</i>' + x.combo + '</b><p>' + x.use.slice(0, 2).map(function (k) { return R.D.axes[k].n + (R.score(k) === null ? '記録なし' : R.score(k) + '点'); }).join('　') + '</p></div></div>', '<p>' + x.x + '</p><dl class="night">' + x.form.map(function (f) { return '<div><dt>' + f[0] + '</dt><dd>' + e(f[1]) + '</dd></div>'; }).join('') + '</dl>');
    return { sys: s, title: SYS[s] + '　完全解析の見本', html: head('#/samples/' + s, '通常版の見本', SYS[s] + '　／　見本') + h + buyBox(prod, { href: '#/read/' + sm + '/' + x.to, t: x.cta }) +
      '<details class="fold" open><summary>見本で読める' + ex.length + '頁</summary><div><ol class="toc6 pg">' + T.filter(function (t) { return ex.indexOf(t.id) >= 0; }).map(function (t) { return '<li class="to-' + t.tone + '"><a href="#/read/' + sm + '/' + t.id + '"><i>P' + String(t.n).padStart(2, '0') + '</i><span><small>' + e(t.label) + '</small>' + e(t.head) + '</span></a></li>'; }).join('') + '</ol></div></details>' +
      '<details class="fold"><summary>全' + p.count + '頁の目次を見る</summary><div><p>見本にない頁は、題名だけを載せています。</p>' + tocList(prod, sm) + '</div></details>' + buyBox(prod) + '<p class="center"><a class="tl1" href="#/compare/' + s + '">解析レポートとの違いを見る<i aria-hidden="true">›</i></a></p>' + fine(s) + '</div>' };
  }
  var CMP = {
    eti: { standard: ['今の自分は、どんな人だろう？', '20軸の点数、近い4人、試す一言'], complete: ['今の自分から、どこへ動けるだろう？', '三つの比べ方で各10枠、目標、7日間の観察'], free: '型の名前、いちばん近い人物、元素の結果',
      rows: [['人物の範囲', '近い4人との共通点と違い', '三つの比べ方で各10枠。同じ人が重なって現れます'], ['実践できること', '試す一言を一つ', '借りる行動、7日間の観察、振り返りの三行'], ['収録していないもの', '三つの比べ方の順位、目標、辞典', '解析レポートの全6章（別売り）']] },
    dti: { standard: ['どんなときに、心が揺れるのだろう？', '12特性の点数、近い3人、試す一言'], complete: ['揺れたとき、何から始めればいい？', '11人の順位、3人との比較、書き出す一頁'], free: '邪眼、異相、近いファトゥス',
      rows: [['人物の範囲', '近い3人との共通点と違い', '11人との近さと、上位3人のくわしい比較'], ['実践できること', '試す一言を一つ', '3行の記入例と、メモに貼れるひな型'], ['収録していないもの', '七つの邪眼の順位、11人の順位、辞典', '解析レポートの全6章（別売り）']] }
  };
  V.compare = function (a) { var s = a[0], C = CMP[s]; if (!C) return null; var sel = R.get('pick:' + s, null);
    var card = function (k) { var prod = s + '-' + k, p = G[prod], v = act(prod), hide = v.k === 'checking' || v.k === 'error' || v.k === 'own', sm = '#/samples/' + s + (k === 'complete' ? '-complete' : '');
      return '<section class="cp' + (sel === prod ? ' on' : '') + '" data-prod="' + prod + '"><div class="pr"><h2>' + p.name + '</h2>' + (hide ? '<strong class="st">' + (v.k === 'own' ? '購入済み' : v.k === 'error' ? '状態を取得できません' : '状態を確認中') + '</strong>' : '<strong>¥' + p.price + '<small>税込</small></strong>') + '</div><p class="cq">' + C[k][0] + '</p><p>' + '全' + p.count + p.unit + '。' + C[k][1] + '</p>' + (k === 'complete' ? '<p class="fine">' + SEP + '</p>' : '') + '<div class="two"><a class="tl1" href="' + sm + '">見本を読む</a>' + ab(v, 'tl1') + '</div>' + (v.r ? who(v, prod) : '') + '</section>'; };
    return { sys: s, title: '商品のちがい', html: head('#/samples/' + s, '見本', SYS[s] + '　／　比較') + '<div class="body top"><p class="kick">' + SYS[s] + '</p><h1>何を知りたいですか？</h1>' + card('standard') + card('complete') +
      '<p>各商品を単独で購入できます。完全解析に、解析レポートの本文は含まれません。</p><details class="fold"><summary>二つの商品の違いを、くわしく見る</summary><div>' + ['standard', 'complete'].map(function (k, i) { return '<h3>' + unit(G[s + '-' + k]) + '</h3>' + R.KV(C.rows.map(function (r) { return [r[0], r[i + 1]]; })); }).join('') + '</div></details><p class="fine">無料の診断結果で見られるもの：' + C.free + '</p></div>' }; };
  V.pick = function (a) { var p = G[a[0]]; if (!p) return null; var rs = R.records(p.sys), c = R.current(p.sys); if (!rs.length) return V.diagnose([p.sys]);
    return { sys: p.sys, title: '対象の記録を選ぶ', html: head(bk(p)[0], bk(p)[1], SYS[p.sys] + '　／　記録') + '<div class="body top"><h1>どの記録で読みますか</h1><p>' + p.name + 'は、選んだ記録の点数で作られます。別の記録の分は含みません。</p><ul class="recs">' + rs.map(function (r) { var own = R.owns(r.id, a[0]); return '<li><button type="button" data-act="rec" data-rec="' + r.id + '" data-prod="' + a[0] + '" aria-pressed="' + (c && c.id === r.id) + '">' + icon(r.icon, 'ri') + '<span><b>' + r.name + '</b><small>' + r.code + '　·　' + r.parts + '</small><small>' + r.date + ' の診断</small></span><em>' + (own ? '購入済み' : '選ぶ') + '</em></button></li>'; }).join('') + '</ul></div>' }; };
  // 購入の確認へ来る前の画面（見本・比較・見本の末尾）。戻るときは、同じ商品と同じ位置へ帰す
  var bk = function (p) { var f = R.get('from', null); return f && f.sys === p.sys ? [f.h, /compare/.test(f.h) ? '比較に戻る' : '見本に戻る'] : ['#/compare/' + p.sys, '比較に戻る']; };
  V.confirm = function (a) { var p = G[a[0]]; if (!p) return null; var v = act(a[0]), r = v.r, b = bk(p); if (v.k === 'none') return V.diagnose([p.sys]); if (v.k === 'pick') return V.pick(a); if (v.k !== 'buy') return { sys: p.sys, title: '購入の状態', html: head(b[0], b[1], '購入内容') + '<div class="body top"><h1>' + ({ checking: '購入の状態を確認しています', error: '購入の状態を読み込めませんでした', own: 'この記録の分は、購入済みです' })[v.k] + '</h1>' + buyBox(a[0]) + '</div>' };
    var c = p.kind === 'complete';
    return { sys: p.sys, title: '購入内容の確認', html: head(b[0], b[1], '購入内容') + '<div class="body top cf"><h1>' + nb(r.name) + 'の' + p.name.replace('完全解析 ', '') + 'を確認</h1><div class="rec1">' + icon(r.icon, 'ri') + '<span><b>' + nb(r.name) + '</b><small>' + r.code + '　·　' + r.parts + '</small><small>' + r.date + '　' + SYS[p.sys] + '</small></span></div>' +
      '<h2>' + unit(p) + '</h2><ul class="li">' + (c ? (p.sys === 'eti' ? ['三つの比べ方の順位と、人物の比較', '選んだ目標と、7日間の観察', '元素・武器種・国・20軸の辞典'] : ['七つの邪眼、十二の異相、11人の順位', '近い3人とのくわしい比較', '3行の記入例と、メモに貼れるひな型', '邪眼と異相の辞典']) : (p.sys === 'eti' ? ['20軸の点数と読み方', '近い4人との共通点と違い', '助けになる日、疲れる日、試す一言'] : ['12特性の点数と読み方', '近い3人との共通点と違い', '試す一言'])).map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' +
      '<section class="panel"><h2>この購入に含まれないもの</h2><p>' + (c ? '解析レポート全6章は別売りです。' : unit(G[p.sys + '-complete']) + 'は別売りです。') + 'ほかの日の診断記録の分も含みません。</p></section><div class="tot"><span>合計（税込）</span><strong>¥' + p.price + '</strong></div>' +
      '<div class="err" role="alert" id="err"></div><button type="button" class="btn" data-act="buy" data-prod="' + a[0] + '" data-rec="' + r.id + '">デモで購入後を確認</button><p class="center"><a class="tl1 back" href="' + b[0] + '">' + b[1] + '</a>' + (R.records(p.sys).length > 1 ? '　<a class="tl1" href="#/pick/' + a[0] + '">記録を選び直す</a>' : '') + '</p><p class="fine center">この操作で請求や外部送信は発生しません。</p></div>' }; };
  V.diagnose = function (a) { var s = a[0] === 'dti' ? 'dti' : 'eti'; return { sys: s, title: '無料で診断する', html: head('#/samples/' + s, '見本', SYS[s]) + '<div class="body top"><p class="kick">デモの説明</p><h1>ここから、無料の診断が始まります</h1><p>この試作に、診断の画面は入っていません。診断を終えた状態は、上の「デモの状態」から選べます。</p><p class="act"><button type="button" class="btn" data-act="scen" data-scen="diagnosed">診断を終えた状態にする</button></p></div>' }; };
  V.shelf = function () { var s = R.scen(); if (s === 'error' && R.get('fail', true)) return { sys: 'eti', title: '私のレポート', html: head('#/', 'スターコネクト', '本人のみ') + '<div class="body top"><h1>私のレポート</h1><div class="err on" role="alert"><p>本棚を読み込めませんでした。レポートがなくなったわけではありません。</p></div><p class="act"><button type="button" class="btn" data-act="retry">もう一度読み込む</button></p></div>' };
    if (s === 'checking') return { sys: 'eti', title: '私のレポート', html: head('#/', 'スターコネクト', '本人のみ') + '<div class="body top"><h1>私のレポート</h1><p>購入の状態を確認できていません。確認できるまで、レポートは開けません。</p><p class="act"><button type="button" class="btn" data-act="recheck">再確認</button></p></div>' };
    var bs = R.owned().map(function (k) { var x = k.split(':'); return { k: k, r: R.record(x[0]), prod: x[1] }; }), rs = [], P0 = Object.keys(G);
    bs.forEach(function (b) { if (rs.indexOf(b.r) < 0) rs.push(b.r); }); rs.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : a.sys < b.sys ? 1 : a.sys > b.sys ? -1 : 0; });
    var day = function (d) { return d.replace(/^(\d+)\.(\d+)\.(\d+)$/, function (_, y, m, x) { return y + '年' + (+m) + '月' + (+x) + '日'; }); }, no = function (p, t) { return p.unit === '章' ? '第' + t.n + '章' : 'P' + String(t.n).padStart(2, '0'); };
    var row = function (b) { var p = G[b.prod], ps = R.pos(b.k), t = ps && R.D.toc[b.prod].filter(function (x) { return x.id === ps.sec; })[0], at = t ? no(p, t) + '　' + (ps.t || t.label) : '全' + p.count + p.unit + '　未読', mate = p.kind === 'complete' && b.r.mate;
      return '<li><a class="bk1" href="' + readHref(b.r.id, b.prod) + '" aria-label="' + e(p.name + '、' + at + '、' + (t ? '続きから読む' : '最初から読む')) + '">' + icon(mate || b.r.icon, 'bi') + '<span><b>' + p.name + '</b><small>' + e(at) + '</small></span><em>' + (t ? '続き' : '開く') + ' ›</em></a></li>'; };
    var card = function (r) { return '<section class="rk ' + r.sys + '"><div class="rkh"><small>' + day(r.date) + 'の' + SYS[r.sys] + '</small><h2>' + nb(r.name) + '</h2><p>' + r.code + '　·　' + r.parts + '</p></div><ul>' + bs.filter(function (b) { return b.r === r; }).sort(function (a, b) { return P0.indexOf(a.prod) - P0.indexOf(b.prod); }).map(row).join('') + '</ul></section>'; };
    var mk = R.marks().filter(function (m) { return bs.some(function (b) { return b.k === m.k; }); });
    return { sys: 'eti', title: '私のレポート', html: head('#/', 'スターコネクト', '本人のみ') + '<div class="body top shelf"><h1>私のレポート</h1>' + (bs.length ? rs.map(card).join('') : '<p>まだ本がありません。' + (R.records().length ? '診断の記録から、見本を読めます。' : '') + '</p>' + (R.records().length ? '<ul class="recs">' + R.records().map(function (r) { return '<li><a href="#/samples/' + r.sys + '" data-setrec="' + r.id + '">' + icon(r.icon, 'ri') + '<span><b>' + nb(r.name) + '</b><small>' + r.code + '　·　' + r.parts + '</small><small>' + r.date + ' の診断</small></span><em>見本を読む</em></a></li>'; }).join('') + '</ul>' : '<p class="act"><a class="btn" href="#/diagnose/eti">診断をはじめる</a></p>')) +
      '<h2>しおり' + (mk.length ? '<small>' + mk.length + '件</small>' : '') + '</h2>' + (mk.length ? '<ul class="marks">' + mk.map(function (m) { var x = m.k.split(':'), p = G[x[1]], t = R.D.toc[x[1]].filter(function (q) { return q.id === m.sec; })[0]; return '<li><a class="' + p.sys + '" href="#/read/' + x[1] + '/' + m.sec + '/' + x[0] + '/mark' + (m.u && m.u.id ? '@' + encodeURIComponent(m.u.id) : '') + '">' + icon(R.markIcon(x[1], m.sec, R.record(x[0]), m.u), 'mi') + '<span><small>' + SYS[p.sys] + '　' + p.name + '　' + R.record(x[0]).date + '</small><b>' + e(m.title) + '</b></span><em>' + no(p, t) + ' ›</em></a></li>'; }).join('') + '</ul>' : '<p>本文の下にある「しおりをつける」で、読み返したい頁を残せます。</p>') + '<p class="fine">この試作のしおりと位置は、ページを閉じると消えます。</p></div>' }; };
  R.markIcon = function (prod, sec, r, u) { if (u && u.id) return u.id; var m = { 'eti-complete': { p26: 'eti:anemo-16', p27: 'eti:anemo-16', p28: 'eti:cryo-16', p13: 'el:hydro', p14: 'el:anemo', p15: 'el:electro', p16: 'wp:sword', p17: 'wp:polearm', p18: 'wp:bow', p19: 'rg:fontaine', p20: 'rg:sumeru', p21: 'rg:snezhnaya' }, 'dti-complete': { p09: 'cr:hydro', p10: 'cr:dendro', p11: 'cr:geo', p12: 'ph:SEP', p13: 'ph:ANX', p14: 'ph:PRF', p06: 'dti:capitano', p16: 'dti:capitano' }, 'eti-standard': { c5: 'eti:anemo-16' }, 'dti-standard': { c5: 'dti:capitano' } }; return (m[prod] || {})[sec] || r.icon; };

  // 本文を開く権利の判定。見本は指定した抜粋だけ、本人の本は購入済みの記録だけ
  R.gate = function (prod, sec, rec) {
    var sm = prod.indexOf('sample-') === 0, base = sm ? prod.replace('sample-', '') : prod; if (sm && !G[base]) base += '-standard'; var p = G[base]; if (!p) return { no: 'none' };
    var t = R.D.toc[base].filter(function (x) { return x.id === sec; })[0]; if (!t) return { no: 'none' };
    if (sm) { if (p.kind === 'complete' && R.D.extract[p.sys].indexOf(sec) < 0) return { no: 'extract', base: base, p: p }; return { sample: true, base: base, p: p, t: t }; }
    if (R.scen() === 'checking') return { no: 'checking', base: base, p: p };
    if (R.scen() === 'error' && R.get('fail', true)) return { no: 'error', base: base, p: p };
    var r = R.record(rec || (R.current(p.sys) || {}).id); if (!r || r.sys !== p.sys || !R.owns(r.id, prod)) return { no: 'own', base: base, p: p };
    return { sample: false, base: base, p: p, t: t, r: r, k: R.key(r.id, prod), nobody: !r.body };
  };
  V.blocked = function (g) { var s = g.p ? g.p.sys : 'eti', m = { none: ['この頁は見つかりません', '見本か本棚から、開き直してください。'], extract: ['この頁は、見本に入っていません', '見本で読める頁は、一覧にまとめています。'], own: ['この本は、まだ購入していません', 'ここから本文は開けません。見本は、購入前でも読めます。'], error: ['購入の状態を読み込めませんでした', '購入した本や、しおりは残っています。'], checking: ['購入の状態を確認できていません', '確認できるまで、本文は開けません。'] }[g.no];
    return { sys: s, title: m[0], html: head('#/shelf', '私のレポート', SYS[s]) + '<div class="body top"><h1>' + m[0] + '</h1><p>' + m[1] + '</p><p class="act">' + (g.no === 'checking' ? '<button type="button" class="btn" data-act="recheck">再確認</button>' : g.no === 'error' ? '<button type="button" class="btn" data-act="retry">もう一度読み込む</button>' : '<a class="btn" href="#/samples/' + s + (g.p && g.p.kind === 'complete' ? '-complete' : '') + '">見本を見る</a>') + '</p></div>' }; };
  R.cx = function (g, prod, rec, book, print) { var pp = book.people || {}; return { goal: Object.keys(pp).some(function (k) { return pp[k].ranks.mentor; }), prod: g.base, book: book, sample: g.sample, print: print, route: prod + '/' + (g.t ? g.t.id : '') + '/' + (rec || ''),
    can: function (to) { return to === 'toc' ? !print : !g.sample || g.p.kind !== 'complete' || R.D.extract[g.p.sys].indexOf(to) >= 0; }, href: function (to) { return to === 'toc' ? '#toc' : '#/read/' + prod + '/' + to + (rec ? '/' + rec : ''); }, title: function (to) { return R.D.toc[g.base].filter(function (x) { return x.id === to; })[0].head; } }; };
  // 途中から描いても、切り替えの番号は頁の先頭から数えたままにする
  function bodyFrom(b, n, cx) { return b.slice(n).map(function (x, i) { return R.blocks([x], cx, null, i + n); }).join(''); }
  // 一頁分。本文画面と印刷で同じものを使う
  R.page = function (pg, cx, g) { R.seen = {}; return '<div class="tone to-' + pg.tone + '">' + page1(pg, cx, g) + '</div>'; };
  function page1(pg, cx, g) {
    var c = g.p.kind === 'complete', no = c ? pg.n + ' ／ ' + g.p.count : '第' + pg.n + '章', H = cx.print ? 'h2' : 'h1', b = pg.blocks, pre = '', door = c ? R.D.toc[g.base].filter(function (x) { return x.group === pg.group; })[0].id === pg.id : true, h1 = '<' + H + ' class="pt1" id="pt-' + pg.id + '">' + rich(pg.head) + '</' + H + '>', kick = '<p class="kick"><span>' + no + '</span>　' + e(c ? pg.label : pg.kicker || pg.label) + '</p>', top;
    if (pg.goal && !cx.goal) b = [{ t: 'note', k: 'この記録では、目標を選んでいません', x: '目標を選んだ記録だけに、この頁の人物と順位が入ります。仮の目標で作った順位は、載せていません。' }, { t: 'links', items: [{ to: 'p26', k: '今の自分に近い人', x: 'P26で読む' }, { to: 'p32', k: '弱みが出る場面', x: 'P32で読む' }] }];
    cx.heads = b.filter(function (x) { return x.t === 'h'; }).map(function (x) { return x.x.replace(/\*\*/g, ''); });
    var more = !cx.print && cx.heads.length > 3 && !b.some(function (x) { return x.t === 'idx'; }) ? '<details class="fold jump"><summary>この頁の項目　' + cx.heads.length + '</summary><div>' + R.blocks([{ t: 'idx' }], cx, 'ix') + '</div></details>' : '', ih = b.findIndex(function (x) { return x.t === 'h'; }), B = function () { return more ? R.blocks(b.slice(0, ih), cx) + more + '<!---->' + bodyFrom(b, ih, cx) : R.blocks(b, cx); };
    if (pg.who) { if (cx.print) return '<div class="phead">' + kick + '<h2 class="pt1">' + e(pg.headPrint) + '</h2></div><div class="body">' + R.blocks(b, cx) + '</div>'; var w = R.sel(pg, cx), pp = cx.book.people, gl = Object.keys(pp).filter(function (k) { return pp[k].ranks.mentor === 1; })[0]; return hero(kick + h1.replace(rich(pg.head), nb(w.name) + rich(pg.who.replace('{n}', ''))) + R.pairOf({ now: w.id, goal: w.n ? null : gl, nt: '今の自分に近い人　' + w.rank + '位' }), 1) + '<div class="body">' + B() + '</div>'; }
    // 見出し・本人の点・小さな紋章を、最初の一画面に収める
    var h5 = function (ic, s) { return '<div class="hero h5' + (door ? ' lake' : '') + '"><div>' + kick + h1 + (s ? '<p class="sub">' + s + '</p>' : '') + '</div><span class="em5">' + ic + '</span></div>'; }, five = 1;
    if (pg.design === 'combo') top = '<div class="hero lake combo">' + kick + '<div class="cryst">' + orbit(icon(pg.hero.icon, ''), 'sm') + '<div><' + H + '>' + rich(pg.head).replace('｜', '<i>｜</i>') + '</' + H + '><p>' + e(pg.hero.sub) + '</p></div></div></div>';
    else if (pg.hero && pg.hero.big && pg.hero.big !== pg.head) top = h5(icon(pg.hero.icon, ''), (kick.indexOf(e(pg.hero.big)) < 0 ? '<b>' + rich(pg.hero.big) + '</b>　' : '') + e(pg.hero.sub || ''));
    else if (pg.hero && pg.hero.big) top = hero(kick + orbit(icon(pg.hero.icon, '')) + ((pg.hero && pg.hero.big === pg.head) ? '<' + H + ' class="big">' + rich(pg.hero.big) + '</' + H + '>' : '<p class="big">' + rich(pg.hero.big) + '</p>') + (pg.hero.sub ? '<p class="sub">' + e(pg.hero.sub) + '</p>' : ''), door);
    else if (pg.hero) top = h5(icon(pg.hero.icon, ''), '<b>' + pg.hero.score + '点</b>　' + e(pg.hero.rank));
    else if (pg.pair) top = h5('<i class="p5">' + pg.pair.map(function (x) { return icon(x.icon, ''); }).join('') + '</i>', pg.pair.map(function (x) { return e(x.n); }).join(' × '));
    else five = 0;
    if (!five) return '<div class="phead' + (door || pg.design ? ' lake' : '') + '">' + kick + h1 + (pg.sub ? '<p>' + e(pg.sub) + '</p>' : '') + '</div><div class="body' + (pg.design === 'practice' ? ' prac' : '') + '">' + B() + '</div>';
    var set = pg.set && !cx.print ? '<nav class="set" aria-label="同じ層の項目">' + pg.set.map(function (id) { var t = R.D.toc[g.base].filter(function (x) { return x.id === id; })[0]; return '<a href="' + cx.href(id) + '"' + (id === pg.id ? ' aria-current="page"' : '') + '>' + e(t.label.split('｜')[0]) + '</a>'; }).join('') + '</nav>' : '';
    return top + '<div class="body">' + set + B() + '</div>';
  }
  // 選んでいる人物（P26〜P28）。見出し・紋章・しおりの名前は、すべてこの値から決める
  R.sel = function (pg, cx) { var i = pg.blocks.findIndex(function (b) { return b.t === 'people'; }); if (i < 0) return null; var it = pg.blocks[i].items, n = R.get('ui', {})[cx.route + '#' + i] || 0; if (!it[n]) n = 0; return { i: i, n: n, id: it[n].id, name: R.D.chars[it[n].id].n, rank: it[n].rank }; };
  R.short = function (pg, cx) { var s = R.sel(pg, cx); return s ? (pg.whoShort || '{n}との比較').replace('{n}', s.name) : pg.label; };
  V.nobody = function (g) { return { sys: g.p.sys, title: g.p.name, html: head('#/shelf', '私のレポート', SYS[g.p.sys] + '　／　' + g.p.name) + '<div class="body top"><h1>この記録の本文は、試作に入っていません</h1><p>' + g.r.name + '（' + g.r.code + '）' + g.r.date + ' の記録は、本棚と購入の動きを確かめるための架空の例です。点数を作っていないため、本文は表示しません。</p><p class="act"><a class="btn" href="#/shelf">本棚へ戻る</a></p></div>' }; };
  R.SYS = SYS; R.headBar = head;
  V.home = function () { var row = function (h, t, s) { return '<li><a href="' + h + '"><b>' + t + '</b><small>' + s + '</small></a></li>'; };
    return { sys: 'eti', title: '新版レポートのデモ', html: '<div class="body top home"><p class="kick">デモ・請求なし</p><h1>新版レポートの試作</h1><p>架空の二つの結果で、見本から購入後の本文までを試せます。今のサイトとは、つながっていません。</p><h2>購入の前</h2><ul class="hm">' + row('#/samples/eti', '元素診断の見本', '解析レポート　全6章') + row('#/samples/dti', '邪眼診断の見本', '解析レポート　全6章') + row('#/samples/eti-complete', '元素診断・完全解析の見本', '46頁のうち9頁') + row('#/samples/dti-complete', '邪眼診断・DIPPERの見本', '23頁のうち7頁') + row('#/compare/eti', '元素診断の商品を比べる', '解析レポートと完全解析') + row('#/compare/dti', '邪眼診断の商品を比べる', '解析レポートとDIPPER') + '</ul><h2>購入のあと</h2><ul class="hm">' + row('#/shelf', '私のレポート', '本棚としおり') + '</ul><p class="act"><button type="button" class="btn sub" data-act="all">4冊とも購入済みにして、本棚を開く</button></p></div>' }; };
})(RRN);

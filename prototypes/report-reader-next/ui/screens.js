/* 画面：見本・比較・記録の選択・確認・本棚・本文・印刷 */
(function (R) {
  'use strict';
  var e = R.esc, rich = R.rich, icon = R.icon, orbit = R.orbit, G = R.PRODUCTS, V = {};
  R.view = V;
  var SYS = { eti: '元素診断', dti: '邪眼診断' };
  var yen = function (p) { return p.price ? '¥' + p.price + '（税込・仮）' : '価格未設定'; };
  var head = function (back, label, right) { return '<div class="hd"><a class="bk" href="' + back + '"><i aria-hidden="true">‹</i>' + e(label) + '</a><span>' + e(right) + '</span></div>'; };
  var hero = function (h, lake) { return '<div class="hero' + (lake ? ' lake' : '') + '">' + h + '</div>'; };
  var target = function (r) { return '<p class="tg">購入対象　<b>' + e(r.name) + '</b>　·　' + r.date + ' の記録</p>'; };
  // 本人の状態から、購入まわりの操作を一つに決める（見本の型と、本人の記録は常に別の区画に出す）
  function buyBox(sys, prod, opt) {
    var s = R.scen(), rs = R.records(sys), r = R.current(sys), p = G[prod], h = '';
    opt = opt || {};
    if (s === 'none') h = '<p class="tg">あなたの診断記録は、まだありません。</p><a class="btn" href="#/diagnose/' + sys + '">無料で診断する</a>';
    else if (s === 'checking') h = '<p class="tg">購入の状態を確認できていません。確認できるまで、購入の操作は出しません。</p><button type="button" class="btn sub" data-act="recheck">再確認</button>';
    else if (!r) h = '<p class="tg">記録が' + rs.length + '件あります。どの記録で読むかを選んでください。</p><a class="btn" href="#/pick/' + prod + '">対象の記録を選ぶ</a>';
    else if (R.owns(r.id, prod)) { var ps = R.pos(R.key(r.id, prod)); h = target(r).replace('購入対象', '購入済み') + '<a class="btn" href="' + readHref(r.id, prod) + '">' + (ps ? '続きから読む' : '読む') + '<i aria-hidden="true">›</i></a>'; }
    else h = target(r) + (rs.length > 1 ? '<p class="tg"><a href="#/pick/' + prod + '">別の記録に変える</a></p>' : '') + '<a class="btn" href="#/confirm/' + prod + '"><span>購入内容を確認する</span><span class="yen">' + yen(p) + '</span></a>';
    return '<section class="buy" aria-label="あなたの記録"><small class="own">あなたの記録</small>' + h + '</section>';
  }
  var readHref = R.readHref = function (rec, prod) { var ps = R.pos(R.key(rec, prod)), first = G[prod].kind === 'complete' ? 'p01' : 'c1'; return '#/read/' + prod + '/' + (ps ? ps.sec : first) + '/' + rec + (ps ? '/keep' : ''); };

  var SAMPLE = {
    eti: { icon: 'eti:anemo-16', who: 'イファ', sub: '同調者との一致度　75%', q: '水のあなたが、風のイファに似ているのはなぜ？', a: '共通するのは、立場が違っても公平に接したい気持ち。意見が割れたとき、間に入って話をまとめる傾向は、イファのほうが強く表れます。', k: '気質・行動・価値観の20軸と、124人から選ばれた4人との共通点と違い。' },
    dti: { icon: 'dti:capitano', who: 'カピターノ', sub: '縋望者との一致度　64%', q: '心配が続くあなたと、冷静な隊長に共通するものは？', a: '返事を待つ間の不安と、怒りを相手に向けることは別です。隊長との接点は、対立しても、その勢いで行動しにくいところにあります。', k: '12特性の得点と、3人のファトゥスにどんな反応が重なるかを読み解きます。' }
  };
  V.samples = function (a) {
    var m = a[0].match(/^(eti|dti)(-complete)?$/); if (!m) return null; if (m[2]) return completeSample(m[1]);
    var s = m[1], x = SAMPLE[s], prod = s + '-standard', t = R.D.toc[prod];
    return { sys: s, title: SYS[s] + '　解析レポートの見本', html: head('#/', '診断結果', SYS[s] + '　／　見本') +
      hero(orbit(icon(x.icon, '', x.who)) + '<p class="big">' + x.who + '</p><p class="gold">' + x.sub + '</p>', 1) +
      '<div class="body"><p class="kick">解析レポート　／　架空の回答例</p><h1>' + x.q + '</h1><p>' + x.a + '</p>' +
      '<section class="panel"><h2>自分のレポートで読めること</h2><p>' + x.k + '</p></section>' +
      '<p class="center"><a class="tl1" href="#/read/sample-' + s + '/c1">見本の全6章を読む<i aria-hidden="true">›</i></a></p>' +
      '<ol class="toc6">' + t.map(function (c) { return '<li><a href="#/read/sample-' + s + '/' + c.id + '"><i>' + c.n + '</i><span><small>' + e(c.label) + '</small>' + e(c.head) + '</span></a></li>'; }).join('') + '</ol>' +
      buyBox(s, prod) + '<p class="center"><a class="tl1" href="#/compare/' + s + '">完全解析との違いを見る<i aria-hidden="true">›</i></a></p>' + fine(s) + '</div>' };
  };
  var fine = function (s) { return '<p class="fine">' + (s === 'dti' ? '独自の50問で作った、自己理解のための読み物です。医療診断ではありません。人の回答による信頼性・妥当性の検証は、まだ行っていません。' : 'ETI独自の設問による、自己理解のための読み物です。医療診断ではなく、能力や将来を示すものでもありません。') + '</p>'; };
  function tocList(prod, sample) { var ex = sample ? R.D.extract[prod.slice(0, 3)] : null, g = '', h = ''; R.D.toc[prod].forEach(function (p) { if (p.group && p.group !== g) { h += (g ? '</ol>' : '') + '<h3>' + e(p.group) + '</h3><ol>'; g = p.group; } var ok = !ex || ex.indexOf(p.id) >= 0, t = '<i>P' + String(p.n).padStart(2, '0') + '</i><span>' + e(p.label) + '</span>'; h += '<li>' + (ok && sample ? '<a href="#/read/' + sample + '/' + p.id + '">' + t + '<em>見本で読める</em></a>' : '<span class="off">' + t + '</span>') + '</li>'; }); return '<div class="tocl">' + h + '</ol></div>'; }
  function completeSample(s) {
    var prod = s + '-complete', sm = 'sample-' + prod, ex = R.D.extract[s].length, n = G[prod].count, cx = { can: function (t) { return R.D.extract[s].indexOf(t) >= 0; }, href: function (t) { return '#/read/' + sm + '/' + t; }, book: {} };
    var top = s === 'eti' ? hero(orbit(icon('eti:anemo-16', '', 'イファ')) + '<p class="big">イファ</p><p class="gold">今の1位　·　山谷の1位　·　目標の5位</p>', 1) + '<div class="body"><p class="kick">完全解析　／　架空の回答例</p><h1>今の一位と、目標の一位は、違う人だった</h1><p>同じ同調者の結果を、三つの視点で比べます。今の近さと、山谷の形では、イファが先頭。選んだ目標「理解したことを、少し早く外へ示す」に近づけると、先頭はシャルロットに替わります。</p><div class="goal">' + icon('eti:cryo-16', 'gi') + '<div><h2>目標に近いのはシャルロット</h2><p>整理しきる前に、今の見立てを一言だけ話す。その行動を、一つだけ借ります。</p></div></div><p class="act"><a class="btn sub" href="' + cx.href('p26') + '">イファの三つの順位を読む<i aria-hidden="true">›</i></a></p>'
      : '<div class="phead lake"><p class="kick">完全解析 DIPPER　／　架空の回答例</p><h1>返事が来ない夜に</h1><p>いま起きていることを、三つに分けてみる。</p></div><div class="body">' + R.blocks([{ t: 'form', k: '記入例', items: [['起きたこと', '今夜の約束について、まだ返事がない。'], ['頭に浮かんだこと', 'もしかして、避けられているのかな。'], ['試してみる一言', '「今夜は何時ごろなら遊べそう？」']] }], cx) + '<p class="act"><a class="btn sub" href="' + cx.href('p19') + '">この頁の続きを読む<i aria-hidden="true">›</i></a></p>';
    return { sys: s, title: SYS[s] + '　完全解析の見本', html: head('#/samples/' + s, '通常版の見本', SYS[s] + '　／　完全解析の見本') + top +
      '<h2>見本で読める' + ex + '頁</h2><p>全' + n + '頁のうち、次の' + ex + '頁を最後まで読めます。ほかの頁は、題名だけを載せています。</p>' + tocList(prod, sm) + buyBox(s, prod) + '<p class="center"><a class="tl1" href="#/compare/' + s + '">解析レポートとの違いを見る<i aria-hidden="true">›</i></a></p>' + fine(s) + '</div>' };
  }
  var CMP = {
    eti: [['こんな疑問に', '今の自分は、どんな人だろう', '今の自分から、どこへ動けるだろう'], ['人物の範囲', '近い4人との共通点と違い', '三つの視点で各10枠。同じ人が重なって現れます'], ['実践できること', '試す一言を一つ', '借りる行動、7日間の観察、振り返りの三行'], ['含まれないもの', '三つの視点の順位、目標、辞典', '解析レポートの6章は含みません（別売り）']],
    dti: [['こんな疑問に', '自分は、どんなときに揺れるのだろう', '揺れたとき、何から始めればいいだろう'], ['人物の範囲', '近い3人との共通点と違い', '11人との近さと、上位3人のくわしい比較'], ['実践できること', '試す一言を一つ', '書き分ける三枚、振り返り、読み直し'], ['含まれないもの', '七つの邪眼の順位、11人の順位、辞典', '解析レポートの6章は含みません（別売り）']]
  };
  V.compare = function (a) { var s = a[0]; if (!CMP[s]) return null; var st = G[s + '-standard'], co = G[s + '-complete'], rows = CMP[s].slice(0, 3).concat([['税込の金額', '¥1,000（仮の金額）', '未設定']], CMP[s].slice(3)), r = R.current(s);
    return { sys: s, title: '商品のちがい', html: head('#/samples/' + s, '見本', SYS[s] + '　／　比較') + '<div class="body top"><p class="kick">' + SYS[s] + '</p><h1>はじめて読むなら、解析レポートから</h1><p>解析レポートは、結果の全体を6章で読む本です。完全解析は、順位と比較と実践を' + co.count + '頁で読む、別の本です。</p>' +
      '<div class="cmp" role="table" aria-label="商品の比較"><div role="row" class="ch"><span role="columnheader">' + st.name + '<small>全6章</small></span><span role="columnheader">' + co.name + '<small>全' + co.count + '頁</small></span></div>' + rows.map(function (x) { return '<div role="row"><b role="rowheader">' + x[0] + '</b><span role="cell">' + x[1] + '</span><span role="cell">' + x[2] + '</span></div>'; }).join('') + '</div>' +
      '<p class="fine">型の名前や、いちばん近い人物、元素の結果は、無料の診断結果でも見られます。</p>' +
      '<h2>解析レポート</h2><p class="center"><a class="tl1" href="#/samples/' + s + '">見本を読む<i aria-hidden="true">›</i></a></p>' + buyBox(s, s + '-standard') + '<h2>' + co.name + '</h2><p class="center"><a class="tl1" href="#/samples/' + s + '-complete">見本の' + R.D.extract[s].length + '頁を読む<i aria-hidden="true">›</i></a></p>' + buyBox(s, s + '-complete') + '</div>' }; void r; };
  V.pick = function (a) { var p = G[a[0]]; if (!p) return null; var rs = R.records(p.sys), c = R.current(p.sys); if (!rs.length) return V.diagnose([p.sys]);
    return { sys: p.sys, title: '対象の記録を選ぶ', html: head('#/samples/' + p.sys, '見本', SYS[p.sys] + '　／　記録') + '<div class="body top"><h1>どの記録で読みますか</h1><p>' + p.name + 'は、選んだ記録の点数で作られます。別の記録の分は含みません。</p><ul class="recs">' + rs.map(function (r) { var own = R.owns(r.id, a[0]); return '<li><button type="button" data-act="rec" data-rec="' + r.id + '" data-prod="' + a[0] + '" aria-pressed="' + (c && c.id === r.id) + '">' + icon(r.icon, 'ri') + '<span><b>' + r.name + '</b><small>' + r.code + '　·　' + r.parts + '</small><small>' + r.date + ' の診断</small></span><em>' + (own ? '購入済み' : '選ぶ') + '</em></button></li>'; }).join('') + '</ul></div>' }; };
  V.confirm = function (a) { var p = G[a[0]]; if (!p) return null; var s = R.scen(), r = R.current(p.sys); if (s === 'none') return V.diagnose([p.sys]); if (!r) return V.pick(a); if (s === 'checking' || R.owns(r.id, a[0])) return { sys: p.sys, title: '購入の状態', html: head('#/samples/' + p.sys, '見本', '購入内容の確認') + '<div class="body top"><h1>' + (s === 'checking' ? '購入の状態を確認できていません' : 'この記録の分は、購入済みです') + '</h1>' + buyBox(p.sys, a[0]) + '</div>' };
    var c = p.kind === 'complete', other = c ? '解析レポート（全6章）' : '完全解析（全' + G[p.sys + '-complete'].count + '頁）';
    return { sys: p.sys, title: '購入内容の確認', html: head(p.kind === 'complete' ? '#/compare/' + p.sys : '#/samples/' + p.sys, '戻る', '購入内容の確認') + '<div class="body top"><p class="kick">デモ・請求なし</p><h1>この内容でよろしいですか</h1>' +
      R.KV([['診断の記録', r.name + '（' + r.code + '）\n' + r.date + ' の' + SYS[p.sys]], ['商品', SYS[p.sys] + '　' + p.name], ['含まれるもの', c ? '全' + p.count + '頁。順位、人物比較、実践の頁、辞典' : '全6章。' + (p.sys === 'eti' ? '20軸の点数と、近い4人' : '12特性の点数と、近い3人')], ['含まれないもの', other + '。ほかの日の診断記録の分'], ['合計（税込）', p.price ? '¥' + p.price + '　※仮の金額です' : '未設定　※価格が決まるまで販売しません']]) +
      '<div class="err" role="alert" id="err"></div><p class="act"><button type="button" class="btn" data-act="buy" data-prod="' + a[0] + '" data-rec="' + r.id + '">デモで購入後を確認</button></p><p class="fine">この試作では、お金の支払いも、外部への送信も行いません。</p><p class="center"><a class="tl1" href="' + (R.records(p.sys).length > 1 ? '#/pick/' + a[0] : '#/samples/' + p.sys) + '">' + (R.records(p.sys).length > 1 ? '記録を選び直す' : '見本に戻る') + '</a></p></div>' }; };
  V.diagnose = function (a) { var s = a[0] === 'dti' ? 'dti' : 'eti'; return { sys: s, title: '無料で診断する', html: head('#/samples/' + s, '見本', SYS[s]) + '<div class="body top"><p class="kick">デモの説明</p><h1>ここから、無料の診断が始まります</h1><p>この試作に、診断の画面は入っていません。診断を終えた状態は、上の「デモの状態」から選べます。</p><p class="act"><button type="button" class="btn" data-act="scen" data-scen="diagnosed">診断を終えた状態にする</button></p></div>' }; };
  V.shelf = function () { var s = R.scen(); if (s === 'error' && R.get('fail', true)) return { sys: 'eti', title: '私のレポート', html: head('#/', 'スターコネクト', '本人のみ') + '<div class="body top"><h1>私のレポート</h1><div class="err on" role="alert"><p>本棚を読み込めませんでした。レポートがなくなったわけではありません。</p></div><p class="act"><button type="button" class="btn" data-act="retry">もう一度読み込む</button></p></div>' };
    if (s === 'checking') return { sys: 'eti', title: '私のレポート', html: head('#/', 'スターコネクト', '本人のみ') + '<div class="body top"><h1>私のレポート</h1><p>購入の状態を確認できていません。確認できるまで、レポートは開けません。</p><p class="act"><button type="button" class="btn" data-act="recheck">再確認</button></p></div>' };
    var bs = R.owned().map(function (k) { var x = k.split(':'); return { k: k, r: R.record(x[0]), prod: x[1] }; }).sort(function (a, b) { return a.r.date < b.r.date ? 1 : a.r.date > b.r.date ? -1 : a.r.sys < b.r.sys ? 1 : a.r.sys > b.r.sys ? -1 : 0; }), dates = [];
    bs.forEach(function (b) { if (dates.indexOf(b.r.date) < 0) dates.push(b.r.date); });
    var card = function (b) { var p = G[b.prod], t = R.D.toc[b.prod], ps = R.pos(b.k), i = ps ? t.findIndex(function (x) { return x.id === ps.sec; }) : -1, pc = i < 0 ? 0 : Math.round((i + 1) / t.length * 100);
      return '<li><a class="book ' + b.r.sys + '" href="' + readHref(b.r.id, b.prod) + '"><span class="bt"><small>' + SYS[b.r.sys] + '　／　' + p.name + '</small><b>' + b.r.name + '</b><em>' + b.r.code + '　·　' + b.r.parts + '</em></span>' + orbit(icon(b.r.icon, ''), 'sm') + '<span class="pg" aria-hidden="true"><i style="--w:' + pc + '%"></i></span><span class="bl"><span>' + (i < 0 ? 'まだ開いていません' : (p.unit === '章' ? '第' + t[i].n + '章' : 'P' + String(t[i].n).padStart(2, '0')) + '　' + e(t[i].label)) + '</span><span class="go">' + (i < 0 ? '最初から読む' : '続きへ') + ' ›</span></span></a></li>'; };
    var mk = R.marks().filter(function (m) { return bs.some(function (b) { return b.k === m.k; }); });
    return { sys: 'eti', title: '私のレポート', html: head('#/', 'スターコネクト', '本人のみ') + '<div class="body top shelf"><h1>私のレポート</h1>' + (bs.length ? dates.map(function (d) { return '<h2 class="dt">' + d.replace(/^(\d+)\.(\d+)\.(\d+)$/, function (_, y, m, x) { return y + '年' + (+m) + '月' + (+x) + '日'; }) + 'の記録</h2><ul class="books">' + bs.filter(function (b) { return b.r.date === d; }).map(card).join('') + '</ul>'; }).join('') + '<p class="fine">線は、最後に開いた位置を示しています。</p>' : '<p>まだ本がありません。' + (R.records().length ? '診断の記録から、見本を読めます。' : '') + '</p>' + (R.records().length ? '<ul class="recs">' + R.records().map(function (r) { return '<li><a href="#/samples/' + r.sys + '" data-setrec="' + r.id + '">' + icon(r.icon, 'ri') + '<span><b>' + r.name + '</b><small>' + r.code + '　·　' + r.parts + '</small><small>' + r.date + ' の診断</small></span><em>見本を読む</em></a></li>'; }).join('') + '</ul>' : '<p class="act"><a class="btn" href="#/diagnose/eti">無料で診断する</a></p>')) +
      '<h2>しおり</h2>' + (mk.length ? '<ul class="marks">' + mk.map(function (m) { var x = m.k.split(':'), p = G[x[1]], t = R.D.toc[x[1]].filter(function (q) { return q.id === m.sec; })[0]; return '<li><a class="' + p.sys + '" href="#/read/' + x[1] + '/' + m.sec + '/' + x[0] + '/mark">' + icon(R.markIcon(x[1], m.sec, R.record(x[0])), 'mi') + '<span><small>' + SYS[p.sys] + '　' + p.name + '　' + R.record(x[0]).date + '</small><b>' + e(m.title) + '</b></span><em>' + (p.unit === '章' ? '第' + t.n + '章' : 'P' + String(t.n).padStart(2, '0')) + '　›</em></a></li>'; }).join('') + '</ul>' : '<p>本文の下にある「しおり」で、読み返したい頁を残せます。</p>') + '<p class="fine">この試作のしおりと位置は、ページを閉じると消えます。</p></div>' }; };
  R.markIcon = function (prod, sec, r) { var m = { 'eti-complete': { p26: 'eti:anemo-16', p27: 'eti:anemo-16', p28: 'eti:cryo-16', p13: 'el:hydro', p14: 'el:anemo', p15: 'el:electro', p16: 'wp:sword', p17: 'wp:polearm', p18: 'wp:bow', p19: 'rg:fontaine', p20: 'rg:sumeru', p21: 'rg:snezhnaya' }, 'dti-complete': { p09: 'cr:hydro', p10: 'cr:dendro', p11: 'cr:geo', p12: 'ph:SEP', p13: 'ph:ANX', p14: 'ph:PRF', p06: 'dti:capitano', p16: 'dti:capitano' }, 'eti-standard': { c5: 'eti:anemo-16' }, 'dti-standard': { c5: 'dti:capitano' } }; return (m[prod] || {})[sec] || r.icon; };

  // 本文を開く権利の判定。見本は指定した抜粋だけ、本人の本は購入済みの記録だけ
  R.gate = function (prod, sec, rec) {
    var sm = prod.indexOf('sample-') === 0, base = sm ? prod.replace('sample-', '') : prod; if (sm && !G[base]) base += '-standard'; var p = G[base]; if (!p) return { no: 'none' };
    var t = R.D.toc[base].filter(function (x) { return x.id === sec; })[0]; if (!t) return { no: 'none' };
    if (sm) { if (p.kind === 'complete' && R.D.extract[p.sys].indexOf(sec) < 0) return { no: 'extract', base: base, p: p }; return { sample: true, base: base, p: p, t: t }; }
    if (R.scen() === 'checking') return { no: 'checking', base: base, p: p };
    var r = R.record(rec || (R.current(p.sys) || {}).id); if (!r || r.sys !== p.sys || !R.owns(r.id, prod)) return { no: 'own', base: base, p: p };
    return { sample: false, base: base, p: p, t: t, r: r, k: R.key(r.id, prod), nobody: !r.body };
  };
  V.blocked = function (g) { var s = g.p ? g.p.sys : 'eti', m = { none: ['この頁は見つかりません', '見本か本棚から、開き直してください。'], extract: ['この頁は、見本に入っていません', '見本で読める頁は、一覧にまとめています。'], own: ['この本は、まだ購入していません', 'ここから本文は開けません。見本は、購入前でも読めます。'], checking: ['購入の状態を確認できていません', '確認できるまで、本文は開けません。'] }[g.no];
    return { sys: s, title: m[0], html: head('#/shelf', '私のレポート', SYS[s]) + '<div class="body top"><h1>' + m[0] + '</h1><p>' + m[1] + '</p><p class="act">' + (g.no === 'checking' ? '<button type="button" class="btn" data-act="recheck">再確認</button>' : '<a class="btn" href="#/samples/' + s + (g.no === 'extract' ? '-complete' : '') + '">見本を見る</a>') + '</p></div>' }; };
  R.cx = function (g, prod, rec, book, print) { return { prod: g.base, book: book, sample: g.sample, print: print, route: prod + '/' + (g.t ? g.t.id : '') + '/' + (rec || ''),
    can: function (to) { return to === 'toc' ? !print : !g.sample || g.p.kind !== 'complete' || R.D.extract[g.p.sys].indexOf(to) >= 0; }, href: function (to) { return to === 'toc' ? '#toc' : '#/read/' + prod + '/' + to + (rec ? '/' + rec : ''); }, title: function (to) { return R.D.toc[g.base].filter(function (x) { return x.id === to; })[0].head; } }; };
  // 一頁分。本文画面と印刷で同じものを使う
  R.page = function (pg, cx, g) {
    var c = g.p.kind === 'complete', no = c ? pg.n + ' ／ ' + g.p.count : '第' + pg.n + '章', H = cx.print ? 'h2' : 'h1', b = pg.blocks, pre = '', door = c ? R.D.toc[g.base].filter(function (x) { return x.group === pg.group; })[0].id === pg.id : true, h1 = '<' + H + ' class="pt1" id="pt-' + pg.id + '">' + rich(pg.head) + '</' + H + '>', kick = '<p class="kick"><span>' + no + '</span>　' + e(c ? pg.label : pg.kicker || pg.label) + '</p>', top;
    if (pg.id === 'p26' && c && g.p.sys === 'eti') { top = hero(kick + orbit(icon('eti:anemo-16', '', 'イファ')) + '<p class="big">イファ</p><p class="sub">風　·　法器　·　ナタ</p>', 1); pre = R.blocks([b[0]], cx, 'h'); b = b.slice(1); return top + '<div class="body">' + pre + h1 + R.blocks(b, cx) + '</div>'; }
    if (pg.hero && pg.hero.big) top = hero(kick + orbit(icon(pg.hero.icon, '')) + (pg.design === 'combo' || (pg.hero && pg.hero.big === pg.head) ? '<' + H + ' class="big">' + rich(pg.hero.big) + '</' + H + '>' : '<p class="big">' + rich(pg.hero.big) + '</p>') + (pg.hero.sub ? '<p class="sub">' + e(pg.hero.sub) + '</p>' : ''), door);
    else if (pg.hero) top = hero(kick + orbit(icon(pg.hero.icon, '')) + '<p class="gold">' + e(pg.hero.rank) + '　' + pg.hero.score + '点</p>', door);
    else if (pg.pair) top = hero(kick + '<div class="pair">' + pg.pair.map(function (x) { return '<span>' + icon(x.icon, '') + '<b>' + e(x.n) + '</b></span>'; }).join('<i aria-hidden="true">×</i>') + '</div><p class="sub">' + rich(pg.link) + '</p>', door);
    else return '<div class="phead' + (door || pg.design ? ' lake' : '') + '">' + kick + h1 + (pg.sub ? '<p>' + e(pg.sub) + '</p>' : '') + '</div><div class="body' + (pg.design === 'practice' ? ' prac' : '') + '">' + R.blocks(b, cx) + '</div>';
    var set = pg.set && !cx.print ? '<nav class="set" aria-label="同じ層の項目">' + pg.set.map(function (id) { var t = R.D.toc[g.base].filter(function (x) { return x.id === id; })[0]; return '<a href="' + cx.href(id) + '"' + (id === pg.id ? ' aria-current="page"' : '') + '>' + e(t.label.replace('不安と付き合う', '不安')) + '</a>'; }).join('') + '</nav>' : '';
    return top + '<div class="body">' + set + (pg.design === 'combo' || (pg.hero && pg.hero.big === pg.head) ? '' : h1) + R.blocks(b, cx) + '</div>';
  };
  V.nobody = function (g) { return { sys: g.p.sys, title: g.p.name, html: head('#/shelf', '私のレポート', SYS[g.p.sys] + '　／　' + g.p.name) + '<div class="body top"><h1>この記録の本文は、試作に入っていません</h1><p>' + g.r.name + '（' + g.r.code + '）' + g.r.date + ' の記録は、本棚と購入の動きを確かめるための架空の例です。点数を作っていないため、本文は表示しません。</p><p class="act"><a class="btn" href="#/shelf">本棚へ戻る</a></p></div>' }; };
  R.SYS = SYS; R.headBar = head;
  V.home = function () { var row = function (h, t, s) { return '<li><a href="' + h + '"><b>' + t + '</b><small>' + s + '</small></a></li>'; };
    return { sys: 'eti', title: '新版レポートのデモ', html: '<div class="body top home"><p class="kick">デモ・請求なし</p><h1>新版レポートの試作</h1><p>架空の二つの結果で、見本から購入後の本文までを試せます。今のサイトとは、つながっていません。</p><h2>購入の前</h2><ul class="hm">' + row('#/samples/eti', '元素診断の見本', '解析レポート　全6章') + row('#/samples/dti', '邪眼診断の見本', '解析レポート　全6章') + row('#/samples/eti-complete', '元素診断・完全解析の見本', '46頁のうち9頁') + row('#/samples/dti-complete', '邪眼診断・DIPPERの見本', '23頁のうち7頁') + row('#/compare/eti', '元素診断の商品を比べる', '解析レポートと完全解析') + row('#/compare/dti', '邪眼診断の商品を比べる', '解析レポートとDIPPER') + '</ul><h2>購入のあと</h2><ul class="hm">' + row('#/shelf', '私のレポート', '本棚としおり') + '</ul><p class="act"><button type="button" class="btn sub" data-act="all">4冊とも購入済みにして、本棚を開く</button></p></div>' }; };
})(RRN);

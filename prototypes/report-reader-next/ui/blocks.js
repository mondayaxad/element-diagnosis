/* 部品データを画面にする。点数・グラフ・文字は、すべて RRN.D.scores の同じ値から描く */
(function (R) {
  'use strict';
  var esc = R.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var rich = R.rich = function (s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>'); };
  var img = R.img = function (src, cls, alt) { return '<img class="' + (cls || '') + '" src="' + R.asset('assets/' + src) + '" alt="' + esc(alt || '') + '" loading="lazy" decoding="async">'; };
  R.asset = function (p) { return (window.RRN_INLINE && window.RRN_INLINE[p]) || p; };
  // アイコンの指定は「種類:ID」。人物は対応表の安定ID（eti: / dti:）だけを使う
  var icon = R.icon = function (id, cls, alt) {
    if (!id) return ''; var m = id.split(':'), k = m[0], v = m[1], s;
    if (k === 'dti' || k === 'eti') { var c = R.D.chars[id]; if (!c) return '<span class="noimg ' + (cls || '') + '"></span>'; s = c.img; }
    else s = k === 'ph' ? 'phase/' + v + '.webp' : k + '/' + v + '.webp';
    return img(s, cls, alt);
  };
  R.orbit = function (ic, size) { return '<div class="orbit ' + (size || '') + '"><svg viewBox="0 0 152 152" aria-hidden="true"><circle cx="76" cy="76" r="72"/><circle class="d" cx="76" cy="76" r="65"/>' + [0, 45, 90, 135, 180, 225, 270, 315].map(function (a, i) { var r = i % 2 ? 1.8 : 3.4, x = 76 + 72 * Math.cos(a * Math.PI / 180), y = 76 + 72 * Math.sin(a * Math.PI / 180); return '<path d="M' + x + ' ' + (y - r) + 'l' + r + ' ' + r + 'l-' + r + ' ' + r + 'l-' + r + ' -' + r + 'z"/>'; }).join('') + '</svg><span class="em">' + ic + '</span></div>'; };
  var S = R.score = function (a) { var s = R.D.scores; var v = a in s.eti ? s.eti[a] : s.dti[a]; return typeof v === 'number' && isFinite(v) ? v : null; };
  var band = R.band = function (v) { return v === null ? '記録なし' : v >= 60 ? 'はっきり' : v <= 40 ? '控えめ' : '中間'; };
  var nm = function (a, cx) { var x = R.D.axes[a]; return cx.prod && /complete/.test(cx.prod) && x.f ? x.f : x.n; };
  var bar = R.bar = function (v, from) { return '<span class="bar" aria-hidden="true">' + (v === null ? '' : (from != null ? '<i class="gh" style="--w:' + v + '%"></i><i style="--w:' + from + '%"></i>' : '<i style="--w:' + v + '%"></i>')) + '</span>'; };
  function axes(b, cx) {
    var h = '<ul class="axes">' + b.keys.map(function (a) { var x = R.D.axes[a], v = S(a), g = R.D.short[a];
      return '<li style="--c:' + x.c + '"><button type="button" class="ax" data-dict="' + a + '" aria-haspopup="dialog">' + img(x.img, 'ai') + '<span class="an">' + esc(nm(a, cx)) + (b.core && b.core.indexOf(a) >= 0 ? '<em>核</em>' : '') + '</span>' + bar(v) + '<span class="av">' + (v === null ? '記録なし' : v + '<small>点</small>') + '</span></button>' + (b.ends && g && g.lo ? '<div class="ends"><span>' + esc(g.lo) + '</span><span>' + esc(g.hi) + '</span></div>' : '') + '</li>'; }).join('') + '</ul>';
    return (b.k ? '<h3>' + esc(b.k) + '</h3>' : '') + h;
  }
  var link = function (to, inner, cx, cls) { var ok = cx.can(to); return ok ? '<a class="' + cls + '" href="' + cx.href(to) + '">' + inner + '</a>' : '<span class="' + cls + ' off">' + inner + '<small class="lk">完全版に収録</small></span>'; };
  var LENS = { mirror: ['今のあなた', 'MIRROR', 'p07'], hidden: ['得点の山と谷', 'HIDDEN SHAPE', 'p08'], mentor: ['選んだ目標', 'MENTOR', 'p09'] };
  R.LENS = LENS;
  function lens3(id, cx) { var p = (cx.book.people || {})[id]; if (!p) return ''; return '<ul class="lens3">' + Object.keys(LENS).map(function (k) { var l = LENS[k], r = p.ranks[k]; return '<li>' + link(l[2], '<span>' + l[0] + '</span><em>' + l[1] + '</em><b>' + (r ? r + '<small>位</small>' : '<small>十位の外</small>') + '</b>', cx, 'lr') + '</li>'; }).join('') + '</ul>'; }
  var sel = function (cx, i) { return R.get('ui', {})[cx.route + '#' + i] || 0; };
  var KV = function (items) { return '<dl class="kv">' + items.map(function (x) { return '<div><dt>' + rich(x[0]) + '</dt><dd>' + rich(x[1]) + '</dd></div>'; }).join('') + '</dl>'; };
  // 切り替え：選んだものだけを出す。印刷では全部を並べる
  function tabs(items, cx, i, cls) {
    if (cx.print) return items.map(function (t) { return '<section class="pt"><h3>' + esc(t.k) + '</h3>' + t.html + '</section>'; }).join('');
    var n = Math.min(sel(cx, i), items.length - 1);
    return '<div class="tabs ' + (cls || '') + '" data-tabs="' + i + '"><div role="tablist" class="tl">' + items.map(function (t, j) { return '<button type="button" role="tab" id="t' + i + '-' + j + '" aria-controls="tp' + i + '-' + j + '" aria-selected="' + (j === n) + '"' + (j === n ? '' : ' tabindex="-1"') + '>' + (t.icon || '') + '<span>' + esc(t.k) + '</span></button>'; }).join('') + '</div>' + items.map(function (t, j) { return '<div role="tabpanel" id="tp' + i + '-' + j + '" aria-labelledby="t' + i + '-' + j + '"' + (j === n ? '' : ' hidden') + '>' + t.html + '</div>'; }).join('') + '</div>';
  }
  var P = (x) => x; void P;
  function dictBody(a, cx) { var g = (cx.book && cx.book.gloss && cx.book.gloss[a]) || null, x = R.D.axes[a], v = S(a), s = R.D.short[a];
    var h = '<div class="dv" style="--c:' + x.c + '">' + bar(v) + '<b class="av">' + (v === null ? '記録なし' : v + '<small>点</small>') + '</b><span class="bd">' + band(v) + '</span></div><p>' + rich(g ? g.def : s.def) + '</p>';
    if (g) h += KV(g.rows) + '<div class="nt"><b>誤解しやすい点</b><p>' + rich(g.warn) + '</p></div>' + (g.scene ? '<div class="ask"><b>考える場面</b><p>' + rich(g.scene) + '</p></div>' : '');
    else if (s.lo) h += KV([['点が低い側', s.lo], ['点が高い側', s.hi]]);
    return h; }
  R.dictBody = dictBody;
  var T = {
    lead: function (b) { return '<p class="lead">' + rich(b.x) + '</p>'; },
    p: function (b) { return '<p' + (b.c ? ' class="' + b.c + '"' : '') + '>' + rich(b.x) + '</p>'; },
    h: function (b) { return '<h2>' + rich(b.x) + '</h2>'; },
    q: function (b) { return '<blockquote>' + rich(b.x) + '</blockquote>'; },
    ask: function (b) { return '<div class="ask"><b>' + esc(b.k) + '</b><p>' + rich(b.x) + '</p></div>'; },
    scene: function (b) { return '<div class="scene"><b>' + esc(b.k) + '</b><p>' + rich(b.x) + '</p></div>'; },
    note: function (b) { return '<div class="nt">' + (b.k ? '<b>' + esc(b.k) + '</b>' : '') + '<p>' + rich(b.x) + '</p></div>'; },
    ev: function (b) { return b.x ? '<p class="ev">' + rich(b.x) + '</p>' : ''; },
    gap: function (b) { return '<p class="ev">' + rich(b.x) + '</p>'; },
    kv: function (b) { return KV(b.items); },
    list: function (b) { return '<ul class="li">' + b.items.map(function (x) { return '<li>' + rich(x) + '</li>'; }).join('') + '</ul>'; },
    facts: function (b) { return '<ul class="li facts">' + b.items.map(function (x) { return '<li>' + rich(x.x) + '<small>' + rich(x.ev) + '</small></li>'; }).join('') + '</ul>'; },
    uses: function (b) { return '<h3>' + rich(b.k) + '</h3>' + T.list(b); },
    steps: function (b) { return '<ol class="steps">' + b.items.map(function (x) { return '<li>' + (x.s ? '<em>' + rich(x.s) + '</em>' : '') + '<b>' + rich(x.h) + '</b><p>' + rich(x.x) + '</p>' + (x.n ? '<small>' + rich(x.n) + '</small>' : '') + '</li>'; }).join('') + '</ol>'; },
    cards: function (b) { return '<div class="cards">' + b.items.map(function (x) { return '<section><small>' + rich(x.s) + '</small><h3>' + rich(x.k) + '</h3><p class="cq">' + rich(x.h) + '</p><p>' + rich(x.x) + '</p></section>'; }).join('') + '</div>'; },
    pairs: function (b) { return '<div class="pairs">' + b.items.map(function (x) { return '<section><h3>' + rich(x.k) + '</h3><p><b>助けになる</b>' + rich(x.a) + '</p><p><b>疲れてしまう</b>' + rich(x.b) + '</p></section>'; }).join('') + '</div>'; },
    trio: function (b) { return '<ul class="trio">' + b.items.map(function (x) { return '<li>' + icon(x.icon, 'ti') + '<div><small>' + rich(x.k) + '</small><b>' + rich(x.n) + '</b><span>' + rich(x.s) + '</span></div><strong>' + x.v + '<small>' + (x.u || '点') + '</small></strong></li>'; }).join('') + '</ul>'; },
    bars: function (b) { return '<ul class="axes plain">' + b.items.map(function (x) { return '<li><div class="ax">' + icon(x[2], 'ai') + '<span class="an">' + esc(x[0]) + '</span>' + bar(x[1]) + '<span class="av">' + x[1] + '<small>点</small></span></div></li>'; }).join('') + '</ul>'; },
    rank: function (b, cx) { var row = function (x, i) { return '<li><div class="rh"><i>' + (i + 1) + '</i>' + icon(x.icon, 'ai') + '<b>' + rich(x.name || x.n) + '</b><span class="rs">' + rich(x.s) + '</span><span class="av">' + x.v + '<small>点</small></span></div>' + bar(x.v) + '<p>' + rich(x.d) + '</p></li>'; }; var a = b.items.slice(0, b.open), z = b.items.slice(b.open);
      return '<ol class="rank">' + a.map(row).join('') + '</ol>' + (z.length ? fold(z.length === 1 ? '残りの一つ' : '残りの' + z.length + '項目を見る', '<ol class="rank" start="' + (b.open + 1) + '">' + z.map(function (x, i) { return row(x, i + b.open); }).join('') + '</ol>', cx) : ''); },
    axes: axes,
    dict: function (b, cx) { return '<div class="dict">' + b.items.map(function (x) { var a = x.ax, d = a ? R.D.axes[a] : null, v = a ? S(a) : x.v;
      return '<details' + (cx.print ? ' open' : '') + (d ? ' style="--c:' + d.c + '"' : '') + '><summary>' + (d ? img(d.img, 'ai') : icon(x.icon, 'ai')) + '<b>' + esc(d ? nm(a, cx) : x.name) + '</b>' + (x.s ? '<small>' + rich(x.s) + '</small>' : '') + '<span class="av">' + v + '<small>点</small></span></summary><div>' + (a ? dictBody(a, cx) : bar(v) + '<p>' + rich(x.def) + '</p>' + KV(x.rows) + '<div class="nt"><b>誤解しやすい点</b><p>' + rich(x.warn) + '</p></div>') + '</div></details>'; }).join('') + '</div>'; },
    fold: function (b, cx, i) { return fold(b.k, R.blocks(b.blocks, cx, i), cx); },
    tabs: function (b, cx, i) { return tabs(b.items.map(function (t, j) { return { k: t.k, icon: icon(t.icon, 'xi'), html: R.blocks(t.blocks, cx, i + '-' + j) }; }), cx, i); },
    choose: function (b, cx, i) { return tabs(b.items.map(function (t) { return { k: t.k, html: '<h3>' + rich(t.h) + '</h3><p>' + rich(t.x) + '</p>' + KV([['見ること', t.o]]) }; }), cx, i, 'one'); },
    pick: function (b, cx) { return '<ul class="pick">' + b.items.map(function (x) { return '<li>' + link(x.to, icon(x.icon, 'pi') + '<span><b>' + rich(x.when) + '</b><em>' + rich(x.name) + '</em>' + (x.x ? '<small>' + rich(x.x) + '</small>' : '') + '</span>', cx, 'pk') + '</li>'; }).join('') + '</ul>'; },
    links: function (b, cx) { return '<ul class="links">' + b.items.map(function (x) { return '<li>' + link(x.to, '<small>' + rich(x.k) + '</small><b>' + rich(x.x) + '</b>', cx, 'lk1') + '</li>'; }).join('') + '</ul>'; },
    cta: function (b, cx) { return cx.print || !cx.can(b.to) ? '' : '<p class="act"><a class="btn" href="' + cx.href(b.to) + '">' + rich(b.x) + '<i aria-hidden="true">›</i></a></p>'; },
    copy: function (b, cx) { return cx.print ? T.q(b) : '<div class="copy"><p data-copytext>' + rich(b.x) + '</p><button type="button" class="btn sub" data-copy="' + esc(b.x) + '">' + esc(b.label) + '</button><p class="cs" role="status"></p></div>'; },
    form: function (b) { return '<div class="form"><small>' + esc(b.k) + '</small>' + b.items.map(function (x) { return '<section><h3>' + rich(x[0]) + '</h3><p>' + rich(x[1]) + '</p></section>'; }).join('') + '</div>'; },
    compass: function (b) { return '<div class="form compass">' + b.items.map(function (x) { return '<section><h3>' + rich(x[0]) + '</h3><p>' + rich(x[1]) + '</p></section>'; }).join('') + '</div>'; },
    borrow: function (b) { return '<ul class="borrow">' + b.items.map(function (x) { return '<li>' + icon(x.icon, 'ai') + '<div><b>' + rich(x.name) + '<span class="av">' + x.v + '<small>点</small></span></b><p>' + rich(x.x) + '</p></div></li>'; }).join('') + '</ul>'; },
    table: function (b) { return '<div class="tw" tabindex="0" role="region" aria-label="表"><table><thead><tr>' + b.head.map(function (x) { return '<th scope="col">' + rich(x) + '</th>'; }).join('') + '</tr></thead><tbody>' + b.rows.map(function (r) { return '<tr>' + r.map(function (x, i) { return i ? '<td>' + rich(x) + '</td>' : '<th scope="row">' + rich(x) + '</th>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>'; },
    three: function (b, cx) { return '<h2>三つの視点で見る順位</h2><p>同じ人物でも、比べる基準で順位が変わります。</p>' + lens3(b.id, cx) + '<div class="goal">' + icon('eti:cryo-16', 'gi') + '<div><h3>目標に近いのはシャルロット</h3><p>選んだ目標は「理解したことを、少し早く外へ示す」。整理しきる前に、今の見立てを一言だけ話すとしたら、どう伝えますか。</p></div></div>' + T.cta({ to: 'p28', x: '目標に近い人物を読む' }, cx); },
    chars: function (b, cx) { var row = function (x) { var c = R.D.chars[x.id]; return '<li><details' + (cx.print || x.rank === 1 ? ' open' : '') + '><summary><i>' + x.rank + '</i>' + icon(x.id, 'ci') + '<span><b>' + esc(c.n) + '</b><small>' + esc(x.meta.join('　')) + '</small></span><span class="av">' + x.v + '<small>%</small></span></summary><p>' + rich(x.x) + '</p>' + (x.tag ? '<p class="ev">' + esc(x.tag) + '</p>' : '') + '</details></li>'; };
      return '<ol class="chars">' + b.items.map(row).join('') + '</ol>' + (cx.can(b.to) ? T.links({ items: [{ to: b.to, k: '上の三人を、くわしく', x: cx.title(b.to) }] }, cx) : ''); },
    fatui: function (b, cx) { return T.chars(b, cx); },
    people: function (b, cx, i) { return tabs(b.items.map(function (x, j) { var c = R.D.chars[x.id], p = b.sys === 'eti' && (cx.book.people || {})[x.id];
      return { k: c.n, icon: icon(x.id, 'xi'), html: '<div class="ph">' + R.orbit(icon(x.id, '', c.n)) + '<h3>' + esc(c.n) + '</h3><p class="pm">' + (x.meta && x.meta.length ? esc(x.meta.join('　·　')) : '') + '</p>' + (x.v ? '<p class="pv">一致度　' + x.v + '%</p>' : '') + '</div><p class="cq">' + rich(x.why) + '</p>' + R.blocks(x.blocks, cx, i + '-' + j) + (p && Object.keys(p.ranks).length > 1 && !(x.id === 'eti:anemo-16' && /\/p26\//.test(cx.route)) ? '<h3>この人物の別の見方</h3>' + lens3(x.id, cx) : '') }; }), cx, i, 'ppl'); },
    tri: function (b, cx) { var h = '<figure class="tri"><svg viewBox="0 0 300 236" aria-hidden="true"><path d="M150 40L50 170H250Z"/></svg>' + b.items.map(function (x, i) { return '<span class="n' + i + '">' + icon(x.icon, 'ti') + '<b>' + esc(x.k) + '</b></span>'; }).join('') + '<figcaption>三つの関係を示す概念図です。長さや位置は、点数を表していません。</figcaption></figure>'; return h + (b.links ? T.links({ items: b.links.map(function (l) { return { to: l.to, k: l.k + '　' + l.l, x: l.x }; }) }, cx) : ''); },
    move: function (b, cx) { return '<ul class="axes move">' + b.items.map(function (m) { var a = m.ax, x = R.D.axes[a]; return '<li style="--c:' + x.c + '"><div class="ax">' + img(x.img, 'ai') + '<span class="an">' + esc(nm(a, cx)) + '</span>' + bar(m.to, m.from) + '<span class="av">' + m.from + '<small> → </small>' + m.to + '</span></div></li>'; }).join('') + '</ul><p class="ev">濃い線が今の点、薄い線が仮に置いた目標です。目標は、将来の予測ではありません。</p>'; },
    shape: function (b) { var L = [['気質', ['O', 'C', 'E', 'A', 'N']], ['行動', ['AGY', 'REL', 'ROL', 'REF', 'AUT']], ['価値観', ['SD', 'ST', 'HE', 'AC', 'PO', 'SE', 'CO', 'TR', 'BE', 'UN']]];
      return L.map(function (l) { var v = l[1].map(S), m = v.reduce(function (a, c) { return a + c; }, 0) / v.length, n = v.length, w = 340 / n; return '<figure class="shape"><figcaption>' + l[0] + '</figcaption><svg viewBox="-12 0 364 118" role="img" aria-label="' + l[0] + 'の山と谷。' + l[1].map(function (a, i) { return R.D.axes[a].n + v[i]; }).join('、') + '"><path class="mid" d="M0 50H340"/>' + v.map(function (x, i) { var d = x - m, hh = Math.max(2, Math.abs(d) * 2), y = d >= 0 ? 50 - hh : 50; return '<rect x="' + (i * w + w * .28) + '" y="' + y + '" width="' + w * .44 + '" height="' + hh + '" rx="2" class="' + (d >= 0 ? 'up' : 'dn') + '"/>'; }).join('') + l[1].map(function (a, i) { return '<text x="' + (i * w + w / 2) + '" y="' + (n > 5 && i % 2 ? 116 : 101) + '">' + R.D.axes[a].n + '</text>'; }).join('') + '</svg></figure>'; }).join('') + '<p class="ev">横線は、それぞれの層の中での平均です。上が山、下が谷。</p>' + (b.x ? '<p>' + rich(b.x) + '</p>' : ''); },
    domains: function (b) { return '<ul class="axes plain">' + b.items.map(function (d) { var m = d.keys.reduce(function (a, k) { return a + S(k); }, 0) / d.keys.length, v = Math.round(m); return '<li><div class="ax"><span class="an wide">' + esc(d.k) + '</span>' + bar(v) + '<span class="av">' + v + '<small>点</small></span></div><p class="ev">' + d.keys.map(function (k) { return (R.D.axes[k].f || R.D.axes[k].n) + ' ' + S(k); }).join('　') + '</p></li>'; }).join('') + '</ul>'; },
    domains3: function (b, cx) { return b.items.map(function (d) { return axes({ k: d.k, keys: d.keys }, cx); }).join(''); },
    matrix: function (b, cx) { var p = cx.book.people || {}, ids = Object.keys(p).sort(function (a, c) { var n = Object.keys(p[c].ranks).length - Object.keys(p[a].ranks).length; return n || (p[a].ranks.mirror || 99) - (p[c].ranks.mirror || 99) || (p[a].ranks.hidden || 99) - (p[c].ranks.hidden || 99) || (p[a].ranks.mentor || 99) - (p[c].ranks.mentor || 99); });
      var row = function (id) { var r = p[id].ranks; return '<tr><th scope="row">' + icon(id, 'xi') + '<span>' + esc(R.D.chars[id].n) + '</span></th>' + ['mirror', 'hidden', 'mentor'].map(function (k) { return '<td>' + (r[k] ? r[k] + '位' : '<span aria-label="十位の外">—</span>') + '</td>'; }).join('') + '</tr>'; }, hd = '<thead><tr><th scope="col">人物</th><th scope="col">今</th><th scope="col">山と谷</th><th scope="col">目標</th></tr></thead>';
      var two = ids.filter(function (i) { return Object.keys(p[i].ranks).length > 1; }), one = ids.filter(function (i) { return Object.keys(p[i].ranks).length === 1; }), tb = function (a) { return '<table class="mx">' + hd + '<tbody>' + a.map(row).join('') + '</tbody></table>'; };
      return '<h2>二つ以上の視点に現れる' + two.length + '人</h2>' + tb(two) + (one.length ? fold('一つの視点にだけ現れる' + one.length + '人', tb(one), cx) : '<p class="ev">見本では、二つ以上の視点に現れる人だけを載せています。</p>'); },
    after: function (b, cx) { return cx.sample || cx.print ? '' : '<aside class="after"><small>読み終えた方へ</small><p>別の商品「完全解析」では、' + (b.to === 'eti-complete' ? '三つの視点で人物を比べ、行動を一つ借りるところまで読めます。' : '十一人との近さと、書いて振り返る頁まで読めます。') + '</p><a href="#/compare/' + b.to.slice(0, 3) + '">違いを見る</a></aside>'; }
  };
  function fold(k, html, cx) { return cx.print ? '<section class="pt"><h3>' + rich(k) + '</h3>' + html + '</section>' : '<details class="fold"><summary>' + rich(k) + '</summary><div>' + html + '</div></details>'; }
  R.blocks = function (bs, cx, pre) { return bs.map(function (b, i) { if (!T[b.t]) throw new Error('部品 ' + b.t); return T[b.t](b, cx, (pre == null ? '' : pre + '-') + i); }).join(''); };
  R.KV = KV; R.lens3 = lens3;
})(RRN);

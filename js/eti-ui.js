// 元素診断：結果ページ・説明パネル・星図・結果を開く演出・入口の見本（ETI 最終仕様 2026-12-24）
//   ここは表示だけ。採点（eti_v2_engine.js・computeResults）と購入（report-purchase.js）の値を受け取り、計算し直さない。
(function (g) {
  'use strict';
  var EL = { 炎: '01-pyro', 水: '02-hydro', 氷: '03-cryo', 雷: '04-electro', 風: '05-anemo', 岩: '06-geo', 草: '07-dendro' };
  var WP = { 片手剣: '01-sword', 両手剣: '02-claymore', 長柄: '03-polearm', 法器: '04-catalyst', 弓: '05-bow' };
  var NT = { モンド: '01-mondstadt', 璃月: '02-liyue', 稲妻: '03-inazuma', スメール: '04-sumeru', フォンテーヌ: '05-fontaine', ナタ: '06-natlan', スネージナヤ: '07-snezhnaya', ナドクライ: '08-nod-krai' };
  var ALIAS = { SW: '片手剣', CM: '両手剣', PL: '長柄', CT: '法器', BW: '弓', 長柄武器: '長柄', 'ナド・クライ': 'ナドクライ' };
  // 暗い面で読める固有色（本文 4.5:1 以上）
  var COL = { 炎: '#f2a489', 水: '#8fc9f8', 氷: '#b4dcf6', 雷: '#cfa8f4', 風: '#7fd8b6', 岩: '#edca84', 草: '#b4dc86' };
  var STYLE_COLOR = { p: '#c3a5f0', s: '#e8c37c', v: '#8fdcc4' };
  var EL_SHORT = {
    炎: '正しいと思ったことへ、先に体が動く炎。迷いながらも歩みを止めず、まわりを巻き込む場面もありそうです。',
    水: '相手に合わせて形を変えられる水。穏やかな表情の奥で、場の変化を細かく感じ取ることもありそうです。',
    氷: '一歩引いて、じっくり見つめる氷。広く関わるより、選んだ相手と深くつながるほうが落ち着く日もありそうです。',
    雷: '自分の中のルールを大切にする雷。それでも、止まるくらいなら型を破って進みたい日もありそうです。',
    風: 'ひとつの場所に留まらない風。新しい見方や可能性を見つけると、身軽にそちらへ向かうこともありそうです。',
    岩: '引き受けたことを、最後まで守る岩。派手さより確かさを選び、まわりに頼られる場面もありそうです。',
    草: '知ることと分かち合うことが、同じ根から伸びる草。見つけたことを、誰かの役に立てたくなる日もありそうです。',
  };
  var WP_SHORT = {
    片手剣: ['人とのつながり', '人との関わりの中で力が出る。相手に合わせて、力の貸し方を変えるところに片手剣らしさが表れます。'],
    両手剣: ['自分の進み方', '自分の力で道をひらく。難しい場面ほど前へ出ようとするところに両手剣らしさが表れます。'],
    長柄: ['役目との向き合い方', '間合いを保ちながら全体を守る。役目を果たし、必要な時に線を引くところに長柄らしさが表れます。'],
    法器: ['ものの見方', '一歩引いて本質を見る。すぐに動くより、見えないつながりに気づくところに法器らしさが表れます。'],
    弓: ['人との距離', '少し離れた場所から全体を見渡す。どこで力を貸すか、タイミングを選ぶところに弓らしさが表れます。'],
  };
  var NT_Q = {
    モンド: '自分で選べることと、まわりとのつながり。',
    璃月: '交わした約束と、いま形にしたい成果。',
    稲妻: '守ってきたものと、変えていきたいもの。',
    スメール: 'もっと深く知ることと、早く分かち合うこと。',
    フォンテーヌ: '自分の中にある基準と、人との約束。',
    ナタ: '正面から挑むことと、仲間の歩幅に合わせること。',
    スネージナヤ: '大切なものを守ることと、自分をいたわること。',
    ナドクライ: '静かな場所で自分を保つことと、まだ知らない場所へ向かうこと。',
  };
  // 4章：無料の章 → 解析レポートの章（見本・購入後の読み始め）
  var CH = {
    mirror: { n: 1, lock: '近い4人の共通点と違い', at: 5, sample: '「近い4人」' },
    traits: { n: 2, lock: '性格の5つの傾向', at: 4, sample: '「性格の5つの傾向」' },
    style: { n: 3, lock: '人との関わり方', at: 3, sample: '「人との関わり方」' },
    values: { n: 4, lock: '大切にしている価値観', at: 2, sample: '「国家と価値観」' },
  };
  function question(key, o) {
    return { mirror: o.top1.name + 'のほかに、誰とどこが似ている？', traits: o.topEl + 'らしさは、性格のどこに表れる？',
      style: '人と動くとき、どんな役割を取りやすい？', values: '選択に迷うとき、何を優先している？' }[key] || 'この結果から、何がわかる？';
  }
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function flag(k) { return !g.EtiFlags || g.EtiFlags[k] !== false; }
  function norm(v) { return Object.prototype.hasOwnProperty.call(ALIAS, v) ? ALIAS[v] : v; }

  // ---- 画像（第10節）。未対応の値は空（別の絵で代用しない）。読み込めない時は枠ごと外す
  function markSrc(kind, value, tone) {
    var map = { el: EL, wp: WP, nt: NT }[kind], v = norm(value);
    if (!map || !Object.prototype.hasOwnProperty.call(map, v)) return null;
    return '/assets/eti/' + (kind === 'el' ? 'elements/' : (kind === 'wp' ? 'weapons/' : 'regions/') + (tone === 'light' ? 'light/' : 'dark/')) + map[v] + '.webp';
  }
  function mark(kind, value, size, tone, cls) {
    var src = flag('marks') ? markSrc(kind, value, tone) : null;
    return src ? '<span class="er-mk ' + (cls || '') + '" style="--s:' + size + 'px"><img src="' + src + '" alt="" width="' + size + '" height="' + size + '" decoding="async" data-mk="' + kind + '"></span>' : '';
  }
  // 面の実際の明るさから濃い背景用／淡い背景用を選ぶ（テーマの名前では決めない）
  function toneOf(node) {
    for (var n = node; n && n.nodeType === 1; n = n.parentElement) {
      var m = /rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)(?:[,/ ]+([\d.]+))?/.exec(getComputedStyle(n).backgroundColor);
      if (m && (m[4] === undefined || Number(m[4]) > 0.5)) return (0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3]) > 140 ? 'light' : 'dark';
    }
    return 'dark';
  }
  function retone(root) {
    Array.prototype.forEach.call(root.querySelectorAll('img[data-mk="wp"],img[data-mk="nt"]'), function (i) {
      var t = toneOf(i.parentElement), next = i.getAttribute('src').replace(/\/(dark|light)\//, '/' + t + '/');
      if (next !== i.getAttribute('src')) i.setAttribute('src', next);
    });
    Array.prototype.forEach.call(root.querySelectorAll('img[data-mk="el"]'), function (i) { i.parentElement.classList.toggle('is-light', toneOf(i.parentElement.parentElement) === 'light'); });
  }
  document.addEventListener('error', function (e) {
    var t = e.target;
    if (t && t.tagName === 'IMG' && t.closest && t.closest('.er-mk')) t.closest('.er-mk').remove();
  }, true);
  function motif(name, size, cls) {
    var src = g.SC_MOTIFS && g.SC_MOTIFS.srcOf(name);
    return src ? '<span class="er-mk ' + (cls || '') + '" style="--s:' + size + 'px"><img src="' + esc(src) + '" alt="" width="' + size + '" height="' + size + '" decoding="async"></span>' : '';
  }

  // ---- 一致の3指標（丸めた表示の値だけを使う。総合は採点の値のまま。欠けた値は出さない）
  function sims(t) {
    return [['p', '性格', '性格', t.personalitySim === undefined ? t.big5Sim : t.personalitySim], ['s', '行動スタイル', '行動', t.styleSim], ['v', '価値観', '価値観', t.valuesSim]]
      .filter(function (x) { return typeof x[3] === 'number' && isFinite(x[3]); })
      .map(function (x) { return { k: x[0], label: x[1], short: x[2], v: Math.max(0, Math.min(100, Math.round(x[3]))) }; });
  }
  function reason(o) {
    var t = o.top1, sameE = t.el === o.topEl, sameW = t.w === o.topW, n = t.name, out;
    if (sameE && sameW) out = n + 'とは、元素も武器も同じです。';
    else if (sameE) out = '同じ' + o.topEl + '元素でも、武器は' + o.topW + 'と' + t.w + '。';
    else if (sameW) out = '同じ' + o.topW + 'でも、元素は' + o.topEl + 'と' + t.el + '。';
    else out = n + 'とは元素も武器も違います。';
    var s = o.v2 ? sims(t) : [];
    if (s.length < 2) return out;
    var r = s.map(function (x, i) { return { x: x, i: i }; }).sort(function (a, b) { return b.x.v - a.x.v || a.i - b.i; }).map(function (y) { return y.x; });
    var all = s.length === 3 ? '3つ' : '2つ';
    if (r[0].v === r[r.length - 1].v) return out + all + 'の面で同じ一致度です。';
    if (r[0].v === r[1].v) return out + 'いちばん近いのは、同じ一致度の' + r[0].label + 'と' + r[1].label + 'です。';
    if (r[0].v - r[1].v <= 1) return out + r[0].label + 'と' + r[1].label + 'が、ほぼ同じくらい近い面です。';
    if (r.length === 3 && r[1].v - r[2].v >= 4) return out + 'いちばん近いのは' + r[0].label + 'で、' + r[2].short + 'よりも' + r[1].label + 'に共通点が見られます。';
    return out + all + 'の中で最も近いのは' + r[0].label + 'です。';
  }
  function bars(o) {
    return '<dl class="er-bars">' + sims(o.top1).map(function (x) {
      return '<div style="--c:' + STYLE_COLOR[x.k] + '"><dt>' + x.label + '</dt><dd><span class="er-bar" aria-hidden="true"><i style="width:' + x.v + '%"></i></span><b>' + x.v + '<small>%</small></b></dd></div>';
    }).join('') + '</dl>';
  }

  // ---- 部品
  function chips(list, c) { return '<ul class="er-chips"' + (c ? ' style="--c:' + c + '"' : '') + '>' + list.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>'; }
  var LOCK = '<svg class="er-lock" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  function lockRow(key, o) {
    if (o.sample || !flag('locks')) return '';
    return '<button type="button" class="er-lockrow lock-cta" data-lock="' + key + '" aria-haspopup="dialog">' + LOCK
      + '<span><b>' + CH[key].lock + '</b><small data-lock-sub>解析レポート <span>4項目まとめて 1,000円（税込）</span></small></span><i class="er-go" aria-hidden="true"></i></button>';
  }
  function chapter(key, kind, title, right, body, more, o) {
    var n = '0' + CH[key].n;
    return '<section class="er-card er-ch" id="eti-ch-' + CH[key].n + (o.sample ? '-s' : '') + '" data-ch="' + key + '"><div class="er-ch-top"><div><p class="er-eyebrow"><i aria-hidden="true">✦</i>' + n + '　/　' + kind + '</p><h2>' + title + '</h2></div>' + right + '</div>'
      + body + (more ? '<details class="er-more"><summary>もう少し読む</summary><div>' + more + '</div></details>' : '') + lockRow(key, o) + '</section>';
  }
  function topThree(o) {
    var s = o.results.elementScores, mx = s[0].score, mn = s[s.length - 1].score;
    return '<section class="er-card er-top3"><h2>あなたに響く元素</h2><ol>' + s.slice(0, 3).map(function (e) {
      var w = mx === mn ? 60 : Math.max(4, Math.round((e.score - mn) / (mx - mn) * 100));
      return '<li style="--c:' + COL[e.element] + '"><span class="er-flat">' + (g.SCElements ? g.SCElements.svg(EL[e.element].slice(3)) : '') + '</span><b>' + e.element + '</b><span>' + o.el[e.element].axis + '</span><span class="er-bar" aria-hidden="true"><i style="width:' + w + '%"></i></span></li>';
    }).join('') + '</ol></section>';
  }
  function baseCard(o) {
    return '<section class="er-card er-base" aria-labelledby="erType' + (o.sample ? 'S' : '') + '">' + mark('el', o.topEl, 83, null, 'er-crystal')
      + '<p class="er-label">あなたの土台</p><h1 id="erType' + (o.sample ? 'S' : '') + '"><span>' + esc(o.name) + '</span> <small>' + esc(o.code) + '</small></h1>'
      + '<p class="er-attrs"><span style="color:' + COL[o.topEl] + '">' + o.topEl + '</span><span class="er-x">×</span><span class="er-at" style="color:#f0cf7e">' + mark('wp', o.topW, 26) + o.topW + '</span><span class="er-at er-nat">' + mark('nt', o.topNat, 28) + o.topNat + '</span></p>'
      + '<p class="er-axis">' + o.el[o.topEl].axis + '</p>'
      + (o.sample ? '' : '<details class="er-detail"><summary>タイプをもっと詳しく見る</summary><div>' + o.detail
        + '<p><a class="er-link" href="/type/' + o.code.slice(0, 4).toLowerCase() + '">' + esc(o.name) + 'のタイプ解説を読む</a></p></div></details>') + '</section>';
  }
  function mirrorCard(o) {
    var t = o.top1, c = COL[t.el] || '#f0f3ff';
    return '<section class="er-card er-mirror" style="--c:' + c + '"><p class="er-label">最も近いキャラクター</p><div class="er-mr">' + motif(t.name, 72, 'er-motif')
      + '<h2>' + esc(t.name) + '</h2><p class="er-pct"><b>' + t.match + '<small>%</small></b><span>一致度</span></p></div>'
      + '<ul class="er-chips"><li>' + t.el + '</li><li>' + t.w + '</li>' + (t.nation ? '<li class="is-gold">' + esc(t.nation) + '</li>' : '') + (o.tag ? '<li class="is-blue">' + esc(o.tag) + '</li>' : '') + '</ul></section>';
  }
  function chaptersHtml(o) {
    var t = o.top1, w = WP_SHORT[o.topW];
    return chapter('mirror', 'キャラクター', 'なぜ、' + esc(t.name) + 'に近い？', motif(t.name, 58, 'er-chmk'),
      '<p class="er-body">' + esc(reason(o)) + '</p>' + bars(o) + '<p class="er-note"><span>相性や能力を示す数値ではありません。</span>' + (sims(t).length === 3 ? '<button type="button" class="er-link" data-star aria-haspopup="dialog">星図で見る</button>' : '') + '</p>', o.sample ? '' : o.why, o)
      + chapter('traits', '元素', o.topEl + 'が映す、あなたの気質', mark('el', o.topEl, 54, null, 'er-chmk'),
        chips(o.traits.el, COL[o.topEl]) + '<p class="er-body">' + EL_SHORT[o.topEl] + '</p>', o.elementText, o)
      + chapter('style', '武器', o.topW + 'が映す、' + w[0], mark('wp', o.topW, 58, null, 'er-chmk'),
        chips(o.traits.wp, '#f0cf7e') + '<p class="er-body">' + w[1] + '</p>', o.weaponText, o)
      + chapter('values', '国家', o.topNat + 'と価値観', mark('nt', o.topNat, 63, null, 'er-chmk'),
        chips(o.traits.nt, '#8fdcc4') + '<p class="er-body">あなたに近い国は' + o.topNat + '。' + NT_Q[o.topNat] + '両方が気になるとき、何を優先しますか。</p>', o.nationText, o);
  }
  // 07 説明パネル（1枚だけ。開いた章に合わせて問い・見本・強調を変える）
  function panelHtml(o) {
    return '<dialog class="er-sheet" id="etiPanel" aria-labelledby="etiPanelQ"><div class="er-sheet-in"><div class="er-sheet-top"><p class="er-label">元素診断</p><button type="button" class="er-x-btn" data-close aria-label="閉じる">×</button></div>'
      + '<div class="er-prod"><h2>解析レポート</h2><p id="lockPrice" class="er-price">1,000円</p></div><p class="er-target"><span>対象　' + esc(o.name) + ' / ' + esc(o.code) + '</span><small>税込・買い切り</small></p>'
      + '<h3 id="etiPanelQ" tabindex="-1"></h3><p class="er-body">この結果の4つのロックは、1回の購入ですべて読めます。完全解析は別商品です。</p>'
      + '<ul class="er-items">' + Object.keys(CH).map(function (k) { return '<li data-item="' + k + '"><span>' + CH[k].lock + '</span><small hidden>選択中</small></li>'; }).join('') + '</ul>'
      + (o.v2 ? '<a class="er-samplelink" href="/report_sample.html#from=result" data-buy-sample="analysis"></a>' : '')
      + '<button type="button" class="er-go-btn" id="lockUnlockAllBtn">1,000円で購入手続きへ</button>'
      + '<p class="er-small" data-purchase-link-note>' + (o.v2 ? '登録不要。お支払いの後、レポートのリンク（URL）が発行されます。' : '決済の完了後、レポートのページへ移動します。') + '</p>'
      + (o.v2 ? '<p class="er-small"><a href="/purchase-complete" data-owned-link>購入済みの方</a></p>' : '')
      + '<button type="button" class="er-back" data-close>無料の結果に戻る</button></div></dialog>';
  }
  function starHtml(o) {
    var s = sims(o.top1);
    if (s.length !== 3) return '';
    var P = [[160, 44], [44, 226], [276, 226]];
    return '<dialog class="er-full" id="etiStar" aria-labelledby="etiStarT"><div class="er-page"><div class="er-head"><h2 id="etiStarT">一致度の内訳</h2><button type="button" data-close>閉じる</button></div>'
      + '<div class="er-chart"><svg viewBox="0 0 320 270" aria-hidden="true"><path d="M160 44 44 226h232Z"/><path d="M160 44v114M44 226l116-68 116 68" class="is-thin"/>' + P.map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="4"/>'; }).join('') + '</svg>'
      + motif(o.top1.name, 76, 'er-chart-c') + s.map(function (x, i) { return '<p class="er-pt er-pt' + i + '" style="--c:' + STYLE_COLOR[x.k] + '"><span>' + x.label + '</span><b>' + x.v + '<small>%</small></b></p>'; }).join('') + '</div>'
      + '<p class="er-total">' + esc(o.top1.name) + 'との一致度 <b>' + o.top1.match + '%</b></p><p class="er-body">' + esc(reason(o)) + '</p>'
      + '<section class="er-card"><h3>3つの数字の読み方</h3><p class="er-body">性格・行動スタイル・価値観のそれぞれで、あなたの回答と人物の設定がどれだけ重なるかを表しています。点の位置や線の長さに意味はありません。総合の一致度は、3つの平均ではなく診断の計算で出した値です。相性や能力を示す数値ではありません。</p></section>'
      + '<button type="button" class="er-go-btn" data-close>' + (o.sample ? '見本に戻る' : '結果に戻る') + '</button></div></dialog>';
  }
  function compareHtml(o) {
    var c = o.complete;
    return '<section class="er-compare" id="eti-compare" aria-labelledby="erCmp"><h2 id="erCmp">もっと深く知りたい方へ</h2><p class="er-target"><span>' + esc(o.name) + ' / ' + esc(o.code) + '</span></p>'
      + (c ? '<p class="er-body">2つは別商品です。どちらも単独で購入できます。</p>' : '')
      + '<article class="er-card er-prodcard"><div class="er-prod"><h3>解析レポート</h3><p class="er-price">1,000円<small>税込・買い切り</small></p></div><p class="er-lead">今の自分を理解する</p><p class="er-body">近い4人の一致理由、性格、関わり方、価値観をひとつのレポートに。全6章です。</p>'
      + (o.v2 ? '<a class="er-row" href="/report_sample.html#from=result" data-buy-sample="analysis">解析レポートの見本を読む</a>' : '')
      + '<button type="button" class="er-go-btn" data-panel-open aria-haspopup="dialog">内容と購入方法を見る</button></article>'
      + (c ? '<article class="er-card er-prodcard is-gold ca-reveal-wrap" data-report-buy="complete"><div class="er-prod"><h3>完全解析</h3><p class="er-price">3,000円<small>税込・買い切り</small></p></div><p class="er-lead">これからの自分を考える</p><p class="er-body">今の自分、表に出にくい一面、目標の3つの視点で、各10枠の人物と比べます。通常版（解析レポート）は含みません。</p>'
        + '<a class="er-row" href="/complete-sample.html#from=result" data-buy-sample="complete">全46ページから8ページを読む</a>'
        + '<details class="er-more ca-reveal"><summary>3つの視点をもう少し読む</summary><div>' + c + '</div></details>'
        + '<button type="button" class="er-sub-btn" data-buy-complete>目標を選ぶ</button><p class="er-msg" data-buy-msg role="status"></p></article>' : '') + '</section>';
  }
  // この端末に作ったカードがあるか（名前のあるものだけ。中身は読まない）
  function hasCard() { try { var c = JSON.parse(localStorage.getItem('ed_traveler_card_v1') || 'null'); return !!(c && !c.sample && c.name); } catch (e) { return false; } }
  function resultHtml(o) {
    var X = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.737-8.845L1.254 2.25H8.08l4.253 5.622 5.91-5.622z"/></svg>';
    var D = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>';
    return '<div class="er"><div class="er-head"><p>診断結果</p><a href="/mypage.html" onclick="trackEvent(\'mypage_entry_click\',{entry_point:\'result_header\'})">私の記録</a></div>'
      + baseCard(o) + mirrorCard(o) + topThree(o)
      + '<div class="er-two"><button type="button" id="saveImgBtn" class="er-sub-btn">' + D + '画像を保存</button><button type="button" id="tweetShareBtn" class="er-x-share">' + X + 'Xでシェア</button></div><p class="er-msg" id="saveImgMsg" role="status"></p>'
      + (flag('card') && o.v2 ? '<button type="button" class="er-go-btn" id="etiCardBtn">この結果' + (hasCard() ? 'をカードで試す' : 'で旅人カードを作る') + '</button>' : '')
      + '<button type="button" class="er-quick" id="recordQuick" hidden></button><p class="er-msg" id="recordQuickMsg" role="status"></p>'
      + chaptersHtml(o) + '<div id="edFitBox"></div>' + compareHtml(o)
      + '<section id="recordCard" class="rs-card" style="--el:' + o.el[o.topEl].color + '" data-state="pending" aria-live="polite"><p class="rs-pending">私の記録の状態を確認しています</p></section>'
      + '<div class="er-foot"><button type="button" id="copyUrlBtn">結果のURLをコピー</button><button type="button" onclick="startNewDiagnosisV2()">もう一度診断する</button><button type="button" onclick="setPhase(\'basis\')">理論を見る</button></div>'
      + (o.v2 ? '<p id="resumeNote" class="resume-note" role="note" hidden>この診断結果は、ブラウザの履歴からもう一度開けます。</p>' : '')
      + '<p class="er-small">「もう一度診断する」では新しい結果を作ります。この結果は、私の記録に保存すると残せます。</p></div>' + panelHtml(o) + starHtml(o);
  }

  // ---- 重ねる画面：閉じる・背景・Esc・端末の「戻る」で、開いた場所へ戻る
  var current = null;
  function openLayer(d, from) {
    if (!d || d.open) return;
    current = { d: d, from: from || document.activeElement, y: g.scrollY, pushed: false };
    try { history.pushState({ etiLayer: 1 }, '', location.href); current.pushed = true; } catch (e) { /* 「戻る」では閉じられないだけ */ }
    d.showModal();
    document.documentElement.classList.add('er-noscroll');
    d.scrollTop = 0;
  }
  function closeLayer(viaBack) {
    var c = current; if (!c) return;
    current = null;
    document.documentElement.classList.remove('er-noscroll');
    if (c.d.open) c.d.close();
    if (Math.abs(g.scrollY - c.y) > 2) g.scrollTo({ top: c.y, behavior: 'instant' });
    try { if (c.from && c.from.isConnected) c.from.focus({ preventScroll: true }); } catch (e) { /* noop */ }
    if (c.pushed && !viaBack && history.state && history.state.etiLayer) history.back();
  }
  g.addEventListener('popstate', function () { if (current) closeLayer(true); });
  function wireLayer(d) {
    if (!d || d.__er) return; d.__er = true;
    d.addEventListener('cancel', function (e) { e.preventDefault(); closeLayer(); });
    d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-close]')) closeLayer(); });
  }

  // ---- 開いている場所（決済・見本から戻った時に同じ章へ）
  var PLACE = 'ed_result_place_v1';
  function savePlace(scope, id) { try { sessionStorage.setItem(PLACE, JSON.stringify({ s: scope, id: id, at: Date.now() })); } catch (e) { /* 先頭へ戻るだけ */ } }
  function takePlace(scope) {
    try {
      var v = JSON.parse(sessionStorage.getItem(PLACE) || 'null'); sessionStorage.removeItem(PLACE);
      return v && v.s === scope && Date.now() - v.at < 6 * 3600e3 && /^eti-(ch-[1-4]|compare)$/.test(v.id) ? v.id : null;
    } catch (e) { return null; }
  }

  // ---- 結果ページの操作（購入そのものは index の initReportPurchase が受け持つ）
  function initResult(root, o, api) {
    var panel = root.querySelector('#etiPanel'), star = root.querySelector('#etiStar'), chosen = null, own = { analysis: 'checking', complete: 'checking' };
    wireLayer(panel); wireLayer(star);
    var buyBtn = root.querySelector('#lockUnlockAllBtn'), cBtn = root.querySelector('[data-buy-complete]');
    var buyLabel = buyBtn.textContent, buyOff = buyBtn.disabled, buyClick = null;
    function openPanel(key, from) {
      if (own.analysis === 'owned') { api.read('analysis', key ? CH[key].at : null, from); return; }
      chosen = key;
      panel.querySelector('#etiPanelQ').textContent = question(key, o);
      Array.prototype.forEach.call(panel.querySelectorAll('[data-item]'), function (li) { var on = li.getAttribute('data-item') === key; li.classList.toggle('is-on', on); li.querySelector('small').hidden = !on; });
      var a = panel.querySelector('.er-samplelink');
      if (a) { a.textContent = key ? '見本で' + CH[key].sample + 'の章を読む' : '解析レポートの見本を読む'; a.setAttribute('data-at', key ? CH[key].at : ''); }
      openLayer(panel, from);
      var q = panel.querySelector('#etiPanelQ'); try { q.focus({ preventScroll: true }); } catch (e) { /* noop */ }
      if (g.gtag) g.gtag('event', 'report_panel_open', { diagnosis_type: 'eti', section: key || 'compare' });
    }
    Array.prototype.forEach.call(root.querySelectorAll('[data-lock]'), function (b) { b.addEventListener('click', function () { openPanel(b.getAttribute('data-lock'), b); }); });
    var po = root.querySelector('[data-panel-open]'); if (po) po.addEventListener('click', function () { openPanel(null, po); });
    // 図11へ：渡すのは4文字のタイプだけ（回答・固有リンクは渡さない）。戻り先はこのタブの結果
    var cb = root.querySelector('#etiCardBtn');
    if (cb) cb.addEventListener('click', function () {
      try { sessionStorage.setItem('ed_traveler_eti_v1', JSON.stringify({ code: o.code.slice(0, 4) })); if (/^\/result$/.test(location.pathname) && /^#r=[A-Za-z0-9_-]{43}$/.test(location.hash)) sessionStorage.setItem('ed_buy_return_v1', location.pathname + location.hash); } catch (e) { /* カードは作れる */ }
      if (g.gtag) g.gtag('event', 'result_card_open', { diagnosis_type: 'eti' });
      location.assign('/traveler?eti=1');
    });
    var sb = root.querySelector('[data-star]'); if (sb) sb.addEventListener('click', function () { openLayer(star, sb); });
    function paintOwn() {
      var a = own.analysis, c = own.complete;
      Array.prototype.forEach.call(root.querySelectorAll('[data-lock]'), function (b) {
        var owned = a === 'owned';
        b.classList.toggle('is-owned', owned);
        b.querySelector('[data-lock-sub]').innerHTML = owned ? '解析レポートで読む' : '解析レポート <span>4項目まとめて 1,000円（税込）</span>';
      });
      if (po) po.textContent = a === 'owned' ? '解析レポートを読む' : '内容と購入方法を見る';
      if (buyClick === null && buyBtn.onclick) buyClick = buyBtn.onclick;
      if (!buyOff) {
        buyBtn.disabled = a === 'checking';
        buyBtn.textContent = a === 'checking' ? '対象を確認中' : a === 'unknown' ? '購入状況を再確認' : a === 'hold' ? '私の記録で状況を見る' : buyLabel;
        buyBtn.onclick = a === 'unknown' ? function () { api.recheck(); } : a === 'hold' ? function () { api.read('analysis', null, buyBtn); } : buyClick;
      }
      if (cBtn && !cBtn.__off) {
        if (cBtn.__click === undefined) cBtn.__click = cBtn.onclick;
        cBtn.disabled = c === 'checking';
        cBtn.textContent = c === 'checking' ? '対象を確認中' : c === 'unknown' ? '購入状況を再確認' : c === 'hold' ? '私の記録で状況を見る' : c === 'owned' ? '完全解析を読む' : '目標を選ぶ';
        cBtn.onclick = c === 'unknown' ? function () { api.recheck(); } : c === 'owned' || c === 'hold' ? function () { api.read('complete', null, cBtn); } : cBtn.__click;
      }
    }
    var ca = root.querySelector('details.ca-reveal');
    if (ca) ca.addEventListener('toggle', function () { if (ca.open && typeof CompleteAnalysis !== 'undefined') CompleteAnalysis.track('complete_details_open', { source: 'index' }); }); // eslint-disable-line no-undef
    if (cBtn && cBtn.disabled) cBtn.__off = true;
    retone(root);
    return {
      own: function (s) { own = s; paintOwn(); },
      place: function (scope, complete) { savePlace(scope, !complete && chosen ? 'eti-ch-' + CH[chosen].n : 'eti-compare'); },
      close: closeLayer,
    };
  }
  // 記録の状態を上のボタンにも映す（保存の処理は下の記録カードの1つだけ）
  function syncQuick(state, card) {
    var b = document.getElementById('recordQuick'), m = document.getElementById('recordQuickMsg');
    if (!b || !card) return;
    var saved = state === 'saved' || state === 'just_saved' || state === 'registered', back = card.querySelector('[data-sc-back]');
    b.hidden = false; b.disabled = state === 'saving'; b.classList.toggle('is-main', !!card.__scBack);
    b.textContent = saved ? (back ? back.getAttribute('data-sc-back') : '私の記録で見る') : state === 'saving' ? '保存しています' : state === 'registration_unknown' ? '保存の状態をもう一度確かめる' : card.__scBack ? '結果を保存して元の画面へ' : '私の記録に保存';
    m.textContent = state === 'error' ? '保存できませんでした。もう一度お試しください。' : state === 'just_saved' ? '私の記録に保存しました' : '';
    b.onclick = function () {
      if (saved) { (back || card.querySelector('a.rs-link')).click(); return; }
      var t = card.querySelector('#recordSaveBtn,#recordRecheckBtn,#recordLoginBtn');
      if (!t) return;
      if (t.id === 'recordLoginBtn') card.scrollIntoView({ block: 'center', behavior: 'instant' });
      t.click();
    };
  }

  // ---- 03 結果を開く：最大 0.9 秒。押す・Enter・動きを減らす設定で、すぐ結果へ
  function reveal(o) {
    if (!flag('reveal') || (g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches)) return false;
    var d = document.createElement('div');
    d.className = 'er-reveal'; d.setAttribute('role', 'button'); d.tabIndex = 0; d.setAttribute('aria-label', 'タップで結果へ');
    d.innerHTML = '<div aria-hidden="true"><p class="er-rv-en">ELEMENT TYPE</p><i class="er-rv-star">✦</i><div class="er-rv-a">' + mark('el', o.topEl, 184) + '</div><div class="er-rv-a er-rv-w">' + mark('wp', o.topW, 46) + '</div><div class="er-rv-b"><p style="color:' + COL[o.topEl] + '">' + o.topEl + '　×　' + o.topW + '</p><b>' + esc(o.name) + '</b><small>' + esc(o.code) + '</small></div><p class="er-rv-tap">タップで結果へ</p></div>';
    var done = false;
    function end() {
      if (done) return; done = true; clearTimeout(t); document.removeEventListener('keydown', key, true); d.remove();
      document.documentElement.classList.remove('er-noscroll');
      var h = document.querySelector('.er h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    }
    function key(e) { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') { e.preventDefault(); end(); } }
    d.addEventListener('click', end); document.addEventListener('keydown', key, true);
    document.documentElement.classList.add('er-noscroll');
    document.body.appendChild(d); d.focus({ preventScroll: true });
    var t = setTimeout(end, 900);
    return true;
  }

  // ---- 22 入口の見本（合成データの例。記録・購入・共有・公開の操作は置かない）
  function openSample(from, dict) {
    var o = dict; o.sample = true;
    var d = document.createElement('dialog');
    d.className = 'er-full'; d.id = 'etiSample'; d.setAttribute('aria-labelledby', 'etiSampleT');
    d.innerHTML = '<div class="er-page"><div class="er-head"><h2 id="etiSampleT">結果の見本</h2><button type="button" data-close>閉じる</button></div><p class="er-samplebar">これは見本です（合成データの例）。あなたの結果ではありません。</p>'
      + baseCard(o) + mirrorCard(o) + topThree(o) + chaptersHtml(o) + '<button type="button" class="er-go-btn" data-close>入口に戻る</button></div>';
    var old = document.getElementById('etiSample'); if (old) old.remove();
    var oldStar = document.getElementById('etiStar'); if (oldStar) oldStar.remove();
    document.body.appendChild(d); wireLayer(d);
    var sb = d.querySelector('[data-star]'); if (sb) sb.remove(); // 見本の中では値の一覧だけ
    openLayer(d, from); retone(d);
  }
  g.EtiUi = { resultHtml: resultHtml, initResult: initResult, reveal: reveal, openSample: openSample, syncQuick: syncQuick, takePlace: takePlace, reason: reason, sims: sims, mark: mark, markSrc: markSrc, retone: retone, CH: CH, flag: flag };
})(window);

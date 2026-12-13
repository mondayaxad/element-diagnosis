// js/seien-pair-report.js — 星縁「相性解析レポート」通常版（税込1,000円・14章・第42回）の計算と本文。
//   ・入力はサーバーで確かめた二人の ETI 採点済みの表示値（0〜100）。生回答はここに来ない。
//   ・軸は ETI_V2_META と同じキー・同じ向き：Big Five（E O C A N）・STYLE（AGY REL ROL REF AUT）・VALUES（SD ST HE AC PO SE CO TR BE UN）の20軸。
//     20軸のどれかが無い・範囲外・未対応の版なら計算しない（0で埋めない・比重を振り替えない・推測で補わない）。
//   ・分野の近さ S = 100 − sqrt(mean((a_i − b_i)^2))。総合 = 0.4×気質 + 0.3×行動 + 0.3×価値観（丸める前の値で合成し、表示で四捨五入）。
//     相手と本人を入れ替えても点数は同じ。ランク・好意・友人になれる確率ではない（「ETIの診断傾向の近さ」）。
//   ・本文は購入者（あなた）の視点で作る。購入者を入れ替えると、凡例・左右・助言も入れ替わる。
//   ・各結論に evidence（根拠キー：axis:C / value:BE / attr:element / mirror / profile:hours など）を持たせる。
//   ・属性（元素・武器種・国家）・キャラ一致度・プロフィールは点数に足さない。
//   ・同じ入力なら必ず同じ結果（乱数なし）。ブラウザでは window.SeienPairReport、Node では module.exports。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SeienPairReport = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CALC_VERSION = 'SEIEN-PAIR-0.2.0';
  var SUPPORTED = { diagnosisVersion: ['ETI-2.0'], scoringVersion: ['ETI-SCORE-2.0.0'] };
  var PRICE_JPY = 1000;
  var WEIGHTS = { personality: 0.4, style: 0.3, values: 0.3 };
  var CATS = [
    { id: 'personality', ja: '気質', en: 'BIG FIVE', axes: ['E', 'O', 'C', 'A', 'N'] },
    { id: 'style', ja: '行動', en: 'STYLE', axes: ['AGY', 'REL', 'ROL', 'REF', 'AUT'] },
    { id: 'values', ja: '価値観', en: 'VALUES', axes: ['SD', 'ST', 'HE', 'AC', 'PO', 'SE', 'CO', 'TR', 'BE', 'UN'] },
  ];
  var CAT_OF = {};
  CATS.forEach(function (c) { c.axes.forEach(function (k) { CAT_OF[k] = c.id; }); });
  // 0 側 → 100 側。どちらの側も長所として書く（N は優劣の言葉を使わない）
  var AXIS = {
    E: { ja: '外向性', lo: '静かな時間', hi: 'にぎやかな交流' },
    O: { ja: '開放性', lo: '慣れたもの', hi: '新しいもの' },
    C: { ja: '誠実性', lo: 'その場で柔軟に', hi: '計画に沿って' },
    A: { ja: '協調性', lo: '率直に伝える', hi: '相手と折り合う' },
    N: { ja: '情緒反応性', lo: '予定の変化を気にしにくい', hi: '予定の変化に気づきやすい' },
    AGY: { ja: '主導性', lo: '流れに合わせる', hi: '自分から方針を出す' },
    REL: { ja: '歩調合わせ', lo: '自分のペース', hi: '相手と歩調を合わせる' },
    ROL: { ja: '役割持続', lo: '役割にとらわれない', hi: '任された役割を続ける' },
    REF: { ja: '熟考', lo: '動きながら考える', hi: '考えをまとめてから動く' },
    AUT: { ja: '自律距離', lo: '一緒に決める', hi: '自分で決める' },
    SD: { ja: '自主', long: '自分で選ぶ自由' }, ST: { ja: '刺激', long: '新しい刺激' }, HE: { ja: '楽しみ', long: '楽しい時間' },
    AC: { ja: '達成', long: '目標の達成' }, PO: { ja: '権力', long: '任されること・影響力' }, SE: { ja: '安全', long: '安心と安定' },
    CO: { ja: '同調', long: '約束とルール' }, TR: { ja: '伝統', long: '受け継がれてきたもの' }, BE: { ja: '慈愛', long: '身近な人を喜ばせること' },
    UN: { ja: '普遍', long: '公平さと広い視野' },
  };
  // 差が出た時に、購入者が取れる行動（断定しない）
  var ACT = {
    E: '会う時間の長さを先に決めると、どちらも無理なく楽しめます。',
    O: '新しい場所と慣れた遊び方を、一回の中で半分ずつにしてみましょう。',
    C: '変えたい部分と、そのままにできる部分を一緒に伝えると、相手も次にどう動くかを考えやすくなります。',
    A: '率直な言葉にも、気づかいの言葉にも悪気はない、と最初に話しておくと安心です。',
    N: '予定を変える時は、早めに一言添えるだけで受け止め方が変わります。',
    AGY: '候補を出す役と、最後に決める役を分けてみてください。自分で選ぶ機会を残しながら、相手の提案を活かせます。',
    REL: '途中で一度「ペースどう？」と聞くと、合わせすぎも置いていきすぎも防げます。',
    ROL: '最初に役割だけ決めて、途中で交代してもいいことにしておきましょう。',
    REF: '先に目的と時間を共有し、細かい順番は当日に残しておくと、二人とも動きやすくなります。',
    AUT: '自分で決めたい範囲と、相談したい範囲を一つずつ伝えておきましょう。',
  };
  var ATTR = {
    element: { '炎': '熱を灯す人', '水': '気配を読む人', '風': '景色を変える人', '雷': '決めて進む人', '草': '育てて待つ人', '氷': '静かに見極める人', '岩': '土台を守る人' },
    weapon: { '片手剣': 'その場で支えること', '両手剣': '一度で押し切ること', '長柄武器': '間合いを測ること', '弓': '離れて見通すこと', '法器': '先に備えること' },
    nation: { 'モンド': '自由に選ぶこと', '璃月': '約束を重ねること', '稲妻': '決めたことを貫くこと', 'スメール': '知って選ぶこと', 'フォンテーヌ': '納得して選ぶこと', 'ナタ': '挑んで確かめること', 'スネージナヤ': '備えて守ること' },
  };

  // 第40回：他己理解（相手そのものの傾向）。山＝高い側、谷＝低い側。どちらも長所として書く
  var PEAK = {
    E: ['にぎやかな場で元気になる', '静かな時間で回復する'], O: ['知らない場所に惹かれる', '慣れた遊び方を深める'],
    C: ['段取りや約束の時間を大切にする', 'その場で決める身軽さがある'], A: ['相手と折り合う道を探す', '思ったことを率直に言える'],
    N: ['小さな変化によく気づく', '予定の変化に動じにくい'], AGY: ['自分から方針を出す', '流れに乗るのが上手い'],
    REL: ['相手のペースをよく見ている', '自分のペースを保てる'], ROL: ['任された役を最後までやり切る', '役割にとらわれず動ける'],
    REF: ['動く前に調べてまとめる', '動きながら考えられる'], AUT: ['自分のことは自分で決めたい', '一緒に決めたい'],
    SD: ['自分で選べる自由を大切にする', '流れに任せることもできる'], ST: ['新しい刺激を求める', '慣れたものに安心する'],
    HE: ['楽しい時間そのものを大切にする', '楽しさより意味を求める'], AC: ['目標を立てて達成したい', '結果にこだわりすぎない'],
    PO: ['任されると力を発揮する', '前に出なくても満足できる'], SE: ['安心できる環境を大切にする', '多少の不確かさを楽しめる'],
    CO: ['約束とルールを守る', '型にとらわれない'], TR: ['受け継がれてきたものを大切にする', '新しいやり方を試せる'],
    BE: ['身近な人を喜ばせたい', '自分の時間も大事にする'], UN: ['公平さを大切にする', '身近なことに集中できる'],
  };
  // 相手が嬉しいこと（✓）／負担になりやすいこと（!）。[高い側, 低い側]
  var GLAD = {
    E: ['気軽に声をかけてもらえること', '短い時間でも静かに一緒にいられること'], O: ['行ったことのない場所に誘われること', 'いつもの遊び方に付き合ってもらえること'],
    C: ['集合時間や目的を先に共有してもらえること', '細かく決めずに始められること'], A: ['お互いの希望を聞き合えること', '遠回しでなく、はっきり言ってもらえること'],
    N: ['予定の変更を早めに知らせてもらえること', '多少の予定変更を気にせず楽しめること'], AGY: ['自分の提案に乗ってもらえること', '候補を出してもらえること'],
    REL: ['ペースを合わせてもらえること', '各自のペースで遊べること'], ROL: ['役割を任せてもらえること', '役割を途中で変えられること'],
    REF: ['下調べした情報に反応してもらえること', 'その場の思いつきに乗ってもらえること'], AUT: ['自分で決める余地を残してもらえること', '一緒に相談して決められること'],
    SD: ['行き先を自分で選べること', '誘ってもらえること'], ST: ['新しい挑戦に誘われること', 'いつもの流れを楽しめること'],
    HE: ['楽しかったことを一緒に喜べること', '目的のある遊び方'], AC: ['目標を一緒に達成できること', '結果を気にせず遊べること'],
    PO: ['頼られること・任されること', '前に出なくていい役回り'], SE: ['安心して遊べる約束', '予定外の寄り道'],
    CO: ['決めた約束を守ってもらえること', '決まりの少ない自由な遊び方'], TR: ['いつもの習慣を大事にしてもらえること', '新しいやり方を試せること'],
    BE: ['手伝ったあとに、ありがとうが返ってくること', '一人の時間を尊重してもらえること'], UN: ['誰にとっても公平な決め方', '身近な話題で盛り上がること'],
  };
  var STRAIN = {
    E: ['反応のない時間が長く続くこと', '長時間のにぎやかな集まり'], O: ['毎回同じ遊び方が続くこと', '急に知らない遊び方を求められること'],
    C: ['集合時間や予定が直前で変わること', '細かい段取りを求められること'], A: ['強い言い方で押し切られること', '遠回しすぎて意図が分からないこと'],
    N: ['理由の分からない予定変更', ''], AGY: ['いつも決定を任されないこと', '毎回決める役を求められること'],
    REL: ['ペースを無視して先に進まれること', 'ずっと歩調を合わせ続けること'], ROL: ['任された役を途中で取り上げられること', '同じ役を固定されること'],
    REF: ['調べる前に急いで決めること', '準備ばかりで動き出せないこと'], AUT: ['細かいところまで口を出されること', '一人で決めるよう任されきること'],
    SD: ['選択肢を決められてしまうこと', ''], ST: ['同じことの繰り返し', '刺激の強すぎる遊び方'], HE: ['楽しさを我慢させられること', ''],
    AC: ['目標が途中でうやむやになること', '効率や結果ばかりを求められること'], PO: ['任されたのに口を出されること', '急にリーダーを任されること'],
    SE: ['先の見えない誘い', ''], CO: ['約束を軽く扱われること', '細かいルールで縛られること'], TR: ['大事にしている習慣を軽く見られること', ''],
    BE: ['手伝いが当たり前にされること', 'いつも付き合いを求められること'], UN: ['不公平な分け方', ''],
  };
  var NEAR_VALUE = 10, NEAR = 8, FAR = 20;
  var R_ORDER = CATS[0].axes.concat(CATS[1].axes, CATS[2].axes);   // 第43回：棒の並びは軸の順（値の順にしない）

  function num(v) { return typeof v === 'number' && isFinite(v) && v >= 0 && v <= 100; }
  function validate(rec) {
    if (!rec || typeof rec !== 'object') return { ok: false, error: 'missing' };
    if (rec.source !== 'diagnosis') return { ok: false, error: rec.source === 'self' ? 'self_selected' : 'missing' };
    if (SUPPORTED.diagnosisVersion.indexOf(rec.diagnosisVersion) < 0 || SUPPORTED.scoringVersion.indexOf(rec.scoringVersion) < 0) return { ok: false, error: 'old_version' };
    for (var c = 0; c < CATS.length; c++) {
      var box = rec.scores && rec.scores[CATS[c].id];
      if (!box) return { ok: false, error: 'missing_axis', axis: CATS[c].id };
      for (var i = 0; i < CATS[c].axes.length; i++) {
        var v = box[CATS[c].axes[i]];
        if (v === undefined || v === null) return { ok: false, error: 'missing_axis', axis: CATS[c].axes[i] };
        if (!num(v)) return { ok: false, error: 'invalid', axis: CATS[c].axes[i] };
      }
    }
    return { ok: true };
  }
  // 二人の記録が同じ意味の軸で比べられるか（版の組み合わせ）
  function comparable(recA, recB) {
    var va = validate(recA); if (!va.ok) return { ok: false, error: va.error, who: 'a', axis: va.axis };
    var vb = validate(recB); if (!vb.ok) return { ok: false, error: vb.error, who: 'b', axis: vb.axis };
    if (recA.scoringVersion !== recB.scoringVersion) return { ok: false, error: 'version_mismatch' };
    return { ok: true };
  }
  function val(rec, k) { return rec.scores[CAT_OF[k]][k]; }
  function catScore(a, b, axes) {
    var sq = 0;
    axes.forEach(function (k) { var d = val(a, k) - val(b, k); sq += d * d; });
    return 100 - Math.sqrt(sq / axes.length);
  }
  function scores(recA, recB) {
    var ok = comparable(recA, recB);
    if (!ok.ok) return ok;
    var raw = {}, total = 0, cats = {};
    CATS.forEach(function (c) { raw[c.id] = catScore(recA, recB, c.axes); total += WEIGHTS[c.id] * raw[c.id]; cats[c.id] = Math.round(raw[c.id]); });
    return { ok: true, total: Math.round(total), totalRaw: total, cats: cats, catsRaw: raw, calcVersion: CALC_VERSION };
  }

  // ---- 本文の部品 ----
  function rowsOf(a, b, axes) { return axes.map(function (k) { var x = val(a, k), y = val(b, k); return { key: k, ja: AXIS[k].ja, a: x, b: y, gap: Math.abs(x - y) }; }); }
  function nearest(rows) { return rows.slice().sort(function (x, y) { return x.gap - y.gap || y.a + y.b - (x.a + x.b) || x.key.localeCompare(y.key); })[0]; }
  function farthest(rows) { return rows.slice().sort(function (x, y) { return y.gap - x.gap || x.key.localeCompare(y.key); })[0]; }
  function side(k, v) { return v >= 50 ? AXIS[k].hi : AXIS[k].lo; }
  function san(s) { return String(s || '').replace(/[<>&"']/g, '').slice(0, 24); }
  function ev() { return Array.prototype.slice.call(arguments).filter(Boolean); }
  // 「X さんはあなたより〜の傾向が強め」
  function more(k, r, B) {
    if (r.gap < NEAR) return 'あなたと' + B + 'さんは「' + AXIS[k].ja + '」が近い二人です。';
    return r.b > r.a ? B + 'さんはあなたより「' + side(k, 100) + '」傾向が強めです。' : 'あなたは' + B + 'さんより「' + side(k, 100) + '」傾向が強めです。';
  }

  // 時間帯「20:00–23:00」の重なり（曜日の区別とタイムゾーンが不明なら出さない）
  function hm(t) { var m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? (+m[1]) * 60 + (+m[2]) : NaN; }
  function span(s) { var p = String(s || '').split(/[–\-~〜]/); if (p.length !== 2) return null; var a = hm(p[0].trim()), b = hm(p[1].trim()); if (isNaN(a) || isNaN(b)) return null; if (b <= a) b += 1440; return [a, b]; }
  function overlap(x, y, sameTz) {
    if (!sameTz) return null;
    var a = span(x), b = span(y); if (!a || !b) return null;
    var s = Math.max(a[0], b[0]), e = Math.min(a[1], b[1]);
    if (e - s < 30) return { none: true };
    var f = function (m) { m %= 1440; return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); };
    return { from: f(s), to: f(e) === '00:00' ? '24:00' : f(e) };
  }
  // キャラ一致度：双方の上位候補を集め、双方で照合できた候補の中で比べる（名前と版で結合）
  function best(top) { return top.slice().sort(function (x, y) { return y.match - x.match || x.name.localeCompare(y.name); })[0]; }
  function mirrorCompare(ma, mb) {
    var okA = ma && ma.top && ma.top.length, okB = mb && mb.top && mb.top.length;
    if (!okA || !okB) return { ok: false, reason: !okA && !okB ? 'both' : !okA ? 'a' : 'b' };
    if (ma.version && mb.version && ma.version !== mb.version) return { ok: false, reason: 'version' };
    var names = [];
    ma.top.concat(mb.top).forEach(function (r) { if (names.indexOf(r.name) < 0) names.push(r.name); });
    var find = function (m, n) { var r = m.top.filter(function (x) { return x.name === n; })[0]; return r ? r.match : null; };
    var rows = names.map(function (n) { return { name: n, a: find(ma, n), b: find(mb, n) }; });
    var both = rows.filter(function (r) { return r.a !== null && r.b !== null; });
    var common = both.slice().sort(function (x, y) { return Math.min(y.a, y.b) - Math.min(x.a, x.b) || x.name.localeCompare(y.name); })[0] || null;
    var even = both.slice().sort(function (x, y) { return Math.abs(x.a - x.b) - Math.abs(y.a - y.b) || Math.min(y.a, y.b) - Math.min(x.a, x.b); })[0] || null;
    rows.sort(function (x, y) { return (y.a === null ? -1 : y.a) - (x.a === null ? -1 : x.a) || (y.b || 0) - (x.b || 0); });
    return { ok: true, rows: rows.slice(0, 8), common: common, even: even && common && even.name !== common.name ? even : null, topA: best(ma.top).name, topB: best(mb.top).name, onlyCount: rows.length - both.length };
  }

  // ---- 14章 ----
  // input: { buyer:{ name, rec, attrs:{element,weapon,nation}, mirror:{version,top:[{name,match}]}, profile }, other:{...}, sameTz }
  function build(input) {
    var X = input || {}, P = X.buyer || {}, Q = X.other || {};
    var sc = scores(P.rec, Q.rec);
    if (!sc.ok) return sc;
    var A = san(P.name) || 'あなた', B = san(Q.name) || '相手', a = P.rec, b = Q.rec;
    var big = rowsOf(a, b, CATS[0].axes), sty = rowsOf(a, b, CATS[1].axes), vals = rowsOf(a, b, CATS[2].axes);
    var trait = big.concat(sty), all = trait.concat(vals);
    var bigN = nearest(big), bigF = farthest(big), styN = nearest(sty), styF = farthest(sty), valF = farthest(vals);
    // 価値観：近さ（差10以内）と、双方が強く持つこと（低い側の値）を分ける
    var valNear = vals.filter(function (r) { return r.gap <= NEAR_VALUE; });
    var valShared = vals.slice().sort(function (x, y) { return Math.min(y.a, y.b) - Math.min(x.a, x.b) || x.key.localeCompare(y.key); });
    var top = valShared[0], second = valShared[1];
    var topClear = Math.min(top.a, top.b) - Math.min(second.a, second.b) >= 3;
    var topOf = function (who) { return vals.slice().sort(function (x, y) { return y[who] - x[who] || x.key.localeCompare(y.key); }); };
    var tA = topOf('a'), tB = topOf('b');
    var gold = ['SD', 'ST', 'AC'];   // 見本の金枠：個人の動機に寄る価値観（星縁独自の目安）
    var traitNear = trait.slice().sort(function (x, y) { return x.gap - y.gap || x.key.localeCompare(y.key); });
    var traitFar = trait.slice().sort(function (x, y) { return y.gap - x.gap || x.key.localeCompare(y.key); });
    var near3 = all.slice().sort(function (x, y) { return x.gap - y.gap || Math.min(y.a, y.b) - Math.min(x.a, x.b) || x.key.localeCompare(y.key); }).slice(0, 3);
    var far3 = all.slice().sort(function (x, y) { return y.gap - x.gap || x.key.localeCompare(y.key); }).slice(0, 3);
    var r = function (k) { return all.filter(function (x) { return x.key === k; })[0]; };
    var pa = P.profile || {}, pb = Q.profile || {};
    var ch = [];
    var push = function (c) { c.no = ch.length + 1; ch.push(c); };
    var legend = { a: { name: A, mark: 'circle', line: 'solid', element: (P.attrs || {}).element || '' }, b: { name: B, mark: 'diamond', line: 'dashed', element: (Q.attrs || {}).element || '' } };

    // 結論の型（購入者の特性で選ぶ）
    var agy = r('AGY'), ref = r('REF'), rel = r('REL');
    var concl;
    if (agy.a >= 60 && agy.b >= 60) concl = { head: '行き先は交代で選ぶ。\n次に試す案も交代で。', why: '二人とも自分から方針を出しやすいので、決める順番を先に決めておくと気楽です。', keys: ['AGY', 'AUT'] };
    else if (agy.a < 45 && agy.b < 45) concl = { head: '候補は二つだけ出す。\n選ぶのは相手に任せてもいい。', why: '二人とも提案を控えやすいので、小さな候補を出す側を決めると動き出せます。', keys: ['AGY', 'REL'] };
    else if (ref.gap >= FAR && ref.b > ref.a) concl = { head: '目的は一緒に決める。\n遊び方は、その日に選ぶ。', why: B + 'さんは先に考えをまとめたい側、あなたは動きながら選びたい側です。', keys: ['REL', 'AGY', 'REF'] };
    else if (ref.gap >= FAR && ref.a > ref.b) concl = { head: '下調べはあなたが少しだけ。\n当日は相手の思いつきも歓迎する。', why: 'あなたは考えをまとめてから動きたい側、' + B + 'さんはその場で選びたい側です。', keys: ['REF', 'AGY', 'REL'] };
    else if (agy.gap >= FAR) concl = { head: (agy.a > agy.b ? 'あなたが提案し、\n' + B + 'さんの希望を一つ入れる。' : B + 'さんの提案に、\nあなたの希望を一つ添える。'), why: '方針を出す側がはっきりしている二人です。もう一人の希望が入る余地を残すと続けやすくなります。', keys: ['AGY', 'REL'] };
    else concl = { head: '短い時間から始めて、\n合う遊び方を一緒に探す。', why: '行動の傾向が近い二人です。近い分、遠慮して希望を言い出しにくくなることがあります。', keys: ['REL', 'AGY', 'REF'] };
    var leadOther = agy.b > agy.a + 5, leadMe = agy.a > agy.b + 5;
    var firstCheck = leadOther ? 'あなたの希望も予定に入るかどうか。' + B + 'さんの提案に一つ希望を添えると、二人で遊び方を決められるかが見えてきます。'
      : leadMe ? B + 'さんの希望が出てくるかどうか。候補を二つ出して選んでもらうと、相手の好みが見えてきます。'
        : 'どちらが先に案を出すか。最初は短い時間にして、決め方が自然に分かれるかを見てみましょう。';

    // 1 表紙
    push({ id: 'cover', en: 'PAIR ANALYSIS', title: '二人の相性解析', figure: { type: 'cover', total: sc.total, cats: sc.cats, a: { name: A, element: legend.a.element, type: a.typeName || '', date: a.diagnosedAt || '' }, b: { name: B, element: legend.b.element, type: b.typeName || '', date: b.diagnosedAt || '' } },
      blocks: [
        { kind: 'lead', title: A + 'さんが自分のペースで\n' + B + 'さんと楽しむには', text: 'あなたと' + B + 'さんは、' + (AXIS[traitNear[0].key].ja) + 'の傾向が近い二人です。違いが大きいのは「' + AXIS[traitFar[0].key].ja + '」。' + (traitFar[0].key === 'REF' || traitFar[0].key === 'C' ? 'あなたには、先に大枠を決めて、後から細かい希望を出せる関係が心地よさそうです。' : ACT[traitFar[0].key]), evidence: ev('axis:' + traitNear[0].key, 'axis:' + traitFar[0].key) },
        { kind: 'callout', title: '最初の約束で確かめたいこと', text: firstCheck, evidence: ev('axis:AGY', 'axis:REL') },
      ], note: '総合相性は ETI の診断傾向の近さを表す星縁独自の指標です。相手の気持ちは、実際のやりとりで確かめてください。' });

    // 2 概要
    var bothNew = r('O').b >= 60 && r('C').b >= 60;
    push({ id: 'overview', en: 'OVERVIEW', title: '何が、二人を近づける？', figure: { type: 'donuts', cats: sc.cats, valuesNear: valNear.map(function (x) { return x.key; }), gold: gold, valuesTotal: 10 },
      blocks: [
        { kind: 'p', text: '価値観のうち、二人が近いのは ' + valNear.length + ' / 10 項目です。', evidence: ev('value:' + top.key, 'values:near') },
        { kind: 'h', title: bothNew ? '新しいことが好きで、準備もしたい' : (AXIS[bigF.key].ja + 'の差が、遊び方の差になりやすい'), text: bothNew ? B + 'さんは未知の場所に惹かれ、そこへ行く道は調べておきたいタイプ。' + (r('C').a < 50 ? 'あなたは慣れた場所でも、その場で予定を変えられるほうが気楽そうです。' : 'あなたも準備をしておきたい側です。') : more(bigF.key, bigF, B), evidence: ev('axis:O', 'axis:C', 'axis:' + bigF.key) },
        { kind: 'callout', title: 'この二人なら、誘い方はこう変わる', text: 'あなたからは「今夜、' + (r('O').b >= 55 ? '初めての場所' : 'いつもの場所') + 'を一緒に見ない？' + (r('C').b >= 55 ? '　行き方は先に送るね' : '') + '」。' + B + 'さんからは「' + (r('REF').b >= 55 ? '入口まで調べたよ。' : '') + 'その先は' + A + 'さんの気になる方に行こう」。', evidence: ev('axis:O', 'axis:C', 'axis:REF') },
      ], note: '各円は分野内の近さ。総合は気質を40%、行動と価値観を各30%として、丸める前の値から算出しています。緑は100点尺度で差が10点以内の価値観。分類は星縁独自の目安です。' });

    // 3〜5 レーダー
    var radar = function (id, en, title, rows, n, f, body) {
      push({ id: id, en: en, title: title, figure: { type: 'radar', axes: rows.map(function (x) { return { key: x.key, ja: x.ja, a: x.a, b: x.b }; }), near: n.key, far: f.key }, blocks: body, note: '中心から外へ行くほど、その傾向が強く表れます。' });
    };
    radar('bigfive', 'BIG FIVE', '一緒にいて、気楽なところ', big, bigN, bigF, [
      { kind: 'h', title: AXIS[bigN.key].ja + 'が近い', text: 'あなたも' + B + 'さんも「' + side(bigN.key, (bigN.a + bigN.b) / 2) + '」側です。' + (bigN.key === 'A' ? '自分の希望を伝えたうえで、二人が納得できる案を探しやすい組み合わせです。' : 'この点では、説明しなくても通じやすいでしょう。'), evidence: ev('axis:' + bigN.key) },
      { kind: 'h', title: '違うのは、' + AXIS[bigF.key].ja, text: more(bigF.key, bigF, B) + (bigF.key !== 'N' && r('N').gap >= FAR ? '情緒反応性にも差があり、予定の変更をどれくらい気にするかは、人によって違いそうです。' : ''), evidence: ev('axis:' + bigF.key, r('N').gap >= FAR ? 'axis:N' : '') },
      { kind: 'callout', title: bigF.key === 'C' && bigF.a < bigF.b ? 'あなたが急に予定を変えたくなったら' : 'あなたから試せること', text: ACT[bigF.key], evidence: ev('axis:' + bigF.key) },
    ]);
    radar('style', 'STYLE', '二人が動き出すタイミング', sty, styN, styF, [
      { kind: 'h', title: ref.a <= ref.b ? 'あなたは動きながら考えやすい' : 'あなたは考えてから動きやすい', text: (ref.a <= ref.b ? 'あなたはその場で調整する余地を残しやすく、' + B + 'さんは先に考えをまとめてから動きやすい傾向です。' : 'あなたは先に考えをまとめたい側、' + B + 'さんはその場で調整しやすい側です。') + (styF.key === 'REF' ? '二人の行動特性で最も開きがあるのが、この熟考の軸です。' : '二人の行動特性で最も開きがあるのは「' + AXIS[styF.key].ja + '」です。'), evidence: ev('axis:REF', 'axis:' + styF.key) },
      { kind: 'h', title: agy.b > agy.a ? B + 'さんに任せると、楽な部分もある' : 'あなたが方針を出すと、進みやすい', text: agy.b > agy.a ? B + 'さんは自分から方針を出す傾向も強め。あなたが候補を絞るのを負担に感じる日には、頼もしく映りそうです。' : 'あなたは' + B + 'さんより方針を出しやすい側。相手の希望を一つ聞いてから決めると、任せきりにされた感じが減ります。', evidence: ev('axis:AGY') },
      { kind: 'callout', title: 'あなたが選びたい部分は先に伝える', text: ACT.AGY, evidence: ev('axis:AGY', 'axis:AUT') },
    ]);
    radar('values', 'VALUES', '何を大切にしているか', vals, nearest(vals), valF, [
      { kind: 'h', title: topClear ? '二人が最も大切にするのは「' + AXIS[top.key].ja + '」' : '二人とも上位にあるのは「' + AXIS[top.key].ja + '」「' + AXIS[second.key].ja + '」', text: 'あなたも' + B + 'さんも、' + AXIS[top.key].long + 'に重きを置いています。' + (top.key === 'BE' ? 'あなたが相手のために使った時間を、' + B + 'さんも価値のあるものとして受け取りやすそうです。' : 'その価値観に沿った遊び方なら、二人とも満足しやすいでしょう。'), evidence: ev('value:' + top.key, topClear ? '' : 'value:' + second.key) },
      { kind: 'h', title: '差が出るのは「' + AXIS[valF.key].ja + '」', text: (valF.b > valF.a ? B + 'さんは「' + AXIS[valF.key].long + '」をより重視します。' : 'あなたは「' + AXIS[valF.key].long + '」をより重視します。') + (valF.key === 'ST' || valF.key === 'AC' ? 'あなたが十分楽しんだ頃に、' + B + 'さんは次の目標に興味が向くかもしれません。' : '何を一緒に選ぶかで、差が出やすいところです。'), evidence: ev('value:' + valF.key) },
      { kind: 'callout', title: 'あなたが確かめたいこと', text: '自分が満足したところで終えても、相手が気持ちよく見送ってくれるか。無理なく続けられる関係かを考える手がかりです。', evidence: ev('value:' + valF.key) },
    ]);

    // 6 属性
    var at = P.attrs || {}, bt = Q.attrs || {};
    var attrRow = function (kind, ja, x, y) {
      if (!x || !y) return { kind: kind, ja: ja, a: x || '未取得', b: y || '未取得', title: '', text: '診断結果の' + ja + 'がそろっていないため、この項目は比べていません。' };
      var dx = ATTR[kind][x] || x, dy = ATTR[kind][y] || y;
      var text = kind === 'element' ? (x === y ? '同じ' + x + '元素の二人。似た感じ方をしやすいぶん、どちらが先に声をかけるかは決めておくと楽です。' : A + 'さんは「' + dx + '」、' + B + 'さんは「' + dy + '」。' + (r('REL').a >= 55 ? A + 'さんが仲間の小さな反応に気づき、' : '') + B + 'さんが' + (r('O').b >= 55 ? '新しい行き先を提案する。' : '慣れた流れで支える。'))
        : kind === 'weapon' ? '初めての秘境で、' + A + 'さんは「' + dx + '」、' + B + 'さんは「' + dy + '」に向かいやすいかもしれません。二人とも支援役を選んだら、「今日は誰を使いたかった？」と先に聞いてみましょう。'
          : '「' + dx + '」と「' + dy + '」。順番に行き先を選ぶと公平ですが、毎回きっちり交代すると義務にもなります。「今日はお任せ」も一つの選択にすると、二人とも希望を言いやすくなります。';
      return { kind: kind, ja: ja, a: x, b: y, title: x === y && kind !== 'nation' ? dx + 'どうし' : dx + 'と、' + dy, text: text };
    };
    var attrs = [attrRow('element', '元素', at.element, bt.element), attrRow('weapon', '武器種', at.weapon, bt.weapon), attrRow('nation', '国家', at.nation, bt.nation)];
    push({ id: 'elements', en: 'ELEMENTS', title: (at.element && bt.element ? at.element + 'と' + bt.element + 'が出会う場所' : '二人の診断属性'), figure: { type: 'attrs', rows: attrs.map(function (x) { return { ja: x.ja, a: x.a, b: x.b }; }) },
      blocks: attrs.map(function (x) { return { kind: 'h', title: x.title, text: x.text, evidence: ev('attr:' + x.kind) }; }),
      note: '三つの属性は ETI の傾向を物語として読むための比喩です。総合相性への追加点はありません。診断の元素と「好きな元素」は別のものです。' });

    // 7 キャラ一致度
    var mc = mirrorCompare(P.mirror, Q.mirror);
    var oshiA = (pa.oshi || []).slice(0, 3), oshiB = (pb.oshi || []).slice(0, 3);
    push({ id: 'mirror', en: 'MIRROR', title: mc.ok && mc.common ? '二人に近いのは、' + mc.common.name : 'キャラクターとの一致度', figure: { type: 'mirror', ok: mc.ok, rows: mc.ok ? mc.rows : [], reason: mc.ok ? '' : mc.reason },
      blocks: mc.ok ? [
        { kind: 'h', title: 'この中で' + A + 'さんは' + mc.topA + '、' + B + 'さんは' + mc.topB + 'が一番', text: (mc.common ? '二人それぞれの上位に入るのは' + mc.common.name + '。' : '双方の候補に共通する人はいませんでした。') + (mc.even ? '一致度の差がいちばん小さいのは' + mc.even.name + 'です。「二人ともよく似ている人」と「二人が同じくらい似ている人」は、違うんですね。' : ''), evidence: ev('mirror') },
        { kind: 'h', title: '自分に似た人と、友達になりたい人は同じ？', text: '「' + (mc.common ? mc.common.name : mc.topA) + 'と' + (mc.even ? mc.even.name : mc.topB) + '、自分に近いと思うのはどっち？」。選んだ理由を聞いたら、次は「じゃあ、友達になりたいのは？」。似た人と、一緒にいたい人の違いから、相手が友達に求めるものが見えてきます。', evidence: ev('mirror') },
        { kind: 'callout', title: '推しとは別のものです', text: '診断で似ているキャラクターと、本人が好きな推しは違います。' + (oshiB.length ? B + 'さんの推しは' + oshiB.join('・') + '。' : '') + (oshiA.length ? 'あなたの推しは' + oshiA.join('・') + '。' : '') + '話題にするなら、推しを先に聞くのが自然です。', evidence: ev('mirror', oshiB.length ? 'profile:oshi' : '') },
      ] : [{ kind: 'p', text: mc.reason === 'version' ? '二人のキャラクター照合の版が違うため、並べていません。' : 'キャラクター照合の結果がそろっていないため、この章は未取得として扱います。総合相性には影響しません。', evidence: ev('mirror') }],
      note: '数値は各自とキャラクターとの一致度です。片方の候補にだけ入る人は、もう片方を「―」と表示します。' });

    // 8 近い・遠い
    push({ id: 'distance', en: 'DISTANCE', title: '近いところ、遠いところ', figure: { type: 'dumbbell', rows: near3.concat(far3).map(function (x) { return { key: x.key, ja: x.ja, a: x.a, b: x.b }; }), split: 3 },
      blocks: [
        { kind: 'h', title: '上の三つは、気持ちが重なりやすい部分', text: 'あなたと' + B + 'さんは、' + near3.map(function (x) { return '「' + x.ja + '」'; }).join('') + 'が近い二人です。', evidence: near3.map(function (x) { return (CAT_OF[x.key] === 'values' ? 'value:' : 'axis:') + x.key; }) },
        { kind: 'h', title: '下の三つは、進め方が分かれやすい部分', text: [['b', B + 'さんは'], ['a', 'あなたは']].map(function (w) { var xs = far3.filter(function (x) { return w[0] === 'b' ? x.b > x.a : x.a >= x.b; }); return xs.length ? w[1] + xs.map(function (x) { return '「' + x.ja + '」'; }).join('') + 'が' + (w[0] === 'b' ? 'あなた' : B + 'さん') + 'より強め' : ''; }).filter(Boolean).join('、') + '。点差だけで良し悪しは決まりません。あなたにとって楽か、負担かで考えてみてください。', evidence: far3.map(function (x) { return (CAT_OF[x.key] === 'values' ? 'value:' : 'axis:') + x.key; }) },
        { kind: 'callout', title: 'あなたが重視するのはどちら？', text: '面白い提案をしてくれる人と遊びたいか、その日の気分で決められる人と遊びたいか。ここで相手の行動の受け止め方が変わりそうです。', evidence: far3.map(function (x) { return (CAT_OF[x.key] === 'values' ? 'value:' : 'axis:') + x.key; }) },
      ], note: '金の線が長いほど差が大きい軸です。' });

    // 9 結論
    var easy = leadOther ? { t: '行き先を考える負担が減る', x: B + 'さんの提案が、新しい遊びのきっかけになります。' } : leadMe ? { t: '自分のペースで決められる', x: 'あなたの案に' + B + 'さんが合わせてくれやすい組み合わせです。' } : { t: '決め方で揉めにくい', x: '動き出す傾向が近いので、相談が短く済みます。' };
    var hard = ref.gap >= FAR || r('C').gap >= FAR ? { t: '予定を変えたいときに遠慮', x: '準備してくれた相手に、途中で希望を言いにくくなることも。' } : rel.a >= 60 && rel.b < 50 ? { t: '合わせすぎて疲れる', x: 'あなたが相手のペースに合わせ続けると、楽しさより気疲れが残ることも。' } : { t: '本音を言い出しにくい', x: '近い分、遠慮して希望を後回しにしやすいかもしれません。' };
    push({ id: 'fit', en: 'YOUR FIT', title: B + 'さんと、どんな友達に？', figure: { type: 'dumbbell', rows: concl.keys.map(function (k) { var x = r(k); return { key: k, ja: x.ja, a: x.a, b: x.b }; }), split: 0, caption: '結論の根拠になった行動特性' },
      blocks: [
        { kind: 'conclusion', title: A + 'さんへの結論', text: concl.head, sub: 'この形なら、あなたから誘ってみる価値があります。' + concl.why, evidence: concl.keys.map(function (k) { return 'axis:' + k; }) },
        { kind: 'pair', items: [{ tag: '楽になりそう', title: easy.t, text: easy.x }, { tag: '疲れそう', title: hard.t, text: hard.x }], evidence: ev('axis:AGY', 'axis:REF', 'axis:REL') },
        { kind: 'callout', title: '最初の約束で見るところ', text: 'あなたが希望を一つ出したとき、相手もその希望を受けて一緒に考えてくれるか。', evidence: ev('axis:REL', 'axis:AGY') },
      ], note: '低い総合点でも、条件が合う活動を選ぶ・距離を保つという選び方があります。' });

    // 10 共通の動機と表し方
    var exprA = rel.a >= agy.a ? { t: '相手の案を\n受け入れる', x: '相手に合わせることが、あなたなりの気遣い。' } : { t: '自分から\n案を出す', x: '先に動いて場を作ることが、あなたなりの気遣い。' };
    var exprB = ref.b >= 60 || agy.b >= 60 ? { t: '調べて、次を\n提案する', x: '準備や提案で相手の役に立とうとしやすい。' } : { t: 'そばで\n支える', x: '相手のペースに合わせて手を貸しやすい。' };
    push({ id: 'together', en: 'TOGETHER', title: '気遣いは似ている。\n表し方が違う。', figure: { type: 'branch', motive: AXIS[top.key].long, a: { name: 'あなた', title: exprA.t, text: exprA.x }, b: { name: B + 'さん', title: exprB.t, text: exprB.x } },
      blocks: [
        { kind: 'h', title: '好みは、伝えた分だけ相手に見える', text: (rel.a >= agy.a ? 'あなたが案に合わせていると、' + B + 'さんには同じ好みに見えることも。' : 'あなたが先に決めていると、' + B + 'さんの好みが見えにくくなることも。') + (r('O').b > r('O').a + 10 ? '気に入った遊びを繰り返したいあなたに、' + B + 'さんは新しい挑戦を提案するかもしれません。' : ''), evidence: ev('axis:REL', 'axis:AGY', 'axis:O', 'value:' + top.key) },
        { kind: 'callout', title: '次の提案を受ける前に', text: '前回もう一度やりたいと思ったことを、一つ伝えてみましょう。', evidence: ev('axis:REL') },
      ] });

    // 11 誘う前の確認（プロフィールで分かること／一つ聞くこと）
    var know = function (v) { return v && (!Array.isArray(v) || v.length); };
    var wl = pb.welcome || {};
    var ov = overlap(pa.hours, pb.hours, !!X.sameTz);
    var cards = [
      { id: 'purpose', title: '交流の目的', known: know(pb.lookingFor) ? B + 'さんのプロフィール：' + pb.lookingFor.slice(0, 2).join('・') : '', ask: '友達として気軽に遊びたいのか、固定メンバーを探しているのか', q: '一緒に遊ぶなら、気軽に何度か遊ぶ感じがいいですか？', evidence: 'profile:lookingFor' },
      { id: 'voice', title: '通話と人数', known: wl.vc ? 'VC：' + ({ yes: '歓迎', later: '仲良くなってから', no: '控えてほしい' }[wl.vc] || '') : pb.vc ? pb.vc : '', ask: '最初はゲーム内チャットだけでも大丈夫か', q: '最初はゲーム内チャットだけでも大丈夫ですか？', evidence: 'profile:vc' },
      { id: 'time', title: '時間と頻度', known: ov && !ov.none ? '重なる時間：' + ov.from + '〜' + ov.to + '（プロフィールの時間帯）' : ov && ov.none ? '公開されている時間帯は重なっていません' : pb.hours ? B + 'さんの時間帯：' + pb.hours : '', ask: '都合のよい時間帯', q: '遊びやすい時間帯を一つ教えてもらえますか？', evidence: 'profile:hours' },
      { id: 'play', title: '遊び方', known: know(pb.playstyle) ? pb.playstyle.slice(0, 3).join('・') : '', ask: '推しを使って遊ぶか、効率よく進めたいか', q: '遊ぶ時は、推しを使いたい派ですか？', evidence: 'profile:playstyle' },
    ];
    var unknown = cards.filter(function (c) { return !c.known; })[0] || cards[1];
    push({ id: 'before', en: 'BEFORE YOU ASK', title: '誘う前の、4つの確認', figure: { type: 'checks', cards: cards.map(function (c) { return { id: c.id, title: c.title, known: c.known, ask: c.ask }; }) },
      blocks: [
        { kind: 'p', text: '自分が譲りたくない条件を一つ決めて、相手のプロフィールを見てみましょう。', evidence: [] },
        { kind: 'callout', title: '書かれていない条件は、一つだけ聞く', text: '「' + unknown.q + '」', evidence: ev(unknown.evidence) },
      ], note: '年齢・性別などの情報から性格や行動を推定することはしません。' });

    // 12 最初の声かけ
    var common = (pb.likes || []).filter(function (x) { return (pa.likes || []).indexOf(x) >= 0; }).concat((pb.playstyle || []).filter(function (x) { return (pa.playstyle || []).indexOf(x) >= 0; }));
    var topic = common[0] || (pb.likes || [])[0] || (pb.playstyle || [])[0] || '';
    var dmOk = wl.dm === 'yes', multiOk = wl.multi === 'yes' || (pb.lookingFor || []).some(function (x) { return /マルチ/.test(x); });
    var line1 = topic ? (common[0] ? '私も「' + topic + '」が好きです。最近よかったことってありますか？' : '「' + topic + '」が好きなんですね。最近のおすすめってありますか？') : '原神で、最近いちばん楽しかったことって何ですか？';
    var line2 = multiOk ? '今度、20分くらい一緒に' + (common[0] || '探索') + 'しませんか？' + (r('O').a >= 50 ? ' 私は寄り道するのが好きです。' : '') + '行きたい場所があればぜひ！' : '';
    push({ id: 'contact', en: 'FIRST CONTACT', title: '自分から、どう声をかける？', figure: { type: 'steps', steps: ['相手の好きなこと', '一緒にしたいこと', '時間の目安'] },
      blocks: [
        { kind: 'p', text: B + 'さんに見通しが伝わり、あなたにも当日選ぶ余地が残る誘い方です。', evidence: ev('axis:REF', 'axis:REL') },
        { kind: 'line', title: 'まだ話したことがない', text: line1, sub: topic ? (common[0] ? '二人のプロフィールに共通する話題です。' : B + 'さんが公開している好みから、答えやすい話題を一つ。') : '共通の話題が見つからない時は、好みを尋ねる短い質問から。', evidence: ev(topic ? 'profile:likes' : '') },
        line2 ? { kind: 'line', title: 'マルチ歓迎で、予定が合いそう', text: line2, evidence: ev('profile:welcome', 'profile:lookingFor') } : { kind: 'p', text: B + 'さんはマルチの歓迎を書いていません。まずは会話から始めましょう。', evidence: ev('profile:welcome') },
        { kind: 'callout', title: 'まだ誘うのは緊張するなら', text: '共感したところにハートを一つ。会話が始まったら、相手の答えに自分の好きなことも少し添えてみましょう。', evidence: [] },
      ], note: '例文の趣味や時間は自分の希望に合わせ、連絡は相手が歓迎している方法で。' + (dmOk ? '' : B + 'さんは DM の歓迎を書いていないため、公開の場やハートからが無難です。') });

    // 13 反応
    push({ id: 'response', en: 'RESPONSE', title: '反応を見て、次を決める', figure: { type: 'table', rows: [
      ['希望を聞き返す', '自分の希望を一つ伝え、短い約束をしてみる。'],
      ['その日は難しい', '別日を提案されたら都合を返す。日程が決まらなければ、いったん相手に任せる。'],
      ['返事が短い・まだ来ない', '誘いを重ねず、返事が来たときに内容を見て考える。'],
      ['誘うのはいつも自分', agy.a >= 60 && agy.b < 50 ? 'あなたが方針を出しやすい組み合わせです。相手も行き先や日程を提案するか振り返り、負担を感じたら次は任せてもいい。' : '相手も行き先や日程を提案するか振り返る。負担を感じたら次の誘いは任せてもいい。'],
      ['希望を押しつけられる・断っても通話や個人情報を求める', '会話を切り上げる。必要ならブロックや通報を使う。'],
    ] }, blocks: [{ kind: 'p', text: 'あなたの希望が、二人の予定にどう取り入れられるかを見てください。', evidence: ev('axis:AGY') }], note: '実際の反応に応じた目安です。' });

    // 14 振り返り
    push({ id: 'decision', en: 'YOUR DECISION', title: 'もう一度、私から誘っていい？', figure: { type: 'reflect', items: ['好きなキャラや、行き先を選べた？', '黙っている時間や、先に抜けるときも気楽だった？', '次も一緒にやりたいことがある？'] },
      blocks: [
        { kind: 'p', text: '相手が楽しんだかと同じくらい、あなたがどう過ごせたかを思い出してみましょう。', evidence: [] },
        { kind: 'h', title: 'また会いたい', text: '楽しかったことを一つ添えて誘う。' + (r('ST').b >= 60 || r('O').b >= 60 ? '新しい目標を好む' + B + 'さんには、前回の続きに小さな変化を提案してみても。' : '慣れた遊び方を好む' + B + 'さんには、前回と同じ流れをもう一度。'), evidence: ev(r('ST').b >= 60 ? 'value:ST' : 'axis:O') },
        { kind: 'h', title: '楽しかったけれど、少し疲れた', text: '次は時間を短くする、チャットだけにするなど、負担だった部分を一つ変えてみる。', evidence: [] },
        { kind: 'h', title: '希望を伝えるたびに我慢が増える', text: '今の距離を保って大丈夫。自分の希望も言える相手に時間を使いましょう。', evidence: [] },
      ] });

    // ---- 第40回：完成版の章（他己理解・合図・補い合い・ある夜・距離）と並べ替え ----
    var byId = {}; ch.forEach(function (c) { byId[c.id] = c; });
    var KEY = function (k) { return (CAT_OF[k] === 'values' ? 'value:' : 'axis:') + k; };
    var NM = function (w) { return w === 'a' ? 'あなた' : B + 'さん'; };
    var hiOf = function (k) { var x = r(k); return x.a >= x.b ? 'a' : 'b'; };
    var lo = function (w) { return w === 'a' ? 'b' : 'a'; };

    // 1→2 概要を「二人の核」に。価値観の近さの文は価値観の章へ、誘い方の例は声かけの章へ
    var ovc = byId.overview, valNearP = ovc.blocks[0], inviteEx = ovc.blocks[2];
    // 第42回：価値観の近さ（何項目）は二人の核の図で示すため、価値観の章には移さない
    var catList = [['personality', '気質'], ['style', '行動'], ['values', '価値観']].map(function (c) { return { id: c[0], ja: c[1], v: sc.cats[c[0]] }; }).sort(function (x, y) { return y.v - x.v; });
    var tf = traitFar[0];
    var question = leadOther ? 'あなたは、決めてもらう楽さと、自分で選ぶ楽しさの、どちらを今ほしい？' : leadMe ? B + 'さんの希望を、どれくらい聞けていそう？' : '最初に声をかけるのは、どちらがいい？';
    var portrait = { id: 'portrait', en: 'PAIR PORTRAIT', title: '二人の核', figure: { type: 'portrait', cats: sc.cats, total: sc.total, valuesNear: ovc.figure.valuesNear, gold: ovc.figure.gold, valuesTotal: 10 },
      blocks: [
        { kind: 'facts', title: '三つの強い事実', items: [
          { text: '総合は' + sc.total + '。いちばん近いのは' + catList[0].ja + '（' + catList[0].v + '）。', num: catList.map(function (c) { return c.ja + c.v; }).join('・') },
          { text: '「' + near3[0].ja + '」がいちばん近い。', num: near3[0].ja + ' ' + near3[0].a + '・' + near3[0].b },
          { text: '差がいちばん大きいのは「' + far3[0].ja + '」。', num: far3[0].ja + ' ' + far3[0].a + '・' + far3[0].b },
        ], evidence: ev(KEY(near3[0].key), KEY(far3[0].key)) },
        { kind: 'callout', title: '一つの緊張', text: '二人とも「' + AXIS[top.key].long + '」を大切にしている。でも、そのための動き方は「' + tf.ja + '」で分かれます。同じ思いが、違う形で表に出る二人です。', evidence: ev('value:' + top.key, KEY(tf.key)) },
        { kind: 'h', title: '読み進める問い', text: question, evidence: concl.keys.map(function (k) { return 'axis:' + k; }) },
        { kind: 'guide', title: 'この後の読み方', items: ['相手を知る — ' + B + 'さんという人、合図の送り方', '二人を重ねる — 近さと違い、ある夜の二人', '旅に誘う — 結論、誘い方、距離の縮め方'], evidence: [] },
      ], note: '総合相性は ETI の診断傾向の近さで、相性の良し悪しの判定ではありません。性格が似ていること自体が関係の満足に与える影響は小さい、という研究が多くあります。続く章では、相手そのものの傾向と、二人の関わり方を読みます。' };

    // 他己理解：相手だけを見る
    var rowsW = function (w) { var o = lo(w); return all.map(function (x) { return { key: x.key, ja: x.ja, v: x[w], o: x[o] }; }); };
    var rb = rowsW('b');
    var peaks = rb.slice().sort(function (x, y) { return y.v - x.v || x.key.localeCompare(y.key); }).slice(0, 4);
    var valleys = rb.slice().sort(function (x, y) { return x.v - y.v || x.key.localeCompare(y.key); }).filter(function (x) { return peaks.indexOf(x) < 0; }).slice(0, 2);
    var glad = [], strain = [];
    peaks.forEach(function (x) { if (glad.length < 2 && GLAD[x.key][0]) glad.push({ text: GLAD[x.key][0], k: x }); });
    valleys.forEach(function (x) { if (glad.length < 3 && GLAD[x.key][1]) glad.push({ text: GLAD[x.key][1], k: x }); });
    peaks.forEach(function (x) { if (strain.length < 1 && STRAIN[x.key][0]) strain.push({ text: STRAIN[x.key][0], k: x }); });
    valleys.forEach(function (x) { if (strain.length < 2 && STRAIN[x.key][1]) strain.push({ text: STRAIN[x.key][1], k: x }); });
    peaks.forEach(function (x) { if (strain.length < 2 && STRAIN[x.key][0] && strain.every(function (y) { return y.k !== x; })) strain.push({ text: STRAIN[x.key][0], k: x }); });
    var tag = function (x) { return x.ja + ' ' + x.v; };
    var partner = { id: 'partner', en: 'WHO THEY ARE', title: B + 'さんという人', figure: { type: 'peaks', who: 'b', name: B, rows: peaks.concat(valleys).map(function (x) { return { key: x.key, ja: x.ja, v: x.v, o: x.o }; }), split: peaks.length },
      blocks: [
        { kind: 'h', title: '山にあるのは「' + peaks[0].ja + '」「' + peaks[1].ja + '」', text: B + 'さんは、' + PEAK[peaks[0].key][0] + '人。' + PEAK[peaks[1].key][0] + 'ところもあります。谷にあるのは「' + valleys[0].ja + '」で、' + PEAK[valleys[0].key][1] + '人です。', evidence: [KEY(peaks[0].key), KEY(peaks[1].key), KEY(valleys[0].key)] },
        { kind: 'traits', title: B + 'さんが嬉しいこと・負担になりやすいこと', good: glad.map(function (g) { return { text: g.text, by: tag(g.k) }; }), bad: strain.map(function (g) { return { text: g.text, by: tag(g.k) }; }), evidence: glad.concat(strain).map(function (g) { return KEY(g.k.key); }) },
        { kind: 'callout', title: 'これは' + B + 'さん自身の傾向です', text: (b.typeName ? '診断名は「' + b.typeName + '」。' : '') + 'あなたとの比較ではありません。初めて話す前に、ここだけ読んでおくのもおすすめです。', evidence: ev(mc.ok ? 'mirror' : '') },
      ], note: '性格の「近さ」より、相手そのものの傾向のほうが関係の満足に関わる、とする研究があります。ここでは比べるのをやめて、' + B + 'さんだけを見ます。100点尺度で、50が中ほどです。' };

    // 合図（bid）の送り方・受け取り方
    var bidsOf = function (w) {
      var x = function (k) { return r(k)[w]; }, out = [];
      out.push(x('E') >= 55 ? { t: '見つけたものをすぐ共有する', x: '景色のスクショやガチャの結果。「見て」は「一緒に楽しんで」の合図です。', k: 'axis:E' } : { t: '短い反応で気持ちを伝える', x: 'スタンプ一つ、「いいね」一つにも気持ちが入っています。', k: 'axis:E' });
      out.push(x('AGY') >= 60 ? { t: '「今から行かない？」と具体的に誘う', x: '日時と行き先が入った誘いは、本気の合図です。', k: 'axis:AGY' } : x('REF') >= 60 ? { t: '調べた情報を送る', x: '攻略やイベントの情報は、「一緒に行けたら」という合図かもしれません。', k: 'axis:REF' } : { t: '相手の話に乗る形で近づく', x: '自分から誘うより、「いいね、私も」と返すのが合図です。', k: 'axis:AGY' });
      return out;
    };
    var bb = bidsOf('b'), ba = bidsOf('a');
    var miss = r('E').b >= 55 && r('E').a < 50 ? 'あなたの短い反応は、にぎやかに共有する' + B + 'さんには少し静かに見えるかもしれません。一言だけ言葉を添えると、ちゃんと届きます。'
      : r('E').a >= 55 && r('E').b < 50 ? B + 'さんの反応が短くても、関心がないとは限りません。スタンプ一つも合図として受け取ってみてください。'
        : '二人の合図の出し方は近いので、気づかないまま過ぎることは少なそうです。返す早さより、続けることを大切に。';
    var bids = { id: 'bids', en: 'BIDS', title: '小さな合図に、気づけるか', figure: { type: 'bids', cols: [{ who: 'b', name: B + 'さんの合図', items: bb }, { who: 'a', name: 'あなたの合図', items: ba }] },
      blocks: [
        { kind: 'h', title: '応えるのは、一言でいい', text: '関係が長く続く二人は、相手の小さな合図によく応えている、という研究があります（新婚夫婦の追跡では、続いた二人は合図の約86%、別れた二人は約33%に応えていました）。', evidence: [] },
        { kind: 'callout', title: '見落としやすいところ', text: miss, evidence: ev('axis:E') },
      ], note: '研究は Gottman らによる夫婦の観察で、友人関係にそのまま当てはまるとは限りません。合図の出し方は ETI の傾向からの推測です。' };

    // 補い合い・すれ違い（Gallup の「いちばん良い時／補い合う／緊張が出る」の形）
    var compCand = trait.filter(function (x) { return x.gap >= 15 && Math.max(x.a, x.b) >= 55; }).sort(function (x, y) { return y.gap - x.gap; });
    var cp = compCand[0] || traitFar[0], cpH = hiOf(cp.key), cpL = lo(cpH);
    var tenC = traitFar.filter(function (x) { return x.key !== cp.key; })[0] || traitFar[0];   // 第42回：すれ違いは気質・行動の差だけから
    var tenB = tenC.b >= tenC.a, tenText = STRAIN[tenC.key][tenB ? 0 : 1] || STRAIN[tenC.key][0];
    var tg = byId.together;
    var complement = { id: 'complement', en: 'AT OUR BEST', title: '補い合うところ、すれ違うところ', figure: tg.figure,
      blocks: [
        { kind: 'h', title: 'いちばん良い時の二人', text: NM(cpH) + 'が「' + PEAK[cp.key][0] + '」、' + NM(cpL) + 'が「' + PEAK[cp.key][1] + '」。役割が自然に分かれるので、一人では行かない場所まで、二人なら行けそうです。', evidence: [KEY(cp.key)] },
        { kind: 'h', title: 'すれ違いやすいのは、ここ', text: tenText ? 'あなたが「' + PEAK[tenC.key][tenB ? 1 : 0] + '」ぶん、' + B + 'さんには「' + tenText + '」が負担になる場面があるかもしれません。どちらが悪いのではなく、「' + tenC.ja + '」の向きの違いです。' : '「' + tenC.ja + '」の差が、進め方の違いとして出やすいところです。', evidence: [KEY(tenC.key)] },
      ].concat(tg.blocks), note: '二人の共通の動機は、価値観で二人とも高いものから選んでいます。' };

    // ある夜の二人（観察候補）
    var step = function (time, title, k, hiT, loT, eqT) {
      var x = r(k), h = hiOf(k);
      return { time: time, title: title, key: KEY(k), gap: x.gap, lines: x.gap < NEAR ? [{ who: 'both', text: eqT }] : [{ who: h, text: hiT }, { who: lo(h), text: loT }] };
    };
    var steps = [
      step('21:30', '集合', 'AGY', '「そろそろ行く？」と声をかける', '「行こう」と返して準備する', 'どちらからともなく集まる'),
      step('21:40', '行き先を決める', 'REF', '開催中のイベントや素材の場所を調べてくる', r('O')[lo(hiOf('REF'))] >= 55 ? '「とりあえずあっち！」と指をさす' : '「いつもの所でいい？」と提案する', '二人で地図を見ながら決める'),
      step('22:00', '秘境で', 'ROL', '任された役を最後まで続ける', '状況を見て役を変える', '役を決めて、そのまま最後まで'),
      step('22:20', '素材が一つ足りない', 'C', '「来週またやろう」と次の予定に入れる', '「せっかくだし寄り道しよう」と切り替える', 'どうするか、その場で相談する'),
      step('22:40', 'ひと休みの雑談', 'E', '話題を次々に出す', '相づちを打ちながら景色を眺める', '同じくらいのペースで話す'),
      step('23:00', '解散', 'ST', '「最後にもう一回だけ」', '「今日はここまで、楽しかった」', '二人とも満足して解散'),
      step('翌日', 'メッセージ', 'BE', '「昨日ありがとう」と先に送る', '昨日のスクショで返す', 'どちらからともなく「昨日楽しかった」'),
    ];
    var big1 = steps.slice().sort(function (x, y) { return y.gap - x.gap; })[0];
    var scene = { id: 'scene', en: 'ONE NIGHT', title: 'ある夜のマルチ', figure: { type: 'timeline', steps: steps },
      blocks: [
        { kind: 'p', text: '二人で遊ぶ一晩を、ETI の傾向から描いた観察候補です。実際の夜と答え合わせしてみてください。', evidence: [] },
        { kind: 'callout', title: 'いちばんズレやすいのは「' + big1.title + '」の場面', text: big1.key === 'axis:C' ? '予定どおりに終えたいか、寄り道を楽しみたいか。始める前に「今日は何時まで？」と一言決めておくと、二人とも気持ちよく切り替えられます。' : big1.key === 'value:ST' ? 'もう少し遊びたい側と、満足して終えたい側。「あと一回」の回数を先に決めておくと、どちらも我慢しすぎません。' : big1.key === 'axis:REF' ? '調べてから決めたい側と、すぐ動きたい側。行き先は前日に一つだけ決めておき、当日の寄り道は自由にしてみましょう。' : (ACT[big1.key.split(':')[1]] || '最初に一言、どうしたいかを伝え合いましょう。'), evidence: [big1.key] },
      ], note: '時刻と出来事は例です。名前の位置は、その傾向が強い側です。' };

    // 距離の縮め方（Hall 2018 の時間の目安）
    var dualC = r('C').a >= 55 && r('C').b >= 55;
    var weekly = ov && !ov.none ? '二人の時間帯（' + ov.from + '〜' + ov.to + '）なら、週2回・1時間ずつで半年ほどです。' : '';
    var road = { id: 'roadmap', en: 'THE ROAD', title: '友達になるまでの、旅の距離', figure: { type: 'road', stages: [
      { hours: 'はじめ', name: '知り合い', text: '最初は20分。' + (topic ? '話題は「' + topic + '」から。' : '好みを尋ねる短い質問から。') },
      { hours: '約50時間', name: '気軽な仲間', text: (dualC ? '曜日と時間を決めて、続けやすい形に。' : '決まりは作らず、気が向いた時に一声かける形で。') + weekly },
      { hours: '約90時間', name: '友達', text: '原神以外の話も少しずつ。' + (glad[0] ? B + 'さんが嬉しいのは、' + glad[0].text + '。' : '') },
      { hours: '200時間〜', name: '親しい友達', text: strain[0] ? '「' + strain[0].text + '」を避けられる関係。言わなくても分かる、が増えていきます。' : '言わなくても分かる、が増えていきます。' },
    ] },
      blocks: [
        { kind: 'p', text: '友達になるには、一緒に過ごす時間が要ります。ゲームで遊ぶ時間も、その時間に数えられます。', evidence: [] },
        { kind: 'callout', title: '急がなくていい', text: '時間は目安で、ノルマではありません。' + (r('REL').b >= 60 ? B + 'さんは相手のペースをよく見ている人です。あなたのペースを伝えておくと、合わせすぎを防げます。' : '会えない期間があっても、合図を一つ返すだけで関係は続きます。'), evidence: ev(r('REL').b >= 60 ? 'axis:REL' : '') },
      ], note: '時間は、新しい土地に移った大人と大学1年生を対象にした研究（Hall, 2018）の推定です。一緒に作業するだけの時間は数えにくいとされています。' };


    // ---- 第42回：14章・4部に再構成（結果がわかる／相手を知る／二人を比べる／関わってみる） ----
    byId.portrait = portrait; byId.partner = partner; byId.bids = bids; byId.complement = complement; byId.scene = scene; byId.roadmap = road;
    var tf2 = traitFar[0];
    // 表紙：本文は二人を説明する一文だけ
    byId.cover.blocks = [{ kind: 'lead', title: '', text: 'あなたと' + B + 'さんは、二人とも「' + AXIS[top.key].long + '」を大切にしながら、「' + tf2.ja + '」で動き方が分かれる二人です。', evidence: ev('value:' + top.key, KEY(tf2.key)) }];
    // 二人の核：要約の主役は「点差の順位」ではなく、二人とも強く持つ価値観
    portrait.blocks[0].items[1] = { text: '二人とも「' + AXIS[top.key].long + '」を強く大切にしている。', num: top.ja + ' ' + top.a + '・' + top.b };
    portrait.blocks[3].items = ['相手を知る — ' + B + 'さんという人、似ているキャラクター', '二人を比べる — 気質・行動・価値観、この人と合いそうか', '関わってみる — 誘う前の確認、声のかけ方、反応の見方'];
    portrait.note = '総合相性は ETI の診断傾向の近さで、相性の良し悪しの判定ではありません。差がいちばん小さい項目は図で確かめられます。';

    // 相手という人：気質・行動と価値観（優先度）を分けて読む。価値観の低さは「優先度が相対的に低め」とだけ書く
    var tb = trait.map(function (x) { return { key: x.key, ja: x.ja, v: x.b, o: x.a }; });
    var vb = vals.map(function (x) { return { key: x.key, ja: x.ja, v: x.b, o: x.a }; });
    var tPk = tb.slice().sort(function (x, y) { return y.v - x.v || x.key.localeCompare(y.key); }).slice(0, 3);
    var tVl = tb.slice().sort(function (x, y) { return x.v - y.v || x.key.localeCompare(y.key); }).filter(function (x) { return tPk.indexOf(x) < 0; }).slice(0, 1);
    var vSort = vb.slice().sort(function (x, y) { return y.v - x.v || x.key.localeCompare(y.key); });
    var vHi = vSort.slice(0, 2), vLo = vSort.slice(-1);
    var glad2 = [], strain2 = [];
    tPk.forEach(function (x) { if (glad2.length < 2 && GLAD[x.key][0]) glad2.push({ text: GLAD[x.key][0], k: x }); });
    vHi.forEach(function (x) { if (glad2.length < 3 && GLAD[x.key][0]) glad2.push({ text: GLAD[x.key][0], k: x }); });
    tVl.forEach(function (x) { if (glad2.length < 3 && GLAD[x.key][1]) glad2.push({ text: GLAD[x.key][1], k: x }); });
    tPk.forEach(function (x) { if (strain2.length < 1 && STRAIN[x.key][0]) strain2.push({ text: STRAIN[x.key][0], k: x }); });
    tVl.forEach(function (x) { if (strain2.length < 2 && STRAIN[x.key][1]) strain2.push({ text: STRAIN[x.key][1], k: x }); });
    vHi.forEach(function (x) { if (strain2.length < 2 && STRAIN[x.key][0]) strain2.push({ text: STRAIN[x.key][0], k: x }); });
    var leadNote = r('AGY').b >= 60 && r('PO').b < 45 ? '主導性は高めで、自分から案を出す傾向。一方、価値観で「権力」の優先度は相対的に低め。リーダー役が好きかどうかは、本人の希望として確かめてください。' : '';
    partner.figure = { type: 'peaks', who: 'b', name: B, groups: [
      { h: '気質・行動', rows: tPk.concat(tVl).map(function (x) { return { key: x.key, ja: x.ja, v: x.v, o: x.o }; }) },
      { h: '価値観（優先度）', rows: vHi.concat(vLo).map(function (x) { return { key: x.key, ja: x.ja, v: x.v, o: x.o }; }) },
    ] };
    partner.blocks = [
      { kind: 'h', title: '気質・行動では「' + tPk[0].ja + '」「' + tPk[1].ja + '」が高め', text: B + 'さんは、' + PEAK[tPk[0].key][0] + '人。' + PEAK[tPk[1].key][0] + 'ところもあります。' + (tVl[0] ? '「' + tVl[0].ja + '」は控えめで、' + PEAK[tVl[0].key][1] + '人です。' : ''), evidence: tPk.slice(0, 2).concat(tVl).map(function (x) { return KEY(x.key); }) },
      { kind: 'h', title: '価値観では「' + vHi[0].ja + '」の優先度が高い', text: '「' + AXIS[vHi[0].key].long + '」「' + AXIS[vHi[1].key].long + '」を大切にしやすい人です。' + (leadNote && vLo[0].key === 'PO' ? leadNote : '「' + AXIS[vLo[0].key].long + '」の優先度は相対的に低めです。' + leadNote), evidence: vHi.concat(vLo).map(function (x) { return KEY(x.key); }).concat(leadNote ? ['axis:AGY'] : []) },
      { kind: 'traits', title: B + 'さんが嬉しいこと・負担になりやすいこと', good: glad2.map(function (g) { return { text: g.text, by: g.k.ja }; }), bad: strain2.map(function (g) { return { text: g.text, by: g.k.ja }; }), evidence: glad2.concat(strain2).map(function (g) { return KEY(g.k.key); }) },
      partner.blocks[2],
    ];
    partner.note = '気質・行動は傾向の強さ、価値観は本人の中での優先度で、尺度が違います（100点尺度・50が中ほど）。';

    // キャラクター：「双方との一致度が高い人」と「二人の一致度差が小さい人」を分けて示す
    var mfig = byId.mirror.figure;
    if (mc.ok) mfig.rows = mfig.rows.map(function (x) { return { name: x.name, a: x.a, b: x.b, common: !!(mc.common && x.name === mc.common.name), even: !!(mc.even && x.name === mc.even.name) }; });
    if (mc.ok) byId.mirror.blocks[0] = { kind: 'h', title: 'この中で' + A + 'さんは' + mc.topA + '、' + B + 'さんは' + mc.topB + 'が一番', text: (mc.common ? mc.common.name + 'は、双方との一致度が高い人。' : '双方の候補に共通する人はいませんでした。') + (mc.even ? mc.even.name + 'は、二人の一致度差が小さい人です。「二人ともよく似ている人」と「二人が同じくらい似ている人」は、違うんですね。' : ''), evidence: ev('mirror') };

    // この人、私に合いそう？（近い・遠い＋結論）
    var cA = r('C');
    var freeMe = ref.gap >= NEAR ? ref.a < ref.b : cA.a <= cA.b;
    var sum1 = (leadOther ? '行き先は提案してもらいやすい。' : leadMe ? '行き先は、あなたから出しやすい。' : '行き先は、二人で相談して決めやすい。') + (freeMe ? '遊び方は、自分で選べる余地があると楽。' : '遊び方は、先に決めておくと楽。');
    var sum2 = (rel.gap < NEAR ? '歩調合わせは近く、' : '') + (leadOther ? B + 'さんのほうが準備や提案に積極的です。あなたが行き先を考える負担は減りそうですが、準備してくれた分、途中で希望を言いにくくなることも。'
      : leadMe ? 'あなたのほうが提案に積極的です。自分のペースで決めやすい反面、' + B + 'さんの希望が見えにくくなることも。'
        : '動き出す傾向が近い二人です。相談は短く済みそうですが、遠慮して希望を後回しにしやすいかもしれません。');
    var first = leadOther ? '最初の約束では、行き先か終わる時間のどちらかを、あなたから一つ提案してみてください。その希望が予定にどう入るかが、今回の点数より具体的な判断材料になります。'
      : leadMe ? '最初の約束では、候補を二つ出して、' + B + 'さんに選んでもらってください。相手の希望がどう出てくるかが、今回の点数より具体的な判断材料になります。'
        : '最初の約束では、先に声をかける役を決めて、短い時間で遊んでみてください。決め方が自然に分かれるかが、今回の点数より具体的な判断材料になります。';
    var dist = byId.distance;
    dist.en = 'YOUR FIT'; dist.title = 'この人、私に合いそう？';
    dist.figure.labels = ['近い軸', '差が出る軸'];
    dist.blocks = [
      { kind: 'conclusion', title: A + 'さんへの結論', text: concl.head, sub: concl.why, evidence: concl.keys.map(function (k) { return 'axis:' + k; }) },
      { kind: 'h', title: sum1, text: sum2, evidence: ev('axis:AGY', 'axis:REL', 'axis:REF') },
      { kind: 'callout', title: '最初の約束で、あなたから', text: first, evidence: ev('axis:AGY') },
    ];
    dist.note = '金の線が長いほど差が大きい軸です。点差だけで良し悪しは決まりません。低い総合点でも、条件が合う活動を選ぶ・距離を保つという選び方があります。';

    // 補い合う・すれ違う：行き先を決める場面だけを図にする（ある夜の章は外す）
    var rf = r('REF'), rfH = hiOf('REF');
    complement.figure = rf.gap < NEAR
      ? { type: 'decide', near: true, a: { who: 'both', text: rf.a >= 50 ? '二人とも先に見通しを持ちたい' : '二人とも動きながら選びたい' }, plan: rf.a >= 50 ? '行き先を一つ決めてから集まる' : '集まってから、その場で決める' }
      : { type: 'decide', near: false, a: { who: rfH, text: '先に見通しを持ちたい' }, b: { who: lo(rfH), text: '動きながら選びたい' }, plan: '目的だけ先に決め、寄り道は当日選ぶ' };
    complement.blocks = [
      complement.blocks[0],
      { kind: 'h', title: '行き先を決める場面', text: rf.gap < NEAR ? '決め方の好みが近いので、迷う時間は短く済みそうです。' : NM(rfH) + 'は先に調べて見通しを持ちたい側、' + NM(lo(rfH)) + 'は動きながら選びたい側。目的だけ先に決めておけば、どちらも気持ちよく出発できます。', evidence: ['axis:REF'] },
      { kind: 'pair', items: [{ tag: 'あなたの気遣い', title: exprA.t.replace(/\n/g, ''), text: exprA.x }, { tag: B + 'さんの気遣い', title: exprB.t.replace(/\n/g, ''), text: exprB.x }], evidence: ev('axis:REL', 'axis:AGY', 'value:' + top.key) },
      complement.blocks[1],
    ];
    complement.note = '二人とも「' + AXIS[top.key].long + '」を大切にしています。表し方の違いは ETI の行動特性からの目安です。';

    // 誘う前の確認：二人とも公開／相手だけ／記載なし を分ける
    var paw = pa.welcome || {};
    var inter = function (x, y) { return (x || []).filter(function (v) { return (y || []).indexOf(v) >= 0; }); };
    var VC = { yes: '歓迎', later: '仲良くなってから', no: '控えてほしい' };
    var st = function (both, mine) { return both ? 'shared' : mine ? 'partner' : 'none'; };
    var lf = inter(pa.lookingFor, pb.lookingFor), ps = inter(pa.playstyle, pb.playstyle);
    var cards2 = [
      { id: 'purpose', title: '交流の目的', state: st(lf.length, know(pb.lookingFor)), known: lf.length ? '二人とも：' + lf.slice(0, 2).join('・') : know(pb.lookingFor) ? B + 'さん：' + pb.lookingFor.slice(0, 2).join('・') : '', ask: '友達として気軽に遊びたいのか、固定メンバーを探しているのか' },
      { id: 'voice', title: '通話と人数', state: st(wl.vc && paw.vc === wl.vc, wl.vc || pb.vc), known: wl.vc && paw.vc === wl.vc ? '二人とも VC：' + VC[wl.vc] : wl.vc ? B + 'さん VC：' + (VC[wl.vc] || '') : pb.vc ? B + 'さん：' + pb.vc : '', ask: '最初はゲーム内チャットだけでも大丈夫か' },
      { id: 'time', title: '時間と頻度', state: ov && !ov.none ? 'shared' : pb.hours ? 'partner' : 'none', known: ov && !ov.none ? '重なる時間：' + ov.from + '〜' + ov.to : ov && ov.none ? '公開されている時間帯は重なっていません' : pb.hours ? B + 'さん：' + pb.hours : '', ask: '都合のよい時間帯' },
      { id: 'play', title: '遊び方', state: st(ps.length, know(pb.playstyle)), known: ps.length ? '二人とも：' + ps.slice(0, 2).join('・') : know(pb.playstyle) ? B + 'さん：' + pb.playstyle.slice(0, 3).join('・') : '', ask: '推しを使って遊ぶか、効率よく進めたいか' },
    ];
    byId.before.figure = { type: 'checks', cards: cards2 };
    byId.before.blocks[0] = { kind: 'p', text: '「二人とも」は両者が公開している共通点、「' + B + 'さん」は相手だけが書いていること、「記載なし」はまだ分からないことです。', evidence: [] };

    // 声のかけ方：話題の出どころを書く。DM の歓迎が分からなければ、例文は連絡できるようになってから
    var cLikes = inter(pb.likes, pa.likes), cPlay = inter(pb.playstyle, pa.playstyle);
    var topic2 = cLikes[0] || cPlay[0] || (pb.likes || [])[0] || (pb.playstyle || [])[0] || '';
    var src = cLikes[0] ? '二人とも「好きなもの」に「' + topic2 + '」を公開しています。' : cPlay[0] ? '二人とも「遊び方」に「' + topic2 + '」を公開しています。' : (pb.likes || [])[0] ? B + 'さんの「好きなもの」にある話題です。' : (pb.playstyle || [])[0] ? B + 'さんの「遊び方」にある話題です。' : '共通の話題が見つからない時は、好みを尋ねる短い質問から。';
    var shared2 = !!(cLikes[0] || cPlay[0]);
    var l1 = topic2 ? (shared2 ? '私も「' + topic2 + '」が好きです。最近よかったことってありますか？' : '「' + topic2 + '」が好きなんですね。最近のおすすめってありますか？') : '原神で、最近いちばん楽しかったことって何ですか？';
    var l2 = multiOk ? '今度、20分くらい一緒に' + (cPlay[0] || '探索') + 'しませんか？行きたい場所があればぜひ！' : '';
    var cb2 = [
      { kind: 'p', text: ref.b >= ref.a + NEAR ? B + 'さんに見通しが伝わり、あなたにも当日選ぶ余地が残る誘い方です。' : B + 'さんが答えやすく、あなたも続けやすい短い声かけです。', evidence: ev('axis:REF') },
      dmOk ? null : { kind: 'callout', title: '今できること', text: B + 'さんは DM の歓迎を書いていません。今は、共感したところにハートを送る・公開の場で反応するところから。下の例文は、やりとりが始まってから使ってください。', evidence: ev('profile:welcome') },
      { kind: 'line', title: dmOk ? 'まだ話したことがない' : '連絡できるようになったら', text: l1, sub: src, evidence: ev(topic2 ? 'profile:likes' : '') },
      l2 ? { kind: 'line', title: 'マルチ歓迎で、予定が合いそう', text: l2, evidence: ev('profile:welcome', 'profile:lookingFor') } : { kind: 'p', text: B + 'さんはマルチの歓迎を書いていません。まずは会話から始めましょう。', evidence: ev('profile:welcome') },
    ].filter(Boolean);
    byId.contact.blocks = cb2;
    byId.contact.note = '例文の趣味や時間は自分の希望に合わせ、連絡は相手が歓迎している方法で。';

    // 反応を見る：小さな合図の章をここへ（研究の数値は本文に出さない）
    var miss2 = r('E').b >= 55 && r('E').a < 50 ? 'あなたの短い反応は、にぎやかに共有する' + B + 'さんには少し静かに見えるかもしれません。一言添えると伝わりやすくなります。'
      : r('E').a >= 55 && r('E').b < 50 ? B + 'さんの反応が短くても、関心がないとは限りません。' : '二人の反応の出し方は近いので、返す早さより、続けることを大切に。';
    byId.response.blocks = [
      { kind: 'h', title: '返信の長さより、見えた行動を', text: '返信の長さより、希望を聞き返す・別日を提案するなど、実際に見えた行動を参考にしてください。' + miss2, evidence: ev('axis:E') },
      byId.response.blocks[0],
    ];
    // 振り返り：実際の交流から判断する
    byId.decision.figure = { type: 'reflect', items: ['自分の希望も言えた？', B + 'さんも次を提案してくれた？', 'もう一度やりたいことがある？'] };

    var PART = { cover: 1, portrait: 1, partner: 2, mirror: 2, bigfive: 3, style: 3, values: 3, distance: 3, complement: 3, elements: 3, before: 4, contact: 4, response: 4, decision: 4 };
    var PARTS = { 1: 'I　結果がわかる', 2: 'II　相手を知る', 3: 'III　二人を比べる', 4: 'IV　関わってみる' };
    ch = ['cover', 'portrait', 'partner', 'mirror', 'bigfive', 'style', 'values', 'distance', 'complement', 'elements', 'before', 'contact', 'response', 'decision'].map(function (id, i) { var c = byId[id]; c.no = i + 1; c.part = PARTS[PART[id]]; return c; });

    // ---- 第43回：紙面の型（表紙・分析・比較・実践）と、各ページの主役を一つに絞る ----
    var KIND = { cover: 'cover', portrait: 'analysis', partner: 'analysis', mirror: 'analysis', bigfive: 'analysis', style: 'analysis', values: 'analysis', elements: 'analysis', distance: 'compare', complement: 'compare', before: 'practice', contact: 'practice', response: 'practice', decision: 'practice' };
    var OPEN = { partner: 1, bigfive: 1, before: 1 };   // 部の始まり（見出しの面と余白で切り替える）
    ch.forEach(function (c) { c.kind = KIND[c.id]; c.opens = !!OPEN[c.id]; });
    var SHORT = { E: 'にぎやかさの好み', O: '新しいものへの関心', C: '段取りの好み', A: '折り合い方', N: '予定の変化への気づき', AGY: '提案の出しやすさ', REL: '歩調', ROL: '役割の続け方', REF: '動き出すタイミング', AUT: '決め方の距離感' };
    var tn = traitNear[0];
    byId.cover.blocks = [{ kind: 'lead', title: '', text: SHORT[tn.key] + 'は近い。' + SHORT[tf2.key] + 'に違いがある。', evidence: ev(KEY(tn.key), KEY(tf2.key)) }];
    byId.cover.figure.sub = 'ETI の診断傾向の近さ';

    // 二人の核：最初に伝えるのは「二人とも強く持つ価値観」と「いちばん大きな差」。最小差は補足へ
    var mini = near3[0];
    portrait.blocks = [
      { kind: 'facts', title: '最初に伝えたい二つ', items: [
        { text: '二人とも「' + AXIS[top.key].long + '」を強く大切にしている。', num: top.ja + ' ' + top.a + '・' + top.b },
        { text: '違いがいちばん大きいのは「' + far3[0].ja + '」。', num: far3[0].ja + ' ' + far3[0].a + '・' + far3[0].b },
      ], evidence: ev('value:' + top.key, KEY(far3[0].key)) },
      portrait.blocks[3],
    ];
    portrait.note = '差がいちばん小さいのは「' + mini.ja + '」（' + mini.a + '・' + mini.b + '）。総合相性は ETI の診断傾向の近さで、相性の良し悪しの判定ではありません。';

    // 相手という人：棒は軸の順（値の高い順にしない）。本文は傾向二つと、確かめること一つ
    var axOrder = function (rows) { var o = R_ORDER; return rows.slice().sort(function (x, y) { return o.indexOf(x.key) - o.indexOf(y.key); }); };
    partner.figure.groups = partner.figure.groups.map(function (g) { return { h: g.h, rows: axOrder(g.rows) }; });
    partner.figure.band = { name: B, element: legend.b.element, type: b.typeName || '' };
    var pb0 = partner.blocks[0], pb1 = partner.blocks[1], ptr = partner.blocks[2];
    pb1 = { kind: 'h', title: pb1.title, text: '「' + AXIS[vHi[0].key].long + '」「' + AXIS[vHi[1].key].long + '」を大切にしやすい人です。「' + AXIS[vLo[0].key].long + '」の優先度は相対的に低め。', evidence: pb1.evidence };
    partner.blocks = [pb0, pb1, ptr, { kind: 'callout', title: '確かめたいこと', text: leadNote ? 'リーダー役が好きかどうか。主導性は高めでも、価値観で「権力」の優先度は低めです。本人の希望として聞いてみてください。' : '好きな遊び方や、誘われてうれしい形。傾向は目安なので、本人の言葉で確かめてください。', evidence: leadNote ? ['axis:AGY', 'value:PO'] : [] }];
    partner.note = B + 'さん自身の傾向です（あなたとの比較ではありません）。価値観は本人の中での優先度で、気質・行動とは尺度が違います。';

    // キャラクター：比べた候補の範囲と、推しとの違いを注記
    if (mc.ok) byId.mirror.note = '比べたのは、二人それぞれの上位候補を合わせた' + mc.rows.length + '人です。数値は各自とキャラクターとの一致度で、片方の候補にだけ入る人は「―」。棒は40〜100%の共通の目盛りです。';

    // この人、私に合いそう？：結論を最初に。主図は歩調合わせ・主導性・熟考、ほかの軸は小さく
    var SHORT_C = concl.head.indexOf('目的は一緒に決める') === 0 ? '目的は先に。\n遊び方は当日に。'
      : concl.head.indexOf('下調べは') === 0 ? '下調べは少しだけ。\n当日は相手の思いつきも。'
        : concl.head.indexOf('行き先は交代で') === 0 ? '行き先は交代で。\n次の案も交代で。'
          : concl.head.indexOf('候補は二つだけ') === 0 ? '候補は二つだけ。\n選ぶのは相手でもいい。'
            : concl.head.indexOf('短い時間から') === 0 ? '短い時間から。\n合う遊び方を一緒に。'
              : agy.a > agy.b ? 'あなたが提案し、\n相手の希望を一つ。' : '相手の提案に、\nあなたの希望を一つ。';
    var mainK = ['REL', 'AGY', 'REF'];
    var others = near3.concat(far3).filter(function (x) { return mainK.indexOf(x.key) < 0; });
    dist.leadFirst = true;
    dist.figure = { type: 'dumbbell', rows: mainK.map(function (k) { var x = r(k); return { key: k, ja: x.ja, a: x.a, b: x.b }; }), split: 0, more: { near: others.filter(function (x) { return near3.indexOf(x) >= 0; }).map(function (x) { return x.ja; }), far: others.filter(function (x) { return far3.indexOf(x) >= 0; }).map(function (x) { return x.ja; }) } };
    dist.blocks = [
      { kind: 'conclusion', title: A + 'さんへの結論', text: SHORT_C, sub: sum1, evidence: concl.keys.map(function (k) { return 'axis:' + k; }) },
      { kind: 'pair', style: 'split', items: [{ tag: '楽になりそうな点', title: easy.t, text: easy.x }, { tag: '先に相談したい点', title: hard.t, text: hard.x }], evidence: ev('axis:AGY', 'axis:REF', 'axis:REL') },
      { kind: 'callout', title: '最初の約束で、あなたから', text: first, evidence: ev('axis:AGY') },
    ];
    dist.note = '点差だけで良し悪しは決まりません。条件が合う活動を選ぶ・距離を保つという選び方もあります。';

    // 補い合う：決め方の図を主役に。同じ結論を本文で繰り返さない
    complement.figure.motive = '二人とも「' + AXIS[top.key].long + '」を大切にしている';
    complement.blocks = complement.blocks.filter(function (x) { return x.title !== '行き先を決める場面'; });
    complement.note = '表し方の違いは ETI の行動特性からの目安です。';

    // 元素・武器種・国家：一行に一文
    var ELT = byId.elements;
    ELT.figure.big = true;
    ELT.blocks = attrs.map(function (x) {
      var t = x.title ? x.text.split('。')[0] + '。' : x.text;
      var same = x.title && x.a === x.b, dn = ATTR[x.kind] && ATTR[x.kind][x.a] || x.a;
      if (x.kind === 'nation' && x.title) t = same ? '同じ「' + dn + '」を大切にする二人。行き先選びで迷ったら「今日はお任せ」も一つの選択に。' : '「' + (ATTR.nation[x.a] || x.a) + '」と「' + (ATTR.nation[x.b] || x.b) + '」。「今日はお任せ」も一つの選択に。';
      if (x.kind === 'weapon' && same) t = '二人とも「' + dn + '」に向かいやすいかもしれません。役が重なったら「今日は誰を使いたかった？」と聞いてみて。';
      return { kind: 'h', title: x.ja + '｜' + (same && x.kind === 'nation' ? dn + 'どうし' : x.title), text: t, evidence: ev('attr:' + x.kind) };
    });
    ELT.note = '元素・武器種・国家は ETI の診断属性で、プロフィールの「好きな元素」とは別のものです。総合相性への追加点はありません。';

    // 最初のひと声：今できることを先に。例文は一つを主役に
    var CT = byId.contact;
    CT.title = '最初のひと声';
    CT.figure = { type: 'steps', steps: ['接点', '誘い', '時間'] };
    var mainLine = l2 || l1, subLine = l2 ? l1 : '';
    CT.blocks = [
      { kind: 'section', title: '今できること' },
      { kind: 'p', text: dmOk ? B + 'さんは DM を歓迎しています。まずは短い一言から。' : B + 'さんは DM の歓迎を書いていません。共感したところにハートを送る・公開の場で反応するところから始めましょう。', evidence: ev('profile:welcome') },
      { kind: 'section', title: dmOk ? '声をかけるなら' : '連絡できるようになったら' },
      { kind: 'quote', text: mainLine, sub: l2 ? (cPlay[0] ? '二人とも「遊び方」に「' + cPlay[0] + '」を公開しています。' : B + 'さんはマルチの歓迎を書いています。') : src, evidence: ev('profile:likes') },
      subLine ? { kind: 'line', title: '話題から入るなら', text: subLine, sub: src, evidence: ev('profile:likes') } : null,
    ].filter(Boolean);
    CT.note = '例文の趣味や時間は自分の希望に合わせ、連絡は相手が歓迎している方法で。';

    // 反応：番号で対応させ、安全の行は目立たせる
    byId.response.figure.rows = byId.response.figure.rows.map(function (x, i) { return { 0: x[0], 1: x[1], no: i + 1, safety: /ブロック|通報/.test(x[1]) }; });

    // 振り返り：白銀の欄を主役に。次の行動は外側に短く
    byId.decision.blocks = [
      { kind: 'p', text: '相手が楽しんだかと同じくらい、あなたがどう過ごせたかを思い出してみましょう。', evidence: [] },
      { kind: 'outcomes', items: [
        { t: 'また誘う', x: '楽しかったことを一つ添えて。' + (r('ST').b >= 60 || r('O').b >= 60 ? '前回の続きに小さな変化を。' : '前回と同じ流れをもう一度。') },
        { t: '条件を変える', x: '時間を短くする、チャットだけにするなど、一つだけ変える。' },
        { t: '今の距離を保つ', x: '希望を言うたびに我慢が増えるなら、それで大丈夫。' },
      ], evidence: [] },
    ];

    // ---- 第44回：文字を減らし、根拠の数値を図で見せる ----
    var first = function (t) { var m = /^[^。]*。/.exec(t || ''); return m ? m[0] : (t || ''); };
    // 気質・行動・価値観：読みどころは「近い・違う」の二枚のカード（小さな二点比較つき）。本文は一文
    ['bigfive', 'style', 'values'].forEach(function (id) {
      var hs = byId[id].blocks.filter(function (bk) { return bk.kind === 'h'; });
      hs.forEach(function (bk, i) { bk.kind = 'insight'; bk.tag = i === 0 ? '近いところ' : '違うところ'; bk.text = first(bk.text); });
    });
    // 補い合う・すれ違う：二つの見出しも一文に
    byId.complement.blocks.forEach(function (bk) { if (bk.kind === 'h') { bk.kind = 'insight'; bk.tag = /すれ違/.test(bk.title) ? 'すれ違うところ' : '補い合うところ'; bk.text = first(bk.text); } });
    // 相手という人：本文は一文ずつ
    partner.blocks.forEach(function (bk) { if (bk.kind === 'h' && /^気質/.test(bk.title)) bk.text = first(bk.text); });   // 価値観の段は「優先度は相対的に低め」まで残す
    // キャラクター：説明を短く
    byId.mirror.blocks = byId.mirror.blocks.map(function (bk) {
      if (bk.kind === 'h' && /友達になりたい/.test(bk.title)) return { kind: 'callout', title: bk.title, text: '「自分に近いのは？」の次に「友達になりたいのは？」と聞くと、相手が友達に求めるものが見えてきます。', evidence: [] };
      if (bk.kind === 'h') return Object.assign({}, bk, { text: (/^[^。]*。[^。]*。/.exec(bk.text) || [bk.text])[0] });
      if (bk.kind === 'callout') return null;
      return bk;
    }).filter(Boolean);
    if (mc.ok) byId.mirror.note = '二人の上位候補を合わせた' + mc.rows.length + '人を比べています。診断で似ている人は、本人の推しとは別のものです。';
    // 反応の見方：本文は一文
    byId.response.blocks = byId.response.blocks.filter(function (bk) { return bk.kind !== 'p'; }).map(function (bk) { if (bk.kind === 'h') bk.text = /^返信の長さより/.test(bk.title) ? '希望を聞き返す・別日を提案するなど、実際に見えた行動を手がかりに。反応が短くても、関心がないとは限りません。' : first(bk.text); return bk; });
    // 読後のまとめ：近さ・違い・共通の価値観を、数値の図で一枚に
    var keyRow = function (k, label) { var x = r(k); return { key: k, ja: x.ja, a: x.a, b: x.b, label: label }; };
    byId.decision.blocks.push({ kind: 'closing', title: 'この二人の要点', items: [keyRow(top.key, '二人とも大切に'), keyRow(tn.key, '近いところ'), keyRow(tf2.key, '違うところ')],
      text: '違いは、役割を分ける手がかりにもなります。', evidence: ev('value:' + top.key, KEY(tn.key), KEY(tf2.key)) });

    // 根拠の数値（「熟考 38・76」）を本文の下に出すため、キーを値に引く
    var refOf = function (k) { var m = /^(axis|value):(\w+)$/.exec(k); if (!m || !AXIS[m[2]]) return null; var x = r(m[2]); return { key: m[2], ja: x.ja, a: x.a, b: x.b }; };
    // 根拠キーの整合（存在しない軸を指していないか）
    ch.forEach(function (c) { c.blocks.forEach(function (bk) { bk.evidence = (bk.evidence || []).filter(function (k, i, arr) { return k && arr.indexOf(k) === i; }); bk.refs = bk.evidence.map(refOf).filter(Boolean); }); });
    return { ok: true, calcVersion: CALC_VERSION, scores: sc, weights: WEIGHTS, legend: legend, chapters: ch, pages: ch.length };
  }

  return { CALC_VERSION: CALC_VERSION, SUPPORTED: SUPPORTED, PRICE_JPY: PRICE_JPY, WEIGHTS: WEIGHTS, CATS: CATS, AXIS: AXIS, validate: validate, comparable: comparable, scores: scores, mirrorCompare: mirrorCompare, overlap: overlap, build: build };
});

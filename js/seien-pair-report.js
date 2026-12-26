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
  // 第49回：キャラクターの傾向値（ETI-CHAR-2.1.0。N は持たない）。似ているキャラが「どんな傾向を表すか」の説明だけに使い、点数には足さない
  var CHAR_T = (function () {
    try { if (typeof module === 'object' && module.exports && typeof require === 'function') return require('./seien-char-traits.js'); } catch (e) { /* 無ければ説明を省く */ }
    return (typeof self !== 'undefined' && self.SeienCharTraits) || null;
  })();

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

  // ---- 第46回：通常版を「結果が先に分かる」12面に再構成（本編8面＋詳細4面）----
  //   二人の比較結果を一度だけ組み立て（cmp）、各面の図・見出し・本文は同じ組（分野・軸・両者の値・差・高い側）を参照する。
  //   人名・数値・特性は入力から。灯×颯の文言を固定しない。購入者（あなた）＝左・先頭・実線・丸、相手＝右・後・破線・菱形。
  var REPORT_LAYOUT = 'PAIR-STD-3.0';
  /* DICT:BEGIN 自動生成（scripts/build-seien-pair-dict.cjs）。手で直さない */
  var AXDEF = {"E":{"name":"外向性","poles":["内省・少人数","交流・刺激"],"def":"人との交流や活気のある場から、活力を得る程度。"},"O":{"name":"開放性","poles":["既知・具体","探究・抽象"],"def":"未知、抽象概念、複数の可能性への関心の程度。"},"C":{"name":"誠実性","poles":["即興・可変","計画・完遂"],"def":"順序を考え、期限を守り、最後まで仕上げようとする傾向。"},"A":{"name":"協調性","poles":["率直・独立","協調・配慮"],"def":"相手の立場を理解し、対立時に着地点を探そうとする傾向。"},"N":{"name":"神経症傾向","poles":["平静・安定","反応・警戒"],"def":"気がかりや不安、気分の揺れの起こりやすさ。"},"AGY":{"name":"主導性","poles":["観察・支援","先導・決断"],"def":"方針を提案し、判断役を引き受け、自分から働きかける傾向。"},"REL":{"name":"関係調整","poles":["独立・直線","調整・協働"],"def":"相手に合わせて進め方を調整し、認識のずれを確かめる傾向。"},"ROL":{"name":"役割持続","poles":["切替・流動","持続・責任"],"def":"必要とされる役割を、目立たなくても続けようとする傾向。"},"REF":{"name":"媒介思考","poles":["直接・体感","翻訳・媒介"],"def":"動く前に状況を整理し、言葉・図・仕組みに置き換える傾向。"},"AUT":{"name":"自律距離","poles":["共同・委ねる","自律・自己裁量"],"def":"周囲の期待があっても、最終的に自分の判断で選ぶ傾向。"},"SD":{"name":"自己方向","poles":["優先度 低","優先度 高"],"def":"自分で考え、選び、創り、探求することを重んじる価値。"},"ST":{"name":"刺激","poles":["優先度 低","優先度 高"],"def":"新しさ、挑戦、変化のある生活を重んじる価値。"},"HE":{"name":"快楽","poles":["優先度 低","優先度 高"],"def":"楽しさや心地よさを味わうことを重んじる価値。"},"AC":{"name":"達成","poles":["優先度 低","優先度 高"],"def":"能力を発揮し、社会的に認められる成果を上げることを重んじる価値。"},"PO":{"name":"権力","poles":["優先度 低","優先度 高"],"def":"社会的な地位や、人と資源への影響力を重んじる価値。"},"SE":{"name":"安全","poles":["優先度 低","優先度 高"],"def":"社会・人間関係・自分自身の安定と安全を重んじる価値。"},"CO":{"name":"同調","poles":["優先度 低","優先度 高"],"def":"他者を傷つけたり規範に反したりする行動を控えることを重んじる価値。"},"TR":{"name":"伝統","poles":["優先度 低","優先度 高"],"def":"文化や慣習を尊重し、受け継ぐことを重んじる価値。"},"BE":{"name":"博愛","poles":["優先度 低","優先度 高"],"def":"身近な人の幸福を守り、高めることを重んじる価値。"},"UN":{"name":"普遍主義","poles":["優先度 低","優先度 高"],"def":"立場の違う人や自然も含めた、理解・寛容・公平を重んじる価値。"}};
  var ATTRDEF = {"element":{"炎":"熱量を外へ出し、始動と突破に変える。","水":"人や状況の背景まで受け取り、複数の立場を同時に保持する。","氷":"大切な基準を守り、感情や品質を崩さず保つ。","雷":"違和感を早く捉え、停滞した状況に変化を起こす。","風":"固定観念から離れ、別の見方や可能性を探す。","岩":"足場を整え、再現可能な形で物事を積み上げる。","草":"受け取った経験を知識へ変え、人が使える形に育てる。"},"weapon":{"片手剣":"状況に合わせ、精度と速度の均衡を取る。","両手剣":"複雑な停滞を、大きな決断で前へ進める。","長柄武器":"近づきすぎず離れすぎず、全体を見て必要な地点を支える。","法器":"言葉、知識、構造によって状況の見え方を変える。","弓":"距離を取り、重要な一点を見定めて力を集中する。"},"nation":{"モンド":"個人の選択と、違いを許す余白を大切にする。","璃月":"信頼を積み上げ、役割を長く維持する。","稲妻":"一つの基準を磨き、変わらない核を作る。","スメール":"問いを持ち、経験を共有可能な知へ変える。","フォンテーヌ":"判断の根拠を明らかにし、納得できる公正さを求める。","ナタ":"場の熱量を共有し、共に動く力へ変える。","スネージナヤ":"大きな目的のために資源と力を集中する。","ナド・クライ":"自分の判断を持ち、選んだ関係と役割を守る。"}};
  /* DICT:END */
  // 図の両端（ETI の両極と同じ向き。0 側 → 100 側）。平易な言葉は星縁の表記
  var ENDS = {
    E: ['静かな時間', 'にぎやかな交流'], O: ['慣れたもの', '新しいもの'], C: ['状況に応じて進める', '計画に沿って進める'], A: ['率直に伝える', '相手と折り合う'],
    N: ['変化を気にしにくい', '変化に気づきやすい'], AGY: ['相手の案を見る', '自分から案を出す'], REL: ['自分のペース', '相手に合わせる'], ROL: ['役割を切り替える', '役割を続ける'],
    REF: ['動きながら考える', '先に考える'], AUT: ['一緒に決める', '自分で決める'],
  };
  // 「〈低い側の人〉は L、〈高い側の人〉は H」
  var SPLIT = {
    E: ['静かな時間で', '人との交流で元気になりやすい'], O: ['慣れた遊びを', '新しい場所を楽しみやすい'], C: ['その場に応じて', '計画に沿って進めやすい'],
    A: ['率直に伝え', '周りと折り合いをつけやすい'], N: ['変化を気にせず', '小さな変化に気づきやすい'], AGY: ['相手の案を見て', '自分から案を出しやすい'],
    REL: ['自分のペースで', '相手のペースに合わせやすい'], ROL: ['役割を切り替え', '任された役割を続けやすい'], REF: ['動きながら', '動く前に考えやすい'], AUT: ['一緒に決め', '自分で決めやすい'],
  };
  // 高い側の人について「〈名〉のほうが…」
  var HIP = {
    E: '人との交流で元気になりやすい', O: '新しい場所に惹かれやすい', C: '予定を先に整えやすい', A: '周りと折り合いをつけやすい', N: '小さな変化に気づきやすい',
    AGY: '自分から案を出しやすい', REL: '相手のペースに合わせやすい', ROL: '任された役割を続けやすい', REF: '動く前に考えやすい', AUT: '自分で決めたい範囲が広い',
  };
  // 近い時「二人とも…」[低い側, 高い側]
  var BOTH = {
    E: ['静かな時間を大切にしやすい', '人との交流を楽しみやすい'], O: ['慣れた遊び方を深めやすい', '新しい場所に惹かれやすい'], C: ['その場に応じて進めやすい', '予定を整えて進めやすい'],
    A: ['思ったことを率直に伝えやすい', '周りと折り合いをつけやすい'], N: ['変化を気にしにくい', '小さな変化に気づきやすい'], AGY: ['相手の案を見て動きやすい', '自分から案を出しやすい'],
    REL: ['自分のペースを保ちやすい', '相手のペースを意識しやすい'], ROL: ['役割を柔軟に切り替えやすい', '任された役割を続けやすい'], REF: ['動きながら考えやすい', '動く前に考えやすい'], AUT: ['一緒に決めたい', '自分で決めたい'],
  };
  // 名詞（P1：「〜は近い」「違うのは、〜」）
  var NEAR_N = { E: '人付き合いの温度', O: '新しいものへの関心', C: '予定の立て方', A: '意見の合わせ方', N: '変化への気づき方', AGY: '案の出し方', REL: '歩調', ROL: '役割の続け方', REF: '考えるタイミング', AUT: '決め方の好み' };
  var DIFF_N = { E: '人と過ごす時間の長さ', O: '新しい場所への関心', C: '予定の立て方', A: '意見調整', N: '予定の変化への気づき方', AGY: '案を出す役', REL: 'ペース', ROL: '役割の続け方', REF: '決めるタイミング', AUT: '自分で決める範囲' };
  // P2 見出し「〈近〉は近く、〈遠〉は違う」
  var HEAD_N = { E: '人付き合いの温度', O: '新しいものへの関心', C: '予定の立て方', A: '意見の合わせ方', N: '変化への気づき方', AGY: '案の出し方', REL: '合わせるペース', ROL: '役割の続け方', REF: '決め方', AUT: '決める範囲' };
  var NEAR_B = { E: '人と過ごす温度が似ていても', O: '新しいものへの関心が似ていても', C: '予定の立て方が似ていても', A: '意見の合わせ方が似ていても', N: '変化への気づき方が似ていても', AGY: '案の出し方が似ていても', REL: '同じペースで遊べても', ROL: '役割の続け方が似ていても', REF: '考えるタイミングが似ていても', AUT: '決め方の好みが似ていても' };
  var FAR_B = { E: '一緒に過ごしたい時間', O: '新しい場所への関心', C: '予定をどこまで決めるか', A: '意見の合わせ方', N: '変化への気づき方', AGY: '案を出したい度合い', REL: '合わせたいペース', ROL: '役割を続けたい度合い', REF: '準備にかけたい時間', AUT: '自分で決めたい範囲' };
  // P1「あなたにとって」[あなたが低い側, あなたが高い側]
  var FEEL = {
    REF: ['行き先の候補があって、当日も選べると気楽そう', '目的を先に共有できると、落ち着いて楽しめそう'],
    C: ['大まかな予定だけ決めて、細かい所は当日に残せると気楽そう', '集合時間と目的が先に決まっていると安心できそう'],
    REL: ['自分のペースで動ける時間が少しあると気楽そう', '途中でペースを確かめ合えると安心できそう'],
    AGY: ['相手の出す候補から選べると楽そう', '自分の案を出せる場面があると楽しめそう'],
    E: ['静かに過ごせる時間もある遊び方だと気楽そう', '声をかけ合える遊び方だと楽しめそう'],
    O: ['慣れた場所から始められると気楽そう', '初めての場所を一つ入れられると楽しめそう'],
    A: ['思ったことをそのまま言っても大丈夫だと分かると気楽そう', '希望を聞き合える流れだと安心できそう'],
    N: ['予定が少し変わっても気にせず楽しめそう', '予定を変える時に一言あると安心できそう'],
    ROL: ['役割を途中で交代できると気楽そう', '任された役割を最後まで続けられると楽しめそう'],
    AUT: ['一緒に相談しながら決められると気楽そう', '自分で決める範囲が残っていると気楽そう'],
  };
  // 価値観：願い（二人とも〜）・名詞・「〜のほうが…ても」
  var WANT = { SD: '自分で選びたい', ST: '新しいことに挑みたい', HE: '楽しい時間を大切にしたい', AC: '目標を達成したい', PO: '任されたら応えたい', SE: '安心できる場を大切にしたい', CO: '約束を大切にしたい', TR: '受け継がれてきたものを大切にしたい', BE: '身近な人を喜ばせたい', UN: '誰にとっても公平でありたい' };
  var VNOUN = { SD: '自分で選ぶ自由', ST: '新しい刺激', HE: '楽しい時間', AC: '目標の達成', PO: '任されること', SE: '安心と安定', CO: '約束とルール', TR: '受け継がれてきたもの', BE: '身近な人の喜び', UN: '公平さ' };
  var VMORE = { SD: '自分で選ぶ自由を大切にしやすく', ST: '新鮮さを求めやすく', HE: '楽しい時間を大切にしやすく', AC: '目標の達成を大切にしやすく', PO: '任されることを大切にしやすく', SE: '安心と安定を大切にしやすく', CO: '約束やルールを大切にしやすく', TR: '受け継がれてきたものを大切にしやすく', BE: '身近な人を喜ばせたい気持ちが強く', UN: '公平さを大切にしやすく' };
  var VTHINK = { SD: '自分で選びたいという思い', ST: '新しいことに挑みたいという思い', HE: '楽しい時間を大切にしたいという思い', AC: '目標を達成したいという思い', PO: '任されたら応えたいという思い', SE: '安心できる場を大切にしたいという思い', CO: '約束を大切にしたいという思い', TR: '受け継がれてきたものを大切にしたいという思い', BE: '身近な人を喜ばせたいという思い', UN: '誰にとっても公平でありたいという思い' };
  // P4：場面（軸ごと）。good：補い合う／strain：気を遣う。head：[あなたが低い側, あなたが高い側]
  var SCENE = {
    REF: { good: ['現地で選びたい', '候補を用意しやすい', '行き先の候補から、その日の気分で選べる'], strain: ['出発前に寄り道まで決まっている', '途中で変えたくなるかも', '予定通りが楽かも'], pivot: '途中で希望を言える余地があるか', head: ['候補があると助かる。決まりすぎると窮屈かも', '考える時間があると助かる。その場で決まり続けると慌ただしいかも'], rel: ['AGY', 'C'] },
    C: { good: ['その場で動きたい', '段取りを整えやすい', '集合と目的だけ決めて、あとは当日に'], strain: ['細かい時間割まで決まっている', '途中で変えたくなるかも', '予定通りが楽かも'], pivot: '予定をどこまで決めるかを話せるか', head: ['大枠があると助かる。細かく決まると窮屈かも', '段取りがあると安心。何も決まらないと落ち着かないかも'], rel: ['REF', 'AUT'] },
    AGY: { good: ['候補から選びたい', '案を出しやすい', '一人が候補を出し、もう一人が選ぶ'], strain: ['毎回同じ人が決めている', '自分の希望を言いそびれるかも', '決める役が続いて疲れるかも'], pivot: '決める役を交代できるか', head: ['案を出してもらえると助かる。任せきりだと希望が埋もれるかも', '案を出せると楽しい。いつも自分が決めると疲れるかも'], rel: ['REF', 'AUT'] },
    REL: { good: ['自分のペースで進めたい', '相手に合わせやすい', '別々に動いて、途中で合流する'], strain: ['ずっと同じペースで動いている', '少し窮屈かも', '合わせすぎて疲れるかも'], pivot: '途中でペースを確かめ合えるか', head: ['合わせてもらえると楽。ずっと一緒だと窮屈かも', '一緒に進めると楽しい。置いていかれると寂しいかも'], rel: ['AUT', 'E'] },
    E: { good: ['静かに楽しみたい', '声をかけるのが得意', '話す時間と静かな時間を両方つくる'], strain: ['長い時間、話し続けている', '少し疲れるかも', '静かすぎると心配かも'], pivot: '静かな時間も気まずくならないか', head: ['声をかけてもらえると助かる。話し続けると疲れるかも', '話しかけられるのが楽しい。反応が少ないと心配かも'], rel: ['REL', 'O'] },
    O: { good: ['慣れた遊びが好き', '新しい場所に惹かれる', '慣れた場所と初めての場所を半分ずつ'], strain: ['初めてのことばかり続く', '落ち着かないかも', '物足りないかも'], pivot: '新しいことの量を一緒に決められるか', head: ['新しい場所に連れ出してもらえる。初めてばかりだと疲れるかも', '新しい場所を一緒に楽しめる。いつも同じだと物足りないかも'], rel: ['C', 'REF'] },
    AUT: { good: ['一緒に決めたい', '自分で決めたい', '大枠は一緒に、細部は各自で決める'], strain: ['相談せずに決まっている', '寂しいかも', '口出しが多いと窮屈かも'], pivot: '相談したい範囲を伝えられるか', head: ['相談できると安心。決まった後に知ると寂しいかも', '任せてもらえると楽。細かく相談が続くと窮屈かも'], rel: ['AGY', 'REL'] },
    A: { good: ['率直に伝えたい', '折り合いをつけやすい', '思ったことを言い、着地点を一緒に探す'], strain: ['意見が分かれたまま進んでいる', 'はっきり言いすぎたかもと気になるかも', '言いにくさを抱えるかも'], pivot: '違う意見を言っても大丈夫だと分かるか', head: ['合わせてもらえて楽。遠慮されると分かりにくいかも', 'はっきり言ってもらえて楽。強い言い方だと身構えるかも'], rel: ['AGY', 'REL'] },
    ROL: { good: ['役割を切り替えたい', '役割を続けやすい', '最初に役割を決め、途中で交代してもいい'], strain: ['同じ役割が固定されている', '飽きるかも', '急な交代に戸惑うかも'], pivot: '役割を交代しても大丈夫か', head: ['任せられる役があると助かる。固定されると飽きるかも', '役割を続けられると楽。急に変わると戸惑うかも'], rel: ['C', 'AGY'] },
    N: { good: ['変化を気にしにくい', '小さな変化に気づく', '変更は早めに一言添える'], strain: ['予定が直前で変わる', 'あまり気にならないかも', '気になって落ち着かないかも'], pivot: '予定が変わる時に一言あるか', head: ['気づいてもらえると助かる。慎重すぎると窮屈かも', '一言あると安心。直前の変更が続くと疲れるかも'], rel: ['C', 'REF'] },
  };
  // 二人とも同じ側の時に、両者が好みそうな条件
  var BOTHCOND = {
    REF: ['その場で行き先を決める短い遊び', '目的を先に決めてから出かける遊び'], C: ['時間を決めずに気軽に始める遊び', '集合時間と目的を決めた遊び'],
    AGY: ['どちらかが候補を二つ出す遊び', '交代で行き先を決める遊び'], REL: ['各自のペースで動ける遊び', 'お互いのペースを確かめながら進む遊び'],
    E: ['静かに一緒にいられる遊び', 'たくさん話しながら進む遊び'], O: ['慣れた場所をじっくり楽しむ遊び', '初めての場所へ行く遊び'],
    AUT: ['一緒に相談しながら決める遊び', '各自が決める範囲のある遊び'], A: ['思ったことを率直に言い合える遊び', '希望を聞き合いながら進める遊び'],
    ROL: ['役割を気軽に交代する遊び', '役割を決めて続ける遊び'], N: ['予定を気にしすぎない遊び', '予定を早めに共有する遊び'],
  };
  var P9_HEAD = { E: '人付き合いの温度', O: '新しいものへの関心', C: '計画の立て方', A: '協調性', N: '変化への気づき方' };
  var P9_NEAR = { E: '人と過ごす温度は近くても', O: '新しいものへの関心は近くても', C: '計画の立て方は近くても', A: '相手と折り合う姿勢は近くても', N: '変化への気づき方は近くても' };
  var P9_FAR = { E: '人と過ごしたい時間の長さは違います', O: '新しいものへの関心の強さは違います', C: '事前に計画を決めたい度合いは違います', A: '意見の合わせ方は違います', N: '予定の変化への気づき方は違います' };
  var VERB10 = { AGY: '自分から案を出すこと', REL: '相手に合わせること', ROL: '役割を続けること', REF: '先に考えること', AUT: '自分で決めること' };
  var SAMPLE_TAG = { '世界探索': '探索', '探索': '探索' };

  // ---- 第47回：全12面の再設計（Seien_12p_Design.md）。各面の答え・主図・読み取りを view（p.v）に持つ ----
  //   {H}＝その軸で高い側の人、{L}＝低い側の人（「〜さん」付き。購入者が「あなた」の時は「あなた」）。
  var DAILY = { E: '人と過ごす時間', O: '新しいものへの関心', C: '予定の立て方', A: '意見の合わせ方', N: '変化への気づき方', AGY: '自分から案を出す', REL: '相手と歩調を合わせる', ROL: '任された役を続ける', REF: '動く前に考える', AUT: '最後は自分で選ぶ',
    SD: '自分で選ぶ自由', ST: '新鮮さを求める', HE: '楽しい時間を大事にする', AC: '目標を達成する', PO: '影響力を持つこと', SE: '安心と安定', CO: '約束やルールを守る', TR: '受け継がれてきたもの', BE: '身近な人への思いやり', UN: '誰にとっても公平に' };
  var VENDS = ['優先度は控えめ', '強く重視'];
  // 近い時の一文（二人に共通すること）
  var NEARLINE = { E: '人と過ごす時間の好みは近い。', O: '新しいものへの関心の強さは近い。', C: '予定の立て方は近い。', A: '意見の合わせ方は近い。', N: '変化への気づき方は近い。',
    AGY: '自分から案を出す度合いは近い。', REL: 'どちらも、相手の様子を見ながら進めやすい。', ROL: '任された役を続ける度合いは近い。', REF: '考えてから動くタイミングは近い。', AUT: '最後に自分で判断したい度合いは近い。',
    SD: '自分で選びたい気持ちは共通。', ST: '新しい刺激を求める度合いは近い。', HE: '楽しい時間を大事にする気持ちは共通。', AC: '目標を達成したい気持ちの強さは近い。', PO: '影響力を持つことへの優先度は近い。', SE: '安心できる場を大切にする気持ちは共通。', CO: '約束を大切にする気持ちは共通。', TR: '受け継がれてきたものへの思いは近い。', BE: '相手に楽しんでほしい気持ちは共通。', UN: '公平でありたい気持ちは共通。' };
  // 差がある時の一文
  var FARLINE10 = { AGY: '{H}のほうが、自分から方針を示しやすい。', REL: '{H}のほうが、相手の歩調に合わせやすい。', ROL: '引き受けた役を続ける傾向は、{H}のほうが強め。', REF: '{L}は試しながら、{H}は整理してから動きやすい。', AUT: '最後に自分で決めたい範囲は、{H}のほうが広め。',
    E: '{H}のほうが、人との交流で元気になりやすい。', O: '{H}のほうが、新しい見方に惹かれやすい。', C: '{H}のほうが、予定を先に整えやすい。', A: '{H}のほうが、周りと折り合いをつけやすい。', N: '{H}のほうが、小さな変化に気づきやすい。' };
  var SAMEC = { E: '人と過ごす温度', O: '新しいものへの関心', C: '予定の立て方', A: '周りと折り合う', N: '変化への気づき方', AGY: '案の出し方', REL: '相手のペースを見る', ROL: '役割の続け方', REF: '考えるタイミング', AUT: '最後は自分で選びたい',
    SD: '自分で選びたい', ST: '新しい刺激を求める', HE: '楽しい時間を大事にする', AC: '目標を大切にする', PO: '影響力を求めすぎない', SE: '安心を大切にする', CO: '約束を大切にする', TR: '受け継がれてきたものを大切にする', BE: '相手を気にかける', UN: '公平さを大切にする' };
  // P1「〈L〉は〜が、〈H〉は〜があると、気楽に遊べそう」
  var EASE = { REF: ['途中で選べる自由', '先の見通し'], C: ['当日に決められる余白', '決まった段取り'], AGY: ['相手の出す候補', '自分の案を出せる場面'], REL: ['自分のペースで動ける時間', 'ペースを確かめ合える流れ'],
    E: ['静かに過ごせる時間', '声をかけ合える時間'], O: ['慣れた遊び方', '初めての場所'], A: ['思ったことを言える空気', '希望を聞き合える流れ'], N: ['気軽に変えられる予定', '変更前の一言'], ROL: ['役割を交代できる余地', '続けられる役割'], AUT: ['一緒に相談できる場面', '自分で決める範囲'] };
  // P3 相手の傾向（高い側／低い側）を「〜人」で言い切る短句
  var PERSON = { E: ['人との交流で元気になる人', '静かな時間で回復する人'], O: ['新しい見方に惹かれる人', '慣れた遊び方を深める人'], C: ['段取りを整えて進む人', 'その場に合わせて進む人'], A: ['周りと折り合う道を探す人', '思ったことを率直に言える人'], N: ['小さな変化によく気づく人', '予定の変化に動じにくい人'],
    AGY: ['先に案を出す人', '流れに合わせるのが上手い人'], REL: ['相手のペースをよく見る人', '自分のペースを保てる人'], ROL: ['任された役をやり切る人', '役割を身軽に切り替える人'], REF: ['動く前に考えをまとめる人', '動きながら考える人'], AUT: ['自分で決めたい人', '一緒に決めたい人'] };
  var TRAITI = { E: ['人との交流で元気になりやすい', '静かな時間で回復しやすい'], O: ['新しい見方に惹かれやすい', '慣れたものを深めやすい'], C: ['予定を先に整えやすい', 'その場に合わせて進めやすい'], A: ['周りと折り合いをつけやすい', '思ったことを率直に伝えやすい'], N: ['小さな変化に気づきやすい', '変化を気にしにくい'],
    AGY: ['自分から案を出しやすい', '相手の案を見て動きやすい'], REL: ['相手のペースに合わせやすい', '自分のペースを保ちやすい'], ROL: ['任された役を続けやすい', '役割を切り替えやすい'], REF: ['動く前に考えをまとめやすい', '動きながら考えやすい'], AUT: ['最後は自分で決めたい', '一緒に決めたい'] };
  var COMMONN = { E: '人と過ごす時間の好み', O: '新しいものへの関心', C: '予定の立て方', A: '意見の合わせ方', N: '変化への気づき方', AGY: '案の出し方', REL: '相手のペースを見る姿勢', ROL: '役割の続け方', REF: '考えるタイミング', AUT: '最後は自分で選びたい気持ち' };
  // P4：新しい発見の題材（2軸＋共通の価値観）。txt[0]＝高い側の説明、txt[1]＝低い側。buyer[0]＝購入者が低い側、[1]＝高い側
  var THEMES = [
    { id: 'novel', en: 'TOGETHER', head: '新しいことに、どんなペースで挑む？', axes: ['ST', 'O'], label: ['新鮮さを求める', '新しい考えへの関心'], common: 'HE',
      lead: '二人の差は、遊びを楽しみたいかどうかより、どれくらい変化がほしいかに表れています。', txt: ['{H}は新しい遊び方に惹かれやすく', '{L}は気に入った遊びを繰り返すことにも満足を感じやすい傾向です。'],
      buyer: ['自分では選ばない遊びに出会えるのが魅力。毎回初めてのことが続くと、自分の好きな遊びに戻りたくなる傾向があります。', 'いつもの遊びを深める楽しさに出会えるのが魅力。同じ遊びが続くと、新しい場所へ行きたくなる傾向があります。'] },
    { id: 'role', en: 'TOGETHER', head: '同じ役を、続けたい？', axes: ['ROL', 'AC'], label: ['任された役を続ける', '目標を達成する'], common: 'CO',
      lead: '案を出す頻度が似ていても、一度引き受けた役を続けたい度合いは違います。', txt: ['{H}は役割を最後までやり切ることに満足を感じやすく', '{L}は途中で役を交代できると気楽に遊べる傾向です。'],
      buyer: ['頼れる役を続けてもらえるのが魅力。役割が固定されると、窮屈に感じやすくなります。', '途中で役を交代できる身軽さに出会えるのが魅力。役割が変わり続けると、落ち着かなく感じやすくなります。'] },
    { id: 'company', en: 'TOGETHER', head: '一緒に過ごす時間、どれくらいがいい？', axes: ['E', 'REL'], label: ['人と過ごす時間', '相手と歩調を合わせる'], common: 'BE',
      lead: '一緒に遊びたい気持ちが近くても、ずっと一緒に動きたいかどうかは別の軸です。', txt: ['{H}は声をかけ合いながら進む時間を楽しみやすく', '{L}は静かに各自で動く時間もあると落ち着ける傾向です。'],
      buyer: ['自分から話さなくても、会話が生まれやすいのが魅力。長い時間話し続けると、疲れやすくなります。', '静かに一緒にいられる心地よさに出会えるのが魅力。反応が少ない時間が続くと、気になりやすくなります。'] },
    { id: 'decide', en: 'TOGETHER', head: 'どこまで、自分で決めたい？', axes: ['AUT', 'SD'], label: ['最後は自分で選ぶ', '自分で選ぶ自由'], common: 'SE',
      lead: '相談しながら遊べても、自分で決めたい範囲には差があります。', txt: ['{H}は自分で選べる余地があると気楽に遊びやすく', '{L}は一緒に相談しながら決められると安心できる傾向です。'],
      buyer: ['任せてもらえる心地よさに出会えるのが魅力。相談せずに決まっていると、寂しく感じやすくなります。', '一緒に決める楽しさに出会えるのが魅力。細かい相談が続くと、窮屈に感じやすくなります。'] },
  ];
  // P8 総括の一句・三つの読み取り
  var SYNTH = { REF: '行き先は一緒に。寄り道は自由に。', C: '集合と目的だけ決めて。あとは当日に。', AGY: '案は一人が出して。選ぶのはもう一人。', REL: '別々に動いて。途中で合流。', E: '話す時間と、静かな時間を。', O: '慣れた場所と、初めての場所を半分ずつ。', AUT: '大枠は一緒に。細部は各自で。', A: '思ったことを言って。着地点は一緒に。', ROL: '役割を決めて。交代も自由に。', N: '変更は早めに一言。あとは気楽に。' };
  var SAFE = { E: '人と過ごす温度が近い', O: '新しいものへの関心が近い', C: '予定の立て方が近い', A: '意見の合わせ方が近い', N: '変化への気づき方が近い', AGY: '案の出し方が近い', REL: '互いのペースを気にかけられる', ROL: '役割の続け方が近い', REF: '考えるタイミングが近い', AUT: '自分で決めたい範囲が近い' };
  var GROW = { REF: '{H}の下調べした案に、{L}のその日の気分で選べる楽しさが加わる', C: '{H}の段取りに、{L}のその場の身軽さが加わる', AGY: '{H}の出す案に、{L}の選ぶ目が加わる', REL: '{H}の気配りに、{L}のマイペースな楽しみ方が加わる',
    E: '{H}の声かけに、{L}の落ち着いた時間が加わる', O: '{H}の新しい案に、{L}のいつもの楽しみ方が加わる', A: '{H}の折り合う力に、{L}の率直さが加わる', N: '{H}の気づきに、{L}のおおらかさが加わる', ROL: '{H}の続ける力に、{L}の身軽さが加わる', AUT: '{H}の自分で決める力に、{L}の相談する姿勢が加わる' };
  var CARE = { REF: '予定が埋まりすぎると、{L}が途中で選びにくい', C: '時間割まで決まると、{L}が窮屈に感じやすい', AGY: '毎回{H}が決めると、{L}の希望が埋もれやすい', REL: 'ずっと同じペースだと、{L}が窮屈に感じやすい',
    E: '話し続ける時間が長いと、{L}が疲れやすい', O: '初めてのことばかり続くと、{L}が落ち着きにくい', A: '意見が分かれたままだと、{H}が言いにくさを抱えやすい', N: '直前の予定変更が続くと、{H}が落ち着きにくい', ROL: '役割が固定されると、{L}が飽きやすい', AUT: '相談せずに決まると、{L}が寂しく感じやすい' };
  // P6 属性の短句（ATTRDEF から定義を確かめて短くしたもの）
  var ATTRSHORT = { element: { '炎': '始動と突破に変える', '水': '複数の立場を考える', '氷': '大切な基準を守る', '雷': '停滞に変化を起こす', '風': '別の見方を探す', '岩': '足場を整えて積み上げる', '草': '経験を知識へ育てる' },
    weapon: { '片手剣': '精度と速度の均衡を取る', '両手剣': '大きな決断で前へ進める', '長柄武器': '全体を見て支える', '法器': '見え方を変える', '弓': '離れて一点を見定める' },
    nation: { 'モンド': '個人の選択を大切にする', '璃月': '信頼を積み上げる', '稲妻': '変わらない核を作る', 'スメール': '問いを知へ変える', 'フォンテーヌ': '納得できる公正さを求める', 'ナタ': '熱量を共に動く力へ', 'スネージナヤ': '目的へ力を集める', 'ナド・クライ': '選んだ関係を守る' } };
  var READ9 = { E: '人との交流', O: '新しい見方', C: '計画性', A: '折り合い', N: '感情の揺れへの反応' };
  var P9TOP = { E: '人付き合いの温度は近い', O: '新しいものへの関心は近い', C: '計画の立て方は近い', A: '折り合いはつけやすい', N: '変化への気づき方は近い' };
  var P9FAR = { E: '人と過ごす時間の長さには差', O: '新しいものへの関心には差', C: '計画の立て方には差', A: '意見の合わせ方には差', N: '変化への気づき方には差' };
  var P9MEAN = { E: '一緒に過ごしたい時間の長さは別々です。', O: '新しいことへの関心の強さは別々です。', C: 'どこまで予定を固めたいかは別々です。', A: '意見の合わせ方は別々です。', N: '変化への気づき方は別々です。' };
  var P9NEARM = { E: '人と過ごす温度が近くても、', O: '新しいものへの関心が近くても、', C: '予定の立て方が近くても、', A: '意見を合わせる気持ちがあっても、', N: '変化への気づき方が近くても、' };
  var CH_EN = { result: 'PAIR REPORT', diff: 'COMMON GROUND', partner: 'PORTRAIT', feel: 'TOGETHER', mirror: 'CHARACTER MATCH', attrs: 'ELEMENTS', together: 'IN GAME', action: 'SYNTHESIS', bigfive: 'BIG FIVE', style: 'STYLE', values: 'VALUES', mirrorall: 'MIRROR' };
  var CH_JA = { result: '二人の相性解析', diff: '共通点', partner: '相手の素顔', feel: '二人で過ごすと', mirror: '似ているキャラクター', attrs: '元素・武器種・国家', together: 'ゲームでの二人', action: '総括', bigfive: '気質', style: '行動', values: '価値観', mirrorall: 'キャラ一致度' };
  function axisRow(a, b, k) { var x = val(a, k), y = val(b, k); return { key: k, cat: CAT_OF[k], ja: AXIS[k].ja, a: x, b: y, gap: Math.abs(x - y), hi: x > y ? 'a' : y > x ? 'b' : 'eq' }; }
  function byGapAsc(x, y) { return x.gap - y.gap || Math.min(y.a, y.b) - Math.min(x.a, x.b) || x.key.localeCompare(y.key); }
  function byGapDesc(x, y) { return y.gap - x.gap || x.key.localeCompare(y.key); }
  function side50(v) { return v >= 50 ? 1 : 0; }
  // 時間帯：日跨ぎ・時差を正規化して交差（曜日・タイムゾーンが分からなければ計算しない）
  function spanOf(s) { var p = String(s || '').split(/[–\-~〜]/); if (p.length !== 2) return null; var a = hm(p[0].trim()), b = hm(p[1].trim()); if (isNaN(a) || isNaN(b)) return null; if (b <= a) b += 1440; return [a, b]; }
  function clock(m) { m = ((m % 1440) + 1440) % 1440; return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); }
  function overlapSpan(x, y, sameTz) {
    if (!sameTz) return { unknown: true, reason: 'tz' };
    var a = spanOf(x), b = spanOf(y);
    if (!a || !b) return { unknown: true, reason: !a && !b ? 'both' : 'one', a: a, b: b };
    var bestS = null;
    [-1440, 0, 1440].forEach(function (sh) { var s = Math.max(a[0], b[0] + sh), e = Math.min(a[1], b[1] + sh); if (e > s && (!bestS || e - s > bestS[1] - bestS[0])) bestS = [s, e]; });
    if (!bestS) return { none: true, a: a, b: b };
    var mins = bestS[1] - bestS[0], to = clock(bestS[1]);
    return { from: clock(bestS[0]), to: to === '00:00' ? '24:00' : to, minutes: mins, span: bestS, a: a, b: b };
  }
  function durJa(m) { var h = Math.floor(m / 60), r = m % 60; return (h ? h + '時間' : '') + (r ? r + '分' : ''); }
  function uniq(xs) { return xs.filter(function (x, i) { return x && xs.indexOf(x) === i; }); }
  function tagsOf(p) { var t = uniq([].concat(p.likes || [], p.playstyle || [])); if (t.indexOf('世界探索') >= 0) t = t.filter(function (x) { return x !== '探索'; }); return t; }

  // input: { buyer:{ name, rec, attrs, mirror, profile }, other:{...}, sameTz, contact:{ stopped, canView } }
  function build(input) {
    var X = input || {}, P = X.buyer || {}, Q = X.other || {};
    var sc = scores(P.rec, Q.rec);
    if (!sc.ok) return sc;
    var A = san(P.name) || 'あなた', B = san(Q.name) || '相手', a = P.rec, b = Q.rec;
    var nameOf = function (w) { return w === 'a' ? A : B; };
    var Bs = B + 'さん';
    // ---- 二人の比較結果（一度だけ）----
    var rows = R_ORDER.map(function (k) { return axisRow(a, b, k); });
    var r = function (k) { return rows.filter(function (x) { return x.key === k; })[0]; };
    var big = rows.filter(function (x) { return x.cat === 'personality'; }), sty = rows.filter(function (x) { return x.cat === 'style'; }), vals = rows.filter(function (x) { return x.cat === 'values'; });
    var trait = big.concat(sty);
    var allEqual = rows.every(function (x) { return x.gap === 0; });
    var traitNear = trait.slice().sort(byGapAsc), traitFar = trait.slice().sort(byGapDesc);
    var tN = traitNear[0], tF = traitFar[0], diffOK = tF.gap >= NEAR;
    var styN = sty.slice().sort(byGapAsc)[0], styF = sty.slice().sort(byGapDesc)[0], bigN = big.slice().sort(byGapAsc)[0], bigF = big.slice().sort(byGapDesc)[0];
    // 価値観：上位（各自の上位3）に共通するもの → 双方の低い側が高い順
    var topOf = function (w) { return vals.slice().sort(function (x, y) { return y[w] - x[w] || x.key.localeCompare(y.key); }); };
    var tA = topOf('a'), tB = topOf('b');
    var top3 = function (list) { var cut = list[2][list === tA ? 'a' : 'b']; return list.filter(function (x) { return x[list === tA ? 'a' : 'b'] >= cut; }); };
    var sharedTop = top3(tA).filter(function (x) { return top3(tB).some(function (y) { return y.key === x.key; }); }).sort(function (x, y) { return Math.min(y.a, y.b) - Math.min(x.a, x.b) || x.key.localeCompare(y.key); });
    var vShared = sharedTop[0] || (tA[0].key === tB[0].key ? tA[0] : null);
    var valNearList = vals.filter(function (x) { return x.gap <= NEAR_VALUE; });
    var vNear = vals.slice().sort(byGapAsc)[0], vFar = vals.slice().sort(byGapDesc)[0];
    var pa = P.profile || {}, pb = Q.profile || {}, at = P.attrs || {}, bt = Q.attrs || {};
    var legend = { a: { name: A, you: true, mark: 'circle', line: 'solid', element: at.element || '' }, b: { name: B, mark: 'diamond', line: 'dashed', element: bt.element || '' } };
    var catList = CATS.map(function (c) { return { id: c.id, ja: c.ja, v: sc.cats[c.id], raw: sc.catsRaw[c.id] }; });
    var maxV = Math.max.apply(null, catList.map(function (c) { return c.v; })), minV = Math.min.apply(null, catList.map(function (c) { return c.v; }));
    catList.forEach(function (c) { c.top = maxV !== minV && c.v === maxV; });
    var split = function (x) { var lo = x.a <= x.b ? 'a' : 'b', hi = lo === 'a' ? 'b' : 'a'; return nameOf(lo) + 'は' + SPLIT[x.key][0] + '、' + nameOf(hi) + 'は' + SPLIT[x.key][1]; };
    var pages = [];
    var add = function (p) { p.no = pages.length + 1; pages.push(p); return p; };

    // ---- P1 二人の相性は何％？ ----
    var line2 = diffOK ? { label: '違い', text: split(tF), keys: [tF.key] } : { label: 'もう一つの共通点', text: '二人とも' + BOTH[traitNear[1].key][side50((traitNear[1].a + traitNear[1].b) / 2)], keys: [traitNear[1].key] };
    var line1 = vShared ? { label: '共通点', text: '二人とも、' + WANT[vShared.key], keys: [vShared.key] } : { label: '共通点', text: '二人とも' + BOTH[tN.key][side50((tN.a + tN.b) / 2)], keys: [tN.key] };
    var line3 = { label: 'あなたにとって', text: diffOK ? FEEL[tF.key][tF.a < tF.b ? 0 : 1] : '近い感覚で遊べそう。違いを探すより、好きな遊びから始められます', keys: diffOK ? [tF.key] : [tN.key] };
    add({ id: 'result', part: 'main', q: '二人の相性は何％？',
      people: { a: { name: A, type: a.typeName || '', element: at.element || '' }, b: { name: B, type: b.typeName || '', element: bt.element || '' } },
      total: sc.total, cats: catList, sub: 'ETIの診断傾向の近さ',
      tagline: allEqual ? '診断の傾向は、すべての項目で同じ。' : diffOK ? NEAR_N[tN.key] + 'は近い。違うのは、' + DIFF_N[tF.key] + '。' : NEAR_N[tN.key] + 'も' + NEAR_N[traitNear[1].key] + 'も近い。',
      lines: allEqual ? [line1, { label: 'もう一つの共通点', text: '気質・行動・価値観の20項目すべてで、二人の値は同じです', keys: [] }, { label: 'あなたにとって', text: '近い感覚で遊べそう。違いを探すより、好きな遊びから始められます', keys: [] }] : [line1, line2, line3],
      note: '総合相性は、ETIの診断傾向の近さを表す星縁独自の指標です（気質40%・行動30%・価値観30%）。仲良くなれる確率や、相手の気持ちを表すものではありません。' });

    // ---- P2 どこが似て、どこが違う？ ----
    var p2rows = [];
    [styN, styF, bigF].forEach(function (x) { if (p2rows.every(function (y) { return y.key !== x.key; })) p2rows.push(x); });
    var allNear2 = p2rows.every(function (x) { return x.gap < NEAR; });
    var p2read = function (x, role) {
      if (x.gap < NEAR) return '二人とも' + BOTH[x.key][side50((x.a + x.b) / 2)];
      if (x.key === 'REF') return 'どこまで決めたら出発できるかに差が出る';
      return nameOf(x.hi) + 'のほうが' + HIP[x.key];
    };
    add({ id: 'diff', part: 'main', q: 'どこが似て、どこが違う？',
      head: allNear2 ? '動き方の傾向は、近い二人' : HEAD_N[styN.key] + 'は近く、' + HEAD_N[styF.key === styN.key ? bigF.key : styF.key] + 'は違う',
      rows: p2rows.map(function (x) { return { key: x.key, ja: x.ja, ends: ENDS[x.key], a: x.a, b: x.b, gap: x.gap, near: x.gap < NEAR, read: p2read(x), ref: x.cat === 'personality' ? 9 : 10 }; }),
      bottom: allNear2 ? '準備の仕方も、ペースも近い二人です' : NEAR_B[styN.key] + '、' + FAR_B[styF.key === styN.key ? bigF.key : styF.key] + 'は違いそう',
      refs: [9, 10] });

    // ---- P3 相手は自分と比べてどんな人？ ----
    var agy = r('AGY'), ref = r('REF'), po = r('PO');
    var tvA = tA[0], tvB = tB[0];
    var lead3 = agy.b >= 60 && ref.b >= 60;
    var head3 = lead3 ? Bs + 'は、先を見通して案を出しやすい人' : Bs + 'が一番大切にしているのは、' + VNOUN[tvB.key];
    var disc;
    if (agy.b >= 60 && po.b <= 45) disc = { title: '提案することと、主導権を持ちたいことは別', text: Bs + 'は自分から案を出しやすい一方、人を動かす立場への優先度は控えめです。', keys: ['AGY', 'PO'] };
    else if (tvA.key === tvB.key) disc = { title: '一番大切にしているものが同じ', text: 'あなたも' + Bs + 'も、価値観の首位は「' + VNOUN[tvB.key] + '」です。', keys: [tvB.key] };
    else disc = { title: '大切にしているものの順番が違う', text: Bs + 'の首位は「' + VNOUN[tvB.key] + '」、あなたの首位は「' + VNOUN[tvA.key] + '」です。' + (r(tvB.key).a >= 60 ? 'あなたも「' + VNOUN[tvB.key] + '」を大切にしています。' : ''), keys: [tvA.key, tvB.key] };
    var sceneRow = function (title, k, lo, hi) { var x = r(k); return { title: title, key: k, a: x.a >= 60 ? hi : lo, b: x.b >= 60 ? hi : lo }; };
    add({ id: 'partner', part: 'main', q: '相手は自分と比べてどんな人？', head: head3,
      table: [sceneRow('予定を決める', 'REF', '当日に選択肢を残しやすい', '先に候補を絞りやすい'), sceneRow('方針を出す', 'AGY', '相手の案も見て決める傾向', '自分から案を出す傾向'), { title: '大切なこと', key: 'values', a: VNOUN[tvA.key], b: VNOUN[tvB.key] }],
      discovery: disc });

    // ---- P4 この人といると、自分はどう感じそう？ ----
    var sF = SCENE[tF.key], buyerLo = tF.a < tF.b;
    var p4;
    if (diffOK && sF) {
      var loW = buyerLo ? 'a' : 'b', hiW = buyerLo ? 'b' : 'a';
      p4 = { head: sF.head[buyerLo ? 0 : 1],
        good: { label: '気が合いそう', a: { who: 'a', text: buyerLo ? sF.good[0] : sF.good[1] }, b: { who: 'b', text: buyerLo ? sF.good[1] : sF.good[0] }, merge: sF.good[2], keys: [tF.key, sF.rel[0]] },
        strain: { label: '気を遣いそう', center: sF.strain[0], a: { who: 'a', text: buyerLo ? sF.strain[1] : sF.strain[2] }, b: { who: 'b', text: buyerLo ? sF.strain[2] : sF.strain[1] }, keys: [tF.key, sF.rel[1]] },
        pivot: 'あなたにとっての分かれ目は、' + sF.pivot };
      void loW; void hiW;
    } else {
      var s4 = side50((tN.a + tN.b) / 2);
      p4 = { head: NEAR_N[tN.key] + 'が近い二人', same: { label: '二人とも好みそう', text: BOTHCOND[tN.key] ? BOTHCOND[tN.key][s4] : '', keys: [tN.key] }, strain: { label: '気を遣いそう', none: true, text: 'この場面は診断だけでは判断できません。' }, pivot: 'あなたにとっての分かれ目は、好きな遊びを一つ伝えられるか' };
    }
    p4.id = 'feel'; p4.part = 'main'; p4.q = 'この人といると、自分はどう感じそう？'; p4.note = '場面は診断の傾向から考えた例です。実際の出来事ではありません。';
    add(p4);

    // ---- P5 原神の誰に似ている？ ----
    var mc = mirrorCompare(P.mirror, Q.mirror);
    var p5 = { id: 'mirror', part: 'main', q: '原神の誰に似ている？', ok: mc.ok, ref: 12 };
    if (mc.ok) {
      var rowM = function (n) { return mc.rows.filter(function (x) { return x.name === n; })[0]; };
      var cm = mc.common, ta = rowM(mc.topA), tb = rowM(mc.topB);
      p5.n = mc.rows.length;
      p5.head = cm ? '二人とも似ているのは、' + cm.name : 'それぞれに近いキャラクター';
      p5.common = cm ? { name: cm.name, a: cm.a, b: cm.b } : null;
      p5.sameTop = mc.topA === mc.topB;
      p5.topA = { name: ta.name, v: ta.a }; p5.topB = { name: tb.name, v: tb.b };
      p5.even = mc.even ? { name: mc.even.name, a: mc.even.a, b: mc.even.b } : null;
      p5.desc = '二人の上位候補を合わせた' + mc.rows.length + '人の中で、どちらから見ても近いキャラ';
    } else { p5.head = 'キャラクターとの一致度'; p5.reason = mc.reason; }
    p5.note = 'キャラクターとの一致度は、各自の診断とキャラクターの近さです。二人の相性ではありません。推しは別の面で扱います。';
    add(p5);

    // ---- P6 元素・武器種・国家 ----
    var arow = function (kind, ja) { var x = at[kind] || '', y = bt[kind] || ''; return x && y ? { kind: kind, ja: ja, a: x, b: y, same: x === y, da: ATTRDEF[kind][x] || '', db: ATTRDEF[kind][y] || '' } : null; };
    var attrs = [arow('element', '元素'), arow('weapon', '武器種'), arow('nation', '国家')].filter(Boolean);
    var sameN = attrs.filter(function (x) { return x.same; }).length, full = attrs.length === 3;
    var commonV = vShared ? '「' + VNOUN[vShared.key] + '」' : null;
    var read6 = !attrs.length ? '診断の属性がそろっていないため、この面は比べていません。'
      : sameN === 0 ? (full ? '三つの属性はすべて別。' : '比べられた属性はどれも別。') + (commonV ? '二人が大切にしている' + commonV + 'は共通です。' : '')
        : sameN === attrs.length ? (full ? '三つの属性はすべて同じ。' : '比べられた属性はどれも同じ。') + (diffOK ? '違いが出るのは「' + tF.ja + '」です。' : '')
          : attrs.filter(function (x) { return x.same; }).map(function (x) { return '同じ' + x.ja; }).join('・') + '。ほかは別の属性です。' + (commonV ? '二人とも' + commonV + 'を大切にしています。' : '');
    add({ id: 'attrs', part: 'main', q: '元素・武器種・国家はどう違う？', head: at.element && bt.element ? (at.element === bt.element ? '同じ' + at.element + '。二人の旅人像' : at.element + 'と' + bt.element + '。二人の旅人像') : '二人の旅人像',
      rows: attrs, read: read6, note: '元素・武器種・国家は ETI の診断結果の属性です。総合相性に加点していません。好きな元素や、カードのテーマとは別のものです。' });

    // ---- P7 実際に一緒に楽しめそうなこと ----
    var ta7 = tagsOf(pa), tb7 = tagsOf(pb);
    var both7 = tb7.filter(function (x) { return ta7.indexOf(x) >= 0; });
    var wishB = (pb.lookingFor || []).filter(function (x) { return (pa.lookingFor || []).indexOf(x) < 0; }).slice(0, 3);
    var wl = pb.welcome || {};
    var unknown7 = [];
    if (!wl.vc && !pb.vc) unknown7.push('通話の希望');
    var oshiA = (pa.oshi || []).slice(), oshiB = (pb.oshi || []).slice();
    var oshiBoth = oshiB.filter(function (x) { return oshiA.indexOf(x) >= 0; });
    var ov = overlapSpan(pa.hours, pb.hours, !!X.sameTz);
    var night = ov && ov.span && ov.span[0] >= 18 * 60 - 1440 && (ov.span[0] % 1440 >= 18 * 60 || ov.span[0] % 1440 < 4 * 60);
    var short7 = uniq(both7.map(function (x) { return SAMPLE_TAG[x] || x; })).sort(function (x, y) { return (x === '探索' ? 0 : 1) - (y === '探索' ? 0 : 1); }).slice(0, 2);
    var emptyProfile = !ta7.length && !tb7.length && !oshiA.length && !oshiB.length && !pa.hours && !pb.hours;
    var hasExplore = both7.some(function (x) { return /探索/.test(x); }), hasPhoto = both7.indexOf('写真') >= 0;
    add({ id: 'together', part: 'main', q: '実際に一緒に楽しめそうなことは？', empty: emptyProfile,
      head: emptyProfile ? 'まだ、二人の接点はプロフィールに書かれていません' : short7.length ? (night ? '夜の' : '') + short7.join('と') + 'が、二人の接点' : '公開プロフィールで分かる、二人のこと',
      time: ov && !ov.unknown ? ov : { unknown: true, a: pa.hours || '', b: pb.hours || '' }, hours: { a: pa.hours || '', b: pb.hours || '' },
      both: both7, wish: wishB, unknown: unknown7,
      oshi: oshiBoth.length ? { both: oshiBoth.slice(0, 3), a: [], b: [] } : { both: [], a: oshiA.slice(0, 3), b: oshiB.slice(0, 3) },
      bottom: emptyProfile ? '' : hasExplore && hasPhoto ? (ov && ov.from && night ? '同じ夜の時間に、' : '') + '探索しながら気に入った景色を撮る楽しみが重なります' : both7.length ? (ov && ov.from ? '重なる時間に、' : '') + '「' + both7.slice(0, 2).join('」「') + '」を一緒に楽しめそうです' : '共通の好みはまだ見つかっていません。相手のページで好きなものを見てみましょう',
      note: 'プロフィールは、購入時に相手が公開していた範囲だけを使っています。書かれていないことは「まだ分からない」として扱います。' });

    // ---- P8 気になったら、どう関わる？ ----
    var cx = X.contact || {};
    var dmOK = wl.dm === 'yes';
    var scene8 = hasExplore && hasPhoto ? { title: '二人で遊ぶなら、景色を探す短い旅', steps: ['集合', '気になる場所へ', '一枚ずつ撮影'] }
      : hasExplore ? { title: '二人で遊ぶなら、近くを少し探索', steps: ['集合', '気になる場所へ', '見つけたものを話す'] }
        : hasPhoto ? { title: '二人で遊ぶなら、撮影の小さな旅', steps: ['集合', '景色のいい場所へ', '一枚ずつ撮影'] }
          : both7.length ? { title: '二人で遊ぶなら、「' + both7[0] + '」から', steps: ['集合', both7[0], '感想を一言'] } : null;
    var contact;
    if (cx.stopped) contact = { state: 'stopped', text: '' };
    else if (dmOK && both7.length) contact = { state: 'invite', text: hasExplore && hasPhoto ? '今度、夜に20分くらい一緒に探索しませんか？　途中で景色のいい場所があったら写真も撮りたいです' : '今度、20分くらい一緒に遊びませんか？　お互い「' + both7[0] + '」が好きなので、その話もしてみたいです' };
    else if (dmOK) contact = { state: 'ask', text: '最近、原神では何をして遊ぶことが多いですか？' };
    else contact = { state: 'react', text: both7.length ? 'まずは' + short7.join('や') + 'の共通点に、ハートで反応できます' : 'まずは' + Bs + 'のページで、気になった項目にハートで反応できます', canView: !!cx.canView };
    add({ id: 'action', part: 'main', q: '気になったら、どう関わる？', head: scene8 ? scene8.title : '気になったら、小さな一歩から', scene: scene8, contact: contact,
      after: { title: '次も遊びたいか迷ったら', items: ['自分の希望も言えた？', 'また一緒にしたいことがある？'] },
      end: '本編はここまで。続く4面は、数値を確かめたい人のための詳細です。' });

    // ---- 詳細 P9 気質 ----
    add({ id: 'bigfive', part: 'detail', q: '気質の近さ ' + sc.cats.personality + '％（この項目だけの近さ。総合の相性ではありません）', cat: 'personality', score: sc.cats.personality,
      dates: { a: a.diagnosedAt || '', b: b.diagnosedAt || '' }, version: { diagnosis: a.diagnosisVersion, scoring: a.scoringVersion },
      head: allEqual || bigF.gap < NEAR ? '気質の傾向は、近い二人' : P9_HEAD[bigN.key] + 'は近く、' + P9_HEAD[bigF.key] + 'に差',
      axes: big.map(function (x) { return { key: x.key, ja: AXIS[x.key].ja, a: x.a, b: x.b }; }),
      read: allEqual || bigF.gap < NEAR ? '五つの気質は、どれも近い値です。' : P9_NEAR[bigN.key] + '、' + P9_FAR[bigF.key] + '。',
      note: '五角形は上から時計回りに外向性・開放性・誠実性・協調性・情緒反応性。中心0、外周100。情緒反応性は気づきやすさの傾向で、良し悪しではありません。' });

    // ---- 詳細 P10 行動 ----
    var styAsc = sty.slice().sort(byGapAsc), styDesc = sty.slice().sort(byGapDesc);
    var tieN = styAsc[1] && styAsc[1].gap === styAsc[0].gap, tieF = styDesc[1] && styDesc[1].gap === styDesc[0].gap;
    var agyNote = agy.gap >= NEAR && styN.key !== 'AGY' && styF.key !== 'AGY' ? { key: 'AGY', a: agy.a, b: agy.b, text: nameOf(agy.hi) + (agy.hi === 'b' ? 'さん' : '') + 'のほうが案を出しやすい' } : null;
    add({ id: 'style', part: 'detail', q: '行動の近さ ' + sc.cats.style + '％（この項目だけの近さ。総合の相性ではありません）', cat: 'style', score: sc.cats.style,
      head: allEqual || styF.gap < NEAR ? '行動の傾向は、近い二人' : styN.key === 'REL' && agyNote ? '相手に合わせることと、自分から決めること' : VERB10[styN.key] + 'は近く、' + VERB10[styF.key] + 'に差',
      rows: sty.map(function (x) { return { key: x.key, ja: x.ja, ends: ENDS[x.key], def: (AXDEF[x.key] || {}).def || '', a: x.a, b: x.b, gap: x.gap }; }),
      nearest: { key: styN.key, ja: styN.ja, a: styN.a, b: styN.b, label: tieN ? '近い行動の一つ' : '最も近い行動' },
      farthest: styF.gap >= NEAR ? { key: styF.key, ja: styF.ja, a: styF.a, b: styF.b, label: tieF ? '差がある行動の一つ' : '最も差がある行動' } : null,
      extra: agyNote });

    // ---- 詳細 P11 価値観 ----
    var bigGap = vFar.gap >= FAR;
    add({ id: 'values', part: 'detail', q: '価値観の近さ ' + sc.cats.values + '％（この項目だけの近さ。総合の相性ではありません）', cat: 'values', score: sc.cats.values,
      head: vShared ? '共に大切なのは、' + VNOUN[vShared.key] : '大切にしているものの近さ',
      nearCount: valNearList.length, total: 10,
      grid: vals.map(function (x) { return { key: x.key, ja: x.ja, a: x.a, b: x.b, near: x.gap <= NEAR_VALUE }; }),
      picks: [
        { label: allEqual ? '優先度が近い' : '優先度が一番近い', key: vNear.key, ja: vNear.ja, a: vNear.a, b: vNear.b },
        vShared ? { label: '二人とも重視', key: vShared.key, ja: vShared.ja, a: vShared.a, b: vShared.b } : null,
        allEqual ? null : { label: bigGap ? '差が大きい' : 'この中で比較的違う', key: vFar.key, ja: vFar.ja, a: vFar.a, b: vFar.b },
      ].filter(Boolean),
      read: !allEqual && vFar.gap > 0 && vShared && vShared.key !== vFar.key ? nameOf(vFar.hi) + (vFar.hi === 'b' ? 'さん' : '') + 'のほうが' + VMORE[vFar.key] + 'ても、' + VTHINK[vShared.key] + 'は共通です。' : vShared ? VTHINK[vShared.key] + 'は、二人に共通しています。' : '',
      explain: '「近い項目」は差が10点以内の価値観の数、「価値観の近さ」は10項目全体の差から出した値です。別の指標なので、件数から％に換算しません。' });

    // ---- 詳細 P12 キャラ一致度 ----
    add({ id: 'mirrorall', part: 'detail', q: 'キャラ一致度を全候補で見る', ok: mc.ok,
      head: mc.ok ? '二人の上位候補を合わせた' + mc.rows.length + '人' : 'キャラクター照合の結果がそろっていません',
      rows: mc.ok ? mc.rows.map(function (x) { return { name: x.name, a: x.a, b: x.b }; }) : [],
      bottom: mc.ok ? (mc.common ? '二人とも高い候補は' + mc.common.name + '。' : '') + (mc.even ? '二人の値が最も近い候補は' + mc.even.name + '。' : '') : '',
      rule: '各自の上位候補（' + (mc.ok ? '版 ' + (P.mirror.version || '') : '') + '）を合わせて並べています。順番はあなたの一致度の高い順です。片方の候補にしかないキャラは「―」とし、二人の比較からは外します。「二人とも高い」は、二人のうち低い側の一致度が最も高い候補です。' });

    // ---- 第47回：各面の view（答え→主図→読み取り）。数値・軸・人名はすべて上の比較結果から ----
    (function () {
      var As = A === 'あなた' ? 'あなた' : A + 'さん';
      var nm = function (w) { return w === 'a' ? As : Bs; };
      var hiOf = function (x) { return x.a > x.b ? 'a' : 'b'; }, loOf = function (x) { return x.a > x.b ? 'b' : 'a'; };
      var fill = function (t, x) { return String(t).replace(/\{H\}/g, nm(hiOf(x))).replace(/\{L\}/g, nm(loOf(x))); };
      var pg = function (id) { return pages.filter(function (p) { return p.id === id; })[0]; };
      var isV = function (x) { return x.cat === 'values'; };
      var nearOf = function (x) { return isV(x) ? x.gap <= NEAR_VALUE : x.gap < NEAR; };
      var VC = { BE: '身近な人に喜んでもらえること' };
      var used = [];
      var KANJI = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
      Object.keys(CH_EN).forEach(function (id) { var p = pg(id); if (p) p.v = { en: CH_EN[id], ja: CH_JA[id] }; });

      // P1
      var p1 = pg('result').v, loF = loOf(tF), hiF = hiOf(tF);
      p1.title = '二人の相性解析';
      p1.summary = [vShared ? '二人とも、' + (VC[vShared.key] || VNOUN[vShared.key]) + 'を大切にします。' : '二人とも、' + BOTH[tN.key][side50((tN.a + tN.b) / 2)] + '傾向があります。',
        allEqual ? '気質・行動・価値観の20項目すべてで、二人の値は同じです。' : diffOK && EASE[tF.key] ? nm(loF) + 'は' + EASE[tF.key][0] + 'が、' + nm(hiF) + 'は' + EASE[tF.key][1] + 'があると、気楽に遊べそうです。' : '気質と行動の傾向も近く、似た感覚で遊べそうです。'];
      p1.formula = '気質40％・行動30％・価値観30％から算出。仲良くなれる確率や好意は測っていません';

      // P2
      var p2 = pg('diff').v;
      var catSorted = catList.slice().sort(function (x, y) { return y.v - x.v || (x.id === 'values' ? -1 : y.id === 'values' ? 1 : 0); });
      var topC = catSorted[0], catEq = catList.every(function (c) { return c.v === topC.v; });
      p2.head = catEq ? '三つの分野が、同じくらい近い' : 'いちばん近いのは、' + { values: '大切にすること', personality: '気質', style: '動き方' }[topC.id];
      p2.lead = topC.id === 'values' ? { text: '価値観10項目のうち' + valNearList.length + '項目が近い', n: valNearList.length, of: 10 } : { text: topC.ja + 'の近さ ' + topC.v + '％' };
      var r1 = vShared || vNear, r2 = styN, r3 = diffOK ? tF : traitNear.filter(function (x) { return x.key !== r2.key; })[0];
      if (r3.key === r2.key) r3 = traitNear.filter(function (x) { return x.key !== r2.key; })[0];
      p2.rows = [r1, r2, r3].map(function (x) {
        var near = nearOf(x);
        return { key: x.key, cat: x.cat, title: DAILY[x.key], ja: x.ja, ends: isV(x) ? VENDS : ENDS[x.key], a: x.a, b: x.b, gap: x.gap, near: near,
          text: near ? NEARLINE[x.key] : isV(x) ? nm(hiOf(x)) + 'のほうが「' + VNOUN[x.key] + '」を重視しやすい。' : fill(FARLINE10[x.key], x) };
      });
      p2.close = '同じなのは' + SAMEC[r1.key] + 'ところ。' + (diffOK ? FAR_B[tF.key] + 'には差がありそうです。' : '動き方の傾向も近い二人です。');
      used = used.concat([r1.key, r2.key, r3.key]);

      // P3（相手の素顔）
      var p3 = pg('partner').v, l1, l2;
      p3.element = bt.element || ''; p3.type = b.typeName || ''; p3.name = B;
      if (agy.b >= 60 && po.b <= 45) {
        p3.head = Bs + 'は、先に案を出す人';
        l1 = { cat: '行動', key: 'AGY', ja: AXIS.AGY.ja, v: agy.b, text: '自分から案を出しやすい' };
        l2 = { cat: '価値観', key: 'PO', ja: AXIS.PO.ja, v: po.b, text: '影響力を持つことの優先度は控えめ' };
        p3.body = '行き先を提案してくれると、全部決めたい人に見えるかもしれません。' + Bs + 'の場合、方針を出す傾向は強めでも、影響力を持つことの優先度は低めです。';
      } else {
        var ext = trait.slice().sort(function (x, y) { return Math.abs(y.b - 50) - Math.abs(x.b - 50) || R_ORDER.indexOf(x.key) - R_ORDER.indexOf(y.key); })[0];
        var hi3 = ext.b >= 50 ? 0 : 1;
        p3.head = Bs + 'は、' + PERSON[ext.key][hi3];
        l1 = { cat: ext.cat === 'style' ? '行動' : '気質', key: ext.key, ja: ext.ja, v: ext.b, text: TRAITI[ext.key][hi3] };
        l2 = { cat: '価値観', key: tvB.key, ja: AXIS[tvB.key].ja, v: tvB.b, text: '「' + VNOUN[tvB.key] + '」の優先度が最も高い' };
        p3.body = Bs + 'は' + TRAITI[ext.key][hi3] + '傾向があり、価値観では「' + VNOUN[tvB.key] + '」をいちばん大切にしています。' + (r(tvB.key).a >= 60 ? As + 'も、この価値観を大切にしています。' : '');
      }
      p3.lines = [l1, l2];
      var c3 = traitNear.filter(function (x) { return used.indexOf(x.key) < 0 && x.key !== l1.key; })[0];
      p3.common = c3 && c3.gap < NEAR ? { key: c3.key, text: As + 'との共通点は、' + COMMONN[c3.key] + '。', note: c3.ja + '　' + A + ' ' + c3.a + '・' + B + ' ' + c3.b, a: c3.a, b: c3.b, ja: c3.ja }
        : { text: As + 'とは、どの傾向にも少しずつ差があります。' };
      used = used.concat([l1.key]);

      // P4（新しい発見）
      var p4v = pg('feel').v;
      var cand = THEMES.map(function (t) { var x = r(t.axes[0]), y = r(t.axes[1]); return { t: t, x: x, y: y, score: x.gap + y.gap, max: Math.max(x.gap, y.gap) }; })
        .filter(function (c) { return used.indexOf(c.t.axes[0]) < 0 && used.indexOf(c.t.axes[1]) < 0 && c.max >= NEAR; })
        .sort(function (x, y) { return y.score - x.score; });
      if (cand.length) {
        var th = cand[0].t, x0 = cand[0].x, x1 = cand[0].y, cm4 = r(th.common);
        var lead4 = x0.gap >= NEAR ? x0 : x1;
        p4v.mode = 'theme'; p4v.theme = th.id; p4v.head = th.head;
        p4v.rows = [{ key: x0.key, label: th.label[0], ja: x0.ja, a: x0.a, b: x0.b, gap: x0.gap }, { key: x1.key, label: th.label[1], ja: x1.ja, a: x1.a, b: x1.b, gap: x1.gap }];
        p4v.common = { key: cm4.key, label: { HE: '楽しみを大事にする', CO: '約束を守る', BE: '相手を気にかける', SE: '安心を大切にする' }[cm4.key] || SAMEC[cm4.key], ja: cm4.ja, a: cm4.a, b: cm4.b, near: nearOf(cm4) };
        if (!(cm4.gap < NEAR)) p4v.common = null; // 差が大きい軸は「共通」と呼ばない
        p4v.body = th.lead + fill(th.txt[0], lead4) + '、' + fill(th.txt[1], lead4);
        p4v.sub = As + 'から見ると';
        p4v.buyer = th.buyer[loOf(lead4) === 'a' ? 0 : 1];
        used = used.concat(th.axes);
      } else {
        var sh = vals.filter(function (x) { return x.a >= 55 && x.b >= 55; }).sort(function (x, y) { return Math.min(y.a, y.b) - Math.min(x.a, x.b) || x.key.localeCompare(y.key); }).slice(0, 2);
        if (!sh.length) sh = vals.slice().sort(function (x, y) { return (y.a + y.b) - (x.a + x.b); }).slice(0, 2);
        p4v.mode = 'shared'; p4v.head = '似ている中でも、共に優先すること';
        p4v.rows = sh.map(function (x) { return { key: x.key, label: DAILY[x.key], ja: x.ja, a: x.a, b: x.b, gap: x.gap }; });
        p4v.body = '大きな違いが見当たらない二人です。共に大切にしているのは、' + sh.map(function (x) { return '「' + VNOUN[x.key] + '」'; }).join('と') + '。';
        p4v.sub = As + 'から見ると';
        p4v.buyer = '違いを探すより、同じものを大切にしていることから話を始めると、会話が続きやすくなります。';
      }

      // P5（似ているキャラ）
      var p5v = pg('mirror').v;
      if (mc.ok) {
        var both5 = mc.rows.filter(function (x) { return x.a !== null && x.b !== null; });
        var rankIn = function (w, n) { var l = mc.rows.filter(function (x) { return x[w] !== null; }); var me = l.filter(function (x) { return x.name === n; })[0]; if (!me) return null; return 1 + l.filter(function (x) { return x[w] > me[w]; }).length; };
        var ta5 = mc.rows.filter(function (x) { return x.name === mc.topA; })[0], tb5 = mc.rows.filter(function (x) { return x.name === mc.topB; })[0], cm5 = mc.common;
        p5v.common = cm5 ? { name: cm5.name, a: cm5.a, b: cm5.b } : null;
        p5v.tops = mc.topA === mc.topB ? null : [{ who: 'a', name: ta5.name, v: ta5.a }, { who: 'b', name: tb5.name, v: tb5.b }];
        p5v.n = mc.rows.length; p5v.pool = '各自の上位候補を合わせた' + mc.rows.length + '人で比較';
        if (!cm5) p5v.body = '二人の候補に、共通するキャラクターはいませんでした。';
        else if (mc.topA === mc.topB) p5v.body = '二人の一位は、どちらも' + cm5.name + '。一致度は' + As + 'が' + cm5.a + '％、' + Bs + 'が' + cm5.b + '％です。';
        else if (cm5.name === mc.topB) { var rk = rankIn('a', cm5.name); p5v.body = As + 'の一位は' + ta5.name + '。' + Bs + 'の一位でもある' + cm5.name + 'は、' + As + 'にとっても' + (rk <= 3 ? '上位に入っています。' : KANJI[rk - 1] + '位の候補です。'); }
        else if (cm5.name === mc.topA) { var rk2 = rankIn('b', cm5.name); p5v.body = Bs + 'の一位は' + tb5.name + '。' + As + 'の一位でもある' + cm5.name + 'は、' + Bs + 'にとっても' + (rk2 <= 3 ? '上位に入っています。' : KANJI[rk2 - 1] + '位の候補です。'); }
        else p5v.body = 'それぞれの一位は' + ta5.name + 'と' + tb5.name + '。どちらから見ても近いのが' + cm5.name + 'です。';
        p5v.head = cm5 ? (mc.topA === mc.topB ? '二人の一位は、どちらも' + cm5.name : '二人の共通候補は、' + cm5.name) : 'それぞれに近いキャラクター';
        void both5;
      } else p5v.head = 'キャラクターとの一致度';

      // P6（属性）
      var p6v = pg('attrs').v;
      p6v.a = { element: at.element || '', type: a.typeName || '' }; p6v.b = { element: bt.element || '', type: b.typeName || '' };
      p6v.rows = attrs.map(function (x) { var sa = ATTRSHORT[x.kind][x.a] || '', sb = ATTRSHORT[x.kind][x.b] || '';
        return { kind: x.kind, ja: x.ja, a: x.a, b: x.b, same: x.same, sa: sa, sb: sb, link: x.same ? '二人とも' + x.a + '。' + sa + '傾向を共有しています。' : x.a + 'は' + sa + '、' + x.b + 'は' + sb + '。' }; });
      var nSame = attrs.filter(function (x) { return x.same; }).length;
      p6v.head = at.element && bt.element ? (at.element === bt.element ? '同じ' + at.element + '、二人の旅人像' : at.element + 'と' + bt.element + '、二人の旅人像') : '二人の旅人像';
      p6v.close = !attrs.length ? '診断の属性がそろっていないため、この面は比べていません。'
        : nSame === 0 ? (attrs.length === 3 ? '元素も武器種も国家も違う二人。' : '比べられた属性はどれも違う二人。') + 'それでも、価値観では10項目のうち' + valNearList.length + '項目が近い組み合わせです。'
          : nSame === attrs.length ? (attrs.length === 3 ? '元素も武器種も国家も同じ二人。' : '比べられた属性はどれも同じ二人。') + (diffOK ? '違いが出るのは「' + tF.ja + '」です。' : '')
            : attrs.filter(function (x) { return x.same; }).map(function (x) { return x.ja; }).join('と') + 'が同じ二人。ほかの属性は違います。';

      // P7（ゲームでの二人）
      var p7 = pg('together');
      if (p7) {
        var v7 = p7.v, ok7 = ov && ov.from;
        v7.head = ok7 ? '二人の時間が重なるのは、' + (night ? '夜の' : '') + (ov.minutes < 120 ? ov.minutes + '分' : durJa(ov.minutes)) : both7.length ? '二人とも好きなのは、' + short7.join('と') : '公開プロフィールで分かる、二人のこと';
        v7.time = ok7 ? { from: ov.from, to: ov.to, minutes: ov.minutes, a: ov.a, b: ov.b, span: ov.span, ha: pa.hours, hb: pb.hours } : null;
        if (ok7) {
          var sa = ov.a[0], sb = ov.b[0], ea = ov.a[1];
          var t1 = sa < sb ? As + 'が遊び始めてから、' + Bs + 'の活動時間が始まるまでに' + durJa(sb - sa) + 'あります。' : sb < sa ? Bs + 'が遊び始めてから、' + As + 'の活動時間が始まるまでに' + durJa(sa - sb) + 'あります。' : '二人は同じ時刻に遊び始めます。';
          var pos = ov.span[0] === sa && ov.span[1] === ea ? '二人の時間が重なるのは、' + As + 'の活動時間のすべてです。' : ov.span[1] === ea ? '二人の時間が重なるのは、' + As + 'の活動時間の後半です。' : ov.span[0] === sa ? '二人の時間が重なるのは、' + As + 'の活動時間の前半です。' : '二人の時間が重なるのは、' + As + 'の活動時間の中ほどです。';
          v7.body = t1 + pos;
        } else v7.body = ov && ov.none ? '公開している活動時間は重なっていません。' : '活動時間は、どちらかが公開していないため比べていません。';
        v7.likes = both7.slice(0, 3); v7.wish = wishB; v7.unknown = unknown7; v7.oshi = oshiBoth.slice(0, 3);
        v7.note = '公開している活動時間と好みです。予定の約束ではありません。';
        v7.photoOnly = hasPhoto && !hasExplore;
      }

      // P8（総括）
      var p8 = pg('action').v;
      p8.synth = allEqual || !diffOK ? '似た歩幅で、好きな遊びから。' : SYNTH[tF.key] || '似た歩幅で、好きな遊びから。';
      p8.reads = [{ label: '安心できるところ', text: SAFE[tN.key] || '傾向の近いところがある' },
        diffOK ? { label: '広がるところ', text: fill(GROW[tF.key], tF) } : { label: '広がるところ', text: '似た感覚で、好きな遊びから始められる' },
        diffOK ? { label: '気を遣うところ', text: fill(CARE[tF.key], tF) } : { label: '気を遣うところ', text: '診断の傾向からは、目立つ場面は見つかりません' }];
      p8.body = diffOK && SCENE[tF.key] ? As + 'にとって、この人と気楽に遊べるかを考える目安は、' + SCENE[tF.key].pivot + 'です。' : As + 'にとっては、違いを探すより、好きな遊びを一つ伝えられるかが目安になりそうです。';
      p8.play = hasExplore && hasPhoto ? (night ? '夜の' : '') + '探索で、気になった景色を一枚ずつ。選んだ場所の違いが、そのまま会話のきっかけになります。'
        : hasExplore ? '近くを少し探索して、見つけたものを話す。小さな発見が、そのまま会話のきっかけになります。'
          : hasPhoto ? '景色のいい場所で、一枚ずつ。選んだ景色の違いが、そのまま会話のきっかけになります。'
            : both7.length ? '「' + both7[0] + '」を、短い時間から。好きなところの違いが、そのまま会話のきっかけになります。' : null;
      p8.contact = contact;

      // P9（気質）
      var p9 = pg('bigfive').v;
      p9.head = '気質の近さ ' + sc.cats.personality + '％';
      p9.sub = allEqual || bigF.gap < NEAR ? '気質の傾向は、近い二人' : P9TOP[bigN.key] + '。' + P9FAR[bigF.key];
      p9.rows = big.map(function (x) { return { key: x.key, ja: x.ja, a: x.a, b: x.b, read: READ9[x.key] }; });
      p9.body = allEqual || bigF.gap < NEAR ? '五つの気質は、どれも近い値です。' : bigN.ja + 'は近い一方、' + bigF.ja + 'にはこの5項目で最大の差があります。' + P9NEARM[bigN.key] + P9MEAN[bigF.key];
      p9.note = '誠実性は計画の立て方、情緒反応性は変化への気づき方の傾向です。人柄の良し悪しではありません。';

      // P10（行動）
      var p10 = pg('style').v;
      p10.head = '行動の近さ ' + sc.cats.style + '％';
      p10.rows = sty.map(function (x) { var near = x.gap < NEAR; return { key: x.key, ja: x.ja, a: x.a, b: x.b, gap: x.gap, near: near, text: near ? NEARLINE[x.key].replace(/^どちらも、/, '二人とも、') : fill(FARLINE10[x.key], x) }; });
      var aut = r('AUT'), rol = r('ROL');
      p10.close = allEqual || styF.gap < NEAR ? '五つの行動は、どれも近い二人です。'
        : aut.gap < NEAR && (agy.gap >= NEAR || rol.gap >= NEAR) ? '進行を引き受けやすい人が、毎回その役を望むとは限りません。二人がどこまで自分で決めたいかは、意外に近いところです。'
          : NEAR_N[styN.key] + 'は近く、' + DIFF_N[styF.key] + 'に差があります。';

      // P11（価値観）
      var p11 = pg('values').v;
      var farV = vals.slice().sort(byGapDesc).filter(function (x) { return x.gap > NEAR_VALUE; }).slice(0, 2);
      p11.head = '価値観の近さ ' + sc.cats.values + '％';
      p11.lead = valNearList.length + '／10項目が近い'; p11.leadSub = '二人の差が10点以内';
      p11.focus = uniq([vNear.key, vShared ? vShared.key : null, farV[0] ? farV[0].key : null]);
      p11.rows = vals.map(function (x) { return { key: x.key, ja: x.ja, a: x.a, b: x.b, gap: x.gap, near: x.gap <= NEAR_VALUE }; });
      var topSame = tA[0].key === tB[0].key && tA[0].a !== tA[1].a && tB[0].b !== tB[1].b;
      p11.close1 = 'いちばん近いのは' + vNear.ja + '。' + (topSame ? '二人とも最も重視するのは' + tA[0].ja + '。' : vShared ? '二人とも重視するのは' + vShared.ja + '。' : '');
      p11.close2 = farV.length ? '二人の優先順位を分けるのは、' + farV.map(function (x) { return x.ja; }).join('と') + 'です。' + (vShared ? VTHINK[vShared.key] + 'は近くても、' : '') +
        (farV.length === 2 && farV.some(function (x) { return x.key === 'ST'; }) && farV.some(function (x) { return x.key === 'AC'; }) ? '何か新しいことを成し遂げる喜びには温度差がありそうです。' : farV.map(function (x) { return '「' + VNOUN[x.key] + '」'; }).join('や') + 'の重みには温度差がありそうです。')
        : '十の価値観は、どれも10点以内の差に収まっています。';
      p11.explain = '84％は10項目全体の差から出した近さ、7は差が10点以内の項目の数です。別の指標なので、件数から％に換算しません。'.replace('84', sc.cats.values).replace('7は', valNearList.length + 'は');

      // P12（キャラ全候補）
      var p12 = pg('mirrorall').v;
      if (mc.ok) {
        var bothR = mc.rows.filter(function (x) { return x.a !== null && x.b !== null; });
        var rank = function (list, w) { return list.slice().sort(function (x, y) { return y[w] - x[w] || x.name.localeCompare(y.name); }).map(function (x, i, l) { return { name: x.name, v: x[w], rank: 1 + l.filter(function (z) { return z[w] > x[w]; }).length }; }); };
        // 第49回：二人の上位に共通の顔ぶれが少ないときは、各自の上位をそのまま並べる（相手側の値は推測しない）
        var disjoint = bothR.length < 2;
        var LA = disjoint ? rank(mc.rows.filter(function (x) { return x.a !== null; }), 'a').slice(0, 6) : rank(bothR, 'a'),
          LB = disjoint ? rank(mc.rows.filter(function (x) { return x.b !== null; }), 'b').slice(0, 6) : rank(bothR, 'b');
        p12.disjoint = disjoint;
        var rkA = function (n) { return LA.filter(function (x) { return x.name === n; })[0]; }, rkB = function (n) { return LB.filter(function (x) { return x.name === n; })[0]; };
        p12.head = '同じキャラでも、近さはどう違う？';
        p12.colA = LA; p12.colB = LB; p12.n = bothR.length;
        var topA12 = LA[0], hl = uniq([topA12 && topA12.name, mc.common && mc.common.name]);
        p12.highlight = hl;
        var lines12 = [];
        if (mc.common) lines12.push('二人とも一致度が高いのは' + mc.common.name + '。' + (mc.even ? '二人の一致度の差が最も小さいのは' + mc.even.name + 'です。' : ''));
        var tb12 = topA12 ? rkB(topA12.name) : null;
        var t2 = '';
        if (topA12 && tb12 && tb12.rank > 1) t2 += As + 'の一位・' + topA12.name + 'は、' + Bs + 'ではこの' + bothR.length + '人の中で' + KANJI[tb12.rank - 1] + '位。';
        var rise = LA.filter(function (x) { return rkB(x.name); }).map(function (x) { var y = rkB(x.name); return { name: x.name, ra: x.rank, rb: y.rank, d: x.rank - y.rank }; }).filter(function (x) { return x.name !== (topA12 && topA12.name); }).sort(function (x, y) { return y.d - x.d; })[0];
        if (rise && rise.d >= 2) t2 += rise.name + 'は反対に、' + As + 'の' + KANJI[rise.ra - 1] + '位から' + Bs + 'の' + KANJI[rise.rb - 1] + '位に上がります。';
        if (t2) lines12.push(t2);
        p12.lead = disjoint ? '二人の上位候補は、顔ぶれが分かれています' : '見方を変えると、別の名前が浮かびます';
        p12.body = lines12;
        p12.close = '全体の傾向が近くても、自分に似た人として浮かぶ顔ぶれには違いがあります。';
        p12.rule = '二人の上位候補を合わせて順位で比較。共通候補は、二人のどちらから見ても上位に入る人です。キャラクターとの一致度の数値は載せていません。';
        if (disjoint) p12.rule = '各自の上位候補を一致度の高い順に並べています。二人の上位に共通する候補はいません。線は共通する候補だけを結びます';
        p12.version = (P.mirror && P.mirror.version) || '';
        void rkA;
      } else p12.head = 'キャラクター照合の結果がそろっていません';
    })();
    // ---- 第48回：データを先に見せ、図の読み方 → 心理学の枠組みに沿った解釈の順にする ----
    //   強調の印：⟦a:…⟧＝あなた（あなたの元素色）、⟦b:…⟧＝相手（相手の元素色）、⟦k:…⟧＝要点（金）、⟦c:名前⟧＝キャラクター（キャラの元素色）
    (function () {
      var As = A === 'あなた' ? 'あなた' : A + 'さん';
      var pg = function (id) { return pages.filter(function (p) { return p.id === id; })[0]; };
      var E = function (w, s) { return '⟦' + w + ':' + String(s).replace(/[⟦⟧]/g, '') + '⟧'; };
      var nm = function (w) { return w === 'a' ? As : Bs; };
      var hiW = function (x) { return x.a > x.b ? 'a' : 'b'; }, loW = function (x) { return x.a > x.b ? 'b' : 'a'; };
      var pair = function (x) { return E('a', A + ' ' + x.a) + '・' + E('b', B + ' ' + x.b); };
      var deg = function (g) { return g >= FAR ? '大きな差' : g >= NEAR ? 'やや差' : '近い値'; };
      var BASIS = {
        values: 'シュワルツの価値観理論では、10の基本的な価値観が「何を選び、何を避けるか」の判断基準として働くとされます。',
        big5: 'Big Five（性格の5因子モデル）は、性格を5つの基本的な次元で捉える、心理学で最も広く使われている枠組みです。',
        style: '行動スタイルは、人と一緒に動くときの進め方の傾向です。値が近い軸ほど、役割分担や決め方の調整が少なく済みます。',
        sim: '価値観や態度が似た相手には親しみを感じやすいことが、対人魅力の研究（類似性—魅力効果）で知られています。',
      };
      var VMEAN = { SD: '自分で考え、選ぶ自由', ST: '新しさや変化のある体験', HE: '楽しさや心地よさ', AC: '目標を達成する手応え', PO: '任されること・影響力', SE: '安心できる安定', CO: '約束やルールを守ること', TR: '受け継がれてきた習慣', BE: '身近な人の幸せ', UN: '誰にとっても公平であること' };
      var VSHORT = { SD: '選ぶ自由', ST: '新しい体験', HE: '楽しさ', AC: '達成の手応え', PO: '影響力', SE: '安心・安定', CO: 'ルールを守る', TR: '習慣・伝統', BE: '身近な人の幸せ', UN: '公平さ' };
      var VGRP = { SD: '変化への開放', ST: '変化への開放', HE: '変化への開放', AC: '自己高揚', PO: '自己高揚', SE: '保守', CO: '保守', TR: '保守', BE: '自己超越', UN: '自己超越' };
      var TM = {
        E: ['人との交流から活力を得る度合い', '人と過ごす時間で元気になりやすい', '一人や少人数の時間で回復しやすい'],
        O: ['新しい考えや体験への関心', '知らない場所や新しい遊び方に惹かれやすい', '慣れた遊び方を深めることに満足しやすい'],
        C: ['計画性・几帳面さ', '予定や段取りを先に決めておきたい', 'その場の状況に合わせて決めたい'],
        A: ['相手を思いやり、協力しようとする姿勢', '意見の違いを折り合いで解決しようとする', '思ったことを率直に伝える'],
        N: ['気持ちの揺れやすさ・変化への敏感さ', '予定の変化や小さなサインに気づきやすい', '変化があっても気持ちが揺れにくい'],
        AGY: ['自分から方針を出す度合い', '自分から行き先や作戦を提案しやすい', '相手の案に乗って動きやすい'],
        REL: ['相手と歩調を合わせる度合い', '相手の様子を見ながら合わせやすい', '自分のペースを保ちやすい'],
        ROL: ['任された役割を続ける度合い', '引き受けた役を最後までやり切りたい', '状況に応じて役を交代しやすい'],
        REF: ['動く前に考える度合い', '動く前に見通しを立てたい', '試しながら考えたい'],
        AUT: ['自分で決めたい度合い', '最後は自分で判断したい', '相談して一緒に決めたい'],
      };
      var tmHi = function (k, v) { return TM[k][v >= 50 ? 1 : 2]; };
      // 差のある軸の読み：高い側・低い側それぞれの傾向
      var splitLine = function (x) { var h = hiW(x), l = loW(x); return E(h, nm(h) + 'は' + TM[x.key][1]) + '一方、' + E(l, nm(l) + 'は' + (x[l] >= 50 ? '比べると控えめで、' + TM[x.key][2].replace(/やすい$/, 'やすい側') : TM[x.key][2])) + '傾向です。'; };
      var nearLine = function (x) { return E('k', x.ja) + 'は' + pair(x) + 'で近く、二人とも' + tmHi(x.key, (x.a + x.b) / 2) + '傾向です。'; };

      // P1：結果（図＝総合と三つの輪）。「〜そう」で終えず、データと根拠で言い切る
      var p1 = pg('result').v;
      // 共通点：二人とも高い価値観を優先。なければ差の小さい項目を「同じくらいの重み」として出す（低い値を「重視」と書かない）
      var shared = vShared || vals.filter(function (x) { return x.gap <= NEAR_VALUE; }).sort(function (x, y) { return Math.min(y.a, y.b) - Math.min(x.a, x.b); })[0] || vNear;
      var sharedHi = Math.min(shared.a, shared.b) >= 50;
      p1.points = [
        { label: '共通点', ja: '価値観「' + shared.ja + '」', a: shared.a, b: shared.b,
          text: (sharedHi ? '二人とも' + E('k', VMEAN[shared.key]) + 'を重視します。' : '「' + VMEAN[shared.key] + '」に置く重みが、' + E('k', '二人とも同じくらい') + '（' + pair(shared) + '）です。') + 'その気持ちには共感しやすい一方、' + E('k', '何をしてもらうと嬉しいか') + 'には、それぞれの違いが表れることもあります。' },
        diffOK ? { label: '違い', ja: tF.ja, a: tF.a, b: tF.b, far: true, text: splitLine(tF) + '差は' + tF.gap + 'ポイントで、二人の傾向の中で最も大きく、' + E('k', FAR_B[tF.key] + 'で調整が必要になりやすい') + '組み合わせです。' }
          : { label: '違い', ja: '20項目', text: '20項目のどれにも' + NEAR + 'ポイント以上の差がありません。' },
      ];
      p1.points[0].text += BASIS.sim;
      p1.summary = null; p1.formula = null;

      // P2：価値観（10項目を近い順・遠い順に並べた図 → 解釈）
      var pv = pg('values');
      pv.q = '何を大切にしている？';
      var v2 = pv.v; v2.en = 'VALUES';
      var nearV = vals.filter(function (x) { return x.gap <= NEAR_VALUE; }).sort(function (x, y) { return x.gap - y.gap || (y.a + y.b) - (x.a + x.b); });
      var farV2 = vals.filter(function (x) { return x.gap > NEAR_VALUE; }).sort(function (x, y) { return y.gap - x.gap; });
      v2.head = '大切にしていることは、' + (nearV.length >= 7 ? '多くが重なる' : nearV.length >= 4 ? '半分ほど重なる' : '重なりが少ない');
      v2.score = sc.cats.values; v2.n = nearV.length;
      v2.groups = [{ label: '差が10点以内', rows: nearV }, { label: '差が10点を超える', rows: farV2 }].filter(function (g) { return g.rows.length; })
        .map(function (g) { return { label: g.label, n: g.rows.length, rows: g.rows.map(function (x) { return { key: x.key, ja: x.ja, mean: VSHORT[x.key], a: x.a, b: x.b, gap: x.gap, near: x.gap <= NEAR_VALUE }; }) }; });
      v2.read = '点の位置が、その価値観をどれだけ重視しているか（0〜100）。線が短い項目ほど、二人の判断基準が重なります。';
      var topBoth = vals.slice().sort(function (x, y) { return Math.min(y.a, y.b) - Math.min(x.a, x.b); })[0];
      v2.texts = [
        Math.min(topBoth.a, topBoth.b) < 50 ? '二人がそろって50を超える価値観はありません。' + (nearV.length ? '判断基準の重なりは、差10点以内の' + E('k', nearV.length + '項目') + '（図の上の段）にあります。' : '') : E('k', '二人とも最も重視しているのは「' + topBoth.ja + '」') + '（' + pair(topBoth) + '）。' + VMEAN[topBoth.key] + 'を大切にする価値で、' + (topBoth.key === 'BE' ? '仲間が困っているときに手を貸す、相手の喜ぶ顔を優先する、といった場面で二人の判断が揃いやすくなります。' : '迷う場面で二人の判断が揃いやすくなります。'),
        farV2.length ? '差が大きいのは' + farV2.slice(0, 2).map(function (x) { return E('k', '「' + x.ja + '」' + x.gap); }).join('と') + '。' +
          (farV2.length >= 2 && hiW(farV2[0]) === hiW(farV2[1]) ? 'どちらも' + E(hiW(farV2[0]), nm(hiW(farV2[0])) + 'が高く') + '、' : '') +
          (farV2.length >= 2 && VGRP[farV2[0].key] !== VGRP[farV2[1].key] ? farV2.slice(0, 2).map(function (x) { return x.ja + 'は「' + VGRP[x.key] + '」'; }).join('、') + 'の側の価値です。' : '「' + VGRP[farV2[0].key] + '」の側の価値です。') +
          E(hiW(farV2[0]), nm(hiW(farV2[0])) + 'は' + VMEAN[farV2[0].key] + 'に') + 'より大きな重みを置いています。'
          : '十の価値観は、どれも差が10点以内に収まっています。',
      ];
      v2.basis = null;
      if (farV2.length) {
        var vf = { id: 'valuesfar', part: 'main', q: '価値観のどこが違う？', v: { en: 'VALUE GAP', ja: '価値観の違い' } };
        vf.v.head = '違いが出るのは、' + farV2.slice(0, 3).map(function (x) { return x.ja; }).join('・');
        vf.v.rows = farV2.slice(0, 3).map(function (x) { return { key: x.key, ja: x.ja, mean: VMEAN[x.key], a: x.a, b: x.b, gap: x.gap }; });
        vf.v.read = '差が10点を超えた価値観。中央の線が50。';
        vf.v.texts = [String(v2.texts[1]).replace(/^差が大きいのは.*?。/, '')];
        var fx = farV2[0];
        vf.v.texts.push(E(hiW(fx), nm(hiW(fx)) + 'にとって「' + VMEAN[fx.key] + '」は、遊び方を選ぶ動機になりやすい') + '一方、' + E(loW(fx), nm(loW(fx)) + 'は' + (fx[loW(fx)] >= 50 ? 'それを大切にしつつも優先度は一段下' : 'それをあまり判断の理由にしない')) + 'という違いです。' +
          (VGRP[fx.key] === '変化への開放' ? '「変化への開放」の反対側は「保守（安全・同調・伝統）」で、' + (r('SE').gap <= NEAR_VALUE && r('CO').gap <= NEAR_VALUE ? '二人はこちら側の価値観が近いため、新しさの好みが違っても安心の基準は共有できます。' : 'ここにも差があると、遊び方の選び方が分かれやすくなります。')
            : VGRP[fx.key] === '自己高揚' ? '「自己高揚」の反対側は「自己超越（慈愛・普遍）」で、' + (r('BE').gap <= NEAR_VALUE ? '二人は慈愛が近いため、成果へのこだわりが違っても、相手を気づかう基準は共有できます。' : '人を思いやる基準にも差が出やすくなります。')
              : ''));
        vf.v.basis = 'シュワルツの価値観理論では、10の価値観が円環をなし、隣り合う価値観は両立しやすく、反対側どうしはぶつかりやすいとされます。';
        pages.push(vf);
        v2.texts = [v2.texts[0]];
      } else v2.basis = BASIS.values;

      // P3：気質（レーダー＋5本の数直線 → 解釈）
      var pb5 = pg('bigfive'); pb5.q = '気質はどれくらい似ている？';
      var v3 = pb5.v;
      v3.head = '気質の近さは ' + sc.cats.personality + '％';
      v3.rows = big.map(function (x) { return { key: x.key, ja: x.ja, mean: TM[x.key][0], a: x.a, b: x.b, gap: x.gap, near: x.gap < NEAR }; });
      v3.read = 'Big Five の5因子。外側ほどその傾向が強い。丸と菱形が重なる因子ほど、二人の気質が近い。';
      v3.texts = [nearLine(bigN),
        bigF.gap >= NEAR ? E('k', bigF.ja + 'は' + bigF.gap + 'ポイント差') + '（' + pair(bigF) + '）。' + bigF.ja + 'は' + TM[bigF.key][0] + 'を表す因子で、' + splitLine(bigF) : '五つの因子は、どれも' + NEAR + 'ポイント未満の差です。'];
      v3.basis = BASIS.big5;
      v3.note = '情緒反応性は変化への気づき方の傾向です。高い・低いで人柄の良し悪しは決まりません。';

      // P4：行動（5本の数直線 → 解釈）
      var pst = pg('style'); pst.q = 'どう動く人同士？';
      var v4 = pst.v;
      v4.head = '行動の近さは ' + sc.cats.style + '％';
      v4.rows = sty.map(function (x) { return { key: x.key, ja: x.ja, mean: TM[x.key][0], ends: [AXIS[x.key].lo, AXIS[x.key].hi], a: x.a, b: x.b, gap: x.gap, near: x.gap < NEAR }; });
      v4.read = '線が長い軸ほど、二人の進め方が違います。';
      v4.texts = [nearLine(styN), styF.gap >= NEAR ? E('k', styF.ja + 'は' + styF.gap + 'ポイント差') + '（' + pair(styF) + '）。' + splitLine(styF) : '五つの軸は、どれも近い値です。'];
      var aut4 = r('AUT');
      if (aut4.gap < NEAR && styF.key !== 'AUT' && styF.gap >= NEAR) v4.texts.push('一方で' + E('k', '自律距離は' + aut4.a + '・' + aut4.b + 'で近く') + '、最後にどこまで自分で決めたいかは揃っています。');
      v4.basis = null;

      // P5：相手（相手の特徴的な2軸を、あなたの値と並べた図 → 解釈）
      var pp = pg('partner'); pp.q = Bs + 'は、どんな人？';
      var v5 = pp.v;
      v5.ask = Bs + 'は、どんな人？';
      v5.bars = v5.lines.map(function (l) { var x = r(l.key); return { cat: l.cat, key: l.key, ja: l.ja, a: x.a, b: x.b, mean: TM[l.key] ? TM[l.key][0] : VMEAN[l.key] }; });
      v5.read = Bs + 'の特徴がよく表れている二つの値（0〜100）。' + As + 'の値と並べています。';
      v5.concl = v5.head;
      var L1 = v5.bars[0], L2 = v5.bars[1];
      v5.texts = [E('b', Bs + 'の' + L1.ja + 'は' + L1.b) + '（' + As + 'は' + L1.a + '）。' + (TM[L1.key] ? L1.ja + 'は' + TM[L1.key][0] + 'を表し、' + E('b', Bs + 'は' + tmHi(L1.key, L1.b)) + '傾向です。' : ''),
        L2.key === 'PO' && L2.b <= 45 ? '一方で価値観の' + E('k', '「権力」は' + L2.b) + 'と控えめ。' + E('b', '案を出す傾向は強めで、影響力を持つことの優先度は控えめ') + 'という組み合わせです。主導性（行動）と権力（価値観）は別の尺度なので、一方が高くても、もう一方も高いとは限りません。'
          : '価値観では' + E('b', '「' + L2.ja + '」が' + L2.b) + 'で、' + Bs + 'の中で最も重視されています。' + VMEAN[L2.key] + 'を大切にする価値です。'];
      if (v5.common && v5.common.key) v5.texts.push(As + 'との共通点は' + E('k', v5.common.ja + '（' + v5.common.a + '・' + v5.common.b + '）') + '。' + COMMONN[v5.common.key] + 'は二人とも同じです。');
      v5.common = null;

      // P6：二人で過ごすと（2軸の図 → 解釈）
      var pf = pg('feel'), v6 = pf.v;
      if (v6.rows) {
        v6.read = '二つの軸の値。線が長いほど、その場面で好みが分かれます。';
        var big6 = v6.rows.slice().sort(function (x, y) { return y.gap - x.gap; })[0];
        v6.texts = [v6.rows.map(function (x) { return E('k', x.ja + ' ' + x.a + '・' + x.b); }).join('、') + '。' + (v6.rows.every(function (x) { return hiW(x) === hiW(big6); }) ? 'どちらも' + E(hiW(big6), nm(hiW(big6)) + 'が高い') + '値です。' : ''),
          String(v6.body).replace(new RegExp(Bs + 'は'), E('b', Bs + 'は')).replace(new RegExp(As + 'は'), E('a', As + 'は'))];
        if (v6.buyer) v6.texts.push(E('a', As + 'から見ると、') + v6.buyer);
        v6.body = null; v6.buyer = null; v6.sub = null;
      }

      // P7・P8：キャラクター（名前はキャラの元素色）
      var cnames = mc.ok ? mc.rows.map(function (x) { return x.name; }).filter(Boolean).sort(function (x, y) { return y.length - x.length; }) : [];
      var cre = cnames.length ? new RegExp('(' + cnames.map(function (n) { return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')', 'g') : null;
      var cmark = function (t) { return cre ? String(t).replace(cre, function (m) { return E('c', m); }) : t; };
      var pm = pg('mirror').v;
      if (pm.body) pm.body = cmark(pm.body);
      if (pm.common || pm.tops) {
        pm.read = '順位は、各自の診断結果とキャラクターの傾向の近さで決めています。二人の相性ではありません。キャラクターの数値は載せていません。';
      }
      var pma = pg('mirrorall').v;
      if (pma.body) pma.body = pma.body.map(cmark);

      // ---- 第49回：キャラは「どんな傾向の人か」まで言う。順位の違いは二人のどの差を映すか。旅人像は「つまり何か」まで ----
      var CAT3 = { O: '気質', C: '気質', E: '気質', A: '気質', AGY: '行動', REL: '行動', ROL: '行動', REF: '行動', AUT: '行動' };
      ['SD', 'ST', 'HE', 'AC', 'PO', 'SE', 'CO', 'TR', 'BE', 'UN'].forEach(function (k) { CAT3[k] = '価値観'; });
      var charVec = function (n) {
        if (!CHAR_T || !CHAR_T.rows || !CHAR_T.rows[n]) return null;
        var row = CHAR_T.rows[n], o = { el: row[0] };
        CHAR_T.axes.forEach(function (k, i) { o[k] = row[i + 1]; });
        return o;
      };
      var tPhrase = function (k, hi) { return CAT3[k] === '価値観' ? (hi ? VMEAN[k] + 'を重視する' : VMEAN[k] + 'の優先度は控えめ') : TM[k][hi ? 1 : 2]; };
      var axJa = function (k) { var x = r(k); return x ? x.ja : k; };
      var crow = function (k, cv, extra) { var x = r(k); var o = { key: k, cat: CAT3[k], ja: x.ja, a: x.a, b: x.b, c: cv[k] }; for (var q in extra || {}) o[q] = extra[q]; return o; };
      // 共通候補：分野ごとに「キャラの特徴が強く、二人ともキャラと同じ側にある」軸を一つずつ
      var pmv = pg('mirror').v, cm9 = mc.ok ? mc.common : null, cv9 = cm9 ? charVec(cm9.name) : null;
      if (cv9) {
        var pick = ['気質', '行動', '価値観'].map(function (cat) {
          var ks = Object.keys(CAT3).filter(function (k) { return CAT3[k] === cat && r(k); });
          var side = function (v) { return v >= 50 ? 1 : -1; };
          var sharedK = ks.filter(function (k) { var x = r(k); return Math.abs(cv9[k] - 50) >= 10 && side(x.a) === side(cv9[k]) && side(x.b) === side(cv9[k]); })
            .sort(function (p, q) { return Math.abs(cv9[q] - 50) - Math.abs(cv9[p] - 50) || (r(p).gap - r(q).gap); })[0];
          return sharedK ? crow(sharedK, cv9, { phrase: tPhrase(sharedK, cv9[sharedK] >= 50) }) : null;
        }).filter(Boolean);
        pmv.char = { name: cm9.name, el: cv9.el, rows: pick };
        if (pick.length) {
          pmv.meaning = [
            E('c', cm9.name) + 'は、図の' + pick.map(function (x) { return x.cat; }).join('・') + 'の' + pick.length + '点で傾向がはっきりしたキャラクターです（✦）。' +
            '二人の値（●◆）もすべて' + E('c', cm9.name) + 'と同じ側にあり、ここが' + E('k', '二人とも' + cm9.name + 'に近く出る理由') + 'です。',
          ];
          pmv.sum = '二人には、' + E('c', cm9.name) + 'の人物像と重なる特徴があります。特に、' + E('k', pick.slice(0, 2).map(function (x) { return x.phrase; }).join('ことや、') + 'こと') + 'に共通点が見られます。キャラクターとの近さから、実際の遊び方まで同じとは言えません。';
        }
      }
      // 共通候補がいない（または説明できる軸がない）：各自の一位が「どんな傾向のキャラか」と、本人と重なる一点
      if (mc.ok && !(pmv.meaning && pmv.meaning.length)) {
        var own = function (w) {
          var n = w === 'a' ? mc.topA : mc.topB, cv = charVec(n); if (!cv) return null;
          var side = function (v) { return v >= 50 ? 1 : -1; };
          var k = Object.keys(CAT3).filter(function (q) { return r(q) && Math.abs(cv[q] - 50) >= 10 && side(r(q)[w]) === side(cv[q]); })
            .sort(function (p2, q2) { return Math.abs(cv[q2] - 50) - Math.abs(cv[p2] - 50); })[0];
          return k ? { w: w, name: n, el: cv.el, key: k, cat: CAT3[k], ja: axJa(k), v: r(k)[w], c: cv[k], phrase: tPhrase(k, cv[k] >= 50) } : null;
        };
        var ow = [own('a'), own('b')].filter(Boolean);
        if (ow.length) {
          pmv.meaning = ow.map(function (o) { return E(o.w, nm(o.w)) + 'の一位・' + E('c', o.name) + 'は、' + E('k', '〈' + o.cat + '〉「' + o.phrase + '」') + 'キャラクター。' + nm(o.w) + 'も同じ側にいます（' + o.ja + ' ' + nm(o.w).replace(/さん$/, '') + ' ' + o.v + '・' + o.name + ' ' + o.c + '）。'; });
          pmv.sum = mc.common ? null : '二人が自分に重ねるキャラクターは別々です。共通の顔ぶれがない分、' + E('k', '二人の個性の違いがはっきり表れる') + '組み合わせです。';
          pmv.own = ow;
        }
      }
      // body は上（879行付近）で印付け済み
      // 一位の入れ替わり：二人の一位キャラを分ける軸のうち、二人の差と同じ向きのもの
      var pmav = pg('mirrorall').v;
      if (mc.ok && mc.topA !== mc.topB) {
        var ca9 = charVec(mc.topA), cb9 = charVec(mc.topB);
        if (ca9 && cb9) {
          // 各自が自分の一位に近く、相手の一位から遠くなる軸（近さの差が最も大きい軸）
          var gain = function (w, k) { var v = r(k)[w], mine = w === 'a' ? ca9 : cb9, other = w === 'a' ? cb9 : ca9; return Math.abs(v - other[k]) - Math.abs(v - mine[k]); };
          var best9 = function (w) { return Object.keys(CAT3).filter(function (k) { return r(k) && gain(w, k) >= 8; }).sort(function (p, q) { return gain(w, q) - gain(w, p); })[0] || null; };
          var kA9 = best9('a'), kB9 = best9('b');
          var rw = function (k) { var x = r(k); return { key: k, cat: CAT3[k], ja: x.ja, a: x.a, b: x.b, ca: ca9[k], cb: cb9[k] }; };
          pmav.split = { ca: { name: mc.topA, el: ca9.el }, cb: { name: mc.topB, el: cb9.el }, rows: [kA9, kB9].filter(function (k, i, l) { return k && l.indexOf(k) === i; }).map(rw) };
          var why = function (w, k) { var x = r(k), me = w === 'a' ? mc.topA : mc.topB, ot = w === 'a' ? mc.topB : mc.topA, cm = w === 'a' ? ca9 : cb9, co = w === 'a' ? cb9 : ca9;
            return E(w, nm(w)) + 'の一位が' + E('c', me) + 'になるのは、' + E('k', '〈' + CAT3[k] + '〉' + x.ja) + 'で、' + me + 'のほうが近いからです。'; };
          var same9 = kA9 && kA9 === kB9;
          pmav.splitText = kA9 || kB9 ? [same9 ? '二人の一位を分ける決め手は' + E('k', '〈' + CAT3[kA9] + '〉' + r(kA9).ja) + '。' + E('a', nm('a')) + '（' + r(kA9).a + '）は' + E('c', mc.topA) + '（' + ca9[kA9] + '）に、' + E('b', nm('b')) + '（' + r(kA9).b + '）は' + E('c', mc.topB) + '（' + cb9[kA9] + '）に近い値です。'
              : (kA9 ? why('a', kA9) : '') + (kB9 ? why('b', kB9) : ''),
            '順位の違いは、' + (kA9 && kB9 && kA9 !== kB9 ? E('a', As + 'の「' + tPhrase(kA9, r(kA9).a >= 50) + '」') + '傾向と、' + E('b', Bs + 'の「' + tPhrase(kB9, r(kB9).b >= 50) + '」') + '傾向から生まれています。'
              : (function (k) { return '二人の' + E('k', axJa(k)) + 'の差から生まれています。'; })(kA9 || kB9))]
            : [As + 'の一位・' + E('c', mc.topA) + 'と' + Bs + 'の一位・' + E('c', mc.topB) + 'の違いは、一つの軸には表れていません。いくつもの軸の小さな差の積み重ねです。'];
        }
      }
      // 旅人像：属性の役割 → データで裏づけ → つまり二人は
      var ROLE = { '炎': ['物事を動かし始め', '物事を動かし始める'], '水': ['周りの立場をくみ取り', '周りの立場をくみ取る'], '氷': ['大切な基準を守り', '大切な基準を守る'], '雷': ['停滞を打ち破り', '停滞を打ち破る'],
        '風': ['新しい見方を持ち込み', '新しい見方を持ち込む'], '岩': ['土台を固め', '土台を固める'], '草': ['経験を知恵に育て', '経験を知恵に育てる'] };
      var WROLE = { '片手剣': '均衡を取る役', '両手剣': '決断して前へ進める役', '長柄武器': '全体を見て支える役', '弓': '離れて一点を見定める役', '法器': '見え方を変える役' };
      // ---- 第50回：二人の噛み合い方（強み・ズレやすいところと戻り方・役割分担）。どれも二人の値から ----
      // 軸ごとの言葉：both=二人とも高い[題, 文]／低い[題, 文]、role=高い側／低い側の役、gap=ズレの場面・説明・戻り方、nm=ペア名の語
      var MX = {
        E: { hi: ['一緒に盛り上がれる', 'どちらも人と過ごす時間で元気になるので、マルチや通話の誘いが自然に続きます。'], lo: ['静かな時間を共有できる', 'どちらも少人数の静かな時間を好むので、無理に話さなくても気まずくなりにくい関係です。'],
          role: ['場を盛り上げ、誘いを出す', '落ち着いた時間をつくる'], scene: '遊ぶ人数や通話の長さ', gap: '{H}は人と過ごす時間で元気になり、{L}は一人の時間で回復します。通話の長さや遊ぶ人数で、{L}だけが疲れやすくなります。', tip: '遊ぶ前に「今日は何時まで」「通話あり・なし」を一言で決める。', nm: ['にぎわい', '静けさ'] },
        O: { hi: ['新しい遊び方を一緒に開拓できる', 'どちらも新しいことへの関心が高いので、新イベントや未踏の地域を一緒に楽しめます。'], lo: ['定番の遊びで息が合う', 'どちらも慣れた遊び方を好むので、いつもの周回や定番の楽しみ方で息が合います。'],
          role: ['新しい遊び方を持ち込む', 'いつもの楽しみを守る'], scene: '何をして遊ぶか', gap: '{H}は新しい遊び方に惹かれ、{L}は慣れた遊び方に安心します。何をするかを決めるときに温度差が出ます。', tip: '「新しいこと一つ＋いつものこと一つ」を交互に入れる。', nm: ['開拓', '定番'] },
        C: { hi: ['約束と段取りがそろう', 'どちらも予定や段取りを大切にするので、待ち合わせや計画が崩れにくい関係です。'], lo: ['気楽に遊べる', 'どちらもその場の流れを楽しむので、細かい予定がなくても気楽に遊べます。'],
          role: ['予定を立て、段取りを整える', 'その場の流れに合わせる'], scene: '予定の決め方', gap: '{H}は予定や段取りを先に決めておきたく、{L}はその場の状況に合わせて決めたい傾向です。予定の決め方で、二人の感覚に差が出やすくなります。', tip: '開始時間と目的だけ決め、細かい順番は当日に決める。', nm: ['段取り', '気まま'] },
        A: { hi: ['意見が割れても折り合える', 'どちらも意見の違いを折り合いで解決しようとする傾向が強く、譲り合いながら決める場面が多くなりやすい組み合わせです。'], lo: ['本音を率直に言い合える', 'どちらも自分の考えをはっきり伝えるので、遠慮せずに意見を言い合えます。'],
          role: ['間に入って折り合いをつける', '率直に意見を出す'], scene: '本音の出し方', gap: '{H}は相手に合わせて折り合いを探し、{L}は自分の考えをはっきり伝えます。{H}が本音を飲み込みやすくなります。', tip: '{H}の「どっちでもいい」には、「どちらかといえば？」と一度聞き返す。', nm: ['調和', '率直'] },
        AGY: { hi: ['どちらも案を出せる', 'どちらも自分から方針を出すので、行き先や作戦がすぐ決まります。'], lo: ['相手のペースを尊重できる', 'どちらも流れに合わせるのが得意なので、ぶつかりにくい関係です。'],
          role: ['行き先や作戦を提案する', '提案に乗り、流れを整える'], scene: '行き先や作戦の決め方', gap: '{H}が行き先や作戦を決め、{L}がそれに合わせる形になりやすい組み合わせです。{L}の希望が出る前に話が進みやすくなります。', tip: '決める前に、{L}に「行きたい所ある？」と一言聞く。', nm: ['先導', '伴走'] },
        REL: { hi: ['自然に足並みがそろう', 'どちらも相手の様子を見ながら合わせるので、遊ぶペースが自然にそろいます。'], lo: ['それぞれのペースを守れる', 'どちらも自分のペースを大切にするので、無理に合わせ合わずに済みます。'],
          role: ['相手のペースに合わせる', '自分のペースで進める'], scene: 'ペースの合わせ方', gap: '{H}は相手の様子に合わせ、{L}は自分のペースで進みます。{H}だけが合わせ続ける形になりやすくなります。', tip: '「今日はどっちのペースで？」を最初に決める。', nm: ['寄り添い', 'マイペース'] },
        ROL: { hi: ['役割分担が安定する', 'どちらも任された役割を続けるので、パーティの役割が固まりやすい関係です。'], lo: ['役割を柔軟に入れ替えられる', 'どちらも役割にとらわれないので、その日の状況で役割を入れ替えられます。'],
          role: ['決まった役割を続ける', '状況に応じて役割を変える'], scene: '役割の固定か入れ替えか', gap: '{H}は決めた役割を続けたく、{L}はその場で役割を変えたい傾向です。役割を固定するか入れ替えるかで食い違います。', tip: '固定する役割と、その日に決める役割を分けておく。', nm: ['持続', '臨機応変'] },
        REF: { hi: ['準備がそろう', 'どちらも考えをまとめてから動くので、準備不足で慌てることが少ない関係です。'], lo: ['すぐに動き出せる', 'どちらも動きながら考えるので、思い立ったらすぐ遊び始められます。'],
          role: ['下調べと準備をする', '試しながら道を見つける'], scene: '出発前の準備の量', gap: '{H}は動く前に見通しを立てたく、{L}は試しながら考えたい傾向です。準備にかける時間の感覚に、差が出やすい組み合わせです。', tip: '目的だけ先に決め、寄り道は当日に選ぶ。', nm: ['見通し', '即興'] },
        AUT: { hi: ['互いに干渉しすぎない', 'どちらも最後は自分で決めたいので、相手の選択に口を出しすぎない関係です。'], lo: ['相談しながら決められる', 'どちらも一緒に決めることを好むので、相談しながら進められます。'],
          role: ['最後は自分で判断する', '相談して一緒に決める'], scene: '相談の多さ', gap: '{H}は最後は自分で決めたく、{L}は一緒に決めたい傾向です。相談の多さで、二人の感覚に差が出やすくなります。', tip: '「相談して決めること」と「各自で決めること」を分けておく。', nm: ['自立', '相談'] },
        SD: { hi: ['互いの自由を尊重できる', 'どちらも自分で考えて選ぶ自由を大切にするので、相手のやり方にも口を出しすぎません。'], lo: ['相手の提案を受け入れやすい', 'どちらも自分のやり方へのこだわりが強くないので、相手の提案に乗りやすい関係です。'],
          role: ['自分のやり方を貫く', '相手のやり方に乗る'], scene: '自分で決めたい場面', gap: '{H}は自分で選ぶ自由を重視し、{L}はそこにあまりこだわりません。{H}にとって「自分で決めたい」場面が多くなります。', tip: '{H}が選ぶ場面を一つ残しておく。', nm: ['自由', '協調'] },
        ST: { hi: ['新鮮な遊びで盛り上がれる', 'どちらも新しさや変化のある体験を重視するので、新しい遊びに一緒に飛び込めます。'], lo: ['落ち着いた遊びを楽しめる', 'どちらも刺激より落ち着きを好むので、穏やかに遊べます。'],
          role: ['新しい体験を持ち込む', '落ち着いた楽しみを守る'], scene: '遊びの新鮮さ', gap: '{H}は新しさや変化のある体験を求め、{L}はそれをあまり判断の理由にしません。遊びの選び方で温度差が出ます。', tip: '新しい遊びは{H}が提案し、続けるかは二人で決める。', nm: ['冒険', '安らぎ'] },
        HE: { hi: ['楽しむこと自体を共有できる', 'どちらも楽しさを大切にするので、遊びの目的がそろいます。'], lo: ['目的のある遊びでそろう', 'どちらも楽しさだけでは動かないので、目的のある遊び方で息が合います。'],
          role: ['遊びを楽しいものにする', '遊びに目的を持たせる'], scene: '遊ぶ目的', gap: '{H}は楽しさを重視し、{L}は楽しさ以外の理由で遊ぶことが多い傾向です。「何のために遊ぶか」が食い違います。', tip: '遊ぶ前に「今日は楽しむ日／進める日」を決める。', nm: ['楽しさ', '目的'] },
        AC: { hi: ['目標に向かって一緒に進める', 'どちらも目標を達成する手応えを重視するので、攻略や育成で励まし合えます。'], lo: ['結果を気にせず遊べる', 'どちらも成果にこだわりすぎないので、勝ち負けを気にせず遊べます。'],
          role: ['目標を立てて引っ張る', '結果にこだわらず場を和ませる'], scene: '攻略の熱量', gap: '{H}は目標を達成する手応えを重視し、{L}はそこにあまりこだわりません。攻略の熱量に差が出ます。', tip: '{H}の目標は先に共有し、付き合う範囲を決めておく。', nm: ['挑戦', 'ゆとり'] },
        PO: { hi: ['互いに責任を引き受けられる', 'どちらも任されることや影響力を大切にするので、責任のある役を引き受け合えます。'], lo: ['上下を作らない関係', 'どちらも人の上に立つことを求めないので、対等な関係を保ちやすい組み合わせです。'],
          role: ['決定を引き受ける', '対等な立場を保つ'], scene: '決定権の持ち方', gap: '{H}は任されることや影響力を大切にし、{L}はそれを求めません。誰が決めるかで食い違うことがあります。', tip: '{H}に決めてもらう場面を、先に決めておく。', nm: ['統率', '対等'] },
        SE: { hi: ['安心できる遊び方がそろう', 'どちらも安心・安定を重視するので、無理のない遊び方で一致します。'], lo: ['思い切った挑戦ができる', 'どちらもリスクを恐れすぎないので、思い切った挑戦を楽しめます。'],
          role: ['安全を確かめる', '思い切って挑戦する'], scene: '挑戦の度合い', gap: '{H}は安心・安定を重視し、{L}はそこにあまりこだわりません。挑戦の度合いで、二人の感覚に差が出やすくなります。', tip: '挑戦する前に、やめるタイミングを一つ決めておく。', nm: ['安心', '挑戦'] },
        CO: { hi: ['マナーの感覚がそろう', 'どちらもルールや周りへの配慮を大切にするので、マナーの感覚がそろいます。'], lo: ['形式にとらわれない', 'どちらも形式にとらわれないので、遊び方を自由に決められます。'],
          role: ['ルールと配慮を守る', '形式にとらわれず柔軟に動く'], scene: 'マナーの感覚', gap: '{H}はルールや周りへの配慮を重視し、{L}はそこにあまりこだわりません。{H}が気を遣いやすくなります。', tip: '二人の間のルール（時間・連絡）を一つだけ決めておく。', nm: ['配慮', '自在'] },
        TR: { hi: ['定番を大切にできる', 'どちらも慣習や定番を大切にするので、いつもの遊び方が安定して続きます。'], lo: ['型にとらわれない', 'どちらも慣習にこだわらないので、新しい遊び方を気軽に試せます。'],
          role: ['定番を守る', '型を崩して新しくする'], scene: 'いつもの遊び方を変えるとき', gap: '{H}は慣習や定番を大切にし、{L}はそこにこだわりません。いつもの遊び方を変えるときに差が出ます。', tip: '定番の遊びは残し、変えるのは一つずつにする。', nm: ['伝統', '刷新'] },
        BE: { hi: ['身近な人を大切にし合える', 'どちらも身近な人の幸せを重視するので、相手が困っているときに自然に手を貸せます。'], lo: ['互いに自立していられる', 'どちらも身近な人への気配りを判断の中心に置かないので、互いに自立した関係を保てます。'],
          role: ['仲間を気遣う', '自分の役割に集中する'], scene: '気遣いの量', gap: '{H}は身近な人の幸せを重視し、{L}はそこを判断の中心に置きません。気遣いの量の差で、{H}が寂しさを感じやすくなります。', tip: '{L}から、感謝を言葉にして伝える。', nm: ['思いやり', '自立'] },
        UN: { hi: ['公平さの感覚がそろう', 'どちらも公平さや広い視野を重視するので、物事の判断基準がそろいます。'], lo: ['目の前の遊びに集中できる', 'どちらも身近なことを優先するので、目の前の遊びに集中できます。'],
          role: ['公平さを保つ', '目の前のことに集中する'], scene: '判断の基準', gap: '{H}は公平さや広い視野を重視し、{L}はそこにあまりこだわりません。物事の判断基準で差が出ます。', tip: '意見が分かれたら、{H}の「公平かどうか」を一度聞く。', nm: ['公平', '身近'] },
      };
      var mxKeys = Object.keys(MX).filter(function (k) { return r(k) && typeof r(k).a === 'number' && typeof r(k).b === 'number'; });
      var who2 = function (k) { var x = r(k); return x.a >= x.b ? { H: 'a', L: 'b' } : { H: 'b', L: 'a' }; };
      var sn = function (n) { n = String(n || ''); return n.length > 6 ? n.slice(0, 5) + '…' : n; };   // 根拠の注は短い名前で
      var nf = function (k) { var x = r(k); return axJa(k) + '（' + sn(A) + ' ' + x.a + '・' + sn(B) + ' ' + x.b + '）'; };
      var RL = function (w, t) { return E(w === 'a' ? 'p' : 'q', '「' + t + '」'); };   // 第51回：役の言葉は、その人の色の帯で強調
      var fill = function (t, w) { return t.replace(/\{H\}/g, E(w.H, nm(w.H))).replace(/\{L\}/g, E(w.L, nm(w.L))); };
      // 強み：二人とも同じ側で、差が12以内、平均が50から10以上離れている軸（はっきり共有している傾向）
      var shared50 = mxKeys.map(function (k) { var x = r(k), m = (x.a + x.b) / 2; return { k: k, x: x, m: m, ok: Math.abs(x.a - x.b) <= 12 && Math.abs(m - 50) >= 10 && (x.a - 50) * (x.b - 50) > 0 }; })
        .filter(function (o) { return o.ok; }).sort(function (p, q) { return Math.abs(q.m - 50) - Math.abs(p.m - 50); });
      var catOf = function (k) { return CAT3[k] || '価値観'; };
      var pickVar = function (list, n) { var out = [], seen = {}; list.forEach(function (o) { if (out.length < n && !seen[catOf(o.k)]) { out.push(o); seen[catOf(o.k)] = 1; } }); list.forEach(function (o) { if (out.length < n && out.indexOf(o) < 0) out.push(o); }); return out; };
      var strong = pickVar(shared50, 3).map(function (o) { var t = MX[o.k][o.m >= 50 ? 'hi' : 'lo']; return { key: o.k, t: t[0], d: t[1], note: nf(o.k) + 'が、二人とも' + (o.m >= 50 ? '高め' : '低め') }; });
      // ズレやすいところ：差の大きい軸（15以上）。上位3つ
      var gaps = mxKeys.map(function (k) { return { k: k, g: Math.abs(r(k).a - r(k).b) }; }).sort(function (p, q) { return q.g - p.g; });
      var fr = gaps.filter(function (o) { return o.g >= 15; }).slice(0, 3);
      if (!fr.length && gaps[0] && gaps[0].g >= 10) fr = [gaps[0]];
      var frictions = fr.map(function (o) { var w = who2(o.k); return { key: o.k, t: MX[o.k].scene, d: fill(MX[o.k].gap, w), tip: fill(MX[o.k].tip, w), note: nf(o.k) + '・差 ' + o.g }; });
      // 補い合い：強みが少ないときは、最大の差を「役割を分けられる」強みとしても示す
      if (strong.length < 2 && fr[0]) { var w0 = who2(fr[0].k); strong.push({ key: fr[0].k, t: '役割を分けられる', d: E(w0.H, nm(w0.H)) + 'は' + RL(w0.H, MX[fr[0].k].role[0]) + '役、' + E(w0.L, nm(w0.L)) + 'は' + RL(w0.L, MX[fr[0].k].role[1]) + '役。一人では手が回らないことを分担できます。', note: nf(fr[0].k) }); }
      // 役割分担：自分が相手より10以上高い軸／低い軸から、その人の役（差の大きい順に3つ）
      var roles = { a: [], b: [] };
      gaps.filter(function (o) { return o.g >= 10; }).forEach(function (o) { var w = who2(o.k); if (roles[w.H].length < 3) roles[w.H].push({ key: o.k, t: MX[o.k].role[0] }); if (roles[w.L].length < 3) roles[w.L].push({ key: o.k, t: MX[o.k].role[1] }); });
      // ペア名：差が最も大きい軸の、二人それぞれの側の語（あなたの語が先）
      var top = gaps[0] && gaps[0].g >= 10 ? gaps[0].k : null;
      var tw = top ? who2(top) : null;
      var word = function (w) { return MX[top].nm[tw.H === w ? 0 : 1]; };
      var pairName = top ? word('a') + 'と' + word('b') + 'のペア' : (strong[0] ? strong[0].t.replace(/[るい]$/, '') + '二人' : '');
      if (!top && strong[0]) pairName = '「' + strong[0].t + '」ペア';
      // 噛み合い方：共有している土台 → 差が生む役割（最大2つ）→ 共通の価値観
      var mesh = [];
      if (strong[0] && strong[0].t !== '役割を分けられる') mesh.push({ k: 'base', t: '土台', d: E('k', '「' + strong[0].t + '」') + 'ことが、二人の土台です（' + nf(strong[0].key) + '）。' });
      fr.slice(0, 2).forEach(function (o, i) { var w = who2(o.k); mesh.push({ k: 'role', t: i ? 'もう一つの分担' : '分担', d: E(w.H, nm(w.H)) + 'は' + RL(w.H, MX[o.k].role[0]) + '役、' + E(w.L, nm(w.L)) + 'は' + RL(w.L, MX[o.k].role[1]) + '役。一人では偏りやすい' + MX[o.k].scene + 'を、二人で分け合えます。' }); });
      if (vShared) mesh.push({ k: 'dir', t: '向かう先', d: '二人とも' + E('k', '「' + VNOUN[vShared.key] + '」') + 'を大切にしているので、やり方が違っても目指す方向はそろいます。' });
      var lead50 = top ? E(tw.H, nm(tw.H)) + 'は' + RL(tw.H, MX[top].role[0]) + '役、' + E(tw.L, nm(tw.L)) + 'は' + RL(tw.L, MX[top].role[1]) + '役。' + (strong[0] && strong[0].t !== '役割を分けられる' ? '「' + strong[0].t + '」土台の上で、違いが役割として生きる組み合わせです。' : '違いが、そのまま役割分担になる組み合わせです。')
        : '二人の値はどの軸でも近く、' + (strong[0] ? '「' + strong[0].t + '」' : '') + '関係です。';
      pages.push({ id: 'mesh', part: 'main', q: '二人はどう噛み合う？', v: { en: 'CHEMISTRY', ja: '二人の噛み合い方', head: '二人の噛み合い方', pairName: pairName, lead: lead50, mesh: mesh, strong: strong, frictions: frictions, roles: roles,
        read: '強みは「二人とも同じ側に、はっきり出ている傾向」、ズレやすいところは「二人の差が15以上ある傾向」から選んでいます。性格の良し悪しではありません。' } });

      var p6v9 = pg('attrs').v;
      if (at.element && bt.element && ROLE[at.element] && ROLE[bt.element]) {
        // 第54回：旅人像は気質（Big Five）で描く。行動の差（主導性・熟考）は関係マップで扱うので重ねない。
        //   各自が相手より高く出ている因子のうち、差の大きいもの。相手より高い因子がなければ、自分の値が最も高い因子。
        var axes9 = ['E', 'O', 'C', 'A'].filter(function (k) { return r(k); });
        var lead9 = function (w) { return function (k) { return w === 'a' ? r(k).a - r(k).b : r(k).b - r(k).a; }; };
        var mine = function (w) { var d = lead9(w), l = axes9.filter(function (k) { return d(k) > 0; }).sort(function (p, q) { return d(q) - d(p); }); return l[0] || axes9.slice().sort(function (p, q) { return r(q)[w] - r(p)[w]; })[0]; };
        var ka = mine('a'), kb = mine('b');
        var bigMax = ['E', 'O', 'C', 'A', 'N'].filter(function (k) { return r(k); }).sort(function (p, q) { return r(q).gap - r(p).gap; })[0];
        var who = function (w, el, wp) { return E(w, nm(w)) + 'は、' + (wp && WROLE[wp] ? ROLE[el][0] + '、' + WROLE[wp] : ROLE[el][1] + '旅人') + '。'; };
        var isVk = function (k) { return CAT3[k] === '価値観'; };
        p6v9.portrait = {
          rows: [ka, kb].filter(function (k, i, l) { return l.indexOf(k) === i; }).map(function (k) { return { key: k, cat: CAT3[k], ja: axJa(k), ends: isVk(k) ? VENDS : ENDS[k], a: r(k).a, b: r(k).b }; }),
          lines: [who('a', at.element, at.weapon), who('b', bt.element, bt.weapon)],
          data: '図は、Big Five の中で' + E('k', 'それぞれが相手より高く出ている因子') + 'です。' + E('a', As + 'の' + axJa(ka) + 'は' + r(ka).a) + '（' + Bs.replace(/さん$/, '') + ' ' + r(ka).b + '）、' + E('b', Bs + 'の' + axJa(kb) + 'は' + r(kb).b) + '（' + A + ' ' + r(kb).a + '）。' + As + 'は' + tPhrase(ka, r(ka).a >= 50) + '、' + Bs + 'は' + tPhrase(kb, r(kb).b >= 50) + '傾向です。' + (bigMax ? '5因子で差がいちばん大きいのは' + E('k', axJa(bigMax) + '（差 ' + r(bigMax).gap + '）') + 'です。' : ''),
          sum: at.element === bt.element ? '二人とも' + E('k', ROLE[at.element][1]) + '旅人です。' + (at.weapon !== bt.weapon && WROLE[at.weapon] && WROLE[bt.weapon] ? E('a', As + 'は' + WROLE[at.weapon]) + '、' + E('b', Bs + 'は' + WROLE[bt.weapon]) + 'として、同じ方向に違う形で力を出す組み合わせです。' : '属性が同じ分、二人の違いは' + E('k', axJa(ka) + 'と' + axJa(kb)) + 'の値に表れます。')
            : '二人は、' + E('a', As + 'が' + ROLE[at.element][0]) + '、' + E('b', Bs + 'が' + ROLE[bt.element][1]) + '組み合わせ。' + (vShared ? '役割が違う分、' + E('k', '互いにない視点を補い合える') + '組み合わせです。' : '役割が違う分、互いにない視点を補い合えます。'),
        };
        delete p6v9.close;
        // 第49回：旅人像は独立した面に（属性の表の後。図→裏づけ→結論）
        var hd9 = at.element === bt.element ? '同じ' + at.element + 'でも、違う形で力を出す二人' : '二人の旅人像';
        p6v9.head = at.element && bt.element ? (at.element === bt.element ? '同じ' + at.element + '。属性で見る二人' : at.element + 'と' + bt.element + '。属性で見る二人') : p6v9.head;
        pages.push({ id: 'travelers', part: 'main', q: '二人はどんな旅人？', v: { en: 'TRAVELERS', ja: '二人の旅人像', head: hd9, a: { element: at.element, type: p6v9.a && p6v9.a.type }, b: { element: bt.element, type: p6v9.b && p6v9.b.type }, portrait: p6v9.portrait } });
        delete p6v9.portrait;
        p6v9.lines = pages[pages.length - 1].v.portrait.lines;
      }

      // P11：総括（要点の数値 → 一文）
      var pa8 = pg('action').v;
      pa8.chips = [{ label: '共通の価値観', ja: topBoth.ja, a: topBoth.a, b: topBoth.b }].concat(diffOK ? [{ label: '最も大きい差', ja: tF.ja, a: tF.a, b: tF.b, far: true }] : [])
        .concat(ov && ov.from ? [{ label: '重なる時間', ja: ov.from + '–' + ov.to, mins: ov.minutes }] : []);

      // ---- 第51回：二人の関係マップ（主導性 × 熟考の2軸に二人を置く）----
      var mx1 = r('AGY'), my1 = r('REF');
      if (mx1 && my1 && typeof mx1.a === 'number' && typeof my1.a === 'number') {
        // 第54回：41〜59 は中間（どちらにも寄せない）。主導性が中間の人は「合わせながら動く」側の言葉にする
        var QN = function (x, y) { if (x >= 60) return y >= 50 ? '段取りして先導' : '思い立って誘う'; if (x <= 40) return y >= 50 ? '準備して支える' : '流れに身をまかせる'; return y >= 60 ? '考えてから合わせる' : y <= 40 ? 'その場で一緒に動く' : '状況に合わせて動く'; };
        var qa = QN(mx1.a, my1.a), qb = QN(mx1.b, my1.b);
        var dist = Math.round(Math.sqrt(Math.pow(mx1.a - mx1.b, 2) + Math.pow(my1.a - my1.b, 2)));
        var gapLv = dist < 20 ? 0 : dist < 40 ? 1 : 2;
        var hiX = mx1.a >= mx1.b ? 'a' : 'b', loX = hiX === 'a' ? 'b' : 'a', hiY = my1.a >= my1.b ? 'a' : 'b', loY = hiY === 'a' ? 'b' : 'a';
        var mt = [];
        if (Math.abs(mx1.a - mx1.b) >= 10) mt.push(mx1[loX] > 40 ? '案を出す傾向は、' + E(hiX, nm(hiX)) + 'のほうが強めです。' + E(loX, nm(loX)) + 'は横軸の中央付近で、どちらにも偏らない位置です（主導性 ' + sn(A) + ' ' + mx1.a + '・' + sn(B) + ' ' + mx1.b + '）。' : E(hiX, nm(hiX)) + 'のほうが行き先や作戦を出しやすく、' + E(loX, nm(loX)) + 'はそれに乗って流れを整えやすい位置です（主導性 ' + sn(A) + ' ' + mx1.a + '・' + sn(B) + ' ' + mx1.b + '）。');
        else mt.push('行き先や作戦を出す積極さは、二人とも同じくらいです（主導性 ' + sn(A) + ' ' + mx1.a + '・' + sn(B) + ' ' + mx1.b + '）。');
        if (Math.abs(my1.a - my1.b) >= 10) mt.push(E(hiY, nm(hiY)) + 'は動く前に見通しを立て、' + E(loY, nm(loY)) + 'はその場で道を見つけます（熟考 ' + sn(A) + ' ' + my1.a + '・' + sn(B) + ' ' + my1.b + '）。');
        else mt.push('準備にかけたい時間も、二人は近いところにいます（熟考 ' + sn(A) + ' ' + my1.a + '・' + sn(B) + ' ' + my1.b + '）。');
        var mconcl = qa === qb ? '二人とも' + E('k', '「' + qa + '」') + 'の位置。進め方が似ているので、役割を決めなくても足並みがそろいます。迷ったときの決め方（交代で決める、など）を一つだけ決めておくと、同じところで止まりません。'
          : gapLv === 0 ? '二人の位置は近く、進め方で戸惑う場面は少ない組み合わせです。'
            : gapLv === 1 ? '位置は少し離れています。それぞれの得意な側を任せ合うと、無理なく噛み合います。'
              : '位置は離れています。どちらが何を担うかを最初に言葉にしておくと、この違いがそのまま役割分担になります。';
        pages.push({ id: 'map', part: 'main', q: '二人はどんな位置関係？', v: { en: 'RELATION MAP', ja: '二人の関係マップ', head: '二人の関係マップ',
          axes: { x: { ja: '主導性', lo: '合わせる', hi: '引っ張る' }, y: { ja: '熟考', lo: 'その場で', hi: '先に考える' } },
          quads: ['準備して支える', '段取りして先導', '流れに身をまかせる', '思い立って誘う'],
          a: { x: mx1.a, y: my1.a, q: qa }, b: { x: mx1.b, y: my1.b, q: qb }, dist: dist, gap: ['小さめ', '中くらい', '大きめ'][gapLv], gapLv: gapLv, distLabel: '行動の進め方の違い',
          distNote: '主導性と熟考の二つに絞って比べた値です（20未満＝小さめ、40未満＝中くらい、それ以上＝大きめ）。数値が大きいほど、物事の進め方に違いがあります。総合相性とは別の指標です。',
          texts: mt, concl: mconcl,
          read: '横は主導性（行き先や作戦を自分から出す度合い）、縦は熟考（動く前に考える度合い）。点が近いほど、進め方が似ています。' } });
      }

      // ---- 第51回：一緒に遊ぶときのアドバイス（総括の2面目。どれも二人の値と公開プロフィールから）----
      var adv = [];
      var lead1 = r('AGY'), ex1 = r('E');
      if (lead1 && Math.abs(lead1.a - lead1.b) >= 10) { var hl = lead1.a >= lead1.b ? 'a' : 'b', ll = hl === 'a' ? 'b' : 'a';
        adv.push({ k: 'invite', t: '誘い方', d: E(hl, nm(hl)) + 'から行き先を一つ提案し、' + E(ll, nm(ll)) + 'が日時を選ぶ。提案する人と決める人を分けると、どちらも負担になりません。', note: nf('AGY') });
      } else if (lead1) adv.push({ k: 'invite', t: '誘い方', d: '気づいたほうから気軽に誘い、行き先は交代で決める。どちらかが毎回決める形にしないことが、長く続くこつです。', note: nf('AGY') });
      var prepK = ['REF', 'C'].filter(function (k) { return r(k); }).sort(function (p, q) { return Math.abs(r(q).a - r(q).b) - Math.abs(r(p).a - r(p).b); })[0];
      if (prepK && Math.abs(r(prepK).a - r(prepK).b) >= 15) adv.push({ k: 'prep', t: '準備のしかた', d: fill(MX[prepK].tip, who2(prepK)) + E(who2(prepK).H, nm(who2(prepK).H)) + 'が下調べを引き受けても、全部は決めきらず、' + E(who2(prepK).L, nm(who2(prepK).L)) + 'がその場で選べる余地を残しておきます。', note: nf(prepK) + '・差 ' + Math.abs(r(prepK).a - r(prepK).b) });
      else if (prepK) adv.push({ k: 'prep', t: '準備のしかた', d: '準備にかけたい時間は二人とも近いので、目的と集合時間だけ共有すれば十分です。', note: nf(prepK) });
      var st1 = r('ST');
      var playD = hasExplore && hasPhoto ? '世界探索で景色のいい場所を探し、それぞれ一枚ずつ写真を撮る。撮った写真を見せ合うと、選んだ景色の違いから会話が始まります。'
        : hasExplore ? 'まだ行っていない場所を少しだけ探索し、見つけたものを報告し合う。'
          : hasPhoto ? '景色のいい場所で、それぞれ一枚ずつ写真を撮って見せ合う。'
            : both7.length ? '二人とも好きな「' + both7[0] + '」を、短い時間から。好きなところの違いを聞くと会話が続きます。'
              : st1 && (st1.a + st1.b) / 2 >= 55 ? 'まだ行っていない地域や新しいイベントを一緒に回る。二人とも新しさを楽しめます。'
                : st1 ? '素材集めや慣れた秘境など、いつもの遊びを一緒に。慣れた遊びのほうが、会話に気持ちを向けられます。' : null;
      if (playD) adv.push({ k: 'play', t: '遊ぶ内容', d: playD, note: both7.length ? '二人とも公開している好み：' + both7.slice(0, 3).join('・') : nf('ST') });
      if (ov && ov.from) adv.push({ k: 'time', t: '時間', d: ov.from + '〜' + ov.to + 'の' + (ov.minutes >= 60 ? '重なる時間のうち、最初の一回は1時間で区切る。続けたくなったら、そのとき延長を相談します。' : ov.minutes + '分を目安に、短く一回遊んでみる。'), note: '公開している活動時間の重なり' });
      else if (ov && ov.none) adv.push({ k: 'time', t: '時間', d: '活動時間が重ならないので、週末など合わせやすい日を一つ決めて誘う。', note: '公開している活動時間' });
      else adv.push({ k: 'time', t: '時間', d: '遊びやすい時間帯を一言ずつ伝え合ってから誘う。', note: '活動時間はどちらかが未公開' });
      var vcOf = function (p) { var w = p.welcome || {}; return w.vc || p.vc || ''; };
      var vcA = vcOf(pa), vcB = vcOf(pb), vcNo = /^(no|ng|hidden|不可|なし)$/;
      if (ex1 && (!vcA || !vcB)) adv.push({ k: 'talk', t: '話し方', note: '通話の希望：' + (vcA ? '' : A + ' 未記載') + (!vcA && !vcB ? '・' : '') + (vcB ? '' : B + ' 未記載'), d: '通話の希望はまだ確認できていません。最初はゲーム内チャットで交流し、お互いに通話を希望する場合にVCを試してみるのもよいでしょう。' });
      else if (ex1 && (vcNo.test(vcA) || vcNo.test(vcB))) adv.push({ k: 'talk', t: '話し方', note: '公開している通話の希望', d: '通話は希望していない人がいるので、ゲーム内チャットやテキストでのやりとりを中心に。' });
      else if (ex1) { var eg = Math.abs(ex1.a - ex1.b), em = (ex1.a + ex1.b) / 2;
        adv.push({ k: 'talk', t: '話し方', note: nf('E'), d: eg >= 15 ? (function () { var he = ex1.a >= ex1.b ? 'a' : 'b', le = he === 'a' ? 'b' : 'a'; return 'ボイスチャットは短めから。' + E(he, nm(he)) + 'は話しながら遊ぶと楽しく、' + E(le, nm(le)) + 'は静かな時間で落ち着けます。無言の時間があっても気にしない、と最初に伝えておくと楽になります。'; })()
          : em >= 55 ? '二人とも人と話すと元気になるので、通話しながら遊ぶと盛り上がります。' : '二人とも静かな時間を好むので、テキストで十分。無言でも気まずくならない関係です。' });
      }
      adv.push({ k: 'thanks', t: '気持ちの伝え方', d: '手伝ってもらったら、その場で一言お礼を。楽しかったところを一つ言葉にすると、次に誘うきっかけにもなります。', note: '' });
      var steps = [
        { t: '誘う前', d: (adv[0] ? adv[0].d.split('。')[0] + '。' : '行き先を一つ決めて誘う。') },
        { t: '遊んでいる間', d: playD ? playD.split('。')[0] + '。' : '好きな遊びを一つ、一緒に。' },
        { t: '終わったあと', d: '楽しかったことを一つずつ伝え合い、次に遊ぶなら何をしたいかを聞く。' }];
      // ---- 第54回：まだ使っていない値で、二つの問い（目標への向き合い方／心地よい距離感）----
      (function () {
        var rowOf = function (k, cat) { var x = r(k); return x ? { key: k, cat: cat, ja: axJa(k), ends: CAT3[k] === '価値観' ? VENDS : ENDS[k], a: x.a, b: x.b, gap: x.gap } : null; };
        var sideSum = function (ks) { return ks.reduce(function (t, k) { var x = r(k); return t + (x ? x.a - x.b : 0); }, 0); };
        var mean = function (ks, w) { var l = ks.filter(function (k) { return r(k); }); return l.reduce(function (t, k) { return t + r(k)[w]; }, 0) / Math.max(1, l.length); };
        var maxGap = function (ks) { return Math.max.apply(null, ks.map(function (k) { return r(k) ? r(k).gap : 0; })); };
        var blocks = [];
        // 問い1：同じ目標に向かって頑張れる？（達成・役割持続・誠実性）
        var G = ['AC', 'ROL', 'C'].filter(function (k) { return r(k); });
        if (G.length === 3) {
          var gH = sideSum(G) >= 0 ? 'a' : 'b', gL = gH === 'a' ? 'b' : 'a', gg = maxGap(G);
          var gText, gTip;
          if (gg >= 15 && mean(G, gH) - mean(G, gL) >= 10) {
            gText = E(gH, nm(gH)) + 'は、' + E('k', '目標を達成することや、引き受けた役割を続けること') + 'に比較的強い意識を持っています。一方、' + E(gL, nm(gL)) + 'は、その日の状況や気分に合わせて取り組み方を変える余地を大切にする傾向があります。';
            gTip = '一緒に高難度コンテンツに挑戦する場合、クリアまで続けたい気持ちと、楽しめたところで切り上げたい気持ちの間に、温度差が生まれる場面があります。始める前に「今日はどこまで」を一言決めておくと、すれ違いになりにくくなります。';
          } else if (mean(G, 'a') >= 55 && mean(G, 'b') >= 55) {
            gText = '二人とも、' + E('k', '目標に向かって続ける意識') + 'がはっきり出ています。目標を決めた遊びでは、途中で投げ出さずに最後まで進めやすい組み合わせです。';
            gTip = '頑張りすぎて疲れないよう、休む区切りも一緒に決めておくと長く続けられます。';
          } else if (mean(G, 'a') <= 45 && mean(G, 'b') <= 45) {
            gText = '二人とも、結果や役割より' + E('k', 'その場の楽しさ') + 'を優先しやすい組み合わせです。目標を決めない気軽な遊びで、ペースがそろいます。';
            gTip = '高難度に挑戦するときは、目標を小さく区切ると二人とも続けやすくなります。';
          } else {
            gText = '目標への向き合い方は、二人とも' + E('k', '同じくらいの強さ') + 'です。挑戦するときも、楽しむときも、温度差は出にくいでしょう。';
            gTip = '';
          }
          blocks.push({ k: 'goal', eye: 'COMMITMENT', q: '二人は、同じ目標に向かって頑張れる？', rows: G.map(function (k) { return rowOf(k, CAT3[k]); }), text: gText, tip: gTip, basis: '根拠：' + G.map(function (k) { return axJa(k); }).join('・') });
        }
        // 問い2：どのくらいの距離感が心地よい？（自主・自律距離・歩調合わせ）
        var D = ['SD', 'AUT', 'REL'].filter(function (k) { return r(k); });
        if (D.length === 3) {
          var sd = r('SD'), au = r('AUT'), rl = r('REL');
          var own = function (w) { return (sd[w] + au[w]) / 2; };
          var dText = (rl.a >= 50 && rl.b >= 50 && own('a') >= 50 && own('b') >= 50) ? '二人はともに、' + E('k', '相手に合わせながらも、自分の判断を尊重したい') + '傾向があります。'
            : (rl.a >= 50 && rl.b >= 50) ? '二人とも、' + E('k', '相手の様子を見て歩調を合わせる') + '傾向があります。'
              : (own('a') >= 50 && own('b') >= 50) ? '二人とも、' + E('k', '自分のことは自分で決めたい') + '傾向があります。'
                : '歩調の合わせ方と、自分で決めたい度合いは、二人で少しずつ違います。';
          var fH = sd.a >= sd.b ? 'a' : 'b';
          if (sd.gap >= 15) dText += 'ただし' + E(fH, nm(fH)) + 'は、' + E('k', '自分で選ぶ自由') + 'をより大切にしています。頻繁に誘い合う関係でも、それぞれが自由に過ごす時間を確保できるかが、心地よさを左右します。';
          else if (au.gap >= 15) { var aH = au.a >= au.b ? 'a' : 'b'; dText += 'ただし' + E(aH, nm(aH)) + 'のほうが、最後は自分で決めたい気持ちが強めです。相談する範囲を最初に共有しておくと、互いに窮屈になりません。'; }
          else dText += '自分で選ぶ自由への重みも近く、誘う頻度や一緒にいる時間の感覚はそろいやすいでしょう。';
          blocks.push({ k: 'dist', eye: 'DISTANCE', q: '二人は、どのくらいの距離感が心地よい？', rows: D.map(function (k) { return rowOf(k, CAT3[k]); }), text: dText, tip: '', basis: '根拠：' + D.map(function (k) { return axJa(k); }).join('・') });
        }
        if (blocks.length) pages.push({ id: 'commit', part: 'main', q: '目標と距離感は？', v: { en: 'COMMITMENT AND DISTANCE', ja: '目標と距離感', head: '目標と距離感', blocks: blocks,
          read: 'ほかの章で使っていない値（達成・役割持続・誠実性、自主・自律距離・歩調合わせ）から読んでいます。' } });
      })();
      pages.push({ id: 'advice', part: 'main', q: '一緒に遊ぶなら？', v: { en: 'PLAY GUIDE', ja: '一緒に遊ぶときのアドバイス', head: '一緒に遊ぶときのアドバイス', items: adv, steps: steps,
        lead: E('a', nm('a')) + 'から見た、' + E('b', nm('b')) + 'と気持ちよく遊ぶための具体的な手順です。', contact: pa8.contact } });
      delete pa8.play; delete pa8.contact;
      // ---- 第57回：最終監査への対応（18面。購入者の問いの順：何％似ている → どんな二人 → 遊べる条件 → 価値観・気質・行動 → 相手はどんな人 → あなたにとって → キャラ → 属性 → マルチ → 距離感 → 地図 → 総合 → 最初の一歩）----
      (function () {
        var lvl = function (v) { return v >= 60 ? 'hi' : v <= 40 ? 'lo' : 'mid'; };
        var hiW = function (x) { return x.a >= x.b ? 'a' : 'b'; }, loW = function (x) { return x.a >= x.b ? 'b' : 'a'; };
        var vcOf2 = function (p) { var w = p.welcome || {}; return w.vc || p.vc || ''; };
        var vcA2 = vcOf2(pa), vcB2 = vcOf2(pb), vcNo2 = /^(no|ng|hidden|不可|なし)$/;
        var vcJa = function (v) { return !v ? '記載なし' : vcNo2.test(v) ? '希望しない' : /^(ok|yes|可|歓迎)$/.test(v) ? '可' : String(v); };
        // ---- P2 二人の相性早見表 ----
        var res = pg('result');
        if (res) {
          var rv = res.v, mainDiff = diffOK && MX[tF.key] ? MX[tF.key].scene : diffOK ? tF.ja : '';
          rv.title = '二人の相性早見表';
          rv.lead2 = (vShared ? '大切にしていることは近く、' : '傾向の近いところが多く、') + (mainDiff ? E('k', mainDiff) + 'に違いがある二人。' : '大きな違いが見当たらない二人。');
          rv.quick = [
            { k: vShared && tA[0].key === vShared.key && tB[0].key === vShared.key ? '二人とも最も重視する価値観' : vShared ? '二人とも重視する価値観' : '最も近い傾向', v: vShared ? (vShared.key === 'BE' ? '身近な人' : VNOUN[vShared.key]) + 'を大切にする気持ち' : BOTH[tN.key][side50((tN.a + tN.b) / 2)], n: vShared ? vShared.ja + '（' + sn(A) + ' ' + vShared.a + '・' + sn(B) + ' ' + vShared.b + '）' : tN.ja },
            diffOK ? { k: '最も違うこと', v: mainDiff, n: tF.ja + '（' + sn(A) + ' ' + tF.a + '・' + sn(B) + ' ' + tF.b + '・差 ' + tF.gap + '）', far: true } : null,
            both7.length ? { k: '共通の楽しみ', v: both7.slice(0, 3).join('・'), n: '二人とも公開している好み' } : null,
            ov && ov.from ? { k: '一緒に遊べる時間帯', v: ov.from + '〜' + ov.to, n: '公開している活動時間の重なり（' + ov.minutes + '分）' } : ov && ov.none ? { k: '一緒に遊べる時間帯', v: '重なりなし', n: '公開している活動時間' } : null,
            mc.ok && mc.common ? { k: '共通の人物像', v: mc.common.name, n: '二人の上位候補に共通' } : null].filter(Boolean);
          rv.points = [];
          rv.disc = '総合の％は、ETI の診断傾向の近さを示す星縁の独自指標です。仲良くなれる確率を示すものではありません。';
        }
        // ---- P3 どんな二人？（強み3つ・注意点2つ。最大の共通点は早見表に出したので、強みからは外す）----
        var ms = pg('mesh');
        if (ms) {
          var mv = ms.v;
          var noteOf = function (k) { var x = r(k); if (!x) return ''; var la = lvl(x.a), lb = lvl(x.b);
            if (la === 'hi' && lb === 'hi') return nf(k) + '。二人とも高め';
            if (la === 'lo' && lb === 'lo') return nf(k) + '。二人とも低め';
            return nf(k) + '。二人は近く、' + (x.a === x.b ? '同じ値' : nm(hiW(x)) + 'がやや高め'); };
          var st2 = mv.strong.filter(function (s) { return !(vShared && s.key === vShared.key); });
          if (!st2.length) st2 = mv.strong.slice(0, 1);
          // 両者とも 60 以上（または 40 以下）の強みを先に
          st2.sort(function (p, q) { var c = function (s) { var x = r(s.key); return x && lvl(x.a) === lvl(x.b) && lvl(x.a) !== 'mid' ? 0 : 1; }; return c(p) - c(q); });
          mv.strong = st2.slice(0, 3).map(function (s) { var x = r(s.key), clear = x && lvl(x.a) === lvl(x.b) && lvl(x.a) !== 'mid';
            return { key: s.key, t: s.t, d: clear ? s.d : s.d.replace(/^どちらも/, '二人とも、どちらかといえば'), note: noteOf(s.key) }; });
          mv.frictions = mv.frictions.slice(0, 2);
          mv.lead = String(mv.lead || '').replace(/「[^」]+」土台の上で、/, '');
          mv.mesh = [];
          mv.duo = { a: { element: at.element || '', type: a.typeName || '' }, b: { element: bt.element || '', type: b.typeName || '' } };
          mv.read = '強みは二人の傾向が近い項目（60以上＝高め、41〜59＝中間、40以下＝低め）、注意点は差が15以上ある項目から選んでいます。性格の良し悪しではありません。';
          ms.q = 'どんな二人？';
        }
        // ---- P4 一緒に遊べる条件 ----
        var tg2 = pg('together');
        if (tg2) {
          var tv = tg2.v;
          tv.wishA = (pa.lookingFor || []).slice(0, 3); tv.wishB2 = (pb.lookingFor || []).slice(0, 3);
          tv.vc = { a: vcJa(vcA2), b: vcJa(vcB2) };
          tv.unknown = (tv.unknown || []).filter(function (x) { return !/通話/.test(x); });
          tg2.q = '一緒に遊べる条件は？';
        }
        // ---- P6 価値観の違い：項目数をそのまま書く ----
        var vf2 = pg('valuesfar');
        if (vf2 && vf2.v && vf2.v.rows && vf2.v.texts && vf2.v.texts[0]) {
          var n6 = vf2.v.rows.length, one = vf2.v.rows.every(function (x) { return hiW(x) === hiW(vf2.v.rows[0]); });
          if (n6 >= 3 && one) vf2.v.texts[0] = vf2.v.texts[0].replace(/^どちらも/, n6 + '項目とも');
        }
        // ---- P7 気質：中間帯（41〜59）を「二人とも」と言わない。枠組みの説明は一度だけ ----
        var bf = pg('bigfive');
        if (bf && bf.v) {
          bf.v.basis = null;
          var PH5 = { E: '人との交流から活力を得る', O: '新しい考えや体験に関心を持つ', C: '計画に沿って進める', A: '協力を重視する', N: '変化に敏感に反応する' };
          var nb = ['E', 'O', 'C', 'A', 'N'].filter(function (k) { return r(k); }).sort(function (p, q) { return r(p).gap - r(q).gap; })[0];
          if (nb && bf.v.texts && bf.v.texts.length) { var x7 = r(nb), l7a = lvl(x7.a), l7b = lvl(x7.b);
            bf.v.texts[0] = E('k', axJa(nb) + 'は' + sn(A) + ' ' + x7.a + '・' + sn(B) + ' ' + x7.b) + 'で近い値です。' +
              (l7a === 'hi' && l7b === 'hi' ? '二人とも' + PH5[nb] + '傾向がはっきり出ています。' : l7a === 'lo' && l7b === 'lo' ? '二人とも、' + PH5[nb] + '傾向は控えめです。' : x7.a === x7.b ? '' : E(hiW(x7), nm(hiW(x7))) + 'のほうが、やや' + PH5[nb] + '傾向です。'); }
        }
        // ---- P9 相手はどんな人？（主導性・権力・熟考）----
        var pt = pg('partner');
        if (pt && pt.v && pt.v.bars) {
          var rf = r('REF');
          if (rf && !pt.v.bars.some(function (x) { return x.key === 'REF'; })) {
            pt.v.bars.push({ cat: '行動', key: 'REF', ja: axJa('REF'), a: rf.a, b: rf.b, mean: '動く前に考える度合い' });
            pt.v.texts = (pt.v.texts || []).slice(0, 2);
            pt.v.texts.push(E('b', Bs + 'の熟考は' + rf.b) + '（' + As + 'は' + rf.a + '）。' + (rf.b >= 60 ? '行き先や作戦を出す前に、' + E('b', '見通しを立ててから動く') + '人です。' : rf.b <= 40 ? E('b', '動きながら考える') + '人で、思いついたことをすぐ試しやすい傾向です。' : '考えてから動くか、動きながら考えるかを、場面で使い分ける人です。'));
          }
          pt.v.read = Bs + 'の特徴がよく表れている値（0〜100）。' + As + 'の値と並べています。';
          pt.q = '相手はどんな人？';
        }
        // ---- P10 あなたにとっての相手（魅力に感じやすいところ／負担になり得るところ／判断の目安）----
        var GRP = { nov: ['ST', 'O'], lead: ['AGY'], prep: ['REF', 'C'], talk: ['E'] };
        var gOf = function (g) { var ks = GRP[g].filter(function (k) { return r(k); }); if (!ks.length) return null; var d = ks.reduce(function (t, k) { return t + (r(k).b - r(k).a); }, 0) / ks.length, mg = Math.max.apply(null, ks.map(function (k) { return r(k).gap; })); return { g: g, ks: ks, d: d, mg: mg, bHi: d >= 0 }; };
        var GOOD = {
          nov: [['自分では選ばなかった楽しみに出会える', '{B}は新しい体験に関心が強く、{A}にとっては、いつもの遊び方に新しい選択肢をもたらしてくれる相手です。'], ['慣れた楽しみを、一緒に味わえる', '{B}は定番の遊びにも満足しやすく、{A}が新しいことに疲れたときの落ち着き先になります。']],
          lead: [['行き先や作戦を出してもらえる', '{B}は自分から案を出しやすく、{A}が決めかねるときに方向を示してくれます。'], ['自分の案を受け止めてもらえる', '{B}は流れに合わせやすく、{A}が出した案に乗ってくれる相手です。']],
          prep: [['下調べや段取りを任せられる', '{B}は動く前に見通しを立てる傾向があり、準備が要る遊びで頼りになります。'], ['その場の思いつきを一緒に楽しめる', '{B}は状況に合わせて動きやすく、予定にないことも一緒に楽しめます。']],
          talk: [['会話が途切れにくい', '{B}は人との交流から活力を得やすく、遊びながらの会話を広げてくれます。'], ['静かな時間も気楽に過ごせる', '{B}は静かな時間でも落ち着ける人で、無理に話さなくてもよい関係を作りやすい相手です。']] };
        var BURD = {
          prep: [['予定が細かく決まりすぎると、自由に動きにくい', '{B}は先に見通しを立てる傾向があります。{A}がその場の気分で選びたいときには、事前の計画が負担になる場合があります。'], ['段取りを一人で抱えやすい', '{A}は先に見通しを立てたい一方、{B}はその場で決めたい傾向です。準備を{A}だけが引き受ける形になる場合があります。']],
          nov: [['新しいことが続くと、落ち着きにくい', '{B}は変化のある体験を求めやすく、{A}が慣れた遊びに戻りたいときに温度差が出る場合があります。'], ['新しい提案が通りにくいことがある', '{A}が新しい遊びを提案しても、{B}は慣れた遊びを選びやすい場合があります。']],
          lead: [['決めてもらう形が続くと、希望を言い出しにくい', '{B}が案を出しやすい分、{A}の希望が後回しになる場合があります。'], ['いつも自分が決める形になりやすい', '{B}は流れに合わせやすく、行き先や作戦を毎回{A}が考える形になる場合があります。']],
          talk: [['話し続ける時間が長いと、疲れやすい', '{B}は話しながら遊ぶことを楽しみやすく、{A}が静かに遊びたいときには負担になる場合があります。'], ['反応が静かに感じることがある', '{B}は静かな時間で落ち着く人です。返事が少なくても、楽しんでいないとは限りません。']] };
        var fillAB = function (t) { return t.replace(/\{A\}/g, E('a', As)).replace(/\{B\}/g, E('b', Bs)); };
        var gl = ['nov', 'lead', 'prep', 'talk'].map(gOf).filter(function (o) { return o && o.mg >= 15; }).sort(function (p, q) { return q.mg - p.mg; });
        var good = gl.filter(function (o) { return o.g !== 'prep' || !o.bHi; })[0] || gl[0];
        var burd = gl.filter(function (o) { return o !== good && (o.g === 'prep' || o.g === 'talk' || o.g === 'lead' || o.g === 'nov'); })[0];
        var rowsOf = function (o) { return o.ks.map(function (k) { var x = r(k); return { key: k, cat: CAT3[k], ja: axJa(k), ends: CAT3[k] === '価値観' ? VENDS : ENDS[k], a: x.a, b: x.b, gap: x.gap }; }); };
        if (good && good.g === 'nov' && r('AGY') && r('AGY').gap >= 15 && (r('AGY').b > r('AGY').a) === good.bHi) good = { g: good.g, ks: good.ks.concat(['AGY']), bHi: good.bHi };
        var fy = { en: 'FOR YOU', ja: 'あなたにとっての相手', head: Bs + 'といると、' + As + 'はどう感じやすい？', blocks: [] };
        if (good) { var gt = GOOD[good.g][good.bHi ? 0 : 1]; fy.blocks.push({ k: 'good', lab: '魅力に感じやすいところ', t: gt[0], d: fillAB(gt[1]), rows: rowsOf(good) }); }
        if (burd) { var bt2 = BURD[burd.g][burd.bHi ? 0 : 1]; fy.blocks.push({ k: 'care', lab: '負担に感じる場合があるところ', t: bt2[0], d: fillAB(bt2[1]), rows: rowsOf(burd) }); }
        if (!fy.blocks.length) fy.blocks.push({ k: 'good', lab: '魅力に感じやすいところ', t: '似た感覚で、気負わずに遊べる', d: '二人の値はどの項目でも近く、遊び方の好みで戸惑う場面は少ない組み合わせです。', rows: [] });
        fy.pivot = diffOK && SCENE[tF.key] ? SCENE[tF.key].pivot : '好きな遊びを一つ、気軽に伝えられるか';
        fy.pivotNote = 'ここから先は、診断では分かりません。実際に遊んだときの感覚を大切にしてください。';
        pages.push({ id: 'foryou', part: 'main', q: 'あなたにとって、どんな相手？', v: fy });
        // ---- P11 共通のキャラクター：星に項目名（気質・行動・価値観）----
        var mr = pg('mirror');
        if (mr && mr.v && mr.v.char && mr.v.char.rows) mr.v.starLabels = mr.v.char.rows.slice(0, 3).map(function (x) { return x.cat + '・' + x.ja; });
        // ---- P12 それぞれに近いキャラクター：両者の上位3人に入った人だけを「共通」に。一位を分ける軸の説明はしない（採点への寄与を確かめられないため）----
        var mm = pg('mirrorall');
        if (mm && mm.v && mm.v.colA && mm.v.colB) {
          var top3n = function (l) { return l.filter(function (x) { return x.rank <= 3; }).map(function (x) { return x.name; }); };
          var ta3 = top3n(mm.v.colA), tb3 = top3n(mm.v.colB);
          mm.v.both = ta3.filter(function (n) { return tb3.indexOf(n) >= 0; });
          var rk2 = function (l, n) { var e = l.filter(function (x) { return x.name === n; })[0]; return e ? e.rank : null; };
          var facts = [];
          if (mm.v.both.length) facts.push('二人とも上位3人に入っているのは' + E('k', mm.v.both.join('・')) + '。');
          var fa1 = mm.v.colA[0], fb1 = mm.v.colB[0];
          if (fa1 && fb1 && fa1.name !== fb1.name) {
            var r1b = rk2(mm.v.colB, fa1.name), r1a = rk2(mm.v.colA, fb1.name);
            facts.push(E('a', As + 'の1位の' + fa1.name) + 'は' + (r1b ? Bs + 'の' + r1b + '位' : Bs + 'の候補外') + '、' + E('b', Bs + 'の1位の' + fb1.name) + 'は' + (r1a ? As + 'の' + r1a + '位' : As + 'の候補外') + 'です。');
          }
          var gapN = mm.v.colA.map(function (x) { var y = rk2(mm.v.colB, x.name); return y ? { n: x.name, a: x.rank, b: y, d: Math.abs(x.rank - y) } : null; }).filter(Boolean).sort(function (p, q) { return q.d - p.d; })[0];
          if (gapN && gapN.d >= 3 && !(fa1 && gapN.n === fa1.name) && !(fb1 && gapN.n === fb1.name)) facts.push(gapN.n + 'は、' + As + 'の' + gapN.a + '位・' + Bs + 'の' + gapN.b + '位で、見え方が最も分かれる人です。');
          var evenN = mm.v.colA.map(function (x) { var y = rk2(mm.v.colB, x.name); return y === x.rank ? x.name : null; }).filter(Boolean)[0];
          if (evenN) facts.push(evenN + 'は、二人とも同じ' + rk2(mm.v.colA, evenN) + '位です。');
          mm.v.split = null; mm.v.splitText = facts.length ? facts : ['順位は、各自の診断結果とキャラクターの傾向の近さで決めています。'];
          mm.v.lead = '二人の上位候補を、それぞれの順位で並べています。二人とも上位3人に入っている人に「共通」を付けています';
          mm.v.rule = '順位は、各自の診断結果とキャラクターの傾向の近さで決めています。二人の相性ではありません。キャラクターとの一致度の数値は載せていません。';
          mm.q = 'それぞれに近いキャラクターは？';
        }
        // ---- P14 二人のマルチ適性：二人の元素診断の値だけから3段階で出す（プロフィールの好み・通話の希望は使わない）----
        //   値＝その遊びに関わる2項目の二人の平均 −（二人の差の3割）。58以上＝高い／47以上＝まあまあ／それ未満＝工夫しだい
        var FIT = [
          { ic: 'explore', t: '世界探索', k: ['O', 'SD'], hi: '気になった場所へ、二人とも自然に足が向きます。', mid: '行き先を一つ決めておくと、寄り道も楽しめます。', lo: '行き慣れた場所から、短い時間で始めるのが合っています。' },
          { ic: 'map', t: '新エリアの探索', k: ['ST', 'O'], hi: '初めての景色を、二人とも楽しみにできます。', mid: '見たい場所を一つずつ出し合うと、進めやすくなります。', lo: '先に地図や目的地を確かめておくと、落ち着いて回れます。' },
          { ic: 'photo', t: '景色・写真撮影', k: ['HE', 'REF'], hi: '立ち止まって眺める時間を、二人とも楽しめます。', mid: '撮りたい場所を一つ決めると、過ごし方がそろいます。', lo: '探索や任務の合間に、一枚だけ撮るのが合っています。' },
          { ic: 'peak', t: '高難度への挑戦', k: ['AC', 'ROL'], hi: '目標を決めると、二人とも最後まで取り組めます。', mid: '挑む回数を先に決めると、同じ気持ちで進められます。', lo: '勝ち負けより、編成を試す遊び方が合っています。' },
          { ic: 'loop', t: '素材集め・周回', k: ['C', 'ROL'], hi: '決めた分を、二人とも着実にこなせます。', mid: '集める素材を一つに絞ると、続けやすくなります。', lo: '10分だけなど、短く区切るのが合っています。' },
          { ic: 'voice', t: '話しながら遊ぶ', k: ['E', 'REL'], hi: '会話のある時間を、二人とも心地よく過ごせます。', mid: '話す時間と集中する時間を分けると、過ごしやすくなります。', lo: 'チャットやスタンプ中心の、静かな遊び方が合っています。' },
        ];
        var FIT_LV = { high: '高い', mid: 'まあまあ', low: '工夫しだい' };
        var mrow = FIT.map(function (f, i) {
          var x = f.k.map(r), fa = (x[0].a + x[1].a) / 2, fb = (x[0].b + x[1].b) / 2, v = (fa + fb) / 2 - Math.abs(fa - fb) * .3;
          var s = v >= 58 ? 'high' : v >= 47 ? 'mid' : 'low';
          var d = Math.abs(fa - fb) >= 15 && s !== 'high' ? (fa > fb ? As : Bs) + 'のほうが乗り気になりやすい遊びです。' + (s === 'mid' ? f.mid : f.lo) : s === 'high' ? f.hi : s === 'mid' ? f.mid : f.lo;
          return { ic: f.ic, t: f.t, s: s, lv: FIT_LV[s], d: d, n: x.map(function (y) { return AXIS[y.key].ja; }).join('・') + 'から', v: v, i: i };
        }).sort(function (p, q) { return q.v - p.v || p.i - q.i; }).map(function (x) { delete x.v; delete x.i; return x; });
        pages.push({ id: 'multi', part: 'main', q: 'どんなマルチが向いている？', v: { en: 'MULTIPLAY', ja: '二人のマルチ適性', head: '二人のマルチ適性', rows: mrow,
          read: '二人の元素診断の結果だけから、一緒に遊ぶときの適性を「高い・まあまあ・工夫しだい」の3段階で示しています。適性が高い順です。' } });
        // ---- P15 心地よい距離感（一緒に決めたいこと／それぞれに任せたいこと／診断では分からないこと）----
        var cm = pg('commit');
        if (cm) {
          var together2 = [], each = [], unknown = [];
          var rl2 = r('REL'), au2 = r('AUT'), sd2 = r('SD'), ag2 = r('AGY'), ac2 = r('AC'), ro2 = r('ROL');
          if (ac2 && ro2 && Math.max(ac2.gap, ro2.gap) >= 15) together2.push('今日はどこまで進めるか（目標への意識に差）');
          if (rl2 && rl2.gap < 15) together2.push('遊ぶペース（二人とも' + (rl2.a >= 50 && rl2.b >= 50 ? '相手に合わせやすい' : '自分のペースを保ちやすい') + '）');
          if (au2 && au2.gap < 15) together2.push('どこまで相談して決めるか（自分で決めたい度合いが近い）');
          if (!together2.length) together2.push('遊ぶ日と、終わる時間');
          if (sd2 && sd2.gap >= 15) each.push(E(hiW(sd2), nm(hiW(sd2))) + 'が自分で選ぶ時間（選ぶ自由の重みに差）');
          if (ag2 && ag2.gap >= 15) each.push('行き先の下調べ（' + E(hiW(ag2), nm(hiW(ag2))) + 'が案を出しやすい）');
          if (!each.length) each.push('それぞれの好きな遊びに使う時間');
          unknown.push('連絡を取り合う頻度');
          if (!vcA2 || !vcB2) unknown.push('通話をするかどうか（記載なし）');
          unknown.push('一緒に遊ぶ回数の好み');
          cm.v.ja = '心地よい距離感'; cm.v.head = '心地よい距離感'; cm.v.en = 'DISTANCE';
          cm.v.lists = [{ k: 'tog', t: '一緒に決めたいこと', items: together2 }, { k: 'each', t: '相手に任せてもよさそうなこと', items: each }, { k: 'unk', t: '実際に聞いてみたいこと', items: unknown }];
          cm.v.read = '目標への向き合い方（達成・役割持続・誠実性）と、距離感（自主・自律距離・歩調合わせ）から読んでいます。';
          cm.q = 'どのくらいの距離感が心地よい？';
        }
        // ---- P16 関係マップ：棒の塗りを判定の境目（20・40）にそろえる ----
        var mp = pg('map');
        if (mp && mp.v) { var d0 = mp.v.dist; mp.v.fill = Math.round(d0 < 20 ? d0 / 20 * 33.3 : d0 < 40 ? 33.3 + (d0 - 20) / 20 * 33.3 : Math.min(100, 66.7 + (d0 - 40) / 40 * 33.3)); }
        // ---- P17 あなたと相手の総合相性（判断の目安は P10 に一度だけ）----
        var ac3 = pg('action');
        if (ac3 && ac3.v) { ac3.v.total = sc.total; ac3.v.body = ''; ac3.v.cats = catList.map(function (c) { return { ja: c.ja, v: c.v, top: c.top }; }); ac3.q = 'あなたと相手の総合相性は？';
          // 第58回：読後に持ち帰る判断基準を一つ（最も違う軸の場面で、希望を伝え合えるか）
          var CRIT = { REF: '寄り道や切り上げの希望を伝えたとき、お互いが自然に調整できるか', C: '予定を変えたいと伝えたとき、お互いが自然に調整できるか', AGY: '行きたい場所の希望を伝えたとき、相手が自然に取り入れてくれるか',
            E: '「今日は短めで」と伝えたとき、お互いが自然に受け止められるか', O: '新しい遊びを提案したとき、お互いが一度試してみようと思えるか', A: '「本当はこうしたい」と伝えたとき、お互いが自然に受け止められるか',
            N: '「今日は疲れている」と伝えたとき、お互いが自然に気づかえるか', REL: '「今日はこのペースで」と伝えたとき、お互いが自然に合わせられるか', ROL: '役割を変えたいと伝えたとき、お互いが自然に調整できるか',
            AUT: '「ここは自分で決めたい」と伝えたとき、お互いが自然に任せられるか' };
          var ck = diffOK && tF ? tF.key : '';
          ac3.v.key = { k: '確かめたいこと', t: CRIT[ck] || '遊び方の希望を伝えたとき、お互いが自然に調整できるか',
            d: (vShared ? E('k', vShared.ja) + 'という大切にしている価値観は近く、' : '') + (diffOK && tF ? E('k', (MX[tF.key] ? MX[tF.key].scene : tF.ja)) + 'には違いがある二人です。' : '大きな違いは見当たらない二人です。') + '違いが出る場面で希望を伝え合えるかは、％より確かな判断材料になります。' };
          ac3.v.chips = []; }
        // ---- P18 最初の一歩（購入者＝あなたが選べることだけ）----
        var ad = pg('advice');
        if (ad && ad.v) {
          var ag3 = r('AGY'), bLead = ag3 && ag3.b - ag3.a >= 10, aLead = ag3 && ag3.a - ag3.b >= 10;
          var inv = bLead ? E('a', As) + 'から「' + (hasExplore && hasPhoto ? '景色のいい場所を探しに行きたい' : '一緒に遊びたい') + '」と、したいことを一つ伝えて誘う。行き先の下調べは' + E('b', Bs) + 'に任せてもよい相手です。'
            : aLead ? E('a', As) + 'から行き先を一つ決めて誘い、日時は' + E('b', Bs) + 'に選んでもらう。決める役を分けると、どちらも負担になりません。'
              : E('a', As) + 'から気軽に誘い、行き先は交代で決める。どちらかが毎回決める形にしないことが、長く続くこつです。';
          var items = (ad.v.items || []).filter(function (x) { return x.k !== 'thanks' && x.k !== 'time'; });
          if (items[0] && items[0].k === 'invite') items[0] = { k: 'invite', t: '誘い方', d: inv, note: items[0].note };
          ad.v.items = items;
          var when = ov && ov.from ? ov.from.replace(/^0/, '').replace(':00', '時').replace(':30', '時半') + 'ごろから' : '都合のいい時間に';
          var what = hasExplore && hasPhoto ? '景色のいい場所を探して、写真を撮りに行きませんか' : hasExplore ? '少し探索しに行きませんか' : hasPhoto ? '景色のいい場所で写真を撮りませんか' : both7.length ? '一緒に「' + both7[0] + '」をしませんか' : '一緒に遊びませんか';
          ad.v.say = '「こんにちは。プロフィールを見て、' + (both7.length ? both7[0] + 'が好きなところが同じだと思いました。' : '気になりました。') + '今度、' + when + '、' + what + '？」';
          ad.v.steps = [{ t: '誘う前', d: ad.v.say ? '上の一言の例をもとに、自分の言葉で一つだけ誘う。' : 'したいことを一つ決めて誘う。' }, { t: '遊んでいる間', d: (playD ? '「遊ぶ内容」を一つだけ試し、' : '好きな遊びを一つだけ試し、') + (ov && ov.minutes >= 60 ? '最初は1時間ほどで区切る。' : '短めに区切る。') }, { t: '終わったあと', d: '楽しかったことを一つ伝え、次に遊ぶなら何をしたいかを聞く。' }];
          // 第58回：相手がマルチ・DM を希望していないときは、誘い文を出さない
          var wB9 = (pb && pb.welcome) || {}, no9 = /^(no|ng|hidden|不可|なし)$/;
          if (no9.test(wB9.multi || '') && no9.test(wB9.dm || '')) {
            ad.v.say = '';
            ad.v.items = [{ k: 'invite', t: '関わり方', d: E('b', Bs) + 'は、プロフィールでマルチ・DMでの交流を希望していません。誘うのではなく、ハートで共感を伝えるなど、' + E('b', Bs) + 'が受け取りやすい形にとどめてください。' }];
            ad.v.steps = [{ t: 'いまできること', d: '共感したところにハートを送る。誘い文やDMは送らない。' }, { t: '相手が変わったら', d: E('b', Bs) + 'のプロフィールで交流の希望が変わったときに、改めて考える。' }];
          } else if (no9.test(wB9.multi || '')) ad.v.items.push({ k: 'talk', t: 'マルチについて', d: E('b', Bs) + 'はマルチを希望していません。遊びに誘う前に、話すだけの交流から始めてください。' });
          ad.v.lead = E('a', As) + 'から踏み出せる、最初の一歩です。';
          ad.v.ja = '最初の一歩'; ad.v.head = '最初の一歩'; ad.v.en = 'FIRST STEP';
          ad.q = '最初の一歩は？';
        }
      })();
    })();
    // 第48回：面の順番（データの面を前へ）。違いの抜粋（diff）は価値観の面に統合したので出さない
    // 第48回：描画しない旧欄は消す（根拠の弱い言い回しを残さない）
    pages.forEach(function (c) { if (!c.v) return; if (c.id === 'values') delete c.v.close2; if (c.id === 'partner') delete c.v.body; });
    (function () {
      var ORDER = ['result', 'mesh', 'together', 'values', 'valuesfar', 'bigfive', 'style', 'partner', 'foryou', 'mirror', 'mirrorall', 'attrs', 'multi', 'commit', 'map', 'action', 'advice'];   // 第57回：18面（表紙＋17章）。旧「二人で過ごすと」「二人の旅人像」は他の章と重なるため外す
      var by = {}; pages.forEach(function (p) { by[p.id] = p; });
      pages.length = 0;
      ORDER.forEach(function (id) { if (by[id]) { by[id].part = 'main'; pages.push(by[id]); } });
    })();
    // 二人ともプロフィールが空なら、P7 は P8 に統合（空の面を出さない）
    var tg = pages.filter(function (p) { return p.id === 'together'; })[0];
    if (tg && tg.empty) { pages.splice(pages.indexOf(tg), 1); pages.filter(function (p) { return p.id === 'action'; })[0].noProfile = tg.head; }
    var nMain = pages.filter(function (p) { return p.part === 'main'; }).length;
    pages.forEach(function (p, i) { p.no = i + 1; p.of = p.part === 'main' ? nMain : pages.length - nMain; p.idx = p.part === 'main' ? p.no : p.no - nMain; });
    pages.forEach(function (p) { if (p.refs) p.refs = p.refs.map(function (n) { return n - 8 + nMain; }); if (p.ref) p.ref = p.ref - 8 + nMain;  });
    return { ok: true, calcVersion: CALC_VERSION, layout: REPORT_LAYOUT, scores: sc, weights: WEIGHTS, legend: legend, compare: { rows: rows, valuesNear: valNearList.map(function (x) { return x.key; }) }, chapters: pages, pages: pages.length };
  }
  // 互換：旧来の「重なり」（時間帯の文字列だけ）
  function overlap(x, y, sameTz) { var o = overlapSpan(x, y, sameTz); if (o.unknown) return null; if (o.none) return { none: true }; return { from: o.from, to: o.to }; }
  return { CALC_VERSION: CALC_VERSION, SUPPORTED: SUPPORTED, PRICE_JPY: PRICE_JPY, WEIGHTS: WEIGHTS, CATS: CATS, AXIS: AXIS, validate: validate, comparable: comparable, scores: scores, mirrorCompare: mirrorCompare, overlap: overlap, overlapSpan: overlapSpan, LAYOUT: REPORT_LAYOUT, build: build };
});

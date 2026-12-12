// js/seien-pair.js — 星縁（仮）「二人の相性解析」（1,000円・買い切り）の計算と本文。
//   ・入力は既存の採点（js/eti_v2_engine.js の computeResultsV2）の表示値（0〜100）。生回答はここに来ない（採点はサーバー側）。
//   ・軸（正本 ETI_V2_META と同じキー・同じ向き。display = ((平均 + 2) / 4) × 100 で 0〜100）：
//       気質・性格（Big Five）O・C・E・A … N（情緒の揺れやすさ）は他の人へ渡す内容に使わない（js/seien-eti.js と同じ決まり）
//       行動スタイル AGY・REL・ROL・REF・AUT
//       価値観 SD・ST・HE・AC・PO・SE・CO・TR・BE・UN（VALUES の display。centered ではなく、同じ尺度の表示値を比べる）
//   ・カテゴリの指標 S = 100 − sqrt(mean((A_i − B_i)^2))。総合 = 0.4×性格 + 0.3×行動 + 0.3×価値観 を最後に整数へ丸める。
//     完全一致は 100、全軸が 0 と 100 の反対なら 0、A と B を入れ替えても同じ。重みは MIRROR を参考にした暫定の仮説で、関係の良し悪しの予測としては検証していない。
//   ・旧版・自己選択のタイプ・欠損・範囲外・NaN は数値で補わず、計算しない（ok:false）。同じ入力なら必ず同じ結果（乱数なし）。
//   ・ブラウザでは window.SeienPair、Node（テスト・ビルド・API）では module.exports。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SeienPair = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CALC_VERSION = 'SEIEN-PAIR-0.1.0';
  var SUPPORTED = { diagnosisVersion: ['ETI-2.0'], scoringVersion: ['ETI-SCORE-2.0.0'] };
  var PRICE_JPY = 1000;
  var WEIGHTS = { personality: 0.4, style: 0.3, values: 0.3 };

  var CATS = [
    { id: 'personality', ja: '気質・性格', src: 'Big Five（4軸）', axes: ['E', 'O', 'C', 'A'] },
    { id: 'style', ja: '行動スタイル', src: 'STYLE（5軸）', axes: ['AGY', 'REL', 'ROL', 'REF', 'AUT'] },
    { id: 'values', ja: '価値観', src: 'VALUES（10軸）', axes: ['SD', 'ST', 'HE', 'AC', 'PO', 'SE', 'CO', 'TR', 'BE', 'UN'] },
  ];
  // 0 側 → 100 側。どちらの側も長所として書く
  var AXIS = {
    E: { ja: '外向性', lo: '静かな時間', hi: 'にぎやかな交流' },
    O: { ja: '開放性', lo: '慣れたもの', hi: '新しいもの' },
    C: { ja: '誠実性', lo: 'その場で柔軟に', hi: '計画して着実に' },
    A: { ja: '協調性', lo: '率直に伝える', hi: '相手に合わせる' },
    AGY: { ja: '主導性', lo: '流れに合わせる', hi: '自分から動く' },
    REL: { ja: '歩調合わせ', lo: '自分のペース', hi: '相手と歩調を合わせる' },
    ROL: { ja: '役割への責任感', lo: '役割にとらわれない', hi: '任された役割を守る' },
    REF: { ja: '熟考', lo: 'まず動く', hi: 'じっくり考える' },
    AUT: { ja: '自律', lo: '一緒に決める', hi: '自分で決める' },
    SD: { ja: '自分で決める自由' }, ST: { ja: '新しい刺激' }, HE: { ja: '楽しむこと' }, AC: { ja: '目標の達成' }, PO: { ja: '任されること・影響力' },
    SE: { ja: '安心と安定' }, CO: { ja: '約束とルール' }, TR: { ja: '受け継がれてきたもの' }, BE: { ja: '身近な人への思いやり' }, UN: { ja: '公平さと広い視野' },
  };
  // 違いが出た時に、起こり得るすれ違いと、実際に使える働きかけ（断定しない）
  var DIFF_TIP = {
    E: { scene: '誘う頻度や、一度に遊ぶ時間の長さ', act: '「今日は30分だけ」など、長さを先に決めてから誘う' },
    O: { scene: '新しい遊び方を試すか、慣れた遊び方を続けるか', act: '片方が新しいことを提案し、もう片方が慣れた流れで支える' },
    C: { scene: '予定を決めておくか、その場で決めるか', act: '集まる時間だけ決めて、何をするかはその場に任せる' },
    A: { scene: '意見の伝え方の温度', act: '率直な言葉にも気づかいの言葉にも悪気はない、と最初に話しておく' },
    AGY: { scene: 'マルチでどちらが行き先を決めるか', act: '「今日はどっちが決める？」と交代制にする' },
    REL: { scene: '相手に合わせるか、自分のペースで進むか', act: '途中で一度「ペースどう？」と聞く' },
    ROL: { scene: '役割分担をきっちり決めるかどうか', act: '回復役・火力役など、最初に役割だけ決めておく' },
    REF: { scene: '動き出す速さ', act: '「少し考える時間を待つ」「試してから話す」をお互いに' },
    AUT: { scene: '一人で決めたいか、一緒に決めたいか', act: '自分で決める範囲と、相談する範囲を分ける' },
  };
  var BIG_GAP = 20, SMALL_GAP = 8;

  function num(v) { return typeof v === 'number' && isFinite(v) && v >= 0 && v <= 100; }
  // 計算してよい記録か（旧版・自己選択・欠損・範囲外は ok:false。値を補わない）
  function validate(rec) {
    if (!rec || typeof rec !== 'object') return { ok: false, error: 'missing' };
    if (rec.source !== 'diagnosis') return { ok: false, error: rec.source === 'self' ? 'self_selected' : 'missing' };
    if (SUPPORTED.diagnosisVersion.indexOf(rec.diagnosisVersion) < 0 || SUPPORTED.scoringVersion.indexOf(rec.scoringVersion) < 0) return { ok: false, error: 'old_version' };
    for (var c = 0; c < CATS.length; c++) {
      var box = rec.scores && rec.scores[CATS[c].id];
      if (!box) return { ok: false, error: 'missing' };
      for (var i = 0; i < CATS[c].axes.length; i++) if (!num(box[CATS[c].axes[i]])) return { ok: false, error: 'invalid' };
    }
    return { ok: true };
  }
  function catScore(a, b, axes) {
    var sq = 0;
    axes.forEach(function (k) { var d = a[k] - b[k]; sq += d * d; });
    return 100 - Math.sqrt(sq / axes.length);
  }
  // 二人の指標。カテゴリは小数のまま総合を出し、表示用だけ丸める
  function scores(recA, recB) {
    var va = validate(recA), vb = validate(recB);
    if (!va.ok) return { ok: false, error: va.error, who: 'a' };
    if (!vb.ok) return { ok: false, error: vb.error, who: 'b' };
    var raw = {}, total = 0;
    CATS.forEach(function (c) { raw[c.id] = catScore(recA.scores[c.id], recB.scores[c.id], c.axes); total += WEIGHTS[c.id] * raw[c.id]; });
    var cats = {};
    CATS.forEach(function (c) { cats[c.id] = Math.round(raw[c.id]); });
    return { ok: true, total: Math.round(total), totalRaw: total, cats: cats, catsRaw: raw, calcVersion: CALC_VERSION };
  }
  function lean(k, v) { var d = AXIS[k]; return v >= 50 ? d.hi : d.lo; }

  // 本文。名前は表示名、rec は採点済みの記録（scores・typeName・diagnosedAt・recordId）
  function build(nameA, recA, nameB, recB, profileCommon) {
    var sc = scores(recA, recB);
    if (!sc.ok) return sc;
    var rows = [];
    CATS.forEach(function (c) {
      c.axes.forEach(function (k) { var a = recA.scores[c.id][k], b = recB.scores[c.id][k]; rows.push({ cat: c.id, key: k, ja: AXIS[k].ja, a: a, b: b, gap: Math.abs(a - b) }); });
    });
    var trait = rows.filter(function (r) { return r.cat !== 'values'; });
    var near = trait.filter(function (r) { return r.gap <= SMALL_GAP; }).sort(function (x, y) { return x.gap - y.gap || x.key.localeCompare(y.key); }).slice(0, 3);
    var far = trait.filter(function (r) { return r.gap >= BIG_GAP; }).sort(function (x, y) { return y.gap - x.gap || x.key.localeCompare(y.key); }).slice(0, 3);
    var common = near.map(function (r) {
      return { key: r.key, title: AXIS[r.key].ja + 'が近い（差' + r.gap + '点）', text: '二人とも「' + lean(r.key, (r.a + r.b) / 2) + '」寄りです（' + nameA + ' ' + r.a + '・' + nameB + ' ' + r.b + '）。同じ感覚で過ごしやすいかもしれません。' };
    });
    var differ = far.map(function (r) {
      var t = DIFF_TIP[r.key];
      return { key: r.key, title: AXIS[r.key].ja + 'の差' + r.gap + '点', text: nameA + 'は「' + lean(r.key, r.a) + '」（' + r.a + '）、' + nameB + 'は「' + lean(r.key, r.b) + '」（' + r.b + '）寄りです。' + t.scene + 'に違いが出る可能性があります。相手に確認してみましょう。' };
    });
    // 価値観：二人とも上位3つに入る価値と、片方だけが大切にしている価値
    var topOf = function (rec) { return CATS[2].axes.slice().sort(function (x, y) { return rec.scores.values[y] - rec.scores.values[x] || x.localeCompare(y); }).slice(0, 3); };
    var ta = topOf(recA), tb = topOf(recB);
    var sharedV = ta.filter(function (k) { return tb.indexOf(k) >= 0; });
    var onlyA = ta.filter(function (k) { return tb.indexOf(k) < 0; }), onlyB = tb.filter(function (k) { return ta.indexOf(k) < 0; });
    var values = {
      shared: sharedV.map(function (k) { return AXIS[k].ja; }),
      text: sharedV.length ? '二人とも「' + sharedV.map(function (k) { return AXIS[k].ja; }).join('」「') + '」を上位に置いています。大切にしたいことが重なると、遊び方の相談がしやすくなります。'
        : '上位に置く価値観は重なっていません。違う視点を持ち寄れる組み合わせです。',
      note: onlyA.length && onlyB.length ? nameA + 'は「' + AXIS[onlyA[0]].ja + '」、' + nameB + 'は「' + AXIS[onlyB[0]].ja + '」を特に大切にしています。' : '',
    };
    // 補完・すれ違い・働きかけ（各2〜3項目）。数値の大きい差から順に
    var comp = far.slice(0, 3).map(function (r) { var hiN = r.a >= r.b ? nameA : nameB, loN = r.a >= r.b ? nameB : nameA; return hiN + 'が「' + AXIS[r.key].hi + '」、' + loN + 'が「' + AXIS[r.key].lo + '」を担うと、役割が分かれて進めやすいかもしれません。'; });
    var miss = far.slice(0, 3).map(function (r) { return DIFF_TIP[r.key].scene + '（' + AXIS[r.key].ja + 'の差' + r.gap + '点）'; });
    var acts = far.slice(0, 3).map(function (r) { return DIFF_TIP[r.key].act; });
    if (comp.length < 2) {
      comp.push('近い感覚が多いので、まずは同じ遊び方を一緒に楽しむところから始められます。');
      miss.push('感覚が近い分、遠慮して本音を言いにくくなることがあります。');
      acts.push('「今日はどうしたい？」と、時々言葉にして確かめる');
    }
    return { ok: true, calcVersion: CALC_VERSION, scores: sc, weights: WEIGHTS,
      cats: CATS.map(function (c) { return { id: c.id, ja: c.ja, src: c.src, score: sc.cats[c.id], rows: rows.filter(function (r) { return r.cat === c.id; }) }; }),
      common: common, differ: differ, values: values, complement: comp.slice(0, 3), mismatch: miss.slice(0, 3), actions: acts.slice(0, 3),
      profile: profileCommon || [],
      method: '相性指標（診断傾向の近さ）は、二人の回答傾向の距離から算出した独自の指標です。各カテゴリは「100 − 各軸の差の二乗平均の平方根」、総合は 気質・性格 40% ＋ 行動スタイル 30% ＋ 価値観 30%。完全に一致すると100、全軸が反対だと0です。高いほど良い関係という意味ではなく、違いは補い合える可能性として読んでください。重みは暫定の仮説で、関係の成功を予測する妥当性は検証していません。気質・性格は Big Five のうち4軸を使い、情緒の揺れやすさは使っていません。' };
  }

  // 第38回：相性詳細レポート（場面別）。各場面は「参考にした傾向／起こり得る小さな違い／取れる行動／会話例」。
  //   数値は出さず、傾向の向きだけを言葉にする。根拠の軸が足りない場面は省く。関係の優劣や相手の本心は断定しない。
  var SCENES = [
    { id: 'plan', ja: '遊ぶ予定を決める', axes: ['C', 'E'],
      diff: function (a, b, A, B) { return a.C === b.C ? '' : (a.C === 'hi' ? A : B) + 'さんは予定を早めに決めたい側、' + (a.C === 'hi' ? B : A) + 'さんはその日の気分で誘いたい側かもしれません。'; },
      act: function (a, b) { return a.C === b.C ? (a.C === 'hi' ? '週の初めに候補日を二つ出しておくと、二人とも落ち着いて準備できます。' : '「今夜いける？」と気軽に誘い合う形が合いそうです。断っても気にしない約束をしておくと続きます。') : '候補日を二つ用意しておき、それとは別に「当日に空いたら声をかける」枠を分けておきます。'; },
      talk: function (a, b) { return a.C === b.C && a.C !== 'hi' ? '「今夜少しだけ遊べたらうれしい。無理なら気にしないで」' : '「来週は水曜と土曜ならどっちがいい？　当日ふと空いた時も声かけるね」'; } },
    { id: 'contact', ja: '連絡・VC', axes: ['E', 'REL'],
      diff: function (a, b, A, B) { return a.E === b.E ? '' : (a.E === 'hi' ? A : B) + 'さんは話しながら遊ぶのが楽しく、' + (a.E === 'hi' ? B : A) + 'さんは静かに集中したい時があるかもしれません。'; },
      act: function (a, b) { return a.E === b.E ? (a.E === 'hi' ? 'VC をつなぎっぱなしにしても疲れにくい二人です。終わりの時間だけ決めておきましょう。' : 'テキストでのやり取りを基本にし、VC は話したい日だけにすると気楽です。') : '最初はテキストで始め、「今日は VC にする？」と毎回軽く確認します。'; },
      talk: function () { return '「今日は VC つなぐ？　テキストだけでも大丈夫だよ」'; } },
    { id: 'role', ja: 'マルチでの役割', axes: ['AGY', 'ROL'],
      diff: function (a, b, A, B) { return a.AGY === b.AGY ? (a.AGY === 'hi' ? '二人とも行き先を決めたくなるので、決める人が重なるかもしれません。' : '二人とも相手に合わせがちで、行き先がなかなか決まらないことがあります。') : (a.AGY === 'hi' ? A : B) + 'さんが行き先を決め、' + (a.AGY === 'hi' ? B : A) + 'さんが合わせる形に自然となりやすいです。'; },
      act: function (a, b) { return a.AGY === b.AGY ? '「今日はどっちが決める？」と交代制にします。回復役・火力役など、役割だけ最初に決めると動きやすくなります。' : '決める側が一言「この順で回っていい？」と聞くと、合わせる側も意見を出しやすくなります。'; },
      talk: function () { return '「今日はわたしが行き先決めてもいい？　次は任せるね」'; } },
    { id: 'disagree', ja: '意見が違ったとき', axes: ['A', 'AUT'],
      diff: function (a, b, A, B) { return a.A === b.A ? '' : (a.A === 'lo' ? A : B) + 'さんは率直に伝え、' + (a.A === 'lo' ? B : A) + 'さんは相手に合わせて言葉を選ぶ傾向があります。言い方の温度に差が出るかもしれません。'; },
      act: function (a, b) { return a.AUT === b.AUT && a.AUT === 'hi' ? '「ここは自分で決めたい」範囲を先に伝え合い、それ以外は相談して決めます。' : '率直な言葉にも気づかいの言葉にも悪気はない、と最初に話しておくと安心です。'; },
      talk: function () { return '「思ったことははっきり言うタイプなんだけど、きつかったら言ってね」'; } },
    { id: 'review', ja: '遊んだ後の振り返り', axes: ['REF', 'BE'],
      diff: function (a, b, A, B) { return a.REF === b.REF ? '' : (a.REF === 'hi' ? A : B) + 'さんは後でじっくり振り返りたく、' + (a.REF === 'hi' ? B : A) + 'さんは次に進みたい側かもしれません。'; },
      act: function (a, b) { return a.REF === b.REF && a.REF === 'hi' ? '遊んだ後に一言だけ感想を送り合うと、次の予定が立てやすくなります。' : '「楽しかった」を一言伝えるだけで十分です。長い振り返りは、したい時だけで構いません。'; },
      talk: function () { return '「今日のボス戦楽しかった。また行こうね」'; } },
  ];
  function axisLean(rec, k) {
    var cat = { E: 'personality', O: 'personality', C: 'personality', A: 'personality', AGY: 'style', REL: 'style', ROL: 'style', REF: 'style', AUT: 'style' }[k] || 'values';
    var v = rec && rec.scores && rec.scores[cat] ? rec.scores[cat][k] : undefined;
    return num(v) ? (v >= 50 ? 'hi' : 'lo') : '';
  }
  function buildDetail(nameA, recA, nameB, recB) {
    var va = validate(recA), vb = validate(recB);
    if (!va.ok || !vb.ok) return { ok: false, error: !va.ok ? va.error : vb.error };
    var scenes = [];
    SCENES.forEach(function (sc) {
      var a = {}, b = {}, ok = true;
      sc.axes.forEach(function (k) { a[k] = axisLean(recA, k); b[k] = axisLean(recB, k); if (!a[k] || !b[k]) ok = false; });
      if (!ok) return;   // 根拠が足りない場面は省く
      var basis = sc.axes.filter(function (k) { return AXIS[k] && AXIS[k].lo; }).map(function (k) { return AXIS[k].ja + '：' + nameA + 'さんは「' + (a[k] === 'hi' ? AXIS[k].hi : AXIS[k].lo) + '」、' + nameB + 'さんは「' + (b[k] === 'hi' ? AXIS[k].hi : AXIS[k].lo) + '」寄り'; });
      if (sc.axes.indexOf('BE') >= 0) basis.push('二人の価値観のうち「' + AXIS.BE.ja + '」の傾向');
      scenes.push({ id: sc.id, title: sc.ja, basis: basis, diff: sc.diff(a, b, nameA, nameB) || '大きな違いは見られません。感覚が近い分、遠慮して言い出しにくくなることがあります。', act: sc.act(a, b), talk: sc.talk(a, b) });
    });
    return { ok: true, scenes: scenes, note: '傾向の向きから考えた例です。相手の本心や関係の良し悪しを決めるものではありません。迷ったら相手に直接聞いてみてください。' };
  }

  return { CALC_VERSION: CALC_VERSION, SUPPORTED: SUPPORTED, PRICE_JPY: PRICE_JPY, WEIGHTS: WEIGHTS, CATS: CATS, AXIS: AXIS, validate: validate, scores: scores, build: build, buildDetail: buildDetail, SCENES: SCENES.map(function (x) { return x.id; }) };
});

// js/seien-eti.js — 星縁（仮）の「ETI情報」（公開プロフィールに載せる、その人個別の性格・行動・価値観の解説）を作る。
//   ・入力は既存の採点（js/eti_v2_engine.js の computeResultsV2 の結果：PERSONALITY O/C/E/A/N・STYLE 5軸・VALUES 10軸）。
//     生回答からの採点はサーバー側で既存の定義のまま行い、ここには採点済みの値だけを渡す。
//   ・出力は文章だけ。数値・生回答・順位はどこにも含めない（basis は「主導性が高め」のような言葉だけ）。
//   ・N（情緒の揺れやすさ）は他の人へ提供する文章には使わない（心理的な弱さの推測になり得るため）。DTI（邪眼）も使わない。
//   ・同じ35タイプでも、軸の組み合わせと価値観の順位が違えば文章が変わる。同じ入力なら必ず同じ文章（乱数なし）。
//   ・境界付近（中間に近い値）は断定しない言い方にする。閾値は仮設定で、科学的に検証済みとは表示しない。
//   ・ブラウザでは window.SeienEti、Node（ビルド・テスト・API）では module.exports。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SeienEti = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var RULE_VERSION = 'SEIEN-ETI-RULE-0.1.0';      // 文章の規則の版（変えたら上げる。購入・同意はこの版に結びつく）
  var SUPPORTED_DIAGNOSIS = ['ETI-2.0'];          // 個別の文章を作れる診断の版（V1・自己選択のタイプは対象外）
  var HIGH = 62, LOW = 38, EDGE = 4;              // 仮の閾値（0〜100 の表示値）。EDGE 以内は「やや」として断定を避ける

  // 使う軸（N は使わない）
  var P_AXES = ['O', 'C', 'E', 'A'];
  var S_AXES = ['AGY', 'REL', 'ROL', 'REF', 'AUT'];
  var V_AXES = ['SD', 'ST', 'HE', 'AC', 'PO', 'SE', 'CO', 'TR', 'BE', 'UN'];
  var AXIS_LABEL = {
    O: '好奇心', C: '計画性', E: '人と関わる活発さ', A: '思いやり',
    AGY: '主導性', REL: '歩調合わせ', ROL: '役割への責任感', REF: '熟考', AUT: '自律',
  };
  var VALUE_LABEL = {
    SD: '自分で決める自由', ST: '新しい刺激', HE: '楽しむこと', AC: '目標の達成', PO: '任されること・影響力',
    SE: '安心と安定', CO: '約束とルール', TR: '受け継がれてきたもの', BE: '身近な人への思いやり', UN: '公平さと広い視野',
  };

  // 商品の章立て（名前と説明は全員共通。ロック表示にはこれだけを出す）
  var CHAPTERS = {
    detail: [
      { id: 'portrait', title: '人物像', desc: 'どんな人かを、性格と価値観の組み合わせから' },
      { id: 'traits', title: '性格傾向', desc: '好奇心・計画性・人との関わり方・思いやり' },
      { id: 'decision', title: '意思決定', desc: '決め方、考えてから動くか、動きながら考えるか' },
      { id: 'values', title: '価値観', desc: '大切にしているもの' },
      { id: 'communication', title: 'コミュニケーション', desc: '話し方・聞き方・伝わりやすい方法' },
      { id: 'comfort', title: '心地よい交流', desc: '一緒に過ごしやすい距離感' },
    ],
    deep: [
      { id: 'combination', title: '特性の組み合わせ', desc: 'この人ならではの組み合わせ' },
      { id: 'role', title: '活動時の役割', desc: 'マルチや共同作業で自然に担いやすい役割' },
      { id: 'mismatch', title: 'すれ違いへの対処', desc: '考え方の違いが出やすい場面と、伝え方の工夫' },
      { id: 'trust', title: '信頼の育ち方', desc: '信頼が生まれやすいきっかけ' },
      { id: 'grow', title: '関係を育てるヒント', desc: '長く心地よい関係のために' },
    ],
  };

  function band(v) {
    if (typeof v !== 'number' || isNaN(v)) return null;
    if (v >= HIGH) return { b: 'H', soft: v < HIGH + EDGE };
    if (v <= LOW) return { b: 'L', soft: v > LOW - EDGE };
    return { b: 'M', soft: false };
  }
  function bLabel(axis, bd) { return AXIS_LABEL[axis] + (bd.b === 'H' ? (bd.soft ? 'がやや高め' : 'が高め') : bd.b === 'L' ? (bd.soft ? 'がやや控えめ' : 'が控えめ') : 'が中くらい'); }

  // 入力の確認：個別の文章を作ってよい記録か
  function checkInput(rec) {
    if (!rec) return 'no_diagnosis';
    if (rec.source === 'self') return 'self_selected';
    if (SUPPORTED_DIAGNOSIS.indexOf(rec.diagnosisVersion) < 0) return 'old_version';
    var sc = rec.scores;
    if (!sc || !sc.personality || !sc.style || !sc.valuesCentered) return 'missing';
    for (var i = 0; i < P_AXES.length; i++) if (typeof sc.personality[P_AXES[i]] !== 'number') return 'missing';
    for (var j = 0; j < S_AXES.length; j++) if (typeof sc.style[S_AXES[j]] !== 'number') return 'missing';
    for (var k = 0; k < V_AXES.length; k++) if (typeof sc.valuesCentered[V_AXES[k]] !== 'number') return 'missing';
    return '';
  }

  // ---------- 文の部品 ----------
  var P_TEXT = {
    O: { H: '新しい考え方や知らない場所に惹かれ、気になったことを深く知ろうとする', M: '慣れたやり方と新しい試みを、場面に応じて使い分ける', L: '慣れ親しんだやり方や、確かめられたものを大切にする' },
    C: { H: '決めたことを計画的に進め、最後までやり遂げようとする', M: '計画と気分のバランスをとりながら進める', L: '予定を細かく決めるより、その場の流れを楽しむ' },
    E: { H: '人と話したり一緒に動いたりすることで元気になる', M: '大人数でも一人でも、場に合わせて過ごせる', L: '少人数や一人の時間で落ち着いて力を蓄える' },
    A: { H: '相手の気持ちを汲み取り、場が和やかであることを大事にする', M: '相手への気づかいと自分の意見を、場面に応じて両立させる', L: '気をつかいすぎず、率直に意見を伝える' },
  };
  var S_TEXT = {
    AGY: { H: '方向が決まらない時に、自分から方針を示す', L: '誰かが示した方針に乗り、その中で力を発揮する' },
    REL: { H: '一緒に動く相手に合わせて、進め方やタイミングを調整する', L: '相手に合わせるより、自分のやり方を保って進める' },
    ROL: { H: '任された役割を、目立たなくても支え続ける', L: '役割に縛られず、その時々で動き方を変える' },
    REF: { H: '動く前に状況を整理し、考えをまとめてから進める', L: '考えるより先に、まず動いて確かめる' },
    AUT: { H: '最終的には自分の判断で選びたい', L: '周りの意見や期待をよく聞いてから決める' },
  };
  var V_TEXT = {
    SD: '自分のことを自分で決められる余白', ST: '新しい体験や変化', HE: 'その時間を楽しむこと', AC: '目標に向かって成果を出すこと', PO: '任されて全体を動かすこと',
    SE: '安心して過ごせる環境', CO: '約束やルールを守ること', TR: '受け継がれてきた習慣や物語', BE: '身近な人とのつながり', UN: '立場の違う人も含めた公平さ',
  };
  var V_HINT = {
    SD: '予定や役割を押しつけず、選べる余地を残す', ST: '新しい場所や遊び方に誘ってみる', HE: '効率より、その場の楽しさを一緒に味わう', AC: '目標を共有し、達成を一緒に喜ぶ', PO: '任せられる場面では思い切って任せる',
    SE: '予定や集合時間を早めに伝えて安心してもらう', CO: '約束の時間や決めたことを丁寧に守る', TR: 'その人が大事にしている習慣や物語に関心を向ける', BE: '小さな気づかいや感謝を言葉にする', UN: '誰かを置き去りにしない進め方を選ぶ',
  };

  function sorted(obj, axes, desc) {
    return axes.slice().sort(function (a, b) { var d = desc ? obj[b] - obj[a] : obj[a] - obj[b]; return d !== 0 ? d : axes.indexOf(a) - axes.indexOf(b); });
  }
  // 50 からの離れ具合で強い特徴の順に並べる
  function strongest(obj, axes) {
    return axes.slice().sort(function (a, b) { var d = Math.abs(obj[b] - 50) - Math.abs(obj[a] - 50); return d !== 0 ? d : axes.indexOf(a) - axes.indexOf(b); });
  }
  function hedge(bd) { return bd && bd.soft ? '場面によっては' : ''; }
  function line(text, basis) { return { text: text, basis: basis }; }

  // 2つの特徴の組み合わせ（その人ならではの説明。上から順に、当てはまるものを使う）
  var COMBOS = [
    { when: { E: 'H', REF: 'H' }, text: '話しながら考えを整理し、整理した考えをまた周りに返す', tip: '雑談の中で考えを聞くと、まとまった意見が返ってきやすい' },
    { when: { E: 'L', REF: 'H' }, text: '一人で考えをまとめてから、言葉にして伝える', tip: '返事を急がせず、考える時間を渡すと話しやすい' },
    { when: { AGY: 'H', REL: 'H' }, text: '方向を示しながらも、周りが置いていかれていないかを確かめる', tip: '提案に一言でも反応を返すと、進め方を調整してくれる' },
    { when: { AGY: 'H', AUT: 'H' }, text: '自分で決めて、自分で引っ張っていく推進力がある', tip: '任せる範囲をはっきりさせると、力を発揮しやすい' },
    { when: { AGY: 'L', ROL: 'H' }, text: '前に出るより、決まった方針を確実に支える側で力を発揮する', tip: '支えてくれていることを言葉にして伝えると、信頼が深まる' },
    { when: { O: 'H', AUT: 'H' }, text: '気になったことを、自分のペースで深く探っていく', tip: '寄り道や探索の時間を一緒に楽しむと距離が縮まりやすい' },
    { when: { O: 'H', C: 'H' }, text: '新しいことへの好奇心を、計画的に形にしていく', tip: '新しい試みを提案する時は、段取りも一緒に考えると乗ってくれやすい' },
    { when: { C: 'H', ROL: 'H' }, text: '引き受けたことを最後まで丁寧にやり遂げる', tip: '約束や分担をはっきりさせておくと、安心して力を出せる' },
    { when: { A: 'H', REL: 'H' }, text: '相手の様子を見ながら、場の空気を柔らかく整える', tip: '遠慮して本音を言わないこともあるので、意見を聞く機会をつくる' },
    { when: { A: 'L', AUT: 'H' }, text: '周りに流されず、率直に自分の考えを示す', tip: '遠回しな言い方より、はっきり伝える方が受け取ってもらいやすい' },
    { when: { E: 'H', REL: 'H' }, text: '人の輪の中で、全体の歩調を合わせる役に回りやすい', tip: 'みんなで遊ぶ場面に誘うと、楽しんで参加してくれやすい' },
    { when: { C: 'L', O: 'H' }, text: '計画よりも、その場の発見や思いつきを大切にする', tip: '予定はゆるめにして、その場で決める余地を残すと心地よい' },
    { when: { REF: 'L', AGY: 'H' }, text: 'まず動いて、走りながら方向を整える', tip: '細かい確認は後回しにして、まず一緒に動いてみると話が早い' },
    { when: { E: 'L', A: 'H' }, text: '口数は多くなくても、相手を細やかに気づかう', tip: '少人数の落ち着いた場の方が、本来の温かさが伝わりやすい' },
  ];
  function matchCombo(c, bands) {
    return Object.keys(c.when).every(function (ax) { return bands[ax] && bands[ax].b === c.when[ax]; });
  }

  // ---------- 本体 ----------
  // rec: { name, typeCode, typeName, diagnosisVersion, source, scores:{ personality, style, valuesCentered } }
  function build(rec) {
    var err = checkInput(rec);
    if (err) return { ok: false, error: err };
    var sc = rec.scores, name = rec.name || 'この人';
    var bands = {};
    P_AXES.forEach(function (a) { bands[a] = band(sc.personality[a]); });
    S_AXES.forEach(function (a) { bands[a] = band(sc.style[a]); });
    var pv = {}; P_AXES.forEach(function (a) { pv[a] = sc.personality[a]; });
    var sv = {}; S_AXES.forEach(function (a) { sv[a] = sc.style[a]; });
    var vc = sc.valuesCentered;
    var vTop = sorted(vc, V_AXES, true).slice(0, 3);
    var vLow = sorted(vc, V_AXES, false).slice(0, 2);
    var spread = vc[vTop[0]] - vc[vLow[0]];
    var flatValues = spread < 0.6;     // 価値観の差が小さい（どれも同じくらい大切）時は順位を断定しない
    var pStrong = strongest(pv, P_AXES);
    var sStrong = strongest(sv, S_AXES);
    var combos = COMBOS.filter(function (c) { return matchCombo(c, bands); });
    function pPhrase(a) { var bd = bands[a]; return hedge(bd) + P_TEXT[a][bd.b]; }
    function basisP(a) { return bLabel(a, bands[a]); }
    function sPhrase(a) { var bd = bands[a]; return bd.b === 'M' ? '' : hedge(bd) + S_TEXT[a][bd.b]; }
    var valuesBasis = flatValues ? ['価値観の重みが近い'] : vTop.map(function (v) { return '「' + VALUE_LABEL[v] + '」を重視'; });

    // 無料：短い個別紹介（タイプ＋最も強い性格の特徴＋最も重視する価値）
    var introVal = flatValues ? 'さまざまなものを偏りなく大切にする' : V_TEXT[vTop[0]] + 'を大切にする';
    var free = {
      intro: name + 'さんは、' + pPhrase(pStrong[0]) + '一方で、' + introVal + '傾向が考えられます。',
      basis: [basisP(pStrong[0])].concat(valuesBasis.slice(0, 1)),
    };

    var ch = {};
    // 人物像
    ch.portrait = [
      line(name + 'さんは、' + pPhrase(pStrong[0]) + '人です。また、' + pPhrase(pStrong[1]) + '傾向も考えられます。', [basisP(pStrong[0]), basisP(pStrong[1])]),
      line(flatValues ? '大切にしているものに大きな偏りはなく、場面に応じて優先するものを選ぶようです。' : '特に「' + VALUE_LABEL[vTop[0]] + '」と「' + VALUE_LABEL[vTop[1]] + '」を大切にしているようです。', valuesBasis.slice(0, 2)),
    ];
    if (combos[0]) ch.portrait.push(line('この組み合わせから、' + combos[0].text + '人柄がうかがえます。', Object.keys(combos[0].when).map(function (a) { return bLabel(a, bands[a]); })));
    // 性格傾向
    ch.traits = P_AXES.map(function (a) { return line(pPhrase(a) + '傾向が考えられます。', [basisP(a)]); });
    // 意思決定
    ch.decision = [];
    var dAgy = sPhrase('AGY'), dRef = sPhrase('REF'), dAut = sPhrase('AUT');
    if (dRef) ch.decision.push(line(dRef + '傾向があります。', [bLabel('REF', bands.REF)]));
    if (dAgy) ch.decision.push(line(dAgy + 'ことが多いようです。', [bLabel('AGY', bands.AGY)]));
    if (dAut) ch.decision.push(line(dAut + 'と考える傾向があります。', [bLabel('AUT', bands.AUT)]));
    ch.decision.push(line(bands.C.b === 'H' ? '決めた後は計画を立てて着実に進めるタイプと考えられます。' : bands.C.b === 'L' ? '決めた後も、状況に合わせて柔軟にやり方を変えていくようです。' : '状況に応じて、計画どおりに進めることも、柔軟に変えることもできるようです。', [basisP('C')]));
    // 価値観
    ch.values = flatValues
      ? [line('特定の価値に偏らず、どれもバランスよく大切にしているようです。何を優先するかは、場面や相手によって変わりそうです。', valuesBasis)]
      : vTop.map(function (v, i) { return line((i === 0 ? '最も大切にしているのは、' : i === 1 ? '次に、' : 'また、') + V_TEXT[v] + 'と考えられます。', ['「' + VALUE_LABEL[v] + '」を重視']); });
    // コミュニケーション
    ch.communication = [
      line(bands.E.b === 'H' ? '会話の中で考えを広げるのが得意で、気軽な声かけを歓迎する傾向があります。' : bands.E.b === 'L' ? '短いメッセージや、落ち着いたやり取りの方が心地よい傾向があります。' : '気軽な雑談も落ち着いたやり取りも、相手や場面に合わせられるようです。', [basisP('E')]),
      line(bands.A.b === 'H' ? '相手の気持ちを考えて言葉を選ぶため、遠慮して本音を控えることもありそうです。' : bands.A.b === 'L' ? '率直な言い方を好むため、はっきり伝えてもらう方が受け取りやすいようです。' : '気づかいと率直さを、場面に合わせて使い分けるようです。', [basisP('A')]),
    ];
    if (sPhrase('REL')) ch.communication.push(line(sPhrase('REL') + '傾向があります。', [bLabel('REL', bands.REL)]));
    // 心地よい交流
    ch.comfort = [
      line(bands.E.b === 'L' ? '少人数で、ゆっくり過ごせる時間が心地よいと考えられます。' : bands.E.b === 'H' ? 'みんなで賑やかに過ごす時間も楽しめるタイプと考えられます。' : '少人数でも大人数でも楽しめますが、相手との距離感を大切にするようです。', [basisP('E')]),
      line(flatValues ? '相手に合わせて楽しみ方を変えられるので、まずは本人の希望を聞いてみるのがおすすめです。' : V_HINT[vTop[0]] + 'と、心地よく感じてもらえるかもしれません。', valuesBasis.slice(0, 1)),
      line('ここに書いたのは傾向です。本人の希望は直接確認してください。', []),
    ];

    // 完全版
    ch.combination = combos.slice(0, 3).map(function (c) { return line(c.text + '傾向が考えられます。', Object.keys(c.when).map(function (a) { return bLabel(a, bands[a]); })); });
    if (!ch.combination.length) ch.combination = [line('特定の特徴が際立つというより、' + AXIS_LABEL[pStrong[0]] + 'と' + AXIS_LABEL[sStrong[0]] + 'を軸に、バランスよく振る舞うタイプと考えられます。', [basisP(pStrong[0]), bLabel(sStrong[0], bands[sStrong[0]])])];
    var ROLE = { AGY: '方針を示し、全体を前に進める役', REL: '全員の歩調を合わせ、つなぐ役', ROL: '任された持ち場を最後まで支える役', REF: '状況を整理し、作戦を考える役', AUT: '自分の判断で動き、別の角度から貢献する役' };
    var highS = sorted(sv, S_AXES, true).filter(function (a) { return bands[a].b !== 'L'; }).slice(0, 2);
    ch.role = highS.length
      ? highS.map(function (a, i) { return line((i === 0 ? 'マルチや共同作業では、' : 'また、') + ROLE[a] + 'を自然に担いやすいと考えられます。', [bLabel(a, bands[a])]); })
      : [line('決まった役割にこだわらず、その場で必要なことを引き受けるタイプと考えられます。', ['行動の傾向が控えめにそろっている'])];
    ch.mismatch = [];
    if (bands.REF.b === 'H') ch.mismatch.push(line('急に決めることを求められると、考える時間が足りないと感じるかもしれません。先に選択肢を伝えておくと話がまとまりやすいです。', [bLabel('REF', bands.REF)]));
    if (bands.REF.b === 'L') ch.mismatch.push(line('慎重に検討したい人とは、進む速さに差が出るかもしれません。動く前に一言確認し合うと、すれ違いを防ぎやすいです。', [bLabel('REF', bands.REF)]));
    if (bands.AUT.b === 'H') ch.mismatch.push(line('決めたことを一方的に伝えられると、窮屈に感じることがありそうです。提案の形で伝えると受け取ってもらいやすいです。', [bLabel('AUT', bands.AUT)]));
    if (bands.C.b === 'H' && bands.O.b !== 'L') ch.mismatch.push(line('予定の急な変更には戸惑うことがありそうです。変更は早めに、理由と一緒に伝えると安心してもらえます。', [basisP('C')]));
    if (bands.C.b === 'L') ch.mismatch.push(line('細かく決めた予定は負担に感じるかもしれません。大枠だけ決めて、あとはその場で相談するのがおすすめです。', [basisP('C')]));
    if (bands.E.b === 'L') ch.mismatch.push(line('返事に時間がかかっても、関心がないとは限りません。急かさずに待つと、丁寧な返事が届きやすいです。', [basisP('E')]));
    if (!ch.mismatch.length) ch.mismatch.push(line('大きなすれ違いが起きやすい特徴は目立ちません。違和感があれば、その場で言葉にして確かめ合うのがいちばんです。', ['際立った偏りが少ない']));
    ch.mismatch = ch.mismatch.slice(0, 3);
    var trustBasis = [];
    var trust = [];
    if (bands.ROL.b === 'H' || bands.C.b === 'H') { trust.push('約束を守ることや、続けて関わることを通じて信頼を築いていくタイプと考えられます。'); trustBasis.push(bands.ROL.b === 'H' ? bLabel('ROL', bands.ROL) : basisP('C')); }
    else trust.push('一緒に楽しい時間を過ごす中で、自然と信頼が育っていくタイプと考えられます。');
    if (!flatValues && ['BE', 'CO', 'SE', 'TR'].indexOf(vTop[0]) >= 0) { trust.push(V_TEXT[vTop[0]] + 'を大切にしているので、そこを尊重してもらえると安心できるようです。'); trustBasis.push('「' + VALUE_LABEL[vTop[0]] + '」を重視'); }
    else if (!flatValues) { trust.push(V_TEXT[vTop[0]] + 'を大切にしているので、それを一緒に楽しめる相手に心を開きやすいようです。'); trustBasis.push('「' + VALUE_LABEL[vTop[0]] + '」を重視'); }
    ch.trust = [line(trust.join(''), trustBasis)];
    ch.grow = (combos.length ? [line(combos[0].tip + 'でしょう。', Object.keys(combos[0].when).map(function (a) { return bLabel(a, bands[a]); }))] : [])
      .concat(flatValues ? [] : [line(V_HINT[vTop[1]] + 'のも、関係を育てるきっかけになりそうです。', ['「' + VALUE_LABEL[vTop[1]] + '」を重視'])])
      .concat([line('相手を知るための手がかりとして使い、本人の言葉をいちばん大切にしてください。', [])]);

    function pack(list) { return list.map(function (c) { return { id: c.id, title: c.title, lines: ch[c.id] }; }); }
    return {
      ok: true,
      ruleVersion: RULE_VERSION,
      diagnosisVersion: rec.diagnosisVersion,
      typeCode: rec.typeCode, typeName: rec.typeName || '',
      free: free,
      detail: pack(CHAPTERS.detail),
      deep: pack(CHAPTERS.deep),
    };
  }

  // 検索・相性に使う粗い特徴（数値ではなく帯と価値の順位だけ。本人が「検索・相性への利用」を許可した人のみ作る）
  function features(rec) {
    if (checkInput(rec)) return null;
    var sc = rec.scores, out = { bands: {}, valuesTop: sorted(sc.valuesCentered, V_AXES, true).slice(0, 3), valuesLow: sorted(sc.valuesCentered, V_AXES, false).slice(0, 2) };
    P_AXES.forEach(function (a) { out.bands[a] = band(sc.personality[a]).b; });
    S_AXES.forEach(function (a) { out.bands[a] = band(sc.style[a]).b; });
    return out;
  }

  // ---------- 公開プロフィールの「傾向の指標」（両極・5段階） ----------
  //   既存の採点（js/eti_v2_engine.js）が出す値だけを使う：性格（O・C・E・A の display 0〜100）、行動（STYLE の display 0〜100）。
  //   N（情緒の揺れ）は優劣に見えやすいので使わない。VALUES は順位の言葉だけ（棒にしない）。
  //   出すのは 1〜5 の段階だけ。数値・生回答は出さない。左右どちらも長所として書く（高い＝良い、にしない）。
  var PARAMS = [
    { key: 'E', left: 'ひとりの時間', right: 'にぎやかな場', from: 'Big Five：外向性（E）' },
    { key: 'O', left: '慣れたやり方', right: '新しい発想', from: 'Big Five：開放性（O）' },
    { key: 'C', left: 'その場で決める', right: '計画して進む', from: 'Big Five：誠実性（C）' },
    { key: 'A', left: '率直に伝える', right: '相手に合わせる', from: 'Big Five：協調性（A）' },
    { key: 'LEAD', left: '歩調を合わせる', right: '先頭に立つ', from: 'STYLE：主導性（AGY）−歩調合わせ（REL）' },
    { key: 'THINK', left: 'まず動く', right: 'じっくり考える', from: 'STYLE：熟考（REF）' },
    { key: 'OWN', left: '役割に沿う', right: '自分のやり方', from: 'STYLE：自律（AUT）−役割への責任感（ROL）' },
  ];
  function lv(v) { return v < 30 ? 1 : v < 45 ? 2 : v <= 55 ? 3 : v <= 70 ? 4 : 5; }
  function lvDiff(d) { return d < -20 ? 1 : d < -7 ? 2 : d <= 7 ? 3 : d <= 20 ? 4 : 5; }
  function params(rec) {
    if (checkInput(rec)) return null;
    var P = rec.scores.personality, S = rec.scores.style, out = {};
    ['E', 'O', 'C', 'A'].forEach(function (k) { if (typeof P[k] === 'number') out[k] = lv(P[k]); });
    if (typeof S.AGY === 'number' && typeof S.REL === 'number') out.LEAD = lvDiff(S.AGY - S.REL);
    if (typeof S.REF === 'number') out.THINK = lv(S.REF);
    if (typeof S.AUT === 'number' && typeof S.ROL === 'number') out.OWN = lvDiff(S.AUT - S.ROL);
    return out;
  }

  return { RULE_VERSION: RULE_VERSION, SUPPORTED_DIAGNOSIS: SUPPORTED_DIAGNOSIS, CHAPTERS: CHAPTERS, AXIS_LABEL: AXIS_LABEL, VALUE_LABEL: VALUE_LABEL, P_AXES: P_AXES, S_AXES: S_AXES, V_AXES: V_AXES, checkInput: checkInput, build: build, features: features, PARAMS: PARAMS, params: params };
});

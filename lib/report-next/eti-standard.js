// lib/report-next/eti-standard.js — 元素診断 解析レポート（新しい紙面）の本文を、1件の診断結果から作る。
//   ・ETI-MIRROR-2.2.0（124人）の記録だけ。2.1.0 の記録・発行済みのレポートは、今までの表示のまま（ここへは来ない）
//   ・点数・順位・人物は正本エンジン（完全解析と同じ calculateResult）の値だけを使い、ここでは採点しない
//   ・「型の説明」（資料の文）と「本人の点の読み」（帯で選ぶ文）を分ける。型の特徴を、本人の点として書かない
//   ・同じ入力からは、いつも同じ本文になる
'use strict';
const { calculateResult } = require('../../api/_complete/rc1/src/calculate-result');
const { loadEngine, LATEST_MIRROR, EXPECTED_VERSIONS, CHARACTER_MODELS } = require('../../api/_complete/rc1/src/engine');
const { loadContent } = require('../../api/_complete/rc1/src/content-store');
const { TYPE_NAME, ELEMENT_CODE, WEAPON_CODE, NATION_CODE } = require('../../api/_complete/rc1/src/build-claims');

const VERSION = 'ETI-STANDARD-NEXT-1.0.0';
const P = ['O', 'C', 'E', 'A', 'N'], S = ['REL', 'AUT', 'AGY', 'ROL', 'REF'], V = ['SD', 'ST', 'HE', 'AC', 'PO', 'SE', 'CO', 'TR', 'BE', 'UN'];
const NAME = { O: '開放性', C: '誠実性', E: '外向性', A: '協調性', N: '神経症傾向', REL: '調和', AUT: '自律', AGY: '推進', ROL: '完遂', REF: '熟考', SD: '自己志向', ST: '刺激', HE: '快楽', AC: '達成', PO: '権力', SE: '安全', CO: '同調', TR: '伝統', BE: '博愛', UN: '普遍主義' };
const IC = { el: { 炎: 'pyro', 水: 'hydro', 氷: 'cryo', 雷: 'electro', 風: 'anemo', 岩: 'geo', 草: 'dendro' }, wp: { 片手剣: 'sword', 両手剣: 'claymore', 長柄: 'polearm', 弓: 'bow', 法器: 'catalyst' }, rg: { モンド: 'mondstadt', 璃月: 'liyue', 稲妻: 'inazuma', スメール: 'sumeru', フォンテーヌ: 'fontaine', ナタ: 'natlan', スネージナヤ: 'snezhnaya', ナドクライ: 'nod-krai' } };
const icon = (k, n) => `${k}:${IC[k][n]}`;
const HI = 60, LO = 40; // 画面の「はっきり・中間・控えめ」と同じ帯
const band = (v) => (v >= HI ? 'hi' : v <= LO ? 'lo' : 'mid');
const BAND_JA = { hi: 'はっきり', mid: '中間', lo: '控えめ' };
const KANJI = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
const bare = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/。$/, '');
const uni = (s) => s.replaceAll('自己方向', '自己志向').replaceAll('情動反応性', '神経症傾向');

// 行動5軸：強みが表れる場面と、行き過ぎた場合（帯ごと）
const SCENE = {
  REL: { hi: ['希望をすり合わせる', '自分の希望が後回し'], mid: ['相手を見て合わせ方を選ぶ', '合わせるか迷う'], lo: ['決めた手順を保つ', 'ずれに気づきにくい'] },
  AUT: { hi: ['自分の判断で決める', '相談が遅れる'], mid: ['一人と共同を使い分ける', '誰が決めるか曖昧になる'], lo: ['周りと一緒に決める', '賛同がないと動けない'] },
  AGY: { hi: ['方針を先に示す', '人の意見を待てない'], mid: ['役割を切り替える', '着手を迷う'], lo: ['決める人を支える', '意見を出しそびれる'] },
  ROL: { hi: ['最後まで受け持つ', '担当が増え続ける'], mid: ['続け方を見直す', '区切りが曖昧になる'], lo: ['状況に応じて手を離す', '途中の仕事が残る'] },
  REF: { hi: ['先に整理して伝える', '準備が終わらない'], mid: ['考えることと試すことを往復する', '整理の深さに迷う'], lo: ['動きながら確かめる', '確認が追いつかない'] }
};
const PDEF = { O: '新しい考えや、答えの決まらない問いへの関心。', C: '計画を立て、順序を守って仕上げる傾向。', E: '人との交流や刺激から、活力を得る傾向。', A: '相手への配慮と、協力のしやすさ。', N: '変化や緊張に対する、感情の動きやすさ。' };
const PMID = { O: '新しい見方を取り入れることと、慣れた方法を使うことの、どちらにも寄りすぎない位置です。', C: '計画を立てて進めることも、状況を見て変えることもある、という読み方になります。', E: '人と過ごす時間と一人の時間の、どちらからも力を得られる位置です。', A: '相手に合わせることも、自分の考えを通すこともある位置です。', N: '変化や緊張への反応は、強すぎも弱すぎもしない位置です。ストレスに強い・弱いという意味ではありません。' };
const SMID = { REL: '相手に合わせる場面と、自分のやり方で進める場面の両方があります。', AUT: '自分で決めることも、周りと決めることも、場面によって選ばれやすいところです。', AGY: '先に立つか、任せるかは、相手や役割によって変わりやすいところです。', ROL: '最後まで受け持つか、途中で手を離すかは、役割の中身によって変わりやすいところです。', REF: '先に整理することも、動きながら確かめることもあります。' };

const list = (a) => a.length < 2 ? a.join('') : a.slice(0, -1).join('・') + 'と' + a[a.length - 1];
// 同じ点の軸をまとめる（高い順）
function groups(keys, X) { const m = new Map(); keys.forEach((k) => { const v = X[k]; if (!m.has(v)) m.set(v, []); m.get(v).push(k); }); return [...m.entries()].sort((a, b) => b[0] - a[0]).map(([v, ks]) => ({ v, ks })); }
const names = (ks) => list(ks.map((k) => NAME[k]));
const at = (ks, X) => (ks.length > 1 ? `${names(ks)}が、ともに${X[ks[0]]}点` : `${NAME[ks[0]]}が${X[ks[0]]}点`);

function resultFor({ answers, diagnosedAt }) {
  const iso = '2026-01-01T00:00:00+09:00'; // 本文に日時は使わない（日付は表紙だけ。diagnosedAt から作る）
  return calculateResult({ session_id: 'report-next', display_name: 'あなた', diagnosed_at: iso, generated_at: iso, answers, mentor_goal: null,
    versions: { ...EXPECTED_VERSIONS, mirror: LATEST_MIRROR, characters: CHARACTER_MODELS[LATEST_MIRROR].characters } });
}

// who：読む人が本人でない時の呼び名（会員の解析レポート。例「ぼたんさん」）。本文の「あなた」を、すべてこの呼び名に替える
function build({ answers, diagnosedAt = null, who = '' }) {
  const eng = loadEngine(), K = loadContent(), R = resultFor({ answers, diagnosedAt });
  const AXD = K.axes.axes, X = { ...R.axes.personality, ...R.axes.style, ...R.axes.values }, VC = R.values_centered;
  const byKey = (items, key) => (Array.isArray(items) ? items : Object.values(items)).find((x) => x.key === key || x.display_name === key);
  const E0 = R.rankings.element[0], W0 = R.rankings.weapon[0], N0 = R.rankings.nation[0];
  const el = byKey(K.elements.items, E0.key), wp = byKey(K.weapons.items, W0.key), na = byKey(K.nations.items, N0.key);
  const pairOf = (d, a, b) => (Array.isArray(d.items) ? d.items : Object.values(d.items)).find((x) => x.a === a && (x.b === b || x.b === b.replace('ナドクライ', 'ナド・クライ')));
  const EW = pairOf(K.pairEW, E0.key, W0.key), WN = pairOf(K.pairWN, W0.key, N0.key), EN = pairOf(K.pairEN, E0.key, N0.key);
  if (!el || !wp || !na || !EW || !WN || !EN) throw new Error('report_next_content_missing');

  const h = (x) => ({ t: 'h', x }), p = (x) => ({ t: 'p', x }), u = (x) => ({ t: 'u', x }), nb = (x, k) => ({ t: 'nb', x, k }), kv = (items) => ({ t: 'kv', items });
  const two = (a, x, b, y) => ({ t: 'two6', items: [[a, x], [b, y]] });
  const face = (s, t, en, blocks) => ({ s, t, en, blocks });
  const item = (n, label, sub, tone, ...faces) => ({ n, id: 'c' + n, group: '', label, sub, tone, faces });

  // 本人の点の読み（帯で選ぶ）
  const say = (k) => { const b = band(X[k]); return b === 'mid' ? (PMID[k] || SMID[k] || `${AXD[k].lo_pole.replace(/側$/, '')}にも、${AXD[k].hi_pole.replace(/側$/, '')}にも寄りきらない位置です。`) : `${AXD[k][b === 'hi' ? 'hi_reading' : 'lo_reading']}と読めます。`; };
  // 型の目印になる軸と、本人の点の向きがそろうか
  const marks = (cat) => cat.core_axes.map(({ axis, dir }) => { const v = X[axis], b = band(v), want = dir === 'high' ? 'hi' : 'lo'; return { axis, dir, v, fit: b === want ? 'fit' : b === 'mid' ? 'mid' : 'off' }; });
  const markText = (cat, name) => { const m = marks(cat), word = (x) => `${NAME[x.axis]}の${x.dir === 'high' ? '高さ' : '控えめさ'}`;
    const by = { fit: m.filter((x) => x.fit === 'fit'), mid: m.filter((x) => x.fit === 'mid'), off: m.filter((x) => x.fit === 'off') }, out = [`${name}の型の目印は、${m.map(word).join('、')}です。`];
    const pts = (L) => list(L.map((x) => `${NAME[x.axis]}${x.v}点`));
    if (by.fit.length) out.push(`あなたの${pts(by.fit)}は、この目印と同じ向きに、はっきり表れています。`);
    if (by.mid.length) out.push(`${by.fit.length ? '' : 'あなたの'}${pts(by.mid)}は中間の範囲で、型の説明ほど強い偏りではありません。`);
    if (by.off.length) out.push(`${by.fit.length || by.mid.length ? '' : 'あなたの'}${pts(by.off)}は、型の目印とは逆の向きです。${name}に最も近いのは、ほかの軸も合わせた全体の形によるものです。`);
    return out.join(''); };
  const pick = (keys, n, first) => { const f = first.filter((k) => keys.includes(k)); const rest = keys.filter((k) => !f.includes(k)).sort((a, b) => Math.abs(X[b] - 50) - Math.abs(X[a] - 50) || keys.indexOf(a) - keys.indexOf(b)); return keys.filter((k) => [...f, ...rest].slice(0, n).includes(k)); };

  const pGroups = groups(P, X), sGroups = groups(S, X), vGroups = groups(V, X);
  const allMid = (keys) => keys.every((k) => band(X[k]) === 'mid');
  const bandLine = (keys, unit) => { const by = { hi: keys.filter((k) => band(X[k]) === 'hi'), mid: keys.filter((k) => band(X[k]) === 'mid'), lo: keys.filter((k) => band(X[k]) === 'lo') };
    if (by.mid.length === keys.length) return `${unit}とも、中間の範囲です。`;
    return ['hi', 'mid', 'lo'].filter((b) => by[b].length).map((b) => `${names(by[b])}は${BAND_JA[b]}`).join('、') + 'の範囲です。'; };

  // ---- 1章：土台
  const e0 = el.core_axes[0].axis, w0 = wp.core_axes[0].axis;
  const pRing = pick(P, 4, el.core_axes.map((x) => x.axis)), sRing = pick(S, 4, wp.core_axes.map((x) => x.axis)), sLeft = S.filter((k) => !sRing.includes(k))[0];
  const topP = pGroups[0], lowP = pGroups[pGroups.length - 1], topS = sGroups[0], lowS = sGroups[sGroups.length - 1];
  const c1 = item(1, 'あなたの土台', `${E0.name} × ${W0.name}`, 'per',
    face('overview', 'あなたの土台', 'ELEMENTAL RESONANCE', [
      { t: 'reso', a: { icon: icon('el', E0.key), n: `${E0.name}の気質`, s: el.short_theme }, b: { icon: icon('wp', W0.key), n: `${W0.name}の行動`, s: wp.short_theme } },
      h(bare(EW.summary)), p(`${bare(el.intro)}。${bare(wp.intro)}。`),
      { t: 'ax', keys: [e0, w0], card: '二つの型の目印になる特性' },
      p(EW.together), p(EW.tension),
      u('図は、気質と行動の関係を示したものです。二つの点は別々の軸なので、差し引きはしません。')]),
    face('temperament', `${E0.name}の気質を読み解く`, 'PERSONALITY', [
      { t: 'rings', keys: pRing }, u(`各0〜100点。環は本人の得点です。${bandLine(pRing, '四つ')}`),
      h(`${E0.name}に最も近い理由`), p(markText(el, E0.name)),
      two('強みが表れる場面', `${bare(el.natural_strength)}。${bare(el.fitting_contexts)}で生きやすい力です。`, '負担になる条件', el.overuse_signs),
      nb(el.misread, '誤解されやすい点'),
      h('あなたの点で読むと'), kv(pRing.map((k) => [`${NAME[k]}　${X[k]}点`, say(k)])),
      u('全5因子の位置と、両端の意味は第4章に掲載しています。')]),
    face('style', `${W0.name}の行動を読み解く`, 'STYLE', [
      { t: 'rings', keys: sRing }, u('行動5軸のうち、4軸を抜粋しました。各0〜100点です。'),
      h(`${W0.name}に最も近い理由`), p(markText(wp, W0.name)),
      { t: 'tbl', head: ['着目点', '強みが表れる場面', '行き過ぎた場合'], rows: sRing.map((k) => [NAME[k], ...SCENE[k][band(X[k])]]) },
      nb(wp.misread, '誤解されやすい点'),
      kv([['まわりからの見え方', wp.outside_view], ['力を生かす置き方', wp.optimal_use]]),
      u(`残る1軸「${NAME[sLeft]}」を含む全5軸は、第3章の行動スタイルで確認できます。`)]));

  // ---- 2章：国家と価値観
  const nTop = R.rankings.nation.slice(0, 4), gap = nTop[0].display - nTop[1].display, tie = nTop.slice(1).filter((x) => x.display === nTop[1].display);
  const near = nTop.slice(1).filter((x) => nTop[0].display - x.display <= 3);
  const flat = R.values_flat || vGroups[0].v - vGroups[vGroups.length - 1].v <= 8;
  const vHi = vGroups[0], vHi2 = vGroups[1], vLo = vGroups[vGroups.length - 1];
  const vRead = (ks, side) => ks.slice(0, 3).map((k) => `${NAME[k]}は、${bare(AXD[k].definition).replace(/ことを重んじる価値$|を重んじる価値$/, '')}${/ことを重んじる価値/.test(AXD[k].definition) ? 'こと' : ''}を${side}価値です。`).join('');
  const valueBlocks = flat
    ? [h('大きな偏りのない並び'), p(`最も高い${names(vHi.ks)}が${vHi.v}点、最も低い${names(vLo.ks)}が${vLo.v}点で、10の価値観の差は小さめです。どれか一つを、いつも優先する回答ではありません。`), p('何を選ぶかは、相手や場面、その時に守りたいものによって変わりやすいと読めます。国家の順位も、小さな差で決まっています。')]
    : [h(vHi.ks.length > 1 ? `並んで高い${names(vHi.ks.slice(0, 3))}` : `最も高い${NAME[vHi.ks[0]]}`), p(`${at(vHi.ks, X)}で、10の中で最も高い位置です。${vRead(vHi.ks, '重く置く')}`),
      ...(vHi2 && vHi2.v > vLo.v ? [h(`次に高い${names(vHi2.ks.slice(0, 3))}`), p(`${at(vHi2.ks, X)}で続きます。${vRead(vHi2.ks, '重く置く')}${vHi.v - vHi2.v <= 3 ? '首位との差は小さく、同じくらいの重さと読めます。' : ''}`)] : []),
      h(`控えめに表れた${names(vLo.ks.slice(0, 3))}`), p(`${at(vLo.ks, X)}で、10の中では最も低い位置です。${band(vLo.v) === 'lo' ? '選ぶ理由の中心には、なりにくいところです。' : '点は中間の範囲なので、軽く見ているという意味ではありません。ほかの価値のほうが、先に選ばれやすいという読み方です。'}`)];
  const c2 = item(2, '国家と価値観', `${N0.name}と10の価値観`, 'val',
    face('nation', '国家との近さ', 'NATION PROFILE', [
      { t: 'rk', set: 'na', cut: 4, lead: 1, of: '8か国', items: nTop.map((x) => ({ n: x.name, s: byKey(K.nations.items, x.key).short_theme, v: x.display, icon: icon('rg', x.key) })) },
      u(`各0〜100点。${tie.length > 1 ? `${tie.map((x) => x.name).join('・')}は、表示が同じ${nTop[1].display}点です。` : '点は、10の価値観の並び方の近さです。'}`),
      h(na.short_theme.split('・').join('と')), p(`${bare(na.intro)}。`), p(markText(na, N0.name)),
      nb(near.length ? `首位と${near.map((x) => x.name).join('・')}との差は、${near.length === 1 ? '' : '最大でも'}${nTop[0].display - near[near.length - 1].display}点です。僅差のため、これらの国が表す価値観にも共通点があります。` : `次の${nTop[1].name}との差は${gap}点です。${N0.name}の並びとの近さが、比較的はっきり表れています。`, '順位の読み方'),
      kv(nTop.map((x) => [x.name, byKey(K.nations.items, x.key).one_liner])),
      kv([['まわりからの見え方', na.outside_view], ['力を生かす置き方', na.optimal_use]]),
      u('国の点は、10の価値観の並び方と、それぞれの国の型との近さです。国の優劣ではありません。')]),
    face('values', '10の価値観', 'TEN BASIC VALUES', [{ t: 'rad', keys: V }, u('各0〜100点。それぞれの価値を重視する度合いです。'), ...valueBlocks,
      ...(X.CO !== undefined && E0.key === '水' && W0.key === '片手剣' ? [nb(`同調は${X.CO}点。タイプ名の「同調者」とは別の言葉で、規範を重んじる度合いを示す値です。`)] : []),
      u('同じ点の項目に、順位の差はありません。')]));

  // ---- 3章：行動スタイル
  const mids = S.filter((k) => band(X[k]) === 'mid' && !topS.ks.includes(k) && !lowS.ks.includes(k));
  const others = S.filter((k) => band(X[k]) !== 'mid' && !topS.ks.includes(k) && !lowS.ks.includes(k));
  const c3 = item(3, '行動スタイル', '5つの行動軸', 'sty', face('style', '行動スタイル', 'BEHAVIORAL STYLE', [
    { t: 'ax', keys: S, dot: 1, ends: 1 }, u('各0〜100点。両端の言葉は良し悪しではなく、行動の向きを表します。帯は中間（41〜59点）です。'),
    ...(sGroups.length === 1 ? [h('五つが同じ高さで並ぶ'), p(`五つとも${topS.v}点です。得意な動き方が一つに決まらず、相手や役割によって使い分けやすい回答です。`)] : [
      h(`${names(topS.ks)}が最も高い`), p(`${at(topS.ks, X)}です。${topS.ks.map(say).join('')}`),
      ...(others.length ? [h(`${names(others)}`), p(others.map((k) => `${NAME[k]}は${X[k]}点。${say(k)}`).join(''))] : []),
      h(`最も低い${names(lowS.ks)}`), p(`${at(lowS.ks, X)}です。${lowS.ks.map(say).join('')}${band(lowS.v) === 'lo' ? '点が低いことは、能力が足りないという意味ではありません。' : ''}`),
      ...(mids.length ? [h('場面で変わるところ'), p(`${names(mids)}は中間の範囲です。${mids.map((k) => SMID[k]).join('')}`)] : [])]),
    { t: 'fold', k: '場面で見る表れ方', blocks: [kv([[`${E0.name} × ${W0.name}`, EW.scene_templates[0]], [W0.name, wp.scene_templates[wp.scene_templates.length - 1]], ['力を使わずにいると', wp.underuse_signs]]), u('型の説明に沿った例です。あなたが必ずそうする、という意味ではありません。')] }]));

  // ---- 4章：気質のデータ
  const pSpread = topP.v - lowP.v;
  const c4 = item(4, '気質のデータ', '5つの因子', 'per', face('bigfive', '気質のデータ', 'BIG FIVE', [
    { t: 'ax', keys: P, dot: 1, ends: 1, d: PDEF }, u(`各0〜100点。帯は中間（41〜59点）です。${allMid(P) ? '五つとも、この帯の中にあります。' : ''}`),
    ...(pGroups.length === 1 ? [h('五つが同じ高さで並ぶ'), p(`五つとも${topP.v}点です。一つの傾向が目立つのではなく、場面によって表れ方が変わりやすい回答です。`)] : [
      h(`${names(topP.ks)}が最も高い`), p(`${at(topP.ks, X)}です。${topP.ks.map(say).join('')}`),
      h(`最も低い${names(lowP.ks)}`), p(`${at(lowP.ks, X)}です。${lowP.ks.map(say).join('')}`),
      p(pSpread <= 15 ? `五つの差は最大で${pSpread}点と小さめです。強い個性として断定できるほどの偏りではありません。` : `五つの差は最大で${pSpread}点です。高い側と低い側の両方を合わせて見ると、あなたらしさをつかみやすくなります。`)]),
    nb(`型の名前「${E0.name}」は、この五つの組み合わせがどの型に近いかを表しています。一つの因子だけで選ばれた、という意味ではありません。`),
    u('点は人の中での順位ではありません。感情の安定や、ストレスへの強さを保証するものでもありません。')]));

  // ---- 5章：近しい人物像（選ばれた人物が先頭。続けて一致度の高い順）
  const C = eng.CHARS_BY_MIRROR[LATEST_MIRROR], sel = R.mirror.selected.canonicalIndex, rows = R.mirror.top10;
  const people = [rows.find((x) => x.canonicalIndex === sel), ...rows.filter((x) => x.canonicalIndex !== sel)].filter(Boolean).slice(0, 4);
  const cid = charIds(C);
  const comp = (c) => { const cv = c.values, m = V.reduce((a, k) => a + cv[k], 0) / 10; return [...P.map((k) => [k, c.personality[k], X[k]]), ...S.map((k) => [k, c.style[k], X[k]]), ...V.map((k) => [k, cv[k] - m, VC[k]])].map(([k, a, b]) => ({ k, a, b, d: a - b, val: V.includes(k) })); };
  const lean = (r, v) => (r.val ? (v >= 8 ? 'hi' : v <= -8 ? 'lo' : 'mid') : band(Math.round(v)));
  const personRows = (x) => { const c = C[x.canonicalIndex], L = comp(c), same = L.filter((r) => lean(r, r.a) === lean(r, r.b) && lean(r, r.a) !== 'mid').sort((a, b) => Math.min(Math.abs(b.val ? b.b : b.b - 50), 40) - Math.min(Math.abs(a.val ? a.b : a.b - 50), 40) || Math.abs(a.d) - Math.abs(b.d));
    const nearL = (same.length >= 2 ? same : [...same, ...L.filter((r) => !same.includes(r)).sort((a, b) => Math.abs(a.d) - Math.abs(b.d))]).slice(0, 2), far = L.filter((r) => !nearL.includes(r)).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
    const nearText = nearL.map((r) => { const b = lean(r, r.b); return same.includes(r) ? `${bare(AXD[r.k][b])}点` : `${NAME[r.k]}の${r.val ? '重み' : '高さ'}`; });
    const type = [x.element === E0.key ? `元素も同じ${E0.name}` : '', x.weapon === W0.key ? `武器種も同じ${W0.name}` : ''].filter(Boolean);
    const line = K.chars.tags, tg = x.basis_tags.filter((t) => line[t]);
    const who = tg.length > 1 ? `${line[tg[0]].te}、${line[tg[1]].end}人物として描かれています。` : tg.length ? `${line[tg[0]].end}人物として描かれています。` : '';
    return [['人物', who], ['近いところ', `${nearText.join('と、')}が近い人物です。${type.length ? type.join('、') + 'です。' : ''}`],
      ['違うところ', `${NAME[far.k]}は、${far.d > 0 ? x.name : 'あなた'}のほうが${far.val ? '重く置いています' : '高めです'}。${{ hi: `${x.name}は、${bare(AXD[far.k].hi)}側です。`, lo: `${x.name}は、${bare(AXD[far.k].lo)}側です。`, mid: `${x.name}は、どちらにも寄りすぎない位置です。` }[lean(far, far.a)]}`]].filter((r) => r[1]); };
  const items5 = people.map((x, i) => ({ id: cid[x.canonicalIndex], name: x.name, v: x.display, rank: i + 1, meta: [x.element, x.weapon, x.region].filter(Boolean), rows: personRows(x), st: ['気質だけの近さ', `${Math.round(x.pSim * 100)}%`, '5つの特性で比較'] }));
  const sameV = items5.slice(1).filter((x) => x.v === items5[0].v).length, chosenLower = rows[0].canonicalIndex !== sel;
  const c5 = item(5, '近しい人物像', '20軸で比べた4人', 'near', face('people', '近しい人物像', 'CHARACTER MATCH', [
    { t: 'ppl', sys: 'eti', unit: '総合一致度', of: `${C.length}人中`, items: items5 },
    h('一致度の読み方'), p(`総合一致度は、気質・行動・価値観の近さを、4対3対3の割合で合わせた値です。元素・武器・国が同じかどうかは、計算に入っていません。${items5[0].name}の${items5[0].v}%と、気質だけを比べた${items5[0].st[1]}は、比べた範囲の違う別の数字です。`),
    ...(chosenLower ? [nb(`一人目の${items5[0].name}は、診断結果の「あなたに近い人物」です。僅差のときは、数字の順だけでなく、性格の形の近さも合わせて選んでいます。`, '一人目について')] : sameV ? [nb(`一人目と表示が同じ人物が、ほかに${sameV}人います。順番は、丸める前の値で決めています。`)] : [nb(`一人目と四人目の差は${items5[0].v - items5[3].v}ポイントです。${items5[0].v - items5[3].v <= 3 ? '順番に大きな意味はありません。' : '数字が近い人物どうしは、順番より、重なる所と違う所を見比べてください。'}`)]),
    u('%は、同じ人物である確率ではありません。人物の物語や運命を、あなたに重ねるものでもありません。')]));

  // ---- 6章：総括
  const threeP = pGroups.length === 1 ? `五つとも${topP.v}点で、偏りの小さい気質。` : `高いのは${names(topP.ks)}の${topP.v}点、低いのは${names(lowP.ks)}の${lowP.v}点。`;
  const threeS = sGroups.length === 1 ? `五つとも${topS.v}点で、使い分けやすい行動。` : `高いのは${names(topS.ks)}の${topS.v}点、低いのは${names(lowS.ks)}の${lowS.v}点。`;
  const threeV = vGroups.length === 1 ? `十とも${vHi.v}点で、偏りの小さい価値観。` : `高いのは${names(vHi.ks.slice(0, 3))}の${vHi.v}点、低いのは${names(vLo.ks.slice(0, 3))}の${vLo.v}点。`;
  const sum = `${E0.name} × ${W0.name} × ${N0.name}。${bare(EW.summary)}。${bare(WN.summary)}。`;
  const c6 = item(6, '総括', '気質・行動・価値観', 'goal', face('summary', '総括', 'SUMMARY', [
    { t: 'tri', items: [{ icon: icon('el', E0.key), k: E0.name, r: '気質' }, { icon: icon('wp', W0.key), k: W0.name, r: '行動' }, { icon: icon('rg', N0.key), k: N0.name, r: '価値観' }] },
    { t: 'three', items: [{ tone: 'per', k: '気質', x: threeP, to: 'c4' }, { tone: 'sty', k: '行動', x: threeS, to: 'c3' }, { tone: 'val', k: '価値観', x: threeV, to: 'c2' }] },
    h(bare(EN.summary)), p(EN.together), h(bare(WN.summary)), p(WN.together),
    two('支え合うとき', EN.works_when, 'ぶつかるとき', WN.friction_when),
    { t: 'copy', k: '自分の結果の要約', x: sum, label: '要約をコピー' },
    u('ETI独自の設問による、自己理解のための読み物です。医療診断ではなく、能力や将来を示すものでもありません。')]));

  const cover = { n: 0, id: 'cover', group: '', label: '表紙', sub: '型名と組み合わせ', tone: 'per', faces: [{ s: 'cover', t: '表紙', cover: 1, blocks: [] }] };
  const pages = JSON.parse(uni(JSON.stringify([cover, c1, c2, c3, c4, c5, c6])));
  return named(who, { version: VERSION, product: 'eti-standard', pages, people: {},
    scores: X, record: { name: TYPE_NAME[E0.key][W0.key], code: `${ELEMENT_CODE[E0.key]}${WEAPON_CODE[W0.key]}-${NATION_CODE[N0.key]}`, parts: `${E0.name} × ${W0.name}`, full: `${E0.name} × ${W0.name} × ${N0.name}`, icon: icon('el', E0.key), mate: items5[0].id, date: jstDate(diagnosedAt) } });
}
function named(who, o) {
  if (!who) return o;
  const f = (x) => typeof x === 'string' ? x.split('あなた').join(who).split('自分の結果').join(who + 'の結果') : Array.isArray(x) ? x.map(f) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, f(v)])) : x;
  return Object.assign(f(o), { who });
}
function jstDate(iso) { const t = iso ? Date.parse(iso) : NaN; if (!Number.isFinite(t)) return ''; const d = new Date(t + 9 * 3600e3); return `${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${String(d.getUTCDate()).padStart(2, '0')}`; }

// 人物の名前 → 画像の安定ID（reader-chars.json は画面と共通の対応表）。無い人物があれば作らない
let ids = null;
function charIds(C) { if (!ids) { const m = require('./reader-chars.json'); ids = C.map((c) => { const id = m[c.name]; if (!id) throw new Error('report_next_character_missing'); return id; }); } return ids; }

// 診断コード（接頭辞なし・ETI-2.0）から作る。復号できなければ例外（呼び出し側は今までの表示に戻す）
function buildFromCode(code, diagnosedAt, who) {
  const { E, Q } = loadEngine(), answers = E.decodeAnswersV2(code, Q);
  if (!answers || E.encodeAnswersV2(answers, Q) !== code) throw new Error('report_next_code_invalid');
  return build({ answers, diagnosedAt, who });
}

module.exports = { build, buildFromCode, VERSION, MIRROR: LATEST_MIRROR };

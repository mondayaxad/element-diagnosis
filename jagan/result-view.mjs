// jagan/result-view.mjs — 邪眼診断の結果ページ（HTML 文字列を返す純粋な関数。ブラウザとテストで共通）。
//   ・数値は computeDiagnosis の結果だけから作る。例示の人物名・数値で穴埋めしない。
//   ・無料で出さないもの：12特性の得点・2位以下の人物。章の入口（鍵の行）は、解析レポートの実在の章だけを指す。
//   ・低い反応を「強い」と書かない（60以上・40以下の区切りは解析レポートと同じ bandOf）。
import { explainCharacter } from './engine/runtime.mjs';
import { ELEMENT_NAME, ELEMENT_COLOR, ISOU_COLOR, ELEMENT_TEXT, ISOU_TEXT, ISOU_SHORT, ISOU_SCENE, ELEMENT_STORY, GROUPS, FATUI_PAIR, CHARACTER_COPY, TRAIT_BAND, TRAIT_COPY, bandOf } from './site-copy.mjs';
import { esc, dipperLensListHtml, dipperContentsHtml } from './view.mjs';

const flag = (k) => !(globalThis.JaganFlags && globalThis.JaganFlags[k] === false);
const labelOf = (bundle, id) => (bundle.items.traits.find((t) => t.id === id) || {}).label || id;
// 画像（装飾。隣に必ず名前を書くので alt は空）。kind：elements・aspects・fatui（平面）・crystal（結晶）
export function mark(kind, id, size, cls = '') {
  if (!flag('marks') || !id) return '';
  return `<img class="jr-mk ${cls}" src="/assets/jagan/${kind}/${esc(id)}.webp" width="${size}" height="${size}" alt="" decoding="async">`;
}
export function fatuiName(id, name) {
  const [a, b] = FATUI_PAIR[id] || ['#F7EDF1', '#F3B7C0'];
  return `<b class="jr-fname" style="--fa:${a};--fb:${b}">${esc(name)}</b>`;
}
const more = (title, body) => `<details class="jr-more"><summary>${title}</summary><div>${body}</div></details>`;
const p = (t) => `<p>${t}</p>`;
const LOCK = '<svg viewBox="0 0 15 20" aria-hidden="true"><rect x="1" y="8" width="13" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M4 8V5a3.5 3.5 0 0 1 7 0V8" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';

// 解析レポートの6章（renderReport の実際の見出しと同じ順・同じ名前）
export const REPORT_CHAPTERS = ['あなたの深淵', '不安と距離', '行動のくせ', '他者との向き合い', '近しいファトゥス', '総括'];
// 結果の章 → 解析レポートの章・入口の言葉
export const CHAPTERS = {
  fatui: { report: 5, hook: '近い人物との共通点と違い' },
  abyss: { report: 1, hook: '12特性の強弱とその背景' },
  inner: { report: 2, hook: '関係に表れる4つの反応', title: '距離が気になるとき' },
  action: { report: 3, hook: '行動に表れる4つの反応', title: '動き出すとき' },
  relating: { report: 4, hook: '人と関わるときの4つの反応', title: '誰かと向き合うとき' },
};
function lockRow(key) {
  if (!flag('panels')) return '';
  return `<button type="button" class="jr-lock" data-lock="${key}" aria-haspopup="dialog">${LOCK}<span><b>${CHAPTERS[key].hook}</b><small data-lock-sub>解析レポート 全6章　税込1,000円</small></span><i aria-hidden="true">›</i></button>`;
}
function chapter(key, no, kicker, title, icon, body) {
  return `<section class="jr-card jr-ch" id="jr-ch-${key}"><div class="jr-row"><p class="jr-k"><i aria-hidden="true">✦</i> 0${no}　${esc(kicker)}</p>${icon}</div><h3>${title}</h3>${body}${lockRow(key)}</section>`;
}

function sceneOf(result) {
  const id = result.isou.id, band = bandOf(result.traits[id].score);
  if (band === 'lo') return `今回の回答に、強く表れた反応は多くありません。その中で最も際立ったのが「${esc(result.isou.label)}」です。`;
  return (band === 'mid' ? '場面によっては、' : '') + ISOU_SCENE[id];
}
export function topTied(result) { return result.traitRanking.length > 1 && result.traitRanking[0].rank === result.traitRanking[1].rank; }
const TIE_NOTE = '最も高い反応が同じ強さで並んだため、決まった手順で一つを選んで表示しています。';

function abyssCard(result) {
  const e = result.element, i = result.isou, d = result.dti, et = ELEMENT_TEXT[e.id], it = ISOU_TEXT[i.id];
  return `<section class="jr-card jr-hero" style="--ec:${ELEMENT_COLOR[e.id].main};--ic:${ISOU_COLOR[i.id]}">
      <p class="jr-k">あなたの深淵</p>
      <h1 id="jrTitle" tabindex="-1">${esc(d.name)}<span class="jr-code">${esc(d.code)}</span></h1>
      ${mark('elements', e.id, 72, 'jr-hero-mk')}
      <p class="jr-pair"><span class="jr-el">${esc(e.label)}の邪眼</span><i aria-hidden="true">×</i>${mark('aspects', i.id, 28)}<span class="jr-is">${esc(i.label)}</span></p>
      ${p(sceneOf(result))}${topTied(result) ? `<p class="jr-note">${TIE_NOTE}</p>` : ''}
      ${more('邪眼と異相の読み方', `<h4>邪眼　${esc(e.label)}｜${esc(ELEMENT_NAME[e.id])}</h4>${p(`いくつかの反応を束ねた象徴です。${esc(et.body)}`)}
        <h4>異相　${esc(i.label)}｜${esc(it.axis)}</h4>${p(`12の反応のうち、今回の回答で最も際立った一つです。${esc(ISOU_SHORT[i.id])}`)}${p(esc(it.body))}
        ${p(`この二つが重なったところに付いた呼び名が「${esc(d.name)}」（${esc(d.code)}）です。ファトゥスは、これとは別に比べて選んでいます。`)}`)}
    </section>`;
}
const HOLD_TEXT = '人物を比べるための反応の差が小さく、今回は一人に決めずにおきました。無理に誰かへ当てはめることはしません。';
function fatuiCard(result, bundle) {
  const c = result.character;
  if (c.status !== 'available') return `<section class="jr-card jr-peer" id="jr-fatui"><p class="jr-k">あなたに近いファトゥス</p>${p(HOLD_TEXT)}</section>`;
  const near = nearAxes(result, bundle);
  return `<section class="jr-card jr-peer" id="jr-fatui"><p class="jr-k">あなたに近いファトゥス</p>
      <div class="jr-peer-row">${mark('crystal', c.id, 64)}<p class="jr-peer-n">${fatuiName(c.id, c.name)}<small>${esc(c.tags.join('　·　'))}</small></p><p class="jr-pct"><b>${esc(c.match)}<small>%</small></b><small>一致度</small></p></div>
      <p class="jr-note">${near.length ? `重なった反応　${esc(near.map((x) => labelOf(bundle, x.axis)).join('・'))}` : '物語に描かれた姿の一部と比べています。'}</p></section>`;
}
// 共通点：比べた項目のうち近いもの（差の小さい順に2つまで）。無ければ作らない
export function nearAxes(result, bundle) {
  if (result.character.status !== 'available') return [];
  return explainCharacter(result, bundle, result.character.id).aligned.slice().sort((a, b) => a.difference - b.difference).slice(0, 2);
}
function cravingCard(result) {
  const r = result.element.ranking, first = r[0].score;
  const width = (s) => (first > 0 ? Math.max(0, Math.min(100, (s / first) * 100)) : 0);
  return `<section class="jr-card" id="jr-craving"><p class="jr-k">あなたが渇望する邪眼</p>
      <ol class="jr-rank">${r.slice(0, 3).map((x) => `<li style="--ec:${ELEMENT_COLOR[x.id].main};--ed:${ELEMENT_COLOR[x.id].dark}">${mark('elements', x.id, 26)}<b>${esc(x.label)}</b><span>${esc(ELEMENT_NAME[x.id])}${x.tied ? '<em>同率</em>' : ''}</span><i class="jr-bar" aria-hidden="true"><i style="width:${width(x.score).toFixed(1)}%"></i></i></li>`).join('')}</ol>
      ${r[3] && r[3].rank === r[2].rank ? '<p class="jr-note">ほかにも、同じ強さの邪眼があります。</p>' : ''}</section>`;
}
export function keepHtml(where) {
  return `<div class="jr-keep" data-keep="${where}" aria-live="polite"><button type="button" class="jr-go" data-save>この結果を私の記録に残す</button><p class="jr-note" data-save-note>記録は、ログインしたあなただけが見られます。</p></div>`;
}

// ---- 読み物 ----
const BAND_WORD = { hi: '高め', mid: '中ほど', lo: '控えめ' };
// 人物比較の星図：実際に比べた項目だけを置く（近い・離れているの2段階。得点は出さない）
function starMap(result, bundle, ex, name) {
  const n = ex.rows.length, aligned = new Set(ex.aligned.map((x) => x.axis));
  const pts = ex.rows.map((x, k) => { const a = (-90 + (360 / n) * k + (n === 2 ? 60 : 0)) * Math.PI / 180, r = aligned.has(x.axis) ? 48 : 78; return { x: 150 + Math.cos(a) * r * 1.25, y: 100 + Math.sin(a) * r * .85, near: aligned.has(x.axis), t: labelOf(bundle, x.axis) }; });
  return `<figure class="jr-star"><svg viewBox="0 0 300 200" role="img" aria-label="${esc(`${name}と比べた項目：${pts.map((q) => `${q.t}は${q.near ? '近い' : '離れている'}`).join('、')}`)}"><ellipse cx="150" cy="100" rx="98" ry="66"/><ellipse cx="150" cy="100" rx="60" ry="41" class="in"/>
      ${pts.map((q) => `<line x1="150" y1="100" x2="${q.x.toFixed(1)}" y2="${q.y.toFixed(1)}" class="${q.near ? 'near' : ''}"/>`).join('')}<path d="M150 90 L153 97 L160 100 L153 103 L150 110 L147 103 L140 100 L147 97Z"/>
      ${pts.map((q) => `<circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="4.5" class="${q.near ? 'near' : ''}"/><text x="${q.x.toFixed(1)}" y="${(q.y + (q.y < 100 ? -11 : 19)).toFixed(1)}" text-anchor="middle">${esc(q.t)}</text>`).join('')}</svg><figcaption>中央が${esc(name)}。内側にあるほど、姿が近い項目です。</figcaption></figure>`;
}
function fatuiChapter(result, bundle, no) {
  const c = result.character, ex = explainCharacter(result, bundle, c.id), near = nearAxes(result, bundle), story = CHARACTER_COPY[c.id].story_context;
  const names = near.map((x) => `「${esc(labelOf(bundle, x.axis))}」`).join('と');
  const lead = near.length ? `比べた項目のうち、あなたと${esc(c.name)}が近かったのは${names}です。` : `比べた項目の中に、はっきりと重なるものはありませんでした。その中で、全体として最も近かったのが${esc(c.name)}です。`;
  const items = ex.rows.map((x) => { const b = bandOf(x.userScore); return `<li><b>${esc(labelOf(bundle, x.axis))}<small>あなた：${BAND_WORD[b]}</small></b>${esc(TRAIT_BAND[x.axis][b][0])}</li>`; }).join('');
  return chapter('fatui', no, 'ファトゥス', `なぜ、${esc(c.name)}に近い？`, mark('fatui', c.id, 40), p(lead) + p(esc(story))
    + more('もう少し読む', `${starMap(result, bundle, ex, c.name)}<h4>比べた項目</h4><ul class="jr-items">${items}</ul>
      <h4>一致度 ${esc(c.match)}% の読み方</h4>${p(`比べた項目の近さ ${Math.round(c.agreement)}%、あなたの目立つ反応との重なり ${Math.round(c.coverage * 100)}%。この二つを合わせ、特定の人物に偏りすぎないよう整えた値です。人柄の良し悪しや危うさを示す数字ではありません。`)}`));
}
function abyssChapter(result, bundle, no) {
  const e = result.element, i = result.isou, t = TRAIT_BAND[i.id][bandOf(result.traits[i.id].score)];
  const top = result.traitRanking.slice(0, 3).filter((x) => bandOf(x.score) !== 'lo').map((x) => labelOf(bundle, x.id));
  return chapter('abyss', no, '邪眼と異相', esc(ELEMENT_NAME[e.id]), mark('elements', e.id, 40), p(`${esc(e.label)}の邪眼は、${esc(ELEMENT_TEXT[e.id].essence)}姿。異相の「${esc(i.label)}」は、${esc(ISOU_TEXT[i.id].essence)}ところに表れます。`)
    + more('もう少し読む', p(esc(ELEMENT_STORY[e.id])) + p(esc(t[0] + t[1])) + (top.length ? `<h4>回答で上位の反応</h4>${p(esc(top.join('・')))}` : '')));
}
function groupChapter(result, bundle, g, no) {
  const ts = g.traits.map((id) => ({ id, s: result.traits[id].score })).sort((a, b) => b.s - a.s || a.id.localeCompare(b.id));
  const top = ts[0], second = ts[1], low = ts[ts.length - 1], text = (x) => TRAIT_BAND[x.id][bandOf(x.s)], q = (x) => `「${esc(labelOf(bundle, x.id))}」`;
  const calm = bandOf(top.s) === 'lo', rest = [];
  if (calm) rest.push('この領域で心が大きく揺れる場面は、今回の回答には多く見られません。');
  else {
    if (bandOf(second.s) !== 'lo' && second.s >= top.s - 15) rest.push(`次いで${q(second)}も${BAND_WORD[bandOf(second.s)]}です。${esc(text(second)[0])}`);
    if (bandOf(low.s) === 'lo' && low.id !== top.id) rest.push(`反対に、${q(low)}は控えめです。${esc(text(low)[1])}`);
  }
  const lead = calm ? `4つの反応はいずれも控えめでした。その中で比較的表れていたのが${q(top)}です。${esc(text(top)[0])}` : `この4つの中で、最も表れていたのは${q(top)}です。${esc(text(top)[0])}`;
  return chapter(g.id, no, g.short, CHAPTERS[g.id].title, mark('aspects', top.id, 40), p(lead) + p(esc(text(top)[1]))
    + more('もう少し読む', rest.map(p).join('') + `<h4>自分に問いかける</h4>${p(esc(text(top)[2]))}<p class="jr-note">${esc(TRAIT_COPY[top.id].limit)}</p>`));
}

// ---- 商品 ----
export const PRODUCTS = {
  report: { name: '解析レポート', kind: 'WEB　／　全6章', price: '1,000円', lead: 'どんなときに、どう反応しやすいのか。12特性の得点と背景を、今回の回答からたどります。', sample: '/jagan/sample', sampleText: '全6章の見本を読む', not: '完全解析（DIPPER）は含みません。' },
  complete: { name: '完全解析', kind: 'DIPPER　／　23ページ・PDF', price: '3,000円', lead: '似た場面で、次は何を変えられるのか。反応が動く順番と、7日間の試みを読み解きます。', sample: '/jagan/complete-sample', sampleText: '6ページの見本を読む', not: '通常の解析レポートは含みません。' },
};
function productCard(k) {
  const x = PRODUCTS[k];
  return `<article class="jr-card jr-prod" id="jr-prod-${k}"><div class="jr-row"><h3>${x.name}</h3><p class="jr-price">${x.price}</p></div><div class="jr-row"><p class="jr-en">${x.kind}</p><small>税込・買い切り</small></div>${p(x.lead)}<p class="jr-note">${x.not}</p>
      <a class="jr-link" href="${x.sample}">${x.sampleText} ›</a><p class="jr-msg" data-prod-msg role="status"></p><button type="button" class="${k === 'report' ? 'jr-go' : 'jr-sub'}" data-offer="${k}" aria-haspopup="dialog">内容と購入方法を見る</button></article>`;
}
// 説明パネルの中身。chapterKey：押した章（章だけの販売に見せない）
export function offerHtml(k, result, chapterKey) {
  const x = PRODUCTS[k], at = chapterKey ? CHAPTERS[chapterKey].report : 0;
  const body = k === 'report'
    ? `${p('この1冊で全6章を読めます。章を押すと、その章の見本が開きます。')}<ol class="jr-toc">${REPORT_CHAPTERS.map((t, n) => `<li${n + 1 === at ? ' class="is-on"' : ''}><a href="${x.sample}#ch${n + 1}"><span>${t}${n + 1 === at ? '<small>今読んでいた内容の続き</small>' : ''}</span><i aria-hidden="true">見本 ›</i></a></li>`).join('')}</ol>${at ? '<p class="jr-note">この章だけの料金ではありません。全6章で1,000円です。</p>' : ''}`
    : `<dl class="jr-lens"><div><dt>SHADOW</dt><dd>影の章。反応がどの順番で動くか</dd></div><div><dt>FATUI</dt><dd>人物の章。上位3名との重なり</dd></div><div><dt>NEXT</dt><dd>次の章。似た場面で試せることと、7日間の記録</dd></div></dl>${more('収録内容を見る', dipperLensListHtml() + dipperContentsHtml())}`;
  return `<div class="jr-row jr-panel-top"><p class="jr-en">${x.kind}</p><button type="button" class="jr-x" data-close>閉じる ×</button></div><h2 id="jrPanelT" tabindex="-1">${x.name}</h2><p class="jr-note">対象：${esc(result.dti.name)}　${esc(result.dti.code)}</p>${body}<a class="jr-sub jr-smp" href="${x.sample}">${x.sampleText} ›</a>
      <div class="jr-row jr-pay"><b>税込・買い切り</b><p class="jr-price">${x.price}</p></div><p class="jr-note">${x.not}</p>
      <p class="jr-msg" data-panel-msg role="alert"></p><button type="button" class="jr-go" data-buy="${k}">購入手続きへ</button><button type="button" class="jr-plain" data-close>元の位置に戻る</button>`;
}

// 入口の「結果の見本」：無料で読める範囲だけを、結果ページと同じ部品で見せる（記録・共有・画像・購入の操作は置かない）
export function renderSample(result, bundle) {
  let n = 0; const no = () => (n += 1);
  const body = abyssCard(result) + fatuiCard(result, bundle) + cravingCard(result)
    + (result.character.status === 'available' ? fatuiChapter(result, bundle, no()) : '') + abyssChapter(result, bundle, no()) + GROUPS.map((g) => groupChapter(result, bundle, g, no())).join('');
  return `<div class="jr-samplein"><div class="jr-head"><h2 id="jrSampleT" tabindex="-1">結果の見本</h2><button type="button" class="jr-x" data-close>閉じる ×</button></div>
    <p class="jr-samplebar">これは見本です（架空の回答の例）。あなたの結果ではありません。</p>
    ${body.replace(/<button type="button" class="jr-lock"[\s\S]*?<\/button>/g, '').replace(/ id="[^"]*"/g, '')}
    <button type="button" class="jr-go" data-close>入口に戻る</button></div>`;
}

export function renderResultPage(result, bundle) {
  const held = result.character.status !== 'available';
  let n = 0; const no = () => (n += 1);
  return `<div class="jr-head"><p>診断結果</p><a href="/mypage#jagan" data-track="jagan_mypage_entry">私の記録</a></div>
    ${abyssCard(result)}${fatuiCard(result, bundle)}${cravingCard(result)}
    <div class="jr-two"><button type="button" class="jr-sub" id="imageBtn">画像を保存</button><button type="button" class="jr-sub" id="shareBtn">Xでシェア</button></div><p class="jr-msg" id="actionStatus" role="status"></p>
    ${keepHtml('top')}
    <div class="jr-sec"><p class="jr-en">READING</p><h2>影の輪郭をたどる</h2></div>
    ${held ? '' : fatuiChapter(result, bundle, no())}${abyssChapter(result, bundle, no())}${GROUPS.map((g) => groupChapter(result, bundle, g, no())).join('')}
    <section class="jr-now"><h3>今あなたが見ているもの</h3>${p('ここまでの読み物は、今回の50問への答えに映った輪郭です。日が変われば、揺れ方も変わります。')}</section>
    <div id="jrFit"></div>
    <div class="jr-sec" id="jr-reports"><p class="jr-en">REPORTS</p><h2>もっと深く知りたい方へ</h2>${p('それぞれ単独で読める、別の商品です。')}</div>
    ${productCard('report')}${productCard('complete')}
    ${keepHtml('bottom')}
    <div class="jr-foot"><button type="button" class="jr-plain" id="replayBtn">演出をもう一度見る</button><button type="button" class="jr-plain" id="retryBtn">もう一度診断する</button><a class="jr-plain" href="/jagan/about">邪眼診断の理論を読む</a></div>
    <dialog class="jr-panel" id="jrPanel" aria-labelledby="jrPanelT"></dialog>`;
}

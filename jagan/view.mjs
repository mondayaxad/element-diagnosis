// jagan/view.mjs — 邪眼診断の表示（HTML 文字列を返す純粋な関数。ブラウザとテストで共通）。
//   ・数値は computeDiagnosis の結果（保存時のスナップショット）だけから作る。例示の人物名・数値で穴埋めしない。
//   ・人物の物語（作品の描写）と、利用者の数値が参照に近い項目（explainCharacter）を分けて書く。
//   ・無料の結果では 12 特性の数値を出さない（傾向の言葉だけ）。数値・項目別の読み解きはレポート（ロックの先）。
import { explainCharacter, shareTextFromSummary } from './engine/runtime.mjs';
import { ELEMENT_COLOR, ELEMENT_NAME, ELEMENT_TEXT, ISOU_TEXT, TRAIT_COPY, GROUPS, GROUP_OF, CHARACTER_ELEMENTS, CHARACTER_COPY, METHOD, METHOD_KEYS, traitBandText, FATUI_PORTRAIT } from './site-copy.mjs';

export { shareTextFromSummary };
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const jaList = (xs) => xs.join('・');
const traitLabel = (bundle, id) => (bundle.items.traits.find((t) => t.id === id) || {}).label || id;
const level = (s) => (s >= 60 ? '高め' : s <= 40 ? '控えめ' : '中程度');

export function characterGradient(id) {
  const els = CHARACTER_ELEMENTS[id] || [];
  const stops = els.length >= 2 ? [ELEMENT_COLOR[els[0]].main, ELEMENT_COLOR[els[1]].main]
    : els.length === 1 ? [ELEMENT_COLOR[els[0]].main, '#F4E6EA'] : ['#E2C08C', '#C8405C'];
  return `linear-gradient(100deg, ${stops[0]} 0%, ${stops[1]} 100%)`;
}
// 人物名のグラデーション。印刷（PDF）では背景の切り抜きに細い枠が出るため、文字ごとに色を補間した版に差し替える（完全解析と同じ）
export function gradNameHtml(id, name) {
  const m = characterGradient(id).match(/#[0-9A-Fa-f]{6}/g) || ['#E2C08C', '#C8405C'];
  const ch = [...String(name)], n = Math.max(1, ch.length - 1);
  const pr = ch.map((c, i) => `<span style="color:color-mix(in srgb, ${m[0]} ${Math.round(100 - (100 * i) / n)}%, ${m[1] || m[0]})">${esc(c)}</span>`).join('');
  return `<b class="rx-grad" style="background-image:${characterGradient(id)}">${esc(name)}</b><b class="rx-grad-p" aria-hidden="true">${pr}</b>`;
}
// 弧を描く曲線の四芒星（菱形の辺を内側へ反らせた形）。中心(x,y)・半径 r
export function sparklePath(x, y, r) {
  return `M${x},${y - r} Q${x},${y} ${x + r},${y} Q${x},${y} ${x},${y + r} Q${x},${y} ${x - r},${y} Q${x},${y} ${x},${y - r}Z`;
}

// 邪眼元素の判定に最も寄与した特性（重みが最大のもの）
export function topContribution(result, bundle) {
  if (!result.element.id) return null;
  const def = bundle.core.elements.find((e) => e.id === result.element.id);
  const [axis] = Object.entries(def.weights).sort((a, b) => b[1] - a[1])[0];
  return { axis, label: traitLabel(bundle, axis), score: result.traits[axis].displayScore };
}

// 鍵マークの色：領域の色を基に、4つの特性で色相と明るさを少しずつずらした同系色（同じ領域の4つが同じ色にならないように）
const SHADE_STEPS = [[-16, 4], [-5, 12], [6, -4], [17, 8]]; // [色相のずれ（度）, 明るさのずれ（%）]
function hexToHsl(hex) {
  const n = parseInt(hex.slice(1), 16); const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l * 100];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s * 100, l * 100];
}
export function traitShade(id) {
  const g = GROUPS.find((x) => x.id === GROUP_OF[id]);
  const [h, s, l] = hexToHsl(g.color); const [dh, dl] = SHADE_STEPS[g.traits.indexOf(id)] || [0, 0];
  return `hsl(${Math.round((h + dh + 360) % 360)} ${Math.round(Math.min(90, s + 6))}% ${Math.round(Math.max(38, Math.min(76, l + dl)))}%)`;
}

// 4〜6特性のレーダー（レポートのぼかし背景用）
function radar(result, bundle, ids, color) {
  const n = ids.length, R = 70, cx = 100, cy = 100;
  const pt = (i, r) => { const a = -Math.PI / 2 + (2 * Math.PI * i) / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
  const ring = (f) => ids.map((_, i) => pt(i, R * f).map((v) => v.toFixed(1)).join(',')).join(' ');
  const poly = ids.map((id, i) => pt(i, R * Math.max(0.04, result.traits[id].score / 100)).map((v) => v.toFixed(1)).join(',')).join(' ');
  // 4文字の特性名（危険志向など）が枠外で見切れないよう、左右の名前は外向きに揃え、描画範囲も左右に広げる
  return `<svg class="rp-radar" viewBox="-36 -4 272 208">${[1, 0.66, 0.33].map((f) => `<polygon points="${ring(f)}" fill="none" stroke="rgba(255,255,255,.08)"/>`).join('')}
    <polygon points="${poly}" fill="${color}" fill-opacity=".28" stroke="${color}"/>
    ${ids.map((id, i) => { const [x, y] = pt(i, R + 12); const anchor = x > cx + 4 ? 'start' : x < cx - 4 ? 'end' : 'middle'; return `<text x="${x.toFixed(1)}" y="${(y + (Math.abs(x - cx) < 4 ? (y < cy ? -4 : 4) : 0)).toFixed(1)}" text-anchor="${anchor}">${esc(traitLabel(bundle, id))}</text>`; }).join('')}</svg>`;
}

// 解析レポートの「近しいファトゥス」：あなたの回答を軸に、人物の物語の姿を重ねる（自分を重ねて読めるように。守りの注記は書かない）
function fatuiOverlapHtml(result, bundle, id, name) {
  const ex = explainCharacter(result, bundle, id);
  const portrait = FATUI_PORTRAIT[id] || {};
  const lab = (x) => `<b style="color:${traitShade(x.axis)}">「${esc(traitLabel(bundle, x.axis))}」</b>（${Math.round(x.userScore)}）`;
  const near = ex.aligned.length ? ex.aligned : ex.rows.slice().sort((a, b) => a.difference - b.difference).slice(0, 1);
  const rest = ex.rows.filter((x) => !near.includes(x));
  const lines = near.map((x) => `あなたの${lab(x)}は、${esc(name)}が${esc(portrait[x.axis] || '')}姿と、同じ向きに表れています。`);
  for (const x of rest) {
    const word = TRAIT_COPY[x.axis][x.userScore > 40 ? 'hi' : 'lo'];
    lines.push(`${lab(x)}には、あなたらしい<b style="color:${traitShade(x.axis)}">${esc(word)}</b>が出ています。${esc(name)}が${esc(portrait[x.axis] || '')}姿を、あなた自身の${esc(word)}と重ねて読んでみてください。`);
  }
  return lines.map((t) => `<p class="rp-text sm">${t}</p>`).join('');
}
function constellation(color, label) {
  const pts = [[100, 22], [168, 62], [160, 140], [100, 176], [40, 140], [32, 62]];
  return `<div class="rx-figure" aria-hidden="true"><svg viewBox="0 0 200 200">
      <circle cx="100" cy="100" r="86" fill="none" stroke="rgba(200,64,92,.18)"/>
      <circle cx="100" cy="100" r="54" fill="none" stroke="rgba(200,64,92,.14)" stroke-dasharray="2 5"/>
      ${pts.map(([x, y]) => `<line x1="100" y1="100" x2="${x}" y2="${y}" stroke="rgba(220,110,135,.28)"/>`).join('')}
      <polygon points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="rgba(220,110,135,.18)"/>
      ${pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.2" fill="${color}"/>`).join('')}
      <circle cx="100" cy="100" r="7" fill="#FFE3EA"/><circle cx="100" cy="100" r="16" fill="none" stroke="rgba(255,200,215,.35)"/>
    </svg><span>${esc(label)}</span></div>`;
}

// ---- 完全解析「DIPPER」（¥3,000）の案内（元素診断の「BEYOND THE RESULT｜この先にあるもの」と同じ組み立て・2026-11-10）
//   閉じた状態：予告・三つの視点・価格・サンプルへの入口だけ。「その先を見る」を開くと、星図・三つの視点・ご利用いただける内容・申込。
//   ¥1,000 の主導線（解析レポート）の後に置く。決済ボタンは data-buy="complete"（販売中だけ有効。app.mjs・report.mjs が配線）。
export const DIPPER_LENSES = [
  { key: 'shadow', en: 'SHADOW', head: '邪眼×異相──あなたの影はどう表れるか', body: '上位3つの邪眼と異相を一つずつ読み解き、二つが重なる場面・受け止め方・気持ちと行動・負担のサインまで、5段の流れでたどります。' },
  { key: 'fatui', en: 'FATUI', head: '上位3名のファトゥスとの交わり', body: 'あなたの回答と重なる反応を、人物の具体的な姿と、あなた自身の場面に重ねて読みます。TOP11の全員との一致度も収録します。' },
  { key: 'next', en: 'NEXT', head: '四つの反応領域と、次の一手', body: '12特性を四つの反応領域で捉え直し、あなたの影に合わせた次の一手と、7日間の記録・読み直しの問いへつなげます。' },
];
export const DIPPER_CONTENTS = [
  ['上位3つの邪眼・異相を、1つずつ詳しく', 'あなたの得点から組み立てる「あなたの場合」・場面・負担のサイン・付き合い方'],
  ['邪眼×異相の重なり', '二つの結果が同じ場面でどう表れるかを、5段の流れで'],
  ['ファトゥスTOP11と、上位3名との交わり', '重なるところ・人物の姿・自分に重ねて読む問い'],
  ['四つの反応領域と、あなたの配置', '不安と対人警戒・衝動と刺激・固執と基準・他者への働きかけ'],
  ['あなたの影に、次の一手を', '一つ選び、決めて、確かめる。7日間の記録と再読の問い'],
  ['邪眼辞典・異相辞典', '7邪眼・12特性を、あなたの得点と順位つきで'],
];
const DIPPER_MAP = `<svg class="dp-map" viewBox="0 0 320 180" role="img" aria-label="SHADOW・FATUI・NEXT の三つの視点を結ぶ星図">
  <defs>
    <radialGradient id="dpm-g1"><stop offset="0" stop-color="#ff9fb6"/><stop offset=".4" stop-color="#c8405c" stop-opacity=".7"/><stop offset="1" stop-color="#c8405c" stop-opacity="0"/></radialGradient>
    <radialGradient id="dpm-g2"><stop offset="0" stop-color="#e6d0ff"/><stop offset=".4" stop-color="#9a6cd8" stop-opacity=".7"/><stop offset="1" stop-color="#9a6cd8" stop-opacity="0"/></radialGradient>
    <radialGradient id="dpm-g3"><stop offset="0" stop-color="#fff1cc"/><stop offset=".4" stop-color="#e2c08c" stop-opacity=".7"/><stop offset="1" stop-color="#e2c08c" stop-opacity="0"/></radialGradient>
    <radialGradient id="dpm-c"><stop offset="0" stop-color="#ffffff"/><stop offset=".3" stop-color="#f0b9c6" stop-opacity=".8"/><stop offset="1" stop-color="#c8405c" stop-opacity="0"/></radialGradient>
  </defs>
  <g fill="#fff" opacity=".55"><circle cx="22" cy="30" r=".8"/><circle cx="60" cy="150" r=".7"/><circle cx="110" cy="22" r=".6"/><circle cx="150" cy="160" r=".8"/><circle cx="210" cy="18" r=".7"/><circle cx="268" cy="150" r=".6"/><circle cx="300" cy="40" r=".8"/><circle cx="182" cy="110" r=".5"/><circle cx="96" cy="96" r=".5"/></g>
  <g stroke-width=".8" fill="none" stroke-dasharray="2 3">
    <path d="M70 118 Q120 70 160 90" stroke="#c8405c" opacity=".7"/><path d="M160 90 Q200 60 252 52" stroke="#e2c08c" opacity=".7"/><path d="M160 90 Q190 130 236 136" stroke="#9a6cd8" opacity=".7"/>
  </g>
  <circle cx="160" cy="90" r="26" fill="url(#dpm-c)"/><path d="M160 76 L164 90 L160 104 L156 90 Z" fill="#fff4f7" opacity=".9"/>
  <circle cx="70" cy="118" r="16" fill="url(#dpm-g1)"/><circle cx="70" cy="118" r="2.4" fill="#ffd9e2"/>
  <circle cx="236" cy="136" r="16" fill="url(#dpm-g2)"/><circle cx="236" cy="136" r="2.4" fill="#efe2ff"/>
  <circle cx="252" cy="52" r="16" fill="url(#dpm-g3)"/><circle cx="252" cy="52" r="2.4" fill="#fff4d8"/>
  <g font-family="IM Fell English, serif" font-size="8.5" letter-spacing="2">
    <text x="30" y="146" fill="#f0a3b6">SHADOW</text><text x="214" y="164" fill="#c9a8f0">FATUI</text><text x="268" y="40" fill="#e2c08c">NEXT</text>
    <text x="160" y="128" fill="#efe1e6" text-anchor="middle" opacity=".75">YOU</text>
  </g>
</svg>`;
export function dipperLensListHtml() {
  return `<ul class="dp-lens-list" aria-label="完全解析の三つの視点">${DIPPER_LENSES.map((l) => `<li class="dp-lens dp-lens--${l.key}"><span class="dp-lens-en">${l.en}</span><span class="dp-lens-head">${esc(l.head)}</span><span class="dp-lens-body">${esc(l.body)}</span></li>`).join('')}</ul>`;
}
export function dipperContentsHtml() {
  return `<div class="rx-all-list dp-contents"><p class="rx-all-k">完全解析でご利用いただける内容</p>${DIPPER_CONTENTS.map(([h, d]) => `<p><b>✓ ${esc(h)}</b><span>${esc(d)}</span></p>`).join('')}</div>`;
}
export function dipperMapHtml() { return DIPPER_MAP; }
// 申込のボタン（販売前は押せない「準備中」。app.mjs・report.mjs が販売中なら有効にする）
export function dipperBuyButtonHtml(cls = '') {
  return `<button type="button" class="dp-buy ${cls}" data-buy="complete" disabled aria-disabled="true"><span class="dp-buy-main">まだ見えていない深淵を読む</span><span class="dp-buy-sub">完全解析「DIPPER」 ¥3,000<small class="dp-buy-pending">（準備中）</small></span></button>`;
}
export function dipperFoldHtml({ where = 'result' } = {}) {
  const report = where === 'report';
  return `<div class="dp-fold" data-dipper-fold="${where}">
      <div class="dp-fold-teaser">
        <span class="dp-fold-eyebrow">${report ? 'BEYOND THE REPORT' : 'BEYOND THE RESULT'}｜この先にあるもの</span>
        <span class="dp-fold-lead">${report ? 'このレポートが描いたのは、あなたの深淵の輪郭。<br>その奥にある影の表れ方を、23ページで読み解く。' : 'まだ、ここには現れていない深淵があります。<br>三つの視点から、あなたの影を最後まで読む。'}</span>
        <span class="dp-fold-lens">SHADOW・FATUI・NEXT</span>
        <span class="dp-fold-price">完全解析「DIPPER」｜全23ページ｜¥3,000</span>
        <a class="dp-sample-link" href="/jagan/complete-sample" data-dipper-sample>
          <span class="dp-sample-icon" aria-hidden="true"></span><span class="dp-sample-text"><b>完全解析のサンプルを読む</b><small>実際の23ページから、6ページをそのまま抜き出しています</small></span><span class="dp-sample-go" aria-hidden="true">→</span></a>
      </div>
      <details class="dp-reveal" data-dipper-reveal>
        <summary><span class="dp-reveal-more">その先を見る</span></summary>
        <div class="dp-fold-body">
          <div class="dp-reveal-stars" aria-hidden="true"><i></i><i></i><i></i></div>
          <p class="dp-fold-text">${report ? 'このレポートでは、12特性と三つの土台、判定の根拠を読み解きました。' : 'この結果が示すのは、あなたの深淵の入り口です。'}</p>
          <p class="dp-fold-text">完全解析では、<br>邪眼と異相が重なって表れる場面、<br>あなたと重なるファトゥスの姿、<br>そして次に打てる一手を、<br>三つの視点からひとつの記録へ結びます。</p>
          ${DIPPER_MAP}
          ${dipperLensListHtml()}
          ${dipperContentsHtml()}
          <p class="dp-fold-pages">全23ページの完全解析（A4・PDFで保存できます）</p>
          <div data-dipper-cta>${dipperBuyButtonHtml()}</div>
          <p class="dp-fold-note">解析レポート（¥1,000）とは別の商品です。お支払いの後、すぐにお読みいただけます。</p>
          <p class="jg-small dp-fold-msg" data-dipper-msg role="status"></p>
        </div>
      </details>
    </div>`;
}

// =====================================================================
// 解析レポート（元素診断の解析レポートと同じ構成：表紙→01 土台→02〜04 土台ごとの深層→05 近しい人物→06 総括）
//   サンプルと、販売開始後の本人のレポートで共通。
// =====================================================================
const SCALE_NOTE = '数値は0〜100。<b class="hi">60以上</b>＝はっきり表れている、41〜59＝場面によって表れる、<b class="lo">40以下</b>＝控えめ、として説明しています。一般の人の中での順位ではなく、この診断の設計上の目安です。';

function ring(score, color, label) {
  const r = 26, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, score));
  return `<div class="rp-ring" style="--rc:${color}"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="${r}" fill="none" stroke="rgba(255,255,255,.06)" stroke-width="5"/>
    <circle cx="32" cy="32" r="${r}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(c * v / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 32 32)"/>
    <text x="32" y="36" text-anchor="middle">${Math.round(v)}%</text></svg><span>${esc(label)}</span></div>`;
}
function traitBar(result, id, color) {
  const t = result.traits[id], c = TRAIT_COPY[id];
  return `<div class="rp-bar" style="--bc:${color}">
      <p class="rp-bar-h"><span>${esc(t.label)}<small>${esc(id)}</small></span><b>${t.displayScore}</b></p>
      <span class="rp-track"><i style="width:${Math.max(2, t.score).toFixed(1)}%"></i></span>
      <p class="rp-bar-t"><em class="lv-${level(t.score)}">${level(t.score)}</em> — ${esc(traitBandText(id, t.score).text)}</p>
      <p class="rp-bar-q">${esc(traitBandText(id, t.score).question)}</p>
    </div>`;
}
function listItems(result, ids, mark, note) {
  return ids.map((id) => {
    const c = TRAIT_COPY[id], t = result.traits[id];
    return `<div class="rp-li"><span class="rp-mark rp-mark-${mark}">${mark === 'up' ? '✓' : '!'}</span><div><b>${esc(t.label)}（${t.displayScore}点）</b>
      <p>${esc(c.meaning)}${note}</p><small>${esc(traitBandText(id, t.score).text)}</small></div></div>`;
  }).join('');
}

export function renderReport(result, bundle) {
  const el = result.element, isou = result.isou;
  const et = ELEMENT_TEXT[el.id], it = ISOU_TEXT[isou.id];
  const ec = ELEMENT_COLOR[el.id];
  const d = result.dti;
  const ch = result.character;
  const sorted = result.traitRanking;
  const highs = sorted.slice(0, 3).map((t) => t.id);
  const lows = sorted.slice(-3).reverse().map((t) => t.id);
  const contrib = el.id ? Object.entries(bundle.core.elements.find((e) => e.id === el.id).weights).sort((a, b) => b[1] - a[1]) : [];

  const cover = `<section class="rp-cover" style="--ec:${ec.main};--ed:${ec.dark}">
      <div class="rp-emblem"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="84" fill="none" stroke="color-mix(in srgb, var(--ec) 45%, transparent)"/><circle cx="100" cy="100" r="60" fill="none" stroke="rgba(255,255,255,.06)"/>
        ${[[16, 100], [184, 100], [100, 16], [148, 168], [52, 168], [160, 40]].map(([x, y], i) => `<path d="${sparklePath(x, y, 8)}" fill="${i % 2 ? '#E2C08C' : ec.main}"/>`).join('')}</svg>
        <b>${esc(el.label)}</b></div>
      <p class="rp-cover-en">DELUSION DIAGNOSIS — ${esc(el.label)}</p>
      <h1 class="rp-cover-title">邪眼診断<br>解析レポート</h1>
      <p class="rp-cover-code">${esc(d.code)}</p>
      <p class="rp-cover-type">${esc(d.name)}</p>
      <p class="rp-cover-sub">${esc(el.label)} × ${esc(isou.label)}${ch.status === 'available' ? ` × ${esc(ch.name)}` : ''}</p>
    </section>`;

  const topBottom = `<p class="rp-sub-h up">◆ 12特性の中で相対的に高い特性（上位3）</p>
      ${listItems(result, highs, 'up', '。あなたの12特性の中で、相対的に高く表れています。')}
      <p class="rp-sub-h down">◆ 12特性の中で相対的に控えめな特性（下位3）</p>
      ${listItems(result, lows, 'down', '。あなたの12特性の中で、相対的に控えめに表れています。')}`;
  const s01 = `<section class="rp-card">
      <p class="rp-no">01</p>
      <h2 class="rp-h2">あなたの深淵 — <span style="color:${ec.main}">${esc(el.label)}</span> × ${esc(isou.label)}｜${esc(d.code)} ${esc(d.name)}</h2>
      <p class="rp-text">${esc(et.body)}</p>
      <p class="rp-text">${esc(it.body)}</p>
      <blockquote class="rp-quote" style="--ec:${ec.main}">この二つが重なるとき、「${esc(et.essence)}」状態に、「${esc(it.essence)}」傾向が重なった姿として表に現れます。</blockquote>
      ${constellation(ec.main, 'DELUSION RESONANCE MAP')}
    </section>
    <section class="rp-card">
      <p class="rp-en">CONNECTING FACTORS</p>
      <h3 class="rp-h3">${el.id ? `あなたの邪眼（${esc(el.label)}）を形作る特性` : '相対的に高い特性・控えめな特性'}</h3>
      ${el.id ? `<div class="rp-rings">${contrib.map(([axis, w]) => ring(result.traits[axis].score, ec.main, traitLabel(bundle, axis))).join('')}</div>
      <p class="rp-note">邪眼（${esc(el.label)}）は、これらの特性の組み合わせです。</p>` : ''}
      ${topBottom}
    </section>`;

  const groups = GROUPS.map((g) => {
    const ts = g.traits.map((id) => result.traits[id]).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
    const hi = ts[0], lo = ts[ts.length - 1];
    const quote = hi.score === lo.score ? 'この領域の特性は、同じ程度に表れています。'
      : `この領域でいちばん強く表れているのは<b style="color:${g.color}">「${esc(hi.label)}」</b>（${hi.displayScore}）、いちばん控えめなのは<b style="color:${g.color}">「${esc(lo.label)}」</b>（${lo.displayScore}）です。${esc(TRAIT_COPY[hi.id].reflection)}`;
    return `<section class="rp-card">
      <p class="rp-no">${g.no}</p>
      <h2 class="rp-h2" style="color:${g.color}">${esc(g.short)} — <span class="rp-h2-en">${esc(g.en)}</span></h2>
      <p class="rp-text">${esc(g.intro)}</p>
      <blockquote class="rp-quote" style="--ec:${g.color}">${quote}</blockquote>
      ${radar(result, bundle, g.traits, g.color)}
      ${g.traits.map((id) => traitBar(result, id, g.color)).join('')}
      <p class="rp-note">${SCALE_NOTE}</p>
    </section>`;
  }).join('');

  let s05;
  if (ch.status !== 'available') {
    s05 = `<section class="rp-card"><p class="rp-no">05</p><h2 class="rp-h2">近しいファトゥス — <span class="rp-h2-en">Character Match</span></h2>
      <p class="jg-pending-block">人物の比較に使える特性の得点差が小さいため、人物の判定を保留しています。無理に誰かへ当てはめることはしません。</p>
      <p class="rp-note">${esc(METHOD.holdback_notice)}</p></section>`;
  } else {
    const picks = [result.characterOrder.find((c) => c.id === ch.id), ...result.characterOrder.filter((c) => c.id !== ch.id).slice(0, 2)];
    s05 = `<section class="rp-card">
      <p class="rp-no">05</p>
      <h2 class="rp-h2">近しいファトゥス — <span class="rp-h2-en">Character Match</span></h2>
      <p class="rp-text">あなたの回答と重なる、上位3名のファトゥスです。物語の中で彼らが見せる姿に、あなた自身の反応を重ねて読んでみてください。</p>
      ${constellation('#E2C08C', 'CONSTELLATION OF SHADOWS')}
      ${picks.map((c, i) => {
        const meta = bundle.characters.characters.find((x) => x.id === c.id);
        const copy = CHARACTER_COPY[c.id];
        return `<div class="rp-match">
          <p class="rp-match-h"><span class="rp-match-no">${i + 1}</span>${gradNameHtml(c.id, c.name)}<em>${c.displayScore}%</em></p>
          <div class="rx-tags"><span class="rx-tag">「${esc(meta.title)}」</span>${meta.tags.map((t) => `<span class="rx-tag rx-tag-type">${esc(t)}</span>`).join('')}<span class="rx-tag">${esc(meta.region_label)}</span></div>
          <p class="rp-text sm">${esc(copy.story_context)}</p>
          ${fatuiOverlapHtml(result, bundle, c.id, c.name)}
          <p class="rp-q">${esc(copy.reflection)}</p>
        </div>`;
      }).join('')}
      <p class="rp-note">順位は一致度の高い順です。</p>
    </section>`;
  }

  const sentence = (g) => {
    const t = g.traits.map((id) => result.traits[id]).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))[0];
    return `「${esc(t.label)}」（${t.displayScore}）がもっとも強く表れています。`;
  };
  const s06 = `<section class="rp-card">
      <p class="rp-no">06</p>
      <h2 class="rp-h2">総括 — 不安と距離・行動のくせ・他者との向き合い</h2>
      <p class="rp-en gold">DISTANCE × ACTION × RELATING</p>
      ${GROUPS.map((g, i) => `<div class="rp-sum" style="--bc:${g.color}"><p class="k">${['DISTANCE', 'ACTION', 'RELATING'][i]}<span>${esc(g.short)}</span></p><p>${esc(g.short)}の領域では、${sentence(g)}</p></div>`).join('')}
      <div class="rp-final">この3つの層が重なって、<b style="color:${ec.main}">【${esc(el.label)}×${esc(isou.label)}】</b>という深淵の輪郭が描かれています。${ch.status === 'available' ? `あなたのファトゥスは<b>${esc(ch.name)}</b>（${ch.match}%）です。` : ''}${isou.id ? esc(TRAIT_COPY[isou.id].reflection) : '無理に一つの傾向に当てはめず、場面ごとの表れ方に目を向けてみてください。'}</div>
      <p class="rp-note">${esc(METHOD.short_notice)}${esc(METHOD.development_notice)}</p>
    </section>`;

  return cover + s01 + groups + s05 + s06;
}

// 理論のページ：各邪眼の中核となる特性（重みの大きい順に名前だけ。重みの値は出さない）
export function renderElementCores(bundle) {
  return bundle.core.elements.map((e) => {
    const ids = Object.entries(e.weights).sort((a, b) => b[1] - a[1]).map(([id]) => id);
    return `<li style="--ec:${ELEMENT_COLOR[e.id].main}"><b>${esc(e.label)}<small>${esc(ELEMENT_NAME[e.id])}</small></b><span>${esc(ids.map((id) => traitLabel(bundle, id)).join('・'))}</span><em>${esc(ELEMENT_TEXT[e.id].essence)}</em></li>`;
  }).join('');
}
export function renderMethod() {
  return METHOD_KEYS.map((k) => `<p>${esc(METHOD[k])}</p>`).join('') + `<p class="jg-small">${esc(METHOD.reference)}</p>`;
}

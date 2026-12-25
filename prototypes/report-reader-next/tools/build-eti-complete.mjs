import fs from 'node:fs';
import { open, edit, P, H, Q, ask, scene, note, kv, fold, links, lead, copy, ledger } from './lib.mjs';
const raw = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const V = (s) => Number(String(s).replace(/[^\d.]/g, ''));
export const pages = [], gloss = {}, charInfo = {};
const GROUP = [[1, 3, '要旨'], [4, 6, '全体順位'], [7, 9, '三つの人物像'], [10, 12, '使い分け'], [13, 15, '元素を読む'], [16, 18, '武器種を読む'], [19, 21, '国家を読む'], [22, 25, '三層の重なり'], [26, 28, '人物との交わり'], [29, 32, '中位・下位と弱み'], [33, 35, '貢献の形'], [36, 39, '実践と再読'], [40, 46, '辞典']];
const LABEL = ['', '表紙', 'この本の読み方', 'あなたの核', '元素の全体順位', '武器種の全体順位', '国家の全体順位', 'MIRROR 今に近い十人', 'HIDDEN SHAPE 形の近い十人', 'MENTOR 目標に近い十人', '上位元素の使い分け', '上位武器種の使い分け', '上位国家の使い分け', '水', '風', '雷', '片手剣', '長柄', '弓', 'フォンテーヌ', 'スメール', 'スネージナヤ', '元素 × 武器種', '元素 × 国家', '武器種 × 国家', '三層統合', '近い人物との交わり', '形の近い人物との交わり', '目標に近い人物との交わり', '元素の中位・下位', '武器種の下位', '国家の中位・下位', '弱みとは何か', '四つの貢献ドメイン', 'ドメイン平均', '周囲へどう貢献するか', '三つの人物像を並べる', '観察実験 資質', '観察実験 人物', 'YOUR COMPASS', '元素辞典', '武器種辞典', '国家辞典', 'PERSONALITY辞典', 'STYLE辞典', 'VALUES辞典 I', 'VALUES辞典 II'];
const HEAD = { 1: '同調者', 2: '数字を読む前に', 3: '希望は聞けている。言葉になるのは、そのあと', 4: '水のすぐ隣に、風がいる', 5: '相手の歩幅を見て、手を変える', 6: '僅差で並ぶ、四つの国', 7: '今のあなたに近い十人', 8: '高さを外すと、見える十人', 9: '選んだ方向に近い十人', 10: '受け取る、広げる、切り込む', 11: '合わせる、支える、選ぶ', 12: '公平か、理解か、目的か', 22: '誰の希望を拾うか', 23: 'どの基準で決めるか', 24: 'どう提案するか', 25: '最後に残る、自分の希望', 26: 'イファと重なるところ、離れるところ', 27: '高さを外しても、残るもの', 28: '借りる行動は、一つだけ', 29: '炎・岩・草・氷を、必要なときに借りる', 30: '法器と両手剣を、必要なときに借りる', 31: '五つの国を、必要なときに借りる', 32: '低いことは、弱みではない', 33: '二十の軸を、四つに束ねる', 34: '平均が示すこと、示さないこと', 35: '始まりは、方向を示すこと', 36: '二つ以上の視点に現れる人', 37: '一つだけ選んで、七日', 38: '一度だけ、借りてみる', 39: '今の私、試す一言、見直す問い', 40: '七つの元素', 41: '五つの武器種', 42: '八つの国', 43: '気質の五つの軸', 44: '行動の五つの軸', 45: '価値観の十の軸 前半', 46: '価値観の十の軸 後半' };
const ICON = { 水: 'el:hydro', 風: 'el:anemo', 雷: 'el:electro', 炎: 'el:pyro', 岩: 'el:geo', 草: 'el:dendro', 氷: 'el:cryo', 片手剣: 'wp:sword', 長柄: 'wp:polearm', 弓: 'wp:bow', 法器: 'wp:catalyst', 両手剣: 'wp:claymore', フォンテーヌ: 'rg:fontaine', スメール: 'rg:sumeru', スネージナヤ: 'rg:snezhnaya', 稲妻: 'rg:inazuma', 璃月: 'rg:liyue', 'ナド・クライ': 'rg:nod-krai', モンド: 'rg:mondstadt', ナタ: 'rg:natlan' };
const b = (n, extra) => pages.push({ n, id: 'p' + String(n).padStart(2, '0'), group: GROUP.find((g) => n >= g[0] && n <= g[1])[2], label: LABEL[n], ...extra });
const start = (n) => { const d = open(raw[n - 1], n, '元素・完全'); for (const s of ['.p-num', '.p-foot', '.p-sub', '.ex-days', '.c-x']) for (const e of d.all(s)) d.mark(e); return d; };
const end = (d) => { const r = d.done().filter((s) => !/^[×→≠\/\-—]$/.test(s)); if (r.length) { console.error(d.page, '未配置:', r.map((s) => s.slice(0, 40)).join(' ｜ ')); process.exitCode = 1; } };
const head = (d, n) => ({ kicker: d.opt('.p-kicker'), orig: d.opt('.p-title'), head: HEAD[n] });
const meta = (d, r) => d.all('.ch-meta i', r).map(d.x).filter((s) => s !== '—');
const li = (d, s, r) => d.all(s, r).map(d.x);

// P01
{ const d = start(1); d.mark(d.root);
  b(1, { ...head(d, 1), hero: { icon: 'el:hydro', big: '同調者', sub: 'HYSW-F' }, combo: ['el:hydro', 'wp:sword', 'rg:fontaine'], blocks: [
    { t: 'p', x: '診断日　2026-12-25', c: 'center' },
    links({ to: 'p03', k: '一枚で読む', x: 'あなたの核' }, { to: 'p07', k: '近い人物', x: '今のあなたに近い十人' }, { to: 'p28', k: '行動のヒント', x: '借りる行動は、一つだけ' }, { to: 'toc', k: '全目次', x: '四十六頁を見渡す' })] }); end(d); }
// P02
{ const d = start(2); const L = d.all('.layer-card').map((e) => ({ k: d.t('.lc-t', e), s: d.t('.lc-k', e), h: d.t('.lc-q', e), x: d.t('p', e) }));
  const N = d.all('.lens').map((e) => ({ s: d.t('.ln-k', e), k: d.t('.ln-t', e), h: d.t('.ln-use', e), x: d.t('p', e) }));
  d.skip('.color-key', '紙面の色見本。新版は色だけで分類しないため、記号と名前で示す'); d.skip('.sample-pole', '紙面の見本図。新版の各頁の目盛に置き換え');
  const hs = d.all('.h3').map(d.x), rules = li(d, '.rules li'), sm = d.all('p.small').map(d.x), flow = li(d, '.flow span');
  const bd = d.all('.boundary > div').map((e) => ({ x: d.t('p', e), k: d.x(e) }));
  let bl = [lead(d.t('p.lead')), H('三つの層は、三つの問い'), { t: 'cards', items: L }, H(hs[0]), { t: 'cards', items: N },
    note('MIRROR・HIDDEN SHAPE・MENTORは、それぞれ十枠です。三つで三十枠になり、同じ人物が重なって現れます。'),
    H(hs[1]), { t: 'list', items: rules }, fold(hs[2], P(sm[0])), fold(hs[3], P(flow.join('、') + '。'), P(sm[1])),
    H('この本が扱うもの'), P(bd[0].x), H('この本が扱わないもの'), P(bd[1].x),
    note('この本の「中央域」は、解析レポートの区分（40以下、41〜59、60以上）とは別の基準です。気質と行動は36〜64点、価値観は本人の十項目の平均との差が8点未満なら、中央域です。媒介思考38は、解析レポートでは控えめ、この本では中央域に入ります。', '二つの区分について')];
  bl = edit(bl, 'それらは次の段階のレポートで扱い、ここでは命令や処方を書きません。', 'この本では扱わず、命令や処方も書きません。', '未提供の「次の段階のレポート」への言及を削除（台帳 P02）');
  b(2, { ...head(d, 2), blocks: bl }); end(d); }
// P03
{ const d = start(3); const rows = d.all('.ep-row').map((e) => ({ k: d.t('.ep-k', e), n: d.t('.ep-v b', e), v: V(d.t('.ep-v span', e)), s: d.t('.ep-s', e) }));
  d.mark(d.el('.ep-ax')); d.mark(d.el('.ep-mirror')); d.mark(d.el('.ep-name'));
  const st = d.all('.ep-story p').map(d.x), map = d.all('.em-row span').map(d.x); d.mark(d.el('.ep-map')); void map;
  const col = d.all('.ep-col').map((e) => ({ k: d.t('.ep-ct', e), items: li(d, 'li', e) }));
  const facts = d.all('.ep-col')[0].querySelectorAll('li');
  let bl = [{ t: 'trio', items: rows.map((r) => ({ icon: ICON[r.n], ...r })) },
    lead('秘境の順番でもめた夜。全員の希望は、もう聞けている。まとめる一言は、まだ出ていない。'),
    P('関係調整は67点、媒介思考は38点。相手に合わせて進め方を整えることには当てはまりが多く、整理してから言葉にすることは、それより低い位置にあります。二つは矛盾せず、同じ夜の中に並んで現れることがあります。'),
    { t: 'axes', keys: ['REL', 'REF'] },
    ask(d.t('p.ep-q')),
    H('三つの結果は、言い換えではない'), P(st[0]), P(st[1]), P(st[2]), Q(d.t('.quote-band')),
    H(col[0].k), { t: 'facts', items: [...facts].map((e) => ({ x: d.x(e).replace(/ ?([^\s。]+\d+(?:・[^\s]+\d+)*)$/, ''), ev: d.t('.ev', e) })) },
    fold(col[1].k, { t: 'facts', items: [...d.all('.ep-col')[1].querySelectorAll('li')].map((e) => { const ev = d.t('.ev', e); return { x: d.x(e).replace(ev, '').replace('並存', '').trim(), ev }; }) }),
    note(d.t('p.lead')), links({ to: 'p25', k: '三つの重なり', x: '最後に残る、自分の希望' }, { to: 'p26', k: '近い人物', x: 'イファと重なるところ、離れるところ' })];
  ledger.push({ page: d.page, kind: '省略', before: '山谷の棒・MIRROR欄・この後の読み方', after: '', why: '同じ数値を P25・P26・目次で表示するため' });
  b(3, { ...head(d, 3), blocks: bl }); end(d); }
// P04-06
const OV = { 4: ['相談を受けたら、まず水。事情をそのまま受け取る。話が同じところを回り始めたら、風。前提を一つ外して、聞き直す。', '水79と風77は、2点の差です。どちらが先に出ても、おかしくありません。'],
  5: ['予定が変わったら、片手剣。その場で手順を組み替える。組み替えた先を、誰かが支え続ける段になったら、長柄。', '片手剣83と長柄78は、5点の差です。'],
  6: ['誰かの例外を認めるか迷ったとき、先に基準を言葉にするのがフォンテーヌ。理由を聞き直すのがスメール。', '一位の53点の後ろに、51点が三つ並びます。スメール・スネージナヤ・稲妻は表示が同点で、並び順は丸める前の値によるものです。'] };
for (const n of [4, 5, 6]) { const d = start(n); const keys = { 4: ['O', 'C', 'E', 'A', 'N'], 5: ['AGY', 'REL', 'ROL', 'REF', 'AUT'], 6: ['SD', 'ST', 'HE', 'AC', 'PO', 'SE', 'CO', 'TR', 'BE', 'UN'] }[n];
  const rows = d.all('.rank-row').map((e) => ({ n: d.t('.rn', e), s: d.t('.rs', e), v: V(d.t('.rv', e)), d: d.t('.rd', e), tier: (e.className.match(/tier-(\w+)/) || [])[1], icon: ICON[d.t('.rn', e)] })); for (const e of d.all('.rk')) d.mark(e); d.mark(d.el('.ov-label')); d.mark(d.el('.gap-box'));
  const sb = d.all('.sp-block').map((e) => ({ k: d.t('.sp-k', e), x: e.querySelector('ul') ? li(d, 'li', e) : d.t('p', e) }));
  for (const e of d.all('.axis-band .pole')) d.mark(e); const bh = d.t('.band-head');
  let bl = [lead(OV[n][0]), { t: 'rank', items: rows, open: n === 6 ? 4 : 2 }, note(OV[n][1], '差の読み方'), P(d.t('p.lead')),
    kv([sb[3].k, sb[3].x], [sb[4].k, sb[4].x]), { t: 'uses', k: sb[5].k, items: sb[5].x },
    H(bh.replace(/^[A-Z]+\s*　?/, '')), { t: 'axes', keys, ends: true }, P(d.t('.band-note')),
    fold(sb[0].k, P(sb[0].x)), fold('下位の読み方', P(sb[2].x)), links({ to: { 4: 'p10', 5: 'p11', 6: 'p12' }[n], k: '次に読む', x: LABEL[n + 6] })];
  ledger.push({ page: d.page, kind: '省略', before: sb[1].x, after: '', why: '順位表と同じ内容の再掲' });
  b(n, { ...head(d, n), blocks: bl }); end(d); }
// P07-09
const chRow = (d, e, lens) => { const nm = d.x(e.querySelector('.ch-name').firstChild.nodeType === 3 ? e.querySelector('.ch-name') : e.querySelector('.ch-name')); const name = e.querySelector('.ch-name').firstChild.textContent.trim(); void nm;
  const it = { name, rank: V(d.t('.ch-rk', e)), v: V(d.t('.ch-sc', e)), meta: meta(d, e), x: d.t('.ch-why', e) }; const tag = d.opt('.new-tag', e); if (tag && tag !== 'MIRROR') it.tag = tag;
  const c = charInfo[name] ||= { name, meta: it.meta, ranks: {}, why: {} }; c.ranks[lens] = it.rank; c.why[lens] = it.x; return it; };
for (const [n, lens] of [[7, 'mirror'], [8, 'hidden'], [9, 'mentor']]) { const d = start(n); const items = d.all('.ch-row').map((e) => chRow(d, e, lens));
  const def = d.t('.def-band p'); d.mark(d.el('.def-band'));
  const blocks = d.all('.cr-side > .sp-block').map((e) => ({ k: d.t('.sp-k', e), x: d.all('p', e).map(d.x) }));
  const sd = Object.fromEntries(blocks.map((v) => [v.k, v.x.map((x) => P(x))])); let bl;
  if (n === 7) { d.skip('.top3-grid', 'P26 に同じ文があるため、P26 にまとめた');
    const st = d.all('.rstep').map((e) => ({ h: d.t('b', e).replace(/^\d/, ''), x: d.t('p', e) }));
    bl = [lead('気質・行動・価値観の二十の軸を、今の高さのまま比べました。いちばん近いのは、風のイファ。水のあなたとは、元素の違う人です。'), { t: 'chars', lens, items, to: 'p26' }, P(def),
      H('十人に繰り返し現れるもの'), ...sd['10人に反復するテーマ'], fold('この順位の読み方', ...sd['この順位の読み方'], ...sd['同じではない']), fold('人物から自分へ戻す、三つの手順', { t: 'steps', items: st })]; }
  if (n === 8) { d.skip('.top3-grid', 'P27 に同じ文があるため、P27 にまとめた');
    const cp = d.all('.shape-demo p').map(d.x); for (const e of d.root.querySelectorAll('.page-inner > div')) if (/≠/.test(e.textContent)) { ledger.push({ page: d.page, kind: '統合', before: e.textContent.replace(/\s+/g, ' ').trim(), after: '「高さをいったん外して、山と谷だけを比べます」', why: '定義と同じ内容の再掲' }); d.mark(e); }
    bl = [lead('点の高さをいったん外して、どこが山で、どこが谷かだけを比べます。高さでは遠かった人が、ここで隣に並びます。'), { t: 'shape', x: cp.join('') }, { t: 'chars', lens, items, to: 'p27' }, P(def), H('あなたの形'), ...sd['浮かび上がる形'], H('MIRRORとの違い'), ...sd['MIRRORとの違い'], fold('この比べ方について', ...sd['このモデルについて'])]; }
  if (n === 9) { const mv = d.all('.mv').map((e) => { d.mark(e); const m = d.t('.mv-v', e).match(/\d+/g).map(Number); return { ax: d.t('.mv-c', e), from: m[0], to: m[1] }; });
    ledger.push({ page: d.page, kind: '省略', before: blocks[0].x.join(' '), after: '', why: 'P28 に同じ文があるため、P28 にまとめた' }); d.skip('.lens-strip', '三つの視点の説明は P02・P36 にあるため');
    d.mark(d.el('.tg-head'));
    bl = [lead('「理解したことを、少し早く外へ示す」。あなたが選んだこの方向へ、三つの軸だけを動かして比べ直した順位です。'), { t: 'move', items: mv }, kv([d.t('.tg-keep .sp-k'), d.t('.tg-keep p')]),
      H('先頭がシャルロットになる理由'), P('動かした軸のうち、外向性が目標の79に近い位置にあります。関係調整は今のあなたとも近く、広げても残ります。'), { t: 'chars', lens, items, to: 'p28' }, P(def), fold('借りるのは一つの技術だけ', ...sd['借りるのは一つの技術だけ']), fold('方向を変えると', ...sd['方向を変えると'])]; }
  b(n, { ...head(d, n), blocks: bl }); end(d); }
// P10-12
const TT = { 10: ['相談を聞くなら水。話が止まったら風。違和感が残るなら雷。', ['相談を聞きたい', '話を広げたい', '流れを変えたい']], 11: ['その場で合わせるなら片手剣。長く続けるなら長柄。一つだけ選ぶなら弓。', ['その場で合わせたい', '長く支えたい', '一つに絞りたい']], 12: ['例外を決めるならフォンテーヌ。理由を確かめるならスメール。人を集めるならスネージナヤ。', ['例外を決めたい', '理由を確かめたい', '力を集めたい']] };
for (const n of [10, 11, 12]) { const d = start(n); const names = d.all('thead th').slice(1).map((e) => { d.mark(e); return e.textContent.replace(/[\d\s]/g, ''); });
  d.mark(d.el('thead')); const rows = d.all('tbody tr').map((r) => ({ k: d.t('.to-k', r), c: d.all('td', r).map(d.x) }));
  const base = { 10: 13, 11: 16, 12: 19 }[n]; const nt = d.t('.to-note'); const [n1, ev] = nt.split(/(?=根拠：)/);
  b(n, { ...head(d, n), blocks: [lead(TT[n][0]), { t: 'pick', items: names.map((k, i) => ({ name: k, icon: ICON[k], when: TT[n][1][i], to: 'p' + (base + i), x: rows.find((r) => /一言での使い方|守る基準/.test(r.k)).c[i] })) }, P(d.t('p.lead')),
    H('場面から選ぶ'), { t: 'tabs', items: names.map((k, i) => ({ k, icon: ICON[k], blocks: [kv(...rows.filter((r) => !/一言での使い方|守る基準/.test(r.k)).map((r) => [r.k, r.c[i]]))] })) }, note(n1.trim(), '上位だけでは足りないもの'), { t: 'ev', x: ev || '' }] }); end(d); }
// P13-21
const EXC = { 13: '疲れている日は、話を聞くことから離れたくなる。受け取れない日があっても、この結果と食い違うわけではありません。', 14: '慣れた手順が心地よい日もある。同じ秘境を同じ編成で回る夜は、風を休ませている時間かもしれません。', 15: '違和感に気づいても、言わないほうを選ぶ日がある。黙っていた理由も、読み返す手がかりになります。', 16: '譲らないと決めた約束の前では、合わせないことを選ぶ。それも片手剣の使い方の一つです。', 17: '始めたことを途中で降りる日もある。役割持続は42点で、長柄の型より低い位置にあります。', 18: '近くで一緒に動きたい日もある。関係調整67点は、弓の型とは反対側にあります。', 19: '仲のいい一人を、理由なく優先したい日もある。同調33点は、規範に合わせるより自分の判断を置く側です。', 20: '調べるより先に、試してしまう日もある。媒介思考は38点で、整理してから動くことは多くありません。', 21: '目的を掲げるより、のんびり過ごしたい日もある。達成は42点。成果で認められることは、強い理由になりにくい位置です。' };
for (let n = 13; n <= 21; n++) { const d = start(n); const nm = LABEL[n]; const kk = n < 16 ? ['O', 'C', 'E', 'A', 'N'] : n < 19 ? ['AGY', 'REL', 'ROL', 'REF', 'AUT'] : null;
  const kick = d.t('.td-k'), title = d.t('.td-title'), poem = d.t('.td-poem'); d.mark(d.el('.td-sym')); const rank = d.t('.ts-rank'), sc = V(d.t('.ts-num').split('/')[0]), gap = d.all('.ts-gap').map(d.x).join('　');
  d.mark(d.el('.td-contrib')); const side = Object.fromEntries(d.all('.ts-block').map((e) => [d.t('.ts-k', e), d.t('p', e)]));
  const sect = d.t('.sec-t'); const body = d.all('.td-body > p, .cols2 p').map(d.x); const quote = d.t('.quote-band'); const sc1 = d.t('.td-scene p'); d.mark(d.el('.td-scene'));
  const axK = d.t('.td-axes .tb-k'); const codes = d.all('.td-axes .pc').map(d.x); const cores = d.all('.td-axes .pole, .td-axes .mb').filter((e) => /core|support/.test(e.className)).map((e) => d.x(e.querySelector('.pc,.mb-c'))); for (const e of d.all('.td-axes')) d.mark(e);
  const by = d.t('.td-beyond p'), byk = d.t('.td-beyond .tb-k');
  let bl = [lead(poem), { t: 'gap', x: gap.replace(/\*\*/g, '') }, kv(['活きる場面', side['自然に出る場面']], ['行き過ぎる場面', side['過剰使用']], ['当てはまらない日', EXC[n]]),
    H(sect.replace(/^.*── ?/, 'あなたの場合　')), ...body.map(P), Q(quote), scene(sc1, 'ある日の場面'),
    H('点の内訳'), { t: 'axes', keys: kk || codes, ends: true, core: cores }, P(axK.replace(/^.*?を形づくる軸\s*/, '').replace(/^核/, '核')),
    fold('ちょうどよい使い方と、使わなすぎる時', kv(['最適使用', side['最適使用']], ['過少使用', side['過少使用']])), fold('周囲からの見え方', P(side['周囲からの見え方'])), fold(byk, P(by))];
  if (n === 20) bl = edit(bl, '学習、調査、教育、制度設計。意見が割れた会議のような場面です', '学習や調査、教育、制度設計、意見が割れた会議のような場面です', '文が途中で切れていたため');
  b(n, { kicker: kick, orig: title, head: title.replace(/\*\*/g, ''), hero: { icon: ICON[nm], score: sc, rank: rank.match(/\d+/)[0].replace(/^0/, '') + '位' }, set: n < 16 ? ['p13', 'p14', 'p15'] : n < 19 ? ['p16', 'p17', 'p18'] : ['p19', 'p20', 'p21'], blocks: bl }); end(d); }
// P22-24
const PAIR = { 22: ['三人の遠征。ひとりは秘境を続けたい。ひとりは新しい土地を歩きたい。最後のひとりは、さっきから黙っている。', '黙っているひとりに、先に声をかけますか。それとも、もう出ている二つの希望をまとめますか。'], 23: ['同じ遠征。先に言った人の希望を通すか、まだ一度も選んでいない人に譲るか。', '選んだ理由を、三人の前で言えますか。'], 24: ['同じ遠征。「一周だけ秘境へ行って、そのあと歩こう」。案は浮かんでいる。', '案だけを出しますか。そう決めた理由も、一緒に添えますか。'] };
for (const n of [22, 23, 24]) { const d = start(n); const cards = d.all('.pp-card').map((e) => ({ k: d.t('.pp-k', e), n: d.t('.pp-n', e), x: d.t('.pp-d', e) })); const link = d.t('.pp-link'), ld = d.t('.pp-lead'); const pr = d.all('.pp-prose p').map(d.x);
  const ex = d.all('.pp-ex').map(d.x).join(' '); const evk = d.all('.pp-ev .mb-c').map(d.x); d.mark(d.el('.pp-side')); const cd = d.all('.pcd').map(d.x);
  const ps = d.t('.ps-k'), psh = d.t('.ps-h'), psx = d.all('.pp-second p').map(d.x); const exs = [...d.root.querySelectorAll('.pp-ex')].map((e) => e.textContent.replace(/^\s*\d\s*/, '').trim()); if (exs.length !== 2) throw new Error('日常の例 ' + n); void ex;
  const c2 = (s) => { const m = s.match(/^\**(うまく働く時|崩れる時|観察の問い)\**\s*([\s\S]*)$/); return [m[1], m[2]]; };
  const q = cd.map(c2);
  b(n, { ...head(d, n), pair: cards.map((c) => ({ icon: ICON[c.n], ...c })), link, blocks: [scene(PAIR[n][0], '遠征の相談'), ask(PAIR[n][1]), lead(ld), ...pr.map(P), kv(...q.filter((x) => x[0] !== '観察の問い')), ask(q.find((x) => x[0] === '観察の問い')[1], '観察の問い'), H('点の内訳'), { t: 'axes', keys: evk },
    fold('ほかの日常の例', { t: 'list', items: exs }), fold(ps, H(psh), ...psx.map(P))] }); end(d); }
// P25
{ const d = start(25); d.mark(d.el('.ig-top svg')); const tri = d.all('.ig-core .ic-k').map(d.x); void tri; const core = d.t('.ic-t'); const dts = d.all('.ic-list dt').map(d.x), dds = d.all('.ic-list dd').map(d.x);
  const pr = d.all('.p25p').map((e) => ({ k: d.t('b', e), l: d.t('.pp-label', e), x: d.t('span', e) })); d.mark(d.el('.p25-pairs')); d.mark(d.el('.peaks')); const pn = d.x(d.el('.pk-note'));
  const sq = d.t('.scene-q').replace('ONE SCENE', '').trim(); const sf = d.all('.sf').map((e) => ({ h: d.t('.sf-k', e), x: d.t('p', e) }));
  const cd = dts.map((k, i) => [k, dds[i]]);
  b(25, { ...head(d, 25), blocks: [scene('三人の希望は聞けた。順番の決め方も、公平にした。それでもひとつだけ、まだ場に出ていないものがある。自分の希望。', '遠征の相談、その続き'),
    ask('最後に自分の希望を言ったのは、いつでしたか。'), copy('「私は歩くほうがいい。でも、先に一周つき合うよ」', 'この一言をコピー'),
    { t: 'tri', items: ['水', '片手剣', 'フォンテーヌ'].map((k) => ({ k, icon: ICON[k] })), links: pr.map((p, i) => ({ k: p.k, l: p.l, x: p.x, to: 'p' + (22 + i) })) }, lead(core), kv(...cd),
    H('三つが動く順番'), P(sq), { t: 'steps', items: sf }, P(d.t('.scene-note')), H('二十軸の山と谷'), { t: 'axes', keys: ['PO', 'REL', 'UN', 'A', 'E', 'HE'], k: '山　上位6' }, { t: 'axes', keys: ['ST', 'CO', 'REF'], k: '谷　下位3' }, P(pn), note(d.t('p.lead'))] }); end(d); }
// P26-28
const LP = { 26: { lead: '元素も武器も国も違う。それでも二十の軸を重ねると、この三人がいちばん近くに来ました。', names: ['イファ', 'ヴォジャニーツァ', 'ニコ'], lens: 'mirror' }, 27: { lead: '高さは違っていい。山の位置と谷の位置が同じなら、同じ形の人と読みます。', names: ['イファ', '嘉明', 'ムアラニ'], lens: 'hidden' }, 28: { lead: '「理解したことを、少し早く外へ示す」。その方向で、三人から借りられる行動は一つずつ違います。', names: ['シャルロット', 'ヴォジャニーツァ', '八重神子'], lens: 'mentor' } };
for (const n of [26, 27, 28]) { const d = start(n); const cards = d.all('.lens-card').map((e) => { d.mark(e.querySelector('.lcd-rk')); return { name: d.t('.lcd-n', e), meta: meta(d, e), why: d.t('.lcd-why', e), rows: d.all('.lc-row', e).map((r) => { const k = d.t('span', r); return [k, d.t('p', r)]; }) }; });
  const sum = [d.t('.lens-sum .sp-k'), d.all('.lens-sum p').map(d.x)]; const nb = d.t('.note-band'); if (n === 28) d.mark(d.el('.mt-target'));
  const say = { シャルロット: '「まだ途中だけど、私は先に歩くほうが合っていると思う」', ヴォジャニーツァ: '「私の案はこう。理由はあとで話すね」', 八重神子: '「今日はここまでできたよ」' };
  let bl = [...(n === 26 ? [{ t: 'three', name: 'イファ' }] : []), lead(LP[n].lead),
    { t: 'people', items: cards.map((c) => ({ name: c.name, meta: c.meta, why: c.why, blocks: [kv(...c.rows), ...(n === 28 ? [copy(say[c.name], 'この一言をコピー')] : [])] })) }, H(sum[0]), ...sum[1].map(P), P(d.t('p.lead')), note(nb.replace(/\*\*(.+?)\*\*\s*/, '$1。').replace('。。', '。')),
    links(...[['p26', '今に近い人物', 'MIRROR'], ['p27', '形の近い人物', 'HIDDEN SHAPE'], ['p28', '目標に近い人物', 'MENTOR']].filter((l) => l[0] !== 'p' + n).map(([to, x, k]) => ({ to, x, k })))];
  if (n === 28) bl = edit(bl, 'ここでは技術を一つ見つけるまでに留め、具体的な行動計画は次の段階のレポートで扱います。', 'ここでは、借りる行動を一つ見つけるところまでを扱います。', '未提供のレポートへの言及を削除（台帳 P28）');
  if (n === 26) bl = edit(bl, '重なる構造', '重なるところ', '言い回しを平易に');
  if (n === 26) bl = edit(bl, '加重後の近さが最も大きいのは', 'いちばん近いのは', '計算用語を平易に');
  if (n === 26) { bl = edit(bl, 'という構造です。', 'という点です。', '言い回しを平易に'); const c = bl.find((x) => x.t === 'people').items[2]; ledger.push({ page: d.page, kind: '省略', before: 'ニコの国「—」', after: '', why: '元データに国の値がないため、行を出さない' }); void c; }
  b(n, { ...head(d, n), lens: LP[n].lens, blocks: bl }); end(d); }
// P29-31
const NV = { 29: '下にある四つの元素は、使えない力ではありません。先に出てこないだけです。必要な場面で、借りる方法を決めておきます。', 30: '法器と両手剣。自分から先に選ぶことは少なくても、必要な日は来ます。そのときの借り方です。', 31: '中位の三つと下位の二つ。迷ったときに先には浮かばない基準を、必要な場面で借ります。' };
for (const n of [29, 30, 31]) { const d = start(n); let bl = [lead(NV[n]), note('順位が低いことと、弱みがあることは別です。強く出すぎて困る場面のほうは、P32で読みます。', '先に、弱みの読み方')]; bl.push(links({ to: 'p32', k: '弱みとは何か', x: HEAD[32] }));
  for (const c of d.all('.nv-col')) { for (const k of d.all('.nv-k', c)) d.mark(k); }
  const row = (e) => ({ name: d.t('.nv-n', e), v: V(d.t('.nv-v', e)), x: d.all('p', e).map(d.x).join(' ') || d.x(e), icon: ICON[d.t('.nv-n', e)] });
  const mid = d.all('.nv-row.mid').map(row), low = d.all('.nv-row.low').map(row);
  if (mid.length) bl.push(H('中位　状況に応じて使えるもの'), { t: 'borrow', items: mid }); bl.push(H('下位　先には出てこないもの'), { t: 'borrow', items: low });
  if (n === 30) { const e = d.all('p').find((q) => q.textContent.startsWith('武器種は5つ')); d.mark(d.all('.nv-k')[1] || e); bl.push(note(d.x(e))); }
  for (const x of d.all('.nv-box')) { const k = d.t('.sp-k', x); bl.push(H(k), ...d.all('p', x).map((p) => P(d.x(p)))); }
  const th = li(d, '.sc-table thead th'), tr = d.all('.sc-table tbody tr').map((r) => [...r.children].map(d.x)); bl.push({ t: 'table', head: th, rows: tr });
  bl.push(H(d.t('.nv-weak .sec-t')), P(d.t('.nv-weak p')), fold('下位の読み方', P(d.t('p.lead')), P(d.t('.note-band')))); b(n, { ...head(d, n), blocks: bl }); end(d); }
// P32
{ const d = start(32); const w = d.all('.wkb').map((e) => ({ h: d.t('b', e), x: d.t('p', e), s: d.t('em', e) })); for (const e of d.all('.wkb')) d.mark(e); const bx = d.all('.nv-box').map((e) => ({ k: d.t('.sp-k', e), x: d.all('p', e).map(d.x) }));
  d.mark(d.el('.wk-rank')); const sm = d.x(d.el('p.small')); const sp = [d.t('.wk-sample .sp-k'), d.t('.wk-sample p')];
  b(32, { ...head(d, 32), blocks: [lead('弱みは、点の低さではありません。うまくいくことや、休むこと、人との関わりを、今まさに妨げている使い方のことです。'), H('弱みになる四つの形'), { t: 'steps', items: w }, H(sp[0]), P(sp[1]), H(bx[0].k), { t: 'list', items: bx[0].x }, H(bx[1].k), { t: 'list', items: bx[1].x }, P(sm), note(d.t('p.lead'))] });
  ledger.push({ page: d.page, kind: '省略', before: '元素7つの順位表の再掲', after: 'P04 を参照', why: 'P04 と同じ表' }); end(d); }
// P33-35
const DM = [['理解・戦略', ['O', 'REF', 'SD', 'UN']], ['関係・統合', ['A', 'N', 'REL', 'BE']], ['実行・持続', ['C', 'ROL', 'SE', 'AC']], ['発信・拡張', ['E', 'AGY', 'AUT', 'PO']]];
{ const d = start(33); const c = d.all('.dmc').map((e, i) => ({ k: d.t('.dmc-n', e), blocks: [P(d.t('.dmc-d', e)), { t: 'axes', keys: DM[i][1] }, P(d.t('.dmc-why', e))] })); for (const e of d.all('.dmc')) d.mark(e); const rest = d.x(d.all('.dm-matrix tr.rest')[0]); d.skip('.dm-matrix', '四つの束と軸の対応は、各束の中の目盛で示す');
  b(33, { ...head(d, 33), blocks: [lead(d.t('p.lead')), note('この四つは、束ねた軸の平均です。得意な仕事や能力を示すものではありません。', '読む前に'), { t: 'tabs', items: c }, H('どれにも入らない四つの軸'), P(rest.replace(/^.*?ST/, 'ST')), note(d.t('.note-band').replace(/^\*\*(.+?)\*\*/, '$1。'))] }); end(d); }
{ const d = start(34); d.mark(d.el('.dm-badge')); d.mark(d.el('.dm-alloc')); const bs = d.x(d.all('.dm-band p')[0]); d.mark(d.el('.dm-band')); const bx = d.all('.nv-box').map((e) => ({ k: d.t('.sp-k', e), x: d.all('p', e).map(d.x) }));
  b(34, { ...head(d, 34), blocks: [lead('四つのうち、平均がいちばん高いのは発信・拡張の58点。いちばん低いのは実行・持続の45点。離れているのは13点です。'), { t: 'domains', items: DM.map(([k, keys]) => ({ k, keys })) }, P(d.t('p.lead')), P(bs), H(bx[0].k), ...bx[0].x.map(P), H(bx[1].k), ...bx[1].x.map(P), note('二十軸を編集上まとめたETI独自の値です。確立された心理尺度ではなく、能力値・才能量・人口比を示すものではありません。', 'この平均からは言えないこと')] }); end(d); }
{ const d = start(35); const f = d.all('.ctf').map((e, i) => ({ s: ['入口', 'つなぐ', '支える'][i], h: d.t('b', e), x: d.t('p', e), n: d.t('em', e) })); for (const e of d.all('.ctf')) d.mark(e); const bx = d.all('.nv-box').map((e) => ({ k: d.t('.sp-k', e), x: d.all('p', e).map(d.x) })); const cs = d.all('.cs-row').map((e) => d.x(e).replace(/\*\*/g, '')); const csh = d.t('.ct-scenes .sp-k'); d.mark(d.el('.ct-scenes'));
  let bl = [lead('迷っている場で、方向を一つ示してみる。平均の高い発信・拡張から読むと、あなたの関わり方はそこから始まる流れになります。'), note('並び方は、四つの平均の大小から決めています。向いている職業や役割を示すものではありません。', '読む前に'), { t: 'steps', items: f }, P(d.t('p.lead')), ...bx.flatMap((v) => [H(v.k), ...v.x.map(P)]), H(csh), { t: 'list', items: [...new Set(cs)].filter((x) => x !== csh) }];
  bl = edit(bl, 'この領域をどう扱うかの計画は、次の段階のレポートで扱います。', '低いことは、能力の不足を示しません。', '未提供のレポートへの言及を削除（台帳 P35）');
  ledger.push({ page: d.page, kind: '改稿', before: 'START / CONNECT / SUSTAIN', after: '入口 / つなぐ / 支える', why: '3番目の英語が「実行・持続」の英語名と同じで、取り違えやすいため' }); b(35, { ...head(d, 35), blocks: bl }); end(d); }
// P36
{ const d = start(36); const tl = d.all('.tl').map((e) => { d.mark(e); return { k: d.t('.tl-k', e), h: d.t('.tl-q', e), rows: d.all('.tl-row', e).map((r) => [d.t('span', r), d.t('p', r)]) }; }); d.mark(d.el('.lm-wrap'));
  b(36, { ...head(d, 36), blocks: [lead('三つの視点に十枠ずつ、合わせて三十枠。その中に、二度、三度と現れる人がいます。'), { t: 'matrix' }, H(d.t('.overlap .sp-k')), ...d.all('.overlap p').map((e) => P(d.x(e))), H('三つの視点から得るもの'), { t: 'tabs', items: tl.map((v) => ({ k: v.k, blocks: [H(v.h), kv(...v.rows)] })) }, note(d.t('p.lead'))] }); end(d); }
// P37-38
const EX = { 37: '三つのうち、試すのは一つだけ。気づいた日に、一行だけ残します。毎日でなくて構いません。', 38: '人物をまねる必要はありません。借りるのは、一度きりの小さな行動です。' };
for (const n of [37, 38]) { const d = start(n); const c = d.all('.ex-card').map((e) => { const o = d.t('.ex-obs', e).replace(/\*\*.+?\*\*\s*/, ''); return { k: d.t('.ex-h i', e), h: d.t('.ex-t', e), x: d.t(':scope > p', e), o }; }); for (const e of d.all('.ex-card')) d.mark(e);
  const lg = d.all('.ex-log p').map((e) => { const day = d.t('span', e); return [day, d.x(e).slice(day.length).trim()]; }); d.mark(d.el('.ex-log')); const ck = d.x(d.el('.ex-check')); void ck; const cks = [...d.el('.ex-check').children].map((e) => e.textContent.replace(/^[□\s　]+/, '').trim()); d.mark(d.el('.ex-check'));
  b(n, { ...head(d, n), blocks: [lead(EX[n]), { t: 'choose', id: 'ex' + n, items: c }, H('記録の例'), kv(...lg), H(cks[0]), { t: 'list', items: cks.slice(1) }, fold('この実験の読み方', P(d.t('p.lead')), P(d.t('.note-band')))] }); end(d); }
// P39
{ const d = start(39); const ti = d.t('.cp-title').replace(/\s+/g, ''), sub = d.t('.cp-sub'); d.mark(d.el('.cp-head')); d.skip('.cp-grid', '三つの事実・並存・問いは P03 と同じ内容。P03 へつなぐ'); const wh = d.all('.cw-row > span').map((e) => { const s = e.textContent; const k = e.querySelector('b').textContent; d.mark(e); return { k, x: s.replace(k, '').trim(), to: 'p' + s.match(/P(\d\d)/)[1] }; }); const whk = d.t('.cp-when .sp-k');
  const cm = d.t('.cl-main'), cs = d.t('.cl-sub'); d.mark(d.el('.cp-meta'));
  const three = [['今の私', 'みんなの希望は聞けている。自分の希望は、最後まで言わないことがある。'], ['試す一言', '「私は歩くほうがいい。でも、先に一周つき合うよ」'], ['見直す問い', '一週間のうちに、自分の希望を先に言えた日はあったか。']];
  b(39, { ...head(d, 39), blocks: [lead(ti), { t: 'compass', items: three }, copy(three.map((v) => v[0] + '：' + v[1]).join('\n'), '三行をコピー'), H(whk), links(...wh.map((w) => ({ to: w.to, k: w.k, x: w.x }))), ...cm.split('\n').map(P), Q(cs), note(sub), links({ to: 'p03', k: '三つの事実へ戻る', x: 'あなたの核' })] }); end(d); }
// P40-46
const VD = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const SCN = { O: '新しい地方が開いた日。先に全体の地図を開くか、知っている道から入るか。', C: '樹脂の使い道を、朝に決めておくか。ログインしてから決めるか。', E: '見知らぬ人から参加申請が来た。声をかけるのが先か、様子を見るのが先か。', A: '自分は聖遺物、相手は武器素材。どちらの秘境へ先に行くか。', N: '高難度で二度続けて倒れた。次の一戦までに、気持ちはどれくらいで戻るか。', AGY: '誰も行き先を決めていない。最初の案を、自分が出すか。', REL: '相手の編成が、思っていたものと違った。自分の編成を変えるか、先に聞くか。', ROL: 'ずっと回復役を頼まれている。今日も引き受けるか、替わってもらうか。', REF: 'ボスに負けた。すぐ挑み直すか、動きを整理してからにするか。', AUT: 'みんなが薦める編成と、自分が使いたい編成が違う。', SD: '攻略を見る前に、自分で編成を考える時間をとるか。', ST: '同じ周回が一か月続いた。新しい遊び方を探したくなるか。', HE: '効率は落ちるけれど、景色のいい道がある。', AC: '高難度の星を、もう一つ取りにいくか。', PO: '遠征の段取りを決める役が空いている。', SE: '使い慣れた編成と、試していない編成。大事な戦いにどちらを持っていくか。', CO: '自分だけ遊び方が違う。合わせるか、そのまま続けるか。', TR: '毎年の祭りを、今年も同じ手順で回るか。', BE: '困っているフレンドがいる。自分の予定を後にするか。', UN: '初めての人と慣れた人が一緒の遠征。順番を、どう公平に決めるか。' };
for (const n of [40, 41, 42]) { const d = start(n); const it = d.all('.dict').map((e) => { d.mark(e); const nm = d.t('.dc-n', e); const po = [...e.querySelectorAll('.dc-poles > *')].map((x) => { const k = x.querySelector('b,span,i'); const kt = k ? k.textContent.trim() : ''; return [kt, x.textContent.trim().slice(kt.length).trim()]; }); return { name: nm, icon: ICON[nm], s: d.t('.dc-s', e), v: V(d.t('.dc-sc', e)), def: d.t('.dc-def', e), rows: po, warn: d.t('.dc-warn', e).replace(/^\**誤解しやすい点\**\s*/, '') }; });
  b(n, { ...head(d, n), blocks: [lead('語を選ぶと、意味とあなたの点が開きます。並びは、あなたの順位です。'), { t: 'dict', items: it }, note(d.t('p.lead'))] }); end(d); }
for (const n of [43, 44, 45, 46]) { const d = start(n); const it = d.all('.dict').map((e) => { d.mark(e); const code = d.t('.dc-code', e); const nm = d.t('.dc-n', e).split('｜')[0]; let po = [...e.querySelectorAll('.dc-poles > *')].map((x) => { const k = x.querySelector('b,span,i'); const kt = k ? k.textContent.trim() : ''; return [kt, x.textContent.trim().slice(kt.length).trim()]; });
    if (n >= 45) { const nw = VD[code]; ledger.push({ page: d.page, kind: '改稿', before: `${nm}：${po.map((x) => x.join(' ')).join('／')}`, after: `高い時 ${nw[0]}／低い時 ${nw[1]}`, why: '10項目すべてが同じ文だったため、設問の内容に沿って書き分けた（旧版は未変更）' }); po = [['高い時', nw[0]], ['低い時', nw[1]]]; }
    const g = { code, name: nm, def: d.t('.dc-def', e), rows: po, warn: d.t('.dc-warn', e).replace(/^\**誤解しやすい点\**\s*/, ''), scene: SCN[code] }; gloss[code] = g; return { ax: code }; });
  b(n, { ...head(d, n), blocks: [lead('語を選ぶと、定義と、あなたの点と、考える場面が開きます。'), { t: 'dict', items: it }, note(d.t('p.lead'))] }); end(d); }
export { ledger };

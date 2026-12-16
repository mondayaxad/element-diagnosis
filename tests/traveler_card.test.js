// 旅人の記録（仮称）β1 カードメーカーの回帰テスト（ブラウザ不要の部分）。
//   ・正式データ：タイプ名は js/type-report-texts.js の TYPE_NAME と同じ、35タイプがそろう、生成物が最新。
//   ・入力の整形：上限（名前24・推し3・ひとこと70・タグ6・AR1〜60）、未知の値を捨てる、性別は初期で表示しない。
//   ・活動時間：終了が開始以前なら「翌」。
//   ・投稿文に名前・自由記述を入れない。
//   ・作成画面はサーバーへ何も送らない（fetch・Supabase・決済の参照が無い）。本番ドメインでは準備中だけ。
//   ・公開ファイル・noindex の設定。
//   実行: node --test tests/traveler_card.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const D = require('../js/traveler-data.js');
const C = require('../js/traveler-card.js');

function typeNames() {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/type-report-texts.js'), 'utf8'), ctx);
  return ctx.window.ED_TYPE_REPORT_TEXTS.TYPE_NAME;
}

test('正式データ：35タイプ（PY/HY/CR/EL/AN/GE/DE × SW/CM/PL/CT/BW）の名前が TYPE_NAME と一致する', () => {
  const names = typeNames();
  const codes = Object.keys(D.TYPES);
  assert.equal(codes.length, 35);
  for (const e of D.ELEMENTS) for (const w of D.WEAPONS) {
    const t = D.TYPES[e.code + w.code];
    assert.ok(t, e.code + w.code);
    assert.equal(t.name, names[e.ja][w.ja]);
    assert.equal(t.element, e.key);
    assert.equal(t.weapon, w.key);
    assert.match(t.keywords, /^[^・]+(・[^・]+){2}$/);
  }
  assert.equal(D.TYPES.ANSW.name, '随風者');
});

test('正式データ：元素の色・記章のパスが仕様どおり、記章の画像が存在する', () => {
  const want = { pyro: '#c84a20', hydro: '#2a7aaa', cryo: '#4a80c0', electro: '#9040d0', anemo: '#3a8a60', geo: '#a07830', dendro: '#4a8020' };
  for (const e of D.ELEMENTS) {
    assert.equal(e.color, want[e.key]);
    assert.ok(fs.existsSync(path.join(ROOT, 'assets/emblems/2026-autumn/record', e.key + '.png')), e.key);
  }
});

test('正式データ：js/traveler-data.js が生成スクリプトの結果と一致する', () => {
  execFileSync(process.execPath, [path.join(ROOT, 'scripts/build-traveler-data.mjs'), '--check'], { stdio: 'pipe' });
});

test('タグ：入力先ごとの分類（第35回）、お酒の分類なし、重複なし', () => {
  assert.deepEqual(D.TAG_GROUPS.map((g) => g.label), ['原神で好きなこと', 'ゲーム以外の趣味', '創作・活動', '私との付き合い方', '心理', '価値観', 'グルメ', '生活']);
  const all = D.TAG_GROUPS.flatMap((g) => g.tags).concat(D.TIME_TAGS);
  assert.equal(new Set(all).size, all.length);
  assert.ok(!all.some((t) => /酒|ビール|ワイン/.test(t)));
  assert.ok(all.includes('世界探索') && all.includes('推しを極める') && all.includes('高難度攻略'));
  assert.ok(!all.includes('螺旋挑戦') && !all.includes('高難度挑戦'));
  // 古い名前は同じ意味の新しい名前へ（どれも一覧にある名前）
  for (const v of Object.values(D.TAG_ALIAS)) assert.ok(all.includes(v), v);
});

test('入力の整形：上限で切る・未知の値を捨てる・初期の性別は表示しない', () => {
  const s = C.normalizeState({
    theme: 'gold', accent: 'x', name: 'あ'.repeat(40), gender: 'unknown',
    oshi: ['一', '', '二', '三', '四'], ar: '999', devices: ['PC', 'Switch', 'iOS'], vc: 'maybe',
    bio: 'い'.repeat(100), eti: { show: true, code: 'ZZZZ' },
    favorites: ['anemo', 'void'], tags: ['探索好き', '探索好き', '存在しない', '読書', '夜型', '猫好き', '料理好き', '映画', '写真'],
    image: { zoom: 99, cx: -3, cy: 'a', flip: 1 },
  }, D);
  assert.equal(s.theme, 'night');
  assert.equal(s.accent, 'auto');
  assert.equal(C.textLength(s.name), 24);
  assert.equal(s.gender, 'hidden');
  assert.deepEqual(s.oshi, ['一', '二', '三']);
  assert.equal(s.ar, '60');
  assert.deepEqual(s.devices, ['PC', 'iOS']);
  assert.equal(s.vc, 'hidden');
  assert.equal(C.textLength(s.bio), 70);
  assert.equal(s.eti.show, false);
  assert.equal(s.eti.code, '');
  assert.deepEqual(s.favorites, ['anemo']);
  assert.equal(s.tags.length, 6);
  assert.ok(!s.tags.includes('存在しない'));
  assert.deepEqual(s.image, { zoom: 4, cx: 0, cy: 0.5, flip: false });
  assert.equal(C.normalizeState({ ar: '0' }, D).ar, '1');
  assert.equal(C.defaultState().gender, 'hidden');
});

test('MBTI：16 タイプから選ぶ。初期は表示しない。ETI は診断結果の 4 文字のコードが称号の下に自動で入る', () => {
  assert.equal(C.MBTI_TYPES.length, 16);
  assert.ok(C.MBTI_TYPES.every((t) => /^[EI][NS][TF][JP]$/.test(t)));
  assert.equal(new Set(C.MBTI_TYPES).size, 16);
  assert.equal(C.defaultState().mbti, '');
  assert.equal(C.normalizeState({ mbti: 'infp' }, D).mbti, 'INFP');
  assert.equal(C.normalizeState({ mbti: 'XXXX' }, D).mbti, '');
  assert.equal(Object.fromEntries(C.visibleItems(C.normalizeState({}, D), D))['MBTI'], '表示しない');
  assert.equal(Object.fromEntries(C.visibleItems(C.normalizeState({ mbti: 'ENTP' }, D), D))['MBTI'], 'ENTP');
  const card = fs.readFileSync(path.join(ROOT, 'js/traveler-card.js'), 'utf8');
  assert.match(card, /if \(state\.mbti\) cells\.push\(\{ label: 'MBTI', value: state\.mbti \}\);/);
  assert.match(card, /fillTrackedCenter\(ctx, type\.code, EMBLEM\.x, 309,/);
  for (const code of Object.keys(D.TYPES)) assert.match(code, /^[A-Z]{4}$/, code);
});

test('年齢：初期は表示しない。年代・前半後半・直接入力から選び、掲載を選んだ時だけ出す', () => {
  assert.equal(C.defaultState().age.mode, 'hidden');
  assert.equal(C.ageText(C.normalizeState({}, D)), '');
  assert.equal(C.ageText(C.normalizeState({ age: { mode: 'decade', decade: '30' } }, D)), '30代');
  assert.equal(C.ageText(C.normalizeState({ age: { mode: 'half', decade: '20', half: 'late' } }, D)), '20代後半');
  assert.equal(C.ageText(C.normalizeState({ age: { mode: 'half', decade: '20' } }, D)), '20代前半');
  assert.equal(C.ageText(C.normalizeState({ age: { mode: 'exact', value: '27' } }, D)), '27歳');
  assert.equal(C.ageText(C.normalizeState({ age: { mode: 'exact', value: '' } }, D)), '');
  assert.equal(C.normalizeState({ age: { mode: 'exact', value: '150' } }, D).age.value, '99');
  assert.equal(C.normalizeState({ age: { mode: 'x', decade: '70', half: 'mid' } }, D).age.mode, 'hidden');
  assert.equal(C.normalizeState({ age: { decade: '70' } }, D).age.decade, '20');
  // 非公開の値は確認一覧でも「表示しない」
  assert.equal(Object.fromEntries(C.visibleItems(C.normalizeState({ age: { mode: 'hidden', value: '27' } }, D), D))['年齢'], '表示しない');
});

test('入力の整形：絵文字は書記素で数え、制御文字・双方向制御文字を除く', () => {
  assert.equal(C.textLength('👨‍👩‍👧‍👦🌸'), 2);
  assert.equal(C.cleanText('a‮b\u0007c\n d', 10), 'abc d');
  assert.equal(C.cleanText('x\n\n\ny', 10, true), 'x\ny');
});

test('活動時間：終了が開始以前なら「翌」、0:00 終了は 24:00', () => {
  assert.equal(C.formatActiveTime('21:00', '00:00'), '21:00–24:00');
  assert.equal(C.formatActiveTime('23:30', '02:00'), '23:30–翌2:00');
  assert.equal(C.formatActiveTime('09:00', '18:30'), '9:00–18:30');
  assert.equal(C.formatActiveTime('20:00', '20:00'), '20:00–翌20:00');
  assert.equal(C.formatActiveTime('25:00', '01:00'), '');
});

test('見本：本人の情報と区別できるよう sample の印を持つ。白紙の状態は印なし', () => {
  assert.equal(C.normalizeState(C.sampleState(), D).sample, true);
  assert.equal(C.normalizeState(C.defaultState(), D).sample, false);
});

test('投稿文：名前・推し・ひとことなどの自由記述を入れず、テスター版では ETI も入れない', () => {
  const s = C.normalizeState(Object.assign(C.sampleState(), { name: '秘密の名前', bio: '自由記述', oshi: ['推しX'] }), D);
  const t = C.shareText(s, D, 'https://element-diagnosis-five.vercel.app/');
  assert.doesNotMatch(t, /秘密の名前|自由記述|推しX/);
  assert.equal(C.ETI_SELF_SELECT, false);
  assert.doesNotMatch(t, /ETI|自己選択/);
});

test('公開前の確認：性別は選ぶまで「表示しない」、テスター版では ETI の項目を出さない', () => {
  const items = Object.fromEntries(C.visibleItems(C.normalizeState(C.sampleState(), D), D));
  assert.equal(items['性別'], '表示しない');
  assert.equal(items.ETI, undefined);
  const card = fs.readFileSync(path.join(ROOT, 'js/traveler-card.js'), 'utf8');
  assert.doesNotMatch(card, /'ETI 自己選択'/);
  assert.match(fs.readFileSync(path.join(ROOT, 'traveler.html'), 'utf8'), /id="etiField" hidden/);
});

test('作成画面：サーバーへ送信しない（fetch・XHR・Supabase・決済・API の参照がない）', () => {
  for (const f of ['js/traveler-studio.js', 'js/traveler-card.js', 'js/traveler-data.js', 'traveler.html']) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.doesNotMatch(src, /\bfetch\s*\(|XMLHttpRequest|sendBeacon|supabase|stripe|checkout|\/api\//i, f);
  }
});

test('作成画面：本番ドメインでは準備中だけを出して作成画面を動かさない', () => {
  const src = fs.readFileSync(path.join(ROOT, 'js/traveler-studio.js'), 'utf8');
  const gate = src.indexOf("if (location.hostname === PRODUCTION_HOST)");
  assert.ok(gate > 0);
  assert.ok(gate < src.indexOf("$('studio').hidden = false"));
  assert.match(src, /PRODUCTION_HOST = 'element-diagnosis-five\.vercel\.app'/);
});

test('段階の比較見本：opts.compare が無ければ上位の意匠を描かない。保存は常に段階0で描き直す', () => {
  const src = fs.readFileSync(path.join(ROOT, 'js/traveler-card.js'), 'utf8');
  // 第33回：段階は診断（比較見本 opts.compare か、確かめた値 opts.verified の時だけ）から決める
  assert.match(src, /var diag = opts\.diag && \(opts\.compare === true \|\| opts\.verified === true\) \? opts\.diag : null;/);
  assert.match(src, /var tier = crest\.tier, litTier = crest\.lit;/);   // 第36回：点灯は本人の段階（lit）、背景は上限（tier）
  const st = fs.readFileSync(path.join(ROOT, 'js/traveler-studio.js'), 'utf8');
  assert.match(st, /C\.draw\(out\.getContext\('2d'\), es, assetsFor\(state\.theme\), \{ data: D, tier: 0, paidTheme: pt \}\)/);
  assert.match(st, /if \(tier > 0 \|\| state\.sample \|\| !state\.name \|\| tryOn \|\| tryTheme\) return;/);
});

test('公開ファイル・検索の方針：traveler は公開リストにあり、noindex（meta・ヘッダー）、sitemap に載せない', () => {
  const B = require('../scripts/build-public.js');
  const { files, problems } = B.listPublicFiles();
  assert.deepEqual(problems, []);
  for (const f of ['traveler.html', 'js/traveler-data.js', 'js/traveler-card.js', 'js/traveler-studio.js']) assert.ok(files.includes(f), f);
  const html = fs.readFileSync(path.join(ROOT, 'traveler.html'), 'utf8');
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  const v = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const h = v.headers.find((x) => x.source === '/traveler{/}?');
  assert.ok(h && h.headers.some((x) => x.key === 'X-Robots-Tag' && /noindex/.test(x.value)));
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8'), /traveler/);
  assert.equal(require('../scripts/seo-policy.js').PAGES['traveler.html'].policy, 'noindex');
});

test('画像：画像の矩形は枠を必ず覆う（拡大・位置の端でも隙間を作らない）', () => {
  const img = { naturalWidth: 1200, naturalHeight: 1600 };
  for (const theme of C.THEMES) {
    const box = C.layoutFor(theme).photo;
    for (const im of [{ zoom: 1, cx: 0, cy: 0 }, { zoom: 1, cx: 1, cy: 1 }, { zoom: 3, cx: 0.2, cy: 0.9 }]) {
      const r = C.imageRect(img, box, im);
      assert.ok(r.x <= box.x + 1e-6 && r.y <= box.y + 1e-6, theme);
      assert.ok(r.x + r.w >= box.x + box.w - 1e-6 && r.y + r.h >= box.y + box.h - 1e-6, theme);
    }
  }
});

test('作成画面の配色：文字色（本文・補足・控えめ）は、どの背景でもコントラスト 4.5:1 以上', () => {
  const html = fs.readFileSync(path.join(ROOT, 'traveler.html'), 'utf8');
  const v = (name) => { const m = html.match(new RegExp('--' + name + ':\\s*(#[0-9a-f]{6})', 'i')); assert.ok(m, name); return m[1]; };
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  for (const fg of ['fg', 'muted', 'faint', 'accent', 'warn']) for (const bg of ['bg', 'bg2', 'panel', 'panel2', 'field']) {
    const r = ratio(v(fg), v(bg));
    assert.ok(r >= 4.5, `--${fg} on --${bg}: ${r.toFixed(2)}`);
  }
});

test('マイページの入口：本番ドメインでは出さず、診断データ・購入状態を渡さない。作成画面はマイページへ戻れる', () => {
  const html = fs.readFileSync(path.join(ROOT, 'mypage.html'), 'utf8');
  const m = html.match(/function mpTravelerHtml\(\) \{[\s\S]*?\n\}/);
  assert.ok(m, 'mpTravelerHtml');
  assert.match(m[0], /if \(location\.hostname === 'element-diagnosis-five\.vercel\.app'\) return '';/);
  assert.match(m[0], /href="\/traveler\?from=mypage"/);
  assert.doesNotMatch(m[0], /\$\{[^}]*(record|session|type|code|purchase|uid)/i);
  // 旧マイページは廃止：私の記録（入口）の画面に渡す（旗が無い時はカードの欄の代わりに出す）
  assert.match(html, /traveler: mpTravelerHtml\(\), account: mpAccountHtml\(userOrUid\)/);
  // 運営者の指示（2026-12-16）：プロフィールカードは「私のページ」で作るので、私の記録（入口）には出さない
  const sm = fs.readFileSync(path.join(ROOT, 'js/starconnect-mypage.js'), 'utf8');
  assert.match(sm, /hubHtml\(H, P, rev\) \+ \(P\.rediag \|\| ''\)/);
  assert.doesNotMatch(sm, /function cardHtml\(|id="sc-cardbox"/);
  const st = fs.readFileSync(path.join(ROOT, 'js/traveler-studio.js'), 'utf8');
  assert.match(st, /get\('from'\) === 'mypage'/);
});

test('素材：夜の背景と元素の帯を配信し、図形の仮人物は配信しない。保存の前に読み込みを待つ。完成見本は配信しない', () => {
  const B = require('../scripts/build-public.js');
  const { files } = B.listPublicFiles();
  assert.ok(!files.some((f) => /portrait-placeholder/.test(f)), '図形の仮人物は完成デモに使わない');
  assert.ok(files.includes('assets/traveler/night/bg-free.jpg'));
  for (const k of ['pyro', 'hydro', 'anemo', 'electro', 'dendro', 'cryo', 'geo']) assert.ok(files.includes(`assets/traveler/night/edge-${k}.webp`), k);
  for (const k of ['pyro', 'hydro', 'anemo', 'electro', 'dendro', 'cryo', 'geo']) assert.ok(files.includes(`assets/traveler/icons/${k}.webp`), 'icon ' + k);
  assert.ok(!files.some((f) => f.startsWith('docs/')), '開発用資料（docs/traveler/reference）は配信しない');
  const st = fs.readFileSync(path.join(ROOT, 'js/traveler-studio.js'), 'utf8');
  assert.match(st, /var SAMPLE_PORTRAIT = null;/);
  assert.doesNotMatch(st, /portrait-placeholder/);
  assert.match(st, /return whenReady\(\)\.then/);
  // 保存用 canvas とプレビューで文字の組み方（言語）を揃える
  assert.match(st, /out\.setAttribute\('lang', 'ja'\)/);
  assert.match(fs.readFileSync(path.join(ROOT, 'js/traveler-card.js'), 'utf8'), /if \('lang' in ctx\) ctx\.lang = 'ja';/);
  // 夜：斜線入りの背景（assets.background）を敷き、段階3以上は元素の帯（assets.edges）を重ねる
  const card = fs.readFileSync(path.join(ROOT, 'js/traveler-card.js'), 'utf8');
  assert.match(card, /drawBackground\(ctx, state\.theme, pal, pal\.accent, assets && assets\.background, el\.key\)/);
  // 背景の色は元の青緑を土台に、元素の色へ少しだけ寄せる
  assert.match(card, /var NIGHT_BG_TINT_MIX = 0\.\d+;/);
  assert.match(card, /assets\.icons\[key\]/);
  assert.match(card, /assets\.iconsGray\[key\]/);
  assert.match(card, /assets\.edges\[edgeKey\]/);
  for (const f of ['docs/traveler/ASSETS.md', 'docs/traveler/PRODUCTION_GUIDE.md']) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
});

test('フリー版 v2（星縁）：承認前は風だけ。共通テンプレートは元素ごとの設定で切り替える', () => {
  // 風（2026-12-07 承認）と氷（同日の氷元素展開指示）。残りの元素は従来のまま
  assert.deepEqual(Object.keys(C.NIGHT_FREE_V2), ['anemo', 'cryo', 'electro', 'pyro', 'dendro', 'geo', 'hydro']); // 雷・炎・草・岩・水は 2026-12-10 の素材で追加
  assert.equal(C.freeV2('night', 'anemo'), true);
  assert.equal(C.freeV2('night', 'cryo'), true);
  assert.equal(C.freeV2('night', 'electro'), true);
  assert.equal(C.freeV2('night', 'pyro'), true);
  assert.equal(C.freeV2('night', 'dendro'), true);
  assert.equal(C.freeV2('night', 'geo'), true);
  assert.equal(C.freeV2('night', 'hydro'), true);
  assert.equal(C.freeV2('silver', 'cryo'), false);
  assert.equal(C.freeV2('silver', 'anemo'), false);
  assert.equal(C.freeV2('edge', 'anemo'), false);
  const card = fs.readFileSync(path.join(ROOT, 'js/traveler-card.js'), 'utf8');
  for (const f of ['freeFrame', 'freeEmblem', 'emblemStar', 'freeTitle', 'freeBrand', 'freeDivider', 'freeLayers', 'freeBackdrop']) assert.match(card, new RegExp('function ' + f + '\\('), f);
  // 風の素材（4/4 の遠景と 2/4・3/4 の気流）が公開リストに入る。旧パッケージの白銀枠・円環・前景は使わない
  const { files } = require('../scripts/build-public.js').listPublicFiles();
  for (const n of ['bg', 't3', 't5']) assert.ok(files.includes(`assets/traveler/night/anemo/${n}.webp`), n);
  for (const n of ['bg', 't3', 't5']) assert.ok(files.includes(`assets/traveler/night/cryo/${n}.webp`), 'cryo ' + n);
  for (const n of ['bg', 't3', 't5']) assert.ok(files.includes(`assets/traveler/night/electro/${n}.webp`), 'electro ' + n);
  // 雷：氷と同じ切り替え（2/4 右下の稲妻 → 3/4 右端と下辺＋ごく薄い紫 → 4/4 専用の遠景）
  for (const n of ['bg', 't3', 't5']) assert.ok(files.includes(`assets/traveler/night/pyro/${n}.webp`), 'pyro ' + n);
  for (const n of ['bg', 't3', 't5']) assert.ok(files.includes(`assets/traveler/night/dendro/${n}.webp`), 'dendro ' + n);
  for (const n of ['bg', 't3', 't5']) assert.ok(files.includes(`assets/traveler/night/geo/${n}.webp`), 'geo ' + n);
  for (const n of ['bg', 't3', 't5']) assert.ok(files.includes(`assets/traveler/night/hydro/${n}.webp`), 'hydro ' + n);
  for (const el of [C.NIGHT_FREE_V2.electro, C.NIGHT_FREE_V2.pyro, C.NIGHT_FREE_V2.dendro, C.NIGHT_FREE_V2.geo, C.NIGHT_FREE_V2.hydro]) {
  assert.equal(el.layers.find((l) => l.src === 't3').alpha[5], 0);
  assert.equal(el.layers.find((l) => l.src === 't5').alpha[6], 0);
  assert.equal(el.tint.alpha[6], 0);
  assert.ok(el.tint.alpha[5] > 0 && el.tint.alpha[5] <= 0.08);
  }
  // 元素ごとの夜の背景（風以外の6元素。風は共通の背景のまま）。4/4 の v2 は専用の遠景
  for (const k of ['pyro', 'hydro', 'electro', 'dendro', 'cryo', 'geo']) assert.ok(files.includes(`assets/traveler/night/bg-${k}.jpg`), k + ' bg');
  assert.ok(!files.includes('assets/traveler/night/bg-anemo.jpg'));
  assert.match(card, /else if \(assets && assets\.bases && imgReady\(assets\.bases\[el\.key\]\)\) drawBackground\(ctx, state\.theme, pal, pal\.accent, assets\.bases\[el\.key\], null\);/);
  // 氷：2/4 と 3/4 は重ねず切り替え、3/4 だけごく薄い寒色の色調、4/4 は専用の遠景
  const cl = C.NIGHT_FREE_V2.cryo.layers;
  assert.equal(cl.find((l) => l.src === 't3').alpha[5], 0);
  assert.equal(cl.find((l) => l.src === 't5').alpha[6], 0);
  assert.equal(C.NIGHT_FREE_V2.cryo.tint.alpha[6], 0);
  assert.ok(C.NIGHT_FREE_V2.cryo.tint.alpha[5] > 0 && C.NIGHT_FREE_V2.cryo.tint.alpha[5] <= 0.08);
  for (const n of ['frame', 'ring', 't6']) assert.ok(!files.includes(`assets/traveler/night/anemo/${n}.webp`), n);
  // 最終改修指示書：カードは 4 段階（0/3/5/6 → 1〜4）。紋章の四芒星は上・右・下・左の順に 1〜4 個（上下は縦長・左右は横長）
  assert.deepEqual([0, 3, 5, 6].map(C.cardStage), [1, 2, 3, 4]);
  assert.match(card, /var sp = k % 2 === 0 \? E\.star : E\.side;/);
  assert.match(card, /emblemStar\(ctx, [^;]*, k < n, glowColor(, light)?(, P)?\)/);
  // 銀細工は解放した象限ごとに加わり、4/4 で一周する
  assert.match(card, /var done = n >= 4 \|\| q < n - 1;/);
  // プロフィールは小さなラベル＋値（年齢・性別は本人が掲載を選んだ時だけ）
  for (const l of ["'OSHI'", "'AGE'", "'GENDER'", "'AR'", "'VC'", "'ACTIVE HOURS'", "'PLATFORM'"]) assert.ok(card.includes("label: " + l), l);
  assert.match(card, /if \(ageText\(state\)\) cells\.push/);
  assert.match(card, /if \(state\.gender !== 'hidden'\) cells\.push/);
  // 4/4 だけ専用の遠景（1〜3/4 は従来の夜紺の質感）。気流は 2/4 と 3/4 で切り替える（同時に重ねない）
  assert.match(card, /if \(v2set && tier >= 6 && imgReady\(v2set\.background\)\) freeBackdrop\(/);
  const ly = C.NIGHT_FREE_V2.anemo.layers;
  assert.equal(ly.find((l) => l.src === 't3').alpha[5], 0);
  assert.equal(ly.find((l) => l.src === 't5').alpha[6], 0);
  // 称号は 2/4 以降・実際の類型名から。紋章の元素は無料版＝テーマ元素、診断連携後＝診断の元素
  // 第33回：診断済みならタイプ名を出す（カードの元素が違って 1/4 でも、形とタイプ名は診断のまま）
  assert.match(card, /if \(type\) freeTitle\(ctx, type, pal\)/);
  assert.match(card, /var crestIcon = assets && assets\.marks && assets\.marks\[crest\.markKey\];/);
  // 武器・国家・属性の羅列と ETI の段階ラベルは v2 のカードに出さない。旧の菱形バッジも使わない
  assert.match(card, /if \(type && !v2\) \{\n      colRows\[2\]\.push\(typeEl\.ja \+ ' × ' \+ typeW\.ja\);/);
  assert.match(card, /if \(tier >= 3 && type && !v2\) drawBadge\(/);
  // 性格紹介は 3/4 以降
  assert.match(card, /if \(v2 && tier >= 5\) \{/);
  // 編集画面の「好きな元素」はカードと同じ新しい元素アイコン
  assert.match(fs.readFileSync(path.join(ROOT, 'js/traveler-studio.js'), 'utf8'), /img\.src = '\/assets\/traveler\/icons\/' \+ e\.key \+ '\.webp'/);
  // 編集画面の比較見本は 1/4〜4/4 で表示する
  assert.match(fs.readFileSync(path.join(ROOT, 'js/traveler-studio.js'), 'utf8'), /label: '未診断'.*label: '完全解析済み'/);
  // MONDAY は Cormorant の立体（ローマン）で描くため、読み込みに含める
  assert.match(fs.readFileSync(path.join(ROOT, 'traveler.html'), 'utf8'), /Cormorant\+Garamond:ital,wght@0,500;1,500;1,600/);
  assert.match(fs.readFileSync(path.join(ROOT, 'js/traveler-studio.js'), 'utf8'), /500 16px "Cormorant Garamond"', 'MONDAY'/);
});

test('白銀 v2：炎の 4 段階の背景・紋章の位置・明るい配置', () => {
  assert.deepEqual(Object.keys(C.SILVER_FREE_V2), ['pyro', 'hydro', 'electro', 'anemo', 'cryo', 'geo', 'dendro']); // 2026-12-11：白銀は 7 元素すべて
  assert.equal(C.silverV2('silver', 'pyro'), true);
  for (const k of ['pyro', 'hydro', 'electro', 'anemo', 'cryo', 'geo', 'dendro']) assert.equal(C.silverV2('silver', k), true);
  assert.equal(C.silverV2('night', 'pyro'), false);
  const cfg = C.SILVER_FREE_V2.pyro;
  assert.deepEqual([0, 3, 5, 6].map((t) => C.silverStageKey(cfg, t)), ['s1', 's2', 's3', 's4']);
  const { files } = require('../scripts/build-public.js').listPublicFiles();
  for (const el of ['pyro', 'hydro', 'electro', 'anemo', 'cryo', 'geo', 'dendro']) for (const n of ['s1', 's2', 's3', 's4']) assert.ok(files.includes(`assets/traveler/silver/${el}/${n}.webp`), el + n);
  const lay = C.layoutFor('silver', true);
  assert.equal(lay.light, true);
  // 紋章は見出しの右・左の文字の列の上端（画像の楕円にかからない）
  const SC = C.SILVER_CREST, W = C.SILVER_WINDOW;
  const edgeAt = (y) => W.cx - W.rx * Math.sqrt(1 - Math.pow((y - W.cy) / W.ry, 2));
  assert.ok(SC.x + 92 * SC.s < lay.text.x + lay.text.w);
  assert.ok(SC.tx + SC.maxW < edgeAt(SC.y));
});

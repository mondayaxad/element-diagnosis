#!/usr/bin/env node
// 公開してよいファイルだけを dist/ へコピーする（Vercel の outputDirectory）。
//   実行: node scripts/build-public.js            （dist/ を作り直して検証。問題があれば終了コード 1）
//         node scripts/build-public.js --check    （dist/ を作らずに API の import だけ確かめる）
//
// 方針
//   ・リポジトリ直下を丸ごと配信しない。下の PUBLIC_FILES・PUBLIC_DIRS に書いたものだけをコピーする。
//     ディレクトリ指定は「そのディレクトリ直下・指定の拡張子だけ」（再帰しない）。
//   ・api/ は Vercel Functions として従来どおり別にビルドされる（dist/ にはコピーしない）。
//     lib/ は API の require 先として残すが、静的には公開しない。
//   ・コピー後に dist/ を検証する：許可リストのファイルがそろっているか、公開禁止のものが混ざっていないか、
//     HTML・JS が参照するローカルパスが dist/ に存在するか、API の import が解決できるか。
//
// 配信しない（リポジトリには残す・削除や内容変更はしない。2026-10-07 決定）
//   gensokouro.html、diagnosis-ui-demo.html、index-demo-v3.html、ogp-card-demo.html、result-save-demo.html、
//   js/ogp-fixtures.mjs、直下の旧 JS 7本（ETI_v2_QUESTIONS_100.js、characters118_v2.js、eti_v2_answer_collection.js、
//   eti_v2_engine.js、eti_v2_prototypes.js、eti_v2_quiz_ui.js、eti_v2_save.js）、index-test.html
//
// 解決済み（2026-11-24）
//   type/*.html（35件）の og:image が実体の無い /thumbs/x_card_XXXX.png を指していた件は、
//   タイプ解説専用の OGP 画像 assets/ogp/types/<CODE>.jpg（scripts/build-ogp-type-cards.mjs）に差し替えて解消した。
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT_DIR = 'dist';

// A. 公開必須（明示的な許可リスト）
const PUBLIC_FILES = [
  'index.html',
  'mypage.html',
  'report.html',
  'report_sample.html',
  'privacy.html',
  'terms.html',
  'tokushoho.html',                                           // 特定商取引法に基づく表記（購入の入口からリンク。検索に出す）
  'complete-analysis.js',
  'diagnosis-save.js',
  'ogp.jpeg',
  'purchase-complete.html',                                   // 購入完了ページ（Stripe の戻り先。noindex）
  'report-link.html',                                         // レポート固有リンクの入口（#t=。noindex・no-referrer）
  'type-report.html',                                         // タイプ別レポートの固有リンクの入口（#t=。noindex・no-referrer）
  'js/eti-flags.js', 'js/eti-ui.js', 'assets/eti/night-lake.webp', 'assets/eti/top-emblem.webp', // 結果ページの部品と切り替え・夜の湖（入口・結果を開く演出）
  'js/orbit-characters.js', 'js/orbit-engine.js', 'js/orbit-reveal.js', 'assets/orbit/orbit.css', // 結果を開く演出（元素診断・邪眼診断で共通）
  'js/eti-share.js', 'assets/eti/eti.css',                     // X の投稿画面（本番以外は模擬）／設問・結果の見た目
  'js/report-purchase.js',                                    // 申込・固有リンク・マイページへの登録（全入口で共通）
  'js/lens-constellation.js',                                 // 完全解析の三つの人物像の図（宝石の惑星と星の軌道）
  'js/sample-buy.js',                                         // サンプルページの申込欄
  'js/guest-purchase.js',
  'js/nav-busy.js',
  'js/sample-return.js',                                       // 完全解析サンプルの「申し込みに戻る」
  'js/ga.js',
  'js/type-page.js',                                          // タイプ解説ページの診断への導線の計測（type_diagnosis_cta_click）
  'js/type-detail.js',                                        // タイプ解説ページ（type-v2）：一覧へ戻る時の元素・Preview 専用の欄
  'js/type-report-texts.js',                                  // タイプ別レポート（report.html）：最新の解説文とタイプ名
  'js/return-to.js',                                          // 邪眼診断から来た人を、マイページ・規約などから邪眼診断へ戻す
  'complete-sample.html',                                     // 完全解析サンプル（結果ページの完全解析の欄からだけリンク・noindex）
  'assets/ogp/ogp-top-20261009.jpg',                          // TOP・完全解析サンプルの OGP（1200×630）
  'assets/ogp/jagan-top-20261112.jpg',                        // 邪眼診断の各ページの OGP（1200×630。X 共有の結果カードとは別）
  'robots.txt',
  'google4a667902d1176c3c.html',                               // Google Search Console の所有権確認（内容は1行だけ。削除すると確認が外れる）
  'sitemap.xml',
  'js/ETI_v2_QUESTIONS_100.js',
  'js/auth-providers.js',
  'js/characters118_v2.js',
  'js/characters118_v2_1.js',
  'js/characters124_v2_2.js',
  'js/diagnosis-record-check.js',
  'js/eti_mirror_selection_v21.js',
  'js/eti_v2_answer_collection.js',
  'js/eti_v2_engine.js',
  'js/eti_v2_legacy_adapter.js',
  'js/eti_v2_mirror_resolver.js',
  'js/eti_v2_prototypes.js',
  'js/eti_v2_save.js',
  'js/registration-onboarding.js',
  'js/jagan-flags.js',                                        // 邪眼診断の表示の切り替え
  'js/jagan-mypage.js',                                       // マイページの「邪眼診断の記録」
  'assets/backgrounds/quiet-starry-lake.jpg',
  'seien.html',                                               // 星縁（仮）交流デモ（Preview 限定。本番ドメインでは準備中だけ。noindex。scripts/build-seien-html.mjs）
  'js/seien-pair.js',                                         // 同・二人の相性解析の計算（第15回）
  'js/seien-pair-report.js',                                  // 同・相性解析レポート通常版（14章・第39回）
  'js/sc-product-covers.js', 'js/sc-motifs.js', 'js/sc-mirror.js', 'assets/seien/mirror.css', 'assets/seien/covers/self-insight.webp', 'assets/seien/covers/self-complete.webp', 'assets/seien/covers/jagan-insight.webp', 'assets/seien/covers/jagan-complete.webp', // 追補v2：商品購入用の表紙（商品IDで引く）
  'js/seien-core.js',                                         // 同・中核（権限・相性・購入・交流の判断）
  'js/seien-char-traits.js',                                 // 同・相性解析の「似ているキャラ」の説明（キャラの傾向値。正本からの生成物）
  'js/seien-characters.js', 'assets/seien/pieces/sword.webp', 'assets/seien/pieces/claymore.webp', 'assets/seien/pieces/polearm.webp', 'assets/seien/pieces/bow.webp', 'assets/seien/pieces/catalyst.webp', 'assets/seien/pieces/lead-sword.webp', 'assets/seien/pieces/lead-claymore.webp', 'assets/seien/pieces/lead-polearm.webp', 'assets/seien/pieces/lead-bow.webp', 'assets/seien/pieces/lead-catalyst.webp', 'assets/seien/battle/burst.png', 'assets/seien/battle/combo.png', 'assets/seien/battle/reaction.png', 'assets/seien/battle/balance.png', 'assets/seien/battle/support.png', 'assets/seien/battle/oshi.png', 'assets/seien/battle/skill.png', 'assets/seien/battle/abyss.png', 'assets/seien/battle/roman.png', 'assets/seien/battle/steady.png', // 同・編成のキャラクター表（正本からの生成物）と白銀の駒（武器種5種・元素の色はCSSで変える）
  'js/seien-app.js',                                          // 同・画面
  'js/sc-elements.js',                                        // 同・7元素のマーク（支給画像の輪郭）
  'js/sc-type-voice.js',                                      // 同・ETI 35タイプのひと目ラベルと「私らしさ」の紹介文（タイプ共通）
  'js/seien-type-report.js',                                  // 同・ETI 35タイプ別の特性レポート（タイプ共通の文案。本人のデータは使わない）
  'js/starconnect-mypage.js',                                 // 星縁スターコネクト：マイページのページ分け（旗 starconnectEnabled の時だけ動く）
  'js/seien-return.js',                                       // 同・ログイン後に元の相手へ戻す（マイページで読み込む）
  'assets/seien/connect/night/meeting.webp', 'assets/seien/connect/night/pair.webp', 'assets/seien/connect/night/intro/pyro.webp', 'assets/seien/connect/night/intro/hydro.webp', 'assets/seien/connect/night/intro/cryo.webp', 'assets/seien/connect/night/intro/electro.webp', 'assets/seien/connect/night/intro/anemo.webp', 'assets/seien/connect/night/intro/geo.webp', 'assets/seien/connect/night/intro/dendro.webp', 'assets/seien/connect/night/intro/neutral.webp', 'assets/seien/connect/silver/meeting.webp', 'assets/seien/connect/silver/pair.webp', 'assets/seien/connect/silver/intro/pyro.webp', 'assets/seien/connect/silver/intro/hydro.webp', 'assets/seien/connect/silver/intro/cryo.webp', 'assets/seien/connect/silver/intro/electro.webp', 'assets/seien/connect/silver/intro/anemo.webp', 'assets/seien/connect/silver/intro/geo.webp', 'assets/seien/connect/silver/intro/dendro.webp', 'assets/seien/connect/silver/intro/neutral.webp', // 同・つながりの絵（夜／白銀 × 紹介8種・二人の図版・相性の帯）
  'assets/seien/eti-undiscovered.webp', // 同・未診断の本人への元素診断の案内（原本は docs/starconnect/cta/）
  'assets/seien/seien.css', 'assets/seien/demo.json', 'assets/seien/profiles.json', // 同・見た目、デモの固定データ（02_demo.json）とプロフィール項目（仮）
  'assets/seien/shop/complete-cover.webp', 'assets/seien/shop/complete-portrait.webp', 'assets/seien/shop/complete-three.webp', 'assets/seien/shop/complete-mirror.webp', 'assets/seien/shop/insight-cover.webp', 'assets/seien/shop/insight-factors.webp', // 同・ショップの商品見本（元素診断の公開サンプルから切り出し。架空の人物）
  'assets/seien/pair-demo.json',                              // 同・二人の相性解析用の採点済みの値（架空の旅人。scripts/build-seien-pair.cjs）
  'assets/seien/eti-demo.json',                               // 同・ETI情報（架空の旅人の文章だけ。生回答・数値なし。scripts/build-seien-eti.cjs）
  'assets/seien/card-aster.jpg', 'assets/seien/card-mio.jpg', 'assets/seien/card-shion.jpg', // 同・公開用カード画像（年齢・性別なし）
  'assets/seien/card-luka.jpg', 'assets/seien/card-minato.jpg', 'assets/seien/card-mei.jpg', 'assets/seien/card-gaku.jpg', 'assets/seien/card-hayate.jpg', 'assets/seien/card-toru.jpg', 'assets/seien/card-akari.jpg', 'assets/seien/card-kaede.jpg', // 同・見本の旅人
  'assets/seien/card-hiyori.jpg', 'assets/seien/card-nagi.jpg', // 同・個人ページの見本（淡色の推し活・作品をつくる人）
  'assets/seien/media/hy-1.jpg', 'assets/seien/media/hy-2.jpg', 'assets/seien/media/hy-3.jpg', 'assets/seien/media/hy-avatar.jpg', 'assets/seien/media/ng-banner.jpg', 'assets/seien/media/ng-photo.jpg', 'assets/seien/media/ng-w1.jpg', 'assets/seien/media/ng-w2.jpg', 'assets/seien/media/ng-w3.jpg', 'assets/seien/media/ng-w4.jpg', 'assets/seien/media/tr-shot1.jpg', 'assets/seien/media/tr-shot2.jpg', // 同・見本ページの画像（自作の生成画像。外部素材なし）
  'traveler.html',                                            // 旅人の記録（仮称）β1 カードメーカー（Preview 限定。本番ドメインでは準備中だけを表示。noindex）
  'js/traveler-data.js',                                      // 同・正式データ（scripts/build-traveler-data.mjs で生成）
  'js/traveler-card.js',                                      // 同・カードの描画（1600×900）と入力の整形
  'js/traveler-studio.js',                                    // 同・作成画面の操作（端末内だけで処理。サーバーへ送らない）
  'assets/traveler/night/bg-free.jpg',                        // 同・夜テーマの背景（斜線入り。docs/traveler/ASSETS.md）。風はこれをそのまま使う
  // 同・夜テーマの元素ごとの背景（風以外の6元素。依頼者提供。1〜3/4、v2 でない元素は全段階）
  'assets/traveler/night/bg-pyro.jpg', 'assets/traveler/night/bg-hydro.jpg', 'assets/traveler/night/bg-electro.jpg',
  'assets/traveler/night/bg-dendro.jpg', 'assets/traveler/night/bg-cryo.jpg', 'assets/traveler/night/bg-geo.jpg',
];
// ディレクトリ直下の指定拡張子だけ（再帰しない）
const PUBLIC_DIRS = [
  // 解析レポートの新しい紙面（report.html が、サーバーから本文を受け取った時だけ読み込む。本文・資料は含まない）
  { dir: 'report-next/ui', ext: '.js' }, { dir: 'report-next/styles', ext: '.css' }, { dir: 'report-next/assets', ext: '.webp' }, { dir: 'report-next/assets/fonts', ext: '.woff2' },
  ...['eti', 'el', 'wp', 'rg', 'trait'].map((d) => ({ dir: 'report-next/assets/' + d, ext: '.webp' })),
  { dir: 'type', ext: '.html' },                               // タイプ解説（sitemap・index からリンク）
  { dir: 'assets/ogp/types', ext: '.jpg' },                    // タイプ解説ページの OGP 画像（35枚。scripts/build-ogp-type-cards.mjs）
  ...['elements', 'weapons/dark', 'weapons/light', 'regions/dark', 'regions/light'].map((d) => ({ dir: 'assets/eti/' + d, ext: '.webp' })), // 結晶・武器・国家の画像（ETI 最終仕様 第10節）
  { dir: 'assets/result', ext: '.webp' },                      // 結果画面の図（index が名前で組み立てる）
  { dir: 'assets/complete', ext: '.webp' },                    // 完全解析の三つの人物像の図（js/lens-constellation.js）
  { dir: 'assets/emblems/2026-autumn/record', ext: '.png' },   // マイページの記録エンブレム
  { dir: 'assets/traveler/night', ext: '.webp' },
  { dir: 'assets/traveler/night/anemo', ext: '.webp' },
  { dir: 'assets/traveler/night/cryo', ext: '.webp' },
  { dir: 'assets/traveler/night/electro', ext: '.webp' },      // 同・雷（2026-12-10 依頼者提供）
  { dir: 'assets/traveler/night/pyro', ext: '.webp' },         // 同・炎（2026-12-10 依頼者提供）
  { dir: 'assets/traveler/night/dendro', ext: '.webp' },       // 同・草（2026-12-10 依頼者提供）
  { dir: 'assets/traveler/night/geo', ext: '.webp' },          // 同・岩（2026-12-10 依頼者提供）
  { dir: 'assets/traveler/night/hydro', ext: '.webp' },        // 同・水（2026-12-10 依頼者提供）
  { dir: 'assets/seien/motifs', ext: '.webp' },             // 好きなキャラのモチーフ 131 点（キャラごとの独自図案。2026-12-19 運営者提供）
  // MY MIRROR の紋章：対応表（js/sc-mirror.js の MAP）にあるキャラクターの3段階だけ（旅人7種は診断の対象外のため配信しない）
  ...Object.values(require('../js/sc-mirror.js').MAP).map((k) => ({ dir: `assets/seien/mirror/${k.split('-')[0]}/${k.split('-')[1]}`, ext: '.webp' })),
  { dir: 'assets/traveler/marks', ext: '.webp' },            // 旅人の記録の紋章：診断元素の形×カード元素の色 49 種＋未診断の「未明の星」（2026-12-11 依頼者提供）
  { dir: 'assets/traveler/silver/pyro', ext: '.webp' },       // 旅人の記録・白銀 v2 の炎（段階ごとの背景 s1〜s4。2026-12-11 依頼者提供）
  { dir: 'assets/traveler/silver/hydro', ext: '.webp' },      // 同・水（2026-12-11 依頼者提供）
  { dir: 'assets/traveler/silver/electro', ext: '.webp' },    // 同・雷（2026-12-11 依頼者提供）
  { dir: 'assets/traveler/silver/anemo', ext: '.webp' },      // 同・風（2026-12-11 依頼者提供）
  { dir: 'assets/traveler/silver/cryo', ext: '.webp' },       // 同・氷（2026-12-11 依頼者提供）
  { dir: 'assets/traveler/silver/geo', ext: '.webp' },        // 同・岩（2026-12-11 依頼者提供）
  { dir: 'assets/traveler/silver/dendro', ext: '.webp' },     // 同・草（2026-12-11 依頼者提供）
  { dir: 'assets/traveler/paid', ext: '.webp' },               // 旅人の記録・有償カードテーマ7種（全段階で同じ背景と枠。第45回・依頼者提供）
  { dir: 'assets/seien/shop/theme', ext: '.webp' },             // 星縁ショップ・カードテーマの装着見本（架空の旅人。第45回）
  // 同・フリー版 v2 の風・氷（4/4 の遠景 bg と段階ごとの重ね素材。依頼者提供）
  { dir: 'assets/traveler/icons', ext: '.webp' },              // 旅人の記録・夜テーマの元素アイコン（依頼者提供。元素ごと7枚）              // 旅人の記録・夜テーマの元素の帯（段階3以上の比較見本。元素ごと7枚）
  { dir: 'assets/emblems/2026-autumn/awakened', ext: '.png' }, // マイページの覚醒エンブレム
  { dir: 'assets/emblems/2026-autumn/complete', ext: '.png' }, // 元素診断の完全解析の章（第16回。complete-src は原寸の保管で配信しない）
  { dir: 'assets/emblems/jagan/record', ext: '.png' },        // 邪眼診断のマイページの証（覚醒前。元素ごと7枚）
  { dir: 'assets/emblems/jagan/awakened', ext: '.png' },      // 同・覚醒後（購入済みの記録。元素ごと7枚）
  { dir: 'assets/emblems/jagan/complete', ext: '.png' },      // 同・完全解析（第17回。元素ごと7枚。complete-src は配信しない）
  { dir: 'assets/emblems/frames/element/analysis', ext: '.png' }, // 証の枠（元素診断・解析。512px の透過 PNG。紋章の背面に重ねる）
  { dir: 'assets/emblems/frames/element/complete', ext: '.png' }, // 同・完全解析
  { dir: 'assets/emblems/frames/jagan/analysis', ext: '.png' },   // 証の枠（邪眼診断・解析）
  { dir: 'assets/emblems/frames/jagan/complete', ext: '.png' },   // 同・完全解析（輪の中心を画像の中心に合わせ直した版）
  { dir: 'assets/orbit/motifs', ext: '.webp' },                // 結果を開く演出の図案 135 点（確定した2色。640px）
  { dir: 'assets/ogp/orbit/base', ext: '.jpg' },               // 結果の共有画像の下地（タイプごと・ファトゥスごと。scripts/build-orbit-ogp.mjs）
  { dir: 'assets/ogp/orbit/emblem', ext: '.png' },             // 同・円の中央の紋章（元素診断の人物ごと）
  { dir: 'assets/ogp/orbit/chip', ext: '.png' },               // 同・元素・武器・国家・邪眼・異相の印
  { dir: 'assets/ogp/backgrounds', ext: '.jpg' },              // api/og-image が自サイトから取得する背景（下地が無い時の描き方）
  { dir: 'assets/ogp/bases', ext: '.jpg' },                    // api/og-image の下地（タイプ別35枚。scripts/build-ogp-bases.mjs）
  { dir: 'assets/ogp/bases', ext: '.png' },                    // api/og-image の MIRROR 欄の札（元素別7枚）
  { dir: 'assets/jagan/elements', ext: '.webp' }, // 邪眼診断の紋（邪眼7・異相12・ファトゥス平面11・結晶11）
  { dir: 'assets/jagan/aspects', ext: '.webp' },
  { dir: 'assets/jagan/fatui', ext: '.webp' },
  { dir: 'assets/jagan/crystal', ext: '.webp' },
  { dir: 'assets/jagan', ext: '.webp' },                        // 入口・演出の背景
  { dir: 'jagan', ext: '.html' },                              // 邪眼診断（/jagan/・/jagan/about・/jagan/sample・/jagan/report・/jagan/dipper・/jagan/complete-sample）
  { dir: 'jagan', ext: '.mjs' },
  { dir: 'jagan', ext: '.css' },
  { dir: 'jagan/complete', ext: '.mjs' },                       // 邪眼完全解析「DIPPER」の中身・紙面・文章
  { dir: 'jagan/complete', ext: '.css' },
  { dir: 'jagan/engine', ext: '.mjs' },                        // 邪眼診断の採点（runtime.mjs・math.mjs と生成した data.mjs。サーバーも同じものを使う）
];

// 公開禁止（dist/ に1つでもあれば失敗）。許可リストの誤りに対する二重の確認。
const FORBIDDEN = [
  { re: /^(docs|tests|prototypes|lib|scripts|api|node_modules|fixtures|\.git|\.vercel|\.github|\.claude)(\/|$)/, why: '開発・資料・サーバー専用のディレクトリ' },
  { re: /(^|\/)fixtures?\//, why: 'テスト fixture' },
  { re: /\.sql$/i, why: 'SQL・migration' },
  { re: /DRAFT|DO_NOT_RUN/, why: '草案ファイル' },
  { re: /(^|\/)(package(-lock)?\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|vercel\.json|\.vercelignore|\.gitignore|\.npmrc|\.nvmrc)$/, why: 'パッケージ・開発設定' },
  { re: /(^|\/)\.env/, why: '環境変数ファイル' },
  { re: /\.(md|markdown|test\.js|test\.mjs)$/i, why: '内部資料・テスト' },
  { re: /(^|\/)(README|LICENSE|CHANGELOG)(\.|$)/i, why: '内部資料' },
  { re: /^index-test\.html$/, why: 'テスト用ページ' },
  { re: /(^|\/)server-env\.js$/, why: 'サーバー専用モジュール' },
];

function listPublicFiles(root = ROOT, files = PUBLIC_FILES, dirs = PUBLIC_DIRS) {
  const out = [];
  const problems = [];
  for (const f of files) {
    if (fs.existsSync(path.join(root, f)) && fs.statSync(path.join(root, f)).isFile()) out.push(f);
    else problems.push(`許可リストのファイルがありません: ${f}`);
  }
  for (const { dir, ext } of dirs) {
    const abs = path.join(root, dir);
    if (!fs.existsSync(abs)) { problems.push(`許可リストのディレクトリがありません: ${dir}`); continue; }
    const hits = fs.readdirSync(abs, { withFileTypes: true })
      .filter((d) => d.isFile() && d.name.endsWith(ext) && !d.name.startsWith('.'))
      .map((d) => `${dir}/${d.name}`).sort();
    if (!hits.length) problems.push(`許可リストのディレクトリに ${ext} がありません: ${dir}`);
    out.push(...hits);
  }
  return { files: [...new Set(out)], problems };
}

function walk(dir, base = dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, d.name);
    if (d.isDirectory()) out.push(...walk(abs, base));
    else out.push(path.relative(base, abs).split(path.sep).join('/'));
  }
  return out.sort();
}

function forbiddenIn(relPaths) {
  const hits = [];
  for (const p of relPaths) for (const f of FORBIDDEN) if (f.re.test(p)) { hits.push(`公開禁止のファイルがあります（${f.why}）: ${p}`); break; }
  return hits;
}

// ---- 参照の確認 ----
const SITE_ORIGIN = 'https://element-diagnosis-five.vercel.app';
// 既知の欠損（本番ドメインの絶対 URL で、このリポジトリに実体が無いもの。上記「Production 移行前の残課題」）。新しい欠損は失敗にする。
const KNOWN_MISSING_ABSOLUTE = []; // 2026-11-24：タイプ解説の og:image を assets/ogp/types/ に差し替えて、既知の欠損（thumbs）は無くなった

function stripQuery(p) { return p.replace(/[?#].*$/, ''); }

// ローカル参照の候補を集める（テンプレート・外部 URL・data: などは除く）
function collectRefs(text, isHtml) {
  const refs = new Set();
  const add = (raw) => {
    if (!raw) return;
    const v = raw.trim();
    if (!v || v.includes('${') || v.includes("' +") || v.includes('" +')) return;
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\?)/i.test(v)) return;
    refs.add(v);
  };
  if (isHtml) {
    // data-asset（生成物の画像の出どころの記録。読み込みはしない。画像本体は data: で埋め込み済み）は参照として数えない
    text = text.replace(/\sdata-asset\s*=\s*"[^"]*"/gi, '');
    for (const m of text.matchAll(/\s(?:src|href|poster|data-src)\s*=\s*"([^"]*)"/gi)) add(m[1]);
    for (const m of text.matchAll(/\s(?:src|href|poster|data-src)\s*=\s*'([^']*)'/gi)) add(m[1]);
  }
  // CSS の url()（JS の関数名 toDataURL( などは除く。JS の new URL(変数名) を拾わないよう、パスらしい値（/ か . を含む）だけ）
  for (const m of text.matchAll(/(?<![A-Za-z0-9_$.])url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) if (/[./]/.test(m[1])) add(m[1]);
  // JS の文字列リテラルにある公開資産のパス（/assets/…・assets/…・js/…）
  for (const m of text.matchAll(/["'`]((?:\/)?(?:assets|js)\/[A-Za-z0-9_\-./]+\.[A-Za-z0-9]+)["'`]/g)) add(m[1]);
  return [...refs];
}

function resolveInDist(distFiles, fromFile, ref) {
  const clean = stripQuery(ref);
  if (!clean || clean.startsWith('/api/') || clean === '/api') return { ok: true, skip: true };
  let rel = clean.startsWith('/') ? clean.slice(1) : path.posix.join(path.posix.dirname(fromFile), clean);
  rel = path.posix.normalize(rel).replace(/^\.\//, '');
  if (rel === '' || rel === '.' || rel.endsWith('/')) rel = path.posix.join(rel, 'index.html');
  const has = (p) => distFiles.has(p);
  // cleanUrls：/type/pysw → type/pysw.html
  if (has(rel) || has(`${rel}.html`) || has(path.posix.join(rel, 'index.html'))) return { ok: true, path: rel };
  return { ok: false, path: rel };
}

function checkRefs(outDir) {
  const list = walk(outDir);
  const distFiles = new Set(list);
  const problems = [];
  const absoluteMissing = [];
  for (const f of list) {
    if (!/\.(html|js|mjs|css)$/.test(f)) continue;
    const text = fs.readFileSync(path.join(outDir, f), 'utf8');
    for (const ref of collectRefs(text, f.endsWith('.html'))) {
      const r = resolveInDist(distFiles, f, ref);
      if (!r.ok) problems.push(`参照先が dist にありません: ${f} → ${ref}`);
    }
    // 本番ドメインの絶対 URL（canonical・og:image・タイプへのリンク）も自サイトの資産として確かめる
    for (const m of text.matchAll(new RegExp(`${SITE_ORIGIN.replace(/[.]/g, '\\.')}(/[^"'\\s<>)]*)`, 'g'))) {
      const p = stripQuery(m[1]);
      const r = resolveInDist(distFiles, f, p);
      if (r.ok) continue;
      if (KNOWN_MISSING_ABSOLUTE.some((re) => re.test(r.path))) absoluteMissing.push(r.path);
      else problems.push(`本番ドメインの参照先が dist にありません: ${f} → ${m[0]}`);
    }
  }
  return { problems, absoluteMissing: [...new Set(absoluteMissing)].sort() };
}

// ---- API の import の確認（Vercel Functions のバンドル対象） ----
const NODE_BUILTINS = new Set(require('module').builtinModules);

function apiEntryFiles(root = ROOT) {
  const dir = path.join(root, 'api');
  return fs.readdirSync(dir).filter((n) => /\.(js|mjs|cjs)$/.test(n)).map((n) => `api/${n}`).sort();
}

function specifiersOf(text) {
  const out = new Set();
  for (const m of text.matchAll(/\brequire\(\s*['"]([^'"]+)['"]\s*\)/g)) out.add(m[1]);
  for (const m of text.matchAll(/\bimport\s+(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/g)) out.add(m[1]);
  for (const m of text.matchAll(/\bexport\s+[^'";]*?\s+from\s+['"]([^'"]+)['"]/g)) out.add(m[1]);
  for (const m of text.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) out.add(m[1]);
  return [...out];
}

function resolveLocal(root, fromRel, spec) {
  const base = path.join(root, path.dirname(fromRel), spec);
  for (const c of [base, `${base}.js`, `${base}.mjs`, `${base}.cjs`, `${base}.json`, path.join(base, 'index.js')]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return path.relative(root, c).split(path.sep).join('/');
  }
  return null;
}

// api/ の各エントリから相対 import をたどる。返り値：たどれたローカルファイル・解決できない import・未宣言のパッケージ
function traceApiImports(root = ROOT, entries = apiEntryFiles(root)) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const deps = new Set([...Object.keys(pkg.dependencies || {}), ...Object.keys(pkg.optionalDependencies || {})]);
  const seen = new Set();
  const problems = [];
  const packages = new Set();
  const queue = [...entries];
  while (queue.length) {
    const rel = queue.shift();
    if (seen.has(rel)) continue;
    seen.add(rel);
    const text = fs.readFileSync(path.join(root, rel), 'utf8');
    for (const spec of specifiersOf(text)) {
      if (spec.startsWith('.') || spec.startsWith('/')) {
        const hit = spec.startsWith('/') ? null : resolveLocal(root, rel, spec);
        if (!hit) { problems.push(`API の import が解決できません: ${rel} → ${spec}`); continue; }
        if (hit.startsWith('..')) { problems.push(`API の import がリポジトリの外を指しています: ${rel} → ${spec}`); continue; }
        queue.push(hit);
      } else {
        const name = spec.replace(/^node:/, '');
        if (spec.startsWith('node:') || NODE_BUILTINS.has(name)) continue;
        const pkgName = name.startsWith('@') ? name.split('/').slice(0, 2).join('/') : name.split('/')[0];
        packages.add(pkgName);
        if (!deps.has(pkgName)) problems.push(`API が package.json に無いパッケージを使っています: ${rel} → ${spec}`);
      }
    }
  }
  return { files: [...seen].sort(), packages: [...packages].sort(), problems };
}

// ブラウザとサーバーで共通に使う公開モジュール（秘密を含まない採点・設定）。API が読み込んでも公開してよい
const SHARED_PUBLIC_MODULES = /^(jagan\/(engine\/(judge|runtime|data|dti)\.mjs|view\.mjs|site-copy\.mjs)|js\/seien-core\.js|js\/sc-motifs\.js|js\/sc-mirror\.js|js\/sc-type-voice\.js|js\/sc-elements\.js|js\/traveler-data\.js|js\/seien-characters\.js|js\/seien-char-traits\.js|js\/seien-pair\.js|js\/seien-pair-report\.js|assets\/seien\/profiles\.json)$/;  // seien-core・seien-pair（第15回・相性解析の計算）：星縁の権限・相性の判断（秘密なし）
// API のサーバー専用ファイル（api/ 以外の require 先）が dist に無いことを確かめる
function apiFilesExposed(outDir, traced) {
  const dist = new Set(walk(outDir));
  return traced.filter((f) => dist.has(f) && !SHARED_PUBLIC_MODULES.test(f)).map((f) => `API 専用のファイルが dist にあります: ${f}`);
}

function verifyDist(outDir, { root = ROOT, expected } = {}) {
  const problems = [];
  const present = walk(outDir);
  const presentSet = new Set(present);
  if (expected) for (const f of expected) if (!presentSet.has(f)) problems.push(`dist にありません: ${f}`);
  problems.push(...forbiddenIn(present));
  const refs = checkRefs(outDir);
  problems.push(...refs.problems);
  const api = traceApiImports(root);
  problems.push(...api.problems);
  problems.push(...apiFilesExposed(outDir, api.files));
  return { problems, files: present, absoluteMissing: refs.absoluteMissing, api };
}

// 法務ページ（利用規約・特商法・プライバシー）の公開日などの未確定の箇所（【…】）。Production のビルドでは、残っていれば止める
//   （公開日は、実際に Production へ公開する日に確定する。Preview・手元のビルドは通す）
const LEGAL_PAGES = ['terms.html', 'privacy.html', 'tokushoho.html'];
function legalPlaceholderProblems(root = ROOT, env = process.env) {
  const production = env.VERCEL_ENV === 'production' || env.LEGAL_RELEASE_CHECK === '1';
  if (!production) return [];
  const problems = [];
  for (const f of LEGAL_PAGES) {
    const text = fs.readFileSync(path.join(root, f), 'utf8');
    const m = text.match(/【[^】]{1,20}】/g);
    if (m) problems.push(`${f}: 未確定の箇所が残っています（${[...new Set(m)].join('、')}）。公開日などを確定してから Production へ出してください`);
  }
  return problems;
}

// /assets/ は 7 日キャッシュ（vercel.json）。HTML から読む /assets/*.css・*.js には中身のハッシュを ?v= で付け、
// 更新したのに古い CSS が当たる（新しい JS と組み合わさって崩れる）のを防ぐ。2026-12-11
function stampAssetVersions(outDir, list) {
  const crypto = require('crypto');
  const set = new Set(list);
  for (const f of list) {
    if (!f.endsWith('.html')) continue;
    const file = path.join(outDir, f);
    const src = fs.readFileSync(file, 'utf8');
    const out = src.replace(/((?:href|src)=")(\/assets\/[^"?#]+\.(?:css|js))(")/g, (m, a, ref, z) => {
      const rel = ref.slice(1);
      if (!set.has(rel)) return m;
      const h = crypto.createHash('sha256').update(fs.readFileSync(path.join(outDir, rel))).digest('hex').slice(0, 10);
      return a + ref + '?v=' + h + z;
    });
    if (out !== src) fs.writeFileSync(file, out);
  }
}

// ---- 総合ポータル（portal/。静的な生成器）を dist に合流させる。2026-12-17 ----
//   ・portal/build.mjs を統合の形（--target=integrated）で一時フォルダに作り、既存の dist に足す。TOP は /portal/、紹介は /starconnect/、資産は /assets/portal/
//   ・既定は承認済みの記事だけ（--mode=production。サンプル・下書きが混ざると生成器が終了コード 2 で止まる）。
//     テスト環境だけサンプルも見たい時は PORTAL_INCLUDE_SAMPLES=true（Production では無視する）
//   ・スターコネクトの旗（STARCONNECT_ENABLED）を生成器に渡す（公開状況・作成ボタン・相性解析の表示がスターコネクトと同時に切り替わる）
//   ・合流の前に衝突を調べる：既存の dist と同じパスが1つでもあれば失敗（既存のページを上書きしない）
//   ・試作だけのもの（pages.json・robots.txt・sitemap.prototype.xml・404.html・_ で始まる型紙）は合流しない
const PORTAL_SKIP_FILES = new Set(['pages.json', 'robots.txt', 'sitemap.prototype.xml', '404.html']);
// 公開の切り替え（運営者の承認で true にする。scripts/portal-release.json）
function portalRelease(root = ROOT) {
  const f = path.join(root, 'scripts', 'portal-release.json');
  const j = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
  return { index: j.index === true, analytics: j.analytics === true, links: j.links === true };
}
// 既存ページのフッターに「総合ポータル」の1行（links が true の時だけ）。隣の「特定商取引法に基づく表記」と同じ見た目で、その前に入れる
const PORTAL_LINK_PAGES = ['index.html', 'jagan/index.html', 'mypage.html'];
function addPortalLinks(outDir, pages = PORTAL_LINK_PAGES) {
  const problems = [];
  for (const f of pages) {
    const file = path.join(outDir, f);
    if (!fs.existsSync(file)) { problems.push(`総合ポータルへの導線：${f} がありません`); continue; }
    const html = fs.readFileSync(file, 'utf8');
    const foot = html.indexOf('<footer');
    const m = foot < 0 ? null : /<a href="\/tokushoho"([^>]*)>/.exec(html.slice(foot));
    if (!m) { problems.push(`総合ポータルへの導線：${f} のフッターに「特定商取引法に基づく表記」が見つかりません`); continue; }
    const at = foot + m.index;
    const indent = (/[ \t]*$/.exec(html.slice(0, at)) || [''])[0];
    fs.writeFileSync(file, html.slice(0, at) + `<a href="/portal/"${m[1]}>総合ポータル</a>\n${indent}` + html.slice(at));
  }
  return problems;
}
function portalMode(env) { return env.PORTAL_INCLUDE_SAMPLES === 'true' && env.VERCEL_ENV !== 'production' ? 'prototype' : 'production'; }
function buildPortal({ root = ROOT, env = process.env, release = portalRelease(root) } = {}) {
  const os = require('os');
  const { spawnSync } = require('child_process');
  if (!fs.existsSync(path.join(root, 'portal', 'build.mjs'))) return { dir: null, files: [], problems: [] };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'portal-'));
  const args = [path.join(root, 'portal', 'build.mjs'), '--target=integrated', `--mode=${portalMode(env)}`, `--out=${dir}`, `--starconnect=${env.STARCONNECT_ENABLED === 'true' ? 'on' : 'off'}`, `--index=${release.index ? 'on' : 'off'}`, `--analytics=${release.analytics ? 'on' : 'off'}`];
  const r = spawnSync(process.execPath, args, { cwd: path.join(root, 'portal'), encoding: 'utf8', env: { ...env, PORTAL_TARGET: 'integrated' } });
  if (r.status !== 0) return { dir, files: [], problems: [`ポータルの生成に失敗しました（終了コード ${r.status}）: ${(r.stderr || r.stdout || '').trim().slice(0, 500)}`] };
  const files = walk(dir).filter((f) => !PORTAL_SKIP_FILES.has(f) && !f.split('/').some((seg) => seg.startsWith('_')));
  return { dir, files, problems: [] };
}
function portalCollisions(existing, portalFiles) {
  const have = new Set(existing);
  // cleanUrls：portal/index.html と portal.html は同じ URL（/portal）になるので、同じ URL も衝突として数える
  const urlOf = (f) => f.replace(/(?:^|\/)index\.html$/, '').replace(/\.html$/, '');
  const urls = new Map(existing.filter((f) => f.endsWith('.html')).map((f) => [urlOf(f), f]));
  const out = [];
  for (const f of portalFiles) {
    if (have.has(f)) out.push(`ポータルの出力が既存の dist と重なります: ${f}`);
    else if (f.endsWith('.html') && urls.has(urlOf(f))) out.push(`ポータルの出力が既存の dist と同じ URL になります: ${f}（既存：${urls.get(urlOf(f))}）`);
  }
  return out;
}

// 見本ページ（/seien-sample）：今の星縁の画面に架空の人のデータを入れたもの。Preview のビルドだけに足す（本番・手元の dist には出ない）
function addSample(root, outDir) {
  const html = fs.readFileSync(path.join(outDir, 'seien.html'), 'utf8');
  const out = html.replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^>]*><\/script>\s*<script src="\/api\/public-config\?format=js"><\/script>/, '<script src="/js/seien-sample-data.js"></script>\n<script src="/js/seien-sample.js"></script>');
  if (out === html || !/noindex/.test(out)) throw new Error('seien-sample: seien.html の読み込みの形が変わっています');
  fs.writeFileSync(path.join(outDir, 'seien-sample.html'), out);
  fs.copyFileSync(path.join(root, 'docs/starconnect/sample/data.js'), path.join(outDir, 'js/seien-sample-data.js'));
  fs.copyFileSync(path.join(root, 'docs/starconnect/sample/shim.js'), path.join(outDir, 'js/seien-sample.js'));
  return ['seien-sample.html', 'js/seien-sample-data.js', 'js/seien-sample.js'];
}

function build({ root = ROOT, outDir = path.join(ROOT, OUT_DIR), files = PUBLIC_FILES, dirs = PUBLIC_DIRS, env = process.env, portal = files === PUBLIC_FILES, release } = {}) {
  const { files: list, problems } = listPublicFiles(root, files, dirs);
  if (files === PUBLIC_FILES) problems.push(...legalPlaceholderProblems(root, env));
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  for (const f of list) {
    const dest = path.join(outDir, f);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(root, f), dest);
  }
  let all = list;
  if (portal) {
    const rel = release || portalRelease(root);
    const p = buildPortal({ root, env, release: rel });
    problems.push(...p.problems);
    const clash = portalCollisions(list, p.files);
    problems.push(...clash);
    if (!clash.length) {
      for (const f of p.files) {
        const dest = path.join(outDir, f);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(path.join(p.dir, f), dest);
      }
      all = list.concat(p.files);
      if (rel.links) problems.push(...addPortalLinks(outDir));
    }
    if (p.dir) fs.rmSync(p.dir, { recursive: true, force: true });
  }
  if (portal && env.VERCEL_ENV === 'preview') all = all.concat(addSample(root, outDir));
  if (portal && env.VERCEL_ENV === 'preview') all = all.concat(require('./build-report-review.js').addReportReview(root, outDir)); // レポート全文の確認ページ（/review）
  stampAssetVersions(outDir, all);
  const v = verifyDist(outDir, { root, expected: all });
  return { ...v, problems: [...problems, ...v.problems], copied: all };
}

module.exports = {
  SHARED_PUBLIC_MODULES, PUBLIC_FILES, PUBLIC_DIRS, FORBIDDEN, KNOWN_MISSING_ABSOLUTE, LEGAL_PAGES, legalPlaceholderProblems,
  listPublicFiles, walk, forbiddenIn, collectRefs, checkRefs, traceApiImports, apiFilesExposed, verifyDist, build,
  buildPortal, portalCollisions, portalMode, PORTAL_SKIP_FILES, portalRelease, addPortalLinks, PORTAL_LINK_PAGES,
};

if (require.main === module) {
  if (process.argv.includes('--check')) {
    const api = traceApiImports();
    for (const p of api.problems) console.error(`NG ${p}`);
    console.log(`api: ${api.files.length} files traced, packages: ${api.packages.join(', ')}`);
    process.exit(api.problems.length ? 1 : 0);
  }
  const r = build();
  for (const p of r.problems) console.error(`NG ${p}`);
  if (r.absoluteMissing.length) console.warn(`WARN 既知の欠損（本番ドメインの絶対 URL）: ${r.absoluteMissing.length} 件（例: ${r.absoluteMissing[0]}）`);
  console.log(`dist: ${r.copied.length} files / api: ${r.api.files.length} files traced (${r.api.packages.join(', ')})`);
  if (r.problems.length) { console.error(`build-public: ${r.problems.length} problem(s)`); process.exit(1); }
  console.log('build-public: OK');
}

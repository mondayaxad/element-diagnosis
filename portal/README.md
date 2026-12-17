# 元素診断（ElementDiagnosis）総合ポータル｜暫定試作 v2.8（2026-12-13）

**v2.8**：初めて来た人が、二つの無料診断を最初の画面で選べ、星縁（自己紹介カード）の完成イメージもすぐ分かる TOP に。診断カードは名前・説明・「100問／50問・結果まで無料」・「無料で診断する →」をスマホでも文字で表示し、カード全体が既存の診断の入口へのリンク。カードのすぐ下に星縁の欄（見本の画像・状態「開発中」・「星縁のカード見本を見る →」）、新しいページ `/seien/`（見本 → 載せられる項目 → 公開状況）。見本は架空のプロフィールを、このサイト独自の素材で組んだもの（`tools/seien-card.mjs`）。v2.7 は比較用にそのまま残しています。画像は `docs/evidence/v2.8/`、詳細は `docs/REPORT.md` §12。
テスト：**成功 731・失敗 0・未実施 4**。

### 星縁の見本画像を作り直す時
```bash
node build.mjs && node tools/seien-card.mjs && node build.mjs   # data/site.json の seien.sample → src/seien/card-sample.jpg
```

**v2.7**：「読ませる」から「見て感じて探索する」へ。TOP の文字を約4割減らし（スマホ 1,904→1,059字）、サービスを6つの分類＋独自の幾何学エンブレムのタイル（PC 3×2・スマホ 2列）に。35タイプは七つの元素の環（各元素で絞り込んだ診断ページへ）＋開閉できる一覧。全ページで 12px 未満の文字をなくした。価格・説明・申込の流れはサービスページに残す。v2.6 はそのまま比較用に残しています（`ElementDiagnosis_portal_prototype_v2.6_20261208.zip`）。改善前後の画像と数値は `docs/evidence/v2.7/`、詳細は `docs/REPORT.md` §11。
（v2.7 時点のテスト：成功 690・失敗 0・未実施 4）

**v2.6**：第三者レビュー（暫定 84/100）の指摘に対応した版です。HOME のファーストビュー（スマホでも二つの診断が最初の画面に入る）、サービスの5つの領域と「受付準備中」の表示、書庫の探しやすさ（検索を上に・注目3件・12件ずつ・棚のページ）、表示演出の安全性、記事の公開管理（sample／approved／draft と本番ビルドの検査）、記事ごとの OGP 画像、フォントと Playwright の再現手順。変更の一覧は `CHANGELOG.md`、改善前後の画像は `docs/evidence/v2.6/`。
（v2.6 時点のテスト：成功 673・失敗 0・未実施 4）

サイト名は運営者の指示で「元素診断（ElementDiagnosis）」に変更しました（2026-12-08）。運営者名 MONDAY AXAD は「運営について」とフッターの著作権表示に残しています。

v2：文字の強弱（4書体）・誌面の組み・小さな動きを加えて、見た目を本番の水準に引き上げた版です。変更点は `docs/DESIGN_SYSTEM.md` §0。

運営者の承認前の**ローカル限定・非公開**の試作です。本番（element-diagnosis-five.vercel.app）とリポジトリには一切変更を加えていません。

## 起動方法
必要なもの：Node.js 18 以上（サイトの生成と表示は依存パッケージなし）。

```bash
cd monday-portal
node build.mjs        # site/ を生成（記事の検証つき）
node serve.mjs        # http://127.0.0.1:4173/ を開く（Ctrl+C で終了）
# まとめて：npm start
```
ポートを変える時：`node serve.mjs 5000`。サーバーは 127.0.0.1 だけで待ち受け、全ページに noindex を付けます。

## 本番用のビルドと公開前の検査
```bash
node build.mjs --mode=production --out=site-production   # 承認済み（status: "approved"）の記事だけで生成（npm run build:prod）
node tools/check-release.mjs site-production              # サンプル・下書きが混ざっていないか（本番ビルドは自動で実行）
```
今の記事はすべてサンプルなので、本番用のビルドでは記事0件（書庫は「まだ公開している記事はありません」）になります。

## テスト（Playwright）
使う版：**Playwright 1.63.0**（`package.json` の devDependencies に固定）・その版が入れる Chromium。Node 18 以上（確認は Node 22）。
```bash
cd monday-portal
npm i                              # playwright@1.63.0 を入れる（サイト自体は依存なし）
npx playwright install chromium    # ブラウザ本体（Linux で足りないライブラリがある時は --with-deps）
npm test                           # = node build.mjs && node tests/check.mjs（約5分）
```
すでに別の場所に Playwright がある時は `PLAYWRIGHT_MODULE=<playwright のフォルダ> npm test`。見つからない時は手順を表示して終了コード 3 で止まります。結果は `docs/TEST_RESULTS.md` と `tests/results.json`、画像は `screenshots/`（全体の画像は、上から下までスクロールして表示演出を済ませてから撮影）。テストは記事 0/1/12/100/500 件の検証用の記事を OS の一時フォルダに作り、終わったら消します。

## 記事ごとの OGP 画像
`npm run ogp`（= ビルド → `node tools/ogp.mjs` → ビルド）。試作のビルドが作る型紙 `site/_ogp/<slug>.html`（1200×630、同梱フォントと記事の扉絵）を Chromium で撮影して `src/ogp/<slug>.jpg` に保存し、記事の `og:image` に使います。題名を変えたら作り直します。

## 閲覧 URL（ローカル）
| 画面 | URL |
|---|---|
| HOME | http://127.0.0.1:4173/ |
| DIAGNOSIS | http://127.0.0.1:4173/diagnosis/ |
| ARCHIVE 一覧 | http://127.0.0.1:4173/archive/ （例：`?cat=DELUSION`、`?q=Big%20Five`、`?page=2`） |
| ARCHIVE 棚（カテゴリー） | http://127.0.0.1:4173/archive/category/psychology/ ほか4つ（記事が24件を超えると `/page/2/`…） |
| ARCHIVE 詳細 | http://127.0.0.1:4173/archive/big-five-basics/ ほか11本 |
| SERVICE | http://127.0.0.1:4173/service/ |
| CONTACT | http://127.0.0.1:4173/contact/ （例：`?type=ai`。試作は送信しない） |
| ABOUT | http://127.0.0.1:4173/about/ |
| MY PAGE（導線案） | http://127.0.0.1:4173/mypage/ |
| 404 | http://127.0.0.1:4173/存在しないURL |

## 使い方（試せること）
- ヘッダーから全ページへ。スマホ幅ではメニューボタン（Esc で閉じる）。
- DIAGNOSIS：二つの診断の比較、35タイプを元素で絞り込み。
- HOME：スマホでも最初の画面に元素診断・邪眼診断の入口。4つの柱（診断・星縁（準備中）・書庫・相談）。
- ARCHIVE：上部で言葉の検索とカテゴリーの絞り込み（件数つき）、注目の記事3件、新着12件ずつのページ送り（前へ・次へ・…で500件でも短い）、棚のページ。URL と同期、戻るボタン対応。
- SERVICE：診断とレポート／自己理解・個人相談／クリエイター支援／法人・組織の支援／執筆・連携の5つの領域。相談・依頼は「受付準備中」・料金「未確定」。
- 記事を足す：`content/archive/` に `.md` を1本足して `node build.mjs`。`status` は `draft`（出さない）・`sample`（試作だけ）・`approved`（本番に出す。`approvedAt` が必要）。項目は `docs/CONTENT_SPEC.md`。

## 試作と本番の違い
| | 試作 | 本番（実装済み） |
|---|---|---|
| 診断 | 本番の `/`・`/jagan/` へのリンクだけ（↗） | 元素診断・邪眼診断が動く |
| 35タイプ | 本番 `/type/…` へのリンク | タイプ解説35ページ |
| お問い合わせ | 入力・確認・完了の画面まで（**送信・保存しない**） | なし |
| 購入 | **できない**（ボタンは無効。サンプルは本番へのリンク） | 結果ページ・タイプ解説・マイページから Stripe |
| ログイン・マイページ | **作っていない**（既存 `/mypage` への導線案だけ） | Supabase の認証、保存、購入済みレポート |
| 記事 | **すべてサンプル**（status: sample。本番用のビルドでは出ない） | なし |
| ツール（自己紹介カード・星願手帳） | 初期は非公開（`data/site.json` の `flags.tools` で表示） | 自己紹介カードは別の開発で進行中 |
| 計測 | **なし**（外部通信 0 件をテストで確認） | GA4 |
| 検索エンジン | 全ページ noindex、robots.txt で全体 Disallow | sitemap・canonical あり |
| フォント | しっぽり明朝 B1・Zen Kaku Gothic New・Cormorant Garamond・IBM Plex Mono を**同梱**（OFL 1.1、サイトで使う文字だけの軽量版 約1MB、外部接続なし。足りない字はビルドが警告 → `tools/fonts-subset.py` で作り直す。手順は DESIGN_SYSTEM §3） | Noto Serif JP（Google Fonts） |

価格（¥1,000／¥3,000・税込）と販売状況は、2026-12-07 の本番の設定とコードを読み取ったものです。「要確認」のバッジが付いた数字・日付は運営者の確認前です。

## フォルダ構成
```
monday-portal/
  README.md               この説明
  CHANGELOG.md            変更履歴（v2.6 まで）
  build.mjs               静的生成（記事の検証・公開の段階・目次・構造化データ・棚のページ・サイトマップ）
  serve.mjs               ローカル限定のサーバー
  package.json            npm start / test / build:prod / check:release / ogp（devDependencies は playwright だけ）
  tools/check-release.mjs 公開前の検査（サンプル・下書きの混入）
  tools/ogp.mjs           記事ごとの OGP 画像の生成
  tools/fonts-full.mjs    同梱フォントの完全版を作る／tools/fonts-subset.py 軽量版を作り直す
  tools/playwright.mjs    Playwright の読み込み（テストと OGP で共用）
  data/site.json          ナビ・診断・商品・ツール・お知らせ・SNS（サンプルを含む）
  data/types.json         35タイプ（本番の sitemap と title から）
  content/archive/*.md    記事のサンプル12本（sample）＋下書き1本（draft）
  src/assets/style.css    デザイントークンと部品
  src/assets/app.js       メニュー・35タイプの絞り込み・書庫の検索/絞り込み/ページ送り・小さな動き
  src/fonts/              同梱フォント（軽量版 woff2 11本・収録文字 chars.txt）とライセンス文
  src/ogp/                記事ごとの OGP 画像（tools/ogp.mjs で生成）
  site/                   生成物（node build.mjs で作り直す）
  tests/check.mjs         検証（Playwright）／tests/results.json
  screenshots/            PC（1440）・タブレット（768）・スマホ（390）の画像（JPEG）
  docs/REPORT.md          報告書（調査・構成図・URL 3案・SEO・カードとの境界・段階計画・リスク・次の PR）
  docs/DESIGN_SYSTEM.md   デザインシステム
  docs/CONTENT_SPEC.md    コンテンツ管理・SEO 生成・計測の仕様
  docs/TEST_RESULTS.md    テスト結果（成功／失敗／未実施）
  docs/STATE_COMPARISON.md 作業前後の git の状態
  docs/evidence/          作業前後の git の状態の記録／v2.6/ 改善前後の画像
```

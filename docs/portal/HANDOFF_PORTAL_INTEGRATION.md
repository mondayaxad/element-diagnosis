# 総合ポータル v2.8 → テスト環境への統合 指示書（2026-12-17）

宛先：セッション「引き継ぎ」（元素診断チーム。スターコネクトの作業ブランチ `claude/starconnect` 284c0b5 の担当）
作成：セッション「新しい診断」（総合ポータルの試作を担当）
目的：**総合ポータル v2.8 と同じものを、テスト環境（`release-c-preview`・Preview DB）で、いま動いている元素診断・邪眼診断・星縁スターコネクトに合わせて組み込み、スターコネクトのリリースと同時に出せる状態にする。**

---

## 0. 最初に守ること（従来どおり）

- **本番反映・main へのマージ・本番 DB・Stripe 本番・本番の環境変数は、運営者の承認まで行わない。** テスト環境で確かめてから、スターコネクトと一緒にまとめて流す。
- **ルート `/` は変えない**（元素診断の入口のまま）。ポータルの TOP は `/portal/` に置く。
- 既存の URL を変えない：`/`・`/jagan/` 以下・`/type/<code>`（35件）・`/mypage`・`/seien`・`/traveler`・`/t/:slug`・`/j/:k`・`/result`・共有 URL。SEO（`scripts/seo-policy.js`・`sitemap.xml`）は今回は触らない。
- 既存の表・既存のマイページの部品（`mp*`）・決済・認証・GA4/GTM の設定・Search Console には触らない。ポータルは**静的ページを足すだけ**。
- ポータルは当面 **noindex**（テスト環境は今もすべて noindex 扱い。本番で検索に出すかは運営者の判断）。
- 運営者の個人情報（本名・勤務先・業種と年数・役職・人数・年齢・売上など）をページにも資料にも書かない。ポータルのテストは語を SHA-256 の先頭24桁で照合している（`portal/tests/check.mjs` の「プライバシー」）。**語の一覧を平文でリポジトリに書かない。**
- 外部の公式画像・アイコン・紋章は使わない（ポータルの図形・エンブレムはすべて独自の SVG）。

## 1. 渡すもの（このブランチ `claude/portal-v2-8-handoff`）

起点は `claude/starconnect` 284c0b5。足したのは次の2か所だけ（既存ファイルは変更なし）：

| 場所 | 中身 |
|---|---|
| `portal/` | 総合ポータル v2.8 のソース一式（依存なしの静的生成器 `build.mjs`・`data/site.json`・`data/types.json`・`content/archive/*.md`（記事12件はすべて sample）・`src/`（CSS・JS・同梱フォントの軽量版・記事の OGP・星縁の見本画像）・`tools/`・`tests/check.mjs`（Playwright・731件）・`docs/`） |
| `docs/portal/HANDOFF_PORTAL_INTEGRATION.md` | この指示書 |

- 見た目の正：Preview（非公開の Artifact）https://claude.ai/artifact/TVMVQRAAnd7ia4bM6E2NR9 と、`portal/docs/evidence/v2.8/`（TOP・星縁紹介の 390px／1440px の画像）。比較用の v2.7：https://claude.ai/artifact/AmktPE449ju2QGyrA8zzE4
- 変更の経緯：`portal/CHANGELOG.md`（v1〜v2.8）、`portal/docs/REPORT.md`（§10 v2.6・§11 v2.7・§12 v2.8）、デザインの決まり `portal/docs/DESIGN_SYSTEM.md`（§7〜§9）、記事の仕様 `portal/docs/CONTENT_SPEC.md`。
- 動かし方（ポータル単体）：
  ```bash
  cd portal
  node build.mjs                      # site/ に試作（26ページ・記事はサンプル込み）
  node build.mjs --mode=production --out=site-production   # 承認済みの記事だけ（今は記事0件）＋公開前の検査
  node serve.mjs                      # http://127.0.0.1:4173/
  PLAYWRIGHT_MODULE=<playwright の場所> node tests/check.mjs   # 成功 731・失敗 0・未実施 4（v2.8 時点）
  ```
  星縁の見本画像を作り直す時：`node build.mjs && node tools/seien-card.mjs && node build.mjs`。

## 2. 統合の形（推奨）

**ポータルはソースのまま `portal/` に置き、`scripts/build-public.js` の中でポータルを生成して `dist/` に合流させる。**

1. `build-public.js` に、既存のコピーの後で `node portal/build.mjs --mode=production --out=<一時フォルダ> --base-path=...` 相当を実行し、その出力を `dist/` へコピーする段を足す（`PUBLIC_DIRS` は再帰しないので専用の段にする）。
2. 合流の前に**衝突の検査**を入れる：ポータルの出力に、既存の `dist/` にあるパスと同じものがあれば失敗（終了コード 1）。
3. 既存の検証（参照先のローカルパスが dist にあるか・公開禁止のものが無いか）をポータルの出力にもかける。
4. `--mode=production`（承認済みの記事だけ）で合流させる。**テスト環境だけ**サンプル記事も見たい場合は、環境変数（例 `PORTAL_INCLUDE_SAMPLES=true`、Preview だけに設定）で `--mode=prototype` に切り替える。本番ではこの変数を設定しない。
5. ポータルの `tools/check-release.mjs` は production ビルドで自動実行される（サンプル・下書きが混ざると終了コード 2）。build-public でも失敗として扱う。

## 3. URL の割り当てと、いまの作りとの衝突（必ず直す）

| ポータル（試作） | 統合後 | 理由・やること |
|---|---|---|
| TOP（試作は `/`。canonical 案は `/portal/`） | **`/portal/`** | ルートは元素診断のまま。生成器の出力先を `portal/index.html` に。ヘッダーのロゴ・「HOME」・パンくずの HOME もポータル内は `/portal/` へ |
| `/seien/`（星縁の紹介） | **`/starconnect/`**（名称も「星縁スターコネクト」） | **衝突**：`/seien` はスターコネクトのアプリ（`seien.html`・cleanUrls）。ポータルの紹介ページは別の URL に。TOP のボタンの行き先も `/starconnect/` |
| `/mypage/`（試作の案内ページ） | **作らない** | **衝突**：`/mypage` は既存のマイページ（旗ありでスターコネクトの「私の記録」）。ヘッダーの MY PAGE ボタンは既存の `/mypage` へ直接 |
| `/diagnosis/`・`/archive/`・`/archive/<slug>/`・`/archive/category/<key>/`・`/service/`・`/about/`・`/contact/` | 同じ | 今の dist に無いことを確かめた（2026-12-17、`claude/starconnect` の直下）。合流時の衝突検査でも確認 |
| `/tools/` | 作らない | `flags.tools=false` のまま |
| `/assets/app.js`・`/assets/style.css`・`/assets/fonts/`・`/assets/seien/card-sample.jpg`・`/assets/ogp/archive/` | **`/assets/portal/…`** に移す | `/assets/seien/` は既存（`seien.css`）。将来の衝突を避けるため、ポータルの資産はすべて `/assets/portal/` の下に |
| `robots.txt`・`sitemap.prototype.xml`・`pages.json`・`404.html` | 合流しない | 既存の `robots.txt`・`sitemap.xml` を使う。404 は既存のまま |
| `_ogp/`・`_seien/`（型紙） | 合流しない | 試作だけの撮影用。production ビルドでは出ない |

**リンク先を相対に**（テスト環境から本番へ飛ばないように）：
- `data/site.json` の `diagnoses[].url`（今は `https://element-diagnosis-five.vercel.app/`・`/jagan/`）→ `/`・`/jagan/`。
- `data/types.json` の35タイプの `url`（`https://…/type/<code>`）→ `/type/<code>`。
- 本番の既存ページへの `ext()` リンク（マイページ・規約・プライバシー・特商法）→ 同じドメインの相対パス（`/mypage`・`/terms`・`/privacy`・`/tokushoho`）。「（本番サイトで開く）」の読み上げ文は外す。
- canonical・og:url は本番のドメインのまま（`site.production`）。`/portal/` 以下のパスで出す。

## 4. いま動いているサービスに合わせる所

### 4-1. 二つの無料診断（TOP のファーストビュー）
- 文言は v2.8 のまま：元素診断「性格・行動・価値観から、あなたのタイプを見つける。」「100問・結果まで無料」、邪眼診断「自分の欲求や葛藤、心が揺れたときの反応を知る。」「50問・結果まで無料」、両方「無料で診断する →」。
- 問数・「結果まで無料」が**いまの元素診断・邪眼診断と合っているか**を、`index.html`・`jagan/` の実物で確認する（違えば `data/site.json` を直す。ポータル側が実物に合わせる）。所要時間の目安（`minutes`・要確認）も同じ。
- カード全体が一つのリンクで `/`・`/jagan/` へ。「二つの診断の違い」は `/diagnosis/#h-compare`。
- 料金・商品の表記（サービスページの「診断・自己理解」レポート5件）は、いまの価格に合わせる：元素診断の解析 ¥1,000・完全解析 ¥3,000（差額 ¥2,000 は廃止）、邪眼診断の完全解析 ¥3,000、相性解析 ¥1,000、タイプ別レポート（現行価格）。**価格の正は既存のサーバー側（Price）**。ポータルの数字は表示だけなので、ずれたらポータル側を直す。

### 4-2. 星縁スターコネクト（TOP の欄と紹介ページ）
- 名称を「星縁」→「**星縁スターコネクト**」に（見出し「推しも、遊び方も。あなたらしさが伝わる一枚に。」・本文・ボタン「スターコネクトのカード見本を見る →」など、v2.8 の構成・順番は変えない）。
- 紹介ページ `/starconnect/` の「載せられる項目」は、スターコネクトの**今の仕様**（`js/seien-core.js` の `publicProfile`・`docs/starconnect/HANDOFF_TO_GENSO_TEAM.md` §5）に合わせて見直す。少なくとも：X のプロフィール（専用の1項目）、付き合い方、ハート・スター・旅の仲間、相性解析（¥1,000）を、いまある機能として短く足すか判断する。元素診断のタイプの連携は、実装の状態に合わせて「開発中」か「公開中」に。
- **公開状況は旗に連動させる**（スターコネクトと同時に切り替わるように）：
  - `STARCONNECT_ENABLED` が未設定（本番の現状）：v2.8 のまま（見本＝公開中・作成＝開発中・お知らせ＝準備中）。作成ボタンは出さない。
  - `STARCONNECT_ENABLED=true`（テスト環境・リリース後の本番）：作成＝公開中にし、**ボタン「マイページでカードを作る →」（`/seien#/card`、未ログインはスターコネクト側のログインへ）を追加**。お知らせの行は消すか「公開中」に。
  - 実装は、build-public 実行時に環境変数を読んで生成器に渡す（`node portal/build.mjs --starconnect=on` のような引数を足す）方が簡単。実行時に `/api/public-config` の `starconnectEnabled` を読む方式でもよい（その場合 JS なしでも矛盾しない初期表示にする）。
- **カードの見本**：今は架空のプロフィール（澪・推し ユキネ・#世界探索 #ゲーム内撮影 #のんびり育成）を、ポータル独自の図形と同梱フォントで組んだ画像（`portal/src/seien/card-sample.jpg`・1920×1080・`tools/seien-card.mjs`）。スターコネクトの本物のカード（`js/traveler-card.js`）の背景・元素アイコンなどは、`docs/traveler/ASSETS.md` で利用条件が「要確認」なので**差し替えない**。運営者が素材の利用条件を確認し、承認したら、本物のカードの描画で同じ架空プロフィールの PNG を作って差し替える（「開発中の見本」「架空のプロフィール」の表示は残す）。
- TOP の順番は 無料診断 → スターコネクト → 35タイプ → 書庫 → サービス のまま。

### 4-3. ヘッダー・フッター・マイページ
- ポータルのヘッダーの MY PAGE は `/mypage`（旗ありでスターコネクトの「私の記録」、旗なしで今のマイページ）。ポータル側でログイン・登録は作らない（認証・DB を二重に持たない）。
- フッターの「星縁（カードの見本）」は「星縁スターコネクト」→ `/starconnect/`。
- 既存ページ（元素診断・邪眼診断・スターコネクト）からポータルへの導線は**今回は足さない**（運営者の判断。足すならフッターに1行「総合ポータル」程度から）。

### 4-4. 計測
- 第一段階は**計測なし**。ポータルの印は `data-track` の3種類だけ（`diagnosis_entry`・`diagnosis_compare`・`seien_intro` → 統合時に `starconnect_intro` に改名）。
- 計測を入れる場合は運営者の確認のうえ、既存の `js/ga.js` を使い、**ポータル上の診断リンクのクリックと、スターコネクト紹介への移動の2つだけ**（例：`portal_diagnosis_click`（`diagnosis: eti|dti`）・`portal_starconnect_intro`）。GA4/GTM の管理画面の設定は変えない。

## 5. 作業の順番

1. `claude/portal-v2-8-handoff` を読み、ポータル単体で `node build.mjs`・テスト（731件）が通ることを確かめる。
2. 作業ブランチを `claude/starconnect` から切る（例 `claude/portal-integration`。スターコネクトの作業と混ぜたい場合は `claude/starconnect` に直接でもよい。その判断は「引き継ぎ」側で）。`portal/` をこのブランチから取り込む。
3. §3 の URL・資産の移動・相対リンク化を生成器に入れる（`--base=/portal/` などの引数で、試作と統合の両方を同じソースから作れるようにする）。
4. §4 の文言・価格・旗の連動。
5. `scripts/build-public.js` に §2 の合流と衝突検査。
6. テスト：ポータルの `tests/check.mjs` を統合後の dist に向けて回せるようにする（URL の前置き `/portal/` に追従）。既存の `npm test` も全件。
7. いつもの手順で `release-c-preview` に反映し、Preview で §6 を確認。
8. Draft PR（`main` 向け・マージしない）と、確認結果・スクリーンショットを運営者へ報告。**本番はスターコネクトと同じ承認で、同時に流す。**

## 6. テスト環境で確かめること（受け入れ条件）

- `/portal/` の 390×844 の最初の画面で、二つの診断の名前・説明・無料の範囲・「無料で診断する →」が見え、押すとテスト環境の `/`・`/jagan/` に着く（本番ドメインに飛ばない）。
- 375×667・768×1024・1440×900 でも、二つの診断カードが最初の画面に入る。
- スターコネクトの欄のボタンで `/starconnect/` に着く。見本の画像が読め（390px で画像の中のタグ・推しが約12px 以上）、公開状況が旗の状態と合っている。旗ありの時だけ「マイページでカードを作る →」が出て、`/seien#/card` で作成画面が開く。
- `/seien`・`/mypage`・`/traveler`・`/t/:slug`・`/`・`/jagan/`・`/type/<code>` が、ポータルの合流前と同じように動く（既存のテスト全件＋スターコネクトのブラウザ試験）。
- ポータルの全ページで：横スクロールなし・コンソールエラーなし・12px 未満の文字なし・外部への通信なし（計測を入れない場合）・noindex。
- 衝突検査が働く（わざと同名のファイルを置くと build-public が失敗する）。
- production ビルドにサンプル記事が入らない（記事0件の案内が出る）。

## 7. 運営者に確認が要ること（決まっていない）

1. ポータルの TOP を `/portal/` のままにするか（将来ルートを入れ替えるなら、SEO・共有 URL・GA4 の影響を別途検討）。
2. 紹介ページの URL `/starconnect/` と名称。
3. 本物のカードの素材の利用条件（承認されたら見本を本物の描画に差し替え）。
4. 記事（12件はすべてサンプル）を承認済みにするか。承認までは本番の書庫は「まだ公開している記事はありません」。
5. ポータルを検索に出すか（noindex を外す時期）と sitemap への追加。
6. 計測を入れるか（入れるなら §4-4 の2つだけ）。
7. 既存ページからポータルへの導線を足すか。

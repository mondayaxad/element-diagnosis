# コンテンツ管理・SEO 生成仕様（暫定）

## 1. 方式
- 記事は **Markdown ファイル1本＝1記事**（`content/archive/<slug>.md`）。共通のテンプレートで静的 HTML を生成する（`build.mjs`、依存パッケージなし）。
- 既存の本番も静的 HTML＋許可リスト方式（`scripts/build-public.js`）のため、同じ考え方で足せる。CMS・データベース・有料サービスは使わない。
- 設定（ナビ・商品・ツールの状態・お知らせ・SNS）は `data/site.json`、35タイプは `data/types.json`（本番の sitemap と `type/*.html` の title から取得。勝手に増やさない）。

## 2. 記事の項目（前置き。値は JSON で書く）
| 項目 | 型 | 必須 | 説明 |
|---|---|---|---|
| `slug` | 文字列 | ○ | URL `/archive/<slug>/`。英小文字・数字・ハイフン 3〜64字。ファイル名と一致 |
| `title` | 文字列 | ○ | ページの title・h1。サイト名は自動で付く |
| `description` | 文字列 | ○ | meta description・OGP・一覧の要約（80〜120字目安） |
| `category` | `CHARACTER` `ELEMENT` `PSYCHOLOGY` `DELUSION` `SELF` | ○ | 5つの棚 |
| `tags` | 文字列の配列 | ○ | 検索の対象 |
| `publishedAt` / `updatedAt` | `YYYY-MM-DD` | ○ | 更新日は公開日以降。一覧は更新日の新しい順 |
| `author` | 文字列 | ○ | 既定「マンデー」 |
| `status` | `draft` / `sample` / `approved` | ○ | **draft はどこにも出さない**。sample は試作のビルドだけ（SAMPLE 表示）。approved は本番のビルドにも出す（v2.6。`published` は廃止） |
| `approvedAt` | `YYYY-MM-DD` | approved の時 ○ | 運営者（監修者）が公開を承認した日 |
| `relatedTypeCodes` | 4文字コードの配列 | ○（空可） | 35タイプにあるか検証。記事の下に本番 `/type/…` への案内 |
| `relatedArticles` | slug の配列 | ○（空可） | 存在し公開済みか検証（公開記事から下書きへの関連は失敗） |
| `sources` | `{label, url}` の配列 | ○（空可） | 根拠・参考資料欄。空のときは「公開時に記載」と表示 |
| `ogImage` | URL | ○（空可） | 空なら既定の OGP 画像 |
| 本文 | Markdown | ○ | `##`（目次になる）、`###`、段落、`-` 箇条書き、`1.` 番号付き、`>` 引用、`**強調**`、リンク |

検証に1件でも失敗すると、ビルドは終了コード 1 で止まる（壊れた記事を公開しない）。

## 3. 生成されるもの
- `/archive/`：一覧（注目記事＋全公開記事。JS なしでも全件のリストが出る。JS があると検索・カテゴリー・6件ごとのページ送り、URL の `?q=` `?cat=` `?page=` と同期、戻るボタン対応）
- `/archive/<slug>/`：記事（パンくず、カテゴリー、公開・更新日、目次、本文、タグ、根拠・参考資料、関係するタイプ、診断への導線（DELUSION は邪眼診断、他は元素診断）、関連記事）
- `sitemap.prototype.xml`：固定ページ＋公開記事（`lastmod`＝更新日）。本番では既存の `sitemap.xml` に行を足す
- `robots.txt`（試作は全体 Disallow）、`pages.json`（生成したページの一覧。テストが使う）

## 4. ページごとの SEO 設計
| 要素 | 方針 |
|---|---|
| title | 「ページ名｜補足｜MONDAY AXAD」。記事は「記事名｜書庫｜MONDAY AXAD」 |
| description | ページごとに個別（試作で全ページ設定済み） |
| canonical | 本番の URL 案（案 A）。一覧の `?q=` `?cat=` `?page=` 付きは `/archive/` に寄せる |
| robots | 試作は全ページ noindex。本番は §2 の公開ページだけ index、MY PAGE 導線・404 は noindex |
| OGP | og:title・description・url・image・type（記事は article）、twitter:card。専用画像は要制作（試作は既存のトップの画像を仮に指す） |
| 見出し | h1 は1つ（テストで確認）。セクションは h2、項目は h3 |
| 構造化データ | HOME：WebSite／下層：BreadcrumbList／記事：Article（著者・公開日・更新日）／DIAGNOSIS：FAQPage |
| 内部リンク | 記事 → タイプ解説（本番 `/type/…`）・診断・関連記事。診断ページ → 35タイプ・理論の記事 |

**変えないもの**：既存35の正規 URL（`/type/コード`）、`/jagan/`、共有 URL の canonical・noindex・robots・sitemap・OGP・構造化データ、PR #47 のキャラクター欄。

## 5. 本番に入れる時の手順（既存の CI に合わせる）
1. `scripts/build-public.js` の公開リストに新ページを足す（生成物の置き場所を決める）
2. `scripts/seo-policy.js` に各ページの方針（index／noindex）を書く（書き忘れると SEO の CI が赤）
3. index のページは `sitemap.xml` に追加。noindex は `vercel.json` の X-Robots-Tag（`/path{/}?`）とページ内の meta
4. OGP 画像は dist に実体があること（`public_build` テストが検出）
5. `npm test` と CI（SEO tests）が緑であることを確認

## 6. 計測（提案のみ・試作には入れていない）
- 既存の `quiz_start` `jagan_start` `begin_checkout` `purchase` などは名前・送る時点を変えない。
- 総合サイトのページは `content_group = portal`（既存の eti／jagan／shared と並べて分けられる）。
- 追加するイベント（3つだけ）：
  - `portal_diagnosis_click`（総合サイトから診断へ。`diagnosis_type` と `source`＝置き場所）
  - `archive_search`（検索の実行。**検索語は送らない**、結果の件数の区分だけ）
  - `archive_filter`（カテゴリーの切り替え。`article_category`）
- 二重計上の防止：総合サイトから診断へ移った後の `quiz_start` は既存のまま1回。総合サイト側では診断の開始を送らない。
- 試作のデータが本番の GA4 に混ざらないよう、試作には計測タグを入れていない（テストで外部通信 0 件を確認）。

## 7. v2.6 の追加
- **ビルドの種類**：`node build.mjs`（試作：approved＋sample）／`node build.mjs --mode=production`（本番：approved だけ＋混入の検査。`tools/check-release.mjs`）。
- **関連付け**：段階の低い記事へは関連付けできない（approved → sample などはビルドが止まる）。
- **リンク**：本文のリンク先は `https://`・`http://`・`/`・`#`・`mailto:` だけ。出典の `url` は `https://` だけ。
- **棚のページ**：`/archive/category/<棚の英字小文字>/`（24件ずつ `page/N/`）。記事のない棚は作らない。サイトマップに入る。記事のパンくず・カテゴリーのリンクは棚のページへ。
- **OGP**：`src/ogp/<slug>.jpg`（`npm run ogp` で生成）があれば記事の `og:image` に使う。前置きの `ogImage` を書いた時はそれが優先。
- **注目の記事**：`data/site.json` の `archiveFeatured`（slug の並び。出せない記事は飛ばし、足りない分は新着で埋めて3件）。


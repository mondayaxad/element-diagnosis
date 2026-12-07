# 旅人の記録（仮称）制作手順

次のテーマ（白銀・EDGE など）を追加する担当者が、同じ工程を再現するための手順。素材の一覧は [ASSETS.md](ASSETS.md)。

## 1. どこで何が描かれるか

| 役割 | ファイル |
|---|---|
| 入口 | `mypage.html` の `mpTravelerHtml()`（記録一覧の下。本番ドメインでは出さない） |
| 作成画面 | `traveler.html`（`/traveler`。本番ドメインでは準備中だけを表示。noindex） |
| 画面の操作・保存 | `js/traveler-studio.js`（素材の読み込み、`assetsFor()`、`whenReady()`、`cardBlob()`） |
| カードの描画 | `js/traveler-card.js`（`draw()`。夜の構図は `layoutFor()`（斜線 `NIGHT_TOP` / `NIGHT_BOTTOM` は背景画像の線の位置）、文字組みは `planNight()`、7記章は `drawNightEmblems()`、背景は `drawBackground()`（`assets.background`）、段階3以上の元素の帯は `nightEdge()`・`nightFrontBand()`、画像なしの星座は `nightConstellation()`。白銀・EDGE は `layoutFor()` と `planText()`） |
| 正式データ | `js/traveler-data.js`（`scripts/build-traveler-data.mjs` で生成。35タイプ名は `js/type-report-texts.js` と一致） |
| 字体 | Google Fonts：和文 Noto Serif JP（400〜700）、欧文の名前 Cormorant Garamond 斜体（500・600）。`traveler.html` の `<link>` と `ensureFonts()` |

**PNG の作り方**：「PNG で保存」→ `whenReady()`（字体・夜の背景・（あれば）見本の人物画像の読み込みを待つ）→ 保存用の canvas（1600×900）に `draw()` で描き直す → `toBlob('image/png')` → ダウンロード。
プレビューと保存は同じ `draw()` と同じ素材を使う。保存用の canvas には `lang="ja"`（画面上の canvas はページの言語を受け継ぎ、受け継がない canvas とは空白の幅が変わるため。`draw()` でも `ctx.lang = 'ja'`）。

## 2. 承認見本の開き方

`docs/traveler/reference/approved/` の画像を開く（配信対象外）。無料版の比較は `night-free-0of6.png`。
夜テーマの完成イメージは `approved/night-4tiers-20261207.png`（依頼者、2026-12-07。`night-4tiers.jpg` と同じ構図）。ee10bfa の文字組み（`planNight()`）に、依頼者が用意した斜線入りの背景（`assets/traveler/night/bg-free.jpg`）と元素の帯を合わせた。一度試した「夜の湖の人物ポスター」案（b3841b7）は不採用。

上位段階の演出は、まず静止画を完成させて保存 PNG で確認する。動きは最後に「帯が端から一度だけ現れる」演出として足す（まだ入れていない）。

## 2b. 文字組みと色の原則（夜テーマ・2026-12-07）

> 色・文字・配置の値と決まりの一覧は [DESIGN.md](DESIGN.md) にまとめた。

依頼者から受け取った DESIGN.md 集（VoltAgent/awesome-design-md・MIT。各社サイトの第三者による分析）から、**原則だけ**を取り出して当てはめた（特定ブランドの見た目・ロゴ・配色はまねない）。

- 抑制（Bugatti・YSL の分析より）：強調は太さではなく、大きさ・字間・大文字小文字で付ける。見出し「旅人の記録」は字間を広く、名前・ひとことは 500 の細めの字重。
- 「感情は明朝、事実はゴシック」（Oura の分析より）：名前・見出し・ひとことは明朝（Noto Serif JP・Cormorant）、プレイ情報とタグは細いゴシック（Noto Sans JP 400）。
- 控えめな見出し：「推し」「性別」「VC」は値より一段淡い色で描く（`drawInfoLines()`）。
- 罫線は細く淡く（列の区切り 1px・不透明度 0.45）。元素の色が強く出るのは、点灯した記章と（段階3以上の）斜線の光だけ。
- 背景の色は青緑を土台に、元素の色へ少しだけ寄せる（ASSETS.md）。

## 3. 静止画で構図を固めてから実装する

1. 承認見本から、人物の範囲・分割線・文字の左端・各要素のベースライン・色を読み取る。
2. 新しいテーマの構図を `layoutFor()` に足す（人物の切り抜き `clip`、覆う基準 `photo`、文字の領域）。テーマの差を色替えだけにしない。
3. 文字組みを足す（夜は `planNight()`。他テーマは `planText()`）。名前を最も大きく、推しを名前の近くに。性別は本人が公開を選んだ時だけ。
4. 下の「完成見本を撮る」で静止画を作り、承認見本と同じ高さで並べて差を確かめる。差が説明できるまで 1〜4 を繰り返す。
5. 他のテーマの描画結果が変わっていないことを確かめる（画素単位で比較。今回の夜の作業では白銀・EDGE が同一であることを確認した）。

## 4. 完成見本を撮る（開発用スクリプト・アプリの実行時には使わない）

```sh
node scripts/build-public.js
# 見本のまま（「見本」の印あり。正式な人物原画が無いあいだは人物なしの風景ポスター）
node scripts/traveler-snapshot.mjs --out /tmp/traveler-shot
# 人物ありの経路（背景が透明な画像はそのまま、不透明な写真は文字側の縁だけをぼかして置く）
node scripts/traveler-snapshot.mjs --out /tmp/traveler-person --image path/to/portrait.png
# 入力・画像を指定（性別を非公開にした確認、長い名前など）
node scripts/traveler-snapshot.mjs --out /tmp/traveler-long --image path/to/portrait.webp \
  --state '{"name":"風を追いかける旅人アステリスク","oshi":["鍾離先生と放浪者","ナヒーダ"],"gender":"hidden"}'
```

出力：`mypage-entry-390.png`（マイページの入口）、`screen-390.png`・`screen-1360.png`（作成画面）、`saved.png`（保存ボタンで実際にダウンロードした PNG）、`preview.png`、`report.json`。
終了コードが 0 なら、保存 PNG が 1600×900・プレビューとの画素差 0・文字の切れなし・ページのエラーなし。

マイページはログインが必要なため、スクリプトは入口の部分（`mpTravelerHtml()`）だけを描いて撮る。ログイン後の実画面は Vercel Preview で確かめる。

## 5. 検証

```sh
node --test tests/traveler_card.test.js   # 単体（データ・入力の整形・入口・素材・配信の方針）
npm test                                   # 全体（購入・保存・マイページなど既存の回帰）
node scripts/traveler-e2e.mjs              # ブラウザ：長文・絵文字・多言語・空欄 × 3テーマ × 段階、35タイプ、PNG、320/390/1280px
node scripts/traveler-snapshot.mjs --out <dir>   # 上の「完成見本を撮る」
```

確認する項目：390px 幅で①人物または湖面に視線が行く②名前と推しが読める③話すきっかけになる一言かタグが見つかる／原寸で顔の切れ方・文字の重なり・和文の名前の改行（語の途中で割らない）・隠れる項目・画像なしの構図／長い名前・推し名、ジャンルの違う複数のタグ、空の任意項目で崩れない／性別を非公開にすると画面と PNG の両方に出ない／保存 PNG が 1600×900 で、プレビューと顔の切れ方・書体・改行・タグ順・元素表示が一致する。

## 6. 制作ツール（スキル）の扱い

統合指示書（2026-12-07）の候補のうち、**この作業では導入していない**。理由と今後の扱い：

| 候補 | 状況 |
|---|---|
| Anthropic / canvas-design（Apache 2.0） | この開発環境に未導入。完成見本は上の `traveler-snapshot.mjs`（実際の描画コードで撮る）で作った。導入する場合は公式配布元・版（コミット）・呼び出し方をここに追記し、アプリの依存（package.json の dependencies）には入れない |
| unslop（CC BY 4.0） | 未導入。余白・コントラスト・文字組みの確認は、承認見本の実測値との比較と、作成画面の配色テスト（コントラスト 4.5:1）で代替 |
| Recent・Landdding・Land-book・60fps など | 参照先のカタログ。画像そのものは使わない。上位版の解放演出を検討する時に 60fps の事例を見る。**2026-12-07 の人物ポスター改訂では、この開発環境から landdding.com・land-book.com・recent.design のいずれにも接続できず（DNS 解決・プロキシで拒否）、作品の選定は行っていない**（指示書の「アクセスできない場合は省略可」に従った）。接続できる環境で選んだら、URL と採用した判断（構図・文字組み）をここに追記する |

新しい候補は「名称・公式URL｜使う場面｜無料でできること｜利用条件のURL｜確認日」を一行でここに追記する。

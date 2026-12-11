# 旅人の記録（仮称）素材一覧

カードの描画は `js/traveler-card.js`（Canvas 2D・1600×900）。プレビューと「PNG で保存」は**同じ描画関数と同じ素材**を使う（`js/traveler-studio.js` の `assetsFor()`）。
素材は人物・背景・記章を別々に扱い、ここに無い画像をカードに入れない。

最終確認日：2026-12-07

## 配信する素材（`scripts/build-public.js` の公開リストに載っているもの）

| ファイル | 用途 | 出典 | 利用条件 | 推奨トリミング（`state.image`） |
|---|---|---|---|---|
| `assets/traveler/night/bg-free.jpg`（1600×900・約182KB） | 夜テーマの**背景**（無料版 0/6 の土台）。紙の質感の濃い青緑に斜線が一本（上端 x=741・下端 x=441）。`drawBackground()` で全面に敷く。**元の青緑（風）を土台に、カードの色の元素へ少しだけ寄せる**（`NIGHT_BG_TINT` の色相・彩度を `NIGHT_BG_TINT_MIX`＝0.55 の割合で混ぜる。明暗＝紙の質感と斜線はそのまま）。人物はこの斜線の左で切り（`layoutFor('night').clip`）、線は人物の上に引き直す（`drawFrameLines()`。段階3以上は元素色の光） | 依頼者が用意した生成画像（2026-12-07 受領。元は 1672×941 の PNG を縮めて JPEG 化） | **要確認**：生成に使ったサービスと、その規約上の商用利用・再配布の可否をここに書く | 縮めるだけ（切り抜かない。斜線の位置が変わるため） |
| `assets/traveler/icons/{pyro,hydro,anemo,electro,dendro,cryo,geo}.webp`（256×256・各6〜8KB） | 夜テーマの**元素アイコン**。7元素の行（`drawNightEmblems()`：点灯＝元の色＋淡い光、未点灯＝`tintIcon()` で淡い灰色に塗り替えて透明度0.5）と、段階6のタイプバッジ（`drawBadge()`。武器の枠の中）に使う。読み込めない時は従来の紋章（`assets/emblems/2026-autumn/record/`）に戻る | 依頼者が用意した画像（2026-12-07 受領。`element_icons.zip` の element_{fire,water,wind,lightning,grass,ice,earth}.png を元素名に改名し WebP 化） | **要確認**：作者・生成に使ったサービスと、商用利用・再配布の可否をここに書く | 加工なし（形・色はそのまま） |
| `assets/traveler/night/anemo/{bg,t3,t5}.webp`（各 1600×900・計約255KB。bg 以外は透過） | フリー版 v2 の**風**（2026-12-07 最終改修指示書）：bg＝4/4 だけの専用の遠景（遺跡・雲・気流）、t3＝2/4 の右下の気流、t5＝3/4 の外縁の気流（見せる範囲だけ残して描く）。docs/traveler/reference/wind-final-20261207/README.md | 依頼者が制作（wind_card_final_20261207.zip の wind_full_background・wind_linked_overlay・wind_analysis_overlay。前便と同じファイル。PNG を WebP 化） | **要確認**：制作に使ったサービスと、商用利用・再配布の可否 | 縮めるだけ |
| `docs/traveler/reference/wind-final-20261207/final-mockup.jpg`（と旧 `wind-20261207/free-mockup.jpg`） | 風の 4 段階の目標（最終モックアップ）。**参照のみ** | 依頼者提供（2026-12-07） | 参照用（配信しない） | — |
| `assets/traveler/night/bg-{pyro,hydro,electro,dendro,cryo,geo}.jpg`（各 1600×900） | 夜テーマの**元素ごとの背景**（紙の質感と斜線。v2 は 1〜3/4、他は全段階）。風は `bg-free.jpg` のまま。元素の色へ寄せる処理はかけない。経緯：`docs/traveler/reference/night-bg-elements-20261207/` | 依頼者提供（2026-12-07。7 元素ぶんの PNG を縮めて JPEG 化。風は不採用） | **要確認**：生成に使ったサービスと商用利用・再配布の可否 | 縮めるだけ |
| `assets/traveler/night/cryo/{bg,t3,t5}.webp`（各 1600×900。t3・t5 は透過） | フリー版 v2 の**氷**（2026-12-07 氷元素展開指示 v2）：bg＝4/4 だけの専用の遠景（雪山・天文宮・透明な氷膜）、t3＝2/4 の右下の霜、t5＝3/4 の右端と下辺の氷晶。docs/traveler/reference/cryo-20261207/README.md | 依頼者提供（traveler_cryo_assets_v2_20261207.zip。**ChatGPT で生成**） | **要確認**：ChatGPT の利用規約上の商用利用・再配布の扱い（依頼者側の確認） | 加工なし |
| `assets/traveler/night/electro/{bg,t3,t5}.webp`（各 1600×900。t3・t5 は透過） | フリー版 v2 の**雷**（2026-12-10）：bg＝4/4 だけの専用の遠景（紫の雷雲・尖塔・透明な紫の膜）、t3＝2/4 の右下の細い稲妻、t5＝3/4 の右端と下辺の紫の結晶と稲妻。docs/traveler/reference/electro-20261210/README.md | 依頼者提供（2026-12-10。1672×941 を 1600×900 に縮めて WebP 化） | **要確認**：生成に使ったサービスと商用利用・再配布の可否 | 縮めるだけ |
| `assets/traveler/night/pyro/{bg,t3,t5}.webp`（各 1600×900。t3・t5 は透過） | フリー版 v2 の**炎**（2026-12-10）：bg＝4/4 だけの専用の遠景（深紅の峡谷と門・透明な炎の膜。同日に差し替え、旧版は reference の source-bg-v1）、t3＝2/4 の右下の燃える葉脈、t5＝3/4 の右端と下辺の深紅の炎の帯。docs/traveler/reference/pyro-20261210/README.md | 依頼者提供（2026-12-10。1672×941 を 1600×900 に縮めて WebP 化） | **要確認**：生成に使ったサービスと商用利用・再配布の可否 | 縮めるだけ |
| `assets/traveler/night/dendro/{bg,t3,t5}.webp`（各 1600×900。t3・t5 は透過） | フリー版 v2 の**草**（2026-12-10）：bg＝4/4 だけの専用の遠景（大樹と遺跡・金の葉脈）、t3＝2/4 の右下の淡い葉、t5＝3/4 の右端と下辺の葉の蔓。docs/traveler/reference/dendro-20261210/README.md | 依頼者提供（2026-12-10。1671〜1672×941 を 1600×900 に縮めて WebP 化） | **要確認**：生成に使ったサービスと商用利用・再配布の可否 | 縮めるだけ |
| `assets/traveler/night/geo/{bg,t3,t5}.webp`（各 1600×900。t3・t5 は透過） | フリー版 v2 の**岩**（2026-12-10）：bg＝4/4 だけの専用の遠景（柱状の岩の峡谷と門）、t3＝2/4 の右下の岩肌と金の筋、t5＝3/4 の右端と下辺の琥珀の結晶の帯。docs/traveler/reference/geo-20261210/README.md | 依頼者提供（2026-12-10。1672×941 を 1600×900 に縮めて WebP 化） | **要確認**：生成に使ったサービスと商用利用・再配布の可否 | 縮めるだけ |
| `assets/traveler/night/hydro/{bg,t3,t5}.webp`（各 1600×900。t3・t5 は透過） | フリー版 v2 の**水**（2026-12-10）：bg＝4/4 だけの専用の遠景（月夜の水上の回廊と水の帯）、t3＝2/4 の右下の水面と水滴、t5＝3/4 の右端と下辺の水の帯。docs/traveler/reference/hydro-20261210/README.md | 依頼者提供（2026-12-10。1672×941 を 1600×900 に縮めて WebP 化） | **要確認**：生成に使ったサービスと商用利用・再配布の可否 | 縮めるだけ |
| `assets/traveler/silver/pyro/{s1,s2,s3,s4}.webp`（各 1600×900） | 白銀 v2 の**炎**（2026-12-11）：段階ごとの全面の背景。s1＝1/4 マットな白銀と淡い珊瑚、s2＝2/4 サテン調と銀の曲線、s3＝3/4 真珠光沢、s4＝4/4 鏡面の銀と深い珊瑚。炎の効果は描かない。docs/traveler/reference/silver-pyro-20261211/README.md | 依頼者提供（2026-12-11。1672×941 を 1600×900 に縮めて WebP 化） | **要確認**：生成に使ったサービスと商用利用・再配布の可否 | 縮めるだけ |
| `assets/traveler/silver/hydro/{s1,s2,s3,s4}.webp`（各 1600×900） | 白銀 v2 の**水**（2026-12-11）：段階ごとの全面の背景（淡い蒼色・サテン調の蒼銀・真珠光沢の蒼銀・サファイアと白銀）。元素の効果は描かない。docs/traveler/reference/silver-hydro-20261211/README.md | 依頼者提供（2026-12-11。1672×941 を 1600×900 に縮めて WebP 化） | **要確認**：生成に使ったサービスと商用利用・再配布の可否 | 縮めるだけ |
| `assets/traveler/silver/anemo/{s1,s2,s3,s4}.webp`（各 1600×900） | 白銀 v2 の**風**（2026-12-11）：段階ごとの全面の背景（透明感のある翡翠色（草と分けて青緑寄り）。マット → サテン → パール → 鏡面光沢）。元素の効果は描かない。docs/traveler/reference/silver-anemo-20261211/README.md | 依頼者提供（2026-12-11。1672×941 を 1600×900 に縮めて WebP 化） | **要確認**：生成に使ったサービスと商用利用・再配布の可否 | 縮めるだけ |
| `assets/traveler/silver/cryo/{s1,s2,s3,s4}.webp`（各 1600×900） | 白銀 v2 の**氷**（2026-12-11）：段階ごとの全面の背景（清潔感のあるアイスブルー（水より淡く冷たい）。マット → サテン → パール → 鏡面光沢）。元素の効果は描かない。docs/traveler/reference/silver-cryo-20261211/README.md | 依頼者提供（2026-12-11。1672×941 を 1600×900 に縮めて WebP 化） | **要確認**：生成に使ったサービスと商用利用・再配布の可否 | 縮めるだけ |
| `assets/traveler/silver/geo/{s1,s2,s3,s4}.webp`（各 1600×900） | 白銀 v2 の**岩**（2026-12-11）：段階ごとの全面の背景（シャンパンベージュから上品な琥珀色へ。マット → サテン → パール → 鏡面光沢）。元素の効果は描かない。docs/traveler/reference/silver-geo-20261211/README.md | 依頼者提供（2026-12-11。1672×941 を 1600×900 に縮めて WebP 化） | **要確認**：生成に使ったサービスと商用利用・再配布の可否 | 縮めるだけ |
| `assets/traveler/silver/dendro/{s1,s2,s3,s4}.webp`（各 1600×900） | 白銀 v2 の**草**（2026-12-11）：段階ごとの全面の背景（淡いセージグリーンから鮮やかな若葉色へ。マット → サテン → パール → 鏡面光沢）。元素の効果は描かない。docs/traveler/reference/silver-dendro-20261211/README.md | 依頼者提供（2026-12-11。1672×941 を 1600×900 に縮めて WebP 化） | **要確認**：生成に使ったサービスと商用利用・再配布の可否 | 縮めるだけ |
| `assets/traveler/silver/electro/{s1,s2,s3,s4}.webp`（各 1600×900） | 白銀 v2 の**雷**（2026-12-11）：段階ごとの全面の背景（淡い藤色・サテン調の紫銀・真珠光沢の紫銀・アメジストと白銀）。元素の効果は描かない。docs/traveler/reference/silver-electro-20261211/README.md | 依頼者提供（2026-12-11。1672×941 を 1600×900 に縮めて WebP 化） | **要確認**：生成に使ったサービスと商用利用・再配布の可否 | 縮めるだけ |
| `docs/traveler/reference/free-v2-20261207/{mockup-anemo,asset-sheet}.jpg` | フリー版 v2 の品質基準（モックアップ）と素材シート。**参照のみ**（配信しない・背景や素材として使わない） | 依頼者提供（2026-12-07。改修指示書に添付） | 参照用（配信しないので利用条件の確認は不要） | — |
| `assets/traveler/night/edge-{pyro,hydro,anemo,electro,dendro,cryo,geo}.webp`（各 1600×900・透過・計約250KB） | **段階3以上（Preview の比較見本）**で下辺の右に重ねる元素の帯。3/6 は細く一筋、5/6 は縦に伸ばして幅を出す（岩・氷は伸ばさない）、6/6 は同じ帯を反転・傾けて人物の肩の手前にも通す（`nightEdge()`・`nightFrontBand()`・強さは `NIGHT_EDGE_TUNE`。段階5以上は星座をひとことの行の右端へ）。無料版には出さない | 同上（元素ごとの生成画像。透過 PNG を WebP 化） | 同上（**要確認**） | ― |
| `assets/emblems/2026-autumn/record/{pyro,hydro,anemo,electro,dendro,cryo,geo}.png`（各 246×246・計約243KB） | 夜：名前の上の正式記章一つ（ETI の判定元素、無ければ本人の元素色。カードで最も鮮やかな一か所）と、下端の情報の後ろに好きな元素の小さな記章。白銀・EDGE：好きな元素の7記章（点灯＝色付き、未点灯＝灰色化）とバッジ | 既存の正式素材（マイページの記録エンブレムと同じ） | 既存の正式素材 | ― |

| `assets/traveler/marks/{診断元素}-{カード元素}.webp` 49 枚＋`plain.webp`（各 256×256・透過・計約366KB） | 第33回：カード右上（白銀は見出しの右）の紋章。**形＝ETI 診断の元素、色＝カードの元素**。未診断は「未明の星」（`plain`）。白銀では描く時に同じ系統の濃い色へ沈める（`darkenMark()`）。段階は診断の元素とカードの元素が同じ時だけ持っている段階、違う時は 1/4（`crestState()`） | 依頼者提供（2026-12-11・eti-mark-colors.zip。元の紋章の色成分を抽出して彩色したもの。plain は生成画像を 256px に縮小）。元の zip の README・比較表は `docs/traveler/reference/eti-marks-20261211/` | **要確認**（生成画像を含む） | ― |
人物画像は本人がアップロードした物を端末内で縮小し直して使う（長辺 2400px、EXIF などは引き継がない。サーバーへは送らない）。焦点は作成画面の「拡大・左右・上下」とプレビューのドラッグ・ピンチで画像ごとに調整できる。

## 見本の人物画像（未入手）

正式な人物原画が無いため、作成画面を開いた時の見本は**人物なしの風景ポスター**（湖面を大きく、名前は空の余白に）で描く（`js/traveler-studio.js` の `SAMPLE_PORTRAIT = null`）。
図形だけで描いた仮の胸像（旧 `assets/traveler/sample/portrait-placeholder.webp`）は 2026-12-07 の改訂指示により削除し、配信していない。承認モックや参考ギャラリーの人物も使わない。

新しく原画を用意する場合の条件：
- 胸から上。顔は 3/4 で右（文字の側）を向く。頭・肩の周りに余白を残す（描画側で枠の外へ切る）。
- 背景は透明（PNG または WebP のアルファ）。文字・効果・枠・署名を入れない。
- 長辺 2000px 前後、目安 300KB 以下。利用条件（商用利用・改変・再配布・クレジット表記）を確認し、この表に出典と条件を書く。

入手したら：
1. `assets/traveler/sample/` に置き、`scripts/build-public.js` の公開リストに加える。
2. `SAMPLE_PORTRAIT = { src: '…' }` にする。`sampleState()` の `image`（焦点）を、顔が斜線を越えない位置（目の目安 x=250〜520・y=230〜340）に合わせる。
3. `docs/traveler/PRODUCTION_GUIDE.md` の手順で完成見本を撮り直す。

本人がアップロードした画像は、斜線の左で切って描く（`drawPhoto()`。透過・不透明どちらも同じ）。位置と拡大は本人の調整を優先する。画像なしの時は斜線の左に星座（0/6 は灯らない星）を描き、空けない（`nightConstellation()`）。

## 配信しない資料（開発用・`docs/` は公開リストの対象外）

| ファイル | 内容 |
|---|---|
| `docs/traveler/reference/approved/night-4tiers.jpg` | 承認済みの夜テーマ4段階（0/3/5/6）の見本。ChatGPT との企画資料の原本 |
| `docs/traveler/reference/approved/night-free-0of6.png` | 上のうち無料版（0/6）を切り出して2倍にした比較用（1436×666） |
| `docs/traveler/reference/before-20261207/` | 変更前（コミット 0800131）の作成画面と保存 PNG |
| `docs/traveler/reference/after-20261207/` | 変更後の作成画面（390px・1360px）、マイページの入口、保存 PNG、検証結果（report.json） |
| `docs/traveler/reference/compare-20261207.jpg` | 承認モック・変更前・変更後を同じ高さで並べた比較 |
| `docs/traveler/reference/poster-20261207/` | 人物ポスター案（b3841b7。斜線の構図に戻したため不採用）の保存 PNG と 390px の画面、旧 ee10bfa との比較 |
| `docs/traveler/reference/approved/night-4tiers-20261207.png` | 依頼者の完成イメージ（2026-12-07。4段階） |
| `docs/traveler/reference/diagonal-20261207/` | 完成イメージに合わせた実装の保存 PNG と 390px（画像なし＝初期表示／人物あり＝確認用の試験画像）、段階 3/5/6、完成イメージとの比較、長い入力の確認 |

承認モックの読み取り（2026-12-07 の人物ポスター改訂の前に使った値。記録として残す）：
- 人物は左側の約45%。顔を大きく切り、髪と肩は枠の外へ。視線は右（文字の側）へ流れる。
- 斜めの分割線は上が幅の約46%、下が約26%。文字の左端はこの線に沿って斜めに揃う。
- 名前「Aster」は欧文の斜体で最も大きく、見出し「旅人の記録」の下。
- 明暗：背景は平らな濃紺（実測 #1d232f）。顔の肌と名前が最も明るく、記章・線・タグは一段控えめ。

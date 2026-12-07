---
version: alpha
name: 旅人の記録（夜テーマ）
description: 「旅人の記録（仮称）」夜テーマのカードのデザイン言語。紙の質感の濃い紺に一本の斜線、左に人物・右に記録。明朝で感情を、細いゴシックで事実を書き、元素の色は「光」としてだけ差す。
scope: 夜テーマ（night）のみ。白銀（silver）・EDGE は未承認のため対象外
canvas: 1600×900（保存PNG＝プレビュー。値はすべてこの座標系の px）
source: js/traveler-card.js（palette / planNight / drawNightEmblems / drawBadge / drawFrameLines）・js/traveler-data.js（ELEMENTS）

colors:
  # 面
  canvas: "#1d232f"          # 背景画像が無い時の地色（承認モックの実測）
  canvas-deep: "#1a202b"
  # 文字
  ink: "#d6dce2"             # 見出し「旅人の記録」・既定の文字
  body: "#ccd3d9"            # プレイ情報の値
  muted: "#aeb6bf"           # タグ・キーワード
  faint: "#7d8893"           # 「推し」「VC」などのラベル
  # 線
  rule: "rgba(214,224,232,.22)"
  rule-strong: "rgba(222,230,236,.48)"   # 見出し横の線・ひとことの上の罫
  # 元素（js/traveler-data.js の ELEMENTS。カードの色はここから作る）
  pyro: "#c84a20"
  hydro: "#2a7aaa"
  anemo: "#3a8a60"
  electro: "#9040d0"
  dendro: "#4a8020"
  cryo: "#4a80c0"
  geo: "#a07830"

derived-colors:              # base＝カードの元素色。mix(a, b, t)＝a から b へ t の割合で寄せる
  name: "mix(base, #e6eef1, .86)"        # 名前：ほぼ白、ごく僅かに元素色
  line: "mix(base, #97a8b4, .72)"        # 斜線：灰みの元素色
  accent: "mix(base, #ffffff, .42)"      # 点灯・光・ETI・星
  accent-soft: "rgba(mix(base, #ffffff, .3), .55)"
  unlit-alpha: 0.6                       # 未点灯の記章（アイコン使用時は 0.5）
  name-gradient: "縦：#f7fafc（0）→ mix(base, #fff, .72)（.45）→ mix(base, #fff, .28)（1）＋光 rgba(base, .45)・ぼかし28"

background-tint:             # 背景画像（青緑）を元素へ少しだけ寄せる。'color' 合成・不透明度 0.55。風は元のまま
  pyro: "hsl(4, 42%, 11%)"
  hydro: "hsl(216, 46%, 12%)"
  electro: "hsl(266, 34%, 12%)"
  dendro: "hsl(92, 30%, 10%)"
  cryo: "hsl(198, 32%, 13%)"
  geo: "hsl(36, 40%, 11%)"
  mix: 0.55

typography:
  serif-jp: '"Noto Serif JP", "Hiragino Mincho ProN", "Yu Mincho", serif'
  serif-latin: '"Cormorant Garamond", "IM Fell English", <serif-jp>'
  sans: '"Noto Sans JP", "Hiragino Sans", "Yu Gothic", sans-serif'
  eyebrow:    { family: serif-jp,    size: 32,  weight: 500, tracking: 0.42, color: accent }   # 旅人の記録（小さく・広く・元素の淡い色）
  name-latin: { family: serif-latin, size: 178, weight: 600, style: italic, min: 60, fill: name-gradient }
  name-jp:    { family: serif-jp,    size: 116, weight: 700, tracking: 0.04, min: 48, fill: name-gradient }
  info:       { family: sans,        size: 33,  weight: 400, tracking: 0.04, min: 22, line-height: 1.36, label-scale: 0.8 }
  keywords:   { family: sans,        size: 27,  weight: 400, tracking: 0.04, min: 18 }
  catch:      { family: serif-jp,    size: 30,  weight: 500 }                   # 段階5以上のタイプの一言
  tag:        { family: sans,        size: 29,  weight: 400, tracking: 0.06, min: 20, line-height: 1.45 }
  bio:        { family: serif-jp,    size: 42,  weight: 500, tracking: 0.10, min: 24, line-height: 1.4 }

layout:
  diagonal: { top-x: 741, bottom-x: 441 }   # 背景画像に描かれた斜線。人物はこの左で切る
  text-left: "斜線 + 108（行ごとに斜めにずれる）"
  text-right: 1522
  top: 108
  bio-baseline: 838                          # H − 62
  emblem: { size: 82, gap: 24, row: 7 }
  badge: { cx: "right − 210", cy: 128, size: 64 }

effects:
  frame-glow: { tier: ">=3", blur: "12（段階6は18）", color: accent }
  emblem-glow: { color: "rgba(元素色, .55)", blur: "size × .3" }
  edge-strip: { tier: ">=3", alpha: "0.7 / 0.85 / 0.95", src: "assets/traveler/night/edge-*.webp" }
---

# 旅人の記録（夜テーマ）DESIGN.md

この文書は、夜テーマのカードを**人や AI が同じ基準で作り・直す**ための決まりをまとめたもの。形式は VoltAgent/awesome-design-md（MIT）の DESIGN.md に倣った（形式と原則だけを借り、特定ブランドの見た目は使わない）。値は実装（`js/traveler-card.js`）から写したもので、**実装が正、この文書は説明**。値を変えたらこの文書も直す。

## Overview

夜の旅の途中で書きつけた一枚の記録。地は紙の質感を持つ濃い紺（背景画像 `bg-free.jpg`）で、左上から左下へ一本の斜線が走る。斜線の左は人物、右は記録。

- **静けさが基調。** 色はほぼ無彩色で、元素の色は「点灯した記章」「斜線の光」「段階が上がった時の帯」にだけ差す。
- **二つの声。** 名前・見出し・ひとことは明朝（感情）、プレイ情報とタグは細いゴシック（事実）。
- **メリハリは名前に集める。** 名前だけを太く（和文 700・欧文 600）大きく、元素のグラデーションで染める。ほかは小さく細く（400〜500）、見出し「旅人の記録」やラベルは一段小さく淡くして、名前との差を大きくする。
- **斜めのリズム。** 本文の左端は斜線に沿って行ごとにずれる（`lay.slant`）。縦の揃えより、斜線との平行を優先する。

**Key Characteristics**
- 背景は元素ごとに色相だけ少し変わる（青緑が土台。`background-tint`）。紙の質感と斜線の明暗は変えない。
- 名前は巨大な斜体（ラテン文字）か太い明朝（日本語）。上はほぼ白、下へ元素の色に染まる。カードの主役は写真と名前。
- ラベルは値より一段淡く（`faint`）、値は明るい灰（`body`）。
- 線は 1px・淡く。区切りに太い線や箱を使わない。
- 段階（0〜6）は「光と帯が増えていく」ことで表す。配置は変えない。

## Colors

### 面
- **背景画像**（`assets/traveler/night/bg-free.jpg`）が正。画像が無い時だけ `canvas`（#1d232f）〜`canvas-deep` の平塗り。
- 背景の色替えは `globalCompositeOperation='color'` で、暗い HSL（明度 10〜13%）を不透明度 0.55 で重ねる。暗い地では彩度の絶対量が効くので、明度を上げない。

### 文字
| 役割 | トークン | 使う所 |
|---|---|---|
| 主 | `ink` #d6dce2 | 見出し「旅人の記録」 |
| 名前 | `name-gradient`（ほぼ白 → 元素の淡い色） | 名前 |
| 値 | `body` #ccd3d9 | AR・時間帯・機種・推しの値 |
| 弱 | `muted` #aeb6bf | タグ・キーワード |
| ラベル | `faint` #7d8893 | 「推し」「性別」「VC」 |

### 元素の色
- 元素色そのもの（`pyro` など）は**アイコンと光**に使う。文字色にはそのまま使わず、白へ 42% 寄せた `accent` にする。
- 斜線は灰みへ寄せた `line`。元素色が線として強く出るのは段階3以上の光（`frame-glow`）だけ。

## Typography

### 階層
| トークン | 書体 | 大きさ | 太さ | 字間 | 用途 |
|---|---|---|---|---|---|
| `eyebrow` | Noto Serif JP | 32 | 500 | .42 | 「旅人の記録」（`accent` 色）＋右に淡い線 |
| `name-latin` | Cormorant Garamond 斜体 | 178 | 600 | – | ラテン文字の名前（最小60・最大3行・グラデーション） |
| `name-jp` | Noto Serif JP | 116 | 700 | .04 | 日本語の名前（最小48・グラデーション） |
| `info` | Noto Sans JP | 33 | 400 | .04 | プレイ情報の3列（最小22。ラベルは 0.8 倍） |
| `keywords` | Noto Sans JP | 27 | 400 | .04 | タイプのキーワード |
| `catch` | Noto Serif JP | 30 | 500 | – | 段階5以上のタイプの一言（両脇に短い線） |
| `tag` | Noto Sans JP | 29 | 400 | .06 | #タグ（最大2行） |
| `bio` | Noto Serif JP | 42 | 500 | .10 | ひとこと（左に短い斜線。最大3行） |

### 原則
- **感情は明朝、事実はゴシック。** 迷ったら「書いた人の気持ちか、データか」で決める。
- **入らない時は縮める → 折り返す → 末尾を「…」。** 各トークンの `min` より小さくしない（`fit()`）。
- 字間は見出しほど広く、本文ほど狭く。
- 絵文字は各書体の後ろに `Apple Color Emoji` などを足して表示する。

## Layout

### 構図
- キャンバスは 1600×900。斜線は上端 x=741・下端 x=441（背景画像に描かれている）。
- 人物は斜線の左で切る。斜線は人物の上に引き直す（`drawFrameLines()`）。
- 本文の左端＝斜線＋108、右端＝1522。上から：見出し（108）→ 名前 → 推し → 情報3列 → キーワード／一言 → 7元素 → タグ → 罫 → ひとこと（ベースライン 838）。
- タイプのバッジ（段階6）は右上（中心 x=右端−210, y=128）。名前はバッジを避けて縮む。

### 余白
- 主な間隔は 24・30・48・60 の段階。新しい要素を足す時はこの中から選ぶ。
- 情報3列は列幅を内容で配り、余りは最大 60/列だけ広げる。列の区切りは 1px・不透明度 .45。

### 写真
- 写真が無い時は斜線の左に星座（`nightConstellation()`）。
- 背景を透過した PNG もそのまま斜線の左に入る。

## Elevation & Depth

影で浮かせず、**光**で奥行きを付ける。
- 点灯した記章：元素色 .55 の光（ぼかし＝大きさ×.3）。
- 斜線：段階3以上で `accent` の光（ぼかし 12、段階6は 18）。
- 元素の帯（`edge-*.webp`）：段階3以上で下辺の右に重ねる。段階6は人物の前にも一本（`nightFrontBand()`、screen 合成）。

## Components

### 7元素の行
- 並び：炎・水・風・雷・草・氷・岩（`NIGHT_EMBLEM_ORDER`）。大きさ 82・間隔 24。
- 素材：`assets/traveler/icons/*.webp`（依頼者提供）。点灯＝元の色＋光、未点灯＝淡い灰色（#c3cbd2 に塗り替え）・不透明度 .5。
- ETI の判定元素の下に小さな斜体「ETI」（段階3以上の比較見本だけ。テスター版は ETI の自己選択を使わない＝`ETI_SELF_SELECT = false`）。

### タイプのバッジ（段階6）
- 武器の形の枠（`weaponFrame()`、`accent`）の中に元素アイコン。右にタイプ名・英字コード・「完全解析」の札。

### ひとこと
- 左に短い斜線、その上に全幅の淡い罫（`rule-strong`）。段階5以上は同じ行の右端に星（解析段階）。

### 段階（0〜6）
| 段階 | 足されるもの |
|---|---|
| 0 | 土台（背景・斜線・文字・7元素） |
| 3 | 斜線の光・元素の帯（.7） |
| 5 | タイプの一言・星・帯（.85、縦 1.25 倍） |
| 6 | バッジ・帯（.95）・人物の前の帯 |

## Do's and Don'ts

### Do
- 元素の色は「光るもの」にだけ使う。
- 新しい文字要素は、まず上の階層表のトークンから選ぶ。
- ラベルは `faint`・0.8 倍、値は `body` の二段で書く。
- 変更したら保存PNGで確認する（プレビュー＝保存PNG。`docs/traveler/PRODUCTION_GUIDE.md`）。
- 長い名前・長いひとこと・写真なしでも崩れないことを確かめる（`traveler-e2e`）。

### Don't
- 名前以外を太字（600 以上）にしない（ETI の小さな斜体だけ例外）。名前のグラデーションをほかの文字に広げない。
- 元素色をそのまま文字色や面の塗りに使わない。
- 背景の明るさや紙の質感を色替えで変えない（色相と彩度だけ）。
- 線を太くしたり、箱で囲ったりしない。
- 段階で配置を動かさない（足すのは光・帯・バッジ・星）。
- 特定のゲームやブランドの見た目・ロゴを持ち込まない。配信する素材は利用条件を確認したものだけ（`docs/traveler/ASSETS.md`）。

## フリー版 v2（星縁・2026-12-07。承認前は風だけ）

指示書とモックアップ：`docs/traveler/reference/free-v2-20261207/`。`NIGHT_FREE_V2` に設定のある元素だけがこの形になり、それ以外は上の決まりのまま。

- **コンセプト：** 静謐・知的・神秘的・控えめな高級感。派手な装飾・過剰な発光は使わない。
- **構図：** 外周フレーム（内側 46px）の中に、左の人物と右の記録。文字の左端は斜線＋60、右端 1270（ひとことは 1300）。右上（中心 1376,206）に大型紋章。
- **文字：** 見出し 28/.5（白銀）、名前 欧文 150・500 斜体／和文 100・600（左上の白銀 → 右下の元素色のグラデーション。**光と影なし**）、情報 27（行間 1.45）、タグ 25/.08、ひとこと 34/.18。
- **色：** 元素色は設定の `tone`（風 #5fcdb4＝アイコンの色）。銀は `silverOf()`＝淡い銀に元素色を少し。
- **装飾（すべて Canvas）：** 極細の二重線のフレームと四隅の星、名前の下の流れる線と星、◆の区切り線、両端が消える区切り線、右下の MONDAY。
- **背景：** 元素の模様は画像素材で表す（Canvas で元素の効果を作らない）。風は `assets/traveler/night/anemo/`（0/6 背景・3/6・5/6・6/6 の重ね素材）。6/6 の人物の手前の層は、文字側を淡くして可読性を保つ。素材の仕様は同フォルダの README。
- **主役と段階（2026-12-07 最終改修指示書・以前の指示に優先）：** 主役は本人の肖像と名前。称号と紋章は装飾。カードは 4 段階（0/3/5/6 → 1〜4/4）で、右上の小さな紋章の四方の菱形（上→右→下→左）と銀細工で解放を表す。遠景の都市・遺跡は 4/4 だけ、称号は 2/4 から、性格紹介は 3/4 から。装飾は増やしすぎない。表は `docs/traveler/reference/wind-final-20261207/README.md`。
- **金属は白銀で統一：** フレーム・紋章・区切り線・MONDAY の金属表現は冷たい白銀（`silverOf`・`silverBright`）。金色・黄みの金属、元素色の金属は使わない。元素色はアイコン・好きな元素・四芒星の中心のごく淡い光だけ。
- **紋章とプロフィール（2026-12-07 最終調整）：** 紋章の四方は先端の鋭い白銀の四芒星（上下は縦長・左右は横長）。円環は天球儀・腕時計の目盛りのように段階ごとに完成する。プロフィールは小さな欧文ラベル＋読みやすい値の組（AGE・GENDER・AR・VC など）。年齢・性別は本人が掲載を選んだ時だけ。詳細は `docs/traveler/reference/wind-polish-20261207/README.md`。
- **プレミアとの境界：** 段階0（フリー）に診断の紋章・タイプコード・称号・一文・星座・特別な効果を入れない。段階3以上の比較見本では大型紋章を診断の紋章（バッジ）に譲る。

## AI・制作者への頼み方（例）

- 「DESIGN.md の `tag` トークンで、タグの下に“よく遊ぶ時間帯”を一行足して。色は `muted`」
- 「段階4に何か足すなら、Elevation & Depth の“光”の範囲で。配置は動かさない」
- 「白銀テーマを作る時は、この文書の構成（Colors / Typography / Layout / Components / Do's and Don'ts）で別ファイルにする」

# 新版解析レポートの試作（report-reader-next）

架空の二つの結果だけで動く、独立した画面の試作です。**デモ・請求なし。** 今のサイトとはつながっていません。

## 起動と停止
- 起動：`node tools/serve.mjs`（既定は http://127.0.0.1:4917/ 。番号を変えるときは `node tools/serve.mjs 5000`）
- 停止：起動した画面で Ctrl+C
- 一つのファイルにまとめる：`node tools/build-single.mjs <出力先.html>`（端末でそのまま開ける）

## 中身
| 場所 | 役割 |
|---|---|
| `index.html`・`ui/`・`styles/` | 画面。外部の部品は使わない |
| `fixtures/` | 架空の本文データ。本文は、開く権利を確かめた後に読み込む |
| `fixtures/edit-ledger.json` | 今の版から変えた・省いた文の記録（変更前、変更後、理由） |
| `assets/` | 縮小した画像と、必要な字だけの書体（SIL Open Font License。`FONT-LICENSE-*.txt`） |
| `tools/` | 本文データ・画像・書体を作り直す道具。素材一式（Claude_Report_Kit）の場所を引数で渡す |
| `tests/` | 画面の試験 |
| `docs/` | 検査結果と、承認後の比較実験の設計 |

## 試験
`NODE_PATH=<playwright のある場所>` を付けて、起動中に実行します。
- `node tests/browser.js layout 390 night`（幅 320〜1280、`night`／`silver`。`LAND=1` 横向き、`TX=1` 文字200%、`RM=1` 動き軽減、`SHARD=1/2` 分割）
- `node tests/v6.js <nav|first|data|ppl|edge|text|sale|content> [night|silver] [幅]`（改修 v6 の受け入れ）、`node tests/data-v6.mjs <前の版の fixtures>`（データ照合）
- `tests/past/` は v2〜v5 の試験。今の画面にない部品を探すので、記録として残している（対応は `docs/V6_RESULT.md`）
- `node tests/browser.js flow`・`RRN_OUT=<PDFの出力先> node tests/browser.js print`・`node tests/photo-contrast.js night`

本文は `tools/build.mjs` で作り、続けて `tools/revise.mjs`・`revise3.mjs`・`revise4.mjs`・`revise5.mjs`・`revise6.mjs`（改修 v2〜v7。原稿は `tools/v6/`、旧版から戻した分析は `tools/v7/add.mjs`）を通します。`fixtures/` を直接直すと、作り直しで消えます。

## 守っていること
- 変更はこのディレクトリの中だけ。既存の画面、決済、認証、購入履歴、PDF、設定には触れない。
- `scripts/build-public.js` は `prototypes/` を配信しないので、公開サイトには出ない。
- 模擬購入としおりは、このタブを閉じると消える。

## 知っておくこと
- この試作の「購入済み」は見せ方の確認用で、本物のアクセス制御の代わりにはならない。
- 価格は解析レポート 1,000円、完全解析・DIPPER 3,000円（税込・別売）。
- 印刷・PDF は、白銀で読んでいても夜の配色で、余白まで黒い背景のまま出る（改修 v7。運営者の指示）。旧版の保存 PDF と同じものではない。
- 価値観辞典の20文は新しく書いた案。今の版には入れていない。
- 計測は入れていない。

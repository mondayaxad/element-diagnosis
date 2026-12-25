# 結果の共有画像（OGP）と結果を開く演出（2026-12-25〜）

- 描画：`lib/orbit-ogp.mjs`（元素診断 `api/og-image.mjs`・邪眼診断 `api/jagan-og.mjs` で共通）。1200×630 の PNG。
- 下地：`assets/ogp/orbit/`（左2枚・右は人物ごと135枚＋人物なし2枚・印39枚）と書体 `api/_orbit-og-font.mjs`。作り直しは `node scripts/build-orbit-ogp.mjs <支給キットのフォルダ>`（Playwright が要る）。
- 対応表：`js/orbit-characters.js`（画面）と `lib/orbit-characters.mjs`（サーバー）は同じ中身。`node scripts/orbit/import-kit.mjs <支給キットのフォルダ>` が書き出す。手で直さない。
- 人物の番号：`api/_og-data.mjs` の `CHAR_IDS` は発行済みの URL が指すため並びを変えない。新しい人物は末尾に足す。
- 見た目を変えたら版を上げる：元素診断は `ORBIT_OG_VERSION` と `api/share.js` の `&v=`、邪眼診断は `OG_DESIGN_VERSION` と `SHARE_VERSIONS`（`jagan/engine/runtime.mjs`・`js/jagan-mypage.js` の両方）。
- 演出：`js/orbit-engine.js`（支給のまま）を `js/orbit-reveal.js` が結果ページに重ねる。外す時は `js/eti-flags.js`・`js/jagan-flags.js` の `reveal`。
- テスト：`tests/orbit_ogp.test.js`・`tests/orbit_reveal.test.js`。

以下は以前の画像（`js/ogp-card.mjs`）の記録。今の共有画像では使っていない。

# OGP（api/og-image）のフォントと事前生成の下地

- `assets/ogp/fonts/noto-serif-jp-700-og.woff`：Noto Serif JP（Bold 700）を、シェアカードで使う文字だけに絞ったもの（WOFF）。
  - ライセンス：SIL Open Font License 1.1（Noto CJK / Google Fonts）。https://openfontlicense.org
  - 収録文字：api/_og-data.mjs の元素・武器・国家・タイプ名・キャラクター名、カードの固定文言、数字、英大文字。
    キャラクターやタイプ名を追加したら、文字を足して作り直すこと（足りない文字は描かれない）。
    作り直し：`node scripts/build-ogp-font.mjs`（収録文字は assets/ogp/fonts/og-chars.txt ＋ api/_og-data.mjs の名前）。
    続けて api/_og-font.mjs を更新する（build-ogp-bases.mjs が書き出す。2026-12-15 は下地を変えずに api/_og-font.mjs だけを書き直した）。
- 関数へは `api/_og-font.mjs`（上の WOFF を base64 にしたもの。build-ogp-bases.mjs が書き出す）で同梱する。
- `assets/ogp/bases/<タイプコード>.jpg`（35枚）・`mirror-<元素>.png`（7枚）：`node scripts/build-ogp-bases.mjs --quality 95` で作る下地と札。
  背景・デザイン（js/ogp-card.mjs・js/ogp-theme.mjs）・フォント・タイプ名を変えたら作り直してコミットする。

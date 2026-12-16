# element-diagnosis 開発メモ

- 配信は `scripts/build-public.js` の公開リストに載せたファイルだけ（`dist/`）。SEO の方針は `scripts/seo-policy.js`。
- テスト：`npm test`。

## 旅人の記録（仮称）

- 制作手順（描画元・素材・見本の開き方・PNG 生成・検証）：[docs/traveler/PRODUCTION_GUIDE.md](docs/traveler/PRODUCTION_GUIDE.md)
- デザインの決まり（色・文字・配置・段階・Do/Don't）：[docs/traveler/DESIGN.md](docs/traveler/DESIGN.md)
- 素材一覧（出典・利用条件・推奨トリミング・仮素材）：[docs/traveler/ASSETS.md](docs/traveler/ASSETS.md)
- β1 の報告・未決事項：[docs/traveler/BETA1_REPORT.md](docs/traveler/BETA1_REPORT.md)

## 星縁スターコネクト（旧称：星縁（仮））

- **元素診断チームへの引き継ぎ書（2026-12-15・最初に読む）**：[docs/starconnect/HANDOFF_TO_GENSO_TEAM.md](docs/starconnect/HANDOFF_TO_GENSO_TEAM.md)
- 引き継ぎ資料のHTML版（画面・カード・色と文字・引き継ぎ書・カードのデザインの決まり）：`docs/starconnect/handoff/index.html`。同じフォルダにデモの1枚HTML・相性レポート見本PDF。作り直しは `node scripts/build-starconnect-handoff.mjs`

- 作業記録・朝の5分手順・接続状況：[docs/seien/STATUS.md](docs/seien/STATUS.md)（指示書は docs/seien/01_START.md・03_QA.md）
- 権限と消費の判断は `js/seien-core.js` に集約（画面と API は同じ関数を使う）。`seien.html` は `node scripts/build-seien-html.mjs` で作る。

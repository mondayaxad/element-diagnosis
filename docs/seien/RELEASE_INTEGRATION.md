# 星縁 リリース統合メモ（2026-12-14）

指示書 `Seien_Claude_Release_Handoff.md` に沿って、最新の main を起点に星縁の変更を差分単位で載せ直した記録。
**本番反映・main へのマージ・本番 DB 書き込み・Stripe 本番の変更はしていない。**

## 1. 起点と調査結果

| 対象 | 状態（2026-12-14 時点・読み取りのみ） |
|---|---|
| GitHub main | `53472ca`（本番デプロイと同じ）。これを起点に採用 |
| 星縁ブランチ | `claude/seien-social-demo` `84437f1`（main より 240 先行・126 遅れ、分岐点 `6fd29427`）。参考資料として扱い、一括マージはしない |
| Vercel 本番 | `dpl_mfEhuWGj56SbqYrrydEvRFCDSUg8`（main@53472ca, READY）。切り戻し先の候補 |
| Vercel Preview の環境変数 | Preview 用 Supabase・Stripe Test・販売フラグは **`release-c-preview` ブランチ限定**。ブランチ指定なしの Preview には Supabase 接続が無い |
| Supabase 本番 | public 26 表すべて RLS 有効。星縁の表は無い。migrations 履歴は空 |
| Supabase Preview | このセッションから到達できない（管理 API のトークンが無効） |
| Stripe | このセッションから接続できない（MCP がプロキシで拒否） |

本番の件数（2026-12-14 22:57 UTC、読み取りのみ）：diagnosis_sessions / results / answers 各 3742、profiles 83、
purchase_entitlements 10（全 active）、complete_orders 1010（paid 19・refunded 5・expired 985・checkout_open 1）、
complete_reports 5、jagan_orders 70（paid 5・refunded 2・expired 63）、jagan_entitlements 3、type_report_orders 3、
result_resume_links 3702、stripe_webhook_events 1014。

## 2. 載せ直しの方法

1. 星縁ブランチで追加され、main に存在しないファイル 556 件をそのまま追加。
2. 星縁だけが変更したファイル：`assets/emblems/2026-autumn/awakened/{dendro,geo}.png`、`jagan/complete/view.mjs` を採用。
3. 両方で変わったが星縁側が main を包含しているファイル：`vercel.json`、`scripts/build-public.js`、`scripts/seo-policy.js`、`mypage.html`、`tests/public_build.test.js` は星縁版を採用（星縁側の削除行は星縁自身の意図した変更のみ）。
4. 星縁ブランチが main より古いだけのファイル 46 件（GA4 購入計測、タイプページのキャラ除外、`api/stripe-webhook.js` など）は **main のまま**。

既存の診断・購入・Stripe Webhook・DB アクセスのコードは main から変えていない。

## 3. SQL の修正（Preview 下書きのみ・未適用）

`seien_01` と `seien_02` が同じ名前 `seien_payment_events` で列の違う表を作っており、`if not exists` のため 02 の表が黙って作られなかった。
02 側を `seien_shared_payment_events` に改名し、02 用の切り戻し下書きも合わせた（01 の表を消してしまう誤りを解消）。
JS / API からはどちらの名前も参照していない。DROP を含む `seien_99_rollback_*` は**実行しない**。

## 4. 既存データの保持（架空データでの前後比較）

`scripts/seien-migrate-check.cjs`（PGlite = PostgreSQL 17.5 をメモリ上で使用。実環境には接続しない）：

- `tests/pg/db_setup.js` と同じ段階で本番相当のスキーマを作成し、リポジトリの架空データを投入。
- 既存 28 表（public 26 + auth 2）の全行ハッシュ・件数、記録 ID と購入権の対応、スキーマ指紋（列・制約・ポリシー・権限・関数）を保存。
- 星縁 SQL 01・02 を **2 回**適用 → 2 回とも既存表の変化 0、スキーマ同一。
- 星縁 24 表はすべて RLS 有効、anon の読み取り・authenticated の直接 INSERT なし。
- ダンプ → 別 DB に復元して同一。
- 切り戻し（`seien_flags` の connections / shared_basic / checkout_enabled を false）後も既存表は同一。

限界：架空データには complete_orders・jagan・再開リンクの行が無く、有料・返金の行そのものはこの検査で通していない。

## 5. 切り戻し手順

1. 星縁の入口と新規販売を止める（本番ホストでは `seien.html` / `traveler.html` / マイページの入口が既に非表示。DB を使う段階では `seien_flags` を false）。
2. Vercel で直前の本番デプロイ（現時点 `dpl_mfEhuWGj56SbqYrrydEvRFCDSUg8`）へ Instant Rollback。
3. 書き込まれた星縁データは保持。DROP・全削除はしない。

## 6. 残っている公開判断

- 星縁はまだサーバー側の保存・認証連携・星縁商品の決済が無く、端末内（localStorage）だけで動く。公開できるのは「本番ホストでは準備中表示のまま静的ファイルを載せる」段階まで。
- 本番 DB への星縁 SQL 適用は、Preview DB での検証が済むまで行わない。
- Preview DB での検証は `release-c-preview`（2026-12-14 に統合と同じ内容 3ba9a83 を通常 push）で行う。Supabase Preview の読み取り手段と Stripe（テスト）への接続は未確保。

相性レポート（統合とは別記録）：価格は 1,000 円に決定（2026-12-14）。未決は 文字サイズ据え置きによる一部ページの縦長、
ログイン時のカード背景段階（購入規則により 1/4 のまま）。

第58回（2026-12-14）：相性レポート v57 をリリース候補とする監査を受け、早見表の順番、価値観・距離感の表、言い切りの抑制、関係マップの境界（20・40）、総括の判断基準、交流を希望しない相手に誘い文を出さない、を反映（tests/seien_r58.test.js）。

第58回（2026-12-15）：価格の確認。相性レポート 1,000円。元素診断の完全解析は、解析レポートの購入の有無にかかわらず 3,000円（星縁の自分の商品から追加 2,000円の差額を廃止。元素診断側の complete_13 と同じ）。

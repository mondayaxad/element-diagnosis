# 「この人の解析レポート」（他の会員向けの個人の解析）を今は作らない理由と、足りないもの

> **2026-12-23 追記：作りました（Preview だけ）。** 下の「無い理由」は当時の調査の記録です。
> - 会員が見る相手のページ：購入済み→「解析レポートを読む」、未購入→「◯◯さんの解析レポートを購入」、相手が受付を止めている・未成年→タイプ別レポート。未会員→タイプ別レポート。
> - 受付の初期値は「受け付ける」（運営者の決定）。止められるのは設定（歯車）の画面だけ。
> - 表：`docs/sql/starconnect_07_DRAFT_PREVIEW_ONLY.sql`（本人の購入権とは別）。旗：`STARCONNECT_REPORT_SALES_OPEN`。本番は `STRIPE_PRICE_MEMBER_REPORT` も必要。
> - 本番の前に決めること：今いる会員への事前の知らせ、利用規約・プライバシーポリシーの記載、還元の有無、価格。

2026-12-22 の最終指示（プロフィールのレポートの入口）のうち、
「他の会員・未購入：この人の解析レポートを購入」「他の会員・購入済み：この人の解析レポートを読む」は実装していません。
他の会員には、今ある商品の「タイプ別レポート」（35タイプ共通・¥1,000）を出しています（文言も「タイプ別レポートを購入」のまま）。

## 今の仕組み（本人専用）
- 解析レポート（¥1,000）・完全解析（¥3,000）は、**診断した本人の記録**（diagnosis_sessions）に結び付く購入権（record_entitlements・旧 purchase_entitlements）。
  申込は本人のログインと、その記録の購入対象トークン（/api の record context）が前提。閲覧の可否も「本人の記録の権利」だけで決まる。
- 第三者が買える経路・第三者に読ませる権限・所有者の許可を記録する表は、本番の仕組みにはない
  （デモの seien-core.js の shared_basic / shared_full は Preview 用の見本で、実決済・実DBには繋がっていない）。

## 作るのに必要なもの
1. 仕様：販売の可否・価格・所有者への還元の有無、読める範囲（回答・数値・完全解析の深層を含めるか）、所有者が許可を取り消した後の扱い、未成年の扱い、返金。
2. DB（追加のみ）
   - 所有者の公開・販売の許可：`sc_report_share_consents`（owner_user_id, diagnosis_session_id, product, terms_version, granted_at, revoked_at）
   - 第三者の閲覧権：`sc_report_viewer_entitlements`（buyer_user_id, owner_user_id, diagnosis_session_id, product, status, stripe_checkout_session_id unique, created_at）。本人の record_entitlements とは別の表
   - 本人の権利の表は変えない（本人の覚醒＝紋章の段階は本人の権利だけで決まる）
3. 権限：閲覧の API は「所有者の許可が有効」かつ「買った本人」の時だけ。所有者のブロック・非公開・退会で止める。本人用の閲覧トークンを流用しない
4. 決済：新しい Stripe の商品（product_type を分ける）、Webhook での付与、二重購入の防止（buyer×owner×record×product の一意）
5. 画面：所有者の設定（許可・取り消し）、購入確認、閲覧画面（本人用の画面と分ける）

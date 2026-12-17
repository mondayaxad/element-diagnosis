-- ============================================================
-- スターコネクト 03：サーバー（service_role）に sc_* の読み書きの権限を与える（Preview DB 用の下書き）
--   starconnect_01 の最初の版では anon・authenticated の権限を外しただけで、service_role への付与が無かった
--   （Supabase の既定の付与が無い環境では、サーバーの読み書きが permission denied になる）。
--   01 は直したので、新しく作る環境では 01 だけでよい。01 を適用済みの環境にはこれを当てる。何度実行しても同じ。
-- ============================================================
begin;
grant select, insert, update on public.sc_profiles, public.sc_hearts, public.sc_stars, public.sc_withdrawn, public.sc_blocks,
  public.sc_abuse_reports, public.sc_pair_orders, public.sc_pair_copies, public.sc_payment_events to service_role;
grant delete on public.sc_hearts, public.sc_stars, public.sc_blocks to service_role;
commit;

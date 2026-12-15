-- ============================================================
-- スターコネクト 02：相性解析の返金・異議申し立て（dispute）を注文に反映する（Preview DB 用の下書き）
--   ・sc_pair_orders の status に refunded・disputed を足す（既存の値はそのまま使える）。reversed_at を足す。
--   ・新しい表（sc_*）だけを変える。既存の表・行は触らない。何度実行しても同じ結果。
--   ・refunded・disputed の注文は「支払い済みの二人は1件だけ」の索引（status = 'paid'）から外れるため、同じ二人をもう一度買える。
-- ============================================================
begin;
alter table public.sc_pair_orders drop constraint if exists sc_pair_orders_status_check;
alter table public.sc_pair_orders add constraint sc_pair_orders_status_check check (status in ('pending', 'paid', 'canceled', 'refunded', 'disputed'));
alter table public.sc_pair_orders add column if not exists reversed_at timestamptz;
commit;

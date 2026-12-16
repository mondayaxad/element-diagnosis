-- ============================================================
-- starconnect_05（Preview 用の案）：相性解析の支払い確定を1つのトランザクションにし、購入時点の内容を固定する
--   ・追加のみ。既存の行・列・制約は変えない（DROP・全件削除なし）。二度適用してよい。
--   ・sc_pair_orders.snapshot：注文を作った時に購入者が確認した両視点の内容（表示名・タイプ・診断日・計算版・本文）
--   ・sc_pair_copies.content：支払いが確定した時に、その視点で固定した本文（fixed_at はその時刻）
--   ・sc_pair_settle(注文, 照合ID, 支払い時刻)：注文を行ロックし、状態の確認・paid 化・照合の記録・両視点の作成を同じトランザクションで確定する。
--       pending → paid には照合ID（Stripe で支払いを確かめた印）が要る。paid の注文は不足している視点だけを補う。
--       取消・返金・異議中の注文は戻さない。既にある視点（受取拒否済みを含む）は上書きしない。
--       同じ二人の支払い済みが既にある場合は 'duplicate' を返し、この注文は pending のまま残す（返金の対象として運営が個別対応）。
-- 本番への適用は運営の承認の後（別手順）。
-- ============================================================
begin;

alter table public.sc_pair_orders add column if not exists snapshot jsonb;
alter table public.sc_pair_copies add column if not exists content jsonb;
alter table public.sc_pair_copies add column if not exists fixed_at timestamptz;

create or replace function public.sc_pair_settle(p_order uuid, p_event text, p_paid_at timestamptz)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  o public.sc_pair_orders%rowtype;
begin
  select * into o from public.sc_pair_orders where id = p_order for update;
  if not found then return 'not_found'; end if;
  if o.status = 'pending' then
    if p_event is null or p_event = '' then return 'pending'; end if;
    begin
      update public.sc_pair_orders set status = 'paid', paid_at = coalesce(p_paid_at, now()) where id = o.id and status = 'pending';
    exception when unique_violation then
      return 'duplicate';
    end;
  elsif o.status <> 'paid' then
    return o.status;
  end if;
  if p_event is not null and p_event <> '' then
    insert into public.sc_payment_events (event_id, order_id) values (p_event, o.id) on conflict (event_id) do nothing;
  end if;
  insert into public.sc_pair_copies (order_id, viewer_profile, perspective, content, fixed_at)
  values (o.id, o.buyer_profile, 'buyer', o.snapshot -> 'buyer', case when o.snapshot ? 'buyer' then now() end),
         (o.id, o.subject_profile, 'subject', o.snapshot -> 'subject', case when o.snapshot ? 'subject' then now() end)
  on conflict (order_id, viewer_profile) do nothing;
  return 'paid';
end
$$;

revoke all on function public.sc_pair_settle(uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.sc_pair_settle(uuid, text, timestamptz) to service_role;

commit;

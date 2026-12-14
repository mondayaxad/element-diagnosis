-- 星縁（仮）交流の保存の取り消し（Preview のみ）。デモの交流データはすべて消える。
begin;
drop table if exists public.seien_invites, public.seien_disclosure_grants, public.seien_payment_events, public.seien_purchases,
  public.seien_stars, public.seien_star_balances, public.seien_hearts, public.seien_profiles;
commit;

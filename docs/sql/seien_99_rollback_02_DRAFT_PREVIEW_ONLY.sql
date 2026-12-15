-- seien_02_shared_reports の戻し（Preview のみ）。第36回で追加した表だけを消す。既存の表・購入には触れない。
begin;
drop table if exists public.seien_metrics_daily, public.seien_metrics, public.seien_pilot_allowlist, public.seien_flags,
  public.seien_reaction_seen, public.seien_companion_dissolved, public.seien_daily_picks, public.seien_background_choice,
  public.seien_background_grants, public.seien_report_access, public.seien_outbox, public.seien_shared_payment_events,
  public.seien_shared_orders, public.seien_share_consent_events, public.seien_share_consents, public.seien_report_editions;
commit;

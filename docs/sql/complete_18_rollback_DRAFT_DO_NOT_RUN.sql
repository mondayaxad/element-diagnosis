-- 【DRAFT_DO_NOT_RUN】complete_18 の戻しの草案。別途の承認を得てから使う。
--   ETI-CHAR-2.2.0 の記録の注文・レポートが1件でもあれば、何も変えずに止まる（その場合は戻さず、前へ直す）。
begin;
do $$
begin
  if exists (select 1 from public.complete_reports where character_profile_version = 'ETI-CHAR-2.2.0')
     or exists (select 1 from public.complete_orders o join public.diagnosis_results r on r.session_id = o.diagnosis_session_id
                 where r.character_profile_version = 'ETI-CHAR-2.2.0') then
    raise exception 'ETI-CHAR-2.2.0 orders or reports exist: do not roll back';
  end if;
end
$$;
create or replace function public.complete_rc1_required_versions()
  returns table (diagnosis_version text, item_set_version text, scoring_version text,
                 translation_model_version text, character_profile_version text, mirror_model_version text)
  language sql immutable
  set search_path = ''
as $$
  select 'ETI-2.0'::text, 'ETI-ITEM-2.0.0'::text, 'ETI-SCORE-2.0.0'::text,
         'ETI-TRANS-2.0.0'::text, 'ETI-CHAR-2.1.0'::text, 'ETI-MIRROR-2.1.0'::text
$$;
revoke all on function public.complete_rc1_required_versions() from public, anon, authenticated;
grant execute on function public.complete_rc1_required_versions() to service_role;
alter table public.complete_reports drop constraint if exists complete_reports_versions_rc1;
alter table public.complete_reports add constraint complete_reports_versions_rc1 check (
  diagnosis_version = 'ETI-2.0' and item_set_version = 'ETI-ITEM-2.0.0' and scoring_version = 'ETI-SCORE-2.0.0'
  and translation_model_version = 'ETI-TRANS-2.0.0' and character_profile_version = 'ETI-CHAR-2.1.0'
  and mirror_model_version = 'ETI-MIRROR-2.1.0');
commit;

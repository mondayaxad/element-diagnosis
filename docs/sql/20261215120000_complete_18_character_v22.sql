-- complete_18：完全解析（COMPLETE-RC1）を作れる記録の版に、ETI-CHAR-2.2.0／ETI-MIRROR-2.2.0（124名：2.1.0 の118名＋スネージナヤの6名）を加える。
--   これまでの版（ETI-CHAR-2.1.0／ETI-MIRROR-2.1.0）の記録は、これまでどおり販売・生成できる（取り消さない）。
--   変えるのは次の2つだけ（データ・既存の行・権限は変えない）：
--     1. complete_rc1_required_versions() が返す版の組を2つにする（使う側はすべて「一致する組があるか」の EXISTS で判定している）
--     2. complete_reports の版の制約（complete_reports_versions_rc1）が、2つの組のどちらかを許す
--   キャラクター以外の4つの版（ETI-2.0・ETI-ITEM-2.0.0・ETI-SCORE-2.0.0・ETI-TRANS-2.0.0）は変えない。
--   Preview・本番とも同じ内容。二度実行しても同じ結果（冪等）。本番への適用は別途の承認の後（docs/sql/production）。
--   戻し：docs/sql/complete_18_rollback_DRAFT_DO_NOT_RUN.sql（2.2.0 の注文・レポートが無い時だけ）
begin;

do $$
begin
  if to_regprocedure('public.complete_rc1_required_versions()') is null or to_regclass('public.complete_reports') is null then
    raise exception 'complete_18 requires complete_01 (complete_rc1_required_versions / complete_reports)';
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
  union all
  select 'ETI-2.0'::text, 'ETI-ITEM-2.0.0'::text, 'ETI-SCORE-2.0.0'::text,
         'ETI-TRANS-2.0.0'::text, 'ETI-CHAR-2.2.0'::text, 'ETI-MIRROR-2.2.0'::text
$$;
revoke all on function public.complete_rc1_required_versions() from public, anon, authenticated;
grant execute on function public.complete_rc1_required_versions() to service_role;

alter table public.complete_reports drop constraint if exists complete_reports_versions_rc1;
alter table public.complete_reports add constraint complete_reports_versions_rc1 check (
  diagnosis_version = 'ETI-2.0' and item_set_version = 'ETI-ITEM-2.0.0' and scoring_version = 'ETI-SCORE-2.0.0'
  and translation_model_version = 'ETI-TRANS-2.0.0'
  and ((character_profile_version = 'ETI-CHAR-2.1.0' and mirror_model_version = 'ETI-MIRROR-2.1.0')
    or (character_profile_version = 'ETI-CHAR-2.2.0' and mirror_model_version = 'ETI-MIRROR-2.2.0')));

do $$
begin
  if (select count(*) from public.complete_rc1_required_versions()) <> 2 then
    raise exception 'complete_18: expected 2 supported version sets';
  end if;
end
$$;

commit;

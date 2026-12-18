-- 星縁スターコネクト 06：反応（共感・仲良くしたい・旅の仲間）の公開人数と、名前の公開の許可（v6.2 §1.1）。Preview の DB だけ。
-- 方針：追加のみ。DROP・DELETE・既存行の UPDATE はしない。
--   ・既存の反応は name_public = false（名前は出さない）。列の既定値で読み替えるだけで、行は書き換えない。
--   ・公開の範囲（公開／件数のみ／非公開）は sc_profiles.body.reactVis。無いページ（既存）は非公開として扱う（サーバー側）。
--   ・数えるのは「このページで集計してよい有効な相手」：公開中・停止されていない・未成年でない・どちらからもブロックがない。
--     同じ人の複数日のハートは1人。旅の仲間は相互スターの相手を1人1回。
--   旧コードはこの列を読まないので、適用後も旧コードのまま動く（読み戻しの確認は tests/pg/starconnect_06.pg.test.js）。
begin;

alter table public.sc_hearts add column if not exists name_public boolean not null default false;
alter table public.sc_stars add column if not exists name_public boolean not null default false;
alter table public.sc_stars add column if not exists mate_public boolean not null default false;

create or replace function public.sc_reaction_public(p_target uuid, p_kind text, p_names integer default 50)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with ok_people as (
    select p.id, p.slug, p.name, p.body
    from public.sc_profiles p
    where p.published
      and coalesce(p.body->>'suspended', '') <> 'true'
      and coalesce(p.body->>'minor', '') <> 'true'
      and p.id <> p_target
      and not exists (select 1 from public.sc_blocks b where (b.by_profile = p_target and b.target_profile = p.id) or (b.by_profile = p.id and b.target_profile = p_target))
  ),
  hearts as (
    select h.from_profile as id, bool_or(h.name_public) as named, max(h.created_at) as at
    from public.sc_hearts h where h.to_profile = p_target group by h.from_profile
  ),
  stars as (
    select s.from_profile as id, s.name_public as named, s.created_at as at
    from public.sc_stars s where s.to_profile = p_target
  ),
  mates as (
    select a.to_profile as id,
           (a.mate_public and b.mate_public and coalesce(o.body->'reactVis'->>'mate', 'private') = 'public') as named,
           greatest(a.created_at, b.created_at) as at
    from public.sc_stars a
    join public.sc_stars b on b.from_profile = a.to_profile and b.to_profile = a.from_profile
    join public.sc_profiles o on o.id = a.to_profile
    where a.from_profile = p_target
  ),
  picked as (
    select x.id, x.named, x.at from hearts x where p_kind = 'heart'
    union all select x.id, x.named, x.at from stars x where p_kind = 'star'
    union all select x.id, x.named, x.at from mates x where p_kind = 'mate'
  ),
  valid as (
    select k.id, k.named, k.at, o.slug, o.name from picked k join ok_people o on o.id = k.id
  )
  select jsonb_build_object(
    'count', (select count(*) from valid),
    'names', coalesce((select jsonb_agg(jsonb_build_object('name', v.name, 'slug', v.slug) order by v.at desc)
                       from (select * from valid where named order by at desc limit greatest(0, least(coalesce(p_names, 50), 200))) v), '[]'::jsonb)
  )
  where p_kind in ('heart', 'star', 'mate');
$$;

revoke all on function public.sc_reaction_public(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.sc_reaction_public(uuid, text, integer) to service_role;

commit;

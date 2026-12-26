-- 星縁スターコネクト 09：公開 URL の短い ID（/t/ の後ろの6文字）。Preview 専用の下書き。本番は運営者の承認後。
--   ・追加だけ。sc_profiles.slug（内部の ID・旧 URL）は変えない。同じプロフィールに別名を1つ紐付ける
--   ・一度決まった別名は変わらない。プロフィールが消えた後も行を残し（profile_id が null）、別の人に渡さない
--   ・発行はこの関数だけ。英小文字と数字から紛らわしい字（0 1 i l o）を除いた6文字を無作為に選ぶ
--   ・二度適用できる。最後の移行も、まだ無い人の分だけを足す
-- 戻し方：コードを先に戻す（旧 URL はずっと使える）。表と関数は残しておいてよい。消すと配った短い URL が開けなくなる
begin;

create table if not exists public.sc_public_ids (
  code text primary key check (code ~ '^[a-hjkmnp-z2-9]{6}$'),
  profile_id uuid unique references public.sc_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.sc_public_ids enable row level security;
revoke all on public.sc_public_ids from public, anon, authenticated;
grant select on public.sc_public_ids to service_role;

create or replace function public.sc_issue_public_id(p_profile uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  abc constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
  v text; s text; b bytea; i int; n int := 0;
begin
  -- 同じ人の同時の発行は1つずつ（行の鍵）。公開したことのない人には発行しない
  select slug into s from public.sc_profiles where id = p_profile and published for update;
  if not found then return null; end if;
  select code into v from public.sc_public_ids where profile_id = p_profile;
  if found then return v; end if;
  if s ~ '^[a-hjkmnp-z2-9]{6}$' then   -- すでに短い ID を使っている人は、それをそのまま使う
    insert into public.sc_public_ids (code, profile_id) values (s, p_profile) on conflict do nothing returning code into v;
    return v;
  end if;
  while n < 20 loop
    n := n + 1; v := ''; b := uuid_send(gen_random_uuid());
    for i in 0..5 loop v := v || substr(abc, 1 + get_byte(b, i) % 31, 1); end loop;
    if exists (select 1 from public.sc_profiles where slug = v) then continue; end if;   -- 旧 URL と重ねない
    insert into public.sc_public_ids (code, profile_id) values (v, p_profile) on conflict do nothing;
    if found then return v; end if;   -- 別の人の ID と重なった時は選び直す
  end loop;
  return null;
end $$;
revoke all on function public.sc_issue_public_id(uuid) from public, anon, authenticated;
grant execute on function public.sc_issue_public_id(uuid) to service_role;

-- 旧 URL の側からも、配り済みの短い ID と重なる名前を作らせない
create or replace function public.sc_slug_not_public_id() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.sc_public_ids where code = new.slug and profile_id is distinct from new.id) then
    raise exception 'slug is reserved' using errcode = 'unique_violation';
  end if;
  return new;
end $$;
revoke all on function public.sc_slug_not_public_id() from public, anon, authenticated;
drop trigger if exists sc_profiles_slug_reserved on public.sc_profiles;
create trigger sc_profiles_slug_reserved before insert or update of slug on public.sc_profiles
  for each row execute function public.sc_slug_not_public_id();

-- 移行：公開中で、まだ短い ID の無い人だけ（何度実行しても同じ）
select count(public.sc_issue_public_id(p.id)) as issued from public.sc_profiles p
 where p.published and not exists (select 1 from public.sc_public_ids i where i.profile_id = p.id);

commit;

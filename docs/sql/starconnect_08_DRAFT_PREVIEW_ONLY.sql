-- 星縁スターコネクト 08：ページの通報と、X のリンクの一時停止。Preview の DB だけ。本番は運営者の承認の後。
-- 方針：追加のみ（新しい表だけ）。既存の表・行・権限は変えない。何度実行しても同じ結果。
--   ・sc_page_reports：受付番号つきの通報（登録していない人からも届く）。補足・連絡先・送り主の印は、終結から30日で消す（運営の一覧を開いた時に実行）。
--   ・sc_x_holds：止めている「その人の、その X」。X の名前は小文字。別の X に変えた後のリンクは止めない。
--   ・sc_mod_log：運営の操作の記録（誰が・いつ・何をしたかだけ）。
begin;

create table if not exists public.sc_page_reports (
  id uuid primary key default gen_random_uuid(),
  receipt text not null unique,
  target_profile uuid not null references public.sc_profiles(id) on delete cascade,
  target_name text not null default '',
  x_handle text not null default '' check (x_handle ~ '^[a-z0-9_]{0,15}$'),
  profile_version integer not null default 0,
  reason text not null check (reason in ('x_unauthorized', 'impersonate', 'x_wrong', 'harass', 'spam', 'minor', 'repost', 'other', 'appeal')),
  note text not null default '' check (char_length(note) <= 300),
  contact text not null default '' check (char_length(contact) <= 200),
  reporter_profile uuid references public.sc_profiles(id) on delete set null,
  reporter_key text not null default '',
  status text not null default 'open' check (status in ('open', 'checking', 'acted', 'dismissed')),
  memo text not null default '' check (char_length(memo) <= 500),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  purged_at timestamptz
);
create index if not exists sc_page_reports_open on public.sc_page_reports (status, created_at);
create index if not exists sc_page_reports_by_reporter on public.sc_page_reports (reporter_key, created_at);
create index if not exists sc_page_reports_by_target on public.sc_page_reports (target_profile, created_at);

create table if not exists public.sc_x_holds (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.sc_profiles(id) on delete cascade,
  handle text not null check (handle ~ '^[a-z0-9_]{1,15}$'),
  report_id uuid references public.sc_page_reports(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  released_at timestamptz
);
create unique index if not exists sc_x_holds_one_active on public.sc_x_holds (profile_id, handle) where active;

create table if not exists public.sc_mod_log (
  id bigint generated always as identity primary key,
  report_id uuid references public.sc_page_reports(id) on delete set null,
  actor_user_id uuid not null,
  act text not null check (act in ('checking', 'hold', 'release', 'remove', 'dismiss', 'memo')),
  created_at timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['sc_page_reports', 'sc_x_holds', 'sc_mod_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;
grant select, insert, update on public.sc_page_reports, public.sc_x_holds to service_role;
grant select, insert on public.sc_mod_log to service_role;

commit;

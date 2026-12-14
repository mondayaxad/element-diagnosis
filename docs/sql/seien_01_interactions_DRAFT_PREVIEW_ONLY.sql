-- 星縁（仮）交流の保存（下書き）。Preview の DB だけに適用する。本番には適用しない（翌朝の判断）。
-- 現在のデモは端末内の保存（localStorage）。この表ができたら api 経由の保存に切り替える（docs/seien/STATUS.md「次の一手」）。
-- 方針：すべて RLS を有効にし、ブラウザ（anon / authenticated）からは直接読み書きさせない。読み書きは api/* が
--       サーバー用キーで行い、権限の判断は js/seien-core.js と同じ規則をサーバー側で当てる（購入者・対象ペアはサーバーで確定）。
begin;

create table if not exists public.seien_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9-]{1,32}$'),
  name text not null check (char_length(name) between 1 and 24),
  public_body jsonb not null default '{}'::jsonb,       -- 公開許可された項目だけ（公開ページ・公開 PNG・OGP の元）
  private_body jsonb not null default '{}'::jsonb,      -- 年齢・性別・UID など（相互開示でだけ使う）
  published boolean not null default false,
  listed boolean not null default false,               -- 一覧掲載（URL 公開とは別）
  compatibility_consent boolean not null default false,
  public_version integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_user_id)
);

create table if not exists public.seien_hearts (
  from_profile uuid not null references public.seien_profiles(id) on delete cascade,
  to_profile uuid not null references public.seien_profiles(id) on delete cascade,
  day date not null default (now() at time zone 'Asia/Tokyo')::date,
  primary key (from_profile, to_profile, day),
  check (from_profile <> to_profile)
);

create table if not exists public.seien_star_balances (
  profile_id uuid primary key references public.seien_profiles(id) on delete cascade,
  balance integer not null default 0 check (balance >= 0)  -- 負にならない（複数タブの同時送信も DB で止める）
);

create table if not exists public.seien_stars (
  id bigint generated always as identity primary key,
  from_profile uuid not null references public.seien_profiles(id) on delete cascade,
  to_profile uuid not null references public.seien_profiles(id) on delete cascade,
  kind text not null check (kind in ('new', 'reply')),
  op_id text not null unique,                              -- 同じ操作の重複を防ぐ
  created_at timestamptz not null default now(),
  unique (from_profile, to_profile),
  check (from_profile <> to_profile)
);

create table if not exists public.seien_purchases (
  id uuid primary key default gen_random_uuid(),
  buyer_profile uuid not null references public.seien_profiles(id),
  subject_profile uuid not null references public.seien_profiles(id),
  status text not null check (status in ('pending', 'paid', 'canceled')),
  amount_jpy integer not null check (amount_jpy = 500),
  stripe_checkout_session_id text unique,
  created_at timestamptz not null default now(),
  check (buyer_profile <> subject_profile)
);
create unique index if not exists seien_purchases_one_paid on public.seien_purchases (buyer_profile, subject_profile) where status = 'paid';
create unique index if not exists seien_purchases_one_pending on public.seien_purchases (buyer_profile, subject_profile) where status = 'pending';

create table if not exists public.seien_payment_events (
  event_id text primary key,                               -- Stripe の通知 ID（重複通知は1回だけ処理）
  purchase_id uuid references public.seien_purchases(id),
  processed_at timestamptz not null default now()
);

create table if not exists public.seien_disclosure_grants (
  owner_profile uuid not null references public.seien_profiles(id) on delete cascade,
  viewer_profile uuid not null references public.seien_profiles(id) on delete cascade,
  field text not null check (field in ('age', 'gender', 'uid')),
  created_at timestamptz not null default now(),
  primary key (owner_profile, viewer_profile, field)
);

create table if not exists public.seien_invites (
  id uuid primary key default gen_random_uuid(),
  from_profile uuid not null references public.seien_profiles(id) on delete cascade,
  to_profile uuid not null references public.seien_profiles(id) on delete cascade,
  purpose text not null check (char_length(purpose) <= 20),
  slot text not null check (char_length(slot) <= 30),
  vc text not null default '' check (char_length(vc) <= 20),
  message text not null check (char_length(message) <= 120),
  reply text check (reply in ('join', 'reschedule', 'pass')),
  op_id text not null unique,
  created_at timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['seien_profiles','seien_hearts','seien_star_balances','seien_stars','seien_purchases','seien_payment_events','seien_disclosure_grants','seien_invites'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

commit;

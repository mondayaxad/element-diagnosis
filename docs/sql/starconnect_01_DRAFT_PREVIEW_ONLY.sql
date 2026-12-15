-- 星縁スターコネクト：交流と相性解析の保存（Preview の DB だけに適用する。本番は運営者の承認の後）。
-- 方針（docs/starconnect/PLAN.md §3）：
--   ・新しい表（sc_*）だけを作る。既存の表・関数・権限には触らない。DROP・DELETE・UPDATE は含まない。
--   ・何度実行しても同じ結果になる（if not exists）。
--   ・全表で RLS を有効にし、anon / authenticated の権限を外す。読み書きは /api/starconnect がサーバー用キーで行い、
--     権限は js/seien-core.js と同じ規則をサーバーで当てる。
begin;

create table if not exists public.sc_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null unique references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,32}$'),
  name text not null check (char_length(name) between 1 and 24),
  body jsonb not null default '{}'::jsonb,                 -- 本人の入力（seien-core の人物の形。サーバーで整えた値だけ）
  x_url text check (x_url is null or x_url ~ '^https://(x|twitter)\.com/[A-Za-z0-9_]{1,15}$'),
  published boolean not null default false,               -- 公開ページ（/t/:slug）を出す
  listed boolean not null default false,                  -- つながりの一覧に載せる
  pair_visibility text not null default 'private' check (pair_visibility in ('private', 'companions', 'members')),
  pair_consent_at timestamptz,                            -- 相性解析への診断データの利用に同意した日時（private 以外にする時に必須）
  pair_terms_version text,
  public_version integer not null default 0,
  card_image_path text,                                   -- 公開カード画像（Storage）。未設定なら見本の画像
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (pair_visibility = 'private' or pair_consent_at is not null)
);

create table if not exists public.sc_hearts (
  from_profile uuid not null references public.sc_profiles(id) on delete cascade,
  to_profile uuid not null references public.sc_profiles(id) on delete cascade,
  day date not null,                                      -- 日本時間の日付
  created_at timestamptz not null default now(),
  primary key (from_profile, to_profile, day),
  check (from_profile <> to_profile)
);

create table if not exists public.sc_stars (
  from_profile uuid not null references public.sc_profiles(id) on delete cascade,
  to_profile uuid not null references public.sc_profiles(id) on delete cascade,
  kind text not null check (kind in ('new', 'reply')),
  reason text check (reason is null or reason in ('oshi', 'game', 'taste', 'profile', 'talk')),
  day date not null,
  created_at timestamptz not null default now(),
  primary key (from_profile, to_profile),
  check (from_profile <> to_profile)
);

-- 取り消したハート・スター（1日の回数には数えたまま）
create table if not exists public.sc_withdrawn (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('heart', 'star')),
  from_profile uuid not null references public.sc_profiles(id) on delete cascade,
  to_profile uuid not null references public.sc_profiles(id) on delete cascade,
  star_kind text check (star_kind is null or star_kind in ('new', 'reply')),
  day date not null,
  withdrawn_at timestamptz not null default now()
);
create index if not exists sc_withdrawn_from_day on public.sc_withdrawn (from_profile, day);

create table if not exists public.sc_blocks (
  by_profile uuid not null references public.sc_profiles(id) on delete cascade,
  target_profile uuid not null references public.sc_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (by_profile, target_profile),
  check (by_profile <> target_profile)
);

create table if not exists public.sc_abuse_reports (
  id bigint generated always as identity primary key,
  by_profile uuid not null references public.sc_profiles(id) on delete cascade,
  target_profile uuid not null references public.sc_profiles(id) on delete cascade,
  reason text not null check (reason in ('harass', 'spam', 'impersonate', 'minor', 'repost', 'other')),
  note text not null default '' check (char_length(note) <= 400),
  created_at timestamptz not null default now()
);

-- 相性解析レポートの注文（1,000円・1種類）。同じ二人は向きを問わず、支払い済みは1件まで
create table if not exists public.sc_pair_orders (
  id uuid primary key default gen_random_uuid(),
  buyer_profile uuid not null references public.sc_profiles(id),
  subject_profile uuid not null references public.sc_profiles(id),
  pair_key text not null,                                 -- 二人の id を小さい順に「:」でつないだもの
  status text not null check (status in ('pending', 'paid', 'canceled')),
  amount_jpy integer not null check (amount_jpy = 1000),
  calc_version text not null,
  env text not null check (env in ('test', 'live')),
  stripe_checkout_session_id text unique,
  buyer_record_id uuid,                                   -- 購入時に使った診断記録（diagnosis_sessions.id）
  subject_record_id uuid,
  facts jsonb not null default '{}'::jsonb,               -- 購入時に固定した、二人に見えていたプロフィールの範囲
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  check (buyer_profile <> subject_profile)
);
create unique index if not exists sc_pair_orders_one_paid on public.sc_pair_orders (pair_key) where status = 'paid';
create unique index if not exists sc_pair_orders_one_pending on public.sc_pair_orders (buyer_profile, subject_profile) where status = 'pending';

-- 当事者2名それぞれの閲覧権（購入者＝buyer の視点、解析対象者＝subject の逆視点・無料）
create table if not exists public.sc_pair_copies (
  order_id uuid not null references public.sc_pair_orders(id),
  viewer_profile uuid not null references public.sc_profiles(id) on delete cascade,
  perspective text not null check (perspective in ('buyer', 'subject')),
  refused_at timestamptz,                                 -- 逆視点の受取拒否
  created_at timestamptz not null default now(),
  primary key (order_id, viewer_profile)
);

create table if not exists public.sc_payment_events (
  event_id text primary key,                              -- Stripe の通知 ID・確認の照合 ID（同じものは1回だけ処理）
  order_id uuid references public.sc_pair_orders(id),
  processed_at timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['sc_profiles','sc_hearts','sc_stars','sc_withdrawn','sc_blocks','sc_abuse_reports','sc_pair_orders','sc_pair_copies','sc_payment_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    -- サーバー（service_role）だけが読み書きする。取り消し・ブロック解除は行の削除（sc_hearts・sc_stars・sc_blocks）
    execute format('grant select, insert, update on public.%I to service_role', t);
  end loop;
  grant delete on public.sc_hearts, public.sc_stars, public.sc_blocks to service_role;
end $$;

commit;

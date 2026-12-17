-- 星縁（仮）第36回：共有された解析の販売・納品・背景の特典・つながり・計測（下書き）。
-- Preview の DB だけに適用する想定。本番・既存の購入表（complete_* / jagan_* / type_report_*）には触れない。追加型のみ（既存の列・表を変えない）。
-- 規則の正本は js/seien-core.js（offerQuote / createOrder / paymentEvent / fulfillOrder / refundOrder / reconcile / readShared / bgCaps）。
-- 戻し方：seien_99_rollback_02_DRAFT_PREVIEW_ONLY.sql。テスト用データは末尾（env='test' のみ）。
-- 方針：RLS 有効・ブラウザから直接読み書きさせない。金額・特典・成功の判定はサーバーだけ（クライアントの値を信用しない）。
begin;

-- 承認済みの本文（版ごとに不変。購入者は購入時の版を読む。最新版で代用しない）
create table if not exists public.seien_report_editions (
  subject_profile uuid not null references public.seien_profiles(id) on delete cascade,
  product text not null check (product in ('shared_basic', 'shared_full')),
  content_hash text not null,
  rule_version text not null,
  element text not null check (element in ('pyro','hydro','anemo','electro','dendro','cryo','geo')),
  chapters jsonb not null,                -- 生回答・数値・UID・連絡先・非公開項目は入れない
  created_at timestamptz not null default now(),
  primary key (subject_profile, product, content_hash)
);

-- 本人の共有の確認（「この内容で共有して保存」の時だけ on。規約の版と本文の版に結びつける）
create table if not exists public.seien_share_consents (
  subject_profile uuid not null references public.seien_profiles(id) on delete cascade,
  product text not null check (product in ('shared_basic', 'shared_full')),
  status text not null check (status in ('on', 'off')),
  content_hash text,
  terms_version text not null,
  declined boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (subject_profile, product)
);
create table if not exists public.seien_share_consent_events (
  id bigserial primary key,
  subject_profile uuid not null references public.seien_profiles(id) on delete cascade,
  product text not null, status text not null, terms_version text not null,
  at timestamptz not null default now()
);

-- 注文（冪等キーで一つ。金額はサーバーの見積から）
create table if not exists public.seien_shared_orders (
  id uuid primary key default gen_random_uuid(),
  buyer_profile uuid not null references public.seien_profiles(id) on delete restrict,
  subject_profile uuid not null references public.seien_profiles(id) on delete restrict,
  product text not null check (product in ('shared_basic', 'shared_full')),
  content_hash text not null,
  element text not null,
  amount_jpy integer not null check (amount_jpy > 0),
  currency text not null default 'JPY' check (currency = 'JPY'),
  env text not null check (env in ('test', 'live')),
  status text not null check (status in ('pending','paid','fulfilled','expired','canceled','refund_due','refunded')),
  idem_key text not null unique,
  flag text,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  check (buyer_profile <> subject_profile)
);
create unique index if not exists seien_shared_orders_one_pending
  on public.seien_shared_orders (buyer_profile, subject_profile, product) where status = 'pending';

-- 決済の通知（署名を確かめた後に記録。同じ通知は一度だけ）
create table if not exists public.seien_shared_payment_events (
  event_id text primary key,
  order_id uuid references public.seien_shared_orders(id) on delete restrict,
  type text not null, amount_jpy integer, currency text, env text not null,
  received_at timestamptz not null default now()
);
create table if not exists public.seien_outbox (
  id bigserial primary key, kind text not null, order_id uuid, reason text, tries integer not null default 0,
  done boolean not null default false, created_at timestamptz not null default now()
);

-- 本文の権利と背景の特典（一つの処理で両方を作る。返金はその注文の分だけ無効）
create table if not exists public.seien_report_access (
  order_id uuid primary key references public.seien_shared_orders(id) on delete restrict,
  buyer_profile uuid not null, subject_profile uuid not null, product text not null, content_hash text not null,
  status text not null check (status in ('active','refunded'))
);
create table if not exists public.seien_background_grants (
  order_id uuid primary key references public.seien_shared_orders(id) on delete restrict,
  buyer_profile uuid not null, element text not null, stage smallint not null check (stage in (3, 4)),
  status text not null check (status in ('active','refunded'))
);
create table if not exists public.seien_background_choice (
  profile uuid not null references public.seien_profiles(id) on delete cascade, element text not null,
  stage smallint not null check (stage between 1 and 4), primary key (profile, element)
);

-- つながり：今日の星縁（同日は保存した一人だけ）・解除・表示した行の既読
create table if not exists public.seien_daily_picks (
  profile uuid not null references public.seien_profiles(id) on delete cascade,
  day date not null, picked_profile uuid references public.seien_profiles(id) on delete set null,
  dropped boolean not null default false, primary key (profile, day)
);
create table if not exists public.seien_companion_dissolved (
  a_profile uuid not null, b_profile uuid not null, at timestamptz not null default now(),
  primary key (a_profile, b_profile, at)
);
create table if not exists public.seien_reaction_seen (
  profile uuid not null, kind text not null check (kind in ('heart','star')), from_profile uuid not null,
  seen_at timestamptz not null default now(), primary key (profile, kind, from_profile)
);

-- 販売のフラグ（運営だけが変える）
create table if not exists public.seien_flags (
  key text primary key check (key in ('connections','shared_basic','shared_full','pair_paid','pilot_allowlist','checkout_enabled')),
  enabled boolean not null, updated_at timestamptz not null default now()
);
insert into public.seien_flags (key, enabled) values
  ('connections', true), ('shared_basic', true), ('shared_full', false), ('pair_paid', false), ('pilot_allowlist', true), ('checkout_enabled', true)
on conflict (key) do nothing;
create table if not exists public.seien_pilot_allowlist (profile uuid primary key references public.seien_profiles(id) on delete cascade);

-- 計測（内部ID・イベント名・許可した項目だけ。名前・本文・回答・URL・決済IDは入れない）
create table if not exists public.seien_metrics (
  id bigserial primary key, name text not null, profile uuid, day date not null,
  params jsonb not null default '{}'::jsonb, test boolean not null default false
);
create table if not exists public.seien_metrics_daily (
  day date primary key, report jsonb not null, computed_at timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['seien_report_editions','seien_share_consents','seien_share_consent_events','seien_shared_orders','seien_shared_payment_events','seien_outbox',
    'seien_report_access','seien_background_grants','seien_background_choice','seien_daily_picks','seien_companion_dissolved','seien_reaction_seen',
    'seien_flags','seien_pilot_allowlist','seien_metrics','seien_metrics_daily'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

commit;
-- テスト用データ（Preview のみ）：架空の協力者1人の確認と、env='test' の注文だけを入れる。実会員のデータは入れない。

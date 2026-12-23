-- 星縁スターコネクト 07：「この人の解析レポート」（ほかの会員が買う、個人の解析）。Preview の DB だけ。本番は運営者の承認の後。
-- 方針：追加のみ（新しい表だけ）。既存の表・行・権限は変えない。何度実行しても同じ結果。
--   ・本人の購入権（record_entitlements・purchase_entitlements・complete_*）とは別。ここで買っても、本人の証・段階は変わらない。
--   ・受付の初期値は「受け付ける」（運営者の決定 2026-12-23。行が無い＝受け付ける）。本人が設定（歯車）で止めた時だけ off の行ができる。
--     止めると新しい販売が止まる。購入済みの人は、買った時の内容を読める。
--   ・content は購入時に作った文章（数値・回答・UID・連絡先は入れない）。後で再診断しても、買った時の内容を読む。
begin;

create table if not exists public.sc_report_consents (
  owner_profile uuid primary key references public.sc_profiles(id) on delete cascade,
  status text not null check (status in ('on', 'off')),
  terms_version text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.sc_report_orders (
  id uuid primary key default gen_random_uuid(),
  buyer_profile uuid not null references public.sc_profiles(id),
  subject_profile uuid not null references public.sc_profiles(id),
  status text not null check (status in ('pending', 'paid', 'canceled', 'refunded', 'disputed')),
  amount_jpy integer not null check (amount_jpy = 1000),
  env text not null check (env in ('test', 'live')),
  stripe_checkout_session_id text unique,
  subject_record_id uuid,
  rule_version text not null,
  terms_version text not null,
  content jsonb not null,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  reversed_at timestamptz,
  check (buyer_profile <> subject_profile)
);
create unique index if not exists sc_report_orders_one_paid on public.sc_report_orders (buyer_profile, subject_profile) where status = 'paid';
create unique index if not exists sc_report_orders_one_pending on public.sc_report_orders (buyer_profile, subject_profile) where status = 'pending';

do $$ declare t text; begin
  foreach t in array array['sc_report_consents', 'sc_report_orders'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to service_role', t);
  end loop;
end $$;

commit;

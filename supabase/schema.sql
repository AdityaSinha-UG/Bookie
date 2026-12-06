-- supabase/schema.sql
-- Bookie database schema. Safe to re-run: it drops and recreates everything.
-- Run in Supabase: SQL Editor -> New query -> paste -> Run.  (Or: npm run reset)

drop table if exists missed_calls cascade;
drop table if exists inbox_tasks cascade;
drop table if exists chat_state cascade;
drop table if exists conversations cascade;
drop table if exists bookings cascade;
drop table if exists customers cascade;
drop table if exists activity_rules cascade;
drop table if exists activities cascade;
drop table if exists operators cascade;

-- ---------------------------------------------------------------------------
-- Operators (adventure companies). Only status = 'approved' are visible to Bookie.
-- ---------------------------------------------------------------------------
create table operators (
  id               uuid primary key default gen_random_uuid(),
  company_name     text not null,
  brand            text not null default 'bucketlistt' check (brand in ('bucketlistt', 'okghumo')),
  description      text,
  phone            text,
  email            text,
  city             text,
  address          text,
  certificate_url  text,
  status           text not null default 'pending' check (status in ('pending', 'approved')),
  guidelines_text  text,
  password_hash    text,                 -- scrypt hash, see lib/auth.ts
  created_at       timestamptz not null default now()
);
create unique index operators_email_unique on operators (lower(email));

-- ---------------------------------------------------------------------------
-- Activities offered by an operator.
-- ---------------------------------------------------------------------------
create table activities (
  id                 uuid primary key default gen_random_uuid(),
  operator_id        uuid not null references operators(id) on delete cascade,
  name               text not null,
  type               text not null default 'other' check (type in
                       ('skydiving', 'rafting', 'paragliding', 'trekking', 'bungee', 'scuba', 'camping', 'other')),
  location_name      text,
  lat                double precision,
  lng                double precision,
  price_per_person   integer not null default 0,          -- INR
  duration_mins      integer not null default 60,
  slots_per_day      text[] not null default '{"09:00"}', -- e.g. {"07:00","10:00","14:00"}
  capacity_per_slot  integer not null default 10,
  created_at         timestamptz not null default now()
);
create index on activities (operator_id);

-- ---------------------------------------------------------------------------
-- Structured rules. The CODE enforces these (lib/rules.ts), not the AI.
-- Null means "no limit".
-- ---------------------------------------------------------------------------
create table activity_rules (
  activity_id                  uuid primary key references activities(id) on delete cascade,
  min_age                      integer,
  max_age                      integer,
  max_weight_kg                integer,
  min_group                    integer default 1,
  max_group                    integer,
  cancel_free_hours            integer default 24,  -- full refund if cancelled this many hours before
  reschedule_free_hours        integer default 24,  -- free reschedule if this many hours before
  reschedule_fee               integer default 0,   -- INR per booking, charged inside the window
  refund_percent_after_window  integer default 0,   -- % refunded when cancelling inside the window
  max_wind_kmh                 integer,
  max_rain_mm                  numeric,
  extra_notes                  text                 -- free text, shown to the AI as info only
);

-- ---------------------------------------------------------------------------
-- Customers (identified by WhatsApp phone number, digits only e.g. 919876543210).
-- ---------------------------------------------------------------------------
create table customers (
  id               uuid primary key default gen_random_uuid(),
  phone            text not null unique,
  name             text,
  language         text default 'en',
  preferences      jsonb not null default '{}'::jsonb,
  memory_summary   text,
  whatsapp_opt_in  boolean not null default true,
  created_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Bookings.
-- ---------------------------------------------------------------------------
create table bookings (
  id              uuid primary key default gen_random_uuid(),
  customer_id     uuid not null references customers(id) on delete cascade,
  activity_id     uuid not null references activities(id) on delete cascade,
  date            date not null,
  slot            text not null,                 -- "07:00"
  group_size      integer not null default 1,
  ages            integer[] not null default '{}',
  total_amount    integer not null default 0,    -- INR
  payment_status  text not null default 'pending' check (payment_status in ('paid', 'partial', 'pending', 'refunded')),
  status          text not null default 'confirmed' check (status in ('confirmed', 'rescheduled', 'cancelled')),
  link_token      text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 16),
  created_at      timestamptz not null default now()
);
create index on bookings (customer_id);
create index on bookings (activity_id, date);

-- ---------------------------------------------------------------------------
-- WhatsApp conversation log.
-- ---------------------------------------------------------------------------
create table conversations (
  id           uuid primary key default gen_random_uuid(),
  customer_id  uuid not null references customers(id) on delete cascade,
  role         text not null check (role in ('user', 'assistant', 'operator')),
  content      text not null,
  created_at   timestamptz not null default now()
);
create index on conversations (customer_id, created_at);

-- When mode = 'human', Bookie stays silent and only relays operator messages.
create table chat_state (
  customer_id  uuid primary key references customers(id) on delete cascade,
  mode         text not null default 'bot' check (mode in ('bot', 'human')),
  updated_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Operator inbox: approvals, flagged chats, weather alerts.
-- ---------------------------------------------------------------------------
create table inbox_tasks (
  id              uuid primary key default gen_random_uuid(),
  operator_id     uuid references operators(id) on delete cascade,
  customer_id     uuid references customers(id) on delete cascade,
  booking_id      uuid references bookings(id) on delete set null,
  type            text not null check (type in ('approval', 'flagged', 'weather')),
  title           text not null,
  details         text,
  status          text not null default 'open' check (status in ('open', 'approved', 'declined', 'resolved')),
  operator_reply  text,
  created_at      timestamptz not null default now()
);
create index on inbox_tasks (operator_id, status);

-- Missed calls that Bookie followed up on WhatsApp (for the dashboard stat).
create table missed_calls (
  id           uuid primary key default gen_random_uuid(),
  operator_id  uuid references operators(id) on delete cascade,
  customer_id  uuid references customers(id) on delete cascade,
  phone        text not null,
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Security: the app only uses the service role key on the server, which bypasses RLS.
-- Enabling RLS with no policies blocks the public anon key from reading anything.
-- ---------------------------------------------------------------------------
alter table operators      enable row level security;
alter table activities     enable row level security;
alter table activity_rules enable row level security;
alter table customers      enable row level security;
alter table bookings       enable row level security;
alter table conversations  enable row level security;
alter table chat_state     enable row level security;
alter table inbox_tasks    enable row level security;
alter table missed_calls   enable row level security;

-- ---------------------------------------------------------------------------
-- Storage bucket for operator certificates (public so the admin can open them).
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public)
    values ('certificates', 'certificates', true)
    on conflict (id) do nothing;
  end if;
end $$;

-- Make sure the Supabase API sees the new tables straight away.
notify pgrst, 'reload schema';

-- v6 fun layer columns
alter table customers add column if not exists vibe text not null default 'new';
alter table customers add column if not exists vibe_score integer not null default 0;
alter table customers add column if not exists fun_mode boolean not null default true;
alter table customers add column if not exists msg_count integer not null default 0;
alter table customers add column if not exists haggle_count integer not null default 0;
alter table customers add column if not exists timepass_count integer not null default 0;
alter table customers add column if not exists playful_count integer not null default 0;
alter table customers add column if not exists rude_count integer not null default 0;
alter table customers add column if not exists respect_count integer not null default 0;
alter table customers add column if not exists perk_percent integer not null default 0;
alter table customers add column if not exists perk_note text;
alter table conversations add column if not exists media_url text;
alter table conversations add column if not exists media_type text;
alter table bookings add column if not exists perk_note text;

-- Make sure the server key can read and write everything (Supabase usually does this by default).
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

notify pgrst, 'reload schema';

-- v7: dashboard look per operator (see upgrade-v7.sql)
alter table operators add column if not exists theme jsonb;
notify pgrst, 'reload schema';

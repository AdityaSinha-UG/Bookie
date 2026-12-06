-- supabase/upgrade-v6.sql
-- Fun layer: mood memory, perks, memes in chat. Safe to run on an existing v5 database
-- (Supabase > SQL Editor > paste > Run). Nothing is deleted. schema.sql already includes this.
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
notify pgrst, 'reload schema';

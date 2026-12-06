-- Bookie v7: lets each operator customise the dashboard (colours, display name, logo).
-- Safe to run more than once. Nothing is deleted.
alter table operators add column if not exists theme jsonb;
notify pgrst, 'reload schema';

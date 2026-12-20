-- The existing own-row policy on preferences keeps display choices private.
alter table app.user_preferences add column list_order jsonb not null default '{}'::jsonb;

-- Purging a profile and recording the object keys to delete commit together.
create table app.storage_deletions (
 object_key text primary key, created_at timestamptz not null default now()
);
alter table app.storage_deletions enable row level security;
grant select,insert,delete on app.storage_deletions to wm_jobs;
create policy jobs_queue on app.storage_deletions to wm_jobs using(true) with check(true);

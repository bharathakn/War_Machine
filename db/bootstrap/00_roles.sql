-- Run ONCE per database, by the owner role, before any migration.
-- Passwords are generated, stored in the password manager, and never committed.
-- Roles made with SQL do not join neon_superuser, so row-level security applies to them.
create role wm_app  login password :'app_password'  nobypassrls connection limit 60;  -- every user request
create role wm_auth login password :'auth_password' nobypassrls connection limit 20;  -- sign-in library only
create role wm_jobs login password :'jobs_password' nobypassrls connection limit 10;  -- scheduled work only

alter role wm_app  set statement_timeout = '10s';
alter role wm_app  set idle_in_transaction_session_timeout = '15s';
alter role wm_auth set search_path = auth;
alter role wm_auth set statement_timeout = '5s';
alter role wm_jobs set statement_timeout = '50s';

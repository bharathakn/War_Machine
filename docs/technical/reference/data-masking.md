# Reference — Data Masking for Test Copies

Used only on a rehearsal branch ([20 Data safety](../20-data-safety.md#5-release-pipeline)).

```sql
begin;
select set_config('app.this_is_a_test_copy', 'yes', true);
-- the script below
commit;
```

- It refuses to run without that setting.
- Amounts and dates stay. They are what an update rehearsal compares.
- Masking breaks the audit hash chain on that copy by design.
- A migration that adds a personal text column must add it here in the same change.

Tested: fingerprints unchanged, and none of 16 known personal strings remained.

```sql
-- file: mask.sql
-- For a TEST COPY only. The first statement refuses to run anywhere else.
do $$
begin
  if coalesce(current_setting('app.this_is_a_test_copy', true), '') <> 'yes' then
    raise exception 'REFUSING_TO_MASK';
  end if;
end $$;

do $$
declare r record;
begin
  for r in select tablename, schemaname from pg_tables where schemaname in ('app', 'auth') loop
    execute format('alter table %I.%I disable trigger user', r.schemaname, r.tablename);
  end loop;

  truncate auth.sessions, auth.verifications, auth.accounts, auth.rate_limits;
  truncate app.push_subscriptions, app.agreement_codes, app.ai_sessions, app.error_events, app.rate_counters;
  update auth.users set name = 'Person', email = id::text || '@example.invalid', image = null;

  update app.profiles set full_name = 'Person', username = 'u_' || substr(md5(user_id::text), 1, 20),
    email = case when email is not null then user_id::text || '@example.invalid' end,
    phone_e164 = case when phone_e164 is not null then '+910000000000' end, city = null, bio = null;
  update app.payment_methods set upi_id = case when upi_id is not null then 'masked@upi' end, label = 'Method';
  update app.parties set phone_e164 = null, email = null;
  update app.invitations set invited_email = case when invited_email is not null then md5(id::text) || '@example.invalid' end;
  update app.real_accounts set last4 = null;
  update app.loans set pay_to = null;
  update app.agreements set body = 'masked', body_sha256 = sha256('masked'::bytea),
    accepted_email = case when accepted_email is not null then 'masked@example.invalid' end;
  update app.purposes set name = 'Purpose ' || id::text;
  update app.commands set payload = '{}', preview = case when preview is not null then '{}'::jsonb end,
    result = null, original_message = null;
  update app.notifications set params = '{}';
  update app.audit_events set changed = '{}', reason = null;
  update app.import_rows set raw = '{}', parsed = null;
  update app.imports set mapping = null;
  update app.profit_splits set calculation = '{}';
  update app.corrections set replacement = case when replacement is not null then '{}'::jsonb end;
  update app.job_runs set details = null;
  update app.operator_access set operator = 'masked';
  update app.sections set quantity_unit = case when quantity_unit is not null then 'unit' end;
  update app.commands set source_key = md5(source_key) where source_key is not null;

  -- Every other free-text column that a person could have typed into.
  for r in
    select c.table_name, c.column_name
    from information_schema.columns c
    join pg_tables t on t.schemaname = c.table_schema and t.tablename = c.table_name
    where c.table_schema = 'app' and c.data_type = 'text'
      and c.column_name in ('name', 'display_name', 'label', 'holder_name', 'operator_name', 'institution', 'note', 'notes',
                            'public_note', 'private_note', 'reason', 'details', 'title', 'resolution', 'decision_note',
                            'reference', 'object_key', 'last_error')
      and c.table_name not in ('purposes', 'section_types', 'account_codes', 'entry_kinds', 'currencies', 'payment_methods')
      and (c.table_name, c.column_name) <> ('valuations', 'label')     -- a fixed list, not typed text
      and (c.table_name, c.column_name) <> ('verifications', 'label')
  loop
    execute format('update app.%I set %I = %L || substr(md5(ctid::text || %L), 1, 16) where %I is not null',
                   r.table_name, r.column_name, 'masked ', r.column_name, r.column_name);
  end loop;

  for r in select tablename, schemaname from pg_tables where schemaname in ('app', 'auth') loop
    execute format('alter table %I.%I enable trigger user', r.schemaname, r.tablename);
  end loop;
end $$;
```

# Database — Privacy Policies and Permissions

[Database overview](00-overview.md) · [Data dictionary](17-data-dictionary.md)

Deny everything, then open exactly what is needed.

| Who | Read | Add | Change | Delete |
|---|---|---|---|---|
| Admin, member | Their books | Their books | Listed columns only | Nothing in a book |
| Viewer | Their books | Nothing | Nothing | Nothing |
| Borrower, co-investor, other side | Nothing directly | Through functions | Through functions | Nothing |
| Person | Own personal records | Own | Own | Only push and AI sessions |
| Jobs | What reminders need | Issues, job records | Queue fields | Temporary rows |
| Sign-in library | `auth` only | `auth` | `auth` | `auth` |

**Every future table** must switch on RLS, add policies, grant explicitly and add an audit trigger if it can change. The loop below covers only tables that existed in the baseline.

---

## `db/migrations/18_security.sql`

```sql
-- file: 18_security.sql
-- Default: nobody can do anything. Then open exactly what is needed.
do $$
declare t record;
begin
  for t in select tablename from pg_catalog.pg_tables where schemaname = 'app' loop
    execute format('alter table app.%I enable row level security', t.tablename);
  end loop;
end $$;

grant usage on schema app to wm_app, wm_jobs, wm_auth;

-- ---------- Lookup lists ----------
do $$
declare t text;
begin
  foreach t in array array['currencies', 'section_types', 'account_codes', 'entry_kinds'] loop
    execute format('grant select on app.%I to wm_app, wm_jobs', t);
    execute format('create policy read_all on app.%I for select to wm_app, wm_jobs using (true)', t);
  end loop;
end $$;

-- ---------- Records of a book: members and viewers read ----------
do $$
declare t text;
begin
  foreach t in array array['book_members','parties','invitations','headings','sections','purposes','spending_categories',
      'commands','approvals','approval_votes','issues','entries','entry_lines','valuations','verifications','entry_acks',
      'attachments','corrections','loans','loan_terms','loan_funders','loan_events','loan_waivers','loan_reports','loan_acks',
      'agreements','deals','deal_sides','application_accounts','deal_accounts','deal_rounds','deal_round_sides',
      'deal_applications','deal_results','deal_proceeds','deal_transfers','deal_outcomes','deal_acks',
      'profit_splits','profit_split_shares','checks','imports','import_rows'] loop
    execute format('grant select on app.%I to wm_app', t);
    execute format('create policy book_read on app.%I for select to wm_app using (book_id = any ((select app.readable_book_ids())::uuid[]))', t);
  end loop;
end $$;

-- ---------- Records that admins and members may add (viewers may not) ----------
do $$
declare t text;
begin
  foreach t in array array['headings','sections','purposes','spending_categories','issues','entries','entry_lines',
      'valuations','attachments','loans','loan_terms','loan_funders','loan_events','loan_waivers','agreements',
      'deals','deal_sides','application_accounts','deal_accounts','deal_rounds','deal_round_sides','deal_applications',
      'deal_results','deal_proceeds','deal_transfers','deal_outcomes','profit_splits','profit_split_shares','checks',
      'imports','import_rows'] loop
    execute format('grant insert on app.%I to wm_app', t);
    execute format('create policy book_add on app.%I for insert to wm_app with check (book_id = any ((select app.writable_book_ids())::uuid[]))', t);
  end loop;
end $$;

grant insert (id, book_id, display_name, phone_e164, email) on app.parties to wm_app;
create policy book_add on app.parties for insert to wm_app
  with check (book_id = any ((select app.writable_book_ids())::uuid[]));

grant insert (id, book_id, actor_id, type, version, payload, source, source_key, original_message, preview, preview_hash)
  on app.commands to wm_app;
create policy book_add on app.commands for insert to wm_app
  with check (book_id = any ((select app.writable_book_ids())::uuid[])
              and actor_id = (select app.current_user_id()) and source <> 'linked');

grant insert (book_id, subject_kind, subject_id, label, note, file_id) on app.verifications to wm_app;
create policy book_add on app.verifications for insert to wm_app
  with check (book_id = any ((select app.writable_book_ids())::uuid[]) and by_user = (select app.current_user_id()));

grant insert (book_id, entry_id, member_id) on app.entry_acks to wm_app;
create policy book_add on app.entry_acks for insert to wm_app
  with check (book_id = any ((select app.writable_book_ids())::uuid[]) and member_id = app.my_member_id(book_id));

grant insert (id, book_id, entry_id, action, reason, replacement) on app.corrections to wm_app;
create policy book_add on app.corrections for insert to wm_app
  with check (book_id = any ((select app.writable_book_ids())::uuid[]) and proposed_by = (select app.current_user_id()));

grant insert (id, book_id, kind, party_id, invited_user_id, invited_email, token_hash) on app.invitations to wm_app;
create policy invite on app.invitations for insert to wm_app with check (
  created_by = (select app.current_user_id())
  and exists (select 1 from app.books b where b.id = book_id and (b.kind = 'partnership' or invitations.kind not in ('member', 'viewer')))
  and case when kind in ('member', 'viewer') then app.is_admin(book_id) else app.can_write(book_id) end);

-- ---------- The only columns that may ever be changed ----------
do $$
declare t text; cols text;
begin
  for t, cols in values
    ('parties',              'display_name, phone_e164, email, archived_at'),
    ('headings',             'name, sort_order, archived_at'),
    ('sections',             'heading_id, name, real_account_id, institution, holder_name, operator_member_id, operator_name, quantity_unit, target_minor, notes, sort_order, archived_at'),
    ('purposes',             'name, target_minor, archived_at'),
    ('spending_categories',  'name, archived_at'),
    ('commands',             'payload, preview, preview_hash, status, result'),
    ('issues',               'owner_member_id, status, resolution, resolution_approval_id'),
    ('corrections',          'status, decision_note, command_id'),
    ('loans',                'manager_member_id, status, closed_on, next_due_on, reminders_on, reminder_days, pay_to, private_note'),
    ('loan_reports',         'status, decision_note'),
        ('deals',                'name, status'),
    ('deal_sides',           'name, share_ppm, archived_at'),
    ('application_accounts', 'label, holder_name, operator_name, institution, archived_at'),
    ('deal_accounts',        'archived_at'),
    ('deal_rounds',          'status, finalised_on'),
    ('profit_splits',        'status, approval_id, entry_id'),
    ('imports',              'mapping, status'),
    ('import_rows',          'parsed, occurred_on, amount_minor, error, command_id')
  loop
    execute format('grant update (%s) on app.%I to wm_app', cols, t);
    execute format('create policy book_change on app.%I for update to wm_app using (book_id = any ((select app.writable_book_ids())::uuid[])) with check (book_id = any ((select app.writable_book_ids())::uuid[]))', t);
  end loop;
end $$;

grant select on app.books to wm_app;
create policy book_read on app.books for select to wm_app using (id = any ((select app.readable_book_ids())::uuid[]));
grant update (name, time_zone, start_date, approval_wait_days, default_split_method,
              deal_money_counts_as_contribution, stale_value_days, setup_done_at) on app.books to wm_app;
create policy admin_change on app.books for update to wm_app using (app.is_admin(id)) with check (app.is_admin(id));

-- ---------- A person's own records ----------
grant select on app.profiles to wm_app;
grant update (username, full_name, phone_e164, city, bio, avatar_file_id, email_visibility, phone_visibility,
              city_visibility, bio_visibility, name_searchable, trust_visible, updated_at) on app.profiles to wm_app;
create policy own_read   on app.profiles for select to wm_app using (user_id = (select app.current_user_id()));
create policy own_change on app.profiles for update to wm_app
  using (user_id = (select app.current_user_id()) and status = 'active')
  with check (user_id = (select app.current_user_id()));

do $$
declare t text; privs text;
begin
  for t, privs in values
    ('user_preferences',         'select, insert, update'),
    ('notification_preferences', 'select, insert, update'),
    ('payment_methods',          'select, insert, update'),
    ('consents',                 'select, insert'),
    ('push_subscriptions',       'select, insert, update, delete'),
    ('ai_sessions',              'select, insert, update, delete')
  loop
    execute format('grant %s on app.%I to wm_app', privs, t);
    execute format('create policy own on app.%I to wm_app using (user_id = (select app.current_user_id())) with check (user_id = (select app.current_user_id()))', t);
  end loop;
end $$;

grant select, insert on app.real_accounts to wm_app;
grant update (label, institution, holder_name, last4, untracked_other_money, archived_at) on app.real_accounts to wm_app;
create policy own on app.real_accounts to wm_app
  using (registered_by = (select app.current_user_id())) with check (registered_by = (select app.current_user_id()));

grant select, insert on app.files to wm_app;
grant update (archived_at) on app.files to wm_app;
create policy file_read on app.files for select to wm_app using (
  (book_id is null and owner_id = (select app.current_user_id())) or book_id = any ((select app.readable_book_ids())::uuid[]));
create policy file_add on app.files for insert to wm_app with check (
  owner_id = (select app.current_user_id())
  and (book_id is null or book_id = any ((select app.writable_book_ids())::uuid[])));
create policy file_change on app.files for update to wm_app
  using (owner_id = (select app.current_user_id())) with check (owner_id = (select app.current_user_id()));

grant select, update (read_at) on app.notifications to wm_app;
create policy own_read   on app.notifications for select to wm_app using (user_id = (select app.current_user_id()));
create policy own_change on app.notifications for update to wm_app
  using (user_id = (select app.current_user_id())) with check (user_id = (select app.current_user_id()));

grant select on app.service_usage to wm_app;
create policy own_read on app.service_usage for select to wm_app
  using (scope = (select app.current_user_id())::text or scope = 'all');

grant select on app.audit_events to wm_app;
create policy chain_read on app.audit_events for select to wm_app using (
  (scope = 'person' and chain_id = (select app.current_user_id()))
  or (scope = 'book' and chain_id = any ((select app.readable_book_ids())::uuid[])));

grant insert on app.error_events to wm_app;
create policy add_only on app.error_events for insert to wm_app with check (true);

grant select on app.timeline to wm_app;

-- ---------- Scheduled jobs: read what they need, write very little ----------
do $$
declare t text;
begin
  foreach t in array array['profiles','user_preferences','notification_preferences','books','book_members','parties',
      'invitations','sections','purposes','commands','approvals','approval_votes','issues','entries','entry_lines',
      'valuations','loans','loan_terms','loan_events','loan_waivers','loan_reports','notifications','outbox',
      'push_subscriptions','ai_sessions','service_usage','rate_counters','job_runs','error_events','agreement_codes'] loop
    execute format('grant select on app.%I to wm_jobs', t);
    execute format('create policy jobs_read on app.%I for select to wm_jobs using (true)', t);
  end loop;
end $$;

grant insert on app.issues to wm_jobs;
create policy jobs_add on app.issues for insert to wm_jobs with check (true);
grant update (status, resolution) on app.issues to wm_jobs;
create policy jobs_change on app.issues for update to wm_jobs
  using (dedupe_key is not null and kind not in ('disagreement', 'payment_disputed') and not blocks_split) with check (true);
grant update (next_due_on) on app.loans to wm_jobs;
create policy jobs_change on app.loans for update to wm_jobs using (true) with check (true);
grant update (last_reminded_at) on app.approval_votes to wm_jobs;
create policy jobs_change on app.approval_votes for update to wm_jobs using (true) with check (true);
grant update (status) on app.invitations to wm_jobs;
create policy jobs_change on app.invitations for update to wm_jobs
  using (status in ('pending', 'claimed') and expires_at <= now()) with check (status = 'expired');
grant update on app.outbox to wm_jobs;
create policy jobs_change on app.outbox for update to wm_jobs using (true) with check (true);
grant insert, update on app.job_runs to wm_jobs;
create policy jobs_add on app.job_runs for insert to wm_jobs with check (true);
create policy jobs_change on app.job_runs for update to wm_jobs using (true) with check (true);
grant insert on app.error_events to wm_jobs;
create policy jobs_add on app.error_events for insert to wm_jobs with check (true);
do $$
declare t text;
begin
  foreach t in array array['outbox','push_subscriptions','ai_sessions','rate_counters','job_runs','error_events','agreement_codes'] loop
    execute format('grant delete on app.%I to wm_jobs', t);
    execute format('create policy jobs_remove on app.%I for delete to wm_jobs using (true)', t);
  end loop;
end $$;

-- ---------- Functions: closed, then opened one by one ----------
revoke execute on all functions in schema app from public;

grant execute on function
  app.current_user_id(), app.book_role(uuid), app.can_write(uuid), app.is_admin(uuid), app.my_member_id(uuid),
  app.readable_book_ids(), app.writable_book_ids(), app.book_today(uuid), app.lock_book(uuid),
  app.complete_profile(text, text, text, text, text, text, text), app.create_partnership(uuid, text, text, text),
  app.set_member(uuid, text, text),
  app.preview_invitation(uuid, bytea), app.my_invitations(), app.accept_invitation(uuid, bytea),
  app.decide_invitation(uuid, text), app.unlink_party(uuid), app.connect_party_book(uuid, uuid),
  app.offer_linked_draft(uuid, uuid, text, jsonb, text),
  app.create_approval(uuid, text, boolean, text), app.cast_vote(uuid, text, text, text),
  app.override_vote(uuid, uuid, text, text), app.cancel_approval(uuid, text), app.set_split_choice(uuid, text),
  app.is_borrower(uuid), app.report_payment(uuid, uuid, date, bigint, bigint, bigint, uuid, text),
  app.withdraw_report(uuid), app.respond_to_loan(uuid, uuid, text, bigint, text),
  app.start_agreement_code(uuid, bytea), app.accept_agreement(uuid, bytea, bytea), app.decline_agreement(uuid), app.attach_agreement_pdf(uuid, uuid),
  app.respond_to_deal(uuid, uuid, text, text),
  app.notify(uuid, uuid, text, jsonb, text, text, text[], smallint),
  app.use_quota(text, text, bigint, bigint), app.hit_limit(text, integer, integer),
  app.public_profile(uuid), app.find_people(text, text), app.book_people(uuid),
  app.my_borrowed_loans(), app.my_shared_loans(), app.my_shared_deals(), app.file_for_reader(uuid),
  app.balances(uuid, date, bigint), app.section_values(uuid, date, bigint),
  app.book_totals(uuid, date, bigint), app.member_capital(uuid, date, bigint),
  app.request_deletion(), app.cancel_deletion()
to wm_app;

grant execute on function
  app.current_user_id(), app.book_today(uuid), app.notify(uuid, uuid, text, jsonb, text, text, text[], smallint),
  app.use_quota(text, text, bigint, bigint), app.balances(uuid, date, bigint), app.section_values(uuid, date, bigint),
  app.finish_deletion(uuid), app.tidy_sign_in(), app.integrity_problems()
to wm_jobs;

grant execute on function
  app.use_quota(text, text, bigint, bigint), app.hit_limit(text, integer, integer), app.sync_verified_email(uuid)
to wm_auth;
```

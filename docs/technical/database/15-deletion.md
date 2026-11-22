# Database — Account Deletion and Sign-in Housekeeping

[Database overview](00-overview.md) · [Data dictionary](17-data-dictionary.md)

The single exception to permanent records, as required by Product Plan §5.5.

- Only a personal book can be purged.
- Loans and deals shared with a linked person are kept.
- Only these owner-defined functions can do it. The website role can't, even if it fakes the setting.
- `tidy_sign_in` frees email addresses held by abandoned sign-ups.

---

## `db/migrations/17_deletion.sql`

```sql
-- file: 17_deletion.sql
create function app.request_deletion() returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.current_user_id(); due timestamptz := now() + interval '14 days';
begin
  if exists (
    select 1 from app.book_members m join app.books b on b.id = m.book_id
    where m.user_id = me and m.status = 'active' and m.role = 'admin' and b.kind = 'partnership' and b.archived_at is null
      and not exists (select 1 from app.book_members o
                      where o.book_id = m.book_id and o.id <> m.id and o.status = 'active' and o.role = 'admin')
      and exists (select 1 from app.book_members o where o.book_id = m.book_id and o.id <> m.id and o.status = 'active')
  ) then raise exception 'LAST_ADMIN'; end if;
  update app.profiles set status = 'deletion_pending', delete_after = due where user_id = me and status = 'active';
  if not found then raise exception 'NOT_ALLOWED'; end if;
  return due;
end $$;

create function app.cancel_deletion() returns void
language sql security definer set search_path = '' as $$
  update app.profiles set status = 'active', delete_after = null
  where user_id = app.current_user_id() and status = 'deletion_pending'
$$;

-- Removes a deleted person's personal records, but keeps loans and deals shared with someone else.
create function app.purge_personal_book(p_book uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare keep_loans uuid[]; keep_deals uuid[]; keep uuid[];
begin
  if not exists (select 1 from app.books where id = p_book and kind = 'personal') then raise exception 'NOT_PERSONAL'; end if;
  perform set_config('app.purge_book', p_book::text, true);

  select coalesce(array_agg(l.id), '{}') into keep_loans from app.loans l
    where l.book_id = p_book and (
      exists (select 1 from app.parties p where p.id = l.borrower_party_id and p.linked_user_id is not null)
      or exists (select 1 from app.loan_funders f join app.parties p on p.id = f.party_id
                 where f.loan_id = l.id and p.linked_user_id is not null));
  select coalesce(array_agg(d.id), '{}') into keep_deals from app.deals d
    where d.book_id = p_book and exists (
      select 1 from app.deal_sides s join app.parties p on p.id = s.party_id
      where s.deal_id = d.id and p.linked_user_id is not null);
  select coalesce(array_agg(distinct l.entry_id), '{}') into keep from app.entry_lines l
    where l.book_id = p_book and (l.loan_id = any (keep_loans) or l.deal_id = any (keep_deals));

  delete from app.corrections where book_id = p_book;
  delete from app.entry_acks where book_id = p_book;
  delete from app.verifications where book_id = p_book;
  delete from app.attachments where book_id = p_book;
  delete from app.checks where book_id = p_book;
  delete from app.import_rows where book_id = p_book;
  delete from app.imports where book_id = p_book;
  delete from app.issues where book_id = p_book;
  delete from app.profit_split_shares where book_id = p_book;
  delete from app.profit_splits where book_id = p_book;
  delete from app.valuations where book_id = p_book;

  delete from app.agreement_codes c using app.agreements a where a.id = c.agreement_id and a.book_id = p_book;
  delete from app.agreements   where book_id = p_book and loan_id <> all (keep_loans);
  delete from app.loan_acks    where book_id = p_book and loan_id <> all (keep_loans);
  delete from app.loan_events  where book_id = p_book and loan_id <> all (keep_loans);
  delete from app.loan_reports where book_id = p_book and loan_id <> all (keep_loans);
  delete from app.loan_waivers where book_id = p_book and loan_id <> all (keep_loans);

  delete from app.deal_outcomes  where book_id = p_book and deal_id <> all (keep_deals);
  delete from app.deal_proceeds  where book_id = p_book and deal_id <> all (keep_deals);
  delete from app.deal_transfers where book_id = p_book and deal_id <> all (keep_deals);
  delete from app.deal_acks      where book_id = p_book and deal_id <> all (keep_deals);
  delete from app.deal_results r using app.deal_applications a
    where a.id = r.application_id and a.book_id = p_book and a.deal_id <> all (keep_deals);

  delete from app.entry_lines where book_id = p_book and entry_id <> all (keep);
  delete from app.deal_applications where book_id = p_book and deal_id <> all (keep_deals);
  update app.entries set note = null, reference = null, replaces_entry_id = null where book_id = p_book;
  delete from app.entries where book_id = p_book and id <> all (keep);

  delete from app.deal_round_sides where book_id = p_book and deal_id <> all (keep_deals);
  delete from app.deal_rounds      where book_id = p_book and deal_id <> all (keep_deals);
  delete from app.deal_accounts    where book_id = p_book and deal_id <> all (keep_deals);
  update app.deals set mirror_of_side = null where book_id = p_book;
  update app.deals set mirror_of_side = null
    where mirror_of_side in (select id from app.deal_sides where book_id = p_book and deal_id <> all (keep_deals));
  delete from app.deal_sides where book_id = p_book and deal_id <> all (keep_deals);
  delete from app.deals      where book_id = p_book and id <> all (keep_deals);
  delete from app.loan_funders where book_id = p_book and loan_id <> all (keep_loans);
  delete from app.loan_terms   where book_id = p_book and loan_id <> all (keep_loans);
  delete from app.loans        where book_id = p_book and id <> all (keep_loans);

  delete from app.approval_votes v where v.book_id = p_book
    and not exists (select 1 from app.entries e where e.approval_id = v.approval_id);
  delete from app.approvals a where a.book_id = p_book
    and not exists (select 1 from app.entries e where e.approval_id = a.id);
  delete from app.commands c where c.book_id = p_book
    and not exists (select 1 from app.entries e where e.command_id = c.id)
    and not exists (select 1 from app.approvals a where a.command_id = c.id);
  perform set_config('app.user_id', '', true);
  update app.commands set payload = '{}', preview = '{}', result = null, original_message = null where book_id = p_book;

  delete from app.application_accounts a where a.book_id = p_book
    and not exists (select 1 from app.deal_accounts d where d.account_id = a.id);
  delete from app.invitations where book_id = p_book;
  delete from app.parties p where p.book_id = p_book
    and not exists (select 1 from app.loans x where x.borrower_party_id = p.id)
    and not exists (select 1 from app.loan_funders x where x.party_id = p.id)
    and not exists (select 1 from app.deal_sides x where x.party_id = p.id)
    and not exists (select 1 from app.application_accounts x where x.holder_party_id = p.id)
    and not exists (select 1 from app.entry_lines x where x.party_id = p.id);
  update app.parties set phone_e164 = null, email = null where book_id = p_book;
  delete from app.sections s where s.book_id = p_book
    and not exists (select 1 from app.entry_lines x where x.section_id = s.id)
    and not exists (select 1 from app.loans x where x.section_id = s.id)
    and not exists (select 1 from app.deals x where x.section_id = s.id);
  update app.sections set heading_id = null, name = 'Deleted', institution = null, holder_name = null,
    operator_name = null, real_account_id = null, notes = null where book_id = p_book;
  delete from app.headings where book_id = p_book;
  delete from app.purposes p where p.book_id = p_book
    and not exists (select 1 from app.entry_lines x where x.purpose_id = p.id);
  update app.purposes set name = 'Deleted ' || id::text where book_id = p_book;
  delete from app.spending_categories c where c.book_id = p_book
    and not exists (select 1 from app.entry_lines x where x.category_id = c.id);
  delete from app.ai_sessions where book_id = p_book;
  delete from app.notifications where book_id = p_book;
  delete from app.audit_events where scope = 'book' and chain_id = p_book;
  perform set_config('app.purge_book', '', true);
end $$;

-- Called by the daily job. Returns file keys to remove from storage.
create function app.finish_deletion(p_user uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare b uuid; keys text[];
begin
  perform 1 from app.profiles where user_id = p_user and status = 'deletion_pending' and delete_after <= now() for update;
  if not found then raise exception 'NOT_DUE'; end if;
  select id into b from app.books where kind = 'personal' and owner_user_id = p_user;
  if b is not null then perform app.purge_personal_book(b); end if;

  delete from app.payment_methods where user_id = p_user;
  update app.profiles set avatar_file_id = null where user_id = p_user;
  with gone as (
    delete from app.files f
    where ((f.book_id is null and f.owner_id = p_user) or f.book_id = b)
      and not exists (select 1 from app.loan_reports r where r.proof_file_id = f.id)
      and not exists (select 1 from app.agreements a where a.pdf_file_id = f.id)
      and not exists (select 1 from app.loans l where l.pay_to->>'qrFileId' = f.id::text)
      and not exists (select 1 from app.attachments a where a.file_id = f.id)
      and not exists (select 1 from app.checks c where c.file_id = f.id)
      and not exists (select 1 from app.imports i where i.file_id = f.id)
      and not exists (select 1 from app.verifications v where v.file_id = f.id)
    returning f.object_key
  ) select coalesce(array_agg(object_key), '{}') into keys from gone;

  update app.sections set real_account_id = null
    where real_account_id in (select id from app.real_accounts where registered_by = p_user);
  delete from app.real_accounts where registered_by = p_user;
  delete from app.user_preferences where user_id = p_user;
  delete from app.notification_preferences where user_id = p_user;
  delete from app.push_subscriptions where user_id = p_user;
  delete from app.ai_sessions where user_id = p_user;
  delete from app.notifications where user_id = p_user;
  delete from app.service_usage where scope = p_user::text;

  update app.invitations i set invited_user_id = p_user, invited_email = null
    from app.profiles p where p.user_id = p_user and i.invited_email = lower(p.email);

  -- The name stays on shared records. Everything else about the person goes.
  update app.profiles
    set status = 'deleted', username = 'deleted_' || substr(replace(user_id::text, '-', ''), 13, 20),
        email = null, phone_e164 = null, city = null, bio = null, name_searchable = false, trust_visible = false, delete_after = null
    where user_id = p_user;
  delete from auth.users where id = p_user;
  perform set_config('app.purge_book', p_user::text, true);
  delete from app.audit_events where scope = 'person' and chain_id = p_user;
  perform set_config('app.purge_book', '', true);
  return keys;
end $$;

-- Daily housekeeping of the sign-in schema. The job role cannot touch that schema itself.
create function app.tidy_sign_in() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from auth.sessions      where "expiresAt" < now();
  delete from auth.verifications where "expiresAt" < now();
  -- These keys contain IP addresses, so they are kept for a day at most.
  delete from auth.rate_limits where "lastRequest" < (extract(epoch from now() - interval '1 day') * 1000)::bigint;
  -- Abandoned sign-ups must not keep someone else's email address occupied.
  delete from auth.users u
    where not u."emailVerified" and u."createdAt" < now() - interval '24 hours'
      and not exists (select 1 from app.profiles p where p.user_id = u.id);
  get diagnostics n = row_count;
  return n;
end $$;
```

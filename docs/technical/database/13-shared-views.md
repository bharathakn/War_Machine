# Database — What Outsiders May See

[Database overview](00-overview.md) · [Data dictionary](17-data-dictionary.md)

Borrowers, co-investors and other users never read book tables. These functions return chosen fields.

| Function | Reader | Returns |
|---|---|---|
| `public_profile` | Anyone signed in | Fields allowed by that person's settings |
| `find_people` | Anyone signed in | Name, username, photo |
| `book_people` | Book readers | Members and names |
| `my_borrowed_loans` | Borrower | Their loans |
| `my_shared_loans` | Co-funder | Their share |
| `my_shared_deals` | Linked side | That deal |
| `file_for_reader` | Anyone | The storage key, only if allowed |

Adding a field here is a privacy decision. It needs a test showing what is still hidden.

---

## `db/migrations/15_shared_views.sql`

```sql
-- file: 15_shared_views.sql
-- What people OUTSIDE a book may see. These return chosen fields, never whole rows.

create function app.public_profile(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with p as (
    select *, user_id = app.current_user_id() as is_me,
           app.are_connected(app.current_user_id(), user_id) as connected
    from app.profiles where user_id = p_user and app.current_user_id() is not null
  )
  select jsonb_strip_nulls(jsonb_build_object(
    'userId', user_id, 'username', username, 'fullName', full_name, 'avatarFileId', avatar_file_id,
    'email', case when is_me or email_visibility = 'everyone' or (email_visibility = 'connections' and connected) then email end,
    'phone', case when is_me or phone_visibility = 'everyone' or (phone_visibility = 'connections' and connected) then phone_e164 end,
    'city',  case when is_me or city_visibility  = 'everyone' or (city_visibility  = 'connections' and connected) then city end,
    'bio',   case when is_me or bio_visibility   = 'everyone' or (bio_visibility   = 'connections' and connected) then bio end,
    'trust', case when trust_visible then jsonb_build_object(
      'emailVerified', email is not null,
      'memberSince', to_char(created_at, 'YYYY-MM'),
      'dueLoans', (
        select count(*) from app.loans l join app.parties bp on bp.id = l.borrower_party_id
        where bp.linked_user_id = p.user_id and l.status in ('closed', 'defaulted')
          and (select t.due_on from app.loan_terms t where t.loan_id = l.id order by t.version desc limit 1) is not null),
      'onTimeLoans', (
        select count(*) from app.loans l join app.parties bp on bp.id = l.borrower_party_id
        where bp.linked_user_id = p.user_id and l.status = 'closed'
          and not exists (select 1 from app.loan_events e where e.loan_id = l.id and e.kind in ('write_off', 'default')
                            and not exists (select 1 from app.loan_events r where r.reverses_id = e.id))
          and (select max(e.occurred_on) from app.loan_events e
               where e.loan_id = l.id and e.kind = 'payment' and e.principal_minor > 0
                 and not exists (select 1 from app.loan_events r where r.reverses_id = e.id))
              <= (select t.due_on from app.loan_terms t where t.loan_id = l.id order by t.version desc limit 1))
    ) end))
  from p
$$;

create function app.find_people(p_query text, p_by text)
returns table (user_id uuid, username text, full_name text, avatar_file_id uuid)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.username, p.full_name, p.avatar_file_id
  from app.profiles p
  where p.status = 'active' and app.current_user_id() is not null and p.user_id <> app.current_user_id()
    and case p_by
      when 'username' then p.username = lower(ltrim(p_query, '@'))
      when 'email'    then lower(p.email) = lower(p_query) and p.email_visibility <> 'only_me'
      when 'phone'    then p.phone_e164 = p_query and p.phone_visibility <> 'only_me'
      when 'name'     then p.name_searchable and length(btrim(p_query)) >= 3
                           and starts_with(lower(p.full_name), lower(btrim(p_query)))
      else false end
  order by p.full_name, p.user_id
  limit 10
$$;

create function app.book_people(p_book uuid)
returns table (member_id uuid, user_id uuid, role text, status text, username text, full_name text, avatar_file_id uuid, joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.id, m.user_id, m.role, m.status, p.username, p.full_name, p.avatar_file_id, m.joined_at
  from app.book_members m join app.profiles p on p.user_id = m.user_id
  where m.book_id = p_book and app.book_role(p_book) is not null
$$;

create function app.my_borrowed_loans() returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', l.id, 'status', l.status, 'currency', b.currency, 'principal', l.principal_minor::text,
    'disbursedOn', l.disbursed_on, 'closedOn', l.closed_on, 'remindersOn', l.reminders_on, 'payTo', l.pay_to,
    'lender', jsonb_build_object(
      'partnership', case when b.kind = 'partnership' then b.name end,
      'userId', mp.user_id, 'name', mp.full_name, 'username', mp.username),
    'terms', (select jsonb_agg(jsonb_build_object(
        'version', t.version, 'effectiveOn', t.effective_on, 'basePrincipal', t.base_principal_minor::text,
        'basis', t.interest_basis, 'ratePpm', t.rate_ppm, 'fixedInterest', t.fixed_interest_minor::text,
        'style', t.style, 'emiMethod', t.emi_method, 'termMonths', t.term_months, 'dueOn', t.due_on) order by t.version)
      from app.loan_terms t where t.loan_id = l.id),
    'events', coalesce((select jsonb_agg(jsonb_build_object(
        'id', e.id, 'kind', e.kind, 'on', e.occurred_on, 'principal', e.principal_minor::text,
        'interest', e.interest_minor::text, 'reverses', e.reverses_id, 'note', e.public_note) order by e.occurred_on, e.recorded_at)
      from app.loan_events e where e.loan_id = l.id and e.kind <> 'funder_paid'), '[]'),
    'waivers', coalesce((select jsonb_agg(jsonb_build_object('dueOn', w.due_on, 'component', w.component))
      from app.loan_waivers w where w.loan_id = l.id), '[]'),
    'reports', coalesce((select jsonb_agg(jsonb_build_object(
        'id', r.id, 'on', r.paid_on, 'amount', r.amount_minor::text, 'status', r.status, 'note', r.decision_note))
      from app.loan_reports r where r.loan_id = l.id and r.reported_by = app.current_user_id()), '[]'),
    'agreements', coalesce((select jsonb_agg(jsonb_build_object(
        'id', a.id, 'status', a.status, 'body', a.body, 'sha256', encode(a.body_sha256, 'hex'),
        'acceptedAt', a.accepted_at, 'pdfFileId', a.pdf_file_id) order by a.created_at)
      from app.agreements a where a.loan_id = l.id), '[]'))
  from app.loans l
  join app.books b on b.id = l.book_id
  join app.parties bp on bp.id = l.borrower_party_id
  join app.book_members m on m.id = l.manager_member_id
  join app.profiles mp on mp.user_id = m.user_id
  where bp.linked_user_id = app.current_user_id()
$$;

create function app.my_shared_loans() returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', l.id, 'funderId', f.id, 'status', l.status, 'currency', b.currency,
    'borrower', (select display_name from app.parties where id = l.borrower_party_id),
    'principal', l.principal_minor::text, 'disbursedOn', l.disbursed_on,
    'myPrincipal', f.principal_minor::text, 'myInterestSharePpm', f.interest_share_ppm, 'route', f.route,
    'stillLent', (select coalesce(-sum(x.amount_minor), 0)::text from app.entry_lines x
                  where x.funder_id = f.id and x.account = 'funder_at_risk'),
    'dueToMe',   (select coalesce(-sum(x.amount_minor), 0)::text from app.entry_lines x
                  where x.funder_id = f.id and x.account = 'funder_payable'))
  from app.loan_funders f
  join app.parties p on p.id = f.party_id
  join app.loans l on l.id = f.loan_id
  join app.books b on b.id = l.book_id
  where p.linked_user_id = app.current_user_id()
$$;

create function app.my_shared_deals() returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', d.id, 'name', d.name, 'hostUserId', d.created_by, 'status', d.status, 'currency', b.currency,
    'sides', (select jsonb_agg(jsonb_build_object(
        'id', s.id, 'name', s.name, 'sharePpm', s.share_ppm,
        'mine', coalesce(sp.linked_user_id = app.current_user_id(), false)) order by s.position)
      from app.deal_sides s left join app.parties sp on sp.id = s.party_id where s.deal_id = d.id),
    'rounds', coalesce((select jsonb_agg(jsonb_build_object(
        'id', r.id, 'name', r.name, 'status', r.status,
        'applications', coalesce((select jsonb_agg(jsonb_build_object(
            'id', a.id, 'account', aa.label, 'amount', a.amount_minor::text, 'reverses', a.reverses_id,
            'results', coalesce((select jsonb_agg(jsonb_build_object('outcome', dr.outcome, 'on', dr.result_on,
                                 'shares', dr.shares, 'cost', dr.cost_minor::text, 'reverses', dr.reverses_id))
                                 from app.deal_results dr where dr.application_id = a.id), '[]')))
          from app.deal_applications a
          join app.deal_accounts da on da.id = a.deal_account_id
          join app.application_accounts aa on aa.id = da.account_id
          where a.round_id = r.id), '[]'),
        'proceeds', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'on', x.occurred_on,
            'amount', x.proceeds_minor::text, 'charges', x.charges_minor::text, 'cost', x.cost_minor::text,
            'collectedBy', x.collected_by_side_id, 'reverses', x.reverses_id))
          from app.deal_proceeds x where x.round_id = r.id), '[]'),
        'outcome', coalesce((select jsonb_agg(jsonb_build_object('sideId', o.side_id, 'share', o.share_minor::text,
            'balance', o.balance_minor::text))
          from app.deal_outcomes o where o.round_id = r.id
            and o.revision = (select max(revision) from app.deal_outcomes where round_id = r.id)), '[]')
      ) order by r.opened_on) from app.deal_rounds r where r.deal_id = d.id), '[]'),
    'transfers', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'from', t.from_side_id, 'to', t.to_side_id,
        'kind', t.kind, 'amount', t.amount_minor::text, 'on', t.moved_on, 'reverses', t.reverses_id))
      from app.deal_transfers t where t.deal_id = d.id), '[]'))
  from app.deals d join app.books b on b.id = d.book_id
  where exists (select 1 from app.deal_sides s join app.parties p on p.id = s.party_id
                where s.deal_id = d.id and p.linked_user_id = app.current_user_id())
$$;

-- The only way to open a file. Returns nothing when the caller may not have it.
create function app.file_for_reader(p_file uuid)
returns table (object_key text, mime text, purpose text, sha256 bytea)
language sql stable security definer set search_path = '' as $$
  select f.object_key, f.mime, f.purpose, f.sha256
  from app.files f
  where f.id = p_file and app.current_user_id() is not null and (
       f.owner_id = app.current_user_id() and f.book_id is null
    or app.book_role(f.book_id) is not null
    or (f.purpose = 'avatar' and exists (
          select 1 from app.profiles p where p.user_id = f.owner_id and p.avatar_file_id = f.id))
    or (f.purpose = 'payment_proof' and exists (
          select 1 from app.loan_reports r where r.proof_file_id = f.id and app.book_role(r.book_id) is not null))
    or (f.purpose = 'payment_qr' and exists (
          select 1 from app.loans l where l.pay_to->>'qrFileId' = f.id::text
            and exists (select 1 from app.book_members m where m.book_id = l.book_id and m.user_id = f.owner_id)
            and (app.book_role(l.book_id) is not null or app.is_borrower(l.id))))
    or (f.purpose = 'agreement' and exists (
          select 1 from app.agreements a where a.pdf_file_id = f.id
            and (app.is_borrower(a.loan_id) or app.book_role(a.book_id) is not null)))
  )
$$;
```

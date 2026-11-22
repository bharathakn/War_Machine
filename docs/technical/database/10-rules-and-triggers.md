# Database — Rules the Database Enforces

[Database overview](00-overview.md) · [Data dictionary](17-data-dictionary.md)

These hold even if the website code is wrong.

| Rule | Where |
|---|---|
| History cannot change | `forbid_change` |
| Actor, time, sequence and date rules | `stamp_entry`, `stamp_valuation`, `stamp_actor` |
| Labels each account needs | `check_line` |
| Balance, confirmation, approval, exact effects, purposes, exact reversal | `assert_entry`, at COMMIT |
| Draft → confirmed → posted | `command_rules` |
| Last admin and member stake | `member_rules` |
| Who resolves and decides | `issue_rules`, `correction_rules` |
| Loan completeness and lending partner | `loan_*` functions |
| Ratios and outcomes add up | `round_at_commit`, `outcome_at_commit` |
| Split lock conditions | `split_rules` |
| History imports cannot post | `import_row_rules` |

The errors are stable codes, listed in [13 API](../13-api.md#4-error-catalogue).

---

## `db/migrations/11_helpers.sql`

```sql
-- file: 11_helpers.sql
-- Small questions that rules and policies ask. SECURITY DEFINER avoids policy recursion.
create function app.book_role(p_book uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.role from app.book_members m
  where m.book_id = p_book and m.user_id = app.current_user_id() and m.status = 'active'
$$;

create function app.can_write(p_book uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(app.book_role(p_book) in ('admin', 'member'), false)
     and exists (select 1 from app.profiles p              -- read-only while deletion is pending
                 where p.user_id = app.current_user_id() and p.status = 'active')
$$;

create function app.is_admin(p_book uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(app.book_role(p_book) = 'admin', false) and app.can_write(p_book)
$$;

create function app.my_member_id(p_book uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.id from app.book_members m
  where m.book_id = p_book and m.user_id = app.current_user_id() and m.status = 'active'
$$;

create function app.readable_book_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.book_id), '{}') from app.book_members m
  where m.user_id = app.current_user_id() and m.status = 'active'
$$;

create function app.writable_book_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.book_id), '{}') from app.book_members m
  where m.user_id = app.current_user_id() and m.status = 'active' and m.role in ('admin', 'member')
    and exists (select 1 from app.profiles p where p.user_id = m.user_id and p.status = 'active')
$$;

-- Every write transaction starts here. One book = one writer at a time, so no races and no deadlocks.
create function app.lock_book(p_book uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare s bigint;
begin
  if app.book_role(p_book) is null then raise exception 'NOT_FOUND'; end if;
  select ledger_seq into s from app.books where id = p_book for no key update;
  return s;
end $$;

create function app.book_today(p_book uuid) returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone b.time_zone)::date from app.books b where b.id = p_book
$$;

create function app.locked_through(p_book uuid) returns date
language sql stable security definer set search_path = '' as $$
  select max(to_on) from app.profit_splits where book_id = p_book and status = 'locked'
$$;

-- Is this user a member, linked person or invitee of the book?
create function app.is_related(p_user uuid, p_book uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.book_members where book_id = p_book and user_id = p_user and status = 'active')
      or exists (select 1 from app.parties where book_id = p_book and linked_user_id = p_user)
      or exists (select 1 from app.invitations i where i.book_id = p_book
                   and i.status in ('pending', 'claimed', 'accepted')
                   and (i.invited_user_id = p_user or i.claimed_by = p_user
                        or i.invited_email = (select lower(p.email) from app.profiles p where p.user_id = p_user)))
$$;

create function app.are_connected(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_a = p_b
      or exists (select 1 from app.book_members a join app.book_members b using (book_id)
                 where a.user_id = p_a and b.user_id = p_b and a.status = 'active' and b.status = 'active')
      or exists (select 1 from app.book_members m join app.parties p using (book_id)
                 where m.status = 'active'
                   and ((m.user_id = p_a and p.linked_user_id = p_b) or (m.user_id = p_b and p.linked_user_id = p_a)))
$$;

-- Why a member cannot be removed or made a viewer. NULL means they have no stake.
create function app.member_stake(p_member uuid) returns text
language sql stable security definer set search_path = '' as $$
  with m as (select * from app.book_members where id = p_member),
  lines as (
    select l.account, l.amount_minor, e.occurred_on
    from app.entry_lines l
    join app.entries e on e.id = l.entry_id
    join m on m.book_id = l.book_id and m.id = l.member_id
  )
  select case
    when (select coalesce(sum(amount_minor), 0) from lines where account like 'capital%') <> 0 then 'CAPITAL'
    when (select coalesce(sum(amount_minor), 0) from lines where account = 'member_payable') <> 0 then 'OWED_TO_MEMBER'
    when exists (select 1 from lines, m
                 where account like 'capital%'
                   and occurred_on > coalesce(app.locked_through(m.book_id), '-infinity'::date)) then 'UNSHARED_PROFIT'
    when exists (select 1 from app.loans where manager_member_id = p_member
                   and status in ('active', 'principal_only')) then 'MANAGES_LOANS'
  end
$$;
```

---

## `db/migrations/12_rules.sql`

```sql
-- file: 12_rules.sql
-- Error codes are the message text; the server turns them into friendly wording.

-- ---------- Permanent tables ----------
create function app.forbid_change() returns trigger
language plpgsql set search_path = '' as $$
declare o jsonb;
begin
  if tg_op = 'TRUNCATE' then raise exception 'PERMANENT_RECORD'; end if;
  o := to_jsonb(old);
  -- The only exception: the owner-run purge of a deleted person's PERSONAL book.
  if current_user = (select pg_catalog.pg_get_userbyid(c.relowner) from pg_catalog.pg_class c where c.oid = tg_relid)
     and coalesce(current_setting('app.purge_book', true), '') <> ''
     and current_setting('app.purge_book', true) in (o->>'book_id', o->>'chain_id') then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  raise exception 'PERMANENT_RECORD';
end $$;

do $$
declare t text;
begin
  foreach t in array array['entries','entry_lines','valuations','verifications','entry_acks','loan_terms','loan_funders',
      'loan_events','loan_waivers','loan_acks','deal_round_sides','deal_applications','deal_results','deal_proceeds',
      'deal_transfers','deal_outcomes','deal_acks','checks','consents','audit_events','operator_access'] loop
    execute format('create trigger a_permanent before update or delete on app.%I for each row execute function app.forbid_change()', t);
    execute format('create trigger a_no_truncate before truncate on app.%I for each statement execute function app.forbid_change()', t);
  end loop;
end $$;

-- ---------- "Created by" cannot be forged ----------
create function app.stamp_actor() returns trigger
language plpgsql set search_path = '' as $$
begin
  if app.current_user_id() is not null then
    new := jsonb_populate_record(new, jsonb_build_object(tg_argv[0], app.current_user_id()));
  end if;
  return new;
end $$;

do $$
declare t text; col text;
begin
  for t, col in values
    ('sections','created_by'), ('loans','created_by'), ('loan_terms','created_by'), ('loan_waivers','by_user'),
    ('agreements','created_by'), ('deals','created_by'), ('deal_rounds','created_by'), ('deal_applications','created_by'),
    ('deal_results','created_by'), ('deal_proceeds','created_by'), ('deal_transfers','created_by'),
    ('attachments','added_by'), ('checks','checked_by'), ('imports','created_by'), ('profit_splits','created_by')
  loop
    execute format('create trigger a_actor before insert on app.%I for each row execute function app.stamp_actor(%L)', t, col);
  end loop;
end $$;

-- ---------- Ledger: entries ----------
create function app.take_seq(p_book uuid) returns bigint
language sql security definer set search_path = '' as $$
  update app.books set ledger_seq = ledger_seq + 1 where id = p_book returning ledger_seq
$$;

create function app.stamp_entry() returns trigger
language plpgsql security definer set search_path = '' as $$
declare b app.books; a app.approvals; o app.entries; needs boolean; locked date;
begin
  select * into b from app.books where id = new.book_id for no key update;
  if not app.can_write(new.book_id) then raise exception 'NOT_ALLOWED'; end if;
  if b.archived_at is not null then raise exception 'BOOK_ARCHIVED'; end if;
  if b.start_date is null then raise exception 'START_DATE_REQUIRED'; end if;
  if new.occurred_on < b.start_date then raise exception 'BEFORE_START_DATE'; end if;
  if new.occurred_on > app.book_today(b.id) then raise exception 'FUTURE_DATE'; end if;

  if coalesce((select c.status from app.commands c where c.id = new.command_id and c.book_id = new.book_id), '')
     not in ('draft', 'needs_approval') then
    raise exception 'COMMAND_CLOSED';                   -- a confirmed command cannot post a second time
  end if;
  if new.reverses_entry_id is not null then
    select * into o from app.entries where id = new.reverses_entry_id and book_id = new.book_id;
    if o.occurred_on is distinct from new.occurred_on then raise exception 'REVERSAL_KEEPS_DATE'; end if;
  end if;
  if new.approval_id is not null then
    select * into a from app.approvals where id = new.approval_id and book_id = new.book_id;
    if a.status is distinct from 'approved' or a.command_id is distinct from new.command_id then
      raise exception 'APPROVAL_INVALID';
    end if;
  end if;
  select k.needs_approval into needs from app.entry_kinds k where k.code = new.kind;
  if needs and (a.id is null or (a.action <> new.kind and not (
       a.action = 'contribution_change' and new.replaces_entry_id is not null
       and exists (select 1 from app.entries x where x.id = new.replaces_entry_id and x.book_id = new.book_id and x.kind = new.kind)))) then
    raise exception 'APPROVAL_REQUIRED';
  end if;

  locked := app.locked_through(b.id);
  if locked is not null and new.occurred_on <= locked and not coalesce(a.touches_locked_period, false) then
    raise exception 'PERIOD_LOCKED';
  end if;

  new.recorded_by := app.current_user_id();
  new.member_id   := app.my_member_id(new.book_id);
  new.recorded_at := now();
  new.txid        := pg_current_xact_id();
  new.seq         := app.take_seq(new.book_id);
  return new;
end $$;
create trigger b_stamp before insert on app.entries for each row execute function app.stamp_entry();

create function app.check_line() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a app.account_codes; s app.sections; col text; j jsonb := to_jsonb(new);
begin
  if not app.can_write(new.book_id) then raise exception 'NOT_ALLOWED'; end if;
  perform 1 from app.entries e where e.id = new.entry_id and e.book_id = new.book_id and e.txid = pg_current_xact_id();
  if not found then raise exception 'ENTRY_ALREADY_SAVED'; end if;

  select * into a from app.account_codes where code = new.account;
  foreach col in array a.requires loop
    if j->>col is null then raise exception 'LINE_MISSING_%', upper(col); end if;
  end loop;

  if new.section_id is not null then
    select * into s from app.sections where id = new.section_id;
    if a.section_types is not null and not (s.type = any (a.section_types)) then raise exception 'WRONG_SECTION_TYPE'; end if;
    if new.account = 'cash' and new.native_minor is null
       and s.currency <> (select currency from app.books where id = new.book_id) then
      raise exception 'NATIVE_AMOUNT_REQUIRED';
    end if;
  end if;
  if new.account = 'loan_writeoff' and new.amount_minor > 0
     and exists (select 1 from app.entries e where e.id = new.entry_id and e.reverses_entry_id is null)
     and app.my_member_id(new.book_id) is distinct from (select manager_member_id from app.loans where id = new.loan_id) then
    raise exception 'ONLY_LENDING_PARTNER';
  end if;
  if exists (select 1 from app.entries e join app.entry_kinds k on k.code = e.kind
             where e.id = new.entry_id and k.accounts is not null and not (new.account = any (k.accounts))) then
    raise exception 'ACCOUNT_NOT_ALLOWED';              -- for example, a transfer can never create income
  end if;
  if new.funder_id is not null
     and not exists (select 1 from app.loan_funders where id = new.funder_id and loan_id = new.loan_id) then
    raise exception 'WRONG_FUNDER';
  end if;
  return new;
end $$;
create trigger b_check before insert on app.entry_lines for each row execute function app.check_line();

-- Runs at COMMIT, when all lines exist.
create function app.assert_entry(p_entry uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e app.entries; o app.entries; n integer; total numeric; protected boolean;
begin
  select * into e from app.entries where id = p_entry;
  if not found then return; end if;

  select count(*), coalesce(sum(amount_minor), 0) into n, total from app.entry_lines where entry_id = e.id;
  if n < 2 then raise exception 'ENTRY_NEEDS_TWO_SIDES'; end if;
  if total <> 0 then raise exception 'ENTRY_NOT_BALANCED'; end if;
  if e.amount_minor > (select coalesce(sum(abs(amount_minor)), 0) from app.entry_lines where entry_id = e.id) then
    raise exception 'HEADLINE_TOO_LARGE';               -- the card cannot claim more than really moved
  end if;

  if not exists (select 1 from app.commands c where c.id = e.command_id and c.status = 'posted') then
    raise exception 'NOT_CONFIRMED';
  end if;

  select exists (
    select 1 from app.entry_lines l
    where l.entry_id = e.id
      and (l.account in ('capital_withdrawal', 'capital_payout', 'capital_allocation', 'profit_allocated', 'prior_profit')
           or (l.account = 'capital_contribution' and l.amount_minor > 0)
           or (l.account = 'opening_difference' and e.kind <> 'opening_balance')
           or (l.account like 'capital%' and e.kind = 'opening_balance'))
  ) into protected;

  if e.reverses_entry_id is not null then
    select * into o from app.entries where id = e.reverses_entry_id;
    if o.kind in ('reversal', 'profit_split') then raise exception 'CANNOT_REVERSE'; end if;
    protected := protected or exists (
      select 1 from app.entry_lines l where l.entry_id = o.id
        and (l.account like 'capital%' or l.account in ('profit_allocated', 'prior_profit', 'opening_difference')));
    if exists (
      select 1 from (
        select to_jsonb(l) - 'entry_id' - 'line_no' - 'amount_minor' - 'value_delta' - 'quantity' - 'native_minor' as dims,
               l.amount_minor::numeric as amt, coalesce(l.value_delta, 0)::numeric as vd,
               coalesce(l.quantity, 0) as q, coalesce(l.native_minor, 0)::numeric as nat
        from app.entry_lines l where l.entry_id in (e.id, o.id)
      ) x group by dims having sum(amt) <> 0 or sum(vd) <> 0 or sum(q) <> 0 or sum(nat) <> 0
    ) then raise exception 'REVERSAL_NOT_EXACT'; end if;
  end if;
  if protected and e.approval_id is null then raise exception 'APPROVAL_REQUIRED'; end if;

  if e.replaces_entry_id is not null
     and not exists (select 1 from app.entries r where r.book_id = e.book_id and r.reverses_entry_id = e.replaces_entry_id) then
    raise exception 'REPLACES_LIVE_ENTRY';              -- fix = undo the old one, then write the new one
  end if;

  if e.kind = 'profit_split'
     and not exists (select 1 from app.profit_splits s where s.entry_id = e.id and s.status = 'locked') then
    raise exception 'SPLIT_NOT_LOCKED';
  end if;

  -- A new contribution, or a new amount owed to a member, must come from real money or a real cost.
  -- It can never be made out of profit, income or money owed to someone else.
  if e.approval_id is null and e.reverses_entry_id is null and exists (
    select 1
    from app.entry_lines c
    join app.entry_lines d on d.entry_id = c.entry_id and d.amount_minor > 0
    where c.entry_id = e.id and c.amount_minor < 0
      and (   (c.account = 'capital_contribution'
               and not (d.account in ('cash', 'asset_cost', 'on_hold', 'spending', 'loan_receivable', 'ipo_blocked', 'deal_sent')
                        or (d.account = 'member_payable' and d.member_id = c.member_id)))
           or (c.account = 'member_payable' and d.account not in ('cash', 'spending', 'opening_difference')))
  ) then raise exception 'APPROVAL_REQUIRED'; end if;

  -- Moving money can never turn someone else's held money into free cash.
  if e.kind in ('transfer', 'purpose_change') and exists (
    select 1 from app.entry_lines l join app.purposes p on p.id = l.purpose_id
    where l.entry_id = e.id and p.kind = 'held'
    group by l.purpose_id having sum(l.amount_minor) <> 0
  ) then raise exception 'HELD_MONEY'; end if;

  -- A purpose can never hold less than nothing.
  if exists (
    select 1 from (select distinct section_id, purpose_id from app.entry_lines
                   where entry_id = e.id and purpose_id is not null) t
    where (select sum(l.amount_minor) from app.entry_lines l
           where l.book_id = e.book_id and l.section_id = t.section_id and l.purpose_id = t.purpose_id) < 0
  ) then raise exception 'PURPOSE_INSUFFICIENT'; end if;
end $$;

create function app.entry_at_commit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'entries' then perform app.assert_entry(new.id);
  else perform app.assert_entry(new.entry_id); end if;
  return null;
end $$;
create constraint trigger z_complete after insert on app.entries
  deferrable initially deferred for each row execute function app.entry_at_commit();
create constraint trigger z_complete after insert on app.entry_lines
  deferrable initially deferred for each row execute function app.entry_at_commit();

create function app.stamp_valuation() returns trigger
language plpgsql security definer set search_path = '' as $$
declare b app.books; locked date; s text;
begin
  select * into b from app.books where id = new.book_id for no key update;
  if not app.can_write(new.book_id) then raise exception 'NOT_ALLOWED'; end if;
  if coalesce((select c.status from app.commands c where c.id = new.command_id and c.book_id = new.book_id), '')
     not in ('draft', 'needs_approval') then
    raise exception 'COMMAND_CLOSED';
  end if;
  select type into s from app.sections where id = new.section_id and book_id = new.book_id;
  if s not in ('investment', 'physical', 'other') then raise exception 'WRONG_SECTION_TYPE'; end if;
  if b.start_date is null then raise exception 'START_DATE_REQUIRED'; end if;
  if new.as_of < b.start_date then raise exception 'BEFORE_START_DATE'; end if;
  if new.as_of > app.book_today(b.id) then raise exception 'FUTURE_DATE'; end if;
  if new.supersedes_id is not null
     and not exists (select 1 from app.valuations where id = new.supersedes_id and section_id = new.section_id) then
    raise exception 'WRONG_VALUATION';
  end if;
  locked := app.locked_through(b.id);
  if least(new.as_of, (select p.as_of from app.valuations p where p.id = new.supersedes_id)) <= locked
     and not exists (
       select 1 from app.approvals a join app.commands c on c.id = a.command_id
       where a.id = new.approval_id and a.status = 'approved' and a.touches_locked_period and a.command_id = new.command_id
         and c.preview->'values' @> jsonb_build_array(jsonb_build_object(
               'section_id', new.section_id, 'as_of', new.as_of, 'value_minor', new.value_minor::text))) then
    raise exception 'PERIOD_LOCKED';
  end if;
  new.recorded_by := app.current_user_id();
  new.recorded_at := now();
  new.seq := app.take_seq(new.book_id);
  -- Correcting a value must not swallow money moved after that value was first recorded.
  new.position_seq := coalesce((select p.position_seq from app.valuations p
                                where p.id = new.supersedes_id and p.as_of = new.as_of), new.seq);
  return new;
end $$;
create trigger b_stamp before insert on app.valuations for each row execute function app.stamp_valuation();

create function app.valuation_at_commit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from app.commands where id = new.command_id and status = 'posted') then
    raise exception 'NOT_CONFIRMED';
  end if;
  return null;
end $$;
create constraint trigger z_confirmed after insert on app.valuations
  deferrable initially deferred for each row execute function app.valuation_at_commit();

-- ---------- Commands ----------
create function app.command_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.current_user_id();
begin
  -- The fingerprint of a preview is always computed here, never trusted from the caller.
  new.preview_hash := case when new.preview is not null then encode(sha256(convert_to(new.preview::text, 'UTF8')), 'hex') end;
  if tg_op = 'INSERT' then
    if new.status <> 'draft' or new.confirmed_by is not null then raise exception 'MUST_START_AS_DRAFT'; end if;
    return new;
  end if;
  if current_setting('app.purge_book', true) = old.book_id::text and me is null then return new; end if;

  if (new.id, new.book_id, new.actor_id, new.type, new.source, new.version)
     is distinct from (old.id, old.book_id, old.actor_id, old.type, old.source, old.version) then
    raise exception 'COMMAND_FROZEN';
  end if;
  if new.payload is distinct from old.payload or new.preview is distinct from old.preview
     or new.preview_hash is distinct from old.preview_hash then
    if old.status <> 'draft' or new.status <> 'draft' or me is distinct from old.actor_id then
      raise exception 'COMMAND_FROZEN';
    end if;
  end if;
  if new.status = old.status then
    if old.status in ('posted', 'rejected', 'cancelled') and to_jsonb(new) <> to_jsonb(old) then raise exception 'COMMAND_FROZEN'; end if;
    new.confirmed_by := old.confirmed_by; new.confirmed_at := old.confirmed_at;
    return new;
  end if;

  if old.status = 'draft' and new.status in ('posted', 'needs_approval') then
    if me is distinct from old.actor_id then raise exception 'ONLY_AUTHOR_CONFIRMS'; end if;
    if old.preview_hash is null then raise exception 'PREVIEW_REQUIRED'; end if;
    new.confirmed_by := me; new.confirmed_at := now();
  elsif old.status = 'needs_approval' and new.status = 'posted' then
    if not exists (select 1 from app.approvals where command_id = old.id and status = 'approved') then
      raise exception 'APPROVAL_REQUIRED';
    end if;
    new.confirmed_by := old.confirmed_by; new.confirmed_at := old.confirmed_at;
  elsif old.status = 'draft' and new.status = 'cancelled' then
    if me is distinct from old.actor_id then raise exception 'ONLY_AUTHOR_CONFIRMS'; end if;
  elsif old.status = 'needs_approval' and new.status in ('rejected', 'cancelled') then
    if exists (select 1 from app.approvals where command_id = old.id and status in ('pending', 'approved')) then
      raise exception 'APPROVAL_STILL_OPEN';
    end if;
  else
    raise exception 'BAD_STATUS_CHANGE';
  end if;
  if new.status <> 'needs_approval' then new.finished_at := now(); end if;
  return new;
end $$;
create trigger b_rules before insert or update on app.commands for each row execute function app.command_rules();

-- An approved command posts exactly its approved effects: not more, not less, not something else.
create function app.command_at_commit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not (old.status = 'needs_approval' and new.status = 'posted') then return null; end if;
  if exists (
    select 1 from (
      select en.kind, en.occurred_on, l.account, l.section_id, l.purpose_id, l.member_id,
             l.loan_id, l.funder_id, l.deal_id, l.side_id,
             l.amount_minor::numeric as amt, coalesce(l.value_delta, 0)::numeric as vd
        from app.entries en join app.entry_lines l on l.entry_id = en.id
       where en.book_id = new.book_id and en.command_id = new.id
      union all
      select x.kind, x.occurred_on, x.account, x.section_id, x.purpose_id, x.member_id,
             x.loan_id, x.funder_id, x.deal_id, x.side_id,
             -x.amount_minor::numeric, -coalesce(x.value_delta, 0)::numeric
        from jsonb_to_recordset(coalesce(nullif(new.preview->'effects', 'null'::jsonb), '[]'::jsonb)) as x(
               kind text, occurred_on date, account text, section_id uuid, purpose_id uuid, member_id uuid,
               loan_id uuid, funder_id uuid, deal_id uuid, side_id uuid, amount_minor bigint, value_delta bigint)
    ) z
    group by kind, occurred_on, account, section_id, purpose_id, member_id, loan_id, funder_id, deal_id, side_id
    having sum(amt) <> 0 or sum(vd) <> 0
  ) or exists (
    select 1 from (
      select v.section_id, v.as_of, v.value_minor, 1 as n
        from app.valuations v where v.book_id = new.book_id and v.command_id = new.id
      union all
      select x.section_id, x.as_of, x.value_minor, -1
        from jsonb_to_recordset(coalesce(nullif(new.preview->'values', 'null'::jsonb), '[]'::jsonb))
             as x(section_id uuid, as_of date, value_minor bigint)
    ) z
    group by section_id, as_of, value_minor having sum(n) <> 0
  ) then raise exception 'NOT_WHAT_WAS_APPROVED'; end if;
  return null;
end $$;
create constraint trigger z_effects after update of status on app.commands
  deferrable initially deferred for each row execute function app.command_at_commit();

-- ---------- Books and membership ----------
create function app.book_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.start_date is distinct from old.start_date and exists (select 1 from app.entries where book_id = old.id) then
    raise exception 'START_DATE_FIXED';
  end if;
  if new.time_zone <> old.time_zone and not exists (select 1 from pg_catalog.pg_timezone_names where name = new.time_zone) then
    raise exception 'BAD_TIME_ZONE';
  end if;
  return new;
end $$;
create trigger b_rules before update of start_date, time_zone on app.books for each row execute function app.book_rules();

create function app.member_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare stake text; b app.books;
begin
  select * into b from app.books where id = new.book_id for no key update;
  if b.kind = 'personal' and (new.user_id <> b.owner_user_id or new.role <> 'admin' or new.status <> 'active') then
    raise exception 'PERSONAL_BOOK_IS_PRIVATE';
  end if;
  if tg_op = 'UPDATE' and old.status = 'active' then
    if old.role = 'admin' and (new.role <> 'admin' or new.status <> 'active')
       and not exists (select 1 from app.book_members
                       where book_id = old.book_id and id <> old.id and role = 'admin' and status = 'active') then
      raise exception 'LAST_ADMIN';
    end if;
    if old.role <> 'viewer' and (new.role = 'viewer' or new.status = 'removed') then
      stake := app.member_stake(old.id);
      if stake is not null then raise exception 'MEMBER_HAS_STAKE' using detail = stake; end if;
    end if;
  end if;
  return new;
end $$;
create trigger b_rules before insert or update on app.book_members for each row execute function app.member_rules();

create function app.archive_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.archived_at is not null and old.archived_at is null then
    if tg_table_name = 'sections' and exists (
      select 1 from app.entry_lines where section_id = old.id and account in ('cash', 'asset_cost', 'on_hold')
      group by account having sum(amount_minor) <> 0) then
      raise exception 'SECTION_NOT_EMPTY';
    elsif tg_table_name = 'sections' and exists (
      select 1 from app.loans where section_id = old.id and status in ('active', 'principal_only')) then
      raise exception 'SECTION_NOT_EMPTY';
    elsif tg_table_name = 'purposes' and
      (select coalesce(sum(amount_minor), 0) from app.entry_lines where purpose_id = old.id) <> 0 then
      raise exception 'PURPOSE_NOT_EMPTY';
    end if;
  end if;
  return new;
end $$;
create trigger b_archive before update on app.sections for each row execute function app.archive_rules();
create trigger b_archive before update on app.purposes for each row execute function app.archive_rules();

create function app.section_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.real_account_id is not null and (tg_op = 'INSERT' or new.real_account_id is distinct from old.real_account_id) then
    if not exists (select 1 from app.real_accounts
                   where id = new.real_account_id and registered_by = app.current_user_id() and currency = new.currency) then
      raise exception 'NOT_YOUR_ACCOUNT';
    end if;
  end if;
  return new;
end $$;
create trigger b_rules before insert or update of real_account_id on app.sections for each row execute function app.section_rules();

-- ---------- Issues and corrections ----------
create function app.issue_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.current_user_id();
begin
  if tg_op = 'INSERT' then
    new.raised_by := me;
    new.status := 'open';
    new.blocks_split := new.kind = 'disagreement' and new.subject_kind = 'entry' and exists (
      select 1 from app.entry_lines
      where book_id = new.book_id and entry_id = new.subject_id and account = 'capital_contribution');
    return new;
  end if;
  if old.status = 'resolved' then raise exception 'ISSUE_CLOSED'; end if;
  if new.status = 'resolved' then
    if old.blocks_split and me is distinct from old.raised_by and not exists (
         select 1 from app.approvals a where a.id = new.resolution_approval_id and a.status = 'approved'
           and a.action = 'resolve_dispute'
           and exists (select 1 from app.commands c where c.id = a.command_id and c.payload->>'issueId' = old.id::text)) then
      raise exception 'ONLY_RAISER_RESOLVES';
    end if;
    new.resolved_by := me;
    new.resolved_at := now();
  end if;
  return new;
end $$;
create trigger b_rules before insert or update on app.issues for each row execute function app.issue_rules();

create function app.correction_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.current_user_id();
begin
  if tg_op = 'INSERT' then
    if new.status <> 'proposed' or new.decided_by is not null then raise exception 'MUST_START_AS_PROPOSED'; end if;
    return new;
  end if;
  if new.status <> old.status then
    if old.status <> 'proposed' then raise exception 'ALREADY_DECIDED'; end if;
    if new.status = 'withdrawn' then
      if me <> old.proposed_by then raise exception 'NOT_ALLOWED'; end if;
    elsif not (app.is_admin(old.book_id) or (app.can_write(old.book_id) and exists (
         select 1 from app.entries where id = old.entry_id and recorded_by = me))) then
      raise exception 'ONLY_AUTHOR_OR_ADMIN';
    end if;
    new.decided_by := me;
    new.decided_at := now();
  end if;
  return new;
end $$;
create trigger b_rules before insert or update on app.corrections for each row execute function app.correction_rules();

-- ---------- Loans ----------
create function app.loan_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from app.sections where id = new.section_id and type = 'loans') then
      raise exception 'WRONG_SECTION_TYPE';
    end if;
    if new.status <> 'active' then raise exception 'BAD_STATUS_CHANGE'; end if;
  elsif new.manager_member_id <> old.manager_member_id then
    if not (app.is_admin(old.book_id) or app.my_member_id(old.book_id) = old.manager_member_id) then
      raise exception 'ONLY_LENDING_PARTNER';
    end if;
  end if;
  if not exists (select 1 from app.book_members
                 where id = new.manager_member_id and status = 'active' and role in ('admin', 'member'))
     and (tg_op = 'INSERT' or new.manager_member_id <> old.manager_member_id) then
    raise exception 'BAD_MANAGER';
  end if;
  return new;
end $$;
create trigger b_rules before insert or update on app.loans for each row execute function app.loan_rules();

create function app.loan_at_commit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare l app.loans;
begin
  select * into l from app.loans where id = new.id;
  if not found then return null; end if;
  if (select coalesce(sum(principal_minor), 0) from app.loan_funders where loan_id = l.id) <> l.principal_minor
     or (select coalesce(sum(interest_share_ppm), 0) from app.loan_funders where loan_id = l.id) <> 1000000
     or not exists (select 1 from app.loan_funders where loan_id = l.id and is_self)
     or not exists (select 1 from app.loan_terms where loan_id = l.id) then
    raise exception 'LOAN_INCOMPLETE';
  end if;
  if l.status = 'defaulted' and not exists (
       select 1 from app.loan_events where loan_id = l.id and kind = 'default') then
    raise exception 'DEFAULT_NOT_DECLARED';
  end if;
  return null;
end $$;
create constraint trigger z_complete after insert or update of status on app.loans
  deferrable initially deferred for each row execute function app.loan_at_commit();

create function app.loan_child_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'loan_funders' then
    -- Funders are fixed on the day the loan is created.
    if exists (select 1 from app.loan_events where loan_id = new.loan_id) then raise exception 'LOAN_FUNDERS_FIXED'; end if;
  end if;
  return new;
end $$;
create trigger b_rules before insert on app.loan_funders for each row execute function app.loan_child_rules();

create function app.loan_event_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.current_user_id(); l app.loans; borrower uuid; b_kind text;
begin
  select * into l from app.loans where id = new.loan_id;
  if new.kind in ('default', 'write_off') and app.my_member_id(l.book_id) is distinct from l.manager_member_id then
    raise exception 'ONLY_LENDING_PARTNER';
  end if;
  select linked_user_id into borrower from app.parties where id = l.borrower_party_id;
  select kind into b_kind from app.books where id = l.book_id;
  if borrower = me and b_kind = 'partnership' and new.kind not in ('opening', 'disbursed', 'manager_changed') then
    raise exception 'CANNOT_CONFIRM_OWN_LOAN';
  end if;
  new.recorded_by := me;
  return new;
end $$;
create trigger b_rules before insert on app.loan_events for each row execute function app.loan_event_rules();

create function app.report_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status <> 'pending' then raise exception 'ALREADY_DECIDED'; end if;
  if new.status in ('confirmed', 'rejected') then
    if not app.can_write(old.book_id) then raise exception 'NOT_ALLOWED'; end if;
    new.decided_by := app.current_user_id();
    new.decided_at := now();
  elsif new.status = 'withdrawn' and app.current_user_id() is distinct from old.reported_by then
    raise exception 'NOT_ALLOWED';
  end if;
  return new;
end $$;
create trigger b_rules before update on app.loan_reports for each row execute function app.report_rules();

create function app.agreement_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'sent' or new.accepted_by is not null or new.body_sha256 <> sha256(convert_to(new.body, 'UTF8')) then
      raise exception 'AGREEMENT_INVALID';
    end if;
    return new;
  end if;
  if (new.body, new.body_sha256, new.loan_id, new.terms_version) is distinct from (old.body, old.body_sha256, old.loan_id, old.terms_version) then
    raise exception 'PERMANENT_RECORD';
  end if;
  if old.pdf_file_id is not null and new.pdf_file_id is distinct from old.pdf_file_id then raise exception 'PERMANENT_RECORD'; end if;
  if old.status in ('accepted', 'declined') and new.status not in (old.status, 'superseded') then raise exception 'PERMANENT_RECORD'; end if;
  return new;
end $$;
create trigger b_rules before insert or update on app.agreements for each row execute function app.agreement_rules();

-- ---------- Deals ----------
create function app.deal_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from app.sections where id = new.section_id and type = 'deal') then
    raise exception 'WRONG_SECTION_TYPE';
  end if;
  return new;
end $$;
create trigger b_rules before insert on app.deals for each row execute function app.deal_rules();

create function app.round_at_commit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare rid uuid;
begin
  rid := (to_jsonb(new)->>tg_argv[0])::uuid;
  if (select coalesce(sum(share_ppm), 0) from app.deal_round_sides where round_id = rid) <> 1000000 then
    raise exception 'RATIO_NOT_100_PERCENT';
  end if;
  return null;
end $$;
create constraint trigger z_complete after insert on app.deal_rounds
  deferrable initially deferred for each row execute function app.round_at_commit('id');
create constraint trigger z_complete after insert on app.deal_round_sides
  deferrable initially deferred for each row execute function app.round_at_commit('round_id');

create function app.outcome_at_commit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select coalesce(sum(balance_minor), 0) from app.deal_outcomes
      where round_id = new.round_id and revision = new.revision) <> 0 then
    raise exception 'OUTCOME_NOT_BALANCED';
  end if;
  return null;
end $$;
create constraint trigger z_complete after insert on app.deal_outcomes
  deferrable initially deferred for each row execute function app.outcome_at_commit();

-- ---------- Profit splits ----------
create function app.split_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'proposed' then raise exception 'MUST_START_AS_PROPOSED'; end if;
    if not exists (select 1 from app.commands c where c.id = new.command_id and c.actor_id = app.current_user_id()
                     and c.status in ('draft', 'needs_approval'))
       or exists (select 1 from app.approvals where command_id = new.command_id) then
      raise exception 'COMMAND_CLOSED';
    end if;
    if new.from_on < (select start_date from app.books where id = new.book_id) then raise exception 'BEFORE_START_DATE'; end if;
    if new.from_on <= app.locked_through(new.book_id) then raise exception 'PERIOD_OVERLAP'; end if;
    if new.to_on > app.book_today(new.book_id) then raise exception 'FUTURE_DATE'; end if;
    return new;
  end if;
  if old.status <> 'proposed' then raise exception 'PERMANENT_RECORD'; end if;
  if new.status = 'locked' then
    if not exists (select 1 from app.approvals a where a.id = new.approval_id and a.status = 'approved'
                   and a.action = 'profit_split' and a.command_id = new.command_id) then
      raise exception 'APPROVAL_REQUIRED';
    end if;
    if exists (select 1 from app.issues where book_id = new.book_id and status = 'open' and blocks_split) then
      raise exception 'CONTRIBUTION_DISPUTED';
    end if;
    if (select coalesce(sum(amount_minor), 0) from app.entry_lines
        where book_id = new.book_id and account = 'opening_difference') <> 0 then
      raise exception 'OPENING_UNRESOLVED';
    end if;
    if exists (select 1 from app.entries e where e.book_id = new.book_id and e.occurred_on <= new.to_on
                 and e.seq > new.as_of_seq and e.id is distinct from new.entry_id)
       or exists (select 1 from app.valuations v where v.book_id = new.book_id and v.as_of <= new.to_on and v.seq > new.as_of_seq) then
      raise exception 'SPLIT_STALE';                    -- something inside the period changed after the preview
    end if;
    if (select coalesce(sum(amount_minor), 0) from app.profit_split_shares where split_id = new.id) <> new.amount_minor then
      raise exception 'SPLIT_NOT_BALANCED';
    end if;
    if new.amount_minor <> 0 and not exists (
      select 1 from app.entries e where e.id = new.entry_id and e.kind = 'profit_split' and e.command_id = new.command_id
        and e.occurred_on = new.to_on
        and (select sum(amount_minor) from app.entry_lines where entry_id = e.id and account = 'profit_allocated') = new.amount_minor) then
      raise exception 'SPLIT_NOT_POSTED';
    end if;
    if exists (
      select 1 from (
        select member_id, amount_minor from app.profit_split_shares where split_id = new.id
        union all
        select member_id, amount_minor from app.entry_lines where entry_id = new.entry_id and account = 'capital_allocation'
      ) x group by member_id having sum(amount_minor) <> 0) then
      raise exception 'SPLIT_SHARES_DIFFER';        -- what was posted must equal what was approved
    end if;
    new.locked_at := now();
  end if;
  return new;
end $$;
create trigger b_rules before insert or update on app.profit_splits for each row execute function app.split_rules();

create function app.share_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s app.profit_splits;
begin
  select * into s from app.profit_splits where id = new.split_id;
  if s.status <> 'proposed' or s.created_by is distinct from app.current_user_id()
     or exists (select 1 from app.approvals where command_id = s.command_id) then
    raise exception 'PERMANENT_RECORD';
  end if;
  return new;
end $$;
create trigger b_rules before insert on app.profit_split_shares for each row execute function app.share_rules();

create function app.import_row_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.command_id is not null and not exists (
       select 1 from app.books b where b.id = new.book_id and new.occurred_on >= b.start_date) then
    raise exception 'HISTORY_CANNOT_POST';        -- would double count with the starting balances
  end if;
  return new;
end $$;
create trigger b_rules before insert or update on app.import_rows for each row execute function app.import_row_rules();
```

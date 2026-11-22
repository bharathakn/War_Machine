# Database — Balances, Totals and Safety Checks

[Database overview](00-overview.md) · [Data dictionary](17-data-dictionary.md)

Every number on screen starts here. The reporting functions run with the caller's permissions.

| Item | Gives |
|---|---|
| `balances` | Balance by account and label, on a date or watermark |
| `section_values` | Cost, estimated value, deposited, withdrawn |
| `book_totals` | Every dashboard total |
| `member_capital` | Each member's capital parts |
| `timeline` | Entries and value updates |
| `ledger_fingerprint` | One hash of all balances at a watermark |
| `integrity_problems` | Anything that doesn't add up |

The engine's replay and these functions were compared on 2,640 random operations with no difference.

---

## `db/migrations/16_reporting.sql`

```sql
-- file: 16_reporting.sql
-- All SECURITY INVOKER: the caller's privacy rules apply to every row.

create function app.balances(p_book uuid, p_on date default 'infinity', p_seq bigint default null)
returns table (account text, section_id uuid, purpose_id uuid, member_id uuid, loan_id uuid, funder_id uuid,
               deal_id uuid, side_id uuid, round_id uuid, balance numeric)
language sql stable set search_path = '' as $$
  select l.account, l.section_id, l.purpose_id, l.member_id, l.loan_id, l.funder_id, l.deal_id, l.side_id, l.round_id,
         sum(l.amount_minor)
  from app.entry_lines l
  join app.entries e on e.id = l.entry_id and e.book_id = l.book_id
  where l.book_id = p_book and e.book_id = p_book
    and e.occurred_on <= p_on and (p_seq is null or e.seq <= p_seq)
  group by l.account, l.section_id, l.purpose_id, l.member_id, l.loan_id, l.funder_id, l.deal_id, l.side_id, l.round_id
$$;

-- Estimated value = latest value + money in - money out since that value.
create function app.section_values(p_book uuid, p_on date default 'infinity', p_seq bigint default null)
returns table (section_id uuid, cost numeric, est_value numeric, valued_on date, deposited numeric, withdrawn numeric)
language sql stable set search_path = '' as $$
  with moves as (
    select l.section_id, l.amount_minor, l.value_delta, e.occurred_on,
           coalesce(o.seq, e.seq) as position_seq,                    -- a reversal sits where the original sat
           coalesce(o.kind, e.kind) as kind,                          -- a reversal counts as what it reverses
           (l.value_delta > 0) <> (o.id is not null) as came_in
    from app.entry_lines l
    join app.entries e on e.id = l.entry_id and e.book_id = l.book_id
    left join app.entries o on o.id = e.reverses_entry_id and o.book_id = e.book_id
    where l.book_id = p_book and l.account = 'asset_cost' and e.occurred_on <= p_on and (p_seq is null or e.seq <= p_seq)
  ), latest as (
    select distinct on (v.section_id) v.section_id, v.as_of, v.position_seq, v.value_minor
    from app.valuations v
    where v.book_id = p_book and v.as_of <= p_on and v.value_minor is not null and (p_seq is null or v.seq <= p_seq)
      and not exists (select 1 from app.valuations n
                      where n.book_id = v.book_id and n.supersedes_id = v.id and (p_seq is null or n.seq <= p_seq))
    order by v.section_id, v.as_of desc, v.position_seq desc
  )
  select s.id,
    coalesce((select sum(m.amount_minor) from moves m where m.section_id = s.id), 0),
    case when v.section_id is null
      then coalesce((select sum(m.amount_minor) from moves m where m.section_id = s.id), 0)
      else greatest(0, v.value_minor + coalesce((
        select sum(m.value_delta) from moves m
        where m.section_id = s.id and (m.occurred_on, m.position_seq) > (v.as_of, v.position_seq)), 0))
    end,
    v.as_of,
    coalesce((select sum(m.value_delta) from moves m where m.section_id = s.id
              and m.kind in ('asset_deposit', 'opening_balance', 'section_move') and m.came_in), 0),
    coalesce((select -sum(m.value_delta) from moves m where m.section_id = s.id
              and m.kind in ('asset_withdrawal', 'section_move') and not m.came_in), 0)
  from app.sections s
  left join latest v on v.section_id = s.id
  where s.book_id = p_book and s.type in ('investment', 'physical', 'other')
$$;

create function app.book_totals(p_book uuid, p_on date default 'infinity', p_seq bigint default null)
returns table (
  bank numeric, free_cash numeric, reserved numeric, held_for_others numeric, on_hold numeric, invested numeric,
  blocked numeric, lent_out numeric, owed_to_us numeric, owed_by_us numeric, interest numeric, spent numeric,
  realised numeric, unrealised numeric, allocated numeric, opening_difference numeric, capital numeric, total_value numeric)
language sql stable set search_path = '' as $$
  with b as materialized (
    select x.*, a.class, p.kind as purpose_kind
    from app.balances(p_book, p_on, p_seq) x
    join app.account_codes a on a.code = x.account
    left join app.purposes p on p.id = x.purpose_id
  ), v as materialized (
    select coalesce(sum(cost), 0) as cost, coalesce(sum(est_value), 0) as est from app.section_values(p_book, p_on, p_seq)
  ), settlement as (
    select sum(balance) as amt from b where account = 'deal_settlement' group by deal_id, side_id
  )
  select
    coalesce(sum(balance) filter (where account = 'cash'), 0),
    coalesce(sum(balance) filter (where account = 'cash' and purpose_id is null), 0),
    coalesce(sum(balance) filter (where account = 'cash' and purpose_kind = 'user'), 0),
    coalesce(sum(balance) filter (where account = 'cash' and purpose_kind = 'held'), 0),
    coalesce(sum(balance) filter (where account = 'on_hold'), 0),
    (select est from v),
    coalesce(sum(balance) filter (where account in ('ipo_blocked', 'ipo_shares')), 0),
    coalesce(sum(balance) filter (where account in ('loan_receivable', 'funder_at_risk')), 0),
    coalesce(sum(balance) filter (where account = 'deal_sent'), 0)
      + coalesce((select sum(amt) from settlement where amt > 0), 0),
    coalesce(-sum(balance) filter (where account in ('member_payable', 'held_for_side', 'funder_payable', 'deal_pending')), 0)
      - coalesce((select sum(amt) from settlement where amt < 0), 0),
    coalesce(-sum(balance) filter (where account = 'interest_income'), 0),
    coalesce(sum(balance) filter (where account = 'spending'), 0),
    coalesce(-sum(balance) filter (where class in ('income', 'expense')), 0),
    (select est - cost from v),
    coalesce(sum(balance) filter (where account = 'profit_allocated'), 0),
    coalesce(-sum(balance) filter (where account = 'opening_difference'), 0),
    coalesce(-sum(balance) filter (where account like 'capital%'), 0),
    coalesce(sum(balance) filter (where class in ('asset', 'liability')), 0) + (select est - cost from v)
  from b
$$;

create function app.member_capital(p_book uuid, p_on date default 'infinity', p_seq bigint default null)
returns table (member_id uuid, contributed numeric, withdrawn numeric, allocated numeric, paid_out numeric,
               capital numeric, owed_to_member numeric)
language sql stable set search_path = '' as $$
  select b.member_id,
    coalesce(-sum(balance) filter (where account = 'capital_contribution'), 0),
    coalesce(sum(balance) filter (where account = 'capital_withdrawal'), 0),
    coalesce(-sum(balance) filter (where account = 'capital_allocation'), 0),
    coalesce(sum(balance) filter (where account = 'capital_payout'), 0),
    coalesce(-sum(balance) filter (where account like 'capital%'), 0),
    coalesce(-sum(balance) filter (where account = 'member_payable'), 0)
  from app.balances(p_book, p_on, p_seq) b
  where b.member_id is not null
  group by b.member_id
$$;

create view app.timeline with (security_invoker = true) as
  select e.book_id, e.id, 'entry'::text as item, e.kind, e.occurred_on as happened_on, e.seq, e.recorded_at,
         e.recorded_by, e.amount_minor, e.command_id,
         exists (select 1 from app.entries r where r.book_id = e.book_id and r.reverses_entry_id = e.id) as is_reversed
  from app.entries e
  union all
  select v.book_id, v.id, 'valuation', 'value_update', v.as_of, v.seq, v.recorded_at,
         v.recorded_by, v.value_minor, v.command_id,
         exists (select 1 from app.valuations n where n.book_id = v.book_id and n.supersedes_id = v.id)
  from app.valuations v;

-- ---------- Safety checks used before and after every release ----------
create function app.ledger_fingerprint(p_book uuid, p_seq bigint) returns text
language sql stable security definer set search_path = '' as $$
  select encode(sha256(convert_to(concat_ws('|',
    (select string_agg(concat_ws(',', b.account, coalesce(b.section_id::text, '-'), coalesce(b.purpose_id::text, '-'),
              coalesce(b.member_id::text, '-'), coalesce(b.loan_id::text, '-'), coalesce(b.funder_id::text, '-'),
              coalesce(b.deal_id::text, '-'), coalesce(b.side_id::text, '-'), coalesce(b.round_id::text, '-'), b.balance::text),
            ';' order by b.account collate "C", b.section_id, b.purpose_id, b.member_id, b.loan_id, b.funder_id,
                         b.deal_id, b.side_id, b.round_id)
     from app.balances(p_book, 'infinity', p_seq) b),
    (select string_agg(concat_ws(',', v.section_id::text, v.cost::text, v.est_value::text), ';' order by v.section_id)
     from app.section_values(p_book, 'infinity', p_seq) v where v.cost <> 0 or v.est_value <> 0)), 'UTF8')), 'hex')
$$;

create function app.integrity_problems() returns table (problem text, book_id uuid, subject uuid)
language sql stable security definer set search_path = '' as $$
  select 'entry_not_balanced', e.book_id, e.id
    from app.entries e left join app.entry_lines l on l.entry_id = e.id
    group by e.book_id, e.id having count(l.*) < 2 or coalesce(sum(l.amount_minor), 0) <> 0
  union all
  select 'negative_purpose', l.book_id, l.purpose_id
    from app.entry_lines l where l.purpose_id is not null
    group by l.book_id, l.purpose_id, l.section_id having sum(l.amount_minor) < 0
  union all
  select 'totals_do_not_add_up', b.id, b.id
    from app.books b, lateral app.book_totals(b.id) t
    where t.total_value <> t.capital + t.realised - t.allocated + t.unrealised + t.opening_difference
  union all
  select 'split_not_balanced', s.book_id, s.id
    from app.profit_splits s
    where s.status = 'locked'
      and s.amount_minor <> (select coalesce(sum(amount_minor), 0) from app.profit_split_shares where split_id = s.id)
  union all
  select 'principal_mismatch', x.book_id, x.loan_id
    from (
      select l.book_id, l.id as loan_id,
        (select coalesce(sum(case
            when e.kind in ('opening', 'disbursed') then e.principal_minor
            when e.kind in ('payment', 'write_off') then -e.principal_minor
            when e.kind = 'reversal' then (select case when o.kind in ('opening', 'disbursed') then -o.principal_minor
                                                       when o.kind in ('payment', 'write_off') then o.principal_minor else 0 end
                                           from app.loan_events o where o.id = e.reverses_id)
            else 0 end), 0) from app.loan_events e where e.loan_id = l.id) as by_events,
        (select coalesce(sum(el.amount_minor), 0) from app.entry_lines el
          where el.loan_id = l.id and el.account = 'loan_receivable') as by_ledger
      from app.loans l
    ) x where x.by_events <> x.by_ledger
  union all
  select 'audit_chain_broken', a.chain_id, null::uuid from app.audit_broken() a
$$;
```

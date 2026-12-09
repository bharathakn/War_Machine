-- Defaults that write off principal reduce the receivable just as an explicit write-off does.
create or replace function app.integrity_problems() returns table (problem text, book_id uuid, subject uuid)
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
            when e.kind in ('payment', 'write_off', 'default') then -e.principal_minor
            when e.kind = 'reversal' then (select case when o.kind in ('opening', 'disbursed') then -o.principal_minor
                                                       when o.kind in ('payment', 'write_off', 'default') then o.principal_minor else 0 end
                                           from app.loan_events o where o.id = e.reverses_id)
            else 0 end), 0) from app.loan_events e where e.loan_id = l.id) as by_events,
        (select coalesce(sum(el.amount_minor), 0) from app.entry_lines el
          where el.loan_id = l.id and el.account = 'loan_receivable') as by_ledger
      from app.loans l
    ) x where x.by_events <> x.by_ledger
  union all
  select 'audit_chain_broken', a.chain_id, null::uuid from app.audit_broken() a
$$;

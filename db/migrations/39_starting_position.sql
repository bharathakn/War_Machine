-- Outstanding items that predate the first tracked transaction.
insert into app.section_types values ('debt','Borrowing'),('claim','Receivable'),('ipo_carry','Existing IPO');
insert into app.account_codes values
 ('external_debt','liability','{section_id}','{debt}','Borrowed principal'),
 ('opening_claim','asset','{section_id}','{claim}','Other receivable'),
 ('opening_ipo','asset','{section_id}','{ipo_carry}','IPO at start');
insert into app.entry_kinds values
 ('carry_open','Starting obligation or claim',false,'{external_debt,opening_claim,opening_ipo,opening_difference}'),
 ('debt_draw','Money borrowed',false,'{cash,external_debt}'),
 ('debt_repay','Borrowing repaid',false,'{cash,external_debt,spending}'),
 ('claim_collect','Receivable collected',false,'{cash,opening_claim}'),
 ('ipo_collect','Opening IPO settled',false,'{cash,opening_ipo,other_income,spending}');

create unique index one_position_per_book on app.commands(book_id)
 where type='position.start' and status in ('needs_approval','posted');

create or replace function app.book_totals(p_book uuid, p_on date default 'infinity', p_seq bigint default null)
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
    coalesce(sum(balance) filter (where account in ('ipo_blocked', 'ipo_shares','opening_ipo')), 0),
    coalesce(sum(balance) filter (where account in ('loan_receivable', 'funder_at_risk')), 0),
    coalesce(sum(balance) filter (where account in ('deal_sent','opening_claim')), 0)
      + coalesce((select sum(amt) from settlement where amt > 0), 0),
    coalesce(-sum(balance) filter (where account in ('external_debt','member_payable', 'held_for_side', 'funder_payable', 'deal_pending')), 0)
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


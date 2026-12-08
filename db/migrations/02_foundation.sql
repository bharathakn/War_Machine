create schema app;

-- A function must never be callable just because it exists.
alter default privileges revoke execute on functions from public;

-- Who is asking. The server sets this at the start of every transaction:
--   select set_config('app.user_id', $1, true)
create function app.current_user_id() returns uuid
language sql stable set search_path = '' as $$
  select nullif(current_setting('app.user_id', true), '')::uuid
$$;

create table app.currencies (
  code     text primary key check (code ~ '^[A-Z]{3}$'),
  name     text not null,
  symbol   text not null,
  decimals smallint not null check (decimals between 0 and 4)   -- INR 2: money is stored in paise
);

insert into app.currencies values
  ('INR', 'Indian rupee', '₹', 2), ('USD', 'US dollar', '$', 2), ('EUR', 'Euro', '€', 2),
  ('GBP', 'British pound', '£', 2), ('AED', 'UAE dirham', 'AED', 2), ('SGD', 'Singapore dollar', 'S$', 2),
  ('CAD', 'Canadian dollar', 'C$', 2), ('AUD', 'Australian dollar', 'A$', 2), ('JPY', 'Japanese yen', '¥', 0);

-- Section types are rows, so a new type is an insert and never a change to existing data.
create table app.section_types (
  code  text primary key,
  label text not null
);

insert into app.section_types values
  ('bank', 'Bank / cash'), ('investment', 'Investment app'), ('loans', 'Loans'),
  ('deal', 'Joint deal'), ('physical', 'Physical asset'), ('hold', 'Money on hold'), ('other', 'Other');

-- The fixed internal account list. Users never see these names.
create table app.account_codes (
  code          text primary key,
  class         text not null check (class in ('asset', 'liability', 'equity', 'income', 'expense')),
  requires      text[] not null default '{}',   -- entry_lines columns that must be filled
  section_types text[],                         -- allowed section types, where a section is required
  label         text not null                   -- plain-language label
);

insert into app.account_codes values
  ('cash',                 'asset',     '{section_id}', '{bank}', 'Money in bank or cash'),
  ('asset_cost',           'asset',     '{section_id}', '{investment,physical,other}', 'Money put in'),
  ('on_hold',              'asset',     '{section_id}', '{hold}', 'Money on hold'),
  ('ipo_blocked',          'asset',     '{deal_id,round_id,application_id}', null, 'Blocked for application'),
  ('ipo_shares',           'asset',     '{deal_id,round_id,application_id}', null, 'Allotted, not yet sold'),
  ('loan_receivable',      'asset',     '{loan_id}', null, 'Principal owed by borrower'),
  ('deal_sent',            'asset',     '{deal_id,side_id}', null, 'Our money held by another side'),
  ('deal_settlement',      'asset',     '{deal_id,side_id}', null, 'Settlement due (+ to us, - by us)'),
  ('member_payable',       'liability', '{member_id}', null, 'Owed back to member'),
  ('held_for_side',        'liability', '{deal_id,side_id}', null, 'Held on behalf of another side'),
  ('deal_pending',         'liability', '{deal_id,round_id}', null, 'Deal result waiting to be split'),
  ('funder_at_risk',       'liability', '{loan_id,funder_id}', null, 'Co-funder principal still lent out'),
  ('funder_payable',       'liability', '{loan_id,funder_id}', null, 'Collected for co-funder, not yet paid'),
  ('capital_contribution', 'equity',    '{member_id}', null, 'Member contribution'),
  ('capital_withdrawal',   'equity',    '{member_id}', null, 'Member withdrawal'),
  ('capital_payout',       'equity',    '{member_id}', null, 'Profit paid out'),
  ('capital_allocation',   'equity',    '{member_id}', null, 'Profit or loss allocated'),
  ('profit_allocated',     'equity',    '{}', null, 'Profit moved to members'),
  ('opening_difference',   'equity',    '{}', null, 'Unexplained difference at start'),
  ('interest_income',      'income',    '{loan_id}', null, 'Interest received'),
  ('investment_gain',      'income',    '{section_id}', '{investment,physical,other}', 'Realised investment result'),
  ('deal_profit',          'income',    '{deal_id,round_id}', null, 'Share of deal result'),
  ('other_income',         'income',    '{}', null, 'Other money received'),
  ('prior_profit',         'income',    '{}', null, 'Agreed profit from before the start'),
  ('spending',             'expense',   '{}', null, 'Spending and charges'),
  ('loan_writeoff',        'expense',   '{loan_id}', null, 'Principal written off');

create table app.entry_kinds (
  code           text primary key,
  label          text not null,
  needs_approval boolean not null default false,
  accounts       text[]                                -- the only accounts this kind may touch (null = reversal: any)
);

insert into app.entry_kinds values
  ('opening_balance', 'Starting balance', false, '{cash,asset_cost,on_hold,loan_receivable,funder_at_risk,funder_payable,held_for_side,deal_sent,deal_settlement,member_payable,ipo_blocked,ipo_shares,opening_difference}'),
  ('opening_contributions', 'Starting contributions', true, '{opening_difference,capital_contribution}'),
  ('opening_classify', 'Starting difference explained', true, '{opening_difference,prior_profit}'),
  ('contribution', 'Money added', false, '{cash,asset_cost,on_hold,capital_contribution}'),
  ('withdrawal', 'Money withdrawn', true, '{capital_withdrawal,cash}'),
  ('payout', 'Profit paid out', true, '{capital_payout,cash}'),
  ('transfer', 'Money moved', false, '{cash}'),
  ('purpose_change', 'Purpose changed', false, '{cash}'),
  ('asset_deposit', 'Put into investment', false, '{asset_cost,cash}'),
  ('asset_withdrawal', 'Taken out of investment', false, '{cash,asset_cost,investment_gain}'),
  ('charge', 'Charge', false, '{spending,cash,asset_cost}'),
  ('out_of_pocket', 'Paid from own pocket', false, '{spending,capital_contribution,member_payable}'),
  ('reimbursement', 'Paid back to member', false, '{member_payable,cash,capital_contribution}'),
  ('hold_place', 'Put on hold', false, '{on_hold,cash}'),
  ('hold_release', 'Released from hold', false, '{on_hold,cash}'),
  ('hold_forfeit', 'Hold not returned', false, '{on_hold,spending}'),
  ('other_income', 'Other money received', false, '{cash,other_income}'),
  ('loan_disbursed', 'Loan given', false, '{loan_receivable,cash,funder_at_risk,capital_contribution}'),
  ('loan_payment', 'Loan payment', false, '{cash,loan_receivable,interest_income,funder_payable,funder_at_risk}'),
  ('loan_funder_paid', 'Co-funder paid', false, '{funder_payable,cash}'),
  ('loan_write_off', 'Principal written off', false, '{loan_writeoff,funder_at_risk,loan_receivable}'),
  ('loan_recovery', 'Written-off money recovered', false, '{cash,loan_writeoff,funder_payable}'),
  ('deal_transfer', 'Money moved between sides', false, '{cash,held_for_side,deal_sent,capital_contribution}'),
  ('deal_block', 'Application money blocked', false, '{ipo_blocked,cash,capital_contribution}'),
  ('deal_release', 'Application money released', false, '{ipo_blocked,cash}'),
  ('deal_allot', 'Shares allotted', false, '{ipo_blocked,ipo_shares,cash}'),
  ('deal_sale', 'Allotted shares sold', false, '{cash,ipo_shares,deal_pending,deal_sent,held_for_side}'),
  ('deal_finalise', 'Deal result shared', false, '{deal_pending,deal_profit,deal_settlement,cash}'),
  ('deal_settle', 'Deal settled', false, '{cash,held_for_side,deal_sent,deal_settlement}'),
  ('profit_split', 'Profit split', true, '{profit_allocated,capital_allocation}'),
  ('section_move', 'Moved between personal and partnership', true, '{asset_cost,cash,on_hold,capital_withdrawal,capital_contribution,investment_gain}'),
  ('reversal', 'Correction', false, null);

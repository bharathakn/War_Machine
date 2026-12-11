-- Reviewed contract step: extend the approval action list for immutable IPO revisions.
alter table app.approvals drop constraint approvals_action_check;
alter table app.approvals add check (action in
  ('opening_contributions','opening_classify','contribution_change','withdrawal','payout',
   'profit_split','locked_change','section_move','resolve_dispute','deal_revision'));
insert into app.entry_kinds values
  ('deal_revision','IPO outcome corrected',true,'{cash,deal_profit,deal_settlement}');

-- A fact can need revision even when the host's money does not change.
alter table app.deal_proceeds add column revision_command_id uuid,
  add foreign key (book_id, revision_command_id) references app.commands(book_id,id),
  add unique (revision_command_id);

-- Each revision uses the frozen ratios. Actual payments carry across revisions.
create view app.current_deal_outcomes with (security_invoker=true) as
select o.*, f.principal + x.principal as principal_minor, f.returned + f.profit_paid as net_paid_minor,
       f.principal + x.principal - f.returned as principal_remaining_minor,
       o.balance_minor - f.profit_paid as remaining_minor
from app.deal_outcomes o
cross join lateral (
  select coalesce(sum(case when t.from_side_id=o.side_id then t.amount_minor else -t.amount_minor end)
                  filter(where t.kind='hold'),0) principal,
         coalesce(sum(case when t.to_side_id=o.side_id then t.amount_minor else -t.amount_minor end)
                  filter(where t.kind='return'),0) returned,
         coalesce(sum(case when t.to_side_id=o.side_id then t.amount_minor else -t.amount_minor end)
                  filter(where t.kind='settlement'),0) profit_paid
  from app.deal_transfers t where t.round_id=o.round_id and o.side_id in(t.from_side_id,t.to_side_id)
) f
cross join lateral (
  select coalesce(sum(case when a.applying_side_id=o.side_id then s.cost_minor else -s.cost_minor end),0) principal
  from app.deal_proceeds s join app.deal_applications a on a.id=s.application_id
  where s.round_id=o.round_id and a.applying_side_id<>s.collected_by_side_id
    and o.side_id in(a.applying_side_id,s.collected_by_side_id)
    and not exists(select 1 from app.deal_proceeds n where n.reverses_id=s.id)
) x where o.revision=(
  select max(n.revision) from app.deal_outcomes n where n.round_id=o.round_id
);
grant select on app.current_deal_outcomes to wm_app;

create or replace function app.my_shared_deals() returns setof jsonb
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
          from app.deal_proceeds x where x.round_id = r.id and not exists (select 1 from app.deal_proceeds n where n.reverses_id=x.id)), '[]'),
        'outcome', coalesce((select jsonb_agg(jsonb_build_object('sideId', o.side_id, 'share', o.share_minor::text,
            'balance', o.remaining_minor::text, 'revision', o.revision))
          from app.current_deal_outcomes o where o.round_id = r.id), '[]')
      ) order by r.opened_on) from app.deal_rounds r where r.deal_id = d.id), '[]'),
    'transfers', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'from', t.from_side_id, 'to', t.to_side_id,
        'kind', t.kind, 'amount', t.amount_minor::text, 'on', t.moved_on, 'reverses', t.reverses_id))
      from app.deal_transfers t where t.deal_id = d.id), '[]'))
  from app.deals d join app.books b on b.id = d.book_id
  where exists (select 1 from app.deal_sides s join app.parties p on p.id = s.party_id
                where s.deal_id = d.id and p.linked_user_id = app.current_user_id())
$$;

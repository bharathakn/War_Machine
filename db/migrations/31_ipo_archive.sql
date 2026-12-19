-- A deal here is an IPO partnership. Only individual rounds can be removed.
alter table app.deal_rounds add column archived_at timestamptz;
grant update(archived_at) on app.deal_rounds to wm_app;

-- The version is the number of posted events seen when opening the confirmation.
-- Hold the book lock across the check, the corrections and the visibility change.
create function app.set_ipo_archive(p_book uuid,p_deal uuid,p_round uuid,p_archive boolean,p_events integer)
returns void language plpgsql security invoker set search_path='' as $$
declare
  r app.deal_rounds;
  e app.entries;
  cmd uuid;
  posted uuid;
  title text;
  sign integer := case when p_archive then -1 else 1 end;
begin
  perform app.lock_book(p_book);
  if not app.can_write(p_book) or app.book_role(p_book) is distinct from 'admin'
    then raise exception 'ADMIN_REQUIRED'; end if;
  select x.* into r from app.deal_rounds x join app.deals d on d.id=x.deal_id
    where x.id=p_round and x.deal_id=p_deal and x.book_id=p_book
      and d.status='active' and d.mirror_of_side is null;
  if not found or p_archive is distinct from (r.archived_at is null)
    or p_events is distinct from (select count(*) from app.commands c where c.book_id=p_book
       and c.payload->>'round'=p_round::text and c.status='posted' and c.type like 'deal.%')
    then raise exception 'DEAL_CHANGED_REFRESH_AND_TRY_AGAIN'; end if;

  if exists(select 1 from app.deal_sides s join app.parties p on p.id=s.party_id
      where s.deal_id=p_deal and p.linked_user_id is not null)
    then raise exception 'CANNOT_CHANGE_A_LINKED_DEAL'; end if;
  if exists(select 1 from app.deal_proceeds where round_id=p_round)
     or exists(select 1 from app.deal_transfers where round_id=p_round and kind<>'hold')
     or exists(select 1 from app.commands c where c.book_id=p_book and c.payload->>'round'=p_round::text
          and c.type like 'deal.%' and (c.status='needs_approval' or
            (c.status='posted' and c.type in ('deal.settle','deal.revise'))))
    then raise exception 'DEAL_HAS_PROCEEDS_SETTLEMENTS_OR_PENDING_APPROVALS'; end if;

  title := (case when p_archive then 'Delete IPO deal · ' else 'Restore IPO deal · ' end)||r.name;
  -- A transfer has no round dimension on its lines. Use the originating
  -- command, and only the latest replacement after any previous restores.
  for e in
    select x.* from app.entries x join app.commands c on c.id=x.command_id
    where x.book_id=p_book and c.payload->>'round'=p_round::text
      and (c.type like 'deal.%' or c.type='ipo.restore') and c.status='posted'
      and not exists(select 1 from app.entries n where n.book_id=p_book and n.replaces_entry_id=x.id)
    order by x.seq*sign
  loop
    if e.approval_id is not null or e.kind not in ('deal_transfer','deal_block','deal_release','deal_allot')
       or p_archive = exists(select 1 from app.entries n where n.book_id=p_book and n.reverses_entry_id=e.id)
       or exists(select 1 from app.entry_lines l where l.entry_id=e.id and
         (l.account not in ('cash','held_for_side','deal_sent','ipo_blocked','ipo_shares') or l.native_minor is not null))
      then raise exception 'DEAL_REQUIRES_MANUAL_CORRECTION'; end if;
    cmd := uuidv7();
    insert into app.commands(id,book_id,actor_id,type,source,payload,preview)
      values(cmd,p_book,app.current_user_id(),case when p_archive then 'ipo.archive' else 'ipo.restore' end,
        'correction',jsonb_build_object('round',p_round,'entry',e.id,'occurredOn',e.occurred_on,'note',title),
        jsonb_build_object('title',title,'entry',e.id,'amountMinor',e.amount_minor::text,'on',e.occurred_on));
    insert into app.entries(book_id,kind,occurred_on,amount_minor,command_id,note,reason,reverses_entry_id,replaces_entry_id)
      values(p_book,case when p_archive then 'reversal' else e.kind end,e.occurred_on,e.amount_minor,cmd,
             title,title,case when p_archive then e.id end,case when not p_archive then e.id end)
      returning id into posted;
    insert into app.entry_lines(entry_id,line_no,book_id,account,amount_minor,section_id,purpose_id,deal_id,side_id,round_id,application_id)
      select posted,line_no,p_book,account,amount_minor*sign,section_id,purpose_id,deal_id,side_id,round_id,application_id
      from app.entry_lines where entry_id=e.id;
    update app.commands set status='posted',result=jsonb_build_object('entryId',posted) where id=cmd;
  end loop;

  if exists(select 1 from app.entry_lines l join app.purposes p on p.id=l.purpose_id
     where l.book_id=p_book and p.held_key like 'deal:'||p_deal||':%' and l.account='cash'
     group by l.section_id,l.purpose_id having sum(l.amount_minor)<0)
    then raise exception 'HELD_FUNDS_IN_USE_BY_ANOTHER_DEAL'; end if;
  update app.deal_rounds set archived_at=case when p_archive then now() end where id=p_round;
end $$;
revoke all on function app.set_ipo_archive(uuid,uuid,uuid,boolean,integer) from public;
grant execute on function app.set_ipo_archive(uuid,uuid,uuid,boolean,integer) to wm_app;

-- A contact may be linked later. Exclude deleted rounds from shared history and new offers.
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
      ) order by r.opened_on) from app.deal_rounds r where r.deal_id = d.id and r.archived_at is null), '[]'),
    'transfers', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'from', t.from_side_id, 'to', t.to_side_id,
        'kind', t.kind, 'amount', t.amount_minor::text, 'on', t.moved_on, 'reverses', t.reverses_id))
      from app.deal_transfers t where t.deal_id = d.id and not exists(select 1 from app.deal_rounds r where r.id=t.round_id and r.archived_at is not null)), '[]'))
  from app.deals d join app.books b on b.id = d.book_id
  where exists (select 1 from app.deal_sides s join app.parties p on p.id = s.party_id
                where s.deal_id = d.id and p.linked_user_id = app.current_user_id())
$$;
create or replace function app.sync_deal_offers(p_book uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare added integer;
begin
  if not app.can_write(p_book) then raise exception 'NOT_ALLOWED'; end if;
  insert into app.commands(id,book_id,actor_id,type,source,source_key,payload)
    select uuidv7(),p_book,p.linked_user_id,'linked.deal_event','linked',p.id::text||':'||c.id,
      jsonb_build_object('type',c.type,'on',c.payload->>'occurredOn','order',c.deal_event_order,'postedAt',c.finished_at,'deal',d.id,'dealName',d.name,'round',r.id,'roundName',r.name,'mine',s.id)
    from app.parties p join app.deal_sides s on s.party_id=p.id join app.deals d on d.id=s.deal_id
      join app.deal_rounds r on r.deal_id=d.id join app.commands c on c.book_id=d.book_id and c.payload->>'round'=r.id::text
    where r.archived_at is null and p.linked_book_id=p_book and p.linked_user_id=app.current_user_id() and p.archived_at is null
      and d.mirror_of_side is null and c.status='posted' and c.type like 'deal.%'
    order by c.deal_event_order nulls first,c.finished_at,c.id on conflict do nothing;
  get diagnostics added=row_count;
  return added;
end $$;

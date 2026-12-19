-- Reverse every financial entry of a round, including sales, fees, profit
-- allocation and settlements. Keep original facts for audit and restoration.
create or replace function app.set_ipo_archive(p_book uuid,p_deal uuid,p_round uuid,p_archive boolean,p_events integer)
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
  if not app.can_manage_ipo(p_book,p_round,'round')
    then raise exception 'DEAL_CREATOR_OR_ADMIN_REQUIRED'; end if;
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
  if exists(select 1 from app.commands c where c.book_id=p_book and c.payload->>'round'=p_round::text
            and c.type like 'deal.%' and c.status='needs_approval')
    then raise exception 'RESOLVE_PENDING_DEAL_APPROVALS_FIRST'; end if;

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
    if e.approval_id is not null then raise exception 'APPROVED_ENTRY_REQUIRES_PARTNER_REVIEW'; end if;
    if e.kind not in ('deal_transfer','deal_block','deal_release','deal_allot',
        'deal_sale','deal_finalise','deal_settle','deal_revision')
       or p_archive = exists(select 1 from app.entries n where n.book_id=p_book and n.reverses_entry_id=e.id)
       or exists(select 1 from app.entry_lines l where l.entry_id=e.id and
         (l.account not in ('cash','held_for_side','deal_sent','ipo_blocked','ipo_shares',
            'deal_pending','deal_profit','deal_settlement')))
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
    insert into app.entry_lines(entry_id,line_no,book_id,account,amount_minor,section_id,purpose_id,deal_id,side_id,round_id,application_id, native_minor,native_currency,fx_rate)
      select posted,line_no,p_book,account,amount_minor*sign,section_id,purpose_id,deal_id,side_id,round_id,application_id,
             native_minor*sign,native_currency,fx_rate
      from app.entry_lines where entry_id=e.id;
    update app.commands set status='posted',result=jsonb_build_object('entryId',posted) where id=cmd;
  end loop;

  if exists(select 1 from app.entry_lines l join app.purposes p on p.id=l.purpose_id
     where l.book_id=p_book and p.held_key like 'deal:'||p_deal||':%' and l.account='cash'
     group by l.section_id,l.purpose_id having sum(l.amount_minor)<0)
    then raise exception 'HELD_FUNDS_IN_USE_BY_ANOTHER_DEAL'; end if;
  update app.deal_rounds set archived_at=case when p_archive then now() end where id=p_round;
end $$;

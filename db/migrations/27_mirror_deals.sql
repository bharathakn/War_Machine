-- Preserve the posting order even if two requests began before either acquired the book lock.
create sequence app.deal_event_order;
alter table app.commands add column deal_event_order bigint, add column copy_declined boolean not null default false;
grant update(copy_declined) on app.commands to wm_app;
create function app.number_deal_event() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  new.deal_event_order := nextval('app.deal_event_order');
  return new;
end $$;
create trigger c_deal_event_order before update of status on app.commands for each row
  when (new.status='posted' and old.status<>'posted' and new.type like 'deal.%') execute function app.number_deal_event();
create index deal_event_history_idx on app.commands(book_id,(payload->>'round'),deal_event_order)
  where status='posted' and type like 'deal.%';
alter table app.deal_proceeds add column posting_command_id uuid,
  add foreign key(book_id,posting_command_id) references app.commands(book_id,id) on delete set null (posting_command_id),
  add unique(posting_command_id);
create unique index mirror_side_book_idx on app.deals(book_id,mirror_of_side) where mirror_of_side is not null;

-- Read the facts of one genuine posted event through its recipient-owned offer.
-- Local bank, purpose, private holder details and original free-text notes stay in the host book.
create function app.mirror_event(p_book uuid,p_offer uuid) returns jsonb
language sql stable security definer set search_path='' as $$
select jsonb_build_object(
  'source',c.id,'type',c.type,'deal',d.id,'round',r.id,'mine',me.id,'name',d.name,'roundName',r.name,
  'currency',b.currency,'opened',r.opened_on,'on',c.payload->>'occurredOn',
  'sides',(select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'ppm',rs.share_ppm,'position',s.position) order by s.position)
      from app.deal_round_sides rs join app.deal_sides s on s.id=rs.side_id where rs.round_id=r.id),
  'fields',(select jsonb_object_agg(k,v) from jsonb_each(c.payload) f(k,v) where k in
      ('fromSide','toSide','fundingSide','fundedBy','side','application','amountMinor','principalMinor','profitMinor',
       'shares','costMinor','feeMinor','grossMinor','outcome')),
  'account',da.id,'label',aa.label,'applying',da.responsible_side_id,
  'corrects',coalesce(dp.posting_command_id,dp.revision_command_id,pe.command_id,(
    select case when count(*)=1 then min(h.id::text)::uuid end from app.commands h where h.book_id=d.book_id and h.payload->>'round'=r.id::text
    and h.type='deal.'||dp.kind and h.finished_at=dp.created_at and h.status='posted')),
  'previous',(select h.id from app.commands h where h.book_id=d.book_id and h.payload->>'round'=r.id::text
    and h.status='posted' and h.type like 'deal.%'
    and (coalesce(h.deal_event_order,0),h.finished_at,h.id)<(coalesce(c.deal_event_order,0),c.finished_at,c.id)
    order by h.deal_event_order desc nulls last,h.finished_at desc,h.id desc limit 1)
)
from app.commands o join app.commands c on c.id::text=split_part(o.source_key,':',2)
join app.deal_rounds r on r.id::text=c.payload->>'round' and r.book_id=c.book_id
join app.deals d on d.id=r.deal_id and d.mirror_of_side is null
join app.books b on b.id=d.book_id
join app.deal_sides me on me.deal_id=d.id and me.party_id::text=split_part(o.source_key,':',1)
join app.parties p on p.id=me.party_id and p.linked_book_id=o.book_id and p.linked_user_id=o.actor_id and p.archived_at is null
left join app.deal_accounts da on da.id::text=c.payload->>'dealAccount' and da.deal_id=d.id
left join app.application_accounts aa on aa.id=da.account_id
left join app.deal_proceeds dp on dp.id::text=c.payload->>'proceeds' and dp.round_id=r.id
left join app.entries pe on pe.id=dp.entry_id
where o.id=p_offer and o.book_id=p_book and o.actor_id=app.current_user_id() and app.can_write(p_book)
  and o.type='linked.deal_event' and o.source='linked' and c.status='posted' and c.type like 'deal.%'
$$;
revoke all on function app.mirror_event(uuid,uuid) from public;
grant execute on function app.mirror_event(uuid,uuid) to wm_app;

-- A recipient who connects midway can request missing history, still as unposted offers.
create function app.sync_deal_offers(p_book uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare added integer;
begin
  if not app.can_write(p_book) then raise exception 'NOT_ALLOWED'; end if;
  insert into app.commands(id,book_id,actor_id,type,source,source_key,payload)
    select uuidv7(),p_book,p.linked_user_id,'linked.deal_event','linked',p.id::text||':'||c.id,
      jsonb_build_object('type',c.type,'on',c.payload->>'occurredOn','order',c.deal_event_order,'postedAt',c.finished_at,'deal',d.id,'dealName',d.name,'round',r.id,'roundName',r.name,'mine',s.id)
    from app.parties p join app.deal_sides s on s.party_id=p.id join app.deals d on d.id=s.deal_id
      join app.deal_rounds r on r.deal_id=d.id join app.commands c on c.book_id=d.book_id and c.payload->>'round'=r.id::text
    where p.linked_book_id=p_book and p.linked_user_id=app.current_user_id() and p.archived_at is null
      and d.mirror_of_side is null and c.status='posted' and c.type like 'deal.%'
    order by c.deal_event_order nulls first,c.finished_at,c.id on conflict do nothing;
  get diagnostics added=row_count;
  return added;
end $$;
revoke all on function app.sync_deal_offers(uuid) from public;
grant execute on function app.sync_deal_offers(uuid) to wm_app;

create function app.mirror_offer_active(p_book uuid,p_offer uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select app.can_write(p_book) and exists (
    select 1 from app.commands o join app.parties p on p.id::text=split_part(o.source_key,':',1)
    where o.id=p_offer and o.book_id=p_book and o.type='linked.deal_event' and o.source='linked'
      and not o.copy_declined and p.archived_at is null and p.linked_user_id=o.actor_id and p.linked_book_id=o.book_id
      and exists(select 1 from app.book_members m where m.book_id=p_book and m.user_id=o.actor_id
        and m.status='active' and m.role in ('member','admin'))
  )
$$;
revoke all on function app.mirror_offer_active(uuid,uuid) from public;
grant execute on function app.mirror_offer_active(uuid,uuid) to wm_app;

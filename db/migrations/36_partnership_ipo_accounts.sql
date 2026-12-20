-- One applicant record, with a separate responsible side for each IPO partnership.
-- The first mapping remains the authority for permissions and display order.
alter table app.deal_accounts
  add column shared_from uuid,
  add unique (book_id, account_id, id),
  add foreign key (book_id, account_id, shared_from)
    references app.deal_accounts (book_id, account_id, id);

create function app.share_ipo_accounts(p_book uuid) returns void
language sql security invoker set search_path='' as $$
  insert into app.deal_accounts(book_id,deal_id,account_id,responsible_side_id,shared_from)
  select distinct src.book_id,d.id,src.account_id,dest.id,coalesce(src.shared_from,src.id)
  from app.deal_accounts src
  join app.books b on b.id=src.book_id and b.kind='partnership'
  join app.application_accounts a on a.id=src.account_id and a.archived_at is null
  join app.deals origin on origin.id=src.deal_id and origin.status='active' and origin.mirror_of_side is null
  join app.deal_sides owner_side on owner_side.id=src.responsible_side_id
    and owner_side.is_self and owner_side.archived_at is null
  join app.deals d on d.book_id=src.book_id and d.status='active' and d.mirror_of_side is null
  join app.deal_sides dest on dest.deal_id=d.id and dest.is_self and dest.archived_at is null
  where src.book_id=p_book and src.archived_at is null
    and not exists (select 1 from app.deal_accounts existing
                    where existing.deal_id=d.id and existing.account_id=src.account_id)
  on conflict (deal_id,account_id) do nothing
$$;
revoke all on function app.share_ipo_accounts(uuid) from public;
grant execute on function app.share_ipo_accounts(uuid) to wm_app;

-- Backfill existing local partnerships without changing historical applications.
select app.share_ipo_accounts(id) from app.books where kind='partnership' order by id;

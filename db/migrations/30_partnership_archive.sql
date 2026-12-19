-- Archived books keep membership and ledger history. Only this operation
-- may change the archive flag, including when ordinary writes are disabled.
create function app.set_partnership_archive(p_book uuid, p_name text, p_archive boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare b app.books;
begin
  select * into b from app.books where id=p_book for no key update;
  if not found or b.kind <> 'partnership' or app.book_role(p_book) is distinct from 'admin'
     or not exists(select 1 from app.profiles where user_id=app.current_user_id() and status='active')
  then raise exception 'ADMIN_REQUIRED'; end if;
  if b.name is distinct from p_name then raise exception 'PARTNERSHIP_NAME_MISMATCH'; end if;
  if p_archive is null or p_archive = (b.archived_at is not null) then raise exception 'PARTNERSHIP_STATUS_CHANGED'; end if;
  if p_archive then
    update app.invitations set status='revoked',decided_at=now()
     where book_id=p_book and status in ('pending','claimed');
  end if;
  update app.books set archived_at=case when p_archive then now() end where id=p_book;
end $$;
revoke all on function app.set_partnership_archive(uuid,text,boolean) from public;
grant execute on function app.set_partnership_archive(uuid,text,boolean) to wm_app;

create or replace function app.can_write(p_book uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(app.book_role(p_book) in ('admin', 'member'), false)
     and exists (select 1 from app.books where id=p_book and archived_at is null)
     and exists (select 1 from app.profiles p              -- read-only while deletion is pending
                 where p.user_id = app.current_user_id() and p.status = 'active')
$$;

create or replace function app.writable_book_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.book_id), '{}') from app.book_members m
  where m.user_id = app.current_user_id() and m.status = 'active' and m.role in ('admin', 'member')
    and exists (select 1 from app.books b where b.id=m.book_id and b.archived_at is null)
    and exists (select 1 from app.profiles p where p.user_id = m.user_id and p.status = 'active')
$$;

-- Every write transaction starts here. One book = one writer at a time, so no races and no deadlocks.
create or replace function app.lock_book(p_book uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare s bigint;
begin
  if app.book_role(p_book) is null then raise exception 'NOT_FOUND'; end if;
  select ledger_seq into s from app.books where id = p_book and archived_at is null for no key update;
  if not found then raise exception 'BOOK_ARCHIVED'; end if;
  return s;
end $$;


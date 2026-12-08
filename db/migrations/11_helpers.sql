-- Small questions that rules and policies ask. SECURITY DEFINER avoids policy recursion.
create function app.book_role(p_book uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.role from app.book_members m
  where m.book_id = p_book and m.user_id = app.current_user_id() and m.status = 'active'
$$;

create function app.can_write(p_book uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(app.book_role(p_book) in ('admin', 'member'), false)
     and exists (select 1 from app.profiles p              -- read-only while deletion is pending
                 where p.user_id = app.current_user_id() and p.status = 'active')
$$;

create function app.is_admin(p_book uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(app.book_role(p_book) = 'admin', false) and app.can_write(p_book)
$$;

create function app.my_member_id(p_book uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.id from app.book_members m
  where m.book_id = p_book and m.user_id = app.current_user_id() and m.status = 'active'
$$;

create function app.readable_book_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.book_id), '{}') from app.book_members m
  where m.user_id = app.current_user_id() and m.status = 'active'
$$;

create function app.writable_book_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.book_id), '{}') from app.book_members m
  where m.user_id = app.current_user_id() and m.status = 'active' and m.role in ('admin', 'member')
    and exists (select 1 from app.profiles p where p.user_id = m.user_id and p.status = 'active')
$$;

-- Every write transaction starts here. One book = one writer at a time, so no races and no deadlocks.
create function app.lock_book(p_book uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare s bigint;
begin
  if app.book_role(p_book) is null then raise exception 'NOT_FOUND'; end if;
  select ledger_seq into s from app.books where id = p_book for no key update;
  return s;
end $$;

create function app.book_today(p_book uuid) returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone b.time_zone)::date from app.books b where b.id = p_book
$$;

create function app.locked_through(p_book uuid) returns date
language sql stable security definer set search_path = '' as $$
  select max(to_on) from app.profit_splits where book_id = p_book and status = 'locked'
$$;

-- Is this user a member, linked person or invitee of the book?
create function app.is_related(p_user uuid, p_book uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.book_members where book_id = p_book and user_id = p_user and status = 'active')
      or exists (select 1 from app.parties where book_id = p_book and linked_user_id = p_user)
      or exists (select 1 from app.invitations i where i.book_id = p_book
                   and i.status in ('pending', 'claimed', 'accepted')
                   and (i.invited_user_id = p_user or i.claimed_by = p_user
                        or i.invited_email = (select lower(p.email) from app.profiles p where p.user_id = p_user)))
$$;

create function app.are_connected(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_a = p_b
      or exists (select 1 from app.book_members a join app.book_members b using (book_id)
                 where a.user_id = p_a and b.user_id = p_b and a.status = 'active' and b.status = 'active')
      or exists (select 1 from app.book_members m join app.parties p using (book_id)
                 where m.status = 'active'
                   and ((m.user_id = p_a and p.linked_user_id = p_b) or (m.user_id = p_b and p.linked_user_id = p_a)))
$$;

-- Why a member cannot be removed or made a viewer. NULL means they have no stake.
create function app.member_stake(p_member uuid) returns text
language sql stable security definer set search_path = '' as $$
  with m as (select * from app.book_members where id = p_member),
  lines as (
    select l.account, l.amount_minor, e.occurred_on
    from app.entry_lines l
    join app.entries e on e.id = l.entry_id
    join m on m.book_id = l.book_id and m.id = l.member_id
  )
  select case
    when (select coalesce(sum(amount_minor), 0) from lines where account like 'capital%') <> 0 then 'CAPITAL'
    when (select coalesce(sum(amount_minor), 0) from lines where account = 'member_payable') <> 0 then 'OWED_TO_MEMBER'
    when exists (select 1 from lines, m
                 where account like 'capital%'
                   and occurred_on > coalesce(app.locked_through(m.book_id), '-infinity'::date)) then 'UNSHARED_PROFIT'
    when exists (select 1 from app.loans where manager_member_id = p_member
                   and status in ('active', 'principal_only')) then 'MANAGES_LOANS'
  end
$$;

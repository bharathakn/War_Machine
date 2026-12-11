alter table app.profit_split_shares add column withdraw_minor bigint
 check (withdraw_minor >= 0 and withdraw_minor <= greatest(amount_minor,0));
alter table app.entries add column payout_split_id uuid,
 add foreign key (book_id,payout_split_id) references app.profit_splits(book_id,id) deferrable initially deferred;
create index entries_payout_split_idx on app.entries(payout_split_id) where payout_split_id is not null;

create view app.split_choices with (security_invoker=true) as
 select s.book_id,s.split_id,s.member_id,p.from_on,p.to_on,s.amount_minor,s.choice,s.choice_at,
 coalesce(s.withdraw_minor,case when s.choice='withdraw' then greatest(0,s.amount_minor) else 0 end) as requested_minor,
 coalesce((select sum(l.amount_minor) from app.entries e join app.entry_lines l on l.entry_id=e.id
   where e.payout_split_id=s.split_id and l.member_id=s.member_id and l.account='capital_payout'),0) as paid_minor
 from app.profit_split_shares s join app.profit_splits p on p.id=s.split_id where p.status='locked';
grant select on app.split_choices to wm_app;

create function app.choose_withdrawal(p_split uuid,p_amount bigint) returns void
language plpgsql security definer set search_path='' as $$
declare share app.split_choices; target_book uuid;
begin
 select book_id into target_book from app.profit_splits where id=p_split;
 if target_book is null or not app.can_write(target_book) then raise exception 'NOT_ALLOWED'; end if;
 perform app.lock_book(target_book);
 select * into share from app.split_choices where split_id=p_split and member_id=app.my_member_id(target_book);
 if not found or share.amount_minor<=0 then raise exception 'NO_POSITIVE_ALLOCATION'; end if;
 if p_amount is null or p_amount<share.paid_minor or p_amount>share.amount_minor then raise exception 'INVALID_WITHDRAWAL_CHOICE'; end if;
 update app.profit_split_shares set choice=case when p_amount=0 then 'reinvest' else 'withdraw' end,
   choice_at=now(),withdraw_minor=p_amount where split_id=p_split and member_id=share.member_id
   and (share.choice is null or share.requested_minor<>p_amount);
end $$;
revoke all on function app.choose_withdrawal(uuid,bigint) from public;
grant execute on function app.choose_withdrawal(uuid,bigint) to wm_app;

create or replace function app.set_split_choice(p_split uuid,p_choice text) returns void
language plpgsql security definer set search_path='' as $$
declare amount bigint;
begin
 if p_choice not in ('withdraw','reinvest') or p_choice is null then raise exception 'INVALID_WITHDRAWAL_CHOICE'; end if;
 select s.amount_minor into amount from app.profit_split_shares s where s.split_id=p_split and s.member_id=app.my_member_id(s.book_id);
 perform app.choose_withdrawal(p_split,case when p_choice='withdraw' then amount else 0 end);
end $$;

-- A posted payout and its later corrections must use the same allocation that was previewed.
create function app.check_payout_split() returns trigger
language plpgsql set search_path='' as $$
declare expected uuid;
begin
 select (c.preview->>'allocation')::uuid into expected from app.commands c where c.id=new.command_id;
 if new.payout_split_id is distinct from expected then raise exception 'PAYOUT_ALLOCATION_CHANGED'; end if;
 if expected is not null and (new.kind not in ('payout','reversal') or not exists (
  select 1 from app.split_choices s join app.entry_lines l on l.entry_id=new.id and l.account='capital_payout' and l.member_id=s.member_id
  where s.split_id=expected and s.book_id=new.book_id and s.to_on<=new.occurred_on and s.paid_minor between 0 and s.requested_minor
 )) then raise exception 'EXCEEDS_REQUESTED_WITHDRAWAL'; end if;
 return null;
end $$;
revoke all on function app.check_payout_split() from public;
create constraint trigger z_payout_split after insert on app.entries deferrable initially deferred
 for each row execute function app.check_payout_split();

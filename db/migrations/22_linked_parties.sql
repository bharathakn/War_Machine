create function app.my_linked_parties()
returns table (party_id uuid, host_name text, target uuid)
language sql stable security definer set search_path='' as $$
 select p.id,b.name,p.linked_book_id from app.parties p join app.books b on b.id=p.book_id
 where p.linked_user_id=app.current_user_id() and p.archived_at is null and
 (exists(select 1 from app.loan_funders f where f.party_id=p.id) or exists(select 1 from app.deal_sides d where d.party_id=p.id))
$$;
revoke all on function app.my_linked_parties() from public;
grant execute on function app.my_linked_parties() to wm_app;

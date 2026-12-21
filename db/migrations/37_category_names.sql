create table app.category_names (
  book_id uuid not null references app.books(id),
  category text not null check (category in ('india','us','cash','commodities','ipo','loans','other','hold')),
  name text not null check (length(trim(name)) between 1 and 60),
  primary key (book_id,category)
);
alter table app.category_names enable row level security;
alter table app.category_names force row level security;
grant select,insert,update(name) on app.category_names to wm_app;
create policy book_read on app.category_names for select to wm_app
  using (book_id = any ((select app.readable_book_ids())::uuid[]));
create policy book_insert on app.category_names for insert to wm_app
  with check (app.can_write(book_id));
create policy book_change on app.category_names for update to wm_app
  using (app.can_write(book_id)) with check (app.can_write(book_id));

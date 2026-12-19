-- Preserve closed legacy partnerships separately from user-archived partnerships.
alter table app.deals add column archived_at timestamptz;
alter table app.loans add column archived_at timestamptz;
grant update(archived_at) on app.deals, app.loans to wm_app;
grant update(name) on app.deal_rounds to wm_app;

-- Reversals, restored IPOs and previously drafted operations may also touch
-- accounts. Enforce availability at the point of posting, on every write path.
create function app.require_active_dimensions() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.section_id is not null and exists(select 1 from app.sections where id=new.section_id and archived_at is not null)
 then raise exception 'RESTORE_ACCOUNT_IN_SETUP_FIRST'; end if;
 if tg_table_name='entry_lines' then
   if new.purpose_id is not null and exists(select 1 from app.purposes where id=new.purpose_id and archived_at is not null)
   then raise exception 'RESTORE_PURPOSE_IN_SETUP_FIRST'; end if;
 end if;
 return new;
end $$;
revoke all on function app.require_active_dimensions() from public;
create trigger active_dimensions before insert on app.entry_lines for each row execute function app.require_active_dimensions();
create trigger active_dimensions before insert on app.valuations for each row execute function app.require_active_dimensions();

-- A registered bank can back portions in multiple books. Check all links
-- without disclosing anything about those books to its owner.
create function app.check_bank_registration() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='real_accounts' then
   if new.archived_at is not null and exists(select 1 from app.sections where real_account_id=new.id)
   then raise exception 'UNLINK_BANK_IN_SETUP_BEFORE_DELETING'; end if;
 elsif new.real_account_id is not null then
   perform 1 from app.real_accounts where id=new.real_account_id and archived_at is null for share;
   if not found then raise exception 'REGISTERED_BANK_UNAVAILABLE'; end if;
 end if;
 return new;
end $$;
revoke all on function app.check_bank_registration() from public;
create trigger registration_links before update of archived_at on app.real_accounts for each row execute function app.check_bank_registration();
create trigger registration_links before insert or update of real_account_id on app.sections for each row execute function app.check_bank_registration();

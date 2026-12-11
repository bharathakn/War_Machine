-- Withdrawals carry both the historical cost released and the gross value removed.
-- The magnitude and rate stay identical on reversal. value_delta supplies the sign.
alter table app.entry_lines add column movement_native_abs bigint check (movement_native_abs >= 0),
 add column movement_fx_rate numeric(24,10) check (movement_fx_rate > 0),
 add check (num_nonnulls(movement_native_abs,movement_fx_rate) in (0,2) and
   (movement_native_abs is null or (account='asset_cost' and native_minor is not null)));

create function app.check_native_amount() returns trigger
language plpgsql set search_path='' as $$
declare section_currency text; book_currency text; scale numeric; amount bigint;
begin
 select s.currency,b.currency,power(10::numeric,bc.decimals-nc.decimals)
 into section_currency,book_currency,scale from app.sections s join app.books b on b.id=s.book_id
 join app.currencies nc on nc.code=s.currency join app.currencies bc on bc.code=b.currency
 where s.id=new.section_id and b.id=new.book_id;
 if tg_table_name='entry_lines' then
  if new.native_minor is not null and new.native_currency is distinct from section_currency then raise exception 'NATIVE_CURRENCY_MISMATCH'; end if;
  if new.account not in ('cash','on_hold','asset_cost') then
   if new.native_minor is not null then raise exception 'UNEXPECTED_CURRENCY_QUOTE'; end if;
   return new;
  end if;
  amount:=new.amount_minor;
  if new.movement_native_abs is not null and round(new.movement_native_abs*new.movement_fx_rate*scale)<>abs(new.value_delta) then
   raise exception 'CONVERTED_AMOUNT_MISMATCH';
  end if;
 else
  amount:=new.value_minor;
 end if;
 if section_currency<>book_currency and amount is not null then
  if new.native_minor is null or new.fx_rate is null then raise exception 'NATIVE_AMOUNT_AND_RATE_REQUIRED'; end if;
  if round(new.native_minor*new.fx_rate*scale)<>amount then raise exception 'CONVERTED_AMOUNT_MISMATCH'; end if;
 elsif new.native_minor is not null or new.fx_rate is not null then raise exception 'UNEXPECTED_CURRENCY_QUOTE';
 end if;
 return new;
end $$;
revoke all on function app.check_native_amount() from public;
create trigger native_line before insert on app.entry_lines for each row execute function app.check_native_amount();
create trigger native_value before insert on app.valuations for each row execute function app.check_native_amount();

create function app.approved_native_amounts() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists (
  with actual as (
   select e.kind,e.occurred_on,l.account,l.section_id,l.purpose_id,l.amount_minor,l.native_minor,l.native_currency,l.fx_rate,l.movement_native_abs,l.movement_fx_rate
   from app.entries e join app.entry_lines l on l.entry_id=e.id where e.command_id=new.id and l.native_minor is not null
   union all
   select 'valuation',v.as_of,null,v.section_id,null,v.value_minor,v.native_minor,s.currency,v.fx_rate,null,null
   from app.valuations v join app.sections s on s.id=v.section_id where v.command_id=new.id and v.native_minor is not null
  ), expected as (
   select * from jsonb_to_recordset(nullif(new.preview->'effects','null'::jsonb)) as x(kind text,occurred_on date,account text,section_id uuid,purpose_id uuid,amount_minor bigint,native_minor bigint,native_currency text,fx_rate numeric,movement_native_abs bigint,movement_fx_rate numeric) where x.native_minor is not null
   union all
   select 'valuation',v.as_of,null,v.section_id,null,v.value_minor,v.native_minor,v.native_currency,v.fx_rate,null,null
   from jsonb_to_recordset(nullif(new.preview->'values','null'::jsonb)) as v(as_of date,section_id uuid,value_minor bigint,native_minor bigint,native_currency text,fx_rate numeric) where v.native_minor is not null
  )
  (select * from actual except all select * from expected)
  union all (select * from expected except all select * from actual)
 ) then raise exception 'NATIVE_PREVIEW_CHANGED'; end if;
 return null;
end $$;
revoke all on function app.approved_native_amounts() from public;
create constraint trigger z_approved_native after update of status on app.commands
deferrable initially deferred for each row when (old.status='needs_approval' and new.status='posted')
execute function app.approved_native_amounts();

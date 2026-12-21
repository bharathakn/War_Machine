-- Reviewed contract step: permit one expense line for fees in the same balanced deposit entry.
update app.entry_kinds set accounts=array_append(accounts,'spending') where code='asset_deposit';

create or replace function app.check_native_amount() returns trigger
language plpgsql set search_path='' as $$
declare section_type text; section_currency text; book_currency text; scale numeric; amount bigint;
begin
 select s.type,s.currency,b.currency,power(10::numeric,bc.decimals-nc.decimals)
 into section_type,section_currency,book_currency,scale from app.sections s join app.books b on b.id=s.book_id
 join app.currencies nc on nc.code=s.currency join app.currencies bc on bc.code=b.currency
 where s.id=new.section_id and b.id=new.book_id;
 if tg_table_name='entry_lines' then
  -- Broker movements keep their own currency. Statements retain the section default.
  if section_type='investment' and new.account='asset_cost' then
   section_currency:=coalesce(new.native_currency,book_currency);
   select power(10::numeric,bc.decimals-nc.decimals) into strict scale
    from app.currencies bc, app.currencies nc where bc.code=book_currency and nc.code=section_currency;
  end if;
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

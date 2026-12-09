-- The original money trigger covers book amounts and dimensions. Physical quantities
-- in an approved preview must also match the records committed for that command.
create function app.approved_quantities() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    with actual as (
      select e.kind,e.occurred_on,l.section_id,l.quantity from app.entries e
      join app.entry_lines l on l.entry_id=e.id
      where e.command_id=new.id and l.quantity is not null
      union all
      select 'valuation',v.as_of,v.section_id,v.quantity from app.valuations v
      where v.command_id=new.id and v.quantity is not null
    ), expected as (
      select x.kind,x.occurred_on,x.section_id,x.quantity
      from jsonb_to_recordset(coalesce(nullif(new.preview->'effects','null'::jsonb),'[]')) as x(kind text,occurred_on date,section_id uuid,quantity numeric)
      where x.quantity is not null
      union all
      select 'valuation',x.as_of,x.section_id,x.quantity
      from jsonb_to_recordset(coalesce(nullif(new.preview->'values','null'::jsonb),'[]')) as x(as_of date,section_id uuid,quantity numeric)
      where x.quantity is not null
    )
    (select * from actual except all select * from expected)
    union all (select * from expected except all select * from actual)
  ) then raise exception 'QUANTITY_PREVIEW_CHANGED'; end if;
  return null;
end $$;
revoke all on function app.approved_quantities() from public;
create constraint trigger z_approved_quantities after update of status on app.commands
deferrable initially deferred for each row when (old.status='needs_approval' and new.status='posted')
execute function app.approved_quantities();

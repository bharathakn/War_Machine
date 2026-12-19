import "server-only";
import type {Connection} from "./db";
import type {IpoBank} from "@/domain/money/ipo-banks";

// Start at the end of the application day. A backdated block must also
// leave sufficient cash for every later day already in the ledger.
export async function ipoBanks(db:Connection,book:string,on:string):Promise<IpoBank[]>{
 const result=await db.query(`
 with banks as (
   select s.id,s.name,s.holder_name as holder from app.sections s
   join app.books b on s.book_id=b.id and s.currency=b.currency
   where s.book_id=$1 and s.archived_at is null and s.type='bank'
 ), daily as (
   select l.section_id,l.purpose_id,grouping(l.purpose_id) as overall,
    greatest(e.occurred_on,$2::date) as day,sum(l.amount_minor) as delta
   from app.entry_lines l join app.entries e on e.book_id=l.book_id and e.id=l.entry_id
   join banks b on b.id=l.section_id where l.book_id=$1 and l.account='cash'
   group by l.section_id,greatest(e.occurred_on,$2::date),grouping sets ((l.purpose_id),())
 ), history as (
   select *,sum(delta) over(partition by section_id,overall,purpose_id order by day) as balance from daily
 ), usable as (
   select section_id,overall,purpose_id,
    case when min(day)>$2::date then least(0,min(balance)) else min(balance) end as available
   from history group by section_id,overall,purpose_id
 )
 select b.id,b.name,b.holder,coalesce(max(u.available) filter(where overall=1),0)::text total,
  coalesce(jsonb_object_agg(case when u.purpose_id is null then 'free' else split_part(p.held_key,':',4) end,u.available::text)
    filter(where u.overall=0 and (u.purpose_id is null or p.held_key like 'deal:%:side:%')),'{}') funds
 from banks b left join usable u on u.section_id=b.id
 left join app.purposes p on p.id=u.purpose_id and p.book_id=$1
 group by b.id,b.name,b.holder order by b.name,b.id`,[book,on]);
 return result.rows;
}

import type {Connection} from "./db";

export async function holdings(db:Connection,book:string){
 return (await db.query(`with movements as (
   select l.section_id,e.id,e.kind,sum(l.amount_minor) n
   from app.entry_lines l join app.entries e on e.id=l.entry_id where l.book_id=$1 and l.account in ('cash','on_hold','external_debt','opening_ipo','opening_claim')
   and e.reverses_entry_id is null and not exists(select 1 from app.entries r where r.reverses_entry_id=e.id)
   group by l.section_id,e.id,e.kind
 ), cash as (
   select section_id,sum(n) balance,sum(greatest(n,0)) incoming,
    sum(greatest(-n,0)) outgoing,sum(n) filter(where kind='hold_forfeit') forfeited
   from movements group by section_id
 ), loan as (
   select q.section_id,sum(l.amount_minor) filter(where coalesce(o.kind,e.kind) in ('opening_balance','loan_disbursed') and l.account in ('loan_receivable','funder_at_risk')) lent,
   -sum(l.amount_minor) filter(where coalesce(o.kind,e.kind)='loan_payment' and l.account in ('loan_receivable','funder_at_risk')) repaid,
   sum(l.amount_minor) filter(where l.account in ('loan_receivable','funder_at_risk')) outstanding,
   -sum(l.amount_minor) filter(where l.account in ('interest_income','loan_writeoff')) profit
   from app.loans q join app.entry_lines l on l.loan_id=q.id join app.entries e on e.id=l.entry_id left join app.entries o on o.id=e.reverses_entry_id where q.book_id=$1 group by q.section_id
 ), deal_entries as (
   select distinct d.section_id,l.entry_id from app.entry_lines l join app.deals d on d.id=l.deal_id where d.book_id=$1
 ), deal_cash as (
   select de.section_id,de.entry_id,sum(l.amount_minor) n from deal_entries de join app.entries e on e.id=de.entry_id
   join app.entry_lines l on l.entry_id=e.id and l.account='cash' where e.reverses_entry_id is null
   and not exists(select 1 from app.entries r where r.reverses_entry_id=e.id) group by de.section_id,de.entry_id
 ), deal_flows as (
   select section_id,sum(greatest(-n,0)) sent,sum(greatest(n,0)) received from deal_cash group by section_id
 ), deal as (
   select d.section_id,sum(l.amount_minor) filter(where l.account in ('ipo_blocked','ipo_shares')) blocked,
   -sum(l.amount_minor) filter(where l.account='deal_profit') profit
   from app.deals d join app.entry_lines l on l.deal_id=d.id where d.book_id=$1 group by d.section_id
 )
 select s.id,s.name,s.heading_id,s.type,s.currency,s.institution,s.holder_name,s.quantity_unit,
 coalesce(person.full_name,s.operator_name) operator_name,
 (select sum(l.native_minor)::text from app.entry_lines l where l.section_id=s.id and l.account in ('cash','on_hold')) native_balance,
 statement.native_minor statement_native,trim_scale(statement.fx_rate)::text statement_rate,
 (select trim_scale(sum(l.quantity))::text from app.entry_lines l where l.section_id=s.id) quantity,
 v.cost,v.est_value,v.valued_on::text valued,coalesce(v.est_value,cash.balance,loan.outstanding,deal.blocked,0)::text amount_minor,
 case when v.section_id is not null then v.deposited when s.type in ('bank','hold','claim','debt','ipo_carry') then coalesce(cash.incoming,0) when s.type='loans' then coalesce(loan.lent,0) else coalesce(df.sent,0) end deposited,
 case when v.section_id is not null then v.withdrawn when s.type in ('bank','hold','claim','debt','ipo_carry') then coalesce(cash.outgoing,0) when s.type='loans' then coalesce(loan.repaid,0) else coalesce(df.received,0) end withdrawn,
 case when v.section_id is not null then v.est_value+v.withdrawn-v.deposited when s.type='loans' then coalesce(loan.profit,0)
 when s.type='deal' then coalesce(deal.profit,0) when s.type='hold' then coalesce(cash.forfeited,0) end profit,
 v.section_id is not null and (statement.id is null or statement.label='estimated' or exists (
   select 1 from app.entry_lines l join app.entries e on e.id=l.entry_id where l.section_id=s.id and l.value_delta<>0
   and e.reverses_entry_id is null and not exists(select 1 from app.entries r where r.reverses_entry_id=e.id)
   and (e.occurred_on,e.seq)>(statement.as_of,statement.position_seq))) estimated,
 ck.as_of::text checked_on,ck.result check_result
 from app.sections s left join app.section_values($1) v on v.section_id=s.id
 left join deal_flows df on df.section_id=s.id
 left join cash on cash.section_id=s.id left join loan on loan.section_id=s.id left join deal on deal.section_id=s.id
 left join app.book_people($1) person on person.member_id=s.operator_member_id
 left join lateral(select f.* from app.valuations f where f.section_id=s.id and f.value_minor is not null and not exists
   (select 1 from app.valuations n where n.supersedes_id=f.id) order by f.as_of desc,f.position_seq desc limit 1) statement on true
 left join lateral(select c.as_of,c.result from app.checks c where c.section_id=s.id order by c.as_of desc,c.checked_at desc,c.id limit 1) ck on true
 where s.book_id=$1 and s.archived_at is null order by s.sort_order,s.name,s.id`,[book])).rows;
}

import "server-only";
import type {Connection} from "./db";
import {paymentStatus} from "@/domain/money/engine.mjs";

export async function scheduledLoans(db:Connection,managedOnly:boolean,book?:string){
 const scope=managedOnly?"and m.user_id=app.current_user_id() and app.can_write(l.book_id) ":"";
 const {rows}=await db.query(`select l.id,l.book_id,l.status,l.reminder_days,l.reminders_on,m.user_id manager,p.linked_user_id borrower,
   app.book_today(l.book_id)::text today,t.effective_on::text effective,t.base_principal_minor,t.interest_basis,t.style,t.emi_method,t.rate_ppm,
   t.fixed_interest_minor,t.term_months,t.due_on::text due,
   coalesce((select jsonb_agg(jsonb_build_object('on',e.occurred_on,'principal',e.principal_minor::text,'interest',e.interest_minor::text))
    from app.loan_events e where e.loan_id=l.id and e.kind='payment' and e.occurred_on>=t.effective_on
    and not exists(select 1 from app.loan_events r where r.reverses_id=e.id)),'[]') payments,
   coalesce((select jsonb_agg(jsonb_build_object('on',w.due_on,'component',w.component)) from app.loan_waivers w where w.loan_id=l.id),'[]') waivers
   from app.loans l join lateral(select * from app.loan_terms where loan_id=l.id order by version desc limit 1)t on true
   join app.book_members m on m.id=l.manager_member_id join app.parties p on p.id=l.borrower_party_id
   where exists(select 1 from app.books b where b.id=l.book_id and b.archived_at is null) and l.status in ('active','principal_only') ${scope} and ($1::uuid is null or l.book_id=$1) order by l.book_id,l.id`,[book??null]);
 return rows.map(l=>({...l,state:paymentStatus({principal:BigInt(l.base_principal_minor),effectiveOn:l.effective,basis:l.interest_basis,
  style:l.style,method:l.emi_method,ratePpm:l.rate_ppm,fixed:BigInt(l.fixed_interest_minor??0),termMonths:l.term_months,
  dueOn:l.due,principalOnly:l.status==="principal_only"},l.payments.map((e:{on:string;principal:string;interest:string})=>({
   on:e.on,principal:BigInt(e.principal),interest:BigInt(e.interest)})),l.waivers,l.today)}));
}

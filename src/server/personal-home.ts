import "server-only";
import type {Connection} from "./db";
import {scheduledLoans} from "./scheduled-loans";
import {activeLoanEvents,outstandingPrincipal} from "@/domain/money/borrowed";
import type {BorrowedLoan} from "@/ui/shared-loans";

// Unreviewed linked offers have their own review screens. A paired move has one actionable draft.
export const ordinaryDraft="c.status='draft' and c.source<>'linked' and c.type<>'section.move.personal' and c.actor_id=app.current_user_id() and c.preview_hash is not null and coalesce(c.source_key,'') not like 'reviewed:%'";

export async function personalHome(db:Connection,borrowed:BorrowedLoan[]){
 const {rows:books}=await db.query(`select b.id,b.name,b.kind,b.currency,cr.decimals,t.total_value,t.free_cash,t.lent_out,
   coalesce(c.capital,0) capital,coalesce(c.owed_to_member,0) reimbursement
   from app.book_members m join app.books b on b.id=m.book_id join app.currencies cr on cr.code=b.currency
   cross join lateral app.book_totals(b.id) t
   left join lateral app.member_capital(b.id) c on c.member_id=m.id
   where m.user_id=app.current_user_id() and m.status='active' and b.archived_at is null order by b.name,b.id`);
 const currencies=(await db.query("select code,decimals from app.currencies order by code")).rows;
 const totals=currencies.map(({code,decimals})=>{
  const owned=books.filter(b=>b.currency===code);
  const debts=borrowed.filter(l=>l.currency===code);
  const capital=owned.filter(b=>b.kind==="partnership").reduce((n,b)=>n+BigInt(b.capital),0n);
  const receivable=owned.reduce((n,b)=>n+BigInt(b.reimbursement)+(b.kind==="personal"?BigInt(b.lent_out):0n),0n);
  const payable=debts.reduce((n,l)=>n+outstandingPrincipal(activeLoanEvents(l.events)),0n);
  return {currency:code,decimals,capital:String(capital),receivable:String(receivable),payable:String(payable),used:owned.length>0||payable!==0n};
 }).filter(c=>c.used);
 const {rows:claims}=await db.query(`select i.id,i.book_id,i.kind,app.public_profile(i.claimed_by)->>'username' claimant
   from app.invitations i join app.books b on b.id=i.book_id where b.archived_at is null and i.status='claimed' and i.expires_at>now()
   and app.can_write(b.id) and (app.is_admin(b.id) or i.created_by=app.current_user_id()) order by i.created_at,i.id`);
 const {rows:attention}=await db.query(`with mine as materialized (
   select m.book_id,m.id member_id from app.book_members m join app.books b on b.id=m.book_id
   where m.user_id=app.current_user_id() and m.status='active' and b.archived_at is null and app.can_write(b.id)
 ), tasks as (
   select c.book_id,'draft' kind from app.commands c join mine using(book_id) where ${ordinaryDraft}
   union all select a.book_id,'vote' from app.approvals a join app.approval_votes v on v.approval_id=a.id
    join mine on mine.member_id=v.member_id where a.status='pending' and v.decision='pending'
   union all select l.book_id,'report' from app.loan_reports r join app.loans l on l.id=r.loan_id
    join mine on mine.member_id=l.manager_member_id where r.status='pending' and r.reported_by<>app.current_user_id()
   union all select i.book_id,'issue' from app.issues i join mine on mine.member_id=i.owner_member_id where i.status='open' and i.kind<>'overdue'
   union all select s.book_id,'allocation' from app.split_choices s join mine on mine.member_id=s.member_id where s.choice is null and s.amount_minor>0
   union all select c.book_id,case when c.type='linked.deal_event' then 'dealOffer' else 'loanOffer' end
    from app.commands c join mine using(book_id) where c.actor_id=app.current_user_id() and c.source='linked' and c.status='draft' and not c.copy_declined
    and exists(select 1 from app.my_linked_parties() lp where lp.target=c.book_id and lp.party_id::text=split_part(c.source_key,':',1))
    and not exists(select 1 from app.commands review where review.book_id=c.book_id and review.source_key='reviewed:'||c.id and review.status<>'draft')
 ) select book_id,kind,count(*)::int count from tasks group by book_id,kind order by book_id,kind`);
 const overdue=new Map<string,number>();
 for(const loan of await scheduledLoans(db,true))if(loan.state.overdue)overdue.set(loan.book_id,(overdue.get(loan.book_id)??0)+1);
 for(const [book_id,count] of overdue)attention.push({book_id,kind:"overdue",count});
 return {cards:books.filter(b=>b.kind==="partnership").map(({id,name,currency,decimals,total_value,free_cash,capital})=>({id,name,currency,decimals,total_value,free_cash,capital})),totals,attention,claims};
}

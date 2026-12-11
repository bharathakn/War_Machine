import "server-only";
import type {Connection} from "./db";
import type {Payload} from "@/contracts/commands";
import type {DealFact} from "./deals";
import type {Line} from "@/domain/commands/recipes";

export async function offerCopies(db:Connection,id:string,type:string,p:Payload,effects:Line[],deal?:DealFact){
 const offer=(party:string,kind:string,facts:Record<string,unknown>)=>db.query("select app.offer_linked_draft($1,$2,$3,$4,$5)",[party,crypto.randomUUID(),kind,JSON.stringify({on:p.occurredOn,...facts}),id]);
 if(deal){
  const {rows:sides}=await db.query("select s.id,s.party_id,s.name,d.name as deal_name,r.name as round_name,c.deal_event_order from app.commands c cross join app.deal_sides s join app.deals d on d.id=s.deal_id join app.deal_rounds r on r.deal_id=d.id and r.id=$2 where c.id=$3 and s.deal_id=$1 and d.mirror_of_side is null order by s.position",[deal.deal,p.round,id]);
  for(const s of sides.filter(s=>s.party_id))await offer(s.party_id,"linked.deal_event",{type,order:s.deal_event_order,deal:deal.deal,round:p.round,dealName:s.deal_name,roundName:s.round_name,mine:s.id,from:sides.find(s=>s.id===p.fromSide)?.name,to:sides.find(s=>s.id===p.toSide)?.name,amountMinor:p.amountMinor,principalMinor:p.principalMinor,profitMinor:p.profitMinor,shares:p.shares,costMinor:deal.cost??p.costMinor,feeMinor:p.feeMinor,grossMinor:p.grossMinor,revision:deal.revision?.number,outcome:p.outcome,share:deal.outcome?.find(o=>o.id===s.id)?.share});return;
 }
 if(!["loan.give","setup.opening_loan","loan.record_payment","loan.pay_funder","loan.record_recovery"].includes(type))return;
 const {rows:funds}=await db.query("select f.id,f.party_id,f.principal_minor,f.route,b.display_name as borrower from app.loan_funders f join app.loans l on f.loan_id=l.id join app.parties b on b.id=l.borrower_party_id where f.loan_id=$1 and not f.is_self and f.party_id is not null",[p.loan??id]);
 for(const f of funds){
  const basic={loan:p.loan??id,borrower:f.borrower};
  if(type==="loan.give"||type==="setup.opening_loan")await offer(f.party_id,"linked.loan_funding",{...basic,type,amountMinor:f.principal_minor});
  else if(type==="loan.pay_funder"&&p.funder===f.id)await offer(f.party_id,"linked.loan_share",{...basic,type:"loan.record_payment",amountMinor:p.amountMinor});
  else if(type==="loan.record_payment"&&f.route==="direct"){
   const principal=effects.filter(l=>l.funder_id===f.id&&l.account==="funder_at_risk").reduce((n,l)=>n+BigInt(l.amount_minor),0n);
   const {rows:share}=await db.query("select id,interest_share_ppm from app.loan_funders where loan_id=$1 order by position",[p.loan]);
   const {allocate}=await import("@/domain/money/engine.mjs");
   const interest=allocate(BigInt(p.interestMinor),share.map(s=>BigInt(s.interest_share_ppm)))[share.findIndex(s=>s.id===f.id)];
   if(principal+interest>0n)await offer(f.party_id,"linked.loan_share",{...basic,type:"loan.record_payment",amountMinor:String(principal+interest),principalMinor:String(principal),interestMinor:String(interest)});
  }
 }
}

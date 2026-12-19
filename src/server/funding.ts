import "server-only";
import {createHash} from "node:crypto";
import type {Connection} from "./db";
import {HttpError} from "./http";
import type {Line,Recipe} from "@/domain/commands/recipes";
import type {Payload} from "@/contracts/commands";
import {allocate} from "@/domain/money/engine.mjs";
import {z} from "zod";

const spec=z.array(z.strictObject({party:z.uuid(),principal:z.string().regex(/^[1-9]\d{0,15}$/),share:z.number().int().min(0).max(1000000),route:z.enum(["through_lender","direct"])})).min(1).max(20);
function stableId(key:string){
 const hex=createHash("sha256").update(key).digest("hex");
 return [hex.slice(0,8),hex.slice(8,12),"8"+hex.slice(13,16),"8"+hex.slice(17,20),hex.slice(20,32)].join("-");
}
export function contributions(id:string,p:Payload){
 const list=p.funding?spec.parse(JSON.parse(p.funding)):[];
 if(new Set(list.map(f=>f.party)).size!==list.length)throw new HttpError(422,"DUPLICATE_FUNDER");
 const principal=BigInt(p.amountMinor)-list.reduce((sum,f)=>sum+BigInt(f.principal),0n);
 const share=1000000-list.reduce((sum,f)=>sum+f.share,0);
 if(principal<0n||share<0)throw new HttpError(422,"FUNDING_EXCEEDS_TOTAL");
 return [{id:stableId(id+":self"),party:null,principal:String(principal),share,route:"through_lender"},...list.map((f,i)=>({...f,id:stableId(id+":"+i)}))];
}
export async function saveFunding(db:Connection,id:string,book:string,p:Payload){
 for(const [i,f] of contributions(id,p).entries()){
  await db.query("insert into app.loan_funders(id,book_id,loan_id,is_self,party_id,principal_minor,interest_share_ppm,route,position) values($1,$2,$3,$4,$5,$6,$7,$8,$9)",[f.id,book,id,!f.party,f.party,f.principal,f.share,f.route,i+1]);
  if(f.party)await db.query("insert into app.purposes(book_id,kind,name,held_key) select $1,'held','Held for '||left(display_name,30)||' · '||left($3::text,8),'funder:'||$3::text from app.parties where book_id=$1 and id=$2",[book,f.party,f.id]);
 }
}
export async function fundingRecipe(db:Connection,book:string,id:string,type:string,p:Payload,outstanding:bigint):Promise<Recipe|undefined>{
 const lines:Line[]=[];
 const add=(account:string,n:bigint,d:Partial<Line>={})=>{if(n)lines.push({...d,account,amount_minor:String(n)});};
 const cash=(n:bigint,purpose=p.purpose)=>add("cash",n,{section_id:p.bank,purpose_id:purpose});
 const loan=p.loan??id;
 const receivable=(n:bigint)=>add("loan_receivable",n,{loan_id:loan});
 const balance=(account:string,n:bigint,funder:string)=>add(account,n,{loan_id:loan,funder_id:funder});
 if(type==="loan.give"||type==="setup.opening_loan"){
  if(!p.funding)return;
  const funds=contributions(id,p);
  const cofunders=funds.slice(1).map(f=>f.party);
  if(cofunders.length&&(await db.query("select id from app.parties where book_id=$1 and id=any($2::uuid[]) and archived_at is null",[book,cofunders])).rowCount!==cofunders.length)
   throw new HttpError(422,"CO_FUNDER_UNAVAILABLE");
  receivable(BigInt(p.amountMinor));
  let paid=BigInt(funds[0].principal);
  for(const f of funds.slice(1)){
   const principal=BigInt(f.principal);
   if(f.route==="through_lender"&&type==="loan.give"){paid+=principal;cash(principal);}
   balance("funder_at_risk",-principal,f.id);
  }
  if(type==="loan.give")cash(-paid);else add("opening_difference",-BigInt(funds[0].principal));
  return {kind:type==="loan.give"?"loan_disbursed":"opening_balance",lines};
 }
 if(!p.loan)return;
 const {rows:funds}=await db.query(`select f.id,f.is_self,f.route,f.interest_share_ppm,p.id as held,coalesce(-b.amount,0)::text as risk,coalesce(-b.payable,0)::text payable
 from app.loan_funders f left join app.purposes p on p.book_id=f.book_id and p.held_key='funder:'||f.id
 left join lateral(select sum(balance) filter(where account='funder_at_risk') amount,sum(balance) filter(where account='funder_payable') payable from app.balances($1,$3) where funder_id=f.id)b on true
 where f.book_id=$1 and f.loan_id=$2 order by f.position`,[book,loan,p.occurredOn]);
 if(type==="loan.pay_funder"){
  const f=funds.find(f=>f.id===p.funder&&!f.is_self),n=BigInt(p.amountMinor);
  if(!f?.held||n>BigInt(f.payable))throw new HttpError(422,"EXCEEDS_FUNDER_PAYABLE");
  balance("funder_payable",n,f.id);cash(-n,f.held);return {kind:"loan_funder_paid",lines};
 }
 if(type==="loan.record_recovery"){
  const {rows:losses}=await db.query(`select l.funder_id,sum(l.amount_minor)::text amount from app.entry_lines l join app.entries e on e.id=l.entry_id where l.book_id=$1 and l.loan_id=$2 and e.occurred_on<=$3
    and not exists(select 1 from app.entries rev where rev.reverses_entry_id=e.id)
    and ((e.kind in ('loan_write_off','loan_recovery') and l.account='loan_writeoff') or (e.kind='loan_write_off' and l.account='funder_at_risk') or (e.kind='loan_recovery' and l.account='funder_payable'))
    group by l.funder_id`,[book,loan,p.occurredOn]);
  const weights=funds.map(f=>BigInt(losses.find(r=>(r.funder_id??null)===(f.is_self?null:f.id))?.amount??0));
  const sum=weights.reduce((a,b)=>a+b,0n),n=BigInt(p.amountMinor);
  if(n>sum||weights.some(w=>w<0n))throw new HttpError(422,"EXCEEDS_WRITE_OFF");
  const recovered=allocate(n,weights);
  funds.forEach((f,i)=>{if(f.is_self){cash(recovered[i]);add("loan_writeoff",-recovered[i],{loan_id:loan});}else{cash(recovered[i],f.held);balance("funder_payable",-recovered[i],f.id);}});
  return {kind:"loan_recovery",lines};
 }
 if(funds.length<2)return;
 const risk=funds.map(f=>BigInt(f.risk));
 const self=funds.findIndex(f=>f.is_self);
 risk[self]=outstanding-risk.reduce((a,b)=>a+b,0n);
 if(risk.some(n=>n<0n))throw new HttpError(422,"INVALID_AT_RISK");
 if(type==="loan.record_payment"){
  const principal=BigInt(p.principalMinor),interest=BigInt(p.interestMinor);
  if(principal>outstanding||principal+interest===0n)throw new HttpError(422,"INVALID_PAYMENT");
  const parts=principal?allocate(principal,risk):funds.map(()=>0n),interests=allocate(interest,funds.map(f=>BigInt(f.interest_share_ppm)));
  receivable(-principal);
  funds.forEach((f,i)=>{
   if(f.is_self){cash(parts[i]+interests[i]);add("interest_income",-interests[i],{loan_id:loan});}
   else{
    balance("funder_at_risk",parts[i],f.id);
    if(f.route==="through_lender"){cash(parts[i]+interests[i],f.held);balance("funder_payable",-parts[i]-interests[i],f.id);}
   }
  });
  return {kind:"loan_payment",lines};
 }
 if(type==="loan.declare_default"||type==="loan.close"&&p.closeMode==="write_off"){
  receivable(-outstanding);
  funds.forEach((f,i)=>f.is_self?add("loan_writeoff",risk[i],{loan_id:loan}):balance("funder_at_risk",risk[i],f.id));
  return {kind:"loan_write_off",lines};
 }
}

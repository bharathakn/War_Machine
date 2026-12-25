import "server-only";
import type {Connection} from "./db";
import type {Payload} from "@/contracts/commands";
import {commands} from "@/contracts/commands";
import {derive,type Recipe,type Line} from "@/domain/commands/recipes";
import {parsePayload} from "@/domain/commands/parse";
import {correctionRecipe,correctable} from "./corrections";
import {dealRecipe,recordDeal,type DealFact} from "./deals";
import {applyCurrency,checkNativeBalances} from "./fx";
import {physicalQuantity,checkQuantityHistory} from "./physical";
import {payTo} from "./payment-methods";
import {offerCopies} from "./linked";
import {fundingRecipe} from "./funding";
import {reopenPlan,postReopen,type ReopenPlan} from "./reopen";
import {createLoan,changeTerms} from "./loans";
import {payoutSplit} from "./payouts";
import {calculateSplit} from "./profit";
import {ipoBanks} from "./ipo-banks";
import {availableCash} from "@/domain/money/ipo-banks";
import {HttpError} from "./http";

type Split=Awaited<ReturnType<typeof calculateSplit>>;
async function preview(db:Connection,book:string,id:string,type:string,p:Payload){
 const {rows:[b]}=await db.query("select start_date::text,(select max(to_on)::text from app.profit_splits where book_id=$1 and status='locked') as locked,app.book_today(id)::text as today from app.books where id=$1",[book]);
 if(!b?.start_date)throw new HttpError(422,"START_DATE_REQUIRED");
 if(type==="loan.give"&&p.occurredOn<b.start_date)throw new HttpError(422,"LOAN_PREDATES_BOOK_USE_OPENING_LOAN_PRINCIPAL");
 if(type==="loan.give"&&p.occurredOn>b.today)throw new HttpError(422,"LENDING_DATE_CANNOT_BE_IN_THE_FUTURE");
 if(p.originalOn&&p.originalOn>p.occurredOn)throw new HttpError(422,"ORIGINAL_LENDING_DATE_MUST_BE_ON_OR_BEFORE_OPENING");
 if(p.occurredOn<b.start_date || p.occurredOn>b.today)throw new HttpError(422,"DATE_OUTSIDE_BOOK");
 if(p.fromOn&&p.fromOn<b.start_date)throw new HttpError(422,"DATE_OUTSIDE_BOOK");
 if(type.startsWith("setup.opening") && p.occurredOn!==b.start_date)throw new HttpError(422,"USE_START_DATE");
 if(type==="setup.classify_difference"){
  const {rows:[t]}=await db.query("select opening_difference from app.book_totals($1)",[book]);
  const gap=BigInt(t.opening_difference);
  if(!gap||p.direction!==(gap>0n?"profit":"loss")||BigInt(p.amountMinor)>(gap<0n?-gap:gap))
   throw new HttpError(422,"CHECK_THE_DIRECTION_AND_REMAINING_OPENING_DIFFERENCE");
 }
 if(p.borrower&&!(await db.query("select 1 from app.parties where book_id=$1 and id=$2 and archived_at is null",[book,p.borrower])).rowCount)
  throw new HttpError(422,"BORROWER_UNAVAILABLE");
 if(p.loansSection&&!(await db.query("select 1 from app.sections where book_id=$1 and id=$2 and type='loans' and archived_at is null",[book,p.loansSection])).rowCount)
  throw new HttpError(422,"LOAN_SECTION_UNAVAILABLE");
 if(p.debt||p.claim||p.ipoCarry){
  const section=p.debt||p.claim||p.ipoCarry;
  const kind=p.debt?"debt":p.claim?"claim":"ipo_carry";
  const {rows:[valid]}=await db.query(`select s.id from app.sections s join app.books b on b.id=s.book_id
   join app.sections bank on bank.book_id=s.book_id and bank.type='bank' and bank.currency=b.currency and bank.archived_at is null
   where s.book_id=$1 and s.id=$2 and s.type=$3 and s.archived_at is null and bank.id=$4`,[book,section,kind,p.bank]);
  if(!valid)throw new HttpError(422,"CHOOSE_AN_ACTIVE_ACCOUNT_IN_BOOK_CURRENCY");
  if(type!=="debt.draw"){
   const {rows:[available]}=await db.query(`with daily as (
     select greatest(e.occurred_on,$3::date) as effective_date,sum(l.amount_minor) as change
     from app.entry_lines l join app.entries e on l.entry_id=e.id where l.book_id=$1 and l.section_id=$2 and l.account=$4
     group by 1 union all select $3::date,0
    ) select min(balance) amount from (select sum(change) over(order by effective_date)*$5::int balance from daily) running`,
    [book,section,p.occurredOn,p.debt?"external_debt":p.claim?"opening_claim":"opening_ipo",p.debt?-1:1]);
   if(BigInt(p.amountMinor)>BigInt(available.amount))throw new HttpError(422,"EXCEEDS_OUTSTANDING_BALANCE");
  }
 }
 if(type==="money.transfer"){
  if(p.bank===p.otherBank)throw new HttpError(422,"CHOOSE_TWO_DIFFERENT_ACCOUNTS");
  const banks=await db.query("select id from app.sections where book_id=$1 and id=any($2::uuid[]) and type='bank' and archived_at is null",[book,[p.bank,p.otherBank]]);
  if(banks.rowCount!==2)throw new HttpError(422,"BANK_ACCOUNT_UNAVAILABLE");
 }
 let selectedPayment;
 if(p.paymentMethod){
  const {rows:[member]}=await db.query("select app.my_member_id($1) id",[book]);
  if(member.id!==p.member)throw new HttpError(403,"ONLY_LENDING_PARTNER");
  selectedPayment=await payTo(db,p.paymentMethod);
 }
 let outstanding=0n;
 if(p.loan){
  const {rows:[l]}=await db.query("select status,disbursed_on::text,manager_member_id=app.my_member_id(book_id) manager from app.loans where id=$1 and book_id=$2 and archived_at is null",[p.loan,book]);
  if(!l || !["loan.record_recovery","loan.pay_funder","loan.reopen"].includes(type)&&!["active","principal_only"].includes(l.status) || p.occurredOn<l.disbursed_on)throw new HttpError(422,"LOAN_UNAVAILABLE");
  if(!["loan.record_payment","loan.record_recovery"].includes(type) && !l.manager && !(type==="loan.change_manager"&&(await db.query("select app.book_role($1) role",[book])).rows[0].role==="admin"))throw new HttpError(403,"ONLY_LENDING_PARTNER");
  if(l.status==="principal_only"&&BigInt(p.interestMinor??0)>0n)throw new HttpError(422,"PRINCIPAL_ONLY");
  const {rows:[balances]}=await db.query("select coalesce(sum(balance),0) n from app.balances($1,$3) where loan_id=$2 and account='loan_receivable'",[book,p.loan,p.occurredOn]);
  outstanding=BigInt(balances.n);

 }
 if(p.report){
  const {rows:[report]}=await db.query("select amount_minor,paid_on::text from app.loan_reports where id=$1 and book_id=$2 and loan_id=$3 and status='pending' and reported_by<>app.current_user_id()",[p.report,book,p.loan]);
  if(!report||report.paid_on!==p.occurredOn||BigInt(report.amount_minor)!==BigInt(p.principalMinor)+BigInt(p.interestMinor))throw new HttpError(422,"REPORT_MISMATCH");
 }
 let second:{kind:string,lines:Line[]}|undefined;
 let recipe:Recipe, split:Split|undefined,deal:DealFact|undefined;
 let originalDate:string|undefined;
 let reopen:ReopenPlan|undefined;
 if(type==="asset.correct_value"){
  const {rows:[val]}=await db.query("select id,section_id,quantity,as_of::text from app.valuations v where id=$1 and book_id=$2 and not exists(select 1 from app.valuations n where n.supersedes_id=v.id)",[p.valuation,book]);
  if(!val||(p.valueAction==="replace")!==(p.valueMinor!==undefined))throw new HttpError(422,"INVALID_VALUATION_CORRECTION");
  originalDate=val.as_of;
  recipe={kind:"valuation",lines:[],values:[{section_id:val.section_id,as_of:p.occurredOn,value_minor:p.valueMinor??null,supersedes_id:val.id,...(p.valueMinor!==undefined&&val.quantity?{quantity:val.quantity}:{})}]};
 }else if(type==="loan.reopen"){
  reopen=await reopenPlan(db,book,p);
  originalDate=reopen.postings.map(row=>row.on).sort()[0];
  recipe={kind:"loan.reopen",lines:[]};
 }else if(type==="profit.split"){
   split=await calculateSplit(db,book,p);
   const lines:Line[]=[{account:"profit_allocated",amount_minor:split.amount},...split.members.map(m=>({account:"capital_allocation",amount_minor:String(-BigInt(m.amount)),member_id:m.id}))];
   recipe={kind:"profit_split",lines:lines.filter(l=>BigInt(l.amount_minor)!==0n),approval:"profit_split"};
 } else if(type.startsWith("entry.")){
  const change=await correctionRecipe(db,book,type,p);recipe=change;second=change.second;
 } else if(type.startsWith("deal.")){const d=await dealRecipe(db,book,id,type,p);recipe=d.recipe;deal=d.fact;originalDate=deal.revision?.originalOn;} else if(["loan.change_manager","loan.change_terms","loan.waive_due"].includes(type))recipe={kind:type,lines:[]};
 else recipe=await fundingRecipe(db,book,id,type,p,outstanding)??derive(type,p,id,outstanding);
 if(!type.startsWith("entry."))await applyCurrency(db,book,type,p,recipe);
 if(type==="money.transfer"&&(p.differenceKind||p.differenceMinor)){
  const local=recipe.lines.filter(l=>!l.native_currency);
  if(local.length!==1||!p.differenceKind||!p.differenceMinor)throw new HttpError(422,"CONVERSION_DIFFERENCE_REQUIRES_ONE_BOOK_CURRENCY_BANK");
  const charge=p.differenceKind==="charge";
  const difference=BigInt(p.differenceMinor)*(charge?-1n:1n);
  if((BigInt(local[0].amount_minor)+difference)*BigInt(local[0].amount_minor)<=0n)throw new HttpError(422,"INVALID_NET_TRANSFER");
  second={kind:charge?"charge":"other_income",lines:[{...local[0],amount_minor:String(difference)},{account:charge?"spending":"other_income",amount_minor:String(-difference)}]};
 }
 await physicalQuantity(db,book,type,p,recipe);
 const locked=!!b.locked && (p.occurredOn<=b.locked||!!originalDate&&originalDate<=b.locked);
 const effects=recipe.lines.map(l=>({...l,kind:recipe.kind,occurred_on:p.occurredOn}));
 if(reopen)for(const row of reopen.postings)effects.push(...row.lines.map(l=>({...l,kind:row.kind,occurred_on:row.on})));
 if(second)effects.push(...second.lines.map(l=>({...l,kind:second.kind,occurred_on:p.occurredOn})));
 await checkQuantityHistory(db,effects);
 await checkNativeBalances(db,book,effects);
 const sections=[...new Set([...effects.map(l=>l.section_id),...(recipe.values??[]).map(v=>v.section_id)].filter(Boolean))];
 if(sections.length&&(await db.query("select id from app.sections where id=any($1::uuid[]) and book_id=$2 and archived_at is null",[sections,book])).rowCount!==sections.length)throw new HttpError(422,"SECTION_UNAVAILABLE");
 const bankIds=[...new Set(effects.filter(l=>l.account==="cash").map(l=>l.section_id!))];
 const balances=bankIds.length?(await db.query("select section_id, purpose_id, sum(balance)::text balance from app.balances($1,$2) where account='cash' and section_id=any($3::uuid[]) group by section_id,purpose_id order by section_id,purpose_id",[book,p.occurredOn,bankIds])).rows:[];
 const cashChanges=new Map<string,{section:string,purpose:string|undefined,amount:bigint}>();
 for(const l of effects.filter(l=>l.account==="cash")){
  const key=l.section_id+":"+(l.purpose_id??"");
  const change=cashChanges.get(key)??{section:l.section_id!,purpose:l.purpose_id,amount:0n};
  change.amount+=BigInt(l.amount_minor);cashChanges.set(key,change);
 }
 // Check net changes, including both legs when a transfer is amended.
 if(type==="debt.repay"||effects.some(l=>l.kind==="transfer")){
  const available=await ipoBanks(db,book,p.occurredOn);
  for(const change of cashChanges.values()){
   if(change.purpose||change.amount>=0n)continue;
   const bank=available.find(b=>b.id===change.section);
   if(bank&&-change.amount>availableCash(bank))throw new HttpError(422,"INSUFFICIENT_AVAILABLE_BALANCE_FOR_THIS_TRANSFER_DATE");
  }
 }
 const after=[...cashChanges.values()].map(v=>{
  const current=balances.find(r=>r.section_id===v.section&&(r.purpose_id??null)===(v.purpose??null));
  const amount=BigInt(current?.balance??0)+v.amount;
  if(v.purpose&&amount<0n)throw new HttpError(422,"PURPOSE_INSUFFICIENT");
  return {section:v.section,purpose:v.purpose,balance:String(amount)};
 });
 if(type==="asset.withdraw"){
  const {rows:[v]}=await db.query("select cost from app.section_values($1,$2) where section_id=$3",[book,p.occurredOn,p.asset]);
  if(!v || BigInt(p.principalMinor)>BigInt(v.cost))throw new HttpError(422,"EXCEEDS_REMAINING_COST");
 }
 const allocation=await payoutSplit(db,book,id,p,effects);
 return {allocation,title:commands[type].label,kind:recipe.kind,effects,values:recipe.values??[],approval:recipe.approval??(locked?"locked_change":null),locked,after,split,deal,reopen,selectedPayment,secondKind:second?.kind,outstanding:String(outstanding),details:p};
}
type Preview=Awaited<ReturnType<typeof preview>>;
export async function makeDraft(db:Connection,user:string,book:string,id:string,type:string,raw:unknown,importRow?:string,linkedId?:string,mirror=false){
 // Resolve the first loan section under the book lock, in the draft transaction.
 if((type==="loan.give"||type==="setup.opening_loan")&&raw&&typeof raw==="object"&&"loansSection" in raw&&raw.loansSection==="auto"){
  await db.query("select app.lock_book($1)",[book]);
  const sections=await db.query("select id from app.sections where book_id=$1 and type='loans' and archived_at is null and currency=(select currency from app.books where id=$1)",[book]);
  if(sections.rows.length>1)throw new HttpError(409,"REFRESH_AND_SELECT_A_LOAN_SECTION");
  const section=sections.rows[0]??(await db.query("insert into app.sections(book_id,type,name,currency) select id,'loans','Loans',currency from app.books where id=$1 returning id",[book])).rows[0];
  raw={...raw,loansSection:section.id};
 }
 const p=parsePayload(type,raw);
 if(importRow&&linkedId)throw new HttpError(422,"INVALID_SOURCE");
 const sourceKey=importRow?"import:"+importRow:linkedId?"reviewed:"+linkedId:null;
 await db.query("select app.lock_book($1)",[book]);
 const {rows:[old]}=await db.query("select id,type,actor_id,status,source_key,preview,preview_hash,payload=$2::jsonb same from app.commands where book_id=$1 and id=$3",[book,JSON.stringify(p),id]);
 if(old){
  if(old.actor_id!==user||old.type!==type||old.source_key!==sourceKey)throw new HttpError(409,"ID_REUSED");
  if(old.same)return old;
  if(!mirror||old.status!=="draft")throw new HttpError(409,"ID_REUSED");
  const v=await preview(db,book,id,type,p);
  return (await db.query("update app.commands set payload=$2,preview=$3 where id=$1 returning id,status,preview,preview_hash",[id,JSON.stringify(p),JSON.stringify(v)])).rows[0];
 }
 if(type.startsWith("deal.")&&!mirror && (await db.query("select 1 from app.deal_rounds r join app.deals d on d.id=r.deal_id where r.id=$1 and d.mirror_of_side is not null",[p.round])).rowCount)
  throw new HttpError(422,"USE_SOURCE_EVENT_OFFER");
 if(type.startsWith("entry.")){
  const entry=await correctable(db,book,p.entry);
  const {rows:[access]}=await db.query("select app.book_role($1) as role",[book]);
  if(entry.recorded_by!==user&&access.role!=="admin")throw new HttpError(403,"ONLY_AUTHOR_OR_ADMIN");
  if(p.correction&&!(await db.query("select 1 from app.corrections where id=$1 and book_id=$2 and entry_id=$3 and status='proposed' and action=$4 and (action<>'amend' or replacement->>'amountMinor'=$5)",[p.correction,book,p.entry,type.slice(6),p.amountMinor??null])).rowCount)throw new HttpError(409,"CORRECTION_UNAVAILABLE");
 }
 if(linkedId){
  const {rows:[offer]}=await db.query("select type,payload from app.commands where id=$1 and book_id=$2 and actor_id=$3 and source='linked' and status='draft'",[linkedId,book,user]);
  if(offer?.type==="linked.deal_event"&&!mirror)throw new HttpError(422,"USE_MATCHING_DEAL_PREVIEW");
  if(!offer||offer.payload.type!==type||offer.payload.on!==p.occurredOn)throw new HttpError(409,"LINKED_DRAFT_UNAVAILABLE");
  if(offer.type!=="linked.deal_event"&&BigInt(offer.payload.amountMinor)!==(type==="loan.record_payment"?BigInt(p.principalMinor)+BigInt(p.interestMinor):BigInt(p.amountMinor)))throw new HttpError(422,"AMOUNT_MISMATCH");
 }
 if(importRow){
  const {rows:[r]}=await db.query("select occurred_on::text,amount_minor,command_id,parsed->>'kind' kind from app.import_rows where id=$1 and book_id=$2",[importRow,book]);
  if(!r||r.kind!=="review"||r.occurred_on!==p.occurredOn||r.command_id&&r.command_id!==id)throw new HttpError(409,"IMPORT_ROW_UNAVAILABLE");
 }
 const v=await preview(db,book,id,type,p);
 const {rows:[saved]}=await db.query("insert into app.commands(id,book_id,actor_id,type,payload,source,preview,source_key) values($1,$2,$3,$4,$5,$7,$6,$8) returning id,status,preview,preview_hash",[id,book,user,type,JSON.stringify(p),JSON.stringify(v),importRow?"import":"form",sourceKey]);
 if(importRow)await db.query("update app.import_rows set command_id=$2 where id=$1",[importRow,id]);
 return saved;
}
async function saveSplit(db:Connection,book:string,id:string,p:Payload,s:Split) {
 await db.query("insert into app.profit_splits(id,book_id,command_id,from_on,to_on,basis,method,as_of_seq,realised_minor,earlier_minor,carried_before,carried_after,amount_minor,algorithm,calculation) select $1,$2,$1,$3,$4,$5,$6,ledger_seq,$7,$8,$9,$10,$11,1,$12 from app.books where id=$2",[id,book,p.fromOn,p.occurredOn,p.planBasis,p.splitMethod,s.realised,s.earlier,s.carried,s.carriedAfter,s.amount,JSON.stringify(s)]);
 for(const m of s.members)await db.query("insert into app.profit_split_shares(split_id,member_id,book_id,weight,gain_minor,amount_minor,capital_after,units_after) values($1,$2,$3,$4,$5,$6,$7,$8)",[id,m.id,book,m.weight,m.gain,m.amount,m.capitalAfter,m.unitsAfter]);
}
async function post(db:Connection,book:string,id:string,type:string,p:Payload,v:Preview,approval:string|null){
 const newLoan=type==="loan.give"||type==="setup.opening_loan";
 if(newLoan){await createLoan(db,book,id,p);if(v.selectedPayment)await db.query("update app.loans set pay_to=$2 where id=$1",[id,v.selectedPayment]);}
 let entry:string|null=v.reopen?await postReopen(db,book,id,p,v.reopen,approval):null;
 const kinds=v.secondKind?[v.kind,v.secondKind]:[v.kind];
 for(const kind of kinds){
  const effects=v.effects.filter(l=>l.kind===kind);
  if(!effects.length)continue;
  const headline=effects.reduce((a,l)=>a+(BigInt(l.amount_minor)>0n?BigInt(l.amount_minor):0n),0n);
  const reverse=kind==="reversal"?p.entry:null,replace=p.entry&&!reverse?p.entry:null;
  const {rows:[row]}=await db.query("insert into app.entries(book_id,kind,occurred_on,amount_minor,command_id,approval_id,note,verification,reverses_entry_id,replaces_entry_id,reason,link_id,payout_split_id) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id",[book,kind,p.occurredOn,headline,id,approval,p.note,p.verification??"none",reverse,replace,p.entry?p.note:null,type==="money.transfer"&&v.secondKind?id:null,v.allocation]);entry=row.id;
  if(v.deal&&type==="deal.apply")await recordDeal(db,book,id,type,p,v.deal,entry);
  for(const [i,l] of effects.entries())await db.query("insert into app.entry_lines(book_id,entry_id,line_no,account,amount_minor,section_id,purpose_id,member_id,value_delta,loan_id,funder_id,deal_id,side_id,round_id,application_id,quantity,native_minor,native_currency,fx_rate,movement_native_abs,movement_fx_rate) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)",[book,entry,i+1,l.account,l.amount_minor,l.section_id,l.purpose_id,l.member_id,l.value_delta,l.loan_id,l.funder_id,l.deal_id,l.side_id,l.round_id,l.application_id,l.quantity,l.native_minor,l.native_currency,l.fx_rate,l.movement_native_abs,l.movement_fx_rate]);
 }
 if(v.deal&&type==="deal.apply"&&!entry)await recordDeal(db,book,id,type,p,v.deal,null);
 if(p.correction){
  const decided=await db.query("update app.corrections set status='accepted',command_id=$2 where id=$1 and status='proposed'",[p.correction,id]);
  if(!decided.rowCount)throw new HttpError(409,"CORRECTION_UNAVAILABLE");
 }
 if(v.deal&&type!=="deal.apply")await recordDeal(db,book,id,type,p,v.deal,entry);
 for(const val of v.values)await db.query("insert into app.valuations(book_id,section_id,as_of,value_minor,command_id,approval_id,label,supersedes_id,note,quantity,native_minor,fx_rate) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)",[book,val.section_id,val.as_of,val.value_minor,id,approval,p.verification??"none",val.supersedes_id,p.note,val.quantity,val.native_minor,val.fx_rate]);
 if((newLoan||p.loan)&&!v.reopen){
  let event=type==="setup.opening_loan"?"opening":newLoan?"disbursed":"payment";
  if(type==="loan.pay_funder")event="funder_paid";
  if(type==="loan.record_recovery")event="recovery";
  if(type==="loan.change_manager"){event="manager_changed";await db.query("update app.loans set manager_member_id=$2 where id=$1",[p.loan,p.member]);}
  if(type==="loan.change_terms"){event="terms_changed";await changeTerms(db,book,p.loan,p,v.outstanding);}
  if(type==="loan.waive_due")await db.query("insert into app.loan_waivers(book_id,loan_id,due_on,component,reason) values($1,$2,$3,$4,$5)",[book,p.loan,p.dueOn,p.component,p.note]);
  if(type==="loan.record_payment"&&p.settlement==="yes"){
   if(BigInt(v.outstanding)!==BigInt(p.principalMinor))throw new HttpError(422,"PRINCIPAL_REMAINS");
   await db.query("update app.loans set status='closed',closed_on=$2,next_due_on=null where id=$1",[p.loan,p.occurredOn]);
  }
  let principal=newLoan||["loan.pay_funder","loan.record_recovery"].includes(type)?p.amountMinor:p.principalMinor??"0";
  if(type==="loan.close"||type==="loan.declare_default"){
   const loss=BigInt(v.outstanding)>0n && (p.closeMode==="write_off"||type==="loan.declare_default");
   const status=type==="loan.declare_default"?"defaulted":BigInt(v.outstanding)>0n&&!loss?"principal_only":"closed";
   event=status==="defaulted"?"default":status==="principal_only"?"still_owed":loss?"write_off":"closed";
   principal=loss?v.outstanding:"0";
   await db.query("update app.loans set status=$2,closed_on=case when $2 in ('closed','defaulted') then $3::date end where id=$1",[p.loan,status,p.occurredOn]);
  }
  if(type!=="loan.waive_due")await db.query("insert into app.loan_events(book_id,loan_id,kind,occurred_on,principal_minor,interest_minor,entry_id,report_id) values($1,$2,$3,$4,$5,$6,$7,$8)",[book,p.loan??id,event,p.occurredOn,principal,p.interestMinor??"0",entry,p.report]);
  if(p.report){
   await db.query("update app.loan_reports set status='confirmed' where id=$1 and status='pending'",[p.report]);
   await db.query("select app.notify(reported_by,book_id,'payment.decided','{}','/workspace?tab=loans','report:'||id,array['email','push'],2::smallint) from app.loan_reports where id=$1",[p.report]);
  }
 }
 if(v.split)await db.query("update app.profit_splits set status='locked',entry_id=$2,approval_id=$3 where id=$1",[id,entry,approval]);
 const {rows:[r]}=await db.query("update app.commands set status='posted',result=jsonb_build_object('entryId',$2::uuid) where id=$1 returning id,status,result",[id,entry]);
 await offerCopies(db,id,type,p,v.effects,v.deal);
 await db.query("select app.notify(m.user_id,$1,'entry.recorded','{}'::jsonb,'/workspace','entry:'||$2::text||':'||m.id::text,'{}'::text[],3::smallint) from app.book_members m where m.book_id=$1 and m.status='active' and m.user_id<>app.current_user_id()",[book,id]);
 return r;
}
export async function confirm(db:Connection,user:string,book:string,id:string,hash:string) {
 await db.query("select app.lock_book($1)",[book]);
 const {rows:[c]}=await db.query("select id,type,actor_id,payload,preview,preview_hash,status,result,source_key from app.commands where id=$1 and book_id=$2",[id,book]);
 if(!c)throw new HttpError(404,"NOT_FOUND");
 if(c.type==="section.move")return (await import("./moves")).confirmMove(db,book,id,hash);
 if(c.type==="section.move.personal")throw new HttpError(409,"USE_PARTNERSHIP_APPROVAL");
 if(c.status==="draft" && c.actor_id!==user)throw new HttpError(403,"ONLY_AUTHOR_CONFIRMS");
 if(c.preview_hash!==hash)throw new HttpError(409,"PREVIEW_CHANGED");
 if(c.status==="posted")return {id,status:c.status,result:c.result};
 if(c.type==="position.start"&&c.status==="needs_approval")return (await import("./position")).activatePosition(db,book,id,c.preview);
 if(c.type.startsWith("deal.")&&c.source_key?.startsWith("reviewed:")&&!(await db.query("select app.mirror_offer_active($1,$2) ok",[book,c.source_key.slice(9)])).rows[0].ok)throw new HttpError(409,"COPY_NO_LONGER_ACTIVE");
 if(!["draft","needs_approval"].includes(c.status))throw new HttpError(409,"COMMAND_CLOSED");
 const v=await preview(db,book,id,c.type,c.payload);
 const {rows:[match]}=await db.query("select preview=$2::jsonb same from app.commands where id=$1",[id,JSON.stringify(v)]);
 if(!match.same){
  if(c.status==="draft"){
   const {rows:[r]}=await db.query("update app.commands set preview=$2 where id=$1 returning id,status,preview,preview_hash",[id,JSON.stringify(v)]);
   return {...r,changed:true};
  }
  throw new HttpError(409,"APPROVED_PREVIEW_STALE");
 }
 let approval=null;
 if(v.approval){
  if(c.status==="draft"){
   await db.query("update app.commands set status='needs_approval' where id=$1",[id]);
   if(v.split)await saveSplit(db,book,id,c.payload,v.split);
   await db.query("select * from app.create_approval($1,$2,$3,$4)",[id,v.approval,v.locked,c.payload.note]);
  }
  const {rows:[a]}=await db.query("select id,status from app.approvals where command_id=$1 and status in ('approved','pending')",[id]);
  if(!a)throw new HttpError(409,"APPROVAL_CLOSED");
  if(a.status!=="approved"){
   await db.query("select app.notify(m.user_id,a.book_id,'approval.requested','{}','/workspace?tab=approvals','vote:'||a.id||':'||m.id,array['email','push'],1::smallint) from app.approvals a join app.approval_votes v on v.approval_id=a.id join app.book_members m on m.id=v.member_id where a.id=$1 and v.decision='pending'",[a.id]);
   return {id,status:"needs_approval",approvalId:a.id};
  }
  approval=a.id;
 }
 return post(db,book,id,c.type,c.payload,v,approval);
}

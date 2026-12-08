import "server-only";
import type {Connection} from "./db";
import type {Payload} from "@/contracts/commands";
import {commands} from "@/contracts/commands";
import {derive,type Recipe,type Line} from "@/domain/commands/recipes";
import {parsePayload} from "@/domain/commands/parse";
import {createLoan} from "./loans";
import {calculateSplit} from "./profit";
import {HttpError} from "./http";

type Split=Awaited<ReturnType<typeof calculateSplit>>;
async function preview(db:Connection,book:string,id:string,type:string,p:Payload){
 const {rows:[b]}=await db.query("select start_date::text,(select max(to_on)::text from app.profit_splits where book_id=$1 and status='locked') as locked,app.book_today(id)::text as today from app.books where id=$1",[book]);
 if(!b?.start_date)throw new HttpError(422,"START_DATE_REQUIRED");
 if(p.occurredOn<b.start_date || p.occurredOn>b.today)throw new HttpError(422,"DATE_OUTSIDE_BOOK");
 if(type.startsWith("setup.opening") && p.occurredOn!==b.start_date)throw new HttpError(422,"USE_START_DATE");
 let outstanding=0n;
 if(p.loan){
  const {rows:[l]}=await db.query("select status,disbursed_on::text,manager_member_id=app.my_member_id(book_id) manager from app.loans where id=$1 and book_id=$2",[p.loan,book]);
  if(!l || !["active","principal_only"].includes(l.status) || p.occurredOn<l.disbursed_on)throw new HttpError(422,"LOAN_UNAVAILABLE");
  if(type!=="loan.record_payment" && !l.manager)throw new HttpError(403,"ONLY_LENDING_PARTNER");
  if(l.status==="principal_only"&&BigInt(p.interestMinor??0)>0n)throw new HttpError(422,"PRINCIPAL_ONLY");
  const {rows:[balances]}=await db.query("select coalesce(sum(balance),0) n from app.balances($1) where loan_id=$2 and account='loan_receivable'",[book,p.loan]);
  outstanding=BigInt(balances.n);
  if((await db.query("select 1 from app.loan_funders where loan_id=$1 and not is_self limit 1",[p.loan])).rowCount)throw new HttpError(422,"COFUNDER_ALLOCATION_REQUIRED");
 }
 let recipe:Recipe, split:Split|undefined;
 if(type==="profit.split"){
   split=await calculateSplit(db,book,p);
   const lines:Line[]=[{account:"profit_allocated",amount_minor:split.amount},...split.members.map(m=>({account:"capital_allocation",amount_minor:String(-BigInt(m.amount)),member_id:m.id}))];
   recipe={kind:"profit_split",lines:lines.filter(l=>BigInt(l.amount_minor)!==0n),approval:"profit_split"};
 } else recipe=derive(type,p,id,outstanding);
 const locked=!!b.locked && p.occurredOn<=b.locked;
 const effects=recipe.lines.map(l=>({...l,kind:recipe.kind,occurred_on:p.occurredOn}));
 const bankIds=[...new Set(effects.filter(l=>l.account==="cash").map(l=>l.section_id!))];
 const balances=bankIds.length?(await db.query("select section_id, purpose_id, sum(balance)::text balance from app.balances($1,$2) where account='cash' and section_id=any($3::uuid[]) group by section_id,purpose_id order by section_id,purpose_id",[book,p.occurredOn,bankIds])).rows:[];
 const after=effects.filter(l=>l.account==="cash").map(l=>{
   const current=balances.find(r=>r.section_id===l.section_id && (r.purpose_id??null)===(l.purpose_id??null));
   const amount=BigInt(current?.balance??0)+BigInt(l.amount_minor);
   if(l.purpose_id && amount<0n)throw new HttpError(422,"PURPOSE_INSUFFICIENT");
   return {section:l.section_id,purpose:l.purpose_id,balance:String(amount)};
 });
 if(type==="asset.withdraw"){
  const {rows:[v]}=await db.query("select cost from app.section_values($1,$2) where section_id=$3",[book,p.occurredOn,p.asset]);
  if(!v || BigInt(p.principalMinor)>BigInt(v.cost))throw new HttpError(422,"EXCEEDS_REMAINING_COST");
 }
 return {title:commands[type].label,kind:recipe.kind,effects,values:recipe.values??[],approval:recipe.approval??(locked?"locked_change":null),locked,after,split,outstanding:String(outstanding),details:p};
}
type Preview=Awaited<ReturnType<typeof preview>>;
export async function makeDraft(db:Connection,user:string,book:string,id:string,type:string,raw:unknown){
 const p=parsePayload(type,raw);
 await db.query("select app.lock_book($1)",[book]);
 const {rows:[old]}=await db.query("select id,type,actor_id,status,preview,preview_hash,payload=$2::jsonb same from app.commands where book_id=$1 and id=$3",[book,JSON.stringify(p),id]);
 if(old){if(!old.same||old.actor_id!==user||old.type!==type)throw new HttpError(409,"ID_REUSED");return old;}
 const v=await preview(db,book,id,type,p);
 const {rows:[saved]}=await db.query("insert into app.commands(id,book_id,actor_id,type,payload,source,preview) values($1,$2,$3,$4,$5,'form',$6) returning id,status,preview,preview_hash",[id,book,user,type,JSON.stringify(p),JSON.stringify(v)]);
 return saved;
}
async function saveSplit(db:Connection,book:string,id:string,p:Payload,s:Split) {
 await db.query("insert into app.profit_splits(id,book_id,command_id,from_on,to_on,basis,method,as_of_seq,realised_minor,earlier_minor,carried_before,carried_after,amount_minor,algorithm,calculation) select $1,$2,$1,$3,$4,$5,$6,ledger_seq,$7,$8,$9,$10,$11,1,$12 from app.books where id=$2",[id,book,p.fromOn,p.occurredOn,p.planBasis,p.splitMethod,s.realised,s.earlier,s.carried,s.carriedAfter,s.amount,JSON.stringify(s)]);
 for(const m of s.members)await db.query("insert into app.profit_split_shares(split_id,member_id,book_id,weight,gain_minor,amount_minor,capital_after,units_after) values($1,$2,$3,$4,$5,$6,$7,$8)",[id,m.id,book,m.weight,m.gain,m.amount,m.capitalAfter,m.unitsAfter]);
}
async function post(db:Connection,book:string,id:string,type:string,p:Payload,v:Preview,approval:string|null){
 const newLoan=type==="loan.give"||type==="setup.opening_loan";
 if(newLoan)await createLoan(db,book,id,p);
 let entry:string|null=null;
 if(v.effects.length){
  const headline=v.effects.reduce((a,l)=>a+(BigInt(l.amount_minor)>0n?BigInt(l.amount_minor):0n),0n);
  const {rows:[row]}=await db.query("insert into app.entries(book_id,kind,occurred_on,amount_minor,command_id,approval_id,note,verification) values($1,$2,$3,$4,$5,$6,$7,$8) returning id",[book,v.kind,p.occurredOn,headline,id,approval,p.note,p.verification??"none"]);entry=row.id;
  for(const [i,l] of v.effects.entries())await db.query("insert into app.entry_lines(book_id,entry_id,line_no,account,amount_minor,section_id,purpose_id,member_id,value_delta,loan_id) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",[book,entry,i+1,l.account,l.amount_minor,l.section_id,l.purpose_id,l.member_id,l.value_delta,l.loan_id]);
 }
 for(const val of v.values)await db.query("insert into app.valuations(book_id,section_id,as_of,value_minor,command_id,approval_id,label) values($1,$2,$3,$4,$5,$6,$7)",[book,val.section_id,val.as_of,val.value_minor,id,approval,p.verification??"none"]);
 if(newLoan||p.loan){
  let event=type==="setup.opening_loan"?"opening":newLoan?"disbursed":"payment";
  let principal=newLoan?p.amountMinor:p.principalMinor??"0";
  if(type==="loan.close"||type==="loan.declare_default"){
   const loss=BigInt(v.outstanding)>0n && (p.closeMode==="write_off"||type==="loan.declare_default");
   const status=type==="loan.declare_default"?"defaulted":BigInt(v.outstanding)>0n&&!loss?"principal_only":"closed";
   event=status==="defaulted"?"default":status==="principal_only"?"still_owed":loss?"write_off":"closed";
   principal=loss?v.outstanding:"0";
   await db.query("update app.loans set status=$2,closed_on=case when $2 in ('closed','defaulted') then $3::date end where id=$1",[p.loan,status,p.occurredOn]);
  }
  await db.query("insert into app.loan_events(book_id,loan_id,kind,occurred_on,principal_minor,interest_minor,entry_id) values($1,$2,$3,$4,$5,$6,$7)",[book,p.loan??id,event,p.occurredOn,principal,p.interestMinor??"0",entry]);
 }
 if(v.split)await db.query("update app.profit_splits set status='locked',entry_id=$2,approval_id=$3 where id=$1",[id,entry,approval]);
 const {rows:[r]}=await db.query("update app.commands set status='posted',result=jsonb_build_object('entryId',$2::uuid) where id=$1 returning id,status,result",[id,entry]);
 await db.query("select app.notify(m.user_id,$1,'entry.recorded','{}'::jsonb,'/workspace','entry:'||$2::text||':'||m.id::text,'{}'::text[],3::smallint) from app.book_members m where m.book_id=$1 and m.status='active' and m.user_id<>app.current_user_id()",[book,id]);
 return r;
}
export async function confirm(db:Connection,user:string,book:string,id:string,hash:string) {
 await db.query("select app.lock_book($1)",[book]);
 const {rows:[c]}=await db.query("select id,type,actor_id,payload,preview,preview_hash,status,result from app.commands where id=$1 and book_id=$2",[id,book]);
 if(!c)throw new HttpError(404,"NOT_FOUND");
 if(c.status==="draft" && c.actor_id!==user)throw new HttpError(403,"ONLY_AUTHOR_CONFIRMS");
 if(c.preview_hash!==hash)throw new HttpError(409,"PREVIEW_CHANGED");
 if(c.status==="posted")return {id,status:c.status,result:c.result};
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
  if(a?.status!=="approved")return {id,status:"needs_approval",approvalId:a?.id};
  approval=a.id;
 }
 return post(db,book,id,c.type,c.payload,v,approval);
}

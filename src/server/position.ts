import "server-only";
import {z} from "zod";
import {randomUUID} from "node:crypto";
import {calculatePosition,investments,positionSchema,type Context,type Position,type Row} from "@/domain/money/position";
import {toMinor} from "@/domain/money/format";
import {derive,type Recipe} from "@/domain/commands/recipes";
import type {Connection} from "./db";
import {HttpError} from "./http";
import {createLoan} from "./loans";

async function context(db:Connection,book:string):Promise<Context & {role:string;occupied:boolean}>{
 const {rows:[b]}=await db.query(`select app.book_role(b.id) role,app.book_today(b.id)::text today,c.decimals,b.currency,
  (exists(select from app.entries where book_id=b.id) or exists(select from app.valuations where book_id=b.id)
   or exists(select from app.profit_splits where book_id=b.id and status in ('proposed','locked'))) occupied
  from app.books b join app.currencies c on c.code=b.currency where b.id=$1`,[book]);
 const members=(await db.query("select member_id id,full_name name from app.book_people($1) where status='active' and role in ('admin','member') order by member_id",[book])).rows;
 return {...b,members,currencies:(await db.query("select code,decimals from app.currencies")).rows};
}
function validate(position:Position,c:Context){
 const result=calculatePosition(position,c);
 if(result.errors.length)throw new HttpError(422,result.errors[0]);
 if(result.difference!=="0"&&position.acknowledgedDifference!==result.difference)throw new HttpError(422,"RESOLVE_THE_OPENING_DIFFERENCE");
 return result;
}
const carry={debt:"external_debt",claim:"opening_claim",ipo:"opening_ipo"};
function plan(row:Row,id:string,date:string,c:Context,{value,native}:{value:string,native:string}):Recipe{
 const {kind,member}=row;
 const base={amountMinor:value,occurredOn:date,member:member??""};
 if(kind==="capital"||kind==="payable")return derive("setup.opening_"+kind,base,id);
 if(kind==="loan")return derive("setup.opening_loan",base,id);
 if(kind==="bank")return derive("setup.opening_cash",{...base,bank:id},id);
 if(kind==="hold")return derive("setup.opening_hold",{...base,hold:id},id);
 if(kind==="debt"||kind==="claim"||kind==="ipo"){
  const n=kind==="debt"?-BigInt(value):BigInt(value);
  return {kind:"carry_open",lines:[{account:carry[kind],section_id:id,amount_minor:String(n)},{account:"opening_difference",amount_minor:String(-n)}]};
 }
 const recipe=derive("setup.opening_asset",{...base,costMinor:value,valueMinor:value,asset:id},id);
 const attrs={...(kind==="commodity"&&row.quantity?{quantity:row.quantity}:{}),
  ...(row.currency&&row.currency!==c.currency?{native_minor:native,native_currency:row.currency,fx_rate:row.rate}:{})};
 Object.assign(recipe.lines[0],attrs);
 Object.assign(recipe.values![0],attrs);
 return recipe;
}
function prepare(position:Position,c:Context){
 const {amounts}=validate(position,c);
 const ids=position.rows.map(()=>randomUUID());
 const recipes=position.rows.map((r,i)=>plan(r,ids[i],position.date,c,amounts[i]));
 return {title:"Starting position",approval:"opening_contributions",position,ids,details:{occurredOn:position.date},after:[],
  effects:recipes.flatMap((r,i)=>r.lines.map(l=>({...l,kind:r.kind,occurred_on:position.date,index:i}))),
  values:recipes.flatMap(r=>r.values??[])};
}
type Plan=ReturnType<typeof prepare>;
async function section(db:Connection,book:string,id:string,row:Row,currency:string){
 const type=({india:"investment",us:"investment",commodity:"physical",ipo:"ipo_carry"} as Record<string,string>)[row.kind]??row.kind;
 let heading;
 if(type==="investment"){
  const market=row.kind==="india"?"Indian Stock Market":"US Stock Market";
  heading=(await db.query("select id from app.headings where book_id=$1 and lower(name)=lower($2) and archived_at is null order by id limit 1",[book,market])).rows[0]?.id
   ??(await db.query("insert into app.headings(book_id,name) values($1,$2) returning id",[book,market])).rows[0].id;
 }
 await db.query("insert into app.sections(id,book_id,type,name,currency,heading_id,holder_name,quantity_unit) values($1,$2,$3,$4,$5,$6,$7,$8)",
  [id,book,type,row.name,row.currency||currency,heading,row.holder||null,type==="physical"?row.unit||null:null]);
}
async function openingLoan(db:Connection,book:string,id:string,row:Row,date:string,value:string,currency:string){
 const loansSection=(await db.query("select id from app.sections where book_id=$1 and type='loans' and currency=$2 and archived_at is null order by id limit 1",[book,currency])).rows[0]?.id
  ??(await db.query("insert into app.sections(book_id,type,name,currency) values($1,'loans','Loans',$2) returning id",[book,currency])).rows[0].id;
 const borrower=(await db.query("insert into app.parties(book_id,display_name) values($1,$2) returning id",[book,row.name])).rows[0].id;
 // Start the remaining schedule at cutover. For overdue principal, retain the overdue date.
 const overdue=row.due&&row.due<date;
 const interest=row.interest&&toMinor(row.interest,4)!=="0";
 await createLoan(db,book,id,{occurredOn:overdue?row.due!:date,amountMinor:value,member:row.member!,loansSection,borrower,
  agreement:"no",basis:interest?row.basis||"percent_month":"none",style:interest&&!overdue?"monthly_interest":"free_form",
  ...(interest?{ratePpm:toMinor(row.interest!,4)}:{}),...(row.due?{dueOn:row.due}:{})},row.original);
}

export async function activatePosition(db:Connection,book:string,id:string,v:Plan){
 const c=await context(db,book);
 if(c.role!=="admin")throw new HttpError(403,"ADMIN_REQUIRED");
 if(c.occupied)throw new HttpError(409,"BOOK_ALREADY_HAS_ACTIVITY");
 const {rows:[a]}=await db.query("select id from app.approvals where book_id=$1 and command_id=$2 and status='approved' and action='opening_contributions'",[book,id]);
 if(!a)throw new HttpError(409,"APPROVAL_REQUIRED");
 const {date,rows}=v.position;
 const {amounts,difference,net,capital}=validate(v.position,c);
 await db.query("update app.books set start_date=$2 where id=$1",[book,date]);
 for(const [i,row] of rows.entries()){
  const key=v.ids[i],value=amounts[i].value;
  if(row.kind==="loan")await openingLoan(db,book,key,row,date,value,c.currency);
  else if(row.kind!=="capital"&&row.kind!=="payable")await section(db,book,key,row,c.currency);
  if(value==="0")continue;
  const lines=v.effects.filter(l=>l.index===i);
  const label=row.estimated?"estimated":"verified";
  const breakdown=row.kind==="capital"?"Original "+row.amount+" · Withdrawn "+(row.withdrawn||0)+" · Retained "+(row.retained||0):null;
  const note=["Starting position",row.name,breakdown,row.note].filter(Boolean).join(" · ");
  const {rows:[entry]}=await db.query("insert into app.entries(book_id,command_id,kind,occurred_on,amount_minor,approval_id,verification,note) values($1,$2,$3,$4,$5,$6,$7,$8) returning id",[book,id,lines[0].kind,date,value,a.id,label,note]);
  for(const [n,l] of lines.entries())await db.query(`insert into app.entry_lines(entry_id,line_no,book_id,account,amount_minor,section_id,member_id,loan_id,value_delta,native_minor,native_currency,fx_rate,quantity)
   values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,[entry.id,n+1,book,l.account,l.amount_minor,l.section_id,l.member_id,l.loan_id,l.value_delta,l.native_minor,l.native_currency,l.fx_rate,l.quantity]);
  if(row.kind==="loan")await db.query("insert into app.loan_events(book_id,loan_id,kind,occurred_on,principal_minor,entry_id) values($1,$2,'opening',$3,$4,$5)",[book,key,date,value,entry.id]);
  if(investments.includes(row.kind)){
   const val=v.values.find(x=>x.section_id===key)!;
   await db.query(`insert into app.valuations(book_id,section_id,command_id,approval_id,as_of,value_minor,label,native_minor,fx_rate,quantity,note)
    values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,[book,key,id,a.id,date,value,label,val.native_minor,val.fx_rate,val.quantity,"Original cost · "+row.cost+" "+c.currency]);
  }
 }
 const {rows:[totals]}=await db.query("select opening_difference,total_value,capital from app.book_totals($1)",[book]);
 if(totals.opening_difference!==difference||totals.total_value!==net||totals.capital!==capital)throw new HttpError(409,"OPENING_BALANCE_CHECK_FAILED");
 return (await db.query("update app.commands set status='posted',result='{}' where id=$1 and book_id=$2 returning id,status",[id,book])).rows[0];
}
const request=z.strictObject({action:z.enum(["save","clear","submit"]),version:z.uuid().nullable(),position:positionSchema});
export async function positionRequest(db:Connection,book:string,user:string,get:boolean,body:unknown){
 const c=await context(db,book);
 const {rows:[active]}=await db.query(`select status,payload,actor_id,id from app.commands where book_id=$1 and type='position.start'
  and (status in ('needs_approval','posted') or status='draft' and actor_id=$2)
  order by (status='draft'),created_at desc limit 1`,[book,user]);
 const version=active?.payload.version??null;
 if(get){
  const previous=!active&&!c.occupied?(await db.query(`select payload->'position' as position from app.commands
   where book_id=$1 and type='position.start' and actor_id=$2 and status in ('cancelled','rejected') and preview is not null
   order by created_at desc limit 1`,[book,user])).rows[0]?.position:undefined;
  return {today:c.today,version,previous,position:active?.payload.position,status:active?.status??(c.occupied?"occupied":"empty"),occupied:c.occupied};
 }
 if(c.role!=="admin")throw new HttpError(403,"ADMIN_REQUIRED");
 const p=request.parse(body);
 if(version!==p.version||active&&active.status!=="draft")throw new HttpError(409,"POSITION_CHANGED_RELOAD_THIS_PAGE");
 if(p.action==="clear"){
  if(active)await db.query("update app.commands set status='cancelled' where id=$1",[active.id]);
  return {version:null,status:"empty"};
 }
 if(c.occupied)throw new HttpError(409,"BOOK_ALREADY_HAS_ACTIVITY");
 const id=active?.id??randomUUID();
 const position=p.position;
 for(const row of position.rows)if(row.kind==="capital"||row.kind==="payable")row.name=c.members.find(m=>m.id===row.member)?.name??"";
 const payload={position,version:randomUUID()};
 const preview=p.action==="submit"?prepare(position,c):null;
 if(active)await db.query("update app.commands set payload=$2,preview=$3 where id=$1",[id,payload,preview]);
 else await db.query("insert into app.commands(id,book_id,actor_id,type,payload,source,preview) values($1,$2,$3,'position.start',$4,'form',$5)",[id,book,user,payload,preview]);
 if(!preview)return {version:payload.version,status:"draft",position};
 await db.query("update app.commands set status='needs_approval' where id=$1",[id]);
 const {rows:[a]}=await db.query("select * from app.create_approval($1,'opening_contributions',false,'Starting position')",[id]);
 if(a.status==="approved")return activatePosition(db,book,id,preview);
 await db.query(`select app.notify(m.user_id,a.book_id,'approval.requested','{}','/workspace?tab=approvals&book='||a.book_id,'vote:'||a.id||':'||m.id,array['email','push'],1::smallint)
  from app.approvals a join app.approval_votes v on v.approval_id=a.id join app.book_members m on m.id=v.member_id where a.id=$1 and v.decision='pending'`,[a.approval_id]);
 return {id,status:"needs_approval",approvalId:a.approval_id};
}

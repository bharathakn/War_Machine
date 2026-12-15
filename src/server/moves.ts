import "server-only";
import {z} from "zod";
import type {Connection} from "./db";
import {HttpError} from "./http";
import type {Line} from "@/domain/commands/recipes";

const custodyChoice=z.discriminatedUnion("mode",[
 z.strictObject({mode:z.literal("keep")}),
 z.strictObject({mode:z.literal("change"),holder:z.string().trim().min(1).max(80)}),
 z.strictObject({mode:z.literal("unnamed")})
]);
const request=z.strictObject({
 id:z.uuid(),section:z.uuid(),direction:z.enum(["into_partnership","into_personal"]),
 custody:custodyChoice.optional(),occurredOn:z.iso.date(),amountMinor:z.string().regex(/^[1-9]\d{0,14}$/)
});
type Request=z.infer<typeof request>;
type Effect=Line & {kind:"section_move",occurred_on:string};
type MovePreview={title:string;details:{name:string;occurredOn:string;direction:string;amountMinor:string;custody?:string;destinationHolder?:string};effects:Effect[];values:never[];after:never[];approval:"section_move";locked:boolean};
type MoveCommand={id:string;book_id:string;status:string;actor_id:string;preview_hash:string;preview:MovePreview;payload:{section:string;type:string;incoming:boolean;custody?:Request["custody"]};result:{entryId:string}|null};

async function books(db:Connection,shared:string){
 const {rows}=await db.query(`select id,kind,currency,start_date::text,app.book_today(id)::text today,
 (select max(to_on)::text from app.profit_splits where book_id=b.id and status='locked') locked, app.my_member_id(id) member from app.books b
 where (id=$1 and kind='partnership' or owner_user_id=app.current_user_id() and kind='personal')
 and archived_at is null and app.can_write(id)`,[shared]);
 const partnership=rows.find(b=>b.kind==="partnership"),personal=rows.find(b=>b.kind==="personal");
 if(!partnership||!personal)throw new HttpError(403,"BOTH_BOOKS_REQUIRED");
 if(partnership.currency!==personal.currency)throw new HttpError(422,"MOVE_CURRENCY_MISMATCH");
 return {partnership,personal};
}
export async function moveOptions(db:Connection,shared:string){
 const {personal}=await books(db,shared);
 return (await db.query(`select s.id,s.name,s.type,s.holder_name,b.kind from app.sections s join app.books b on b.id=s.book_id
 where s.book_id in ($1,$2) and coalesce(s.operator_member_id=app.my_member_id(s.book_id),s.created_by=app.current_user_id())
 and s.currency=b.currency and s.archived_at is null and s.type in ('bank','hold','investment','physical','other') order by s.name,s.id`,[shared,personal.id])).rows;
}
async function calculate(db:Connection,shared:string,p:Request,destination:string){
 const {partnership,personal}=await books(db,shared);
 await db.query("select app.lock_book($1)",[personal.id]);
 const into=p.direction==="into_partnership";
 const from=into?personal:partnership,to=into?partnership:personal;
 for(const b of [from,to])if(!b.start_date||p.occurredOn<b.start_date||p.occurredOn>b.today)throw new HttpError(422,"DATE_OUTSIDE_BOOK");
 const {rows:[s]}=await db.query(`select id,name,type,currency,quantity_unit,holder_name from app.sections where id=$1 and book_id=$2 and archived_at is null
 and coalesce(operator_member_id=app.my_member_id(book_id),created_by=app.current_user_id())
 and type in ('investment','physical','other','hold','bank')`,[p.section,from.id]);
 if(!s)throw new HttpError(404,"SOURCE_SECTION_UNAVAILABLE");
 if(s.currency!==from.currency)throw new HttpError(422,"MOVE_CURRENCY_MISMATCH");
 if(p.custody&&s.type!=="physical")throw new HttpError(422,"CUSTODY_REQUIRES_PHYSICAL_ASSET");
 const holder=p.custody?.mode==="keep"?s.holder_name:p.custody?.mode==="change"?p.custody.holder:null;
 const later=await db.query(`select 1 from app.entries e join app.entry_lines l on e.id=l.entry_id
 where l.section_id=$1 and e.occurred_on>$2 union all select 1 from app.valuations where section_id=$1 and as_of>$2 limit 1`,[s.id,p.occurredOn]);
 if(later.rowCount)throw new HttpError(409,"LATER_SECTION_ACTIVITY");
 const account=s.type==="bank"?"cash":s.type==="hold"?"on_hold":"asset_cost",value=BigInt(p.amountMinor);
 let cost=value,current=value;
 if(account==="asset_cost"){
  const {rows:[v]}=await db.query("select cost,est_value from app.section_values($1,$2) where section_id=$3",[from.id,p.occurredOn,s.id]);
  cost=BigInt(v.cost);current=BigInt(v.est_value);
  if(cost<0n||cost===0n&&current===0n)throw new HttpError(422,"SECTION_HAS_NO_HOLDING");
 }else{
  const {rows:balances}=await db.query("select purpose_id,balance from app.balances($1,$2) where section_id=$3 and account=$4 and balance<>0",[from.id,p.occurredOn,s.id,account]);
  if(balances.some(b=>b.purpose_id))throw new HttpError(422,"SETTLE_SECTION_RESERVES_FIRST");
  if(balances.length!==1||BigInt(balances[0].balance)!==value)throw new HttpError(422,"USE_FULL_SECTION_BALANCE");
 }
 const line=(account:string,amount:bigint,dims:Partial<Line>):Effect=>({kind:"section_move",occurred_on:p.occurredOn,account,amount_minor:String(amount),...dims});
 const quantity=s.type==="physical"?(await db.query("select trim_scale(sum(quantity))::text total from app.entry_lines where section_id=$1",[s.id])).rows[0].total:null;
 const owned=account==="asset_cost";
 const out=[line("capital_withdrawal",value,{member_id:from.member}),line(account,-cost,{section_id:s.id,...(quantity&&quantity!=="0"?{quantity:"-"+quantity}:{}),...(owned?{value_delta:String(-current)}:{})})];
 if(owned&&cost!==value)out.push(line("investment_gain",cost-value,{section_id:s.id}));
 const incoming=[line(account,value,{section_id:destination,...(quantity&&quantity!=="0"?{quantity}:{}),...(owned?{value_delta:String(value)}:{})}),line("capital_contribution",-value,{member_id:to.member})];
 const build=(inbound:boolean):MovePreview=>({title:"Move "+s.name+(into?" into the partnership":" into the personal book"),details:{name:s.name,occurredOn:p.occurredOn,direction:p.direction,amountMinor:p.amountMinor,...(s.quantity_unit?{unit:s.quantity_unit}:{}),...(p.custody?{custody:p.custody.mode,destinationHolder:holder??""}:{})},effects:(inbound?incoming:out).filter(l=>BigInt(l.amount_minor)!==0n||BigInt(l.value_delta??0)!==0n),values:[],after:[],approval:"section_move",locked:!!(inbound?to:from).locked&&p.occurredOn<=(inbound?to:from).locked});
 return {personal,partnership,type:s.type,unit:s.quantity_unit,holder,sharedPreview:build(into),personalPreview:build(!into)};
}
const selectCommand="select id,book_id,status,actor_id,preview_hash,preview,payload,result from app.commands";
async function pair(db:Connection,shared:string,id:string){
 const {rows:[main]}=await db.query<MoveCommand>(selectCommand+" where id=$1 and book_id=$2 and type='section.move'",[id,shared]);
 if(!main)return null;
 const {rows:[own]}=await db.query<MoveCommand>(selectCommand+" where source_key=$1 and type='section.move.personal' and actor_id=app.current_user_id()",["move:"+id]);
 if(!own)throw new HttpError(403,"SECTION_OWNER_REQUIRED");
 return {main,own};
}
export async function draftMove(db:Connection,shared:string,raw:unknown){
 const p=request.parse(raw),existing=await pair(db,shared,p.id);
 if(existing){
  const {main,own}=existing,d=main.preview.details;
  if(main.payload.custody?.mode!==p.custody?.mode||(p.custody?.mode==="change"&&p.custody.holder!==d.destinationHolder)||d.direction!==p.direction||d.amountMinor!==p.amountMinor||d.occurredOn!==p.occurredOn||(main.payload.incoming?own:main).payload.section!==p.section)throw new HttpError(409,"ID_REUSED");
  return main;
 }
 const dest=crypto.randomUUID(),calc=await calculate(db,shared,p,dest),into=p.direction==="into_partnership";
 async function save(id:string,book:string,incoming:boolean,pv:MovePreview,personal:boolean){
  const {rows:[c]}=await db.query<MoveCommand>("insert into app.commands(id,book_id,actor_id,type,payload,source,source_key,preview) values($1,$2,app.current_user_id(),$3,$4,'form',$5,$6) returning id,preview_hash,preview,status",
   [id,book,personal?"section.move.personal":"section.move",JSON.stringify({section:incoming?dest:p.section,type:calc.type,incoming,custody:p.custody}),personal?"move:"+p.id:null,JSON.stringify(pv)]);
  return c;
 }
 await save(crypto.randomUUID(),calc.personal.id,!into,calc.personalPreview,true);
 return save(p.id,shared,into,calc.sharedPreview,false);
}
async function approve(db:Connection,c:MoveCommand){
 await db.query("update app.commands set status='needs_approval' where id=$1",[c.id]);
 return (await db.query("select * from app.create_approval($1,'section_move',$2,$3)",[c.id,c.preview.locked,c.preview.title])).rows[0];
}
export async function confirmMove(db:Connection,shared:string,id:string,hash:string){
 const both=await pair(db,shared,id);
 if(!both)throw new HttpError(404,"NOT_FOUND");
 const {main,own}=both;
 if(main.preview_hash!==hash)throw new HttpError(409,"PREVIEW_CHANGED");
 if(main.status==="posted")return {id,status:"posted",result:main.result};
 if(!["draft","needs_approval"].includes(main.status))throw new HttpError(409,"COMMAND_CLOSED");
 const d=main.preview.details,src=main.payload.incoming?own:main,dst=src===own?main:own;
 const calc=await calculate(db,shared,request.parse({id,custody:main.payload.custody,section:src.payload.section,direction:d.direction,amountMinor:d.amountMinor,occurredOn:d.occurredOn}),dst.payload.section);
 if(!(await db.query("select $1::jsonb=$2::jsonb and $3::jsonb=$4::jsonb as same",[main.preview,calc.sharedPreview,own.preview,calc.personalPreview])).rows[0].same)throw new HttpError(409,"MOVE_PREVIEW_STALE");
 if(main.status==="draft"){
  const a=await approve(db,main);
  await db.query("select app.notify(m.user_id,$1,'approval.requested','{}','/workspace?tab=approvals','vote:'||$2::text||':'||m.id,array['email','push'],1::smallint) from app.book_members m where m.book_id=$1 and m.status='active' and m.role<>'viewer' and m.user_id<>app.current_user_id()",[shared,a.approval_id]);
  return {id,status:"needs_approval",approvalId:a.approval_id};
 }
 const {rows:[a]}=await db.query("select id,status from app.approvals where command_id=$1",[id]);
 if(a?.status!=="approved")throw new HttpError(409,"APPROVAL_REQUIRED");
 const personalApproval=await approve(db,own);
 if(personalApproval.status!=="approved")throw new HttpError(409,"APPROVAL_REQUIRED");
 await db.query("insert into app.sections(id,book_id,name,type,currency,quantity_unit,holder_name) values($1,$2,$3,$4,$5,$6,$7)",[dst.payload.section,dst.book_id,d.name,dst.payload.type,calc.partnership.currency,calc.unit,calc.holder]);
 let entryId="";
 for(const c of [src,dst]){
  const {rows:[e]}=await db.query("insert into app.entries(book_id,kind,occurred_on,amount_minor,command_id,approval_id,note,link_id) values($1,'section_move',$2,$3,$4,$5,$6,$7) returning id",[c.book_id,d.occurredOn,d.amountMinor,c.id,c.id===id?a.id:personalApproval.approval_id,c.preview.title,id]);
  for(const [i,l] of c.preview.effects.entries())await db.query("insert into app.entry_lines(book_id,entry_id,line_no,account,amount_minor,section_id,member_id,value_delta,quantity) values($1,$2,$3,$4,$5,$6,$7,$8,$9)",[c.book_id,e.id,i+1,l.account,l.amount_minor,l.section_id,l.member_id,l.value_delta,l.quantity]);
  await db.query("update app.commands set status='posted',result=jsonb_build_object('entryId',$2::uuid) where id=$1",[c.id,e.id]);
  if(c.id===id)entryId=e.id;
 }
 await db.query("update app.sections set archived_at=now() where id=$1 and book_id=$2",[src.payload.section,src.book_id]);
 return {id,status:"posted",result:{entryId}};
}

import "server-only";
import {createHash} from "node:crypto";
import {z} from "zod";
import type {Payload} from "@/contracts/commands";
import type {Connection} from "./db";
import {HttpError} from "./http";

type Side={id:string,name:string,ppm:number,position:number};
type Event={
 source:string; type:string; deal:string; round:string; mine:string; name:string; roundName:string;
 currency:string; opened:string; on:string; sides:Side[]; fields:Payload|null;
 account:string|null;label:string|null;applying:string|null;corrects:string|null;previous:string|null;
};
const selection=z.strictObject({holder:z.string().trim().min(1).max(80).optional(),bank:z.uuid().optional(),applicationAccount:z.uuid().optional(),accountLabel:z.string().trim().min(1).max(80).optional()});

// The receiving book and represented side namespace every local identifier.
// An event can be retried or replayed without duplicating a structure or posting.
function localId(scope:string,kind:string,source:string){
 const bytes=createHash("sha256").update(scope+"/"+kind+"/"+source).digest().subarray(0,16);
 bytes[6]=(bytes[6]&15)|128;
 bytes[8]=(bytes[8]&63)|128;
 const s=bytes.toString("hex");
 return [s.slice(0,8),s.slice(8,12),s.slice(12,16),s.slice(16,20),s.slice(20)].join("-");
}

function mapSides(deal:string,fields:Payload,payload:Payload){
 for(const k of ["side","fromSide","toSide","fundingSide"])if(fields[k])payload[k]=localId(deal,"side",fields[k]);
 if(fields.fundedBy){
  const mapped=Object.entries(JSON.parse(fields.fundedBy)).map(([id,value])=>[localId(deal,"side",id),value]);
  payload.fundedBy=JSON.stringify(Object.fromEntries(mapped));
 }
}

// Use the same receiving-book IDs as the posting code, including split funding.
export function localApplication(book:string,e:Event){
 if(e.type!=="deal.apply"||!e.account||e.applying!==e.mine||!e.fields)return;
 const deal=localId(book,"deal",e.mine);
 const fields:Payload={};
 mapSides(deal,e.fields,fields);
 return {...fields,us:localId(deal,"side",e.mine),dealAccount:localId(deal,"deal-account",e.account),
  amountMinor:e.fields.amountMinor,occurredOn:e.on};
}

async function ensureRound(db:Connection,book:string,e:Event,deal:string,round:string){
 const exists=await db.query("select 1 from app.deals where id=$1 and book_id=$2 and mirror_of_side=$3",[deal,book,e.mine]);
 if(!exists.rowCount){
  const section=localId(deal,"section",e.deal);
  await db.query("insert into app.sections(id,book_id,name,type,currency) values($1,$2,$3,'deal',$4)",[section,book,e.name,e.currency]);
  await db.query("insert into app.deals(id,book_id,section_id,name,mirror_of_side) values($1,$2,$3,$4,$5)",[deal,book,section,e.name,e.mine]);
  await db.query("insert into app.purposes(book_id,kind,name,held_key) values($1,'held','IPO result to share',$2)",[book,"deal:"+deal+":pending"]);
 }
 if((await db.query("select 1 from app.deal_rounds where id=$1 and book_id=$2",[round,book])).rowCount)return;
 for(const side of e.sides){
  const sid=localId(deal,"side",side.id);
  if((await db.query("select 1 from app.deal_sides where id=$1",[sid])).rowCount)continue;
  const mine=side.id===e.mine;
  const party=mine?null:localId(deal,"party",side.id);
  if(party)await db.query("insert into app.parties(id,book_id,display_name) values($1,$2,$3)",[party,book,side.name]);
  await db.query("insert into app.deal_sides(id,book_id,deal_id,is_self,name,party_id,share_ppm,position) values($1,$2,$3,$4,$5,$6,$7,$8)",[sid,book,deal,mine,side.name,party,side.ppm,side.position]);
  if(!mine)await db.query("insert into app.purposes(book_id,kind,name,held_key) values($1,'held',$2,$3)",[book,"Held for "+side.name,"deal:"+deal+":side:"+sid]);
 }
 await db.query("insert into app.deal_rounds(id,book_id,deal_id,name,opened_on) values($1,$2,$3,$4,$5)",[round,book,deal,e.roundName,e.opened]);
 for(const s of e.sides)await db.query("insert into app.deal_round_sides(book_id,round_id,deal_id,side_id,share_ppm) values($1,$2,$3,$4,$5)",[book,round,deal,localId(deal,"side",s.id),s.ppm]);
}

export async function prepareMirror(db:Connection,book:string,offer:string,body:unknown){
 const choice=selection.parse(body);
 const {rows:[row]}=await db.query("select app.mirror_event($1,$2) event,b.currency,b.start_date::text start from app.books b where b.id=$1",[book,offer]);
 const e=row?.event as Event|null;
 if(!e)throw new HttpError(404,"LINKED_DRAFT_UNAVAILABLE");
 const deal=localId(book,"deal",e.mine),round=localId(deal,"round",e.round);
 const command=(source:string)=>localId(deal,"command",source);
 if(!(await db.query("select app.mirror_offer_active($1,$2) ok",[book,offer])).rows[0].ok)throw new HttpError(409,"COPY_DECLINED");
 if(row.currency!==e.currency)throw new HttpError(422,"MATCHING_BOOK_CURRENCY_REQUIRED");
 if(!row.start||e.on<row.start)throw new HttpError(422,"CHECK_DESTINATION_OPENING_DATE");
 if(e.previous && !(await db.query("select 1 from app.commands where book_id=$1 and id=$2 and status='posted'",[book,command(e.previous)])).rowCount)
  throw new HttpError(409,"REVIEW_EARLIER_ROUND_EVENT_FIRST");
 if(choice.bank && !(await db.query("select 1 from app.sections where id=$1 and book_id=$2 and type='bank' and archived_at is null",[choice.bank,book])).rowCount)
  throw new HttpError(422,"CHOOSE_A_LOCAL_BANK");
 await ensureRound(db,book,e,deal,round);
 const fields=e.fields??{};
 const payload:Payload={...fields,round,occurredOn:e.on};
 mapSides(deal,fields,payload);
 if(fields.application)payload.application=command(fields.application);
 if(e.account&&e.applying){
  const account=localId(deal,"deal-account",e.account);
  const {rows:[mapping]}=await db.query("select account_id from app.deal_accounts where id=$1 and book_id=$2",[account,book]);
  if(mapping&&choice.applicationAccount&&mapping.account_id!==choice.applicationAccount)
   throw new HttpError(409,"APPLICATION_ACCOUNT_ALREADY_MAPPED");
  if(!mapping){
   let local=choice.applicationAccount;
   if(local){
    const {rows:[existing]}=await db.query("select id from app.application_accounts where id=$1 and book_id=$2 and archived_at is null",[local,book]);
    if(!existing)throw new HttpError(422,"CHOOSE_A_LOCAL_APPLICATION_ACCOUNT");
    if((await db.query("select 1 from app.deal_accounts where account_id=$1 and deal_id=$2",[local,deal])).rowCount)
     throw new HttpError(409,"APPLICATION_ACCOUNT_ALREADY_MAPPED");
   }else{
    const {rows:[created]}=await db.query("insert into app.application_accounts(book_id,label,holder_name) values($1,$2,$3) returning id",[book,choice.accountLabel??e.label!,choice.holder??""]);
    local=created.id;
   }
   await db.query("insert into app.deal_accounts(id,book_id,deal_id,account_id,responsible_side_id) values($1,$2,$3,$4,$5)",[account,book,deal,local,localId(deal,"side",e.applying)]);
  }
  payload.dealAccount=account;
 }
 if(choice.bank && ["deal.transfer","deal.apply","deal.result","deal.sale","deal.charge","deal.settle"].includes(e.type))payload.bank=choice.bank;
 if(e.type==="deal.revise"){
  const {rows:[fact]}=e.corrects?await db.query("select id from app.deal_proceeds where round_id=$1 and coalesce(posting_command_id,revision_command_id)=$2",[round,command(e.corrects)]):{rows:[]};
  if(!fact)throw new HttpError(409,"ORIGINAL_SALE_OR_CHARGE_REQUIRED");
  payload.proceeds=fact.id;payload.note="Correction confirmed in the source IPO round";
 }
 if(e.type==="deal.cancel")payload.note="Cancellation confirmed in the source IPO round";
 return {id:command(e.source),type:e.type,payload};
}

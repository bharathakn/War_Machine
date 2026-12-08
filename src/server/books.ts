import "server-only";
import { z } from "zod";
import {randomBytes,createHash} from "node:crypto";
import type {Connection} from "./db";
import {HttpError} from "./http";
import {makeDraft,confirm} from "./commands";

const id=z.uuid(), name=z.string().trim().min(1).max(80), date=z.iso.date(), hash=z.string().regex(/^[a-f0-9]{64}$/);
const amount=z.string().regex(/^-?\d{1,16}$/);
export async function bookRequest(db:Connection,user:string,book:string,path:string[],method:string,body:unknown,url:URL){
 id.parse(book);
 const {rows:[b]}=await db.query("select b.id,b.name,b.currency,time_zone,start_date::text,kind,approval_wait_days,app.book_role(id) role, app.can_write(id) writable, app.my_member_id(id) as member_id,c.decimals from app.books b join app.currencies c on c.code=b.currency where b.id=$1",[book]);
 if(!b)throw new HttpError(404,"NOT_FOUND");
 const action=path.join("/");
 const get=method==="GET";
 if(!get && !b.writable)throw new HttpError(403,"READ_ONLY");
 if(!get) await db.query("select app.lock_book($1)",[book]);
 const rows=async(sql:string,args:unknown[]=[book])=>(await db.query(sql,args)).rows;
 if(get && (action==="dashboard"||action==="workspace")){
  const [totals]=await rows("select * from app.book_totals($1)");
  const sections=await rows("select id,name,type,currency from app.sections where book_id=$1 and archived_at is null order by sort_order,name,id");
  const members=await rows("select member_id as id,full_name as name,role,user_id from app.book_people($1) where status='active' order by joined_at,member_id");
  const purposes=await rows("select id,name,target_minor from app.purposes where book_id=$1 and kind='user' and archived_at is null order by name");
  const parties=await rows("select id,display_name as name from app.parties where book_id=$1 and archived_at is null order by display_name");
  const loans=await rows("select l.id,p.display_name as name,l.status,l.principal_minor,l.disbursed_on::text from app.loans l join app.parties p on p.id=l.borrower_party_id where l.book_id=$1 order by l.created_at desc limit 100");
  return {book:b,totals,sections,members,purposes,parties,loans};
 }
 if(get && action==="timeline"){
  const cursor=z.string().regex(/^\d{1,18}$/).optional().parse(url.searchParams.get("before")??undefined);
  return rows("select t.id,t.item,t.kind,k.label,t.happened_on::text,t.seq,t.amount_minor,t.is_reversed from app.timeline t left join app.entry_kinds k on k.code=t.kind where t.book_id=$1 and ($2::bigint is null or t.seq<$2) order by t.seq desc limit 50",[book,cursor]);
 }
 if(get && action==="approvals")return rows("select a.id,a.command_id,a.action,a.status,a.payload_hash,a.override_after,c.preview,v.decision as my_vote from app.approvals a join app.commands c on c.id=a.command_id left join app.approval_votes v on v.approval_id=a.id and v.member_id=app.my_member_id(a.book_id) where a.book_id=$1 order by a.created_at desc limit 50");
 if(get && action==="checks")return rows("select c.id,s.name,c.as_of::text,c.result,c.expected_minor,c.actual_minor,c.difference_minor from app.checks c join app.sections s on s.id=c.section_id where c.book_id=$1 order by checked_at desc limit 50");
 if(get && action==="issues")return rows("select id,title,kind,status,amount_minor,created_at from app.issues where book_id=$1 order by created_at desc limit 50");
 if(get && action==="holdings")return rows("select s.id,s.name,s.type,coalesce(v.est_value,(select sum(b.balance) from app.balances(s.book_id) b where b.section_id=s.id and b.account in ('cash','on_hold')),0)::text as amount_minor from app.sections s left join app.section_values($1) v on v.section_id=s.id where s.book_id=$1 and s.archived_at is null order by s.sort_order,s.name");
 if(method==="PATCH"&&!action){
  if(b.role!=="admin")throw new HttpError(403,"ADMIN_REQUIRED");
  const p=z.strictObject({startDate:date}).parse(body);
  return (await rows("update app.books set start_date=$2 where id=$1 returning start_date::text",[book,p.startDate]))[0];
 }
 if(method!=="POST")throw new HttpError(404,"NOT_FOUND");
 if(action==="commands"){
  const p=z.strictObject({id,type:z.string().max(60),version:z.literal(1).optional(),payload:z.unknown()}).parse(body);
  return makeDraft(db,user,book,p.id,p.type,p.payload);
 }
 if(path.length===3 && path[0]==="commands" && path[2]==="confirm"){
  return confirm(db,user,book,id.parse(path[1]),z.strictObject({previewHash:hash}).parse(body).previewHash);
 }
 if(path.length===3 && path[0]==="approvals" && path[2]==="vote"){
  const p=z.strictObject({previewHash:hash,decision:z.enum(["approved","declined"]),note:z.string().max(500).optional()}).parse(body);
  const [a]=await rows("select command_id from app.approvals where book_id=$1 and id=$2",[book,id.parse(path[1])]);
  if(!a)throw new HttpError(404,"NOT_FOUND");
  return (await rows("select app.cast_vote($1,$2,$3,$4) as status",[path[1],p.previewHash,p.decision,p.note]))[0];
 }
 if(action==="sections"){
  const p=z.strictObject({name,type:z.enum(["bank","investment","physical","loans","deal","hold","other"])}).parse(body);
  return (await rows("insert into app.sections(book_id,name,type,currency) values($1,$2,$3,$4) returning id,name,type",[book,p.name,p.type,b.currency]))[0];
 }
 if(action==="purposes"||action==="parties"){
  const p=z.strictObject({name}).parse(body);
  const sql=action==="purposes"?"insert into app.purposes(book_id,name) values($1,$2) returning id,name":"insert into app.parties(book_id,display_name) values($1,$2) returning id,display_name as name";
  return (await rows(sql,[book,p.name]))[0];
 }
 if(action==="invitations"){
  const p=z.strictObject({kind:z.enum(["member","viewer","borrower","co_investor","deal_side"]),partyId:id.optional(),email:z.email().optional()}).parse(body);
  if(["member","viewer"].includes(p.kind)&&b.role!=="admin")throw new HttpError(403,"ADMIN_REQUIRED");
  const token=p.email?null:randomBytes(32).toString("base64url");
  const [invite]=await rows("insert into app.invitations(book_id,kind,party_id,invited_email,token_hash) values($1,$2,$3,$4,$5) returning id",[book,p.kind,p.partyId,p.email?.toLowerCase(),token&&createHash("sha256").update(token).digest()]);
  return {...invite,link:token?"/invite#"+token:null};
 }
 if(action==="checks"){
  const p=z.strictObject({sectionId:id,asOf:date,actualMinor:amount}).parse(body);
  const [s]=await rows("select type,name from app.sections where book_id=$1 and id=$2",[book,p.sectionId]);
  if(!s || !["bank","hold","investment","physical","other"].includes(s.type))throw new HttpError(422,"SECTION_NOT_SUPPORTED");
  const [v]=await rows("select coalesce((select est_value from app.section_values($1,$2) where section_id=$3),(select sum(balance) from app.balances($1,$2) where section_id=$3 and account in ('cash','on_hold')),0)::text amount",[book,p.asOf,p.sectionId]);
  const diff=BigInt(p.actualMinor)-BigInt(v.amount);
  const [check]=await rows("insert into app.checks(book_id,section_id,method,as_of,as_of_seq,expected_minor,actual_minor,difference_minor,result) select id,$2,'exact',$3,ledger_seq,$4,$5,$6,$7 from app.books where id=$1 returning id,result",[book,p.sectionId,p.asOf,v.amount,p.actualMinor,String(diff),diff?"mismatch":"match"]);
  if(diff)await db.query("insert into app.issues(book_id,kind,subject_kind,subject_id,title,amount_minor) values($1,'mismatch','check',$2,$3,$4)",[book,check.id,s.name+" balance differs",String(diff)]);
  return check;
 }
 throw new HttpError(404,"NOT_FOUND");
}

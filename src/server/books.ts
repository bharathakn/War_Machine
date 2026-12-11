import "server-only";
import { z } from "zod";
import {randomBytes,createHash} from "node:crypto";
import type {Connection} from "./db";
import {HttpError} from "./http";
import {paymentMethods,payTo} from "./payment-methods";
import {ordinaryDraft} from "./personal-home";
import {splitChoices} from "./payouts";
import {prepareMirror} from "./mirror";
import {draftMove,moveOptions} from "./moves";
import {configureDeal,dealOptions} from "./deals";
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
 if(method==="POST"&&path.length===3&&path[0]==="splits"&&path[2]==="choice"){
  const {withdrawMinor}=z.strictObject({withdrawMinor:z.string().regex(/^(0|[1-9]\d{0,15})$/)}).parse(body);
  const split=id.parse(path[1]);
  if(!(await rows("select id from app.profit_splits where book_id=$1 and id=$2",[book,split])).length)throw new HttpError(404,"NOT_FOUND");
  await db.query("select app.choose_withdrawal($1,$2)",[split,withdrawMinor]);
  return {saved:true};
 }
 if(get&&action==="my-drafts"){
  if(!b.writable)return [];
  const offset=z.coerce.number().int().min(0).max(1000000).parse(url.searchParams.get("offset")??0);
  return rows(`select c.id,c.preview,c.preview_hash from app.commands c where c.book_id=$1 and ${ordinaryDraft} order by c.created_at desc,c.id limit 25 offset $2`,[book,offset]);
 }
 if(get&&action==="move-sections")return moveOptions(db,book);
 if(method==="POST"&&action==="move-sections")return draftMove(db,book,body);
 if(get && (action==="dashboard"||action==="workspace")){
  const [totals]=await rows("select * from app.book_totals($1)");
  const currencies=await rows("select code,decimals from app.currencies order by code",[]);
  const sections=await rows("select id,name,type,currency,quantity_unit,holder_name,real_account_id from app.sections where book_id=$1 and archived_at is null order by sort_order,name,id");
  const members=await rows("select member_id as id,full_name as name,role,user_id from app.book_people($1) where status='active' order by joined_at,member_id");
  const purposes=await rows("select id,name,target_minor from app.purposes where book_id=$1 and kind='user' and archived_at is null order by name");
  const parties=await rows("select id,display_name as name from app.parties where book_id=$1 and archived_at is null order by display_name");
  const loans=await rows("select l.id,p.display_name as name,l.status,l.manager_member_id=app.my_member_id(l.book_id) as managed,l.pay_to,l.principal_minor,l.disbursed_on::text,(select a.id from app.agreements a where a.loan_id=l.id and a.status='accepted' order by a.terms_version desc limit 1) as agreement from app.loans l join app.parties p on p.id=l.borrower_party_id where l.book_id=$1 order by l.created_at desc limit 100");
  const reports=await rows("select r.id,r.loan_id,r.paid_on::text,r.amount_minor,r.principal_minor,r.interest_minor,r.proof_file_id,p.display_name as name,r.note from app.loan_reports r join app.loans l on l.id=r.loan_id join app.parties p on p.id=l.borrower_party_id where r.book_id=$1 and r.status='pending' order by r.created_at");
  const funders=await rows("select f.id,p.display_name as name,f.loan_id from app.loan_funders f join app.parties p on p.id=f.party_id where f.book_id=$1 order by f.loan_id,f.position");
  const realAccounts=await rows("select id,label as name,untracked_other_money from app.real_accounts where registered_by=app.current_user_id() and currency=$1 and archived_at is null order by label",[b.currency]);
  const valuations=await rows("select v.id,v.section_id,v.value_minor,v.native_minor,s.currency native_currency,trim_scale(v.fx_rate)::text fx_rate,s.name||' · '||v.as_of::text||' · #'||v.seq as name from app.valuations v join app.sections s on s.id=v.section_id where v.book_id=$1 and not exists(select 1 from app.valuations n where n.supersedes_id=v.id) order by v.seq desc");
  return {book:b,splitChoices:b.kind==="partnership"?await splitChoices(db,book):[],currencies,paymentMethods:await paymentMethods(db),realAccounts,valuations,totals,sections,members,purposes,parties,loans,reports,funders,...await dealOptions(db,book)};
 }
 if(get && action==="imports"){
  const before=id.optional().parse(url.searchParams.get("before")??undefined);
  return rows("select r.id,r.row_no,r.occurred_on::text,r.amount_minor,r.parsed,r.error,r.command_id,c.status,c.preview,c.preview_hash,c.actor_id=app.current_user_id() as author from app.import_rows r left join app.commands c on c.id=r.command_id where r.book_id=$1 and ($2::uuid is null or r.id<$2) order by r.id desc limit 50",[book,before]);
 }
 if(get&&action==="linked-drafts")return rows(`select c.id,c.payload,c.type,c.copy_declined,review.id as review_id,review.status,review.preview,review.preview_hash
   from app.commands c left join app.commands review on review.book_id=c.book_id and review.source_key='reviewed:'||c.id
   where c.book_id=$1 and c.source='linked' and c.actor_id=app.current_user_id()
   order by case when review.status='posted' or c.copy_declined then 1 else 0 end,
     c.payload->>'round',coalesce((c.payload->>'order')::bigint,0),coalesce((c.payload->>'postedAt')::timestamptz,c.created_at),c.id limit 50 offset $2`,[book,z.coerce.number().int().min(0).max(1000000).parse(url.searchParams.get('offset')??0)]);
 if(method==="POST"&&action==="linked-drafts/sync")return (await rows("select app.sync_deal_offers($1) added"))[0];
 if(method==="POST"&&path[0]==="linked-drafts"&&path.length===3){
  const offer=id.parse(path[1]);
  if(path[2]==="preview"){
   const copy=await prepareMirror(db,book,offer,body);
   return makeDraft(db,user,book,copy.id,copy.type,copy.payload,undefined,offer,true);
  }
  if(path[2]==="decision"){
   const {decline}=z.strictObject({decline:z.boolean()}).parse(body);
   const [saved]=await rows(`update app.commands c set copy_declined=$3 where c.id=$2 and c.book_id=$1 and c.source='linked'
    and c.type='linked.deal_event' and c.actor_id=app.current_user_id() and c.status='draft'
    and not exists(select 1 from app.commands review where review.book_id=c.book_id and review.source_key='reviewed:'||c.id and review.status<>'draft')
    returning c.id`,[book,offer,decline]);
   if(!saved)throw new HttpError(409,"COPY_DECISION_UNAVAILABLE");
   return saved;
  }
 }
 if(get&&path[0]==="entries"&&path.length===3&&path[2]==="amendment"){
  const {correctable}=await import("./corrections");
  const record=await correctable(db,book,id.parse(path[1]));
  return {type:record.type,payload:record.payload};
 }
 if(get && action==="timeline"){
  const cursor=z.string().regex(/^\d{1,18}$/).optional().parse(url.searchParams.get("before")??undefined);
  return rows(`select t.id,t.item,t.kind,k.label,t.happened_on::text,t.seq,t.amount_minor,t.is_reversed,
    coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('section_id',l.section_id,'amount_minor',l.amount_minor::text,'native_minor',l.native_minor::text,
      'native_currency',l.native_currency,'fx_rate',trim_scale(l.fx_rate)::text,'movement_native_abs',l.movement_native_abs::text,'movement_fx_rate',trim_scale(l.movement_fx_rate)::text)) order by l.line_no)
      from app.entry_lines l where t.item='entry' and l.entry_id=t.id and l.native_minor is not null),
      (select jsonb_build_array(jsonb_build_object('section_id',v.section_id,'amount_minor',v.value_minor::text,'native_minor',v.native_minor::text,'native_currency',s.currency,'fx_rate',trim_scale(v.fx_rate)::text))
       from app.valuations v join app.sections s on s.id=v.section_id where t.item='valuation' and v.id=t.id and v.native_minor is not null),'[]'::jsonb) native,(select coalesce(jsonb_agg(a.file_id),'[]'::jsonb) from app.attachments a where a.subject_kind='entry' and a.subject_id=t.id and a.book_id=t.book_id) files from app.timeline t left join app.entry_kinds k on k.code=t.kind where t.book_id=$1 and ($2::bigint is null or t.seq<$2) order by t.seq desc limit 50`,[book,cursor]);
 }
 if(get && action==="approvals")return rows("select a.id,a.command_id,a.action,a.status,a.payload_hash,a.override_after,(c.actor_id=app.current_user_id()) as author,c.status as command_status,(select jsonb_agg(jsonb_build_object('id',av.member_id,'decision',av.decision)) from app.approval_votes av where av.approval_id=a.id) votes,c.preview,v.decision as my_vote from app.approvals a join app.commands c on c.id=a.command_id left join app.approval_votes v on v.approval_id=a.id and v.member_id=app.my_member_id(a.book_id) where a.book_id=$1 order by a.created_at desc limit 50");
 if(get&&action==="corrections")return rows("select c.id,c.entry_id,c.reason,c.action,c.status,c.replacement,e.occurred_on::text as day from app.corrections c join app.entries e on e.id=c.entry_id where c.book_id=$1 order by c.proposed_at desc limit 50");
 if(get && action==="checks")return rows("select c.id,s.name,c.as_of::text,c.result,c.expected_minor,c.actual_minor,c.difference_minor from app.checks c join app.sections s on s.id=c.section_id where c.book_id=$1 order by checked_at desc limit 50");
 if(get && action==="issues")return rows("select id,title,kind,status,amount_minor,created_at from app.issues where book_id=$1 order by created_at desc limit 50");
 if(get && action==="member-balances")return rows("select p.member_id id,p.full_name name,coalesce(c.capital,0)::text capital,coalesce(c.owed_to_member,0)::text owed from app.book_people($1) p left join app.member_capital($1) c on c.member_id=p.member_id order by p.joined_at,p.member_id");
 if(get && action==="holdings")return rows("select s.id,s.name,s.type,s.currency,s.holder_name,s.quantity_unit,(select sum(l.native_minor)::text from app.entry_lines l where l.section_id=s.id and l.account in ('cash','on_hold')) native_balance,last_value.native_minor statement_native,last_value.fx_rate statement_rate,(select trim_scale(sum(l.quantity))::text from app.entry_lines l where l.section_id=s.id) quantity,v.cost,v.est_value,v.valued_on::text as valued,coalesce(v.est_value,(select sum(b.balance) from app.balances(s.book_id) b where b.section_id=s.id and b.account in ('cash','on_hold')),0)::text as amount_minor from app.sections s left join app.section_values($1) v on v.section_id=s.id left join lateral (select f.native_minor,trim_scale(f.fx_rate)::text fx_rate from app.valuations f where f.section_id=s.id and f.value_minor is not null and not exists(select 1 from app.valuations n where n.supersedes_id=f.id) order by f.as_of desc,f.position_seq desc limit 1) last_value on true where s.book_id=$1 and s.archived_at is null order by s.sort_order,s.name");
 if(method==="PATCH"&&!action){
  if(b.role!=="admin")throw new HttpError(403,"ADMIN_REQUIRED");
  const p=z.strictObject({startDate:date}).parse(body);
  return (await rows("update app.books set start_date=$2 where id=$1 returning start_date::text",[book,p.startDate]))[0];
 }
 if(method!=="POST")throw new HttpError(404,"NOT_FOUND");
 if(path.length===3&&path[0]==="loans"&&path[2]==="payment-details"){
  const p=z.strictObject({method:id.nullable()}).parse(body);
  const details=p.method?await payTo(db,p.method):null;
  const updated=await db.query("update app.loans set pay_to=$3 where id=$1 and book_id=$2 and manager_member_id=app.my_member_id($2)",[id.parse(path[1]),book,details]);
  if(!updated.rowCount)throw new HttpError(403,"ONLY_LENDING_PARTNER");return {saved:true};
 }
 if(path.length===3&&path[0]==="reports"&&path[2]==="reject"){
  const p=z.strictObject({reason:name}).parse(body);
  const [r]=await rows("update app.loan_reports set status='rejected',decision_note=$3 where book_id=$1 and id=$2 and status='pending' returning id,reported_by",[book,id.parse(path[1]),p.reason]);
  if(!r)throw new HttpError(409,"REPORT_UNAVAILABLE");
  await db.query("insert into app.issues(book_id,kind,subject_kind,subject_id,title,details) values($1,'payment_disputed','report',$2,'Reported repayment disputed',$3)",[book,r.id,p.reason]);
  await db.query("select app.notify($1,$2,'payment.decided','{}','/workspace?tab=loans',$3,array['email','push'],2::smallint)",[r.reported_by,book,"report:"+r.id]);
  return {saved:true};
 }
 if(path[0]==="entries"&&path.length===3){
  const target=id.parse(path[1]);const [entry]=await rows("select id from app.entries where id=$1 and book_id=$2",[target,book]);
  if(!entry)throw new HttpError(404,"NOT_FOUND");
  if(path[2]==="ack"){await db.query("insert into app.entry_acks(book_id,entry_id,member_id) values($1,$2,app.my_member_id($1)) on conflict do nothing",[book,target]);return {saved:true};}
  if(path[2]==="dispute"){
   const p=z.strictObject({reason:z.string().trim().min(3).max(500)}).parse(body);
   await db.query("insert into app.issues(book_id,kind,subject_kind,subject_id,title,details,dedupe_key) values($1,'disagreement','entry',$2,'Disputed entry',$3,$4) on conflict do nothing",[book,target,p.reason,"dispute:"+target+":"+user]);return {saved:true};
  }
  if(path[2]==="correction"){
   const {correctable}=await import("./corrections");await correctable(db,book,target);
   const p=z.strictObject({action:z.enum(["archive","restore","amend"]),reason:z.string().trim().min(3).max(500),amountMinor:amount.optional()}).parse(body);
   if(p.action==="amend"&&(!p.amountMinor||BigInt(p.amountMinor)<=0n))throw new HttpError(422,"AMOUNT_REQUIRED");
   return (await rows("insert into app.corrections(book_id,entry_id,action,reason,replacement) values($1,$2,$3,$4,$5) returning id",[book,target,p.action,p.reason,p.action==="amend"?JSON.stringify({amountMinor:p.amountMinor}):null]))[0];
  }
 }
 if(path[0]==="issues"&&path.length===3&&path[2]==="resolve"){
  const p=z.strictObject({reason:z.string().trim().min(3).max(500)}).parse(body);
  const [r]=await rows("update app.issues set status='resolved',resolution=$3 where book_id=$1 and id=$2 and status='open' returning id",[book,id.parse(path[1]),p.reason]);if(!r)throw new HttpError(404,"NOT_FOUND");return r;
 }
 if(action==="commands"){
  const p=z.strictObject({id,type:z.string().max(60),version:z.literal(1).optional(),importRow:id.optional(),linkedId:id.optional(),payload:z.unknown()}).parse(body);
  return makeDraft(db,user,book,p.id,p.type,p.payload,p.importRow,p.linkedId);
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
 if(path[0]==="members"&&path.length===2){
  const p=z.strictObject({role:z.enum(["admin","member","viewer"]),status:z.enum(["active","removed"])}).parse(body);
  if(b.kind!=="partnership"||b.role!=="admin")throw new HttpError(403,"ADMIN_REQUIRED");
  const [member]=await rows("select id from app.book_members where id=$1 and book_id=$2",[id.parse(path[1]),book]);
  if(!member)throw new HttpError(404,"NOT_FOUND");
  await db.query("select app.set_member($1,$2,$3)",[member.id,p.role,p.status]);return {saved:true};
 }
 if(path[0]==="approvals"&&path.length===3&&["override","cancel"].includes(path[2])){
  if(!(await rows("select id from app.approvals where id=$1 and book_id=$2",[id.parse(path[1]),book])).length)throw new HttpError(404,"NOT_FOUND");
  if(path[2]==="cancel"){
   const {reason}=z.strictObject({reason:name}).parse(body);
   await db.query("select app.cancel_approval($1,$2)",[path[1],reason]);
   await db.query("update app.commands c set status='cancelled' from app.approvals a where a.id=$1 and c.id=a.command_id and c.status='needs_approval'",[path[1]]);
   await db.query("update app.profit_splits s set status='cancelled' from app.approvals a where a.id=$1 and a.command_id=s.command_id and s.status='proposed'",[path[1]]);
   return {saved:true};
  }
  const p=z.strictObject({member:id,previewHash:hash,reason:z.string().trim().min(3).max(500)}).parse(body);
  const [v]=await rows("select app.override_vote($1,$2,$3,$4) status",[path[1],p.member,p.previewHash,p.reason]);
  await db.query("select app.notify(user_id,book_id,'approval.overridden','{}','/workspace?tab=approvals',$2,array['email','push'],1::smallint) from app.book_members where id=$1",[p.member,"override:"+path[1]+":"+p.member]);return v;
 }
 if(["deals","deal-rounds","deal-accounts"].includes(action))return configureDeal(db,book,action,body);
 if(action==="sections"){
  const p=z.strictObject({name,type:z.enum(["bank","investment","physical","loans","deal","hold","other"]),unit:name.optional(),holder:name.optional(),currency:z.string().regex(/^[A-Z]{3}$/).optional()}).parse(body);
  if(p.currency&&p.currency!==b.currency&&["loans","deal"].includes(p.type))throw new HttpError(422,"SECTION_REQUIRES_BOOK_CURRENCY");
  if(p.unit&&p.type!=="physical")throw new HttpError(422,"QUANTITY_REQUIRES_PHYSICAL_SECTION");
  return (await rows("insert into app.sections(book_id,name,type,currency,quantity_unit,holder_name) values($1,$2,$3,$4,$5,$6) returning id,name,type,currency",[book,p.name,p.type,p.currency??b.currency,p.unit,p.holder]))[0];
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
 if(action==="real-accounts"){
  const p=z.strictObject({label:name,holder:name,untracked:z.boolean()}).parse(body);
  return (await rows("insert into app.real_accounts(label,holder_name,currency,untracked_other_money) values($1,$2,$3,$4) returning id",[p.label,p.holder,b.currency,p.untracked]))[0];
 }
 if(action==="link-account"){
  const p=z.strictObject({section:id,account:id}).parse(body);
  const [linked]=await rows("update app.sections set real_account_id=$3 where book_id=$1 and id=$2 and type='bank' returning id",[book,p.section,p.account]);
  if(!linked)throw new HttpError(404,"NOT_FOUND");return linked;
 }
 if(action==="checks"){
  const p=z.strictObject({sectionId:id,asOf:date,actualMinor:amount,method:z.enum(["exact","whole_account","covers_portion"]).default("exact")}).parse(body);
  const [s]=await rows("select type,name,real_account_id from app.sections where book_id=$1 and id=$2",[book,p.sectionId]);
  if(!s || !["bank","hold","investment","physical","other"].includes(s.type))throw new HttpError(422,"SECTION_NOT_SUPPORTED");
  const [v]=await rows("select coalesce((select est_value from app.section_values($1,$2) where section_id=$3),(select sum(balance) from app.balances($1,$2) where section_id=$3 and account in ('cash','on_hold')),0)::text amount",[book,p.asOf,p.sectionId]);
  let expected=BigInt(v.amount);
  if(p.method!=="exact"){
   const [reg]=await rows("select id,untracked_other_money from app.real_accounts where id=$1 and registered_by=app.current_user_id()",[s.real_account_id]);
   if(!reg||s.type!=="bank"||p.method==="whole_account"&&reg.untracked_other_money)throw new HttpError(422,"REGISTERED_ACCOUNT_REQUIRED");
   const [total]=await rows("select coalesce(sum(a.balance),0) n from app.sections s join lateral app.balances(s.book_id,$2) a on a.section_id=s.id and a.account='cash' where s.real_account_id=$1",[reg.id,p.asOf]);expected=BigInt(total.n);
  }
  const difference=BigInt(p.actualMinor)-expected;
  const diff=p.method==="covers_portion"&&difference>=0n?0n:difference;
  const result=diff?"mismatch":p.method==="covers_portion"?"covered":"match";
  const [check]=await rows("insert into app.checks(book_id,section_id,method,as_of,as_of_seq,expected_minor,actual_minor,difference_minor,result) select id,$2,$8,$3,ledger_seq,$4,$5,$6,$7 from app.books where id=$1 returning id,result",[book,p.sectionId,p.asOf,v.amount,p.method==="exact"?p.actualMinor:null,String(diff),result,p.method]);
  if(diff)await db.query("insert into app.issues(book_id,kind,subject_kind,subject_id,title,amount_minor) values($1,'mismatch','check',$2,$3,$4)",[book,check.id,s.name+" balance differs",String(diff)]);
  return check;
 }
 throw new HttpError(404,"NOT_FOUND");
}

import "server-only";
import {categoryNames,marketId} from "@/contracts/categories";
import { z } from "zod";
import {randomBytes,createHash} from "node:crypto";
import type {Connection} from "./db";
import {HttpError} from "./http";
import {paymentMethods,payTo} from "./payment-methods";
import {timeline,timelineOptions} from "./timeline";
import {holdings} from "./holdings";
import {scheduledLoans} from "./scheduled-loans";
import {ordinaryDraft} from "./personal-home";
import {splitChoices} from "./payouts";
import {localApplication,prepareMirror} from "./mirror";
import {draftMove,moveOptions} from "./moves";
import {manageRecord,deletedRecords} from "./records";
import {ipoBanks} from "./ipo-banks";
import {configureDeal,dealOptions} from "./deals";
import {makeDraft,confirm} from "./commands";

const id=z.uuid(), name=z.string().trim().min(1).max(80), date=z.iso.date(), hash=z.string().regex(/^[a-f0-9]{64}$/);
const amount=z.string().regex(/^-?\d{1,16}$/);
export async function bookRequest(db:Connection,user:string,book:string,path:string[],method:string,body:unknown,url:URL){
 id.parse(book);
 const {rows:[b]}=await db.query("select b.id,b.name,b.archived_at,b.currency,time_zone,start_date::text,kind,approval_wait_days,app.book_role(id) role, app.can_write(id) writable, app.my_member_id(id) as member_id,c.decimals from app.books b join app.currencies c on c.code=b.currency where b.id=$1",[book]);
 if(!b)throw new HttpError(404,"NOT_FOUND");
 const action=path.join("/");
 if(method==="POST"&&(action==="archive"||action==="restore")){
  if(b.kind!=="partnership"||b.role!=="admin")throw new HttpError(403,"ADMIN_REQUIRED");
  const confirmation=z.strictObject({name}).parse(body);
  await db.query("select app.set_partnership_archive($1,$2,$3)",[book,confirmation.name,action==="archive"]);
  return {saved:true};
 }
 if(b.archived_at)throw new HttpError(404,"BOOK_ARCHIVED");
 const get=method==="GET";
 if(!get && !b.writable)throw new HttpError(403,"READ_ONLY");
 if(!get) await db.query("select app.lock_book($1)",[book]);
 const rows=async(sql:string,args:unknown[]=[book])=>(await db.query(sql,args)).rows;
 if(action==="position"&&(get||method==="POST"))return (await import("./position")).positionRequest(db,book,user,get,body);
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
  return rows(`select c.id,c.type,c.preview,c.preview_hash,case when c.source_key is null then c.payload end payload from app.commands c where c.book_id=$1 and ${ordinaryDraft} order by c.created_at desc,c.id limit 25 offset $2`,[book,offset]);
 }
 if(get&&action==="ipo-banks")return ipoBanks(db,book,date.parse(url.searchParams.get("on")));
 if(get&&action==="move-sections")return moveOptions(db,book);
 if(method==="POST"&&action==="move-sections")return draftMove(db,book,body);
 if(get && (action==="dashboard"||action==="workspace")){
  const [totals]=await rows("select * from app.book_totals($1)");
  const currencies=await rows("select code,decimals from app.currencies order by code",[]);
  const sections=await rows("select id,name,type,currency,quantity_unit,holder_name,real_account_id from app.sections where book_id=$1 and archived_at is null order by sort_order,name,id");
  const members=await rows("select member_id as id,full_name as name,role,user_id,(joined_at at time zone (select time_zone from app.books where id=$1))::date::text joined_on from app.book_people($1) where status='active' order by joined_at,member_id");
  const purposes=await rows(`select p.id,p.name,p.target_minor,coalesce(b.reserved,0) reserved
   from app.purposes p left join (select purpose_id,sum(balance) reserved from app.balances($1)
    where account='cash' and purpose_id is not null group by purpose_id) b on b.purpose_id=p.id
   where p.book_id=$1 and p.kind='user' and p.archived_at is null order by p.name,p.id`);
  const [performance]=await rows(`with period as (
   select max(to_on) last_split,app.book_today($1) today from app.profit_splits where book_id=$1 and status='locked')
   select period_start::text start,today::text through,
    exists(select 1 from app.profit_splits where book_id=$1 and status='proposed') split_pending,
    before.realised,before.unrealised,before.interest,before.spent,
    (select count(*)::int from app.issues where book_id=$1 and status='open') open_issues,
    (select count(*)::int from app.approvals where book_id=$1 and status='pending') pending_approvals,
    (select concat(s.name,' · ',c.as_of,' · ',c.result) from app.checks c join app.sections s on s.id=c.section_id where c.book_id=$1 order by c.checked_at desc,c.id desc limit 1) last_check,
    (select count(*)::int from app.loans l join app.parties p on p.id=l.borrower_party_id where l.book_id=$1 and l.archived_at is null and p.linked_user_id is not null) linked_loans,
    (select count(*)::int from app.loans where book_id=$1 and archived_at is null) loan_count,
    (select coalesce(sum(balance),0) from app.balances($1) where account='loan_writeoff') written_off,
    (select coalesce(sum(paid_out),0) from app.member_capital($1)) paid_out
   from period cross join lateral (
    select case when $2::date is null then null when $3::boolean then greatest($2::date,date_trunc('month',today)::date)
     else coalesce(last_split+1,$2::date) end as period_start
   ) d cross join lateral app.book_totals($1,coalesce(period_start-1,today)) before`,[book,b.start_date,b.kind==="personal"]);
  const schedules=await scheduledLoans(db,false,book);
  const byLoan=new Map(schedules.map(l=>[l.id,l.state]));
  if(performance)performance.overdue=schedules.filter(l=>l.state.overdue).length;
  const parties=await rows("select id,display_name as name from app.parties where book_id=$1 and archived_at is null order by display_name");
  const loans=await rows(`select l.id,l.borrower_party_id,p.display_name as name,l.status,l.manager_member_id=app.my_member_id(l.book_id) as managed,
    (app.is_admin($1) or l.created_by=app.current_user_id() or l.manager_member_id=app.my_member_id(l.book_id)) can_manage,
    l.pay_to,l.principal_minor,l.disbursed_on::text,coalesce(b.outstanding,0) outstanding,coalesce(b.received,0) received,
    (select a.id from app.agreements a where a.loan_id=l.id and a.status='accepted' order by a.terms_version desc limit 1) as agreement
    from app.loans l join app.parties p on p.id=l.borrower_party_id
    left join (select loan_id,sum(balance) filter(where account='loan_receivable') outstanding,
     -sum(balance) filter(where account='interest_income') received from app.balances($1) group by loan_id) b on b.loan_id=l.id
    where l.book_id=$1 and l.archived_at is null order by l.created_at desc,l.id`);
  for(const loan of loans){
   const state=byLoan.get(loan.id);
   loan.next=state?.next??null;
   loan.overdue=state?.overdue??false;
   loan.arrears=String(state?.arrears??0);
  }
  const reports=await rows("select r.id,r.loan_id,r.paid_on::text,r.amount_minor,r.principal_minor,r.interest_minor,r.proof_file_id,p.display_name as name,r.note from app.loan_reports r join app.loans l on l.id=r.loan_id join app.parties p on p.id=l.borrower_party_id where r.book_id=$1 and r.status='pending' order by r.created_at");
  const funders=await rows("select f.id,p.display_name as name,f.loan_id from app.loan_funders f join app.parties p on p.id=f.party_id where f.book_id=$1 and exists(select 1 from app.loans l where l.id=f.loan_id and l.archived_at is null) order by f.loan_id,f.position");
  const realAccounts=await rows("select id,label as name,untracked_other_money from app.real_accounts where registered_by=app.current_user_id() and currency=$1 and archived_at is null order by label",[b.currency]);
  const valuations=await rows("select v.id,v.section_id,v.value_minor,v.native_minor,s.currency native_currency,trim_scale(v.fx_rate)::text fx_rate,s.name||' · '||v.as_of::text||' · #'||v.seq as name from app.valuations v join app.sections s on s.id=v.section_id where v.book_id=$1 and s.archived_at is null and not exists(select 1 from app.valuations n where n.supersedes_id=v.id) order by v.seq desc");
  const pendingInvitations=b.writable?await rows(`select i.id,i.kind,i.status,i.created_at,
    coalesce(p.display_name,i.invited_email,'Invitation link') as name from app.invitations i
    left join app.parties p on p.book_id=i.book_id and p.id=i.party_id
    where i.book_id=$1 and i.status in ('pending','claimed') and i.expires_at>now()
    and (i.created_by=app.current_user_id() or app.is_admin($1)) order by i.created_at desc`):[];
  // Include names for held cash in reviews without offering system reserves in input fields.
  const cashPurposes=await rows("select id,name,kind as type from app.purposes where book_id=$1 and archived_at is null");
  const names={...categoryNames,...Object.fromEntries((await rows("select category,name from app.category_names where book_id=$1")).map(r=>[r.category,r.name]))};
  const [opening]=await rows(`select exists(select from app.commands where book_id=$1 and type='position.start' and status='posted') as "hasPosition",
   not exists(select from app.entries where book_id=$1) and not exists(select from app.valuations where book_id=$1) as "canStart"`);
  if(opening.hasPosition){
   const capital=await rows(`select r->>'member' as member from app.commands c cross join lateral jsonb_array_elements(c.payload#>'{position,rows}') r
    where c.book_id=$1 and c.type='position.start' and c.status='posted' and r->>'kind'='capital'`);
   for(const m of members)if(capital.some(r=>r.member===m.id))m.joined_on=b.start_date;
  }
  return {...opening,book:b,categoryNames:names,cashPurposes,pendingInvitations,deletedRecords:b.writable?await deletedRecords(db,book):[],performance,headings:(await rows("select id,name from app.headings where book_id=$1 and archived_at is null order by sort_order,name,id")).map(h=>{
   const market=marketId(h.name);
   return market?{...h,market,name:names[market]}:h;
  }),splitChoices:b.kind==="partnership"?await splitChoices(db,book):[],currencies,paymentMethods:await paymentMethods(db),realAccounts,valuations,totals,sections,members,purposes,parties,loans,reports,funders,...await dealOptions(db,book)};
 }
 if(get && action==="imports"){
  const before=id.optional().parse(url.searchParams.get("before")??undefined);
  return rows("select r.id,r.row_no,r.occurred_on::text,r.amount_minor,r.parsed,r.error,r.command_id,c.status,c.preview,c.preview_hash,c.actor_id=app.current_user_id() as author from app.import_rows r left join app.commands c on c.id=r.command_id where r.book_id=$1 and ($2::uuid is null or r.id<$2) order by r.id desc limit 50",[book,before]);
 }
 if(get&&action==="linked-drafts")return (await rows(`select c.id,c.payload,c.type,c.copy_declined,review.id as review_id,review.status,review.preview,review.preview_hash,
   case when c.type='linked.deal_event' and c.payload->>'type'='deal.apply' and (review.id is null or review.status='draft')
     then app.mirror_event($1,c.id) end as mirror_event
   from app.commands c left join app.commands review on review.book_id=c.book_id and review.source_key='reviewed:'||c.id
   where c.book_id=$1 and c.source='linked' and c.actor_id=app.current_user_id()
   order by case when review.status='posted' or c.copy_declined then 1 else 0 end,
     c.payload->>'round',coalesce((c.payload->>'order')::bigint,0),coalesce((c.payload->>'postedAt')::timestamptz,c.created_at),c.id limit 50 offset $2`,[book,z.coerce.number().int().min(0).max(1000000).parse(url.searchParams.get('offset')??0)]))
   .map(({mirror_event,...r})=>mirror_event?{...r,application:localApplication(book,mirror_event)}:r);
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
 if(get && action==="timeline")return timeline(db,book,url.searchParams);
 if(get && action==="timeline-options")return timelineOptions(db,book);
 if(get && action==="approvals")return rows("select a.id,a.command_id,a.action,a.status,a.payload_hash,a.override_after,(c.actor_id=app.current_user_id()) as author,c.status as command_status,(select jsonb_agg(jsonb_build_object('id',av.member_id,'decision',av.decision)) from app.approval_votes av where av.approval_id=a.id) votes,c.preview,v.decision as my_vote from app.approvals a join app.commands c on c.id=a.command_id left join app.approval_votes v on v.approval_id=a.id and v.member_id=app.my_member_id(a.book_id) where a.book_id=$1 order by a.created_at desc limit 50");
 if(get&&action==="corrections")return rows("select c.id,c.entry_id,c.reason,c.action,c.status,c.replacement,e.occurred_on::text as day from app.corrections c join app.entries e on e.id=c.entry_id where c.book_id=$1 order by c.proposed_at desc limit 50");
 if(get && action==="audit"){
  const before=z.string().regex(/^\d{1,18}$/).optional().parse(url.searchParams.get("before")??undefined);
  return rows(`select a.id::text,a.at,a.table_name,a.action,p.full_name actor,
   array(select jsonb_object_keys(a.changed) order by 1) fields
   from app.audit_events a left join app.book_people($1) p on p.user_id=a.actor_id
   where a.chain_id=$1 and a.scope='book' and ($2::bigint is null or a.id<$2)
   order by a.id desc limit 51`,[book,before]);
 }
 if(get && action==="checks")return rows("select c.id,s.name,c.as_of::text,c.result,c.expected_minor,c.actual_minor,c.difference_minor from app.checks c join app.sections s on s.id=c.section_id where c.book_id=$1 order by checked_at desc limit 50");
 if(get && action==="issues")return rows("select id,title,kind,status,amount_minor,created_at from app.issues where book_id=$1 order by created_at desc limit 50");
 if(get && action==="capital-history" && b.kind==="partnership"){
  // Mirror member_capital, including signed reversals. Reimbursements are separate liabilities.
  return rows(`with movements as (
    select e.id,e.occurred_on,e.seq,e.note,e.reason,e.reverses_entry_id is not null as reversal,
           l.account,-sum(l.amount_minor) as change_minor
    from app.entry_lines l join app.entries e on e.book_id=l.book_id and e.id=l.entry_id
    where l.book_id=$1 and l.member_id=$2 and l.account like 'capital%'
    group by e.id,e.occurred_on,e.seq,e.note,e.reason,e.reverses_entry_id,l.account
   )
   select id,occurred_on::text as day,note,reason,reversal,account,change_minor::text as amount,
          (sum(change_minor) over(order by occurred_on,seq,account))::text as balance
   from movements order by occurred_on desc,seq desc,account desc`,[book,id.parse(url.searchParams.get("member"))]);
 }
 if(get && action==="member-balances")return rows("select p.member_id id,p.full_name name,coalesce(c.capital,0)::text capital,coalesce(c.owed_to_member,0)::text owed,coalesce(c.contributed,0)::text contributed,coalesce(c.withdrawn,0)::text withdrawn,coalesce(c.allocated,0)::text allocated,coalesce(c.paid_out,0)::text paid_out,round(100*c.contributed/nullif(sum(c.contributed) over(),0),2)::text contribution_share from app.book_people($1) p left join app.member_capital($1) c on c.member_id=p.member_id order by p.joined_at,p.member_id");
 if(get && action==="holdings")return holdings(db,book);
 const targetMinor=z.string().regex(/^\d{1,16}$/).nullable();
 if(method==="PATCH"&&path.length===2&&path[0]==="purposes"){
  const p=z.strictObject({targetMinor}).parse(body);
  const [updated]=await rows("update app.purposes set target_minor=$3 where book_id=$1 and id=$2 and kind='user' and archived_at is null returning id,target_minor",[book,id.parse(path[1]),p.targetMinor]);
  if(!updated)throw new HttpError(404,"NOT_FOUND");
  return updated;
 }
 if(method==="PATCH"&&!action){
  if(b.role!=="admin")throw new HttpError(403,"ADMIN_REQUIRED");
  if(typeof body==="object"&&body&&"name" in body){
   const p=z.strictObject({name}).parse(body);
   return (await rows("update app.books set name=$2 where id=$1 returning name",[book,p.name]))[0];
  }
  const p=z.strictObject({startDate:date}).parse(body);
  return (await rows("update app.books set start_date=$2 where id=$1 returning start_date::text",[book,p.startDate]))[0];
 }
 if(method!=="POST")throw new HttpError(404,"NOT_FOUND");
 if(path.length===3&&path[0]==="records")return manageRecord(db,book,path[1],path[2],body);
 if(path.length===3&&path[0]==="my-drafts"&&path[2]==="edit"){
  const p=z.strictObject({id,type:z.string().max(60),version:z.literal(1),payload:z.unknown()}).parse(body);
  // Replace only a personal, unconfirmed draft. A failed new preview rolls back the cancellation.
  const [draft]=await rows(`update app.commands c set status='cancelled' where c.book_id=$1 and c.id=$2
   and c.type=$3 and c.source_key is null and ${ordinaryDraft}
   and not exists(select 1 from app.commands where id=$4) returning id`,[book,id.parse(path[1]),p.type,p.id]);
  if(!draft)throw new HttpError(409,"DRAFT_UNAVAILABLE");
  return makeDraft(db,user,book,p.id,p.type,p.payload);
 }
 if(path.length===3&&path[0]==="my-drafts"&&path[2]==="discard"){
  const [draft]=await rows(`update app.commands c set status='cancelled' where c.book_id=$1 and c.id=$2 and ${ordinaryDraft} returning id`,[book,id.parse(path[1])]);
  if(!draft)throw new HttpError(409,"DRAFT_UNAVAILABLE");
  await rows("update app.import_rows set command_id=null where book_id=$1 and command_id=$2",[book,draft.id]);
  return draft;
 }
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
  const [vote]=await rows("select app.cast_vote($1,$2,$3,$4) as status",[path[1],p.previewHash,p.decision,p.note]);
  if(vote.status==="rejected"){
   await db.query("update app.commands set status='rejected' where id=$1 and book_id=$2 and type='position.start' and status='needs_approval'",[a.command_id,book]);
   await db.query("update app.profit_splits set status='rejected' where book_id=$1 and command_id=$2 and status='proposed'",[book,a.command_id]);
  }
  return vote;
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
 if(path.length===3&&["deal-rounds","deal-accounts"].includes(path[0])&&["archive","restore"].includes(path[2])){
  const item=id.parse(path[1]),archive=path[2]==="archive";
  if(path[0]==="deal-rounds"){
   const [permission]=await rows("select app.can_manage_ipo($1,$2,'round') as allowed",[book,item]);
   if(!permission.allowed)throw new HttpError(403,"CREATOR_OR_ADMIN_REQUIRED");
   const p=z.strictObject({deal:id,events:z.number().int().nonnegative()}).parse(body);
   await db.query("select app.set_ipo_archive($1,$2,$3,$4,$5)",[book,p.deal,item,archive,p.events]);
  }else{
   const p=z.strictObject({deal:id}).parse(body);
   const [mapping]=await rows(`select coalesce(a.shared_from,a.id) as source,
      app.can_manage_ipo($1,coalesce(a.shared_from,a.id),'account') as allowed
     from app.deal_accounts a join app.deals d on d.id=a.deal_id
     where a.book_id=$1 and a.deal_id=$2 and a.id=$3 and (a.archived_at is null)=$4
       and d.status='active' and d.mirror_of_side is null`,[book,p.deal,item,archive]);
   if(!mapping)throw new HttpError(409,"ACCOUNT_UNAVAILABLE");
   if(!mapping.allowed)throw new HttpError(403,"CREATOR_OR_ADMIN_REQUIRED");
   await db.query(`update app.deal_accounts set archived_at=case when $3 then now() end
     where book_id=$1 and coalesce(shared_from,id)=$2 and (archived_at is null)=$3`,[book,mapping.source,archive]);
   if(!archive)await db.query("select app.share_ipo_accounts($1)",[book]);
  }
  return {saved:true};
 }
 if(["deals","deal-rounds","deal-accounts"].includes(action))return configureDeal(db,book,action,body);
 if(method==="POST"&&action==="category-name"){
  const p=z.strictObject({category:z.enum(Object.keys(categoryNames) as [string,...string[]]),name:z.string().trim().min(1).max(60)}).parse(body);
  const key=p.name.toLowerCase();
  if(Object.entries(categoryNames).some(([id,n])=>id!==p.category&&n.toLowerCase()===key)||
     (await rows("select 1 from app.category_names where book_id=$1 and category<>$2 and lower(name)=lower($3)",[book,p.category,p.name])).length||
     (await rows("select name from app.headings where book_id=$1 and archived_at is null and lower(name)=lower($2)",[book,p.name])).some(h=>marketId(h.name)!==p.category))
   throw new HttpError(422,"CHOOSE_A_DIFFERENT_CATEGORY_NAME");
  await db.query("insert into app.category_names(book_id,category,name) values($1,$2,$3) on conflict(book_id,category) do update set name=excluded.name",[book,p.category,p.name]);
  return {saved:true};
 }
 if(action==="headings"||path[0]==="headings"&&path.length===2){
  const p=z.strictObject({name:z.string().trim().min(1).max(60)}).parse(body);
  if(action==="headings")return (await rows("insert into app.headings(book_id,name) values($1,$2) returning id,name",[book,p.name]))[0];
  const [heading]=await rows("update app.headings set name=$3 where book_id=$1 and id=$2 and archived_at is null returning id,name",[book,id.parse(path[1]),p.name]);
  if(!heading)throw new HttpError(404,"HEADING_UNAVAILABLE");return heading;
 }
 async function checkHeading(heading:string|undefined|null){
  if(heading&&!(await rows("select id from app.headings where book_id=$1 and id=$2 and archived_at is null",[book,heading])).length)
   throw new HttpError(422,"HEADING_UNAVAILABLE");
 }
 if(path[0]==="sections"&&path.length===3&&path[2]==="heading"){
  const p=z.strictObject({heading:id.nullable()}).parse(body);await checkHeading(p.heading);
  const [section]=await rows("update app.sections set heading_id=$3 where book_id=$1 and id=$2 and archived_at is null returning id,heading_id",[book,id.parse(path[1]),p.heading]);
  if(!section)throw new HttpError(404,"SECTION_UNAVAILABLE");return section;
 }
 if(action==="sections"){
  const p=z.strictObject({name,type:z.enum(["bank","investment","physical","loans","deal","hold","other","debt"]),heading:id.optional(),market:z.enum(["Indian Stock Market","US Stock Market"]).optional(),unit:name.optional(),holder:name.optional(),currency:z.string().regex(/^[A-Z]{3}$/).optional()}).parse(body);
  await checkHeading(p.heading);
  if(p.market){
   if(p.type!=="investment"||p.heading)throw new HttpError(422,"INVALID_MARKET");
   const [existing]=await rows("select id from app.headings where book_id=$1 and lower(name)=lower($2) and archived_at is null order by id limit 1",[book,p.market]);
   p.heading=existing?.id??(await rows("insert into app.headings(book_id,name) values($1,$2) returning id",[book,p.market]))[0].id;
  }
  if(p.currency&&p.currency!==b.currency&&["loans","deal","debt"].includes(p.type))throw new HttpError(422,"SECTION_REQUIRES_BOOK_CURRENCY");
  if(p.unit&&p.type!=="physical")throw new HttpError(422,"QUANTITY_REQUIRES_PHYSICAL_SECTION");
  return (await rows("insert into app.sections(book_id,name,type,currency,quantity_unit,holder_name,heading_id) values($1,$2,$3,$4,$5,$6,$7) returning id,name,type,currency",[book,p.name,p.type,p.currency??b.currency,p.unit,p.holder,p.heading]))[0];
 }
 if(method==="POST"&&action==="purposes"){
  const p=z.strictObject({name,targetMinor:targetMinor.optional()}).parse(body);
  return (await rows("insert into app.purposes(book_id,name,target_minor) values($1,$2,$3) returning id,name,target_minor",[book,p.name,p.targetMinor]))[0];
 }
 if(method==="POST"&&action==="parties"){
  const p=z.strictObject({name}).parse(body);
  return (await rows("insert into app.parties(book_id,display_name) values($1,$2) returning id,display_name as name",[book,p.name]))[0];
 }
 if(action==="invitations"){
  const p=z.strictObject({kind:z.enum(["member","viewer","borrower","co_investor","deal_side"]),partyId:id.optional(),email:z.email().optional()}).parse(body);
  if(["member","viewer"].includes(p.kind)&&b.role!=="admin")throw new HttpError(403,"ADMIN_REQUIRED");
  if(p.partyId&&!(await rows("select id from app.parties where book_id=$1 and id=$2 and archived_at is null",[book,p.partyId])).length)
   throw new HttpError(422,"CONTACT_UNAVAILABLE");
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
  const [linked]=await rows("update app.sections set real_account_id=$3 where book_id=$1 and id=$2 and type='bank' and archived_at is null returning id",[book,p.section,p.account]);
  if(!linked)throw new HttpError(404,"NOT_FOUND");return linked;
 }
 if(action==="checks"){
  const p=z.strictObject({sectionId:id,asOf:date,actualMinor:amount,method:z.enum(["exact","whole_account","covers_portion"]).default("exact")}).parse(body);
  const [s]=await rows("select type,name,real_account_id from app.sections where book_id=$1 and id=$2 and archived_at is null",[book,p.sectionId]);
  if(!s || !["bank","hold","investment","physical","other","claim","debt","ipo_carry"].includes(s.type))throw new HttpError(422,"SECTION_NOT_SUPPORTED");
  const [v]=await rows("select coalesce((select est_value from app.section_values($1,$2) where section_id=$3),(select sum(balance) from app.balances($1,$2) where section_id=$3 and account in ('cash','on_hold','external_debt','opening_claim','opening_ipo')),0)::text amount",[book,p.asOf,p.sectionId]);
  let expected=BigInt(v.amount)*(s.type==="debt"?-1n:1n);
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

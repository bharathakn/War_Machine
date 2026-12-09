import "server-only";
import {timingSafeEqual,createHash} from "node:crypto";
import {sendNotification} from "web-push";
import type {Connection} from "./db";
import {jobsPool} from "./db";
import {appUrl,deliverEmail} from "./auth";
import {HttpError} from "./http";
import {object} from "./storage";
import {dueState} from "@/domain/money/engine.mjs";

export function authorizeJob(header:string|null){
 const secret=process.env.CRON_SECRET;
 const digest=(s:string)=>createHash("sha256").update(s).digest();
 if(!secret||secret.length<16||!header||!timingSafeEqual(digest(header),digest("Bearer "+secret)))throw new HttpError(401,"UNAUTHORIZED");
}
export function pushEndpoint(value:string){
 try{
  const u=new URL(value);
  return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&
   (["fcm.googleapis.com","updates.push.services.mozilla.com","web.push.apple.com"].includes(u.hostname)||u.hostname.endsWith(".push.apple.com")||u.hostname.endsWith(".notify.windows.com"));
 }catch{return false;}
}
async function remind(db:Connection){
 const {rows:loans}=await db.query(`select l.*,t.base_principal_minor,t.effective_on::text as effective,t.term_months,t.interest_basis,t.rate_ppm,t.fixed_interest_minor,t.style,t.emi_method,t.due_on::text due,
  app.book_today(l.book_id)::text today,m.user_id as manager,p.linked_user_id as borrower
  from app.loans l join lateral(select * from app.loan_terms where loan_id=l.id order by version desc limit 1)t on true
  join app.book_members m on l.manager_member_id=m.id join app.parties p on p.id=l.borrower_party_id where l.status in ('active','principal_only')`);
 for(const l of loans){
  const {rows:paid}=await db.query("select e.occurred_on::text as on,e.principal_minor,e.interest_minor from app.loan_events e where e.loan_id=$1 and e.kind='payment' and e.occurred_on >= $2 and not exists (select 1 from app.loan_events rev where rev.reverses_id=e.id)",[l.id,l.effective]);
  const {rows:waived}=await db.query("select due_on::text as on,component from app.loan_waivers where loan_id=$1",[l.id]);
  const state=dueState({principal:BigInt(l.base_principal_minor),effectiveOn:l.effective,basis:l.interest_basis,style:l.style,method:l.emi_method,ratePpm:l.rate_ppm,fixed:BigInt(l.fixed_interest_minor??0),termMonths:l.term_months,dueOn:l.due,principalOnly:l.status==="principal_only"},paid.map(e=>({on:e.on,principal:BigInt(e.principal_minor),interest:BigInt(e.interest_minor)})),waived.map(w=>({on:w.on,component:w.component})),l.today);
  await db.query("update app.loans set next_due_on=$2 where id=$1 and next_due_on is distinct from $2",[l.id,state.next]);
  const key="overdue:"+l.id;
  if(state.overdue&&state.next)await db.query("insert into app.issues(book_id,kind,subject_kind,subject_id,title,dedupe_key) values($1,'overdue','loan',$2,'Loan repayment overdue',$3) on conflict do nothing",[l.book_id,l.id,key]);
  else await db.query("update app.issues set status='resolved',resolution='Repayment schedule is current' where book_id=$1 and dedupe_key=$2 and status='open'",[l.book_id,key]);
  if(!state.next||Date.parse(state.next)-Date.parse(l.today)>Number(l.reminder_days)*86400000)continue;
  const kind=state.overdue?"loan.overdue":"loan.due_soon";
  for(const user of new Set([state.overdue?l.manager:null,l.reminders_on?l.borrower:null].filter(Boolean)))
   await db.query("select app.notify($1,$2,$3,'{}','/workspace?tab=loans',$4,array['email','push'],2::smallint)",[user,l.book_id,kind,[kind,l.id,state.next,user].join(":")]);
 }
}
async function morning(db:Connection){
 await db.query("begin");
 try{
  await db.query("update app.invitations set status='expired' where status in ('pending','claimed') and expires_at<=now()");
  await db.query(`select app.notify(m.user_id,a.book_id,'approval.reminder','{}','/workspace?tab=approvals','reminder:'||a.id||':'||m.id||':'||app.book_today(a.book_id),array['email','push'],2::smallint)
   from app.approvals a join app.approval_votes v on a.id=v.approval_id join app.book_members m on v.member_id=m.id
   where a.status='pending' and v.decision='pending' and now()>=a.created_at+interval '1 day'
   and (now()<a.created_at+interval '4 days' or (app.book_today(a.book_id)-(a.created_at at time zone 'UTC')::date)%3=0)`);
  await remind(db);
  await db.query("insert into app.storage_deletions(object_key) select unnest(app.finish_deletion(user_id)) from app.profiles where status='deletion_pending' and delete_after<=now() on conflict do nothing");
  await db.query("select app.tidy_sign_in()");
  for(const [table,predicate] of [["ai_sessions","expires_at<now()"],["agreement_codes","expires_at<now()"],["rate_counters","window_start<now()-interval '7 days'"],["outbox","created_at<now()-interval '30 days' and status in ('sent','dead')"],["error_events","at<now()-interval '30 days'"]])await db.query("delete from app."+table+" where "+predicate);
  const integrity=await db.query("select 1 from app.integrity_problems() limit 1");
  await db.query("commit");
  if(integrity.rowCount)throw new Error("INTEGRITY_CHECK_FAILED");
 }catch(e){await db.query("rollback");throw e;}
}
async function push(db:Connection,user:string){
 const {rows}=await db.query("select id,endpoint,auth,p256dh from app.push_subscriptions where user_id=$1",[user]);
 for(const sub of rows){
  if(!pushEndpoint(sub.endpoint))continue;
  if(!process.env.VAPID_SUBJECT||!process.env.VAPID_PUBLIC_KEY||!process.env.VAPID_PRIVATE_KEY)throw new Error("PUSH_UNAVAILABLE");
  try{await sendNotification({endpoint:sub.endpoint,keys:{auth:sub.auth,p256dh:sub.p256dh}},null,{timeout:6000,TTL:3600,vapidDetails:{subject:process.env.VAPID_SUBJECT,publicKey:process.env.VAPID_PUBLIC_KEY,privateKey:process.env.VAPID_PRIVATE_KEY}});}
  catch(e){if(![404,410].includes((e as {statusCode:number}).statusCode))throw e;await db.query("delete from app.push_subscriptions where id=$1",[sub.id]);}
 }
}
async function dispatch(db:Connection,until:number){
 while(Date.now()<until){
  const {rows:[r]}=await db.query(`with candidate as(select id from app.outbox where (status='pending' and next_at<=now()) or (status='sending' and locked_until<now()) order by priority,next_at limit 1 for update skip locked),
  claimed as(update app.outbox o set status='sending',locked_until=now()+interval '2 minutes',attempts=attempts+1 from candidate where candidate.id=o.id returning o.*)
  select c.*,n.kind,n.url,n.user_id,p.email,p.status as person,coalesce(pref.enabled,true) enabled from claimed c join app.notifications n on n.id=c.notification_id join app.profiles p on p.user_id=n.user_id left join app.notification_preferences pref on pref.user_id=n.user_id and pref.kind=n.kind and pref.channel=c.channel`);
  if(!r)break;
  try{
   if(r.person==="active"&&r.enabled&&Date.now()-r.created_at.getTime()<86400000){
    if(r.channel==="email"&&r.email)await deliverEmail(r.email,"War Machine ledger update","You have a "+r.kind.replace(/[._]/g," ")+" update. Open "+new URL("/workspace?tab=notifications",appUrl()).href,[450,380,300,150][r.priority]);
    if(r.channel==="push")await push(db,r.user_id);
   }
   await db.query("update app.outbox set status='sent',sent_at=now(),locked_until=null where id=$1",[r.id]);
  }catch{
   await db.query("update app.outbox set status=$2,next_at=now()+$3*interval '1 minute',locked_until=null,last_error='delivery_failed' where id=$1",[r.id,r.attempts>=5?"dead":"pending",[1,10,60,360][Math.min(r.attempts-1,3)]]);
  }
 }
}
export async function runJob(job:string){
 if(!["morning","sweep"].includes(job))throw new HttpError(404,"NOT_FOUND");
 const db=await jobsPool().connect();let locked=false,id:string|undefined;
 const until=Date.now()+225000;
 try{
  locked=(await db.query("select pg_try_advisory_lock(71002001) ok")).rows[0].ok;
  if(!locked)return {busy:true};
  id=(await db.query("insert into app.job_runs(job) values($1) returning id",[job])).rows[0].id;
  if(job==="morning")await morning(db);
  const pending=(await db.query("select object_key from app.storage_deletions order by created_at limit 50")).rows;
  for(const row of pending){if(Date.now()>=until)break;await object("DELETE",row.object_key);await db.query("delete from app.storage_deletions where object_key=$1",[row.object_key]);}
  await dispatch(db,until);
  await db.query("update app.job_runs set status='ok',finished_at=now() where id=$1",[id]);
  return {ok:true};
 }catch(error){
  if(id)await db.query("update app.job_runs set status='failed',finished_at=now() where id=$1",[id]);
  if(process.env.OPERATOR_EMAIL)await deliverEmail(process.env.OPERATOR_EMAIL,"War Machine job needs attention","The "+job+" job failed. Inspect the environment’s job status.");
  throw error;
 }finally{
  try{if(locked)await db.query("select pg_advisory_unlock(71002001)");}finally{db.release();}
 }
}

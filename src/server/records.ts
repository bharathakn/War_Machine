import "server-only";
import {z} from "zod";
import type {Connection} from "./db";
import {HttpError} from "./http";

// Only these static identifiers may form SQL. The caller already holds the
// book lock and has checked active membership and write permission.
const targets={
 sections:["sections","name"], headings:["headings","name"],
 parties:["parties","display_name"], purposes:["purposes","name"],
 banks:["real_accounts","label"], methods:["payment_methods","label"],
 deals:["deals","name"], rounds:["deal_rounds","name"],
 accounts:["application_accounts","label"], loans:["loans",null]
} as const;
const change=z.discriminatedUnion("action",[
 z.strictObject({action:z.literal("rename"),holder:z.string().trim().min(1).max(80).optional(),name:z.string().trim().min(1).max(80)}),
 z.strictObject({action:z.enum(["archive","restore","unlink"])})
]);

export async function manageRecord(db:Connection,book:string,kind:string,rawId:string,body:unknown){
 if(!Object.hasOwn(targets,kind))throw new HttpError(404,"UNKNOWN_RECORD");
 const id=z.uuid().parse(rawId),p=change.parse(body);
 const [table,column]=targets[kind as keyof typeof targets];
 const args=[book,id];
 const query=async(sql:string)=>(await db.query(sql,args)).rows[0];
 const block=async(sql:string,error:string)=>{
  if(await query(sql))throw new HttpError(409,error);
 };
 const restore=p.action==="restore",archive=p.action==="archive";
 if(p.action==="unlink"&&kind!=="sections")throw new HttpError(400,"INVALID_ACTION");
 if(!column&&p.action==="rename")throw new HttpError(422,"RENAME_THE_BORROWER");
 if(["accounts","rounds"].includes(kind)&&p.action!=="rename")throw new HttpError(422,"USE_IPO_DELETION");
 let scope="t.book_id=$1";
 if(kind==="banks")scope="t.registered_by=app.current_user_id() and t.currency=(select currency from app.books where id=$1)";
 if(kind==="methods")scope="t.user_id=app.current_user_id() and app.can_write($1)";
 if(kind==="purposes")scope+=" and t.kind='user'";
 if(kind==="deals")scope+=" and t.mirror_of_side is null and (t.created_by=app.current_user_id() or app.is_admin($1)) and t.status='"+(restore?"closed":"active")+"'";
 if(kind==="loans")scope+=" and (app.is_admin($1) or t.manager_member_id=app.my_member_id($1) or t.created_by=app.current_user_id())";
 if(kind==="rounds")scope+=" and app.can_manage_ipo($1,t.id,'round') and exists(select 1 from app.deals d where d.id=t.deal_id and d.status='active' and d.mirror_of_side is null)";
 if(kind==="accounts"){
  const mapping=await query(`select a.account_id from app.deal_accounts a join app.deals d on d.id=a.deal_id
   where a.book_id=$1 and a.id=$2 and a.archived_at is null and d.status='active' and d.mirror_of_side is null
   and app.can_manage_ipo($1,coalesce(a.shared_from,a.id),'account')`);
  if(!mapping)throw new HttpError(404,"ACCOUNT_UNAVAILABLE");
  args[1]=mapping.account_id;
 }
 const where=`${scope} and t.id=$2 and t.archived_at is ${restore?"not ":""}null`;
 if(!await query(`select t.id from app.${table} t where ${where}`))throw new HttpError(404,"RECORD_UNAVAILABLE");
 if(kind==="sections"&&archive){
  await block("select 1 from app.sections where book_id=$1 and id=$2 and real_account_id is not null","UNLINK_THE_REGISTERED_BANK_FIRST");
  await block("select 1 from app.deals where book_id=$1 and section_id=$2 and status='active'","DELETE_IPO_PARTNERSHIPS_IN_THIS_SECTION_FIRST");
  await block("select 1 from app.loans where book_id=$1 and section_id=$2 and archived_at is null","CLOSE_AND_ARCHIVE_LOANS_IN_THIS_SECTION_FIRST");
  await block(`select 1 from app.entry_lines where book_id=$1 and section_id=$2 group by account,purpose_id
   having sum(amount_minor)<>0 or sum(quantity)<>0 or sum(native_minor)<>0
   union all select 1 from app.section_values($1) where section_id=$2 and est_value<>0`,
   "TRANSFER_OR_CLEAR_THE_BALANCE_AND_REMAINING_UNITS_FIRST");
 }
 if(kind==="headings"&&archive)await block("select 1 from app.sections where book_id=$1 and heading_id=$2 and archived_at is null","CHANGE_THE_HEADING_OF_ITS_ACCOUNTS_IN_HOLDINGS_FIRST");
 if(kind==="purposes"&&archive)await block("select 1 from app.entry_lines where book_id=$1 and purpose_id=$2 group by section_id having sum(amount_minor)<>0","RELEASE_RESERVED_MONEY_FIRST");
 if(kind==="parties"&&archive)await block(`select 1 from app.parties where book_id=$1 and id=$2 and linked_user_id is not null
  union all select 1 from app.loans l where l.book_id=$1 and l.archived_at is null and (borrower_party_id=$2 or exists(select 1 from app.loan_funders f where f.loan_id=l.id and f.party_id=$2))
  union all select 1 from app.deal_sides s join app.deals d on d.id=s.deal_id where s.book_id=$1 and s.party_id=$2 and d.status='active'
  union all select 1 from app.invitations where book_id=$1 and party_id=$2 and status in ('pending','claimed') and expires_at>now()`,"CONTACT_HAS_A_LOAN_IPO_INVITATION_OR_LINKED_USER");
 if(kind==="deals"&&archive){
  await block("select 1 from app.deal_rounds where book_id=$1 and deal_id=$2 and archived_at is null","DELETE_THE_IPO_DEALS_IN_THIS_PARTNERSHIP_FIRST");
  await block("select 1 from app.deal_sides s join app.parties p on p.id=s.party_id where s.book_id=$1 and s.deal_id=$2 and p.linked_user_id is not null","CANNOT_DELETE_A_LINKED_PARTNERSHIP");
 }
 if(kind==="deals"&&restore)await block(`select 1 from app.deals d join app.sections s on s.id=d.section_id where d.book_id=$1 and d.id=$2 and s.archived_at is not null
  union all select 1 from app.deal_sides s join app.parties p on p.id=s.party_id where s.book_id=$1 and s.deal_id=$2 and p.archived_at is not null`,"RESTORE_IPO_SECTION_AND_CONTACTS_FIRST");
 if(kind==="loans"&&archive)await block("select 1 from app.loans where book_id=$1 and id=$2 and status<>'closed'","SETTLE_OR_CLOSE_THIS_LOAN_FIRST");
 if(kind==="loans"&&archive){
  await block("select 1 from app.loan_reports where book_id=$1 and loan_id=$2 and status='pending'","REVIEW_PENDING_PAYMENT_REPORTS_FIRST");
  await block(`select 1 from app.balances($1) b join app.loan_funders f on f.id=b.funder_id
   where f.loan_id=$2 and b.account in ('funder_at_risk','funder_payable') and b.balance<>0`,"SETTLE_CO_FUNDER_BALANCES_FIRST");
 }
 if(kind==="loans"&&restore)await block(`select 1 from app.loans l join app.sections s on s.id=l.section_id join app.parties p on p.id=l.borrower_party_id
   where l.book_id=$1 and l.id=$2 and (s.archived_at is not null or p.archived_at is not null or exists(select 1 from app.loan_funders f join app.parties a on a.id=f.party_id where f.loan_id=l.id and a.archived_at is not null))`,"RESTORE_LOAN_SECTION_AND_CONTACTS_FIRST");
 let set=restore?"archived_at=null":"archived_at=now()";
 if(p.action==="rename"){
  if(p.name.length>(kind==="headings"?60:kind==="methods"?40:80))throw new HttpError(422,"NAME_TOO_LONG");
  set=column+"=$3";
  if(p.holder){
   if(kind==="sections")await block("select 1 from app.sections where book_id=$1 and id=$2 and type<>'bank'","BANK_REQUIRED");
   else if(kind!=="accounts")throw new HttpError(422,"INVALID_HOLDER");
   set+=",holder_name=$4";
  }
  args.push(p.name);if(p.holder)args.push(p.holder);
 }else if(p.action==="unlink")set="real_account_id=null";
 else if(kind==="deals")set+=restore?",status='active'":",status='closed'";
 else if(kind==="sections"&&restore)set+=",heading_id=(select h.id from app.headings h where h.id=t.heading_id and h.archived_at is null)";
 const updated=await query(`update app.${table} t set ${set} where ${where} returning t.id`);
 if(!updated)throw new HttpError(409,"RECORD_CHANGED");
 if(kind==="deals"&&restore)await db.query("select app.share_ipo_accounts($1)",[book]);
 if(kind==="parties"&&p.action==="rename"){
  await db.query("update app.deal_sides set name=$3 where book_id=$1 and party_id=$2 and deal_id in (select id from app.deals where book_id=$1 and mirror_of_side is null)",args);
  await db.query("update app.purposes p set name='Held for '||left($3,30)||' · '||left(f.id::text,8) from app.loan_funders f where f.book_id=$1 and f.party_id=$2 and p.book_id=f.book_id and p.held_key='funder:'||f.id",args);
  await db.query("update app.purposes p set name='Held for '||s.name from app.deal_sides s where s.book_id=$1 and s.party_id=$2 and p.book_id=s.book_id and p.held_key='deal:'||s.deal_id||':side:'||s.id",[book,id]);
 }
 return updated;
}

export async function deletedRecords(db:Connection,book:string){
 return (await db.query(`
  select 'sections' kind,id,name,type detail from app.sections where book_id=$1 and archived_at is not null
  union all select 'headings',id,name,null from app.headings where book_id=$1 and archived_at is not null
  union all select 'parties',id,display_name,null from app.parties where book_id=$1 and archived_at is not null
  union all select 'purposes',id,name,null from app.purposes where book_id=$1 and kind='user' and archived_at is not null
  union all select 'banks',id,label,currency from app.real_accounts where registered_by=app.current_user_id() and currency=(select currency from app.books where id=$1) and archived_at is not null
  union all select 'methods',id,label,null from app.payment_methods where user_id=app.current_user_id() and archived_at is not null
  union all select 'deals',id,name,null from app.deals where book_id=$1 and archived_at is not null and (created_by=app.current_user_id() or app.is_admin($1))
  union all select 'loans',l.id,p.display_name,l.disbursed_on::text from app.loans l join app.parties p on p.id=l.borrower_party_id
   where l.book_id=$1 and l.archived_at is not null and (app.is_admin($1) or l.manager_member_id=app.my_member_id($1) or l.created_by=app.current_user_id())
  order by kind,name,id`,[book])).rows;
}

import "server-only";
import {z} from "zod";
import type {Cell,SheetData} from "write-excel-file/node";
import {decimalAmount} from "@/domain/money/format";
import type {Connection} from "./db";
import {HttpError} from "./http";
import {holdings} from "./holdings";

const ipoScope=`with rounds as (
 select r.id,r.name ipo,r.status,r.opened_on,r.finalised_on,d.name partnership,d.id deal_id
 from app.deals d join app.deal_rounds r on r.deal_id=d.id and r.book_id=d.book_id
 where d.book_id=$1 and d.status='active' and d.archived_at is null and r.archived_at is null
 and ($2::uuid is null or d.id=$2)
), applicants as (
 select a.*,aa.label,aa.holder_name,s.name applicant from app.deal_applications a
 join app.deal_accounts da on da.id=a.deal_account_id join app.application_accounts aa on aa.id=da.account_id
 join app.deal_sides s on s.id=a.applying_side_id where a.book_id=$1
), proceeds as (
 select x.* from app.deal_proceeds x where x.book_id=$1 and not exists
 (select 1 from app.deal_proceeds n where n.reverses_id=x.id)
), banks as (
 select l.entry_id,string_agg(distinct s.name,', ') bank from app.entry_lines l
 join app.sections s on s.id=l.section_id where l.book_id=$1 and l.account='cash' group by l.entry_id
) `;
const ipoSheets={
 "IPO results":`select r.partnership,r.ipo,r.opened_on::text opened_on,r.status,r.finalised_on::text finalised_on,
  a.applications,a.applied_minor,a.allotted_minor,s.sales_minor,s.charges_minor,s.cost_sold_minor,
  s.sales_minor-s.charges_minor-s.cost_sold_minor as trading_result_minor,
  o.net_minor as finalised_result_minor,o.ours_minor as our_share_minor,o.net_minor-o.ours_minor as partners_share_minor,r.id deal_reference
  from rounds r cross join lateral (
   select count(*)::int applications,coalesce(sum(a.amount_minor),0) applied_minor,coalesce(sum(x.cost_minor),0) allotted_minor
   from applicants a left join app.deal_results x on x.application_id=a.id where a.round_id=r.id
  ) a cross join lateral (
   select coalesce(sum(proceeds_minor),0) sales_minor,coalesce(sum(charges_minor),0) charges_minor,coalesce(sum(cost_minor),0) cost_sold_minor
   from proceeds where round_id=r.id
  ) s cross join lateral (
   select sum(o.share_minor) net_minor,sum(o.share_minor) filter(where ds.is_self) ours_minor
   from app.current_deal_outcomes o join app.deal_sides ds on ds.id=o.side_id where o.round_id=r.id
  ) o order by r.partnership,r.opened_on,r.id`,
 "IPO applications":`select r.partnership,r.ipo,a.applied_on::text applied_on,a.label application_account,a.holder_name,a.applicant responsible_side,
  b.bank application_bank,a.amount_minor applied_minor,coalesce(x.outcome,'pending') allotment,x.result_on::text result_on,
  x.shares,x.cost_minor allotment_cost_minor,a.amount_minor-x.cost_minor released_minor,refund.bank release_bank,
  a.id application_reference,r.id deal_reference from rounds r join applicants a on a.round_id=r.id
  left join app.deal_results x on x.application_id=a.id left join banks b on b.entry_id=a.entry_id
  left join banks refund on refund.entry_id=x.entry_id order by a.applied_on,a.id`,
 "IPO funding":`select r.partnership,r.ipo,a.label application_account,a.holder_name,s.name funded_by,f.value funding_minor,
  a.id application_reference from rounds r join applicants a on a.round_id=r.id
  cross join lateral jsonb_each_text(a.funded_by) f join app.deal_sides s on s.id=f.key::uuid and s.deal_id=r.deal_id
  order by a.applied_on,a.id,s.position`,
 "Sales and charges":`select r.partnership,r.ipo,x.occurred_on::text transaction_date,x.kind,a.label application_account,a.holder_name,
  s.name collected_or_paid_by,b.bank,x.shares,x.proceeds_minor gross_minor,x.charges_minor,x.cost_minor cost_of_shares_minor,
  x.proceeds_minor-x.charges_minor-x.cost_minor net_result_minor,x.application_id application_reference,r.id deal_reference
  from rounds r join proceeds x on x.round_id=r.id join app.deal_sides s on s.id=x.collected_by_side_id
  left join applicants a on a.id=x.application_id left join banks b on b.entry_id=x.entry_id order by x.occurred_on,x.id`,
 "Profit shares":`select r.partnership,r.ipo,s.name participant,case when s.is_self then 'Our book' else 'Partner' end as role,
  rs.share_ppm,o.share_minor profit_or_loss_minor,o.collected_minor,o.net_paid_minor,
  greatest(o.remaining_minor,0) to_receive_minor,greatest(-o.remaining_minor,0) to_pay_minor,
  o.principal_remaining_minor outstanding_principal_minor,o.revision,r.id deal_reference
  from rounds r join app.deal_round_sides rs on rs.round_id=r.id join app.deal_sides s on s.id=rs.side_id
  left join app.current_deal_outcomes o on o.round_id=r.id and o.side_id=s.id order by r.opened_on,r.id,s.position`,
 "Transfers and settlements":`select r.partnership,r.ipo,t.moved_on::text transfer_date,t.kind,
  f.name sender,s.name recipient,t.amount_minor,b.bank,t.reference,r.id deal_reference
  from rounds r join app.deal_transfers t on t.round_id=r.id join app.deal_sides f on f.id=t.from_side_id
  join app.deal_sides s on s.id=t.to_side_id left join banks b on b.entry_id=t.entry_id order by t.moved_on,t.id`,
 "IPO activity":`select r.partnership,r.ipo,c.payload->>'occurredOn' transaction_date,c.preview->>'title' action,
  c.payload->>'note' note,c.payload->>'grossMinor' revised_gross_minor,c.payload->>'feeMinor' fee_minor,
  c.id reference,r.id deal_reference from rounds r join app.commands c on c.book_id=$1 and c.payload->>'round'=r.id::text
  where c.type like 'deal.%' and c.status='posted' order by c.created_at,c.id`
};

type ReportSheet={sheet:string;data:SheetData;columns:{width:number}[];stickyRowsCount:number};
export async function financialReport(db:Connection,book:string,params:URLSearchParams,meta:{name:string;currency:string;decimals:number}){
 const report=z.enum(["book","ipo","accounts","loans"]).parse(params.get("report"));
 const deal=z.uuid().nullable().parse(params.get("deal"));
 const sections=params.has("sections")?z.array(z.uuid()).min(1).parse(params.get("sections")!.split(",")):null;
 if(deal&&report!=="ipo"||sections&&report!=="accounts")throw new HttpError(400,"INVALID_REPORT_SCOPE");
 const sheets:ReportSheet[]=[];
 const header=(v:string):Cell=>({type:String,value:v,fontWeight:"bold",textColor:"#FFFFFF",backgroundColor:"#17479E"});
 function cell(key:string,v:unknown):Cell{
  if(v==null)return null;
  if(key.endsWith("_minor")){
   const amount=decimalAmount(String(v),meta.decimals);
   // Preserve large numbers beyond Excel's 15 significant digits as exact text.
   if(String(v).replace("-","").length>15)return {type:String,value:amount};
   const digits=meta.decimals?"."+"0".repeat(meta.decimals):"";
   const format="#,##0"+digits;
   return {type:Number,value:Number(amount),format:format+";[Red]-"+format+";0"+digits};
  }
  if(key==="share_ppm")return {type:Number,value:Number(v)/1000000,format:"0.00##%"};
  if(key==="shares"||key==="finalised_deals"||key==="applications"||key==="revision")return Number(v);
  if((key.endsWith("_on")||key.endsWith("_date"))&&/^\d{4}-\d\d-\d\d$/.test(String(v)))return {type:Date,value:new Date(String(v)+"T00:00:00Z"),format:"dd mmm yyyy"};
  return {type:String,value:String(v)};
 }
 function add(sheet:string,columns:string[],rows:Record<string,unknown>[]){
  const labels=columns.map(k=>k.replace(/_minor$/," ("+meta.currency+")").replace("share_ppm","share").replaceAll("_"," ").replace(/^./,c=>c.toUpperCase()).replace(/^Ipo\b/,"IPO"));
  const data:SheetData=[labels.map(header),...rows.map(row=>columns.map(k=>cell(k,row[k])))];
  sheets.push({sheet,data,stickyRowsCount:1,columns:labels.map((label,i)=>({width:Math.min(48,Math.max(18,label.length+5,...rows.slice(0,200).map(r=>String(r[columns[i]]??"").length+3)))}))});
 }
 async function table(name:string,sql:string,args:unknown[]=[book]){
  const result=await db.query(sql,args);
  add(name,result.fields.map(f=>f.name),result.rows);
  return result.rows;
 }
 if(report==="book"){
  const {rows:[t]}=await db.query("select * from app.book_totals($1)",[book]);
  const categories=await db.query(`select a.label as category,-sum(l.amount_minor) as value_minor
   from app.entry_lines l join app.account_codes a on a.code=l.account
   where l.book_id=$1 and a.class in ('income','expense') group by a.label order by a.label`,[book]);
  add("Profit and loss",["book","category","value_minor"],[
   ...categories.rows,{category:"Realised profit or loss",value_minor:t.realised},
   {category:"Unrealised gain or loss",value_minor:t.unrealised},
   {category:"Net profit or loss",value_minor:String(BigInt(t.realised)+BigInt(t.unrealised))}
  ].map(r=>({...r,book:meta.name})));
 }
 if(report==="ipo"||report==="book"){
  if(!deal)await table("Opening IPO balances",`select s.name,k.label action,e.occurred_on::text as transaction_date,l.amount_minor as change_minor,e.note
   from app.entry_lines l join app.entries e on e.id=l.entry_id join app.sections s on s.id=l.section_id
   join app.entry_kinds k on k.code=e.kind where l.book_id=$1 and l.account='opening_ipo' order by e.occurred_on,e.seq`,[book]);
  if(deal&&!(await db.query("select id from app.deals where book_id=$1 and id=$2 and status='active' and archived_at is null",[book,deal])).rowCount)
   throw new HttpError(404,"PARTNERSHIP_UNAVAILABLE");
  await table("IPO summary",ipoScope+`select b.name book,r.partnership,s.name participant,
   case when s.is_self then 'Our book' else 'Partner' end as role,count(*)::int finalised_deals,
   sum(o.share_minor) profit_or_loss_minor,sum(greatest(o.remaining_minor,0)) to_receive_minor,sum(greatest(-o.remaining_minor,0)) to_pay_minor
   from rounds r join app.current_deal_outcomes o on o.round_id=r.id join app.deal_sides s on s.id=o.side_id
   join app.books b on b.id=$1 group by b.name,r.deal_id,r.partnership,s.id order by r.partnership,s.position`,[book,deal]);
  for(const [name,sql] of Object.entries(ipoSheets))await table(name,ipoScope+sql,[book,deal]);
 }
 if(report==="book"||report==="accounts"){
  const accounts=(await holdings(db,book)).filter(a=>!sections||sections.includes(a.id));
  if(sections&&accounts.length!==new Set(sections).size)throw new HttpError(404,"ACCOUNT_UNAVAILABLE");
  add("Account balances",["name","type","holder_name","currency","deposited_minor","withdrawn_minor","current_value_minor","gain_or_loss_minor","valued_on"],
   accounts.map(a=>({...a,deposited_minor:a.deposited,withdrawn_minor:a.withdrawn,current_value_minor:a.amount_minor,gain_or_loss_minor:a.profit,valued_on:a.valued})));
  await table("Account activity",`select s.name account,t.happened_on::text transaction_date,k.label activity,
   sum(coalesce(l.value_delta,l.amount_minor)) change_minor,t.seq reference
   from app.timeline t join app.entry_lines l on l.book_id=t.book_id and l.entry_id=t.id
   join app.sections s on s.id=l.section_id join app.entry_kinds k on k.code=t.kind
   where t.book_id=$1 and ($2::uuid[] is null or s.id=any($2)) and l.account in ('cash','asset_cost','on_hold','external_debt','opening_claim','opening_ipo')
   group by s.id,t.happened_on,k.label,t.seq order by t.happened_on,t.seq`,[book,sections]);
  await table("Statements",`select s.name account,v.as_of::text statement_date,v.value_minor,v.note from app.valuations v
   join app.sections s on s.id=v.section_id where v.book_id=$1 and ($2::uuid[] is null or s.id=any($2))
   and not exists(select 1 from app.valuations n where n.supersedes_id=v.id) order by v.as_of,v.seq`,[book,sections]);
 }
 if(report==="book"||report==="loans"){
  await table("Borrowings and receivables",`select s.name,s.type,k.label action,e.occurred_on::text as transaction_date,
    case when s.type='debt' then -l.amount_minor else l.amount_minor end as change_minor,e.note
    from app.entry_lines l join app.entries e on e.id=l.entry_id join app.sections s on s.id=l.section_id
    join app.entry_kinds k on k.code=e.kind where l.book_id=$1 and l.account in ('external_debt','opening_claim')
    order by e.occurred_on,e.seq`,[book]);
  await table("Loan balances",`select p.display_name borrower,s.name account,l.disbursed_on::text disbursed_on,l.status,l.principal_minor,
   coalesce(sum(e.amount_minor) filter(where e.account='loan_receivable'),0) outstanding_minor,
   coalesce(-sum(e.amount_minor) filter(where e.account='interest_income'),0) interest_received_minor,l.id loan_reference
   from app.loans l join app.parties p on p.id=l.borrower_party_id join app.sections s on s.id=l.section_id
   left join app.entry_lines e on e.loan_id=l.id where l.book_id=$1 and l.archived_at is null
   group by l.id,p.display_name,s.name order by l.disbursed_on,l.id`);
  await table("Loan activity",`select p.display_name borrower,e.occurred_on::text transaction_date,e.kind,e.principal_minor,e.interest_minor,l.id loan_reference
   from app.loan_events e join app.loans l on l.id=e.loan_id join app.parties p on p.id=l.borrower_party_id
   where l.book_id=$1 and l.archived_at is null order by e.occurred_on,e.id`);
 }
 return sheets;
}

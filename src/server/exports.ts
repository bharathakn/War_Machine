import "server-only";
import {zipSync,strToU8} from "fflate";
import {decimalAmount} from "@/domain/money/format";
import writeXlsx from "write-excel-file/node";
import type {Connection} from "./db";
import {financialReport} from "./reports";
import {HttpError} from "./http";
const queries={
 StartingPosition:`select c.payload#>>'{position,date}' as start_date,r->>'kind' as item,r->>'name' as name,r->>'holder' as holder,r->>'amount' as amount,coalesce(r->>'currency',b.currency) as currency,r->>'rate' as exchange_rate,r->>'cost' as original_cost_in_book_currency,r->>'retained' as retained,r->>'withdrawn' as withdrawn,r->>'original' as original_date,r->>'due' as due_date,r->>'interest' as interest_rate,r->>'basis' as interest_basis,r->>'quantity' as quantity,r->>'unit' as unit,r->>'estimated' as estimated,r->>'note' as note from app.commands c join app.books b on b.id=c.book_id cross join lateral jsonb_array_elements(c.payload#>'{position,rows}') r where c.book_id=$1 and c.type='position.start' and c.status='posted'`,
 Summary:"select * from app.book_totals($1)",
 Members:"select p.full_name,m.contributed,m.withdrawn,m.allocated,m.paid_out,m.capital,m.owed_to_member from app.book_people($1) p left join app.member_capital($1) m on m.member_id=p.member_id order by p.joined_at",
 Headings:"select id,name,sort_order,archived_at from app.headings where book_id=$1 order by sort_order,name,id",
 Sections:"select id,name,type,currency,quantity_unit,holder_name,heading_id from app.sections where book_id=$1",
 Purposes:"select id,name,target_minor from app.purposes where book_id=$1",
 Timeline:"select t.id,k.label,t.kind,t.happened_on::text,t.seq,t.amount_minor,t.is_reversed from app.timeline t left join app.entry_kinds k on k.code=t.kind where t.book_id=$1 order by seq",
 Lines:"select e.occurred_on::text,l.entry_id,l.line_no,a.label,l.section_id,l.member_id,l.purpose_id,l.loan_id,b.currency as book_currency,l.amount_minor,l.quantity,l.native_currency,l.native_minor,l.fx_rate,l.value_delta as movement_minor,case when l.movement_native_abs is not null then sign(l.value_delta)::bigint*l.movement_native_abs end as native_movement_minor,l.movement_fx_rate,e.link_id,e.payout_split_id from app.entry_lines l join app.entries e on e.id=l.entry_id join app.account_codes a on a.code=l.account join app.books b on b.id=l.book_id where l.book_id=$1 order by e.seq,l.line_no",
 Values:"select v.id,v.section_id,v.as_of::text,b.currency as book_currency,v.value_minor,case when v.native_minor is not null then s.currency end as native_currency,v.native_minor,v.fx_rate,v.quantity,v.label,v.note,v.supersedes_id from app.valuations v join app.sections s on s.id=v.section_id join app.books b on b.id=v.book_id where v.book_id=$1 order by v.seq",
 Loans:"select id,borrower_party_id,principal_minor,disbursed_on::text,status from app.loans where book_id=$1",
 LoanEvents:"select loan_id,kind,occurred_on::text,principal_minor,interest_minor from app.loan_events where book_id=$1",
 Deals:"select id,name,status from app.deals where book_id=$1",
 Rounds:"select id,deal_id,name,status,opened_on::text,archived_at::text from app.deal_rounds where book_id=$1",
 DealRevisions:"select r.name as round,x.occurred_on::text as effective_on,c.preview#>>'{deal,revision,number}' as revision,c.payload->>'note' as reason,p.proceeds_minor as old_gross_minor,x.proceeds_minor as gross_minor,p.charges_minor as old_fee_minor,x.charges_minor as fee_minor from app.deal_proceeds x join app.deal_proceeds p on p.id=x.reverses_id join app.commands c on c.id=x.revision_command_id join app.deal_rounds r on r.id=x.round_id where x.book_id=$1 order by x.created_at,x.id",
 SplitChoices:"select split_id,member_id,from_on::text,to_on::text,amount_minor,choice,choice_at,requested_minor,paid_minor from app.split_choices where book_id=$1 order by to_on,member_id",
 Splits:"select id,from_on::text,to_on::text,method,basis,amount_minor,status from app.profit_splits where book_id=$1",
 Approvals:"select id,command_id,action,status,created_at from app.approvals where book_id=$1",
 Issues:"select id,title,kind,status,amount_minor from app.issues where book_id=$1",
 Checks:"select section_id,as_of::text,result,expected_minor,actual_minor,difference_minor from app.checks where book_id=$1",
 History:"select import_id,row_no,occurred_on::text,amount_minor,raw from app.import_rows where book_id=$1",
};
function value(cell:unknown){
 const text=cell instanceof Date?cell.toISOString():cell==null?"":typeof cell==="object"?JSON.stringify(cell):String(cell);
 return /^[=+@\-\t\r]/.test(text)&&!/^[-+]?[0-9]+(?:\.\d+)?$/.test(text)?"'"+text:text;
}
export async function exportBook(db:Connection,book:string,format:string,params?:URLSearchParams){
 if(!["xlsx","csv"].includes(format))throw new HttpError(400,"INVALID_FORMAT");
 const {rows:[currency]}=await db.query("select b.name,b.currency,c.decimals from app.currencies c join app.books b on b.currency=c.code where b.id=$1",[book]);
 if(!currency)throw new HttpError(404,"NOT_FOUND");
 if(!(await db.query("select app.hit_limit($1,3600,10) ok",["export:"+book])).rows[0].ok)throw new HttpError(429,"RATE_LIMIT");
 const nativeDecimals=new Map((await db.query("select code,decimals from app.currencies")).rows.map(r=>[r.code,r.decimals]));
 const report=params?.get("report");
 if((params?.has("deal")||params?.has("sections"))&&!report||report&&format!=="xlsx")throw new HttpError(400,"INVALID_REPORT_SCOPE");
 const files:Record<string,Uint8Array>={},sheets=report?await financialReport(db,book,params!,currency):[];
 if(!report||report==="book")for(const [name,sql] of Object.entries(queries)){
  const result=await db.query(sql,[book]),cols=result.fields.map(f=>f.name);
  const money=cols.filter(c=>name==="Summary"||c.endsWith("_minor")||name==="Members"&&c!=="full_name");
  const data=[[...cols,...money.map(c=>c+"_decimal")],...result.rows.map(r=>[...cols.map(c=>value(r[c])),...money.map(c=>r[c]==null?"":decimalAmount(r[c],c.startsWith("native_")?nativeDecimals.get(r.native_currency):currency.decimals))])];
  if(format==="xlsx")sheets.push({sheet:name,columns:[],stickyRowsCount:1,data:data.map(r=>r.map(v=>({type:String,value:v})))});
  else files[name+".csv"]=strToU8(data.map(row=>row.map(v=>'"'+v.replaceAll('"','""')+'"').join(",")).join("\r\n"));
 }
 files["README.txt"]=strToU8("Monetary columns have exact minor units and matching decimal columns. Native columns use the recorded transaction currency, which can differ from the broker statement currency. Rates are book currency per native unit. Rows marked reversed remain part of the audit history.");
 const filename=report?"war-machine-"+report+".xlsx":"war-machine-"+(format==="xlsx"?"ledger.xlsx":"ledger.zip");
 const bytes=format==="xlsx"?await writeXlsx(sheets).toBuffer():zipSync(files,{level:3});
 return new Response(new Uint8Array(bytes),{headers:{"Content-Type":format==="xlsx"?"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"application/zip","Content-Disposition":'attachment; filename="'+filename+'"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}

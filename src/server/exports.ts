import "server-only";
import {zipSync,strToU8} from "fflate";
import {decimalAmount} from "@/domain/money/format";
import writeXlsx from "write-excel-file/node";
import type {Connection} from "./db";
import {HttpError} from "./http";
const queries={
 Summary:"select * from app.book_totals($1)",
 Members:"select p.full_name,m.contributed,m.withdrawn,m.allocated,m.paid_out,m.capital,m.owed_to_member from app.book_people($1) p left join app.member_capital($1) m on m.member_id=p.member_id order by p.joined_at",
 Sections:"select id,name,type,currency,quantity_unit,holder_name from app.sections where book_id=$1",
 Purposes:"select id,name,target_minor from app.purposes where book_id=$1",
 Timeline:"select t.id,k.label,t.kind,t.happened_on::text,t.seq,t.amount_minor,t.is_reversed from app.timeline t left join app.entry_kinds k on k.code=t.kind where t.book_id=$1 order by seq",
 Lines:"select e.occurred_on::text,l.entry_id,l.line_no,a.label,l.section_id,l.member_id,l.purpose_id,l.loan_id,l.amount_minor,l.quantity from app.entry_lines l join app.entries e on e.id=l.entry_id join app.account_codes a on a.code=l.account where l.book_id=$1 order by e.seq,l.line_no",
 Values:"select section_id,as_of::text,value_minor,quantity,label,note from app.valuations where book_id=$1",
 Loans:"select id,borrower_party_id,principal_minor,disbursed_on::text,status from app.loans where book_id=$1",
 LoanEvents:"select loan_id,kind,occurred_on::text,principal_minor,interest_minor from app.loan_events where book_id=$1",
 Deals:"select id,name,status from app.deals where book_id=$1",
 Rounds:"select id,deal_id,name,status,opened_on::text from app.deal_rounds where book_id=$1",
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
export async function exportBook(db:Connection,book:string,format:string){
 if(!["xlsx","csv"].includes(format))throw new HttpError(400,"INVALID_FORMAT");
 const {rows:[currency]}=await db.query("select decimals from app.currencies c join app.books b on b.currency=c.code where b.id=$1",[book]);
 if(!currency)throw new HttpError(404,"NOT_FOUND");
 if(!(await db.query("select app.hit_limit($1,3600,10) ok",["export:"+book])).rows[0].ok)throw new HttpError(429,"RATE_LIMIT");
 const files:Record<string,Uint8Array>={},sheets=[];
 for(const [name,sql] of Object.entries(queries)){
  const result=await db.query(sql,[book]),cols=result.fields.map(f=>f.name);
  const money=cols.filter(c=>name==="Summary"||c.endsWith("_minor")||name==="Members"&&c!=="full_name");
  const data=[[...cols,...money.map(c=>c+"_decimal")],...result.rows.map(r=>[...cols.map(c=>value(r[c])),...money.map(c=>r[c]==null?"":decimalAmount(r[c],currency.decimals))])];
  if(format==="xlsx")sheets.push({sheet:name,data:data.map(r=>r.map(v=>({type:String,value:v})))});
  else files[name+".csv"]=strToU8(data.map(row=>row.map(v=>'"'+v.replaceAll('"','""')+'"').join(",")).join("\r\n"));
 }
 files["README.txt"]=strToU8("Monetary columns have exact minor units and matching decimal columns in the book currency. Rows marked reversed remain part of the audit history.");
 const filename="war-machine-"+(format==="xlsx"?"ledger.xlsx":"ledger.zip");
 const bytes=format==="xlsx"?await writeXlsx(sheets).toBuffer():zipSync(files,{level:3});
 return new Response(new Uint8Array(bytes),{headers:{"Content-Type":format==="xlsx"?"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"application/zip","Content-Disposition":'attachment; filename="'+filename+'"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}

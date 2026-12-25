import "server-only";
import {createHash} from "node:crypto";
import type {Connection} from "./db";
import type {Payload} from "@/contracts/commands";
import {schedule,addMonths} from "@/domain/money/engine.mjs";
import {saveFunding} from "./funding";
import {HttpError} from "./http";

export async function createLoan(db:Connection,book:string,id:string,p:Payload,disbursedOn?:string) {
 // An opening balance posts on the book start date. An existing loan can have an earlier schedule.
 if(p.originalOn)p={...p,occurredOn:p.originalOn};
 const principal=BigInt(p.amountMinor);
 if(p.style==="emi" && p.dueOn && p.dueOn!==addMonths(p.occurredOn,Number(p.months))) throw new HttpError(422,"DUE_DATE_MISMATCH");
 const terms={effectiveOn:p.occurredOn,principal,basis:p.basis,style:p.style,method:p.method,termMonths:Number(p.months)||undefined,dueOn:p.dueOn,ratePpm:Number(p.ratePpm)||0,fixed:BigInt(p.fixedMinor??0)};
 const dates=schedule(terms);
 await db.query("insert into app.loans(id,book_id,section_id,borrower_party_id,manager_member_id,principal_minor,disbursed_on,next_due_on,reminders_on) values($1,$2,$3,$4,$5,$6,$7,$8,$9)",[id,book,p.loansSection,p.borrower,p.member,p.amountMinor,disbursedOn||p.occurredOn,dates[0]?.on,p.reminders==="yes"]);
 await saveTerms(db,book,id,p,1);
 await saveFunding(db,id,book,p);
}
async function saveTerms(db:Connection,book:string,id:string,p:Payload,version:number){
 await db.query("insert into app.loan_terms(loan_id,version,book_id,effective_on,base_principal_minor,interest_basis,rate_ppm,fixed_interest_minor,style,emi_method,term_months,due_on,agreement_required) values($1,$13,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)",[id,book,p.occurredOn,p.amountMinor,p.basis,p.ratePpm,p.fixedMinor,p.style,p.method,p.months,p.dueOn,p.agreement==="yes",version]);
 if(p.agreement==="yes"){
  const {rows:[details]}=await db.query("select b.name,b.currency,c.decimals,p.display_name from app.books b join app.currencies c on c.code=b.currency join app.parties p on p.id=$2 and p.book_id=b.id where b.id=$1",[book,p.borrower]);
  const format=(n:string)=>{const s=n.padStart(details.decimals+1,"0");return details.currency+" "+(details.decimals?s.slice(0,-details.decimals)+"."+s.slice(-details.decimals):s);};
  const text=[`Loan from ${details.name} to ${details.display_name}`,`Principal: ${format(p.amountMinor)}`,`Effective: ${p.occurredOn}`,`Interest: ${p.basis} ${p.ratePpm?Number(p.ratePpm)/10000+"%":p.fixedMinor?format(p.fixedMinor):""}`,`Repayment: ${p.style} ${p.method??""}`,p.months&&`Term: ${p.months} months`,p.dueOn&&`Due: ${p.dueOn}`].filter(Boolean).join("\n");
  await db.query("insert into app.agreements(book_id,loan_id,terms_version,template,body,body_sha256) values($1,$2,$5,'loan-v1',$3,$4)",[book,id,text,createHash("sha256").update(text).digest(),version]);
 }
}

export async function changeTerms(db:Connection,book:string,loan:string,p:Payload,outstanding:string){
 const {rows:[current]}=await db.query("select version,effective_on::text from app.loan_terms where loan_id=$1 order by version desc limit 1",[loan]);
 if(!current||current.effective_on>=p.occurredOn||BigInt(outstanding)<=0n)throw new HttpError(422,"INVALID_TERMS_DATE");
 const version=current.version+1;
 const {rows:[details]}=await db.query("select borrower_party_id from app.loans where id=$1",[loan]);
 await saveTerms(db,book,loan,{...p,amountMinor:outstanding,borrower:details.borrower_party_id},version);
}

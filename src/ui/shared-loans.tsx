"use client";
import {api} from "./http";
import {SubmitForm} from "./forms";
import {displayMoney,toMinor} from "@/domain/money/format";
export interface BorrowedLoan {id:string;lender:{name:string,partnership?:string};principal:string;currency:string;status:string;disbursedOn:string;reports:{id:string,amount:string,status:string,on:string}[];agreements:{id:string,body:string,status:string,sha256:string}[]}
export function AgreementPDF({id}:{id:string}){
 return <SubmitForm button="Download accepted agreement" submit={async()=>{const {file}=await api<{file:string}>("agreements/"+id+"/pdf",{});location.assign("/api/v1/files/"+file);}}><span/></SubmitForm>;
}
export function Borrower({loans,done}:{loans:BorrowedLoan[],done:()=>void}){
 return <section className="panel"><h2>Loans shared with me</h2>{loans.length===0&&<p className="empty">No borrower invitations accepted.</p>}{loans.map(l=><details key={l.id}><summary>{l.lender.partnership??l.lender.name} · {displayMoney(l.principal,l.currency,l.currency==="JPY"?0:2)}</summary><p>{l.status} · given {l.disbursedOn}</p>{l.reports.map(r=><div className="row" key={r.id}>{r.on} · {r.status}<b>{displayMoney(r.amount,l.currency,l.currency==="JPY"?0:2)}</b></div>)}<SubmitForm button="Report a payment" after={done} submit={d=>api("shared-loans/"+l.id+"/report",{paidOn:d.on,amountMinor:toMinor(d.amount,l.currency==="JPY"?0:2),note:d.note})}><label>Payment date<input name="on" type="date" required/></label><label>Amount paid<input name="amount" inputMode="decimal" required/></label><label>Payment note<input name="note" maxLength={500}/></label></SubmitForm>{l.agreements.map(a=><details key={a.id}><summary>Loan agreement · {a.status}</summary><p className="wrapped">{a.body}</p>{a.status==="accepted"&&<AgreementPDF id={a.id}/>}{a.status==="sent"&&<><SubmitForm submit={()=>api("agreements/"+a.id+"/code",{})} button="Email my confirmation code"><span>Review the agreement before accepting.</span></SubmitForm><SubmitForm after={done} submit={async d=>{const r=await api<{status:string}>("agreements/"+a.id+"/accept",{code:d.code,sha256:a.sha256});if(r.status!=="accepted")throw new Error(r.status.replaceAll("_"," "));}} button="Accept agreement"><label>Email code<input name="code" pattern="[0-9]{6}" autoComplete="one-time-code" required/></label></SubmitForm><SubmitForm submit={()=>api("agreements/"+a.id+"/decline",{})} after={done} button="Decline agreement"><span/></SubmitForm></>}</details>)}</details>)}</section>
}

export interface FundedLoan{id:string;funderId:string;currency:string;borrower:string;myPrincipal:string;stillLent:string;dueToMe:string;myInterestSharePpm:number}
export function Funded({loans}:{loans:FundedLoan[]}){
 if(!loans.length)return null;
 return <section className="panel"><h2>Loans I co-funded</h2>{loans.map(l=><details key={l.funderId}><summary>{l.borrower} · {displayMoney(l.stillLent,l.currency,l.currency==="JPY"?0:2)} at risk</summary><p>Principal provided {displayMoney(l.myPrincipal,l.currency,l.currency==="JPY"?0:2)} · {l.myInterestSharePpm/10000}% interest share</p><p>Due to you {displayMoney(l.dueToMe,l.currency,l.currency==="JPY"?0:2)}</p></details>)}</section>;
}

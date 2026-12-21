"use client";
import {Rearrange} from "./list-order";
import {RecordActions} from "./record-actions";
import {useState} from "react";
import {Summary,Modal,Forward,day,initials,money} from "./ledger-view";
import {Entry} from "./entry";
import {AgreementPDF} from "./shared-loans";
import {SubmitForm} from "./forms";
import {api} from "./http";
import type {BookData} from "./types";

export function Lending({data,done,give}:{data:BookData;done:()=>void;give:()=>void}){
 const {book,loans}=data;
 const root="books/"+book.id;
 const [borrower,setBorrower]=useState("");
 const [payment,setPayment]=useState<string|null>(null);
 const total=(key:"outstanding"|"arrears")=>loans.reduce((sum,l)=>sum+BigInt(l[key]),0n);
 const active=loans.filter(l=>["active","principal_only"].includes(l.status??""));
 return <>
  <Summary items={[["Outstanding principal",money(book,total("outstanding"))],["Interest received",money(book,data.totals.interest)],["Overdue",money(book,total("arrears"))]]}/>
  <div className="section-bar"><h2>Borrowers</h2>
   <Rearrange title="loans" list={book.id+":loans"} items={loans}/>
   {book.writable&&<div className="loan-tools">
    {data.parties.length>0&&<button className="primary" onClick={give}>Give a loan</button>}
    {active.length>0&&<button onClick={()=>setPayment(payment===null?"":null)}>Record payment</button>}
    <Modal label="Add borrower">{close=><SubmitForm button="Save borrower" submit={async fields=>{
     const person=await api<{id:string}>(root+"/parties",fields);setBorrower(person.id);close();done();
    }}><label>Borrower name<input required name="name" maxLength={80}/></label></SubmitForm>}</Modal>
   </div>}
  </div>
  {book.writable&&data.parties.length>0&&<details className="panel"><summary>Manage borrowers and contacts</summary><Rearrange title="contacts" list={book.id+":parties"} items={data.parties}/>
   {data.parties.map(p=><div key={p.id} className="record-row"><span>{p.name}</span><RecordActions kind="parties" item={p} data={data} done={done}/></div>)}
  </details>}
  {borrower&&data.parties.some(p=>p.id===borrower)&&<div className="alert" role="status">{data.parties.find(p=>p.id===borrower)?.name??"Borrower"} added. <a href={"/workspace?tab=give&book="+book.id+"&borrower="+borrower}>Give this borrower a loan</a></div>}
  {payment!==null&&book.writable&&<Entry key={payment} data={{...data,loans:active}} locked initial="loan.record_payment" preset={payment?{loan:payment}:{}} done={done}/>}
  {!loans.length&&<p className="panel">No loans recorded yet. {data.parties.length?"Select Give a loan to choose a borrower and funding account.":"Add a borrower to start lending."}</p>}
  {book.kind==="partnership"&&BigInt(data.totals.lent_out)!==total("outstanding")&&<p>Outstanding principal includes co-funders. The partnership’s share is {money(book,data.totals.lent_out)}.</p>}
  {loans.map((l,i)=>{
   const open=active.includes(l);
   return <details className="borrower" key={l.id}>
    <summary className="ledger-card account-row">
     <span className="account-name"><span className={"initials color"+(l.overdue?4:i%4)}>{initials(l.name)}</span>{l.name}</span>
     <span><small>Outstanding</small>{money(book,l.outstanding)}</span>
     <span><small>Next payment</small>{l.next?day(l.next):"—"}</span>
     <span><small>Status</small><span className={"status "+(l.overdue?"late":"")}>{l.overdue?"Overdue":open?l.status==="principal_only"?"Principal only":"On track":l.status}</span></span><Forward/>
    </summary>
    <div className="loan-details">
     <p>Disbursed {day(l.disbursed_on)} · Original principal {money(book,l.principal_minor)} · Interest received {money(book,l.received)} · Overdue {money(book,l.arrears)}</p>
     {book.writable&&<div className="record-row">
      <RecordActions kind="parties" item={{id:l.borrower_party_id,name:l.name}} data={data} done={done}/>
      {open&&l.managed&&<Modal label="Edit loan terms">{close=><Entry data={data} locked initial="loan.change_terms" preset={{loan:l.id}} done={()=>{close();done();}}/>}</Modal>}
      {open&&l.managed&&<Modal label="Close loan">{close=><Entry data={data} locked initial="loan.close" preset={{loan:l.id}} done={()=>{close();done();}}/>}</Modal>}
      <RecordActions kind="loans" item={l} data={data} done={done}/>
     </div>}
     {l.agreement&&<AgreementPDF id={l.agreement}/>}
     {book.writable&&open&&<button onClick={()=>{setPayment(l.id);window.scrollTo(0,0);}}>Record payment for {l.name}</button>}
     {book.writable&&l.managed&&<details><summary>Borrower payment details</summary><p>{l.pay_to?.label??"No payment method shared."}</p>
      <SubmitForm button="Update payment details" after={done} submit={d=>api(root+"/loans/"+l.id+"/payment-details",{method:d.method||null})}>
       <label>Share with this borrower<select name="method"><option value="">No payment details</option>{data.paymentMethods.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
      </SubmitForm></details>}
    </div>
   </details>;
  })}

 </>;
}

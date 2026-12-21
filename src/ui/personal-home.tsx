"use client";
import {useState} from "react";
import {ChartPie,Pencil,Trash2,ListChecks,CheckCircle2} from "lucide-react";
import {useRows} from "./book-panels";
import {Modal,money,day} from "./ledger-view";
import {SubmitForm} from "./forms";
import {Review,Entry,draftFields} from "./entry";
import {api} from "./http";
import type {BookData,HomeData,Preview} from "./types";

const tasks={
 draft:["Saved drafts","add"],vote:["Votes waiting","approvals"],report:["Payment reports","loans"],
 overdue:["Overdue loans","loans"],issue:["Assigned issues","checks"],allocation:["Profit choices","split"],
 dealOffer:["IPO copies to review","deals"],loanOffer:["Loan copies to review","loans"]
} as const;
type Destination=typeof tasks[keyof typeof tasks][1]|"partnerships";
export interface PersonalSummary {
 totals:{currency:string;decimals:number;capital:string;receivable:string;payable:string}[];
 cards:{id:string;name:string;currency:string;decimals:number;capital:string;total_value:string;free_cash:string}[];
 attention:{book_id:string;kind:keyof typeof tasks;count:number}[];
 claims:{id:string;book_id:string;kind:string;claimant:string}[];
}

export function PersonalHome({home,open,done}:{home:HomeData;open:(book:string,tab:Destination)=>void;done:()=>void}){
 const {totals,attention,claims}=home.summary;
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const name=(id:string)=>home.books.find(b=>b.id===id)?.name;
 async function decide(path:string,body:Record<string,string>){
  setBusy(true);setMessage("");
  try{await api(path,body);done();}catch(e){setMessage((e as Error).message);}finally{setBusy(false);}
 }
 const count=attention.reduce((n,a)=>n+a.count,0)+claims.length+home.invites.length;
 return <div className="personal-overview overview-columns">
  <section className="panel"><h2><ChartPie/>My position</h2>
   {totals.map(t=><div className="currency-position" key={t.currency}>
    <h3>{t.currency}</h3>
    <dl className="figures">
     <div><dt>My partnership capital</dt><dd>{money(t,t.capital)}</dd></div>
     <div><dt>Owed to me</dt><dd>{money(t,t.receivable)}</dd></div>
     <div><dt>I owe on linked loans</dt><dd>{money(t,t.payable)}</dd></div>
    </dl>
   </div>)}
   <small>Partnership capital excludes unshared profit. Owed to me includes my share of personal loans and reimbursements due to me.</small>
  </section>
  <section className="panel attention"><h2><ListChecks/>Needs my attention</h2>
   {!count&&<p className="empty-note"><CheckCircle2 size={20}/>Nothing waiting for you.</p>}
  {attention.map(a=><div key={a.book_id+a.kind} className="row"><span>{name(a.book_id)}</span><button onClick={()=>open(a.book_id,tasks[a.kind][1])}>{tasks[a.kind][0]} ({a.count})</button></div>)}
   {claims.map(c=><div key={c.id}><p>@{c.claimant} claimed the {c.kind.replaceAll("_"," ")} invitation for {name(c.book_id)}.</p><div className="actions">
    {(["confirm","revoke"] as const).map(action=><button key={action} disabled={busy} onClick={()=>decide("invitations/decide",{id:c.id,action})}>{action==="confirm"?"Confirm claimant":"Revoke invitation"}</button>)}</div></div>)}
   {home.invites.map(i=><div key={i.id}><p>{i.inviter?.name} invited you as {i.kind.replaceAll("_"," ")}{i.bookName?" · "+i.bookName:""}.</p><div className="actions">
    <button disabled={busy} onClick={()=>decide("invitations/accept",{id:i.id})}>Accept invitation</button>
    <button disabled={busy} onClick={()=>decide("invitations/decide",{id:i.id,action:"decline"})}>Decline invitation</button></div></div>)}
   <p role="status">{message}</p>
  </section>
 </div>;
}

export function SavedDrafts({data,revision,done}:{data:BookData;revision:number;done:()=>void}){
 const [offset,page]=useState(0),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const root="books/"+data.book.id;
 const {rows,error}=useRows<{id:string;type:string;payload:Record<string,string>|null;preview:Preview;preview_hash:string}>(root+"/my-drafts?offset="+offset,revision);
 if(!rows.length&&!offset&&!message&&!error)return null;
 return <section className="panel"><h2>Saved drafts</h2>{error&&<p role="alert">{error}</p>}
  {rows.map(d=><details key={d.id}><summary>{d.preview.title} · {day(d.preview.details.occurredOn)}</summary><Review preview={d.preview} data={data}/>
   <div className="actions record-actions">
   <button className="primary" disabled={busy} onClick={async()=>{setBusy(true);try{
    const r=await api<{status:string}>(root+"/commands/"+d.id+"/confirm",{previewHash:d.preview_hash});
    setMessage(r.status==="posted"?"Entry posted.":"Sent for approval.");page(0);
   }catch(e){setMessage((e as Error).message);}finally{setBusy(false);done();}}}>Confirm saved draft</button>
   {d.payload&&<Modal onDismiss={done} label="Edit draft" trigger={<><Pencil/>Edit draft</>}>{close=>
    <><p>Previewing your changes replaces the saved draft. Confirm separately to post it.</p>
     <Entry data={data} locked editDraft={d.id} initial={d.type} preset={draftFields(d.payload!,data.book.decimals)} done={()=>{close();done();}}/>
    </>}</Modal>}
   <Modal label="Delete draft" trigger={<><Trash2/>Delete draft</>}>{close=><SubmitForm button="Delete draft" submit={()=>api(root+"/my-drafts/"+d.id+"/discard",{})} after={()=>{close();page(0);done();}}>
    <p>Discard the draft for {d.preview.title}? No money has been posted.</p><button type="button" onClick={close}>Cancel</button>
   </SubmitForm>}</Modal></div></details>)}
  <div className="actions">{offset>0&&<button onClick={()=>page(offset-25)}>Newer drafts</button>}{rows.length===25&&<button onClick={()=>page(offset+25)}>Older drafts</button>}</div>
  <p role="status">{message}</p></section>;
}

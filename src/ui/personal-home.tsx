"use client";
import {useState} from "react";
import {displayMoney} from "@/domain/money/format";
import {useRows} from "./book-panels";
import {Review} from "./entry";
import {api} from "./http";
import type {BookData,HomeData,Preview} from "./types";

const tasks={
 draft:["Saved drafts","add"],vote:["Votes waiting","approvals"],report:["Payment reports","loans"],
 overdue:["Overdue loans","loans"],issue:["Assigned issues","checks"],allocation:["Profit choices","home"],
 dealOffer:["IPO copies to review","deals"],loanOffer:["Loan copies to review","loans"]
} as const;
type Destination=typeof tasks[keyof typeof tasks][1]|"partnerships";
export interface PersonalSummary {
 totals:{currency:string;decimals:number;capital:string;receivable:string;payable:string}[];
 cards:{id:string;name:string;currency:string;decimals:number;capital:string;total_value:string;free_cash:string}[];
 attention:{book_id:string;kind:keyof typeof tasks;count:number}[];
 claims:{id:string;book_id:string;kind:string;claimant:string}[];
}

export function PersonalHome({home,personal,open,done}:{home:HomeData;personal:string;open:(book:string,tab:Destination)=>void;done:()=>void}){
 const {totals,cards,attention,claims}=home.summary;
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const name=(id:string)=>home.books.find(b=>b.id===id)?.name;
 async function decide(path:string,body:Record<string,string>){
  setBusy(true);setMessage("");
  try{await api(path,body);done();}catch(e){setMessage((e as Error).message);}finally{setBusy(false);}
 }
 return <>
  <section className="panel"><h2>My position</h2>{totals.map(t=>{
   const money=(value:string)=>displayMoney(value,t.currency,t.decimals);
   return <div key={t.currency}><h3>{t.currency}</h3><div className="grid3">
    <div className="tile"><small>My partnership capital</small><strong>{money(t.capital)}</strong></div>
    <div className="tile"><small>Owed to me</small><strong>{money(t.receivable)}</strong></div>
    <div className="tile"><small>I owe on linked loans</small><strong>{money(t.payable)}</strong></div>
   </div></div>;
  })}<small>Partnership capital excludes unshared profit. Owed to me includes my personal book’s share of outstanding loans and reimbursements due to me.</small></section>
  <section className="panel"><h2>My partnerships</h2>{!cards.length&&<button onClick={()=>open(personal,"partnerships")}>Open partnerships</button>}
   {cards.map(c=>{const money=(n:string)=>displayMoney(n,c.currency,c.decimals);
    const count=attention.filter(a=>a.book_id===c.id).reduce((n,a)=>n+a.count,0)+claims.filter(a=>a.book_id===c.id).length;
    return <article key={c.id}><button onClick={()=>open(c.id,"home")}>{c.name}</button><p>{c.currency} · My capital {money(c.capital)} · Book value {money(c.total_value)} · Free cash {money(c.free_cash)} · Needs attention {count}</p></article>;
   })}</section>
  <section className="panel"><h2>Needs my attention</h2>
   {!attention.length&&!claims.length&&!home.invites.length&&<p>Nothing waiting for you.</p>}
   {attention.map(a=><div key={a.book_id+a.kind} className="row"><span>{name(a.book_id)}</span><button onClick={()=>open(a.book_id,tasks[a.kind][1])}>{tasks[a.kind][0]} ({a.count})</button></div>)}
   {claims.map(c=><div key={c.id}><p>@{c.claimant} claimed the {c.kind.replaceAll("_"," ")} invitation for {name(c.book_id)}.</p><div className="actions">
    {(["confirm","revoke"] as const).map(action=><button key={action} disabled={busy} onClick={()=>decide("invitations/decide",{id:c.id,action})}>{action==="confirm"?"Confirm claimant":"Revoke invitation"}</button>)}</div></div>)}
   {home.invites.map(i=><div key={i.id}><p>{i.inviter?.name} invited you as {i.kind.replaceAll("_"," ")}{i.bookName?" · "+i.bookName:""}.</p><div className="actions">
    <button disabled={busy} onClick={()=>decide("invitations/accept",{id:i.id})}>Accept invitation</button>
    <button disabled={busy} onClick={()=>decide("invitations/decide",{id:i.id,action:"decline"})}>Decline invitation</button></div></div>)}
   <p role="status">{message}</p>
  </section>
 </>;
}

export function SavedDrafts({data,revision,done}:{data:BookData;revision:number;done:()=>void}){
 const [offset,page]=useState(0),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const root="books/"+data.book.id;
 const {rows,error}=useRows<{id:string;preview:Preview;preview_hash:string}>(root+"/my-drafts?offset="+offset,revision);
 if(!rows.length&&!offset&&!message&&!error)return null;
 return <section className="panel"><h2>Saved drafts</h2>{error&&<p role="alert">{error}</p>}
  {rows.map(d=><details key={d.id}><summary>{d.preview.title} · {d.preview.details.occurredOn}</summary><Review preview={d.preview} data={data}/>
   <button disabled={busy} onClick={async()=>{setBusy(true);try{
    const r=await api<{status:string}>(root+"/commands/"+d.id+"/confirm",{previewHash:d.preview_hash});
    setMessage(r.status==="posted"?"Entry posted.":"Sent for approval.");page(0);
   }catch(e){setMessage((e as Error).message);}finally{setBusy(false);done();}}}>Confirm saved draft</button></details>)}
  <div className="actions">{offset>0&&<button onClick={()=>page(offset-25)}>Newer drafts</button>}{rows.length===25&&<button onClick={()=>page(offset+25)}>Older drafts</button>}</div>
  <p role="status">{message}</p></section>;
}

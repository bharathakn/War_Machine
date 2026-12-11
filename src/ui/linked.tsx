"use client";
import {useState} from "react";
import {Entry,Review} from "./entry";
import {useRows} from "./book-panels";
import {SubmitForm} from "./forms";
import {api} from "./http";
import {decimalAmount,displayMoney} from "@/domain/money/format";
import type {BookData,HomeData,Preview} from "./types";
import {commands} from "@/contracts/commands";

type Offer={copy_declined:boolean;id:string;payload:Record<string,string>;type:string;review_id:string|null;status:string|null;preview:Preview;preview_hash:string};
function DealCopy({offer,data,done}:{offer:Offer,data:BookData,done:()=>void}){
 const p=offer.payload,root="books/"+data.book.id+"/linked-drafts/"+offer.id;
 const [message,setMessage]=useState(""),[busy,setBusy]=useState(false),[applicationAccount,chooseApplicationAccount]=useState("");
 async function run(action:()=>Promise<unknown>){
  setBusy(true);setMessage("");
  try{await action();done();}catch(e){setMessage((e as Error).message);}finally{setBusy(false);}
 }
 const money=(n:string)=>displayMoney(n,data.book.currency,data.book.decimals);
 const state=offer.copy_declined?"Declined":offer.status??"Offered";
 return <details><summary>{p.roundName} · {commands[p.type]?.label} · {state}</summary>
  <p>{p.dealName} · {p.on}{p.from&&" · From "+p.from}{p.to&&" to "+p.to}</p>

  {offer.copy_declined?<button disabled={busy} onClick={()=>run(()=>api(root+"/decision",{decline:false}))}>Reconsider this event</button>:<>
   {(!offer.review_id||offer.status==="draft")&&<>
    <form onSubmit={e=>{e.preventDefault();const form=new FormData(e.currentTarget);
      void run(()=>api(root+"/preview",{bank:form.get("bank")||undefined,applicationAccount:applicationAccount||undefined,accountLabel:form.get("accountLabel")||undefined}));}}>
     {["deal.transfer","deal.apply","deal.result","deal.sale","deal.charge","deal.settle"].includes(p.type)&&
       <label>Bank for money entering or leaving this book<select name="bank" defaultValue={offer.preview?.details.bank??""}><option value="">No bank movement here</option>
       {data.sections.filter(s=>s.type==="bank"&&s.currency===data.book.currency).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
     {p.type==="deal.apply"&&!offer.review_id&&<>
      <label>Application account mapping<select value={applicationAccount} onChange={e=>chooseApplicationAccount(e.target.value)}>
       <option value="">Use the existing mapping or create a local label</option>
       {data.applicationAccounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
      {!applicationAccount&&<label>Label for a new application account (optional)<input name="accountLabel" maxLength={80}/></label>}
     </>}
     <button disabled={busy}>{offer.review_id?"Update copy preview":"Preview in my book"}</button>
    </form>
    <button disabled={busy} onClick={()=>run(()=>api(root+"/decision",{decline:true}))}>Decline this event</button>
   </>}
   {offer.preview&&<><Review data={data} preview={offer.preview}/>
    {Object.entries({principalMinor:"Principal",profitMinor:"Settlement share",grossMinor:"Gross proceeds",feeMinor:"Charges",costMinor:"Cost",amountMinor:"Amount"}).map(([key,label])=>offer.preview.details[key]&&<p key={key}>{label} · {money(offer.preview.details[key])}</p>)}
    {offer.preview.details.shares&&<p>Shares · {offer.preview.details.shares}</p>}
    {offer.preview.details.outcome&&<p>Allotment · {offer.preview.details.outcome.replaceAll("_"," ")}</p>}
    {offer.status==="draft"&&<button disabled={busy} onClick={()=>run(()=>api("books/"+data.book.id+"/commands/"+offer.review_id+"/confirm",{previewHash:offer.preview_hash}))}>Confirm this copy</button>}</>}
  </>}
  <p role="status">{message}</p>
 </details>;
}
export function Linked({home,data,revision,done}:{home:HomeData,data:BookData,revision:number,done:()=>void}){
 const [offset,setOffset]=useState(0);
 const {rows,error}=useRows<Offer>("books/"+data.book.id+"/linked-drafts?offset="+offset,revision);
 const [msg,setMsg]=useState("");
 if(!offset&&!home.links.length&&!rows.length&&!error)return null;
 return <section className="panel"><h2>Copies for my books</h2>{home.links.map(link=><details key={link.party_id}><summary>{link.host_name} · {link.target?"Connected":"Choose a book"}</summary><SubmitForm after={done} button="Offer future entries here" submit={d=>api("me/connect-book",{party:link.party_id,book:d.book})}><label>My destination book<select name="book" defaultValue={link.target??data.book.id}>{home.books.filter(b=>b.role!=="viewer").map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label></SubmitForm></details>)}
 {home.links.some(l=>l.target===data.book.id)&&<SubmitForm button="Include earlier IPO events" after={done} submit={()=>api("books/"+data.book.id+"/linked-drafts/sync",{})}><span>Review each round’s events in posting order.</span></SubmitForm>}
 {rows.map(r=>{if(r.type==="linked.deal_event")return <DealCopy key={r.id} offer={r} data={data} done={done}/>;const p=r.payload,preset:Record<string,string>={occurredOn:p.on};for(const k of ["amountMinor","costMinor","principalMinor","interestMinor","feeMinor","grossMinor","profitMinor"])if(p[k])preset[k]=decimalAmount(p[k],data.book.decimals);for(const k of ["shares","outcome"])if(p[k])preset[k]=p[k];
 return <details key={r.id}><summary>{commands[p.type]?.label??"Linked event"} · {p.on} · {r.status??"Offered"}</summary><p>{[p.borrower,p.dealName,p.roundName,p.from&&"From "+p.from,p.to&&"To "+p.to].filter(Boolean).join(" · ")}</p>
 {!r.review_id?<Entry data={data} initial={p.type} linkedId={r.id} preset={preset} done={done}/>:r.status==="draft"?<><Review data={data} preview={r.preview}/><button onClick={async()=>{try{await api("books/"+data.book.id+"/commands/"+r.review_id+"/confirm",{previewHash:r.preview_hash});done();}catch(e){setMsg((e as Error).message);done();}}}>Confirm this copy</button></>:null}</details>;})}<div className="actions">{offset>0&&<button onClick={()=>setOffset(offset-50)}>Previous events</button>}{rows.length===50&&<button onClick={()=>setOffset(offset+50)}>More events</button>}</div><p role="status">{msg||error}</p></section>;
}

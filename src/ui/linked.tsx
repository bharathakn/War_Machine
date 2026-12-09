"use client";
import {useState} from "react";
import {Entry,Review} from "./entry";
import {useRows} from "./book-panels";
import {SubmitForm} from "./forms";
import {api} from "./http";
import {decimalAmount} from "@/domain/money/format";
import type {BookData,HomeData,Preview} from "./types";
import {commands} from "@/contracts/commands";

type Offer={id:string;payload:Record<string,string>;type:string;review_id:string|null;status:string|null;preview:Preview;preview_hash:string};
export function Linked({home,data,revision,done}:{home:HomeData,data:BookData,revision:number,done:()=>void}){
 const {rows,error}=useRows<Offer>("books/"+data.book.id+"/linked-drafts",revision);
 const [msg,setMsg]=useState("");
 if(!home.links.length&&!rows.length&&!error)return null;
 return <section className="panel"><h2>Copies for my books</h2>{home.links.map(link=><details key={link.party_id}><summary>{link.host_name} · {link.target?"Connected":"Choose a book"}</summary><SubmitForm after={done} button="Offer future entries here" submit={d=>api("me/connect-book",{party:link.party_id,book:d.book})}><label>My destination book<select name="book" defaultValue={link.target??data.book.id}>{home.books.filter(b=>b.role!=="viewer").map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label></SubmitForm></details>)}
 {rows.map(r=>{const p=r.payload,preset:Record<string,string>={occurredOn:p.on};for(const k of ["amountMinor","costMinor","principalMinor","interestMinor","feeMinor","profitMinor"])if(p[k])preset[k]=decimalAmount(p[k],data.book.decimals);for(const k of ["shares","outcome"])if(p[k])preset[k]=p[k];
 return <details key={r.id}><summary>{commands[p.type]?.label??"Linked event"} · {p.on} · {r.status??"Offered"}</summary><p>{[p.borrower,p.dealName,p.roundName,p.from&&"From "+p.from,p.to&&"To "+p.to].filter(Boolean).join(" · ")}</p>
 {!r.review_id?<Entry data={data} initial={p.type} linkedId={r.id} preset={preset} done={done}/>:r.status==="draft"?<><Review data={data} preview={r.preview}/><button onClick={async()=>{try{await api("books/"+data.book.id+"/commands/"+r.review_id+"/confirm",{previewHash:r.preview_hash});done();}catch(e){setMsg((e as Error).message);done();}}}>Confirm this copy</button></>:null}</details>;})}<p role="status">{msg||error}</p></section>;
}

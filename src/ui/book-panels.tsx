"use client";
import {useEffect,useState} from "react";
import {api} from "./http";
import {SubmitForm} from "./forms";
import {Review} from "./entry";
import {displayMoney,toMinor} from "@/domain/money/format";
import type {BookData,Preview} from "./types";
export function useRows<T>(path:string,revision:number){
 const [result,set]=useState<{path:string;rows:T[];error:string}>({path:"",rows:[],error:""});
 useEffect(()=>{let on=true;api<T[]>(path).then(rows=>on&&set({path,rows,error:""})).catch(e=>on&&set({path,rows:[],error:e.message}));return()=>{on=false}},[path,revision]);
 return result.path===path?result:{path,rows:[] as T[],error:""};
}
export function Timeline({data,revision}:{data:BookData,revision:number}){
 const [cursor,setCursor]=useState(""),[history,setHistory]=useState<string[]>([]);
 const {rows,error}=useRows<{id:string,seq:string,label:string,kind:string,happened_on:string,amount_minor:string,is_reversed:boolean}>("books/"+data.book.id+"/timeline"+(cursor?"?before="+cursor:""),revision);
 return <section className="panel"><h2>Timeline</h2>{error?<p role="alert">{error}</p>:!rows.length?<p className="empty">No entries on this page.</p>:rows.map(r=><div className="row" key={r.id}><span><strong>{r.label??r.kind.replaceAll("_"," ")}</strong><small>{r.happened_on}{r.is_reversed?" · Reversed":""}</small></span><b className="money">{r.amount_minor===null?"—":displayMoney(r.amount_minor,data.book.currency,data.book.decimals)}</b></div>)}<div className="actions">{history.length>0&&<button onClick={()=>{setCursor(history.at(-1)!);setHistory(history.slice(0,-1));}}>Newer</button>}{rows.length===50&&<button onClick={()=>{setHistory([...history,cursor]);setCursor(rows.at(-1)!.seq);}}>Older</button>}</div></section>;
}
export function Setup({data,done}:{data:BookData,done:()=>void}){
 const base="books/"+data.book.id;
 return <section className="panel"><h2>Book setup</h2>{data.book.role==="admin"&&<SubmitForm submit={d=>api(base,d,"PATCH")} after={done} button="Save opening date"><label>Opening date<input name="startDate" type="date" defaultValue={data.book.start_date??""} required/></label></SubmitForm>}
 <SubmitForm submit={d=>api(base+"/sections",d)} after={done} button="Add section"><div className="formgrid"><label>Section name<input name="name" required maxLength={80}/></label><label>Section type<select name="type">{["bank","investment","physical","loans","deal","hold","other"].map(t=><option key={t}>{t}</option>)}</select></label></div></SubmitForm>
 <SubmitForm submit={d=>api(base+"/purposes",d)} after={done} button="Add purpose"><label>Reserve or purpose name<input name="name" required/></label></SubmitForm>
 <SubmitForm submit={d=>api(base+"/parties",d)} after={done} button="Add person or group"><label>Borrower, co-investor or deal side<input name="name" required/></label></SubmitForm></section>
}
export function Partnership({data,done}:{data:BookData,done:()=>void}){
 const [link,setLink]=useState("");
 return <section className="panel"><h2>Members</h2>{data.members.map(m=><div className="row" key={m.id}><strong>{m.name}</strong><span>{m.role}</span></div>)}{data.book.writable&&<details><summary>Invite someone</summary><SubmitForm button="Create invitation" submit={async d=>{
 const res=await api<{link:string|null}>("books/"+data.book.id+"/invitations",{kind:d.kind,...(d.email?{email:d.email}:{}),...(d.partyId?{partyId:d.partyId}:{})});setLink(res.link?location.origin+res.link:"The invitation is available in the recipient’s account.");done();
 }}><label>Relationship<select name="kind">{(data.book.kind==="partnership"&&data.book.role==="admin"?["member","viewer","borrower","co_investor","deal_side"]:["borrower","co_investor","deal_side"]).map(v=><option key={v}>{v}</option>)}</select></label><label>Linked party for a borrower or deal side<select name="partyId"><option value="">None</option>{data.parties.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label><label>Verified email or leave empty to issue a link<input name="email" type="email"/></label></SubmitForm>{link&&<p className="wrap">{link}</p>}</details>}</section>;
}
export function Approvals({data,revision,done}:{data:BookData,revision:number,done:()=>void}){
 const path="books/"+data.book.id;
 const {rows,error}=useRows<{id:string,command_id:string,action:string,status:string,my_vote:string,payload_hash:string,preview:Preview}>(path+"/approvals",revision);
 const [msg,setMsg]=useState("");
 async function action(r:typeof rows[number],value:string){try{if(value==="post")await api(path+"/commands/"+r.command_id+"/confirm",{previewHash:r.payload_hash});else await api(path+"/approvals/"+r.id+"/vote",{previewHash:r.payload_hash,decision:value});done();setMsg("Saved.");}catch(e){setMsg((e as Error).message);}}
 return <section className="panel"><h2>Approvals</h2>{!rows.length&&<p className="empty">{error||"No approvals yet."}</p>}{rows.map(r=><details key={r.id}><summary>{r.preview.title} · {r.status}</summary><Review data={data} preview={r.preview}/><div className="actions">{r.status==="pending"&&r.my_vote==="pending"&&<><button onClick={()=>action(r,"approved")}>Approve</button><button onClick={()=>action(r,"declined")}>Decline</button></>}{r.status==="approved"&&data.book.writable&&<button onClick={()=>action(r,"post")}>Record approved entry</button>}</div></details>)}<p role="status">{msg}</p></section>;
}
export function CheckBook({data,done,revision}:{data:BookData,done:()=>void,revision:number}){
 const path="books/"+data.book.id+"/checks";const {rows,error}=useRows<{id:string,name:string,result:string,as_of:string}>(path,revision);
 return <section className="panel"><h2>Check a balance</h2>{data.book.writable&&<SubmitForm submit={d=>api(path,{sectionId:d.sectionId,asOf:d.asOf,actualMinor:toMinor(d.actual,data.book.decimals)})} after={done} button="Compare balances"><label>Section<select name="sectionId" required>{data.sections.filter(s=>s.type!=="deal"&&s.type!=="loans").map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>As of<input name="asOf" type="date" required/></label><label>Actual balance for this book<input name="actual" inputMode="decimal" required/></label></SubmitForm>}{error&&<p>{error}</p>}{rows.map(r=><div className="row" key={r.id}><span>{r.name} · {r.as_of}</span><strong>{r.result}</strong></div>)}</section>;
}

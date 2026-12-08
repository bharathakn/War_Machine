"use client";
import {useState} from "react";
import {commands,fields,type Field} from "@/contracts/commands";
import {toMinor,displayMoney} from "@/domain/money/format";
import type {BookData,Preview} from "./types";
import {api} from "./http";

function choices(field:Field,data:BookData){
 const kind=fields[field][1];
 if(kind==="member")return data.members.filter(m=>m.role!=="viewer");
 if(kind==="party")return data.parties;
 if(kind==="purpose")return data.purposes;
 if(kind==="loan")return data.loans.filter(l=>l.status==="active"||l.status==="principal_only");
 if(kind.includes("|"))return kind.split("|").map(id=>({id,name:id.replaceAll("_"," ")}));
 if(["bank","asset","hold","loans"].includes(kind))return data.sections.filter(s=>kind==="asset"?["investment","physical","other"].includes(s.type??""):s.type===kind);
}
export function Review({preview,data}:{preview:Preview,data:BookData}){
 const money=(v:string)=>displayMoney(v,data.book.currency,data.book.decimals);
 const names=new Map([...data.sections,...data.members,...data.parties,...data.loans,...data.purposes].map(s=>[s.id,s.name]));
 return <div><h3>{preview.title}</h3><p>{preview.details.occurredOn}</p>{preview.effects.map((l,i)=><div className="row" key={i}><span>{names.get(l.section_id??l.member_id??"")??l.account.replaceAll("_"," ")}<small> · {l.account.replaceAll("_"," ")}</small></span><b>{BigInt(l.amount_minor)>0n?"+":""}{money(l.amount_minor)}</b></div>)}{preview.values.map(v=><div className="row" key={v.section_id}><span>{names.get(v.section_id)} · current value</span><b>{money(v.value_minor)}</b></div>)}{preview.after.map((v,i)=><div className="row" key={i}><span>{names.get(v.section)} after entry</span><b>{money(v.balance)}</b></div>)}{preview.split?.members.map(m=><div key={m.id} className="row"><span>{names.get(m.id)} · profit share</span><b>{money(m.amount)}</b></div>)}{preview.approval&&<p className="alert">Member approval is required before posting.</p>}</div>;
}
export function Entry({data,initial="member.contribute",preset={},done}:{data:BookData,initial?:string,preset?:Record<string,string>,done:()=>void}){
 const [type,setType]=useState(initial),[draft,setDraft]=useState<{id:string,preview:Preview,preview_hash:string}|null>(null),[msg,setMsg]=useState(""),[busy,setBusy]=useState(false);
 const [id,setId]=useState(()=>crypto.randomUUID());
 const def=commands[type];const names=[...new Set<Field>(["occurredOn",...def.required,...(def.optional??[]),"note"])];
 const path="books/"+data.book.id+"/commands";
 async function request(form:HTMLFormElement){
  const payload:Record<string,string>={};const raw=new FormData(form);
  for(const key of names){const value=String(raw.get(key)??"").trim();if(!value)continue;const kind=fields[key][1];payload[key]=["money","zeroMoney","percent"].includes(kind)?toMinor(value,kind==="percent"?4:data.book.decimals):kind==="weights"?value.split(",").map(v=>toMinor(v.trim(),4)).join(","):value;}
  const result=await api<{id:string,preview:Preview,preview_hash:string}>(path,{id,type,version:1,payload});setDraft(result);
 }
 async function run(fn:()=>Promise<void>){setBusy(true);setMsg("");try{await fn();}catch(e){setMsg((e as Error).message);}finally{setBusy(false);}}
 if(!data.book.writable)return <p className="alert">This book is read-only for your account.</p>;
 if(!data.book.start_date)return <p className="alert">Choose the book’s opening date under Setup before recording an entry.</p>;
 return <section className="panel"><h2>{draft?"Review entry":"Record an entry"}</h2>{draft?<><Review preview={draft.preview} data={data}/><div className="actions"><button disabled={busy} className="primary" onClick={()=>run(async()=>{const r=await api<{status:string}>(path+"/"+draft.id+"/confirm",{previewHash:draft.preview_hash});setMsg(r.status==="posted"?"Entry posted.":"Sent for approval.");setDraft(null);setId(crypto.randomUUID());done();})}>Confirm entry</button><button disabled={busy} onClick={()=>{setDraft(null);setId(crypto.randomUUID());}}>Edit</button></div></>:<form onChange={()=>setId(crypto.randomUUID())} onSubmit={e=>{e.preventDefault();const form=e.currentTarget;void run(()=>request(form));}}>
 <label>Action<select value={type} onChange={e=>setType(e.target.value)}>{Object.entries(commands).map(([key,s])=><option key={key} value={key}>{s.label}</option>)}</select></label><div className="formgrid" key={type}>{names.map(f=>{const [label,kind]=fields[f],options=choices(f,data);const required=f==="occurredOn"||def.required.includes(f);return <label key={f}>{label}{!required&&<small>Optional</small>}{options?<select name={f} defaultValue={preset[f]??""} required={required}><option value="">Choose…</option>{options.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select>:<input name={f} required={required} defaultValue={preset[f]??(type.startsWith("setup.opening")&&f==="occurredOn"?data.book.start_date!:"")} type={kind==="date"?"date":kind==="months"?"number":"text"} inputMode={["money","zeroMoney","percent"].includes(kind)?"decimal":undefined}/>}</label>;})}</div>{type==="profit.split"&&<small>Custom method uses percentages in this order: {data.members.filter(m=>m.role!=="viewer").map(m=>m.name).join(", ")}.</small>}<div><button className="primary" disabled={busy}>Preview entry</button></div></form>}<p className="alert" role="status">{msg}</p></section>;
}

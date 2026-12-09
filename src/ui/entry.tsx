"use client";
import {useState} from "react";
import {commands,fields,type Field} from "@/contracts/commands";
import {toMinor,displayMoney} from "@/domain/money/format";
import type {BookData,Preview} from "./types";
import {api} from "./http";

function choices(field:Field,data:BookData){
 const kind=fields[field][1];
 if(kind==="paymentMethod")return data.paymentMethods;
 if(kind==="member")return data.members.filter(m=>m.role!=="viewer");
 if(kind==="valuation")return data.valuations;
 if(kind==="round")return data.rounds;
 if(kind==="side")return data.sides;
 if(kind==="dealAccount")return data.accounts;
 if(kind==="application")return data.applications;
 if(kind==="funder")return data.funders;
 if(kind==="report")return data.reports.map(r=>({...r,name:r.name+" · "+r.paid_on+" · "+displayMoney(r.amount_minor,data.book.currency,data.book.decimals)}));
 if(kind==="party")return data.parties;
 if(kind==="purpose")return data.purposes;
 if(kind==="loan")return data.loans;
 if(kind.includes("|"))return kind.split("|").map(id=>({id,name:id.replaceAll("_"," ")}));
 if(["bank","asset","hold","loans"].includes(kind))return data.sections.filter(s=>kind==="asset"?["investment","physical","other"].includes(s.type??""):s.type===kind);
}
function DealFunding({data}:{data:BookData}){
 const [amounts,setAmounts]=useState<Record<string,string>>({});
 const used=Object.entries(amounts).filter(([,v])=>v.trim());
 let encoded="";try{if(used.length)encoded=JSON.stringify(Object.fromEntries(used.map(([id,v])=>[id,toMinor(v,data.book.decimals)])));}catch{encoded="invalid";}
 return <details><summary>Split application funding across sides</summary><input type="hidden" name="fundedBy" value={encoded}/>{data.sides.map(o=><label key={o.id}>{o.name}<input inputMode="decimal" value={amounts[o.id]??""} onChange={e=>setAmounts({...amounts,[o.id]:e.target.value})}/></label>)}</details>;
}
function Funding({data}:{data:BookData}){
 const [rows,setRows]=useState<{id:string,party:string,principal:string,share:string,route:string}[]>([]);
 const change=(id:string,key:string,value:string)=>setRows(rows.map(r=>r.id===id?{...r,[key]:value}:r));
 let encoded="";
 try{if(rows.length)encoded=JSON.stringify(rows.map(r=>({party:r.party,principal:toMinor(r.principal,data.book.decimals),share:Number(toMinor(r.share,4)),route:r.route})));}catch{encoded="invalid";}
 return <fieldset><legend>Other funders</legend><input type="hidden" name="funding" value={encoded}/>{rows.map(r=><div key={r.id} className="formgrid"><label>Co-funder<select required value={r.party} onChange={e=>change(r.id,"party",e.target.value)}><option value="">Choose…</option>{data.parties.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>Principal provided<input required inputMode="decimal" value={r.principal} onChange={e=>change(r.id,"principal",e.target.value)}/></label><label>Share of interest (%)<input required inputMode="decimal" value={r.share} onChange={e=>change(r.id,"share",e.target.value)}/></label><label>Collection route<select value={r.route} onChange={e=>change(r.id,"route",e.target.value)}><option value="through_lender">Through our book</option><option value="direct">Direct to borrower and co-funder</option></select></label><button type="button" onClick={()=>setRows(rows.filter(x=>x.id!==r.id))}>Remove co-funder</button></div>)}<button type="button" onClick={()=>setRows([...rows,{id:crypto.randomUUID(),party:"",principal:"",share:"",route:"through_lender"}])}>Add co-funder</button><small>Your book provides the remaining principal and keeps the remaining interest share.</small></fieldset>;
}
export function Review({preview,data}:{preview:Preview,data:BookData}){
 const money=(v:string)=>displayMoney(v,data.book.currency,data.book.decimals);
 const names=new Map([...data.sections,...data.members,...data.parties,...data.loans,...data.purposes].map(s=>[s.id,s.name]));
 return <div><h3>{preview.title}</h3><p>{preview.details.occurredOn}</p>{preview.effects.map((l,i)=><div className="row" key={i}><span>{names.get(l.section_id??l.member_id??"")??l.account.replaceAll("_"," ")}<small> · {l.account.replaceAll("_"," ")}{l.quantity?" · "+l.quantity+" units":""}</small></span><b>{BigInt(l.amount_minor)>0n?"+":""}{money(l.amount_minor)}</b></div>)}{preview.values.map(v=><div className="row" key={v.section_id}><span>{names.get(v.section_id)} · current value</span><b>{v.value_minor===null?"Void":money(v.value_minor)}</b></div>)}{preview.after.map((v,i)=><div className="row" key={i}><span>{names.get(v.section)} after entry</span><b>{money(v.balance)}</b></div>)}{preview.split?.members.map(m=><div key={m.id} className="row"><span>{names.get(m.id)} · profit share</span><b>{money(m.amount)}</b></div>)}{preview.approval&&<p className="alert">Member approval is required before posting.</p>}</div>;
}
export function Entry({data,initial="member.contribute",preset={},importRow,linkedId,done}:{data:BookData,initial?:string,preset?:Record<string,string>,importRow?:string,linkedId?:string,done:()=>void}){
 const [type,setType]=useState(initial),[draft,setDraft]=useState<{id:string,preview:Preview,preview_hash:string}|null>(null),[msg,setMsg]=useState(""),[busy,setBusy]=useState(false);
 const [id,setId]=useState(()=>crypto.randomUUID());
 const [asset,setAsset]=useState(preset.asset??"");
 const physical=data.sections.find(s=>s.id===asset&&s.type==="physical");
 const def=commands[type];const names=[...new Set<Field>(["occurredOn",...def.required,...(def.optional??[]),"note"])].filter(f=>f!=="units"||physical);
 const path="books/"+data.book.id+"/commands";
 async function request(form:HTMLFormElement){
  const payload:Record<string,string>={};const raw=new FormData(form);
  for(const key of names){const value=String(raw.get(key)??"").trim();if(!value)continue;const kind=fields[key][1];payload[key]=["money","zeroMoney","percent"].includes(kind)?toMinor(value,kind==="percent"?4:data.book.decimals):kind==="weights"?value.split(",").map(v=>toMinor(v.trim(),4)).join(","):value;}
  const result=await api<{id:string,preview:Preview,preview_hash:string}>(path,{id,type,version:1,payload,importRow,linkedId});setDraft(result);
 }
 async function run(fn:()=>Promise<void>){setBusy(true);setMsg("");try{await fn();}catch(e){setMsg((e as Error).message);}finally{setBusy(false);}}
 if(!data.book.writable)return <p className="alert">This book is read-only for your account.</p>;
 if(!data.book.start_date)return <p className="alert">Choose the book’s opening date under Setup before recording an entry.</p>;
 return <section className="panel"><h2>{draft?"Review entry":"Record an entry"}</h2>{draft?<><Review preview={draft.preview} data={data}/><div className="actions"><button disabled={busy} className="primary" onClick={()=>run(async()=>{const r=await api<{status:string}>(path+"/"+draft.id+"/confirm",{previewHash:draft.preview_hash});setMsg(r.status==="posted"?"Entry posted.":"Sent for approval.");setDraft(null);setId(crypto.randomUUID());done();})}>Confirm entry</button><button disabled={busy} onClick={()=>{setDraft(null);setId(crypto.randomUUID());}}>Edit</button></div></>:<form onChange={()=>setId(crypto.randomUUID())} onSubmit={e=>{e.preventDefault();const form=e.currentTarget;void run(()=>request(form));}}>
 <label>Action<select value={type} disabled={!!linkedId} onChange={e=>{setType(e.target.value);setAsset(preset.asset??"");}}>{Object.entries(commands).map(([key,s])=><option key={key} value={key}>{s.label}</option>)}</select></label><div className="formgrid" key={type}>{names.map(f=>{const [label,kind]=fields[f],options=choices(f,data);const required=f==="occurredOn"||def.required.includes(f)||f==="units"&&!!physical?.quantity_unit&&type!=="asset.update_value";if(kind==="dealFunding")return <DealFunding key={f} data={data}/>;if(kind==="funding")return <Funding key={f} data={data}/>;return <label key={f}>{f==="units"&&physical?.quantity_unit?"Quantity ("+physical.quantity_unit+")":label}{!required&&<small>Optional</small>}{options?<select name={f} onChange={f==="asset"?e=>setAsset(e.target.value):undefined} defaultValue={preset[f]??""} required={required}><option value="">Choose…</option>{options.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select>:<input name={f} required={required} defaultValue={preset[f]??(type.startsWith("setup.opening")&&f==="occurredOn"?data.book.start_date!:"")} type={kind==="date"?"date":kind==="months"?"number":"text"} inputMode={["money","zeroMoney","percent"].includes(kind)?"decimal":undefined}/>}</label>;})}</div>{type==="profit.split"&&<small>Custom method uses percentages in this order: {data.members.filter(m=>m.role!=="viewer").map(m=>m.name).join(", ")}.</small>}<div><button className="primary" disabled={busy}>Preview entry</button></div></form>}<p className="alert" role="status">{msg}</p></section>;
}

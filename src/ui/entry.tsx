"use client";
import {DateInput} from "./date-input";
import {useState,useEffect} from "react";
import {commands,fields,type Field} from "@/contracts/commands";
import {EntryAmount} from "./entry-amount";
import {CurrencyAmount,NativeDetails} from "./native-currency";
import {fxSlots,convertedFields,type FxInput} from "@/domain/money/fx";
import {toMinor,displayMoney,decimalAmount} from "@/domain/money/format";
import type {BookData,Preview} from "./types";
import {api} from "./http";

function choices(field:Field,data:BookData,type:string,round:string,member:string){
 const kind=fields[field][1];
 if(kind==="payoutSplit")return data.splitChoices.filter(s=>s.member_id===member&&BigInt(s.available_minor)>0n).map(s=>({id:s.split_id,name:s.from_on+" – "+s.to_on+" · "+displayMoney(s.available_minor,data.book.currency,data.book.decimals)}));
 if(kind==="paymentMethod")return data.paymentMethods;
 if(kind==="member")return data.members.filter(m=>m.role!=="viewer");
 if(kind==="valuation")return data.valuations;
 if(kind==="round")return data.rounds.filter(r=>!r.mirror&&(type!=="deal.revise"||r.status==="finalised"||r.status==="settled"));
 if(kind==="proceeds")return data.proceeds.filter(p=>p.round_id===round).map(p=>({...p,name:p.name+" · "+displayMoney(p.kind==="sale"?p.proceeds_minor:p.charges_minor,data.book.currency,data.book.decimals)}));
 if(kind==="side")return data.sides;
 if(kind==="dealAccount")return data.accounts;
 if(kind==="application")return data.applications;
 if(kind==="funder")return data.funders;
 if(kind==="report")return data.reports.map(r=>({...r,name:r.name+" · "+r.paid_on+" · "+displayMoney(r.amount_minor,data.book.currency,data.book.decimals)}));
 if(kind==="party")return data.parties;
 if(kind==="purpose")return data.purposes;
 if(kind==="loan")return data.loans;
 if(kind.includes("|"))return kind.split("|").map(id=>({id,name:id.replaceAll("_"," ")}));
 if(["bank","asset","hold","loans"].includes(kind))return data.sections.filter(s=>kind==="asset"?["investment","physical","other"].includes(s.type??""):s.type===kind&&(!(type.startsWith("deal.")||type.startsWith("loan."))||s.currency===data.book.currency));
}
function DealFunding({data,initial}:{data:BookData;initial?:string}){
 const [amounts,setAmounts]=useState<Record<string,string>>(()=>initial&&initial!=="invalid"
  ?Object.fromEntries(Object.entries(JSON.parse(initial) as Record<string,string>).map(([id,v])=>[id,decimalAmount(v,data.book.decimals)])):{});
 const used=Object.entries(amounts).filter(([,v])=>v.trim());
 let encoded="";try{if(used.length)encoded=JSON.stringify(Object.fromEntries(used.map(([id,v])=>[id,toMinor(v,data.book.decimals)])));}catch{encoded="invalid";}
 return <details><summary>Split application funding across sides</summary><input type="hidden" name="fundedBy" value={encoded}/>{data.sides.map(o=><label key={o.id}>{o.name}<input inputMode="decimal" value={amounts[o.id]??""} onChange={e=>setAmounts({...amounts,[o.id]:e.target.value})}/></label>)}</details>;
}
function Funding({data,initial}:{data:BookData;initial?:string}){
 const [rows,setRows]=useState<{id:string,party:string,principal:string,share:string,route:string}[]>(()=>initial&&initial!=="invalid"
  ?JSON.parse(initial).map((r:{party:string;principal:string;share:number;route:string})=>({...r,id:crypto.randomUUID(),principal:decimalAmount(r.principal,data.book.decimals),share:decimalAmount(String(r.share),4)})):[]);
 const change=(id:string,key:string,value:string)=>setRows(rows.map(r=>r.id===id?{...r,[key]:value}:r));
 let encoded="";
 try{if(rows.length)encoded=JSON.stringify(rows.map(r=>({party:r.party,principal:toMinor(r.principal,data.book.decimals),share:Number(toMinor(r.share,4)),route:r.route})));}catch{encoded="invalid";}
 return <fieldset><legend>Other funders</legend><input type="hidden" name="funding" value={encoded}/>{rows.map(r=><div key={r.id} className="formgrid"><label>Co-funder<select required value={r.party} onChange={e=>change(r.id,"party",e.target.value)}><option value="">Choose…</option>{data.parties.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>Principal provided<input required inputMode="decimal" value={r.principal} onChange={e=>change(r.id,"principal",e.target.value)}/></label><label>Share of interest (%)<input required inputMode="decimal" value={r.share} onChange={e=>change(r.id,"share",e.target.value)}/></label><label>Collection route<select value={r.route} onChange={e=>change(r.id,"route",e.target.value)}><option value="through_lender">Through our book</option><option value="direct">Direct to borrower and co-funder</option></select></label><button type="button" onClick={()=>setRows(rows.filter(x=>x.id!==r.id))}>Remove co-funder</button></div>)}<button type="button" onClick={()=>setRows([...rows,{id:crypto.randomUUID(),party:"",principal:"",share:"",route:"through_lender"}])}>Add co-funder</button><small>Your book provides the remaining principal and keeps the remaining interest share.</small></fieldset>;
}
export function Review({preview,data}:{preview:Preview,data:BookData}){
 const money=(v:string)=>displayMoney(v,data.book.currency,data.book.decimals);
 const allocation=data.splitChoices.find(s=>s.split_id===preview.allocation);
 const names=new Map([...data.sections,...data.members,...data.parties,...data.loans,...data.purposes].map(s=>[s.id,s.name]));
 return <div><h3>{preview.title}</h3><p>{preview.details.occurredOn}</p>{preview.details.custody&&<p>Destination holder · {preview.details.destinationHolder||"Unnamed"}</p>}{allocation&&<p>Profit allocation · {allocation.from_on} – {allocation.to_on}</p>}{preview.deal?.revision&&<section><h4>Revision {preview.deal.revision.number}</h4><p>{preview.details.note}</p><p>Gross proceeds {money(preview.deal.revision.oldGross)} → {money(preview.details.grossMinor)} · Charges {money(preview.deal.revision.oldFee)} → {money(preview.details.feeMinor)}</p>
 {preview.deal.outcome?.map(o=>{const entitlement=BigInt(o.principal)+BigInt(o.balance??"0");const due=entitlement-BigInt(o.paid);return <p key={o.id}><strong>{o.name}</strong> · profit share {money(o.oldShare)} → {money(o.share)} · net entitlement {money(String(entitlement))} · net paid to side {money(o.paid)} · {due<0n?"to pay":"to receive"} {money(String(due<0n?-due:due))}</p>;})}
 {preview.locked&&<p>This correction touches a locked profit period.</p>}</section>}{preview.effects.map((l,i)=><div className="row" key={i}><span>{names.get(l.section_id??l.member_id??"")??l.account.replaceAll("_"," ")}<small> · {l.account.replaceAll("_"," ")}{l.quantity?" · "+l.quantity+" units":""}</small><NativeDetails line={l} data={data}/></span><b>{BigInt(l.amount_minor)>0n?"+":""}{money(l.amount_minor)}</b></div>)}{preview.values.map(v=><div className="row" key={v.section_id}><span>{names.get(v.section_id)} · current value<NativeDetails line={v} data={data}/></span><b>{v.value_minor===null?"Void":money(v.value_minor)}</b></div>)}{preview.after.map((v,i)=><div className="row" key={i}><span>{names.get(v.section)} after entry</span><b>{money(v.balance)}</b></div>)}{preview.split?.members.map(m=><div key={m.id} className="row"><span>{names.get(m.id)} · profit share</span><b>{money(m.amount)}</b></div>)}{preview.approval&&<p className="alert">Member approval is required before posting.</p>}</div>;
}
export function draftFields(payload:Record<string,string>,decimals:number){
 const values={...payload};
 for(const [name,value] of Object.entries(payload)){
  const kind=fields[name as Field]?.[1];
  if(kind==="money"||kind==="zeroMoney"||kind==="percent")values[name]=decimalAmount(value,kind==="percent"?4:decimals);
  if(kind==="weights")values[name]=value.split(",").map(n=>decimalAmount(n,4)).join(", ");
 }
 return values;
}
export function Entry({data,editDraft,initial="member.contribute",preset={},importRow,linkedId,done,locked=false}:{editDraft?:string;locked?:boolean;data:BookData,initial?:string,preset?:Record<string,string>,importRow?:string,linkedId?:string,done:()=>void}){
 const [replacing,replace]=useState(editDraft);
 const [type,setType]=useState(initial),[draft,setDraft]=useState<{id:string,preview:Preview,preview_hash:string}|null>(null),[msg,setMsg]=useState(""),[busy,setBusy]=useState(false);
 const [id,setId]=useState(()=>crypto.randomUUID());
 const [selected,select]=useState(preset),[saved,save]=useState(preset);
 const {round="",asset="",entry=""}=selected;
 const [amendment,setAmendment]=useState<{id:string,type:string,payload:Record<string,string>}|null>(null);
 const [amendError,setAmendError]=useState("");
 useEffect(()=>{
  let current=true;
  if(type==="entry.amend"&&/^[a-f0-9-]{36}$/i.test(entry)){
   api<{type:string,payload:Record<string,string>}>("books/"+data.book.id+"/entries/"+entry+"/amendment").then(r=>{if(current){setAmendment({...r,id:entry});setAmendError("");}}).catch(e=>{if(current)setAmendError(e.message);});
  }
  return ()=>{current=false;};
 },[data.book.id,type,entry]);
 const original=type==="entry.amend"&&amendment?.id===entry?amendment:null;
 const priorValue=data.valuations.find(v=>v.id===selected.valuation);
 const selectedSections=original?.payload??(type==="asset.correct_value"?{...selected,asset:priorValue?.section_id??""}:selected);
 const currencies=data.sections.map(s=>({id:s.id,currency:s.currency!,decimals:data.currencies.find(c=>c.code===s.currency)!.decimals}));
 const slots=fxSlots(original?.type??type,selectedSections,currencies,data.book.currency);
 const quotes=original?.payload.fx??preset.fx;
 const oldQuotes:FxInput=quotes?JSON.parse(quotes):{};
 const differenceAvailable=type==="money.transfer"&&slots.length===1&&!!selected.bank&&!!selected.otherBank;
 const physical=data.sections.find(s=>s.id===asset&&s.type==="physical");
 const def=commands[type];const names=[...new Set<Field>(["occurredOn",...def.required,...(def.optional??[]),"note"])].filter(f=>(f!=="units"||physical)&&!(f==="valueMinor"&&selected.valueAction==="void")&&!slots.some(s=>s.field===f));
 const path="books/"+data.book.id+"/commands";
 async function request(form:HTMLFormElement){
  const payload:Record<string,string>={};const raw=new FormData(form);
  for(const key of names){const value=String(raw.get(key)??"").trim();if(!value)continue;const kind=fields[key][1];payload[key]=["money","zeroMoney","percent"].includes(kind)?toMinor(value,kind==="percent"?4:data.book.decimals):kind==="weights"?value.split(",").map(v=>toMinor(v.trim(),4)).join(","):value;}
  if(slots.length){
   const quotes:FxInput={};
   for(const slot of slots)quotes[slot.key]={nativeMinor:toMinor(String(raw.get("native-"+slot.key)),slot.section.decimals),rate:String(raw.get("rate-"+slot.key)).trim()};
   const amounts=convertedFields(slots,quotes,data.book.decimals);
   if(original){if(amounts.amountMinor)payload.amountMinor=amounts.amountMinor;}
   else Object.assign(payload,amounts);
   payload.fx=JSON.stringify(quotes);
  }
  if(differenceAvailable&&raw.get("differenceKind")){
   payload.differenceKind=String(raw.get("differenceKind"));payload.differenceMinor=toMinor(String(raw.get("differenceMinor")),data.book.decimals);
  }
  save(Object.fromEntries(raw) as Record<string,string>);
  const result=await api<{id:string,preview:Preview,preview_hash:string}>(replacing?"books/"+data.book.id+"/my-drafts/"+replacing+"/edit":path,{id,type,version:1,payload,importRow,linkedId});
  if(editDraft)replace(result.id);
  setDraft(result);
 }
 async function run(fn:()=>Promise<void>){setBusy(true);setMsg("");try{await fn();}catch(e){setMsg((e as Error).message);}finally{setBusy(false);}}
 if(!data.book.writable)return <p className="alert">This book is read-only for your account.</p>;
 if(!data.book.start_date)return <p className="alert">Choose the book’s opening date under Setup before recording an entry.</p>;
 return <section className="panel"><h2>{draft?"Review entry":"Record an entry"}</h2>{draft?<><Review preview={draft.preview} data={data}/><div className="actions"><button disabled={busy} className="primary" onClick={()=>run(async()=>{const r=await api<{id:string,status:string,changed?:boolean,preview:Preview,preview_hash:string}>(path+"/"+draft.id+"/confirm",{previewHash:draft.preview_hash});if(r.changed){setDraft(r);setMsg("The ledger changed. Review the updated amounts and confirm again.");return;}setMsg(r.status==="posted"?"Entry posted.":"Sent for approval.");setDraft(null);setId(crypto.randomUUID());save(preset);select(preset);done();})}>Confirm entry</button><button disabled={busy} onClick={()=>{setDraft(null);setId(crypto.randomUUID());}}>Edit</button></div></>:<form onChange={()=>setId(crypto.randomUUID())} onSubmit={e=>{e.preventDefault();const form=e.currentTarget;void run(()=>request(form));}}>
 <label>Action<select aria-label="Action" value={type} disabled={locked||!!linkedId||!!preset.payoutSplit} onChange={e=>{setType(e.target.value);select({});save({});setAmendError("");}}>{Object.entries(commands).map(([key,s])=><option key={key} value={key}>{s.label}</option>)}</select></label><div className="formgrid" key={type}>{names.map(f=>{const [defaultLabel,kind]=fields[f],options=choices(f,data,type,round,selected.member);
 if(locked&&preset[f]&&(f==="entry"||f==="occurredOn"&&type.startsWith("entry.")||f==="valuation"||f==="valueAction"||f==="loan"&&(type==="loan.change_terms"||type==="loan.close")))
  return <input key={f} type="hidden" name={f} value={preset[f]}/>;
 const label=type==="deal.result"&&f==="costMinor"?"Total allotment cost":defaultLabel;
 const required=f==="occurredOn"||def.required.includes(f)||f==="units"&&!!physical?.quantity_unit&&type!=="asset.update_value";if(kind==="dealFunding")return <DealFunding key={f} data={data} initial={saved[f]}/>;if(kind==="funding")return <Funding key={f} data={data} initial={saved[f]}/>;return <label key={f}>{f==="units"&&physical?.quantity_unit?"Quantity ("+physical.quantity_unit+")":label}{!required&&<small>Optional</small>}{options?<select name={f} onChange={e=>select({...selected,[f]:e.target.value})} defaultValue={saved[f]??""} required={required}><option value="">Choose…</option>{options.filter(o=>!locked||editDraft||!preset[f]||preset[f]===o.id).map(o=><option key={o.id} value={o.id}>{o.name}{"currency" in o&&o.currency!==data.book.currency?" ("+o.currency+")":""}</option>)}</select>:kind==="money"||kind==="zeroMoney"?<EntryAmount name={f} label={label} initial={saved[f]??""} required={required} currency={data.book.currency}/>:kind==="date"?<DateInput name={f} required={required} defaultValue={saved[f]??(type.startsWith("setup.opening")&&f==="occurredOn"?data.book.start_date!:"")}/>:<input name={f} required={required} onChange={f==="entry"?e=>select({...selected,entry:e.target.value}):undefined} defaultValue={saved[f]??""} type={kind==="months"?"number":"text"} inputMode={["money","zeroMoney","percent"].includes(kind)?"decimal":undefined}/>}</label>;})}{slots.map(slot=><CurrencyAmount key={slot.key+slot.section.id+(original?.id??"")} slot={slot} data={data} initialAmount={saved["native-"+slot.key]??(oldQuotes[slot.key]?decimalAmount(oldQuotes[slot.key].nativeMinor,slot.section.decimals):"")} initialRate={saved["rate-"+slot.key]??oldQuotes[slot.key]?.rate}/>)}
 {type==="asset.correct_value"&&priorValue&&<p>Selected statement · {priorValue.value_minor===null?"Voided":displayMoney(priorValue.value_minor,data.book.currency,data.book.decimals)}{priorValue.fx_rate&&<NativeDetails data={data} line={priorValue}/>}</p>}
 {differenceAvailable&&<fieldset><legend>Conversion difference in {data.book.currency}</legend><label>Record as<select name="differenceKind" defaultValue={saved.differenceKind??""} onChange={e=>select({...selected,differenceKind:e.target.value})}><option value="">No difference</option><option value="gain">Income</option><option value="charge">Charge</option></select></label>{selected.differenceKind&&<label>Difference amount<input name="differenceMinor" required inputMode="decimal" defaultValue={saved.differenceMinor??""}/></label>}</fieldset>}
 </div>{type==="entry.amend"&&amendError&&<p role="alert">{amendError}</p>}{type==="profit.split"&&<small>Custom method uses percentages in this order: {data.members.filter(m=>m.role!=="viewer").map(m=>m.name).join(", ")}.</small>}<div><button className="primary" disabled={busy||type==="entry.amend"&&!original}>Preview entry</button></div></form>}<p className="alert" role="status">{msg}</p></section>;
}

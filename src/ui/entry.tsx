"use client";
import {Review} from "./review";
export {Review} from "./review";
import {day} from "./ledger-view";
import {DateInput} from "./date-input";
import {useState,useEffect} from "react";
import {commands,fields,type Field} from "@/contracts/commands";
import {EntryAmount} from "./entry-amount";
import {CurrencyAmount,NativeDetails} from "./native-currency";
import {fxSlots,convertedFields,type FxInput} from "@/domain/money/fx";
import {toMinor,displayMoney,decimalAmount} from "@/domain/money/format";
import type {BookData,Preview} from "./types";
import {useIpoBank} from "./ipo-bank";
import {api} from "./http";
import {availableCash,type IpoBank} from "@/domain/money/ipo-banks";

function TransferAccounts({data,selected,change}:{data:BookData;selected:Record<string,string>;change:(v:Record<string,string>)=>void}){
 const accounts=data.sections.filter(s=>s.type==="bank");
 const on=selected.occurredOn;
 const [balances,setBalances]=useState<IpoBank[]>([]);
 const [error,setError]=useState("");
 useEffect(()=>{
  let live=true;
  setBalances([]);setError("");
  if(on)api<IpoBank[]>("books/"+data.book.id+"/ipo-banks?on="+on)
   .then(rows=>{if(live)setBalances(rows);}).catch(e=>{if(live)setError(e.message);});
  return ()=>{live=false;};
 },[on,data.book.id]);
 const {bank="",otherBank=""}=selected;
 const source=balances.find(b=>b.id===bank);
 return <>
  <label>From account<select name="bank" value={bank} required onChange={e=>{
   const from=e.target.value;
   change({...selected,bank:from,otherBank:from===otherBank?"":otherBank});
  }}><option value="">Choose…</option>{accounts.map(a=>{
   const b=balances.find(b=>b.id===a.id);
   return <option key={a.id} value={a.id}>{a.name}{b&&a.id!==bank?" · "+displayMoney(String(availableCash(b)),data.book.currency,data.book.decimals)+" available":" · "+a.currency}</option>;
  })}</select>
   {source&&<small className="source-balance" aria-live="polite">Available · {displayMoney(String(availableCash(source)),data.book.currency,data.book.decimals)}</small>}
  </label>
  <label>To account<select name="otherBank" value={otherBank} required onChange={e=>change({...selected,otherBank:e.target.value})}>
   <option value="">Choose…</option>{accounts.filter(a=>a.id!==bank).map(a=><option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}
  </select></label>
  <div className="transfer-help">
   <button type="button" disabled={!bank||!otherBank} onClick={()=>change({...selected,bank:otherBank,otherBank:bank})}>Swap accounts</button>
   <small>{accounts.length<2?"Add a second account in Cash & Bank to transfer funds.":"Records a transfer in this book only. "+(on?"Balances allow for later entries.":"Enter the date to see available balances in "+data.book.currency+".")}</small>
   {error&&<p role="alert">{error}</p>}
  </div>
 </>;
}

function choices(field:Field,data:BookData,type:string,round:string,member:string){
 const kind=fields[field][1];
 if(kind==="payoutSplit")return data.splitChoices.filter(s=>s.member_id===member&&BigInt(s.available_minor)>0n).map(s=>({id:s.split_id,name:s.from_on+" – "+s.to_on+" · "+displayMoney(s.available_minor,data.book.currency,data.book.decimals)}));
 if(kind==="paymentMethod")return data.paymentMethods;
 if(kind==="member")return data.members.filter(m=>m.role!=="viewer");
 if(kind==="valuation")return data.valuations;
 if(kind==="round")return data.rounds.filter(r=>!r.mirror&&(type!=="deal.revise"||r.status==="finalised"||r.status==="settled"));
 if(kind==="proceeds")return data.proceeds.filter(p=>p.round_id===round).map(p=>({...p,name:p.name+" · "+displayMoney(p.kind==="sale"?p.proceeds_minor:p.charges_minor,data.book.currency,data.book.decimals)}));
 const deal=data.rounds.find(r=>r.id===round)?.deal_id;
 if(kind==="side")return data.sides.filter(s=>!deal||s.deal_id===deal);
 if(kind==="dealAccount")return data.accounts.filter(a=>a.deal_id===deal)
  .map(a=>({...a,name:a.name===a.holder_name?a.name:a.name+" · "+a.holder_name}));
 if(kind==="application")return data.applications;
 if(kind==="funder")return data.funders;
 if(kind==="report")return data.reports.map(r=>({...r,name:r.name+" · "+r.paid_on+" · "+displayMoney(r.amount_minor,data.book.currency,data.book.decimals)}));
 if(kind==="party")return data.parties;
 if(kind==="purpose")return data.purposes;
 if(kind==="loan")return data.loans;
 if(kind.includes("|"))return kind.split("|").map(id=>({id,name:id.replaceAll("_"," ")}));
 if(["debt","claim","ipo_carry"].includes(kind))return data.sections.filter(s=>s.type===kind);
 if(kind==="bank"&&["debt.draw","debt.repay","claim.collect","ipo.collect"].includes(type))return data.sections.filter(s=>s.type==="bank"&&s.currency===data.book.currency);
 if(["bank","asset","hold","loans"].includes(kind))return data.sections.filter(s=>kind==="asset"?["investment","physical","other"].includes(s.type??""):s.type===kind&&(!(type.startsWith("deal.")||type.startsWith("loan.")||type==="setup.opening_loan")||s.currency===data.book.currency));
}
function DealFunding({data,initial,onValue}:{data:BookData;initial?:string;onValue:(encoded:string)=>void}){
 const [amounts,setAmounts]=useState<Record<string,string>>(()=>initial&&initial!=="invalid"
  ?Object.fromEntries(Object.entries(JSON.parse(initial) as Record<string,string>).map(([id,v])=>[id,decimalAmount(v,data.book.decimals)])):{});
 function encode(amounts:Record<string,string>){
 const used=Object.entries(amounts).filter(([,v])=>v.trim());
 let encoded="";try{if(used.length)encoded=JSON.stringify(Object.fromEntries(used.map(([id,v])=>[id,toMinor(v,data.book.decimals)])));}catch{encoded="invalid";}
 return encoded;
 }
 const encoded=encode(amounts);
 return <details><summary>Split application funding across sides</summary><input type="hidden" name="fundedBy" value={encoded}/>{data.sides.map(o=><label key={o.id}>{o.name}<input inputMode="decimal" value={amounts[o.id]??""} onChange={e=>{const next={...amounts,[o.id]:e.target.value};setAmounts(next);onValue(encode(next));}}/></label>)}</details>;
}
function Funding({data,initial}:{data:BookData;initial?:string}){
 const [rows,setRows]=useState<{id:string,party:string,principal:string,share:string,route:string}[]>(()=>initial&&initial!=="invalid"
  ?JSON.parse(initial).map((r:{party:string;principal:string;share:number;route:string})=>({...r,id:crypto.randomUUID(),principal:decimalAmount(r.principal,data.book.decimals),share:decimalAmount(String(r.share),4)})):[]);
 const change=(id:string,key:string,value:string)=>setRows(rows.map(r=>r.id===id?{...r,[key]:value}:r));
 let encoded="";
 try{if(rows.length)encoded=JSON.stringify(rows.map(r=>({party:r.party,principal:toMinor(r.principal,data.book.decimals),share:Number(toMinor(r.share,4)),route:r.route})));}catch{encoded="invalid";}
 return <fieldset><legend>Other funders</legend><input type="hidden" name="funding" value={encoded}/>{rows.map(r=><div key={r.id} className="formgrid"><label>Co-funder<select required value={r.party} onChange={e=>change(r.id,"party",e.target.value)}><option value="">Choose…</option>{data.parties.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>Principal provided<input required inputMode="decimal" value={r.principal} onChange={e=>change(r.id,"principal",e.target.value)}/></label><label>Share of interest (%)<input required inputMode="decimal" value={r.share} onChange={e=>change(r.id,"share",e.target.value)}/></label><label>Collection route<select value={r.route} onChange={e=>change(r.id,"route",e.target.value)}><option value="through_lender">Through our book</option><option value="direct">Direct to borrower and co-funder</option></select></label><button type="button" onClick={()=>setRows(rows.filter(x=>x.id!==r.id))}>Remove co-funder</button></div>)}<button type="button" onClick={()=>setRows([...rows,{id:crypto.randomUUID(),party:"",principal:"",share:"",route:"through_lender"}])}>Add co-funder</button><small>Your book provides the remaining principal and keeps the remaining interest share.</small></fieldset>;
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
 const applying=type==="deal.apply";
 const update=(key:string,value:string)=>select(current=>({...current,[key]:value}));
 const bank=useIpoBank(data,applying&&!draft,selected,value=>update("bank",value));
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
 const movement=original?.type??type;
 const broker=["asset.deposit","asset.withdraw"].includes(movement)&&data.sections.find(s=>s.id===selectedSections.asset&&s.type==="investment");
 const tradeCurrency=broker?(selectedSections.tradeCurrency||broker.currency):undefined;
 const currencies=data.sections.map(s=>{
  const currency=broker&&broker.id===s.id?tradeCurrency!:s.currency!;
  return {id:s.id,currency,decimals:data.currencies.find(c=>c.code===currency)!.decimals};
 });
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
  if(tradeCurrency&&!original)payload.tradeCurrency=tradeCurrency;
  if(slots.length){
   const quotes:FxInput={};
   for(const slot of slots)quotes[slot.key]={nativeMinor:toMinor(String(raw.get("native-"+slot.key)),slot.section.decimals),rate:String(raw.get("rate-"+slot.key)).trim()};
   const amounts=convertedFields(slots,quotes,data.book.decimals,movement==="asset.deposit"?BigInt(original?.payload.feeMinor??payload.feeMinor??0):0n);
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
 const start=data.book.start_date;
 const today=data.performance?.through;
 const early=type==="loan.give"&&!!selected.occurredOn&&selected.occurredOn<start;
 const opening=type==="setup.opening_loan";
 function switchLoanMode(form:HTMLFormElement){
  const values:Record<string,string>=Object.fromEntries(new FormData(form)) as Record<string,string>;
  if(opening){
   values.occurredOn=values.originalOn||start;
   values.bank=saved.bank??"";
   setType("loan.give");
  }else{
   values.originalOn=values.occurredOn;
   values.occurredOn=start;
   setType("setup.opening_loan");
  }
  save(values);select(values);setMsg("");setId(crypto.randomUUID());
 }
 return <section className="panel"><h2>{draft?"Review entry":"Record an entry"}</h2>{draft?<><Review preview={draft.preview} data={data}/><div className="actions"><button disabled={busy} className="primary" onClick={()=>run(async()=>{const r=await api<{id:string,status:string,changed?:boolean,preview:Preview,preview_hash:string}>(path+"/"+draft.id+"/confirm",{previewHash:draft.preview_hash});if(r.changed){setDraft(r);setMsg("The ledger changed. Review the updated amounts and confirm again.");return;}setMsg(r.status==="posted"?"Entry posted.":"Sent for approval.");setDraft(null);if(opening&&initial==="loan.give")setType(initial);setId(crypto.randomUUID());save(preset);select(preset);done();})}>Confirm entry</button><button disabled={busy} onClick={()=>{setDraft(null);setId(crypto.randomUUID());}}>Edit</button></div></>:<form onChange={()=>setId(crypto.randomUUID())} onSubmit={e=>{e.preventDefault();const form=e.currentTarget;void run(()=>request(form));}}>
 <label>Action<select aria-label="Action" value={type} disabled={locked||!!linkedId||!!preset.payoutSplit} onChange={e=>{setType(e.target.value);const defaults:Record<string,string>=initial==="member.contribute"&&preset.bank&&!editDraft&&e.target.value!=="deal.apply"?{bank:preset.bank}:{};select(defaults);save(defaults);setAmendError("");}}>{Object.entries(commands).filter(([key])=>(key!=="money.change_purpose"&&key!=="profit.split")||type===key).map(([key,s])=><option key={key} value={key}>{s.label}</option>)}</select></label><div className="formgrid" key={type}>{names.map(f=>{const [standardLabel,kind]=fields[f],defaultLabel=f==="amountMinor"&&type==="debt.repay"?"Principal repaid":f==="amountMinor"&&type==="ipo.collect"?"Opening amount released":standardLabel,options=choices(f,data,type,round,selected.member);
 if(f==="occurredOn"&&type==="loan.give")return <div key={f}>
  <label>Lending date<DateInput name={f} required defaultValue={saved[f]} max={today} onValue={v=>update(f,v)}/></label>
  {early?<div className="alert" role="alert">This loan predates the book, which opened on {day(start)}. If the loan was still outstanding, record its opening balance instead.
   {!editDraft&&!linkedId&&!importRow&&<div><button type="button" onClick={e=>switchLoanMode(e.currentTarget.form!)}>Record as opening loan</button></div>}
  </div>:<small>Enter the date you lent the money, from {day(start)} through {today?day(today):"today"}.</small>}
 </div>;
 if(opening&&f==="occurredOn")return <div key={f}>
  <input type="hidden" name={f} value={start}/>
  <strong>Opening balance · {day(start)}</strong>
  <small>Enter the principal still owed on this date. No bank debit will be recorded. Reconcile the opening balance in Setup.</small>
  {initial==="loan.give"&&!editDraft&&<button type="button" onClick={e=>switchLoanMode(e.currentTarget.form!)}>Back to new loan</button>}
 </div>;
 if(opening&&f==="originalOn")return <label key={f}>Original lending date
  <DateInput name={f} max={start} defaultValue={saved[f]}/>
  <small>Optional. Use the original schedule only if no instalments were paid before opening. Otherwise enter the remaining terms from opening day.</small>
 </label>;
 if(f==="dueOn"&&(type==="loan.give"||opening||type==="loan.change_terms"))return <label key={f}>Due date
  <DateInput name={f} defaultValue={saved[f]} min={opening?start:selected.occurredOn}/>
  <small>Optional. Future dates are allowed.</small>
 </label>;
 if(f==="loansSection"&&(type==="loan.give"||opening)&&options&&options.length<=1)
  return <label key={f}>Loan section<select name={f} defaultValue={options[0]?.id??"auto"}>
   <option value={options[0]?.id??"auto"}>{options[0]?.name??"Loans · create automatically"}</option>
  </select>{!options.length&&<small>Your first loan section will be created when you preview.</small>}</label>;
 if(["loan.give","loan.change_terms","setup.opening_loan"].includes(type)){
  if(f==="fixedMinor"&&!selected.basis?.startsWith("fixed")||f==="ratePpm"&&!selected.basis?.startsWith("percent")||f==="method"&&selected.style!=="emi")return null;
 }
 if(type==="asset.deposit"&&(f==="feeMinor"||f==="amountMinor"))return null;
 if(type==="money.transfer"&&f==="bank")return <TransferAccounts key={f} data={data} selected={selected} change={select}/>;
 if(type==="money.transfer"&&f==="otherBank")return null;
 if(f==="purpose"||f==="otherPurpose")
  return selected[f]?<small key={f}>Existing allocation · {data.cashPurposes.find(p=>p.id===selected[f])?.name??"Previous reserve"}<input type="hidden" name={f} value={selected[f]}/></small>:null;
 if(locked&&preset[f]&&(f==="entry"||f==="occurredOn"&&type.startsWith("entry.")||f==="valuation"||f==="valueAction"||f==="loan"&&(type==="loan.change_terms"||type==="loan.close")))
  return <input key={f} type="hidden" name={f} value={preset[f]}/>;
 if(applying&&f==="bank")return <div key={f}>{bank.field}</div>;
 const label=opening&&f==="amountMinor"?"Outstanding principal":type==="deal.result"&&f==="costMinor"?"Total allotment cost":defaultLabel;
 const required=(["loan.give","loan.change_terms","setup.opening_loan"].includes(type)&&(f==="fixedMinor"||f==="ratePpm"||selected.style==="emi"&&(f==="months"||f==="method")))||f==="occurredOn"||def.required.includes(f)||f==="units"&&!!physical?.quantity_unit&&type!=="asset.update_value";if(kind==="dealFunding")return <DealFunding key={f} data={data} initial={saved[f]} onValue={v=>update(f,v)}/>;if(kind==="funding")return <Funding key={f} data={data} initial={saved[f]}/>;return <label key={f}>{f==="units"&&physical?.quantity_unit?"Quantity ("+physical.quantity_unit+")":label}{!required&&!(type.startsWith("deal.")&&f==="bank")&&<small>Optional</small>}{options?<select name={f} onChange={e=>select({...selected,[f]:e.target.value,...(f==="asset"?{tradeCurrency:""}:{})})} defaultValue={saved[f]??""} required={required}><option value="">Choose…</option>{options.filter(o=>!locked||editDraft||!preset[f]||preset[f]===o.id).map(o=><option key={o.id} value={o.id}>{o.name}{"currency" in o&&o.currency!==data.book.currency&&!(f==="asset"&&"type" in o&&o.type==="investment"&&["asset.deposit","asset.withdraw"].includes(type))?" ("+o.currency+")":""}</option>)}</select>:kind==="money"||kind==="zeroMoney"?<EntryAmount name={f} label={label} initial={saved[f]??""} required={required} currency={data.book.currency} onValue={applying?v=>update(f,v):undefined}/>:kind==="date"?<DateInput onValue={applying||type==="money.transfer"||type==="loan.change_terms"?v=>update(f,v):undefined} name={f} required={required} defaultValue={saved[f]??(type.startsWith("setup.opening")&&f==="occurredOn"?data.book.start_date!:"")}/>:<input name={f} placeholder={f==="note"?"Reason for this entry, e.g. for IPO":undefined} required={required} onChange={f==="entry"?e=>select({...selected,entry:e.target.value}):undefined} defaultValue={saved[f]??""} type={kind==="months"?"number":"text"} inputMode={["money","zeroMoney","percent"].includes(kind)?"decimal":undefined}/>}</label>;})}
 {broker&&!original&&<label className="trade-currency">Transaction currency<select name="tradeCurrency" value={tradeCurrency} onChange={e=>update("tradeCurrency",e.target.value)}>
  {data.currencies.map(c=><option key={c.code}>{c.code}</option>)}
 </select><small>Choose the currency for this movement.</small></label>}
 {type==="asset.deposit"&&names.includes("amountMinor")&&<fieldset className="deposit-amount"><legend>Deposit</legend>
  <label>Amount in {data.book.currency}<EntryAmount name="amountMinor" label="Amount" initial={saved.amountMinor??""} required currency={data.book.currency}/></label>
 </fieldset>}
 {slots.map(slot=><CurrencyAmount key={slot.key+slot.section.id+slot.section.currency+(original?.id??"")} slot={slot} data={data} initialAmount={["asset","proceeds"].includes(slot.key)&&saved.tradeCurrency&&saved.tradeCurrency!==tradeCurrency?"":saved["native-"+slot.key]??(oldQuotes[slot.key]?decimalAmount(oldQuotes[slot.key].nativeMinor,slot.section.decimals):"")} initialRate={["asset","proceeds"].includes(slot.key)&&saved.tradeCurrency&&saved.tradeCurrency!==tradeCurrency?"":saved["rate-"+slot.key]??oldQuotes[slot.key]?.rate}/>)}
 {type==="asset.deposit"&&<fieldset className="deposit-fee"><legend>Charges · optional</legend>
  <label>Conversion or broker fees ({data.book.currency})<EntryAmount label="Charges" initial={saved.feeMinor??""} name="feeMinor" required={false} currency={data.book.currency}/></label>
  <small>Paid from the same bank in addition to the deposit. {slots.some(s=>s.key==="bank")&&"Include this fee in the bank debit above."}</small>
 </fieldset>}
 {type==="asset.correct_value"&&priorValue&&<p>Selected statement · {priorValue.value_minor===null?"Voided":displayMoney(priorValue.value_minor,data.book.currency,data.book.decimals)}{priorValue.fx_rate&&<NativeDetails data={data} line={priorValue}/>}</p>}
 {differenceAvailable&&<fieldset><legend>Conversion difference in {data.book.currency}</legend><label>Record as<select name="differenceKind" defaultValue={saved.differenceKind??""} onChange={e=>select({...selected,differenceKind:e.target.value})}><option value="">No difference</option><option value="gain">Income</option><option value="charge">Charge</option></select></label>{selected.differenceKind&&<label>Difference amount<input name="differenceMinor" required inputMode="decimal" defaultValue={saved.differenceMinor??""}/></label>}</fieldset>}
 </div>{type==="entry.amend"&&amendError&&<p role="alert">{amendError}</p>}{type==="profit.split"&&<small>Custom method uses percentages in this order: {data.members.filter(m=>m.role!=="viewer").map(m=>m.name).join(", ")}.</small>}<div><button className="primary" disabled={busy||early||bank.blocked||type==="entry.amend"&&!original}>Preview entry</button></div></form>}<p className="alert" role="status">{msg}</p></section>;
}

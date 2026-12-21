"use client";
import {useState} from "react";
import {CalendarDays,ChartPie} from "lucide-react";
import {api} from "./http";
import {Review} from "./review";
import {DateInput} from "./date-input";
import {ProfitChoices} from "./profit-choices";
import {day} from "./ledger-view";
import {toMinor} from "@/domain/money/format";
import type {BookData,Preview} from "./types";

const methods=[
 ["equal","Equal shares","Divide the result evenly among the partners."],
 ["contribution","By contribution","Use each partner’s cash contributions less withdrawals at the end of the period."],
 ["time_amount","By time and amount","Give more weight to money invested for longer."],
 ["units","By units","Use the value of each partner’s units, accounting for when money entered the partnership."],
 ["custom","Custom percentages","Enter each partner’s agreed share. The total must be 100%."]
];
type Draft={id:string;preview:Preview;preview_hash:string};
type Props={data:BookData;done:()=>void};

export function ProfitSplitting({data,done}:Props){
 const {book,performance:p}=data;
 if(book.kind!=="partnership")return <p className="panel">Open a partnership to split profit.</p>;
 const root="/workspace?book="+book.id+"&tab=";
 return <div className="split-page">
  <section className="panel">
   <div className="section-bar"><h2>{book.name}</h2><a className="button" href={root+"approvals"}>Approvals</a></div>
   <p>Once approved and recorded, each share is added to the partner’s capital. Cash stays in the partnership until a payout is recorded.</p>
   {p?.split_pending?<p className="alert">A split is awaiting approval or posting. Open Approvals to finish it.</p>:
    !book.writable?<p>Only members with write access can propose a split.</p>:
    !p?.start?<a href={root+"setup"}>Set an opening date in Setup</a>:
    p.start>p.through?<p>All periods through {day(p.through)} are locked. The next period begins {day(p.start)}.</p>:
    BigInt(data.totals.opening_difference)!==0n?<a href={root+"setup"}>Resolve the opening balance difference before splitting profit.</a>:
    <SplitForm key={p.start} data={data} done={done} start={p.start} today={p.through}/>}
  </section>
  <ProfitChoices data={data} done={done}/>
 </div>;
}

function SplitForm({data,done,start,today}:Props&{start:string;today:string}){
 const [period,setPeriod]=useState("fy"),[method,setMethod]=useState("equal");
 const [basis,setBasis]=useState("realised"),[customEnd,setEnd]=useState(today);
 const [shares,setShares]=useState<Record<string,string>>({});
 const [submitted,setSubmitted]=useState(false);
 const [draft,setDraft]=useState<Draft>(),[editing,setEditing]=useState<string>();
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const year=Number(start.slice(0,4)),fy=year+(start.slice(5)>"03-31"?1:0);
 const boundary=period==="fy"?fy+"-03-31":year+"-12-31";
 const end=period==="custom"?customEnd:boundary>today?today:boundary;
 const participants=data.members.filter(m=>m.role!=="viewer"&&m.joined_on<=end);
 const root="books/"+data.book.id;
 async function run(confirm:boolean){
  if(busy)return;
  setBusy(true);setMessage("");
  try{
   if(confirm&&draft){
    const result=await api<Draft&{changed?:boolean}>(root+"/commands/"+draft.id+"/confirm",{previewHash:draft.preview_hash});
    if(result.changed){setDraft(result);setMessage("Balances changed. Review the updated split before confirming.");return;}
    setSubmitted(true);setDraft(undefined);setMessage("Split submitted. Check Approvals for the next step.");done();return;
   }
   const payload:Record<string,string>={fromOn:start,occurredOn:end,planBasis:basis,splitMethod:method};
   if(method==="custom"){
    const values=participants.map(m=>BigInt(toMinor(shares[m.id]??"",4)));
    if(values.some(n=>n<0n)||values.reduce((a,b)=>a+b,0n)!==1000000n)throw new Error("Shares must total 100%.");
    payload.percentages=values.join(",");
   }
   const path=editing?"/my-drafts/"+editing+"/edit":"/commands";
   setDraft(await api<Draft>(root+path,{id:crypto.randomUUID(),version:1,type:"profit.split",payload}));
  }catch(e){setMessage((e as Error).message);}finally{setBusy(false);}
 }
 return <>
  {submitted?null:draft?<div className="split-preview">
   <Review data={data} preview={draft.preview}/>
   <p>Recording this split locks the period through {day(end)}. Later corrections require approval.</p>
   <div className="actions">
    <button className="primary" disabled={busy||draft.preview.split?.amount==="0"} onClick={()=>run(true)}>Submit for approval</button>
    <button disabled={busy} onClick={()=>{setEditing(draft.id);setDraft(undefined);setMessage("");}}>Edit split</button>
   </div>
   {draft.preview.split?.amount==="0"&&<p>No profit or loss to allocate for this period.</p>}
  </div>:<form onSubmit={e=>{e.preventDefault();void run(false);}}>
   <fieldset disabled={busy}><legend><CalendarDays/> Period</legend>
    <div className="formgrid">
     <label>Split period<select value={period} onChange={e=>setPeriod(e.target.value)}>
      <option value="fy">Financial year · Apr – Mar</option>
      <option value="calendar">Calendar year · Jan – Dec</option>
      <option value="custom">Custom closing date</option>
     </select></label>
     {period==="custom"?<label>Closing date<DateInput name="end" required defaultValue={customEnd} min={start} max={today} onValue={setEnd}/></label>:
      <div className="split-period"><strong>{day(start)} – {day(end)}</strong>
       <small>{boundary>today?"Year to date · full year closes "+day(boundary):"Through year end"}</small></div>}
    </div>
    <small>Starts {day(start)}, the first unallocated day. Earlier corrections are included automatically.</small>
   </fieldset>
   <fieldset disabled={busy}><legend><ChartPie/> Allocation</legend>
    <div className="formgrid">
     <label>Profit to share<select value={basis} onChange={e=>setBasis(e.target.value)}>
      <option value="realised">Realised only</option><option value="realised_unrealised">Realised + unrealised</option>
     </select></label>
     <label>Split method<select value={method} onChange={e=>setMethod(e.target.value)}>
      {methods.map(([id,name])=><option key={id} value={id}>{name}</option>)}
     </select></label>
    </div>
    <p>{methods.find(m=>m[0]===method)?.[2]}</p>
    {basis==="realised_unrealised"&&<p className="alert">This includes changes in the recorded value of unsold investments.</p>}
    <div className="split-people">{participants.map(m=>method==="custom"?
     <label key={m.id}>{m.name} (%)<input required inputMode="decimal" value={shares[m.id]??""} onChange={e=>setShares({...shares,[m.id]:e.target.value})}/></label>:
     <span key={m.id}>{m.name}</span>)}</div>
    {end&&participants.length<data.members.filter(m=>m.role!=="viewer").length&&<small>Only partners who joined by {day(end)} can receive a share.</small>}
   </fieldset>
   <div><button className="primary" disabled={busy||!participants.length}>Preview split</button></div>
  </form>}
  {message&&<p className="alert" role="status">{message}</p>}
 </>;
}

"use client";
import {Rearrange,useOrder} from "./list-order";
import {RecordActions} from "./record-actions";
import {TimelineLink} from "./timeline-link";
import {api} from "./http";
import {SectionForm,useRows} from "./book-panels";
import {SubmitForm} from "./forms";
import {displayMoney} from "@/domain/money/format";
import type {BookData} from "./types";

export interface Holding {
 id:string;name:string;type:string;heading_id:string|null;currency:string;amount_minor:string;cost:string|null;
 deposited:string;withdrawn:string;profit:string|null;quantity:string|null;quantity_unit:string|null;holder_name:string|null;
 institution:string|null;operator_name:string|null;valued:string|null;estimated:boolean;checked_on:string|null;check_result:string|null;
 statement_native:string|null;statement_rate:string|null;native_balance:string|null;
}

function HoldingRow({row:r,data,done}:{row:Holding;data:BookData;done:()=>void}){
 const money=(n:string)=>displayMoney(n,data.book.currency,data.book.decimals);
 const native=(n:string)=>displayMoney(n,r.currency,data.currencies.find(c=>c.code===r.currency)!.decimals);
 const asset=r.cost!==null,loan=r.type==="loans",deal=r.type==="deal";
 const valueLabel=asset?"Current value":loan?"Outstanding principal, our share":deal?"Blocked and allotted at cost":"Balance";
 return <article className="holding"><h4>{r.name}</h4><small>{[r.type==="physical"?data.categoryNames.commodities:r.type,r.institution,r.holder_name&&"Held by "+r.holder_name,r.operator_name&&"Operated by "+r.operator_name].filter(Boolean).join(" · ")}</small>
  <dl className="holding-figures">
   <div><dt>{asset?"Deposited":loan?"Principal funded":deal?"Cash sent":"Money in"}</dt><dd>{money(r.deposited)}</dd></div>
   <div><dt>{asset?"Withdrawn":loan?"Principal repaid":deal?"Cash received":"Money out"}</dt><dd>{money(r.withdrawn)}</dd></div>
   <div><dt>{valueLabel}{r.estimated?" (estimated)":""}</dt><dd>{money(r.amount_minor)}</dd></div>
   {r.profit!==null&&<div><dt>{r.type==="hold"?"Forfeiture result":loan?"Net loan income":deal?"Allocated deal profit":"Profit"}</dt><dd>{money(r.profit)}</dd></div>}
  </dl>
  <RecordActions data={data} done={done} kind="sections" item={data.sections.find(s=>s.id===r.id)??{id:r.id,name:r.name,type:r.type}} balance={r.amount_minor}/>
  <TimelineLink book={data.book.id} filters={{section:r.id}}>View section postings</TimelineLink>
  {asset&&<p>Remaining cost {money(r.cost!)} · {r.valued?"Last valuation "+r.valued:"No valuation recorded"}</p>}
  {r.quantity!==null&&<p>{r.quantity} {r.quantity_unit??"units"}</p>}
  {r.statement_native!==null&&<p>Statement {native(r.statement_native)} at {r.statement_rate} {data.book.currency} per {r.currency}</p>}
  {r.native_balance!==null&&<p>Recorded balance {native(r.native_balance)}</p>}
  {r.checked_on&&<small>Last check {r.checked_on} · {r.check_result}</small>}
  {data.book.writable&&<details><summary>Change heading</summary><SubmitForm button="Save heading" after={done} submit={d=>api("books/"+data.book.id+"/sections/"+r.id+"/heading",{heading:d.heading||null})}>
   <label>Heading for {r.name}<select name="heading" defaultValue={r.heading_id??""}><option value="">Ungrouped</option>{data.headings.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}</select></label>
  </SubmitForm></details>}
 </article>;
}

export function Holdings({data,revision,done}:{data:BookData;revision:number;done:()=>void}){
 const path="books/"+data.book.id;
 const {rows:source,error}=useRows<Holding>(path+"/holdings",revision);
 const rows=useOrder(data.book.id+":sections",source);
 const groups=[...data.headings,{id:"",name:"Ungrouped"}];
 return <>
  {data.book.writable&&<section className="panel"><details><summary>Add heading</summary><SubmitForm button="Create heading" after={done} submit={d=>api(path+"/headings",d)}><label>Heading name<input name="name" maxLength={60} required/></label></SubmitForm></details>
   <details><summary>Add section</summary><SectionForm data={data} done={done}/></details></section>}
  <div className="actions"><Rearrange title="headings" list={data.book.id+":headings"} items={data.headings}/>
   <Rearrange title="accounts" list={data.book.id+":sections"} items={rows}/></div>
  {error&&<p role="alert">{error}</p>}
  {groups.map(h=>{
   const members=rows.filter(r=>(r.heading_id??"")===h.id);
   if(!h.id&&!members.length&&data.headings.length)return null;
   return <section className="panel" key={h.id}><h3>{h.name}</h3>
    {h.id&&<RecordActions data={data} done={done} kind="headings" item={h}/>}
    {members.map(r=><HoldingRow key={r.id} row={r} data={data} done={done}/>)}
    {!members.length&&!error&&<p>No sections in this group.</p>}
   </section>;
  })}
 </>;
}

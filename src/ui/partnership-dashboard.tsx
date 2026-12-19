"use client";
import {RecordActions} from "./record-actions";
import {decimalAmount,displayMoney,toMinor} from "@/domain/money/format";
import type {BookData} from "./types";
import {TimelineLink} from "./timeline-link";
import {SubmitForm} from "./forms";
import {api} from "./http";

export function PartnershipDashboard({data,done}:{data:BookData;done:()=>void}){
 const {book,performance,totals}=data;
 if(!performance)return null;
 const money=(n:string|bigint)=>displayMoney(String(n),book.currency,book.decimals);
 const metrics=[
  ["Realised profit","realised"],["Unrealised gain or loss","unrealised"],
  ["Interest received","interest"],["Spending","spent"]
 ] as const;
 const figures:{label:string;key:string;current:bigint;all:bigint}[]=metrics.map(([label,key])=>{
  const all=BigInt(totals[key]);
  return {label,key,all,current:all-BigInt(performance[key])};
 });
 const [realised,unrealised]=figures;
 figures.push({label:"Net profit including unrealised gains",key:"net",current:realised.current+unrealised.current,all:realised.all+unrealised.all});
 const retained=data.splitChoices.reduce((sum,s)=>s.choice&&BigInt(s.amount_minor)>0n?sum+BigInt(s.amount_minor)-BigInt(s.requested_minor):sum,0n);
 return <>
  <section className="panel"><h2>Purpose targets</h2>
   <p>Free cash {money(totals.free_cash)} · Money on hold {money(totals.on_hold)}</p>
   {!data.purposes.length&&<p>No reserve purposes have been set up.</p>}
   {data.purposes.map(p=>{
    const gap=p.target_minor===null?null:BigInt(p.target_minor)-BigInt(p.reserved);
    return <article key={p.id}><h3>{p.name}</h3><RecordActions data={data} done={done} kind="purposes" item={p}/><p>Reserved <TimelineLink book={book.id} filters={{purpose:p.id}}>{money(p.reserved)}</TimelineLink> · {p.target_minor===null?"No target set":"Target "+money(p.target_minor)}</p>
     {gap!==null&&<p>{gap>0n?money(gap)+" still needed":gap===0n?"Target reached":money(-gap)+" above target"}</p>}
     {book.writable&&<details><summary>Edit target for {p.name}</summary>
      <SubmitForm key={p.target_minor} button="Save target" after={done} submit={d=>api("books/"+book.id+"/purposes/"+p.id,{targetMinor:d.target?toMinor(d.target,book.decimals):null},"PATCH")}>
       <label>Target in {book.currency} (leave blank to clear)<input name="target" inputMode="decimal" defaultValue={p.target_minor===null?"":decimalAmount(p.target_minor,book.decimals)}/></label>
      </SubmitForm></details>}
    </article>;
   })}
  </section>
  <section className="panel"><h2>Partnership performance</h2>
   <p>{!performance.start?"Set an opening date in Setup.":performance.start>performance.through?"Next period starts "+performance.start:"Current period "+performance.start+" through "+performance.through}</p>
   <div className="performance-table"><table><thead><tr><th scope="col">Measure</th><th scope="col">Current period</th><th scope="col">All time</th></tr></thead>
   <tbody>{figures.map(f=><tr key={f.label}><th scope="row">{f.label}</th><td>{performance.start&&performance.start<=performance.through?<TimelineLink book={book.id} filters={{metric:f.key,from:performance.start,to:performance.through}}>{money(f.current)}</TimelineLink>:money(f.current)}</td><td><TimelineLink book={book.id} filters={{metric:f.key}}>{money(f.all)}</TimelineLink></td></tr>)}</tbody></table></div>
   <h3>Profit allocations to date</h3><p>Chosen for reinvestment {money(retained)} · Paid out {money(performance.paid_out)}</p>
  </section>
 </>;
}

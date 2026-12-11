"use client";
import {useState} from "react";
import type {BookData} from "./types";
import {SubmitForm} from "./forms";
import {Entry} from "./entry";
import {api} from "./http";
import {displayMoney,toMinor,decimalAmount} from "@/domain/money/format";

export function Deals({data,done}:{data:BookData,done:()=>void}){
 const [selected,setSelected]=useState<string[]>([]);
 const hostDeals=data.deals.filter(d=>!d.mirror);
 const root="books/"+data.book.id+"/";
 return <section className="panel"><h2>Joint IPO deals</h2>
 {data.rounds.map(r=><div key={r.id} className="row"><span>{r.name}{r.mirror&&<small>Matching deal · review events in Copies for my books</small>}</span><b>{r.status}</b></div>)}
 {data.rounds.filter(r=>r.status==="finalised"||r.status==="settled").map(r=><details key={r.id}><summary>{r.name} · corrections</summary>
 {data.revisions.filter(v=>v.round_id===r.id).map(v=><p key={v.id}>Revision {v.revision} · {v.day} · {v.reason}<br/>Gross {displayMoney(v.old_gross,data.book.currency,data.book.decimals)} → {displayMoney(v.gross,data.book.currency,data.book.decimals)} · charges {displayMoney(v.old_fee,data.book.currency,data.book.decimals)} → {displayMoney(v.fee,data.book.currency,data.book.decimals)}</p>)}
 {data.book.writable&&!r.mirror&&data.proceeds.filter(v=>v.round_id===r.id).map(v=><details key={v.id}><summary>Correct {v.name} · {displayMoney(v.kind==="sale"?v.proceeds_minor:v.charges_minor,data.book.currency,data.book.decimals)}</summary><Entry data={data} initial="deal.revise" preset={{round:r.id,proceeds:v.id,grossMinor:decimalAmount(v.proceeds_minor,data.book.decimals),feeMinor:decimalAmount(v.charges_minor,data.book.decimals)}} done={done}/></details>)}</details>)}
 {data.outcomes.map(o=><div className="row" key={o.round_id+o.name}><span>{o.round} · {o.name} · revision {o.revision}</span><b>Share {displayMoney(o.share_minor,data.book.currency,data.book.decimals)} · profit settlement {displayMoney(o.remaining_minor,data.book.currency,data.book.decimals)}</b></div>)}
 {data.book.writable&&<><details><summary>Create deal</summary><SubmitForm after={done} button="Create deal" submit={d=>api(root+"deals",{name:d.name,section:d.section,parties:selected,...(d.ratios?{shares:d.ratios.split(",").map(v=>Number(toMinor(v.trim(),4)))}:{})})}><label>Deal name<input name="name" required/></label><label>Deal section<select name="section" required>{data.sections.filter(s=>s.type==="deal").map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select></label><fieldset><legend>Other sides</legend>{data.parties.map(p=><label className="check" key={p.id}><input type="checkbox" checked={selected.includes(p.id)} onChange={e=>setSelected(e.target.checked?[...selected,p.id]:selected.filter(id=>id!==p.id))}/>{p.name}</label>)}</fieldset><label>Share percentages, or leave empty for equal shares<input name="ratios" placeholder="50, 50"/><small>Order: this book, then {selected.map(id=>data.parties.find(x=>x.id===id)?.name).join(", ")}.</small></label></SubmitForm></details>
 {hostDeals.length>0&&<><details><summary>Open an IPO round</summary><SubmitForm button="Open round" after={done} submit={d=>api(root+"deal-rounds",d)}><label>Deal<select name="deal">{hostDeals.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label><label>IPO name<input name="name" required/></label><label>Opening date<input name="on" type="date" required/></label></SubmitForm></details>
 <details><summary>Add application account</summary><SubmitForm button="Add account" after={done} submit={d=>api(root+"deal-accounts",{label:d.label,holder:d.holder,side:d.side,deal:data.sides.find(s=>s.id===d.side)?.deal_id})}><label>Account label<input name="label" required/></label><label>Holder name<input name="holder" required/></label><label>Responsible side<select name="side">{data.sides.filter(s=>hostDeals.some(d=>d.id===s.deal_id)).map(s=><option key={s.id} value={s.id}>{data.deals.find(d=>d.id===s.deal_id)?.name} · {s.name}</option>)}</select></label></SubmitForm></details></>}
 {data.rounds.some(r=>!r.mirror)&&<details><summary>Record a round event</summary><Entry data={data} initial="deal.apply" done={done}/></details>}</>}</section>;
}

export interface SharedDeal {id:string;name:string;currency:string;sides:{id:string,name:string,mine:boolean,sharePpm:number}[];rounds:{id:string,name:string,status:string,applications:{id:string,account:string,amount:string}[],proceeds:{id:string,kind:string,amount:string,charges:string}[],outcome:{sideId:string,share:string,balance:string}[]}[];transfers:{id:string,kind:string,amount:string,on:string}[]}
export function SharedDeals({deals}:{deals:SharedDeal[]}){
 return <>{deals.map(d=>{
  const money=(n:string)=>displayMoney(n,d.currency,d.currency==="JPY"?0:2);
  const respond=(subject:string)=><SubmitForm button="Send response" submit={p=>api("shared-deals/"+d.id+"/respond",{subject,...p})}><label>Response<select name="decision"><option value="acknowledged">Acknowledge</option><option value="disputed">Dispute</option></select></label><label>Note<input name="note" maxLength={500}/></label></SubmitForm>;
  return <section className="panel" key={d.id}><h2>{d.name}</h2>{d.sides.map(s=><div key={s.id}>{s.name} · {s.sharePpm/10000}%</div>)}{d.rounds.map(r=><details key={r.id}><summary>{r.name} · {r.status}</summary>{r.applications.map(a=><div key={a.id}>{a.account} · {money(a.amount)}</div>)}{r.proceeds.map(p=><details key={p.id}><summary>{p.kind} · {money(p.kind==="sale"?p.amount:p.charges)}</summary>{respond(p.id)}</details>)}{r.outcome.map(o=><p key={o.sideId}>{d.sides.find(s=>s.id===o.sideId)?.name} · share {money(o.share)} · balance {money(o.balance)}</p>)}{r.outcome.length>0&&respond(r.id)}</details>)}{d.transfers.map(t=><details key={t.id}><summary>{t.on} · {t.kind} · {money(t.amount)}</summary>{respond(t.id)}</details>)}</section>;
 })}</>;
}

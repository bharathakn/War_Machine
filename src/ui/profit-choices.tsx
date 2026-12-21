"use client";
import {useState} from "react";
import type {BookData,SplitChoice} from "./types";
import {day} from "./ledger-view";
import {Entry} from "./entry";
import {SubmitForm} from "./forms";
import {api} from "./http";
import {decimalAmount,displayMoney,toMinor} from "@/domain/money/format";

function Share({data,share,done}:{data:BookData;share:SplitChoice;done:()=>void}){
 const mine=share.member_id===data.book.member_id;
 const money=(n:string)=>displayMoney(n,data.book.currency,data.book.decimals);
 const decimal=(n:string)=>decimalAmount(n,data.book.decimals);
 const [mode,setMode]=useState(share.choice==="withdraw"?"withdraw":"reinvest");
 return <article><h4>{share.name}{mine?" (you)":""}</h4>
  <p>Allocated {money(share.amount_minor)}</p>
  {BigInt(share.amount_minor)>0n&&<>
   {share.choice?<p>Retain {money(String(BigInt(share.amount_minor)-BigInt(share.requested_minor)))} · Withdraw {money(share.requested_minor)}</p>:<p>Retained in capital. You can request a withdrawal below.</p>}
   <p>Paid from this allocation {money(share.paid_minor)} · Available to pay {money(share.available_minor)}</p>
   {mine&&data.book.writable&&<SubmitForm button="Save my choice" after={done} submit={d=>api("books/"+data.book.id+"/splits/"+share.split_id+"/choice",{
    withdrawMinor:mode==="reinvest"?"0":toMinor(d.withdraw,data.book.decimals)
   })}><label>My choice<select value={mode} onChange={e=>setMode(e.target.value)}>
    <option value="reinvest" disabled={BigInt(share.paid_minor)>0n}>Retain all profit</option><option value="withdraw">Withdraw some or all</option>
   </select></label>{mode==="withdraw"&&<label>Total to withdraw ({data.book.currency})<input required name="withdraw" inputMode="decimal" defaultValue={decimal(share.choice==="withdraw"?share.requested_minor:share.amount_minor)}/></label>}</SubmitForm>}
   {data.book.writable&&BigInt(share.available_minor)>0n&&<details><summary>Record payout for {share.name}</summary>
    <Entry data={data} initial="member.payout" preset={{member:share.member_id,payoutSplit:share.split_id,amountMinor:decimal(share.available_minor)}} done={done}/>
   </details>}
  </>}
 </article>;
}
export function ProfitChoices({data,done}:{data:BookData;done:()=>void}){
 if(data.book.kind!=="partnership"||!data.splitChoices.length)return null;
 const periods=Map.groupBy(data.splitChoices,s=>s.split_id);
 return <section className="panel"><h2>Allocated profit</h2>
  {Array.from(periods,([id,shares])=><details key={id}><summary>{day(shares[0].from_on)} – {day(shares[0].to_on)}</summary>
   {shares.map(s=><Share key={s.member_id+":"+s.requested_minor+":"+s.available_minor} data={data} share={s} done={done}/>)}
  </details>)}
 </section>;
}

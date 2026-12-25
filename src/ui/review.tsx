"use client";
import type {ReactNode} from "react";
import {balanceEffect,bankChanges,netResult} from "@/domain/money/review";
import {day,money} from "./ledger-view";
import {NativeDetails} from "./native-currency";
import type {BookData,Preview,ReviewLine} from "./types";

type Props={data:BookData;preview:Preview};
function Row({data,label,note,value,signed=false}:{data:BookData;label:string;note?:ReactNode;value:bigint;signed?:boolean}){
 return <div className="row">
  <span>{label}{note&&<small>{note}</small>}</span>
  <b className={signed&&value!==0n?value>0n?"positive":"negative":""}>
   {signed&&value>0n?"+":""}{money(data.book,value)}
  </b>
 </div>;
}

function reserve(data:BookData,id?:string,name?:string){
 if(!id&&!name)return "Available cash";
 const purpose=data.cashPurposes.find(p=>p.id===id);
 const text=name??purpose?.name??"Reserved cash";
 if(text==="IPO result to share")return "Awaiting IPO split";
 return purpose?.type==="user"?"Reserved for "+text:text;
}

export function Effects({data,lines,deal,after=[],kind,split}:{
 data:BookData;lines:ReviewLine[];deal?:Preview["deal"];after?:Preview["after"];kind?:string;split?:Preview["split"]
}){
 const names=new Map([...data.members,...data.sections,...data.loans,...data.sides,...data.funders].map(s=>[s.id,s.name]));
 const outcome=deal?.revision?undefined:deal?.outcome;
 const total=outcome?netResult(outcome):0n;
 const settlements=(outcome??[]).filter(o=>BigInt(o.balance)!==0n).map(o=>({
  id:o.id, name:o.id===deal?.us?data.book.name:o.name??names.get(o.id)??"Partner",due:BigInt(o.balance)
 }));
 const payer=settlements.find(o=>o.due<0n),recipient=settlements.find(o=>o.due>0n);
 const changes=bankChanges(lines);
 const effects=lines.filter(l=>l.account!=="cash"&&
  !(outcome&&["deal_pending","deal_profit","deal_settlement"].includes(l.account))&&
  !(split&&["profit_allocated","capital_allocation"].includes(l.account)));
 return <div className="review-effects">
  {outcome&&<>
   <Row data={data} label={total<0n?"Net IPO loss":total>0n?"Net IPO profit":"Net IPO result"} note="After allotment cost and charges" value={total} signed/>
   <h4>{total<0n?"Loss split":total>0n?"Profit split":"Shares"}</h4>
   {outcome.map(o=>{
    const ours=o.id===deal?.us;
    const name=ours?data.book.name:o.name??names.get(o.id)??"Partner";
    return <Row key={o.id} data={data} label={name+(ours?" · Our share":" · Partner share")+(o.ppm!==undefined?" ("+o.ppm/10000+"%)":"")}
      value={BigInt(o.share)} signed/>;
   })}
   {settlements.length>0&&<>
    <h4>Settlement at finalisation</h4>
    {settlements.length===2&&payer&&recipient
     ?<Row data={data} label={payer.name+" owes "+recipient.name} value={recipient.due}/>
     :settlements.map(s=><Row key={s.id} data={data} label={s.name+(s.due>0n?" to receive":" to pay")} value={s.due>0n?s.due:-s.due}/>)}
    <small>Payments are recorded separately.</small>
   </>}
  </>}
  {split&&<>
   <h4>Profit calculation</h4>
   <Row data={data} label="Realised during the period" value={BigInt(split.realised)-BigInt(split.earlier)} signed/>
   {BigInt(split.earlier)!==0n&&<Row data={data} label="Earlier unallocated result" value={BigInt(split.earlier)} signed/>}
   {split.carriedAfter!==split.carried&&<Row data={data} label="Change in allocated unrealised gains or losses" value={BigInt(split.carriedAfter)-BigInt(split.carried)} signed/>}
   <Row data={data} label={BigInt(split.amount)<0n?"Loss to allocate":"Profit to allocate"} value={BigInt(split.amount)} signed/>
   <h4>Member shares</h4>
   {split.members.map(m=><Row key={m.id} data={data} label={names.get(m.id)??"Member"} value={BigInt(m.amount)} signed
    note={"Capital at period end · "+money(data.book,BigInt(m.capitalAfter)-BigInt(m.amount))+" → "+money(data.book,m.capitalAfter)}/>)}
  </>}
  {effects.length>0&&<h4>What changes</h4>}
  {effects.map((l,i)=>{
   const {value,label}=balanceEffect(l.account,l.amount_minor,l.kind??kind);
   const subject=l.section??l.person??names.get(l.section_id??l.member_id??l.side_id??l.funder_id??l.loan_id??"");
   return <Row key={i} data={data} label={label} value={value} signed
    note={<>{[subject,l.quantity&&l.quantity+" units"].filter(Boolean).join(" · ")}<NativeDetails data={data} line={l}/></>}/>;
  })}
  {changes.size>0&&<h4>Bank and cash changes</h4>}
  {[...changes].map(([id,delta])=>{
   const movements=lines.filter(l=>l.section_id===id&&l.account==="cash");
   const name=movements[0].section??names.get(id)??"Cash account";
   const balances=after.filter(v=>v.section===id);
   return <div className="review-bank" key={id}>
    <Row data={data} label={name} value={delta} signed note={<>
     {delta===0n?"No money entered or left this account":delta>0n?"Money in":"Money out"}
     {movements.map((line,i)=><NativeDetails key={i} data={data} line={line}/>)}
    </>}/>
    {balances.length>0?<div className="review-balances">
     <strong>Balances after this entry</strong>
     {balances.map(v=><Row key={v.purpose??"free"} data={data} label={reserve(data,v.purpose)} value={BigInt(v.balance)}/>)}
    </div>:!outcome&&movements.length>1&&<div className="review-balances">
     {movements.map((l,i)=><Row key={i} data={data} label={reserve(data,l.purpose_id,l.purpose)} value={BigInt(l.amount_minor)} signed/>)}
    </div>}
   </div>;
  })}
 </div>;
}

import {PositionReview} from "./position-review";
export function Review({preview,data}:Props){
 if(preview.position)return <PositionReview data={data} position={preview.position}/>;
 const fmt=(v:string|bigint)=>money(data.book,v);
 const allocation=data.splitChoices.find(s=>s.split_id===preview.allocation);
 const {deal,details}=preview;
 const revision=deal?.revision;
 const round=data.rounds.find(r=>r.id===details.round);
 const cost=deal?.cost;
 const account=data.accounts.find(a=>a.id===details.dealAccount);
 const side=(id:string)=>id===deal?.us?data.book.name:data.sides.find(s=>s.id===id)?.name??"Partner";
 return <div className="review">
  <h3>{preview.title}</h3>
  {details.originalOn&&<p>Originally lent {day(details.originalOn)} · No new bank debit</p>}
  {details.dueOn&&<p>Due {day(details.dueOn)}</p>}
  {!preview.split&&<p>{round&&round.ipo_name+" · "}{day(details.occurredOn)}</p>}
  {preview.split&&<p>{day(details.fromOn)} – {day(details.occurredOn)} · {details.planBasis==="realised"?"Realised only":"Realised and unrealised"} · {details.splitMethod.replaceAll("_"," ")}{details.percentages&&" ("+details.percentages.split(",").map(v=>Number(v)/10000+"%").join(", ")+")"}</p>}
  {details.custody&&<p>Destination holder · {details.destinationHolder||"Unnamed"}</p>}
  {allocation&&<p>Profit allocation · {day(allocation.from_on)} – {day(allocation.to_on)}</p>}
  {account&&<p>Application account · {account.name}</p>}
  {details.fromSide&&details.toSide&&<p>{side(details.fromSide)} → {side(details.toSide)}</p>}
  {details.outcome&&<p>{details.outcome==="allotted"?details.shares+" shares allotted":details.outcome==="cancelled"?"Application cancelled":"No shares allotted"}</p>}
  {cost!==undefined&&details.amountMinor!==undefined&&<div className="review-effects">
   <Row data={data} label="Sale proceeds" value={BigInt(details.amountMinor)} signed/>
   <Row data={data} label="Cost of shares sold" value={-BigInt(cost)} signed/>
   <Row data={data} label="Sale charges" value={-BigInt(details.feeMinor??0)} signed/>
   {!preview.effects.some(l=>l.account==="deal_pending")&&<Row data={data} label="Sale result before sharing" value={BigInt(details.amountMinor)-BigInt(cost)-BigInt(details.feeMinor??0)} signed/>}
  </div>}
  {revision&&<section><h4>Revision {revision.number}</h4><p>{details.note}</p>
   <p>Gross proceeds {fmt(revision.oldGross)} → {fmt(details.grossMinor)} · Charges {fmt(revision.oldFee)} → {fmt(details.feeMinor)}</p>
   {deal.outcome?.map(o=>{
    const entitlement=BigInt(o.principal??0)+BigInt(o.balance);
    const paid=BigInt(o.paid??0),due=entitlement-paid;
    return <p key={o.id}><strong>{o.name??side(o.id)}</strong> · profit share {fmt(o.oldShare??"0")} → {fmt(o.share)} · net entitlement {fmt(entitlement)} · net paid to side {fmt(paid)} · {due===0n?"Settled":(due<0n?"to pay ":"to receive ")+fmt(due<0n?-due:due)}</p>;
   })}
  </section>}
  <Effects data={data} lines={preview.effects} kind={preview.kind} deal={deal} after={preview.after} split={preview.split}/>
  {preview.values.map(v=><div className="row" key={v.section_id}><span>{data.sections.find(s=>s.id===v.section_id)?.name} · Current value<NativeDetails line={v} data={data}/></span><b>{v.value_minor===null?"Void":fmt(v.value_minor)}</b></div>)}
  {preview.approval&&<p className="alert">{preview.locked?"This entry affects a locked profit period. ":""}Member approval is required before posting.</p>}
 </div>;
}

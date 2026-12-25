import {calculatePosition,kinds,type Position} from "@/domain/money/position";
import {day,money} from "./ledger-view";
import type {BookData} from "./types";

export function PositionTotals({data,result}:{data:BookData;result:ReturnType<typeof calculatePosition>}){
 const gap=BigInt(result.difference);
 return <div className="position-totals">
  <dl>{([["Assets",result.assets],["Amounts owed",result.liabilities],["Net value",result.net],["Capital",result.capital]] as const).map(([label,value])=>
   <div key={label}><dt>{label}</dt><dd>{money(data.book,value)}</dd></div>)}</dl>
  <p className={gap||result.errors.length?"unmatched":""} role="status">{gap?<>Net value is <strong>{money(data.book,gap<0n?-gap:gap)} {gap<0n?"below":"above"} capital.</strong> Check missing balances, withdrawals and earlier distributions.</>:result.errors.length?"Complete the amounts to reconcile your balances.":"Balanced · Net value matches capital."}</p>
 </div>;
}
export function PositionReview({data,position}:{data:BookData;position:Position}){
 const result=calculatePosition(position,{...data.book,today:position.date,members:position.rows.filter(r=>r.kind==="capital").map(r=>({id:r.member!,name:r.name})),currencies:data.currencies});
 return <>
  <h2>Opening balances · {day(position.date)}</h2>
  <PositionTotals result={result} data={data}/>
  {result.difference!=="0"&&<p className="alert">The opening difference stays separate from profit and capital. Profit splitting is locked until you reconcile it.</p>}
  <p>Only these balances carry forward. Previous profit has already been settled. Investment performance starts from the values below.</p>
  {position.rows.map((row,i)=>{
   const member=data.members.find(m=>m.id===row.member)?.name;
   const details=[row.estimated?"Estimated":"Verified",row.kind==="capital"&&("Original "+row.amount+" · Withdrawn "+(row.withdrawn||0)+" · Retained "+(row.retained||0)),
    row.cost&&("Original cost "+row.cost+" "+data.book.currency),row.currency&&row.currency!==data.book.currency&&(row.amount+" "+row.currency+" at "+row.rate),
    row.holder,row.quantity&&(row.quantity+" "+row.unit),row.kind==="loan"&&member&&("Managed by "+member),
    row.original&&("Started "+day(row.original)),row.due&&("Due "+day(row.due)),row.interest&&(row.interest+(row.basis==="percent_year"?"% per year":"% per month")),row.note].filter(Boolean);
   return <div key={i} className="row position-review"><span><b>{row.name||member}</b> · {kinds[row.kind]}<small>{details.join(" · ")}</small></span><strong>{money(data.book,result.amounts[i].value)}</strong></div>;
  })}
 </>;
}

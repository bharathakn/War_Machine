"use client";
import {useEffect,useState} from "react";
import {toMinor} from "@/domain/money/format";
import {availableFor,canFund,sameHolder,type IpoBank} from "@/domain/money/ipo-banks";
import {money} from "./ledger-view";
import {api} from "./http";
import type {BookData} from "./types";

export function useIpoBank(data:BookData,active:boolean,fields:Record<string,string>,choose:(bank:string)=>void,copy?:{us:string;holder:string}){
 const {book}=data;
 const account=data.accounts.find(a=>a.id===fields.dealAccount);
 const us=copy?.us??data.sides.find(s=>s.deal_id===account?.deal_id&&s.is_self)?.id;
 const holder=account?.holder_name||copy?.holder||"";
 const local=!!copy||!!us&&account?.responsible_side_id===us;
 const [result,setResult]=useState<{path:string;banks:IpoBank[];error?:string}>();
 const [retry,refresh]=useState(0);
 const path=active&&local&&holder&&fields.occurredOn?"books/"+book.id+"/ipo-banks?on="+fields.occurredOn:"";
 useEffect(()=>{
  if(!path){setResult(undefined);return;}
  let live=true;
  setResult(undefined);
  api<IpoBank[]>(path).then(banks=>{if(live)setResult({path,banks});})
   .catch(e=>{if(live)setResult({path,banks:[],error:e.message});});
  return ()=>{live=false;};
 },[path,retry,data.sections]);
 if(!active)return {blocked:false};
 if((!account&&!copy)||!us)return {blocked:true,field:<small>Select an application account to match its bank.</small>};
 if(!local)return {blocked:false,field:<p>This application uses the partner’s bank. No funds are blocked in {book.name}.</p>};
 if(!holder)return {blocked:true,field:<small>Enter the application holder’s full name to match a bank.</small>};
 const matches=data.sections.filter(s=>s.type==="bank"&&s.currency===book.currency&&sameHolder(s.holder_name??"",holder));
 if(!matches.length)return {blocked:true,field:<p role="alert">No {book.currency} bank matches {holder}. <a href={"/workspace?book="+book.id+"&tab=market&category=cash"}>Add a bank or edit its account holder</a>.</p>};
 if(!path||result?.path!==path)return {blocked:true,field:<p role="status">{path?"Checking available balances…":"Enter the application date to check "+holder+"’s balance."}</p>};
 const banks=matches.flatMap(s=>result.banks.filter(b=>b.id===s.id&&sameHolder(b.holder,holder)));
 const source=fields.fundingSide||us;
 let amount=0n;
 try{amount=BigInt(toMinor(fields.amountMinor??"",book.decimals));}catch{/* Wait for a valid amount. */}
 const split=!!fields.fundedBy;
 const funding:Record<string,string>=split?(fields.fundedBy==="invalid"?{}:JSON.parse(fields.fundedBy)):{[source]:String(amount)};
 const choices=banks.map(b=>{
  const available=split?Object.keys(funding).reduce((sum,id)=>sum+availableFor(b,us,id),0n):availableFor(b,us,source);
  const eligible=amount>0n?canFund(b,us,amount,funding):available>0n;
  return {...b,available:available>BigInt(b.total)?BigInt(b.total):available,eligible};
 });
 const allowed=choices.filter(b=>b.eligible);
 const value=allowed.find(b=>b.id===fields.bank)?.id??(allowed.length===1?allowed[0].id:"");
 return {blocked:!value||amount<=0n,field:<div className="ipo-bank">
  <label>Bank account · {holder}
   <select name="bank" value={value} onChange={e=>choose(e.target.value)} required>
    <option value="">{allowed.length?"Choose bank":"No eligible bank"}</option>
    {choices.map(b=><option key={b.id} value={b.id} disabled={!b.eligible}>{b.name} · {money(book,b.available)} available</option>)}
   </select>
  </label>
  <div aria-live="polite">
   {(split||!value)&&choices.map(b=><small key={b.id}>{b.name} · {split?Object.keys(funding).map(id=>
    (id===us?book.name:data.sides.find(s=>s.id===id)?.name)+" "+money(book,availableFor(b,us,id))).join(" · "):money(book,b.available)+" available"}</small>)}
   {allowed.length>1&&!value&&<small>Several banks qualify. Select the one you used.</small>}
   {result.error?<p role="alert">{result.error}</p>:!allowed.length&&<p role="alert">{split?"Check the funding split and each side’s available balance.":"Insufficient available balance for this application."}</p>}
  </div>
  <button type="button" onClick={()=>refresh(n=>n+1)}>Refresh balances</button>
 </div>};
}

"use client";
import {useState} from "react";

const smaller=["zero","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve","thirteen","fourteen","fifteen","sixteen","seventeen","eighteen","nineteen"];
const tens=["","","twenty","thirty","forty","fifty","sixty","seventy","eighty","ninety"];
function words(n:bigint):string{
 if(n<20n)return smaller[Number(n)];
 if(n<100n)return tens[Number(n/10n)]+(n%10n?"-"+words(n%10n):"");
 for(const [unit,label] of [[10000000n,"crore"],[100000n,"lakh"],[1000n,"thousand"],[100n,"hundred"]] as const){
  if(n>=unit)return words(n/unit)+" "+label+(n%unit?" "+words(n%unit):"");
 }
 return "";
}
const grouped=new Intl.NumberFormat("en-IN");
function group(value:string){
 const raw=value.replaceAll(",","");
 const match=/^(-?)(\d{1,18})(\.\d*)?$/.exec(raw);
 return match?match[1]+grouped.format(BigInt(match[2]))+(match[3]??""):value;
}
export function EntryAmount({name,label,initial,required,currency,onValue}:{onValue?:(value:string)=>void;name:string;label:string;initial:string;required:boolean;currency:string}){
 const [value,set]=useState(()=>group(initial));
 const match=/^(-?)(\d{1,18})(?:\.(\d+))?$/.exec(value.replaceAll(",",""));
 return <><input aria-label={label} name={name} value={value} inputMode="decimal" required={required} onChange={e=>{
  const el=e.currentTarget,raw=el.value,end=el.selectionStart??raw.length;
  const tail=raw.slice(end).replaceAll(",","").length,next=group(raw);
  set(next);onValue?.(next);
  if(raw!==next)requestAnimationFrame(()=>{
   if(el.value!==next||document.activeElement!==el)return;
   let pos=next.length,remaining=tail;
   while(pos>0&&remaining>0){if(next[--pos]!==",")remaining--;}
   el.setSelectionRange(pos,pos);
  });
 }}/>{match&&<small>{match[1]&&"minus "}{words(BigInt(match[2]))}{match[3]&&" point "+[...match[3]].map(d=>smaller[Number(d)]).join(" ")} {currency}</small>}</>;
}

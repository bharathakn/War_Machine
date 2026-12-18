"use client";
import {useRef,useState,type ReactNode} from "react";
import {ArrowRight,ChevronRight,Plus,X} from "lucide-react";
import {displayMoney} from "@/domain/money/format";

export function money(currency:{currency:string;decimals:number},value:string|bigint){
 const n=BigInt(value);
 const digits=currency.decimals;
 const scale=10n**BigInt(digits);
 return n%scale===0n?displayMoney(String(n/scale),currency.currency,0):displayMoney(String(n),currency.currency,digits);
}
export function day(date:string){
 return new Date(date+"T00:00:00Z").toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"});
}
export function initials(name:string){
 return name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase();
}
export function Summary({items}:{items:[string,string][]}){
 return <section className={"summary-band metrics-"+items.length}>
  <svg aria-hidden="true" viewBox="0 0 1200 120" preserveAspectRatio="none">
   {Array.from({length:24},(_,i)=><path key={i} d={`M-10 ${38+i*3} C135 ${160+i},190 ${26+i*3},340 ${72+i*2} S490 ${39+i*3},650 ${85+i*2} S810 ${4+i*3},930 ${59+i*2} S1120 ${5+i*2},1220 ${30+i*3}`}/>)}
  </svg>
  {items.map(([label,value])=><div key={label}><span>{label}</span><strong style={{"--length":value.length} as React.CSSProperties}>{value}</strong></div>)}
 </section>;
}
export function Crumbs({items}:{items:[string,string?][]}){
 return <nav className="crumbs" aria-label="Breadcrumb">
  <a href="/workspace">Dashboard</a>
  {items.map(([name,href],i)=><span key={i}><ChevronRight size={20}/>{href?<a href={href}>{name}</a>:name}</span>)}
 </nav>;
}
export function Forward(){return <span className="forward"><ArrowRight/></span>;}
export function Modal({label,children,trigger}:{label:string;children:(close:()=>void)=>ReactNode;trigger?:ReactNode}){
 const [version,setVersion]=useState(0);
 const dialog=useRef<HTMLDialogElement>(null);
 function close(){dialog.current?.close();}
 return <>
  <button className={trigger?"icon-edit":"primary"} aria-label={label} onClick={()=>dialog.current?.showModal()}>{trigger??<><Plus/>{label}</>}</button>
  <dialog className="create-book" aria-label={label} ref={dialog} onClose={()=>setVersion(n=>n+1)}>
   <div className="section-bar"><h2>{label}</h2><button className="icon-edit" onClick={close} aria-label="Close"><X/></button></div>
   <div key={version}>{children(close)}</div>
  </dialog>
 </>;
}

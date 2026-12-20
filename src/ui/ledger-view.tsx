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
export function Summary({items,privateValues=false}:{items:[string,string,string?][];privateValues?:boolean}){
 return <section className={"summary-band metrics-"+items.length}>
  <span className="wallet" aria-hidden="true"/>
  {items.map(([label,value,href])=><div key={label}><span>{label}</span><strong style={{"--length":value.length} as React.CSSProperties}>{privateValues?<span className="masked" role="img" aria-label="Hidden">••••••</span>:href?<a href={href}>{value}</a>:value}</strong></div>)}
 </section>;
}
export function Crumbs({items}:{items:[string,string?][]}){
 return <nav className="crumbs" aria-label="Breadcrumb">
  <a href="/workspace">Dashboard</a>
  {items.map(([name,href],i)=><span key={i}><ChevronRight size={20}/>{href?<a href={href}>{name}</a>:name}</span>)}
 </nav>;
}
export function Forward(){return <span className="forward"><ArrowRight/></span>;}
export function Modal({label,children,trigger,onDismiss}:{onDismiss?:()=>void;label:string;children:(close:()=>void)=>ReactNode;trigger?:ReactNode}){
 const [open,setOpen]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 function close(){dialog.current?.close();}
 return <>
  <button className={trigger?"icon-edit":"primary"} aria-label={label} type="button" onClick={()=>{setOpen(true);dialog.current?.showModal();}}>{trigger??<><Plus/>{label}</>}</button>
  <dialog className="create-book" aria-label={label} ref={dialog} onClose={()=>{setOpen(false);onDismiss?.();}}>
   <div className="section-bar"><h2>{label}</h2><button className="icon-edit" onClick={close} aria-label="Close"><X/></button></div>
   {open&&<div>{children(close)}</div>}
  </dialog>
 </>;
}

"use client";
import {useRef,useState} from "react";
import {ArrowLeft,ArrowRight,ArrowUpRight,Plus,Bell,Layers,Mountain,Orbit} from "lucide-react";
import {Brand} from "./brand";
import {ProfileMenu} from "./profile-menu";

import {displayMoney} from "@/domain/money/format";
import type {HomeData} from "./types";
import {SubmitForm} from "./forms";
import {api} from "./http";

type Gallery={
 home:HomeData;
 name:string;
 zone:string;
 logout:()=>void;
 done:()=>void;
 open:(tab:"home"|"personal"|"me"|"notifications"|"holdings"|"timeline",book?:string)=>void;
};
export function CreatePartnership({zone,created}:{zone:string;created:(id:string)=>void}){
 return <SubmitForm button="Create partnership" submit={async fields=>{
  const result=await api<{id:string}>("books",fields);
  created(result.id);
 }}>
  <label>Partnership name<input name="name" required maxLength={80}/></label>
  <label>Book currency<select name="currency">{["INR","USD","EUR","GBP","AED","SGD","CAD","AUD","JPY"].map(c=><option key={c}>{c}</option>)}</select></label>
  <label>Time zone<input name="timeZone" defaultValue={zone} required/></label>
 </SubmitForm>;
}
const examples=[
 {name:"Summit Capital",amount:"₹1,67,100",icon:Mountain},
 {name:"Orbit Ventures",amount:"₹3,24,500",icon:Orbit},
 {name:"Strata Partners",amount:"₹2,48,000",icon:Layers}
];
const sections=[
 ["Home","Your money, together.","A private workspace for your partnerships, investments and loans."],
 ["Partnerships","One book per partnership.","Track your capital, review shared expenses and approve profit splits together."],
 ["Holdings","See what you own.","Follow cash, investments and physical assets from purchase to valuation."],
 ["Timeline","Trace every entry.","Review both sides of a transaction, its attachments and corrections."]
];
export function Welcome({account}:{account?:Gallery}){
 const [section,select]=useState(0);
 const [focus,setFocus]=useState("");
 const dialog=useRef<HTMLDialogElement>(null);
 const cards=account?account.home.summary.cards.map((c,i)=>({
  id:c.id,name:c.name,amount:displayMoney(c.total_value,c.currency,c.decimals),currency:c.currency,icon:examples[i%3].icon
 })):examples.map(c=>({...c,id:c.name,currency:"INR"}));
 const count=cards.length;
 const current=Math.max(0,cards.findIndex(c=>c.id===focus));
 const active=cards[current];
 function navigate(i:number){
  if(!account){select(i);setFocus(cards[i%count].id);return;}
  if(i===0){select(0);return;}
  if(i===1){select(1);return;}
  account.open(i===2?"holdings":"timeline",active?.id);
 }
 function create(){dialog.current?.showModal();}
 return <main className="welcome">
  <header className="welcome-head"><Brand/>
   <nav aria-label="Overview">{sections.map(([label],i)=><button key={label} aria-current={i===section?"page":undefined} onClick={()=>navigate(i)}>{label}</button>)}</nav>
   <div className="user-tools">{account?<><button className="avatar" aria-label="Notifications" onClick={()=>account.open("notifications")}><Bell size={18}/></button>
    <ProfileMenu name={account.name} edit={()=>account.open("me")} logout={account.logout}/>
    <button className="button primary new-book" onClick={create} aria-label="New partnership"><Plus size={17}/><span>New partnership</span></button></>:<><ProfileMenu/><a href="/sign-in" className="button primary">Log in <ArrowUpRight size={18}/></a></>}</div>
  </header>
  <div className="welcome-title" aria-live="polite"><h1>{sections[section][1]}</h1><p>{sections[section][2]}</p></div>
  {account&&section===1?<section className="all-books"><h2>My partnerships</h2>
    {cards.map(c=><button key={c.id} onClick={()=>account.open("home",c.id)}>{c.name} · {c.amount}<ArrowUpRight size={18}/></button>)}
    <button onClick={create}><Plus size={18}/>Create partnership</button>
  </section>:<>
  <section className="showcase" aria-label={account?"My partnerships":"Example partnerships"}>
   {!count&&<button className="cover design0 position0" onClick={create}>
    <span className="cover-top"><Mountain size={38}/><Plus/></span><span className="cover-bottom">Create your first partnership</span>
   </button>}
   {cards.map(({id,name,amount,currency,icon:Icon},i)=>{
    const distance=(i-current+count)%count;
    if(distance>1&&distance!==count-1)return null;
    const offset=distance>1?2:distance;
    return <button key={id} className={"cover design"+i%3+" position"+offset}
     onClick={()=>account?account.open("home",id):offset?setFocus(id):location.assign("/sign-in")}
     aria-label={account?name:offset?"Preview "+name:"Log in to open your partnerships"}>
     <span className="cover-top"><Icon size={38} strokeWidth={1.6}/><span>Partnership</span></span>
     <span className="cover-bottom"><span>{name}</span><strong style={{"--digits":amount.length} as React.CSSProperties}>{amount}</strong><small>Total value · {currency}</small></span>
    </button>;
   })}
  </section>
  {count>1&&<div className="slide-nav"><button aria-label={account?"Previous partnership":"Previous example"} onClick={()=>setFocus(cards[(current+count-1)%count].id)}><ArrowLeft size={19}/></button>
   <span aria-live="polite">{account?"Partnership":"Example"} {current+1} of {count}</span>
   <button aria-label={account?"Next partnership":"Next example"} onClick={()=>setFocus(cards[(current+1)%count].id)}><ArrowRight size={19}/></button></div>}
  </>}
  {account&&<>
   <div className="personal-access">{account.home.invites.length>0&&<button onClick={()=>account.open("personal")}>Invitations ({account.home.invites.length})</button>}<button onClick={()=>account.open("personal")}>Personal ledger <ArrowUpRight size={17}/></button></div>
   <dialog ref={dialog} className="create-book" aria-label="New partnership">
    <h2>New partnership</h2>
    <CreatePartnership zone={account.zone} created={id=>{
     setFocus(id);select(0);dialog.current?.close();account.done();
    }}/>
    <button className="textbtn" onClick={()=>dialog.current?.close()}>Cancel</button>
   </dialog>
  </>}
  <footer><span>War Machine</span><nav><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav></footer>
 </main>;
}

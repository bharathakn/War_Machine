"use client";
import {useState} from "react";
import {Rearrange,useOrder} from "./list-order";
import {DownloadReport} from "./download-report";
import {ArrowRight,LockKeyhole,Bell,BookOpen} from "lucide-react";
import {DateInput} from "./date-input";
import {Brand} from "./brand";
import {ProfileMenu} from "./profile-menu";
import {Summary,money,Forward,Modal} from "./ledger-view";
import type {HomeData,BookData} from "./types";
import {SubmitForm} from "./forms";
import {api} from "./http";

function Partners({group}:{group:boolean}){
 return <svg viewBox="0 0 76 56" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinejoin="round" aria-hidden="true">
  {group?<><circle cx="14" cy="22" r="8"/><circle cx="62" cy="22" r="8"/>
  <path d="M20 33Q2 29 2 49H16M56 33Q74 29 74 49H60"/>
  <circle cx="38" cy="16" r="11"/><path d="M20 52V46a18 18 0 0 1 36 0V52Z"/></>:
  <><circle cx="22" cy="18" r="10"/><circle cx="51" cy="18" r="10"/>
  <path d="M37 52H4V48a18 18 0 0 1 32-11M33 52V48a18 18 0 0 1 36 0V52Z"/></>}
 </svg>;
}

type Gallery={
 home:HomeData;
 personal:BookData;
 name:string;
 zone:string;
 logout:()=>void;
 done:()=>void;
 open:(tab:"home"|"personal"|"me"|"notifications"|"holdings"|"timeline",book?:string)=>void;
};
export function CreatePartnership({zone,created}:{zone:string;created:(id:string)=>void}){
 const [continuing,setContinuing]=useState(false);
 return <SubmitForm button="Create partnership" submit={async fields=>{
  const {existing,...options}=fields;
  const result=await api<{id:string}>("books",{...options,startDate:fields.startDate||undefined,
   bank:fields.bank?.trim()||undefined,lending:fields.lending==="on"});
  if(existing==="on"){location.assign("/workspace?tab=position&book="+result.id);return;}
  created(result.id);
 }}>
  <label>Partnership name<input name="name" required maxLength={80}/></label>
  <label>Book currency<select name="currency">{["INR","USD","EUR","GBP","AED","SGD","CAD","AUD","JPY"].map(c=><option key={c}>{c}</option>)}</select></label>
  <label>Time zone<input name="timeZone" defaultValue={zone} required/></label>
  <label className="check"><input type="checkbox" name="existing" checked={continuing} onChange={e=>setContinuing(e.target.checked)}/>Bring in balances from an existing partnership</label>
  {continuing?<small>Next, enter your current balances and invite the other partner before recording.</small>:<details><summary>Set up the ledger now (optional)</summary>
   <label>Opening date<DateInput name="startDate"/></label>
   <label>Bank or cash account name<input name="bank" maxLength={80}/></label>
   <label className="check"><input type="checkbox" name="lending"/>Create a loans section</label>
   <small>You can also do this in Setup. Record opening balances separately.</small>
  </details>}
 </SubmitForm>;
}
export function Welcome({account}:{account?:Gallery}){
 const personal=account?.personal;
 const cards=account?.home.summary.cards??[];
 const books=useOrder("books",personal?[{id:personal.book.id,name:"Personal ledger"},...cards]:[]);
 const groups=Map.groupBy(cards,c=>c.currency);
 const fallback=account?.home.summary.totals.find(t=>t.currency===account.home.books.find(b=>b.kind==="personal")?.currency)??{currency:"INR",decimals:2};
 return <>
  <header className="apphead"><Brand/><ProfileMenu name={account?.name} edit={account?()=>account.open("me"):undefined} logout={account?.logout}/></header>
  <main className="desk dashboard">
   <div className="privacy-badge"><LockKeyhole size={14}/>Private workspace</div>
   <h1>Dashboard</h1>
   {groups.size?Array.from(groups,([currency,books])=>{
    const capital=books.reduce((sum,b)=>sum+BigInt(b.capital),0n);
    const total=books.reduce((sum,b)=>sum+BigInt(b.total_value),0n);
    const suffix=groups.size>1?" · "+currency:"";
    return <Summary key={currency} items={[["My current investment"+suffix,money(books[0],capital)],["Total across partnerships"+suffix,money(books[0],total)]]}/>;
   }):<Summary privateValues={!account} items={[["My current investment",account?money(fallback,0n):"—"],["Total across partnerships",account?money(fallback,0n):"—"]]}/>}
   <section className="partnerships" aria-label="My books">
    <div className="section-bar"><div><h2>My books</h2>
      {!cards.length&&<p className="muted">{account?"Create your first partnership or accept an invitation in your personal ledger.":"Log in to view your partnerships and personal ledger."}</p>}
     </div>
     <Rearrange title="books" list="books" items={books}/>
     {account?<Modal label="Create partnership">{close=><CreatePartnership zone={account.zone} created={()=>{close();account.done();}}/>}</Modal>:<a className="button primary" href="/sign-in">Log in <ArrowRight size={18}/></a>}
    </div>
    <div className="ledger-grid">
     {books.map((item,i)=>{
      const card=cards.find(c=>c.id===item.id);
      if(!card)return personal&&<a key={item.id} href={"/workspace?book="+personal.book.id+"&tab=personal"} className="ledger-card private-book">
      <span className="symbol color3"><BookOpen/></span>
      <span className="card-text"><b>Personal ledger</b>
       <span className="pair"><span><small>Ledger value</small>{money(personal.book,personal.totals.total_value)}</span>
       <span><small>Free cash</small>{money(personal.book,personal.totals.free_cash)}</span></span>
      </span><Forward/>
     </a>;
      return <button key={card.id} className="ledger-card" aria-label={card.name} onClick={()=>account?.open("home",card.id)}>
       <span className={"symbol color"+i%4}><Partners group={i%2===0}/></span>
       <span className="card-text"><b>{card.name}</b>
        <span className="pair"><span><small>My share</small>{money(card,card.capital)}</span>
        <span><small>Partnership value</small>{money(card,card.total_value)}</span></span>
       </span><Forward/>
      </button>;
     })}
    </div>
   </section>
   {account&&<div className="actions dashboard-tools">
    {account.home.invites.length>0&&<button onClick={()=>account.open("personal")}>Invitations ({account.home.invites.length})</button>}
    <button onClick={()=>account.open("notifications")}><Bell size={17}/>Notifications</button></div>}
   {account&&<details className="panel"><summary>Download Excel reports</summary>
    <p>Choose a book to download its profit and loss report, investments, IPOs, loans and ledger. You can import the workbook into Google Sheets.</p>
    {account.home.books.map(b=><div className="row" key={b.id}><span>{b.name} · {b.currency}</span><DownloadReport book={b.id}/></div>)}
   </details>}
   {account&&account.home.archived.length>0&&<details className="panel deleted-books">
    <summary>Deleted partnerships ({account.home.archived.length})</summary>
    {account.home.archived.map(book=><div className="row" key={book.id}>
     <strong>{book.name} · {book.currency}</strong>
     {book.role==="admin"?<SubmitForm children={null} button="Restore partnership" after={account.done} submit={()=>api("books/"+book.id+"/restore",{name:book.name})}/>:<small>Ask an admin to restore this partnership.</small>}
    </div>)}
   </details>}
   <footer><nav><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav></footer>
  </main>
 </>;
}

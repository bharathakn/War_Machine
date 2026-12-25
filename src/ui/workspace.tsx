"use client";
import {StartingPosition,Obligations,OpeningDifference} from "./starting-position";
import {DownloadReport} from "./download-report";
import {useSearchParams} from "next/navigation";
import {useWorkspaceScroll} from "./workspace-scroll";
import {useEffect,useState} from "react";
import {Home,Users,PlusCircle,HandCoins,UserRound,Settings,CheckCheck,Bell,History,Scale} from "lucide-react";
import {Welcome,CreatePartnership} from "./welcome";
import {ProfileMenu} from "./profile-menu";
import {Brand} from "./brand";
import {api} from "./http";
import {Onboard,SubmitForm} from "./forms";
import {AccountTools,disablePush} from "./account-tools";
import {Deals} from "./deals";
import {PaymentMethods} from "./payment-methods";
import {MoveSection} from "./moves";
import {Linked} from "./linked";
import {Imports} from "./imports";
import {OrderContext,arranged,type Orders} from "./list-order";
import {Lending} from "./lending";
import {Markets} from "./markets";
import {Pencil,Trash2} from "lucide-react";
import {Crumbs,Summary,Modal,money} from "./ledger-view";
import {Borrower,Funded} from "./shared-loans";
import {Entry} from "./entry";
import {EditCategory} from "./category-name";
import {PersonalHome,SavedDrafts} from "./personal-home";
import {Holdings} from "./holdings";
import {ProfitSplitting} from "./profit-splitting";
import {ProfitLink} from "./profit-choices";
import {BookOverview} from "./book-overview";
import {AuditHistory} from "./audit-history";
import {Issues,Setup,Timeline,CheckBook,Partnership,Approvals,useRows} from "./book-panels";
import {decimalAmount,displayMoney} from "@/domain/money/format";
import type {BookData,HomeData,Profile} from "./types";

const nav=[["home","Home",Home],["partnerships","Partnerships",Users],["add","Add entry",PlusCircle],["loans","Loans",HandCoins],["me","Me",UserRound],["holdings","Holdings",Scale],["deals","IPOs",Scale],["timeline","Timeline",History],["approvals","Approvals",CheckCheck],["checks","Checks",Scale],["setup","Setup",Settings],["notifications","Notifications",Bell]] as const;
type Tab=typeof nav[number][0]|"personal"|"give"|"market"|"split"|"position";
function Notifications({revision}:{revision:number}){const {rows,error}=useRows<{id:string,kind:string,created_at:string}>("notifications",revision);return <section className="panel"><h2>Notifications</h2>{rows.map(r=><div className="row" key={r.id}><span>{r.kind.replaceAll("."," ").replaceAll("_"," ")}</span><small>{r.created_at.slice(0,10)}</small></div>)}{!rows.length&&<p>{error||"No notifications yet."}</p>}</section>}
export function Workspace(){
 const query=useSearchParams();
 const requested=query.get("tab"),initialBook=query.get("book")??"";
 const tab:Tab=requested==="position"||requested==="split"||requested==="market"||requested==="personal"||requested==="give"?requested:nav.find(n=>n[0]===requested)?.[0]??"home";
 const category=query.get("category")??undefined,section=query.get("section")??undefined;
 const borrower=query.get("borrower")??undefined,ipo=query.get("ipo")??undefined;
 const filters=new URLSearchParams();
 for(const key of ["section","person","purpose","metric","from","to"]){
  const value=query.get(key);
  if(value)filters.set(key,value);
 }
 const timelineFilters=filters.toString();
 const [revision,revise]=useState(0);
 const [who,setWho]=useState<{profile:Profile|null,email:string}|null>(null),[loaded,setHome]=useState<(HomeData & {orders:Orders})|null>(null),[snapshot,setSnapshot]=useState<BookData|null>(null),[error,setError]=useState("");
 const personalId=loaded?.books.find(b=>b.kind==="personal")?.id;
 const id=loaded&&!loaded.books.some(b=>b.id===initialBook)?personalId??loaded.books[0]?.id??"":initialBook;
 const logout=async()=>{await disablePush().catch(()=>{});const r=await fetch("/api/auth/sign-out",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});if(r.ok)location.assign("/");else setError("Sign out failed. Please retry.");};
 const done=()=>revise(r=>r+1);
 useEffect(()=>{let live=true;async function load(){try{const person=await api<{profile:Profile|null,email:string}>("me");if(!live)return;setWho(person);if(!person.profile)return;const h=await api<HomeData & {orders:Orders}>("home");if(!live)return;setHome(h);setError("");}catch(e){if(live)setError((e as Error).message);}}void load();return()=>{live=false};},[revision]);
 useEffect(()=>{let live=true;if(id)api<BookData>("books/"+id+"/workspace").then(d=>{if(live){setSnapshot(d);setError("");}}).catch(e=>{if(live)setError(e.message);});return()=>{live=false};},[id,revision]);
 function go(t:Tab,book=id){
  if(t===tab&&book===id&&!ipo&&!timelineFilters&&!borrower)return;
  const url=new URL("/workspace",location.href);
  url.searchParams.set("tab",t);
  if(book)url.searchParams.set("book",book);
  window.history.pushState(null,"",url);
 }
 const orders=loaded?.orders??{};
 const home=loaded&&{...loaded,books:arranged(loaded.books,orders.books)};
 const data=snapshot?.book.id===id?{...snapshot,
  sections:arranged(snapshot.sections,orders[id+":sections"]),headings:arranged(snapshot.headings,orders[id+":headings"]),
  deals:arranged(snapshot.deals,orders[id+":deals"]),rounds:arranged(snapshot.rounds,orders[id+":rounds"]),
  accounts:arranged(snapshot.accounts,orders[id+":accounts"],a=>a.order_id),parties:arranged(snapshot.parties,orders[id+":parties"]),
  loans:arranged(snapshot.loans,orders[id+":loans"]),purposes:arranged(snapshot.purposes,orders[id+":purposes"]),
  paymentMethods:arranged(snapshot.paymentMethods,orders.methods),realAccounts:arranged(snapshot.realAccounts,orders.banks)
 }:null;
 useWorkspaceScroll(data&&loaded&&who?.profile&&!error
  ?JSON.stringify([personalId,id,tab,category,ipo,borrower,timelineFilters]):null);
 const orderContext={orders,save:(key:string,ids:string[])=>setHome(h=>h&&{...h,orders:{...h.orders,[key]:ids}})};
 const links=()=>nav.filter(([t])=>t!=="loans"&&t!=="deals").map(([t,label,Icon])=><button key={t} aria-current={t===tab?"page":undefined} onClick={()=>{const target=t==="home"?home?.books.find(b=>b.kind==="personal")?.id:undefined;go(t,target??id);}}><Icon size={18}/>{label}</button>);
 if(!who&&!error)return <main className="desk" aria-busy="true">Loading your dashboard…</main>;
 if(who?.profile&&!error&&(!data||!home))return <main className="desk" aria-busy="true">Loading your books…</main>;
 if(home?.archived.some(b=>b.id===initialBook))return <main className="desk"><h1>Partnership deleted</h1><a href="/workspace">Return to Dashboard</a></main>;
 if(who?.profile&&home&&data?.book.kind==="personal"&&tab==="home"&&!error){
  return <OrderContext.Provider value={orderContext}><Welcome account={{home,personal:data,name:who.profile.name,zone:data.book.time_zone,logout,done,open:(target,book=id)=>{
   if(target==="home"){location.assign("/workspace?book="+book+"&tab=home");return;}
   go(target,book);
  }}}/></OrderContext.Provider>;
 }
 return <OrderContext.Provider value={orderContext}><header className="apphead"><Brand/>{who?.profile&&<div className="user-tools"><ProfileMenu name={who.profile.name} edit={()=>go("me")} logout={logout}/></div>}</header>{who&&!who.profile?<div className="authshell"><Onboard done={done}/></div>:<div className="appframe"><main className="work desk">{error&&<div role="alert" className="alert">{error} <button onClick={done}>Retry</button></div>}{!data||!home||!who?.profile?<p aria-live="polite">{error?"Workspace unavailable.":"Loading your books…"}</p>:<>
 {tab==="deals"?<Deals key={id} data={data} home={home} ipo={ipo} revision={revision} done={done}/>:tab==="market"?<Markets key={id} data={data} revision={revision} done={done} category={category} section={section}/>:<>
 <Crumbs items={tab==="home"||tab==="personal"?[[data.book.name]]:[[data.book.name,"/workspace?book="+id+"&tab="+(data.book.kind==="personal"?"personal":"home")],[tab==="position"?"Starting position":tab==="split"?"Profit splitting":tab==="give"?"Give a loan":tab==="loans"?data.categoryNames.loans:nav.find(n=>n[0]===tab)?.[1]??""]]}/>
 <div className="book-title"><h1>{tab==="home"?data.book.name:tab==="position"?"Starting position":tab==="split"?"Profit splitting":tab==="give"?"Give a loan":tab==="personal"?"Personal ledger":tab==="loans"?data.categoryNames.loans:nav.find(n=>n[0]===tab)?.[1]}</h1>
 {tab==="loans"&&<EditCategory data={data} done={done} id="loans"/>}
 {tab==="home"&&data.book.role==="admin"&&<Modal label="Rename partnership" trigger={<Pencil/>}>{close=><SubmitForm button="Save name" submit={async d=>{await api("books/"+id,d,"PATCH");close();done();}}>
  <label>Partnership name<input name="name" defaultValue={data.book.name} required maxLength={80}/></label>
 </SubmitForm>}</Modal>}
 {tab==="home"&&data.book.kind==="partnership"&&data.book.role==="admin"&&data.book.writable&&
  <Modal label="Delete partnership" trigger={<><Trash2/><span>Delete partnership</span></>}>{close=>
   <SubmitForm button="Confirm deletion" submit={async fields=>{
    if(fields.name.trim()!==data.book.name)throw new Error("Enter the partnership name exactly as shown.");
    await api("books/"+id+"/archive",fields);
    location.replace("/workspace");
   }}>
    <p>This removes <strong>{data.book.name}</strong> from every member’s dashboard and totals. Pending invitations will be cancelled. All records are kept, and an admin can restore the partnership from Deleted partnerships.</p>
    <label>Type {data.book.name} to confirm<input name="name" required autoComplete="off"/></label>
    <button type="button" onClick={close}>Cancel</button>
   </SubmitForm>}
  </Modal>}
 <DownloadReport book={id} report={tab==="loans"?"loans":tab==="holdings"?"accounts":"book"}/>
 </div>
 </>}
 {(tab==="home"||tab==="personal")&&<>
  <Summary items={data.book.kind==="personal"
   ?[["Personal ledger value",money(data.book,data.totals.total_value),"/workspace?book="+id+"&tab=timeline&metric=total_value"],["Free cash",money(data.book,data.totals.free_cash)]]
   :[["Partnership value",money(data.book,data.totals.total_value),"/workspace?book="+id+"&tab=timeline&metric=total_value"],["My share",money(data.book,home.summary.cards.find(c=>c.id===id)?.capital??"0")]]}/>
  {data.book.start_date&&data.canStart&&data.book.role==="admin"&&<div className="alert opening-alert">Already have money invested?<button className="primary" onClick={()=>go("position")}>Starting position</button></div>}
  {!data.book.start_date&&<div className="alert opening-alert">Set an opening date to start recording entries.{data.book.role==="admin"&&<div className="actions"><button className="primary" onClick={()=>go("position")}>Starting position</button><button onClick={()=>go("setup")}>Open setup</button></div>}</div>}
  {BigInt(data.totals.opening_difference)!==0n&&<p className="alert">Unexplained opening difference · {displayMoney(data.totals.opening_difference,data.book.currency,data.book.decimals)} <button onClick={()=>go("setup")}>Review difference</button></p>}
  {data.book.kind==="personal"&&<PersonalHome home={home} open={(book,t)=>{go(t,book);}} done={done}/>}
  <Markets key={"categories"+id} data={data} done={done} revision={revision}/>
  <BookOverview key={"dashboard"+id} data={data} home={home} done={done} go={go} revision={revision}/>
  <Timeline compact done={done} key={"recent"+id} data={data} revision={revision}/>
  <ProfitLink data={data} open={()=>go("split")}/>
  {data.hasPosition&&<section className="panel book-export"><h2>Starting position</h2><button onClick={()=>go("position")}>View opening balances</button></section>}
  <section className="panel book-export"><h2>Export this book</h2><div className="actions"><a className="button" href={"/api/v1/books/"+id+"/export?format=xlsx"}>Excel workbook</a><a className="button" href={"/api/v1/books/"+id+"/export?format=csv"}>CSV archive</a></div></section>
 </>}
 {tab==="position"&&<StartingPosition key={id} data={data}/>}
 {tab==="split"&&<ProfitSplitting key={id} data={data} done={done}/>}
 {tab==="give"&&<><button onClick={()=>go("loans")}>Back to {data.categoryNames.loans}</button>
 <section className="panel"><h2>{data.book.name}</h2>
 {data.book.writable&&(!data.book.start_date||!data.parties.length||!data.sections.some(s=>s.type==="bank"&&s.currency===data.book.currency))&&<>
 <p>To give a loan, set the opening date and add a bank in {data.book.currency} and a borrower in this book.</p>
 <button onClick={()=>go("setup")}>Open setup</button></>}
 </section><Entry key={id} data={data} locked initial="loan.give" preset={borrower&&data.parties.some(p=>p.id===borrower)?{borrower}:{}} done={done}/></>}
 {tab==="add"&&<><SavedDrafts key={"drafts"+id} data={data} revision={revision} done={done}/><Entry key={id} data={data} preset={section&&data.sections.some(s=>s.id===section&&s.type==="bank")?{bank:section}:{}} done={done}/></>}
 {tab==="setup"&&<><OpeningDifference data={data} done={done}/><section className="panel book-export"><h2>Starting position</h2><button onClick={()=>go("position")}>Opening balances</button></section>{data.book.writable&&<Setup key={id} data={data} done={done}/>}<Partnership data={data} done={done}/>{data.book.kind==="partnership"&&data.book.writable&&<MoveSection key={"move"+id} data={data} revision={revision} done={done}/>} {data.book.start_date&&<Imports key={id} data={data} revision={revision} done={done}/>}</>}
 {tab==="holdings"&&<Holdings key={id} data={data} revision={revision} done={done}/>}
 {tab==="timeline"&&<Timeline done={done} initialFilters={timelineFilters} key={id+timelineFilters} data={data} revision={revision}/>}

 {tab==="checks"&&<><CheckBook data={data} done={done} revision={revision}/><Issues data={data} done={done} revision={revision}/><AuditHistory key={id} data={data} revision={revision}/></>}
 {tab==="approvals"&&<Approvals data={data} done={done} revision={revision}/>}
 {tab==="notifications"&&<Notifications revision={revision}/>}
 {tab==="partnerships"&&<><section className="panel"><h2>Your partnerships</h2>{home.books.filter(b=>b.kind==="partnership").map(b=><button key={b.id} onClick={()=>{go("home",b.id);}}>{b.name}</button>)}<details><summary>Create a partnership</summary><CreatePartnership zone={data.book.time_zone} created={()=>{done();const personal=home.books.find(b=>b.kind==="personal")!;go("home",personal.id);}}/></details></section><Partnership data={data} done={done}/>{home.invites.map(i=><SubmitForm key={i.id} submit={()=>api("invitations/accept",{id:i.id})} after={done} button="Accept invitation"><span>{i.kind} invitation · {i.bookName}</span></SubmitForm>)}</>}
 {tab==="loans"&&<><Lending key={id} data={data} done={done} give={()=>go("give")}/><Obligations data={data} done={done} revision={revision}/>{data.reports.length>0&&<section className="panel"><h2>Reported repayments</h2>{data.reports.map(r=><details key={r.id}><summary>{r.name} · {displayMoney(r.amount_minor,data.book.currency,data.book.decimals)} · {r.paid_on}</summary><p>{r.note}</p>{r.proof_file_id&&<a href={"/api/v1/files/"+r.proof_file_id}>View payment proof</a>}{data.book.writable&&<><Entry data={data} initial="loan.record_payment" preset={{loan:r.loan_id,report:r.id,occurredOn:r.paid_on,...(r.principal_minor==null?{}:{principalMinor:decimalAmount(r.principal_minor,data.book.decimals)}),...(r.interest_minor==null?{}:{interestMinor:decimalAmount(r.interest_minor,data.book.decimals)})}} done={done}/><SubmitForm button="Reject report" after={done} submit={d=>api("books/"+id+"/reports/"+r.id+"/reject",d)}><label>Reason<input name="reason" maxLength={80} required/></label></SubmitForm></>}</details>)}</section>}{(data.book.kind==="personal"||home.shared.length>0)&&<Borrower loans={home.shared} done={done}/>}<Funded loans={home.funded}/><Linked home={home} data={data} revision={revision} done={done}/></>}
 {tab==="me"&&<section className="panel"><h2>{who.profile.name}</h2><p>@{who.profile.username} · {who.email}</p><SubmitForm after={done} submit={d=>api("me",{name:d.name,city:d.city,bio:d.bio,nameSearchable:d.search==="on",trustVisible:d.trust==="on"},"PATCH")}><label>Full name<input name="name" defaultValue={who.profile.name} required/></label><label>City<input name="city" defaultValue={who.profile.city??""}/></label><label>Bio<textarea name="bio" defaultValue={who.profile.bio??""}/></label><label className="check"><input type="checkbox" name="search" defaultChecked={who.profile.name_searchable}/>Allow name search</label><label className="check"><input type="checkbox" name="trust" defaultChecked={who.profile.trust_visible}/>Show my trust information</label></SubmitForm><PaymentMethods data={data} done={done}/><AccountTools profile={who.profile} done={done}/><button onClick={logout}>Sign out</button></section>}
 <footer className="workspace-footer">
 <label>Current book<select value={id} onChange={e=>{go(["personal","give","market","home","split","position"].includes(tab)?(home.books.find(b=>b.id===e.target.value)?.kind==="personal"?"personal":"home"):tab,e.target.value);}}>{home.books.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
 <nav aria-label="Workspace">{links()}</nav></footer>
 </>}</main></div>}</OrderContext.Provider>;
}

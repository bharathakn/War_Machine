"use client";
import {DownloadReport} from "./download-report";
import {useEffect,useState} from "react";
import {Home,Users,PlusCircle,HandCoins,UserRound,Settings,CheckCheck,Bell,History,Scale} from "lucide-react";
import {Welcome,CreatePartnership} from "./welcome";
import {ProfileMenu} from "./profile-menu";
import {Brand,PaperLines} from "./brand";
import {api} from "./http";
import {Onboard,SubmitForm} from "./forms";
import {AccountTools,disablePush} from "./account-tools";
import {Deals} from "./deals";
import {PaymentMethods} from "./payment-methods";
import {MoveSection} from "./moves";
import {Linked} from "./linked";
import {Imports} from "./imports";
import {Assistant} from "./assistant";
import {Lending} from "./lending";
import {Markets} from "./markets";
import {Pencil,Trash2} from "lucide-react";
import {Crumbs,Summary,Modal,money} from "./ledger-view";
import {Borrower,Funded} from "./shared-loans";
import {Entry} from "./entry";
import {PersonalHome,SavedDrafts} from "./personal-home";
import {Holdings} from "./holdings";
import {ProfitChoices} from "./profit-choices";
import {PartnershipDashboard} from "./partnership-dashboard";
import {TimelineLink} from "./timeline-link";
import {AuditHistory} from "./audit-history";
import {Portfolio,Issues,Setup,Timeline,CheckBook,Partnership,Approvals,useRows} from "./book-panels";
import {decimalAmount,displayMoney} from "@/domain/money/format";
import type {BookData,HomeData,Profile} from "./types";

const nav=[["home","Home",Home],["partnerships","Partnerships",Users],["add","Add entry",PlusCircle],["loans","Loans",HandCoins],["me","Me",UserRound],["holdings","Holdings",Scale],["deals","IPOs",Scale],["timeline","Timeline",History],["approvals","Approvals",CheckCheck],["checks","Checks",Scale],["setup","Setup",Settings],["notifications","Notifications",Bell]] as const;
type Tab=typeof nav[number][0]|"personal"|"give"|"market";
function Notifications({revision}:{revision:number}){const {rows,error}=useRows<{id:string,kind:string,created_at:string}>("notifications",revision);return <section className="panel"><h2>Notifications</h2>{rows.map(r=><div className="row" key={r.id}><span>{r.kind.replaceAll("."," ").replaceAll("_"," ")}</span><small>{r.created_at.slice(0,10)}</small></div>)}{!rows.length&&<p>{error||"No notifications yet."}</p>}</section>}
export function Workspace({initialTab="home",initialBook="",initialFilters="",category,section,borrower,initialIpo}:{initialIpo?:string;borrower?:string;category?:string;section?:string;initialTab?:string,initialBook?:string,initialFilters?:string}){
 const [tab,select]=useState<Tab>(initialTab==="market"||initialTab==="personal"||initialTab==="give"?initialTab:nav.find(n=>n[0]===initialTab)?.[0]??"home"),[revision,revise]=useState(0);
 const [who,setWho]=useState<{profile:Profile|null,email:string}|null>(null),[home,setHome]=useState<HomeData|null>(null),[id,setId]=useState(initialBook),[snapshot,setSnapshot]=useState<BookData|null>(null),[error,setError]=useState("");
 const [ipo,setIpo]=useState(initialIpo);
 const [timelineFilters,setTimelineFilters]=useState(initialFilters);
 const logout=async()=>{await disablePush().catch(()=>{});const r=await fetch("/api/auth/sign-out",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});if(r.ok)location.assign("/");else setError("Sign out failed. Please retry.");};
 const done=()=>revise(r=>r+1);
 useEffect(()=>{let live=true;async function load(){try{const person=await api<{profile:Profile|null,email:string}>("me");if(!live)return;setWho(person);if(!person.profile)return;const h=await api<HomeData>("home");if(!live)return;setHome(h);setId(last=>h.books.some(b=>b.id===last)?last:h.books.find(b=>b.kind==="personal")?.id??h.books[0]?.id??"");setError("");}catch(e){if(live)setError((e as Error).message);}}void load();return()=>{live=false};},[revision]);
 useEffect(()=>{let live=true;if(id)api<BookData>("books/"+id+"/workspace").then(d=>{if(live){setSnapshot(d);setError("");}}).catch(e=>{if(live)setError(e.message);});return()=>{live=false};},[id,revision]);
 function go(t:Tab,book=id){window.scrollTo(0,0);select(t);setIpo(undefined);setTimelineFilters("");const url=new URL("/workspace",location.href);url.searchParams.set("tab",t);if(book)url.searchParams.set("book",book);window.history.replaceState(null,"",url);}
 const data=snapshot?.book.id===id?snapshot:null;
 const links=()=>nav.map(([t,label,Icon])=><button key={t} aria-current={t===tab?"page":undefined} onClick={()=>{const target=t==="home"?home?.books.find(b=>b.kind==="personal")?.id:undefined;if(target)setId(target);go(t,target??id);}}><Icon size={18}/>{label}</button>);
 if(!who&&!error)return <main className="desk" aria-busy="true">Loading your dashboard…</main>;
 if(who?.profile&&!error&&(!data||!home))return <main className="desk" aria-busy="true">Loading your books…</main>;
 if(home?.archived.some(b=>b.id===initialBook))return <main className="desk"><h1>Partnership deleted</h1><a href="/workspace">Return to Dashboard</a></main>;
 if(who?.profile&&home&&data?.book.kind==="personal"&&tab==="home"&&!error){
  return <Welcome account={{home,name:who.profile.name,zone:data.book.time_zone,logout,done,open:(target,book=id)=>{
   if(target==="home"){location.assign("/workspace?book="+book+"&tab=home");return;}
   setId(book);go(target,book);
  }}}/>;
 }
 return <><header className="apphead"><Brand/>{who?.profile&&<div className="user-tools"><ProfileMenu name={who.profile.name} edit={()=>go("me")} logout={logout}/></div>}</header>{who&&!who.profile?<div className="authshell"><Onboard done={done}/></div>:<div className="appframe"><main className="work desk">{error&&<div role="alert" className="alert">{error} <button onClick={done}>Retry</button></div>}{!data||!home||!who?.profile?<p aria-live="polite">{error?"Workspace unavailable.":"Loading your books…"}</p>:<>
 {tab==="deals"?<Deals key={id} data={data} home={home} ipo={ipo} revision={revision} done={done}/>:tab==="market"?<Markets key={id} data={data} revision={revision} done={done} category={category} section={section}/>:<>
 <Crumbs items={tab==="home"||tab==="personal"?[[data.book.name]]:[[data.book.name,"/workspace?book="+id+"&tab="+(data.book.kind==="personal"?"personal":"home")],[tab==="give"?"Give a loan":nav.find(n=>n[0]===tab)?.[1]??""]]}/>
 <div className="book-title"><h1>{tab==="home"?data.book.name:tab==="give"?"Give a loan":tab==="personal"?"Personal ledger":nav.find(n=>n[0]===tab)?.[1]}</h1>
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
 {tab==="home"&&<>
  <Summary items={[["Partnership value",money(data.book,data.totals.total_value)],["My share",money(data.book,home.summary.cards.find(c=>c.id===id)?.capital??"0")]]}/>
 </>}
 {(tab==="home"||tab==="personal")&&<Markets key={id} data={data} done={done} revision={revision}/>}
 {(tab==="home"||tab==="personal")&&<>{data.book.kind==="personal"&&<PersonalHome home={home} personal={id} open={(book,t)=>{setId(book);go(t,book);window.scrollTo(0,0);}} done={done}/>}{tab==="personal"&&<section className="balancecard"><PaperLines/><span>{data.book.name}</span><strong><TimelineLink book={id} filters={{metric:"total_value"}}>{displayMoney(data.totals.total_value,data.book.currency,data.book.decimals)}</TimelineLink></strong><small>Total book value · {data.book.currency}</small>{data.performance&&<small>Latest section check · {data.performance.last_check??"None recorded"}</small>}</section>}<section className="grid3">{[["Free cash","free_cash"],["Realised profit","realised"],["Unrealised gain","unrealised"]].map(([label,k])=><div className="tile" key={k}><small>{label}</small><strong><TimelineLink book={id} filters={{metric:k}}>{displayMoney(data.totals[k],data.book.currency,data.book.decimals)}</TimelineLink></strong></div>)}</section><div className="actions panelactions">
 {data.book.writable&&<button className="primary" onClick={()=>go("give")}><HandCoins size={18}/>Give a loan</button>}
 <button onClick={()=>go("loans")}>View loans</button>
 {data.book.writable&&<button onClick={()=>go("add")}>Add entry</button>}
 {(["holdings","setup","checks","approvals","timeline","deals"] as Tab[]).map(t=><button key={t} onClick={()=>go(t)}>{nav.find(n=>n[0]===t)![1]}</button>)}</div>{!data.book.start_date&&<p className="alert">Set an opening date in Setup to begin.</p>}{BigInt(data.totals.opening_difference)!==0n&&<p className="alert">Unexplained opening difference: {displayMoney(data.totals.opening_difference,data.book.currency,data.book.decimals)}</p>}<PartnershipDashboard key={"dashboard"+id} data={data} done={done}/>{data.performance&&<section className="panel"><h2>Book activity</h2><div className="actions"><button onClick={()=>go("checks")}>Open issues ({data.performance.open_issues})</button><button onClick={()=>go("approvals")}>Pending approvals ({data.performance.pending_approvals})</button>{data.book.writable&&<button onClick={()=>go("add")}>My saved drafts ({home.summary.attention.find(a=>a.book_id===id&&a.kind==="draft")?.count??0})</button>}</div></section>}<Portfolio key={"portfolio"+id} data={data} revision={revision}/><ProfitChoices key={"choices"+id} data={data} done={done}/><Timeline done={done} key={id} data={data} revision={revision}/><section className="panel"><h2>Export this book</h2><div className="actions"><a className="button" href={"/api/v1/books/"+id+"/export?format=xlsx"}>Excel workbook</a><a className="button" href={"/api/v1/books/"+id+"/export?format=csv"}>CSV archive</a></div></section></>}
 {tab==="give"&&<><button onClick={()=>go(data.book.kind==="personal"?"personal":"home")}>Back to {data.book.name}</button>
 <section className="panel"><h2>{data.book.name}</h2>
 {data.book.writable&&(!data.book.start_date||!data.parties.length||!["bank","loans"].every(type=>data.sections.some(s=>s.type===type&&s.currency===data.book.currency)))&&<>
 <p>To give a loan, set the opening date and add a bank, a loans section and a borrower in this book.</p>
 <button onClick={()=>go("setup")}>Open setup</button></>}
 </section><Entry key={id} data={data} initial="loan.give" preset={borrower&&data.parties.some(p=>p.id===borrower)?{borrower}:{}} done={done}/></>}
 {tab==="add"&&<><SavedDrafts key={"drafts"+id} data={data} revision={revision} done={done}/>{data.book.writable&&<Assistant key={"ai"+id} data={data} done={done}/>}<Entry key={id} data={data} done={done}/></>}
 {tab==="setup"&&<>{data.book.writable&&<Setup key={id} data={data} done={done}/>}<Partnership data={data} done={done}/>{data.book.kind==="partnership"&&data.book.writable&&<MoveSection key={"move"+id} data={data} revision={revision} done={done}/>} {data.book.start_date&&<Imports key={id} data={data} revision={revision} done={done}/>}</>}
 {tab==="holdings"&&<Holdings key={id} data={data} revision={revision} done={done}/>}
 {tab==="timeline"&&<Timeline done={done} initialFilters={id===initialBook?timelineFilters:""} key={id+timelineFilters} data={data} revision={revision}/>}

 {tab==="checks"&&<><CheckBook data={data} done={done} revision={revision}/><Issues data={data} done={done} revision={revision}/><AuditHistory key={id} data={data} revision={revision}/></>}
 {tab==="approvals"&&<Approvals data={data} done={done} revision={revision}/>}
 {tab==="notifications"&&<Notifications revision={revision}/>}
 {tab==="partnerships"&&<><section className="panel"><h2>Your partnerships</h2>{home.books.filter(b=>b.kind==="partnership").map(b=><button key={b.id} onClick={()=>{setId(b.id);go("home",b.id);}}>{b.name}</button>)}<details><summary>Create a partnership</summary><CreatePartnership zone={data.book.time_zone} created={()=>{done();const personal=home.books.find(b=>b.kind==="personal")!;setId(personal.id);go("home",personal.id);}}/></details></section><Partnership data={data} done={done}/>{home.invites.map(i=><SubmitForm key={i.id} submit={()=>api("invitations/accept",{id:i.id})} after={done} button="Accept invitation"><span>{i.kind} invitation · {i.bookName}</span></SubmitForm>)}</>}
 {tab==="loans"&&<><Lending key={id} data={data} done={done} give={()=>go("give")}/>{data.reports.length>0&&<section className="panel"><h2>Reported repayments</h2>{data.reports.map(r=><details key={r.id}><summary>{r.name} · {displayMoney(r.amount_minor,data.book.currency,data.book.decimals)} · {r.paid_on}</summary><p>{r.note}</p>{r.proof_file_id&&<a href={"/api/v1/files/"+r.proof_file_id}>View payment proof</a>}{data.book.writable&&<><Entry data={data} initial="loan.record_payment" preset={{loan:r.loan_id,report:r.id,occurredOn:r.paid_on,...(r.principal_minor==null?{}:{principalMinor:decimalAmount(r.principal_minor,data.book.decimals)}),...(r.interest_minor==null?{}:{interestMinor:decimalAmount(r.interest_minor,data.book.decimals)})}} done={done}/><SubmitForm button="Reject report" after={done} submit={d=>api("books/"+id+"/reports/"+r.id+"/reject",d)}><label>Reason<input name="reason" maxLength={80} required/></label></SubmitForm></>}</details>)}</section>}{(data.book.kind==="personal"||home.shared.length>0)&&<Borrower loans={home.shared} done={done}/>}<Funded loans={home.funded}/><Linked home={home} data={data} revision={revision} done={done}/></>}
 {tab==="me"&&<section className="panel"><h2>{who.profile.name}</h2><p>@{who.profile.username} · {who.email}</p><SubmitForm after={done} submit={d=>api("me",{name:d.name,city:d.city,bio:d.bio,nameSearchable:d.search==="on",trustVisible:d.trust==="on"},"PATCH")}><label>Full name<input name="name" defaultValue={who.profile.name} required/></label><label>City<input name="city" defaultValue={who.profile.city??""}/></label><label>Bio<textarea name="bio" defaultValue={who.profile.bio??""}/></label><label className="check"><input type="checkbox" name="search" defaultChecked={who.profile.name_searchable}/>Allow name search</label><label className="check"><input type="checkbox" name="trust" defaultChecked={who.profile.trust_visible}/>Show my trust information</label></SubmitForm><PaymentMethods data={data} done={done}/><AccountTools profile={who.profile} done={done}/><button onClick={logout}>Sign out</button></section>}
 <footer className="workspace-footer">
 <label>Current book<select value={id} onChange={e=>{setId(e.target.value);go(["personal","give","market"].includes(tab)?"home":tab,e.target.value);}}>{home.books.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
 <nav aria-label="Workspace">{links()}</nav></footer>
 </>}</main></div>}</>;
}

"use client";
import {Fragment} from "react";
import {Rearrange,useOrder} from "./list-order";
import {ArrowUpRight,ChartNoAxesCombined,CheckCheck,ChevronRight,ClipboardCheck,FilePenLine,Flag,HandCoins,History,Landmark,Layers,Plus,Settings,Target,UsersRound,Wallet,Workflow} from "lucide-react";
import {decimalAmount,displayMoney,toMinor} from "@/domain/money/format";
import {api} from "./http";
import {PurposeForm,useRows} from "./book-panels";
import {Entry} from "./entry";
import {SubmitForm} from "./forms";
import type {Holding} from "./holdings";
import {day,initials,Modal,money} from "./ledger-view";
import {accountUrl,groupFor} from "./markets";
import {RecordActions} from "./record-actions";
import {TimelineLink} from "./timeline-link";
import type {BookData,HomeData} from "./types";

type Navigate=(tab:"add"|"holdings"|"timeline"|"setup"|"checks"|"approvals"|"loans"|"deals")=>void;
type Props={data:BookData;home:HomeData;go:Navigate;done:()=>void;revision:number};
type Member={id:string;name:string;capital:string;owed:string;contributed:string;withdrawn:string;allocated:string;paid_out:string;contribution_share:string|null};

function tone(n:bigint){return n>0n?"gain":n<0n?"loss":"";}

function Performance({data}:{data:BookData}){
 const {book,performance:p,totals}=data;
 if(!p)return null;
 const personal=book.kind==="personal";
 const format=(amount:bigint)=>displayMoney(String(amount),book.currency,book.decimals);
 const start=p.start&&p.start<=p.through?p.start:null;
 const period=start?day(start)+(start===p.through?"":" – "+day(p.through)):p.start?"Next period starts "+day(p.start):"Set an opening date in Setup.";
 const metrics=[
  ["Realised profit","realised"],["Unrealised gain or loss","unrealised"],
  ["Interest received","interest"],["Spending","spent"]
 ] as const;
 const figures=metrics.map(([label,key])=>{
  const all=BigInt(totals[key]);
  return {label,key,all,current:all-BigInt(p[key])};
 });
 const [realised,unrealised]=figures;
 const net={label:"Net profit or loss",key:"net",current:realised.current+unrealised.current,all:realised.all+unrealised.all};
 const retained=data.splitChoices.reduce((sum,s)=>BigInt(s.amount_minor)>0n?sum+BigInt(s.amount_minor)-BigInt(s.requested_minor):sum,0n);
 return <section className="panel performance">
  <h2><ChartNoAxesCombined/>{personal?"Personal performance":"Partnership performance"}</h2>
  <p className="subtle">{period}</p>
  <div className="performance-table"><table>
   <thead><tr><th scope="col">Measure</th><th scope="col">{personal?"This month":"Current period"}</th><th scope="col">All time</th></tr></thead>
   <tbody>{[...figures,net].map(f=><tr key={f.key}>
    <th scope="row">{f.label}</th>
    <td className={f.key==="spent"?"":tone(f.current)}>{start?<TimelineLink book={book.id} filters={{metric:f.key,from:start,to:p.through}}>{format(f.current)}</TimelineLink>:p.start?format(0n):"—"}</td>
    <td className={f.key==="spent"?"":tone(f.all)}><TimelineLink book={book.id} filters={{metric:f.key}}>{format(f.all)}</TimelineLink></td>
   </tr>)}</tbody>
  </table></div>
  <small>Net profit includes unrealised gains and losses. Select an amount to see its entries.</small>
  {!personal&&<div className="allocations"><h3>Profit allocations to date</h3><dl className="figures">
   <div><dt>Reinvested</dt><dd>{money(book,retained)}</dd></div>
   <div><dt>Paid out</dt><dd>{money(book,p.paid_out)}</dd></div>
  </dl></div>}
 </section>;
}

function Targets({data,done}:Pick<Props,"data"|"done">){
 const {book,totals}=data;
 const fmt=(n:string|bigint)=>displayMoney(String(n),book.currency,book.decimals);
 return <section className="panel targets">
  <div className="overview-heading"><h2><Target/>Savings goals</h2>
   <Rearrange title="goals" list={book.id+":purposes"} items={data.purposes}/>
   {book.writable&&<Modal label="Add goal">{close=><PurposeForm data={data} done={()=>{close();done();}}/>}</Modal>}
  </div>
  <p className="subtle">Each goal tracks the full Cash &amp; Bank balance of this book. Moving money between accounts leaves progress unchanged.</p>
  {!data.purposes.length&&<p className="empty-note">No savings goals yet.</p>}
  {data.purposes.map(p=>{
   const reserved=BigInt(p.reserved);
   const target=p.target_minor===null?null:BigInt(p.target_minor);
   const balance=BigInt(totals.bank);
   const gap=target===null?null:target-balance;
   const percent=target&&target>0n?Math.max(0,Number(balance*10000n/target)/100):0;
   return <article key={p.id}>
    <div className="overview-heading"><h3>{p.name}</h3><RecordActions data={data} done={done} kind="purposes" item={p}/></div>
    <div className="split-line"><span>Current balance <a href={accountUrl(book.id,"cash")}>{fmt(balance)}</a></span>
     <span>{target===null?"No target set":"Target "+fmt(target)}</span></div>
    {target!==null&&target>0n&&<progress aria-label={p.name+" funding"} value={Math.min(100,Math.max(0,percent))} max={100}/>}
    {gap!==null&&<div className="split-line"><span className={gap<=0n?"gain":""}>{gap>0n?fmt(gap)+" still needed":gap===0n?"Target reached":fmt(-gap)+" above target"}</span>
     {target!==null&&target>0n&&<b>{percent}%</b>}</div>}
    {reserved>0n&&<div className="reserve-tools">
     <span>Previously set aside · <TimelineLink book={book.id} filters={{purpose:p.id}}>{fmt(reserved)}</TimelineLink></span>
     {book.writable&&<Modal label={"Release from "+p.name} trigger="Release old reserve">{close=>
      <Entry data={data} locked initial="money.change_purpose" preset={{purpose:p.id}} done={()=>{close();done();}}/>}
     </Modal>}
    </div>}
    {book.writable&&<details><summary>Edit target for {p.name}</summary>
     <SubmitForm key={p.target_minor} button="Save target" after={done} submit={d=>api("books/"+book.id+"/purposes/"+p.id,{targetMinor:d.target?toMinor(d.target,book.decimals):null},"PATCH")}>
      <label>Target in {book.currency} (leave blank to clear)<input name="target" inputMode="decimal" defaultValue={p.target_minor===null?"":decimalAmount(p.target_minor,book.decimals)}/></label>
     </SubmitForm></details>}
   </article>;
  })}
 </section>;
}

function Activity({data,home,go}:Pick<Props,"data"|"home"|"go">){
 const {book,performance:p}=data;
 if(!p)return null;
 const tasks=[
  ["Open issues",p.open_issues,"checks",ClipboardCheck,"Review discrepancies and follow up on balances."],
  ["Pending approvals",p.pending_approvals,"approvals",CheckCheck,"See proposals and outstanding votes."],
  ["My saved drafts",home.summary.attention.find(a=>a.book_id===book.id&&a.kind==="draft")?.count??0,"add",FilePenLine,"Continue an entry or discard a draft."]
 ] as const;
 return <section className="panel book-activity">
  <h2><Workflow/>Book activity</h2>
  {tasks.map(([label,count,tab,Icon,hint])=>tab!=="add"||book.writable?
   <button key={tab} aria-label={label+" ("+count+")"} onClick={()=>go(tab)}><Icon size={18}/><span>{label}<small>{hint}</small></span>
    <b className={count?"pending":""}>{count}</b><ChevronRight size={17}/>
   </button>:null)}
  <small className="check-note">Latest balance check<strong>{p.last_check?.replace(/\d{4}-\d\d-\d\d/,day).replaceAll("_"," ")??"None recorded"}</strong></small>
 </section>;
}

function Balances({data,rows,go}:{data:BookData;rows:Holding[];go:Navigate}){
 const {book,totals}=data;
 const accounts=rows.filter(r=>r.type!=="deal"&&r.type!=="loans");
 return <section className="panel distribution">
  <div className="overview-heading"><h2><Wallet/>Where the money is</h2>
   <button className="jump" onClick={()=>go("holdings")}>Holdings <ArrowUpRight size={16}/></button>
  </div>
  <div className="balance-layout">
   <div><h3>Accounts and investments</h3>
    {!accounts.length&&<p className="empty-note">No accounts or investments yet.</p>}
    {accounts.map(r=>{
     const native=(v:string)=>displayMoney(v,r.currency,data.currencies.find(c=>c.code===r.currency)!.decimals);
     return <a key={r.id} href={["claim","debt","ipo_carry"].includes(r.type)?"/workspace?book="+book.id+"&tab="+(r.type==="ipo_carry"?"deals":"loans"):accountUrl(book.id,groupFor(r,data),r.id)} className="balance-account">
      {r.type==="bank"?<Landmark/>:<Layers/>}
      <span><strong>{r.name}</strong>
       <small>{[r.type==="physical"?data.categoryNames.commodities:r.type==="ipo_carry"?"Opening IPO":r.type==="claim"?"Receivable":r.type==="debt"?"Borrowing":r.type,r.holder_name&&"Held by "+r.holder_name,r.quantity!==null&&r.quantity+" "+(r.quantity_unit??"units"),
        r.cost!==null&&"Cost "+money(book,r.cost),r.valued&&"Valued "+day(r.valued),r.estimated&&"Estimated"].filter(Boolean).join(" · ")}</small>
       {r.currency!==book.currency&&<>
        {r.native_balance!==null&&<small>Recorded balance {native(r.native_balance)}</small>}
        {r.statement_native!==null&&<small>Statement {native(r.statement_native)} at {r.statement_rate} {book.currency} per {r.currency}</small>}
       </>}
      </span><b>{money(book,r.amount_minor)}</b><ChevronRight size={16}/>
     </a>;
    })}
   </div>
   <div className="position-list"><h3>Reserves and obligations</h3>
    <dl>{([["Reserved cash","reserved"],["Held for others","held_for_others"],["Loans outstanding · our share","lent_out"],["Blocked in IPOs","blocked"],["Owed to this book","owed_to_us"],["Owed by this book","owed_by_us"]] as const).map(([label,k])=>
     <div key={k}><dt>{label}</dt><dd>{money(book,totals[k])}</dd></div>)}</dl>
   </div>
  </div>
 </section>;
}

function FinanceActivity({data,rows,go}:{data:BookData;rows:Holding[];go:Navigate}){
 const {book,performance:p}=data;
 if(!p)return null;
 return <div className="overview-pair">
  {(["loans","deal"] as const).map(type=>{
   const loan=type==="loans";
   const sections=rows.filter(r=>r.type===type);
   return <section className="panel finance-activity" key={type}>
    <div className="overview-heading">
     <h2>{loan?<><HandCoins/>Loan activity</>:<><Flag/>IPO activity</>}</h2>
     <button className="jump" onClick={()=>go(loan?"loans":"deals")}>{loan?"View loans":"IPOs"}<ArrowUpRight size={16}/></button>
    </div>
    <dl className="figures">{loan?<><div><dt>Linked borrowers</dt><dd>{p.linked_loans} of {p.loan_count} loans</dd></div>
     <div><dt>Overdue loans</dt><dd className={p.overdue?"loss":""}>{p.overdue}</dd></div>
     <div><dt>Interest received</dt><dd>{money(book,data.totals.interest)}</dd></div>
     <div><dt>Net written off</dt><dd>{money(book,p.written_off)}</dd></div></>:<>
     <div><dt>Open rounds</dt><dd>{data.rounds.filter(r=>r.status==="open").length}</dd></div>
     <div><dt>Awaiting settlement</dt><dd>{data.rounds.filter(r=>r.status==="finalised").length}</dd></div>
    </>}</dl>
    {sections.map(r=><div key={r.id} className="position-list"><h3>{r.name}</h3><dl>
     <div><dt>{loan?"Principal advanced":"Cash sent"}</dt><dd>{money(book,r.deposited)}</dd></div>
     <div><dt>{loan?"Principal outstanding":"Blocked or allotted"}</dt><dd>{money(book,r.amount_minor)}</dd></div>
     <div><dt>{loan?"Net income":"Allocated result"}</dt><dd className={tone(BigInt(r.profit??"0"))}>{money(book,r.profit??"0")}</dd></div>
    </dl></div>)}
   </section>;
  })}
 </div>;
}

type CapitalChange={id:string;day:string;account:string;amount:string;balance:string;reversal:boolean;note:string|null;reason:string|null};
function CapitalHistory({data,member,revision}:{data:BookData;member:Member;revision:number}){
 const {book}=data;
 const history=useRows<CapitalChange>("books/"+book.id+"/capital-history?member="+member.id,revision);
 if(history.error)return <p role="alert">{history.error}</p>;
 if(!history.path)return <p role="status">Loading capital history…</p>;
 if(!history.rows.length)return <p>No capital changes recorded yet.</p>;
 return <>
  <div className="capital-total">Current capital <strong>{money(book,history.rows[0].balance)}</strong></div>
  <ol className="capital-history">{history.rows.map(row=>{
   const amount=BigInt(row.amount);
   const labels:Record<string,string>={
    capital_contribution:"Contribution",capital_withdrawal:"Withdrawal",capital_payout:"Profit payout",
    capital_allocation:(row.reversal?-amount:amount)<0n?"Loss allocation":"Profit allocation"
   };
   return <li key={row.id+row.account}>
    <div><strong>{row.reversal?"Reversal · ":""}{labels[row.account]??"Capital change"}</strong>
     <small>{day(row.day)}</small>
     {(row.reason||row.note)&&<small>{row.reason||row.note}</small>}
    </div>
    <div><strong className={tone(amount)}>{amount>0n?"+":""}{money(book,amount)}</strong>
     <small>Balance {money(book,row.balance)}</small>
    </div>
   </li>;
  })}</ol>
 </>;
}

function PartnerCapital({data,revision}:Pick<Props,"data"|"revision">){
 const members=useRows<Member>("books/"+data.book.id+"/member-balances",revision);
 const rows=useOrder(data.book.id+":members",members.rows);
 return <section className="panel partner-capital"><div className="overview-heading"><h2><UsersRound/>Partner capital</h2>
  <Rearrange list={data.book.id+":members"} title="partners" items={rows}/></div>
  {members.error&&<p role="alert">{members.error}</p>}
  <div className="overview-pair">{rows.map((m,i)=><article key={m.id}>
   <div className="member-name"><span className={"color"+i%4}>{initials(m.name)}</span>
    <div><h3>{m.name}</h3>{m.contribution_share!==null&&<small>{m.contribution_share}% of {data.hasPosition?"opening and new contributions":"original contributions"}</small>}</div>
    <b>Capital · {money(data.book,m.capital)}</b>
   </div>
   <dl className="position-list">
    <div><dt>Contributions including retained earnings</dt><dd>{money(data.book,BigInt(m.contributed)+BigInt(m.allocated)-BigInt(m.paid_out))}</dd></div>
    {([[data.hasPosition?"Opening capital + new contributions":"Original contributions","contributed"],["Withdrawn","withdrawn"],["Allocated profit","allocated"],["Paid out","paid_out"],["Reimbursements due","owed"]] as const).map(([label,k])=>
    <div key={k}><dt>{label}</dt><dd>{money(data.book,m[k])}</dd></div>)}</dl>
   <Modal label={m.name+" · Capital history"} trigger={<><History size={16}/>View capital history<ChevronRight size={16}/></>}>
    {()=><CapitalHistory data={data} member={m} revision={revision}/>}
   </Modal>
  </article>)}</div>
 </section>;
}

export function BookOverview({data,home,revision,go,done}:Props){
 const {book,totals}=data;
 const holdings=useRows<Holding>("books/"+book.id+"/holdings",revision);
 const rows=useOrder(book.id+":sections",holdings.rows);
 const blocks=useOrder(book.id+":overview",[
  {id:"metrics",name:"Cash and profit",content:<div className="overview-metrics">
   {([["Free cash","free_cash"],["Realised profit","realised"],["Unrealised gain or loss","unrealised"]] as const).map(([label,k])=>
    <TimelineLink key={k} book={book.id} filters={{metric:k}}><span>{label}<ArrowUpRight size={17}/></span>
     <strong className={k==="free_cash"?"":tone(BigInt(totals[k]))}>{money(book,totals[k])}</strong>
    </TimelineLink>)}
  </div>},
  {id:"performance",name:"Performance and book activity",content:<div className="overview-columns">
   <Performance data={data}/>
   <Activity data={data} home={home} go={go}/>
  </div>},
  {id:"targets",name:"Savings goals",content:<Targets data={data} done={done}/>},
  {id:"balances",name:"Where the money is",content:holdings.error?<p role="alert">{holdings.error}</p>:
   !holdings.path?<p role="status">Loading balances…</p>:<Balances data={data} rows={rows} go={go}/>},
  {id:"activity",name:"Loan and IPO activity",content:holdings.path&&!holdings.error&&<FinanceActivity data={data} rows={rows} go={go}/>},
  ...(book.kind==="partnership"?[{id:"capital",name:"Partner capital",content:<PartnerCapital data={data} revision={revision}/>}]:[])
 ]);
 return <div className="book-overview">
  <div className="book-shortcuts">
   {book.writable&&<button className="primary" onClick={()=>go("add")}><Plus/>Add entry</button>}
   <Rearrange title="overview" list={book.id+":overview"} items={blocks}/>
   <button onClick={()=>go("timeline")}><History/>Timeline</button>
   <button onClick={()=>go("setup")}><Settings/>Setup</button>
  </div>
  {blocks.map(block=><Fragment key={block.id}>{block.content}</Fragment>)}
 </div>;
}

"use client";
import {useEffect,useState} from "react";
import {CalendarDays,Landmark,HandCoins,UsersRound,Plus,Trash2,CheckCircle2} from "lucide-react";
import {calculatePosition,financialStart,investments,kinds,type Position,type Row,type Kind} from "@/domain/money/position";
import {api} from "./http";
import {DateInput} from "./date-input";
import {decimalAmount} from "@/domain/money/format";
import {Entry} from "./entry";
import {Modal,day,money} from "./ledger-view";
import {SubmitForm} from "./forms";
import {PositionReview,PositionTotals} from "./position-review";
import {useRows} from "./book-panels";
import type {BookData} from "./types";
import type {Holding} from "./holdings";

type State={today:string;status:"empty"|"draft"|"occupied"|"posted"|"needs_approval";occupied:boolean;version:string|null;position?:Position;previous?:Position};
const groups:{title:string;icon:typeof Landmark;description:string;options:Kind[]}[]=[
 {title:"Capital",icon:UsersRound,description:"Enter cash originally contributed, less withdrawals. Include only previously distributed profit that stayed invested. Use a minus sign for retained losses.",options:["capital"]},
 {title:"Cash and investments",icon:Landmark,description:"Use the balances on your start date. Exclude money on hold or blocked in an IPO from available bank cash.",options:["bank","hold","india","us","commodity","other","ipo"]},
 {title:"Loans and other balances",icon:HandCoins,description:"Enter only what remains unpaid. Opening loans do not change bank cash. Add any unpaid earlier interest separately as a receivable or an amount owed.",options:["loan","debt","claim","payable"]}
];
function blank(data:BookData,today:string):Position{
 return {date:today,rows:data.members.filter(m=>m.role!=="viewer").map(m=>({kind:"capital",member:m.id,name:m.name,amount:""}))};
}
function BalanceFields({data,row,index,date,change,remove}:{data:BookData;row:Row;index:number;date:string;change:(patch:Partial<Row>)=>void;remove:()=>void}){
 const {kind}=row,investment=investments.includes(kind),capital=kind==="capital",loan=kind==="loan",borrowing=kind==="debt";
 const currency=row.currency||data.book.currency;
 function field(key:keyof Row,label:string,numeric=false,placeholder=""){
  return <label>{label}<input name={key+"-"+index} inputMode={numeric?"decimal":"text"} maxLength={numeric?40:key==="note"?400:80}
   placeholder={placeholder} value={String(row[key]??"")} onChange={e=>change({[key]:e.target.value})}/></label>;
 }
 return <article className="position-item">
  <div className="overview-heading"><h3>{capital?row.name:kinds[kind]}</h3>
   {(!capital||!data.members.some(m=>m.id===row.member&&m.role!=="viewer"))&&<button type="button" onClick={remove}><Trash2 size={15}/>Remove</button>}
  </div>
  <div className="formgrid">
   {!capital&&kind!=="payable"&&field("name",loan?"Borrower":borrowing?"Lender":kind==="ipo"?"IPO name":kind==="claim"?"Who owes you":investment?"Account or asset name":"Account name")}
   {(loan||kind==="payable")&&<label>{loan?"Managed by":"Owed to"}<select value={row.member??""} onChange={e=>change({member:e.target.value})}>{data.members.filter(m=>m.role!=="viewer").map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
   {investment&&field("cost","Original cost in "+data.book.currency,true)}
   {investment&&<label>Statement currency<select value={currency} onChange={e=>change({currency:e.target.value,rate:"",amount:""})}>{data.currencies.map(c=><option key={c.code}>{c.code}</option>)}</select></label>}
   {field("amount",(capital?"Original contributions":investment?"Current value":loan||borrowing?"Outstanding principal":"Balance")+" ("+currency+")",true)}
   {currency!==data.book.currency&&field("rate",data.book.currency+" per 1 "+currency,true)}
   {capital&&<>{field("withdrawn","Capital withdrawn",true,"0")}{field("retained","Retained profit or loss",true,"0")}</>}
   {(investment||kind==="bank")&&field("holder","Account holder",false,kind==="bank"?"Match the IPO applicant’s name":"Optional")}
   {kind==="commodity"&&<>{field("quantity","Quantity",true,"Optional")}{field("unit","Unit",false,"e.g. grams")}</>}
   {kind==="ipo"&&<small>Carry forward your share at cost. Settle it under IPOs when the proceeds arrive.</small>}
   {(loan||borrowing)&&<>
    <label>Original loan date<DateInput name={"original"+index} defaultValue={row.original} max={date} onValue={original=>change({original})}/></label>
    <label>Due date<DateInput name={"due"+index} defaultValue={row.due} min={row.original} onValue={due=>change({due})}/></label>
    {loan&&<>{field("interest","Interest rate (%)",true,"0")}<label>Interest basis<select value={row.basis||"percent_month"} onChange={e=>change({basis:e.target.value as Row["basis"]})}><option value="percent_month">Monthly</option><option value="percent_year">Yearly</option></select></label>
    <small>Interest starts on the tracking date. Overdue principal carries forward without reconstructing earlier instalments.</small></>}
   </>}
   {field("note","Note",false,"Optional")}
   <label className="check"><input type="checkbox" checked={!!row.estimated} onChange={e=>change({estimated:e.target.checked})}/>Estimated balance</label>
  </div>
 </article>;
}
export function StartingPosition({data}:{data:BookData}){
 const {book}=data,path="books/"+book.id+"/position",root="/workspace?book="+book.id+"&tab=";
 const [state,setState]=useState<State>(),[edit,setEdit]=useState<Position>(),[review,setReview]=useState(false);
 const [carry,setCarry]=useState(false);
 const [revision,setRevision]=useState(0);
 const [message,setMessage]=useState(""),[busy,setBusy]=useState(false),[mode,setMode]=useState("today");
 const members=data.members.filter(m=>m.role!=="viewer");
 useEffect(()=>{
  let live=true;
  api<State>(path).then(s=>{
   if(!live)return;
   setState(s);
   const initial=blank(data,s.today);
   const saved=s.position;
   if(saved&&s.status==="draft")saved.rows.push(...initial.rows.filter(m=>!saved.rows.some(r=>r.kind==="capital"&&r.member===m.member)));
   setEdit(saved??initial);
   if(saved)setMode("custom");
  }).catch(e=>{if(live)setMessage(e.message);});
  return ()=>{live=false;};
 },[path]);
 if(!state||!edit)return <p role="status">{message||"Loading balances…"}</p>;
 const history=<p>Have older records? <a href={root+"setup"}>Import a spreadsheet in Setup</a>. Rows before the start date stay in history and do not change balances.</p>;
 const home=root+(book.kind==="personal"?"personal":"home");
 if(state.status==="posted"||state.status==="needs_approval")return <section className="panel">
  {state.status==="needs_approval"?<p className="alert">Awaiting approval or recording. <a href={root+"approvals"}>Open approvals</a></p>:<p><a href={home}>Return to {book.name}</a></p>}
  <PositionReview data={data} position={edit}/>{history}</section>;
 if(state.occupied)return <section className="panel"><h2>This book already has activity</h2>
  <p>Starting balances can only be set up in an empty ledger. This prevents existing transactions from being counted twice.</p>
  {book.kind==="partnership"?<a className="button primary" href="/workspace?tab=partnerships">Create a separate partnership</a>:<p>For a clean personal ledger, use a fresh local workspace.</p>}
  {state.position&&<><h3>Unposted draft</h3><PositionReview data={data} position={edit}/></>}{history}</section>;
 if(book.role!=="admin"||!book.writable)return <section className="panel">An administrator can prepare the starting position. Submitted balances appear in Approvals.</section>;
 const result=calculatePosition(edit,{...book,today:state.today,currencies:data.currencies,members});
 function update(next:Position){setEdit(next);setMessage("");}
 async function send(action:"clear"|"submit"|"save"){
  if(busy||!edit||!state)return;
  if(action==="clear"&&!window.confirm("Clear these opening balances and the saved draft? Posted records will stay unchanged."))return;
  setBusy(true);setMessage("");
  try{
   const response=await api<State>(path,{action,version:state.version,position:{...edit,
    acknowledgedDifference:action==="submit"&&carry?result.difference:undefined}});
   if(action==="submit"){location.assign(response.status==="posted"?home:root+"approvals");return;}
   setState({...state,...response,previous:undefined});
   if(action==="clear"){setMode("today");setEdit(blank(data,state.today));}
   setMessage(action==="save"?"Draft saved. No balances have changed.":"Draft cleared.");
  }catch(e){setMessage((e as Error).message);}
  finally{setBusy(false);}
 }
 if(review)return <section className="panel"><PositionReview data={data} position={edit}/>
  {result.difference!=="0"&&<label className="check"><input type="checkbox" checked={carry} onChange={e=>setCarry(e.target.checked)}/>Carry the {money(book,BigInt(result.difference)<0n?-BigInt(result.difference):result.difference)} difference as unresolved and continue tracking.</label>}
  <p>Recording locks this starting position. {members.length>1?"The other members must approve it before an admin records it.":"This will post the balances immediately."}</p>
  <div className="actions"><button disabled={busy} onClick={()=>{setReview(false);setMessage("");}}>Edit balances</button><button className="primary" disabled={busy||result.difference!=="0"&&!carry} onClick={()=>send("submit")}>{members.length>1?"Request approval":"Record starting position"}</button></div><p role="alert">{message}</p></section>;
 return <form className="opening-form" onSubmit={e=>{e.preventDefault();setCarry(false);setReview(true);setMessage("");window.scrollTo(0,0);}}>
  <fieldset disabled={busy} key={revision}>
   <section className="panel">
    <h2><CalendarDays/> Start tracking {book.name}</h2>
    <p>Enter balances after your last profit distribution, before the first new transaction. You can save a draft and finish later.</p>
    {state.previous&&<button type="button" onClick={()=>{
     if(!window.confirm("Replace the form with the last declined or cancelled proposal?"))return;
     const previous=state.previous!;
     setRevision(v=>v+1);setMode("custom");update({...previous,rows:[...previous.rows,...blank(data,state.today).rows.filter(m=>!previous.rows.some(r=>r.kind==="capital"&&r.member===m.member))]});
     setState({...state,previous:undefined});
    }}>Reuse previous proposal</button>}
    <div className="formgrid"><label>Start tracking from<select value={mode} onChange={e=>{
     const choice=e.target.value;setMode(choice);update({...edit,date:choice==="today"?state.today:choice==="fy"?financialStart(state.today):edit.date});
    }}><option value="today">Today</option><option value="fy">Start of financial year · 1 April</option><option value="custom">Custom date</option></select></label>
    {mode==="custom"?<label>Tracking date<DateInput required max={state.today} name="start" defaultValue={edit.date} onValue={date=>update({...edit,date})}/></label>:<p>{day(edit.date)} · {book.currency}</p>}</div>
    {book.kind==="partnership"&&<p>Include everyone who has capital here. Save your draft before <a href={root+"setup"}>inviting a partner</a>. After they join, reopen this page to add their figures.</p>}
   </section>
   {groups.map(({title,icon:Icon,description,options})=><section className="panel" key={title}>
    <h2><Icon/> {title}</h2><p>{description}</p>
    {options.includes("bank")&&<p>Original investment costs stay in your records. The opening market value becomes the new basis for gains and losses.</p>}
    {edit.rows.map((row,i)=>options.includes(row.kind)&&<BalanceFields key={i+"-"+row.kind} row={row} index={i} data={data} date={edit.date}
     change={patch=>update({...edit,rows:edit.rows.map((r,j)=>i===j?{...r,...patch}:r)})}
     remove={()=>{setRevision(v=>v+1);update({...edit,rows:edit.rows.filter((_,j)=>j!==i)});}}/>)}
    {!options.includes("capital")&&<div className="actions">{options.filter(k=>k!=="payable"||book.kind==="partnership").map(kind=>
     <button type="button" key={kind} onClick={()=>update({...edit,rows:[...edit.rows,{kind,name:"",amount:"",...(["loan","payable"].includes(kind)?{member:book.member_id}:{})}]})}><Plus size={15}/>{kinds[kind]}</button>)}</div>}
   </section>)}
   <section className="panel"><h2><CheckCircle2/> Balance check</h2><PositionTotals result={result} data={data}/>
    {result.errors.length>0&&<p>{result.errors[0]}</p>}
    <div className="actions"><button type="button" onClick={()=>send("save")}>Save draft</button><button type="button" onClick={()=>send("clear")}>Clear draft</button>
     <button className="primary" disabled={!!result.errors.length}>Review balances</button></div>
    {message&&<p role="status" className="alert">{message}</p>}
    {history}
   </section>
  </fieldset>
 </form>;
}

export function Obligations({data,revision,done,ipo=false}:{data:BookData;revision:number;done:()=>void;ipo?:boolean}){
 const root="books/"+data.book.id;
 const balances=useRows<Holding>(root+"/holdings",revision);
 const rows=balances.rows.filter(r=>ipo?r.type==="ipo_carry":["claim","debt"].includes(r.type));
 if(ipo&&!rows.length)return null;
 return <section className="panel"><div className="overview-heading"><h2>{ipo?"Opening IPO balances":"Borrowings and receivables"}</h2>
  {!ipo&&data.book.writable&&<Modal label="Add lender">{close=><SubmitForm button="Save lender" submit={async d=>{await api(root+"/sections",{type:"debt",name:d.name});done();close();}}><label>Lender name<input name="name" required maxLength={80}/></label></SubmitForm>}</Modal>}</div>
  {balances.error&&<p role="alert">{balances.error}</p>}
  {!rows.length&&<p>Add a lender to record money you borrow. For an existing loan, enter only the outstanding balance in Starting position.</p>}
  {rows.map(r=><details key={r.id}><summary>{r.name} · {r.type==="debt"?"Owed":"Receivable"} {money(data.book,r.type==="debt"?-BigInt(r.amount_minor):r.amount_minor)}</summary>
   {data.book.writable&&(r.type==="debt"?["debt.draw","debt.repay"]:ipo?["ipo.collect"]:["claim.collect"]).map(type=>
    <details key={type}><summary>{{"debt.draw":"Borrow more","debt.repay":"Repay","claim.collect":"Collect","ipo.collect":"Settle IPO"}[type]}</summary>
     <Entry data={data} locked initial={type} preset={{[ipo?"ipoCarry":r.type]:r.id}} done={done}/>
    </details>)}
  </details>)}
 </section>;
}

export function OpeningDifference({data,done}:{data:BookData;done:()=>void}){
 const {book}=data,gap=BigInt(data.totals.opening_difference);
 if(!gap||!book.start_date)return null;
 const magnitude=gap<0n?-gap:gap;
 return <section className="panel">
  <h2>Opening difference · {money(book,magnitude)}</h2>
  <p>Opening net value is {gap<0n?"below":"above"} capital. You can continue recording activity. Resolve the gap before the next profit split.</p>
  <p>If a balance was missing, record just the missing amount using the appropriate opening action in <a href={"/workspace?tab=add&book="+book.id}>Add entry</a>.</p>
  {book.writable&&<details><summary>Classify confirmed prior {gap<0n?"loss":"profit"}</summary>
   <p>This changes profit available for splitting. Only use it for profit or loss you have confirmed and have yet to share.</p>
   <Entry key={String(gap)} locked initial="setup.classify_difference" data={data} preset={{occurredOn:book.start_date,direction:gap<0n?"loss":"profit",amountMinor:decimalAmount(String(magnitude),book.decimals)}} done={done}/>
  </details>}
 </section>;
}

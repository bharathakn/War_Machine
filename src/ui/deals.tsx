"use client";
import {Obligations} from "./starting-position";
import {EditCategory} from "./category-name";
import {Rearrange} from "./list-order";
import {DownloadReport} from "./download-report";
import {RecordActions} from "./record-actions";
import {DateInput} from "./date-input";
import {useState} from "react";
import {UsersRound,Flag,Trash2,Undo2} from "lucide-react";
import type {BookData,HomeData} from "./types";
import {SubmitForm} from "./forms";
import {Entry} from "./entry";
import {Linked} from "./linked";
import {api} from "./http";
import {displayMoney,toMinor,decimalAmount} from "@/domain/money/format";
import {Crumbs,Summary,Forward,Modal,day,money} from "./ledger-view";

type Props={data:BookData;done:()=>void};
type Round=BookData["rounds"][number];

type Account=BookData["accounts"][number];
function ArchiveItem({data,item,restore=false,done}:Props&{item:Round|Account;restore?:boolean}){
 const round="ipo_name" in item;
 const shared=!round&&data.book.kind==="partnership"&&data.sides.some(s=>s.id===item.responsible_side_id&&s.is_self);
 const label=(restore?"Restore ":"Delete ")+(round?"deal":"account");
 const name=round?item.ipo_name+" · "+day(item.opened_on):item.name+" · "+item.holder_name;
 const path="books/"+data.book.id+"/"+(round?"deal-rounds":"deal-accounts")+"/"+item.id+"/"+(restore?"restore":"archive");
 return <div className={restore?"ipo-restore":"ipo-delete"}>
  <Modal label={label} trigger={<>{restore?<Undo2 size={17}/>:<Trash2 size={17}/>} {label}</>}>
   {close=><SubmitForm button={label} submit={async()=>{
    await api(path,{deal:item.deal_id,...(round?{events:item.events}:{})});
    close();done();
   }}>
    <strong>{name}</strong>
    <p>{round?(item.events?
     (restore?"Restoring this deal reapplies all its entries, including profit shares and settlements, on their original dates.":"Deleting this deal undoes its bank entries, applications, shares, sales, fees, profit shares and settlements on their original dates. The history stays in Timeline."):
     (restore?"This deal will return to the IPO list.":"This removes the deal from the IPO list. No entries have been posted.")):
     shared?(restore?"Restore this account for all IPO partnerships in "+data.book.name+"?":
       "This removes the account from new applications across all IPO partnerships in "+data.book.name+". Existing applications stay in their deal history."):
     (restore?"This account will be available for new applications again.":"This removes the account from new applications in this partnership. Existing applications stay in the deal history.")}</p>
    {round&&item.events>0&&<strong>Net change to bank and cash · {money(data.book,BigInt(item.cash_minor)*(restore?1n:-1n))}</strong>}
    {!restore&&<small>You can restore it under Deleted items in this partnership.</small>}
    <div><button type="button" onClick={close}>Cancel</button></div>
   </SubmitForm>}
  </Modal>
 </div>;
}

function NewPartnership({data,done}:Props){
 return <Modal label="Create partnership">{close=><PartnerForm data={data} done={()=>{close();done();}}/>}</Modal>;
}

function PartnerForm({data,done}:Props){
 const sections=data.sections.filter(s=>s.type==="deal");
 const [section,selectSection]=useState(sections[0]?.id??"");
 return <SubmitForm button="Create partnership" submit={async fields=>{
   const partners=Object.keys(fields).filter(k=>k.startsWith("existing-")).map(k=>k.slice(9));
   const names=[fields.partner,...fields.others.split("\n")].map(n=>n.trim()).filter(Boolean);
   if(!partners.length&&!names.length)throw new Error("Enter a partner’s name or select an existing contact.");
   if(partners.length+names.length>19)throw new Error("Choose up to 19 partners.");
   const shares=fields.ratios.trim()?fields.ratios.split(",").map(v=>Number(toMinor(v.trim(),4))):undefined;
   if(shares&&(shares.length!==1+partners.length+names.length||shares.some(n=>n<0)||shares.reduce((a,b)=>a+b,0)!==1000000))
    throw new Error("Enter one percentage per side totalling 100, or leave the field blank for equal shares.");
   const name=fields.title.trim()||names[0]||data.parties.find(p=>p.id===partners[0])?.name;
   if(!name)throw new Error("Select a current contact or enter a partner’s name.");
   if(data.deals.some(d=>d.name.toLowerCase()===name.toLowerCase()))throw new Error("This IPO partnership already exists. Open its card or choose a different partnership name in More options.");
   await api("books/"+data.book.id+"/deals",{name,parties:partners,newParties:names,shares,
    ...(fields.section?{section:fields.section}:{newSection:fields.sectionName.trim()||"IPOs"})});
   done();
  }}>
   <label>Partner name<input name="partner" maxLength={80} placeholder="Enter a person or group name"/></label>
   <small>{data.book.name} and your partner will share profits equally by default.</small>
   <details className="ipo-options"><summary>More options</summary>
    {data.parties.length>0&&<fieldset><legend>Use existing contacts</legend>
     {data.parties.map(p=><label className="check" key={p.id}><input type="checkbox" name={"existing-"+p.id}/>{p.name}</label>)}
    </fieldset>}
    <label>Additional partners<textarea name="others" placeholder="One name per line"/></label>
    <label>Partnership name<input name="title" maxLength={80} placeholder="Defaults to the partner name"/></label>
    <label>Share percentages<input name="ratios" placeholder="50, 50"/>
     <small>Enter shares for {data.book.name}, selected contacts in list order, then new names in order.</small></label>
    {sections.length>0&&<label>IPO section<select name="section" value={section} onChange={e=>selectSection(e.target.value)}>
     {sections.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}<option value="">New section</option>
    </select></label>}
    {!section&&<label>Name for a new section<input name="sectionName" maxLength={80} placeholder="IPOs"/></label>}
   </details>
  </SubmitForm>;
}

function ipoProfits(data:BookData){
 const amounts=new Map<string,bigint>();
 const rounds=new Set(data.rounds.map(r=>r.id));
 for(const result of data.outcomes){
  if(!rounds.has(result.round_id))continue;
  amounts.set(result.side_id,(amounts.get(result.side_id)??0n)+BigInt(result.share_minor));
 }
 const sides=data.sides.map(s=>({deal:s.deal_id,name:s.is_self?data.book.name:s.name,ours:s.is_self,amount:amounts.get(s.id)??0n}));
 const total=sides.reduce((sum,s)=>sum+s.amount,0n);
 const ours=sides.reduce((sum,s)=>s.ours?sum+s.amount:sum,0n);
 return {sides,total,ours};
}
function ipoAmount(book:BookData["book"],n:bigint){return (n>0n?"+":"")+money(book,n);}
function IpoDashboard({data,home,done,base}:Props&{home:HomeData;base:string}){
 const profit=ipoProfits(data);
 return <>
  <div className="book-title"><h1>{data.categoryNames.ipo}</h1><EditCategory data={data} done={done} id="ipo"/><DownloadReport book={data.book.id} report="ipo"/></div>
  <div className="ipo-profits"><Summary items={[
   ["IPO partnerships",String(data.deals.length)],["Net profit or loss",ipoAmount(data.book,profit.total)],
   ["Our finalised share",ipoAmount(data.book,profit.ours)],["Partners’ finalised share",ipoAmount(data.book,profit.total-profit.ours)]
  ]}/></div>
  <p className="muted">Blocked and allotted at cost · {money(data.book,data.totals.blocked)}</p>
  <div className="section-bar"><h2>My IPO partnerships</h2>
   <Rearrange title="My IPO partnerships" list={data.book.id+":deals"} items={data.deals}/>
   {data.book.writable&&<NewPartnership data={data} done={done}/>}
  </div>
  {!data.deals.length&&<div className="panel ipo-empty"><UsersRound size={38}/>
   <h3>No IPO partnerships yet</h3>
   {data.book.writable&&<p>Create a partnership with a person or group to start tracking IPOs together.</p>}
  </div>}
  <div className="ledger-grid ipo-cards">
   {data.deals.map((d,i)=>{
    const count=data.rounds.filter(r=>r.deal_id===d.id).length;
    const shares=profit.sides.filter(s=>s.deal===d.id);
    const own=data.sides.find(s=>s.deal_id===d.id&&s.is_self);
    return <a key={d.id} className="ledger-card" href={base+"&ipo="+d.id}>
     <span className={"symbol color"+i%4}><UsersRound/></span>
     <span className="card-text"><b>{d.name}</b><small>{d.mirror?"Linked copy · ":""}{count} IPO {count===1?"deal":"deals"}{own&&" · Our share "+own.share_ppm/10000+"%"}</small><small>{shares.map(s=>s.name+" "+ipoAmount(data.book,s.amount)).join(" · ")}</small></span>
     <Forward/>
    </a>;
   })}
  </div>
  {home.deals.length>0&&<><h2>Shared with me</h2><div className="ledger-grid">
   {home.deals.map(d=><a key={d.id} className="ledger-card" href={base+"&ipo=shared-"+d.id}>
    <span className="symbol"><UsersRound/></span><span className="card-text"><b>{d.name}</b><small>{d.currency}</small></span><Forward/>
   </a>)}
  </div></>}
  {(home.links.length>0||data.deals.some(d=>d.mirror)||home.summary.attention.some(a=>a.book_id===data.book.id&&a.kind==="dealOffer"))&&
   <a className="button" href={base+"&ipo=copies"}>Copies for my books</a>}
 </>;
}

export function Deals({data,home,ipo,revision,done}:Props&{home:HomeData;ipo?:string;revision:number}){
 const {book}=data;
 const base="/workspace?book="+book.id+"&tab=deals";
 const deal=data.deals.find(d=>d.id===ipo);
 const shared=home.deals.find(d=>"shared-"+d.id===ipo);
 const title=deal?.name??shared?.name??(ipo==="copies"?"Copies for my books":"Partnership unavailable");
 const crumbs:[string,string?][]=[[book.name,"/workspace?book="+book.id+"&tab="+(book.kind==="personal"?"personal":"home")],[data.categoryNames.ipo,ipo?base:undefined]];
 if(ipo)crumbs.push([title]);
 const head=<Crumbs items={crumbs}/>;
 if(!ipo)return <>{head}<IpoDashboard data={data} home={home} done={done} base={base}/><Obligations data={data} done={done} revision={revision} ipo/></>;
 if(ipo==="copies")return <>{head}<h1>{title}</h1><Linked data={data} home={home} done={done} revision={revision}/></>;
 if(shared)return <>{head}<h1>{title}</h1><SharedDeals deals={[shared]}/></>;
 if(!deal)return <>{head}<h1>{title}</h1><a href={base}>Back to {data.categoryNames.ipo}</a></>;
 const scoped={...data,deals:[deal],rounds:data.rounds.filter(r=>r.deal_id===deal.id),
  sides:data.sides.filter(s=>s.deal_id===deal.id),accounts:data.accounts.filter(a=>a.deal_id===deal.id)};
 const root="books/"+book.id+"/";
 const editable=book.writable&&!deal.mirror;
 const deleted=[...data.deletedRounds,...data.deletedAccounts].filter(item=>item.deal_id===deal.id&&item.can_manage);
 const profit=ipoProfits(scoped);
 return <>
  {head}<div className="book-title"><h1>{title}</h1><RecordActions kind="deals" item={deal} data={data} done={done} back={base}/><DownloadReport book={book.id} report="ipo" deal={deal.id}/></div>
  <div className="ipo-profits"><Summary items={[["IPO deals",String(scoped.rounds.length)],["Net profit or loss",ipoAmount(book,profit.total)],
   ...profit.sides.map(s=>[s.name+" · Share",ipoAmount(book,s.amount)] as [string,string])]}/></div>
  <div className="section-bar"><h2>IPO deals</h2>
   <Rearrange title="IPO deals" list={data.book.id+":rounds"} items={scoped.rounds.map(r=>({...r,name:r.ipo_name}))}/>
   {editable&&<Modal label="Add IPO deal">{close=>book.start_date?
    <SubmitForm button="Create deal" submit={async fields=>{
     await api(root+"deal-rounds",{...fields,deal:deal.id});close();done();
    }}>
     <label>IPO name<input name="name" maxLength={80} required/></label>
     <label>Opening date<DateInput name="on" min={book.start_date} required/></label>
    </SubmitForm>:<p>Choose an opening date in <a href={"/workspace?tab=setup&book="+book.id}>Setup</a> before creating an IPO deal.</p>}</Modal>}
  </div>
  {!scoped.rounds.length&&<p className="panel">No IPO deals yet with {deal.name}.</p>}
  {scoped.rounds.map(round=><IpoRound key={round.id} data={scoped} round={round} done={done}/>)}
  <section className="panel ipo-settings">
   <h2>Profit sharing</h2>
   {scoped.sides.map(s=><div key={s.id} className="row"><span>{s.is_self?book.name:s.name}</span><b>{s.share_ppm/10000}%</b></div>)}
   <div className="section-bar"><h2>Application accounts</h2>
   <Rearrange title="Application accounts" list={data.book.id+":accounts"} items={scoped.accounts.map(a=>({id:a.order_id,name:a.name+" · "+a.holder_name}))}/>
    {editable&&<Modal label="Add application account">{close=>
     <SubmitForm button="Add account" submit={async fields=>{
      await api(root+"deal-accounts",{...fields,deal:deal.id});close();done();
     }}>
      <label>Account label<input name="label" maxLength={80} required/></label>
      <label>Holder name<input name="holder" list="ipo-bank-holders" maxLength={80} required/>
       <small>For applications from this book, use the full name on the bank account.</small>
      </label>
      <datalist id="ipo-bank-holders">{[...new Set(data.sections.filter(s=>s.type==="bank"&&s.currency===book.currency&&s.holder_name).map(s=>s.holder_name))]
       .map(holder=><option key={holder} value={holder??""}/>)}</datalist>
      <label>Responsible side<select name="side">{scoped.sides.map(s=><option key={s.id} value={s.id}>{s.is_self?book.name:s.name}</option>)}</select></label>
     </SubmitForm>}</Modal>}
   </div>
   {book.kind==="partnership"&&!deal.mirror&&<p className="muted">Accounts assigned to {book.name} are shared across its IPO partnerships. Accounts assigned to an outside partner stay with that partner.</p>}
   {scoped.accounts.map(a=><div key={a.id} className="row">
    <span><b>{a.name}</b> · {a.holder_name}
     {book.kind==="partnership"&&!deal.mirror&&<small><br/>{scoped.sides.find(s=>s.id===a.responsible_side_id)?.is_self?"Shared in "+book.name:"Assigned to "+scoped.sides.find(s=>s.id===a.responsible_side_id)?.name}</small>}
    </span>
    {editable&&<RecordActions kind="accounts" item={a} data={data} done={done}/>}
    {editable&&a.can_manage&&<ArchiveItem data={data} item={a} done={done}/>}
   </div>)}
   {!scoped.accounts.length&&<p className="muted">No accounts added yet.</p>}
   {editable&&deleted.length>0&&<details className="ipo-deleted">
    <summary>Deleted items ({deleted.length})</summary>
    {deleted.map(item=><div key={item.id} className="row">
     <span>{"ipo_name" in item?"IPO deal · "+item.ipo_name+" · "+day(item.opened_on):"Account · "+item.name+" · "+item.holder_name}</span>
     <ArchiveItem data={data} item={item} restore done={done}/>
    </div>)}
   </details>}
   {deal.mirror&&<a href={base+"&ipo=copies"}>Review linked events</a>}
  </section>
 </>;
}

const openActions=[
 ["deal.transfer","Transfer funds"],["deal.apply","Record application"],["deal.result","Record allotment"],
 ["deal.sale","Sell shares"],["deal.charge","Record charge"],["deal.finalise","Finalise deal"],["deal.cancel","Cancel deal"]
];
function settlement(amount:string,format:(v:string)=>string){
 const due=BigInt(amount);
 return due===0n?"Share settled":(due>0n?"To receive ":"To pay ")+format(String(due>0n?due:-due));
}
function signedShare(amount:string,format:(v:string)=>string){
 return (BigInt(amount)>0n?"+":"")+format(amount);
}
function IpoRound({data,round,done}:Props&{round:Round}){
 const [action,choose]=useState("");
 const {id,status}=round;
 const scoped={...data,rounds:[round],applications:data.applications.filter(a=>a.round_id===id),
  proceeds:data.proceeds.filter(p=>p.round_id===id)};
 const outcomes=data.outcomes.filter(o=>o.round_id===id);
 const own=outcomes.find(o=>o.is_self);
 const fmt=(v:string)=>money(data.book,v);
 const editable=data.book.writable&&!round.mirror;
 const actions=status==="open"?openActions:status==="finalised"?[["deal.settle","Record settlement"]]:[];
 return <details className="ipo-round">
  <summary className="ledger-card">
   <span className="symbol"><Flag/></span>
   <span className="card-text"><b>{round.ipo_name}</b><small>Opened {day(round.opened_on)}{own&&" · Our share "+signedShare(own.share_minor,fmt)}</small></span>
   <span className={"status "+status}>{status}</span><Forward/>
  </summary>
  <div className="loan-details">
   {scoped.applications.map(a=><div className="row" key={a.id}><span>{a.label} · {day(a.applied_on)} · {a.outcome?.replaceAll("_"," ")??"Awaiting allotment"}</span>
    <b>{fmt(a.amount_minor)} applied{a.shares&&" · "+a.shares+" shares at a cost of "+fmt(a.cost_minor!)}</b></div>)}
   {data.transfers.filter(t=>t.round_id===id).map(t=><div className="row" key={t.id}><span>{day(t.moved_on)} · {t.sender} → {t.recipient}</span><b>{fmt(t.amount_minor)} · {t.kind}</b></div>)}
   {scoped.proceeds.map(v=><div className="row" key={v.id}><span>{v.name}</span><b>{v.kind==="sale"&&fmt(v.proceeds_minor)+" · "}Charges {fmt(v.charges_minor)}</b></div>)}
   {outcomes.map((o,i)=><div className="row" key={i}><span>{o.name} · revision {o.revision}</span><b>Share {signedShare(o.share_minor,fmt)} · {settlement(o.remaining_minor,fmt)}</b></div>)}
   {!scoped.applications.length&&!outcomes.length&&!scoped.proceeds.length&&!data.transfers.some(t=>t.round_id===id)&&<p>No activity recorded.</p>}
   {editable&&<div className="actions">{actions.map(([key,label])=>
    <button key={key} aria-expanded={action===key} onClick={()=>choose(action===key?"":key)}>{label}</button>)}
    <RecordActions kind="rounds" item={{...round,name:round.ipo_name}} data={data} done={done}/>
    {round.can_manage&&<ArchiveItem data={data} item={round} done={done}/>}
   </div>}
   {editable&&actions.some(([key])=>key===action)&&(
    action==="deal.apply"&&!scoped.accounts.length?<p>Add an application account below to record an application.</p>:
    <Entry key={action} data={scoped} locked initial={action} preset={{round:id}} done={done}/>)}
   {(status==="finalised"||status==="settled")&&<details><summary>{round.ipo_name} · corrections</summary>
    {data.revisions.filter(v=>v.round_id===id).map(v=><p key={v.id}>Revision {v.revision} · {day(v.day)} · {v.reason}<br/>Gross {fmt(v.old_gross)} → {fmt(v.gross)} · charges {fmt(v.old_fee)} → {fmt(v.fee)}</p>)}
    {editable&&scoped.proceeds.map(v=><details key={v.id}><summary>Correct {v.name} · {fmt(v.kind==="sale"?v.proceeds_minor:v.charges_minor)}</summary>
     <Entry data={scoped} locked initial="deal.revise" preset={{round:id,proceeds:v.id,grossMinor:decimalAmount(v.proceeds_minor,data.book.decimals),feeMinor:decimalAmount(v.charges_minor,data.book.decimals)}} done={done}/>
    </details>)}
   </details>}
  </div>
 </details>;
}

export interface SharedDeal {id:string;name:string;currency:string;sides:{id:string,name:string,mine:boolean,sharePpm:number}[];rounds:{id:string,name:string,status:string,applications:{id:string,account:string,amount:string}[],proceeds:{id:string,kind:string,amount:string,charges:string}[],outcome:{sideId:string,share:string,balance:string}[]}[];transfers:{id:string,kind:string,amount:string,on:string}[]}
export function SharedDeals({deals}:{deals:SharedDeal[]}){
 return <>{deals.map(d=>{
  const money=(n:string)=>displayMoney(n,d.currency,d.currency==="JPY"?0:2);
  const respond=(subject:string)=><SubmitForm button="Send response" submit={p=>api("shared-deals/"+d.id+"/respond",{subject,...p})}><label>Response<select name="decision"><option value="acknowledged">Acknowledge</option><option value="disputed">Dispute</option></select></label><label>Note<input name="note" maxLength={500}/></label></SubmitForm>;
  return <section className="panel" key={d.id}><h2>{d.name}</h2>{d.sides.map(s=><div key={s.id}>{s.name} · {s.sharePpm/10000}%</div>)}{d.rounds.map(r=><details key={r.id}><summary>{r.name} · {r.status}</summary>{r.applications.map(a=><div key={a.id}>{a.account} · {money(a.amount)}</div>)}{r.proceeds.map(p=><details key={p.id}><summary>{p.kind} · {money(p.kind==="sale"?p.amount:p.charges)}</summary>{respond(p.id)}</details>)}{r.outcome.map(o=><p key={o.sideId}>{d.sides.find(s=>s.id===o.sideId)?.name} · share {signedShare(o.share,money)} · {settlement(o.balance,money)}</p>)}{r.outcome.length>0&&respond(r.id)}</details>)}{d.transfers.map(t=><details key={t.id}><summary>{t.on} · {t.kind} · {money(t.amount)}</summary>{respond(t.id)}</details>)}</section>;
 })}</>;
}

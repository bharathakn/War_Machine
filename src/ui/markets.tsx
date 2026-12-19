"use client";
import {DownloadReport} from "./download-report";
import {RecordActions,TransactionActions} from "./record-actions";
import {useState} from "react";
import {ArrowRightLeft,CandlestickChart,Flag,Globe,HandCoins,Landmark,Layers,Pencil,Plus,ChartLine} from "lucide-react";
import type {BookData,NativeDisplay} from "./types";
import type {Holding} from "./holdings";
import {Entry} from "./entry";
import {SubmitForm} from "./forms";
import {api} from "./http";
import {useRows} from "./book-panels";
import {Summary,Crumbs,Modal,Forward,money,day} from "./ledger-view";
import {NativeDetails} from "./native-currency";

function Gold(){
 return <svg viewBox="0 0 64 48" fill="none" stroke="currentColor" strokeLinejoin="round" aria-hidden="true">
  <path strokeWidth="3.4" d="M17 20L23 5H41L47 20ZM1 42L7 27H25L31 42ZM33 42L39 27H57L63 42Z"/>
 </svg>;
}
const presets=[
 {id:"ipo",name:"IPOs",icon:Flag,type:"deal"},
 {id:"india",name:"Indian Stock Market",icon:CandlestickChart,type:"investment"},
 {id:"us",name:"US Stock Market",icon:Globe,type:"investment"},
 {id:"commodities",name:"Commodities",icon:Gold,type:"physical"},
 {id:"loans",name:"Loans",icon:HandCoins,type:"loans"},
 {id:"cash",name:"Cash & Bank",icon:Landmark,type:"bank"}
];
const extra=[
 {id:"other",name:"Other investments",type:"other",icon:Layers},
 {id:"hold",name:"Money on hold",type:"hold",icon:Layers}
];
type Category=typeof presets[number];
function groupFor(row:Holding,data:BookData){
 if(row.type==="investment"||row.type==="other"){
  const heading=data.headings.find(h=>h.id===row.heading_id);
  const label=(heading?.name??"")+" "+row.name;
  const market=presets.find(p=>p.type==="investment"&&p.name.toLowerCase()===heading?.name.toLowerCase());
  if(market)return market.id;
  if(heading&&!/^stocks?$/i.test(heading.name))return heading.id;
  if(/\b(us|usa|u\.s\.) stocks?\b/i.test(label))return "us";
  if(/\bindian stocks?\b/i.test(label))return "india";
  return heading?.id??"other";
 }
 return [...presets,...extra].find(c=>c.type===row.type)?.id??"other";
}
function sum(rows:Holding[],key:"deposited"|"withdrawn"|"amount_minor"){
 return rows.reduce((n,r)=>n+BigInt(r[key]),0n);
}
function accountUrl(book:string,category:string,section?:string){
 const query=new URLSearchParams({book,tab:"market",category});
 if(section)query.set("section",section);
 return "/workspace?"+query;
}
type Props={data:BookData;revision:number;done:()=>void;category?:string;section?:string};
export function Markets({data,revision,done,category,section}:Props){
 const {book,headings}=data;
 const root="books/"+book.id;
 const page=useRows<Holding>(root+"/holdings",revision);
 const grouped=Map.groupBy(page.rows,row=>groupFor(row,data));
 const custom=headings.filter(h=>!presets.some(c=>c.type==="investment"&&c.name.toLowerCase()===h.name.toLowerCase())
  &&(grouped.has(h.id)||!page.rows.some(row=>row.heading_id===h.id)))
  .map(h=>({...h,type:"investment",icon:Layers}));
 const groups=[...presets,...custom,...extra.filter(g=>grouped.has(g.id))];
 const current=groups.find(g=>g.id===category);
 const parent="/workspace?tab="+(book.kind==="personal"?"personal":"home")+"&book="+book.id;
 if(page.error)return <p role="alert">{page.error}</p>;
 if(!page.path)return <p role="status">Loading investments…</p>;
 if(!category)return <>
  <div className="section-bar"><h2>Investment categories</h2>
   {book.writable&&<Modal label="Add category">{close=><SubmitForm button="Save category" submit={async fields=>{
    if([...groups,...extra].some(g=>g.name.toLowerCase()===fields.name.trim().toLowerCase()))throw new Error("Choose a different category name.");
    await api(root+"/headings",fields);close();done();
   }}><label>Category name<input name="name" required maxLength={60}/></label></SubmitForm>}</Modal>}
  </div>
  <div className="ledger-grid categories">
   {groups.map(c=>{
    const Icon=c.icon;
    const path=c.id==="loans"||c.id==="ipo"?"/workspace?book="+book.id+"&tab="+(c.id==="ipo"?"deals":"loans"):accountUrl(book.id,c.id);
    const rows=grouped.get(c.id)??[];
    return <a href={path} key={c.id} className="ledger-card"><span className={"symbol shade-"+c.id}><Icon/></span>
     <span className="card-text"><b>{c.name}</b><strong>{money(book,sum(rows,"amount_minor"))}</strong></span><Forward/></a>;
   })}
  </div>
 </>;
 const rows=grouped.get(category)??[];
 const row=rows.find(r=>r.id===section);
 if(!current||section&&!row)return <p>Account unavailable. <a href={parent}>Return to {book.name}</a></p>;
 const active=row?[row]:rows;
 const value=sum(active,"amount_minor");
 const net=sum(active,"deposited")-sum(active,"withdrawn");
 const gain=value-net;
 const cash=current.type==="bank"||current.type==="hold";
 const stock=category==="india"||category==="us";
 const crumbs:[string,string?][]=[[book.name,parent],[current.name,row?accountUrl(book.id,category):undefined]];
 if(row)crumbs.push([row.name]);
 return <>
  <Crumbs items={crumbs}/>
  <div className="book-title"><h1>{row&&<BrokerIcon name={row.name}/>}{row?.name??current.name}</h1>
   {row?<RecordActions data={data} done={done} kind="sections" item={data.sections.find(s=>s.id===row.id)??{id:row.id,name:row.name,type:row.type}} balance={row.amount_minor} back={accountUrl(book.id,category)}/>:
    headings.filter(h=>h.id===category).map(h=><RecordActions key={h.id} data={data} done={done} kind="headings" item={h} back={parent}/>)}
   {active.length>0&&<DownloadReport book={book.id} report="accounts" sections={active.map(a=>a.id)}/>}
  </div>
  <Summary items={cash?[["Current balance",money(book,value)],["Money in",money(book,sum(active,"deposited"))],["Money out",money(book,sum(active,"withdrawn"))]]:
    [["Current value",money(book,value)],["Net invested",money(book,net)],["Gain",(gain>0n?"+":"")+money(book,gain)]]}/>
  {row?<Account data={data} row={row} revision={revision} done={done}/>:<>
   <div className="section-bar"><h2>{stock?"Broker accounts":current.type==="physical"?"Physical assets":"Accounts"}</h2>
    {book.writable&&<NewAccount data={data} category={current} done={done}/>}
   </div>
   {!rows.length&&<p className="panel">No accounts in {current.name} yet.</p>}
   {rows.map(r=><a key={r.id} className="ledger-card account-row" href={accountUrl(book.id,category,r.id)}>
    <span className="account-name"><BrokerIcon name={r.name}/>{r.name}</span>
    <span><small>{cash?"Money in":"Deposited"}</small>{money(book,r.deposited)}</span>
    <span><small>{cash?"Money out":"Withdrawn"}</small>{money(book,r.withdrawn)}</span>
    <span><small>{r.estimated?"Estimated value":"Current value"}</small>{money(book,r.amount_minor)}</span>
    <Forward/>
   </a>)}
   {rows.some(r=>r.valued)&&<p className="muted">Latest manual valuation on {day(rows.map(r=>r.valued??"").sort().at(-1)!)}</p>}
   {rows.some(r=>r.estimated)&&<p className="muted">Estimated values include movements since the last valuation, or use cost until a statement is entered.</p>}
  </>}
 </>;
}
function BrokerIcon({name}:{name:string}){
 const groww=/^groww$/i.test(name.trim()),angel=/^angel one$/i.test(name.trim());
 return <span className={"symbol broker-symbol"+(groww?" groww":angel?" angel":"")}>{groww||angel?<i/>:<ChartLine/>}</span>;
}
function NewAccount({data,category,done}:{data:BookData;category:Category;done:()=>void}){
 const market=category.id==="india"||category.id==="us";
 const currency=market?(category.id==="us"?"USD":"INR"):data.book.currency;
 const heading=data.headings.find(h=>h.id===category.id);
 return <Modal label={market?"Add broker":"Add account"}>{close=><SubmitForm button="Save account" submit={async fields=>{
  await api("books/"+data.book.id+"/sections",{name:fields.name,type:category.type,currency:fields.currency,
   unit:fields.unit||undefined,holder:fields.holder||undefined,market:market?category.name:undefined,heading:heading?.id});
  close();done();
 }}>
  <label>{market?"Broker name":"Account name"}<input name="name" required maxLength={80}/></label>
  <label>Statement currency<select name="currency" defaultValue={currency}>{data.currencies.map(c=><option key={c.code}>{c.code}</option>)}</select></label>
  {category.type==="physical"&&<label>Quantity unit<input name="unit" required maxLength={80}/></label>}
  <label>{category.type==="bank"?"Account holder (required for IPOs)":"Account holder (optional)"}<input name="holder" maxLength={80}/></label>
 </SubmitForm>}</Modal>;
}
function Account({data,row,revision,done}:Omit<Props,"section"|"category">&{row:Holding}){
 const [action,setAction]=useState("");
 const asset=row.cost!==null;
 const decimals=data.currencies.find(c=>c.code===row.currency)!.decimals;
 const actions=asset?[["asset.deposit","Record deposit",Plus],["asset.withdraw","Record withdrawal",ArrowRightLeft],["asset.update_value","Update value",Pencil]] as const:[];
 return <>
  {data.book.writable&&asset&&<div className="broker-actions">
   {actions.map(([key,title,Icon],i)=><button className={i===0?"primary":""} key={key} onClick={()=>setAction(action===key?"":key)} aria-expanded={action===key}><Icon/>{title}</button>)}
  </div>}
  {asset&&<p className="muted account-currency">{row.currency} · {row.valued?"Valued on "+day(row.valued):"No valuation yet"}{row.estimated?" · Estimated":""}
   {row.statement_native!==null&&" · "+money({currency:row.currency,decimals},row.statement_native)+" at "+row.statement_rate}
   {row.quantity!==null&&" · "+row.quantity+" "+(row.quantity_unit??"units")}{row.holder_name&&" · Held by "+row.holder_name}</p>}
  {action&&<Entry key={action} locked data={data} initial={action} preset={{asset:row.id}} done={done}/>}
  {data.book.writable&&(!data.book.start_date||!data.sections.some(s=>s.type==="bank"))&&<p><a href={"/workspace?tab=setup&book="+data.book.id}>Set up an opening date and bank account</a> to record movements.</p>}
  <Transactions done={done} data={data} row={row} revision={revision}/>
  <div className="actions"><a className="button" href={"/workspace?tab=timeline&book="+data.book.id+"&section="+row.id}>Full timeline</a>
  {data.book.writable&&<a className="button" href={"/workspace?tab=add&book="+data.book.id}>Add entry</a>}</div>
 </>;
}
type Movement={item:string;correctable?:boolean;editable?:boolean;id:string;seq:string;kind:string;label:string|null;amount_minor:string|null;happened_on:string;has_more:boolean;is_reversed:boolean;
 lines:(NativeDisplay&{section_id?:string;section?:string;code:string;value_delta?:string;amount_minor:string})[];native:NativeDisplay[]};
function Transactions({data,row,revision,done}:{done:()=>void;data:BookData;row:Holding;revision:number}){
 const [kind,setKind]=useState(""),[pages,setPages]=useState<string[]>([]);
 const params=new URLSearchParams({section:row.id});
 if(kind)params.set("kind",kind);
 if(pages.length)params.set("before",pages.at(-1)!);
 const page=useRows<Movement>("books/"+data.book.id+"/timeline?"+params,revision);
 return <section className="panel movements">
  <div className="section-bar"><h2>Transaction history</h2>
   <select aria-label="Transaction type" value={kind} onChange={e=>{setKind(e.target.value);setPages([]);}}>
    <option value="">All types</option>{row.cost!==null&&<><option value="asset_deposit">Deposit</option><option value="asset_withdrawal">Withdrawal</option><option value="value_update">Valuation</option></>}
    <option value="opening_balance">Opening balance</option><option value="reversal">Reversal</option>
   </select></div>
  <div className="table-scroll"><table><thead><tr>{["Date","Type","From","To","Amount"].map(title=><th key={title}>{title}</th>)}</tr></thead>
  <tbody>{page.rows.map(r=>{
   const lines=r.lines.filter(l=>l.section_id===row.id&&["cash","asset_cost","on_hold"].includes(l.code));
   const other=r.lines.find(l=>l.section_id&&l.section_id!==row.id)?.section??"—";
   const delta=lines.reduce((total,l)=>total+BigInt(l.value_delta??l.amount_minor),0n);
   const line=delta!==0n;
   const internal=!line&&lines.some(l=>l.code==="cash");
   const incoming=delta>0n;
   const type=({asset_deposit:"Deposit",asset_withdrawal:"Withdrawal",value_update:"Valuation"} as Record<string,string>)[r.kind]??r.label??r.kind;
   return <tr key={r.id}><td>{day(r.happened_on)}</td><td><span>{type}{r.is_reversed?" · Superseded":""}</span><TransactionActions data={data} done={done} row={r}/></td>
    <td>{incoming?other:line?row.name:"—"}</td><td>{incoming?row.name:other}</td>
    <td className={line?incoming?"positive":"negative":""}>{line?incoming?"+":"−":""}{internal?money(data.book,0n):line?money(data.book,incoming?delta:-delta):r.amount_minor===null?"Voided":money(data.book,r.amount_minor)}
     {r.native.map((l,i)=><NativeDetails key={i} data={data} line={l}/>)}</td></tr>;
  })}</tbody></table></div>
  {page.error?<p role="alert">{page.error}</p>:!page.rows.length&&<p>{page.path?"No matching records.":"Loading transactions…"}</p>}
  {pages.length>0&&<button onClick={()=>setPages(pages.slice(0,-1))}>Newer</button>}
  {page.rows[0]?.has_more&&<button onClick={()=>setPages([...pages,page.rows.at(-1)!.seq])}>Older</button>}
 </section>;
}

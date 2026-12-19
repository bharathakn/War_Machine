"use client";
import {RecordManager,TransactionActions} from "./record-actions";
import {DateInput} from "./date-input";
import {useEffect,useState} from "react";
import {api} from "./http";
import {SubmitForm} from "./forms";
import {Effects} from "./review";
import {day} from "./ledger-view";
import {netResult} from "@/domain/money/review";
import {NativeDetails} from "./native-currency";
import {Entry,Review} from "./entry";
import {decimalAmount,displayMoney,toMinor} from "@/domain/money/format";
import type {BookData,Preview,NativeDisplay} from "./types";
export function useRows<T>(path:string,revision:number){
 const [result,set]=useState<{path:string;rows:T[];error:string}>({path:"",rows:[],error:""});
 useEffect(()=>{let on=true;api<T[]>(path).then(rows=>on&&set({path,rows,error:""})).catch(e=>on&&set({path,rows:[],error:e.message}));return()=>{on=false}},[path,revision]);
 return result.path===path?result:{path:"",rows:[] as T[],error:""};
}
type TimelineLine=import("./types").ReviewLine & {code:string};
type TimelineRow={correctable?:boolean;editable?:boolean;
 id:string;seq:string;label:string|null;kind:string;happened_on:string;amount_minor:string|null;
 is_reversed:boolean;split_result?:Preview["deal"];files:string[];item:string;lines:TimelineLine[];native:NativeDisplay[];
 recorder:string;recorded_at:string;note:string|null;reference:string|null;reason:string|null;
 valuation_section:string|null;history:string[];corrections:string[];has_more:boolean;
};
export function Timeline({data,revision,done,initialFilters=""}:{done:()=>void;data:BookData,revision:number,initialFilters?:string}){
 const base="books/"+data.book.id;
 const options=useRows<{category:string;id:string;name:string}>(base+"/timeline-options",revision);
 const [query,setQuery]=useState(initialFilters),[history,setHistory]=useState<string[]>([]);
 const initial=new URLSearchParams(initialFilters);
 const [selected,setSelected]=useState<Record<string,string>>(()=>Object.fromEntries(initial));
 const [from,setFrom]=useState(initial.get("from")??""),[to,setTo]=useState(initial.get("to")??"");
 const params=new URLSearchParams(query);
 if(history.length)params.set("before",history.at(-1)!);
 const page=useRows<TimelineRow>(base+"/timeline?"+params,revision);
 const money=(value:string)=>displayMoney(value,data.book.currency,data.book.decimals);
 function apply(value:string){setHistory([]);setQuery(value);}
 return <section className="panel"><h2>Timeline</h2>
  <form onSubmit={event=>{
   event.preventDefault();
   const values=new URLSearchParams();
   for(const [key,value] of new FormData(event.currentTarget))if(typeof value==="string"&&value)values.set(key,value);
   apply(values.toString());
  }} onReset={()=>{setFrom("");setTo("");setSelected({});apply("");}}>
   <div className="formgrid">
    {([["section","Section"],["person","Person"],["kind","Entry type"]] as const).map(([key,label])=><label key={key}>{label}
     <select name={key} value={selected[key]??""} onChange={e=>setSelected({...selected,[key]:e.target.value})}><option value="">All</option>{options.rows.filter(o=>o.category===key).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select>
    </label>)}
    <label>Purpose<select name="purpose" value={selected.purpose??""} onChange={e=>setSelected({...selected,purpose:e.target.value})}><option value="">All</option>{data.purposes.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <label>Measure<select name="metric" value={selected.metric??""} onChange={e=>setSelected({...selected,metric:e.target.value})}><option value="">All</option>{Object.entries({realised:"Realised profit",unrealised:"Unrealised gain or loss",interest:"Interest received",spent:"Spending",net:"Net profit",free_cash:"Free cash",total_value:"Total book value"}).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    <label>From date<DateInput name="from" defaultValue={initial.get("from")??""} resetValue="" max={to} onValue={setFrom}/></label>
    <label>Through date<DateInput name="to" defaultValue={initial.get("to")??""} resetValue="" min={from} onValue={setTo}/></label>
    <label>Record status<select name="archived"><option value="">All</option><option value="active">Current</option><option value="archived">Reversed or superseded</option></select></label>
   </div><div className="actions"><button type="submit">Apply filters</button><button type="reset">Clear filters</button></div>
  </form>
  {options.error&&<p role="alert">{options.error}</p>}
  {page.error?<p role="alert">{page.error}</p>:!page.path?<p>Loading timeline…</p>:!page.rows.length?<p className="empty">No records match these filters.</p>:page.rows.map(r=><details key={r.id}>
   <summary><span>{r.label??r.kind.replaceAll("_"," ")} · {day(r.happened_on)}{r.is_reversed?(r.item==="valuation"?" · Superseded":" · Reversed"):""}</span> <b className="money">{r.split_result?.outcome?(netResult(r.split_result.outcome)>0n?"+":"")+money(String(netResult(r.split_result.outcome))):r.amount_minor===null?"—":money(r.amount_minor)}</b></summary>
   <p>#{r.seq} · Recorded by {r.recorder} · {new Date(r.recorded_at).toLocaleString(undefined,{timeZone:data.book.time_zone,timeZoneName:"short"})}</p>
   {r.reference&&<p>Reference · {r.reference}</p>}{r.note&&<p>{r.note}</p>}{r.reason&&r.reason!==r.note&&<p>{r.reason}</p>}
   {(r.lines.length>0||r.split_result)&&<Effects data={data} lines={r.lines.map(l=>({...l,account:l.code}))} kind={r.kind} deal={r.split_result}/>}
   {r.item==="valuation"&&<p>{r.valuation_section} · {r.amount_minor===null?"Valuation voided":money(r.amount_minor)} {r.native.map((l,i)=><NativeDetails key={i} data={data} line={l}/>)}</p>}
   {(r.history.length>0||r.corrections.length>0)&&<><h3>Posting history</h3><ul>{[...r.history,...r.corrections].map((h,i)=><li key={i}>{h}</li>)}</ul></>}
   {r.files.map((f,i)=><a className="button" key={f} href={"/api/v1/files/"+f}>Attachment {i+1}</a>)}
   <TransactionActions data={data} done={done} row={r}/>
   {data.book.writable&&r.item==="entry"&&<EntryActions data={data} entry={r}/>}
  </details>)}
  <div className="actions">{history.length>0&&<button onClick={()=>setHistory(history.slice(0,-1))}>Newer</button>}
  {page.rows[0]?.has_more&&<button onClick={()=>setHistory([...history,page.rows.at(-1)!.seq])}>Older</button>}</div>
 </section>;
}
function EntryActions({data,entry}:{data:BookData,entry:{id:string,happened_on:string,is_reversed:boolean,kind:string}}){
 const path="books/"+data.book.id+"/entries/"+entry.id;
 const [file,setFile]=useState<File|null>(null),[uploaded,setUploaded]=useState("");
 return <>{uploaded&&<a href={"/api/v1/files/"+uploaded}>Download added attachment</a>}<SubmitForm button="Attach evidence" submit={async()=>{if(!file||file.size>3*1024*1024)throw new Error("Choose an image or PDF up to 3 MB.");const form=new FormData();form.set("file",file);form.set("book",data.book.id);form.set("entry",entry.id);form.set("purpose","attachment");const r=await fetch("/api/v1/files",{method:"POST",body:form});if(!r.ok)throw new Error("Upload failed.");setUploaded((await r.json()).id);}}><label>Optional evidence<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>setFile(e.target.files?.[0]??null)} required/></label></SubmitForm><SubmitForm button="Acknowledge entry" submit={()=>api(path+"/ack",{})}><span/></SubmitForm><SubmitForm button="Flag a disagreement" submit={d=>api(path+"/dispute",d)}><label>What needs review?<input name="reason" minLength={3} required/></label></SubmitForm>
 {entry.kind!=="reversal"&&<SubmitForm button="Propose correction" submit={d=>api(path+"/correction",{action:d.action,reason:d.reason,...(d.action==="amend"?{amountMinor:toMinor(d.amount,data.book.decimals)}:{})})}><label>Correction<select name="action">{entry.is_reversed?<option value="restore">Restore entry</option>:<><option value="archive">Reverse entry</option><option value="amend">Change amount</option></>}</select></label><label>New amount for a change<input name="amount" inputMode="decimal"/></label><label>Reason<input name="reason" minLength={3} required/></label></SubmitForm>}</>;
}
export function Issues({data,revision,done}:{data:BookData,revision:number,done:()=>void}){
 const base="books/"+data.book.id;
 const issues=useRows<{id:string,title:string,status:string,amount_minor:string|null}>(base+"/issues",revision);
 const corrections=useRows<{id:string,entry_id:string,day:string,action:string,status:string,reason:string,replacement:{amountMinor:string}|null}>(base+"/corrections",revision);
 return <section className="panel"><h2>Issues and corrections</h2>{issues.error||corrections.error?<p>{issues.error||corrections.error}</p>:!issues.rows.length&&!corrections.rows.length?<p>No issues or corrections.</p>:null}{issues.rows.map(r=><details key={r.id}><summary>{r.title} · {r.status}</summary>{r.amount_minor&&<p>{displayMoney(r.amount_minor,data.book.currency,data.book.decimals)}</p>}{data.book.writable&&r.status==="open"&&<SubmitForm button="Resolve issue" after={done} submit={d=>api(base+"/issues/"+r.id+"/resolve",d)}><label>Resolution<input name="reason" minLength={3} required/></label></SubmitForm>}</details>)}{corrections.rows.map(r=><details key={r.id}><summary>{r.day} · {r.action} · {r.status}</summary><p>{r.reason}</p>{r.status==="proposed"&&data.book.writable&&<Entry data={data} done={done} initial={"entry."+r.action} preset={{entry:r.entry_id,correction:r.id,occurredOn:r.day,note:r.reason,...(r.replacement?{amountMinor:decimalAmount(r.replacement.amountMinor,data.book.decimals)}:{})}}/>}</details>)}</section>;
}
export function SectionForm({data,done}:{data:BookData;done:()=>void}){
 const base="books/"+data.book.id;
 const [sectionType,setSectionType]=useState("bank");
 return <SubmitForm submit={d=>api(base+"/sections",{type:d.type,name:d.name,heading:d.heading||undefined,currency:d.currency,unit:d.unit||undefined,holder:d.holder||undefined})} after={done} button="Add section"><div className="formgrid"><label>Section name<input name="name" required maxLength={80}/></label><label>Heading<select name="heading"><option value="">Ungrouped</option>{data.headings.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}</select></label><label>Section type<select name="type" value={sectionType} onChange={e=>setSectionType(e.target.value)}>{["bank","investment","physical","loans","deal","hold","other"].map(t=><option key={t}>{t}</option>)}</select></label>{!["loans","deal"].includes(sectionType)&&<label>Section currency<select name="currency" defaultValue={data.book.currency}>{data.currencies.map(c=><option key={c.code}>{c.code}</option>)}</select></label>}{sectionType==="physical"&&<><label>Quantity unit<input name="unit" placeholder="e.g. grams" maxLength={80}/></label><label>Who holds the asset?<input name="holder" maxLength={80}/></label></>}</div></SubmitForm>;
}
export function Setup({data,done}:{data:BookData,done:()=>void}){
 const base="books/"+data.book.id;
 return <section className="panel"><h2>Book setup</h2><RecordManager data={data} done={done}/>{data.book.role==="admin"&&<SubmitForm submit={d=>api(base,d,"PATCH")} after={done} button="Save opening date"><label>Opening date<DateInput name="startDate" defaultValue={data.book.start_date??""} required/></label></SubmitForm>}
 <SectionForm data={data} done={done}/>
 <details><summary>Link a shared bank account</summary><SubmitForm button="Register bank account" after={done} submit={d=>api(base+"/real-accounts",{label:d.label,holder:d.holder,untracked:d.untracked==="on"})}><label>Account label<input name="label" required/></label><label>Holder name<input name="holder" required/></label><label className="check"><input name="untracked" type="checkbox"/>Also holds money outside these books</label></SubmitForm>{data.realAccounts.length>0&&<SubmitForm after={done} button="Link this book’s bank section" submit={d=>api(base+"/link-account",d)}><label>Bank section<select name="section">{data.sections.filter(s=>s.type==="bank"&&s.currency===data.book.currency).map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select></label><label>My registered account<select name="account">{data.realAccounts.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select></label></SubmitForm>}</details>
 <SubmitForm submit={d=>api(base+"/purposes",{name:d.name,targetMinor:d.target?toMinor(d.target,data.book.decimals):null})} after={done} button="Add purpose"><label>Reserve or purpose name<input name="name" required/></label><label>Optional target ({data.book.currency})<input name="target" inputMode="decimal"/></label></SubmitForm>
 <SubmitForm submit={d=>api(base+"/parties",d)} after={done} button="Add person or group"><label>Borrower, co-investor or deal side<input name="name" required/></label></SubmitForm></section>
}
export function Partnership({data,done}:{data:BookData,done:()=>void}){
 const [link,setLink]=useState("");
 return <section className="panel"><h2>Members</h2>{data.members.map(m=><div className="row" key={m.id}><strong>{m.name}</strong><span>{m.role}</span>{data.book.role==="admin"&&data.book.kind==="partnership"&&<details><summary>Manage</summary><SubmitForm after={done} submit={d=>api("books/"+data.book.id+"/members/"+m.id,d)}><label>Role<select name="role" defaultValue={m.role}>{["admin","member","viewer"].map(v=><option key={v}>{v}</option>)}</select></label><label>Membership<select name="status"><option value="active">Active</option><option value="removed">Remove access</option></select></label></SubmitForm></details>}</div>)}{data.book.writable&&<details><summary>Invite someone</summary><SubmitForm button="Create invitation" submit={async d=>{
 const res=await api<{link:string|null}>("books/"+data.book.id+"/invitations",{kind:d.kind,...(d.email?{email:d.email}:{}),...(d.partyId?{partyId:d.partyId}:{})});setLink(res.link?location.origin+res.link:"The invitation is available in the recipient’s account.");done();
 }}><label>Relationship<select name="kind">{(data.book.kind==="partnership"&&data.book.role==="admin"?["member","viewer","borrower","co_investor","deal_side"]:["borrower","co_investor","deal_side"]).map(v=><option key={v}>{v}</option>)}</select></label><label>Linked party for a borrower or deal side<select name="partyId"><option value="">None</option>{data.parties.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label><label>Verified email or leave empty to issue a link<input name="email" type="email"/></label></SubmitForm>{link&&<p className="wrap">{link}</p>}</details>}</section>;
}
export function Approvals({data,revision,done}:{data:BookData,revision:number,done:()=>void}){
 const path="books/"+data.book.id;
 const {rows,error}=useRows<{id:string,command_id:string,action:string,status:string,author:boolean,command_status:string,my_vote:string,payload_hash:string,override_after:string,votes:{id:string,decision:string}[],preview:Preview}>(path+"/approvals",revision);
 const [msg,setMsg]=useState("");
 async function action(r:typeof rows[number],value:string){try{if(value==="post")await api(path+"/commands/"+r.command_id+"/confirm",{previewHash:r.payload_hash});else await api(path+"/approvals/"+r.id+"/vote",{previewHash:r.payload_hash,decision:value});done();setMsg("Saved.");}catch(e){setMsg((e as Error).message);}}
 return <section className="panel"><h2>Approvals</h2>{!rows.length&&<p className="empty">{error||"No approvals yet."}</p>}{rows.map(r=><details key={r.id}><summary>{r.preview.title} · {r.status}</summary><Review data={data} preview={r.preview}/>{r.votes.map(v=><div key={v.id}>{data.members.find(m=>m.id===v.id)?.name} · {v.decision}{r.status==="pending"&&v.decision==="pending"&&data.book.role==="admin"&&v.id!==data.book.member_id&&Date.now()>=Date.parse(r.override_after)&&<SubmitForm after={done} button="Approve after waiting period" submit={d=>api(path+"/approvals/"+r.id+"/override",{member:v.id,previewHash:r.payload_hash,reason:d.reason})}><label>Override reason<input name="reason" minLength={3} required/></label></SubmitForm>}</div>)}{["approved","pending"].includes(r.status)&&r.command_status!=="posted"&&data.book.writable&&<details><summary>Cancel proposal</summary><SubmitForm after={done} button="Cancel proposal" submit={d=>api(path+"/approvals/"+r.id+"/cancel",d)}><label>Reason<input name="reason" required/></label></SubmitForm></details>}<div className="actions">{data.book.writable&&r.status==="pending"&&r.my_vote==="pending"&&<><button onClick={()=>action(r,"approved")}>Approve</button><button onClick={()=>action(r,"declined")}>Decline</button></>}{r.status==="approved"&&r.command_status==="needs_approval"&&data.book.writable&&(r.action!=="section_move"||r.author)&&<button onClick={()=>action(r,"post")}>{r.action==="section_move"?"Move now":"Record approved entry"}</button>}</div></details>)}<p role="status">{msg}</p></section>;
}
export function CheckBook({data,done,revision}:{data:BookData,done:()=>void,revision:number}){
 const path="books/"+data.book.id+"/checks";const {rows,error}=useRows<{id:string,name:string,result:string,as_of:string}>(path,revision);
 return <section className="panel"><h2>Check a balance</h2>{data.book.writable&&<SubmitForm submit={d=>api(path,{sectionId:d.sectionId,asOf:d.asOf,method:d.method,actualMinor:toMinor(d.actual,data.book.decimals)})} after={done} button="Compare balances"><label>Section<select name="sectionId" required>{data.sections.filter(s=>s.type!=="deal"&&s.type!=="loans").map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>As of<DateInput name="asOf" required/></label><label>Check method<select name="method"><option value="exact">Exact book balance</option><option value="whole_account">Entire registered account</option><option value="covers_portion">Covers my tracked portions</option></select></label><label>Statement balance in {data.book.currency}<input name="actual" inputMode="decimal" required/></label></SubmitForm>}{error&&<p>{error}</p>}{rows.map(r=><div className="row" key={r.id}><span>{r.name} · {r.as_of}</span><strong>{r.result}</strong></div>)}</section>;
}

export function Portfolio({data,revision}:{data:BookData,revision:number}){
 const path="books/"+data.book.id;
 const holdings=useRows<{id:string,name:string,type:string,amount_minor:string,estimated:boolean,deposited:string,profit:string|null,cost:string|null,valued:string|null,quantity:string|null,quantity_unit:string|null,holder_name:string|null,currency:string,native_balance:string|null,statement_native:string|null,statement_rate:string|null}>(path+"/holdings",revision);
 const members=useRows<{id:string,name:string,capital:string,owed:string,contributed:string,withdrawn:string,allocated:string,paid_out:string,contribution_share:string|null}>(path+"/member-balances",revision);
 const money=(v:string)=>displayMoney(v,data.book.currency,data.book.decimals);
 return <section className="panel"><h2>Where the money is</h2>
 {holdings.error&&<p>{holdings.error}</p>}{holdings.rows.filter(r=>r.type!=="deal"&&r.type!=="loans").map(r=><div className="row" key={r.id}><span><strong>{r.name}</strong><small>{r.type}{r.quantity!==null?" · "+r.quantity+" "+(r.quantity_unit??"units"):""}{r.holder_name?" · held by "+r.holder_name:""}{r.cost!==null?" · cost "+money(r.cost):""}{r.valued?" · valued "+r.valued:""}{r.estimated?" · estimated":""}</small>{r.currency!==data.book.currency&&<small>{r.native_balance!==null&&"Recorded balance "+displayMoney(r.native_balance,r.currency,data.currencies.find(c=>c.code===r.currency)!.decimals)}{r.statement_native!==null&&"Statement "+displayMoney(r.statement_native,r.currency,data.currencies.find(c=>c.code===r.currency)!.decimals)+" at "+r.statement_rate+" "+data.book.currency+" per "+r.currency}</small>}</span><b>{money(r.amount_minor)}</b></div>)}
 {([["Reserved cash","reserved"],["Held for others","held_for_others"],["Loans outstanding, our share","lent_out"],["Blocked in IPOs","blocked"],["Owed to this book","owed_to_us"],["Owed by this book","owed_by_us"]] as const).map(([label,k])=><div key={k} className="row"><span>{label}</span><b>{money(data.totals[k])}</b></div>)}
 {data.performance&&<><h3>Loan and IPO activity</h3>
 <p>Borrower linked on {data.performance.linked_loans} of {data.performance.loan_count} loans · Overdue {data.performance.overdue} · Interest received {money(data.totals.interest)} · Net written off {money(data.performance.written_off)}</p>
 {holdings.rows.filter(r=>r.type==="loans"||r.type==="deal").map(r=><p key={r.id}><strong>{r.name}</strong> · {r.type==="loans"?"Principal advanced":"Cash sent"} {money(r.deposited)} · {r.type==="loans"?"Principal outstanding":"Blocked or allotted"} {money(r.amount_minor)} · {r.type==="loans"?"Net income":"Allocated result"} {money(r.profit??"0")}</p>)}
 <p>Open IPO rounds {data.rounds.filter(r=>r.status==="open").length} · Awaiting settlement {data.rounds.filter(r=>r.status==="finalised").length}</p></>}
 {data.book.kind==="partnership"&&<><h3>Partner capital</h3>{members.error&&<p>{members.error}</p>}{members.rows.map(m=><div className="row" key={m.id}><span>{m.name}<small>Contributed {money(m.contributed)}{m.contribution_share!==null?" · "+m.contribution_share+"% of contributions":""} · Withdrawn {money(m.withdrawn)}</small><small>Allocated {money(m.allocated)} · Paid out {money(m.paid_out)} · Reimbursements due {money(m.owed)}</small></span><b>{money(m.capital)}</b></div>)}</>}</section>;
}

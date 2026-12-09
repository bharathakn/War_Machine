"use client";
import {useState} from "react";
import type {BookData,Preview} from "./types";
import {Entry,Review} from "./entry";
import {useRows} from "./book-panels";
import {api} from "./http";
import {decimalAmount,displayMoney} from "@/domain/money/format";

type Sample={name:string,sample:string[][]};
type Row={id:string,occurred_on:string,amount_minor:string|null,row_no:number,parsed:{kind:string,description:string},error:string|null,command_id:string|null,status:string,preview:Preview,preview_hash:string,author:boolean};
export function Imports({data,done,revision}:{data:BookData,done:()=>void,revision:number}){
 const [file,setFile]=useState<File|null>(null),[sheets,setSheets]=useState<Sample[]>([]),[sheet,chooseSheet]=useState(0),[header,setHeader]=useState(1);
 const [mapping,setMapping]=useState<Record<string,string>>({dates:"ISO"}),[preview,setPreview]=useState<{checksum:string,counts:Record<string,number>,sample:{row_no:number,parsed:{description:string,kind:string}}[]} |null>(null);
 const [message,setMessage]=useState(""),[busy,setBusy]=useState(false),[cursor,setCursor]=useState("");
 const path="books/"+data.book.id+"/imports";
 const {rows,error}=useRows<Row>(path+(cursor?"?before="+cursor:""),revision);
 const headers=sheets[sheet]?.sample[header-1]??[];
 async function send(stage:"inspect"|"preview"|"save"){
  if(!file)return;setBusy(true);setMessage("");
  try{
   const form=new FormData();form.set("file",file);
   if(stage!=="inspect")form.set("mapping",JSON.stringify({sheet,header,...Object.fromEntries(Object.entries(mapping).filter(([,v])=>v!=="").map(([k,v])=>[k,k==="dates"?v:Number(v)]))}));
   if(stage==="save"&&preview)form.set("confirm",preview.checksum);
   const res=await fetch("/api/v1/"+path,{method:"POST",body:form});const result=await res.json();
   if(!res.ok)throw new Error((result.error?.code??"Import failed").replaceAll("_"," "));
   if(result.saved){setFile(null);setSheets([]);setPreview(null);setMessage(result.alreadyImported?"This file and mapping were already imported.":"Import saved. Review the dated rows below.");setCursor("");done();}
   else if(stage==="inspect"){setSheets(result.sheets);chooseSheet(0);setHeader(1);setMapping({dates:"ISO"});}
   else setPreview(result);
  }catch(e){setMessage((e as Error).message);}finally{setBusy(false);}
 }
 return <section className="panel"><h2>Import a spreadsheet</h2><p>Rows before {data.book.start_date} stay in history. Later rows need an entry preview and confirmation.</p>
 {data.book.writable&&<><label>CSV or Excel workbook<input type="file" accept=".csv,.xlsx" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]??null);setPreview(null);setSheets([]);}}/></label>
 {file&&!sheets.length&&<button disabled={busy} onClick={()=>send("inspect")}>Read columns</button>}
 {sheets.length>0&&<form onSubmit={e=>{e.preventDefault();void send("preview");}} onChange={()=>setPreview(null)}><div className="formgrid">
 <label>Sheet<select value={sheet} onChange={e=>{chooseSheet(Number(e.target.value));setHeader(1);setMapping({dates:"ISO"});}}>{sheets.map((s,i)=><option key={i} value={i}>{s.name}</option>)}</select></label>
 <label>Header row<input type="number" min="1" max={sheets[sheet].sample.length} value={header} onChange={e=>{setHeader(Number(e.target.value));setMapping({dates:"ISO"});}}/></label>
 {["date","description","amount","incoming","outgoing","reference"].map(k=><label key={k}>{k[0].toUpperCase()+k.slice(1)} column<select required={k==="date"||k==="description"} value={mapping[k]??""} onChange={e=>setMapping({...mapping,[k]:e.target.value})}><option value="">Choose…</option>{headers.map((h,i)=><option key={i} value={i}>{h||"Column "+(i+1)}</option>)}</select></label>)}
 <label>Date format<select value={mapping.dates} onChange={e=>setMapping({...mapping,dates:e.target.value})}><option value="ISO">Year-month-day</option><option value="DMY">Day/month/year</option><option value="MDY">Month/day/year</option></select></label></div><small>Map one amount column or separate incoming and outgoing columns.</small><button disabled={busy}>Preview import</button></form>}
 {preview&&<><p>{Object.entries(preview.counts).map(([k,v])=>v+" "+k).join(" · ")}</p>{preview.sample.map(r=><div key={r.row_no} className="row"><span>{r.row_no}. {r.parsed.description}</span><b>{r.parsed.kind}</b></div>)}<button disabled={busy} onClick={()=>send("save")}>Save import</button></>}</>}
 <p role="status">{message||error}</p>
 {rows.map(r=><details key={r.id}><summary>{r.parsed.description||"Row "+r.row_no} · {r.status??r.parsed.kind}</summary><p>{r.occurred_on} · {r.amount_minor==null?"":displayMoney(r.amount_minor,data.book.currency,data.book.decimals)} {r.error}</p>
 {r.parsed.kind==="review"&&data.book.writable&&(!r.command_id?<Entry data={data} importRow={r.id} initial={BigInt(r.amount_minor??0)<0n?"money.charge":"money.income"} preset={{occurredOn:r.occurred_on,note:r.parsed.description,amountMinor:decimalAmount((BigInt(r.amount_minor!)<0n?-BigInt(r.amount_minor!):BigInt(r.amount_minor!)).toString(),data.book.decimals)}} done={done}/>:r.status==="draft"&&r.author?<><Review data={data} preview={r.preview}/><button onClick={async()=>{try{await api("books/"+data.book.id+"/commands/"+r.command_id+"/confirm",{previewHash:r.preview_hash});done();}catch(e){setMessage((e as Error).message);done();}}}>Confirm reviewed entry</button></>:null)}</details>)}
 {rows.length===50&&<button onClick={()=>setCursor(rows.at(-1)!.id)}>Older rows</button>}{cursor&&<button onClick={()=>setCursor("")}>Latest rows</button>}</section>;
}

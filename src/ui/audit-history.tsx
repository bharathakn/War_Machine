"use client";
import {useState} from "react";
import {useRows} from "./book-panels";
import type {BookData} from "./types";

type AuditEvent={id:string;at:string;table_name:string;action:string;actor:string|null;fields:string[]};
export function AuditHistory({data,revision}:{data:BookData;revision:number}){
 const [pages,setPages]=useState<string[]>([]);
 const before=pages.at(-1);
 const page=useRows<AuditEvent>("books/"+data.book.id+"/audit"+(before?"?before="+before:""),revision);
 const readable=(name:string)=>name.replaceAll("_"," ");
 return <section className="panel"><h2>Book change history</h2>
  {page.error?<p role="alert">{page.error}</p>:!page.path?<p>Loading changes…</p>:!page.rows.length?<p>No changes recorded.</p>:<ol>
   {page.rows.slice(0,50).map(r=><li key={r.id}><strong>{readable(r.table_name)} · {r.action}</strong>
    <p>{new Date(r.at).toLocaleString(undefined,{timeZone:data.book.time_zone,timeZoneName:"short"})} · {r.actor??"System or external participant"}</p>
    {r.fields.length>0&&<small>Fields changed · {r.fields.map(readable).join(", ")}</small>}
   </li>)}</ol>}
  <div className="actions">{pages.length>0&&<button onClick={()=>setPages(pages.slice(0,-1))}>Newer changes</button>}
  {page.rows.length>50&&<button onClick={()=>setPages([...pages,page.rows[49].id])}>Older changes</button>}</div>
 </section>;
}

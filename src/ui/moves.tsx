"use client";
import {useState} from "react";
import {Review} from "./entry";
import {useRows} from "./book-panels";
import {SubmitForm} from "./forms";
import {api} from "./http";
import {toMinor} from "@/domain/money/format";
import type {BookData,Preview} from "./types";

export function MoveSection({data,revision,done}:{data:BookData;revision:number;done:()=>void}){
 const path="books/"+data.book.id;
 const {rows,error}=useRows<{id:string;name:string;kind:string}>(path+"/move-sections",revision);
 const [direction,setDirection]=useState("into_partnership"),[draft,setDraft]=useState<{id:string;preview:Preview;preview_hash:string}|null>(null);
 const [id,setId]=useState(()=>crypto.randomUUID()),[message,setMessage]=useState("");
 const options=rows.filter(s=>s.kind===(direction==="into_partnership"?"personal":"partnership"));
 return <section className="panel"><h2>Move a section between books</h2>
 {draft?<><Review data={data} preview={draft.preview}/><SubmitForm button="Request approval" submit={async()=>{
  await api(path+"/commands/"+draft.id+"/confirm",{previewHash:draft.preview_hash});
  setDraft(null);setId(crypto.randomUUID());setMessage("Proposal sent. Open Approvals and choose Move now once all partners approve.");done();
 }}><p>Your partner will see this section’s name and the partnership entries above.</p></SubmitForm><button onClick={()=>{setDraft(null);setId(crypto.randomUUID());}}>Edit proposal</button></>:<>
 <label>Direction<select value={direction} onChange={e=>{setDirection(e.target.value);setId(crypto.randomUUID());}}>
 <option value="into_partnership">My personal book to this partnership</option><option value="into_personal">This partnership to my personal book</option></select></label>
 {options.length?<SubmitForm button="Preview move" submit={async d=>{
  setDraft(await api(path+"/move-sections",{id,direction,section:d.section,occurredOn:d.date,amountMinor:toMinor(d.amount,data.book.decimals)}));setMessage("");
 }}><label>Section<select name="section" required>{options.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select></label>
 <label>Move date<input type="date" name="date" required/></label>
 <label>Agreed value ({data.book.currency})<input name="amount" inputMode="decimal" required/></label>
 <small>The full section moves. Previous entries stay in the original book. Release or settle any cash reserves first.</small>
 </SubmitForm>:<p>{error||"You have no eligible sections in the selected source book."}</p>}</>}
 <p role="status">{message}</p></section>;
}

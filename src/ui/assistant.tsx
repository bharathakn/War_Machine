"use client";
import {useState} from "react";
import {api} from "./http";
import {SubmitForm} from "./forms";
import {Entry} from "./entry";
import {displayMoney} from "@/domain/money/format";
import type {BookData} from "./types";
import {fields,type Field} from "@/contracts/commands";
export function Assistant({data,done}:{data:BookData,done:()=>void}){
 const [proposal,setProposal]=useState<{intent:string,values:Record<string,string>}|null>(null),[answer,setAnswer]=useState("");
 return <details className="panel"><summary>Record or ask in English</summary><SubmitForm button="Interpret message" submit={async d=>{
  const r=await api<{intent?:string,fields?:Record<string,string>,answer?:{amount:string,label:string,currency:string,decimals:number},reason?:string}>("books/"+data.book.id+"/assistant",{message:d.message,consent:d.consent==="on"});
  setAnswer(r.answer?r.answer.label+" · "+displayMoney(r.answer.amount,r.answer.currency,r.answer.decimals):r.reason??"Review the suggested action and complete the fields.");
  setProposal(r.intent?{intent:r.intent,values:Object.fromEntries(Object.entries(r.fields??{}).map(([k,v])=>{const kind=fields[k as Field]?.[1];if(kind==="money"||kind==="zeroMoney"){const scale=10n**BigInt(data.book.decimals);return [k,String(BigInt(v)/scale)+(data.book.decimals?"."+String(BigInt(v)%scale).padStart(data.book.decimals,"0"):"")];}return [k,v];}))}:null);
 }}><label>Your message<textarea name="message" maxLength={2000} required/></label><label className="check"><input type="checkbox" name="consent"/>Allow masked text to be processed by Groq in the US. Amounts and unknown names may be included.</label></SubmitForm><p role="status">{answer}</p>{proposal&&<Entry key={JSON.stringify(proposal)} data={data} initial={proposal.intent} preset={proposal.values} done={done}/>}</details>
}

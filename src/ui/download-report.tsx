"use client";
import {useState} from "react";
import {Download} from "lucide-react";

type Props={book:string;report?:"book"|"ipo"|"loans"|"accounts";deal?:string;sections?:string[]};
export function DownloadReport({book,report="book",deal,sections}:Props){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const query=new URLSearchParams({format:"xlsx",report});
 if(deal)query.set("deal",deal);
 if(sections)query.set("sections",sections.join(","));
 async function download(){
  setBusy(true);setError("");
  try{
   const response=await fetch("/api/v1/books/"+book+"/export?"+query,{cache:"no-store"});
   if(!response.ok||!response.headers.get("Content-Type")?.includes("spreadsheetml"))throw new Error(response.status===429?"Download limit reached. Try again later.":"Could not download this report. Refresh and try again.");
   const url=URL.createObjectURL(await response.blob());
   const link=document.createElement("a");
   link.href=url;link.download="war-machine-"+report+"-"+(deal??book).slice(0,8)+".xlsx";
   document.body.append(link);link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(url),30000);
  }catch(e){setError((e as Error).message);}
  finally{setBusy(false);}
 }
 return <div className="download-report">
  <button type="button" onClick={download} disabled={busy} title="Excel workbook · Also opens in Google Sheets">
   <Download size={17}/>{busy?"Preparing…":"Download Excel"}
  </button>
  {error&&<small role="alert">{error}</small>}
 </div>;
}

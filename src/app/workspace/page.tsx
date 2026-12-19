import {Workspace} from "@/ui/workspace";

export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const q=await searchParams,filters=new URLSearchParams();
 for(const key of ["section","person","purpose","metric","from","to"])if(typeof q[key]==="string")filters.set(key,q[key]);
 return <Workspace initialIpo={typeof q.ipo==="string"?q.ipo:undefined} borrower={typeof q.borrower==="string"?q.borrower:undefined} category={typeof q.category==="string"?q.category:undefined} section={typeof q.section==="string"?q.section:undefined} initialTab={typeof q.tab==="string"?q.tab:"home"} initialBook={typeof q.book==="string"?q.book:""} initialFilters={filters.toString()}/>;
}

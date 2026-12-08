import {Workspace} from "@/ui/workspace";
export default async function Page({searchParams}:{searchParams:Promise<{tab?:string,book?:string}>}){const q=await searchParams;return <Workspace initialTab={q.tab} initialBook={q.book}/>;}

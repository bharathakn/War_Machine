"use client";
import {ArrowDown,ArrowUp,ArrowUpToLine,ArrowDownToLine,ListOrdered} from "lucide-react";
import {createContext,useContext,useState} from "react";
import {Modal} from "./ledger-view";
import {api} from "./http";

type Item={id:string;name:string};
export type Orders=Record<string,string[]>;
export const OrderContext=createContext<{orders:Orders;save:(key:string,ids:string[])=>void}>({orders:{},save:()=>{}});
export function arranged<T extends {id:string}>(rows:T[],ids?:string[],key:(item:T)=>string=item=>item.id){
 if(!ids?.length)return rows;
 const rank=new Map(ids.map((id,i)=>[id,i]));
 return [...rows].sort((a,b)=>(rank.get(key(a))??ids.length)-(rank.get(key(b))??ids.length));
}
export function useOrder<T extends {id:string}>(list:string,rows:T[]){
 return arranged(rows,useContext(OrderContext).orders[list]);
}

export function Rearrange({list,items,title}:{list:string;items:Item[];title:string}){
 const ordered=useOrder(list,items);
 if(items.length<2)return null;
 return <Modal label={"Rearrange "+title} trigger={<><ListOrdered size={17}/>Rearrange</>}>
  {close=><Editor items={ordered} list={list} close={close}/>}
 </Modal>;
}

function Editor({items,list,close}:{items:Item[];list:string;close:()=>void}){
 const {orders,save}=useContext(OrderContext);
 const [rows,setRows]=useState(items);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 function move(from:number,to:number){
  const copy=rows.slice();
  copy.splice(to,0,...copy.splice(from,1));
  setRows(copy);
 }
 async function submit(){
  setBusy(true);
  try{
   // A category may contain just a subset of the book's accounts.
   const visible=new Set(rows.map(r=>r.id));
   const previous=orders[list]??[];
   const positions=[...previous,...rows.map(r=>r.id).filter(id=>!previous.includes(id))];
   let i=0;
   const ids=positions.map(id=>visible.has(id)?rows[i++].id:id);
   await api("me/list-order",{list,ids});
   save(list,ids);
   close();
  }catch(e){setError((e as Error).message);setBusy(false);}
 }
 return <div className="order-editor">
  <p>Choose the order you see on your account. Other members keep their own order.</p>
  <ol aria-live="polite">{rows.map((row,i)=><li key={row.id}>
   <span>{i+1}. {row.name}</span>
   {([[0,"to top",ArrowUpToLine],[i-1,"up",ArrowUp],[i+1,"down",ArrowDown],[rows.length-1,"to bottom",ArrowDownToLine]] as const).map(([to,label,Icon])=>
    <button key={label} disabled={busy||i===to||to<0||to>=rows.length} onClick={()=>move(i,to)} aria-label={"Move "+row.name+" "+label} title={"Move "+label}><Icon size={17}/></button>)}
  </li>)}</ol>
  {error&&<p role="alert">{error}</p>}
  <div className="actions"><button disabled={busy} onClick={close}>Cancel</button><button className="primary" disabled={busy} onClick={submit}>Save order</button></div>
 </div>;
}

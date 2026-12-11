type BorrowerEvent={id:string;reverses:string|null;kind:string;principal:string};
export function activeLoanEvents<T extends BorrowerEvent>(history:T[]):T[]{
 const reversed=new Set(history.map(e=>e.reverses).filter(Boolean));
 return history.filter(e=>!reversed.has(e.id)&&e.kind!=="reversal");
}
export function outstandingPrincipal(events:BorrowerEvent[]){
 let total=0n;
 for(const event of events){
  if(["opening","disbursed"].includes(event.kind))total+=BigInt(event.principal);
  if(["payment","write_off","default"].includes(event.kind))total-=BigInt(event.principal);
 }
 return total;
}

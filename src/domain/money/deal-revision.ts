import {allocate} from "./engine.mjs";

export interface PreviousOutcome {
  id:string; name:string; ppm:number; collected:string; share:string; remaining:string;
}

export function revisedOutcome(sides:PreviousOutcome[], collector:string, change:bigint) {
  const collected=sides.map(s=>BigInt(s.collected)+(s.id===collector?change:0n));
  const shares=allocate(collected.reduce((a,b)=>a+b,0n),sides.map(s=>BigInt(s.ppm)));
  return sides.map((s,i)=>{
    const balance=shares[i]-collected[i];
    const oldBalance=BigInt(s.share)-BigInt(s.collected);
    const remaining=BigInt(s.remaining)+balance-oldBalance;
    return {id:s.id,ppm:s.ppm,name:s.name,oldShare:s.share,oldRemaining:s.remaining,
      share:String(shares[i]),collected:String(collected[i]),balance:String(balance),remaining:String(remaining)};
  });
}

// Match payers to receivers in frozen side order. Only this book's unpaid
// transfers can require holding its sale proceeds for another side.
export function hostObligations(ids:string[],balances:bigint[],host:string) {
  const due=balances.map(()=>0n), unpaid=balances.slice();
  let receiver=0;
  for(let payer=0;payer<ids.length;payer++){
    while(unpaid[payer]<0n){
      while(receiver<ids.length && unpaid[receiver]<=0n)receiver++;
      if(receiver===ids.length)throw new Error("UNBALANCED_DEAL");
      const amount=unpaid[receiver]<-unpaid[payer]?unpaid[receiver]:-unpaid[payer];
      if(ids[payer]===host)due[receiver]+=amount;
      unpaid[receiver]-=amount;
      unpaid[payer]+=amount;
    }
  }
  return due;
}

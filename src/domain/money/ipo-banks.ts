export interface IpoBank {
 id:string;
 name:string;
 holder:string;
 total:string;
 funds:Record<string,string>;
}

export function sameHolder(a:string,b:string){
 const normalize=(s:string)=>s.normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
 return !!a&&!!b&&normalize(a)!==""&&normalize(a)===normalize(b);
}

// "free" is this book's unrestricted cash. Funds held for someone else
// are usable only for that side's explicit portion of this application.
export function availableCash(bank:IpoBank){
 const free=BigInt(bank.funds.free??0);
 const total=BigInt(bank.total);
 return free<0n||total<0n?0n:free<total?free:total;
}
export function availableFor(bank:IpoBank,us:string,side:string){
 if(side===us)return availableCash(bank);
 const balance=BigInt(bank.funds[side]??0);
 const total=BigInt(bank.total);
 return balance<0n||total<0n?0n:balance<total?balance:total;
}
export function canFund(bank:IpoBank,us:string,amount:bigint,funding:Record<string,string>){
 const parts=Object.entries(funding);
 return amount>0n&&BigInt(bank.total)>=amount&&
  parts.every(([side,n])=>BigInt(n)>0n&&availableFor(bank,us,side)>=BigInt(n))&&
  parts.reduce((sum,[,n])=>sum+BigInt(n),0n)===amount;
}

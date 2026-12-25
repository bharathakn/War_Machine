import {z} from "zod";
import {toMinor} from "./format.ts";
import {convertNative} from "./fx.ts";

export const kinds={
 capital:"Capital",bank:"Bank or cash",hold:"Money on hold",india:"Indian stocks",us:"International stocks",
 commodity:"Commodities",other:"Other investment",ipo:"IPO balance",loan:"Loan given",
 claim:"Other receivable",debt:"Money borrowed",payable:"Owed to a member"
};
export type Kind=keyof typeof kinds;
export const investments:Kind[]=["india","us","commodity","other"];
const money=z.string().trim().max(40);
const date=z.union([z.iso.date(),z.literal("")]);
const text=z.string().trim().max(80);
export const positionSchema=z.strictObject({
 date,acknowledgedDifference:z.string().regex(/^-?\d{1,20}$/).optional(),rows:z.array(z.strictObject({
  kind:z.enum(Object.keys(kinds) as Kind[]),name:text,amount:money,member:z.uuid().optional(),
  withdrawn:money.optional(),retained:money.optional(),cost:money.optional(),holder:text.optional(),
  unit:text.optional(),quantity:money.optional(),currency:z.string().length(3).optional(),rate:money.optional(),
  original:date.optional(),due:date.optional(),interest:money.optional(),basis:z.enum(["percent_month","percent_year"]).optional(),
  note:z.string().trim().max(400).optional(),estimated:z.boolean().optional()
 })).max(150)
});
export type Position=z.infer<typeof positionSchema>;
export type Row=Position["rows"][number];
export type Context={today:string,currency:string,decimals:number,currencies:{code:string,decimals:number}[],members:{id:string,name:string}[]};
export function financialStart(today:string){
 return String(Number(today.slice(0,4))-(today.slice(5,7)<"04"?1:0))+"-04-01";
}
function amount(text:string|undefined,scale:number,signed=false){
 const n=BigInt(toMinor(text||"0",scale));
 if(n<0n&&!signed)throw Error("Enter a positive amount.");
 if(n>1000000000000000n||n< -1000000000000000n)throw Error("Amount too large.");
 return n;
}
// Old gains have already been distributed. Use the agreed value as the starting
// basis, retaining the historical purchase cost separately for reference.
export function calculatePosition(p:Position,c:Context){
 let capital=0n,assets=0n,liabilities=0n;
 const errors:string[]=[],seen=new Set<string>();
 if(!p.date||p.date>c.today)errors.push("Choose a start date up to today.");
 const amounts=p.rows.map((r,index)=>{
  try{
   const isInvestment=investments.includes(r.kind);
   const currency=r.currency||c.currency;
   const scale=c.currencies.find(v=>v.code===currency)?.decimals;
   if(scale===undefined||(!isInvestment&&currency!==c.currency))throw Error("Invalid currency.");
   if(["capital","payable","loan"].includes(r.kind)&&!c.members.some(m=>m.id===r.member))throw Error("Choose an active member.");
   if(!r.name.trim()&&r.kind!=="capital"&&r.kind!=="payable")errors.push("Enter a name for row "+(index+1)+".");
   if(!r.amount.trim())errors.push("Enter an amount for "+(r.name||kinds[r.kind])+".");
   const native=amount(r.amount,scale);
   let value=currency===c.currency?native:BigInt(convertNative({nativeMinor:String(native),rate:r.rate||""},scale,c.decimals));
   if(isInvestment){
    if(!r.cost)errors.push("Enter the original cost in "+c.currency+".");
    amount(r.cost,c.decimals);
    if(r.kind==="commodity"&&(r.quantity||r.unit)&&(!r.unit||!/^\d{1,16}(\.\d{1,8})?$/.test(r.quantity||"")||!/[1-9]/.test(r.quantity!)))throw Error("Enter both quantity and unit.");
   }
   if(r.original&&r.original>p.date)throw Error("The original date must be on or before tracking starts.");
   if(r.due&&r.original&&r.due<r.original)throw Error("Due date precedes the loan.");
   if(amount(r.interest,4)>1000000n)throw Error("Interest rate exceeds 100%.");
   if(r.kind==="capital"){
    if(seen.has(r.member!))throw Error("Enter each member once.");
    seen.add(r.member!);
    value+=amount(r.retained,c.decimals,true)-amount(r.withdrawn,c.decimals);
    if(value<0n||value>1000000000000000n)throw Error("Check net capital.");
    capital+=value;
   }else{
    if(!value&&r.kind!=="bank")errors.push("Enter a non-zero balance for "+(r.name||kinds[r.kind])+".");
    if(["payable","debt"].includes(r.kind))liabilities+=value;
    else assets+=value;
   }
   return {value:String(value),native:String(native)};
  }catch(e){errors.push((r.name||kinds[r.kind])+" · "+(e as Error).message.replaceAll("_"," "));return {value:"0",native:"0"};}
 });
 if(c.members.some(m=>!seen.has(m.id)))errors.push("Enter opening capital for every member.");
 if(!assets)errors.push("Add at least one asset with a balance.");
 const net=assets-liabilities;
 return {amounts,assets:String(assets),liabilities:String(liabilities),capital:String(capital),net:String(net),difference:String(net-capital),errors};
}

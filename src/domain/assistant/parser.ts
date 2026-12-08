import {toMinor} from "../money/format.ts";
export type Named={id:string,name:string,type:string};
const supported={"member.contribute":/\b(contributed|contribute|added)\b/i,"money.transfer":/\b(transfer(?:red)?|move[sd]?)\b/i,"money.charge":/\b(charge[ds]?|fee|spent)\b/i,"loan.give":/\b(lent|lend)\b/i,"loan.record_payment":/\b(repayment|repaid|received.*interest)\b/i,"asset.update_value":/\b(valued|worth)\b/i,"money.income":/\b(income|dividend)\b/i} as const;
export const intents=Object.keys(supported);
export function directIntent(text:string){
 const matches=Object.entries(supported).filter(([,re])=>re.test(text));
 return matches.length===1?matches[0][0]:null;
}
function escaped(value:string){return value.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");}
function occurrences(text:string,name:string){return new RegExp("(?<![\\p{L}\\p{N}_])"+escaped(name)+"(?![\\p{L}\\p{N}_])","giu");}
export function maskText(text:string,names:Named[]){
 let masked=text.replace(/[\w.+-]+@[\w.-]+(?:\.[a-z]{2,})?/gi,"[IDENTIFIER]").replace(/(?<!\d)(?:\+?\d[ -]?){9,}\d(?!\d)/g,"[IDENTIFIER]");
 for(const [i,n] of [...names].sort((a,b)=>b.name.length-a.name.length).entries())if(n.name)masked=masked.replace(occurrences(masked,n.name),"[NAME_"+i+"]");
 return masked;
}
export function extractDraft(text:string,intent:string,names:Named[],decimals:number,today:string){
 const values:Record<string,string>={};
 const amounts=[...text.matchAll(/(?:₹|\b(?:rs\.?|inr))\s*([\d,]+(?:\.\d+)?)(?:\s*(lakh|crore|k)\b)?/gi)];
 if(amounts.length===1){
  const a=amounts[0];try{
   const scale=a[2]?({k:3,lakh:5,crore:7}[a[2].toLowerCase()]??0):0;
   const n=BigInt(toMinor(a[1],decimals+scale));
   if(n>0n && n<=1000000000000000n){
    const field=intent==="asset.update_value"?"valueMinor":intent==="loan.record_payment"?(text.match(/\binterest\b/i)&&!text.match(/\bprincipal\b/i)?"interestMinor":null):"amountMinor";
    if(field)values[field]=String(n);
   }
  }catch{/* Ask for an explicit amount in the form. */}
 }
 const dates=text.match(/\b\d{4}-\d{2}-\d{2}\b|\btoday\b|\byesterday\b/gi)??[];
 if(dates.length===1){const word=dates[0].toLowerCase();values.occurredOn=word==="today"?today:word==="yesterday"?new Date(Date.parse(today+"T00:00:00Z")-86400000).toISOString().slice(0,10):word;}
 const unique=(kind:string,source:string)=>{const ns=names.filter(n=>n.type===kind&&n.name&&occurrences(source,n.name).test(source));return ns.length===1?ns[0].id:null;};
 const sections=text.split(/\bto\b/i);
 const bank=unique("bank",intent==="money.transfer"?sections[0]:text);if(bank)values.bank=bank;
 if(intent==="money.transfer"&&sections.length===2){const to=unique("bank",sections[1]);if(to)values.otherBank=to;}
 for(const [type,key] of [["member","member"],["party","borrower"],["asset","asset"],["loans","loansSection"]]){
  const matched=unique(type,text);if(matched)values[key]=matched;
 }
 return values;
}

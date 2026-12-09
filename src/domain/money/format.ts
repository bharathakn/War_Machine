export function toMinor(text:string,decimals=2):string{
 const value=text.trim();
 if(!/^-?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d+)?$/.test(value))throw new Error("Enter a valid amount.");
 const [whole,fraction=""]=value.replaceAll(",","").split(".");
 if(fraction.length>decimals)throw new Error("Too many decimal places.");
 return String(BigInt(whole+fraction.padEnd(decimals,"0")));
}
export function displayMoney(amount:string,currency="INR",decimals=2){
 const value=BigInt(amount),abs=value<0n?-value:value,scale=10n**BigInt(decimals);
 const fmt=new Intl.NumberFormat("en-IN",{style:"currency",currency,minimumFractionDigits:decimals,maximumFractionDigits:decimals});
 const parts=fmt.formatToParts(abs/scale);
 return (value<0n?"−":"")+parts.map(p=>p.type==="fraction"?String(abs%scale).padStart(decimals,"0"):p.value).join("");
}

export function decimalAmount(amount:string,decimals:number){
 const value=BigInt(amount);
 const digits=(value<0n?-value:value).toString().padStart(decimals+1,"0");
 const decimal=decimals?digits.slice(0,-decimals)+"."+digits.slice(-decimals):digits;
 return (value<0n?"-":"")+decimal;
}

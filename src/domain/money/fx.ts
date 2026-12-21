import type {Field} from "../../contracts/commands.ts";

export interface Quote {nativeMinor:string;rate:string}
export interface CurrencySection {id:string;currency:string;decimals:number}
export type FxSlot = {key:string;field:Field;section:CurrencySection;label:string};
export type FxInput = Record<string,Quote>;

// The exchange rate is book major units per native major unit. Round once, in book minor units.
export function convertNative({nativeMinor,rate}:Quote,nativeDecimals:number,bookDecimals:number) {
 if(!/^(0|[1-9]\d{0,15})$/.test(nativeMinor)||BigInt(nativeMinor)>1000000000000000n)throw new Error("INVALID_NATIVE_AMOUNT");
 if(!/^(0|[1-9]\d{0,13})(\.\d{1,10})?$/.test(rate))throw new Error("INVALID_EXCHANGE_RATE");
 const [whole,fraction=""]=rate.split(".");
 const multiplier=BigInt(whole+fraction);
 if(!multiplier)throw new Error("INVALID_EXCHANGE_RATE");
 const numerator=BigInt(nativeMinor)*multiplier*10n**BigInt(bookDecimals);
 const denominator=10n**BigInt(nativeDecimals+fraction.length);
 const amount=(2n*numerator+denominator)/(2n*denominator);
 if(amount>1000000000000000n)throw new Error("CONVERTED_AMOUNT_TOO_LARGE");
 if(!amount&&BigInt(nativeMinor))throw new Error("BELOW_BOOK_PRECISION");
 return String(amount);
}

export function fxSlots(type:string,selected:Record<string,string>,sections:CurrencySection[],bookCurrency:string) {
 const slots:FxSlot[]=[];
 function add(key:string,role:string,field:Field,label:string) {
  const section=sections.find(s=>s.id===selected[role]);
  if(section&&section.currency!==bookCurrency)slots.push({key,field,section,label});
 }
 if(!type.startsWith("loan.")&&!type.startsWith("deal.")){
  add("bank","bank","amountMinor","Bank amount");
  add("otherBank","otherBank","amountMinor","Destination amount");
  add("hold","hold","amountMinor","Hold amount");
 }
 if(type==="asset.deposit")add("asset","asset","amountMinor","Deposit");
 if(type==="asset.withdraw"){
  add("proceeds","asset","amountMinor","Withdrawal proceeds");
  add("asset","asset","principalMinor","Cost released at its recorded rate");
 }
 if(type==="setup.opening_asset")add("asset","asset","costMinor","Opening cost");
 if(["setup.opening_asset","asset.update_value","asset.correct_value"].includes(type)&&selected.valueAction!=="void")
  add("value","asset","valueMinor","Statement value");
 return slots;
}

export function convertedFields(slots:FxSlot[],quotes:FxInput,bookDecimals:number,depositFee=0n) {
 const result:Partial<Record<Field,string>>={};
 for(const slot of slots){
  if(!Object.hasOwn(quotes,slot.key))throw new Error("NATIVE_AMOUNT_AND_RATE_REQUIRED");
  const converted=convertNative(quotes[slot.key],slot.section.decimals,bookDecimals);
  const amount=slot.key==="bank"?String(BigInt(converted)-depositFee):converted;
  if(slot.key==="bank"&&BigInt(amount)<=0n)throw new Error("BANK_DEBIT_MUST_EXCEED_CHARGES");
  if(result[slot.field]!==undefined&&result[slot.field]!==amount)throw new Error("CONVERTED_AMOUNTS_DIFFER");
  result[slot.field]=amount;
 }
 if(Object.keys(quotes).length!==slots.length)throw new Error("UNEXPECTED_CURRENCY_QUOTE");
 return result;
}

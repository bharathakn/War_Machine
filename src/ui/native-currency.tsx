"use client";
import {convertNative,type FxSlot} from "@/domain/money/fx";
import {decimalAmount,displayMoney,toMinor} from "@/domain/money/format";
import type {BookData,NativeDisplay} from "./types";
import {useState} from "react";

export function CurrencyAmount({slot,data,initialAmount="",initialRate=""}:{slot:FxSlot;data:BookData;initialAmount?:string;initialRate?:string}){
 const [amount,setAmount]=useState(initialAmount),[rate,setRate]=useState(initialRate);
 const {currency,decimals}=slot.section;
 let converted="";
 if(amount&&rate){
  try{converted=displayMoney(convertNative({nativeMinor:toMinor(amount,decimals),rate},decimals,data.book.decimals),data.book.currency,data.book.decimals);}
  catch(e){converted=(e as Error).message.replaceAll("_"," ").toLowerCase();}
 }
 return <fieldset><legend>{slot.label}</legend>
  <label>Amount in {currency}<input name={"native-"+slot.key} value={amount} onChange={e=>setAmount(e.target.value)} inputMode="decimal" required/></label>
  <label>{data.book.currency} per 1 {currency}<input name={"rate-"+slot.key} value={rate} onChange={e=>setRate(e.target.value)} inputMode="decimal" required/></label>
  {converted&&<output aria-live="polite">{converted}</output>}
 </fieldset>;
}
export function NativeDetails({line,data}:{line:NativeDisplay;data:BookData}){
 if(!line.native_currency||line.native_minor===undefined)return null;
 const currency=line.native_currency,decimals=data.currencies.find(c=>c.code===currency)!.decimals;
 return <small>{decimalAmount(line.native_minor,decimals)} {currency} at {line.fx_rate} {data.book.currency} per {currency}
  {line.movement_native_abs!==undefined&&" · proceeds "+decimalAmount(line.movement_native_abs,decimals)+" "+currency+" at "+line.movement_fx_rate}
 </small>;
}

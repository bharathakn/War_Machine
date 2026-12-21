import "server-only";
import {z} from "zod";
import type {Connection} from "./db";
import type {Payload} from "@/contracts/commands";
import type {Recipe} from "@/domain/commands/recipes";
import {convertedFields,fxSlots,type FxInput} from "@/domain/money/fx";
import {HttpError} from "./http";

const input=z.record(z.string(),z.strictObject({nativeMinor:z.string(),rate:z.string()}));
export async function applyCurrency(db:Connection,book:string,type:string,p:Payload,recipe:Recipe){
 const ids=[...new Set([...recipe.lines,...recipe.values??[]].map(l=>l.section_id).filter(Boolean))];
 if(!ids.length&&!p.fx)return;
 const {rows:sections}=await db.query(`select s.id,s.type,s.currency,c.decimals,b.currency book_currency,bc.decimals book_decimals
  from app.sections s join app.books b on b.id=s.book_id join app.currencies c on c.code=s.currency
  join app.currencies bc on bc.code=b.currency where s.book_id=$1 and s.id=any($2::uuid[])`,[book,ids]);
 if(p.tradeCurrency){
  const asset=sections.find(s=>s.id===p.asset);
  const currency=(await db.query("select decimals from app.currencies where code=$1",[p.tradeCurrency])).rows[0];
  if(!currency||asset?.type!=="investment")throw new HttpError(422,"INVALID_BROKER_CURRENCY");
  asset.currency=p.tradeCurrency;
  asset.decimals=currency.decimals;
 }
 if(!sections.length&&!p.fx)return;
 const foreign=sections.filter(s=>s.currency!==s.book_currency);
 if(!foreign.length&&!p.fx)return;
 if(foreign.length&&(type.startsWith("loan.")||type.startsWith("deal.")))throw new HttpError(422,"USE_BOOK_CURRENCY_BANK");
 const selected=type==="asset.correct_value"?{...p,asset:recipe.values![0].section_id}:p;
 const slots=fxSlots(type,selected,sections.map(s=>({id:s.id,currency:s.currency,decimals:s.decimals})),sections[0]?.book_currency);
 const quotes:FxInput=p.fx?input.parse(JSON.parse(p.fx)):{};
 try{
  const fields=convertedFields(slots,quotes,sections[0]?.book_decimals,type==="asset.deposit"?BigInt(p.feeMinor??0):0n);
  for(const [key,amount] of Object.entries(fields))if(p[key]!==amount)throw new Error("CONVERTED_AMOUNT_MISMATCH");
 }catch(e){throw new HttpError(422,(e as Error).message);}
 for(const slot of slots){
  const {nativeMinor,rate}=quotes[slot.key];
  const native={native_minor:nativeMinor,native_currency:slot.section.currency,fx_rate:rate};
  if(slot.key==="value"){Object.assign(recipe.values![0],native);continue;}
  for(const line of recipe.lines.filter(l=>l.section_id===slot.section.id)){
   if(slot.key==="proceeds"){
    if(line.account==="asset_cost"){line.movement_native_abs=nativeMinor;line.movement_fx_rate=rate;}
    continue;
   }
   if(!["cash","asset_cost","on_hold"].includes(line.account))continue;
   if(type==="money.transfer"&&p.bank===p.otherBank)throw new HttpError(422,"SAME_DESTINATION");
   Object.assign(line,native,{native_minor:String((BigInt(line.amount_minor)<0n?-1n:1n)*BigInt(nativeMinor))});
  }
 }
}

// Check every affected day, including later entries when an earlier receipt is corrected.
export async function checkNativeBalances(db:Connection,book:string,effects:(Recipe["lines"][number]&{occurred_on:string})[]){
 const changes=effects.filter(l=>l.native_currency&&["cash","on_hold"].includes(l.account));
 if(!changes.length)return;
 const {rows:[bad]}=await db.query(`with changes as (
    select * from jsonb_to_recordset($2::jsonb) as x(section_id uuid,purpose_id uuid,occurred_on date,amount_minor bigint,native_minor bigint)
  ), movements as (
    select l.section_id,l.purpose_id,e.occurred_on,l.amount_minor,l.native_minor
    from app.entry_lines l join app.entries e on e.id=l.entry_id
    where l.book_id=$1 and l.account in ('cash','on_hold') and l.native_minor is not null
    and l.section_id in (select section_id from changes)
    union all select * from changes
  ), daily as (
    select section_id,purpose_id,occurred_on,sum(amount_minor) b,sum(native_minor) n from movements
    group by section_id,purpose_id,occurred_on
  ), balances as (
    select purpose_id,sum(b) over w booked,sum(n) over w native from daily
    window w as (partition by section_id,purpose_id order by occurred_on)
  ) select case when purpose_id is not null and native<0 then 'PURPOSE_INSUFFICIENT'
    else 'USE_RECORDED_COST_AND_SEPARATE_CONVERSION_DIFFERENCE' end as reason
    from balances where (purpose_id is not null and native<0) or (native=0 and booked<>0)
    or (native<>0 and sign(native)<>sign(booked)) limit 1`,[book,JSON.stringify(changes)]);
 if(bad)throw new HttpError(422,bad.reason);
}

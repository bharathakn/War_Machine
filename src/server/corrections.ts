import "server-only";
import {HttpError} from "./http";
import type {Connection} from "./db";
import type {Payload} from "@/contracts/commands";
import {derive,type Line} from "@/domain/commands/recipes";
import {parsePayload} from "@/domain/commands/parse";

export async function correctable(db:Connection,book:string,entry:string){
 const {rows:[record]}=await db.query(`with recursive history as (
   select id, command_id, replaces_entry_id from app.entries where id=$1 and book_id=$2
   union all
   select parent.id, parent.command_id, parent.replaces_entry_id
   from app.entries parent join history child on parent.id=child.replaces_entry_id
   where parent.book_id=$2
 )
 select e.id,e.kind,e.occurred_on::text,e.verification,e.recorded_by,c.type,c.payload,e.note,
 exists(select 1 from app.entries n where n.reverses_entry_id=e.id) reversed,
 exists(select 1 from app.entries n where n.replaces_entry_id=e.id) replaced
 from app.entries e join history root on root.replaces_entry_id is null
 join app.commands c on c.id=root.command_id where e.id=$1 and e.book_id=$2`,[entry,book]);
 if(!record)throw new HttpError(404,"NOT_FOUND");
 if(!/^(?:member\.|money\.|hold\.|asset\.(?:deposit|withdraw)|setup\.(?:opening_(?:cash|hold|capital|payable)|classify_difference))/.test(record.type))throw new HttpError(422,"RELATED_FACTS_REQUIRE_CORRECTION");
 return record;
}
export async function correctionRecipe(db:Connection,book:string,type:string,p:Payload){
 const original=await correctable(db,book,p.entry);
 if(original.occurred_on!==p.occurredOn||original.replaced||original.reversed!==(type==="entry.restore"))throw new HttpError(409,"ENTRY_ALREADY_CHANGED");
 if(p.note.trim().length<3)throw new HttpError(422,"REASON_REQUIRED");
 const {rows}=await db.query("select account,amount_minor,section_id,purpose_id,member_id,value_delta,quantity from app.entry_lines where entry_id=$1 order by line_no",[p.entry]);
 const lines=rows.map(l=>Object.fromEntries(Object.entries(l).filter(([,v])=>v!==null))) as Line[];
 const inverse=lines.map(l=>({...l,amount_minor:String(-BigInt(l.amount_minor)),...(l.quantity?{quantity:l.quantity.startsWith("-")?l.quantity.slice(1):"-"+l.quantity}:{}),...(l.value_delta===undefined?{}:{value_delta:String(-BigInt(l.value_delta))})}));
 const sensitive=lines.some(l=>l.account.startsWith("capital")||["prior_profit","opening_difference"].includes(l.account));
 const approval=sensitive?"contribution_change":undefined;
 if(type==="entry.restore")return {kind:original.kind,lines,approval};
 if(type==="entry.archive")return {kind:"reversal",lines:inverse,approval};
 if(!original.payload.amountMinor)throw new HttpError(422,"AMOUNT_CANNOT_BE_AMENDED");
 const payload=parsePayload(original.type,{...original.payload,amountMinor:p.amountMinor});
 const replacement=derive(original.type,payload,p.entry);
 const units=lines.find(l=>l.quantity)?.quantity;
 if(units)for(const line of replacement.lines)if(line.account==="asset_cost")line.quantity=units;
 return {kind:"reversal",lines:inverse,approval,second:{kind:replacement.kind,lines:replacement.lines}};
}

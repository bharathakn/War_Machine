import "server-only";
import type {Connection} from "./db";
import type {Payload} from "@/contracts/commands";
import {allocate,checkpointAfter,replayUnits,shareByUnits,splitAmount,sum,timeWeights} from "@/domain/money/engine.mjs";
import {HttpError} from "./http";

export async function calculateSplit(db:Connection, book:string, p:Payload) {
 if(!(await db.query("select 1 from app.books where id=$1 and kind='partnership'",[book])).rowCount)
  throw new HttpError(422,"PARTNERSHIP_REQUIRED");
 const to=p.occurredOn;
 if(p.fromOn>to) throw new HttpError(422,"INVALID_PERIOD");
 const rows=async (sql:string,args:unknown[]=[book,to])=>(await db.query(sql,args)).rows;
 const totals=(await rows("select * from app.book_totals($1,$2)"))[0];
 const prior=(await rows("select id,to_on::text,as_of_seq,carried_after from app.profit_splits where book_id=$1 and status='locked' order by to_on desc limit 1",[book]))[0];
 if(prior && p.fromOn<=prior.to_on)throw new HttpError(422,"PERIOD_OVERLAP");
 if(BigInt(totals.opening_difference)!==0n)throw new HttpError(422,"OPENING_UNRESOLVED");
 const members=(await rows(`select m.id from app.book_members m where m.book_id=$1 and m.status='active' and m.role in ('admin','member')
  and ((m.joined_at at time zone (select time_zone from app.books where id=$1))::date <= $2 or exists(
   select from app.commands c where c.book_id=$1 and c.type='position.start' and c.status='posted'
   and c.payload#>'{position,rows}' @> jsonb_build_array(jsonb_build_object('kind','capital','member',m.id))))
  order by m.joined_at,m.id`)).map(r=>String(r.id));
 if(!members.length)throw new HttpError(422,"NO_PARTICIPANTS");
 const positions=await rows("select id,seq,occurred_on::text as day,reverses_entry_id,command_id in (select id from app.commands where book_id=$1 and type='position.start') as opening from app.entries where book_id=$1 and occurred_on <= $2 order by seq");
 const lines=await rows("select l.entry_id,l.account,l.amount_minor,l.member_id,l.section_id,l.value_delta from app.entry_lines l join app.entries e on e.id=l.entry_id where l.book_id=$1 and e.occurred_on <= $2 order by l.entry_id,l.line_no");
 const grouped=new Map<string,typeof lines>();
 for(const l of lines){const list=grouped.get(l.entry_id)??[];list.push(l);grouped.set(l.entry_id,list);}
 const entries=positions.map(e=>({opening:e.opening,id:e.id,seq:Number(e.seq),on:e.day,reverses:e.reverses_entry_id,lines:(grouped.get(e.id)??[]).map(l=>({account:l.account,amount:BigInt(l.amount_minor),member:l.member_id,section:l.section_id,valueDelta:BigInt(l.value_delta??0)}))}));
 const values=(await rows("select id,section_id,as_of::text,position_seq,value_minor,supersedes_id from app.valuations where book_id=$1 and as_of <= $2")).map(v=>({id:v.id,section:v.section_id,on:v.as_of,position:Number(v.position_seq),value:v.value_minor===null?null:BigInt(v.value_minor),supersedes:v.supersedes_id}));
 const classes=new Map<string,string>((await rows("select code,class from app.account_codes",[])).map(r=>[r.code,r.class]));
 const checkpoints=prior?await rows("select member_id, (units_after*1000000000000)::numeric(38,0)::text as units from app.profit_split_shares where split_id=$1",[prior.id]):[];
 const universe=Array.from(new Set([...members,...lines.filter(l=>l.member_id && l.account.startsWith("capital")).map(l=>String(l.member_id))]));
 const checkpoint=prior?{to:prior.to_on,seq:Number(prior.as_of_seq),units:new Map(checkpoints.map(r=>[String(r.member_id),BigInt(r.units??0)]))}:null;
 const caps=await rows("select member_id,capital,contributed,withdrawn from app.member_capital($1,$2)");
 const cap=new Map(caps.map(r=>[String(r.member_id),r]));
 const capital=members.map(m=>BigInt(cap.get(m)?.capital??0));
 let replay;
 try {
   if(checkpoints.some(r=>r.units===null))throw new Error("UNITS_UNAVAILABLE");
   replay=replayUnits({members:universe,entries,values,classes,to,checkpoint});
 } catch(e){if(p.splitMethod==="units")throw new HttpError(422,"UNITS_UNAVAILABLE");}
 const earlier=(await rows("select (select realised from app.book_totals($1,$2::date-1))-coalesce((select sum(realised_minor) from app.profit_splits where book_id=$1 and status='locked'),0) as amount, (select realised from app.book_totals($1,$2::date-1)) as before",[book,p.fromOn]))[0];
 const carried=BigInt(prior?.carried_after??0);
 const calc=splitAmount({realised:BigInt(totals.realised)-BigInt(earlier.before),earlier:BigInt(earlier.amount),unrealised:BigInt(totals.unrealised),carried,basis:p.planBasis});
 let weights=members.map(()=>1n);
 if(p.splitMethod==="contribution")weights=members.map(m=>{const r=cap.get(m);const n=BigInt(r?.contributed??0)-BigInt(r?.withdrawn??0);return n>0n?n:0n;});
 if(p.splitMethod==="time_amount")weights=timeWeights(members,entries.flatMap(e=>e.lines.filter(l=>["capital_contribution","capital_withdrawal"].includes(l.account)).map(l=>({member:l.member,on:e.on,amount:-l.amount}))),p.fromOn,to);
 if(p.splitMethod==="custom"){
   weights=(p.percentages??"").split(",").map(v=>BigInt(v));
   if(weights.length!==members.length||sum(weights)!==1000000n)throw new HttpError(422,"PERCENTAGES_MUST_TOTAL_100");
 }
 if(p.splitMethod==="units")weights=replay!.units.slice(0,members.length);
 if(!sum(weights)&&calc.amount!==0n)throw new HttpError(422,"NO_WEIGHTS_CHOOSE_EQUAL_OR_CUSTOM_SHARES");
 const equity=replay?.equity.slice(0,members.length)??capital;
 const gains=equity.map((v,i)=>v-capital[i]);
 const shares=p.splitMethod==="units"?shareByUnits(calc.amount,gains,weights):allocate(calc.amount,weights);
 const after=checkpointAfter({method:p.splitMethod,shares,capital,equity,pool:BigInt(totals.total_value),weights});
 return {amount:String(calc.amount),carried:String(carried),carriedAfter:String(calc.carriedAfter),realised:String(calc.realisedPart),earlier:String(earlier.amount),
  members:members.map((id,i)=>({id,amount:String(shares[i]),weight:String(weights[i]),capitalAfter:String(capital[i]+shares[i]),gain:String(gains[i]),unitsAfter:after?((after[i]<0n?"-":"")+(after[i]<0n?-after[i]:after[i]).toString().padStart(13,"0").replace(/(\d{12})$/,".$1")):null}))};
}

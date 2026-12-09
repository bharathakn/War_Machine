import "server-only";
import {z} from "zod";
import type {Connection} from "./db";
import {HttpError} from "./http";
import type {Payload} from "@/contracts/commands";
import type {Recipe,Line} from "@/domain/commands/recipes";
import {allocate} from "@/domain/money/engine.mjs";

const name=z.string().trim().min(1).max(80), uuid=z.uuid(),date=z.iso.date();
export async function configureDeal(db:Connection,book:string,action:string,body:unknown){
 const query=async(q:string,args:unknown[])=>(await db.query(q,args)).rows;
 if(action==="deals"){
  const p=z.strictObject({name,section:uuid,parties:z.array(uuid).min(1).max(19),shares:z.array(z.number().int().min(0).max(1000000)).max(20).optional()}).parse(body);
  if(new Set(p.parties).size!==p.parties.length)throw new HttpError(422,"DUPLICATE_SIDE");
  const weights=p.shares??allocate(1000000n,Array(p.parties.length+1).fill(1n)).map(Number);
  if(weights.length!==p.parties.length+1||weights.reduce((a,b)=>a+b,0)!==1000000)throw new HttpError(422,"INVALID_RATIOS");
  const [deal]=await query("insert into app.deals(book_id,section_id,name) values($1,$2,$3) returning id",[book,p.section,p.name]);
  for(const [i,party] of [null,...p.parties].entries()){
   const [side]=await query("insert into app.deal_sides(book_id,deal_id,is_self,name,party_id,share_ppm,position) values($1,$2,$3,coalesce((select display_name from app.parties where id=$4 and book_id=$1),(select name from app.books where id=$1)),$4,$5,$6) returning id,name",[book,deal.id,!party,party,weights[i],i+1]);
   if(party)await query("insert into app.purposes(book_id,kind,name,held_key) values($1,'held',$2,$3)",[book,"Held for "+side.name,"deal:"+deal.id+":side:"+side.id]);
  }
  await query("insert into app.purposes(book_id,kind,name,held_key) values($1,'held','IPO result to share',$2)",[book,"deal:"+deal.id+":pending"]);
  return deal;
 }
 if(action==="deal-rounds"){
  const p=z.strictObject({name,deal:uuid,on:date}).parse(body);
  const [r]=await query("insert into app.deal_rounds(book_id,deal_id,name,opened_on) select $1,d.id,$3,$4 from app.deals d join app.books b on b.id=d.book_id where d.book_id=$1 and d.id=$2 and d.status='active' and $4 between b.start_date and app.book_today(b.id) returning id",[book,p.deal,p.name,p.on]);
  if(!r)throw new HttpError(422,"INVALID_ROUND");
  await query("insert into app.deal_round_sides(book_id,round_id,deal_id,side_id,share_ppm) select book_id,$1,deal_id,id,share_ppm from app.deal_sides where deal_id=$2 and archived_at is null",[r.id,p.deal]);return r;
 }
 const p=z.strictObject({deal:uuid,label:name,holder:name,side:uuid,institution:name.optional(),operator:name.optional()}).parse(body);
 const [account]=await query("insert into app.application_accounts(book_id,label,holder_name,operator_name,institution) values($1,$2,$3,$4,$5) returning id",[book,p.label,p.holder,p.operator,p.institution]);
 return (await query("insert into app.deal_accounts(book_id,deal_id,account_id,responsible_side_id) values($1,$2,$3,$4) returning id",[book,p.deal,account.id,p.side]))[0];
}
type Outcome={id:string,share:string,collected:string,balance:string,ppm:number};
export type DealFact={deal:string,us:string,applying?:string,funded?:Record<string,string>,outcome?:Outcome[],cost?:string,side?:string};
export async function dealRecipe(db:Connection,book:string,id:string,type:string,p:Payload):Promise<{recipe:Recipe,fact:DealFact}>{
 const q=async(sql:string,args:unknown[])=>(await db.query(sql,args)).rows;
 const [round]=await q("select id,deal_id,status,opened_on::text from app.deal_rounds where book_id=$1 and id=$2",[book,p.round]);
 if(!round||p.occurredOn<round.opened_on||(type==="deal.settle"?round.status!=="finalised":round.status!=="open"))throw new HttpError(422,"ROUND_UNAVAILABLE");
 const deal=round.deal_id, sides=await q(`select s.id,s.is_self,r.share_ppm,p.id as held from app.deal_round_sides r join app.deal_sides s on s.id=r.side_id left join app.purposes p on p.book_id=s.book_id and p.held_key='deal:'||s.deal_id||':side:'||s.id where r.round_id=$1 order by s.position`,[p.round]);
 const us=sides.find(s=>s.is_self)?.id;
 if(!us||[p.side,p.fromSide,p.toSide,p.fundingSide].some(side=>side&&!sides.some(s=>s.id===side)))throw new HttpError(422,"INVALID_DEAL_SIDE");
 const fact:DealFact={deal,us},lines:Line[]=[];
 const [pending]=await q("select id from app.purposes where book_id=$1 and held_key=$2",[book,"deal:"+deal+":pending"]);
 const held=(side:string)=>sides.find(s=>s.id===side)?.held??undefined;
 const add=(account:string,amount:bigint,dimensions:Partial<Line>)=>{if(amount)lines.push({account,amount_minor:String(amount),...dimensions});};
 const cash=(amount:bigint,purpose?:string,bank=p.bank)=>{if(!bank)throw new HttpError(422,"BANK_REQUIRED");add("cash",amount,{section_id:bank,purpose_id:purpose});};
 const line=(account:string,n:bigint,side?:string)=>add(account,n,side?{deal_id:deal,side_id:side}:{deal_id:deal,round_id:p.round});
 const ipo=(account:string,n:bigint)=>add(account,n,{deal_id:deal,round_id:p.round,application_id:p.application??id});
 const recipe=(kind:string)=>({recipe:{kind,lines},fact});
 const amount=BigInt(p.amountMinor??0),cost=BigInt(p.costMinor??0);
 if(type==="deal.transfer"||type==="deal.settle"){
  if(p.fromSide===p.toSide)throw new HttpError(422,"SAME_SIDE");
  const sending=p.fromSide===us,receiving=p.toSide===us;
  if(type==="deal.transfer"){
   if(sending){cash(-amount);line("deal_sent",amount,p.toSide);}
   if(receiving){cash(amount,held(p.fromSide));line("held_for_side",-amount,p.fromSide);}
   return recipe("deal_transfer");
  }
  const principal=BigInt(p.principalMinor),profit=BigInt(p.profitMinor);
  if(!(principal+profit))throw new HttpError(422,"AMOUNT_REQUIRED");
  const from=p.fromSide,to=p.toSide;
  if(profit){
   const results=await q(`select o.side_id,(o.balance_minor+coalesce((select sum(case when t.from_side_id=o.side_id then t.amount_minor else -t.amount_minor end) from app.deal_transfers t where t.round_id=o.round_id and t.kind='settlement' and o.side_id in (t.to_side_id,t.from_side_id)),0))::text remaining from app.deal_outcomes o where round_id=$1 and revision=(select max(revision) from app.deal_outcomes where round_id=$1)`,[p.round]);
   if(profit>-BigInt(results.find(s=>s.side_id===from)?.remaining??0)||profit>BigInt(results.find(s=>s.side_id===to)?.remaining??0))throw new HttpError(422,"EXCEEDS_SETTLEMENT");
  }
  if(sending||receiving){
   const other=sending?to:from;
   const [balances]=await q("select coalesce(sum(balance) filter(where account='deal_sent'),0) sent,coalesce(-sum(balance) filter(where account='held_for_side'),0) held from app.balances($1,$2) where deal_id=$3 and side_id=$4",[book,p.occurredOn,deal,other]);
   if(principal>BigInt(sending?balances.held:balances.sent))throw new HttpError(422,"EXCEEDS_HELD_PRINCIPAL");
   line(sending?"held_for_side":"deal_sent",sending?principal:-principal,other);
   line("deal_settlement",sending?profit:-profit,other);
   if(sending){
    const [available]=await q("select coalesce(sum(balance),0) n from app.balances($1,$2) where account='cash' and section_id=$3 and purpose_id=$4",[book,p.occurredOn,p.bank,held(other)]);
    const retained=BigInt(available.n)<principal+profit?BigInt(available.n):principal+profit;
    cash(-retained,held(other));cash(retained-principal-profit);
   }else cash(principal+profit);
  }
  return recipe("deal_settle");
 }
 if(type==="deal.apply"){
  const [a]=await q("select responsible_side_id from app.deal_accounts where id=$1 and book_id=$2 and deal_id=$3 and archived_at is null",[p.dealAccount,book,deal]);
  if(!a)throw new HttpError(422,"INVALID_APPLICATION_ACCOUNT");
  if((await q("select id from app.deal_applications where round_id=$1 and deal_account_id=$2",[p.round,p.dealAccount])).length)throw new HttpError(409,"ACCOUNT_ALREADY_APPLIED");
  const funded:Record<string,string>=p.fundedBy?z.record(z.uuid(),z.string().regex(/^[1-9]\d{0,15}$/)).parse(JSON.parse(p.fundedBy)):{[p.fundingSide??a.responsible_side_id]:p.amountMinor};
  if(Object.keys(funded).some(s=>!sides.some(r=>r.id===s))||Object.values(funded).reduce((n,v)=>n+BigInt(v),0n)!==amount)throw new HttpError(422,"FUNDING_MUST_MATCH");
  fact.applying=a.responsible_side_id;fact.funded=funded;
  if(fact.applying===us){ipo("ipo_blocked",amount);for(const [side,n] of Object.entries(funded))cash(-BigInt(n),held(side));}
  return recipe("deal_block");
 }
 if(type==="deal.result"||type==="deal.sale"){
  const [application]=await q("select a.*,a.applied_on::text as day from app.deal_applications a where a.id=$1 and a.round_id=$2",[p.application,p.round]);
  if(!application||p.occurredOn<application.day)throw new HttpError(422,"INVALID_APPLICATION");
  const [result]=await q("select shares::text,cost_minor,result_on::text from app.deal_results where application_id=$1",[p.application]);
  const blocked=BigInt(application.amount_minor),ours=application.applying_side_id===us;
  const parts=Object.entries(application.funded_by as Record<string,string>).sort(([a],[b])=>a.localeCompare(b));
  const refund=(n:bigint)=>{const allocation=allocate(n,parts.map(([,v])=>BigInt(v)));parts.forEach(([side],i)=>cash(allocation[i],held(side)));};
  if(type==="deal.result"){
   if(result||cost>blocked||(p.outcome==="allotted"?(!cost||!p.shares):cost!==0n||!!p.shares))throw new HttpError(422,"INVALID_RESULT");
   if(ours){ipo("ipo_blocked",-blocked);ipo("ipo_shares",cost);refund(blocked-cost);}
   return recipe(cost?"deal_allot":"deal_release");
  }
  if(!result?.shares||result.result_on>p.occurredOn)throw new HttpError(422,"ALLOTMENT_REQUIRED");
  const [available]=await q("select ($2::numeric-coalesce(sum(shares),0))*10000 as remaining,$3::bigint-coalesce(sum(cost_minor),0) as cost,max(occurred_on)::text last_sale from app.deal_proceeds where application_id=$1 and kind='sale'",[p.application,result.shares,result.cost_minor]);
  const quantity=(v:string)=>{const [a,b=""]=v.split(".");return BigInt(a+b.padEnd(4,"0"));};
  const units=quantity(p.shares),left=BigInt(available.remaining.split(".")[0]);
  if(units>left||available.last_sale>p.occurredOn)throw new HttpError(422,"EXCEEDS_ALLOTMENT");
  const basis=allocate(BigInt(available.cost),[units,left-units])[0],net=amount-BigInt(p.feeMinor??0);
  if(net<0n)throw new HttpError(422,"CHARGE_EXCEEDS_PROCEEDS");
  fact.cost=String(basis);const gain=net-basis;
  if(ours)ipo("ipo_shares",-basis);
  if(p.side===us){
   if(ours){if(gain>=0n)refund(basis);else refund(net);}
   else{cash(basis,held(application.applying_side_id));line("held_for_side",-basis,application.applying_side_id);}
   if(gain>0n)cash(gain,pending.id);else if(!ours)cash(gain);
   line("deal_pending",-gain);
  }else if(ours)line("deal_sent",basis,p.side);
  return recipe("deal_sale");
 }
 if(type==="deal.charge"){
  if(p.side===us){line("deal_pending",amount);cash(-amount,p.purpose);}
  return recipe("deal_sale");
 }
 if(type==="deal.cancel"){
  if((await q("select 1 from app.deal_applications a where a.round_id=$1 and not exists(select 1 from app.deal_results r where r.application_id=a.id and r.outcome in ('not_allotted','cancelled')) limit 1",[p.round])).length||(await q("select 1 from app.deal_proceeds where round_id=$1 limit 1",[p.round])).length)throw new HttpError(422,"UNRESOLVED_APPLICATIONS");
  return recipe("deal_release");
 }
 if(type!=="deal.finalise")throw new HttpError(422,"UNKNOWN_COMMAND");
 const [{unresolved,latest}]=await q(`select exists(select 1 from app.deal_applications a left join app.deal_results r on r.application_id=a.id where a.round_id=$1 and (r.id is null or coalesce(r.shares,0)<>coalesce((select sum(shares) from app.deal_proceeds s where s.application_id=a.id),0))) unresolved,
 greatest((select max(occurred_on) from app.deal_proceeds where round_id=$1),(select max(result_on) from app.deal_results r join app.deal_applications a on a.id=r.application_id where a.round_id=$1))::text latest`,[p.round]);
 if(unresolved||latest>p.occurredOn)throw new HttpError(422,"UNRESOLVED_APPLICATIONS");
 const proceeds=await q("select collected_by_side_id as id,sum(proceeds_minor-charges_minor-cost_minor) collected from app.deal_proceeds where round_id=$1 group by collected_by_side_id",[p.round]);
 const collected=sides.map(s=>BigInt(proceeds.find(r=>r.id===s.id)?.collected??0)),shares=allocate(collected.reduce((a,b)=>a+b,0n),sides.map(s=>BigInt(s.share_ppm)));
 fact.outcome=sides.map((s,i)=>({id:s.id,ppm:s.share_ppm,collected:String(collected[i]),share:String(shares[i]),balance:String(shares[i]-collected[i])}));
 for(const r of fact.outcome){if(r.id===us){line("deal_pending",BigInt(r.collected));line("deal_profit",-BigInt(r.share));}else line("deal_settlement",-BigInt(r.balance),r.id);}
 // Only relabel money currently held as a pending result in this round's banks.
 const pots=await q("select l.section_id,sum(l.amount_minor) as n from app.entry_lines l join app.deal_proceeds dp on dp.entry_id=l.entry_id where dp.round_id=$1 and l.account='cash' and l.purpose_id=$2 group by l.section_id order by l.section_id",[p.round,pending.id]);
 const mine=fact.outcome.find(s=>s.id===us)!;
 let owing=BigInt(mine.balance)<0n?-BigInt(mine.balance):0n;
 const obligations=fact.outcome.filter(s=>s.id!==us&&BigInt(s.balance)>0n).map(s=>({side:s.id,left:BigInt(s.balance)}));
 for(const pot of pots){
  let n=BigInt(pot.n);if(n<=0n)continue;cash(-n,pending.id,pot.section_id);
  for(const o of obligations){const v=[o.left,n,owing].reduce((a,b)=>a<b?a:b);if(v){cash(v,held(o.side),pot.section_id);o.left-=v;n-=v;owing-=v;}}
  cash(n,undefined,pot.section_id);
 }
 return recipe("deal_finalise");
}

export async function recordDeal(db:Connection,book:string,id:string,type:string,p:Payload,f:DealFact,entry:string|null){
 const deal=f.deal;
 const transfer=(kind:string,n:string)=>db.query("insert into app.deal_transfers(book_id,deal_id,round_id,from_side_id,to_side_id,kind,amount_minor,moved_on,entry_id) values($1,$2,$3,$4,$5,$6,$7,$8,$9)",[book,deal,p.round,p.fromSide,p.toSide,kind,n,p.occurredOn,entry]);
 switch(type){
 case "deal.transfer":await transfer("hold",p.amountMinor);break;
 case "deal.apply":
  await db.query("insert into app.deal_applications(id,book_id,deal_id,round_id,deal_account_id,applying_side_id,funded_by,amount_minor,applied_on,entry_id) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",[id,book,deal,p.round,p.dealAccount,f.applying,JSON.stringify(f.funded),p.amountMinor,p.occurredOn,entry]);break;
 case "deal.result":
  await db.query("insert into app.deal_results(book_id,application_id,outcome,result_on,shares,cost_minor,entry_id) values($1,$2,$3,$4,$5,$6,$7)",[book,p.application,p.outcome,p.occurredOn,p.shares,p.costMinor??"0",entry]);break;
 case "deal.sale":case "deal.charge":
  await db.query("insert into app.deal_proceeds(book_id,deal_id,round_id,application_id,kind,collected_by_side_id,occurred_on,shares,proceeds_minor,charges_minor,cost_minor,entry_id) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)",[book,deal,p.round,p.application,type==="deal.sale"?"sale":"charge",p.side,p.occurredOn,p.shares??0,type==="deal.sale"?p.amountMinor:0,type==="deal.charge"?p.amountMinor:p.feeMinor??0,f.cost??0,entry]);break;
 case "deal.finalise":
  for(const o of f.outcome!)await db.query("insert into app.deal_outcomes(round_id,revision,side_id,book_id,deal_id,share_ppm,share_minor,collected_minor,balance_minor,entry_id) values($1,1,$2,$3,$4,$5,$6,$7,$8,$9)",[p.round,o.id,book,deal,o.ppm,o.share,o.collected,o.balance,entry]);
  await db.query("update app.deal_rounds set status='finalised',finalised_on=$2 where id=$1",[p.round,p.occurredOn]);break;
 case "deal.cancel":await db.query("update app.deal_rounds set status='cancelled' where id=$1",[p.round]);break;
 case "deal.settle":
  if(BigInt(p.principalMinor))await transfer("return",p.principalMinor);
  if(BigInt(p.profitMinor))await transfer("settlement",p.profitMinor);
  await db.query(`update app.deal_rounds r set status='settled' where r.id=$1 and not exists(select 1 from app.deal_outcomes o where o.round_id=r.id and o.balance_minor+coalesce((select sum(case when t.from_side_id=o.side_id then t.amount_minor else -t.amount_minor end) from app.deal_transfers t where t.round_id=r.id and t.kind='settlement' and o.side_id in(t.to_side_id,t.from_side_id)),0)<>0)
   and not exists(select 1 from app.balances($2) b where b.deal_id=$3 and b.account in ('held_for_side','deal_sent') and b.balance<>0)`,[p.round,book,deal]);break;
 }
}
export async function dealOptions(db:Connection,book:string){
 const q=async(s:string)=>(await db.query(s,[book])).rows;
 return {
  deals:await q("select id,name from app.deals where book_id=$1 and status='active' order by name"),
  rounds:await q("select r.id,d.name||' · '||r.name as name,r.deal_id,r.status from app.deal_rounds r join app.deals d on d.id=r.deal_id where r.book_id=$1 order by r.created_at desc"),
  sides:await q("select id,name,deal_id,is_self from app.deal_sides where book_id=$1 and archived_at is null order by deal_id,position"),
  accounts:await q("select da.id,aa.label as name,da.deal_id from app.deal_accounts da join app.application_accounts aa on aa.id=da.account_id where da.book_id=$1 and da.archived_at is null order by aa.label"),
  applications:await q("select a.id,r.name||' · '||aa.label as name,a.round_id from app.deal_applications a join app.deal_accounts da on da.id=a.deal_account_id join app.application_accounts aa on aa.id=da.account_id join app.deal_rounds r on r.id=a.round_id where a.book_id=$1 order by a.created_at desc"),
  outcomes:await q("select o.round_id,r.name as round,s.name,o.share_minor,o.collected_minor,o.balance_minor from app.deal_outcomes o join app.deal_rounds r on r.id=o.round_id join app.deal_sides s on s.id=o.side_id where o.book_id=$1 order by r.created_at desc,s.position")
 };
}

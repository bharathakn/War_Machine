import {ipoBanks} from "./ipo-banks";
import {canFund,sameHolder} from "@/domain/money/ipo-banks";
import "server-only";
import {z} from "zod";
import type {Connection} from "./db";
import {HttpError} from "./http";
import type {Payload} from "@/contracts/commands";
import type {Recipe,Line} from "@/domain/commands/recipes";
import {revisionRecipe} from "./deal-revisions";
import {allocate} from "@/domain/money/engine.mjs";

const name=z.string().trim().min(1).max(80), uuid=z.uuid(),date=z.iso.date();
export async function configureDeal(db:Connection,book:string,action:string,body:unknown){
 const query=async(q:string,args:unknown[])=>(await db.query(q,args)).rows;
 if(action==="deals"){
  const p=z.strictObject({name,section:uuid.optional(),newSection:name.optional(),parties:z.array(uuid).max(19),newParties:z.array(name).max(19).default([]),shares:z.array(z.number().int().min(0).max(1000000)).max(20).optional()}).parse(body);
  if(!!p.section===!!p.newSection)throw new HttpError(422,"CHOOSE_ONE_DEAL_SECTION");
  const count=p.parties.length+p.newParties.length;
  if(!count||count>19)throw new HttpError(422,"CHOOSE_1_TO_19_OTHER_SIDES");
  if(new Set(p.parties).size!==p.parties.length||new Set(p.newParties.map(n=>n.toLowerCase())).size!==p.newParties.length)throw new HttpError(422,"DUPLICATE_SIDE");
  const weights=p.shares??allocate(1000000n,Array(count+1).fill(1n)).map(Number);
  if(weights.length!==count+1||weights.reduce((a,b)=>a+b,0)!==1000000)throw new HttpError(422,"INVALID_RATIOS");
  const existing=await query("select id from app.parties where book_id=$1 and archived_at is null and id=any($2::uuid[])",[book,p.parties]);
  if(existing.length!==p.parties.length)throw new HttpError(422,"SIDE_UNAVAILABLE");
  const [section]=p.section
   ?await query("select id from app.sections where book_id=$1 and id=$2 and type='deal' and archived_at is null",[book,p.section])
   :await query("insert into app.sections(book_id,type,name,currency) select id,'deal',$2,currency from app.books where id=$1 returning id",[book,p.newSection]);
  if(!section)throw new HttpError(422,"DEAL_SECTION_UNAVAILABLE");
  const parties=[...p.parties];
  for(const label of p.newParties){
   const [party]=await query("insert into app.parties(book_id,display_name) values($1,$2) returning id",[book,label]);
   parties.push(party.id);
  }
  const [deal]=await query("insert into app.deals(book_id,section_id,name) values($1,$2,$3) returning id",[book,section.id,p.name]);
  for(const [i,party] of [null,...parties].entries()){
   const [side]=await query("insert into app.deal_sides(book_id,deal_id,is_self,name,party_id,share_ppm,position) values($1,$2,$3,coalesce((select display_name from app.parties where id=$4 and book_id=$1),(select name from app.books where id=$1)),$4,$5,$6) returning id,name",[book,deal.id,!party,party,weights[i],i+1]);
   if(party)await query("insert into app.purposes(book_id,kind,name,held_key) values($1,'held',$2,$3)",[book,"Held for "+side.name,"deal:"+deal.id+":side:"+side.id]);
  }
  await query("insert into app.purposes(book_id,kind,name,held_key) values($1,'held','IPO result to share',$2)",[book,"deal:"+deal.id+":pending"]);
  await query("select app.share_ipo_accounts($1)",[book]);
  return {...deal,section:section.id};
 }
 if(action==="deal-rounds"){
  const p=z.strictObject({name,deal:uuid,on:date}).parse(body);
  const [r]=await query("insert into app.deal_rounds(book_id,deal_id,name,opened_on) select $1,d.id,$3,$4 from app.deals d join app.books b on b.id=d.book_id where d.book_id=$1 and d.id=$2 and d.status='active' and d.mirror_of_side is null and $4 between b.start_date and app.book_today(b.id) returning id",[book,p.deal,p.name,p.on]);
  if(!r)throw new HttpError(422,"INVALID_ROUND");
  await query("insert into app.deal_round_sides(book_id,round_id,deal_id,side_id,share_ppm) select book_id,$1,deal_id,id,share_ppm from app.deal_sides where deal_id=$2 and archived_at is null",[r.id,p.deal]);return r;
 }
 const p=z.strictObject({deal:uuid,label:name,holder:name,side:uuid,institution:name.optional(),operator:name.optional()}).parse(body);
 if(!(await query("select 1 from app.deals where id=$1 and book_id=$2 and status='active' and mirror_of_side is null",[p.deal,book])).length)throw new HttpError(422,"USE_SOURCE_EVENT_OFFER");
 const [account]=await query("insert into app.application_accounts(book_id,label,holder_name,operator_name,institution) values($1,$2,$3,$4,$5) returning id",[book,p.label,p.holder,p.operator,p.institution]);
 const [mapping]=await query("insert into app.deal_accounts(book_id,deal_id,account_id,responsible_side_id) values($1,$2,$3,$4) returning id",[book,p.deal,account.id,p.side]);
 await query("select app.share_ipo_accounts($1)",[book]);
 return mapping;
}
type Outcome={id:string,share:string,collected:string,balance:string,ppm:number};
export type DealFact={deal:string,us:string,applying?:string,funded?:Record<string,string>,outcome?:Outcome[],cost?:string,side?:string,revision?:{number:number,originalOn:string,oldGross:string,oldFee:string,kind:string}};
export async function dealRecipe(db:Connection,book:string,id:string,type:string,p:Payload):Promise<{recipe:Recipe,fact:DealFact}>{
 if(type==="deal.revise")return revisionRecipe(db,book,p);
 const q=async(sql:string,args:unknown[])=>(await db.query(sql,args)).rows;
 const [round]=await q("select id,deal_id,status,opened_on::text,finalised_on::text from app.deal_rounds where book_id=$1 and id=$2 and archived_at is null and deal_id in (select id from app.deals where book_id=$1 and status='active')",[book,p.round]);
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
  if(type==="deal.settle"){
   const [activity]=await q("select greatest($2::date,max(occurred_on),(select max(moved_on) from app.deal_transfers where round_id=$1))::text latest from app.deal_proceeds where round_id=$1",[p.round,round.finalised_on]);
   if(activity.latest>p.occurredOn)throw new HttpError(422,"SETTLEMENT_BEFORE_ROUND_ACTIVITY");
  }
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
   const results=await q(`select side_id,remaining_minor::text remaining from app.current_deal_outcomes where round_id=$1`,[p.round]);
   if(profit>-BigInt(results.find(s=>s.side_id===from)?.remaining??0)||profit>BigInt(results.find(s=>s.side_id===to)?.remaining??0))throw new HttpError(422,"EXCEEDS_SETTLEMENT");
  }
  if(sending||receiving){
   const other=sending?to:from;
   const [position]=await q("select principal_remaining_minor as principal from app.current_deal_outcomes where round_id=$1 and side_id=$2",[p.round,other]);
   if(principal>0n && principal>(sending?1n:-1n)*BigInt(position.principal))throw new HttpError(422,"EXCEEDS_HELD_PRINCIPAL");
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
  const [a]=await q("select da.responsible_side_id,aa.holder_name from app.deal_accounts da join app.application_accounts aa on aa.id=da.account_id and aa.book_id=da.book_id where da.id=$1 and da.book_id=$2 and da.deal_id=$3 and da.archived_at is null and aa.archived_at is null",[p.dealAccount,book,deal]);
  if(!a)throw new HttpError(422,"INVALID_APPLICATION_ACCOUNT");
  if((await q("select id from app.deal_applications where round_id=$1 and deal_account_id=$2",[p.round,p.dealAccount])).length)throw new HttpError(409,"ACCOUNT_ALREADY_APPLIED");
  const funded:Record<string,string>=p.fundedBy?z.record(z.uuid(),z.string().regex(/^[1-9]\d{0,15}$/)).parse(JSON.parse(p.fundedBy)):{[p.fundingSide??a.responsible_side_id]:p.amountMinor};
  if(Object.keys(funded).some(s=>!sides.some(r=>r.id===s))||Object.values(funded).reduce((n,v)=>n+BigInt(v),0n)!==amount)throw new HttpError(422,"FUNDING_MUST_MATCH");
  fact.applying=a.responsible_side_id;fact.funded=funded;
  if(fact.applying===us){
   if(!p.bank)throw new HttpError(422,"SELECT_THE_APPLICANTS_BANK");
   const bank=(await ipoBanks(db,book,p.occurredOn)).find(b=>b.id===p.bank);
   if(!bank||!sameHolder(a.holder_name,bank.holder))throw new HttpError(422,"BANK_HOLDER_MUST_MATCH_THE_IPO_APPLICANT");
   if(!canFund(bank,us,amount,funded))throw new HttpError(422,"INSUFFICIENT_AVAILABLE_BANK_BALANCE_FOR_THIS_APPLICATION");
   ipo("ipo_blocked",amount);
   for(const [side,n] of Object.entries(funded))cash(-BigInt(n),held(side));
  }else if(p.bank)throw new HttpError(422,"EXTERNAL_APPLICATION_DOES_NOT_USE_THIS_BOOKS_BANK");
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
  await db.query("insert into app.deal_proceeds(book_id,deal_id,round_id,application_id,kind,collected_by_side_id,occurred_on,shares,proceeds_minor,charges_minor,cost_minor,entry_id,posting_command_id) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)",[book,deal,p.round,p.application,type==="deal.sale"?"sale":"charge",p.side,p.occurredOn,p.shares??0,type==="deal.sale"?p.amountMinor:0,type==="deal.charge"?p.amountMinor:p.feeMinor??0,f.cost??0,entry,id]);break;
 case "deal.revise":
  await db.query(`insert into app.deal_proceeds(book_id,deal_id,round_id,application_id,kind,collected_by_side_id,occurred_on,shares,proceeds_minor,charges_minor,cost_minor,entry_id,reverses_id,revision_command_id)
    select book_id,deal_id,round_id,application_id,kind,collected_by_side_id,$2,shares,$3,$4,cost_minor,$5,id,$6 from app.deal_proceeds where id=$1`,
    [p.proceeds,p.occurredOn,p.grossMinor,p.feeMinor,entry,id]);
  // Save the new entitlement revision alongside the original outcome.
  // fall through
 case "deal.finalise":
  for(const o of f.outcome!)await db.query("insert into app.deal_outcomes(round_id,revision,side_id,book_id,deal_id,share_ppm,share_minor,collected_minor,balance_minor,entry_id) values($1,$10,$2,$3,$4,$5,$6,$7,$8,$9)",[p.round,o.id,book,deal,o.ppm,o.share,o.collected,o.balance,entry,f.revision?.number??1]);
  if(type==="deal.revise"){await refreshSettlement(db,p.round,book);break;}
  await db.query("update app.deal_rounds set status='finalised',finalised_on=$2 where id=$1",[p.round,p.occurredOn]);break;
 case "deal.cancel":await db.query("update app.deal_rounds set status='cancelled' where id=$1",[p.round]);break;
 case "deal.settle":
  if(BigInt(p.principalMinor))await transfer("return",p.principalMinor);
  if(BigInt(p.profitMinor))await transfer("settlement",p.profitMinor);
  await refreshSettlement(db,p.round,book);break;
 }
}
async function refreshSettlement(db:Connection,round:string,book:string){
 await db.query(`update app.deal_rounds r set status=case when
  exists(select 1 from app.current_deal_outcomes o where o.round_id=r.id
    and (o.remaining_minor<>0 or o.principal_remaining_minor<>0))
  then 'finalised' else 'settled' end where r.id=$1 and r.book_id=$2`,[round,book]);
}
export async function dealOptions(db:Connection,book:string){
 const q=async(s:string)=>(await db.query(s,[book])).rows;
 const rounds=await q(`select r.id,d.name||' · '||r.name as name,r.name ipo_name,r.opened_on::text,r.deal_id,r.status,
    d.mirror_of_side is not null as mirror,r.archived_at is not null as deleted,
    activity.events,activity.cash_minor,app.can_manage_ipo(r.book_id,r.id,'round') can_manage
    from app.deal_rounds r join app.deals d on d.id=r.deal_id
    cross join lateral (
      select count(distinct c.id)::int events,coalesce(sum(l.amount_minor),0)::text cash_minor
      from app.commands c left join app.entries e on e.command_id=c.id and e.book_id=c.book_id
      left join app.entry_lines l on l.entry_id=e.id and l.account='cash'
      where c.book_id=r.book_id and c.payload->>'round'=r.id::text and c.status='posted' and c.type like 'deal.%'
    ) activity
    where r.book_id=$1 and d.status='active' order by r.created_at desc`);
 const accounts=await q(`select da.id,aa.label as name,aa.holder_name,da.responsible_side_id,da.deal_id,da.archived_at is not null as deleted,
   coalesce(da.shared_from,da.id) order_id,
   app.can_manage_ipo(da.book_id,coalesce(da.shared_from,da.id),'account') can_manage
   from app.deal_accounts da join app.application_accounts aa on aa.id=da.account_id
   where da.book_id=$1 and aa.archived_at is null and exists(select 1 from app.deals d where d.id=da.deal_id and d.status='active') order by aa.label,da.id`);
 return {
  deals:await q("select id,name,(created_by=app.current_user_id() or app.is_admin($1)) as can_manage,mirror_of_side is not null as mirror from app.deals where book_id=$1 and status='active' order by name"),
  rounds:rounds.filter(r=>!r.deleted),deletedRounds:rounds.filter(r=>r.deleted),
  sides:await q("select id,name,deal_id,is_self,share_ppm from app.deal_sides where book_id=$1 and archived_at is null and deal_id in (select id from app.deals where book_id=$1 and status='active') order by deal_id,position"),
  applicationAccounts:await q("select id,label as name,holder_name from app.application_accounts where book_id=$1 and archived_at is null order by label,id"),
  accounts:accounts.filter(a=>!a.deleted),deletedAccounts:accounts.filter(a=>a.deleted),
  applications:await q("select a.id,r.name||' · '||aa.label as name,a.round_id,a.amount_minor,a.applied_on::text,aa.label,res.outcome,res.shares,res.cost_minor from app.deal_applications a join app.deal_accounts da on da.id=a.deal_account_id join app.application_accounts aa on aa.id=da.account_id join app.deal_rounds r on r.id=a.round_id left join app.deal_results res on res.application_id=a.id where a.book_id=$1 and r.archived_at is null order by a.created_at desc"),
  transfers:await q(`select t.id,t.round_id,t.moved_on::text,t.amount_minor,t.kind,f.name sender,s.name recipient
    from app.deal_transfers t join app.deal_sides f on t.from_side_id=f.id join app.deal_sides s on t.to_side_id=s.id
    where t.book_id=$1 and not exists(select 1 from app.deal_rounds r where r.id=t.round_id and r.archived_at is not null) order by t.moved_on,t.id`),
  proceeds:await q(`select x.id,x.round_id,x.kind,x.proceeds_minor,x.charges_minor,r.name||' · '||initcap(x.kind)||' · '||s.name||' · '||to_char(x.occurred_on,'DD Mon YYYY') as name
    from app.deal_proceeds x join app.deal_rounds r on r.id=x.round_id join app.deal_sides s on s.id=x.collected_by_side_id
    where x.book_id=$1 and r.archived_at is null and not exists(select 1 from app.deal_proceeds n where n.reverses_id=x.id) order by x.created_at,x.id`),
  revisions:await q(`select c.id,x.round_id,x.occurred_on::text as day,c.payload->>'note' reason,
    (c.preview#>>'{deal,revision,number}')::int revision,p.proceeds_minor old_gross,p.charges_minor old_fee,x.proceeds_minor gross,x.charges_minor fee
    from app.deal_proceeds x join app.commands c on c.id=x.revision_command_id join app.deal_proceeds p on p.id=x.reverses_id
    where x.book_id=$1 and not exists(select 1 from app.deal_rounds r where r.id=x.round_id and r.archived_at is not null) order by x.created_at,x.id`),
  outcomes:await q("select o.side_id,o.round_id,r.name as round,s.name,s.is_self,o.share_minor,o.collected_minor,o.balance_minor,o.remaining_minor,o.revision from app.current_deal_outcomes o join app.deal_rounds r on r.id=o.round_id join app.deal_sides s on s.id=o.side_id where o.book_id=$1 and r.archived_at is null order by r.created_at desc,s.position")
 };
}

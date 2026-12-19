import "server-only";
import type {Payload} from "@/contracts/commands";
import type {Line} from "@/domain/commands/recipes";
import {hostObligations,revisedOutcome,type PreviousOutcome} from "@/domain/money/deal-revision";
import type {Connection} from "./db";
import {HttpError} from "./http";

export async function revisionRecipe(db:Connection,book:string,p:Payload){
  // Resolve the immutable original for its bank, purpose and economic date.
  // The selected version must still be the tip when the partner confirms.
  const {rows:[fact]}=await db.query(`with recursive history as (
    select x.* from app.deal_proceeds x join app.deal_rounds r on r.id=x.round_id
    where x.id=$1 and x.round_id=$2 and x.book_id=$3 and r.archived_at is null and r.status in ('finalised','settled')
      and not exists(select 1 from app.deal_proceeds n where n.reverses_id=x.id)
    union all select x.* from app.deal_proceeds x join history h on x.id=h.reverses_id
  ) select x.*,root.occurred_on::text as original_on,
      coalesce(c.payload->>'bank',(select l.section_id::text from app.entry_lines l
        where l.entry_id=root.entry_id and l.account='cash' limit 1)) bank,
      c.payload->>'purpose' purpose,
      greatest(r.finalised_on,(select max(t.moved_on) from app.deal_transfers t where t.round_id=r.id),
        (select max(n.occurred_on) from app.deal_proceeds n where n.round_id=r.id))::text latest
    from history x join history root on root.reverses_id is null join app.deal_rounds r on r.id=x.round_id
    left join app.entries e on e.id=root.entry_id left join app.commands c on c.id=e.command_id where x.id=$1`,
    [p.proceeds,p.round,book]);
  if(!fact)throw new HttpError(409,"PROCEEDS_UNAVAILABLE");
  if(p.occurredOn<fact.latest)throw new HttpError(422,"REVISION_BEFORE_ROUND_ACTIVITY");
  const gross=BigInt(p.grossMinor),fee=BigInt(p.feeMinor);
  if(fact.kind==="sale"?fee>gross:gross!==0n||fee===0n)throw new HttpError(422,"INVALID_REVISED_PROCEEDS");
  if(gross===BigInt(fact.proceeds_minor)&&fee===BigInt(fact.charges_minor))throw new HttpError(422,"UNCHANGED_PROCEEDS");
  const change=gross-fee-BigInt(fact.proceeds_minor)+BigInt(fact.charges_minor);
  const {rows:sides}=await db.query<PreviousOutcome & {self:boolean,revision:number,held:string,principal:string,paid:string}>(`
    select o.side_id id,s.name,s.is_self self,o.share_ppm ppm,o.collected_minor::text collected,
      o.principal_minor::text principal,o.net_paid_minor::text paid,o.share_minor::text share,o.remaining_minor::text remaining,o.revision,h.id held
    from app.current_deal_outcomes o join app.deal_sides s on s.id=o.side_id
    left join app.purposes h on h.book_id=o.book_id and h.held_key='deal:'||o.deal_id||':side:'||s.id
    where o.round_id=$1 order by s.position`,[p.round]);
  const host=sides.find(s=>s.self);
  if(!host)throw new HttpError(422,"ROUND_OUTCOME_MISSING");
  const outcome=revisedOutcome(sides,fact.collected_by_side_id,change).map((o,i)=>({
    ...o,principal:sides[i].principal,paid:sides[i].paid,
  }));
  const lines:Line[]=[];
  const add=(account:string,n:bigint,dimensions:Partial<Line>)=>{
    if(n)lines.push({account,amount_minor:String(n),...dimensions});
  };
  const cash=(bank:string,purpose:string|undefined,n:bigint)=>add("cash",n,{section_id:bank,purpose_id:purpose});
  const hostReceived=fact.collected_by_side_id===host.id;
  if(hostReceived&&change){
    if(!fact.bank)throw new HttpError(422,"ORIGINAL_BANK_UNAVAILABLE");
    cash(fact.bank,fact.purpose??undefined,change);
  }
  const ids=sides.map(s=>s.id);
  const oldDue=hostObligations(ids,sides.map(s=>BigInt(s.remaining)),host.id);
  const newDue=hostObligations(ids,outcome.map(s=>BigInt(s.remaining)),host.id);
  let incoming=hostReceived&&!fact.purpose&&change>0n?change:0n;
  for(const [i,o] of outcome.entries()){
    const prev=sides[i];
    if(prev.self){
      add("deal_profit",BigInt(prev.share)-BigInt(o.share),{deal_id:fact.deal_id,round_id:p.round});
      continue;
    }
    add("deal_settlement",BigInt(prev.share)-BigInt(prev.collected)-BigInt(o.balance),{deal_id:fact.deal_id,side_id:o.id});
    const extra=newDue[i]-oldDue[i];
    if(extra>0n && incoming){
      const retain=extra<incoming?extra:incoming;
      cash(fact.bank,undefined,-retain);cash(fact.bank,prev.held,retain);incoming-=retain;
    }
    if(extra<0n){
      // Release only cash still reserved by this round in that particular bank.
      const {rows:pots}=await db.query(`select l.section_id,least(sum(l.amount_minor),coalesce((
          select sum(b.balance) from app.balances($1,$4) b where b.section_id=l.section_id
          and b.purpose_id=$3 and b.account='cash'),0)) available
        from app.entry_lines l join app.entries e on e.id=l.entry_id join app.commands c on c.id=e.command_id
        where l.book_id=$1 and c.payload->>'round'=$2 and l.account='cash' and l.purpose_id=$3
        group by l.section_id order by l.section_id`,[book,p.round,prev.held,p.occurredOn]);
      let release=-extra;
      for(const pot of pots){
        const n=BigInt(pot.available)<release?BigInt(pot.available):release;
        if(n>0n){cash(pot.section_id,prev.held,-n);cash(pot.section_id,undefined,n);release-=n;}
      }
    }
  }
  return {recipe:{kind:"deal_revision",lines,approval:"deal_revision"},fact:{deal:fact.deal_id,us:host.id,outcome,
    revision:{number:host.revision+1,originalOn:fact.original_on,oldGross:String(fact.proceeds_minor),
      oldFee:String(fact.charges_minor),kind:String(fact.kind)}}};
}

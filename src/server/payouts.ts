import "server-only";
import type {Connection} from "./db";
import type {Payload} from "@/contracts/commands";
import type {Line} from "@/domain/commands/recipes";
import {HttpError} from "./http";

export async function splitChoices(db:Connection,book:string){
 return (await db.query(`select s.split_id,s.member_id,h.method,h.basis,p.full_name as name,s.from_on::text,s.to_on::text,s.amount_minor,
   s.choice,s.requested_minor,s.paid_minor,greatest(0,least(s.requested_minor-s.paid_minor,c.allocated-c.paid_out)) as available_minor
   from app.split_choices s join app.profit_splits h on h.id=s.split_id and h.book_id=s.book_id join app.book_people($1) p on p.member_id=s.member_id
   left join app.member_capital($1) c on c.member_id=s.member_id
   where s.book_id=$1 order by s.to_on desc,p.joined_at,s.member_id`,[book])).rows;
}

// Include the reversal when testing a replacement, so only the net extra payout consumes availability.
export async function payoutSplit(db:Connection,book:string,command:string,p:Payload,effects:Line[]){
 const lines=effects.filter(l=>l.account==="capital_payout");
 if(!lines.length)return;
 const member=lines[0].member_id;
 const extra=lines.reduce((n,l)=>n+BigInt(l.amount_minor),0n);
 let split=p.payoutSplit;
 if(p.entry)split=(await db.query("select payout_split_id from app.entries where book_id=$1 and id=$2",[book,p.entry])).rows[0]?.payout_split_id;
 if(extra<=0n)return split??undefined;
 const {rows:[cap]}=await db.query(`with daily as (
   select e.occurred_on,-sum(l.amount_minor) change from app.entries e join app.entry_lines l on l.entry_id=e.id
   where e.book_id=$1 and l.member_id=$2 and l.account in ('capital_allocation','capital_payout') group by e.occurred_on
   union all select $3::date,0
 ), balances as (select occurred_on,sum(sum(change)) over(order by occurred_on) available from daily group by occurred_on)
 select min(available) available from balances where occurred_on >= $3`,[book,member,p.occurredOn]);
 if(extra>BigInt(cap.available))throw new HttpError(422,"EXCEEDS_UNPAID_PROFIT");
 if(!p.entry&&!split){
  // Drafts saved before allocation links existed keep the preview both partners reviewed.
  const legacy=await db.query("select 1 from app.commands where book_id=$1 and id=$2 and type='member.payout' and not (preview ? 'allocation')",[book,command]);
  if(legacy.rowCount)return;

  const {rows}=await db.query("select split_id from app.split_choices where book_id=$1 and member_id=$2 and to_on<=$3 and requested_minor-paid_minor >= $4::bigint",[book,member,p.occurredOn,String(extra)]);
  if(rows.length!==1)throw new HttpError(422,"SELECT_A_WITHDRAWAL_CHOICE");
  split=rows[0].split_id;
 }
 if(split){
  const {rows:[share]}=await db.query("select requested_minor-paid_minor remaining from app.split_choices where book_id=$1 and split_id=$2 and member_id=$3 and to_on<=$4",[book,split,member,p.occurredOn]);
  if(!share||extra>BigInt(share.remaining))throw new HttpError(422,"EXCEEDS_REQUESTED_WITHDRAWAL");
 }
 return split??undefined;
}

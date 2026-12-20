import "server-only";
import {z} from "zod";
import type {Connection} from "./db";

export async function timelineOptions(db:Connection,book:string){
 return (await db.query(`select 'section' category,id::text,name from app.sections where book_id=$1
  union all select 'person',member_id::text,full_name from app.book_people($1)
  union all select 'person',id::text,display_name from app.parties where book_id=$1
  union all select distinct 'kind',t.kind,coalesce(k.label,'Holding valuation') from app.timeline t
    left join app.entry_kinds k on k.code=t.kind where t.book_id=$1 order by category,name,id`,[book])).rows;
}

const filters=z.object({
 before:z.string().regex(/^\d{1,18}$/).optional(),section:z.uuid().optional(),person:z.uuid().optional(),
 kind:z.string().min(1).max(100).optional(),from:z.iso.date().optional(),to:z.iso.date().optional(),
 purpose:z.uuid().optional(),metric:z.enum(["realised","unrealised","interest","spent","net","free_cash","total_value"]).optional(),
 archived:z.enum(["active","archived"]).optional()
}).refine(f=>!f.from||!f.to||f.from<=f.to,"End date must follow the start date");

export async function timeline(db:Connection,book:string,params:URLSearchParams){
 const f=filters.parse(Object.fromEntries(params));
 const result=await db.query(`with people as (select * from app.book_people($1)), page as (
  select t.*,rec.full_name recorder from app.timeline t
  left join people rec on rec.user_id=t.recorded_by
  where t.book_id=$1 and ($2::bigint is null or (t.happened_on,t.seq) < (
    select cursor_row.happened_on,cursor_row.seq from app.timeline cursor_row where cursor_row.book_id=$1 and cursor_row.seq=$2))
   and ($5::text is null or t.kind=$5) and ($6::date is null or t.happened_on >= $6)
   and ($7::date is null or t.happened_on <= $7)
   and ($8::text is null or t.is_reversed=($8='archived'))
   and ($3::uuid is null or exists(select from app.entry_lines l
    left join app.loans loan on loan.id=l.loan_id left join app.deals deal on deal.id=l.deal_id
    where l.entry_id=t.id and $3 in (l.section_id,loan.section_id,deal.section_id))
    or exists(select from app.valuations v where v.id=t.id and v.section_id=$3))
   and ($9::uuid is null or exists(select from app.entry_lines l where l.entry_id=t.id and l.purpose_id=$9))
   and ($10::text is null or (t.item='valuation' and $10 in ('unrealised','net','total_value')) or exists(
    select from app.entry_lines l join app.account_codes a on a.code=l.account where l.entry_id=t.id and (
      ($10 in ('realised','net') and a.class in ('income','expense')) or ($10 in ('unrealised','net') and l.account='asset_cost')
      or ($10='interest' and l.account='interest_income') or ($10='spent' and l.account='spending')
      or ($10='free_cash' and l.account='cash' and l.purpose_id is null) or ($10='total_value' and a.class in ('asset','liability')))))
   and ($4::uuid is null or rec.member_id=$4 or exists(select from app.entry_lines l
    left join app.loans loan on loan.id=l.loan_id left join app.loan_funders fund on fund.id=l.funder_id
    left join app.deal_sides side on side.id=l.side_id
    where l.entry_id=t.id and $4 in (l.member_id,l.party_id,loan.borrower_party_id,fund.party_id,side.party_id)))
  order by t.happened_on desc,t.seq desc limit 51)
 select t.id,t.item,t.kind,k.label,original.kind original_kind,ok.label original_label,original.note original_note,
   coalesce(oc.type,c.type) command_type,
   case when t.kind='deal_finalise' then c.preview->'deal' end as split_result,
   e.reverses_entry_id is null and (app.is_admin($1) or e.recorded_by=app.current_user_id()) and
   (c.type like 'member.%' or c.type like 'money.%' or c.type like 'hold.%' or
    c.type in ('asset.deposit','asset.withdraw','entry.restore','entry.amend','setup.opening_cash','setup.opening_hold','setup.opening_payable','setup.opening_capital','setup.classify_difference'))
    and not exists(select 1 from app.entries n where n.book_id=$1 and n.replaces_entry_id=e.id) as correctable,
   c.type='entry.restore' or c.payload ? 'amountMinor' as editable,
   t.happened_on::text,t.seq,t.amount_minor,t.is_reversed,t.recorded_at,t.recorder,
  (count(*) over()>50) has_more,coalesce(e.note,v.note) note,e.reference,e.reason,s.name valuation_section,
  coalesce(post.lines,'[]') lines,
  coalesce(post.native,case when v.native_minor is not null then jsonb_build_array(jsonb_build_object(
   'section_id',s.id,'amount_minor',v.value_minor::text,'native_minor',v.native_minor::text,
   'native_currency',s.currency,'fx_rate',trim_scale(v.fx_rate)::text)) else '[]'::jsonb end) native,
  array(select a.file_id from app.attachments a where a.subject_kind='entry' and a.subject_id=t.id and a.book_id=$1) files,
  array(select c.action||' · '||c.status||' · '||c.reason from app.corrections c where c.entry_id=e.id order by c.proposed_at,c.id) corrections,
  array(select relation||' #'||seq from (
   select case when p.id=e.reverses_entry_id then 'Reverses' when p.id=e.replaces_entry_id then 'Replaces'
    when p.reverses_entry_id=e.id then 'Reversed by' else 'Replaced by' end relation,p.seq from app.entries p
    where p.book_id=$1 and (p.id in (e.reverses_entry_id,e.replaces_entry_id) or e.id in (p.reverses_entry_id,p.replaces_entry_id))
   union all select case when p.id=v.supersedes_id then 'Revises valuation' else 'Valuation revised by' end,p.seq
    from app.valuations p where p.book_id=$1 and (p.id=v.supersedes_id or p.supersedes_id=v.id)
  ) links order by seq) history
 from page t left join app.entry_kinds k on k.code=t.kind
 left join app.entries e on e.id=t.id and t.item='entry'
 left join app.commands c on c.id=e.command_id
 left join app.entries original on original.id=e.reverses_entry_id and original.book_id=$1
 left join app.entry_kinds ok on ok.code=original.kind
 left join app.commands oc on oc.id=original.command_id
 left join app.valuations v on v.id=t.id and t.item='valuation'
 left join app.sections s on s.id=v.section_id
 left join lateral (
  select jsonb_agg(line order by line_no) lines,jsonb_agg(line order by line_no) filter(where native_minor is not null) native
  from (select l.line_no,l.native_minor,jsonb_strip_nulls(jsonb_build_object(
   'account',a.label,'code',l.account,'value_delta',l.value_delta::text,'section_id',l.section_id,'section',s.name,'purpose',purpose.name,'purpose_id',l.purpose_id,
   'round',rnd.name,'deal',deal.name,'borrower',borrower.display_name,'side_id',l.side_id,'loan_id',l.loan_id,'funder_id',l.funder_id,
   'person',coalesce(m.full_name,p.display_name),'amount_minor',l.amount_minor::text,
   'native_minor',l.native_minor::text,'native_currency',l.native_currency,'fx_rate',trim_scale(l.fx_rate)::text,
   'movement_native_abs',l.movement_native_abs::text,'movement_fx_rate',trim_scale(l.movement_fx_rate)::text)) line
   from app.entry_lines l join app.account_codes a on a.code=l.account left join app.sections s on s.id=l.section_id
   left join app.purposes purpose on purpose.id=l.purpose_id left join people m on m.member_id=l.member_id
   left join app.deal_rounds rnd on rnd.id=l.round_id
   left join app.deals deal on deal.id=l.deal_id
   left join app.loans loan on loan.id=l.loan_id
   left join app.parties borrower on borrower.id=loan.borrower_party_id
   left join app.parties p on p.id=l.party_id where l.entry_id=e.id) detail
 ) post on true order by t.happened_on desc,t.seq desc limit 50`,[book,f.before,f.section,f.person,f.kind,f.from,f.to,f.archived,f.purpose,f.metric]);
 return result.rows;
}

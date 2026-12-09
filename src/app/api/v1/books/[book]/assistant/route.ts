import {z} from "zod";
import {memberSession,appUrl} from "@/server/auth";
import {withUser} from "@/server/db";
import {reply,failure,HttpError} from "@/server/http";
import {directIntent,intents,maskText,extractDraft} from "@/domain/assistant/parser";

export async function POST(req:Request,{params}:{params:Promise<{book:string}>}){
 try{
  if(req.headers.get("origin")!==appUrl())throw new HttpError(403,"ORIGIN_FORBIDDEN");
  const session=await memberSession(req.headers);
  if(!session?.user.emailVerified)throw new HttpError(401,"SIGN_IN_REQUIRED");
  const user=session.user.id,book=z.uuid().parse((await params).book);
  const raw=await req.text();if(raw.length>8192)throw new HttpError(413,"BODY_TOO_LARGE");
  const p=z.strictObject({message:z.string().trim().min(1).max(2000),consent:z.boolean().optional()}).parse(JSON.parse(raw));
  const local=directIntent(p.message);
  const context=await withUser(user,async db=>{
   const {rows:[b]}=await db.query("select app.can_write(b.id) ok,app.book_today(b.id)::text today,c.decimals,b.currency from app.books b join app.currencies c on c.code=b.currency where b.id=$1",[book]);
   if(!b?.ok)throw new HttpError(403,"NOT_ALLOWED");
   if(p.consent!==undefined)await db.query("insert into app.consents(user_id,document,version,granted) select $1,'ai_processing','v1',$2::boolean where coalesce((select granted from app.consents where user_id=$1 and document='ai_processing' order by at desc,id desc limit 1),false)<>$2",[user,p.consent]);
   const {rows:names}=await db.query("select id,name,case when type in ('physical','investment','other') then 'asset' else type end as type from app.sections where book_id=$1 and archived_at is null union all select id,display_name,'party' from app.parties where book_id=$1 union all select member_id,full_name,'member' from app.book_people($1) union all select id,name,'purpose' from app.purposes where book_id=$1 union all select id,name,'book' from app.books where id=$1 union all select id,name,'deal' from app.deals where book_id=$1",[book]);
   const question=/^\s*(?:what(?:'s| is)|how much is) (?:our |my |the )?(free cash|total value|realised profit)\??\s*$/i.exec(p.message);
   if(question){const {rows:[totals]}=await db.query("select free_cash,total_value,realised from app.book_totals($1)",[book]);const key=question[1].toLowerCase();return {answer:{label:key,amount:String(totals[({"free cash":"free_cash","total value":"total_value","realised profit":"realised"} as Record<string,string>)[key]]),currency:b.currency,decimals:b.decimals},names:[],b,remote:false};}
   const {rows:[consent]}=await db.query("select granted from app.consents where user_id=$1 and document='ai_processing' order by at desc,id desc limit 1",[user]);
   return {names:names.map(n=>({id:String(n.id),name:String(n.name),type:String(n.type)})),b,remote:!!consent?.granted,answer:null};
  });
  if(context.answer)return reply({answer:context.answer});
  let intent=local;
  if(!intent && context.remote && process.env.GROQ_API_KEY){
   const masked=maskText(p.message,context.names);
   for(const model of [process.env.AI_MODEL??"openai/gpt-oss-20b",process.env.AI_FALLBACK_MODEL??"openai/gpt-oss-120b"]){
    const allowed=await withUser(user,async db=>(await db.query("select app.hit_limit($1,60,5) and app.hit_limit('ai-site',60,5) and app.use_quota('ai',$2,1,15) and app.use_quota('ai','all',1,130) ok",["ai:"+user,user])).rows[0].ok);
    if(!allowed)break;
    try{
     const r=await fetch("https://api.groq.com/openai/v1/chat/completions",{method:"POST",headers:{Authorization:"Bearer "+process.env.GROQ_API_KEY,"Content-Type":"application/json"},signal:AbortSignal.timeout(8000),body:JSON.stringify({model,reasoning_effort:"low",max_completion_tokens:600,messages:[{role:"system",content:"Classify one financial record request. Return the action and the exact phrase from the input supporting the action. Select unknown when ambiguous."},{role:"user",content:masked}],response_format:{type:"json_schema",json_schema:{name:"ledger_intent",strict:true,schema:{type:"object",properties:{intent:{type:"string",enum:[...intents,"unknown"]},evidence:{type:"string"}},required:["intent","evidence"],additionalProperties:false}}}})});
     if(!r.ok){if(r.status===429)continue;break;}
     const json=await r.json();const extracted=z.strictObject({intent:z.enum(intents),evidence:z.string().trim().min(1)}).parse(JSON.parse(json.choices[0].message.content));
     if(masked.includes(extracted.evidence))intent=extracted.intent;
     break;
    }catch{continue;}
   }
  }
  if(!intent)return reply({formOnly:true,reason:context.remote?"Choose an action in the entry form.":"Choose an action in the form, or allow Groq to interpret unfamiliar wording."});
  return reply({intent,fields:extractDraft(p.message,intent,context.names,context.b.decimals,context.b.today)});
 }catch(e){return failure(e);}
}

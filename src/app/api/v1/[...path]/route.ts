import {z} from "zod";
import {parsePhoneNumberFromString} from "libphonenumber-js";
import {createHash} from "node:crypto";
import {paymentMethods,savePaymentMethod} from "@/server/payment-methods";
import {pushEndpoint} from "@/server/jobs";
import {exportBook} from "@/server/exports";
import {sharedAction} from "@/server/sharing";
import {memberSession,appUrl,deliverEmail} from "@/server/auth";
import {withUser} from "@/server/db";
import {personalHome} from "@/server/personal-home";
import {bookRequest} from "@/server/books";
import {reply,failure,HttpError} from "@/server/http";

export const dynamic="force-dynamic";
async function handle(req:Request,ctx:{params:Promise<{path:string[]}>}){
 try{
  const url=new URL(req.url),method=req.method;
  if(method!=="GET" && req.headers.get("origin")!==appUrl())throw new HttpError(403,"ORIGIN_FORBIDDEN");
  const session=await memberSession(req.headers);
  if(!session?.user.emailVerified)throw new HttpError(401,"SIGN_IN_REQUIRED");
  const user=session.user.id, {path}=await ctx.params, route=path.join("/");
  let body:unknown={};
  if(!["GET","DELETE"].includes(method)){
   if(!req.headers.get("content-type")?.startsWith("application/json"))throw new HttpError(415,"JSON_REQUIRED");
   const reader=req.body?.getReader(),parts:Uint8Array[]=[];let length=0;
   if(reader)for(;;){const item=await reader.read();if(item.done)break;length+=item.value.length;if(length>65536){await reader.cancel();throw new HttpError(413,"BODY_TOO_LARGE");}parts.push(item.value);}
   body=JSON.parse(Buffer.concat(parts).toString());
  }
  const emails:{to?:string,subject:string,text:string,ceiling?:number}[]=[];
  const data=await withUser(user,async db=>{
   const {rows:[profile]}=await db.query("select username,full_name as name,status,city,bio,email_visibility,phone_visibility,city_visibility,bio_visibility,name_searchable,trust_visible from app.profiles where user_id=$1",[user]);
   if(route==="me"&&method==="GET")return {profile:profile??null,email:session.user.email};
   if(route==="onboarding"&&method==="POST"){
    const p=z.strictObject({name:z.string().trim().min(2).max(80),username:z.string().regex(/^[a-z0-9_]{3,30}$/),phone:z.string().max(25),currency:z.enum(["INR","USD","EUR","GBP","AED","SGD","CAD","AUD","JPY"]),timeZone:z.string().max(80),accept:z.literal(true)}).parse(body);
    if(["admin","support","war_machine","operator","system","api","me"].includes(p.username)||p.username.startsWith("deleted_"))throw new HttpError(422,"USERNAME_RESERVED");
    const phone=parsePhoneNumberFromString(p.phone,"IN");if(!phone?.isValid())throw new HttpError(422,"INVALID_PHONE");
    return (await db.query("select app.complete_profile($1,$2,$3,'v1','v1',$4,$5) as id",[p.username,p.name,phone.number,p.currency,p.timeZone])).rows[0];
   }
   if(!profile)throw new HttpError(403,"PROFILE_REQUIRED");
   if(route==="me/deletion" && (method==="POST" ||method==="DELETE")){
    if(Date.now()-new Date(session.session.createdAt).getTime()>900000)throw new HttpError(403,"FRESH_SIGN_IN_REQUIRED");
    return (await db.query(method==="POST"?"select app.request_deletion() as due":"select app.cancel_deletion()")).rows[0];
   }
   if(profile.status!=="active" && method!=="GET")throw new HttpError(403,"READ_ONLY");
   if(method!=="GET" && !(await db.query("select app.hit_limit($1,60,90) ok",["actions:"+user])).rows[0].ok)throw new HttpError(429,"RATE_LIMIT");
   if(route==="me/list-order"&&method==="POST"){
    const {list,ids}=z.strictObject({
     list:z.string().regex(/^(books|banks|methods|[0-9a-f-]{36}:(sections|categories|deals|rounds|accounts|parties|loans|purposes|headings|members|overview))$/),
     ids:z.array(z.string().regex(/^[a-z0-9-]{1,48}$/)).max(1000).refine(ids=>new Set(ids).size===ids.length)
    }).parse(body);
    if(list.includes(":")&&!(await db.query("select 1 from app.books where id=$1",[z.uuid().parse(list.split(":")[0])])).rowCount)
     throw new HttpError(404,"BOOK_UNAVAILABLE");
    await db.query("update app.user_preferences set list_order=jsonb_set(list_order,array[$2::text],$3::jsonb),updated_at=now() where user_id=$1",[user,list,JSON.stringify(ids)]);
    return {saved:true};
   }
   if(route==="home"&&method==="GET"){
    const orders=(await db.query("select list_order from app.user_preferences where user_id=$1",[user])).rows[0]?.list_order??{};
    const books=(await db.query("select id,name,kind,currency,start_date::text,app.book_role(id) role from app.books where archived_at is null order by kind desc,created_at")).rows;
    const archived=(await db.query("select id,name,currency,app.book_role(id) role from app.books where kind='partnership' and archived_at is not null order by archived_at desc")).rows;
    const invites=(await db.query("select app.my_invitations() as i")).rows.map(r=>r.i);
    const shared=(await db.query("select app.my_borrowed_loans() as loan")).rows.map(r=>r.loan);
    const funded=(await db.query("select app.my_shared_loans() as loan")).rows.map(r=>r.loan);
    const deals=(await db.query("select app.my_shared_deals() as deal")).rows.map(r=>r.deal);
    const links=(await db.query("select * from app.my_linked_parties()")).rows;return {orders,books,archived,invites,shared,funded,deals,links,summary:await personalHome(db,shared)};
   }
   if(route==="me/payment-methods"&&method==="GET")return paymentMethods(db);
   if(route==="me/payment-methods"&&method==="POST")return savePaymentMethod(db,body);
   if(path.length===3&&path[0]==="me"&&path[1]==="payment-methods"&&method==="DELETE"){
    const changed=await db.query("update app.payment_methods set archived_at=now() where id=$1 and user_id=app.current_user_id() and archived_at is null",[z.uuid().parse(path[2])]);
    if(!changed.rowCount)throw new HttpError(404,"NOT_FOUND");return {saved:true};
   }
   if(route==="me/connect-book"&&method==="POST"){
    const p=z.strictObject({party:z.uuid(),book:z.uuid()}).parse(body);
    await db.query("select app.connect_party_book($1,$2)",[p.party,p.book]);return {saved:true};
   }
   if(route==="books"&&method==="POST"){
    const p=z.strictObject({name:z.string().trim().min(1).max(80),currency:z.string().regex(/^[A-Z]{3}$/),timeZone:z.string().max(80),
     startDate:z.iso.date().optional(),bank:z.string().trim().min(1).max(80).optional(),lending:z.boolean().optional()}).parse(body);
    const book=(await db.query("select app.create_partnership($1,$2,$3,$4) id",[crypto.randomUUID(),p.name,p.currency,p.timeZone])).rows[0];
    if(p.startDate)await db.query("update app.books set start_date=$2 where id=$1",[book.id,p.startDate]);
    if(p.bank)await db.query("insert into app.sections(book_id,name,type,currency) values($1,$2,'bank',$3)",[book.id,p.bank,p.currency]);
    if(p.lending)await db.query("insert into app.sections(book_id,name,type,currency) values($1,'Loans','loans',$2)",[book.id,p.currency]);
    return book;
   }
   if(method==="POST"&&path.length===3&&["agreements","shared-loans"].includes(path[0]))return sharedAction(db,user,path,body,emails);
   if(path.length===3&&path[0]==="books"&&path[2]==="export"&&method==="GET")return exportBook(db,z.uuid().parse(path[1]),url.searchParams.get("format")??"xlsx",url.searchParams);
   if(path[0]==="books"&&path.length>=2){
    const result=await bookRequest(db,user,path[1],path.slice(2),method,body,url);
    if(path.length===3&&path[2]==="invitations"&&method==="POST"){
     const to=(body as {email?:string}).email;
     if(to)emails.push({to,subject:"War Machine invitation",text:"You have an invitation. Sign in with this email and open Partnerships to review it. "+appUrl()+"/workspace?tab=partnerships",ceiling:380});
    }
    return result;
   }
   if(route==="people/search"&&method==="POST"){
     const p=z.strictObject({by:z.enum(["username","email","phone","name"]),query:z.string().min(1).max(200)}).parse(body);
     const budget=await db.query("select app.hit_limit($1,3600,$2) ok",[user+":search:"+p.by,["email","phone"].includes(p.by)?5:20]);
     if(!budget.rows[0].ok)throw new HttpError(429,"RATE_LIMIT");
     return (await db.query("select * from app.find_people($1,$2)",[p.query,p.by])).rows;
   }
   if(["invitations/preview","invitations/accept"].includes(route)&&method==="POST"){
    const p=z.strictObject({id:z.uuid().optional(),token:z.string().regex(/^[a-zA-Z0-9_-]{43}$/).optional()}).refine(v=>!!v.id!==!!v.token).parse(body);
    return (await db.query(route.endsWith("accept")?"select app.accept_invitation($1,$2) result":"select app.preview_invitation($1,$2) result",[p.id,p.token?createHash("sha256").update(p.token).digest():null])).rows[0];
   }
   if(route==="invitations/decide"&&method==="POST"){
    const p=z.strictObject({id:z.uuid(),action:z.enum(["confirm","revoke","decline"])}).parse(body);
    await db.query("select app.decide_invitation($1,$2)",[p.id,p.action]);return {saved:true};
   }
   if(route==="me/notification-preferences"&&method==="POST"){
    const p=z.strictObject({kind:z.enum(["approval.requested","approval.reminder","entry.recorded","payment.decided","loan.overdue","loan.due_soon"]),channel:z.enum(["email","push"]),enabled:z.boolean()}).parse(body);
    await db.query("insert into app.notification_preferences(user_id,kind,channel,enabled) values($1,$2,$3,$4) on conflict(user_id,kind,channel) do update set enabled=excluded.enabled",[user,p.kind,p.channel,p.enabled]);return {saved:true};
   }
   if(route==="me/visibility"&&method==="POST"){
    const visibility=z.enum(["only_me","connections","everyone"]);
    const p=z.strictObject({email:visibility,phone:visibility,city:visibility,bio:visibility}).parse(body);
    await db.query("update app.profiles set email_visibility=$2,phone_visibility=$3,city_visibility=$4,bio_visibility=$5 where user_id=$1",[user,p.email,p.phone,p.city,p.bio]);return {saved:true};
   }
   if(route==="me/export"&&method==="GET"){
    if(!(await db.query("select app.hit_limit($1,3600,5) ok",["personal-export:"+user])).rows[0].ok)throw new HttpError(429,"RATE_LIMIT");
    const {rows:[personal]}=await db.query("select id from app.books where kind='personal' and owner_user_id=$1",[user]);
    const {zipSync,strToU8}=await import("fflate");
    const files:Record<string,Uint8Array>={};
    for(const table of ["profiles","user_preferences","notification_preferences","consents","payment_methods"]){
     files[table+".json"]=strToU8(JSON.stringify((await db.query("select * from app."+table+" where user_id=$1",[user])).rows));
    }
    files["borrowed.json"]=strToU8(JSON.stringify((await db.query("select app.my_borrowed_loans() loan")).rows.map(r=>r.loan)));
    files["attachments.json"]=strToU8(JSON.stringify((await db.query("select id,book_id,purpose,bytes,mime from app.files where owner_id=$1",[user])).rows));
    if(personal){const ledger=await exportBook(db,personal.id,"xlsx");files["personal-ledger.xlsx"]=new Uint8Array(await ledger.arrayBuffer());}
    return new Response(new Uint8Array(zipSync(files,{level:3})),{headers:{"Content-Type":"application/zip","Content-Disposition":"attachment; filename=personal-records.zip","Cache-Control":"private, no-store"}});
   }
   if(route==="push"&&method==="GET")return {key:process.env.VAPID_PUBLIC_KEY??null};
   if(route==="push"&&method==="POST"){
    const p=z.strictObject({endpoint:z.url().max(2048).refine(pushEndpoint),p256dh:z.string().regex(/^[A-Za-z0-9_-]{87}$/),auth:z.string().regex(/^[A-Za-z0-9_-]{22}$/)}).parse(body);
    await db.query("insert into app.push_subscriptions(user_id,session_id,endpoint,p256dh,auth) values($1,$2,$3,$4,$5) on conflict(endpoint) do update set session_id=excluded.session_id,p256dh=excluded.p256dh,auth=excluded.auth",[user,session.session.id,p.endpoint,p.p256dh,p.auth]);return {saved:true};
   }
   if(route==="push"&&method==="DELETE"){await db.query("delete from app.push_subscriptions where user_id=$1 and session_id=$2",[user,session.session.id]);return {saved:true};}
   if(route==="notifications/read"&&method==="POST"){await db.query("update app.notifications set read_at=now() where user_id=$1 and read_at is null",[user]);return {saved:true};}
   if(path[0]==="shared-deals"&&path.length===3&&path[2]==="respond"&&method==="POST"){
    const p=z.strictObject({subject:z.uuid(),decision:z.enum(["acknowledged","disputed"]),note:z.string().max(500).optional()}).parse(body);
    await db.query("select app.respond_to_deal($1,$2,$3,$4)",[z.uuid().parse(path[1]),p.subject,p.decision,p.note]);return {saved:true};
   }
   if(route==="notifications"&&method==="GET")return (await db.query("select id,kind,url,created_at,read_at from app.notifications order by created_at desc limit 50")).rows;
   if(route==="me"&&method==="PATCH"){
    const p=z.strictObject({name:z.string().min(2).max(80),city:z.string().max(80),bio:z.string().max(280),nameSearchable:z.boolean(),trustVisible:z.boolean()}).parse(body);
    await db.query("update app.profiles set full_name=$2,city=$3,bio=$4,name_searchable=$5,trust_visible=$6 where user_id=$1",[user,p.name,p.city,p.bio,p.nameSearchable,p.trustVisible]);return {saved:true};
   }
   throw new HttpError(404,"NOT_FOUND");
  },route==="home"||path[2]==="export"||route==="me/export");
  if(data instanceof Response)return data;
  for(const message of emails)await deliverEmail(message.to??session.user.email,message.subject,message.text,message.ceiling);
  return reply(data,(data as {changed?:boolean})?.changed?409:200);
 }catch(e){return failure(e);}
}
export {handle as GET,handle as PATCH,handle as POST,handle as DELETE};

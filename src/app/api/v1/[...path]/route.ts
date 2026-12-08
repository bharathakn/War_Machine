import {z} from "zod";
import {parsePhoneNumberFromString} from "libphonenumber-js";
import {createHash} from "node:crypto";
import {exportBook} from "@/server/exports";
import {sharedAction} from "@/server/sharing";
import {auth,appUrl,deliverEmail} from "@/server/auth";
import {withUser} from "@/server/db";
import {bookRequest} from "@/server/books";
import {reply,failure,HttpError} from "@/server/http";

export const dynamic="force-dynamic";
async function handle(req:Request,ctx:{params:Promise<{path:string[]}>}){
 try{
  const url=new URL(req.url),method=req.method;
  if(method!=="GET" && req.headers.get("origin")!==appUrl())throw new HttpError(403,"ORIGIN_FORBIDDEN");
  const session=await auth().api.getSession({headers:req.headers});
  if(!session?.user.emailVerified)throw new HttpError(401,"SIGN_IN_REQUIRED");
  const user=session.user.id, {path}=await ctx.params, route=path.join("/");
  let body:unknown={};
  if(!["GET","DELETE"].includes(method)){
   if(!req.headers.get("content-type")?.startsWith("application/json"))throw new HttpError(415,"JSON_REQUIRED");
   const reader=req.body?.getReader(),parts:Uint8Array[]=[];let length=0;
   if(reader)for(;;){const item=await reader.read();if(item.done)break;length+=item.value.length;if(length>65536){await reader.cancel();throw new HttpError(413,"BODY_TOO_LARGE");}parts.push(item.value);}
   body=JSON.parse(Buffer.concat(parts).toString());
  }
  const emails:{subject:string,text:string}[]=[];
  const data=await withUser(user,async db=>{
   const {rows:[profile]}=await db.query("select username,full_name as name,status,city,bio,name_searchable,trust_visible from app.profiles where user_id=$1",[user]);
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
   if(route==="home"&&method==="GET"){
    const books=(await db.query("select id,name,kind,currency,start_date::text,app.book_role(id) role from app.books where archived_at is null order by kind desc,created_at")).rows;
    const invites=(await db.query("select app.my_invitations() as i")).rows.map(r=>r.i);
    const shared=(await db.query("select app.my_borrowed_loans() as loan")).rows.map(r=>r.loan);
    return {books,invites,shared};
   }
   if(route==="books"&&method==="POST"){
    const p=z.strictObject({name:z.string().trim().min(1).max(80),currency:z.string().regex(/^[A-Z]{3}$/),timeZone:z.string().max(80)}).parse(body);
    return (await db.query("select app.create_partnership($1,$2,$3,$4) id",[crypto.randomUUID(),p.name,p.currency,p.timeZone])).rows[0];
   }
   if(method==="POST"&&path.length===3&&["agreements","shared-loans"].includes(path[0]))return sharedAction(db,user,path,body,emails);
   if(path.length===3&&path[0]==="books"&&path[2]==="export"&&method==="GET")return exportBook(db,z.uuid().parse(path[1]),url.searchParams.get("format")??"xlsx");
   if(path[0]==="books"&&path.length>=2)return bookRequest(db,user,path[1],path.slice(2),method,body,url);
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
   if(route==="notifications"&&method==="GET")return (await db.query("select id,kind,url,created_at,read_at from app.notifications order by created_at desc limit 50")).rows;
   if(route==="me"&&method==="PATCH"){
    const p=z.strictObject({name:z.string().min(2).max(80),city:z.string().max(80),bio:z.string().max(280),nameSearchable:z.boolean(),trustVisible:z.boolean()}).parse(body);
    await db.query("update app.profiles set full_name=$2,city=$3,bio=$4,name_searchable=$5,trust_visible=$6 where user_id=$1",[user,p.name,p.city,p.bio,p.nameSearchable,p.trustVisible]);return {saved:true};
   }
   throw new HttpError(404,"NOT_FOUND");
  },path[2]==="export");
  if(data instanceof Response)return data;
  for(const message of emails)await deliverEmail(session.user.email,message.subject,message.text);
  return reply(data,(data as {changed?:boolean})?.changed?409:200);
 }catch(e){return failure(e);}
}
export {handle as GET,handle as PATCH,handle as POST,handle as DELETE};

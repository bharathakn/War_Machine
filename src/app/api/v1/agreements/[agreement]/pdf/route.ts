import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {PDFDocument,rgb} from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import {z} from "zod";
import {withUser} from "@/server/db";
import {object,newObjectKey} from "@/server/storage";
import {memberSession,appUrl} from "@/server/auth";
import {HttpError,reply,failure} from "@/server/http";

async function render(id:string,r:{body:string,digest:string,email:string,accepted:Date,method:string}){
 if(createHash("sha256").update(r.body).digest("hex")!==r.digest)throw new HttpError(409,"AGREEMENT_DIGEST_CHANGED");
 const pdf=await PDFDocument.create();pdf.registerFontkit(fontkit);
 const font=await pdf.embedFont(await readFile(join(process.cwd(),"assets/fonts/NotoSans-Regular.ttf")),{subset:true});
 pdf.setTitle("Accepted loan agreement");pdf.setCreationDate(r.accepted);pdf.setModificationDate(r.accepted);
 let page=pdf.addPage([595,842]),y=785;
 function line(s:string,size=11){
  if(y<58){page=pdf.addPage([595,842]);y=785;}
  page.drawText(s,{x:48,y,font,size,color:rgb(.13,.16,.15)});y-=size+7;
 }
 line("Accepted loan agreement",20);y-=12;
 for(const paragraph of [r.body,"Agreement "+id,"SHA-256 "+r.digest,"Accepted by "+r.email,r.accepted.toISOString(),"Verification method "+r.method].join("\n").split("\n")){
  let text="";
  for(const char of paragraph){if(font.widthOfTextAtSize(text+char,11)>490){line(text);text="";}text+=char;}
  line(text);
 }
 return Buffer.from(await pdf.save());
}
export async function POST(req:Request,ctx:{params:Promise<{agreement:string}>}){
 let stored:string|undefined;
 try{
  if(req.headers.get("origin")!==appUrl())throw new HttpError(403,"ORIGIN_FORBIDDEN");
  const s=await memberSession(req.headers);if(!s?.user.emailVerified)throw new HttpError(401,"SIGN_IN_REQUIRED");
  const id=z.uuid().parse((await ctx.params).agreement);
  const file=await withUser(s.user.id,async db=>{
   await db.query("select pg_advisory_xact_lock(hashtextextended($1,0))",["agreement:"+id]);
   const {rows:[r]}=await db.query("select * from app.agreement_receipt($1)",[id]);
   if(!r)throw new HttpError(404,"NOT_FOUND");if(r.file_id)return r.file_id;
   if(!r.may_attach)throw new HttpError(403,"LENDER_OR_BORROWER_REQUIRED");
   const bytes=await render(id,r),key=newObjectKey();
   await object("PUT",key,bytes);stored=key;
   const {rows:[f]}=await db.query("insert into app.files(purpose,object_key,mime,bytes,sha256) values('agreement',$1,'application/pdf',$2,$3) returning id",[key,bytes.length,createHash("sha256").update(bytes).digest()]);
   await db.query("select app.attach_agreement_pdf($1,$2)",[id,f.id]);
   return f.id;
  });
  stored=undefined;return reply({file});
 }catch(e){if(stored)await object("DELETE",stored);return failure(e);}
}

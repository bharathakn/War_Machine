import {z} from "zod";
import {auth} from "@/server/auth";
import {withUser} from "@/server/db";
import {failure,HttpError} from "@/server/http";
import {object} from "@/server/storage";
export async function GET(req:Request,{params}:{params:Promise<{file:string}>}){
 try{const s=await auth().api.getSession({headers:req.headers});if(!s?.user.emailVerified)throw new HttpError(401,"SIGN_IN_REQUIRED");
 const id=z.uuid().parse((await params).file);
 const file=await withUser(s.user.id,async db=>(await db.query("select object_key,mime,purpose from app.file_for_reader($1)",[id])).rows[0]);
 if(!file)throw new HttpError(404,"NOT_FOUND");const bytes=await object("GET",file.object_key);
 return new Response(new Uint8Array(bytes),{headers:{"Content-Type":file.mime,"X-Content-Type-Options":"nosniff","Content-Disposition":file.mime==="image/webp"?"inline":"attachment","Cache-Control":"private, no-store"}});
 }catch(e){return failure(e);}
}

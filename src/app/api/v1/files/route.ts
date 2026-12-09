import {memberSession,appUrl} from "@/server/auth";
import {failure,HttpError,reply} from "@/server/http";
import {upload} from "@/server/storage";
export async function POST(req:Request){
 try{
  if(req.headers.get("origin")!==appUrl())throw new HttpError(403,"ORIGIN_FORBIDDEN");
  const s=await memberSession(req.headers);if(!s?.user.emailVerified)throw new HttpError(401,"SIGN_IN_REQUIRED");
  const len=Number(req.headers.get("content-length"));if(!len||len>3*1024*1024+16000)throw new HttpError(413,"FILE_SIZE");
  const form=await req.formData(),file=form.get("file");if(!(file instanceof File))throw new HttpError(400,"FILE_REQUIRED");
  return reply(await upload(s.user.id,String(form.get("book")??"")||null,String(form.get("purpose")),file,String(form.get("entry")??"")||undefined),201);
 }catch(e){return failure(e);}
}

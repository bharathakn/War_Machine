import "server-only";
import {AwsClient} from "aws4fetch";
import {mkdir,readFile,writeFile,unlink} from "node:fs/promises";
import {join,dirname} from "node:path";
import {createHash} from "node:crypto";
import sharp from "sharp";
import {z} from "zod";
import {withUser} from "./db";
import {HttpError} from "./http";

export async function object(method:"GET"|"PUT"|"DELETE",key:string,bytes?:Buffer){
 if(!/^[a-z]+\/\d{4}\/\d{2}\/[0-9a-f-]{36}$/.test(key))throw new HttpError(400,"BAD_FILE_KEY");
 if(process.env.APP_ENV==="local"&&process.env.WM_LOCAL_FILES_DIR){
  const path=join(process.env.WM_LOCAL_FILES_DIR,key);
  if(method==="PUT"){await mkdir(dirname(path),{recursive:true,mode:0o700});await writeFile(path,bytes!,{mode:0o600,flag:"wx"});}
  if(method==="DELETE")await unlink(path).catch(e=>{if(e.code!=="ENOENT")throw e;});
  if(method==="GET")return readFile(path);
  return Buffer.alloc(0);
 }
 const endpoint=process.env.S3_ENDPOINT,region=process.env.S3_REGION,bucket=process.env.S3_BUCKET,accessKeyId=process.env.S3_ACCESS_KEY_ID,secretAccessKey=process.env.S3_SECRET_ACCESS_KEY;
 if(!endpoint||!region||!bucket||!accessKeyId||!secretAccessKey)throw new HttpError(503,"FILE_STORAGE_UNAVAILABLE");
 const s3=new AwsClient({accessKeyId,secretAccessKey,region,service:"s3"});
 const url=new URL(endpoint);url.pathname=url.pathname.replace(/\/$/,"")+"/"+bucket+"/"+key;
 const res=await s3.fetch(url,{method,body:bytes?new Uint8Array(bytes):undefined,signal:AbortSignal.timeout(12000)});
 if(!res.ok)throw new HttpError(503,"FILE_STORAGE_UNAVAILABLE");
 return method==="GET"?Buffer.from(await res.arrayBuffer()):Buffer.alloc(0);
}
export function newObjectKey(){
 const date=new Date().toISOString().slice(0,7).replace("-","/");
 return (process.env.APP_ENV==="production"?"production":process.env.APP_ENV==="staging"?"staging":"local")+"/"+date+"/"+crypto.randomUUID();
}
const max=3*1024*1024;
export async function upload(user:string,book:string|null,purpose:string,file:File,entry?:string){
 z.enum(["avatar","payment_qr","attachment","payment_proof","statement"]).parse(purpose);
 if(book)z.uuid().parse(book);
 if(entry){z.uuid().parse(entry);if(!book||purpose!=="attachment")throw new HttpError(422,"FILE_SCOPE_INVALID");}
 if((["avatar","payment_qr","payment_proof"].includes(purpose))!==!book)throw new HttpError(422,"FILE_SCOPE_INVALID");
 if(file.size>max||!file.size)throw new HttpError(413,"FILE_SIZE");
 await withUser(user,async db=>{
  if(!(await db.query("select 1 from app.profiles where user_id=$1 and status='active'",[user])).rowCount)throw new HttpError(403,"NOT_ALLOWED");
  if(book&&!(await db.query("select app.can_write($1) ok",[book])).rows[0].ok)throw new HttpError(403,"NOT_ALLOWED");
 });
 let bytes:Buffer=Buffer.from(await file.arrayBuffer()),mime="image/webp";
 if(bytes.subarray(0,5).toString()==="%PDF-" && !["avatar","payment_qr"].includes(purpose)) mime="application/pdf";
 else {
  try{
   const pipeline=sharp(bytes,{limitInputPixels:25000000}).rotate();
   const meta=await pipeline.metadata();if(!["jpeg","png","webp"].includes(meta.format))throw new Error();
   const side=purpose==="avatar"?256:purpose==="payment_qr"?800:1600;
   bytes=await pipeline.resize({width:side,height:side,fit:"inside",withoutEnlargement:true}).webp({quality:80,lossless:purpose==="payment_qr"}).toBuffer();
  }catch{throw new HttpError(415,"UNSUPPORTED_FILE");}
 }
 if(bytes.length>max)throw new HttpError(413,"FILE_SIZE");
 const key=newObjectKey();
 await object("PUT",key,bytes);
 try{return await withUser(user,async db=>{
  await db.query("select pg_advisory_xact_lock(hashtextextended($1,0))",[user]);
  if(book)await db.query("select app.lock_book($1)",[book]);
  const {rows:[quota]}=await db.query("select app.file_quota_used($1::uuid) as usage",[book]);
  if(BigInt(quota.usage.person)+BigInt(bytes.length)>20n*1024n**2n || book&&BigInt(quota.usage.book)+BigInt(bytes.length)>100n*1024n**2n)throw new HttpError(422,"FILE_QUOTA");
  const saved=(await db.query("insert into app.files(book_id,purpose,object_key,mime,bytes,sha256) values($1,$2,$3,$4,$5,$6) returning id,bytes,mime",[book,purpose,key,mime,bytes.length,createHash("sha256").update(bytes).digest()])).rows[0];
  if(entry){
   const linked=await db.query("insert into app.attachments(book_id,file_id,subject_kind,subject_id) select $1,$2,'entry',id from app.entries where book_id=$1 and id=$3",[book,saved.id,entry]);
   if(!linked.rowCount)throw new HttpError(404,"ENTRY_NOT_FOUND");
  }
  return saved;
 });}catch(e){await object("DELETE",key);throw e;}
}

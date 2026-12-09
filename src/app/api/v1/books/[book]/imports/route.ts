import {z} from "zod";
import {memberSession,appUrl} from "@/server/auth";
import {withUser} from "@/server/db";
import {HttpError,reply,failure} from "@/server/http";
import {sheets,mapping,classify,hash} from "@/domain/imports/sheet";

export async function POST(req:Request,{params}:{params:Promise<{book:string}>}){
 try{
  if(req.headers.get("origin")!==appUrl())throw new HttpError(403,"ORIGIN_FORBIDDEN");
  const session=await memberSession(req.headers);
  if(!session?.user.emailVerified)throw new HttpError(401,"SIGN_IN_REQUIRED");
  const user=session.user.id,book=z.uuid().parse((await params).book);
  const len=Number(req.headers.get("content-length"));if(!len||len>2*1024*1024+16384)throw new HttpError(413,"FILE_SIZE");
  const b=await withUser(user,async db=>{
   const {rows:[r]}=await db.query("select b.start_date::text,c.decimals from app.books b join app.currencies c on c.code=b.currency where b.id=$1 and app.can_write(b.id)",[book]);
   if(!r)throw new HttpError(404,"NOT_FOUND");if(!r.start_date)throw new HttpError(422,"START_DATE_REQUIRED");return r;
  });
  const form=await req.formData(),file=form.get("file");
  if(!(file instanceof File))throw new HttpError(400,"FILE_REQUIRED");
  let workbook;
  try{workbook=await sheets(file);}catch(e){const msg=(e as Error).message;throw new HttpError(422,/^[A-Z_]+$/.test(msg)?msg:"INVALID_SPREADSHEET");}
  if(!form.has("mapping"))return reply({sheets:workbook.map(s=>({name:s.sheet,sample:s.data.slice(0,100)}))});
  const m=mapping.parse(JSON.parse(String(form.get("mapping")))),sheet=workbook[m.sheet];
  if(!sheet)throw new HttpError(422,"INVALID_SHEET");
  const rows=classify(sheet.data,m,b.decimals,b.start_date),key=hash([m,sheet.data]);
  return reply(await withUser(user,async db=>{
   await db.query("select app.lock_book($1)",[book]);
   const {rows:[latest]}=await db.query("select start_date::text from app.books where id=$1 and app.can_write(id)",[book]);
   if(latest?.start_date!==b.start_date)throw new HttpError(409,"BOOK_CHANGED");
   const {rows:[existing]}=await db.query("select id from app.imports where book_id=$1 and mapping->>'key'=$2",[book,key]);
   if(existing)return {id:existing.id,saved:true,alreadyImported:true};
   const {rows:known}=await db.query("select distinct parsed->>'key' as key from app.import_rows where book_id=$1 and parsed->>'key'=any($2::text[])",[book,rows.map(r=>r.parsed.key)]);
   const seen=new Set(known.map(r=>r.key));
   for(const row of rows){if(seen.has(row.parsed.key))row.parsed.kind="duplicate";seen.add(row.parsed.key);}
   const counts:Record<string,number>={history:0,review:0,error:0,duplicate:0};
   for(const r of rows)counts[r.parsed.kind]++;
   const checksum=hash([key,b.start_date,rows.map(r=>r.parsed.kind)]);
   if(!form.has("confirm"))return {counts,checksum,sample:rows.slice(0,20)};
   if(checksum!==form.get("confirm"))throw new HttpError(409,"PREVIEW_CHANGED");
   const {rows:[batch]}=await db.query("insert into app.imports(book_id,mode,mapping,status) values($1,$2,$3,'imported') returning id",[book,counts.review?"drafts":"history",JSON.stringify({...m,key,headers:sheet.data[m.header-1]})]);
   await db.query("insert into app.import_rows(book_id,import_id,row_no,raw,parsed,occurred_on,amount_minor,error) select $1,$2,x.* from jsonb_to_recordset($3) as x(row_no integer,raw jsonb,parsed jsonb,occurred_on date,amount_minor bigint,error text)",[book,batch.id,JSON.stringify(rows)]);
   return {id:batch.id,saved:true,counts};
  }));
 }catch(e){return failure(e);}
}

export async function GET(req:Request,{params}:{params:Promise<{book:string}>}){
 try{
  const s=await memberSession(req.headers);if(!s?.user.emailVerified)throw new HttpError(401,"SIGN_IN_REQUIRED");
  const book=z.uuid().parse((await params).book);
  const {bookRequest}=await import("@/server/books");
  return reply(await withUser(s.user.id,db=>bookRequest(db,s.user.id,book,["imports"],"GET",null,new URL(req.url))));
 }catch(e){return failure(e);}
}

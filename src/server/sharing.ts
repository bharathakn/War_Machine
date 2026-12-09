import "server-only";
import {createHmac,randomInt} from "node:crypto";
import {z} from "zod";
import type {Connection} from "./db";
import {HttpError} from "./http";
const minor=z.string().regex(/^(0|[1-9]\d{0,14})$/);
export async function sharedAction(db:Connection,user:string,path:string[],body:unknown,emails:{subject:string,text:string}[]){
 const [area,id,action]=path;z.uuid().parse(id);
 if(area==="shared-loans"&&action==="report"){
  const p=z.strictObject({paidOn:z.iso.date(),amountMinor:minor,principalMinor:minor.optional(),interestMinor:minor.optional(),note:z.string().max(500).optional(),proofId:z.uuid().optional()}).parse(body);
  return (await db.query("select app.report_payment($1,$2,$3,$4,$5,$6,$7,$8) id",[crypto.randomUUID(),id,p.paidOn,p.amountMinor,p.principalMinor,p.interestMinor,p.proofId,p.note])).rows[0];
 }
 if(area==="shared-loans"&&action==="withdraw-report"){
  const p=z.strictObject({report:z.uuid()}).parse(body);
  const {rows:[borrowed]}=await db.query("select j->'reports' as reports from app.my_borrowed_loans() j where j->>'id'=$1",[id]);
  if(!borrowed?.reports.some((r:{id:string;status:string})=>r.id===p.report&&r.status==="pending"))throw new HttpError(409,"REPORT_UNAVAILABLE");
  await db.query("select app.withdraw_report($1)",[p.report]);return {saved:true};
 }
 if(area==="shared-loans"&&action==="respond"){
  const p=z.strictObject({kind:z.enum(["acknowledged","disputed","balance_confirmed"]),eventId:z.uuid().optional(),balanceMinor:minor.optional(),note:z.string().max(500).optional()}).parse(body);
  await db.query("select app.respond_to_loan($1,$2,$3,$4,$5)",[id,p.eventId,p.kind,p.balanceMinor,p.note]);return {saved:true};
 }
 if(area==="agreements"){
  const secret=process.env.HMAC_SECRET;
  if(!secret||secret.length<32)throw new HttpError(503,"AGREEMENT_SERVICE_UNAVAILABLE");
  const mac=(code:string)=>createHmac("sha256",secret).update([id,user,code].join(":")).digest();
  if(action==="code"){
   const budget=await db.query("select app.hit_limit($1,3600,3) ok",["agreement:"+id+":"+user]);
   if(!budget.rows[0].ok)throw new HttpError(429,"RATE_LIMIT");
   const code=randomInt(1000000).toString().padStart(6,"0");
   await db.query("select app.start_agreement_code($1,$2)",[id,mac(code)]);
   emails.push({subject:"Verify your loan agreement",text:"Your confirmation code is "+code+". It expires in 10 minutes."});return {sent:true};
  }
  if(action==="accept"){
   const p=z.strictObject({code:z.string().regex(/^\d{6}$/),sha256:z.string().regex(/^[a-f0-9]{64}$/)}).parse(body);
   return (await db.query("select app.accept_agreement($1,$2,$3) status",[id,Buffer.from(p.sha256,"hex"),mac(p.code)])).rows[0];
  }
  if(action==="decline"){await db.query("select app.decline_agreement($1)",[id]);return {status:"declined"};}
 }
 throw new HttpError(404,"NOT_FOUND");
}

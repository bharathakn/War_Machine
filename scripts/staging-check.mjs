import {randomBytes,randomUUID} from "node:crypto";
import pg from "pg";
import nodemailer from "nodemailer";
import {AwsClient} from "aws4fetch";

const required=k=>{if(!process.env[k])throw new Error("Missing "+k);return process.env[k];};
if(process.env.APP_ENV!=="staging")throw new Error("Set APP_ENV=staging and use the staging project secrets.");
const origin=new URL(required("APP_URL"));
if(origin.protocol!=="https:")throw new Error("Staging requires an HTTPS URL.");
const results=[];
async function check(name,action){
 try{await action();results.push({name,status:"passed"});}
 catch{results.push({name,status:"failed"});}
}
await check("Two-person access settings",async()=>{
 const emails=new Set(required("SIGNUP_EMAILS").split(",").map(e=>e.trim().toLowerCase()).filter(Boolean));
 if(process.env.SIGNUPS_OPEN!=="false"||emails.size!==2||[...emails].some(email=>!/^.+@[^@ ]+\.[^@ ]+$/.test(email)))throw new Error();
});
for(const [key,role] of [["DATABASE_URL","wm_app"],["AUTH_DATABASE_URL","wm_auth"],["JOBS_DATABASE_URL","wm_jobs"]]){
 await check(role,async()=>{
  const client=new pg.Client({connectionString:required(key),connectionTimeoutMillis:10000});
  await client.connect();
  try{const {rows:[r]}=await client.query("select rolname,rolbypassrls,rolsuper from pg_roles where rolname=current_user");
   if(r.rolname!==role||r.rolbypassrls||r.rolsuper)throw new Error();
   if(role==="wm_app"&&(await client.query("select id from app.books limit 1")).rowCount)throw new Error();
  }finally{await client.end();}
 });
}
await check("Staging access and indexing",async()=>{
 const headers=process.env.VERCEL_AUTOMATION_BYPASS_SECRET?{"x-vercel-protection-bypass":process.env.VERCEL_AUTOMATION_BYPASS_SECRET}:{};
 const [health,personal]=await Promise.all(["/api/health","/api/v1/me"].map(path=>fetch(new URL(path,origin),{headers,redirect:"manual",signal:AbortSignal.timeout(12000)})));
 if(!health.ok||personal.status!==401||!personal.headers.get("x-robots-tag")?.includes("noindex"))throw new Error();
});
await check("SMTP authentication",async()=>{
 const mail=nodemailer.createTransport({host:"smtp.gmail.com",port:465,secure:true,connectionTimeout:10000,socketTimeout:10000,auth:{user:required("GMAIL_USER"),pass:required("GMAIL_APP_PASSWORD")}});
 try{await mail.verify();}finally{mail.close();}
});
await check("Private object write, read and removal",async()=>{
 const client=new AwsClient({accessKeyId:required("S3_ACCESS_KEY_ID"),secretAccessKey:required("S3_SECRET_ACCESS_KEY"),region:required("S3_REGION"),service:"s3"});
 const url=new URL(required("S3_ENDPOINT"));
 url.pathname=url.pathname.replace(/\/$/,"")+"/"+required("S3_BUCKET")+"/staging/check/"+randomUUID();
 const bytes=randomBytes(32),put=await client.fetch(url,{method:"PUT",body:bytes,signal:AbortSignal.timeout(12000)});
 if(!put.ok)throw new Error();
 try{
  const response=await client.fetch(url,{signal:AbortSignal.timeout(12000)});
  if(!response.ok||!Buffer.from(await response.arrayBuffer()).equals(bytes))throw new Error();
  if((await fetch(url,{redirect:"manual",signal:AbortSignal.timeout(12000)})).ok)throw new Error();
 }finally{if(!(await client.fetch(url,{method:"DELETE",signal:AbortSignal.timeout(12000)})).ok)throw new Error();}
});
if(process.env.GROQ_API_KEY)await check("Groq model availability",async()=>{
 for(const model of [required("AI_MODEL"),required("AI_FALLBACK_MODEL")]){
  const response=await fetch("https://api.groq.com/openai/v1/models/"+encodeURIComponent(model),{headers:{Authorization:"Bearer "+process.env.GROQ_API_KEY},signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw new Error();
 }
});
console.table(results);
if(results.some(r=>r.status==="failed"))process.exitCode=1;

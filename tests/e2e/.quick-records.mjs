import {verifyRecords} from "./records.mjs";
import {verifyArchive} from "./partnership-archive.mjs";
import {verifyIpoCreation} from "./ipo-create.mjs";
import {verifyPersonalHome} from "./personal-home.mjs";
import {verifyPayout} from "./payout.mjs";
import {verifyCurrency} from "./currency.mjs";
import {unzipSync,strFromU8} from "fflate";
import {readSheet} from "read-excel-file/node";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";
import {fresh,url,PW} from "../database/migrate.mjs";

const database=await fresh();
const localFiles=await mkdtemp(join(tmpdir(),"wm-browser-files-"));
const port=Number(process.env.WM_TEST_WEB_PORT??3196);
const origin="http://127.0.0.1:"+port;
const server=spawn(process.execPath,["node_modules/next/dist/bin/next",...(process.env.WM_TEST_DEV?["dev","--webpack"]:["start"]),"--hostname","127.0.0.1","--port",String(port)],{env:{
 WM_LOCAL_FILES_DIR:localFiles,PATH:process.env.PATH,NODE_ENV:process.env.WM_TEST_DEV?"development":"production",APP_ENV:"local",APP_URL:origin,SIGNUPS_OPEN:"false",SIGNUP_EMAILS:"partner_a@example.test,partner_b@example.test,outsider@example.test",CRON_SECRET:"synthetic-scheduled-job-key",
 BETTER_AUTH_SECRET:crypto.randomUUID()+crypto.randomUUID(),HMAC_SECRET:crypto.randomUUID(),
 DATABASE_URL:url("wm_app",PW.app,"wmtest"),AUTH_DATABASE_URL:url("wm_auth",PW.auth,"wmtest"),JOBS_DATABASE_URL:url("wm_jobs",PW.jobs,"wmtest"),
 NEXT_TELEMETRY_DISABLED:"1"
},stdio:["ignore","pipe","pipe"]});
let logs="";
server.stdout.on("data",c=>logs+=c.toString());
server.stderr.on("data",c=>logs+=c.toString());
async function until(check){
 for(let i=0;i<150;i++){const v=await check();if(v)return v;if(server.exitCode!==null)throw new Error("Web server stopped.");await new Promise(r=>setTimeout(r,150));}
 throw new Error("Timed out waiting for the local service.");
}
let browser;
try{
 await until(()=>fetch(origin+"/api/health").then(r=>r.ok).catch(()=>false));
 browser=await chromium.launch({executablePath:process.env.WM_TEST_CHROME||undefined,headless:true});
 const response=async(context,path,method="GET",data)=>{
  const send=()=>context.request.fetch(origin+path,{method,data,headers:{Origin:origin}});
  let res=await send();
  if(res.status()===429 && path.startsWith("/api/v1/") && method!=="GET"){
   // Exercise the production rate limit even when one browser runs a whole month of activity at once.
   await new Promise(resolve=>setTimeout(resolve,61000));
   res=await send();
  }
  const text=await res.text();return {status:res.status(),data:JSON.parse(text)};
 };
 async function ok(context,path,method="GET",data){
  const r=await response(context,path,method,data);
  assert(r.status<300,path+" "+r.status+" "+JSON.stringify(r.data));return r.data;
 }
 async function person(handle){
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const page=await context.newPage();
  page.on("pageerror",error=>console.error(error.message));
  await page.goto(origin+"/sign-in?mode=register");
  await page.getByLabel("Full name").fill(handle+" Example");
  await page.getByLabel("Email",{exact:true}).fill(handle+"@example.test");
  await page.getByLabel("Password",{exact:true}).fill("disposable-example-123");
  const offset=logs.length;
  await page.getByRole("button",{name:"Create account",exact:true}).click();
  await page.getByText("Check your inbox for the link to continue.").waitFor({timeout:10000});
  const link=await until(()=>logs.slice(offset).match(/http:\/\/127\.0\.0\.1:\d+\/api\/auth\/verify-email\?[^\s]+/)?.[0]);
  await page.goto(link);
  await page.goto(origin+"/workspace");
  await page.getByLabel("Full name").fill(handle+" Example");
  await page.getByLabel("Username").fill(handle);
  await page.getByLabel("Phone number").fill("+919876543210");
  await page.getByRole("checkbox").check();
  await page.getByRole("button",{name:"Create my personal book"}).click();
  await page.getByRole("heading",{name:"Dashboard",exact:true}).waitFor({timeout:8000}).catch(async e=>{throw new Error("Onboarding did not reach Home: "+(await page.locator("body").innerText()).slice(0,1200),{cause:e});});
  return {context,page};
 }
 const A=await person("partner_a"),B=await person("partner_b"),C=await person("outsider");
 const closed=await response(C.context,"/api/auth/sign-up/email","POST",{name:"Uninvited Example",email:"uninvited@example.test",password:"synthetic-invite-only-pass"});
 assert(closed.status>=400);
 const {id:book}=await ok(A.context,"/api/v1/books","POST",{name:"P1",currency:"INR",timeZone:"Asia/Kolkata"});
 const base="/api/v1/books/"+book;
 assert.equal((await response(C.context,base+"/workspace")).status,404);
 assert.equal((await response(C.context,base+"/audit")).status,404);
 const inv=await ok(A.context,base+"/invitations","POST",{kind:"member",email:"partner_b@example.test"});
 await ok(B.context,"/api/v1/invitations/accept","POST",{id:inv.id});
 const day=(await database.query("select app.book_today($1)::text as day",[book])).rows[0].day;
 A.page.setDefaultTimeout(4500);
 await verifyRecords({A,C,origin,ok,response,day});
 console.log("Record checks passed");
} catch(error) {
 const diagnostic=logs.split("\n").filter(l=>!/https?:\/\/|token|password|secret|\[Local development email\]/i.test(l)).slice(-12);
 console.error(diagnostic.join("\n"));throw error;
} finally {
 await browser?.close();server.kill();await database.end();await rm(localFiles,{recursive:true,force:true});
}

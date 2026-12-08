import {unzipSync,strFromU8} from "fflate";
import {readSheet} from "read-excel-file/node";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";
import {fresh,url,PW} from "../database/migrate.mjs";

const database=await fresh();
const port=Number(process.env.WM_TEST_WEB_PORT??3196);
const origin="http://127.0.0.1:"+port;
const server=spawn(process.execPath,["node_modules/next/dist/bin/next",...(process.env.WM_TEST_DEV?["dev","--webpack"]:["start"]),"--hostname","127.0.0.1","--port",String(port)],{env:{
 PATH:process.env.PATH,NODE_ENV:process.env.WM_TEST_DEV?"development":"production",APP_ENV:"local",APP_URL:origin,SIGNUPS_OPEN:"true",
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
  const res=await context.request.fetch(origin+path,{method,data,headers:{Origin:origin}});
  const text=await res.text();return {status:res.status(),data:JSON.parse(text)};
 };
 async function ok(context,path,method="GET",data){
  const r=await response(context,path,method,data);
  assert(r.status<300,path+" "+r.status+" "+JSON.stringify(r.data));return r.data;
 }
 async function person(handle){
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const page=await context.newPage();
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
  await page.getByRole("heading",{name:"Home",exact:true}).waitFor({timeout:8000}).catch(async e=>{throw new Error("Onboarding did not reach Home: "+(await page.locator("body").innerText()).slice(0,1200),{cause:e});});
  return {context,page};
 }
 const A=await person("partner_a"),B=await person("partner_b"),C=await person("outsider");
 const {id:book}=await ok(A.context,"/api/v1/books","POST",{name:"P1",currency:"INR",timeZone:"Asia/Kolkata"});
 const base="/api/v1/books/"+book;
 assert.equal((await response(C.context,base+"/workspace")).status,404);
 const inv=await ok(A.context,base+"/invitations","POST",{kind:"member",email:"partner_b@example.test"});
 await ok(B.context,"/api/v1/invitations/accept","POST",{id:inv.id});
 const day=new Date().toISOString().slice(0,10);
 await ok(A.context,base,"PATCH",{startDate:day});
 const bank=await ok(A.context,base+"/sections","POST",{name:"Bank 1",type:"bank"});
 const data=await ok(A.context,base+"/workspace");
 const draft=async(type,payload)=>await ok(A.context,base+"/commands","POST",{id:crypto.randomUUID(),type,version:1,payload:{occurredOn:day,...payload}});
 const confirm=async(context,d)=>ok(context,base+"/commands/"+d.id+"/confirm","POST",{previewHash:d.preview_hash});
 const opening=await draft("setup.opening_cash",{bank:bank.id,amountMinor:"6400000",verification:"verified"});
 assert.equal((await confirm(A.context,opening)).status,"posted");
 assert.equal((await confirm(A.context,opening)).status,"posted");
 const cap=await draft("setup.opening_capital",{member:data.book.member_id,amountMinor:"6400000",verification:"verified"});
 const pending=await confirm(A.context,cap);assert.equal(pending.status,"needs_approval");
 await ok(B.context,base+"/approvals/"+pending.approvalId+"/vote","POST",{previewHash:cap.preview_hash,decision:"approved"});
 await confirm(B.context,cap);
 const ending=await ok(A.context,base+"/workspace");
 assert.equal(ending.totals.capital,"6400000");assert.equal(ending.totals.realised,"0");assert.equal(ending.totals.opening_difference,"0");
 await A.page.goto(origin+"/workspace?book="+book);
 await A.page.getByText("₹64,000.00",{exact:true}).first().waitFor();
 assert.equal((await ok(A.context,base+"/timeline")).length,2);
 for(const partner of [A,B]){
  const archive=await partner.context.request.get(origin+base+"/export?format=csv");
  assert.equal(archive.status(),200,"CSV export "+(archive.ok()?"":await archive.text()));
  const files=unzipSync(await archive.body());
  assert.match(strFromU8(files["Summary.csv"]),/6400000/);
  const workbook=await partner.context.request.get(origin+base+"/export?format=xlsx");
  assert.equal(workbook.status(),200,"Excel export");
  assert((await readSheet(await workbook.body(),"Summary"))[1].includes("6400000"));
 }
 assert.equal((await response(C.context,base+"/export?format=csv")).status,404);
 const loans=await ok(A.context,base+"/sections","POST",{name:"Loans",type:"loans"});
 const borrower=await ok(A.context,base+"/parties","POST",{name:"Borrower C"});
 const loan=await draft("loan.give",{bank:bank.id,loansSection:loans.id,borrower:borrower.id,member:data.book.member_id,amountMinor:"120000",basis:"none",style:"free_form",agreement:"yes"});
 assert.equal((await confirm(A.context,loan)).status,"posted");
 const invite=await ok(A.context,base+"/invitations","POST",{kind:"borrower",partyId:borrower.id,email:"outsider@example.test"});
 await ok(C.context,"/api/v1/invitations/accept","POST",{id:invite.id});
 const {shared}=await ok(C.context,"/api/v1/home");
 assert.equal(shared.length,1);assert.equal(shared[0].principal,"120000");assert.equal(shared[0].id,loan.id);
 const agreement=shared[0].agreements[0], offset=logs.length;
 await ok(C.context,"/api/v1/agreements/"+agreement.id+"/code","POST",{});
 const code=await until(()=>logs.slice(offset).match(/Your confirmation code is (\d{6})/)?.[1]);
 assert.equal((await ok(C.context,"/api/v1/agreements/"+agreement.id+"/accept","POST",{code,sha256:agreement.sha256})).status,"accepted");
 await ok(C.context,"/api/v1/shared-loans/"+loan.id+"/report","POST",{paidOn:day,amountMinor:"10000",principalMinor:"10000",interestMinor:"0"});
 assert.equal((await ok(A.context,base+"/workspace")).totals.lent_out,"120000");
 assert.equal((await response(C.context,base+"/workspace")).status,404);
 console.log("Browser verification passed for private books, approvals, retries, mobile dashboard, CSV and XLSX exports, borrower-only sharing, agreement acceptance and reported payments pending lender review.");
} catch(error) {
 const diagnostic=logs.split("\n").filter(l=>!/https?:\/\/|token|password|secret|\[Local development email\]/i.test(l)).slice(-12);
 console.error(diagnostic.join("\n"));throw error;
} finally {
 await browser?.close();server.kill();await database.end();
}

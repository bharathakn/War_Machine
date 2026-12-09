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
 const closed=await response(C.context,"/api/auth/sign-up/email","POST",{name:"Uninvited Example",email:"uninvited@example.test",password:"synthetic-invite-only-pass"});
 assert(closed.status>=400);
 const {id:book}=await ok(A.context,"/api/v1/books","POST",{name:"P1",currency:"INR",timeZone:"Asia/Kolkata"});
 const base="/api/v1/books/"+book;
 assert.equal((await response(C.context,base+"/workspace")).status,404);
 const inv=await ok(A.context,base+"/invitations","POST",{kind:"member",email:"partner_b@example.test"});
 await ok(B.context,"/api/v1/invitations/accept","POST",{id:inv.id});
 const day=(await database.query("select app.book_today($1)::text as day",[book])).rows[0].day;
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
 const method=await ok(A.context,"/api/v1/me/payment-methods","POST",{label:"Test method",upiId:"synthetic@demo"});
 assert.equal((await ok(B.context,"/api/v1/me/payment-methods")).length,0);
 const loan=await draft("loan.give",{bank:bank.id,loansSection:loans.id,borrower:borrower.id,member:data.book.member_id,amountMinor:"120000",basis:"none",style:"free_form",agreement:"yes",paymentMethod:method.id});
 assert.equal((await confirm(A.context,loan)).status,"posted");
 const invite=await ok(A.context,base+"/invitations","POST",{kind:"borrower",partyId:borrower.id,email:"outsider@example.test"});
 await ok(C.context,"/api/v1/invitations/accept","POST",{id:invite.id});
 const {shared}=await ok(C.context,"/api/v1/home");
 assert.equal(shared.length,1);assert.equal(shared[0].principal,"120000");assert.equal(shared[0].id,loan.id);
 assert.equal(shared[0].payTo.upiId,"synthetic@demo");
 assert.equal((await response(B.context,base+"/loans/"+loan.id+"/payment-details","POST",{method:null})).status,403);
 const withdrawn=await ok(C.context,"/api/v1/shared-loans/"+loan.id+"/report","POST",{paidOn:day,amountMinor:"100"});
 await ok(C.context,"/api/v1/shared-loans/"+loan.id+"/withdraw-report","POST",{report:withdrawn.id});
 const agreement=shared[0].agreements[0], offset=logs.length;
 await ok(C.context,"/api/v1/agreements/"+agreement.id+"/code","POST",{});
 const code=await until(()=>logs.slice(offset).match(/Your confirmation code is (\d{6})/)?.[1]);
 assert.equal((await ok(C.context,"/api/v1/agreements/"+agreement.id+"/accept","POST",{code,sha256:agreement.sha256})).status,"accepted");
 await ok(C.context,"/api/v1/shared-loans/"+loan.id+"/report","POST",{paidOn:day,amountMinor:"10000",principalMinor:"10000",interestMinor:"0"});
 assert.equal((await ok(A.context,base+"/workspace")).totals.lent_out,"120000");
 assert.equal((await response(C.context,base+"/workspace")).status,404);
 const report=(await ok(A.context,base+"/workspace")).reports[0];
 const paid=await draft("loan.record_payment",{loan:loan.id,bank:bank.id,report:report.id,principalMinor:"10000",interestMinor:"0"});
 await confirm(A.context,paid); await confirm(A.context,paid);
 const borrowerHistory=(await ok(C.context,"/api/v1/home")).shared[0];
 assert.equal(borrowerHistory.reports.find(r=>r.id===report.id).status,"confirmed");
 assert.equal(borrowerHistory.reports.find(r=>r.id===withdrawn.id).status,"withdrawn");
 await ok(C.context,"/api/v1/shared-loans/"+loan.id+"/respond","POST",{kind:"acknowledged",eventId:borrowerHistory.events.find(e=>e.kind==="payment").id});
 await C.page.goto(origin+"/workspace?tab=loans");
 await C.page.getByText("P1 · ₹1,200.00",{exact:true}).click();
 await C.page.getByText("Outstanding principal",{exact:true}).waitFor();
 await C.page.getByText("UPI ID · synthetic@demo",{exact:true}).waitFor();
 await C.page.getByRole("button",{name:"Confirm shown balance",exact:true}).click();
 await C.page.getByText("You confirmed this balance.",{exact:true}).waitFor();
 assert.equal((await ok(A.context,base+"/workspace")).totals.lent_out,"110000");
 const file={name:"records.csv",mimeType:"text/csv",buffer:Buffer.from("date,description,amount\n2020-01-01,Old money,500\n"+day+",Cash interest,15.75\n"+day+",Cash interest,15.75")};
 const mapping=JSON.stringify({sheet:0,header:1,date:0,description:1,amount:2,dates:"ISO"});
 const imp=async(extra={})=>{const r=await A.context.request.post(origin+base+"/imports",{headers:{Origin:origin},multipart:{file,mapping,...extra}});assert.equal(r.status(),200,await r.text());return r.json();};
 const sample=await imp();assert.deepEqual(sample.counts,{history:1,review:1,duplicate:1,error:0});
 assert((await imp({confirm:sample.checksum})).saved);assert((await imp({confirm:sample.checksum})).alreadyImported);
 const imported=await ok(A.context,base+"/imports");
 assert.equal(imported.length,3);const row=imported.find(r=>r.parsed.kind==="review");
 await A.page.goto(origin+"/workspace?book="+book+"&tab=setup");
 await A.page.getByText("Cash interest · review",{exact:true}).click();
 const form=A.page.locator("details[open]").filter({has:A.page.getByText("Cash interest · review",{exact:true})}).last();
 await form.getByLabel("Bank or cash account").selectOption(bank.id);
 await form.getByRole("button",{name:"Preview entry"}).click();
 await form.getByRole("button",{name:"Confirm entry"}).click();
 await until(async()=>(await ok(A.context,base+"/imports")).find(r=>r.id===row.id)?.status==="posted");
 assert.equal((await ok(A.context,base+"/workspace")).totals.realised,"1575");
 const receipt=await ok(C.context,"/api/v1/agreements/"+agreement.id+"/pdf","POST",{});
 assert.equal((await ok(A.context,"/api/v1/agreements/"+agreement.id+"/pdf","POST",{})).file,receipt.file);
 const downloaded=await C.context.request.get(origin+"/api/v1/files/"+receipt.file);assert.equal(downloaded.status(),200);assert.equal((await downloaded.body()).subarray(0,5).toString(),"%PDF-");
 const party=await ok(A.context,base+"/parties","POST",{name:"Group X"});
 const fund=await draft("loan.give",{bank:bank.id,loansSection:loans.id,borrower:borrower.id,member:data.book.member_id,amountMinor:"1000000",basis:"none",style:"free_form",agreement:"no",funding:JSON.stringify([{party:party.id,principal:"400000",share:400000,route:"through_lender"}])});
 await confirm(A.context,fund);
 const pay=await draft("loan.record_payment",{loan:fund.id,bank:bank.id,principalMinor:"100000",interestMinor:"20000"});await confirm(A.context,pay);
 const fundingData=await ok(A.context,base+"/workspace");
 assert.equal(fundingData.totals.held_for_others,"48000");assert.equal(fundingData.totals.realised,"13575");
 const funderInvite=await ok(A.context,base+"/invitations","POST",{kind:"co_investor",partyId:party.id,email:"outsider@example.test"});
 await ok(C.context,"/api/v1/invitations/accept","POST",{id:funderInvite.id});
 const linkedHome=await ok(C.context,"/api/v1/home"),targetBook=linkedHome.books.find(b=>b.kind==="personal").id;
 assert.equal(linkedHome.funded[0].dueToMe,"48000");
 await ok(C.context,"/api/v1/me/connect-book","POST",{party:party.id,book:targetBook});
 await confirm(A.context,await draft("loan.pay_funder",{loan:fund.id,bank:bank.id,funder:fundingData.funders[0].id,amountMinor:"48000"}));
 const section=await ok(A.context,base+"/sections","POST",{name:"IPO",type:"deal"});
 const deal=await ok(A.context,base+"/deals","POST",{name:"Joint deal",section:section.id,parties:[party.id]});
 const round=await ok(A.context,base+"/deal-rounds","POST",{name:"IPO One",on:day,deal:deal.id});
 const dd=await ok(A.context,base+"/workspace"), us=dd.sides.find(s=>s.is_self),them=dd.sides.find(s=>!s.is_self);
 const acct=await ok(A.context,base+"/deal-accounts","POST",{label:"Demat label",holder:"Example holder",side:us.id,deal:deal.id});
 const postDeal=async(type,payload)=>{const d=await draft("deal."+type,{round:round.id,...payload});await confirm(A.context,d);return d;};
 await postDeal("transfer",{fromSide:them.id,toSide:us.id,amountMinor:"600000",bank:bank.id});
 const application=await postDeal("apply",{dealAccount:acct.id,fundingSide:them.id,amountMinor:"600000",bank:bank.id});
 await postDeal("result",{application:application.id,outcome:"allotted",costMinor:"600000",shares:"100",bank:bank.id});
 await postDeal("sale",{application:application.id,side:us.id,shares:"100",amountMinor:"680500",feeMinor:"500",bank:bank.id});
 const beforeFinal=await ok(A.context,base+"/workspace");assert.equal(beforeFinal.totals.realised,"13575");
 await postDeal("finalise",{});
 const owed=await ok(A.context,base+"/workspace");assert.equal(owed.totals.realised,"53575");assert.equal(owed.totals.owed_by_us,"640000");
 await postDeal("settle",{fromSide:us.id,toSide:them.id,principalMinor:"600000",profitMinor:"40000",bank:bank.id});
 const cleared=await ok(A.context,base+"/workspace");assert.equal(cleared.totals.owed_by_us,"0");assert.equal(cleared.rounds[0].status,"settled");
 const recipientBase="/api/v1/books/"+targetBook;
 const offered=await ok(C.context,recipientBase+"/linked-drafts");
 assert(offered.some(r=>r.type==="linked.loan_share"));assert(offered.some(r=>r.type==="linked.deal_event"));
 assert.equal((await ok(C.context,recipientBase+"/workspace")).totals.bank,"0");
 const projection=await ok(C.context,"/api/v1/home");assert.equal(projection.deals[0].rounds[0].status,"settled");
 await ok(C.context,"/api/v1/shared-deals/"+deal.id+"/respond","POST",{subject:round.id,decision:"acknowledged"});
 const bankOwner=await ok(A.context,base+"/real-accounts","POST",{label:"Statement account",holder:"Partner A",untracked:true});
 await ok(A.context,base+"/link-account","POST",{section:bank.id,account:bankOwner.id});
 const coverage=await ok(A.context,base+"/checks","POST",{sectionId:bank.id,asOf:day,actualMinor:"888888888",method:"covers_portion"});
 assert.equal(coverage.result,"covered");
 const partnerChecks=await ok(B.context,base+"/checks");
 assert.equal(partnerChecks[0].actual_minor,null);assert.equal(JSON.stringify(partnerChecks).includes("888888888"),false);
 for(const splitMethod of ["equal","contribution","time_amount","units","custom"]){
  const d=await draft("profit.split",{planBasis:"realised",splitMethod,fromOn:day,...(splitMethod==="custom"?{percentages:"750000,250000"}:{})});
  assert.equal(d.preview.split.amount,"53575");
  assert.equal(d.preview.split.members.reduce((n,m)=>n+BigInt(m.amount),0n),53575n);
  if(splitMethod==="custom"){
   const pending=await confirm(A.context,d);assert.equal(pending.status,"needs_approval");
   await ok(B.context,base+"/approvals/"+pending.approvalId+"/vote","POST",{previewHash:d.preview_hash,decision:"approved"});
   await confirm(B.context,d);
   assert.equal((await ok(A.context,base+"/workspace")).totals.allocated,"53575");
  }
 }
 // A locked-period correction preserves the original posting and requires a fresh vote.
 const income=(await ok(A.context,base+"/timeline")).find(r=>r.kind==="other_income");
 const proposal=await ok(B.context,base+"/entries/"+income.id+"/correction","POST",{action:"amend",reason:"Correct the received interest",amountMinor:"1600"});
 const mismatched=await response(A.context,base+"/commands","POST",{id:crypto.randomUUID(),type:"entry.amend",payload:{occurredOn:day,entry:income.id,correction:proposal.id,amountMinor:"1800",note:"Wrong amount"}});
 assert.equal(mismatched.status,409);
 const amend=await draft("entry.amend",{entry:income.id,correction:proposal.id,amountMinor:"1600",note:"Correct the received interest"});
 assert.equal(amend.preview.effects.length,4);
 const amendRequest=await confirm(A.context,amend);
 assert.equal(amendRequest.status,"needs_approval");
 await ok(B.context,base+"/approvals/"+amendRequest.approvalId+"/vote","POST",{previewHash:amend.preview_hash,decision:"approved"});
 await confirm(A.context,amend);await confirm(A.context,amend);
 assert.equal((await ok(A.context,base+"/workspace")).totals.realised,"53600");
 assert((await ok(B.context,base+"/timeline")).find(r=>r.id===income.id).is_reversed);
 assert.equal((await ok(A.context,base+"/corrections"))[0].status,"accepted");
 const amended=(await confirm(A.context,amend)).result.entryId;
 async function voted(d){
  const req=await confirm(A.context,d);
  await ok(B.context,base+"/approvals/"+req.approvalId+"/vote","POST",{previewHash:d.preview_hash,decision:"approved"});
  return confirm(A.context,d);
 }
 await voted(await draft("entry.archive",{entry:amended,note:"Remove the second entry"}));
 assert.equal((await ok(A.context,base+"/workspace")).totals.realised,"52000");
 const restored=await voted(await draft("entry.restore",{entry:amended,note:"Keep the confirmed interest"}));
 const nextAmend=await draft("entry.amend",{entry:restored.result.entryId,amountMinor:"1610",note:"Correct the restored interest"});
 assert.equal(nextAmend.preview.effects.find(l=>l.kind==="other_income"&&l.account==="cash").amount_minor,"1610");
 assert.equal((await response(A.context,base+"/members/"+data.book.member_id,"POST",{role:"member",status:"active"})).status,422);
 await ok(C.context,"/api/v1/me/visibility","POST",{email:"only_me",phone:"only_me",city:"only_me",bio:"only_me"});
 const personal=await C.context.request.get(origin+"/api/v1/me/export");
 assert.equal(personal.status(),200);assert(JSON.parse(strFromU8(unzipSync(await personal.body())["borrowed.json"])).length>0);
 const outsiderBank=await response(C.context,base+"/imports");assert.equal(outsiderBank.status,404);
 const personalA=(await ok(A.context,"/api/v1/home")).books.find(b=>b.kind==="personal").id;
 const personalPath="/api/v1/books/"+personalA;
 await ok(A.context,personalPath,"PATCH",{startDate:day});
 const moveSource=await ok(A.context,personalPath+"/sections","POST",{name:"Private investment selected for transfer",type:"physical",unit:"grams",holder:"Demo custodian"});
 const openingAsset=await ok(A.context,personalPath+"/commands","POST",{id:crypto.randomUUID(),type:"setup.opening_asset",payload:{occurredOn:day,asset:moveSource.id,costMinor:"100000",valueMinor:"130000",units:"20.12345678",verification:"verified"}});
 await ok(A.context,personalPath+"/commands/"+openingAsset.id+"/confirm","POST",{previewHash:openingAsset.preview_hash});
 const transfer=await ok(A.context,base+"/move-sections","POST",{id:crypto.randomUUID(),section:moveSource.id,direction:"into_partnership",occurredOn:day,amountMinor:"130000"});
 assert(!JSON.stringify(transfer.preview).includes(moveSource.id));
 const moveVote=await confirm(A.context,transfer);
 assert.equal((await response(A.context,base+"/commands/"+transfer.id+"/confirm","POST",{previewHash:transfer.preview_hash})).status,409);
 await ok(B.context,base+"/approvals/"+moveVote.approvalId+"/vote","POST",{previewHash:transfer.preview_hash,decision:"approved"});
 assert.equal((await response(B.context,base+"/commands/"+transfer.id+"/confirm","POST",{previewHash:transfer.preview_hash})).status,403);
 const moved=await confirm(A.context,transfer);assert.equal(moved.status,"posted");
 assert.deepEqual(await confirm(A.context,transfer),moved);
 assert(!(await ok(A.context,personalPath+"/workspace")).sections.some(s=>s.id===moveSource.id));
 assert.equal((await ok(A.context,personalPath+"/workspace")).totals.realised,"30000");
 const dest=(await ok(A.context,base+"/holdings")).find(s=>s.name==="Private investment selected for transfer");
 assert.equal(dest.quantity,"20.12345678");assert.equal(dest.quantity_unit,"grams");assert.equal(dest.cost,"130000");assert.equal(dest.est_value,"130000");
 const back=await ok(A.context,base+"/move-sections","POST",{id:crypto.randomUUID(),section:dest.id,direction:"into_personal",occurredOn:day,amountMinor:"130000"});
 await voted(back);
 assert.equal((await ok(A.context,personalPath+"/holdings")).find(s=>s.name===dest.name).est_value,"130000");
 const personalHolding=(await ok(A.context,personalPath+"/holdings")).find(s=>s.name===dest.name);
 assert.equal(personalHolding.quantity,"20.12345678");
 const receiver=await ok(A.context,personalPath+"/sections","POST",{name:"Personal bank",type:"bank"});
 const withdrawUnits=units=>({id:crypto.randomUUID(),type:"asset.withdraw",payload:{occurredOn:day,bank:receiver.id,asset:personalHolding.id,amountMinor:"5000",principalMinor:"5000",units}});
 assert.equal((await response(A.context,personalPath+"/commands","POST",withdrawUnits("20.12345679"))).status,422);
 const partial=await ok(A.context,personalPath+"/commands","POST",withdrawUnits("0.12345678"));
 const sold=await ok(A.context,personalPath+"/commands/"+partial.id+"/confirm","POST",{previewHash:partial.preview_hash});
 assert.equal((await ok(A.context,personalPath+"/holdings")).find(s=>s.id===personalHolding.id).quantity,"20");
 const archiveUnits=await ok(A.context,personalPath+"/commands","POST",{id:crypto.randomUUID(),type:"entry.archive",payload:{occurredOn:day,entry:sold.result.entryId,note:"Correct a quantity withdrawal"}});
 await ok(A.context,personalPath+"/commands/"+archiveUnits.id+"/confirm","POST",{previewHash:archiveUnits.preview_hash});
 assert.equal((await ok(A.context,personalPath+"/holdings")).find(s=>s.id===personalHolding.id).quantity,"20.12345678");
 const beforeLoss=await ok(A.context,base+"/workspace");
 await voted(await draft("loan.declare_default",{loan:fund.id,note:"Borrower default recorded"}));
 assert.equal((await database.query("select * from app.integrity_problems()")).rowCount,0);
 await voted(await draft("loan.record_recovery",{loan:fund.id,bank:bank.id,amountMinor:"25000"}));
 const beforeReopen=await ok(A.context,base+"/workspace");
 const reopening=await draft("loan.reopen",{loan:fund.id,note:"Reinstate unrecovered principal"});
 assert.equal(reopening.preview.reopen.postings.length,3);
 await voted(reopening);
 const reopened=await ok(A.context,base+"/workspace");
 assert.equal(reopened.loans.find(l=>l.id===fund.id).status,"active");
 assert.equal(reopened.totals.bank,beforeReopen.totals.bank);
 assert.equal(reopened.totals.held_for_others,beforeReopen.totals.held_for_others);
 assert.equal(BigInt(reopened.totals.lent_out),BigInt(beforeLoss.totals.lent_out)-15000n);
 assert.equal((await database.query("select * from app.integrity_problems()")).rowCount,0);
 const excess=await response(A.context,base+"/commands","POST",{type:"loan.record_recovery",id:crypto.randomUUID(),payload:{loan:fund.id,bank:bank.id,occurredOn:day,amountMinor:"100"}});
 assert.equal(excess.status,422);
 for(const job of ["morning","sweep"]){
  const r=await A.context.request.get(origin+"/api/jobs/"+job,{headers:{Authorization:"Bearer synthetic-scheduled-job-key"}});
  assert.equal(r.status(),200,job+" "+await r.text());
 }
 assert.equal((await A.context.request.get(origin+"/api/jobs/morning")).status(),401);
 console.log("Browser verification passed for private books, approvals, retries, mobile dashboard, CSV and XLSX exports, borrower-only sharing, agreement acceptance and lender review, duplicate imports, form posting, scheduled jobs, agreement PDF, co-funded loans, IPO settlement, all five splits, locked corrections, personal exports, shared-account privacy, opt-in drafts, closed signup, round-trip section moves and reopening after a partial recovery.");
} catch(error) {
 const diagnostic=logs.split("\n").filter(l=>!/https?:\/\/|token|password|secret|\[Local development email\]/i.test(l)).slice(-12);
 console.error(diagnostic.join("\n"));throw error;
} finally {
 await browser?.close();server.kill();await database.end();await rm(localFiles,{recursive:true,force:true});
}

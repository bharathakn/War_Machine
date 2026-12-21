import assert from "node:assert/strict";

export async function verifySplitBroker({A,B,ok,day,origin}){
 const {id:book}=await ok(A.context,"/api/v1/books","POST",{name:"Split checks",currency:"INR",timeZone:"Asia/Kolkata"});
 const base="/api/v1/books/"+book,root=origin+"/workspace?book="+book;
 const post=(path,body)=>ok(A.context,base+path,"POST",body);
 const get=()=>ok(A.context,base+"/workspace");
 const inv=await post("/invitations",{kind:"member",email:"partner_b@example.test"});
 await ok(B.context,"/api/v1/invitations/accept","POST",{id:inv.id});
 await ok(A.context,base,"PATCH",{startDate:day});
 const {id:bank}=await post("/sections",{name:"Local bank",type:"bank"});
 const {id:asset}=await post("/sections",{name:"IBKR",type:"investment",currency:"USD",market:"US Stock Market"});
 const member=(await get()).book.member_id;
 async function record(type,payload){
  const d=await post("/commands",{id:crypto.randomUUID(),type,version:1,payload:{occurredOn:day,...payload}});
  assert.equal((await post("/commands/"+d.id+"/confirm",{previewHash:d.preview_hash})).status,"posted");
 }
 await record("member.contribute",{bank,member,amountMinor:"1000000"});
 const page=await A.context.newPage();
 page.setDefaultTimeout(7500);
 const button=name=>page.getByRole("button",{name,exact:true});
 const field=name=>page.locator('[name="'+name+'"]');
 async function layout(screen){
  for(const width of [390,1320]){
   await page.setViewportSize({width,height:920});
   await page.evaluate(()=>document.fonts.ready);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),screen+" overflows at "+width);
   if(process.env.WM_TEST_SHOTS)await page.screenshot({path:process.env.WM_TEST_SHOTS+"/"+screen+width+".png",fullPage:true});
  }
 }
 try{
  await post("/commands",{id:crypto.randomUUID(),type:"member.contribute",version:1,payload:{occurredOn:day,bank,member,amountMinor:"20000"}});
  await page.goto(root+"&tab=add");
  await page.locator("details").filter({hasText:"Confirm saved draft"}).locator("summary").first().click();
  await layout("draft-actions");
  for(const action of ["Edit draft","Delete draft"]){
   await button(action).click();
   const dialog=page.getByRole("dialog",{name:action});
   await dialog.waitFor();
   await dialog.getByRole("button",{name:"Close",exact:true}).click();
  }
  await page.goto(root+"&tab=market&category=us&section="+asset);
  await button("Record deposit").click();
  await field("occurredOn").fill(day);
  await field("bank").selectOption(bank);
  await field("native-asset").fill("50");
  await field("rate-asset").fill("92");
  await field("feeMinor").fill("100");
  await layout("deposit");
  await button("Preview entry").click();
  await button("Confirm entry").click();
  await page.getByText("Entry posted.",{exact:true}).waitFor();
  const initial=await get();
  assert.equal(initial.totals.free_cash,"530000");
  assert.equal(initial.totals.spent,"10000");
  await field("tradeCurrency").selectOption("EUR");
  await field("occurredOn").fill(day);
  await field("bank").selectOption(bank);
  await field("native-asset").fill("5");
  await field("rate-asset").fill("100");
  await button("Preview entry").click();
  await button("Confirm entry").click();
  await page.getByText("Entry posted.",{exact:true}).waitFor();
  await record("asset.deposit",{bank,asset,amountMinor:"10000",tradeCurrency:"INR"});
  assert.equal((await get()).totals.free_cash,"470000");
  await post("/parties",{name:"Test borrower"});
  await page.goto(root+"&tab=loans");
  await button("Give a loan").click();
  assert.equal(await field("loansSection").inputValue(),"auto");
  await field("occurredOn").fill(day);
  await field("bank").selectOption(bank);
  await field("borrower").selectOption({index:1});
  await field("member").selectOption(member);
  await field("amountMinor").fill("100");
  for(const [k,v] of Object.entries({basis:"none",style:"free_form",agreement:"no"}))await field(k).selectOption(v);
  await button("Preview entry").click();
  await button("Confirm entry").click();
  await page.getByText("Entry posted.",{exact:true}).waitFor();
  assert.equal((await get()).loans.length,1);
  await record("money.income",{bank,amountMinor:"110000",note:"Sample income"});
  await page.goto(root);
  await page.locator(".profit-history + .book-export").waitFor();
  await button("Profit splitting").click();
  await page.getByLabel("Split period").selectOption("calendar");
  await layout("profit");
  await button("Preview split").click();
  await button("Submit for approval").click();
  await page.getByText(/awaiting approval or posting/).waitFor();
  const proposals=(await ok(B.context,base+"/approvals"));
  const a=proposals.find(r=>r.action==="profit_split");
  assert.equal(a.preview.split.amount,"100000");
  await ok(B.context,base+"/approvals/"+a.id+"/vote","POST",{decision:"approved",previewHash:a.payload_hash});
  await ok(B.context,base+"/commands/"+a.command_id+"/confirm","POST",{previewHash:a.payload_hash});
  const after=await get();
  assert.equal(after.totals.capital,"1100000");
  assert.deepEqual(after.splitChoices.map(s=>s.amount_minor),["50000","50000"]);
  assert.equal(after.totals.free_cash,"570000");
  await page.reload();
  await page.getByText(/All periods through/).waitFor();
  await page.goto(root);
  await page.locator(".profit-history + .book-export").waitFor();
  assert.equal(await page.locator(".split-record").count(),0);
  await page.locator(".partner-capital article").filter({hasText:"₹10,500"}).getByRole("button", {name:/Capital history/}).click();
  const changes=page.locator(".capital-history li");
  await changes.first().waitFor();
  assert.equal(await changes.count(),2);
  assert.match(await changes.first().innerText(),/Profit allocation[\s\S]*₹500[\s\S]*₹10,500/);
  assert.match(await changes.last().innerText(),/Contribution[\s\S]*₹10,000/);
  await layout("capital-history");
  await page.keyboard.press("Escape");
  await button("Profit splitting").click();
  await page.locator(".split-record summary").filter({hasText:"Equal shares"}).click();
  assert.equal(await page.locator(".split-record article").count(),2);
  await layout("split-history");
  console.log("Multi-currency broker, fees, first loan and approved capital split passed");
 }catch(error){console.error((await page.locator("main").innerText()).slice(0,1200));throw error;}
 finally{await page.close();}
}

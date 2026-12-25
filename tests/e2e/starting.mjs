import assert from "node:assert/strict";

export async function verifyStarting({A,B,C,ok,response,day,origin}){
 const {id}=await ok(A.context,"/api/v1/books","POST",{name:"Brought forward",currency:"INR",timeZone:"Asia/Kolkata"});
 const base="/api/v1/books/"+id,root=origin+"/workspace?book="+id;
 const post=(path,data)=>ok(A.context,base+path,"POST",data);
 const info=()=>ok(A.context,base+"/workspace");
 const inv=await post("/invitations",{kind:"member",email:"partner_b@example.test"});
 await ok(B.context,"/api/v1/invitations/accept","POST",{id:inv.id});
 const {members}=await info();
 const original=String(Number(day.slice(0,4))-3)+"-01-01";
 const cutover=new Date(Date.parse(day)-86400000*2).toISOString().slice(0,10);
 const position={date:cutover,rows:[
  {kind:"capital",member:members[0].id,name:members[0].name,amount:"15000",retained:"500",withdrawn:"500"},
  {kind:"capital",member:members[1].id,name:members[1].name,amount:"5000"},
  {kind:"bank",name:"Bank A",amount:"4000",holder:"Test Holder"},
  {kind:"us",name:"IBKR",amount:"100",currency:"USD",rate:"90",cost:"7000"},
  {kind:"commodity",name:"Gold",amount:"2000",cost:"1800",quantity:"0.5",unit:"g"},
  {kind:"loan",name:"Earlier borrower",amount:"5000",member:members[0].id,original,interest:"1"},
  {kind:"debt",name:"Earlier lender",amount:"3000",original},
  {kind:"claim",name:"Unpaid invoice",amount:"1000"},
  {kind:"ipo",name:"Earlier IPO",amount:"1000"}
 ]};
 const draft=await post("/position",{action:"save",position,version:null});
 const request={action:"submit",position,version:draft.version};
 const attempt=(user,data)=>response(user.context,base+"/position","POST",data);
 assert.equal((await attempt(A,request)).status,422);
 assert.equal((await attempt(B,request)).status,403);
 assert.equal((await response(C.context,base+"/position")).status,404);
 assert.equal((await info()).totals.bank,"0");
 position.rows[2].amount="5000";
 const saved=await post("/position",{...request,action:"save"});
 assert.equal((await attempt(A,request)).status,409);
 const page=await A.context.newPage();
 page.setDefaultTimeout(8500);
 try{
  await page.goto(root+"&tab=position");
  const button=name=>page.getByRole("button",{name,exact:true});
  await button("Review balances").waitFor();
  for(const width of [390,1320]){
   await page.setViewportSize({width,height:900});
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"Position overflow at "+width);
  }
  await button("Review balances").click();
  await button("Request approval").click();
  await page.waitForURL("**tab=approvals");
  const approval=(await ok(B.context,base+"/approvals")).find(a=>a.preview.position);
  assert.equal(approval.status,"pending");
  assert.equal((await info()).totals.bank,"0");
  const confirm=()=>post("/commands/"+approval.command_id+"/confirm",{previewHash:approval.payload_hash});
  await ok(B.context,base+"/approvals/"+approval.id+"/vote","POST",{decision:"approved",previewHash:approval.payload_hash});
  assert.equal((await confirm()).status,"posted");
  assert.equal((await confirm()).status,"posted");
  assert.equal((await attempt(A,{...request,version:saved.version})).status,409);
  const {totals,sections,loans}=await info();
  for(const [key,value] of Object.entries({total_value:20000,capital:20000,bank:5000,invested:11000,blocked:1000,owed_to_us:1000,owed_by_us:3000,lent_out:5000,realised:0,unrealised:0,opening_difference:0}))assert.equal(totals[key],String(value*100),key);
  assert.equal(loans[0].disbursed_on,original);
  const bank=sections.find(s=>s.type==="bank").id,debt=sections.find(s=>s.type==="debt").id;
  async function record(type,fields){
   const draft=await post("/commands",{id:crypto.randomUUID(),version:1,type,payload:{occurredOn:day,bank,...fields}});
   assert.equal((await post("/commands/"+draft.id+"/confirm",{previewHash:draft.preview_hash})).status,"posted");
  }
  await record("debt.repay",{debt,amountMinor:"100000",interestMinor:"5000"});
  await record("loan.record_payment",{loan:loans[0].id,principalMinor:"200000",interestMinor:"5000",settlement:"no"});
  await record("claim.collect",{claim:sections.find(s=>s.type==="claim").id,amountMinor:"100000"});
  await record("ipo.collect",{ipoCarry:sections.find(s=>s.type==="ipo_carry").id,amountMinor:"100000",proceedsMinor:"110000"});
  const after=(await info()).totals;
  assert.equal(after.realised,"10000");
  assert.equal(after.total_value,"2010000");
  assert.equal(after.lent_out,"300000");
  assert.equal(after.owed_by_us,"200000");
  assert.equal(after.bank,"810000");
  for(const splitMethod of ["equal","contribution","time_amount","custom","units"]){
   const payload={occurredOn:day,fromOn:cutover,planBasis:"realised_unrealised",splitMethod,...(splitMethod==="custom"?{percentages:"500000,500000"}:{})};
   const split=await post("/commands",{id:crypto.randomUUID(),version:1,type:"profit.split",payload});
   assert.equal(split.preview.split.amount,"10000");
   assert.equal(split.preview.split.members.length,2);
   if(splitMethod==="units")assert.deepEqual(split.preview.split.members.map(m=>m.amount).sort(),["2500","7500"]);
  }
  const earlier=await post("/commands",{id:crypto.randomUUID(),version:1,type:"profit.split",payload:{occurredOn:cutover,fromOn:cutover,planBasis:"realised",splitMethod:"equal"}});
  assert.equal(earlier.preview.split.amount,"0");
  assert.equal(earlier.preview.split.members.length,2);
  const excel=await A.context.request.get(origin+base+"/export?format=xlsx&report=book");
  assert.equal(excel.status(),200);
  const trial=await ok(A.context,"/api/v1/books","POST",{name:"Solo opening",currency:"INR",timeZone:"Asia/Kolkata"});
  await page.goto(origin+"/workspace?book="+trial.id+"&tab=position");
  await page.locator('input[name="amount-0"]').fill("5000");
  await button("Bank or cash").click();
  await page.locator('input[name="name-1"]').fill("Trial bank");
  await page.locator('input[name="amount-1"]').fill("5000");
  await button("Save draft").click();
  await page.getByText("Draft saved. No balances have changed.").waitFor();
  await page.reload();
  assert.equal(await page.locator('input[name="amount-1"]').inputValue(),"5000");
  await button("Review balances").click();
  await button("Record starting position").click();
  await page.waitForURL("**tab=home");
  assert.equal((await ok(A.context,"/api/v1/books/"+trial.id+"/workspace")).totals.bank,"500000");
  const gapBook=(await ok(A.context,"/api/v1/books","POST",{name:"Reconciliation trial",currency:"INR",timeZone:"Asia/Kolkata"})).id;
  const gapPath="/api/v1/books/"+gapBook;
  const who=(await ok(A.context,gapPath+"/workspace")).book.member_id;
  const gapRows=[{kind:"capital",name:"A",amount:"20000",member:who},{kind:"bank",name:"Cash",amount:"18000"}];
  const gapRequest={action:"submit",position:{date:day,rows:gapRows,acknowledgedDifference:"-200000"},version:null};
  assert.equal((await ok(A.context,gapPath+"/position","POST",gapRequest)).status,"posted");
  const gapInfo=await ok(A.context,gapPath+"/workspace");
  assert.equal(gapInfo.totals.opening_difference,"-200000");
  assert.equal(gapInfo.totals.realised,"0");
  const splitBlocked=await response(A.context,gapPath+"/commands","POST",{id:crypto.randomUUID(),version:1,type:"profit.split",payload:{occurredOn:day,fromOn:day,splitMethod:"equal",planBasis:"realised"}});
  assert.equal(splitBlocked.data.error.code,"OPENING_UNRESOLVED");
  const forgotten=await ok(A.context,gapPath+"/commands","POST",{id:crypto.randomUUID(),version:1,type:"setup.opening_cash",payload:{bank:gapInfo.sections[0].id,occurredOn:day,amountMinor:"200000",verification:"verified"}});
  await ok(A.context,gapPath+"/commands/"+forgotten.id+"/confirm","POST",{previewHash:forgotten.preview_hash});
  assert.equal((await ok(A.context,gapPath+"/workspace")).totals.opening_difference,"0");
  await verifyPersonalOpening(C,ok,day);
  console.log("Opening review, approvals, clean cutover, repayments and later gains passed");
 }catch(e){console.error((await page.locator("main").innerText()).slice(-700));throw e;}
 finally{await page.close();}
}

async function verifyPersonalOpening(C,ok,day){
 const personal=(await ok(C.context,"/api/v1/home")).books.find(b=>b.kind==="personal");
 const path="/api/v1/books/"+personal.id;
 const solo=await ok(C.context,path+"/workspace");
 // The full browser journey may already have used this personal book.
 if(!solo.canStart)return;
 const snapshot={date:day,rows:[{kind:"capital",name:"Example",member:solo.book.member_id,amount:"5000"},{kind:"loan",name:"Old loan",amount:"5000",member:solo.book.member_id,original:"2023-11-29",due:"2024-11-29"}]};
 const saved=await ok(C.context,path+"/position","POST",{action:"save",position:snapshot,version:null});
 await ok(C.context,path+"/position","POST",{action:"clear",position:snapshot,version:saved.version});
 assert.equal((await ok(C.context,path+"/position")).status,"empty");
 await ok(C.context,path+"/position","POST",{action:"submit",position:snapshot,version:null});
 const personalAfter=await ok(C.context,path+"/workspace");
 assert.equal(personalAfter.totals.bank,"0");
 assert.equal(personalAfter.loans[0].overdue,true);
 console.log("Personal ledger, draft clear and overdue opening loan passed");
}

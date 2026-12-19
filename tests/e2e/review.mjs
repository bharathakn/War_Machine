import {readSheet} from "read-excel-file/node";
import assert from "node:assert/strict";

export async function verifyReview({A,ok,response,day,origin}){
 const {id}=await ok(A.context,"/api/v1/books","POST",{name:"R & B review",bank:"SBI",currency:"INR",timeZone:"Asia/Kolkata",startDate:day});
 const path="/api/v1/books/"+id;
 const post=(suffix,body)=>ok(A.context,path+suffix,"POST",body);
 const get=()=>ok(A.context,path+"/workspace");
 const {id:deal}=await post("/deals",{name:"Varun",newSection:"IPOs",parties:[],newParties:["Varun"]});
 const data=await get(),bank=data.sections.find(s=>s.type==="bank").id;
 await post("/records/sections/"+bank,{action:"rename",name:"SBI",holder:"Example"});
 const other=await post("/sections",{name:"Another bank",type:"bank",holder:"Another holder"});
 const us=data.sides.find(s=>s.is_self).id;
 const account=await post("/deal-accounts",{deal,side:us,label:"Application",holder:"Example"});
 async function record(type,input){
  const draft=await post("/commands",{id:crypto.randomUUID(),type,payload:{occurredOn:day,...input}});
  await post("/commands/"+draft.id+"/confirm",{previewHash:draft.preview_hash});
  return draft.id;
 }
 await record("member.contribute",{member:data.book.member_id,bank,amountMinor:"1500000"});
 const page=A.page;
 for(const loss of [false,true]){
  const name=loss?"Loss example":"Lalbaba Engineering";
  const {id:round}=await post("/deal-rounds",{deal,name,on:day});
  if(!loss){
   for(const [candidate,amountMinor] of [[other.id,"1500000"],[bank,"1500001"],[undefined,"1500000"]]){
    const bad=await response(A.context,path+"/commands","POST",{id:crypto.randomUUID(),type:"deal.apply",payload:{round,occurredOn:day,dealAccount:account.id,bank:candidate,amountMinor}});
    assert.equal(bad.status,422,JSON.stringify(bad));
   }
   const stale=await post("/commands",{id:crypto.randomUUID(),type:"deal.apply",
    payload:{round,occurredOn:day,dealAccount:account.id,bank,amountMinor:"1500000"}});
   await record("money.transfer",{bank,otherBank:other.id,amountMinor:"1"});
   const retry=await response(A.context,path+"/commands/"+stale.id+"/confirm","POST",{previewHash:stale.preview_hash});
   assert.equal(retry.status,422);
   assert.match(retry.data.error.code,/INSUFFICIENT_AVAILABLE_BANK_BALANCE/);
   await record("money.transfer",{bank:other.id,otherBank:bank,amountMinor:"1"});
   await page.goto(origin+"/workspace?book="+id+"&tab=deals&ipo="+deal);
   const form=page.locator(".ipo-round").filter({hasText:name});
   await form.locator(":scope > summary").click();
   await form.getByRole("button",{name:"Record application",exact:true}).click();
   await form.locator('input[type=date]').fill(day);
   await form.locator("select[name=dealAccount]").selectOption(account.id);
   await form.locator("input[name=amountMinor]").fill("15001");
   const select=form.locator(".ipo-bank select");
   await select.waitFor();
   assert.doesNotMatch(await select.innerText(),/Another bank/);
   assert.equal(await select.inputValue(),"");
   const preview=form.getByRole("button",{name:"Preview entry"});
   assert(await preview.isDisabled());
   await form.locator("input[name=amountMinor]").fill("15000");
   assert.equal(await select.inputValue(),bank);
   await preview.click();
   await form.locator(".review").waitFor();
  }
  const application=await record("deal.apply",{dealAccount:account.id,bank,round,amountMinor:"1500000"});
  await record("deal.result",{bank,round,application,outcome:"allotted",costMinor:"1400000",shares:"16"});
  await record("deal.sale",{bank,round,application,side:us,amountMinor:loss?"1220000":"1600000",feeMinor:"10000",shares:"16"});
  await page.goto(origin+"/workspace?book="+id+"&tab=deals&ipo="+deal);
  const card=page.locator(".ipo-round").filter({has:page.locator("summary").filter({hasText:name})});
  await card.locator(":scope > summary").click();
  await card.getByRole("button",{name:"Finalise deal",exact:true}).click();
  await card.locator('input[type="date"]').fill(day);
  await card.getByRole("button",{name:"Preview entry"}).click();
  const review=card.locator(".review");
  await review.waitFor({timeout:8000});
  const check=async(label,expected)=>assert.equal(await review.locator(".row").filter({hasText:label}).locator("b").textContent(),expected);
  await check(loss?"Net IPO loss":"Net IPO profit",loss?"−₹1,900":"+₹1,900");
  await check("Our share",loss?"−₹950":"+₹950");
  await check("Partner share",loss?"−₹950":"+₹950");
  await check(loss?"Varun owes R & B review":"R & B review owes Varun","₹950");
  assert.doesNotMatch(await review.innerText(),/deal (pending|settlement|profit)/i);
  if(!loss){
   await check("No money entered","₹0");
   await check("Held for Varun","₹950");
   await check("Available cash","₹15,950");
   await check("Awaiting IPO split","₹0");
  }
  if(process.env.WM_TEST_SHOTS)await review.screenshot({path:process.env.WM_TEST_SHOTS+(loss?"/loss.png":"/profit.png")});
  await card.getByRole("button",{name:"Confirm entry"}).click();
  await card.getByText("Record settlement",{exact:true}).waitFor({timeout:8000});
  const updated=await get();
  assert.equal(updated.totals.realised,loss?"0":"95000");
  assert.equal(updated.totals.bank,loss?"1500000":"1690000");
  if(!loss){
   const summary=await page.locator(".ipo-profits").innerText();
   assert.match(summary,/1,900/);
   assert.equal(summary.match(/₹950/g)?.length,2,summary);
   assert.match(summary,/Varun/);
   if(process.env.WM_TEST_SHOTS)await page.locator(".ipo-profits").screenshot({path:process.env.WM_TEST_SHOTS+"/shares.png"});
   const file=page.waitForEvent("download");
   await page.getByRole("button",{name:"Download Excel"}).click();
   const bytes=await (await file).path();
   const [,row]=await readSheet(bytes,"IPO applications");
   assert.deepEqual(row.slice(3,8),["Application","Example","R & B review","SBI",15000]);
   assert.deepEqual((await readSheet(bytes,"IPO summary")).slice(1).map(r=>r[5]),[950,950]);
   assert.deepEqual((await readSheet(bytes,"IPO results"))[1].slice(11,15),[1900,1900,950,950]);
   for(const [scope,sheet] of [["book","Profit and loss"],["accounts&sections="+bank,"Account balances"],["loans","Loan balances"]]){
    const res=await A.context.request.get(origin+path+"/export?format=xlsx&report="+scope);
    assert.equal(res.status(),200,scope);
    const result=await readSheet(await res.body(),sheet);
    assert(result.length>0);
    if(scope==="book")assert.equal(result.at(-1)[2],950);
    if(scope.startsWith("accounts"))assert.deepEqual(result.slice(1).map(r=>r[0]),["SBI"]);
   }
   const denied=await A.context.request.get(origin+path+"/export?format=xlsx&report=ipo&deal="+crypto.randomUUID());
   assert.equal(denied.status(),404);
   await page.goto(origin+"/workspace?book="+id+"&tab=deals");
   const totals=await page.locator(".ipo-profits").innerText();
   assert.match(totals,/1,900/);
   assert.equal(totals.match(/₹950/g)?.length,2);
  }
 }
 await page.goto(origin+"/workspace?book="+id+"&tab=timeline");
 const profitEntry=page.locator("details").filter({has:page.locator("summary").filter({hasText:"+₹1,900.00"})});
 await profitEntry.locator("summary").first().click();
 await profitEntry.locator(".row").filter({hasText:"Our share"}).getByText("+₹950",{exact:true}).waitFor();
 await page.goto(origin+"/workspace?book="+id+"&tab=market&category=cash&section="+bank);
 const transfer=page.locator(".movements tbody tr").filter({hasText:"Deal result shared"});
 await transfer.first().waitFor();
 assert.equal(await transfer.first().locator("td").last().innerText(),"₹0");
}

// An application recorded by another book uses the recipient's own holder and funds.
export async function verifyApplicationCopy({A,C,ok,day,origin}){
 const newBook=async(person,name)=>"/api/v1/books/"+(await ok(person.context,"/api/v1/books","POST",{name,currency:"INR",timeZone:"Asia/Kolkata",startDate:day})).id;
 const source=await newBook(A,"IPO source"),target=await newBook(C,"IPO recipient");
 const host=(suffix,body)=>ok(A.context,source+suffix,"POST",body);
 const local=(suffix,body)=>ok(C.context,target+suffix,"POST",body);
 const party=await host("/parties",{name:"Partner"});
 const invite=await host("/invitations",{kind:"co_investor",partyId:party.id,email:"outsider@example.test"});
 await ok(C.context,"/api/v1/invitations/accept","POST",{id:invite.id});
 await ok(C.context,"/api/v1/me/connect-book","POST",{party:party.id,book:target.split("/").pop()});
 const {id:deal}=await host("/deals",{name:"Test IPO",newSection:"IPO",parties:[party.id]});
 const {id:round}=await host("/deal-rounds",{deal,name:"Partner IPO",on:day});
 const side=(await ok(A.context,source+"/workspace")).sides.find(s=>!s.is_self).id;
 const {id:dealAccount}=await host("/deal-accounts",{deal,side,label:"Partner account",holder:"Private name"});
 const d=await host("/commands",{type:"deal.apply",id:crypto.randomUUID(),payload:{round,dealAccount,occurredOn:day,amountMinor:"1500000"}});
 await host("/commands/"+d.id+"/confirm",{previewHash:d.preview_hash});
 const {id:bank}=await local("/sections",{type:"bank",holder:"Local holder",name:"Recipient bank"});
 const member=(await ok(C.context,target+"/workspace")).book.member_id;
 const deposit=await local("/commands",{type:"member.contribute",id:crypto.randomUUID(),payload:{member,bank,amountMinor:"1500000",occurredOn:day}});
 await local("/commands/"+deposit.id+"/confirm",{previewHash:deposit.preview_hash});
 const [copy]=await ok(C.context,target+"/linked-drafts");
 assert.equal(copy.application.amountMinor,"1500000");
 assert.doesNotMatch(JSON.stringify(copy),/Private name/);
 const page=C.page;
 await page.goto(origin+"/workspace?book="+target.split("/").pop()+"&tab=deals&ipo=copies");
 const event=page.locator("details").filter({has:page.locator("summary").filter({hasText:/Partner IPO · Record IPO application/})}).last();
 await event.locator("summary").first().click();
 await event.locator("input[name=holder]").fill("Local holder");
 const select=event.locator("select[name=bank]");
 await select.waitFor({timeout:5000});
 assert.equal(await select.inputValue(),bank);
 await event.getByRole("button",{name:"Preview in my book"}).click();
 await event.getByRole("button",{name:"Confirm this copy"}).click();
 await page.getByText(/Partner IPO · Record IPO application · posted/).waitFor({timeout:6000});
 assert.equal((await ok(C.context,target+"/workspace")).totals.bank,"0");
}

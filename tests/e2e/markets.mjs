import assert from "node:assert/strict";

export async function verifyMarkets({A,C,origin,id,bank,day}){
 const page=A.page,home=origin+"/workspace?book="+id;
 const button=name=>page.getByRole("button",{name,exact:true});
 async function checkLayout(screen){
  await page.evaluate(()=>window.scrollTo(0,0));
  for(const width of [1536,390]){
   await page.setViewportSize({width,height:width===390?844:1024});
   await page.evaluate(()=>document.fonts.ready);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),screen+" overflow at "+width);
   if(process.env.WM_TEST_SHOTS)await page.screenshot({path:process.env.WM_TEST_SHOTS+"/"+screen+width+".png"});
  }
 }
 await page.goto(origin+"/workspace");
 await button("Currency checks").waitFor();
 await checkLayout("dashboard");
 await button("Currency checks").click();
 await page.getByRole("link",{name:/Indian Stock Market/}).waitFor();
 await checkLayout("categories");
 await button("Add category").click();
 await page.getByLabel("Category name").fill("Mutual funds");
 await button("Save category").click();
 await page.getByRole("link",{name:/Mutual funds/}).waitFor();
 for(const [market,broker,currency] of [["Indian","Groww","INR"],["US","US broker","USD"]]){
  await page.goto(home);
  await page.getByRole("link",{name:new RegExp(market+" Stock Market")}).click();
  await button("Add broker").click();
  assert.equal(await page.getByLabel("Statement currency").inputValue(),currency);
  await page.getByLabel("Broker name").fill(broker);
  await button("Save account").click();
  const account=page.locator(".account-row").filter({hasText:broker});
  await account.waitFor();
  await page.reload();
  await account.waitFor();
  await checkLayout("brokers"+market);
  await account.click();
  async function record(label,fields,expected){
   await button(label).click();
   const form=page.locator("form").filter({has:button("Preview entry")});
   await form.locator('[name=occurredOn]').fill(day);
   assert.equal(await form.locator("select[name=asset] option:checked").innerText().then(s=>s.split(" (")[0]),broker);
   if(label!=="Update value")await form.locator("select[name=bank]").selectOption(bank);
   for(const [key,value] of Object.entries(fields))await form.locator('input[name="'+key+'"]').fill(value);
   await button("Preview entry").click();
   await button("Confirm entry").click({timeout:8000}).catch(async err=>{throw new Error((await page.locator("main").innerText()).slice(0,900),{cause:err});});
   await page.locator(".movements tbody").getByText(expected,{exact:false}).waitFor({timeout:8000});
   await page.getByText("Entry posted.",{exact:true}).waitFor();
  }
  if(currency==="INR"){
   await record("Record deposit",{amountMinor:"500"},"+₹500");
   await record("Record withdrawal",{amountMinor:"100",principalMinor:"90"},"−₹100");
   await record("Update value",{valueMinor:"450"},"₹450");
   await page.locator(".summary-band").getByText("+₹50",{exact:true}).waitFor();
   await button("Update value").click();
   await checkLayout("broker");
   await page.getByLabel("Transaction type").selectOption("asset_withdrawal");
   await page.locator(".movements tbody").getByText("Withdrawal",{exact:true}).waitFor();
   assert.equal(await page.locator(".movements tbody tr").count(),1);
  }else{
   await record("Record deposit",{"native-asset":"5","rate-asset":"80"},"+₹400");
   await record("Update value",{"native-value":"6","rate-value":"82"},"₹492");
   await page.locator(".summary-band").getByText("+₹92",{exact:true}).waitFor();
   await C.page.goto(page.url());
   await C.page.getByRole("heading",{name:broker}).waitFor();
   assert.equal(await C.page.getByRole("button",{name:"Update value"}).count(),0);
  }
 }
}

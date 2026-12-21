import assert from "node:assert/strict";

export async function verifyBookScreens({origin,book,A,B,C}){
 const tabs={home:"Currency checks",partnerships:"Partnerships",add:"Add entry",loans:"Loans",me:"Me",holdings:"Holdings",deals:"IPOs",timeline:"Timeline",approvals:"Approvals",checks:"Checks",setup:"Setup",notifications:"Notifications"};
 for(const [person,role] of [[A,"admin"],[B,"member"],[C,"viewer"]]){
  const page=await person.context.newPage();
  try{
   for(const [tab,heading] of Object.entries(tabs)){
    await page.goto(origin+"/workspace?"+new URLSearchParams({book,tab}));
    await page.getByRole("heading",{level:1,name:heading,exact:true}).waitFor();
    assert.equal(await page.getByLabel("Current book").inputValue(),book);
    if(tab==="add"&&role==="member"){
     const amount=page.locator('input[name="amountMinor"]').first();
     await amount.fill("123456.78");
     assert.equal(await amount.inputValue(),"1,23,456.78");
     await page.getByText("one lakh twenty-three thousand four hundred fifty-six point seven eight INR",{exact:true}).waitFor();
    }
    if(tab==="setup"){
     assert.equal(await page.getByRole("button",{name:"Save opening date"}).count(),Number(role==="admin"));
     assert.equal(await page.getByRole("button",{name:"Add goal"}).count(),Number(role!=="viewer"));
    }
    if(tab==="checks")assert.equal(await page.getByRole("button",{name:"Compare balances"}).count(),Number(role!=="viewer"));
    if(tab==="home")await page.getByRole("link",{name:"Excel workbook"}).waitFor();
    const alerts=await page.getByRole("alert").allTextContents();
    assert.deepEqual(alerts.filter(Boolean),[],role+" on "+tab);
   }
  }finally{await page.close();}
 }
}

export async function verifyCategoryNames({origin,book,A,B,C,ok,response}){
 const page=await A.context.newPage();
 const base="/api/v1/books/"+book;
 const url=origin+"/workspace?book="+book+"&tab=";
 try{
  await page.goto(url+"market&category=us");
  await page.getByRole("button",{name:"Edit category"}).click();
  await page.getByLabel("Category name").fill("US equities");
  await page.getByRole("button",{name:"Save name"}).click();
  await page.getByRole("heading",{name:"US equities",exact:true}).waitFor({timeout:5000});
  await page.getByRole("button",{name:"Add broker"}).click();
  await page.getByLabel("Broker name").fill("Example broker");
  assert.equal(await page.getByLabel("Statement currency").inputValue(),"USD");
  await page.getByRole("button",{name:"Save account"}).click();
  await page.getByRole("link",{name:/Example broker/}).waitFor({timeout:5000});
  await page.goto(url+"home");
  await page.getByRole("link",{name:/US equities/}).waitFor();
  const nav=page.getByRole("navigation",{name:"Workspace"});
  assert.equal(await nav.getByRole("button",{name:/^(Loans|IPOs)$/}).count(),0);
  assert.equal(await nav.getByRole("button").count(),10);
  for(const name of ["Loans","IPOs","Commodities"]){
   await page.getByRole("link",{name:new RegExp("^"+name)}).first().click();
   await page.getByRole("heading",{name,exact:true,level:1}).waitFor({timeout:5000});
   await page.getByRole("button",{name:"Edit category"}).waitFor();
   if(name==="Commodities")await page.getByRole("heading",{name:"Assets",exact:true}).waitFor();
   await page.goto(url+"home");
  }
  assert.equal((await ok(B.context,base+"/workspace")).categoryNames.us,"US equities");
  const personal=(await ok(A.context,"/api/v1/home")).books.find(b=>b.kind==="personal");
  assert.equal((await ok(A.context,"/api/v1/books/"+personal.id+"/workspace")).categoryNames.us,"US Stock Market");
  assert.equal((await response(C.context,base+"/category-name","POST",{category:"us",name:"Denied"})).status,404);
 }finally{await page.close();}
}

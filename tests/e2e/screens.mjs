import assert from "node:assert/strict";

export async function verifyBookScreens({origin,book,A,B,C}){
 const tabs={home:"Currency checks",partnerships:"Partnerships",add:"Add entry",loans:"Loans",me:"Me",holdings:"Holdings",deals:"Joint deals",timeline:"Timeline",approvals:"Approvals",checks:"Checks",setup:"Setup",notifications:"Notifications"};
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
     assert.equal(await page.getByRole("button",{name:"Add purpose"}).count(),Number(role!=="viewer"));
    }
    if(tab==="checks")assert.equal(await page.getByRole("button",{name:"Compare balances"}).count(),Number(role!=="viewer"));
    if(tab==="home")await page.getByRole("link",{name:"Excel workbook"}).waitFor();
    const alerts=await page.getByRole("alert").allTextContents();
    assert.deepEqual(alerts.filter(Boolean),[],role+" on "+tab);
   }
  }finally{await page.close();}
 }
}

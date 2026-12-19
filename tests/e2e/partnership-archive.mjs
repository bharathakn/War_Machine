import assert from "node:assert/strict";

export async function verifyArchive({A,B,C,origin,day,ok,response}){
 const name="Archive test";
 const {id}=await ok(A.context,"/api/v1/books","POST",{name,currency:"INR",timeZone:"Asia/Kolkata",startDate:day,bank:"Cash"});
 const path="/api/v1/books/"+id;
 const post=(suffix,body)=>ok(A.context,path+suffix,"POST",body);
 const invite=await post("/invitations",{kind:"member",email:"partner_b@example.test"});
 await ok(B.context,"/api/v1/invitations/accept","POST",{id:invite.id});
 const pending=await post("/invitations",{kind:"viewer",email:"outsider@example.test"});
 const ws=await ok(A.context,path+"/workspace");
 const draft=await post("/commands",{id:crypto.randomUUID(),type:"member.contribute",payload:{member:ws.book.member_id,bank:ws.sections[0].id,amountMinor:"123400",occurredOn:day}});
 await post("/commands/"+draft.id+"/confirm",{previewHash:draft.preview_hash});
 const home=p=>ok(p.context,"/api/v1/home");
 const personal=(await home(A)).books.find(b=>b.kind==="personal");
 assert.equal((await response(A.context,"/api/v1/books/"+personal.id+"/archive","POST",{name:personal.name})).status,403);
 assert.equal((await response(B.context,path+"/archive","POST",{name})).status,403);
 assert.equal((await response(A.context,path+"/archive","POST",{name:"Incorrect"})).status,422);
 const page=A.page;
 await page.goto(origin+"/workspace?book="+id);
 const button=label=>page.getByRole("button",{name:label,exact:true});
 await button("Delete partnership").click();
 await button("Cancel").click();
 assert((await home(A)).books.some(b=>b.id===id));
 await button("Delete partnership").click();
 await page.getByRole("dialog").getByLabel("Type "+name+" to confirm").fill(name);
 await button("Confirm deletion").click();
 await page.getByText(/Deleted partnerships \(/).click({timeout:7000});
 for(const p of [A,B]){
  const h=await home(p);
  assert(!h.summary.cards.some(c=>c.id===id));
  assert(h.archived.some(c=>c.id===id));
 }
 assert(!(await home(C)).invites.some(i=>i.id===pending.id));
 assert.equal((await response(B.context,path+"/sections","POST",{name:"Test",type:"bank"})).status,404);
 assert.equal((await response(B.context,path+"/restore","POST",{name})).status,403);
 await button("Restore partnership").click();
 await button(name).waitFor({timeout:7000});
 assert.equal((await home(B)).summary.cards.find(c=>c.id===id).total_value,"123400");
 assert.equal((await ok(A.context,path+"/timeline")).length,1);
}

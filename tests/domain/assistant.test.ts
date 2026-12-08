import {test} from "node:test";
import assert from "node:assert/strict";
import {maskText,extractDraft,directIntent} from "../../src/domain/assistant/parser.ts";
const names=[{id:"bank1",name:"Reserve bank",type:"bank"},{id:"cash",name:"Cash",type:"bank"},{id:"anne",name:"Anne",type:"member"}];
test("200 synthetic English drafts retain explicit amounts and accounts",()=>{
 for(let i=1;i<=200;i++){
  const message="Move ₹"+i+".05 from Reserve bank to Cash today";
  const intent=directIntent(message);assert.equal(intent,"money.transfer");
  assert.deepEqual(extractDraft(message,intent!,names,2,"2026-12-09"),{amountMinor:String(i*100+5),occurredOn:"2026-12-09",bank:"bank1",otherBank:"cash"});
 }
});
test("mask names and identifiers, and leave ambiguous amounts as questions",()=>{
 assert.equal(maskText("Anne ann@example.org 9876543210",names).includes("Anne"),false);
 assert.deepEqual(extractDraft("Move ₹200 or ₹100","money.transfer",names,2,"2026-12-09"),{});
});

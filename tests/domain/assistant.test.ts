import {test} from "node:test";
import assert from "node:assert/strict";
import {maskText,extractDraft,directIntent} from "../../src/domain/assistant/parser.ts";
const names=[{id:"bank1",name:"Reserve bank",type:"bank"},{id:"cash",name:"Cash",type:"bank"},{id:"anne",name:"Anne",type:"member"}];
test("200 synthetic English drafts retain explicit amounts and accounts",()=>{
 const cases=[
  {words:"Move",middle:"from Reserve bank to Cash",intent:"money.transfer",field:"amountMinor"},
  {words:"Transfer",middle:"from Reserve bank to Cash",intent:"money.transfer",field:"amountMinor"},
  {words:"Anne contributed",middle:"in Cash",intent:"member.contribute",field:"amountMinor"},
  {words:"Spent",middle:"from Cash",intent:"money.charge",field:"amountMinor"},
  {words:"Lent",middle:"from Reserve bank",intent:"loan.give",field:"amountMinor"},
  {words:"Received interest",middle:"in Cash",intent:"loan.record_payment",field:"interestMinor"},
  {words:"Valued at",middle:"",intent:"asset.update_value",field:"valueMinor"},
  {words:"Dividend",middle:"in Cash",intent:"money.income",field:"amountMinor"}
 ];
 let count=0;
 for(const c of cases)for(const symbol of ["₹","INR ","Rs. ","inr ","rs "])for(const [amt,expected] of [["50","5000"],["12.05","1205"],["1,200","120000"],["1.5 lakh","15000000"],["2k","200000"]]){
  const when=count%2?"today":"yesterday",message=c.words+" "+symbol+amt+" "+c.middle+" "+when;
  assert.equal(directIntent(message),c.intent);
  const result=extractDraft(message,c.intent,names,2,"2026-12-09");
  assert.equal(result[c.field],expected);assert.equal(result.occurredOn,when==="today"?"2026-12-09":"2026-12-08");
  if(c.intent==="money.transfer"){assert.equal(result.bank,"bank1");assert.equal(result.otherBank,"cash");}
  count++;
 }
 assert.equal(count,200);
});
test("mask names and identifiers, and leave ambiguous amounts as questions",()=>{
 assert.equal(maskText("Anne ann@example.org 9876543210",names).includes("Anne"),false);
 assert.deepEqual(extractDraft("Move ₹200 or ₹100","money.transfer",names,2,"2026-12-09"),{});
});

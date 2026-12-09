import {test} from "node:test";
import assert from "node:assert/strict";
import {toMinor,displayMoney} from "../../src/domain/money/format.ts";
import {derive} from "../../src/domain/commands/recipes.ts";
import {parsePayload} from "../../src/domain/commands/parse.ts";
test("opening capital already includes reinvested old profit",()=>{
 const result=derive("setup.opening_capital",{member:"A",amountMinor:"6400000"},"opening");
 assert.equal(result.approval,"opening_contributions");
 assert.deepEqual(result.lines.map(l=>[l.account,l.amount_minor]),[["opening_difference","6400000"],["capital_contribution","-6400000"]]);
});
test("currency parsing keeps exact paise and rejects malformed entries",()=>{
 assert.equal(toMinor("1,67,100.50"),"16710050");assert.throws(()=>toMinor("100.009"));assert.throws(()=>toMinor("1,23"));
 assert.equal(displayMoney("16710050"),"₹1,67,100.50");
 assert.equal(toMinor("500",0),"500");
});
test("principal received is separate from income",()=>{
 const result=derive("loan.record_payment",{principalMinor:"900000",interestMinor:"18000",loan:"D",bank:"bank"},"repay",900000n);
 assert.equal(result.lines.find(l=>l.account==="interest_income")?.amount_minor,"-18000");
 assert.equal(result.lines.reduce((n,l)=>n+BigInt(l.amount_minor),0n),0n);
});
test("commands reject fields and dates outside their contract",()=>{
 assert.throws(()=>parsePayload("money.transfer",{occurredOn:"2026-02-31",amountMinor:"100",effects:[]}));
});

test("loan and IPO inputs preserve share precision and require explicit financial fields",()=>{
 assert.equal(parsePayload("deal.sale",{occurredOn:"2026-12-09",round:crypto.randomUUID(),application:crypto.randomUUID(),side:crypto.randomUUID(),shares:"12.005",amountMinor:"5500"}).shares,"12.005");
 assert.throws(()=>parsePayload("deal.sale",{occurredOn:"2026-12-09",round:crypto.randomUUID(),application:crypto.randomUUID(),side:crypto.randomUUID(),shares:"0",amountMinor:"5500"}));
});

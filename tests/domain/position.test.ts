import {test} from "node:test";
import assert from "node:assert/strict";
import {calculatePosition,financialStart,positionSchema,type Row} from "../../src/domain/money/position.ts";
import {derive} from "../../src/domain/commands/recipes.ts";

const id=crypto.randomUUID();
const c={today:"2026-12-24",currency:"INR",decimals:2,currencies:[{code:"INR",decimals:2},{code:"USD",decimals:2}],members:[{id,name:"A"}]};
const capital:Row={kind:"capital",name:"A",member:id,amount:"1,00,000",retained:"2500.05",withdrawn:"2500"};
const bank:Row={kind:"bank",name:"Cash",amount:"100000.05"};
const result=(...rows:Row[])=>calculatePosition(positionSchema.parse({date:c.today,rows}),c);
test("financial year starts on 1 April, regardless of browser time zone",()=>{
 assert.equal(financialStart("2026-03-31"),"2025-04-01");
 assert.equal(financialStart("2026-04-01"),"2026-04-01");
});
test("unexplained rupees remain visible, with signs and no artificial profit",()=>{
 assert.equal(result(capital,bank).difference,"0");
 assert.equal(result(capital,{...bank,amount:"97999.66"}).difference,"-200039");
 assert.equal(result(capital,{...bank,amount:"102000.05"}).difference,"200000");
 assert.equal(result({...capital,retained:"-2500"},bank).capital,"9500000");
});
test("valuation at handover rather than old purchase cost controls net value",()=>{
 const investment:Row={kind:"us",amount:"1000",rate:"90",name:"Foreign broker",currency:"USD",cost:"78000"};
 const loan:Row={kind:"loan",member:id,amount:"15000.05",original:"2024-02-01",due:"2027-03-10",name:"Borrower"};
 const debt:Row={kind:"debt",amount:"5000",name:"Lender"};
 const r=result(capital,investment,loan,debt);
 assert.deepEqual(r.errors,[]);
 assert.equal(r.assets,"10500005");
 assert.equal(r.net,r.capital);
 assert.equal(r.amounts[1].native,"100000");
 assert(result(capital,{...investment,rate:"0"}).errors.length);
 assert(result(capital,{...loan,original:"2027-01-01"}).errors.length);
});
test("a complete snapshot needs one row per member and precise amounts",()=>{
 for(const rows of [[bank],[capital,capital,bank],[capital,{...bank,amount:"-1"}],[capital,{...bank,amount:"1.234"}],[{...capital,member:crypto.randomUUID()},bank]]){
  assert(result(...rows).errors.length);
 }
});
test("borrowing and repayments keep principal out of profit",()=>{
 const p={bank:"cash",debt:"lender",amountMinor:"10000",interestMinor:"200"};
 assert.deepEqual(derive("debt.draw",p,id).lines.map(l=>l.amount_minor),["10000","-10000"]);
 assert.deepEqual(derive("debt.repay",p,id).lines.map(l=>l.amount_minor),["-10200","10000","200"]);
 for(const proceedsMinor of ["0","5000","10000","11000"]){
  const {lines}=derive("ipo.collect",{...p,ipoCarry:"issue",proceedsMinor},id);
  assert.equal(lines.reduce((n,l)=>n+BigInt(l.amount_minor),0n),0n);
 }
});

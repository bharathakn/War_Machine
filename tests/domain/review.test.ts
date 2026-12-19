import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {balanceEffect,bankChanges,netResult} from "../../src/domain/money/review.ts";

test("Every ledger account has a readable review label",()=>{
 const schema=readFileSync(new URL("../../db/migrations/02_foundation.sql",import.meta.url),"utf8");
 const seed=schema.split("insert into app.account_codes values")[1].split(";")[0];
 const codes=[...seed.matchAll(/\('([a-z_]+)'/g)].map(m=>m[1]);
 assert.equal(codes.length,26);
 for(const code of codes){
  const {label}=balanceEffect(code,"100");
  assert.notEqual(label,"Balance change",code);
  assert(!label.includes("_"),code);
 }
});

test("Reviews use the direction of income, expenses and balances",()=>{
 for(const code of ["deal_profit","interest_income","other_income","investment_gain","capital_contribution","capital_allocation","member_payable","funder_payable"]){
  assert.equal(balanceEffect(code,"-95000").value,95000n,code);
  assert.equal(balanceEffect(code,"95000").value,-95000n,code+" reversal");
 }
 for(const code of ["spending","loan_writeoff","capital_withdrawal","capital_payout"])
  assert.equal(balanceEffect(code,"500").value,-500n,code);
 assert.equal(balanceEffect("loan_receivable","-1000").value,-1000n);
 assert.equal(balanceEffect("cash","1500").value,1500n);
 assert.equal(balanceEffect("deal_settlement","95000","deal_settle").value,-95000n);
 assert.equal(balanceEffect("deal_settlement","-95000","deal_settle").value,95000n);
});

test("Profit is split exactly and moving money between purposes is not a new bank receipt",()=>{
 const changes=bankChanges([
  {account:"cash",section_id:"SBI",amount_minor:"-190000"},
  {account:"cash",section_id:"SBI",amount_minor:"95000"},
  {account:"cash",section_id:"SBI",amount_minor:"95000"},
  {account:"deal_profit",amount_minor:"-95000"},
  {account:"cash",section_id:"Other",amount_minor:"123"}
 ]);
 assert.equal(changes.get("SBI"),0n);
 assert.equal(changes.get("Other"),123n);
 assert.equal(netResult([{share:"95000"},{share:"95000"}]),190000n);
 assert.equal(netResult([{share:"-1001"},{share:"-1000"}]),-2001n);
});

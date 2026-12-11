import assert from "node:assert/strict";
import test from "node:test";
import {hostObligations,revisedOutcome} from "../../src/domain/money/deal-revision.ts";

const sides=[
  {id:"host",name:"Host",ppm:500000,collected:"80000",share:"40000",remaining:"-40000"},
  {id:"partner",name:"Partner",ppm:500000,collected:"0",share:"40000",remaining:"40000"},
];
test("a sale correction retains the exact amount actually paid",()=>{
  for(const [payment,expected] of [[0n,35000n],[20000n,15000n],[40000n,-5000n]]){
    const previous=sides.map((s,i)=>({...s,remaining:String(BigInt(s.remaining)+(i?-payment:payment))}));
    const result=revisedOutcome(previous,"host",-10000n);
    assert.equal(result[1].share,"35000");
    assert.equal(result[1].remaining,String(expected));
    assert.equal(result[0].remaining,String(-expected));
  }
});
test("a corrected loss uses frozen ratios and rounds exactly",()=>{
  const result=revisedOutcome(sides,"host",-80001n);
  assert.deepEqual(result.map(s=>s.share),["-1","0"]);
  assert.equal(result.reduce((n,s)=>n+BigInt(s.balance),0n),0n);
});
test("only amounts the host must still pay are reserved in a multi-side round",()=>{
  assert.deepEqual(hostObligations(["a","b","c","d"],[-15n,-5n,12n,8n],"b"),[0n,0n,0n,5n]);
});

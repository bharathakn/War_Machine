import assert from "node:assert/strict";
import test from "node:test";
import {convertNative,convertedFields,fxSlots} from "../../src/domain/money/fx.ts";

test("manual quotes convert at each currency's precision and round once",()=>{
 const convert=(nativeMinor:string,rate:string,from=2,to=2)=>convertNative({nativeMinor,rate},from,to);
 assert.equal(convert("1","0.555",0),"56");
 assert.equal(convert("1","0.5549999999",0),"55");
 assert.equal(convert("105","10",2,0),"11");
 assert.equal(convert("999999999999999","1.0000000000"),"999999999999999");
 for(const rate of ["0","-2","1e2","1.00000000001","0.0000000001"])assert.throws(()=>convert("1",rate));
 assert.throws(()=>convert("1000000000000000","1.0000000001"));
});

test("both foreign legs must convert to the same booked transfer",()=>{
 const slots=fxSlots("money.transfer",{bank:"a",otherBank:"b"},[{id:"a",currency:"JPY",decimals:0},{id:"b",currency:"USD",decimals:2}],"INR");
 const quotes={bank:{nativeMinor:"100",rate:"0.75"},otherBank:{nativeMinor:"100",rate:"75"}};
 assert.deepEqual(convertedFields(slots,quotes,2),{amountMinor:"7500"});
 assert.throws(()=>convertedFields(slots,{bank:quotes.bank},2));
 assert.throws(()=>convertedFields(slots,{...quotes,otherBank:{nativeMinor:"105",rate:"75"}},2));
 assert.throws(()=>convertedFields([],{bank:quotes.bank},2));
});

test("a foreign bank debit includes the broker fee exactly once",()=>{
 const slots=fxSlots("asset.deposit",{bank:"a",asset:"b"},[{id:"a",currency:"USD",decimals:2},{id:"b",currency:"EUR",decimals:2}],"INR");
 const quotes={bank:{nativeMinor:"5100",rate:"90"},asset:{nativeMinor:"4500",rate:"100"}};
 assert.deepEqual(convertedFields(slots,quotes,2,9000n),{amountMinor:"450000"});
 assert.throws(()=>convertedFields(slots,quotes,2,8999n));
 assert.throws(()=>convertedFields(slots,quotes,2,459000n));
});

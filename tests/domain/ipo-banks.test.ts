import {test} from "node:test";
import assert from "node:assert/strict";
import {sameHolder,availableFor,canFund} from "../../src/domain/money/ipo-banks.ts";

test("IPO matching uses the full holder name and ignores case and spacing",()=>{
 assert(sameHolder(" Nirmal   Kumar ","nirmal kumar"));
 assert(!sameHolder("Nirmal Kumar","Nirmal"));
 assert(!sameHolder("Nirmal Kumar","SBI Nirmal Kumar"));
 assert(!sameHolder(" "," "));
});

test("An application can use only the funds available to the selected sides",()=>{
 const bank={id:"1",name:"Bank",holder:"Applicant",total:"2000000",funds:{free:"1500000",partner:"500000"}};
 assert.equal(availableFor(bank,"us","us"),1500000n);
 assert(canFund(bank,"us",1500000n,{us:"1500000"}));
 assert(!canFund(bank,"us",1500001n,{us:"1500001"}));
 assert(canFund(bank,"us",2000000n,{us:"1500000",partner:"500000"}));
 assert(!canFund(bank,"us",1500000n,{us:"900000",partner:"600000"}));
 assert(!canFund(bank,"us",1500000n,{us:"1000000"}));
 assert(!canFund({...bank,total:"1400000"},"us",1500000n,{us:"1000000",partner:"500000"}));
 assert.equal(availableFor({...bank,total:"-1"},"us","us"),0n);
 assert.equal(availableFor(bank,"us","another"),0n);
});

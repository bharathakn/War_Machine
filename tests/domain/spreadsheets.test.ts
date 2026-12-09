import assert from "node:assert/strict";
import {test} from "node:test";
import writeXlsx from "write-excel-file/node";
import {classify,sheets} from "../../src/domain/imports/sheet.ts";
test("Excel and CSV keep decimal amounts, explicit date order, references and unverified history",async()=>{
 const data=[["Date","Description","Money","Ref"],["03/11/2025","Earlier","15.50","0012"],["2026-01-01","Later","-1.05","0013"],["bad","Missing","0","0014"]];
 const buffer=await writeXlsx([{sheet:"Ledger",data:data.map(r=>r.map(value=>({type:String,value})))}]).toBuffer();
 for(const file of [new File([new Uint8Array(buffer)],"ledger.xlsx"),new File([data.map(r=>r.join(",")).join("\n")],"ledger.csv")]){
  const [sheet]=await sheets(file);
  assert.deepEqual(sheet.data,data);
  const rows=classify(sheet.data,{sheet:0,header:1,date:0,description:1,amount:2,reference:3,dates:"DMY"},2,"2026-01-01");
  assert.equal(rows[0].occurred_on,"2025-11-03");assert.equal(rows[0].amount_minor,"1550");assert.equal(rows[0].parsed.kind,"history");assert.equal(rows[0].parsed.reference,"0012");
  assert.equal(rows[1].parsed.kind,"review");assert.equal(rows[1].amount_minor,"-105");
  assert.equal(rows[2].parsed.kind,"error");
 }
});

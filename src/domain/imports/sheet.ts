import Papa from "papaparse";
import readXlsx from "read-excel-file/node";
import {Unzip,UnzipInflate,strFromU8} from "fflate";
import {createHash} from "node:crypto";
import {z} from "zod";
import {toMinor} from "../money/format.ts";

export const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const index=z.number().int().min(0).max(63);
export const mapping=z.strictObject({
 sheet:z.number().int().min(0).max(31),header:z.number().int().min(1).max(100),
 date:index,description:index,amount:index.optional(),incoming:index.optional(),outgoing:index.optional(),reference:index.optional(),
 dates:z.enum(["ISO","DMY","MDY"])
}).refine(m=>m.amount===undefined?(m.incoming!==undefined||m.outgoing!==undefined):m.incoming===undefined&&m.outgoing===undefined);
export type Mapping=z.infer<typeof mapping>;

function checkWorkbook(bytes:Buffer){
 let count=0,size=0;
 const max=12*1024*1024;
 const archive=new Unzip(entry=>{
  if(++count>256)throw new Error("WORKBOOK_TOO_LARGE");
  const xml=/^xl\/worksheets\/[^/]+\.xml$/i.test(entry.name);
  const chunks:Uint8Array[]=[];
  entry.ondata=(err,chunk,final)=>{
   if(err)throw err;
   if((size+=chunk.length)>max)throw new Error("WORKBOOK_TOO_LARGE");
   if(xml)chunks.push(chunk);
   if(final&&xml){
    const text=strFromU8(Buffer.concat(chunks));
    if(/<(?:\w+:)?f(?:\s|\/?>)/.test(text))throw new Error("SAVE_FORMULAS_AS_VALUES");
    for(const cell of text.matchAll(/\br="([A-Z]+)(\d+)"/g)){
     if(Number(cell[2])>5100||cell[1].length>2||(cell[1].length===2&&cell[1]>"BL"))throw new Error("SHEET_TOO_LARGE");
    }
   }
  };
  entry.start();
 });
 archive.register(UnzipInflate);
 for(let i=0;i<bytes.length;i+=1024)archive.push(bytes.subarray(i,i+1024),i+1024>=bytes.length);
}
export async function sheets(file:File){
 if(!file.size||file.size>2*1024*1024)throw new Error("FILE_SIZE");
 const bytes=Buffer.from(await file.arrayBuffer());let result:{sheet:string,data:string[][]}[];
 if(/\.csv$/i.test(file.name)){
  const parsed=Papa.parse<string[]>(new TextDecoder("utf-8",{fatal:true}).decode(bytes),{skipEmptyLines:"greedy"});
  if(parsed.errors.some(e=>e.code!=="UndetectableDelimiter"))throw new Error("INVALID_CSV");
  result=[{sheet:"CSV",data:parsed.data}];
 }else if(/\.xlsx$/i.test(file.name)){
  checkWorkbook(bytes);
  result=(await readXlsx(bytes,{parseNumber:s=>s})).map(s=>({sheet:s.sheet,data:s.data.map(r=>r.map(v=>v instanceof Date?v.toISOString().slice(0,10):String(v??"")))}));
 }else throw new Error("CSV_OR_XLSX_REQUIRED");
 if(!result.length||result.length>32||result.some(s=>s.data.length>5100||s.data.some(r=>r.length>64||r.some(v=>v.length>4000))))throw new Error("SHEET_TOO_LARGE");
 return result;
}
function parseDate(text:string,format:Mapping["dates"]){
 if(z.iso.date().safeParse(text).success)return text;
 const parts=/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/.exec(text);
 if(!parts||format==="ISO")return null;
 const [d,m]=format==="DMY"?[parts[1],parts[2]]:[parts[2],parts[1]];
 const result=parts[3]+"-"+m.padStart(2,"0")+"-"+d.padStart(2,"0");
 return z.iso.date().safeParse(result).success?result:null;
}
export function classify(data:string[][],m:Mapping,decimals:number,start:string){
 if(data.length-m.header>5000||!data[m.header-1])throw new Error("INVALID_HEADER_OR_ROW_COUNT");
 return data.slice(m.header).map((raw,i)=>{
  const get=(k:number|undefined)=>k===undefined?"":(raw[k]??"").trim();
  const date=parseDate(get(m.date),m.dates),description=get(m.description),reference=get(m.reference);
  let amount:string|null=null,error:string|null=null;
  try{
   if(m.amount!==undefined)amount=toMinor(get(m.amount),decimals);
   else{
    const incoming=BigInt(toMinor(get(m.incoming)||"0",decimals)),outgoing=BigInt(toMinor(get(m.outgoing)||"0",decimals));
    if(incoming<0n||outgoing<0n||(incoming>0n&&outgoing>0n))throw new Error();
    amount=String(incoming-outgoing);
   }
   if(BigInt(amount)>1000000000000000n||BigInt(amount)<-1000000000000000n)throw new Error();
  }catch{amount=null;error="Invalid amount";}
  if(!date)error="Unrecognised date";
  const key=hash([date,amount,description.normalize("NFKC").toLowerCase().replace(/\s+/g," "),reference]);
  return {row_no:m.header+i+1,raw,occurred_on:date,amount_minor:amount,error,parsed:{key,description,reference,kind:error?"error":date!<start?"history":"review"}};
 });
}

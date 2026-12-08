import pg from "pg";
import {readFile,writeFile} from "node:fs/promises";
export async function fingerprints(client){
 return (await client.query("select id,ledger_seq as watermark, app.ledger_fingerprint(id,ledger_seq) as fingerprint from app.books order by id")).rows;
}
export async function verify(client, expected,{exact=false,masked=false}={}){
 for(const book of expected){
  const {rows:[row]}=await client.query("select ledger_seq, app.ledger_fingerprint(id,$2) as fingerprint from app.books where id=$1",[book.id,book.watermark]);
  if(!row||(exact?BigInt(row.ledger_seq)!==BigInt(book.watermark):BigInt(row.ledger_seq)<BigInt(book.watermark))||row.fingerprint!==book.fingerprint)throw new Error("Ledger fingerprint changed.");
 }
 if(exact&&Number((await client.query("select count(*) n from app.books")).rows[0].n)!==expected.length)throw new Error("Restored book count differs.");
 const result=await client.query("select count(*) n from app.integrity_problems() where not ($1::boolean and problem='audit_chain_broken')",[masked]);
 if(Number(result.rows[0].n)!==0)throw new Error("Ledger integrity check failed.");
}
if(import.meta.main){
 const [command,file]=process.argv.slice(2);
 if(!["capture","verify","verify-masked"].includes(command)||!file||!process.env.OWNER_DATABASE_URL)throw new Error("Supply capture|verify|verify-masked, a watermark file and OWNER_DATABASE_URL.");
 const c=new pg.Client({connectionString:process.env.OWNER_DATABASE_URL});await c.connect();
 try{
  if(command==="capture")await writeFile(file,JSON.stringify(await fingerprints(c)),{mode:0o600});
  else await verify(c,JSON.parse(await readFile(file,"utf8")),{masked:command==="verify-masked"});
 }finally{await c.end();}
}

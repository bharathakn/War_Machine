import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {mkdtemp,readFile,readdir,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import pg from "pg";
import {fresh,url,PW} from "./migrate.mjs";
import {connect} from "./driver.mjs";
import {verify} from "../../scripts/backup/ledger.mjs";

const run=promisify(execFile);
const db=await fresh(), driver=connect();
const tmp=await mkdtemp(join(tmpdir(),"wm-backup-test-"));
const name="wm_restore_"+crypto.randomUUID().replaceAll("-","");
const admin=new pg.Client({connectionString:process.env.WM_TEST_ADMIN_URL});
try {
 const account=await driver.person("recovery_user","Recovery Example");
 const book=account.personal??(await db.query("select id from app.books where owner_user_id=$1",[account.id])).rows[0].id;
 await driver.as(account.id,async c=>{await c.query("update app.books set start_date='2025-01-01' where id=$1",[book]);});
 const bank=await driver.one(account.id,"insert into app.sections(book_id,name,type,currency) values($1,'Synthetic bank','bank','INR') returning id",[book]);
 await driver.post(account.id,{book,kind:"opening_balance",on:"2025-01-01",lines:[{account:"cash",section:bank.id,amount:6400000n},{account:"opening_difference",amount:-6400000n}]});
 await admin.connect();await admin.query("create database "+name+" owner wm_owner");
 const key=join(tmp,"identity");await run("age-keygen",["-o",key]);
 const {stdout:recipient}=await run("age-keygen",["-y",key]);
 await run(process.execPath,["scripts/backup/nightly.mjs"],{env:{...process.env,OWNER_DATABASE_URL:url("wm_owner",PW.owner,"wmtest"),WM_RESTORE_DATABASE_URL:url("wm_owner",PW.owner,name),BACKUP_AGE_RECIPIENT:recipient.trim(),WM_BACKUP_OUTPUT:tmp}});
 const [file]=(await readdir(tmp)).filter(f=>f.endsWith(".age"));
 assert(file);await run("sha256sum",["-c",file+".sha256"],{cwd:tmp});
 await run("age",["-d","-i",key,"-o",join(tmp,"restored.tar"),join(tmp,file)]);
 const {stdout}=await run("tar",["-xf",join(tmp,"restored.tar"),"-O","./manifest.json"]);
 const manifest=JSON.parse(stdout);assert.equal(manifest.watermark.length,1);
 await verify(db,manifest.watermark,{exact:true});
 const restored=new pg.Client({connectionString:url("wm_owner",PW.owner,name)});
 await restored.connect();
 try{
  assert.equal((await restored.query("select bank from app.book_totals($1)",[book])).rows[0].bank,"6400000");
  const masked=await readFile(new URL("../../db/scripts/mask.sql",import.meta.url),"utf8");
  await restored.query(masked);await verify(restored,manifest.watermark,{exact:true,masked:true});
 }finally{await restored.end();}
 console.log("Encrypted PostgreSQL backup, checksum, decryption, restore, ₹64,000 opening balance and masked rehearsal verified.");
}finally{await driver.close();await db.end();await admin.end();await rm(tmp,{recursive:true,force:true});}

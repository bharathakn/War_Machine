import {readFile} from "node:fs/promises";
import pg from "pg";
import {migrate} from "./migrate.mjs";
import {verify} from "./backup/ledger.mjs";

export async function rehearse(db,watermarks){
 await verify(db,watermarks,{exact:true});
 await db.query("begin");
 try{
  await db.query("set local app.this_is_a_test_copy='yes'");
  await db.query(await readFile(new URL("../db/scripts/mask.sql",import.meta.url),"utf8"));
  await verify(db,watermarks,{exact:true,masked:true});
  await db.query("commit");
 }catch(e){await db.query("rollback");throw e;}
 await migrate(db);
 await verify(db,watermarks,{exact:true,masked:true});
}
if(import.meta.main){
 const conn=new URL(process.env.WM_RESTORE_DATABASE_URL??"");
 if(!["localhost","127.0.0.1"].includes(conn.hostname)||!/^\/(?:wm_restore_[a-f0-9]{32}|rehearsal)$/.test(conn.pathname))throw new Error("Use a separate local restore database named rehearsal or wm_restore_<32 hex>.");
 const manifest=JSON.parse(await readFile(process.argv[2],"utf8"));
 const db=new pg.Client({connectionString:conn.href});await db.connect();
 try{await rehearse(db,manifest.watermark);console.log("Masked release rehearsal passed at every original ledger watermark.");}finally{await db.end();}
}

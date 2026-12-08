// A temporary local database with the three restricted roles is required for restore verification.
import pg from "pg";
import {AwsClient} from "aws4fetch";
import {createHash} from "node:crypto";
import {spawn} from "node:child_process";
import {createReadStream,createWriteStream} from "node:fs";
import {mkdtemp,mkdir,writeFile,readFile,rm,stat} from "node:fs/promises";
import {pipeline} from "node:stream/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fingerprints,verify} from "./ledger.mjs";
const required=k=>{if(!process.env[k])throw new Error("Missing "+k);return process.env[k];};
const sourceUrl=required("OWNER_DATABASE_URL"),restoreUrl=required("WM_RESTORE_DATABASE_URL"),recipient=required("BACKUP_AGE_RECIPIENT"),out=required("WM_BACKUP_OUTPUT");
if(!["localhost","127.0.0.1"].includes(new URL(restoreUrl).hostname)||sourceUrl===restoreUrl)throw new Error("The verification database must be a distinct, empty localhost database.");
process.umask(0o077);
const tmp=await mkdtemp(join(tmpdir(),"wm-restore-"));
async function run(command,args,{source,target,env=process.env}={}){
 const proc=spawn(command,args,{env,stdio:["pipe","pipe","pipe"]});
 const status=new Promise((resolve,reject)=>{proc.on("error",reject);proc.on("close",c=>c===0?resolve():reject(new Error(command+" failed ("+c+").")));});
 proc.stderr.resume();
 const copy=[];if(source)copy.push(pipeline(createReadStream(source),proc.stdin));else proc.stdin.end();
 if(target)copy.push(pipeline(proc.stdout,createWriteStream(target,{flags:"wx",mode:0o600})));else proc.stdout.resume();
 await Promise.all([status,...copy]);
}
async function postgres(bin,args,url,streams){
 const parsed=new URL(url);
 const settings={PGDATABASE:decodeURIComponent(parsed.pathname.slice(1)),PGHOST:parsed.hostname,PGPORT:parsed.port||"5432",PGUSER:decodeURIComponent(parsed.username),PGPASSWORD:decodeURIComponent(parsed.password),PGSSLMODE:parsed.searchParams.get("sslmode")||"prefer"};
 const env={...process.env,...settings};
 if(process.env.WM_PG_CLIENT_IMAGE)return run("docker",["run","--rm","-i","--network","host",...Object.keys(settings).flatMap(k=>["-e",k]),process.env.WM_PG_CLIENT_IMAGE,bin,...args],{env,...streams});
 return run(bin,args,{env,...streams});
}
const source=new pg.Client({connectionString:sourceUrl}),restore=new pg.Client({connectionString:restoreUrl});
try{
 await source.connect();await restore.connect();
 if((await restore.query("select count(*) n from pg_namespace where nspname in ('app','auth','migrations')")).rows[0].n!=="0")throw new Error("Restore target is in use.");
 await source.query("begin isolation level repeatable read read only");
 const watermark=await fingerprints(source);
 const files=(await source.query("select object_key,encode(sha256,'hex') sha256,bytes from app.files where true order by object_key")).rows;
 const snap=(await source.query("select pg_export_snapshot() id")).rows[0].id,dbfile=join(tmp,"db.dump");
 const exclude=["auth.sessions","auth.verifications","auth.rate_limits","app.agreement_codes"];
 await postgres("pg_dump",["-Fc","--snapshot",snap,...exclude.map(t=>"--exclude-table-data="+t)],sourceUrl,{target:dbfile});
 await source.query("commit");
 await postgres("pg_restore",["--single-transaction","--exit-on-error","--no-owner","--dbname",new URL(restoreUrl).pathname.slice(1)],restoreUrl,{source:dbfile});
 await verify(restore,watermark,{exact:true});

 await mkdir(out,{recursive:true});const bundle=join(tmp,"bundle");await mkdir(bundle);
 await writeFile(join(bundle,"manifest.json"),JSON.stringify({version:1,createdAt:new Date().toISOString(),watermark,files}));
 await run("cp",[dbfile,join(bundle,"database.dump")]);
 if(files.length){
  const client=new AwsClient({accessKeyId:required("STORAGE_BACKUP_KEY_ID"),secretAccessKey:required("STORAGE_BACKUP_SECRET"),region:required("S3_REGION"),service:"s3"});
  for(const f of files){
   if(!/^[a-f0-9]{64}$/.test(f.sha256))throw new Error("Invalid file fingerprint.");
   const dest=join(bundle,f.sha256);if(await stat(dest).catch(()=>null))continue;
   const u=new URL(required("S3_ENDPOINT"));u.pathname=u.pathname.replace(/\/$/,"")+"/"+required("S3_BUCKET")+"/"+f.object_key;
   const res=await client.fetch(u);if(!res.ok)throw new Error("Cannot verify stored object.");
   const bytes=Buffer.from(await res.arrayBuffer());
   if(bytes.length!==Number(f.bytes)||createHash("sha256").update(bytes).digest("hex")!==f.sha256)throw new Error("File checksum differs.");
   await writeFile(dest,bytes);
  }
 }
 const tar=join(tmp,"backup.tar");await run("tar",["-C",bundle,"-cf",tar,"."]);
 const filename="war-machine-"+new Date().toISOString().replaceAll(":","-")+".tar.age", encrypted=join(out,filename);
 await run("age",["-r",recipient,"-o",encrypted,tar]);
 const sha=createHash("sha256");for await(const c of createReadStream(encrypted))sha.update(c);
 await writeFile(encrypted+".sha256",sha.digest("hex")+"  "+filename+"\n");
 console.log("Encrypted backup verified against an independent restore.");
}finally{await source.end().catch(()=>{});await restore.end().catch(()=>{});await rm(tmp,{recursive:true,force:true});}

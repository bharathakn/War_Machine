// This job receives only encrypted bundles and their public checksums.
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {readdir,readFile} from "node:fs/promises";
import {join} from "node:path";
const run=promisify(execFile);
const repo=process.env.BACKUP_REPOSITORY;
if(!repo||!/^[-\w.]+\/[-\w.]+$/.test(repo))throw new Error("Set the private backup repository.");
const gh=async(...args)=>(await run("gh",args,{maxBuffer:1<<20})).stdout;
if((await gh("api","repos/"+repo,"--jq",".visibility")).trim()!=="private")throw new Error("The backup destination must be private.");
const dir=process.env.WM_BACKUP_OUTPUT,files=await readdir(dir);
const bundles=files.filter(f=>/^war-machine-[\dT.Z-]+\.tar\.age$/.test(f));
if(bundles.length!==1)throw new Error("Expected one encrypted backup.");
const [file]=bundles,checksum=await readFile(join(dir,file+".sha256"),"utf8");
if(!/^[a-f0-9]{64}  /.test(checksum)||checksum.trim().split("  ")[1]!==file)throw new Error("Invalid checksum file.");
await run("sha256sum",["-c",file+".sha256"],{cwd:dir});
const date=new Date(),day=date.toISOString().slice(0,10),tag="wm-backup-"+day;
const tags=JSON.parse(await gh("release","list","--repo",repo,"--limit","180","--json","tagName")).map(t=>t.tagName);
if(tags.includes(tag))throw new Error("A backup release already exists for this date. Existing backups are preserved.");
await gh("release","create",tag,join(dir,file),join(dir,file+".sha256"),"--repo",repo,"--title","Verified ledger backup "+day,"--notes","Encrypted backup with a verified PostgreSQL restore.");
for(const old of tags){
 if(!/^wm-backup-\d{4}-\d{2}-\d{2}$/.test(old))continue;
 const stamp=new Date(old.slice(10)+"T00:00:00Z");
 const age=(Date.parse(day)-stamp.getTime())/86400000;
 if(age<14||age<84&&stamp.getUTCDay()===0)continue;
 if(age>=14)await gh("release","delete",old,"--repo",repo,"--yes","--cleanup-tag");
}
console.log("Verified encrypted backup stored in the private backup repository.");

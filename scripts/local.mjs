import {createHash,randomBytes} from "node:crypto";
import {homedir} from "node:os";
import {join,dirname} from "node:path";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {spawn} from "node:child_process";
import {parseEnv} from "node:util";
import pg from "pg";
import {migrate} from "./migrate.mjs";

const original=process.env.WM_LOCAL_CONFIG||join(homedir(),".config","war-machine","local.env");
const fresh=process.argv[2]==="fresh";
const workspace=fresh?(process.argv[3]||"trial"):"";
if(fresh&&!/^[a-z][a-z0-9_]{0,29}$/.test(workspace))throw new Error("Choose a short workspace name using lowercase letters, digits and underscores.");
const file=fresh?join(dirname(original),"workspaces",workspace,"local.env"):original;
const key=()=>randomBytes(32).toString("hex");
async function processRun(command,args,env){
 const proc=spawn(command,args,{env,stdio:"inherit"});
 const status=await new Promise((resolve,reject)=>{proc.on("error",reject);proc.on("close",resolve);});
 if(status!==0)throw new Error(command+" exited with "+status);
}
async function initialise(){
 await mkdir(dirname(file),{mode:0o700,recursive:true});
 if(fresh){
  // Only use the existing loopback Docker cluster. A named database, file store,
  // mailbox and session keys keep each trial independent of the original.
  const base=parseEnv(await readFile(original,"utf8"));
  if(base.APP_ENV!=="local"||!base.SIGNUP_EMAILS)throw new Error("Initialise the local workspace and set SIGNUP_EMAILS first.");
  const dbName="wm_local_"+workspace;
  const content={APP_URL:"http://127.0.0.1:3001",APP_ENV:"local",SIGNUPS_OPEN:"false",SIGNUP_EMAILS:base.SIGNUP_EMAILS,
   WM_LOCAL_FILES_DIR:join(dirname(file),"files"),CRON_SECRET:key(),HMAC_SECRET:key(),BETTER_AUTH_SECRET:key()};
  for(const variable of ["OWNER_DATABASE_URL","DATABASE_URL","AUTH_DATABASE_URL","JOBS_DATABASE_URL"]){
   const url=new URL(base[variable]);
   if(url.hostname!=="127.0.0.1"||url.port!=="54329"||url.pathname!=="/war_machine"||url.search)throw new Error("Only the standard local database is supported.");
   url.pathname="/"+dbName;
   content[variable]=url.href;
  }
  await processRun("docker",["compose","up","-d","--wait","database"],{...process.env,WM_LOCAL_POSTGRES_PASSWORD:base.WM_LOCAL_POSTGRES_PASSWORD});
  const admin=new pg.Client({connectionString:base.OWNER_DATABASE_URL});
  await admin.connect();
  try{
   const exists=(await admin.query("select 1 from pg_database where datname=$1",[dbName])).rowCount;
   if(!exists)await admin.query("create database "+pg.escapeIdentifier(dbName));
   console.log((exists?"Reopening":"Created")+" local workspace "+workspace+". Use another name for an empty ledger.");
  }finally{await admin.end();}
  try{await writeFile(file,Object.entries(content).map(([k,v])=>k+"="+v).join("\n")+"\n",{flag:"wx",mode:0o600});}catch(e){if(e.code!=="EEXIST")throw e;}
  const settings=parseEnv(await readFile(file,"utf8"));
  for(const variable of ["OWNER_DATABASE_URL","DATABASE_URL","AUTH_DATABASE_URL","JOBS_DATABASE_URL"])if(settings[variable]!==content[variable])throw new Error("The saved workspace connection changed.");
  const db=new pg.Client({connectionString:settings.OWNER_DATABASE_URL});
  await db.connect();
  try{await migrate(db);}finally{await db.end();}
  console.log("Local mail: WM_LOCAL_CONFIG="+JSON.stringify(file)+" npm run local:mail -- your-email");
  return;
 }
 const passwords={postgres:key(),wm_app:key(),wm_auth:key(),wm_jobs:key()};
 const url=role=>"postgres://"+role+":"+passwords[role]+"@127.0.0.1:54329/war_machine";
 const content={WM_LOCAL_POSTGRES_PASSWORD:passwords.postgres,OWNER_DATABASE_URL:url("postgres"),DATABASE_URL:url("wm_app"),AUTH_DATABASE_URL:url("wm_auth"),JOBS_DATABASE_URL:url("wm_jobs"),APP_URL:"http://localhost:3000",APP_ENV:"local",SIGNUPS_OPEN:"false",SIGNUP_EMAILS:process.argv.includes("--demo")?"partner.one@example.test,partner.two@example.test":"",WM_LOCAL_FILES_DIR:join(dirname(file),"files"),CRON_SECRET:key(),HMAC_SECRET:key(),BETTER_AUTH_SECRET:key()};
 try{await writeFile(file,Object.entries(content).map(([k,v])=>k+"="+v).join("\n")+"\n",{flag:"wx",mode:0o600});}catch(e){if(e.code!=="EEXIST")throw e;}
 const settings=parseEnv(await readFile(file,"utf8"));
 if(new URL(settings.OWNER_DATABASE_URL).hostname!=="127.0.0.1"||new URL(settings.OWNER_DATABASE_URL).pathname!=="/war_machine")throw new Error("Local bootstrap requires the local war_machine database.");
 await processRun("docker",["compose","up","-d","--wait","database"],{...process.env,WM_LOCAL_POSTGRES_PASSWORD:settings.WM_LOCAL_POSTGRES_PASSWORD});
 const c=new pg.Client({connectionString:settings.OWNER_DATABASE_URL});
 await c.connect();
 try{
  await c.query("begin");
  const roles=(await c.query("select rolname from pg_roles where rolname in ('wm_app','wm_auth','wm_jobs')")).rowCount;
  if(roles===0){
   let bootstrap=await readFile(new URL("../db/bootstrap/00_roles.sql",import.meta.url),"utf8");
   for(const [placeholder,variable] of [["app_password","DATABASE_URL"],["auth_password","AUTH_DATABASE_URL"],["jobs_password","JOBS_DATABASE_URL"]])bootstrap=bootstrap.replace(":'"+placeholder+"'",pg.escapeLiteral(decodeURIComponent(new URL(settings[variable]).password)));
   await c.query(bootstrap);
  }else if(roles!==3)throw new Error("The local cluster already contains an incomplete set of application roles.");
  await c.query("commit");await migrate(c);
 }catch(e){await c.query("rollback");throw e;}finally{await c.end();}
 console.log(settings.SIGNUP_EMAILS?"Local database ready with the saved access settings.":"Local database ready. Set your two SIGNUP_EMAILS addresses in "+file+".");
}
if(process.argv[2]==="init")await initialise();
else if(process.argv[2]==="mail"){
 const address=process.argv[3]?.trim().toLowerCase();if(!address)throw new Error("Supply the local sign-in email.");
 const key=createHash("sha256").update(address).digest("hex");
 console.log(await readFile(join(dirname(file),"mail",key),"utf8"));
}
else if(["start","preview","fresh"].includes(process.argv[2])){
 await initialise();
 const env=parseEnv(await readFile(file,"utf8"));delete env.OWNER_DATABASE_URL;delete env.WM_LOCAL_POSTGRES_PASSWORD;
 if(env.APP_ENV!=="local"||!["localhost","127.0.0.1"].includes(new URL(env.APP_URL).hostname))throw new Error("Use the loopback-only local settings.");
 const serverEnv={...process.env,...env,WM_LOCAL_MAIL_DIR:join(dirname(file),"mail"),NEXT_TELEMETRY_DISABLED:"1"};
 delete serverEnv.OWNER_DATABASE_URL;delete serverEnv.WM_LOCAL_POSTGRES_PASSWORD;
 const args=fresh||process.argv[2]==="preview"?["start"]:["dev","--webpack"];
 await processRun(process.execPath,["node_modules/next/dist/bin/next",...args,"--hostname","127.0.0.1","--port",new URL(env.APP_URL).port||"3000"],serverEnv);
}else throw new Error("Use init or start.");

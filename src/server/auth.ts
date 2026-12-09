import "server-only";
import {createHash,randomUUID} from "node:crypto";
import {mkdir,writeFile,rename} from "node:fs/promises";
import {join} from "node:path";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import nodemailer from "nodemailer";
import { authPool } from "./db";

export function appUrl() {
  if (!process.env.APP_URL) throw new Error("SERVICE_UNAVAILABLE");
  return new URL(process.env.APP_URL).origin;
}
export async function deliverEmail(to: string, subject: string, text: string, ceiling=450) {
  if (process.env.APP_ENV === "local" && ["localhost","127.0.0.1"].includes(new URL(appUrl()).hostname) && !process.env.GMAIL_USER) {
    const mailbox=process.env.WM_LOCAL_MAIL_DIR;
    if(mailbox){
      await mkdir(mailbox,{mode:0o700,recursive:true});
      const key=createHash("sha256").update(to.trim().toLowerCase()).digest("hex");
      const temp=join(mailbox,randomUUID());
      await writeFile(temp,subject+"\n"+text+"\n",{mode:0o600,flag:"wx"});
      await rename(temp,join(mailbox,key));
      console.info("[Local development email] Saved to the private local inbox.");
    }else console.info("[Local development email]",subject,text);
    return;
  }
  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) throw new Error("MAIL_UNAVAILABLE");
  const quota = await authPool().query("select app.use_quota('email','all',1,$1) ok",[ceiling]);
  if (!quota.rows[0].ok) throw new Error("MAIL_LIMIT");
  const smtp = nodemailer.createTransport({host:"smtp.gmail.com", port:465, secure:true,connectionTimeout:6000,greetingTimeout:6000,socketTimeout:8000, auth:{user:process.env.GMAIL_USER,pass:process.env.GMAIL_APP_PASSWORD}});
  await smtp.sendMail({from:{name:"War Machine",address:process.env.GMAIL_USER},to,subject,text});
}
function memberEmails(){return (process.env.SIGNUP_EMAILS??"").toLowerCase().split(",").map(s=>s.trim()).filter(Boolean);}
function canRegister(email:string){return process.env.SIGNUPS_OPEN==="true"||memberEmails().includes(email.trim().toLowerCase());}
function configure() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("SERVICE_UNAVAILABLE");
  return betterAuth({
    appName:"War Machine",baseURL:appUrl(),secret,database:authPool(),trustedOrigins:[appUrl()],
    emailAndPassword:{enabled:true,requireEmailVerification:true,minPasswordLength:10,maxPasswordLength:128,revokeSessionsOnPasswordReset:true,
      sendResetPassword:async ({user,url})=>deliverEmail(user.email,"Reset your War Machine password",url)},
    emailVerification:{sendOnSignUp:true,sendOnSignIn:true,autoSignInAfterVerification:true,
      sendVerificationEmail:async ({user,url})=>deliverEmail(user.email,"Verify your War Machine email",url)},
    socialProviders:process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET ? {google:{clientId:process.env.GOOGLE_CLIENT_ID,clientSecret:process.env.GOOGLE_CLIENT_SECRET}} : {},
    user:{modelName:"users"},
    session:{modelName:"sessions",expiresIn:2592000,updateAge:86400,freshAge:900,cookieCache:{enabled:false}},
    account:{modelName:"accounts",encryptOAuthTokens:true,accountLinking:{enabled:true,trustedProviders:[],requireLocalEmailVerified:true}},
    verification:{modelName:"verifications",storeIdentifier:"hashed"},
    rateLimit:{enabled:true,storage:"database",modelName:"rate_limits"},
    advanced:{database:{generateId:"uuid"},ipAddress:{ipAddressHeaders:["x-real-ip"]}},
    databaseHooks:{user:{create:{before:async user=>{if(!canRegister(user.email)) throw new APIError("FORBIDDEN",{message:"Registration is currently closed."});}}},
      session:{create:{before:async s=>{
        if(process.env.SIGNUPS_OPEN==="true")return;
        const {rows:[person]}=await authPool().query("select email from auth.users where id=$1",[s.userId]);
        if(!person||!canRegister(person.email))throw new APIError("FORBIDDEN",{message:"Access is restricted to invited accounts."});
      },after:async s=>{await authPool().query("select app.sync_verified_email($1)",[s.userId]);}}}}
  });
}
let configured: ReturnType<typeof configure> | undefined;
export const auth = () => configured ??= configure();

export async function memberSession(headers:Headers){
 const session=await auth().api.getSession({headers});
 return session&&canRegister(session.user.email)?session:null;
}

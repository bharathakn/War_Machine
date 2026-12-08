"use client";
import {useState} from "react";
export function SignIn({initial,google,open,token}:{initial:string,google:boolean,open:boolean,token?:string}){
 const [mode,setMode]=useState(initial),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const title=mode==="register"?"Create an account":mode==="forgot"?"Reset your password":mode==="reset"?"Choose a new password":"Welcome back";
 async function submit(path:string,body:Record<string,string>){
  setBusy(true);setMessage("");
  try{const res=await fetch("/api/auth/"+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const data=await res.json();if(!res.ok)throw new Error(data.message??"Please try again.");
   if(path==="sign-in/social"&&data.url){location.assign(data.url);return;}
   if(path==="sign-in/email"){location.assign("/workspace");return;}
   if(path==="reset-password"){setMode("login");setMessage("Your password has been updated.");}else setMessage("Check your inbox for the link to continue.");
  }catch(e){setMessage((e as Error).message);}finally{setBusy(false);}
 }
 function change(next:string){setMode(next);setMessage("");}
 return <section className="authcard"><h1>{title}</h1>{mode==="register"&&!open?<p>Registration is currently closed.</p>:<form onSubmit={e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>;if(mode==="reset")void submit("reset-password",{newPassword:d.password,token:token??""});else if(mode==="forgot")void submit("request-password-reset",{email:d.email,redirectTo:location.origin+"/sign-in"});else void submit(mode==="register"?"sign-up/email":"sign-in/email",{...d,callbackURL:"/workspace"});}}>
 {mode==="register"&&<label>Full name<input name="name" autoComplete="name" required/></label>}{mode!=="reset"&&<label>Email<input type="email" name="email" autoComplete="email" required/></label>}{mode!=="forgot"&&<label>Password<input type="password" name="password" autoComplete={mode==="login"?"current-password":"new-password"} minLength={mode==="login"?1:10} required/></label>}
 <button className="primary" disabled={busy}>{mode==="forgot"?"Send reset link":mode==="reset"?"Save password":mode==="register"?"Create account":"Sign in"}</button></form>}
 {google&&["login","register"].includes(mode)&&<button className="secondary" disabled={busy} onClick={()=>submit("sign-in/social",{provider:"google",callbackURL:"/workspace"})}>Continue with Google</button>}
 <p role="status">{message}</p><div className="authlinks">{mode!=="login"&&<button onClick={()=>change("login")}>Back to sign in</button>}{mode==="login"&&<><button onClick={()=>change("forgot")}>Forgot password?</button>{open&&<button onClick={()=>change("register")}>Create an account</button>}</>}</div></section>
}

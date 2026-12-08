"use client";
import {useState,useEffect} from "react";
import {api} from "@/ui/http";
import {Brand} from "@/ui/brand";
export default function Invite(){const [token,setToken]=useState(""),[message,setMessage]=useState(""),[ready,setReady]=useState(false);
 useEffect(()=>{const t=location.hash.slice(1);setToken(t);if(!t){setMessage("This invitation link is incomplete.");return;}
 fetch("/api/v1/invitations/preview",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:t})}).then(async r=>{if(r.status===401){setMessage("Sign in, then reopen the invitation link.");return;}const d=await r.json();if(!r.ok||!d.result){setMessage("This invitation is unavailable.");return;}setMessage("You were invited as "+d.result.kind+" to "+(d.result.bookName??"a shared book")+".");setReady(true);}).catch(()=>setMessage("Unable to load invitation."));},[]);
 return <main className="authshell"><Brand/><section className="authcard"><h1>Invitation</h1><p role="status">{message}</p>{ready?<button onClick={async()=>{try{await api("invitations/accept",{token});setReady(false);setMessage("Invitation claimed. The inviter can now confirm your identity.");}catch(e){setMessage((e as Error).message);}}}>Accept invitation</button>:<a href="/sign-in">Sign in</a>}</section></main>}

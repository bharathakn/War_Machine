"use client";
import {useState} from "react";
import {api} from "./http";
import {SubmitForm} from "./forms";
import type {Profile} from "./types";

export async function disablePush(){
 const registration="serviceWorker" in navigator?await navigator.serviceWorker.getRegistration():null;
 await api("push",undefined,"DELETE");
 await (await registration?.pushManager?.getSubscription())?.unsubscribe();
}
export function AccountTools({profile,done}:{profile:Profile,done:()=>void}){
 const [message,setMessage]=useState("");
 async function enable(){
  if(!("serviceWorker" in navigator)||!("PushManager" in window))throw new Error("Install the app on your device to enable push notifications.");
  const {key}=await api<{key:string|null}>("push");if(!key)throw new Error("Push is unavailable in this environment.");
  const worker=await navigator.serviceWorker.getRegistration();if(!worker)throw new Error("Open the installed app after its service worker has started.");
  const sub=await worker.pushManager.getSubscription()??await worker.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
  await api("push",{endpoint:sub.endpoint,...sub.toJSON().keys});
 }
 async function run(fn:()=>Promise<void>,success:string){try{await fn();setMessage(success);}catch(e){setMessage((e as Error).message);}}
 return <><details><summary>Notification settings</summary><div className="actions"><button onClick={()=>run(enable,"Push enabled for this device.")}>Enable push</button><button onClick={()=>run(disablePush,"Push disabled for this device.")}>Disable push</button></div><p role="status">{message}</p>
 <SubmitForm button="Save preference" submit={d=>api("me/notification-preferences",{kind:d.kind,channel:d.channel,enabled:d.enabled==="yes"})}><label>Event<select name="kind">{["approval.requested","approval.reminder","entry.recorded","payment.decided","loan.overdue","loan.due_soon"].map(k=><option key={k}>{k}</option>)}</select></label><label>Channel<select name="channel"><option>email</option><option>push</option></select></label><label>Delivery<select name="enabled"><option value="yes">On</option><option value="no">Off</option></select></label></SubmitForm></details>
 <details><summary>Profile visibility</summary><SubmitForm button="Save visibility" after={done} submit={d=>api("me/visibility",d)}>{(["email","phone","city","bio"] as const).map(k=><label key={k}>{k}<select name={k} defaultValue={profile[k+"_visibility" as keyof Profile] as string}>{["only_me","connections","everyone"].map(v=><option key={v}>{v}</option>)}</select></label>)}</SubmitForm></details>
 <p><a className="button" href="/api/v1/me/export">Download my personal records</a></p>
 <details><summary>Account deletion</summary>{profile.status==="deletion_pending"?<SubmitForm after={done} button="Cancel deletion" submit={()=>api("me/deletion",undefined,"DELETE")}><p>Your deletion request is pending.</p></SubmitForm>:<SubmitForm after={done} button="Request deletion" submit={()=>api("me/deletion",{})}><label className="check"><input type="checkbox" required/>I understand my personal book will be deleted after 14 days. Shared ledger records retain my name.</label></SubmitForm>}</details></>;
}

"use client";
import {useRef} from "react";
import {initials} from "./ledger-view";
import {ChevronDown,UserRound,LogIn,LogOut,Settings2} from "lucide-react";

export function ProfileMenu({name,edit,logout}:{name?:string;edit?:()=>void;logout?:()=>void}){
 const trigger=useRef<HTMLButtonElement>(null);
 return <div className="profile-menu">
  <button ref={trigger} className="avatar" aria-label="Profile" popoverTarget="profile-options">{name?<span>{initials(name)}</span>:<><UserRound size={18}/>Profile</>}<ChevronDown size={16}/></button>
  <div popover="auto" id="profile-options">
   {edit?<><strong>{name}</strong><button onClick={()=>{trigger.current?.click();edit();}}><Settings2 size={17}/>Edit profile</button>
    <button onClick={logout}><LogOut size={17}/>Sign out</button></>:<>
    <a href="/sign-in"><LogIn size={17}/>Log in</a><a href="/sign-in?mode=forgot">Forgot password?</a></>}
  </div>
 </div>;
}

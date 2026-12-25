"use client";
import {useLayoutEffect} from "react";

// Separate books, accounts, IPO partners and filtered timelines within this browser tab.
export function useWorkspaceScroll(view:string|null){
 useLayoutEffect(()=>{
  const previous=history.scrollRestoration;
  history.scrollRestoration="manual";
  return ()=>{history.scrollRestoration=previous;};
 },[]);
 useLayoutEffect(()=>{
  if(!view)return;
  const key="wm.scroll."+view;
  let position=0;
  try{position=Number(sessionStorage.getItem(key))||0;}catch{/* Storage may be disabled. */}

  // The dashboard grows as balances, holdings and recent activity arrive.
  // Keep the intended offset through those renders, but never fight user input.
  let restoring=position>0;
  function restore(){window.scrollTo({top:position,behavior:"instant"});}
  const observer=new ResizeObserver(restore);
  function stop(){
   restoring=false;
   observer.disconnect();
  }
  function track(){if(!restoring)position=window.scrollY;}
  function save(){
   try{sessionStorage.setItem(key,String(position));}catch{/* Navigation still works. */}
  }
  restore();
  if(restoring)observer.observe(document.body);
  const timeout=window.setTimeout(stop,5000);
  const inputs=["wheel","pointerdown","touchstart","keydown"];
  for(const event of inputs)window.addEventListener(event,stop,{passive:true,capture:true});
  window.addEventListener("scroll",track,{passive:true});
  window.addEventListener("pagehide",save);
  return ()=>{
   save();
   stop();
   window.clearTimeout(timeout);
   for(const event of inputs)window.removeEventListener(event,stop,true);
   window.removeEventListener("scroll",track);
   window.removeEventListener("pagehide",save);
  };
 },[view]);
}

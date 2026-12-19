"use client";
import {useEffect,useRef,useState} from "react";
import {CalendarDays} from "lucide-react";

function display(iso:string){
 return iso.split("-").reverse().join("/");
}

function parse(text:string){
 const parts=/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(text);
 if(!parts)return "";
 const [,d,m,y]=parts;
 const iso=y+"-"+m.padStart(2,"0")+"-"+d.padStart(2,"0");
 const date=new Date(iso+"T00:00:00Z");
 return y!=="0000"&&Number.isFinite(date.getTime())&&date.toISOString().startsWith(iso)?iso:"";
}

type Props={name:string;required?:boolean;min?:string;max?:string;defaultValue?:string;resetValue?:string;onValue?:(iso:string)=>void};

export function DateInput({name,required,min,max,defaultValue="",resetValue=defaultValue,onValue}:Props){
 const input=useRef<HTMLInputElement>(null);
 const [text,setText]=useState(()=>display(defaultValue));
 const iso=parse(text);
 const error=text&&!iso?"Enter a valid date in DD/MM/YYYY format.":
  iso&&min&&iso<min?"Choose "+display(min)+" or later.":
  iso&&max&&iso>max?"Choose "+display(max)+" or earlier.":"";
 useEffect(()=>{input.current?.setCustomValidity(error);},[error]);
 // Keep the field's name for labels and automation. Forms and previews use ISO.
 useEffect(()=>{
  const field=input.current,form=field?.form;
  if(!form)return;
  function serialize(e:FormDataEvent){e.formData.set(name,parse(field!.value));}
  function reset(){setText(display(resetValue));}
  form.addEventListener("formdata",serialize);
  form.addEventListener("reset",reset);
  return ()=>{
   form.removeEventListener("formdata",serialize);
   form.removeEventListener("reset",reset);
  };
 },[name,resetValue]);
 function change(value:string){
  if(/^\d{4}-\d\d-\d\d$/.test(value))value=display(value);
  if(/^\d{8}$/.test(value))value=value.slice(0,2)+"/"+value.slice(2,4)+"/"+value.slice(4);
  setText(value);
  onValue?.(parse(value));
 }
 return <span className="date-input">
  <input ref={input} name={name} required={required} placeholder="DD/MM/YYYY" inputMode="numeric"
   autoComplete="off" value={text} onChange={e=>change(e.target.value)}
   onBlur={()=>{if(iso)setText(display(iso));}}/>
  <span className="date-picker">
   <CalendarDays size={18} aria-hidden="true"/>
   <input type="date" lang="en-GB" aria-label="Choose date from calendar" value={iso} min={min} max={max}
    onClick={e=>{if(e.currentTarget.showPicker){e.preventDefault();e.currentTarget.showPicker();}}}
    onChange={e=>change(display(e.target.value))}/>
  </span>
 </span>;
}

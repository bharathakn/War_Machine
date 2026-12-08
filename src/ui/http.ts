export async function api<T>(path:string,body?:unknown,method=body===undefined?"GET":"POST"):Promise<T>{
 const response=await fetch("/api/v1/"+path,{method,headers:body===undefined?{}:{"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),cache:"no-store"});
 const data=await response.json();
 if(!response.ok){if(response.status===401)location.assign("/sign-in");throw new Error(data.changed?"The balances changed. Preview the entry again.":String(data.error?.code??"Request failed").replaceAll("_"," ").toLowerCase());}
 return data as T;
}

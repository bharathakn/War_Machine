import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {memberSession} from "@/server/auth";
import {Welcome} from "@/ui/welcome";

export default async function Page(){
 const request=await headers();
 if(request.has("cookie")&&request.get("cookie")?.includes("session_token")){
  const session=await memberSession(request);
  if(session?.user.emailVerified)redirect("/workspace");
 }
 return <Welcome/>;
}

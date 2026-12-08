import { auth } from "@/server/auth";
async function handler(req: Request) {
  try {return await auth().handler(req);}
  catch {return Response.json({message:"Sign-in is temporarily unavailable."},{status:503,headers:{"Cache-Control":"no-store"}});}
}
export {handler as GET,handler as POST};

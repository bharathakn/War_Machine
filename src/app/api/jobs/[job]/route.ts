import {authorizeJob,runJob} from "@/server/jobs";
import {reply,failure} from "@/server/http";
export const maxDuration=250;
export async function GET(req:Request,ctx:{params:Promise<{job:string}>}){
 try{authorizeJob(req.headers.get("authorization"));return reply(await runJob((await ctx.params).job));}
 catch(error){return failure(error);}
}

import {Brand} from "@/ui/brand";
import {SignIn} from "@/ui/sign-in";
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){const q=await searchParams;return <main className="authshell"><Brand/><SignIn initial={q.token?"reset":q.mode??"login"} token={q.token} google={!!process.env.GOOGLE_CLIENT_ID} open={process.env.SIGNUPS_OPEN==="true"||!!process.env.SIGNUP_EMAILS?.trim()}/><div className="legal"><a href="/privacy">Privacy</a><a href="/terms">Terms</a></div></main>}

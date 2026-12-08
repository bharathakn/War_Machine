import "server-only";
import pg from "pg";
import { attachDatabasePool } from "@vercel/functions";

export type Connection = pg.PoolClient;
const pools = new Map<string, pg.Pool>();
function pool(variable: string, role: string, max: number) {
  const url = process.env[variable];
  if (!url || decodeURIComponent(new URL(url).username) !== role) throw new Error("SERVICE_UNAVAILABLE");
  let current = pools.get(variable);
  if (!current) {
    current = new pg.Pool({connectionString:url, max, idleTimeoutMillis:5000, connectionTimeoutMillis:6000});
    current.on("error", () => console.error("Database connection interrupted"));
    if (process.env.VERCEL) attachDatabasePool(current);
    pools.set(variable, current);
  }
  return current;
}
export const authPool = () => pool("AUTH_DATABASE_URL","wm_auth",2);
export const jobsPool = () => pool("JOBS_DATABASE_URL","wm_jobs",1);
export async function withUser<T>(user: string, fn: (db: Connection) => Promise<T>, repeatable=false) {
  const db = await pool("DATABASE_URL","wm_app",5).connect();
  try {
    await db.query(repeatable?"begin isolation level repeatable read":"begin");
    await db.query("select set_config('app.user_id',$1,true), set_config('app.request_id',$2,true)",[user,crypto.randomUUID()]);
    const data = await fn(db);
    await db.query("commit");
    return data;
  } catch (error) {
    await db.query("rollback");
    throw error;
  } finally {db.release();}
}

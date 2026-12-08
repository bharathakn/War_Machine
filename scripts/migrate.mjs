import pg from "pg";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";

const directory = new URL("../db/migrations/", import.meta.url);
export async function migrate(client) {
  await client.query("begin");
  try {
    await client.query("set local lock_timeout='5s'");
    await client.query("select pg_advisory_xact_lock(813766273)");
    await client.query("create schema if not exists migrations");
    await client.query("create table if not exists migrations.applied(name text primary key, checksum text not null, applied_at timestamptz not null default now())");
    for (const name of (await readdir(directory)).filter(n => /^\d+_\w+\.sql$/.test(n)).sort()) {
      const sql = await readFile(new URL(name, directory), "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      const {rows} = await client.query("select checksum from migrations.applied where name=$1", [name]);
      if (rows.length) {
        if (rows[0].checksum !== checksum) throw new Error("Applied migration changed: " + name);
        continue;
      }
      await client.query(sql);
      await client.query("insert into migrations.applied(name,checksum) values($1,$2)", [name,checksum]);
    }
    await client.query("commit");
  } catch(error) {
    await client.query("rollback");
    throw error;
  }
}
if (import.meta.main) {
  if (!process.env.OWNER_DATABASE_URL) throw new Error("Set OWNER_DATABASE_URL to the direct migration connection.");
  const client = new pg.Client({connectionString: process.env.OWNER_DATABASE_URL});
  await client.connect();
  try { await migrate(client); } finally { await client.end(); }
}

import pg from "pg";
import { readFile } from "node:fs/promises";
import { migrate } from "../../scripts/migrate.mjs";

// Use a dedicated throwaway cluster. No existing database or role is ever removed.
export const PW = {app:"test-app",auth:"test-auth",jobs:"test-jobs",owner:"test-owner"};
const config = process.env.WM_TEST_ADMIN_URL && new URL(process.env.WM_TEST_ADMIN_URL);
if (!config || !["127.0.0.1","localhost"].includes(config.hostname)) throw new Error("Set WM_TEST_ADMIN_URL for an isolated local PostgreSQL 18 test cluster");
let current;
export function url(user, password, db) {
  const value = new URL(config);
  value.username = user;
  value.password = password;
  value.pathname = "/" + (db === "wmtest" ? current : db);
  return value.href;
}
export async function fresh() {
  const admin = new pg.Client({connectionString:config.href});
  await admin.connect();
  current = "wm_test_" + crypto.randomUUID().replaceAll("-","");
  try {
    for (const [role, password] of Object.entries(PW)) {
      const name = "wm_"+role;
      const exists = (await admin.query("select 1 from pg_roles where rolname=$1",[name])).rowCount;
      if (!exists) await admin.query("create role "+name+" login password '"+password+"' "+(role === "owner" ? "bypassrls" : "nobypassrls"));
    }
    await admin.query("alter role wm_auth set search_path = auth");
    await admin.query("create database "+current+" owner wm_owner");
  } finally { await admin.end(); }
  const owner = new pg.Client({connectionString:url("wm_owner",PW.owner,current)});
  await owner.connect();
  await migrate(owner);
  return owner;
}

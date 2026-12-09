// A delta replaces only changed groups of rows from one verified full backup.
// Values stay in PostgreSQL's JSON text representation, including exact numeric values.
import {
  createHash,
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";

export const excluded = [
  "auth.sessions",
  "auth.verifications",
  "auth.rate_limits",
  "app.agreement_codes",
];
const identifier = (v) => {
  if (!/^[a-z_][a-z_0-9]*$/.test(v))
    throw new Error("Unexpected backup catalog identifier.");
  return '"' + v + '"';
};
const fullName = (name) => name.split(".").map(identifier).join(".");
export async function stableSettings(db) {
  await db.query(
    "set time zone 'UTC'; set datestyle='ISO, YMD'; set intervalstyle='postgres'; set bytea_output='hex'; set extra_float_digits=3",
  );
}
export async function catalog(db) {
  const { rows } = await db.query(`select n.nspname||'.'||c.relname name,
 array(select a.attname::text from pg_attribute a where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped and a.attgenerated='' order by a.attnum) cols,
 array(select a.attname::text from pg_index i cross join lateral unnest(i.indkey) with ordinality k(num,pos) join pg_attribute a on a.attrelid=i.indrelid and a.attnum=k.num where i.indrelid=c.oid and i.indisprimary order by k.pos) pk
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where c.relkind='r' and n.nspname in ('app','auth','migrations') order by n.nspname,c.relname`);
  return rows.filter((r) => !excluded.includes(r.name));
}
const shard = (t) =>
  t.pk.length
    ? "get_byte(sha256(convert_to(jsonb_build_array(" +
      t.pk.map((k) => "r." + identifier(k)).join(",") +
      ")::text,'UTF8')),0)"
    : "0::integer";
async function hashes(db, t, groups) {
  const group = shard(t);
  const { rows } = await db.query(
    `select shard,encode(sha256(convert_to(string_agg(h,'' order by h collate "C"),'UTF8')),'hex') hash from (
  select ${group} shard,encode(sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex') h from ${fullName(t.name)} r
  ${groups ? "where " + group + "=any($1::integer[])" : ""}) data group by shard order by shard`,
    groups ? [groups] : [],
  );
  return Object.fromEntries(rows.map((r) => [r.shard, r.hash]));
}
export async function inventory(db, tables) {
  const index = {};
  for (const table of tables) index[table.name] = await hashes(db, table);
  return index;
}
export async function schemaVersion(db) {
  return (
    await db.query(
      "select encode(sha256(convert_to(string_agg(name||checksum,'' order by name),'UTF8')),'hex') version from migrations.applied",
    )
  ).rows[0].version;
}
function stateKey(connection) {
  return createHash("sha256")
    .update("war-machine backup index v1\0" + connection)
    .digest();
}
export async function saveIndex(path, state, connection) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", stateKey(connection), iv);
  const data = Buffer.concat([
    cipher.update(gzipSync(JSON.stringify(state))),
    cipher.final(),
  ]);
  await writeFile(path, Buffer.concat([iv, cipher.getAuthTag(), data]), {
    mode: 0o600,
  });
}
export async function openIndex(path, connection) {
  const sealed = await readFile(path),
    cipher = createDecipheriv(
      "aes-256-gcm",
      stateKey(connection),
      sealed.subarray(0, 12),
    );
  cipher.setAuthTag(sealed.subarray(12, 28));
  return JSON.parse(
    gunzipSync(
      Buffer.concat([cipher.update(sealed.subarray(28)), cipher.final()]),
    ),
  );
}
export async function sequences(db) {
  const state = [];
  const { rows } = await db.query(
    "select schemaname||'.'||sequencename name from pg_sequences where schemaname in ('app','auth','migrations') order by 1",
  );
  for (const { name } of rows)
    state.push({
      name,
      ...(
        await db.query(
          "select last_value::text, is_called from " + fullName(name),
        )
      ).rows[0],
    });
  return state;
}
export async function createDelta(db, base, dir) {
  const tables = await catalog(db),
    current = await inventory(db, tables),
    changes = [];
  for (const t of tables) {
    const previous = base.index[t.name];
    if (!previous)
      throw new Error(
        "Backup schema changed. A fresh full backup is required.",
      );
    const groups = [
      ...new Set([...Object.keys(previous), ...Object.keys(current[t.name])]),
    ]
      .filter((k) => previous[k] !== current[t.name][k])
      .map(Number);
    if (!groups.length) continue;
    const { rows } = await db.query(
      "select to_jsonb(r)::text item from " +
        fullName(t.name) +
        " r where " +
        shard(t) +
        "=any($1::integer[])",
      [groups],
    );
    const file = "table-" + t.name + ".json.gz";
    await writeFile(
      join(dir, file),
      gzipSync("[" + rows.map((r) => r.item).join(",") + "]"),
      { mode: 0o600 },
    );
    changes.push({ name: t.name, groups, file });
  }
  return {
    baseline: base.id,
    keys: Object.fromEntries(tables.map((t) => [t.name, t.pk])),
    index: current,
    changes,
    sequences: await sequences(db),
  };
}
export async function applyDelta(
  db,
  delta,
  load,
  { scratch = false, base } = {},
) {
  await stableSettings(db);
  const tables = await catalog(db);
  for (const t of tables) {
    const pk = delta.keys[t.name];
    if (!Array.isArray(pk) || !pk.every((k) => t.cols.includes(k)))
      throw new Error("Backup key columns differ.");
    t.pk = pk;
  }
  const actualNames = tables.map((t) => t.name).sort();
  if (
    JSON.stringify(actualNames) !==
    JSON.stringify(Object.keys(delta.index).sort())
  )
    throw new Error("Backup table catalog differs.");
  await db.query("begin");
  try {
    const verified = scratch ? structuredClone(base.index) : null;
    for (const change of delta.changes) {
      const t = tables.find((t) => t.name === change.name);
      if (
        !t ||
        change.file !== "table-" + t.name + ".json.gz" ||
        !Array.isArray(change.groups) ||
        !change.groups.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)
      )
        throw new Error("Invalid delta table.");
      const groups = change.groups,
        table = fullName(t.name);
      if (!scratch)
        await db.query(
          "delete from " +
            table +
            " r where " +
            shard(t) +
            "=any($1::integer[])",
          [groups],
        );
      const data = gunzipSync(await load(change.file)).toString("utf8");
      const cols = t.cols.map(identifier).join(",");
      await db.query(
        "insert into " +
          table +
          " (" +
          cols +
          ") overriding system value select " +
          cols +
          " from jsonb_populate_recordset(null::" +
          table +
          ",$1::jsonb)",
        [data],
      );
      if (scratch) {
        // The scratch table contains exactly this delta. Validate every imported row, including unexpected shards.
        const imported = await hashes(db, t);
        if (Object.keys(imported).some((g) => !groups.includes(Number(g))))
          throw new Error("Rows outside the declared delta.");
        for (const g of groups) {
          delete verified[t.name][g];
          if (imported[g]) verified[t.name][g] = imported[g];
        }
      }
    }
    const actual = verified ?? (await inventory(db, tables));
    for (const name of actualNames) {
      const keys = new Set([
        ...Object.keys(actual[name]),
        ...Object.keys(delta.index[name]),
      ]);
      for (const k of keys)
        if (actual[name][k] !== delta.index[name][k])
          throw new Error("Delta verification failed for " + name);
    }
    for (const seq of delta.sequences)
      await db.query("select setval($1::regclass,$2,$3)", [
        fullName(seq.name),
        seq.last_value,
        seq.is_called,
      ]);
    await db.query("commit");
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}

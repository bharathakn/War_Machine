// A temporary local database with the three restricted roles is required for restore verification.
import pg from "pg";
import { AwsClient } from "aws4fetch";
import { createHash, randomUUID } from "node:crypto";
import { run, postgres } from "./process.mjs";
import { createReadStream } from "node:fs";
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  rm,
  stat,
} from "node:fs/promises";

import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  excluded,
  stableSettings,
  schemaVersion,
  catalog,
  inventory,
  saveIndex,
  openIndex,
  createDelta,
  applyDelta,
} from "./delta.mjs";
import { fingerprints, verify } from "./ledger.mjs";
const required = (k) => {
  if (!process.env[k]) throw new Error("Missing " + k);
  return process.env[k];
};
const sourceUrl = required("OWNER_DATABASE_URL"),
  restoreUrl = required("WM_RESTORE_DATABASE_URL"),
  recipient = required("BACKUP_AGE_RECIPIENT"),
  out = required("WM_BACKUP_OUTPUT");
if (
  !["localhost", "127.0.0.1"].includes(new URL(restoreUrl).hostname) ||
  sourceUrl === restoreUrl
)
  throw new Error(
    "The verification database must be a distinct, empty localhost database.",
  );
process.umask(0o077);
const tmp = await mkdtemp(join(tmpdir(), "wm-restore-"));
const source = new pg.Client({ connectionString: sourceUrl }),
  restore = new pg.Client({ connectionString: restoreUrl });
try {
  await source.connect();
  await restore.connect();
  if (
    (
      await restore.query(
        "select count(*) n from pg_namespace where nspname in ('app','auth','migrations')",
      )
    ).rows[0].n !== "0"
  )
    throw new Error("Restore target is in use.");
  await stableSettings(source);
  await stableSettings(restore);
  await source.query("begin isolation level repeatable read read only");
  const watermark = await fingerprints(source);
  const files = (
    await source.query(
      "select object_key,encode(sha256,'hex') sha256,bytes from app.files order by object_key",
    )
  ).rows;
  const snap = (await source.query("select pg_export_snapshot() id")).rows[0]
    .id;
  const schema = await schemaVersion(source),
    today = new Date();
  await mkdir(out, { recursive: true });
  const bundle = join(tmp, "bundle");
  await mkdir(bundle);
  let base;
  if (process.env.WM_BACKUP_BASE_INDEX) {
    try {
      base = await openIndex(process.env.WM_BACKUP_BASE_INDEX, sourceUrl);
    } catch {
      console.warn("Weekly index unavailable. Taking a full backup.");
    }
  }
  const force = process.env.WM_BACKUP_MODE;
  const baseAge = base
    ? today.getTime() - Date.parse(base.createdAt)
    : Infinity;
  const useDelta =
    base &&
    base.recipient === recipient &&
    base.schema === schema &&
    baseAge >= 0 &&
    baseAge <= 7 * 86400000 &&
    force !== "full" &&
    (today.getUTCDay() !== 0 || force === "delta");
  if (force === "delta" && !useDelta)
    throw new Error("A verified, current weekly index is required.");
  const manifest = {
    version: 2,
    id: randomUUID(),
    createdAt: today.toISOString(),
    mode: useDelta ? "delta" : "full",
    watermark,
    files,
  };
  const destination = new URL(restoreUrl).pathname.slice(1);
  let databaseBytes,
    storeFiles = files;
  if (useDelta) {
    const schemaDump = join(tmp, "schema.dump");
    await postgres(
      "pg_dump",
      ["-Fc", "--schema-only", "--section=pre-data", "--snapshot", snap],
      sourceUrl,
      { target: schemaDump },
    );
    manifest.delta = await createDelta(source, base, bundle);
    await verify(source, watermark, { exact: true });
    await source.query("commit");
    await postgres(
      "pg_restore",
      [
        "--single-transaction",
        "--exit-on-error",
        "--no-owner",
        "--dbname",
        destination,
      ],
      restoreUrl,
      { source: schemaDump },
    );
    await applyDelta(
      restore,
      manifest.delta,
      (f) => readFile(join(bundle, f)),
      { scratch: true, base },
    );
    const previous = new Set(base.files);
    storeFiles = files.filter((f) => !previous.has(f.sha256));
    databaseBytes = base.databaseBytes;
  } else {
    const dump = join(bundle, "database.dump");
    await postgres(
      "pg_dump",
      [
        "-Fc",
        "--snapshot",
        snap,
        ...excluded.map((t) => "--exclude-table-data=" + t),
      ],
      sourceUrl,
      { target: dump },
    );
    await source.query("commit");
    await postgres(
      "pg_restore",
      [
        "--single-transaction",
        "--exit-on-error",
        "--no-owner",
        "--dbname",
        destination,
      ],
      restoreUrl,
      { source: dump },
    );
    await verify(restore, watermark, { exact: true });
    databaseBytes = (await stat(dump)).size;
    if (
      databaseBytes > 40_000_000 ||
      process.env.WM_BACKUP_BUILD_INDEX === "true"
    ) {
      const index = await inventory(restore, await catalog(restore));
      await saveIndex(
        join(out, "weekly-index.sealed"),
        {
          id: manifest.id,
          schema,
          recipient,
          createdAt: manifest.createdAt,
          databaseBytes,
          index,
          files: files.map((f) => f.sha256),
        },
        sourceUrl,
      );
    }
  }
  manifest.capacity = {
    databaseBytes,
    objectBytes: files.reduce((v, f) => v + Number(f.bytes), 0),
    tier:
      databaseBytes <= 40_000_000
        ? "nightly_full"
        : databaseBytes <= 250_000_000
          ? "weekly_full_and_deltas"
          : "operator_review",
  };
  console.log(
    "Verified " +
      manifest.mode +
      " backup. Last full dump: " +
      databaseBytes +
      " bytes. Object bytes: " +
      manifest.capacity.objectBytes,
  );
  if (databaseBytes > 250_000_000)
    console.warn(
      (process.env.GITHUB_ACTIONS ? "::warning::" : "") +
        "The database exceeds the planned 250 MB tier. Review the transfer allowance.",
    );
  await writeFile(join(bundle, "manifest.json"), JSON.stringify(manifest));
  if (storeFiles.length) {
    const client = new AwsClient({
      accessKeyId: required("STORAGE_BACKUP_KEY_ID"),
      secretAccessKey: required("STORAGE_BACKUP_SECRET"),
      region: required("S3_REGION"),
      service: "s3",
    });
    for (const f of storeFiles) {
      if (!/^[a-f0-9]{64}$/.test(f.sha256))
        throw new Error("Invalid file fingerprint.");
      const dest = join(bundle, f.sha256);
      if (await stat(dest).catch(() => null)) continue;
      const u = new URL(required("S3_ENDPOINT"));
      u.pathname =
        u.pathname.replace(/\/$/, "") +
        "/" +
        required("S3_BUCKET") +
        "/" +
        f.object_key;
      const res = await client.fetch(u);
      if (!res.ok) throw new Error("Cannot verify stored object.");
      const bytes = Buffer.from(await res.arrayBuffer());
      if (
        bytes.length !== Number(f.bytes) ||
        createHash("sha256").update(bytes).digest("hex") !== f.sha256
      )
        throw new Error("File checksum differs.");
      await writeFile(dest, bytes);
    }
  }
  const tar = join(tmp, "backup.tar");
  await run("tar", ["-C", bundle, "-cf", tar, "."]);
  const filename =
      "war-machine-" +
      new Date().toISOString().replaceAll(":", "-") +
      ".tar.age",
    encrypted = join(out, filename);
  await run("age", ["-r", recipient, "-o", encrypted, tar]);
  const sha = createHash("sha256");
  for await (const c of createReadStream(encrypted)) sha.update(c);
  await writeFile(
    encrypted + ".sha256",
    sha.digest("hex") + "  " + filename + "\n",
  );
  console.log("Encrypted " + manifest.mode + " backup verified.");
} finally {
  await source.end().catch(() => {});
  await restore.end().catch(() => {});
  await rm(tmp, { recursive: true, force: true });
}

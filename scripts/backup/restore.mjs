// Verify the encrypted bundle and restore to an empty local database. No remote service is contacted.
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import {
  mkdtemp,
  mkdir,
  rm,
  readFile,
  writeFile,
  copyFile,
  stat,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import pg from "pg";
import { postgres, run } from "./process.mjs";
import { applyDelta } from "./delta.mjs";
import { verify } from "./ledger.mjs";

async function digest(path) {
  const sha = createHash("sha256");
  for await (const chunk of createReadStream(path)) sha.update(chunk);
  return sha.digest("hex");
}
async function unpack(bundle, identity, tmp, label) {
  const expected = (await readFile(bundle + ".sha256", "utf8"))
    .trim()
    .split("  ");
  if (
    expected.length !== 2 ||
    expected[1] !== basename(bundle) ||
    (await digest(bundle)) !== expected[0]
  )
    throw new Error("Encrypted backup checksum differs.");
  const tar = join(tmp, label + ".tar");
  await run("age", [
    "--decrypt",
    "--identity",
    identity,
    "--output",
    tar,
    bundle,
  ]);
  const extract = (name, path) =>
    run("tar", ["-xOf", tar, "./" + name], { target: path });
  const file = join(tmp, label + "-manifest.json");
  await extract("manifest.json", file);
  const manifest = JSON.parse(await readFile(file, "utf8"));
  if (
    ![1, 2].includes(manifest.version) ||
    !Array.isArray(manifest.files) ||
    !Array.isArray(manifest.watermark)
  )
    throw new Error("Unsupported archive manifest.");
  return { manifest, extract };
}
export async function restore(bundle, identity, url, output, baseBundle) {
  const target = new URL(url);
  if (
    !["localhost", "127.0.0.1"].includes(target.hostname) ||
    !/^\/(?:rehearsal|wm_restore_[a-f0-9]{32})$/.test(target.pathname)
  )
    throw new Error("Choose a fresh local rehearsal database.");
  process.umask(0o077);
  const tmp = await mkdtemp(join(tmpdir(), "wm-decrypt-")),
    db = new pg.Client({ connectionString: url });
  try {
    const archive = await unpack(bundle, identity, tmp, "latest"),
      manifest = archive.manifest;
    let full = archive;
    if (manifest.mode === "delta") {
      if (!baseBundle)
        throw new Error(
          "Supply the full backup for baseline " + manifest.delta.baseline,
        );
      full = await unpack(baseBundle, identity, tmp, "base");
      if (
        full.manifest.mode !== "full" ||
        full.manifest.id !== manifest.delta.baseline
      )
        throw new Error("Incorrect full baseline for this delta.");
    }
    const baseObjects = new Set(full.manifest.files.map((f) => f.sha256));
    for (const f of manifest.files) {
      if (!/^[a-f0-9]{64}$/.test(f.sha256))
        throw new Error("Invalid object fingerprint.");
      const path = join(tmp, f.sha256);
      if (!(await stat(path).catch(() => null)))
        await (baseObjects.has(f.sha256) ? full : archive).extract(
          f.sha256,
          path,
        );
      if (
        (await stat(path)).size !== Number(f.bytes) ||
        (await digest(path)) !== f.sha256
      )
        throw new Error("Archived object differs from manifest.");
    }
    const dump = join(tmp, "database.dump");
    await full.extract("database.dump", dump);
    await db.connect();
    if (
      (
        await db.query(
          "select 1 from pg_namespace where nspname in ('app','auth','migrations')",
        )
      ).rowCount
    )
      throw new Error("Restore target is already in use.");
    const pgRestore = (sections = []) =>
      postgres(
        "pg_restore",
        [
          "--single-transaction",
          "--exit-on-error",
          "--no-owner",
          ...sections,
          "--dbname",
          target.pathname.slice(1),
        ],
        url,
        { source: dump },
      );
    if (manifest.mode === "delta") {
      await pgRestore(["--section=pre-data", "--section=data"]);
      await applyDelta(db, manifest.delta, async (name) => {
        const path = join(tmp, name);
        await archive.extract(name, path);
        return readFile(path);
      });
      await pgRestore(["--section=post-data"]);
    } else await pgRestore();
    await verify(db, manifest.watermark, { exact: true });
    await mkdir(output, { recursive: true, mode: 0o700 });
    const dir = await mkdtemp(join(output, "recovered-"));
    for (const hash of new Set(manifest.files.map((f) => f.sha256)))
      await copyFile(join(tmp, hash), join(dir, hash));
    await writeFile(join(dir, "manifest.json"), JSON.stringify(manifest), {
      mode: 0o600,
    });
    return { dir, manifest };
  } finally {
    await db.end().catch(() => {});
    await rm(tmp, { recursive: true, force: true });
  }
}
if (import.meta.main) {
  const [bundle, output, base] = process.argv.slice(2);
  if (
    !bundle ||
    !output ||
    !process.env.WM_AGE_IDENTITY ||
    !process.env.WM_RESTORE_DATABASE_URL
  )
    throw new Error(
      "Supply the encrypted bundle, recovery directory, WM_AGE_IDENTITY and WM_RESTORE_DATABASE_URL.",
    );
  const { dir } = await restore(
    bundle,
    process.env.WM_AGE_IDENTITY,
    process.env.WM_RESTORE_DATABASE_URL,
    output,
    base,
  );
  console.log(
    "Restored ledger verified. Object files and the manifest are in " + dir,
  );
}

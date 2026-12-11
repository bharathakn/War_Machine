import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import pg from "pg";
import { fresh, url, PW } from "./migrate.mjs";
import { connect } from "./driver.mjs";
import { rehearse } from "../../scripts/rehearse-release.mjs";
import { restore } from "../../scripts/backup/restore.mjs";
import { verify } from "../../scripts/backup/ledger.mjs";

const run = promisify(execFile);
const db = await fresh(),
  driver = connect();
const tmp = await mkdtemp(join(tmpdir(), "wm-backup-test-"));
const name = "wm_restore_" + crypto.randomUUID().replaceAll("-", "");
const admin = new pg.Client({
  connectionString: process.env.WM_TEST_ADMIN_URL,
});
const blobs = new Map(),
  reads = [];
const storage = createServer((req, res) => {
  const key = req.url.split("/").at(-1);
  reads.push(key);
  if (!blobs.has(key)) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.end(blobs.get(key));
});
await new Promise((resolve) => storage.listen(0, "127.0.0.1", resolve));
async function scratch() {
  const name = "wm_restore_" + crypto.randomUUID().replaceAll("-", "");
  await admin.query("create database " + name + " owner wm_owner");
  return url("wm_owner", PW.owner, name);
}
try {
  const account = await driver.person("recovery_user", "Recovery Example");
  const book = account.book;
  await driver.as(account.id, async (c) => {
    await c.query("update app.books set start_date='2025-01-01' where id=$1", [
      book,
    ]);
  });
  async function receipt(key) {
    const data = Buffer.from("%PDF-1.4 synthetic receipt " + key);
    blobs.set(key, data);
    const hash = createHash("sha256").update(data).digest();
    await driver.as(account.id, (c) =>
      c.query(
        "insert into app.files(book_id,purpose,object_key,mime,bytes,sha256) values($1,'attachment',$2,'application/pdf',$3,$4)",
        [book, key, data.length, hash],
      ),
    );
    return hash.toString("hex");
  }
  const first = await receipt("first");
  const bank = await driver.one(
    account.id,
    "insert into app.sections(book_id,name,type,currency) values($1,'Synthetic bank','bank','INR') returning id",
    [book],
  );
  await driver.post(account.id, {
    book,
    kind: "opening_balance",
    on: "2025-01-01",
    lines: [
      { account: "cash", section: bank.id, amount: 6400000n },
      { account: "opening_difference", amount: -6400000n },
    ],
  });
  const holding=await driver.one(account.id,"insert into app.sections(book_id,name,type,currency) values($1,'Synthetic yen holding','investment','JPY') returning id",[book]);
  await driver.post(account.id,{
    book,kind:"asset.update_value",on:"2025-01-01",
    after:(c,_entry,command)=>c.query("insert into app.valuations(book_id,section_id,as_of,native_minor,fx_rate,value_minor,command_id) values($1,$2,'2025-01-01',1001,0.615,61562,$3)",[book,holding.id,command])
  });
  async function verifyQuote(client){
    const {rows:[value]}=await client.query("select s.currency,v.native_minor,v.fx_rate,v.value_minor from app.valuations v join app.sections s on s.id=v.section_id where s.id=$1",[holding.id]);
    assert.deepEqual(value,{currency:"JPY",native_minor:"1001",fx_rate:"0.6150000000",value_minor:"61562"});
  }
  await admin.connect();
  await admin.query("create database " + name + " owner wm_owner");
  const key = join(tmp, "identity");
  await run("age-keygen", ["-o", key]);
  const { stdout: recipient } = await run("age-keygen", ["-y", key]);
  const env = {
    ...process.env,
    OWNER_DATABASE_URL: url("wm_owner", PW.owner, "wmtest"),
    WM_RESTORE_DATABASE_URL: url("wm_owner", PW.owner, name),
    BACKUP_AGE_RECIPIENT: recipient.trim(),
    WM_BACKUP_OUTPUT: tmp,
    S3_ENDPOINT: "http://127.0.0.1:" + storage.address().port,
    S3_REGION: "us-east-1",
    S3_BUCKET: "dummy",
    STORAGE_BACKUP_KEY_ID: "local-fixture",
    STORAGE_BACKUP_SECRET: "local-only",
  };
  await run(process.execPath, ["scripts/backup/nightly.mjs"], {
    env: { ...env, WM_BACKUP_BUILD_INDEX: "true" },
  });
  const [file] = (await readdir(tmp)).filter((f) => f.endsWith(".age"));
  assert(file);
  await run("sha256sum", ["-c", file + ".sha256"], { cwd: tmp });
  const recovered = "wm_restore_" + crypto.randomUUID().replaceAll("-", "");
  await admin.query("create database " + recovered + " owner wm_owner");
  const recoveryUrl = url("wm_owner", PW.owner, recovered);
  const { manifest } = await restore(join(tmp, file), key, recoveryUrl, tmp);
  assert.equal(manifest.watermark.length, 1);
  assert.equal(manifest.capacity.tier, "nightly_full");
  await verify(db, manifest.watermark, { exact: true });
  const restored = new pg.Client({ connectionString: recoveryUrl });
  await restored.connect();
  try {
    assert.equal(
      (await restored.query("select bank from app.book_totals($1)", [book]))
        .rows[0].bank,
      "6400000",
    );
    await verifyQuote(restored);
    await rehearse(restored, manifest.watermark);
    assert.equal(
      (
        await restored.query(
          "select count(*)::integer n from app.profiles where full_name=$1",
          ["Recovery Example"],
        )
      ).rows[0].n,
      0,
    );
  } finally {
    await restored.end();
  }
  assert.deepEqual(reads, ["first"]);
  const second = await receipt("second");
  await driver.post(account.id, {
    book,
    kind: "other_income",
    on: "2025-01-02",
    lines: [
      { account: "cash", section: bank.id, amount: 12500n },
      { account: "other_income", amount: -12500n },
    ],
  });
  await driver.as(account.id, (c) =>
    c.query("update app.sections set name='Renamed bank' where id=$1", [
      bank.id,
    ]),
  );
  const dest = join(tmp, "delta");
  await run(process.execPath, ["scripts/backup/nightly.mjs"], {
    env: {
      ...env,
      WM_RESTORE_DATABASE_URL: await scratch(),
      WM_BACKUP_MODE: "delta",
      WM_BACKUP_BASE_INDEX: join(tmp, "weekly-index.sealed"),
      WM_BACKUP_OUTPUT: dest,
    },
  });
  const [delta] = (await readdir(dest)).filter((f) => f.endsWith(".age"));
  assert.deepEqual(reads, ["first", "second"]);
  const currentUrl = await scratch();
  const current = await restore(
    join(dest, delta),
    key,
    currentUrl,
    tmp,
    join(tmp, file),
  );
  assert.equal(current.manifest.mode, "delta");
  assert.equal(current.manifest.delta.baseline, manifest.id);
  for (const [hash, label] of [
    [first, "first"],
    [second, "second"],
  ])
    assert((await readFile(join(current.dir, hash))).equals(blobs.get(label)));
  const latest = new pg.Client({ connectionString: currentUrl });
  await latest.connect();
  try {
    await verifyQuote(latest);
    assert.equal(
      (await latest.query("select bank from app.book_totals($1)", [book]))
        .rows[0].bank,
      "6412500",
    );
    assert.equal(
      (
        await latest.query("select name from app.sections where id=$1", [
          bank.id,
        ])
      ).rows[0].name,
      "Renamed bank",
    );
  } finally {
    await latest.end();
  }
  console.log(
    "Cumulative delta restored with a later posting, a renamed section, both receipt objects and no repeated object download.",
  );
  console.log(
    "Encrypted PostgreSQL backup, checksum, decryption, restore, ₹64,000 opening balance and masked rehearsal verified.",
  );
} finally {
  await new Promise((resolve) => storage.close(resolve));
  await driver.end();
  await db.end();
  await admin.end();
  await rm(tmp, { recursive: true, force: true });
}

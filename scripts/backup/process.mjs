import { spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
export async function run(
  command,
  args,
  { source, target, env = process.env } = {},
) {
  const proc = spawn(command, args, { env, stdio: ["pipe", "pipe", "pipe"] });
  const status = new Promise((resolve, reject) => {
    proc.on("error", reject);
    proc.on("close", (c) =>
      c === 0 ? resolve() : reject(new Error(command + " failed (" + c + ").")),
    );
  });
  proc.stderr.resume();
  const copy = [];
  if (source) copy.push(pipeline(createReadStream(source), proc.stdin));
  else proc.stdin.end();
  if (target)
    copy.push(
      pipeline(
        proc.stdout,
        createWriteStream(target, { flags: "wx", mode: 0o600 }),
      ),
    );
  else proc.stdout.resume();
  await Promise.all([status, ...copy]);
}
export async function postgres(bin, args, url, streams) {
  const parsed = new URL(url);
  const settings = {
    PGDATABASE: decodeURIComponent(parsed.pathname.slice(1)),
    PGHOST: parsed.hostname,
    PGPORT: parsed.port || "5432",
    PGUSER: decodeURIComponent(parsed.username),
    PGPASSWORD: decodeURIComponent(parsed.password),
    PGSSLMODE: parsed.searchParams.get("sslmode") || "prefer",
  };
  const env = { ...process.env, ...settings };
  if (process.env.WM_PG_CLIENT_IMAGE)
    return run(
      "docker",
      [
        "run",
        "--rm",
        "-i",
        "--network",
        "host",
        ...Object.keys(settings).flatMap((k) => ["-e", k]),
        process.env.WM_PG_CLIENT_IMAGE,
        bin,
        ...args,
      ],
      { env, ...streams },
    );
  return run(bin, args, { env, ...streams });
}

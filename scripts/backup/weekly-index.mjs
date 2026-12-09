import { execFile } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { promisify } from "node:util";
import { dirname } from "node:path";
const run = promisify(execFile),
  repo = process.env.BACKUP_REPOSITORY,
  path = process.env.WM_BACKUP_BASE_INDEX;
if (!repo || !/^[-\w.]+\/[-\w.]+$/.test(repo) || !path)
  throw new Error("Set the backup repository and local weekly index path.");
const gh = async (...args) =>
  (await run("gh", args, { maxBuffer: 2 << 20 })).stdout;
if (
  (await gh("api", "repos/" + repo, "--jq", ".visibility")).trim() !== "private"
)
  throw new Error("The backup repository must be private.");
const releases = JSON.parse(
  await gh(
    "api",
    "repos/" + repo + "/releases?per_page=14",
    "--jq",
    "[.[]|{tag_name,draft,assets:[.assets[].name]}]",
  ),
);
const now = new Date();
const latest = releases
  .filter(
    (r) =>
      !r.draft &&
      /^wm-backup-\d{4}-\d{2}-\d{2}$/.test(r.tag_name) &&
      r.assets.includes("weekly-index.sealed"),
  )
  .sort((a, b) => b.tag_name.localeCompare(a.tag_name))[0];
if (
  latest &&
  now.getUTCDay() !== 0 &&
  now.getTime() - Date.parse(latest.tag_name.slice(10) + "T00:00:00Z") <
    8 * 86400000
) {
  await mkdir(dirname(path), { recursive: true });
  await gh(
    "release",
    "download",
    latest.tag_name,
    "--repo",
    repo,
    "--pattern",
    "weekly-index.sealed",
    "--output",
    path,
  );
}

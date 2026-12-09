// Exercise the same registration, email verification and invitation routes as the website.
import { createHash, randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { parseEnv } from "node:util";
const config =
  process.env.WM_LOCAL_CONFIG ??
  join(homedir(), ".config", "war-machine", "local.env");
const env = parseEnv(await readFile(config, "utf8")),
  origin = new URL(env.APP_URL).origin;
const emails = ["partner.one@example.test", "partner.two@example.test"];
if (
  env.APP_ENV !== "local" ||
  !["localhost", "127.0.0.1"].includes(new URL(origin).hostname) ||
  env.GMAIL_USER ||
  process.env.GMAIL_USER ||
  env.SIGNUPS_OPEN !== "false" ||
  env.SIGNUP_EMAILS !== emails.join(",")
)
  throw new Error(
    "Use a local demo configuration created with npm run local:init -- --demo.",
  );
const dir = dirname(config),
  credentials = join(dir, "demo-logins.json");
try {
  await writeFile(
    credentials,
    JSON.stringify(
      emails.map((email) => ({
        email,
        password: randomBytes(18).toString("base64url"),
      })),
      null,
      2,
    ),
    { flag: "wx", mode: 0o600 },
  );
} catch (e) {
  if (e.code !== "EEXIST") throw e;
}
const people = JSON.parse(await readFile(credentials, "utf8"));
async function request(path, { body, cookie, method } = {}) {
  const send = () =>
    fetch(origin + path, {
      method: method ?? (body ? "POST" : "GET"),
      redirect: "manual",
      headers: {
        Origin: origin,
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  let res = await send();
  if (res.status === 429) {
    const delay = Number(res.headers.get("retry-after") || 60);
    await new Promise((r) =>
      setTimeout(
        r,
        (Math.min(65, Math.max(1, Number.isFinite(delay) ? delay : 60)) + 1) *
          1000,
      ),
    );
    res = await send();
  }
  return res;
}
async function api(cookie, path, body, method) {
  const res = await request("/api/v1/" + path, { cookie, body, method });
  if (!res.ok)
    throw new Error("Local setup failed at " + path + " (" + res.status + ")");
  return res.json();
}
async function account(index) {
  const { email, password } = people[index];
  if (email !== emails[index])
    throw new Error(
      "Demo identity differs from the expected synthetic account.",
    );
  const credentials = { email, password },
    name = index ? "Demo Partner Two" : "Demo Partner One";
  let login = await request("/api/auth/sign-in/email", { body: credentials });
  if (!login.ok) {
    const signup = await request("/api/auth/sign-up/email", {
      body: { ...credentials, name },
    });
    if (!signup.ok && signup.status !== 422)
      throw new Error("Demo sign-up failed (" + signup.status + ")");
    const key = createHash("sha256").update(email).digest("hex"),
      mail = await readFile(join(dir, "mail", key), "utf8");
    const link = new URL(mail.match(/https?:\/\/[^\s]+/)?.[0] ?? "about:blank");
    if (link.origin !== origin || link.pathname !== "/api/auth/verify-email")
      throw new Error("Local email verification is pending.");
    const verify = await request(link.pathname + link.search);
    if (verify.status >= 400) throw new Error("Local verification failed.");
    login = verify.headers
      .getSetCookie()
      .some((c) => c.includes("session_token="))
      ? verify
      : await request("/api/auth/sign-in/email", { body: credentials });
  }
  if (
    !login.ok &&
    !(
      login.status >= 300 &&
      login.status < 400 &&
      login.headers.getSetCookie().length
    )
  )
    throw new Error(
      "Local sign-in failed for " + email + " (" + login.status + ")",
    );
  const cookie = login.headers
    .getSetCookie()
    .map((s) => s.split(";")[0])
    .join("; ");
  if (!(await api(cookie, "me")).profile)
    await api(cookie, "onboarding", {
      name,
      username: index ? "demo_partner_two" : "demo_partner_one",
      phone: index ? "+12025550102" : "+12025550101",
      currency: "INR",
      timeZone: "Asia/Kolkata",
      accept: true,
    });
  return cookie;
}
const first = await account(0),
  second = await account(1),
  label = "Local test partnership";
const home = await api(first, "home"),
  found = home.books.find((b) => b.name === label && b.kind === "partnership");
const book =
  found ??
  (await api(first, "books", {
    name: label,
    currency: "INR",
    timeZone: "Asia/Kolkata",
  }));
const partner = await api(second, "home");
if (!partner.books.some((b) => b.id === book.id)) {
  const invite =
    partner.invites.find((i) => i.bookName === label) ??
    (await api(first, "books/" + book.id + "/invitations", {
      kind: "member",
      email: emails[1],
    }));
  await api(second, "invitations/accept", { id: invite.id });
}
for (const cookie of [first, second]) {
  const result = await api(cookie, "books/" + book.id + "/workspace");
  if (result.members.length !== 2 || !result.book.writable)
    throw new Error("Demo partnership verification failed.");
}
console.log(
  "Two verified demo accounts can access " +
    label +
    ". Sign-in details are in " +
    credentials +
    ".",
);

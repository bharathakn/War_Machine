# 04 — Tech Stack

Versions were current on 22 November 2026. Pin exact versions and commit the lockfile.

## 1. Runtime and language

| Tool | Version | Why |
|---|---|---|
| Node.js | 24 LTS | Long-term support, supported by Vercel |
| TypeScript | **6.0.3** | Not 7.0 yet: 7.0 ships without the JavaScript API that development tools need |
| npm | 11 | Already installed, no extra tool |
| PostgreSQL | 18 | Neon's default. Provides time-ordered `uuidv7()` |

## 2. Application

| Library | Version | Job |
|---|---|---|
| next | 16.4.6 | Screens, server and API |
| react, react-dom | 19.3.1 | UI |
| zod | 4.6.7 | Validates every input at the boundary |
| react-hook-form | 7.92.0 | Forms |
| server-only | 0.0.1 | Fails the build if server code reaches the browser |

## 3. Data

| Library | Version | Job |
|---|---|---|
| pg | 8.23.1 | Postgres driver. Standard TCP with pooling |
| @vercel/functions | 3.11.3 | `attachDatabasePool` closes idle connections safely |
| kysely | 0.29.9 | Typed SQL |
| kysely-codegen (dev) | 0.20.0 | Generates types from the real schema |
| node-pg-migrate (dev) | 9.0.0 | Runs numbered SQL migrations |

## 4. Accounts

| Library | Version | Job |
|---|---|---|
| better-auth | 1.7.27 | Email and password, Google, sessions |
| libphonenumber-js | 1.13.17 | Normalises phone numbers without verifying them |

## 5. Look and feel

| Library | Version | Job |
|---|---|---|
| tailwindcss, @tailwindcss/postcss | 4.3.5 | Styling from design tokens |
| radix-ui | 1.8.1 | Accessible dialogs, sheets, tabs, menus |
| get-nonce | 1.0.1 | Gives Radix sheets the CSP nonce. Without it the security header breaks them |
| lucide-react | 1.77.0 | Icons |
| Noto Sans, Roboto Slab | Files in the repository | Text with ₹, and banknote-style headings |

There is no chart library. The few bars and meters are CSS and SVG, which keeps phones fast.

## 6. Files, messages and documents

| Library | Version | Job |
|---|---|---|
| aws4fetch | 1.0.20 | Small S3 client for Neon storage |
| sharp | 0.35.5 | Re-encodes and shrinks images, removing metadata |
| nodemailer | 10.6.1 | Gmail SMTP |
| web-push | 4.0.0 | Push notifications. Use named imports: the default import fails the build |
| pdf-lib, @pdf-lib/fontkit | 1.17.1, 1.1.1 | Agreement PDF with an embedded ₹ font |
| qrcode | 1.5.4 | Invite QR codes |
| papaparse | 5.7.1 | CSV |
| read-excel-file | 9.3.20 | Reads .xlsx |
| write-excel-file | 4.1.1 | Writes .xlsx |
| fflate | 0.8.3 | Zips exports |

The AI uses plain `fetch` behind an adapter, so no provider SDK is needed.

## 7. Quality tools (development only)

| Tool | Version | Job |
|---|---|---|
| @biomejs/biome | 2.6.8 | Lint and format |
| dependency-cruiser | 18.8.0 | Enforces module boundaries |
| vitest | 5.1.1 | Unit and integration tests |
| fast-check | 4.11.0 | Tries thousands of random money cases |
| @playwright/test | 1.65.1 | Browser tests at phone sizes |
| Postgres in Docker | 18 | Local and CI database |
| age | Latest stable | Backup encryption |

Biome replaces ESLint because ESLint 9 is end-of-life and the React plugin used by Next's ESLint preset does not yet support ESLint 10.

## 8. What was verified during planning

| Check | Result |
|---|---|
| Install of the chosen set | Success, 0 known vulnerabilities in runtime packages that day |
| `next build` importing database, auth, sharp, push, PDF, storage and email | Success |
| Type check on TypeScript 6.0.3 | Success |
| Boundary tool on TypeScript 6 | Works |
| Better Auth as a restricted database role | Works: verification, sessions, device list, sign-out everywhere, rate limit, origin refusal |
| PDF containing "₹1,20,000.00" | Renders correctly, about 6 KB with a subset font |
| Schema on Postgres 18 as a non-superuser | Applies cleanly |
| node-pg-migrate with the plain SQL files | Works |
| kysely-codegen, generate and verify | Works |
| PgBouncer transaction mode, 80 clients on 2 connections | 1,200 transactions, 0 wrong identities, 0 leaks |
| Planned CSP in real Chrome with a Radix sheet | 0 violations with `get-nonce`, 1 without |
| Google linking with a simulated Google | Takeover refused, verified linking works |

Not verified, because they need your accounts: a real deploy to Vercel and Neon, Neon storage, real Google sign-in, Gmail delivery, push on real phones and live Groq calls.

## 9. Upgrade policy

| Kind | When |
|---|---|
| Security fix in Better Auth, Next.js, pg, sharp or nodemailer | Within 48 hours |
| Patch | Monthly, full test suite |
| Minor | Quarterly |
| Major | Planned, on its own branch, with a release rehearsal |
| Postgres major | Only after restoring a backup into the new version and comparing fingerprints |

## 10. Deliberately not used

Prisma, Drizzle, Redis, a queue service, GraphQL, tRPC, a client state library, a chart library, analytics trackers, error-tracking SaaS, and any client-side database SDK. Each adds a dependency, cost or privacy exposure this product doesn't need yet.

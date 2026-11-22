# 05 — Project Structure

One application, one `package.json`, clear walls inside.

## 1. Folders

```text
war_machine/
├── PLANNING.md                     product plan
├── docs/technical/                 these documents
├── archive/                        old plan versions
├── package.json  package-lock.json  .nvmrc
├── next.config.ts  vercel.json  biome.json  .dependency-cruiser.cjs
├── docker-compose.yml              local Postgres 18 only
├── .env.example                    names only, never values
├── .github/workflows/
│   ├── ci.yml                      tests on every push
│   ├── release.yml                 the only route to production
│   ├── backup.yml                  nightly
│   ├── restore-drill.yml           monthly
│   └── watch.yml                   daily health, weekly limit reminder
├── db/
│   ├── bootstrap/00_roles.sql      run once per database
│   ├── migrations/                 numbered, never edited after use
│   └── scripts/mask.sql            test copies only
├── public/
│   ├── icons/                      app icons
│   ├── patterns/                   original note-style SVG patterns
│   └── sw.js                       push and offline screen only
├── src/
│   ├── proxy.ts                    security headers and CSP nonce
│   ├── app/
│   │   ├── (public)/               intro, sign-in, privacy, terms, invite
│   │   ├── (onboarding)/welcome/
│   │   ├── (app)/                  signed-in screens
│   │   │   ├── home/
│   │   │   ├── partnerships/[bookId]/
│   │   │   ├── personal/
│   │   │   ├── loans/
│   │   │   ├── deals/
│   │   │   ├── add/
│   │   │   ├── notifications/
│   │   │   └── me/
│   │   ├── api/auth/[...all]/route.ts
│   │   ├── api/v1/                 the product API
│   │   ├── api/jobs/               scheduled entry points
│   │   ├── api/health/route.ts     no database access
│   │   └── manifest.ts
│   ├── domain/                     PURE
│   │   ├── money/                  minor units, rounding, allocate, format
│   │   ├── dates/                  book dates, month arithmetic
│   │   ├── ledger/                 accounts, lines, recipes, invariants
│   │   ├── investments/            values, withdrawals
│   │   ├── loans/                  schedule, due state, sharing
│   │   ├── deals/                  outcome, settlement
│   │   ├── profit/                 amount, methods, units
│   │   ├── workflow/               which action needs which approval
│   │   ├── checking/
│   │   ├── imports/
│   │   ├── assistant/              parser, slots, validator
│   │   └── commands/               one folder per command: schema and derive
│   ├── contracts/                  API request and response schemas
│   ├── server/                     SERVER ONLY
│   │   ├── config.ts               validates environment at start
│   │   ├── db/                     pools, withUser, generated types, error mapping
│   │   ├── auth/
│   │   ├── commands/               pipeline and one fact loader per command
│   │   ├── services/               accounts, books, loans, deals, splits …
│   │   ├── queries/                one file per screen read
│   │   ├── adapters/               files, email, push, ai
│   │   ├── jobs/
│   │   └── security/               rate limits, hashing, origin check
│   └── ui/
│       ├── tokens.css
│       ├── primitives/
│       ├── components/
│       └── copy/                   all user-facing wording
├── scripts/
│   ├── release/                    watermarks, fingerprints
│   ├── backup/
│   └── operator/                   logged access tools
└── tests/
    ├── domain/  database/  api/  e2e/  fixtures/
```

## 2. Import rules, enforced in CI

| From | May import | Must not import |
|---|---|---|
| `domain` | `domain`, zod | next, react, pg, `server`, `ui`, Node I/O |
| `contracts` | `domain` types, zod | `server`, `ui` |
| `server` | `domain`, `contracts` | `ui` |
| `ui` | `contracts`, display helpers in `domain/money` and `domain/dates` | `server`, other domain modules, pg |
| `app` pages | `ui`, `server/queries` | pg, adapters |
| `app/api` | `contracts`, `server` | pg, adapters |
| Any file in `server` | Starts with `import 'server-only'` | |

## 3. The only database doors

```ts
withUser(userId, fn)   // wm_app  : transaction + set_config('app.user_id', …, true)
withJob(name, fn)      // wm_jobs : scheduled work only
authPool               // wm_auth : given only to Better Auth
```

A raw pool is never exported. Migrations and operator scripts use the owner connection and never ship in the website.

## 4. Naming

| Thing | Style | Example |
|---|---|---|
| Table, column | snake_case, plural tables | `loan_events.occurred_on` |
| Money column | Ends `_minor` | `principal_minor` |
| Timestamp / date | Ends `_at` / `_on` | `created_at`, `due_on` |
| JSON field | camelCase | `amountMinor` |
| Command | `area.verb` | `loan.record_payment` |
| Error | UPPER_SNAKE | `PURPOSE_INSUFFICIENT` |
| File | kebab-case | `record-payment.ts` |
| React component | PascalCase | `MoneyCard` |
| Test | Same name plus `.test.ts` | `allocate.test.ts` |

## 5. Code rules

- No `number` for money. A `Minor` branded type and review both enforce it.
- No `Date` for business dates. Use `YYYY-MM-DD` strings with the book's time zone.
- No user-facing sentence inside domain code. Return a code, and put the words in `ui/copy`.
- No `select *` in an endpoint response.
- No money, names, email, phone, UPI IDs or message text in logs.
- A file over about 300 lines is a sign it should be split.
- A formula change needs a new algorithm version and test vectors.

## 6. Environment variables

| Name | Used by | Secret | Notes |
|---|---|---|---|
| `APP_URL` | Server | No | Production address |
| `APP_ENV` | Server | No | local, staging, production |
| `DATABASE_URL` | Server | Yes | `wm_app`, pooled |
| `AUTH_DATABASE_URL` | Server | Yes | `wm_auth`, pooled |
| `JOBS_DATABASE_URL` | Server | Yes | `wm_jobs`, pooled |
| `BETTER_AUTH_SECRET` | Server | Yes | 32+ random bytes |
| `BETTER_AUTH_URL` | Server | No | Same as `APP_URL` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Server | Yes | |
| `HMAC_SECRET` | Server | Yes | Agreement codes and rate-limit keys |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET` | Server | No | |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Server | Yes | Scoped to storage |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | Server | Yes | Dedicated account |
| `VAPID_PUBLIC_KEY` | Server, sent to browser | No | |
| `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Server | Yes | |
| `GROQ_API_KEY` | Server | Yes | |
| `AI_MODEL`, `AI_FALLBACK_MODEL` | Server | No | |
| `AI_USER_DAILY_LIMIT`, `AI_SITE_DAILY_LIMIT` | Server | No | 15 and 130 |
| `EMAIL_DAILY_LIMIT` | Server | No | 450 |
| `CRON_SECRET` | Server | Yes | |
| `SIGNUPS_OPEN` | Server | No | Emergency switch |
| `OPERATOR_EMAIL` | Server | Yes | Receives job and integrity alerts |
| `OWNER_DATABASE_URL` | CI and operator only | Yes | Direct connection. **Never in Vercel** |
| `STORAGE_BACKUP_KEY_ID`, `STORAGE_BACKUP_SECRET` | CI | Yes | Read-only |
| `BACKUP_AGE_RECIPIENT` | CI | No | Public key. The private key stays with the owner |
| `BACKUP_REPO_TOKEN` | CI | Yes | Expiring, one repository |
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | CI | Yes | |
| `NEON_API_KEY`, `NEON_PROJECT_ID` | CI | Yes | Rehearsal branches |

No variable starts with `NEXT_PUBLIC_`.

## 7. This computer

The project is on an `fuseblk` mount, which was tested:

| Behaviour | Result | What to do |
|---|---|---|
| Symlinks (needed by npm) | Work | Nothing |
| Case-sensitive names | Work | Nothing |
| `chmod` | **Ignored: every file is 777** | Keep secrets outside this drive, for example `~/.config/war-machine/` with mode 600 |
| Git file modes | Would show false changes | `git config core.fileMode false` |
| Speed with many small files | Slower than the Linux drive | If builds feel slow, clone under the home directory |
| Space in the folder path | `FUND TRACKER` | Quote paths in every script |

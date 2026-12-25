# Local operation, verification and recovery

[Handbook](README.md) · [Current boundaries](changes.md)

## Before starting

Confirm the selected branch with `git branch --show-current` and inspect `git status --short`. Use a local Codex checkout, Node.js 24, npm and Docker with Compose. Check the configured database, working directory and running preview first. A browser showing the correct name or port is insufficient to identify the build.

**Existing machine warning.** The last check found a port 3000 preview serving a different build and its local database already had migration 39. Codex ends at 38. The initializer applies pending migrations and cannot downgrade the database. Changing the web bundle alone would leave a mixed environment. Keep that database intact. Use a separate clean test environment for this baseline. Changing only the environment file does not guarantee a separate database volume. Never remove a migration row or wipe a volume to make versions match.

## First run in a clean local environment

From the repository root, follow [the local runner](../../scripts/local.mjs). The following assumes a clean, isolated Docker environment with the default ports free.

```sh
npm ci
npm run local:init -- --demo
npm run build
npm run local:preview
```

With the preview running, in another terminal in the same checkout run `npm run local:demo`. The [demo script](../../scripts/local-demo.mjs) creates two fictional verified logins and a shared test partnership. Read their generated credentials privately from `~/.config/war-machine/demo-logins.json`. Open [local sign-in](http://localhost:3000/sign-in) in separate browser profiles. Follow [the practice session](practice.md).

* `local:init` preserves existing settings, starts the database, bootstraps roles where needed and runs migrations. Default PostgreSQL port is 54329 on loopback. Check [Compose](../../docker-compose.yml).
* `local:start` starts development mode. `local:preview` serves an existing production build. Both initialise the database. Run the build again after source changes for preview. Avoid rebuilding over an active server using the same output directory.
* `npm run local:mail -- person@example.test` reads the local inbox for that address. Keep links private. Use the configured hostname consistently to avoid origin or session mismatches.
* Default settings are in `~/.config/war-machine/local.env`. The runner supports WM_LOCAL_CONFIG. Use SIGNUPS_OPEN=false and the intended SIGNUP_EMAILS for closed registration. The demo flag does not replace existing settings. No real provider signup is required for the clean local demo.

## Configuration map

Use [the template](../../.env.example) for **names only**. Never commit configured values.

| Group | Purpose |
|---|---|
| APP_URL, APP_ENV, SIGNUPS_OPEN, SIGNUP_EMAILS | Trusted app origin, local mode and registration boundaries. |
| DATABASE_URL, AUTH_DATABASE_URL, JOBS_DATABASE_URL | Runtime connections for wm_app, wm_auth and wm_jobs. OWNER_DATABASE_URL is for migrations. |
| BETTER_AUTH_SECRET, HMAC_SECRET, CRON_SECRET | Separate authentication, signing and job authorisation secrets. |
| GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET | Optional external sign-in configuration. |
| GMAIL_USER, GMAIL_APP_PASSWORD, OPERATOR_EMAIL | SMTP and operator notifications. Local loopback mode can use the local mailbox. |
| WM_LOCAL_FILES_DIR or S3_ENDPOINT, S3_REGION, S3_BUCKET and S3 credentials | Local file directory or configured object storage. |
| VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT | Web push sender configuration. |

## Which checks to run

| Command | Evidence and prerequisites |
|---|---|
| `npm run check` | Migration shape checks and TypeScript without emit. |
| `npm test` | Money engine and domain tests covering currencies, IPO banks, corrections, review, spreadsheets and record behaviour. |
| `npm run test:db` | Worked story, database paths and differential replay against a disposable PostgreSQL 18 cluster. |
| `npm run build` | Next production compilation and type checking. |
| `npm run test:e2e` | Starts a separate server on port 3196 by default. Requires a built app, disposable DB and Playwright Chromium or WM_TEST_CHROME. |
| `npm run test:recovery` | Separate restore exercise. Read [the harness](../../tests/database/recovery.mjs) and its tool requirements before running. |
| `npm run check:staging` | Check a deliberately configured staging environment only. Local checks alone do not test remote services. |

For DB and browser suites use WM_TEST_ADMIN_URL pointing to a **throwaway loopback** PostgreSQL 18 instance. [The harness](../../tests/database/migrate.mjs) creates databases and sets test roles. Never point it at ongoing books. See [CI](../../.github/workflows/ci.yml) for dependency and browser setup. The browser suite uses several users and may wait 61 seconds on rate limiting. Record the command, date and result, including failures and skipped checks.

## Scheduled work and recovery

[Deployment configuration](../../vercel.json) names morning at 03:30 UTC and sweep at 11:30 UTC. The [job service](../../src/server/jobs.ts) authorises the caller, uses a lock, records runs and handles queued notifications and pending object deletion. Morning adds scheduled work. A local web process does not provide a hosted scheduler.

[Backup workflow](../../.github/workflows/backup.yml) and [backup scripts](../../scripts/backup/) describe scheduled encrypted backups, full and incremental records, indexing, publishing and restoration. Workflow configuration alone gives no evidence that remote copies exist. Preserve both database records and attachment objects. Keep decryption material separately and privately. Before a consequential upgrade, verify a restorable backup, rehearse on an isolated target, compare financial totals, fingerprints and sample receipts, then review the migration plan. Do not restore over a working book as a test.

For any future release, explicitly decide hosting, database, sender, object storage, job scheduling, recovery ownership and access. Verify current costs and terms then. [Historical engineering notes](../handoff/ENGINEERING.md) provide additional rehearsal context. No deployment is part of this handbook.

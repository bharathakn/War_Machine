# War Machine

War Machine keeps a personal ledger for each person and a shared partnership book. In the two-person configuration, registration accepts only the two email addresses you configure. Each person verifies their own address. The partnership administrator must still invite the other person to the shared book.

## Run privately on your computer

Install Node.js 24 and Docker with Compose, then run the following in this checkout.

```sh
npm ci
npm run local:init
```

The local initializer starts PostgreSQL 18 on loopback, generates the three restricted database credentials and applies the migrations. Open `~/.config/war-machine/local.env` and set `SIGNUP_EMAILS` to your two comma-separated addresses. Leave `SIGNUPS_OPEN=false`. Run `npm run local:start` and open `http://localhost:3000`. Local verification links appear in the server terminal. In staging and production they go through the configured mailbox. Run the initializer again after adding migrations. The local launcher binds to the current computer only.

Create your personal accounts, then create one partnership and invite the second verified address. Choose the first date after the previous profit settlement. Enter the assets and liabilities actually carried forward, followed by each partner’s net contributed capital. Enter withdrawn-and-recontributed profit once as capital. Enter remaining investment cost and current value separately. Both partners review the resulting opening difference before treating the figures as official.

## Build phases

The existing product plan is the scope of the build. These are recommended development models for the two subscriptions. Deterministic book calculations always execute in the application. The optional hosted language assistant uses the separately configured Groq key. [Product plan](PLANNING.md) · [Technical specifications](docs/technical/README.md) · [OpenAI model guide](https://developers.openai.com/api/docs/guides/model-selection) · [Claude Code model guide](https://code.claude.com/docs/en/model-config)

| Phase | Codex | Claude Code | Evidence needed to finish |
|---|---|---|---|
| 0 · Provider rehearsal | GPT-6.2 Sol, medium | Sonnet | Verified staging email and Google callback, private bucket write/read, database sleep and wake, observed free-tier limits |
| 1A · Database, ledger and recovery | GPT-6.2 Astra, high | Opus | Balanced postings, concurrent retries, private books, restored fingerprints and successful masked rehearsal |
| 1B · Forms, access and membership | GPT-6.2 Sol, medium | Sonnet | Two people complete account setup, invite, approval and history on mobile |
| 2 · Loans and joint IPOs | GPT-6.2 Astra, high | Opus | Borrower, co-funder and deal-side journeys all match the worked examples through the website |
| 3 · Profit, statements and spreadsheets | GPT-6.2 Astra, high | Opus | Five split methods reconcile to the paise, imports survive retries and exports match the ledger |
| 4 · English assistant | GPT-6.2 Sol, high | Sonnet | Consent, masked provider requests, ambiguity, provider refusal and quota fallback verified |
| 5 · Borrower and counterparty sharing | GPT-6.2 Astra, high | Opus | Scoped projections, agreement evidence, disputes and linked drafts verified from both sides |
| 6 · Installation and release | GPT-6.2 Sol for UI, Astra for release review | Sonnet for UI, Opus for recovery | Phone install, staging acceptance, an independent backup restore and your release approval |

## What the account owners prepare

1. **Access and opening records.** Pick the two verified sign-in addresses, the partnership name, currency, time zone, opening date and the split-date balances. Keep an original statement or agreed worksheet for comparison. Statements, broker API keys and historical transaction imports are optional.
2. **Staging infrastructure.** Use your GitHub account to create private application and backup repositories and initialise their default branches. Create your Vercel and Neon projects and choose the planned Singapore region. Confirm that the providers accept the intended use on their free plans. Use a fixed staging URL and separate staging credentials. Check any account-specific quota or payment-card prompt before enrolling.
3. **Database and files.** Supply the direct Neon owner connection to the migration and backup environment. Bootstrap roles using `db/bootstrap/00_roles.sql`, then run `npm run migrate` with `OWNER_DATABASE_URL`. Give the app pooled connections for `wm_app`, `wm_auth` and `wm_jobs`. Create a private S3-compatible bucket with an application credential and a separate read-only backup credential.
4. **Sign-in and delivery.** Enable two-step verification on the Gmail sender and create an app password. Create a Google OAuth web client and register each environment’s exact `/api/auth/callback/google` URL. Supply the client ID, secret and sender settings through the hosting secret manager. The two account owners must each click their own verification link.
5. **Application secrets.** Set the canonical HTTPS URL, environment, long independent auth, agreement-HMAC and cron secrets. Generate separate VAPID keys for each environment if enabling push. Add a Groq API key only if you want remote English interpretation. The local parser and forms work without that key. Use the names in the environment template. [Environment variables](.env.example)
6. **Recovery ownership.** Generate an age identity on your own device. Keep two offline copies of the private identity. Configure only its public recipient for the backup job. Keep a monthly encrypted backup yourself and use your private identity for the quarterly restore drill.
7. **Release.** You and your partner verify the masked rehearsal, compare the candidate opening balances to your records and decide when to make the private deployment official. Staging must demonstrate real email delivery, provider quotas, recovery and access from both devices. Enter passwords and private keys directly in the relevant secret managers.

## Verification

`npm run check`, `npm test` and `npm run build` run the compiler, money-engine checks and production build. For integration tests use a **separate disposable local PostgreSQL 18 cluster** and set `WM_TEST_ADMIN_URL` for that cluster. The database test harness creates synthetic databases and restricted test roles. Run `npm run test:db`, install Playwright Chromium, then run `npm run test:e2e`. Set `WM_TEST_CHROME` if using an installed Chrome executable. The end-to-end tests create their own synthetic accounts.

`npm run test:recovery` additionally requires age, age-keygen and matching PostgreSQL 18 clients. On Linux, `WM_PG_CLIENT_IMAGE=postgres:18` runs the clients via Docker. The rehearsal encrypts a synthetic database, checks the checksum, decrypts it and checks its ledger after masking. For an operator-run backup, set `OWNER_DATABASE_URL`, `WM_RESTORE_DATABASE_URL` (empty local scratch database with the restricted roles present), `WM_BACKUP_OUTPUT` and `BACKUP_AGE_RECIPIENT` before running `node scripts/backup/nightly.mjs`. Set `STORAGE_BACKUP_KEY_ID` and `STORAGE_BACKUP_SECRET` for books with uploaded files.

The nightly GitHub workflow runs once the repository variable `BACKUPS_ENABLED` is set to `true`. Configure the `backup` environment, its direct database URL secret `BACKUP_DATABASE_URL`, read-only object-storage credentials and a contents-write `BACKUP_REPO_TOKEN` restricted to your separate private backup repository. Set `BACKUP_REPOSITORY` and the public `BACKUP_AGE_RECIPIENT`. Run it manually on staging first and confirm you can decrypt the uploaded artifact. The workflow retains nightly releases for 14 days and Sunday releases for 12 weeks. It currently takes a full backup on every run. The larger-volume incremental tier still requires implementation before transfer costs approach the planned threshold. [Backup workflow](.github/workflows/backup.yml)


For a candidate migration, restore the encrypted set to a fresh local scratch database named `rehearsal`. Set `WM_RESTORE_DATABASE_URL` to that copy and run `node scripts/rehearse-release.mjs /path/to/manifest.json`. The rehearsal compares the source watermarks, masks the restored records, applies the candidate migrations and checks the same watermarks again. For production, take a fresh pre-release backup and capture watermarks with `node scripts/backup/ledger.mjs capture /private/path/watermarks.json`. Run the migration against the release branch and then use the same script with `verify` and the captured file. Keep the original branch available for rollback.

Once the staging project exists, run `npm run check:staging` with that environment’s restricted credentials. It checks live database roles, unsigned access, indexing headers, SMTP authentication, bucket privacy and the configured Groq models. It creates and removes one random staging object. Human acceptance still covers delivery to both inboxes, the Google sign-in consent screen, actual push delivery and both partners’ devices.

# War Machine

**[Start with the current handbook](docs/handbook/README.md)** for owner guides, [a practice ledger](docs/handbook/practice.md), [engineering references](docs/handbook/engineering.md) and [documentation maintenance](docs/handbook/maintenance.md). Check the [local database version warning](docs/handbook/operations.md) before using an existing installation.

War Machine keeps a personal ledger for each person and a shared partnership book. In the two-person configuration, registration accepts only the two email addresses you configure. Each person verifies their own address. The partnership administrator must still invite the other person to the shared book.

The [earlier local handoff](docs/handoff/README.md) preserves the original walkthroughs and verification notes. The [change history](docs/handbook/changes.md) explains the current Codex scope.

## Run privately on your computer

Install Node.js 24 and Docker with Compose. For a first test with fictional accounts, run these commands from this checkout.

```sh
npm ci
npm run local:init -- --demo
npm run build
npm run local:preview
```

With the preview running, use a second terminal for `npm run local:demo`. It creates two verified example accounts and a shared book called **Local test partnership**. Open [the local sign-in page](http://localhost:3000/sign-in). The two generated passwords are saved in `~/.config/war-machine/demo-logins.json`. Sign in as one partner in a normal browser window and as the other in a private window. Open **Setup** to choose a test opening date. Enter an opening bank balance and starting capital, then switch to the second partner to vote. The demo creates no financial entries.

For your own addresses, run `npm run local:init` and set `SIGNUP_EMAILS` in `~/.config/war-machine/local.env` to your two comma-separated addresses. Keep `SIGNUPS_OPEN=false`. Run `npm run local:start` for development, or use `npm run local:preview` after building. The database and web server both bind to loopback. The initializer preserves an existing configuration. Both local launch commands start the database and apply pending migrations. A locally generated verification link or agreement code can be read with `npm run local:mail -- your-address@example.org`. The private local inbox is outside this checkout.

Create your personal accounts, then create one partnership and invite the second verified address. Choose the first date after the previous profit settlement. Enter the assets and liabilities actually carried forward, followed by each partner’s net contributed capital. Enter withdrawn-and-recontributed profit once as capital. Enter remaining investment cost and current value separately. Both partners review the resulting opening difference before treating the figures as official.

Open **Dashboard → My books → Personal ledger** to see your partnership capital, personal receivables and linked borrowing by currency. Use the partnership cards and task list to open the relevant book. [Personal Home walkthrough](docs/handoff/ENGINEERING.md#personal-home)

In **Home → Holdings**, create headings, assign new or existing sections, and review their deposits, withdrawals, values and results. [Holdings walkthrough](docs/handoff/ENGINEERING.md#holdings)

In partnership **Home**, compare the combined Cash & Bank balance with savings goals and current-period performance with all-time results. [Dashboard walkthrough](docs/handoff/ENGINEERING.md#partnership-dashboard)

Open **Cash & Bank → Transfer funds** to record a transfer between two accounts. Open an account to access **Add entry**, **Transfer funds** and **Full timeline** above history. Select a transaction type to inspect the entry. **Rearrange** saves the display order for your own login.

Open **Timeline** to filter the book and expand an entry into its individual postings, or trace a valuation to the statement it revised. [Timeline walkthrough](docs/handoff/ENGINEERING.md#timeline)

## Build phases

The existing product plan is the scope of the build. These are recommended development models for the two subscriptions. Deterministic book calculations always execute in the application. [Product plan](PLANNING.md) · [Technical specifications](docs/technical/README.md) · [OpenAI model guide](https://developers.openai.com/api/docs/guides/model-selection) · [Claude Code model guide](https://code.claude.com/docs/en/model-config)

| Phase | Codex | Claude Code | Evidence needed to finish |
|---|---|---|---|
| 0 · Provider rehearsal | GPT-6.2 Sol, medium | Sonnet | Verified staging email and Google callback, private bucket write/read, database sleep and wake, observed free-tier limits |
| 1A · Database, ledger and recovery | GPT-6.2 Astra, high | Opus | Balanced postings, concurrent retries, private books, restored fingerprints and successful masked rehearsal |
| 1B · Forms, access and membership | GPT-6.2 Sol, medium | Sonnet | Two people complete account setup, invite, approval and history on mobile |
| 2 · Loans and joint IPOs | GPT-6.2 Astra, high | Opus | Borrower, co-funder and deal-side journeys all match the worked examples through the website |
| 3 · Profit, statements and spreadsheets | GPT-6.2 Astra, high | Opus | Five split methods reconcile to the paise, imports survive retries and exports match the ledger |
| 5 · Borrower and counterparty sharing | GPT-6.2 Astra, high | Opus | Scoped projections, agreement evidence, disputes and linked drafts verified from both sides |
| 6 · Installation and release | GPT-6.2 Sol for UI, Astra for release review | Sonnet for UI, Opus for recovery | Phone install, staging acceptance, an independent backup restore and your release approval |

## Local build status

The synthetic database and browser suites exercise closed registration, separate personal books, partnership invitations, approved opening capital, all five split methods, co-funded loans, borrower reports, a joint IPO through settlement, and CSV and Excel review. A corrected or restored entry can be corrected again. An owner can move an eligible section between personal and partnership books after a vote. Physical moves carry the recorded quantity and unit. Both partners can see the chosen destination holder before approval. [Custody walkthrough](docs/handoff/ENGINEERING.md#custody-on-physical-asset-moves) Withdrawals, corrections and two-book moves preserve eight decimal places. Reopening a written-off loan preserves recovered cash and reconciles the remaining receivable. The encrypted restore drill covers both database records and receipts.

The local build is available for testing. Under **Joint deals**, open a finalised or settled round to correct the gross sale receipt, sale fee or standalone round charge. Each correction records its effective date, reason and approved outcome revision. Payments already made count toward the revised entitlement. Under **Copies for my books**, a linked side can preview the same IPO in their chosen book, select their own bank and confirm each event in order. A later host revision is offered for separate confirmation. Foreign-currency sections now retain entered amounts and rates on postings and valuations. The local walkthrough covers corrections, bank conversion differences and exports in both currencies. Under **Home → Allocated profit**, each partner can retain or withdraw their share in full or in part. A payout moves cash after approval. [Currency walkthrough](docs/handoff/ENGINEERING.md#native-currency-walkthrough) Hosted email, Google sign-in, object storage, actual phone push and both partners’ device acceptance remain staging checks.

## What the account owners prepare

1. **Access and opening records.** Pick the two verified sign-in addresses, the partnership name, currency, time zone, opening date and the split-date balances. Keep an original statement or agreed worksheet for comparison. Statements, broker API keys and historical transaction imports are optional.
2. **Staging infrastructure.** Use your GitHub account to create private application and backup repositories and initialise their default branches. Create your Vercel and Neon projects and choose the planned Singapore region. Vercel reserves Hobby for personal or non-commercial use. Confirm eligibility for this business-record use before connecting a live deployment. Local testing requires no hosting account. [Vercel terms](https://vercel.com/legal/terms) Use a fixed staging URL and separate staging credentials. Check any account-specific quota or payment-card prompt before enrolling.
3. **Database and files.** Supply the direct Neon owner connection to the migration and backup environment. Bootstrap roles using `db/bootstrap/00_roles.sql`, then run `npm run migrate` with `OWNER_DATABASE_URL`. Give the app pooled connections for `wm_app`, `wm_auth` and `wm_jobs`. Create a private S3-compatible bucket with an application credential and a separate read-only backup credential.
4. **Sign-in and delivery.** Enable two-step verification on the Gmail sender and create an app password. Create a Google OAuth web client and register each environment’s exact `/api/auth/callback/google` URL. Supply the client ID, secret and sender settings through the hosting secret manager. The two account owners must each click their own verification link.
5. **Application secrets.** Set the canonical HTTPS URL, environment, long independent auth, agreement-HMAC and cron secrets. Generate separate VAPID keys for each environment if enabling push. Use the names in the environment template. [Environment variables](.env.example)
6. **Recovery ownership.** Generate an age identity on your own device. Keep two offline copies of the private identity. Configure only its public recipient for the backup job. Keep a monthly encrypted backup yourself and use your private identity for the quarterly restore drill.
7. **Release.** You and your partner verify the masked rehearsal, compare the candidate opening balances to your records and decide when to make the private deployment official. Staging must demonstrate real email delivery, provider quotas, recovery and access from both devices. Enter passwords and private keys directly in the relevant secret managers.

## Verification

`npm run check`, `npm test` and `npm run build` run the compiler, money-engine checks and production build. For integration tests use a **separate disposable local PostgreSQL 18 cluster** and set `WM_TEST_ADMIN_URL` for that cluster. The database test harness creates synthetic databases and restricted test roles. Run `npm run test:db`, install Playwright Chromium, then run `npm run test:e2e`. Set `WM_TEST_CHROME` if using an installed Chrome executable. The end-to-end tests create their own synthetic accounts.

`npm run test:recovery` additionally requires age, age-keygen and matching PostgreSQL 18 clients. On Linux, `WM_PG_CLIENT_IMAGE=postgres:18` runs the clients via Docker. The rehearsal encrypts a synthetic database, checks the checksum, decrypts it and checks its ledger after masking. For an operator-run backup, set `OWNER_DATABASE_URL`, `WM_RESTORE_DATABASE_URL` (empty local scratch database with the restricted roles present), `WM_BACKUP_OUTPUT` and `BACKUP_AGE_RECIPIENT` before running `node scripts/backup/nightly.mjs`. Set `STORAGE_BACKUP_KEY_ID` and `STORAGE_BACKUP_SECRET` for books with uploaded files.

The nightly GitHub workflow runs once the repository variable `BACKUPS_ENABLED` is set to `true`. Configure the `backup` environment, its direct database URL secret `BACKUP_DATABASE_URL`, read-only object-storage credentials and a contents-write `BACKUP_REPO_TOKEN` restricted to your separate private backup repository. Set `BACKUP_REPOSITORY` and the public `BACKUP_AGE_RECIPIENT`. Run it manually on staging first and confirm you can decrypt the uploaded artifact. The workflow retains nightly releases for 14 days and Sunday releases for 12 weeks. A full backup supporting a more recent delta stays for at least 21 days. Up to 40 MB it takes a full database backup nightly. Above 40 MB it normally takes a full backup on Sunday and cumulative deltas on the other nights. Each delta includes changed rows in groups, removals, sequence positions, and files absent from its full baseline. A missing baseline, changed schema or rotated credential starts a fresh full backup. Above 250 MB the job alerts the operator. These thresholds apply to the full database dump before encryption. Actual provider transfer also includes stored files. [Backup workflow](.github/workflows/backup.yml)

To restore, prepare a fresh local PostgreSQL 18 database named `rehearsal` with the restricted roles installed. Set `WM_AGE_IDENTITY` to your offline key file and `WM_RESTORE_DATABASE_URL` to that local database. Place each release’s checksum beside its encrypted bundle. Run `node scripts/backup/restore.mjs latest.tar.age /private/recovery [weekly-full.tar.age]` with the actual filenames. Supply the matching full bundle for a delta. The command checks each object hash, restores the ledger and verifies the watermarks. A full backup round-trips through a scratch database during creation. Nightly deltas import their changed rows into a scratch schema and check them against the verified baseline’s row hashes. The owner can repeat the complete full-plus-delta restore with the offline key. The sealed weekly index contains hashes and uses the backup connection credential separately from the offline key.

For a candidate migration, restore the encrypted set to a fresh local scratch database named `rehearsal`. Set `WM_RESTORE_DATABASE_URL` to that copy and run `node scripts/rehearse-release.mjs /path/to/manifest.json`. The rehearsal compares the source watermarks, masks the restored records, applies the candidate migrations and checks the same watermarks again. For production, take a fresh pre-release backup and capture watermarks with `node scripts/backup/ledger.mjs capture /private/path/watermarks.json`. Run the migration against the release branch and then use the same script with `verify` and the captured file. Keep the original branch available for rollback.

Once the staging project exists, run `npm run check:staging` with that environment’s restricted credentials. Set `VERCEL_AUTOMATION_BYPASS_SECRET` in the checker environment if you use a protected preview with an automation bypass. It checks the two-person access configuration, live database roles, unsigned access, indexing headers, SMTP authentication and bucket privacy. It creates and removes one random staging object. Human acceptance still covers delivery to both inboxes, the Google sign-in consent screen, actual push delivery and both partners’ devices.

[Local screen and role acceptance review](docs/handoff/LOCAL-ACCEPTANCE.md)

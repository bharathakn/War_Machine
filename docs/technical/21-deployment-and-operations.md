# 21 — Deployment and Operations

## 1. Environments

| | Local | Staging | Rehearsal | Production |
|---|---|---|---|---|
| Website | Laptop | Vercel Preview, protected | none | Vercel Production |
| Database | Postgres 18 in Docker | Neon project 2 | Short-lived branch of production | Neon project 1 |
| Data | Synthetic | Synthetic | Masked copy | Real |
| Files | Local folder adapter | Staging bucket | Not used | Production bucket |
| Email | Printed to the terminal | Only to an allow-list | none | Gmail |
| Push | Local keys | Staging keys | none | Production keys |
| AI | Mock | Groq with low limits | none | Groq |
| Jobs | Run by hand | Run by hand | none | Cron |

Preview deployments never receive production secrets.

## 2. Accounts the owner creates

Every one is free. Turn on two-step verification everywhere and save recovery codes.

| # | Account | Create | Note |
|---|---|---|---|
| 1 | Dedicated Google account | Email sender and OAuth owner | Not a personal inbox |
| 2 | GitHub | Private `war-machine` and private `backups` repositories | |
| 3 | Neon | Production and staging projects | Singapore, Postgres 18 |
| 4 | Vercel Hobby | Project linked to GitHub | Use the same email as Git commits |
| 5 | Google Cloud | OAuth client | No billing needed |
| 6 | Groq | API key | Switch on Zero Data Retention if offered |

Never add a payment card. That makes accidental charges impossible.

## 3. One-time setup

### Neon
1. Create the project in `aws-ap-southeast-1`, Postgres 18.
2. Compute: minimum **0.25**, maximum **0.25**.
3. Create the roles with generated passwords:
   ```bash
   psql "$OWNER_DATABASE_URL" -v ON_ERROR_STOP=1 \
     -v app_password="$A" -v auth_password="$B" -v jobs_password="$C" -f db/bootstrap/00_roles.sql
   ```
4. Run migrations over the **direct** connection:
   ```bash
   DATABASE_URL="$OWNER_DATABASE_URL" npx node-pg-migrate up \
     --migrations-dir db/migrations --migrations-schema migrations --create-migrations-schema
   ```
5. Give Vercel **pooled** connection strings for the three restricted roles only.
6. Create a **private** bucket `wm-files`, a read-write credential for Vercel and a read-only one for backup.

### Google OAuth
1. Consent screen: External, published to production.
2. Scopes: `openid`, `email`, `profile` only.
3. Redirect: `{APP_URL}/api/auth/callback/google`, separately for staging and production. Preview addresses change per deploy and Google needs exact addresses, so Google sign-in is tested only on the fixed `staging` branch address.

### Gmail
1. Two-step verification.
2. Create an app password.
3. Send a test to Gmail, Outlook and Yahoo inboxes and check spam.

### Vercel
1. Node 24. Include the PDF font with `outputFileTracingIncludes`. Add all variables from [05](05-project-structure.md#6-environment-variables).
2. Turn on deployment protection for previews.
3. Configuration:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "regions": ["sin1"],
  "git": { "deploymentEnabled": { "main": false } },
  "crons": [
    { "path": "/api/jobs/morning", "schedule": "30 3 * * *" },
    { "path": "/api/jobs/sweep",   "schedule": "30 11 * * *" }
  ]
}
```

### GitHub
GitHub Free has **no protected branches and no environments for private repositories**, so:
1. Only the owner gets write access. Anyone who can push a workflow could read the repository secrets.
2. Store secrets as repository secrets.
3. `release.yml` refuses any commit that isn't on `main`, and re-runs every check itself instead of trusting an earlier run.
4. Third-party Actions are pinned to a commit SHA.
5. Backup token: fine-grained, one repository, with a calendar reminder before it expires.

### Keys
```bash
openssl rand -base64 32              # auth, HMAC and cron secrets, one each
npx web-push generate-vapid-keys
age-keygen -o ~/.config/war-machine/backup.key   # then move copies offline
```

## 4. Commit author rule

Vercel Hobby deploys private-repository commits only when the author is the account owner.
- Set `git config user.email` to the email on the Vercel account.
- Set `git config core.fileMode false` on this drive.
- Commits made with AI help may carry a co-author line. Vercel announced support for this in 2025, but people reported blocks in 2026. **Test with the first preview.** If it is blocked, leave the co-author line out of commits.

## 5. CI on every push

```text
npm ci
biome check
tsc --noEmit
dependency-cruiser                    boundaries
vitest domain                         formulas and properties
Postgres 18 service → migrate → database tests
migration linter                      no destructive statements
kysely-codegen --verify               types match the schema
API tests
next build
bundle scan                           no secret names or server modules in client files
playwright smoke                      phone viewport
npm audit --omit=dev
```

## 6. Releasing

1. Merge to `main` with green CI. This is a habit, because GitHub Free can't enforce it.
2. Check the preview on a phone.
3. Start `release.yml` by hand with the commit.
4. The pipeline in [20 §5](20-data-safety.md#5-release-pipeline) runs. The deploy step is:
```bash
vercel pull --yes --environment=production
vercel build --prod
vercel deploy --prebuilt --prod
```
5. Smoke test: health, sign-in, dashboard of a synthetic production book, one preview without confirming.
6. Tag the release and add a change note.

## 7. Monitoring without paid tools

| Signal | How | How often |
|---|---|---|
| Site up | GitHub workflow calls `/api/health` | Daily |
| Jobs fresh | The same workflow reads the newest `job_runs` row | Daily |
| Ledger correct | Integrity check in the morning job | Daily |
| Backup | Workflow failure email | Nightly |
| Errors | `error_events` summary through an operator script | Weekly |
| Jobs | `job_runs` | Weekly |
| Limits | Neon, Vercel, GitHub, Groq dashboards | Weekly |
| Email | `service_usage` | Weekly |
| Security updates | Dependabot | Continuous |

The health endpoint doesn't touch the database, and the freshness check wakes it once a day. More frequent monitoring that queried it would spend the compute allowance.

## 8. Weekly checklist

- [ ] Neon: CU-hours, transfer, storage
- [ ] Vercel: CPU, invocations, origin transfer
- [ ] Email and AI counters
- [ ] Integrity clean and jobs green
- [ ] Last backup present
- [ ] Error summary
- [ ] Security alerts

## 9. Runbooks

| Symptom | Likely cause | Do |
|---|---|---|
| Every query fails | CU-hours or transfer exhausted | Check Neon. Maintenance banner. [03 §9](03-free-services-and-limits.md#9-when-free-is-no-longer-enough) |
| Writes fail, reads work | 1 GB reached | Switch off sign-ups and AI, then follow 03 §9. **Never delete ledger rows** |
| First request of the day slow | Database waking | Normal |
| No email | Password changed, so app password revoked, or 500 reached | New app password, or wait |
| Google sign-in error | Redirect mismatch, or unverified local account | Check URI. Ask the user to use Forgot password |
| Everyone rate-limited | IP header setting missing | Restore `x-real-ip` setting |
| Deploy blocked | Commit author | §4 |
| Jobs didn't run | Cron disabled after rollback, or secret changed | Vercel cron settings, then run by hand |
| Integrity problem | Bug or manual edit | Stop releases, branch the database, investigate |
| AI failing | Limit or retired model | Change `AI_MODEL`. Forms keep working |
| Push missing on iPhone | Not installed | User adds it to Home Screen |

## 10. Operator tools

All require `--reason` and write `operator_access` first.

| Script | Shows or does |
|---|---|
| `usage` | Counts, sizes, quota use. No personal data |
| `health` | Integrity, jobs, outbox, errors |
| `user-status --id` | Account state, no money |
| `book-inspect --id` | Read-only totals, for a support request |
| `sessions-revoke --id` | Ends a compromised account's sessions |
| `signups on/off` | Emergency switch |
| `deletion-replay` | After a restore |

There is no script that edits money.

## 11. Standby on Render

If Vercel must be replaced: the same repository runs with `npm run build` and `npm start` on a Render Node service. Change `APP_URL`, the OAuth redirect and the email adapter (SMTP is blocked there), and trigger the two jobs from GitHub Actions. Expect the one-minute wake. Data stays in Neon. Never create the database on Render Free.

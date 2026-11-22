# 03 — Free Services and Limits

Checked on **22 November 2026**. Free plans change, so re-check this page before launch and every three months.

Confidence labels:
- **Official**: read on the provider's own page that day
- **Reported**: from secondary sources. Confirm in the account dashboard during setup
- **Measured**: tested during this planning

---

## 1. The answer first

₹0 is realistic for the two original partners and a small public beta. It is **not** unlimited. The limits below are in the order they are likely to be reached:

| Order | Limit | Roughly means | Warning at | When reached |
|---|---|---|---|---|
| 1 | **AI: 200,000 tokens a day per model, whole site** | 100–150 AI drafts a day on the main model, for everyone together | 80% | Forms only until reset |
| 2 | **Database compute: 100 CU-hours a month** | Database awake about 13 hours a day | 70% | **Site is down until the month resets.** Data is safe |
| 3 | **Email: 500 a day** | Around 150 new sign-ups a day, with other mail | 350 | Reminders stop first, sign-in mail last |
| 4 | **Database egress: 5 GB a month** | Shared by queries, files and backups | 70% | Compute suspended until reset |
| 5 | **Server CPU: 4 hours a month** | About 140,000 requests at 100 ms CPU | 70% | Feature paused, up to 30 days |
| 6 | **Database storage: 1 GB** | About 230,000 recorded money actions | 700 MB | New writes fail. Reads and backups work |

**The important one is number 2.** The database sleeps after 5 idle minutes, so a small group uses very little. A public site with visitors around the clock would exhaust it in about 17 days. See §9 before public launch.

---

## 2. Vercel Hobby

| Item | Limit | Confidence |
|---|---|---|
| Use | Personal, non-commercial only | Official |
| Active CPU | 4 hours a month | Official |
| Function invocations | 1,000,000 a month | Official |
| Memory | 360 GB-hours a month | Official |
| Data transfer | 100 GB, origin transfer 10 GB | Official |
| Function duration | 300 seconds | Official |
| Function regions | One. We use `sin1` | Official |
| Cron | 100 per project, each once a day, up to 59 minutes late | Official |
| Runtime logs | 1 hour | Official |
| Deployments | 100 a day | Official |
| Rollback | Previous deployment only | Official |
| When exceeded | Usually wait up to 30 days | Official |
| Collaboration | Private-repository commits must be authored by the account owner | Official |

Consequences:
- Adding payments, ads or any paid feature means leaving Hobby.
- Reports conflict on whether AI co-author lines in commits block Hobby deployments. Test on the first preview ([21](21-deployment-and-operations.md)).
- Vercel calls Cron a legacy feature that will move to "Schedules", which is in beta. Job endpoints do not care what triggers them.

Sources: [Hobby](https://vercel.com/docs/plans/hobby) · [Fair use](https://vercel.com/docs/limits/fair-use-guidelines) · [Cron](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing) · [Regions](https://vercel.com/docs/functions/configuring-functions/region) · [Collaboration](https://vercel.com/docs/deployments/troubleshoot-project-collaboration) · [Rollback](https://vercel.com/docs/instant-rollback)

## 3. Neon Free

| Item | Limit | Confidence |
|---|---|---|
| Projects | 100 (we use 2: production and staging) | Official |
| Database storage | 1 GB per project | Official |
| Compute | 100 CU-hours per project each month | Official |
| Sleep | After 5 idle minutes, cannot be disabled | Official |
| File storage | 5 GB per project, available in Singapore | Official |
| Public network transfer | 5 GB a month, shared by database and files | Official |
| Branches | 10 per project | Official |
| Point-in-time restore | 6 hours, up to 1 GB of changes | Official |
| Manual snapshots | 1 | Official |
| Limits and data | Reaching a limit does not delete data | Official |
| Uptime promise | None | Official |
| Long-inactive accounts | An older copy of the terms allows deletion | Reported |

Consequences:
- Autoscaling minimum and maximum are both **0.25 CU**. At 2 CU the allowance would disappear eight times faster.
- No polling, and the health check never touches the database.
- Because an inactive account could be removed, off-provider backups are mandatory.

Sources: [Plans](https://neon.com/docs/introduction/plans) · [Regions](https://neon.com/docs/introduction/regions) · [Storage](https://neon.com/docs/storage/overview) · [Buckets](https://neon.com/docs/storage/buckets) · [Pooling](https://neon.com/docs/connect/connection-pooling)

## 4. Gmail

| Item | Limit | Confidence |
|---|---|---|
| Sending | 500 a day. Blocked for 1–24 hours when exceeded | Official |
| Access | App password, needs 2-Step Verification | Official |
| Revocation | Changing the Google password revokes the app password | Official |
| From Vercel | Ports 465 and 587 are allowed | Official |
| Automated use | Gmail is designed for people and may throttle | Reported |

We cap ourselves at **450 a day** ([18](18-notifications-and-jobs.md)).

Sources: [Limits](https://support.google.com/mail/answer/22839) · [App passwords](https://support.google.com/accounts/answer/185833) · [SMTP on Vercel](https://vercel.com/kb/guide/serverless-functions-and-smtp)

## 5. Groq Free

| Item | Limit | Confidence |
|---|---|---|
| `openai/gpt-oss-20b` (main) | 30 requests a minute, 1,000 a day, 8,000 tokens a minute, 200,000 a day | Reported, matches the official base table |
| `openai/gpt-oss-120b` (backup) | Same, counted separately | Reported |
| Strict JSON schema | Both models | Official |
| Training on inputs | Not permitted by the agreement | Official |
| Retention | Not retained by default. May log up to 30 days for abuse or reliability | Official |
| Zero Data Retention | A setting. Confirm it is available on the free account | Official, eligibility unclear |
| Location | United States | Official |
| Age | 18 or over | Official |

Sources: [Limits](https://console.groq.com/docs/rate-limits) · [Data](https://console.groq.com/docs/your-data) · [Agreement](https://console.groq.com/docs/legal/services-agreement) · [Structured output](https://console.groq.com/docs/structured-outputs)

## 6. GitHub Free

| Item | Limit | Confidence |
|---|---|---|
| Actions, private repositories | $12 of usage a month, about 2,000 Linux minutes | Official |
| Release assets | Under 2 GiB each, no total limit | Official |
| Actions rules | Work must relate to producing, testing or deploying the project | Official |
| Protected branches in private repositories | **Not on Free** (a Pro feature) | Official |
| Environments and environment secrets in private repositories | **Not on Free** | Official |

Expected use is 500–800 minutes a month.

Sources: [Plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans) · [Environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) · [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) · [Releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)

## 7. Google sign-in

- Free. With only `openid`, `email` and `profile` there is no user cap and no "unverified app" warning.
- Showing the app's name and logo needs brand verification on a domain we own. A `vercel.app` address probably can't be verified, so the address may be shown instead.

Source: [App audience](https://support.google.com/cloud/answer/15549945)

---

## 8. Measured capacity

Method: 10,000 real commands on Postgres 18 with all rules, privacy policies, audit and notifications switched on.

| Measurement | Result |
|---|---|
| Storage per money action, everything included | **3.5 KB** |
| Raw backup transfer per action | **2.7 KB** |
| Write | 4.5 ms median, 5.7 ms at the 95th percentile |
| Dashboard totals: 1,000 / 3,000 / 10,000 entries in one book | 3.1 / 7.2 / 20 ms |
| Timeline page at 10,000 entries | 3.7 ms |
| Units replay at 10,000 entries | 11 ms, but loads about 1.5 MB from the database |
| Full integrity check at 10,000 entries | 0.4 seconds |

Times are database time on a laptop. Neon's smallest compute and the network will be slower.

| Scenario | Actions | Database |
|---|---|---|
| One busy partnership, 10 years at 100 a month | 12,000 | About 45 MB |
| 50 partnerships, 3 years at 100 a month | 180,000 | About 650 MB |
| Safe ceiling | About 230,000 | About 800 MB |

**Backups meet the egress limit before storage does.** A nightly full backup of 100,000 actions would transfer about 8 GB a month, over the 5 GB allowance. [20](20-data-safety.md) changes the backup pattern as the database grows.

## 9. When free is no longer enough

Check the usage dashboards weekly. At 70% of any monthly limit, choose deliberately:

| Option | Cost | Trade-off |
|---|---|---|
| Reduce use: smaller pages, fewer AI messages, pause new sign-ups | ₹0 | Less capable |
| Move the database to Supabase Free | ₹0 | Always-on compute, but 500 MB, pauses when unused, no branches. Its Data API must be switched off |
| Keep public sign-up as a capped beta | ₹0 | Slower growth |
| Pay for the one service that is full | Paid | Needs the owner to change Golden Rule 12 |

Never open several accounts to multiply a free allowance. Providers treat it as abuse and can close all of them.

## 10. Rejected options

| Option | Reason |
|---|---|
| [Render Free](https://render.com/docs/free) database | Deleted after 30 days plus 14 days grace |
| Render Free server | Sleeps, blocks SMTP, documented as not for production |
| [Supabase Free](https://supabase.com/pricing) as primary | Smaller, pauses, no branches. [Indian block in early 2026](https://supabase.com/blog/navigating-regional-network-blocks) |
| Vercel Blob | 1 GB, and access stops for 30 days when exceeded |
| [Gemini free tier](https://aistudio.google.com/docs/terms) | Human review and product improvement on submitted data |
| Cloudflare Workers AI | 10,000 free neurons a day, roughly 300 drafts on a small model. A possible backup, but its data terms and strict-schema support weren't verified |
| [Brevo](https://help.brevo.com/hc/en-us/articles/14925263522578) | Replaces a Gmail sender without an owned domain |
| Resend and similar | Need an owned domain |

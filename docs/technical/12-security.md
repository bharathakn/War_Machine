# 12 — Security

## 1. What is protected, from whom

| Protect | From |
|---|---|
| Balances and history | Members, bugs, attackers, retries, races |
| One book's privacy | Every other user |
| Accounts | Password guessing, takeover, stolen links |
| Personal data | Leaks through search, logs, email, AI, backups |
| Availability on free limits | Abuse that burns quotas |

## 2. Layers

1. **Browser:** strict CSP, secure cookies, no money data cached.
2. **Edge:** Vercel's DDoS protection and up to three firewall rules.
3. **API:** session, origin, schema, rate limit.
4. **Service:** role check, deterministic effects, confirmation.
5. **Database:** restricted roles, row-level security, triggers, constraints.
6. **Recovery:** audit chain, fingerprints, encrypted off-provider backups.

## 3. Database roles

| Role | Used by | Can | Cannot |
|---|---|---|---|
| Owner | Migrations, backup, operator | Everything | Never present in Vercel |
| `wm_app` | User requests | What the person's policies allow | Read passwords or sessions, delete book records, bypass RLS, change schema |
| `wm_auth` | Better Auth | `auth` schema and three narrow functions | Read any money or profile table |
| `wm_jobs` | Scheduled jobs | Read what reminders need, update queues | Write entries, read passwords, bypass RLS |

`wm_app` chooses `app.user_id` for each transaction, so the database trusts the server for **identity**. SQL injection is therefore still serious, and is prevented by parameterised queries only.

## 4. Threats and defences

| Threat | Defence | Tested in planning |
|---|---|:-:|
| Read another partnership | RLS on every table | ✓ every book table, four kinds of outsider |
| Borrower sees lender internals | Field-by-field projection functions | ✓ |
| Identity leaks through pooled connections | Transaction-local setting only | ✓ |
| Forge who recorded something | Database stamps actor, member, time, sequence | ✓ |
| Edit or delete history | No grants, plus triggers that stop even the owner | ✓ |
| Add lines to an old entry | Creating-transaction check | ✓ |
| Unbalanced entry | Commit-time check | ✓ |
| Withdrawal disguised as a transfer | Protected-account check | ✓ |
| Reuse or alter an approval | Closed-command and effect binding | ✓ |
| Skip confirmation | Entry needs a posted command | ✓ |
| Double submit | Command id is the primary key | ✓ |
| Race to overspend a reserve | Book lock and purpose check | ✓ 40 simultaneous attempts |
| Admin removes a dissenter with a stake | Stake rule | ✓ |
| Admin overrides a decline, or approves as the silent person | Database functions | ✓ |
| Join through a forwarded link | Inviter confirmation, expiry, single use | ✓ |
| Self-link as someone's borrower | Link column not writable | ✓ |
| Quiet audit edit | Hash chain | ✓ |
| Create a book whose id equals a person's, to read their history | Separate audit scopes | ✓ |
| Turn profit, income, dues or held money into personal capital | Account lists per entry kind and source check | ✓ |
| Relabel another side's money as free cash | Held-money rule | ✓ |
| Close an approved command without posting it | Effects check at commit | ✓ |
| Sign-in takeover through pre-registration | Better Auth ≥ 1.7.16, local verification | ✓ with a simulated Google |
| Shared rate-limit lockout | `x-real-ip` setting | ✓ |
| Cross-site request | SameSite cookie, exact Origin, JSON only | ✓ for auth |
| Script injection | React escaping, nonce CSP, no raw HTML | CSP ✓, rest in build |
| Malicious upload | Type sniffing, image re-encode, attachment download | Build phase |
| Spreadsheet formula injection | Prefix dangerous cells on export | Build phase |
| Prompt injection | No tools, no data access, validated fields, human confirmation | Build phase |
| Operator misuse | Logged tools and honest disclosure | Procedural only |

## 5. Headers

| Header | Value |
|---|---|
| Content-Security-Policy | See below |
| Strict-Transport-Security | `max-age=63072000; includeSubDomains` |
| X-Content-Type-Options | `nosniff` |
| Referrer-Policy | `strict-origin-when-cross-origin` (`no-referrer` on invite and reset pages) |
| Permissions-Policy | `camera=(), microphone=(), geolocation=(), payment=()` |
| Cross-Origin-Opener-Policy | `same-origin` |
| Cache-Control | `private, no-store` on every page or response with user data |

```text
default-src 'self';
script-src 'self' 'nonce-{random}' 'strict-dynamic';
style-src 'self' 'nonce-{random}'; style-src-attr 'unsafe-inline';
img-src 'self' data: blob:;
font-src 'self';
connect-src 'self';
worker-src 'self';
object-src 'none';
base-uri 'none';
frame-ancestors 'none';
form-action 'self' https://accounts.google.com;
upgrade-insecure-requests
```

`src/proxy.ts` creates the nonce and passes it to the page in `x-nonce`. Two consequences, both tested:
- Pages must render dynamically, so each gets a fresh nonce.
- Radix dialogs inject a style tag. The root client component must call `setNonce(nonce)` from `get-nonce`, or every sheet violates the policy.

Development mode needs a separate, looser policy.

## 6. Cookies and cross-site requests

- `__Secure-` prefix, `HttpOnly`, `Secure`, `SameSite=Lax`, host-only.
- Every change requires an `Origin` exactly equal to `APP_URL` and `content-type: application/json`. File upload is multipart with the same origin rule.
- No change is ever made by GET. An email link opens a page, and the person presses the button.
- No CORS headers.

## 7. Rate limits

| Action | Limit | Key |
|---|---|---|
| Sign-in | 5 a minute | IP and path |
| Sign-up | 5 an hour | IP |
| Verification or reset email | 3 an hour | Email |
| Search | 20 an hour, phone or email 5 | User |
| Invitations | 20 a day | User |
| Invite token check | 20 an hour | IP |
| Agreement code | 3 sends an hour, 5 tries per code | User and agreement |
| Commands | 60 a minute | User |
| Payment reports | 10 a day | User and loan |
| Uploads | 20 an hour | User |
| AI | 5 a minute, 15 a day | User |
| Export | 5 a day | User |

The app's keys are HMACs. The sign-in library's keys contain IP addresses, so the daily job deletes them after a day. If sign-up is abused, add Cloudflare Turnstile (free) through Better Auth's captcha plugin, and allow its origin in the CSP.

## 8. Input and output

- Zod validates every body, parameter and query with unknown fields refused.
- Text has length limits and is always rendered as text.
- `LIKE` patterns are not used in search. Prefix matching uses `starts_with`.
- Redirects accept only internal paths.
- Errors return a code and a request id, never SQL.
- URLs from users are never fetched.

## 9. Secrets

| Rule | Detail |
|---|---|
| Where | Vercel and GitHub environment secrets, plus the owner's password manager |
| Never | Git, chat, screenshots, the project drive (its files are mode 777), client code |
| Separate | Every environment has its own values |
| Rotate | Yearly, and at once after suspicion |
| Backup private key | Two offline copies with the owner. Losing it makes backups unreadable |
| Gmail password change | Revokes the app password. Update Vercel immediately |
| `HMAC_SECRET` rotation | Invalidates outstanding agreement codes and rate counters only |

## 10. Logging

Allowed: request id, route template, status, duration, error code, hashed user id.

Never: amounts, names, emails, phones, UPI IDs, notes, AI text, tokens, cookies, request bodies.

Vercel keeps logs for one hour, so scrubbed errors are also kept in `error_events` for 30 days.

## 11. Operator access

- All inspection uses `scripts/operator/*`. Each asks for a reason (10+ characters) and writes `operator_access` before showing anything.
- The default tools show totals, usage and health without personal details.
- There is no admin page and no special website account.
- The Neon SQL editor and Tables view must not be used to browse user data, because they bypass that log.
- A database owner can technically bypass any log inside that database. The privacy policy must not claim otherwise.
- Operator tools never change money. A wrong entry is corrected by its users.

## 12. Incident steps

1. **Contain:** switch sign-ups off, revoke the affected secret, end sessions, or put up maintenance.
2. **Preserve:** take a Neon branch and a backup before changing anything.
3. **Assess:** integrity check, audit check, compare with the last backup.
4. **Inform:** affected people without delay, and the authorities as India's DPDP Rules and CERT-In directions require. Confirm current duties with a lawyer ([25](25-risks-and-legal-review.md)).
5. **Fix and write it down,** with a regression test.

## 13. Before public launch

- [ ] Every test in [22](22-testing.md) passes
- [ ] Dependency audit clean
- [ ] Cross-user test of every endpoint
- [ ] Real Google linking and takeover test on staging
- [ ] CSP has no violations on every screen
- [ ] Restore from an encrypted backup using the offline key
- [ ] Two-step verification on GitHub, Vercel, Neon, Google, Groq
- [ ] Privacy policy and terms reviewed
- [ ] An independent person has tried to break access control

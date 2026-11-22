# 01 — Decisions

Three kinds of decision are recorded here:
- **A.** Product decisions confirmed by the owner during technical planning
- **B.** Technical decisions
- **C.** Problems found in Product Plan Version 5, and how each is resolved

---

## A. Confirmed by the owner on 22 November 2026

| # | Question | Decision |
|---|---|---|
| A1 | Hosting | **Vercel + Neon.** Render is only a documented standby for the website. |
| A2 | A new contribution | **Counts at once.** Shows "Not yet acknowledged" until the others acknowledge it. A disputed contribution blocks a profit split from finishing. |
| A3 | Removing a member | **Blocked while they have a stake.** The same applies to changing them to viewer. A member with no stake can be removed. |
| A4 | Mobile app | **Installable website (PWA).** Store apps can be wrapped around it later. |

---

## B. Technical decisions

### D-01 Hosting: Vercel and Neon
- **Why:** no sleep screen, server and database in the same city, and Neon states that reaching its limits does not delete data.
- **Rejected, Render:** the free database expires after 30 days and is deleted 14 days later with no backups. Free servers sleep after 15 minutes and take about a minute to wake. SMTP ports are blocked. Render's own documentation says not to use free instances for production.
- **Rejected for now, Supabase:** 500 MB instead of 1 GB, pauses after a week of low activity, no free branches for safe rehearsals, and its domain was blocked by Indian internet providers from 24 February to 3 March 2026. It stays the first fallback for the database because its compute does not have a monthly hour limit.
- **Cost of the choice:** Neon's free compute is limited to about 13 hours awake per day. See [03](03-free-services-and-limits.md).

### D-02 One Next.js application with separate modules inside
- **Why:** one deploy, one language, shared types and no cross-site cookie problems.
- **Protection:** strict module boundaries keep the money engine, server and screens separate ([05](05-project-structure.md)).
- **Rejected:** separate frontend and backend, and microservices. Both add failure points and free-tier usage with no benefit at this size.

### D-03 A versioned HTTP API for every change
- **Why:** the website, a future wrapped app and the AI all use one door.
- **Rejected:** Next.js Server Actions, because only the website could use them.

### D-04 Plain SQL migrations with Kysely for typed queries
- **Why:** the safety rules are Postgres triggers, policies and functions. SQL expresses them exactly and stays readable for years.
- **Rejected:** Prisma and Drizzle as schema owners. They describe tables well and these rules poorly.

### D-05 Double-entry ledger with a fixed internal account list
- **Why:** it is the proven way to make "where did every rupee go" answerable. Users' own sections are dimensions on the lines, so nothing like "Indian Stocks" is hard-coded.
- **Rejected:** one amount column with from and to. It cannot express co-funding, a payment split into principal and interest, or a deal settlement.

### D-06 Money is whole minor units
- Stored as `bigint`, carried as decimal strings in JSON, calculated with JavaScript `BigInt`. Floating point is forbidden for money.

### D-07 Books
- A personal space and a partnership share every table and rule. Privacy becomes one question: "is this person in this book?"

### D-08 Two walls for privacy
- The server checks permission and Postgres checks again with row-level security. The website connects with a role that cannot bypass it.

### D-09 One writer at a time per book
- Each write locks its book first. This removes races, double spending of a reserve and deadlocks. Different books do not wait for each other.

### D-10 Permanent records, corrections by reversal
- Entries and lines cannot be updated or deleted. A reversal carries the original's date, so past totals become correct while both records stay visible.
- A reversal inside a locked period needs all members and flows into the next split. A locked split is never rewritten.

### D-11 Approval binds the exact effects
- The database fingerprints the preview and, at posting, compares the lines with the approved effects. An approval cannot be reused or altered.

### D-12 Better Auth with sessions in our database
- **Why:** free, no user limit, supports both sign-in methods, device list and sign-out everywhere.
- **Condition:** never below 1.7.16, which fixed published account-takeover flaws. Planned version is 1.7.27.

### D-13 Files in private Neon storage, always served through our server
- **Why:** one provider, private by default, and the browser never depends on a storage domain.

### D-14 Email through a dedicated Gmail account
- **Why:** the free email APIs need a domain we own, or replace a Gmail sender address. A domain costs money.
- **Cost of the choice:** 500 emails a day and weaker deliverability. The sender sits behind an adapter so it can be replaced.

### D-15 AI on Groq, behind an adapter
- **Why:** free, strict JSON schemas, and a contract that forbids training on inputs.
- **Rejected, Gemini free tier:** its terms allow human review and product improvement using submitted content, and say not to submit personal or confidential information.
- **Rejected, Claude API:** it has no free tier, which breaks Golden Rule 12. The adapter allows it later if the rule changes.
- **Limit:** the AI never calculates and never writes. It only proposes fields.

### D-16 Web push and an installable website
- **Why:** free on Android and iPhone. On iPhone it works only after "Add to Home Screen" (iOS 16.4 or later).

### D-17 Releases through GitHub Actions only
- **Why:** backup, rehearsal, migration, fingerprint check and deploy must happen in that order. A push to `main` does not deploy production by itself.

### D-18 Singapore for both server and database
- **Why:** Neon has no Indian region. A request makes several database queries, so the server must sit beside the database. Keeping it in Mumbai would multiply the delay.

---

## C. Corrections to Product Plan Version 5

### Errors
| # | Where | Problem | Resolution |
|---|---|---|---|
| C1 | §17.3, units | "Your share = your units ÷ all units" is wrong for sharing **profit**. A adds ₹1,000 and it earns ₹500. B then joins with ₹1,500. Both hold 1,000 units, so that wording gives B ₹250 of profit earned before B joined. | A member's gain = value of their units − their capital. A gets ₹500 and B gets ₹0 ([09](09-profit-and-units.md)). |
| C2 | §30, step 10 | Partner A is the only admin, yet "the admin approves on Partner A's behalf". | Partner B is the one who doesn't respond. Nobody can approve on their own behalf. If the only admin is silent, the request waits. |
| C3 | §25 | "Every access is logged" cannot be guaranteed. Whoever owns a database can use the provider's console. | Operator tools log every access, operators must use only those tools, and the privacy policy does not claim more. |
| C4 | §5.5 vs §19 | Permanent records conflict with deleting personal data. | One exception: the purge of a deleted person's personal book. Shared records remain. Backups expire within 12 weeks. |

### Gaps that could lose money or leak data
| # | Where | Gap | Resolution |
|---|---|---|---|
| C5 | §5.4 | Phone numbers are unverified, so someone could type another person's number and receive their invitation. | Search shows username and photo, and the inviter confirms the person. A detail set to "Only me" is not searchable. No verification label is shown. |
| C6 | §7.4 | Anyone holding an open invite link could join a partnership. | Links work once, expire in 7 days, and need the inviter to confirm who opened them. Invitations to a named user or email need no second step. |
| C7 | §20.3 | Importing old rows **and** entering starting balances counts money twice. | Rows before the start date are reference history and never count. Rows from the start date on become drafts. To rebuild history, choose an earlier start date. |
| C8 | §20.2 | Starting assets may not equal starting contributions. | The gap is shown as "Unexplained difference at start". It is never assumed to be profit. All members classify it, and splits wait until they do. |
| C9 | §13 | "Profit already withdrawn" is unknowable from a withdrawal amount alone. | Each withdrawal says how much was money put in and how much was profit or loss, exactly like a loan payment. |
| C10 | §13 | A deposit made after the last value update would look like a loss. | Current value = last value + money in − money out since then, labelled as an estimate. |
| C11 | §17.3 | Splitting realised and unrealised profit in different reviews could share the same profit twice. | Each split stores the unrealised amount already shared and nets it off ([09](09-profit-and-units.md)). |
| C12 | §11.4 | Another side's money in our bank would look like free cash. | It automatically gets a system purpose, "Held for …". |
| C13 | §12 | A whole-account check could reveal personal money to partners. | Partners see only their book's portion and the result. The whole-account balance is never stored. |
| C14 | §18.2 | A waiting period of zero would defeat approvals. | The minimum is 3 days. A change affects only new requests. A decline can never be overridden. |

### Clarifications
| # | Where | Clarification |
|---|---|---|
| C15 | §18.1 | Every withdrawal needs all members. Reducing or reversing a contribution needs all members. A new contribution follows A2. |
| C16 | §5.3, §5.4 | "Profiles visible to Everyone" becomes one switch, "Public profile", which controls name search. It is off by default. |
| C17 | §11.4 | A purpose can never go below zero in an account. The preview offers to take the rest from free cash. |
| C18 | §22 | Free scheduling makes reminders daily, and they may arrive up to 59 minutes late. |
| C19 | §23 | AI text is processed in the United States. Each user consents first, and known names are replaced before sending. |
| C20 | §5.1 | Without an owned domain, Google's sign-in screen may show the website address instead of "War Machine". |
| C21 | §5.2 | Users confirm they are 18 or over. |
| C22 | §24 | GitHub Free can't lock branches or protect release secrets on private repositories. The release workflow runs every check itself, and only the owner has write access. |

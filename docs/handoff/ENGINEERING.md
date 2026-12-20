# Engineering, local testing and verification

**12 December 2026** · [Build record and screen guide](README.md) · [Next build and owner checklist](NEXT-STEPS.md)

## IPO application accounts

[Migration 36](../../db/migrations/36_partnership_ipo_accounts.sql) links each active book-owned applicant to the local responsible side in each active IPO partnership in the same partnership book. Creation and restoration run the same idempotent query. Personal books, mirrored deals and outside partners are excluded. The original mapping supplies the permission and ordering key. Each application references the mapping for its own deal so bank matching, posting and history stay scoped to that deal.

[IPO browser coverage](../../tests/e2e/ipo-create.mjs) checks reuse in existing and newly created partnerships, creator permissions, edits, deletion, restoration, bank selection and isolation from other books.

## Run a two-partner local review

The demo needs Node.js 24 and Docker with Compose. It runs on the same computer as the browser. The web server binds to loopback on port 3000 and the PostgreSQL 18 container publishes to loopback on port 54329. The database uses a persistent volume, so closing a browser or restarting the preview preserves entries. [Local launcher](../../scripts/local.mjs) · [Database container](../../docker-compose.yml)

1. From the project directory, set up the fictional demo on a fresh installation.

   ~~~sh
   npm ci
   npm run local:init -- --demo
   npm run build
   npm run local:preview
   ~~~

2. Leave the preview running. In a second terminal in the same directory run `npm run local:demo`. On first use it prepares two verified accounts, separate personal books and **Local test partnership**. It is safe to rerun with the same demo configuration. Existing configuration and ledger activity are preserved. If the initializer was already configured for your own addresses, use that configuration or a separate demo installation. [Demo bootstrap](../../scripts/local-demo.mjs)
3. Open the [local sign-in page](http://localhost:3000/sign-in) in a normal and a private window. Use `partner.one@example.test` and `partner.two@example.test`, one per window. Read the generated passwords on your own computer in `~/.config/war-machine/demo-logins.json`. The local environment is in `~/.config/war-machine/local.env`. Both files are created owner-readable/writable. For an email-dependent step, read the local inbox with `npm run local:mail -- partner.one@example.test`, substituting the intended recipient.
4. For an existing build, `npm run local:preview` starts the database, applies pending migrations and serves the built application. After a source change, rebuild first. `npm run local:start` starts the development server. Cloud accounts and real payment details are unnecessary for this review.

### A short review both partners can repeat

Use an **empty test book** for these figures. A previously used book will include its earlier transactions. Record any difference using the [feedback format](NEXT-STEPS.md#bring-your-suggestions-to-the-local-review).

| Who | Action | Expected observation |
|---|---|---|
| Both | Open **Home**, switch between personal and shared books, and find the same shared book in both windows. | Both can see the partnership. Each person’s personal ledger is available to its owner. |
| Partner one | Set an opening date in **Setup**, add a bank section, then enter ₹10,000 opening cash and ₹10,000 opening net capital dated on the opening day. | The bank balance is visible. Opening capital goes to approval, and the preview identifies the member. |
| Partner two, then partner one | Inspect and approve the capital request. Complete posting if prompted, then refresh both windows. | Free cash ₹10,000, contributed capital ₹10,000, opening difference ₹0 and realised profit ₹0. |
| Either writer | Record ₹100 **Other income** into that bank, with a reason, preview and confirm. | Cash ₹10,100, realised profit ₹100 and contributed capital ₹10,000. Both members can find the dated entry in **Timeline**. |
| Both | Review one balance in **Checks**, export the shared book and compare the income entry and current totals. | A matching statement amount on the same date gives a match. The export includes the posting and its component lines. |
| Both | Repeat the action that matters most to you, such as a loan repayment, a bank transfer or a profit split. | Note the screen, expected balance or decision, and what each person actually saw. |

## How a change reaches the ledger

1. The client chooses the current book and supplies a typed command, date, integer minor-unit amounts and relevant record IDs. Physical quantities use decimal strings. The server validates fields, role, book membership and related records. [Command contract](../../src/contracts/commands.ts) · [Parser](../../src/domain/commands/parse.ts)
2. The API opens a database transaction with the acting user’s context. PostgreSQL row-level policies restrict the rows available to the request. The app, authentication service and background jobs have separate restricted roles. Schema changes use a direct owner connection. The local launcher removes owner credentials from the application process. [Database connections](../../src/server/db.ts) · [Role bootstrap](../../db/bootstrap/00_roles.sql)
3. The server derives the proposed postings, valuation or other effects from ledger state. Deterministic calculations use integer amounts and exact allocation. It returns a preview and its hash for review. Form and reviewed imported entries converge on this path. [Money engine](../../src/domain/money/engine.mjs) · [Command service](../../src/server/commands.ts)
4. Confirmation rechecks the preview and relevant state under the book lock. A stale preview requires review. The command ID makes a confirmed retry safe and a different payload cannot reuse that ID. A sensitive action can require approval. A vote is tied to the preview. An administrator can override an outstanding vote after the waiting period with a reason.
5. The transaction records balanced entries, dates and sequence, linked evidence and domain facts as appropriate. Reversals preserve history. The database checks approved monetary effects and, since migration 25, quantities in entries and valuations. A move between personal and partnership books locks and commits the two sides together. [Database rules](../../db/migrations/12_rules.sql) · [Approved quantities](../../db/migrations/25_approved_quantities.sql)

### Posting commands in the form contract

There are 47 commands in the shared contract. The prefix and each suffix below form the exact command ID. For example, `setup` plus `opening_cash` is `setup.opening_cash`. Configuration operations such as creating a section, inviting a partner, submitting proof or voting have dedicated API actions. The two-book `section.move` also has its own preview and approval flow. [Contract and field definitions](../../src/contracts/commands.ts) · [Book API](../../src/server/books.ts)

| Prefix | Supported suffixes |
|---|---|
| `setup` | `opening_cash`, `opening_asset`, `opening_capital`, `opening_hold`, `opening_payable`, `opening_loan`, `classify_difference` |
| `member` | `contribute`, `withdraw`, `payout`, `out_of_pocket`, `reimburse`, `owed_to_contribution` |
| `money` | `transfer`, `change_purpose`, `charge`, `income` |
| `hold` | `place`, `release`, `forfeit` |
| `asset` | `deposit`, `withdraw`, `update_value`, `correct_value` |
| `loan` | `give`, `record_payment`, `change_terms`, `waive_due`, `change_manager`, `record_recovery`, `pay_funder`, `reopen`, `close`, `declare_default` |
| `entry` | `archive`, `restore`, `amend` |
| `deal` | `transfer`, `apply`, `result`, `sale`, `charge`, `finalise`, `settle`, `cancel`, `revise` |
| `profit` | `split` |

### Code and database map

| Area | Where to look |
|---|---|
| Runtime | Next.js 16.4.6, React 19.3.1, TypeScript 6, Better Auth, PostgreSQL 18. Package versions and runnable scripts live in the [package manifest](../../package.json). |
| Screens | [Next.js pages and routes](../../src/app/), [workspace components](../../src/ui/), [application stylesheet](../../src/app/style.css) |
| Money, imports and language | [Deterministic domain logic](../../src/domain/), [form contracts](../../src/contracts/) |
| Permissions, transactions and sharing | [Server implementations](../../src/server/), [row security](../../db/migrations/18_security.sql), [restricted projections](../../db/migrations/15_shared_views.sql) |
| Testing and release | [Domain tests](../../tests/domain/), [database and recovery tests](../../tests/database/), [browser scenarios](../../tests/e2e/), [workflows](../../.github/workflows/) |

Migrations run in order under a database lock. The migrator records a SHA-256 checksum for each applied file and refuses a changed historical migration. A new schema change belongs in a new numbered file. [Migration runner](../../scripts/migrate.mjs) · [Migration files](../../db/migrations/) · [Database design and dictionary](../technical/database/00-overview.md)

| Migration numbers | Responsibility in application order |
|---|---|
| 01–05 | 01 authentication, 02 shared types and foundation, 03 identity, 04 books and sections, 05 workflow and approvals |
| 06–10 | 06 ledger and valuations, 07 loans, 08 IPO deals, 09 profit/checks/imports, 10 system records |
| 11–15 | 11 helper functions, 12 posting rules and triggers, 13 audit, 14 actions, 15 shared projections |
| 16–20 | 16 reporting, 17 account deletion, 18 permissions and row security, 19 file quotas, 20 deferred storage deletion |
| 21–25 | 21 agreement receipts, 22 linked parties, 23 default reconciliation, 24 borrower history, 25 approved physical quantities |
| 26 | Completed IPO sale and charge revisions, dedicated approval action and outstanding balances after recorded settlements |
| 27 | Recipient-scoped IPO event facts, posting order, historical offers, matching deals and recipient decisions |

### Access, delivery and privacy

Closed access requires `SIGNUPS_OPEN=false` and `SIGNUP_EMAILS` containing the two chosen addresses. The list is checked when creating users, creating sessions and reading authenticated member sessions. An empty list in closed mode grants no member access. Book roles control writing and approvals separately. Linked borrower, co-funder and deal-side views expose scoped projections. Recording someone as a borrower or deal contact does not grant a login. The two-address installation can keep their records without inviting them. Some tests provision a third fictional identity in a separate test environment to exercise scoped sharing. [Authentication](../../src/server/auth.ts) · [Shared projections](../../db/migrations/15_shared_views.sql)

The scheduled morning job handles reminders, expiry, account deletion work and ledger integrity checks. Delivery uses an outbox with retries and channel preferences. The configured job times are **09:00 IST** and **17:00 IST** for the morning and sweep endpoints. Both require the cron secret. The service worker provides an offline reconnect screen and generic push notifications. Reading the ledger or entering a transaction requires a connection. The manifest and icons exist for installation. [Jobs](../../src/server/jobs.ts) · [Hosting configuration](../../vercel.json) · [Service worker](../../public/sw.js)

The web layer sets private, no-store responses for application pages and applies a content security policy. Indexing and embedding restrictions supplement the sign-in and book-level access controls. [Request policy](../../src/proxy.ts) · [Response headers](../../next.config.ts)


### Files, spreadsheets and exports

Proofs, statement uploads, avatars and payment QR images use an authorised file endpoint. Supported images are normalised on upload. Applicable proof and statement flows accept PDFs. Uploads have a 3 MiB per-file limit and stored data has a 20 MiB per-user and 100 MiB per-book limit. File metadata includes a hash. Development supports local file storage, while the hosted configuration expects a private S3-compatible bucket. [Storage implementation](../../src/server/storage.ts)

Book exports cover 17 datasets. Their sheet or CSV names are **Summary, Members, Sections, Purposes, Timeline, Lines, Values, Loans, LoanEvents, Deals, Rounds, DealRevisions, Splits, Approvals, Issues, Checks, History**. **Lines** includes individual postings and recorded quantities. **Values** includes dated valuations. **History** includes imported rows. The exporter preserves underlying minor-unit values and adds formatted amounts for supported monetary columns. The personal-records ZIP is a separate account export. For raw attached files, use an authorised download or a recovery bundle. [Book export queries](../../src/server/exports.ts) · [Import UI](../../src/ui/imports.tsx)

## Verification record

The IPO revision phase used the production build, domain tests, a separate PostgreSQL 18 cluster, two-partner browser scenarios and an encrypted restore drill. The links point to reproducible checks. Provider acceptance and both partners’ review are still open.

| Scope | Evidence and result |
|---|---|
| Money engine and domain tests | `npm test` passed all 22 money-engine checks and all four TypeScript test files. They cover entry parsing and money formats, spreadsheet handling, and IPO revisions including losses and partial payments. [Domain tests](../../tests/domain/) |
| Compiler, migration guard and web build | The local implementation was checked and built. Reproduce with `npm run check` and `npm run build`. The build produces the application served by `local:preview`. [Scripts](../../package.json) |
| Worked financial story | PostgreSQL postings reconcile to the worked ending value of ₹1,67,100. [Worked test](../../tests/database/run-story.mjs) · [Detailed expected balances](../technical/23-worked-example.md) |
| Database paths and comparison | 20 scenario checks passed. In the differential run, 2,640 generated operations and 480 as-of comparisons yielded zero mismatches and zero reported integrity problems. [Scenario checks](../../tests/database/paths.test.mjs) · [Comparison harness](../../tests/database/diff.test.mjs) |
| Authenticated web and API | Playwright and authenticated API calls exercise separate users, approvals, retries, borrower-only access, payment review and PDF, CSV/XLSX, IPO settlement, five split previews, locked corrections, moves, exact quantities and reopening after a recovery. The harness uses the book’s calendar day. Local desktop and mobile-size browser reviews were performed. Real-device acceptance remains open. [End-to-end harness](../../tests/e2e/workspace.mjs) |
| Recovery | An encrypted full restore reproduced ₹64,000. A later cumulative-delta restore gave ₹64,125 after a new ₹125 posting, with the renamed bank and both old and new receipt objects. The rehearsal checked hashes and ledger watermarks. [Recovery test](../../tests/database/recovery.mjs) |

**Reproducing the integration results.** Use a separate disposable PostgreSQL 18 cluster and set `WM_TEST_ADMIN_URL` for it. The harness creates databases and restricted roles. Run `npm run test:db`. Install Playwright Chromium or point `WM_TEST_CHROME` at an installed Chrome executable, build the site, then run `npm run test:e2e`. For `npm run test:recovery`, install age, age-keygen and PostgreSQL 18 clients, or use `WM_PG_CLIENT_IMAGE=postgres:18` for those clients on Linux. [Root runbook](../../README.md#verification)

### Recovery and release operations

A backup captures a consistent database snapshot, ledger watermarks and stored file bytes, packages and encrypts them for an age public recipient and produces a checksum. A full backup round-trips through a scratch database. A delta records changes since the full baseline, including removed records, sequences and new files. The job checks those changes against the baseline. Restoring a delta requires the matching full and the offline age identity. The masked migration rehearsal verifies ledger watermarks before and after applying candidate migrations. [Backup and restore scripts](../../scripts/backup/) · [Release rehearsal](../../scripts/rehearse-release.mjs)

The configured policy takes nightly fulls through 40 MB of database dump size. Above that it normally takes Sunday fulls and cumulative deltas on the other nights. Above 250 MB it alerts the operator. The workflow retains nightlies for 14 days, Sundays for 12 weeks and full baselines supporting newer deltas for at least 21 days. The private backup repository, scheduled publication, live retrieval and owner-held decryption drill need staging setup. The root runbook gives the commands, environment names and rollback steps. [Backup workflow](../../.github/workflows/backup.yml) · [Operator instructions](../../README.md#verification)

## Native-currency walkthrough

Use an empty INR test book. The rates below are fictional and entered manually.

1. In **Setup**, add an investment called *Yen holding* and choose JPY. Add an INR bank for withdrawals.
2. In **Add entry → Opening investment**, record ¥1,000 cost at ₹0.555 per yen and ¥1,000 statement value at ₹0.60. The preview should show ₹555 cost and ₹600 current value.
3. In **Update a holding’s value**, enter ¥1,001 at ₹0.615. The book records ₹615.62. Use **Correct a holding valuation** to replace the same figure at ₹0.625. **Home** should now show ₹625.63, while **Timeline** retains the earlier ₹615.62 and its rate.
4. Withdraw ¥100 at ₹0.625 and release ¥100 of original cost at ₹0.555. The INR bank receives ₹62.50, remaining cost falls by ₹55.50 and realised gain increases by ₹7. The gain posting identifies the same holding as the cost released. Reverse and restore the withdrawal to check the historical amounts.
5. For a bank conversion, enter the foreign amount at its recorded cost. If the book-currency bank receives less or more than that amount, select **Charge** or **Income** and enter the difference. A $25 transfer at ₹80 with a ₹25 charge credits the INR bank by ₹1,975. The transfer and charge share a link in the export. A direct transfer between two foreign accounts takes a quote for each leg, with equal book amounts. Use a book-currency bank leg when recording a separate conversion gain or charge.
6. In **Export this book**, open the **Lines** and **Values** sheets or CSVs. The decimal equivalent of 1,001 yen is 1001. The book amount has two decimal places. The valuation history identifies which row replaced the earlier statement.

### Implementation and verification

| Area | Behaviour |
|---|---|
| Entry and correction | The entry form calculates book minor units with integer arithmetic. The server recalculates the quote against the section currency and PostgreSQL verifies the amount. Reversal negates original native units and preserves the rate. Replacing a valuation writes a new row. [Conversion rules](../../src/domain/money/fx.ts) · [Database checks](../../db/migrations/28_native_currency.sql) |
| Balances and approval | Foreign bank and hold balances retain their recorded cost. A complete disposal must clear both the native balance and book cost. A partner reviews the native and book figures together when a posting requires approval. |
| Currency scope | Banks, holds, investments, physical assets and other holdings can use a section currency. Loan and joint-deal flows use a bank in the book currency. Registered shared-bank checks and two-book moves continue to use compatible book-currency sections. |
| Test coverage | Integer rounding, mismatched quotes and currency precision have domain tests. Browser and API scenarios cover entry, correction, approval, reversal, history, and decimal figures in both export formats. The encrypted recovery scenario compares the native amount, rate and rounded book value after full and delta restore. [Domain tests](../../tests/domain/fx.test.ts) · [Browser scenario](../../tests/e2e/currency.mjs) · [Recovery drill](../../tests/database/recovery.mjs) |

On 11 December 2026 the production build, type checks, domain tests and two-partner browser suite passed. The currency scenario confirmed the corrected ¥1,001 statement at ₹625.63, the ₹7 withdrawal gain, exact reversal and restoration, and the amounts in the CSV and Excel exports. The database checks and full and incremental encrypted restore drill also passed during this phase.

## Profit choices and payouts

1. Lock a profit split using the existing approval workflow. Open the partnership’s **Home → Allocated profit** and expand the allocation period. Both partners can see each member’s share and choice.
2. Under your own name, choose **Retain all profit** or **Withdraw some or all**. For a withdrawal, enter the total you want from that allocation, including any part already paid. Saving the choice updates your instruction. Cash, capital and realised profit stay at their posted balances.
3. Expand **Record payout** for the intended member. Enter the actual payment date, bank and amount. For a partial payment, reduce the prefilled amount. Preview the cash and capital effects, confirm, then have the other partner vote in **Approvals**. Record the approved entry when the payment has taken place.
4. Check **Paid from this allocation** and **Available to pay** on Home. For a ₹100 withdrawal choice and a posted ₹60 payment, these amounts are ₹60 and ₹40. The choice can be changed down to the total already paid. A reversal restores availability after approval.
5. In the CSV or Excel export, **SplitChoices** shows the allocation, choice, request and paid amount. **Lines** includes the allocation identifier for linked payouts and their corrections.

The available amount is limited by both the outstanding request for the split and the member’s total unpaid allocated profit. Earlier payouts without a split reference still reduce that overall limit. Historical full-withdraw choices retain their full-share meaning. Losses and zero allocations appear without a payout form. The book lock serialises changes and confirmations, including repeat requests. [Choice and attribution rules](../../db/migrations/29_profit_choices.sql) · [Payout limits](../../src/server/payouts.ts) · [Two-partner scenario](../../tests/e2e/payout.mjs)

The local two-partner browser scenario passed on 11 December 2026. One partner retained their share. The other requested ₹100, approved a ₹60 payment with their partner, and saw ₹40 available. Lowering the choice to ₹50 before posting blocked the previously approved ₹60 payment. Reconfirming a posted payment moved cash once, and reversing it restored the ₹100 availability. The production build, type checks, domain tests and database regression suite passed.

## Personal Home

Open **Home** in the workspace navigation. Under **My books**, the personal ledger card shows your ledger value and free cash. Each partnership card shows your share and the total partnership value. Personal balances stay separate from the partnership totals above the cards. The selected book stays in the URL when you refresh.

Open **Personal ledger** for your own accounts, investment categories and timeline. **My position** groups partnership capital, receivables and linked borrowing by currency. **Needs my attention** links to tasks across your books and includes invitations. Personal performance compares the current calendar month with all time. The month starts on the later of the first day of the month and the ledger opening date, using the ledger’s time zone.

| Figure | What contributes |
|---|---|
| My partnership capital | Your posted contributions and allocations, less withdrawals and payouts, across your active partnerships in the same currency. Unshared profit enters your capital only after allocation. |
| Owed to me | The personal book’s funded portion of outstanding loans plus member reimbursements due to you. |
| I owe on linked loans | Outstanding principal on loans linked to you as borrower. The calculation follows posted payments, write-offs, defaults and reversals. |

**Needs my attention** groups tasks by book. Open a saved draft to review its stored preview and confirm it, or open the relevant approval, loan, issue, allocation or copy screen. Payment schedules and reminders use the same due calculation. Incoming invitations and claimed invitations show the actions available to the signed-in person.

The browser scenario uses an INR book and a separate JPY partnership. A member contributes ¥1,234 and records ¥987 of income. The book then has ¥2,221 free cash and the member still has ¥1,234 capital. The other partner sees their own capital and pending vote. A borrower outside that partnership has access only to their linked loan information. [Browser scenario](../../tests/e2e/personal-home.mjs) · [Summary calculation and task selection](../../src/server/personal-home.ts)

The local browser suite passed on 12 December 2026, including the JPY and INR comparison, draft resumption, invitation handling and cross-account access checks. The production build, TypeScript checks, domain tests and database regression suite passed for this phase.

## Holdings

Open a personal or partnership book and choose **Home → Holdings**. Existing sections start under **Ungrouped** unless they already have a heading. An administrator or member can create and rename a heading, choose it when creating a section, or use **Change heading** on an existing section. Choose **Ungrouped** to remove its assignment. Empty headings remain available. Viewers can read the figures. CSV and Excel exports include a Headings table and the heading identifier on each section.

| Section type | What the row shows |
|---|---|
| Investment, physical and other | Deposits, withdrawals, current value, remaining cost, profit and last valuation date. Profit equals current value plus withdrawals less deposits. A value based on cost, an estimated statement, or movements since the latest effective statement is marked estimated. |
| Bank and cash | Money in, money out and cash balance. Moving money between purposes inside one bank leaves these flows unchanged. Foreign banks also show the recorded native balance. |
| Hold | Money in, money out, balance on hold and the result of forfeitures. |
| Loans | Principal funded by this book, its share of principal repaid and outstanding, and net loan income including recorded write-offs and recoveries. |
| Joint deal | Cash sent and received by the book, blocked or allotted funds at cost, and allocated deal profit. |

A row also shows the last recorded check when available. Physical quantities, their units and the named holder come from the section and ledger. Foreign statements retain their native amount and rate alongside book-currency performance. Grouping changes only the section’s heading.

Local verification passed the production build, static checks, unit tests, database suite and two-partner browser suite. The database suite exercised 2,640 operations with zero discrepancies. Browser checks covered regrouping a foreign holding on mobile while preserving its ₹70.63 profit, viewer access, co-funded loan balances, settled IPO figures and heading exports.

In the INR/JPY walkthrough, a ₹555 opening deposit, a corrected ₹625.63 valuation, and a subsequent ₹62.50 withdrawal leave an estimated ₹563.13 holding value and ₹70.63 profit. The mobile scenario moves the holding from Ungrouped into a custom heading, checks the same figures from the other partner’s account, and checks read-only and cross-book permissions. [Holdings read model](../../src/server/holdings.ts) · [Mobile scenario](../../tests/e2e/currency.mjs)

## Timeline

Open **Home → Timeline** in the book you want to review. Select any combination of section, person, entry type, inclusive start and end dates, and record status. Choose **Apply filters**. **Older** and **Newer** retain the applied filters and move through 50 matching records at a time, newest transaction date first, with sequence descending for ties. Applying or clearing filters returns to the first page.

- Dates refer to the day of the transaction or valuation. The expanded card separately identifies who recorded it and when, in the book’s time zone.
- Person matches the recorder, a member or party on a posting, or a borrower, funder or deal participant associated through that posting. Filter options include historical sections and members so earlier entries remain findable.
- An entry shows both sides in posting order, with signed book-currency amounts and any recorded foreign-currency details. Notes, references, evidence, correction proposals and directly related reversal or replacement record numbers appear when available.
- A valuation shows the section and statement value. Select **Reversed or superseded** to find an earlier valuation and expand it to see the number of the record that revised it.
- A viewer can inspect the same history. Evidence uploads, acknowledgements, disputes and correction proposals remain available to writers.

The book-scoped queries use the existing ledger, valuation and correction records. This phase requires no new migration, account, API key or hosted service. [Timeline queries](../../src/server/timeline.ts) · [Workspace screen](../../src/ui/book-panels.tsx)

Local verification passed the production build, static checks, unit tests and full browser suite. In a 390-pixel viewport, a viewer combined all six filter fields, opened the superseded ₹615.62 valuation, found its revision record number and cleared the filters. API checks compared a filtered cursor page with the expected remaining records and verified that a withdrawal’s signed postings sum to zero.

## Custody on physical asset moves

1. In the partnership book, open **Setup → Move a section between books**. Select a direction and a physical section.
2. Under **Destination custody**, keep the current holder, name a destination holder, or leave the holder unnamed. Keeping is preselected. When the source has no holder, keeping leaves that field empty.
3. Enter the move date and agreed value, then select **Preview move**. The preview identifies the destination holder in both directions, including moves into the personal book. Choosing an unnamed holder leaves the source holder’s name out of the proposal.
4. Request approval. The other partner can read the same destination holder in **Approvals** before voting. After approval, the proposer selects **Move now**. Open **Holdings** in the destination book to see the quantity, unit and named holder.

The paired commands store the custody instruction and their hashed previews record the resolved destination holder. Confirmation recalculates the previews before posting. If a retained holder changes after preview, the proposer needs a fresh proposal. Reusing a request ID with a different custody instruction is rejected. Proposals created before this feature retain their original unnamed destination. The source section is archived with its recorded holder. Posting uses the existing transaction and section schema.

Local verification passed the production build, static checks, unit tests and two-partner browser suite. The test moved 20.12345678 grams from a personal book into the partnership with its existing holder, checked the partner’s approval screen, and returned the asset to a different named holder with the full quantity intact. Separate checks covered an unnamed preview, a request without custody information and a conflicting retry.

## Partnership dashboard

Open a partnership under **My books**. Below the category cards, the cash and profit amounts open filtered timeline views. **Book activity** links to open issues, pending approvals and your own drafts. It also shows the latest balance check.

**Savings goals** is available in both kinds of book. Select **Add goal** here or in Setup. Each goal independently compares the same combined bank balance with its own target. Save an empty target to clear it. Zero is valid. For a positive target the progress bar stops at 100% and the amount above the target remains visible.

Setting a goal leaves balances unchanged. For example, ₹15,950 in Cash & Bank meets 15.95% of a ₹1,00,000 goal. Prior reserves remain traceable and can be released. Use Note for a contribution reason.

**Rearrange** stores ordered identifiers per login in the existing private preferences row (migration 35). Choose the top, up, down or bottom arrow, then **Save order**. Account order carries through to the entry forms. Chronological lists keep their date order.

**Cash & Bank → Transfer funds** records the movement between accounts in one book. Select a date, source and destination, then enter the amount and a note. Review both balances before confirming. This makes no external bank instruction. The book-currency source must have unrestricted funds from the transfer date through all later recorded dates. Foreign currency accounts retain the native balance and conversion checks. Account history starts with eight rows. Select a type to see the explanation, notes, postings and any correction links. Use **Minimise** to hide the list or **Show more** to expand the page.

**Where the money is** separates individual accounts from reserves and obligations. Select an account to view its records. Loan and IPO panels show balances by section. **Partner capital** lists every member’s contributions, withdrawals, profit allocations, payouts and reimbursements. **Recent activity** shows the latest five timeline entries. Select **Show full timeline** for filters and older records.

**Partnership performance** compares all-time results with the current period. The current period begins on the book’s opening date or the day after its latest locked split and ends on the book’s local date. A split through today leaves the new period empty. Each current-period figure is the change in the corresponding book total since the prior day’s closing balance. This includes the change in unrealised gain from recorded valuations. Net profit on this screen combines realised profit and unrealised gain or loss. Interest and spending already contribute to realised profit. Each profit split uses the basis chosen in its own proposal.

**Profit allocations to date** counts the positive amounts members have explicitly chosen to retain. A partial withdrawal choice retains the balance of that allocation. Paid out is the total of posted capital payouts after reversals and includes earlier payouts without an allocation link. A request to withdraw money is separate from a posted payment.

This phase uses the existing purpose target column, book totals, member capital and split records. No database migration or external service is required. [Dashboard screen](../../src/ui/book-overview.tsx) · [Book queries](../../src/server/books.ts)


## Local screen and role acceptance

The [local acceptance record](LOCAL-ACCEPTANCE.md) maps the workspace tabs to the administrator, member and viewer checks. It covers the latest section check, partner capital components, loan and IPO summaries, purpose and performance drill-downs, the book audit screen, and amount entry. The work reuses existing ledger and audit records. It requires no new migration or hosted account.

The book audit API pages by decreasing event ID and returns event metadata and changed field names. Readers can inspect a book they belong to. Events in the personal audit chain are excluded. Timeline filtering uses the original signed postings, section valuations and book dates.

The local ledger reconciled the worked example to ₹1,67,100. All 20 database paths passed. The differential test compared 2,640 random operations across 480 dates, with zero discrepancies or reported integrity problems.

## Dashboard, brokers and lending · 18 December 2026

The [Dashboard](../../src/ui/welcome.tsx) uses the member-scoped home summary. It groups partnership totals by book currency and sums minor units with integers. Empty accounts use the personal currency precision from the summary. The signed-out view reveals no figures. The optional opening date, bank and loans section are saved in the same transaction as the new partnership. The existing admin policy governs book renaming.

[Markets](../../src/ui/markets.tsx) uses the existing holdings and timeline APIs. The six initial cards are navigation choices and create no financial entries. Adding a broker finds or creates the corresponding heading in the current book while holding the book lock. A custom category uses an ordinary investment heading. Investment accounts named with an explicit Indian or US stock label can also be recognised when ungrouped or under Stocks. Other ungrouped investments remain visible. Holdings retains the underlying user-defined groups and lets a writer reassign an account.

- Net invested equals deposits less withdrawals. Gain equals current value less net invested. A withdrawal changes market value by its proceeds. The released cost can differ from the proceeds.
- Transaction history uses the signed section movement for investment accounts and cash postings for bank rows. It shows reversals and valuations, supports type filtering and pages by sequence. The transaction buttons use the same preview, confirmation, currency and approval code as Add entry.
- [Lending](../../src/ui/lending.tsx) joins borrower balances to the current repayment schedule. The oldest unpaid instalment determines the next date. Arrears sum unpaid amounts strictly before the book date, after partial payments and component waivers. A free-form loan with no due date has no scheduled arrears.
- No new database migration, market data provider or production configuration is required. The banner is a local WebP illustration. The header and app icons share the rabbit motif.

[Market browser checks](../../tests/e2e/markets.mjs) exercise the dashboard, custom categories, Indian and US broker creation, reloads, withdrawals, manual FX, valuation history, viewer access and layout at 390 and 1536 pixels. Set WM_TEST_SHOTS to an existing directory for optional screenshots of disposable fixtures. The INR case deposits ₹500, withdraws ₹100 with ₹90 cost released and records ₹450 current value for a ₹50 gain. The USD case deposits $5 at ₹80 and records $6 at ₹82, yielding ₹492 current value and ₹92 gain.

## IPO partnership dashboard

The IPO screen uses the existing book and ledger relationships. An active row in `app.deals` supplies a partner card. Its `app.deal_rounds` rows supply the individual IPO deals. The URL keeps the current book and the selected IPO partnership ID so refreshing the detail screen stays in the same partnership. The shared view and linked copy review have separate destinations.

The creation form uses the existing atomic deal operation with the partner name as the default label and an existing IPO section when available. Each deal's event forms restrict accounts and sides to that partnership and restrict applications and proceeds to the selected round. The server validates those relationships again. No new schema is required.

The browser regression in [ipo-create.mjs](../../tests/e2e/ipo-create.mjs) covers an empty IPO dashboard, default and custom profit shares, opening-date setup, section reuse and isolation between two partners on phone and desktop layouts.

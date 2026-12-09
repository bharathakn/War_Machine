# Next build and owner checklist

**10 December 2026** · [Current website and screen guide](README.md) · [Engineering and verification](ENGINEERING.md)

**Next action for the partners.** Walk through the local demo and give feedback on the screens and money flows you use most. **First proposed coding task.** Add a way to correct a finalised or settled IPO round. Doing this in the host book first gives the later matching deal in the other book a stable revision to follow. This order is a proposal. Your suggestions can change the first milestone.

## Bring your suggestions to the local review

Open the [two-window walkthrough](ENGINEERING.md#a-short-review-both-partners-can-repeat). Suggestions can be rough notes, a list in chat or a screenshot using fictional figures. You can send them together. The following details help when two changes sound similar or would affect different balances.

| Helpful detail | What to capture |
|---|---|
| Where and who | Screen name, personal or partnership book, and whether you were entering, approving or just viewing. |
| What happened | The action you took and what appeared. A fictional amount or a short example is enough. |
| What you want | The result you expected. For visual changes this could be what you wanted to find more quickly. For money changes include the expected cash, profit or amount due. |
| Priority | Whether this blocks your use, matters before entering real records, or can wait. |
| How we confirm it | One visible outcome you and your partner would accept. For shared actions, include what each of you should see. |

I would turn the notes into a list grouped by workflow, link each to the current behaviour and identify which changes touch a calculation, approval or private data. A design preference can go straight into the screen changes. Where a suggestion changes a money rule, a worked example gives both partners a way to confirm it before implementation. No partner suggestions have been assumed in this roadmap.

## Correcting a completed IPO round

**User outcome.** From **Joint deals**, a partner can select a completed round, identify a wrong fact, give a reason and preview the revised outcome. Both partners can see the original settlement, the correction and any remaining amount due. A late correction can affect recorded cash, realised gain, entitlement and a previously locked profit period. The current entry-amendment form cannot express all of those effects. [Existing deal commands](../../src/server/deals.ts) · [Specified correction order](../technical/08-joint-deals.md)

### A concrete acceptance example

The current end-to-end test supplies the original transaction. The corrected column is a **proposed test**. The other side provided all ₹6,000 of application capital, and each side is entitled to half the gain. The original ₹6,400 settlement was actually paid. A later broker statement corrects the **gross sale receipt** down by ₹100, with the same fee. [Original test](../../tests/e2e/workspace.mjs)

| Amount | As first recorded | After correction |
|---|---:|---:|
| IPO capital to return | ₹6,000 | ₹6,000 |
| Gross sale receipt | ₹6,805 | ₹6,705 |
| Fee | ₹5 | ₹5 |
| Net sale proceeds | ₹6,800 | ₹6,700 |
| Gain to share | ₹800 | ₹700 |
| Host’s profit / other side’s profit | ₹400 / ₹400 | ₹350 / ₹350 |
| Other side’s total entitlement | ₹6,400 | ₹6,350 |
| Settlement cash already paid | ₹6,400 | ₹6,400 |
| Balance after recognising that payment | ₹0 | ₹50 due back from the other side |

The sale correction reduces recorded sale cash by ₹100 and reduces the host’s profit by ₹50. The other ₹50 is recoverable because the host already paid it out. The corrected preview must distinguish the sale receipt from the settlement transfer. A subsequent receipt of the ₹50 would be a separate event. A different test should cover a round where settlement has been calculated but no payment has happened.

### Implementation sequence and completion checks

| Step | Work to build | What must be observable locally |
|---|---|---|
| 1. Specify the revision | Trace deal facts, finalisation, settlements, bank postings, frozen ratios and linked draft offers. Define which original facts are being reversed and how an actual payment carries forward. | Original, revised and difference columns agree for the example above. Cover a loss, a partial settlement, an unpaid settlement and a locked period. |
| 2. Add the database and command changes | Extend the existing schema with an additive migration where needed. Reverse settlement accounting, reverse finalisation, correct the underlying facts, then finalise the next revision. Preserve the real transfer when reconciling the new obligations. | Original entries and votes remain readable. A failed or repeated confirmation leaves one consistent revision. Older rounds remain readable and correctable. |
| 3. Build the partner workflow | Put the action on the round. Show old and new values, the reason, who owes whom, any locked-period effect, and the vote or confirmation needed. | Both members can trace the change in the round and timeline. A declined or stale preview leaves the prior round in effect. |
| 4. Verify across books and dates | Add focused calculation, PostgreSQL and two-session browser cases. Re-run the existing settlement, split, privacy, export and restore checks on synthetic data. | No duplicate movements, balanced postings, unchanged private-book visibility and correct balances before and after the correction date. The other side’s scoped view shows the revised outcome. |

Use **GPT-6.2 Astra with high reasoning** or **Claude Opus** for this phase. Ledger reversals, locked periods and historical reporting must agree across several records. The existing [corrections service](../../src/server/corrections.ts), [deal schema](../../db/migrations/08_deals.sql) and [deal UI](../../src/ui/deals.tsx) are the starting points.

## Build order after the feedback review

| Proposed phase | Deliverable and dependencies | Acceptance evidence | Suggested development model |
|---|---|---|---|
| Local review and agreed screen changes | Review both partners’ notes, identify the first changes and keep the two-person local demo usable. Independent presentation fixes can proceed without waiting for IPO work. | Each accepted suggestion has a screen, an expected outcome and a two-partner check where applicable. | GPT-6.2 Sol medium or Claude Sonnet for screen and form work |
| Completed IPO corrections | Implement the host-book revision workflow above. | Two sessions reproduce the corrected ₹6,350 entitlement and ₹50 due back, including a retry and a locked-period case. | GPT-6.2 Astra high or Claude Opus |
| Matching deal in the recipient’s book | Extend today’s opt-in linked drafts. Create a corresponding deal/round in the chosen book with the sides reversed. Map local accounts, handle later host revisions, and tie an offer to its source event. | One offer per source event and revision. Accepting uses the recipient’s selected accounts. Ignoring or declining leaves the recipient’s ledger untouched. Neither book exposes private bank accounts. | GPT-6.2 Astra high or Claude Opus |
| Native-currency entries and valuations | Expose the ledger’s native amount, currency and exchange rate in entry, valuation and correction forms. Store the user-entered rate, show converted book amounts and extend exports. | Reproduce conversion and rounding at currency precision. A later rate leaves old postings reproducible. Same-currency books and pre-existing records still work. | GPT-6.2 Astra high for the ledger and Claude Opus as an alternative. GPT-6.2 Sol medium or Sonnet for the forms. |
| Remaining product-plan workflows | Review the gaps below against partner feedback. Implement the agreed items through their normal screens. | A partner can carry out each agreed action on a narrow screen and verify its effect on the book. | GPT-6.2 Sol medium or Sonnet for UI. GPT-6.2 Astra high or Opus for permission or accounting changes. |
| Local release rehearsal | Run the compiler, build, domain/database/browser suites and encrypted restore. Test both partners’ ordinary journeys with fictional data and capture unresolved discrepancies. | Agreed balances from both accounts, repeatable tests, a readable restored receipt and matching ledger watermarks. | GPT-6.2 Sol for interaction changes and GPT-6.2 Astra high or Opus for recovery review |
| Private staging and owner acceptance | After the partners decide to go online, connect the chosen accounts, run the staging checker, rehearse a migration and test the devices and inboxes. | Both partners verify access, privacy, delivery and installation. An owner retrieves and decrypts a published private backup. The free-tier suitability decision is recorded before release. | GPT-6.2 Sol medium or Sonnet for setup, GPT-6.2 Astra high or Opus for release review |

These are **development** models. The application computes money in code and PostgreSQL. Optional hosted English interpretation has a separate Groq configuration. For original phase numbering, the existing plan assigns phase 0 to providers, 1A to ledger and recovery, 1B to forms and access, 2 to loans and IPOs, 3 to splits and spreadsheets, 4 to English interpretation, 5 to sharing, and 6 to installation and release. Phase 4 recommends GPT-6.2 Sol high or Sonnet. Provider work follows local acceptance at the partners’ request. [Original build-phase table](../../README.md#build-phases)

### Other product-plan items to track

The three named engineering gaps are the clearest unfinished money workflows. The original specifications also describe screen details beyond the current interface. The following examples give the partner review specific places to look.

| Product area | Current evidence | Remaining work to confirm or build |
|---|---|---|
| Personal Home and partnership dashboard | Home shows the selected book, its totals, holdings, partner capital and recent activity. | Review the specified cross-partnership personal summary, needs-attention list, purpose targets and current-period versus all-time performance. [Screen requirements](../../PLANNING.md#84-what-each-main-screen-shows) |
| Holdings and timeline | Holdings include cost, value, quantity and holder where applicable. Timeline paginates records and shows attachments and correction actions. | Review user-defined holding groups, section performance, timeline filters by section/person/type/date and the expanded posting history. [Screen implementation](../../src/ui/book-panels.tsx) |
| Custody after a move | The destination receives the physical quantity and unit. Its optional custodian field starts empty even when the source names a holder. | Decide what the other book should show when the physical holder stays the same or changes. Add that choice to the move preview and test it in both directions. [Move implementation](../../src/server/moves.ts) |
| Profit after allocation | Five methods preview through the website. PostgreSQL has a member split-choice function, exercised by a database test. | Expose and verify each member’s retain/withdraw choice through the website. Verify the payout as a separate cash posting. [Database actions](../../db/migrations/14_actions.sql) · [Database scenario](../../tests/database/paths.test.mjs) |
| Real communications and app installation | Local email capture, consent-based assistant, notification preferences, service worker and offline screen exist. | Test hosted delivery to both inboxes, Google consent, provider failure behaviour, installation and push on the actual phones. [Staging checker](../../scripts/staging-check.mjs) |
| Full design acceptance | The plan supplies the complete requirement list, worked example and database dictionary. | Reconcile the remaining screen and role details against the plan as each area is reviewed. Record the UI action or tested result for each item accepted. [Design coverage index](../technical/24-plan-coverage.md) |

The plan explicitly leaves member exit and final settlement, stronger electronic signatures, automatic statement matching, automatic market valuations, store-distributed apps, additional assistant languages and voice input for later consideration. [Deferred items](../technical/24-plan-coverage.md#4-deliberately-left-for-later)

## What the two partners need to do manually

| When | What needs an owner | What the project already provides |
|---|---|---|
| Now, for local review | Try the fictional accounts in separate browser sessions, tell us which workflows matter most and share the suggestions. Use a made-up statement if you want to check the arithmetic. | A loopback demo, generated passwords on your computer, sample review steps and a local email inbox. |
| Before using real figures | Agree on the two sign-in emails, administrator, partnership name, currency, time zone and opening date. Gather cash, holds, remaining investment cost and value, loan balances, outside money held, payables and net capital by partner on that date. Identify any prior profit already withdrawn and re-contributed. | Opening forms, estimate/verification flags, a visible opening difference, an approval flow and reviewed history import. |
| When you choose private staging | Create or authorise the private GitHub application and backup repositories, a Vercel project and a Neon PostgreSQL project in the chosen region. Select the private S3-compatible storage account or bucket. Confirm current plan eligibility for your business-record use, quotas and any billing prompts before connecting services. | Hosting and cron configuration, migrations, CI, a staging checker and backup workflow. The Vercel free tier is the requested target. Account eligibility and live operation are pending. |
| For database and file access | Enter the direct owner database connection for migration and backup, separate pooled connections for app/auth/jobs, app bucket credentials and separate read-only backup storage credentials in the relevant secret managers. | SQL role bootstrap, private file access controls, bucket checks and recovery scripts. |
| For sign-in and delivery | Choose the sender mailbox, enable two-step verification and create its Gmail app password. For Google sign-in, create the OAuth web client and register the exact staging callback path `/api/auth/callback/google`. Each person verifies their own inbox. | Email/password sign-in, mailbox delivery integration, OAuth integration and private invitations. |
| For environment secrets and optional services | Set the canonical HTTPS URL, environment, two-email allowlist, independent auth/HMAC/cron secrets and operator email. Configure VAPID keys and contact for device push. Supply a Groq key only if you choose hosted English interpretation. | An [environment template](../../.env.example) and a [staging checklist](../../README.md#what-the-account-owners-prepare). Enter secret values in the secret manager. |
| For recovery | Generate an age identity on your device. Keep two offline copies of the private identity and give only its public recipient to the backup job. Authorise a token limited to the private backup repository. Enable backups after the staging setup and verify you can decrypt a retrieved backup. Keep the monthly encrypted copy and repeat the quarterly restore drill. | Encrypted full/delta backup, retention and restore tools, a masked rehearsal, and verification of ledger totals and file hashes. [Operator instructions](../../README.md#verification) |
| Before making the private deployment official | Test both real devices and inboxes, check the opening book against the agreed records, confirm private access and sign off together. | Staging checks for restricted roles, unsigned access, indexing headers, SMTP, storage privacy and configured AI services. Human acceptance covers delivery, device behaviour and the real opening figures. |

For this next local phase, the only input needed from you is your feedback. Account creation, free-tier eligibility checks, real financial data and secret entry belong to the later stages shown above.

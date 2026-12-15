# Next build and owner checklist

**12 December 2026** · [Current website and screen guide](README.md) · [Engineering and verification](ENGINEERING.md)

**Next phase — partner review.** Use the local two-window walkthrough with fictional records and collect both partners’ suggestions. The [local acceptance record](LOCAL-ACCEPTANCE.md) lists the screen and role coverage, changes made during review and outstanding presentation details. Private staging follows separately when the partners choose to connect services.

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

The current end-to-end test supplies the original transaction. The corrected column is the expected result in the two-partner integration test. The other side provided all ₹6,000 of application capital, and each side is entitled to half the gain. The original ₹6,400 settlement was actually paid. A later broker statement corrects the **gross sale receipt** down by ₹100, with the same fee. [Original test](../../tests/e2e/workspace.mjs)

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

### Implemented workflow

Open **Joint deals**, expand the completed round’s **corrections**, select the sale or charge and enter the corrected amounts, effective date and reason. Review the old and new gross, fee, shares, transfers and outstanding balance, then obtain approval. Corrections take effect on or after the round’s latest activity. The original fact and prior outcome revisions remain available. The ledger posts the net change on the effective date and carries actual settlement transfers forward. A later repayment is a separate settlement. Re-entering allotments, quantities or funding sides is outside this amount-correction workflow.

### Where to verify the implementation

| Part | Evidence |
|---|---|
| Revision and settlement | Migration 26 retains each version of the corrected fact. A view computes current profit and principal outstanding from the latest outcome and actual transfers. [Database migration](../../db/migrations/26_deal_revisions.sql) |
| Ledger and approvals | The server checks the effective date and the selected version, uses the round’s frozen ratios, previews any change to amounts held for another side and requires a vote. [Revision calculation](../../src/server/deal-revisions.ts) |
| User workflow | Both partners can read the revision reason and amounts under Joint deals. Book exports include a DealRevisions sheet or CSV. [Deal screen](../../src/ui/deals.tsx) · [Exports](../../src/server/exports.ts) |
| Regression coverage | Tests cover the ₹6,400 payment, an overpayment, a partial return, an unpaid loss, repeated corrections, declined approval, a competing preview and the linked side’s restricted view. [Calculations](../../tests/domain/deal-revision.test.ts) · [Browser and API scenarios](../../tests/e2e/workspace.mjs) |

## Matching deals in the recipient’s book

In **Joint deals → Copies for my books**, a linked participant selects their destination book. New round events arrive as offers. **Include earlier IPO events** retrieves available source history when the participant connects midway. The destination book needs the same currency and an opening date covering the events to be posted.

1. Open the earliest event for the round and select **Preview in my book**. Choose the recipient’s own bank for a local cash movement. On the first application for a source account, the recipient can select an existing application account in their book or create a local label. Later rounds reuse the mapping.
2. The first successful preview creates the local deal and round, marks the recipient’s side as their own and copies the frozen sharing ratios in their original order. The preview has no effect on balances.
3. **Confirm this copy** posts the local entry or sends it for the normal partnership approval. Decline leaves balances intact. **Reconsider this event** makes it available again. Later events rely on earlier confirmed events in that round.
4. A host correction arrives as another offer. It revises the corresponding local fact after confirmation. A repeated confirmation returns the existing result. The two books retain separate banks, approvals and histories.

The two-book test starts with a ₹6,000 transfer, returns ₹6,400, then revises the recipient’s gain from ₹400 to ₹350. A later ₹25 return and a second correction leave a ₹375 gain. [Recipient workflow](../../src/server/mirror.ts) · [Database migration](../../db/migrations/27_mirror_deals.sql) · [Browser and API test](../../tests/e2e/workspace.mjs)

## Remaining build order

| Proposed phase | Deliverable and dependencies | Acceptance evidence | Suggested development model |
|---|---|---|---|
| Remaining product-plan workflows | Review the local acceptance results with the two partners and capture requested changes. | A partner can carry out each agreed action on a narrow screen and verify its effect on the book. | GPT-6.2 Sol medium or Sonnet for UI. GPT-6.2 Astra high or Opus for permission or accounting changes. |
| Local release rehearsal | Run the compiler, build, domain/database/browser suites and encrypted restore. Test both partners’ ordinary journeys with fictional data and capture unresolved discrepancies. | Agreed balances from both accounts, repeatable tests, a readable restored receipt and matching ledger watermarks. | GPT-6.2 Sol for interaction changes and GPT-6.2 Astra high or Opus for recovery review |
| Local review and agreed screen changes | Review both partners’ notes, identify the first changes and keep the two-person local demo usable. Independent presentation fixes can proceed without waiting for IPO work. | Each accepted suggestion has a screen, an expected outcome and a two-partner check where applicable. | GPT-6.2 Sol medium or Claude Sonnet for screen and form work |
| Private staging and owner acceptance | After the partners decide to go online, connect the chosen accounts, run the staging checker, rehearse a migration and test the devices and inboxes. | Both partners verify access, privacy, delivery and installation. An owner retrieves and decrypts a published private backup. The free-tier suitability decision is recorded before release. | GPT-6.2 Sol medium or Sonnet for setup, GPT-6.2 Astra high or Opus for release review |

These are **development** models. The application computes money in code and PostgreSQL. Optional hosted English interpretation has a separate Groq configuration. For original phase numbering, the existing plan assigns phase 0 to providers, 1A to ledger and recovery, 1B to forms and access, 2 to loans and IPOs, 3 to splits and spreadsheets, 4 to English interpretation, 5 to sharing, and 6 to installation and release. Phase 4 recommends GPT-6.2 Sol high or Sonnet. Provider work follows local acceptance at the partners’ request. [Original build-phase table](../../README.md#build-phases)

### Other product-plan items to track

The remaining screen work is listed below. Native-currency entries, valuation corrections and exports are available for the local review. [Currency walkthrough](ENGINEERING.md#native-currency-walkthrough)

| Product area | Current evidence | Remaining work to confirm or build |
|---|---|---|
| Personal Home and partnership dashboard | Personal Home shows the member’s position by currency, partnership cards and work awaiting that member. Partnership Home also shows reserve targets, current-period and all-time performance, and reinvestment choices versus posted payouts. | Review the partner capital breakdown, loan and IPO summaries, and links into supporting records with the partners. [Screen requirements](../../PLANNING.md#84-what-each-main-screen-shows) |
| Holdings and timeline | Holdings groups every section and shows its balance or performance, valuation date and physical or native-currency details where applicable. Timeline supports combined filters, pagination, signed postings and correction history. | Review these screens with both partners using the local walkthrough. [Screen implementation](../../src/ui/book-panels.tsx) |
| Custody after a move | The proposal shows the destination holder. The approved move carries the full quantity, unit and chosen custody into the destination. | Review custody wording during the local walkthrough. [Move implementation](../../src/server/moves.ts) |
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

The remaining local workflows can use fictional local accounts. The partners will give feedback after the build phases. Account creation, free-tier eligibility checks, real financial data and secret entry belong to the later stages shown above.

# Local acceptance review

12 December 2026 · Two-partner workspace · Fictional records · Local production build

## What the partners can review

Open a partnership book on **Home**. Select total value, free cash, a performance amount or a purpose’s reserved balance to see the supporting Timeline records. A current-period performance link includes its date range. For an individual asset, open **Holdings → View section postings**. Section filters also follow loan and IPO postings associated indirectly through a loan or deal. Select **Clear filters** to return to the full timeline.

**Book activity** opens issues, pending approvals and the signed-in writer’s own saved drafts. The latest section check identifies the section, statement date and result. Estimated holding values are marked in the portfolio. Loan and IPO summaries include linked borrowers, overdue loans, amounts written off, funding and outstanding amounts by section, and open rounds. Partner capital shows contributions, share of contributions, withdrawals, allocations, payouts and reimbursements due.

**Checks → Book change history** lists book events in reverse recording order. It includes the action, affected table, timestamp, actor when available and changed field names. Older and newer controls page through the records. Book membership governs access. Private profile and payment-method events belong to separate personal histories. For the amounts or evidence on a posting, open its Timeline card.

## Screen and role coverage

The screen test opens all twelve workspace tabs in a narrow Chrome viewport for each of three roles. It checks the requested heading and book, visible alerts, export availability, and selected role-specific controls. The workflow suite separately submits transactions, votes, corrections, target edits and other actions through the browser or API.

| Area | Local acceptance evidence |
|---|---|
| Entry and private access | Closed registration, onboarding, invitation acceptance, separate personal books and unrelated-account denial. |
| Home, Partnerships and Holdings | Personal totals, partnership cards, purpose targets, period comparisons, profit choices, grouped sections, foreign statements and physical custody on round-trip moves. |
| Add entry and Approvals | Draft, preview, confirm, retry, vote, posted corrections and locked periods. Viewer sees read-only feedback on Add entry. The assistant and loan payment settings follow writer access. |
| Loans and Joint deals | Borrower-only records, reported payments, agreements, co-funded loans, recoveries, settlement, revisions and participant copies into another book. |
| Timeline and Checks | Signed posting lines, date and person filters, purpose and measure drill-downs, check history, disputes and book audit pagination. |
| Setup and exports | Admin opening date, writer setup forms, imports, native-currency records, and reader downloads in CSV and Excel. |
| Me and Notifications | Both screens open for all three book roles. The workflow suite exercises personal exports, visibility changes and scheduled jobs. Real inbox delivery and device push need separate hosted verification. |

[Screen and role test](../../tests/e2e/screens.mjs) · [Two-partner workflows](../../tests/e2e/workspace.mjs) · [Timeline and viewer cases](../../tests/e2e/currency.mjs)

## Verification boundaries and owner review

The automated checks exercise fictional data and browser-sized phone layouts. They do not establish that every visual preference, physical device or hosted integration has been accepted. The shared entry form groups book-currency amounts as they are typed and displays them in words. Some setup actions live in the Setup tab, while creating loans, deals and members follows their respective approval or invitation workflows.

The partners can now try the [two-window walkthrough](ENGINEERING.md#a-short-review-both-partners-can-repeat), then give their suggestions together. No external account or API key is required. The [owner checklist](NEXT-STEPS.md#what-the-two-partners-need-to-do-manually) covers later private staging, device checks and real opening balances.

## Recorded results

The production build, static checks, unit tests, database suite and two-partner Chrome suite passed. All 36 tab-and-role combinations opened the expected book and screen. Browser tests also followed a reserve link into its postings, verified that a viewer could read book change history, checked audit pagination and entered ₹1,23,456.78 with the matching words hint. The worked example reconciled to ₹1,67,100 and the differential suite found zero mismatches across 2,640 operations and 480 dates. The restarted local preview returned a healthy response.

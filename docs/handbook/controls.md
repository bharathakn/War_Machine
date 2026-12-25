# History, review and fixing mistakes

[Handbook](README.md) · [Practice checks](practice.md)

## Trace a transaction

Open a bank or holding. **Add entry** and **Full timeline** appear above its history. Choose a type filter, expand a transaction for the explanation and use the minimise control for long lists. History is ordered by effective date, newest first, with sequence distinguishing same-day activity. Use older pages when needed.

**Timeline** gives the book-wide view. Narrow the date range, person, section or kind. A link from a dashboard metric can apply filters. Expand the entry to see its reason, affected accounts and recorded changes. A single action can affect several lines. For example, an investment deposit with a charge changes cash, investment cost and spending. Adding every displayed amount together counts the same money multiple times.

A superseded item, its reversal and its replacement can all appear in the history. Follow their links before interpreting them as separate activity. A valuation revises the estimate of an asset. A bank line changes recorded cash. For the table and query logic see [transaction details](../../src/ui/book-panels.tsx) and [timeline](../../src/server/timeline.ts).

## Who has to approve?

1. A preview shows the proposal. Confirmation may post directly or move the command to **needs approval**. Examples requiring review include opening partner capital, classification of a difference, capital withdrawal, payout and profit splitting. Activity touching a locked period has additional review.
2. Eligible active admins and members receive votes. The submitting member’s vote begins approved. A viewer does not vote. Open **Approvals** as the other person, inspect the amounts, dates, reason and affected members, then decide.
3. In the ordinary vote flow, a decline rejects the proposal. Otherwise it stays pending until all required votes are in. For an approved proposal, use the available recording action and check Timeline. Approval and posting are separate states. A changed preview requires another review.
4. A waiting period is calculated from the book setting. Any override is subject to the database checks and a reason. It is not a routine substitute for a second person’s review.

## Pick the right correction

| Problem | Where to act | Verify afterward |
|---|---|---|
| Saved but unconfirmed entry | Add entry → Saved drafts → Edit or Delete draft | No unintended posted entry. |
| Misnamed account or party | Edit on the record or management panel | The existing history stays associated with the record. Loan display names follow the borrower. |
| Incorrect eligible financial amount | Expand the entry and use its edit or correction action. Provide a reason. | Check original, reversal, replacement and later balances. |
| Duplicate posted entry | Use the permitted reverse/delete action. Use restore if the reversal was mistaken. | Net effect is undone or reapplied. The audit evidence remains. |
| Wrong investment statement | Correct the valuation by replacing or voiding it | Inspect the new latest value and previous revision. |
| Incorrect completed IPO | Use the round’s revision or archive controls | Check profit, settlements and affected banks, including later activity. |
| Unwanted account, heading or loan | Use that record’s management action | Resolve active balances or dependencies if blocked. Unlinking a registered bank differs from archiving the section. |
| Unwanted partnership | Admin opens the partnership, chooses Delete partnership and enters its exact name | Removed from members’ dashboards and totals. Pending invitations are cancelled. Admin can restore from deleted partnerships. |

A missing control can reflect the current role, ownership, record status or a dependency. An acknowledgement, dispute, correction request and posted correction have distinct effects. If another member entered something questionable, attach a clear reason to the dispute or request and follow it under **Checks**. Do not correct a difference by silently adding unrelated income.

## Checking a statement

Open **Checks → Check a balance**. Select the section, statement date and actual balance. Use the same date and reporting basis for both figures.

* **Exact** compares a single section with the entered actual figure. A ₹10,000 statement against ₹9,800 expected leaves a ₹200 difference.
* **Whole account** uses the linked sections of a registered bank. The account must be registered by you and cannot include untracked outside money for this check.
* **Covers portion** checks whether the bank covers the tracked portion. A surplus is acceptable. A shortfall is a mismatch.

A mismatch creates an issue. Investigate missing entries, duplicate transfers, fees, dates and valuation changes. Resolve the issue with an explanation and repeat the check. Recording a check does not post a balancing transaction. Inspect audit history for who changed records.

**Implementation** · [Book checks and votes](../../src/server/books.ts) · [Correction eligibility](../../src/server/corrections.ts) · [Record management](../../src/server/records.ts) · [Approval procedures](../../db/migrations/14_actions.sql) · [Archive](../../db/migrations/30_partnership_archive.sql)

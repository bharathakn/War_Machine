# How the numbers are calculated

[Handbook](README.md) · [Daily entries](money.md) · [Profit splitting](profit.md)

## Start with the question

**How much cash is in a bank?** Open that bank. **How much of it can we use?** Check free cash and restrictions. **How much is the whole book worth?** Include investments, receivables and obligations. **How much belongs to one member?** Open their capital card. Those four answers need not match.

The reporting functions are in [migration 16](../../db/migrations/16_reporting.sql). The following describes the Codex calculations through migration 38. Use the same book, date and currency when comparing them.

| Figure | What flows into it |
|---|---|
| Bank | Sum of the book’s cash postings. |
| Free cash | Cash without a purpose assignment. |
| Reserved | Cash tagged to a user purpose, including older records. A goal progress bar does not itself tag cash. |
| Held for others | Cash assigned to a held purpose. It can already be in the bank total. |
| On hold | Separate on-hold balance. It is outside ordinary cash until released. |
| Invested | Sum of estimated section values from the valuation calculation below. |
| Blocked | IPO funds still blocked plus the carrying amount of allotted IPO shares. |
| Lent out | Loan receivables combined with signed funder-at-risk balances. The result can differ from total borrower principal. |
| Owed to us | Deal funds sent plus positive settlement balances grouped by deal and side. |
| Owed by us | Obligations to members, outside sides and funders, pending deal balances and negative settlements expressed as amounts owed. |
| Interest and spending | Recognised interest income and recorded spending. They already contribute to the result. |
| Realised result | The negative of the signed sum of income and expense accounts. |
| Unrealised result | Estimated investment value minus remaining cost. |
| Partner capital | Contributions minus withdrawals plus signed allocations minus payouts. Reimbursements owed are tracked separately. |
| Total value | Signed asset and liability balances plus the unrealised adjustment. Investment cost is already inside assets. Adding the entire estimated value again would double-count it. |

## Why some signs are reversed

Each ordinary posted entry has balancing lines. The accounting sign depends on the account. The review screen translates those signs into an increase or decrease that makes sense to the person recording the event. Compare [entry recipes](../../src/domain/commands/recipes.ts) with [review formatting](../../src/domain/money/review.ts).

| Example | Stored effects in rupees for illustration | What the owner should understand |
|---|---|---|
| ₹1,000 contribution | Cash +1,000 and contribution −1,000 | Cash and the partner’s capital each increase ₹1,000. |
| ₹100 fee | Cash −100 and spending +100 | Cash and net profit each fall ₹100. |
| ₹500 other income | Cash +500 and income −500 | Cash and profit each increase ₹500. |
| ₹1,100 simple repayment | Cash +1,100, loan receivable −1,000 and interest income −100 | Only ₹100 is interest. The remaining principal falls ₹1,000. |
| ₹950 recognised IPO share | A credit of 950 to the book’s profit account within the finalisation entry | Our earned share is positive ₹950. Money payable to the other side is a separate obligation. |

A draft may include more than one line for the same bank. Check the bank’s net change and the resulting balances. A reversal offsets earlier effects. A valuation can change a figure without any cash line.

## Dated estimates and ordering

1. Sum asset cost lines through the requested date and, when supplied, the ledger sequence cutoff.
2. Find the latest non-void valuation still valid at that cutoff. A replacement supersedes an older statement. With no valuation, use remaining cost.
3. With a valuation, add subsequent movement value changes in date and position order. The estimated value is bounded below by zero. Reversals retain the original movement’s position for this calculation.
4. Compare the estimate with remaining cost to get unrealised gain or loss.

Example: ₹4,000 remaining cost, a statement of ₹4,500 and a subsequent ₹1,000 deposit give estimated value ₹5,500, cost ₹5,000 and unrealised gain ₹500. A fresh statement of ₹5,300 changes the estimate and reduces the unrealised gain to ₹300. The deposit is already reflected in the new statement.

## Precision and allocation

The [engine](../../src/domain/money/engine.mjs) uses integer minor units. ₹12.34 is stored as 1,234 paise. JPY amounts in this application use zero decimal places. Do not assume every currency has two. Unit replay uses a scale of 10¹². A percentage weight uses a scale of 1,000,000. These scales serve different purposes.

The engine’s division helper rounds halves away from zero. Weighted allocation uses the largest remainder. It works on the absolute amount, assigns whole minor units, then gives leftover units to the largest fractions. Ties follow calculation order. The sign is restored for losses. A ₹10.01 equal split in two therefore yields ₹5.01 and ₹5.00. The two shares total exactly ₹10.01. Rearranging cards does not change the participant order used in the calculation.

## When two views disagree

Check book, date, currency, latest valuation, outstanding approvals, superseded entries and the scope of the report. Compare a section’s timeline to the underlying lines before comparing the dashboard as a whole. Capture a synthetic example and run [the differential tests](../../tests/database/diff.test.mjs) when changing replay or SQL totals.

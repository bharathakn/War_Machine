# Opening a book and recording daily money

[Handbook](README.md) · [All entry types](commands.md)

## Choose the first day carefully

Use **Setup** to choose the date from which you will keep records. Prepare the balances as of that boundary. Decide together whether a particular transaction is already included. Entering it both in an opening balance and as a later entry counts it twice.

Create the necessary sections, member relationships and parties first. In **Add entry**, choose the corresponding opening action. Use the book start date and mark each opening amount **verified** or **estimated** according to the evidence. Current Codex uses separate entries.

| Opening action | What to provide | Effect |
|---|---|---|
| Opening bank balance | One bank and its starting balance | Places existing cash in the book. |
| Opening investment | Account, remaining cost, current value and quantity when tracked | Records the cost and valuation separately. |
| Opening loan principal | Borrower, loan section, responsible partner, remaining principal and applicable terms | Creates a receivable without paying the money out again. |
| Opening money on hold | Hold section and amount | Identifies existing restricted funds. Avoid also counting them in cash. |
| Opening amount owed to a partner | Partner and unpaid amount | Records a liability to that partner. |
| Opening partner contribution | Partner and starting capital | Records that member’s stake through approval. No second bank deposit. |

An **opening difference** means the opening entries still have an unmatched amount. Compare cash, cost, principal owed, obligations and capital against the source records. Current investment value can differ from cost. Correct missing or duplicated entries first. Only use **Classify opening difference** for an understood historical profit or loss with an explanatory note and approval. An unresolved difference blocks profit splitting. There is no general import of a complete starting position in this branch.

## How an entry becomes real

1. Confirm the current book. Open **Add entry** or an action in a specific account. The account shortcut may preselect or constrain the action.
2. Enter the effective date in **DD/MM/YYYY**, choose the people and accounts, and enter the amount. Use **Note** for the reason, such as “For the next IPO”. A savings goal is separate.
3. Select **Preview entry**. Read the affected accounts, the direction of the change and the resulting balances. Pay attention to which currency is shown.
4. Edit if necessary. Use **Confirm entry** once. If a vote is required, follow [Approvals](controls.md). Check Timeline for the recorded result before retrying.
5. An unconfirmed preview can appear under **Add entry → Saved drafts**. Expand the dated item to confirm, edit or delete the draft. Deleting a draft does not reverse a posted entry.

## Which action fits?

| Event | Action | What changes |
|---|---|---|
| Partner puts ₹5,000 into the partnership | Member contribution | Bank and that partner’s capital rise by ₹5,000. No profit. |
| Partner takes capital back | Capital withdrawal | Bank and that member’s capital fall after approval. |
| Pay out an allocated share | Profit payout | Bank and retained capital fall. Check the split choice first. |
| Partner pays a business bill personally | Out-of-pocket expense | Records spending. Choose contribution or owed back depending on the agreement. |
| Pay the partner back | Reimburse a partner | Reduces the amount owed and cash. The expense was already recorded. |
| Partner leaves a reimbursement in the book | Convert reimbursement to capital | Moves the obligation into capital without a cash transfer. |
| Bank fee or unrelated receipt | Expense or fee / Other income | Changes cash and result. Other income requires a note. |
| Money temporarily restricted | Place money on hold | Moves cash to a hold. Release returns it, forfeiture records spending. |

## Moving money

Open **Cash & Bank → Transfer funds** or open the source account and choose the transfer action above history. Pick a different destination, select a date, enter the amount and review both banks. ₹3,000 moved from A with ₹15,950 to B with ₹0 leaves A with ₹12,950 and B with ₹3,000. The combined balance stays ₹15,950 before any separately recorded conversion difference.

The source must have sufficient available money for the selected date. Later activity can restrict a backdated transfer. A transfer inside a book differs from moving an entire holding between books. For a currency conversion inspect both amounts, the exchange rate and any difference classified as a charge or gain.

**Implementation** · [Entry form](../../src/ui/entry.tsx) · [Dates](../../src/ui/date-input.tsx) · [Postings](../../src/domain/commands/recipes.ts) · [Server checks](../../src/server/commands.ts) · [Review labels](../../src/domain/money/review.ts)

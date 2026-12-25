# Partner capital and profit splitting

[Handbook](README.md) · [Voting and corrections](controls.md)

## Explain a partner’s number

Open **Partnership → Partner capital** and select a person. Use their history to trace original contributions, deductions and allocated results. Compare dated entries to Timeline. Reimbursements owed to a partner are separate from capital. A contribution percentage describes the original input. It need not match the agreed profit percentage.

| Person | Original contributions | Equal share of ₹950 | Capital after retention |
|---|---:|---:|---:|
| A | ₹15,000 | ₹475 | ₹15,475 |
| B | ₹4,000 | ₹475 | ₹4,475 |
| Total | ₹19,000 | ₹950 | ₹19,950 |

This example has no withdrawals or payouts. Retaining profit changes each partner’s capital. It does not create an additional bank deposit. If A later takes ₹200 of this allocation, A’s capital becomes ₹15,275 and the bank loses ₹200. The original contribution remains ₹15,000.

## Close a period

1. Reconcile bank accounts, loans, IPO settlements, expenses and any valuation dates. Resolve the opening difference. Make sure the intended partners have joined by the closing date. The server includes active admins and members joined by that date. Viewers are excluded.
2. Scroll below Recent activity to **Profit splitting**, just above Export this book. Open it for the form and **Split history**. When all dates through today are locked, the screen shows when the next period begins.
3. Check the suggested start. The first period starts at book opening. Subsequent periods follow the last lock. Choose a financial year ending 31 March, calendar year ending 31 December or a custom close. The current period cannot run past book-today.
4. Choose realised results or include unrealised changes. Valuation changes can reverse later. Review the preview for earlier adjustments and previous amounts carried forward.
5. Choose a method and inspect each share, including any losses or rounding. Confirm, complete approvals and ensure the approved split is recorded. Check history, both capital cards and the unchanged bank balance.
6. For a payout expand the recorded split. Under **My choice**, retain all or enter the total to withdraw. Save the choice, then record the actual payout against the allocation. Check **Paid** and **Available to pay**. A saved choice alone moves no money.

## Five methods

| Method | Basis | Common surprise |
|---|---|---|
| Equal shares | Same weight per eligible member | Unequal contributions can still produce equal profits. |
| By contribution | Positive original contributions less withdrawals at period end | Retained earnings are not a new contribution for this weight. |
| By time and amount | Contribution and withdrawal history weighted by time in the book | A late deposit receives less time weight. |
| By units | Replay of dated flows, valuations, ownership units and prior checkpoint | Missing or unusable unit history can prevent this method. |
| Custom percentages | Agreed weights in the displayed member order | Values must sum to exactly 100%. Check names before confirming. |

## How the engine avoids sharing a gain twice

The calculation starts with the change in realised profit for the period and any earlier realised result still unallocated. It then adds the closing carried amount and subtracts the previous carried amount. Including unrealised results sets the closing carry to the current unrealised value. Realised-only limits the prior carry to the range between zero and the current unrealised value.

If ₹500 of unrealised gain was already shared, and it becomes ₹500 realised with no remaining unrealised gain, the calculation includes ₹500 realised and removes ₹500 prior carry. That gain contributes zero a second time. Allocation uses integer minor units. Preserve the engine’s rounding and verify that member shares sum to the result.

**Troubleshooting** · An unresolved opening difference, overlapping period, lack of eligible participants, unusable unit replay or invalid custom percentages can block a split. A locked period requires review for later changes. Never post a new contribution to simulate the same profit again.

**Implementation** · [Split form](../../src/ui/profit-splitting.tsx) · [Choices](../../src/ui/profit-choices.tsx) · [Period calculation](../../src/server/profit.ts) · [Allocation and replay](../../src/domain/money/engine.mjs) · [Payout checks](../../src/server/payouts.ts) · [Browser coverage](../../tests/e2e/payout.mjs)

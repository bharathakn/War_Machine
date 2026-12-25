# Starting with an existing partnership or personal ledger

## Keep testing separate

Use **Create partnership → Bring in balances from an existing partnership** to try the workflow with a new book. Existing books keep their activity. For an empty book or personal ledger, open **Setup → Opening balances**. An existing ledger with posted activity cannot have another starting position placed on top of it.

For a completely separate local workspace, first initialise the normal local installation with the two allowed email addresses as described in the [README](../../README.md). With Docker running and Node 24 selected, run the following from the project directory.

```sh
npm run build
npm run local:fresh -- trial
```

Open [the separate local preview](http://127.0.0.1:3001). It uses the same signup email allowlist with a separate database, file directory, local inbox and sign-in keys. Register again in this workspace. The terminal prints the local mail command for retrieving the verification link. Keep the printed link private.

Stop the separate preview with Ctrl+C. Use the same command and name to reopen it. Use another name, such as `trial2`, for an empty workspace. Only one of these named previews can use port 3001 at a time. The standard preview at [localhost](http://localhost:3000) uses the original database. This workflow leaves all existing records intact.

## Record the handover

1. Pick **Today**, **Start of financial year** (1 April) or **Custom date**. Use balances at the start of that day, before the first transaction you will enter. If the only figures you have are today’s balances, select today. Do not date today's figures back to April.
2. In a partnership, save the draft, invite the other member in Setup and reopen the form once they have joined. Each active partner gets one capital row. A personal ledger has its own separate opening.
3. For each person enter original contributions, capital withdrawn and previously allocated earnings still invested. For an allocated loss, use a negative retained amount. Exclude profit already paid out. The sum after these adjustments is opening capital.
4. Add each bank or cash balance, money on hold, investment, commodity and outstanding IPO. Count each rupee once. Exclude blocked money from available cash. Use the account holder's name for later IPO matching.
5. Enter the original purchase cost in the book currency. For foreign investments enter the statement value and exchange rate at handover. This workflow assumes the partners have settled all pre-start gains and losses. The opening value becomes the basis for subsequent performance. The original cost stays in the snapshot and full export.
6. For a loan given, enter remaining principal, borrower, manager and any original date, due date and rate. The original date is retained. An overdue balance stays overdue. A new interest schedule begins at handover for an active interest-bearing loan. No previous payments or interest are recreated. For a loan taken, enter the lender and outstanding principal. Enter unpaid pre-start interest separately if needed.
7. **Save draft** keeps work in progress. **Clear draft** removes the unposted figures from the form. Neither affects balances. **Review balances** shows all rows, estimates, totals and the difference.
8. Check that assets less liabilities equal opening capital. If they differ, edit the figures, save the draft or explicitly carry the exact difference as unresolved. It does not create income or a contribution. New activity can continue while profit splitting is blocked.
9. **Request approval** sends the snapshot to the other members. After all approve, an administrator chooses **Approvals → Starting position → Record approved entry**. Single-member books post directly after confirmation. A posted snapshot is permanent. Use another book for a new trial.

## After handover

- **Setup → Opening difference** shows the remaining gap. If a missing opening item explains it, use **Add entry** to enter only that amount on the start date. Only classify a confirmed, previously unallocated profit or loss. A classification affects the next profit split.
- **Loans** accepts payments for opening loans. Under **Borrowings and receivables**, draw more, repay principal and optional interest, or collect a receivable. Borrowing principal does not count as income. A principal repayment does not count as spending.
- **IPOs → Opening IPO balances** records a release of cost and net proceeds. Use equal amounts for a refund. Only the difference changes profit. This is a carried balance for the book’s share and does not reconstruct earlier IPO applications or settlements.
- **Setup → Import a spreadsheet** accepts older CSV or Excel rows as history. Rows before the tracking date have no ledger effect. Review later rows separately to avoid recording them twice.
- **View opening balances** shows the recorded snapshot. **Export this book** includes a StartingPosition sheet or CSV. The current book totals include activity since the snapshot.

## Example using test figures

Two members bring in ₹15,000 and ₹5,000 of net capital. They have ₹5,000 cash, ₹11,000 invested, ₹5,000 lent, ₹1,000 receivable and ₹1,000 in an IPO, and owe a lender ₹3,000. Assets total ₹23,000. Net value and capital are both ₹20,000. Opening profit is zero. Recording a ₹2,000 principal repayment moves that amount from loans to cash without creating profit.

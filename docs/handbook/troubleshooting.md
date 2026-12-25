# Troubleshooting by symptom

[Handbook](README.md) · [Controls](controls.md)

## Before retrying a money action

Check the current book, effective date, currency and Timeline. Check **Saved drafts** and **Approvals**. A lost browser response can follow a successful post. Do not start a duplicate entry until you know whether the first one was recorded.

| Symptom or code | What to check first |
|---|---|
| Login fails or registration is closed | Check the permitted address, verification email, configured hostname and session. Use password reset if needed. Google sign-in appears only when configured. |
| A partnership is missing | Check which person is signed in, pending invitations, claim decisions, membership and archived partnerships. |
| A field has no options | Check the correct book, applicable section type, currency and active records. Create missing prerequisites in Setup or the category. A name in one book does not create the same record in another. |
| START_DATE_REQUIRED or USE_START_DATE | Set the start date. Opening entries must use that date. |
| DATE_OUTSIDE_BOOK | Compare the entry date with the opening date and today in the book time zone. Also check period start for splits. |
| INVALID_LOAN_TERMS | Check percentage versus fixed interest fields, term and EMI method, and due date relative to the loan date. |
| ONLY_LENDING_PARTNER | Review the loan manager and who owns the chosen payment details. |
| Bank balance is positive but a transfer fails | Check the eligible balance on that date and later dates, restrictions, currency and that the accounts differ. |
| No eligible IPO bank | Check the applicant’s holder name, date, responsible side, funds by side and amount. A partner-side application can use the partner’s bank without blocking funds locally. |
| IPO profit looks different from cash | Compare gross proceeds, sale fees, cost, outside shares and settlement payments. Read the [worked example](ipo.md). |
| PREVIEW_CHANGED or APPROVED_PREVIEW_STALE | Refresh the book and compare effects again. An old approval cannot silently authorise a changed outcome. |
| OPENING_UNRESOLVED | Reconcile opening entries and verified historical differences before splitting. |
| PERIOD_OVERLAP or no new period | Check the last locked day. The next split cannot overlap. |
| NO_PARTICIPANTS or NO_WEIGHTS_CHOOSE_EQUAL_OR_CUSTOM_SHARES | Check membership on the closing day and eligible contribution balances. Confirm the agreed method with the partners. |
| UNITS_UNAVAILABLE | Review the dated unit history and prior checkpoint before selecting an alternative method. |
| FILE_SIZE, FILE_QUOTA or unsupported file | Check [file limits and formats](reports.md). Import and evidence uploads use different paths. |
| Rate limit or temporarily unavailable | Wait before retrying. Check the server, job or connection state. The health endpoint alone only returns a simple status. |
| A feature appears after changing branches | Identify the running server, build and database independently. See [local operation](operations.md). |

## When delete is blocked

Resolve dependencies using the appropriate business action. Never invent a transfer or write-off to make a record disappear.

| Record | Common blockers |
|---|---|
| Bank or asset section | Registered account still linked, nonzero money by purpose, remaining native balance, quantity, estimated value, active deal or loan. |
| Heading | Active sections still assigned. Reassign them in Holdings first. |
| Purpose | Funds still reserved under that purpose. Inspect older entries before changing them. |
| Party | Linked identity or related activity. Check loans and deal participation first. |
| Loan | Loan still open, pending payment reports or outstanding co-funder balances. |
| IPO partnership | Child deals or linked relationships. Review each round and its settlement history before attempting archive. |
| IPO round | Wrong role, linked copies, pending approval, protected posting or another round depending on held funds. |
| Entire partnership | Admin permission and exact name confirmation required. Archive affects every member. |

For agents, trace the returned code through [HTTP mapping](../../src/server/http.ts), [record checks](../../src/server/records.ts), [book handler](../../src/server/books.ts) and [IPO reversal SQL](../../db/migrations/33_ipo_full_reversal.sql). When reporting an issue, include a minimal fictional reproduction and the actual code. Avoid raw request dumps.

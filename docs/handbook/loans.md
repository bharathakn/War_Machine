# Lending, scheduled payments and borrower access

[Handbook](README.md) · [Loan commands](commands.md)

## First loan

Open the correct book → **Loans → Add borrower**. A borrower is a named party. Invite or link the person separately if they need access. Open **Give a loan** inside Loans. Have the opening date, a bank in the book currency and the borrower ready.

| Input | How to decide |
|---|---|
| Date | Day the money went out for a new loan. Use the opening workflow for an earlier loan. |
| Bank | Account actually funding the loan. Check available funds and currency. |
| Loan section | Container for the loan. The first new loan can offer automatic creation during preview. With an existing section use the appropriate one. |
| Borrower / partner | The person who owes money / the member responsible for managing it. |
| Amount | Principal, excluding expected future interest. |
| Interest basis | None, monthly percentage, annual percentage, fixed monthly amount or fixed total. Use the rate for percentage terms and the fixed amount for fixed terms. |
| Repayment style | Free form, monthly interest, EMI or lump sum. EMI means a recurring instalment. Choose flat or reducing and specify the term. Fixed interest and reducing EMI cannot be combined. |
| Term and due date | Number of months and repayment date as applicable. A due date earlier than the entry is invalid. |
| Agreement and reminders | Choose whether to create agreement evidence and whether to request reminders. Review any borrower-facing payment details. |
| Other funders | Enter outside participants and the principal and interest portions they supply or receive. The book carries the remainder. |

Review the preview, confirm and check the borrower card, bank history and outstanding principal. A simple ₹5,000 loan converts ₹5,000 cash to a receivable. It does not create ₹5,000 spending. A future interest schedule is separate from interest actually received.

## Date troubleshooting

If the book opened **1 December**, a new loan dated **29 November** fails the entry-date check even with a valid **29 December** due date. A December entry on or before book-today can have a later due date. Book-today uses the book time zone. For a new EMI loan, an explicit due date must also match the effective date plus the term in months. A mismatch can produce DUE_DATE_MISMATCH. Check the entry date before changing any repayment terms.

For an existing receivable use **Opening loan principal** on the start date with the outstanding amount. Set up the loan section first if needed. This carries principal into the book without a new disbursement. The opening date anchors this record. Do not expect Codex to reconstruct past interest periods, original payments or an earlier disbursement from that one value.

## Servicing the loan

1. Review outstanding principal, overdue status, next due information and receipts. The engine uses dated terms, recorded payments and waivers. An annual percentage is converted to a monthly rate for the schedule. A flat EMI and reducing EMI can produce different interest.
2. **Record payment** into the receiving bank. Separate principal from interest. For ₹1,100 received against ₹5,000 with ₹1,000 principal and ₹100 interest, the bank rises ₹1,100, principal becomes ₹4,000 and interest income is ₹100 in a single-funder case.
3. For a shared loan inspect funder balances. Principal distribution and interest sharing can differ. Paying a co-funder records the onward payment separately.
4. The manager can change terms, manage shared payment details or handle closure subject to permissions. Waiving a scheduled component and writing off the remaining receivable are different operations. Changing the manager requires a reason.
5. If a borrower reports a payment, verify the bank receipt. Review the pending report and record the linked payment or reject with a reason. Avoid posting it independently as well.
6. On closure distinguish principal still owed from a write-off. A later recovery records actual cash received. Reopening requires a reason and may require a decision about the closing payment. Recheck outstanding principal after any prior recoveries.

## Shared side

An invited borrower can review the information shared with them, including accessible history and agreements. Agreement acceptance and repayment reporting are separate from lender confirmation. A linked borrower view in a personal ledger differs from manually creating a general borrowing account. Check both logins for privacy, agreement evidence, PDF access and report status.

**Implementation** · [Lending UI](../../src/ui/lending.tsx) · [Shared loans](../../src/ui/shared-loans.tsx) · [Terms](../../src/server/loans.ts) · [Schedule engine](../../src/domain/money/engine.mjs) · [Funding](../../src/server/funding.ts) · [Reopening](../../src/server/reopen.ts) · [Sharing](../../src/server/sharing.ts)

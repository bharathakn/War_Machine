# Accounts, access and privacy

[Handbook](README.md) · [Local setup](operations.md)

## Two logins and one shared book

1. Configure the two permitted email addresses for closed registration. Each person registers and verifies their own account. The demo can create verified fictional accounts instead.
2. Complete onboarding. Use the profile menu to edit your name and profile. **Me** contains personal settings, visibility, notification preferences, payment details and account controls. Your display name, username, bank holder name and IPO applicant label serve different purposes.
3. Create the partnership with the correct reporting currency and time zone. The creation form offers INR, USD, EUR, GBP, AED, SGD, CAD, AUD and JPY. Expand **Set up the ledger now** to supply an opening date, bank name and optional loans section. This creates structure only. Record balances separately. Invite the second person through the partnership controls in **Setup**. Check the invitation type and recipient before sharing the link.
4. The recipient opens the invitation in their own session and reviews it. Check pending invitations and any claim awaiting a decision. Confirm the person appears with the intended role before entering shared figures.
5. Test with two browser profiles. Signing the second person into the first window can replace the session you intended to use for comparison.

## What another person can see

| Relationship | Scope |
|---|---|
| Personal owner | Own private ledger. Joining a partnership does not give other members access to this ledger. |
| Partnership admin | Shared book and administrative actions including membership, settings and partnership archive. Some actions still require votes. |
| Active member | Shared book, ordinary permitted entries and eligible votes. Loan management and some record changes have additional ownership checks. |
| Viewer | Read access within the permitted book. Excluded from voting and profit split participants. |
| Linked borrower or deal side | The projection shared for that relationship. A claim or invitation does not by itself confer full book membership. |

The local two-address setting controls registration. It is independent of access to a book. Some sharing workflows in the tests use a third fictional login in an isolated environment. Creating a borrower or IPO partner by name does not create a login or send them money.

## Personal information and sharing

* Adjust name search and visibility deliberately. Searching for someone and approving a claim are different steps.
* A lender can select payment details to share with the borrower. Verify the destination before enabling it. The lending partner manages that selection. Keep personal payment methods separate from the book’s bank sections.
* Inspect what the recipient sees from their own session. Shared-loan history, agreement access and linked IPO copies have distinct rules. See [loans](loans.md) and [IPOs](ipo.md).
* A personal data export is separate from a book export. Treat both as sensitive. Account deletion has a request and cancellation path with a read-only period. Removing a login, leaving a relationship and archiving a partnership have different consequences. Do not use them interchangeably.
* On a shared computer, sign out when finished. Keep local verification messages and demo credentials outside Git.

**Implementation** · [Authentication](../../src/server/auth.ts) · [Sign-in](../../src/ui/sign-in.tsx) · [Account tools](../../src/ui/account-tools.tsx) · [Payment methods](../../src/server/payment-methods.ts) · [Shared views](../../db/migrations/15_shared_views.sql) · [Deletion](../../db/migrations/17_deletion.sql) · [Policies](../../db/migrations/18_security.sql)

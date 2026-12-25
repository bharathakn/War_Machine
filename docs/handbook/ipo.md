# IPO partnerships, applications and settlement

[Handbook](README.md) · [Book-level profit splitting](profit.md)

## Which partnership am I looking at?

A **book** belongs to the people maintaining their accounts together. An **IPO partnership** inside it describes how that book and another side share deals. An **IPO deal** in the interface is one **round** in the code. It can have multiple applications. An **application account** identifies the applicant. The **bank** is the actual source or destination of cash.

Example path: Shared book → IPOs → Partner V → Example Engineering → Record application. If you open Partner S, you see that partnership’s rounds. Eligible application accounts belonging to your own side can be common to V and S inside the same partnership book. The personal ledger is separate.

## Prepare the participants

1. Open **IPOs → Create partnership**. Enter the partner’s name. Use **More options** for additional sides or custom ratios. Blank percentages mean equal shares. Custom values follow the displayed order and must total 100%.
2. Open the partnership and check **Profit sharing**. The ratio defines entitlement to the result. Who paid for an application is a separate question.
3. Add the applicant under **Application accounts**. Check the holder on the bank account. The eligibility check compares holder names after Unicode normalisation, trimming, collapsing spaces and ignoring case. A bank nickname alone is insufficient. Initials and different spellings may need correction.
4. Choose **Add IPO deal** and enter the IPO name and opening date. Expand its card. The opening date is the earliest date for events in that round.

## Follow the money

| Action | What to record | What to check |
|---|---|---|
| Transfer funds | Sender, receiver, amount and bank when our cash moves | Cash received for another side is restricted to that funding context. |
| Record application | Applicant, date, full block and funding side or breakdown | The form matches eligible banks. Check the selected account when more than one qualifies. |
| Record allotment | Select application and result. Enter shares and **Total allotment cost** for allotted shares. | Cost means the amount used to buy all allotted shares. With ₹15,000 blocked and ₹14,000 allotted, ₹1,000 is released. |
| Sell shares | Application, quantity, collecting side, gross proceeds and sale charges | Check the net receipt. Do not post the same fee again. |
| Record charge | Separate deal expense and paying side | Use for charges outside a sale. |
| Finalise deal | Review completed activity, result and each side’s entitlement | Check that applications and shares are resolved and dates are in order. |
| Settle | Actual sender, receiver, principal and settlement portions | Compare transfers already made with remaining obligations. Finalisation and movement of cash are separate. |
| Cancel | An eligible open round and reason | Cancellation is a recorded state. Archive and restore use different controls. |

### Why an application bank might be unavailable

For an application handled by another side, the form explains that the partner’s bank is used. That application does not block money locally. For our own applications, matching uses the applicant’s **holder name**, which can differ from the account label.

The server checks book-currency banks and the lowest relevant balance from the application day through later entries already recorded. An account showing ₹15,000 today may fail for a different date. The bank total must cover the block. Our portion needs unrestricted cash. Each outside portion needs money held for that specific side. Funding portions must be positive and add to the requested block. Check the holder, date, bank, section status and funding breakdown before trying again.

### Reading profit and settlement

Suppose our book funded the entire application. The allotted cost was ₹14,000 and the sale was ₹16,000 with ₹100 charges. Net proceeds are ₹15,900. Profit is ₹1,900. At 50/50 our result is **+₹950** and the outside partner earns **+₹950**. If we collected everything, we still owe the outside partner ₹950. Once paid, our original ₹15,000 cash becomes ₹15,950 including the release. Do not add another ₹1,900 as income.

The IPO dashboard shows finalised results and separates our share from other sides. Inside a partnership inspect the individual shares. A pending application is not profit. The book’s own ₹950 can later enter the partnership split. Outside entitlement is excluded from that second division.

## Corrections, deletion and copies

* For a finalised or settled sale or charge use its correction workflow. Supply corrected gross proceeds, fee and reason. A charge-only revision uses zero gross proceeds. Prior payments count toward the recalculated outcome.
* To remove a round, expand it, choose **Delete deal**, check the bank impact and confirm. Eligible reversals include settlement effects on original dates. History stays visible. **Deleted items** offers restore. Check creator/admin permissions, pending approvals, linked records, protected entries and funds used by another deal if blocked.
* **Delete account** is separate. Read the scope warning for shared application accounts. Historical use can restrict removal. Do not delete the parent partnership to correct one round.
* A linked recipient can use **Copies for my books** to preview events in order, choose their own bank and confirm a copy. Later revisions require separate review. Check both sides independently.
* **Download Excel** can scope the report to IPO activity or a selected partnership. See [report contents](reports.md).

**Implementation** · [IPO UI](../../src/ui/deals.tsx) · [Account matching](../../src/domain/money/ipo-banks.ts) · [Dated balances](../../src/server/ipo-banks.ts) · [Events](../../src/server/deals.ts) · [Revisions](../../src/server/deal-revisions.ts) · [Mirrors](../../src/server/mirror.ts) · [Reversals](../../db/migrations/33_ipo_full_reversal.sql) · [Account sharing](../../db/migrations/36_partnership_ipo_accounts.sql)

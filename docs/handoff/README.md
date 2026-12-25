# War Machine · Local build handoff

**19 December 2026 · For the two partners and the next developer**

War Machine currently runs as a private local website. Each partner has a personal ledger and can belong to the same partnership book. You can enter opening balances, record activity, vote on changes, track loans and IPOs, split profit, check a statement and export the books. The local demo uses two fictional people and starts with an empty partnership ledger. Your own opening figures and sign-off are still ahead.

| If you want to… | Read |
|---|---|
| Start from existing balances or open a separate local trial | [Starting position and reconciliation](STARTING-POSITION.md) |
| See what each screen does or place a suggestion against the current behaviour | This build record |
| Run the two-partner review, look up commands and migrations, reproduce tests or understand recovery | [Engineering, local testing and verification](ENGINEERING.md) |
| See the proposed next feature, the outstanding work, model choices and what you personally need to prepare | [Next build and owner checklist](NEXT-STEPS.md) |
| Look up an original requirement or why a rule was chosen | [Product plan v6](../../PLANNING.md) · [Technical specifications](../technical/README.md) · [Requirement-to-design index](../technical/24-plan-coverage.md) |

## What this snapshot covers

The baseline review covered 54 existing project Markdown files. These comprise the root README and product plan, five archived planning files, 26 top-level technical documents, 18 database documents and three technical references. The product plan and technical specifications are dated design records. Their “nothing built yet” statements describe November’s planning stage. This handoff describes the **current working tree**, including local work after commit `f151fad`. The design index maps requirements to specifications. The tests and implementation linked below establish which parts have reached the local website.

| Milestone | What it contributed |
|---|---|
| Product planning · `447a3c5` | The two-book model, money rules, partnership workflows, worked examples and earlier design decisions. [Prior plan versions](../../archive/) |
| Technical planning · `8521a46` | Database roles, ledger structure, financial formulas, approval states, API design, privacy boundaries, testing and recovery plans. [Technical index](../technical/README.md) |
| Initial application and test work · `ea1a52f` and `f151fad` | Local web application, database migrations, domain logic, test infrastructure and deployment configuration. |
| Subsequent work in this checkout | Two-account demo and closed access checks, opening and posting refinements, borrower history and payment details, repeated corrections, co-funded loan reopening, approved physical quantities, two-book moves, exports, and encrypted full-plus-delta recovery. Migration 26 adds completed IPO sale and charge revisions. [Engineering record](ENGINEERING.md) |

## A tour of the current website

Under **My books**, the Dashboard lists your personal ledger alongside every partnership you can open. Follow the breadcrumbs to go back. The current-book selector and workspace navigation sit below the records. The profile menu opens personal settings. [Workspace navigation](../../src/ui/workspace.tsx)

| Screen | What you can do today |
|---|---|
| Sign-in and invitation | Verify an email, sign in, reset a password, complete a profile and claim an invitation. Registering an account and becoming a partnership member are separate steps. |
| Home | See book value, free cash, realised profit and unrealised gain. Inspect holdings, reserve balances, money held for others, outstanding lending, blocked IPO funds, receivables, payables and partner capital. |
| Partnerships | Create or select a partnership. Use its membership controls to invite the other verified address and manage roles. Both partners can access the shared book subject to their roles. |
| Setup | Choose the opening date and set up sections, savings goals, people and accounts. Access spreadsheet review and the eligible personal-to-partnership move workflow here. Enter opening amounts through the entry forms. |
| Add entry | Choose a transaction and describe it in Note. Enter the date and amounts, inspect the preview, then confirm or request approval. |
| Loans | Work with loans in the current book. A linked borrower or co-funder also has a limited view of their own arrangement. |
| IPOs | Create a partner card, open it to see its IPO deals, and expand a deal to record activity or inspect outcomes. |
| Timeline | Filter by section, person, type, date range and record status. Expand a record to see signed postings, notes, evidence and correction history. Writers can acknowledge, dispute or propose a correction. |
| Approvals | Inspect pending requests and the changes they cover. Vote and complete an approved posting where a separate confirmation is required. |
| Checks | Compare a recorded balance with evidence as of a date. Inspect differences and track issues through resolution. |
| Notifications | Read account events. Delivery channel preferences and device push controls are under **Me**. |
| Me | Manage profile visibility, saved payment details, personal export and the account deletion request or cancellation. The deletion flow has a 14-day grace period and preserves shared ledger attribution. |

## What happens to the money

### Starting a book and recording everyday activity

Start on the first day after the last agreed profit settlement. Enter the opening cash, holds, investment cost and current value, outstanding loan principal, payables and each partner’s net contributed capital. Mark opening figures as verified or estimated. Prior profit withdrawn and then paid back in belongs in capital once. The opening difference stays visible for review and any classification needs a reason. An unexplained difference blocks a profit split. [Opening and money rules](../technical/06-money-ledger.md) · [Entry definitions](../../src/contracts/commands.ts)

Open **Cash & Bank → Transfer funds** to record an account transfer. You can swap the source and destination before previewing. Each savings goal follows the combined balance automatically. Holds can be placed, released or forfeited. Each partner can contribute, withdraw capital, receive a profit payout, record a personally funded expense, receive reimbursement or turn a reimbursement into contributed capital. These choices affect different balances. For example, a reimbursable expense leaves the partnership owing the partner until it pays or converts that debt. [Posting logic](../../src/domain/commands/recipes.ts)

Investment deposits and withdrawals record cost separately from market value. A valuation is a dated observation. A sale or withdrawal can realise a gain or loss. Commodity holdings also have a unit, an optional custodian and quantities up to eight decimal places. A withdrawal above the available units is rejected. Reversing the withdrawal restores those units. [Commodity quantity handling](../../src/server/physical.ts) · [Browser and API cases](../../tests/e2e/workspace.mjs)

In **Setup → Add section**, select the currency on the bank, hold or investment statement. In **Add entry**, select that section and enter the native amount and how much one native unit is worth in the book currency. The preview shows both amounts. An opening investment takes separate quotes for cost and current value. For a withdrawal, enter the proceeds at the transaction rate and the cost released at its recorded rate. The home screen shows foreign cash at recorded cost and identifies the latest holding statement and its rate. Expand a timeline item to inspect its original figures. [Step-by-step example](ENGINEERING.md#native-currency-walkthrough)

An eligible section can move between a partner’s personal book and the partnership in either direction. The books and section must use compatible currency, bank earmarks must be cleared and loans and joint deals are excluded. The owner reviews both effects, obtains the shared vote and completes both postings together. A tested holding with ₹1,000 cost, ₹1,300 value and 20.12345678 grams produced ₹300 realised gain in the source and ₹1,300 starting cost in the destination. [Move workflow](../../src/server/moves.ts)

### Loans, borrowers and co-funders

A loan can start as an opening balance or a new disbursement. Terms support no interest, fixed interest, or a monthly or annual percentage. Repayment styles cover free-form, monthly interest, lump sum and EMI with flat or reducing calculations. Payments separate principal from interest. Loan management includes changing terms or manager, waiving a due component, default, closing with principal still owed or written off, recovery and reopening. A reopening preview accounts for intervening recoveries and whether to retain or reverse a closing payment. [Loan model](../technical/07-loans.md) · [Loan commands](../../src/server/loans.ts) · [Reopening](../../src/server/reopen.ts)

Co-funding tracks whose principal is at risk, the agreed interest shares and whether the borrower pays a funder directly or pays through the lender. The latter can put money in the lender’s bank that belongs to someone else. The test with a ₹1,200 payment comprising ₹1,000 principal and ₹200 interest, with a 40% outside share of each, shows ₹480 held for the outside funder until paid. [Co-funding implementation](../../src/server/funding.ts)

The linked borrower sees their terms, schedule, history, payment destination and reports. They can submit proof, withdraw a pending report, respond to a balance and accept an agreement with an emailed code. The lender reviews a reported payment and specifies principal and interest. In the local test, accepting a ₹100 principal repayment changes a ₹1,200 loan to ₹1,100. Both sides can access the agreement receipt PDF. UPI details and QR images tell the borrower where to pay. Actual bank transfers take place outside the website. [Borrower screens](../../src/ui/shared-loans.tsx) · [Agreement and sharing implementation](../../src/server/sharing.ts)

### Entering dates

Type day, month and year in that order, for example `09/12/2026` for 9 December 2026. You can also enter eight digits or use the calendar icon. Forms check calendar dates and any date limits before submission. The API and saved dates still use ISO format.

### Joint IPOs

The IPO dashboard shows the combined net result, this book’s share and the partners’ combined share. Each partnership card lists the participants and their amounts. Open a card for the deal count, net result and each side’s share. Totals use the latest finalised split for each active deal, including settled deals and losses. Open deals do not contribute profit. Paying a settlement does not count the profit again.

#### Bank checks for IPO applications

In **Cash & Bank**, open the bank and use **Edit** to set its account holder. In **IPOs**, select the partnership and set the same full holder name on the application account. The bank name and application label can be different. Matching ignores case and extra spaces.

In **Record application**, enter the date, application account and amount. The form selects the only qualifying bank automatically. If several qualify, choose the one used. **Refresh balances** checks the ledger again. There is no live bank connection. Record any missing deposits or transfers before retrying.

Only cash available to the funding side in the selected bank counts. For split funding, each side needs enough for its own part. A backdated application must also leave enough cash for later recorded days. The server checks again at confirmation. Applications handled entirely by the other side have no local bank movement. When a linked book copies an application it handles, it selects its own bank and holder.

#### Excel reports

Choose **Download Excel** inside a partnership for its IPO summary, results, applications, funding, allotments, sales, charges, profit shares, transfers, settlements and activity. Use the IPO dashboard for all IPO partnerships in the current book. The workbook uses the book currency. A blank final result means no result has been finalised.

The main dashboard has **Download Excel reports** for each book, including profit and loss, holdings, loans, IPOs and the ledger. Category, account and loan screens offer focused reports. Open the downloaded workbook in Excel or use **File → Import → Upload** in Google Sheets. Importing to Google Sheets sends the file to your Google account. Downloading alone keeps it local.

#### Managing IPO partnerships

1. Open the book and select **IPOs**. The dashboard lists partnerships, with the number of IPO deals and the book’s profit share on each card.
2. Select **Create partnership** and enter a partner name. For two sides, the default is 50% each. **More options** lets you select existing contacts, add more partners, specify percentages, choose a different section or give the partnership its own name.
3. Open a card and use **Add IPO deal** for each IPO name and date. The book needs an opening date. Enter it in **Setup** if prompted.
4. Use **Add application account** once and choose the partnership book as the **Responsible side**. Every IPO partnership in that book can then use the account, including new ones. Accounts assigned to an outside partner stay within that IPO partnership. Personal ledgers and other books stay separate. Expand an IPO to see its own history, record an application or transfer, enter allotment and sale information, record charges and finalise the deal.
5. **Edit**, **Rearrange**, **Delete account** and **Restore account** apply across the book for accounts labelled **Shared in**. Your ordering is personal. Deleting an account removes it from new applications and preserves past transactions.
6. To remove a mistaken IPO, expand it, choose **Delete deal**, check the name, date and balance impact, then confirm. This reverses posted entries on their original dates and keeps the audit history. It does not transfer any money. Use **Deleted items** below the application accounts to restore a deal or account.
7. Book admins can manage all eligible items. Members can manage accounts they added and deals they created if all posted events are theirs. Deletion reverses applications, allotments, sales, charges, profit shares and settlements together. Linked deals, pending approvals, approved entries and locked postings require separate review. If another deal is using the funds, resolve that activity first.
8. Use the **IPOs** breadcrumb to return to all partner cards. Invitations and linked copies remain separate from creating a partner by name.

A deal records the sides, their profit shares and who controls each application account. Each round keeps its own ratios. The site records funding transfers, applications, allotment or release, share sales, fees, finalisation and settlement. It also supports cancellation in eligible states. The round distinguishes the funder, the person who received the sale proceeds and the person entitled to profit. Until finalisation the unallocated gain stays out of the host’s realised profit. Settlement separates returned principal from profit even when they are paid in one transfer. [Deal implementation](../../src/server/deals.ts) · [Deal screens](../../src/ui/deals.tsx)

In the local test, the other side funds ₹6,000. A sale brings ₹6,805 gross and incurs a ₹5 fee. The ₹800 gain is shared equally. The host recognises ₹400 and owes the other side ₹6,400 including principal. Recording payment clears that balance. A linked person can inspect the portion of the deal shared with them and acknowledge or dispute events. If they opt into copies, the site offers drafts for review in their chosen book. Completed rounds now support revisions to sale proceeds, sale fees and round charges. Both partners can inspect the original and corrected figures. The first recipient preview creates the matching deal and round, with the recipient’s side marked as their own. Each local posting and subsequent correction needs confirmation. [Test transaction](../../tests/e2e/workspace.mjs) · [Proposed correction example](NEXT-STEPS.md#correcting-a-completed-ipo-round)

### Reading an entry review

The review shows a gain with a plus sign and a loss with a minus sign. At IPO finalisation, check the net result, each side’s share and the settlement separately. For example, a ₹16,000 sale less ₹14,000 allotment cost and ₹100 charges leaves ₹1,900. At 50% each, both parties earn +₹950. If one party collected all the proceeds, it owes the other party ₹950. Recording that payment is a separate step.

The bank change combines all movements in the same account. Moving cash from an IPO reserve into available money and a partner’s reserve changes the split but moves ₹0 into or out of the bank. The balances below the change show the affected portions of that bank account after posting.

The same review appears in saved drafts and approvals. Timeline uses the same signs for income, expenses, capital and loan balances. Raw accounting entries and exports keep their original debit and credit conventions.

### Profit, approvals and corrections

The split preview supports realised profit alone or realised plus unrealised gains. It calculates **equal**, **contributed capital**, **time-weighted contributions**, **ownership units** or **custom percentages**. Integer allocation assigns the last paise deterministically. Date ranges, eligible members, the opening difference and earlier splits affect whether a split can proceed. The tests preview all five methods on ₹535.75 and post a custom 75/25 split after approval. [Split implementation](../../src/server/profit.ts) · [Calculation reference](../technical/reference/money-engine.md)

The system retains original postings. Supported corrections create linked records for an amendment, reversal or restoration. A corrected or restored entry can be corrected again. Valuations can be superseded or voided. A sensitive change or a correction in a locked split period can require another partner’s vote. The tests amend ₹15.75 income to ₹16.00, a net change of ₹0.25. Each workflow has specific supported actions. For a settled IPO sale or charge, use the revision action under Joint deals. [Corrections](../../src/server/corrections.ts) · [Approval and posting](../../src/server/commands.ts)

### Checks and spreadsheets

A balance check records a method, a date and a result. When the real account also holds someone’s private money, the holder can confirm it covers the partnership’s portion. The other partner can see the coverage result while the full statement amount stays private. Issues record disagreements and differences for follow-up. [Checks and issues screens](../../src/ui/book-panels.tsx) · [Privacy test](../../tests/e2e/workspace.mjs)

A CSV or Excel import starts with column mapping, date interpretation and row review. Earlier records can be kept as pre-opening history. Later rows go through the standard entry preview and confirmation. Duplicate detection supports reloading the same sheet. Book exports produce a workbook or a ZIP of CSVs. The personal-records download has its own account scope. [Spreadsheet reader](../../src/domain/imports/sheet.ts) · [Export coverage](ENGINEERING.md#files-spreadsheets-and-exports)


## What still needs evidence

Both partners still need to try these workflows against their own expectations. Local browser and database checks use fictional data. Physical phone installation and push, hosted email, Google sign-in, private cloud storage and recovery from an actually published backup need their own rehearsals. On partnership Home, **Allocated profit** lets each partner choose how much to retain or withdraw and track approved payments. Personal Home brings together partnership capital, personal receivables, linked borrowing and outstanding tasks by book. Open **Home → Holdings** for book-specific groups and per-section performance. Open **Timeline** to trace a posting or review a corrected valuation. In partnership **Setup**, physical moves let you keep, change or leave the destination holder unnamed. Partnership Home shows purpose targets and compares performance since the last locked split with all-time performance. [Dashboard walkthrough](ENGINEERING.md#partnership-dashboard) [Custody walkthrough](ENGINEERING.md#custody-on-physical-asset-moves) Partner feedback follows the build. [Verification record](ENGINEERING.md#verification-record) · [Next build and owner checklist](NEXT-STEPS.md)

The [local acceptance record](LOCAL-ACCEPTANCE.md) covers the twelve workspace tabs, role-specific controls, dashboard drill-downs and book change history.

## Dashboard and investment categories

Open [War Machine locally](http://localhost:3000). Before sign-in, the Dashboard keeps balances and names private. Select **Log in** or open the profile menu. Use **Profile → Edit profile** for account details and visibility. **Personal ledger** includes invitations, tasks and your own investment categories.

### Start a partnership

1. Select **Create partnership**, enter its name and choose a book currency and time zone.
2. Expand **Set up the ledger now** to specify the opening date, name a bank or cash account and create a loans section. These fields are optional. **Setup** also provides these controls later.
3. Open the new card. An administrator can rename the partnership with the pencil. Use **Setup → Members** to invite the other partner.
4. Use **Add entry** to record opening balances or capital contributions before lending or transferring funds. Check the preview and complete any approvals.

The Dashboard shows capital belonging to you and the combined book values, separately for each currency. A card's **My share** is your recorded capital. Unallocated profit still contributes to the partnership value. Each card leads to the partnership’s categories and the existing performance, checks, exports and approval workflows.

### Delete or restore a partnership

Open its Dashboard card and select **Delete partnership** beside the title. Only an administrator can do this. Type the exact partnership name and select **Confirm deletion**. Cancel leaves the book unchanged.

Deletion archives the partnership for every member. It removes the active card and its totals and cancels outstanding invitations. The ledger, membership and transaction history are retained. An administrator can open **Dashboard → Deleted partnerships → Restore partnership**. Send any cancelled invitations again if needed.

### Edit, delete and restore records

Open a book and go to **Setup → Manage records**. Expand the group that contains the item. Choose **Edit** to rename it or **Delete** to review the effect before confirming. The **Deleted items** group lets you restore archived items. A restored account whose old category is still deleted appears under Ungrouped. Permissions depend on your role and who owns the item.

| Item | Where to find the actions | What to check |
|---|---|---|
| Bank, broker, physical asset or other section | Open the account or find it in Holdings | Clear its balance, units and active links first. Rename keeps the same account and history. |
| Shared bank registration | Setup → Manage records → My registered banks | Unlink the book sections using this bank before removing its registration. This only affects War Machine. |
| Category | Custom category page or Holdings | Use Change heading in Holdings to move its accounts first. Built-in navigation categories stay available. |
| Borrower or contact | Loans → Manage borrowers and contacts | Renaming applies throughout this book. Linked users, pending invitations, loans and IPO partnerships can prevent deletion. |
| Pending invitation | Setup → Manage records → Pending invitations | Revoke an unused invitation before removing its contact. To change the recipient or role, issue a new invitation. |
| Loan | Expand the borrower row | The manager can edit terms. Only closed loans can be archived. Restore the borrower and loan section first if needed. |
| Savings goal | Personal ledger, partnership dashboard or Manage records | Release any old reserve first. |
| Personal payment method | Me → Payment methods | Loans already using it keep the payment details shared at the time. |
| IPO partnership | Open the IPO partnership | Delete individual deals first. Restore the partnership before restoring its deals or application accounts. |
| IPO deal or application account | Inside the IPO partnership | Use that partnership’s Deleted items for recovery. Check the reversal preview for posted deals. |
| Saved draft | Add entry → Saved drafts | Previewing an edit replaces an ordinary draft. Delete discards the unposted draft. Imported and linked rows use their own review flows. |

For a bank with a balance, first decide whether the money belongs in another account or the transaction was entered by mistake. If you actually moved the money, record the transfer to the destination bank. If the entry was a mistake, open the account’s transaction history or Timeline. Choose **Delete** on the eligible entry, enter a reason, review the reversal and confirm. Wait for any required approval before deleting the empty account. **Edit** on eligible entries corrects the amount through the same review process. The original remains available in Timeline. Loan payments, IPO events and profit splits follow their own correction rules.

### Record investments

Open any investment category and choose **Edit** beside its title to change its name for this book. Existing balances, accounts and currency defaults stay the same. Use the category cards to open Loans and IPOs. Both shortcuts have been removed from the workspace footer.

| Card | How to use it |
|---|---|
| Indian Stock Market and US Stock Market | Open **Add broker**, name the account, confirm its statement currency and save. Open the account to deposit, withdraw, enter a statement value or filter its history. |
| IPOs | Open **Create partnership**, enter a partner name and save. Select that partner’s card to add or review IPO deals. |
| Commodities | Add a commodity such as digital gold or silver with a quantity unit and optional holder. Record movements and valuations for that holding. |
| Loans | Add borrowers, give loans, review outstanding amounts, see upcoming dates and record principal and interest. |
| Cash & Bank | Add accounts, check balances and follow cash movements. Use Add entry for contributions, transfers, income and expenses. |

**Add category** creates a custom investment heading. Use **Holdings** to change headings and **Setup** to create other section types. Existing accounts remain available, including ungrouped assets in **Other investments**. **Money on hold** appears when there is a hold section.

### Split partnership profit

1. In a partnership, choose **Profit splitting** directly above **Export this book**. The period begins on the opening date or the day after the last recorded split.
2. Select **Financial year** (April to March), **Calendar year** or **Custom closing date**. If the year has yet to close, the preview runs through today. Wait until year end to record a full annual split.
3. Choose realised results only or include unrealised gains and losses. Select equal shares, cash contributions, time and amount, units or custom percentages. Custom shares must total 100%.
4. Choose **Preview split**. Check the dates, earlier corrections, result, member amounts and changes in capital. A loss reduces capital. Choose **Submit for approval** after reviewing the details.
5. In **Approvals**, the other partners review and approve. Choose **Record approved entry** to post the split and lock the period. Check **Partner capital** for original contributions, allocated earnings and the combined amount. Recording profit leaves bank balances unchanged.
6. On the Profit splitting page, expand a period under **Split history** to see the allocation or to request a payout. The share stays in capital until paid. The ledger records it as allocated profit so cash contributions and profit stay separately identifiable.

### Check a broker statement

**Transaction currency** lets one broker receive deposits and withdrawals in different currencies. The default statement currency still applies to valuations. Enter the amount that reaches the broker. Enter optional **Charges** in book currency for a fee paid by the funding bank. For example, USD 50 at INR 92 adds ₹4,600 of investment cost. A ₹100 fee is recorded as spending and brings the total bank debit to ₹4,700. When the bank also uses foreign currency, enter its full debit including charges.


Indian and US broker forms initially select INR and USD respectively. Change this if the statement uses another currency. Enter the statement amount and the book-currency rate for one statement unit whenever currencies differ. The ledger preserves both figures. Each confirmed movement updates net invested and the estimated value. **Update value** records a dated statement. The account history distinguishes cash movements from valuations. Use **Full timeline** to inspect posting details and corrections.

The app tracks each broker account manually as described in [the product plan](../../PLANNING.md). It has no live prices, broker credentials, automated trading or individual stock positions.

### Give a loan

Open **Loans → Add borrower** and follow **Give this borrower a loan** to preselect the new person. For existing borrowers use **Give a loan**. Select the funding account and loan terms. The loan section groups the book’s lending records. Previewing the first loan creates a Loans section if needed. A single section is selected automatically. Choose one if several exist. Select either a percentage basis or a fixed interest basis to see the matching input. Review before confirming. The borrower list shows one row per loan so different agreements and schedules remain separate. Expand a row for the original amount, received interest, overdue amount and payment action. Co-funded loans show the full balance due from the borrower on the Loans page and the partnership-funded share on its category card.

Under **Partner capital**, click a partner’s card for dated contributions, allocations, withdrawals, payouts and reversals with a running balance. Reimbursements are separate from capital.

### Loans that started before the book opened

In **Loans → Give a loan**, enter the actual lending date. Future repayment dates are allowed. If the loan predates the book, choose **Record as opening loan** and check the principal still outstanding at opening. The loan enters the ledger on opening day without a bank debit. Retain the original date for an unchanged schedule. If instalments were already paid, clear the optional original date and supply the remaining terms as of opening instead. Review the opening balance difference against the other opening entries. A locked period requires approval.

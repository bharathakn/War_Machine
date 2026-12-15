# War Machine · Local build handoff

**12 December 2026 · For the two partners and the next developer**

War Machine currently runs as a private local website. Each partner has a personal ledger and can belong to the same partnership book. You can enter opening balances, record activity, vote on changes, track loans and IPOs, split profit, check a statement and export the books. The local demo uses two fictional people and starts with an empty partnership ledger. Your own opening figures and sign-off are still ahead.

| If you want to… | Read |
|---|---|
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

The current-book selector changes the ledger you are viewing. On a narrow screen, **Home**, **Partnerships**, **Add entry**, **Loans** and **Me** are the five main tabs. Home also opens the less frequent book workflows. [Workspace navigation](../../src/ui/workspace.tsx)

| Screen | What you can do today |
|---|---|
| Sign-in and invitation | Verify an email, sign in, reset a password, complete a profile and claim an invitation. Registering an account and becoming a partnership member are separate steps. |
| Home | See book value, free cash, realised profit and unrealised gain. Inspect holdings, reserve balances, money held for others, outstanding lending, blocked IPO funds, receivables, payables and partner capital. |
| Partnerships | Create or select a partnership. Use its membership controls to invite the other verified address and manage roles. Both partners can access the shared book subject to their roles. |
| Setup | Choose the opening date and set up sections, purposes, people and accounts. Access spreadsheet review and the eligible personal-to-partnership move workflow here. Enter opening amounts through the entry forms. |
| Add entry | Choose a transaction or start an English draft. Enter the date and amounts, inspect the preview, then confirm or request approval. |
| Loans | Work with loans in the current book. A linked borrower or co-funder also has a limited view of their own arrangement. |
| Joint deals | Configure deals, parties, sharing ratios, rounds and labelled application accounts. Record round activity, inspect outcomes, review shared activity and handle offered entries. |
| Timeline | Filter by section, person, type, date range and record status. Expand a record to see signed postings, notes, evidence and correction history. Writers can acknowledge, dispute or propose a correction. |
| Approvals | Inspect pending requests and the changes they cover. Vote and complete an approved posting where a separate confirmation is required. |
| Checks | Compare a recorded balance with evidence as of a date. Inspect differences and track issues through resolution. |
| Notifications | Read account events. Delivery channel preferences and device push controls are under **Me**. |
| Me | Manage profile visibility, saved payment details, personal export and the account deletion request or cancellation. The deletion flow has a 14-day grace period and preserves shared ledger attribution. |

## What happens to the money

### Starting a book and recording everyday activity

Start on the first day after the last agreed profit settlement. Enter the opening cash, holds, investment cost and current value, outstanding loan principal, payables and each partner’s net contributed capital. Mark opening figures as verified or estimated. Prior profit withdrawn and then paid back in belongs in capital once. The opening difference stays visible for review and any classification needs a reason. An unexplained difference blocks a profit split. [Opening and money rules](../technical/06-money-ledger.md) · [Entry definitions](../../src/contracts/commands.ts)

Transfers move money between accounts. Purpose changes reserve or release cash inside an account. Holds can be placed, released or forfeited. Each partner can contribute, withdraw capital, receive a profit payout, record a personally funded expense, receive reimbursement or turn a reimbursement into contributed capital. These choices affect different balances. For example, a reimbursable expense leaves the partnership owing the partner until it pays or converts that debt. [Posting logic](../../src/domain/commands/recipes.ts)

Investment deposits and withdrawals record cost separately from market value. A valuation is a dated observation. A sale or withdrawal can realise a gain or loss. Physical holdings also have a unit, an optional custodian and quantities up to eight decimal places. A withdrawal above the available units is rejected. Reversing the withdrawal restores those units. [Physical quantity handling](../../src/server/physical.ts) · [Browser and API cases](../../tests/e2e/workspace.mjs)

In **Setup → Add section**, select the currency on the bank, hold or investment statement. In **Add entry**, select that section and enter the native amount and how much one native unit is worth in the book currency. The preview shows both amounts. An opening investment takes separate quotes for cost and current value. For a withdrawal, enter the proceeds at the transaction rate and the cost released at its recorded rate. The home screen shows foreign cash at recorded cost and identifies the latest holding statement and its rate. Expand a timeline item to inspect its original figures. [Step-by-step example](ENGINEERING.md#native-currency-walkthrough)

An eligible section can move between a partner’s personal book and the partnership in either direction. The books and section must use compatible currency, bank earmarks must be cleared and loans and joint deals are excluded. The owner reviews both effects, obtains the shared vote and completes both postings together. A tested holding with ₹1,000 cost, ₹1,300 value and 20.12345678 grams produced ₹300 realised gain in the source and ₹1,300 starting cost in the destination. [Move workflow](../../src/server/moves.ts)

### Loans, borrowers and co-funders

A loan can start as an opening balance or a new disbursement. Terms support no interest, fixed interest, or a monthly or annual percentage. Repayment styles cover free-form, monthly interest, lump sum and EMI with flat or reducing calculations. Payments separate principal from interest. Loan management includes changing terms or manager, waiving a due component, default, closing with principal still owed or written off, recovery and reopening. A reopening preview accounts for intervening recoveries and whether to retain or reverse a closing payment. [Loan model](../technical/07-loans.md) · [Loan commands](../../src/server/loans.ts) · [Reopening](../../src/server/reopen.ts)

Co-funding tracks whose principal is at risk, the agreed interest shares and whether the borrower pays a funder directly or pays through the lender. The latter can put money in the lender’s bank that belongs to someone else. The test with a ₹1,200 payment comprising ₹1,000 principal and ₹200 interest, with a 40% outside share of each, shows ₹480 held for the outside funder until paid. [Co-funding implementation](../../src/server/funding.ts)

The linked borrower sees their terms, schedule, history, payment destination and reports. They can submit proof, withdraw a pending report, respond to a balance and accept an agreement with an emailed code. The lender reviews a reported payment and specifies principal and interest. In the local test, accepting a ₹100 principal repayment changes a ₹1,200 loan to ₹1,100. Both sides can access the agreement receipt PDF. UPI details and QR images tell the borrower where to pay. Actual bank transfers take place outside the website. [Borrower screens](../../src/ui/shared-loans.tsx) · [Agreement and sharing implementation](../../src/server/sharing.ts)

### Joint IPOs

A deal records the sides, their profit shares and who controls each application account. Each round keeps its own ratios. The site records funding transfers, applications, allotment or release, share sales, fees, finalisation and settlement. It also supports cancellation in eligible states. The round distinguishes the funder, the person who received the sale proceeds and the person entitled to profit. Until finalisation the unallocated gain stays out of the host’s realised profit. Settlement separates returned principal from profit even when they are paid in one transfer. [Deal implementation](../../src/server/deals.ts) · [Deal screens](../../src/ui/deals.tsx)

In the local test, the other side funds ₹6,000. A sale brings ₹6,805 gross and incurs a ₹5 fee. The ₹800 gain is shared equally. The host recognises ₹400 and owes the other side ₹6,400 including principal. Recording payment clears that balance. A linked person can inspect the portion of the deal shared with them and acknowledge or dispute events. If they opt into copies, the site offers drafts for review in their chosen book. Completed rounds now support revisions to sale proceeds, sale fees and round charges. Both partners can inspect the original and corrected figures. The first recipient preview creates the matching deal and round, with the recipient’s side marked as their own. Each local posting and subsequent correction needs confirmation. [Test transaction](../../tests/e2e/workspace.mjs) · [Proposed correction example](NEXT-STEPS.md#correcting-a-completed-ipo-round)

### Profit, approvals and corrections

The split preview supports realised profit alone or realised plus unrealised gains. It calculates **equal**, **contributed capital**, **time-weighted contributions**, **ownership units** or **custom percentages**. Integer allocation assigns the last paise deterministically. Date ranges, eligible members, the opening difference and earlier splits affect whether a split can proceed. The tests preview all five methods on ₹535.75 and post a custom 75/25 split after approval. [Split implementation](../../src/server/profit.ts) · [Calculation reference](../technical/reference/money-engine.md)

The system retains original postings. Supported corrections create linked records for an amendment, reversal or restoration. A corrected or restored entry can be corrected again. Valuations can be superseded or voided. A sensitive change or a correction in a locked split period can require another partner’s vote. The tests amend ₹15.75 income to ₹16.00, a net change of ₹0.25. Each workflow has specific supported actions. For a settled IPO sale or charge, use the revision action under Joint deals. [Corrections](../../src/server/corrections.ts) · [Approval and posting](../../src/server/commands.ts)

### Checks, spreadsheets and the English assistant

A balance check records a method, a date and a result. When the real account also holds someone’s private money, the holder can confirm it covers the partnership’s portion. The other partner can see the coverage result while the full statement amount stays private. Issues record disagreements and differences for follow-up. [Checks and issues screens](../../src/ui/book-panels.tsx) · [Privacy test](../../tests/e2e/workspace.mjs)

A CSV or Excel import starts with column mapping, date interpretation and row review. Earlier records can be kept as pre-opening history. Later rows go through the standard entry preview and confirmation. Duplicate detection supports reloading the same sheet. Book exports produce a workbook or a ZIP of CSVs. The personal-records download has its own account scope. [Spreadsheet reader](../../src/domain/imports/sheet.ts) · [Export coverage](ENGINEERING.md#files-spreadsheets-and-exports)

The English assistant recognises common income, spending, transfer, contribution, loan, interest and valuation instructions. It understands amount forms such as ₹1,200 and 1.5 lakh, and relative dates in the book’s calendar. Unclear amounts or ambiguous account names need a choice. Free cash, total value and realised profit can be answered from the current book. A draft uses the same preview as a manually entered command. Optional hosted interpretation requires consent, a provider key and available quota. [Parser](../../src/domain/assistant/parser.ts) · [Assistant screen](../../src/ui/assistant.tsx)

## What still needs evidence

Both partners still need to try these workflows against their own expectations. Local browser and database checks use fictional data. Physical phone installation and push, hosted email, Google sign-in, private cloud storage and recovery from an actually published backup need their own rehearsals. On partnership Home, **Allocated profit** lets each partner choose how much to retain or withdraw and track approved payments. Personal Home brings together partnership capital, personal receivables, linked borrowing and outstanding tasks by book. Open **Home → Holdings** for book-specific groups and per-section performance. Open **Timeline** to trace a posting or review a corrected valuation. In partnership **Setup**, physical moves let you keep, change or leave the destination holder unnamed. Partnership Home shows purpose targets and compares performance since the last locked split with all-time performance. [Dashboard walkthrough](ENGINEERING.md#partnership-dashboard) [Custody walkthrough](ENGINEERING.md#custody-on-physical-asset-moves) Partner feedback follows the build. [Verification record](ENGINEERING.md#verification-record) · [Next build and owner checklist](NEXT-STEPS.md)

The [local acceptance record](LOCAL-ACCEPTANCE.md) covers the twelve workspace tabs, role-specific controls, dashboard drill-downs and book change history.

## Partnership-first home and profile menu

13 December 2026 · Open the local homepage at [localhost:3000](http://localhost:3000). Signed-out visitors see fictional partnership cards. The profile icon offers login and password recovery. A verified session opens the workspace directly.

After sign-in, **Home** keeps the landing page and replaces the sample cards with your partnerships. Use **New partnership** (the plus button on mobile) to create a book. Its card appears in the center. Select any visible card to open that partnership. The arrows browse the carousel and **Partnerships** lists every book. **Holdings** and **Timeline** follow the centered partnership. With no partnerships, they use your personal ledger.

Inside the partnership, choose **Give a loan** to enter a loan for that book or **View loans** to review existing loans. The setup link helps new books establish an opening date, bank, loans section and borrower. **Home** returns to the carousel. **Personal ledger** opens your personal dashboard and invitations. Use **Profile → Edit profile** to manage personal details and visibility. The profile menu also offers sign-out.

The design draws on [Ramp Design](https://ramp.design/) for spacing and card presentation. The [mountain photograph](https://images.unsplash.com/photo-1464822759023-fed622ff2c3b) is stored locally. Production build, static checks, desktop and mobile login previews and the two-partner browser suite passed.

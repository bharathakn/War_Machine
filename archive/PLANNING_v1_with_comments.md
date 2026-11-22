# War Machine — Fund Management & Partnership Accounting Platform

**Planning Document — Version 1 (Draft for confirmation)**
**Date:** 21 November 2026
**Status:** Planning only. Nothing in this document has been built yet.

---

## How to Read This Document

This document explains, in plain English, what the platform will do, how it will behave, and the rules it must follow. It does not describe code or technology choices. Those come later, once the plan in this document is agreed.

Each section ends with **decisions** (what is settled) and, where needed, **questions to confirm** (things only you and your partner can decide). A complete list of open questions is in Section 20.

Names used in this document:

- **Partner A (you)** — the person who wrote the original plan. Referred to as "you" throughout.
- **Partner B** — your main partner in the joint investment pool (used as the example in your plan).
- **Partnership 1 (P1)** — the joint investment pool between you and Partner B.
- **Borrower C** — an example borrower who takes a loan from Partner B personally.
- **Borrower D** — an example borrower who takes a loan from Partnership 1.

---

## Table of Contents

1. The Problem We Are Solving
2. The Vision
3. Golden Rules the System Must Never Break
4. Who Uses the Platform
5. How the Website Is Organised (The Three Levels)
6. Partnerships, Invitations and Privacy
7. How Money Is Tracked (Plain-English Accounting)
8. Where Money Lives: Accounts, Holders and Operators
9. Asset Classes, One by One
10. Loans in Detail
11. IPO Partnerships in Detail
12. Expenses and Charges
13. Contributions, Profit and Profit Sharing
14. Importing Three Years of History
15. Reconciliation and the Issues List
16. The AI Assistant
17. Records, Edits and the Audit Trail
18. What Each Dashboard Shows
19. Look and Feel
20. Open Questions to Confirm
21. Build Phases
22. Planning for Long-Term Change
23. Glossary

---

## 1. The Problem We Are Solving

You and Partner B have built a joint investment pool of roughly ₹5 lakh over about three years. Money comes in small amounts from many sources and is spread across Indian stocks, US stocks, IPOs, loans, mutual funds, bonds, physical silver and bank balances. Cryptocurrency is held separately as personal investments.
#You
not only this things 
say we enter into some new field 
so website should give option add any new thing if we start one like it may be international stock market or anything 
so dont make it default or use this name 
let us choose what new thing we are creating 

Today, contributions are recorded in Google Sheets, but what happens to the money **after** it enters the pool is not tracked consistently. As a result, the following questions cannot be answered reliably:

- How much has each partner actually contributed? (Estimated: you ≈ ₹2.07–2.08 lakh, Partner B ≈ ₹3 lakh or more — unverified.)
#You
it is just example in our case 
it need to be planned for universal if any new person use our website

- Where did every rupee go, and which source paid for each investment or loan?
- How much money is free to use right now?
- Which loans are still outstanding, and how much interest has been collected?
- What is each investment worth today?
- What expenses have been paid?
- What is the true net profit? (Example: one calculation says ₹30,000, the sheet says ₹35,000.)

**The core problem is accountability.** The platform's job is to turn scattered, partly remembered records into one trustworthy financial record that both partners agree on.
#You
also there will be many things where movey can go 
like AMC, extra charges, or we need ot deposit money when we create a bank acc 
so there should be option like other funds spent or in hold, or something like that

---

## 2. The Vision

A simple, shared, easy-to-use website where:

1. Every rupee is traceable from the moment it enters to the moment it leaves.
2. Money can move freely between opportunities (IPO reserve → loan → US stocks) without losing track of it.
3. Each partner logs in and sees their own world: their partnerships, their loans, their personal holdings.
4. Inside a partnership, both partners see the full picture on a dashboard.
5. Recording a transaction is as easy as typing a sentence to an AI assistant, which prepares a draft, asks questions when something is unclear, and records nothing until a person confirms it.
6. Borrowers and outside partners can be invited to see only the part that concerns them.

**Long-term direction:** The platform is first built for your own needs. Later it may become a public service (website, then mobile app) where anyone can record loans, invite the other party, and sign a digital loan agreement as proof. Every design decision should serve your personal needs first, while avoiding choices that would block a public version later.

---

## 3. Golden Rules the System Must Never Break

These rules apply to every feature, screen and AI response.

1. **Never invent or guess.** If information is missing, the system flags it and asks. It never fills gaps with assumptions or guesses where money went.
2. **Nothing is recorded without confirmation.** Drafts are shown first. A person confirms. Only then is the record saved.
3. **Moving money is not earning money.** A transfer between accounts or between purposes is never counted as income, profit or a new contribution.
4. **Repaid principal is not income.** When a borrower repays, the portion that returns the original loan amount is principal recovery. Only the interest portion is income.
5. **Every movement has two sides.** Money always leaves somewhere and arrives somewhere. Both sides are recorded together, so the books always balance.
6. **Personal and partnership money stay separate.** Personal assets (for example, crypto) never mix with partnership figures unless a contribution or withdrawal is explicitly recorded.
7. **Every record is permanent and traceable.** Records are never silently deleted or overwritten. Corrections are made as visible, linked adjustments, and the audit trail shows who did what and when.
8. **Every entry has its essentials.** Date, amount, source, destination, purpose, and a transaction reference where available.
9. **Uncertainty is visible.** Any figure that is estimated, unverified or disputed is clearly labelled as such on every screen where it appears.
10. **People see only what they are allowed to see.** A borrower sees only their own loans. A partner in one partnership cannot see another partnership they are not part of.

---

## 4. Who Uses the Platform

Everyone has one personal account (login). What they can see and do depends on their role in each partnership or relationship.

| Role | Example | What they can do |
|---|---|---|
| **Partner** | You and Partner B in P1 | See everything inside the partnership. Create, confirm and correct entries. Use the AI assistant. Invite borrowers and outside partners. |
| **Borrower** | Borrower D (borrowing from P1), Borrower C (borrowing from Partner B) | See only their own loans: amount taken, amount repaid, interest, balance remaining, due dates. Can acknowledge payments and sign agreements. Cannot see anything else. |
| **Outside co-investor** | A person who contributes ₹4,000 towards a P1 loan, or an external IPO partner | See only the specific shared deal they are part of, and their share of it. |
| **Unlinked person** | A borrower who has not signed up | Exists only as a name/contact in the records. Their loans are tracked normally. They can be invited later, and all history becomes visible to them once they accept. |

**Decisions:**
- One login per real person. The same person can be a partner in one place and a borrower in another.
- A loan or deal clearly shows whether the other person is **linked** (has an account and can see it) or **not linked** (record only).

---

## 5. How the Website Is Organised (The Three Levels)

Your plan describes three levels of screens. This is the agreed structure.

### Level 1 — Sign In / Sign Up

- A person creates an account or signs in.
- Nothing financial is visible here.

### Level 2 — My Home (Personal Dashboard)

What a person sees right after signing in. It belongs only to them.

It shows:
- **My partnerships** — a list of every partnership and relationship they belong to (for example, "Partnership 1 with Partner B", "Loans to Borrower C").
- **Pending invitations** — partnership or loan requests waiting for acceptance.
- **My personal holdings** — things that belong only to them and not to any partnership (for example, their own CoinDCX crypto account).
- **A personal summary** — their share across all partnerships, money owed to them, money they owe.
- **Things needing my attention** — drafts waiting for their confirmation, unresolved questions, overdue loans.

Important: Partner B's My Home may show partnerships that you are not part of (for example, their loans to Borrower C). You will never see those. That is by design.

### Level 3 — Partnership Workspace

Opened by clicking a partnership from My Home. This is where the real work happens.

For Partnership 1 it contains:
- The partnership dashboard (full financial position — see Section 18).
- Separate sections for each area: Indian stocks, US stocks, IPOs, loans, mutual funds, bonds, physical silver, bank accounts, contributions, expenses.
#You
this are not default they can be anythink 
so we need to give a option to add anythink like this 

- The AI assistant (chat), used to record new transactions.
- The draft queue (proposed entries awaiting confirmation).
- The issues list (unresolved questions, mismatches, missing records).
- The full transaction history and audit trail.
- The list of linked people (borrowers, co-investors) and what each can see.

A borrower opening the same relationship sees a much smaller version: only their loans.

---

## 6. Partnerships, Invitations and Privacy

### 6.1 Kinds of relationship

| Kind | Example | Description |
|---|---|---|
| **Investment partnership** | Partnership 1 (You + Partner B) | A shared pool of money with contributions, investments, loans and profit sharing. The main focus. |
#You
there can we many partnership done not only person A or B there can be many people

| **Personal lending relationship** | Partner B → Borrower C | One person lends their own personal money to another. Not part of P1. |
| **Partnership lending to a borrower** | P1 → Borrower D | A loan funded from a partnership's pool. Appears in full in P1; Borrower D sees only their own loans. |
| **Co-funded loan** | P1 puts ₹6,000 + outside person puts ₹4,000 into one ₹10,000 loan | A single loan with more than one funder and an agreed interest split. |
| **External IPO partnership** | P1's side (₹60,000) + an outside party (₹60,000) | A separate joint IPO deal where P1 acts as a single side. |

### 6.2 How a partnership is created

1. A person creates a partnership (gives it a name, chooses its type).
2. They invite the other person by username, email, or a shareable link.
3. The other person must create an account (if they don't have one) and **accept** the invitation.
4. Only after acceptance does the partnership become active for both.
5. The invitation states the role being offered (partner, borrower, co-investor) so the invitee knows exactly what they are agreeing to.

### 6.3 Privacy rules

- Partners in a partnership see everything inside that partnership.
- A borrower sees only the loans where they are the borrower.
- An outside co-investor sees only the deal they took part in, and their share.
- No one can see a partnership they are not a member of, even if they share another partnership with one of its members.
- Inside P1, each loan shows a clear indicator: "Linked — Borrower D can see this loan" or "Not linked — record only".

### 6.4 Questions to confirm
- Can a partnership have more than two partners in future (for example, if a third person joins the pool)? *Recommendation: design for any number of partners, even if you only use two now.*
#You
yes design for any number of partners
- Can a partner leave a partnership, and what happens to their share? (Needed eventually; not urgent.)
#You
give an option like withdrawn or donated or given ot other partner or cashed out and remaining assets will be other partner 
so keep an option to end or leave partnership

---

## 7. How Money Is Tracked (Plain-English Accounting)

This section is the foundation. Getting it right prevents the double-counting and conflicting totals you have today.

### 7.1 Every movement has two sides

Every transaction says **where money came from** and **where it went**. For example:
#You
how does all this will be stored 
i mean how can a person see this interface 

- "You added ₹10,000 to the partnership" → money arrives in a bank account; your contribution balance increases by ₹10,000.
- "Move ₹5,000 from the bank to a loan to Borrower D" → bank balance decreases by ₹5,000; amount owed by Borrower D increases by ₹5,000. No profit, no income.
- "Borrower D repaid ₹5,500" → bank increases by ₹5,500; amount owed by Borrower D decreases by ₹5,000 (principal); interest income increases by ₹500.
#You
also let loans section be free like if a person will not returned agreed intrest he give less then we can update recived intrest, it should not be fixed 
wait we can also add a section where lender can add his UPI ID or QR code so that the person that takes money can pay using the credentials given by lender.

Because both sides are always recorded, the total always balances, and the system can always answer "where did this money come from?" and "where is it now?"

### 7.2 Five kinds of things the system keeps track of

| Kind | Meaning | Examples |
|---|---|---|
| **What we own** | Money and assets held by the partnership | Bank balances, stocks, mutual funds, bonds, silver, money in the Federal Bank account, IPO application money currently blocked |
| **What others owe us** | Money due back to the partnership | Loan principal outstanding with borrowers, amounts owed by external IPO partners |
| **What we owe others** | Money the partnership must pay back | An outside co-investor's share of a co-funded loan, an external IPO partner's share of profit |
| **Partners' capital** | Each partner's stake in the pool | Your contributions, Partner B's contributions, minus withdrawals, plus each partner's share of profits once allocated |
| **Income and expenses** | What the partnership earned or spent | Loan interest, stock sale profits, IPO listing gains, dividends; brokerage, taxes, bank fees, conversion charges |

### 7.3 Real accounts vs. purposes (earmarks)

This distinction solves the "IPO reserve" problem.

- A **real account** is somewhere money physically sits: a bank account, a Demat account, a Federal Bank account, physical silver.
- A **purpose** (or earmark) is a label you put on money that sits in a real account: "IPO reserve", "available for loans", "unallocated".

The IPO reserve of about ₹15,000 is not a separate bank account. It is a portion of money in a bank account that you have set aside for IPOs. Moving it to a loan is a **change of purpose**, followed by a real movement out of the bank.

The system will therefore show both:
- **Where money is** (by real account), and
- **What money is for** (by purpose).

It will also show a **target** for each purpose. For example: "IPO reserve — target ₹15,000, currently ₹6,000 (₹9,000 temporarily used for a loan to Borrower D on 3 Nov)." This keeps flexibility while preserving accountability.

### 7.4 Categories the dashboard must keep apart

The plan requires these to be distinguished at all times:

1. Actual bank balances
2. Cash available for investment (unallocated)
3. Money reserved for IPO applications
4. Money currently lent out (loans)
5. Money invested in stocks and other assets
6. Money receivable from borrowers or external partners

Moving between them is never income, never a contribution, and never profit.

### 7.5 Recording interest

**Recommendation:** Interest is counted as income **when it is actually received**, not when it becomes due. Interest that is due but not yet paid is shown separately as "interest expected" so you can follow up, but it does not inflate profit.

---

## 8. Where Money Lives: Accounts, Holders and Operators

### 8.1 Account holder vs. operator

Some accounts are in one person's name but operated by someone else. For example, Partner B operates their father's Demat and CoinDCX accounts.

Every account in the system records:
- **Account name** (e.g., "Demat — Angel One — You")
- **Institution / broker** (e.g., Angel One, INDmoney, Federal Bank, CoinDCX)
- **Legal holder** (whose name the account is in)
- **Operated by** (who actually makes transactions)
- **Belongs to** (which partnership, or which person personally)
- **Status** (active, closed)
- **Verification** (verified against statements, or unverified)

### 8.2 Known accounts (to be confirmed during setup)

| Account | Holder | Operated by | Belongs to | Notes |
|---|---|---|---|---|
| Demat — Angel One | You | You | P1 (to confirm) | Indian stocks |
| Demat — broker recorded as "Kro" | Partner B's father | Partner B | P1 (to confirm) | **Broker name must be verified.** |
| INDmoney (US stocks) | To confirm | To confirm | P1 | US stocks |
| Federal Bank account | To confirm | To confirm | P1 | Funds INDmoney; ≈ ₹10,000 deposited; split believed ≈ ₹5,000 each — **unverified** |
| CoinDCX | You | You | **You personally** | Not part of P1 |
| CoinDCX | Partner B's father | Partner B | **Partner B personally** | Not part of P1 |
| Bank accounts used for contributions, loans, IPOs | To list | To list | To confirm | Must list every account money passes through |
| IPO application accounts (≈ 8) | Various | Various | Per IPO partnership | See Section 11 |
| Physical silver | — | — | P1 (to confirm) | Who physically holds it should be recorded |

### 8.3 Shared accounts across partnerships

A single bank account may hold money belonging to more than one owner (for example, your personal money and P1 money in the same bank account). The system must be able to say "of the ₹40,000 in this account, ₹25,000 belongs to P1 and ₹15,000 is yours personally." Each portion is tracked separately.

---

## 9. Asset Classes, One by One

For each asset, the system tracks: what was bought, when, how much it cost including charges, which account holds it, what it is worth now, what was sold, and the profit or loss.

### 9.1 Indian stocks
- Held in two Demat accounts (Angel One — yours; "Kro" — Partner B's father's).
- Track each buy and sell: date, stock, quantity, price, brokerage, taxes and other charges.
#You
dont need this 
just record the deposit and withdrawl from an app
not need to record transaction inside any app
it will be hectic to update every share bought evertime 

- Show current holdings, cost, current value, unrealised gain/loss, realised gain/loss, and dividends.

### 9.2 US stocks (via INDmoney and Federal Bank)
- Track the full chain: money from P1 → Federal Bank account → conversion from rupees to dollars → purchase of US stocks → sale → conversion back → return to Federal Bank → back to P1.
- Every step records both rupee and dollar amounts, the exchange rate used, and any conversion fees or charges.
- Profit is shown in rupees, and the system can show how much came from the stock price change and how much from the currency rate change.
- The initial ≈ ₹10,000 (believed ≈ ₹5,000 each) is recorded as an **unverified opening balance** until bank statements confirm it.

### 9.3 IPOs
- See Section 11 for full detail.
- Includes P1's own IPO applications and external IPO partnerships.

### 9.4 Loans
- See Section 10 for full detail.

### 9.5 Mutual funds
- Track units purchased, purchase price (NAV), current NAV, redemptions, and charges.
#You
no need to track which mf just how much money

### 9.6 Bonds
- Track purchase amount, interest (coupon) received, maturity date, and redemption.

### 9.7 Physical silver
- Track weight, purity, purchase price, making/other charges, who physically keeps it, and current market value.

### 9.8 Cryptocurrency (personal)
- Kept **completely separate** from P1.
#You
option should be give to merge and all 
seperate for now but it can merge in future

- Shown on each person's My Home, not inside the partnership.
- If money ever moves from crypto into P1 (or from P1 to crypto), it must be recorded explicitly as a personal contribution to or withdrawal from the partnership.

### 9.9 Bank balances and unallocated cash
- Every bank account used by P1 shows its balance according to the system, which can be compared with the actual bank statement (see Section 15).

### 9.10 Current values
- **Phase 1:** current prices are entered manually (for example, monthly or before a review), with the date of the price shown.
- **Later:** automatic price updates for stocks, mutual funds, silver and exchange rates.

---

## 10. Loans in Detail

You have given hundreds of loans, and this is where profit figures currently conflict. Loans therefore need the most careful design.

### 10.1 What every loan records

- Borrower (linked account or name only)
- Lender: which partnership or which person personally
- Funders and their contributions to the principal (for co-funded loans)
- Principal amount and date given
- Source of funds (which account, which purpose — e.g., "taken from IPO reserve")
- Interest terms (rate or fixed amount, how often, simple or other)
- Repayment schedule and due dates
- Interest-sharing agreement among funders (e.g., 60:40)
- Agreement document or proof (if any)
- Status: active, fully repaid, overdue, partially written off, defaulted

### 10.2 Loan life cycle

1. **Disbursed** — money leaves a bank account; the borrower now owes the principal.
2. **Repayment received** — each payment is split into **principal recovered** and **interest received**.
3. **Overdue** — a due date has passed without payment; the loan is flagged.
4. **Closed** — principal fully recovered and all agreed interest received.
5. **Written off / defaulted** — the unrecoverable portion is recorded as a loss, clearly visible.

### 10.3 Splitting a repayment into principal and interest

This is the main cause of conflicting profit figures today.

- Every repayment must be split before it is recorded. The draft always shows the split.
- If the person recording does not specify the split, the AI asks.
- **Recommendation:** by default, a payment covers interest due first and then principal, unless the loan's agreement says otherwise. This default must be confirmed by you and Partner B.

### 10.4 Co-funded loans

Example: ₹10,000 loan to a borrower, P1 provides ₹6,000, an outside person provides ₹4,000, interest split 60:40.

The system records:
- Each funder's principal share.
- The agreed interest split (which may differ from the principal split).
- When repayments arrive: how much principal is owed back to each funder, and how much interest each funder earns.
- Whether the outside funder's share has been paid to them yet (an amount P1 owes until paid).

### 10.5 Loan profit — one consistent formula

Loan profit for any period = **interest actually received − loan-related expenses − written-off principal**.

Principal recovered is never part of profit. Because every repayment is split once and stored, every report will produce the same number every time.

### 10.6 Questions to confirm
- Standard interest terms you use (monthly percentage? fixed amount? flat or reducing?).
#You
let this be decided where creating a loan 
set percentage a default but give option to change

- Default rule for splitting a repayment (interest first, or as specified per loan?).
- At what point is a loan considered overdue (days after due date)?
#You
yes and due date can be added when giving a loan

- Who decides a loan is a default, and does it require both partners?
#You
the partner that gives loan 
no need of both partner to decide 

---

## 11. IPO Partnerships in Detail

### 11.1 How it works today

- You participate in about two or three IPO partnerships with outside people at any one time.
- Example: P1's side puts in ₹60,000, the outside party puts in ₹60,000, making ₹1,20,000 available.
- About eight accounts are used to apply.
- If any account gets an allotment, profit is split 50:50 between **P1's side** and **the outside side**.
- P1's side is treated as **one unit**. The outside party's share is never split between you and Partner B. Your internal split happens later, under P1's own rules.

### 11.2 What each IPO partnership records

- Partnership name, participants and sides
- Each side's contribution
- Agreed profit-sharing ratio (default 50:50, but stored per partnership)
#You
give option to change default
- Accounts used for applications: holder name, who controls it, which side it belongs to
- Each IPO applied to: name, date, amount blocked per account
- Results per account: allotted or not, shares received
- Refunds / unblocked amounts
- Sale of allotted shares: date, price, proceeds, charges
- Expenses
- Final profit and each side's share
- Settlement: whether each side has actually been paid its share

### 11.3 Flow of a single IPO round

1. Money is set aside from the IPO partnership pool.
2. Applications are made from several accounts; money is blocked.
3. Results come in; non-allotted money is released.
4. Allotted shares are sold (on listing day or later).
5. Profit = sale proceeds − cost − charges.
6. Profit is divided between sides per the agreed ratio.
7. P1's share flows into P1 as income; the outside side's share is recorded as owed to them until paid.

### 11.4 P1's own IPO reserve

Separate from external IPO partnerships, P1 keeps a target IPO reserve of ≈ ₹15,000 (see Section 7.3). This can be temporarily used for other opportunities; the system shows the shortfall against the target and where the money went.

### 11.5 Questions to confirm
- Is money in an external IPO partnership pooled into one bank account, or does each side keep its money in its own accounts?
#You
each side keep its money in its own accounts
and in partnership acc each partner keep money in there bank acc

- Is profit settled after every IPO, or at the end of the partnership?
#You
after every IPO
- Are the ~8 application accounts shared across all IPO partnerships, or specific to each?
#You
specific to each

---

## 12. Expenses and Charges

Missed expenses are a known cause of wrong profit figures.

### 12.1 Types of expense
- Brokerage and stock selling charges
- Taxes (e.g., securities transaction tax, stamp duty, GST on charges, capital gains tax if paid from the pool)
- Account maintenance charges (Demat AMC, etc.)
- Bank fees
- Currency conversion charges (US stocks)
- Other transaction costs

### 12.2 Rules
- Every expense is linked to the account and, where possible, the specific investment or transaction that caused it.
- Expenses linked to a purchase increase its cost; expenses linked to a sale reduce its proceeds. Either way, they reduce profit.
- When a statement shows a charge that is not in the system, it appears in the issues list (Section 15) until recorded.

---

## 13. Contributions, Profit and Profit Sharing

### 13.1 Contributions and withdrawals
- Each partner's contributions are recorded separately, with date, amount, source (e.g., parents, earnings, savings), and the receiving account.
- Withdrawals (money taken out by a partner) are recorded separately.
- Each partner's **capital balance** = contributions − withdrawals + allocated profit − allocated losses.

### 13.2 Types of profit the system must separate
| Type | Meaning |
|---|---|
| **Realised profit** | Profit from things actually sold or completed (stock sold, IPO shares sold, interest received). |
| **Unrealised gain/loss** | Change in value of things still held (stocks not yet sold). Not yet real money. |
| **Interest income** | Interest received from loans and bonds. |
| **Expenses** | All charges and costs. |
| **Net profit** | Realised profit + interest income − expenses − losses. |
| **Reinvested** | Profit left in the pool and used again. |
| **Distributed / withdrawn** | Profit actually paid out to a partner. |

### 13.3 How profit is shared between you and Partner B

Your plan: profit is shared in proportion to contribution (e.g., ₹2 lakh vs ₹3 lakh → 40% : 60%), not by amount of work.

**A fairness problem to resolve:** contributions are made at different times. If you put in ₹50,000 two years ago and Partner B puts in ₹50,000 last week, a simple ratio at review time would give Partner B a full share of two years of profit that their recent money did not help earn.

Three possible methods:

| Method | How it works | Fairness | Simplicity |
|---|---|---|---|
| **A. Simple ratio** | Split by total contributions at review time | Low when contributions are uneven in time | Very simple |
| **B. Time-weighted** | Weight each contribution by how long it was in the pool | High | Moderate |
| **C. Units (like a mutual fund)** | Every contribution buys "units" of the pool at the pool's current value; profit share = units held | High, and handles withdrawals cleanly | Moderate; the
#You
in our case we do meeting and split overall  profits at any random day like twice a year 
so while spliting give option how a profit will be splited system does the work |

**Recommendation:** Method C (units). The system does the calculation automatically, and it stays fair even with frequent small contributions and withdrawals. However, this is your and Partner B's decision, and the system should support at least Method A and Method C so you can compare.

### 13.4 Review periods
- You review profits once or twice a year rather than after every transaction.
- The system supports **closing a period**: at the review, figures are calculated, both partners approve, profit is allocated to each partner's capital, and the period is locked.
- Locked periods cannot be changed silently. Any later correction to a locked period requires both partners' approval and is clearly shown.

### 13.5 Questions to confirm
- Which profit sharing method (A, B or C)?
#You
give all option by explaning what that option mean
- Are unrealised gains included when sharing profit at review, or only realised profit?
#You
only relised profit
- Does a contribution made through a loan co-funding or IPO deal count as a contribution to P1?
#You
give option

for now we are keeping ipo profit seperate where a person cash out every ipo profit i mean a profit from each ipo that they apply and mostly reinvest profit

loans 
for now we cash out profit when we meet once of twice a year and mostly this profit will be  reinvested automatically for giving loans or other pourpose 


---

## 14. Importing Three Years of History

The existing Google Sheets cannot be assumed complete or correct. The goal is a trustworthy starting point, not a perfect reconstruction of every past rupee.

### 14.1 Recommended approach: verified opening balances plus imported history

1. **Choose a cut-off date** (for example, the start of the current month).
2. **Establish opening balances on that date**, verified against real evidence:
   - Bank statements for each bank account
   - Broker statements / holdings for each Demat and INDmoney
   - Mutual fund and bond statements
   - Physical count of silver
   - A list of every active loan with outstanding principal, confirmed with borrowers where possible
   - Each partner's contribution total (as best known)
3. **Import the historical Google Sheets** as reference records, labelled "imported — unverified".
4. **Verify step by step.** Each imported item gets a status:
   - **Verified** — matched to a statement or other evidence
   - **Estimated** — best guess, no evidence yet
   - **Disputed** — partners disagree
   - **Missing** — known to have happened but no record found
5. From the cut-off date onwards, every transaction goes through the new system.

### 14.2 Why not reconstruct everything first?
Reconstructing hundreds of past loans and three years of transactions before using the system could take months and stall the project. Verified opening balances let you start using the platform immediately, while history is cleaned up in the background.

### 14.3 The contribution question
Each partner's total contribution is the most sensitive figure. It should be built up from evidence (bank transfers, sheet entries) and both partners must approve the final opening figures. Until then, contributions show as "estimated".

---

## 15. Reconciliation and the Issues List

### 15.1 Reconciliation
Reconciliation means comparing the system's records with reality.

- For each bank account, Demat, INDmoney, mutual fund and bond: enter or upload the statement balance on a date; the system compares it with its own balance on that date.
- If they match, the account is marked "reconciled as of [date]".
- If they don't, the difference appears in the issues list.
- For loans: periodically confirm outstanding balances with borrowers (linked borrowers can confirm on the platform).
- For silver: periodic physical check.

**Later:** upload statement files (PDF/CSV) and let the system match transactions automatically, flagging the unmatched ones.

### 15.2 The issues list
A single place for everything unresolved:

- Missing information (e.g., "Loan to X: interest rate unknown")
- Mismatches (e.g., "Federal Bank: system ₹10,000, statement ₹9,640")
- Unverified figures (e.g., "Opening contribution — Partner B — estimated")
- Disagreements between partners
- Drafts waiting for confirmation
- Overdue loans
- Items to verify (e.g., "Broker name 'Kro' — confirm")

Each issue has an owner, a status (open, resolved), and a note on how it was resolved. The dashboard always shows the number of open issues.

---

## 16. The AI Assistant

### 16.1 Purpose
To make recording transactions effortless. Instead of filling forms, a partner types (or later speaks) a sentence, and the assistant prepares the correct entries.

### 16.2 How it works, step by step

1. **The partner says something**, e.g., "Move ₹5,000 from the IPO reserve to a loan for Borrower D."
2. **The assistant identifies the transaction type** (contribution, transfer, loan, repayment, expense, investment, sale, withdrawal, etc.).
3. **It checks for missing or unclear details** and asks follow-up questions. For example: "Which bank account did the money leave from? What interest rate and due date did you agree with Borrower D?"
4. **It shows a clear draft (preview)** of exactly what will be recorded: both sides of every movement, the accounts affected, the purpose changes, and how balances will change.
5. **The partner confirms, edits, or cancels.**
6. **Only after confirmation** are the entries saved, with the original message kept as a note.

### 16.3 Behaviour rules for the assistant
- Never records anything without confirmation.
- Never guesses a missing amount, account, date, borrower or split. It asks.
- Always splits loan repayments into principal and interest.
- Always records both sides of a transfer.
- Always links an expense to an account or investment.
- Uses existing names (accounts, borrowers, investments) and asks before creating new ones.
- Can answer questions too, e.g., "How much does Borrower D owe?", "What is our IPO reserve right now?", using only recorded data, and says so when data is incomplete.

### 16.4 Example conversations

| You say | What the assistant does |
|---|---|
| "I added ₹10,000 to our partnership." | Asks which account received it and the date. Draft: bank +₹10,000; your contribution +₹10,000. |
| "Move ₹5,000 from the IPO reserve to a loan." | Asks who the borrower is, the terms, and the bank account. Draft: IPO reserve purpose −₹5,000; bank −₹5,000; loan receivable +₹5,000. Notes reserve now below target. |
| "We received ₹2,000 interest from a borrower." | Asks which borrower and loan, and confirms the whole ₹2,000 is interest (no principal). Draft: bank +₹2,000; interest income +₹2,000. |
| "Transfer ₹10,000 to our Federal Bank account for US stocks." | Asks the source account and reference. Draft: source bank −₹10,000; Federal Bank +₹10,000. No income, no contribution. |

### 16.5 Draft confirmation between partners
**Question to confirm:** Is one partner's confirmation enough, or should certain entries need both partners?

**Recommendation:**
#You
this is good 
follow this

- Normal entries: confirmed by the partner who entered them; the other partner gets a notification and can "acknowledge" or "raise an issue".
- Sensitive entries require both partners: changing contributions, withdrawals, profit distribution, write-offs, and changes to locked periods.

### 16.6 Manual entry is always available
Every action the assistant can do must also be possible through a normal form. The assistant is a shortcut, not the only way in. This also means the accounting can be built and tested before the assistant exists.

---

## 17. Records, Edits and the Audit Trail

- Every record has a unique ID, a date of the transaction, a timestamp of when it was entered, and who entered it.
- Related entries are linked (e.g., a loan and all its repayments; a US stock purchase and its currency conversion).
- Supporting documents (screenshots, statements, agreements, receipts) can be attached to any record.
- **No silent edits or deletions.** A correction creates a new linked entry that reverses or adjusts the original. Both remain visible.
- The audit trail shows, for every record: who created it, who changed it, what changed, when, and why (a required reason note for corrections).
- The full history can be exported (e.g., to a spreadsheet) at any time, so your data is never trapped in the platform.

---

## 18. What Each Dashboard Shows

### 18.1 My Home (Level 2)
- List of partnerships and relationships with a one-line summary each
- Pending invitations
- My personal holdings (e.g., my crypto)
- My total share across partnerships
- Money owed to me / by me personally
- My to-do: drafts to confirm, issues assigned to me, overdue loans

### 18.2 Partnership Workspace — P1 (Level 3)
**Top summary**
- Total partnership value (with a reconciliation status indicator)
- Each partner's contributions, capital balance and share
- Cash available to use right now
- Open issues count and drafts awaiting confirmation

**Where the money is**
- Balances by bank / broker account
- Breakdown by asset class: Indian stocks, US stocks, IPOs, loans, mutual funds, bonds, silver, cash
- Breakdown by purpose: IPO reserve (vs target), unallocated cash, money lent out, money invested

**Performance**
- Realised profit, unrealised gain/loss, interest income, expenses, net profit — for the current period and all time
- Profit reinvested vs. distributed

**Loans**
- Total lent, principal outstanding, interest earned, overdue loans, defaults
- Per-borrower view, with "linked / not linked" indicator

**IPO partnerships**
- Each external IPO partnership with contributions, applications, allotments, profit, and amounts owed between sides

**Obligations**
- Amounts P1 owes outside partners and co-investors
- Amounts outsiders owe P1

**Trust & accuracy**
- Last reconciled date for each account
- Mismatches between records and statements
- Missing records and unverified figures
#You
also a tab that list all ongoing things like differnt brokerage apps under heading something like indian stocks, us stocks,.....


### 18.3 Borrower view
- Each loan: amount taken, date, interest terms, repaid so far (principal and interest separately), balance remaining, next due date
#You
it should be like a tab and info should be shown when he clicks on it 
as he could have taken many loans from differnt people

- Payment history
- Agreement document
- Ability to acknowledge a recorded payment or flag a disagreement

### 18.4 Personal holdings (crypto)
- Shown only on the owner's My Home, never mixed into P1 totals.

---

## 19. Look and Feel

- **Theme:** fully money-based — think wealth, trust and clarity. A palette inspired by currency and finance (deep greens, gold accents, clean neutral backgrounds), with both light and dark modes.
- **Clarity first:** numbers must be easy to read. Rupee formatting in the Indian style (₹1,20,000; ₹5.2 lakh).
- **Status colours** with consistent meaning: verified, estimated, disputed, overdue, reconciled.
- **Mobile friendly** from day one, since a mobile app is a future goal.
#You
also mobile friendly for browser as mostly we are going to use this website on our phones

- **Simple navigation:** My Home → Partnership → Section, with the AI assistant always reachable inside a partnership.
- Because you will redesign the website over time, the look and feel must be changeable without touching the accounting rules (see Section 22).

---

## 20. Open Questions to Confirm

These need answers from you and Partner B. None of them block planning, but several block building.

**People and accounts**
1. Confirm the exact broker name currently recorded as "Kro".
#You
i think u was mentioning it as bro and got mistyped as kro

2. List every bank account money passes through, its holder, and who operates it.
#You
not every acc just the acc where we have stored aur partnership money
also note that at 1st nothing should be there we will need to add them when we first login to website when an acc is created

3. Who is the holder of the INDmoney and Federal Bank accounts?
#You
u shouldnt hard code this details 
a use need to enter then when he create this section 

4. Who physically holds the silver?
#You
u shouldnt hard code this details 
a use need to enter then when he create this section 

5. Are both Demat accounts fully P1, or do they also hold personal stocks? If mixed, how are they separated?
#You
u shouldnt hard code this details 
a use need to enter then when he create this section 


**Money rules**
6. Profit sharing method: simple ratio, time-weighted, or units? (Section 13.3)
#You
give all option

7. Are unrealised gains included in profit sharing at review time?
#You
most of the time no

8. Default rule for splitting loan repayments between interest and principal.
#You
no 
a person can pay intrest principal ammount and intrest together or seperate 
when he pays together loan closes

9. Standard loan interest terms you use.
#You
need to be set when loan is given

10. When is a loan overdue, and who decides it is a default?
#You
a person who gave loan in partnership

11. IPO partnerships: pooled account or separate? Settled per IPO or at the end?
#You
profits Settled per IPO

12. Is the IPO reserve target fixed at ₹15,000, and are there other targets (e.g., minimum free cash)?

**Process**
13. Which entries need both partners' confirmation?
#You
idk u decide
like one where we split profits

14. Cut-off date for opening balances.
15. How often will you reconcile (monthly suggested)?
#You
cant say 
can be any day of year

16. Review dates for profit sharing (e.g., March and September).
#You
cant say 
can be any day of year



**Platform**
17. Should partnerships support more than two partners from the start? (Recommended: yes.)
#You
yes

18. Is the platform private to invited users for now, or is public sign-up allowed?
#You
public sign-up allowed once website is deployed online

19. Will digital loan agreements need legal validity (e.g., e-signature with identity verification), or are they informal proof for now?
#You
yes need digital agreement as default but give option when creating a loan not to


---

## 21. Build Phases

You asked to build the accounting and reconciliation foundation first, then the dashboard, and finally the AI assistant. Phases follow that order, with multi-user features placed where they are needed.

### Phase 0 — Decisions (no building)
- Answer the open questions in Section 20.
- List all accounts, active loans, holdings and IPO partnerships.
- Gather statements needed for opening balances.

### Phase 1 — Accounting Foundation
- Accounts, purposes, partners, contributions, withdrawals.
- Two-sided recording of every transaction with the golden rules enforced.
- Loans (including co-funding and principal/interest splits).
- Investments across all asset classes, including US stock currency handling.
- Expenses.
- IPO partnerships.
- Audit trail and correction-by-adjustment.
- Manual entry forms for everything.
- **Done when:** every example in this document can be recorded by hand and balances correctly.

### Phase 2 — Migration and Reconciliation
#You
this should not be in building phase
one website is ready a user need to add this things

- Opening balances at the cut-off date.
- Import of Google Sheets history with verification statuses.
- Statement comparison and the issues list.
- **Done when:** both partners agree the opening position, and every account is reconciled or has a logged issue.

### Phase 3 — Accounts, Partnerships and Dashboards
- Sign up / sign in; My Home; Partnership Workspace.
- Invitations, acceptance, roles and privacy rules.
- Full P1 dashboard and borrower view.
- Profit calculation and period closing.
- Money-based visual theme.
- **Done when:** you and Partner B use the platform daily instead of Google Sheets.

### Phase 4 — AI Assistant
- Natural-language input, follow-up questions, drafts, confirmation.
- Question answering from recorded data.
- **Done when:** common transactions are recorded through chat with no manual corrections needed.

### Phase 5 — Borrowers and Agreements
- Linking borrowers (Borrower C, Borrower D) to their loans.
- Digital loan agreements and payment acknowledgements.

### Phase 6 — Public Service and Mobile App
- Opening sign-up to the public.
- Mobile app.
- Automatic prices and statement imports.

---

## 22. Planning for Long-Term Change

You expect to use this for years and to redesign the website along the way. To make that safe:

1. **Keep the accounting rules separate from the design.** The rules about money (golden rules, loans, profit sharing) should live in one place and never depend on how a screen looks. A full redesign should never risk changing a number.
2. **Keep the AI separate from the accounting.** The assistant only prepares drafts; the same rules check and save them as for manual entry. You can change or replace the AI without touching the books.
3. **Keep records in a clear, structured database** with well-named tables and columns, so the data stays understandable and exportable even if the website changes completely.
4. **Write automated checks for the money rules** (for example: "a repayment of ₹5,500 on a ₹5,000 loan records ₹500 interest, not ₹5,500"). Every future change is tested against them.
5. **Keep this document up to date.** When a decision in Section 20 is made, record it here with the date. This document is the single source of truth for how the system is meant to behave.
6. **Choose well-known, long-lived technology** in the next planning step, so the project can be maintained for years.

---

## 23. Glossary

| Term | Meaning |
|---|---|
| **Partnership** | A shared arrangement between people, with its own records and dashboard. |
| **Partner** | A full member of a partnership who can see and record everything in it. |
| **Contribution** | Money a partner puts into the partnership from personal funds. |
| **Withdrawal** | Money a partner takes out of the partnership. |
| **Capital balance** | A partner's stake: contributions − withdrawals ± allocated profit/loss. |
| **Real account** | A place where money actually sits (bank, Demat, Federal Bank, silver). |
| **Purpose / earmark** | A label on money in a real account (IPO reserve, unallocated, etc.). |
| **Transfer** | Moving money between accounts or purposes. Never income. |
| **Principal** | The original amount lent. Getting it back is not profit. |
| **Interest** | The extra amount paid for borrowing. This is income. |
| **Realised profit** | Profit from completed sales or received income. |
| **Unrealised gain/loss** | Change in value of assets still held. |
| **Reconciliation** | Comparing system records with real statements. |
| **Opening balance** | The verified starting position on the cut-off date. |
| **Draft** | A proposed entry shown for confirmation before it is saved. |
| **Audit trail** | The permanent history of who created or changed each record, and when. |
| **Account holder** | The person whose name an account is in. |
| **Operator** | The person who actually uses the account. |
| **Linked** | A borrower or partner who has an account on the platform and can see their records. |
| **Period closing** | Locking a review period after profit has been calculated and agreed. |

---

*End of planning document. Next step: answer the open questions in Section 20, then move to a technical plan.*

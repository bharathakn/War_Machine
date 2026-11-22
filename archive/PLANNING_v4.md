# War Machine — Shared Money, Partnership & Loan Tracking Platform

**Planning Document — Version 4 (Final plan)**
**Date:** 22 November 2026
**Status:** Planning only. Nothing has been built yet.
**Previous version:** `archive/PLANNING_v1_with_comments.md` (Version 1 with the owner's review comments)

---

## Change Log

| Version | Date | Summary |
|---|---|---|
| 1 | 21 Nov 2026 | First draft, built around one example partnership. |
| 2 | 21 Nov 2026 | Rewritten for **any user**, not just the original two partners. Nothing is hard-coded: sections, accounts, loan terms, ratios and profit-split methods are all chosen by users. Owner's answers to all Version 1 questions applied. Added: user-created sections, "money on hold" and "other spending", flexible loans, payment details (UPI ID / QR code), digital agreements, profit-split wizard, getting-started setup, and protection of user data during website updates. Stock and fund tracking simplified to deposits, withdrawals and current value. Importing old records moved from a build phase to a user setup step. All brand and personal names replaced with generic ones. |
| 3 | 21 Nov 2026 | Partnerships start empty and members build their own sections. Joint deals made flexible: application accounts can come from any side or a third party, and money can be held by the side that applies. Loans: four repayment styles, interest formats, flat/reducing EMI, borrower-reported payments, close any time, optional reminders. Added partnership roles (admin, member, viewer), sign-in methods, notifications, out-of-pocket costs, platform operator access and privacy, account deletion. AI assistant: English only. Full list in `PLANNING_CHANGES_v3.md`. |
| 4 | 22 Nov 2026 | Final planning version. Added first-time details, full profile (photo, per-detail privacy, payment details, security, preferences, trust info) and ways to find people. Added Golden Rule 12 (zero running cost): phone/SMS sign-in removed, AI assistant on a free service with a daily limit, agreements confirmed by email code. Design finalised: name "War Machine", bold cash-note style, follows phone light/dark, bottom tab bar, intro page. Full list in `PLANNING_CHANGES_v4.md`. |

---

## How to Read This Document

This document explains, in plain English, what the platform does, how it behaves, and the rules it must always follow. It does not describe code or technology. That comes in a separate technical plan.

**The platform is for anyone.** The original problem came from two friends running a joint investment pool, and that case is used throughout as an **example**. Every feature must work for any person or group, with any kind of investment, in any combination.

Generic names used in examples:

| Name | Meaning |
|---|---|
| Partner A, Partner B, Partner C… | Members of a partnership |
| Partnership 1 (P1) | An example investment partnership between Partner A and Partner B |
| Borrower C, Borrower D | Example borrowers |
| Bank 1, Bank 2… | Example bank accounts |
| Broker 1, Broker 2… | Example stock/investment apps |
| Exchange 1 | Example crypto app |

---

## Table of Contents

1. What We Are Building
2. Golden Rules
3. Who Uses the Platform
4. How the Website Is Organised
5. Partnerships, Invitations and Privacy
6. Sections — Users Decide What They Track
7. How Money Is Recorded, Stored and Shown
8. Where Partnership Money Is Kept
9. Investment App Sections (Stocks, Funds, Crypto and Similar)
10. Loans
11. Joint Deals (e.g., IPO Partnerships)
12. Spending, Charges and Money on Hold
13. Contributions and Profit Splitting
14. Getting Started: Setup and Bringing in Old Records
15. Checking Against Reality and the Issues List
16. Who Must Confirm What
17. The AI Assistant
18. Records, Edits and the Audit Trail
19. Dashboards and Screens
20. Personal Money vs. Partnership Money
21. Look and Feel
22. Keeping User Data Safe Through Every Update
23. Planning for Long-Term Change
24. Build Phases
25. Confirmed Decisions
26. Glossary

---

## 1. What We Are Building

### 1.1 The problem
People who pool money together — friends, family, small groups — usually track it in spreadsheets. Those spreadsheets record what goes **in**, but not what happens **after**: where money moved, which loans are still out, what charges were paid, and what the real profit is. Over time, members end up with different numbers and no way to prove which is right.

**Example:** Partner A and Partner B have pooled money for three years across stocks, foreign stocks, IPOs, loans, funds, bonds and silver. Their spreadsheet says the loan profit is ₹35,000; one partner's own calculation says ₹30,000. Neither can prove where every rupee went.

### 1.2 The solution
A shared website (mobile-browser first, app later) where:

1. Every rupee is traceable from the moment it enters to the moment it leaves.
2. Users create their own **sections** for whatever they invest in — nothing is fixed in advance.
3. Money can move freely between sections and purposes without losing track.
4. Each person signs in and sees their own world: their partnerships, loans and personal holdings.
5. A partnership can have any number of members, and everyone in it sees the full picture.
6. Borrowers and outside partners see only the part that concerns them.
7. Recording is as easy as typing a sentence to an AI assistant, which prepares a draft and records nothing until a person confirms.
8. Lenders can create digital loan agreements and share payment details (UPI ID / QR code).

### 1.3 Priorities
First, solve the original owners' problem completely. At the same time, build everything so that any member of the public can sign up and use it the same way.

---

## 2. Golden Rules

These apply to every feature, screen, update and AI response.

1. **Never invent or guess.** Missing information is flagged and asked about, never filled in.
2. **Nothing is recorded without confirmation.** Drafts first, then a person confirms.
3. **Moving money is not earning money.** Transfers between accounts, sections or purposes are never income, profit or a new contribution.
4. **Getting principal back is not income.** Only interest is income.
5. **Every movement has two sides.** Money always leaves somewhere and arrives somewhere.
6. **Personal and partnership money stay separate** unless a user explicitly moves or merges them.
7. **Records are permanent.** Nothing is silently changed or deleted. Corrections are visible, linked adjustments.
8. **Uncertainty is visible.** Estimated, unverified or disputed figures are always labelled.
9. **People see only what they are allowed to see.**
10. **Nothing is hard-coded.** Sections, accounts, institutions, ratios, interest terms and split methods are chosen by users. The platform provides sensible defaults that can always be changed.
11. **User data survives every website update.** Updating or redesigning the website must never lose, damage or change a user's records (see Section 22).
12. **Zero running cost.** The website is built and run using only free services. Any feature that would cost money (such as SMS) is left out or replaced with a free alternative. Features that rely on a free service with limits (such as the AI assistant) must keep working sensibly when the limit is reached.

---

## 3. Who Uses the Platform

Everyone has one personal login. What they can see depends on their role in each partnership or loan.

| Role | What they can do |
|---|---|
| **Partnership admin** | Everything a member can do, plus: add and remove members, change partnership settings, make another member an admin. The person who creates a partnership is its first admin. A partnership can have more than one admin and must always have at least one. |
| **Partner (member)** | See everything inside their partnership. Create, confirm and correct entries. Use the AI assistant. Invite borrowers and co-investors. |
| **Viewer** | See everything inside the partnership but cannot record or change anything (e.g., a parent who wants to follow along). Viewers have no share in profit. |
| **Borrower** | See only loans where they are the borrower, from any lender, each in its own tab. Sign agreements, see payment details, acknowledge payments. |
| **Outside co-investor** | See only the specific deal or co-funded loan they are part of, and their share. |
| **Unlinked person** | A name in the records with no account (e.g., a borrower who hasn't signed up). Fully tracked; can be invited later and then sees their history. |

- The same person can be a partner in one place, a borrower in another, and a co-investor in a third.
- Every loan or deal shows whether the other person is **linked** (can see it) or **not linked** (record only).
- Public sign-up is allowed once the website is deployed online.

### 3.1 Signing in
People can sign up and sign in with either:
- **Email and password** (with "forgot password" by email)
- **Google sign-in**

A person can connect both methods to the same account, so they never end up with two separate accounts. Phone-number sign-in by SMS code is **not** planned, because SMS costs money (see Golden Rule 12).

### 3.1a First-time details (after first sign-in)
Before using the website, a new user fills in a short "About you" screen:

| Detail | Required? | Notes |
|---|---|---|
| **Full name** | Required | Shown to partners and borrowers. |
| **Username** | Required, unique | E.g., `@partner_a`. Lets others find and invite them without sharing a phone number or email. Can be changed later if the new one is free. |
| **Email** | Required, verified | Verified by a link sent to the email (free). Filled in automatically for Google sign-in. |
| **Phone number** | Required | Not verified (SMS verification costs money). No "verified" or "not verified" label is shown anywhere; it is simply a contact detail. |

Everything else (photo, bio, city, payment details) is optional and can be added later from the profile.

### 3.1b Profile
Tapping one's **profile photo** (top of the screen) or the **Me** tab opens the profile. It has five parts:

1. **About me** — photo, full name, username, email, phone, city, short bio. The photo can be **uploaded** (automatically shrunk to save storage) or a generated **avatar** with initials can be chosen.
2. **Privacy** — each detail has its own setting:
   - **Everyone** — any signed-in user can see it
   - **My connections** — only people I share a partnership, loan or deal with
   - **Only me**

   Name, username and photo are always visible to everyone, so invitations work. Sensible defaults: email and phone = My connections; city and bio = Everyone.
3. **Payment details** — saved UPI IDs and QR codes, used on loans (Section 10.9).
4. **Security** — change password, see linked sign-in methods (email, Google), see devices where the account is signed in, sign out of all devices, delete account (Section 3.3).
5. **Preferences** — light/dark mode (default: follow the phone's setting), number format, and notification choices (Section 3.2).

**Trust info (optional, off by default):** a user can choose to show a small trust panel on their profile: "Email verified", "Member since [month year]", and "Loans repaid on time: X of Y" (counted only from loans recorded on the platform). Nothing in this panel is shown unless the user switches it on.

**Viewing someone else's profile:** shows only what that person allows. It never shows anything about their partnerships, loans or money.

### 3.1c Finding people to invite
When inviting someone to a partnership, loan or deal, a user can find them by:
- **Username** search (`@username`)
- **Exact phone number or email** (must type the full number/email; no browsing)
- **Name search** — only finds people whose profiles are visible to Everyone
- **Invite link or QR code** — shared outside the website; whoever opens it can accept (after signing up if needed)

### 3.2 Notifications
People are told about important events (a draft waiting for them, a payment reported, a loan overdue, an invitation, a profit split to approve) through:
- **Inside the website** — a bell icon with a list of notifications
- **Email**
- **Phone push notifications** — pop-up alerts in the phone browser, and later in the app

Each person can choose which events they want on which channel. WhatsApp/SMS alerts are not planned for now.

### 3.3 Deleting an account
A person can delete their account. Their personal sections and personal data are removed. Records shared with others (partnership entries, loans with another person) **stay** for the other people involved, because those records belong to them too. The deleted person's name on those records is kept so the history still makes sense.

---

## 4. How the Website Is Organised

### Level 1 — Front Page, Sign In / Sign Up
- Visitors who are not signed in see a **short intro page**: what War Machine does, a few key benefits, and **Sign up** / **Sign in** buttons.
- New users then fill in the first-time details (Section 3.1a).
- Nothing financial is visible before signing in.

### Moving around (on a phone)
A fixed **bottom tab bar**, always visible:

| Tab | Opens |
|---|---|
| **Home** | My Home (Level 2) |
| **Partnerships** | List of partnerships → tap one to open its workspace (Level 3) |
| **Add (+)** | Quick actions: add money, move money, give loan, record payment, record charge, ask the AI assistant |
| **Loans** | Loans I gave and loans I took |
| **Me** | Profile (Section 3.1b) |

The profile photo also appears at the top of the screen, with the notification bell beside it. On larger screens the same tabs appear as a side menu.

### Level 2 — My Home (personal dashboard)
Shown right after signing in. It belongs only to that person.
- **My partnerships** — every partnership they belong to, with a one-line summary each.
- **My loans** — loans they gave personally, and loans they have taken (one tab per loan).
- **Pending invitations** — partnership, loan or deal requests to accept or decline.
- **My personal sections** — things that belong only to them (e.g., their own crypto app).
- **Needs my attention** — drafts to confirm, issues, overdue loans, profit splits awaiting approval.

A person never sees partnerships they are not part of, even if they share another partnership with one of its members.

### Level 3 — Partnership Workspace
Opened by tapping a partnership. Contains:
- The partnership dashboard (Section 19).
- The **Holdings tab**: all sections grouped under headings the members created.
- Loans, joint deals, contributions, spending and money on hold.
- The AI assistant.
- Draft queue, issues list, full history and audit trail.
- Members and linked outsiders, and what each can see.

---

## 5. Partnerships, Invitations and Privacy

### 5.1 Partnerships
- A partnership can have **any number of members**.
- A person can belong to **any number of partnerships**.
- Each partnership has a name, members, a main currency (default ₹, changeable), and its own settings.

### 5.2 Kinds of relationship
| Kind | Example |
|---|---|
| **Investment partnership** | P1: Partner A + Partner B pooling money. |
| **Personal loan** | Partner B lends their own money to Borrower C. Not part of P1. |
| **Partnership loan** | P1 lends to Borrower D. Fully visible in P1; Borrower D sees only that loan. |
| **Co-funded loan** | P1 provides ₹6,000 and an outsider ₹4,000 for one ₹10,000 loan. |
| **Joint deal** | P1 (as one side) and another group pool money for IPOs. |

### 5.3 Creating a partnership
1. A person creates a partnership and gives it a name and main currency. They become its admin.
2. The new partnership is **completely empty**: no sections, accounts, headings or purposes exist yet.
3. The members build it themselves, exactly as a person builds their personal space: they create headings and sections (Section 6), add the bank and app accounts that hold partnership money (Section 8), and set any purposes and targets.
4. A short guided setup walks them through this the first time they open the partnership (Section 14).

### 5.4 Invitations
1. A person creates a partnership, loan or deal.
2. They invite others by username, email, or a shareable link, stating the role offered.
3. The invitee signs up (if needed) and accepts.
4. Only then does the link become active.

### 5.5 Privacy
- Members see everything in their partnership.
- Borrowers see only their own loans.
- Co-investors see only their deal and their share.
- No one sees a partnership they are not a member of.

### 5.6 Leaving a partnership (later feature)
A member may leave in future. Their capital balance at that date is settled and recorded. Detailed rules will be planned when needed.

---

## 6. Sections — Users Decide What They Track

This is the heart of making the platform universal. **Nothing like "Indian stocks" or "US stocks" is built in.** Users create sections for whatever they actually do, and can add new ones at any time (e.g., "International market", "Gold", "Startup fund").

Sections work **the same way in two places**:
- **Personal space** — on a person's My Home, for things that belong only to them.
- **Inside a partnership** — for things that belong to the partnership. When a partnership is created it has no sections; its members create them, choose headings and types, and add new ones whenever the group starts something new.

### 6.1 Creating a section
A user chooses:
- **Name** — anything (e.g., "Indian Stocks", "US Stocks", "Silver").
- **Heading / group** — to organise the Holdings tab (e.g., "Stocks", "Physical assets").
- **Type** — decides how the section behaves (see 6.2).
- **Owner** — a partnership, or the person personally.
- **Details** — institution name, account holder, who operates it, currency, notes. All typed in by the user.
- **Optional target** — e.g., "Keep ₹15,000 for IPOs".

### 6.2 Section types
| Type | Used for | What is tracked |
|---|---|---|
| **Bank / cash account** | Bank accounts, cash in hand | Money in and out, balance |
| **Investment app** | Stock apps, fund apps, crypto apps, bond apps, foreign-stock apps | Deposits, withdrawals, current value (Section 9) |
| **Loans** | Money lent to people | Loans, payments, interest, balances (Section 10) |
| **Joint deal** | IPO partnerships and similar shared deals | Sides, money, results, settlement (Section 11) |
| **Physical asset** | Silver, gold, anything physical | Purchase cost, quantity, who holds it, current value |
| **Money on hold** | Security deposits, minimum balances, locked funds | Amount held, where, whether refundable (Section 12) |
| **Other** | Anything that doesn't fit | Money in, money out, value |

New types can be added in future without disturbing existing data.

### 6.3 Example: how P1 might set itself up
Heading "Stocks": *Indian Stocks — Broker 1*, *Indian Stocks — Broker 2*, *US Stocks — Broker 3*. Heading "Lending": *Loans*. Heading "IPOs": *IPO Deal with Group X*. Heading "Physical": *Silver*. Heading "Funds": *Mutual Funds — Broker 4*. Plus bank accounts *Bank 1* and *Bank 2*.

A brand-new user, and a brand-new partnership, both start with **nothing** and add only what they need. In a partnership, members and admins can create sections; viewers cannot.

---

## 7. How Money Is Recorded, Stored and Shown

### 7.1 Every movement has two sides
Each entry says where money came **from** and where it went **to**.

- "Partner A added ₹10,000" → Bank 1 +₹10,000; Partner A's contribution +₹10,000.
- "Lent ₹5,000 to Borrower D" → Bank 1 −₹5,000; Borrower D owes +₹5,000. No profit.
- "Borrower D paid ₹500 interest" → Bank 1 +₹500; interest income +₹500.
- "Borrower D paid back ₹5,000 principal" → Bank 1 +₹5,000; Borrower D owes −₹5,000. No profit.

### 7.2 How it is stored
- Every entry is saved as **one row** in a table, with: a unique ID, the date it happened, when it was entered, who entered it, the amount, where money came from, where it went, the type of entry, the purpose, a reference number, notes and attachments.
- **Balances are never typed in directly.** They are always calculated by adding up the entries. That is why two people looking at the same data always see the same number.
- Related entries are linked (e.g., a loan and all its payments).

### 7.3 What a person actually sees
Users never see accounting jargon like "debit" or "credit". They see:
- **Simple forms or chat** to record things ("Add money", "Move money", "Give loan", "Record payment", "Record charge").
- **A timeline of cards**, each in plain words: "₹5,000 moved from Bank 1 to Loan — Borrower D · 3 Nov · by Partner A". Tapping a card shows both sides, notes, attachments and edit history.
- **Balances and totals** on the dashboard, each tappable to see the entries behind it.

### 7.4 Real accounts vs. purposes
- A **real account** is where money actually sits (Bank 1, Broker 1, silver).
- A **purpose** is a label on money in a real account ("IPO reserve", "free to use").
- Reassigning money from one purpose to another is not income. The dashboard shows targets and shortfalls, e.g., "IPO reserve — target ₹15,000, now ₹6,000 (₹9,000 lent to Borrower D on 3 Nov)."
- Targets are optional and set by users.

### 7.5 Categories the dashboard keeps apart
Bank balances · Free cash · Money reserved for a purpose · Money lent out · Money invested · Money on hold · Money owed to us · Money we owe others · Money spent.

### 7.6 Interest is counted when received
Interest becomes income when it is actually paid. Agreed-but-unpaid interest is shown separately as "interest expected" and never counts as profit.

---

## 8. Where Partnership Money Is Kept

- Partnership money is usually kept **in each member's own bank or app accounts**, not one shared account.
- So each account records: **holder** (whose name), **operated by** (who uses it), and **how much of it belongs to which partnership** and how much is personal.
- Example: "Bank 1 (Partner A) holds ₹40,000: ₹25,000 belongs to P1, ₹15,000 is Partner A's personal money."
- Only accounts that hold partnership money need to be added to the partnership.
- An account may be held in a family member's name but operated by a partner; both are recorded.

---

## 9. Investment App Sections (Stocks, Funds, Crypto and Similar)

To keep things easy, the platform **does not track individual shares, funds or coins** inside an app. Updating every trade would be too much work.

For each investment app section, users record only:
1. **Deposits** — money moved into the app (from which account).
2. **Withdrawals** — money taken out of the app (to which account).
3. **Current value** — the total value shown in the app, updated whenever the user wants, with the date.
4. **Charges** (optional) — fees deducted, if the user wants to record them separately.
5. **Foreign currency** (optional) — for apps in another currency: amount in both currencies and the exchange rate on deposit and withdrawal.

**Profit for the section = current value + total withdrawn − total deposited.**
- Profit on money already withdrawn counts as **realised**.
- Profit still inside the app counts as **unrealised**.
- The value shows its date ("as of 12 Nov") so everyone knows how fresh it is.

The same approach works for stocks, foreign stocks, mutual funds, bonds and crypto. Physical assets work the same way, with quantity (e.g., grams) and who physically holds them.

---

## 10. Loans

Loans must be **flexible**, because real borrowers don't always pay exactly as agreed.

### 10.1 Creating a loan
When giving a loan, the lender enters:
- Borrower (linked user or just a name)
- Lender: which partnership, or the lender personally
- Funders and their shares (for co-funded loans)
- Amount, date and source account/purpose
- **Interest terms** — one of: **% per month**, **% per year**, **fixed amount** (total, or per month), or **no interest**. A default rate can be saved in settings and changed on any loan.
- **Repayment style** — see 10.2
- **Due date** (optional)
- **Payment details** — the lender's UPI ID and/or QR code, shown to the borrower so they can pay
- **Digital agreement** — ON by default; can be switched off for that loan
- **Reminders** — ON or OFF for that loan (only works for linked borrowers)
- Notes and attachments

### 10.2 Repayment styles
The lender picks one when creating the loan:

| Style | How it works |
|---|---|
| **Free-form** | The borrower pays any amount at any time. |
| **Monthly interest, principal at end** | Interest is due every month; the full principal is due on the end date. |
| **Fixed instalments (EMI)** | Equal monthly payments covering interest and principal, with a schedule. The lender picks **flat** (interest on the original amount every month) or **reducing** (interest only on what is still owed). |
| **One-time lump sum** | Principal and interest paid back together in one go, on or before the due date. |

For scheduled styles, the platform shows the expected payments and due dates. These are a **guide only**: they are never counted as income, and what actually happens is always what gets recorded.

### 10.3 Recording payments
- Each payment is recorded as **interest**, **principal**, or **both** (with how much of each).
- Interest can be paid on its own, principal on its own, or both together.
- **Partial or lower payments are allowed.** Whatever the borrower actually paid is what is recorded. Nothing is assumed.
- **Borrowers can report a payment themselves** (e.g., "I paid ₹500 today"), with a screenshot as proof. It only counts after the lender confirms it. If the lender disagrees, it goes to the issues list.
- The AI assistant always asks which part is interest and which is principal if it isn't clear.

### 10.4 Closing a loan
- When principal and interest are paid together as a final settlement, the loan is **closed**.
- The lender can close a loan **at any time, regardless of how much interest was paid**. Only the interest actually received counts as income; no shortfall is tracked.
- If some **principal is still unpaid** when the lender closes the loan, the lender chooses:
  - **Write it off** — recorded as a visible loss, or
  - **Still owed** — the loan stays open for the remaining principal only.

### 10.5 Overdue, reminders and default
- A loan with a due date becomes **overdue** automatically once the date passes and it isn't closed. For scheduled styles, each missed instalment is also marked overdue.
- If reminders are on, a linked borrower is reminded a few days before each due date and again when overdue, by the borrower's chosen notification channels.
- Only the **lending partner** (the partner who gave or manages the loan) decides that a loan is a default. Other partners are notified. The unrecovered principal is recorded as a visible loss.

### 10.6 Co-funded loans
Records each funder's share of the principal, the agreed interest split (e.g., 60:40, set per loan), what each funder is owed back, and whether each outside funder has been paid.

### 10.7 Loan profit — one formula
**Loan profit = interest actually received − loan-related charges − principal written off (by default or when closing).**
Principal returned is never profit. Because each payment is labelled once when it is recorded, every report gives the same answer.

### 10.8 Digital loan agreement
- Created from the loan details; the borrower reviews and accepts it in the app.
- Acceptance records who accepted, when, and how they were verified (a one-time code sent to their verified email).
- Stored as a downloadable document attached to the loan.
- Optional per loan (on by default).
- Payments acknowledged by the borrower are also recorded against the agreement.

### 10.9 Payment details
- A lender can save one or more UPI IDs and QR codes in their profile.
- Each loan shows the borrower which one to pay to.
- The platform does **not** move money itself; the borrower pays through their own payment app, and the payment is then recorded and (optionally) acknowledged by both sides.

---

## 11. Joint Deals (e.g., IPO Partnerships)

### 11.1 How it works
- Two or more **sides** pool money for a shared purpose (e.g., IPO applications).
- A side can be a single person or a whole partnership. For example, P1 acts as **one side**; the other side's share is never split between P1's members.
- Profit-sharing ratio defaults to **50:50** and can be changed per deal.
- **Profit is always split by the deal's ratio**, no matter whose application account got the allotment or whose money was in it.
- **Profit is settled after every IPO.**

### 11.2 Application accounts — flexible
Each deal has its own list of application accounts (e.g., Demat accounts), and that list is flexible:
- An application account can belong to **any side**, or to a **third person** (e.g., a relative who lets the group apply through their Demat account).
- The same account can be used in more than one deal if the users want.
- Third-party account holders receive **nothing** from the deal; all profit stays with the sides. (They are recorded only so everyone knows whose account was used.)
- For each account, the deal records: holder, who operates it, and which side is responsible for it.

### 11.3 Where the money sits — flexible
A side does not have to keep its own money. If one side has fewer application accounts, it can **send its money to the side that has them**, and that side applies on its behalf.
- The platform records every such transfer: who sent it, who received it, how much, when.
- Money received this way is shown as **held on behalf of** the other side. It is **not** income and **not** a contribution for the side holding it; it is money owed back.
- After each IPO, the deal shows for each side: money it put in, money it is holding for others, its share of profit, and what it must pay or receive to settle.
- When the money is returned (or kept for the next IPO), that is recorded too.

### 11.4 What each deal records
Sides and their contributions · Who is holding whose money · Application accounts (holder, operator, responsible side) · Each IPO: name, date, amount blocked per account · Results: allotted or not, shares received · Refunds · Sale: date, price, proceeds, charges · Profit and each side's share · Settlement: what each side has paid or received.

### 11.5 One IPO round
1. Sides move money to whoever is applying, if needed (recorded as "held on behalf of").
2. Money is blocked across application accounts.
3. Results arrive; unallotted money is released.
4. Allotted shares are sold.
5. Profit = proceeds − cost − charges.
6. Profit is split by the deal's ratio and settled; the platform shows exactly who must pay whom.
7. P1's share enters P1 as income; P1's members split it later under P1's own rules.

---

## 12. Spending, Charges and Money on Hold

Money doesn't only go into investments. The platform has two extra buckets:

### 12.1 Spending and charges (money gone)
Brokerage, taxes, account maintenance charges, bank fees, currency conversion fees, and any other cost. Each is linked to the account or section that caused it, and reduces profit. Users can create their own spending categories.

**Paid from a member's own pocket:** if a member pays a partnership cost with personal money, the person recording it chooses each time:
- **Counts as their contribution** — their contribution goes up by that amount, or
- **Partnership owes it back** — shown as money owed to that member until it is repaid.

### 12.2 Money on hold (money still ours, but locked)
Minimum balances, deposits required to open an account, security deposits, amounts blocked for a period. This money still belongs to the partnership, so it is **not** spending and **not** a loss. It is shown separately so it isn't mistaken for free cash. When released, it moves back to free cash. If part of it is never returned, that part is recorded as spending.

---

## 13. Contributions and Profit Splitting

### 13.1 Contributions and withdrawals
- Each member's contributions are recorded separately: date, amount, source (optional), and receiving account.
- Withdrawals by a member are recorded separately.
- **Capital balance** = contributions − withdrawals + profit allocated − losses allocated.
- When a member contributes through a co-funded loan or a joint deal, the partnership chooses whether that counts as a contribution to the partnership (a setting, decided per partnership).

### 13.2 Kinds of profit kept apart
Realised profit · Unrealised gain/loss · Interest received · Spending · Net profit · Reinvested · Paid out to members.

### 13.3 Splitting profit — on any day
Groups split profit whenever they choose (e.g., twice a year at a meeting). There are no fixed dates. The platform offers a **Profit Split wizard**:

1. **Choose the period** — from the last split (or the start) to today, or any dates.
2. **Choose what to include** — realised profit only (**default**), or realised + unrealised.
3. **Choose the method** — each explained in plain words on screen:

| Method | What it means in simple words | Good when |
|---|---|---|
| **Equal** | Everyone gets the same share. | Members put in equal money and effort. |
| **By total contribution** | Share = your money ÷ everyone's money, on the split date. | Contributions were made at roughly the same time. |
| **By time and amount** | Money that stayed in longer earns more. ₹10,000 for 12 months counts more than ₹10,000 for 1 month. | Members added money at very different times. |
| **By units (like a mutual fund)** | Each contribution "buys units" at the pool's value that day. Your share = your units ÷ all units. | Frequent contributions and withdrawals; the fairest. |
| **Custom percentages** | Members type the percentages they agreed. | Any special arrangement. |

4. **Preview** — the system calculates each member's share and shows how it got there.
5. **Approve** — **all members must approve** the split.
6. **Record** — profit is allocated to each member's capital. Members can then choose to withdraw it or leave it in (reinvest).
7. **Lock** — the split period is locked. Changes to a locked period need all members' approval and are clearly shown.

The partnership can save a preferred method as its default.

---

## 14. Getting Started: Setup and Bringing in Old Records

This is something **users do after the website is live**, not a building step. The platform provides the tools.

### 14.1 First sign-in
A new account is **empty**. A short guided setup helps the user:
1. Create or join a partnership (or skip to personal use).
2. Add accounts and sections they actually use.
3. Enter starting balances.

### 14.1a First time inside a new partnership
A new partnership is also **empty**. The first time members open it, a guided setup helps them:
1. Invite the other members and choose roles (admin, member, viewer).
2. Create headings and sections for what the group invests in.
3. Add the bank and app accounts that hold partnership money, and how much of each belongs to the partnership.
4. Set purposes and targets (optional).
5. Choose a start date and enter starting balances (14.2).

The setup can be skipped and finished later; anything not yet set up is shown in the issues list.

### 14.2 Starting balances
- The user picks a **start date** for each partnership.
- They enter what each account, section, loan and member's contribution looked like on that date.
- Each starting figure is marked **Verified** (checked against a statement) or **Estimated** (best guess). Estimated figures show a warning until verified.
- Member contribution totals need approval from all members.

### 14.3 Bringing in old records
- Users can upload old spreadsheets. The platform helps match the columns and brings the rows in marked "imported — unverified".
- Each imported record can then be marked **Verified**, **Estimated**, **Disputed** or **Missing**.
- From the start date onwards, all new activity is recorded in the platform.

---

## 15. Checking Against Reality and the Issues List

### 15.1 Checking (reconciliation)
On **any day** they choose, users can enter (or upload) the real balance from a bank, app or statement. The platform compares it with its own figure:
- Match → marked "checked as of [date]".
- Mismatch → added to the issues list with the difference.

Loans can be checked with linked borrowers, who confirm their balance in the app. Physical assets can be marked as physically checked.

Later: upload statement files and let the platform match entries automatically.

### 15.2 The issues list
One place for everything unresolved: missing information, mismatches, estimated figures, disagreements, drafts waiting, overdue loans. Each issue has an owner, a status, and a note on how it was resolved. The dashboard always shows the open count.

---

## 16. Who Must Confirm What

| Kind of entry | Who confirms |
|---|---|
| Normal entries (transfers, loans, payments, charges, value updates) | The member who entered it. Other members are notified and can "acknowledge" or "raise an issue". |
| Declaring a loan as default | The lending partner. Others are notified. |
| Changing a member's contributions or withdrawals | All members |
| Profit splits and payouts | All members |
| Changes to a locked period | All members |
| Starting contribution totals | All members |
| Borrower-reported payment | The lender |
| Adding or removing members, changing roles, changing partnership settings | An admin. All members are notified. |

"All members" means members and admins. Viewers never confirm or approve anything.

---

## 17. The AI Assistant

### 17.1 How it works
1. A member types (later, speaks) something, e.g., "Move ₹5,000 from the IPO reserve to a loan for Borrower D."
2. The assistant works out the type of entry.
3. It asks about anything missing or unclear (which account, interest terms, due date, agreement on or off).
4. It shows a **draft** in plain words: both sides, accounts, purposes, and how balances will change.
5. The member confirms, edits or cancels.
6. Only then is it saved, with the original message kept as a note.

### 17.2 Rules
- Understands and replies in **English only** (other languages may be added later).
- Runs on a **free AI service**. Each user gets a **daily message limit**. When the limit is reached, the assistant says so and points to the normal forms, which always work. The remaining messages for the day are shown.
- Never saves without confirmation.
- Never guesses an amount, account, date, person or interest/principal split.
- Uses the sections and accounts the users have created, and asks before creating new ones.
- Follows the confirmation rules in Section 16.
- Answers questions from recorded data only ("How much does Borrower D owe?"), and says when data is incomplete.

### 17.3 Manual entry is always available
Everything the assistant does can also be done with a normal form. The assistant is a shortcut, so the accounting can be built and tested before it exists, and the assistant can be changed later without touching the records.

---

## 18. Records, Edits and the Audit Trail

- Every record has a unique ID, the date it happened, when it was entered, and who entered it.
- Documents (screenshots, statements, agreements, receipts) can be attached.
- **No silent edits or deletions.** A correction creates a linked adjustment; both stay visible. A required reason note explains why.
- "Deleting" something actually **archives** it; it can be restored.
- The audit trail shows who created or changed every record, what changed, and when.
- Users can export all their data to a spreadsheet at any time.

---

## 19. Dashboards and Screens

### 19.1 My Home
Partnerships (with summaries) · My personal sections · Loans I gave personally · Loans I've taken (one tab per loan) · Invitations · Needs my attention.

### 19.2 Partnership dashboard
**Summary:** total value (with "last checked" status) · each member's contributions, capital and share · free cash · open issues and drafts.

**Holdings tab:** every section, grouped under the users' own headings, e.g.:
- *Stocks* → Indian Stocks — Broker 1, Indian Stocks — Broker 2, US Stocks — Broker 3
- *Funds* → Mutual Funds — Broker 4
- *Physical* → Silver
- *Cash* → Bank 1, Bank 2
Each shows deposited, withdrawn, current value, profit, and the date of the last value update.

**Purposes:** reserved amounts vs targets, free cash, money on hold.

**Performance:** realised, unrealised, interest, spending, net profit — for the current period and all time; reinvested vs paid out.

**Loans:** total lent, principal outstanding, interest received, overdue, defaults, linked or not linked.

**Joint deals:** each deal's money, results, profit and settlement status.

**Owed:** what the partnership owes others and what others owe it.

### 19.3 Borrower view
- A **list of tabs**, one per loan, from any lender. A borrower may have loans from many people.
- Tapping a tab shows: amount, date, interest terms, due date, interest and principal paid so far, balance remaining, payment history, agreement, and the lender's payment details (UPI ID / QR code).
- For scheduled loans (EMI, monthly interest), the upcoming payments and due dates.
- The borrower can **report a payment** with a screenshot (counts once the lender confirms), acknowledge a payment the lender recorded, or flag a disagreement.

### 19.4 Personal sections
Shown only on the owner's My Home, never mixed into partnership totals.

---

## 20. Personal Money vs. Partnership Money

- Personal sections (e.g., each partner's crypto app in the example) are **separate by default**.
- A user can later **move or merge** a personal section into a partnership. This is recorded as a contribution of its value on that date, approved by all members.
- The reverse (taking a section out of a partnership into personal ownership) is recorded as a withdrawal, also approved by all members.

---

## 21. Look and Feel

- **Name:** War Machine. Used in the logo, browser tab, emails and intro page.
- **Style: bold cash-note.** Inspired by banknotes: strong money-green, subtle guilloché/note-texture patterns in headers and key cards, note-shaped cards for big totals, and simple money icons. Playful but still clean enough that numbers are always easy to read.
- **Light and dark modes**, both in the cash-note style. Default: **follow the phone's setting**; users can override it in Preferences.
- **Mobile-browser first.** Most use will be on phones, so every screen is designed for a phone first and then scaled up. Bottom tab bar on phones (Section 4).
- **Easy-to-read numbers** in the partnership's currency (₹1,20,000 and ₹5.2 lakh style for rupees). Money in is shown in green, money out in a clear contrasting colour, never relying on colour alone (a + or − sign is always shown).
- **Consistent status colours and labels:** verified, estimated, disputed, overdue, checked.
- **Friendly empty screens:** because everything starts empty, each empty screen explains what goes there and has one clear button to add the first item.
- **Accessible:** large tap targets, readable text sizes, good contrast in both modes.
- The design can be changed freely without affecting any numbers or data (Sections 22 and 23).

---

## 22. Keeping User Data Safe Through Every Update

The website will be updated and redesigned many times. **User data must never be lost or changed by an update.**

1. **Data and website are kept apart.** User data lives in a database that is separate from the website's code. Updating the website replaces the code only; the data stays where it is.
2. **Automatic backup before every update**, plus regular daily backups stored in a separate, safe location. Restoring from a backup is tested regularly, not just assumed to work.
3. **Database changes only add, never destroy.** When the structure of stored data needs to change (e.g., a new field on loans), new things are added alongside the old. Old information is never removed or overwritten as part of an update. Anything old is only retired after its data has been safely copied and checked.
4. **Every update is tried on a test copy first.** A copy of the live data (with personal details hidden) is used to test each update before it reaches real users.
5. **Undo an update without undoing data.** If an update has a problem, the website can be rolled back to the previous version while all records stay intact.
6. **Automatic checks after each update** confirm that totals and balances are exactly the same as before the update.
7. **Nothing is truly deleted by users either.** Deleting archives records so they can be recovered.
8. **Users can export their own data** at any time.

### 22.1 Platform operator access and privacy
- **Other users** can never see anything they are not allowed to see (Section 5.5). This is a firm privacy promise and can be stated openly.
- **The platform owner (operator)** can access all stored data, but only through the server and database tools behind the website. Normal website sign-in (including the owner's own Google login) gives **no** special access.
- Operator access is limited to the owner, is done only through secure tools, and every access is logged.
- **Honesty rule:** the website's privacy policy must truthfully say that the operator can access stored data, and why (running the service, backups, fixing problems, legal requests). The website must never claim that the operator *cannot* see user data. Privacy messages appear where relevant (sign-up, invitations, settings), not as a headline, and only make promises that are true (e.g., "other users can't see your partnerships", "we never sell your data"). This is also needed to follow data-protection law (in India, the Digital Personal Data Protection Act, 2023).

---

## 23. Planning for Long-Term Change

1. **Money rules live in one place,** separate from screens. A redesign can never change a number.
2. **The AI assistant only prepares drafts;** the same rules check and save them. The AI can be replaced without touching records.
3. **Clear, well-named data structure,** so data stays understandable and exportable for years.
4. **Automated tests for the money rules** (e.g., "₹500 interest paid on a ₹5,000 loan records ₹500 income, not ₹5,500"). Every update must pass them.
5. **New section types, split methods and features can be added** without changing existing data.
6. **Well-known, long-lived technology** will be chosen in the technical plan.
7. **This document is kept up to date,** with every change noted in the Change Log.

---

## 24. Build Phases

### Phase 1 — Foundation
- Intro page; sign up / sign in (email and password, Google); first-time details; profile with photo/avatar, per-detail privacy, payment details, security, preferences, optional trust info; finding people; account deletion.
- Bottom tab bar navigation and the cash-note design system (light and dark).
- Partnerships with any number of members; invitations; admin/member/viewer roles; privacy.
- Notifications: in-website, email, phone push.
- Accounts and user-created sections of every type.
- Two-sided recording, purposes and targets, spending, money on hold.
- Contributions and withdrawals.
- Manual forms for everything; timeline; audit trail; archive instead of delete.
- Data-safety setup from day one: separate database, backups, safe database changes, test copy.
- **Done when:** every example in this document can be recorded by hand and all totals balance.

### Phase 2 — Loans and Joint Deals
- Flexible loans: four repayment styles, interest formats, flat/reducing EMI, payments, closing, overdue, default, co-funding.
- Payment details (UPI ID / QR code), borrower-reported payments, optional reminders.
- Joint deals with sides, flexible application accounts, money held on behalf of other sides, per-IPO settlement.
- Out-of-pocket costs (contribution or owed back).
- **Done when:** a full loan and a full IPO round can be recorded from start to finish.

### Phase 3 — Dashboards and Setup Tools
- My Home, partnership dashboard, Holdings tab, borrower tabs.
- Guided first-time setup, starting balances, spreadsheet import, verification statuses.
- Checking against statements and the issues list.
- Profit Split wizard with all methods.
- Money-based, mobile-browser-first design.
- **Done when:** the original two partners can stop using spreadsheets.

### Phase 4 — AI Assistant
- Chat-based recording with follow-up questions, drafts and confirmation.
- Answering questions from recorded data.

### Phase 5 — Agreements and Borrower Features
- Digital loan agreements with verified acceptance.
- Borrower acknowledgements and balance confirmations.
- Merging personal sections into partnerships.

### Phase 6 — Public Launch and Mobile App
- Public sign-up on the live website.
- Mobile app.
- Automatic value updates and statement imports.

**After launch (done by users, not builders):** each user sets up their accounts, enters starting balances, and imports old records using the Phase 3 tools.

---

## 25. Confirmed Decisions

All of these were confirmed by the owner (Versions 2 and 3). Settings marked "per loan", "per deal" or "per partnership" can be changed by users.

1. **Investment app value** is updated by the user whenever they like; profit = current value + withdrawals − deposits.
2. **Closing a loan:** the lender can close a loan at any time, regardless of how much interest was paid. If principal is still unpaid, the lender chooses at closing: write it off as a loss, or keep it as still owed.
3. **Digital agreement acceptance** is confirmed with a one-time code sent to the borrower's verified email. A stronger, legally recognised e-signature can be added later if needed.
4. **The platform never moves money itself.** UPI ID and QR code are only shown to borrowers for paying through their own apps.
5. **Unrealised gains are excluded** from profit splits by default, with an option to include them.
6. **Profit splits, contribution changes and locked-period changes** need all members' approval. Everything else needs only the person who entered it.
7. **Reserve targets** (like an IPO reserve) are optional and set by each partnership.
8. **Main currency** is chosen per partnership (₹ by default). Sections can use another currency.
9. **Leaving a partnership** will be planned in detail later.
10. **Partnerships start empty;** members create sections, headings and accounts themselves.
11. **Joint deals:** application accounts can belong to any side or a third person; third-party holders get nothing; one side may hold another side's money; profit always follows the deal's ratio; settled after every IPO.
12. **Loans:** interest as % per month, % per year, fixed amount, or none; repayment styles free-form, monthly interest + principal at end, EMI (flat or reducing, chosen per loan), or lump sum; reminders on/off per loan.
13. **Borrowers can report payments** with proof; they count only after the lender confirms.
14. **Partnership roles:** admin, member, viewer.
15. **Sign-in:** email and password, or Google. No phone/SMS sign-in.
16. **Notifications:** in-website, email, phone push.
17. **Out-of-pocket costs:** chosen each time as contribution or owed back.
18. **AI assistant:** English only.
19. **Operator access:** the owner can access stored data only through server-side tools, every access is logged, and the privacy policy says so truthfully.
20. **Zero running cost:** only free services are used.
21. **First-time details:** full name, unique username, verified email, phone number (required, never labelled verified or unverified).
22. **Profile:** photo upload or avatar; per-detail privacy (Everyone / My connections / Only me); payment details; security; preferences; optional trust info.
23. **Finding people:** username, exact phone or email, name search (public profiles only), invite link or QR code.
24. **Design:** name "War Machine"; bold cash-note style; follows the phone's light/dark setting; bottom tab bar; short intro page before sign-in.
25. **AI assistant:** free AI service with a daily message limit per user; forms always available.

---

## 26. Glossary

| Term | Meaning |
|---|---|
| **Partnership** | A group of any number of people sharing money and records. |
| **Member / Partner** | A full member of a partnership. |
| **Section** | Something users track, created by them (e.g., "US Stocks — Broker 3", "Loans", "Silver"). |
| **Section type** | How a section behaves: bank/cash, investment app, loans, joint deal, physical asset, money on hold, other. |
| **Heading** | A user-chosen group for organising sections. |
| **Contribution** | Money a member puts into the partnership. |
| **Withdrawal** | Money a member takes out. |
| **Capital balance** | A member's stake: contributions − withdrawals ± allocated profit/loss. |
| **Real account** | Where money actually sits. |
| **Purpose** | A label on money in a real account (e.g., "IPO reserve"). |
| **Transfer** | Moving money between accounts, sections or purposes. Never income. |
| **Principal** | The amount lent. Getting it back is not profit. |
| **Interest** | Extra paid for borrowing. Income when received. |
| **Money on hold** | Money still owned but locked (deposits, minimum balances). |
| **Spending** | Money gone for good (charges, fees, taxes). |
| **Realised / Unrealised** | Profit taken out vs. profit still sitting in an investment. |
| **Joint deal** | Money pooled between sides for a shared purpose, like IPOs. |
| **Side** | One party in a joint deal; may be a person or a whole partnership. |
| **Linked** | Has an account on the platform and can see their records. |
| **Starting balance** | What things looked like on the day a user started using the platform. |
| **Checking (reconciliation)** | Comparing platform figures with real statements. |
| **Draft** | A proposed entry waiting for confirmation. |
| **Audit trail** | Permanent history of who created or changed each record, and when. |
| **Locked period** | A period whose profit has been split and approved. |

---

*End of Version 4 — final planning version. Next step: create the technical plan.*

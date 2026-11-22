# War Machine — Final Product Plan

> A shared platform for tracking pooled money, partnerships, investments and loans, so that every rupee can be traced from start to finish.

| | |
|---|---|
| **Document** | Final Product Plan (Version 6) |
| **Date** | 22 November 2026 |
| **Status** | Planning complete. Nothing has been built yet. |
| **Scope** | What the website does, how it behaves, how it looks, and the rules it must follow. Technology choices are covered separately in the [Technical Plan](docs/technical/README.md). |
| **Earlier versions** | `archive/` folder (Version 1 with review comments, Versions 4 and 5, and the change pages for Versions 3 and 4) |

---

## Contents

**Part A — Overview**
1. Summary
2. The Problem
3. Vision, Goals and Non-Goals
4. Golden Rules

**Part B — People and Access**
5. Accounts and Profiles
6. Roles and Permissions
7. Partnerships and Invitations

**Part C — Website Structure and Design**
8. Website Map and Navigation
9. Look and Feel

**Part D — The Money Model**
10. Sections: Users Decide What They Track
11. How Money Is Recorded, Stored and Shown
12. Where Money Is Kept
13. Investment App Sections
14. Loans
15. Joint Deals (IPO Partnerships)
16. Spending, Charges, Money on Hold and Out-of-Pocket Costs
17. Contributions and Profit Splitting

**Part E — Trust and Accuracy**
18. Approvals and Corrections
19. Records and the Audit Trail
20. Getting Started and Bringing in Old Records
21. Checking Against Reality and the Issues List
22. Notifications and Reminders

**Part F — The AI Assistant**
23. The AI Assistant

**Part G — Safety, Privacy and Cost**
24. Keeping User Data Safe Through Every Update
25. Privacy and Operator Access
26. Zero Running Cost
27. Built for Long-Term Change

**Part H — Delivery**
28. Build Phases
29. After Launch

**Part I — Reference**
30. Worked Example: A Full Story
31. Decision Register
32. Glossary
33. Document History

---

# Part A — Overview

## 1. Summary

**War Machine** is a mobile-first website where individuals and groups record, track and share money they pool together: contributions, investments, loans, IPO deals, charges and profits.

**Main ideas:**

- **Everything is traceable.** Every movement of money records where it came from and where it went. Balances are calculated from these records, never typed in, so everyone sees the same numbers.
- **Nothing is fixed in advance.** Users create their own sections (e.g., "Indian Stocks — Broker 1", "Silver", "Loans") and choose how each behaves.
- **Built for groups.** A partnership can have any number of members, with admin, member and viewer roles. Borrowers and outside co-investors can be invited to see only the part that concerns them.
- **Flexible loans.** Four repayment styles, any interest format, payments reported by borrowers, digital agreements, and UPI/QR payment details.
- **Fair profit splitting.** Profits are split on any day the group chooses, using one of five clearly explained methods, with every member's approval.
- **Easy recording.** Simple forms plus an AI assistant that turns a sentence into a draft. Nothing is saved until a person confirms.
- **Safe and honest.** User data survives every website update. The privacy policy tells users the truth about who can access their data.
- **Free to run.** Only free services are used.

**Origin:** two friends ran a joint investment pool of about ₹5 lakh for three years using spreadsheets, and could no longer agree on who contributed what or what the real profit was. War Machine solves their problem first. It is built so that anyone can use it.

---

## 2. The Problem

People who pool money (friends, family, small groups) usually track it in spreadsheets. Spreadsheets record what goes **in**, but rarely what happens **after**. Over time:

- No one can prove how much each person contributed.
- Money moves between opportunities (an IPO reserve becomes a loan, a loan repayment becomes a stock purchase) and the trail is lost.
- Loan repayments get counted as profit, so profit is overstated.
- Small charges (brokerage, fees, maintenance charges) are missed, so profit is wrong.
- Different members calculate different profit figures (e.g., ₹30,000 vs ₹35,000) and cannot settle which is right.
- Personal money and shared money get mixed.

**The core problem is accountability:** there is no single, trusted record that everyone agrees on.

---

## 3. Vision, Goals and Non-Goals

### 3.1 Vision
One trusted record where every contribution, transfer, investment, loan, repayment, charge, profit and withdrawal can be traced from beginning to end, while letting people move money freely between opportunities.

### 3.2 Goals
1. Answer instantly: who contributed what, where every rupee is, what is free to use, what is owed, what was spent, and what the real profit is.
2. Work for any person or group, with any kind of investment.
3. Make recording effortless (forms and AI assistant).
4. Keep shared and personal money clearly apart.
5. Let borrowers and partners see their part, and prove it (agreements, acknowledgements).
6. Never lose or damage user data.
7. Cost nothing to run.

### 3.3 Non-goals (what War Machine deliberately does **not** do)
| Not done | Why |
|---|---|
| Move or hold real money | Users pay through their own bank/UPI apps; War Machine only records. |
| Track individual shares, funds or coins | Too much work to update; only deposits, withdrawals and total value are tracked. |
| Connect to banks or brokers automatically (for now) | May come later; manual entry and statement checks for now. |
| Phone/SMS verification or sign-in | Costs money. |
| Paid services of any kind | Golden Rule 12. |
| App-store apps (for now) | Stores charge fees. War Machine is an installable website instead. |
| Give financial, tax or legal advice | Out of scope. |

---

## 4. Golden Rules

These apply to every feature, screen, update and AI response. Nothing in the platform may break them.

| # | Rule | Meaning |
|---|---|---|
| 1 | **Never invent or guess** | Missing information is flagged and asked about, never filled in. |
| 2 | **Nothing is saved without confirmation** | Drafts first; a person confirms. |
| 3 | **Moving money is not earning money** | Transfers between accounts, sections or purposes are never income, profit or a new contribution. |
| 4 | **Getting principal back is not income** | Only interest is income. |
| 5 | **Every movement has two sides** | Money always leaves somewhere and arrives somewhere. |
| 6 | **Personal and shared money stay separate** | Unless a user explicitly moves or merges them. |
| 7 | **Records are permanent** | No silent edits or deletions. Corrections are visible, linked adjustments. |
| 8 | **Uncertainty is visible** | Estimated, unverified or disputed figures are always labelled. |
| 9 | **People see only what they are allowed to see** | Strict privacy between users and partnerships. |
| 10 | **Nothing is hard-coded** | Sections, accounts, institutions, ratios, interest terms and split methods are chosen by users; defaults can always be changed. |
| 11 | **User data survives every update** | Updates and redesigns never lose, damage or change records. |
| 12 | **Zero running cost** | Only free services. Features using free services with limits must keep working sensibly when a limit is reached. |

---

# Part B — People and Access

## 5. Accounts and Profiles

### 5.1 Signing up and signing in
- **Methods:** email and password (with "forgot password" by email), or Google sign-in.
- One account can have both methods linked, so a person never ends up with two accounts.
- No phone/SMS sign-in (it costs money).
- Public sign-up is open once the website is live.

### 5.2 First-time details
After the first sign-in, a short **"About you"** screen must be completed before using the website:

| Detail | Required | Notes |
|---|---|---|
| Full name | Yes | Shown to partners and borrowers. |
| Username | Yes, unique | E.g., `@partner_a`. Can be changed later if the new one is free. |
| Email | Yes, verified | Verified by a link. Filled in automatically for Google sign-in. |
| Phone number | Yes | Not verified. No "verified" or "not verified" label is ever shown. It is simply a contact detail. |
| Main currency | Yes | For the personal space. ₹ is preselected. |
| Age, privacy policy, terms | Yes | Confirm 18 or over and accept both documents. |

Everything else is optional and can be added later.

### 5.3 The profile
Opened by tapping the **profile photo** (top of every screen) or the **Me** tab.

| Part | Contents |
|---|---|
| **About me** | Photo (uploaded and automatically shrunk, or a generated initials avatar), full name, username, email, phone, city, short bio. |
| **Privacy** | A setting for each detail: **Everyone** / **My connections** (people I share a partnership, loan or deal with) / **Only me**. Name, username and photo are always visible so invitations work. A separate **Public profile** switch (off by default) allows being found by name. Defaults: email and phone = My connections; city and bio = Everyone. |
| **Payment details** | Saved UPI IDs and QR codes, used on loans. |
| **Security** | Change password, linked sign-in methods, devices where the account is signed in, sign out everywhere, delete account. |
| **Preferences** | Light/dark mode (default: follow the phone), number format, notification choices, default interest rate for new loans. |

**Trust info (optional, off by default).** If switched on, the profile shows "Email verified", "Member since [month year]", and "Loans repaid on time: X of Y" (counted only from loans recorded on War Machine).

**Viewing someone else's profile** shows only what that person allows, and **never** anything about their money, loans or partnerships.

### 5.4 Finding people
When inviting someone, a user can find them by:
- **Username** (`@username`)
- **Exact phone number or email**: the full value must be typed, so people can't be browsed. A detail set to Only me can't be used to find someone. Because phone numbers aren't verified, the inviter confirms the username
- **Name**: finds only people who switched on **Public profile** (off by default)
- **Invite link or QR code**, shared outside the website

### 5.5 Deleting an account
- Personal sections and personal data are removed after a 14-day grace period. This is the one exception to Golden Rule 7. Encrypted backups expire within 12 weeks.
- Records shared with others (partnership entries, loans) **stay** for the other people involved, because those records are theirs too. The deleted person's name stays on them so history still makes sense.
- An admin cannot delete their account while they are the **only** admin of a partnership; they must first make someone else an admin.

---

## 6. Roles and Permissions

### 6.1 Roles
| Role | Where | Description |
|---|---|---|
| **Admin** | Partnership | Full member plus management: members, roles, settings. The creator is the first admin. There must always be at least one admin. |
| **Member** | Partnership | Records, confirms and approves; shares in profit. |
| **Viewer** | Partnership | Sees everything in the partnership; cannot record, approve or change anything; no profit share (e.g., a parent following along). |
| **Borrower** | Loan | Sees only their own loans. |
| **Co-investor** | Co-funded loan or joint deal | Sees only that loan or deal and their share. |
| **Unlinked person** | Anywhere | A name in the records with no account. Fully tracked; can be invited later. |

One person can hold different roles in different places.

### 6.2 Permission table (inside a partnership)
| Action | Admin | Member | Viewer |
|---|:-:|:-:|:-:|
| See everything in the partnership | ✓ | ✓ | ✓ |
| Record entries, give loans, update values | ✓ | ✓ | — |
| Create sections, headings, purposes | ✓ | ✓ | — |
| Use the AI assistant | ✓ | ✓ | — |
| Invite borrowers and co-investors | ✓ | ✓ | — |
| Propose corrections | ✓ | ✓ | — |
| Approve "all members" actions | ✓ | ✓ | — |
| Add/remove members, change roles (see note) | ✓ | — | — |
| Change partnership settings | ✓ | — | — |
| Approve on behalf of a non-responding member (after waiting period) | ✓ | — | — |

**Note:** a member who still has a stake (money, profit, dues or loans they manage) **cannot be removed or made a viewer** until the leaving-and-settlement feature exists.

---

## 7. Partnerships and Invitations

### 7.1 Partnerships
- Any number of members; a person can belong to any number of partnerships.
- Each has a name, a main currency (default ₹), its own settings, and starts **completely empty**.

### 7.2 Kinds of relationship
| Kind | Example |
|---|---|
| Investment partnership | Partner A + Partner B pool money (Partnership 1, "P1"). |
| Personal loan | Partner B lends personal money to Borrower C. Not part of P1. |
| Partnership loan | P1 lends to Borrower D. Fully visible in P1; Borrower D sees only that loan. |
| Co-funded loan | P1 gives ₹6,000 and an outsider ₹4,000 towards one ₹10,000 loan. |
| Joint deal | P1 (as one side) and Group X pool money for IPOs. |

### 7.3 Creating a partnership
1. Name it and choose the main currency. The creator becomes admin.
2. A guided setup (skippable) helps the members:
   - invite members and choose roles
   - create headings and sections
   - add the accounts that hold partnership money
   - set purposes and targets (optional)
   - choose a start date and enter starting balances
3. Anything left unfinished appears in the issues list.

### 7.4 Invitations
1. Find the person (Section 5.4) or create an invite link/QR.
2. The invitation states the role offered (member, viewer, borrower, co-investor).
3. The invitee signs up if needed and **accepts**. Only then is the link active.
4. An open link or QR works once, expires in 7 days, and needs the **inviter to confirm** who opened it.

### 7.5 Privacy between people
- Members and viewers see everything in their partnership.
- Borrowers see only their loans; co-investors only their deal.
- No one sees a partnership they are not in, even if they share another partnership with one of its members.
- Each loan or deal shows **Linked** (the other person can see it) or **Not linked** (record only).

### 7.6 Leaving a partnership
Planned for a later version. The leaving member's capital balance on that date will be settled and recorded.

---

# Part C — Website Structure and Design

## 8. Website Map and Navigation

### 8.1 Map
```
Front page (intro + Sign up / Sign in)
└── First-time details
    └── App
        ├── Home (My Home)
        │   ├── Summary across all partnerships
        │   ├── My personal sections
        │   ├── Pending invitations
        │   └── Needs my attention
        ├── Partnerships
        │   └── [A partnership] — Workspace
        │       ├── Dashboard
        │       ├── Holdings (sections by heading)
        │       ├── Loans
        │       ├── Joint deals
        │       ├── Members & contributions
        │       ├── Spending & on hold
        │       ├── Profit splits
        │       ├── Timeline (all entries)
        │       ├── Issues & drafts
        │       ├── AI assistant
        │       └── Settings (admin)
        ├── Add (+) — quick actions
        ├── Loans
        │   ├── Loans I gave (personally)
        │   └── Loans I took (one tab per loan)
        └── Me (Profile)
            ├── About me · Privacy · Payment details
            └── Security · Preferences
```

### 8.2 The three levels
| Level | Screen | Purpose |
|---|---|---|
| 1 | **Front page / sign in** | Short intro to War Machine; sign up or sign in. Nothing financial is visible. |
| 2 | **My Home** | A person's own world: their partnerships, personal sections, loans, invitations and to-dos. |
| 3 | **Partnership Workspace** | Everything about one partnership. |

### 8.3 Phone navigation
A fixed **bottom tab bar**:

| Tab | Opens |
|---|---|
| **Home** | My Home |
| **Partnerships** | List of partnerships → workspace |
| **Add (+)** | Quick actions: add money, move money, give loan, record payment, record charge, update a value, ask the AI assistant |
| **Loans** | Loans given and taken |
| **Me** | Profile |

The **top bar** shows the War Machine logo, the notification bell and the profile photo. On larger screens, the tabs become a side menu.

### 8.4 What each main screen shows

**My Home**
- Total share across partnerships; money owed to me / by me personally
- Partnership cards with one-line summaries
- Personal sections
- Invitations
- Needs my attention: drafts, approvals, issues, overdue loans

**Partnership Dashboard**
- **Summary:** total value with "last checked" status; each member's contributions, capital and share; free cash; open issues and drafts
- **Purposes:** reserved amounts vs targets, free cash, money on hold
- **Performance:** realised profit, unrealised gain/loss, interest, spending, net profit (current period and all time); reinvested vs paid out
- **Loans:** total lent, principal outstanding, interest received, overdue, written off; linked or not
- **Joint deals:** money, results, profit, settlement status
- **Owed:** what the partnership owes others and what others owe it

**Holdings tab**: every section grouped under the users' own headings. Each shows deposited, withdrawn, current value, profit, and the date of the last value update.

**Borrower view**: one tab per loan (a borrower may have loans from several lenders). Each tab shows:
- amount, date, interest terms, due date and schedule
- interest and principal paid so far, balance remaining, payment history
- the agreement and the lender's UPI/QR details
- buttons to report a payment, acknowledge a payment, or flag a disagreement

**Timeline**: every entry as a plain-language card, newest first, with filters (section, person, type, date). Tapping a card shows both sides, notes, attachments and edit history.

---

## 9. Look and Feel

| Aspect | Decision |
|---|---|
| **Name** | War Machine |
| **Style** | **Bold cash-note**: strong money-green, subtle banknote-style patterns in headers and key cards, note-shaped cards for big totals, simple money icons. Playful, but numbers always stay easy to read. |
| **Modes** | Light and dark, both in the cash-note style. Default follows the phone's setting; changeable in Preferences. |
| **Device priority** | Mobile browser first, then scaled up for tablets and computers. |
| **Numbers** | In the partnership's currency; Indian style for rupees (₹1,20,000; ₹5.2 lakh). Money in and money out always carry a **+ / −** sign, never colour alone. |
| **Status labels** | Consistent colours and words: Verified, Estimated, Disputed, Overdue, Checked, Draft. |
| **Empty screens** | Because everything starts empty, each empty screen explains what goes there and has one clear "add" button. |
| **Accessibility** | Large tap targets, readable text sizes, good contrast in both modes. |
| **Changeability** | The design can be completely changed without affecting any number or record (Sections 24 and 27). |

---

# Part D — The Money Model

## 10. Sections: Users Decide What They Track

Nothing like "Indian Stocks" or "US Stocks" is built in. Users create **sections** for whatever they do, in their **personal space** or **inside a partnership**, and add new ones whenever they start something new.

### 10.1 Creating a section
| Field | Description |
|---|---|
| Name | Anything, e.g., "US Stocks — Broker 3", "Silver". |
| Heading | A user-made group for the Holdings tab, e.g., "Stocks", "Physical". |
| Type | Decides how the section behaves (10.2). |
| Owner | A partnership, or the person personally. |
| Details | Institution, account holder, who operates it, currency, notes. |
| Target | Optional, e.g., "Keep ₹15,000". |

### 10.2 Section types
| Type | For | Tracks |
|---|---|---|
| **Bank / cash** | Bank accounts, cash in hand | Money in and out, balance |
| **Investment app** | Stock, fund, crypto, bond and foreign-stock apps | Deposits, withdrawals, current value (Section 13) |
| **Loans** | Money lent to people | Loans, payments, interest (Section 14) |
| **Joint deal** | IPO partnerships and similar | Sides, money, results, settlement (Section 15) |
| **Physical asset** | Silver, gold, anything physical | Cost, quantity, who holds it, current value |
| **Money on hold** | Deposits, minimum balances, locked funds | Amount, where, refundable or not (Section 16) |
| **Other** | Anything else | Money in, money out, value |

New types can be added in future without disturbing existing data.

### 10.3 Example setup for P1
| Heading | Sections |
|---|---|
| Stocks | Indian Stocks — Broker 1 · Indian Stocks — Broker 2 · US Stocks — Broker 3 |
| Funds | Mutual Funds — Broker 4 |
| Lending | Loans |
| IPOs | IPO Deal with Group X |
| Physical | Silver |
| Cash | Bank 1 · Bank 2 |

Personal (not in P1): each partner's own crypto app, e.g., "Crypto — Exchange 1".

---

## 11. How Money Is Recorded, Stored and Shown

### 11.1 Every movement has two sides
| What happened | Effect |
|---|---|
| Partner A adds ₹10,000 | Bank 1 **+₹10,000** · Partner A's contribution **+₹10,000** |
| ₹5,000 lent to Borrower D | Bank 1 **−₹5,000** · Borrower D owes **+₹5,000** · no profit |
| Borrower D pays ₹500 interest | Bank 1 **+₹500** · interest income **+₹500** |
| Borrower D repays ₹5,000 principal | Bank 1 **+₹5,000** · Borrower D owes **−₹5,000** · no profit |
| ₹10,000 moved to Broker 3 | Bank 1 **−₹10,000** · Broker 3 deposits **+₹10,000** · no profit |

### 11.2 How it is stored
- Each entry is **one row** with: unique ID, date it happened, time entered, who entered it, amount, from, to, entry type, purpose, reference number, notes, attachments, status (draft, confirmed, archived) and verification label.
- **Balances are never typed in.** They are always calculated from entries, so everyone sees the same number.
- Related entries are linked (a loan and its payments; a deposit and its charge).

### 11.3 What users see
- **Plain language only.** No "debit" or "credit".
- **Forms or chat** to record things.
- **Timeline cards**, e.g., "₹5,000 moved from Bank 1 to Loan — Borrower D · 3 Nov · by Partner A".
- **Tappable totals.** Every total opens the entries behind it.

### 11.4 Real accounts vs. purposes
- A **real account** is where money sits (Bank 1, Broker 1, silver).
- A **purpose** is a label on money in a real account ("IPO reserve", "free to use").
- A purpose can never go below zero.
- Changing a purpose is not income. The dashboard shows targets and shortfalls, e.g., *"IPO reserve — target ₹15,000, now ₹6,000 (₹9,000 lent to Borrower D on 3 Nov)."*

### 11.5 Categories always kept apart
Bank balances · Free cash · Reserved for a purpose · Lent out · Invested · On hold · Owed to us · Owed by us · Spent.

### 11.6 When interest counts
Interest is income **when received**. Scheduled or agreed interest not yet paid is shown as "expected" and never counts as profit.

---

## 12. Where Money Is Kept

- Shared money usually sits **in members' own bank and app accounts**, not one joint account.
- Each account records its **holder** (whose name it is in), **operator** (who uses it), and **how much belongs to which partnership** vs. personal.
  - Example: *Bank 1 (Partner A) holds ₹40,000: ₹25,000 belongs to P1, ₹15,000 is Partner A's personal money.*
- An account can be in a family member's name but operated by a partner; both are recorded.
- Only accounts that hold shared money need to be added to a partnership.

---

## 13. Investment App Sections

To keep things easy, individual shares, funds or coins are **not** tracked. For each app, users record:

| Record | Description |
|---|---|
| **Deposit** | Money into the app, from which account |
| **Withdrawal** | Money out of the app, to which account, and how much of it was money put in vs. profit or loss |
| **Current value** | Total value shown in the app, with the date, updated whenever the user likes |
| **Charges** (optional) | Fees deducted |
| **Foreign currency** (optional) | Amounts in both currencies and the exchange rate |

**Profit = current value + total withdrawn − total deposited.**
- Profit already withdrawn = **realised**. Profit still inside = **unrealised**.
- Values always show their date ("as of 12 Nov"). Money moved after that date is added to or subtracted from the value, which is then shown as an estimate.
- Physical assets work the same way, plus quantity (e.g., grams) and who physically holds them.

---

## 14. Loans

Loans are **flexible**, because real borrowers rarely pay exactly as agreed.

### 14.1 Creating a loan
| Field | Options |
|---|---|
| Borrower | Linked user or just a name |
| Lender | A partnership, or the lender personally |
| Funders | For co-funded loans: each funder's share of the principal and the interest split (e.g., 60:40) |
| Amount, date, source | Which account and purpose the money came from |
| Interest | **% per month**, **% per year**, **fixed amount** (total or per month), or **none**. A default rate is pre-filled from Preferences and can be changed. |
| Repayment style | See 14.2 |
| Due date | Optional |
| Payment details | Lender's UPI ID and/or QR code |
| Digital agreement | **On** by default; can be switched off |
| Reminders | On/off (linked borrowers only) |
| Notes, attachments | Optional |

### 14.2 Repayment styles
| Style | How it works |
|---|---|
| **Free-form** | Any amount, any time. |
| **Monthly interest, principal at end** | Interest due monthly; principal due on the end date. |
| **EMI (fixed instalments)** | Equal monthly payments with a schedule. The lender picks **flat** (interest on the original amount) or **reducing** (interest on what is still owed). |
| **Lump sum** | Principal and interest together, once, on or before the due date. |

Schedules are a **guide only**. What gets recorded is always what actually happened.

### 14.3 Recording payments
- Each payment is marked **interest**, **principal**, or **both** (with amounts).
- Partial or lower payments are allowed. The actual amount is recorded.
- **Borrowers can report a payment** with a screenshot. It counts only after the **lender confirms**. If the lender disagrees, it goes to the issues list.
- The AI assistant always asks how a payment splits if it isn't clear.

### 14.4 Closing a loan
- A final settlement of principal and interest closes the loan.
- The lender can close a loan **at any time, regardless of interest paid**. Only interest actually received counts as income; no interest shortfall is tracked.
- If **principal is still unpaid**, the lender chooses: **Write off** (a visible loss) or **Still owed** (the loan stays open for the remaining principal only).

### 14.5 Overdue and default
- Past the due date (or a missed instalment) and not closed → **Overdue**, automatically.
- Only the **lending partner** (the one who gave or manages the loan) can declare a default. Other members are notified. Unrecovered principal becomes a visible loss.

### 14.6 Co-funded loans
Records each funder's principal, the interest split, what each funder is owed back, and whether each outside funder has been paid.

### 14.7 Loan profit: one formula
> **Loan profit = interest received − loan-related charges − principal written off**

Principal returned is never profit. Each payment is labelled once, so every report gives the same answer.

### 14.8 Digital loan agreement
- Generated from the loan details.
- The borrower reviews and accepts it with a **one-time code sent to their verified email**.
- Records who accepted, when, and how. Stored as a downloadable document on the loan.
- Payments acknowledged by the borrower are recorded against it.
- A stronger, legally recognised e-signature may be added later.

### 14.9 Payment details
- Lenders save UPI IDs and QR codes in their profile and choose one per loan.
- War Machine **never moves money**; borrowers pay through their own apps.

---

## 15. Joint Deals (IPO Partnerships)

### 15.1 Rules
| Rule | Decision |
|---|---|
| Sides | Two or more. A side can be one person or a whole partnership (e.g., P1 is **one side**; the other side's share is never split among P1's members). |
| Profit ratio | Default **50:50**, changeable per deal. |
| Who gets profit | **Always by the deal's ratio**, no matter whose account got the allotment or whose money was in it. |
| Settlement | **After every IPO.** |
| Application accounts | Can belong to **any side** or a **third person**; may be used in more than one deal. |
| Third-party account holders | Receive **nothing**; recorded only for clarity. |
| Where money sits | Flexible. A side may send its money to the side that has the application accounts. |

### 15.2 Money held for another side
- Every transfer between sides is recorded (who, to whom, how much, when).
- Money received from another side is shown as **"held on behalf of"**. It is **not** income and **not** a contribution; it is owed back.
- After each IPO, the deal shows for each side: money put in, money held for others, profit share, and what must be paid or received to settle.

### 15.3 One IPO round
1. Sides move money to whoever applies, if needed (recorded as "held on behalf of").
2. Money is blocked across application accounts.
3. Results arrive; unallotted money is released.
4. Allotted shares are sold.
5. **Profit = proceeds − cost − charges.**
6. Profit is split by the ratio; the platform shows exactly who pays whom.
7. P1's share enters P1 as income, to be split later under P1's own rules.

### 15.4 What a deal records
Sides and contributions · who holds whose money · application accounts (holder, operator, responsible side) · each IPO (name, date, amount blocked per account) · results and refunds · sales (date, price, proceeds, charges) · profit and shares · settlement status.

---

## 16. Spending, Charges, Money on Hold and Out-of-Pocket Costs

| Bucket | Examples | Treatment |
|---|---|---|
| **Spending / charges** (money gone) | Brokerage, taxes, maintenance charges, bank fees, conversion fees | Linked to the account or section that caused it; reduces profit. Users can create their own categories. |
| **Money on hold** (still ours, but locked) | Minimum balances, account-opening deposits, security deposits | **Not** spending, **not** a loss. Shown separately from free cash. When released, it returns to free cash. Any part never returned becomes spending. |
| **Out-of-pocket costs** | A member pays a ₹300 charge from personal money | Chosen each time: **counts as their contribution**, or **partnership owes it back** (shown as owed until repaid). |

---

## 17. Contributions and Profit Splitting

### 17.1 Contributions and withdrawals
- Recorded per member: date, amount, optional source, receiving account.
- **Capital balance = contributions − withdrawals + profit allocated − losses allocated.**
- Whether money a member puts into a co-funded loan or joint deal counts as a contribution to the partnership is a **partnership setting**.

### 17.2 Kinds of profit kept apart
Realised · Unrealised · Interest received · Spending · Net profit · Reinvested · Paid out.

### 17.3 Profit Split wizard (on any day)
Groups split profit whenever they meet. There are no fixed dates.

1. **Period**: since the last split (or the start), or any dates.
2. **Include**: realised profit only (**default**), or realised + unrealised.
3. **Method**: each explained on screen:

| Method | In simple words | Best when |
|---|---|---|
| **Equal** | Everyone gets the same share. | Equal money and effort. |
| **By total contribution** | Your money ÷ everyone's money, on the split date. | Money was added at about the same time. |
| **By time and amount** | Money that stayed in longer earns more. | Money was added at very different times. |
| **By units** (like a mutual fund) | Each contribution "buys units" at the pool's value that day; your profit = what your units are worth now − your capital. So nobody gets profit earned before they joined. | Frequent additions and withdrawals; the fairest. |
| **Custom %** | Members type the agreed percentages. | Special arrangements. |

4. **Preview**: the calculation for each member, shown step by step.
5. **Approve**: all members (Section 18).
6. **Record**: profit is allocated to each member's capital; each member then chooses to withdraw it or leave it in.
7. **Lock**: the period is locked.

The partnership can save a preferred method. Profit already shared is never shared again, even if an earlier split included unrealised profit.

**Pool value for the units method:** it uses the latest recorded values. When a contribution or withdrawal is recorded, the user is asked to update any app values older than 7 days first. They can skip this, and the date of each value used is shown.

---

# Part E — Trust and Accuracy

## 18. Approvals and Corrections

### 18.1 Who confirms what
| Action | Confirmed by |
|---|---|
| Normal entries (transfers, loans, payments, charges, value updates) | The member who entered it. Others are notified and can acknowledge or raise an issue. |
| Borrower-reported payment | The lender |
| Declaring a default | The lending partner (others notified) |
| A new contribution | The member who entered it. It counts at once and shows "Not yet acknowledged" until the others acknowledge it. A disputed contribution blocks a profit split from finishing. |
| Reducing or correcting a contribution | All members |
| Any withdrawal | All members |
| Profit splits and payouts | All members |
| Changes to a locked period | All members |
| Starting contribution totals | All members |
| Moving a personal section into or out of a partnership | All members |
| Members, roles, settings | An admin (all notified) |

"All members" means members and admins. Viewers never approve.

### 18.2 When someone doesn't respond
1. The member is sent reminders.
2. After a waiting period set by the partnership (**default 7 days**), an **admin can approve on their behalf**.
3. This is recorded clearly as *"Approved by [admin] after no response from [member]"*, and the member is notified.
4. The waiting period is at least 3 days. A decline can never be overridden. Nobody can use this for their own missing vote.

### 18.3 Correcting someone else's entry
1. Any member can **propose a correction** with a reason.
2. The person who made the entry, or an admin, **accepts** or **declines** it.
3. Until then it shows in the issues list.
4. An accepted correction is a linked adjustment; the original stays visible.

A member can correct their **own** entries directly (with a reason).

---

## 19. Records and the Audit Trail
- Every record has a unique ID, the date it happened, the time it was entered, and who entered it.
- Attachments: screenshots, statements, agreements, receipts.
- **No silent edits or deletions.** Corrections are linked adjustments with a required reason.
- "Delete" means **archive**; archived items can be restored.
- The audit trail shows who created or changed what, when and why.
- Users can export all their data to a spreadsheet at any time.

---

## 20. Getting Started and Bringing in Old Records

This is done **by users after launch**, using tools the platform provides.

### 20.1 First sign-in
New accounts are empty. A guided setup helps the user:
1. Create or join a partnership, or skip to personal use.
2. Add accounts and sections.
3. Enter starting balances.

### 20.2 Starting balances
- Pick a **start date** per partnership.
- Enter each account, section, loan and member contribution as it stood on that date.
- Mark each figure **Verified** (checked against a statement) or **Estimated**. Estimated figures carry a warning until verified.
- Starting contribution totals need all members' approval.
- Any gap between starting money and starting contributions is shown as "Unexplained difference at start". All members classify it before the first profit split.

### 20.3 Importing old spreadsheets
- Upload, match the columns, and import as **"imported — unverified"**.
- Mark each item **Verified**, **Estimated**, **Disputed** or **Missing**.
- Rows before the start date are **history only** and never count in balances, so nothing is counted twice. Rows from the start date on become drafts.
- From the start date on, everything is recorded in War Machine.

---

## 21. Checking Against Reality and the Issues List

### 21.1 Checking (reconciliation)
On **any day**, a user enters the real balance from a bank, app or statement:
- **Match**: marked *"Checked as of [date]"*.
- **Mismatch**: the difference goes to the issues list.

Linked borrowers can confirm their loan balance in the app. Physical assets can be marked as physically checked.
*Later:* upload statement files for automatic matching.

### 21.2 The issues list
One place for everything unresolved:
- missing information and mismatches
- estimated figures and disagreements
- proposed corrections and pending approvals
- drafts and overdue loans
- unfinished setup

Each issue has an owner, a status and a resolution note. The dashboard always shows the open count.

---

## 22. Notifications and Reminders

| Channel | Use |
|---|---|
| **In the website** | Bell icon with a list |
| **Email** | Important events |
| **Phone push** | Pop-up alerts from the installable website. On iPhone it must be added to the Home Screen first |

Each person chooses which events go to which channel. No WhatsApp/SMS (costs money).

**Events:** invitations, drafts to confirm, approvals needed, payments reported, corrections proposed, loans due or overdue, profit splits, admin decisions.

**Loan reminders** (if switched on for a loan): to linked borrowers a few days before each due date and again when overdue. Reminders go out once a day, so timing can vary by about an hour.

---

# Part F — The AI Assistant

## 23. The AI Assistant

### 23.1 How it works
1. A member types, e.g., *"Move ₹5,000 from the IPO reserve to a loan for Borrower D."*
2. The assistant works out the type of entry.
3. It asks for anything missing: account, interest, due date, repayment style, agreement on/off.
4. It shows a **draft** in plain words: both sides, accounts, purposes, and new balances.
5. The member confirms, edits or cancels.
6. Only then is the entry saved, with the original message kept as a note.

### 23.2 Rules
- **English only.**
- Never saves without confirmation; never guesses amounts, accounts, dates, people or interest/principal splits.
- Uses existing sections and accounts and asks before creating new ones.
- Follows the approval rules in Section 18.
- Answers questions from recorded data only (*"How much does Borrower D owe?"*) and says when data is incomplete.
- Asks for each user's consent first, because messages are processed by an outside AI service in the United States. Known names are replaced before sending.
- Runs on a **free AI service** with a **daily message limit per user**. The remaining messages are shown; when the limit is reached, the assistant points to the forms.

### 23.3 Forms always work
Everything the assistant does can be done with a normal form. This means the money rules can be built and tested before the assistant exists, and the assistant can be replaced without touching any record.

---

# Part G — Safety, Privacy and Cost

## 24. Keeping User Data Safe Through Every Update

The website will be updated and redesigned many times. **User data must never be lost or changed by an update.**

| # | Safeguard |
|---|---|
| 1 | **Data and website are separate.** Updates replace website code only; the data stays where it is. |
| 2 | **Backup before every update**, plus regular daily backups kept in a separate place. Restoring is tested regularly. |
| 3 | **Storage changes only add, never destroy.** New fields are added alongside old ones; old data is retired only after it has been safely copied and checked. |
| 4 | **Every update is tested on a copy first**, using live data with personal details hidden. |
| 5 | **Undo an update without undoing data.** The website can roll back to the previous version while records stay intact. |
| 6 | **Automatic checks after each update** confirm all totals and balances are unchanged. |
| 7 | **Users can't truly delete either.** "Delete" means archive. |
| 8 | **Users can export their data** at any time. |

---

## 25. Privacy and Operator Access

- **Between users:** nobody can ever see what they are not allowed to see. This is a firm promise and can be stated openly.
- **The operator (website owner):**
  - can access stored data only through **server and database tools**
  - normal website sign-in, including the owner's own Google account, gives **no** special access
  - access is limited to the owner and done only through operator tools, which **log every access**. A database owner could technically bypass that log, so the privacy policy must not claim otherwise
- **Honesty rule:**
  - The privacy policy must truthfully say that the operator can access stored data, and why: running the service, backups, fixing problems, legal requests.
  - The website must never claim the operator *cannot* see data.
  - Privacy messages appear where relevant (sign-up, invitations, settings), not as headlines, and only promise what is true. For example: *"Other users can't see your partnerships"*, *"We never sell your data."*
  - This is also required by data-protection law (in India, the Digital Personal Data Protection Act, 2023).

---

## 26. Zero Running Cost

The whole platform runs on **free services**. What this means in practice:

| Area | Approach |
|---|---|
| Sign-in | Email/password and Google (free). No SMS. |
| Phone numbers | Collected, never verified. |
| Email | Verification links, notifications and agreement codes via a free email service. |
| Push notifications | Browser push (free). |
| AI assistant | Free AI service with a daily per-user limit. |
| Photos | Shrunk automatically to save free storage. |
| Website hosting | Vercel free plan. |
| Database and files | Neon free plan. |
| Backups | Encrypted, on GitHub's free plan. |
| Phone app | Installable website. No store fees. |

**Caution for the Technical Plan:** free services have limits on storage, emails per day, AI messages and traffic. The Technical Plan must choose services whose free limits fit the expected use, **will not delete data when a limit is reached**, and can be moved away from later without losing data.

---

## 27. Built for Long-Term Change

1. **Money rules live in one place**, separate from screens. A redesign can never change a number.
2. **The AI only prepares drafts**; the same rules check and save every entry.
3. **Clear, well-named data structure**, understandable and exportable for years.
4. **Automated tests for the money rules** (e.g., *"₹500 interest on a ₹5,000 loan records ₹500 income, not ₹5,500"*). Every update must pass them.
5. **New section types, split methods and features** can be added without changing existing data.
6. **Well-known, long-lived technology**, chosen in the Technical Plan.
7. **This plan stays up to date**, and every change is noted in the Document History.

---

# Part H — Delivery

## 28. Build Phases

| Phase | Contents | Done when |
|---|---|---|
| **1 — Foundation** | Intro page · sign-up/sign-in · first-time details · profile (photo, privacy, payment details, security, preferences, trust info) · finding people · account deletion · partnerships, invitations, roles · notifications · sections of every type · two-sided recording, purposes, targets · spending, money on hold, out-of-pocket costs · contributions and withdrawals · forms, timeline, audit trail, archive · approvals and corrections · cash-note design system and bottom tab bar · data-safety setup (separate data, backups, safe storage changes, test copy) | Every example in this plan can be recorded by hand and all totals balance. |
| **2 — Loans and Joint Deals** | All loan features (styles, interest formats, flat/reducing EMI, payments, closing, overdue, default, co-funding, UPI/QR, borrower-reported payments, reminders) · joint deals (sides, flexible accounts, money held for others, per-IPO settlement) | A full loan and a full IPO round can be recorded start to finish. |
| **3 — Dashboards and Setup Tools** | My Home, partnership dashboard, Holdings tab, borrower tabs · guided setup, starting balances, spreadsheet import, verification labels · checking against statements, issues list · Profit Split wizard | The original two partners can stop using spreadsheets. |
| **4 — AI Assistant** | Chat recording with questions, drafts and confirmation · answering questions · daily limits | Common entries can be recorded by chat without corrections. |
| **5 — Agreements and Borrower Features** | Digital agreements with email-code acceptance · borrower acknowledgements and balance confirmations · moving personal sections into partnerships | A borrower can accept an agreement and confirm payments in the app. |
| **6 — Public Launch and App** | Public sign-up · privacy policy and terms · installable app (PWA) · automatic value updates and statement imports | Strangers can sign up and use War Machine without help. |

## 29. After Launch
Done by **users**, not builders:
- set up partnerships, accounts and sections
- enter starting balances
- import old spreadsheets
- verify and check against statements

---

# Part I — Reference

## 30. Worked Example: A Full Story

1. **Sign-up.** Partner A signs up with Google, enters full name, username `@partner_a` and phone number, and uploads a photo.
2. **Partnership.** Partner A creates **P1** and invites `@partner_b` as a member. Partner B accepts.
3. **Setup.**
   - Headings and sections: *Stocks* (Indian Stocks — Broker 1, US Stocks — Broker 3), *Lending* (Loans), *IPOs* (IPO Deal with Group X), *Physical* (Silver), *Cash* (Bank 1, Bank 2).
   - Purpose "IPO reserve" with a target of ₹15,000.
   - Start date 1 Dec. Starting balances entered; contributions marked Estimated until both approve.
4. **Contribution.** Partner A adds ₹10,000 to Bank 1 → Partner A's contribution +₹10,000.
5. **Loan from the reserve.** Partner B tells the AI: *"Lend ₹9,000 from the IPO reserve to Borrower D at 2% per month, monthly interest, principal in 6 months."*
   - The AI asks which bank account and whether to send an agreement.
   - The draft shows: Bank 1 −₹9,000, Borrower D owes +₹9,000, IPO reserve now ₹6,000 of ₹15,000.
   - Partner B confirms. Borrower D gets an invite, accepts the agreement with an email code, and sees the loan tab with Partner B's UPI ID.
6. **Interest.** Borrower D reports *"Paid ₹180 interest"* with a screenshot. Partner B confirms → interest income +₹180.
7. **Value update.** Partner A updates US Stocks — Broker 3 to ₹27,500 (deposited ₹25,000) → unrealised profit ₹2,500.
8. **IPO round with Group X** (ratio 50:50).
   - Group X sends ₹60,000 to Partner A, who has more Demat accounts. It is recorded as "held on behalf of Group X".
   - One account is allotted; the shares are sold for ₹8,000 profit after charges.
   - Each side gets ₹4,000. The platform shows that Partner A owes Group X its ₹60,000 plus ₹4,000. P1 records ₹4,000 income.
9. **Charge.** Partner B pays a ₹300 maintenance charge personally and chooses "partnership owes it back".
10. **Profit split (June).**
    - Realised profit only, "By units" method.
    - The preview shows each partner's share. Partner A, the admin, approves; Partner B doesn't respond, so after 7 days Partner A approves on Partner B's behalf, and this is recorded.
    - Profit is allocated and the period is locked.
11. **Loan closes.** Borrower D repays ₹9,000 principal but skips the last month's interest. Partner B closes the loan anyway. Only the interest actually received counts.

Every step appears on the timeline, every total can be traced, and both partners always see the same numbers.

---

## 31. Decision Register

| # | Topic | Decision |
|---|---|---|
| 1 | Audience | Anyone; the original partnership is an example only. |
| 2 | Partnerships | Any number of members; start empty. |
| 3 | Roles | Admin, member, viewer; borrower and co-investor outside partnerships. |
| 4 | Sections | User-created, with types; same in personal space and partnerships. |
| 5 | Investment apps | Deposits, withdrawals and current value only. |
| 6 | Interest income | Counted when received. |
| 7 | Interest formats | % per month, % per year, fixed amount, none; default rate changeable. |
| 8 | Repayment styles | Free-form, monthly interest + principal at end, EMI (flat or reducing), lump sum. |
| 9 | Payments | Marked interest/principal/both; partial allowed; borrowers can report, lender confirms. |
| 10 | Closing loans | Any time, regardless of interest; unpaid principal → write off or still owed. |
| 11 | Default | Declared by the lending partner only. |
| 12 | Agreements | On by default, optional; accepted with an email code. |
| 13 | Payment details | UPI ID / QR code; platform never moves money. |
| 14 | Reminders | On/off per loan. |
| 15 | Joint deals | Ratio default 50:50, changeable; profit always by ratio; settled per IPO; flexible accounts; third-party holders get nothing; money may be held for another side. |
| 16 | Money on hold | Separate bucket; not spending. |
| 17 | Out-of-pocket costs | Contribution or owed back, chosen each time. |
| 18 | Deal contributions | Whether they count as partnership contributions is a partnership setting. |
| 19 | Profit splitting | Any day; five methods; realised only by default; all members approve; period locked. |
| 20 | Units pool value | Latest values, with a prompt to update values older than 7 days. |
| 21 | Non-response | Reminders, then admin approves after the waiting period (default 7 days), clearly recorded. |
| 22 | Corrections | Propose with reason; original author or admin accepts. |
| 23 | Personal ↔ partnership | Separate by default; can be merged later with all members' approval. |
| 24 | Starting point | User-chosen start date; Verified/Estimated labels; spreadsheet import. |
| 25 | Checking | Any day; mismatches go to the issues list. |
| 26 | Sign-in | Email/password or Google; no SMS. |
| 27 | First-time details | Full name, unique username, verified email, phone (no verification label). |
| 28 | Profile | Photo or avatar; per-detail privacy; payment details; security; preferences; optional trust info. |
| 29 | Finding people | Username, exact phone/email, name (public profiles only), link/QR. |
| 30 | Notifications | In-website, email, phone push. |
| 31 | Account deletion | Personal data removed; shared records stay; the last admin can't leave without handing over. |
| 32 | AI assistant | English only; free service with a daily limit; forms always available. |
| 33 | Design | Name "War Machine"; bold cash-note style; follows phone light/dark; bottom tab bar; intro page. |
| 34 | Data safety | Eight safeguards (Section 24). |
| 35 | Operator access | Server-side only, logged, disclosed truthfully. |
| 36 | Cost | Zero running cost; free services only. |
| 37 | Public access | Public sign-up once live. |
| 38 | Leaving a partnership | To be planned later. |
| 39 | Hosting | Vercel and Neon. Render is only a standby for the website. |
| 40 | New contributions | Count at once; acknowledged or disputed by others; a dispute blocks a split. |
| 41 | Removing members | Blocked while the member has a stake. |
| 42 | Mobile app | Installable website (PWA); no paid app stores. |

---

## 32. Glossary

| Term | Meaning |
|---|---|
| **Partnership** | A group of any number of people sharing money and records. |
| **Admin / Member / Viewer** | Partnership roles (Section 6). |
| **Section** | Something a user tracks, created by them (e.g., "Silver"). |
| **Section type** | How a section behaves: bank/cash, investment app, loans, joint deal, physical asset, money on hold, other. |
| **Heading** | A user-made group of sections. |
| **Contribution / Withdrawal** | Money a member puts in / takes out. |
| **Capital balance** | Contributions − withdrawals ± allocated profit/loss. |
| **Real account** | Where money actually sits. |
| **Purpose** | A label on money in a real account (e.g., "IPO reserve"). |
| **Transfer** | Moving money between accounts, sections or purposes. Never income. |
| **Principal / Interest** | Amount lent / extra paid for borrowing. |
| **Realised / Unrealised** | Profit taken out / profit still in an investment. |
| **Money on hold** | Still owned, but locked. |
| **Spending** | Money gone for good. |
| **Joint deal / Side** | Money pooled between parties for a shared purpose / one party in it. |
| **Held on behalf of** | Another side's money that a side is holding; owed back. |
| **Linked / Not linked** | Whether the other person has an account and can see the record. |
| **Starting balance** | The position on the day a partnership starts using War Machine. |
| **Checking** | Comparing War Machine's figures with real statements. |
| **Draft** | A proposed entry awaiting confirmation. |
| **Audit trail** | Permanent history of who did what, when and why. |
| **Locked period** | A period whose profit has been split and approved. |
| **Operator** | The person running the website. |

---

## 33. Document History

| Version | Date | Summary |
|---|---|---|
| 1 | 21 Nov 2026 | First draft from the original problem description. |
| 2 | 21 Nov 2026 | Made universal; user-created sections; simpler investment tracking; flexible loans; profit-split wizard; data safety. |
| 3 | 21 Nov 2026 | Empty partnerships; flexible joint deals; loan styles and interest formats; roles; sign-in; notifications; operator access. |
| 4 | 22 Nov 2026 | Profiles and privacy; finding people; zero-cost rule; design decisions. |
| 5 | 22 Nov 2026 | Final consolidated plan. Restructured into one report. Added: non-goals, permission table, website map, non-response rule, corrections rule, units valuation rule, last-admin rule, worked example, decision register. |
| **6** | **22 Nov 2026** | **Updates from technical planning.** Four owner decisions (39–42). Fixed the units profit formula and the approval in the worked example. Closed gaps: invite confirmation, double counting on import, starting difference, withdrawal profit, operator-log wording. Details in `docs/technical/01-decisions.md`. |

---

*End of the Final Product Plan. The Technical Plan is in `docs/technical/`. Next step: the build-phase plan.*

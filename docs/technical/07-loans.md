# 07 — Loans

Implements Product Plan §14. Ledger lines are in [06](06-money-ledger.md#55-loans). Reference code is in [the money engine](reference/money-engine.md).

## 1. Records

```mermaid
erDiagram
    loans ||--|{ loan_terms : "versioned terms"
    loans ||--|{ loan_funders : "self and co-funders"
    loans ||--o{ loan_events : "facts the borrower sees"
    loans ||--o{ loan_reports : "I paid"
    loans ||--o{ loan_waivers : "waived dues"
    loans ||--o{ loan_acks : "borrower responses"
    loans ||--o{ agreements : "per terms version"
    parties ||--o{ loans : "borrower"
    book_members ||--o{ loans : "lending partner"
```

- **The ledger** knows the money.
- **`loan_events`** knows the facts a borrower may see.
- They are written together, and the integrity check proves their principal totals agree.

## 2. Creation

1. Borrower: an existing party or a new name.
2. Lender: the book the loan is created in.
3. Funders: exactly one "self" row, plus any others. Principal adds up to the loan and interest shares add up to 100%.
4. Lending partner: the creator unless changed.
5. Terms version 1.
6. Payment method: a copy is saved on the loan, so deleting the method later doesn't break it.
7. Entry, `disbursed` event and, if switched on, an agreement, all in one transaction.
8. Optional invitation. The loan works the same while "Not linked".

The default rate from Preferences is **prefilled and visible**. The AI never applies it silently.

## 3. Valid combinations

| Style | Interest allowed | Term | Due date |
|---|---|---|---|
| Free-form | All five | Optional | Optional |
| Monthly interest, principal at end | All five | Optional | Optional. With neither, it runs open-ended |
| EMI, flat | All five | Required | Start + term |
| EMI, reducing | % per month, % per year, none | Required | Start + term |
| Lump sum | All five | Optional | Optional. Without one there is no schedule or overdue |

If both a term and a due date are given for an EMI, they must match.

## 4. Date rules

- Anniversary = start + n months, **always counted from the start**. 31 Jan → 28 Feb → 31 Mar.
- A date is overdue from the **day after** it, in the book's time zone.
- A part month is prorated by days in that monthly period.

## 5. Expected interest

```text
r = rate_ppm / 1,000,000           for % per month
r = rate_ppm / 12,000,000          for % per year

For each monthly period:
  owed     = base principal − principal paid on or before the period start
  interest = round(owed × r × days in this part ÷ days in the full period)

fixed per month: round(amount × days ÷ period days), while principal is owed
fixed total:     the amount, due at the end (spread evenly for EMI)
```
An early principal payment lowers interest from the next period. Expected interest is never income.

## 6. Schedules

### Monthly interest
An item each anniversary. Principal is on the last item. Open-ended loans show up to the next anniversary.

### EMI, flat
```text
total interest = round(P × r × n)
each month     = floor(P / n) principal + floor(total interest / n) interest
last month     = whatever remains
```

### EMI, reducing
```text
emi       = round( P × r × (1 + r)^n ÷ ((1 + r)^n − 1) )       r = 0 → round(P / n)
interest  = round(balance × r)
principal = min(balance, emi − interest)
last      = whatever balance remains
```
Calculated with exact integers, never floating point.

### Lump sum
One item on the due date: base principal plus all expected interest to that date.

### Free-form
One principal item on the due date, if there is one. Interest so far is information only.

### Test vectors: ₹10,000 at 2% a month, 12 months, from 10 January

| Method | Month 1 | Month 12 | Total interest |
|---|---|---|---|
| Flat | ₹833.33 + ₹200.00 | ₹833.37 + ₹200.00 | ₹2,400.00 |
| Reducing (EMI ₹945.60) | ₹745.60 + ₹200.00 | ₹927.01 + ₹18.54 | ₹1,347.15 |

Month 12 of the reducing loan is ₹945.55, because the last payment absorbs rounding.

## 7. Payments

- The payer or recorder gives both numbers: interest and principal. "All interest" and "all principal" are one-tap choices.
- If only a total is given, the server returns `needs_input`. It never splits by itself.
- Principal cannot exceed what is owed. Extra money must be interest or other income.
- Interest can be any amount, including less than expected or zero.
- The destination purpose is asked. The purpose the loan came from is offered first.

### Sharing a payment
```text
principal → in proportion to each funder's principal still at risk
interest  → in proportion to the agreed interest shares
```
Both use largest remainder. On full repayment every funder's at-risk amount is exactly zero.

### Reported by the borrower
```mermaid
stateDiagram-v2
    [*] --> pending: borrower reports
    pending --> confirmed: lender confirms the split
    pending --> rejected: lender disagrees
    pending --> withdrawn: borrower withdraws
    rejected --> [*]: issue opened
    confirmed --> [*]: entry and event
```
The person who reported can't confirm it. In a partnership, a member who is also the borrower can't confirm their own payment.

## 8. Status

```mermaid
stateDiagram-v2
    [*] --> active
    active --> closed: final settlement or lender closes
    active --> principal_only: closed with principal still owed
    active --> defaulted: lending partner declares
    principal_only --> closed: principal paid or written off
    principal_only --> defaulted: lending partner declares
    closed --> active: closing payment corrected
```

**Overdue is calculated, never stored as a status.**

Closing:

| Situation at closing | Result |
|---|---|
| Principal zero | `closed`, whatever interest was paid |
| Principal owed, "Write off" | Write-off entry by the lending partner, then `closed` |
| Principal owed, "Still owed" | `principal_only`: no more interest, due date kept |

A payment that brings principal to zero and includes interest offers "Final settlement — close the loan", ticked. A principal-only payment offers it unticked.

Only the lending partner writes off or declares a default. That partner or an admin can hand the role to another member.

## 9. Overdue

```text
overdue = loan is active or principal-only
      AND ( due date < today
         OR any scheduled item before today is not covered )
```
- Principal paid covers principal items oldest first. Interest covers interest items oldest first.
- A waiver covers one item. The lender's "Waive this due" requires no money entry.
- `next_due_on` caches the first uncovered date for the reminder job and can always be rebuilt.

## 10. Changing terms

Create the next `loan_terms` version with an effective date and that day's outstanding principal as its base. Payments before that date don't count against the new schedule. If agreements are on, a new one is sent and the old one can no longer be accepted.

## 11. Loan profit

```text
loan profit = interest_income received (our share)
            − spending labelled with the loan
            − loan_writeoff, net of recoveries
```

## 12. Agreement

```mermaid
sequenceDiagram
    participant L as Lender
    participant S as Server
    participant B as Borrower
    L->>S: Create loan with agreement on
    S->>S: Fill versioned template, save text and SHA-256
    B->>S: Open agreement
    B->>S: Send code
    S->>B: 6-digit code to verified email
    B->>S: Code and the hash of the text they read
    S->>S: Check latest terms, hash, 10 minutes, 5 attempts
    S->>S: Save who, when, how and the email used
    S-->>B: Accepted, PDF attached
```

The template states parties as displayed, principal, date, interest, style, due date, the schedule at creation, how payments are recorded, and that War Machine doesn't move money. It also says it is a record of acknowledgement and makes no promise about enforceability.

The lent money is recorded before acceptance, because it has already moved. The loan shows "Agreement waiting".

## 13. Borrower and co-funder views

| They see | They never see |
|---|---|
| Amount, dates, terms, schedule, events, agreement, payment details, lender name | Lender's banks, purposes, private note, other loans, partnership totals |
| Co-funder: borrower name, their principal, share, still lent, due to them | Other funders' identities, lender's accounts |

## 14. Trust information

```text
Y = loans where this linked user is the borrower, that are closed or defaulted, and had a due date
X = those closed without write-off or default, whose last principal payment was on or before the due date
```
Shown as "X of Y loans recorded on War Machine", only if the user switches it on. It is self-recorded history and must never be presented as a credit score.

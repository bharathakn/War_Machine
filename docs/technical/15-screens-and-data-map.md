# 15 — Screens and Data Map

How every screen connects to the API and the data. Paths under "Reads" and "Changes" are relative to `/api/v1`, and `…` means `/books/:bookId`. Server-rendered pages call the same query services directly.

## 1. Map

```mermaid
flowchart TB
    F["Front page"] --> SI["Sign in or sign up"]
    SI --> W["About you"]
    W --> H["Home"]
    SI --> H
    H --> PL["Partnerships"]
    H --> ADD["Add"]
    H --> LN["Loans"]
    H --> ME["Me"]
    H --> PS["Personal space"]
    PL --> WS["Partnership workspace"]
    WS --> HD["Holdings"]
    WS --> WL["Loans"]
    WS --> DL["Joint deals"]
    WS --> TL["Timeline"]
    WS --> MEM["Members"]
    WS --> SP["Profit splits"]
    WS --> IS["Issues and drafts"]
    WS --> AI["Assistant"]
    WS --> ST["Settings"]
    LN --> BT["One tab per loan"]
```

## 2. Public and entry

| Screen | Route | Reads | Changes | Main data |
|---|---|---|---|---|
| Intro | `/` | none | none | Static |
| Sign in, sign up | `/sign-in`, `/sign-up` | none | `/api/auth/*` | `auth.*` |
| Check email | `/verify` | none | Resend | `auth.verifications` |
| Forgot, reset | `/forgot`, `/reset` | none | `/api/auth/*` | `auth.*` |
| Invitation | `/invite#token` | `/invitations/preview` | `/invitations/accept` | `invitations` |
| Privacy, terms | `/privacy`, `/terms` | none | none | Static, versioned |
| About you | `/welcome` | none | `/onboarding` | `profiles`, `books`, `consents` |
| Offline | `/offline` | none | none | Static |

## 3. Main tabs

| Screen | Route | Reads | Changes | Main data |
|---|---|---|---|---|
| Home | `/home` | `/home` | Invitation actions | Books, totals, approvals, issues |
| Partnerships | `/partnerships` | `/books` | `/books` | `books`, `book_members` |
| Add | `/add` | `/books`, `…/structure` | Opens command forms | `commands` |
| Loans | `/loans` | `/me/loans/lent`, `/me/loans/borrowed`, `/me/loans/funded` | none | Loans and projections |
| Borrowed loan | `/loans/borrowed/:loanId` | `/me/loans/borrowed` | Reports, responses, agreement | `loan_*`, `agreements` |
| Shared deals | `/deals` | `/me/deals` | Responses | Deal projection |
| Me | `/me` | `/me` | `PATCH /me`, `/files` | `profiles` |
| Privacy | `/me/privacy` | `/me` | `PATCH /me` | `profiles` |
| Payment details | `/me/payments` | `/me/payment-methods` | Add, archive | `payment_methods` |
| Real accounts | `/me/accounts` | `/me/real-accounts` | Add, edit | `real_accounts`, sections |
| Security | `/me/security` | Auth sessions and accounts | Auth actions, deletion | `auth.*` |
| Preferences | `/me/preferences` | `/me`, notification preferences | Save | `user_preferences` |
| Notifications | `/notifications` | `/notifications` | Mark read | `notifications` |
| Someone's profile | `/u/:username` | `/people/:userId` | none | Profile function |

## 4. Partnership workspace

All under `/partnerships/:bookId`. A personal space uses the same components under `/personal`, without members and invitations.

| Screen | Route suffix | Reads | Changes | Main data |
|---|---|---|---|---|
| Dashboard | none | `…/dashboard` | Quick actions | Totals functions |
| Setup | `/setup` | `…`, `…/structure` | Structure, setup commands | `books`, `sections` |
| Holdings | `/holdings` | `…/holdings` | Add heading or section | `section_values` |
| Section | `/sections/:id` | `…/sections/:id`, `…/timeline?section=` | Deposit, withdraw, value, check | `entries`, `valuations`, `checks` |
| Loans | `/loans` | `…/loans` | Give loan | `loans` |
| Loan | `/loans/:loanId` | `…/loans/:loanId` | Payment, close, terms, agreement | `loan_*` |
| Deals | `/deals` | `…/deals` | Create deal | `deals` |
| Deal | `/deals/:dealId` | `…/deals/:dealId` | Accounts, transfer, round | `deal_*` |
| Round | `/deals/:dealId/rounds/:roundId` | Same | Apply, result, sale, finalise, settle | `deal_*` |
| Members | `/members` | `…/members`, `…/invitations` | Invite, role, contribute | `book_members`, capital |
| Spending and hold | `/spending` | `…/dashboard`, `…/timeline?type=` | Charge, hold | Lines |
| Purposes | `/purposes` | `…/structure`, `…/dashboard` | Create, reassign | `purposes` |
| Profit splits | `/splits` | `…/splits` | none | `profit_splits` |
| Split wizard | `/splits/new` | `…/splits/preview` | `profit.split` | Splits, shares |
| Timeline | `/timeline` | `…/timeline` | none | `timeline` view |
| Entry | `/entries/:id` | `…/entries/:id` | Acknowledge, dispute, correct, verify | Entries, audit |
| Issues and drafts | `/issues` | `…/issues`, `…/commands` | Resolve, confirm, decide | Issues, commands |
| Approvals | `/approvals/:id` | `…/approvals` | Vote, override, record now | `approvals` |
| Checks | `/checks` | `…/checks` | New check | `checks` |
| Import | `/import` | `…/imports/:id/rows` | Upload, map, run, label | `imports` |
| Assistant | `/assistant` | `/ai/usage` | `…/ai/*` | `ai_sessions`, commands |
| History | `/history` | `…/audit` | none | `audit_events` |
| Settings | `/settings` | `…` | `PATCH …`, export | `books` |

Export is available to every reader. The rest of Settings is admin-only.

---

## 5. What key screens show, and where each figure comes from

### Home
| Block | Source |
|---|---|
| My capital, per currency | `member_capital` in each of my books, summed by currency |
| Owed to me | Personal loans outstanding + `member_payable` to me |
| I owe | Outstanding principal in `my_borrowed_loans()` |
| Partnership card | Total value, free cash, my capital, attention count |
| Personal sections | Personal book holdings |
| Needs attention | My drafts, votes waiting, claimed invitations, reports to confirm, overdue loans, issues I own |

### Partnership dashboard
| Block | Source |
|---|---|
| Total value note card | `book_totals.total_value`, with last check and any estimates |
| Free cash, reserved, held, on hold | `book_totals` |
| Purposes vs targets | `balances` by purpose, `purposes.target_minor` |
| Members | `member_capital` |
| Performance | `book_totals(to)` − `book_totals(from − 1)`, and all time |
| Loans | Receivable and at-risk lines, interest, write-offs, overdue, linked count |
| Deals | Open rounds, held, settlement due |
| Owed | Owed to us, owed by us, broken down |
| Attention | Open issues, drafts, approvals, oldest value date |

**Every figure is tappable** and opens the timeline filtered to its lines.

### Holdings row
Name, institution, holder, operator · deposited · withdrawn · value with "as of" · profit · last check · estimated label.

### Timeline card
```text
[icon]  ₹5,000 moved from Bank 1 to Loan — Borrower D
        3 Nov · by Partner A · [Estimated] [Not yet acknowledged]
                                                     −₹5,000
```
The sentence comes from a template per entry kind and the names of the line labels. It is never stored, so renames and redesigns work.

### Borrower tab
Amount, remaining, next due, status · schedule with ticks · payments split into interest and principal · reports and their state · pay-to with copy and QR · agreement · "I paid", "Acknowledge", "I disagree".

---

## 6. Form behaviour

1. Forms ask for the same fields as the [command](14-commands.md).
2. The amount field shows Indian grouping while typing and the amount in words below it.
3. Choices come only from the book's own data, with "Create new" inside the picker.
4. The date shows today as a visible choice the user taps.
5. **Review** shows the preview in a bottom sheet. Nothing has been saved to the ledger.
6. **Confirm** stays disabled while the request runs. A retry reuses the same id.
7. Success shows the card and "Undo", which opens a correction.
8. A rule error appears beside its field, with a fix ("Take ₹2,000 from free cash instead").

## 7. States every screen must have

| State | Rule |
|---|---|
| Loading | Skeleton with stable layout. No spinners over numbers |
| Empty | One sentence and one button |
| Error | Plain message, retry and request id |
| No access | "Not found" |
| Read-only | Viewer, deletion pending or archived: buttons hidden and a reason shown |
| Estimated | Label beside the figure, never only in a tooltip |
| Offline | Full screen. No stale money shown |

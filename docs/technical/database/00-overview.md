# Database — Overview

PostgreSQL 18. Two schemas:
- `auth`: 5 tables, owned by the sign-in library
- `app`: 66 tables, everything else

The SQL in these documents is the baseline schema. It was applied to a real Postgres 18 by a non-superuser and tested ([22 Testing](../22-testing.md#9-what-planning-already-ran)).

---

## 1. Files, in the order they are applied

| # | Document | Migration files |
|---|---|---|
| 1 | [Roles and foundation](01-roles-and-foundation.md) | `00_roles` (bootstrap, once), `01_auth`, `02_foundation` |
| 2 | [People](02-identity.md) | `03_identity` |
| 3 | [Books and structure](03-books-and-structure.md) | `04_books` |
| 4 | [Workflow](04-workflow.md) | `05_workflow` |
| 5 | [Ledger](05-ledger.md) | `06_ledger` |
| 6 | [Loans](06-loans.md) | `07_loans` |
| 7 | [Joint deals](07-joint-deals.md) | `08_deals` |
| 8 | [Profit, checks, imports](08-profit-checks-imports.md) | `09_profit_checks_imports` |
| 9 | [System](09-system.md) | `10_system` |
| 10 | [Rules and triggers](10-rules-and-triggers.md) | `11_helpers`, `12_rules` |
| 11 | [Audit](11-audit.md) | `13_audit` |
| 12 | [Actions](12-actions.md) | `14_actions` |
| 13 | [Shared views](13-shared-views.md) | `15_shared_views` |
| 14 | [Reporting](14-reporting.md) | `16_reporting` |
| 15 | [Deletion](15-deletion.md) | `17_deletion` |
| 16 | [Privacy policies](16-privacy-policies.md) | `18_security`, always last |
| 17 | [Data dictionary](17-data-dictionary.md) | Every column and permission |

Each SQL block starts with `-- file: <name>` so it can be extracted exactly. The whole baseline is applied in order. Do not stop between files, because the privacy policies come last.

---

## 2. The main shape

```mermaid
erDiagram
    profiles ||--o{ book_members : "is in"
    books ||--|{ book_members : "has"
    books ||--o{ headings : "groups"
    headings ||--o{ sections : "contains"
    books ||--o{ sections : "owns"
    books ||--o{ purposes : "labels cash"
    books ||--o{ parties : "names outsiders"
    profiles ||--o{ parties : "may be linked"
    books ||--o{ invitations : "offers"
    profiles ||--o{ real_accounts : "registered"
    real_accounts ||--o{ sections : "portion of"
```

## 3. Money

```mermaid
erDiagram
    books ||--o{ commands : "requested"
    commands ||--o| approvals : "may need"
    approvals ||--|{ approval_votes : "one per member"
    commands ||--o{ entries : "posts"
    entries ||--|{ entry_lines : "two or more"
    entries ||--o| entries : "reversed by"
    entries ||--o{ entry_acks : "acknowledged"
    entries ||--o{ corrections : "fix proposed"
    sections ||--o{ entry_lines : "label"
    purposes ||--o{ entry_lines : "label"
    book_members ||--o{ entry_lines : "label"
    sections ||--o{ valuations : "value updates"
    account_codes ||--o{ entry_lines : "account"
```

## 4. Loans, deals and reviews

```mermaid
erDiagram
    sections ||--o{ loans : "container"
    parties ||--o{ loans : "borrower"
    loans ||--|{ loan_terms : "versions"
    loans ||--|{ loan_funders : "funders"
    loans ||--o{ loan_events : "facts"
    loans ||--o{ agreements : "agreement"
    loans ||--o{ entry_lines : "label"
    sections ||--o{ deals : "container"
    deals ||--|{ deal_sides : "sides"
    deals ||--o{ deal_rounds : "IPOs"
    deal_rounds ||--o{ deal_applications : "applications"
    deal_applications ||--o{ deal_results : "result"
    deal_rounds ||--o{ deal_outcomes : "shares"
    deals ||--o{ entry_lines : "label"
    books ||--o{ profit_splits : "reviews"
    profit_splits ||--|{ profit_split_shares : "shares"
    profit_splits ||--o| entries : "allocation"
```

---

## 5. Conventions

| Topic | Rule |
|---|---|
| Ids | `uuidv7()`, time-ordered. Clients create command ids |
| Money | `bigint` minor units, columns end `_minor` |
| Business dates | `date`, columns end `_on`, in the book's time zone |
| Moments | `timestamptz`, columns end `_at` |
| Extensible lists | Lookup tables, not enums |
| Closed lists | `text` with a check, easy to widen |
| Cross-book safety | `(book_id, id)` composite foreign keys |
| Deletes | None in books. Archive, or reverse |
| Order of events | `books.ledger_seq`, shared by entries and valuations |

## 6. Where Product Plan ideas are stored

| Plan idea | Stored as |
|---|---|
| Section | `sections` row |
| Heading | `headings` row |
| Real account | `real_accounts`, with one section per book's portion |
| Purpose and target | `purposes` row |
| Free cash | Cash lines without a purpose. Calculated |
| Contribution | `capital_contribution` line |
| Capital balance | Sum of `capital_*` lines. Calculated |
| Transfer | An entry whose lines are all assets |
| Money on hold | `on_hold` lines |
| Spending | `spending` lines |
| Out-of-pocket owed | `member_payable` lines |
| Held on behalf of | `held_for_side` lines and a held purpose |
| Linked or Not linked | `parties.linked_user_id` is set or empty |
| Draft | `commands.status = 'draft'` |
| Archived entry | A reversal, shown as archived |
| Verified, Estimated | `entries.verification`, newest `verifications` row |
| Not yet acknowledged | Missing `entry_acks`. Calculated |
| Overdue | Calculated from terms, events and waivers |
| Locked period | Highest `to_on` among locked splits |
| Checked as of | Newest matching `checks` row |

## 7. Connections

| Role | Connection | Pool |
|---|---|---|
| `wm_app` | Pooled | 5 per server instance |
| `wm_auth` | Pooled | 2 |
| `wm_jobs` | Pooled | 1 |
| Owner | **Direct** | Migrations, backup, operator only |

In pooled connections use only transaction-local settings. Never use session `SET`, session advisory locks, LISTEN or temporary tables. Schema names are always written out. The sign-in role's search path is set on the role.

## 8. The transaction every write uses

```sql
begin;
select set_config('app.user_id', $1, true),
       set_config('app.request_id', $2, true),
       set_config('app.reason', $3, true);
select app.lock_book($4);

-- write: command, domain records, entries, lines, values, notifications
-- last:  update app.commands set status = 'posted' where id = $5;

commit;   -- the complete entry, and any approved effects, are checked here
```

A commit can fail with a rule code, so errors from `commit` are mapped exactly like errors from statements.

## 9. Adding a table later

```sql
create table app.example (
  id         uuid primary key default uuidv7(),
  book_id    uuid not null references app.books,
  created_at timestamptz not null default now(),
  unique (book_id, id)
);
alter table app.example enable row level security;
grant select, insert on app.example to wm_app;
create policy book_read on app.example for select to wm_app
  using (book_id = any ((select app.readable_book_ids())::uuid[]));
create policy book_add on app.example for insert to wm_app
  with check (book_id = any ((select app.writable_book_ids())::uuid[]));
create trigger y_audit after insert or update on app.example
  for each row execute function app.audit_row('book_id');
```
Add cross-user tests in the same change.

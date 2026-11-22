# 02 — Architecture

## 1. Layers

```mermaid
flowchart TB
    UI["Screens<br/>src/app and src/ui"]
    API["HTTP API<br/>src/app/api/v1"]
    APP["Services<br/>src/server"]
    DOM["Money engine<br/>src/domain"]
    ADP["Adapters<br/>database, files, email, push, AI"]
    PG[("Postgres<br/>constraints, triggers, privacy")]
    UI -->|reads| APP
    UI -->|changes| API
    API --> APP
    APP --> DOM
    APP --> ADP
    ADP --> PG
```

| Layer | Does | Must never |
|---|---|---|
| Screens | Show data and collect input | Calculate money or import database code |
| API | Session, origin, validation, rate limit, error wording | Contain business rules |
| Services | Run transactions, load facts, call the engine, save effects | Invent formulas |
| Money engine | Turn facts and a command into exact effects | Use the network, database, current time or randomness |
| Adapters | Talk to one outside system each | Decide permissions |
| Postgres | Store, isolate and refuse invalid data | Trust the caller |

Anything the engine needs, including today's date, is passed in. The same input always gives the same output.

## 2. Who owns what

```mermaid
flowchart LR
    U["User"] -->|"is admin, member or viewer of"| B["Book"]
    B --> S["Sections"]
    B --> PU["Purposes"]
    B --> E["Entries and lines"]
    B --> L["Loans"]
    B --> D["Joint deals"]
    B --> PS["Profit splits"]
    B --> PA["Parties"]
    PA -.->|"may be linked to"| U2["Another user"]
    U2 -.->|"projection only"| L
    U2 -.->|"projection only"| D
```

- A user has exactly one personal book and any number of partnership books.
- Every book record carries `book_id`. Composite foreign keys make it impossible for a record in one book to point into another.
- A loan or deal has one owning book. The other person gets a projection.
- If the other person wants it in their own books, they receive a **linked draft** to confirm. One book can never post into another.

## 3. A read

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Server
    participant P as Postgres
    B->>S: GET page with session cookie
    S->>P: Look up session (wm_auth)
    S->>P: BEGIN and set app.user_id (wm_app)
    S->>P: Read totals and rows
    P-->>S: Only rows this person may see
    S->>P: COMMIT
    S-->>B: Page with Cache-Control private, no-store
```

The user id is set with `set_config(..., true)`, so it lasts for that transaction only. This is required because Neon's connection pooler shares connections between people.

## 4. A money change

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Server
    participant E as Money engine
    participant P as Postgres
    B->>S: POST command with a client-made id
    S->>P: Lock book and load facts
    S->>E: derive(command, facts)
    E-->>S: Effects, preview, questions, warnings
    S->>P: Save draft
    S-->>B: Preview and fingerprint
    B->>S: Confirm with that fingerprint
    S->>P: Lock book and load facts again
    S->>E: derive again
    alt effects changed
        S-->>B: 409 with the new preview
    else approval needed
        S->>P: needs_approval and voter list
        S-->>B: 202 waiting for members
    else normal
        S->>P: Entry, lines, records, posted, outbox
        Note over P: At COMMIT the database checks balance, purposes, confirmation and approval
        S-->>B: 201 recorded
        S->>S: Send notifications after the response
    end
```

## 5. An approved change

```mermaid
sequenceDiagram
    participant M as Member
    participant S as Server
    participant P as Postgres
    M->>S: Approve this fingerprint
    S->>P: Transaction 1, save the vote
    P-->>S: All approved
    S->>P: Transaction 2, lock, derive again, post
    alt still identical
        P-->>S: Posted
    else period changed or dispute open
        P-->>S: Refused
        S-->>M: Approved, waiting, with the reason
    end
```

Voting and executing are separate transactions, so a failed execution never loses a vote. Any member can press "Record now" once the blocker is cleared.

## 6. Where each Product Plan area lives

| Area | Engine module | Service | Main tables |
|---|---|---|---|
| Accounts, profile | none | `accounts` | `auth.*`, `profiles`, `payment_methods`, `consents` |
| Partnerships, roles | none | `books` | `books`, `book_members`, `invitations`, `parties` |
| Sections, purposes | `ledger` | `structure` | `headings`, `sections`, `purposes`, `real_accounts` |
| Every money movement | `ledger` | `commands` | `commands`, `entries`, `entry_lines` |
| Investment values | `investments` | `commands` | `valuations` |
| Loans | `loans` | `loans` | `loans`, `loan_terms`, `loan_funders`, `loan_events` |
| Joint deals | `deals` | `deals` | `deals`, `deal_rounds`, `deal_applications`, `deal_outcomes` |
| Profit split | `profit` | `splits` | `profit_splits`, `profit_split_shares` |
| Approvals, corrections | `workflow` | `approvals`, `corrections` | `approvals`, `approval_votes`, `corrections` |
| Checking, issues | `checking` | `checks`, `issues` | `checks`, `issues` |
| Import | `imports` | `imports` | `imports`, `import_rows` |
| Notifications | none | `notify` | `notifications`, `outbox`, `push_subscriptions` |
| AI assistant | `assistant` | `ai` | `ai_sessions`, `service_usage` |

## 7. The contract between engine and server

```ts
type Minor = bigint;          // paise; JSON carries it as a string
type ISODate = string;        // 'YYYY-MM-DD' in the book's time zone

interface Line {
  account: AccountCode;       // fixed list, see 06
  amountMinor: Minor;         // + debit, - credit
  valueDelta?: Minor;         // asset_cost only
  sectionId?: string; purposeId?: string; memberId?: string; partyId?: string; categoryId?: string;
  loanId?: string; funderId?: string;
  dealId?: string; sideId?: string; roundId?: string; applicationId?: string;
  quantity?: string;
  native?: { minor: Minor; currency: string; fxRate: string };
}

interface EntryEffect {
  kind: EntryKind;
  occurredOn: ISODate;
  headlineMinor: Minor;
  lines: Line[];
  reversesEntryId?: string;
  replacesEntryId?: string;
  reason?: string;
}

interface Effects {
  entries: EntryEffect[];
  values: { sectionId: string; asOf: ISODate; valueMinor: Minor | null; supersedesId?: string }[];
  records: DomainRecord[];    // loan event, deal result, round status and similar facts
}

type Derived =
  | { status: 'needs_input'; questions: Question[] }   // missing information is never filled in
  | { status: 'invalid'; errors: RuleError[] }
  | { status: 'ready'; effects: Effects; preview: Preview; warnings: Warning[];
      approval: { action: ApprovalAction; touchesLockedPeriod: boolean } | null };

interface CommandDefinition<P, F> {
  type: CommandType;
  version: number;
  schema: ZodType<P>;
  load(tx: Tx, book: Book, payload: P): Promise<F>;    // server
  derive(payload: P, facts: F, ctx: { today: ISODate; memberId: string }): Derived;  // pure
}
```

The saved `commands.preview` has this shape. The database depends on the two snake_case arrays.

```ts
interface SavedPreview {
  title: string;                                 // plain language
  sides: { label: string; changeMinor: string }[];
  balancesAfter: { label: string; minor: string }[];  // information only
  warnings: { code: string; text: string }[];
  effects: {                                     // one row per line
    kind: string; occurred_on: string; account: string; amount_minor: string; value_delta?: string;
    section_id?: string; purpose_id?: string; member_id?: string;
    loan_id?: string; funder_id?: string; deal_id?: string; side_id?: string;
  }[];
  values: { section_id: string; as_of: string; value_minor: string | null }[];  // null = void
}
```

On confirm, `effects`, `values` and records must be identical. `balancesAfter` may move because of someone else's unrelated entry, and is refreshed without blocking.

## 8. Transactions

1. Set `app.user_id`, `app.request_id` and, for changes, `app.reason`.
2. `select app.lock_book(book_id)`. With two books, lock in id order.
3. Read facts after the lock.
4. Write records, entry, lines, notifications and outbox.
5. Set the command to `posted` last.
6. Commit. Send messages only after commit.

No network call is ever made inside a database transaction.

## 9. When something is down

| Down | What users experience | Data |
|---|---|---|
| AI or its daily limit | "Use the form instead", with the form opened | Safe |
| Email | In-site notifications still work. Outbox retries | Safe |
| Push | In-site and email still work | Safe |
| File storage | Money records work. Attachments show "unavailable" | Safe |
| Database | Maintenance page. Nothing is accepted or pretended | Safe |
| Vercel | Site unavailable. The standard Node build can start on Render | Safe in Neon |
| A bad release | Instant rollback. The schema supports the previous version | Safe |
| Lost connection during confirm | The retry returns the first result, because the command id is the idempotency key | No duplicate |

## 10. Offline behaviour

The installed app shows an "You're offline" screen. It stores no financial data and queues no money changes. An entry that looked saved but never reached the server would break trust.

## 11. Designed for change

| Future change | What it touches | What it cannot affect |
|---|---|---|
| Full redesign | `src/ui`, `src/app` | Records and formulas |
| New section type | One row plus a small engine module | Existing sections |
| New split method | New function and algorithm version | Locked splits |
| Different AI, email or file provider | One adapter | Records |
| Different Postgres host | Connection strings and restore | Schema. It is standard Postgres |
| Store app | A wrapper around the PWA and the same API | Server |
| Automatic statement matching | New import parser creating drafts | Posting rules |
| Automatic value updates | A fetcher that proposes `asset.update_value` drafts | Posting rules |

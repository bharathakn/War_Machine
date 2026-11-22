# Database — Profit Splits, Checks and Imports

[Database overview](00-overview.md) · [Data dictionary](17-data-dictionary.md)

Reviews and reality checks.

| Table | One row is |
|---|---|
| `profit_splits` | One split with its saved calculation |
| `profit_split_shares` | One member's share and units checkpoint |
| `checks` | One comparison with reality |
| `imports` | One uploaded spreadsheet |
| `import_rows` | One old row. History rows never count in balances |

---

## `db/migrations/09_profit_checks_imports.sql`

```sql
-- file: 09_profit_checks_imports.sql
create table app.profit_splits (
  id                  uuid primary key default uuidv7(),
  book_id             uuid not null references app.books,
  command_id          uuid not null,
  approval_id         uuid,
  from_on             date not null,
  to_on               date not null,
  basis               text not null check (basis in ('realised', 'realised_unrealised')),
  method              text not null check (method in ('equal', 'contribution', 'time_amount', 'units', 'custom')),
  as_of_seq           bigint not null,                    -- ledger position the preview was built from
  realised_minor      bigint not null,                    -- realised part included in this split
  earlier_minor       bigint not null default 0,          -- of which: from before from_on
  carried_before      bigint not null,                    -- unrealised profit already shared, before
  carried_after       bigint not null,                    -- and after this split
  amount_minor        bigint not null,                    -- realised + carried_after - carried_before
  algorithm           smallint not null,                  -- formula version, so old splits stay explainable
  calculation         jsonb not null,                     -- step-by-step figures and value dates
  status              text not null default 'proposed' check (status in ('proposed', 'locked', 'rejected', 'cancelled')),
  entry_id            uuid,
  created_by          uuid not null default app.current_user_id() references app.profiles,
  created_at          timestamptz not null default now(),
  locked_at           timestamptz,
  unique (book_id, id),
  foreign key (book_id, command_id)  references app.commands (book_id, id),
  foreign key (book_id, approval_id) references app.approvals (book_id, id),
  foreign key (book_id, entry_id)    references app.entries (book_id, id),
  check (to_on >= from_on),
  check (amount_minor = realised_minor + carried_after - carried_before),
  check (status <> 'locked' or (approval_id is not null and locked_at is not null))
);
create unique index profit_splits_open_idx on app.profit_splits (book_id) where status = 'proposed';
create index profit_splits_locked_idx on app.profit_splits (book_id, to_on desc) where status = 'locked';

create table app.profit_split_shares (
  split_id       uuid not null,
  member_id      uuid not null,
  book_id        uuid not null,
  weight         numeric not null,
  gain_minor     numeric,                                 -- units method: this member's gain before the split
  amount_minor   bigint not null,
  capital_after  bigint not null,
  units_after    numeric(38, 12),                         -- checkpoint for the next units calculation
  choice         text check (choice in ('withdraw', 'reinvest')),
  choice_at      timestamptz,
  primary key (split_id, member_id),
  foreign key (book_id, split_id)  references app.profit_splits (book_id, id),
  foreign key (book_id, member_id) references app.book_members (book_id, id)
);

create table app.checks (
  id             uuid primary key default uuidv7(),
  book_id        uuid not null,
  section_id     uuid not null,
  method         text not null check (method in ('exact', 'whole_account', 'covers_portion', 'physical')),
  as_of          date not null,
  as_of_seq      bigint not null,
  expected_minor bigint,                                  -- this book's figure only
  actual_minor   bigint,                                  -- left null for shared-account checks
  difference_minor bigint,
  expected_qty   numeric(24, 8),
  actual_qty     numeric(24, 8),
  result         text not null check (result in ('match', 'mismatch', 'covered')),
  file_id        uuid references app.files,
  note           text,
  checked_by     uuid not null default app.current_user_id() references app.profiles,
  checked_at     timestamptz not null default now(),
  unique (book_id, id),
  foreign key (book_id, section_id) references app.sections (book_id, id),
  check (method in ('exact', 'physical') or actual_minor is null)      -- never reveal a whole-account balance
);
create index checks_section_idx on app.checks (section_id, as_of desc);

create table app.imports (
  id         uuid primary key default uuidv7(),
  book_id    uuid not null references app.books,
  file_id    uuid references app.files,
  mode       text not null check (mode in ('history', 'drafts')),
  mapping    jsonb,
  status     text not null default 'uploaded' check (status in ('uploaded', 'mapped', 'imported', 'cancelled')),
  created_by uuid not null default app.current_user_id() references app.profiles,
  created_at timestamptz not null default now(),
  unique (book_id, id)
);

-- History rows are evidence only and never count in balances. That prevents double counting.
create table app.import_rows (
  id          uuid primary key default uuidv7(),
  book_id     uuid not null,
  import_id   uuid not null,
  row_no      integer not null,
  raw         jsonb not null,
  parsed      jsonb,
  occurred_on date,
  amount_minor bigint,
  error       text,
  command_id  uuid,                                       -- only rows on or after the start date can become drafts
  unique (import_id, row_no),
  foreign key (book_id, import_id)  references app.imports (book_id, id),
  foreign key (book_id, command_id) references app.commands (book_id, id)
);
```

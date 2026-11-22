# Database — The Ledger

[Database overview](00-overview.md) · [Data dictionary](17-data-dictionary.md)

The financial truth. See [06 Ledger](../06-money-ledger.md) for what to write into it.

| Table | One row is |
|---|---|
| `entries` | One money event, one timeline card. Permanent |
| `entry_lines` | One side of an entry. Permanent |
| `valuations` | One "current value" update. Permanent |
| `verifications` | A new Verified, Estimated, Disputed or Missing label |
| `entry_acks` | A member's acknowledgement |
| `attachments` | A file linked to a record |
| `corrections` | A proposed fix to someone else's entry |

There are **no balance columns**.

---

## `db/migrations/06_ledger.sql`

```sql
-- file: 06_ledger.sql
-- One row per entry (what the timeline shows). Permanent: never updated, never deleted.
create table app.entries (
  id                uuid primary key default uuidv7(),
  book_id           uuid not null references app.books,
  seq               bigint not null,                   -- set by the database
  kind              text not null references app.entry_kinds,
  occurred_on       date not null,                     -- when it happened
  recorded_at       timestamptz not null default now(),-- when it was entered
  recorded_by       uuid not null references app.profiles,
  member_id         uuid not null,                     -- recorder's membership
  amount_minor      bigint not null check (amount_minor >= 0),   -- headline amount for the card
  reference         text check (length(reference) <= 100),
  note              text check (length(note) <= 1000),
  verification      text not null default 'none' check (verification in ('none', 'verified', 'estimated', 'imported_unverified')),
  command_id        uuid not null,
  approval_id       uuid,
  link_id           uuid,                              -- groups related entries
  reverses_entry_id uuid,
  replaces_entry_id uuid,
  reason            text,                              -- required for a correction
  txid              xid8 not null,                     -- lets only the creating transaction add lines
  unique (book_id, id),
  unique (book_id, seq),
  unique (book_id, reverses_entry_id),
  unique (book_id, replaces_entry_id),
  foreign key (book_id, member_id)         references app.book_members (book_id, id),
  foreign key (book_id, command_id)        references app.commands (book_id, id),
  foreign key (book_id, approval_id)       references app.approvals (book_id, id),
  foreign key (book_id, reverses_entry_id) references app.entries (book_id, id),
  foreign key (book_id, replaces_entry_id) references app.entries (book_id, id),
  check ((kind = 'reversal') = (reverses_entry_id is not null)),
  check (kind <> 'reversal' or length(btrim(reason)) >= 3)
);
create index entries_timeline_idx on app.entries (book_id, occurred_on desc, seq desc);
create index entries_command_idx  on app.entries (book_id, command_id);

-- The two (or more) sides. Positive = debit, negative = credit. Every entry adds up to exactly zero.
create table app.entry_lines (
  entry_id       uuid not null,
  line_no        smallint not null,
  book_id        uuid not null,
  account        text not null references app.account_codes,
  amount_minor   bigint not null,                      -- book currency, minor units
  value_delta    bigint,                               -- asset_cost only: change to the app's market value
  section_id     uuid,
  purpose_id     uuid,                                 -- cash only; null = free to use
  member_id      uuid,
  party_id       uuid,
  category_id    uuid,
  loan_id        uuid,
  funder_id      uuid,
  deal_id        uuid,
  side_id        uuid,
  round_id       uuid,
  application_id uuid,
  quantity       numeric(24, 8),                       -- physical assets
  native_minor   bigint,                               -- same amount in the section's own currency
  native_currency text references app.currencies,
  fx_rate        numeric(24, 10) check (fx_rate > 0),  -- book currency per 1 unit of native currency
  primary key (entry_id, line_no),
  foreign key (book_id, entry_id)    references app.entries (book_id, id),
  foreign key (book_id, section_id)  references app.sections (book_id, id),
  foreign key (book_id, purpose_id)  references app.purposes (book_id, id),
  foreign key (book_id, member_id)   references app.book_members (book_id, id),
  foreign key (book_id, party_id)    references app.parties (book_id, id),
  foreign key (book_id, category_id) references app.spending_categories (book_id, id),
  check (amount_minor between -1000000000000000 and 1000000000000000),
  check (amount_minor <> 0 or coalesce(value_delta, 0) <> 0),
  check (purpose_id is null or account = 'cash'),
  check ((account = 'asset_cost') = (value_delta is not null)),
  check (num_nonnulls(native_minor, native_currency, fx_rate) in (0, 3))
);
create index entry_lines_book_account_idx on app.entry_lines (book_id, account);
create index entry_lines_section_idx on app.entry_lines (section_id) where section_id is not null;
create index entry_lines_purpose_idx on app.entry_lines (book_id, section_id, purpose_id) include (amount_minor)
  where purpose_id is not null;
create index entry_lines_member_idx  on app.entry_lines (member_id)  where member_id is not null;
create index entry_lines_loan_idx    on app.entry_lines (loan_id)    where loan_id is not null;
create index entry_lines_deal_idx    on app.entry_lines (deal_id)    where deal_id is not null;

-- "Current value" updates. A correction is a new row that supersedes the old one.
create table app.valuations (
  id            uuid primary key default uuidv7(),
  book_id       uuid not null,
  section_id    uuid not null,
  seq           bigint not null,                       -- same counter as entries
  position_seq  bigint not null,                       -- a corrected value keeps the original's place in the order
  as_of         date not null,
  value_minor   bigint check (value_minor between 0 and 1000000000000000),   -- null only when voiding an earlier value
  native_minor  bigint check (native_minor >= 0),
  fx_rate       numeric(24, 10) check (fx_rate > 0),
  quantity      numeric(24, 8) check (quantity >= 0),
  label         text not null default 'none' check (label in ('none', 'verified', 'estimated')),
  note          text,
  supersedes_id uuid,
  approval_id   uuid,                                  -- needed when dated inside a locked period
  command_id    uuid not null,
  recorded_by   uuid not null references app.profiles,
  recorded_at   timestamptz not null default now(),
  unique (book_id, id),
  unique (book_id, seq),
  unique (book_id, supersedes_id),
  foreign key (book_id, section_id)    references app.sections (book_id, id),
  foreign key (book_id, supersedes_id) references app.valuations (book_id, id),
  foreign key (book_id, approval_id)   references app.approvals (book_id, id),
  foreign key (book_id, command_id)    references app.commands (book_id, id),
  check (value_minor is not null or supersedes_id is not null)
);
create index valuations_latest_idx on app.valuations (section_id, as_of desc, seq desc);

-- Labels can improve over time without editing the entry. The newest row wins.
create table app.verifications (
  id           uuid primary key default uuidv7(),
  book_id      uuid not null references app.books,
  subject_kind text not null check (subject_kind in ('entry', 'valuation', 'import_row')),
  subject_id   uuid not null,
  label        text not null check (label in ('verified', 'estimated', 'disputed', 'missing', 'imported_unverified')),
  note         text,
  file_id      uuid references app.files,
  by_user      uuid not null default app.current_user_id() references app.profiles,
  at           timestamptz not null default now()
);
create index verifications_subject_idx on app.verifications (book_id, subject_id, at desc);

create table app.entry_acks (
  book_id   uuid not null,
  entry_id  uuid not null,
  member_id uuid not null,
  at        timestamptz not null default now(),
  primary key (entry_id, member_id),
  foreign key (book_id, entry_id)  references app.entries (book_id, id),
  foreign key (book_id, member_id) references app.book_members (book_id, id)
);

create table app.attachments (
  id           uuid primary key default uuidv7(),
  book_id      uuid not null references app.books,
  file_id      uuid not null references app.files,
  subject_kind text not null check (subject_kind in ('entry', 'valuation', 'loan', 'deal', 'round', 'issue', 'check', 'command')),
  subject_id   uuid not null,
  added_by     uuid not null default app.current_user_id() references app.profiles,
  created_at   timestamptz not null default now()
);
create index attachments_subject_idx on app.attachments (book_id, subject_id);

-- Someone else's entry: propose, then the author or an admin decides.
create table app.corrections (
  id             uuid primary key default uuidv7(),
  book_id        uuid not null references app.books,
  entry_id       uuid not null,
  action         text not null check (action in ('amend', 'archive', 'restore')),
  reason         text not null check (length(btrim(reason)) >= 3),
  replacement    jsonb,                                -- proposed command payload for an amend
  status         text not null default 'proposed' check (status in ('proposed', 'accepted', 'declined', 'withdrawn')),
  proposed_by    uuid not null default app.current_user_id() references app.profiles,
  proposed_at    timestamptz not null default now(),
  decided_by     uuid references app.profiles,
  decided_at     timestamptz,
  decision_note  text,
  command_id     uuid,                                 -- the command that applied it
  foreign key (book_id, entry_id)   references app.entries (book_id, id),
  foreign key (book_id, command_id) references app.commands (book_id, id),
  check (action <> 'amend' or replacement is not null)
);
create unique index corrections_open_idx on app.corrections (entry_id) where status = 'proposed';
create index corrections_book_idx on app.corrections (book_id, status);
```

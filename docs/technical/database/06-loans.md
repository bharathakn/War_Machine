# Database — Loans

[Database overview](00-overview.md) · [Data dictionary](17-data-dictionary.md)

Loan facts. The money itself is in the ledger. See [07 Loans](../07-loans.md).

| Table | One row is |
|---|---|
| `loans` | One loan and its current status |
| `loan_terms` | One version of the agreed terms. Permanent |
| `loan_funders` | One funder's principal and interest share. Permanent |
| `loan_events` | One fact the borrower may see. Permanent |
| `loan_waivers` | One waived due |
| `loan_reports` | One "I paid" from the borrower |
| `loan_acks` | One borrower response |
| `agreements` | The exact agreement text and its acceptance |
| `agreement_codes` | A short-lived code hash |

---

## `db/migrations/07_loans.sql`

```sql
-- file: 07_loans.sql
create table app.loans (
  id                uuid primary key default uuidv7(),
  book_id           uuid not null references app.books,   -- a partnership, or a personal book for a personal loan
  section_id        uuid not null,                        -- a section of type 'loans'
  borrower_party_id uuid not null,
  manager_member_id uuid not null,                        -- "the lending partner"
  principal_minor   bigint not null check (principal_minor > 0),  -- original amount lent
  disbursed_on      date not null,
  status            text not null default 'active' check (status in ('active', 'principal_only', 'closed', 'defaulted')),
  closed_on         date,
  next_due_on       date,                                 -- cache for reminders; rebuilt from terms and events
  reminders_on      boolean not null default false,
  reminder_days     smallint not null default 3 check (reminder_days between 1 and 30),
  pay_to            jsonb,                                -- copy of the chosen payment method
  private_note      text,                                 -- never shown to the borrower
  created_by        uuid not null default app.current_user_id() references app.profiles,
  created_at        timestamptz not null default now(),
  unique (book_id, id),
  foreign key (book_id, section_id)        references app.sections (book_id, id),
  foreign key (book_id, borrower_party_id) references app.parties (book_id, id),
  foreign key (book_id, manager_member_id) references app.book_members (book_id, id)
);
create index loans_book_idx     on app.loans (book_id, status);
create index loans_borrower_idx on app.loans (borrower_party_id);
create index loans_due_idx      on app.loans (next_due_on) where status in ('active', 'principal_only');

-- Terms are versioned and permanent. A change is a new version (and a new agreement).
create table app.loan_terms (
  loan_id             uuid not null,
  version             smallint not null check (version >= 1),
  book_id             uuid not null,
  effective_on        date not null,
  base_principal_minor bigint not null check (base_principal_minor > 0),  -- outstanding when this version starts
  interest_basis      text not null check (interest_basis in ('none', 'percent_month', 'percent_year', 'fixed_total', 'fixed_month')),
  rate_ppm            integer check (rate_ppm between 0 and 1000000),     -- parts per million: 2% = 20000
  fixed_interest_minor bigint check (fixed_interest_minor >= 0),
  style               text not null check (style in ('free_form', 'monthly_interest', 'emi', 'lump_sum')),
  emi_method          text check (emi_method in ('flat', 'reducing')),
  term_months         smallint check (term_months between 1 and 600),
  due_on              date,
  agreement_required  boolean not null default true,
  created_by          uuid not null default app.current_user_id() references app.profiles,
  created_at          timestamptz not null default now(),
  primary key (loan_id, version),
  foreign key (book_id, loan_id) references app.loans (book_id, id),
  check ((interest_basis in ('percent_month', 'percent_year')) = (rate_ppm is not null)),
  check ((interest_basis in ('fixed_total', 'fixed_month')) = (fixed_interest_minor is not null)),
  check ((style = 'emi') = (emi_method is not null)),
  check (style <> 'emi' or term_months is not null),
  check (emi_method is distinct from 'reducing' or interest_basis in ('none', 'percent_month', 'percent_year')),
  check (due_on is null or due_on >= effective_on)
);

-- Every loan has exactly one "self" row (the lending book), plus any co-funders.
create table app.loan_funders (
  id                  uuid primary key default uuidv7(),
  book_id             uuid not null,
  loan_id             uuid not null,
  is_self             boolean not null,
  party_id            uuid,
  member_id           uuid,                               -- a member funding personally
  principal_minor     bigint not null check (principal_minor >= 0),
  interest_share_ppm  integer not null check (interest_share_ppm between 0 and 1000000),
  route               text not null default 'through_lender' check (route in ('through_lender', 'direct')),
  position            smallint not null,                  -- fixed order for rounding
  unique (book_id, id),
  unique (loan_id, position),
  foreign key (book_id, loan_id)   references app.loans (book_id, id),
  foreign key (book_id, party_id)  references app.parties (book_id, id),
  foreign key (book_id, member_id) references app.book_members (book_id, id),
  check (case when is_self then num_nonnulls(party_id, member_id) = 0 else num_nonnulls(party_id, member_id) = 1 end)
);
create unique index loan_funders_self_idx on app.loan_funders (loan_id) where is_self;
create index loan_funders_party_idx on app.loan_funders (party_id) where party_id is not null;

-- The facts a borrower may see. They never expose the lender's accounts or purposes.
create table app.loan_events (
  id              uuid primary key default uuidv7(),
  book_id         uuid not null,
  loan_id         uuid not null,
  kind            text not null check (kind in ('opening', 'disbursed', 'payment', 'write_off', 'default', 'recovery',
                    'closed', 'still_owed', 'reopened', 'funder_paid', 'manager_changed', 'terms_changed', 'reversal')),
  occurred_on     date not null,
  principal_minor bigint not null default 0,
  interest_minor  bigint not null default 0,
  entry_id        uuid,
  report_id       uuid,
  reverses_id     uuid,
  public_note     text check (length(public_note) <= 500),  -- visible to the borrower
  recorded_by     uuid not null default app.current_user_id() references app.profiles,
  recorded_at     timestamptz not null default now(),
  unique (book_id, id),
  unique (book_id, reverses_id),
  foreign key (book_id, loan_id)     references app.loans (book_id, id),
  foreign key (book_id, entry_id)    references app.entries (book_id, id),
  foreign key (book_id, reverses_id) references app.loan_events (book_id, id),
  check ((kind = 'reversal') = (reverses_id is not null)),
  check (kind = 'reversal' or (principal_minor >= 0 and interest_minor >= 0))
);
create index loan_events_loan_idx on app.loan_events (loan_id, occurred_on, recorded_at);

-- "Waive this due": stops a missed scheduled amount from showing as overdue.
create table app.loan_waivers (
  id         uuid primary key default uuidv7(),
  book_id    uuid not null,
  loan_id    uuid not null,
  due_on     date not null,
  component  text not null check (component in ('principal_schedule', 'interest')),
  reason     text,
  by_user    uuid not null default app.current_user_id() references app.profiles,
  at         timestamptz not null default now(),
  unique (loan_id, due_on, component),
  foreign key (book_id, loan_id) references app.loans (book_id, id)
);

-- A borrower's "I paid". Counts for nothing until the lender confirms.
create table app.loan_reports (
  id              uuid primary key default uuidv7(),
  book_id         uuid not null,
  loan_id         uuid not null,
  reported_by     uuid not null references app.profiles,
  paid_on         date not null,
  amount_minor    bigint not null check (amount_minor > 0),
  principal_minor bigint check (principal_minor >= 0),    -- borrower's view of the split, if given
  interest_minor  bigint check (interest_minor >= 0),
  proof_file_id   uuid references app.files,
  note            text check (length(note) <= 500),
  status          text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected', 'withdrawn')),
  decided_by      uuid references app.profiles,
  decided_at      timestamptz,
  decision_note   text,
  created_at      timestamptz not null default now(),
  unique (book_id, id),
  foreign key (book_id, loan_id) references app.loans (book_id, id),
  check (decided_by is null or decided_by <> reported_by),
  check (principal_minor is null or interest_minor is null or principal_minor + interest_minor = amount_minor)
);
create index loan_reports_loan_idx on app.loan_reports (loan_id, status);
alter table app.loan_events add foreign key (book_id, report_id) references app.loan_reports (book_id, id);

create table app.loan_acks (
  id            uuid primary key default uuidv7(),
  book_id       uuid not null,
  loan_id       uuid not null,
  event_id      uuid,
  user_id       uuid not null references app.profiles,
  kind          text not null check (kind in ('acknowledged', 'disputed', 'balance_confirmed')),
  balance_minor bigint,
  note          text check (length(note) <= 500),
  at            timestamptz not null default now(),
  foreign key (book_id, loan_id)  references app.loans (book_id, id),
  foreign key (book_id, event_id) references app.loan_events (book_id, id)
);
create index loan_acks_loan_idx on app.loan_acks (loan_id);

create table app.agreements (
  id             uuid primary key default uuidv7(),
  book_id        uuid not null,
  loan_id        uuid not null,
  terms_version  smallint not null,
  template       text not null,                           -- template name and version
  body           text not null,                           -- the exact wording shown
  body_sha256    bytea not null,
  status         text not null default 'sent' check (status in ('sent', 'accepted', 'declined', 'superseded')),
  created_by     uuid not null default app.current_user_id() references app.profiles,
  created_at     timestamptz not null default now(),
  accepted_by    uuid references app.profiles,
  accepted_at    timestamptz,
  accepted_email text,
  method         text,                                    -- 'email_code'
  pdf_file_id    uuid references app.files,
  unique (book_id, id),
  foreign key (book_id, loan_id) references app.loans (book_id, id),
  foreign key (loan_id, terms_version) references app.loan_terms (loan_id, version),
  check (status <> 'accepted' or num_nonnulls(accepted_by, accepted_at, accepted_email, method) = 4)
);
create index agreements_loan_idx on app.agreements (loan_id);

create table app.agreement_codes (
  agreement_id uuid not null references app.agreements,
  user_id      uuid not null references app.profiles,
  code_hmac    bytea not null,                            -- never the code itself
  expires_at   timestamptz not null,
  attempts     smallint not null default 0,
  created_at   timestamptz not null default now(),
  primary key (agreement_id, user_id)
);

alter table app.entry_lines
  add foreign key (book_id, loan_id)   references app.loans (book_id, id),
  add foreign key (book_id, funder_id) references app.loan_funders (book_id, id);
```

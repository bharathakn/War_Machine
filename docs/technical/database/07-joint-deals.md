# Database — Joint Deals

[Database overview](00-overview.md) · [Data dictionary](17-data-dictionary.md)

IPO partnerships and similar. See [08 Joint deals](../08-joint-deals.md).

| Table | One row is |
|---|---|
| `deals` | One partnership between sides, as seen by one book |
| `deal_sides` | One side, treated as one unit |
| `application_accounts` | A reusable account used to apply |
| `deal_accounts` | That account's use in one deal |
| `deal_rounds` | One IPO |
| `deal_round_sides` | The ratio frozen for that IPO |
| `deal_applications` | One application |
| `deal_results` | Allotted, not allotted or cancelled |
| `deal_proceeds` | A sale or a round charge, and who collected it |
| `deal_transfers` | Money moved between sides |
| `deal_outcomes` | Each side's final share and balance |
| `deal_acks` | Another side's response |

---

## `db/migrations/08_deals.sql`

```sql
-- file: 08_deals.sql
create table app.deals (
  id             uuid primary key default uuidv7(),
  book_id        uuid not null references app.books,
  section_id     uuid not null,                           -- a section of type 'deal'
  name           text not null,
  status         text not null default 'active' check (status in ('active', 'closed')),
  mirror_of_side uuid,                                    -- set when this is another host's deal, copied into our book
  created_by     uuid not null default app.current_user_id() references app.profiles,
  created_at     timestamptz not null default now(),
  unique (book_id, id),
  foreign key (book_id, section_id) references app.sections (book_id, id)
);

-- A side is one unit: this book, a person, or another group.
create table app.deal_sides (
  id          uuid primary key default uuidv7(),
  book_id     uuid not null,
  deal_id     uuid not null,
  is_self     boolean not null,
  name        text not null,
  party_id    uuid,
  share_ppm   integer not null check (share_ppm between 0 and 1000000),   -- default for new rounds
  position    smallint not null,
  archived_at timestamptz,
  unique (book_id, id),
  unique (book_id, deal_id, id),
  unique (deal_id, position),
  foreign key (book_id, deal_id)  references app.deals (book_id, id),
  foreign key (book_id, party_id) references app.parties (book_id, id),
  check (is_self = (party_id is null))
);
create unique index deal_sides_self_idx on app.deal_sides (deal_id) where is_self;
create index deal_sides_party_idx on app.deal_sides (party_id) where party_id is not null;
alter table app.deals add foreign key (mirror_of_side) references app.deal_sides (id);

-- Reusable between deals. No PAN and no full account numbers are ever stored.
create table app.application_accounts (
  id              uuid primary key default uuidv7(),
  book_id         uuid not null references app.books,
  label           text not null,
  holder_name     text not null,
  holder_party_id uuid,                                   -- third-party holders receive nothing
  operator_name   text,
  institution     text,
  archived_at     timestamptz,
  created_at      timestamptz not null default now(),
  unique (book_id, id),
  foreign key (book_id, holder_party_id) references app.parties (book_id, id)
);

create table app.deal_accounts (
  id                  uuid primary key default uuidv7(),
  book_id             uuid not null,
  deal_id             uuid not null,
  account_id          uuid not null,
  responsible_side_id uuid not null,
  archived_at         timestamptz,
  unique (book_id, deal_id, id),
  unique (deal_id, account_id),
  foreign key (book_id, deal_id)    references app.deals (book_id, id),
  foreign key (book_id, account_id) references app.application_accounts (book_id, id),
  foreign key (book_id, deal_id, responsible_side_id) references app.deal_sides (book_id, deal_id, id)
);

create table app.deal_rounds (
  id           uuid primary key default uuidv7(),
  book_id      uuid not null,
  deal_id      uuid not null,
  name         text not null,                             -- the IPO
  opened_on    date not null,
  status       text not null default 'open' check (status in ('open', 'finalised', 'settled', 'cancelled')),
  finalised_on date,
  created_by   uuid not null default app.current_user_id() references app.profiles,
  created_at   timestamptz not null default now(),
  unique (book_id, id),
  unique (book_id, deal_id, id),
  foreign key (book_id, deal_id) references app.deals (book_id, id)
);

-- The ratio is copied when the round starts, so a later change cannot rewrite old rounds.
create table app.deal_round_sides (
  round_id  uuid not null,
  side_id   uuid not null,
  book_id   uuid not null,
  deal_id   uuid not null,
  share_ppm integer not null check (share_ppm between 0 and 1000000),
  primary key (round_id, side_id),
  foreign key (book_id, deal_id, round_id) references app.deal_rounds (book_id, deal_id, id),
  foreign key (book_id, deal_id, side_id)  references app.deal_sides (book_id, deal_id, id)
);

create table app.deal_applications (
  id              uuid primary key default uuidv7(),
  book_id         uuid not null,
  deal_id         uuid not null,
  round_id        uuid not null,
  deal_account_id uuid not null,
  applying_side_id uuid not null,                         -- whoever's bank is blocked
  funded_by       jsonb not null,                         -- {side_id: minor units}; never changes the profit share
  amount_minor    bigint not null check (amount_minor > 0),
  applied_on      date not null,
  entry_id        uuid,                                   -- only when blocked from this book's money
  reverses_id     uuid,
  created_by      uuid not null default app.current_user_id() references app.profiles,
  created_at      timestamptz not null default now(),
  unique (book_id, id),
  unique (book_id, reverses_id),
  foreign key (book_id, deal_id, round_id)         references app.deal_rounds (book_id, deal_id, id),
  foreign key (book_id, deal_id, deal_account_id)  references app.deal_accounts (book_id, deal_id, id),
  foreign key (book_id, deal_id, applying_side_id) references app.deal_sides (book_id, deal_id, id),
  foreign key (book_id, entry_id)    references app.entries (book_id, id),
  foreign key (book_id, reverses_id) references app.deal_applications (book_id, id)
);
create index deal_applications_round_idx on app.deal_applications (round_id);

create table app.deal_results (
  id             uuid primary key default uuidv7(),
  book_id        uuid not null,
  application_id uuid not null,
  outcome        text not null check (outcome in ('not_allotted', 'allotted', 'cancelled')),
  result_on      date not null,
  shares         numeric(20, 4),
  cost_minor     bigint not null default 0 check (cost_minor >= 0),
  entry_id       uuid,
  reverses_id    uuid,
  created_by     uuid not null default app.current_user_id() references app.profiles,
  created_at     timestamptz not null default now(),
  unique (book_id, id),
  unique (book_id, reverses_id),
  foreign key (book_id, application_id) references app.deal_applications (book_id, id),
  foreign key (book_id, entry_id)       references app.entries (book_id, id),
  foreign key (book_id, reverses_id)    references app.deal_results (book_id, id),
  check ((outcome = 'allotted') = (shares is not null and shares > 0))
);
create index deal_results_application_idx on app.deal_results (application_id);

create table app.deal_proceeds (
  id               uuid primary key default uuidv7(),
  book_id          uuid not null,
  deal_id          uuid not null,
  round_id         uuid not null,
  application_id   uuid,                                  -- null for a charge on the whole round
  kind             text not null check (kind in ('sale', 'charge')),
  collected_by_side_id uuid not null,                     -- who received or paid the money
  occurred_on      date not null,
  shares           numeric(20, 4) not null default 0,
  proceeds_minor   bigint not null default 0 check (proceeds_minor >= 0),
  charges_minor    bigint not null default 0 check (charges_minor >= 0),
  cost_minor       bigint not null default 0 check (cost_minor >= 0),
  entry_id         uuid,
  reverses_id      uuid,
  created_by       uuid not null default app.current_user_id() references app.profiles,
  created_at       timestamptz not null default now(),
  unique (book_id, id),
  unique (book_id, reverses_id),
  foreign key (book_id, deal_id, round_id) references app.deal_rounds (book_id, deal_id, id),
  foreign key (book_id, deal_id, collected_by_side_id) references app.deal_sides (book_id, deal_id, id),
  foreign key (book_id, application_id) references app.deal_applications (book_id, id),
  foreign key (book_id, entry_id)       references app.entries (book_id, id),
  foreign key (book_id, reverses_id)    references app.deal_proceeds (book_id, id),
  check (kind <> 'sale' or (application_id is not null and shares > 0)),
  check (kind <> 'charge' or (charges_minor > 0 and proceeds_minor = 0 and cost_minor = 0))
);
create index deal_proceeds_round_idx on app.deal_proceeds (round_id);

create table app.deal_transfers (
  id           uuid primary key default uuidv7(),
  book_id      uuid not null,
  deal_id      uuid not null,
  round_id     uuid,
  from_side_id uuid not null,
  to_side_id   uuid not null,
  kind         text not null check (kind in ('hold', 'return', 'settlement')),
  amount_minor bigint not null check (amount_minor > 0),
  moved_on     date not null,
  reference    text,
  entry_id     uuid,
  reverses_id  uuid,
  created_by   uuid not null default app.current_user_id() references app.profiles,
  created_at   timestamptz not null default now(),
  unique (book_id, id),
  unique (book_id, reverses_id),
  foreign key (book_id, deal_id)               references app.deals (book_id, id),
  foreign key (book_id, deal_id, round_id)     references app.deal_rounds (book_id, deal_id, id),
  foreign key (book_id, deal_id, from_side_id) references app.deal_sides (book_id, deal_id, id),
  foreign key (book_id, deal_id, to_side_id)   references app.deal_sides (book_id, deal_id, id),
  foreign key (book_id, entry_id)    references app.entries (book_id, id),
  foreign key (book_id, reverses_id) references app.deal_transfers (book_id, id),
  check (from_side_id <> to_side_id)
);
create index deal_transfers_deal_idx on app.deal_transfers (deal_id);

-- The saved result of finalising a round. A correction makes a higher revision.
create table app.deal_outcomes (
  round_id        uuid not null,
  revision        smallint not null,
  side_id         uuid not null,
  book_id         uuid not null,
  deal_id         uuid not null,
  share_ppm       integer not null,
  share_minor     bigint not null,                        -- this side's profit or loss
  collected_minor bigint not null,                        -- result already sitting with this side
  balance_minor   bigint not null,                        -- share - collected: + receives, - pays
  entry_id        uuid,
  created_at      timestamptz not null default now(),
  primary key (round_id, revision, side_id),
  foreign key (book_id, deal_id, round_id) references app.deal_rounds (book_id, deal_id, id),
  foreign key (book_id, deal_id, side_id)  references app.deal_sides (book_id, deal_id, id),
  foreign key (book_id, entry_id) references app.entries (book_id, id),
  check (balance_minor = share_minor - collected_minor)
);

create table app.deal_acks (
  id      uuid primary key default uuidv7(),
  book_id uuid not null,
  deal_id uuid not null,
  subject_id uuid not null,                               -- a transfer, round or sale
  user_id uuid not null references app.profiles,
  kind    text not null check (kind in ('acknowledged', 'disputed')),
  note    text check (length(note) <= 500),
  at      timestamptz not null default now(),
  foreign key (book_id, deal_id) references app.deals (book_id, id)
);

alter table app.entry_lines
  add foreign key (book_id, deal_id)        references app.deals (book_id, id),
  add foreign key (book_id, side_id)        references app.deal_sides (book_id, id),
  add foreign key (book_id, round_id)       references app.deal_rounds (book_id, id),
  add foreign key (book_id, application_id) references app.deal_applications (book_id, id);
```

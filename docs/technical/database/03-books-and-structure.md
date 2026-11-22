# Database — Books, Members and Structure

[Database overview](00-overview.md) · [Data dictionary](17-data-dictionary.md)

A book is a personal space or a partnership. A new one contains only its creator's membership.

| Table | One row is |
|---|---|
| `books` | A personal space or partnership, with its settings |
| `book_members` | One person's permanent membership id in one book |
| `parties` | Someone named in a book: borrower, co-investor, side, holder |
| `invitations` | An offer of a role |
| `real_accounts` | A whole physical account, private to whoever registered it |
| `headings` | A user's group of sections |
| `sections` | Something users track. All user-created |
| `purposes` | A label on cash, such as IPO reserve |
| `spending_categories` | A user's spending category |
| `files` | A stored object's metadata |

Every child has `unique (book_id, id)`. References use `(book_id, x_id)`, so a cross-book link is impossible.

---

## `db/migrations/04_books.sql`

```sql
-- file: 04_books.sql
-- A "book" is one independent set of records: a person's personal space OR a partnership.
create table app.books (
  id                  uuid primary key default uuidv7(),
  kind                text not null check (kind in ('personal', 'partnership')),
  name                text not null check (length(btrim(name)) between 1 and 80),
  currency            text not null references app.currencies,   -- cannot be changed
  time_zone           text not null default 'Asia/Kolkata',      -- decides what "today" means
  owner_user_id       uuid references app.profiles,              -- personal books only
  start_date          date,                                      -- chosen by users, never assumed
  approval_wait_days  smallint not null default 7 check (approval_wait_days between 3 and 60),
  default_split_method text check (default_split_method in ('equal', 'contribution', 'time_amount', 'units', 'custom')),
  deal_money_counts_as_contribution boolean not null default false,
  stale_value_days    smallint not null default 7 check (stale_value_days between 1 and 90),
  setup_done_at       timestamptz,
  ledger_seq          bigint not null default 0,                 -- one counter orders every money event
  archived_at         timestamptz,
  created_by          uuid not null references app.profiles,
  created_at          timestamptz not null default now(),
  check ((kind = 'personal') = (owner_user_id is not null))
);
create unique index books_one_personal_idx on app.books (owner_user_id) where kind = 'personal';

-- member id, not user id, is what the ledger points to. It is never deleted.
create table app.book_members (
  id         uuid primary key default uuidv7(),
  book_id    uuid not null references app.books,
  user_id    uuid not null references app.profiles,
  role       text not null check (role in ('admin', 'member', 'viewer')),
  status     text not null default 'active' check (status in ('active', 'removed')),
  joined_at  timestamptz not null default now(),
  ended_at   timestamptz,
  unique (book_id, id),
  unique (book_id, user_id)
);
create index book_members_user_idx on app.book_members (user_id) where status = 'active';

-- Anyone named in a book who is not acting as a member: borrower, co-investor, deal side, account holder.
create table app.parties (
  id             uuid primary key default uuidv7(),
  book_id        uuid not null references app.books,
  display_name   text not null check (length(btrim(display_name)) between 1 and 80),
  phone_e164     text,                                 -- private note of this book, never used for access
  email          text,
  linked_user_id uuid references app.profiles,         -- set only when an invitation is accepted
  linked_book_id uuid references app.books,            -- where the linked person wants mirror drafts
  linked_at      timestamptz,
  archived_at    timestamptz,
  created_by     uuid not null default app.current_user_id() references app.profiles,
  created_at     timestamptz not null default now(),
  unique (book_id, id)
);
create index parties_book_idx on app.parties (book_id);
create index parties_user_idx on app.parties (linked_user_id) where linked_user_id is not null;

create table app.invitations (
  id              uuid primary key default uuidv7(),
  book_id         uuid not null references app.books,
  kind            text not null check (kind in ('member', 'viewer', 'borrower', 'co_investor', 'deal_side')),
  party_id        uuid,                                -- required for the three non-member kinds
  invited_user_id uuid references app.profiles,        -- found through search
  invited_email   text check (invited_email = lower(invited_email)),
  token_hash      bytea,                               -- SHA-256; the link itself is never stored
  status          text not null default 'pending'
    check (status in ('pending', 'claimed', 'accepted', 'declined', 'revoked', 'expired')),
  claimed_by      uuid references app.profiles,        -- open link: waits for the inviter's confirmation
  created_by      uuid not null default app.current_user_id() references app.profiles,
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null default now() + interval '7 days',
  decided_at      timestamptz,
  foreign key (book_id, party_id) references app.parties (book_id, id),
  check ((kind in ('member', 'viewer')) = (party_id is null)),
  check (num_nonnulls(invited_user_id, invited_email, token_hash) >= 1)
);
create unique index invitations_token_idx on app.invitations (token_hash) where token_hash is not null;
create index invitations_book_idx  on app.invitations (book_id, status);
create index invitations_user_idx  on app.invitations (invited_user_id) where status = 'pending';
create index invitations_email_idx on app.invitations (invited_email) where status = 'pending';

-- The whole physical account. Only its registrant can read it, because it may
-- also hold personal money or money of another partnership.
create table app.real_accounts (
  id               uuid primary key default uuidv7(),
  registered_by    uuid not null default app.current_user_id() references app.profiles,
  label            text not null,
  institution      text,
  holder_name      text not null,
  last4            text check (last4 ~ '^[0-9A-Za-z]{2,4}$'),   -- never a full account number
  currency         text not null references app.currencies,
  untracked_other_money boolean not null default false,        -- it also holds money not tracked here
  archived_at      timestamptz,
  created_at       timestamptz not null default now()
);
create index real_accounts_user_idx on app.real_accounts (registered_by);

create table app.headings (
  id          uuid primary key default uuidv7(),
  book_id     uuid not null references app.books,
  name        text not null check (length(btrim(name)) between 1 and 60),
  sort_order  integer not null default 0,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  unique (book_id, id)
);

create table app.sections (
  id                 uuid primary key default uuidv7(),
  book_id            uuid not null references app.books,
  heading_id         uuid,
  type               text not null references app.section_types,  -- cannot be changed
  name               text not null check (length(btrim(name)) between 1 and 80),
  currency           text not null references app.currencies,     -- cannot be changed
  real_account_id    uuid references app.real_accounts,           -- links this book's portion to the whole account
  institution        text,                                        -- always typed by users
  holder_name        text,
  operator_member_id uuid,
  operator_name      text,                                        -- when the operator is not a member
  quantity_unit      text,                                        -- grams, pieces
  target_minor       bigint check (target_minor >= 0),
  notes              text check (length(notes) <= 1000),
  sort_order         integer not null default 0,
  archived_at        timestamptz,
  created_by         uuid not null default app.current_user_id() references app.profiles,
  created_at         timestamptz not null default now(),
  unique (book_id, id),
  foreign key (book_id, heading_id) references app.headings (book_id, id),
  foreign key (book_id, operator_member_id) references app.book_members (book_id, id)
);
create index sections_book_idx on app.sections (book_id, heading_id);
create index sections_real_account_idx on app.sections (real_account_id) where real_account_id is not null;

create table app.purposes (
  id           uuid primary key default uuidv7(),
  book_id      uuid not null references app.books,
  kind         text not null default 'user' check (kind in ('user', 'held')),
  name         text not null,
  held_key     text,                                   -- system labels, e.g. deal:<id>:side:<id>
  target_minor bigint check (target_minor >= 0),
  archived_at  timestamptz,
  created_at   timestamptz not null default now(),
  unique (book_id, id),
  unique (book_id, held_key),
  check ((kind = 'held') = (held_key is not null))
);
create unique index purposes_name_idx on app.purposes (book_id, lower(name)) where kind = 'user' and archived_at is null;

create table app.spending_categories (
  id          uuid primary key default uuidv7(),
  book_id     uuid not null references app.books,
  name        text not null,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  unique (book_id, id)
);
create index spending_categories_book_idx on app.spending_categories (book_id);

create table app.files (
  id          uuid primary key default uuidv7(),
  book_id     uuid references app.books,               -- null = belongs to a person
  owner_id    uuid not null default app.current_user_id() references app.profiles,
  purpose     text not null check (purpose in ('avatar', 'payment_qr', 'attachment', 'payment_proof', 'agreement', 'import', 'statement')),
  object_key  text not null unique,                    -- random; never contains names
  mime        text not null check (mime in ('image/webp', 'application/pdf', 'text/csv',
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')),
  bytes       integer not null check (bytes between 1 and 3145728),   -- 3 MB
  sha256      bytea not null,
  archived_at timestamptz,
  created_at  timestamptz not null default now()
);
create index files_book_idx  on app.files (book_id);
create index files_owner_idx on app.files (owner_id);

alter table app.profiles        add foreign key (avatar_file_id) references app.files;
alter table app.payment_methods add foreign key (qr_file_id)     references app.files;
```

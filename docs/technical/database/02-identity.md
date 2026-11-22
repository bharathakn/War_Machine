# Database — People

[Database overview](00-overview.md) · [Data dictionary](17-data-dictionary.md)

Everything that belongs to a person rather than a book.

| Table | One row is |
|---|---|
| `profiles` | A person. Survives account deletion with the name only |
| `user_preferences` | Their defaults |
| `notification_preferences` | One event and channel choice |
| `payment_methods` | A saved UPI ID or QR |
| `consents` | A permanent record of something they agreed to or withdrew |

---

## `db/migrations/03_identity.sql`

```sql
-- file: 03_identity.sql
-- user_id equals auth.users.id. There is deliberately no foreign key:
-- the sign-in row is deleted with the account, while the name on shared records stays.
create table app.profiles (
  user_id           uuid primary key,
  username          text not null unique check (username ~ '^[a-z0-9_]{3,30}$'),
  full_name         text not null check (length(btrim(full_name)) between 2 and 80),
  email             text,                              -- copy of the VERIFIED sign-in email
  phone_e164        text check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),  -- never verified, never labelled
  city              text check (length(city) <= 80),
  bio               text check (length(bio) <= 280),
  avatar_file_id    uuid,                              -- null = initials avatar
  email_visibility  text not null default 'connections' check (email_visibility in ('everyone', 'connections', 'only_me')),
  phone_visibility  text not null default 'connections' check (phone_visibility in ('everyone', 'connections', 'only_me')),
  city_visibility   text not null default 'everyone'    check (city_visibility  in ('everyone', 'connections', 'only_me')),
  bio_visibility    text not null default 'everyone'    check (bio_visibility   in ('everyone', 'connections', 'only_me')),
  name_searchable   boolean not null default false,    -- the "Public profile" switch
  trust_visible     boolean not null default false,
  status            text not null default 'active' check (status in ('active', 'deletion_pending', 'deleted')),
  delete_after      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (status = 'deleted' or (email is not null and phone_e164 is not null)),
  check ((status = 'deleted') = starts_with(username, 'deleted_'))   -- reserved, so deletion can't be blocked
);
create unique index profiles_email_idx on app.profiles (lower(email)) where email is not null;
create index profiles_phone_idx on app.profiles (phone_e164);           -- NOT unique: numbers are unverified
create index profiles_name_idx  on app.profiles (lower(full_name) text_pattern_ops) where name_searchable;

create table app.user_preferences (
  user_id               uuid primary key references app.profiles,
  theme                 text not null default 'system' check (theme in ('system', 'light', 'dark')),
  number_format         text not null default 'indian' check (number_format in ('indian', 'international')),
  time_zone             text not null default 'Asia/Kolkata',
  default_interest_basis text not null default 'percent_month'
    check (default_interest_basis in ('none', 'percent_month', 'percent_year', 'fixed_total', 'fixed_month')),
  default_rate_ppm      integer check (default_rate_ppm between 0 and 1000000),   -- 2% = 20000
  updated_at            timestamptz not null default now()
);

create table app.notification_preferences (
  user_id uuid not null references app.profiles,
  kind    text not null,
  channel text not null check (channel in ('in_app', 'email', 'push')),
  enabled boolean not null,
  primary key (user_id, kind, channel)                 -- a missing row means "use the default"
);

create table app.payment_methods (
  id          uuid primary key default uuidv7(),
  user_id     uuid not null references app.profiles,
  label       text not null check (length(label) between 1 and 40),
  upi_id      text check (upi_id ~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z0-9.-]{2,64}$'),
  qr_file_id  uuid,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  check (upi_id is not null or qr_file_id is not null)
);
create index payment_methods_user_idx on app.payment_methods (user_id);

-- Append-only proof of what a person agreed to, and which wording.
create table app.consents (
  id         uuid primary key default uuidv7(),
  user_id    uuid not null references app.profiles,
  document   text not null check (document in ('privacy', 'terms', 'age_18', 'ai_processing')),
  version    text not null,
  granted    boolean not null,
  at         timestamptz not null default now()
);
create index consents_user_idx on app.consents (user_id, document, at desc);
```

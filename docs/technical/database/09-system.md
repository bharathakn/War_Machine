# Database — Messages, Limits and System Records

[Database overview](00-overview.md) · [Data dictionary](17-data-dictionary.md)

Supporting records.

| Table | One row is |
|---|---|
| `notifications` | One bell item |
| `outbox` | One email or push waiting to send |
| `push_subscriptions` | One browser |
| `ai_sessions` | Unfinished assistant questions, 24 hours |
| `service_usage` | A day's email or AI use |
| `rate_counters` | A rate-limit window |
| `job_runs` | One scheduled run |
| `error_events` | One scrubbed error |
| `operator_access` | One logged operator access |
| `audit_events` | One change, hash-chained |

---

## `db/migrations/10_system.sql`

```sql
-- file: 10_system.sql
create table app.notifications (
  id         uuid primary key default uuidv7(),
  user_id    uuid not null references app.profiles,
  book_id    uuid references app.books,
  kind       text not null,
  params     jsonb not null default '{}',                 -- ids and amounts; wording comes from code
  url        text not null check (url ~ '^/([^/]|$)'),    -- inside this website only
  dedupe_key text,
  created_at timestamptz not null default now(),
  read_at    timestamptz,
  unique (user_id, dedupe_key)
);
create index notifications_user_idx on app.notifications (user_id, created_at desc);

-- Written in the same transaction as the event, so a message is neither lost nor sent for a failed action.
create table app.outbox (
  id              uuid primary key default uuidv7(),
  notification_id uuid references app.notifications on delete cascade,
  channel         text not null check (channel in ('email', 'push')),
  priority        smallint not null default 2 check (priority between 0 and 3),
  status          text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'dead')),
  attempts        smallint not null default 0,
  next_at         timestamptz not null default now(),
  locked_until    timestamptz,
  last_error      text,
  created_at      timestamptz not null default now(),
  sent_at         timestamptz,
  unique (notification_id, channel)
);
create index outbox_due_idx on app.outbox (priority, next_at) where status in ('pending', 'sending');

create table app.push_subscriptions (
  id         uuid primary key default uuidv7(),
  user_id    uuid not null references app.profiles,
  session_id uuid,
  endpoint   text not null unique check (endpoint ~ '^https://'),
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on app.push_subscriptions (user_id);

-- Guided questions between messages. Holds field values, never a chat history.
create table app.ai_sessions (
  id         uuid primary key default uuidv7(),
  user_id    uuid not null references app.profiles,
  book_id    uuid not null references app.books,
  state      jsonb not null,
  expires_at timestamptz not null default now() + interval '24 hours',
  updated_at timestamptz not null default now()
);

-- Daily totals for email and AI, per person and for the whole site.
create table app.service_usage (
  day     date not null,
  service text not null,
  scope   text not null,                                  -- 'all' or a user id
  used    bigint not null default 0,
  primary key (day, service, scope)
);

create table app.rate_counters (
  key          text not null,                             -- HMAC of user or IP + action
  window_start timestamptz not null,
  hits         integer not null default 0,
  primary key (key, window_start)
);

create table app.job_runs (
  id          uuid primary key default uuidv7(),
  job         text not null,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  status      text not null default 'running' check (status in ('running', 'ok', 'failed')),
  details     jsonb
);

create table app.error_events (
  id         uuid primary key default uuidv7(),
  at         timestamptz not null default now(),
  request_id text,
  route      text,
  code       text,
  message    text check (length(message) <= 500)          -- scrubbed: no money, names or payloads
);

create table app.operator_access (
  id       uuid primary key default uuidv7(),
  at       timestamptz not null default now(),
  operator text not null,
  action   text not null,
  scope    text not null,
  reason   text not null check (length(btrim(reason)) >= 10)
);

-- Who changed what, when and why. Hash-chained, so silent editing is detectable.
create table app.audit_events (
  id         bigint generated always as identity primary key,
  scope      text not null check (scope in ('book', 'person')),  -- without this, a book with a chosen id could read a person's chain
  chain_id   uuid not null,                               -- the book, or the person
  at         timestamptz not null default clock_timestamp(),
  actor_id   uuid,
  actor_role text not null,
  table_name text not null,
  record_id  text,
  action     text not null,
  changed    jsonb not null,                              -- {column: {from, to}}; private columns are masked
  reason     text,
  request_id text,
  prev_hash  bytea,
  hash       bytea not null
);
create index audit_events_chain_idx on app.audit_events (scope, chain_id, id desc);
```

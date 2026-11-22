# Database — Commands, Approvals and Issues

[Database overview](00-overview.md) · [Data dictionary](17-data-dictionary.md)

The path every money action takes before it becomes an entry.

| Table | One row is |
|---|---|
| `commands` | One requested action: draft, preview, confirmation and retry key |
| `approvals` | One request for all members' agreement, bound to a preview |
| `approval_votes` | One member's answer, or an admin's override after no response |
| `issues` | One unresolved matter |

---

## `db/migrations/05_workflow.sql`

```sql
-- file: 05_workflow.sql
-- Every money action is a command: the draft, the preview, the confirmation and the retry key in one row.
create table app.commands (
  id               uuid primary key,                   -- made by the client, so a retry cannot post twice
  book_id          uuid not null references app.books,
  actor_id         uuid not null references app.profiles,
  type             text not null,                      -- see the command catalogue
  version          smallint not null default 1,
  payload          jsonb not null,                     -- validated input; money as decimal strings of minor units
  source           text not null check (source in ('form', 'ai', 'import', 'borrower_report', 'linked', 'correction')),
  source_key       text,                               -- stops the same linked or imported item appearing twice
  original_message text check (length(original_message) <= 2000),
  preview          jsonb,                              -- exactly what was shown
  preview_hash     text,
  status           text not null default 'draft'
    check (status in ('draft', 'needs_approval', 'posted', 'rejected', 'cancelled')),
  result           jsonb,
  created_at       timestamptz not null default now(),
  confirmed_by     uuid references app.profiles,
  confirmed_at     timestamptz,
  finished_at      timestamptz,
  unique (book_id, id),
  check (status in ('draft', 'cancelled') or (preview_hash is not null and confirmed_by is not null and confirmed_at is not null))
);
create index commands_queue_idx on app.commands (book_id, status, created_at desc);
create unique index commands_source_idx on app.commands (book_id, source_key) where source_key is not null;

create table app.approvals (
  id              uuid primary key default uuidv7(),
  book_id         uuid not null references app.books,
  command_id      uuid not null,
  action          text not null check (action in ('opening_contributions', 'opening_classify', 'contribution_change',
                    'withdrawal', 'payout', 'profit_split', 'locked_change', 'section_move', 'resolve_dispute')),
  touches_locked_period boolean not null default false,
  payload_hash    text not null,                       -- approvers approve exactly this preview
  status          text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  override_after  timestamptz not null,                -- creation + the waiting period at that moment
  reason          text,
  created_by      uuid not null references app.profiles,
  created_at      timestamptz not null default now(),
  decided_at      timestamptz,
  decision_note   text,
  unique (book_id, id),
  foreign key (book_id, command_id) references app.commands (book_id, id)
);
create unique index approvals_open_idx on app.approvals (command_id) where status in ('pending', 'approved');
create index approvals_book_idx on app.approvals (book_id, status);

-- The voters are fixed when the approval is created.
create table app.approval_votes (
  approval_id  uuid not null,
  book_id      uuid not null,
  member_id    uuid not null,
  decision     text not null default 'pending' check (decision in ('pending', 'approved', 'declined')),
  decided_by   uuid references app.profiles,
  on_behalf    boolean not null default false,         -- "approved by admin after no response"
  note         text,
  decided_at   timestamptz,
  last_reminded_at timestamptz,
  primary key (approval_id, member_id),
  foreign key (book_id, approval_id) references app.approvals (book_id, id),
  foreign key (book_id, member_id) references app.book_members (book_id, id),
  check (not on_behalf or decision = 'approved')
);
create index approval_votes_member_idx on app.approval_votes (member_id) where decision = 'pending';

create table app.issues (
  id             uuid primary key default uuidv7(),
  book_id        uuid not null references app.books,
  kind           text not null check (kind in ('missing', 'mismatch', 'estimated', 'disagreement', 'negative_balance',
                   'stale_value', 'overdue', 'setup', 'payment_disputed', 'other')),
  subject_kind   text,
  subject_id     uuid,
  title          text not null,
  details        text,
  amount_minor   bigint,
  owner_member_id uuid,
  blocks_split   boolean not null default false,
  dedupe_key     text,
  status         text not null default 'open' check (status in ('open', 'resolved')),
  raised_by      uuid references app.profiles,         -- null = found by the system
  created_at     timestamptz not null default now(),
  resolved_by    uuid references app.profiles,
  resolved_at    timestamptz,
  resolution     text,
  resolution_approval_id uuid,
  unique (book_id, id),
  foreign key (book_id, owner_member_id) references app.book_members (book_id, id),
  foreign key (book_id, resolution_approval_id) references app.approvals (book_id, id),
  check (status = 'open' or (resolved_at is not null and resolution is not null))
);
create unique index issues_open_key_idx on app.issues (book_id, dedupe_key) where status = 'open' and dedupe_key is not null;
create index issues_book_idx on app.issues (book_id, status);
```

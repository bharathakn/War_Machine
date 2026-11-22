# Database — Audit Trail

[Database overview](00-overview.md) · [Data dictionary](17-data-dictionary.md)

Permanent tables are their own history. Changeable tables write here through one trigger.

- Private columns store only "changed".
- Each row's hash includes the previous row's hash for that book or person.
- `audit_broken()` returns the first broken link.

---

## `db/migrations/13_audit.sql`

```sql
-- file: 13_audit.sql
create function app.audit_hash(p app.audit_events) returns bytea
language sql stable set search_path = '' as $$
  select sha256(coalesce(p.prev_hash, ''::bytea) || convert_to(jsonb_build_array(
    p.scope, p.chain_id, extract(epoch from p.at)::text, p.actor_id, p.actor_role, p.table_name,
    p.record_id, p.action, p.changed, p.reason, p.request_id)::text, 'UTF8'))
$$;

create function app.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  n jsonb; o jsonb; chg jsonb := '{}'; k text; ev app.audit_events;
  private_cols constant text[] := array['phone_e164','email','city','bio','pay_to','upi_id','payload','preview','result',
    'replacement','holder_name','last4','notes','private_note','body','accepted_email','original_message','invited_email','token_hash'];
begin
  if tg_op <> 'DELETE' then n := to_jsonb(new); end if;
  if tg_op <> 'INSERT' then o := to_jsonb(old); end if;
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(n) loop
      if n->k is distinct from o->k and k not in ('ledger_seq', 'updated_at', 'next_due_on', 'last_reminded_at') then
        chg := chg || jsonb_build_object(k,
          case when k = any (private_cols) then '"changed"'::jsonb else jsonb_build_object('from', o->k, 'to', n->k) end);
      end if;
    end loop;
    if chg = '{}' then return null; end if;
  end if;

  ev.chain_id := coalesce(coalesce(n, o)->>tg_argv[0], '00000000-0000-0000-0000-000000000000')::uuid;
  ev.scope := case when tg_argv[0] in ('user_id', 'registered_by') then 'person' else 'book' end;
  if ev.scope = 'book' then
    perform 1 from app.books where id = ev.chain_id for no key update;
  else
    perform pg_advisory_xact_lock(hashtextextended(ev.chain_id::text, 0));
  end if;

  ev.at         := clock_timestamp();
  ev.actor_id   := app.current_user_id();
  ev.actor_role := session_user;
  ev.table_name := tg_table_name;
  ev.record_id  := coalesce(coalesce(n, o)->>'id',
                     nullif(concat_ws(':', coalesce(n, o)->>'approval_id', coalesce(n, o)->>'split_id',
                                           coalesce(n, o)->>'member_id', coalesce(n, o)->>'user_id'), ''));
  ev.action     := lower(tg_op);
  ev.changed    := chg;
  ev.reason     := nullif(current_setting('app.reason', true), '');
  ev.request_id := nullif(current_setting('app.request_id', true), '');
  select a.hash into ev.prev_hash from app.audit_events a where a.scope = ev.scope and a.chain_id = ev.chain_id order by a.id desc limit 1;

  insert into app.audit_events (scope, chain_id, at, actor_id, actor_role, table_name, record_id, action, changed, reason, request_id, prev_hash, hash)
  values (ev.scope, ev.chain_id, ev.at, ev.actor_id, ev.actor_role, ev.table_name, ev.record_id, ev.action, ev.changed,
          ev.reason, ev.request_id, ev.prev_hash, app.audit_hash(ev));
  return null;
end $$;

-- Entries and other permanent tables are their own history. These are the tables that can change.
do $$
declare t text; key text;
begin
  for t, key in values
    ('books','id'), ('book_members','book_id'), ('parties','book_id'), ('invitations','book_id'), ('headings','book_id'),
    ('sections','book_id'), ('purposes','book_id'), ('spending_categories','book_id'), ('commands','book_id'),
    ('approvals','book_id'), ('approval_votes','book_id'), ('issues','book_id'), ('corrections','book_id'),
    ('loans','book_id'), ('loan_reports','book_id'), ('agreements','book_id'), ('deals','book_id'), ('deal_sides','book_id'),
    ('application_accounts','book_id'), ('deal_accounts','book_id'), ('deal_rounds','book_id'),
    ('profit_splits','book_id'), ('imports','book_id'),
    ('profiles','user_id'), ('payment_methods','user_id'), ('real_accounts','registered_by')
  loop
    execute format('create trigger y_audit after insert or update on app.%I for each row execute function app.audit_row(%L)', t, key);
  end loop;
  create trigger y_audit after update on app.profit_split_shares for each row execute function app.audit_row('book_id');
end $$;

-- Returns the first broken link, or nothing.
create function app.audit_broken() returns table (chain_id uuid, event_id bigint)
language sql stable security definer set search_path = '' as $$
  select distinct on (x.scope, x.chain_id) x.chain_id, x.id
  from (
    select a.scope, a.chain_id, a.id, a.hash, a.prev_hash,
           lag(a.hash) over (partition by a.scope, a.chain_id order by a.id) as expected_prev,
           app.audit_hash(a) as expected_hash
    from app.audit_events a
  ) x
  where x.hash <> x.expected_hash or x.prev_hash is distinct from x.expected_prev
  order by x.scope, x.chain_id, x.id
$$;
```

# Database — Actions That Cross a Privacy Boundary

[Database overview](00-overview.md) · [Data dictionary](17-data-dictionary.md)

Some actions can't be plain inserts, such as accepting an invitation to a book you can't yet see. Each is a narrow function that checks the caller itself.

| Group | Functions |
|---|---|
| Accounts | `complete_profile`, `sync_verified_email` |
| Books | `create_partnership`, `set_member` |
| Invitations | `preview_invitation`, `my_invitations`, `accept_invitation`, `decide_invitation`, `unlink_party` |
| Linked books | `connect_party_book`, `offer_linked_draft` |
| Approvals | `create_approval`, `cast_vote`, `override_vote`, `cancel_approval`, `set_split_choice` |
| Borrowers and sides | `report_payment`, `withdraw_report`, `respond_to_loan`, agreement functions, `respond_to_deal` |
| Messages and limits | `notify`, `use_quota`, `hit_limit` |

---

## `db/migrations/14_actions.sql`

```sql
-- file: 14_actions.sql
-- The few actions that must cross a privacy boundary. Each one checks the caller itself.

-- ---------- Accounts ----------
create function app.complete_profile(p_username text, p_full_name text, p_phone text, p_privacy text, p_terms text,
                                     p_currency text, p_time_zone text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := app.current_user_id(); u record; b uuid;
begin
  select email, "emailVerified" as verified into u from auth.users where id = me;
  if not found or not u.verified then raise exception 'EMAIL_NOT_VERIFIED'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_time_zone) then raise exception 'BAD_TIME_ZONE'; end if;
  insert into app.profiles (user_id, username, full_name, email, phone_e164)
    values (me, lower(p_username), btrim(p_full_name), lower(u.email), p_phone);
  insert into app.user_preferences (user_id, time_zone) values (me, p_time_zone);
  insert into app.consents (user_id, document, version, granted)
    values (me, 'privacy', p_privacy, true), (me, 'terms', p_terms, true), (me, 'age_18', p_terms, true);
  insert into app.books (kind, name, currency, time_zone, owner_user_id, created_by)
    values ('personal', 'My space', p_currency, p_time_zone, me, me) returning id into b;
  insert into app.book_members (book_id, user_id, role) values (b, me, 'admin');
  return b;
end $$;

create function app.sync_verified_email(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  update app.profiles p set email = lower(u.email), updated_at = now()
  from auth.users u where u.id = p_user and p.user_id = p_user and u."emailVerified" and p.status <> 'deleted'
$$;

create function app.create_partnership(p_id uuid, p_name text, p_currency text, p_time_zone text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.current_user_id();
begin
  if not exists (select 1 from app.profiles where user_id = me and status = 'active') then raise exception 'PROFILE_REQUIRED'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_time_zone) then raise exception 'BAD_TIME_ZONE'; end if;
  insert into app.books (id, kind, name, currency, time_zone, created_by)
    values (p_id, 'partnership', p_name, p_currency, p_time_zone, me);
  insert into app.book_members (book_id, user_id, role) values (p_id, me, 'admin');
  return p_id;                                          -- nothing else: it starts empty
end $$;

-- ---------- Membership ----------
create function app.cancel_approvals_of(p_book uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update app.approvals set status = 'cancelled', decided_at = now(), decision_note = p_note
    where book_id = p_book and status = 'pending';
  update app.commands c set status = 'cancelled'
    where c.book_id = p_book and c.status = 'needs_approval'
      and not exists (select 1 from app.approvals a where a.command_id = c.id and a.status in ('pending', 'approved'));
  update app.profit_splits s set status = 'cancelled'
    where s.book_id = p_book and s.status = 'proposed'
      and exists (select 1 from app.commands c where c.id = s.command_id and c.status = 'cancelled');
end $$;

create function app.set_member(p_member uuid, p_role text, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare m app.book_members;
begin
  select * into m from app.book_members where id = p_member;
  if not found or not app.is_admin(m.book_id) then raise exception 'NOT_ALLOWED'; end if;
  perform app.lock_book(m.book_id);
  if m.status <> 'active' then raise exception 'USE_AN_INVITATION'; end if;
  update app.book_members
    set role = p_role, status = p_status, ended_at = case when p_status = 'removed' then now() end
    where id = p_member;
  -- The set of voters changed, so open approvals must be proposed again.
  if (m.role = 'viewer') <> (p_role = 'viewer') or p_status = 'removed' then
    perform app.cancel_approvals_of(m.book_id, 'membership changed');
  end if;
end $$;

-- ---------- Invitations ----------
create function app.finish_invitation(p_invite uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare i app.invitations; m app.book_members; linked uuid;
begin
  select * into i from app.invitations where id = p_invite;
  if not exists (select 1 from app.book_members where book_id = i.book_id and user_id = i.created_by and status = 'active'
                   and (role = 'admin' or (role = 'member' and i.kind not in ('member', 'viewer')))) then
    raise exception 'INVITE_INVALID';
  end if;
  if i.kind in ('member', 'viewer') then
    select * into m from app.book_members where book_id = i.book_id and user_id = p_user;
    if m.status = 'active' then raise exception 'ALREADY_MEMBER'; end if;
    if m.id is null then
      insert into app.book_members (book_id, user_id, role) values (i.book_id, p_user, i.kind);
    else
      update app.book_members set role = i.kind, status = 'active', ended_at = null, joined_at = now() where id = m.id;
    end if;
    if i.kind = 'member' then perform app.cancel_approvals_of(i.book_id, 'membership changed'); end if;
  else
    select linked_user_id into linked from app.parties where id = i.party_id for update;
    if linked <> p_user then raise exception 'ALREADY_LINKED'; end if;
    update app.parties set linked_user_id = p_user, linked_at = now() where id = i.party_id;
  end if;
  update app.invitations set status = 'accepted', decided_at = now() where id = i.id;
end $$;

create function app.invitation_for(p_id uuid, p_token_hash bytea) returns app.invitations
language sql stable security definer set search_path = '' as $$
  select i.* from app.invitations i
  where ((p_token_hash is not null and i.token_hash = p_token_hash)
      or (i.id = p_id and (i.invited_user_id = app.current_user_id()
           or i.invited_email = (select lower(email) from app.profiles where user_id = app.current_user_id()))))
  limit 1
$$;

create function app.preview_invitation(p_id uuid, p_token_hash bytea) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare i app.invitations;
begin
  i := app.invitation_for(p_id, p_token_hash);
  if i.id is null then return null; end if;
  return jsonb_build_object('id', i.id, 'kind', i.kind, 'status', i.status, 'expiresAt', i.expires_at,
    'bookName', (select case when b.kind = 'personal' then null else b.name end from app.books b where b.id = i.book_id),
    'inviter', (select jsonb_build_object('userId', user_id, 'name', full_name, 'username', username) from app.profiles where user_id = i.created_by));
end $$;

create function app.my_invitations() returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select app.preview_invitation(i.id, null) from app.invitations i
  where i.status = 'pending' and i.expires_at > now()
    and (i.invited_user_id = app.current_user_id()
      or i.invited_email = (select lower(email) from app.profiles where user_id = app.current_user_id()))
$$;

create function app.accept_invitation(p_id uuid, p_token_hash bytea) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.current_user_id(); i app.invitations;
begin
  if not exists (select 1 from app.profiles where user_id = me and status = 'active') then raise exception 'PROFILE_REQUIRED'; end if;
  i := app.invitation_for(p_id, p_token_hash);
  if i.id is null then raise exception 'INVITE_INVALID'; end if;
  perform 1 from app.books where id = i.book_id for no key update;
  select * into i from app.invitations where id = i.id for update;
  if i.status <> 'pending' or i.expires_at <= now() then raise exception 'INVITE_INVALID'; end if;

  if i.invited_user_id is null and i.invited_email is null then
    update app.invitations set status = 'claimed', claimed_by = me where id = i.id;
    return 'claimed';                                   -- open link: the inviter must confirm the person
  end if;
  if not (coalesce(i.invited_user_id = me, false)
       or coalesce(i.invited_email = (select lower(email) from app.profiles where user_id = me), false)) then
    raise exception 'INVITE_FOR_SOMEONE_ELSE';
  end if;
  perform app.finish_invitation(i.id, me);
  return 'accepted';
end $$;

create function app.decide_invitation(p_id uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.current_user_id(); i app.invitations; manager boolean;
begin
  perform 1 from app.books where id = (select book_id from app.invitations where id = p_id) for no key update;
  select * into i from app.invitations where id = p_id for update;
  if not found or i.status not in ('pending', 'claimed') then raise exception 'INVITE_INVALID'; end if;
  manager := app.is_admin(i.book_id) or (i.created_by = me and app.can_write(i.book_id));
  if p_action = 'confirm' and manager and i.status = 'claimed' then
    if i.expires_at <= now() then raise exception 'INVITE_INVALID'; end if;
    perform app.finish_invitation(i.id, i.claimed_by);
  elsif p_action = 'revoke' and manager then
    update app.invitations set status = 'revoked', decided_at = now() where id = i.id;
  elsif p_action = 'decline' and (i.claimed_by = me or (app.invitation_for(i.id, null)).id = i.id) then
    update app.invitations set status = 'declined', decided_at = now() where id = i.id;
  else
    raise exception 'NOT_ALLOWED';
  end if;
end $$;

create function app.unlink_party(p_party uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare b uuid;
begin
  select book_id into b from app.parties where id = p_party;
  if not app.can_write(b) or coalesce(current_setting('app.reason', true), '') = '' then raise exception 'NOT_ALLOWED'; end if;
  update app.parties set linked_user_id = null, linked_book_id = null, linked_at = null where id = p_party;
end $$;

create function app.connect_party_book(p_party uuid, p_book uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update app.parties set linked_book_id = p_book
    where id = p_party and linked_user_id = app.current_user_id() and app.can_write(p_book) and book_id <> p_book;
  if not found then raise exception 'NOT_ALLOWED'; end if;
end $$;

-- A shared loan or deal can OFFER a draft in the other person's book. It can never post there.
create function app.offer_linked_draft(p_party uuid, p_id uuid, p_type text, p_payload jsonb, p_key text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare p app.parties;
begin
  select * into p from app.parties where id = p_party;
  if not found or not app.can_write(p.book_id) then raise exception 'NOT_ALLOWED'; end if;
  if p_type is null or p_type not in ('linked.loan_funding', 'linked.loan_share', 'linked.deal_event') then
    raise exception 'NOT_ALLOWED';
  end if;
  if p.linked_book_id is null or not exists (
       select 1 from app.book_members where book_id = p.linked_book_id and user_id = p.linked_user_id
         and status = 'active' and role in ('admin', 'member')) then
    return false;
  end if;
  insert into app.commands (id, book_id, actor_id, type, payload, source, source_key)
    values (p_id, p.linked_book_id, p.linked_user_id, p_type, p_payload, 'linked', p_party::text || ':' || p_key)
    on conflict do nothing;
  return found;
end $$;

-- ---------- Approvals ----------
create function app.settle_approval(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare s text;
begin
  if exists (select 1 from app.approval_votes where approval_id = p_id and decision = 'declined') then s := 'rejected';
  elsif not exists (select 1 from app.approval_votes where approval_id = p_id and decision = 'pending') then s := 'approved';
  else return 'pending'; end if;
  update app.approvals set status = s, decided_at = now() where id = p_id and status = 'pending';
  return s;
end $$;

create function app.create_approval(p_command uuid, p_action text, p_touches_locked boolean, p_reason text)
returns table (approval_id uuid, status text)
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.current_user_id(); c app.commands; aid uuid;
begin
  perform app.lock_book((select book_id from app.commands where id = p_command));
  select * into c from app.commands where id = p_command for update;
  if not found or c.actor_id <> me or not app.can_write(c.book_id) then raise exception 'NOT_ALLOWED'; end if;
  if c.status <> 'needs_approval' or c.preview_hash is null then raise exception 'PREVIEW_REQUIRED'; end if;
  insert into app.approvals (book_id, command_id, action, touches_locked_period, payload_hash, reason, created_by, override_after)
    select c.book_id, c.id, p_action, p_touches_locked, c.preview_hash, p_reason, me,
           now() + make_interval(days => b.approval_wait_days)
    from app.books b where b.id = c.book_id
    returning id into aid;
  insert into app.approval_votes (approval_id, book_id, member_id, decision, decided_by, decided_at)
    select aid, c.book_id, m.id,
           case when m.user_id = me then 'approved' else 'pending' end,
           case when m.user_id = me then me end,
           case when m.user_id = me then now() end
    from app.book_members m
    where m.book_id = c.book_id and m.status = 'active' and m.role in ('admin', 'member');
  return query select aid, app.settle_approval(aid);
end $$;

create function app.cast_vote(p_approval uuid, p_hash text, p_decision text, p_note text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.current_user_id(); a app.approvals;
begin
  perform app.lock_book((select book_id from app.approvals where id = p_approval));
  select * into a from app.approvals where id = p_approval for update;
  if not found or not app.can_write(a.book_id) or a.status <> 'pending' then raise exception 'NOT_ALLOWED'; end if;
  if a.payload_hash is distinct from p_hash then raise exception 'PREVIEW_CHANGED'; end if;
  if p_decision is null or p_decision not in ('approved', 'declined') then raise exception 'BAD_DECISION'; end if;
  update app.approval_votes set decision = p_decision, decided_by = me, decided_at = now(), note = p_note
    where approval_id = a.id and member_id = app.my_member_id(a.book_id) and decision = 'pending';
  if not found then raise exception 'NOT_ALLOWED'; end if;
  return app.settle_approval(a.id);
end $$;

create function app.override_vote(p_approval uuid, p_member uuid, p_hash text, p_note text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.current_user_id(); a app.approvals;
begin
  perform app.lock_book((select book_id from app.approvals where id = p_approval));
  select * into a from app.approvals where id = p_approval for update;
  if not found or not app.is_admin(a.book_id) or a.status <> 'pending' then raise exception 'NOT_ALLOWED'; end if;
  if a.payload_hash is distinct from p_hash then raise exception 'PREVIEW_CHANGED'; end if;
  if now() < a.override_after then raise exception 'WAITING_PERIOD'; end if;
  if p_member = app.my_member_id(a.book_id) then raise exception 'USE_OWN_VOTE'; end if;
  update app.approval_votes set decision = 'approved', decided_by = me, decided_at = now(), on_behalf = true, note = p_note
    where approval_id = a.id and member_id = p_member and decision = 'pending';   -- a decline is never overridden
  if not found then raise exception 'ALREADY_RESPONDED'; end if;
  return app.settle_approval(a.id);
end $$;

create function app.cancel_approval(p_approval uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare a app.approvals;
begin
  perform app.lock_book((select book_id from app.approvals where id = p_approval));
  select * into a from app.approvals where id = p_approval for update;
  if not found or not app.can_write(a.book_id) or coalesce(btrim(p_note), '') = '' then raise exception 'NOT_ALLOWED'; end if;
  if exists (select 1 from app.commands where id = a.command_id and status = 'posted') then raise exception 'ALREADY_DONE'; end if;
  update app.approvals set status = 'cancelled', decided_at = now(), decision_note = p_note
    where id = a.id and status in ('pending', 'approved');
end $$;

create function app.set_split_choice(p_split uuid, p_choice text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update app.profit_split_shares s set choice = p_choice, choice_at = now()
    from app.profit_splits p, app.book_members m
    where s.split_id = p_split and p.id = s.split_id and p.status = 'locked'
      and m.id = s.member_id and m.user_id = app.current_user_id() and m.status = 'active';
  if not found then raise exception 'NOT_ALLOWED'; end if;
end $$;

-- ---------- Borrowers ----------
create function app.is_borrower(p_loan uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.loans l join app.parties p on p.id = l.borrower_party_id
                 where l.id = p_loan and p.linked_user_id = app.current_user_id())
$$;

create function app.report_payment(p_id uuid, p_loan uuid, p_paid_on date, p_amount bigint,
                                   p_principal bigint, p_interest bigint, p_proof uuid, p_note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.current_user_id(); l app.loans;
begin
  if not app.is_borrower(p_loan) then raise exception 'NOT_ALLOWED'; end if;
  select * into l from app.loans where id = p_loan;
  if p_paid_on > app.book_today(l.book_id) then raise exception 'FUTURE_DATE'; end if;
  if p_proof is not null and not exists (
       select 1 from app.files where id = p_proof and owner_id = me and purpose = 'payment_proof') then
    raise exception 'NOT_ALLOWED';
  end if;
  insert into app.loan_reports (id, book_id, loan_id, reported_by, paid_on, amount_minor, principal_minor, interest_minor, proof_file_id, note)
    values (p_id, l.book_id, l.id, me, p_paid_on, p_amount, p_principal, p_interest, p_proof, p_note);
  return p_id;
end $$;

create function app.withdraw_report(p_report uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update app.loan_reports set status = 'withdrawn' where id = p_report and reported_by = app.current_user_id();
  if not found then raise exception 'NOT_ALLOWED'; end if;
end $$;

create function app.respond_to_loan(p_loan uuid, p_event uuid, p_kind text, p_balance bigint, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare b uuid;
begin
  if not app.is_borrower(p_loan) then raise exception 'NOT_ALLOWED'; end if;
  select book_id into b from app.loans where id = p_loan;
  if p_event is not null and not exists (select 1 from app.loan_events where id = p_event and loan_id = p_loan) then
    raise exception 'NOT_ALLOWED';
  end if;
  insert into app.loan_acks (book_id, loan_id, event_id, user_id, kind, balance_minor, note)
    values (b, p_loan, p_event, app.current_user_id(), p_kind, p_balance, p_note);
  if p_kind = 'disputed' then
    insert into app.issues (book_id, kind, subject_kind, subject_id, title, details, dedupe_key)
      values (b, 'payment_disputed', 'loan', p_loan, 'Borrower disagrees', p_note,
              'loan-dispute:' || p_loan::text || ':' || coalesce(p_event::text, 'balance'))
      on conflict do nothing;
  end if;
end $$;

create function app.start_agreement_code(p_agreement uuid, p_hmac bytea) returns void
language plpgsql security definer set search_path = '' as $$
declare a app.agreements; me uuid := app.current_user_id();
begin
  select * into a from app.agreements where id = p_agreement;
  if not found or a.status <> 'sent' or not app.is_borrower(a.loan_id) then raise exception 'NOT_ALLOWED'; end if;
  insert into app.agreement_codes (agreement_id, user_id, code_hmac, expires_at)
    values (a.id, me, p_hmac, now() + interval '10 minutes')
  on conflict (agreement_id, user_id) do update
    set code_hmac = excluded.code_hmac, expires_at = excluded.expires_at, attempts = 0, created_at = now();
end $$;

-- Returns a status instead of raising, so a wrong attempt is still counted.
create function app.accept_agreement(p_agreement uuid, p_body_sha bytea, p_hmac bytea) returns text
language plpgsql security definer set search_path = '' as $$
declare a app.agreements; c app.agreement_codes; me uuid := app.current_user_id();
begin
  select * into a from app.agreements where id = p_agreement for update;
  if not found or a.status <> 'sent' or not app.is_borrower(a.loan_id) then return 'not_allowed'; end if;
  if a.body_sha256 is distinct from p_body_sha
     or a.terms_version <> (select max(version) from app.loan_terms where loan_id = a.loan_id) then
    return 'document_changed';
  end if;
  select * into c from app.agreement_codes where agreement_id = a.id and user_id = me for update;
  if not found or c.expires_at < now() then return 'code_expired'; end if;
  if c.attempts >= 5 then return 'too_many_attempts'; end if;
  if c.code_hmac is distinct from p_hmac then
    update app.agreement_codes set attempts = attempts + 1 where agreement_id = a.id and user_id = me;
    return 'wrong_code';
  end if;
  update app.agreements
    set status = 'accepted', accepted_by = me, accepted_at = now(), method = 'email_code',
        accepted_email = (select email from app.profiles where user_id = me)
    where id = a.id;
  delete from app.agreement_codes where agreement_id = a.id and user_id = me;
  return 'accepted';
end $$;

create function app.decline_agreement(p_agreement uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update app.agreements set status = 'declined'
    where id = p_agreement and status = 'sent' and app.is_borrower(loan_id);
  if not found then raise exception 'NOT_ALLOWED'; end if;
end $$;

create function app.attach_agreement_pdf(p_agreement uuid, p_file uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update app.agreements a set pdf_file_id = p_file
    where a.id = p_agreement and a.status = 'accepted' and a.pdf_file_id is null
      and (app.is_borrower(a.loan_id) or app.can_write(a.book_id))
      and exists (select 1 from app.files f where f.id = p_file and f.purpose = 'agreement' and f.owner_id = app.current_user_id());
  if not found then raise exception 'NOT_ALLOWED'; end if;
end $$;

create function app.respond_to_deal(p_deal uuid, p_subject uuid, p_kind text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare b uuid;
begin
  select s.book_id into b from app.deal_sides s join app.parties p on p.id = s.party_id
    where s.deal_id = p_deal and p.linked_user_id = app.current_user_id() limit 1;
  if b is null then raise exception 'NOT_ALLOWED'; end if;
  insert into app.deal_acks (book_id, deal_id, subject_id, user_id, kind, note)
    values (b, p_deal, p_subject, app.current_user_id(), p_kind, p_note);
  if p_kind = 'disputed' then
    insert into app.issues (book_id, kind, subject_kind, subject_id, title, details, dedupe_key)
      values (b, 'disagreement', 'deal', p_deal, 'Another side disagrees', p_note, 'deal-dispute:' || p_subject::text)
      on conflict do nothing;
  end if;
end $$;

-- ---------- Messages and limits ----------
create function app.notify(p_user uuid, p_book uuid, p_kind text, p_params jsonb, p_url text,
                           p_dedupe text, p_channels text[], p_priority smallint) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.current_user_id(); n uuid;
begin
  if session_user <> 'wm_jobs' then
    if p_book is null and p_user is distinct from me then raise exception 'NOT_ALLOWED'; end if;
    if p_book is not null and not (app.is_related(me, p_book) and app.is_related(p_user, p_book)) then
      raise exception 'NOT_ALLOWED';
    end if;
  end if;
  insert into app.notifications (user_id, book_id, kind, params, url, dedupe_key)
    values (p_user, p_book, p_kind, coalesce(p_params, '{}'), p_url, p_dedupe)
    on conflict (user_id, dedupe_key) do nothing returning id into n;
  if n is not null then
    insert into app.outbox (notification_id, channel, priority)
      select n, c, p_priority from unnest(p_channels) c where c in ('email', 'push');
  end if;
end $$;

-- Atomic "use N if within the limit".
create function app.use_quota(p_service text, p_scope text, p_units bigint, p_limit bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'UTC')::date;
begin
  if p_units <= 0 or p_units > p_limit then return false; end if;
  insert into app.service_usage (day, service, scope, used) values (d, p_service, p_scope, p_units)
  on conflict (day, service, scope) do update set used = app.service_usage.used + excluded.used
    where app.service_usage.used + excluded.used <= p_limit;
  return found;
end $$;

create function app.hit_limit(p_key text, p_window_seconds integer, p_limit integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds); h integer;
begin
  insert into app.rate_counters (key, window_start, hits) values (p_key, w, 1)
  on conflict (key, window_start) do update set hits = app.rate_counters.hits + 1
  returning hits into h;
  return h <= p_limit;
end $$;
```

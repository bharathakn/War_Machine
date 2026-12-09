create or replace function app.my_borrowed_loans() returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', l.id, 'status', l.status, 'currency', b.currency, 'principal', l.principal_minor::text,
    'today', app.book_today(l.book_id), 'disbursedOn', l.disbursed_on, 'closedOn', l.closed_on, 'remindersOn', l.reminders_on, 'payTo', l.pay_to,
    'lender', jsonb_build_object(
      'partnership', case when b.kind = 'partnership' then b.name end,
      'userId', mp.user_id, 'name', mp.full_name, 'username', mp.username),
    'terms', (select jsonb_agg(jsonb_build_object(
        'version', t.version, 'effectiveOn', t.effective_on, 'basePrincipal', t.base_principal_minor::text,
        'basis', t.interest_basis, 'ratePpm', t.rate_ppm, 'fixedInterest', t.fixed_interest_minor::text,
        'style', t.style, 'emiMethod', t.emi_method, 'termMonths', t.term_months, 'dueOn', t.due_on) order by t.version)
      from app.loan_terms t where t.loan_id = l.id),
    'events', coalesce((select jsonb_agg(jsonb_build_object(
        'id', e.id, 'kind', e.kind, 'on', e.occurred_on, 'principal', e.principal_minor::text,
        'interest', e.interest_minor::text, 'reverses', e.reverses_id, 'note', e.public_note) order by e.occurred_on, e.recorded_at)
      from app.loan_events e where e.loan_id = l.id and e.kind <> 'funder_paid'), '[]'),
    'waivers', coalesce((select jsonb_agg(jsonb_build_object('dueOn', w.due_on, 'component', w.component))
      from app.loan_waivers w where w.loan_id = l.id), '[]'),
    'acknowledgements', coalesce((select jsonb_agg(jsonb_build_object('event',a.event_id,'kind',a.kind,'balance',a.balance_minor::text))
      from app.loan_acks a where a.loan_id=l.id and a.user_id=app.current_user_id()),'[]'),
    'reports', coalesce((select jsonb_agg(jsonb_build_object(
        'id', r.id, 'on', r.paid_on, 'amount', r.amount_minor::text, 'status', r.status, 'note', r.decision_note))
      from app.loan_reports r where r.loan_id = l.id and r.reported_by = app.current_user_id()), '[]'),
    'agreements', coalesce((select jsonb_agg(jsonb_build_object(
        'id', a.id, 'status', a.status, 'body', a.body, 'sha256', encode(a.body_sha256, 'hex'),
        'acceptedAt', a.accepted_at, 'pdfFileId', a.pdf_file_id) order by a.created_at)
      from app.agreements a where a.loan_id = l.id), '[]'))
  from app.loans l
  join app.books b on b.id = l.book_id
  join app.parties bp on bp.id = l.borrower_party_id
  join app.book_members m on m.id = l.manager_member_id
  join app.profiles mp on mp.user_id = m.user_id
  where bp.linked_user_id = app.current_user_id()
$$;

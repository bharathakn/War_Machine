create function app.agreement_receipt(p_id uuid)
returns table(body text, digest text, email text, accepted timestamptz, method text, file_id uuid, may_attach boolean)
language sql stable security definer set search_path='' as $$
 select a.body,encode(a.body_sha256,'hex'),a.accepted_email,a.accepted_at,a.method,a.pdf_file_id,
    app.can_write(a.book_id) or app.is_borrower(a.loan_id)
 from app.agreements a where a.id=p_id and a.status='accepted'
   and (app.book_role(a.book_id) is not null or app.is_borrower(a.loan_id))
$$;
revoke all on function app.agreement_receipt(uuid) from public;
grant execute on function app.agreement_receipt(uuid) to wm_app;

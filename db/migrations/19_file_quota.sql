create function app.file_quota_used(p_book uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'person', coalesce(sum(bytes) filter (where owner_id = app.current_user_id()),0),
    'book', coalesce(sum(bytes) filter (where book_id = p_book and app.can_write(p_book)),0)
  ) from app.files where archived_at is null and (owner_id = app.current_user_id() or book_id = p_book)
$$;
revoke all on function app.file_quota_used(uuid) from public;
grant execute on function app.file_quota_used(uuid) to wm_app;

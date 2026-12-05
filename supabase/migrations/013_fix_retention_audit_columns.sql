-- Migration 013: Fix audit_logs column names (entity_type, entity_id, payload) in retention functions.

create or replace function public.complete_yatra_data_deletion(
  p_yatra_id uuid,
  p_deleted_storage_files integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yatra public.yatras;
  v_deleted_messages integer := 0;
  v_deleted_proofs integer := 0;
begin
  select * into v_yatra from public.yatras where id = p_yatra_id for update;
  if not found then
    raise exception 'Yatra not found';
  end if;

  if v_yatra.temp_data_deleted_at is not null then
    update public.yatra_retention_jobs
    set status = 'completed',
        executed_at = coalesce(executed_at, v_yatra.temp_data_deleted_at),
        updated_at = now()
    where yatra_id = p_yatra_id;

    return jsonb_build_object(
      'already_deleted', true,
      'deleted_messages', 0,
      'deleted_proofs', 0
    );
  end if;

  delete from public.chat_messages cm
  using public.chat_threads ct
  where cm.thread_id = ct.id
    and ct.yatra_id = p_yatra_id;
  get diagnostics v_deleted_messages = row_count;

  update public.payments
  set proof_path = null,
      proof_deleted_at = now()
  where yatra_id = p_yatra_id
    and proof_path is not null;
  get diagnostics v_deleted_proofs = row_count;

  update public.yatra_exports
  set storage_path = ''
  where yatra_id = p_yatra_id
    and storage_path <> '';

  update public.yatras
  set temp_data_deleted_at = now()
  where id = p_yatra_id;

  update public.yatra_retention_jobs
  set status = 'completed',
      executed_at = now(),
      last_error = null,
      deleted_payment_proofs_count = v_deleted_proofs,
      deleted_chat_messages_count = v_deleted_messages,
      deleted_storage_files_count = coalesce(p_deleted_storage_files, 0),
      updated_at = now()
  where yatra_id = p_yatra_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, payload)
  values (
    null,
    'auto_delete_yatra_temp_data',
    'yatra',
    p_yatra_id,
    jsonb_build_object(
      'deleted_messages', v_deleted_messages,
      'deleted_proofs', v_deleted_proofs,
      'deleted_storage_files', coalesce(p_deleted_storage_files, 0),
      'completed_at', v_yatra.completed_at,
      'delete_after', v_yatra.data_deletion_at
    )
  );

  perform public.send_yatra_retention_notification(p_yatra_id, 'deleted_notice');

  return jsonb_build_object(
    'already_deleted', false,
    'deleted_messages', v_deleted_messages,
    'deleted_proofs', v_deleted_proofs,
    'deleted_storage_files', coalesce(p_deleted_storage_files, 0)
  );
end;
$$;

revoke all on function public.complete_yatra_data_deletion(uuid, integer) from public, anon, authenticated;
grant execute on function public.complete_yatra_data_deletion(uuid, integer) to service_role;

create or replace function public.fail_yatra_data_deletion(
  p_yatra_id uuid,
  p_error text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yatra_name text;
  v_job public.yatra_retention_jobs;
  v_admin record;
begin
  select name into v_yatra_name from public.yatras where id = p_yatra_id;

  update public.yatra_retention_jobs
  set status = 'failed',
      retry_count = retry_count + 1,
      last_error = left(coalesce(nullif(trim(p_error), ''), 'Unknown retention deletion error'), 500),
      updated_at = now()
  where yatra_id = p_yatra_id
    and status <> 'completed'
  returning * into v_job;

  if not found then
    return;
  end if;

  if v_job.admin_alerted_at is null then
    for v_admin in
      select id from public.profiles
      where role = 'admin' and account_status = 'active'
    loop
      perform public.notify_user(
        v_admin.id,
        'general',
        'Yatra data deletion retry needed',
        'Scheduled temporary-data deletion failed for ' || coalesce(v_yatra_name, p_yatra_id::text) ||
          ' and will retry safely. Error: ' || v_job.last_error,
        jsonb_build_object('event', 'yatra_retention_failed', 'yatra_id', p_yatra_id)
      );
    end loop;

    update public.yatra_retention_jobs
    set admin_alerted_at = now()
    where id = v_job.id;
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, payload)
  values (
    null,
    'yatra_data_deletion_failed',
    'yatra',
    p_yatra_id,
    jsonb_build_object('retry_count', v_job.retry_count, 'error', v_job.last_error)
  );
end;
$$;

revoke all on function public.fail_yatra_data_deletion(uuid, text) from public, anon, authenticated;
grant execute on function public.fail_yatra_data_deletion(uuid, text) to service_role;


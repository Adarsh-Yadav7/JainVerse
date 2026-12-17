-- Migration 021: Delete expired Yatra chat_threads (along with messages & members)
-- after the 72-hour post-completion retention window and exclude expired chats from chat lists.

-- 1. Update complete_yatra_data_deletion to delete chat_threads (cascades chat_members & chat_messages).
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
  v_deleted_threads integer := 0;
  v_deleted_proofs integer := 0;
begin
  select * into v_yatra from public.yatras where id = p_yatra_id for update;
  if not found then
    raise exception 'Yatra not found';
  end if;

  if v_yatra.temp_data_deleted_at is not null then
    delete from public.chat_threads
    where yatra_id = p_yatra_id;

    update public.yatra_retention_jobs
    set status = 'completed',
        executed_at = coalesce(executed_at, v_yatra.temp_data_deleted_at),
        updated_at = now()
    where yatra_id = p_yatra_id;

    return jsonb_build_object(
      'already_deleted', true,
      'deleted_messages', 0,
      'deleted_threads', 0,
      'deleted_proofs', 0
    );
  end if;

  select count(*)::integer into v_deleted_messages
  from public.chat_messages cm
  join public.chat_threads ct on ct.id = cm.thread_id
  where ct.yatra_id = p_yatra_id;

  -- Deleting the chat_threads row cascades to chat_members, chat_messages, and chat_reports.
  delete from public.chat_threads
  where yatra_id = p_yatra_id;
  get diagnostics v_deleted_threads = row_count;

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
      'deleted_threads', v_deleted_threads,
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
    'deleted_threads', v_deleted_threads,
    'deleted_proofs', v_deleted_proofs,
    'deleted_storage_files', coalesce(p_deleted_storage_files, 0)
  );
end;
$$;

revoke all on function public.complete_yatra_data_deletion(uuid, integer) from public, anon, authenticated;
grant execute on function public.complete_yatra_data_deletion(uuid, integer) to service_role;

-- 2. Exclude expired (>72h post-completion) or deleted Yatra chats from list_organiser_group_chats().
create or replace function public.list_organiser_group_chats()
returns table (
  thread_id uuid,
  yatra_id uuid,
  yatra_name text,
  yatra_status text,
  destination_name text,
  starting_city_name text,
  departure_date date,
  return_date date,
  cover_path text,
  confirmed_count integer,
  group_member_count integer,
  latest_message_id uuid,
  latest_message_body text,
  latest_message_attachment text,
  latest_message_is_announcement boolean,
  latest_message_sender_id uuid,
  latest_message_sender_name text,
  latest_message_at timestamptz,
  thread_created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_org_id uuid := public.my_organiser_id();
begin
  if v_org_id is null then
    raise exception 'Organiser account required';
  end if;

  return query
  select
    ct.id as thread_id,
    y.id as yatra_id,
    y.name as yatra_name,
    y.status::text as yatra_status,
    d.name as destination_name,
    sc.name as starting_city_name,
    y.departure_date,
    y.return_date,
    y.cover_path,
    (
      select count(*)::integer
      from public.bookings b
      where b.yatra_id = y.id and b.status = 'confirmed'
    ) as confirmed_count,
    (
      select count(*)::integer
      from public.chat_members cm
      where cm.thread_id = ct.id
    ) as group_member_count,
    lm.id as latest_message_id,
    lm.body as latest_message_body,
    lm.attachment_path as latest_message_attachment,
    coalesce(lm.is_announcement, false) as latest_message_is_announcement,
    lm.sender_id as latest_message_sender_id,
    case
      when lm.id is null then null
      when lm.sender_id = o.profile_id then o.organiser_name
      else coalesce(nullif(trim(p.full_name), ''), 'Participant')
    end as latest_message_sender_name,
    lm.created_at as latest_message_at,
    ct.created_at as thread_created_at
  from public.chat_threads ct
  join public.yatras y on y.id = ct.yatra_id
  join public.organisers o on o.id = y.organiser_id
  join public.destinations d on d.id = y.destination_id
  join public.cities sc on sc.id = y.starting_city_id
  left join lateral (
    select m.id, m.body, m.attachment_path, m.is_announcement, m.sender_id, m.created_at
    from public.chat_messages m
    where m.thread_id = ct.id
    order by m.created_at desc
    limit 1
  ) lm on true
  left join public.profiles p on p.id = lm.sender_id
  where y.organiser_id = v_org_id
    and y.status <> 'draft'
    and y.temp_data_deleted_at is null
    and not (
      y.status = 'completed'
      and y.data_deletion_at is not null
      and y.data_deletion_at <= now()
    )
  order by coalesce(lm.created_at, ct.created_at) desc;
end;
$$;

revoke all on function public.list_organiser_group_chats() from public, anon;
grant execute on function public.list_organiser_group_chats() to authenticated;

-- 3. Exclude expired/deleted Yatra threads from traveller chat_threads select policy as well.
drop policy if exists chat_threads_select on public.chat_threads;
create policy chat_threads_select on public.chat_threads
  for select to authenticated
  using (
    public.is_admin()
    or (
      public.is_chat_member(id)
      and not exists (
        select 1 from public.yatras y
        where y.id = chat_threads.yatra_id
          and (
            y.temp_data_deleted_at is not null
            or (
              y.status = 'completed'
              and y.data_deletion_at is not null
              and y.data_deletion_at <= now()
            )
          )
      )
    )
  );

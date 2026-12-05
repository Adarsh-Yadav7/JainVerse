-- Migration 012: Yatra Data Export, Payment Proofs, & 72-Hour Automated Retention/Deletion

-- 1. Enable scheduling & async HTTP extensions for backend retention automation.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 2. Schema additions on yatras and payments (placed before storage RLS policies that reference pay.proof_path).
alter table public.yatras
  add column if not exists data_deletion_at timestamptz,
  add column if not exists temp_data_deleted_at timestamptz;

alter table public.payments
  add column if not exists proof_path text,
  add column if not exists transaction_reference text,
  add column if not exists verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'verified', 'rejected')),
  add column if not exists verified_at timestamptz,
  add column if not exists verified_by uuid references public.profiles (id),
  add column if not exists verification_note text,
  add column if not exists proof_deleted_at timestamptz;

-- Mark gateway-captured payments as verified if applicable while leaving QR payments explicit.
update public.payments
set verification_status = 'verified',
    verified_at = coalesce(verified_at, created_at)
where provider = 'razorpay'
  and status = 'successful'
  and verification_status = 'unverified';

-- 3. Private storage buckets for traveller payment proofs and secure Yatra PDF exports.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('payment-proofs', 'payment-proofs', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('yatra-exports', 'yatra-exports', false, 52428800, array['application/pdf'])
on conflict (id) do nothing;

drop policy if exists payment_proofs_insert on storage.objects;
create policy payment_proofs_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'payment-proofs'
    and public.is_active_account()
    and split_part(name, '/', 1) = auth.uid()::text
  );

drop policy if exists payment_proofs_select on storage.objects;
create policy payment_proofs_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'payment-proofs'
    and (
      public.is_admin()
      or split_part(name, '/', 1) = auth.uid()::text
      or exists (
        select 1
        from public.payments pay
        join public.yatras y on y.id = pay.yatra_id
        where pay.proof_path = storage.objects.name
          and y.organiser_id = public.my_organiser_id()
      )
    )
  );

drop policy if exists payment_proofs_delete on storage.objects;
create policy payment_proofs_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'payment-proofs' and public.is_admin());

drop policy if exists yatra_exports_select on storage.objects;
create policy yatra_exports_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'yatra-exports'
    and (
      public.is_admin()
      or (
        public.my_organiser_id() is not null
        and split_part(name, '/', 1) = public.my_organiser_id()::text
      )
    )
  );

drop policy if exists yatra_exports_delete on storage.objects;
create policy yatra_exports_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'yatra-exports' and public.is_admin());

-- 4. Retention job tracking, notification deduplication, and export log tables.
create table if not exists public.yatra_retention_jobs (
  id uuid primary key default gen_random_uuid(),
  yatra_id uuid not null unique references public.yatras (id) on delete cascade,
  completed_at timestamptz not null,
  delete_after timestamptz not null,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'processing', 'completed', 'failed', 'cancelled')),
  retry_count integer not null default 0,
  last_error text,
  last_attempted_at timestamptz,
  executed_at timestamptz,
  deleted_payment_proofs_count integer not null default 0,
  deleted_chat_messages_count integer not null default 0,
  deleted_storage_files_count integer not null default 0,
  admin_alerted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_yatra_retention_jobs_due
  on public.yatra_retention_jobs (status, delete_after);

create table if not exists public.yatra_retention_notifications (
  id uuid primary key default gen_random_uuid(),
  yatra_id uuid not null references public.yatras (id) on delete cascade,
  stage text not null check (stage in ('completed_notice', 'reminder_24h', 'reminder_3h', 'deleted_notice')),
  scheduled_deadline timestamptz,
  sent_at timestamptz not null default now(),
  unique (yatra_id, stage)
);

create table if not exists public.yatra_exports (
  id uuid primary key default gen_random_uuid(),
  yatra_id uuid not null references public.yatras (id) on delete cascade,
  organiser_id uuid not null references public.organisers (id) on delete cascade,
  exported_by uuid not null references public.profiles (id),
  storage_path text not null,
  participant_count integer not null default 0,
  verified_payments_count integer not null default 0,
  total_payment_amount numeric(12, 2) not null default 0,
  message_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_yatra_exports_yatra on public.yatra_exports (yatra_id, created_at desc);

alter table public.yatra_retention_jobs enable row level security;
alter table public.yatra_retention_notifications enable row level security;
alter table public.yatra_exports enable row level security;

grant select on public.yatra_retention_jobs to authenticated;
grant select on public.yatra_retention_notifications to authenticated;
grant select on public.yatra_exports to authenticated;

drop policy if exists yatra_retention_jobs_select on public.yatra_retention_jobs;
create policy yatra_retention_jobs_select on public.yatra_retention_jobs
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.yatras y
      where y.id = yatra_retention_jobs.yatra_id
        and y.organiser_id = public.my_organiser_id()
    )
  );

drop policy if exists yatra_retention_notifications_select on public.yatra_retention_notifications;
create policy yatra_retention_notifications_select on public.yatra_retention_notifications
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.yatras y
      where y.id = yatra_retention_notifications.yatra_id
        and y.organiser_id = public.my_organiser_id()
    )
  );

drop policy if exists yatra_exports_table_select on public.yatra_exports;
create policy yatra_exports_table_select on public.yatra_exports
  for select to authenticated
  using (
    public.is_admin()
    or organiser_id = public.my_organiser_id()
  );

-- 5. IST formatting & deduplicated retention notification helper.
create or replace function public.format_ist_date(p_ts timestamptz)
returns text
language sql
immutable
as $$
  select trim(regexp_replace(to_char(p_ts at time zone 'Asia/Kolkata', 'FMDD Month YYYY'), '\s+', ' ', 'g'));
$$;

create or replace function public.format_ist_time(p_ts timestamptz)
returns text
language sql
immutable
as $$
  select to_char(p_ts at time zone 'Asia/Kolkata', 'FMHH12:MI AM');
$$;

create or replace function public.send_yatra_retention_notification(
  p_yatra_id uuid,
  p_stage text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yatra record;
  v_inserted_id uuid;
  v_date_str text;
  v_time_str text;
  v_title text;
  v_body text;
begin
  select y.id, y.name, y.data_deletion_at, y.completed_at, o.profile_id as org_user_id
  into v_yatra
  from public.yatras y
  join public.organisers o on o.id = y.organiser_id
  where y.id = p_yatra_id;

  if not found or v_yatra.org_user_id is null then
    return false;
  end if;

  if v_yatra.data_deletion_at is null and p_stage <> 'deleted_notice' then
    return false;
  end if;

  insert into public.yatra_retention_notifications (yatra_id, stage, scheduled_deadline)
  values (p_yatra_id, p_stage, v_yatra.data_deletion_at)
  on conflict (yatra_id, stage) do nothing
  returning id into v_inserted_id;

  if v_inserted_id is null then
    return false;
  end if;

  if v_yatra.data_deletion_at is not null then
    v_date_str := public.format_ist_date(v_yatra.data_deletion_at);
    v_time_str := public.format_ist_time(v_yatra.data_deletion_at);
  end if;

  case p_stage
    when 'completed_notice' then
      v_title := 'Export Yatra data · ' || v_yatra.name;
      v_body := 'Your Yatra ' || v_yatra.name ||
        ' has been completed. Its payment screenshots and group chat data will be permanently deleted on ' ||
        v_date_str || ' at ' || v_time_str ||
        '. Export your Yatra data before then if you wish to keep a copy.';
    when 'reminder_24h' then
      v_title := '24h reminder · ' || v_yatra.name;
      v_body := 'Reminder: Data related to ' || v_yatra.name ||
        ' will be permanently deleted tomorrow at ' || v_time_str ||
        '. Export your Yatra data before the deadline if required.';
    when 'reminder_3h' then
      v_title := 'Final reminder · ' || v_yatra.name;
      v_body := 'Final reminder: Payment screenshots and group chat data related to ' || v_yatra.name ||
        ' will be permanently deleted in 3 hours. Export your data now if you wish to retain a copy.';
    when 'deleted_notice' then
      v_title := 'Temporary data deleted · ' || v_yatra.name;
      v_body := 'Temporary data related to ' || v_yatra.name ||
        ' has been permanently deleted as scheduled.';
    else
      return false;
  end case;

  perform public.notify_user(
    v_yatra.org_user_id,
    'general',
    v_title,
    v_body,
    jsonb_build_object(
      'event', 'yatra_retention_' || p_stage,
      'yatra_id', v_yatra.id,
      'yatra_name', v_yatra.name,
      'data_deletion_at', v_yatra.data_deletion_at
    )
  );

  return true;
end;
$$;

revoke all on function public.send_yatra_retention_notification(uuid, text) from public, anon, authenticated;

-- 6. Completion deadline & retention job triggers (72h from actual completion timestamp).
create or replace function public.sync_yatra_retention_deadline()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'completed' then
    new.completed_at := coalesce(new.completed_at, now());
    if tg_op = 'INSERT'
       or old.status is distinct from 'completed'
       or (new.completed_at is distinct from old.completed_at and new.temp_data_deleted_at is null)
       or new.data_deletion_at is null then
      new.data_deletion_at := new.completed_at + interval '72 hours';
    end if;
  elsif tg_op = 'UPDATE' and old.status = 'completed' and new.status <> 'completed' then
    if new.temp_data_deleted_at is null then
      new.data_deletion_at := null;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists sync_yatra_retention_deadline on public.yatras;
create trigger sync_yatra_retention_deadline
  before insert or update of status, completed_at on public.yatras
  for each row
  execute function public.sync_yatra_retention_deadline();

create or replace function public.schedule_yatra_retention_after()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'completed' and new.temp_data_deleted_at is null and new.data_deletion_at is not null then
    -- If completion timestamp legitimately shifted before deletion, reset pre-deletion reminder stages cleanly.
    if tg_op = 'UPDATE'
       and old.completed_at is distinct from new.completed_at
       and old.temp_data_deleted_at is null then
      delete from public.yatra_retention_notifications
      where yatra_id = new.id
        and stage in ('completed_notice', 'reminder_24h', 'reminder_3h');
    end if;

    insert into public.yatra_retention_jobs (
      yatra_id, completed_at, delete_after, status, last_error, updated_at
    )
    values (
      new.id, new.completed_at, new.data_deletion_at, 'scheduled', null, now()
    )
    on conflict (yatra_id) do update
      set completed_at = excluded.completed_at,
          delete_after = excluded.delete_after,
          status = case
            when public.yatra_retention_jobs.status = 'completed' then 'completed'
            else 'scheduled'
          end,
          last_error = case
            when public.yatra_retention_jobs.status = 'completed' then public.yatra_retention_jobs.last_error
            else null
          end,
          updated_at = now();

    perform public.send_yatra_retention_notification(new.id, 'completed_notice');
  elsif tg_op = 'UPDATE' and old.status = 'completed' and new.status <> 'completed' then
    update public.yatra_retention_jobs
    set status = 'cancelled',
        updated_at = now()
    where yatra_id = new.id
      and status in ('scheduled', 'failed');
  end if;
  return null;
end;
$$;

drop trigger if exists schedule_yatra_retention_after on public.yatras;
create trigger schedule_yatra_retention_after
  after insert or update of status, completed_at, data_deletion_at on public.yatras
  for each row
  execute function public.schedule_yatra_retention_after();

-- Backfill any pre-existing completed Yatras without disrupting completed timestamps.
update public.yatras
set completed_at = coalesce(completed_at, updated_at, now()),
    data_deletion_at = coalesce(data_deletion_at, coalesce(completed_at, updated_at, now()) + interval '72 hours')
where status = 'completed'
  and (data_deletion_at is null or completed_at is null);

insert into public.yatra_retention_jobs (yatra_id, completed_at, delete_after, status)
select id, completed_at, data_deletion_at,
  case when temp_data_deleted_at is not null then 'completed' else 'scheduled' end
from public.yatras
where status = 'completed'
  and completed_at is not null
  and data_deletion_at is not null
on conflict (yatra_id) do nothing;

-- 7. Scheduled notification dispatcher & idempotent job claim/completion/failure RPCs.
create or replace function public.dispatch_yatra_retention_notifications()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row record;
  v_sent integer := 0;
begin
  for v_row in
    select y.id, y.data_deletion_at
    from public.yatras y
    where y.status = 'completed'
      and y.temp_data_deleted_at is null
      and y.data_deletion_at is not null
      and y.data_deletion_at > now()
  loop
    if now() >= v_row.data_deletion_at - interval '24 hours' then
      if public.send_yatra_retention_notification(v_row.id, 'reminder_24h') then
        v_sent := v_sent + 1;
      end if;
    end if;

    if now() >= v_row.data_deletion_at - interval '3 hours' then
      if public.send_yatra_retention_notification(v_row.id, 'reminder_3h') then
        v_sent := v_sent + 1;
      end if;
    end if;
  end loop;

  return v_sent;
end;
$$;

revoke all on function public.dispatch_yatra_retention_notifications() from public, anon, authenticated;
grant execute on function public.dispatch_yatra_retention_notifications() to service_role;

create or replace function public.claim_due_yatra_retention_jobs(p_limit integer default 25)
returns table (
  job_id uuid,
  yatra_id uuid,
  yatra_name text,
  delete_after timestamptz,
  payment_proof_paths text[],
  chat_file_paths text[],
  export_file_paths text[]
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job record;
begin
  for v_job in
    select j.id, j.yatra_id, y.name as yatra_name, j.delete_after
    from public.yatra_retention_jobs j
    join public.yatras y on y.id = j.yatra_id
    where (
      j.status in ('scheduled', 'failed')
      or (j.status = 'processing' and j.last_attempted_at < now() - interval '15 minutes')
    )
      and j.delete_after <= now()
      and y.status = 'completed'
      and y.temp_data_deleted_at is null
    order by j.delete_after asc
    limit greatest(coalesce(p_limit, 25), 1)
    for update of j skip locked
  loop
    update public.yatra_retention_jobs
    set status = 'processing',
        last_attempted_at = now(),
        updated_at = now()
    where id = v_job.id;

    job_id := v_job.id;
    yatra_id := v_job.yatra_id;
    yatra_name := v_job.yatra_name;
    delete_after := v_job.delete_after;

    select coalesce(array_agg(distinct pay.proof_path), array[]::text[])
    into payment_proof_paths
    from public.payments pay
    where pay.yatra_id = v_job.yatra_id
      and pay.proof_path is not null
      and trim(pay.proof_path) <> '';

    select coalesce(array_agg(distinct cm.attachment_path), array[]::text[])
    into chat_file_paths
    from public.chat_messages cm
    join public.chat_threads ct on ct.id = cm.thread_id
    where ct.yatra_id = v_job.yatra_id
      and cm.attachment_path is not null
      and trim(cm.attachment_path) <> '';

    select coalesce(array_agg(distinct ye.storage_path), array[]::text[])
    into export_file_paths
    from public.yatra_exports ye
    where ye.yatra_id = v_job.yatra_id
      and ye.storage_path is not null
      and trim(ye.storage_path) <> '';

    return next;
  end loop;
end;
$$;

revoke all on function public.claim_due_yatra_retention_jobs(integer) from public, anon, authenticated;
grant execute on function public.claim_due_yatra_retention_jobs(integer) to service_role;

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

  -- Permanently delete all Yatra group chat messages (cascades chat_reports).
  delete from public.chat_messages cm
  using public.chat_threads ct
  where cm.thread_id = ct.id
    and ct.yatra_id = p_yatra_id;
  get diagnostics v_deleted_messages = row_count;

  -- Permanently clear temporary payment screenshot proof references ONLY.
  -- Retained payment financial records, amounts, receipts, bookings, reviews, and galleries stay intact.
  update public.payments
  set proof_path = null,
      proof_deleted_at = now()
  where yatra_id = p_yatra_id
    and proof_path is not null;
  get diagnostics v_deleted_proofs = row_count;

  -- Clear references to expired temporary PDF export storage files.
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

  insert into public.audit_logs (actor_id, action, target_type, target_id, metadata)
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

  insert into public.audit_logs (actor_id, action, target_type, target_id, metadata)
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

-- 8. Payment verification & updated list_yatra_payments for Organiser screen + proof inspection.
drop function if exists public.list_yatra_payments(uuid);
create or replace function public.list_yatra_payments(p_yatra_id uuid)
returns table (
  id uuid,
  full_name text,
  amount numeric,
  status public.payment_status,
  provider text,
  receipt_number text,
  refund_requested boolean,
  note text,
  created_at timestamptz,
  proof_path text,
  transaction_reference text,
  verification_status text,
  verified_at timestamptz,
  verified_by_name text,
  verification_note text,
  proof_deleted_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() and not exists (
    select 1 from public.yatras y
    where y.id = p_yatra_id and y.organiser_id = public.my_organiser_id()
  ) then
    raise exception 'Forbidden';
  end if;

  return query
  select
    pay.id,
    p.full_name,
    pay.amount,
    pay.status,
    pay.provider,
    pay.receipt_number,
    pay.refund_requested,
    pay.note,
    pay.created_at,
    pay.proof_path,
    pay.transaction_reference,
    pay.verification_status,
    pay.verified_at,
    vp.full_name as verified_by_name,
    pay.verification_note,
    pay.proof_deleted_at
  from public.payments pay
  join public.profiles p on p.id = pay.user_id
  left join public.profiles vp on vp.id = pay.verified_by
  where pay.yatra_id = p_yatra_id
  order by pay.created_at desc;
end;
$$;

revoke all on function public.list_yatra_payments(uuid) from public, anon;
grant execute on function public.list_yatra_payments(uuid) to authenticated;

create or replace function public.verify_yatra_payment_submission(
  p_payment_id uuid,
  p_verification_status text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pay public.payments;
  v_org_id uuid;
begin
  if p_verification_status not in ('verified', 'unverified', 'rejected') then
    raise exception 'Invalid verification status';
  end if;

  select pay.*
  into v_pay
  from public.payments pay
  where pay.id = p_payment_id;

  if not found then
    raise exception 'Payment record not found';
  end if;

  select y.organiser_id
  into v_org_id
  from public.yatras y
  where y.id = v_pay.yatra_id;

  if not public.is_admin() and v_org_id is distinct from public.my_organiser_id() then
    raise exception 'Forbidden';
  end if;

  update public.payments
  set verification_status = p_verification_status,
      verified_at = case when p_verification_status = 'verified' then now() else null end,
      verified_by = case when p_verification_status = 'verified' then auth.uid() else null end,
      verification_note = nullif(trim(coalesce(p_note, '')), '')
  where id = p_payment_id;

  perform public.write_audit(
    'verify_yatra_payment_submission',
    'payment',
    p_payment_id,
    jsonb_build_object('verification_status', p_verification_status)
  );
end;
$$;

revoke all on function public.verify_yatra_payment_submission(uuid, text, text) from public, anon;
grant execute on function public.verify_yatra_payment_submission(uuid, text, text) to authenticated;

-- 9. Helper invoked by pg_cron to call process-yatra-retention Edge Function if Vault secrets are configured.
create or replace function public.invoke_yatra_retention_worker()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url
  from vault.decrypted_secrets
  where name = 'yatra_retention_worker_url'
  limit 1;

  select decrypted_secret into v_secret
  from vault.decrypted_secrets
  where name = 'yatra_retention_worker_secret'
  limit 1;

  if v_url is not null and v_secret is not null then
    perform net.http_post(
      url := v_url,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', v_secret
      ),
      body := '{}'::jsonb
    );
  end if;
end;
$$;

revoke all on function public.invoke_yatra_retention_worker() from public, anon, authenticated;

-- Schedule notification checks & retention worker safely without duplicate cron entries.
do $$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid from cron.job
    where jobname in ('jainverse_retention_notifications', 'jainverse_retention_worker')
  loop
    perform cron.unschedule(v_job_id);
  end loop;

  perform cron.schedule(
    'jainverse_retention_notifications',
    '*/10 * * * *',
    'select public.dispatch_yatra_retention_notifications();'
  );

  perform cron.schedule(
    'jainverse_retention_worker',
    '*/15 * * * *',
    'select public.invoke_yatra_retention_worker();'
  );
exception when others then
  raise notice 'Skipping pg_cron schedule registration: %', sqlerrm;
end $$;

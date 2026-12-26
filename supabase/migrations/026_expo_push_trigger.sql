-- 026_expo_push_trigger.sql
-- Enables instant Expo Push delivery by invoking the send-notification Edge Function
-- via pg_net whenever new rows are inserted into public.notification_jobs.

-- 1. Partial index so draining/checking pending push jobs stays fast.
create index if not exists notification_jobs_pending_idx
  on public.notification_jobs (created_at)
  where status = 'pending';

-- 2. Mark legacy pre-push backlog jobs so historical test alerts do not blast devices.
update public.notification_jobs
set status = 'skipped_backlog'
where status = 'pending';

-- 3. Ensure pg_net is available (wrapped safely for local environments without pg_net).
do $$
begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'Skipping pg_net extension creation: %', sqlerrm;
end $$;

-- 4. Statement-level trigger helper: one HTTP call per INSERT statement (handles bulk
--    new-Yatra fan-outs in a single Expo Push batch instead of N parallel requests).
create or replace function public.trigger_send_push_notifications()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text;
  v_secret text;
  v_headers jsonb;
begin
  if not exists (
    select 1 from public.notification_jobs where status = 'pending' limit 1
  ) then
    return null;
  end if;

  -- Optional Vault overrides (if push_worker_url / push_worker_secret are configured).
  begin
    select decrypted_secret into v_url
    from vault.decrypted_secrets
    where name = 'push_worker_url'
    limit 1;

    select decrypted_secret into v_secret
    from vault.decrypted_secrets
    where name = 'push_worker_secret'
    limit 1;
  exception when others then
    v_url := null;
    v_secret := null;
  end;

  if v_url is null or btrim(v_url) = '' then
    v_url := 'https://foggmrkwkqjziqxrrbtv.supabase.co/functions/v1/send-notification';
  end if;

  v_headers := jsonb_build_object('Content-Type', 'application/json');
  if v_secret is not null and btrim(v_secret) <> '' then
    v_headers := v_headers || jsonb_build_object('x-push-secret', v_secret);
  end if;

  -- Never let push dispatch failures roll back bookings, payments, or Yatra publishing.
  begin
    perform net.http_post(
      url := v_url,
      headers := v_headers,
      body := '{}'::jsonb
    );
  exception when others then
    raise notice 'Push worker dispatch skipped: %', sqlerrm;
  end;

  return null;
end;
$$;

revoke all on function public.trigger_send_push_notifications() from public, anon, authenticated;

drop trigger if exists notification_jobs_send_push on public.notification_jobs;
create trigger notification_jobs_send_push
  after insert on public.notification_jobs
  for each statement
  execute function public.trigger_send_push_notifications();

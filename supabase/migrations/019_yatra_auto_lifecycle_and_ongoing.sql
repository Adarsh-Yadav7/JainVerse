-- Migration 019: Automatic Published -> Ongoing -> Completed Yatra lifecycle,
-- pre-departure edit/interest locks, and organiser complete/cancel restrictions.

-- 1. Automatic calendar-driven Yatra status transitions (IST / Asia/Kolkata).
--    - 'published' / 'registration_closed' -> 'ongoing' when departure_date <= today_ist <= return_date
--    - 'published' / 'registration_closed' / 'ongoing' -> 'completed' when return_date < today_ist
--    Transitioning to 'completed' sets completed_at = coalesce(completed_at, now()),
--    which fires existing 72-hour retention triggers automatically.
create or replace function public.sync_yatra_lifecycle_statuses(p_yatra_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today_ist date := (now() at time zone 'Asia/Kolkata')::date;
  v_ongoing_count integer := 0;
  v_completed_count integer := 0;
begin
  perform set_config('jain.allow_status', 'on', true);

  update public.yatras
  set status = 'ongoing',
      updated_at = now()
  where (p_yatra_id is null or id = p_yatra_id)
    and status in ('published', 'registration_closed')
    and departure_date <= v_today_ist
    and return_date >= v_today_ist;
  get diagnostics v_ongoing_count = row_count;

  update public.yatras
  set status = 'completed',
      completed_at = coalesce(completed_at, now()),
      updated_at = now()
  where (p_yatra_id is null or id = p_yatra_id)
    and status in ('published', 'registration_closed', 'ongoing')
    and return_date < v_today_ist;
  get diagnostics v_completed_count = row_count;

  return v_ongoing_count + v_completed_count;
end;
$$;

revoke all on function public.sync_yatra_lifecycle_statuses(uuid) from public, anon;
grant execute on function public.sync_yatra_lifecycle_statuses(uuid) to authenticated, service_role;

-- Backfill any existing Yatras whose dates have already started or ended.
select public.sync_yatra_lifecycle_statuses(null);

-- Schedule automatic lifecycle transitions every 5 minutes via pg_cron.
do $$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid from cron.job
    where jobname = 'jainverse_yatra_auto_lifecycle'
  loop
    perform cron.unschedule(v_job_id);
  end loop;

  perform cron.schedule(
    'jainverse_yatra_auto_lifecycle',
    '*/5 * * * *',
    'select public.sync_yatra_lifecycle_statuses(null);'
  );
exception when others then
  raise notice 'Skipping pg_cron schedule registration for jainverse_yatra_auto_lifecycle: %', sqlerrm;
end $$;

-- 2. Include 'ongoing' in read RLS policies for Yatras, itinerary days, and images.
drop policy if exists yatras_select on public.yatras;
create policy yatras_select on public.yatras
  for select to authenticated
  using (
    status = 'published'
    or status = 'ongoing'
    or status = 'registration_closed'
    or status = 'completed'
    or public.is_admin()
    or organiser_id = public.my_organiser_id()
  );

drop policy if exists yatra_days_all on public.yatra_days;
create policy yatra_days_all on public.yatra_days
  for all to authenticated
  using (
    exists (
      select 1 from public.yatras y
      where y.id = yatra_days.yatra_id
        and (
          y.status in ('published', 'ongoing', 'registration_closed', 'completed')
          or y.organiser_id = public.my_organiser_id()
          or public.is_admin()
        )
    )
  )
  with check (
    exists (
      select 1 from public.yatras y
      where y.id = yatra_days.yatra_id
        and (y.organiser_id = public.my_organiser_id() or public.is_admin())
    )
  );

drop policy if exists yatra_images_all on public.yatra_images;
create policy yatra_images_all on public.yatra_images
  for all to authenticated
  using (
    exists (
      select 1 from public.yatras y
      where y.id = yatra_images.yatra_id
        and (
          y.status in ('published', 'ongoing', 'registration_closed', 'completed')
          or y.organiser_id = public.my_organiser_id()
          or public.is_admin()
        )
    )
  )
  with check (
    exists (
      select 1 from public.yatras y
      where y.id = yatra_images.yatra_id
        and (y.organiser_id = public.my_organiser_id() or public.is_admin())
    )
  );

-- 3. Lock Yatra & itinerary edits once a published Yatra reaches its departure date (or is ongoing/completed/cancelled).
create or replace function public.guard_yatra_status()
returns trigger
language plpgsql
as $$
declare
  v_today_ist date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' and current_setting('jain.allow_status', true) is distinct from 'on' then
      raise exception 'New Yatras must start as draft or use publish_yatra()';
    end if;
  elsif tg_op = 'UPDATE' then
    if new.status is distinct from old.status
       and current_setting('jain.allow_status', true) is distinct from 'on' then
      raise exception 'Use publish_yatra() or set_yatra_lifecycle() to change Yatra status';
    end if;

    if current_setting('jain.allow_status', true) is distinct from 'on'
       and auth.uid() is not null
       and not public.is_admin() then
      if old.status in ('ongoing', 'completed', 'cancelled')
         or (old.status in ('published', 'registration_closed') and old.departure_date <= v_today_ist) then
        raise exception 'Yatra details and itinerary cannot be edited once the Yatra has started or completed';
      end if;
    end if;

    new.updated_at := now();
  end if;
  return new;
end;
$$;

create or replace function public.guard_yatra_days_edit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yatra_id uuid := coalesce(new.yatra_id, old.yatra_id);
  v_yatra public.yatras;
  v_today_ist date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if current_setting('jain.allow_status', true) = 'on'
     or auth.uid() is null
     or public.is_admin() then
    return coalesce(new, old);
  end if;

  select * into v_yatra from public.yatras where id = v_yatra_id;
  if found then
    if v_yatra.status in ('ongoing', 'completed', 'cancelled')
       or (v_yatra.status in ('published', 'registration_closed') and v_yatra.departure_date <= v_today_ist) then
      raise exception 'Itinerary cannot be edited once the Yatra has started or completed';
    end if;
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists yatra_days_guard_edit on public.yatra_days;
create trigger yatra_days_guard_edit
  before insert or update or delete on public.yatra_days
  for each row execute function public.guard_yatra_days_edit();

-- 4. Lock {yatraId}/* cover/QR/PDF media writes once the Yatra has started or completed.
--    Post-Yatra gallery uploads (gallery/{yatraId}/*) remain strictly gated to 'completed'.
create or replace function public.can_write_yatra_media(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_org_id uuid;
  v_seg1 text;
  v_seg2 text;
  v_seg3 text;
  v_yatra_id uuid;
  v_today_ist date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if v_uid is null or coalesce(trim(p_name), '') = '' or position('..' in p_name) > 0 then
    return false;
  end if;

  if public.is_admin() then
    return true;
  end if;

  -- 1. Own profile photo path (strictly scoped to caller's auth.uid()).
  if p_name ~* ('^profiles/' || v_uid::text || '(\.(jpg|jpeg|png|webp)|/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp))$') then
    return true;
  end if;

  v_org_id := public.my_organiser_id();
  if v_org_id is null then
    return false;
  end if;

  -- 2. Organiser logo uploads (organisers/{orgId}/{file}, or legacy organisers/{file} if not owned by another user).
  if p_name ~* ('^organisers/' || v_org_id::text || '/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$') then
    return true;
  end if;
  if p_name ~* '^organisers/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$' then
    return not exists (
      select 1 from storage.objects so
      where so.bucket_id = 'yatra-media'
        and so.name = p_name
        and so.owner is distinct from v_uid
    );
  end if;

  v_seg1 := split_part(p_name, '/', 1);
  v_seg2 := split_part(p_name, '/', 2);
  v_seg3 := split_part(p_name, '/', 3);

  -- 3. Completed Yatra gallery photos: gallery/{yatraId}/{filename}
  if v_seg1 = 'gallery'
     and v_seg2 ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and p_name ~* '^gallery/[0-9a-f-]+/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$' then
    v_yatra_id := v_seg2::uuid;
    return exists (
      select 1 from public.yatras y
      where y.id = v_yatra_id
        and y.organiser_id = v_org_id
        and y.status = 'completed'
        and y.completed_at is not null
        and y.return_date <= v_today_ist
    ) and not exists (
      select 1 from public.organiser_yatra_galleries g
      where g.yatra_id = v_yatra_id and g.status = 'hidden'
    );
  end if;

  -- 4. Own Yatra cover / QR / itinerary PDF path: {yatraId}/{filename}
  --    Editable only before the Yatra starts (not in ongoing/completed/cancelled).
  if v_seg1 ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and v_seg3 = ''
     and p_name ~* '^[0-9a-f-]+/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp|pdf)$' then
    v_yatra_id := v_seg1::uuid;
    return exists (
      select 1 from public.yatras y
      where y.id = v_yatra_id
        and y.organiser_id = v_org_id
        and y.status not in ('ongoing', 'completed', 'cancelled')
        and not (
          y.status in ('published', 'registration_closed')
          and y.departure_date <= v_today_ist
        )
    );
  end if;

  return false;
end;
$$;

-- 5. Update publish_yatra so publishing on departure_date transitions straight to 'ongoing',
--    and update set_yatra_lifecycle so organisers cannot manually mark completed or cancel Yatras.
create or replace function public.publish_yatra(p_yatra_id uuid)
returns public.yatra_status
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yatra public.yatras;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_next_status public.yatra_status;
begin
  select * into v_yatra from public.yatras where id = p_yatra_id for update;
  if not found then
    raise exception 'Yatra not found';
  end if;
  if not public.is_admin() and v_yatra.organiser_id is distinct from public.my_organiser_id() then
    raise exception 'Forbidden';
  end if;
  if v_yatra.is_hidden and not public.is_admin() then
    raise exception 'This Yatra was hidden by an administrator';
  end if;
  if v_yatra.status not in ('draft', 'pending_review') and not public.is_admin() then
    raise exception 'This Yatra cannot be published from its current status';
  end if;
  if v_yatra.departure_date < v_today and not public.is_admin() then
    raise exception 'Departure date cannot be earlier than today''s date';
  end if;

  if v_yatra.return_date < v_today then
    v_next_status := 'completed';
  elsif v_yatra.departure_date <= v_today then
    v_next_status := 'ongoing';
  else
    v_next_status := 'published';
  end if;

  perform set_config('jain.allow_status', 'on', true);
  update public.yatras
  set status = v_next_status,
      is_hidden = false,
      published_at = coalesce(published_at, now()),
      completed_at = case when v_next_status = 'completed' then coalesce(completed_at, now()) else completed_at end,
      updated_at = now()
  where id = p_yatra_id;

  perform public.ensure_yatra_chat(p_yatra_id);
  perform public.write_audit('publish_yatra', 'yatra', p_yatra_id, jsonb_build_object('status', v_next_status));
  return v_next_status;
end;
$$;

revoke all on function public.publish_yatra(uuid) from public, anon;
grant execute on function public.publish_yatra(uuid) to authenticated;

create or replace function public.set_yatra_lifecycle(p_yatra_id uuid, p_status public.yatra_status)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yatra public.yatras;
  v_booking record;
  v_today_ist date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if p_status not in ('registration_closed', 'cancelled', 'completed', 'published', 'ongoing', 'draft') then
    raise exception 'Unsupported status';
  end if;

  select * into v_yatra from public.yatras where id = p_yatra_id for update;
  if not found then
    raise exception 'Yatra not found';
  end if;
  if not public.is_admin() and v_yatra.organiser_id is distinct from public.my_organiser_id() then
    raise exception 'Forbidden';
  end if;

  if not public.is_admin() then
    if p_status in ('completed', 'cancelled', 'ongoing') then
      raise exception 'Yatras move to ongoing and completed automatically based on dates and cannot be cancelled by organisers';
    end if;
    if p_status = 'published' then
      raise exception 'Use publish_yatra()';
    end if;
    if v_yatra.status in ('ongoing', 'completed', 'cancelled') then
      raise exception 'Lifecycle cannot be changed once the Yatra is ongoing, completed, or cancelled';
    end if;
    if p_status = 'registration_closed' and v_yatra.departure_date <= v_today_ist then
      raise exception 'Registration closes automatically when the Yatra starts';
    end if;
  end if;

  if p_status = 'completed' then
    if v_yatra.status = 'completed' then
      return;
    end if;
    if v_yatra.status not in ('published', 'ongoing', 'registration_closed') then
      raise exception 'Only published, ongoing, or registration-closed Yatras can be completed';
    end if;
  end if;

  perform set_config('jain.allow_status', 'on', true);
  update public.yatras
  set status = p_status,
      published_at = case when p_status = 'published' then coalesce(published_at, now()) else published_at end,
      completed_at = case when p_status = 'completed' then coalesce(completed_at, now()) else completed_at end,
      updated_at = now()
  where id = p_yatra_id;

  if p_status in ('published', 'ongoing') then
    perform public.ensure_yatra_chat(p_yatra_id);
  end if;

  if p_status = 'cancelled' then
    for v_booking in
      select b.user_id from public.bookings b
      where b.yatra_id = p_yatra_id and b.status = 'confirmed'
    loop
      perform public.notify_user(
        v_booking.user_id, 'travel', 'Yatra cancelled',
        v_yatra.name || ' was cancelled. The organiser will manage refunds.',
        jsonb_build_object('yatra_id', p_yatra_id)
      );
    end loop;
  end if;

  perform public.write_audit('set_yatra_lifecycle', 'yatra', p_yatra_id, jsonb_build_object('status', p_status));
end;
$$;

revoke all on function public.set_yatra_lifecycle(uuid, public.yatra_status) from public, anon;
grant execute on function public.set_yatra_lifecycle(uuid, public.yatra_status) to authenticated;

-- 6. Stop interest requests, approvals, and waitlist invitations once a Yatra has started (ongoing).
create or replace function public.submit_interest(p_yatra_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yatra public.yatras;
  v_missing text[];
  v_id uuid;
  v_org_user uuid;
  v_today_ist date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if not public.is_active_account() then
    raise exception 'Account is inactive';
  end if;

  v_missing := public.missing_profile_fields(auth.uid());
  if coalesce(array_length(v_missing, 1), 0) > 0 then
    raise exception 'Complete your profile before expressing interest (missing: %)', array_to_string(v_missing, ', ')
      using detail = array_to_string(v_missing, ','), hint = 'PROFILE_INCOMPLETE';
  end if;

  select * into v_yatra from public.yatras where id = p_yatra_id;
  if not found or v_yatra.status <> 'published' then
    raise exception 'This Yatra is not open for interest';
  end if;
  if v_yatra.departure_date <= v_today_ist then
    raise exception 'This Yatra has already started';
  end if;

  if exists (
    select 1 from public.interest_requests
    where user_id = auth.uid()
      and yatra_id = p_yatra_id
      and status in ('submitted', 'approved', 'waitlisted', 'confirmed')
  ) then
    raise exception 'You already have an active request for this Yatra';
  end if;

  insert into public.interest_requests (user_id, yatra_id, status)
  values (auth.uid(), p_yatra_id, 'submitted')
  returning id into v_id;

  perform public.notify_user(
    auth.uid(), 'booking', 'Request submitted',
    'Your interest for ' || v_yatra.name || ' was sent to the organiser.',
    jsonb_build_object('interest_id', v_id, 'yatra_id', p_yatra_id)
  );

  select o.profile_id into v_org_user
  from public.organisers o
  where o.id = v_yatra.organiser_id;

  perform public.notify_user(
    v_org_user, 'booking', 'New interest request',
    'Someone is interested in ' || v_yatra.name || '.',
    jsonb_build_object('interest_id', v_id, 'yatra_id', p_yatra_id)
  );

  return v_id;
end;
$$;

create or replace function public.review_interest(
  p_interest_id uuid,
  p_action text,
  p_reason text default null
)
returns public.interest_status
language plpgsql
security definer
set search_path = public
as $$
declare
  v_interest public.interest_requests;
  v_yatra public.yatras;
  v_next public.interest_status;
  v_today_ist date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if p_action not in ('approve', 'reject') then
    raise exception 'Action must be approve or reject';
  end if;

  select * into v_interest from public.interest_requests where id = p_interest_id for update;
  if not found then
    raise exception 'Request not found';
  end if;
  select * into v_yatra from public.yatras where id = v_interest.yatra_id;
  if not public.is_admin() and v_yatra.organiser_id is distinct from public.my_organiser_id() then
    raise exception 'Forbidden';
  end if;
  if v_yatra.status in ('ongoing', 'completed', 'cancelled')
     or (v_yatra.status in ('published', 'registration_closed') and v_yatra.departure_date <= v_today_ist) then
    raise exception 'Interest requests cannot be reviewed once the Yatra has started';
  end if;
  if v_interest.status <> 'submitted' then
    raise exception 'Only a submitted request can be reviewed';
  end if;

  if p_action = 'reject' then
    if coalesce(trim(p_reason), '') = '' then
      raise exception 'A rejection reason is required';
    end if;
    v_next := 'rejected';
    update public.interest_requests
    set status = v_next, rejection_reason = trim(p_reason), updated_at = now()
    where id = p_interest_id;
    perform public.notify_user(
      v_interest.user_id, 'booking', 'Request declined',
      'Your request for ' || v_yatra.name || ' was declined. ' || trim(p_reason),
      jsonb_build_object('interest_id', p_interest_id, 'yatra_id', v_yatra.id)
    );
  else
    v_next := 'approved';
    update public.interest_requests
    set status = v_next, updated_at = now()
    where id = p_interest_id;
    perform public.notify_user(
      v_interest.user_id, 'booking', 'Request approved',
      'Your request for ' || v_yatra.name || ' is approved. Your seat is confirmed only after successful payment and if a seat is still available.',
      jsonb_build_object('interest_id', p_interest_id, 'yatra_id', v_yatra.id)
    );
  end if;

  perform public.write_audit(
    p_action, 'interest_request', p_interest_id,
    jsonb_build_object('status', v_next, 'reason', p_reason)
  );
  return v_next;
end;
$$;

create or replace function public.invite_waitlisted(p_interest_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_interest public.interest_requests;
  v_yatra public.yatras;
  v_today_ist date := (now() at time zone 'Asia/Kolkata')::date;
begin
  select * into v_interest from public.interest_requests where id = p_interest_id for update;
  if not found then
    raise exception 'Request not found';
  end if;
  select * into v_yatra from public.yatras where id = v_interest.yatra_id for update;
  if not public.is_admin() and v_yatra.organiser_id is distinct from public.my_organiser_id() then
    raise exception 'Forbidden';
  end if;
  if v_yatra.status in ('ongoing', 'completed', 'cancelled')
     or (v_yatra.status in ('published', 'registration_closed') and v_yatra.departure_date <= v_today_ist) then
    raise exception 'Waitlisted travellers cannot be invited once the Yatra has started';
  end if;
  if v_interest.status <> 'waitlisted' then
    raise exception 'Only a waitlisted user can be invited';
  end if;
  if public.confirmed_seat_count(v_yatra.id) >= v_yatra.total_seats then
    raise exception 'No seat is open yet';
  end if;

  update public.interest_requests
  set status = 'approved', updated_at = now()
  where id = p_interest_id;

  perform public.notify_user(
    v_interest.user_id, 'booking', 'A seat opened',
    'The organiser invited you to pay for ' || v_yatra.name || '. Your seat is confirmed only after payment if the seat is still free.',
    jsonb_build_object('interest_id', p_interest_id, 'yatra_id', v_yatra.id)
  );
  perform public.write_audit('invite_waitlisted', 'interest_request', p_interest_id, '{}'::jsonb);
end;
$$;

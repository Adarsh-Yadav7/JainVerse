-- Migration 006: Complete Notification Backend, Categories, Deduplication & Triggers
-- Preserves existing notifications, RLS, and business rules from 001-005 while closing event gaps.

-- ============================================================================
-- 1. SCHEMA CONSTRAINTS, INDEXES & COLUMN PRIVILEGES
-- ============================================================================

alter table public.notifications
  drop constraint if exists notifications_category_check;

alter table public.notifications
  add constraint notifications_category_check
  check (category in ('discovery', 'booking', 'travel', 'general'));

create index if not exists notifications_user_unread_idx
  on public.notifications (user_id, created_at desc)
  where read_at is null;

create index if not exists notifications_user_category_idx
  on public.notifications (user_id, category, created_at desc);

-- Prevent duplicate "new_yatra" discovery notifications for the same traveller and Yatra.
create unique index if not exists notifications_unique_new_yatra_idx
  on public.notifications (user_id, ((data ->> 'yatra_id')))
  where (data ->> 'event') = 'new_yatra';

-- Tighten authenticated UPDATE grant so travellers can only update read_at on their own rows.
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- ============================================================================
-- 2. SAFE BULK READ & GATEWAY / ADMIN NOTIFICATION HELPERS
-- ============================================================================

create or replace function public.mark_all_notifications_read(p_category text default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  if p_category is not null
     and p_category not in ('discovery', 'booking', 'travel', 'general') then
    raise exception 'Invalid notification category';
  end if;

  update public.notifications
  set read_at = now()
  where user_id = auth.uid()
    and read_at is null
    and (p_category is null or category = p_category);

  get diagnostics v_count = row_count;
  return coalesce(v_count, 0);
end;
$$;

revoke all on function public.mark_all_notifications_read(text) from public, anon;
grant execute on function public.mark_all_notifications_read(text) to authenticated;

create or replace function public.record_payment_failure(
  p_interest_id uuid,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_interest public.interest_requests;
  v_yatra public.yatras;
  v_reason text;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_interest
  from public.interest_requests
  where id = p_interest_id;

  if not found then
    raise exception 'Interest request not found';
  end if;

  if not public.is_admin() and v_interest.user_id is distinct from auth.uid() then
    raise exception 'Forbidden';
  end if;

  select * into v_yatra from public.yatras where id = v_interest.yatra_id;
  v_reason := nullif(trim(coalesce(p_reason, '')), '');

  perform public.notify_user(
    v_interest.user_id,
    'booking',
    'Payment failed',
    coalesce(
      'Payment could not be completed for ' || v_yatra.name || '. ' || v_reason,
      'Payment could not be completed for ' || v_yatra.name || '. Please retry from your profile or Yatra page.'
    ),
    jsonb_build_object(
      'event', 'payment_failed',
      'interest_id', p_interest_id,
      'yatra_id', v_interest.yatra_id,
      'yatra_name', v_yatra.name
    )
  );
end;
$$;

revoke all on function public.record_payment_failure(uuid, text) from public, anon;
grant execute on function public.record_payment_failure(uuid, text) to authenticated;

create or replace function public.send_general_announcement(
  p_title text,
  p_body text,
  p_target_role text default 'traveller'
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text := trim(coalesce(p_title, ''));
  v_body text := trim(coalesce(p_body, ''));
  v_count integer := 0;
  v_user record;
begin
  if not public.is_admin() then
    raise exception 'Admin required';
  end if;
  if v_title = '' or v_body = '' then
    raise exception 'Title and message body are required';
  end if;
  if p_target_role is not null and p_target_role not in ('all', 'traveller', 'organiser') then
    raise exception 'Invalid target role';
  end if;

  for v_user in
    select p.id
    from public.profiles p
    where p.is_active
      and p.account_status = 'active'
      and (
        p_target_role = 'all'
        or p.role::text = coalesce(p_target_role, 'traveller')
      )
  loop
    perform public.notify_user(
      v_user.id,
      'general',
      v_title,
      v_body,
      jsonb_build_object('event', 'general_announcement')
    );
    v_count := v_count + 1;
  end loop;

  perform public.write_audit(
    'send_general_announcement',
    'notification',
    null,
    jsonb_build_object('target_role', p_target_role, 'sent_count', v_count)
  );
  return v_count;
end;
$$;

revoke all on function public.send_general_announcement(text, text, text) from public, anon;
grant execute on function public.send_general_announcement(text, text, text) to authenticated;

-- ============================================================================
-- 3. EVENT TRIGGERS: NEW YATRA, YATRA EDITS, ANNOUNCEMENTS, ACCOUNT UPDATES
-- ============================================================================

create or replace function public.notify_matching_travellers_for_yatra(p_yatra_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yatra public.yatras;
  v_city_name text;
  v_dest_name text;
  v_title text;
  v_body text;
  v_data jsonb;
  v_inserted_count integer := 0;
begin
  select * into v_yatra from public.yatras where id = p_yatra_id;
  if not found or v_yatra.status <> 'published' then
    return 0;
  end if;

  select name into v_city_name from public.cities where id = v_yatra.starting_city_id;
  select name into v_dest_name from public.destinations where id = v_yatra.destination_id;

  v_title := 'New Yatra from ' || coalesce(v_city_name, 'your city');
  v_body :=
    v_yatra.name || ' to ' || coalesce(v_dest_name, 'sacred destination') ||
    ' · Departs ' || to_char(v_yatra.departure_date, 'DD Mon YYYY') ||
    ' · From ₹' || trim(to_char(v_yatra.package_price, 'FM999,999,990'));

  v_data := jsonb_build_object(
    'event', 'new_yatra',
    'yatra_id', v_yatra.id,
    'yatra_name', v_yatra.name,
    'destination_name', coalesce(v_dest_name, ''),
    'starting_city_name', coalesce(v_city_name, ''),
    'departure_date', v_yatra.departure_date,
    'package_price', v_yatra.package_price
  );

  with recipients as (
    select p.id as user_id
    from public.profiles p
    join public.user_profiles up on up.user_id = p.id
    where p.role = 'traveller'
      and p.is_active
      and p.account_status = 'active'
      and up.home_city_id = v_yatra.starting_city_id
      and coalesce(up.notify_discovery, true)
  ),
  inserted as (
    insert into public.notifications (user_id, category, title, body, data)
    select r.user_id, 'discovery', v_title, v_body, v_data
    from recipients r
    on conflict (user_id, ((data ->> 'yatra_id')))
      where (data ->> 'event') = 'new_yatra'
      do nothing
    returning user_id
  ),
  queued as (
    insert into public.notification_jobs (user_id, title, body, payload)
    select i.user_id, v_title, v_body, v_data
    from inserted i
  )
  select count(*)::integer into v_inserted_count from inserted;

  return coalesce(v_inserted_count, 0);
end;
$$;

revoke all on function public.notify_matching_travellers_for_yatra(uuid) from public, anon, authenticated;

create or replace function public.handle_yatra_notification_events()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
begin
  -- A. Newly published Yatra -> notify travellers matching starting_city_id (deduped)
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    perform public.notify_matching_travellers_for_yatra(new.id);
    return new;
  end if;

  -- D. Schedule / route / itinerary edits on active published/registration-closed Yatra
  if tg_op = 'UPDATE'
     and old.status in ('published', 'registration_closed')
     and new.status in ('published', 'registration_closed')
     and (
       new.departure_date is distinct from old.departure_date
       or new.return_date is distinct from old.return_date
       or new.itinerary_text is distinct from old.itinerary_text
       or new.starting_city_id is distinct from old.starting_city_id
       or new.destination_id is distinct from old.destination_id
     ) then
    for v_uid in
      select distinct u.user_id
      from (
        select b.user_id
        from public.bookings b
        where b.yatra_id = new.id and b.status = 'confirmed'
        union
        select ir.user_id
        from public.interest_requests ir
        where ir.yatra_id = new.id and ir.status in ('approved', 'waitlisted')
      ) u
    loop
      perform public.notify_user(
        v_uid,
        'travel',
        'Yatra schedule updated',
        new.name || ' departure dates or itinerary have been updated. Review the latest details.',
        jsonb_build_object(
          'event', 'yatra_updated',
          'yatra_id', new.id,
          'yatra_name', new.name,
          'departure_date', new.departure_date
        )
      );
    end loop;
  end if;

  return new;
end;
$$;

revoke all on function public.handle_yatra_notification_events() from public, anon, authenticated;

drop trigger if exists yatras_notify_events on public.yatras;
create trigger yatras_notify_events
  after insert or update on public.yatras
  for each row
  execute function public.handle_yatra_notification_events();

-- Organiser group announcement -> notify group members (except sender)
create or replace function public.handle_chat_announcement_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yatra public.yatras;
  v_member record;
  v_snippet text;
begin
  if not new.is_announcement then
    return new;
  end if;

  select y.* into v_yatra
  from public.chat_threads ct
  join public.yatras y on y.id = ct.yatra_id
  where ct.id = new.thread_id;

  if not found then
    return new;
  end if;

  v_snippet := coalesce(nullif(left(trim(new.body), 120), ''), 'Shared an announcement');

  for v_member in
    select cm.user_id
    from public.chat_members cm
    where cm.thread_id = new.thread_id
      and cm.user_id <> new.sender_id
  loop
    perform public.notify_user(
      v_member.user_id,
      'travel',
      'Organiser announcement · ' || v_yatra.name,
      v_snippet,
      jsonb_build_object(
        'event', 'organiser_announcement',
        'yatra_id', v_yatra.id,
        'yatra_name', v_yatra.name,
        'thread_id', new.thread_id
      )
    );
  end loop;

  return new;
end;
$$;

revoke all on function public.handle_chat_announcement_notification() from public, anon, authenticated;

drop trigger if exists chat_messages_notify_announcement on public.chat_messages;
create trigger chat_messages_notify_announcement
  after insert on public.chat_messages
  for each row
  execute function public.handle_chat_announcement_notification();

-- New incomplete traveller signup -> profile completion reminder
create or replace function public.handle_new_traveller_reminder()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role = 'traveller' and coalesce(trim(new.full_name), '') = '' then
    perform public.notify_user(
      new.id,
      'general',
      'Complete your traveller profile',
      'Add your photo, home city, date of birth and occupation to express interest in Yatras.',
      jsonb_build_object('event', 'profile_reminder', 'route', '/user/edit-profile')
    );
  end if;
  return new;
end;
$$;

revoke all on function public.handle_new_traveller_reminder() from public, anon, authenticated;

drop trigger if exists profiles_welcome_notification on public.profiles;
create trigger profiles_welcome_notification
  after insert on public.profiles
  for each row
  execute function public.handle_new_traveller_reminder();

-- Profile completion -> account confirmation notification
create or replace function public.handle_profile_completed_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.profile_completed_at is not null
     and (tg_op = 'INSERT' or old.profile_completed_at is null) then
    perform public.notify_user(
      new.user_id,
      'general',
      'Profile completed',
      'Your traveller profile is complete. You can now submit interest for upcoming Yatras.',
      jsonb_build_object('event', 'account_updated', 'route', '/user/profile')
    );
  end if;
  return new;
end;
$$;

revoke all on function public.handle_profile_completed_notification() from public, anon, authenticated;

drop trigger if exists user_profiles_notify_complete on public.user_profiles;
create trigger user_profiles_notify_complete
  after insert or update on public.user_profiles
  for each row
  execute function public.handle_profile_completed_notification();

-- Phase 1 gap migration:
-- 1. Safely rename app_role 'user' -> 'traveller' and update dependent functions.
-- 2. Add public occupation fields & profile_completed_at; enforce completion on submit_interest.
-- 3. Harden yatra-media storage RLS via can_write_yatra_media() for traveller avatars and organiser Yatras/galleries.
-- 4. Remove first-three-Yatras approval gate in publish_yatra (active organisers publish directly).
-- 5. Enforce lifecycle guard & completion date checks on yatras, reviews, and galleries.
-- 6. Remove auto-add to chat_members in allocate_seat; add manual group management RPC.
-- 7. Add organiser_yatra_galleries, organiser_yatra_photos (BEFORE INSERT OR UPDATE max-10 trigger),
--    organiser_invites, missing metadata columns, yatra_cards review counts, Phase B helper RPCs,
--    and explicit EXECUTE privilege revocation across all SECURITY DEFINER functions.

-- ============================================================================
-- 1. ROLE MIGRATION: 'user' -> 'traveller'
-- ============================================================================

do $$
begin
  if exists (
    select 1
    from pg_enum e
    join pg_type t on t.oid = e.enumtypid
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
      and t.typname = 'app_role'
      and e.enumlabel = 'user'
  ) then
    alter type public.app_role rename value 'user' to 'traveller';
  end if;
end $$;

alter table public.profiles
  alter column role set default 'traveller';

alter table public.profiles
  add column if not exists account_status text not null default 'active'
    check (account_status in ('active', 'suspended', 'blocked')),
  add column if not exists updated_at timestamptz not null default now();

-- Allow both legacy 'user' and 'traveller' in complaints target_type for backwards compatibility.
alter table public.complaints
  drop constraint if exists complaints_target_type_check;
alter table public.complaints
  add constraint complaints_target_type_check
  check (target_type in ('user', 'traveller', 'organiser', 'yatra', 'review', 'other'));

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.app_role := 'traveller';
  v_meta_role text;
begin
  v_meta_role := nullif(trim(coalesce(new.raw_user_meta_data->>'role', '')), '');
  if v_meta_role = 'user' then
    v_meta_role := 'traveller';
  end if;

  if v_meta_role in ('traveller', 'organiser', 'admin') then
    v_role := v_meta_role::public.app_role;
  end if;

  insert into public.profiles (id, role, full_name, phone)
  values (
    new.id,
    v_role,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce(new.phone, nullif(new.raw_user_meta_data->>'phone', ''))
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

create or replace function public.admin_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_collected numeric;
  v_fee numeric;
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;
  select coalesce(sum(amount), 0) into v_collected from public.payments where status = 'successful';
  select commission_percent into v_fee from public.platform_settings where id = 1;
  return jsonb_build_object(
    'users', (select count(*) from public.profiles where role = 'traveller'),
    'active_users', (select count(*) from public.profiles where role = 'traveller' and is_active),
    'travellers', (select count(*) from public.profiles where role = 'traveller'),
    'active_travellers', (select count(*) from public.profiles where role = 'traveller' and is_active),
    'organisers', (select count(*) from public.organisers),
    'published', (select count(*) from public.yatras where status = 'published'),
    'upcoming', (select count(*) from public.yatras where status = 'published' and departure_date >= current_date),
    'completed', (select count(*) from public.yatras where status = 'completed'),
    'bookings', (select count(*) from public.bookings where status = 'confirmed'),
    'payments', (select count(*) from public.payments where status = 'successful'),
    'collected', v_collected,
    'platform_revenue', round(v_collected * coalesce(v_fee, 0) / 100, 2),
    'cancellations', (select count(*) from public.bookings where status = 'cancelled'),
    'refunds', (select count(*) from public.payments where status in ('refunded', 'partially_refunded') or refund_requested)
  );
end;
$$;

create or replace function public.admin_set_user_active(p_user_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;
  update public.profiles
  set is_active = p_active,
      account_status = case when p_active then 'active' else 'suspended' end,
      updated_at = now()
  where id = p_user_id and role = 'traveller';
  perform public.write_audit('admin_set_user_active', 'profile', p_user_id, jsonb_build_object('active', p_active));
end;
$$;

create or replace function public.admin_list_users()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  from (
    select p.id, p.full_name, p.phone, p.is_active, p.created_at,
           c.name as home_city,
           public.age_years(up.date_of_birth) as age_years
    from public.profiles p
    left join public.user_profiles up on up.user_id = p.id
    left join public.cities c on c.id = up.home_city_id
    where public.is_admin() and p.role = 'traveller'
    order by p.created_at desc
    limit 300
  ) t
$$;

-- ============================================================================
-- 2. OCCUPATION, MANDATORY PROFILE PHOTO & PROFILE COMPLETION ENFORCEMENT
-- ============================================================================

alter table public.user_profiles
  add column if not exists occupation_category text,
  add column if not exists occupation_detail text,
  add column if not exists occupation_updated_at timestamptz,
  add column if not exists profile_completed_at timestamptz;

alter table public.user_profiles
  drop constraint if exists user_profiles_occupation_category_check;
alter table public.user_profiles
  add constraint user_profiles_occupation_category_check
  check (
    occupation_category is null
    or occupation_category in (
      'student',
      'business_owner',
      'employed',
      'freelancer',
      'content_creator',
      'homemaker',
      'professional',
      'other',
      'prefer_not_to_say'
    )
  );

-- Helper: checks whether a traveller profile has every Phase 1 required field.
create or replace function public.missing_profile_fields(p_user_id uuid)
returns text[]
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
  v_extra public.user_profiles;
  v_missing text[] := array[]::text[];
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = auth.uid()
      and is_active
      and account_status = 'active'
  ) then
    raise exception 'Account is inactive';
  end if;
  if p_user_id is distinct from auth.uid() and not public.is_admin() then
    raise exception 'Forbidden';
  end if;

  select * into v_profile from public.profiles where id = p_user_id;
  select * into v_extra from public.user_profiles where user_id = p_user_id;

  if v_profile.id is null or coalesce(trim(v_profile.full_name), '') = '' then
    v_missing := array_append(v_missing, 'full_name');
  end if;
  if v_profile.id is null or coalesce(trim(v_profile.phone), '') = '' then
    v_missing := array_append(v_missing, 'phone');
  end if;
  if v_extra.user_id is null or v_extra.date_of_birth is null then
    v_missing := array_append(v_missing, 'date_of_birth');
  end if;
  if v_extra.user_id is null or v_extra.home_city_id is null then
    v_missing := array_append(v_missing, 'home_city_id');
  end if;
  if v_extra.user_id is null or coalesce(trim(v_extra.photo_path), '') = '' then
    v_missing := array_append(v_missing, 'photo_path');
  end if;
  if v_extra.user_id is null or coalesce(trim(v_extra.occupation_category), '') = '' then
    v_missing := array_append(v_missing, 'occupation_category');
  elsif v_extra.occupation_category not in ('homemaker', 'prefer_not_to_say')
    and coalesce(trim(v_extra.occupation_detail), '') = '' then
    v_missing := array_append(v_missing, 'occupation_detail');
  end if;

  return v_missing;
end;
$$;

drop function if exists public.complete_user_profile(text, date, text, uuid, text, text, text);

create or replace function public.complete_user_profile(
  p_full_name text,
  p_dob date,
  p_email text,
  p_home_city_id uuid,
  p_photo_path text default null,
  p_emergency_name text default null,
  p_emergency_phone text default null,
  p_occupation_category text default null,
  p_occupation_detail text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing_photo text;
  v_effective_photo text;
  v_occ_cat text;
  v_occ_detail text;
  v_existing_cat text;
  v_existing_detail text;
  v_completed_at timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = auth.uid()
      and is_active
      and account_status = 'active'
  ) then
    raise exception 'Account is inactive';
  end if;
  if coalesce(trim(p_full_name), '') = '' then
    raise exception 'Full name is required';
  end if;
  if p_dob is null then
    raise exception 'Date of birth is required';
  end if;
  if p_home_city_id is null then
    raise exception 'Home city is required';
  end if;

  select photo_path, occupation_category, occupation_detail
    into v_existing_photo, v_existing_cat, v_existing_detail
  from public.user_profiles
  where user_id = auth.uid();

  v_effective_photo := coalesce(nullif(trim(coalesce(p_photo_path, '')), ''), v_existing_photo);
  if v_effective_photo is null then
    raise exception 'Profile photo is required';
  end if;
  if nullif(trim(coalesce(p_photo_path, '')), '') is not null then
    if position('..' in p_photo_path) > 0
       or trim(p_photo_path) !~* ('^profiles/' || auth.uid()::text || '(\.(jpg|jpeg|png|webp)|/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp))$') then
      raise exception 'Invalid profile photo path';
    end if;
    v_effective_photo := trim(p_photo_path);
  end if;

  v_occ_cat := coalesce(nullif(trim(coalesce(p_occupation_category, '')), ''), v_existing_cat);
  if v_occ_cat is null then
    raise exception 'Occupation category is required';
  end if;

  if v_occ_cat not in (
    'student', 'business_owner', 'employed', 'freelancer',
    'content_creator', 'homemaker', 'professional', 'other', 'prefer_not_to_say'
  ) then
    raise exception 'Invalid occupation category';
  end if;

  if nullif(trim(coalesce(p_occupation_category, '')), '') is null then
    v_occ_detail := coalesce(nullif(trim(coalesce(p_occupation_detail, '')), ''), v_existing_detail);
  else
    v_occ_detail := nullif(trim(coalesce(p_occupation_detail, '')), '');
  end if;
  if v_occ_cat = 'prefer_not_to_say' then
    v_occ_detail := null;
  elsif v_occ_cat <> 'homemaker' and v_occ_detail is null then
    raise exception 'Please enter your occupation details';
  end if;

  update public.profiles
  set full_name = trim(p_full_name),
      updated_at = now()
  where id = auth.uid();

  v_completed_at := now();

  insert into public.user_profiles (
    user_id, email, date_of_birth, home_city_id, photo_path,
    emergency_contact_name, emergency_contact_phone,
    occupation_category, occupation_detail, occupation_updated_at,
    profile_completed_at, updated_at
  )
  values (
    auth.uid(),
    nullif(trim(coalesce(p_email, '')), ''),
    p_dob,
    p_home_city_id,
    v_effective_photo,
    nullif(trim(coalesce(p_emergency_name, '')), ''),
    nullif(trim(coalesce(p_emergency_phone, '')), ''),
    v_occ_cat,
    v_occ_detail,
    now(),
    v_completed_at,
    now()
  )
  on conflict (user_id) do update set
    email = excluded.email,
    date_of_birth = excluded.date_of_birth,
    home_city_id = excluded.home_city_id,
    photo_path = coalesce(excluded.photo_path, public.user_profiles.photo_path),
    emergency_contact_name = excluded.emergency_contact_name,
    emergency_contact_phone = excluded.emergency_contact_phone,
    occupation_category = excluded.occupation_category,
    occupation_detail = excluded.occupation_detail,
    occupation_updated_at = case
      when public.user_profiles.occupation_category is distinct from excluded.occupation_category
        or public.user_profiles.occupation_detail is distinct from excluded.occupation_detail
      then now()
      else public.user_profiles.occupation_updated_at
    end,
    profile_completed_at = coalesce(public.user_profiles.profile_completed_at, now()),
    updated_at = now();
end;
$$;

create or replace function public.submit_interest(p_yatra_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_yatra public.yatras;
  v_org_user uuid;
  v_missing text[];
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = auth.uid()
      and is_active
      and account_status = 'active'
  ) then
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
  if v_yatra.departure_date < (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'This Yatra has already departed';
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

-- ============================================================================
-- 3. DIRECT ORGANISER PUBLISHING & PREMATURE-COMPLETION GUARD
-- ============================================================================

alter table public.yatras
  add column if not exists completed_at timestamptz;

update public.yatras
set completed_at = coalesce(completed_at, updated_at, now())
where status = 'completed' and completed_at is null;

update public.platform_settings
set first_yatras_require_approval = 0
where id = 1;

create or replace function public.publish_yatra(p_yatra_id uuid)
returns public.yatra_status
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yatra public.yatras;
begin
  select * into v_yatra from public.yatras where id = p_yatra_id for update;
  if not found then
    raise exception 'Yatra not found';
  end if;
  if not public.is_admin() and v_yatra.organiser_id is distinct from public.my_organiser_id() then
    raise exception 'Forbidden';
  end if;
  if v_yatra.status not in ('draft', 'pending_review') and not public.is_admin() then
    raise exception 'This Yatra cannot be published from its current status';
  end if;

  perform set_config('jain.allow_status', 'on', true);
  update public.yatras
  set status = 'published',
      published_at = coalesce(published_at, now()),
      updated_at = now()
  where id = p_yatra_id;

  perform public.ensure_yatra_chat(p_yatra_id);
  perform public.write_audit('publish_yatra', 'yatra', p_yatra_id, jsonb_build_object('status', 'published'));
  return 'published'::public.yatra_status;
end;
$$;

-- Guard direct PostgREST status mutations so lifecycle transitions must flow through
-- publish_yatra() or set_yatra_lifecycle().
create or replace function public.guard_yatra_status()
returns trigger
language plpgsql
as $$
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
    new.updated_at := now();
  end if;
  return new;
end;
$$;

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
  if p_status not in ('registration_closed', 'cancelled', 'completed', 'published', 'draft') then
    raise exception 'Unsupported status';
  end if;

  select * into v_yatra from public.yatras where id = p_yatra_id for update;
  if not found then
    raise exception 'Yatra not found';
  end if;
  if not public.is_admin() and v_yatra.organiser_id is distinct from public.my_organiser_id() then
    raise exception 'Forbidden';
  end if;
  if p_status = 'published' and not public.is_admin() then
    raise exception 'Use publish_yatra()';
  end if;
  if not public.is_admin()
     and v_yatra.status in ('completed', 'cancelled')
     and p_status <> v_yatra.status then
    raise exception 'Completed or cancelled Yatras cannot be reverted';
  end if;

  if p_status = 'completed' then
    if v_yatra.status = 'completed' then
      return;
    end if;
    if v_yatra.status not in ('published', 'registration_closed') then
      raise exception 'Only published or registration-closed Yatras can be marked completed';
    end if;
    if v_yatra.return_date > v_today_ist then
      raise exception 'A Yatra cannot be marked completed before its return date (%)', v_yatra.return_date;
    end if;
  end if;

  perform set_config('jain.allow_status', 'on', true);
  update public.yatras
  set status = p_status,
      published_at = case when p_status = 'published' then coalesce(published_at, now()) else published_at end,
      completed_at = case when p_status = 'completed' then coalesce(completed_at, now()) else completed_at end,
      updated_at = now()
  where id = p_yatra_id;

  if p_status = 'published' then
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

-- ============================================================================
-- 4. REMOVE AUTO-ADD TO YATRA CHAT & ADD MANUAL GROUP MEMBER MANAGEMENT
-- ============================================================================

create or replace function public.allocate_seat(
  p_interest_id uuid,
  p_idempotency_key text,
  p_provider text default 'qr',
  p_provider_payment_id text default null,
  p_amount numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_interest public.interest_requests;
  v_yatra public.yatras;
  v_existing public.payments;
  v_confirmed integer;
  v_payment_id uuid;
  v_receipt text;
  v_amount numeric;
begin
  if p_idempotency_key is null or length(trim(p_idempotency_key)) < 8 then
    raise exception 'Idempotency key required';
  end if;
  if p_provider not in ('qr', 'razorpay') then
    raise exception 'Unknown payment provider';
  end if;

  select * into v_existing from public.payments where idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object(
      'result', case
        when v_existing.status = 'successful' then 'confirmed'
        when v_existing.note like 'Capacity full%' then 'waitlisted'
        else v_existing.status::text
      end,
      'payment_id', v_existing.id,
      'receipt_number', v_existing.receipt_number,
      'replayed', true,
      'refund_required', v_existing.provider <> 'qr' and v_existing.status = 'failed'
    );
  end if;

  select y.* into v_yatra
  from public.yatras y
  join public.interest_requests ir on ir.yatra_id = y.id
  where ir.id = p_interest_id
  for update of y;

  if not found then
    raise exception 'Request not found';
  end if;

  select * into v_interest from public.interest_requests where id = p_interest_id for update;

  if v_interest.status = 'confirmed' then
    return jsonb_build_object('result', 'confirmed', 'replayed', true);
  end if;
  if v_interest.status <> 'approved' then
    raise exception 'Payment is available only after organiser approval';
  end if;
  if v_yatra.status <> 'published' then
    raise exception 'Registration is not open';
  end if;

  v_amount := coalesce(p_amount, v_yatra.package_price);
  select count(*) into v_confirmed
  from public.bookings
  where yatra_id = v_yatra.id and status = 'confirmed';

  if v_confirmed >= v_yatra.total_seats then
    update public.interest_requests
    set status = 'waitlisted', updated_at = now()
    where id = v_interest.id;

    insert into public.payments (
      interest_id, user_id, yatra_id, amount, method, status, provider,
      provider_payment_id, idempotency_key, note
    )
    values (
      v_interest.id, v_interest.user_id, v_yatra.id, v_amount,
      case when p_provider = 'razorpay' then 'razorpay' else 'qr_upi' end,
      'failed', p_provider, p_provider_payment_id, p_idempotency_key,
      'Capacity full. No seat was taken. User moved to the waitlist.'
    )
    returning id into v_payment_id;

    perform public.notify_user(
      v_interest.user_id, 'booking', 'Yatra is full',
      v_yatra.name || ' has no seats left. You are on the waitlist. The organiser will invite you if a seat opens.',
      jsonb_build_object('interest_id', v_interest.id, 'yatra_id', v_yatra.id)
    );

    return jsonb_build_object(
      'result', 'waitlisted',
      'payment_id', v_payment_id,
      'refund_required', p_provider <> 'qr'
    );
  end if;

  v_receipt := 'JY' || to_char(now(), 'YYMMDD') || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.payments (
    interest_id, user_id, yatra_id, amount, method, status, provider,
    provider_payment_id, idempotency_key, receipt_number, note
  )
  values (
    v_interest.id, v_interest.user_id, v_yatra.id, v_amount,
    case when p_provider = 'razorpay' then 'razorpay' else 'qr_upi' end,
    'successful', p_provider, p_provider_payment_id, p_idempotency_key, v_receipt,
    case when p_provider = 'qr' then 'QR payment confirmed by user' else 'Provider payment captured' end
  )
  returning id into v_payment_id;

  insert into public.bookings (yatra_id, user_id, payment_id, status)
  values (v_yatra.id, v_interest.user_id, v_payment_id, 'confirmed');

  update public.interest_requests
  set status = 'confirmed', updated_at = now()
  where id = v_interest.id;

  -- Ensure Yatra thread exists for the organiser, without auto-adding the paid traveller.
  perform public.ensure_yatra_chat(v_yatra.id);

  perform public.notify_user(
    v_interest.user_id, 'booking', 'Booking confirmed',
    'Your seat on ' || v_yatra.name || ' is confirmed. Receipt ' || v_receipt || '.',
    jsonb_build_object('interest_id', v_interest.id, 'yatra_id', v_yatra.id, 'receipt_number', v_receipt)
  );

  return jsonb_build_object(
    'result', 'confirmed',
    'payment_id', v_payment_id,
    'receipt_number', v_receipt,
    'refund_required', false
  );
exception
  when unique_violation then
    select * into v_existing from public.payments where idempotency_key = p_idempotency_key;
    return jsonb_build_object(
      'result', case when v_existing.status = 'successful' then 'confirmed' else 'waitlisted' end,
      'payment_id', v_existing.id,
      'receipt_number', v_existing.receipt_number,
      'replayed', true,
      'refund_required', v_existing.provider <> 'qr' and v_existing.status = 'failed'
    );
end;
$$;

create or replace function public.manage_yatra_group_member(
  p_yatra_id uuid,
  p_user_id uuid,
  p_action text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yatra public.yatras;
  v_thread_id uuid;
begin
  if p_action not in ('add', 'remove') then
    raise exception 'Action must be add or remove';
  end if;

  select * into v_yatra from public.yatras where id = p_yatra_id;
  if not found then
    raise exception 'Yatra not found';
  end if;
  if not public.is_admin() and v_yatra.organiser_id is distinct from public.my_organiser_id() then
    raise exception 'Forbidden';
  end if;

  if p_action = 'add' and v_yatra.status = 'cancelled' then
    raise exception 'Cannot add members to a cancelled Yatra group';
  end if;

  v_thread_id := public.ensure_yatra_chat(p_yatra_id);

  if p_action = 'add' then
    if not exists (
      select 1 from public.bookings b
      where b.yatra_id = p_yatra_id and b.user_id = p_user_id and b.status = 'confirmed'
    ) then
      raise exception 'Only confirmed participants can be added to the Yatra group';
    end if;

    insert into public.chat_members (thread_id, user_id, member_role)
    values (v_thread_id, p_user_id, 'member')
    on conflict (thread_id, user_id) do nothing;

    perform public.notify_user(
      p_user_id, 'travel', 'Added to Yatra group',
      'You have been added to the group chat for ' || v_yatra.name || '.',
      jsonb_build_object('yatra_id', p_yatra_id, 'thread_id', v_thread_id)
    );
  else
    delete from public.chat_members
    where thread_id = v_thread_id
      and user_id = p_user_id
      and member_role <> 'admin';
  end if;

  perform public.write_audit(
    'manage_yatra_group_member',
    'yatra_group',
    v_thread_id,
    jsonb_build_object('yatra_id', p_yatra_id, 'user_id', p_user_id, 'action', p_action)
  );
end;
$$;

create or replace function public.list_yatra_group_member_ids(p_yatra_id uuid)
returns uuid[]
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

  return coalesce((
    select array_agg(cm.user_id)
    from public.chat_threads ct
    join public.chat_members cm on cm.thread_id = ct.id
    where ct.yatra_id = p_yatra_id and cm.member_role = 'member'
  ), array[]::uuid[]);
end;
$$;

-- ============================================================================
-- 5. METADATA, REVIEWS, GALLERIES, TRIGGERS, RLS & YATRA-MEDIA STORAGE
-- ============================================================================

alter table public.cities
  add column if not exists state text,
  add column if not exists country text not null default 'India',
  add column if not exists normalized_name text;

update public.cities
set normalized_name = lower(trim(name))
where normalized_name is null;

alter table public.destinations
  add column if not exists city_id uuid references public.cities (id),
  add column if not exists state text,
  add column if not exists country text not null default 'India',
  add column if not exists description text;

alter table public.organisers
  add column if not exists instagram_url text,
  add column if not exists website_url text,
  add column if not exists public_city_id uuid references public.cities (id);

grant select (instagram_url, website_url, public_city_id) on public.organisers to authenticated;

drop function if exists public.upsert_my_organiser_profile(text, text, text, text, text);

create or replace function public.upsert_my_organiser_profile(
  p_organiser_name text,
  p_description text,
  p_logo_path text,
  p_business_name text,
  p_upi_note text default null,
  p_instagram_url text default null,
  p_website_url text default null,
  p_public_city_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.organisers
  set organiser_name = coalesce(nullif(trim(p_organiser_name), ''), organiser_name),
      description = p_description,
      logo_path = coalesce(p_logo_path, logo_path),
      business_name = p_business_name,
      -- Preserve existing links if omitted (NULL); allow explicit '' to clear them.
      instagram_url = case
        when p_instagram_url is null then instagram_url
        else nullif(trim(p_instagram_url), '')
      end,
      website_url = case
        when p_website_url is null then website_url
        else nullif(trim(p_website_url), '')
      end,
      public_city_id = coalesce(p_public_city_id, public_city_id)
  where profile_id = auth.uid();
  if not found then
    raise exception 'Organiser profile not found';
  end if;
  perform public.write_audit('update_organiser_profile', 'organiser', public.my_organiser_id(), '{}'::jsonb);
end;
$$;

alter table public.reviews
  add column if not exists booking_id uuid references public.bookings (id),
  add column if not exists status text not null default 'published'
    check (status in ('published', 'hidden', 'reported'));

create or replace function public.organiser_rating(p_organiser_id uuid)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(round(avg(rating)::numeric, 1), 0)
  from public.reviews
  where organiser_id = p_organiser_id and status = 'published'
$$;

create or replace function public.organiser_review_count(p_organiser_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer
  from public.reviews
  where organiser_id = p_organiser_id and status = 'published'
$$;

create or replace function public.submit_review(p_yatra_id uuid, p_rating integer, p_body text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
  v_booking_id uuid;
  v_id uuid;
  v_today_ist date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = auth.uid()
      and is_active
      and account_status = 'active'
  ) then
    raise exception 'Account is inactive';
  end if;
  if p_rating < 1 or p_rating > 5 then
    raise exception 'Rating must be 1 to 5';
  end if;

  select b.id, y.organiser_id into v_booking_id, v_org
  from public.bookings b
  join public.yatras y on y.id = b.yatra_id
  where b.user_id = auth.uid()
    and b.yatra_id = p_yatra_id
    and b.status = 'confirmed'
    and y.status = 'completed'
    and y.completed_at is not null
    and y.return_date <= v_today_ist
  limit 1;

  if v_booking_id is null then
    raise exception 'You can review a Yatra only after it has legitimately completed';
  end if;

  insert into public.reviews (yatra_id, user_id, organiser_id, booking_id, rating, body, status)
  values (p_yatra_id, auth.uid(), v_org, v_booking_id, p_rating, nullif(trim(coalesce(p_body, '')), ''), 'published')
  on conflict (yatra_id, user_id) do update
    set rating = excluded.rating,
        body = excluded.body,
        booking_id = coalesce(public.reviews.booking_id, excluded.booking_id)
  returning id into v_id;
  return v_id;
end;
$$;

drop policy if exists reviews_select on public.reviews;
create policy reviews_select on public.reviews
  for select to authenticated
  using (status = 'published' or user_id = auth.uid() or public.is_admin());

create table if not exists public.organiser_invites (
  id uuid primary key default gen_random_uuid(),
  organiser_id uuid not null references public.organisers (id) on delete cascade,
  invited_by uuid references public.profiles (id),
  channel text not null default 'manual',
  created_at timestamptz not null default now()
);

alter table public.organiser_invites enable row level security;
drop policy if exists organiser_invites_admin on public.organiser_invites;
create policy organiser_invites_admin on public.organiser_invites
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create table if not exists public.organiser_yatra_galleries (
  id uuid primary key default gen_random_uuid(),
  yatra_id uuid not null unique references public.yatras (id) on delete cascade,
  organiser_id uuid not null references public.organisers (id) on delete cascade,
  caption text,
  status text not null default 'draft' check (status in ('draft', 'published', 'hidden')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists organiser_yatra_galleries_pub_idx
  on public.organiser_yatra_galleries (status, published_at desc);

create table if not exists public.organiser_yatra_photos (
  id uuid primary key default gen_random_uuid(),
  gallery_id uuid not null references public.organiser_yatra_galleries (id) on delete cascade,
  yatra_id uuid not null references public.yatras (id) on delete cascade,
  storage_path text not null,
  thumbnail_path text,
  card_path text,
  medium_path text,
  large_path text,
  processing_status text not null default 'queued' check (processing_status in ('queued', 'processing', 'ready', 'failed')),
  caption text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists organiser_yatra_photos_gallery_idx
  on public.organiser_yatra_photos (gallery_id, sort_order);

-- Trigger: enforce gallery ownership, completion prerequisite, and moderation immutability.
create or replace function public.enforce_gallery_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yatra public.yatras;
  v_today_ist date := (now() at time zone 'Asia/Kolkata')::date;
begin
  select * into v_yatra from public.yatras where id = new.yatra_id;
  if not found then
    raise exception 'Yatra not found';
  end if;

  if v_yatra.organiser_id is distinct from new.organiser_id then
    raise exception 'Gallery organiser_id must match Yatra organiser_id';
  end if;

  if v_yatra.status <> 'completed' or v_yatra.completed_at is null or v_yatra.return_date > v_today_ist then
    raise exception 'Galleries are allowed only after legitimate Yatra completion';
  end if;

  if tg_op = 'UPDATE' then
    if old.status = 'hidden' and new.status <> 'hidden' and not public.is_admin() then
      raise exception 'Hidden galleries cannot be republished without admin approval';
    end if;
    new.updated_at := now();
  end if;

  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_gallery_rules on public.organiser_yatra_galleries;
create trigger trg_enforce_gallery_rules
  before insert or update on public.organiser_yatra_galleries
  for each row execute function public.enforce_gallery_rules();

-- Trigger: enforce BEFORE INSERT OR UPDATE ownership consistency, completed Yatra check,
-- hidden-gallery protection, and transactional 10-photo maximum per Yatra.
create or replace function public.enforce_gallery_photo_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yatra public.yatras;
  v_gallery public.organiser_yatra_galleries;
  v_count integer;
  v_today_ist date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if coalesce(trim(new.storage_path), '') = '' then
    raise exception 'Photo storage_path is required';
  end if;

  if not public.is_admin()
     and new.storage_path !~* ('^gallery/' || new.yatra_id::text || '/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$') then
    raise exception 'Photo storage_path must be under gallery/%/', new.yatra_id;
  end if;

  select * into v_gallery from public.organiser_yatra_galleries where id = new.gallery_id for update;
  if not found then
    raise exception 'Gallery not found';
  end if;

  if new.yatra_id is distinct from v_gallery.yatra_id then
    raise exception 'Photo yatra_id must match gallery yatra_id';
  end if;

  if v_gallery.status = 'hidden' and not public.is_admin() then
    raise exception 'Cannot modify photos in an admin-hidden gallery';
  end if;

  select * into v_yatra from public.yatras where id = new.yatra_id for update;
  if not found or v_yatra.status <> 'completed' or v_yatra.completed_at is null or v_yatra.return_date > v_today_ist then
    raise exception 'Photos can only be uploaded after legitimate Yatra completion';
  end if;

  if v_yatra.organiser_id is distinct from v_gallery.organiser_id then
    raise exception 'Gallery organiser does not own this Yatra';
  end if;

  if tg_op = 'INSERT' or new.yatra_id is distinct from old.yatra_id then
    select count(*) into v_count
    from public.organiser_yatra_photos
    where yatra_id = new.yatra_id;

    if v_count >= 10 then
      raise exception 'Maximum 10 photos allowed per completed Yatra';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_gallery_photo_rules on public.organiser_yatra_photos;
create trigger trg_enforce_gallery_photo_rules
  before insert or update on public.organiser_yatra_photos
  for each row execute function public.enforce_gallery_photo_rules();

alter table public.organiser_yatra_galleries enable row level security;
alter table public.organiser_yatra_photos enable row level security;

grant select, insert, update, delete on public.organiser_yatra_galleries to authenticated;
grant select, insert, update, delete on public.organiser_yatra_photos to authenticated;

drop policy if exists galleries_select on public.organiser_yatra_galleries;
create policy galleries_select on public.organiser_yatra_galleries
  for select to authenticated
  using (
    status = 'published'
    or organiser_id = public.my_organiser_id()
    or public.is_admin()
  );

drop policy if exists galleries_organiser_write on public.organiser_yatra_galleries;
drop policy if exists galleries_admin_all on public.organiser_yatra_galleries;
drop policy if exists galleries_organiser_insert on public.organiser_yatra_galleries;
drop policy if exists galleries_organiser_update on public.organiser_yatra_galleries;
drop policy if exists galleries_organiser_delete on public.organiser_yatra_galleries;

create policy galleries_admin_all on public.organiser_yatra_galleries
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy galleries_organiser_insert on public.organiser_yatra_galleries
  for insert to authenticated
  with check (
    organiser_id = public.my_organiser_id()
    and status in ('draft', 'published')
    and exists (
      select 1 from public.yatras y
      where y.id = organiser_yatra_galleries.yatra_id
        and y.organiser_id = public.my_organiser_id()
        and y.status = 'completed'
        and y.completed_at is not null
        and y.return_date <= (now() at time zone 'Asia/Kolkata')::date
    )
  );

create policy galleries_organiser_update on public.organiser_yatra_galleries
  for update to authenticated
  using (
    organiser_id = public.my_organiser_id()
    and status <> 'hidden'
  )
  with check (
    organiser_id = public.my_organiser_id()
    and status in ('draft', 'published')
    and exists (
      select 1 from public.yatras y
      where y.id = organiser_yatra_galleries.yatra_id
        and y.organiser_id = public.my_organiser_id()
        and y.status = 'completed'
        and y.completed_at is not null
        and y.return_date <= (now() at time zone 'Asia/Kolkata')::date
    )
  );

create policy galleries_organiser_delete on public.organiser_yatra_galleries
  for delete to authenticated
  using (
    organiser_id = public.my_organiser_id()
    and status <> 'hidden'
  );

drop policy if exists gallery_photos_select on public.organiser_yatra_photos;
create policy gallery_photos_select on public.organiser_yatra_photos
  for select to authenticated
  using (
    exists (
      select 1 from public.organiser_yatra_galleries g
      where g.id = organiser_yatra_photos.gallery_id
        and (g.status = 'published' or g.organiser_id = public.my_organiser_id() or public.is_admin())
    )
  );

drop policy if exists gallery_photos_write on public.organiser_yatra_photos;
create policy gallery_photos_write on public.organiser_yatra_photos
  for all to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.organiser_yatra_galleries g
      join public.yatras y on y.id = g.yatra_id
      where g.id = organiser_yatra_photos.gallery_id
        and g.organiser_id = public.my_organiser_id()
        and y.organiser_id = public.my_organiser_id()
        and g.status <> 'hidden'
    )
  )
  with check (
    public.is_admin()
    or exists (
      select 1 from public.organiser_yatra_galleries g
      join public.yatras y on y.id = g.yatra_id
      where g.id = organiser_yatra_photos.gallery_id
        and g.yatra_id = organiser_yatra_photos.yatra_id
        and g.organiser_id = public.my_organiser_id()
        and y.organiser_id = public.my_organiser_id()
        and y.status = 'completed'
        and y.completed_at is not null
        and y.return_date <= (now() at time zone 'Asia/Kolkata')::date
        and g.status <> 'hidden'
    )
  );

-- Storage access helper for yatra-media bucket:
-- - Admins: full write access.
-- - Travellers/users: write/update/delete ONLY their own profiles/{uid}.(jpg|jpeg|png|webp) or profiles/{uid}/{file}.
-- - Organisers: write/update/delete ONLY their own organisers/{file}, {own_yatra_id}/{file},
--   or gallery/{own_completed_non_hidden_yatra_id}/{file}.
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

  -- 4. Own Yatra cover / QR path: {yatraId}/{filename}
  if v_seg1 ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and v_seg3 = ''
     and p_name ~* '^[0-9a-f-]+/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$' then
    v_yatra_id := v_seg1::uuid;
    return exists (
      select 1 from public.yatras y
      where y.id = v_yatra_id and y.organiser_id = v_org_id
    );
  end if;

  return false;
end;
$$;

drop policy if exists yatra_media_write on storage.objects;
drop policy if exists yatra_media_update on storage.objects;
drop policy if exists yatra_media_profile_insert on storage.objects;
drop policy if exists yatra_media_profile_update on storage.objects;
drop policy if exists yatra_media_profile_delete on storage.objects;
drop policy if exists yatra_media_insert on storage.objects;
drop policy if exists yatra_media_delete on storage.objects;

create policy yatra_media_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'yatra-media'
    and public.can_write_yatra_media(name)
  );

create policy yatra_media_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'yatra-media'
    and public.can_write_yatra_media(name)
  )
  with check (
    bucket_id = 'yatra-media'
    and public.can_write_yatra_media(name)
  );

create policy yatra_media_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'yatra-media'
    and public.can_write_yatra_media(name)
  );

-- ============================================================================
-- 6. YATRA_CARDS VIEW & HOME / PUBLIC PROFILE RPCS
-- ============================================================================

drop view if exists public.yatra_cards;
create view public.yatra_cards with (security_invoker = true) as
select
  y.id,
  y.organiser_id,
  y.name,
  y.destination_id,
  d.name as destination_name,
  y.starting_city_id,
  sc.name as starting_city_name,
  y.departure_date,
  y.return_date,
  (y.return_date - y.departure_date) as duration_days,
  y.total_seats,
  y.package_price,
  y.description,
  y.itinerary_text,
  y.accommodation,
  y.transportation,
  y.food,
  y.inclusions,
  y.exclusions,
  y.cover_path,
  y.terms,
  y.min_age,
  y.max_age,
  y.status,
  y.upi_id,
  y.upi_qr_path,
  y.published_at,
  y.created_at,
  o.organiser_name,
  o.verification_status,
  o.is_featured,
  o.logo_path as organiser_logo,
  o.description as organiser_description,
  public.confirmed_seat_count(y.id) as confirmed_count,
  greatest(y.total_seats - public.confirmed_seat_count(y.id), 0) as seats_remaining,
  public.organiser_rating(o.id) as organiser_rating,
  public.organiser_review_count(o.id) as organiser_review_count,
  y.completed_at,
  o.instagram_url as organiser_instagram_url,
  o.public_city_id as organiser_public_city_id
from public.yatras y
join public.cities sc on sc.id = y.starting_city_id
join public.destinations d on d.id = y.destination_id
join public.organisers o on o.id = y.organiser_id;

grant select on public.yatra_cards to anon, authenticated;

create or replace function public.list_home_yatra_photos(p_limit integer default 12)
returns table (
  photo_id uuid,
  gallery_id uuid,
  yatra_id uuid,
  yatra_name text,
  destination_name text,
  organiser_id uuid,
  organiser_name text,
  organiser_logo text,
  storage_path text,
  thumbnail_path text,
  medium_path text,
  caption text,
  published_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id as photo_id,
    g.id as gallery_id,
    y.id as yatra_id,
    y.name as yatra_name,
    d.name as destination_name,
    o.id as organiser_id,
    o.organiser_name,
    o.logo_path as organiser_logo,
    p.storage_path,
    p.thumbnail_path,
    p.medium_path,
    coalesce(nullif(trim(p.caption), ''), g.caption) as caption,
    g.published_at
  from public.organiser_yatra_photos p
  join public.organiser_yatra_galleries g on g.id = p.gallery_id
  join public.yatras y on y.id = g.yatra_id
  join public.destinations d on d.id = y.destination_id
  join public.organisers o on o.id = g.organiser_id
  where auth.uid() is not null
    and g.status = 'published'
    and y.status = 'completed'
    and o.account_status = 'active'
  order by coalesce(g.published_at, g.created_at) desc, p.sort_order asc, p.created_at asc
  limit greatest(1, least(coalesce(p_limit, 12), 40))
$$;

create or replace function public.list_popular_organisers(p_limit integer default 10)
returns table (
  id uuid,
  organiser_name text,
  logo_path text,
  verification_status text,
  is_featured boolean,
  average_rating numeric,
  review_count integer,
  completed_yatras_count integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    o.id,
    o.organiser_name,
    o.logo_path,
    o.verification_status,
    o.is_featured,
    public.organiser_rating(o.id) as average_rating,
    public.organiser_review_count(o.id) as review_count,
    (
      select count(*)::integer
      from public.yatras y
      where y.organiser_id = o.id and y.status = 'completed'
    ) as completed_yatras_count
  from public.organisers o
  where auth.uid() is not null
    and o.account_status = 'active'
  order by
    o.is_featured desc,
    (select count(*) from public.yatras y where y.organiser_id = o.id and y.status = 'completed') desc,
    public.organiser_review_count(o.id) desc,
    public.organiser_rating(o.id) desc,
    o.created_at asc
  limit greatest(1, least(coalesce(p_limit, 10), 30))
$$;

create or replace function public.get_public_traveller_profile(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_row jsonb;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if not exists (
    select 1 from public.profiles
    where id = auth.uid()
      and is_active
      and account_status = 'active'
  ) then
    raise exception 'Account is inactive';
  end if;

  select jsonb_build_object(
    'user_id', p.id,
    'full_name', p.full_name,
    'photo_path', up.photo_path,
    'home_city', c.name,
    'occupation_category', up.occupation_category,
    'occupation_detail', up.occupation_detail
  ) into v_row
  from public.profiles p
  left join public.user_profiles up on up.user_id = p.id
  left join public.cities c on c.id = up.home_city_id
  where p.id = p_user_id
    and p.role = 'traveller'
    and p.is_active
    and p.account_status = 'active';

  return v_row;
end;
$$;

-- ============================================================================
-- 7. EXPLICIT SECURITY DEFINER EXECUTE PERMISSION HARDENING
-- ============================================================================

-- A. Internal triggers & internal-only helpers: revoke from PUBLIC, anon, authenticated.
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.guard_yatra_status() from public, anon, authenticated;
revoke all on function public.enforce_gallery_rules() from public, anon, authenticated;
revoke all on function public.enforce_gallery_photo_rules() from public, anon, authenticated;
revoke all on function public.notify_user(uuid, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.write_audit(text, text, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.ensure_yatra_chat(uuid) from public, anon, authenticated;

-- B. Service-role-only functions: revoke from PUBLIC, anon, authenticated; grant ONLY to service_role.
revoke all on function public.allocate_seat(uuid, text, text, text, numeric) from public, anon, authenticated;
grant execute on function public.allocate_seat(uuid, text, text, text, numeric) to service_role;

-- C. Anon + authenticated public/view helpers: revoke implicit PUBLIC, grant explicit anon + authenticated.
revoke all on function public.get_public_settings() from public;
grant execute on function public.get_public_settings() to anon, authenticated;

revoke all on function public.confirmed_seat_count(uuid) from public;
grant execute on function public.confirmed_seat_count(uuid) to anon, authenticated;

revoke all on function public.organiser_rating(uuid) from public;
grant execute on function public.organiser_rating(uuid) to anon, authenticated;

revoke all on function public.organiser_review_count(uuid) from public;
grant execute on function public.organiser_review_count(uuid) to anon, authenticated;

-- D. Authenticated-only RPCs & RLS predicates: explicitly revoke PUBLIC and anon.
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

revoke all on function public.my_organiser_id() from public, anon;
grant execute on function public.my_organiser_id() to authenticated;

revoke all on function public.profile_visible_to_organiser(uuid) from public, anon;
grant execute on function public.profile_visible_to_organiser(uuid) to authenticated;

revoke all on function public.is_chat_member(uuid) from public, anon;
grant execute on function public.is_chat_member(uuid) to authenticated;

revoke all on function public.can_write_yatra_media(text) from public, anon;
grant execute on function public.can_write_yatra_media(text) to authenticated;

revoke all on function public.missing_profile_fields(uuid) from public, anon;
grant execute on function public.missing_profile_fields(uuid) to authenticated;

revoke all on function public.complete_user_profile(text, date, text, uuid, text, text, text, text, text) from public, anon;
grant execute on function public.complete_user_profile(text, date, text, uuid, text, text, text, text, text) to authenticated;

revoke all on function public.set_notification_prefs(boolean, boolean, boolean) from public, anon;
grant execute on function public.set_notification_prefs(boolean, boolean, boolean) to authenticated;

revoke all on function public.submit_interest(uuid) from public, anon;
grant execute on function public.submit_interest(uuid) to authenticated;

revoke all on function public.review_interest(uuid, text, text) from public, anon;
grant execute on function public.review_interest(uuid, text, text) to authenticated;

revoke all on function public.publish_yatra(uuid) from public, anon;
grant execute on function public.publish_yatra(uuid) to authenticated;

revoke all on function public.confirm_qr_payment(uuid, text) from public, anon;
grant execute on function public.confirm_qr_payment(uuid, text) to authenticated;

revoke all on function public.invite_waitlisted(uuid) from public, anon;
grant execute on function public.invite_waitlisted(uuid) to authenticated;

revoke all on function public.cancel_booking(uuid) from public, anon;
grant execute on function public.cancel_booking(uuid) to authenticated;

revoke all on function public.mark_refunded(uuid, boolean) from public, anon;
grant execute on function public.mark_refunded(uuid, boolean) to authenticated;

revoke all on function public.set_yatra_lifecycle(uuid, public.yatra_status) from public, anon;
grant execute on function public.set_yatra_lifecycle(uuid, public.yatra_status) to authenticated;

revoke all on function public.get_payment_instructions(uuid) from public, anon;
grant execute on function public.get_payment_instructions(uuid) to authenticated;

revoke all on function public.list_organiser_interests(uuid) from public, anon;
grant execute on function public.list_organiser_interests(uuid) to authenticated;

revoke all on function public.list_participants(uuid) from public, anon;
grant execute on function public.list_participants(uuid) to authenticated;

revoke all on function public.list_yatra_payments(uuid) from public, anon;
grant execute on function public.list_yatra_payments(uuid) to authenticated;

revoke all on function public.set_participant_note(uuid, text) from public, anon;
grant execute on function public.set_participant_note(uuid, text) to authenticated;

revoke all on function public.get_my_organiser() from public, anon;
grant execute on function public.get_my_organiser() to authenticated;

revoke all on function public.upsert_my_organiser_profile(text, text, text, text, text, text, text, uuid) from public, anon;
grant execute on function public.upsert_my_organiser_profile(text, text, text, text, text, text, text, uuid) to authenticated;

revoke all on function public.organiser_dashboard() from public, anon;
grant execute on function public.organiser_dashboard() to authenticated;

revoke all on function public.admin_dashboard() from public, anon;
grant execute on function public.admin_dashboard() to authenticated;

revoke all on function public.admin_list_organisers() from public, anon;
grant execute on function public.admin_list_organisers() to authenticated;

revoke all on function public.admin_update_organiser(uuid, text, text, boolean, text) from public, anon;
grant execute on function public.admin_update_organiser(uuid, text, text, boolean, text) to authenticated;

revoke all on function public.admin_set_user_active(uuid, boolean) from public, anon;
grant execute on function public.admin_set_user_active(uuid, boolean) to authenticated;

revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;

revoke all on function public.admin_update_settings(jsonb) from public, anon;
grant execute on function public.admin_update_settings(jsonb) to authenticated;

revoke all on function public.admin_remove_review(uuid) from public, anon;
grant execute on function public.admin_remove_review(uuid) to authenticated;

revoke all on function public.resolve_complaint(uuid, text) from public, anon;
grant execute on function public.resolve_complaint(uuid, text) to authenticated;

revoke all on function public.submit_review(uuid, integer, text) from public, anon;
grant execute on function public.submit_review(uuid, integer, text) to authenticated;

revoke all on function public.submit_complaint(text, uuid, text) from public, anon;
grant execute on function public.submit_complaint(text, uuid, text) to authenticated;

revoke all on function public.manage_yatra_group_member(uuid, uuid, text) from public, anon;
grant execute on function public.manage_yatra_group_member(uuid, uuid, text) to authenticated;

revoke all on function public.list_yatra_group_member_ids(uuid) from public, anon;
grant execute on function public.list_yatra_group_member_ids(uuid) to authenticated;

revoke all on function public.list_home_yatra_photos(integer) from public, anon;
grant execute on function public.list_home_yatra_photos(integer) to authenticated;

revoke all on function public.list_popular_organisers(integer) from public, anon;
grant execute on function public.list_popular_organisers(integer) to authenticated;

revoke all on function public.get_public_traveller_profile(uuid) from public, anon;
grant execute on function public.get_public_traveller_profile(uuid) to authenticated;

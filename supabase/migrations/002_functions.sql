-- Business functions. allocate_seat is the only seat writer.
-- confirm_qr_payment is the Phase 1 entry. Razorpay can call allocate_seat later.

create or replace function public.age_years(p_dob date)
returns integer
language sql
stable
as $$
  select case
    when p_dob is null then null
    else extract(year from age(current_date, p_dob))::integer
  end
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active
  )
$$;

create or replace function public.my_organiser_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select o.id
  from public.organisers o
  join public.profiles p on p.id = o.profile_id
  where o.profile_id = auth.uid()
    and p.is_active
    and o.account_status = 'active'
$$;

create or replace function public.profile_visible_to_organiser(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.interest_requests ir
    join public.yatras y on y.id = ir.yatra_id
    where ir.user_id = p_user_id
      and y.organiser_id = public.my_organiser_id()
  )
$$;

create or replace function public.is_chat_member(p_thread_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or exists (
    select 1 from public.chat_members
    where thread_id = p_thread_id and user_id = auth.uid()
  )
$$;

create or replace function public.confirmed_seat_count(p_yatra_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer
  from public.bookings
  where yatra_id = p_yatra_id and status = 'confirmed'
$$;

create or replace function public.organiser_rating(p_organiser_id uuid)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(round(avg(rating)::numeric, 1), 0)
  from public.reviews
  where organiser_id = p_organiser_id
$$;

create or replace function public.write_audit(
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_payload jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, payload)
  values (auth.uid(), p_action, p_entity_type, p_entity_id, coalesce(p_payload, '{}'::jsonb));
end;
$$;

create or replace function public.notify_user(
  p_user_id uuid,
  p_category text,
  p_title text,
  p_body text,
  p_data jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_user_id is null then
    return;
  end if;
  insert into public.notifications (user_id, category, title, body, data)
  values (p_user_id, p_category, p_title, p_body, coalesce(p_data, '{}'::jsonb));
  insert into public.notification_jobs (user_id, title, body, payload)
  values (p_user_id, p_title, p_body, coalesce(p_data, '{}'::jsonb));
end;
$$;

create or replace function public.get_public_settings()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'support_phone', support_phone,
    'support_email', support_email,
    'support_whatsapp', support_whatsapp,
    'terms', terms,
    'privacy', privacy,
    'cancellation_policy', cancellation_policy,
    'allow_dev_otp', allow_dev_otp,
    'commission_percent', commission_percent,
    'first_yatras_require_approval', first_yatras_require_approval
  )
  from public.platform_settings
  where id = 1
$$;

create or replace function public.complete_user_profile(
  p_full_name text,
  p_dob date,
  p_email text,
  p_home_city_id uuid,
  p_photo_path text default null,
  p_emergency_name text default null,
  p_emergency_phone text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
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

  update public.profiles
  set full_name = trim(p_full_name)
  where id = auth.uid();

  insert into public.user_profiles (
    user_id, email, date_of_birth, home_city_id, photo_path,
    emergency_contact_name, emergency_contact_phone, updated_at
  )
  values (
    auth.uid(), nullif(trim(coalesce(p_email, '')), ''), p_dob, p_home_city_id, p_photo_path,
    p_emergency_name, p_emergency_phone, now()
  )
  on conflict (user_id) do update set
    email = excluded.email,
    date_of_birth = excluded.date_of_birth,
    home_city_id = excluded.home_city_id,
    photo_path = coalesce(excluded.photo_path, public.user_profiles.photo_path),
    emergency_contact_name = excluded.emergency_contact_name,
    emergency_contact_phone = excluded.emergency_contact_phone,
    updated_at = now();
end;
$$;

create or replace function public.set_notification_prefs(
  p_discovery boolean,
  p_booking boolean,
  p_travel boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_profiles (user_id, notify_discovery, notify_booking, notify_travel)
  values (auth.uid(), p_discovery, p_booking, p_travel)
  on conflict (user_id) do update set
    notify_discovery = excluded.notify_discovery,
    notify_booking = excluded.notify_booking,
    notify_travel = excluded.notify_travel,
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
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_yatra from public.yatras where id = p_yatra_id;
  if not found or v_yatra.status <> 'published' then
    raise exception 'This Yatra is not open for interest';
  end if;
  if v_yatra.departure_date < current_date then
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

create or replace function public.ensure_yatra_chat(p_yatra_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_thread uuid;
  v_owner uuid;
begin
  insert into public.chat_threads (yatra_id)
  values (p_yatra_id)
  on conflict (yatra_id) do update set yatra_id = excluded.yatra_id
  returning id into v_thread;

  select o.profile_id into v_owner
  from public.yatras y
  join public.organisers o on o.id = y.organiser_id
  where y.id = p_yatra_id;

  if v_owner is not null then
    insert into public.chat_members (thread_id, user_id, member_role)
    values (v_thread, v_owner, 'admin')
    on conflict (thread_id, user_id) do update set member_role = 'admin';
  end if;
  return v_thread;
end;
$$;

create or replace function public.publish_yatra(p_yatra_id uuid)
returns public.yatra_status
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yatra public.yatras;
  v_published_count integer;
  v_limit integer;
  v_next public.yatra_status;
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

  select count(*) into v_published_count
  from public.yatras
  where organiser_id = v_yatra.organiser_id
    and status in ('published', 'registration_closed', 'completed')
    and id <> p_yatra_id;

  select first_yatras_require_approval into v_limit
  from public.platform_settings where id = 1;

  if public.is_admin() or v_published_count >= coalesce(v_limit, 0) then
    v_next := 'published';
  else
    v_next := 'pending_review';
  end if;

  perform set_config('jain.allow_status', 'on', true);
  update public.yatras
  set status = v_next,
      published_at = case when v_next = 'published' then coalesce(published_at, now()) else published_at end,
      updated_at = now()
  where id = p_yatra_id;

  if v_next = 'published' then
    perform public.ensure_yatra_chat(p_yatra_id);
  end if;

  perform public.write_audit('publish_yatra', 'yatra', p_yatra_id, jsonb_build_object('status', v_next));
  return v_next;
end;
$$;

create or replace function public.guard_yatra_status()
returns trigger
language plpgsql
as $$
begin
  if new.status in ('published', 'pending_review')
     and (tg_op = 'INSERT' or old.status is distinct from new.status)
     and current_setting('jain.allow_status', true) is distinct from 'on' then
    raise exception 'Use publish_yatra() to publish';
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists yatras_guard_status on public.yatras;
create trigger yatras_guard_status
  before insert or update on public.yatras
  for each row execute function public.guard_yatra_status();

-- Atomic seat allocation. Locks the yatra row so two payers cannot take the last seat.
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

  perform public.ensure_yatra_chat(v_yatra.id);
  insert into public.chat_members (thread_id, user_id, member_role)
  select t.id, v_interest.user_id, 'member'
  from public.chat_threads t
  where t.yatra_id = v_yatra.id
  on conflict (thread_id, user_id) do nothing;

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

create or replace function public.confirm_qr_payment(
  p_interest_id uuid,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  select user_id into v_owner from public.interest_requests where id = p_interest_id;
  if v_owner is null then
    raise exception 'Request not found';
  end if;
  if v_owner <> auth.uid() and not public.is_admin() then
    raise exception 'Forbidden';
  end if;
  return public.allocate_seat(p_interest_id, p_idempotency_key, 'qr', null, null);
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
begin
  select * into v_interest from public.interest_requests where id = p_interest_id for update;
  if not found then
    raise exception 'Request not found';
  end if;
  select * into v_yatra from public.yatras where id = v_interest.yatra_id for update;
  if not public.is_admin() and v_yatra.organiser_id is distinct from public.my_organiser_id() then
    raise exception 'Forbidden';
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

create or replace function public.cancel_booking(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking public.bookings;
  v_yatra public.yatras;
begin
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking not found';
  end if;
  select * into v_yatra from public.yatras where id = v_booking.yatra_id;
  if v_booking.user_id <> auth.uid()
     and v_yatra.organiser_id is distinct from public.my_organiser_id()
     and not public.is_admin() then
    raise exception 'Forbidden';
  end if;
  if v_booking.status = 'cancelled' then
    return;
  end if;

  update public.bookings set status = 'cancelled' where id = p_booking_id;
  update public.interest_requests
  set status = 'cancelled', updated_at = now()
  where yatra_id = v_booking.yatra_id and user_id = v_booking.user_id and status = 'confirmed';
  update public.payments
  set refund_requested = true,
      note = coalesce(note, '') || ' Refund requested after cancellation.'
  where id = v_booking.payment_id;

  delete from public.chat_members cm
  using public.chat_threads t
  where cm.thread_id = t.id
    and t.yatra_id = v_booking.yatra_id
    and cm.user_id = v_booking.user_id
    and cm.member_role <> 'admin';

  perform public.notify_user(
    v_booking.user_id, 'booking', 'Booking cancelled',
    'Your booking for ' || v_yatra.name || ' was cancelled. The organiser will handle the refund.',
    jsonb_build_object('booking_id', p_booking_id, 'yatra_id', v_yatra.id)
  );
  perform public.write_audit('cancel_booking', 'booking', p_booking_id, '{}'::jsonb);
end;
$$;

create or replace function public.mark_refunded(p_payment_id uuid, p_partial boolean default false)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments;
  v_yatra public.yatras;
begin
  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'Payment not found';
  end if;
  select * into v_yatra from public.yatras where id = v_payment.yatra_id;
  if not public.is_admin() and v_yatra.organiser_id is distinct from public.my_organiser_id() then
    raise exception 'Forbidden';
  end if;
  update public.payments
  set status = case when p_partial then 'partially_refunded'::public.payment_status else 'refunded'::public.payment_status end,
      refund_requested = false
  where id = p_payment_id;
  perform public.notify_user(
    v_payment.user_id, 'booking', 'Refund update',
    'A refund was recorded for ' || v_yatra.name || '.',
    jsonb_build_object('payment_id', p_payment_id)
  );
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

  perform set_config('jain.allow_status', 'on', true);
  update public.yatras
  set status = p_status,
      published_at = case when p_status = 'published' then coalesce(published_at, now()) else published_at end,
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

create or replace function public.get_payment_instructions(p_interest_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_interest public.interest_requests;
  v_yatra public.yatras;
  v_settings public.platform_settings;
  v_confirmed integer;
begin
  select * into v_interest from public.interest_requests where id = p_interest_id;
  if not found then
    raise exception 'Request not found';
  end if;
  select * into v_yatra from public.yatras where id = v_interest.yatra_id;
  if v_interest.user_id <> auth.uid()
     and v_yatra.organiser_id is distinct from public.my_organiser_id()
     and not public.is_admin() then
    raise exception 'Forbidden';
  end if;
  select * into v_settings from public.platform_settings where id = 1;
  v_confirmed := public.confirmed_seat_count(v_yatra.id);
  return jsonb_build_object(
    'yatra_name', v_yatra.name,
    'amount', v_yatra.package_price,
    'upi_id', coalesce(nullif(v_yatra.upi_id, ''), v_settings.default_upi_id),
    'qr_path', coalesce(nullif(v_yatra.upi_qr_path, ''), v_settings.default_upi_qr_path),
    'status', v_interest.status,
    'confirmed_count', v_confirmed,
    'total_seats', v_yatra.total_seats,
    'seats_remaining', greatest(v_yatra.total_seats - v_confirmed, 0),
    'approval_copy', 'Your request is approved. Your seat is confirmed only after successful payment and if a seat is still available.'
  );
end;
$$;

create or replace function public.list_organiser_interests(p_yatra_id uuid)
returns table (
  id uuid,
  user_id uuid,
  full_name text,
  phone text,
  email text,
  age_years integer,
  home_city text,
  photo_path text,
  status public.interest_status,
  rejection_reason text,
  created_at timestamptz,
  outside_age_range boolean,
  past_yatra_count integer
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
    ir.id,
    ir.user_id,
    p.full_name,
    p.phone,
    up.email,
    public.age_years(up.date_of_birth),
    c.name,
    up.photo_path,
    ir.status,
    ir.rejection_reason,
    ir.created_at,
    (
      (y.min_age is not null and public.age_years(up.date_of_birth) < y.min_age)
      or (y.max_age is not null and public.age_years(up.date_of_birth) > y.max_age)
    ),
    (
      select count(*)::integer
      from public.bookings b
      join public.yatras yb on yb.id = b.yatra_id
      where b.user_id = ir.user_id and b.status = 'confirmed' and yb.status = 'completed'
    )
  from public.interest_requests ir
  join public.profiles p on p.id = ir.user_id
  join public.yatras y on y.id = ir.yatra_id
  left join public.user_profiles up on up.user_id = ir.user_id
  left join public.cities c on c.id = up.home_city_id
  where ir.yatra_id = p_yatra_id
  order by ir.created_at desc;
end;
$$;

create or replace function public.list_participants(p_yatra_id uuid)
returns table (
  booking_id uuid,
  user_id uuid,
  full_name text,
  phone text,
  email text,
  age_years integer,
  home_city text,
  photo_path text,
  emergency_contact_name text,
  emergency_contact_phone text,
  internal_note text,
  receipt_number text,
  amount numeric,
  payment_status public.payment_status,
  refund_requested boolean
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
    b.id,
    b.user_id,
    p.full_name,
    p.phone,
    up.email,
    public.age_years(up.date_of_birth),
    c.name,
    up.photo_path,
    up.emergency_contact_name,
    up.emergency_contact_phone,
    b.internal_note,
    pay.receipt_number,
    pay.amount,
    pay.status,
    pay.refund_requested
  from public.bookings b
  join public.profiles p on p.id = b.user_id
  left join public.user_profiles up on up.user_id = b.user_id
  left join public.cities c on c.id = up.home_city_id
  left join public.payments pay on pay.id = b.payment_id
  where b.yatra_id = p_yatra_id and b.status = 'confirmed'
  order by b.created_at;
end;
$$;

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
  created_at timestamptz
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
    pay.id, p.full_name, pay.amount, pay.status, pay.provider,
    pay.receipt_number, pay.refund_requested, pay.note, pay.created_at
  from public.payments pay
  join public.profiles p on p.id = pay.user_id
  where pay.yatra_id = p_yatra_id
  order by pay.created_at desc;
end;
$$;

create or replace function public.set_participant_note(p_booking_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yatra uuid;
begin
  select yatra_id into v_yatra from public.bookings where id = p_booking_id;
  if not public.is_admin() and not exists (
    select 1 from public.yatras y
    where y.id = v_yatra and y.organiser_id = public.my_organiser_id()
  ) then
    raise exception 'Forbidden';
  end if;
  update public.bookings set internal_note = p_note where id = p_booking_id;
end;
$$;

create or replace function public.get_my_organiser()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(o)
  from public.organisers o
  where o.profile_id = auth.uid()
$$;

create or replace function public.upsert_my_organiser_profile(
  p_organiser_name text,
  p_description text,
  p_logo_path text,
  p_business_name text,
  p_upi_note text default null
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
      business_name = p_business_name
  where profile_id = auth.uid();
  if not found then
    raise exception 'Organiser profile not found';
  end if;
  perform public.write_audit('update_organiser_profile', 'organiser', public.my_organiser_id(), '{}'::jsonb);
end;
$$;

create or replace function public.organiser_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_id uuid := public.my_organiser_id();
begin
  if v_id is null and not public.is_admin() then
    raise exception 'Forbidden';
  end if;
  return jsonb_build_object(
    'yatras', (select count(*) from public.yatras where organiser_id = v_id),
    'upcoming', (select count(*) from public.yatras where organiser_id = v_id and status = 'published' and departure_date >= current_date),
    'completed', (select count(*) from public.yatras where organiser_id = v_id and status = 'completed'),
    'interested', (select count(*) from public.interest_requests ir join public.yatras y on y.id = ir.yatra_id where y.organiser_id = v_id),
    'approved', (select count(*) from public.interest_requests ir join public.yatras y on y.id = ir.yatra_id where y.organiser_id = v_id and ir.status = 'approved'),
    'confirmed', (select count(*) from public.bookings b join public.yatras y on y.id = b.yatra_id where y.organiser_id = v_id and b.status = 'confirmed'),
    'seats_remaining', (
      select coalesce(sum(greatest(y.total_seats - public.confirmed_seat_count(y.id), 0)), 0)
      from public.yatras y
      where y.organiser_id = v_id and y.status = 'published'
    ),
    'collected', (
      select coalesce(sum(pay.amount), 0)
      from public.payments pay
      join public.yatras y on y.id = pay.yatra_id
      where y.organiser_id = v_id and pay.status = 'successful'
    ),
    'refunds_pending', (
      select count(*)
      from public.payments pay
      join public.yatras y on y.id = pay.yatra_id
      where y.organiser_id = v_id and pay.refund_requested and pay.status = 'successful'
    )
  );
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
    'users', (select count(*) from public.profiles where role = 'user'),
    'active_users', (select count(*) from public.profiles where role = 'user' and is_active),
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

create or replace function public.admin_list_organisers()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(to_jsonb(o) order by o.created_at desc), '[]'::jsonb)
  from public.organisers o
  where public.is_admin()
$$;

create or replace function public.admin_update_organiser(
  p_id uuid,
  p_verification text,
  p_account_status text,
  p_featured boolean,
  p_notes text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;
  update public.organisers
  set verification_status = coalesce(p_verification, verification_status),
      account_status = coalesce(p_account_status, account_status),
      is_featured = coalesce(p_featured, is_featured),
      admin_notes = p_notes
  where id = p_id;
  update public.profiles p
  set is_active = (select account_status = 'active' from public.organisers where id = p_id)
  where p.id = (select profile_id from public.organisers where id = p_id);
  perform public.write_audit('admin_update_organiser', 'organiser', p_id, jsonb_build_object('status', p_account_status, 'verification', p_verification));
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
  update public.profiles set is_active = p_active where id = p_user_id and role = 'user';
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
    where public.is_admin() and p.role = 'user'
    order by p.created_at desc
    limit 300
  ) t
$$;

create or replace function public.admin_update_settings(p_patch jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;
  update public.platform_settings set
    support_phone = coalesce(p_patch->>'support_phone', support_phone),
    support_email = coalesce(p_patch->>'support_email', support_email),
    support_whatsapp = coalesce(p_patch->>'support_whatsapp', support_whatsapp),
    terms = coalesce(p_patch->>'terms', terms),
    privacy = coalesce(p_patch->>'privacy', privacy),
    cancellation_policy = coalesce(p_patch->>'cancellation_policy', cancellation_policy),
    commission_percent = coalesce((p_patch->>'commission_percent')::numeric, commission_percent),
    first_yatras_require_approval = coalesce((p_patch->>'first_yatras_require_approval')::integer, first_yatras_require_approval),
    default_upi_id = coalesce(p_patch->>'default_upi_id', default_upi_id),
    default_upi_qr_path = coalesce(p_patch->>'default_upi_qr_path', default_upi_qr_path),
    allow_dev_otp = coalesce((p_patch->>'allow_dev_otp')::boolean, allow_dev_otp),
    dev_otp_code = coalesce(nullif(p_patch->>'dev_otp_code', ''), dev_otp_code)
  where id = 1;
  perform public.write_audit('admin_update_settings', 'platform_settings', null, p_patch);
end;
$$;

create or replace function public.admin_remove_review(p_review_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;
  delete from public.reviews where id = p_review_id;
  perform public.write_audit('remove_review', 'review', p_review_id, '{}'::jsonb);
end;
$$;

create or replace function public.resolve_complaint(p_id uuid, p_resolution text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;
  update public.complaints
  set status = 'resolved', resolution = p_resolution
  where id = p_id;
end;
$$;

create or replace function public.submit_review(p_yatra_id uuid, p_rating integer, p_body text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
  v_id uuid;
begin
  if p_rating < 1 or p_rating > 5 then
    raise exception 'Rating must be 1 to 5';
  end if;
  if not exists (
    select 1 from public.bookings b
    join public.yatras y on y.id = b.yatra_id
    where b.user_id = auth.uid() and b.yatra_id = p_yatra_id and b.status = 'confirmed' and y.status = 'completed'
  ) then
    raise exception 'You can review a Yatra after you have completed it';
  end if;
  select organiser_id into v_org from public.yatras where id = p_yatra_id;
  insert into public.reviews (yatra_id, user_id, organiser_id, rating, body)
  values (p_yatra_id, auth.uid(), v_org, p_rating, nullif(trim(coalesce(p_body, '')), ''))
  on conflict (yatra_id, user_id) do update set rating = excluded.rating, body = excluded.body
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.submit_complaint(p_target_type text, p_target_id uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if coalesce(trim(p_body), '') = '' then
    raise exception 'Describe the complaint';
  end if;
  insert into public.complaints (created_by, target_type, target_id, body)
  values (auth.uid(), p_target_type, p_target_id, trim(p_body))
  returning id into v_id;
  return v_id;
end;
$$;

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
  public.organiser_rating(o.id) as organiser_rating
from public.yatras y
join public.cities sc on sc.id = y.starting_city_id
join public.destinations d on d.id = y.destination_id
join public.organisers o on o.id = y.organiser_id;

revoke all on function public.allocate_seat(uuid, text, text, text, numeric) from public, anon, authenticated;
grant execute on function public.allocate_seat(uuid, text, text, text, numeric) to service_role;

grant execute on function public.confirm_qr_payment(uuid, text) to authenticated;
grant execute on function public.submit_interest(uuid) to authenticated;
grant execute on function public.review_interest(uuid, text, text) to authenticated;
grant execute on function public.publish_yatra(uuid) to authenticated;
grant execute on function public.invite_waitlisted(uuid) to authenticated;
grant execute on function public.cancel_booking(uuid) to authenticated;
grant execute on function public.mark_refunded(uuid, boolean) to authenticated;
grant execute on function public.set_yatra_lifecycle(uuid, public.yatra_status) to authenticated;
grant execute on function public.get_payment_instructions(uuid) to authenticated;
grant execute on function public.list_organiser_interests(uuid) to authenticated;
grant execute on function public.list_participants(uuid) to authenticated;
grant execute on function public.list_yatra_payments(uuid) to authenticated;
grant execute on function public.complete_user_profile(text, date, text, uuid, text, text, text) to authenticated;
grant execute on function public.set_notification_prefs(boolean, boolean, boolean) to authenticated;
grant execute on function public.get_public_settings() to anon, authenticated;
grant execute on function public.confirmed_seat_count(uuid) to anon, authenticated;
grant execute on function public.organiser_rating(uuid) to anon, authenticated;
grant execute on function public.age_years(date) to anon, authenticated;
grant execute on function public.get_my_organiser() to authenticated;
grant execute on function public.upsert_my_organiser_profile(text, text, text, text, text) to authenticated;
grant execute on function public.organiser_dashboard() to authenticated;
grant execute on function public.admin_dashboard() to authenticated;
grant execute on function public.admin_list_organisers() to authenticated;
grant execute on function public.admin_update_organiser(uuid, text, text, boolean, text) to authenticated;
grant execute on function public.admin_set_user_active(uuid, boolean) to authenticated;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_update_settings(jsonb) to authenticated;
grant execute on function public.admin_remove_review(uuid) to authenticated;
grant execute on function public.resolve_complaint(uuid, text) to authenticated;
grant execute on function public.submit_review(uuid, integer, text) to authenticated;
grant execute on function public.submit_complaint(text, uuid, text) to authenticated;
grant execute on function public.set_participant_note(uuid, text) to authenticated;

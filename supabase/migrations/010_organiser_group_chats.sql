-- Organiser Group Chat Automation & Summary RPC
-- 1. Automatically add confirmed, paid travellers to the Yatra's group chat in allocate_seat.
-- 2. Remove cancelled bookings from Yatra group chat via trigger (preserving admin/organiser).
-- 3. Backfill chat threads for existing published Yatras and confirmed bookings.
-- 4. Provide list_organiser_group_chats() summary RPC for the Organiser Group Chats tab.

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
  v_thread_id uuid;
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
    v_thread_id := public.ensure_yatra_chat(v_yatra.id);
    insert into public.chat_members (thread_id, user_id, member_role)
    values (v_thread_id, v_interest.user_id, 'member')
    on conflict (thread_id, user_id) do nothing;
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

  -- Ensure the Yatra group exists and automatically add the confirmed paid traveller.
  v_thread_id := public.ensure_yatra_chat(v_yatra.id);
  insert into public.chat_members (thread_id, user_id, member_role)
  values (v_thread_id, v_interest.user_id, 'member')
  on conflict (thread_id, user_id) do nothing;

  perform public.notify_user(
    v_interest.user_id, 'booking', 'Booking confirmed',
    'Your seat on ' || v_yatra.name || ' is confirmed. Receipt ' || v_receipt || '. You have been added to the Yatra group chat.',
    jsonb_build_object('interest_id', v_interest.id, 'yatra_id', v_yatra.id, 'thread_id', v_thread_id, 'receipt_number', v_receipt)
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

revoke all on function public.allocate_seat(uuid, text, text, text, numeric) from public, anon, authenticated;
grant execute on function public.allocate_seat(uuid, text, text, text, numeric) to service_role;

-- Safety trigger: ensure any cancelled booking loses Yatra group chat access unless they still hold another confirmed booking.
create or replace function public.sync_chat_membership_on_booking_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    if not exists (
      select 1 from public.bookings b
      where b.yatra_id = new.yatra_id
        and b.user_id = new.user_id
        and b.status = 'confirmed'
        and b.id <> new.id
    ) then
      delete from public.chat_members cm
      using public.chat_threads ct
      where cm.thread_id = ct.id
        and ct.yatra_id = new.yatra_id
        and cm.user_id = new.user_id
        and cm.member_role <> 'admin';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists bookings_sync_chat_membership on public.bookings;
create trigger bookings_sync_chat_membership
  after update of status on public.bookings
  for each row
  execute function public.sync_chat_membership_on_booking_status();

-- Backfill existing published/registration_closed/completed Yatras and already confirmed bookings safely.
do $$
declare
  v_yatra record;
  v_thread_id uuid;
begin
  for v_yatra in
    select id from public.yatras
    where status in ('published', 'registration_closed', 'completed')
  loop
    v_thread_id := public.ensure_yatra_chat(v_yatra.id);
    insert into public.chat_members (thread_id, user_id, member_role)
    select v_thread_id, b.user_id, 'member'
    from public.bookings b
    where b.yatra_id = v_yatra.id
      and b.status = 'confirmed'
    on conflict (thread_id, user_id) do nothing;
  end loop;
end $$;

-- Summary list of Yatra group chats for the signed-in Organiser, sorted by most recent activity.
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
  order by coalesce(lm.created_at, ct.created_at) desc;
end;
$$;

revoke all on function public.list_organiser_group_chats() from public, anon;
grant execute on function public.list_organiser_group_chats() to authenticated;

do $$
begin
  begin
    alter publication supabase_realtime add table public.chat_threads;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.chat_members;
  exception when duplicate_object then null;
  end;
end $$;


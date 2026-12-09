-- Migration 015: Pending QR payment verification, payment screenshot upload, and manual group membership.

-- 1. Extend get_payment_instructions with latest payment proof & verification metadata.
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
  v_organiser public.organisers;
  v_settings public.platform_settings;
  v_payment public.payments;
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

  select * into v_organiser from public.organisers where id = v_yatra.organiser_id;
  select * into v_settings from public.platform_settings where id = 1;
  v_confirmed := public.confirmed_seat_count(v_yatra.id);

  select *
  into v_payment
  from public.payments
  where interest_id = p_interest_id
  order by (status = 'successful') desc, (status = 'pending') desc, created_at desc
  limit 1;

  return jsonb_build_object(
    'yatra_id', v_yatra.id,
    'yatra_name', v_yatra.name,
    'amount', v_yatra.package_price,
    'upi_id', coalesce(
      nullif(trim(v_yatra.upi_id), ''),
      nullif(trim(v_organiser.upi_id), ''),
      v_settings.default_upi_id
    ),
    'qr_path', coalesce(
      nullif(trim(v_yatra.upi_qr_path), ''),
      nullif(trim(v_organiser.upi_qr_path), ''),
      v_settings.default_upi_qr_path
    ),
    'status', v_interest.status,
    'confirmed_count', v_confirmed,
    'total_seats', v_yatra.total_seats,
    'seats_remaining', greatest(v_yatra.total_seats - v_confirmed, 0),
    'payment_id', v_payment.id,
    'payment_status', v_payment.status,
    'receipt_number', v_payment.receipt_number,
    'proof_path', v_payment.proof_path,
    'transaction_reference', v_payment.transaction_reference,
    'verification_status', v_payment.verification_status,
    'verification_note', v_payment.verification_note,
    'approval_copy', 'Your request is approved. Pay via UPI/QR and upload your payment screenshot for organiser verification.'
  );
end;
$$;

revoke all on function public.get_payment_instructions(uuid) from public, anon;
grant execute on function public.get_payment_instructions(uuid) to authenticated;

-- 2. Confirming QR payment on traveller side creates a PENDING payment awaiting organiser verification (does NOT auto-confirm seat or auto-add to group).
create or replace function public.confirm_qr_payment(p_interest_id uuid, p_idempotency_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_interest public.interest_requests;
  v_yatra public.yatras;
  v_existing public.payments;
  v_pending public.payments;
  v_confirmed integer;
  v_payment_id uuid;
  v_org_profile_id uuid;
  v_traveller_name text;
begin
  if not public.is_active_account() then
    raise exception 'Account is blocked or inactive';
  end if;
  if p_idempotency_key is null or length(trim(p_idempotency_key)) < 8 then
    raise exception 'Idempotency key required';
  end if;

  select * into v_existing from public.payments where idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object(
      'result', case
        when v_existing.status = 'successful' then 'confirmed'
        when v_existing.status = 'pending' then 'pending_verification'
        when v_existing.note like 'Capacity full%' then 'waitlisted'
        else v_existing.status::text
      end,
      'payment_id', v_existing.id,
      'receipt_number', v_existing.receipt_number,
      'replayed', true
    );
  end if;

  select * into v_interest from public.interest_requests where id = p_interest_id for update;
  if not found or v_interest.user_id <> auth.uid() then
    raise exception 'Forbidden';
  end if;

  if v_interest.status = 'confirmed' then
    return jsonb_build_object('result', 'confirmed', 'replayed', true);
  end if;
  if v_interest.status <> 'approved' then
    raise exception 'Payment is available only after organiser approval';
  end if;

  select * into v_yatra from public.yatras where id = v_interest.yatra_id for update;
  if not found or v_yatra.status <> 'published' then
    raise exception 'Registration is not open';
  end if;

  -- If there is already a pending payment awaiting organiser review, return it idempotently.
  select * into v_pending
  from public.payments
  where interest_id = p_interest_id and status = 'pending'
  order by created_at desc
  limit 1;

  if found then
    return jsonb_build_object(
      'result', 'pending_verification',
      'payment_id', v_pending.id,
      'replayed', true
    );
  end if;

  select count(*) into v_confirmed
  from public.bookings
  where yatra_id = v_yatra.id and status = 'confirmed';

  if v_confirmed >= v_yatra.total_seats then
    update public.interest_requests
    set status = 'waitlisted', updated_at = now()
    where id = v_interest.id;

    insert into public.payments (
      interest_id, user_id, yatra_id, amount, method, status, provider,
      idempotency_key, note
    )
    values (
      v_interest.id, v_interest.user_id, v_yatra.id, v_yatra.package_price,
      'qr_upi', 'failed', 'qr', p_idempotency_key,
      'Capacity full. No seat was taken. User moved to the waitlist.'
    )
    returning id into v_payment_id;

    perform public.notify_user(
      v_interest.user_id, 'booking', 'Yatra is full',
      v_yatra.name || ' has no seats left. You are on the waitlist. The organiser will invite you if a seat opens.',
      jsonb_build_object('interest_id', v_interest.id, 'yatra_id', v_yatra.id)
    );

    return jsonb_build_object('result', 'waitlisted', 'payment_id', v_payment_id);
  end if;

  insert into public.payments (
    interest_id, user_id, yatra_id, amount, method, status, provider,
    idempotency_key, verification_status, note
  )
  values (
    v_interest.id, v_interest.user_id, v_yatra.id, v_yatra.package_price,
    'qr_upi', 'pending', 'qr', p_idempotency_key, 'unverified',
    'QR payment submitted by traveller; waiting for organiser verification.'
  )
  returning id into v_payment_id;

  select o.profile_id into v_org_profile_id from public.organisers o where o.id = v_yatra.organiser_id;
  select full_name into v_traveller_name from public.profiles where id = auth.uid();

  if v_org_profile_id is not null then
    perform public.notify_user(
      v_org_profile_id,
      'booking',
      'Payment awaiting verification',
      coalesce(nullif(trim(v_traveller_name), ''), 'A traveller') || ' marked payment as done for ' || v_yatra.name || '. Please verify their screenshot.',
      jsonb_build_object(
        'event', 'payment_pending_verification',
        'yatra_id', v_yatra.id,
        'payment_id', v_payment_id,
        'interest_id', p_interest_id
      )
    );
  end if;

  return jsonb_build_object(
    'result', 'pending_verification',
    'payment_id', v_payment_id
  );
end;
$$;

revoke all on function public.confirm_qr_payment(uuid, text) from public, anon;
grant execute on function public.confirm_qr_payment(uuid, text) to authenticated;

-- 3. Allow the traveller to attach a payment screenshot proof & optional UTR/reference to their payment record.
create or replace function public.submit_payment_proof(
  p_interest_id uuid,
  p_proof_path text,
  p_transaction_reference text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_interest public.interest_requests;
  v_yatra public.yatras;
  v_org_profile_id uuid;
  v_traveller_name text;
  v_payment public.payments;
  v_clean_path text := trim(coalesce(p_proof_path, ''));
  v_clean_ref text := nullif(trim(coalesce(p_transaction_reference, '')), '');
begin
  if not public.is_active_account() then
    raise exception 'Account is blocked or inactive';
  end if;

  if v_clean_path = '' or split_part(v_clean_path, '/', 1) <> auth.uid()::text then
    raise exception 'Invalid payment proof storage path';
  end if;

  select * into v_interest from public.interest_requests where id = p_interest_id;
  if not found or v_interest.user_id <> auth.uid() then
    raise exception 'Forbidden';
  end if;

  select *
  into v_payment
  from public.payments
  where interest_id = p_interest_id
  order by (status = 'pending') desc, (status = 'successful') desc, created_at desc
  limit 1
  for update;

  if not found then
    raise exception 'Please tap "I have paid" first before uploading a screenshot';
  end if;

  update public.payments
  set proof_path = v_clean_path,
      transaction_reference = coalesce(v_clean_ref, transaction_reference),
      verification_status = case when verification_status = 'verified' then 'verified' else 'unverified' end,
      proof_deleted_at = null
  where id = v_payment.id;

  select * into v_yatra from public.yatras where id = v_interest.yatra_id;
  select o.profile_id into v_org_profile_id from public.organisers o where o.id = v_yatra.organiser_id;
  select full_name into v_traveller_name from public.profiles where id = auth.uid();

  if v_org_profile_id is not null then
    perform public.notify_user(
      v_org_profile_id,
      'booking',
      'Payment screenshot uploaded',
      coalesce(nullif(trim(v_traveller_name), ''), 'A traveller') || ' uploaded payment proof for ' || v_yatra.name || '.',
      jsonb_build_object(
        'event', 'payment_proof_uploaded',
        'yatra_id', v_yatra.id,
        'payment_id', v_payment.id,
        'interest_id', p_interest_id
      )
    );
  end if;

  perform public.write_audit(
    'submit_payment_proof',
    'payment',
    v_payment.id,
    jsonb_build_object('interest_id', p_interest_id, 'has_reference', v_clean_ref is not null)
  );

  return v_payment.id;
end;
$$;

revoke all on function public.submit_payment_proof(uuid, text, text) from public, anon;
grant execute on function public.submit_payment_proof(uuid, text, text) to authenticated;

-- 4. Organiser verifies or rejects a pending QR payment. Verification confirms the seat (without auto-adding to chat_members).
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
  v_yatra public.yatras;
  v_confirmed integer;
  v_receipt text;
begin
  if p_verification_status not in ('verified', 'unverified', 'rejected') then
    raise exception 'Invalid verification status';
  end if;

  select pay.*
  into v_pay
  from public.payments pay
  where pay.id = p_payment_id
  for update;

  if not found then
    raise exception 'Payment record not found';
  end if;

  select * into v_yatra
  from public.yatras y
  where y.id = v_pay.yatra_id
  for update;

  if not public.is_admin() and v_yatra.organiser_id is distinct from public.my_organiser_id() then
    raise exception 'Forbidden';
  end if;

  if p_verification_status = 'verified' and v_pay.status = 'pending' then
    select count(*) into v_confirmed
    from public.bookings
    where yatra_id = v_yatra.id and status = 'confirmed';

    if v_confirmed >= v_yatra.total_seats then
      update public.payments
      set status = 'failed',
          verification_status = 'verified',
          verified_at = now(),
          verified_by = auth.uid(),
          verification_note = nullif(trim(coalesce(p_note, '')), ''),
          note = 'Capacity full before verification. User moved to waitlist.'
      where id = p_payment_id;

      if v_pay.interest_id is not null then
        update public.interest_requests
        set status = 'waitlisted', updated_at = now()
        where id = v_pay.interest_id;
      end if;

      perform public.notify_user(
        v_pay.user_id,
        'booking',
        'Yatra is full',
        v_yatra.name || ' reached full capacity before your payment could be confirmed. You have been moved to the waitlist.',
        jsonb_build_object('yatra_id', v_yatra.id, 'payment_id', p_payment_id)
      );
    else
      v_receipt := coalesce(
        v_pay.receipt_number,
        'JY' || to_char(now(), 'YYMMDD') || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))
      );

      update public.payments
      set status = 'successful',
          receipt_number = v_receipt,
          verification_status = 'verified',
          verified_at = now(),
          verified_by = auth.uid(),
          verification_note = nullif(trim(coalesce(p_note, '')), ''),
          note = 'Verified by organiser'
      where id = p_payment_id;

      insert into public.bookings (yatra_id, user_id, payment_id, status)
      values (v_yatra.id, v_pay.user_id, p_payment_id, 'confirmed')
      on conflict (yatra_id, user_id) do update
        set status = 'confirmed',
            payment_id = excluded.payment_id;

      if v_pay.interest_id is not null then
        update public.interest_requests
        set status = 'confirmed', updated_at = now()
        where id = v_pay.interest_id;
      end if;

      perform public.ensure_yatra_chat(v_yatra.id);

      perform public.notify_user(
        v_pay.user_id,
        'booking',
        'Payment verified & seat confirmed',
        'Your payment for ' || v_yatra.name || ' is verified. Receipt ' || v_receipt || '. The organiser will add you to the Yatra group.',
        jsonb_build_object('yatra_id', v_yatra.id, 'payment_id', p_payment_id, 'receipt_number', v_receipt)
      );
    end if;
  elsif p_verification_status = 'rejected' then
    update public.payments
    set status = case when v_pay.status = 'pending' then 'failed'::public.payment_status else v_pay.status end,
        verification_status = 'rejected',
        verified_at = null,
        verified_by = null,
        verification_note = nullif(trim(coalesce(p_note, '')), '')
    where id = p_payment_id;

    perform public.notify_user(
      v_pay.user_id,
      'booking',
      'Payment proof rejected',
      'Your payment proof for ' || v_yatra.name || ' was not approved. Please re-check and upload a valid screenshot.',
      jsonb_build_object('yatra_id', v_yatra.id, 'payment_id', p_payment_id, 'interest_id', v_pay.interest_id)
    );
  else
    update public.payments
    set verification_status = p_verification_status,
        verified_at = case when p_verification_status = 'verified' then now() else null end,
        verified_by = case when p_verification_status = 'verified' then auth.uid() else null end,
        verification_note = nullif(trim(coalesce(p_note, '')), '')
    where id = p_payment_id;
  end if;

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

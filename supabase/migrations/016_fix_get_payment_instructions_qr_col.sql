-- Migration 016: Fix platform_settings QR column name (default_upi_qr_path) in get_payment_instructions.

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

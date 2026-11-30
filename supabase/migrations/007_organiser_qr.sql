-- Add organiser-level default UPI ID and QR path (provided when creating/updating the account)
-- and update get_payment_instructions to fall back: Yatra -> Organiser -> Platform settings.

alter table public.organisers
  add column if not exists upi_id text,
  add column if not exists upi_qr_path text;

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

  return jsonb_build_object(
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
    'approval_copy', 'Your request is approved. Your seat is confirmed only after successful payment and if a seat is still available.'
  );
end;
$$;

drop function if exists public.upsert_my_organiser_profile(text, text, text, text, text, text, text, uuid);

create or replace function public.upsert_my_organiser_profile(
  p_organiser_name text,
  p_description text,
  p_logo_path text,
  p_business_name text,
  p_upi_note text default null,
  p_instagram_url text default null,
  p_website_url text default null,
  p_public_city_id uuid default null,
  p_upi_id text default null,
  p_upi_qr_path text default null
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
      instagram_url = case
        when p_instagram_url is null then instagram_url
        else nullif(trim(p_instagram_url), '')
      end,
      website_url = case
        when p_website_url is null then website_url
        else nullif(trim(p_website_url), '')
      end,
      public_city_id = coalesce(p_public_city_id, public_city_id),
      upi_id = case
        when p_upi_id is null then upi_id
        else nullif(trim(p_upi_id), '')
      end,
      upi_qr_path = coalesce(nullif(trim(p_upi_qr_path), ''), upi_qr_path)
  where profile_id = auth.uid();
  if not found then
    raise exception 'Organiser profile not found';
  end if;
  perform public.write_audit('update_organiser_profile', 'organiser', public.my_organiser_id(), '{}'::jsonb);
end;
$$;

grant execute on function public.upsert_my_organiser_profile(
  text, text, text, text, text, text, text, uuid, text, text
) to authenticated;

create or replace function public.admin_update_organiser_qr(
  p_id uuid,
  p_upi_id text default null,
  p_upi_qr_path text default null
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
  set upi_id = coalesce(nullif(trim(p_upi_id), ''), upi_id),
      upi_qr_path = coalesce(nullif(trim(p_upi_qr_path), ''), upi_qr_path)
  where id = p_id;
  if not found then
    raise exception 'Organiser not found';
  end if;
  perform public.write_audit('update_organiser_qr', 'organiser', p_id, '{}'::jsonb);
end;
$$;

grant execute on function public.admin_update_organiser_qr(uuid, text, text) to authenticated;


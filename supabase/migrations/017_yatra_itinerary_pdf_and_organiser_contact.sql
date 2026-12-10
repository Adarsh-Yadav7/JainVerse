-- Migration 017: Yatra custom itinerary PDF support & optional organiser contact number update.

-- 1. Add optional itinerary_pdf_path to public.yatras
alter table public.yatras
  add column if not exists itinerary_pdf_path text;

-- 2. Allow PDF uploads in yatra-media storage bucket
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
where id = 'yatra-media';

-- 3. Permit owning organisers (and admins) to upload .pdf itinerary files under {yatraId}/{filename}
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
  if v_seg1 ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and v_seg3 = ''
     and p_name ~* '^[0-9a-f-]+/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp|pdf)$' then
    v_yatra_id := v_seg1::uuid;
    return exists (
      select 1 from public.yatras y
      where y.id = v_yatra_id and y.organiser_id = v_org_id
    );
  end if;

  return false;
end;
$$;

-- 4. Refresh yatra_cards view to expose itinerary_pdf_path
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
  o.public_city_id as organiser_public_city_id,
  y.itinerary_pdf_path
from public.yatras y
join public.cities sc on sc.id = y.starting_city_id
join public.destinations d on d.id = y.destination_id
join public.organisers o on o.id = y.organiser_id;

grant select on public.yatra_cards to anon, authenticated;

-- 5. Allow organisers to optionally save/update their contact number (no OTP verification)
drop function if exists public.upsert_my_organiser_profile(
  text, text, text, text, text, text, text, uuid, text, text
);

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
  p_upi_qr_path text default null,
  p_mobile text default null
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
      upi_qr_path = coalesce(nullif(trim(p_upi_qr_path), ''), upi_qr_path),
      mobile = case
        when p_mobile is null then mobile
        else nullif(trim(p_mobile), '')
      end
  where profile_id = auth.uid();
  if not found then
    raise exception 'Organiser profile not found';
  end if;
  perform public.write_audit('update_organiser_profile', 'organiser', public.my_organiser_id(), '{}'::jsonb);
end;
$$;

revoke all on function public.upsert_my_organiser_profile(
  text, text, text, text, text, text, text, uuid, text, text, text
) from public, anon;
grant execute on function public.upsert_my_organiser_profile(
  text, text, text, text, text, text, text, uuid, text, text, text
) to authenticated;

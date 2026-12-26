-- 1. Make traveller profile photo optional in missing_profile_fields and complete_user_profile.
-- 2. Allow authenticated users to resolve or create a custom home city when selecting "Other".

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
  if v_extra.user_id is null or coalesce(trim(v_extra.occupation_category), '') = '' then
    v_missing := array_append(v_missing, 'occupation_category');
  elsif v_extra.occupation_category not in ('homemaker', 'prefer_not_to_say')
    and coalesce(trim(v_extra.occupation_detail), '') = '' then
    v_missing := array_append(v_missing, 'occupation_detail');
  end if;

  return v_missing;
end;
$$;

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

create or replace function public.resolve_user_home_city(p_city_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean text := regexp_replace(trim(coalesce(p_city_name, '')), '\s+', ' ', 'g');
  v_norm text;
  v_id uuid;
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

  if length(v_clean) < 2 or length(v_clean) > 80 then
    raise exception 'Enter a valid city name (2–80 characters).';
  end if;

  v_norm := lower(v_clean);

  select id into v_id
  from public.cities
  where coalesce(normalized_name, lower(trim(name))) = v_norm
  order by case when is_active then 0 else 1 end, created_at asc
  limit 1;

  if v_id is not null then
    return v_id;
  end if;

  insert into public.cities (
    name,
    normalized_name,
    country,
    provider,
    is_active
  )
  values (
    v_clean,
    v_norm,
    'India',
    'user_entered',
    true
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.missing_profile_fields(uuid) from public, anon;
grant execute on function public.missing_profile_fields(uuid) to authenticated;

revoke all on function public.complete_user_profile(text, date, text, uuid, text, text, text, text, text) from public, anon;
grant execute on function public.complete_user_profile(text, date, text, uuid, text, text, text, text, text) to authenticated;

revoke all on function public.resolve_user_home_city(text) from public, anon;
grant execute on function public.resolve_user_home_city(text) to authenticated;

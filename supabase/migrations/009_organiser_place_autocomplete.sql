-- Organiser State + Place Autocomplete Location Support

alter table public.cities
  add column if not exists provider text,
  add column if not exists provider_place_id text,
  add column if not exists formatted_address text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

update public.cities
set normalized_name = lower(trim(name))
where normalized_name is null;

alter table public.destinations
  add column if not exists normalized_name text,
  add column if not exists provider text,
  add column if not exists provider_place_id text,
  add column if not exists formatted_address text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

update public.destinations
set normalized_name = lower(trim(name))
where normalized_name is null;

-- Replace single-column name uniqueness with state-scoped uniqueness so towns sharing a name
-- across different Indian states can coexist while preserving all existing records.
alter table public.cities drop constraint if exists cities_name_key;
alter table public.destinations drop constraint if exists destinations_name_key;

create unique index if not exists idx_cities_provider_place
  on public.cities (provider, provider_place_id)
  where provider is not null and provider_place_id is not null;

create unique index if not exists idx_cities_name_state
  on public.cities (coalesce(normalized_name, lower(trim(name))), coalesce(lower(trim(state)), ''));

create unique index if not exists idx_destinations_provider_place
  on public.destinations (provider, provider_place_id)
  where provider is not null and provider_place_id is not null;

create unique index if not exists idx_destinations_name_state
  on public.destinations (coalesce(normalized_name, lower(trim(name))), coalesce(lower(trim(state)), ''));

create or replace function public.resolve_or_create_city(
  p_name text,
  p_state text,
  p_country text default 'India',
  p_provider text default null,
  p_provider_place_id text default null,
  p_formatted_address text default null,
  p_latitude double precision default null,
  p_longitude double precision default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := trim(coalesce(p_name, ''));
  v_state text := trim(coalesce(p_state, ''));
  v_country text := coalesce(nullif(trim(coalesce(p_country, '')), ''), 'India');
  v_provider text := nullif(trim(coalesce(p_provider, '')), '');
  v_place_id text := nullif(trim(coalesce(p_provider_place_id, '')), '');
  v_formatted text := nullif(trim(coalesce(p_formatted_address, '')), '');
  v_norm text;
  v_id uuid;
begin
  if public.my_organiser_id() is null and not public.is_admin() then
    raise exception 'Organiser or admin access required.';
  end if;

  if v_name = '' then
    raise exception 'Place name is required.';
  end if;

  if v_state = '' then
    raise exception 'State is required.';
  end if;

  if v_provider is null or v_place_id is null then
    raise exception 'Select a verified place suggestion from autocomplete.';
  end if;

  v_norm := lower(v_name);

  -- 1. Match by verified provider + provider_place_id.
  select id into v_id
  from public.cities
  where provider = v_provider
    and provider_place_id = v_place_id
  limit 1;

  if v_id is not null then
    return v_id;
  end if;

  -- 2. Match by normalized name + exact state (or legacy un-stated row selected explicitly).
  select id into v_id
  from public.cities
  where coalesce(normalized_name, lower(trim(name))) = v_norm
    and (
      lower(trim(coalesce(state, ''))) = lower(v_state)
      or state is null
      or trim(state) = ''
    )
  order by case when lower(trim(coalesce(state, ''))) = lower(v_state) then 0 else 1 end
  limit 1;

  if v_id is not null then
    update public.cities
    set
      state = coalesce(nullif(trim(state), ''), v_state),
      country = coalesce(nullif(trim(country), ''), v_country),
      normalized_name = coalesce(normalized_name, v_norm),
      provider = coalesce(provider, v_provider),
      provider_place_id = coalesce(provider_place_id, v_place_id),
      formatted_address = coalesce(formatted_address, v_formatted),
      latitude = coalesce(latitude, p_latitude),
      longitude = coalesce(longitude, p_longitude)
    where id = v_id;
    return v_id;
  end if;

  insert into public.cities (
    name,
    normalized_name,
    state,
    country,
    provider,
    provider_place_id,
    formatted_address,
    latitude,
    longitude,
    is_active
  )
  values (
    v_name,
    v_norm,
    v_state,
    v_country,
    v_provider,
    v_place_id,
    coalesce(v_formatted, v_name || ', ' || v_state || ', ' || v_country),
    p_latitude,
    p_longitude,
    true
  )
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.resolve_or_create_destination(
  p_name text,
  p_state text,
  p_country text default 'India',
  p_provider text default null,
  p_provider_place_id text default null,
  p_formatted_address text default null,
  p_latitude double precision default null,
  p_longitude double precision default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := trim(coalesce(p_name, ''));
  v_state text := trim(coalesce(p_state, ''));
  v_country text := coalesce(nullif(trim(coalesce(p_country, '')), ''), 'India');
  v_provider text := nullif(trim(coalesce(p_provider, '')), '');
  v_place_id text := nullif(trim(coalesce(p_provider_place_id, '')), '');
  v_formatted text := nullif(trim(coalesce(p_formatted_address, '')), '');
  v_norm text;
  v_id uuid;
begin
  if public.my_organiser_id() is null and not public.is_admin() then
    raise exception 'Organiser or admin access required.';
  end if;

  if v_name = '' then
    raise exception 'Destination name is required.';
  end if;

  if v_state = '' then
    raise exception 'State is required.';
  end if;

  if v_provider is null or v_place_id is null then
    raise exception 'Select a verified destination suggestion from autocomplete.';
  end if;

  v_norm := lower(v_name);

  select id into v_id
  from public.destinations
  where provider = v_provider
    and provider_place_id = v_place_id
  limit 1;

  if v_id is not null then
    return v_id;
  end if;

  select id into v_id
  from public.destinations
  where coalesce(normalized_name, lower(trim(name))) = v_norm
    and (
      lower(trim(coalesce(state, ''))) = lower(v_state)
      or state is null
      or trim(state) = ''
    )
  order by case when lower(trim(coalesce(state, ''))) = lower(v_state) then 0 else 1 end
  limit 1;

  if v_id is not null then
    update public.destinations
    set
      state = coalesce(nullif(trim(state), ''), v_state),
      country = coalesce(nullif(trim(country), ''), v_country),
      normalized_name = coalesce(normalized_name, v_norm),
      provider = coalesce(provider, v_provider),
      provider_place_id = coalesce(provider_place_id, v_place_id),
      formatted_address = coalesce(formatted_address, v_formatted),
      latitude = coalesce(latitude, p_latitude),
      longitude = coalesce(longitude, p_longitude)
    where id = v_id;
    return v_id;
  end if;

  insert into public.destinations (
    name,
    normalized_name,
    state,
    country,
    provider,
    provider_place_id,
    formatted_address,
    latitude,
    longitude,
    is_popular,
    is_active
  )
  values (
    v_name,
    v_norm,
    v_state,
    v_country,
    v_provider,
    v_place_id,
    coalesce(v_formatted, v_name || ', ' || v_state || ', ' || v_country),
    p_latitude,
    p_longitude,
    false,
    true
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.resolve_or_create_city(
  text, text, text, text, text, text, double precision, double precision
) from public;
grant execute on function public.resolve_or_create_city(
  text, text, text, text, text, text, double precision, double precision
) to authenticated;

revoke all on function public.resolve_or_create_destination(
  text, text, text, text, text, text, double precision, double precision
) from public;
grant execute on function public.resolve_or_create_destination(
  text, text, text, text, text, text, double precision, double precision
) to authenticated;


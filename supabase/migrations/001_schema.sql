-- Jain Yatra Phase 1 schema.
-- Seat confirmation is atomic in allocate_seat (see 002). provider defaults to 'qr'.
-- A later Razorpay webhook should call allocate_seat with provider 'razorpay'.

create extension if not exists pgcrypto;

do $$ begin
  create type public.app_role as enum ('user', 'organiser', 'admin');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.interest_status as enum (
    'submitted', 'approved', 'rejected', 'confirmed', 'waitlisted', 'sold_out', 'cancelled'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.payment_status as enum (
    'pending', 'successful', 'failed', 'refunded', 'partially_refunded'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.yatra_status as enum (
    'draft', 'pending_review', 'published', 'registration_closed', 'cancelled', 'completed'
  );
exception when duplicate_object then null;
end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null default 'user',
  full_name text not null default '',
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index if not exists profiles_phone_unique
  on public.profiles (phone)
  where phone is not null and phone <> '';

create table if not exists public.cities (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  is_active boolean not null default true
);

create table if not exists public.destinations (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  is_popular boolean not null default false,
  is_active boolean not null default true
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  is_active boolean not null default true
);

create table if not exists public.user_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  email text,
  date_of_birth date,
  home_city_id uuid references public.cities (id),
  photo_path text,
  emergency_contact_name text,
  emergency_contact_phone text,
  notify_discovery boolean not null default true,
  notify_booking boolean not null default true,
  notify_travel boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.organisers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  organiser_name text not null,
  contact_person text,
  mobile text,
  email text,
  city_id uuid references public.cities (id),
  business_name text,
  description text,
  logo_path text,
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'verified', 'revoked')),
  account_status text not null default 'active'
    check (account_status in ('active', 'suspended')),
  admin_notes text,
  is_featured boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.platform_settings (
  id integer primary key default 1 check (id = 1),
  support_phone text,
  support_email text,
  support_whatsapp text,
  terms text,
  privacy text,
  cancellation_policy text,
  commission_percent numeric(6, 2) not null default 0,
  first_yatras_require_approval integer not null default 3,
  default_upi_id text,
  default_upi_qr_path text,
  allow_dev_otp boolean not null default true,
  dev_otp_code text not null default '123456'
);

create table if not exists public.yatras (
  id uuid primary key default gen_random_uuid(),
  organiser_id uuid not null references public.organisers (id) on delete cascade,
  category_id uuid references public.categories (id),
  name text not null,
  destination_id uuid not null references public.destinations (id),
  starting_city_id uuid not null references public.cities (id),
  departure_date date not null,
  return_date date not null,
  total_seats integer not null check (total_seats > 0),
  package_price numeric(12, 2) not null check (package_price >= 0),
  description text,
  itinerary_text text,
  accommodation text,
  transportation text,
  food text,
  inclusions text,
  exclusions text,
  cover_path text,
  terms text,
  min_age integer,
  max_age integer,
  status public.yatra_status not null default 'draft',
  upi_id text,
  upi_qr_path text,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (return_date >= departure_date),
  check (min_age is null or min_age >= 0),
  check (max_age is null or min_age is null or max_age >= min_age)
);

create index if not exists yatras_departure_idx on public.yatras (departure_date);
create index if not exists yatras_city_idx on public.yatras (starting_city_id);
create index if not exists yatras_destination_idx on public.yatras (destination_id);
create index if not exists yatras_organiser_idx on public.yatras (organiser_id);

create table if not exists public.yatra_days (
  id uuid primary key default gen_random_uuid(),
  yatra_id uuid not null references public.yatras (id) on delete cascade,
  day_number integer not null check (day_number > 0),
  title text not null default '',
  details text not null default '',
  unique (yatra_id, day_number)
);

create table if not exists public.yatra_images (
  id uuid primary key default gen_random_uuid(),
  yatra_id uuid not null references public.yatras (id) on delete cascade,
  storage_path text not null,
  sort_order integer not null default 0
);

create table if not exists public.interest_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  yatra_id uuid not null references public.yatras (id) on delete cascade,
  status public.interest_status not null default 'submitted',
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists interest_one_active
  on public.interest_requests (user_id, yatra_id)
  where status in ('submitted', 'approved', 'waitlisted', 'confirmed');

create index if not exists interest_yatra_idx on public.interest_requests (yatra_id, status);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  interest_id uuid not null references public.interest_requests (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  yatra_id uuid not null references public.yatras (id),
  amount numeric(12, 2) not null,
  method text not null default 'qr_upi',
  status public.payment_status not null,
  provider text not null default 'qr' check (provider in ('qr', 'razorpay')),
  provider_payment_id text,
  idempotency_key text not null unique,
  receipt_number text unique,
  refund_requested boolean not null default false,
  note text,
  created_at timestamptz not null default now()
);

create unique index if not exists payments_provider_id_unique
  on public.payments (provider, provider_payment_id)
  where provider_payment_id is not null;

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  yatra_id uuid not null references public.yatras (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  payment_id uuid references public.payments (id),
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
  internal_note text,
  created_at timestamptz not null default now(),
  unique (yatra_id, user_id)
);

create table if not exists public.chat_threads (
  id uuid primary key default gen_random_uuid(),
  yatra_id uuid not null unique references public.yatras (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_members (
  thread_id uuid not null references public.chat_threads (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  member_role text not null default 'member' check (member_role in ('admin', 'member')),
  primary key (thread_id, user_id)
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.chat_threads (id) on delete cascade,
  sender_id uuid not null references public.profiles (id),
  body text not null default '',
  attachment_path text,
  is_announcement boolean not null default false,
  is_pinned boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_thread_idx on public.chat_messages (thread_id, created_at);

create table if not exists public.chat_reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.chat_messages (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id),
  reason text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  category text not null check (category in ('discovery', 'booking', 'travel')),
  title text not null,
  body text not null,
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

create table if not exists public.notification_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

create table if not exists public.device_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  token text not null unique,
  platform text,
  created_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  yatra_id uuid not null references public.yatras (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  organiser_id uuid not null references public.organisers (id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  body text,
  created_at timestamptz not null default now(),
  unique (yatra_id, user_id)
);

create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('user', 'organiser', 'yatra', 'review', 'other')),
  target_id uuid,
  body text not null,
  status text not null default 'open' check (status in ('open', 'resolved')),
  resolution text,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.app_role := 'user';
  v_meta_role text;
begin
  v_meta_role := new.raw_user_meta_data->>'role';
  if v_meta_role in ('user', 'organiser', 'admin') then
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

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

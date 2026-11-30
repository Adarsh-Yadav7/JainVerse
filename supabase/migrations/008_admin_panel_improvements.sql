-- Admin Panel Improvements (Phase 1):
-- 1. Blocking columns, constraints, and backend active-account enforcement for blocked organisers & travellers.
-- 2. Organiser edit, block/unblock (with reason), and full detail inspection RPCs.
-- 3. Traveller block/unblock (with reason) and full detail inspection RPCs.
-- 4. Yatra hide/unpublish/republish/cancel (with reason) and full detail inspection RPCs.
-- 5. Payment listing, organiser collections, and two-step refund initiation/provider confirmation.
-- 6. Complaints (resolved/dismissed + admin notes), gallery/photo moderation, soft-hide review moderation, and Audit Logs RPC.

-- ============================================================================
-- 1. SCHEMA ADDITIONS & ACCESS-CONTROL HARDENING
-- ============================================================================

alter table public.profiles
  add column if not exists blocked_reason text,
  add column if not exists blocked_at timestamptz,
  add column if not exists blocked_by uuid references public.profiles (id);

alter table public.organisers
  drop constraint if exists organisers_account_status_check;

alter table public.organisers
  add constraint organisers_account_status_check
  check (account_status in ('active', 'suspended', 'blocked'));

alter table public.organisers
  add column if not exists blocked_reason text,
  add column if not exists blocked_at timestamptz,
  add column if not exists blocked_by uuid references public.profiles (id);

alter table public.yatras
  add column if not exists is_hidden boolean not null default false,
  add column if not exists moderation_reason text,
  add column if not exists cancellation_reason text,
  add column if not exists moderated_by uuid references public.profiles (id),
  add column if not exists moderated_at timestamptz;

alter table public.payments
  add column if not exists refund_status text not null default 'none'
    check (refund_status in ('none', 'initiated', 'processed', 'failed')),
  add column if not exists refund_reason text,
  add column if not exists refund_initiated_at timestamptz,
  add column if not exists refund_initiated_by uuid references public.profiles (id),
  add column if not exists refund_reference text;

alter table public.complaints
  drop constraint if exists complaints_status_check;

alter table public.complaints
  add constraint complaints_status_check
  check (status in ('open', 'resolved', 'dismissed'));

alter table public.complaints
  add column if not exists admin_notes text,
  add column if not exists resolved_by uuid references public.profiles (id),
  add column if not exists resolved_at timestamptz;

alter table public.organiser_yatra_galleries
  add column if not exists moderation_reason text,
  add column if not exists moderated_by uuid references public.profiles (id),
  add column if not exists moderated_at timestamptz;

alter table public.organiser_yatra_photos
  add column if not exists is_hidden boolean not null default false,
  add column if not exists hidden_reason text,
  add column if not exists moderated_by uuid references public.profiles (id),
  add column if not exists moderated_at timestamptz;

alter table public.reviews
  add column if not exists removed_reason text,
  add column if not exists moderated_by uuid references public.profiles (id),
  add column if not exists moderated_at timestamptz;

-- Active-account guard used across RPCs and RLS so blocked/suspended accounts lose protected access immediately.
create or replace function public.is_active_account()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and is_active
      and account_status = 'active'
  )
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
    where id = auth.uid()
      and role = 'admin'
      and is_active
      and account_status = 'active'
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
    and p.account_status = 'active'
    and o.account_status = 'active'
$$;

create or replace function public.is_chat_member(p_thread_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or (
    public.is_active_account()
    and exists (
      select 1 from public.chat_members
      where thread_id = p_thread_id and user_id = auth.uid()
    )
  )
$$;

drop policy if exists chat_messages_insert on public.chat_messages;
create policy chat_messages_insert on public.chat_messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.is_active_account()
    and public.is_chat_member(thread_id)
  );

create or replace function public.confirm_qr_payment(p_interest_id uuid, p_idempotency_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_interest public.interest_requests;
begin
  if not public.is_active_account() then
    raise exception 'Account is blocked or inactive';
  end if;
  select * into v_interest from public.interest_requests where id = p_interest_id;
  if not found or v_interest.user_id <> auth.uid() then
    raise exception 'Forbidden';
  end if;
  return public.allocate_seat(p_interest_id, p_idempotency_key, 'qr', null, null);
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
  v_booking_id uuid;
  v_id uuid;
begin
  if not public.is_active_account() then
    raise exception 'Account is blocked or inactive';
  end if;
  if p_rating < 1 or p_rating > 5 then
    raise exception 'Rating must be 1 to 5';
  end if;

  select b.id, y.organiser_id
    into v_booking_id, v_org
  from public.bookings b
  join public.yatras y on y.id = b.yatra_id
  where b.user_id = auth.uid()
    and b.yatra_id = p_yatra_id
    and b.status = 'confirmed'
    and y.status = 'completed'
  limit 1;

  if v_booking_id is null then
    raise exception 'You can review a Yatra after you have completed it';
  end if;

  insert into public.reviews (yatra_id, user_id, organiser_id, booking_id, rating, body)
  values (p_yatra_id, auth.uid(), v_org, v_booking_id, p_rating, nullif(trim(coalesce(p_body, '')), ''))
  on conflict (yatra_id, user_id) do update
    set rating = excluded.rating,
        body = excluded.body,
        booking_id = coalesce(public.reviews.booking_id, excluded.booking_id)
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
  if not public.is_active_account() then
    raise exception 'Account is blocked or inactive';
  end if;
  if coalesce(trim(p_body), '') = '' then
    raise exception 'Describe the complaint';
  end if;
  insert into public.complaints (created_by, target_type, target_id, body)
  values (auth.uid(), p_target_type, p_target_id, trim(p_body))
  returning id into v_id;
  return v_id;
end;
$$;

-- Prevent organisers from republishing an admin-hidden Yatra.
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
  if v_yatra.is_hidden and not public.is_admin() then
    raise exception 'This Yatra was hidden by an administrator';
  end if;
  if v_yatra.status not in ('draft', 'pending_review') and not public.is_admin() then
    raise exception 'This Yatra cannot be published from its current status';
  end if;

  perform set_config('jain.allow_status', 'on', true);
  update public.yatras
  set status = 'published',
      is_hidden = false,
      published_at = coalesce(published_at, now()),
      updated_at = now()
  where id = p_yatra_id;

  perform public.ensure_yatra_chat(p_yatra_id);
  perform public.write_audit('publish_yatra', 'yatra', p_yatra_id, jsonb_build_object('status', 'published'));
  return 'published'::public.yatra_status;
end;
$$;

-- Hide individual moderated photos from non-admins in RLS and Home feed RPC.
drop policy if exists gallery_photos_select on public.organiser_yatra_photos;
create policy gallery_photos_select on public.organiser_yatra_photos
  for select to authenticated
  using (
    public.is_admin()
    or (
      is_hidden = false
      and exists (
        select 1 from public.organiser_yatra_galleries g
        where g.id = organiser_yatra_photos.gallery_id
          and (g.status = 'published' or g.organiser_id = public.my_organiser_id())
      )
    )
  );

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
    and p.is_hidden = false
    and g.status = 'published'
    and y.status = 'completed'
    and y.is_hidden = false
    and o.account_status = 'active'
  order by coalesce(g.published_at, g.created_at) desc, p.sort_order asc, p.created_at asc
  limit greatest(1, least(coalesce(p_limit, 12), 40))
$$;

-- ============================================================================
-- 2. ADMIN ORGANISER MANAGEMENT RPCS
-- ============================================================================

create or replace function public.admin_list_organisers()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    jsonb_agg(
      to_jsonb(o) || jsonb_build_object(
        'city_name', coalesce(pc.name, c.name),
        'yatra_count', (select count(*) from public.yatras y where y.organiser_id = o.id),
        'average_rating', public.organiser_rating(o.id),
        'review_count', public.organiser_review_count(o.id),
        'open_complaints_count', (
          select count(*) from public.complaints cmp
          where cmp.status = 'open'
            and (
              (cmp.target_type = 'organiser' and cmp.target_id = o.id)
              or (cmp.target_type = 'yatra' and cmp.target_id in (select id from public.yatras y2 where y2.organiser_id = o.id))
            )
        )
      )
      order by o.created_at desc
    ),
    '[]'::jsonb
  )
  from public.organisers o
  left join public.cities c on c.id = o.city_id
  left join public.cities pc on pc.id = o.public_city_id
  where public.is_admin()
$$;

create or replace function public.admin_get_organiser_detail(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_org public.organisers;
  v_city text;
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;

  select * into v_org from public.organisers where id = p_id;
  if not found then
    raise exception 'Organiser not found';
  end if;

  select name into v_city from public.cities where id = coalesce(v_org.public_city_id, v_org.city_id);

  return jsonb_build_object(
    'organiser', to_jsonb(v_org) || jsonb_build_object(
      'city_name', v_city,
      'average_rating', public.organiser_rating(v_org.id),
      'review_count', public.organiser_review_count(v_org.id)
    ),
    'yatras', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', y.id,
          'name', y.name,
          'status', y.status,
          'is_hidden', y.is_hidden,
          'departure_date', y.departure_date,
          'return_date', y.return_date,
          'total_seats', y.total_seats,
          'confirmed_count', public.confirmed_seat_count(y.id),
          'package_price', y.package_price,
          'starting_city_name', sc.name,
          'destination_name', d.name
        )
        order by y.departure_date desc
      )
      from public.yatras y
      join public.cities sc on sc.id = y.starting_city_id
      join public.destinations d on d.id = y.destination_id
      where y.organiser_id = v_org.id
    ), '[]'::jsonb),
    'reviews', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'yatra_id', r.yatra_id,
          'yatra_name', y.name,
          'reviewer_name', coalesce(nullif(trim(pr.full_name), ''), 'Traveller'),
          'rating', r.rating,
          'body', r.body,
          'status', r.status,
          'removed_reason', r.removed_reason,
          'created_at', r.created_at
        )
        order by r.created_at desc
      )
      from public.reviews r
      join public.yatras y on y.id = r.yatra_id
      left join public.profiles pr on pr.id = r.user_id
      where r.organiser_id = v_org.id
    ), '[]'::jsonb),
    'complaints', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', c.id,
          'target_type', c.target_type,
          'target_id', c.target_id,
          'body', c.body,
          'status', c.status,
          'resolution', c.resolution,
          'admin_notes', c.admin_notes,
          'created_by_name', coalesce(nullif(trim(cp.full_name), ''), 'User'),
          'created_at', c.created_at
        )
        order by c.created_at desc
      )
      from public.complaints c
      left join public.profiles cp on cp.id = c.created_by
      where (c.target_type = 'organiser' and c.target_id = v_org.id)
         or (c.target_type = 'yatra' and c.target_id in (select id from public.yatras y3 where y3.organiser_id = v_org.id))
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.admin_edit_organiser(
  p_id uuid,
  p_organiser_name text,
  p_contact_person text default null,
  p_mobile text default null,
  p_email text default null,
  p_city_id uuid default null,
  p_business_name text default null,
  p_description text default null,
  p_instagram_url text default null,
  p_website_url text default null,
  p_admin_notes text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := trim(coalesce(p_organiser_name, ''));
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;
  if v_name = '' then
    raise exception 'Organiser name is required';
  end if;

  update public.organisers
  set organiser_name = v_name,
      contact_person = nullif(trim(coalesce(p_contact_person, '')), ''),
      mobile = nullif(trim(coalesce(p_mobile, '')), ''),
      email = coalesce(nullif(lower(trim(coalesce(p_email, ''))), ''), email),
      city_id = coalesce(p_city_id, city_id),
      public_city_id = coalesce(p_city_id, public_city_id),
      business_name = nullif(trim(coalesce(p_business_name, '')), ''),
      description = nullif(trim(coalesce(p_description, '')), ''),
      instagram_url = nullif(trim(coalesce(p_instagram_url, '')), ''),
      website_url = nullif(trim(coalesce(p_website_url, '')), ''),
      admin_notes = nullif(trim(coalesce(p_admin_notes, '')), '')
  where id = p_id;

  if not found then
    raise exception 'Organiser not found';
  end if;

  update public.profiles
  set full_name = v_name,
      updated_at = now()
  where id = (select profile_id from public.organisers where id = p_id);

  perform public.write_audit(
    'edit_organiser',
    'organiser',
    p_id,
    jsonb_build_object('organiser_name', v_name)
  );
end;
$$;

create or replace function public.admin_set_organiser_block(
  p_id uuid,
  p_blocked boolean,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text := trim(coalesce(p_reason, ''));
  v_profile_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;
  if p_blocked and v_reason = '' then
    raise exception 'A blocking reason is required';
  end if;

  select profile_id into v_profile_id from public.organisers where id = p_id;
  if not found then
    raise exception 'Organiser not found';
  end if;

  update public.organisers
  set account_status = case when p_blocked then 'blocked' else 'active' end,
      blocked_reason = case when p_blocked then v_reason else null end,
      blocked_at = case when p_blocked then now() else null end,
      blocked_by = case when p_blocked then auth.uid() else null end
  where id = p_id;

  update public.profiles
  set is_active = not p_blocked,
      account_status = case when p_blocked then 'blocked' else 'active' end,
      blocked_reason = case when p_blocked then v_reason else null end,
      blocked_at = case when p_blocked then now() else null end,
      blocked_by = case when p_blocked then auth.uid() else null end,
      updated_at = now()
  where id = v_profile_id;

  perform public.write_audit(
    case when p_blocked then 'block_organiser' else 'unblock_organiser' end,
    'organiser',
    p_id,
    jsonb_build_object('blocked', p_blocked, 'reason', nullif(v_reason, ''))
  );
end;
$$;

drop function if exists public.admin_update_organiser(uuid, text, text, boolean, text);

create or replace function public.admin_update_organiser(
  p_id uuid,
  p_verification text,
  p_account_status text,
  p_featured boolean,
  p_notes text,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old public.organisers;
  v_action text := 'admin_update_organiser';
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;

  select * into v_old from public.organisers where id = p_id;
  if not found then
    raise exception 'Organiser not found';
  end if;

  if p_account_status in ('blocked', 'suspended') and coalesce(trim(p_reason), '') = '' and v_old.account_status = 'active' then
    raise exception 'A reason is required to block or suspend an organiser';
  end if;

  update public.organisers
  set verification_status = coalesce(p_verification, verification_status),
      account_status = coalesce(p_account_status, account_status),
      is_featured = coalesce(p_featured, is_featured),
      admin_notes = p_notes,
      blocked_reason = case
        when p_account_status in ('blocked', 'suspended') then coalesce(nullif(trim(p_reason), ''), blocked_reason)
        when p_account_status = 'active' then null
        else blocked_reason
      end,
      blocked_at = case
        when p_account_status in ('blocked', 'suspended') then coalesce(blocked_at, now())
        when p_account_status = 'active' then null
        else blocked_at
      end,
      blocked_by = case
        when p_account_status in ('blocked', 'suspended') then coalesce(blocked_by, auth.uid())
        when p_account_status = 'active' then null
        else blocked_by
      end
  where id = p_id;

  update public.profiles p
  set is_active = (coalesce(p_account_status, v_old.account_status) = 'active'),
      account_status = case
        when coalesce(p_account_status, v_old.account_status) = 'active' then 'active'
        else coalesce(p_account_status, v_old.account_status)
      end,
      updated_at = now()
  where p.id = v_old.profile_id;

  if p_verification is distinct from v_old.verification_status then
    v_action := case when p_verification = 'verified' then 'verify_organiser' else 'revoke_organiser_verification' end;
  elsif p_account_status is distinct from v_old.account_status then
    v_action := case when p_account_status = 'active' then 'unblock_organiser' else 'block_organiser' end;
  end if;

  perform public.write_audit(
    v_action,
    'organiser',
    p_id,
    jsonb_build_object(
      'status', coalesce(p_account_status, v_old.account_status),
      'verification', coalesce(p_verification, v_old.verification_status),
      'featured', coalesce(p_featured, v_old.is_featured),
      'reason', nullif(trim(coalesce(p_reason, '')), '')
    )
  );
end;
$$;

-- ============================================================================
-- 3. ADMIN TRAVELLER MANAGEMENT RPCS
-- ============================================================================

create or replace function public.admin_list_users()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  from (
    select
      p.id,
      p.full_name,
      p.phone,
      up.email,
      p.is_active,
      p.account_status,
      p.blocked_reason,
      p.blocked_at,
      p.created_at,
      c.name as home_city,
      public.age_years(up.date_of_birth) as age_years,
      (up.profile_completed_at is not null) as profile_complete,
      (select count(*) from public.bookings b where b.user_id = p.id) as booking_count,
      (
        select count(*) from public.complaints cmp
        where cmp.created_by = p.id
           or (cmp.target_type in ('user', 'traveller') and cmp.target_id = p.id)
      ) as complaint_count
    from public.profiles p
    left join public.user_profiles up on up.user_id = p.id
    left join public.cities c on c.id = up.home_city_id
    where public.is_admin() and p.role = 'traveller'
    order by p.created_at desc
    limit 500
  ) t
$$;

create or replace function public.admin_get_traveller_detail(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
  v_extra public.user_profiles;
  v_city text;
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;

  select * into v_profile from public.profiles where id = p_user_id and role = 'traveller';
  if not found then
    raise exception 'Traveller not found';
  end if;

  select * into v_extra from public.user_profiles where user_id = p_user_id;
  select name into v_city from public.cities where id = v_extra.home_city_id;

  return jsonb_build_object(
    'traveller', jsonb_build_object(
      'id', v_profile.id,
      'full_name', v_profile.full_name,
      'phone', v_profile.phone,
      'email', v_extra.email,
      'is_active', v_profile.is_active,
      'account_status', v_profile.account_status,
      'blocked_reason', v_profile.blocked_reason,
      'blocked_at', v_profile.blocked_at,
      'home_city', v_city,
      'age_years', public.age_years(v_extra.date_of_birth),
      'occupation_category', v_extra.occupation_category,
      'occupation_detail', v_extra.occupation_detail,
      'emergency_contact_name', v_extra.emergency_contact_name,
      'emergency_contact_phone', v_extra.emergency_contact_phone,
      'profile_completed_at', v_extra.profile_completed_at,
      'created_at', v_profile.created_at
    ),
    'bookings', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', b.id,
          'yatra_id', b.yatra_id,
          'yatra_name', y.name,
          'departure_date', y.departure_date,
          'status', b.status,
          'amount', pay.amount,
          'payment_status', pay.status,
          'receipt_number', pay.receipt_number,
          'created_at', b.created_at
        )
        order by b.created_at desc
      )
      from public.bookings b
      join public.yatras y on y.id = b.yatra_id
      left join public.payments pay on pay.id = b.payment_id
      where b.user_id = p_user_id
    ), '[]'::jsonb),
    'interests', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', ir.id,
          'yatra_id', ir.yatra_id,
          'yatra_name', y.name,
          'status', ir.status,
          'rejection_reason', ir.rejection_reason,
          'created_at', ir.created_at
        )
        order by ir.created_at desc
      )
      from public.interest_requests ir
      join public.yatras y on y.id = ir.yatra_id
      where ir.user_id = p_user_id
    ), '[]'::jsonb),
    'complaints', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', c.id,
          'relation', case when c.created_by = p_user_id then 'submitted' else 'against' end,
          'target_type', c.target_type,
          'body', c.body,
          'status', c.status,
          'resolution', c.resolution,
          'created_at', c.created_at
        )
        order by c.created_at desc
      )
      from public.complaints c
      where c.created_by = p_user_id
         or (c.target_type in ('user', 'traveller') and c.target_id = p_user_id)
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.admin_set_user_block(
  p_user_id uuid,
  p_blocked boolean,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text := trim(coalesce(p_reason, ''));
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;
  if p_blocked and v_reason = '' then
    raise exception 'A blocking reason is required';
  end if;

  update public.profiles
  set is_active = not p_blocked,
      account_status = case when p_blocked then 'blocked' else 'active' end,
      blocked_reason = case when p_blocked then v_reason else null end,
      blocked_at = case when p_blocked then now() else null end,
      blocked_by = case when p_blocked then auth.uid() else null end,
      updated_at = now()
  where id = p_user_id and role = 'traveller';

  if not found then
    raise exception 'Traveller not found';
  end if;

  perform public.write_audit(
    case when p_blocked then 'block_traveller' else 'unblock_traveller' end,
    'profile',
    p_user_id,
    jsonb_build_object('blocked', p_blocked, 'reason', nullif(v_reason, ''))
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
  if not p_active then
    perform public.admin_set_user_block(p_user_id, true, 'Blocked by administrator');
  else
    perform public.admin_set_user_block(p_user_id, false, null);
  end if;
end;
$$;

-- ============================================================================
-- 4. ADMIN YATRA MODERATION & DETAIL RPCS
-- ============================================================================

create or replace function public.admin_list_yatras()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  from (
    select
      y.id,
      y.name,
      y.status,
      y.is_hidden,
      y.moderation_reason,
      y.cancellation_reason,
      y.departure_date,
      y.return_date,
      y.total_seats,
      y.package_price,
      y.organiser_id,
      o.organiser_name,
      sc.name as starting_city_name,
      d.name as destination_name,
      public.confirmed_seat_count(y.id) as confirmed_count,
      greatest(y.total_seats - public.confirmed_seat_count(y.id), 0) as seats_remaining,
      (select count(*) from public.interest_requests ir where ir.yatra_id = y.id) as interested_count,
      (select count(*) from public.complaints c where c.target_type = 'yatra' and c.target_id = y.id) as complaint_count
    from public.yatras y
    join public.organisers o on o.id = y.organiser_id
    join public.cities sc on sc.id = y.starting_city_id
    join public.destinations d on d.id = y.destination_id
    where public.is_admin()
    order by y.created_at desc
    limit 300
  ) t
$$;

create or replace function public.admin_get_yatra_detail(p_yatra_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_yatra public.yatras;
  v_org public.organisers;
  v_city text;
  v_dest text;
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;

  select * into v_yatra from public.yatras where id = p_yatra_id;
  if not found then
    raise exception 'Yatra not found';
  end if;

  select * into v_org from public.organisers where id = v_yatra.organiser_id;
  select name into v_city from public.cities where id = v_yatra.starting_city_id;
  select name into v_dest from public.destinations where id = v_yatra.destination_id;

  return jsonb_build_object(
    'yatra', to_jsonb(v_yatra) || jsonb_build_object(
      'organiser_name', v_org.organiser_name,
      'organiser_account_status', v_org.account_status,
      'starting_city_name', v_city,
      'destination_name', v_dest,
      'confirmed_count', public.confirmed_seat_count(v_yatra.id),
      'seats_remaining', greatest(v_yatra.total_seats - public.confirmed_seat_count(v_yatra.id), 0)
    ),
    'participants', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'booking_id', b.id,
          'user_id', b.user_id,
          'full_name', pr.full_name,
          'phone', pr.phone,
          'status', b.status,
          'payment_id', pay.id,
          'payment_status', pay.status,
          'refund_status', pay.refund_status,
          'amount', pay.amount,
          'receipt_number', pay.receipt_number,
          'created_at', b.created_at
        )
        order by b.created_at desc
      )
      from public.bookings b
      join public.profiles pr on pr.id = b.user_id
      left join public.payments pay on pay.id = b.payment_id
      where b.yatra_id = p_yatra_id
    ), '[]'::jsonb),
    'interests', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', ir.id,
          'user_id', ir.user_id,
          'full_name', pr.full_name,
          'home_city', c.name,
          'age_years', public.age_years(up.date_of_birth),
          'status', ir.status,
          'created_at', ir.created_at
        )
        order by ir.created_at desc
      )
      from public.interest_requests ir
      join public.profiles pr on pr.id = ir.user_id
      left join public.user_profiles up on up.user_id = ir.user_id
      left join public.cities c on c.id = up.home_city_id
      where ir.yatra_id = p_yatra_id
    ), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', pay.id,
          'user_id', pay.user_id,
          'full_name', pr.full_name,
          'amount', pay.amount,
          'status', pay.status,
          'provider', pay.provider,
          'provider_payment_id', pay.provider_payment_id,
          'receipt_number', pay.receipt_number,
          'refund_requested', pay.refund_requested,
          'refund_status', pay.refund_status,
          'refund_reason', pay.refund_reason,
          'refund_reference', pay.refund_reference,
          'created_at', pay.created_at
        )
        order by pay.created_at desc
      )
      from public.payments pay
      join public.profiles pr on pr.id = pay.user_id
      where pay.yatra_id = p_yatra_id
    ), '[]'::jsonb),
    'complaints', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', cmp.id,
          'body', cmp.body,
          'status', cmp.status,
          'resolution', cmp.resolution,
          'admin_notes', cmp.admin_notes,
          'created_by_name', coalesce(nullif(trim(cp.full_name), ''), 'User'),
          'created_at', cmp.created_at
        )
        order by cmp.created_at desc
      )
      from public.complaints cmp
      left join public.profiles cp on cp.id = cmp.created_by
      where cmp.target_type = 'yatra' and cmp.target_id = p_yatra_id
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.admin_moderate_yatra(
  p_yatra_id uuid,
  p_action text,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yatra public.yatras;
  v_reason text := trim(coalesce(p_reason, ''));
  v_booking record;
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;
  if p_action not in ('hide', 'unpublish', 'republish', 'cancel') then
    raise exception 'Unsupported moderation action';
  end if;
  if p_action in ('hide', 'cancel') and v_reason = '' then
    raise exception 'A reason is required for this action';
  end if;

  select * into v_yatra from public.yatras where id = p_yatra_id for update;
  if not found then
    raise exception 'Yatra not found';
  end if;

  perform set_config('jain.allow_status', 'on', true);

  if p_action = 'hide' then
    update public.yatras
    set status = 'draft',
        is_hidden = true,
        moderation_reason = v_reason,
        moderated_by = auth.uid(),
        moderated_at = now(),
        updated_at = now()
    where id = p_yatra_id;
  elsif p_action = 'unpublish' then
    update public.yatras
    set status = 'draft',
        moderation_reason = nullif(v_reason, ''),
        moderated_by = auth.uid(),
        moderated_at = now(),
        updated_at = now()
    where id = p_yatra_id;
  elsif p_action = 'republish' then
    update public.yatras
    set status = 'published',
        is_hidden = false,
        moderation_reason = null,
        published_at = coalesce(published_at, now()),
        moderated_by = auth.uid(),
        moderated_at = now(),
        updated_at = now()
    where id = p_yatra_id;
    perform public.ensure_yatra_chat(p_yatra_id);
  elsif p_action = 'cancel' then
    update public.yatras
    set status = 'cancelled',
        is_hidden = false,
        cancellation_reason = v_reason,
        moderated_by = auth.uid(),
        moderated_at = now(),
        updated_at = now()
    where id = p_yatra_id;

    for v_booking in
      select b.user_id from public.bookings b
      where b.yatra_id = p_yatra_id and b.status = 'confirmed'
    loop
      perform public.notify_user(
        v_booking.user_id,
        'travel',
        'Yatra cancelled',
        v_yatra.name || ' was cancelled. Reason: ' || v_reason,
        jsonb_build_object('yatra_id', p_yatra_id)
      );
    end loop;
  end if;

  perform public.write_audit(
    case p_action
      when 'hide' then 'hide_yatra'
      when 'unpublish' then 'unpublish_yatra'
      when 'republish' then 'republish_yatra'
      else 'cancel_yatra'
    end,
    'yatra',
    p_yatra_id,
    jsonb_build_object('action', p_action, 'reason', nullif(v_reason, ''))
  );
end;
$$;

-- ============================================================================
-- 5. ADMIN PAYMENTS & TWO-STEP REFUND RPCS
-- ============================================================================

create or replace function public.admin_list_payments()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  from (
    select
      pay.id,
      pay.yatra_id,
      y.name as yatra_name,
      y.organiser_id,
      o.organiser_name,
      pay.user_id,
      coalesce(nullif(trim(pr.full_name), ''), 'Traveller') as traveller_name,
      pr.phone as traveller_phone,
      pay.amount,
      pay.method,
      pay.status,
      pay.provider,
      pay.provider_payment_id,
      pay.receipt_number,
      pay.refund_requested,
      pay.refund_status,
      pay.refund_reason,
      pay.refund_reference,
      pay.refund_initiated_at,
      pay.note,
      pay.created_at
    from public.payments pay
    join public.yatras y on y.id = pay.yatra_id
    join public.organisers o on o.id = y.organiser_id
    join public.profiles pr on pr.id = pay.user_id
    where public.is_admin()
    order by pay.created_at desc
    limit 400
  ) t
$$;

create or replace function public.admin_initiate_refund(
  p_payment_id uuid,
  p_reason text,
  p_partial boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments;
  v_yatra public.yatras;
  v_reason text := trim(coalesce(p_reason, ''));
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;
  if v_reason = '' then
    raise exception 'A refund reason is required';
  end if;

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'Payment not found';
  end if;
  if v_payment.status <> 'successful' then
    raise exception 'Only successful payments can have a refund initiated';
  end if;

  select * into v_yatra from public.yatras where id = v_payment.yatra_id;

  -- Mark refund as initiated without flipping payment status to refunded until provider confirms.
  update public.payments
  set refund_requested = true,
      refund_status = 'initiated',
      refund_reason = v_reason,
      refund_initiated_at = now(),
      refund_initiated_by = auth.uid(),
      note = trim(coalesce(note || ' ', '') || '[Refund initiated: ' || v_reason || ']')
  where id = p_payment_id;

  perform public.notify_user(
    v_payment.user_id,
    'booking',
    'Refund initiated',
    'A ' || case when p_partial then 'partial ' else '' end || 'refund was initiated for ' || v_yatra.name || '.',
    jsonb_build_object('payment_id', p_payment_id, 'yatra_id', v_yatra.id)
  );

  perform public.write_audit(
    'initiate_refund',
    'payment',
    p_payment_id,
    jsonb_build_object('partial', p_partial, 'reason', v_reason, 'amount', v_payment.amount)
  );
end;
$$;

create or replace function public.admin_confirm_provider_refund(
  p_payment_id uuid,
  p_provider_refund_ref text,
  p_partial boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments;
  v_yatra public.yatras;
  v_ref text := trim(coalesce(p_provider_refund_ref, ''));
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;
  if v_ref = '' then
    raise exception 'Provider refund confirmation reference is required';
  end if;

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'Payment not found';
  end if;
  if v_payment.status <> 'successful' then
    raise exception 'Payment is not eligible for refund confirmation';
  end if;

  select * into v_yatra from public.yatras where id = v_payment.yatra_id;

  update public.payments
  set status = case when p_partial then 'partially_refunded'::public.payment_status else 'refunded'::public.payment_status end,
      refund_requested = false,
      refund_status = 'processed',
      refund_reference = v_ref
  where id = p_payment_id;

  perform public.notify_user(
    v_payment.user_id,
    'booking',
    'Refund confirmed',
    'Refund (' || v_ref || ') has been processed for ' || v_yatra.name || '.',
    jsonb_build_object('payment_id', p_payment_id, 'yatra_id', v_yatra.id)
  );

  perform public.write_audit(
    'confirm_refund',
    'payment',
    p_payment_id,
    jsonb_build_object('partial', p_partial, 'provider_refund_ref', v_ref, 'reason', v_payment.refund_reason)
  );
end;
$$;

-- ============================================================================
-- 6. ADMIN COMPLAINTS, GALLERY/PHOTO, REVIEW MODERATION & AUDIT LOGS RPCS
-- ============================================================================

create or replace function public.admin_list_complaints()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  from (
    select
      c.id,
      c.created_by,
      coalesce(nullif(trim(cp.full_name), ''), cp.phone, 'User') as created_by_name,
      cp.role::text as created_by_role,
      c.target_type,
      c.target_id,
      case
        when c.target_type = 'organiser' then (select o.organiser_name from public.organisers o where o.id = c.target_id)
        when c.target_type in ('user', 'traveller') then (select coalesce(nullif(trim(p2.full_name), ''), p2.phone) from public.profiles p2 where p2.id = c.target_id)
        when c.target_type = 'yatra' then (select y.name from public.yatras y where y.id = c.target_id)
        else null
      end as target_label,
      c.body,
      c.status,
      c.resolution,
      c.admin_notes,
      c.resolved_by,
      c.resolved_at,
      c.created_at
    from public.complaints c
    left join public.profiles cp on cp.id = c.created_by
    where public.is_admin()
    order by
      case when c.status = 'open' then 0 else 1 end,
      c.created_at desc
    limit 300
  ) t
$$;

create or replace function public.admin_update_complaint(
  p_id uuid,
  p_status text,
  p_resolution text,
  p_admin_notes text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_resolution text := trim(coalesce(p_resolution, ''));
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;
  if p_status not in ('resolved', 'dismissed', 'open') then
    raise exception 'Unsupported complaint status';
  end if;
  if p_status in ('resolved', 'dismissed') and v_resolution = '' then
    raise exception 'Resolution reason is required';
  end if;

  update public.complaints
  set status = p_status,
      resolution = nullif(v_resolution, ''),
      admin_notes = nullif(trim(coalesce(p_admin_notes, '')), ''),
      resolved_by = case when p_status in ('resolved', 'dismissed') then auth.uid() else null end,
      resolved_at = case when p_status in ('resolved', 'dismissed') then now() else null end
  where id = p_id;

  if not found then
    raise exception 'Complaint not found';
  end if;

  perform public.write_audit(
    case p_status
      when 'resolved' then 'resolve_complaint'
      when 'dismissed' then 'dismiss_complaint'
      else 'reopen_complaint'
    end,
    'complaint',
    p_id,
    jsonb_build_object('status', p_status, 'reason', nullif(v_resolution, ''))
  );
end;
$$;

create or replace function public.resolve_complaint(p_id uuid, p_resolution text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_update_complaint(p_id, 'resolved', p_resolution, null);
end;
$$;

create or replace function public.admin_moderate_gallery(
  p_gallery_id uuid,
  p_hide boolean,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text := trim(coalesce(p_reason, ''));
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;
  if p_hide and v_reason = '' then
    raise exception 'A moderation reason is required to hide a gallery';
  end if;

  update public.organiser_yatra_galleries
  set status = case when p_hide then 'hidden' else 'published' end,
      moderation_reason = case when p_hide then v_reason else null end,
      moderated_by = auth.uid(),
      moderated_at = now(),
      published_at = case when not p_hide then coalesce(published_at, now()) else published_at end
  where id = p_gallery_id;

  if not found then
    raise exception 'Gallery not found';
  end if;

  perform public.write_audit(
    case when p_hide then 'hide_gallery' else 'restore_gallery' end,
    'gallery',
    p_gallery_id,
    jsonb_build_object('hidden', p_hide, 'reason', nullif(v_reason, ''))
  );
end;
$$;

create or replace function public.admin_moderate_photo(
  p_photo_id uuid,
  p_hide boolean,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text := trim(coalesce(p_reason, ''));
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;
  if p_hide and v_reason = '' then
    raise exception 'A moderation reason is required to hide a photo';
  end if;

  update public.organiser_yatra_photos
  set is_hidden = p_hide,
      hidden_reason = case when p_hide then v_reason else null end,
      moderated_by = auth.uid(),
      moderated_at = now()
  where id = p_photo_id;

  if not found then
    raise exception 'Photo not found';
  end if;

  perform public.write_audit(
    case when p_hide then 'hide_photo' else 'restore_photo' end,
    'gallery_photo',
    p_photo_id,
    jsonb_build_object('hidden', p_hide, 'reason', nullif(v_reason, ''))
  );
end;
$$;

create or replace function public.admin_list_reviews()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  from (
    select
      r.id,
      r.yatra_id,
      y.name as yatra_name,
      r.organiser_id,
      o.organiser_name,
      r.user_id,
      coalesce(nullif(trim(pr.full_name), ''), 'Traveller') as traveller_name,
      r.rating,
      r.body,
      r.status,
      r.removed_reason,
      r.moderated_at,
      r.created_at
    from public.reviews r
    join public.yatras y on y.id = r.yatra_id
    join public.organisers o on o.id = r.organiser_id
    left join public.profiles pr on pr.id = r.user_id
    where public.is_admin()
    order by r.created_at desc
    limit 200
  ) t
$$;

drop function if exists public.admin_remove_review(uuid);

create or replace function public.admin_remove_review(
  p_review_id uuid,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text := trim(coalesce(p_reason, ''));
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;
  if v_reason = '' then
    raise exception 'A reason is required to remove a review';
  end if;

  update public.reviews
  set status = 'hidden',
      removed_reason = v_reason,
      moderated_by = auth.uid(),
      moderated_at = now()
  where id = p_review_id;

  if not found then
    raise exception 'Review not found';
  end if;

  perform public.write_audit(
    'remove_review',
    'review',
    p_review_id,
    jsonb_build_object('reason', v_reason)
  );
end;
$$;

create or replace function public.admin_restore_review(
  p_review_id uuid,
  p_reason text default null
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

  update public.reviews
  set status = 'published',
      removed_reason = null,
      moderated_by = auth.uid(),
      moderated_at = now()
  where id = p_review_id;

  if not found then
    raise exception 'Review not found';
  end if;

  perform public.write_audit(
    'restore_review',
    'review',
    p_review_id,
    jsonb_build_object('reason', nullif(trim(coalesce(p_reason, '')), ''))
  );
end;
$$;

create or replace function public.admin_list_audit_logs(p_limit integer default 250)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  from (
    select
      a.id,
      a.actor_id,
      coalesce(nullif(trim(p.full_name), ''), p.role::text, 'System') as actor_name,
      p.role::text as actor_role,
      a.action,
      a.entity_type,
      a.entity_id,
      a.payload,
      a.created_at
    from public.audit_logs a
    left join public.profiles p on p.id = a.actor_id
    where public.is_admin()
    order by a.created_at desc
    limit greatest(1, least(coalesce(p_limit, 250), 500))
  ) t
$$;

-- ============================================================================
-- 7. EXPLICIT EXECUTE PERMISSIONS
-- ============================================================================

revoke all on function public.is_active_account() from public, anon;
grant execute on function public.is_active_account() to authenticated;

revoke all on function public.admin_get_organiser_detail(uuid) from public, anon;
grant execute on function public.admin_get_organiser_detail(uuid) to authenticated;

revoke all on function public.admin_edit_organiser(uuid, text, text, text, text, uuid, text, text, text, text, text) from public, anon;
grant execute on function public.admin_edit_organiser(uuid, text, text, text, text, uuid, text, text, text, text, text) to authenticated;

revoke all on function public.admin_set_organiser_block(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_organiser_block(uuid, boolean, text) to authenticated;

revoke all on function public.admin_update_organiser(uuid, text, text, boolean, text, text) from public, anon;
grant execute on function public.admin_update_organiser(uuid, text, text, boolean, text, text) to authenticated;

revoke all on function public.admin_get_traveller_detail(uuid) from public, anon;
grant execute on function public.admin_get_traveller_detail(uuid) to authenticated;

revoke all on function public.admin_set_user_block(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_user_block(uuid, boolean, text) to authenticated;

revoke all on function public.admin_list_yatras() from public, anon;
grant execute on function public.admin_list_yatras() to authenticated;

revoke all on function public.admin_get_yatra_detail(uuid) from public, anon;
grant execute on function public.admin_get_yatra_detail(uuid) to authenticated;

revoke all on function public.admin_moderate_yatra(uuid, text, text) from public, anon;
grant execute on function public.admin_moderate_yatra(uuid, text, text) to authenticated;

revoke all on function public.admin_list_payments() from public, anon;
grant execute on function public.admin_list_payments() to authenticated;

revoke all on function public.admin_initiate_refund(uuid, text, boolean) from public, anon;
grant execute on function public.admin_initiate_refund(uuid, text, boolean) to authenticated;

revoke all on function public.admin_confirm_provider_refund(uuid, text, boolean) from public, anon;
grant execute on function public.admin_confirm_provider_refund(uuid, text, boolean) to authenticated;

revoke all on function public.admin_list_complaints() from public, anon;
grant execute on function public.admin_list_complaints() to authenticated;

revoke all on function public.admin_update_complaint(uuid, text, text, text) from public, anon;
grant execute on function public.admin_update_complaint(uuid, text, text, text) to authenticated;

revoke all on function public.admin_moderate_gallery(uuid, boolean, text) from public, anon;
grant execute on function public.admin_moderate_gallery(uuid, boolean, text) to authenticated;

revoke all on function public.admin_moderate_photo(uuid, boolean, text) from public, anon;
grant execute on function public.admin_moderate_photo(uuid, boolean, text) to authenticated;

revoke all on function public.admin_list_reviews() from public, anon;
grant execute on function public.admin_list_reviews() to authenticated;

revoke all on function public.admin_remove_review(uuid, text) from public, anon;
grant execute on function public.admin_remove_review(uuid, text) to authenticated;

revoke all on function public.admin_restore_review(uuid, text) from public, anon;
grant execute on function public.admin_restore_review(uuid, text) to authenticated;

revoke all on function public.admin_list_audit_logs(integer) from public, anon;
grant execute on function public.admin_list_audit_logs(integer) to authenticated;


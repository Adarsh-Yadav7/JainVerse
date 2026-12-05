-- Migration 014: Organiser Traveller Reporting & Admin Blocking Integration

create table if not exists public.traveller_reports (
  id uuid primary key default gen_random_uuid(),
  traveller_id uuid not null references public.profiles (id) on delete cascade,
  organiser_id uuid not null references public.organisers (id) on delete cascade,
  yatra_id uuid not null references public.yatras (id) on delete cascade,
  reason text not null,
  description text,
  status text not null default 'pending'
    check (status in ('pending', 'reviewed', 'action_taken', 'dismissed')),
  admin_notes text,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Prevent accidental duplicate open/handled reports by the same organiser on the same Yatra,
-- while allowing different organisers to independently report the same traveller.
create unique index if not exists idx_traveller_reports_unique_active
  on public.traveller_reports (organiser_id, traveller_id, yatra_id)
  where status <> 'dismissed';

create index if not exists idx_traveller_reports_status_created
  on public.traveller_reports (status, created_at desc);

create index if not exists idx_traveller_reports_traveller
  on public.traveller_reports (traveller_id, created_at desc);

alter table public.traveller_reports enable row level security;

grant select on public.traveller_reports to authenticated;

drop policy if exists traveller_reports_select on public.traveller_reports;
create policy traveller_reports_select on public.traveller_reports
  for select to authenticated
  using (
    public.is_admin()
    or organiser_id = public.my_organiser_id()
  );

-- Note: No insert/update/delete policies for authenticated users;
-- all writes must flow through validated SECURITY DEFINER RPCs.

create or replace function public.submit_traveller_report(
  p_traveller_id uuid,
  p_yatra_id uuid,
  p_reason text,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org_id uuid;
  v_org_name text;
  v_yatra public.yatras;
  v_traveller public.profiles;
  v_reason text := trim(coalesce(p_reason, ''));
  v_desc text := nullif(trim(coalesce(p_description, '')), '');
  v_report_id uuid;
  v_admin record;
begin
  if not public.is_active_account() then
    raise exception 'Account is inactive or blocked';
  end if;

  v_org_id := public.my_organiser_id();
  if v_org_id is null then
    raise exception 'Only active organisers can report travellers';
  end if;

  if v_reason = '' then
    raise exception 'Please select a reason for reporting this traveller';
  end if;

  select * into v_yatra from public.yatras where id = p_yatra_id;
  if not found or v_yatra.organiser_id is distinct from v_org_id then
    raise exception 'Forbidden: you can only report travellers from your own Yatras';
  end if;

  select * into v_traveller from public.profiles where id = p_traveller_id;
  if not found or v_traveller.role <> 'traveller' then
    raise exception 'Traveller account not found';
  end if;

  if not exists (
    select 1 from public.interest_requests ir
    where ir.yatra_id = p_yatra_id and ir.user_id = p_traveller_id
  ) and not exists (
    select 1 from public.bookings b
    where b.yatra_id = p_yatra_id and b.user_id = p_traveller_id
  ) then
    raise exception 'Traveller is not associated with this Yatra';
  end if;

  if exists (
    select 1 from public.traveller_reports tr
    where tr.organiser_id = v_org_id
      and tr.traveller_id = p_traveller_id
      and tr.yatra_id = p_yatra_id
      and tr.status <> 'dismissed'
  ) then
    raise exception 'You have already reported this traveller for this Yatra';
  end if;

  insert into public.traveller_reports (
    traveller_id, organiser_id, yatra_id, reason, description, status
  )
  values (
    p_traveller_id, v_org_id, p_yatra_id, left(v_reason, 200), left(v_desc, 2000), 'pending'
  )
  returning id into v_report_id;

  select organiser_name into v_org_name from public.organisers where id = v_org_id;

  perform public.write_audit(
    'submit_traveller_report',
    'traveller_report',
    v_report_id,
    jsonb_build_object(
      'traveller_id', p_traveller_id,
      'organiser_id', v_org_id,
      'yatra_id', p_yatra_id,
      'reason', left(v_reason, 200)
    )
  );

  for v_admin in
    select id from public.profiles
    where role = 'admin' and account_status = 'active'
  loop
    perform public.notify_user(
      v_admin.id,
      'general',
      'New traveller report · ' || coalesce(nullif(trim(v_traveller.full_name), ''), 'Traveller'),
      coalesce(v_org_name, 'An organiser') || ' reported a traveller on ' || v_yatra.name || ' (' || left(v_reason, 120) || ').',
      jsonb_build_object(
        'event', 'traveller_report_submitted',
        'report_id', v_report_id,
        'traveller_id', p_traveller_id,
        'yatra_id', p_yatra_id
      )
    );
  end loop;

  return v_report_id;
end;
$$;

revoke all on function public.submit_traveller_report(uuid, uuid, text, text) from public, anon;
grant execute on function public.submit_traveller_report(uuid, uuid, text, text) to authenticated;

create or replace function public.admin_list_traveller_reports(p_status text default null)
returns table (
  id uuid,
  traveller_id uuid,
  traveller_name text,
  traveller_phone text,
  traveller_city text,
  traveller_is_active boolean,
  traveller_account_status text,
  organiser_id uuid,
  organiser_name text,
  yatra_id uuid,
  yatra_name text,
  reason text,
  description text,
  status text,
  admin_notes text,
  reviewed_by_name text,
  reviewed_at timestamptz,
  created_at timestamptz,
  traveller_report_count integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;

  return query
  select
    tr.id,
    tr.traveller_id,
    coalesce(nullif(trim(tp.full_name), ''), 'Unnamed traveller') as traveller_name,
    tp.phone as traveller_phone,
    tc.name as traveller_city,
    tp.is_active as traveller_is_active,
    tp.account_status as traveller_account_status,
    tr.organiser_id,
    o.organiser_name,
    tr.yatra_id,
    y.name as yatra_name,
    tr.reason,
    tr.description,
    tr.status,
    tr.admin_notes,
    rp.full_name as reviewed_by_name,
    tr.reviewed_at,
    tr.created_at,
    (
      select count(*)::integer
      from public.traveller_reports tr2
      where tr2.traveller_id = tr.traveller_id
    ) as traveller_report_count
  from public.traveller_reports tr
  join public.profiles tp on tp.id = tr.traveller_id
  left join public.user_profiles up on up.user_id = tr.traveller_id
  left join public.cities tc on tc.id = up.home_city_id
  join public.organisers o on o.id = tr.organiser_id
  join public.yatras y on y.id = tr.yatra_id
  left join public.profiles rp on rp.id = tr.reviewed_by
  where (p_status is null or trim(p_status) = '' or tr.status = p_status)
  order by
    case tr.status when 'pending' then 0 when 'reviewed' then 1 when 'action_taken' then 2 else 3 end,
    tr.created_at desc;
end;
$$;

revoke all on function public.admin_list_traveller_reports(text) from public, anon;
grant execute on function public.admin_list_traveller_reports(text) to authenticated;

create or replace function public.admin_get_traveller_report_detail(p_report_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_rep public.traveller_reports;
  v_traveller public.profiles;
  v_extra public.user_profiles;
  v_trav_city text;
  v_org public.organisers;
  v_org_city text;
  v_yatra public.yatras;
  v_yatra_dest text;
  v_reviewer_name text;
  v_booking_count integer;
  v_completed_count integer;
  v_history jsonb;
  v_audit jsonb;
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;

  select * into v_rep from public.traveller_reports where id = p_report_id;
  if not found then
    raise exception 'Report not found';
  end if;

  select * into v_traveller from public.profiles where id = v_rep.traveller_id;
  select * into v_extra from public.user_profiles where user_id = v_rep.traveller_id;
  select name into v_trav_city from public.cities where id = v_extra.home_city_id;

  select * into v_org from public.organisers where id = v_rep.organiser_id;
  select name into v_org_city from public.cities where id = coalesce(v_org.public_city_id, v_org.city_id);

  select * into v_yatra from public.yatras where id = v_rep.yatra_id;
  select name into v_yatra_dest from public.destinations where id = v_yatra.destination_id;

  if v_rep.reviewed_by is not null then
    select full_name into v_reviewer_name from public.profiles where id = v_rep.reviewed_by;
  end if;

  select count(*)::integer into v_booking_count
  from public.bookings b
  where b.user_id = v_rep.traveller_id and b.status = 'confirmed';

  select count(*)::integer into v_completed_count
  from public.bookings b
  join public.yatras yc on yc.id = b.yatra_id
  where b.user_id = v_rep.traveller_id and b.status = 'confirmed' and yc.status = 'completed';

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', h.id,
      'organiser_id', h.organiser_id,
      'organiser_name', ho.organiser_name,
      'yatra_id', h.yatra_id,
      'yatra_name', hy.name,
      'reason', h.reason,
      'description', h.description,
      'status', h.status,
      'created_at', h.created_at
    )
    order by h.created_at desc
  ), '[]'::jsonb)
  into v_history
  from public.traveller_reports h
  join public.organisers ho on ho.id = h.organiser_id
  join public.yatras hy on hy.id = h.yatra_id
  where h.traveller_id = v_rep.traveller_id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', al.id,
      'action', al.action,
      'entity_type', al.entity_type,
      'payload', al.payload,
      'actor_name', ap.full_name,
      'created_at', al.created_at
    )
    order by al.created_at desc
  ), '[]'::jsonb)
  into v_audit
  from (
    select id, action, entity_type, payload, actor_id, created_at
    from public.audit_logs
    where (entity_type = 'traveller_report' and entity_id = p_report_id)
       or (entity_type = 'profile' and entity_id = v_rep.traveller_id)
    order by created_at desc
    limit 20
  ) al
  left join public.profiles ap on ap.id = al.actor_id;

  return jsonb_build_object(
    'report', jsonb_build_object(
      'id', v_rep.id,
      'reason', v_rep.reason,
      'description', v_rep.description,
      'status', v_rep.status,
      'admin_notes', v_rep.admin_notes,
      'reviewed_by', v_rep.reviewed_by,
      'reviewed_by_name', v_reviewer_name,
      'reviewed_at', v_rep.reviewed_at,
      'created_at', v_rep.created_at,
      'updated_at', v_rep.updated_at
    ),
    'traveller', jsonb_build_object(
      'id', v_traveller.id,
      'full_name', v_traveller.full_name,
      'phone', v_traveller.phone,
      'email', v_extra.email,
      'home_city', v_trav_city,
      'date_of_birth', v_extra.date_of_birth,
      'age_years', public.age_years(v_extra.date_of_birth),
      'occupation_category', v_extra.occupation_category,
      'occupation_detail', v_extra.occupation_detail,
      'is_active', v_traveller.is_active,
      'account_status', v_traveller.account_status,
      'blocked_reason', v_traveller.blocked_reason,
      'blocked_at', v_traveller.blocked_at,
      'booking_count', v_booking_count,
      'completed_yatra_count', v_completed_count
    ),
    'organiser', jsonb_build_object(
      'id', v_org.id,
      'organiser_name', v_org.organiser_name,
      'business_name', v_org.business_name,
      'mobile', v_org.mobile,
      'email', v_org.email,
      'city', v_org_city,
      'verification_status', v_org.verification_status,
      'account_status', v_org.account_status
    ),
    'yatra', jsonb_build_object(
      'id', v_yatra.id,
      'name', v_yatra.name,
      'status', v_yatra.status,
      'departure_date', v_yatra.departure_date,
      'return_date', v_yatra.return_date,
      'destination_name', v_yatra_dest
    ),
    'report_history', v_history,
    'audit_history', v_audit
  );
end;
$$;

revoke all on function public.admin_get_traveller_report_detail(uuid) from public, anon;
grant execute on function public.admin_get_traveller_report_detail(uuid) to authenticated;

create or replace function public.admin_update_traveller_report_status(
  p_report_id uuid,
  p_status text,
  p_admin_notes text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_notes text := nullif(trim(coalesce(p_admin_notes, '')), '');
  v_report public.traveller_reports;
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;

  if p_status not in ('pending', 'reviewed', 'action_taken', 'dismissed') then
    raise exception 'Invalid report status';
  end if;

  select * into v_report from public.traveller_reports where id = p_report_id for update;
  if not found then
    raise exception 'Report not found';
  end if;

  update public.traveller_reports
  set status = p_status,
      admin_notes = coalesce(v_notes, admin_notes),
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      updated_at = now()
  where id = p_report_id;

  perform public.write_audit(
    'update_traveller_report_status',
    'traveller_report',
    p_report_id,
    jsonb_build_object(
      'traveller_id', v_report.traveller_id,
      'previous_status', v_report.status,
      'new_status', p_status,
      'admin_notes', v_notes
    )
  );
end;
$$;

revoke all on function public.admin_update_traveller_report_status(uuid, text, text) from public, anon;
grant execute on function public.admin_update_traveller_report_status(uuid, text, text) to authenticated;

create or replace function public.admin_block_traveller_from_report(
  p_report_id uuid,
  p_blocked boolean,
  p_reason text default null,
  p_admin_notes text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.traveller_reports;
  v_reason text := trim(coalesce(p_reason, ''));
  v_notes text := nullif(trim(coalesce(p_admin_notes, '')), '');
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;

  select * into v_report from public.traveller_reports where id = p_report_id for update;
  if not found then
    raise exception 'Report not found';
  end if;

  -- Enforces non-empty reason when blocking and writes block_traveller/unblock_traveller audit entry.
  perform public.admin_set_user_block(v_report.traveller_id, p_blocked, v_reason);

  update public.traveller_reports
  set status = case
        when p_blocked then 'action_taken'
        when status = 'pending' then 'reviewed'
        else status
      end,
      admin_notes = coalesce(v_notes, nullif(v_reason, ''), admin_notes),
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      updated_at = now()
  where id = p_report_id;

  perform public.write_audit(
    case when p_blocked then 'report_action_block_traveller' else 'report_action_unblock_traveller' end,
    'traveller_report',
    p_report_id,
    jsonb_build_object(
      'traveller_id', v_report.traveller_id,
      'blocked', p_blocked,
      'reason', nullif(v_reason, '')
    )
  );
end;
$$;

revoke all on function public.admin_block_traveller_from_report(uuid, boolean, text, text) from public, anon;
grant execute on function public.admin_block_traveller_from_report(uuid, boolean, text, text) to authenticated;


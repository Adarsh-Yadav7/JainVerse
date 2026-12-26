-- Include traveller profile photo_path in Admin traveller list and detail RPCs.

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
      up.photo_path,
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
      'photo_path', v_extra.photo_path,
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

revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;

revoke all on function public.admin_get_traveller_detail(uuid) from public, anon;
grant execute on function public.admin_get_traveller_detail(uuid) to authenticated;

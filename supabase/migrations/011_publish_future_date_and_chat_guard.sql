-- Migration 011: Enforce future/today departure date on Yatra publish & ensure Yatra group chat access for organisers.

-- 1. Enforce departure_date >= current IST date when publishing a Yatra (unless overridden by admin).
create or replace function public.publish_yatra(p_yatra_id uuid)
returns public.yatra_status
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yatra public.yatras;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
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
  if v_yatra.departure_date < v_today and not public.is_admin() then
    raise exception 'Departure date cannot be earlier than today''s date';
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

revoke all on function public.publish_yatra(uuid) from public, anon;
grant execute on function public.publish_yatra(uuid) to authenticated;

-- 2. Backfill chat_members admin row for any Yatra thread missing its owning organiser's profile_id.
insert into public.chat_members (thread_id, user_id, member_role)
select ct.id, o.profile_id, 'admin'
from public.chat_threads ct
join public.yatras y on y.id = ct.yatra_id
join public.organisers o on o.id = y.organiser_id
where o.profile_id is not null
on conflict (thread_id, user_id) do update set member_role = 'admin';

-- 3. Ensure active Yatra owning organisers are always recognized as members of their own Yatra's chat thread.
create or replace function public.is_chat_member(p_thread_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or (
    public.is_active_account()
    and (
      exists (
        select 1 from public.chat_members
        where thread_id = p_thread_id and user_id = auth.uid()
      )
      or exists (
        select 1
        from public.chat_threads ct
        join public.yatras y on y.id = ct.yatra_id
        where ct.id = p_thread_id
          and y.organiser_id = public.my_organiser_id()
      )
    )
  )
$$;

revoke all on function public.is_chat_member(uuid) from public, anon;
grant execute on function public.is_chat_member(uuid) to authenticated;

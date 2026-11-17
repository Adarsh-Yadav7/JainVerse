-- Replace the email, then run in the Supabase SQL editor.
update public.profiles
set role = 'admin', full_name = coalesce(nullif(full_name, ''), 'Platform Admin'), is_active = true
where id = (
  select id from auth.users where lower(email) = lower('admin@example.com')
);

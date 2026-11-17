alter table public.profiles enable row level security;
alter table public.user_profiles enable row level security;
alter table public.organisers enable row level security;
alter table public.cities enable row level security;
alter table public.destinations enable row level security;
alter table public.categories enable row level security;
alter table public.platform_settings enable row level security;
alter table public.yatras enable row level security;
alter table public.yatra_days enable row level security;
alter table public.yatra_images enable row level security;
alter table public.interest_requests enable row level security;
alter table public.payments enable row level security;
alter table public.bookings enable row level security;
alter table public.chat_threads enable row level security;
alter table public.chat_members enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_reports enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_jobs enable row level security;
alter table public.device_tokens enable row level security;
alter table public.reviews enable row level security;
alter table public.complaints enable row level security;
alter table public.audit_logs enable row level security;

grant usage on schema public to anon, authenticated;

grant select on public.profiles to authenticated;
grant select, insert, update on public.user_profiles to authenticated;
grant select (
  id, profile_id, organiser_name, description, logo_path, verification_status,
  is_featured, city_id, account_status, business_name, created_at
) on public.organisers to authenticated;

grant select on public.cities to authenticated;
grant insert, update, delete on public.cities to authenticated;
grant select on public.destinations to authenticated;
grant insert, update, delete on public.destinations to authenticated;
grant select on public.categories to authenticated;
grant insert, update, delete on public.categories to authenticated;
grant select on public.platform_settings to authenticated;

grant select, insert, update on public.yatras to authenticated;
grant select, insert, update, delete on public.yatra_days to authenticated;
grant select, insert, update, delete on public.yatra_images to authenticated;
grant select on public.interest_requests to authenticated;
grant select on public.payments to authenticated;
grant select on public.bookings to authenticated;
grant select on public.chat_threads to authenticated;
grant select on public.chat_members to authenticated;
grant select, insert on public.chat_messages to authenticated;
grant update (is_pinned, is_announcement) on public.chat_messages to authenticated;
grant select, insert on public.chat_reports to authenticated;
grant select, update on public.notifications to authenticated;
grant select, insert, update, delete on public.device_tokens to authenticated;
grant select on public.reviews to authenticated;
grant select on public.complaints to authenticated;
grant select on public.audit_logs to authenticated;
grant select on public.yatra_cards to anon, authenticated;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (
    id = auth.uid()
    or public.is_admin()
    or public.profile_visible_to_organiser(id)
  );

drop policy if exists user_profiles_self on public.user_profiles;
create policy user_profiles_self on public.user_profiles
  for all to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists organisers_select on public.organisers;
create policy organisers_select on public.organisers
  for select to authenticated
  using (
    account_status = 'active'
    or profile_id = auth.uid()
    or public.is_admin()
  );

drop policy if exists cities_select on public.cities;
create policy cities_select on public.cities for select to authenticated using (true);
drop policy if exists cities_admin_write on public.cities;
create policy cities_admin_write on public.cities
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists destinations_select on public.destinations;
create policy destinations_select on public.destinations for select to authenticated using (true);
drop policy if exists destinations_admin_write on public.destinations;
create policy destinations_admin_write on public.destinations
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists categories_select on public.categories;
create policy categories_select on public.categories for select to authenticated using (true);
drop policy if exists categories_admin_write on public.categories;
create policy categories_admin_write on public.categories
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists settings_admin on public.platform_settings;
create policy settings_admin on public.platform_settings
  for select to authenticated
  using (public.is_admin());

drop policy if exists yatras_select on public.yatras;
create policy yatras_select on public.yatras
  for select to authenticated
  using (
    status = 'published'
    or status = 'registration_closed'
    or status = 'completed'
    or public.is_admin()
    or organiser_id = public.my_organiser_id()
  );

drop policy if exists yatras_write on public.yatras;
create policy yatras_write on public.yatras
  for insert to authenticated
  with check (organiser_id = public.my_organiser_id() or public.is_admin());

drop policy if exists yatras_update on public.yatras;
create policy yatras_update on public.yatras
  for update to authenticated
  using (organiser_id = public.my_organiser_id() or public.is_admin())
  with check (organiser_id = public.my_organiser_id() or public.is_admin());

drop policy if exists yatra_days_all on public.yatra_days;
create policy yatra_days_all on public.yatra_days
  for all to authenticated
  using (
    exists (
      select 1 from public.yatras y
      where y.id = yatra_days.yatra_id
        and (
          y.status in ('published', 'registration_closed', 'completed')
          or y.organiser_id = public.my_organiser_id()
          or public.is_admin()
        )
    )
  )
  with check (
    exists (
      select 1 from public.yatras y
      where y.id = yatra_days.yatra_id
        and (y.organiser_id = public.my_organiser_id() or public.is_admin())
    )
  );

drop policy if exists yatra_images_all on public.yatra_images;
create policy yatra_images_all on public.yatra_images
  for all to authenticated
  using (
    exists (
      select 1 from public.yatras y
      where y.id = yatra_images.yatra_id
        and (
          y.status in ('published', 'registration_closed', 'completed')
          or y.organiser_id = public.my_organiser_id()
          or public.is_admin()
        )
    )
  )
  with check (
    exists (
      select 1 from public.yatras y
      where y.id = yatra_images.yatra_id
        and (y.organiser_id = public.my_organiser_id() or public.is_admin())
    )
  );

drop policy if exists interest_select on public.interest_requests;
create policy interest_select on public.interest_requests
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.yatras y
      where y.id = interest_requests.yatra_id
        and y.organiser_id = public.my_organiser_id()
    )
  );

drop policy if exists payments_select on public.payments;
create policy payments_select on public.payments
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.yatras y
      where y.id = payments.yatra_id and y.organiser_id = public.my_organiser_id()
    )
  );

drop policy if exists bookings_select on public.bookings;
create policy bookings_select on public.bookings
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.yatras y
      where y.id = bookings.yatra_id and y.organiser_id = public.my_organiser_id()
    )
  );

drop policy if exists chat_threads_select on public.chat_threads;
create policy chat_threads_select on public.chat_threads
  for select to authenticated
  using (public.is_chat_member(id) or public.is_admin());

drop policy if exists chat_members_select on public.chat_members;
create policy chat_members_select on public.chat_members
  for select to authenticated
  using (public.is_chat_member(thread_id));

drop policy if exists chat_messages_select on public.chat_messages;
create policy chat_messages_select on public.chat_messages
  for select to authenticated
  using (public.is_chat_member(thread_id));

drop policy if exists chat_messages_insert on public.chat_messages;
create policy chat_messages_insert on public.chat_messages
  for insert to authenticated
  with check (sender_id = auth.uid() and public.is_chat_member(thread_id));

drop policy if exists chat_messages_pin on public.chat_messages;
create policy chat_messages_pin on public.chat_messages
  for update to authenticated
  using (
    exists (
      select 1 from public.chat_members m
      where m.thread_id = chat_messages.thread_id
        and m.user_id = auth.uid()
        and m.member_role = 'admin'
    )
  );

drop policy if exists chat_reports_insert on public.chat_reports;
create policy chat_reports_insert on public.chat_reports
  for insert to authenticated
  with check (reporter_id = auth.uid());

drop policy if exists chat_reports_select on public.chat_reports;
create policy chat_reports_select on public.chat_reports
  for select to authenticated
  using (reporter_id = auth.uid() or public.is_admin());

drop policy if exists notifications_own on public.notifications;
create policy notifications_own on public.notifications
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists notifications_read on public.notifications;
create policy notifications_read on public.notifications
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists device_tokens_own on public.device_tokens;
create policy device_tokens_own on public.device_tokens
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists reviews_select on public.reviews;
create policy reviews_select on public.reviews
  for select to authenticated
  using (true);

drop policy if exists complaints_select on public.complaints;
create policy complaints_select on public.complaints
  for select to authenticated
  using (created_by = auth.uid() or public.is_admin());

drop policy if exists audit_admin on public.audit_logs;
create policy audit_admin on public.audit_logs
  for select to authenticated
  using (public.is_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('yatra-media', 'yatra-media', true, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('organiser-docs', 'organiser-docs', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('chat-files', 'chat-files', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

drop policy if exists yatra_media_read on storage.objects;
create policy yatra_media_read on storage.objects
  for select to public
  using (bucket_id = 'yatra-media');

drop policy if exists yatra_media_write on storage.objects;
create policy yatra_media_write on storage.objects
  for insert to authenticated
  with check (bucket_id = 'yatra-media' and (public.is_admin() or public.my_organiser_id() is not null));

drop policy if exists yatra_media_update on storage.objects;
create policy yatra_media_update on storage.objects
  for update to authenticated
  using (bucket_id = 'yatra-media' and (public.is_admin() or public.my_organiser_id() is not null));

drop policy if exists organiser_docs_admin on storage.objects;
create policy organiser_docs_admin on storage.objects
  for all to authenticated
  using (bucket_id = 'organiser-docs' and public.is_admin())
  with check (bucket_id = 'organiser-docs' and public.is_admin());

drop policy if exists chat_files_rw on storage.objects;
create policy chat_files_rw on storage.objects
  for all to authenticated
  using (
    bucket_id = 'chat-files'
    and public.is_chat_member(((storage.foldername(name))[1])::uuid)
  )
  with check (
    bucket_id = 'chat-files'
    and public.is_chat_member(((storage.foldername(name))[1])::uuid)
  );

do $$
begin
  begin
    alter publication supabase_realtime add table public.interest_requests;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.bookings;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.chat_messages;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.notifications;
  exception when duplicate_object then null;
  end;
end $$;

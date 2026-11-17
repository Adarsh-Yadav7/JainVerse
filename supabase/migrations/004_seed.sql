insert into public.platform_settings (id, support_email, support_phone, terms, privacy, cancellation_policy, allow_dev_otp, dev_otp_code)
values (
  1,
  'support@jainyatra.app',
  '',
  'Bookings are confirmed only after payment and seat availability. Approval is not a reservation.',
  'Date of birth is stored to calculate age. Organisers see age, not the full date of birth.',
  'If a Yatra is cancelled, the organiser manages refunds for confirmed participants.',
  true,
  '123456'
)
on conflict (id) do nothing;

insert into public.cities (id, name) values
  ('11111111-1111-4111-8111-111111111111', 'Indore'),
  ('22222222-2222-4222-8222-222222222222', 'Pune'),
  ('33333333-3333-4333-8333-333333333333', 'Mumbai'),
  ('44444444-4444-4444-8444-444444444444', 'Ahmedabad'),
  ('55555555-5555-4555-8555-555555555555', 'Delhi'),
  ('66666666-6666-4666-8666-666666666666', 'Jaipur'),
  ('77777777-7777-4777-8777-777777777777', 'Surat')
on conflict (name) do nothing;

insert into public.destinations (id, name, is_popular) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'Shikharji', true),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'Palitana', true),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', 'Girnar', true),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4', 'Ranakpur', true),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5', 'Shravanabelagola', true),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6', 'Kundalpur', false)
on conflict (name) do nothing;

insert into public.categories (name) values ('Tirth Yatra'), ('Youth Yatra'), ('Family Yatra')
on conflict (name) do nothing;

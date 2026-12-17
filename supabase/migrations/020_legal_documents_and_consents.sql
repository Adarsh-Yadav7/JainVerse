-- Migration 020: Legal Documents, Agreements & Role-Based Consent Enforcement

-- 1. Legal Documents registry (seed controlled via migrations; no Admin consent docs).
create table if not exists public.legal_documents (
  id uuid primary key default gen_random_uuid(),
  document_key text not null unique,
  title text not null,
  description text not null,
  content text not null,
  version text not null,
  applicable_roles text[] not null
    check (applicable_roles <@ array['traveller', 'organiser']::text[] and cardinality(applicable_roles) > 0),
  is_active boolean not null default true,
  requires_reacceptance boolean not null default true,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Immutable user legal document acceptances.
create table if not exists public.legal_document_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  document_id uuid not null references public.legal_documents (id) on delete restrict,
  document_version text not null,
  accepted_at timestamptz not null default now(),
  acceptance_context text not null
    check (
      acceptance_context in (
        'traveller_registration',
        'organiser_onboarding',
        'traveller_booking',
        'organiser_yatra_creation',
        'organiser_photo_upload'
      )
    ),
  created_at timestamptz not null default now()
);

create unique index if not exists idx_legal_acceptances_unique
  on public.legal_document_acceptances (user_id, document_id, document_version, acceptance_context);

create index if not exists idx_legal_acceptances_user
  on public.legal_document_acceptances (user_id, accepted_at desc);

-- 3. Organiser onboarding accuracy confirmation + structured Yatra food fields.
alter table public.organisers
  add column if not exists accuracy_confirmed_at timestamptz;

alter table public.yatras
  add column if not exists food_options text[] not null default '{}',
  add column if not exists food_other_details text;

do $$ begin
  alter table public.yatras
    add constraint yatras_food_options_valid
    check (food_options <@ array['jain_meals', 'no_onion_garlic', 'standard_veg', 'other']::text[]);
exception when duplicate_object then null;
end $$;

-- Refresh yatra_cards view (preserving all existing columns + exposing food_options and food_other_details).
drop view if exists public.yatra_cards;
create view public.yatra_cards with (security_invoker = true) as
select
  y.id,
  y.organiser_id,
  y.name,
  y.destination_id,
  d.name as destination_name,
  y.starting_city_id,
  sc.name as starting_city_name,
  y.departure_date,
  y.return_date,
  (y.return_date - y.departure_date) as duration_days,
  y.total_seats,
  y.package_price,
  y.description,
  y.itinerary_text,
  y.accommodation,
  y.transportation,
  y.food,
  y.inclusions,
  y.exclusions,
  y.cover_path,
  y.terms,
  y.min_age,
  y.max_age,
  y.status,
  y.upi_id,
  y.upi_qr_path,
  y.published_at,
  y.created_at,
  o.organiser_name,
  o.verification_status,
  o.is_featured,
  o.logo_path as organiser_logo,
  o.description as organiser_description,
  public.confirmed_seat_count(y.id) as confirmed_count,
  greatest(y.total_seats - public.confirmed_seat_count(y.id), 0) as seats_remaining,
  public.organiser_rating(o.id) as organiser_rating,
  public.organiser_review_count(o.id) as organiser_review_count,
  y.completed_at,
  o.instagram_url as organiser_instagram_url,
  o.public_city_id as organiser_public_city_id,
  y.itinerary_pdf_path,
  y.food_options,
  y.food_other_details
from public.yatras y
join public.cities sc on sc.id = y.starting_city_id
join public.destinations d on d.id = y.destination_id
join public.organisers o on o.id = y.organiser_id;

grant select on public.yatra_cards to anon, authenticated;

-- 4. Traveller pre-payment booking policy & food acceptance snapshot table.
create table if not exists public.booking_policy_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  yatra_id uuid not null references public.yatras (id) on delete cascade,
  organiser_id uuid not null references public.organisers (id) on delete cascade,
  interest_id uuid references public.interest_requests (id) on delete set null,
  food_policy_version text not null,
  cancellation_policy_version text not null,
  cancellation_policy_snapshot text not null,
  material_snapshot_hash text not null,
  accepted_at timestamptz not null default now(),
  itinerary_reviewed boolean not null check (itinerary_reviewed),
  accommodation_transport_reviewed boolean not null check (accommodation_transport_reviewed),
  food_policy_accepted boolean not null check (food_policy_accepted),
  refund_policy_reviewed boolean not null check (refund_policy_reviewed),
  independent_organiser_acknowledged boolean not null check (independent_organiser_acknowledged),
  created_at timestamptz not null default now()
);

create index if not exists idx_booking_policy_user_yatra
  on public.booking_policy_acceptances (user_id, yatra_id, accepted_at desc);

-- 5. Organiser Yatra-level food & compliance acceptance revisions (preserves full history).
create table if not exists public.yatra_compliance_acceptances (
  id uuid primary key default gen_random_uuid(),
  organiser_id uuid not null references public.organisers (id) on delete cascade,
  yatra_id uuid not null references public.yatras (id) on delete cascade,
  food_policy_version text not null,
  yatra_revision integer not null check (yatra_revision > 0),
  material_snapshot_hash text not null,
  vegetarian_meal_confirmation boolean not null check (vegetarian_meal_confirmation),
  dietary_disclosure_confirmation boolean not null check (dietary_disclosure_confirmation),
  listing_accuracy_confirmation boolean not null check (listing_accuracy_confirmation),
  accommodation_transport_confirmation boolean not null check (accommodation_transport_confirmation),
  cancellation_policy_confirmation boolean not null check (cancellation_policy_confirmation),
  organiser_responsibility_confirmation boolean not null check (organiser_responsibility_confirmation),
  accepted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (yatra_id, yatra_revision)
);

create index if not exists idx_yatra_compliance_yatra
  on public.yatra_compliance_acceptances (yatra_id, yatra_revision desc);

-- 6. Organiser photo/content upload consent per Yatra & policy version.
create table if not exists public.photo_content_acceptances (
  id uuid primary key default gen_random_uuid(),
  organiser_id uuid not null references public.organisers (id) on delete cascade,
  yatra_id uuid not null references public.yatras (id) on delete cascade,
  policy_version text not null,
  consent_confirmed boolean not null check (consent_confirmed),
  accepted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (organiser_id, yatra_id, policy_version)
);

-- 7. Separate optional marketing consent (never bundled with mandatory legal consent).
create table if not exists public.marketing_consents (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  consent_status boolean not null default false,
  consent_source text not null default 'registration',
  accepted_at timestamptz,
  withdrawn_at timestamptz,
  updated_at timestamptz not null default now()
);

-- 8. Row Level Security & explicit table privileges (append-only acceptance records via trusted RPCs).
alter table public.legal_documents enable row level security;
alter table public.legal_document_acceptances enable row level security;
alter table public.booking_policy_acceptances enable row level security;
alter table public.yatra_compliance_acceptances enable row level security;
alter table public.photo_content_acceptances enable row level security;
alter table public.marketing_consents enable row level security;

revoke all on public.legal_documents from public, anon;
grant select on public.legal_documents to authenticated;

revoke all on public.legal_document_acceptances from public, anon;
grant select on public.legal_document_acceptances to authenticated;

revoke all on public.booking_policy_acceptances from public, anon;
grant select on public.booking_policy_acceptances to authenticated;

revoke all on public.yatra_compliance_acceptances from public, anon;
grant select on public.yatra_compliance_acceptances to authenticated;

revoke all on public.photo_content_acceptances from public, anon;
grant select on public.photo_content_acceptances to authenticated;

revoke all on public.marketing_consents from public, anon;
grant select on public.marketing_consents to authenticated;

drop policy if exists legal_documents_select on public.legal_documents;
create policy legal_documents_select on public.legal_documents
  for select to authenticated
  using (
    public.is_admin()
    or (
      is_active = true
      and exists (
        select 1 from public.profiles p
        where p.id = auth.uid()
          and p.role::text = any(legal_documents.applicable_roles)
      )
    )
  );

drop policy if exists legal_document_acceptances_select on public.legal_document_acceptances;
create policy legal_document_acceptances_select on public.legal_document_acceptances
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists booking_policy_acceptances_select on public.booking_policy_acceptances;
create policy booking_policy_acceptances_select on public.booking_policy_acceptances
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists yatra_compliance_acceptances_select on public.yatra_compliance_acceptances;
create policy yatra_compliance_acceptances_select on public.yatra_compliance_acceptances
  for select to authenticated
  using (organiser_id = public.my_organiser_id() or public.is_admin());

drop policy if exists photo_content_acceptances_select on public.photo_content_acceptances;
create policy photo_content_acceptances_select on public.photo_content_acceptances
  for select to authenticated
  using (organiser_id = public.my_organiser_id() or public.is_admin());

drop policy if exists marketing_consents_select on public.marketing_consents;
create policy marketing_consents_select on public.marketing_consents
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- Guard against accidental registration acceptance of food_dietary_policy even at DB trigger level.
create or replace function public.guard_legal_acceptance_context()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text;
begin
  select document_key into v_key from public.legal_documents where id = new.document_id;
  if v_key = 'food_dietary_policy'
     and new.acceptance_context in ('traveller_registration', 'organiser_onboarding') then
    raise exception 'Food & Dietary Policy acceptance cannot be collected during registration or onboarding';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_legal_acceptance_context on public.legal_document_acceptances;
create trigger trg_guard_legal_acceptance_context
  before insert or update on public.legal_document_acceptances
  for each row execute function public.guard_legal_acceptance_context();

-- 9. Seed all 8 initial legal documents cleanly (v1.0.0, 2026-12-17).
insert into public.legal_documents (
  document_key, title, description, version, applicable_roles, is_active, requires_reacceptance, content
) values
(
  'terms_conditions',
  'Terms & Conditions',
  'Platform rules explaining how JainVerse connects travellers with independent Yatra organisers.',
  '1.0.0',
  array['traveller', 'organiser'],
  true,
  true,
  $doc$Last updated: 2026-12-17
Version: 1.0.0

1. Acceptance of Terms
By creating an account, signing in, or using the JainVerse mobile application, you agree to these Terms & Conditions and the policies applicable to your role. You must read and accept the required agreements before accessing protected features such as expressing interest in a Yatra, paying for a booking, publishing listings, or uploading Yatra media.

2. About JainVerse
JainVerse is a technology platform that helps travellers discover pilgrimages and group journeys (Yatras) and connect with independent Yatra organisers. Each Yatra is planned, arranged, priced, and conducted by its listed independent organiser — not by JainVerse. Unless explicitly stated otherwise, JainVerse provides the discovery, request, communication, and tracking tools, while the independent organiser is responsible for delivering the Yatra experience.

3. User Accounts
You must provide genuine, complete, and accurate account information. Keep your login credentials and device secure, because you are responsible for activity under your account. If any of your profile, identity, or contact information changes or becomes inaccurate, you must promptly update it.

4. Organiser Listings
Organisers must publish truthful and complete listings, including accurate destinations, starting cities, travel dates, day-by-day itineraries, package prices, meal arrangements, accommodation, transport details, inclusions, exclusions, and cancellation terms. Misleading, fraudulent, duplicate, or materially incomplete listings are strictly prohibited.

5. Bookings and Payments
- Expressing interest in a Yatra does not reserve or confirm a seat.
- The organiser must review and approve your interest request before you can proceed to payment.
- Before paying, travellers must review the Yatra details and complete the required pre-payment policy confirmations.
- Booking confirmation depends on successful payment verification and available seat capacity at the time of confirmation.
- Group chat membership is managed separately and manually by the organiser — completing payment does not automatically add you to a Yatra group.

6. User Conduct
Everyone on JainVerse must interact respectfully and honestly. Fraud, harassment, discrimination, threats, impersonation, unauthorised sharing of another person's details, and misuse of personal information are prohibited.

7. Platform Rights
JainVerse may investigate complaints and reports, moderate or hide listings, remove policy-violating content, restrict features, or suspend/terminate accounts in accordance with JainVerse policies and applicable law.

8. Changes and Termination
JainVerse may update these Terms from time to time. When material changes are made, we will notify users appropriately and may require renewed acceptance before protected features can be used. You may stop using JainVerse at any time and request account deletion through Support, subject to legal, financial, safety, and record-retention requirements.

9. Applicable Law
These Terms & Conditions are governed by the applicable laws of India, subject to mandatory consumer protection and other statutory rights that cannot be excluded by law.

10. Contact and Grievances
For support questions, privacy requests, or grievances, use the in-app Contact Support screen or the official support details configured inside the JainVerse application.$doc$
),
(
  'privacy_policy',
  'Privacy Policy',
  'How JainVerse collects, uses, shares, secures, and retains personal information.',
  '1.0.0',
  array['traveller', 'organiser'],
  true,
  true,
  $doc$Last updated: 2026-12-17
Version: 1.0.0

1. Information Collected
Depending on your role and how you use JainVerse, we may collect:
- Full name
- Mobile phone number
- Email address (if provided)
- Date of birth
- Home city
- Profile photograph
- Occupation category and occupation details
- Yatra interest requests, booking records, receipts, and payment-related records (such as payment screenshots and transaction references)
- Emergency contact details, if collected or provided
- Organiser identity, business, public city, social/website links, and verification records
- Device information, technical diagnostics, audit records, and push notification tokens where applicable.

2. How Information Is Used
We use your information to:
- Create and authenticate accounts
- Maintain and display permitted profile information
- Enable Yatra discovery, interest requests, approvals, and bookings
- Support traveller–organiser communication and group chat coordination
- Assist with payment verification, receipts, refunds, and customer support
- Investigate safety incidents, reports, and complaints, and prevent fraud or misuse
- Comply with legal obligations and improve platform reliability.

3. Public and Private Information
- Public or semi-public traveller profiles (such as to organisers reviewing requests or fellow group context) may display your profile photograph, full name, home city, and occupation details. Your date of birth is used to display calculated age only where needed.
- Your mobile phone number, email address, full date of birth, emergency contact information, and private account records are never publicly exposed on public profiles.
- Public organiser profiles display the organiser's name, business name, logo, description, public city, verification status, published Yatras, ratings/reviews, and public links or contact fields designated for public display.

4. Information Sharing
- When you express interest in or book a Yatra, relevant information needed to evaluate your request and coordinate your journey is shared with that Yatra's organiser.
- We share necessary operational data with trusted payment, storage, notification, and infrastructure service providers strictly to operate JainVerse.
- We may disclose information where required by applicable law or lawful authority.
- JainVerse does not sell your personal information.

5. Data Security
We apply reasonable administrative, technical, and access-control safeguards (including role-based permissions and database row-level security) to help protect personal information. However, no digital platform or transmission method can promise absolute security.

6. Retention and Deletion
You may request account correction or deletion through Support. Certain temporary Yatra materials (such as payment proof files and completed-Yatra chat data) follow scheduled post-Yatra retention and deletion rules, while financial, booking, grievance, audit, and legal consent acceptance records may be retained as required for legal compliance, dispute resolution, and accounting integrity.

7. User Rights
Subject to applicable law, you may request access to, correction of, or deletion of your personal information, and you may withdraw optional consents (such as marketing notifications) at any time without affecting mandatory legal obligations or prior lawful processing.

8. Children and Minors
Eligibility to participate in any specific Yatra follows the age limits and requirements set by the Yatra organiser and applicable law. Where a minor uses JainVerse or participates in a Yatra, appropriate parent or legal guardian consent and supervision are required. If a parent or guardian believes personal information of a minor has been provided inappropriately, please contact Support for review and removal.

9. Policy Changes
If we make material updates to this Privacy Policy, we will update the version and date, notify users in-app, and prompt for renewed acceptance before restricted actions where required.

10. Contact
For privacy inquiries, data rights requests, or grievances, use the in-app Contact Support screen or the official support details configured inside the JainVerse application.$doc$
),
(
  'community_guidelines',
  'Community Guidelines',
  'Expected standards of respect, honesty, safety, and appropriate communication on JainVerse.',
  '1.0.0',
  array['traveller', 'organiser'],
  true,
  true,
  $doc$Last updated: 2026-12-17
Version: 1.0.0

1. Mutual Respect
Treat every traveller, organiser, support staff member, and community participant with courtesy and respect.

2. Respect Jain Values and Practices
Respect Jain principles, tirth sanctity, dietary standards, and religious customs throughout listings, communications, and journeys.

3. Zero Tolerance for Abuse
Harassment, bullying, discrimination, hate speech, intimidation, threats, or abusive language of any kind is strictly prohibited.

4. Honesty and Authenticity
Do not create fake profiles, impersonate another person or sangh, misrepresent identity, or publish deceptive or fraudulent Yatra information.

5. No Spam or Scams
Do not send spam, unsolicited promotions, phishing links, unauthorised payment requests, or misleading financial offers.

6. Respect Privacy and Consent
Never share, screenshot-share, or publish another user's phone number, personal details, payment screenshots, or photographs without their permission.

7. Appropriate Group Chat Use
Yatra group chats exist solely to coordinate the Yatra respectfully. Do not flood group chats with unrelated content, arguments, or inappropriate media.

8. Safety Cooperation
Travellers must follow reasonable safety instructions, timings, and group coordination guidance communicated by organisers during a Yatra.

9. Reporting Issues
If you experience or witness inappropriate behaviour, unsafe conduct, or misleading listings, report it immediately using the in-app reporting or Contact Support feature.

10. Enforcement
JainVerse may investigate reports and take proportionate action, including issuing warnings, hiding or removing content, restricting features, suspending accounts, or permanently terminating access.$doc$
),
(
  'cancellation_refund_policy',
  'Cancellation & Refund Policy',
  'Rules governing organiser cancellation disclosures, traveller review, and refund handling.',
  '1.0.0',
  array['traveller', 'organiser'],
  true,
  true,
  $doc$Last updated: 2026-12-17
Version: 1.0.0

1. Yatra-Specific Cancellation Terms
Every Yatra listed on JainVerse must clearly display the organiser's specific cancellation and refund policy before any payment takes place. Fixed platform-wide refund percentages are not assumed; the applicable terms are the organiser's published terms for that specific Yatra.

2. Traveller Review Before Payment
Travellers must carefully read and confirm the organiser's cancellation and refund policy on the pre-payment review screen before initiating payment.

3. Clear Organiser Disclosures
Organisers must clearly specify:
- Cancellation deadlines and cut-off dates
- Applicable deductions or non-refundable components (if any)
- Refund eligibility criteria
- Expected refund processing timelines and method.
Organisers must not publish vague, misleading, or contradictory refund terms.

4. Organiser Cancellations and Material Changes
If an organiser cancels a Yatra or makes material changes to dates, route, or core arrangements, the organiser must promptly inform confirmed participants and clearly communicate the applicable refund or alternative arrangement in accordance with their published policy and applicable law.

5. Payment Failures, Duplicates, and Disputes
If you experience a failed debit, duplicate payment, or payment verification dispute, contact the organiser and report the transaction through JainVerse Contact Support with your receipt or transaction reference so the issue can be reviewed.

6. Refund Processing
Refund initiation and settlement timelines depend on the actual payment method or payment provider used and verification by the responsible party. Never rely on unverified claims outside the recorded booking details.

7. Statutory Rights Protected
Nothing in this policy or in an organiser's listing waives or reduces mandatory consumer protection rights available under applicable Indian law.$doc$
),
(
  'traveller_agreement',
  'Traveller Agreement',
  'Terms governing how travellers express interest, confirm seats, participate, and review Yatras.',
  '1.0.0',
  array['traveller'],
  true,
  true,
  $doc$Last updated: 2026-12-17
Version: 1.0.0

1. Accurate Information
You must provide truthful, accurate profile, age, and booking details. Providing false identity or eligibility details may lead to declined requests or booking cancellation.

2. Reviewing Yatra Details Before Paying
Before making any payment, you are responsible for reviewing the Yatra itinerary, destination, travel dates, duration, package price, meal arrangements, accommodation, transport, inclusions, exclusions, and cancellation policy.

3. Interest, Approval, and Confirmation
- Submitting "I'm interested" sends a request to the organiser and does not reserve a seat.
- You can proceed to payment only after the organiser approves your request.
- Your booking is confirmed only after your payment succeeds/is verified and a seat is available at confirmation time.

4. Respectful Participation & Safety
During a Yatra, you agree to cooperate with reasonable safety guidance, respect group schedules and shared spaces, and behave courteously toward organisers, hosts, and fellow travellers.

5. Personal Responsibility
You should carefully evaluate your own health, fitness, dietary needs, and suitability for the Yatra route and schedule, and communicate any relevant needs or allergies to the organiser prior to booking. Nothing in this Agreement waives any legal rights or responsibilities that cannot lawfully be waived.

6. Group Chat Access
Completing payment does not automatically add you to the Yatra group chat. The organiser manually manages group membership, and only authorised group members may view or participate in the Yatra group chat.

7. Genuine Reviews
You may submit a rating and review only when eligible under JainVerse's completed-Yatra review rules. All reviews must reflect genuine, first-hand experience and remain respectful.

8. Reporting & Complaints
If you encounter inaccurate listings, food-policy concerns, misconduct, or safety issues, you may raise a complaint or contact JainVerse Support through the app.$doc$
),
(
  'organiser_agreement',
  'Organiser Agreement',
  'Responsibilities of independent Yatra organisers regarding listings, food, safety, payments, and traveller data.',
  '1.0.0',
  array['organiser'],
  true,
  true,
  $doc$Last updated: 2026-12-17
Version: 1.0.0

1. Genuine Identity and Verification
You must provide accurate personal, sangh/business, payment, and contact details and cooperate promptly with reasonable verification or compliance requests from JainVerse.

2. Accurate Yatra Information
Every Yatra you publish must accurately state its destination, starting city, departure and return dates, duration, day-by-day itinerary, price, inclusions, exclusions, accommodation, transport, meal arrangements, and cancellation policy. Misleading, deceptive, or incomplete listings are prohibited.

3. Planning and Conducting Yatras
You are solely responsible for planning, arranging, and conducting the Yatras you publish — including transport, lodging, meals, local permits, guides, safety coordination, and timely updates to travellers. You must comply with all applicable laws and obtain required permissions.

4. Traveller Approval, Seats & Group Management
- Review traveller interest requests fairly and promptly.
- Never misrepresent available seat counts.
- Always follow JainVerse's approval, payment verification, and seat-management workflow.
- Payment alone does not automatically add a traveller to the Yatra group; you must manually manage and verify group membership according to JainVerse rules.

5. Strictly Vegetarian Food Requirement
- Every meal arranged, supplied, or included in a JainVerse Yatra must be exclusively vegetarian (no meat, poultry, fish, seafood, or eggs).
- You must source Yatra meals only from exclusively vegetarian kitchens or establishments.
- Clearly disclose whether meals are Jain meals, no onion/garlic meals, standard vegetarian meals, or other vegetarian arrangements.
- Never label standard vegetarian food as Jain food.
- Food & Dietary Policy compliance is confirmed separately when creating or materially editing each Yatra (not at first login).

6. Transparent Pricing & Refunds
Disclose the full package price and any exclusions upfront, publish clear cancellation and refund terms before accepting payment, and honour your published terms and applicable consumer law.

7. Traveller Safety & Incidents
Clearly communicate safety instructions, travel updates, and emergency arrangements, take reasonable steps to coordinate assistance during the Yatra, and promptly notify travellers of any material schedule changes or incidents.

8. Respecting Traveller Data
Use traveller data strictly to evaluate requests and coordinate the specific Yatra. You must protect emergency and contact information and must never sell, misuse, or share traveller data outside legitimate Yatra coordination.

9. Photos and Content
You must hold permission to upload every photograph or document you share, obtain appropriate consent from identifiable individuals (and parent/guardian consent for minors), and comply with the JainVerse Photo & Content Policy.

10. Complaints and Reviews
Cooperate honestly with complaint investigations and never threaten, pressure, or retaliate against any traveller who leaves an honest review or files a report.

11. Platform Enforcement
JainVerse may investigate issues, hide or unpublish listings, restrict features, or suspend/terminate organiser accounts under its policies and law. Verification or listing visibility on JainVerse does not constitute an endorsement or guarantee by JainVerse of trip quality, safety, or organiser performance.

12. Independent Provider Relationship
You operate as an independent Yatra organiser responsible for your own services and legal compliance. Nothing in this clause limits or removes any responsibility JainVerse may bear under applicable law.$doc$
),
(
  'food_dietary_policy',
  'Food & Dietary Policy',
  'Mandatory exclusively vegetarian standard and honest Jain / no onion-garlic meal disclosures for every Yatra.',
  '1.0.0',
  array['traveller', 'organiser'],
  true,
  true,
  $doc$Last updated: 2026-12-17
Version: 1.0.0

1. Exclusively Vegetarian Food Requirement
All meals arranged, supplied, served, or included as part of any Yatra listed on JainVerse must be 100% vegetarian. This strictly excludes all meat, poultry, fish, seafood, and eggs. Organisers must use exclusively vegetarian establishments and kitchens for all meals represented as JainVerse Yatra meals.

2. Honest Jain Food Disclosure
Standard vegetarian food is not automatically Jain food. Organisers must clearly and accurately disclose the exact meal arrangement provided on each Yatra:
- Jain meals available
- No onion and no garlic meals available
- Standard vegetarian meals
- Other dietary arrangements (with an accurate written description).

3. Accuracy Before Booking
Organisers must never claim or imply that meals are Jain-compliant unless the ingredients, kitchen sourcing, and preparation genuinely satisfy those requirements. Any limitations, transit meal constraints, or days where meals are excluded must be disclosed clearly before a traveller pays.

4. Traveller Responsibility
Travellers should review the Yatra's published meal arrangements carefully before confirming payment and should proactively inform the organiser about food allergies, medical dietary restrictions, or strict dietary expectations prior to booking.

5. Reporting Violations
Any misrepresentation of Jain meals or violation of the exclusively vegetarian standard may be reported through JainVerse Support or complaint tools for investigation and enforcement.$doc$
),
(
  'photo_content_policy',
  'Photo & Content Policy',
  'Permissions, individual consent, safety, and moderation rules for organiser Yatra covers and galleries.',
  '1.0.0',
  array['organiser'],
  true,
  true,
  $doc$Last updated: 2026-12-17
Version: 1.0.0

1. Ownership & Upload Permission
You must own the copyright or hold valid permission for every cover image, itinerary file, and post-Yatra gallery photograph you upload to JainVerse.

2. Consent of Identifiable People
Before uploading photographs that show identifiable travellers, guides, or bystanders, you must obtain their appropriate consent for sharing the image in the Yatra gallery and organiser profile.

3. Minors
Do not upload photographs showing minors without clear permission from their parent or legal guardian.

4. Prohibited Content
Do not upload private, sensitive, defamatory, misleading, unlawful, unsafe, or culturally disrespectful content, or images containing private documents or personal contact data.

5. Display & Promotional Use
Approved photos may be displayed within the relevant Yatra gallery, your public organiser profile, and JainVerse discovery surfaces in line with app privacy settings. Uploading a photo does not grant JainVerse unlimited rights to use your photographs for external advertising without separate, explicit permission.

6. Organiser Responsibility & Moderation
You remain responsible for all content you upload. JainVerse may hide or remove photographs or galleries that are reported or found to violate this Policy or applicable law.$doc$
)
on conflict (document_key) do nothing;

-- 10. Canonical material-snapshot hash helper & role onboarding consent checks.
create or replace function public.yatra_material_snapshot_hash(p_yatra public.yatras)
returns text
language sql
immutable
as $$
  select encode(
    sha256(
      convert_to(
        jsonb_build_object(
          'food', coalesce(trim(p_yatra.food), ''),
          'food_options', coalesce(p_yatra.food_options, '{}'::text[]),
          'food_other_details', coalesce(trim(p_yatra.food_other_details), ''),
          'accommodation', coalesce(trim(p_yatra.accommodation), ''),
          'transportation', coalesce(trim(p_yatra.transportation), ''),
          'inclusions', coalesce(trim(p_yatra.inclusions), ''),
          'exclusions', coalesce(trim(p_yatra.exclusions), ''),
          'terms', coalesce(trim(p_yatra.terms), ''),
          'departure_date', p_yatra.departure_date::text,
          'return_date', p_yatra.return_date::text,
          'package_price', p_yatra.package_price::text,
          'itinerary_text', coalesce(trim(p_yatra.itinerary_text), '')
        )::text,
        'UTF8'
      )
    ),
    'hex'
  );
$$;

-- Check if a user (traveller or organiser) has completed mandatory onboarding legal acceptances.
create or replace function public.has_completed_onboarding_legal(p_user_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role text;
  v_required_keys text[];
  v_context text;
  v_missing_count integer;
  v_accuracy_ok boolean := true;
begin
  if p_user_id is null then
    return false;
  end if;

  select role::text into v_role from public.profiles where id = p_user_id;
  if not found then
    return false;
  end if;

  if v_role = 'admin' then
    return true;
  elsif v_role = 'traveller' then
    v_required_keys := array['terms_conditions', 'privacy_policy', 'community_guidelines', 'traveller_agreement'];
    v_context := 'traveller_registration';
  elsif v_role = 'organiser' then
    v_required_keys := array['terms_conditions', 'privacy_policy', 'community_guidelines', 'organiser_agreement', 'photo_content_policy'];
    v_context := 'organiser_onboarding';
    select (accuracy_confirmed_at is not null) into v_accuracy_ok
    from public.organisers
    where profile_id = p_user_id;
    if not coalesce(v_accuracy_ok, false) then
      return false;
    end if;
  else
    return false;
  end if;

  select count(*) into v_missing_count
  from public.legal_documents d
  where d.document_key = any(v_required_keys)
    and d.is_active = true
    and not exists (
      select 1
      from public.legal_document_acceptances a
      where a.user_id = p_user_id
        and a.document_id = d.id
        and a.acceptance_context = v_context
        and (
          d.requires_reacceptance = false
          or a.document_version = d.version
        )
    );

  return v_missing_count = 0;
end;
$$;

revoke all on function public.has_completed_onboarding_legal(uuid) from public, anon;
grant execute on function public.has_completed_onboarding_legal(uuid) to authenticated, service_role;

-- 11. Public read helper for pre-login Terms & Privacy links only.
create or replace function public.get_public_legal_document(p_document_key text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(d)
  from public.legal_documents d
  where d.document_key = p_document_key
    and d.document_key in ('terms_conditions', 'privacy_policy')
    and d.is_active = true
  limit 1;
$$;

revoke all on function public.get_public_legal_document(text) from public;
grant execute on function public.get_public_legal_document(text) to anon, authenticated;

-- 12. Central consent status RPC for session restoration & Profile -> Legal & Policies.
create or replace function public.get_my_legal_consent_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_required_keys text[];
  v_context text;
  v_accuracy_confirmed boolean := true;
  v_docs jsonb;
  v_missing text[];
  v_marketing jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select role::text into v_role from public.profiles where id = v_uid;
  if not found then
    raise exception 'Profile not found';
  end if;

  if v_role = 'admin' then
    return jsonb_build_object(
      'role', 'admin',
      'onboarding_required', false,
      'accuracy_confirmed', true,
      'missing_document_keys', '[]'::jsonb,
      'documents', '[]'::jsonb,
      'marketing_consent', null
    );
  end if;

  if v_role = 'traveller' then
    v_required_keys := array['terms_conditions', 'privacy_policy', 'community_guidelines', 'traveller_agreement'];
    v_context := 'traveller_registration';
    v_accuracy_confirmed := true;
  elsif v_role = 'organiser' then
    v_required_keys := array['terms_conditions', 'privacy_policy', 'community_guidelines', 'organiser_agreement', 'photo_content_policy'];
    v_context := 'organiser_onboarding';
    select (accuracy_confirmed_at is not null) into v_accuracy_confirmed
    from public.organisers
    where profile_id = v_uid;
    v_accuracy_confirmed := coalesce(v_accuracy_confirmed, false);
  else
    raise exception 'Unsupported role';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', d.id,
        'document_key', d.document_key,
        'title', d.title,
        'description', d.description,
        'content', d.content,
        'version', d.version,
        'applicable_roles', d.applicable_roles,
        'is_active', d.is_active,
        'requires_reacceptance', d.requires_reacceptance,
        'published_at', d.published_at,
        'updated_at', d.updated_at,
        'accepted_version', acc.document_version,
        'accepted_at', acc.accepted_at,
        'needs_acceptance', (
          d.document_key = any(v_required_keys)
          and (
            acc.id is null
            or (d.requires_reacceptance = true and acc.document_version is distinct from d.version)
          )
        )
      )
      order by array_position(
        array[
          'terms_conditions',
          'privacy_policy',
          'traveller_agreement',
          'organiser_agreement',
          'community_guidelines',
          'cancellation_refund_policy',
          'food_dietary_policy',
          'photo_content_policy'
        ]::text[],
        d.document_key
      ) nulls last,
      d.title
    ),
    '[]'::jsonb
  )
  into v_docs
  from public.legal_documents d
  left join lateral (
    select a.id, a.document_version, a.accepted_at
    from public.legal_document_acceptances a
    where a.user_id = v_uid
      and a.document_id = d.id
      and (
        (d.document_key = any(v_required_keys) and a.acceptance_context = v_context)
        or not (d.document_key = any(v_required_keys))
      )
    order by a.accepted_at desc
    limit 1
  ) acc on true
  where d.is_active = true
    and v_role = any(d.applicable_roles);

  select coalesce(array_agg(d.document_key), '{}'::text[])
  into v_missing
  from public.legal_documents d
  where d.is_active = true
    and d.document_key = any(v_required_keys)
    and not exists (
      select 1
      from public.legal_document_acceptances a
      where a.user_id = v_uid
        and a.document_id = d.id
        and a.acceptance_context = v_context
        and (d.requires_reacceptance = false or a.document_version = d.version)
    );

  select to_jsonb(mc) into v_marketing
  from public.marketing_consents mc
  where mc.user_id = v_uid;

  return jsonb_build_object(
    'role', v_role,
    'onboarding_required', (coalesce(array_length(v_missing, 1), 0) > 0 or not v_accuracy_confirmed),
    'accuracy_confirmed', v_accuracy_confirmed,
    'missing_document_keys', to_jsonb(coalesce(v_missing, '{}'::text[])),
    'documents', v_docs,
    'marketing_consent', v_marketing
  );
end;
$$;

revoke all on function public.get_my_legal_consent_status() from public, anon;
grant execute on function public.get_my_legal_consent_status() to authenticated;

-- 13. Record onboarding consent for Traveller or Organiser (Food Policy explicitly disallowed here).
create or replace function public.accept_onboarding_legal_documents(
  p_document_keys text[],
  p_accuracy_confirmed boolean default false,
  p_marketing_consent boolean default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_required_keys text[];
  v_context text;
  v_doc record;
  v_key text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if not public.is_active_account() then
    raise exception 'Account is inactive or suspended';
  end if;

  select role::text into v_role from public.profiles where id = v_uid;
  if v_role not in ('traveller', 'organiser') then
    raise exception 'Onboarding legal consent applies only to travellers and organisers';
  end if;

  if 'food_dietary_policy' = any(coalesce(p_document_keys, '{}'::text[])) then
    raise exception 'Food & Dietary Policy acceptance is collected per booking or Yatra, not during onboarding';
  end if;

  if v_role = 'traveller' then
    v_required_keys := array['terms_conditions', 'privacy_policy', 'community_guidelines', 'traveller_agreement'];
    v_context := 'traveller_registration';
  else
    v_required_keys := array['terms_conditions', 'privacy_policy', 'community_guidelines', 'organiser_agreement', 'photo_content_policy'];
    v_context := 'organiser_onboarding';
    if not coalesce(p_accuracy_confirmed, false) then
      raise exception 'Please confirm that your organiser information is genuine and accurate';
    end if;
  end if;

  foreach v_key in array v_required_keys loop
    if not (v_key = any(coalesce(p_document_keys, '{}'::text[]))) then
      raise exception 'Missing mandatory agreement: %', v_key;
    end if;
  end loop;

  for v_doc in
    select id, document_key, version
    from public.legal_documents
    where document_key = any(p_document_keys)
      and is_active = true
      and v_role = any(applicable_roles)
  loop
    insert into public.legal_document_acceptances (
      user_id, document_id, document_version, accepted_at, acceptance_context
    )
    values (
      v_uid, v_doc.id, v_doc.version, now(), v_context
    )
    on conflict (user_id, document_id, document_version, acceptance_context) do nothing;
  end loop;

  if v_role = 'organiser' and coalesce(p_accuracy_confirmed, false) then
    update public.organisers
    set accuracy_confirmed_at = coalesce(accuracy_confirmed_at, now())
    where profile_id = v_uid;
  end if;

  if p_marketing_consent is not null then
    insert into public.marketing_consents (
      user_id, consent_status, consent_source, accepted_at, withdrawn_at, updated_at
    )
    values (
      v_uid,
      p_marketing_consent,
      v_context,
      case when p_marketing_consent then now() else null end,
      case when p_marketing_consent then null else now() end,
      now()
    )
    on conflict (user_id) do update
      set consent_status = excluded.consent_status,
          consent_source = excluded.consent_source,
          accepted_at = case
            when excluded.consent_status then coalesce(public.marketing_consents.accepted_at, now())
            else public.marketing_consents.accepted_at
          end,
          withdrawn_at = case
            when not excluded.consent_status then now()
            else null
          end,
          updated_at = now();
  end if;

  perform public.write_audit(
    'accept_onboarding_legal_documents',
    'profile',
    v_uid,
    jsonb_build_object('role', v_role, 'context', v_context, 'documents', p_document_keys)
  );

  return public.get_my_legal_consent_status();
end;
$$;

revoke all on function public.accept_onboarding_legal_documents(text[], boolean, boolean) from public, anon;
grant execute on function public.accept_onboarding_legal_documents(text[], boolean, boolean) to authenticated;

-- Separate optional marketing preference toggle.
create or replace function public.set_marketing_consent(
  p_consent boolean,
  p_source text default 'profile_settings'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.marketing_consents;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  insert into public.marketing_consents (
    user_id, consent_status, consent_source, accepted_at, withdrawn_at, updated_at
  )
  values (
    v_uid,
    coalesce(p_consent, false),
    coalesce(nullif(trim(p_source), ''), 'profile_settings'),
    case when coalesce(p_consent, false) then now() else null end,
    case when coalesce(p_consent, false) then null else now() end,
    now()
  )
  on conflict (user_id) do update
    set consent_status = excluded.consent_status,
        consent_source = excluded.consent_source,
        accepted_at = case
          when excluded.consent_status then now()
          else public.marketing_consents.accepted_at
        end,
        withdrawn_at = case
          when not excluded.consent_status then now()
          else null
        end,
        updated_at = now()
  returning * into v_row;

  return to_jsonb(v_row);
end;
$$;

revoke all on function public.set_marketing_consent(boolean, text) from public, anon;
grant execute on function public.set_marketing_consent(boolean, text) to authenticated;

-- 14. Traveller pre-payment Review Before Booking RPCs & enforcement.
create or replace function public.has_valid_booking_policy_acceptance(
  p_user_id uuid,
  p_yatra public.yatras
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_food_doc public.legal_documents;
  v_hash text;
begin
  if p_user_id is null or p_yatra.id is null then
    return false;
  end if;

  select * into v_food_doc
  from public.legal_documents
  where document_key = 'food_dietary_policy' and is_active = true
  limit 1;
  if not found then
    return false;
  end if;

  v_hash := public.yatra_material_snapshot_hash(p_yatra);

  return exists (
    select 1
    from public.booking_policy_acceptances bpa
    where bpa.user_id = p_user_id
      and bpa.yatra_id = p_yatra.id
      and bpa.material_snapshot_hash = v_hash
      and bpa.itinerary_reviewed = true
      and bpa.accommodation_transport_reviewed = true
      and bpa.food_policy_accepted = true
      and bpa.refund_policy_reviewed = true
      and bpa.independent_organiser_acknowledged = true
      and (
        v_food_doc.requires_reacceptance = false
        or bpa.food_policy_version = v_food_doc.version
      )
  );
end;
$$;

revoke all on function public.has_valid_booking_policy_acceptance(uuid, public.yatras) from public, anon;
grant execute on function public.has_valid_booking_policy_acceptance(uuid, public.yatras) to authenticated, service_role;

create or replace function public.get_booking_review_details(p_interest_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_interest public.interest_requests;
  v_yatra public.yatras;
  v_organiser public.organisers;
  v_city text;
  v_dest text;
  v_food_doc public.legal_documents;
  v_cancel_doc public.legal_documents;
  v_latest_bpa public.booking_policy_acceptances;
  v_hash text;
  v_already_accepted boolean := false;
  v_reconfirm_reason text := null;
  v_has_pending_or_paid boolean := false;
begin
  select * into v_interest from public.interest_requests where id = p_interest_id;
  if not found then
    raise exception 'Request not found';
  end if;
  if v_interest.user_id <> auth.uid() and not public.is_admin() then
    raise exception 'Forbidden';
  end if;

  select * into v_yatra from public.yatras where id = v_interest.yatra_id;
  select * into v_organiser from public.organisers where id = v_yatra.organiser_id;
  select name into v_city from public.cities where id = v_yatra.starting_city_id;
  select name into v_dest from public.destinations where id = v_yatra.destination_id;
  select * into v_food_doc from public.legal_documents where document_key = 'food_dietary_policy' and is_active = true limit 1;
  select * into v_cancel_doc from public.legal_documents where document_key = 'cancellation_refund_policy' and is_active = true limit 1;

  v_hash := public.yatra_material_snapshot_hash(v_yatra);

  select * into v_latest_bpa
  from public.booking_policy_acceptances
  where user_id = v_interest.user_id
    and yatra_id = v_yatra.id
  order by accepted_at desc
  limit 1;

  if found then
    if v_latest_bpa.material_snapshot_hash = v_hash
       and (v_food_doc.requires_reacceptance = false or v_latest_bpa.food_policy_version = v_food_doc.version) then
      v_already_accepted := true;
    elsif v_latest_bpa.material_snapshot_hash is distinct from v_hash then
      v_reconfirm_reason := 'Yatra meal arrangements or material trip details were updated since you last reviewed them. Please review and confirm the updated details.';
    elsif v_food_doc.requires_reacceptance and v_latest_bpa.food_policy_version is distinct from v_food_doc.version then
      v_reconfirm_reason := 'The Food & Dietary Policy was updated. Please review and accept the updated policy before continuing.';
    end if;
  end if;

  select exists (
    select 1 from public.payments pay
    where pay.interest_id = p_interest_id
      and pay.status in ('pending', 'successful')
  ) into v_has_pending_or_paid;

  return jsonb_build_object(
    'interest_id', v_interest.id,
    'interest_status', v_interest.status,
    'yatra_id', v_yatra.id,
    'yatra_name', v_yatra.name,
    'starting_city_name', v_city,
    'destination_name', v_dest,
    'departure_date', v_yatra.departure_date,
    'return_date', v_yatra.return_date,
    'duration_days', (v_yatra.return_date - v_yatra.departure_date) + 1,
    'package_price', v_yatra.package_price,
    'food', v_yatra.food,
    'food_options', coalesce(v_yatra.food_options, '{}'::text[]),
    'food_other_details', v_yatra.food_other_details,
    'accommodation', v_yatra.accommodation,
    'transportation', v_yatra.transportation,
    'inclusions', v_yatra.inclusions,
    'exclusions', v_yatra.exclusions,
    'terms', v_yatra.terms,
    'organiser_id', v_organiser.id,
    'organiser_name', v_organiser.organiser_name,
    'food_policy_version', v_food_doc.version,
    'cancellation_policy_version', v_cancel_doc.version,
    'already_accepted', v_already_accepted,
    'reconfirm_reason', v_reconfirm_reason,
    'has_pending_or_paid', v_has_pending_or_paid
  );
end;
$$;

revoke all on function public.get_booking_review_details(uuid) from public, anon;
grant execute on function public.get_booking_review_details(uuid) to authenticated;

create or replace function public.record_booking_policy_acceptance(
  p_interest_id uuid,
  p_itinerary_reviewed boolean,
  p_accommodation_transport_reviewed boolean,
  p_food_policy_accepted boolean,
  p_refund_policy_reviewed boolean,
  p_independent_organiser_acknowledged boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_interest public.interest_requests;
  v_yatra public.yatras;
  v_food_doc public.legal_documents;
  v_cancel_doc public.legal_documents;
  v_hash text;
  v_snapshot text;
  v_bpa public.booking_policy_acceptances;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if not public.is_active_account() then
    raise exception 'Account is inactive or blocked';
  end if;
  if not public.has_completed_onboarding_legal(v_uid) then
    raise exception 'Accept required registration agreements before proceeding';
  end if;

  if not (
    coalesce(p_itinerary_reviewed, false)
    and coalesce(p_accommodation_transport_reviewed, false)
    and coalesce(p_food_policy_accepted, false)
    and coalesce(p_refund_policy_reviewed, false)
    and coalesce(p_independent_organiser_acknowledged, false)
  ) then
    raise exception 'All five booking review confirmations are required before continuing to payment';
  end if;

  select * into v_interest from public.interest_requests where id = p_interest_id;
  if not found or v_interest.user_id <> v_uid then
    raise exception 'Forbidden';
  end if;
  if v_interest.status not in ('approved', 'confirmed') then
    raise exception 'Booking review is available after organiser approval';
  end if;

  select * into v_yatra from public.yatras where id = v_interest.yatra_id;
  select * into v_food_doc from public.legal_documents where document_key = 'food_dietary_policy' and is_active = true limit 1;
  select * into v_cancel_doc from public.legal_documents where document_key = 'cancellation_refund_policy' and is_active = true limit 1;

  if v_food_doc.id is null or v_cancel_doc.id is null then
    raise exception 'Required legal policies are unavailable';
  end if;

  v_hash := public.yatra_material_snapshot_hash(v_yatra);
  v_snapshot := coalesce(
    nullif(trim(v_yatra.terms), ''),
    'No separate organiser cancellation wording provided. Platform Cancellation & Refund Policy v' || v_cancel_doc.version || ' applies.'
  );

  insert into public.booking_policy_acceptances (
    user_id, yatra_id, organiser_id, interest_id,
    food_policy_version, cancellation_policy_version, cancellation_policy_snapshot,
    material_snapshot_hash, accepted_at,
    itinerary_reviewed, accommodation_transport_reviewed,
    food_policy_accepted, refund_policy_reviewed, independent_organiser_acknowledged
  )
  values (
    v_uid, v_yatra.id, v_yatra.organiser_id, p_interest_id,
    v_food_doc.version, v_cancel_doc.version, v_snapshot,
    v_hash, now(),
    true, true, true, true, true
  )
  returning * into v_bpa;

  insert into public.legal_document_acceptances (
    user_id, document_id, document_version, accepted_at, acceptance_context
  )
  values (
    v_uid, v_food_doc.id, v_food_doc.version, now(), 'traveller_booking'
  )
  on conflict (user_id, document_id, document_version, acceptance_context) do nothing;

  perform public.write_audit(
    'record_booking_policy_acceptance',
    'yatra',
    v_yatra.id,
    jsonb_build_object('interest_id', p_interest_id, 'food_policy_version', v_food_doc.version)
  );

  return to_jsonb(v_bpa);
end;
$$;

revoke all on function public.record_booking_policy_acceptance(uuid, boolean, boolean, boolean, boolean, boolean) from public, anon;
grant execute on function public.record_booking_policy_acceptance(uuid, boolean, boolean, boolean, boolean, boolean) to authenticated;

-- Update get_payment_instructions with booking_policy_accepted status.
create or replace function public.get_payment_instructions(p_interest_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_interest public.interest_requests;
  v_yatra public.yatras;
  v_organiser public.organisers;
  v_settings public.platform_settings;
  v_payment public.payments;
  v_confirmed integer;
  v_policy_ok boolean;
begin
  select * into v_interest from public.interest_requests where id = p_interest_id;
  if not found then
    raise exception 'Request not found';
  end if;

  select * into v_yatra from public.yatras where id = v_interest.yatra_id;
  if v_interest.user_id <> auth.uid()
     and v_yatra.organiser_id is distinct from public.my_organiser_id()
     and not public.is_admin() then
    raise exception 'Forbidden';
  end if;

  select * into v_organiser from public.organisers where id = v_yatra.organiser_id;
  select * into v_settings from public.platform_settings where id = 1;
  v_confirmed := public.confirmed_seat_count(v_yatra.id);
  v_policy_ok := public.has_valid_booking_policy_acceptance(v_interest.user_id, v_yatra);

  select *
  into v_payment
  from public.payments
  where interest_id = p_interest_id
  order by (status = 'successful') desc, (status = 'pending') desc, created_at desc
  limit 1;

  return jsonb_build_object(
    'yatra_id', v_yatra.id,
    'yatra_name', v_yatra.name,
    'amount', v_yatra.package_price,
    'upi_id', coalesce(
      nullif(trim(v_yatra.upi_id), ''),
      nullif(trim(v_organiser.upi_id), ''),
      v_settings.default_upi_id
    ),
    'qr_path', coalesce(
      nullif(trim(v_yatra.upi_qr_path), ''),
      nullif(trim(v_organiser.upi_qr_path), ''),
      v_settings.default_upi_qr_path
    ),
    'status', v_interest.status,
    'confirmed_count', v_confirmed,
    'total_seats', v_yatra.total_seats,
    'seats_remaining', greatest(v_yatra.total_seats - v_confirmed, 0),
    'payment_id', v_payment.id,
    'payment_status', v_payment.status,
    'receipt_number', v_payment.receipt_number,
    'proof_path', v_payment.proof_path,
    'transaction_reference', v_payment.transaction_reference,
    'verification_status', v_payment.verification_status,
    'verification_note', v_payment.verification_note,
    'booking_policy_accepted', v_policy_ok,
    'approval_copy', 'Your request is approved. Pay via UPI/QR and upload your payment screenshot for organiser verification.'
  );
end;
$$;

revoke all on function public.get_payment_instructions(uuid) from public, anon;
grant execute on function public.get_payment_instructions(uuid) to authenticated;

-- Enforce onboarding + booking policy acceptance inside confirm_qr_payment.
create or replace function public.confirm_qr_payment(p_interest_id uuid, p_idempotency_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_interest public.interest_requests;
  v_yatra public.yatras;
  v_existing public.payments;
  v_pending public.payments;
  v_confirmed integer;
  v_payment_id uuid;
  v_org_profile_id uuid;
  v_traveller_name text;
begin
  if not public.is_active_account() then
    raise exception 'Account is blocked or inactive';
  end if;
  if not public.has_completed_onboarding_legal(auth.uid()) then
    raise exception 'Accept required JainVerse terms and agreements before paying';
  end if;
  if p_idempotency_key is null or length(trim(p_idempotency_key)) < 8 then
    raise exception 'Idempotency key required';
  end if;

  select * into v_existing from public.payments where idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object(
      'result', case
        when v_existing.status = 'successful' then 'confirmed'
        when v_existing.status = 'pending' then 'pending_verification'
        when v_existing.note like 'Capacity full%' then 'waitlisted'
        else v_existing.status::text
      end,
      'payment_id', v_existing.id,
      'receipt_number', v_existing.receipt_number,
      'replayed', true
    );
  end if;

  select * into v_interest from public.interest_requests where id = p_interest_id for update;
  if not found or v_interest.user_id <> auth.uid() then
    raise exception 'Forbidden';
  end if;

  if v_interest.status = 'confirmed' then
    return jsonb_build_object('result', 'confirmed', 'replayed', true);
  end if;
  if v_interest.status <> 'approved' then
    raise exception 'Payment is available only after organiser approval';
  end if;

  select * into v_yatra from public.yatras where id = v_interest.yatra_id for update;
  if not found or v_yatra.status <> 'published' then
    raise exception 'Registration is not open';
  end if;

  if not public.has_valid_booking_policy_acceptance(auth.uid(), v_yatra) then
    raise exception 'Complete "Review Before Booking" and accept the Food & Dietary Policy before paying';
  end if;

  select * into v_pending
  from public.payments
  where interest_id = p_interest_id and status = 'pending'
  order by created_at desc
  limit 1;

  if found then
    return jsonb_build_object(
      'result', 'pending_verification',
      'payment_id', v_pending.id,
      'replayed', true
    );
  end if;

  select count(*) into v_confirmed
  from public.bookings
  where yatra_id = v_yatra.id and status = 'confirmed';

  if v_confirmed >= v_yatra.total_seats then
    update public.interest_requests
    set status = 'waitlisted', updated_at = now()
    where id = v_interest.id;

    insert into public.payments (
      interest_id, user_id, yatra_id, amount, method, status, provider,
      idempotency_key, note
    )
    values (
      v_interest.id, v_interest.user_id, v_yatra.id, v_yatra.package_price,
      'qr_upi', 'failed', 'qr', p_idempotency_key,
      'Capacity full. No seat was taken. User moved to the waitlist.'
    )
    returning id into v_payment_id;

    perform public.notify_user(
      v_interest.user_id, 'booking', 'Yatra is full',
      v_yatra.name || ' has no seats left. You are on the waitlist. The organiser will invite you if a seat opens.',
      jsonb_build_object('interest_id', v_interest.id, 'yatra_id', v_yatra.id)
    );

    return jsonb_build_object(
      'result', 'waitlisted',
      'payment_id', v_payment_id,
      'refund_required', false
    );
  end if;

  insert into public.payments (
    interest_id, user_id, yatra_id, amount, method, status, provider,
    idempotency_key, verification_status, note
  )
  values (
    v_interest.id, v_interest.user_id, v_yatra.id, v_yatra.package_price,
    'qr_upi', 'pending', 'qr', p_idempotency_key, 'unverified',
    'QR payment submitted by traveller; awaiting payment screenshot and organiser verification'
  )
  returning id into v_payment_id;

  select o.profile_id into v_org_profile_id from public.organisers o where o.id = v_yatra.organiser_id;
  select full_name into v_traveller_name from public.profiles where id = v_interest.user_id;

  if v_org_profile_id is not null then
    perform public.notify_user(
      v_org_profile_id,
      'booking',
      'Payment submitted for review',
      coalesce(nullif(trim(v_traveller_name), ''), 'A traveller') || ' marked payment complete for ' || v_yatra.name || '. Review their payment screenshot in Payments.',
      jsonb_build_object('event', 'payment_submitted', 'yatra_id', v_yatra.id, 'payment_id', v_payment_id, 'interest_id', v_interest.id)
    );
  end if;

  perform public.notify_user(
    v_interest.user_id,
    'booking',
    'Payment submitted · Verification pending',
    'Your payment for ' || v_yatra.name || ' is waiting for the organiser to verify your screenshot and confirm your seat.',
    jsonb_build_object('event', 'payment_pending_verification', 'yatra_id', v_yatra.id, 'payment_id', v_payment_id, 'interest_id', v_interest.id)
  );

  return jsonb_build_object(
    'result', 'pending_verification',
    'payment_id', v_payment_id,
    'refund_required', false
  );
end;
$$;

revoke all on function public.confirm_qr_payment(uuid, text) from public, anon;
grant execute on function public.confirm_qr_payment(uuid, text) to authenticated;

-- 15. Enforce Traveller onboarding consent inside submit_interest.
create or replace function public.submit_interest(p_yatra_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yatra public.yatras;
  v_missing text[];
  v_id uuid;
  v_org_user uuid;
  v_today_ist date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if not public.is_active_account() then
    raise exception 'Account is inactive';
  end if;
  if not public.has_completed_onboarding_legal(auth.uid()) then
    raise exception 'Accept required JainVerse terms and policies before expressing interest in a Yatra';
  end if;

  v_missing := public.missing_profile_fields(auth.uid());
  if coalesce(array_length(v_missing, 1), 0) > 0 then
    raise exception 'Complete your profile before expressing interest (missing: %)', array_to_string(v_missing, ', ')
      using detail = array_to_string(v_missing, ','), hint = 'PROFILE_INCOMPLETE';
  end if;

  select * into v_yatra from public.yatras where id = p_yatra_id;
  if not found or v_yatra.status <> 'published' then
    raise exception 'This Yatra is not open for interest';
  end if;
  if v_yatra.departure_date <= v_today_ist then
    raise exception 'This Yatra has already started';
  end if;

  if exists (
    select 1 from public.interest_requests
    where user_id = auth.uid()
      and yatra_id = p_yatra_id
      and status in ('submitted', 'approved', 'waitlisted', 'confirmed')
  ) then
    raise exception 'You already have an active request for this Yatra';
  end if;

  insert into public.interest_requests (user_id, yatra_id, status)
  values (auth.uid(), p_yatra_id, 'submitted')
  returning id into v_id;

  perform public.notify_user(
    auth.uid(), 'booking', 'Request submitted',
    'Your interest for ' || v_yatra.name || ' was sent to the organiser.',
    jsonb_build_object('interest_id', v_id, 'yatra_id', p_yatra_id)
  );

  select o.profile_id into v_org_user
  from public.organisers o
  where o.id = v_yatra.organiser_id;

  perform public.notify_user(
    v_org_user, 'booking', 'New interest request',
    'Someone is interested in ' || v_yatra.name || '.',
    jsonb_build_object('interest_id', v_id, 'yatra_id', p_yatra_id)
  );

  return v_id;
end;
$$;

-- 16. Organiser Yatra Food & Compliance acceptance RPCs + publish/create gates.
create or replace function public.get_yatra_compliance_status(p_yatra_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_yatra public.yatras;
  v_food_doc public.legal_documents;
  v_latest public.yatra_compliance_acceptances;
  v_hash text;
  v_valid boolean := false;
begin
  select * into v_yatra from public.yatras where id = p_yatra_id;
  if not found then
    raise exception 'Yatra not found';
  end if;
  if not public.is_admin() and v_yatra.organiser_id is distinct from public.my_organiser_id() then
    raise exception 'Forbidden';
  end if;

  select * into v_food_doc
  from public.legal_documents
  where document_key = 'food_dietary_policy' and is_active = true
  limit 1;

  v_hash := public.yatra_material_snapshot_hash(v_yatra);

  select * into v_latest
  from public.yatra_compliance_acceptances
  where yatra_id = p_yatra_id
  order by yatra_revision desc
  limit 1;

  if found and v_food_doc.id is not null then
    if v_latest.material_snapshot_hash = v_hash
       and (v_food_doc.requires_reacceptance = false or v_latest.food_policy_version = v_food_doc.version) then
      v_valid := true;
    end if;
  end if;

  return jsonb_build_object(
    'has_compliance_record', v_latest.id is not null,
    'is_current', v_valid,
    'latest_revision', coalesce(v_latest.yatra_revision, 0),
    'latest_accepted_at', v_latest.accepted_at,
    'latest_snapshot_hash', v_latest.material_snapshot_hash,
    'current_snapshot_hash', v_hash,
    'food_policy_version', v_food_doc.version
  );
end;
$$;

revoke all on function public.get_yatra_compliance_status(uuid) from public, anon;
grant execute on function public.get_yatra_compliance_status(uuid) to authenticated;

create or replace function public.record_yatra_compliance_acceptance(
  p_yatra_id uuid,
  p_vegetarian_meal boolean,
  p_dietary_disclosure boolean,
  p_listing_accuracy boolean,
  p_accommodation_transport boolean,
  p_cancellation_policy boolean,
  p_organiser_responsibility boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_org_id uuid := public.my_organiser_id();
  v_yatra public.yatras;
  v_food_doc public.legal_documents;
  v_next_rev integer;
  v_hash text;
  v_row public.yatra_compliance_acceptances;
begin
  if v_uid is null or v_org_id is null then
    raise exception 'Organiser account required';
  end if;
  if not public.is_active_account() then
    raise exception 'Account is inactive or suspended';
  end if;
  if not public.has_completed_onboarding_legal(v_uid) then
    raise exception 'Accept mandatory Organiser agreements before confirming Yatra compliance';
  end if;

  if not (
    coalesce(p_vegetarian_meal, false)
    and coalesce(p_dietary_disclosure, false)
    and coalesce(p_listing_accuracy, false)
    and coalesce(p_accommodation_transport, false)
    and coalesce(p_cancellation_policy, false)
    and coalesce(p_organiser_responsibility, false)
  ) then
    raise exception 'All Yatra food and compliance confirmations must be selected';
  end if;

  select * into v_yatra from public.yatras where id = p_yatra_id for update;
  if not found or v_yatra.organiser_id <> v_org_id then
    raise exception 'Forbidden';
  end if;

  if coalesce(array_length(v_yatra.food_options, 1), 0) = 0 then
    raise exception 'Select at least one meal arrangement option before confirming Yatra compliance';
  end if;
  if 'other' = any(v_yatra.food_options) and coalesce(trim(v_yatra.food_other_details), '') = '' then
    raise exception 'Provide a description for Other dietary arrangements';
  end if;

  select * into v_food_doc
  from public.legal_documents
  where document_key = 'food_dietary_policy' and is_active = true
  limit 1;
  if not found then
    raise exception 'Food & Dietary Policy is unavailable';
  end if;

  select coalesce(max(yatra_revision), 0) + 1 into v_next_rev
  from public.yatra_compliance_acceptances
  where yatra_id = p_yatra_id;

  v_hash := public.yatra_material_snapshot_hash(v_yatra);

  insert into public.yatra_compliance_acceptances (
    organiser_id, yatra_id, food_policy_version, yatra_revision, material_snapshot_hash,
    vegetarian_meal_confirmation, dietary_disclosure_confirmation,
    listing_accuracy_confirmation, accommodation_transport_confirmation,
    cancellation_policy_confirmation, organiser_responsibility_confirmation, accepted_at
  )
  values (
    v_org_id, p_yatra_id, v_food_doc.version, v_next_rev, v_hash,
    true, true, true, true, true, true, now()
  )
  returning * into v_row;

  insert into public.legal_document_acceptances (
    user_id, document_id, document_version, accepted_at, acceptance_context
  )
  values (
    v_uid, v_food_doc.id, v_food_doc.version, now(), 'organiser_yatra_creation'
  )
  on conflict (user_id, document_id, document_version, acceptance_context) do nothing;

  perform public.write_audit(
    'record_yatra_compliance_acceptance',
    'yatra',
    p_yatra_id,
    jsonb_build_object('revision', v_next_rev, 'food_policy_version', v_food_doc.version)
  );

  return to_jsonb(v_row);
end;
$$;

revoke all on function public.record_yatra_compliance_acceptance(uuid, boolean, boolean, boolean, boolean, boolean, boolean) from public, anon;
grant execute on function public.record_yatra_compliance_acceptance(uuid, boolean, boolean, boolean, boolean, boolean, boolean) to authenticated;

-- Enforce Organiser onboarding legal consent on Yatra creation and preserve edit locks.
create or replace function public.guard_yatra_status()
returns trigger
language plpgsql
as $$
declare
  v_today_ist date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' and current_setting('jain.allow_status', true) is distinct from 'on' then
      raise exception 'New Yatras must start as draft or use publish_yatra()';
    end if;
    if current_setting('jain.allow_status', true) is distinct from 'on'
       and auth.uid() is not null
       and not public.is_admin()
       and not public.has_completed_onboarding_legal(auth.uid()) then
      raise exception 'Accept mandatory Organiser agreements before creating a Yatra';
    end if;
  elsif tg_op = 'UPDATE' then
    if new.status is distinct from old.status
       and current_setting('jain.allow_status', true) is distinct from 'on' then
      raise exception 'Use publish_yatra() or set_yatra_lifecycle() to change Yatra status';
    end if;

    if current_setting('jain.allow_status', true) is distinct from 'on'
       and auth.uid() is not null
       and not public.is_admin() then
      if old.status in ('ongoing', 'completed', 'cancelled')
         or (old.status in ('published', 'registration_closed') and old.departure_date <= v_today_ist) then
        raise exception 'Yatra details and itinerary cannot be edited once the Yatra has started or completed';
      end if;
    end if;

    new.updated_at := now();
  end if;
  return new;
end;
$$;

-- Enforce Organiser onboarding consent + Yatra food/compliance acceptance inside publish_yatra.
create or replace function public.publish_yatra(p_yatra_id uuid)
returns public.yatra_status
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yatra public.yatras;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_next_status public.yatra_status;
  v_food_doc public.legal_documents;
  v_latest_compliance public.yatra_compliance_acceptances;
  v_hash text;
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

  if not public.is_admin() then
    if not public.has_completed_onboarding_legal(auth.uid()) then
      raise exception 'Accept mandatory Organiser agreements before publishing a Yatra';
    end if;
    if coalesce(array_length(v_yatra.food_options, 1), 0) = 0 then
      raise exception 'Select at least one meal arrangement option before publishing';
    end if;
    select * into v_food_doc
    from public.legal_documents
    where document_key = 'food_dietary_policy' and is_active = true
    limit 1;
    v_hash := public.yatra_material_snapshot_hash(v_yatra);

    select * into v_latest_compliance
    from public.yatra_compliance_acceptances
    where yatra_id = p_yatra_id
    order by yatra_revision desc
    limit 1;

    if not found
       or v_latest_compliance.material_snapshot_hash is distinct from v_hash
       or (v_food_doc.id is not null and v_food_doc.requires_reacceptance and v_latest_compliance.food_policy_version is distinct from v_food_doc.version) then
      raise exception 'Confirm Food & Dietary Policy and Yatra compliance confirmations before publishing';
    end if;
  end if;

  if v_yatra.return_date < v_today then
    v_next_status := 'completed';
  elsif v_yatra.departure_date <= v_today then
    v_next_status := 'ongoing';
  else
    v_next_status := 'published';
  end if;

  perform set_config('jain.allow_status', 'on', true);
  update public.yatras
  set status = v_next_status,
      is_hidden = false,
      published_at = coalesce(published_at, now()),
      completed_at = case when v_next_status = 'completed' then coalesce(completed_at, now()) else completed_at end,
      updated_at = now()
  where id = p_yatra_id;

  perform public.ensure_yatra_chat(p_yatra_id);
  perform public.write_audit('publish_yatra', 'yatra', p_yatra_id, jsonb_build_object('status', v_next_status));
  return v_next_status;
end;
$$;

revoke all on function public.publish_yatra(uuid) from public, anon;
grant execute on function public.publish_yatra(uuid) to authenticated;

-- 17. Organiser photo upload consent RPC & enforcement in enforce_gallery_photo_rules.
create or replace function public.get_photo_content_consent_status(p_yatra_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_yatra public.yatras;
  v_doc public.legal_documents;
  v_acc public.photo_content_acceptances;
  v_confirmed boolean := false;
begin
  select * into v_yatra from public.yatras where id = p_yatra_id;
  if not found then
    raise exception 'Yatra not found';
  end if;
  if not public.is_admin() and v_yatra.organiser_id is distinct from public.my_organiser_id() then
    raise exception 'Forbidden';
  end if;

  select * into v_doc
  from public.legal_documents
  where document_key = 'photo_content_policy' and is_active = true
  limit 1;

  select * into v_acc
  from public.photo_content_acceptances
  where organiser_id = v_yatra.organiser_id
    and yatra_id = p_yatra_id
  order by accepted_at desc
  limit 1;

  if found and v_acc.consent_confirmed and v_doc.id is not null then
    if v_doc.requires_reacceptance = false or v_acc.policy_version = v_doc.version then
      v_confirmed := true;
    end if;
  end if;

  return jsonb_build_object(
    'confirmed', v_confirmed,
    'policy_version', v_doc.version,
    'accepted_version', v_acc.policy_version,
    'accepted_at', v_acc.accepted_at
  );
end;
$$;

revoke all on function public.get_photo_content_consent_status(uuid) from public, anon;
grant execute on function public.get_photo_content_consent_status(uuid) to authenticated;

create or replace function public.record_photo_content_acceptance(p_yatra_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_org_id uuid := public.my_organiser_id();
  v_yatra public.yatras;
  v_doc public.legal_documents;
  v_row public.photo_content_acceptances;
begin
  if v_uid is null or v_org_id is null then
    raise exception 'Organiser account required';
  end if;
  if not public.is_active_account() then
    raise exception 'Account is inactive or suspended';
  end if;
  if not public.has_completed_onboarding_legal(v_uid) then
    raise exception 'Accept mandatory Organiser agreements before uploading photos';
  end if;

  select * into v_yatra from public.yatras where id = p_yatra_id;
  if not found or v_yatra.organiser_id <> v_org_id then
    raise exception 'Forbidden';
  end if;

  select * into v_doc
  from public.legal_documents
  where document_key = 'photo_content_policy' and is_active = true
  limit 1;
  if not found then
    raise exception 'Photo & Content Policy is unavailable';
  end if;

  insert into public.photo_content_acceptances (
    organiser_id, yatra_id, policy_version, consent_confirmed, accepted_at
  )
  values (
    v_org_id, p_yatra_id, v_doc.version, true, now()
  )
  on conflict (organiser_id, yatra_id, policy_version) do update
    set consent_confirmed = true
  returning * into v_row;

  insert into public.legal_document_acceptances (
    user_id, document_id, document_version, accepted_at, acceptance_context
  )
  values (
    v_uid, v_doc.id, v_doc.version, now(), 'organiser_photo_upload'
  )
  on conflict (user_id, document_id, document_version, acceptance_context) do nothing;

  perform public.write_audit(
    'record_photo_content_acceptance',
    'yatra',
    p_yatra_id,
    jsonb_build_object('policy_version', v_doc.version)
  );

  return to_jsonb(v_row);
end;
$$;

revoke all on function public.record_photo_content_acceptance(uuid) from public, anon;
grant execute on function public.record_photo_content_acceptance(uuid) to authenticated;

create or replace function public.enforce_gallery_photo_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yatra public.yatras;
  v_gallery public.organiser_yatra_galleries;
  v_count integer;
  v_today_ist date := (now() at time zone 'Asia/Kolkata')::date;
  v_photo_doc public.legal_documents;
begin
  if coalesce(trim(new.storage_path), '') = '' then
    raise exception 'Photo storage_path is required';
  end if;

  if not public.is_admin()
     and new.storage_path !~* ('^gallery/' || new.yatra_id::text || '/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$') then
    raise exception 'Photo storage_path must be under gallery/%/', new.yatra_id;
  end if;

  select * into v_gallery from public.organiser_yatra_galleries where id = new.gallery_id for update;
  if not found then
    raise exception 'Gallery not found';
  end if;

  if new.yatra_id is distinct from v_gallery.yatra_id then
    raise exception 'Photo yatra_id must match gallery yatra_id';
  end if;

  if v_gallery.status = 'hidden' and not public.is_admin() then
    raise exception 'Cannot modify photos in an admin-hidden gallery';
  end if;

  select * into v_yatra from public.yatras where id = new.yatra_id for update;
  if not found or v_yatra.status <> 'completed' or v_yatra.completed_at is null or v_yatra.return_date > v_today_ist then
    raise exception 'Photos can only be uploaded after legitimate Yatra completion';
  end if;

  if v_yatra.organiser_id is distinct from v_gallery.organiser_id then
    raise exception 'Gallery organiser does not own this Yatra';
  end if;

  if tg_op = 'INSERT' and not public.is_admin() then
    select * into v_photo_doc
    from public.legal_documents
    where document_key = 'photo_content_policy' and is_active = true
    limit 1;

    if not exists (
      select 1
      from public.photo_content_acceptances pca
      where pca.organiser_id = v_yatra.organiser_id
        and pca.yatra_id = new.yatra_id
        and pca.consent_confirmed = true
        and (
          v_photo_doc.id is null
          or v_photo_doc.requires_reacceptance = false
          or pca.policy_version = v_photo_doc.version
        )
    ) then
      raise exception 'Confirm photo upload permissions and identifiable-person consent before uploading photos';
    end if;
  end if;

  if tg_op = 'INSERT' or new.yatra_id is distinct from old.yatra_id then
    select count(*) into v_count
    from public.organiser_yatra_photos
    where yatra_id = new.yatra_id;

    if v_count >= 10 then
      raise exception 'Maximum 10 photos allowed per completed Yatra';
    end if;
  end if;

  return new;
end;
$$;

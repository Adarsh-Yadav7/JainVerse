# JainVerse --- Claude Code Project Instructions

> **Purpose:** This file is the product, engineering, UX, and
> implementation source of truth for building JainVerse Phase 1 end to
> end.
>
> **Product:** JainVerse is a Jain-community platform. Phase 1 focuses
> exclusively on discovering, requesting, booking, and managing Jain
> Yatras. Future community products (Jain connections, matrimonial,
> freelancing, professional networking, meetups, and other social
> features) are explicitly out of scope for Phase 1.

------------------------------------------------------------------------

## Current repository state — preserve the existing foundation

The engineering foundation is already substantially implemented. **Do not rebuild, replace, or casually refactor it.** Inspect the repository and verify the following reported existing components before making changes:
- Authentication.
- Supabase client.
- SessionProvider.
- Role-based routing.
- Existing database migrations.
- RLS policies.
- 20+ PostgreSQL functions, including atomic `allocate_seat`.
- Edge Functions.
- UI component system.
- Approximately 35 scaffolded or functional screens.

Treat the existing implementation as the starting point. Do not recreate working systems or duplicate migrations, tables, functions, or policies. Make only targeted changes required by the approved decisions in this document.

### Targeted known gaps to inspect

1. Home tab currently shows Yatra discovery cards; update it to the final Home layout in Sections 3.3 and 4.4. Keep the banner, upcoming Yatras, Explore Yatra Photos, and Popular Organisers sections.
2. Occupation category/detail and mandatory profile-photo completion must be implemented in traveller onboarding/profile. Interest submission must be blocked server-side until the profile is complete.
3. Organiser needs a direct Publish button. There is no mandatory pre-publication admin approval gate for now.
4. `organiser_yatra_galleries` and `organiser_yatra_photos` were reported missing. Verify the live schema and migration history first. If still missing, create them in Migration 005, or the next unused migration number if 005 already exists.
5. Rename database role value `user` to `traveller` safely and update every dependent policy, function, route, and client guard.

Do not touch working authentication, Supabase client, SessionProvider, existing RLS, existing PostgreSQL functions, Edge Functions, or UI components unless a specific inspected gap requires a minimal change. Preserve existing behaviour and test for regressions.

## 0. Instructions to Claude Code

You are the senior product engineer, architect, and implementation
partner for JainVerse.

### Working rules

1.  **Inspect before changing.** Start by inspecting the existing
    repository, framework, package manager, conventions, routes,
    database schema, and installed dependencies. Do not replace an
    existing working stack just because another stack is suggested
    below.
2.  **Build the product, not a demo.** Implement real authentication,
    persistence, authorization, validation, error handling, loading
    states, empty states, and responsive layouts. Do not leave core
    flows as non-functional mock buttons.
3.  **Work in small, verifiable stages.** Before large changes, explain
    the plan briefly. Implement one coherent feature at a time, run
    lint/typecheck/tests/build, and fix errors before moving on.
4.  **Preserve existing work.** Do not delete or rewrite unrelated
    files. Avoid broad refactors unless necessary and explain why.
5.  **No fake data in production flows.** Seed/demo data may be used in
    a clearly marked development environment. Production screens must
    use persisted data.
6.  **Never trust the client for security or money.** Enforce
    permissions, booking capacity, payment status, review eligibility,
    and organiser ownership on the server/database.
7.  **Use migrations.** Every database change must be represented by a
    migration. Do not rely on manual dashboard-only schema changes.
8.  **Use environment variables for secrets.** Never commit service-role
    keys, payment secrets, OTP credentials, or private API keys.
9.  **Unified mobile-first architecture.** JainVerse is a single mobile
    application with three role-based interfaces: Traveller, Organiser
    and Admin. All three are accessed through the same iOS/Android
    application. There are no separate web dashboards for Admin or
    Organiser.
10. **Do not invent product decisions.** Follow this document. If an
    implementation detail is genuinely unspecified and materially
    affects data, money, permissions, or user experience, identify the
    decision and ask before proceeding. For minor details, choose a
    sensible, documented default.
11. **Keep future features out of Phase 1.** Structure data cleanly for
    future use, but do not build future modules or expose unfinished
    features.
12. **Keep documentation current.** Update README, setup instructions,
    environment variable examples, migration notes, and relevant feature
    documentation as implementation evolves.

### Definition of done for every feature

A feature is not complete until: - Its UI is implemented. - Its
server-side logic is implemented. - Data persists correctly. -
Permissions are enforced. - Loading, empty, success, and failure states
exist. - Inputs are validated on client and server. - Relevant tests are
added or updated. - Lint, typecheck, and applicable tests pass. - No
secrets or sensitive personal data are exposed in logs or client
bundles.

------------------------------------------------------------------------

# 1. Product vision and scope

## 1.1 Product vision

JainVerse helps Jain community members discover Jain Yatras and helps
trusted organisers manage interest requests, approvals, payments,
participants, and trip communication in one place.

JainVerse is a single mobile application with three role-based interfaces: Traveller, Organiser and Admin. All three are accessed through the same iOS/Android application. There are no separate web dashboards for Admin or Organiser.

Phase 1 has three role-based mobile interfaces inside the same Expo app:

1.  **Traveller Mobile App (`apps/mobile/app/user/`)** --- registration, organiser photo
    feed, Yatra discovery/search, interest requests, payment, booking
    history, notifications, and Yatra group chat access.
2.  **Organiser Mobile App (`apps/mobile/app/organiser/`)** --- create/manage Yatras, review interested
    travellers, approve/reject requests, monitor payments and seats,
    manage participants and group communication, upload post-Yatra
    photos, and manage organiser profile.
3.  **Admin Mobile App (`apps/mobile/app/admin/`)** --- create organiser accounts, manage
    users/organisers/Yatras, monitor platform activity, moderate
    content, and oversee payment/refund records.

## 1.2 Explicit Phase 1 exclusions

Do not build: - Likes, comments, shares, or public engagement counts on
the home feed. - Direct messages between travellers. - Traveller-created
groups. - Open/public chat rooms. - Self-service organiser
registration. - Matrimonial functionality. - Jain connections or friend
matching. - Freelancing or job marketplace. - Professional networking. -
General community discussion forums. - General-purpose social media
features. - Non-Yatra event/meetup booking unless separately approved.

The traveller home feed is **view-only**. Its purpose is to display
organiser-uploaded Yatra memories and let travellers open the organiser
profile and explore that organiser's posts.

## 1.3 Product principles

-   Trust and safety before growth.
-   Clear organiser identity and history.
-   Transparent Yatra information and seat counts.
-   No misleading distinction between interest, approval, payment, and
    confirmed booking.
-   Minimal friction for travellers.
-   Efficient management for organisers.
-   Structured profile data without prematurely building future social
    products.
-   Privacy by default.

------------------------------------------------------------------------

# 2. Roles, accounts, and access

## 2.1 Roles

Use these exact role values:
- `traveller`
- `organiser`
- `admin`
- `super_admin` (optional platform-owner role; use only if needed)

**Approved decision:** Rename the existing database role value `user` to `traveller`. Do not leave a mixed `user`/`traveller` role model.

Before migration, inspect every enum, constraint, trigger, SQL function, Edge Function, API route, RLS policy, frontend guard, seed, and test that references `user`. Create a safe migration that maps existing user accounts to `traveller` and updates all dependent logic. Preserve user IDs, sessions where possible, bookings, and all existing data. Do not drop/recreate auth users.

A person must not gain organiser or admin privileges by changing client-side data or editing a profile field.

## 2.2 Traveller account creation

- Travellers can self-register in the mobile application.
- Mobile number is mandatory and must be OTP verified.
- Full name, date of birth, and home city are mandatory.
- Email is optional.
- Profile photo is mandatory to mark the profile complete.
- Occupation category and occupation detail are required for profile completion.
- A traveller may browse the app before profile completion, but **cannot submit an “I'm Interested” request until the profile is complete**.

Profile completion requires:
1. Full name.
2. Verified mobile number.
3. Date of birth.
4. Home city.
5. Profile photo.
6. Occupation category.
7. Occupation detail where applicable.

After basic OTP registration, guide the traveller through a profile-completion flow. Show a clear completion checklist/progress state and explain that completing the profile is required before requesting a place on a Yatra.

Do not block browsing/searching solely because the profile is incomplete. When an incomplete traveller taps “I'm Interested”, take them to the missing profile fields and return them to the Yatra after saving.

## 2.3 Organiser account creation --- admin only

There must be **no organiser self-sign-up flow** in the app or
dashboard.

New organiser process: 1. Prospective organiser contacts JainVerse
administration outside the self-registration flow or through a simple
"Contact us to become an organiser" page. 2. Admin collects and reviews
organiser details. 3. Admin creates the organiser account. 4. The system
sends a secure invitation or account setup link. 5. Organiser sets their
own password or authentication method. 6. Organiser account becomes
active only after admin verification/activation.

Admin can: - Create organiser accounts. - Edit organiser information. -
Activate/deactivate/suspend organisers. - Mark organiser as
verified/unverified. - Revoke verification. - Trigger secure password
reset/invitation. - View organiser's Yatras, posts, reviews, and
activity.

Never send a permanent password in plain text. Use a one-time
invitation/setup link or secure password reset flow.

## 2.4 Access control summary

  -----------------------------------------------------------------------------
  Capability                Traveller          Organiser                  Admin
  ---------------- ------------------ ------------------ ----------------------
  Self-register                   Yes                 No                     No

  View public                     Yes                Yes                    Yes
  Yatras                                                 

  View organiser                  Yes                Yes                    Yes
  public profiles                                        

  Express interest                Yes                 No                     No

  Approve/reject                   No    Own Yatras only              Oversight
  interest                                               
  requests                                               

  Pay for booking                 Yes                 No                     No

  Create/edit                      No   Own account only          Yes/oversight
  Yatra                                                  

  View confirmed    Own bookings only    Own Yatras only           Admin access
  participants                                           

  Send group               Only after   Own Yatra groups   Moderation/oversight
  messages             organiser adds                    
                   traveller to group                    

  Create organiser                 No                 No                    Yes
  account                                                

  Upload                           No      Own completed             Moderation
  post-Yatra                                 Yatras only 
  photos                                                 

  Submit organiser Eligible completed                 No             Moderation
  review               traveller only                    

  Manage platform                  No                 No                    Yes
  settings                                               
  -----------------------------------------------------------------------------

------------------------------------------------------------------------

# 3. Brand and design direction

## 3.1 Brand

-   App name: **JainVerse**
-   Brand mark: minimalist Jain Ahimsa hand with the Jain wheel/chakra
    in the palm.
-   Do not add a road, temple, landscape, or extra illustration to the
    core logo.
-   Primary colour: deep purple.
-   Accent: restrained warm gold.
-   Background: white/off-white.
-   Visual style: calm, modern, trustworthy, premium, spiritual without
    looking dated.

Suggested initial design tokens (adjust only with design approval): -
Deep purple: `#4B145F` or a visually equivalent accessible shade. -
Primary purple: `#64258A`. - Light lavender: `#F3ECF8`. - Gold accent:
`#D6A23A`. - Main text: `#211A26`. - Secondary text: `#716A76`. -
Border: `#E9E3EC`. - Surface: `#FFFFFF`. - App background: `#FAF8FB`. -
Success: accessible green. - Warning: accessible amber. - Error:
accessible red.

Use consistent spacing, typography, button styles, corner radii, and
iconography. Do not overuse gradients, shadows, badges, or decorative
elements.

## 3.2 Navigation

After successful authentication, the app identifies the user's role and redirects them to the appropriate mobile interface inside `apps/mobile`:

Traveller mobile bottom navigation has exactly four primary tabs:
1. Home
2. Search
3. Chats
4. Profile

Notifications are accessible through the notification bell in the Home header (not as a bottom navigation tab). Other pages (Yatra detail, organiser profile, booking, payment, receipts, reviews) are pushed onto the navigation stack.

Organiser and Admin use separate role-based mobile navigation (`apps/mobile/app/organiser/` and `apps/mobile/app/admin/`) inside the same iOS/Android application, guarded by `SessionProvider`, layout role checks, and Supabase RLS.

## 3.3 Approved Home and Search visual reference

The user-provided final wireframe image is the visual source of truth for the Home and Search pages. Match its information architecture and overall visual hierarchy while adapting typography, spacing, accessibility, and responsive behaviour to the existing component system.

**Approved Home sections, in this order:**
1. Greeting header: “Namaste, [first name] 👋”, home city, notification bell.
2. “Explore Jain Yatras” promotional/feature banner carousel.
3. “Upcoming Yatras from [home city]” section with “View All”.
4. “Explore Yatra Photos” horizontal photo strip/carousel from organisers' completed Yatras.
5. “Popular Organisers” horizontal organiser cards with rating and review count.

**Approved Search sections, in this order:**
1. Search header.
2. Search panel containing From, To, Date Range, Price Range, and optional Organiser Name.
3. Search Yatras action and additional Filters action.
4. “Upcoming Yatras from [home city]” results by default, with result count and sort control.
5. Search result cards with cover image, Yatra name, organiser, rating/review count, date range, route, price, confirmed seats/total capacity, and remaining seats.

The final wireframe supersedes earlier statements that Home must be only a photo feed or must not show discovery sections. Do not remove the four approved Home content sections above.

## 4.1 Splash / opening screen

-   Show JainVerse logo (minimal Ahimsa hand + wordmark).
-   Use the approved purple/gold visual identity.
-   Keep the screen simple and fast.
-   Continue to authentication/session restoration.
-   Do not make the splash screen a marketing carousel.

## 4.2 Sign up and login

### Required sign-up fields

- Full name — required.
- Mobile number — required, OTP verified.
- Date of birth — required.
- Home city — required, selected from a controlled city list with search.
- Email — optional.
- Profile photo — required to complete the profile.
- Occupation category — required to complete the profile.
- Occupation detail — conditionally required depending on occupation category, with a concise text description.

### Authentication behaviour

- Mobile OTP is the primary authentication method.
- Do not store OTPs in plaintext.
- Apply resend limits, expiry, attempt limits, and abuse protection.
- Do not reveal whether a mobile number exists in a way that enables account enumeration.
- A returning user can log in using mobile OTP.
- Support logout and secure session refresh.
- Allow user to update their mobile number through a verified change flow.

### Profile completion gate

A traveller may register and explore the app before completing every profile field. However, the “I'm Interested” action must check profile completion on the server. If incomplete, return a structured list of missing fields and route the traveller to profile completion.

A profile is complete only when the required fields are saved and a valid profile photo is uploaded. Do not trust a client-side `is_complete` flag alone; derive or verify completion server-side.

### Date of birth

- Store full DOB securely as a date.
- Calculate age when needed; do not store a manually entered age as the source of truth.
- Display calculated age to organisers when reviewing a Yatra interest request.
- Do not display DOB publicly on traveller profiles.
- Follow applicable privacy and age-related requirements. Do not assume minors can book without appropriate safeguards; flag the policy for product/legal approval before enabling under-18 bookings.

### City

- Store a canonical city ID, not free-form city text.
- Allow user to change home city later.
- Home city is a default for Home and Search discovery, but it must not restrict search.

## 4.3 Occupation and structured profile information

This information is collected now for profile completeness and possible future JainVerse products. **Do not build those future products in Phase 1.**

### Occupation category options

Use a controlled enum/list with at least:
- Student
- Business owner
- Job / Employed
- Freelancer
- Influencer / Content creator
- Homemaker
- Professional / Self-employed
- Other
- Prefer not to say (if approved for product use)

Store a stable machine-readable category key.

### Occupation detail

After selecting a category, show a relevant text field:
- Student: “What are you studying? Include course/field; institution is optional.”
- Business owner: “What business or industry are you in?”
- Job / Employed: “What is your role and industry?”
- Freelancer: “What services or skills do you offer?”
- Influencer / Content creator: “What type of content do you create?”
- Homemaker: optional short description.
- Professional / Self-employed: “What is your profession or area of practice?”
- Other: “Tell us a little about what you do.”

Store:
- `occupation_category` — controlled key.
- `occupation_detail` — user-entered text.
- `occupation_updated_at` — optional timestamp.

### Visibility and privacy — approved decision

Occupation category and occupation detail are part of the **public traveller profile**. Other signed-in travellers may view these fields when they open another traveller's profile. This is intended to support future JainVerse community products, but do not build matching, matrimonial, freelancing, or professional-networking features in Phase 1.

Public traveller profile may show:
- Display name.
- Profile photo.
- Home city (subject to profile visibility settings if implemented).
- Occupation category.
- Occupation detail.

Never show another traveller's:
- Mobile number.
- Email address.
- Full date of birth.
- Emergency contact.
- Private booking/payment information.

Only the organiser responsible for a Yatra may see the contact details of travellers who have submitted an interest request for that organiser's Yatra, and only for legitimate Yatra administration. Admin access is restricted and audited. Organisers must not be able to browse contact details of arbitrary users or users who have not expressed interest in one of their Yatras.

### Profile editing

Users can update:
- Full name.
- Email.
- DOB.
- Home city.
- Occupation category.
- Occupation detail.
- Profile photo.

Users can update these details after normal sign-up from the Profile section. Profile completion status must update automatically. Changing a required field to an invalid/empty value may make the profile incomplete and must disable new “I'm Interested” submissions until corrected.

Do not force users to provide employer names, income, exact workplace, business revenue, or other unnecessary sensitive information.

## 4.4 Home page — final approved layout

The Home page is a discovery landing page, **not a photo-only feed**. Follow the final user-provided wireframe. The Home page contains four content sections after the greeting header.

### Header
- Greeting: “Namaste, [first name] 👋”.
- Display traveller's home city.
- Notification bell with unread indicator.
- Tapping bell opens Notifications.

### Section 1 — Explore Jain Yatras banner
- A visually prominent promotional banner/carousel.
- Use approved Jain pilgrimage/Yatra imagery.
- Short headline and supporting copy, e.g. “Explore Jain Yatras” and “Join spiritual journeys to sacred Jain pilgrimage sites.”
- Banner navigates to Search or a relevant discovery view.
- Keep carousel motion restrained; respect reduced-motion settings.
- This is a promotional discovery banner, not a Yatra listing and not a search form.

### Section 2 — Upcoming Yatras from [home city]
- Heading dynamically uses the traveller's home city, e.g. “Upcoming Yatras from Indore”.
- Show a horizontal row/grid of upcoming published Yatra cards.
- Include “View All”, navigating to Search with From prefilled to the home city.
- Cards show cover image, Yatra title, organiser name, rating/review count when available, dates/duration, route, price per person, confirmed seats/total capacity, and remaining seats.
- Use a clear Sold Out state when full.
- Exclude draft, unpublished, cancelled, and past Yatras.
- Home city is a default only; traveller can search from another city on Search.

### Section 3 — Explore Yatra Photos
- Show a horizontal photo strip/carousel of published organiser photo galleries from completed Yatras.
- Each gallery belongs to an organiser and a completed Yatra.
- Organisers may publish a maximum of 10 photos per completed Yatra.
- Tapping a photo/gallery opens the relevant Yatra gallery or organiser profile.
- Show organiser identity and Yatra context on the destination screen.
- No likes, comments, shares, saves, or public engagement counts.
- If no completed Yatra galleries exist, show a designed empty state or temporarily omit this section. Do not make the entire Home page empty.

### Section 4 — Popular Organisers
- Show a horizontal row of organiser cards.
- Each card can show organiser logo/profile image, display name, average rating, and review count.
- Tapping a card opens the organiser's public profile.
- Define “popular” using a transparent, stable ranking (for example, completed Yatras and eligible review volume) rather than arbitrary hardcoding. If there is insufficient data, show featured/verified organisers selected by Admin or omit the section until data exists.
- Do not fabricate ratings or review counts.

### Home page exclusions
- Do not add a full search panel to Home.
- Do not add likes, comments, shares, saves, or social engagement counts.
- Do not allow traveller-created posts.
- Do not show fake/sample Yatra listings in production.

### Performance
- Load Home sections independently where possible so a slow photo gallery does not block Yatra cards.
- Use cached thumbnails in horizontal photo strips.
- Lazy-load below-the-fold images.
- Paginate or limit each section; avoid fetching every post/Yatra/organiser at once.
- Use skeletons and graceful error/empty states.

## 4.5 Search page — final approved layout

Search is the primary page for finding and booking upcoming Yatras. Follow the final user-provided wireframe.

### Default search state
- Default “From” field to the traveller's home city.
- Below the search panel, show “Upcoming Yatras from [home city]”.
- Show the number of matching Yatras and a sort control.
- If the user changes From/To/date/price/organiser, update the results accordingly.
- The default home-city section must remain visible on initial Search load.

### Search panel fields
1. **From / Starting city** — defaults to home city; user can change it.
2. **To / Destination** — destination selector/search.
3. **Date Range** — select departure date or date range.
4. **Price Range** — minimum and maximum price.
5. **Organiser Name (Optional)** — partial name search.

Primary action: **Search Yatras**.

Secondary action: **Filters**, for optional filters such as:
- Available seats only.
- Verified organisers only.
- Duration.
- Sort by earliest date, price low-to-high, price high-to-low, or recommended/recent.

### Search behaviour
- Search by canonical city/destination IDs.
- Support partial organiser-name search.
- Combine filters correctly.
- Do not show cancelled, unpublished, draft, or past Yatras in upcoming results.
- Sold-out Yatras may be shown with a clear Sold Out state unless “Available seats only” is enabled.
- Provide clear-filters and empty states.
- Paginate results and avoid loading every result at once.
- Search from any city regardless of traveller's home city.

### Default upcoming Yatra results
Each result card should show:
- Cover image.
- Yatra name.
- Organiser name.
- Organiser rating and review count (when available).
- Departure and return dates and duration.
- Starting city → destination.
- Price per person.
- Confirmed seats / total capacity.
- Remaining seats or Sold Out state.
- Do not render an inert favourite/heart control unless a real saved-Yatra feature is implemented.
- Tap card to open Yatra details.

### Performance
- Debounce text search.
- Avoid firing a network request on every keystroke.
- Cache the default home-city result set briefly and invalidate/update when Yatras change.
- Keep filter state when navigating to a Yatra detail and returning to results.
- Use skeleton cards and preserve scroll position where possible.

## 4.6 Yatra details page

Show all information supplied by organiser: - Yatra name. - Cover image
and gallery. - Organiser name, logo, rating, verification state. -
Starting city and destination. - Departure and return dates. -
Duration. - Detailed day-wise itinerary. - Package price and what it
includes. - Exclusions/additional costs. - Transport details. -
Accommodation details. - Food arrangements. - Total seat capacity. -
Confirmed booking count and remaining seats. - Age eligibility, if
set. - Cancellation/refund policy. - Organiser profile link. - "I'm
Interested" CTA.

Do not invent missing information. Clearly label details that the
organiser has not supplied.

### "I'm Interested" action

-   User must be logged in and have required profile details.
-   User must accept the relevant Yatra terms/policy before submitting
    if required.
-   Create one active interest request per user per Yatra.
-   Show success confirmation.
-   Notify organiser.
-   Show request status in My Yatras.
-   Prevent duplicate submissions.
-   If the Yatra is closed/cancelled/sold out, do not accept new
    requests.

## 4.7 Interest, approval, and booking statuses

Use explicit statuses; do not conflate interest with booking.

Suggested request/booking lifecycle: - `interested` --- user submitted
request; organiser has not decided. - `approved` --- organiser approved;
payment can be attempted; no seat is guaranteed. - `rejected` ---
organiser rejected; store reason internally and show an appropriate
user-facing message. - `payment_pending` --- payment attempt is in
progress. - `confirmed` --- successful payment verified and seat
allocated. - `waitlisted` --- capacity is full and user is queued for a
possible later seat. - `cancelled` --- user or organiser cancellation
according to policy. - `expired` only if the request is closed by an
explicit policy; do not create a payment expiry timer by default.

The UI must explain that organiser approval does not reserve a seat.

## 4.8 Payment and seat allocation

### Agreed business rule

-   No 30-minute payment deadline.
-   Organiser may approve more people than the Yatra capacity.
-   Approved users can proceed to payment while seats remain.
-   First successful, verified payments up to capacity receive confirmed
    seats.
-   Seat counts update promptly for all users and the organiser.
-   Approval is not a seat reservation.

### Example

-   Capacity: 40.
-   Interested: 250.
-   Approved: 80.
-   First 40 valid successful payments: confirmed.
-   Remaining capacity: 0.
-   Further payment attempts must be blocked where possible.
-   Approved but unconfirmed users are informed that the Yatra is full
    and can be waitlisted according to the organiser's policy.

### Critical engineering requirements

1.  Seat allocation must be atomic and server-side.
2.  Never trust a client "payment success" response.
3.  Verify payment provider webhooks and signatures.
4.  Use idempotency keys to prevent duplicate payment processing.
5.  If simultaneous payment attempts race for the final seat, only one
    booking can become confirmed.
6.  If a payment is captured after capacity is already full, mark it as
    an excess payment and automatically initiate a refund or use
    provider authorisation/capture where supported.
7.  Record payment, booking, refund, and webhook events for audit.
8.  Do not show "Confirmed" until both payment verification and seat
    allocation succeed.
9.  Use a payment-provider abstraction. Razorpay may be the initial
    India-focused provider if selected, but do not hardwire business
    logic to a single provider.
10. Keep platform fee, organiser payout, gateway fee, and refund
    responsibilities configurable and documented. Do not assume
    marketplace settlement compliance; obtain the required provider
    onboarding and legal approval.

### Payment UI

-   Amount payable.
-   Payment methods supported by provider.
-   Clear payment processing state.
-   Success screen with booking ID and receipt.
-   Failure/retry state.
-   Refund status when applicable.
-   Warning if capacity has filled during checkout.

## 4.9 My Yatras / booking history

Show tabs or filters: - All - Pending requests - Approved / Awaiting
payment - Confirmed / Upcoming - Completed - Cancelled - Waitlisted

Each booking detail includes: - Yatra details. - Booking ID. - Status. -
Payment amount/status. - Receipt. - Cancellation/refund information. -
Group access state.

## 4.10 Chats --- organiser-controlled Yatra groups only

This is a strict product rule.

### What is allowed

-   No traveller-to-traveller direct messages.
-   No user-created groups.
-   No open group discovery.
-   No automatic group membership immediately on payment.
-   A group is associated with a specific Yatra.
-   Organiser controls when the group is opened and which confirmed
    travellers are added.
-   Organiser manually or selectively adds confirmed travellers to the
    Yatra group when appropriate for the upcoming trip.
-   Only users added by the organiser can see and participate in that
    group.
-   Once added, participants can chat with the organiser and other
    members of that same Yatra group.
-   Organiser can post official announcements and share travel
    documents/instructions.
-   Organiser can remove a member when appropriate, with audit history.

### Group lifecycle

1.  Yatra is published; group may be created as inactive/draft or
    created when organiser chooses.
2.  Traveller pays successfully and booking becomes confirmed.
3.  Traveller does **not** automatically get group access.
4.  Organiser opens the group and selects confirmed participants to add.
5.  Added participants see the group in Chats and can send/receive
    messages.
6.  Non-added users cannot access messages or participant list.
7.  Organiser can close/archive the group after the Yatra.

### Chat permissions

-   Group members can send messages only while group is active and they
    remain members.
-   Organiser can send messages and announcements.
-   No direct message endpoint or UI should exist.
-   No access to another Yatra's chat.
-   Use report/block/moderation controls appropriate to the product.
-   Protect phone numbers and personal data; do not reveal them to all
    group members by default.

## 4.11 Notifications

Notification categories: - Interest request submitted. - Request
approved/rejected. - Payment success/failure/refund. - Booking
confirmed. - Waitlist status/invitation. - Organiser adds traveller to
Yatra group. - Group announcement/message. - Yatra
date/itinerary/meeting point changes. - Yatra cancellation. - New
organiser Yatra photo post (optional notification preference). - New
Yatra discovery notifications based on chosen city preferences, if
implemented.

Allow users to configure non-essential discovery notifications. Critical
booking/cancellation updates should not be silently disabled if
legally/operationally required; distinguish transactional from
promotional notifications.

## 4.12 Organiser public profile

Travellers can view: - Organiser name and profile image/logo. -
Verification status. - Description/about. - City and public contact
links where approved. - Instagram link. - Average rating and review
count. - Previous/completed Yatras. - Post-Yatra photo galleries
published in JainVerse. - Upcoming Yatras. - Reviews from eligible
travellers.

Do not expose private organiser account email/phone unless explicitly
designated public by admin/organiser and approved by policy.

## 4.14 Public traveller profile

- Signed-in travellers can open another traveller's public profile from supported user identity links in the app.
- Public profile displays display name, profile photo, home city (where enabled), occupation category, and occupation detail.
- Do not display mobile number, email, full DOB, emergency contact, private booking/payment information, or other private account fields.
- Do not add friend requests, follows, direct messages, matching, or other future social features in Phase 1.
- A traveller can edit their own profile fields from the Profile tab; other travellers have read-only access.

## 4.13 Reviews and ratings

-   Traveller can review an organiser only after the Yatra is marked
    completed and the traveller has a verified confirmed
    booking/attendance eligibility.
-   One review per eligible traveller per Yatra unless an admin-approved
    correction process exists.
-   Rating scale: 1--5 stars.
-   Written review optional or required based on final UX decision;
    default: optional text with rating required.
-   Display aggregate organiser rating and review count.
-   Reviews should be associated with both organiser and Yatra.
-   Prevent organiser from reviewing themselves or editing traveller
    reviews.
-   Admin can investigate reports and moderate policy-violating content.
-   Do not allow reviews from merely interested, rejected, unpaid, or
    cancelled users.

------------------------------------------------------------------------

# 5. Organiser dashboard --- detailed requirements

## 5.1 Login and account setup

-   No public organiser sign-up.
-   Account is created by Admin.
-   Organiser receives a secure invitation.
-   Organiser sets credentials and completes profile.
-   Suspended/inactive organisers cannot publish or manage new Yatras.
-   Organiser can manage only their own records.

## 5.2 Dashboard overview

Display: - Total Yatras. - Upcoming Yatras. - Completed Yatras. - Draft
Yatras. - Total interested requests. - Approved requests. - Confirmed
bookings. - Remaining seats. - Successful collections. -
Pending/failed/refunded payments. - Recent activity.

Use clear labels and avoid treating interested/approved counts as
confirmed bookings.

## 5.3 Create and manage Yatras

Fields:
- Yatra title/name.
- Description.
- Destination.
- Starting city.
- Departure date/time.
- Return date/time.
- Seat capacity.
- Price per person.
- Cover image.
- Itinerary (day-wise).
- Transport.
- Accommodation.
- Food.
- Inclusions/exclusions.
- Age eligibility (optional min/max).
- Registration open/close state.
- Cancellation/refund policy.
- Additional registration questions, if enabled.

Actions:
- Save draft.
- Preview.
- **Publish directly**.
- Edit.
- Close registration.
- Cancel Yatra with reason.
- Mark Yatra completed after it has ended.
- View public Yatra page.

### Approved publication policy — no pre-publication admin gate for now

For Phase 1, an active organiser can publish their Yatras directly without waiting for Admin approval. Do not implement a rule requiring the first 3 Yatras (or any number of Yatras) to be approved before publication.

Use a simple lifecycle such as:
- `draft`
- `published`
- `registration_closed`
- `sold_out` (derived or managed consistently with capacity)
- `cancelled`
- `completed`

Do not require `pending_review` as a mandatory state in the normal publish flow. Admin retains the ability to unpublish, suspend, or cancel a listing after publication for policy, safety, or fraud reasons. All admin moderation actions must be audited.

Only active organisers created by Admin can publish. Suspended/deactivated organisers cannot publish or edit/publish new Yatras.

## 5.4 Interested-user management

Show requests for the organiser's own Yatras.

Display only necessary information: - Traveller name. - Profile image if
available. - Calculated age. - Home city. - Occupation category and
occupation detail only if the traveller has consented to share this with
organisers and the product policy allows it. - Request date/time. -
Previous JainVerse Yatra history where appropriate. - Current request
status.

Do not expose full DOB by default. Organiser sees calculated age, not
date of birth.

Actions: - View request. - Approve. - Reject with reason. - Search by
name. - Filter by age range. - Filter by city. - Filter by status. -
Sort by request date. - Bulk actions only if carefully permissioned and
audited. - Export requests where permitted.

### Age eligibility

-   Organiser may define minimum/maximum age when creating a Yatra.
-   System flags users outside eligibility.
-   Organiser can approve/reject according to published criteria.
-   Do not silently hide a user's age or miscalculate it.
-   Clearly show eligibility criteria to traveller before they express
    interest.

## 5.5 Payments and seat management

Display: - Capacity. - Interested count. - Approved count. - Confirmed
paid count. - Remaining seats. - Amount collected. - Transaction status
breakdown.

Actions: - View transactions. - View payment reference. - View booking
receipt. - View refund state. - Export payment report. - View seat
allocation event history.

Organiser must not be able to manually mark a payment successful without
an auditable admin/payment reconciliation process. Payment confirmation
comes from verified provider events or an explicitly designed
offline-payment workflow with admin audit.

## 5.6 Confirmed participant management

Only confirmed bookings appear in the confirmed participant list by
default.

Show: - Booking ID. - Traveller name. - Age where relevant. - City. -
Contact details needed for trip operations. - Emergency contact if
collected. - Payment status. - Group membership status.

Actions: - Search/filter participants. - Export CSV/XLSX. - View
participant details. - Record internal notes. - Manage cancellation
requests. - See whether traveller has been added to group.

Protect exports and log downloads where appropriate.

## 5.7 Yatra group management

-   Create/activate a group for a specific Yatra.
-   Select confirmed participants and add them manually.
-   Do not auto-add every paid user.
-   Remove participants when appropriate.
-   Send group announcements.
-   Share documents, images, pickup instructions, itinerary updates.
-   Pin important messages.
-   Close/archive group.
-   View group membership audit history.

No direct messaging between travellers outside a group.

## 5.8 Post-Yatra photo management

This is a core requirement and powers the Home page's Explore Yatra Photos section and organiser profiles.

- Organiser can upload photos only after the Yatra is marked completed.
- Maximum **10 photos per Yatra**.
- Show count, e.g. `6/10 photos uploaded`.
- Allow upload, preview, reorder, caption (optional), and delete/replace before publishing.
- Validate file type, file size, dimensions, and upload errors.
- High-resolution originals may be uploaded, but the platform must process them into optimized delivery variants (see Section 8.7).
- Publish only approved gallery records.
- Admin can hide/remove inappropriate images.
- Once published, photos appear:
  1. In the organiser's public profile under the relevant Yatra.
  2. In the Home page's Explore Yatra Photos section.
- Each gallery/photo must show organiser identity and associated Yatra.
- Do not add likes, comments, shares, saves, or engagement counts.
- Do not allow traveller uploads in Phase 1.

## 5.9 Organiser profile

Organiser can manage: - Display name. - Profile photo/logo. -
Description. - Instagram URL. - Public website or other approved public
link (optional). - Public city/location. - Other public profile fields
approved by admin.

Organiser can view: - Average rating. - Review count. - Completed
Yatras. - Published photo galleries. - Upcoming Yatras.

Admin controls verification status. Organiser cannot self-verify.

## 5.10 Organiser notifications

-   New interest request.
-   Request activity.
-   Successful booking/payment.
-   Capacity reached.
-   Cancellation/refund request.
-   New review.
-   New group message.
-   Admin notice.
-   Yatra moderation decision.

------------------------------------------------------------------------

# 6. Admin dashboard --- detailed requirements

## 6.1 Admin authentication

-   Admin accounts are provisioned securely; no public admin
    registration.
-   Enforce strong authentication and MFA if supported.
-   Log privileged actions.
-   Apply least-privilege roles.

## 6.2 Admin overview

Display: - Total travellers. - Active travellers. - Total organisers. -
Verified organisers. - Active/upcoming/completed Yatras. - Total
interest requests. - Confirmed bookings. - Gross payment volume. -
Platform fees/revenue where configured. - Refunds/cancellations. -
Reported content/complaints.

## 6.3 Organiser account management

Admin can: - Create organiser account. - Edit organiser profile. -
Verify identity/organisation as required. -
Activate/deactivate/suspend. - Revoke verification. - Send/reset
invitation. - View organiser's Yatras. - View reviews and photo posts. -
View account activity and complaints.

Required account details should be configurable and limited to what the
platform needs. Store verification documents securely and restrict
access.

## 6.4 Traveller management

Admin can: - Search by name/mobile. - Filter by city. - View profile
completion state. - View account status. - Suspend/block accounts. -
Handle support/complaints. - Review relevant booking history.

Sensitive profile fields must be access-controlled. Do not display
occupation details or DOB broadly to admin support staff unless needed
for a legitimate task.

## 6.5 Yatra moderation

Admin can: - View all Yatras. - Review first Yatras from new organisers
if moderation is enabled. - Approve/reject/unpublish listings. - Review
reported listings. - Suspend or cancel listings in exceptional
circumstances. - View capacity and booking counts. - View change
history.

## 6.6 Content moderation

Admin can: - Review organiser photo galleries. - Hide/remove
inappropriate photos. - Review reported organiser profiles. - Review
reported reviews. - Record moderation reason and action. - Reinstate
content if appropriate.

## 6.7 Payments and refunds

Admin can: - View payment transactions. - View provider references and
webhook state. - Track refunds. - Reconcile exceptions. - View
organiser-wise transaction summaries. - Export financial reports. - View
platform fees and payout status if the platform handles settlements.

Never store card details or payment credentials. Use the payment
provider's hosted/secure components.

## 6.8 Platform configuration

Manage: - Cities. - Destinations. - Occupation categories. -
Notification templates. - Terms and privacy policy versions. - Platform
fees. - Support details. - Feature flags. - Moderation settings.

------------------------------------------------------------------------

# 7. Data model --- recommended entities

Inspect the existing repository and adapt naming conventions, but
preserve the following relationships and business concepts.

## 7.1 Core tables

### `profiles`

-   `id` (same identity ID as auth user)
-   `role` (`traveller`, `organiser`, `admin`, `super_admin`)
-   `full_name`
-   `mobile_number`
-   `email` nullable
-   `date_of_birth`
-   `home_city_id`
-   `profile_photo_url` nullable
-   `occupation_category` nullable/required after profile completion
-   `occupation_detail` nullable
-   `profile_completed_at`
-   `account_status`
-   `created_at`
-   `updated_at`

### `cities`

-   `id`
-   `name`
-   `state`
-   `country`
-   `normalized_name`
-   `is_active`

### `destinations`

-   `id`
-   `name`
-   `city_id` nullable
-   `state`
-   `country`
-   `description` nullable
-   `is_active`

### `organisers`

-   `id`
-   `profile_id` (auth/profile identity)
-   `display_name`
-   `description`
-   `logo_url`
-   `instagram_url` nullable
-   `public_city_id` nullable
-   `is_verified`
-   `status`
-   `created_by_admin_id`
-   `created_at`
-   `updated_at`

### `yatras`

-   `id`
-   `organiser_id`
-   `title`
-   `description`
-   `starting_city_id`
-   `destination_id`
-   `departure_at`
-   `return_at`
-   `capacity`
-   `price_amount`
-   `currency`
-   `cover_image_url`
-   `transport_details`
-   `accommodation_details`
-   `food_details`
-   `inclusions`
-   `exclusions`
-   `min_age` nullable
-   `max_age` nullable
-   `cancellation_policy`
-   `status` (`draft`, `pending_review`, `published`,
    `registration_closed`, `sold_out`, `cancelled`, `completed`)
-   `published_at`
-   `completed_at`
-   `created_at`
-   `updated_at`

### `yatra_itinerary_days`

-   `id`
-   `yatra_id`
-   `day_number`
-   `title`
-   `description`
-   `date` nullable
-   `sort_order`

### `interest_requests`

-   `id`
-   `yatra_id`
-   `traveller_id`
-   `status`
-   `request_message` nullable
-   `rejection_reason` nullable
-   `reviewed_by_organiser_id` nullable
-   `reviewed_at` nullable
-   `created_at`
-   `updated_at`
-   Unique active request constraint for traveller + Yatra, implemented
    safely.

### `bookings`

-   `id`
-   `booking_reference` unique
-   `yatra_id`
-   `traveller_id`
-   `interest_request_id`
-   `status`
-   `amount_due`
-   `amount_paid`
-   `currency`
-   `confirmed_at` nullable
-   `cancelled_at` nullable
-   `created_at`
-   `updated_at`

### `payments`

-   `id`
-   `booking_id`
-   `provider`
-   `provider_order_id`
-   `provider_payment_id` nullable
-   `idempotency_key`
-   `amount`
-   `currency`
-   `status`
-   `verified_at` nullable
-   `failure_reason` nullable
-   `created_at`
-   `updated_at`

### `refunds`

-   `id`
-   `payment_id`
-   `provider_refund_id` nullable
-   `amount`
-   `status`
-   `reason`
-   `created_at`
-   `updated_at`

### `yatra_groups`

-   `id`
-   `yatra_id` unique
-   `organiser_id`
-   `status` (`inactive`, `active`, `archived`)
-   `created_at`
-   `updated_at`

### `yatra_group_members`

-   `id`
-   `group_id`
-   `traveller_id`
-   `added_by_organiser_id`
-   `added_at`
-   `removed_at` nullable
-   `status`
-   Unique active membership per group/traveller.

### `group_messages`

-   `id`
-   `group_id`
-   `sender_profile_id`
-   `message_type` (`text`, `image`, `file`, `announcement`)
-   `body` nullable
-   `media_url` nullable
-   `created_at`
-   `edited_at` nullable
-   `deleted_at` nullable

### `notifications`

-   `id`
-   `recipient_profile_id`
-   `type`
-   `title`
-   `body`
-   `data` JSON
-   `read_at` nullable
-   `created_at`

### `organiser_yatra_galleries`

-   `id`
-   `yatra_id`
-   `organiser_id`
-   `caption` nullable
-   `status` (`draft`, `published`, `hidden`)
-   `published_at` nullable
-   `created_at`
-   `updated_at`

### `organiser_yatra_photos`

-   `id`
-   `gallery_id`
-   `storage_path`
-   `thumbnail_path` nullable
-   `caption` nullable
-   `sort_order`
-   `created_at`

Enforce maximum 10 photos per Yatra on the server/database transaction,
not only in the UI.

### `organiser_reviews`

-   `id`
-   `organiser_id`
-   `yatra_id`
-   `traveller_id`
-   `booking_id`
-   `rating` (1--5)
-   `review_text` nullable
-   `status` (`published`, `hidden`, `reported`)
-   `created_at`
-   `updated_at`

Enforce one eligible review per booking/Yatra.

### `admin_audit_logs`

-   `id`
-   `admin_profile_id`
-   `action`
-   `entity_type`
-   `entity_id`
-   `metadata` JSON with no secrets
-   `created_at`

### Optional support tables

-   `user_notification_preferences`
-   `reports`
-   `support_tickets`
-   `organiser_invites`
-   `yatra_registration_answers`
-   `yatra_registration_questions`
-   `payment_webhook_events`
-   `user_device_tokens`

## 7.2 Data modelling rules

-   Use foreign keys and indexes for lookup/filter columns.
-   Use canonical city/destination IDs.
-   Store money as integer minor units (e.g. paise) or a safe decimal
    type; never use floating point for money.
-   Store timestamps in UTC and display in the appropriate local
    timezone.
-   Store DOB as a date, not timestamp.
-   Use soft deletion/status where auditability matters.
-   Keep payment provider events immutable where possible.
-   Never expose private storage paths or service-role credentials.
-   Use database constraints for capacity and uniqueness wherever
    possible.
-   Calculate aggregate ratings from eligible published reviews or
    maintain a safely refreshed aggregate.

------------------------------------------------------------------------

# 8. Recommended architecture and technology

First inspect the current project and preserve its stack. If starting
from an empty repository, use this recommended architecture:

## 8.1 Unified Mobile Application (Traveller, Organiser, and Admin)

JainVerse is a single mobile application with three role-based interfaces: Traveller, Organiser and Admin. All three are accessed through the same iOS/Android application. There are no separate web dashboards for Admin or Organiser.

-   React Native with Expo and TypeScript (`apps/mobile`).
-   Expo Router role-based route groups:
    - `apps/mobile/app/user/` — Traveller Mobile App
    - `apps/mobile/app/organiser/` — Organiser Mobile App
    - `apps/mobile/app/admin/` — Admin Mobile App
-   Shared domain helpers and types in `packages/shared`.
-   Mobile-first reusable component system in `apps/mobile/src/components`.
-   Push notifications through Expo Notifications (`apps/mobile/src/services/push.ts`).

## 8.3 Backend

-   Supabase/PostgreSQL as a suitable default.
-   Supabase Auth or a secure OTP provider integration.
-   Supabase Storage or equivalent for organiser images and documents.
-   Row Level Security (RLS) for database access.
-   Server-side functions/API routes for privileged operations.
-   Realtime subscriptions for seat counts, booking state, and chat
    where appropriate.

## 8.4 Payments

-   Provider abstraction.
-   Select and configure an India-supported provider (e.g. Razorpay,
    subject to account approval and marketplace/payment flow
    requirements).
-   Webhook signature verification.
-   Idempotent payment processing.
-   Server-side booking confirmation and refund handling.

## 8.5 Notifications

-   Push notifications for mobile.
-   In-app notification inbox.
-   Optional SMS/email/WhatsApp transactional notifications only after
    provider and consent decisions.
-   Separate transactional and promotional categories.

## 8.6 Observability

-   Structured server logs without secrets/OTP/payment credentials.
-   Error monitoring.
-   Audit logs for admin and organiser-sensitive actions.
-   Basic product analytics using privacy-conscious event collection.

------------------------------------------------------------------------


## 8.7 Image storage, processing, and fast delivery

The app must feel fast even when organisers upload high-resolution images. Do not render uploaded originals directly in feed cards or lists.

### Approved storage-bucket decision

First inspect the existing Supabase Storage buckets, especially `yatra-media`.

- **Preferred default:** Reuse the existing `yatra-media` bucket for Yatra cover images and organiser Yatra galleries if its current access policies safely support the required access rules and path ownership.
- Do not create another bucket merely for naming preference.
- Create a dedicated gallery bucket only if the existing bucket's policies, retention, or access requirements cannot be safely separated. If a new bucket is needed, document the reason.
- Profile photos may use an existing profile/avatar bucket if present; otherwise use a clearly separated profile-media bucket with appropriate access rules.
- Keep originals private or in a controlled source path where practical; serve processed derivatives for published content.

### Upload and processing pipeline

1. Accept high-resolution uploads within documented file-size and dimension limits.
2. Validate MIME type from file content, not only filename extension.
3. Upload the original to a controlled storage path.
4. Trigger asynchronous image processing; do not make the user wait for every variant to finish before acknowledging upload.
5. Generate responsive variants, for example:
   - `thumbnail` for avatars and compact photo strips.
   - `card` for Home/Search cards.
   - `medium` for gallery previews.
   - `large` for full-screen viewing.
6. Prefer WebP or AVIF where supported, with a compatible fallback.
7. Preserve aspect ratio and use sensible quality settings. Do not upscale small images.
8. Strip unnecessary EXIF metadata, especially GPS/location metadata.
9. Store variant paths and dimensions in the database or structured metadata.
10. Track processing state (`queued`, `processing`, `ready`, `failed`) and retry transient failures safely.
11. Use CDN/cache headers for immutable processed assets.
12. Use placeholders/blur previews while full images load.

### Performance requirements

- Home photo strip uses thumbnail variants, never originals.
- Home Yatra cards and Search result cards use card-sized variants.
- Organiser profile galleries lazy-load medium/large variants.
- Load full-resolution images only when the user opens the image viewer.
- Use pagination and lazy loading; never fetch every image at once.
- Reserve image aspect-ratio space to prevent layout shifts.
- Cache images and prefetch only the next likely image(s).
- Do not block navigation on image processing.
- Handle failed image loads with a placeholder and retry.
- Measure image load time, payload size, and feed render performance on mid-range Android devices and slower mobile networks.

### Processing implementation

Inspect existing Edge Functions, storage triggers, and infrastructure before adding anything. Do not run CPU-heavy image conversion synchronously in a request handler if it risks timeouts. Use a suitable image transformation service, Supabase image transformations if enabled for the project, or a background worker/queue. Keep the processing interface provider-agnostic so the implementation can evolve without changing the app's data model.

# 9. Security, privacy, and compliance requirements

1.  Enforce role and ownership checks on every protected server action.
2.  Enable and test RLS on every user-facing table.
3.  A traveller can access their own profile, requests, bookings,
    payments, receipts, and group messages only where they are an active
    member.
4.  An organiser can access only their own Yatras, requests,
    participants, payments summaries, galleries, and groups.
5.  Admin access must be explicit and audited.
6.  Never expose DOB publicly. Organisers see calculated age for Yatra eligibility, not full DOB by default. Public traveller profiles may show display name, profile photo, home city, occupation category, and occupation detail. Never expose traveller mobile number or email to other travellers or public profiles. Only the organiser responsible for a Yatra may see contact details of users who submitted an interest request for that organiser's Yatra, for legitimate trip administration; enforce this on the server and audit access. Admin access is privileged and audited.
7.  Organisers see calculated age for eligibility, not full DOB by
    default.
8.  Occupation detail is private profile information; do not expose
    publicly or to organisers unless the traveller has explicitly
    consented and there is a defined product need.
9.  Do not expose traveller mobile numbers to other group members by
    default.
10. Validate and sanitize all user-generated text.
11. Restrict uploads by type, size, and ownership; scan/process files
    where appropriate.
12. Protect against OTP abuse, brute force, account enumeration, CSRF,
    XSS, injection, and insecure direct object references.
13. Verify payment webhooks and use idempotency.
14. Keep audit records for approvals, rejections, booking state changes,
    refunds, organiser changes, group membership, and moderation.
15. Publish privacy policy, terms, cancellation/refund policy, and data
    retention/deletion processes before launch.
16. Collect only data needed for Phase 1 and explain why it is
    collected.
17. Do not use traveller profile information for future matching or
    marketing without appropriate consent and a future product/privacy
    review.

------------------------------------------------------------------------

# 10. UX and content standards

## 10.1 General UX

-   Mobile-first traveller experience.
-   Clear labels and plain language.
-   Avoid crowded screens.
-   Use consistent purple primary actions.
-   Use gold only as a restrained accent.
-   Every list must have loading, empty, error, and populated states.
-   Every form must have validation and clear error messages.
-   Destructive actions require confirmation.
-   Use skeletons for image/feed loading.
-   Make seat availability and booking status unambiguous.

## 10.2 Important wording

Use: - "I'm Interested" for the initial request. - "Request submitted"
after request creation. - "Approved --- payment can be made" after
organiser approval. - "Booking confirmed" only after verified payment
and seat allocation. - "Waitlisted" when the capacity is full and the
user is queued. - "Added to Yatra group" only after organiser adds the
traveller.

Do not use "Booked" for an interested or merely approved user.

## 10.3 Home feed wording

The Home page is for organiser Yatra memories. Do not label it as a
social feed with engagement. It is a read-only photo discovery feed.

------------------------------------------------------------------------

# 11. Core workflows and acceptance criteria

## 11.1 Traveller registration

-   A new traveller can sign up with verified mobile OTP.
-   Required profile fields are validated.
-   Email remains optional.
-   DOB, home city, occupation category, and occupation detail can be
    edited later.
-   User cannot gain organiser/admin role by modifying client state.

## 11.2 Home feed

-   Shows published galleries from organisers.
-   Shows only completed Yatra memories.
-   Shows newest posts first.
-   Shows organiser identity and associated Yatra.
-   Tapping organiser opens public organiser profile.
-   No likes/comments/shares or counts exist in UI or API.
-   Each gallery contains no more than 10 photos.
-   Hidden/draft posts do not appear.

## 11.3 Search

-   Defaults "From" to user's home city.
-   Shows upcoming published Yatras from that city.
-   Search supports From, To, organiser, date, price, and additional
    filters.
-   Filters can be combined and cleared.
-   Sold-out/cancelled/unpublished states are correctly represented.

## 11.4 Interest and approval

-   Traveller can submit one active request for a Yatra.
-   Organiser sees the request in their own dashboard.
-   Organiser sees calculated age and city.
-   Organiser can approve or reject.
-   Traveller sees status and receives notification.
-   Approval does not allocate a seat.

## 11.5 Payment and seat allocation

-   Only approved users can initiate payment.
-   Server verifies payment.
-   Capacity is enforced atomically.
-   No fixed 30-minute approval/payment timer exists.
-   First valid successful payments up to capacity are confirmed.
-   Duplicate webhooks do not create duplicate bookings.
-   If capacity is full, additional payments are blocked or refunded.
-   Seat count updates correctly.
-   Receipt is available after confirmation.

## 11.6 Chat

-   No direct messaging feature exists.
-   Payment alone does not add a traveller to group.
-   Organiser can add only confirmed participants to their own Yatra
    group.
-   Only active group members can read/send group messages.
-   Organiser can remove members and archive group.
-   Users cannot access other Yatra groups.

## 11.7 Reviews

-   Only eligible completed-Yatra travellers can review.
-   One review per eligible booking.
-   Rating must be 1--5.
-   Organiser aggregate rating updates.
-   Admin moderation is available.

## 11.8 Organiser photos

-   Organiser can upload photos only for a completed Yatra.
-   Maximum 10 photos per Yatra is enforced server-side.
-   Published gallery appears on organiser profile and traveller Home
    feed.
-   Admin can hide/remove a gallery or photo.
-   No engagement controls appear.

## 11.9 Admin organiser creation

-   No organiser self-sign-up route exists.
-   Admin can create an organiser.
-   Organiser receives secure setup invitation.
-   Inactive/suspended organiser cannot publish/manage Yatras.
-   All privileged actions are audited.

------------------------------------------------------------------------

# 12. Testing strategy

Implement tests for: - OTP/auth flows (mock provider in automated
tests). - Role/permission enforcement. - RLS policies. - Profile
validation and occupation fields. - Feed visibility and no-engagement
rule. - Search filters and city defaults. - Duplicate interest
prevention. - Age calculation and eligibility. - Approval/rejection. -
Capacity race conditions. - Payment webhook verification and
idempotency. - Excess-payment refund path. - Group membership
permissions. - No direct messaging route. - Review eligibility and
duplicate review prevention. - Maximum 10 photos enforcement. -
Admin-only organiser creation. - Organiser data isolation.

Use unit tests for domain logic, integration tests for database/API
workflows, and end-to-end tests for critical traveller and organiser
journeys.

For seat allocation, add a concurrency test that attempts to confirm
more bookings than the Yatra capacity and proves that confirmed bookings
never exceed capacity.

------------------------------------------------------------------------

# 13. Implementation roadmap

Build in the following order. Do not start with all modules
simultaneously.

## Milestone 0 --- Repository and foundation

-   Inspect existing project.
-   Confirm framework and package manager.
-   Set up environment configuration.
-   Set up lint, typecheck, formatting, and test commands.
-   Establish design tokens and shared components.
-   Set up database migrations and local development instructions.

## Milestone 1 --- Authentication, roles, and profiles

-   Traveller OTP registration/login.
-   Traveller profile.
-   DOB, city, occupation category/detail.
-   Admin authentication.
-   Admin-created organiser invitation and setup.
-   Role-based access control and RLS.

## Milestone 2 --- Organiser and Yatra management

-   Organiser profile.
-   Create/edit/publish Yatra.
-   Itinerary.
-   Cities/destinations.
-   Admin moderation.

## Milestone 3 --- Traveller discovery

-   Home read-only organiser photo feed.
-   Organiser public profile.
-   Organiser gallery.
-   Search page with default home city and filters.
-   Yatra details page.

## Milestone 4 --- Interest, approval, booking, and payments

-   Interest request.
-   Organiser request management.
-   Approval/rejection.
-   Payment provider integration.
-   Atomic seat allocation.
-   Receipts.
-   Waitlist and refund handling.

## Milestone 5 --- Yatra groups and notifications

-   Organiser-controlled group creation/activation.
-   Manual addition of confirmed travellers.
-   Group messaging.
-   Announcements.
-   In-app and push notifications.
-   No direct messages.

## Milestone 6 --- Completion, photos, and reviews

-   Mark Yatra completed.
-   Upload up to 10 photos.
-   Publish organiser gallery.
-   Home feed integration.
-   Traveller reviews.
-   Organiser rating aggregation.

## Milestone 7 --- Admin operations and launch hardening

-   User/organiser/Yatra management.
-   Payment/refund monitoring.
-   Content moderation.
-   Audit logs.
-   Security review.
-   End-to-end testing.
-   Production deployment and operational documentation.

At the end of each milestone: - Run lint. - Run typecheck. - Run
tests. - Run production build. - Summarise files changed and remaining
issues.

------------------------------------------------------------------------

# 14. Required project documentation and deliverables

Maintain: - `README.md` --- project overview, setup, scripts,
deployment. - `.env.example` --- variable names only, no secrets. -
`CLAUDE.md` --- this instruction document. - `docs/PRODUCT.md` ---
product scope and user journeys. - `docs/ARCHITECTURE.md` --- system
architecture and decisions. - `docs/DATABASE.md` --- schema and
relationships. - `docs/SECURITY.md` --- roles, RLS, privacy, threat
assumptions. - `docs/PAYMENTS.md` --- payment lifecycle, webhook, seat
allocation, refunds. - `docs/OPERATIONS.md` --- organiser onboarding,
moderation, support, incidents. - Database migrations. - Automated
tests.

Do not claim a feature is complete if it is only represented by a static
UI.

------------------------------------------------------------------------

# 15. Final product definition

JainVerse Phase 1 is a Jain Yatra discovery and management platform.

### Traveller experience

Register → complete structured profile → view organiser Yatra memories →
search Yatras → view organiser and Yatra details → express interest →
wait for organiser approval → pay → receive confirmed booking →
organiser adds traveller to the Yatra group → participate in trip
communication → complete Yatra → review organiser.

### Organiser experience

Receive admin-created account → manage profile → create/publish Yatra →
review interested travellers → approve/reject → monitor payments and
seat capacity → manage confirmed participants → add selected confirmed
travellers to group → communicate trip details → complete Yatra → upload
up to 10 photos → receive reviews.

### Admin experience

Create and verify organisers → manage users and organisers → moderate
Yatras and photos → oversee payments/refunds → manage reports and
platform configuration.

**The core promise:** JainVerse makes it easier for travellers to
discover trusted Jain Yatras and gives organisers one place to manage
the journey from publication to completed trip.

---

# 16. Latest approved product decisions (authoritative)

These decisions were confirmed after the initial specification. If any earlier paragraph conflicts with this section, follow this section and the corresponding updated sections above.

1. **Role naming:** Database role is `traveller`, not `user`. Migrate existing accounts and every dependent policy/function/route safely.
2. **Final Home page:** Match the supplied final wireframe. Home includes greeting/city/notifications, Explore Jain Yatras banner, Upcoming Yatras from the traveller's home city, Explore Yatra Photos, and Popular Organisers. It is not a photo-only feed.
3. **Final Search page:** Search panel has From, To, Date Range, Price Range, optional Organiser Name, Search Yatras and Filters. Below it, show Upcoming Yatras from the home city by default.
4. **Occupation visibility:** Occupation category and occupation detail are visible on public traveller profiles to other signed-in users. Future matching/community products are not part of Phase 1.
5. **Contact privacy:** Other travellers cannot see a user's mobile number or email. The organiser of a Yatra can see contact details only for users who expressed interest in that organiser's Yatra. Admin access is restricted and audited.
6. **Organiser publishing:** Active organisers publish Yatras directly. There is no first-three-Yatras or other mandatory pre-publication approval gate. Admin can moderate/unpublish after publication.
7. **Profile completion:** Profile photo is mandatory. A traveller must have full name, verified mobile, DOB, home city, profile photo, occupation category, and applicable occupation detail saved before using “I'm Interested”. Browsing/searching remains available before completion.
8. **Image performance:** High-quality uploads are processed into optimized responsive variants asynchronously. Serve thumbnails/cards for feed and list views; load large variants only in full-screen viewing.
9. **Storage bucket:** Inspect existing Supabase buckets. Reuse `yatra-media` if its access policies safely support Yatra cover and gallery images. Create a separate bucket only if the existing bucket cannot meet access/security needs; document the reason. Do not ask the product owner to choose before inspecting.
10. **Existing engineering foundation:** Preserve existing auth, Supabase client, SessionProvider, role routing, migrations, RLS, PostgreSQL functions (including `allocate_seat`), Edge Functions, UI system and existing screens. Inspect first and implement only verified gaps. If gallery tables are still missing, create them in Migration 005 or the next unused migration number, without duplicating existing schema.
11. **Single mobile application for all three roles:** JainVerse is a single mobile application with three role-based interfaces: Traveller, Organiser and Admin. All three are accessed through the same iOS/Android application. There are no separate web dashboards for Admin or Organiser.
12. **Traveller bottom navigation:** Traveller mobile bottom navigation has exactly four tabs (`Home`, `Search`, `Chats`, `Profile`). Notifications are accessed via the Home header bell icon.


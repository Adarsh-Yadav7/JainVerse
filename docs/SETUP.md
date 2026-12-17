# Jain Yatra setup

One Expo app. Supabase is the only backend. The linked project ref is `foggmrkwkqjziqxrrbtv`.

## 1. Environment

This repo’s gitignored `.env` already points at project `foggmrkwkqjziqxrrbtv` and includes the anon key and service role key. Do not commit `.env`.

Optional later:

- `FIREBASE_PROJECT_ID` (Edge Function secret) + `EXPO_PUBLIC_FIREBASE_API_KEY` and `EXPO_PUBLIC_FIREBASE_PROJECT_ID` (plus `EXPO_PUBLIC_FIREBASE_ENABLED=true`) in `.env` to enable live Firebase Phone OTP for travellers in Expo Go or native builds.
- `FCM_SERVER_KEY` for push. In-app notifications work without it.

## 2. Database

Migrations are already applied on project `foggmrkwkqjziqxrrbtv`, and the CLI is linked. To reapply later:

```powershell
npm install
npm run db:apply
```

That applies `supabase/migrations` in order. It does not print secrets.

Edge Functions `dev-phone-signin`, `firebase-phone-signin`, `create-organiser`, and `send-notification` are deployed. To redeploy after you change them:

```powershell
npx supabase login
npx supabase link --project-ref foggmrkwkqjziqxrrbtv
npx supabase db push
npx supabase functions deploy dev-phone-signin
npx supabase functions deploy firebase-phone-signin
npx supabase functions deploy create-organiser
npx supabase functions deploy send-notification
```

Until Firebase is configured, phone login uses the dev OTP controlled by `platform_settings.allow_dev_otp`. The seeded code is `123456`. Turn `allow_dev_otp` off before a public release. Admin → Settings in the app can do that.

## 3. First admin

In the Supabase dashboard, Authentication → Users → Add user with email and password.

Then run `supabase/scripts/promote-admin.sql` in the SQL editor after replacing the email.

Organisers cannot sign themselves up. The admin creates them in the app (this calls the `create-organiser` function).

## 4. Run the app

```powershell
npm run mobile
```

Open the project in Expo Go or an emulator. User, organiser, and admin are three modes of this same app.

## 5. Payments

Phase 1 confirms seats when a user taps “I have paid” after scanning the organiser UPI QR. Seat allocation is atomic in Postgres. Approval is not a seat. If the yatra is full, the user becomes waitlisted and no booking is created. The `payments.provider` column stays `qr` so a later Razorpay webhook can call `allocate_seat` without changing the booking rules.

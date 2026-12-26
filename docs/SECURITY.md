# JainVerse Security & Access Control

## Roles & Provisioning

- **Roles:** `traveller`, `organiser`, `admin`.
- **No self-service organiser or admin signup:** Travellers self-register via OTP (`dev-phone-signin` in dev, `firebase-phone-signin` in production). Organiser accounts are created exclusively by an authenticated Admin via `create-organiser`, which provisions the account with an admin-supplied temporary password (never returned or logged) and logs `organiser_invites` + `audit_logs`. Organisers update their password by requesting a recovery link (`jainyatra://set-password`) sent to their registered email address.
- **Column-level privacy on `organisers`:** Sensitive columns (`email`, `mobile`, `upi_id`, `upi_qr_path`, `admin_notes`, `blocked_reason`) are not granted to general `authenticated` `SELECT`; they are accessed only through authorized `SECURITY DEFINER` RPCs (`get_my_organiser`, `get_payment_instructions`, `admin_list_organisers`, `admin_get_organiser_detail`).

## Backend Authorization & RLS

- Every user-facing table has Row Level Security enabled (`003_rls.sql`, `005_phase1_gaps.sql`).
- Every Admin RPC checks `public.is_admin()` (`role = 'admin' AND is_active AND account_status = 'active'`) and has `EXECUTE` revoked from `public` and `anon`.
- Blocked or suspended accounts are enforced at multiple layers:
  1. **Phone OTP Edge Functions (`dev-phone-signin`, `firebase-phone-signin`):** Reject login with `403 ACCOUNT_BLOCKED` when `is_active = false` or `account_status <> 'active'`.
  2. **Postgres Helpers & RLS:** `is_active_account()`, `is_admin()`, `my_organiser_id()`, and `is_chat_member()` all require `is_active = true` and `account_status = 'active'` (and `organisers.account_status = 'active'` for organisers). Blocked users cannot create/publish/manage Yatras, insert `chat_messages`, confirm payments, submit interest, submit reviews, or submit complaints.
  3. **Client Session Guard (`SessionProvider.tsx`):** Automatically signs out sessions whose profile or organiser record is inactive/blocked and listens for profile updates.

## Moderation & Audit Trail

- **Required reasons:** Blocking an organiser or traveller, hiding or cancelling a Yatra, hiding a gallery or photo, removing a review, resolving/dismissing a complaint, and initiating a refund all enforce non-empty reasons in Postgres.
- **Hidden Yatra protection:** `publish_yatra` rejects organiser attempts to republish a Yatra with `is_hidden = true`; only an Admin can republish via `admin_moderate_yatra`.
- **Review history preservation:** `admin_remove_review` sets `reviews.status = 'hidden'` with `removed_reason`, `moderated_by`, and `moderated_at` instead of deleting the row.
- **Immutable Audit Logs:** `audit_logs` permits `SELECT` for `is_admin()` only and has no `UPDATE` or `DELETE` policies for authenticated clients.


# JainVerse Database Documentation

PostgreSQL on Supabase is the single backend database. Schema changes are managed exclusively via ordered migrations in [supabase/migrations](../supabase/migrations).

## Migration History

1. `001_schema.sql`: Core enums (`app_role`, `interest_status`, `payment_status`, `yatra_status`) and core tables (`profiles`, `cities`, `destinations`, `categories`, `user_profiles`, `organisers`, `platform_settings`, `yatras`, `yatra_days`, `yatra_images`, `interest_requests`, `payments`, `bookings`, `chat_threads`, `chat_members`, `chat_messages`, `chat_reports`, `notifications`, `notification_jobs`, `device_tokens`, `reviews`, `complaints`, `audit_logs`).
2. `002_functions.sql`: Role/membership helpers, `allocate_seat`, `confirm_qr_payment`, interest/waitlist/cancellation RPCs, `yatra_cards` view, and initial organiser/admin RPCs.
3. `003_rls.sql`: Enables Row Level Security across all tables, defines storage buckets (`yatra-media`, `organiser-docs`, `chat-files`), and adds `interest_requests`, `bookings`, `chat_messages`, and `notifications` to `supabase_realtime`.
4. `004_seed.sql`: Seeds `platform_settings` (`allow_dev_otp = true`, dev code `123456`), initial cities, destinations, and categories.
5. `005_phase1_gaps.sql`: Renames `app_role` `user` → `traveller`, adds structured occupation fields & completion enforcement, removes first-three-Yatras approval gate (`publish_yatra` publishes directly), removes auto-add to `chat_members` in `allocate_seat`, adds `manage_yatra_group_member`, `organiser_invites`, `organiser_yatra_galleries`, `organiser_yatra_photos` (max 10 photos trigger), and `can_write_yatra_media` storage RLS helper.
6. `006_notifications_backend.sql`: Adds `mark_all_notifications_read`, `record_payment_failure`, `send_general_announcement`, and triggers for Yatra, chat announcement, and onboarding notifications.
7. `007_organiser_qr.sql`: Adds `upi_id` and `upi_qr_path` to `public.organisers` and updates `get_payment_instructions` fallback order (`yatra → organiser → platform_settings`).
8. `008_admin_panel_improvements.sql`:
   - Adds `blocked_reason`, `blocked_at`, `blocked_by` on `profiles` and `organisers`; expands `organisers.account_status` to `('active', 'suspended', 'blocked')`.
   - Adds `is_hidden`, `moderation_reason`, `cancellation_reason`, `moderated_by`, `moderated_at` on `yatras`.
   - Adds `refund_status`, `refund_reason`, `refund_initiated_at`, `refund_initiated_by`, `refund_reference` on `payments`.
   - Adds `'dismissed'` status + `admin_notes`, `resolved_by`, `resolved_at` on `complaints`.
   - Adds gallery moderation metadata (`organiser_yatra_galleries`) and per-photo hiding (`organiser_yatra_photos.is_hidden`, `hidden_reason`, `moderated_by`, `moderated_at`).
   - Adds soft-removal columns (`removed_reason`, `moderated_by`, `moderated_at`) on `reviews`.
   - Adds Admin RPCs: `admin_get_organiser_detail`, `admin_edit_organiser`, `admin_set_organiser_block`, `admin_get_traveller_detail`, `admin_set_user_block`, `admin_list_yatras`, `admin_get_yatra_detail`, `admin_moderate_yatra`, `admin_list_payments`, `admin_initiate_refund`, `admin_confirm_provider_refund`, `admin_list_complaints`, `admin_update_complaint`, `admin_moderate_gallery`, `admin_moderate_photo`, `admin_list_reviews`, `admin_remove_review`, `admin_restore_review`, `admin_list_audit_logs`.
9. `009_organiser_place_autocomplete.sql`:
   - Adds `provider`, `provider_place_id`, `formatted_address`, `latitude`, `longitude` on `public.cities` and `public.destinations` (plus `normalized_name` on `destinations`).
   - Replaces single-column `name` uniqueness with state-scoped uniqueness `(normalized_name, coalesce(lower(trim(state)), ''))` and `(provider, provider_place_id)`.
   - Adds `resolve_or_create_city` and `resolve_or_create_destination` `SECURITY DEFINER` RPCs for organiser/admin verified place resolution.
10. `010_organiser_group_chats.sql`:
   - Updates `allocate_seat` to automatically add confirmed, paid travellers into the Yatra's `chat_members` (`on conflict (thread_id, user_id) do nothing`) while keeping unpaid, interested, and waitlisted users excluded.
   - Adds `sync_chat_membership_on_booking_status` trigger so cancelled bookings automatically lose non-admin group chat access.
   - Backfills existing published/closed/completed Yatra groups and confirmed bookings, enables realtime on `chat_threads` and `chat_members`, and adds `list_organiser_group_chats()` RPC.
11. `011_publish_future_date_and_chat_guard.sql`: Enforces `departure_date >= current IST date` on Yatra publish and ensures owning organisers always have group chat membership/access.
12. `012_yatra_export_and_retention.sql`:
   - Enables `pg_cron` and `pg_net`; creates private `payment-proofs` and `yatra-exports` storage buckets with strict owner/organiser/admin RLS.
   - Adds `data_deletion_at` and `temp_data_deleted_at` on `public.yatras`, and payment proof/verification columns (`proof_path`, `transaction_reference`, `verification_status`, `verified_at`, `verified_by`, `verification_note`, `proof_deleted_at`) on `public.payments`.
   - Adds `yatra_retention_jobs`, `yatra_retention_notifications`, and `yatra_exports` tables with idempotent triggers setting `data_deletion_at = completed_at + interval '72 hours'`.
   - Schedules 10-minute advance notification checks (`completed_notice`, `reminder_24h`, `reminder_3h`, `deleted_notice`) and 15-minute retention deletion worker execution preserving bookings, financial payment records, reviews, and published galleries.
13. `013_fix_retention_audit_columns.sql`: Aligns `complete_yatra_data_deletion` and `fail_yatra_data_deletion` audit inserts with `audit_logs` (`entity_type`, `entity_id`, `payload`).
14. `014_traveller_reports.sql`:
   - Adds `public.traveller_reports` with statuses `('pending', 'reviewed', 'action_taken', 'dismissed')`, scoped uniqueness `(organiser_id, traveller_id, yatra_id) where status <> 'dismissed'` (preventing duplicate accidental reports while allowing independent reports from different organisers), and strict Admin + owning-organiser SELECT RLS.
   - Adds `submit_traveller_report` (organiser-only, non-auto-blocking), `admin_list_traveller_reports`, `admin_get_traveller_report_detail`, `admin_update_traveller_report_status`, and `admin_block_traveller_from_report` (calling `admin_set_user_block` and recording audit logs).

## Key Integrity & Business Rules Enforced in Postgres

- **Atomic Seat Allocation:** `allocate_seat` locks the target `yatras` row with `FOR UPDATE OF y` and prevents confirmed bookings from exceeding `total_seats`.
- **Two-Step Refunds:** `admin_initiate_refund` records `refund_status = 'initiated'` with a required reason without marking `payments.status = 'refunded'`. `admin_confirm_provider_refund` requires a confirmed provider reference before updating `payments.status` to `refunded` or `partially_refunded`.
- **Post-Yatra Galleries:** `enforce_gallery_rules` and `enforce_gallery_photo_rules` block uploads before Yatra completion / return date and enforce a strict 10-photo limit per Yatra.
- **Preservation on Block/Cancel:** Blocking an organiser or traveller or cancelling a Yatra preserves all existing `yatras`, `bookings`, `payments`, and `audit_logs` records.


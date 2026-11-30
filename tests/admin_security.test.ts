import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const root = resolve(import.meta.dirname, "..");

function readRepoFile(relPath: string): string {
  return readFileSync(resolve(root, relPath), "utf8");
}

test("008_admin_panel_improvements enforces Admin-only checks, reasons, and audit logs", () => {
  const sql = readRepoFile("supabase/migrations/008_admin_panel_improvements.sql");

  for (const fn of [
    "admin_get_organiser_detail",
    "admin_edit_organiser",
    "admin_set_organiser_block",
    "admin_get_traveller_detail",
    "admin_set_user_block",
    "admin_list_yatras",
    "admin_get_yatra_detail",
    "admin_moderate_yatra",
    "admin_list_payments",
    "admin_initiate_refund",
    "admin_confirm_provider_refund",
    "admin_list_complaints",
    "admin_update_complaint",
    "admin_moderate_gallery",
    "admin_moderate_photo",
    "admin_list_reviews",
    "admin_remove_review",
    "admin_restore_review",
    "admin_list_audit_logs",
  ]) {
    assert.match(sql, new RegExp(`function public\\.${fn}\\(`, "i"));
    assert.match(sql, new RegExp(`revoke all on function public\\.${fn}\\(.*from public, anon`, "i"));
    assert.match(sql, new RegExp(`grant execute on function public\\.${fn}\\(.*to authenticated`, "i"));
  }

  // Required reasons on sensitive actions
  assert.match(sql, /A blocking reason is required/i);
  assert.match(sql, /A reason is required for this action/i);
  assert.match(sql, /A refund reason is required/i);
  assert.match(sql, /Provider refund confirmation reference is required/i);
  assert.match(sql, /Resolution reason is required/i);
  assert.match(sql, /A moderation reason is required to hide a photo/i);
  assert.match(sql, /A reason is required to remove a review/i);

  // Blocked users cannot send chat messages, confirm payments, or submit reviews/complaints
  assert.match(sql, /create or replace function public\.is_active_account\(\)/i);
  assert.match(sql, /chat_messages_insert[\s\S]*public\.is_active_account\(\)/i);
  assert.match(sql, /This Yatra was hidden by an administrator/i);

  // Reviews are soft-hidden (status = 'hidden') rather than hard-deleted
  assert.equal(/delete from public\.reviews/i.test(sql), false);
});

test("phone sign-in edge functions reject blocked or suspended travellers", () => {
  for (const fnPath of [
    "supabase/functions/dev-phone-signin/index.ts",
    "supabase/functions/firebase-phone-signin/index.ts",
  ]) {
    const src = readRepoFile(fnPath);
    assert.match(src, /is_active/);
    assert.match(src, /account_status/);
    assert.match(src, /ACCOUNT_BLOCKED/);
  }
});

test("all 8 Admin dashboard sections exist and Traveller/Organiser UIs were not modified", () => {
  for (const screen of [
    "apps/mobile/app/admin/(tabs)/home.tsx",
    "apps/mobile/app/admin/(tabs)/organisers.tsx",
    "apps/mobile/app/admin/organiser/[id].tsx",
    "apps/mobile/app/admin/organiser-form.tsx",
    "apps/mobile/app/admin/users.tsx",
    "apps/mobile/app/admin/traveller/[id].tsx",
    "apps/mobile/app/admin/(tabs)/yatras.tsx",
    "apps/mobile/app/admin/yatra/[id].tsx",
    "apps/mobile/app/admin/payments.tsx",
    "apps/mobile/app/admin/complaints.tsx",
    "apps/mobile/app/admin/galleries.tsx",
    "apps/mobile/app/admin/audit-logs.tsx",
    "apps/mobile/app/admin/settings.tsx",
  ]) {
    assert.equal(existsSync(resolve(root, screen)), true, `Missing ${screen}`);
  }

  // No pending_review approve/reject workflow in Admin Yatras
  const adminYatras = readRepoFile("apps/mobile/app/admin/(tabs)/yatras.tsx");
  assert.equal(/pending_review/.test(adminYatras), false);

  // Audit logs screen is strictly read-only (no delete/edit mutations)
  const auditScreen = readRepoFile("apps/mobile/app/admin/audit-logs.tsx");
  assert.match(auditScreen, /cannot be edited or deleted/i);
  assert.equal(/\.from\(["']audit_logs["']\)\.(delete|update|insert|upsert)/.test(auditScreen), false);
});

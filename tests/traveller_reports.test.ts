import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const root = resolve(import.meta.dirname, "..");

function readRepoFile(relPath: string): string {
  return readFileSync(resolve(root, relPath), "utf8");
}

test("014_traveller_reports enforces statuses, duplicate prevention, RLS, and admin-only blocking", () => {
  const sql = readRepoFile("supabase/migrations/014_traveller_reports.sql");

  assert.match(sql, /check \(status in \('pending', 'reviewed', 'action_taken', 'dismissed'\)\)/);
  assert.match(sql, /idx_traveller_reports_unique_active[\s\S]*\(organiser_id, traveller_id, yatra_id\)/);
  assert.match(sql, /organiser_id = public\.my_organiser_id\(\)/);
  assert.match(sql, /revoke all on function public\.submit_traveller_report/i);
  assert.match(sql, /revoke all on function public\.admin_block_traveller_from_report/i);
  assert.match(sql, /perform public\.admin_set_user_block\(v_report\.traveller_id, p_blocked, v_reason\)/);
  // Submitting a report must never mutate profiles.is_active or account_status
  const submitFnStart = sql.indexOf("create or replace function public.submit_traveller_report");
  const submitFnEnd = sql.indexOf("create or replace function public.admin_list_traveller_reports");
  const submitFnBody = sql.slice(submitFnStart, submitFnEnd);
  assert.equal(/update public\.profiles/i.test(submitFnBody), false);
});

test("Organiser and Admin reporting/blocking UI routes exist and wire required actions", () => {
  for (const rel of [
    "apps/mobile/src/components/ReportTravellerModal.tsx",
    "apps/mobile/app/admin/reports.tsx",
    "apps/mobile/app/admin/report/[id].tsx",
  ]) {
    assert.equal(existsSync(resolve(root, rel)), true, `Missing ${rel}`);
  }

  const interests = readRepoFile("apps/mobile/app/organiser/interests/[yatraId].tsx");
  const participants = readRepoFile("apps/mobile/app/organiser/participants/[yatraId].tsx");
  assert.match(interests, /ReportTravellerModal/);
  assert.match(interests, /Report traveller/);
  assert.match(participants, /ReportTravellerModal/);
  assert.match(participants, /Report traveller/);

  const adminHome = readRepoFile("apps/mobile/app/admin/(tabs)/home.tsx");
  const adminMore = readRepoFile("apps/mobile/app/admin/(tabs)/more.tsx");
  assert.match(adminHome, /\/admin\/reports/);
  assert.match(adminMore, /\/admin\/reports/);

  const reportDetail = readRepoFile("apps/mobile/app/admin/report/[id].tsx");
  assert.match(reportDetail, /admin_block_traveller_from_report/);
  assert.match(reportDetail, /admin_update_traveller_report_status/);
  assert.match(reportDetail, /ReasonModal|AdminConfirmationDialog/);
});


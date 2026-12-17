import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import {
  canOrganiserEditYatra,
  canOrganiserManageInterests,
  computeEffectiveYatraStatus,
} from "../packages/shared/src/dates.ts";

const root = resolve(import.meta.dirname, "..");

function readRepoFile(relPath: string): string {
  return readFileSync(resolve(root, relPath), "utf8");
}

test("computeEffectiveYatraStatus handles Published -> Ongoing -> Completed calendar transitions", () => {
  const dep = "2026-12-20";
  const ret = "2026-12-25";

  // Day before departure -> remains published
  assert.equal(computeEffectiveYatraStatus("published", dep, ret, "2026-12-19"), "published");

  // Start day through return day -> ongoing
  assert.equal(computeEffectiveYatraStatus("published", dep, ret, "2026-12-20"), "ongoing");
  assert.equal(computeEffectiveYatraStatus("published", dep, ret, "2026-12-22"), "ongoing");
  assert.equal(computeEffectiveYatraStatus("published", dep, ret, "2026-12-25"), "ongoing");
  assert.equal(
    computeEffectiveYatraStatus("registration_closed", dep, ret, "2026-12-20"),
    "ongoing",
  );

  // Day after return date -> completed
  assert.equal(computeEffectiveYatraStatus("published", dep, ret, "2026-12-26"), "completed");
  assert.equal(computeEffectiveYatraStatus("ongoing", dep, ret, "2026-12-26"), "completed");

  // Single-day Yatra: ongoing on the day itself, completed the day after
  assert.equal(computeEffectiveYatraStatus("published", dep, dep, "2026-12-20"), "ongoing");
  assert.equal(computeEffectiveYatraStatus("published", dep, dep, "2026-12-21"), "completed");

  // Draft, pending_review, cancelled never auto-transition
  assert.equal(computeEffectiveYatraStatus("draft", dep, ret, "2026-12-26"), "draft");
  assert.equal(
    computeEffectiveYatraStatus("pending_review", dep, ret, "2026-12-26"),
    "pending_review",
  );
  assert.equal(computeEffectiveYatraStatus("cancelled", dep, ret, "2026-12-26"), "cancelled");
});

test("canOrganiserEditYatra and canOrganiserManageInterests lock on departure date", () => {
  const dep = "2026-12-20";
  const ret = "2026-12-25";

  // Editable & interest-manageable before departure date
  assert.equal(canOrganiserEditYatra("published", dep, ret, "2026-12-19"), true);
  assert.equal(canOrganiserManageInterests("published", dep, ret, "2026-12-19"), true);
  assert.equal(canOrganiserEditYatra("draft", dep, ret, "2026-12-22"), true);

  // Locked once Yatra reaches departure date (ongoing) or completes
  assert.equal(canOrganiserEditYatra("published", dep, ret, "2026-12-20"), false);
  assert.equal(canOrganiserEditYatra("ongoing", dep, ret, "2026-12-20"), false);
  assert.equal(canOrganiserEditYatra("completed", dep, ret, "2026-12-26"), false);

  assert.equal(canOrganiserManageInterests("published", dep, ret, "2026-12-20"), false);
  assert.equal(canOrganiserManageInterests("ongoing", dep, ret, "2026-12-21"), false);
  assert.equal(canOrganiserManageInterests("completed", dep, ret, "2026-12-26"), false);
});

test("organiser Yatra management removes manual complete/cancel and gates edit, interests, and photos", () => {
  const manageScreen = readRepoFile("apps/mobile/app/organiser/yatra/[id].tsx");
  assert.equal(/Mark completed/.test(manageScreen), false);
  assert.equal(/Cancel Yatra/.test(manageScreen), false);
  assert.match(manageScreen, /\{canEditYatra \?/);
  assert.match(manageScreen, /\{canManageInterests \?/);
  assert.match(manageScreen, /\{isCompleted \?/);

  const editScreen = readRepoFile("apps/mobile/app/organiser/yatra/edit.tsx");
  assert.match(editScreen, /canOrganiserEditYatra/);
  assert.match(editScreen, /isEditLocked/);

  const yatrasList = readRepoFile("apps/mobile/app/organiser/(tabs)/yatras.tsx");
  assert.match(yatrasList, /key:\s*"ongoing"/);
  assert.match(yatrasList, /computeEffectiveYatraStatus/);
});

test("018 & 019 migrations implement ongoing status, pg_cron auto lifecycle, edit lock, and organiser constraints", () => {
  const m018 = readRepoFile("supabase/migrations/018_add_ongoing_yatra_status.sql");
  assert.match(m018, /alter type public\.yatra_status add value if not exists 'ongoing'/i);

  const m019 = readRepoFile("supabase/migrations/019_yatra_auto_lifecycle_and_ongoing.sql");
  assert.match(m019, /create or replace function public\.sync_yatra_lifecycle_statuses/);
  assert.match(m019, /jainverse_yatra_auto_lifecycle/);
  assert.match(m019, /create or replace function public\.guard_yatra_days_edit/);
  assert.match(m019, /Yatra details and itinerary cannot be edited once the Yatra has started or completed/);
  assert.match(m019, /cannot be cancelled by organisers/);
});

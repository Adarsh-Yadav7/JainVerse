import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import {
  ddmmyyyyToIso,
  formatDateDigitsInput,
  isValidDdmmyyyyDate,
  isoToDdmmyyyy,
  validateYatraDateRange,
} from "../packages/shared/src/dates.ts";
import {
  formatInstagramDisplay,
  formatWebsiteDisplay,
  normalizeExternalUrl,
} from "../apps/mobile/src/features/organiser/socialLinkHelpers.ts";

const root = resolve(import.meta.dirname, "..");

function readRepoFile(relPath: string): string {
  return readFileSync(resolve(root, relPath), "utf8");
}

test("automatic DD-MM-YYYY date formatting handles typing and backspace cleanly", () => {
  assert.equal(formatDateDigitsInput("2"), "2");
  assert.equal(formatDateDigitsInput("25", "2"), "25-");
  assert.equal(formatDateDigitsInput("25-1", "25-"), "25-1");
  assert.equal(formatDateDigitsInput("25-12", "25-1"), "25-12-");
  assert.equal(formatDateDigitsInput("25122026"), "25-12-2026");
  assert.equal(formatDateDigitsInput("25122026999"), "25-12-2026");
  // Backspacing never gets stuck on a hyphen
  assert.equal(formatDateDigitsInput("25", "25-"), "2");
  assert.equal(formatDateDigitsInput("25-", "25-1"), "25");
  assert.equal(formatDateDigitsInput("25-12", "25-12-"), "25-1");
});

test("date validation enforces real calendar dates and departure/return ordering", () => {
  assert.equal(isValidDdmmyyyyDate("25-12-2026"), true);
  assert.equal(isValidDdmmyyyyDate("29-02-2024"), true);
  assert.equal(isValidDdmmyyyyDate("29-02-2025"), false);
  assert.equal(isValidDdmmyyyyDate("31-02-2026"), false);
  assert.equal(isValidDdmmyyyyDate("15-13-2026"), false);
  assert.equal(isValidDdmmyyyyDate("00-05-2026"), false);

  assert.equal(ddmmyyyyToIso("25-12-2026"), "2026-12-25");
  assert.equal(ddmmyyyyToIso("31-04-2026"), null);
  assert.equal(isoToDdmmyyyy("2026-12-25"), "25-12-2026");

  const validRange = validateYatraDateRange("25-12-2026", "30-12-2026");
  assert.deepEqual(validRange, {
    ok: true,
    departureIso: "2026-12-25",
    returnIso: "2026-12-30",
  });

  const sameDay = validateYatraDateRange("25-12-2026", "25-12-2026");
  assert.equal(sameDay.ok, true);

  const reversed = validateYatraDateRange("25-12-2026", "24-12-2026");
  assert.equal(reversed.ok, false);
  if (!reversed.ok) {
    assert.match(reversed.error, /earlier than departure date/i);
  }

  const pastDeparture = validateYatraDateRange("30-11-2026", "05-12-2026", {
    minDepartureIso: "2026-12-01",
  });
  assert.equal(pastDeparture.ok, false);
  if (!pastDeparture.ok) {
    assert.match(pastDeparture.error, /earlier than today/i);
  }

  const todayDeparture = validateYatraDateRange("01-12-2026", "05-12-2026", {
    minDepartureIso: "2026-12-01",
  });
  assert.equal(todayDeparture.ok, true);
});

test("organiser bottom tabs replace Alerts with Group Chats and move Alerts to header bell", () => {
  const tabsLayout = readRepoFile("apps/mobile/app/organiser/(tabs)/_layout.tsx");
  assert.match(tabsLayout, /name="home"/);
  assert.match(tabsLayout, /name="yatras"/);
  assert.match(tabsLayout, /name="chats"/);
  assert.match(tabsLayout, /title:\s*"(Chats|Group Chats)"/);
  assert.match(tabsLayout, /name="profile"/);
  assert.equal(/name="alerts"/.test(tabsLayout), false);

  assert.equal(existsSync(resolve(root, "apps/mobile/app/organiser/(tabs)/alerts.tsx")), false);
  assert.equal(existsSync(resolve(root, "apps/mobile/app/organiser/alerts.tsx")), true);
  assert.equal(existsSync(resolve(root, "apps/mobile/app/organiser/(tabs)/chats.tsx")), true);

  for (const rel of [
    "apps/mobile/app/organiser/(tabs)/home.tsx",
    "apps/mobile/app/organiser/(tabs)/yatras.tsx",
    "apps/mobile/app/organiser/(tabs)/chats.tsx",
    "apps/mobile/app/organiser/(tabs)/profile.tsx",
  ]) {
    assert.match(readRepoFile(rel), /(OrganiserNotificationBell|OrganiserNavbar)/);
  }
  const navbarSrc = readRepoFile("apps/mobile/src/features/organiser/OrganiserNavbar.tsx");
  assert.match(navbarSrc, /\/organiser\/alerts/);
  assert.match(navbarSrc, /Bell/);
});

test("preview public profile navigates to read-only organiser preview without /user redirect", () => {
  const orgProfile = readRepoFile("apps/mobile/app/organiser/(tabs)/profile.tsx");
  assert.match(orgProfile, /\/organiser\/preview-profile/);
  assert.equal(/\/user\/organiser\/\[id\]/.test(orgProfile), false);

  const previewScreen = readRepoFile("apps/mobile/app/organiser/preview-profile.tsx");
  assert.match(previewScreen, /OrganiserPublicProfileView/);
  assert.match(previewScreen, /previewMode/);
});

test("010_organiser_group_chats enforces confirmed-only auto-join, dedupe, and cancellation cleanup", () => {
  const sql = readRepoFile("supabase/migrations/010_organiser_group_chats.sql");
  assert.match(sql, /create or replace function public\.allocate_seat/);
  assert.match(sql, /insert into public\.chat_members[\s\S]*on conflict \(thread_id, user_id\) do nothing/i);
  assert.match(sql, /sync_chat_membership_on_booking_status/);
  assert.match(sql, /create or replace function public\.list_organiser_group_chats/);
  assert.match(sql, /my_organiser_id\(\)/);
});

test("organiser socialLinkHelpers extracts clean Instagram handles and website domains", () => {
  assert.equal(
    formatInstagramDisplay("https://www.instagram.com/aadish.sanghvi_?knvt=czg0aWlkcmt3aWxk"),
    "@aadish.sanghvi_",
  );
  assert.equal(formatInstagramDisplay("@jainverse.app"), "@jainverse.app");
  assert.equal(
    formatWebsiteDisplay("https://vector-house-beta.vercel.app/"),
    "vector-house-beta.vercel.app",
  );
  assert.equal(
    normalizeExternalUrl("vector-house-beta.vercel.app"),
    "https://vector-house-beta.vercel.app",
  );
});


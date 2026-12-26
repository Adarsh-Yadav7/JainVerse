import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const root = resolve(import.meta.dirname, "..");

function readRepoFile(relPath: string): string {
  return readFileSync(resolve(root, relPath), "utf8");
}

test("database migrations enforce RLS, max 10 photos, and atomic seat allocation", () => {
  const rls = readRepoFile("supabase/migrations/003_rls.sql");
  for (const table of [
    "profiles",
    "organisers",
    "yatras",
    "interest_requests",
    "payments",
    "bookings",
    "chat_threads",
    "chat_members",
    "chat_messages",
    "reviews",
    "audit_logs",
  ]) {
    assert.match(rls, new RegExp(`alter table public\\.${table} enable row level security`, "i"));
  }

  const phase1 = readRepoFile("supabase/migrations/005_phase1_gaps.sql");
  assert.match(phase1, /alter table public\.organiser_yatra_galleries enable row level security/i);
  assert.match(phase1, /alter table public\.organiser_yatra_photos enable row level security/i);
  assert.match(phase1, /if v_count >= 10 then/i);
  assert.match(phase1, /for update of y;/i);
});

test("create-organiser uses admin-supplied temporary passwords and set-password verifies registered emails server-side", () => {
  const fn = readRepoFile("supabase/functions/create-organiser/index.ts");
  assert.match(fn, /password\.length < 8/);
  assert.match(fn, /channel: "temp_password"/);
  assert.match(fn, /resetPasswordForEmail/);
  assert.match(fn, /organiserEmail !== targetEmail/);
  assert.match(fn, /jainyatra:\/\/set-password/);
  assert.equal(/generateLink/.test(fn), false);
  assert.equal(/setup_link/.test(fn), false);
  assert.equal(/temporary_password/.test(fn), false);

  const resetFn = readRepoFile("supabase/functions/set-password/index.ts");
  assert.match(resetFn, /PHONE_EMAIL_SUFFIX\s*=\s*"@phone\.jainyatra\.local"/);
  assert.match(resetFn, /\.from\("organisers"\)/);
  assert.match(resetFn, /orgProfile\?\.role !== "organiser"/);
  assert.match(resetFn, /registeredEmail !== authEmail/);
  assert.match(resetFn, /if \(!matchedTarget\)\s*\{\s*return jsonError\(/);
  assert.match(resetFn, /NOT_REGISTERED/);
  assert.match(resetFn, /resetPasswordForEmail/);

  const config = readRepoFile("supabase/config.toml");
  assert.match(config, /\[functions\.set-password\]\s*verify_jwt\s*=\s*false/);

  const form = readRepoFile("apps/mobile/app/admin/organiser-form.tsx");
  assert.match(form, /Temporary password \*/);
  assert.equal(/setup_link|Share\.share/.test(form), false);

  const orgProfile = readRepoFile("apps/mobile/app/organiser/(tabs)/profile.tsx");
  assert.match(orgProfile, /Update Password/);
  assert.match(orgProfile, /invoke<[^>]+>\("set-password"/);
  assert.equal(/resetPasswordForEmail/.test(orgProfile), false);

  const setPw = readRepoFile("apps/mobile/app/(auth)/set-password.tsx");
  assert.match(setPw, /invoke<[^>]+>\("set-password"/);
  assert.equal(/resetPasswordForEmail/.test(setPw), false);
  assert.match(setPw, /updateUser\(\{ password \}\)/);
});

test("organiser-level QR fallback migration keeps private UPI fields off public grants", () => {
  const qrMig = readRepoFile("supabase/migrations/007_organiser_qr.sql");
  assert.match(qrMig, /add column if not exists upi_id text/i);
  assert.match(qrMig, /add column if not exists upi_qr_path text/i);
  assert.match(qrMig, /v_yatra\.upi_qr_path[\s\S]*v_organiser\.upi_qr_path[\s\S]*v_settings\.default_upi_qr_path/i);
  assert.equal(/grant select[\s\S]*upi_qr_path/i.test(qrMig), false);
});

test("no organiser self-signup screen exists in auth routes", () => {
  assert.equal(existsSync(resolve(root, "apps/mobile/app/(auth)/organiser-signup.tsx")), false);
  const login = readRepoFile("apps/mobile/app/(auth)/login.tsx");
  assert.match(login, /Organiser accounts are created\s+by an admin/i);
});

test("traveller photo gallery viewer stays strictly non-social (view-only)", () => {
  const gallery = readRepoFile("apps/mobile/app/user/gallery/[galleryId].tsx");
  assert.match(gallery, /strictly non-social: no likes, comments/i);
  assert.equal(/Share\.share/.test(gallery), false);
});

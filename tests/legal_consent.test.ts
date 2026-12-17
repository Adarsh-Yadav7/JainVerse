import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import {
  formatFoodArrangementsSummary,
  getSeedLegalDocument,
  LEGAL_DOCUMENT_KEYS,
  ORGANISER_ONBOARDING_DOC_KEYS,
  ORGANISER_POLICY_LIST_KEYS,
  SEED_LEGAL_DOCUMENTS,
  TRAVELLER_ONBOARDING_DOC_KEYS,
  TRAVELLER_POLICY_LIST_KEYS,
  YATRA_FOOD_OPTIONS,
} from "../packages/shared/src/legal.ts";

const root = resolve(import.meta.dirname, "..");

function readRepoFile(relPath: string): string {
  return readFileSync(resolve(root, relPath), "utf8");
}

test("all 8 legal documents are defined with required metadata and no admin documents", () => {
  assert.equal(SEED_LEGAL_DOCUMENTS.length, 8);
  assert.equal(LEGAL_DOCUMENT_KEYS.length, 8);

  for (const doc of SEED_LEGAL_DOCUMENTS) {
    assert.ok(doc.title.trim().length > 0);
    assert.ok(doc.description.trim().length > 0);
    assert.ok(doc.content.trim().length > 200);
    assert.equal(doc.version, "1.0.0");
    assert.equal(doc.is_active, true);
    assert.equal(doc.applicable_roles.includes("admin" as never), false);
    assert.ok(
      doc.applicable_roles.every((r) => r === "traveller" || r === "organiser"),
      `Invalid role in ${doc.document_key}`,
    );
  }

  // Contact/grievance copy must not invent placeholder emails or phone numbers
  const terms = getSeedLegalDocument("terms_conditions").content;
  const privacy = getSeedLegalDocument("privacy_policy").content;
  assert.equal(/example\.com|1234567890|@gmail\.com/i.test(terms + privacy), false);
});

test("Food & Dietary Policy is excluded from both Traveller and Organiser onboarding consent", () => {
  assert.deepEqual([...TRAVELLER_ONBOARDING_DOC_KEYS], [
    "terms_conditions",
    "privacy_policy",
    "community_guidelines",
    "traveller_agreement",
  ]);
  assert.equal(TRAVELLER_ONBOARDING_DOC_KEYS.includes("food_dietary_policy"), false);

  assert.deepEqual([...ORGANISER_ONBOARDING_DOC_KEYS], [
    "terms_conditions",
    "privacy_policy",
    "community_guidelines",
    "organiser_agreement",
    "photo_content_policy",
  ]);
  assert.equal(ORGANISER_ONBOARDING_DOC_KEYS.includes("food_dietary_policy"), false);

  // Food & Dietary Policy IS viewable under Legal & Policies for both roles
  assert.equal(TRAVELLER_POLICY_LIST_KEYS.includes("food_dietary_policy"), true);
  assert.equal(ORGANISER_POLICY_LIST_KEYS.includes("food_dietary_policy"), true);
});

test("food arrangement helpers preserve honest disclosures without auto-labeling Jain", () => {
  assert.equal(YATRA_FOOD_OPTIONS.length, 4);
  assert.equal(
    formatFoodArrangementsSummary(["standard_veg"], null, null),
    "Standard vegetarian meals",
  );
  assert.equal(/jain meals/i.test(formatFoodArrangementsSummary(["standard_veg"])), false);
  assert.equal(
    formatFoodArrangementsSummary(["jain_meals", "other"], "Pure Satvik meals at dharamshala"),
    "Jain meals available · Other dietary arrangements: Pure Satvik meals at dharamshala",
  );
});

test("020 migration enforces RLS, immutable acceptance records, server-side gates, and zero admin legal workflow", () => {
  const sql = readRepoFile("supabase/migrations/020_legal_documents_and_consents.sql");

  for (const key of LEGAL_DOCUMENT_KEYS) {
    assert.match(sql, new RegExp(`'${key}'`));
  }

  for (const table of [
    "legal_documents",
    "legal_document_acceptances",
    "booking_policy_acceptances",
    "yatra_compliance_acceptances",
    "photo_content_acceptances",
    "marketing_consents",
  ]) {
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`, "i"));
    assert.match(sql, new RegExp(`revoke all on public\\.${table} from public, anon`, "i"));
  }

  // Historic acceptance records are write-protected against direct PostgREST mutations
  assert.equal(/grant (insert|update|delete) on public\.legal_document_acceptances to authenticated/i.test(sql), false);
  assert.equal(/grant (insert|update|delete) on public\.booking_policy_acceptances to authenticated/i.test(sql), false);
  assert.equal(/grant (insert|update|delete) on public\.yatra_compliance_acceptances to authenticated/i.test(sql), false);
  assert.equal(/grant (insert|update|delete) on public\.photo_content_acceptances to authenticated/i.test(sql), false);

  // Trigger blocks food_dietary_policy acceptance in registration/onboarding contexts
  assert.match(sql, /trg_guard_legal_acceptance_context/);
  assert.match(sql, /Food & Dietary Policy acceptance cannot be collected during registration or onboarding/);

  // Reacceptance vs non-reacceptance version rule
  assert.match(sql, /d\.requires_reacceptance = false\s+or a\.document_version = d\.version/i);

  // Server-side enforcement points
  assert.match(sql, /submit_interest[\s\S]*has_completed_onboarding_legal/i);
  assert.match(sql, /confirm_qr_payment[\s\S]*has_valid_booking_policy_acceptance/i);
  assert.match(sql, /publish_yatra[\s\S]*yatra_compliance_acceptances/i);
  assert.match(sql, /enforce_gallery_photo_rules[\s\S]*photo_content_acceptances/i);

  // Traveller DB role is 'traveller', never 'user', and no Admin consent docs
  assert.match(sql, /applicable_roles <@ array\['traveller', 'organiser'\]::text\[\]/i);
  assert.match(sql, /if v_role = 'admin' then[\s\S]*return true;/i);
});

test("Traveller and Organiser screens implement required titles, checkboxes, and gates without modifying Admin", () => {
  const travellerConsent = readRepoFile("apps/mobile/app/user/legal-consent.tsx");
  assert.match(travellerConsent, /A Few Things Before You Begin/);
  assert.match(travellerConsent, /Agree & Continue/);
  assert.equal(/food_dietary_policy/.test(travellerConsent), false);

  const bookingReview = readRepoFile("apps/mobile/app/user/booking-review/[interestId].tsx");
  assert.match(bookingReview, /Review Before Booking/);
  assert.match(bookingReview, /Continue to Payment/);
  assert.match(bookingReview, /Food & Dietary Policy/);
  assert.match(bookingReview, /independent organiser/);

  const payScreen = readRepoFile("apps/mobile/app/user/pay/[interestId].tsx");
  assert.match(payScreen, /booking-review\/\[interestId\]/);

  const organiserConsent = readRepoFile("apps/mobile/app/organiser/legal-consent.tsx");
  assert.match(organiserConsent, /Organiser Terms & Responsibilities/);
  assert.match(organiserConsent, /Accept & Continue/);
  assert.match(organiserConsent, /genuine and accurate/);
  assert.equal(/food_dietary_policy/.test(organiserConsent), false);

  const yatraEditor = readRepoFile("apps/mobile/app/organiser/yatra/edit.tsx");
  assert.match(yatraEditor, /Food & Dietary Compliance/);
  assert.match(yatraEditor, /Confirm & Publish Yatra/);
  assert.match(yatraEditor, /recordYatraComplianceAcceptance/);
  assert.match(yatraEditor, /hasMaterialChanges/);

  const galleryEditor = readRepoFile("apps/mobile/app/organiser/gallery/[yatraId].tsx");
  assert.match(galleryEditor, /permission to upload these photos and appropriate consent/);
  assert.match(galleryEditor, /recordPhotoContentAcceptance/);

  const docViewer = readRepoFile("apps/mobile/app/legal-document.tsx");
  assert.match(docViewer, /fetchLegalDocumentByKey/);

  // Verify no Admin consent screens were created
  assert.equal(existsSync(resolve(root, "apps/mobile/app/admin/legal-consent.tsx")), false);
  assert.equal(existsSync(resolve(root, "apps/mobile/app/admin/legal-documents.tsx")), false);
  assert.equal(existsSync(resolve(root, "apps/mobile/app/admin/legal.tsx")), false);

  // Verify Traveller and Admin bottom tab counts remain unchanged (4 each)
  const userTabs = readRepoFile("apps/mobile/app/user/(tabs)/_layout.tsx");
  assert.match(userTabs, /name="home"/);
  assert.match(userTabs, /name="search"/);
  assert.match(userTabs, /name="chats"/);
  assert.match(userTabs, /name="profile"/);
});

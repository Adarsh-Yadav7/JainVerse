import assert from "node:assert/strict";
import test from "node:test";
import {
  APPROVAL_COPY,
  INTEREST_STATUSES,
  OCCUPATION_CATEGORIES,
  ageYears,
  occupationLabel,
  phoneDigits,
  toE164India,
} from "../packages/shared/src/index.ts";
import {
  BUDGET_FRIENDLY_MAX_INR,
  getIstDateBounds,
  isValidIsoDate,
  resolveSearchQuery,
  type SearchFilterState,
} from "../apps/mobile/src/features/yatras/searchHelpers.ts";
import {
  buildMyYatraItems,
  computeProfileCompletion,
} from "../apps/mobile/src/features/profile/profileHelpers.ts";
import {
  matchesNotificationFilter,
  resolveNotificationTarget,
} from "../apps/mobile/src/features/notifications/notificationHelpers.ts";

test("shared helpers normalize Indian mobile numbers and compute age accurately", () => {
  assert.equal(toE164India("9876543210"), "+919876543210");
  assert.equal(toE164India("919876543210"), "+919876543210");
  assert.equal(phoneDigits("98765 43210"), "919876543210");

  const refDate = new Date("2026-11-29T00:00:00Z");
  assert.equal(ageYears("2000-11-28", refDate), 26);
  assert.equal(ageYears("2000-11-30", refDate), 25);
  assert.equal(ageYears("not-a-date", refDate), null);

  assert.ok(OCCUPATION_CATEGORIES.length >= 8);
  assert.equal(occupationLabel("student"), "Student");
  assert.ok(INTEREST_STATUSES.includes("confirmed"));
  assert.match(APPROVAL_COPY, /confirmed only after successful payment/i);
});

test("searchHelpers validates ISO dates and combines search filters deterministically", () => {
  assert.equal(isValidIsoDate("2027-02-28"), true);
  assert.equal(isValidIsoDate("2027-02-29"), false);
  assert.equal(isValidIsoDate("28-02-2027"), false);

  const now = new Date("2026-11-29T18:40:00Z"); // 2026-11-30 IST
  const bounds = getIstDateBounds(now);
  assert.equal(bounds.today, "2026-11-30");
  assert.equal(bounds.monthEnd, "2026-11-30");

  const base: SearchFilterState = {
    cityId: "city-1",
    destinationId: "dest-1",
    organiserQuery: "  Sangh ",
    dateFrom: "",
    dateTo: "",
    minPrice: "5000",
    maxPrice: "25000",
    quickFilter: "budget",
    sort: "price_asc",
    seatsOnly: true,
    verifiedOnly: true,
  };

  const ok = resolveSearchQuery(base, now);
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.query.organiserTerm, "Sangh");
    assert.equal(ok.query.maxPrice, BUDGET_FRIENDLY_MAX_INR);
    assert.equal(ok.query.minPrice, 5000);
    assert.equal(ok.query.departureGte, "2026-11-30");
    assert.equal(ok.query.sortColumn, "package_price");
    assert.equal(ok.query.sortAscending, true);
  }

  const badRange = resolveSearchQuery(
    { ...base, dateFrom: "2027-03-20", dateTo: "2027-03-10" },
    now,
  );
  assert.equal(badRange.ok, false);
});

test("profileHelpers evaluates completion and builds My Yatra items without conflating approval with booking", () => {
  const incomplete = computeProfileCompletion({
    userId: "u1",
    role: "traveller",
    fullName: "Aarav",
    phone: "+919876543210",
    email: null,
    dateOfBirth: "1998-05-10",
    homeCityId: "c1",
    homeCityName: "Indore",
    photoPath: null,
    occupationCategory: "student",
    occupationDetail: "",
    profileComplete: false,
    isActive: true,
    organiserId: null,
  });
  assert.equal(incomplete.isComplete, false);
  assert.deepEqual(incomplete.missingFields, ["Profile photo", "Occupation"]);

  const items = buildMyYatraItems({
    interests: [
      {
        id: "ir-1",
        yatra_id: "y-1",
        status: "approved",
        rejection_reason: null,
        created_at: "2026-11-28T10:00:00Z",
      },
    ],
    bookings: [],
    yatraMap: new Map([
      [
        "y-1",
        {
          id: "y-1",
          name: "Palitana Yatra",
          starting_city_name: "Indore",
          destination_name: "Palitana",
          departure_date: "2027-01-15",
          return_date: "2027-01-18",
          status: "published",
          organiser_name: "Shree Sangh",
        },
      ],
    ]),
    reviewedYatraIds: new Set(),
  });

  assert.equal(items.length, 1);
  assert.equal(items[0].category, "approved");
  assert.equal(items[0].canPay, true);
  assert.equal(items[0].canReview, false);
});

test("notificationHelpers routes booking and group notifications accurately", () => {
  const groupRow = {
    id: "n1",
    category: "travel" as const,
    title: "Added to Yatra group",
    body: "You have been added.",
    data: { event: "added_to_group", thread_id: "t-123" },
    read_at: null,
    created_at: "2026-11-29T10:00:00Z",
  };
  assert.equal(matchesNotificationFilter(groupRow, "unread"), true);
  assert.equal(matchesNotificationFilter(groupRow, "yatra_updates"), true);
  assert.deepEqual(resolveNotificationTarget(groupRow), {
    pathname: "/chat/[threadId]",
    params: { threadId: "t-123" },
  });
});

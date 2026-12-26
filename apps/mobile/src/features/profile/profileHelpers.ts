import { computeEffectiveYatraStatus } from "@jain-yatra/shared";
import type { AppProfile } from "@/src/features/auth/SessionProvider";

export type ProfileSectionTab = "yatras" | "receipts" | "reviews" | "settings";

export type MyYatraStatusFilter =
  | "all"
  | "interested"
  | "approved"
  | "confirmed"
  | "waitlisted"
  | "completed"
  | "cancelled";

export type RawInterestRow = {
  id: string;
  yatra_id: string;
  status: string;
  rejection_reason: string | null;
  created_at: string;
};

export type RawBookingRow = {
  id: string;
  yatra_id: string;
  payment_id: string | null;
  status: string;
  created_at: string;
};

export type RawPaymentRow = {
  id: string;
  interest_id: string;
  yatra_id: string;
  amount: number | string;
  method: string;
  status: string;
  provider: string;
  provider_payment_id: string | null;
  receipt_number: string | null;
  refund_requested: boolean;
  created_at: string;
};

export type RawReviewRow = {
  id: string;
  yatra_id: string;
  organiser_id: string;
  rating: number;
  body: string | null;
  status: string;
  created_at: string;
};

export type YatraLookupMeta = {
  id: string;
  name: string;
  departure_date: string;
  return_date: string;
  status: string;
  package_price: number | string;
  starting_city_name?: string | null;
  destination_name?: string | null;
  organiser_name?: string | null;
};

export type MyYatraItem = {
  key: string;
  yatraId: string;
  yatraName: string;
  routeLabel: string;
  dateLabel: string;
  organiserName: string;
  category: Exclude<MyYatraStatusFilter, "all">;
  statusLabel: string;
  interestId: string | null;
  bookingId: string | null;
  rejectionReason: string | null;
  canPay: boolean;
  canReview: boolean;
  sortDate: string;
};

export type ProfileCompletionSummary = {
  percent: number;
  completedCount: number;
  totalCount: number;
  missingFields: string[];
  isComplete: boolean;
};

export function computeProfileCompletion(profile: AppProfile | null): ProfileCompletionSummary {
  if (!profile) {
    return {
      percent: 0,
      completedCount: 0,
      totalCount: 5,
      missingFields: ["Full name", "Date of birth", "Home city", "Profile photo", "Occupation"],
      isComplete: false,
    };
  }

  const occCategory = profile.occupationCategory;
  const occDetailOk =
    Boolean(occCategory) &&
    (occCategory === "homemaker" ||
      occCategory === "prefer_not_to_say" ||
      Boolean(profile.occupationDetail?.trim()));

  const checks: [string, boolean][] = [
    ["Full name", Boolean(profile.fullName?.trim())],
    ["Date of birth", Boolean(profile.dateOfBirth?.trim())],
    ["Home city", Boolean(profile.homeCityId)],
    ["Profile photo", Boolean(profile.photoPath?.trim())],
    ["Occupation", occDetailOk],
  ];

  const completedCount = checks.filter(([, ok]) => ok).length;
  const missingFields = checks.filter(([, ok]) => !ok).map(([label]) => label);
  const totalCount = checks.length;
  const percent = Math.round((completedCount / totalCount) * 100);

  return {
    percent,
    completedCount,
    totalCount,
    missingFields,
    isComplete: checks.filter(([label]) => label !== "Profile photo").every(([, ok]) => ok),
  };
}

export function buildMyYatraItems({
  interests,
  bookings,
  yatraMap,
  reviewedYatraIds,
}: {
  interests: RawInterestRow[];
  bookings: RawBookingRow[];
  yatraMap: Map<string, YatraLookupMeta>;
  reviewedYatraIds: Set<string>;
}): MyYatraItem[] {
  const bookingByYatra = new Map<string, RawBookingRow>();
  for (const b of bookings) {
    if (!bookingByYatra.has(b.yatra_id)) {
      bookingByYatra.set(b.yatra_id, b);
    }
  }

  const latestInterestByYatra = new Map<string, RawInterestRow>();
  for (const ir of interests) {
    if (!latestInterestByYatra.has(ir.yatra_id)) {
      latestInterestByYatra.set(ir.yatra_id, ir);
    }
  }

  const allYatraIds = Array.from(
    new Set([...bookingByYatra.keys(), ...latestInterestByYatra.keys()]),
  );

  const items: MyYatraItem[] = [];

  for (const yatraId of allYatraIds) {
    const booking = bookingByYatra.get(yatraId) ?? null;
    const interest = latestInterestByYatra.get(yatraId) ?? null;
    const meta = yatraMap.get(yatraId);

    const yatraName = meta?.name ?? "Trip";
    const routeLabel =
      meta?.starting_city_name && meta?.destination_name
        ? `${meta.starting_city_name} → ${meta.destination_name}`
        : meta?.destination_name ?? "";
    const dateLabel = meta ? `${meta.departure_date} – ${meta.return_date}` : "";
    const organiserName = meta?.organiser_name ?? "Trip Organiser";

    const effectiveYatraStatus = meta
      ? computeEffectiveYatraStatus(meta.status, meta.departure_date, meta.return_date)
      : undefined;

    let category: Exclude<MyYatraStatusFilter, "all"> = "interested";
    let statusLabel = "Interested";

    if (booking?.status === "cancelled" || effectiveYatraStatus === "cancelled") {
      category = "cancelled";
      statusLabel = effectiveYatraStatus === "cancelled" ? "Trip Cancelled" : "Booking Cancelled";
    } else if (booking?.status === "confirmed") {
      if (effectiveYatraStatus === "completed") {
        category = "completed";
        statusLabel = "Completed";
      } else {
        category = "confirmed";
        statusLabel = effectiveYatraStatus === "ongoing" ? "Ongoing" : "Confirmed";
      }
    } else if (interest) {
      if (interest.status === "approved") {
        category = "approved";
        statusLabel = "Approved · Awaiting Payment";
      } else if (interest.status === "waitlisted") {
        category = "waitlisted";
        statusLabel = "Waitlisted";
      } else if (interest.status === "confirmed") {
        category = effectiveYatraStatus === "completed" ? "completed" : "confirmed";
        statusLabel =
          effectiveYatraStatus === "completed"
            ? "Completed"
            : effectiveYatraStatus === "ongoing"
              ? "Ongoing"
              : "Confirmed";
      } else if (interest.status === "cancelled" || interest.status === "rejected") {
        category = "cancelled";
        statusLabel = interest.status === "rejected" ? "Declined" : "Cancelled";
      } else {
        category = "interested";
        statusLabel = "Interested";
      }
    }

    const sortDate = booking?.created_at ?? interest?.created_at ?? "";

    items.push({
      key: booking?.id ?? interest?.id ?? yatraId,
      yatraId,
      yatraName,
      routeLabel,
      dateLabel,
      organiserName,
      category,
      statusLabel,
      interestId: interest?.id ?? null,
      bookingId: booking?.id ?? null,
      rejectionReason: interest?.rejection_reason ?? null,
      canPay: category === "approved" && Boolean(interest?.id),
      canReview: category === "completed" && !reviewedYatraIds.has(yatraId),
      sortDate,
    });
  }

  return items.sort((a, b) => b.sortDate.localeCompare(a.sortDate));
}

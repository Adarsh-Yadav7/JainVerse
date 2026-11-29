export type QuickFilterKey = "all" | "upcoming" | "this_month" | "budget";
export type SortOptionKey = "earliest" | "price_asc" | "price_desc";

export type SearchFilterState = {
  cityId: string | null;
  destinationId: string | null;
  organiserQuery: string;
  dateFrom: string;
  dateTo: string;
  minPrice: string;
  maxPrice: string;
  quickFilter: QuickFilterKey;
  sort: SortOptionKey;
  seatsOnly: boolean;
  verifiedOnly: boolean;
};

export const BUDGET_FRIENDLY_MAX_INR = 15000;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(value: string): boolean {
  const trimmed = value.trim();
  if (!ISO_DATE_RE.test(trimmed)) return false;
  const [y, m, d] = trimmed.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function getIstDateBounds(now = new Date()): { today: string; monthEnd: string } {
  const ist = new Date(now.getTime() + 330 * 60 * 1000);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth();
  const day = ist.getUTCDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  const today = `${year}-${pad(month + 1)}-${pad(day)}`;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const monthEnd = `${year}-${pad(month + 1)}-${pad(lastDay)}`;
  return { today, monthEnd };
}

export type ResolvedSearchQuery = {
  statuses: ("published" | "registration_closed")[];
  cityId: string | null;
  destinationId: string | null;
  organiserTerm: string | null;
  departureGte: string;
  departureLte: string | null;
  minPrice: number | null;
  maxPrice: number | null;
  verifiedOnly: boolean;
  seatsOnly: boolean;
  sortColumn: "departure_date" | "package_price";
  sortAscending: boolean;
};

/**
 * Validates and combines all Search filters, quick chips, and sort options into
 * deterministic query bounds for `public.yatra_cards`.
 */
export function resolveSearchQuery(
  filters: SearchFilterState,
  now = new Date(),
): { ok: true; query: ResolvedSearchQuery } | { ok: false; error: string } {
  const { today, monthEnd } = getIstDateBounds(now);

  const rawFrom = filters.dateFrom.trim();
  const rawTo = filters.dateTo.trim();
  if (rawFrom && !isValidIsoDate(rawFrom)) {
    return { ok: false, error: "Enter Start Date as YYYY-MM-DD (e.g. 2027-03-12)." };
  }
  if (rawTo && !isValidIsoDate(rawTo)) {
    return { ok: false, error: "Enter End Date as YYYY-MM-DD (e.g. 2027-03-20)." };
  }
  if (rawFrom && rawTo && rawFrom > rawTo) {
    return { ok: false, error: "End Date must be on or after Start Date." };
  }

  const rawMinPrice = filters.minPrice.trim();
  const rawMaxPrice = filters.maxPrice.trim();
  const parsedMin = rawMinPrice ? Number(rawMinPrice) : null;
  const parsedMax = rawMaxPrice ? Number(rawMaxPrice) : null;

  if (parsedMin !== null && (!Number.isFinite(parsedMin) || parsedMin < 0)) {
    return { ok: false, error: "Minimum budget must be a valid amount." };
  }
  if (parsedMax !== null && (!Number.isFinite(parsedMax) || parsedMax < 0)) {
    return { ok: false, error: "Maximum budget must be a valid amount." };
  }
  if (parsedMin !== null && parsedMax !== null && parsedMin > parsedMax) {
    return { ok: false, error: "Maximum budget must be greater than or equal to minimum budget." };
  }

  // Upcoming departures always exclude past Yatras.
  let departureGte = rawFrom && rawFrom > today ? rawFrom : today;
  let departureLte: string | null = rawTo || null;

  if (filters.quickFilter === "this_month") {
    departureLte = departureLte && departureLte < monthEnd ? departureLte : monthEnd;
  }

  let effectiveMaxPrice = parsedMax;
  if (filters.quickFilter === "budget") {
    effectiveMaxPrice =
      effectiveMaxPrice !== null
        ? Math.min(effectiveMaxPrice, BUDGET_FRIENDLY_MAX_INR)
        : BUDGET_FRIENDLY_MAX_INR;
  }

  const statuses: ("published" | "registration_closed")[] =
    filters.quickFilter === "all" ? ["published", "registration_closed"] : ["published"];

  const sortColumn = filters.sort === "earliest" ? "departure_date" : "package_price";
  const sortAscending = filters.sort !== "price_desc";

  return {
    ok: true,
    query: {
      statuses,
      cityId: filters.cityId,
      destinationId: filters.destinationId,
      organiserTerm: filters.organiserQuery.trim() || null,
      departureGte,
      departureLte,
      minPrice: parsedMin,
      maxPrice: effectiveMaxPrice,
      verifiedOnly: filters.verifiedOnly,
      seatsOnly: filters.seatsOnly,
      sortColumn,
      sortAscending,
    },
  };
}

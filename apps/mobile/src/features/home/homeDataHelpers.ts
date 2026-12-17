export type DestinationImageKey = "girnar" | "palitana" | "shikharji" | "ranakpur";

export type HomeOrganiserPostPhoto = {
  id: string;
  url: string | null;
  caption: string | null;
};

export type HomeOrganiserPostItem = {
  id: string;
  yatraId: string;
  yatraName: string;
  destinationName: string;
  organiserId: string;
  organiserName: string;
  organiserLogoPath: string | null;
  isVerified: boolean;
  caption: string | null;
  publishedAt: string | null;
  photos: HomeOrganiserPostPhoto[];
};

export type HomeYatraCardItem = {
  id: string;
  organiser_id: string;
  name: string;
  destination_name: string;
  starting_city_name: string;
  departure_date: string;
  return_date: string;
  package_price: number | string | null;
  cover_path: string | null;
  seats_remaining: number;
  status?: string;
};

export type DestinationRecord = {
  id: string;
  name: string;
  is_popular?: boolean;
};

export type HomeDestinationItem = {
  key: string;
  destinationId: string | null;
  displayName: string;
  searchTerm: string;
  imageKey: DestinationImageKey;
};

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** Formats departure and return ISO dates concisely, e.g. `12 – 16 Jan 2027`. */
export function formatHomeYatraDates(departureIso: string, returnIso: string): string {
  const parse = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
    return {
      day: d || 1,
      month: SHORT_MONTHS[(m || 1) - 1] ?? "",
      year: y || 2027,
    };
  };

  const a = parse(departureIso);
  const b = parse(returnIso);

  if (a.year === b.year && a.month === b.month) {
    return `${a.day} – ${b.day} ${b.month} ${b.year}`;
  }
  if (a.year === b.year) {
    return `${a.day} ${a.month} – ${b.day} ${b.month} ${b.year}`;
  }
  return `${a.day} ${a.month} ${a.year} – ${b.day} ${b.month} ${b.year}`;
}

/** Resolves a bundled destination image key from a destination name. */
export function resolveDestinationImageKey(destinationName: string): DestinationImageKey {
  const lower = destinationName.toLowerCase();
  if (lower.includes("palitana") || lower.includes("shatrunjaya")) {
    return "palitana";
  }
  if (lower.includes("girnar")) {
    return "girnar";
  }
  if (lower.includes("ranakpur")) {
    return "ranakpur";
  }
  return "shikharji";
}

const FEATURED_DESTINATION_DEFS: {
  key: DestinationImageKey;
  displayName: string;
  matchToken: string;
}[] = [
  { key: "girnar", displayName: "Girnar Hills", matchToken: "girnar" },
  { key: "palitana", displayName: "Palitana", matchToken: "palitana" },
  { key: "shikharji", displayName: "Shikharji", matchToken: "shikharji" },
];

/** Maps configured Supabase destination rows onto the three Popular Destinations cards. */
export function buildPopularDestinations(records: DestinationRecord[]): HomeDestinationItem[] {
  return FEATURED_DESTINATION_DEFS.map((def) => {
    const match = records.find((row) =>
      row.name.toLowerCase().includes(def.matchToken),
    );
    return {
      key: def.key,
      destinationId: match?.id ?? null,
      displayName: def.displayName,
      searchTerm: match?.name ?? def.displayName,
      imageKey: def.key,
    };
  });
}

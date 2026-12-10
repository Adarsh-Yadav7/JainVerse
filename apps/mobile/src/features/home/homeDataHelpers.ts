import { mediaUrl, resolveVariantUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";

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

/**
 * Fetches published organiser post-Yatra photo posts sorted descending
 * by published date (falling back to creation timestamp).
 */
export async function fetchPublishedOrganiserPosts(
  limit = 50,
): Promise<HomeOrganiserPostItem[]> {
  const { data: galleries, error: galError } = await supabase
    .from("organiser_yatra_galleries")
    .select("id, yatra_id, organiser_id, caption, published_at, created_at")
    .eq("status", "published")
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (galError) {
    throw new Error(galError.message);
  }

  const rawGals = (galleries ?? []) as {
    id: string;
    yatra_id: string;
    organiser_id: string;
    caption: string | null;
    published_at: string | null;
    created_at: string | null;
  }[];

  if (rawGals.length === 0) return [];

  const galIds = rawGals.map((g) => g.id);
  const yatraIds = Array.from(new Set(rawGals.map((g) => g.yatra_id)));
  const organiserIds = Array.from(new Set(rawGals.map((g) => g.organiser_id)));

  const [photosRes, yatrasRes, orgsRes] = await Promise.all([
    supabase
      .from("organiser_yatra_photos")
      .select("id, gallery_id, storage_path, thumbnail_path, medium_path, caption, sort_order")
      .in("gallery_id", galIds)
      .order("sort_order", { ascending: true }),
    supabase.from("yatra_cards").select("id, name, destination_name").in("id", yatraIds),
    supabase
      .from("organisers")
      .select("id, organiser_name, logo_path, verification_status")
      .in("id", organiserIds),
  ]);

  const yatraMap = new Map(
    (yatrasRes.data ?? []).map((y) => [
      y.id as string,
      {
        name: (y.name as string | null) ?? "Completed Yatra",
        destinationName: (y.destination_name as string | null) ?? "",
      },
    ]),
  );

  const orgMap = new Map(
    (orgsRes.data ?? []).map((o) => [
      o.id as string,
      {
        organiserName: (o.organiser_name as string | null) ?? "Organiser",
        logoPath: (o.logo_path as string | null) ?? null,
        isVerified: o.verification_status === "verified",
      },
    ]),
  );

  const photosByGal = new Map<string, HomeOrganiserPostPhoto[]>();
  for (const row of photosRes.data ?? []) {
    const gid = row.gallery_id as string;
    const url =
      resolveVariantUrl(
        {
          storage_path: row.storage_path as string | null,
          thumbnail_path: row.thumbnail_path as string | null,
          medium_path: row.medium_path as string | null,
        },
        "medium",
      ) ?? mediaUrl((row.storage_path as string | null) ?? null);
    if (!url) continue;
    const list = photosByGal.get(gid) ?? [];
    list.push({
      id: row.id as string,
      url,
      caption: (row.caption as string | null) ?? null,
    });
    photosByGal.set(gid, list);
  }

  return rawGals
    .map((gal) => {
      const yatraInfo = yatraMap.get(gal.yatra_id);
      const orgInfo = orgMap.get(gal.organiser_id);
      const photos = photosByGal.get(gal.id) ?? [];
      const effectiveDate = gal.published_at ?? gal.created_at ?? null;
      return {
        id: gal.id,
        yatraId: gal.yatra_id,
        yatraName: yatraInfo?.name ?? "Completed Yatra",
        destinationName: yatraInfo?.destinationName ?? "",
        organiserId: gal.organiser_id,
        organiserName: orgInfo?.organiserName ?? "Organiser",
        organiserLogoPath: orgInfo?.logoPath ?? null,
        isVerified: orgInfo?.isVerified ?? false,
        caption: gal.caption ?? null,
        publishedAt: effectiveDate,
        photos,
      };
    })
    .filter((item) => item.photos.length > 0)
    .sort((a, b) => {
      const tA = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
      const tB = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
      return tB - tA;
    });
}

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

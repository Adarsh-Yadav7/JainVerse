// Self-contained copy of canonical Indian state/UT tables & filtering helpers for Deno Edge Functions.
export type BoundingBox = readonly [number, number, number, number];
export type LocationFieldKind = "city" | "destination";

export type PlaceSuggestion = {
  name: string;
  state: string;
  country: string;
  district?: string | null;
  placeType?: string | null;
  formattedAddress: string;
  provider: string;
  providerPlaceId: string;
  latitude: number | null;
  longitude: number | null;
};

type RegionEntry = {
  name: string;
  code: string;
  aliases: readonly string[];
  bbox: BoundingBox;
};

export const INDIAN_REGIONS: readonly RegionEntry[] = [
  { name: "Andhra Pradesh", code: "AP", aliases: [], bbox: [76.7, 12.6, 84.8, 19.9] },
  { name: "Arunachal Pradesh", code: "AR", aliases: [], bbox: [91.5, 26.6, 97.4, 29.5] },
  { name: "Assam", code: "AS", aliases: [], bbox: [89.7, 24.1, 96.0, 28.0] },
  { name: "Bihar", code: "BR", aliases: [], bbox: [83.3, 24.2, 88.3, 27.6] },
  { name: "Chhattisgarh", code: "CG", aliases: ["Chattisgarh", "CT"], bbox: [80.2, 17.7, 84.4, 24.1] },
  { name: "Goa", code: "GA", aliases: [], bbox: [73.6, 14.8, 74.4, 15.8] },
  { name: "Gujarat", code: "GJ", aliases: [], bbox: [68.1, 20.1, 74.5, 24.7] },
  { name: "Haryana", code: "HR", aliases: [], bbox: [74.4, 27.6, 77.6, 30.9] },
  { name: "Himachal Pradesh", code: "HP", aliases: [], bbox: [75.5, 30.3, 79.1, 33.3] },
  { name: "Jharkhand", code: "JH", aliases: [], bbox: [83.3, 21.9, 87.9, 25.4] },
  { name: "Karnataka", code: "KA", aliases: [], bbox: [74.0, 11.5, 78.6, 18.5] },
  { name: "Kerala", code: "KL", aliases: [], bbox: [74.8, 8.2, 77.5, 12.8] },
  { name: "Madhya Pradesh", code: "MP", aliases: [], bbox: [74.0, 21.0, 82.8, 26.9] },
  { name: "Maharashtra", code: "MH", aliases: [], bbox: [72.6, 15.6, 80.9, 22.1] },
  { name: "Manipur", code: "MN", aliases: [], bbox: [93.0, 23.8, 94.8, 25.7] },
  { name: "Meghalaya", code: "ML", aliases: [], bbox: [89.8, 25.0, 92.8, 26.1] },
  { name: "Mizoram", code: "MZ", aliases: [], bbox: [92.2, 21.9, 93.5, 24.5] },
  { name: "Nagaland", code: "NL", aliases: [], bbox: [93.3, 25.1, 95.3, 27.1] },
  { name: "Odisha", code: "OD", aliases: ["Orissa", "OR"], bbox: [81.3, 17.7, 87.5, 22.6] },
  { name: "Punjab", code: "PB", aliases: [], bbox: [73.8, 29.5, 76.9, 32.6] },
  { name: "Rajasthan", code: "RJ", aliases: [], bbox: [69.4, 23.0, 78.3, 30.2] },
  { name: "Sikkim", code: "SK", aliases: [], bbox: [88.0, 27.0, 88.9, 28.2] },
  { name: "Tamil Nadu", code: "TN", aliases: [], bbox: [76.2, 8.0, 80.4, 13.6] },
  { name: "Telangana", code: "TS", aliases: ["TG"], bbox: [77.2, 15.8, 81.3, 19.9] },
  { name: "Tripura", code: "TR", aliases: [], bbox: [91.1, 22.9, 92.4, 24.5] },
  { name: "Uttar Pradesh", code: "UP", aliases: [], bbox: [77.0, 23.8, 84.7, 30.4] },
  { name: "Uttarakhand", code: "UK", aliases: ["Uttaranchal", "UA", "UT"], bbox: [77.5, 28.7, 81.1, 31.5] },
  { name: "West Bengal", code: "WB", aliases: [], bbox: [85.8, 21.5, 89.9, 27.3] },
  {
    name: "Andaman and Nicobar Islands",
    code: "AN",
    aliases: ["Andaman & Nicobar Islands", "Andaman and Nicobar", "Andaman & Nicobar"],
    bbox: [92.1, 6.7, 94.0, 13.7],
  },
  { name: "Chandigarh", code: "CH", aliases: [], bbox: [76.6, 30.6, 76.9, 30.8] },
  {
    name: "Dadra and Nagar Haveli and Daman and Diu",
    code: "DN",
    aliases: [
      "Dadra & Nagar Haveli and Daman & Diu",
      "Dadra and Nagar Haveli",
      "Dadra & Nagar Haveli",
      "Daman and Diu",
      "Daman & Diu",
      "DD",
      "DNHDD",
    ],
    bbox: [70.8, 20.0, 73.3, 20.8],
  },
  {
    name: "Delhi",
    code: "DL",
    aliases: ["NCT of Delhi", "National Capital Territory of Delhi", "Delhi NCR", "New Delhi"],
    bbox: [76.8, 28.4, 77.4, 28.9],
  },
  { name: "Jammu and Kashmir", code: "JK", aliases: ["Jammu & Kashmir"], bbox: [73.7, 32.2, 76.9, 34.8] },
  { name: "Ladakh", code: "LA", aliases: [], bbox: [75.5, 32.2, 79.9, 36.2] },
  { name: "Lakshadweep", code: "LD", aliases: [], bbox: [71.6, 8.2, 74.0, 12.5] },
  { name: "Puducherry", code: "PY", aliases: ["Pondicherry"], bbox: [75.5, 10.9, 82.3, 16.8] },
];

function cleanKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[.,]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const LOOKUP = (() => {
  const map = new Map<string, RegionEntry>();
  for (const region of INDIAN_REGIONS) {
    map.set(cleanKey(region.name), region);
    map.set(cleanKey(region.code), region);
    for (const alias of region.aliases) map.set(cleanKey(alias), region);
  }
  return map;
})();

export function findRegion(input: string | null | undefined): RegionEntry | null {
  if (!input) return null;
  return LOOKUP.get(cleanKey(input)) ?? null;
}

export function normalizeState(input: string | null | undefined): string | null {
  return findRegion(input)?.name ?? null;
}

export function isIndiaCountry(country: string | null | undefined): boolean {
  if (!country) return false;
  const k = cleanKey(country);
  return k === "india" || k === "in" || k === "ind" || k === "bharat";
}

export function formatDisplay(name: string, state: string): string {
  const trimmed = name.trim();
  if (state.toLowerCase() === trimmed.toLowerCase()) return `${trimmed}, India`;
  return `${trimmed}, ${state}, India`;
}

const CITY_RANK: Record<string, number> = {
  city: 0,
  town: 1,
  municipality: 2,
  district: 3,
  suburb: 4,
  village: 5,
  locality: 6,
  neighbourhood: 7,
  hamlet: 8,
};

export function dedupeAndSortPlaces(
  suggestions: PlaceSuggestion[],
  selectedState: string,
  query: string,
): PlaceSuggestion[] {
  const canonicalState = normalizeState(selectedState);
  if (!canonicalState) return [];

  const q = query.trim().toLowerCase();
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const out: PlaceSuggestion[] = [];

  for (const item of suggestions) {
    if (!item.name.trim()) continue;
    if (!isIndiaCountry(item.country)) continue;
    if (normalizeState(item.state) !== canonicalState) continue;

    const idKey = `${item.provider}:${item.providerPlaceId}`;
    if (seenIds.has(idKey)) continue;

    const districtKey = (item.district ?? "").trim().toLowerCase();
    const coordKey =
      typeof item.latitude === "number" && typeof item.longitude === "number"
        ? `${item.latitude.toFixed(2)},${item.longitude.toFixed(2)}`
        : "";
    const nameKey = `${item.name.trim().toLowerCase()}|${canonicalState.toLowerCase()}|${districtKey || coordKey}`;
    if (seenNames.has(nameKey)) continue;

    seenIds.add(idKey);
    seenNames.add(nameKey);
    out.push({
      ...item,
      name: item.name.trim(),
      state: canonicalState,
      country: "India",
      formattedAddress: item.formattedAddress || formatDisplay(item.name, canonicalState),
    });
  }

  return out.sort((a, b) => {
    if (q) {
      const aStarts = a.name.toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = b.name.toLowerCase().startsWith(q) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
    }
    const aRank = CITY_RANK[(a.placeType ?? "").toLowerCase()] ?? 20;
    const bRank = CITY_RANK[(b.placeType ?? "").toLowerCase()] ?? 20;
    if (aRank !== bRank) return aRank - bRank;
    return a.name.localeCompare(b.name);
  });
}


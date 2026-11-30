export type IndianRegionKind = "state" | "ut";

export type BoundingBox = readonly [number, number, number, number]; // [minLon, minLat, maxLon, maxLat]

export type IndianRegion = {
  name: string;
  code: string;
  kind: IndianRegionKind;
  aliases: readonly string[];
  bbox: BoundingBox;
};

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

export type SelectedLocation = {
  id?: string | null;
  name: string;
  state: string | null;
  country: string;
  formattedAddress?: string | null;
  provider?: string | null;
  providerPlaceId?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  isLegacy?: boolean;
};

/**
 * Complete canonical list of all 28 Indian States and 8 Union Territories (36 total).
 */
export const INDIAN_STATES_AND_UTS: readonly IndianRegion[] = [
  { name: "Andhra Pradesh", code: "AP", kind: "state", aliases: [], bbox: [76.7, 12.6, 84.8, 19.9] },
  { name: "Arunachal Pradesh", code: "AR", kind: "state", aliases: [], bbox: [91.5, 26.6, 97.4, 29.5] },
  { name: "Assam", code: "AS", kind: "state", aliases: [], bbox: [89.7, 24.1, 96.0, 28.0] },
  { name: "Bihar", code: "BR", kind: "state", aliases: [], bbox: [83.3, 24.2, 88.3, 27.6] },
  {
    name: "Chhattisgarh",
    code: "CG",
    kind: "state",
    aliases: ["Chattisgarh", "CT"],
    bbox: [80.2, 17.7, 84.4, 24.1],
  },
  { name: "Goa", code: "GA", kind: "state", aliases: [], bbox: [73.6, 14.8, 74.4, 15.8] },
  { name: "Gujarat", code: "GJ", kind: "state", aliases: [], bbox: [68.1, 20.1, 74.5, 24.7] },
  { name: "Haryana", code: "HR", kind: "state", aliases: [], bbox: [74.4, 27.6, 77.6, 30.9] },
  { name: "Himachal Pradesh", code: "HP", kind: "state", aliases: [], bbox: [75.5, 30.3, 79.1, 33.3] },
  { name: "Jharkhand", code: "JH", kind: "state", aliases: [], bbox: [83.3, 21.9, 87.9, 25.4] },
  { name: "Karnataka", code: "KA", kind: "state", aliases: [], bbox: [74.0, 11.5, 78.6, 18.5] },
  { name: "Kerala", code: "KL", kind: "state", aliases: [], bbox: [74.8, 8.2, 77.5, 12.8] },
  { name: "Madhya Pradesh", code: "MP", kind: "state", aliases: [], bbox: [74.0, 21.0, 82.8, 26.9] },
  { name: "Maharashtra", code: "MH", kind: "state", aliases: [], bbox: [72.6, 15.6, 80.9, 22.1] },
  { name: "Manipur", code: "MN", kind: "state", aliases: [], bbox: [93.0, 23.8, 94.8, 25.7] },
  { name: "Meghalaya", code: "ML", kind: "state", aliases: [], bbox: [89.8, 25.0, 92.8, 26.1] },
  { name: "Mizoram", code: "MZ", kind: "state", aliases: [], bbox: [92.2, 21.9, 93.5, 24.5] },
  { name: "Nagaland", code: "NL", kind: "state", aliases: [], bbox: [93.3, 25.1, 95.3, 27.1] },
  {
    name: "Odisha",
    code: "OD",
    kind: "state",
    aliases: ["Orissa", "OR"],
    bbox: [81.3, 17.7, 87.5, 22.6],
  },
  { name: "Punjab", code: "PB", kind: "state", aliases: [], bbox: [73.8, 29.5, 76.9, 32.6] },
  { name: "Rajasthan", code: "RJ", kind: "state", aliases: [], bbox: [69.4, 23.0, 78.3, 30.2] },
  { name: "Sikkim", code: "SK", kind: "state", aliases: [], bbox: [88.0, 27.0, 88.9, 28.2] },
  { name: "Tamil Nadu", code: "TN", kind: "state", aliases: [], bbox: [76.2, 8.0, 80.4, 13.6] },
  {
    name: "Telangana",
    code: "TS",
    kind: "state",
    aliases: ["TG"],
    bbox: [77.2, 15.8, 81.3, 19.9],
  },
  { name: "Tripura", code: "TR", kind: "state", aliases: [], bbox: [91.1, 22.9, 92.4, 24.5] },
  { name: "Uttar Pradesh", code: "UP", kind: "state", aliases: [], bbox: [77.0, 23.8, 84.7, 30.4] },
  {
    name: "Uttarakhand",
    code: "UK",
    kind: "state",
    aliases: ["Uttaranchal", "UA", "UT"],
    bbox: [77.5, 28.7, 81.1, 31.5],
  },
  { name: "West Bengal", code: "WB", kind: "state", aliases: [], bbox: [85.8, 21.5, 89.9, 27.3] },
  {
    name: "Andaman and Nicobar Islands",
    code: "AN",
    kind: "ut",
    aliases: ["Andaman & Nicobar Islands", "Andaman and Nicobar", "Andaman & Nicobar"],
    bbox: [92.1, 6.7, 94.0, 13.7],
  },
  { name: "Chandigarh", code: "CH", kind: "ut", aliases: [], bbox: [76.6, 30.6, 76.9, 30.8] },
  {
    name: "Dadra and Nagar Haveli and Daman and Diu",
    code: "DN",
    kind: "ut",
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
    kind: "ut",
    aliases: ["NCT of Delhi", "National Capital Territory of Delhi", "Delhi NCR", "New Delhi"],
    bbox: [76.8, 28.4, 77.4, 28.9],
  },
  {
    name: "Jammu and Kashmir",
    code: "JK",
    kind: "ut",
    aliases: ["Jammu & Kashmir"],
    bbox: [73.7, 32.2, 76.9, 34.8],
  },
  { name: "Ladakh", code: "LA", kind: "ut", aliases: [], bbox: [75.5, 32.2, 79.9, 36.2] },
  { name: "Lakshadweep", code: "LD", kind: "ut", aliases: [], bbox: [71.6, 8.2, 74.0, 12.5] },
  {
    name: "Puducherry",
    code: "PY",
    kind: "ut",
    aliases: ["Pondicherry"],
    bbox: [75.5, 10.9, 82.3, 16.8],
  },
] as const;

function cleanRegionKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[.,]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const REGION_BY_KEY: ReadonlyMap<string, IndianRegion> = (() => {
  const map = new Map<string, IndianRegion>();
  for (const region of INDIAN_STATES_AND_UTS) {
    map.set(cleanRegionKey(region.name), region);
    map.set(cleanRegionKey(region.code), region);
    for (const alias of region.aliases) {
      map.set(cleanRegionKey(alias), region);
    }
  }
  return map;
})();

export function findIndianRegion(input: string | null | undefined): IndianRegion | null {
  if (!input) return null;
  const cleaned = cleanRegionKey(input);
  if (!cleaned) return null;
  return REGION_BY_KEY.get(cleaned) ?? null;
}

export function normalizeIndianState(input: string | null | undefined): string | null {
  return findIndianRegion(input)?.name ?? null;
}

export function getRegionBbox(input: string | null | undefined): BoundingBox | null {
  return findIndianRegion(input)?.bbox ?? null;
}

export function matchesSelectedState(
  candidateState: string | null | undefined,
  selectedState: string | null | undefined,
): boolean {
  const canonicalCandidate = normalizeIndianState(candidateState);
  const canonicalSelected = normalizeIndianState(selectedState);
  if (!canonicalCandidate || !canonicalSelected) return false;
  return canonicalCandidate === canonicalSelected;
}

export function isIndianCountry(country: string | null | undefined): boolean {
  if (!country) return false;
  const key = cleanRegionKey(country);
  return key === "india" || key === "in" || key === "ind" || key === "bharat";
}

export function formatPlaceDisplay(place: {
  name: string;
  state?: string | null;
  country?: string | null;
}): string {
  const name = place.name.trim();
  const canonicalState = normalizeIndianState(place.state) ?? place.state?.trim() ?? "";
  const country = place.country?.trim() || "India";
  const parts = [name];
  if (canonicalState && canonicalState.toLowerCase() !== name.toLowerCase()) {
    parts.push(canonicalState);
  }
  parts.push(country);
  return parts.filter(Boolean).join(", ");
}

export function buildDisambiguatedSubtitle(place: {
  name: string;
  state?: string | null;
  district?: string | null;
  placeType?: string | null;
  formattedAddress?: string | null;
}): string | null {
  const canonicalState = normalizeIndianState(place.state) ?? place.state?.trim() ?? "";
  const bits: string[] = [];
  if (
    place.district &&
    place.district.trim().toLowerCase() !== place.name.trim().toLowerCase() &&
    place.district.trim().toLowerCase() !== canonicalState.toLowerCase()
  ) {
    bits.push(place.district.trim());
  }
  if (place.placeType && place.placeType.trim()) {
    bits.push(place.placeType.trim());
  }
  if (bits.length > 0) return bits.join(" · ");
  const addr = place.formattedAddress?.trim();
  return addr || null;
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

export function filterAndDedupePlaces(
  suggestions: readonly PlaceSuggestion[],
  selectedState: string,
  query = "",
): PlaceSuggestion[] {
  const canonicalSelected = normalizeIndianState(selectedState);
  if (!canonicalSelected) return [];

  const q = query.trim().toLowerCase();
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const filtered: PlaceSuggestion[] = [];

  for (const item of suggestions) {
    if (!item.name || !item.name.trim()) continue;
    if (!isIndianCountry(item.country)) continue;
    if (!matchesSelectedState(item.state, canonicalSelected)) continue;

    const normalizedState = normalizeIndianState(item.state) ?? canonicalSelected;
    const providerKey = item.providerPlaceId
      ? `${item.provider}:${item.providerPlaceId}`
      : "";
    if (providerKey && seenIds.has(providerKey)) continue;

    const districtKey = (item.district ?? "").trim().toLowerCase();
    const coordKey =
      typeof item.latitude === "number" && typeof item.longitude === "number"
        ? `${item.latitude.toFixed(2)},${item.longitude.toFixed(2)}`
        : "";
    const nameKey = `${item.name.trim().toLowerCase()}|${normalizedState.toLowerCase()}|${districtKey || coordKey}`;
    if (seenNames.has(nameKey)) continue;

    if (providerKey) seenIds.add(providerKey);
    seenNames.add(nameKey);

    filtered.push({
      ...item,
      name: item.name.trim(),
      state: normalizedState,
      country: "India",
      formattedAddress:
        item.formattedAddress?.trim() ||
        formatPlaceDisplay({
          name: item.name,
          state: normalizedState,
          country: "India",
        }),
    });
  }

  return filtered.sort((a, b) => {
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

export function validateSelectedLocation(params: {
  label: string;
  selectedState: string | null;
  selectedPlace: SelectedLocation | null;
  required?: boolean;
}): string | null {
  const { label, selectedState, selectedPlace, required = false } = params;

  if (!selectedPlace) {
    if (!required && !selectedState) return null;
    if (!selectedState) return `Select a state and place for ${label}.`;
    return `Select a verified place suggestion for ${label}.`;
  }

  if (!selectedPlace.name.trim()) {
    return `Select a valid place for ${label}.`;
  }

  if (selectedPlace.isLegacy) {
    if (selectedState && selectedPlace.state && !matchesSelectedState(selectedPlace.state, selectedState)) {
      return `${label} does not match the selected state. Please pick a new place.`;
    }
    return null;
  }

  const canonicalState = normalizeIndianState(selectedState);
  if (!canonicalState) {
    return `Select a state for ${label}.`;
  }

  if (!selectedPlace.providerPlaceId || !selectedPlace.provider) {
    return `Pick a verified suggestion from the list for ${label}.`;
  }

  if (!matchesSelectedState(selectedPlace.state, canonicalState)) {
    return `${label} must belong to ${canonicalState}.`;
  }

  return null;
}

export type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_id?: number;
    osm_type?: string;
    osm_key?: string;
    osm_value?: string;
    type?: string;
    name?: string;
    city?: string;
    county?: string;
    district?: string;
    state?: string;
    country?: string;
  };
};

const BLOCKED_PHOTON_TYPES = new Set([
  "state",
  "country",
  "industrial",
  "commercial",
  "retail",
  "company",
  "office",
  "house",
]);

const ALLOWED_DESTINATION_OSM_VALUES = new Set([
  "city",
  "town",
  "village",
  "municipality",
  "suburb",
  "locality",
  "neighbourhood",
  "hamlet",
  "district",
  "place_of_worship",
  "temple",
  "peak",
  "attraction",
  "religious",
  "monument",
]);

const ALLOWED_CITY_OSM_VALUES = new Set([
  "city",
  "town",
  "village",
  "municipality",
  "suburb",
  "locality",
  "neighbourhood",
  "hamlet",
  "district",
  "quarter",
]);

export function parsePhotonFeatures(
  features: readonly PhotonFeature[],
  selectedState: string,
  query: string,
  kind: LocationFieldKind = "city",
): PlaceSuggestion[] {
  const canonicalState = normalizeIndianState(selectedState);
  if (!canonicalState) return [];

  const allowedOsmValues = kind === "destination" ? ALLOWED_DESTINATION_OSM_VALUES : ALLOWED_CITY_OSM_VALUES;
  const mapped: PlaceSuggestion[] = [];

  for (const feature of features) {
    const props = feature.properties;
    if (!props?.name) continue;
    if (!isIndianCountry(props.country)) continue;
    if (!matchesSelectedState(props.state, canonicalState)) continue;

    const featureType = (props.type ?? "").toLowerCase();
    const osmValue = (props.osm_value ?? "").toLowerCase();
    if (BLOCKED_PHOTON_TYPES.has(featureType) && osmValue !== "place_of_worship") continue;
    if (osmValue && !allowedOsmValues.has(osmValue)) continue;

    const coords = feature.geometry?.coordinates;
    const lon = Array.isArray(coords) && typeof coords[0] === "number" ? coords[0] : null;
    const lat = Array.isArray(coords) && typeof coords[1] === "number" ? coords[1] : null;
    const district =
      props.district ||
      props.county ||
      (props.city && props.city.toLowerCase() !== props.name.toLowerCase() ? props.city : null);

    mapped.push({
      name: props.name.trim(),
      state: canonicalState,
      country: "India",
      district: district ?? null,
      placeType: osmValue || featureType || null,
      formattedAddress: formatPlaceDisplay({
        name: props.name,
        state: canonicalState,
        country: "India",
      }),
      provider: "osm_photon",
      providerPlaceId: `${props.osm_type ?? "N"}${props.osm_id ?? props.name.trim().toLowerCase()}`,
      latitude: lat,
      longitude: lon,
    });
  }

  return filterAndDedupePlaces(mapped, canonicalState, query);
}

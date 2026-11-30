import { handleCors } from "../_shared/cors.ts";
import { jsonError, jsonResponse } from "../_shared/errors.ts";
import {
  dedupeAndSortPlaces,
  findRegion,
  formatDisplay,
  isIndiaCountry,
  normalizeState,
  type LocationFieldKind,
  type PlaceSuggestion,
} from "../_shared/indian-locations.ts";
import { createUserClient } from "../_shared/supabase-admin.ts";

type RequestBody = {
  state?: string;
  query?: string;
  kind?: LocationFieldKind;
};

type GooglePrediction = {
  place_id: string;
  structured_formatting?: { main_text?: string };
  description?: string;
  types?: string[];
};

type GoogleAddressComponent = {
  long_name: string;
  short_name: string;
  types: string[];
};

type GooglePlaceDetails = {
  result?: {
    place_id?: string;
    name?: string;
    formatted_address?: string;
    address_components?: GoogleAddressComponent[];
    geometry?: { location?: { lat?: number; lng?: number } };
  };
};

type GeoapifyFeature = {
  properties?: {
    place_id?: string;
    name?: string;
    city?: string;
    town?: string;
    village?: string;
    suburb?: string;
    county?: string;
    state_district?: string;
    state?: string;
    country?: string;
    formatted?: string;
    result_type?: string;
    lat?: number;
    lon?: number;
  };
};

type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_id?: number;
    osm_type?: string;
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

const CITY_OSM_VALUES = new Set([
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

const DEST_OSM_VALUES = new Set([
  ...CITY_OSM_VALUES,
  "place_of_worship",
  "temple",
  "peak",
  "attraction",
  "religious",
  "monument",
]);

async function searchGooglePlaces(
  apiKey: string,
  stateName: string,
  query: string,
): Promise<PlaceSuggestion[]> {
  const input = `${query}, ${stateName}`;
  const autoUrl =
    "https://maps.googleapis.com/maps/api/place/autocomplete/json" +
    `?input=${encodeURIComponent(input)}` +
    "&components=country:in" +
    "&types=geocode" +
    "&language=en" +
    `&key=${encodeURIComponent(apiKey)}`;

  const autoRes = await fetch(autoUrl);
  if (!autoRes.ok) throw new Error(`Google Places error (${autoRes.status})`);
  const autoData = (await autoRes.json()) as {
    status?: string;
    error_message?: string;
    predictions?: GooglePrediction[];
  };

  if (autoData.status && autoData.status !== "OK" && autoData.status !== "ZERO_RESULTS") {
    throw new Error(autoData.error_message || `Google Places status: ${autoData.status}`);
  }

  const predictions = (autoData.predictions ?? []).slice(0, 8);
  const detailsList = await Promise.all(
    predictions.map(async (pred) => {
      const detailsUrl =
        "https://maps.googleapis.com/maps/api/place/details/json" +
        `?place_id=${encodeURIComponent(pred.place_id)}` +
        "&fields=place_id,name,formatted_address,address_components,geometry" +
        "&language=en" +
        `&key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(detailsUrl);
      if (!res.ok) return null;
      const body = (await res.json()) as GooglePlaceDetails;
      return { pred, details: body.result };
    }),
  );

  const out: PlaceSuggestion[] = [];
  for (const row of detailsList) {
    if (!row?.details) continue;
    const comps = row.details.address_components ?? [];
    const countryComp = comps.find((c) => c.types.includes("country"));
    const stateComp = comps.find((c) => c.types.includes("administrative_area_level_1"));
    const districtComp = comps.find((c) => c.types.includes("administrative_area_level_2"));

    const country = countryComp?.long_name ?? "";
    const resolvedState = normalizeState(stateComp?.long_name);
    if (!isIndiaCountry(country) || resolvedState !== stateName) continue;

    const name = (row.details.name || row.pred.structured_formatting?.main_text || "").trim();
    if (!name) continue;

    out.push({
      name,
      state: stateName,
      country: "India",
      district: districtComp?.long_name ?? null,
      placeType: row.pred.types?.[0] ?? null,
      formattedAddress: formatDisplay(name, stateName),
      provider: "google_places",
      providerPlaceId: row.details.place_id || row.pred.place_id,
      latitude: row.details.geometry?.location?.lat ?? null,
      longitude: row.details.geometry?.location?.lng ?? null,
    });
  }

  return dedupeAndSortPlaces(out, stateName, query);
}

async function searchGeoapify(
  apiKey: string,
  stateName: string,
  query: string,
): Promise<PlaceSuggestion[]> {
  const url =
    "https://api.geoapify.com/v1/geocode/autocomplete" +
    `?text=${encodeURIComponent(`${query}, ${stateName}`)}` +
    "&filter=countrycode:in" +
    "&lang=en" +
    "&limit=15" +
    `&apiKey=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Geoapify error (${res.status})`);
  const data = (await res.json()) as { features?: GeoapifyFeature[] };

  const out: PlaceSuggestion[] = [];
  for (const f of data.features ?? []) {
    const p = f.properties;
    if (!p?.place_id) continue;
    const placeState = normalizeState(p.state);
    if (!isIndiaCountry(p.country) || placeState !== stateName) continue;

    const name = (p.city || p.town || p.village || p.suburb || p.name || "").trim();
    if (!name || name.toLowerCase() === stateName.toLowerCase()) continue;

    out.push({
      name,
      state: stateName,
      country: "India",
      district: p.state_district || p.county || null,
      placeType: p.result_type ?? null,
      formattedAddress: formatDisplay(name, stateName),
      provider: "geoapify",
      providerPlaceId: p.place_id,
      latitude: typeof p.lat === "number" ? p.lat : null,
      longitude: typeof p.lon === "number" ? p.lon : null,
    });
  }

  return dedupeAndSortPlaces(out, stateName, query);
}

async function queryPhotonUrl(url: string): Promise<PhotonFeature[]> {
  const res = await fetch(url, {
    headers: { "User-Agent": "JainVerse/1.0 (Organiser Location Autocomplete)" },
  });
  if (!res.ok) throw new Error(`Places search unavailable (${res.status})`);
  const data = (await res.json()) as { features?: PhotonFeature[] };
  return data.features ?? [];
}

function mapPhotonFeatures(
  features: PhotonFeature[],
  stateName: string,
  kind: LocationFieldKind,
): PlaceSuggestion[] {
  const allowedOsm = kind === "destination" ? DEST_OSM_VALUES : CITY_OSM_VALUES;
  const out: PlaceSuggestion[] = [];

  for (const f of features) {
    const p = f.properties;
    if (!p?.name) continue;
    if (!isIndiaCountry(p.country) || normalizeState(p.state) !== stateName) continue;

    const featureType = (p.type ?? "").toLowerCase();
    const osmValue = (p.osm_value ?? "").toLowerCase();
    if (BLOCKED_PHOTON_TYPES.has(featureType) && osmValue !== "place_of_worship") continue;
    if (osmValue && !allowedOsm.has(osmValue)) continue;

    const coords = f.geometry?.coordinates;
    const lon = Array.isArray(coords) && typeof coords[0] === "number" ? coords[0] : null;
    const lat = Array.isArray(coords) && typeof coords[1] === "number" ? coords[1] : null;
    const district =
      p.district ||
      p.county ||
      (p.city && p.city.toLowerCase() !== p.name.toLowerCase() ? p.city : null);

    out.push({
      name: p.name.trim(),
      state: stateName,
      country: "India",
      district: district ?? null,
      placeType: osmValue || featureType || null,
      formattedAddress: formatDisplay(p.name, stateName),
      provider: "osm_photon",
      providerPlaceId: `${p.osm_type ?? "N"}${p.osm_id ?? p.name.trim().toLowerCase()}`,
      latitude: lat,
      longitude: lon,
    });
  }

  return out;
}

async function searchPhoton(
  stateName: string,
  query: string,
  kind: LocationFieldKind,
): Promise<PlaceSuggestion[]> {
  const region = findRegion(stateName);
  const bboxParam = region ? `&bbox=${region.bbox.join(",")}` : "";

  const primaryUrl =
    "https://photon.komoot.io/api/" +
    `?q=${encodeURIComponent(query)}` +
    bboxParam +
    "&layer=city&layer=locality&limit=30&lang=en";

  const primaryFeatures = await queryPhotonUrl(primaryUrl);
  let mapped = mapPhotonFeatures(primaryFeatures, stateName, kind);

  // For destinations (like temples/hills) or short queries with few city/locality hits,
  // retry without the strict layer filter inside the same state bounding box.
  if (kind === "destination" && mapped.length < 3 && query.trim().length >= 3) {
    const landmarkUrl =
      "https://photon.komoot.io/api/" +
      `?q=${encodeURIComponent(query)}` +
      bboxParam +
      "&limit=25&lang=en";
    const extraFeatures = await queryPhotonUrl(landmarkUrl);
    mapped = [...mapped, ...mapPhotonFeatures(extraFeatures, stateName, kind)];
  }

  return dedupeAndSortPlaces(mapped, stateName, query).slice(0, 12);
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== "POST") return jsonError("Method not allowed", 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return jsonError("Missing authorization", 401);

  const userClient = createUserClient(authHeader);
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData.user) return jsonError("Unauthorized", 401);

  let body: RequestBody;
  try {
    body = (await req.json()) as RequestBody;
  } catch {
    return jsonError("Invalid JSON request body", 400);
  }

  const region = findRegion(body.state);
  if (!region) {
    return jsonError("Select a valid Indian state or union territory first.", 400);
  }

  const query = (body.query ?? "").trim();
  if (!query) {
    return jsonResponse({
      suggestions: [],
      provider: "none",
      attribution: null,
    });
  }

  const kind: LocationFieldKind = body.kind === "destination" ? "destination" : "city";

  try {
    const googleKey = Deno.env.get("GOOGLE_PLACES_API_KEY")?.trim();
    if (googleKey) {
      const suggestions = await searchGooglePlaces(googleKey, region.name, query);
      return jsonResponse({
        suggestions,
        provider: "google_places",
        attribution: "Powered by Google",
      });
    }

    const geoapifyKey = Deno.env.get("GEOAPIFY_API_KEY")?.trim();
    if (geoapifyKey) {
      const suggestions = await searchGeoapify(geoapifyKey, region.name, query);
      return jsonResponse({
        suggestions,
        provider: "geoapify",
        attribution: "Powered by Geoapify | © OpenStreetMap contributors",
      });
    }

    const suggestions = await searchPhoton(region.name, query, kind);
    return jsonResponse({
      suggestions,
      provider: "osm_photon",
      attribution: "Place data © OpenStreetMap contributors (Photon)",
    });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Could not fetch place suggestions.", 502);
  }
});


import {
  formatPlaceDisplay,
  getRegionBbox,
  matchesSelectedState,
  normalizeIndianState,
  parsePhotonFeatures,
  type LocationFieldKind,
  type PhotonFeature,
  type PlaceSuggestion,
  type SelectedLocation,
} from "@jain-yatra/shared";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";

export type PlaceAutocompleteResult = {
  suggestions: PlaceSuggestion[];
  provider: string;
  attribution: string | null;
};

let edgeFunctionMissing = false;

type DbLocationRow = {
  id: string;
  name: string;
  state: string | null;
  country: string | null;
  provider: string | null;
  provider_place_id: string | null;
  formatted_address: string | null;
  latitude: number | null;
  longitude: number | null;
};

const CLIENT_GEOCODE_HEADERS = {
  Accept: "application/json",
  "User-Agent": "JainVerse/1.0 (https://jainyatra.app)",
};

type OpenMeteoPlace = {
  id: number;
  name: string;
  latitude?: number;
  longitude?: number;
  country?: string;
  country_code?: string;
  admin1?: string;
  admin2?: string;
  feature_code?: string;
};

async function searchOpenMeteoFallback(
  stateName: string,
  query: string,
  signal?: AbortSignal,
): Promise<PlaceAutocompleteResult> {
  const url =
    "https://geocoding-api.open-meteo.com/v1/search" +
    `?name=${encodeURIComponent(query)}` +
    "&count=25&language=en&format=json&countryCode=IN";

  const res = await fetch(url, { signal, headers: CLIENT_GEOCODE_HEADERS });
  if (!res.ok) {
    throw new Error(`Could not fetch place suggestions (${res.status}).`);
  }

  const data = (await res.json()) as { results?: OpenMeteoPlace[] };
  const suggestions: PlaceSuggestion[] = [];
  const seen = new Set<string>();

  for (const item of data.results ?? []) {
    if ((item.country_code ?? "").toUpperCase() !== "IN") continue;
    if (!item.admin1 || !matchesSelectedState(item.admin1, stateName)) continue;

    const canonical = normalizeIndianState(item.admin1) ?? stateName;
    const key = `${item.name.toLowerCase()}::${canonical.toLowerCase()}::${(item.admin2 ?? "").toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);

    suggestions.push({
      name: item.name,
      state: canonical,
      country: "India",
      district: item.admin2 ?? null,
      placeType: item.feature_code ?? null,
      formattedAddress: formatPlaceDisplay({
        name: item.name,
        state: canonical,
        country: "India",
      }),
      provider: "open_meteo",
      providerPlaceId: `open_meteo:${item.id}`,
      latitude: typeof item.latitude === "number" ? item.latitude : null,
      longitude: typeof item.longitude === "number" ? item.longitude : null,
    });
    if (suggestions.length >= 12) break;
  }

  return {
    suggestions,
    provider: "open_meteo",
    attribution: "Place data © GeoNames / Open-Meteo",
  };
}

async function searchSupabaseLocationsFallback(
  stateName: string,
  query: string,
  kind: LocationFieldKind,
): Promise<PlaceAutocompleteResult> {
  const table = kind === "city" ? "cities" : "destinations";
  const { data, error } = await supabase
    .from(table)
    .select("id, name, state, country, provider, provider_place_id, formatted_address, latitude, longitude")
    .eq("is_active", true)
    .ilike("name", `%${query}%`)
    .order("name")
    .limit(20);

  if (error || !data) {
    return { suggestions: [], provider: "none", attribution: null };
  }

  const suggestions: PlaceSuggestion[] = [];
  for (const row of data as DbLocationRow[]) {
    if (row.state && !matchesSelectedState(row.state, stateName)) continue;
    const canonical = normalizeIndianState(row.state) ?? stateName;
    suggestions.push({
      name: row.name,
      state: canonical,
      country: row.country || "India",
      formattedAddress:
        row.formatted_address ||
        formatPlaceDisplay({ name: row.name, state: canonical, country: row.country || "India" }),
      provider: row.provider || "jainverse_db",
      providerPlaceId: row.provider_place_id || `db:${row.id}`,
      latitude: row.latitude,
      longitude: row.longitude,
    });
  }

  return {
    suggestions: suggestions.slice(0, 12),
    provider: "jainverse_db",
    attribution: null,
  };
}

async function searchPhotonClientFallback(
  stateName: string,
  query: string,
  kind: LocationFieldKind,
  signal?: AbortSignal,
): Promise<PlaceAutocompleteResult> {
  const bbox = getRegionBbox(stateName);
  const bboxParam = bbox ? `&bbox=${bbox.join(",")}` : "";
  const url =
    "https://photon.komoot.io/api/" +
    `?q=${encodeURIComponent(query)}` +
    bboxParam +
    "&layer=city&layer=locality&limit=30&lang=en";

  try {
    const res = await fetch(url, { signal, headers: CLIENT_GEOCODE_HEADERS });
    if (res.ok) {
      const data = (await res.json()) as { features?: PhotonFeature[] };
      let suggestions = parsePhotonFeatures(data.features ?? [], stateName, query, kind);

      if (kind === "destination" && suggestions.length < 3 && query.trim().length >= 3) {
        const landmarkUrl =
          "https://photon.komoot.io/api/" +
          `?q=${encodeURIComponent(query)}` +
          bboxParam +
          "&limit=25&lang=en";
        const extraRes = await fetch(landmarkUrl, { signal, headers: CLIENT_GEOCODE_HEADERS });
        if (extraRes.ok) {
          const extraData = (await extraRes.json()) as { features?: PhotonFeature[] };
          suggestions = parsePhotonFeatures(
            [...(data.features ?? []), ...(extraData.features ?? [])],
            stateName,
            query,
            kind,
          );
        }
      }

      return {
        suggestions: suggestions.slice(0, 12),
        provider: "osm_photon",
        attribution: "Place data © OpenStreetMap contributors (Photon)",
      };
    }
  } catch (err) {
    if (signal?.aborted) throw err;
  }

  try {
    return await searchOpenMeteoFallback(stateName, query, signal);
  } catch (err) {
    if (signal?.aborted) throw err;
    const dbFallback = await searchSupabaseLocationsFallback(stateName, query, kind);
    if (dbFallback.suggestions.length > 0) return dbFallback;
    throw err;
  }
}

export async function searchIndianPlaces(params: {
  state: string;
  query: string;
  kind?: LocationFieldKind;
  signal?: AbortSignal;
}): Promise<PlaceAutocompleteResult> {
  const canonicalState = normalizeIndianState(params.state);
  if (!canonicalState) {
    throw new Error("Select a valid Indian state or union territory first.");
  }

  const trimmedQuery = params.query.trim();
  if (!trimmedQuery) {
    return { suggestions: [], provider: "none", attribution: null };
  }

  const kind: LocationFieldKind = params.kind ?? "city";

  if (edgeFunctionMissing) {
    return await searchPhotonClientFallback(canonicalState, trimmedQuery, kind, params.signal);
  }

  const { data, error } = await supabase.functions.invoke<PlaceAutocompleteResult>(
    "places-autocomplete",
    {
      body: {
        state: canonicalState,
        query: trimmedQuery,
        kind,
      },
    },
  );

  if (params.signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  if (error) {
    if (error instanceof FunctionsHttpError) {
      const status = error.context?.status;
      let payload: { error?: string; message?: string; code?: string } | null = null;
      try {
        payload = (await error.context.json()) as { error?: string; message?: string; code?: string };
      } catch {
        payload = null;
      }
      const errText = `${payload?.code ?? ""} ${payload?.message ?? ""} ${payload?.error ?? ""}`.toLowerCase();
      if (
        status === 404 ||
        errText.includes("not_found") ||
        errText.includes("requested function was not found")
      ) {
        edgeFunctionMissing = true;
        return await searchPhotonClientFallback(canonicalState, trimmedQuery, kind, params.signal);
      }
      throw new Error(payload?.error || payload?.message || error.message);
    }

    const msg = error.message.toLowerCase();
    if (msg.includes("404") || msg.includes("not found") || msg.includes("requested function")) {
      edgeFunctionMissing = true;
      return await searchPhotonClientFallback(canonicalState, trimmedQuery, kind, params.signal);
    }
    throw new Error(error.message);
  }

  if (!data || !Array.isArray(data.suggestions)) {
    throw new Error("Invalid response from places search.");
  }

  return data;
}

export async function fetchSavedLocation(
  kind: LocationFieldKind,
  id: string | null | undefined,
): Promise<{ state: string | null; place: SelectedLocation } | null> {
  if (!id) return null;
  const table = kind === "city" ? "cities" : "destinations";
  const { data, error } = await supabase
    .from(table)
    .select("id, name, state, country, provider, provider_place_id, formatted_address, latitude, longitude")
    .eq("id", id)
    .maybeSingle();

  if (error || !data) return null;
  const row = data as DbLocationRow;
  const canonicalState = normalizeIndianState(row.state);

  return {
    state: canonicalState,
    place: {
      id: row.id,
      name: row.name,
      state: canonicalState ?? row.state ?? null,
      country: row.country || "India",
      formattedAddress:
        row.formatted_address ||
        formatPlaceDisplay({
          name: row.name,
          state: canonicalState ?? row.state,
          country: row.country || "India",
        }),
      provider: row.provider,
      providerPlaceId: row.provider_place_id,
      latitude: row.latitude,
      longitude: row.longitude,
      isLegacy: !row.provider_place_id,
    },
  };
}

export async function resolveLocationId(
  kind: LocationFieldKind,
  place: SelectedLocation | null,
): Promise<string | null> {
  if (!place) return null;
  if (place.isLegacy && place.id) return place.id;
  if (place.id && place.providerPlaceId) return place.id;

  const fn = kind === "city" ? "resolve_or_create_city" : "resolve_or_create_destination";
  return await rpc<string>(fn, {
    p_name: place.name,
    p_state: place.state,
    p_country: place.country || "India",
    p_provider: place.provider,
    p_provider_place_id: place.providerPlaceId,
    p_formatted_address: place.formattedAddress ?? null,
    p_latitude: place.latitude ?? null,
    p_longitude: place.longitude ?? null,
  });
}


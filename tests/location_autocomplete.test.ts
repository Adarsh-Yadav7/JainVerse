import assert from "node:assert/strict";
import test from "node:test";
import {
  buildDisambiguatedSubtitle,
  filterAndDedupePlaces,
  formatPlaceDisplay,
  getRegionBbox,
  INDIAN_STATES_AND_UTS,
  matchesSelectedState,
  normalizeIndianState,
  parsePhotonFeatures,
  validateSelectedLocation,
  type PhotonFeature,
  type PlaceSuggestion,
} from "../packages/shared/src/locations.ts";

test("includes all 28 Indian states and 8 union territories without duplicates", () => {
  const states = INDIAN_STATES_AND_UTS.filter((item) => item.kind === "state");
  const uts = INDIAN_STATES_AND_UTS.filter((item) => item.kind === "ut");

  assert.equal(states.length, 28);
  assert.equal(uts.length, 8);
  assert.equal(INDIAN_STATES_AND_UTS.length, 36);

  const uniqueNames = new Set(INDIAN_STATES_AND_UTS.map((item) => item.name));
  assert.equal(uniqueNames.size, 36);
});

test("normalizes Indian state aliases and checks state matches", () => {
  assert.equal(normalizeIndianState("Madhya Pradesh"), "Madhya Pradesh");
  assert.equal(normalizeIndianState("NCT of Delhi"), "Delhi");
  assert.equal(normalizeIndianState("Orissa"), "Odisha");
  assert.equal(normalizeIndianState("Pondicherry"), "Puducherry");
  assert.equal(normalizeIndianState("Jammu & Kashmir"), "Jammu and Kashmir");
  assert.equal(normalizeIndianState("Daman & Diu"), "Dadra and Nagar Haveli and Daman and Diu");
  assert.equal(normalizeIndianState("MP"), "Madhya Pradesh");
  assert.equal(normalizeIndianState("California"), null);

  assert.equal(matchesSelectedState("NCT of Delhi", "Delhi"), true);
  assert.equal(matchesSelectedState("Maharashtra", "Madhya Pradesh"), false);
  assert.ok(getRegionBbox("Madhya Pradesh"));
});

test("formats display labels and disambiguating subtitles clearly", () => {
  assert.equal(
    formatPlaceDisplay({ name: "Indore", state: "Madhya Pradesh", country: "India" }),
    "Indore, Madhya Pradesh, India",
  );
  assert.equal(
    formatPlaceDisplay({ name: "Chandigarh", state: "Chandigarh", country: "India" }),
    "Chandigarh, India",
  );
  assert.equal(
    buildDisambiguatedSubtitle({
      name: "Sonagiri",
      state: "Madhya Pradesh",
      district: "Datia",
      placeType: "village",
    }),
    "Datia · village",
  );
});

test("filters out mismatched states/countries, dedupes duplicates, and preserves distinct places", () => {
  const raw: PlaceSuggestion[] = [
    {
      name: "Indore",
      state: "Madhya Pradesh",
      country: "India",
      district: "Indore",
      placeType: "city",
      formattedAddress: "Indore, Madhya Pradesh, India",
      provider: "osm_photon",
      providerPlaceId: "N1",
      latitude: 22.7196,
      longitude: 75.8577,
    },
    {
      name: "Indore",
      state: "Madhya Pradesh",
      country: "India",
      district: "Indore",
      placeType: "city",
      formattedAddress: "Indore, Madhya Pradesh, India",
      provider: "osm_photon",
      providerPlaceId: "N1",
      latitude: 22.7196,
      longitude: 75.8577,
    },
    {
      name: "Indargarh",
      state: "Rajasthan",
      country: "India",
      district: "Bundi",
      placeType: "town",
      formattedAddress: "Indargarh, Rajasthan, India",
      provider: "osm_photon",
      providerPlaceId: "N2",
      latitude: 25.7,
      longitude: 76.1,
    },
    {
      name: "Indergarh",
      state: "Madhya Pradesh",
      country: "India",
      district: "Datia",
      placeType: "town",
      formattedAddress: "Indergarh, Madhya Pradesh, India",
      provider: "osm_photon",
      providerPlaceId: "N3",
      latitude: 25.9,
      longitude: 78.2,
    },
    {
      name: "Indore",
      state: "Madhya Pradesh",
      country: "United States",
      district: "Monongalia",
      placeType: "locality",
      formattedAddress: "Indore, United States",
      provider: "osm_photon",
      providerPlaceId: "N4",
      latitude: 38.4,
      longitude: -81.1,
    },
  ];

  const results = filterAndDedupePlaces(raw, "Madhya Pradesh", "Ind");
  assert.equal(results.length, 2);
  assert.equal(results[0].name, "Indore");
  assert.equal(results[1].name, "Indergarh");
});

test("Photon parser filters non-city noise while allowing destination temples", () => {
  const features: PhotonFeature[] = [
    {
      geometry: { coordinates: [77.5, 23.8] },
      properties: {
        osm_id: 1,
        osm_type: "R",
        type: "state",
        osm_value: "state",
        name: "Madhya Pradesh",
        country: "India",
      },
    },
    {
      geometry: { coordinates: [75.8, 22.7] },
      properties: {
        osm_id: 2,
        osm_type: "W",
        type: "house",
        osm_value: "university",
        name: "IIM Indore",
        state: "Madhya Pradesh",
        country: "India",
      },
    },
    {
      geometry: { coordinates: [78.37, 25.72] },
      properties: {
        osm_id: 3,
        osm_type: "N",
        type: "city",
        osm_value: "village",
        name: "Sonagiri",
        county: "Badoni Tahsil",
        state: "Madhya Pradesh",
        country: "India",
      },
    },
    {
      geometry: { coordinates: [71.79, 21.48] },
      properties: {
        osm_id: 4,
        osm_type: "W",
        type: "other",
        osm_value: "religious",
        name: "Palitana Temple Complex",
        county: "Palitana Taluka",
        state: "Gujarat",
        country: "India",
      },
    },
  ];

  const mpCities = parsePhotonFeatures(features, "Madhya Pradesh", "Son", "city");
  assert.equal(mpCities.length, 1);
  assert.equal(mpCities[0].name, "Sonagiri");

  const gujaratDestinations = parsePhotonFeatures(features, "Gujarat", "Pal", "destination");
  assert.equal(gujaratDestinations.length, 1);
  assert.equal(gujaratDestinations[0].name, "Palitana Temple Complex");
});

test("location validation enforces state selection, verified suggestions, and legacy compatibility", () => {
  assert.equal(
    validateSelectedLocation({
      label: "Public city",
      selectedState: null,
      selectedPlace: null,
      required: false,
    }),
    null,
  );

  assert.match(
    validateSelectedLocation({
      label: "Starting city",
      selectedState: null,
      selectedPlace: null,
      required: true,
    }) ?? "",
    /Select a state and place/,
  );

  assert.match(
    validateSelectedLocation({
      label: "Starting city",
      selectedState: "Gujarat",
      selectedPlace: {
        name: "Custom Typed Place",
        state: "Gujarat",
        country: "India",
      },
      required: true,
    }) ?? "",
    /verified suggestion/,
  );

  assert.match(
    validateSelectedLocation({
      label: "Destination",
      selectedState: "Rajasthan",
      selectedPlace: {
        name: "Palitana",
        state: "Gujarat",
        country: "India",
        provider: "osm_photon",
        providerPlaceId: "N245695276",
      },
      required: true,
    }) ?? "",
    /must belong to Rajasthan/,
  );

  assert.equal(
    validateSelectedLocation({
      label: "Public city",
      selectedState: null,
      selectedPlace: {
        id: "11111111-1111-1111-1111-111111111111",
        name: "Mumbai",
        state: null,
        country: "India",
        isLegacy: true,
      },
      required: false,
    }),
    null,
  );
});

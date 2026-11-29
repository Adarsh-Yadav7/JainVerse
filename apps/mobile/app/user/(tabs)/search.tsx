import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CalendarIcon, PinIcon, SearchIcon } from "@/src/components/Icons";
import { NotificationBellButton } from "@/src/components/NotificationBellButton";
import { YatraCard, type YatraCardData } from "@/src/components/YatraCard";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  isValidIsoDate,
  resolveSearchQuery,
  type QuickFilterKey,
  type SearchFilterState,
  type SortOptionKey,
} from "@/src/features/yatras/searchHelpers";
import { supabase } from "@/src/lib/supabase";
import { colors } from "@/src/theme";

type Option = { id: string; name: string };

const YATRA_CARD_SELECT = [
  "id",
  "name",
  "destination_name",
  "starting_city_name",
  "departure_date",
  "return_date",
  "duration_days",
  "package_price",
  "organiser_name",
  "organiser_rating",
  "organiser_review_count",
  "confirmed_count",
  "total_seats",
  "seats_remaining",
  "cover_path",
  "verification_status",
  "status",
].join(", ");

const QUICK_CHIPS: { key: QuickFilterKey; label: string }[] = [
  { key: "all", label: "All Yatras" },
  { key: "upcoming", label: "Upcoming" },
  { key: "this_month", label: "This Month" },
  { key: "budget", label: "Budget Friendly" },
];

const SORT_OPTIONS: { key: SortOptionKey; label: string }[] = [
  { key: "earliest", label: "Earliest" },
  { key: "price_asc", label: "Lowest Price" },
  { key: "price_desc", label: "Highest Price" },
];

const CREATE_INITIAL_FILTERS = (
  cityId: string | null,
  destinationId: string | null,
): SearchFilterState => ({
  cityId,
  destinationId,
  organiserQuery: "",
  dateFrom: "",
  dateTo: "",
  minPrice: "",
  maxPrice: "",
  quickFilter: "all",
  sort: "earliest",
  seatsOnly: false,
  verifiedOnly: false,
});

function YatraSkeletonCard() {
  return (
    <View style={s.skeletonCard}>
      <View style={s.skeletonCover} />
      <View style={s.skeletonBody}>
        <View style={s.skeletonOrgRow} />
        <View style={s.skeletonTitle} />
        <View style={s.skeletonLine} />
        <View style={s.skeletonLineShort} />
        <View style={s.skeletonFooter} />
      </View>
    </View>
  );
}

function PickerModal({
  visible,
  title,
  allLabel,
  options,
  selectedId,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  allLabel: string;
  options: Option[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!visible) setSearch("");
  }, [visible]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.name.toLowerCase().includes(q));
  }, [options, search]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.modalBackdrop} onPress={onClose}>
        <Pressable style={s.modalSheet} onPress={() => { }}>
          <View style={s.modalHeader}>
            <Text style={s.modalTitle}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <Text style={s.modalClose}>Close</Text>
            </Pressable>
          </View>

          <View style={s.modalSearchBox}>
            <SearchIcon size={16} color={colors.muted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Filter list..."
              placeholderTextColor={colors.muted}
              style={s.modalSearchInput}
            />
          </View>

          <FlatList
            data={[{ id: "__ALL__", name: allLabel }, ...filtered]}
            keyExtractor={(item) => item.id}
            style={s.modalList}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const isAll = item.id === "__ALL__";
              const active = isAll ? selectedId === null : selectedId === item.id;
              return (
                <Pressable
                  style={[s.modalOption, active && s.modalOptionActive]}
                  onPress={() => {
                    onSelect(isAll ? null : item.id);
                    onClose();
                  }}
                >
                  <Text style={[s.modalOptionText, active && s.modalOptionTextActive]}>
                    {item.name}
                  </Text>
                  {active ? <Text style={s.modalCheck}>Selected</Text> : null}
                </Pressable>
              );
            }}
            ListEmptyComponent={<Text style={s.modalEmpty}>No matches found</Text>}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export default function TravellerSearch() {
  const params = useLocalSearchParams<{ destinationId?: string; cityId?: string }>();
  const { profile } = useSession();

  const paramCityId = typeof params.cityId === "string" && params.cityId ? params.cityId : null;
  const paramDestinationId =
    typeof params.destinationId === "string" && params.destinationId ? params.destinationId : null;
  const defaultCityId = paramCityId ?? (paramDestinationId ? null : profile?.homeCityId ?? null);

  const [cities, setCities] = useState<Option[]>([]);
  const [destinations, setDestinations] = useState<Option[]>([]);
  const [filters, setFilters] = useState<SearchFilterState>(() =>
    CREATE_INITIAL_FILTERS(defaultCityId, paramDestinationId),
  );
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [pickerKind, setPickerKind] = useState<"city" | "destination" | null>(null);

  const [results, setResults] = useState<YatraCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const userEditedCityRef = useRef(false);
  const requestIdRef = useRef(0);
  const latestFiltersRef = useRef(filters);
  latestFiltersRef.current = filters;

  const loadLookups = useCallback(async () => {
    const [cRes, dRes] = await Promise.all([
      supabase.from("cities").select("id, name").eq("is_active", true).order("name"),
      supabase.from("destinations").select("id, name").eq("is_active", true).order("name"),
    ]);
    if (cRes.data) setCities(cRes.data as Option[]);
    if (dRes.data) setDestinations(dRes.data as Option[]);
  }, []);

  const executeQuery = useCallback(async (nextFilters: SearchFilterState, isRefresh = false) => {
    const resolved = resolveSearchQuery(nextFilters);
    if (!resolved.ok) {
      setValidationError(resolved.error);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    setValidationError(null);
    setFetchError(null);
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    const reqId = ++requestIdRef.current;
    const q = resolved.query;

    let dbQuery = supabase
      .from("yatra_cards")
      .select(YATRA_CARD_SELECT)
      .in("status", q.statuses)
      .gte("departure_date", q.departureGte);

    if (q.departureLte) {
      dbQuery = dbQuery.lte("departure_date", q.departureLte);
    }
    if (q.cityId) {
      dbQuery = dbQuery.eq("starting_city_id", q.cityId);
    }
    if (q.destinationId) {
      dbQuery = dbQuery.eq("destination_id", q.destinationId);
    }
    if (q.organiserTerm) {
      dbQuery = dbQuery.ilike("organiser_name", `%${q.organiserTerm}%`);
    }
    if (q.minPrice !== null) {
      dbQuery = dbQuery.gte("package_price", q.minPrice);
    }
    if (q.maxPrice !== null) {
      dbQuery = dbQuery.lte("package_price", q.maxPrice);
    }
    if (q.verifiedOnly) {
      dbQuery = dbQuery.eq("verification_status", "verified");
    }
    if (q.seatsOnly) {
      dbQuery = dbQuery.gt("seats_remaining", 0);
    }

    dbQuery = dbQuery.order(q.sortColumn, { ascending: q.sortAscending });
    if (q.sortColumn !== "departure_date") {
      dbQuery = dbQuery.order("departure_date", { ascending: true });
    }

    const { data, error } = await dbQuery.limit(60);

    if (reqId !== requestIdRef.current) return;

    if (error) {
      setFetchError(error.message || "Could not load Yatras. Please try again.");
    } else {
      setResults((data ?? []) as unknown as YatraCardData[]);
    }

    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    void loadLookups();
  }, [loadLookups]);

  // Initial query and route param changes from Home screen
  useEffect(() => {
    if (paramCityId !== null || paramDestinationId !== null) {
      userEditedCityRef.current = paramCityId !== null;
      const synced = {
        ...latestFiltersRef.current,
        cityId: paramCityId ?? (paramDestinationId ? null : profile?.homeCityId ?? null),
        destinationId: paramDestinationId,
      };
      setFilters(synced);
      void executeQuery(synced);
      return;
    }

    void executeQuery(latestFiltersRef.current);
  }, [paramCityId, paramDestinationId, executeQuery, profile?.homeCityId]);

  // Sync traveller's homeCityId once profile resolves, unless user already picked a city or route params set one
  useEffect(() => {
    if (
      !userEditedCityRef.current &&
      paramCityId === null &&
      paramDestinationId === null &&
      profile?.homeCityId &&
      latestFiltersRef.current.cityId !== profile.homeCityId
    ) {
      const updated = { ...latestFiltersRef.current, cityId: profile.homeCityId };
      setFilters(updated);
      void executeQuery(updated);
    }
  }, [profile?.homeCityId, paramCityId, paramDestinationId, executeQuery]);

  // Auto-query when user pauses typing organiser name, valid dates, or budget range
  const didMountTextWatch = useRef(false);
  useEffect(() => {
    if (!didMountTextWatch.current) {
      didMountTextWatch.current = true;
      return;
    }

    const df = filters.dateFrom.trim();
    const dt = filters.dateTo.trim();
    // Wait until incomplete date typing finishes or is cleared; button click shows explicit error
    if ((df.length > 0 && !isValidIsoDate(df)) || (dt.length > 0 && !isValidIsoDate(dt))) {
      return;
    }

    const timer = setTimeout(() => {
      void executeQuery(latestFiltersRef.current);
    }, 350);

    return () => clearTimeout(timer);
  }, [
    filters.organiserQuery,
    filters.dateFrom,
    filters.dateTo,
    filters.minPrice,
    filters.maxPrice,
    executeQuery,
  ]);

  const applyImmediateChange = useCallback(
    (patch: Partial<SearchFilterState>, opts?: { manualCity?: boolean }) => {
      if (opts?.manualCity) userEditedCityRef.current = true;
      const updated = { ...latestFiltersRef.current, ...patch };
      setFilters(updated);
      void executeQuery(updated);
    },
    [executeQuery],
  );

  const handleResetFilters = useCallback(
    (includeAllCities = true) => {
      userEditedCityRef.current = includeAllCities;
      const resetState = CREATE_INITIAL_FILTERS(
        includeAllCities ? null : profile?.homeCityId ?? null,
        null,
      );
      setFilters(resetState);
      setValidationError(null);
      void executeQuery(resetState);
    },
    [executeQuery, profile?.homeCityId],
  );

  const selectedCityName = useMemo(
    () => cities.find((c) => c.id === filters.cityId)?.name ?? null,
    [cities, filters.cityId],
  );

  const selectedDestinationName = useMemo(
    () => destinations.find((d) => d.id === filters.destinationId)?.name ?? null,
    [destinations, filters.destinationId],
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.cityId) count++;
    if (filters.destinationId) count++;
    if (filters.organiserQuery.trim()) count++;
    if (filters.dateFrom.trim() || filters.dateTo.trim()) count++;
    if (filters.minPrice.trim() || filters.maxPrice.trim()) count++;
    if (filters.quickFilter !== "all") count++;
    if (filters.seatsOnly) count++;
    if (filters.verifiedOnly) count++;
    return count;
  }, [filters]);

  return (
    <SafeAreaView style={s.safe} edges={["top"]}>
      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void loadLookups();
              void executeQuery(filters, true);
            }}
            tintColor={colors.purple}
            colors={[colors.purple]}
          />
        }
      >
        {/* Header */}
        <View style={s.header}>
          <View style={s.headerTextWrap}>
            <Text style={s.title}>Discover Yatras</Text>
            <Text style={s.subtitle}>Search upcoming yatra</Text>
          </View>
          <NotificationBellButton />
        </View>

        {/* Search & Filter Panel */}
        <View style={s.filterCard}>
          <Pressable
            style={s.filterDropdownHeader}
            onPress={() => setFiltersExpanded((prev) => !prev)}
            accessibilityRole="button"
            accessibilityLabel="Toggle search filters"
          >
            <View style={s.filterDropdownLeft}>
              <View style={s.filterIconBadge}>
                <SearchIcon size={15} color={colors.purple} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.filterDropdownTitle}>Search & Filters</Text>
                <Text style={s.filterDropdownSub} numberOfLines={1}>
                  {activeFilterCount > 0
                    ? `${activeFilterCount} active${selectedCityName ? ` · ${selectedCityName}` : ""}${
                        selectedDestinationName ? ` → ${selectedDestinationName}` : ""
                      }`
                    : "City, destination, organiser, dates & budget"}
                </Text>
              </View>
            </View>
            <View style={s.dropdownChevronBox}>
              <Text style={s.dropdownChevron}>{filtersExpanded ? "▴" : "▾"}</Text>
            </View>
          </Pressable>

          {filtersExpanded ? (
            <View style={s.filterBody}>
            {/* From City & Destination */}
            <View style={s.rowGap}>
              <View style={s.halfCol}>
                <Text style={s.fieldLabel}>From City</Text>
                <Pressable style={s.selectBtn} onPress={() => setPickerKind("city")}>
                  <PinIcon size={15} color={filters.cityId ? colors.purple : colors.muted} />
                  <Text
                    style={[s.selectText, !selectedCityName && s.selectPlaceholder]}
                    numberOfLines={1}
                  >
                    {selectedCityName ?? "All Cities"}
                  </Text>
                  <Text style={s.chevron}>▾</Text>
                </Pressable>
              </View>

              <View style={s.halfCol}>
                <Text style={s.fieldLabel}>Destination</Text>
                <Pressable style={s.selectBtn} onPress={() => setPickerKind("destination")}>
                  <PinIcon
                    size={15}
                    color={filters.destinationId ? colors.purple : colors.muted}
                  />
                  <Text
                    style={[s.selectText, !selectedDestinationName && s.selectPlaceholder]}
                    numberOfLines={1}
                  >
                    {selectedDestinationName ?? "All Destinations"}
                  </Text>
                  <Text style={s.chevron}>▾</Text>
                </Pressable>
              </View>
            </View>

            {/* Organiser Name */}
            <View style={s.fieldBlock}>
              <Text style={s.fieldLabel}>Organiser Name</Text>
              <View style={s.inputWrap}>
                <SearchIcon size={15} color={colors.muted} />
                <TextInput
                  value={filters.organiserQuery}
                  onChangeText={(organiserQuery) =>
                    setFilters((prev) => ({ ...prev, organiserQuery }))
                  }
                  placeholder="e.g. Arihant Sangh, Navkar Travels"
                  placeholderTextColor={colors.muted}
                  returnKeyType="search"
                  onSubmitEditing={() => void executeQuery(filters)}
                  style={s.input}
                />
                {filters.organiserQuery.length > 0 ? (
                  <Pressable
                    onPress={() => applyImmediateChange({ organiserQuery: "" })}
                    hitSlop={8}
                  >
                    <Text style={s.clearMini}>Clear</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>

            {/* Travel Date Range */}
            <View style={s.rowGap}>
              <View style={s.halfCol}>
                <Text style={s.fieldLabel}>From Date</Text>
                <View style={s.inputWrap}>
                  <CalendarIcon size={14} color={colors.muted} />
                  <TextInput
                    value={filters.dateFrom}
                    onChangeText={(dateFrom) => setFilters((prev) => ({ ...prev, dateFrom }))}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={colors.muted}
                    autoCapitalize="none"
                    keyboardType="numbers-and-punctuation"
                    returnKeyType="search"
                    onSubmitEditing={() => void executeQuery(filters)}
                    style={s.input}
                  />
                </View>
              </View>

              <View style={s.halfCol}>
                <Text style={s.fieldLabel}>To Date</Text>
                <View style={s.inputWrap}>
                  <CalendarIcon size={14} color={colors.muted} />
                  <TextInput
                    value={filters.dateTo}
                    onChangeText={(dateTo) => setFilters((prev) => ({ ...prev, dateTo }))}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={colors.muted}
                    autoCapitalize="none"
                    keyboardType="numbers-and-punctuation"
                    returnKeyType="search"
                    onSubmitEditing={() => void executeQuery(filters)}
                    style={s.input}
                  />
                </View>
              </View>
            </View>

            {/* Budget Min & Max */}
            <View style={s.rowGap}>
              <View style={s.halfCol}>
                <Text style={s.fieldLabel}>Min Budget (₹)</Text>
                <View style={s.inputWrap}>
                  <Text style={s.rupeePrefix}>₹</Text>
                  <TextInput
                    value={filters.minPrice}
                    onChangeText={(minPrice) =>
                      setFilters((prev) => ({ ...prev, minPrice: minPrice.replace(/[^0-9]/g, "") }))
                    }
                    placeholder="0"
                    placeholderTextColor={colors.muted}
                    keyboardType="number-pad"
                    returnKeyType="search"
                    onSubmitEditing={() => void executeQuery(filters)}
                    style={s.input}
                  />
                </View>
              </View>

              <View style={s.halfCol}>
                <Text style={s.fieldLabel}>Max Budget (₹)</Text>
                <View style={s.inputWrap}>
                  <Text style={s.rupeePrefix}>₹</Text>
                  <TextInput
                    value={filters.maxPrice}
                    onChangeText={(maxPrice) =>
                      setFilters((prev) => ({ ...prev, maxPrice: maxPrice.replace(/[^0-9]/g, "") }))
                    }
                    placeholder="Any"
                    placeholderTextColor={colors.muted}
                    keyboardType="number-pad"
                    returnKeyType="search"
                    onSubmitEditing={() => void executeQuery(filters)}
                    style={s.input}
                  />
                </View>
              </View>
            </View>

            {/* Availability & Verification Toggles */}
            <View style={s.toggleRow}>
              <Pressable
                style={[s.miniToggle, filters.seatsOnly && s.miniToggleActive]}
                onPress={() => applyImmediateChange({ seatsOnly: !filters.seatsOnly })}
              >
                <Text style={[s.miniToggleText, filters.seatsOnly && s.miniToggleTextActive]}>
                  Seats available
                </Text>
              </Pressable>

              <Pressable
                style={[s.miniToggle, filters.verifiedOnly && s.miniToggleActive]}
                onPress={() => applyImmediateChange({ verifiedOnly: !filters.verifiedOnly })}
              >
                <Text style={[s.miniToggleText, filters.verifiedOnly && s.miniToggleTextActive]}>
                  Verified organisers
                </Text>
              </Pressable>
            </View>

            {validationError ? <Text style={s.validationText}>{validationError}</Text> : null}

            {/* Prominent Search CTA + Reset */}
            <View style={s.ctaRow}>
              <Pressable
                style={({ pressed }) => [s.searchBtn, pressed && s.searchBtnPressed]}
                onPress={() => void executeQuery(filters)}
              >
                <SearchIcon size={18} color={colors.white} />
                <Text style={s.searchBtnText}>Search Yatras</Text>
              </Pressable>

              {activeFilterCount > 0 ? (
                <Pressable style={s.resetBtn} onPress={() => handleResetFilters(true)}>
                  <Text style={s.resetBtnText}>Reset</Text>
                </Pressable>
              ) : null}
            </View>
            </View>
          ) : null}
        </View>

        {/* Quick Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.quickChipRow}
        >
          {QUICK_CHIPS.map((chip) => {
            const active = filters.quickFilter === chip.key;
            return (
              <Pressable
                key={chip.key}
                style={[s.quickChip, active && s.quickChipActive]}
                onPress={() => {
                  // Tapping Budget Friendly applies <= 15000 unless user set a custom maxPrice already
                  applyImmediateChange({ quickFilter: chip.key });
                }}
              >
                <Text style={[s.quickChipText, active && s.quickChipTextActive]}>
                  {chip.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Results Meta & Sort Bar */}
        <View style={s.metaSortBar}>
          <Text style={s.resultCount}>
            {loading
              ? "Searching Yatras..."
              : `${results.length} ${results.length === 1 ? "Yatra" : "Yatras"} found${selectedCityName ? ` from ${selectedCityName}` : ""
              }`}
          </Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.sortRow}
          >
            {SORT_OPTIONS.map((opt) => {
              const active = filters.sort === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  style={[s.sortChip, active && s.sortChipActive]}
                  onPress={() => applyImmediateChange({ sort: opt.key })}
                >
                  <Text style={[s.sortChipText, active && s.sortChipTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Results Area */}
        {loading ? (
          <View style={s.listWrap}>
            <YatraSkeletonCard />
            <YatraSkeletonCard />
            <YatraSkeletonCard />
          </View>
        ) : fetchError ? (
          <View style={s.stateCard}>
            <Text style={s.stateTitle}>Unable to load Yatras</Text>
            <Text style={s.stateSub}>{fetchError}</Text>
            <Pressable style={s.stateBtn} onPress={() => void executeQuery(filters)}>
              <Text style={s.stateBtnText}>Try Again</Text>
            </Pressable>
          </View>
        ) : results.length === 0 ? (
          <View style={s.stateCard}>
            <View style={s.emptyIconWrap}>
              <SearchIcon size={24} color={colors.purple} />
            </View>
            <Text style={s.stateTitle}>No matching Yatras found</Text>
            <Text style={s.stateSub}>
              {selectedCityName
                ? `No upcoming Yatras matched your filters from ${selectedCityName}. Try clearing filters or searching across all cities.`
                : "Try broadening your destination, dates, organiser name, or budget range."}
            </Text>
            <View style={s.emptyActions}>
              {filters.cityId ? (
                <Pressable
                  style={s.stateBtn}
                  onPress={() => applyImmediateChange({ cityId: null }, { manualCity: true })}
                >
                  <Text style={s.stateBtnText}>Search All Cities</Text>
                </Pressable>
              ) : null}
              <Pressable style={s.stateBtnGhost} onPress={() => handleResetFilters(true)}>
                <Text style={s.stateBtnGhostText}>Reset All Filters</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={s.listWrap}>
            {results.map((item) => (
              <YatraCard
                key={item.id}
                item={item}
                onPress={() => router.push(`/yatra/${item.id}`)}
              />
            ))}
          </View>
        )}
      </ScrollView>

      {/* City & Destination Modals */}
      <PickerModal
        visible={pickerKind === "city"}
        title="Select From City"
        allLabel="All Cities"
        options={cities}
        selectedId={filters.cityId}
        onSelect={(cityId) => applyImmediateChange({ cityId }, { manualCity: true })}
        onClose={() => setPickerKind(null)}
      />

      <PickerModal
        visible={pickerKind === "destination"}
        title="Select Destination"
        allLabel="All Destinations"
        options={destinations}
        selectedId={filters.destinationId}
        onSelect={(destinationId) => applyImmediateChange({ destinationId })}
        onClose={() => setPickerKind(null)}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgSoft },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 32 },

  header: {
    backgroundColor: colors.white,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  headerTextWrap: {
    flex: 1,
  },
  title: {
    fontSize: 24,
    fontWeight: "800",
    color: colors.purpleDark,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13,
    color: colors.muted,
    marginTop: 4,
    lineHeight: 18,
  },

  filterCard: {
    marginHorizontal: 16,
    marginTop: 14,
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
  },
  filterDropdownHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  filterDropdownLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  filterIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.purpleSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  filterDropdownTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
  },
  filterDropdownSub: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 1,
  },
  dropdownChevronBox: {
    width: 32,
    height: 32,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  dropdownChevron: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.purple,
    lineHeight: 18,
  },
  filterBody: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    gap: 12,
  },
  rowGap: {
    flexDirection: "row",
    gap: 10,
  },
  halfCol: {
    flex: 1,
    minWidth: 0,
  },
  fieldBlock: {
    gap: 5,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.ink,
    marginBottom: 4,
  },
  selectBtn: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 11,
  },
  selectText: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: colors.ink,
  },
  selectPlaceholder: {
    color: colors.muted,
    fontWeight: "500",
  },
  chevron: {
    fontSize: 12,
    color: colors.muted,
  },
  inputWrap: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 11,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    color: colors.ink,
    paddingVertical: 8,
  },
  rupeePrefix: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.muted,
  },
  clearMini: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.purple,
  },

  toggleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  miniToggle: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  miniToggleActive: {
    backgroundColor: colors.purpleSoft,
    borderColor: colors.purple,
  },
  miniToggleText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.muted,
  },
  miniToggleTextActive: {
    color: colors.purpleDark,
    fontWeight: "700",
  },

  validationText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.danger,
  },

  ctaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 2,
  },
  searchBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: colors.purple,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  searchBtnPressed: {
    backgroundColor: colors.purpleDark,
  },
  searchBtnText: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.white,
  },
  resetBtn: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  resetBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
  },

  quickChipRow: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
    gap: 8,
  },
  quickChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  quickChipActive: {
    backgroundColor: colors.purple,
    borderColor: colors.purple,
  },
  quickChipText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.ink,
  },
  quickChipTextActive: {
    color: colors.white,
  },

  metaSortBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 8,
  },
  resultCount: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.muted,
  },
  sortRow: {
    gap: 8,
  },
  sortChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  sortChipActive: {
    backgroundColor: colors.purpleSoft,
    borderColor: colors.purple,
  },
  sortChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.muted,
  },
  sortChipTextActive: {
    color: colors.purpleDark,
    fontWeight: "800",
  },

  listWrap: {
    paddingHorizontal: 16,
    gap: 14,
  },

  skeletonCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.line,
  },
  skeletonCover: {
    height: 165,
    backgroundColor: "#EFEAF5",
  },
  skeletonBody: {
    padding: 14,
    gap: 10,
  },
  skeletonOrgRow: {
    height: 12,
    width: "42%",
    borderRadius: 6,
    backgroundColor: "#EFEAF5",
  },
  skeletonTitle: {
    height: 18,
    width: "78%",
    borderRadius: 6,
    backgroundColor: "#E6DDF1",
  },
  skeletonLine: {
    height: 12,
    width: "64%",
    borderRadius: 6,
    backgroundColor: "#EFEAF5",
  },
  skeletonLineShort: {
    height: 12,
    width: "48%",
    borderRadius: 6,
    backgroundColor: "#EFEAF5",
  },
  skeletonFooter: {
    height: 28,
    width: "100%",
    borderRadius: 8,
    backgroundColor: "#F4EFFA",
    marginTop: 4,
  },

  stateCard: {
    marginHorizontal: 16,
    marginTop: 6,
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    gap: 10,
  },
  emptyIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.purpleSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  stateTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.ink,
    textAlign: "center",
  },
  stateSub: {
    fontSize: 13,
    color: colors.muted,
    textAlign: "center",
    lineHeight: 19,
  },
  emptyActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 10,
    marginTop: 6,
  },
  stateBtn: {
    backgroundColor: colors.purple,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
  },
  stateBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.white,
  },
  stateBtnGhost: {
    backgroundColor: colors.purpleSoft,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
  },
  stateBtnGhostText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.purpleDark,
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(33, 24, 43, 0.45)",
    justifyContent: "center",
    padding: 20,
  },
  modalSheet: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 16,
    maxHeight: "75%",
    gap: 12,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.ink,
  },
  modalClose: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.purple,
  },
  modalSearchBox: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    paddingHorizontal: 10,
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 14,
    color: colors.ink,
    paddingVertical: 8,
  },
  modalList: {
    maxHeight: 340,
  },
  modalOption: {
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalOptionActive: {
    backgroundColor: colors.purpleSoft,
  },
  modalOptionText: {
    fontSize: 15,
    color: colors.ink,
    fontWeight: "500",
  },
  modalOptionTextActive: {
    color: colors.purpleDark,
    fontWeight: "700",
  },
  modalCheck: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.purple,
  },
  modalEmpty: {
    textAlign: "center",
    color: colors.muted,
    paddingVertical: 20,
    fontSize: 13,
  },
});

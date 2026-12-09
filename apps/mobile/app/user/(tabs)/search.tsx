import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  Calendar,
  Check,
  ChevronDown,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { YatraCardData } from "@/src/components/YatraCard";
import { useSession } from "@/src/features/auth/SessionProvider";
import { getTravellerBottomClearance } from "@/src/features/home/TravellerBottomNavigation";
import {
  getTravellerNavbarHeight,
  TravellerHomeNavbar,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import {
  CalendarPickerModal,
  formatShortDisplayDate,
} from "@/src/features/yatras/components/CalendarPickerModal";
import { SearchYatraCard } from "@/src/features/yatras/components/SearchYatraCard";
import {
  getIstDateBounds,
  isValidIsoDate,
  resolveSearchQuery,
  type QuickFilterKey,
  type SearchFilterState,
  type SortOptionKey,
} from "@/src/features/yatras/searchHelpers";
import { supabase } from "@/src/lib/supabase";
import { homeTheme } from "@/src/theme";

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
        <View style={s.skeletonTitleRow}>
          <View style={[s.skeletonLine, { width: "68%", height: 16 }]} />
          <View style={[s.skeletonLine, { width: 58, height: 22, borderRadius: 9 }]} />
        </View>
        <View style={[s.skeletonLine, { width: "42%", height: 11 }]} />
        <View style={[s.skeletonLine, { width: "62%", height: 11 }]} />
        <View style={[s.skeletonLine, { width: "54%", height: 11 }]} />
        <View style={s.skeletonFooter} />
      </View>
    </View>
  );
}

function PickerModal({
  visible,
  title,
  emptyHint,
  allLabel,
  options,
  selectedId,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  emptyHint: string;
  allLabel: string;
  options: Option[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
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
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.modalBackdrop} onPress={onClose}>
        <Pressable
          style={[s.modalSheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}
          onPress={() => undefined}
        >
          <View style={s.modalHandle} />

          <View style={s.modalHeader}>
            <View style={s.modalTitleRow}>
              <View style={s.modalIconBadge}>
                <MapPin size={16} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
              </View>
              <View>
                <Text style={s.modalTitle}>{title}</Text>
                <Text style={s.modalSub}>
                  {options.length} {options.length === 1 ? "option" : "options"} listed by organisers
                </Text>
              </View>
            </View>
            <Pressable onPress={onClose} hitSlop={8} style={s.modalCloseBtn}>
              <X size={18} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
            </Pressable>
          </View>

          <View style={s.modalSearchBox}>
            <Search size={15} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search list..."
              placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
              style={s.modalSearchInput}
            />
            {search.length > 0 ? (
              <Pressable onPress={() => setSearch("")} hitSlop={6}>
                <X size={14} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
              </Pressable>
            ) : null}
          </View>

          <FlatList
            data={[{ id: "__ALL__", name: allLabel }, ...filtered]}
            keyExtractor={(item) => item.id}
            style={s.modalList}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => {
              const isAll = item.id === "__ALL__";
              const active = isAll ? selectedId === null : selectedId === item.id;
              return (
                <Pressable
                  style={({ pressed }) => [
                    s.modalOption,
                    active && s.modalOptionActive,
                    pressed && { opacity: 0.8 },
                  ]}
                  onPress={() => {
                    onSelect(isAll ? null : item.id);
                    onClose();
                  }}
                >
                  <Text style={[s.modalOptionText, active && s.modalOptionTextActive]}>
                    {item.name}
                  </Text>
                  {active ? (
                    <View style={s.modalCheckCircle}>
                      <Check size={13} strokeWidth={2.5} color={homeTheme.colors.WHITE} />
                    </View>
                  ) : null}
                </Pressable>
              );
            }}
            ListEmptyComponent={<Text style={s.modalEmpty}>{emptyHint}</Text>}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export default function TravellerSearch() {
  const params = useLocalSearchParams<{
    destinationId?: string;
    cityId?: string;
    organiserQuery?: string;
  }>();
  const { profile, unreadNotificationsCount, refreshUnreadNotifications } = useSession();
  const insets = useSafeAreaInsets();

  const paramCityId = typeof params.cityId === "string" && params.cityId ? params.cityId : null;
  const paramDestinationId =
    typeof params.destinationId === "string" && params.destinationId ? params.destinationId : null;
  const paramOrganiserQuery =
    typeof params.organiserQuery === "string" && params.organiserQuery.trim()
      ? params.organiserQuery.trim()
      : null;
  const defaultCityId =
    paramCityId ?? (paramDestinationId || paramOrganiserQuery ? null : profile?.homeCityId ?? null);

  const [cities, setCities] = useState<Option[]>([]);
  const [destinations, setDestinations] = useState<Option[]>([]);
  const [fallbackCityNames, setFallbackCityNames] = useState<Record<string, string>>({});
  const [fallbackDestinationNames, setFallbackDestinationNames] = useState<Record<string, string>>(
    {},
  );

  const [filters, setFilters] = useState<SearchFilterState>(() =>
    CREATE_INITIAL_FILTERS(defaultCityId, paramDestinationId),
  );
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [filterBodyHeight, setFilterBodyHeight] = useState(0);
  const [pickerKind, setPickerKind] = useState<"city" | "destination" | null>(null);
  const [calendarField, setCalendarField] = useState<"dateFrom" | "dateTo" | null>(null);

  const [results, setResults] = useState<YatraCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const userEditedCityRef = useRef(false);
  const requestIdRef = useRef(0);
  const latestFiltersRef = useRef(filters);
  latestFiltersRef.current = filters;

  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();
  const chevronAnim = useRef(new Animated.Value(0)).current;
  const expandAnim = useRef(new Animated.Value(0)).current;

  const toggleFilters = useCallback(() => {
    setFiltersExpanded((prev) => {
      const next = !prev;
      const toValue = next ? 1 : 0;
      Animated.parallel([
        Animated.timing(chevronAnim, {
          toValue,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(expandAnim, {
          toValue,
          duration: 260,
          easing: Easing.bezier(0.25, 0.1, 0.25, 1),
          useNativeDriver: false,
        }),
      ]).start();
      return next;
    });
  }, [chevronAnim, expandAnim]);

  const chevronRotate = chevronAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "180deg"],
  });

  const animatedHeight = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, Math.max(filterBodyHeight, 1)],
  });

  const bodyOpacity = expandAnim.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0, 0.4, 1],
  });

  const todayIso = useMemo(() => getIstDateBounds().today, []);

  // Load distinct From Cities and To Destinations listed by organisers on upcoming Yatras.
  const loadLookups = useCallback(async () => {
    const { today } = getIstDateBounds();
    const { data, error } = await supabase
      .from("yatra_cards")
      .select("starting_city_id, starting_city_name, destination_id, destination_name")
      .in("status", ["published", "registration_closed"])
      .gte("departure_date", today);

    if (error || !data) return;

    const cityMap = new Map<string, string>();
    const destMap = new Map<string, string>();

    for (const row of data as {
      starting_city_id: string | null;
      starting_city_name: string | null;
      destination_id: string | null;
      destination_name: string | null;
    }[]) {
      if (row.starting_city_id && row.starting_city_name) {
        cityMap.set(row.starting_city_id, row.starting_city_name);
      }
      if (row.destination_id && row.destination_name) {
        destMap.set(row.destination_id, row.destination_name);
      }
    }

    const sortedCities = Array.from(cityMap.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const sortedDests = Array.from(destMap.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));

    setCities(sortedCities);
    setDestinations(sortedDests);
  }, []);

  // Resolve display label if filters.cityId or destinationId came from Home/profile and isn't in active options
  useEffect(() => {
    const cid = filters.cityId;
    if (cid && !cities.some((c) => c.id === cid) && !fallbackCityNames[cid]) {
      void supabase
        .from("cities")
        .select("id, name")
        .eq("id", cid)
        .maybeSingle()
        .then(({ data }) => {
          const row = data as Option | null;
          if (row?.id && row.name) {
            setFallbackCityNames((prev) => ({ ...prev, [row.id]: row.name }));
          }
        });
    }
  }, [filters.cityId, cities, fallbackCityNames]);

  useEffect(() => {
    const did = filters.destinationId;
    if (did && !destinations.some((d) => d.id === did) && !fallbackDestinationNames[did]) {
      void supabase
        .from("destinations")
        .select("id, name")
        .eq("id", did)
        .maybeSingle()
        .then(({ data }) => {
          const row = data as Option | null;
          if (row?.id && row.name) {
            setFallbackDestinationNames((prev) => ({ ...prev, [row.id]: row.name }));
          }
        });
    }
  }, [filters.destinationId, destinations, fallbackDestinationNames]);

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

  useFocusEffect(
    useCallback(() => {
      void refreshUnreadNotifications();
    }, [refreshUnreadNotifications]),
  );

  // Initial query and route param changes from Home / Organiser screens
  useEffect(() => {
    if (paramCityId !== null || paramDestinationId !== null || paramOrganiserQuery !== null) {
      userEditedCityRef.current = paramCityId !== null || paramOrganiserQuery !== null;
      const synced = {
        ...latestFiltersRef.current,
        cityId:
          paramCityId ??
          (paramDestinationId || paramOrganiserQuery ? null : profile?.homeCityId ?? null),
        destinationId: paramDestinationId,
        organiserQuery: paramOrganiserQuery ?? "",
      };
      setFilters(synced);
      void executeQuery(synced);
      return;
    }

    void executeQuery(latestFiltersRef.current);
  }, [paramCityId, paramDestinationId, paramOrganiserQuery, executeQuery, profile?.homeCityId]);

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

  // Auto-query when user pauses typing organiser name, dates, or budget range
  const didMountTextWatch = useRef(false);
  useEffect(() => {
    if (!didMountTextWatch.current) {
      didMountTextWatch.current = true;
      return;
    }

    const df = filters.dateFrom.trim();
    const dt = filters.dateTo.trim();
    if ((df.length > 0 && !isValidIsoDate(df)) || (dt.length > 0 && !isValidIsoDate(dt))) {
      return;
    }

    const timer = setTimeout(() => {
      void executeQuery(latestFiltersRef.current);
    }, 320);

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

  const selectedCityName = useMemo(() => {
    if (!filters.cityId) return null;
    return (
      cities.find((c) => c.id === filters.cityId)?.name ??
      fallbackCityNames[filters.cityId] ??
      null
    );
  }, [cities, filters.cityId, fallbackCityNames]);

  const selectedDestinationName = useMemo(() => {
    if (!filters.destinationId) return null;
    return (
      destinations.find((d) => d.id === filters.destinationId)?.name ??
      fallbackDestinationNames[filters.destinationId] ??
      null
    );
  }, [destinations, filters.destinationId, fallbackDestinationNames]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.cityId) count++;
    if (filters.destinationId) count++;
    if (filters.organiserQuery.trim()) count++;
    if (filters.dateFrom.trim() || filters.dateTo.trim()) count++;
    if (filters.minPrice.trim() || filters.maxPrice.trim()) count++;
    if (filters.quickFilter !== "all") count++;
    return count;
  }, [filters]);

  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const bottomPadding = getTravellerBottomClearance(insets.bottom) + 22;

  return (
    <View style={s.safe}>
      <Animated.ScrollView
        style={s.scroll}
        contentContainerStyle={[s.scrollContent, { paddingBottom: bottomPadding }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void loadLookups();
              void executeQuery(filters, true);
            }}
            tintColor={homeTheme.colors.PRIMARY_PURPLE}
            colors={[homeTheme.colors.PRIMARY_PURPLE]}
            progressViewOffset={navbarHeight}
          />
        }
      >
        {/* Home-matched Soft Lavender Header clearing the shared navbar */}
        <LinearGradient
          colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={[s.headerGradient, { paddingTop: navbarHeight + 6 }]}
        >
          <View style={s.headerTextWrap}>
            <Text style={s.title}>Discover Yatras</Text>
            <Text style={s.subtitle}>Find upcoming journeys by route, dates & budget</Text>
          </View>
        </LinearGradient>

        {/* Animated Search & Filter Panel */}
        <View style={s.filterCard}>
          <Pressable
            style={s.filterDropdownHeader}
            onPress={toggleFilters}
            accessibilityRole="button"
            accessibilityLabel="Toggle search filters"
          >
            <View style={s.filterDropdownLeft}>
              <View style={s.filterIconBadge}>
                <SlidersHorizontal size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={s.filterTitleRow}>
                  <Text style={s.filterDropdownTitle}>Search & Filters</Text>
                  {activeFilterCount > 0 ? (
                    <View style={s.activeCountBadge}>
                      <Text style={s.activeCountText}>{activeFilterCount}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={s.filterDropdownSub} numberOfLines={1}>
                  {activeFilterCount > 0
                    ? `${selectedCityName ?? "All cities"}${
                        selectedDestinationName ? ` → ${selectedDestinationName}` : ""
                      }${filters.dateFrom ? ` · From ${formatShortDisplayDate(filters.dateFrom)}` : ""}`
                    : "From city, destination, organiser, dates & budget"}
                </Text>
              </View>
            </View>

            <View style={s.dropdownChevronBox}>
              <Animated.View style={{ transform: [{ rotate: chevronRotate }] }}>
                <ChevronDown size={17} strokeWidth={2.2} color={homeTheme.colors.PRIMARY_PURPLE} />
              </Animated.View>
            </View>
          </Pressable>

          <Animated.View
            pointerEvents={filtersExpanded ? "auto" : "none"}
            style={[
              s.accordionClip,
              {
                height: animatedHeight,
                opacity: bodyOpacity,
              },
            ]}
          >
            <View
              style={s.filterBodyMeasured}
              onLayout={(e) => {
                const h = Math.ceil(e.nativeEvent.layout.height);
                if (h > 0 && Math.abs(h - filterBodyHeight) > 1) {
                  setFilterBodyHeight(h);
                }
              }}
            >
              <View style={s.filterDivider} />
              {/* From City & Destination */}
              <View style={s.rowGap}>
                <View style={s.halfCol}>
                  <Text style={s.fieldLabel}>From City</Text>
                  <Pressable
                    style={({ pressed }) => [
                      s.selectBtn,
                      filters.cityId && s.selectBtnActive,
                      pressed && { opacity: 0.85 },
                    ]}
                    onPress={() => setPickerKind("city")}
                  >
                    <MapPin
                      size={14}
                      strokeWidth={2}
                      color={
                        filters.cityId
                          ? homeTheme.colors.PRIMARY_PURPLE
                          : homeTheme.colors.SECONDARY_TEXT
                      }
                    />
                    <Text
                      style={[s.selectText, !selectedCityName && s.selectPlaceholder]}
                      numberOfLines={1}
                    >
                      {selectedCityName ?? "All Cities"}
                    </Text>
                    <ChevronDown size={14} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
                  </Pressable>
                </View>

                <View style={s.halfCol}>
                  <Text style={s.fieldLabel}>Destination (To)</Text>
                  <Pressable
                    style={({ pressed }) => [
                      s.selectBtn,
                      filters.destinationId && s.selectBtnActive,
                      pressed && { opacity: 0.85 },
                    ]}
                    onPress={() => setPickerKind("destination")}
                  >
                    <MapPin
                      size={14}
                      strokeWidth={2}
                      color={
                        filters.destinationId
                          ? homeTheme.colors.PRIMARY_PURPLE
                          : homeTheme.colors.SECONDARY_TEXT
                      }
                    />
                    <Text
                      style={[s.selectText, !selectedDestinationName && s.selectPlaceholder]}
                      numberOfLines={1}
                    >
                      {selectedDestinationName ?? "All Destinations"}
                    </Text>
                    <ChevronDown size={14} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
                  </Pressable>
                </View>
              </View>

              {/* Organiser Name */}
              <View style={s.fieldBlock}>
                <Text style={s.fieldLabel}>Organiser Name</Text>
                <View style={s.inputWrap}>
                  <Search size={14} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
                  <TextInput
                    value={filters.organiserQuery}
                    onChangeText={(organiserQuery) =>
                      setFilters((prev) => ({ ...prev, organiserQuery }))
                    }
                    placeholder="e.g. Arihant Sangh, Navkar Travels"
                    placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                    returnKeyType="search"
                    onSubmitEditing={() => void executeQuery(filters)}
                    style={s.input}
                  />
                  {filters.organiserQuery.length > 0 ? (
                    <Pressable
                      onPress={() => applyImmediateChange({ organiserQuery: "" })}
                      hitSlop={8}
                    >
                      <X size={14} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
                    </Pressable>
                  ) : null}
                </View>
              </View>

              {/* Travel Date Range (Calendar Pickers) */}
              <View style={s.rowGap}>
                <View style={s.halfCol}>
                  <Text style={s.fieldLabel}>From Date</Text>
                  <Pressable
                    style={({ pressed }) => [
                      s.selectBtn,
                      Boolean(filters.dateFrom) && s.selectBtnActive,
                      pressed && { opacity: 0.85 },
                    ]}
                    onPress={() => setCalendarField("dateFrom")}
                  >
                    <Calendar
                      size={14}
                      strokeWidth={2}
                      color={
                        filters.dateFrom
                          ? homeTheme.colors.PRIMARY_PURPLE
                          : homeTheme.colors.SECONDARY_TEXT
                      }
                    />
                    <Text
                      style={[s.selectText, !filters.dateFrom && s.selectPlaceholder]}
                      numberOfLines={1}
                    >
                      {filters.dateFrom
                        ? formatShortDisplayDate(filters.dateFrom)
                        : "Today onwards"}
                    </Text>
                    {filters.dateFrom ? (
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          applyImmediateChange({ dateFrom: "" });
                        }}
                        hitSlop={8}
                      >
                        <X size={13} strokeWidth={2.2} color={homeTheme.colors.PRIMARY_PURPLE} />
                      </Pressable>
                    ) : null}
                  </Pressable>
                </View>

                <View style={s.halfCol}>
                  <Text style={s.fieldLabel}>To Date</Text>
                  <Pressable
                    style={({ pressed }) => [
                      s.selectBtn,
                      Boolean(filters.dateTo) && s.selectBtnActive,
                      pressed && { opacity: 0.85 },
                    ]}
                    onPress={() => setCalendarField("dateTo")}
                  >
                    <Calendar
                      size={14}
                      strokeWidth={2}
                      color={
                        filters.dateTo
                          ? homeTheme.colors.PRIMARY_PURPLE
                          : homeTheme.colors.SECONDARY_TEXT
                      }
                    />
                    <Text
                      style={[s.selectText, !filters.dateTo && s.selectPlaceholder]}
                      numberOfLines={1}
                    >
                      {filters.dateTo ? formatShortDisplayDate(filters.dateTo) : "Any date"}
                    </Text>
                    {filters.dateTo ? (
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          applyImmediateChange({ dateTo: "" });
                        }}
                        hitSlop={8}
                      >
                        <X size={13} strokeWidth={2.2} color={homeTheme.colors.PRIMARY_PURPLE} />
                      </Pressable>
                    ) : null}
                  </Pressable>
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
                        setFilters((prev) => ({
                          ...prev,
                          minPrice: minPrice.replace(/[^0-9]/g, ""),
                        }))
                      }
                      placeholder="0"
                      placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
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
                        setFilters((prev) => ({
                          ...prev,
                          maxPrice: maxPrice.replace(/[^0-9]/g, ""),
                        }))
                      }
                      placeholder="Any"
                      placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                      keyboardType="number-pad"
                      returnKeyType="search"
                      onSubmitEditing={() => void executeQuery(filters)}
                      style={s.input}
                    />
                  </View>
                </View>
              </View>

              {validationError ? <Text style={s.validationText}>{validationError}</Text> : null}

              {/* Search CTA + Reset */}
              <View style={s.ctaRow}>
                <Pressable
                  style={({ pressed }) => [s.searchBtn, pressed && s.searchBtnPressed]}
                  onPress={() => void executeQuery(filters)}
                >
                  <Search size={16} strokeWidth={2.2} color={homeTheme.colors.WHITE} />
                  <Text style={s.searchBtnText}>Search Yatras</Text>
                </Pressable>

                {activeFilterCount > 0 ? (
                  <Pressable
                    style={({ pressed }) => [s.resetBtn, pressed && { opacity: 0.78 }]}
                    onPress={() => handleResetFilters(true)}
                  >
                    <RotateCcw size={14} strokeWidth={2} color={homeTheme.colors.PRIMARY_TEXT} />
                    <Text style={s.resetBtnText}>Reset</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </Animated.View>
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
                style={({ pressed }) => [
                  s.quickChip,
                  active && s.quickChipActive,
                  pressed && { opacity: 0.85 },
                ]}
                onPress={() => applyImmediateChange({ quickFilter: chip.key })}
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
              : `${results.length} ${results.length === 1 ? "Yatra" : "Yatras"} found${
                  selectedCityName ? ` from ${selectedCityName}` : ""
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
                  style={({ pressed }) => [
                    s.sortChip,
                    active && s.sortChipActive,
                    pressed && { opacity: 0.85 },
                  ]}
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
              <Search size={20} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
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
              <SearchYatraCard
                key={item.id}
                item={item}
                onPress={() => router.push(`/yatra/${item.id}`)}
              />
            ))}
          </View>
        )}
      </Animated.ScrollView>

      <TravellerHomeNavbar
        backdropOpacity={backdropOpacity}
        unreadCount={unreadNotificationsCount}
      />

      {/* Organiser-Listed City & Destination Modals */}
      <PickerModal
        visible={pickerKind === "city"}
        title="Select From City"
        emptyHint="No starting cities listed by organisers yet."
        allLabel="All Cities"
        options={cities}
        selectedId={filters.cityId}
        onSelect={(cityId) => applyImmediateChange({ cityId }, { manualCity: true })}
        onClose={() => setPickerKind(null)}
      />

      <PickerModal
        visible={pickerKind === "destination"}
        title="Select Destination (To)"
        emptyHint="No destinations listed by organisers yet."
        allLabel="All Destinations"
        options={destinations}
        selectedId={filters.destinationId}
        onSelect={(destinationId) => applyImmediateChange({ destinationId })}
        onClose={() => setPickerKind(null)}
      />

      {/* Calendar Picker Modal for From Date & To Date */}
      <CalendarPickerModal
        visible={calendarField !== null}
        title={calendarField === "dateFrom" ? "Select From Date" : "Select To Date"}
        todayDate={todayIso}
        selectedDate={calendarField === "dateFrom" ? filters.dateFrom : filters.dateTo}
        minDate={calendarField === "dateTo" && filters.dateFrom ? filters.dateFrom : todayIso}
        rangeStart={filters.dateFrom || undefined}
        rangeEnd={filters.dateTo || undefined}
        onSelect={(iso) => {
          if (calendarField === "dateFrom") {
            const nextDateTo = filters.dateTo && filters.dateTo < iso ? "" : filters.dateTo;
            applyImmediateChange({ dateFrom: iso, dateTo: nextDateTo });
          } else if (calendarField === "dateTo") {
            applyImmediateChange({ dateTo: iso });
          }
        }}
        onClear={() => {
          if (calendarField === "dateFrom") {
            applyImmediateChange({ dateFrom: "" });
          } else if (calendarField === "dateTo") {
            applyImmediateChange({ dateTo: "" });
          }
        }}
        onClose={() => setCalendarField(null)}
      />
    </View>
  );
}

const s = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  scroll: {
    flex: 1,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  scrollContent: {
    flexGrow: 1,
  },

  headerGradient: {
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  headerTextWrap: {
    gap: 2,
  },
  title: {
    fontSize: 20,
    lineHeight: 25,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.DEEP_PURPLE,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },

  filterCard: {
    marginHorizontal: 18,
    marginTop: 2,
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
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
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  filterTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  filterDropdownTitle: {
    fontSize: 13.5,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  activeCountBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    alignItems: "center",
    justifyContent: "center",
  },
  activeCountText: {
    fontSize: 10.5,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.WHITE,
  },
  filterDropdownSub: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    marginTop: 1,
  },
  dropdownChevronBox: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  accordionClip: {
    overflow: "hidden",
  },
  filterBodyMeasured: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    gap: 11,
  },
  filterDivider: {
    marginTop: 12,
    height: StyleSheet.hairlineWidth,
    backgroundColor: homeTheme.colors.BORDER,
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
    gap: 4,
  },
  fieldLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
    marginBottom: 4,
  },
  selectBtn: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    borderRadius: 12,
    paddingHorizontal: 10,
  },
  selectBtnActive: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderColor: "rgba(104, 69, 184, 0.35)",
  },
  selectText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  selectPlaceholder: {
    color: homeTheme.colors.SECONDARY_TEXT,
    fontFamily: homeTheme.fonts.regular,
    fontWeight: "400",
  },
  inputWrap: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    borderRadius: 12,
    paddingHorizontal: 10,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 12.5,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.PRIMARY_TEXT,
    paddingVertical: 7,
  },
  rupeePrefix: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.SECONDARY_TEXT,
  },

  toggleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  miniToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  miniToggleActive: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  miniToggleText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  miniToggleTextActive: {
    color: homeTheme.colors.PRIMARY_PURPLE,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
  },

  validationText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: "#B42318",
  },

  ctaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 2,
  },
  searchBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  searchBtnPressed: {
    backgroundColor: homeTheme.colors.DEEP_PURPLE,
  },
  searchBtnText: {
    fontSize: 13,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },
  resetBtn: {
    minHeight: 42,
    paddingHorizontal: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: homeTheme.colors.WHITE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  resetBtnText: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },

  quickChipRow: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 4,
    gap: 8,
  },
  quickChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  quickChipActive: {
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    borderColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  quickChipText: {
    fontSize: 12,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  quickChipTextActive: {
    color: homeTheme.colors.WHITE,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
  },

  metaSortBar: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 8,
  },
  resultCount: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  sortRow: {
    gap: 8,
  },
  sortChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  sortChipActive: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderColor: "rgba(104, 69, 184, 0.4)",
  },
  sortChipText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  sortChipTextActive: {
    color: homeTheme.colors.PRIMARY_PURPLE,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
  },

  listWrap: {
    paddingHorizontal: 18,
    gap: 12,
  },

  skeletonCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  skeletonCover: {
    width: "100%",
    aspectRatio: 16 / 7.8,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  skeletonBody: {
    padding: 14,
    gap: 8,
  },
  skeletonTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  skeletonLine: {
    borderRadius: 6,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  skeletonFooter: {
    height: 24,
    width: "100%",
    borderRadius: 8,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    marginTop: 4,
  },

  stateCard: {
    marginHorizontal: 18,
    marginTop: 6,
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    alignItems: "center",
    gap: 8,
  },
  emptyIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  stateTitle: {
    fontSize: 13.5,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
    textAlign: "center",
  },
  stateSub: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
  },
  emptyActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 4,
  },
  stateBtn: {
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  stateBtnText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },
  stateBtnGhost: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  stateBtnGhostText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(37, 33, 45, 0.38)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: homeTheme.colors.WHITE,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 10,
    maxHeight: "76%",
    gap: 10,
  },
  modalHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: homeTheme.colors.BORDER,
    alignSelf: "center",
    marginBottom: 4,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  modalIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitle: {
    fontSize: 15,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  modalSub: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    alignItems: "center",
    justifyContent: "center",
  },
  modalSearchBox: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    borderRadius: 12,
    paddingHorizontal: 11,
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.PRIMARY_TEXT,
    paddingVertical: 7,
  },
  modalList: {
    maxHeight: 340,
  },
  modalOption: {
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 2,
  },
  modalOptionActive: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  modalOptionText: {
    fontSize: 13,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  modalOptionTextActive: {
    color: homeTheme.colors.PRIMARY_PURPLE,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
  },
  modalCheckCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    alignItems: "center",
    justifyContent: "center",
  },
  modalEmpty: {
    textAlign: "center",
    color: homeTheme.colors.SECONDARY_TEXT,
    fontFamily: homeTheme.fonts.regular,
    paddingVertical: 22,
    fontSize: 12,
  },
});

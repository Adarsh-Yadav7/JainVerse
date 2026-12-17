import { computeEffectiveYatraStatus } from "@jain-yatra/shared";
import { formatYatraDateRange } from "@/src/components/YatraCard";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { Calendar, Camera, ChevronRight, Plus, Users } from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  getTravellerNavbarHeight,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { getOrganiserBottomClearance } from "@/src/features/organiser/OrganiserBottomNavigation";
import { OrganiserNavbar } from "@/src/features/organiser/OrganiserNavbar";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

type YatraRow = {
  id: string;
  name: string;
  status: string;
  departure_date: string;
  return_date: string;
  total_seats: number;
  package_price: number;
};

type FilterKey = "all" | "published" | "ongoing" | "draft" | "completed" | "cancelled";

const BASE_FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "published", label: "Published" },
  { key: "ongoing", label: "Ongoing" },
  { key: "draft", label: "Drafts" },
  { key: "completed", label: "Completed" },
];

function statusBadgeStyle(status: string): { bg: string; fg: string } {
  switch (status) {
    case "published":
      return { bg: "#ECFDF3", fg: homeTheme.colors.SUCCESS };
    case "ongoing":
      return { bg: "#EFF6FF", fg: "#1D4ED8" };
    case "completed":
      return { bg: homeTheme.colors.LIGHT_LAVENDER, fg: homeTheme.colors.PRIMARY_PURPLE };
    case "cancelled":
    case "hidden":
      return { bg: "#FEF3F2", fg: "#B42318" };
    default:
      return { bg: "#F3F2F5", fg: homeTheme.colors.SECONDARY_TEXT };
  }
}

export default function OrganiserYatras() {
  const { profile } = useSession();
  const insets = useSafeAreaInsets();
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const [rows, setRows] = useState<YatraRow[]>([]);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!profile?.organiserId) {
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        await rpc("sync_yatra_lifecycle_statuses", { p_yatra_id: null }).catch(() => undefined);
        const { data, error: qErr } = await supabase
          .from("yatras")
          .select("id, name, status, departure_date, return_date, total_seats, package_price")
          .eq("organiser_id", profile.organiserId)
          .order("departure_date", { ascending: false });
        if (qErr) throw qErr;
        const normalized = ((data ?? []) as YatraRow[]).map((r) => ({
          ...r,
          status: computeEffectiveYatraStatus(r.status, r.departure_date, r.return_date),
        }));
        setRows(normalized);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load Yatras.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [profile?.organiserId],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const filters = useMemo(
    () =>
      rows.some((r) => r.status === "cancelled")
        ? [...BASE_FILTERS, { key: "cancelled" as const, label: "Cancelled" }]
        : BASE_FILTERS,
    [rows],
  );

  const visible = useMemo(
    () => (filter === "all" ? rows : rows.filter((r) => r.status === filter)),
    [rows, filter],
  );

  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const bottomPadding = getOrganiserBottomClearance(insets.bottom) + 22;

  return (
    <View style={s.root}>
      <Animated.ScrollView
        style={s.scroll}
        contentContainerStyle={[s.scrollContent, { paddingBottom: bottomPadding }]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={homeTheme.colors.PRIMARY_PURPLE}
            colors={[homeTheme.colors.PRIMARY_PURPLE]}
            progressViewOffset={navbarHeight}
          />
        }
      >
        <LinearGradient
          colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={[s.headerWrap, { paddingTop: navbarHeight + 6 }]}
        >
          <Text style={s.title}>Your Yatras</Text>
          <Text style={s.subtitle}>
            Create, publish, and manage post-Yatra memories
          </Text>

          <Pressable
            onPress={() => router.push("/organiser/yatra/edit")}
            style={({ pressed }) => [s.createBtn, pressed && { opacity: 0.9 }]}
          >
            <Plus size={16} strokeWidth={2.3} color={homeTheme.colors.WHITE} />
            <Text style={s.createBtnText}>Create New Yatra</Text>
          </Pressable>
        </LinearGradient>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={s.filterScroll}
          contentContainerStyle={s.filterRow}
        >
          {filters.map((item) => {
            const active = filter === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setFilter(item.key)}
                style={({ pressed }) => [
                  s.chip,
                  active && s.chipActive,
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Text style={[s.chipText, active && s.chipTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={s.bodyContainer}>
          {loading && rows.length === 0 ? (
            <View style={s.stateCard}>
              <ActivityIndicator color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={s.stateSub}>Loading your Yatras…</Text>
            </View>
          ) : error ? (
            <View style={s.stateCard}>
              <Text style={s.stateSub}>{error}</Text>
              <Pressable style={s.retryBtn} onPress={() => void load()}>
                <Text style={s.retryBtnText}>Try again</Text>
              </Pressable>
            </View>
          ) : visible.length === 0 ? (
            <View style={s.stateCard}>
              <View style={s.emptyIconBox}>
                <Calendar size={20} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
              </View>
              <Text style={s.emptyTitle}>
                {rows.length === 0 ? "No Yatras created yet" : "No Yatras match this filter"}
              </Text>
              <Text style={s.stateSub}>
                {rows.length === 0
                  ? "Create your first draft Yatra to publish it to travellers."
                  : "Try selecting All or create a new Yatra."}
              </Text>
            </View>
          ) : (
            visible.map((row) => {
              const badge = statusBadgeStyle(row.status);
              return (
                <Pressable
                  key={row.id}
                  onPress={() =>
                    router.push({ pathname: "/organiser/yatra/[id]", params: { id: row.id } })
                  }
                  style={({ pressed }) => [s.card, pressed && { opacity: 0.93 }]}
                >
                  <View style={s.cardTop}>
                    <Text style={s.yatraTitle} numberOfLines={2}>
                      {row.name}
                    </Text>
                    <View style={[s.statusPill, { backgroundColor: badge.bg }]}>
                      <Text style={[s.statusText, { color: badge.fg }]}>
                        {row.status.replace(/_/g, " ")}
                      </Text>
                    </View>
                  </View>

                  <View style={s.metaRow}>
                    <Calendar size={12.5} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
                    <Text style={s.metaText}>
                      {formatYatraDateRange(row.departure_date, row.return_date)}
                    </Text>
                  </View>

                  <View style={s.cardBottomRow}>
                    <View style={s.metaRow}>
                      <Users size={12.5} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
                      <Text style={s.metaText}>{row.total_seats} seats</Text>
                    </View>

                    <View style={s.pricePill}>
                      <Text style={s.priceText}>
                        ₹{Number(row.package_price).toLocaleString("en-IN")}
                      </Text>
                    </View>
                  </View>

                  {row.status === "completed" ? (
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        router.push({
                          pathname: "/organiser/gallery/[yatraId]",
                          params: { yatraId: row.id },
                        });
                      }}
                      style={({ pressed }) => [s.photoLink, pressed && { opacity: 0.8 }]}
                    >
                      <Camera size={13.5} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                      <Text style={s.photoLinkText}>Manage post-Yatra photos</Text>
                      <ChevronRight
                        size={14}
                        strokeWidth={2}
                        color={homeTheme.colors.PRIMARY_PURPLE}
                      />
                    </Pressable>
                  ) : null}
                </Pressable>
              );
            })
          )}
        </View>
      </Animated.ScrollView>

      <OrganiserNavbar backdropOpacity={backdropOpacity} />
    </View>
  );
}

const s = StyleSheet.create({
  root: {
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

  headerWrap: {
    paddingHorizontal: 18,
    paddingBottom: 12,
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
    marginTop: 2,
  },
  createBtn: {
    marginTop: 12,
    height: 44,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  createBtnText: {
    fontSize: 13.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },

  filterScroll: {
    flexGrow: 0,
  },
  filterRow: {
    paddingHorizontal: 18,
    paddingBottom: 10,
    gap: 8,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  chipActive: {
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    borderColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  chipText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  chipTextActive: {
    color: homeTheme.colors.WHITE,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
  },

  bodyContainer: {
    paddingHorizontal: 18,
    gap: 10,
  },
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 14,
    gap: 8,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
  },
  yatraTitle: {
    flex: 1,
    fontSize: 14.5,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusText: {
    fontSize: 11,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    textTransform: "capitalize",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  metaText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  cardBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 2,
  },
  pricePill: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 9,
  },
  priceText: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },

  photoLink: {
    marginTop: 2,
    paddingTop: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeTheme.colors.BORDER,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  photoLinkText: {
    flex: 1,
    fontSize: 12,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },

  stateCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  emptyIconBox: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 14,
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
  retryBtn: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  retryBtnText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
});

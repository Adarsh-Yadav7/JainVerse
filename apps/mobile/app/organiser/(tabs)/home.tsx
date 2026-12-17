import { computeEffectiveYatraStatus, istTodayIso } from "@jain-yatra/shared";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import {
  Bell,
  Calendar,
  ChevronRight,
  Plus,
  Users,
} from "lucide-react-native";
import { useCallback, useState } from "react";
import {
  Animated,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatYatraDateRange } from "@/src/components/YatraCard";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  getTravellerNavbarHeight,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { HomeModalRowsSkeleton } from "@/src/features/home/UserLoader";
import { getOrganiserBottomClearance } from "@/src/features/organiser/OrganiserBottomNavigation";
import { OrganiserNavbar } from "@/src/features/organiser/OrganiserNavbar";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

type UpcomingYatraItem = {
  id: string;
  name: string;
  status: string;
  departure_date: string;
  return_date: string;
  total_seats: number;
  package_price: number;
};

type ActivityItem = {
  id: string;
  title: string;
  body: string;
  category: string;
  created_at: string;
};

function yatraStatusTone(status: string): { bg: string; fg: string } {
  switch (status) {
    case "published":
      return { bg: "#ECFDF3", fg: homeTheme.colors.SUCCESS };
    case "ongoing":
      return { bg: "#EFF6FF", fg: "#1D4ED8" };
    case "pending_review":
      return { bg: "#FEF3C7", fg: "#92400E" };
    default:
      return { bg: homeTheme.colors.LIGHT_LAVENDER, fg: homeTheme.colors.PRIMARY_PURPLE };
  }
}

export default function OrganiserHome() {
  const { profile } = useSession();
  const insets = useSafeAreaInsets();
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const [upcoming, setUpcoming] = useState<UpcomingYatraItem[]>([]);
  const [recent, setRecent] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        await rpc("sync_yatra_lifecycle_statuses", { p_yatra_id: null }).catch(() => undefined);
        const today = istTodayIso();
        const [upcomingRes, alertsRes] = await Promise.all([
          profile?.organiserId
            ? supabase
                .from("yatras")
                .select(
                  "id, name, status, departure_date, return_date, total_seats, package_price",
                )
                .eq("organiser_id", profile.organiserId)
                .gte("return_date", today)
                .in("status", ["published", "ongoing", "draft", "pending_review"])
                .order("departure_date", { ascending: true })
                .limit(5)
            : Promise.resolve({ data: [], error: null }),
          supabase
            .from("notifications")
            .select("id, title, body, category, created_at")
            .order("created_at", { ascending: false })
            .limit(6),
        ]);

        if (upcomingRes.error) throw upcomingRes.error;
        if (alertsRes.error) throw alertsRes.error;

        const normalizedUpcoming = ((upcomingRes.data ?? []) as UpcomingYatraItem[])
          .map((item) => ({
            ...item,
            status: computeEffectiveYatraStatus(item.status, item.departure_date, item.return_date),
          }))
          .filter((item) => item.status !== "completed" && item.status !== "cancelled");

        setUpcoming(normalizedUpcoming);
        setRecent((alertsRes.data ?? []) as ActivityItem[]);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load organiser home.");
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
        {/* Top Lavender Header */}
        <LinearGradient
          colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={[s.headerWrap, { paddingTop: navbarHeight + 6 }]}
        >
          <Text style={s.title}>{profile?.fullName || "Dashboard"}</Text>
          <Text style={s.subtitle}>
            Manage your Yatras, traveller requests, and group updates
          </Text>

          {/* Quick Actions */}
          <View style={s.actionsRow}>
            <Pressable
              onPress={() => router.push("/organiser/yatra/edit")}
              style={({ pressed }) => [s.primaryCta, pressed && { opacity: 0.9 }]}
            >
              <Plus size={16} strokeWidth={2.3} color={homeTheme.colors.WHITE} />
              <Text style={s.primaryCtaText}>Create a Yatra</Text>
            </Pressable>

            <Pressable
              onPress={() => router.push("/organiser/yatras")}
              style={({ pressed }) => [s.secondaryCta, pressed && { opacity: 0.85 }]}
            >
              <Calendar size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={s.secondaryCtaText}>Manage Yatras</Text>
            </Pressable>
          </View>
        </LinearGradient>

        <View style={s.bodyContainer}>
          {loading && upcoming.length === 0 && recent.length === 0 ? (
            <HomeModalRowsSkeleton count={4} />
          ) : error ? (
            <View style={s.stateCard}>
              <Text style={s.errorTitle}>Could not load organiser home</Text>
              <Text style={s.stateSub}>{error}</Text>
              <Pressable style={s.retryBtn} onPress={() => void load()}>
                <Text style={s.retryBtnText}>Try again</Text>
              </Pressable>
            </View>
          ) : (
            <>
              {/* Upcoming Yatras */}
              <View style={s.sectionBlock}>
                <View style={s.sectionHeaderRow}>
                  <Text style={s.sectionTitle}>Ongoing & Upcoming Yatras</Text>
                  <Pressable
                    onPress={() => router.push("/organiser/yatras")}
                    hitSlop={8}
                    style={({ pressed }) => [s.viewAllBtn, pressed && { opacity: 0.7 }]}
                  >
                    <Text style={s.viewAllText}>View all</Text>
                    <ChevronRight
                      size={15}
                      strokeWidth={2}
                      color={homeTheme.colors.PRIMARY_PURPLE}
                    />
                  </Pressable>
                </View>

                {upcoming.length === 0 ? (
                  <View style={s.stateCard}>
                    <View style={s.emptyIconBox}>
                      <Calendar size={18} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                    </View>
                    <Text style={s.stateSub}>
                      No ongoing or upcoming Yatras scheduled yet. Tap Create a Yatra above to start one.
                    </Text>
                  </View>
                ) : (
                  <View style={s.activityList}>
                    {upcoming.map((item) => {
                      const tone = yatraStatusTone(item.status);
                      return (
                        <Pressable
                          key={item.id}
                          onPress={() =>
                            router.push({
                              pathname: "/organiser/yatra/[id]",
                              params: { id: item.id },
                            })
                          }
                          style={({ pressed }) => [s.yatraCard, pressed && { opacity: 0.93 }]}
                        >
                          <View style={s.yatraTopRow}>
                            <Text style={s.yatraTitle} numberOfLines={1}>
                              {item.name}
                            </Text>
                            <View style={[s.categoryPill, { backgroundColor: tone.bg }]}>
                              <Text style={[s.categoryPillText, { color: tone.fg }]}>
                                {item.status.replace(/_/g, " ")}
                              </Text>
                            </View>
                          </View>

                          <View style={s.yatraMetaRow}>
                            <Calendar
                              size={12.5}
                              strokeWidth={2}
                              color={homeTheme.colors.SECONDARY_TEXT}
                            />
                            <Text style={s.yatraMetaText}>
                              {formatYatraDateRange(item.departure_date, item.return_date)}
                            </Text>
                          </View>

                          <View style={s.yatraBottomRow}>
                            <View style={s.yatraMetaRow}>
                              <Users
                                size={12.5}
                                strokeWidth={2}
                                color={homeTheme.colors.SECONDARY_TEXT}
                              />
                              <Text style={s.yatraMetaText}>{item.total_seats} seats</Text>
                            </View>
                            <View style={s.yatraPriceWrap}>
                              <Text style={s.yatraPriceText}>
                                ₹{Number(item.package_price).toLocaleString("en-IN")}
                              </Text>
                              <ChevronRight
                                size={15}
                                strokeWidth={2}
                                color={homeTheme.colors.PRIMARY_PURPLE}
                              />
                            </View>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>

              {/* Recent Activity */}
              <View style={s.sectionBlock}>
                <View style={s.sectionHeaderRow}>
                  <Text style={s.sectionTitle}>Recent Activity</Text>
                  <Pressable
                    onPress={() => router.push("/organiser/alerts")}
                    hitSlop={8}
                    style={({ pressed }) => [s.viewAllBtn, pressed && { opacity: 0.7 }]}
                  >
                    <Text style={s.viewAllText}>See all</Text>
                    <ChevronRight
                      size={15}
                      strokeWidth={2}
                      color={homeTheme.colors.PRIMARY_PURPLE}
                    />
                  </Pressable>
                </View>

                {recent.length === 0 ? (
                  <View style={s.stateCard}>
                    <View style={s.emptyIconBox}>
                      <Bell size={18} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                    </View>
                    <Text style={s.stateSub}>
                      New interest requests, payments, and moderation updates will appear here.
                    </Text>
                  </View>
                ) : (
                  <View style={s.activityList}>
                    {recent.map((item) => (
                      <Pressable
                        key={item.id}
                        onPress={() => router.push("/organiser/alerts")}
                        style={({ pressed }) => [s.activityCard, pressed && { opacity: 0.93 }]}
                      >
                        <View style={s.activityTop}>
                          <View style={s.categoryPill}>
                            <Text style={s.categoryPillText}>{item.category}</Text>
                          </View>
                          <Text style={s.dateText}>{item.created_at.slice(0, 10)}</Text>
                        </View>
                        <Text style={s.activityTitle}>{item.title}</Text>
                        <Text style={s.activityBody}>{item.body}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            </>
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
    paddingBottom: 14,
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

  actionsRow: {
    marginTop: 12,
    flexDirection: "row",
    gap: 10,
  },
  primaryCta: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  primaryCtaText: {
    fontSize: 13,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },
  secondaryCta: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  secondaryCtaText: {
    fontSize: 13,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },

  bodyContainer: {
    paddingHorizontal: 18,
    gap: 18,
  },
  sectionBlock: {
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    fontSize: 14,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
    letterSpacing: -0.2,
  },
  viewAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  viewAllText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },

  activityList: {
    gap: 9,
  },
  yatraCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 13,
    gap: 7,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  yatraTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  yatraTitle: {
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  yatraMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  yatraMetaText: {
    fontSize: 11.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  yatraBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#F0EDF7",
  },
  yatraPriceWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  yatraPriceText: {
    fontSize: 13,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },

  activityCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 13,
    gap: 5,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  activityTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  categoryPill: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  categoryPillText: {
    fontSize: 10.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
    textTransform: "capitalize",
  },
  dateText: {
    fontSize: 11,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  activityTitle: {
    fontSize: 13.5,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  activityBody: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },

  stateCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 18,
    alignItems: "center",
    gap: 8,
  },
  emptyIconBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  errorTitle: {
    fontSize: 14,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: "#B42318",
  },
  stateSub: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
  },
  retryBtn: {
    marginTop: 2,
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

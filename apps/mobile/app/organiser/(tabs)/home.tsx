import { APPROVAL_COPY } from "@jain-yatra/shared";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import {
  Bell,
  Calendar,
  ChevronRight,
  Info,
  Plus,
  Sparkles,
} from "lucide-react-native";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Pressable,
  RefreshControl,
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

type DashboardStats = {
  yatras: number;
  upcoming: number;
  completed: number;
  interested: number;
  approved: number;
  confirmed: number;
  seats_remaining: number;
  collected: number;
  refunds_pending: number;
};

type ActivityItem = {
  id: string;
  title: string;
  body: string;
  category: string;
  created_at: string;
};

type DraftSummary = {
  draftCount: number;
  failedPayments: number;
};

export default function OrganiserHome() {
  const { profile } = useSession();
  const insets = useSafeAreaInsets();
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [extra, setExtra] = useState<DraftSummary>({ draftCount: 0, failedPayments: 0 });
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
        const [dash, draftsRes, alertsRes] = await Promise.all([
          rpc<DashboardStats>("organiser_dashboard"),
          profile?.organiserId
            ? supabase
                .from("yatras")
                .select("id", { count: "exact", head: true })
                .eq("organiser_id", profile.organiserId)
                .eq("status", "draft")
            : Promise.resolve({ count: 0 }),
          supabase
            .from("notifications")
            .select("id, title, body, category, created_at")
            .order("created_at", { ascending: false })
            .limit(5),
        ]);
        setStats(dash);
        setExtra((prev) => ({ ...prev, draftCount: draftsRes.count ?? 0 }));
        setRecent((alertsRes.data ?? []) as ActivityItem[]);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load organiser dashboard.");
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

  const metrics: { label: string; value: string; accent?: boolean }[] = stats
    ? [
        { label: "Total Yatras", value: String(stats.yatras) },
        { label: "Upcoming", value: String(stats.upcoming) },
        { label: "Drafts", value: String(extra.draftCount) },
        { label: "Completed", value: String(stats.completed) },
        { label: "Interested requests", value: String(stats.interested) },
        { label: "Approved (unpaid)", value: String(stats.approved) },
        { label: "Confirmed seats", value: String(stats.confirmed), accent: true },
        { label: "Seats open", value: String(stats.seats_remaining) },
        {
          label: "Collected",
          value: `₹${Number(stats.collected).toLocaleString("en-IN")}`,
          accent: true,
        },
        { label: "Refunds pending", value: String(stats.refunds_pending) },
      ]
    : [];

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
          <View style={s.kickerRow}>
            <Sparkles size={13} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
            <Text style={s.kicker}>JainVerse Organiser</Text>
          </View>
          <Text style={s.title}>{profile?.fullName || "Dashboard"}</Text>
          <Text style={s.subtitle}>
            Manage your Yatras, traveller requests, and group updates
          </Text>

          {/* Approval Notice Banner */}
          <View style={s.noticeBanner}>
            <Info size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
            <Text style={s.noticeText}>{APPROVAL_COPY}</Text>
          </View>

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
          {/* KPI Grid */}
          {loading && !stats ? (
            <View style={s.stateCard}>
              <ActivityIndicator color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={s.stateSub}>Loading organiser metrics…</Text>
            </View>
          ) : error ? (
            <View style={s.stateCard}>
              <Text style={s.errorTitle}>Could not load metrics</Text>
              <Text style={s.stateSub}>{error}</Text>
              <Pressable style={s.retryBtn} onPress={() => void load()}>
                <Text style={s.retryBtnText}>Try again</Text>
              </Pressable>
            </View>
          ) : (
            <View style={s.sectionBlock}>
              <Text style={s.sectionTitle}>Overview Metrics</Text>
              <View style={s.grid}>
                {metrics.map((item) => (
                  <View
                    key={item.label}
                    style={[s.metricCard, item.accent && s.metricAccent]}
                  >
                    <Text style={s.metricLabel} numberOfLines={1}>
                      {item.label}
                    </Text>
                    <Text style={[s.metricValue, item.accent && s.metricValueAccent]}>
                      {item.value}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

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
  kickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 2,
  },
  kicker: {
    fontSize: 11.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
    letterSpacing: 0.3,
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

  noticeBanner: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.DEEP_PURPLE,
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

  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  metricCard: {
    width: "48.3%",
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    gap: 3,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.03,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  metricAccent: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderColor: "rgba(104, 69, 184, 0.22)",
  },
  metricLabel: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  metricValue: {
    fontSize: 19,
    lineHeight: 24,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  metricValueAccent: {
    color: homeTheme.colors.PRIMARY_PURPLE,
  },

  activityList: {
    gap: 9,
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

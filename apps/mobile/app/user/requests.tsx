import { APPROVAL_COPY } from "@jain-yatra/shared";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { ArrowRight, ClipboardList, CreditCard, Info } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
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
  TravellerHomeNavbar,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { HomeModalRowsSkeleton } from "@/src/features/home/UserLoader";
import { supabase } from "@/src/lib/supabase";
import { homeTheme } from "@/src/theme";

type Row = {
  id: string;
  status: string;
  yatra_id: string;
  rejection_reason: string | null;
  name?: string;
};

function statusTone(status: string): { bg: string; fg: string } {
  switch (status.toLowerCase()) {
    case "confirmed":
      return { bg: "#ECFDF3", fg: homeTheme.colors.SUCCESS };
    case "approved":
      return { bg: "#FEF3C7", fg: "#92400E" };
    case "rejected":
    case "cancelled":
      return { bg: "#FEF3F2", fg: "#B42318" };
    default:
      return { bg: homeTheme.colors.LIGHT_LAVENDER, fg: homeTheme.colors.PRIMARY_PURPLE };
  }
}

function formatStatusLabel(status: string): string {
  return status
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function RequestsScreen() {
  const { profile, unreadNotificationsCount, refreshUnreadNotifications } = useSession();
  const insets = useSafeAreaInsets();
  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (!profile) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const { data } = await supabase
        .from("interest_requests")
        .select("id, status, yatra_id, rejection_reason")
        .eq("user_id", profile.userId)
        .order("created_at", { ascending: false });
      const list = (data ?? []) as Row[];
      const ids = list.map((row) => row.yatra_id);
      const { data: yatras } = ids.length
        ? await supabase.from("yatras").select("id, name").in("id", ids)
        : { data: [] };
      const names = new Map((yatras ?? []).map((row) => [row.id as string, row.name as string]));
      setRows(list.map((row) => ({ ...row, name: names.get(row.yatra_id) })));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [profile]);

  useEffect(() => {
    void load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void refreshUnreadNotifications();
    }, [refreshUnreadNotifications]),
  );

  return (
    <View style={s.root}>
      <Animated.ScrollView
        style={s.scroll}
        contentContainerStyle={[
          s.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void Promise.all([load(true), refreshUnreadNotifications()])}
            tintColor={homeTheme.colors.PRIMARY_PURPLE}
            colors={[homeTheme.colors.PRIMARY_PURPLE]}
            progressViewOffset={navbarHeight}
          />
        }
      >
        <LinearGradient
          colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[s.heroHeader, { paddingTop: navbarHeight + 10 }]}
        >
          <Text style={s.title}>My Requests</Text>
          <Text style={s.subtitle}>
            Track organiser approvals and complete payment when approved.
          </Text>
        </LinearGradient>

        <View style={s.body}>
          <View style={s.noticeBanner}>
            <Info size={15} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
            <Text style={s.noticeText}>{APPROVAL_COPY}</Text>
          </View>

          {loading ? (
            <HomeModalRowsSkeleton count={4} />
          ) : rows.length === 0 ? (
            <View style={s.emptyCard}>
              <View style={s.emptyIconBox}>
                <ClipboardList size={20} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
              </View>
              <Text style={s.emptyTitle}>No requests yet</Text>
              <Text style={s.emptySub}>
                When you express interest in a Yatra, its approval and seat status will appear here.
              </Text>
              <Pressable
                onPress={() => router.push("/user/search")}
                style={({ pressed }) => [s.primaryBtn, pressed && { opacity: 0.9 }]}
              >
                <Text style={s.primaryBtnText}>Explore Yatras</Text>
              </Pressable>
            </View>
          ) : (
            rows.map((row) => {
              const tone = statusTone(row.status);
              return (
                <Pressable
                  key={row.id}
                  onPress={() => router.push({ pathname: "/user/yatra/[id]", params: { id: row.yatra_id } })}
                  style={({ pressed }) => [s.card, pressed && { opacity: 0.94 }]}
                >
                  <View style={s.cardTopRow}>
                    <Text style={s.yatraTitle} numberOfLines={2}>
                      {row.name || "Yatra"}
                    </Text>
                    <View style={[s.statusPill, { backgroundColor: tone.bg }]}>
                      <Text style={[s.statusText, { color: tone.fg }]}>
                        {formatStatusLabel(row.status)}
                      </Text>
                    </View>
                  </View>

                  {row.rejection_reason ? (
                    <View style={s.reasonBox}>
                      <Text style={s.reasonLabel}>Organiser note</Text>
                      <Text style={s.reasonText}>{row.rejection_reason}</Text>
                    </View>
                  ) : null}

                  <View style={s.cardFooter}>
                    {row.status === "approved" ? (
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: "/user/pay/[interestId]",
                            params: { interestId: row.id },
                          })
                        }
                        style={({ pressed }) => [s.payBtn, pressed && { opacity: 0.9 }]}
                      >
                        <CreditCard size={14} strokeWidth={2} color={homeTheme.colors.WHITE} />
                        <Text style={s.payBtnText}>Pay & Confirm Seat</Text>
                      </Pressable>
                    ) : (
                      <View style={s.viewLink}>
                        <Text style={s.viewLinkText}>View Yatra details</Text>
                        <ArrowRight size={13} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
                      </View>
                    )}
                  </View>
                </Pressable>
              );
            })
          )}
        </View>
      </Animated.ScrollView>

      <TravellerHomeNavbar
        backdropOpacity={backdropOpacity}
        unreadCount={unreadNotificationsCount}
        showBack
      />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: homeTheme.colors.SOFT_BACKGROUND },
  scroll: { flex: 1, backgroundColor: homeTheme.colors.SOFT_BACKGROUND },
  scrollContent: { flexGrow: 1 },
  heroHeader: {
    paddingHorizontal: 18,
    paddingBottom: 14,
    gap: 3,
  },
  title: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 21,
    lineHeight: 26,
    fontWeight: "700",
    letterSpacing: -0.3,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  subtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 16,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  body: {
    paddingHorizontal: 18,
    gap: 11,
  },
  noticeBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E0D3F7",
    padding: 12,
  },
  noticeText: {
    flex: 1,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 11.5,
    lineHeight: 16.5,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  card: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 14,
    gap: 10,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  yatraTitle: {
    flex: 1,
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11,
    fontWeight: "600",
  },
  reasonBox: {
    backgroundColor: "#FEF3F2",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#FECDCA",
    padding: 10,
    gap: 2,
  },
  reasonLabel: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11,
    color: "#B42318",
  },
  reasonText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 16.5,
    color: "#7A271A",
  },
  cardFooter: {
    paddingTop: 2,
  },
  payBtn: {
    height: 40,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  payBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },
  viewLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  viewLinkText: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  emptyCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  emptyIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14.5,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  emptySub: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
  },
  primaryBtn: {
    marginTop: 6,
    height: 40,
    paddingHorizontal: 18,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12.5,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },
});

import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { Bell, CheckCheck } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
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
  TravellerHomeNavbar,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { NotificationCard } from "@/src/features/notifications/components/NotificationCard";
import {
  getNotificationPresentation,
  NOTIFICATION_FILTERS,
  NOTIFICATION_PAGE_SIZE,
  type NotificationFilterKey,
  type NotificationRow,
} from "@/src/features/notifications/notificationHelpers";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

function NotificationSkeletonCard() {
  return (
    <View style={s.skeletonCard}>
      <View style={s.skeletonIcon} />
      <View style={s.skeletonBody}>
        <View style={[s.skeletonLine, { width: "42%", height: 11 }]} />
        <View style={[s.skeletonLine, { width: "76%", height: 14 }]} />
        <View style={[s.skeletonLine, { width: "90%", height: 11 }]} />
      </View>
    </View>
  );
}

export default function NotificationsScreen() {
  const {
    profile,
    unreadNotificationsCount,
    setUnreadNotificationsCount,
    refreshUnreadNotifications,
  } = useSession();
  const insets = useSafeAreaInsets();
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const [activeFilter, setActiveFilter] = useState<NotificationFilterKey>("all");
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [yatraNamesById, setYatraNamesById] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const rowsLengthRef = useRef(0);
  rowsLengthRef.current = rows.length;

  const hydrateYatraNames = useCallback(async (items: NotificationRow[]) => {
    const ids = Array.from(
      new Set(
        items
          .filter((item) => !item.data?.yatra_name && item.data?.yatra_id)
          .map((item) => String(item.data!.yatra_id)),
      ),
    );
    if (ids.length === 0) return;
    const { data } = await supabase.from("yatra_cards").select("id, name").in("id", ids);
    if (!data || data.length === 0) return;
    setYatraNamesById((prev) => {
      const next = { ...prev };
      for (const row of data as { id: string; name: string }[]) {
        next[row.id] = row.name;
      }
      return next;
    });
  }, []);

  const fetchPage = useCallback(
    async ({
      filter,
      offset,
      append,
      isRefresh = false,
    }: {
      filter: NotificationFilterKey;
      offset: number;
      append: boolean;
      isRefresh?: boolean;
    }) => {
      if (!profile?.userId) return;
      const reqId = ++requestIdRef.current;

      if (append) setLoadingMore(true);
      else if (isRefresh) setRefreshing(true);
      else setLoading(true);

      setError(null);

      try {
        let query = supabase
          .from("notifications")
          .select("id, user_id, category, title, body, data, read_at, created_at")
          .eq("user_id", profile.userId);

        if (filter === "unread") {
          query = query.is("read_at", null);
        } else if (filter === "yatra_updates") {
          query = query.in("category", ["discovery", "travel"]);
        } else if (filter === "booking_payments") {
          query = query.eq("category", "booking");
        } else if (filter === "general") {
          query = query.eq("category", "general");
        }

        const { data, error: fetchErr } = await query
          .order("created_at", { ascending: false })
          .range(offset, offset + NOTIFICATION_PAGE_SIZE - 1);

        if (reqId !== requestIdRef.current) return;
        if (fetchErr) throw fetchErr;

        const batch = (data ?? []) as NotificationRow[];
        setHasMore(batch.length === NOTIFICATION_PAGE_SIZE);
        setRows((prev) => (append ? [...prev, ...batch] : batch));
        void hydrateYatraNames(batch);
      } catch (err) {
        if (reqId !== requestIdRef.current) return;
        setError(err instanceof Error ? err.message : "Could not load notifications.");
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false);
          setRefreshing(false);
          setLoadingMore(false);
        }
      }
    },
    [profile?.userId, hydrateYatraNames],
  );

  useEffect(() => {
    void fetchPage({ filter: activeFilter, offset: 0, append: false });
  }, [activeFilter, fetchPage]);

  useFocusEffect(
    useCallback(() => {
      void refreshUnreadNotifications();
      void fetchPage({
        filter: activeFilter,
        offset: 0,
        append: false,
        isRefresh: rowsLengthRef.current > 0,
      });

      if (!profile?.userId) return;
      const channel = supabase
        .channel(`notifications-feed-${profile.userId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${profile.userId}`,
          },
          () => {
            void refreshUnreadNotifications();
            void fetchPage({ filter: activeFilter, offset: 0, append: false, isRefresh: true });
          },
        )
        .subscribe();

      return () => {
        void supabase.removeChannel(channel);
      };
    }, [activeFilter, fetchPage, profile?.userId, refreshUnreadNotifications]),
  );

  async function markOneRead(item: NotificationRow) {
    if (!profile?.userId || item.read_at) return;
    const nowIso = new Date().toISOString();

    setRows((prev) => {
      const updated = prev.map((r) => (r.id === item.id ? { ...r, read_at: nowIso } : r));
      return activeFilter === "unread" ? updated.filter((r) => r.read_at === null) : updated;
    });
    setUnreadNotificationsCount((prev) => Math.max(prev - 1, 0));

    const { error: updErr } = await supabase
      .from("notifications")
      .update({ read_at: nowIso })
      .eq("id", item.id)
      .eq("user_id", profile.userId);

    if (updErr) {
      setError(updErr.message);
      void refreshUnreadNotifications();
      void fetchPage({ filter: activeFilter, offset: 0, append: false, isRefresh: true });
    } else {
      void refreshUnreadNotifications();
    }
  }

  async function markAllRead() {
    if (!profile?.userId || unreadNotificationsCount === 0 || markingAll) return;
    setMarkingAll(true);
    setError(null);

    try {
      const nowIso = new Date().toISOString();
      await rpc<number>("mark_all_notifications_read", { p_category: null });

      setRows((prev) =>
        activeFilter === "unread"
          ? []
          : prev.map((r) => (r.read_at ? r : { ...r, read_at: nowIso })),
      );
      setUnreadNotificationsCount(0);
      await refreshUnreadNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not mark notifications as read.");
      await refreshUnreadNotifications();
    } finally {
      setMarkingAll(false);
    }
  }

  function handleOpenNotification(item: NotificationRow) {
    if (!item.read_at) {
      void markOneRead(item);
    }
    const presentation = getNotificationPresentation(item);
    if (!presentation.target) return;

    if (presentation.target.pathname === "/user/yatra/[id]") {
      router.push(presentation.target);
    } else if (presentation.target.pathname === "/user/pay/[interestId]") {
      router.push(presentation.target);
    } else if (presentation.target.pathname === "/chat/[threadId]") {
      router.push(presentation.target);
    } else if (presentation.target.pathname === "/user/profile") {
      router.push("/user/profile");
    } else if (presentation.target.pathname === "/user/edit-profile") {
      router.push("/user/edit-profile");
    }
  }

  function renderEmptyState() {
    const label = NOTIFICATION_FILTERS.find((f) => f.key === activeFilter)?.label ?? "All";
    const sub =
      activeFilter === "unread"
        ? "You are all caught up. New alerts for Yatras, requests and bookings will appear here."
        : activeFilter === "yatra_updates"
          ? "New Yatras from your home city, schedule changes, cancellations and organiser announcements appear here."
          : activeFilter === "booking_payments"
            ? "Approvals, payment confirmations, waitlists and booking updates appear here."
            : activeFilter === "general"
              ? "Account updates, profile reminders and JainVerse announcements appear here."
              : "You have no notifications yet.";

    return (
      <View style={s.emptyCard}>
        <View style={s.emptyIconWrap}>
          <Bell size={22} strokeWidth={1.9} color={homeTheme.colors.PRIMARY_PURPLE} />
        </View>
        <Text style={s.emptyTitle}>
          No {label === "All" ? "" : `${label} `}notifications
        </Text>
        <Text style={s.emptySub}>{sub}</Text>
        {activeFilter !== "all" ? (
          <Pressable
            style={({ pressed }) => [s.emptyBtn, pressed && { opacity: 0.88 }]}
            onPress={() => setActiveFilter("all")}
          >
            <Text style={s.emptyBtnText}>View All Notifications</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const bottomPadding = Math.max(insets.bottom, 16) + 20;

  const listHeader = (
    <View>
      {/* Lavender Header */}
      <LinearGradient
        colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={[s.headerWrap, { paddingTop: navbarHeight + 6 }]}
      >
        <View style={s.headerTopRow}>
          <View style={s.headerTextCol}>
            <View style={s.titleRow}>
              <Text style={s.title}>Notifications</Text>
              {unreadNotificationsCount > 0 ? (
                <View style={s.unreadCountPill}>
                  <Text style={s.unreadCountPillText}>{unreadNotificationsCount} unread</Text>
                </View>
              ) : null}
            </View>
            <Text style={s.subtitle}>Stay updated with your JainVerse activities</Text>
          </View>

          <Pressable
            onPress={() => void markAllRead()}
            disabled={unreadNotificationsCount === 0 || markingAll}
            style={({ pressed }) => [
              s.markAllBtn,
              (unreadNotificationsCount === 0 || markingAll) && s.markAllBtnDisabled,
              pressed && unreadNotificationsCount > 0 && { opacity: 0.8 },
            ]}
          >
            {markingAll ? (
              <ActivityIndicator size="small" color={homeTheme.colors.PRIMARY_PURPLE} />
            ) : (
              <>
                <CheckCheck
                  size={13.5}
                  strokeWidth={2.2}
                  color={
                    unreadNotificationsCount === 0
                      ? homeTheme.colors.SECONDARY_TEXT
                      : homeTheme.colors.PRIMARY_PURPLE
                  }
                />
                <Text
                  style={[
                    s.markAllBtnText,
                    unreadNotificationsCount === 0 && s.markAllBtnTextDisabled,
                  ]}
                >
                  Mark all
                </Text>
              </>
            )}
          </Pressable>
        </View>
      </LinearGradient>

      {/* Filter Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={s.filterScroll}
        contentContainerStyle={s.filterRow}
      >
        {NOTIFICATION_FILTERS.map((f) => {
          const active = activeFilter === f.key;
          const showUnreadBadge = f.key === "unread" && unreadNotificationsCount > 0;
          return (
            <Pressable
              key={f.key}
              style={({ pressed }) => [
                s.filterChip,
                active && s.filterChipActive,
                pressed && { opacity: 0.85 },
              ]}
              onPress={() => setActiveFilter(f.key)}
            >
              <Text style={[s.filterChipText, active && s.filterChipTextActive]}>
                {f.label}
                {showUnreadBadge ? ` (${unreadNotificationsCount})` : ""}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {error ? (
        <View style={s.errorBanner}>
          <Text style={s.errorText}>{error}</Text>
          <Pressable
            onPress={() => void fetchPage({ filter: activeFilter, offset: 0, append: false })}
          >
            <Text style={s.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={s.root}>
      {loading ? (
        <ScrollView
          style={s.scroll}
          contentContainerStyle={[s.scrollContent, { paddingBottom: bottomPadding }]}
          showsVerticalScrollIndicator={false}
        >
          {listHeader}
          <View style={s.skeletonList}>
            <NotificationSkeletonCard />
            <NotificationSkeletonCard />
            <NotificationSkeletonCard />
            <NotificationSkeletonCard />
          </View>
        </ScrollView>
      ) : (
        <Animated.FlatList
          data={rows}
          keyExtractor={(item) => item.id}
          style={s.scroll}
          contentContainerStyle={[s.listContent, { paddingBottom: bottomPadding }]}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={onScroll}
          ListHeaderComponent={listHeader}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                void refreshUnreadNotifications();
                void fetchPage({
                  filter: activeFilter,
                  offset: 0,
                  append: false,
                  isRefresh: true,
                });
              }}
              tintColor={homeTheme.colors.PRIMARY_PURPLE}
              colors={[homeTheme.colors.PRIMARY_PURPLE]}
              progressViewOffset={navbarHeight}
            />
          }
          ListEmptyComponent={<View style={s.emptyWrap}>{renderEmptyState()}</View>}
          renderItem={({ item }) => {
            const meta = getNotificationPresentation(item);
            const fallbackYatraName =
              meta.yatraName ??
              (item.data?.yatra_id ? yatraNamesById[String(item.data.yatra_id)] ?? null : null);

            return (
              <View style={s.cardWrap}>
                <NotificationCard
                  item={item}
                  presentation={meta}
                  yatraName={fallbackYatraName}
                  onPress={() => handleOpenNotification(item)}
                  onMarkRead={() => void markOneRead(item)}
                />
              </View>
            );
          }}
          ListFooterComponent={
            hasMore ? (
              <View style={s.footerWrap}>
                <Pressable
                  style={({ pressed }) => [s.loadMoreBtn, pressed && { opacity: 0.85 }]}
                  disabled={loadingMore}
                  onPress={() =>
                    void fetchPage({
                      filter: activeFilter,
                      offset: rows.length,
                      append: true,
                    })
                  }
                >
                  {loadingMore ? (
                    <ActivityIndicator size="small" color={homeTheme.colors.PRIMARY_PURPLE} />
                  ) : (
                    <Text style={s.loadMoreText}>Load older notifications</Text>
                  )}
                </Pressable>
              </View>
            ) : null
          }
        />
      )}

      <TravellerHomeNavbar
        backdropOpacity={backdropOpacity}
        unreadCount={unreadNotificationsCount}
        showBack
      />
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
  listContent: {
    flexGrow: 1,
    gap: 10,
  },

  headerWrap: {
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  title: {
    fontSize: 20,
    lineHeight: 25,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.DEEP_PURPLE,
    letterSpacing: -0.3,
  },
  unreadCountPill: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  unreadCountPillText: {
    fontSize: 11,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },

  markAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    marginTop: 2,
  },
  markAllBtnDisabled: {
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  markAllBtnText: {
    fontSize: 11.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  markAllBtnTextDisabled: {
    color: homeTheme.colors.SECONDARY_TEXT,
  },

  filterScroll: {
    flexGrow: 0,
  },
  filterRow: {
    paddingHorizontal: 18,
    paddingBottom: 8,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  filterChipActive: {
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    borderColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  filterChipText: {
    fontSize: 12,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  filterChipTextActive: {
    color: homeTheme.colors.WHITE,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
  },

  errorBanner: {
    marginHorizontal: 18,
    marginTop: 6,
    backgroundColor: "#FEF3F2",
    borderWidth: 1,
    borderColor: "#FECDCA",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: "#B42318",
  },
  retryText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },

  skeletonList: {
    paddingHorizontal: 18,
    paddingTop: 6,
    gap: 10,
  },
  skeletonCard: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  skeletonIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  skeletonBody: {
    flex: 1,
    gap: 8,
  },
  skeletonLine: {
    borderRadius: 6,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },

  cardWrap: {
    paddingHorizontal: 18,
  },
  emptyWrap: {
    paddingHorizontal: 18,
    paddingTop: 6,
  },
  emptyCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    alignItems: "center",
    gap: 8,
  },
  emptyIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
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
  emptySub: {
    fontSize: 12,
    lineHeight: 17.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
  },
  emptyBtn: {
    marginTop: 4,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  emptyBtnText: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },

  footerWrap: {
    paddingHorizontal: 18,
    paddingTop: 4,
  },
  loadMoreBtn: {
    height: 42,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  loadMoreText: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
});

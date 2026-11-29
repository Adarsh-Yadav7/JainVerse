import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BellIcon, CalendarIcon, ChatIcon, PinIcon, UserIcon } from "@/src/components/Icons";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  formatNotificationTimestamp,
  getNotificationPresentation,
  NOTIFICATION_FILTERS,
  NOTIFICATION_PAGE_SIZE,
  type NotificationFilterKey,
  type NotificationIconKind,
  type NotificationRow,
} from "@/src/features/notifications/notificationHelpers";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

function CategoryIcon({ kind, unread }: { kind: NotificationIconKind; unread: boolean }) {
  const iconColor = unread ? colors.purple : colors.muted;
  switch (kind) {
    case "new_yatra":
      return <PinIcon size={18} color={iconColor} />;
    case "approved":
    case "confirmed":
      return <CalendarIcon size={18} color={unread ? colors.success : colors.muted} />;
    case "declined":
    case "payment_failed":
      return <BellIcon size={18} color={colors.danger} />;
    case "waitlist":
    case "yatra_update":
      return <ChatIcon size={18} color={iconColor} />;
    default:
      return <UserIcon size={18} color={iconColor} />;
  }
}

function NotificationSkeletonCard() {
  return (
    <View style={s.skeletonCard}>
      <View style={s.skeletonIcon} />
      <View style={s.skeletonBody}>
        <View style={s.skeletonLineWide} />
        <View style={s.skeletonLineMid} />
        <View style={s.skeletonLineShort} />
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

  // Fetch initial page whenever filter changes
  useEffect(() => {
    void fetchPage({ filter: activeFilter, offset: 0, append: false });
  }, [activeFilter, fetchPage]);

  // Keep synchronized with focus & single clean Realtime subscription for list updates
  useFocusEffect(
    useCallback(() => {
      void refreshUnreadNotifications();
      void fetchPage({ filter: activeFilter, offset: 0, append: false, isRefresh: rowsLengthRef.current > 0 });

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

    // Optimistic local & synchronized unread state update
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
          <BellIcon size={24} color={colors.purple} />
        </View>
        <Text style={s.emptyTitle}>No {label === "All" ? "" : `${label} `}notifications</Text>
        <Text style={s.emptySub}>{sub}</Text>
        {activeFilter !== "all" ? (
          <Pressable style={s.emptyBtn} onPress={() => setActiveFilter("all")}>
            <Text style={s.emptyBtnText}>View All Notifications</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  return (
    <SafeAreaView style={s.safe} edges={["top"]}>
      {/* Header */}
      <View style={s.header}>
        <View style={s.headerTopRow}>
          <View style={s.headerTitleGroup}>
            {router.canGoBack() ? (
              <Pressable onPress={() => router.back()} style={s.backChip} hitSlop={8}>
                <Text style={s.backChipText}>←</Text>
              </Pressable>
            ) : null}
            <View style={{ flex: 1 }}>
              <View style={s.titleCountRow}>
                <Text style={s.title}>Notifications</Text>
                {unreadNotificationsCount > 0 ? (
                  <View style={s.unreadCountPill}>
                    <Text style={s.unreadCountPillText}>
                      {unreadNotificationsCount} unread
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={s.subtitle}>Stay updated with your JainVerse activities.</Text>
            </View>
          </View>

          <Pressable
            onPress={() => void markAllRead()}
            disabled={unreadNotificationsCount === 0 || markingAll}
            style={[
              s.markAllBtn,
              (unreadNotificationsCount === 0 || markingAll) && s.markAllBtnDisabled,
            ]}
          >
            {markingAll ? (
              <ActivityIndicator size="small" color={colors.purple} />
            ) : (
              <Text
                style={[
                  s.markAllBtnText,
                  unreadNotificationsCount === 0 && s.markAllBtnTextDisabled,
                ]}
              >
                Mark all as read
              </Text>
            )}
          </Pressable>
        </View>

        {/* Horizontally Scrollable Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.filterRow}
        >
          {NOTIFICATION_FILTERS.map((f) => {
            const active = activeFilter === f.key;
            const showUnreadBadge = f.key === "unread" && unreadNotificationsCount > 0;
            return (
              <Pressable
                key={f.key}
                style={[s.filterChip, active && s.filterChipActive]}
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
      </View>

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

      {loading ? (
        <View style={s.skeletonList}>
          <NotificationSkeletonCard />
          <NotificationSkeletonCard />
          <NotificationSkeletonCard />
          <NotificationSkeletonCard />
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(item) => item.id}
          contentContainerStyle={s.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                void refreshUnreadNotifications();
                void fetchPage({ filter: activeFilter, offset: 0, append: false, isRefresh: true });
              }}
              tintColor={colors.purple}
              colors={[colors.purple]}
            />
          }
          ListEmptyComponent={renderEmptyState}
          renderItem={({ item }) => {
            const unread = item.read_at === null;
            const meta = getNotificationPresentation(item);
            const fallbackYatraName =
              meta.yatraName ??
              (item.data?.yatra_id ? yatraNamesById[String(item.data.yatra_id)] ?? null : null);

            return (
              <Pressable
                onPress={() => handleOpenNotification(item)}
                style={({ pressed }) => [
                  s.card,
                  unread ? s.cardUnread : s.cardRead,
                  pressed && s.cardPressed,
                ]}
              >
                <View style={[s.iconBox, unread && s.iconBoxUnread]}>
                  <CategoryIcon kind={meta.iconKind} unread={unread} />
                </View>

                <View style={s.cardContent}>
                  <View style={s.cardTopRow}>
                    <View style={s.badgeWrap}>
                      <Text style={[s.categoryBadge, unread && s.categoryBadgeUnread]}>
                        {meta.badgeLabel}
                      </Text>
                    </View>
                    <View style={s.timeUnreadRow}>
                      <Text style={s.timeText}>{formatNotificationTimestamp(item.created_at)}</Text>
                      {unread ? <View style={s.unreadDot} /> : null}
                    </View>
                  </View>

                  <Text style={[s.cardTitle, unread && s.cardTitleUnread]}>{item.title}</Text>
                  <Text style={s.cardBody}>{item.body}</Text>

                  {fallbackYatraName ? (
                    <Text style={s.yatraTag} numberOfLines={1}>
                      {fallbackYatraName}
                    </Text>
                  ) : null}

                  <View style={s.cardFooter}>
                    {meta.actionLabel ? (
                      <Text style={s.actionText}>{meta.actionLabel}</Text>
                    ) : (
                      <View />
                    )}
                    {unread ? (
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          void markOneRead(item);
                        }}
                        hitSlop={8}
                      >
                        <Text style={s.markReadLink}>Mark as read</Text>
                      </Pressable>
                    ) : (
                      <Text style={s.readLabel}>Read</Text>
                    )}
                  </View>
                </View>
              </Pressable>
            );
          }}
          ListFooterComponent={
            hasMore ? (
              <Pressable
                style={s.loadMoreBtn}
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
                  <ActivityIndicator size="small" color={colors.purple} />
                ) : (
                  <Text style={s.loadMoreText}>Load older notifications</Text>
                )}
              </Pressable>
            ) : null
          }
        />
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgSoft },

  header: {
    backgroundColor: colors.white,
    paddingTop: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: 12,
  },
  headerTopRow: {
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  headerTitleGroup: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    minWidth: 0,
  },
  backChip: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.purpleSoft,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  backChipText: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.purpleDark,
  },
  titleCountRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  title: {
    fontSize: 23,
    fontWeight: "800",
    color: colors.purpleDark,
    letterSpacing: -0.4,
  },
  unreadCountPill: {
    backgroundColor: colors.purpleSoft,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  unreadCountPillText: {
    fontSize: 11.5,
    fontWeight: "800",
    color: colors.purple,
  },
  subtitle: {
    fontSize: 12.5,
    color: colors.muted,
    marginTop: 3,
    lineHeight: 17,
  },
  markAllBtn: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
    marginTop: 2,
  },
  markAllBtnDisabled: {
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  markAllBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.purple,
  },
  markAllBtnTextDisabled: {
    color: colors.muted,
  },

  filterRow: {
    paddingHorizontal: 16,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  filterChipActive: {
    backgroundColor: colors.purple,
    borderColor: colors.purple,
  },
  filterChipText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.ink,
  },
  filterChipTextActive: {
    color: colors.white,
  },

  errorBanner: {
    marginHorizontal: 16,
    marginTop: 12,
    backgroundColor: "#FDECEC",
    borderRadius: 12,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: colors.danger,
    fontWeight: "600",
  },
  retryText: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.purple,
  },

  skeletonList: {
    padding: 16,
    gap: 10,
  },
  skeletonCard: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
  },
  skeletonIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#EFEAF5",
  },
  skeletonBody: {
    flex: 1,
    gap: 8,
  },
  skeletonLineWide: {
    height: 13,
    width: "74%",
    borderRadius: 6,
    backgroundColor: "#E6DDF1",
  },
  skeletonLineMid: {
    height: 11,
    width: "92%",
    borderRadius: 6,
    backgroundColor: "#EFEAF5",
  },
  skeletonLineShort: {
    height: 11,
    width: "46%",
    borderRadius: 6,
    backgroundColor: "#F4EFFA",
  },

  listContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 10,
  },
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
  },
  cardUnread: {
    backgroundColor: colors.white,
    borderColor: "#D6BEF5",
    borderLeftWidth: 4,
    borderLeftColor: colors.purple,
  },
  cardRead: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    opacity: 0.88,
  },
  cardPressed: {
    backgroundColor: colors.purpleSoft,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.bgSoft,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.line,
  },
  iconBoxUnread: {
    backgroundColor: colors.purpleSoft,
    borderColor: "#E2CEF8",
  },
  cardContent: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  badgeWrap: {
    flexShrink: 1,
  },
  categoryBadge: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.muted,
  },
  categoryBadgeUnread: {
    color: colors.purple,
  },
  timeUnreadRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  timeText: {
    fontSize: 11,
    color: colors.muted,
    fontWeight: "600",
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.purple,
  },
  cardTitle: {
    fontSize: 14.5,
    fontWeight: "600",
    color: colors.ink,
  },
  cardTitleUnread: {
    fontWeight: "800",
    color: colors.purpleDark,
  },
  cardBody: {
    fontSize: 13,
    color: colors.muted,
    lineHeight: 18,
  },
  yatraTag: {
    alignSelf: "flex-start",
    backgroundColor: colors.purpleSoft,
    color: colors.purpleDark,
    fontSize: 11.5,
    fontWeight: "700",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    marginTop: 2,
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  actionText: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.purple,
  },
  markReadLink: {
    fontSize: 11.5,
    fontWeight: "700",
    color: colors.purpleDark,
  },
  readLabel: {
    fontSize: 11,
    color: colors.muted,
    fontWeight: "600",
  },

  loadMoreBtn: {
    marginTop: 6,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: colors.purpleSoft,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  loadMoreText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.purpleDark,
  },

  emptyCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    gap: 10,
    marginTop: 8,
  },
  emptyIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.purpleSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 16.5,
    fontWeight: "800",
    color: colors.ink,
    textAlign: "center",
  },
  emptySub: {
    fontSize: 13,
    color: colors.muted,
    textAlign: "center",
    lineHeight: 19,
  },
  emptyBtn: {
    backgroundColor: colors.purple,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 4,
  },
  emptyBtnText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "700",
  },
});

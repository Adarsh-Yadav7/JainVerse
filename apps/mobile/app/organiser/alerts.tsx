import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { AlertCircle, Bell, CheckCheck, Inbox } from "lucide-react-native";
import { useCallback, useEffect, useId, useState } from "react";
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
import { OrganiserNavbar } from "@/src/features/organiser/OrganiserNavbar";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

type Note = {
  id: string;
  title: string;
  body: string;
  category: string;
  read_at: string | null;
  created_at: string;
};

export default function OrganiserAlerts() {
  const insets = useSafeAreaInsets();
  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();
  const { profile } = useSession();
  const channelId = useId();

  const [rows, setRows] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (!profile?.userId) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const { data, error: qErr } = await supabase
        .from("notifications")
        .select("id, title, body, category, read_at, created_at")
        .eq("user_id", profile.userId)
        .order("created_at", { ascending: false })
        .limit(50);
      if (qErr) throw qErr;
      setRows((data ?? []) as Note[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load alerts.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [profile?.userId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useEffect(() => {
    if (!profile?.userId) return;
    const channel = supabase
      .channel(`organiser-alerts-${profile.userId}-${channelId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${profile.userId}`,
        },
        () => {
          void load(true);
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [profile?.userId, channelId, load]);

  async function markOneRead(note: Note) {
    if (note.read_at || busyId === note.id) return;
    setBusyId(note.id);
    setError(null);
    const nowIso = new Date().toISOString();
    try {
      const { error: updErr } = await supabase
        .from("notifications")
        .update({ read_at: nowIso })
        .eq("id", note.id);
      if (updErr) throw updErr;
      setRows((prev) =>
        prev.map((item) => (item.id === note.id ? { ...item, read_at: nowIso } : item)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not mark notification read.");
    } finally {
      setBusyId(null);
    }
  }

  async function markAllRead() {
    setMarkingAll(true);
    setError(null);
    try {
      await rpc("mark_all_notifications_read", { p_category: null });
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not mark alerts read.");
    } finally {
      setMarkingAll(false);
    }
  }

  const unreadCount = rows.filter((r) => !r.read_at).length;

  return (
    <View style={styles.root}>
      <Animated.ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={homeTheme.colors.PRIMARY_PURPLE}
            progressViewOffset={navbarHeight}
          />
        }
      >
        <LinearGradient
          colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[styles.hero, { paddingTop: navbarHeight + 12 }]}
        >
          <View style={styles.heroHeaderRow}>
            <View style={styles.heroIconWrap}>
              <Bell size={20} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.pageTitle}>Alerts & Updates</Text>
              <Text style={styles.pageSubtitle}>
                New interest requests, payment proofs, cancellations, and admin notices.
              </Text>
            </View>
          </View>

          {unreadCount > 0 ? (
            <View style={styles.heroActionRow}>
              <View style={styles.unreadCountPill}>
                <Text style={styles.unreadCountText}>{unreadCount} unread</Text>
              </View>
              <Pressable
                onPress={() => void markAllRead()}
                disabled={markingAll}
                style={({ pressed }) => [
                  styles.markAllBtn,
                  pressed && { opacity: 0.85 },
                  markingAll && { opacity: 0.6 },
                ]}
              >
                <CheckCheck size={14} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={2.2} />
                <Text style={styles.markAllText}>
                  {markingAll ? "Marking..." : "Mark all read"}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </LinearGradient>

        <View style={styles.body}>
          {error ? (
            <View style={styles.errorCard}>
              <AlertCircle size={16} color="#B4233C" strokeWidth={2} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {loading && rows.length === 0 ? (
            <View style={styles.stateCard}>
              <ActivityIndicator color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={styles.stateSub}>Loading alerts...</Text>
            </View>
          ) : rows.length === 0 ? (
            <View style={styles.stateCard}>
              <View style={styles.emptyIconCircle}>
                <Inbox size={24} color={homeTheme.colors.PRIMARY_PURPLE} strokeWidth={1.8} />
              </View>
              <Text style={styles.stateTitle}>No alerts yet</Text>
              <Text style={styles.stateSub}>
                You will be notified here when travellers request seats or upload payment proofs.
              </Text>
            </View>
          ) : (
            rows.map((row) => {
              const unread = !row.read_at;
              return (
                <Pressable
                  key={row.id}
                  onPress={() => void markOneRead(row)}
                  style={({ pressed }) => [
                    styles.noteCard,
                    unread && styles.noteCardUnread,
                    pressed && { opacity: 0.92 },
                  ]}
                >
                  <View style={styles.cardTop}>
                    <View style={styles.pillRow}>
                      <View style={styles.categoryPill}>
                        <Text style={styles.categoryText}>{row.category.replace(/_/g, " ")}</Text>
                      </View>
                      {unread ? (
                        <View style={styles.unreadPill}>
                          <View style={styles.unreadDot} />
                          <Text style={styles.unreadPillText}>New</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.dateText}>{row.created_at.slice(0, 10)}</Text>
                  </View>

                  <Text style={styles.noteTitle}>{row.title}</Text>
                  <Text style={styles.noteBody}>{row.body}</Text>

                  {unread ? (
                    <Text style={styles.markReadHint}>
                      {busyId === row.id ? "Marking read..." : "Tap to mark as read"}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })
          )}
        </View>
      </Animated.ScrollView>

      <OrganiserNavbar
        backdropOpacity={backdropOpacity}
        showBack
        onPressBack={() => {
          if (router.canGoBack()) router.back();
          else router.replace("/organiser/home");
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  scroll: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
  },
  hero: {
    paddingHorizontal: 18,
    paddingBottom: 14,
    gap: 12,
  },
  heroHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 11,
  },
  heroIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  pageTitle: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 20,
    lineHeight: 25,
    color: homeTheme.colors.DEEP_PURPLE,
    letterSpacing: -0.3,
  },
  pageSubtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 16,
    color: homeTheme.colors.SECONDARY_TEXT,
    marginTop: 2,
  },
  heroActionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  unreadCountPill: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: "#E0D4F7",
  },
  unreadCountText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  markAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: "#D9CCF5",
  },
  markAllText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  body: {
    paddingHorizontal: 18,
    gap: 10,
  },
  errorCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFF1F3",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#F9CCD6",
  },
  errorText: {
    flex: 1,
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12,
    color: "#B4233C",
  },
  stateCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  emptyIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  stateTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  stateSub: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 17.5,
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
  },
  noteCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 13,
    gap: 6,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  noteCardUnread: {
    borderColor: "#CAB7F3",
    backgroundColor: "#F8F5FE",
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  pillRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 1,
  },
  categoryPill: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  categoryText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 10.5,
    color: homeTheme.colors.PRIMARY_PURPLE,
    textTransform: "capitalize",
  },
  unreadPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  unreadDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: homeTheme.colors.WHITE,
  },
  unreadPillText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 10,
    color: homeTheme.colors.WHITE,
  },
  dateText: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 11,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  noteTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13.5,
    lineHeight: 18,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  noteBody: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 17.5,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  markReadHint: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11,
    color: homeTheme.colors.PRIMARY_PURPLE,
    marginTop: 2,
  },
});

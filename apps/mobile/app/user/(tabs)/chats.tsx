import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { MessagesSquare, Search, X } from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import {
  Animated,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  computeUnreadCount,
  filterAndSortThreads,
  getLastReadMap,
  type ChatFilterKey,
  type ChatThreadSummary,
} from "@/src/features/chat/chatHelpers";
import { ChatThreadCard } from "@/src/features/chat/components/ChatThreadCard";
import { getTravellerBottomClearance } from "@/src/features/home/TravellerBottomNavigation";
import {
  getTravellerNavbarHeight,
  TravellerHomeNavbar,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { supabase } from "@/src/lib/supabase";
import { homeTheme } from "@/src/theme";

const FILTER_TABS: { key: ChatFilterKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "groups", label: "Yatra Groups" },
  { key: "organisers", label: "Organisers" },
];

function ChatSkeletonRow() {
  return (
    <View style={s.skeletonRow}>
      <View style={s.skeletonAvatar} />
      <View style={s.skeletonBody}>
        <View style={[s.skeletonLine, { width: "68%", height: 13 }]} />
        <View style={[s.skeletonLine, { width: "48%", height: 10 }]} />
        <View style={[s.skeletonLine, { width: "84%", height: 11 }]} />
      </View>
    </View>
  );
}

export default function ChatsScreen() {
  const { profile, unreadNotificationsCount, refreshUnreadNotifications } = useSession();
  const insets = useSafeAreaInsets();
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const [threads, setThreads] = useState<ChatThreadSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<ChatFilterKey>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!profile?.userId) return;
      if (isRefresh) setRefreshing(true);
      else setLoading((prev) => (threads.length === 0 ? true : prev));
      setError(null);

      try {
        const { data: myMemberships, error: memErr } = await supabase
          .from("chat_members")
          .select("thread_id, member_role")
          .eq("user_id", profile.userId);

        if (memErr) throw memErr;

        const memberships = (myMemberships ?? []) as {
          thread_id: string;
          member_role: "admin" | "member";
        }[];
        const threadIds = memberships.map((m) => m.thread_id);

        if (threadIds.length === 0) {
          setThreads([]);
          return;
        }

        const [threadsRes, allMembersRes, msgsRes, lastReadMap] = await Promise.all([
          supabase.from("chat_threads").select("id, yatra_id, created_at").in("id", threadIds),
          supabase.from("chat_members").select("thread_id, user_id, member_role").in("thread_id", threadIds),
          supabase
            .from("chat_messages")
            .select("id, thread_id, sender_id, body, attachment_path, is_announcement, created_at")
            .in("thread_id", threadIds)
            .order("created_at", { ascending: false })
            .limit(300),
          getLastReadMap(profile.userId),
        ]);

        if (threadsRes.error) throw threadsRes.error;
        if (msgsRes.error) throw msgsRes.error;

        const threadRows = (threadsRes.data ?? []) as {
          id: string;
          yatra_id: string;
          created_at: string;
        }[];
        const yatraIds = threadRows.map((t) => t.yatra_id);

        const { data: cardsData } = yatraIds.length
          ? await supabase
              .from("yatra_cards")
              .select(
                "id, name, cover_path, departure_date, starting_city_name, destination_name, organiser_id, organiser_name, organiser_logo, verification_status",
              )
              .in("id", yatraIds)
          : { data: [] };

        type YatraMeta = {
          id: string;
          name: string;
          cover_path: string | null;
          departure_date: string;
          starting_city_name: string | null;
          destination_name: string | null;
          organiser_id: string | null;
          organiser_name: string;
          organiser_logo: string | null;
          verification_status: string | null;
        };

        const yatraMap = new Map<string, YatraMeta>(
          ((cardsData ?? []) as YatraMeta[]).map((y) => [y.id, y]),
        );

        const roleByThread = new Map(memberships.map((m) => [m.thread_id, m.member_role]));

        const memberCountByThread = new Map<string, number>();
        const adminIdsByThread = new Map<string, Set<string>>();
        for (const row of (allMembersRes.data ?? []) as {
          thread_id: string;
          user_id: string;
          member_role: string;
        }[]) {
          memberCountByThread.set(
            row.thread_id,
            (memberCountByThread.get(row.thread_id) ?? 0) + 1,
          );
          if (row.member_role === "admin") {
            const set = adminIdsByThread.get(row.thread_id) ?? new Set<string>();
            set.add(row.user_id);
            adminIdsByThread.set(row.thread_id, set);
          }
        }

        type MsgRow = {
          id: string;
          thread_id: string;
          sender_id: string;
          body: string;
          attachment_path: string | null;
          is_announcement: boolean;
          created_at: string;
        };
        const msgsByThread = new Map<string, MsgRow[]>();
        for (const msg of (msgsRes.data ?? []) as MsgRow[]) {
          const list = msgsByThread.get(msg.thread_id) ?? [];
          list.push(msg);
          msgsByThread.set(msg.thread_id, list);
        }

        const summaries: ChatThreadSummary[] = threadRows.map((t) => {
          const yatra = yatraMap.get(t.yatra_id);
          const msgs = msgsByThread.get(t.id) ?? [];
          const latest = msgs[0] ?? null;
          const admins = adminIdsByThread.get(t.id) ?? new Set<string>();
          const hasOrgMsg = msgs.some(
            (m) => m.is_announcement || admins.has(m.sender_id),
          );

          const latestBody = latest
            ? latest.body.trim() || (latest.attachment_path ? "Shared an image" : "")
            : null;
          const latestIsAdmin = latest ? admins.has(latest.sender_id) : false;
          const latestSenderName = latest
            ? latest.sender_id === profile.userId
              ? "You"
              : latestIsAdmin
                ? yatra?.organiser_name ?? "Organiser"
                : "Member"
            : null;

          const routeLabel =
            yatra?.starting_city_name && yatra?.destination_name
              ? `${yatra.starting_city_name} → ${yatra.destination_name}`
              : yatra?.destination_name ?? "";

          return {
            threadId: t.id,
            yatraId: t.yatra_id,
            yatraName: yatra?.name ?? "Yatra Group",
            coverPath: yatra?.cover_path ?? null,
            organiserId: yatra?.organiser_id ?? null,
            organiserName: yatra?.organiser_name ?? "Yatra Organiser",
            organiserLogoPath: yatra?.organiser_logo ?? null,
            organiserVerified: yatra?.verification_status === "verified",
            routeLabel,
            departureDate: yatra?.departure_date ?? "",
            memberRole: roleByThread.get(t.id) ?? "member",
            participantCount: memberCountByThread.get(t.id) ?? 1,
            latestMessageBody: latestBody,
            latestMessageAt: latest?.created_at ?? null,
            latestSenderName,
            latestSenderIsMe: latest?.sender_id === profile.userId,
            hasOrganiserActivity: hasOrgMsg,
            unreadCount: computeUnreadCount(msgs, profile.userId, lastReadMap[t.id]),
            threadCreatedAt: t.created_at,
          };
        });

        setThreads(summaries);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load conversations.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [profile?.userId, threads.length],
  );

  useFocusEffect(
    useCallback(() => {
      void Promise.all([load(), refreshUnreadNotifications()]);
      if (!profile?.userId) return;
      const channel = supabase
        .channel(`chats-list-${profile.userId}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "chat_messages" },
          () => {
            void load();
          },
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "chat_members",
            filter: `user_id=eq.${profile.userId}`,
          },
          () => {
            void load();
          },
        )
        .subscribe();

      return () => {
        void supabase.removeChannel(channel);
      };
    }, [load, refreshUnreadNotifications, profile?.userId]),
  );

  const visibleThreads = useMemo(
    () => filterAndSortThreads(threads, { query: searchQuery, filter: activeFilter }),
    [threads, searchQuery, activeFilter],
  );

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
              void load(true);
              void refreshUnreadNotifications();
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
            <Text style={s.title}>Chats</Text>
            <Text style={s.subtitle}>
              Your Yatra group conversations and organiser updates
            </Text>
          </View>
        </LinearGradient>

        {/* Search & Filter Controls */}
        <View style={s.controlsWrap}>
          <View style={s.searchBox}>
            <Search size={15} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search Yatra, organiser, destination or message..."
              placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
              style={s.searchInput}
            />
            {searchQuery.length > 0 ? (
              <Pressable onPress={() => setSearchQuery("")} hitSlop={8}>
                <X size={15} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
              </Pressable>
            ) : null}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.filterRow}
          >
            {FILTER_TABS.map((tab) => {
              const active = activeFilter === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  style={({ pressed }) => [
                    s.filterChip,
                    active && s.filterChipActive,
                    pressed && { opacity: 0.85 },
                  ]}
                  onPress={() => setActiveFilter(tab.key)}
                >
                  <Text style={[s.filterChipText, active && s.filterChipTextActive]}>
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Content */}
        {loading ? (
          <View style={s.listWrap}>
            <ChatSkeletonRow />
            <ChatSkeletonRow />
            <ChatSkeletonRow />
          </View>
        ) : error ? (
          <View style={s.stateCard}>
            <Text style={s.stateTitle}>Unable to load Chats</Text>
            <Text style={s.stateSub}>{error}</Text>
            <Pressable style={s.stateBtn} onPress={() => void load()}>
              <Text style={s.stateBtnText}>Try Again</Text>
            </Pressable>
          </View>
        ) : threads.length === 0 ? (
          <View style={s.stateCard}>
            <View style={s.emptyIconWrap}>
              <MessagesSquare size={22} strokeWidth={1.9} color={homeTheme.colors.PRIMARY_PURPLE} />
            </View>
            <Text style={s.stateTitle}>No group conversations yet</Text>
            <Text style={s.stateSub}>
              Only confirmed travellers added by the Yatra organiser appear in a group chat. Once
              your seat is confirmed, your group conversation will show here.
            </Text>
            <Pressable style={s.stateBtn} onPress={() => router.push("/user/search")}>
              <Text style={s.stateBtnText}>Explore Yatras</Text>
            </Pressable>
          </View>
        ) : visibleThreads.length === 0 ? (
          <View style={s.stateCard}>
            <Text style={s.stateTitle}>No matching conversations</Text>
            <Text style={s.stateSub}>
              {activeFilter === "organisers"
                ? "No group conversations have organiser messages or announcements yet."
                : "Try clearing your search term or switching back to All conversations."}
            </Text>
            <Pressable
              style={s.stateBtnGhost}
              onPress={() => {
                setSearchQuery("");
                setActiveFilter("all");
              }}
            >
              <Text style={s.stateBtnGhostText}>Show All Conversations</Text>
            </Pressable>
          </View>
        ) : (
          <View style={s.listWrap}>
            {visibleThreads.map((item) => (
              <ChatThreadCard
                key={item.threadId}
                item={item}
                onPress={() =>
                  router.push({ pathname: "/chat/[threadId]", params: { threadId: item.threadId } })
                }
              />
            ))}
          </View>
        )}
      </Animated.ScrollView>

      <TravellerHomeNavbar
        backdropOpacity={backdropOpacity}
        unreadCount={unreadNotificationsCount}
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

  controlsWrap: {
    paddingHorizontal: 18,
    paddingTop: 2,
    paddingBottom: 10,
    gap: 10,
  },
  searchBox: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: homeTheme.colors.WHITE,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    borderRadius: 14,
    paddingHorizontal: 12,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.PRIMARY_TEXT,
    paddingVertical: 8,
  },
  filterRow: {
    gap: 8,
    paddingVertical: 2,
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

  listWrap: {
    paddingHorizontal: 18,
    paddingTop: 4,
    gap: 10,
  },

  skeletonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  skeletonAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  skeletonBody: {
    flex: 1,
    gap: 7,
  },
  skeletonLine: {
    borderRadius: 6,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },

  stateCard: {
    marginHorizontal: 18,
    marginTop: 8,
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
  stateBtn: {
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 4,
  },
  stateBtnText: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },
  stateBtnGhost: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 4,
  },
  stateBtnGhostText: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
});

import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChatIcon, SearchIcon } from "@/src/components/Icons";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  computeUnreadCount,
  filterAndSortThreads,
  formatChatTime,
  getLastReadMap,
  initialsForName,
  type ChatFilterKey,
  type ChatThreadSummary,
} from "@/src/features/chat/chatHelpers";
import { mediaUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { colors } from "@/src/theme";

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
        <View style={s.skeletonLineWide} />
        <View style={s.skeletonLineMid} />
        <View style={s.skeletonLineShort} />
      </View>
    </View>
  );
}

function ThreadRow({ item, onPress }: { item: ChatThreadSummary; onPress: () => void }) {
  const [imgFailed, setImgFailed] = useState(false);
  const avatarUri = mediaUrl(item.coverPath || item.organiserLogoPath);
  const showImage = Boolean(avatarUri && !imgFailed);

  let preview = "No messages yet. Tap to open group chat.";
  if (item.latestMessageBody) {
    const prefix = item.latestSenderIsMe
      ? "You: "
      : item.latestSenderName
        ? `${item.latestSenderName}: `
        : "";
    preview = `${prefix}${item.latestMessageBody}`;
  }

  return (
    <Pressable
      style={({ pressed }) => [s.threadCard, pressed && s.threadCardPressed]}
      onPress={onPress}
    >
      {showImage ? (
        <Image
          source={{ uri: avatarUri! }}
          style={s.avatar}
          contentFit="cover"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <View style={s.avatarFallback}>
          <Text style={s.avatarInitials}>{initialsForName(item.yatraName)}</Text>
        </View>
      )}

      <View style={s.threadCenter}>
        <View style={s.threadTopLine}>
          <Text style={s.threadTitle} numberOfLines={1}>
            {item.yatraName}
          </Text>
          <Text style={[s.timeText, item.unreadCount > 0 && s.timeTextUnread]}>
            {formatChatTime(item.latestMessageAt ?? item.threadCreatedAt)}
          </Text>
        </View>

        <Text style={s.orgLine} numberOfLines={1}>
          {item.organiserName}
          {item.organiserVerified ? " · Verified" : ""}
          {item.routeLabel ? ` · ${item.routeLabel}` : ""}
        </Text>

        <View style={s.threadBottomLine}>
          <Text
            style={[s.previewText, item.unreadCount > 0 && s.previewTextUnread]}
            numberOfLines={1}
          >
            {preview}
          </Text>
          {item.unreadCount > 0 ? (
            <View style={s.unreadBadge}>
              <Text style={s.unreadBadgeText}>
                {item.unreadCount > 99 ? "99+" : item.unreadCount}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

export default function ChatsScreen() {
  const { profile } = useSession();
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
        // RLS enforces chat_members visibility; travellers only receive groups they were manually added to.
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
      void load();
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
    }, [load, profile?.userId]),
  );

  const visibleThreads = useMemo(
    () => filterAndSortThreads(threads, { query: searchQuery, filter: activeFilter }),
    [threads, searchQuery, activeFilter],
  );

  return (
    <SafeAreaView style={s.safe} edges={["top"]}>
      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={colors.purple}
            colors={[colors.purple]}
          />
        }
      >
        {/* Header */}
        <View style={s.header}>
          <Text style={s.title}>Chats</Text>
          <Text style={s.subtitle}>
            Your authorised Yatra group conversations and organiser updates
          </Text>
        </View>

        {/* Search & Filter Controls */}
        <View style={s.controlsWrap}>
          <View style={s.searchBox}>
            <SearchIcon size={16} color={colors.muted} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search Yatra, organiser, destination or message..."
              placeholderTextColor={colors.muted}
              style={s.searchInput}
            />
            {searchQuery.length > 0 ? (
              <Pressable onPress={() => setSearchQuery("")} hitSlop={8}>
                <Text style={s.clearText}>Clear</Text>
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
                  style={[s.filterChip, active && s.filterChipActive]}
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
              <ChatIcon size={24} color={colors.purple} />
            </View>
            <Text style={s.stateTitle}>No group conversations yet</Text>
            <Text style={s.stateSub}>
              Only confirmed travellers who have been manually added by the Yatra organiser appear in
              a group chat. Once added to a confirmed Yatra, your conversation will show here.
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
              <ThreadRow
                key={item.threadId}
                item={item}
                onPress={() =>
                  router.push({ pathname: "/chat/[threadId]", params: { threadId: item.threadId } })
                }
              />
            ))}
          </View>
        )}
      </ScrollView>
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

  controlsWrap: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
    gap: 10,
  },
  searchBox: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: colors.ink,
    paddingVertical: 8,
  },
  clearText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.purple,
  },
  filterRow: {
    gap: 8,
    paddingVertical: 2,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  filterChipActive: {
    backgroundColor: colors.purple,
    borderColor: colors.purple,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.ink,
  },
  filterChipTextActive: {
    color: colors.white,
  },

  listWrap: {
    paddingHorizontal: 16,
    paddingTop: 6,
    gap: 10,
  },
  threadCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: colors.line,
  },
  threadCardPressed: {
    opacity: 0.9,
    backgroundColor: colors.purpleSoft,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.purpleSoft,
  },
  avatarFallback: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.purpleSoft,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E0CEF6",
  },
  avatarInitials: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.purpleDark,
  },
  threadCenter: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  threadTopLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  threadTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: "800",
    color: colors.ink,
  },
  timeText: {
    fontSize: 11.5,
    color: colors.muted,
    fontWeight: "600",
  },
  timeTextUnread: {
    color: colors.purple,
    fontWeight: "700",
  },
  orgLine: {
    fontSize: 12,
    color: colors.purpleDark,
    fontWeight: "600",
  },
  threadBottomLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 1,
  },
  previewText: {
    flex: 1,
    fontSize: 13,
    color: colors.muted,
  },
  previewTextUnread: {
    color: colors.ink,
    fontWeight: "600",
  },
  unreadBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.purple,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadBadgeText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: "800",
  },

  skeletonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
  },
  skeletonAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#EFEAF5",
  },
  skeletonBody: {
    flex: 1,
    gap: 8,
  },
  skeletonLineWide: {
    height: 14,
    width: "72%",
    borderRadius: 6,
    backgroundColor: "#E6DDF1",
  },
  skeletonLineMid: {
    height: 11,
    width: "52%",
    borderRadius: 6,
    backgroundColor: "#EFEAF5",
  },
  skeletonLineShort: {
    height: 12,
    width: "84%",
    borderRadius: 6,
    backgroundColor: "#F4EFFA",
  },

  stateCard: {
    marginHorizontal: 16,
    marginTop: 8,
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    gap: 10,
  },
  emptyIconWrap: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.purpleSoft,
    alignItems: "center",
    justifyContent: "center",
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
  stateBtn: {
    backgroundColor: colors.purple,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
    marginTop: 4,
  },
  stateBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.white,
  },
  stateBtnGhost: {
    backgroundColor: colors.purpleSoft,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
    marginTop: 4,
  },
  stateBtnGhostText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.purpleDark,
  },
});

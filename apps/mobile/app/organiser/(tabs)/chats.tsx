import { isoToDdmmyyyy } from "@jain-yatra/shared";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { ChevronRight, MessagesSquare, Search, Users, X } from "lucide-react-native";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  computeUnreadCount,
  formatChatTime,
  getLastReadMap,
  initialsForName,
} from "@/src/features/chat/chatHelpers";
import {
  getTravellerNavbarHeight,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { getOrganiserBottomClearance } from "@/src/features/organiser/OrganiserBottomNavigation";
import { OrganiserNavbar } from "@/src/features/organiser/OrganiserNavbar";
import { mediaUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

type OrganiserGroupRow = {
  thread_id: string;
  yatra_id: string;
  yatra_name: string;
  yatra_status: string;
  destination_name: string;
  starting_city_name: string;
  departure_date: string;
  return_date: string;
  cover_path: string | null;
  confirmed_count: number;
  group_member_count: number;
  latest_message_id: string | null;
  latest_message_body: string | null;
  latest_message_attachment: string | null;
  latest_message_is_announcement: boolean;
  latest_message_sender_id: string | null;
  latest_message_sender_name: string | null;
  latest_message_at: string | null;
  thread_created_at: string;
};

type GroupCardItem = OrganiserGroupRow & {
  unreadCount: number;
};

function GroupChatCard({ item, myUserId }: { item: GroupCardItem; myUserId: string }) {
  const [imgFailed, setImgFailed] = useState(false);
  const coverUri = mediaUrl(item.cover_path);
  const showImage = Boolean(coverUri && !imgFailed);

  let preview = "Group created. Send a welcome message to confirmed participants.";
  if (item.latest_message_id) {
    const content =
      item.latest_message_body?.trim() ||
      (item.latest_message_attachment ? "Shared an image" : "");
    const prefix =
      item.latest_message_sender_id === myUserId
        ? "You: "
        : item.latest_message_sender_name
          ? `${item.latest_message_sender_name}: `
          : "";
    preview = `${item.latest_message_is_announcement ? "[Announcement] " : ""}${prefix}${content}`;
  }

  const depLabel = isoToDdmmyyyy(item.departure_date) || item.departure_date;
  const hasUnread = item.unreadCount > 0;

  return (
    <Pressable
      onPress={() =>
        router.push({ pathname: "/chat/[threadId]", params: { threadId: item.thread_id } })
      }
      style={({ pressed }) => [s.card, pressed && { opacity: 0.93 }]}
    >
      {showImage ? (
        <Image
          source={{ uri: coverUri! }}
          style={s.avatar}
          contentFit="cover"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <View style={s.avatarFallback}>
          <Text style={s.avatarInitials}>{initialsForName(item.yatra_name)}</Text>
        </View>
      )}

      <View style={s.cardBody}>
        <View style={s.topLine}>
          <Text style={s.yatraTitle} numberOfLines={1}>
            {item.yatra_name}
          </Text>
          <Text style={[s.timeText, hasUnread && s.timeTextUnread]}>
            {formatChatTime(item.latest_message_at ?? item.thread_created_at)}
          </Text>
        </View>

        <View style={s.metaRow}>
          <Text style={s.metaLine} numberOfLines={1}>
            {item.destination_name} · Departs {depLabel}
          </Text>
        </View>

        <View style={s.pillRow}>
          <View style={s.participantPill}>
            <Users size={11} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
            <Text style={s.participantText}>
              {item.confirmed_count} {item.confirmed_count === 1 ? "confirmed" : "confirmed"}
            </Text>
          </View>
          {item.yatra_status !== "published" ? (
            <View style={s.statusPill}>
              <Text style={s.statusPillText}>{item.yatra_status.replace(/_/g, " ")}</Text>
            </View>
          ) : null}
        </View>

        <View style={s.bottomLine}>
          <Text style={[s.previewText, hasUnread && s.previewTextUnread]} numberOfLines={1}>
            {preview}
          </Text>
          {hasUnread ? (
            <View style={s.unreadBadge}>
              <Text style={s.unreadBadgeText}>
                {item.unreadCount > 99 ? "99+" : item.unreadCount}
              </Text>
            </View>
          ) : (
            <ChevronRight size={15} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
          )}
        </View>
      </View>
    </Pressable>
  );
}

export default function OrganiserGroupChats() {
  const { profile } = useSession();
  const insets = useSafeAreaInsets();
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const channelId = useId();
  const [groups, setGroups] = useState<GroupCardItem[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!profile?.userId) {
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading((prev) => (groups.length === 0 ? true : prev));
      setError(null);

      try {
        const rows = (await rpc<OrganiserGroupRow[]>("list_organiser_group_chats")) ?? [];
        const threadIds = rows.map((r) => r.thread_id);

        let unreadByThread = new Map<string, number>();
        if (threadIds.length > 0) {
          const [msgsRes, lastReadMap] = await Promise.all([
            supabase
              .from("chat_messages")
              .select("thread_id, sender_id, created_at")
              .in("thread_id", threadIds)
              .order("created_at", { ascending: false })
              .limit(400),
            getLastReadMap(profile.userId),
          ]);

          const msgsByThread = new Map<string, { sender_id: string; created_at: string }[]>();
          for (const m of (msgsRes.data ?? []) as {
            thread_id: string;
            sender_id: string;
            created_at: string;
          }[]) {
            const list = msgsByThread.get(m.thread_id) ?? [];
            list.push(m);
            msgsByThread.set(m.thread_id, list);
          }

          unreadByThread = new Map(
            rows.map((r) => [
              r.thread_id,
              computeUnreadCount(
                msgsByThread.get(r.thread_id) ?? [],
                profile.userId,
                lastReadMap[r.thread_id],
              ),
            ]),
          );
        }

        setGroups(
          rows.map((row) => ({
            ...row,
            unreadCount: unreadByThread.get(row.thread_id) ?? 0,
          })),
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load group chats.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [profile?.userId, groups.length],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useEffect(() => {
    if (!profile?.userId) return;
    const channel = supabase
      .channel(`organiser-group-chats-${profile.userId}-${channelId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages" }, () => {
        void load(true);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_threads" }, () => {
        void load(true);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_members" }, () => {
        void load(true);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, () => {
        void load(true);
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [profile?.userId, channelId, load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? groups.filter((g) =>
          [g.yatra_name, g.destination_name, g.starting_city_name, g.latest_message_body ?? ""]
            .join(" ")
            .toLowerCase()
            .includes(q),
        )
      : groups;

    return [...list].sort((a, b) => {
      const aTime = a.latest_message_at ?? a.thread_created_at;
      const bTime = b.latest_message_at ?? b.thread_created_at;
      return bTime.localeCompare(aTime);
    });
  }, [groups, query]);

  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const bottomPadding = getOrganiserBottomClearance(insets.bottom) + 22;

  return (
    <View style={s.root}>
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
          <Text style={s.title}>Group Chats</Text>
          <Text style={s.subtitle}>
            Yatra groups open automatically when a Yatra is published
          </Text>
        </LinearGradient>

        <View style={s.controlsWrap}>
          <View style={s.searchWrap}>
            <Search size={15} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search by Yatra or destination..."
              placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
              style={s.searchInput}
            />
            {query ? (
              <Pressable onPress={() => setQuery("")} hitSlop={8}>
                <X size={15} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={s.bodyContainer}>
          {error ? (
            <View style={s.errorBanner}>
              <Text style={s.errorText}>{error}</Text>
            </View>
          ) : null}

          {loading && groups.length === 0 ? (
            <View style={s.stateCard}>
              <ActivityIndicator color={homeTheme.colors.PRIMARY_PURPLE} />
              <Text style={s.stateSub}>Loading Yatra group chats…</Text>
            </View>
          ) : filtered.length === 0 ? (
            <View style={s.stateCard}>
              <View style={s.emptyIcon}>
                <MessagesSquare
                  size={22}
                  strokeWidth={1.9}
                  color={homeTheme.colors.PRIMARY_PURPLE}
                />
              </View>
              <Text style={s.emptyTitle}>
                {groups.length === 0 ? "No Yatra group chats yet" : "No groups match your search"}
              </Text>
              <Text style={s.stateSub}>
                {groups.length === 0
                  ? "Publish a Yatra to automatically create its group chat. Confirmed travellers appear here."
                  : "Try another Yatra name or destination."}
              </Text>
              {groups.length === 0 ? (
                <Pressable
                  style={s.primaryBtn}
                  onPress={() => router.push("/organiser/yatras")}
                >
                  <Text style={s.primaryBtnText}>Create or manage Yatras</Text>
                </Pressable>
              ) : null}
            </View>
          ) : (
            filtered.map((item) => (
              <GroupChatCard
                key={item.thread_id}
                item={item}
                myUserId={profile?.userId ?? ""}
              />
            ))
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

  controlsWrap: {
    paddingHorizontal: 18,
    paddingTop: 2,
    paddingBottom: 10,
  },
  searchWrap: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    paddingHorizontal: 12,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  searchInput: {
    flex: 1,
    color: homeTheme.colors.PRIMARY_TEXT,
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.regular,
    paddingVertical: 8,
  },

  bodyContainer: {
    paddingHorizontal: 18,
    gap: 10,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    shadowColor: homeTheme.colors.DEEP_PURPLE,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: homeTheme.colors.BORDER,
  },
  avatarFallback: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: "rgba(104, 69, 184, 0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    fontSize: 15,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  cardBody: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  topLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  yatraTitle: {
    flex: 1,
    fontSize: 14,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  timeText: {
    fontSize: 11,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  timeTextUnread: {
    color: homeTheme.colors.PRIMARY_PURPLE,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  metaLine: {
    fontSize: 11.5,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  pillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  participantPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  participantText: {
    fontSize: 10.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  statusPill: {
    backgroundColor: "#F3F2F5",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusPillText: {
    fontSize: 10.5,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
    textTransform: "capitalize",
  },
  bottomLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  previewText: {
    flex: 1,
    fontSize: 12,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  previewTextUnread: {
    color: homeTheme.colors.PRIMARY_TEXT,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadBadgeText: {
    color: homeTheme.colors.WHITE,
    fontSize: 10.5,
    fontFamily: homeTheme.fonts.bold,
    fontWeight: "700",
  },

  errorBanner: {
    backgroundColor: "#FEF3F2",
    borderWidth: 1,
    borderColor: "#FECDCA",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    fontSize: 12,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: "#B42318",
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
  emptyIcon: {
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
  stateSub: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
    textAlign: "center",
  },
  primaryBtn: {
    marginTop: 4,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  primaryBtnText: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },
});

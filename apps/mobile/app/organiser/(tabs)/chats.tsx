import { isoToDdmmyyyy } from "@jain-yatra/shared";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import {
  ActivityIndicator,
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
import { OrganiserNotificationBell } from "@/src/components/OrganiserNotificationBell";
import { Button, Card, ErrorText, Muted, Pill, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";
import {
  computeUnreadCount,
  formatChatTime,
  getLastReadMap,
  initialsForName,
} from "@/src/features/chat/chatHelpers";
import { mediaUrl } from "@/src/lib/env";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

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
  const participantLabel =
    item.confirmed_count === 1 ? "1 confirmed participant" : `${item.confirmed_count} confirmed participants`;

  return (
    <Pressable
      onPress={() => router.push({ pathname: "/chat/[threadId]", params: { threadId: item.thread_id } })}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      {showImage ? (
        <Image
          source={{ uri: coverUri! }}
          style={styles.avatar}
          contentFit="cover"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <View style={styles.avatarFallback}>
          <Text style={styles.avatarInitials}>{initialsForName(item.yatra_name)}</Text>
        </View>
      )}

      <View style={styles.cardBody}>
        <View style={styles.topLine}>
          <Text style={styles.yatraTitle} numberOfLines={1}>
            {item.yatra_name}
          </Text>
          <Text style={[styles.timeText, item.unreadCount > 0 && styles.timeTextUnread]}>
            {formatChatTime(item.latest_message_at ?? item.thread_created_at)}
          </Text>
        </View>

        <Text style={styles.metaLine} numberOfLines={1}>
          {item.destination_name} · Departs {depLabel}
        </Text>

        <View style={styles.countRow}>
          <Pill label={participantLabel} />
          {item.yatra_status !== "published" ? <Pill label={item.yatra_status} /> : null}
        </View>

        <View style={styles.bottomLine}>
          <Text
            style={[styles.previewText, item.unreadCount > 0 && styles.previewTextUnread]}
            numberOfLines={1}
          >
            {preview}
          </Text>
          {item.unreadCount > 0 ? (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadBadgeText}>
                {item.unreadCount > 99 ? "99+" : item.unreadCount}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

export default function OrganiserGroupChats() {
  const { profile } = useSession();
  const channelId = useId();
  const [groups, setGroups] = useState<GroupCardItem[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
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
  }, [profile?.userId, groups.length]);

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

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={colors.purple}
          />
        }
      >
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Title>Group chats</Title>
            <Muted>Yatra groups are created automatically when a Yatra is published.</Muted>
          </View>
          <OrganiserNotificationBell />
        </View>

        <View style={styles.searchWrap}>
          <SearchIcon color={colors.muted} size={16} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search by Yatra or destination..."
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
          />
          {query ? (
            <Pressable onPress={() => setQuery("")} hitSlop={8}>
              <Text style={styles.clearText}>Clear</Text>
            </Pressable>
          ) : null}
        </View>

        <ErrorText>{error}</ErrorText>

        {loading && groups.length === 0 ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading Yatra group chats…</Muted>
          </Card>
        ) : filtered.length === 0 ? (
          <Card>
            <View style={styles.emptyIcon}>
              <ChatIcon color={colors.purple} size={24} />
            </View>
            <Text style={styles.emptyTitle}>
              {groups.length === 0 ? "No Yatra group chats yet" : "No groups match your search"}
            </Text>
            <Muted>
              {groups.length === 0
                ? "Publish a Yatra to automatically create its group chat. Paid, confirmed travellers join automatically."
                : "Try another Yatra name or destination."}
            </Muted>
            {groups.length === 0 ? (
              <Button label="Create or manage Yatras" onPress={() => router.push("/organiser/yatras")} />
            ) : null}
          </Card>
        ) : (
          filtered.map((item) => (
            <GroupChatCard key={item.thread_id} item={item} myUserId={profile?.userId ?? ""} />
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  headerRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  searchInput: { flex: 1, color: colors.ink, fontSize: 14, paddingVertical: 0 },
  clearText: { color: colors.purple, fontSize: 12, fontWeight: "700" },
  card: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
  },
  cardPressed: { opacity: 0.88 },
  avatar: { width: 54, height: 54, borderRadius: 14, backgroundColor: colors.purpleSoft },
  avatarFallback: {
    width: 54,
    height: 54,
    borderRadius: 14,
    backgroundColor: colors.purpleSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: { fontSize: 17, fontWeight: "800", color: colors.purpleDark },
  cardBody: { flex: 1, gap: 5 },
  topLine: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  yatraTitle: { flex: 1, fontSize: 15.5, fontWeight: "700", color: colors.ink },
  timeText: { fontSize: 11.5, color: colors.muted },
  timeTextUnread: { color: colors.purple, fontWeight: "700" },
  metaLine: { fontSize: 12.5, color: colors.muted, fontWeight: "500" },
  countRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  bottomLine: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  previewText: { flex: 1, fontSize: 13, color: colors.muted },
  previewTextUnread: { color: colors.ink, fontWeight: "600" },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.purple,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadBadgeText: { color: colors.white, fontSize: 11, fontWeight: "800" },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.purpleSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: colors.ink },
});


import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useId, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, ErrorText, Muted, Pill, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";
import { supabase } from "@/src/lib/supabase";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type Note = {
  id: string;
  title: string;
  body: string;
  category: string;
  read_at: string | null;
  created_at: string;
};

export default function OrganiserAlerts() {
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
      setRows((prev) => prev.map((item) => (item.id === note.id ? { ...item, read_at: nowIso } : item)));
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
        <View style={styles.navBar}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          {unreadCount > 0 ? (
            <Button
              label={`Mark all read (${unreadCount})`}
              tone="ghost"
              busy={markingAll}
              onPress={() => void markAllRead()}
            />
          ) : null}
        </View>

        <Title>Alerts</Title>
        <Muted>New interest requests, payments, cancellations, and admin notices appear here.</Muted>
        <ErrorText>{error}</ErrorText>

        {loading && rows.length === 0 ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading alerts…</Muted>
          </Card>
        ) : rows.length === 0 ? (
          <Card>
            <Text style={styles.emptyTitle}>No alerts yet</Text>
            <Muted>You will be notified here when travellers request seats or complete payments.</Muted>
          </Card>
        ) : (
          rows.map((row) => {
            const unread = !row.read_at;
            return (
              <Pressable key={row.id} onPress={() => void markOneRead(row)}>
                <View style={[styles.noteCard, unread && styles.noteCardUnread]}>
                  <View style={styles.cardTop}>
                    <View style={styles.pillRow}>
                      <Pill label={row.category} />
                      {unread ? (
                        <View style={styles.unreadPill}>
                          <Text style={styles.unreadPillText}>Unread</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.dateText}>{row.created_at.slice(0, 10)}</Text>
                  </View>
                  <Text style={styles.titleText}>{row.title}</Text>
                  <Muted>{row.body}</Muted>
                  {unread ? (
                    <Text style={styles.markReadHint}>
                      {busyId === row.id ? "Marking read…" : "Tap to mark as read"}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 36 },
  navBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  backBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  backText: { fontSize: 13, fontWeight: "700", color: colors.purpleDark },
  noteCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.line,
  },
  noteCardUnread: {
    borderColor: colors.purple,
    backgroundColor: colors.bgSoft,
  },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  pillRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  unreadPill: {
    backgroundColor: colors.purpleSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  unreadPillText: { fontSize: 11, fontWeight: "700", color: colors.purpleDark },
  dateText: { fontSize: 12, color: colors.muted },
  titleText: { fontSize: 15, fontWeight: "700", color: colors.ink },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: colors.ink },
  markReadHint: { fontSize: 11.5, fontWeight: "700", color: colors.purple },
});


import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, ErrorText, Muted, Pill, Title } from "@/src/components/ui";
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
  const [rows, setRows] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const { data, error: qErr } = await supabase
        .from("notifications")
        .select("id, title, body, category, read_at, created_at")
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
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function markAllRead() {
    try {
      await rpc("mark_all_notifications_read", { p_category: null });
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not mark alerts read.");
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
        <View style={styles.headerRow}>
          <Title>Alerts</Title>
          {unreadCount > 0 ? (
            <Button label={`Mark all read (${unreadCount})`} tone="ghost" onPress={() => void markAllRead()} />
          ) : null}
        </View>
        <Muted>New interest, payments, cancellations, and admin notices appear here.</Muted>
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
          rows.map((row) => (
            <Card key={row.id}>
              <View style={styles.cardTop}>
                <Pill label={row.category} />
                <Text style={styles.dateText}>
                  {row.created_at.slice(0, 10)} {!row.read_at ? "· Unread" : ""}
                </Text>
              </View>
              <Text style={styles.titleText}>{row.title}</Text>
              <Muted>{row.body}</Muted>
            </Card>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  dateText: { fontSize: 12, color: colors.muted },
  titleText: { fontSize: 15, fontWeight: "700", color: colors.ink },
});

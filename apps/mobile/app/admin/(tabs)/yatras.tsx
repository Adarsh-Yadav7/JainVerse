import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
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

type YatraRow = {
  id: string;
  name: string;
  status: string;
  departure_date: string;
  return_date: string;
  total_seats: number;
};

const FILTERS = ["all", "pending_review", "published", "completed", "cancelled"] as const;

export default function AdminYatras() {
  const [rows, setRows] = useState<YatraRow[]>([]);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const { data, error: qErr } = await supabase
        .from("yatras")
        .select("id, name, status, departure_date, return_date, total_seats")
        .order("created_at", { ascending: false })
        .limit(100);
      if (qErr) throw qErr;
      setRows((data ?? []) as YatraRow[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load Yatras.");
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

  const visible = useMemo(
    () => (filter === "all" ? rows : rows.filter((r) => r.status === filter)),
    [rows, filter],
  );

  async function setStatus(id: string, status: "published" | "draft" | "cancelled") {
    setBusyId(id);
    setError(null);
    setMessage(null);
    try {
      await rpc("set_yatra_lifecycle", { p_yatra_id: id, p_status: status });
      setMessage(`Updated listing to ${status.replace(/_/g, " ")}.`);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update listing.");
    } finally {
      setBusyId(null);
    }
  }

  function confirmAction(row: YatraRow, status: "draft" | "cancelled") {
    Alert.alert(
      status === "cancelled" ? "Cancel Yatra listing?" : "Unpublish to draft?",
      status === "cancelled"
        ? `Cancel "${row.name}"? Confirmed travellers will be notified.`
        : `Move "${row.name}" back to draft so it is hidden from search?`,
      [
        { text: "Keep", style: "cancel" },
        {
          text: "Confirm",
          style: status === "cancelled" ? "destructive" : "default",
          onPress: () => void setStatus(row.id, status),
        },
      ],
    );
  }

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
        <Title>Yatras</Title>
        <Muted>Review pending Yatras or unpublish/cancel listings when moderation is required.</Muted>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {FILTERS.map((key) => {
            const active = filter === key;
            return (
              <Pressable
                key={key}
                onPress={() => setFilter(key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {key.replace(/_/g, " ")}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {message ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{message}</Text>
          </View>
        ) : null}
        <ErrorText>{error}</ErrorText>

        {loading && rows.length === 0 ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading Yatras…</Muted>
          </Card>
        ) : visible.length === 0 ? (
          <Card>
            <Text style={styles.emptyTitle}>No Yatras match</Text>
            <Muted>Select All or wait for organisers to create Yatras.</Muted>
          </Card>
        ) : (
          visible.map((row) => {
            const isBusy = busyId === row.id;
            return (
              <Card key={row.id}>
                <View style={styles.cardTop}>
                  <Text style={styles.nameText}>{row.name}</Text>
                  <Pill label={row.status} />
                </View>
                <Muted>
                  {row.departure_date} → {row.return_date} · {row.total_seats} seats
                </Muted>
                {row.status === "pending_review" ? (
                  <View style={styles.actionRow}>
                    <View style={{ flex: 1 }}>
                      <Button
                        label="Approve & publish"
                        busy={isBusy}
                        onPress={() => void setStatus(row.id, "published")}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button
                        label="Send to draft"
                        tone="ghost"
                        busy={isBusy}
                        onPress={() => confirmAction(row, "draft")}
                      />
                    </View>
                  </View>
                ) : null}
                {row.status === "published" ? (
                  <Button
                    label="Unpublish to draft"
                    tone="ghost"
                    busy={isBusy}
                    onPress={() => confirmAction(row, "draft")}
                  />
                ) : null}
                {row.status !== "cancelled" && row.status !== "completed" ? (
                  <Button
                    label="Cancel listing"
                    tone="danger"
                    busy={isBusy}
                    onPress={() => confirmAction(row, "cancelled")}
                  />
                ) : null}
                <Button
                  label="View public page"
                  tone="ghost"
                  onPress={() => router.push({ pathname: "/yatra/[id]", params: { id: row.id } })}
                />
              </Card>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  chipRow: { gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: { backgroundColor: colors.purple, borderColor: colors.purple },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.ink, textTransform: "capitalize" },
  chipTextActive: { color: colors.white },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  nameText: { fontSize: 16, fontWeight: "700", color: colors.ink, flex: 1 },
  actionRow: { flexDirection: "row", gap: 8 },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  successBox: {
    backgroundColor: colors.successSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: { color: colors.success, fontSize: 13, fontWeight: "600" },
});

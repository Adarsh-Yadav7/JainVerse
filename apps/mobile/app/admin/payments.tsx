import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, ErrorText, Muted, Pill, Title } from "@/src/components/ui";
import { supabase } from "@/src/lib/supabase";
import { colors } from "@/src/theme";

type PaymentRow = {
  id: string;
  amount: number;
  status: string;
  provider: string;
  receipt_number: string | null;
  refund_requested: boolean;
  created_at: string;
  yatra_id: string;
};

type PayFilter = "all" | "successful" | "failed" | "pending" | "refunded";

export default function AdminPayments() {
  const [rows, setRows] = useState<PaymentRow[]>([]);
  const [filter, setFilter] = useState<PayFilter>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const { data, error: qErr } = await supabase
        .from("payments")
        .select("id, amount, status, provider, receipt_number, refund_requested, created_at, yatra_id")
        .order("created_at", { ascending: false })
        .limit(200);
      if (qErr) throw qErr;
      setRows((data ?? []) as PaymentRow[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load payments.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(
    () => (filter === "all" ? rows : rows.filter((r) => r.status === filter)),
    [rows, filter],
  );
  const collected = rows
    .filter((row) => row.status === "successful")
    .reduce((sum, row) => sum + Number(row.amount), 0);
  const refundRequestedCount = rows.filter((row) => row.refund_requested).length;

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
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <Text style={styles.countText}>{visible.length} records</Text>
        </View>

        <Title>Payments</Title>
        <Muted>Phase 1 uses QR confirmation (`provider = qr`); Razorpay webhooks will reuse the same table.</Muted>

        <View style={styles.summaryRow}>
          <View style={styles.summaryBox}>
            <Text style={styles.summaryLabel}>Successful volume</Text>
            <Text style={styles.summaryVal}>₹{collected.toLocaleString("en-IN")}</Text>
          </View>
          <View style={styles.summaryBox}>
            <Text style={styles.summaryLabel}>Refund requests</Text>
            <Text style={styles.summaryVal}>{refundRequestedCount}</Text>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {(["all", "successful", "pending", "failed", "refunded"] as PayFilter[]).map((key) => {
            const active = filter === key;
            return (
              <Pressable
                key={key}
                onPress={() => setFilter(key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{key}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Button
          label="Export CSV"
          tone="ghost"
          onPress={() =>
            void Share.share({
              message: [
                "date,amount,status,provider,receipt",
                ...visible.map(
                  (row) => `${row.created_at},${row.amount},${row.status},${row.provider},${row.receipt_number ?? ""}`,
                ),
              ].join("\n"),
            })
          }
        />

        <ErrorText>{error}</ErrorText>

        {loading && rows.length === 0 ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading payment records…</Muted>
          </Card>
        ) : visible.length === 0 ? (
          <Card>
            <Muted>No payment records match this filter.</Muted>
          </Card>
        ) : (
          visible.map((row) => (
            <Card key={row.id}>
              <View style={styles.cardTop}>
                <Text style={styles.amountText}>₹{Number(row.amount).toLocaleString("en-IN")}</Text>
                <Pill label={row.status} />
              </View>
              <Muted>
                {row.provider.toUpperCase()} · {row.receipt_number || "no receipt"} · {row.created_at.slice(0, 10)}
                {row.refund_requested ? " · Refund requested" : ""}
              </Muted>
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
  topBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  backBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  backText: { fontSize: 13, fontWeight: "700", color: colors.purpleDark },
  countText: { fontSize: 13, fontWeight: "700", color: colors.muted },
  summaryRow: { flexDirection: "row", gap: 10 },
  summaryBox: {
    flex: 1,
    backgroundColor: colors.bgSoft,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 4,
  },
  summaryLabel: { fontSize: 12, color: colors.muted, fontWeight: "600" },
  summaryVal: { fontSize: 20, fontWeight: "700", color: colors.purpleDark },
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
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  amountText: { fontSize: 16, fontWeight: "700", color: colors.ink },
});

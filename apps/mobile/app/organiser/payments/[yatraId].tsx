import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type Payment = {
  id: string;
  full_name: string;
  amount: number;
  status: string;
  provider: string;
  receipt_number: string | null;
  refund_requested: boolean;
  note: string | null;
  created_at: string;
};

type PaymentFilter = "all" | "successful" | "failed" | "pending" | "refund";

export default function PaymentsScreen() {
  const { yatraId } = useLocalSearchParams<{ yatraId: string }>();
  const [rows, setRows] = useState<Payment[]>([]);
  const [seats, setSeats] = useState("");
  const [filter, setFilter] = useState<PaymentFilter>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (!yatraId) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [payments, yatra] = await Promise.all([
        rpc<Payment[]>("list_yatra_payments", { p_yatra_id: yatraId }),
        supabase
          .from("yatra_cards")
          .select("confirmed_count, total_seats, seats_remaining, package_price")
          .eq("id", yatraId)
          .maybeSingle(),
      ]);
      setRows(payments ?? []);
      if (yatra.data) {
        const row = yatra.data as {
          confirmed_count: number;
          total_seats: number;
          seats_remaining: number;
        };
        setSeats(`${row.confirmed_count} / ${row.total_seats} confirmed · ${row.seats_remaining} seats remaining`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load payments.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [yatraId]);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => {
    return rows.filter((row) => {
      if (filter === "all") return true;
      if (filter === "refund") return row.refund_requested;
      return row.status === filter;
    });
  }, [rows, filter]);

  const collected = rows
    .filter((row) => row.status === "successful")
    .reduce((sum, row) => sum + Number(row.amount), 0);
  const refundCount = rows.filter((row) => row.refund_requested).length;

  function confirmRefund(payment: Payment) {
    Alert.alert(
      "Mark payment refunded?",
      `Confirm that ₹${Number(payment.amount).toLocaleString("en-IN")} for ${payment.full_name} has been refunded.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Mark refunded",
          onPress: () => void handleRefund(payment.id),
        },
      ],
    );
  }

  async function handleRefund(paymentId: string) {
    setBusyId(paymentId);
    setError(null);
    try {
      await rpc("mark_refunded", { p_payment_id: paymentId, p_partial: false });
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not mark refunded.");
    } finally {
      setBusyId(null);
    }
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
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <Text style={styles.countText}>{rows.length} records</Text>
        </View>

        <Title>Payments</Title>
        {seats ? <Muted>{seats}</Muted> : null}

        <View style={styles.summaryRow}>
          <View style={styles.summaryBox}>
            <Text style={styles.summaryLabel}>Collected</Text>
            <Text style={styles.summaryVal}>₹{collected.toLocaleString("en-IN")}</Text>
          </View>
          <View style={styles.summaryBox}>
            <Text style={styles.summaryLabel}>Refunds pending</Text>
            <Text style={styles.summaryVal}>{refundCount}</Text>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {(
            [
              ["all", "All"],
              ["successful", "Successful"],
              ["pending", "Pending"],
              ["failed", "Failed"],
              ["refund", "Refunds"],
            ] as [PaymentFilter, string][]
          ).map(([key, label]) => {
            const active = filter === key;
            return (
              <Pressable
                key={key}
                onPress={() => setFilter(key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Button
          label="Download payment CSV"
          tone="ghost"
          onPress={() =>
            void Share.share({
              message: [
                "date,name,amount,status,provider,receipt",
                ...visible.map(
                  (row) =>
                    `${row.created_at},${row.full_name},${row.amount},${row.status},${row.provider},${
                      row.receipt_number ?? ""
                    }`,
                ),
              ].join("\n"),
            })
          }
        />

        <ErrorText>{error}</ErrorText>

        {loading && rows.length === 0 ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading payments…</Muted>
          </Card>
        ) : visible.length === 0 ? (
          <Card>
            <Text style={styles.emptyTitle}>No payment records match</Text>
            <Muted>Payments appear here when approved travellers complete QR checkout.</Muted>
          </Card>
        ) : (
          visible.map((row) => (
            <Card key={row.id}>
              <View style={styles.cardTop}>
                <Text style={styles.nameText}>{row.full_name}</Text>
                <Pill label={row.status} />
              </View>
              <Text style={styles.amountText}>
                ₹{Number(row.amount).toLocaleString("en-IN")} · {row.provider.toUpperCase()}
              </Text>
              <Muted>
                {row.receipt_number ? `Receipt ${row.receipt_number}` : "No receipt"} ·{" "}
                {row.created_at.slice(0, 10)}
                {row.refund_requested ? " · Refund requested" : ""}
              </Muted>
              {row.note ? <Muted>{row.note}</Muted> : null}
              {row.refund_requested ? (
                <Button
                  label="Mark refunded"
                  tone="ghost"
                  busy={busyId === row.id}
                  onPress={() => confirmRefund(row)}
                />
              ) : null}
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
  chipText: { fontSize: 13, fontWeight: "600", color: colors.ink },
  chipTextActive: { color: colors.white },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  nameText: { fontSize: 16, fontWeight: "700", color: colors.ink, flex: 1 },
  amountText: { fontSize: 14, fontWeight: "700", color: colors.ink },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
});

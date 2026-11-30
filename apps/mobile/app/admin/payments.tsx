import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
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
import { ReasonModal } from "@/src/components/ReasonModal";
import { Button, Card, ErrorText, Field, Muted, Pill, Title } from "@/src/components/ui";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type PaymentRow = {
  id: string;
  yatra_id: string;
  yatra_name: string;
  organiser_id: string;
  organiser_name: string;
  user_id: string;
  traveller_name: string;
  traveller_phone: string | null;
  amount: number;
  method: string;
  status: string;
  provider: string;
  provider_payment_id: string | null;
  receipt_number: string | null;
  refund_requested: boolean;
  refund_status: string;
  refund_reason: string | null;
  refund_reference: string | null;
  refund_initiated_at: string | null;
  note: string | null;
  created_at: string;
};

type PayFilter = "all" | "successful" | "pending" | "failed" | "refunded" | "refund_initiated";

export default function AdminPayments() {
  const [rows, setRows] = useState<PaymentRow[]>([]);
  const [query, setQuery] = useState("");
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [selectedYatraId, setSelectedYatraId] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [filter, setFilter] = useState<PayFilter>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refundModal, setRefundModal] = useState<{
    row: PaymentRow;
    mode: "initiate" | "confirm";
  } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await rpc<PaymentRow[]>("admin_list_payments");
      setRows(data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load payments.");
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

  const organiserTotals = useMemo(() => {
    const map = new Map<string, { id: string; name: string; collected: number; count: number }>();
    for (const row of rows) {
      const existing = map.get(row.organiser_id) ?? {
        id: row.organiser_id,
        name: row.organiser_name,
        collected: 0,
        count: 0,
      };
      if (row.status === "successful") {
        existing.collected += Number(row.amount);
        existing.count += 1;
      }
      map.set(row.organiser_id, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.collected - a.collected);
  }, [rows]);

  const yatraOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of rows) map.set(r.yatra_id, r.yatra_name);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [rows]);

  const travellerOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of rows) map.set(r.user_id, r.traveller_name);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [rows]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      const orgOk = !selectedOrgId || row.organiser_id === selectedOrgId;
      const yatraOk = !selectedYatraId || row.yatra_id === selectedYatraId;
      const userOk = !selectedUserId || row.user_id === selectedUserId;
      const qOk =
        !q ||
        row.organiser_name.toLowerCase().includes(q) ||
        row.traveller_name.toLowerCase().includes(q) ||
        row.yatra_name.toLowerCase().includes(q) ||
        (row.receipt_number ?? "").toLowerCase().includes(q) ||
        (row.provider_payment_id ?? "").toLowerCase().includes(q) ||
        row.id.toLowerCase().includes(q);
      const fOk =
        filter === "all" ||
        (filter === "refund_initiated" && (row.refund_status === "initiated" || row.refund_requested)) ||
        (filter !== "refund_initiated" && row.status === filter);
      return orgOk && yatraOk && userOk && qOk && fOk;
    });
  }, [rows, query, selectedOrgId, selectedYatraId, selectedUserId, filter]);

  const collected = visible
    .filter((row) => row.status === "successful")
    .reduce((sum, row) => sum + Number(row.amount), 0);
  const initiatedCount = rows.filter((r) => r.refund_status === "initiated" || r.refund_requested).length;

  async function handleRefund(value: string) {
    if (!refundModal) return;
    const { row, mode } = refundModal;
    setBusyId(row.id);
    setError(null);
    setMessage(null);
    try {
      if (mode === "initiate") {
        await rpc("admin_initiate_refund", {
          p_payment_id: row.id,
          p_reason: value,
          p_partial: false,
        });
        setMessage(`Refund initiated for ${row.traveller_name}. Confirm only after provider confirmation.`);
      } else {
        await rpc("admin_confirm_provider_refund", {
          p_payment_id: row.id,
          p_provider_refund_ref: value,
          p_partial: false,
        });
        setMessage(`Provider refund confirmed (${value}) for ${row.traveller_name}.`);
      }
      setRefundModal(null);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process refund update.");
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
          <Text style={styles.countText}>{visible.length} transactions</Text>
        </View>

        <Title>Payments & refunds</Title>
        <Muted>
          Refunds stay in initiated state until a confirmed payment-provider reference is recorded.
        </Muted>

        <View style={styles.summaryRow}>
          <View style={styles.summaryBox}>
            <Text style={styles.summaryLabel}>Filtered successful</Text>
            <Text style={styles.summaryVal}>₹{collected.toLocaleString("en-IN")}</Text>
          </View>
          <View style={styles.summaryBox}>
            <Text style={styles.summaryLabel}>Refunds initiated</Text>
            <Text style={styles.summaryVal}>{initiatedCount}</Text>
          </View>
        </View>

        {organiserTotals.length > 0 ? (
          <Card>
            <Text style={styles.sectionTitle}>Organiser-wise collections (tap to filter)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              <Pressable
                onPress={() => setSelectedOrgId(null)}
                style={[styles.chip, selectedOrgId === null && styles.chipActive]}
              >
                <Text style={[styles.chipText, selectedOrgId === null && styles.chipTextActive]}>
                  All organisers
                </Text>
              </Pressable>
              {organiserTotals.map((org) => {
                const active = selectedOrgId === org.id;
                return (
                  <Pressable
                    key={org.id}
                    onPress={() => setSelectedOrgId(active ? null : org.id)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {org.name}: ₹{org.collected.toLocaleString("en-IN")}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </Card>
        ) : null}

        <Field
          label="Search traveller, Yatra, organiser, receipt, or transaction ID"
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
        />

        {yatraOptions.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <Pressable
              onPress={() => setSelectedYatraId(null)}
              style={[styles.chip, selectedYatraId === null && styles.chipActive]}
            >
              <Text style={[styles.chipText, selectedYatraId === null && styles.chipTextActive]}>
                All Yatras
              </Text>
            </Pressable>
            {yatraOptions.map((y) => {
              const active = selectedYatraId === y.id;
              return (
                <Pressable
                  key={y.id}
                  onPress={() => setSelectedYatraId(active ? null : y.id)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{y.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {travellerOptions.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <Pressable
              onPress={() => setSelectedUserId(null)}
              style={[styles.chip, selectedUserId === null && styles.chipActive]}
            >
              <Text style={[styles.chipText, selectedUserId === null && styles.chipTextActive]}>
                All travellers
              </Text>
            </Pressable>
            {travellerOptions.map((u) => {
              const active = selectedUserId === u.id;
              return (
                <Pressable
                  key={u.id}
                  onPress={() => setSelectedUserId(active ? null : u.id)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{u.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {(
            [
              ["all", "All"],
              ["successful", "Successful"],
              ["pending", "Pending"],
              ["failed", "Failed"],
              ["refund_initiated", "Refund initiated"],
              ["refunded", "Refunded"],
            ] as [PayFilter, string][]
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
          label="Export filtered CSV"
          tone="ghost"
          onPress={() =>
            void Share.share({
              message: [
                "date,tx_id,provider_ref,receipt,organiser,yatra,traveller,amount,status,provider,refund_status,refund_ref",
                ...visible.map((row) =>
                  [
                    row.created_at,
                    row.id,
                    row.provider_payment_id ?? "",
                    row.receipt_number ?? "",
                    row.organiser_name,
                    row.yatra_name,
                    row.traveller_name,
                    row.amount,
                    row.status,
                    row.provider,
                    row.refund_status,
                    row.refund_reference ?? "",
                  ].join(","),
                ),
              ].join("\n"),
            })
          }
        />

        {message ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{message}</Text>
          </View>
        ) : null}
        <ErrorText>{error}</ErrorText>

        {loading && rows.length === 0 ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading transactions…</Muted>
          </Card>
        ) : visible.length === 0 ? (
          <Card>
            <Muted>No transactions match this filter.</Muted>
          </Card>
        ) : (
          visible.map((row) => {
            const isBusy = busyId === row.id;
            return (
              <Card key={row.id}>
                <View style={styles.cardTop}>
                  <Text style={styles.amountText}>₹{Number(row.amount).toLocaleString("en-IN")}</Text>
                  <Pill label={row.status} />
                </View>
                <Text style={styles.itemTitle}>
                  {row.traveller_name} · {row.yatra_name}
                </Text>
                <Muted>
                  Organiser: {row.organiser_name} · {row.provider.toUpperCase()} ({row.method})
                </Muted>
                <Muted>
                  Tx ID: {row.id.slice(0, 8)} · Provider ref: {row.provider_payment_id || "—"} · Receipt:{" "}
                  {row.receipt_number || "—"}
                </Muted>
                <Muted>
                  Date: {row.created_at.slice(0, 10)} · Refund: {row.refund_status}
                  {row.refund_reference ? ` (${row.refund_reference})` : ""}
                </Muted>
                {row.refund_reason ? <Muted>Refund reason: {row.refund_reason}</Muted> : null}

                {row.status === "successful" ? (
                  <View style={styles.actionRow}>
                    {row.refund_status !== "initiated" ? (
                      <View style={{ flex: 1 }}>
                        <Button
                          label="Initiate refund"
                          tone="ghost"
                          busy={isBusy}
                          onPress={() => setRefundModal({ row, mode: "initiate" })}
                        />
                      </View>
                    ) : null}
                    <View style={{ flex: 1 }}>
                      <Button
                        label="Confirm provider refund"
                        tone="ghost"
                        busy={isBusy}
                        onPress={() => setRefundModal({ row, mode: "confirm" })}
                      />
                    </View>
                  </View>
                ) : null}
              </Card>
            );
          })
        )}
      </ScrollView>

      <ReasonModal
        visible={Boolean(refundModal)}
        title={
          refundModal?.mode === "initiate"
            ? `Initiate refund for ${refundModal.row.traveller_name}`
            : `Confirm provider refund for ${refundModal?.row.traveller_name ?? ""}`
        }
        subtitle={
          refundModal?.mode === "initiate"
            ? "Records refund initiation and notifies the traveller without marking the payment refunded until provider confirmation."
            : "Only confirm after the payment provider / bank confirms the refund. Enter the provider reference ID."
        }
        label={refundModal?.mode === "initiate" ? "Refund reason *" : "Provider refund reference *"}
        placeholder={
          refundModal?.mode === "initiate"
            ? "e.g. Emergency Yatra cancellation"
            : "e.g. rfnd_... or bank UTR"
        }
        confirmLabel={refundModal?.mode === "initiate" ? "Initiate refund" : "Confirm refund"}
        tone="primary"
        busy={Boolean(refundModal && busyId === refundModal.row.id)}
        onCancel={() => setRefundModal(null)}
        onConfirm={(value) => void handleRefund(value)}
      />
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
  sectionTitle: { fontSize: 14, fontWeight: "700", color: colors.ink, marginBottom: 4 },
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
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  amountText: { fontSize: 17, fontWeight: "700", color: colors.ink },
  itemTitle: { fontSize: 14.5, fontWeight: "700", color: colors.ink },
  actionRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  successBox: {
    backgroundColor: colors.successSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: { color: colors.success, fontSize: 13, fontWeight: "600" },
});

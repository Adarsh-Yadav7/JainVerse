import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AdminTransactionCard } from "@/src/admin/components/AdminDomainCards";
import {
  AdminEmptyState,
  AdminErrorState,
  AdminSkeleton,
} from "@/src/admin/components/AdminFeedback";
import { CloseIcon } from "@/src/admin/components/AdminIcons";
import {
  AdminConfirmationDialog,
  AdminFilterBar,
  AdminFilterSheet,
} from "@/src/admin/components/AdminOverlays";
import {
  AdminBanner,
  AdminButton,
  AdminCard,
  AdminMetricCard,
  AdminPageHeader,
  AdminScreen,
  AdminSearchBar,
  AdminSectionHeader,
  AdminStatusBadge,
} from "@/src/admin/components/AdminPrimitives";
import { adminColors, adminFonts, adminRadii, adminType } from "@/src/admin/theme";
import { rpc } from "@/src/services/api";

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

export default function AdminPaymentsScreen() {
  const [rows, setRows] = useState<PaymentRow[]>([]);
  const [query, setQuery] = useState("");
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [selectedYatraId, setSelectedYatraId] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [filter, setFilter] = useState<PayFilter>("all");
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedTx, setSelectedTx] = useState<PaymentRow | null>(null);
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
    return Array.from(map.entries()).map(([id, name]) => ({ key: id, label: name }));
  }, [rows]);

  const travellerOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of rows) map.set(r.user_id, r.traveller_name);
    return Array.from(map.entries()).map(([id, name]) => ({ key: id, label: name }));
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

  const summary = useMemo(() => {
    const successfulTotal = visible
      .filter((r) => r.status === "successful")
      .reduce((sum, r) => sum + Number(r.amount), 0);
    const initiatedCount = rows.filter(
      (r) => r.refund_status === "initiated" || r.refund_requested,
    ).length;
    const pendingCount = visible.filter((r) => r.status === "pending").length;
    const failedCount = visible.filter((r) => r.status === "failed").length;
    return { successfulTotal, initiatedCount, pendingCount, failedCount };
  }, [rows, visible]);

  const activeFilterCount =
    (selectedOrgId ? 1 : 0) + (selectedYatraId ? 1 : 0) + (selectedUserId ? 1 : 0);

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
        setMessage(
          `Refund initiated for ${row.traveller_name}. Confirm only after provider confirmation.`,
        );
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

  function exportCsv() {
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
    });
  }

  const selectedOrganiserSummary = selectedOrgId
    ? organiserTotals.find((o) => o.id === selectedOrgId)
    : null;

  return (
    <AdminScreen
      refreshing={refreshing}
      onRefresh={() => void load(true)}
      topBar={{ title: "Payments & refunds" }}
      header={
        <AdminPageHeader
          title="Payments & refunds"
          subtitle="Refunds stay in initiated status until a confirmed provider reference is recorded."
          right={
            <AdminButton
              label="Export CSV"
              variant="secondary"
              size="sm"
              disabled={visible.length === 0}
              onPress={exportCsv}
            />
          }
        />
      }
    >

      <View style={s.kpiGrid}>
        <AdminMetricCard
          label="Successful collections"
          value={`₹${summary.successfulTotal.toLocaleString("en-IN")}`}
          accent
        />
        <AdminMetricCard label="Refunds initiated" value={summary.initiatedCount} />
        <AdminMetricCard label="Pending payments" value={summary.pendingCount} />
        <AdminMetricCard label="Failed payments" value={summary.failedCount} />
      </View>

      {organiserTotals.length > 0 ? (
        <AdminCard>
          <AdminSectionHeader
            title="Organiser collections"
            subtitle={
              selectedOrganiserSummary
                ? `${selectedOrganiserSummary.name}: ₹${selectedOrganiserSummary.collected.toLocaleString("en-IN")} (${selectedOrganiserSummary.count} successful)`
                : "Tap an organiser to filter transactions"
            }
            actionLabel={selectedOrgId ? "Clear" : undefined}
            onAction={selectedOrgId ? () => setSelectedOrgId(null) : undefined}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={s.orgStrip}
          >
            {organiserTotals.map((org) => {
              const active = selectedOrgId === org.id;
              return (
                <Pressable
                  key={org.id}
                  onPress={() => setSelectedOrgId(active ? null : org.id)}
                  style={[s.orgChip, active && s.orgChipActive]}
                >
                  <Text style={[s.orgChipName, active && { color: adminColors.deepPurple }]} numberOfLines={1}>
                    {org.name}
                  </Text>
                  <Text style={s.orgChipAmt}>₹{org.collected.toLocaleString("en-IN")}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </AdminCard>
      ) : null}

      <AdminSearchBar
        value={query}
        onChangeText={setQuery}
        placeholder="Search traveller, Yatra, organiser, receipt, or Tx ID…"
      />

      <AdminFilterBar
        value={filter}
        onChange={setFilter}
        options={[
          { key: "all", label: "All" },
          { key: "successful", label: "Successful" },
          { key: "pending", label: "Pending" },
          { key: "failed", label: "Failed" },
          { key: "refund_initiated", label: "Refund initiated" },
          { key: "refunded", label: "Refunded" },
        ]}
        onOpenFilters={() => setFilterSheetOpen(true)}
        activeFilterCount={activeFilterCount}
      />

      <AdminBanner tone="success" message={message} onDismiss={() => setMessage(null)} />
      {error && rows.length > 0 ? (
        <AdminBanner tone="destructive" message={error} onDismiss={() => setError(null)} />
      ) : null}

      <AdminSectionHeader title="Transactions" subtitle={`${visible.length} matching records`} />

      {loading && rows.length === 0 ? (
        <AdminSkeleton rows={4} />
      ) : error && rows.length === 0 ? (
        <AdminErrorState message={error} onRetry={() => void load()} />
      ) : visible.length === 0 ? (
        <AdminEmptyState
          title="No matching transactions"
          message="Clear active search terms or filters to view all payment records."
          actionLabel="Reset filters"
          onAction={() => {
            setQuery("");
            setFilter("all");
            setSelectedOrgId(null);
            setSelectedYatraId(null);
            setSelectedUserId(null);
          }}
        />
      ) : (
        <View style={{ gap: 12 }}>
          {visible.map((row) => (
            <AdminTransactionCard
              key={row.id}
              amount={row.amount}
              status={row.status}
              travellerName={row.traveller_name}
              yatraName={row.yatra_name}
              organiserName={row.organiser_name}
              provider={row.provider}
              method={row.method}
              txId={row.id}
              providerPaymentId={row.provider_payment_id}
              receiptNumber={row.receipt_number}
              createdAt={row.created_at}
              refundStatus={row.refund_status}
              refundReference={row.refund_reference}
              refundReason={row.refund_reason}
              busy={busyId === row.id}
              onInspect={() => setSelectedTx(row)}
              onInitiateRefund={() => setRefundModal({ row, mode: "initiate" })}
              onConfirmRefund={() => setRefundModal({ row, mode: "confirm" })}
            />
          ))}
        </View>
      )}

      <AdminFilterSheet
        visible={filterSheetOpen}
        title="Filter transactions"
        onReset={() => {
          setSelectedOrgId(null);
          setSelectedYatraId(null);
          setSelectedUserId(null);
        }}
        onClose={() => setFilterSheetOpen(false)}
        groups={[
          ...(organiserTotals.length > 0
            ? [
                {
                  title: "Organiser",
                  selected: selectedOrgId,
                  onSelect: setSelectedOrgId,
                  options: organiserTotals.map((o) => ({ key: o.id, label: o.name })),
                },
              ]
            : []),
          ...(yatraOptions.length > 0
            ? [
                {
                  title: "Yatra",
                  selected: selectedYatraId,
                  onSelect: setSelectedYatraId,
                  options: yatraOptions,
                },
              ]
            : []),
          ...(travellerOptions.length > 0
            ? [
                {
                  title: "Traveller",
                  selected: selectedUserId,
                  onSelect: setSelectedUserId,
                  options: travellerOptions,
                },
              ]
            : []),
        ]}
      />

      {/* Transaction & Receipt Detail Sheet */}
      <Modal
        visible={Boolean(selectedTx)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedTx(null)}
      >
        <View style={s.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedTx(null)} />
          <SafeAreaView edges={["bottom"]} style={s.sheet}>
            <View style={s.sheetHandle} />
            <View style={s.sheetHeader}>
              <Text style={adminType.sectionHeading}>Transaction details</Text>
              <Pressable onPress={() => setSelectedTx(null)} hitSlop={8}>
                <CloseIcon color={adminColors.mutedForeground} size={18} />
              </Pressable>
            </View>
            {selectedTx ? (
              <View style={{ gap: 10 }}>
                <View style={s.sheetHeader}>
                  <Text style={s.detailAmount}>
                    ₹{Number(selectedTx.amount).toLocaleString("en-IN")}
                  </Text>
                  <AdminStatusBadge label={selectedTx.status} />
                </View>
                <AdminCard variant="muted">
                  <Text style={adminType.cardHeading}>{selectedTx.traveller_name}</Text>
                  <Text style={adminType.supporting}>
                    Yatra: {selectedTx.yatra_name}
                  </Text>
                  <Text style={adminType.supporting}>
                    Organiser: {selectedTx.organiser_name}
                  </Text>
                  <Text style={adminType.supporting}>
                    Method: {selectedTx.provider.toUpperCase()} ({selectedTx.method})
                  </Text>
                  <Text style={adminType.supporting}>
                    Date: {selectedTx.created_at.slice(0, 19).replace("T", " ")} UTC
                  </Text>
                  <Text style={s.mono}>Transaction ID: {selectedTx.id}</Text>
                  <Text style={s.mono}>
                    Provider ref: {selectedTx.provider_payment_id || "—"}
                  </Text>
                  <Text style={s.mono}>
                    Receipt ref: {selectedTx.receipt_number || "—"}
                  </Text>
                  <Text style={s.mono}>Refund status: {selectedTx.refund_status}</Text>
                  {selectedTx.refund_reference ? (
                    <Text style={s.mono}>
                      Refund provider ref: {selectedTx.refund_reference}
                    </Text>
                  ) : null}
                  {selectedTx.refund_reason ? (
                    <Text style={adminType.supporting}>
                      Refund reason: {selectedTx.refund_reason}
                    </Text>
                  ) : null}
                </AdminCard>

                {selectedTx.status === "successful" ? (
                  <View style={s.detailActions}>
                    {selectedTx.refund_status !== "initiated" &&
                    selectedTx.refund_status !== "processed" ? (
                      <View style={{ flex: 1 }}>
                        <AdminButton
                          label="Initiate refund"
                          variant="outline"
                          onPress={() => {
                            const tx = selectedTx;
                            setSelectedTx(null);
                            setRefundModal({ row: tx, mode: "initiate" });
                          }}
                        />
                      </View>
                    ) : null}
                    {selectedTx.refund_status !== "processed" ? (
                      <View style={{ flex: 1 }}>
                        <AdminButton
                          label="Confirm provider ref"
                          onPress={() => {
                            const tx = selectedTx;
                            setSelectedTx(null);
                            setRefundModal({ row: tx, mode: "confirm" });
                          }}
                        />
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
            ) : null}
          </SafeAreaView>
        </View>
      </Modal>

      <AdminConfirmationDialog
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
        confirmLabel={refundModal?.mode === "initiate" ? "Initiate refund" : "Confirm refund"}
        tone="primary"
        withReason
        reasonRequired
        reasonLabel={
          refundModal?.mode === "initiate" ? "Refund reason *" : "Provider refund reference *"
        }
        reasonPlaceholder={
          refundModal?.mode === "initiate"
            ? "e.g. Emergency Yatra cancellation"
            : "e.g. rfnd_... or bank UTR"
        }
        busy={Boolean(refundModal && busyId === refundModal.row.id)}
        onCancel={() => setRefundModal(null)}
        onConfirm={(value) => void handleRefund(value)}
      />
    </AdminScreen>
  );
}

const s = StyleSheet.create({
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  orgStrip: { gap: 8 },
  orgChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: adminColors.background,
    borderWidth: 1,
    borderColor: adminColors.border,
    minWidth: 120,
    maxWidth: 180,
    gap: 2,
  },
  orgChipActive: {
    backgroundColor: adminColors.secondary,
    borderColor: adminColors.primary,
  },
  orgChipName: {
    fontFamily: adminFonts.semibold,
    fontSize: 12,
    fontWeight: "600",
    color: adminColors.foreground,
  },
  orgChipAmt: {
    fontFamily: adminFonts.heading,
    fontSize: 13.5,
    fontWeight: "700",
    color: adminColors.deepPurple,
    fontVariant: ["tabular-nums"],
  },
  backdrop: {
    flex: 1,
    backgroundColor: adminColors.overlay,
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: adminColors.surface,
    borderTopLeftRadius: adminRadii.sheet,
    borderTopRightRadius: adminRadii.sheet,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 18,
    gap: 12,
  },
  sheetHandle: {
    alignSelf: "center",
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: adminColors.borderStrong,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  detailAmount: {
    fontFamily: adminFonts.heading,
    fontSize: 20,
    fontWeight: "700",
    color: adminColors.deepPurple,
  },
  mono: {
    fontFamily: adminFonts.mono,
    fontSize: 11.5,
    color: adminColors.mutedForeground,
  },
  detailActions: {
    flexDirection: "row",
    gap: 10,
  },
});

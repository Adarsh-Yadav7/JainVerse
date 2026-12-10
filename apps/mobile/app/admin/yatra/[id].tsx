import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { AdminTransactionCard } from "@/src/admin/components/AdminDomainCards";
import {
  AdminEmptyState,
  AdminErrorState,
  AdminListRow,
  AdminSkeleton,
} from "@/src/admin/components/AdminFeedback";
import {
  AdminConfirmationDialog,
  AdminFilterBar,
} from "@/src/admin/components/AdminOverlays";
import {
  AdminBanner,
  AdminButton,
  AdminCard,
  AdminMetricCard,
  AdminPageHeader,
  AdminScreen,
  AdminStatusBadge,
} from "@/src/admin/components/AdminPrimitives";
import { adminType } from "@/src/admin/theme";
import { rpc } from "@/src/services/api";

type YatraDetailResponse = {
  yatra: {
    id: string;
    name: string;
    organiser_id: string;
    organiser_name: string;
    organiser_account_status: string;
    starting_city_name: string;
    destination_name: string;
    departure_date: string;
    return_date: string;
    total_seats: number;
    confirmed_count: number;
    seats_remaining: number;
    package_price: number;
    description: string | null;
    itinerary_text: string | null;
    accommodation: string | null;
    transportation: string | null;
    food: string | null;
    inclusions: string | null;
    exclusions: string | null;
    terms: string | null;
    status: string;
    is_hidden: boolean;
    moderation_reason: string | null;
    cancellation_reason: string | null;
  };
  participants: {
    booking_id: string;
    user_id: string;
    full_name: string;
    phone: string | null;
    status: string;
    payment_id: string | null;
    payment_status: string | null;
    refund_status: string | null;
    amount: number | null;
    receipt_number: string | null;
  }[];
  interests: {
    id: string;
    user_id: string;
    full_name: string;
    home_city: string | null;
    age_years: number | null;
    status: string;
    created_at: string;
  }[];
  payments: {
    id: string;
    full_name: string;
    amount: number;
    status: string;
    provider: string;
    provider_payment_id: string | null;
    receipt_number: string | null;
    refund_requested: boolean;
    refund_status: string;
    refund_reason: string | null;
    refund_reference: string | null;
    created_at: string;
  }[];
  complaints: {
    id: string;
    body: string;
    status: string;
    resolution: string | null;
    created_by_name: string;
    created_at: string;
  }[];
};

type SubTab = "details" | "participants" | "interests" | "payments" | "complaints";

export default function AdminYatraDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [detail, setDetail] = useState<YatraDetailResponse | null>(null);
  const [tab, setTab] = useState<SubTab>("details");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);

  const [yatraAction, setYatraAction] = useState<"hide" | "unpublish" | "republish" | "cancel" | null>(null);
  const [refundTarget, setRefundTarget] = useState<{
    id: string;
    mode: "initiate" | "confirm";
    label: string;
  } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!id) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await rpc<YatraDetailResponse>("admin_get_yatra_detail", { p_yatra_id: id });
        setDetail(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load Yatra details.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id],
  );

  useEffect(() => {
    void load();
  }, [load]);

  async function moderateYatra(action: "hide" | "unpublish" | "republish" | "cancel", reason?: string) {
    if (!id) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await rpc("admin_moderate_yatra", { p_yatra_id: id, p_action: action, p_reason: reason ?? null });
      setYatraAction(null);
      setMessage(`Yatra updated (${action}).`);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update Yatra.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRefundSubmit(value: string) {
    if (!refundTarget) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      if (refundTarget.mode === "initiate") {
        await rpc("admin_initiate_refund", {
          p_payment_id: refundTarget.id,
          p_reason: value,
          p_partial: false,
        });
        setMessage("Refund initiated. Mark as confirmed once provider confirms.");
      } else {
        await rpc("admin_confirm_provider_refund", {
          p_payment_id: refundTarget.id,
          p_provider_refund_ref: value,
          p_partial: false,
        });
        setMessage("Refund marked processed with provider reference.");
      }
      setRefundTarget(null);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update refund.");
    } finally {
      setBusy(false);
    }
  }

  const y = detail?.yatra;

  return (
    <AdminScreen
      refreshing={refreshing}
      onRefresh={() => void load(true)}
      topBar={{ title: y?.name ?? "Yatra details" }}
      header={
        <AdminPageHeader
          title={y?.name ?? "Yatra details"}
          subtitle={
            y
              ? `${y.starting_city_name} → ${y.destination_name} · ${y.departure_date} to ${y.return_date}`
              : "Loading Yatra details..."
          }
          right={y ? <AdminStatusBadge label={y.is_hidden ? "hidden" : y.status} /> : undefined}
        />
      }
    >

      {loading && !detail ? (
        <AdminSkeleton variant="detail" />
      ) : !y ? (
        <AdminErrorState message={error ?? "Yatra not found."} onRetry={() => void load()} />
      ) : (
        <>
          <View style={s.metricsRow}>
            <AdminMetricCard
              label="Package price"
              value={`₹${Number(y.package_price).toLocaleString("en-IN")}`}
              accent
            />
            <AdminMetricCard
              label="Confirmed seats"
              value={`${y.confirmed_count}/${y.total_seats}`}
              hint={`${y.seats_remaining} remaining`}
            />
          </View>

          <AdminCard style={{ paddingVertical: 6 }}>
            <AdminListRow
              title={y.organiser_name}
              subtitle="Inspect organiser profile & compliance"
              badgeLabel={y.organiser_account_status}
              onPress={() =>
                router.push({ pathname: "/admin/organiser/[id]", params: { id: y.organiser_id } })
              }
            />
          </AdminCard>

          {y.moderation_reason ? (
            <AdminBanner tone="warning" message={`Moderation reason: ${y.moderation_reason}`} />
          ) : null}
          {y.cancellation_reason ? (
            <AdminBanner tone="destructive" message={`Cancellation reason: ${y.cancellation_reason}`} />
          ) : null}

          <AdminCard>
            <Text style={adminType.cardHeading}>Admin controls</Text>
            <View style={s.row}>
              {y.status === "published" && !y.is_hidden ? (
                <>
                  <View style={{ flex: 1 }}>
                    <AdminButton
                      label="Hide"
                      variant="destructive"
                      size="sm"
                      busy={busy}
                      onPress={() => setYatraAction("hide")}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AdminButton
                      label="Unpublish"
                      variant="outline"
                      size="sm"
                      busy={busy}
                      onPress={() => setYatraAction("unpublish")}
                    />
                  </View>
                </>
              ) : null}
              {y.is_hidden || y.status === "draft" ? (
                <View style={{ flex: 1 }}>
                  <AdminButton
                    label="Republish"
                    variant="secondary"
                    size="sm"
                    busy={busy}
                    onPress={() => setYatraAction("republish")}
                  />
                </View>
              ) : null}
              {y.status !== "cancelled" && y.status !== "completed" ? (
                <View style={{ flex: 1 }}>
                  <AdminButton
                    label="Cancel Yatra"
                    variant="destructive"
                    size="sm"
                    busy={busy}
                    onPress={() => setYatraAction("cancel")}
                  />
                </View>
              ) : null}
            </View>
          </AdminCard>

          <AdminBanner tone="success" message={message} onDismiss={() => setMessage(null)} />
          <AdminBanner tone="destructive" message={error} onDismiss={() => setError(null)} />

          <AdminFilterBar
            value={tab}
            onChange={setTab}
            options={[
              { key: "details", label: "Details" },
              { key: "participants", label: "Participants", count: detail.participants.length },
              { key: "interests", label: "Interested", count: detail.interests.length },
              { key: "payments", label: "Payments", count: detail.payments.length },
              { key: "complaints", label: "Complaints", count: detail.complaints.length },
            ]}
          />

          {tab === "details" ? (
            <AdminCard>
              <Text style={adminType.cardHeading}>Description & itinerary</Text>
              <Text style={adminType.body}>{y.description || "No description provided."}</Text>
              <Text style={adminType.label}>Itinerary</Text>
              <Text style={adminType.supporting}>{y.itinerary_text || "—"}</Text>
              <Text style={adminType.label}>Facilities</Text>
              <Text style={adminType.supporting}>Transport: {y.transportation || "—"}</Text>
              <Text style={adminType.supporting}>Stay: {y.accommodation || "—"}</Text>
              <Text style={adminType.supporting}>Food: {y.food || "—"}</Text>
              <Text style={adminType.supporting}>Included: {y.inclusions || "—"}</Text>
              <Text style={adminType.supporting}>Excluded: {y.exclusions || "—"}</Text>
              <Text style={adminType.label}>Cancellation policy</Text>
              <Text style={adminType.supporting}>{y.terms || "—"}</Text>
            </AdminCard>
          ) : null}

          {tab === "participants" ? (
            detail.participants.length === 0 ? (
              <AdminEmptyState
                title="No confirmed participants"
                message="Confirmed travellers will appear here."
              />
            ) : (
              <View style={{ gap: 10 }}>
                {detail.participants.map((p) => (
                  <AdminCard key={p.booking_id}>
                    <View style={s.rowBetween}>
                      <Text style={[adminType.cardHeading, { flex: 1 }]}>
                        {p.full_name || "Traveller"}
                      </Text>
                      <AdminStatusBadge label={p.status} />
                    </View>
                    <Text style={adminType.supporting}>
                      {p.phone || "—"} · ₹{Number(p.amount ?? 0).toLocaleString("en-IN")} · Payment:{" "}
                      {p.payment_status ?? "—"} ({p.refund_status ?? "none"})
                    </Text>
                    <Text style={adminType.supporting}>Receipt: {p.receipt_number || "—"}</Text>
                    {p.payment_id && p.payment_status === "successful" ? (
                      <View style={s.row}>
                        {p.refund_status !== "initiated" && p.refund_status !== "processed" ? (
                          <View style={{ flex: 1 }}>
                            <AdminButton
                              label="Initiate refund"
                              variant="outline"
                              size="sm"
                              busy={busy}
                              onPress={() =>
                                setRefundTarget({
                                  id: p.payment_id!,
                                  mode: "initiate",
                                  label: p.full_name,
                                })
                              }
                            />
                          </View>
                        ) : null}
                        {p.refund_status !== "processed" ? (
                          <View style={{ flex: 1 }}>
                            <AdminButton
                              label="Confirm provider ref"
                              variant="secondary"
                              size="sm"
                              busy={busy}
                              onPress={() =>
                                setRefundTarget({
                                  id: p.payment_id!,
                                  mode: "confirm",
                                  label: p.full_name,
                                })
                              }
                            />
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </AdminCard>
                ))}
              </View>
            )
          ) : null}

          {tab === "interests" ? (
            detail.interests.length === 0 ? (
              <AdminEmptyState
                title="No interest requests"
                message="Traveller interest requests appear here."
              />
            ) : (
              <View style={{ gap: 10 }}>
                {detail.interests.map((ir) => (
                  <AdminCard key={ir.id}>
                    <View style={s.rowBetween}>
                      <Text style={[adminType.cardHeading, { flex: 1 }]}>
                        {ir.full_name || "Traveller"}
                      </Text>
                      <AdminStatusBadge label={ir.status} />
                    </View>
                    <Text style={adminType.supporting}>
                      {ir.home_city || "—"} · Age {ir.age_years ?? "—"} · {ir.created_at.slice(0, 10)}
                    </Text>
                  </AdminCard>
                ))}
              </View>
            )
          ) : null}

          {tab === "payments" ? (
            detail.payments.length === 0 ? (
              <AdminEmptyState
                title="No payments yet"
                message="Payment records for this Yatra appear here."
              />
            ) : (
              <View style={{ gap: 10 }}>
                {detail.payments.map((pay) => (
                  <AdminTransactionCard
                    key={pay.id}
                    amount={pay.amount}
                    status={pay.status}
                    travellerName={pay.full_name}
                    yatraName={y.name}
                    organiserName={y.organiser_name}
                    provider={pay.provider}
                    method={pay.provider}
                    txId={pay.id}
                    providerPaymentId={pay.provider_payment_id}
                    receiptNumber={pay.receipt_number}
                    createdAt={pay.created_at}
                    refundStatus={pay.refund_status}
                    refundReference={pay.refund_reference}
                    refundReason={pay.refund_reason}
                  />
                ))}
              </View>
            )
          ) : null}

          {tab === "complaints" ? (
            detail.complaints.length === 0 ? (
              <AdminEmptyState
                title="No complaints"
                message="No complaints have been filed for this Yatra."
              />
            ) : (
              <View style={{ gap: 10 }}>
                {detail.complaints.map((c) => (
                  <AdminCard key={c.id}>
                    <View style={s.rowBetween}>
                      <Text style={[adminType.cardHeading, { flex: 1 }]}>
                        By {c.created_by_name}
                      </Text>
                      <AdminStatusBadge label={c.status} />
                    </View>
                    <Text style={adminType.body}>{c.body}</Text>
                    {c.resolution ? (
                      <Text style={adminType.supporting}>Resolution: {c.resolution}</Text>
                    ) : null}
                  </AdminCard>
                ))}
              </View>
            )
          ) : null}
        </>
      )}

      <AdminConfirmationDialog
        visible={Boolean(yatraAction)}
        title={
          yatraAction === "cancel"
            ? "Cancel this Yatra?"
            : yatraAction === "hide"
              ? "Hide this Yatra?"
              : yatraAction === "republish"
                ? "Republish Yatra?"
                : "Unpublish Yatra?"
        }
        subtitle={
          yatraAction === "cancel"
            ? "Emergency cancellation notifies all confirmed travellers and keeps booking/payment records intact for refunds."
            : yatraAction === "hide"
              ? "Hiding removes it from traveller Search and blocks organiser republication until Admin restores it."
              : yatraAction === "republish"
                ? "Restore this Yatra to published listings?"
                : "Move this Yatra to draft?"
        }
        confirmLabel={
          yatraAction === "cancel"
            ? "Cancel Yatra"
            : yatraAction === "hide"
              ? "Hide Yatra"
              : yatraAction === "republish"
                ? "Republish"
                : "Unpublish"
        }
        tone={yatraAction === "cancel" || yatraAction === "hide" ? "destructive" : "primary"}
        withReason={yatraAction === "cancel" || yatraAction === "hide"}
        reasonRequired
        reasonLabel={yatraAction === "cancel" ? "Cancellation reason *" : "Moderation reason *"}
        reasonPlaceholder="Enter reason..."
        busy={busy}
        onCancel={() => setYatraAction(null)}
        onConfirm={(reason) => {
          if (yatraAction) void moderateYatra(yatraAction, reason || undefined);
        }}
      />

      <AdminConfirmationDialog
        visible={Boolean(refundTarget)}
        title={
          refundTarget?.mode === "initiate"
            ? `Initiate refund for ${refundTarget.label}`
            : `Confirm provider refund for ${refundTarget?.label ?? ""}`
        }
        subtitle={
          refundTarget?.mode === "initiate"
            ? "Marks the refund as initiated and notifies the traveller. Payment status only changes to refunded after provider confirmation."
            : "Enter the confirmed payment provider/bank refund reference ID."
        }
        confirmLabel={refundTarget?.mode === "initiate" ? "Initiate refund" : "Confirm refund"}
        tone="primary"
        withReason
        reasonRequired
        reasonLabel={refundTarget?.mode === "initiate" ? "Refund reason *" : "Provider refund reference *"}
        reasonPlaceholder={
          refundTarget?.mode === "initiate" ? "e.g. Yatra cancelled by admin" : "e.g. rfnd_... or UTR"
        }
        busy={busy}
        onCancel={() => setRefundTarget(null)}
        onConfirm={(val) => void handleRefundSubmit(val)}
      />
    </AdminScreen>
  );
}

const s = StyleSheet.create({
  metricsRow: { flexDirection: "row", gap: 10 },
  row: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
});

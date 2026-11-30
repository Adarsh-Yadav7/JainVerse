import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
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
import { ReasonModal } from "@/src/components/ReasonModal";
import { Button, Card, ErrorText, Muted, Pill, Title } from "@/src/components/ui";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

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
  const [modalAction, setModalAction] = useState<"hide" | "cancel" | null>(null);
  const [refundTarget, setRefundTarget] = useState<{
    id: string;
    mode: "initiate" | "confirm";
    label: string;
  } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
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
  }, [id]);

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
      setModalAction(null);
      setMessage(`Yatra updated (${action}).`);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update Yatra.");
    } finally {
      setBusy(false);
    }
  }

  function confirmSimple(action: "unpublish" | "republish") {
    Alert.alert(
      action === "republish" ? "Republish Yatra?" : "Unpublish Yatra?",
      action === "republish"
        ? "Restore this Yatra to published listings?"
        : "Move this Yatra to draft?",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Confirm", onPress: () => void moderateYatra(action) },
      ],
    );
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
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>

        {loading && !detail ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading Yatra…</Muted>
          </Card>
        ) : !y ? (
          <Card>
            <ErrorText>{error ?? "Yatra not found."}</ErrorText>
          </Card>
        ) : (
          <>
            <Title>{y.name}</Title>
            <View style={styles.badgeRow}>
              <Pill label={y.is_hidden ? "hidden" : y.status} />
              <Pill label={`${y.confirmed_count}/${y.total_seats} seats`} />
            </View>
            <Muted>
              {y.starting_city_name} → {y.destination_name} · {y.departure_date} to {y.return_date} · ₹
              {Number(y.package_price).toLocaleString("en-IN")}
            </Muted>

            <Pressable
              onPress={() => router.push({ pathname: "/admin/organiser/[id]", params: { id: y.organiser_id } })}
            >
              <Card>
                <Text style={styles.linkText}>Organiser: {y.organiser_name} ({y.organiser_account_status}) →</Text>
              </Card>
            </Pressable>

            {y.moderation_reason ? (
              <Card>
                <Text style={styles.warnTitle}>Moderation reason</Text>
                <Muted>{y.moderation_reason}</Muted>
              </Card>
            ) : null}
            {y.cancellation_reason ? (
              <Card>
                <Text style={styles.warnTitle}>Cancellation reason</Text>
                <Muted>{y.cancellation_reason}</Muted>
              </Card>
            ) : null}

            <Card>
              <Text style={styles.sectionTitle}>Admin controls</Text>
              <View style={styles.row}>
                {y.status === "published" && !y.is_hidden ? (
                  <>
                    <View style={{ flex: 1 }}>
                      <Button label="Hide" tone="danger" busy={busy} onPress={() => setModalAction("hide")} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button
                        label="Unpublish"
                        tone="ghost"
                        busy={busy}
                        onPress={() => confirmSimple("unpublish")}
                      />
                    </View>
                  </>
                ) : null}
                {(y.is_hidden || y.status === "draft") ? (
                  <View style={{ flex: 1 }}>
                    <Button
                      label="Republish"
                      tone="ghost"
                      busy={busy}
                      onPress={() => confirmSimple("republish")}
                    />
                  </View>
                ) : null}
                {y.status !== "cancelled" && y.status !== "completed" ? (
                  <View style={{ flex: 1 }}>
                    <Button
                      label="Cancel Yatra"
                      tone="danger"
                      busy={busy}
                      onPress={() => setModalAction("cancel")}
                    />
                  </View>
                ) : null}
              </View>
            </Card>

            {message ? (
              <View style={styles.successBox}>
                <Text style={styles.successText}>{message}</Text>
              </View>
            ) : null}
            <ErrorText>{error}</ErrorText>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {(
                [
                  ["details", "Details"],
                  ["participants", `Participants (${detail.participants.length})`],
                  ["interests", `Interested (${detail.interests.length})`],
                  ["payments", `Payments (${detail.payments.length})`],
                  ["complaints", `Complaints (${detail.complaints.length})`],
                ] as [SubTab, string][]
              ).map(([key, label]) => {
                const active = tab === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => setTab(key)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {tab === "details" ? (
              <Card>
                <Text style={styles.sectionTitle}>Description & itinerary</Text>
                <Muted>{y.description || "No description provided."}</Muted>
                <Text style={styles.subLabel}>Itinerary</Text>
                <Muted>{y.itinerary_text || "—"}</Muted>
                <Text style={styles.subLabel}>Facilities</Text>
                <Muted>Transport: {y.transportation || "—"}</Muted>
                <Muted>Stay: {y.accommodation || "—"}</Muted>
                <Muted>Food: {y.food || "—"}</Muted>
                <Muted>Included: {y.inclusions || "—"}</Muted>
                <Muted>Excluded: {y.exclusions || "—"}</Muted>
                <Text style={styles.subLabel}>Cancellation policy</Text>
                <Muted>{y.terms || "—"}</Muted>
              </Card>
            ) : null}

            {tab === "participants" ? (
              detail.participants.length === 0 ? (
                <Card>
                  <Muted>No confirmed participants yet.</Muted>
                </Card>
              ) : (
                detail.participants.map((p) => (
                  <Card key={p.booking_id}>
                    <View style={styles.cardTop}>
                      <Text style={styles.itemTitle}>{p.full_name || "Traveller"}</Text>
                      <Pill label={p.status} />
                    </View>
                    <Muted>
                      {p.phone || "—"} · ₹{Number(p.amount ?? 0).toLocaleString("en-IN")} · Payment:{" "}
                      {p.payment_status ?? "—"} ({p.refund_status ?? "none"})
                    </Muted>
                    <Muted>Receipt: {p.receipt_number || "—"}</Muted>
                    {p.payment_id && p.payment_status === "successful" ? (
                      <View style={styles.row}>
                        {p.refund_status !== "initiated" ? (
                          <View style={{ flex: 1 }}>
                            <Button
                              label="Initiate refund"
                              tone="ghost"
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
                        <View style={{ flex: 1 }}>
                          <Button
                            label="Confirm provider refund"
                            tone="ghost"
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
                      </View>
                    ) : null}
                  </Card>
                ))
              )
            ) : null}

            {tab === "interests" ? (
              detail.interests.length === 0 ? (
                <Card>
                  <Muted>No interest requests yet.</Muted>
                </Card>
              ) : (
                detail.interests.map((ir) => (
                  <Card key={ir.id}>
                    <View style={styles.cardTop}>
                      <Text style={styles.itemTitle}>{ir.full_name || "Traveller"}</Text>
                      <Pill label={ir.status} />
                    </View>
                    <Muted>
                      {ir.home_city || "—"} · Age {ir.age_years ?? "—"} · {ir.created_at.slice(0, 10)}
                    </Muted>
                  </Card>
                ))
              )
            ) : null}

            {tab === "payments" ? (
              detail.payments.length === 0 ? (
                <Card>
                  <Muted>No payment records yet.</Muted>
                </Card>
              ) : (
                detail.payments.map((pay) => (
                  <Card key={pay.id}>
                    <View style={styles.cardTop}>
                      <Text style={styles.itemTitle}>{pay.full_name}</Text>
                      <Pill label={pay.status} />
                    </View>
                    <Muted>
                      ₹{Number(pay.amount).toLocaleString("en-IN")} · {pay.provider.toUpperCase()} · Refund:{" "}
                      {pay.refund_status}
                    </Muted>
                    <Muted>
                      Tx: {pay.provider_payment_id || pay.id.slice(0, 8)} · Receipt: {pay.receipt_number || "—"}
                    </Muted>
                    {pay.refund_reason ? <Muted>Refund reason: {pay.refund_reason}</Muted> : null}
                    {pay.refund_reference ? <Muted>Provider ref: {pay.refund_reference}</Muted> : null}
                  </Card>
                ))
              )
            ) : null}

            {tab === "complaints" ? (
              detail.complaints.length === 0 ? (
                <Card>
                  <Muted>No complaints for this Yatra.</Muted>
                </Card>
              ) : (
                detail.complaints.map((c) => (
                  <Card key={c.id}>
                    <View style={styles.cardTop}>
                      <Text style={styles.itemTitle}>By {c.created_by_name}</Text>
                      <Pill label={c.status} />
                    </View>
                    <Muted>{c.body}</Muted>
                    {c.resolution ? <Muted>Resolution: {c.resolution}</Muted> : null}
                  </Card>
                ))
              )
            ) : null}
          </>
        )}
      </ScrollView>

      <ReasonModal
        visible={Boolean(modalAction)}
        title={modalAction === "cancel" ? "Cancel this Yatra?" : "Hide this Yatra?"}
        subtitle={
          modalAction === "cancel"
            ? "Emergency cancellation notifies all confirmed travellers and keeps booking/payment records intact for refunds."
            : "Hiding removes it from traveller Search and blocks organiser republication until Admin restores it."
        }
        label={modalAction === "cancel" ? "Cancellation reason *" : "Moderation reason *"}
        placeholder="Enter reason..."
        confirmLabel={modalAction === "cancel" ? "Cancel Yatra" : "Hide Yatra"}
        busy={busy}
        onCancel={() => setModalAction(null)}
        onConfirm={(reason) => {
          if (modalAction) void moderateYatra(modalAction, reason);
        }}
      />

      <ReasonModal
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
        label={refundTarget?.mode === "initiate" ? "Refund reason *" : "Provider refund reference *"}
        placeholder={refundTarget?.mode === "initiate" ? "e.g. Yatra cancelled by admin" : "e.g. rfnd_... or UTR"}
        confirmLabel={refundTarget?.mode === "initiate" ? "Initiate refund" : "Confirm refund"}
        tone="primary"
        busy={busy}
        onCancel={() => setRefundTarget(null)}
        onConfirm={(val) => void handleRefundSubmit(val)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 44 },
  backBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  backText: { fontSize: 13, fontWeight: "700", color: colors.purpleDark },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  linkText: { fontSize: 14, fontWeight: "700", color: colors.purple },
  warnTitle: { fontSize: 14.5, fontWeight: "700", color: colors.danger },
  sectionTitle: { fontSize: 15.5, fontWeight: "700", color: colors.ink },
  subLabel: { fontSize: 13.5, fontWeight: "700", color: colors.ink, marginTop: 6 },
  row: { flexDirection: "row", gap: 8 },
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
  itemTitle: { fontSize: 15, fontWeight: "700", color: colors.ink, flex: 1 },
  successBox: {
    backgroundColor: colors.successSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: { color: colors.success, fontSize: 13, fontWeight: "600" },
});

